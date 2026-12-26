# Backend and TestFlight release

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

Use this runbook for an authorized release of this monorepo. It records the release boundaries exposed by [Save + Today's 5](../retrospectives/2026-11-12-save-and-todays-5.md). Inspect the current workflows and CLI help before using commands; versions and interfaces can change.

## Establish the candidate

Read the feature spec and task record. Record the user grant, intended audience, branch, original base, reviewed SHA, final PR head, review ledger and remaining proof. Preserve existing work and hooks. In this repository the default/deploy branch is `main`, even when a request calls it “master.”

Resolve physical-device, normal-session and live accessibility availability early. Fixtures, simulators and signed capability inspection can advance implementation, but do not prove those outcomes. Record any user-authorized beta exception precisely; do not carry it into a later release as a standing waiver.

Preflight the *release path* before the final review: fresh-checkout generated inputs, full backend compiler inputs, Docker workspaces, migration CLI/config/target compatibility, native signing, production public configuration and existing submission credentials. A green PR workflow may not exercise any deployment job.

## Prove backend inputs and tests

From the repository root, with the tested Bun version in `package.json` and the workflows:

```bash
bun install --frozen-lockfile
bun run apispec:compile
bun run apispec:build
bun run --cwd packages/shared build
bun run --cwd apps/api build
bun run --cwd apps/worker build
```

Run the complete `bun run apispec` pipeline when TypeSpec changes. It requires the generator's Java dependency. Compare generated output with the candidate; never repair generated client files by hand.

`bun install` is insufficient proof: root `postinstall` catches a failed client build. Contract tests also read compiled OpenAPI, which can be missing on a fresh runner. The API's full TypeScript build includes tests importing the generated client. Its Dockerfile must include the client manifest/source and explicitly build it; removing tests or narrowing compilation conceals the missing workspace.

Use only the disposable local database. Coordinate its ownership before reset or teardown:

```bash
bun run db:test:up
bun run db:test:reset
node scripts/with-test-db.mjs bun run test:backend --concurrency=1 --force
```

Shared/API/worker tests truncate the same database. Run them serially, without native/API fixtures using it. `scripts/with-test-db.mjs` sets explicit local values, which avoids inherited hosted settings and Turbo environment filtering. A local SQL connection does not redirect Supabase SDK/pgmq RPCs; a local worker proof must isolate those separately. Never change production auth or queue code to make a fixture pass.

`db:test:down` discards the database. Use it only when no other task owns a fixture or test session. Investigate memory/disk/kernel evidence before attributing a killed Postgres process to WAL, a particular test or a Bun version.

## Build Linux images without disturbing other work

Inventory Docker context, VM resources and running containers first. A shared 2 GB VM killed compiler processes and four existing database containers during this release. Do not retry heavy builds there or stop other containers to make room.

On a Mac using Colima, a separately owned profile is one option. Choose resources supported by the host; the successful proof used 8 GB and 4 CPUs:

```bash
colima start --profile cosmic-dolphin-build-proof --memory 8 --cpu 4 --activate=false
docker --context colima-cosmic-dolphin-build-proof build --platform linux/amd64 -f apps/api/Dockerfile -t cosmic-dolphin-api-proof .
docker --context colima-cosmic-dolphin-build-proof build --platform linux/amd64 -f apps/worker/Dockerfile -t cosmic-dolphin-worker-proof .
```

Use a clean tracked-source context for release proof; exclude `.env`, local dependencies and stale build output. Inspect [.dockerignore](../../.dockerignore) and image inputs. Bind source identity to the result, not just an image tag. Local emulation/Rosetta builds do not prove native cloud performance.

Inspect required dependency artifacts when install scripts are skipped. In the current API image, shared/client/API builds are explicit; worker installation has different lifecycle requirements. Smoke the actual API startup and generated-client import with fictional environment values and no business-network access. Verify the packaged worker browser under the workflow's memory limit.

Colima may not share host `/tmp` mount paths. Copy a fixture using `docker cp` or stdin rather than treating a missing mount as an app failure. Remove only owned containers, then stop only the owned proof profile. Preserve the default context. If an incident affects existing services, report it and restore their prior state within authorization; successful readiness checks do not prove preservation of interrupted transactions.

## Merge and verify production backend

Complete the plan's required review and local checks before pushing. Keep one bounded review ledger across feature and release fixes. Plan room for deployment corrections; do not silently reset an exhausted budget. Current user authorization governs any exception.

In T3, link each PR immediately after creation/takeover/push. Handle existing feedback, then use the PR watcher and end the turn while waiting. On a wake, verify the exact live head/base, required checks/reviews, unresolved threads and mergeability. Fetch the base immediately before an authorized merge; use the allowed merge method and a head guard, without protection bypass. Stop the watch before handback. Do not reopen merged PRs or push to `main` merely to publish bookkeeping.

After merge, compare the merged tree with the final reviewed PR tree. Locate the new backend run for the **exact merged SHA**. Do not confuse an older failed or queued run with the current release. `gh run watch <run-id> --exit-status` can wait for a workflow; PR waits still use T3's PR watcher.

Verify each required stage in [.github/workflows/deploy-backend.yml](../../.github/workflows/deploy-backend.yml):

| Stage | Required evidence |
| --- | --- |
| Build/tests | Completed backend build-and-test job (`backend-tests.yml`), with required tests passing |
| Migrations | Successful linked production migration push, or “already up to date” |
| API | Actual image build/push and App Platform deployment success/ACTIVE |
| Worker | Image build/push, packaged extraction, deployment `--wait` and an actual bookmarks queue startup/processing log |

Worker markers must come from runtime output, not the workflow's echoed grep command. A failed migration or skipped deploy leaves the backend gate closed even when tests pass.

The workflow pins Supabase CLI **2.122.1**. CLI 3 rejected `[inbucket]` and changed the default `db push` target. A section rename alone was insufficient compatibility proof. Upgrade CLI/config/target semantics together with disposable checks and review. Root `bun run db:migrate` changes only the local development database; the workflow is the only path to production.

For a genuinely stuck Actions run, inspect its exact head, jobs, concurrency, workflow state and service status. Record cancellation responses accurately. A “cannot cancel” response is not successful cancellation. Do not create repeated replacement runs; any authorized recovery dispatch must be singular and identified.

## Build iOS locally and submit it once

Mobile builds run on a Mac, not in CI. Pushes to `main` only run the mobile checks. This path does not use the EAS plan's cloud build allowance; it still uses the EAS account for signing credentials, the build number and the upload.

Start after the required backend gate is green. Build from a clean checkout of the exact commit to release, normally the merged `main`: a local build packages uncommitted changes too. It needs Xcode, CocoaPods and fastlane.

```bash
git status --short                      # must be empty, apart from files you know are not build inputs
git rev-parse HEAD                      # record this commit
cd apps/mobile
bunx eas-cli whoami                     # must list the cosmic-dolphin account
bunx eas-cli env:list production | cut -d= -f1   # names only: API URL, Supabase URL and anon key

OUT=~/.cache/cosmic-dolphin-releases/$(date -u +%Y%m%dT%H%M%SZ); mkdir -p -m 700 "$OUT"
bunx eas-cli build --platform ios --profile production --local --non-interactive \
  --output "$OUT/CosmicDolphin.ipa" > "$OUT/build.log" 2>&1 < /dev/null
```

Run the build in the background; it takes several minutes. Each attempt uses up a build number, even a failed one, so read `build.log` before retrying. Two messages are expected and harmless: Expo Doctor reporting failed checks, and App Store Connect authentication failing with “Input is required”.

Check the result before uploading. The bundle ID must be `com.cosmicdolphin.app`, the build number must match the log, and the encryption flag must be `false`:

```bash
unzip -q -o "$OUT/CosmicDolphin.ipa" -d "$OUT/ipa"
APP="$OUT/ipa/Payload/CosmicDolphin.app"
for key in CFBundleIdentifier CFBundleShortVersionString CFBundleVersion ITSAppUsesNonExemptEncryption; do
  echo "$key=$(/usr/libexec/PlistBuddy -c "Print $key" "$APP/Info.plist")"
done
codesign --verify --deep --strict "$APP" && ls "$APP/PlugIns"   # valid signature, share extension present
grep -c -a 'https://api.cosmic-dolphin.com' "$APP/main.jsbundle"   # at least 1
```

Never print service-role keys or signing credentials. Committed native projects make `app.json` changes alone insufficient proof, so verify changed entitlements or configuration in the signed app. Then upload that exact file:

```bash
bunx eas-cli submit --platform ios --profile production --path "$OUT/CosmicDolphin.ipa" \
  --non-interactive > "$OUT/submit.log" 2>&1 < /dev/null
```

Record the submission ID from `submit.log`. If only the upload failed, fix its cause and submit the same file again; do not rebuild. Do not build or submit again just because Apple is still processing.

Android has no TestFlight equivalent and no release path here. Use `bun run --cwd apps/mobile android:device` to install on a connected device.

### Cloud builds, only when the user asks

**Deploy Mobile** can still be started by hand on `main` with `destination` `internal` or `testflight`. Both use the monthly cloud allowance. `ios_build_id` retries the submission of a finished production cloud build without rebuilding. To resume automatic previews, remove the `workflow_dispatch` condition from `build-internal` in `deploy-mobile.yml` and update `mobile-pr-workflow.test.ts`.

## Verify actual TestFlight availability

Run EAS reads from `apps/mobile`, using the installed/tested CLI:

```bash
bunx eas-cli submit:view <submission-id> --json
bunx eas-cli submit:status -p ios -e production --json --non-interactive
```

Match the submission ID, bundle, app version and build number to the file you built, and that file to its recorded commit. A local build has no EAS build ID; for a cloud build also check `build:view <build-id> --json`. Submission `FINISHED` proves completed upload; Apple processing and beta-group assignment are later stages.

If the read-only status command cannot resolve multiple native schemes/targets, first verify the host bundle in the native project and production build. The tested EAS CLI supports this scoped lookup:

```bash
EAS_DANGEROUS_OVERRIDE_IOS_BUNDLE_IDENTIFIER=com.cosmicdolphin.app bunx eas-cli submit:status -p ios -e production --json --non-interactive
```

Use this override **only for this read-only lookup**, never for building or submitting another identity. The existing EAS credentials service/account key resolved ASC access; no new Apple login was needed. If no authorized key is available, use the harness's secret flow and report the precise verification gap without exposing credentials.

For `MISSING_EXPORT_COMPLIANCE`, inspect the app's existing declaration and actual encryption usage. This release already declared `ITSAppUsesNonExemptEncryption: false` in `app.json`, but the committed native host plist did not contain it. The authorized release applied that same declaration to the exact uploaded ASC build. Do not automatically answer false for a new app or changed encryption; resolve the declaration with its owner when needed. Rebuilding was unnecessary.

Require Apple `processingState: VALID`, an unexpired build, internal `IN_BETA_TESTING` (or the appropriate intended-audience state) and actual assignment to the intended group. The existing internal all-builds **Beta** group picked up build 15 automatically after compliance cleared. Check before adding groups, testers or links; finishing a release does not authorize expanding its audience. Internal availability does not imply external Beta App Review approval or public App Store release.

## Hand back a durable result

Report version/build, intended audience, merged head, backend result and exact Apple state. Keep the current release summary easy to find in the task record. Commit useful sanitized lessons/run IDs/links when documentation work is authorized; retain private raw receipts outside the repo with unique stage filenames and restrictive permissions. Do not overwrite a “before” receipt with a final read.

Keep failed attempts and proof limits. Outstanding normal-session, physical-radio, live spoken accessibility, device installation and future metric observations remain explicit. Successful delivery is not proof that the product's reading/conversion goals improved.
