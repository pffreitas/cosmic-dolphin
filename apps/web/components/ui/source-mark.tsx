"use client";

import * as React from "react";

import { sourceIdentity } from "@/lib/identity";
import { useBrokenImage } from "@/lib/use-broken-image";
import { cn } from "@/lib/utils";

export interface SourceMarkProps
  extends Omit<React.HTMLAttributes<HTMLSpanElement>, "children"> {
  /** `metadata.openGraph.favicon`. Missing or broken falls back to the letter. */
  src?: string | null;
  /** The site's domain, never the name its page gives. */
  domain: string;
  size?: 16 | 22;
}

/**
 * A website: its icon, or else its letter on its identity colour. A rounded
 * square, because circles are people. Decoration: the site's name is always
 * written beside it.
 */
export function SourceMark({ className, src, domain, size = 16, ...props }: SourceMarkProps) {
  const { broken, ref, onError } = useBrokenImage(src);
  const icon = broken ? undefined : src;
  const identity = sourceIdentity(domain);

  return (
    <span
      aria-hidden="true"
      data-source-mark=""
      className={cn(
        "inline-grid shrink-0 place-items-center overflow-hidden rounded-xs font-sans font-semibold leading-none",
        // cd-type-allow: a letter drawn as a picture (the source mark)
        size === 16 ? "size-4 text-[11px]" : "size-[22px] text-[12px]",
        icon || !identity ? "bg-bg-inset" : identity.className,
        className,
      )}
      {...props}
    >
      {icon ? (
        // A plain <img>, not next/image: icons come from any publisher's host,
        // and next/image would need every one of them in next.config.js.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          ref={ref}
          alt=""
          src={icon}
          width={size}
          height={size}
          loading="lazy"
          decoding="async"
          className="size-full object-contain"
          onError={onError}
        />
      ) : (
        identity?.letter
      )}
    </span>
  );
}
