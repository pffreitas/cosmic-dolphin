"use client";

import * as React from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check } from "lucide-react";

import { cn } from "@/lib/utils";
import { focusRing } from "@/components/ui/focus-ring";
import { touchTarget } from "@/components/ui/touch-target";

export interface CheckboxProps
  extends React.ComponentPropsWithoutRef<typeof CheckboxPrimitive.Root> {
  /** Reveals or hides the drawn box. The 32px target stays either way. */
  boxClassName?: string;
}

/**
 * Checkbox — see docs/design-system/components.md#checkbox.
 *
 * The control is a 32px target with an 18px box drawn in its centre, so the
 * hit area and the focus ring do not depend on what the box looks like.
 * `children` share that centre and sit under the box: the Library puts its
 * unread dot there and shows the box on hover.
 */
const Checkbox = React.forwardRef<
  React.ElementRef<typeof CheckboxPrimitive.Root>,
  CheckboxProps
>(({ className, boxClassName, children, ...props }, ref) => (
  <CheckboxPrimitive.Root
    ref={ref}
    className={cn(
      "group/checkbox peer flex size-8 shrink-0 items-center justify-center rounded-sm",
      "disabled:cursor-not-allowed disabled:opacity-50",
      focusRing,
      touchTarget,
      className,
    )}
    {...props}
  >
    {children}
    <span
      aria-hidden="true"
      className={cn(
        "flex size-[18px] items-center justify-center rounded-xs border border-line-strong bg-bg-panel",
        "group-data-[state=checked]/checkbox:border-accent-fill group-data-[state=checked]/checkbox:bg-accent-fill group-data-[state=checked]/checkbox:text-accent-fg",
        boxClassName,
      )}
    >
      <CheckboxPrimitive.Indicator>
        <Check className="size-3 [stroke-width:2.4]" />
      </CheckboxPrimitive.Indicator>
    </span>
  </CheckboxPrimitive.Root>
));
Checkbox.displayName = CheckboxPrimitive.Root.displayName;

export { Checkbox };
