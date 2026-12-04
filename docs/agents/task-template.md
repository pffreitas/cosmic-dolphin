# Task summary template

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

Copy this table, replace placeholders, then register the task with `task: true` in the context map.
The template itself is not an executable task. Keep the summary under 6 KB and link to detailed
acceptance/evidence instead of copying workflow instructions.

| Current state | Recorded result |
| --- | --- |
| Observation | YYYY-MM-DD; observation scope and limits |
| Candidate | SOURCE_SHA; branch, baseline/reviewed source identity, and what it identifies |
| Approval | Recorded user instruction and exact scope; approval is separate from execution |
| Execution | in-progress |
| Implementation | pending; requirements or code still to implement |
| Merge | pending; PR/head/base, or not-applicable with reason |
| Deployment | unknown; no live check, or not-applicable with reason |
| Acceptance | pending; exact remaining gates, proof needed and recorded owner |
| Outcome | Concrete current result and remaining work |
| Owner | NAMED_PERSON_OR_TASK_ROLE — specific responsibility |
| Next action | One explicit next action and its owner |
| Blocker / uncertainty | Concrete blocker or none with proof limits |
| Review | Used/cap, candidate/verdict/findings, or not required with reason |
| Evidence | Durable run links, source identity and outcomes; local receipt availability limits |
| Requirements | Relevant approved spec sections and later scoped amendments |
| History | Link to append-only attempts, grants, findings and detailed acceptance accounting |

`Candidate` needs a 12–40 character hexadecimal source SHA when implementation is complete. Before
source selection use `unassigned — reason`. `Owner` needs a named person or specific task role
followed by ` — responsibility`; if unknown use `unassigned — reason`. Do not assign operational
authority just to satisfy the checker. Observation dates must be real YYYY-MM-DD dates.

Each stage row starts `complete`, `pending`, `unknown` or `not-applicable`, followed by `;` and
its evidence/reason. `Execution` is `in-progress`, `blocked`, `complete` or `historical`; completion
requires completed or explicitly inapplicable implementation. It does not assert that every stage
passed. If the requested task includes deployment, keep execution in progress until that delivery
is complete. The checker validates structure and limited contradictions, not the truth of receipts.

Use [the execution protocol](execution.md) by reference. Keep pending operational acceptance gates
and cross-package dependencies visible even after implementation/merge. Reconcile checklist states
or move the original checklist into a clearly historical snapshot. Do not load history to identify
the next gate. Update `docs/context-map.json` and [the router](../README.md) when a new requirement
amends an existing feature.
