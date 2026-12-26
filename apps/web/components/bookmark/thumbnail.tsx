"use client";

import * as React from "react";

import { SourceCover } from "@/components/ui/source-cover";
import { useBrokenImage } from "@/lib/use-broken-image";
import { cn } from "@/lib/utils";

/**
 * The thumbnail box shared by the feed item and the library row.
 *
 * Source: `metadata.openGraph.image`. When there is none — or when it fails to
 * load — the box holds its geometry and shows the source's cover rather than
 * collapsing, because a thumbnail that disappears reflows the row around it and
 * the list stops being scannable.
 *
 * Sizes come from the caller: 132×88 in a feed item, full-width × 210 for
 * video, 88×64 in a library row. Radius too: `md` in the feed, `sm` in the
 * Library.
 *
 * Always decorative. The title beside it is the accessible name, so the image
 * carries an empty alt and never repeats it.
 */
export interface ThumbnailProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "children"> {
  src?: string | null;
  /** The site's domain, for the cover. */
  domain: string;
  /** The source's name on the cover, for a box as large as a tile. */
  name?: string;
  /** Bottom-right badge — a video's mono duration. */
  badge?: React.ReactNode;
}

const Thumbnail = React.forwardRef<HTMLDivElement, ThumbnailProps>(
  ({ className, src, domain, name, badge, ...props }, ref) => {
    const image = useBrokenImage(src);
    const showImage = Boolean(src) && !image.broken;

    return (
      <div
        ref={ref}
        className={cn(
          "relative shrink-0 overflow-hidden border border-line",
          className,
        )}
        {...props}
      >
        {showImage ? (
          // A plain <img>, not next/image: Open Graph images come from
          // arbitrary third-party hosts and next/image would need every one of
          // them allow-listed in next.config.js.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            ref={image.ref}
            alt=""
            src={src as string}
            loading="lazy"
            decoding="async"
            className="size-full object-cover"
            onError={image.onError}
          />
        ) : (
          // The badge takes the bottom-right corner, so the name stops short of it.
          <SourceCover domain={domain} name={name} className={badge && name ? "pr-20" : undefined} />
        )}
        {badge ? (
          // A solid panel chip rather than the prototype's fixed dark scrim:
          // a white-on-black badge only has its contrast in light mode, and
          // there is no "always light" token to spend on it.
          <span
            className={cn(
              "absolute bottom-1.5 right-1.5 z-[1] rounded-xs border border-line",
              "bg-bg-panel px-1.5 py-0.5 type-label nums font-medium text-fg",
            )}
          >
            {badge}
          </span>
        ) : null}
      </div>
    );
  },
);
Thumbnail.displayName = "Thumbnail";

export { Thumbnail };