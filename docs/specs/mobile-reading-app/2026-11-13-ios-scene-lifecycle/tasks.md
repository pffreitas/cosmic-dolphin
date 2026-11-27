# iOS scene-lifecycle repair

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

| Current state | Recorded result |
| --- | --- |
| Observation | 2026-11-27; reconciled against local git baseline `671e2781e2f6`, not live services |
| Approval | Historical task-specific grants retained in history; no new implementation/release grant |
| Execution | complete |
| Outcome | Merged in PR #257 as `0d4ee5e`; scene-owned startup, root retention and link forwarding are present. |
| Owner | Future task coordinator / release operator within current user scope |
| Next action | No new upload. A native change/release needs current task scope and affected runtime proof. |
| Blocker / uncertainty | Signed replacement TestFlight availability and physical/normal-session behavior are not established by the archived local proof or merge. |
| Requirements | [Native architecture](../../../../apps/mobile/IMPLEMENTATION.md#scene-based-host-startup). |
| Review | Same timeline/release ledger, round 4/5 APPROVE per historical record; do not reset it or reuse its remaining capacity for unrelated work. |
| Evidence | [PR #257](https://github.com/pffreitas/cosmic-dolphin/pull/257). Recorded mobile 314/native 36 and iOS27 Release checks belong to the historical candidate, not this docs change. |
| History | [Detailed acceptance, grants, attempts and receipts](tasks-history.md) |

## Evidence limits

Implementation/merge status above is separate from deployment and acceptance proof. Exact live
head/checks/services were not queried for this docs-only task. A `/tmp` path in the archive is
an unavailable historical receipt location unless independently recovered; use durable run/PR
links and source identity. Never infer a passed test, production recovery or release grant from a merge.

[Execution protocol](../../../agents/execution.md) · [Documentation router](../../../README.md).
