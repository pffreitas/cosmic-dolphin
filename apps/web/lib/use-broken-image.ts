import * as React from "react";

/**
 * Whether this picture failed to load. Put `ref` and `onError` on the `<img>`.
 * A new `src` is tried afresh.
 */
export function useBrokenImage(src: string | null | undefined) {
  const [failed, setFailed] = React.useState<string>();
  const onError = React.useCallback(() => setFailed(src ?? undefined), [src]);
  // An image in the server's HTML can fail before React listens for it.
  const ref = React.useCallback(
    (node: HTMLImageElement | null) => {
      if (node?.complete && node.naturalWidth === 0) onError();
    },
    [onError],
  );
  return { broken: Boolean(src) && src === failed, ref, onError };
}
