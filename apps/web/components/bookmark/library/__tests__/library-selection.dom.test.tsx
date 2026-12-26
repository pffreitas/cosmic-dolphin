import * as React from "react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { createEvent, fireEvent, screen } from "@testing-library/dom";
import { Provider } from "react-redux";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BookmarkReadStatus, BookmarkScope, BookmarkSort, type Bookmark } from "@cosmic-dolphin/api-client";

import { LibraryView } from "@/components/bookmark/library/library-view";
import { toLibraryItem } from "@/components/bookmark/library/row-data";
import { LibraryDndProvider } from "@/components/shell/library-dnd";
import { ToastProvider } from "@/components/ui/toast";
import { makeStore } from "@/lib/store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/my/library",
}));
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("@/utils/supabase/client", () => ({ createClient: vi.fn() }));

const NOW = new Date("2026-12-20T12:00:00Z");
const IDS = ["one", "two", "three", "four", "five"];
const save = (id: string) =>
  ({ id, title: `Title ${id}`, sourceUrl: `https://${id}.example/post`, userId: "a", createdAt: NOW, updatedAt: NOW, processingStatus: "completed", isRead: id !== "one", isLikedByCurrentUser: false, likeCount: 0 }) as Bookmark;

let root: Root;
let container: HTMLElement;

beforeEach(() => {
  container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  act(() =>
    root.render(
      <Provider store={makeStore()}>
        <ToastProvider>
          <LibraryDndProvider>
            <LibraryView
              view={{ scope: BookmarkScope.All, sort: BookmarkSort.Newest, readStatus: BookmarkReadStatus.All }}
              items={IDS.map((id) => toLibraryItem(save(id), NOW))}
              counts={null}
              collections={[]}
              sortExplicit
            />
          </LibraryDndProvider>
        </ToastProvider>
      </Provider>,
    ),
  );
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const box = (id: string) => screen.getByRole("checkbox", { name: `Select Title ${id}` });
const click = (id: string, shiftKey = false) => act(() => void fireEvent.click(box(id), { shiftKey }));
const selected = () => IDS.filter((id) => box(id).getAttribute("aria-checked") === "true");
/** The two things sharing the gutter: the dot first, the box over it. */
const gutter = (id: string) => [...box(id).children].map((part) => part.className) as [string, string];

describe("Library selection", () => {
  it("names each checkbox after the save it selects, and toggles it", () => {
    expect(screen.getAllByRole("checkbox")).toHaveLength(IDS.length);
    expect(selected()).toEqual([]);

    click("two");
    expect(selected()).toEqual(["two"]);

    click("two");
    expect(selected()).toEqual([]);
  });

  it("extends from the last row touched on shift-click", () => {
    click("two");
    click("four", true);
    expect(selected()).toEqual(["two", "three", "four"]);

    click("five", true);
    expect(selected()).toEqual(["two", "three", "four", "five"]);
  });

  it("selects with Enter, and extends the range with Shift+Enter", () => {
    const enter = (id: string, shiftKey = false) => {
      const event = createEvent.keyDown(box(id), { key: "Enter", shiftKey });
      act(() => void fireEvent(box(id), event));
      // A browser that still pressed the button itself would toggle it back.
      expect(event.defaultPrevented).toBe(true);
    };

    enter("two");
    expect(selected()).toEqual(["two"]);
    enter("four", true);
    expect(selected()).toEqual(["two", "three", "four"]);
    enter("four");
    expect(selected()).toEqual(["two", "three"]);
  });

  it("leaves Space to the button, which turns it into one click", () => {
    const event = createEvent.keyDown(box("two"), { key: " " });
    act(() => void fireEvent(box("two"), event));
    expect(event.defaultPrevented).toBe(false);
    expect(selected()).toEqual([]);
  });

  it("rests on the unread dot and shows the box on row hover or focus", () => {
    const [unreadDot, restingBox] = gutter("one");
    expect(unreadDot).toContain("bg-accent");
    expect(unreadDot).toContain("group-hover/row:opacity-0");
    expect(unreadDot).toMatch(/group-focus-visible\/\w+:opacity-0/);
    expect(restingBox).toMatch(/(^| )opacity-0( |$)/);
    expect(restingBox).toContain("group-hover/row:opacity-100");
    expect(restingBox).toMatch(/group-focus-visible\/\w+:opacity-100/);

    // Read: the dot is a transparent spacer, so titles keep one left edge.
    expect(gutter("two")[0]).toContain("bg-transparent");
  });

  it("shows every box while anything is selected", () => {
    click("two");
    for (const id of IDS) {
      const [dot, visibleBox] = gutter(id);
      expect(dot).toMatch(/(^| )opacity-0( |$)/);
      expect(visibleBox).toMatch(/(^| )opacity-100( |$)/);
    }
    expect(box("two").querySelector("svg")).not.toBeNull();
    expect(box("one").querySelector("svg")).toBeNull();
  });

  it("keeps a 32px target with the shared focus ring", () => {
    expect(box("one").className).toContain("size-8");
    expect(box("one").className).toContain("focus-visible:ring-[color:var(--cd-focus)]");
  });

  it("strengthens the hairlines of a selected row, so its tags keep an outline", () => {
    const row = (id: string) => box(id).closest("article")!.className;
    click("two");
    expect(row("two")).toContain("bg-accent-soft");
    expect(row("two")).toContain("[--cd-border:var(--cd-border-strong)]");
    expect(row("one")).not.toContain("--cd-border-strong");
  });

  it("clears the whole selection from the bulk bar", () => {
    click("two");
    click("four", true);
    expect(screen.getByText(/3 saves selected/)).toBeTruthy();
    act(() => void fireEvent.click(screen.getByRole("button", { name: /clear/i })));
    expect(selected()).toEqual([]);
  });
});
