# Web and mobile

> Context: **active** — Maintained platform or identity implementation guidance; read only for this feature scope.

The [design guide](./guide/index.html) is the authority for both apps, and
[its mobile page](./guide/native.html) lists the mobile parts. This file records where the apps differ
on purpose, how to compare them, and code boundaries that a visual change must keep. When matching a
screen, the shipped web component is the reference, not an old prototype or task brief. A visual match
does not allow a change to product behaviour.

## Differences that are meant

| Area | Web | Mobile |
| --- | --- | --- |
| Header | Page background, straight corners | Dark star-field masthead with rounded bottom corners |
| Navigation | Sidebar; below 768px a floating menu button | Floating button with a Home half away from Home |
| Choosing from more than four | `Select` | A sheet of `ListRow`s |
| Segmented | The mark changes place at once | The mark slides |
| Menus | `DropdownMenu` | System action sheet, without icons or ticks |
| Saving a link | Closes at once, reopens on a rate limit | Keeps the link first, then offers a note and Read later |
| Sign in | Email, password and Google | Also a link by email |
| Keyboard hints, tooltip, hover | Yes | No. A press shows instead |
| Comment edit, delete, reply and report | Yes | Not built. Add only when asked |

Record a new intended difference here. Share `SourceMark`, `SourceCover`, identity colours, wording and
the order of parts; keep those the same.

## Sharing code and tokens

- `tokens.json` is the one source. `bun run tokens` writes `apps/web/app/tokens.css`,
  `docs/design-system/tokens.css` (an exact copy) and `apps/mobile/constants/theme.ts`.
  `bun run tokens:check` checks them. Do not edit them by hand. These checks read tokens, not drawn pages.
- Mobile gets one palette (`colors`), the web type roles at their narrow sizes (`type`), shadows as
  `effects`, and no CSS gradients. Draw a gradient on purpose, with a native effect or an asset.
- Clients do not import `packages/shared`. Expo does not import web React or Radix components. Share
  data and formatting rules (identity colours, counts, link parsing, source lines) and give each
  platform its own renderer. A shared helper package, if ever made, has no DOM, Next, React Native or
  backend dependency.
- On mobile, `constants/fonts.ts` turns a role into a bundled Inter weight or a Source Serif optical
  cut, so keep its font files and names in step. Do not stand in another font or a fake weight. The font
  generators are `scripts/generate-home-fonts.py` and `scripts/generate-detail-fonts.py`. The
  star-field image is made by `scripts/generate-header-starfield.py` from `assets/header-starfield`.

## Adapting a part for mobile

1. Find the web part in [components.json](./components.json) and read what it really draws.
2. Keep its slots, states, fallbacks and words. Pass navigation, clipboard, images, focus and storage in
   from the platform.
3. Name each native difference: hit slop, Dynamic Type, safe area, keyboard, gesture. Do not change
   padding or colour and call it adaptation.
4. Reuse the part everywhere it applies, and compare as below.

## Native code boundaries to keep

- `SaveSheet` only draws. Keep it in a native `Modal` with keyboard avoidance: a transparent route alone
  left Home readable to screen readers. Safe areas sit outside the matched product area.
- Capture stores the link before it shows confirmation, keeps the latest intent through create and
  update, and keeps replay, Remove, late arrivals and account fences.
- Clipboard detection is not reading content. Use the system Paste. A preview is optional, gives the
  title only, and never blocks saving.
- A save route filled in advance needs a matching account id. An account change remounts the private
  form at once. Do not loosen ownership checks to make a link or a test easier.
- The saved detail screen is `/bookmark/[id]` (web `/bookmarks/[bookmarkId]`). Prove changes on that
  screen.
- Keep the committed iOS project, its `react-native-svg` pod and its extensions. Never run
  `expo prebuild --clean`.

## Seeing states

Use the real components with sample data: web `/dev/patterns`, `/dev/library`, `/dev/bookmark`,
`/dev/home` and `/dev/save`; mobile `/dev/parts`, `/dev/home` and `/dev/save`. They prove composition,
not sign-in, network, ranking or physical devices. Check other routes, such as search, profile and auth,
directly.

## Comparing screens

A shared token file is needed but not enough. For a pair of pictures, record the commit, route or
fixture, data, viewport, device scale, browser or OS, fonts, theme, text size, safe areas and state.
Fix dates and images, wait for fonts and images, and stop motion on both sides. Compare bounds, line
breaks, clamps, borders, radii, colour and crops before any whole-image diff, and judge text smoothing
apart. Match default text size first, then test large text on its own. Around breakpoints, try 639, 640
and 641, 767 and 768, 899 to 901, and 1023 and 1024px.

Cover, where they apply: every button variant and field state; long names, missing and broken images;
each feed, Library and search row state; callout and progress states; reader elements and highlights;
social counts 0, 999 and 1000; drawers and menus with the keyboard; offline and account changes.

The system share sheet, keyboard and bars cannot match a browser. Compare the product content and list
those as platform differences. A simulator, a signed build, a physical device and a spoken VoiceOver
check are different proofs; say which you have.

## Build checks for native parity

From the root: `bunx tsc --noEmit` in `apps/mobile`, `bun run --cwd apps/mobile lint`,
`bun run --cwd apps/mobile test -- --runInBand`, `bun run tokens:test`. For save behaviour, first run
the mobile tests matching `save-durable`. The web galleries import JSON fixtures from
`apps/mobile/dev`; the web Docker build must copy them, so test a clean image when those imports change.

Feature records hold the evidence: [Home](./home-parity/tasks.md), [Save form](./save-parity/tasks.md),
[saved detail](./bookmark-detail-parity/tasks.md). The open device acceptance is in the
[history](./history.md#native-web-parity).
