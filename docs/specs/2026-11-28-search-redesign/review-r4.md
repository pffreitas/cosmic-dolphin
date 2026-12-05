# Search release review, round 4

> Context: **historical** — Focused S12 approval at a3744130 and preserved release-proof limits.

Goal: release both Find and Ask under the approved documented exceptions while retaining production safety and truthful evidence.

Verdict: **APPROVE**.

**S12 is resolved. No new findings in the changed code.** Preserve the round-three approvals for unchanged release authorization, the ordinary qualified path, and S1 through S11.

## Reviewed identity and scope

- Branch `feat/search-redesign`.
- Exact reviewed head `a3744130ea3a7c93a8aac63e006ac86e75fd0118`.
- Reviewed tree `273edd3104a4367f220d68980c8a0083dbec17dc`.
- Original base `ef06f4dcbb5eb13182a1ed27728add881434f888`.
- Focused delta against round-three head `c5a80e2aa55483b5bda39b63b8a7d5dbd6a7a2f5`.
- Round 4 under the original conditional authentication/credential cap 5. Three prior rounds were recorded at intake. No reset, new allowance, or ledger mutation.

Read worker.md first, Cosmic mode and its harness adapter, the kickoff, round-four brief, round-three review, current ledger, repository guidance/router, current Search implementation/release records, relevant approved r13 controls and release requirements, and the scoped code/evidence. Review covers the new resolver and regression, workflow invocation/order and path triggers, plus their documentation and receipts. Unchanged implementation and approval decisions were preserved.

## S12 resolution

[The resolver](../../../scripts/search-release/api-spec.ts#L6) parses the API spec and validates the selected key ID and base64 32-byte key map. It requires exactly one `SEARCH_TOKEN_KEYS` entry with `type: SECRET` and `scope: RUN_TIME`. It assigns the original token-map string to that structured entry before JSON serialization. The output has no remaining token-map placeholder for raw action expansion. The runtime map is not pre-escaped.

[The workflow](../../../.github/workflows/deploy-backend.yml#L188) resolves keys before the existing log-forwarding helper and API deploy action. Configured forwarding retains its destination and key. Absent forwarding leaves the resolver's valid JSON spec intact. Both paths preserve the exact runtime JSON and string feature flags. The CLI validates before opening the output, uses `O_NOFOLLOW` and mode `0600`, and prints fixed success/failure messages without secret contents.

[The regression](../../../scripts/search-release/api-spec.test.ts#L18) exercises the real resolver and forwarding helper, raw placeholder expansion, JSON and Bun YAML parsing, exact runtime recovery, and invalid-map/boundary rejection. Its build-and-test invocation is a prerequisite of migration. The workflow includes both new files in backend push triggers. No new source comments or suppressions were added. The prior comment pass remains preserved; no additional comment worker was started.

## Reviewer-run evidence

All checks used the frozen checkout. Bun execution used the retained pinned Bun 1.3.11 executable and `--no-env-file`.

- The four release suites passed **41 tests, zero failures, and 119 assertions**. This includes the two logging paths and malformed input rejection. Existing qualification and authorization tests retain their rejection behavior.
- TypeScript checking of `scripts/tsconfig.json` with `--noEmit` passed.
- `actionlint -shellcheck=` passed for backend deployment, readiness, and web deployment workflow structure.
- `bun run docs:check` passed for 160 documents. The scoped `git diff --check` passed.
- An independent in-memory check reproduced the original configured-forwarding parser failure. Both corrected paths then passed JSON/Bun YAML parsing with exact recovery of a formatted two-key map, including its trailing newline. The actual runtime control loader accepted the recovered value with Find and Ask enabled. Separate in-memory token codecs successfully exchanged an evidence token. This is serialization/runtime interoperability evidence, not live replica readiness.
- The same check parsed the actual workflow and asserted the regression prerequisite, both path triggers, and resolver-before-forwarding-before-action ordering.

The release test command was:

```sh
/tmp/search-implementation-2026-12-04/bun-1.3.11/bun --no-env-file test scripts/search-release/authorization.test.ts scripts/search-release/qualification.test.ts scripts/search-release/readiness.test.ts scripts/search-release/api-spec.test.ts
```

## Preserved limits and completion

This approval closes S12 for the exact reviewed head. The documented exception remains explicitly unqualified. It does not turn recovery, heldout, human grounding, attributed prose, physical-device, or spoken-accessibility gaps into passing evidence. Round-three safety conclusions and the stricter ordinary qualified path remain unchanged. Production readiness, deployment, publication, and native distribution still require their own stage receipts.

Prove It Works changed the evidence choice to a reproduced original failure, actual helper transformations, runtime value loading, and executed pinned checks. Unslop and technical-writing kept the report tied to the defect and its proof limits.

No source/doc edit, commit, push, PR operation, database/provider/production call, device/browser operation, user question, or subagent occurred. Test suites created and removed their own temporary synthetic fixtures. The repository source/index remained clean, with only the pre-existing untracked `.Jules/sentinel.md`. This report is the only reviewer-written deliverable. Token/cost usage was not exposed and is not estimated.
