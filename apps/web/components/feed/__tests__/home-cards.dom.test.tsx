import * as React from "react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { fireEvent, screen, within } from "@testing-library/dom";
import { Provider } from "react-redux";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FeedItemFromJSON, HomeSectionFromJSON } from "@cosmic-dolphin/api-client";

import cases from "../../../../mobile/dev/home-row-cases.json";
import { makeStore } from "@/lib/store";
import { ToastProvider } from "@/components/ui/toast";
import { HomeBookmarkRow } from "../home-row";
import { HomeShelf } from "../home-shelf";
import { toHomeEntries, toHomeSections, type HomeBookmarkEntry } from "../home-data";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({}) }));
vi.mock("@/utils/supabase/client", () => ({ createClient: vi.fn() }));

const NOW = new Date(cases.now);
const LEAD = { headline: "The streets that lost their cars kept their shoppers", opener: "Eleven of 14 gained trade from short, frequent visits." };
const HERO = "https://own-multi.example/hero.jpg";
const base = cases.rows[0].item;

interface Extra { lead?: typeof LEAD; image?: string; type?: string; bookmark?: Record<string, unknown> }
const raw = ({ bookmark, ...extra }: Extra = {}) => ({ ...base, ...extra, bookmark: { ...base.bookmark, ...bookmark } });
const entry = (extra?: Extra) => toHomeEntries([FeedItemFromJSON(raw(extra))], NOW)[0] as HomeBookmarkEntry;
const SITE = { metadata: { openGraph: { site_name: "City Notes" } } };
const PUBLISHER = { cosmicBriefSummary: "", metadata: { openGraph: { description: "Maps simplify on purpose. They leave things out." } } };

let root: Root | undefined;
function render(element: React.ReactElement) {
  const container = document.body.appendChild(document.createElement("div"));
  root = createRoot(container);
  act(() => root!.render(<Provider store={makeStore()}><ToastProvider>{element}</ToastProvider></Provider>));
  return container;
}
afterEach(() => {
  act(() => root?.unmount());
  document.body.replaceChildren();
});

function Row({ of }: { of: HomeBookmarkEntry }) {
  const [expanded, setExpanded] = React.useState(false);
  return (
    <HomeBookmarkRow
      entry={of} ownerId="reader" heart={{ known: false, count: 0 }} expanded={expanded} offline={false} menu={null}
      onToggle={() => setExpanded((open) => !open)} onLike={() => undefined} onComment={() => undefined} onSaved={() => undefined}
    />
  );
}

describe("a story's copy", () => {
  it("leads with the pair, and opening it shows the whole Brief in place of the opener", () => {
    const row = render(<Row of={entry({ lead: LEAD })} />);
    expect(screen.getByRole("heading", { level: 3 }).textContent).toBe(LEAD.headline);
    expect(screen.getByText(LEAD.opener)).toBeTruthy();
    expect(row.textContent).not.toContain(base.bookmark.title);

    const control = screen.getByRole("button", { name: `Brief: ${LEAD.headline}` });
    expect(control.textContent).toBe("Brief");
    expect(control.getAttribute("aria-expanded")).toBe("false");
    act(() => control.click());

    expect(screen.queryByText(LEAD.opener)).toBeNull();
    const full = screen.getByText(cases.rows[0].expect.text.full!);
    expect(control.getAttribute("aria-controls")).toBe(full.id);
    expect(control.textContent).toBe("Less");
    expect(control.getAttribute("aria-expanded")).toBe("true");
    act(() => control.click());
    expect(screen.getByText(LEAD.opener)).toBeTruthy();
  });

  it("offers the Brief behind a pair even when it is a single sentence", () => {
    render(<Row of={entry({ lead: LEAD, bookmark: { cosmicBriefSummary: "One sentence only." } })} />);
    act(() => screen.getByRole("button", { name: /^Brief: / }).click());
    expect(screen.getByText("One sentence only.")).toBeTruthy();
  });

  it("calls a page description a Description, and labels it as not Cosmic's", () => {
    const row = render(<Row of={entry({ bookmark: PUBLISHER })} />);
    expect(row.textContent).toContain("Page description · Maps simplify on purpose.");
    const control = screen.getByRole("button", { name: /^Description: / });
    expect(control.textContent).toBe("Description");
    act(() => control.click());
    expect(screen.getByText("Page description")).toBeTruthy();
    expect(screen.getByText("Maps simplify on purpose. They leave things out.")).toBeTruthy();
  });

  it("shows a pair alone when the save has neither a brief nor a description", () => {
    render(<Row of={entry({ lead: LEAD, bookmark: { cosmicBriefSummary: "", metadata: {} } })} />);
    expect(screen.getByText(LEAD.opener)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /^(Brief|Description): / })).toBeNull();
  });

  it("names the publisher, links to the original, and falls back to the domain", () => {
    render(<Row of={entry({ bookmark: SITE })} />);
    const link = screen.getByRole("link", { name: "Open original source: City Notes" });
    expect(link.getAttribute("href")).toBe(base.bookmark.sourceUrl);
    expect(entry({ bookmark: { metadata: { openGraph: { site_name: "  " } } } }).source.label).toBe("own-multi.example");
  });
});

describe("a story's hero", () => {
  it("is decorative, and only the API's image counts", () => {
    const row = render(<Row of={entry({ image: HERO })} />);
    const image = row.querySelector("img")!;
    expect(image.getAttribute("src")).toBe(HERO);
    expect(image.getAttribute("alt")).toBe("");
    // og:image alone never becomes a hero.
    expect(entry().image).toBeUndefined();
  });

  it("leaves a text-only card when it does not load", () => {
    const row = render(<Row of={entry({ image: HERO })} />);
    act(() => void fireEvent.error(row.querySelector("img")!));
    expect(row.querySelector("img")).toBeNull();
    expect(row.querySelector("[data-home-hero]")).toBeNull();
    expect(screen.getByRole("heading", { level: 3 })).toBeTruthy();
  });
});

const shelf = (kind: "recent_saves" | "topic", items: Extra[]) =>
  toHomeSections([HomeSectionFromJSON({
    kind,
    title: kind === "topic" ? "AI Memory" : "Your last saves",
    ...(kind === "topic" ? { topic: "ai memory", matchingCount: 8 } : {}),
    items: items.map((extra, index) => raw({ ...extra, bookmark: { id: `card-${index}`, ...extra.bookmark } })),
  })], NOW)[0];
const renderShelf = (section: ReturnType<typeof shelf>) => render(<HomeShelf section={section} cards={section.entries} />);

describe("a shelf", () => {
  it("shows last saves as titles without an opener, and keeps failed and private saves", () => {
    renderShelf(shelf("recent_saves", [
      { lead: LEAD, bookmark: SITE },
      { bookmark: { title: "Unreadable page", processingStatus: "failed" } },
      { bookmark: { title: "My private note", isPrivateLink: true } },
    ]));
    const cards = within(screen.getByRole("region", { name: "Your last saves" })).getAllByRole("link");
    expect(cards.map((card) => card.getAttribute("href"))).toEqual(["/bookmarks/card-0", "/bookmarks/card-1", "/bookmarks/card-2"]);
    expect(cards[0].textContent).toContain(LEAD.headline);
    expect(cards[0].textContent).toContain("City Notes");
    expect(cards[0].textContent).not.toContain(LEAD.opener);
    expect(cards[1].textContent).toContain("Unreadable page");
    expect(cards[2].textContent).toContain("My private note");
    expect(cards[1].textContent).toContain("own-multi.example");
    expect(cards[1].querySelector("a a, button")).toBeNull();
  });

  it("says what a topic is based on, and gives its cards an opener or the labelled preview", () => {
    renderShelf(shelf("topic", [{ lead: LEAD }, { bookmark: PUBLISHER }]));
    const region = screen.getByRole("region", { name: "AI Memory" });
    const heading = within(region).getByRole("heading", { level: 2, name: "AI Memory" });
    expect(heading.querySelector("a, button")).toBeNull();
    expect(within(region).getByText("Based on 8 saves")).toBeTruthy();
    const cards = within(region).getAllByRole("link");
    expect(cards[0].textContent).toContain(LEAD.opener);
    expect(cards[1].textContent).toContain("Page description · Maps simplify on purpose.");
  });

  it("marks every topic tile's source, and covers a missing or broken picture", () => {
    const region = renderShelf(shelf("topic", [{ image: HERO }, {}]));
    const [withHero, plain] = [...region.querySelectorAll("a")];
    expect(withHero.querySelector("[data-source-mark]")).toBeTruthy();
    expect(withHero.querySelector("[data-source-cover]")).toBeNull();
    expect(plain.querySelector("[data-source-mark]")).toBeTruthy();
    expect(plain.querySelector("[data-source-cover]")).toBeTruthy();
    act(() => void fireEvent.error(withHero.querySelector("[data-home-hero]")!));
    expect(withHero.querySelector("[data-home-hero]")).toBeNull();
    expect(withHero.querySelector("[data-source-cover]")).toBeTruthy();
  });

  it("moves by button and arrow key, and stops at both ends", () => {
    const container = renderShelf(shelf("recent_saves", [{}, {}, {}]));
    const strip = screen.getByRole("group", { name: "Browse Your last saves" });
    Object.defineProperties(strip, { scrollWidth: { value: 760 }, clientWidth: { value: 500 } });
    [...container.querySelectorAll<HTMLElement>("li")].forEach((tile, index) => Object.defineProperty(tile, "offsetLeft", { value: index * 260 }));
    const scrollTo = vi.fn(({ left }: ScrollToOptions) => { strip.scrollLeft = Math.min(left!, 260); act(() => void fireEvent.scroll(strip)); });
    strip.scrollTo = scrollTo as never;
    act(() => void fireEvent.scroll(strip));

    const previous = screen.getByRole<HTMLButtonElement>("button", { name: "Previous in Your last saves" });
    const next = screen.getByRole<HTMLButtonElement>("button", { name: "Next in Your last saves" });
    expect([previous.disabled, next.disabled]).toEqual([true, false]);
    act(() => next.click());
    expect(strip.scrollLeft).toBe(260);
    expect([previous.disabled, next.disabled]).toEqual([false, true]);
    act(() => previous.click());
    expect(strip.scrollLeft).toBe(0);

    strip.focus();
    act(() => void fireEvent.keyDown(strip, { key: "ArrowRight" }));
    expect(strip.scrollLeft).toBe(260);

    const [first, second] = screen.getAllByRole("link");
    first.focus();
    act(() => void fireEvent.keyDown(first, { key: "ArrowRight" }));
    expect(document.activeElement).toBe(second);
    act(() => void fireEvent.keyDown(second, { key: "ArrowLeft" }));
    expect(document.activeElement).toBe(first);
  });

  it("offers no buttons when every card already fits", () => {
    renderShelf(shelf("recent_saves", [{}]));
    expect(screen.queryByRole("button", { name: /in Your last saves$/ })).toBeNull();
  });
});
