# Supadata production enablement

> Context: **reference** — Dated task/handoff record with original proof limits; current user scope and later source take precedence. No new grant or live result is implied.

| State | Value |
| --- | --- |
| Outcome | GitHub repository secret configured; worker deployment wiring prepared with explicit native-caption mode. Production rollout pending. |
| Next gate | PR checks, merge, then exact-SHA backend deployment and active-worker configuration/startup receipts. |
| Owner | This thread owns steps 1–4. User owns step 5: production save/reprocess test. |
| Blocker | None for delivery. Local DigitalOcean credentials are unavailable; readback uses the existing authorized deployment workflow. |
| Authorization | User: “execute steps one through four and i will do the production test as step five states.” Covers production secret/configuration, merge and deployment; no live save/reprocess is performed by this thread. |
| Starting state | Clean isolated branch `fix/enable-supadata-production`, base `f34aa23ca96c890c51e6fdb76f44dc94ad9ddbfa`, current `origin/main` on 2026-12-01. Unrelated active work in the original checkout is preserved. |

## Provider validation and credential

Live requests through the existing `SupadataTranscriptProvider` passed on 2026-12-01: the previously blocked Karpathy video `zjkBMFhNj_g` returned 12,151 English words in 2,523 ms; control `dQw4w9WgXcQ` returned 487 English words in 2,053 ms. Both used explicit `native` mode and passed expected-topic sanity checks. This proves provider retrieval, not the production save journey.

The user supplied the credential through private input. Repository secret `SUPADATA_API_KEY` was created and its name/update metadata verified at 2026-12-01T23:40:48Z. No credential value is in repository files or task receipts.

## Configuration change

`.do/worker-app.yml` supplies `SUPADATA_API_KEY` as a `SECRET` with `RUN_TIME` scope and `YOUTUBE_TRANSCRIPT_MODE=native` with `RUN_TIME` scope. Speech generation stays disabled. No application, schema, contract or client changes are needed.

The worker deploy step receives the repository secret, substitutes it into a private temporary app spec, and removes that file on success or failure. A missing key stops before updating the worker. Other app-spec fields and the existing log-forwarding overlay are unchanged. Readback requires an ACTIVE deployment on the expected image tag, a nonempty runtime secret and native mode, and outputs only safe deployment/configuration fields. The existing queue-startup gate remains required.

## Verification

- `bun --no-env-file test scripts/log-forwarding/__tests__`: 78 passed, 964 assertions on Bun 1.3.14, including source-overlay preservation. No database touched.
- Actual worker deploy shell executed with a fictional doctl boundary in four cases: success, missing credential, stale active image tag, incorrect active transcript mode. All passed expected exit checks. The success fixture verified runtime secret metadata/value, native mode, image/instance settings and preserved log destination. Temporary spec permissions were 0600; no fictional secret appeared in output, and temporary files were removed on success and readback failures. Missing-key case made no platform call.
- YAML parsing and `git diff --check` pass. DigitalOcean's official app-spec reference confirms `SECRET`/`RUN_TIME`; godo's deployment model confirms active deployments include their own spec.
- Full fresh-checkout compilation/backend suites, real Linux images and packaged extraction proof remain the existing backend workflow's deployment gates. No local shared test database was reset or truncated. PR checks and rollout receipts will be recorded below.

## Release receipts

Pending. Do not interpret repository-secret creation or provider validation as production enablement. The user will run the authenticated production save test after rollout is verified.
