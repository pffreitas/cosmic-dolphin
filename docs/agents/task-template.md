# Task summary template

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

Copy this structure into a new task record; replace placeholders before registering it as active.

- Observation: YYYY-MM-DD at candidate SHA; not a live-service assertion.
- Approval: requested / approved; source and exact scope.
- Execution: in-progress / blocked / complete / historical.
- Outcome: what changed and what remains.
- Owner / next action / blocker: one explicit entry each.
- Candidate: branch, original base, reviewed SHA, current head and relevant PR.
- Requirements: feature spec sections and current amendments.
- Implementation / review / merge / deployment / remaining proof: separate states.
- Review budget: used/cap, verdict, unresolved findings, or not required.
- Evidence: durable test/run links and source identity; label unavailable local receipts.
- History: append-only record of attempts, approval amendments and detailed acceptance accounting.

Use [the execution protocol](execution.md); do not copy it into the task.
When complete, reconcile checklist and summary states or move the original checklist into a clearly
historical snapshot. Update `docs/context-map.json` when adding a routed task.
