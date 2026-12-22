import * as React from "react";
import Link from "next/link";

import { cn } from "@/lib/utils";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Skeleton } from "@/components/ui/skeleton";
import { focusRing } from "@/components/ui/focus-ring";

/**
 * Home's rail — docs/design-system/pages.md § Home.
 *
 * Your topics this week · People you follow. Continue reading used to open the
 * rail; it now leads the first shelf of the Stream as *Jump back in*, because
 * finishing is what the ranker is tuned for and the thing it optimises should
 * not sit in the margin.
 *
 * **Nothing here is unique.** Below 900px the rail is not rendered at all, and
 * the page's definition of done says that costs the reader nothing — so every
 * destination in it is a link to somewhere they can already get: a bookmark's
 * own detail route, search, a profile. The rail is a shortcut, never a home.
 *
 * A server component on purpose: it holds no state, it takes its percentages
 * and counts already computed, and shipping it as a client component would put
 * three lists' worth of JavaScript on the page to render three lists of links.
 */

export interface RailTopic {
  topic: string;
  count: number;
  /** Where the topic leads. See the note in `home-view.tsx`. */
  href: string;
}

export interface RailPerson {
  id: string;
  handle: string;
  name: string;
  avatarUrl?: string | null;
  href: string;
  savesThisWeek: number;
}

export interface HomeRailProps {
  topics: RailTopic[];
  people: RailPerson[];
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="m-0 pb-2.5 font-sans text-[13px] font-semibold leading-none tracking-[-.005em] text-fg">
      {children}
    </h2>
  );
}

function Section({
  label,
  children,
}: {
  label: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section className="min-w-0">
      <SectionLabel>{label}</SectionLabel>
      {children}
    </section>
  );
}

const EMPTY_NOTE =
  "m-0 font-sans text-[12.5px] leading-[1.5] text-fg-tertiary";

export function HomeRail({ topics, people }: HomeRailProps) {
  return (
    <aside
      aria-label="Reading context"
      /*
        The rail drops entirely below 900px — the breakpoint the page's grid
        uses, not a Tailwind screen, because 900 is where the 680px feed column
        plus a 268px rail plus a 32px gap stops fitting.
      */
      className="hidden min-w-0 flex-col gap-7 min-[900px]:flex"
    >
      <Section label="Your topics this week">
        {topics.length === 0 ? (
          <p className={EMPTY_NOTE}>
            Topics appear once the pipeline has tagged a few saves.
          </p>
        ) : (
          <ul className="-mx-2 m-0 flex list-none flex-col p-0">
            {topics.map((topic) => (
              <li key={topic.topic}>
                <Link
                  href={topic.href}
                  className={cn(
                    "flex items-baseline justify-between gap-3 rounded-sm px-2 py-[7px]",
                    "font-sans text-[13.5px] leading-[1.3] text-fg",
                    "transition-colors duration-cd-fast ease-cd hover:bg-bg-subtle",
                    focusRing
                  )}
                >
                  <span className="min-w-0 truncate">{topic.topic}</span>
                  <span className="shrink-0 font-sans text-[12.5px] text-fg-tertiary">
                    {topic.count === 1 ? "1 save" : `${topic.count} saves`}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>

      <Section label="People you follow">
        {people.length === 0 ? (
          <p className={EMPTY_NOTE}>
            You&apos;re not following anyone yet.{" "}
            <Link
              href="/explore"
              className={cn(
                "rounded-xs text-fg-secondary underline decoration-line-strong underline-offset-[3px]",
                "transition-colors duration-cd-fast ease-cd hover:text-fg",
                focusRing,
              )}
            >
              Explore
            </Link>{" "}
            is where you find people.
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-2.5 p-0">
            {people.map((person) => (
              <li key={person.id}>
                <Link
                  href={person.href}
                  className={cn(
                    "flex min-w-0 items-center gap-2.5 rounded-xs",
                    focusRing
                  )}
                >
                  <Avatar className="size-7 shrink-0">
                    {person.avatarUrl ? (
                      <AvatarImage src={person.avatarUrl} alt="" />
                    ) : null}
                    {/* Seeded by name, as the provenance row is, so a person
                        is one colour on the whole page. */}
                    <AvatarFallback seed={person.name}>
                      {person.name.slice(0, 1).toUpperCase()}
                    </AvatarFallback>
                  </Avatar>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-sans text-[13px] font-medium leading-[1.3] text-fg">
                      {person.name}
                    </span>
                    <span className="truncate font-sans text-[11.5px] leading-[1.3] text-fg-tertiary">
                      {person.savesThisWeek === 0
                        ? "nothing shared this week"
                        : `${person.savesThisWeek} shared this week`}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </aside>
  );
}

/**
 * The rail's loading shape.
 *
 * The labels render immediately and only the rows are skeletons
 * (docs/design-system/pages.md § Home, Loading): the reader can already read
 * what is coming, which is the difference between a page that is loading and a
 * page that is broken.
 */
export function HomeRailSkeleton() {
  return (
    <aside
      aria-label="Reading context"
      aria-busy="true"
      className="hidden min-w-0 flex-col gap-7 min-[900px]:flex"
    >
      <Section label="Your topics this week">
        <div className="flex flex-col gap-3 py-1">
          {[88, 64, 76, 52].map((width, index) => (
            <div key={index} className="flex items-center justify-between gap-3">
              <Skeleton shape="line" style={{ width }} />
              <Skeleton shape="line" className="h-2.5 w-12" />
            </div>
          ))}
        </div>
      </Section>

      <Section label="People you follow">
        <div className="flex flex-col gap-2.5">
          {[0, 1, 2].map((index) => (
            <div key={index} className="flex items-center gap-2.5">
              <Skeleton className="size-7 shrink-0 rounded-pill" />
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <Skeleton shape="line" className="w-24" />
                <Skeleton shape="line" className="h-2.5 w-20" />
              </div>
            </div>
          ))}
        </div>
      </Section>
    </aside>
  );
}
