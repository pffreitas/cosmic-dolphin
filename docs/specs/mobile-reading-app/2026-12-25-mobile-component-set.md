# One component set for the mobile app

> Context: **active** — Built. All 11 steps are done. The [checks still owed](#checks-still-owed) are the open work.

**State on 2026-12-26.** Every screen of the app is built from one set of parts in `apps/mobile/components/ui`. The two older sets, the second type scale and the second palette are gone. CI fails when a screen draws a control by hand.

To build or change a screen, start with the guide's [mobile page](../../design-system/guide/native.html). This file records why the set looks the way it does. The [prototype](2026-12-25-mobile-component-set/prototype.html) shows every part in light and dark, on iPhone and Android, at three text sizes.

## 1. Why

On 2026-12-25 the app had two overlapping sets, and screens drew the rest by hand. There were two scales of text, 13 files with their own text field, four avatars and three kinds of small button. No field had an error state, and several rows had no focus ring. The work turned up these faults, all fixed:

- Delete on the saved page happened at once, with no question and no Undo.
- An empty filter in Library offered "Save a link", as if the reader had no saves.
- The floating menu could cover Library's last row.
- "Restore hidden Home topics" gave no sign that it worked.
- Sign-in showed Apple and Facebook buttons that could never be pressed, and its errors arrived as alerts.
- Someone who opened a deleted save could still see the phone's old copy.

The work did not change settled decisions. The floating menu, the wording, and what each screen does stay, apart from [what readers will notice](#what-readers-will-notice).

## 2. The set

One file per part in `apps/mobile/components/ui/`, named as on the web. Theme and text roles sit beside them in `theme.ts`: one `useTheme()` and one scale, the same as on the web. The page margin (16pt) and the space under a scroll view (112pt) are named values.

| Part | Purpose | Variants and states | Web |
|---|---|---|---|
| `Copy` | All text | Role, tone, line limit | Type roles |
| `Button` | A command in words | Primary, secondary, ghost; small, normal; pressed, focus, busy, disabled | `Button` |
| `IconButton` | A command as an icon | Plain, selected, like; pressed, focus, disabled | `Button size="icon"` |
| `Tag` | A fact, or an applied filter | Topic, neutral, accent with remove | `Tag` |
| `Segmented` | Pick one of 2 to 4 | Side by side, stacked; focus | `Segmented` |
| `TextField` | Any text entry | One line, several, password, link; hint, count, optional, focus, error, disabled | `Input`, `Textarea`, `Label` |
| `ListRow` | One line that opens or chooses | Icon, detail, count, chevron, tick, indent, danger; pressed, focus, disabled | Sidebar and menu rows |
| `ActionMenu` | Commands for one thing | Title, message, danger item | `DropdownMenu` |
| `confirm` | A question before a permanent act | Normal, danger | `Dialog` |
| `Sheet` | A short task | Footer, back; cannot close while saving | `Sheet`, `Dialog` |
| `PageHeader` | A screen's title | With or without a line under it | `PageHeader` |
| `Notice` | A message in place | Information, error, success; action | `FormMessage` |
| `Toast` | It worked | With or without Undo | `Toast` |
| `EmptyState` | What is empty, and what to do | With or without an action | `EmptyState` |
| `Skeleton` | What is loading | Saves, rows, text; still when motion is reduced | `Skeleton` |
| `Avatar` | A person | 22, 28, 64 | `Avatar` |
| `FaviconChip` | A site | Icon, or first letter | `FaviconChip` |

**Rules for every part**

- Targets are 44pt on iPhone and 48dp on Android, even when the part looks smaller. They never overlap.
- Content text has no upper size limit. Labels inside a control stop at 1.3× and wrap. Above 1.3× a title is never cut.
- Role, name and state are always set. `IconButton` will not compile without a label.
- Parts take no `style` for colour, size or radius, only for outer spacing.
- Icons are lucide at stroke 1.7.

**Left out.** `Chip`: `Segmented` and `Tag` cover both its uses. A danger button: destructive actions sit in a menu, then `confirm`. Switch, checkbox, tooltip, card and progress bar: no screen has one. The header, floating menu, drawer, search field, save row, shelf, reader and processing steps stay app parts, built from these where they can be.

## 3. System or ours

The rule: Liquid Glass comes from iOS, and we never draw it. That gives readers the native feel and keeps the guide's ban on glass effects.

| Part | iPhone | Android |
|---|---|---|
| `ActionMenu` | System action sheet, opened from its button | Our bottom sheet with `ListRow` |
| `confirm` | System alert | System dialog |
| `Sheet` | System sheet, dragged down to close | Our bottom sheet; Back closes it |
| `Segmented` | Ours. The mark slides to your choice | The same |
| `TextField` | System input in our frame | The same |
| Pull to refresh, share sheet, keyboard | System already | System already |
| Everything else | Ours, so text, colour and spacing match the web | The same |

The system action sheet has no icons and no tick for the current choice. Sort therefore says the current order on its button and in the menu's title.

**Two questions, answered on an iPhone 17 Pro simulator with iOS 26.5**

1. **Sheet.** The system sheet works without a route. `Sheet` holds a small screen stack of its own. It fits its content, grows, moves with the keyboard, closes by drag, and stays open while saving.
2. **Action sheet position.** It opens from its button under the New Architecture.

Not checked yet: Android, iOS before 26, and where VoiceOver goes after a sheet closes.

The release build's Xcode version was not checked. It decides whether the store build gets Liquid Glass at all.

## 4. What is left

The steps shipped one screen at a time, in pull requests #289 and #298 to #303.

### Checks still owed

Every screen was checked on an iPhone 17 Pro simulator with iOS 26.5 and made-up data. Home, Search, Save, Settings, Topics, Library, the saved page and sign-in were seen in light and dark, and at the largest text size. The row that offers a copied link was seen only in tests: the simulator's clipboard holds text, not a link. The items below have no owner yet. Do the first two first, because every screen repeats a fault in a part.

| Not checked | What could be wrong | Done when |
|---|---|---|
| Android | `ActionMenu` and `Sheet` have their own Android code. Nobody has run it, and the part tests run as iPhone only | On an emulator, menus, sheets and `confirm` open, work and close with Back wherever screens use them. Tests cover the Android menu and sheet |
| VoiceOver | Focus can get lost after a sheet or menu closes. A notice or toast can go unread | Focus returns to the button that opened it, and each message is read once |
| A real iPhone, and iOS before 26 | System sheets look and move differently there | Every screen is seen on both |
| Dark mode and largest text on Profile and Topic | Text can be cut or hard to read | Both are seen |
| Google sign-in, and the link by email | Both leave the app. The made-up server has no Google and sends no email | A real account signs in both ways on a phone |
| Share on Android | Only its message for something that is not a link was seen, on an iPhone | A link shared from Chrome saves, offline and online |
| Web, in a browser | Sign-in and sign-up share a new password field, and the text selection menu is slightly taller | Both pages and the menu are seen on a phone and a desktop width |

`/dev/parts` needs no account, so start there. For the screens, run `bun run sample:mobile`.

### What readers will notice

- Page titles are 24, not 29, as on the web on a phone.
- Library: the sort button shows the order; archive answers with a toast; an empty filter offers "Show all".
- Home: the menu on a story is the system menu; comments, Later and Move are system sheets; a failed page load says "Try again" where the list ends.
- Save: a system sheet; the link field has a label and shows its own error; a private link says "Private link saved".
- Search: filters, a match and an answer open in system sheets; a list of choices has a tick on the one in use; a number in an answer opens its source; a page of matches that did not load says so where the list ends.
- Header: its text stops growing at 1.3×, so it is never cut.
- Drawer: rows are taller, so no two share a tap; the account opens in a sheet, with one control for the theme.
- Topics: Inbox and Archive have their own icons; the name field has a label and shows its own error.
- Settings: one control for each choice; restoring topics says how many and confirms.
- Saved page: Delete asks first. Share, Text size, the note and your highlights open in system sheets. A share that fails says so in the sheet. A save that is not here, that needs you to sign in, or that could not load each has its own message. List marks sit beside their words. The article follows the text size chosen in Settings.
- Sign-in and sign-up: every field has a label and its own error, Apple and Facebook are gone, and password managers can fill in and save. Sign-up asks for the password once, because it can be shown.
- Failures appear beside what failed instead of in an alert.

## 5. Keeping it that way

- **One list.** [components.json](../../design-system/components.json) names every part with its file on web and on mobile, or says why a platform has none.
- **One check.** `bun run components:check` runs in CI. It fails when the list, the guide and the files disagree. It also fails when a screen on either platform draws a control itself. An exception needs a written reason, and one that is no longer needed fails too.
- **A screen with all the parts.** `/dev/parts`, for development builds only, like `/dev/home`. It shows each part in each state, in both themes.
- **A test that it is complete.** Every file in `components/ui` must appear on that screen. The test also checks names, target sizes, spoken states and the 1.3× limit.
- **The guide.** [components.md](../../design-system/components.md) now also defines `Notice`, list rows, `Copy`, icon buttons and `confirm`. The [design guide](../../design-system/guide/native.html) lists every part, and a test fails when one is missing. A new part changes the code, the parts screen and the guide together.

## Decisions for you

| Question | Recommendation | If not |
|---|---|---|
| Should Delete ask first? | Yes: "Delete this save?", with the web's words. Built this way in step 9, still yours to change | It goes back to instant and permanent |
| Hide the Apple and Facebook buttons until they work? | Yes. Show Google and email only. Built this way in step 10, as on the web | They stay, and look broken |

**Decided on 2026-12-25.** `Segmented` stays our own control, and its mark slides. We compared it with the real iOS control on a simulator. At rest they look almost the same. The iOS control changes our colours and cuts long labels, and it needs a new package and a new native build.
