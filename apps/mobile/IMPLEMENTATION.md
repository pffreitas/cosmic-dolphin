# Mobile architecture

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

Use [the feature map](../../docs/README.md#mobile-feature-map) for current requirements and scoped
amendments. [README](README.md) owns setup; [verification](../../docs/agents/verification.md) owns
check coverage. This document owns implementation boundaries, not release status or old test totals.

## Current scope and connected behavior

The capture/ownership boundaries below remain behavioral requirements. The original daily-picks,
topic-chip and Brief/Read descriptions are historical UI context. For current Home use the
[headline/brief row contract](../../docs/design-system/home-rows/README.md),
[For you availability amendment](../../docs/specs/for-you-feed/2026-11-28-for-you-feed.md) and
[feed sections](../../docs/functional-spec/05-feed.md#sections). The [saved-detail contract](../../docs/design-system/bookmark-detail-parity/README.md)
owns the migrated reader. Inspect current renderers rather than reconstructing the old prototype.

## Search and reader return

Every page sits in the [shared shell](components/AppShell.tsx), which owns the
[header](components/AppHeader.tsx). Home and Library show the mark; other pages show
Back in the same slot. Pages never render their own header. Its search field opens
[Search](app/search.tsx) with `from=home`, `library` or `page`. Search types into the
same header frame, so the field stays in place while the content below changes. The
transition starts after layout and respects Reduce Motion. This parameter controls
presentation only. A fresh search starts across all saves, including Archive. Opening a result
pushes the reader and preserves the search, filters, loaded rows and scroll position.
The [reader frame](components/web-bookmark/Frame.tsx) shows Back to search when
Search is the previous screen in the navigation stack.

The [search controller](lib/search-controller.ts) keeps draft text separate from
the submitted query. Idle suggestions request three collections. The filter sheet loads
the full, paginated collection and tag lists. A staged filter change can preview a
count using the submitted query after 300 ms. The preview cancels superseded
requests, skips incomplete counts and leaves matches and history alone. Apply
runs Find. Only an explicit Ask or retry starts an answer.

[Search components](components/search) distinguish a result preview from a citation.
Both validate evidence before showing it. Only result previews can move between
loaded matches. Closing a citation returns to the same answer. The
[Search requirements](../../docs/specs/2026-11-28-search-redesign.md) define account
isolation, offline coverage and stale evidence handling.

## Original connected behavior boundaries

- Home uses the existing ranked feed, public discovery and continue-reading endpoints through the generated API client. AI-generated digests retain their complete server-authored source sets. Pipeline-generated tags form topic sections, including normalized AI and self-improvement topics. Topic headings and generic descriptions are UI copy; the client does not invent an AI thesis. Topic detail opens the complete available list. Reading preferences can prioritize interests or hide a topic with Undo.
- Public recommendations are saved through the reshare API; they are never silently added to Library. Owned saves and recommendations share a source-first reading entry point.
- Library remains private and chronological, with read filters, oldest/newest ordering, collections, Inbox, Archive, manual filing and archive/restore. Offline fallback retains the existing account-specific bookmark cache. Paging ignores stale filter/account responses and prevents concurrent duplicate loads.
- In-app capture creates a pending row immediately, continues the request while the user browses, and offers retry without losing private-link fields. Captures are durably serialized in the app save queue before transport and replay only for their owning account. A completed capture invalidates the visible feed/library. The existing OS share-intent route remains available.
- Detail shows real summaries/key points and source attribution, processing/retry, explicit read controls, public conversation and an explicit publishing confirmation. Merely opening Share never publishes a private save.
- The owner reading view offers Brief and Read. Read uses the content endpoint for stored extracted article text, bounded to 500,000 serialized response bytes and labelled when partial. Original remains a separate browser action. Private notes, pasted-text recovery and Next pick use owner contracts; public-slug reading never falls back to an owner cache/endpoint. Reading size remains a device preference, and text is selectable. Existing highlights use an explicit pasted passage; the app does not automatically read the clipboard.
- Profile uses real account/public-save APIs and provides profile editing. Settings persist appearance, reading size and topic preferences per account on the device. Placeholder account/support actions were removed.
- Inter and Source Serif 4 are bundled and loaded before splash dismissal. Generated color/radius/spacing tokens remain canonical, with the approved Plum colors in `color.mobile` overrides. Generated clients/themes are updated only through their source pipelines; mobile changes preserve web token bytes unless explicitly scoped otherwise.


## Save-only share credentials

The app serializes issuance, foreground repair and acknowledged revocation before sign-out.
The extension never receives the Supabase JWT. `modules/share-queue` writes the exact shared
keychain JSON using the native bridge: SecureStore 15 appends `:no-auth` to its service,
which differs from the approved `com.cosmicdolphin.share` service. Both native targets compile
`SharedShareKey.swift` and carry `$(AppIdentifierPrefix)com.cosmicdolphin.shared`; the expanded
access group comes from their Info.plist. Installation IDs use private, device-only SecureStore.

Never run `expo prebuild --clean`. The committed iOS project and extension are maintained in
place; `expo-share-intent` has `disableIOS: true`. Run the test-only `ShareQueueTests` scheme
with `DEVICE_TEST_ID`. Its small entitled host runs Security and capture fixtures without starting the
React Native app. Capture transport tests use the local API harness described below. XCTest is
simulator evidence; it does not establish
signed-device provisioning capability. Native signed preview proof remains a separate gate.


## Native iOS share capture and import

### Scene-based host startup

The host adopts a single UIKit window scene in its committed `Info.plist`.
`AppDelegate` configures the Expo/RN factory; `SceneDelegate` creates the scene's
window and starts the root there. The application delegate retains a compatibility
window reference for Expo SDK54 modules, not a separate legacy window.
`SceneRootHost` retains the root controller across scene disconnection, detaches
it from the old window, and reattaches it without initializing RN again. A
reconnected scene delivers new intents through live link handlers rather than
trying to replace an already-running RN host's initial launch options.

Cold scene URLs/user activities are passed through `SceneLaunchOptions` to RN and
registered with Expo Linking before JS starts. Warm URLs/universal links and scene
lifecycle callbacks forward to the existing app-delegate handlers/subscribers.
`SceneLaunchOptionsTests` exercises the native initial-link dictionary and URL
context mapping; `SceneRootHostTests` covers one startup, root retention and new
intent delivery across disconnect/reconnect. `native-scene-build.test.ts` checks the committed manifest/source
contract; neither test substitutes for an actual Release launch.

When changing Xcode/linked SDK, verify a Release cold launch on the corresponding
iOS major version before submission. Build20 linked SDK27 with legacy window
startup and passed signing/Apple processing, but iOS27 immediately trapped in
UIKit's `NoSceneLifecycleAdoption` check. An iOS26 simulator did not catch it.
Test cold/warm links and background/foreground too; preserve native extension and
app-group/keychain capabilities. Do not repair this by regenerating native projects
or declaring a scene without mounting the root window.

The maintained Swift extension saves on open with the restricted shared key and sends only
URL/capture fields to the bookmark POST. It completes its extension context after the result;
it never opens the host or reads/refreshes a Supabase session. VoiceOver retains the result and
Close. Reduce Motion replaces rotation with a stationary ring. Titles use the app's bundled
serif and the panel loads canonical Signal tokens directly from the bundled tokens.json resource.

The app group is `group.com.cosmicdolphin.app`. `pending-shares-v1.json` is a JSON array of at
most 200 `{ id, url, userId?, queuedAt, notBefore? }` entries. The independent
`pending-shares-v1.lock` inode carries an exclusive flock through each mutation. Writes use a
private, protected temporary file, flush it, rename atomically, then flush the directory.
Capture persists a stable recovery row before transport while holding the lease. Success removes
only that ID; any unacknowledged request leaves it recoverable. A hard eight-second deadline
cancels transport. 429 stores Retry-After; 401 retains the owning user durably before clearing the
rejected credential. Credential publishing/clearing also takes the queue lease, preventing a
rejected in-flight save from deleting a newly published key.

The local Expo bridge snapshots and removes IDs under the same lock. CaptureProvider imports on
launch/foreground even while signed out, then the serialized AsyncStorage queue preserves the ID,
original queuedAt/notBefore and ios_share_extension/ios attribution before removing imported group
IDs. Concurrent arrivals remain in the group. Overlapping drains coalesce; newly arrived entries
still send while already attempted failures wait for a later trigger or Retry. Interrupted cleanup
may replay an accepted URL, which the API deduplicates.

The native scheme now includes a real local API fixture. Start its separate loopback-only harness
from the repository root before the XCTest command:

```bash
DATABASE_URL=postgres://postgres:postgres@127.0.0.1:5433/postgres NODE_ENV=test COMPOSE_PROJECT_NAME=cosmic-dolphin bun apps/mobile/ios/ShareQueueTests/local-api-fixture.mjs
xcodebuild -project apps/mobile/ios/CosmicDolphin.xcodeproj -scheme ShareQueueTests -destination "platform=iOS Simulator,id=$DEVICE_TEST_ID" test
```

The harness requires the disposable database marker and owns one fictional account, removed on
SIGTERM. Its explicitly injected test auth boundary is isolated from the normal API; it never
changes JWT middleware or forwards hosted business writes. Processing enqueues are counted in
this harness. Normal branch API/worker proof uses the separately guarded local pgmq infrastructure.
Never run truncating backend suites while this native fixture or device proof is active.
Native fixture publication tests support Safari/bridge probes; run the existing Z keychain cleanup
and remove only the probe's own queue IDs afterwards. Simulator and XCTest results are checkpoint
evidence. Normal-issuer signed-in replay, signed physical-device interoperability and the 20 Wi-Fi
plus 20 LTE latency trials remain package proof requirements.


## Evidence and operational references

- [Save + Today's 5 summary](../../docs/specs/mobile-reading-app/2026-11-09-save-and-todays-5/tasks.md): historical build15 and remaining beta proof.
- [Home amendment summary](../../docs/specs/mobile-reading-app/2026-11-12-unified-timeline/tasks.md).
- [Scene-repair summary](../../docs/specs/mobile-reading-app/2026-11-13-ios-scene-lifecycle/tasks.md).
- [Measurement definitions](MEASUREMENTS.md): read only when doing authorized product measurement.
- [Release runbook](../../docs/runbooks/backend-and-testflight-release.md): current reusable procedure.
- [Original implementation receipt](IMPLEMENTATION-history.md): historical checks, SQL, release/rollback requirements and local receipt paths. Old grants and pre-review gates apply only to that task.

For new changes run affected checks; the old package's all-platform/EAS gate is not a mandatory
checklist for every edit. Simulator/native fixtures, signed capabilities and physical/session/spoken
proof remain distinct. Never claim missing evidence passed.
