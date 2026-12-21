"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowUpRight, Bookmark, ChevronDown, ChevronUp, Heart, MessageCircle, Share } from "lucide-react";

import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { focusRing } from "@/components/ui/focus-ring";
import { useOptionalToast } from "@/components/ui/toast";
import { AiCallout, AiKeyPoint, AiKeyPoints } from "@/components/ai/ai-callout";
import { ProvenanceRow } from "@/components/provenance-row";
import { PrivateLinkNote } from "@/components/bookmark/private-link-note";
import { formatSocialCount } from "@/components/social/action-row";
import { useReshare } from "@/components/social/use-reshare";
import type { HomeHeart } from "@/lib/store/slices/homeSlice";
import type { HomeBookmarkEntry, HomeDigestEntry } from "./home-data";
import { HomeHero, useHomeHero } from "./home-hero";
import { SourceDot, SourceInitial } from "./home-shelf";

/**
 * Home's stories: docs/specs/2026-12-20-home-feed.md §7 and its prototype.
 *
 * Source and age, the complete headline, one line of copy, the person it came
 * through and an optional hero, then a single wrapping footer: Brief first,
 * the kept actions, and More last. 32px targets, 44px at phone width or on a
 * coarse pointer.
 *
 * The hero sits beside the copy only while the feed column is wide in rem, so
 * it stacks below on a phone and at the largest text sizes.
 */

const TOUCH =
  "max-[640px]:min-h-11 max-[640px]:min-w-11 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11";

const ACTION = cn("gap-1.5 px-2 font-medium text-fg-tertiary [&_svg]:size-[15px] nums disabled:opacity-100", TOUCH);

const ROW = "flex flex-col gap-1.5 border-b border-line pb-3 pt-6 first:pt-0 max-[640px]:pb-2 max-[640px]:pt-5";

function SourceLine({ entry }: { entry: HomeBookmarkEntry }) {
  const label = entry.source.label;
  const text = "font-sans text-[12.5px] font-medium leading-6 text-fg-secondary [overflow-wrap:anywhere]";
  return (
    <div className="flex min-h-6 min-w-0 items-center gap-2">
      <SourceInitial entry={entry} className="size-[22px]" />
      {entry.source.href ? (
        <a
          href={entry.source.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open original source: ${label}`}
          className={cn(
            text,
            "-my-1 inline-flex min-h-8 min-w-8 items-center gap-1 rounded-xs hover:underline hover:underline-offset-[3px]",
            "max-[640px]:-my-2.5 max-[640px]:min-h-11 max-[640px]:min-w-11",
            "[@media(pointer:coarse)]:-my-2.5 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11",
            focusRing,
          )}
        >
          {label}
          <ArrowUpRight aria-hidden="true" className="size-3 shrink-0 text-fg-tertiary" />
        </a>
      ) : (
        <span className={cn(text, "min-w-0")}>{label}</span>
      )}
      {entry.savedAt ? (
        <>
          <SourceDot />
          <span className="shrink-0 whitespace-nowrap font-sans text-[12.5px] leading-6 text-fg-tertiary">
            {entry.savedAt}
          </span>
        </>
      ) : null}
    </div>
  );
}

function Headline({ entry, id }: { entry: HomeBookmarkEntry; id: string }) {
  const type = cn(
    "font-serif text-[2.25rem] font-semibold leading-[1.12] tracking-[-.022em] text-fg [overflow-wrap:anywhere] [text-wrap:balance]",
    "[@container_(max-width:36rem)]:text-[1.75rem]",
  );
  return (
    <h3 id={id} className="m-0 min-w-0">
      {entry.href ? (
        <Link
          href={entry.href}
          className={cn(
            type,
            "block min-h-8 rounded-xs hover:underline hover:decoration-line-strong hover:underline-offset-[3px]",
            "max-[640px]:min-h-11 [@media(pointer:coarse)]:min-h-11",
            focusRing,
          )}
        >
          {entry.title}
        </Link>
      ) : (
        <span className={cn(type, "block")}>{entry.title}</span>
      )}
    </h3>
  );
}

const COPY = "m-0 max-w-[66ch] font-sans text-[1.0625rem] leading-[1.53] text-fg-secondary [text-wrap:pretty] [overflow-wrap:anywhere] [@container_(max-width:36rem)]:text-base";

/** What stands under the headline while the original text is closed. */
function Opener({ entry, id }: { entry: HomeBookmarkEntry; id: string }) {
  const text = entry.text;
  if (entry.opener) return <p id={id} className={COPY}>{entry.opener}</p>;
  switch (text.kind) {
    case "cosmic":
      return <p id={id} className={COPY}>{text.preview.first}</p>;
    case "publisher":
      return (
        <p id={id} className={COPY}>
          <span className="text-fg-tertiary">Page description · </span>
          {text.preview.first}
        </p>
      );
    case "private":
      return (
        <PrivateLinkNote>
          <span className="font-medium text-fg">Private link.</span> Cosmic couldn&apos;t read this page. Your
          title is shown.
        </PrivateLinkNote>
      );
    case "failed":
      return (
        <div role="note" className="flex flex-col items-start gap-2 rounded-md border border-line bg-bg-subtle px-3 py-2.5">
          <p className="m-0 font-sans text-[13px] leading-[1.5] text-fg-secondary">
            <span className="font-medium text-fg">Cosmic couldn&apos;t read this page.</span> Your link is safe. Open the
            original, or open the bookmark to paste its text.
          </p>
          {entry.source.href ? (
            <Button size="sm" asChild className={TOUCH}>
              <a href={entry.source.href} target="_blank" rel="noopener noreferrer">
                Open original
              </a>
            </Button>
          ) : null}
        </div>
      );
    default:
      return null;
  }
}

/** The original text, whole, under both the copy and the hero. */
function OriginalText({ label, full, id }: { label: string; full: string; id: string }) {
  return (
    <div className="col-span-full mt-1 flex flex-col gap-1 rounded-md bg-bg-subtle px-4 py-3.5">
      <span className="font-sans text-[12.5px] font-semibold leading-[1.4] text-fg-secondary">{label}</span>
      <p id={id} className="m-0 max-w-[66ch] font-serif text-[1.0625rem] leading-[1.6] text-fg [text-wrap:pretty] [overflow-wrap:anywhere]">
        {full}
      </p>
    </div>
  );
}

function Attribution({ actor }: { actor: NonNullable<HomeBookmarkEntry["actor"]> }) {
  const initials = actor.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("");
  return (
    <p className="m-0 flex min-w-0 flex-wrap items-center gap-x-[7px] font-sans text-[12.5px] leading-6 text-fg-secondary">
      <Avatar size="inline" aria-hidden="true">
        {actor.avatarUrl ? <AvatarImage src={actor.avatarUrl} alt="" /> : null}
        <AvatarFallback seed={actor.name}>{initials}</AvatarFallback>
      </Avatar>
      <Link href={actor.href} className={cn("inline-flex min-h-8 items-center rounded-xs font-medium text-fg [overflow-wrap:anywhere] hover:underline", TOUCH, focusRing)}>
        {actor.name}
      </Link>{" "}
      <span>{actor.action}</span>
    </p>
  );
}

export function HeartButton({
  heart,
  title,
  offline,
  onLike,
}: {
  heart: HomeHeart;
  title: string;
  offline: boolean;
  onLike: () => void;
}) {
  if (!heart.known) {
    return (
      <Button type="button" variant="ghost" size="sm" disabled aria-label="Likes unavailable" className={ACTION} icon={<Heart aria-hidden="true" />}>
        {heart.count > 0 ? formatSocialCount(heart.count) : null}
      </Button>
    );
  }
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={offline || heart.pending}
      aria-pressed={heart.liked}
      aria-label={`Like on ${title}`}
      onClick={onLike}
      className={cn(ACTION, heart.liked && "text-like hover:text-like [&_svg]:fill-current")}
      icon={<Heart aria-hidden="true" />}
    >
      {heart.count > 0 ? formatSocialCount(heart.count) : null}
    </Button>
  );
}

function ShareButton({ url, title, offline }: { url: string; title: string; offline: boolean }) {
  const toast = useOptionalToast();
  const alive = React.useRef(true);
  React.useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);
  const share = async () => {
    try {
      await navigator.clipboard.writeText(url);
      if (!alive.current) return;
      toast?.toast({ title: "Link copied", description: url });
    } catch {
      if (!alive.current) return;
      toast?.toast({ title: "Couldn't copy the link", description: url, variant: "danger" });
    }
  };
  return (
    <Button type="button" variant="ghost" size="sm" disabled={offline} aria-label={`Share on ${title}`} onClick={share} className={ACTION} icon={<Share aria-hidden="true" />} />
  );
}

function SaveButton({ entry, ownerId, offline, onSaved }: { entry: HomeBookmarkEntry; ownerId: string; offline: boolean; onSaved: () => void }) {
  const reshare = useReshare({ bookmarkId: entry.bookmarkId, saved: entry.saved, offline, ownerId, onSaved });
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      disabled={offline && !reshare.saved}
      aria-pressed={reshare.saved}
      aria-disabled={reshare.saved || undefined}
      onClick={() => reshare.onSaveChange(true)}
      className={cn(ACTION, reshare.saved && "text-accent hover:text-accent")}
      icon={<Bookmark aria-hidden="true" />}
    >
      {reshare.saved ? "Saved" : "Save"}
    </Button>
  );
}

export interface HomeBookmarkRowProps {
  entry: HomeBookmarkEntry;
  ownerId: string;
  heart: HomeHeart;
  expanded: boolean;
  offline: boolean;
  onToggle: () => void;
  onLike: () => void;
  onComment: () => void;
  onSaved: () => void;
  menu: React.ReactNode;
}

export function HomeBookmarkRow({ entry, ownerId, heart, expanded, offline, onToggle, onLike, onComment, onSaved, menu }: HomeBookmarkRowProps) {
  const id = React.useId();
  const titleId = `${id}-title`;
  const briefId = `${id}-brief`;
  const hero = useHomeHero(entry.image);
  const text = entry.text;
  const original = text.kind === "cosmic" || text.kind === "publisher" ? text : undefined;
  const expandable = original !== undefined && (entry.opener !== undefined || original.preview.more);
  const open = expandable && expanded;
  const originalName = original?.kind === "publisher" ? "Description" : "Brief";
  const unread = text.kind === "failed" || text.kind === "private";

  return (
    <article aria-labelledby={titleId} data-home-row={entry.key} data-home-block={entry.key} className={ROW}>
      <div
        className={cn(
          "grid min-w-0 grid-cols-1 gap-y-3",
          hero.src && "items-center gap-x-7 [@container_(min-width:36.01rem)]:grid-cols-[minmax(0,1fr)_36%]",
        )}
      >
        <div className="flex min-w-0 flex-col gap-2">
          <SourceLine entry={entry} />
          <Headline entry={entry} id={titleId} />
          {open ? null : <Opener entry={entry} id={briefId} />}
          {entry.actor ? <Attribution actor={entry.actor} /> : null}
        </div>
        {hero.src ? <HomeHero src={hero.src} onFail={hero.fail} className="aspect-video" /> : null}
        {open && original ? (
          <OriginalText id={briefId} label={original.kind === "publisher" ? "Page description" : "Cosmic Brief"} full={original.preview.full} />
        ) : null}
      </div>
      <div className="-mx-2 flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1">
        {expandable ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={open}
            aria-controls={briefId}
            aria-label={`${open ? "Less" : originalName}: ${entry.title}`}
            onClick={onToggle}
            className={cn("gap-1 px-2 font-semibold text-accent hover:text-accent [&_svg]:size-3.5", TOUCH)}
          >
            {open ? "Less" : originalName}
            {open ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
          </Button>
        ) : null}
        <div className="flex min-w-0 flex-[1_1_auto] items-end gap-1">
          {unread ? (
            <span className="flex-1" />
          ) : (
            <div className="flex min-w-0 flex-1 flex-wrap items-center justify-end gap-0.5">
              <HeartButton heart={heart} title={entry.title} offline={offline} onLike={onLike} />
              <Button type="button" variant="ghost" size="sm" aria-label={`Comments on ${entry.title}`} onClick={onComment} className={ACTION} icon={<MessageCircle aria-hidden="true" />}>
                {entry.commentCount > 0 ? formatSocialCount(entry.commentCount) : null}
              </Button>
              {entry.own ? null : <SaveButton entry={entry} ownerId={ownerId} offline={offline} onSaved={onSaved} />}
              {entry.shareUrl ? <ShareButton url={entry.shareUrl} title={entry.title} offline={offline} /> : null}
            </div>
          )}
          <span className="shrink-0">{menu}</span>
        </div>
      </div>
    </article>
  );
}

export function HomeDigestRow({ entry, heart, offline, onLike }: { entry: HomeDigestEntry; heart: HomeHeart; offline: boolean; onLike: () => void }) {
  return (
    <article aria-label={`Digest: ${entry.title}`} data-home-row={entry.key} data-home-block={entry.key} className="my-5">
      <AiCallout
        label="This week in your library"
        footer={
          <div className="flex flex-col gap-3">
            <ProvenanceRow
              className="[&_a]:min-h-8 max-[640px]:[&_a]:min-h-11 [@media(pointer:coarse)]:[&_a]:min-h-11 [&_a_span]:whitespace-normal [&_a_span]:overflow-visible [&_a_span]:[text-overflow:clip]"
              lead="Built from"
              sources={entry.sources.map((source) => ({
                domain: source.domain,
                href: source.href,
                title: source.title,
              }))}
            />
            <div className="-ml-2 flex flex-wrap items-center gap-0.5">
              <HeartButton heart={heart} title={entry.title} offline={offline} onLike={onLike} />
            </div>
          </div>
        }
      >
        <h3 className="m-0 mb-2 font-serif text-xl font-semibold leading-[1.3] tracking-[-.01em] text-fg [overflow-wrap:anywhere]">
          {entry.title}
        </h3>
        {entry.summary ? (
          <p className="m-0 font-sans text-sm leading-[1.6] text-fg-secondary">{entry.summary}</p>
        ) : null}
        {entry.keyPoints.length > 0 ? (
          <AiKeyPoints className="mt-3">
            {entry.keyPoints.map((point, index) => (
              <AiKeyPoint key={index} term={point.term}>
                {point.text}
              </AiKeyPoint>
            ))}
          </AiKeyPoints>
        ) : null}
      </AiCallout>
    </article>
  );
}

/** A story's loading shape: source line, a two-line headline, one line of copy. */
export function HomeRowSkeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("flex flex-col gap-3 border-b border-line pb-8 pt-6", className)}>
      <Skeleton shape="line" className="h-3 w-40" />
      <Skeleton className="h-8 w-[88%] rounded-xs" />
      <Skeleton className="h-8 w-[56%] rounded-xs" />
      <Skeleton shape="line" className="w-[92%]" />
    </div>
  );
}
