# Search evaluation input

> Context: **active** — Search evaluation fixture provenance and execution protocol.

`corpus-and-key-v1.json` is the frozen AI-authored synthetic corpus/key supplied
independently before retrieval results. Its SHA256 is
`9122cedea52109e3754c9640b22939374f3600425312b294004c2bc78a83db37`.
It contains 20 original documents, two exclusion controls and 120 queries:
60 development/60 heldout, 20 per category per split. Preserve its exact bytes.
It is not production relevance evidence or human grounding judgment.

Build the generated client and shared package before running the tool. Use an
owned, migration-loaded disposable database, and coordinate its exclusive
ownership: the tool truncates it. Set `DATABASE_URL`, `NODE_ENV=test` and the
test guard variables explicitly. The provider key/model configuration is
separate from the SQL target. Provider calls use no automatic paid retry.

```sh
bun run apispec:build
bun run --cwd packages/shared build
bun --cwd scripts evaluate-search.ts --split development --output /tmp/search-evaluation
```

This collects similarities only, persists them and lists development-only
threshold candidates. Heldout observations never generate candidates. Select
at most two listed thresholds per invocation for bounded, resumable observation
collection. Existing query/threshold answers are retained rather than retried.

```sh
bun --cwd scripts evaluate-search.ts --split development --candidates '-1' --output /tmp/search-evaluation
```

The generated `human-review-bundle.json` contains
immutable claims/hashes, numbered sources and original passages. Human ratings
must follow `grounding-judgments.schema.json`. Missing or synthetic ratings are
unjudged. A recorded error needs an explicit separate observation run; no paid
loop is implicit.

```sh
bun --cwd scripts evaluate-search.ts --judge-only --output /tmp/search-evaluation --judgments /path/to/human-ratings.json
bun --cwd scripts evaluate-search.ts --split heldout --output /tmp/search-evaluation
```

Human-only selection requires complete development observations at every lower
candidate that could pass, then chooses the lowest passing threshold. Heldout
runs require that frozen selection and identical corpus/model IDs. A one-
threshold smoke is exploratory. No tool run activates the runtime policy.

## Capacity protocol

`search-capacity.ts` seeds only the marked task-owned database on port 5460.
The baseline is ten owners × 10,000 saves × 25 chunks, with dense 1,536-value
vectors. These are deterministic capacity fixtures, not relevance embeddings.
Use `--resume --seed-owner N` for bounded per-owner seeding; actual row/chunk
counts, rather than a progress line, determine completeness. Preserve failed
and interrupted run receipts. A larger fixture extension uses `--saves 11000`
for one owner; that does not establish the largest production owner size.

`search-capacity-runtime.ts --serve` runs the actual Fastify routes, limiter and
shared retrieval on Linux. Run it in the built API image at the production
resource envelope, mounting current scripts/source only for working-tree
proof. Set the explicit owned database URL and `SEARCH_CAPACITY_OWNED=1`.
The client mode uses the generated API client through a real HTTP proxy with
50 ms RTT and 5 Mbps serialization. Five bounded repeated runs cover ten
concurrent owners and broad/narrow scope. `--page-proof` compares every loaded
scoped identity with independent database IDs, including duplicates/omissions.
`--explain` writes actual scoped SQL plans separately from benchmark timings;
`--profile`/`--profile-sample` are diagnostic, never reported as timed trials.

```sh
bun --cwd scripts search-capacity-runtime.ts --rounds 5 --page-proof --output /tmp/search-capacity-runtime
bun --cwd scripts search-capacity-runtime.ts --explain --output /tmp/search-capacity-plans
```

The default model/embedding transport is controlled and does not qualify model
latency or answer quality. Server `--real-model` plus client `--ask-only` makes
one bounded ten-owner call batch to the declared `openai/gpt-4o-mini` model,
with no automatic paid retry. Its synthetic source corpus, fixture embeddings,
run count and errors must remain disclosed. It is separate from calibrated
quality, physical/proxy streaming and human grounding receipts.

Observations retain statuses, failures/timeouts, successful returned IDs,
owner admission, duplicate counts, coverage arms, bytes and elapsed times.
Metrics report all/successful samples and each run's spread. Fast failures
cannot stand in for completed work. No capacity tool activates policy or
publishes a release.
