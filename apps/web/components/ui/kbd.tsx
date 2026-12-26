import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * Kbd — see docs/design-system/components.md#kbd.
 *
 * Mono, `label` size at 400, `--cd-border-strong` with a 2px bottom border, `--cd-radius-xs`.
 * Used in the header search chip and the command palette. Shortcuts are shown,
 * not hidden — this product is for people who will learn them.
 */
const Kbd = React.forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement>>(
  ({ className, ...props }, ref) => (
    <kbd
      ref={ref}
      className={cn(
        "inline-flex min-w-[18px] items-center justify-center rounded-xs",
        "border border-b-2 border-line-strong bg-bg-panel px-1 pb-px",
        "type-label font-mono font-normal leading-[1.2] text-fg-secondary",
        className,
      )}
      {...props}
    />
  ),
);
Kbd.displayName = "Kbd";

export { Kbd };
