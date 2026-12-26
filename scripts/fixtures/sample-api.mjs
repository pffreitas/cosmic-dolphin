/**
 * Made-up reading library for `scripts/sample-api.mjs`. Nobody and nothing here
 * is real. Every site ends in `.example`. The set holds the cases that break
 * layouts on purpose: a very long title, a save with no picture, one that failed,
 * one still being read, a private link, a topic inside a topic.
 */
const DAY = 86_400_000;

export const READER = {
  id: "00000000-0000-4000-8000-000000000001",
  handle: "rowanvale",
  name: "Rowan Vale",
  email: "reader@sample.example",
};

export const PEOPLE = [
  { id: "p-iris", handle: "irisnomura", name: "Iris Nomura", saves: 214, followers: 1830, followed: true },
  { id: "p-tomas", handle: "tomasek", name: "Tomáš Ek", saves: 96, followers: 412, followed: true },
  { id: "p-amara", handle: "amarafields", name: "Amara Fields-Oyelaran", saves: 341, followers: 5204, followed: false },
  { id: "p-jun", handle: "junp", name: undefined, saves: 12, followers: 9, followed: false },
];

export const TOPICS = [
  { id: "t-science", name: "Science" },
  { id: "t-math", name: "Mathematics", parentId: "t-science" },
  { id: "t-sea", name: "Oceans and tides", parentId: "t-science" },
  { id: "t-craft", name: "Craft" },
  { id: "t-software", name: "Software that lasts longer than the team that wrote it" },
  { id: "t-empty", name: "Bread" },
];

/** `days` is how long ago it was saved. `owner` is set when someone else saved it. */
const SAVES = [
  { id: "s-tides", title: "Tide tables and the patience of water", site: "tides.example", siteName: "The Tide Desk", days: 0.1, minutes: 4, topic: "t-sea", tags: ["tides", "maps"], image: "earthrise.webp",
    brief: "Why a printed table of numbers still beats an app when you stand on a beach with no signal.",
    lead: { headline: "The oldest forecast that still works", opener: "A tide table is right to the minute, a year ahead, on paper." } },
  { id: "s-proof", title: "What a proof is for", site: "proofs.example", siteName: "Proof Notes", days: 0.6, minutes: 9, topic: "t-math", tags: ["proof", "teaching"], progress: 42,
    brief: "A proof is not only a check that something is true. It is the best explanation we have of why." },
  { id: "s-long", title: "Everything we wrote down about moving a forty-year-old booking system to new machines without stopping a single ferry, and the three things we would not do again", site: "engineering.harbourline-ferries.example", siteName: "Harbourline Ferries Engineering", days: 1, minutes: 26, topic: "t-software", tags: ["migration", "ferries", "a-very-long-tag-that-does-not-fit-anywhere"], progress: 71, image: "cosmic-earthrise-wide.webp",
    brief: "A slow move, one route at a time, with the old system kept warm until the last boat was home. The part that nearly failed was the paper timetable." },
  { id: "s-button", title: "The quiet cost of a second button", site: "design.example", siteName: "Small Interfaces", days: 1.4, minutes: 3, tags: ["design"],
    brief: "Every choice asks for attention, even the one nobody takes." },
  { id: "s-gears", title: "A walk through the Antikythera mechanism", site: "history.example", siteName: "Old Machines", days: 2, minutes: 14, topic: "t-science", tags: ["history", "gears"], read: true, image: "earthrise-1968.webp",
    brief: "Bronze gears that knew the sky, and the divers who brought them up without knowing what they had." },
  { id: "s-names", title: "Notes on naming things in long-lived software", site: "code.example", siteName: "Long Code", days: 3, minutes: 11, topic: "t-software", tags: ["naming"], isPublic: true,
    brief: "Names outlive the people who chose them. Pick the one a stranger will guess." },
  { id: "s-glaze", title: "Ash glazes, explained by someone who ruined forty bowls", site: "kiln.example", siteName: "Kiln Diary", days: 4, minutes: 7, topic: "t-craft", tags: ["pottery", "glaze"],
    brief: "Wood ash melts into glass at the right heat. Getting to the right heat is the whole subject." },
  { id: "s-private", title: "Allotment committee notes, spring", site: "allotment.example", siteName: "Allotment", days: 5, minutes: 2, topic: "t-craft", tags: ["garden"], isPrivateLink: true,
    brief: "Who has which plot, when the water comes back on, and the matter of the shed." },
  { id: "s-word", title: "Kintsugi", site: "words.example", siteName: "One Word", days: 6, minutes: 1, tags: [], read: true,
    brief: "" },
  { id: "s-old", title: "How lighthouses learned to blink", site: "coast.example", siteName: "Coast Paths", days: 34, minutes: 8, topic: "t-sea", tags: ["lighthouses"], archived: true, read: true,
    brief: "A steady light looks like a star. A blinking one has a name." },
  { id: "s-reading", title: undefined, site: "slowpress.example", siteName: undefined, days: 0.01, status: "processing", tags: [], brief: undefined },
  { id: "s-failed", title: "members-only.example", site: "members-only.example", siteName: "Members Only", days: 0.3, status: "failed", failure: "paywall", tags: [], brief: undefined },
  { id: "s-iris-maps", owner: "p-iris", title: "Paper maps for places that no longer exist", site: "atlas.example", siteName: "The Lost Atlas", days: 0.2, minutes: 12, tags: ["maps"], isPublic: true, likes: 48, comments: 3, image: "earthrise-2013.webp",
    brief: "Flooded valleys, renamed streets and one island that was never there.", reason: "Iris saves a lot about maps, and you finish most of them." },
  { id: "s-tomas-bread", owner: "p-tomas", title: "The loaf that needs two days and no skill", site: "bread.example", siteName: "Flour, Water", days: 0.8, minutes: 5, tags: ["bread"], isPublic: true, likes: 7, liked: true, comments: 0,
    brief: "Time does the work that kneading usually does. You mostly wait.", reason: "Tomáš shared it again this morning.", kind: "reshare" },
  { id: "s-amara-birds", owner: "p-amara", title: "Counting swifts from a kitchen window", site: "birds.example", siteName: "Window Birds", days: 2.2, minutes: 6, tags: ["birds", "city"], isPublic: true, likes: 1204, comments: 87,
    brief: "Eleven summers of tally marks turned out to be the best record the city has." },
];

const ARTICLE = [
  ["paragraph", "The table on the harbour wall is wrong about nothing. It says low water is at 6:42, and at 6:42 the last wet stone shows its back."],
  ["heading", "A forecast you can fold"],
  ["paragraph", "Most forecasts get worse the further ahead they look. A tide table does not. The moon keeps its appointments, so a page printed in January is still right in November."],
  ["quote", "I have never charged it, updated it or dropped it in a way that mattered."],
  ["paragraph", "What the page cannot know is the weather. A hard wind can hold the water in the bay for an hour. People who use the table every day add that hour without thinking about it."],
  ["heading", "What to look for first"],
  ["list_item", "Find the day, not the date you remember."],
  ["list_item", "Read the height as well as the time. A low tide is not always very low."],
  ["list_item", "Leave when the water turns, not when it reaches you."],
  ["paragraph", "None of this needs a signal. That is the whole argument for paper, and it fits in a coat pocket."],
];

const COMMENTS = [
  { id: "c-1", save: "s-tides", author: "p-iris", days: 0.08, body: "The part about reading the height as well as the time saved me a very wet walk last spring." },
  { id: "c-2", save: "s-tides", parent: "c-1", author: "me", days: 0.06, body: "Same. I now write both on my hand." },
  { id: "c-3", save: "s-tides", parent: "c-1", author: "p-amara", days: 0.05, body: undefined, isDeleted: true },
  { id: "c-4", save: "s-tides", author: "p-jun", days: 0.02, body: "Is there a version of this for lakes? I know lakes do not really have tides but a surprising number of people have told me, with great confidence, that ours does." },
  { id: "c-5", save: "s-iris-maps", author: "p-tomas", days: 0.1, body: "The island is my favourite." },
];

const at = (now, days) => new Date(now - days * DAY).toISOString();
const person = ({ id, handle, name }) => ({ id, handle, name });
export const actor = (id) => (id === "me" ? person(READER) : person(PEOPLE.find((p) => p.id === id)));

/** A fresh, separate copy of the whole library. Dates count back from `now`. */
export function library(now = Date.now(), imageBase = "") {
  const picture = (file) => file && `${imageBase}/sample-images/${file}`;
  const saves = SAVES.map((s) => {
    const when = at(now, s.days);
    const status = s.status ?? "completed";
    return {
      image: picture(s.image),
      lead: s.lead,
      reason: s.reason,
      kind: s.kind,
      progress: s.progress,
      bookmark: {
        id: s.id,
        userId: s.owner ?? READER.id,
        sourceUrl: `https://${s.site}/${s.id.slice(2)}`,
        title: s.title,
        createdAt: when,
        updatedAt: when,
        collectionId: s.topic,
        isArchived: s.archived ?? false,
        isPrivateLink: s.isPrivateLink ?? false,
        isPublic: s.isPublic ?? false,
        shareSlug: s.isPublic ? s.id : undefined,
        readAt: s.read ? when : undefined,
        isRead: s.read ?? false,
        likeCount: s.likes ?? 0,
        isLikedByCurrentUser: s.liked ?? false,
        commentCount: s.comments ?? COMMENTS.filter((c) => c.save === s.id && !c.isDeleted).length,
        cosmicTags: s.tags,
        cosmicBriefSummary: s.brief,
        cosmicSummary: s.brief && `## In short\n\n${s.brief}\n\n## Worth keeping\n\nThe writer trusts one plain rule and tests it for a **whole year** before calling it a rule.\n\n- It works without a signal.\n- It is right more often than it is exciting.\n`,
        cosmicKeyPoints: s.brief
          ? ["The simple tool keeps working because it does one thing.", "The hard part is knowing what the tool leaves out.", "A habit you keep beats a method you admire."]
          : [],
        cosmicImages: s.image ? [{ url: picture(s.image), title: s.title, description: "A picture from the article" }] : [],
        cosmicLinks: s.brief ? [{ url: `https://${s.site}/about`, relevance: "Who wrote this, and why" }] : [],
        metadata: {
          readingTime: s.minutes,
          wordCount: s.minutes && s.minutes * 230,
          openGraph: { site_name: s.siteName, title: s.title, description: s.brief, image: picture(s.image) },
        },
        processingStatus: status,
        processingStartedAt: when,
        processingCompletedAt: status === "completed" ? when : undefined,
        processingFailureCode: s.failure,
      },
    };
  });
  return {
    saves,
    topics: TOPICS.map((t) => ({ ...t, userId: READER.id, isPublic: false })),
    people: PEOPLE.map((p) => ({ ...p })),
    comments: COMMENTS.map((c) => ({
      id: c.id, bookmarkId: c.save, parentId: c.parent, body: c.body, authorId: c.author,
      createdAt: at(now, c.days), updatedAt: at(now, c.days), isEdited: false, isDeleted: c.isDeleted ?? false,
    })),
    highlights: [
      { id: "h-1", bookmarkId: "s-tides", userId: READER.id, quote: "The moon keeps its appointments", prefix: "", suffix: "", note: "Use this for the talk", createdAt: at(now, 0.05) },
    ],
    content: Object.fromEntries(
      saves.filter((s) => s.bookmark.cosmicBriefSummary).map((s) => [
        s.bookmark.id,
        { blocks: ARTICLE.map(([kind, text]) => ({ kind, text })), wordCount: 190, source: "extracted", updatedAt: s.bookmark.createdAt },
      ]),
    ),
    suggestions: [
      { id: "g-1", userId: READER.id, name: "Maps", bookmarkIds: ["s-tides", "s-button"], status: "pending", createdAt: at(now, 1) },
    ],
    digests: [
      {
        id: "d-week", title: "Water, gears and patience", coherence: 0.82, createdAt: at(now, 0.4),
        summary: "Three saves about tools that read slow things well.",
        keyPoints: [
          { term: "Tables", text: "A printed table can outlast the tool that made it." },
          { text: "Each device turns a slow cycle into something you can hold." },
        ],
        sources: ["s-tides", "s-gears", "s-old"], likeCount: 4, isLikedByCurrentUser: false, isPublic: false,
      },
    ],
    profile: { ...READER, handleClaimed: true, createdAt: at(now, 400), updatedAt: at(now, 3) },
    preferences: { reports: [], feedback: [], shareKeys: [] },
  };
}

/** A reader who has just signed up. */
export function emptyLibrary(now = Date.now()) {
  const full = library(now);
  return {
    ...full,
    saves: [], topics: [], comments: [], highlights: [], content: {}, suggestions: [], digests: [],
    people: full.people.map((p) => ({ ...p, followed: false })),
  };
}
