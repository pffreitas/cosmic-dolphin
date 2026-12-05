# Search redesign implementation

> Context: **active** — Current Search implementation state and approval scope.

| Current state | Recorded result |
| --- | --- |
| Observation | 2026-12-05; all11 review findings corrected and tested. Lead additionally fixed stale frozen-selection reuse and verified real Next fresh entry plus both native valid streams/blank deletion. |
| Candidate | code a58e0f90c06b537d2a4fb6dc20c45b1ee35470f3 after correction freeze1f7cb19cf446463edf46f473cc66073323f73c9d; base ef06f4dcbb5eb13182a1ed27728add881434f888; documentation/final-image candidate follows |
| Approval | Paulo: "approved.. go ahead with $cosmic-mode and implement this" on 2026-12-04; r13 scope, Studio and header-only Search entry; implementation and feature PR authorized |
| Execution | in-progress |
| Implementation | pending; code corrections and local regressions pass, independent recheck and PR delivery outstanding |
| Merge | not-applicable; no merge grant in this task |
| Deployment | not-applicable; no production migration, deployment or TestFlight grant |
| Acceptance | pending; controlled Find capacity meets bounded complete/degraded timing; broad semantic is limited, real-provider attributed prose and human/physical/spoken qualification absent |
| Outcome | Three Lead fixes and eight correction-owner fixes committed. Full shared627/API449/worker49/web586/native478 suites, generated/types/build and bounded runtime checks pass; approval not inferred. |
| Owner | Codex Lead — integration, verification, review and PR delivery; Sol 6.1 / Codex / high implementation owner, user-authorized substitution; Lead owns coverage, integration, review and PR |
| Next action | Freeze docs and perform exact-image checks; fresh independent Sol round2 checks changed code/openS1–S11 against same base, then resolve findings before feature PR |
| Blocker / uncertainty | Synthetic development recovery 14/20 fails. Genuine provider capacity Ask produces unavailable/abstention, not qualifying prose. Physical phones/spoken AT and heldout human judgments unavailable. Policy remains inactive; no publication receipt or release. |
| Review | 1/3 spent; round1 CHANGES REQUESTED. S1–S11 fixed pending independent round2. Conditional cap5 only evidenced security/auth/data/state rule; ledger retained. |
| Evidence | [Review r1](review-r1.md), [corrections](corrections-r1.md), [post-correction receipts](evidence/review-r1-corrections/verification.json). Old bbccddd2 image proof is historical; new image stage and independent approval pending. |
| Requirements | [Approved r13](../2026-11-28-search-redesign.md), [Studio prototype](prototype.html), [frozen audit](../../audits/search/2026-11-28/inventory.md) |
| Verification | [Dated partial receipts](verification.md); native runtime gaps and physical unavailability retained |
| History | [Approval and checkpoint history](implementation-history.md) |

## Throughput checkpoint

- **Blocking first steps.** Confirm the newer source/schema and own the disposable test environment. TypeSpec/client generation and a passing authenticated walking path precede UI fan-out.
- **Independent workstreams.** Web and native app paths can proceed independently after the generated boundary is stable. One owner holds coupled ranking, writer/source revisions, evidence and stream behavior.
- **Shared mutable state.** Serialize generated-client/schema writes and truncating database suites. Workers own separate outputs; the Lead owns this summary. Use only task-owned infrastructure and device claims.
- **Smallest safe decomposition.** One code owner integrates the feature, with bounded disjoint client lanes after the blocking checkpoint. Cover all FRs, failure rows and states rather than one handoff per audit ID.

## Coverage and delivery

[Coverage accounting](coverage.md) maps every FR, NFR, acceptance criterion, failure row and applicable S-1–S-9 state to an actual test or receipt. A missing row remains unfinished. API changes start in TypeSpec; generated client source is never hand-edited. Keep existing capture, reader writes and public-slug boundaries correct.

The endpoint is one complete, tested and Sol-reviewed feature PR. Main merge and deployment remain outside the current grant. Follow [execution](../../agents/execution.md), [verification](../../agents/verification.md) and current task requirements. Approval does not assert runtime quality or native transport proof.
