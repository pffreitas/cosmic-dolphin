"use client";

import * as React from "react";
import Link from "next/link";
import { Bookmark, ChevronDown, ChevronUp, Heart, MessageCircle, Share } from "lucide-react";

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

/**
 * Home's text-only rows — docs/specs/2026-11-27-headline-brief-home.md §5, §7
 * and the approved prototype.
 *
 * Source and age, the complete headline, one brief, the person it came
 * through, then a single wrapping footer: Expand first, the kept actions, and
 * More last. 12px above, 4px below and 4px between groups; 32px targets, 44px
 * at phone width or on a coarse pointer. Nothing here renders an image.
 */

const TOUCH =
  "max-[640px]:min-h-11 max-[640px]:min-w-11 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11";

const ACTION = cn("gap-1.5 px-2 font-medium text-fg-tertiary [&_svg]:size-[15px] nums disabled:opacity-100", TOUCH);

const ROW = cn(
  "-mx-3 flex flex-col gap-1 border-b border-line px-3 pb-1 pt-3 first:pt-0",
  "transition-colors duration-cd-fast ease-cd hover:bg-bg-subtle",
);

function SourceLine({ entry }: { entry: HomeBookmarkEntry }) {
  const label = entry.source.label;
  const text = "font-sans text-[12.5px] font-medium leading-6 text-fg-secondary [overflow-wrap:anywhere]";
  return (
    <div className="-mb-1 flex min-h-6 min-w-0 items-center gap-2">
      {entry.source.href ? (
        <a
          href={entry.source.href}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Open original source: ${label}`}
          className={cn(
            text,
            "-mt-2 inline-flex min-h-8 min-w-8 items-center rounded-xs pt-2 hover:underline hover:underline-offset-[3px]",
            "max-[640px]:-mt-3 max-[640px]:min-h-11 max-[640px]:min-w-11 max-[640px]:pt-3",
            "[@media(pointer:coarse)]:-mt-3 [@media(pointer:coarse)]:min-h-11 [@media(pointer:coarse)]:min-w-11 [@media(pointer:coarse)]:pt-3",
            focusRing,
          )}
        >
          {label}
        </a>
      ) : (
        <span className={cn(text, "min-w-0")}>{label}</span>
      )}
      {entry.savedAt ? (
        <>
          <span aria-hidden="true" className="size-[3px] shrink-0 rounded-pill bg-fg-tertiary" />
          <span className="shrink-0 whitespace-nowrap font-sans text-[12.5px] leading-6 text-fg-tertiary">
            {entry.savedAt}
          </span>
        </>
      ) : null}
    </div>
  );
}

function Headline({ entry, id }: { entry: HomeBookmarkEntry; id: string }) {
  const type = "font-serif text-xl font-semibold leading-[1.3] tracking-[-.01em] text-fg [overflow-wrap:anywhere] [text-wrap:pretty]";
  return (
    <h3 id={id} className="m-0 min-w-0">
      {entry.href ? (
        <Link
          href={entry.href}
          className={cn(
            type,
            "flex min-h-8 items-center rounded-xs hover:underline hover:decoration-line-strong hover:underline-offset-[3px]",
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

function BriefText({ entry, expanded, id }: { entry: HomeBookmarkEntry; expanded: boolean; id: string }) {
  const text = entry.text;
  switch (text.kind) {
    case "cosmic":
      return (
        <p id={id} className="m-0 max-w-[66ch] font-sans text-[15px] leading-[1.65] text-fg [text-wrap:pretty] [overflow-wrap:anywhere]">
          {expanded ? text.preview.full : text.preview.first}
        </p>
      );
    case "publisher":
      return (
        <p id={id} className="m-0 max-w-[66ch] font-sans text-[15px] leading-[1.65] text-fg-secondary [text-wrap:pretty] [overflow-wrap:anywhere]">
          <span className="text-[12.5px] font-medium text-fg-tertiary">Page description · </span>
          {expanded ? text.preview.full : text.preview.first}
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

function SaveButton({ entry, ownerId, offline }: { entry: HomeBookmarkEntry; ownerId: string; offline: boolean }) {
  const reshare = useReshare({ bookmarkId: entry.bookmarkId, saved: entry.saved, offline, ownerId });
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
  menu: React.ReactNode;
}

export function HomeBookmarkRow({ entry, ownerId, heart, expanded, offline, onToggle, onLike, onComment, menu }: HomeBookmarkRowProps) {
  const id = React.useId();
  const titleId = `${id}-title`;
  const briefId = `${id}-brief`;
  const text = entry.text;
  const expandable = (text.kind === "cosmic" || text.kind === "publisher") && text.preview.more;
  const unread = text.kind === "failed" || text.kind === "private";

  return (
    <article aria-labelledby={titleId} data-home-row={entry.key} className={ROW}>
      <SourceLine entry={entry} />
      <div className="flex min-w-0 flex-col gap-1">
        <Headline entry={entry} id={titleId} />
        <BriefText entry={entry} expanded={expanded} id={briefId} />
      </div>
      {entry.actor ? <Attribution actor={entry.actor} /> : null}
      <div className="-mx-2 flex min-w-0 flex-wrap items-start gap-x-2 gap-y-1">
        {expandable ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={expanded}
            aria-controls={briefId}
            aria-label={`${expanded ? "Collapse" : "Expand"} ${text.kind === "publisher" ? "page description" : "brief"}: ${entry.title}`}
            onClick={onToggle}
            className={cn("gap-1 px-2 text-fg-secondary [&_svg]:size-3.5", TOUCH)}
          >
            {expanded ? "Collapse" : "Expand"}
            {expanded ? <ChevronUp aria-hidden="true" /> : <ChevronDown aria-hidden="true" />}
          </Button>
        ) : null}
        <div className="flex min-w-0 flex-[1_1_auto] items-end gap-1">
          {unread ? (
            <span className="flex-1" />
          ) : (
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-0.5">
              <HeartButton heart={heart} title={entry.title} offline={offline} onLike={onLike} />
              <Button type="button" variant="ghost" size="sm" aria-label={`Comments on ${entry.title}`} onClick={onComment} className={ACTION} icon={<MessageCircle aria-hidden="true" />}>
                {entry.commentCount > 0 ? formatSocialCount(entry.commentCount) : null}
              </Button>
              {entry.own ? null : <SaveButton entry={entry} ownerId={ownerId} offline={offline} />}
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
    <article aria-label={`Digest: ${entry.title}`} data-home-row={entry.key} className="my-4">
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

/** A text row's loading shape: source line, a two-line headline, one brief line. */
export function HomeRowSkeleton({ className }: { className?: string }) {
  return (
    <div aria-hidden="true" className={cn("-mx-3 flex flex-col gap-2 border-b border-line px-3 pb-3 pt-3", className)}>
      <Skeleton shape="line" className="h-3 w-40" />
      <Skeleton className="h-5 w-[78%] rounded-xs" />
      <Skeleton className="h-5 w-[46%] rounded-xs" />
      <Skeleton shape="line" className="w-[92%]" />
    </div>
  );
}
