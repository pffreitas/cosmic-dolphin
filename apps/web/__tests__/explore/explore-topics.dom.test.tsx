import * as React from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import { ExploreView } from "@/components/explore/explore-view";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: () => undefined }) }));
vi.mock("@/components/social/comment-drawer", () => ({ CommentDrawer: () => null }));
vi.mock("@/components/explore/explore-rail", () => ({ ExploreRail: () => null, ExploreRailSkeleton: () => null }));

const TOPICS = ["maps", "design", "bread", "birds", "city", "tides"].map((topic) => ({ topic, count: 1 }));

beforeAll(() => {
  Element.prototype.scrollIntoView ??= () => undefined;
  Element.prototype.hasPointerCapture ??= () => false;
});

let root: Root | undefined;
afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
  push.mockClear();
});

function show(topic: string) {
  const container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  act(() => root!.render(<ExploreView topic={topic} topics={TOPICS} entries={[]} rail={{ collections: [], people: [] }} />));
  return document.querySelector<HTMLElement>('[role="combobox"][aria-label="Topic"]');
}

function open(trigger: HTMLElement) {
  act(() => {
    trigger.focus();
    trigger.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
  });
  return [...document.querySelectorAll<HTMLElement>('[role="option"]')];
}

describe("the Explore topic filter", () => {
  it("is a named Select offering Everything first, then every topic returned", () => {
    const trigger = show("all");
    expect(trigger).not.toBeNull();
    expect(trigger!.textContent).toBe("Everything");
    expect(open(trigger!).map((o) => o.textContent)).toEqual(["Everything", ...TOPICS.map((t) => t.topic)]);
  });

  it("still shows a selected topic the data did not return", () => {
    const trigger = show("lighthouses")!;
    expect(trigger.textContent).toBe("lighthouses");
    expect(open(trigger).at(-1)!.textContent).toBe("lighthouses");
  });

  it("navigates from the keyboard", () => {
    const options = open(show("all")!);
    act(() => {
      options[2].focus();
      options[2].dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    expect(push).toHaveBeenCalledWith("/explore?topic=design");
  });

  it("keeps focus on the filter when the new topic's page replaces this one", () => {
    const options = open(show("all")!);
    act(() => {
      options[2].focus();
      options[2].dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    });
    act(() => root!.unmount());
    document.body.replaceChildren();

    const next = show("design");
    expect(document.activeElement).toBe(next);
  });
});
