# Search verification receipts

> Context: **historical** — Dated Search implementation checks and explicit proof limits.

Observed 2026-12-04 on `feat/search-redesign`, contract commit `e4471902`, with core/web/native working-tree changes. These receipts preserve observations. They do not establish final candidate approval, deployment or current runtime state. [Coverage](coverage.md) and [current task](implementation.md) carry remaining work.

## Evidence index

| ID | Checked source / boundary | Observed result | Limit |
| --- | --- | --- | --- |
| C1 | [V2 core DB tests](../../../packages/shared/src/__tests__/services/search-v2.test.ts) | Initial 8 passed; subsequent core/processor/chunk/capture subset reached 151 passed | Disposable DB only; final broader checks pending |
| C2 | [Authenticated HTTP walking tests](../../../apps/api/src/tests/search-v2-walking.test.ts) | 2 passed, 13 assertions; real Fastify/SQL and local auth transport | Auth/model/proxy fixtures, no hosted or physical claim |
| W1 | [Web lifecycle tests](../../../apps/web/lib/search/__tests__/search-state.test.ts) | Web full suite 562 passed, one existing skip; 35 focused Search tests | Final-source render changed after initial screenshots |
| W2 | [Web transport](../../../apps/web/lib/search/__tests__/transport.test.ts), [SSE](../../../apps/web/lib/search/__tests__/stream.test.ts) | Owner/token cancellation and fragmented UTF-8/framing/terminal cases passed | No production proxy or model quality |
| W3 | [Actual Search controls](../../../apps/web/components/search/__tests__/search-view.dom.test.tsx) | Lead reran 3 passing DOM tests after visual cleanup | React act warnings retained; no spoken AT |
| W4 | [Telemetry tests](../../../apps/web/lib/search/__tests__/telemetry.test.ts) | Initial/private/history navigation suppression verified in VM; production build passed | No live Google-property inspection |
| W5 | Actual desktop/touch app against Fastify fixture | Header-only entry, explicit Find/Ask, Preview/Open, deliberate filters, scrolled reader return, offline rows, history/sign-out, both themes and 200% checks reported; Lead inspected two screenshots | Deterministic embedding/answer model; final visual cleanup render pending |
| N1 | [Native controller](../../../apps/mobile/lib/__tests__/search-controller.test.ts), [provider](../../../apps/mobile/contexts/__tests__/SearchContext.test.tsx) | Mobile full suite 452 passed, two existing skips; types/lint passed | Native runtime incomplete |
| N2 | [Native transport](../../../apps/mobile/lib/__tests__/search-v2.test.ts) | Bundled transport, owner/abort and fragmented stream boundary tests passed | No completed native Ask runtime stream |
| N3 | [Native history](../../../apps/mobile/lib/__tests__/search-history.test.ts), [offline](../../../apps/mobile/lib/__tests__/search-offline.test.ts) | Generation/purge/quarantine and cached-metadata identity/filter/page tests passed | Offline/history native surface receipts incomplete |
| N4 | iOS simulator build and partial actual app | Header, idle global route, Find, exact Preview and normal reader open observed | Precedes final corrections; reader Back/Ask failed at device tool |
| N5 | Android ARM64 debug build | Build passed; initial install failed ABI, corrected install failed downgrade | Current candidate not rendered |
| Q1 | [Frozen corpus/key](../../../scripts/fixtures/search/corpus-and-key-v1.json) | Exact SHA256 `9122cedea52109e3754c9640b22939374f3600425312b294004c2bc78a83db37`; 120 seeded independent queries | AI-authored synthetic source/key; human grounding and representative corpus absent |

Commands used the task-local Bun 1.3.11 binary. Fresh contract generation and client build passed. Scoped web/mobile types, lint and full tests passed in their lane reports. Core owns serial DB checks and later Linux image/capacity/provider proof. No overlapping fixture truncation occurred during the app read-only window.

## Native artifact and tool limits

The native lane recorded mobile source-manifest SHA256 `3c35337925f220e2210c4c81eee18eef674229781f9abdea2c026f9a7960f195`, original ARM64 debug APK SHA256 `d172c787588628f46ac06f0b656fc96aaba59fca1c0ba48d006bb6f746f18c2d`, and iOS simulator executable SHA256 `16e6630a306cd3f0d4158afe2b351cddf5d9e3a8d3f0013dce5da9d68443eeda`. Earlier iOS renders preceded final focus/history/auth corrections; hashes do not close final-source runtime proof.

The iOS bound `back --settle` failed before dispatch twice, including `open --foreground`, with `display 1 has no simulator touchscreen HID service: 1 touchscreen service, 0 on this display, 0 with a readable registry ID`. Android corrected ARM64 installation failed `INSTALL_FAILED_VERSION_DOWNGRADE` after the earlier `INSTALL_FAILED_NO_MATCHING_ABIS`. Both lanes stopped device interactions under tool instructions. No uninstall, app data deletion or alternate interaction route was used.

Read-only Android package diagnostics found installed versionCode 7. Lead prepared a version-8 ARM64 debug APK using an external task-local Gradle init override, leaving committed native configuration unchanged. Build and APK metadata passed; SHA256 `2fc6a07ea4939dc3511fc4b4b82cccd67fcd86f75c8704b098a9c17c3dbe58c0`. This replaced only local debug build output. The user approved a T3 retry. Alternate iOS simulator installation passed; Android rejected this APK with `INSTALL_FAILED_UPDATE_INCOMPATIBLE` because its signing certificate differs from the installed app. Installed data remains intact; no uninstall was attempted. App runtime awaits the core-owned fixture window.

Paulo confirms no physical phones are available. Physical iOS/Android proxy streaming and spoken VoiceOver/TalkBack remain unverified. Simulator, mock transport, debug/ad-hoc signing and compiled tests are separate receipts. Native release and full acceptance remain held at their missing gates.

## Pending final proof

- Stable final candidate, full compiler inputs, serial backend regression gates and token/docs checks.
- Exact Linux API/worker image builds and startup, capacity/deadline/cancellation proof.
- Development-only candidate calibration, human claim-hash judgments, frozen held-out evaluation and recall outcome observations.
- Final-source desktop/touch renders after cleanup and native stream/return/offline/focus/text-scale receipts.
- Genuine same-SHA backend readiness provenance before web publication; no activation or deployment receipt exists.
- Independent whole-feature Sol review; implementation ledger remains 0/3.

## 2026-12-04 development provider smoke

[Recorded metrics](evidence/development-smoke/metrics.json), [similarities](evidence/development-smoke/similarity-observations.json), [answers](evidence/development-smoke/answer-observations.json) and [unjudged source/claim bundle](evidence/development-smoke/human-review-bundle.json) preserve one development-only run against the exact frozen synthetic input. These are historical fixture artifacts, not current sources or valid live evidence tokens.

Related development precision is 50 relevant hits out of 55 emitted (0.9091), but intended-save recovery is 14/20, so its gate fails. Held-out was not evaluated at an accepted frozen policy. The separate `openai/gpt-4o-mini` exploratory Ask run at threshold -1 answered 20 answerable queries and abstained on 20 no-evidence queries. Of the 20 related-only queries, three answered, sixteen abstained and one terminated `GROUNDING_FAILED`. It emitted 23 claims; all remain human-unjudged. No Ask threshold was selected and policy remains inactive.

The earlier run used a copied environment Gemini model that OpenRouter reported unavailable; it stopped rather than making the remaining answer calls. The separate declared-model run did not rewrite environment files. Raw observations are persisted for diagnosis and future hash-bound human review. Explain the Number requires treating the failed recovery, grounding error and missing judgments as real results rather than counting only successful responses.

## 2026-12-05 current native continuation

After the explicit device-route retries, the selected iOS17Pro/iOS26.5 app completed Find, Ask and original citation Preview. Both iOS and the task-only Android debug app completed intended reader opening and native Back with query/loaded rows restored. The installed Android release package was not debuggable, so an external Gradle override created `com.cosmicdolphin.searchproof`; its installation and current-JS runtime succeeded without replacing existing apps or changing committed native configuration. This identity is a diagnostic artifact, not a production binary receipt.

Natural append typing retained committed results and disabled Ask. An early replacement-fill step produced Clear behavior; it was not used as evidence of ordinary user editing. Android completed actual Expo-fetch SSE and original source Preview against the deterministic local fixture. Dark appearance and the `accessibility-extra-large` text-size category rendered; original observed light/large settings were restored. No numeric font multiplier or physical/spoken equivalence is claimed from the named category.

The new compact filter UI has targeted tests but still awaits final live selection/Apply/Cancel/scale proof. Core has reported passing actual auth/SQL/model cancellation through a version-guarded pinned-Bun bridge; Root needs the updated fixture before its native Stop check. UI commit `026b7f2e` was verified with web 563, mobile452 and full typecheck; subsequent refinement requires its fresh candidate checks.


## Lead native continuation, 2026-12-05

UI commits `026b7f2e` and `44932079` were exercised through T3's bound device commands on iPhone 17 Pro/iOS26.5 and Pixel7/Android14 ARM64. Android used a task-only debug application ID to preserve the installed production app and its data. The current Search JavaScript came from pinned Bun1.3.11/Metro18087. Fastify5489, auth5499 and owned PostgreSQL5458 were real local transports; originals, accounts, embeddings and answer events were synthetic. No physical, spoken-AT, production-proxy or distribution-signing equivalence follows.

Both platforms passed fresh global header entry without keyboard/context prefill, explicit Find, natural draft append retaining committed rows and disabling Ask, compact five-field filters, Apply on committed `starter` while preserving `starter unsent`, filtered Sourdough result, original numbered-source preview, and reader Open/Back retaining query/rows without Ask or keyboard restart. Retry followed immediately by Stop produced an explicit incomplete terminal state on both. Slower earlier Stop taps raced a completed fixture answer; these were not counted as cancellation failures or passing Stop receipts.

The named OS category `accessibility-extra-large` and dark appearance were tested after relaunch. iOS scrolling reached all five fields while Apply/Cancel stayed visible. Android tag search found a vocabulary item beyond the initial visible choices; system Back returned to the filter overview. These are render/control checks, not spoken focus-order certification or a numeric scaling claim. Appearance and text size were restored to light/large.

Android Library metadata was cached online, then airplane mode and Wi-Fi-off were applied through the device command. Find `Private spending` returned its cached title with **On this phone**, timestamp, incomplete-coverage copy and Ask disabled. After connectivity restoration, explicit Retry returned online rows. Remove one query and Clear recents worked. iOS sign-out returned **Connect to finish signing out** because the deterministic fixture omitted the existing share-key revocation route. The owner identified this before any successful sign-out claim; corrected-fixture proof is pending. No original app data or keychain was cleared.

[Native receipt manifest](evidence/native-runtime-2026-12-05/manifest.json), [iOS Stop](evidence/native-runtime-2026-12-05/lead-ios-stop-proof.txt), [Android Stop](evidence/native-runtime-2026-12-05/lead-android-stop-proof.txt), [iOS large-text filters](evidence/native-runtime-2026-12-05/lead-ios-filters-dark-ax3.png), [Android large-text filters](evidence/native-runtime-2026-12-05/lead-android-filters-dark-ax3.png), and [Android offline Find](evidence/native-runtime-2026-12-05/lead-android-offline-metadata.png) preserve concrete observations.

The Lead released DB5458 to the owner after ending native requests. Physical iPhone/Android and spoken VoiceOver/TalkBack remain unavailable. Held-out human grounding and accepted capacity gates remain distinct from these native receipts.


The focused corrected-fixture iOS retry passed. A new submitted query preceded real app Sign out; the app reached the sign-in screen with private Search hidden. Real password sign-in returned Home, and fresh header entry showed global idle Search with no prior recents. The system password-save prompt was declined. [Post-sign-out reentry](evidence/native-runtime-2026-12-05/lead-ios-post-signout-reentry.txt) preserves the resulting tree. This closes the local diagnostic sign-out omission; genuine hosted revocation remains a separate release fact. DB5458 was released again and the Lead's Metro stopped.


## Final controlled capacity and source freeze

Core/release/harness commits `67262c0a`, `c20593ff`, `771322fc` are frozen. Full shared 621, API 448, worker 49, monitoring SQL 15 and harness 5 checks pass; native 455 plus2 existing skips and web 563 plus1 existing skip pass. Generated contract, workspace8-task compiler and web production build pass. API lint retains one confirmed base unused-variable error; changed-file lint has no errors. Comment-only cleanup `e8f32f1b` removes 18 blocks / 41 comment lines, retains six proven external constraints, changes no behavior, and passes affected lint plus full workspace/scripts types. Independent implementation review remains 0/3.

[Capacity manifest](evidence/capacity-2026-12-05/manifest.json) binds the raw receipts. The script times generated-client serialization through local proxy, real Linux API/SQL and response parsing. API is limited to1CPU/512MiB; task-owned Linux DB runs on8CPU/16GiB with2GiB buffers. Proxy imposes50msRTT/5Mbps. Each of ten owners has10,000 saves/250,000 dense1536-vector chunks. Five repeated broad/narrow batches produced100/100 HTTP 200, no foreign or duplicate identities, pooled p95 2,818ms and run-p95 range2,767–2,823ms. **All 50 broad responses were limited because exact semantic work hit its deadline**; all 50 narrow responses were complete. This is bounded degraded Find proof, not fast broad semantic retrieval. A separate exact broad diagnostic took12,155ms. Ten scoped owner continuations each returned1,000 distinct intended identities across50pages with no omissions.

The larger-owner extension has11,000 saves/275,000 chunks. Its five repeated batches also produced100/100 HTTP 200, p95 2,825ms and run-p95 range2,765–2,839ms, with the same broad-limited/narrow-complete split and zero identity violations. Controlled Ask streams have attributed prose, but genuine provider batch1 ended in10 ASK_UNAVAILABLE outcomes and key-corrected batch2 in10 honest abstentions without attributed prose. These do not qualify the 8-second real-prose target. Human/heldout quality, physical proxy and spoken accessibility remain open; actual policy inactive. Exact final-image stamps will follow the final documentation commit and are not inferred from the earlier 771322 image build.


Post-review corrections and bounded current-platform checks are indexed in [correction receipts](evidence/review-r1-corrections/verification.json). Earlier image/runtime results above retain their recorded inputs.
