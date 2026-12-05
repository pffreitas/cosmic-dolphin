"use client";
import { usePathname, useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { useCommandDialog } from "@/components/providers/command-dialog-provider";
import { SEARCH_INPUT_ID } from "@/components/search/search-view";
import { OMNIBOX_INPUT_ID } from "@/lib/chrome-actions";
export function HeaderOmnibox({ className }: { className?: string }) {
  const pathname = usePathname(),
    router = useRouter(),
    { setOpen } = useCommandDialog();
  return (
    <Button
      id={OMNIBOX_INPUT_ID}
      variant="secondary"
      className={`min-h-11 w-full justify-between ${className ?? ""}`}
      aria-label="Search all your saves"
      aria-keyshortcuts="Meta+K Control+K"
      onClick={() => {
        if (pathname === "/search") {
          document.getElementById(SEARCH_INPUT_ID)?.focus();
          return;
        }
        if (window.matchMedia("(min-width: 768px)").matches) setOpen(true);
        else router.push("/search");
      }}
    >
      <span className="flex items-center gap-2">
        <Search aria-hidden="true" className="size-4" />
        Search
      </span>
      <Kbd className="max-md:hidden" aria-hidden="true">
        ⌘K
      </Kbd>
    </Button>
  );
}
