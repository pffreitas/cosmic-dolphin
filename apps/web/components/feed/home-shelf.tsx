import Link from "next/link";

import { cn } from "@/lib/utils";
import { focusRing } from "@/components/ui/focus-ring";
import type { HomeShelfSection } from "./home-data";

/**
 * One Home section as a shelf - docs/design-system/pages.md § Home.
 *
 * Every section renders this way whatever its kind: the server writes the
 * title and picks the order. The cards are `PickUp`'s, but the strip scrolls
 * at every width because a shelf holds up to fifteen of them. The strip keeps
 * 4px of padding so the focus ring, drawn outside each card, is not clipped by
 * the scroll container.
 */
export function HomeShelf({ section }: { section: HomeShelfSection }) {
  const headingId = `home-shelf-${section.kind}`;
  return (
    <section aria-labelledby={headingId} className="min-w-0">
      <h2
        id={headingId}
        className="m-0 pb-2 font-sans text-[13px] font-semibold leading-none tracking-[-.005em] text-fg"
      >
        {section.title}
      </h2>
      <ul
        className={cn(
          "-m-1 grid list-none auto-cols-[240px] grid-flow-col gap-3 p-1",
          "snap-x snap-mandatory scroll-px-1 overflow-x-auto overscroll-x-contain [scrollbar-width:thin]",
          "max-[640px]:-mx-4 max-[640px]:auto-cols-[68%] max-[640px]:scroll-px-4 max-[640px]:px-4",
          "max-[640px]:[scrollbar-width:none] max-[640px]:[&::-webkit-scrollbar]:hidden",
        )}
      >
        {section.entries.map((entry) => (
          <li key={entry.key} className="min-w-0 snap-start">
            <Link
              href={entry.href!}
              className={cn(
                "group flex h-full flex-col gap-3.5 rounded-md border border-line bg-bg-panel px-4 py-3.5",
                "transition-colors duration-cd-fast ease-cd hover:border-line-strong",
                focusRing,
              )}
            >
              <span className="line-clamp-2 font-serif text-[17px] font-semibold leading-[1.35] text-fg [overflow-wrap:anywhere] group-hover:underline group-hover:decoration-line-strong group-hover:underline-offset-[3px]">
                {entry.title}
              </span>{" "}
              <span className="mt-auto flex min-w-0 items-center gap-2 font-sans text-[12.5px] leading-none text-fg-tertiary">
                {entry.domain ? <span className="min-w-0 truncate">{entry.domain}</span> : null}{" "}
                {entry.domain && entry.savedAt ? (
                  <span aria-hidden="true" className="size-[3px] shrink-0 rounded-pill bg-fg-tertiary" />
                ) : null}{" "}
                {entry.savedAt ? <span className="shrink-0 whitespace-nowrap">{entry.savedAt}</span> : null}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
