# One component set for the mobile app

> Context: **active** — Plan in progress. Steps 1 to 9 are done, with some checks still owed. Steps 10 and 11 are open.

**State on 2026-12-26.** The parts, the parts screen, the list and its check exist. Every screen after sign-in uses the parts. [Checks still owed](#checks-still-owed) lists what nobody has looked at yet.

The accent and design guide change is merged with these parts: `ui/Button.tsx` fills with `colors.accentFill`, and the guide's [mobile page](../../design-system/guide/native.html) describes this set.

Open the [prototype](2026-12-25-mobile-component-set/prototype.html) first. It shows every part in light and dark, on iPhone and Android, at three text sizes. Library, Topics and Settings are rebuilt from those parts alone.

The app has two overlapping sets, `components/ui/Signal.tsx` and `components/web-home/Primitives.tsx`, and screens draw the rest by hand. This plan ends with one set in `components/ui`. A coding agent should then find every part there and have no reason to write its own.

Read from `main` at `0fb35010` on 2026-12-25. It does not change settled decisions: the floating menu, the wording, and what each screen does stay, apart from the differences listed under [What readers will notice](#what-readers-will-notice).

## 1. What exists today

This was the state before step 1. Counts are uses in product code, without tests.

| Kind | Signal (older) | Primitives (current) | Drawn elsewhere |
|---|---|---|---|
| Text | `textStyle()` | `Copy`, `webText()` | `SearchCopy`; `ThemedText`, only on the not-found screen |
| Button | `Button`, 75 in 17 files, many of them rows in sheets | `Action`, 39 in 9 files | `SheetButton`, `SearchControl`, sign-in buttons, text links in Search |
| Icon button | `TopBarAction` | `Action` with no text | `HeaderBack`, the three dots in `BookmarkCard`, save in `Recommendation`, password eye, clear and remove in Search |
| Pick one | `Segments` (Library), `Chip` (Settings) | None | Read state in Search, "Read when" in Save, theme in the drawer |
| Text field | `layout.input`, a style only | None | About 13 files style their own |
| Row | None | None | Topics, filters and sources in Search, `SidebarRow`, and `Button` used as a row |
| Sheet | `Sheet`, 13 in 7 files | None | `SaveSheet` and Home comments have their own |
| Question before acting | None | None | None. All 19 `Alert` calls report a result |
| Page title | `PageHeading` | None | Sign-in, Search |
| Message in place | `Notice`, 24 in 9 files | None | Home, Search, and the failed and private panels |
| Toast | `Toast`, `CaptureFailureToast` | None | Library shows Undo in a `Notice` above the list |
| Empty | `EmptyState` | None | Home, Search |
| Loading | `SkeletonRows` | None | Home, Search, and the word "Loading…" in comments and the drawer |
| Tag | None | `Tag` | New and Read on the shelf, Today, applied filters in Search |
| Person, site | None | None | Four avatars; `Favicon`, `SourceInitial` |

**States.** Signal's `Button` has pressed, focus, busy and disabled. `Action` has no busy state and does not fade when disabled. `SheetButton` has all of them, but at another size. No field has a shared error state. `BookmarkCard`, Topics rows, `Recommendation`, `HeaderBack` and sign-in have no focus ring.

**Screens that mix sets.** The saved page, `CaptureStatus` and `CopiedLink` import both. Home, Library, Save and Search mix them through components they share.

**Problems this turned up**

- Delete on the saved page happens at once. There is no question and no Undo. The web asks.
- An empty filter in Library offers "Save a link", as if the reader had no saves.
- The floating menu can cover Library's last row, because the list ends 32pt from the bottom instead of 112.
- "Restore hidden Home topics" gives no sign that it worked.
- Sign-in shows Apple and Facebook buttons that can never be pressed. Its fields have no visible label, and its errors arrive as alerts.
- Nothing uses `TodayProgress`, `ExternalLink`, `TabBarIcon`, `useDebounce`, `lib/share-layout` or `lib/private-link`.

## 2. The set

One file per part in `apps/mobile/components/ui/`, named as on the web. Theme and text roles sit beside them in `theme.ts`: one `useTheme()`, and one scale, which is the current one. The page margin (16pt) and the space under a scroll view (112pt) become named values.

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

## 4. Order of work

Each step ships alone and moves whole screens. When two screens share a component, the first step adds the new version beside the old one, and the last user's step deletes the old one. No view mixes sets on the way.

Steps 1 to 9 are done. Start next at step 10. To see a screen without an account, run `bun run sample:mobile`. It serves made-up saves, and can also show an empty account, a slow connection or a failure.

| Step | Moves | Watch for | Tests today | Add first |
|---|---|---|---|---|
| 1 | Nothing. Build the parts, the parts screen and the lint rule. Do the two device checks | Changing a screen by accident | `Signal`, `contrast` | One test file per part |
| 2 | Settings, sign-out control | Sign-out failure | None: Settings is stubbed | The whole screen |
| 3 | Topics (`collections.tsx`) | First real sheet; keyboard | Part of `home-navigation` | Load failure, create failure |
| 4 | Library, save row, waiting saves | Undo after archive; changes made elsewhere | `home-navigation`, `library-removals` | Empty filter, offline, last row clear of the menu |
| 5 | Profile, Topic page | Shares the save row | `topic-state`, part of `home-navigation` | Profile load and save failure |
| 6 | Home, its menus, comments, toasts | Menu tests expect exactly five actions; return position | `bookmark-actions`, `home-*`, `Toast` | Focus returns to the row |
| 7 | Save, copied link | Losing a link while saving; clipboard timing | `save-durable`, `save-clipboard` | Field error is announced |
| 8 | Search and its sheets | Header focus; filters | Five search suites, `back-and-dolphin` | Largest text |
| 9 | **Saved page**, reading tools, failed state | Riskiest: 1,600 lines, five sheets, and checks that stop one account's late reply reaching another | `bookmark-reading`, `bookmark-failure`, `[id]` | Delete asks first; each sheet; reading tools |
| 10 | Sign-in, sign-up, Share on Android, not-found, header icons, dev screens | Password managers; sign-in return | `android-share`, `AppShell` | Both sign-in screens |
| 11 | Delete `Signal.tsx`, `Primitives.tsx`, `TopBar`, the old scale, `layout`, Ionicons and the unused files. Rename the `web-*` folders | Nothing visible | Everything above | None |

Settings goes first because it has no list and no sheet. Library follows Topics because it needs the proven sheet. The saved page waits until every part has shipped elsewhere.

Every step is checked on iPhone and Android, light and dark, default and largest text, and with VoiceOver on the parts it uses for the first time. The finished steps were checked on an iPhone simulator only.

### Checks still owed

Every finished screen was checked on an iPhone 17 Pro simulator with iOS 26.5 and made-up data. Home, Search, Save, Settings, Topics, Library and the saved page were seen in light and dark, and at the largest text size. The row that offers a copied link was seen only in tests: the simulator's clipboard holds text, not a link. The items below have no owner yet. Do the first two soon, because later steps repeat any fault in a part.

| Not checked | What could be wrong | Done when |
|---|---|---|
| Android | `ActionMenu` and `Sheet` have their own Android code. Nobody has run it, and the part tests run as iPhone only | On an emulator, menus, sheets and `confirm` open, work and close with Back wherever the finished screens use them. Tests cover the Android menu and sheet |
| VoiceOver | Focus can get lost after a sheet or menu closes. A notice or toast can go unread | Focus returns to the button that opened it, and each message is read once |
| A real iPhone, and iOS before 26 | System sheets look and move differently there | The finished screens are seen on both |
| Dark mode and largest text on Profile and Topic | Text can be cut or hard to read | Both are seen |
| Sign out, to the end | Only its failure message was seen on a device. Tests cover the rest | A signed-in test account signs out and lands on sign-in |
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
- Saved page: Delete asks first. Share, Text size, the note and your highlights open in system sheets. A share that fails says so in the sheet. A save that is gone, that you may not see, or that could not load each has its own message. List marks sit beside their words. The article follows the text size chosen in Settings.
- Failures appear beside what failed instead of in an alert.

## 5. Keeping it that way

- **One list.** [components.json](../../design-system/components.json) names every part with its file on web and on mobile, or says why a platform has none.
- **One check.** `bun run components:check` runs in CI. It fails when the list, the guide and the files disagree. It also fails when a screen on either platform draws a control itself. Files not yet moved are exceptions with a step number. An exception that is no longer needed fails too, so each finished step makes the list shorter. After step 11 only exceptions with a written reason remain.
- **A screen with all the parts.** `/dev/parts`, for development builds only, like `/dev/home`. It shows each part in each state, in both themes.
- **A test that it is complete.** Every file in `components/ui` must appear on that screen. The test also checks names, target sizes, spoken states and the 1.3× limit.
- **The guide.** [components.md](../../design-system/components.md) now also defines `Notice`, list rows, `Copy`, icon buttons and `confirm`. The [design guide](../../design-system/guide/native.html) lists every part, and a test fails when one is missing. A new part changes the code, the parts screen and the guide together.

## Decisions for you

| Question | Recommendation | If not |
|---|---|---|
| Should Delete ask first? | Yes: "Delete this save?", with the web's words. Built this way in step 9, still yours to change | It goes back to instant and permanent |
| Hide the Apple and Facebook buttons until they work? | Yes. Show Google and email only | They stay, and look broken |

Until you decide, steps 9 and 10 follow the recommendations.

**Decided on 2026-12-25.** `Segmented` stays our own control, and its mark slides. We compared it with the real iOS control on a simulator. At rest they look almost the same. The iOS control changes our colours and cuts long labels, and it needs a new package and a new native build.
