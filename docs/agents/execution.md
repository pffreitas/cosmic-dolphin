# Task execution and handoff protocol

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

This is the reusable current protocol. Task records contain only their specific scope,
authorization, acceptance criteria, candidate, evidence and review budget. Historical protocols
and user grants remain evidence; they do not start a new workflow or authorize new work.

1. Record branch, base SHA and starting dirty state; preserve other work and hooks. Read the
   current task summary and relevant requirements via [the router](../README.md). Confirm against code.
2. Follow the latest user scope and standing authorization. Do not ask again for already authorized
   implementation/merge/release. A historical grant applies only to its recorded task and candidate.
   Delegate only when requested by the user or explicitly required by the current approved task.
   Do not impose an old task's coordinator/subagent/model requirements on unrelated work.
3. Implement a coherent task; reproduce meaningful bugs first and verify changed boundaries.
   Use [verification coverage](verification.md), current task gates and [regression triggers](regressions.md).
   Preserve failures and honest proof limits. Expand checks only when scope/failures justify it.
4. Keep approval status separate from execution. Use `in-progress`, `blocked`, `complete` or
   `historical` execution state, a dated observation, one owner and one next action. If a ledger
   cannot be reconciled from durable evidence, mark uncertainty instead of guessing a pass.
   Use the [task-table format](task-template.md): valid observation date, explicit source candidate,
   named person/task role with responsibility, and separate Implementation/Merge/Deployment/Acceptance
   rows. Record unassigned owners/candidates with a reason rather than inventing attribution.
   A completed implementation is not a deployment/acceptance pass; a task explicitly scoped to
   delivery stays in progress until its requested delivery is complete.
5. If bounded review is required, keep one ledger across feature and release fixes. Record candidate,
   base, rounds/cap, findings and verdict. Never reset the budget. Review/model requirements belong
   to the current task; check tool availability before depending on them.
6. For PR/release work inspect current remote state, reuse existing PRs and follow the applicable
   delivery skills. In T3 link after create/takeover/push, watch only when waiting, and stop watches
   before handback. Verify exact live head/base/checks/reviews before authorized merge. Do not push
   target-only bookkeeping or infer merge/release permission from a spec's approval alone.
7. Follow [the release runbook](../runbooks/backend-and-testflight-release.md) for authorized releases.
   Distinguish merge, backend deployment, production build, submission, Apple processing and audience
   assignment. Retain pending physical/session/accessibility proof and task-specific beta exceptions.
8. Update the compact task summary in the implementation branch. Put chronological receipts and
   failed attempts in a linked history; private raw receipts stay outside git with restrictive
   permissions. A `/tmp` path is a historical location, not recoverable proof in a fresh checkout.
   Preserve sanitized run URLs, source hashes and outcomes in a durable evidence index.

Start a new task with [the summary template](task-template.md). Archived protocol version 0 is
[here](history/execution-protocol-v0.md); consult it only for an old task's provenance.
