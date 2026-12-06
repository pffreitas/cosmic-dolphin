# Floating Home button · 2026-12-06

> Context: **reference** — Dated task record with its original proof limits. Current user scope and later source take precedence. No new grant or live result is implied.

**Current outcome:** merged to `main` as `c5aeaa879b6a7459147b4f03f1fb8d9aa220267a` ([PR #281](https://github.com/pffreitas/cosmic-dolphin/pull/281)).
**Next gate / owner:** physical-device and real-account QA, if wanted / user.
**Blocker:** none for source delivery. TestFlight availability is not verified by this task.

## Approved scope

On native, the bottom-left floating hamburger gains a Home button beside it. The user approved
variant A of [`prototype.html`](./prototype.html): a joined capsule whose Home segment is absent on
Home. The look follows the design system's opaque `nav-surface`, not Liquid Glass translucency.
Web keeps the single floating button.

## Implementation

`apps/mobile/components/web-home/FloatingNavigation.tsx` is the only production file.

- The existing `homeActive` prop is the only input. Home passes the default `true`. The tab layout
  and the saved-bookmark `Frame` pass `false`.
- `homeActive === true` renders the original 48 × 48 circle. The Home button is not in the tree.
- `homeActive === false` renders a 97 × 48 capsule: hamburger, a 1 × 22 `accent-fg` divider at
  0.2 opacity, and a 48 × 48 Home button labelled "Go to Home".
- One `navSurface` fill sits on the row behind both segments. Each button is transparent until
  pressed, then shows `accentHover` on that half only.
- The Home segment grows from width 0 to 49 with `withTiming` (`motion.duration`, `motion.easing`,
  `ReduceMotion.System`). With Reduce Motion on, it appears at full width at once.
- `goHome()` calls `router.dismissTo("/")` when `router.canDismiss()` is true, otherwise
  `router.navigate("/")`. The drawer's Home row uses the same function.
- The focus ring for either button is drawn on the outer View, outside the blur clip.
- `apps/mobile/jest.setup.js` now mocks `react-native-reanimated` and `react-native-worklets`
  globally with their shipped mocks.

## Verification

All native evidence below is **simulator + fixture session** on iPhone 17 Pro, iOS 26.5. The local
Supabase project host did not resolve, so a throwaway harness faked the session and served
fixture data. It was never committed. This is not real-account or physical-device proof.

| Check | Result | Evidence |
| --- | --- | --- |
| Lint, Jest (483 passed), typecheck at `b0c0374a` | pass | PR #281 CI and verifier logs |
| Library capsule is one continuous fill, light and dark | pass | [light](./a-library-light-zoom.png), [dark](./a-library-dark-zoom.png) |
| Home keeps the single 48 pt circle | pass | [light](./b-home-light-zoom.png), [dark](./b-home-dark-zoom.png) |
| Capsule grows 48 → 97 pt in about 190 ms with motion on | pass | [frames](./c-motion-on-library-light-frames.png) |
| Pressing Home tints only the Home half | pass | [pressed](./e-pressed-home-light-zoom.png) |
| Home from Library, from a bookmark, and from the drawer lands on Home; Back does not return | pass at `cf0407bb`, unchanged since | verifier report |

Independent Opus 5.5 review blocked `cf0407bb`: notches let the page show through the capsule,
and the grow-in never played. The fix round `b0c0374a` passed review and live checks.

## Follow-ups

| Item | Impact | Next action | Done when |
| --- | --- | --- | --- |
| Cold start on `/bookmark/[id]`, then Home, then Back returns to the bookmark | Only a deep link that opens a bookmark first. No production entry point does this today. | In `goHome`, call `dismissTo("/")` when the focused root route is not `(tabs)`. | A test that starts at `/bookmark/1`, presses Home, and goes back stays on Home. |
| Keyboard focus rings the whole capsule, not the focused half | Hardware-keyboard and Switch Control users cannot see which half has focus. | Draw a per-segment ring that sits inside the clip. | Focus on each half shows a distinct ring. |
| Search, topic, collections and the reader have no floating control | Those screens do not get the Home button. | Decide whether those screens should show `FloatingNavigation`. | User decision recorded. |
| Local `.env` files point at a Supabase host that returns NXDOMAIN | No live sign-in on this machine; native proof needs a fixture harness. | Update the local env files to the current project. | The app signs in on the simulator. |

Owner for each item: unassigned.
