"use client";
import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import { useCommandDialog } from "@/components/providers/command-dialog-provider";
import { SEARCH_INPUT_ID } from "@/components/search/search-view";
export function GlobalKeyboardShortcuts() {
  const { open, setOpen } = useCommandDialog(),
    pathname = usePathname(),
    router = useRouter();
  React.useEffect(() => {
    const handle = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() !== "k" ||
        (!event.metaKey && !event.ctrlKey) ||
        event.isComposing
      )
        return;
      event.preventDefault();
      if (pathname === "/search") {
        document.getElementById(SEARCH_INPUT_ID)?.focus();
        return;
      }
      if (window.matchMedia("(min-width: 768px)").matches) setOpen(!open);
      else router.push("/search");
    };
    document.addEventListener("keydown", handle);
    return () => document.removeEventListener("keydown", handle);
  }, [open, setOpen, pathname, router]);
  return null;
}
