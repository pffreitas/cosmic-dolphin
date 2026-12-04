# Regression triggers

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

Read the relevant row when touching that boundary. These are targeted proof categories, not a
requirement to add every test or rerun every release gate for every change.

| Changed boundary | Required behavioral proof |
| --- | --- |
| Account-sensitive UI | Switch A→B while a form, sheet, request or confirmation is active. Reset private component fields synchronously by owner; provider/cache fences alone are insufficient. Fence stale completions and route prefill. |
| Durable capture | Retain the latest intent through create and confirmation PATCH acknowledgement. Hold acknowledgements; exercise replay, Remove, concurrent arrivals and account changes through real provider/navigation/transport boundaries. |
| Reading writes / Undo | Preserve already-enqueued owner-bound writes and feedback across navigation; ordinary reading actions roll back on offline failure. Do not infer a durable offline queue. |
| Public reading / cards | Open via public-slug contract. Never fall back to an owner's private cache or endpoint. |
| Content response limits | Measure the complete serialized HTTP response including envelope, UTF-8 and escaping. Test long words and Unicode against the 500,000-byte ceiling. |
| Auth/bootstrap timing | Reproduce failure; await actual root/auth bootstrap and React updates. Preserve original behavioral assertions and failed attempts; do not repair by extending timeouts blindly. |
| Native startup / SDK | Test Release cold launch on the affected iOS major, cold/warm links, reconnect, background/foreground. A manifest without a mounted root is insufficient. |

[The retrospective](../retrospectives/2026-11-12-save-and-todays-5.md) explains these failures.
Keep test results bound to their source revision and label fixture, simulator, signed capability,
physical/session and accessibility evidence accurately. Rerun relevant checks after changes;
broaden for a required gate, a new failure or an unresolved concern.
