# Search publication readiness

> Context: **active** — Search readiness evidence and publication protocol.

Use this protocol when the Search policy, models or thresholds change. It does
not gate web deploys. Until 2026-12-25 the web deploy job required a readiness
receipt for its exact commit. No commit after PR280 could get one, because the
exception below names one commit and has expired, and the qualified path rejects
the policy that production runs. The web job now runs
[wait-for-backend.mjs](../wait-for-backend.mjs) instead: it publishes when the
live API is healthy and includes the last commit that redeploys the backend.

API deployment resolves the Search token map as a structured secret string
before log forwarding serializes the app spec. [The resolver](api-spec.ts)
preserves the exact runtime JSON through the deploy action's environment
expansion; [regressions](api-spec.test.ts) cover configured and absent logging.

`search-readiness.yml` is a read-only collection stage on `main`. Its normal
`qualified` authorization requires an attested `search-qualification-<SHA>`
artifact from the trusted `search-qualification.yml` receipt intake workflow.
The intake validates trusted
human Ed25519 signatures, immutable receipt file hashes and candidate SHA;
recomputes development selection and heldout metrics from the independently
frozen corpus/answer key; and rejects synthetic, simulator/emulator or incomplete
physical/spoken-accessibility proof. The normal path stays closed until the
release owner supplies genuine qualifications and trusted human public keys.
The separately registered exception below preserves unqualified evidence labels.

The collector verifies active DigitalOcean API/worker image SHA/deployment IDs,
live API process SHA/capabilities, current schema triggers, completed stored
projection backfill, valid complete generations and drained old finalizers.
It tests encrypted cursor and evidence resolution for every ordered pair of
configured API replicas, rather than inferring shared keys from secret labels.
Missing embeddings are measured and retained as honest limited coverage; no
global paid re-embedding is performed. The selected static policy must be
active and exactly match the receipt's models, dimension, normalization,
thresholds and corpus hash.

The workflow attests the exact receipt bytes. No workflow consumes the receipt
now. `readiness.ts` verifies its GitHub artifact/run provenance, including
repository, SHA, successful trusted workflow, main branch, freshness and
qualification artifact. It also re-probes the allowlisted API and authenticated
V2 capabilities. Readiness artifacts expire after one day; receipts after six
hours. No mocked receipt is an activation proof. Exception publication also
rechecks PR280's actual merged SHA with GitHub provenance.

Future collection needs explicit repository variables for app IDs, replica
HTTPS origins, policy/flags/key ID and secrets for token keys, the owned probe
user's access token, database and DigitalOcean access. That probe user must own
two deliberate saves containing `Search readiness probe`; the collector only
reads them. Production migrations, flag/policy activation, old-worker drain,
human qualification, web publication and native distribution remain separate
authorized release stages.

## Registered release exception

Paulo/pffreitas authorized "Release with documented exceptions" on 2026-12-05.
`authorization.ts` registers only `search-release-2026-12-05` for
`pffreitas/cosmic-dolphin` PR280 and reviewed implementation
`db52bf4ceab882d8f33d4158d7b6e94b49e6d4e0`. Its seven-day validity window ends
at `2026-12-12T00:00:00Z`. The receipt records `kind:"documented-exception"`,
the exact registration and the actual merged SHA. It contains no qualification
artifact, passing gate booleans or human signatures.

The registration records development recovery 14/20 against the required 18/20
and `status:"unqualified"`. Frozen heldout, human grounding, real attributed
prose, spoken accessibility and physical iOS/Android proxy evidence are waived
for this release. Existing fixture, simulator/emulator and synthetic observations
retain their limited scope. The exception does not change owner admission,
current-source evidence validation or backend readiness requirements.

The separate policy ID is also `search-release-2026-12-05`. It uses frozen corpus
SHA256 `9122cedea52109e3754c9640b22939374f3600425312b294004c2bc78a83db37`,
`openai/text-embedding-3-small`, dimension 1536, `nfc-lowercase-v1`, and
`openai/gpt-4o-mini`. Related and Ask both use development operating point
`0.415063554376844`. These thresholds are exploratory, not accepted calibration.
`search-policy-v1` remains inactive. Explicit policy selection and both feature
flags are required to enable Find and Ask. No re-embedding or paid evaluation
loop runs from this authorization.

Dispatch `search-readiness.yml` on PR280's merged `main` SHA with
`exception_id=search-release-2026-12-05` and no `qualification_run`. For the
normal path, select `exception_id=none` and supply the qualification run. Both
inputs together, an unknown exception, expiry, foreign repository, wrong PR or
any other main SHA fail closed. The collector verifies GitHub's actual PR280
merge before reading deployment evidence. Publication verifies it again after
the trusted same-SHA main workflow and artifact attestation checks.

The exception preserves schema/triggers, projection backfill, zero invalid
generations, old-finalizer drain, exact active backend image/process SHA, static
model/policy matching, authenticated cursor/evidence round trips for every
configured replica pair and a fresh API/capability publication probe. Missing
embeddings remain measured limited coverage. Probe contents and credentials are
not written to receipts or public logs. Production inputs, migration, deployment
and native distribution remain the release owner's separate operational stages.

## Qualification intake protocol

Supply a same-SHA successful main-run artifact containing `manifest.json` and
the bound receipt files. Dispatch `search-qualification.yml` with its numeric
artifact ID. The envelope has `payload` and `signatures`; each signature is
`{reviewerKeyId,signatureBase64}` over the UTF-8 bytes of `JSON.stringify(payload)`.
Only Ed25519 keys in repository variable `SEARCH_PROOF_REVIEWER_PUBLIC_KEYS`
(`{keyId:publicPem}`) are trusted. This does not use a bot's signing key to
manufacture human judgments.

The payload is `{version:1,sha,createdAt,files,evidence}`. `files` maps every
relative receipt filename to its SHA256. It must bind `corpus.json`,
`similarity-observations.json`, `answer-observations.json`,
`grounding-judgments.json` and `frozen-policy-selection.json` from evaluation.
Each judgment's `reviewer` is its actual trusted human key ID. `evidence` maps
every gate listed in `qualificationGates` to `{file,reviewerKeyId}`.
Each gate file has `{sha,gate,pass:true,synthetic:false,receipts:[boundFiles...]}`
plus its measured fields checked by `qualify.ts`. Physical proxy proof requires
`deviceKind:"physical"`, platform and incremental/abort/EOF/actual-proxy checks.
Spoken AT requires an actual human observer and all listed platform checks.
Linux capacity requires the actual corpus/concurrency/network/timing values,
including the larger observed corpus check. Raw fixture, emulator, synthetic
model and signing-only receipts remain distinct and cannot satisfy those gates.

The qualified output is attested by GitHub only after these checks pass. Human
signatures establish who reviewed the observations; the human still must inspect
the original receipts. The workflow cannot infer physical reality or semantic
support from a schema. No qualification or readiness receipt has been produced
for this candidate because required evidence is missing.
