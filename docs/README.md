# Documentation router

> Context: **active** — Maintained task entry or operational guidance; scope via the documentation router.

Read one task path, then the named sections and code. Do not read this tree in order.
Current user scope governs execution. Specs describe intended behavior; source/contracts describe
this checkout. If they disagree, report the difference rather than rebuilding a feature blindly.

## Choose the task

| Change | Read first | Requirements / code entry points | Verify |
| --- | --- | --- | --- |
| Search redesign | [Current implementation](specs/2026-11-28-search-redesign/implementation.md) | [Approved r13](specs/2026-11-28-search-redesign.md), Search API/shared services and web/native Search adapters | Contract generation, serial DB, client ownership/transport, platform render and whole-feature review |
| API, database, worker | [Backend](agents/backend.md) | Relevant `packages/apispec/*.tsp`, `apps/api/src/routes`, `packages/shared/src`, `apps/worker/src/queue`; [extraction](content-extraction.md) for scraping | [Verification](agents/verification.md), serial backend gate |
| Summary quality / output language | [Backend](agents/backend.md), [extraction](content-extraction.md) | [Approved quality requirements](specs/ai-pipeline/2026-11-26-save-summary-quality.md), [dated English-output amendment](monitoring/youtube-summary-language.md), shared prompt/summary services | Affected prompt/provider tests and shared build; live rollout is separate |
| Mobile UI / capture / reader | [Mobile](agents/mobile.md), [mobile setup](../apps/mobile/README.md), [design guide](design-system/guide/index.html) for any interface change | [Mobile feature map](#mobile-feature-map), `apps/mobile/app`, `apps/mobile/contexts`, `apps/mobile/lib` | Mobile types/lint/Jest; native proofs only where affected |
| Native web parity / renderer adaptation | [Parity contract](design-system/parity.md), [dated handoff](design-system/native-parity-handoff.md) | [Current source inventory](design-system/inventory.md), [adaptation workflow](design-system/implementation.md), affected feature record | Matched final-source renders; physical/session and signed-binary proof remain separate |
| Web UI / landing | [Web](agents/web.md), [design guide](design-system/guide/index.html) | Relevant component/pattern/page section; `apps/web/app`, `apps/web/components` | Web types/lint/Vitest, token check for token changes |
| Signed-in Home feed | [Home Stream](specs/2026-12-20-home-feed.md) | [Feed behaviour](functional-spec/05-feed.md), [prototype](specs/2026-12-20-home-feed/prototype.html), [coverage](specs/2026-12-20-home-feed/coverage.md), [copy review](specs/2026-12-20-home-feed/copy-review.md) | Shared, API, web and mobile Home tests; source-matched copy review after a prompt change |
| Contract / generated client | [Backend contract section](agents/backend.md#contract-and-generation) | `packages/apispec`, [client guide](../packages/api-client/README.md) | Full `bun run apispec`, affected consumers |
| Production logs | [Log search runbook](runbooks/digitalocean-logs.md) | `scripts/log-forwarding`, [activation evidence](monitoring/digitalocean-logs/activation-2026-11-25.md) | Bridge tests; live claims need live receipts |
| Save monitoring / queue incident | [Monitoring runbook](runbooks/save-bookmark-monitoring.md) | [Monitor task](monitoring/save-bookmark/tasks.md), [repair state](monitoring/save-bookmark/repair-tasks.md), `scripts/monitoring` | Isolated monitoring tests, no shared DB reset |
| Merge / backend / TestFlight release | [Release runbook](runbooks/backend-and-testflight-release.md) | Current task summary, exact candidate and live workflows | Runbook stages; historical grants do not extend scope |
| Parallel worktrees / local ports | [Worktrees](agents/worktrees.md) | `scripts/init-worktree.sh`, `scripts/configure-worktree.mjs` | `bun run worktree:test` |
| Documentation / agent context | [Maintenance policy](agents/documentation.md) | [Context map](context-map.json), relevant document | `bun run docs:check` and `bun run docs:test` |

## Mobile feature map

Read only the relevant sections. Later amendments override their named scope, not every older requirement.
Save + Today's 5 remains a capture/ownership/reading behavior reference, not the current Home visual inventory.
Unified timeline is an earlier Home amendment; the headline/brief and For you amendments below govern their later scope.

| Scope | Current requirements | Implementation / evidence |
| --- | --- | --- |
| Durable capture, daily picks, reader | [Save + Today's 5](specs/mobile-reading-app/2026-11-09-save-and-todays-5.md) | [Architecture](../apps/mobile/IMPLEMENTATION.md), [task summary](specs/mobile-reading-app/2026-11-09-save-and-todays-5/tasks.md) |
| Home layout and topics | [Unified timeline amendment](specs/mobile-reading-app/2026-11-12-unified-timeline.md) | [Task summary](specs/mobile-reading-app/2026-11-12-unified-timeline/tasks.md) |
| iOS scene startup / reconnect / links | [Native architecture](../apps/mobile/IMPLEMENTATION.md#scene-based-host-startup) | [Repair summary](specs/mobile-reading-app/2026-11-13-ios-scene-lifecycle/tasks.md) |
| Home row hierarchy | [Headline and brief spec](specs/2026-11-27-headline-brief-home.md), [row contract](design-system/home-rows/README.md) | [Implementation evidence](specs/2026-11-27-headline-brief-home/implementation.md); supersedes older lead/thumbnail/topic-chip composition |
| For you availability / refill | [For you amendment](specs/for-you-feed/2026-11-28-for-you-feed.md) | [Dated feature record](specs/for-you-feed/tasks.md); own unread recovery and public fallback |
| Your last saves shelf | [Current feed sections](functional-spec/05-feed.md#sections) | `GET /feed/sections` and current web/native Home renderers; newer than the original daily-picks UI |
| Native Home / Save / detail parity | [Parity contract](design-system/parity.md), [dated continuation map](design-system/native-parity-handoff.md) | [Home rows](design-system/home-rows/README.md), [Save fixture](design-system/save-parity/README.md), [saved-detail fixture](design-system/bookmark-detail-parity/README.md) |
| Navigation / identity / share sheet | [Design pages](design-system/pages.md), [identity standards](design-system/logo-study/README.md) | [Floating navigation record](design-system/floating-navigation/tasks.md), [share sheet](design-system/share-sheet/README.md), [launch](design-system/splash/README.md) |
| Future Ask / AI Library | [Backlog](specs/mobile-reading-app/BACKLOG.md) | Not authorization to implement; older mobile prototypes are exploration |

## Sources of truth and stopping rules

- Commands/dependency versions: workspace `package.json`; contracts: TypeSpec; schema: migrations
  and Kysely types; token values: `design-system/tokens.json`. Check these before copying old examples.
- [Functional spec](functional-spec/README.md): enduring behavior requirements, with historical
  `new`/`exists` labels relative to the original revamp. Not a current implementation inventory.
- [Product](../PRODUCT.md): positioning and principles; mobile scope is amended by the map above.
- Task summaries: the last recorded candidate/outcome, with explicit observation dates and limits.
  They do not establish current production state. Check live services only for an authorized operational task.
- Historical records: evidence and rationale, not executable instructions. Open them only for an
  acceptance detail, prior failure, approval provenance or review finding that the task needs.
- Prototypes illustrate their approved revision. Current feature requirements and canonical tokens
  take precedence over older mockups, retired palettes and historical migration recipes.

[Documentation lifecycle and checks](agents/documentation.md) defines how to keep this map current.
