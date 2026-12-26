import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * A card's hero source until it fails to load. The state belongs to the card,
 * because losing the image also changes what the card draws around it.
 */
export function useHomeHero(image: string | undefined) {
  const [failed, setFailed] = React.useState<string>();
  const fail = React.useCallback(() => setFailed(image), [image]);
  return { src: image === failed ? undefined : image, fail };
}

/** Decorative: the headline names the story, so the image says nothing. */
export function HomeHero({ src, onFail, className }: { src: string; onFail: () => void; className?: string }) {
  // An image in the server's HTML can fail before React listens for it.
  const checkEarlyFailure = React.useCallback((node: HTMLImageElement | null) => {
    if (node?.complete && node.naturalWidth === 0) onFail();
  }, [onFail]);
  return (
    // A plain <img>: heroes come from any publisher's host, and next/image
    // would need every one of them in next.config.js.
    // eslint-disable-next-line @next/next/no-img-element
    <img
      ref={checkEarlyFailure}
      data-home-hero=""
      src={src}
      alt=""
      loading="lazy"
      decoding="async"
      onError={onFail}
      className={cn("block w-full rounded-md bg-bg-inset object-cover object-center", className)}
    />
  );
}
