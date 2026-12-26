import * as React from "react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { Provider } from "react-redux";
import { BookmarkReadStatus, BookmarkScope, BookmarkSort } from "@cosmic-dolphin/api-client";
import { describe, expect, it, vi } from "vitest";

import { LibraryView } from "@/components/bookmark/library/library-view";
import { ToastProvider } from "@/components/ui/toast";
import { makeStore } from "@/lib/store";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined, replace: () => undefined, refresh: () => undefined }),
  usePathname: () => "/my/library",
  useSearchParams: () => new URLSearchParams(),
}));

/** jsdom has no pointer media, so this pins the classes. The browser shows the result. */
describe("Library selection boxes on touch", () => {
  it("shows the box at rest and keeps the unread dot clear of it", async () => {
    const container = document.body.appendChild(document.createElement("div"));
    const root = createRoot(container);
    await act(async () => {
      root.render(
        <Provider store={makeStore()}>
          <ToastProvider>
            <LibraryView
              view={{ scope: BookmarkScope.All, readStatus: BookmarkReadStatus.All, sort: BookmarkSort.Newest }}
              items={[{ id: "1", href: "/bookmarks/1", title: "Tides", collectionId: null, collectionPath: [], filing: false, unread: true, tags: [], savedAt: "2d ago", privateLink: false, summaryLoading: false, archived: false }]}
              counts={null}
              collections={[]}
              sortExplicit
            />
          </ToastProvider>
        </Provider>,
      );
    });

    const toggle = container.querySelector('[aria-label="Select Tides"]')!;
    const [dot, box] = [...toggle.children] as HTMLElement[];
    expect(box.className).toContain("[@media(pointer:coarse)]:opacity-100");
    expect(dot.className).toContain("[@media(pointer:coarse)]:!opacity-100");
    expect(dot.className).toContain("[@media(pointer:coarse)]:translate-y-[17px]");
    expect(toggle.className).toContain("touch-target");
    act(() => root.unmount());
  });
});
