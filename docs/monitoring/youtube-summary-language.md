# YouTube transcript and summary language fix

> Context: **reference** — Dated task/handoff record with original proof limits; current user scope and later source take precedence. No new grant or live result is implied.

| State | Value |
| --- | --- |
| Goal | Produce English summaries from any readable source language and prefer English YouTube captions. |
| Outcome | Implementation and cross-vendor review complete. Focused suites, shared build, real English caption retrieval, and English generation from Arabic fixtures passed. |
| Next gate | PR checks and user approval before production deployment. |
| Owner | This thread. |
| Blocker | None. |
| Starting state | Clean branch `fix/youtube-summary-language` from live `origin/main` at `f81be14fe15ec53a0329c503545602221265f46d`. Earlier Supadata rollout receipts remain on their original branch. |
| Authorization | User requested implementation through cosmic-mode. Production deployment and data repair are outside this change's authorization. |

## Contract

Source transcript text and its returned language remain unchanged in the existing `TranscriptResult` and extraction metadata. Generated title, brief, key points, overview, section headings and section bodies use one explicit English output-language instruction in both normal and brief-recovery turns. Apply the rule to all existing summary kinds, including linked posts. Preserve source attribution, uncertainty, proper names and quotes where appropriate. English captions are a retrieval preference, never a requirement that discards otherwise readable text. Existing managed job IDs resume without a new submission.

This rule covers generated summary records. Existing bookmark title precedence still preserves direct-page titles, linked-article titles and owner edits. Tag generation is unchanged and has no new output-language rule. A displayed bookmark title or a tag can therefore remain in its original language.

No separate translation call, speech generation, user-language setting, schema migration, production backfill, or multilingual cache variants. Existing complete source content remains reusable, so regenerating a summary from cached Arabic can produce English. Summaries are already stored on owner-bound bookmarks; source content is separate. When user-language variants are introduced later, their cache identity must include the requested output language. One fixed English target needs no new cache shape today.

The architect comparison considered a new language context threaded through the pipeline and a local output-language default in the existing pure prompt builder. Prefer the latter unless a concrete caller needs the larger context. Retrieval preference and summary output language have separate owners.

Supadata's [Languages contract](https://docs.supadata.ai/get-transcript#languages) explicitly returns the first available language when the preferred language is unavailable. The adapter should retain that result and its actual language rather than add a second request or classify readable non-English text as failure. The current production mode stays `native`; this fix changes no speech-generation setting.

## Reproduction

For `Efq3zvodO_w`, live native Supadata retrieval without `lang` returned Arabic. Explicit `lang=en` returned English. Neither request generated speech. The current adapter omits `lang`; the prompt explicitly requests the source's language. This reproduces the screenshot's Arabic brief mechanism. The provider's [language preference contract](https://github.com/supadata-ai/skills/blob/main/skills/supadata/references/video.md) defaults to the first available language. No production bookmark was modified.

## Candidate rubric

1. English instructions cover every generated prose field, source kind and brief-only recovery without changing source content or evidence rules.
2. Supadata requests prefer English, accept a readable non-English fallback, and preserve job resume and failure classification.
3. One language owner at each boundary, minimal signatures and no speculative user-preference/cache machinery.
4. Behavioral regressions cover non-English sources and unavailable English without weakening unrelated assertions.
5. Verification is reproducible, makes no production writes and never exposes credentials.

## Evidence and delivery

The parent and the independent Opus 5.5 cross-judge selected candidate B. Both candidates converge on the same two production changes. B names each generated prose field and adds processor tests for cached Arabic source and brief recovery. No graft from A was needed. The root removed a fixture-only non-null assertion. The scoped comment review found no added comments or suppressions. The cross-judge found no production-code bugs.

The judge's verifier-diagnostic finding is fixed. A failing verifier prints the named check and a fixed error category, never provider payloads. An injected transport failure confirmed exit 1 and no fictional credential or payload output. The judge's live-proof and stale-status gaps were concurrent with the parent's verification; the completed receipts below resolve them.

## Verification

- `bun run --cwd packages/shared test -- --config jest.language.config.js --runInBand` passed all four mocked suites with 180 tests. The config excludes database setup and includes only summary-prompt, provider, YouTube, and mocked processor suites. Candidate B recorded failing prompt/provider and processor regressions before applying the fix. The parent reran the suites after integration and fixture cleanup.
- `bun run --cwd packages/shared build` passed. The live verifier also passed standalone strict TypeScript checking with Node typings. An initial ad-hoc check used Bun fetch typings and non-strict settings, which failed inside unchanged shared imports; using Node `readFile` and the project's strict settings resolved that verifier configuration mismatch.
- `scripts/verify-summary-language.ts` made one native-only Supadata request for `Efq3zvodO_w`; the real adapter returned English captions that include the P versus NP topic.
- The same verifier sent its own Arabic fixture to the actual configured summary model `anthropic/claude-haiku-5.5`. Full and brief-only responses passed for both `youtube` and `link_post`. It checked nonempty structured results, source-topic retention, uncertainty and absence of Arabic in generated fields. Parent inspected the generated titles, briefs and key points as English. This is a bounded fixture check, not a general language-quality benchmark.
- [Sanitized live receipts](youtube-summary-language-evidence.jsonl) contain model outputs from the synthetic fixture and the provider language result. They contain no credentials or source transcript.
- No production deployment, bookmark mutation, queue message, shared database reset, speech generation, or separate translation call occurred. Real provider/model checks are integration evidence, not a full deployed-worker save proof.

Run the live verifier with `OPENROUTER_API_KEY` and either `SUPADATA_API_KEY` or `SUPADATA_API_KEY_FILE` available, then execute `bun scripts/verify-summary-language.ts`. It makes native-caption and model requests that can consume provider credits. Its fixture has no proper names or direct quotations, so its Arabic-script assertion does not conflict with preserving names or quotes where appropriate.

## Coverage

| Requirement | Evidence |
| --- | --- |
| English generated fields for all source kinds and both summary turns | `bookmark.summary-prompt.test.ts`; live normal/brief fixture checks for YouTube and linked posts |
| Reuse cached Arabic without changing source text or adding translation | `bookmark.processor.service.test.ts` normal/recovery cases |
| Prefer English but accept a readable Arabic fallback and preserve its actual language | `extraction-providers.test.ts`; official provider language contract |
| Resume the existing managed job with no resubmission or language query | Existing provider async polling regression |
| Preserve provider failures and retry classifications | Managed HTTP classification regressions |
| Preserve linked-post attribution and source evidence rules | Existing linked-post prompt and processor suites |

The fixed English target is intentional for this change. User-language settings and language-keyed generated variants remain deferred. Existing stored Arabic summaries are unchanged until regenerated after release.

## Final review

The fresh Opus 5.5 evidence audit approved the implementation for a PR. It reran all focused suites and the shared build. No implementation defect or new live-run gap was found. Accepted findings clarified original-title/tag scope, simplified the new recovery mock to remove its remaining non-null assertion and casts, and narrowed the verifier's English topic check. The verifier uses a fixture-only 2,000-token cap and is not a deployed worker proof. Proper-name/quote retention is allowed by the prompt but not present in the synthetic fixture.
