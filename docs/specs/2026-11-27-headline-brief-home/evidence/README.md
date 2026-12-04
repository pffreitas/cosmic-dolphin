# Evidence for Home headline and brief rows

> Context: **historical** — Dated implementation, review or release evidence; recorded grants and pending states are not new execution instructions.

[implementation.md](../implementation.md) records ownership, source lineage and coverage. [gates.json](./gates.json) indexes commands, results and logs. Source implementation is local only; independent review and delivery are parent-owned.

The required packaged-browser check passed all eight assertion groups in the unchanged AMD64 worker image at 512 MiB and one CPU. [worker-browser-pass.json](./worker-browser-pass.json) binds the script hash, image, limits, networking and exit 0/no-OOM state. Execution used existing Rosetta support in a new task-owned ARM64 VZ VM; it does not establish native cloud performance.

Earlier QEMU user-mode execution was OOMKilled before assertions ([receipt](./worker-browser-oom.json)); the optional ARM64 image attempt [failed](./logs/linux-worker-native-build.log) its existing glibc requirement. Rosetta's initial network-none run passed seven groups and then blocked the script's required public HTTPS example.com assertion. The final bridge-network execution matches the workflow. No code, assertions, timeout or limits were weakened. API/worker startup proofs remain separately isolated from business networks.

## Browser component proof

[web-layout.json](./web-layout.json) comes from the committed [verifier](../../../../scripts/verify-home-rows-layout.js) running real development Home components with [shared synthetic cases](../../../../apps/mobile/dev/home-row-cases.json). It covers all three scopes, both themes, widths 320/390/1280 and calibrated 100/200% equivalent browser zoom: 36 layouts, 18 bookmark cases each, zero geometry/contrast/target/keyboard errors, page errors or content-image requests. Eight additional galleries cover populated, row cases, paging, loading, new reader, empty scope, error and offline.

The zoom check reduces the CSS viewport and sets device pixel ratio. CSS body zoom alone was rejected because it retained desktop media behavior at narrow effective widths. Keyboard checks traverse enabled source/title/footer controls, verify focus rings and operate Expand/Collapse with Enter/Space. Synthetic offline galleries keep transport actions disabled; generated-client behavioral tests separately prove enabled action writes.

To reproduce against a task-owned development server with fictional service configuration:

```bash
playwright-cli -s=headline-brief open 'http://localhost:3001/dev/home?parity=1&state=row-cases'
playwright-cli -s=headline-brief run-code --filename scripts/verify-home-rows-layout.js
playwright-cli -s=headline-brief close
```

The verifier uses the open page's origin. It writes screenshots under /tmp; the copies below are durable and show the first row expanded after keyboard interaction. Initial collapsed content is covered separately by the shared-case integration tests. These images do not certify a live production session.

| Width / theme | Normal | 200% equivalent |
|---|---|---|
| 390 / light | [PNG](./web-390-light-1.png) | [PNG](./web-390-light-2.png) |
| 390 / dark | [PNG](./web-390-dark-1.png) | [PNG](./web-390-dark-2.png) |
| 1280 / light | [PNG](./web-1280-light-1.png) | [PNG](./web-1280-light-2.png) |
| 1280 / dark | [PNG](./web-1280-dark-1.png) | [PNG](./web-1280-dark-2.png) |

## Native runtime proof

The inspected device was iPhone 17 Pro, iOS 26.5 simulator, host local, device F3CF81FA-5972-40A4-83EF-0D077C02B571. This run opened its own T3 device session and used the freshly bound agent-device command for launches, deep links, inputs, snapshots and screenshots. No other device claim was reused or closed.

The existing Expo development binary loaded current JS through a task-owned Metro server with fictional local service URLs. The actual native gallery at cosmicdolphin://dev/home?state=rows uses the shared fixture and real Home components. It proves the inspected rendering, Expand interaction, scope reset, long-source wrapping and large-text reachability. It does not prove a new signed binary, physical device, normal production account, TestFlight, spoken VoiceOver or Android rendering.

| Render | Evidence |
|---|---|
| Expanded same-field text | [PNG](./native-expand.png) |
| Default text, light / dark | [Light](./native-default-light.png), [dark](./native-default-dark.png) |
| Long source wraps, age stays together | [Light](./native-long-source-light.png), [dark](./native-long-source-dark.png) |
| Earlier metadata-cap large gallery captures | [Light](./native-large-final-light.png), [dark](./native-large-final-dark.png) |
| Unread scope | [PNG](./native-unread-light.png) |
| Short source, actual 44×44pt target | [PNG](./native-short-source.png), [bounds](./native-short-source-bounds.json) |
| Fresh-launch accessibility-large digest | [Complete summary](./native-digest-summary-large.png), [all six sources](./native-digest-large-relaunch.png), [source bounds](./native-digest-large-relaunch-bounds.json) |
| Historical live-size transition | [PNG](./native-digest-large.png), [bounds](./native-digest-large-bounds.json); cached frames were inconsistent until fresh launch |
| Historical large metadata before the 24→32 cap | [Light](./native-large-light.png), [dark](./native-large-dark.png); diagnostic, not the final metadata layout |

Headline/brief text is uncapped. Only metadata follows the approved 24→32 line-height growth and control labels retain their established scaling cap. Original light appearance and large text setting were restored and the app relaunched. Live simulator text-size transitions produced inconsistent cached frames; fresh-launch accessibility-large is the final large-text proof, and live resizing is not certified. [native-token-contrast.json](./native-token-contrast.json) calculates 40 foreground/surface pairs from the generated webColors actually used by Home; minimum ratio 4.859. This is token proof, separate from pixel sampling and spoken accessibility. Home's native Action does not lower disabled opacity.

## Backend and environment proof

[linux-images.json](./linux-images.json) binds actual AMD64 image identities to clean tracked source at 8ddf3f65. [backend-input-identity.txt](./backend-input-identity.txt) confirms unchanged backend/contract/generated-client/dependency inputs through the final implementation. Fresh frozen installation and full contract/compiler proofs used pinned Bun 1.3.11. Client behavior changes after that snapshot were checked with the final full client suites.

Shared, API and worker database suites ran serially on one owned disposable database. The default Docker context and eight running shared containers were preserved. The final API suite ran on native Linux ARM64 using unchanged exact-loopback fixtures, avoiding AMD64 emulation timing/CPU artifacts. Startup proof used fictional service credentials and an internal-only Docker network after test completion and queue purge. No hosted SDK/pgmq traffic or production migration was used.

Failed assertions, invalid harness selectors, missing fixture contract fields and unsuccessful platform attempts remain in [failed-runs.txt](./failed-runs.txt) and indexed logs. Logs normalize terminal ANSI codes and trailing whitespace; results and assertions are retained. [decisions.tsv](./decisions.tsv) is append-only. Independent whole-feature/trail review is pending with the parent; no review result is fabricated.
