# Pages

> Context: **reference** — Scoped reference; read only for the affected task.

What each web route shows and does. How parts look is in the [design guide](./guide/index.html);
page widths are in [Layout](./guide/layout.html#widths). Routes live in `apps/web/app/`.
To see states, use the `/dev/*` pages (see [parity.md](./parity.md#seeing-states)).

## Home · `/my/dashboard`

One Stream of stories from the reader's saves and the people they follow. Behaviour is set by
[the Home feed spec](../specs/2026-12-20-home-feed.md), ranking by
[the feed chapter](../functional-spec/05-feed.md).

There is no greeting, date, scope text or scope control. A screen reader hears the heading "Home". An
old `?scope=` link opens the same Stream.

In order:

1. **Saving now.** A strip of saves in progress, with staged progress in each row. A finished save
   reads Saved and joins the Stream at the next rebuild. Absent when nothing is in progress.
2. **The Stream and its rail.** The rail shows from 900px. Nothing is only in the rail: it lists your
   topics this week, linking into search, and up to 5 people you follow with their weekly save counts.

The Stream is one column:

- **Jump back in.** Up to 3 part-read saves lead the first shelf, then the 5 newest saves minus those.
  With a part-read card the heading is "Jump back in" with "*n* in progress · *m* newest". Without one
  it is "Your last saves" with no second line. A part-read card shows its progress and "*k* min left ·
  *p*% read". Other cards show New (unread and saved under 24 hours ago), Read, or "*n* min read".
  Failed and private saves have no picture and no status.
- **Stories**, as in [Home story](./guide/patterns.html#home-story). **Brief** or **Description** opens
  the whole original text and then reads **Less**.
- **Topic shelves** after the first and third stories: the topic, "Based on *n* saves", and up to 6
  cards.
- **Digests** stay as their own block.
- More stories load as the reader scrolls. The end reads "That's everything for now."

Sizes follow the Stream column, not the window. Shelves scroll sideways, take arrow keys, and have
previous and next buttons that are off at each end. Phones swipe and show no buttons.

**The list holds still.** Pages, shelves, open stories, shelf positions and the reading position are
kept for one account. Coming back finds the same rows in the same place, with the opened card focused.
It is rebuilt only by a reload, an account change, a retry after a failed first load, or losing the
last story. A save removed in the Library or the reader leaves the held rows, and the next story takes
its place and focus.

| State | What shows |
| --- | --- |
| Loading | Four skeleton stories and no shelves. The rail shows labels with skeleton rows. A held list stays instead. |
| First save | "Save your first link.", a link field with the main button, three suggested sources, and what the first save sets off. No shelves and no rail. |
| Caught up | "You're caught up for now." with the short save form, under Your last saves. While a save is prepared it reads "Your link is being prepared." |
| Error | Rows stay, with a note, the reason and **Retry**. A failed later page retries only that page. |
| Shelves unavailable | The Stream without shelves. |
| No written summary | The stored title and the first sentence of the brief or page description. |
| Failed or private source | The stored title, source and age, with a note on the story. |
| Offline | A warning strip. Loaded stories stay readable. Like and save are off. |

## Library · `/my/library`

The reader's own saves, newest first, filed by Cosmic. It is private, so it has no social actions.

The collection tree is in the sidebar, not on this page. The page header has the collection name (with
its parent when nested), a count, the read-status segmented control and a **Sort** menu. A collection
suggestion shows below it as a one-line banner. Then the rows.

Choosing a breadcrumb opens that collection. Dragging a row onto a collection or the Inbox in the
sidebar refiles it and pins it against later automatic moves. **Read later** is a filter, not a folder,
and does not take a drop. Shift-click selects several, to refile, mark as read or archive.

Loading shows six skeleton rows. An empty Library, an empty collection and an empty filter each have
their own words. A save being filed shows `Inbox`, *Filing…* and a skeleton summary.

## A saved page · `/bookmarks/[bookmarkId]`

Read, then discuss. One centred column with no rail, and a thin reading-progress line at the top of the
window that follows the scroll exactly.

The order does not change:

1. Collection path, title, source line, and actions (**Mark as read** as the main one, Open original,
   Share, more).
2. The [Cosmic brief](./guide/patterns.html#brief).
3. The article, on the same width as the brief, with highlights, quotes and images.
4. Like, comment, save and share, and a highlight count.
5. Comments, then the reader's own comment field.

Processing shows staged progress in place of the brief and a skeleton for the article. A failure says
what failed, offers **Retry**, and the original link still opens. A private link shows the
[private link note](./guide/patterns.html#private-link) with the reader's own title and notes. Not found
or no access is a 404 with a way back to the Library.

## Shared save · `/s/[slug]`

The public view of a shared save. It is the saved page without the collection path, the read button and
highlights, plus **Save to your library** and a sign-in prompt under the comments. Signed out, it sits
under the public header. It must render on the server with full Open Graph tags, because this is how
the product spreads.

## Explore · `/explore`

A feed column and a rail that hides below 900px. The topic filter is a `Select` in the feed column:
Everything, then every topic the request returned, plus the chosen one if it is not among them. There
is no feedback menu, no "updated" time and no first-save screen. A failed first or next page keeps the
feed and offers Retry. An empty topic and an empty network have their own words. Comments open in a
drawer.

## Search · `/search`

A full page as well as the ⌘K palette. The field stays under the top bar. Filters are read status
(segmented) and collection, tag and date (`Select`), and they are kept in the address. Results say
where they matched; meaning-only matches carry a `Related` tag. The answer block sits above results,
uses the whole Library while filters narrow the rows, lists every source, and never shows without one.
A failed answer keeps the results.

## Profile · `/my/profile` and `/u/[handle]`

The same view, with public data only: picture, name, counts (public saves, collections, followers,
following), then underlined tabs for Saves, Collections and Likes. Your own profile has Edit profile and
Sign out; another person's has Follow. Empty words differ for owner, tab and blocked. Private saves
and fields never appear here.

## Landing · `/`

Signed out only; a signed-in reader goes to Home. It is always light, without changing the saved theme
choice for other pages. "Close the tabs. Keep the ideas." leads into three parts built around one
sample NASA article. Large sans headings carry the promise; the serif marks the saved article. The
header has the brand, Sign in and Sign up. The footer links to the three parts.

- **Understand:** save the sample, open its sourced brief, mark it as read.
- **Retrieve:** search a one-item sample library by a remembered detail. It matches locally.
- **Adapt:** switch between a visual comparison, an audio brief with transcript, a captioned short film
  and an infographic. These are samples made in advance; the product itself writes text briefs.

The samples need no account and make no API calls. Audio and video start only on request. Sources:
[article](https://science.nasa.gov/earth/earth-observatory/earthrise-revisited-82693/),
[photograph](https://science.nasa.gov/resource/apollo-8s-iconic-earthrise/),
[footage](https://svs.gsfc.nasa.gov/4129/).

### Analytics

The production Google tag sends page views. These events show which actions lead to signup. They carry
no search text, saved links or account ids. Signup clicks show intent; count finished signups apart.
Register `cta_placement` and `sample_format` as event dimensions in GA4.

| Event | When | Parameter |
| --- | --- | --- |
| `landing_signup_click` | Click through to signup | `cta_placement`: header, hero, closing or footer |
| `landing_sample_open` | Save the sample and open its brief | |
| `landing_sample_read` | Mark the brief read | |
| `landing_library_search` | Leave the sample search after a nonempty query | `result_count`: 0 or 1 |
| `landing_format_select` | Change sample format | `sample_format`: visual, audio, short_video or infographic |
| `landing_media_play` | Start or resume audio or video | `sample_format`: audio or short_video |

## Sign in and sign up

A form column with the brand, a serif heading, one line, the fields, a full-width main button and the
provider buttons. From 1024px a panel on the right shows a sample brief and one sentence on what the
account is for. The sign-up title is "Create your account" in both apps. `/protected/reset-password`
uses the form column alone. On mobile the order is brand, title, fields, main button, Google. A field's
message sits under it; other messages sit above the buttons, so the keyboard does not hide them.
Mobile sign-in also offers a link by email. An expired or broken link opens sign-in and says so, with a
way to go on.

A signed-out reader who opens Home, Library, Profile, Explore or a saved page goes to sign-in and comes
back to that page afterwards. Search, shared saves and other people's profiles stay open and ask for an
account in place. `apps/web/lib/auth-return.ts` holds this rule.

## Frames, errors and titles

The signed-in frame, the signed-out header and the bare frame are chosen by route. The landing page has
its own frame. `app/not-found.tsx` answers an unknown address and `app/error.tsx` a page that failed to
draw, both inside the frame. Every route names its browser tab, page name first. The saved page, shared
save and profile have no route-level loading screen.
