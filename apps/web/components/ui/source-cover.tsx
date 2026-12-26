import { sourceIdentity } from "@/lib/identity";
import { cn } from "@/lib/utils";

export interface SourceCoverProps {
  /** The site's domain, never the name its page gives. */
  domain: string;
  /** The source's name. A tile passes it; a small thumbnail shows only the letter. */
  name?: string;
  className?: string;
}

/**
 * Stands where a save's picture is missing or would not load, and fills the box
 * it is put in. An unknown source is a plain box. Decoration: the save's title
 * and source are written elsewhere.
 */
export function SourceCover({ domain, name, className }: SourceCoverProps) {
  const identity = sourceIdentity(domain);
  return (
    <span
      aria-hidden="true"
      data-source-cover=""
      className={cn(
        "flex size-full min-w-0 flex-col",
        name ? "items-start justify-between px-3.5 py-3" : "items-center justify-center",
        identity?.className ?? "bg-bg-inset",
        className,
      )}
    >
      {identity ? (
        <>
          {/* cd-type-allow: the cover's letter, drawn as a picture */}
          <span className={cn("font-serif font-semibold leading-none", name ? "text-[44px]" : "text-[24px]")}>{identity.letter}</span>
          {name ? <span className="type-section max-w-full truncate leading-4">{name}</span> : null}
        </>
      ) : null}
    </span>
  );
}
