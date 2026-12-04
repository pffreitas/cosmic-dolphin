# PR270 independent shipping verification

> Context: **historical** — Dated implementation, review or release evidence; recorded grants and pending states are not new execution instructions.

Goal: headline and Cosmic Brief drive bookmark opening in compact authenticated Home rows on web and native, across For you, Following and Unread.

Verdict: PASS+NOTES. No observed feature regression. This is runtime shipping verification, not a fourth Sol/code-review round.

Head ee102c3fd92aafaca087ecd1d4c1d44f934458c7. Base main f134c2afd8e14a399f7e6eb097a912a5cc028f38. T3-prepared isolated checkout /Users/paulo.freitas/.t3/worktrees/cosmic-dolphin/31dd6ff9-695c3e1ac4995e3f. Starting branch verify-headline-brief-home at775674e33316acd807d08ec41c21cea2be20a81e. Only pre-existing untracked .Jules/sentinel.md; preserved. No source/docs edits, commits, pushes, merges, deployment or watch.

Observed proof

- Ran base then head sequentially in this checkout. Matched existing populated galleries show the base lead/More for you/tags/reading time/saved markers and the head uniform compact source-age/title/first-sentence/footer rows. Shell and Pick up remain. Screenshots base-web-1280-light.png, head-web-1280-light.png, base-native-light.png and head-native-matched-light.png.
- Chromium real Home/Redux/adapter gallery at localhost3217 passed the existing verifier. Three widths320/390/1280 × two calibrated100/200% scales × light/dark × three scopes =36layouts,20bookmark rows each. Eight state galleries passed. No geometry/contrast/target/keyboard failure, page error or tracked content-image request. web-layout.json contains each assertion result. Inspected desktop/narrow/expanded screenshots.
- Actual native Expo development binary, current head Metro JS at8177, iPhone17Pro iOS26.5 simulator, fresh own T3device claim. Inspected each scope, light/dark, first sentence, same-field Expand, same-footer actions, selected/unknown hearts and long-source age alignment. Expansion clears on scope change. Fresh-launch accessibility-large retains reachable title/brief text and all6digest sources. Digest summary/keypoints/sources and only Like are observed separately. Native snapshots/PNGs record these states.
- Web Comments sheet opens/closes, overflow menu opens, expansion remains. Source click attempted the exact original sourceUrl in a new tab and retained expanded Home. Fictional source DNS failure is expected. Owner href/bookmarks/own-multi and public href/s/bakery01 observed separately.
- Native owner headline opened the existing detail route error against the absent fictional localAPI. Bound in-app Back retained full expanded Home. native-owner-destination.txt and native-return.txt distinguish the failed destination fetch from passing return retention.
- Focused web real React/Redux/Home/generated-client transport suite56/56 passed. Native real Home/Auth/Preferences/Capture/MobileAPI/generated-client rows/navigation suites84/84 passed. These cover every row case, owner/public opens, successful/failed Likes on both clients, web Save/Share state, native action eligibility, digest Like, refresh/paging/open-return, stale acknowledgements and account/scope fences. A further targeted native Save/public-detail check passed5/5, with24tests excluded by the name filter. It verifies reshare failure and real public-slug detail HTTP routing for followed/reshared card/menu opens. Mock session/network/browser boundaries are explicit. web-transport-summary.txt and native-transport-summary.txt record results; original logs retain act/navigation warnings.
- git diff --exit-code 4ced725fede8d045ea800c2983830b45b0647123 HEAD -- apps packages scripts bun.lock package.json passed. Full diff since that approved head contains9documentation/evidence files only. Existing three-round Sol ledger and parent build/backend/image receipts were read and retained. Unrelated suites/images were not rerun.

Limits and failed observations

- Synthetic galleries are real app components with fixture data. This is not production-account/session, physical, signing/TestFlight, Android, spoken accessibility, live text resizing or native/cloud performance certification.
- Native gallery Like tap left state unchanged, so no successful write/rollback is claimed from that tap. Like success/failure and web action acknowledgements are verified by focused real-provider/generated-transport tests. Native Share eligibility is covered by each row case; no live native Share result is claimed. Web gallery intentionally disables write actions.
- Native detail had a request failure because no fixtureAPI was running; successful populated detail transport is covered by the mocked-boundary tests. The development warning overlay was dismissed with the bound command and verified gone.
- Wrong wrapper-label scrolling, expired refs and immediate post-relaunch gallery routing were observation failures. Followed tool advice, used exact control labels and waited for actual root/bootstrap state. failed-observations.txt preserves them. No timeout/assertion changes.
- The existing floating native drawer can overlap the lower-left scroll content in both base/head. Scrolling makes that content reachable. This is unchanged shell behavior.

Commands

- bun install --frozen-lockfile. Client postinstall build succeeded. Own checkout only.
- Base/head web: NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 NEXT_PUBLIC_SUPABASE_ANON_KEY=fixture-not-a-secret NEXT_PUBLIC_API_URL=http://127.0.0.1:3030 bun x next dev --webpack --port 3217, from apps/web.
- Base/head native: EXPO_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321 EXPO_PUBLIC_SUPABASE_ANON_KEY=fixture-not-a-secret EXPO_PUBLIC_API_URL=http://127.0.0.1:3030 CI=1 bun x expo start --dev-client --localhost --port 8177. Head adds --clear, from apps/mobile.
- playwright-cli -s=pr270-shipping open/goto localhost3217/dev/home?parity=1&state=populated. run-code --filename scripts/verify-home-rows-layout.js. Existing verifier screenshots copied into this task directory after the run. Additional screenshots/snapshots and source-request observation are in this directory.
- apps/web: bun run test -- components/feed/__tests__/home-view.dom.test.tsx.
- apps/mobile: bun run test -- --runInBand --runTestsByPath app/__tests__/home-rows.test.tsx app/__tests__/home-navigation.test.tsx.
- apps/mobile: bun run test -- --runInBand --runTestsByPath components/__tests__/bookmark-actions.test.tsx --testNamePattern="visible Save|shared-slug HTTP".
- device_open local/F3CF81FA-5972-40A4-83EF-0D077C02B571 returned own bound agent-device command. Used only that command for app open/relaunch at8177, cosmicdolphin://dev/home?state=rows, taps, scrolls, settings, back and screenshots, plus device_screenshot to inspect. No alternate UI driver.

Prove It Works changed the proof choice: actual Home components/runtime and explicit transport boundaries, not a static prototype or compiler-only claim.

Cleanup: closed only browser pr270-shipping, stopped owned Next/Metro sessions, restored large text/light appearance and closed own bound device session/panel without simulator shutdown. Ports3217/8177 have no listeners. Checkout remains at exact head; unknown sentinel remains untouched. No watch was started.
