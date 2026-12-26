// @vitest-environment jsdom
import * as React from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { fireEvent } from "@testing-library/dom";
import { afterEach, describe, expect, it } from "vitest";

import { Thumbnail } from "@/components/bookmark/thumbnail";
import { identityClass } from "@/lib/identity";
import { SourceCover } from "@/components/ui/source-cover";
import { SourceMark } from "@/components/ui/source-mark";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let roots: Root[] = [];
function render(element: React.ReactElement) {
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  roots.push(root);
  const rerender = (next: React.ReactElement) => act(() => root.render(next));
  rerender(element);
  return { container, rerender };
}
afterEach(() => {
  act(() => roots.forEach((root) => root.unmount()));
  roots = [];
  document.body.innerHTML = "";
});
const mark = (node: HTMLElement) => node.querySelector<HTMLElement>("[data-source-mark]")!;
const cover = (node: HTMLElement) => node.querySelector<HTMLElement>("[data-source-cover]");
const fail = (node: HTMLElement) => act(() => void fireEvent.error(node.querySelector("img")!));

describe("SourceMark", () => {
  it("shows a site's icon, and its letter on its colour when there is none or it fails", () => {
    const view = render(<SourceMark domain="www.tides.example" src="https://tides.example/favicon.ico" />);
    expect(mark(view.container).textContent).toBe("");
    fail(view.container);
    expect(mark(view.container).textContent).toBe("T");
    expect(mark(view.container).className).toContain(identityClass("tides.example"));
    view.rerender(<SourceMark domain="tides.example" />);
    expect(mark(view.container).textContent).toBe("T");
  });

  it("tries a new icon after one failed", () => {
    const view = render(<SourceMark domain="tides.example" src="https://tides.example/old.ico" />);
    fail(view.container);
    view.rerender(<SourceMark domain="tides.example" src="https://tides.example/new.ico" />);
    expect(view.container.querySelector("img")).toBeTruthy();
  });

  it("is a rounded square of 16 or 22, hidden from screen readers", () => {
    const view = render(<SourceMark domain="tides.example" size={22} />);
    expect(mark(view.container).className).toMatch(/\bsize-\[22px\]/);
    expect(mark(view.container).className).toContain("rounded-xs");
    expect(mark(view.container).getAttribute("aria-hidden")).toBe("true");
  });

  it("is a plain box for an unknown site", () => {
    const view = render(<SourceMark domain="" />);
    expect(mark(view.container).textContent).toBe("");
    expect(mark(view.container).className).toContain("bg-bg-inset");
  });
});

describe("SourceCover", () => {
  it("shows the domain's letter and colour, and the source's name only where asked", () => {
    const tile = render(<SourceCover domain="tides.example" name="Harbour News" />);
    expect(cover(tile.container)!.textContent).toBe("THarbour News");
    expect(cover(tile.container)!.className).toContain(identityClass("tides.example"));
    const small = render(<SourceCover domain="tides.example" />);
    expect(cover(small.container)!.textContent).toBe("T");
  });

  it("is plain, with no name, for an unknown source", () => {
    const view = render(<SourceCover domain="" name="Somewhere" />);
    expect(cover(view.container)!.textContent).toBe("");
    expect(cover(view.container)!.className).toContain("bg-bg-inset");
  });
});

describe("Thumbnail", () => {
  it("has the same cover with no picture and with a broken one", () => {
    const none = render(<Thumbnail domain="tides.example" />);
    const broken = render(<Thumbnail domain="tides.example" src="https://tides.example/hero.jpg" />);
    expect(cover(broken.container)).toBeNull();
    fail(broken.container);
    expect(cover(broken.container)!.outerHTML).toBe(cover(none.container)!.outerHTML);
  });
});
