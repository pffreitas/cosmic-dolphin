# Search release review, round 3

> Context: **historical** — Independent release-input review at c5a80e2a; S12 blocks pending correction.

Goal: release both Find and Ask under the explicitly approved documented exceptions while retaining production safety and truthful evidence.

VERDICT: **CHANGES REQUESTED**

One new release blocker, S12, is reproduced at the frozen head. It is an API deployment-input defect, not a waived qualification gap. Preserve the resolved S1 through S11 conclusions.

## Reviewed identity and scope

- Branch `feat/search-redesign`.
- Exact reviewed head `c5a80e2aa55483b5bda39b63b8a7d5dbd6a7a2f5`.
- Reviewed tree `0b138833eec841c9ab9231d244323db321e01b49`.
- Original base `ef06f4dcbb5eb13182a1ed27728add881434f888`.
- Prior approved implementation `76e043817afc11b0546d771ec1bcf5f4cec788df`.
- Release delta reviewed against runtime-verified `db52bf4ceab882d8f33d4158d7b6e94b49e6d4e0`.
- Round 3 of the original cap 3. The conditional cap 5 and its existing condition remain unchanged. No reset, extension, ledger mutation, additional reviewer or subagent.
- Repository source and index remain clean. The unrelated untracked `.Jules/sentinel.md` is untouched.

Read worker.md first, then cosmic-mode, its harness adapter, AGENTS/router, current Search implementation and release record, relevant approved r13 sections, the final brief, input ledger, exception-owner report and changed release sources. Read the existing round-two resolution report to preserve unchanged findings. The completed comment pass was retained; the kickoff forbids another comment worker or source edits.

## New finding

### S12 [blocker] Configured log forwarding makes the new API token-key input invalid

**Required condition.** Release with existing API log forwarding preserved and a valid JSON `SEARCH_TOKEN_KEYS` map. This configuration is supported by the workflow and required by the release preservation scope. The historical [log activation receipt](../../../docs/monitoring/digitalocean-logs/activation-2026-11-25.md) records the configured API destination. No fresh production read was performed by this reviewer.

**Changed source.** [The new raw JSON secret input](../../../.github/workflows/deploy-backend.yml#L204) supplies the placeholder in [the API template](../../../.do/api-app.yml#L54).

**Actual trigger.** The preceding [log-forwarding step](../../../.github/workflows/deploy-backend.yml#L189) calls the existing helper. When configured, [that helper serializes the entire spec as JSON](../../../scripts/log-forwarding/app-spec.ts#L56). The YAML single quotes therefore disappear. The placeholder becomes a JSON string value, `"value": "${SEARCH_TOKEN_KEYS}"`.

The actual `digitalocean/app_action/deploy@v2` implementation expands environment references in the file bytes before parsing YAML. It does not escape the replacement for its surrounding string. Inspected public action revision `cc55bc9b848d25f9c1c9f831cf843fbab3fbfb15`, [createSpec](https://github.com/digitalocean/app_action/blob/cc55bc9b848d25f9c1c9f831cf843fbab3fbfb15/deploy/main.go) and [ExpandEnvRetainingBindables](https://github.com/digitalocean/app_action/blob/cc55bc9b848d25f9c1c9f831cf843fbab3fbfb15/utils/env.go). A valid secret such as `{"test":"base64-key"}` produces `"value": "{"test":"base64-key"}"`, which is invalid JSON/YAML.

**Observed consequence.** The API deploy action fails parsing its spec before updating the API. The backend workflow has already applied additive migrations and pushed images, then stops before worker deployment. A same-SHA live readiness receipt cannot be collected, so the approved release cannot complete. The direct quoted-YAML substitution check misses this configured-log-forwarding path.

**Evidence.** A reviewer-run in-memory reproduction used the real `withLogForwarding`, the current API template, a valid synthetic base64 32-byte key map, and the action's raw expansion behavior. Direct YAML substitution preserved the exact string. The log-forwarding JSON path failed with `YAML Parse error: Unexpected token`. A second parser, `js-yaml`, independently rejected the same expansion with `missed comma between flow collection entries`. No secret, file mutation or deployment was used.

Minimal reproduction from the repository root:

```sh
/tmp/search-implementation-2026-12-04/bun-1.3.11/bun --no-env-file - <<'JS'
import { readFileSync } from 'node:fs';
import { withLogForwarding } from './scripts/log-forwarding/app-spec';
import { strict as assert } from 'node:assert';
const template = readFileSync('.do/api-app.yml', 'utf8');
const keys = JSON.stringify({ test: Buffer.alloc(32, 1).toString('base64') });
const result = withLogForwarding(Bun.YAML.parse(template), 'api', {
  GRAFANA_LOG_BRIDGE_URL: 'https://cosmic-log-bridge-review.ondigitalocean.app',
  LOG_FORWARDING_KEY: 'a'.repeat(40)
});
assert.equal(result.configured, true);
const expanded = JSON.stringify(result.spec).replace(
  /\$\{SEARCH_TOKEN_KEYS\}/g, () => keys
);
assert.throws(() => Bun.YAML.parse(expanded));
console.log('Reproduced invalid API deployment spec');
JS
```

**Smallest fix.** Resolve the new token-key value as a structured string before serializing the deployment spec, or otherwise encode it for the exact file format handed to the action. Preserve the configured log destination and the exact runtime JSON value. Do not disable logging or replace the secret with a pre-escaped runtime value. Add a focused regression that executes template parsing, configured log forwarding, final action expansion/parsing, and exact token-key recovery. Verify both configured and unconfigured logging paths.

## Checks that passed

The exception registration is fixed to `search-release-2026-12-05`, the repository, PR280 and its actual merged main SHA. Both collection and publication recheck GitHub merge provenance. Publication checks the registration window, including rejection at `2026-12-12T00:00:00Z`; this is a publication authorization window, not a runtime shutdown claim. Arbitrary exception IDs, foreign repositories, wrong SHAs/PRs, altered registrations and claims of qualification are rejected.

The typed authorization separates genuine qualification from the documented exception. The ordinary intake and all its qualification gates remain enforced. Recovery 14/20 still fails ordinary qualification. The registration explicitly records unqualified recovery, heldout, human grounding, real attributed prose, spoken accessibility and physical-device gaps. None was relabelled as passed.

The exception policy has the stated frozen corpus hash, model IDs, 1536 dimensions, normalization and exploratory threshold `0.415063554376844` for both arms. The ordinary policy remains inactive. Explicit policy selection and separate Find/Ask flags are required. The runtime model checks remain unchanged.

The changed collector retains active same-SHA API/worker deployment checks, live API process identity, current triggers, projection backfill, zero invalid generations and zero old finalizers. It retains authenticated cross-replica cursor/evidence requests and adds replica uniqueness, index-version and resolved bookmark/token/source-version comparisons. Missing embeddings remain measured limited coverage. The historical orphan-run repair has not been counted as completed and cannot waive the zero-old-finalizer condition.

Publication retains attested receipt verification before registry publication, successful trusted same-SHA main producer checks, artifact expiry/freshness and a fresh authenticated API capability probe. Workflow permissions provide PR provenance reads and the necessary attestation read/write scopes without new broad write permissions. The API provider key and token-key map are declared `SECRET` at `RUN_TIME`; models match shared service wiring. The raw YAML flags and token JSON retain string types before the S12 transformation.

Application UI, contracts and source/writer services are unchanged since db52bf4. The four-platform PASS+NOTES receipt remains limited to its recorded synthetic/simulator/emulator interactions. It does not establish physical, spoken, semantic or production acceptance. S1 through S11 remain resolved for unchanged behavior.

## Reviewer-run verification

- Pinned Bun 1.3.11 release suites passed 38 tests and 102 assertions, with zero failures. The qualification tests still reject failed development recovery and fabricated qualification inputs.
- The same scoped suites also passed on installed Bun 1.3.13 before locating the retained pinned executable. The pinned run is the release-version evidence.
- Pinned Bun ran TypeScript checking for `scripts/tsconfig.json` and `packages/shared/tsconfig.json --noEmit`; both passed. These checks emitted no build files.
- `actionlint -shellcheck=` passed for readiness, web deployment and backend deployment workflow structure.
- `git diff --check db52bf4ceab882d8f33d4158d7b6e94b49e6d4e0 HEAD` passed.
- S12 was reproduced with the actual current template/helper and two parsers. The existing 38-test suite does not cover this deployment transformation.

Baseline-only API unused-`url` lint and old deploy-web image-variable shellcheck warnings remain unchanged and are not findings in this round.

Prove It Works changed the evidence choice to executed pinned tests and the actual configured-log-forwarding transformation rather than the direct-template check alone. Unslop and technical-writing kept this report tied to concrete triggers and proof limits.

No source/doc edit, commit, push, PR operation, database/provider/production operation, device/browser operation, user question or subagent occurred. Public deployment-action source was read to verify its expansion order. Unit tests created and removed their own temporary fixtures. This report is the only reviewer-written deliverable; the input ledger is unchanged.
