"use client";

import * as React from "react";
import { Eye, EyeOff } from "lucide-react";

import { cn } from "@/lib/utils";
import { focusRing } from "./focus-ring";
import { Input, type InputProps } from "./input";

/** A password field with the button that shows what was typed. */
const PasswordInput = React.forwardRef<
  HTMLInputElement,
  Omit<InputProps, "type">
>(({ className, disabled, ...props }, ref) => {
  const [shown, setShown] = React.useState(false);
  const Icon = shown ? EyeOff : Eye;
  return (
    <div className="relative">
      <Input
        ref={ref}
        type={shown ? "text" : "password"}
        disabled={disabled}
        className={cn("pr-10", className)}
        {...props}
      />
      <button
        type="button"
        disabled={disabled}
        onClick={() => setShown(!shown)}
        aria-label={shown ? "Hide password" : "Show password"}
        aria-pressed={shown}
        className={cn(
          "touch-target absolute right-1 top-1/2 flex size-8 -translate-y-1/2 items-center justify-center rounded-sm",
          "text-fg-tertiary transition-colors duration-cd-fast ease-cd hover:text-fg-secondary",
          "disabled:pointer-events-none disabled:opacity-45",
          focusRing,
        )}
      >
        <Icon aria-hidden="true" className="size-4" />
      </button>
    </div>
  );
});
PasswordInput.displayName = "PasswordInput";

export { PasswordInput };
