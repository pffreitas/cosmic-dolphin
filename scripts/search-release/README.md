# Search publication readiness

> Context: **active** — Search readiness evidence and publication protocol.

The web deploy job fails before registry publication when a genuine same-SHA
backend readiness artifact is absent, stale, mismatched or unverified. Web
checks/build do not depend on readiness. Existing production is preserved on a
pre-cutover failure. This branch does not deploy or activate Search.

`search-readiness.yml` is a later, read-only collection stage on `main`. It
requires an attested `search-qualification-<SHA>` artifact from the trusted
`search-qualification.yml` receipt intake workflow. The intake validates trusted
human Ed25519 signatures, immutable receipt file hashes and candidate SHA;
recomputes development selection and heldout metrics from the independently
frozen corpus/answer key; and rejects synthetic, simulator/emulator or incomplete
physical/spoken-accessibility proof. Until the release owner supplies genuine
qualifications and trusted human public keys, collection/publication stay closed.

The collector verifies active DigitalOcean API/worker image SHA/deployment IDs,
live API process SHA/capabilities, current schema triggers, completed stored
projection backfill, valid complete generations and drained old finalizers.
It tests encrypted cursor and evidence resolution for every ordered pair of
configured API replicas, rather than inferring shared keys from secret labels.
Missing embeddings are measured and retained as honest limited coverage; no
global paid re-embedding is performed. The static calibrated policy must be
active and exactly match the receipt's models, dimension, normalization,
thresholds and corpus hash.

The workflow attests the exact receipt bytes. Publication verifies that
attestation and GitHub artifact/run provenance, including repository, SHA,
successful trusted workflow, main branch, freshness and qualification artifact.
It re-probes the allowlisted API and authenticated V2 capabilities immediately
before publication. Readiness artifacts expire after one day; receipts after
six hours. No mocked receipt is an activation proof.

Future collection needs explicit repository variables for app IDs, replica
HTTPS origins, policy/flags/key ID and secrets for token keys, the owned probe
user's access token, database and DigitalOcean access. That probe user must own
two deliberate saves containing `Search readiness probe`; the collector only
reads them. Production migrations, flag/policy activation, old-worker drain,
human qualification, web publication and native distribution remain separate
authorized release stages.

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
