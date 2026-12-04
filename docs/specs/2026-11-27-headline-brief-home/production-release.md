# Headline and Brief Home production release

> Context: **reference** — Dated task/handoff record with original proof limits; current user scope and later source take precedence. No new grant or live result is implied.

| Field | Final result, November 28, 2026 |
|---|---|
| Outcome | Production delivery is complete. Web, API and worker are ACTIVE and healthy. iOS 1.0.0 (32) is processed and available to the existing internal Beta group in TestFlight. |
| Source | Feature [PR #270](https://github.com/pffreitas/cosmic-dolphin/pull/270) merged as `d70f7390`. Packaging [PR #271](https://github.com/pffreitas/cosmic-dolphin/pull/271) merged as `04e1f5be`. Both squash trees match their verified candidates. |
| Authorization | Paulo requested “Full send this pr to prod.” No audience expansion, data deletion or billing upgrade. |
| Review | Existing three-round Sol approval retained. Independent shipping and production-image verification both returned PASS+NOTES. No extra code-review round or budget reset. |
| Owner / next gate | This final record carries documentation delivery. No remaining product-release gate or blocker. Physical/session and broader parity acceptance remain separate from this release. |

## Delivered artifacts

| Component | Verified result |
|---|---|
| Web | [Workflow 46194620097](https://github.com/pffreitas/cosmic-dolphin/actions/runs/46194620097) succeeded at `04e1f5be75006aa16d2b9b6d64ddda6c097b55dc`; active deployment `82e9e1e3-5fec-4ffe-978d-fa7831d6cd3e` uses that image. [Website](https://cosmic-dolphin.com) returns HTTP 200. |
| API / worker | [Workflow 46191848898](https://github.com/pffreitas/cosmic-dolphin/actions/runs/46191848898) passed builds, serial tests, migrations, image publication and deployment at `d70f739067a4951a50256e50a1b9a4c1ecb63565`. Both images are ACTIVE. API health returns 200; actual worker logs confirm the bookmarks queue started. |
| iOS | Local EAS production IPA 1.0.0 (32), source `d70f7390`, verified host/share-extension STORE signatures, production API/issuer, 35 font hashes including 29 frozen Cosmic fonts, and 338 source files. Native inputs are unchanged in `04e1f5be`. |
| Submission / Apple | [Submission e9e6eb0f](https://expo.dev/accounts/cosmic-dolphin/projects/cosmic-dolphin/submissions/e9e6eb0f-6a01-4e31-8fa8-3bd1e649b0f1) is FINISHED. Apple build `ba380186-4e6e-4d4e-8704-3960b6b7da4f` is VALID, unexpired and IN_BETA_TESTING; read-only API queries confirm membership in existing internal Beta group `2cec83b6-864f-41ef-9434-652ba953e18c`. |

[Release ledger](./evidence/release/release-ledger.json), [Apple/group proof](./evidence/release/apple-build32.json), [signed artifact](./evidence/release/signed-artifact-summary.json), [shipping verdict](./evidence/release/shipping-verdict.md) and [independent image verification](./evidence/release/web-independent-receipt.md) preserve exact identities and limits.

## Failures and limits

The first web image omitted a shared gallery fixture; the one-line Docker COPY repair restored the build. A local QEMU attempt then exhausted its owned 8 GiB VM; the same source passed at 16 GiB. [Failed observations](./evidence/release/failed-release-observations.md) retain both causes and corrections. No production timeout or assertion was weakened.

Expo's cloud Free-plan quota blocked internal iOS/Android previews until December 1. The existing local signed-production path delivered iOS 32 without a subscription purchase or duplicate submission. Internal previews remain an operational follow-up; recheck quota before any separately requested retry. Expo doctor reported pre-existing alignment warnings; this task added no dependency-policy change.

Actual component/runtime, transport, image, signing and Apple/group proof are distinct. No physical production-session, spoken accessibility, live text-resizing, Android production or cloud-performance certification is claimed. Image-bookmark cards remain explicitly deferred by Paulo. No new in-scope product tech debt was identified.

## Cleanup and closure

Task-owned browsers, containers, native device claims, signing keychain/profiles and build working directory are closed or removed. Owned Docker VMs are stopped with caches retained. The verified IPA and private logs remain protected for reproducibility. The active review checkout, unknown sentinels and unrelated parent landing work are retained. All eight shared containers remain running with their original IDs.

The production endpoint is ready to close; this record carries the final evidence and dispositions. No recurring retry, deployment watcher or unsubmitted artifact remains. The full native parity acceptance gates in its own record are not closed by this release.
