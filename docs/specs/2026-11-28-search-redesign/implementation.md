# Search redesign implementation

> Context: **active** — Current Search implementation state and approval scope.

| Current state | Recorded result |
| --- | --- |
| Observation | 2026-12-04; source/worktree setup, no product implementation or live acceptance yet |
| Candidate | ef06f4dcbb5eb13182a1ed27728add881434f888; base of feat/search-redesign, not a completed feature candidate |
| Approval | Paulo: "approved.. go ahead with $cosmic-mode and implement this" on 2026-12-04; r13 scope, Studio and header-only Search entry; implementation and feature PR authorized |
| Execution | in-progress |
| Implementation | pending; contract-first retrieval, indexing, evidence, streaming and web/native experiences |
| Merge | not-applicable; no merge grant in this task |
| Deployment | not-applicable; no production migration, deployment or TestFlight grant |
| Acceptance | pending; real API/DB, client ownership/navigation, quality/capacity, web/native render and transport proofs; Lead verifies before claiming each result |
| Outcome | Approved artifacts copied to current-main worktree; original checkout and unrelated work preserved |
| Owner | Codex Lead — integration, verification, review and PR delivery; implementation owner not launched yet |
| Next action | Lead establishes the current-code shape and delegates the complete feature to its code owner |
| Blocker / uncertainty | none identified yet; current-main differences must be grounded before edits |
| Review | implementation Sol loop 0/3; conditional extension to 5 only under the skill's evidenced security/auth/data/state rule; one ledger covers subsequent feature and PR fixes |
| Evidence | r13 spec SHA 7d63b8f9309d9d6db9ddd6efe43b45bfa3a92b21cbcce00fb289cfc2e7022371; prototype SHA d6d4a13496da422cff5c2854ce890c2a8d0cda2aed2ebaeedbd665a9d8312bbb; 13 consolidation smoke checks passed, HTML simulation only |
| Requirements | [Approved r13](../2026-11-28-search-redesign.md), [Studio prototype](prototype.html), [frozen audit](../../audits/search/2026-11-28/inventory.md) |
| History | [Approval and checkpoint history](implementation-history.md) |

## Throughput checkpoint

- **Blocking first steps.** Confirm the newer source/schema and own the disposable test environment. TypeSpec/client generation and a passing authenticated walking path precede UI fan-out.
- **Independent workstreams.** Web and native app paths can proceed independently after the generated boundary is stable. One owner holds coupled ranking, writer/source revisions, evidence and stream behavior.
- **Shared mutable state.** Serialize generated-client/schema writes and truncating database suites. Workers own separate outputs; the Lead owns this summary. Use only task-owned infrastructure and device claims.
- **Smallest safe decomposition.** One code owner integrates the feature, with bounded disjoint client lanes after the blocking checkpoint. Cover all FRs, failure rows and states rather than one handoff per audit ID.

## Coverage and delivery

Coverage accounting will map every FR, NFR, acceptance criterion, failure row and applicable S-1–S-9 state to an actual test or commit. A missing row remains unfinished. API changes start in TypeSpec; generated client source is never hand-edited. Keep existing capture, reader writes and public-slug boundaries correct.

The endpoint is one complete, tested and Sol-reviewed feature PR. Main merge and deployment remain outside the current grant. Follow [execution](../../agents/execution.md), [verification](../../agents/verification.md) and current task requirements. Approval does not assert runtime quality or native transport proof.
