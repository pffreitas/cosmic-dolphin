import * as React from "react";
import { useStore } from "react-redux";

import type { RootState } from "@/lib/store";
import { homeLeft, type HomeAnchor } from "@/lib/store/slices/homeSlice";
import { isStory, type HomeBlock } from "./home-placement";

/**
 * Where the reader was: docs/specs/2026-12-20-home-feed.md FR-8 and §8.6.
 *
 * Home reads its own position on the way out and puts it back on the way in.
 * A block is measured against the window, so a removal above it, a loaded
 * image or a new strip cannot move the story the reader left.
 */

/** The shell's sticky bar at its tallest. A block that ends under it is not on screen. */
const TOP_BAR = 72;

export const useIsomorphicLayoutEffect = typeof window === "undefined" ? React.useEffect : React.useLayoutEffect;

/** The block itself while it is visible, else the next visible story, else the previous one. */
export function survivorOf(placed: HomeBlock[], visible: HomeBlock[], key: string): string | undefined {
  const shown = new Set(visible.map((block) => block.key));
  if (shown.has(key)) return key;
  const index = placed.findIndex((block) => block.key === key);
  if (index < 0) return undefined;
  const survives = (block: HomeBlock) => isStory(block) && shown.has(block.key);
  return (placed.slice(index + 1).find(survives) ?? placed.slice(0, index).reverse().find(survives))?.key;
}

/** The opened tile's link, or its neighbour's once the tile is gone. */
function tileHref(placed: HomeBlock[], visible: HomeBlock[], key: string, href: string): string {
  const before = placed.find((block) => block.key === key);
  const now = visible.find((block) => block.key === key);
  if (before?.type !== "shelf" || now?.type !== "shelf") return href;
  const shown = new Set(now.cards.map((card) => card.href));
  const index = before.cards.findIndex((card) => card.href === href);
  if (shown.has(href) || index < 0) return href;
  const survivor = before.cards.slice(index + 1).find((card) => shown.has(card.href)) ??
    before.cards.slice(0, index).reverse().find((card) => shown.has(card.href));
  return survivor?.href ?? href;
}

const blocksIn = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>("[data-home-block]")];
const blockIn = (root: HTMLElement, key: string) => blocksIn(root).find((node) => node.dataset.homeBlock === key);

function holdAt(node: HTMLElement, offset: number) {
  const distance = node.getBoundingClientRect().top - offset;
  if (Math.abs(distance) >= 1) window.scrollBy({ top: distance, behavior: "instant" });
}

function focusIn(node: HTMLElement, href?: string) {
  const links = [...node.querySelectorAll<HTMLElement>("a[href]")];
  const target = links.find((link) => link.getAttribute("href") === href) ??
    node.querySelector<HTMLElement>("h3 a[href]") ?? links[0] ?? node.querySelector<HTMLElement>("button");
  target?.focus({ preventScroll: true });
}

export function useHomeReturn({ placed, visible, carryOpened }: {
  placed: HomeBlock[];
  visible: HomeBlock[];
  /** A stand-in for Home hands the opened link on to the view that replaces it. */
  carryOpened: boolean;
}) {
  const store = useStore<RootState>();
  const root = React.useRef<HTMLDivElement | null>(null);
  // Home can open as a skeleton or the first-save screen, and its Stream comes later.
  const [attached, setAttached] = React.useState(false);
  const attach = React.useCallback((node: HTMLDivElement | null) => {
    root.current = node;
    setAttached(node !== null);
  }, []);
  const opened = React.useRef<{ key: string; href: string } | undefined>(undefined);
  const leaving = React.useRef<{ key: string; offset: number } | undefined>(undefined);
  const blocks = React.useRef({ placed, visible });
  useIsomorphicLayoutEffect(() => { blocks.current = { placed, visible }; });

  const restore = React.useRef<(() => void) | undefined>(undefined);
  useIsomorphicLayoutEffect(() => {
    const node = root.current;
    const { ownerEpoch, edition: held } = store.getState().home;
    if (!attached || !node) return;

    const anchor = held?.anchor;
    for (const strip of node.querySelectorAll<HTMLElement>("[data-home-strip]")) {
      const offset = held?.shelfOffsets[strip.dataset.homeStrip!];
      if (offset) strip.scrollLeft = offset;
    }
    if (anchor?.href && carryOpened) opened.current = { key: anchor.key, href: anchor.href };
    restore.current = anchor && (() => {
      const { placed, visible } = blocks.current;
      const key = survivorOf(placed, visible, anchor.key);
      const target = key && blockIn(node, key);
      if (!target) return;
      holdAt(target, anchor.offset);
      const moved = key !== anchor.key;
      if (moved || anchor.href) focusIn(target, moved || !anchor.href ? undefined : tileHref(placed, visible, key, anchor.href));
      // A write sent from the reader can still take the opened story away.
      if (anchor.href) leaving.current = { key, offset: anchor.offset };
    });
    restore.current?.();

    const read = (): { shelfOffsets: Record<string, number>; anchor?: HomeAnchor } => {
      const nodes = blocksIn(node);
      const at = (opened.current && nodes.find((block) => block.dataset.homeBlock === opened.current!.key)) ??
        nodes.find((block) => block.getBoundingClientRect().bottom > TOP_BAR);
      const key = at?.dataset.homeBlock;
      return {
        shelfOffsets: Object.fromEntries([...node.querySelectorAll<HTMLElement>("[data-home-strip]")].map((strip) => [strip.dataset.homeStrip!, strip.scrollLeft])),
        anchor: at && key ? { key, offset: at.getBoundingClientRect().top, href: opened.current?.key === key ? opened.current.href : undefined } : undefined,
      };
    };
    // Browser Back restores the other page's scroll before React removes Home.
    const here = window.location.pathname;
    let frozen: ReturnType<typeof read> | undefined;
    const onPopState = () => { frozen = window.location.pathname === here ? undefined : read(); };
    window.addEventListener("popstate", onPopState);

    return () => {
      window.removeEventListener("popstate", onPopState);
      const { edition } = store.getState().home;
      if (edition) store.dispatch(homeLeft({ ownerEpoch, editionId: edition.id, ...(frozen ?? read()) }));
    };
  }, [store, carryOpened, attached]);

  // The router scrolls a new route to the top after layout effects have run.
  React.useEffect(() => {
    restore.current?.();
    restore.current = undefined;
  }, [attached]);

  // Once the reader does something, their new place is the one to keep.
  React.useEffect(() => {
    const release = () => { leaving.current = undefined; };
    const inputs = ["wheel", "touchmove", "pointerdown", "keydown"] as const;
    for (const input of inputs) window.addEventListener(input, release, { capture: true, passive: true });
    return () => { for (const input of inputs) window.removeEventListener(input, release, { capture: true }); };
  }, []);

  useIsomorphicLayoutEffect(() => {
    const left = leaving.current;
    const node = root.current;
    if (!left || !node || visible.some((block) => block.key === left.key)) return;
    leaving.current = undefined;
    const key = survivorOf(placed, visible, left.key);
    const target = key && blockIn(node, key);
    if (!target) return;
    holdAt(target, left.offset);
    focusIn(target);
  }, [placed, visible]);

  /** Call before a row is removed here, so the next story takes its place. */
  const willRemove = React.useCallback((key: string) => {
    const node = root.current && blockIn(root.current, key);
    if (node) leaving.current = { key, offset: node.getBoundingClientRect().top };
  }, []);

  const onClickCapture = React.useCallback((event: React.MouseEvent) => {
    const link = (event.target as Element).closest?.("a[href]");
    const block = link?.closest<HTMLElement>("[data-home-block]");
    if (!link || !block || link.getAttribute("target") === "_blank" || event.metaKey || event.ctrlKey || event.shiftKey) return;
    opened.current = { key: block.dataset.homeBlock!, href: link.getAttribute("href")! };
  }, []);

  return { root: attach, onClickCapture, willRemove };
}
