"use client";

import * as React from "react";
import * as AvatarPrimitive from "@radix-ui/react-avatar";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";
import { identityClass, initials } from "@/lib/identity";

/**
 * Avatar — see docs/design-system/components.md#avatar.
 *
 *   inline    22px   inside a provenance row
 *   default   26px   everywhere else
 *   lg        36px   comment threads
 *
 * Falls back to initials, never to a generic silhouette. The initials sit on
 * the person's identity hue (`lib/identity.ts`). Both come from `name`, so the
 * same person has the same letters and colour on every surface, here and in the
 * mobile app.
 */
const avatarVariants = cva(
  "relative flex shrink-0 overflow-hidden rounded-pill bg-bg-inset",
  {
    variants: {
      size: {
        // cd-type-allow-start: initials are letters drawn as a picture, 11px at least
        inline: "size-[22px] text-[11px]",
        default: "size-[26px] text-[11px]",
        lg: "size-9 text-[13px]",
        // cd-type-allow-end
      },
    },
    defaultVariants: { size: "default" },
  },
);

export interface AvatarProps
  extends React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Root>,
    VariantProps<typeof avatarVariants> {}

const Avatar = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Root>,
  AvatarProps
>(({ className, size, ...props }, ref) => (
  <AvatarPrimitive.Root
    ref={ref}
    className={cn(avatarVariants({ size }), className)}
    {...props}
  />
));
Avatar.displayName = AvatarPrimitive.Root.displayName;

const AvatarImage = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Image>,
  React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Image>
>(({ className, ...props }, ref) => (
  <AvatarPrimitive.Image
    ref={ref}
    className={cn("aspect-square h-full w-full object-cover", className)}
    {...props}
  />
));
AvatarImage.displayName = AvatarPrimitive.Image.displayName;

export interface AvatarFallbackProps
  extends Omit<
    React.ComponentPropsWithoutRef<typeof AvatarPrimitive.Fallback>,
    "children"
  > {
  /** The person's name as it is written beside the avatar. */
  name: string;
}

const AvatarFallback = React.forwardRef<
  React.ElementRef<typeof AvatarPrimitive.Fallback>,
  AvatarFallbackProps
>(({ className, name, ...props }, ref) => (
  <AvatarPrimitive.Fallback
    ref={ref}
    className={cn(
      "flex h-full w-full items-center justify-center rounded-pill",
      "font-sans text-[length:inherit] font-semibold uppercase",
      identityClass(name),
      className,
    )}
    {...props}
  >
    {initials(name)}
  </AvatarPrimitive.Fallback>
));
AvatarFallback.displayName = AvatarPrimitive.Fallback.displayName;

export { Avatar, AvatarImage, AvatarFallback, avatarVariants };
