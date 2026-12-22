"use client";

import * as React from "react";
import Link from "next/link";
import { Check, ChevronLeft, ChevronRight } from "lucide-react";

import { cn } from "@/lib/utils";
import { identityClass } from "@/lib/identity";
import { Button } from "@/components/ui/button";
import { focusRing } from "@/components/ui/focus-ring";
import { HomeHero, useHomeHero } from "./home-hero";
import type { HomeBookmarkEntry, HomeSectionEntry } from "./home-data";
import type { HomeProgress } from "./home-placement";

/**
 * A shelf inside the Stream: docs/specs/2026-12-20-home-feed.md FR-4, FR-5.
 *
 * Widths follow the feed column, not the window, and are in rem, so a larger
 * text size gives each tile more room. The strip keeps 4px of padding so the
 * focus ring, drawn outside each tile, is not clipped by the scroll container.
 */

const STRIP = cn(
  "-m-1 overflow-x-auto overscroll-x-contain p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
  "snap-x snap-mandatory scroll-px-1 rounded-lg",
  "max-[640px]:-mx-4 max-[640px]:scroll-px-4 max-[640px]:px-4",
);
const RECENT_WIDTHS = "auto-cols-[62%] [@container_(max-width:18rem)]:auto-cols-[88%] [@container_(min-width:36rem)_and_(max-width:42.49rem)]:auto-cols-[44%] [@container_(min-width:42.5rem)]:auto-cols-[calc((100%-24px)/3)]";
const TOPIC_WIDTHS = "auto-cols-[80%] [@container_(max-width:18rem)]:auto-cols-[88%] [@container_(min-width:36rem)]:auto-cols-[45%]";

/** The source's first letter on its identity colour, seeded like every favicon chip. */
export function SourceInitial({ entry, className }: { entry: HomeBookmarkEntry; className?: string }) {
  if (!entry.source.label) return null;
  return (
    <span
      aria-hidden="true"
      data-source-initial=""
      className={cn(
        "inline-grid size-5 shrink-0 place-items-center rounded-pill font-serif text-[13px] font-semibold leading-none",
        identityClass(entry.domain ?? entry.source.label),
        className,
      )}
    >
      {[...entry.source.label][0].toUpperCase()}
    </span>
  );
}

export function SourceDot() {
  return <span aria-hidden="true" className="size-[3px] shrink-0 rounded-pill bg-fg-tertiary" />;
}

function Byline({ entry, initial }: { entry: HomeBookmarkEntry; initial: boolean }) {
  return (
    <span className="flex min-w-0 max-w-full items-center gap-1.5 font-sans text-[12.5px] leading-[1.4] text-fg-tertiary">
      {initial ? <SourceInitial entry={entry} /> : null}
      <span className="min-w-0 truncate font-medium text-fg-secondary">{entry.source.label}</span>{" "}
      {entry.savedAt ? (
        <>
          <SourceDot />
          <span className="shrink-0 whitespace-nowrap">{entry.savedAt}</span>
        </>
      ) : null}{" "}
    </span>
  );
}

const TILE = cn(
  "group h-full rounded-lg border border-line px-4 py-3.5",
  "transition-colors duration-cd-fast ease-cd motion-reduce:transition-none hover:border-line-strong",
  focusRing,
);
const TILE_TITLE = "font-serif font-semibold text-fg [overflow-wrap:anywhere] [text-wrap:pretty] group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-[3px]";

const PILL = "inline-flex items-center gap-1 rounded-pill px-2 py-0.5 font-sans text-[11.5px] font-medium leading-[1.3]";
const NEW = "border border-[color:var(--cd-hl-line)] bg-[color:var(--cd-hl-bg)] text-fg";

/** Where a picture would be: the source's identity colour, its initial large and its name. */
function HeroFallback({ entry }: { entry: HomeBookmarkEntry }) {
  const label = entry.source.label;
  return (
    <span aria-hidden="true" data-hero-fallback="" className={cn("flex aspect-video w-full flex-col justify-between px-3.5 py-3", identityClass(entry.domain ?? label))}>
      <span className="font-serif text-[2rem] font-semibold leading-none">{label ? [...label][0].toUpperCase() : ""}</span>
      <span className="truncate font-sans text-[12.5px] font-medium leading-[1.3]">{label}</span>
    </span>
  );
}

function RecentTile({ entry, progress }: { entry: HomeBookmarkEntry; progress?: { percent: number; minutesLeft?: number } }) {
  const plain = entry.text.kind === "failed" || entry.text.kind === "private";
  const hero = useHomeHero(plain ? undefined : entry.image);
  const status = plain || progress ? undefined : entry.read ? "read" : entry.readingMinutes ? `${entry.readingMinutes} min read` : undefined;
  return (
    <Link href={entry.href!} className={cn(TILE, "flex flex-col overflow-hidden bg-bg p-0")}>
      <span className="relative block">
        {hero.src ? <HomeHero src={hero.src} onFail={hero.fail} className="aspect-video rounded-none" /> : <HeroFallback entry={entry} />}
        {entry.fresh && !plain && !progress && hero.src ? <span className={cn(PILL, NEW, "absolute left-2 top-2")}>New</span> : null}
      </span>
      {progress ? (
        <span
          role="progressbar"
          aria-valuenow={progress.percent}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`${progress.percent}% read`}
          className="block h-1 w-full bg-bg-inset"
        >
          <span className="block h-full bg-accent" style={{ width: `${progress.percent}%` }} />
        </span>
      ) : null}
      <span className="flex min-w-0 flex-1 flex-col gap-2 px-3.5 py-3">
        <Byline entry={entry} initial={false} />
        <span className={cn(TILE_TITLE, "line-clamp-2 text-[1.0625rem] leading-[1.3] [@container_(max-width:18rem)]:line-clamp-none")}>{entry.title}</span>
        {progress ? (
          <span className="mt-auto font-sans text-[12.5px] leading-[1.4] text-fg-tertiary">
            {progress.minutesLeft ? `${progress.minutesLeft} min left · ` : ""}{progress.percent}% read
          </span>
        ) : status === "read" ? (
          <span className={cn(PILL, "mt-auto self-start bg-bg-inset text-fg-secondary")}>
            <Check aria-hidden="true" className="size-3" />Read
          </span>
        ) : status || (entry.fresh && !plain && !hero.src) ? (
          <span className="mt-auto flex flex-wrap items-center gap-2.5">
            {status ? <span className="font-sans text-[12.5px] leading-[1.4] text-fg-tertiary">{status}</span> : null}
            {entry.fresh && !plain && !hero.src ? <span className={cn(PILL, NEW)}>New</span> : null}
          </span>
        ) : null}
      </span>
    </Link>
  );
}

function TopicTile({ entry }: { entry: HomeBookmarkEntry }) {
  const hero = useHomeHero(entry.image);
  const { text } = entry;
  const preview = text.kind === "cosmic" || text.kind === "publisher" ? text.preview.first : undefined;
  return (
    <Link href={entry.href!} className={cn(TILE, "block bg-bg")}>
      {hero.src ? <HomeHero src={hero.src} onFail={hero.fail} className="float-right mb-2 ml-3 aspect-square w-[30%] [@container_(max-width:18rem)]:float-none [@container_(max-width:18rem)]:ml-0 [@container_(max-width:18rem)]:w-full" /> : null}
      <Byline entry={entry} initial={!hero.src} />
      <span className={cn(TILE_TITLE, "mt-2.5 block text-xl leading-[1.2] tracking-[-.01em]")}>{entry.title}</span>{" "}
      {entry.opener ?? preview ? (
        <span className="mt-2 block font-sans text-[0.90625rem] leading-[1.5] text-fg-secondary [overflow-wrap:anywhere] [text-wrap:pretty]">
          {!entry.opener && text.kind === "publisher" ? <span className="text-fg-tertiary">Page description · </span> : null}
          {entry.opener ?? preview}
        </span>
      ) : null}
    </Link>
  );
}

export function HomeShelf({ section, cards, progress }: { section: HomeSectionEntry; cards: HomeBookmarkEntry[]; progress?: HomeProgress }) {
  const headingId = React.useId();
  const strip = React.useRef<HTMLDivElement>(null);
  const [ends, setEnds] = React.useState({ fits: true, start: true, end: false });

  const measure = React.useCallback(() => {
    const node = strip.current;
    if (!node) return;
    const limit = node.scrollWidth - node.clientWidth;
    setEnds({ fits: limit < 2, start: node.scrollLeft < 2, end: node.scrollLeft > limit - 2 });
  }, []);

  React.useEffect(() => {
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, [measure, cards]);

  const step = (direction: 1 | -1) => {
    const node = strip.current;
    const [first, second] = node?.querySelectorAll<HTMLElement>("li") ?? [];
    if (!node || !second) return;
    const distance = second.offsetLeft - first.offsetLeft;
    const index = direction > 0 ? Math.floor((node.scrollLeft + 2) / distance) + 1 : Math.ceil((node.scrollLeft - 2) / distance) - 1;
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    node.scrollTo({ left: Math.max(0, index * distance), behavior: calm ? "instant" : "smooth" });
  };

  const onKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
    event.preventDefault();
    const direction = event.key === "ArrowRight" ? 1 : -1;
    const tiles = [...event.currentTarget.querySelectorAll<HTMLElement>("a")];
    const current = tiles.indexOf(document.activeElement as HTMLElement);
    if (current < 0) step(direction);
    else tiles[current + direction]?.focus();
  };

  const topic = section.kind === "topic";
  const resuming = progress ? cards.filter((card) => progress.has(card.bookmarkId)).length : 0;
  // A removal can hide every in-progress card before the list is read again.
  const title = resuming > 0 ? "Jump back in" : section.title;
  const arrow = (direction: 1 | -1) => (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={`${direction > 0 ? "Next" : "Previous"} in ${title}`}
      disabled={direction > 0 ? ends.end : ends.start}
      onClick={() => step(direction)}
      className="size-9 !rounded-pill bg-bg-subtle [@media(pointer:coarse)]:size-11"
    >
      {direction > 0 ? <ChevronRight aria-hidden="true" /> : <ChevronLeft aria-hidden="true" />}
    </Button>
  );

  return (
    <section aria-labelledby={headingId} data-home-block={section.key} className="min-w-0 border-b border-line pb-6 pt-5 first:pt-0">
      <div className="flex min-h-9 items-center gap-2 pb-3">
        <div className="min-w-0 flex-1">
          <h2 id={headingId} className="m-0 font-sans text-[1.0625rem] font-semibold leading-[1.3] tracking-[-.015em] text-fg">
            {title}
          </h2>
          {topic ? (
            <p className="m-0 pt-0.5 font-sans text-[12.5px] leading-[1.4] text-fg-tertiary">Based on {section.matchingCount} saves</p>
          ) : resuming > 0 ? (
            <p className="m-0 pt-0.5 font-sans text-[12.5px] leading-[1.4] text-fg-tertiary">
              {resuming} in progress{cards.length > resuming ? ` · ${cards.length - resuming} newest` : ""}
            </p>
          ) : null}
        </div>
        {ends.fits ? null : <div className="flex gap-2 max-[640px]:hidden">{arrow(-1)}{arrow(1)}</div>}
      </div>
      <div
        ref={strip}
        role="group"
        aria-label={`Browse ${title}`}
        tabIndex={0}
        data-home-strip={section.key}
        onScroll={measure}
        onKeyDown={onKeyDown}
        className={cn(STRIP, focusRing)}
      >
        <ul className={cn("m-0 grid list-none grid-flow-col gap-3 p-0", topic ? TOPIC_WIDTHS : RECENT_WIDTHS)}>
          {cards.map((entry) => (
            <li key={entry.key} className="min-w-0 snap-start">
              {topic ? <TopicTile entry={entry} /> : <RecentTile entry={entry} progress={progress?.get(entry.bookmarkId)} />}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
