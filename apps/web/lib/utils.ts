import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"
import { TYPE_CLASSES } from "./type-roles.mjs"

// A role is one class, so two of them conflict and the later one stays. Weight,
// leading and colour beside a role are left alone. `type-lead-narrow` is only a
// size: it sits beside `type-lead`, and a later role takes it away.
const NARROW = "lead-narrow"
const twMerge = extendTailwindMerge<"cd-type" | "cd-type-narrow">({
  extend: {
    classGroups: {
      "cd-type": [{ type: TYPE_CLASSES.filter((name) => name !== NARROW) }],
      "cd-type-narrow": [{ type: [NARROW] }],
    },
    conflictingClassGroups: { "cd-type": ["cd-type-narrow"] },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
