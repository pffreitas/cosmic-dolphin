import * as React from "react";
import {
  AlertTriangle,
  Archive,
  Folder,
  Inbox,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import type { SearchHitV2 } from "@cosmic-dolphin/api-client";

import { GLOBAL_SCOPE } from "@/lib/search/intent";
import { cn } from "@/lib/utils";
import { COLLECTIONS, COUNTS } from "@/app/dev/fixtures";
import { AiCallout, AiKeyPoint, AiKeyPoints } from "@/components/ai/ai-callout";
import { ProcessingSteps, type ProcessingStep } from "@/components/ai/processing-steps";
import { CosmicBrief } from "@/components/bookmark/detail/cosmic-brief";
import { ReaderProse } from "@/components/bookmark/detail/reader-prose";
import { SelectionPopover } from "@/components/bookmark/detail/selection-popover";
import { LibraryList, LibraryRow, LibraryRowSkeleton } from "@/components/bookmark/library-row";
import { CollectionSuggestionCallout } from "@/components/bookmark/library/suggestion-callout";
import { PrivateLinkNote } from "@/components/bookmark/private-link-note";
import { Thumbnail } from "@/components/bookmark/thumbnail";
import { Brandmark, LogoMark } from "@/components/brand/logo";
import type { HomeBookmarkEntry, HomeDigestEntry } from "@/components/feed/home-data";
import { HomeBookmarkRow, HomeDigestRow, HomeRowSkeleton } from "@/components/feed/home-row";
import { HomeShelf } from "@/components/feed/home-shelf";
import { SavingNow, SavingRow } from "@/components/feed/saving-now";
import { FeedItem, FeedItemSkeleton } from "@/components/feed/feed-item";
import { HeaderOmnibox } from "@/components/header-omnibox";
import { ProvenanceRow, WhyThisAppeared } from "@/components/provenance-row";
import { SearchV2Answer } from "@/components/search/search-v2-answer";
import { SearchV2Row } from "@/components/search/search-v2-row";
import { Sidebar } from "@/components/shell/sidebar";
import { ActionRow } from "@/components/social/action-row";
import { CommentThread } from "@/components/social/comment-thread";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Tag } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { FormMessage } from "@/components/form-message";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { EmptyState } from "@/components/ui/empty-state";
import { SourceCover } from "@/components/ui/source-cover";
import { SourceMark } from "@/components/ui/source-mark";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/ui/page-header";
import { PasswordInput } from "@/components/ui/password-input";
import { Segmented, SegmentedItem } from "@/components/ui/segmented";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useToast } from "@/components/ui/toast";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

/**
 * The live examples in docs/design-system/guide.
 *
 * Every specimen is the real component with fixture props, so the guide cannot
 * show something the product does not render. Add one here, run
 * `bun run design:guide` from the repo root, then embed
 * `specimens/<name>.html` in the guide page that documents the component.
 */
export interface Specimen {
  name: string;
  title: string;
  /** Portalled content (dialog, menu): only what lands outside the root is kept. */
  overlay?: boolean;
  render: () => React.ReactElement;
}

const noop = () => undefined;
const PHOTO = "/reading/earthrise-1968.webp";
// Inline, so the example needs no network. A real icon brings its own colours.
const ICON = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Ccircle cx='8' cy='8' r='7' fill='gray'/%3E%3C/svg%3E";

function Case({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <p className="m-0 font-sans text-[11.5px] font-semibold leading-[1.3] text-fg-tertiary">{label}</p>
      <div className={className ?? "min-w-0"}>{children}</div>
    </section>
  );
}
const Stack = ({ children }: { children: React.ReactNode }) => <div className="flex flex-col gap-7">{children}</div>;
const ROW = "flex flex-wrap items-center gap-3";

const EVERY = { domain: "every.to" };
const ARXIV = { domain: "arxiv.org" };
const MAYA = { name: "Maya Rodrigues" };

const steps = (...states: ProcessingStep["state"][]): ProcessingStep[] =>
  (["fetch", "extract", "summarise", "file"] as const).map((phase, index) => ({ phase, state: states[index] }));
const IN_FLIGHT = steps("done", "done", "active", "pending");
const FAILED: ProcessingStep[] = steps("done", "done", "failed", "done").map((step) =>
  step.phase === "summarise" ? { ...step, error: "the model timed out" } : step,
);

const text = (first: string, full = first) => ({ kind: "cosmic" as const, preview: { first, full, more: full !== first } });

function entry(over: Partial<HomeBookmarkEntry>): HomeBookmarkEntry {
  const id = over.bookmarkId ?? "bk_1";
  return {
    kind: "bookmark",
    key: `bookmark:${id}`,
    identity: id,
    subject: { type: "bookmark", id },
    bookmarkId: id,
    title: "The streets that lost their cars kept their shoppers",
    opener: "Eleven of 14 gained trade from short, frequent visits.",
    href: `/bookmarks/${id}`,
    source: { label: "City Notes", href: "https://citynotes.example/streets" },
    savedAt: "2d",
    readingMinutes: 6,
    read: false,
    isNew: false,
    text: text("Trade rose on eleven streets.", "Trade rose on eleven streets. Three lost ground, all of them without a bus stop."),
    like: { known: true, liked: false, count: 0 },
    commentCount: 0,
    own: false,
    saved: false,
    processing: false,
    steps: [],
    domain: "citynotes.example",
    tags: [],
    ...over,
  };
}

function Story({ of, expanded = false, liked = false }: { of: HomeBookmarkEntry; expanded?: boolean; liked?: boolean }) {
  return (
    <HomeBookmarkRow
      entry={of}
      ownerId="reader"
      heart={{ known: true, liked, count: liked ? 12 : 0, pending: false }}
      expanded={expanded}
      offline={false}
      onToggle={noop}
      onLike={noop}
      onComment={noop}
      onSaved={noop}
      menu={
        <Button type="button" variant="ghost" size="icon" aria-label={`More for ${of.title}`}>
          <MoreHorizontal aria-hidden="true" />
        </Button>
      }
    />
  );
}

const DIGEST: HomeDigestEntry = {
  kind: "digest",
  key: "digest:dg_1",
  identity: "dg_1",
  subject: { type: "digest", id: "dg_1" },
  digestId: "dg_1",
  title: "Four of your saves are circling the same argument",
  summary: "You have been collecting pieces that push back on scale-first agent design. Two of them disagree about evaluation.",
  keyPoints: [
    { term: "Memory beats context.", text: "Three sources argue that what an agent remembers matters more than how much it can read." },
    { term: "Evaluation is unresolved.", text: "One proposes scoring whole runs; another says that cannot be tested." },
  ],
  sources: [
    { bookmarkId: "a", title: "The bottleneck was never retrieval", domain: "every.to", href: "/bookmarks/a" },
    { bookmarkId: "b", title: "Episodic memory for agents", domain: "arxiv.org", href: "/bookmarks/b" },
    { bookmarkId: "c", title: "Notes on institutional memory", domain: "stratechery.com", href: "/bookmarks/c" },
  ],
  like: { known: true, liked: false, count: 0 },
};

const HIT: SearchHitV2 = {
  bookmarkId: "bk_1",
  title: "The bottleneck was never retrieval",
  sourceUrl: "https://every.to/p/bottleneck",
  domain: "every.to",
  savedAt: new Date("2026-12-02T09:00:00Z"),
  updatedAt: new Date("2026-12-02T09:00:00Z"),
  collectionPath: [{ id: "c1", name: "Research" }, { id: "c2", name: "Agent memory" }],
  tags: ["retrieval"],
  isRead: false,
  isArchived: false,
  isPrivateLink: false,
  processingStatus: "completed",
  readingTimeMinutes: 9,
  match: "literal",
  evidence: {
    field: "article",
    origin: "extracted_article",
    text: "Agents fail because they cannot remember what they already tried.",
    ranges: [{ start: 32, end: 40 }],
    evidenceToken: "t1",
  },
  displayTruncated: [],
};

const ARTICLE = `Most teams buy a better index. The **attempt log** is cheaper, and it is what the failed runs were missing.

## What the runs had in common

They repeated themselves. An agent that had read the right page still opened it again, because [nothing recorded](https://every.to) that it had been there.

> Memory is not a bigger window. It is a record of what was tried.

- Append each attempt.
- Read the log before acting.

The whole change fits in \`attempts.jsonl\`.`;

function FireToast({ undo = false, danger = false }: { undo?: boolean; danger?: boolean }) {
  const { toast } = useToast();
  React.useEffect(() => {
    if (danger) toast({ title: "Couldn't copy the link", description: "cosmicdolphin.app/s/agent-memory", variant: "danger", duration: null });
    if (undo) toast({ title: "Moved to Archive", undo: { onUndo: noop }, duration: null });
    toast({ title: "Created Agent memory", description: "9 saves filed into it.", variant: "success", duration: null });
  }, [toast, undo, danger]);
  return <span />;
}

export const SPECIMENS: Specimen[] = [
  // ---- Base components ----------------------------------------------------
  {
    name: "button",
    title: "Button",
    render: () => (
      <Stack>
        <Case label="Variants" className={ROW}>
          <Button variant="primary">Save link</Button>
          <Button>Open original</Button>
          <Button variant="ghost">Not now</Button>
          <Button variant="danger">Delete</Button>
          <Button variant="dangerSolid">Delete 3 saves</Button>
          <Button variant="link">See all collections</Button>
        </Case>
        <Case label="Sizes: sm, default, lg, icon" className={ROW}>
          <Button variant="primary" size="sm">Create collection</Button>
          <Button variant="primary">Create collection</Button>
          <Button variant="primary" size="lg">Create collection</Button>
          <Button size="icon" variant="ghost" aria-label="More options"><MoreHorizontal aria-hidden="true" /></Button>
        </Case>
        <Case label="With icon, loading, disabled" className={ROW}>
          <Button icon={<Plus aria-hidden="true" />}>New collection</Button>
          <Button variant="primary" loading>Create collection</Button>
          <Button loading>Regenerate</Button>
          <Button variant="primary" disabled>Save link</Button>
          <Button disabled>Open original</Button>
        </Case>
      </Stack>
    ),
  },
  {
    name: "fields",
    title: "Input, Textarea, Select and Label",
    render: () => (
      <div className="grid gap-7 min-[560px]:grid-cols-2">
        <Case label="Input" className="flex flex-col gap-2">
          <Label htmlFor="name">Collection name</Label>
          <Input id="name" defaultValue="Agent memory" />
        </Case>
        <Case label="Input, invalid, with its message" className="flex flex-col gap-2">
          <Label htmlFor="handle">Handle</Label>
          <Input id="handle" aria-invalid="true" aria-describedby="handle-error" defaultValue="maya r" />
          <FormMessage id="handle-error" message={{ error: "Use letters, numbers and hyphens only." }} />
        </Case>
        <Case label="Textarea" className="flex flex-col gap-2">
          <Label htmlFor="note">Note (optional)</Label>
          <Textarea id="note" placeholder="Why you’re saving it" />
        </Case>
        <Case label="Select, closed" className="flex flex-col gap-2">
          <Label htmlFor="sort">Sort by</Label>
          <Select defaultValue="newest">
            <SelectTrigger id="sort"><SelectValue placeholder="Newest first">Newest first</SelectValue></SelectTrigger>
          </Select>
        </Case>
        <Case label="Password" className="flex flex-col gap-2">
          <Label htmlFor="password">Password</Label>
          <PasswordInput id="password" autoComplete="current-password" placeholder="Your password" />
        </Case>
        <Case label="Pill input, for capture only"><Input shape="pill" aria-label="Link" placeholder="https://" /></Case>
        <Case label="Disabled"><Input aria-label="Email" disabled defaultValue="reader@example.com" /></Case>
      </div>
    ),
  },
  {
    name: "select-open",
    title: "Select, open",
    overlay: true,
    render: () => (
      <Select defaultOpen defaultValue="newest">
        <SelectTrigger><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem value="newest">Newest first</SelectItem>
          <SelectItem value="oldest">Oldest first</SelectItem>
          <SelectItem value="shortest">Shortest read</SelectItem>
        </SelectContent>
      </Select>
    ),
  },
  {
    name: "checkbox",
    title: "Checkbox",
    render: () => (
      <div className={cn(ROW, "gap-6")}>
        {[["Off", false, false], ["On", true, false], ["Disabled", true, true]].map(([label, checked, disabled]) => (
          <span key={String(label)} className="flex min-h-8 items-center gap-2">
            <Checkbox id={`box-${label}`} defaultChecked={Boolean(checked)} disabled={Boolean(disabled)} />
            <Label htmlFor={`box-${label}`}>{label}</Label>
          </span>
        ))}
      </div>
    ),
  },
  {
    name: "segmented",
    title: "Segmented",
    render: () => (
      <Segmented aria-label="Theme" defaultValue="light">
        <SegmentedItem value="light">Light</SegmentedItem>
        <SegmentedItem value="dark">Dark</SegmentedItem>
        <SegmentedItem value="system">System</SegmentedItem>
      </Segmented>
    ),
  },
  {
    name: "tag",
    title: "Tag",
    render: () => (
      <Stack>
        <Case label="topic, accent (active filter), neutral, danger" className={ROW}>
          <Tag>agent memory</Tag>
          <Tag variant="accent">agent memory</Tag>
          <Tag variant="neutral">+2</Tag>
          <Tag variant="danger">Processing failed</Tag>
        </Case>
        <Case label="Removable" className={ROW}>
          <Tag onRemove={noop} removeLabel="Remove retrieval">retrieval</Tag>
          <Tag variant="accent" onRemove={noop} removeLabel="Remove unread filter">Unread</Tag>
        </Case>
      </Stack>
    ),
  },
  {
    name: "identity",
    title: "Avatar and SourceMark",
    render: () => (
      <Stack>
        <Case label="Avatar: inline 22, default 26, lg 36" className={ROW}>
          <Avatar size="inline"><AvatarFallback name="Maya Rodrigues" /></Avatar>
          <Avatar><AvatarFallback name="Tom" /></Avatar>
          <Avatar size="lg"><AvatarFallback name="Ines Laurent" /></Avatar>
        </Case>
        <Case label="SourceMark, 16 and 22: an icon or a letter, always beside its domain" className={ROW}>
          {[{ domain: "cosmic-dolphin.com", src: ICON }, { domain: "every.to" }, { domain: "arxiv.org" }, { domain: "youtube.com" }, { domain: "linear.app" }].map(({ domain, src }) => (
            <span key={domain} className="type-meta flex items-center gap-1.5 text-fg-secondary">
              <SourceMark domain={domain} src={src} /><SourceMark domain={domain} src={src} size={22} />{domain}
            </span>
          ))}
        </Case>
      </Stack>
    ),
  },
  {
    name: "kbd",
    title: "Kbd",
    render: () => (
      <p className="m-0 flex items-center gap-2 font-sans text-[13.5px] text-fg-secondary">Search your saves <Kbd>⌘K</Kbd></p>
    ),
  },
  {
    name: "page-header",
    title: "PageHeader",
    render: () => (
      <PageHeader
        eyebrow="Library"
        title="Agent memory"
        description="17 saves, 6 unread"
        divider
        actions={<><Button icon={<Pencil aria-hidden="true" />}>Rename</Button><Button variant="primary">Save a link</Button></>}
      />
    ),
  },
  {
    name: "skeleton",
    title: "Skeleton",
    render: () => (
      <div className="flex gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <Skeleton shape="title" />
          <Skeleton shape="line" className="w-[92%]" />
          <Skeleton shape="line" className="w-[64%]" />
        </div>
        <Skeleton shape="thumb" className="h-16 w-24 rounded-sm" />
      </div>
    ),
  },
  {
    name: "empty-state",
    title: "EmptyState",
    render: () => (
      <div className="grid gap-5 min-[700px]:grid-cols-2">
        <EmptyState ground icon={Inbox} title="No unread links in Research" description="Everything filed here has been read. New saves land in Inbox until Cosmic works out where they belong." action={<Button variant="primary">Save a link</Button>} />
        <EmptyState ground icon={AlertTriangle} title="Couldn't load your library" description="The request timed out. Your saves are safe. This is only the list." action={<Button>Try again</Button>} />
      </div>
    ),
  },
  { name: "toast", title: "Toast", overlay: true, render: () => <FireToast undo danger /> },
  {
    name: "dialog",
    title: "Dialog",
    overlay: true,
    render: () => (
      <Dialog defaultOpen>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete 3 saves?</DialogTitle>
            <DialogDescription>Your notes and highlights on them go too. This can&apos;t be undone.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="ghost">Keep them</Button>
            <Button variant="dangerSolid">Delete 3 saves</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    ),
  },
  {
    name: "dialog-form",
    title: "Dialog with a form",
    overlay: true,
    render: () => (
      <Dialog defaultOpen>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>New collection</DialogTitle>
            <DialogDescription>Cosmic files matching saves into it from now on.</DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-2">
            <Label htmlFor="new-name">Name</Label>
            <Input id="new-name" defaultValue="Agent memory" />
          </div>
          <DialogFooter>
            <Button variant="ghost">Cancel</Button>
            <Button variant="primary">Create collection</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    ),
  },
  {
    name: "sheet",
    title: "Sheet",
    overlay: true,
    render: () => (
      <Sheet defaultOpen>
        <SheetContent side="right">
          <SheetHeader>
            <SheetTitle>Filters</SheetTitle>
            <SheetDescription>Narrow the list. Your search text stays.</SheetDescription>
          </SheetHeader>
        </SheetContent>
      </Sheet>
    ),
  },
  {
    name: "dropdown-menu",
    title: "DropdownMenu",
    overlay: true,
    render: () => (
      <DropdownMenu defaultOpen>
        <DropdownMenuTrigger>More</DropdownMenuTrigger>
        <DropdownMenuContent className="w-56">
          <DropdownMenuLabel>The bottleneck was never retrieval</DropdownMenuLabel>
          <DropdownMenuItem><Folder aria-hidden="true" />Move to…</DropdownMenuItem>
          <DropdownMenuItem><Archive aria-hidden="true" />Archive</DropdownMenuItem>
          <DropdownMenuItem disabled><Pencil aria-hidden="true" />Edit title</DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem className="text-[color:var(--cd-danger)] focus:text-[color:var(--cd-danger)]"><Trash2 aria-hidden="true" />Delete</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    ),
  },
  {
    name: "tooltip",
    title: "Tooltip",
    overlay: true,
    render: () => (
      <TooltipProvider>
        <Tooltip defaultOpen><TooltipTrigger>Archive</TooltipTrigger><TooltipContent>Archive</TooltipContent></Tooltip>
      </TooltipProvider>
    ),
  },
  {
    name: "command",
    title: "Command",
    render: () => (
      <Command className="rounded-md border border-line shadow-[var(--cd-shadow-dialog)]" shouldFilter={false}>
        <CommandInput placeholder="Search your saves" />
        <CommandList className="max-h-none">
          <CommandEmpty>No saves match. Try fewer words.</CommandEmpty>
          <CommandGroup heading="Actions">
            <CommandItem value="save"><Plus aria-hidden="true" />Save a link</CommandItem>
            <CommandItem value="search"><Search aria-hidden="true" />Search all saves</CommandItem>
          </CommandGroup>
          <CommandGroup heading="Collections">
            <CommandItem value="agents"><Folder aria-hidden="true" />Agent memory</CommandItem>
          </CommandGroup>
        </CommandList>
      </Command>
    ),
  },
  {
    name: "brand",
    title: "Brandmark and LogoMark",
    render: () => <div className={cn(ROW, "gap-8")}><Brandmark /><LogoMark title="Cosmic Dolphin" /></div>,
  },

  // ---- Domain components --------------------------------------------------
  {
    name: "sidebar",
    title: "Sidebar",
    render: () => (
      <div className="h-[620px] w-64 overflow-hidden rounded-md border border-line bg-bg-subtle">
        <Sidebar currentPath="/my/dashboard" user={{ name: "Maya Rodrigues", email: "maya@example.com", href: "/my/profile" }} collections={COLLECTIONS} counts={COUNTS} />
      </div>
    ),
  },
  { name: "omnibox", title: "HeaderOmnibox", render: () => <div className="max-w-[600px]"><HeaderOmnibox /></div> },
  {
    name: "home-story",
    title: "HomeBookmarkRow",
    render: () => (
      <div className="[container-type:inline-size]">
        <Story liked of={entry({ image: PHOTO, actor: { name: "Maya Rodrigues", handle: "maya", href: "/u/maya", action: "shared" }, commentCount: 3, shareUrl: "https://cosmicdolphin.app/s/streets" })} />
        <Story expanded of={entry({ bookmarkId: "bk_2", title: "Memory beats a bigger window", opener: "Agents repeat themselves because nothing records what they tried.", text: text("Teams bought better search and the agents still looped.", "Teams bought better search and the agents still looped. A plain log of past attempts fixed more runs than a window four times larger."), savedAt: "4d", domain: "every.to", source: { label: "Every", href: "https://every.to" } })} />
        <Story of={entry({ bookmarkId: "bk_3", title: "Q3 retrieval review", opener: undefined, savedAt: "1w", domain: "notion.so", source: { label: "Notion" }, text: { kind: "private" }, own: true })} />
        <Story of={entry({ bookmarkId: "bk_4", title: "The cost of a perfect index", opener: undefined, savedAt: "1w", domain: "stratechery.com", source: { label: "Stratechery", href: "https://stratechery.com" }, text: { kind: "failed" }, own: true })} />
        <HomeRowSkeleton />
      </div>
    ),
  },
  {
    name: "home-shelf",
    title: "HomeShelf",
    render: () => {
      const cards = [
        entry({ bookmarkId: "s1", image: PHOTO }),
        entry({ bookmarkId: "s2", title: "Memory beats a bigger window", source: { label: "Every" }, domain: "every.to", isNew: true }),
        entry({ bookmarkId: "s3", title: "Notes on institutional memory", source: { label: "Stratechery" }, domain: "stratechery.com", read: true, image: PHOTO }),
      ];
      return (
        <div className="[container-type:inline-size]">
          <HomeShelf
            section={{ kind: "recent_saves", key: "recent", title: "Your last saves", entries: cards } as unknown as React.ComponentProps<typeof HomeShelf>["section"]}
            cards={cards}
            progress={new Map([["s1", { percent: 42, minutesLeft: 4 }]])}
          />
        </div>
      );
    },
  },
  { name: "home-digest", title: "HomeDigestRow", render: () => <HomeDigestRow entry={DIGEST} heart={{ known: true, liked: false, count: 0, pending: false }} offline={false} onLike={noop} /> },
  {
    name: "feed-item",
    title: "FeedItem",
    render: () => (
      <div className="flex flex-col">
        <FeedItem
          href="/bookmarks/bk_1"
          title="The bottleneck was never retrieval"
          provenance={{ actor: MAYA, action: "shared", sources: [EVERY], timestamp: "2d" }}
          summary="Agents don't fail because they can't find the right document. They fail because they can't remember what they already tried."
          tags={["agent memory", "retrieval"]}
          readingTime="9 min"
          rankingReason="Three of your last ten saves were about agent memory."
          social={{ likeCount: 128, commentCount: 14, shareUrl: "https://cosmicdolphin.app/s/memory" }}
        />
        <FeedItem variant="pending" href="/bookmarks/bk_9" title="Episodic memory for long-horizon agents" provenance={{ sources: [ARXIV], action: "you saved this", timestamp: "just now" }} steps={IN_FLIGHT} />
        <FeedItemSkeleton />
      </div>
    ),
  },
  {
    name: "provenance",
    title: "ProvenanceRow",
    render: () => (
      <Stack>
        <Case label="Your own save"><ProvenanceRow sources={[EVERY]} action="you saved this" timestamp="2d" /></Case>
        <Case label="Shared by a person"><ProvenanceRow actor={MAYA} action="shared" sources={[EVERY]} timestamp="2d" duration="9 min" /></Case>
        <Case label="A digest"><ProvenanceRow lead="Built from" sources={[EVERY, ARXIV]} moreCount={2} /></Case>
        <Case label="A brief"><ProvenanceRow sources={[EVERY]} action="summarised from the full article" /></Case>
        <Case label="Why this appeared"><WhyThisAppeared reason="Three of your last ten saves were about agent memory." /></Case>
      </Stack>
    ),
  },
  {
    name: "brief",
    title: "CosmicBrief",
    render: () => (
      <CosmicBrief
        summary="Agents with excellent search still looped on solved problems, because nothing recorded what had been tried. The fix is a cheap attempt log, not a better index."
        keyPoints={["Above 85% retrieval accuracy, better search stopped predicting success.", "Repeated actions caused most failed runs.", "An append-only log beat a context window four times larger."]}
        domain="every.to"
        sourceUrl="https://every.to"
        meta="9 min article"
        onRegenerate={noop}
      />
    ),
  },
  {
    name: "callout",
    title: "AiCallout",
    render: () => (
      <Stack>
        <Case label="Default">
          <AiCallout label="This week in your library" footer={<ProvenanceRow lead="Built from" sources={[EVERY, ARXIV]} />}>
            <AiKeyPoints>
              <AiKeyPoint term="Memory beats context.">Three sources argue for a record over a bigger window.</AiKeyPoint>
              <AiKeyPoint term="Evaluation is unresolved.">Two of them disagree on how to score a run.</AiKeyPoint>
            </AiKeyPoints>
          </AiCallout>
        </Case>
        <Case label="Still working">
          <AiCallout label="Cosmic brief" footer={<ProvenanceRow sources={[EVERY]} action="reading the full article" />}><ProcessingSteps steps={IN_FLIGHT} /></AiCallout>
        </Case>
      </Stack>
    ),
  },
  {
    name: "suggestion",
    title: "CollectionSuggestionCallout",
    render: () => {
      const suggestion = { id: "sg_1", userId: "u", name: "Agent memory", bookmarkIds: Array.from({ length: 9 }, (_, i) => `b${i}`), status: "pending", createdAt: new Date("2026-12-01T00:00:00Z") } as React.ComponentProps<typeof CollectionSuggestionCallout>["suggestion"];
      return (
        <Stack>
          <Case label="layout=&quot;banner&quot;, above the Library list"><CollectionSuggestionCallout suggestion={suggestion} layout="banner" /></Case>
          <Case label="layout=&quot;stacked&quot;, in a narrow column" className="max-w-[300px]"><CollectionSuggestionCallout suggestion={suggestion} /></Case>
        </Stack>
      );
    },
  },
  {
    name: "processing",
    title: "ProcessingSteps",
    render: () => (
      <div className="grid gap-7 min-[560px]:grid-cols-3">
        <Case label="Just submitted"><ProcessingSteps steps={steps("active", "pending", "pending", "pending")} /></Case>
        <Case label="In flight"><ProcessingSteps steps={IN_FLIGHT} /></Case>
        <Case label="One phase failed"><ProcessingSteps steps={FAILED} onRetry={noop} /></Case>
      </div>
    ),
  },
  {
    name: "saving-now",
    title: "SavingNow",
    render: () => (
      <SavingNow>
        <SavingRow href="https://arxiv.org/abs/1" title="Episodic memory for long-horizon agents" domain="arxiv.org" timestamp="just now" steps={IN_FLIGHT} />
        <SavingRow href="/bookmarks/bk_2" title="The cost of a perfect index" domain="stratechery.com" timestamp="2m" steps={FAILED} onRetry={noop} />
      </SavingNow>
    ),
  },
  {
    name: "library-row",
    title: "LibraryRow",
    render: () => (
      <LibraryList>
        <LibraryRow href="/bookmarks/1" unread title="The bottleneck was never retrieval" summary="Agents fail because they can't remember what they already tried, not because they can't find the right document." collectionPath={[{ id: "c1", name: "Research", href: "/my/library?c=c1" }, { id: "c2", name: "Agent memory", href: "/my/library?c=c2" }]} tags={["agent memory", "retrieval"]} domain="every.to" savedAt="2d ago" readingTime="9 min" thumbnailUrl={PHOTO} />
        <LibraryRow href="/bookmarks/2" title="Tokens are a contract, not a palette" summary="Naming a colour for its job instead of its hue is the whole discipline." collectionPath={[{ id: "c3", name: "Design systems", href: "/my/library?c=c3" }]} tags={["design systems", "tokens", "naming", "css"]} domain="linear.app" savedAt="3d ago" readingTime="6 min" />
        <LibraryRow href="/bookmarks/3" unread filing summaryLoading title="Episodic memory for long-horizon agents" domain="arxiv.org" savedAt="just now" />
        <LibraryRow href="/bookmarks/4" unread privateLink title="Q3 retrieval review" collectionPath={[{ id: "c6", name: "Work" }]} domain="notion.so" savedAt="4d ago" />
        <LibraryRowSkeleton />
      </LibraryList>
    ),
  },
  {
    name: "private-link",
    title: "PrivateLinkNote",
    render: () => <PrivateLinkNote action={<Button size="sm">Add your own summary</Button>} />,
  },
  {
    name: "thumbnail",
    title: "Thumbnail",
    render: () => (
      <Stack>
        <Case label="With a picture, with a length, without a picture" className={ROW}>
          <Thumbnail src={PHOTO} domain="every.to" className="h-16 w-24 rounded-sm" />
          <Thumbnail src={PHOTO} domain="youtube.com" badge="42:18" className="h-[88px] w-[132px] rounded-md" />
          <Thumbnail domain="every.to" className="h-16 w-24 rounded-sm" />
        </Case>
        <Case label="SourceCover: a tile with its source's name, and an unknown source" className={ROW}>
          <span className="block aspect-video w-56 overflow-hidden rounded-md"><SourceCover domain="quantamagazine.org" name="Quanta Magazine" /></span>
          <span className="block size-24 overflow-hidden rounded-md border border-line"><SourceCover domain="" /></span>
        </Case>
      </Stack>
    ),
  },
  { name: "search-row", title: "SearchV2Row", render: () => <ul className="m-0 list-none p-0"><SearchV2Row hit={HIT} onOpen={noop} onPreview={noop} /></ul> },
  {
    name: "search-answer",
    title: "SearchV2Answer",
    render: () => (
      <SearchV2Answer
        answer={{
          runId: "r1",
          query: "why do agents repeat themselves?",
          scope: GLOBAL_SCOPE,
          text: "Because nothing records what they already tried. [1]",
          phase: "answered",
          sources: [{ number: 1, bookmarkId: "bk_1", title: HIT.title, domain: HIT.domain, passages: [HIT.evidence] }],
        }}
        online
        canRetry
        onStop={noop}
        onRetry={noop}
        onRemove={noop}
        onPreview={noop}
      />
    ),
  },
  {
    name: "action-row",
    title: "ActionRow",
    render: () => (
      <Stack>
        <Case label="Before anyone acts: no zeros"><ActionRow itemTitle="A save" shareUrl="https://cosmicdolphin.app/s/a" /></Case>
        <Case label="Liked and saved"><ActionRow itemTitle="A save" liked likeCount={128} commentCount={14} saved shareUrl="https://cosmicdolphin.app/s/a" /></Case>
        <Case label="From 1,000, counts shorten"><ActionRow itemTitle="A save" likeCount={2100} commentCount={87} shareUrl="https://cosmicdolphin.app/s/a" /></Case>
      </Stack>
    ),
  },
  { name: "comments", title: "CommentThread", render: () => <CommentThread bookmarkId="bk_1" /> },
  {
    name: "reader",
    title: "ReaderProse",
    render: () => <div className="mx-auto max-w-[680px]"><ReaderProse body={ARTICLE} /></div>,
  },
  {
    name: "selection",
    title: "SelectionPopover",
    render: () => (
      <>
        <p className="m-0 pt-12 font-serif text-[18px] leading-[1.72] text-fg">The <mark className="rounded-xs bg-[color:var(--cd-hl-bg)] px-[.5px] py-px text-fg">attempt log is cheaper</mark>, and it is what the failed runs were missing.</p>
        <SelectionPopover anchor={{ x: 150, y: 62 }} onHighlight={noop} onCopy={noop} onComment={noop} onDismiss={noop} />
      </>
    ),
  },
];
