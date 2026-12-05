# Search redesign implementation

> Context: **active** — Current Search implementation state and approval scope.

| Current state | Recorded result |
| --- | --- |
| Observation | 2026-12-05; integrated source committed at 771322fc; comment cleanup e8f32f1b passes; available native/web diagnostic verification and controlled capacity complete; independent review next |
| Candidate | source e8f32f1b after frozen771322fcb325e59d40df473ee76ee01e69027651; base ef06f4dcbb5eb13182a1ed27728add881434f888; documentation commit and final image stamp follow |
| Approval | Paulo: "approved.. go ahead with $cosmic-mode and implement this" on 2026-12-04; r13 scope, Studio and header-only Search entry; implementation and feature PR authorized |
| Execution | in-progress |
| Implementation | pending; complete integrated code and targeted tests committed; final independent review has not run |
| Merge | not-applicable; no merge grant in this task |
| Deployment | not-applicable; no production migration, deployment or TestFlight grant |
| Acceptance | pending; controlled Find capacity meets bounded complete/degraded timing; broad semantic is limited, real-provider attributed prose and human/physical/spoken qualification absent |
| Outcome | Approved artifacts copied to current-main worktree; original checkout and unrelated work preserved |
| Owner | Codex Lead — integration, verification, review and PR delivery; Sol 6.1 / Codex / high implementation owner, user-authorized substitution; Lead owns coverage, integration, review and PR |
| Next action | Commit inspected coverage and receipts; rebuild final-SHA image stamps; independent whole-feature Sol review (0/3), then one feature PR |
| Blocker / uncertainty | Synthetic development recovery 14/20 fails. Genuine provider capacity Ask produces unavailable/abstention, not qualifying prose. Physical phones/spoken AT and heldout human judgments unavailable. Policy remains inactive; no publication receipt or release. |
| Review | implementation Sol loop 0/3; conditional extension to 5 only under the skill's evidenced security/auth/data/state rule; one ledger covers subsequent feature and PR fixes |
| Evidence | Approved hashes retained. Full shared 621/API 448/worker 49, native 455+2skip/web 563+1skip, generated/8-task types/builds and local transport receipts; available native/web controls and capacity raw JSON linked in verification.md; final review/images pending. |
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
