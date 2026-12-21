import { Bookmark, BookmarkImage, HomeLead, ScrapedUrlContents } from "../types";
import { BookmarkService, type BookmarkWrite } from "./bookmark.service";
import { ContentExtractionError } from "./content-extraction";
import { AI } from "../ai";
import { NoObjectGeneratedError } from "ai";
import { z } from "zod";
import {
  buildTagsPrompt,
  TAG_CANDIDATE_LIMIT,
  FILTER_IMAGES_PROMPT,
  buildSummarisePrompt,
  SummariseContentKind,
  SummariseLinkedSource,
  SUMMARY_LIMITS,
} from "../services/bookmark.processor.prompt";
import { Session } from "../ai/types";
import {
  SUMMARY_SCHEMA,
  BRIEF_ONLY_SCHEMA,
  clampText,
  normaliseKeyPoints,
  renderSummaryMarkdown,
} from "./bookmark.summary";
import { parseHomeLead } from "./home-item";
import { ContentChunkRepository } from "../repositories/content-chunk.repository";
import {
  BookmarkFilingService,
  BookmarkFilingServiceImpl,
  FilingResult,
} from "./bookmark.filing.service";
import { CollectionRepository } from "../repositories/collection.repository";
import { budgetText, ChunkingService, ChunkingServiceImpl } from "./chunking.service";
import { EmbeddingService, EmbeddingServiceImpl } from "./embedding.service";
import { RunDeadlineError, createRunDeadline } from "./run-deadline";
import { BOOKMARK_MODEL_IDS, summaryProviderOptions } from "./bookmark.model-ids";
import {
  BookmarkProcessingRepository,
  BookmarkProcessingRepositoryImpl,
} from "../repositories/bookmark-processing.repository";
import type { Kysely } from "kysely";
import type { Database } from "../database/schema";
import { SearchWriterSourceConflict, type SearchWriterFence } from "../repositories/search-projection";
import {
  BookmarkProcessingPhaseName,
  BookmarkProcessingPhaseReporter,
  BookmarkProcessingReporter,
} from "./bookmark-processing-reporter.service";

export interface BookmarkProcessOptions {
  /**
   * Run only this phase. Absent runs the whole pipeline. Set by
   * `POST /bookmarks/{id}/reprocess` when the user retries one failed line of
   * the checklist rather than the whole thing.
   */
  phase?: BookmarkProcessingPhaseName;
  /**
   * Append to the bookmark's existing timeline instead of opening a new run.
   * True for every reprocess — see `BookmarkProcessingReporter.resumeRun`.
   */
  resume?: boolean;
  /**
   * No delivery is left after this one. A retryable failure then ends the run
   * and fails the bookmark; with attempts left it leaves both as they are, so
   * the bookmark reads `processing` (queued) rather than `failed` while the
   * queue redelivers it.
   */
  finalAttempt?: boolean;
  /**
   * The worker is shutting down. Combined with the run's own deadline; when it
   * fires the run stops and its message goes back to the queue.
   */
  signal?: AbortSignal;
  /**
   * Dispose of the run's queue message in the same transaction as the terminal
   * write (the run's closure and the bookmark's final status): `delete` when the
   * run ended without throwing, `archive` when it ends by throwing. A failure of
   * that transaction leaves everything as it was and
   * rejects, so the caller keeps the message. A run that ends by throwing
   * after that transaction committed carries `terminalPersisted: true`: only
   * that, or a normal return, tells the caller the message is already disposed of.
   */
  dispose?: (transaction: Kysely<Database>, how: "delete" | "archive") => Promise<void>;
}

/**
 * The bookmark a message refers to does not exist for that user, typically
 * because it was deleted while the message was queued. No retry can fix this.
 */
export class BookmarkNotFoundError extends Error {
  constructor(public readonly bookmarkId: string) {
    super(`Bookmark not found: ${bookmarkId}`);
    this.name = "BookmarkNotFoundError";
  }
}

export interface BookmarkProcessorService {
  process(
    id: string,
    userId: string,
    options?: BookmarkProcessOptions
  ): Promise<void>;
  /**
   * Record that a message was delivered too often to run again.
   *
   * Closes the bookmark's open run (and any event an interrupted attempt left
   * `running`) and then marks the bookmark `failed`, so the timeline and the
   * status agree and clients stop polling. Returns `false`, having done
   * nothing, when the bookmark does not exist for that user. Errors propagate:
   * the caller must not discard the message while this has not been recorded.
   * With `options.dispose`, the closure, the status and the message's archival
   * are one transaction.
   */
  failExhausted(
    id: string,
    userId: string,
    message: string,
    options?: Pick<BookmarkProcessOptions, "dispose">
  ): Promise<boolean>;
}

const PRIVATE_LINK_ENRICHMENT_PROMPT = `You are creating a private link quick-access record.
The page content is inaccessible, so do not summarize or claim facts from the page.
Use only the URL, title, and user description to create locator metadata.

URL: {{URL}}
Title: {{TITLE}}
User description: {{DESCRIPTION}}

Return:
- title: A short useful title for the saved link.
- description: A polished 1-2 sentence description based only on the user's description.
- tags: 3-6 lowercase tags. Use hyphens for multi-word tags.
- quickAccessKeywords: 3-8 phrases the user might search for later.`;

/** The columns a processing run may write, and nothing else. */
type ProducedFields = Partial<
  Pick<
    BookmarkWrite,
    | "cosmicImages"
    | "cosmicSummary"
    | "cosmicBriefSummary"
    | "cosmicKeyPoints"
    | "homeLead"
    | "cosmicTags"
    | "title"
    | "quickAccess"
    | "metadata"
    | "processingFailureCode"
  >
>;

interface ChunkingResult {
  textChunkIds: string[];
  chunkTexts: string[];
  sourceId: string;
  sourceVersion: string;
  generation: string;
  ownerId: string;
}

class UnusableSourceError extends Error {
  constructor(public readonly code: "paywall" | "blocked" | "unavailable" | "empty") { super("Unusable source"); }
}

interface PhaseFailure {
  phase: BookmarkProcessingPhaseName;
  error: string;
  unusableCode?: UnusableSourceError["code"];
}

interface SummariseResult {
  summary?: string;
  briefOnly?: boolean;
  briefSummary?: string;
  keyPoints: string[];
  /** Home's pair, or null when the model's was not valid. */
  homeLead: HomeLead | null;
  /** The model's title; only X posts use it (§8.4). */
  title?: string;
}

/** What the summary reads: its source kind, the prepared text and the linked page it covers. */
interface ProcessableContent {
  kind: SummariseContentKind;
  text: string;
  truncated: boolean;
  originalChars: number;
  /** The source title shown to the model: the post's for X, the bookmark's otherwise. */
  title?: string;
  linked?: SummariseLinkedSource;
}

export class BookmarkProcessorServiceImpl implements BookmarkProcessorService {
  private filingService: BookmarkFilingService;
  private chunkingService: ChunkingService;
  private embeddingService: EmbeddingService;

  constructor(
    private bookmarkService: BookmarkService,
    private contentChunkRepository: ContentChunkRepository,
    private collectionRepository: CollectionRepository,
    private ai: AI,
    private bookmarkProcessingRepository: BookmarkProcessingRepository,
    chunkingService?: ChunkingService,
    embeddingService?: EmbeddingService,
    private processingRepositoryFor: (
      transaction: Kysely<Database>
    ) => BookmarkProcessingRepository = (transaction) =>
      new BookmarkProcessingRepositoryImpl(transaction)
  ) {
    this.filingService = new BookmarkFilingServiceImpl(
      collectionRepository,
      bookmarkService,
      ai
    );
    this.chunkingService = chunkingService ?? new ChunkingServiceImpl();
    this.embeddingService = embeddingService ?? new EmbeddingServiceImpl();
  }

  async failExhausted(
    id: string,
    userId: string,
    message: string,
    options: Pick<BookmarkProcessOptions, "dispose"> = {}
  ): Promise<boolean> {
    const bookmark = await this.bookmarkService.findByIdAndUser(id, userId);
    if (!bookmark) return false;
    // Only a bookmark still `processing` was stranded. If the final attempt
    // finished (or the bookmark was already failed or reset) before the worker
    // died, that outcome stands: the message is archived and nothing is touched.
    if (bookmark.processingStatus !== "processing") return true;

    const { dispose } = options;
    if (dispose) {
      // One transaction: closing the run, the terminal status and archiving the
      // message commit together or not at all, so a failure anywhere leaves the
      // bookmark `processing` with its one live message.
      await this.bookmarkService.updateProcessingStatus(
        id,
        "failed",
        message,
        async (transaction) => {
          await new BookmarkProcessingReporter(
            this.processingRepositoryFor(transaction)
          ).closeLatestRun(id, userId, message);
          await dispose(transaction, "archive");
        }
      );
      return true;
    }

    const reporter = new BookmarkProcessingReporter(
      this.bookmarkProcessingRepository
    );
    // Close the run without reopening it, then flip the status: clients stop
    // polling on the status, so it must not change while the timeline still
    // reads as running. No `finally`: if closing throws, the bookmark stays
    // `processing` so the redelivered message retries the closure; if the status
    // write throws, the retry finds a closed run and repeats only the write.
    await reporter.closeLatestRun(id, userId, message);
    await this.bookmarkService.updateProcessingStatus(id, "failed", message);
    return true;
  }

  /**
   * Write the run's terminal state. Without `options.dispose` this is the plain
   * sequence (close the run, then change the status, the status change
   * happening even if closing the run failed). With it, the closure, the status
   * and the message's disposal are one transaction: all of them or none.
   */
  private async settle(
    reporter: BookmarkProcessingReporter,
    id: string,
    options: BookmarkProcessOptions,
    outcome: {
      status: "completed" | "failed";
      message?: string;
      closeRun: boolean;
      how: "delete" | "archive";
    },
    fence?: SearchWriterFence,
    patch: ProducedFields = {}
  ): Promise<void> {
    const { status, message, closeRun } = outcome;
    const close = (repository?: BookmarkProcessingRepository) =>
      status === "completed"
        ? reporter.completeRun(repository)
        : reporter.failRun(message, repository);

    if (fence) {
      if (!options.dispose) {
        try { if(closeRun) await close(); }
        finally { await this.bookmarkService.finalizeSearchWriter(id,fence,patch,{ status,message }); }
        return;
      }
      await this.bookmarkService.finalizeSearchWriter(id,fence,patch,{ status,message },async transaction => {
        if (closeRun) await close(this.processingRepositoryFor(transaction));
        await options.dispose?.(transaction,outcome.how);
      });
      return;
    }

    if (!options.dispose) {
      try {
        if (closeRun) await close();
      } finally {
        await (status === "completed"
          ? this.bookmarkService.updateProcessingStatus(id, status)
          : this.bookmarkService.updateProcessingStatus(id, status, message));
      }
      return;
    }

    const { dispose } = options;
    await this.bookmarkService.updateProcessingStatus(
      id,
      status,
      message,
      async (transaction) => {
        if (closeRun) await close(this.processingRepositoryFor(transaction));
        await dispose(transaction, outcome.how);
      }
    );
  }

  /**
   * The pipeline, as the UI names it.
   *
   * Six phases in order — `fetch`, `extract`, `summarise`, `tag`, `file`,
   * `embed` — sequential and independently retryable
   * (docs/functional-spec/03-ai-pipeline.md § Phases). They used to run in
   * parallel under nine internal names; a checklist cannot show four things
   * finishing at once, and the two summary calls were two lines for one
   * *Summarising…* step.
   *
   * Fetch failures and positively unusable summaries stop this pipeline. An
   * unusable summary clears the brief, prose and points before any tag, file
   * or embed work. Other phase failures remain soft: they record a failed
   * event and preserve useful work from the remaining phases.
   */
  async process(
    id: string,
    userId: string,
    options: BookmarkProcessOptions = {}
  ): Promise<void> {
    const existingBookmark = await this.bookmarkService.findByIdAndUser(
      id,
      userId
    );
    if (!existingBookmark) {
      throw new BookmarkNotFoundError(id);
    }

    let bookmark = existingBookmark;
    const isPrivateLink = bookmark.isPrivateLink;
    // One deadline for the whole run: every fetch, rendered extraction, model
    // and embedding call below honours it.
    const deadline = createRunDeadline(options.signal);
    const { signal } = deadline;

    const reporter = new BookmarkProcessingReporter(
      this.bookmarkProcessingRepository
    );
    const failures: PhaseFailure[] = [];
    // Only what a phase of this run produced. The row was read before the run
    // started, so writing `bookmark` back would undo anything the owner changed
    // in the meantime (archive, favourite, retitle).
    const patch: ProducedFields = {};
    let writerFence: SearchWriterFence | undefined;
    const captureFence = async () => {
      const candidate = await this.bookmarkService.captureSearchWriterFence(id, userId, existingBookmark.sourceUrl);
      if (candidate.ownerId !== userId || candidate.sourceUrl !== existingBookmark.sourceUrl)
        throw new SearchWriterSourceConflict();
      return candidate;
    };

    try {
      // Update processing status to 'processing'. Inside the disposal boundary:
      // if it throws, the deadline timer is still cleared.
      writerFence = await captureFence();
      const started = await this.bookmarkService.finalizeSearchWriter(id, writerFence, {}, { status: "processing" });
      if (started === "source_conflict") throw new SearchWriterSourceConflict();
      if (options.resume) {
        await reporter.resumeRun(bookmark.id, userId);
      } else {
        await reporter.startRun(bookmark.id, userId);
      }
      const session = { ...(await this.ai.newSession(bookmark.id)), signal };
      const inScope = (phase: BookmarkProcessingPhaseName) =>
        !options.phase || options.phase === phase;

      const storedPrivateArticle=isPrivateLink ? await this.bookmarkService.getScrapedUrlContent(id) : null;
      const extraction=storedPrivateArticle?.metadata?.extraction;
      const originalPrivateArticle=Boolean(storedPrivateArticle?.content && (extraction?.provider==="user_paste" || (extraction?.status==="complete" && ["direct","rendered","readability","firecrawl","puppeteer","article","lightpanda"].includes(extraction.provider) && !this.isYouTubeBookmark(bookmark) && !this.isTwitterBookmark(bookmark))));
      if (isPrivateLink && !originalPrivateArticle) {
        writerFence=await captureFence();
        bookmark = await this.processPrivateLink(
          session,
          bookmark,
          reporter,
          inScope,
          failures,
          patch
        );
      } else {
        // Fetching the page is the pipeline's first phase, not the API's.
        // `POST /bookmarks` used to await this before replying, which put a
        // third-party server on the critical path of every save. Doing it here
        // means an unreachable host is a failed phase on a row the user already
        // has — the bookmark and the URL survive, which is the whole point.
        //
        // Outside its own scope the fetch still has to happen — a retry of
        // `summarise` needs the page — but it is idempotent and silent, so
        // retrying one phase does not redraw a *Fetched page* line the user
        // watched succeed an hour ago.
        let scrapedContent = inScope("fetch")
          ? await reporter.trackPhase("fetch", "Fetch page", () =>
              this.requireScrapedContent(bookmark, signal)
            )
          : await this.requireScrapedContent(bookmark, signal);
        writerFence=await captureFence();
        const current=await this.bookmarkService.findByIdAndUser(id,userId);
        if(!current) throw new BookmarkNotFoundError(id);
        bookmark=current;
        scrapedContent=(await this.bookmarkService.getScrapedUrlContent(id)) ?? scrapedContent;

        if (inScope("extract")) {
          // `wordCount`, `readingTime` and the readable body were written by
          // the fetch; what is left to extract is which of the page's images
          // are actually about the article.
          const images = await this.runPhase(
            reporter,
            "extract",
            "Extract content",
            failures,
            (phaseReporter) =>
              this.isTwitterBookmark(bookmark)
                ? Promise.resolve(this.promoteTweetImages(scrapedContent))
                : this.processImages(
                    session,
                    bookmark,
                    scrapedContent,
                    phaseReporter
                  ),
            signal
          );
          if (images) {
            bookmark.cosmicImages = images;
            patch.cosmicImages = images;
          }
        }

        let processable: ProcessableContent | undefined;
        const getProcessable = () =>
          (processable ??= this.prepareContent(bookmark, scrapedContent));

        if (inScope("summarise")) {
          const summarised = await this.runPhase(
            reporter,
            "summarise",
            "Summarise content",
            failures,
            async (phaseReporter) => {
              try {
                return await this.summarise(session, bookmark, getProcessable(), phaseReporter);
              } catch (error) {
                if (!(error instanceof UnusableSourceError) || getProcessable().kind !== "link_post") throw error;
                // The linked page was a paywall, consent or error page. Persist the
                // post-only row first, so a redelivery replays the post-only turn,
                // then summarise the post with the unread host named.
                scrapedContent = await this.bookmarkService.downgradeLinkedSource(bookmark.id, scrapedContent);
                writerFence=await captureFence();
                processable = undefined;
                Object.assign(bookmark, { cosmicSummary: "", cosmicBriefSummary: "", cosmicKeyPoints: [], searchDocument: undefined });
                return this.summarise(session, bookmark, getProcessable(), phaseReporter);
              }
            },
            signal
          );
          if (this.isTwitterBookmark(bookmark)) {
            // §8.4: the readable article's title, else the model's, else the post's.
            const prepared = getProcessable();
            const title = (prepared.linked?.status === "used" && prepared.linked.title) || summarised?.title || scrapedContent.title;
            if (title && title !== bookmark.title && (writerFence.titleOrigin === "pipeline" || bookmark.metadata?.titleOrigin === "pipeline")) { bookmark.title=title; patch.title=title; }
          }
          if (summarised) {
            // A scoped retry that recovers only card data cannot replace the
            // full brief. An unusable source explicitly returns "" and clears it.
            if (
              !summarised.briefOnly ||
              options.phase !== "summarise" ||
              !options.resume
            ) {
              bookmark.cosmicSummary = summarised.summary ?? "";
              patch.cosmicSummary = bookmark.cosmicSummary;
            }
            if (summarised.briefSummary !== undefined) {
              bookmark.cosmicBriefSummary = summarised.briefSummary;
              patch.cosmicBriefSummary = summarised.briefSummary;
            }
            bookmark.cosmicKeyPoints = summarised.keyPoints;
            patch.cosmicKeyPoints = summarised.keyPoints;
            patch.homeLead = summarised.homeLead;
          }
        }

        const unusable = failures.find(failure => failure.unusableCode);
        if (unusable?.unusableCode) {
          for (const key of Object.keys(patch) as (keyof ProducedFields)[]) delete patch[key];
          Object.assign(patch,{ cosmicBriefSummary:"",cosmicSummary:"",cosmicKeyPoints:[],homeLead:null,processingFailureCode:unusable.unusableCode });
          await this.settle(reporter, id, options, {
            status: "failed",
            message: "Unusable source",
            closeRun: true,
            how: "delete",
          },writerFence,patch);
          console.info("Processing failure classified", { bookmark_id: id, phase: "summarise", code: unusable.unusableCode });
          return;
        }

        if (inScope("tag")) {
          const tags = await this.runPhase(
            reporter,
            "tag",
            "Generate tags",
            failures,
            (phaseReporter) =>
              this.generateMetadata(
                session,
                bookmark,
                getProcessable(),
                phaseReporter
              ),
            signal
          );
          if (tags) {
            bookmark.cosmicTags = tags;
            patch.cosmicTags = tags;
          }
        }

        if (inScope("file")) {
          // Filing runs on whatever summarise and tag actually produced, and it
          // owns its own write: the phase either files the bookmark through the
          // guarded path, records a proposal, or leaves it in the Inbox. The
          // processor's own `update` below cannot move a bookmark at all.
          const filing = await this.runPhase(
            reporter,
            "file",
            "File into a collection",
            failures,
            (phaseReporter) =>
              this.filingService.file(session, bookmark, phaseReporter),
            signal
          );
          this.applyFilingResult(bookmark, filing);
        }

        if (inScope("embed")) {
          // Silent by design: no user-legible output, so no line in the
          // checklist and no bearing on whether the run counts as failed.
          await this.runPhase(
            reporter,
            "embed",
            "Embed content chunks",
            null,
            async (phaseReporter) => {
              const chunks = await this.chunkContent(scrapedContent,writerFence);
              await this.embedChunks(chunks, phaseReporter, signal);
            },
            signal
          );
        }

      }

      if (failures.length > 0) {
        const message = failures
          .map((failure) => `${failure.phase}: ${failure.error}`)
          .join("; ");
        await this.settle(reporter, id, options, {
          status: "failed",
          message,
          closeRun: true,
          how: "delete",
        },writerFence,patch);
        return;
      }

      // Close the run first: the timeline polls on the bookmark's status alone,
      // so the bookmark must not read `completed` while its run is still open.
      await this.settle(reporter, id, options, {
        status: "completed",
        closeRun: true,
        how: "delete",
      },writerFence,patch);
    } catch (caught) {
      if (caught instanceof SearchWriterSourceConflict && !writerFence) throw caught;
      // Whatever an aborted call threw (an AbortError, a provider's own
      // timeout, a half-read response) the cause is the deadline.
      const error =
        signal.aborted && !(caught instanceof RunDeadlineError)
          ? new RunDeadlineError(
              options.signal?.aborted
                ? "Run stopped because the worker is shutting down"
                : "Run exceeded its deadline"
            )
          : caught;
      // A shutdown abort never spends the last attempt: the released message
      // is read again, and a delivery past the limit fails the bookmark itself.
      const shutdown = options.signal?.aborted === true;
      const willRetry =
        error instanceof RunDeadlineError
          ? shutdown || !options.finalAttempt
          : error instanceof ContentExtractionError &&
            error.shouldRetry &&
            !options.finalAttempt;
      if (willRetry) {
        // The failed phase is already on the timeline. Leave the run `running`
        // and the bookmark `processing`: the message is delayed and the next
        // delivery resumes this run.
        throw error;
      }
      const fatalPatch:ProducedFields={};
      if (error instanceof ContentExtractionError) {
        const code = error.code === "pending" ? "provider" : error.code;
        if (writerFence) fatalPatch.processingFailureCode=code;
        else await this.bookmarkService.update(id, { processingFailureCode: code });
        console.info("Processing failure classified", { bookmark_id: id, phase: "fetch", code });
      }
      // Only a fatal phase reaches here — the fetch, or the timeline itself
      // being unavailable. Everything else was already absorbed by `runPhase`.
      const errorMessage =
        error instanceof Error ? error.message : "Unknown error";
      // Close the run before the bookmark leaves `processing`. Without a
      // disposal, a failure to close it must neither skip the status change nor
      // replace `error`, which is what the caller needs to see (and to read
      // `shouldRetry` from). With one, the closure, the status and the
      // message's archival commit together, or not at all.
      if (writerFence || options.dispose) {
        try { await this.settle(reporter, id, options, {
          status: "failed",
          message: errorMessage,
          closeRun: reporter.hasStarted(),
          how: "archive",
        },writerFence,fatalPatch); } catch(closeError) {
          if(options.dispose) throw closeError;
          console.error("Failed to close the processing run",{ code:"PROCESSING_CLOSE_FAILED" });
        }
      } else {
        try {
          if (reporter.hasStarted()) {
            await reporter.failRun(errorMessage);
          }
        } catch (closeError) {
          console.error("Failed to close the processing run", {
            bookmark_id: id,
            error: closeError instanceof Error ? closeError.message : String(closeError),
          });
        } finally {
          await this.bookmarkService.updateProcessingStatus(
            id,
            "failed",
            errorMessage
          );
        }
      }
      // Explicitly classified transient extraction failures can recover on
      // pgmq redelivery. Unknown/terminal failures still require manual retry.
      const terminalError =
        error instanceof Error ? error : new Error(errorMessage);
      Object.assign(terminalError, {
        terminalPersisted: true,
        shouldRetry:
          error instanceof RunDeadlineError ||
          (error instanceof ContentExtractionError && error.shouldRetry),
      });
      throw terminalError;
    } finally {
      deadline.dispose();
    }
  }

  private async requireScrapedContent(
    bookmark: Bookmark,
    signal?: AbortSignal
  ): Promise<ScrapedUrlContents> {
    const fetched = await this.bookmarkService.ensureScrapedContent(
      bookmark,
      signal
    );
    if (!fetched) {
      throw new Error(`Scraped url content not found: ${bookmark.id}`);
    }
    return fetched;
  }

  /**
   * Track a phase and absorb its failure.
   *
   * The event is still written as failed — the user sees exactly which line
   * broke and can retry that one — but the pipeline keeps going. Pass `null`
   * for `failures` to make the phase advisory: recorded, but not counted
   * against the run (that is `embed`, which the reader never sees).
   */
  private async runPhase<T>(
    reporter: BookmarkProcessingReporter,
    phase: BookmarkProcessingPhaseName,
    name: string,
    failures: PhaseFailure[] | null,
    work: (phaseReporter: BookmarkProcessingPhaseReporter) => Promise<T>,
    signal?: AbortSignal
  ): Promise<T | undefined> {
    try {
      return await reporter.trackPhase(phase, name, work);
    } catch (error) {
      // A phase failure is absorbed so the others can run, but a run that was
      // aborted has no time left: stop, and let the queue deliver it again.
      if (signal?.aborted || error instanceof SearchWriterSourceConflict) throw error;
      const message = error instanceof Error ? error.message : String(error);
      failures?.push({ phase, error: message, ...(error instanceof UnusableSourceError ? { unusableCode: error.code } : {}) });
      return undefined;
    }
  }

  private isYouTubeBookmark(bookmark: Bookmark): boolean {
    return bookmark.metadata?.openGraph?.site_name === "YouTube";
  }

  private isTwitterBookmark(bookmark: Bookmark): boolean {
    return bookmark.metadata?.openGraph?.site_name === "X (formerly Twitter)";
  }

  /**
   * A private link has no page to fetch, so the pipeline runs two phases on it:
   * `extract`, which turns the user's own note into a legible record, and
   * `file`. Both are soft — a private link that the model could not polish is
   * still the link the user saved, with the description they wrote.
   */
  private async processPrivateLink(
    session: Session,
    bookmark: Bookmark,
    reporter: BookmarkProcessingReporter,
    inScope: (phase: BookmarkProcessingPhaseName) => boolean,
    failures: PhaseFailure[],
    patch: ProducedFields
  ): Promise<Bookmark> {
    const context = bookmark.metadata?.privateLink;
    const userDescription =
      context?.userDescription ||
      bookmark.cosmicBriefSummary ||
      bookmark.metadata?.openGraph?.description ||
      "";

    let enriched = bookmark;

    if (inScope("extract")) {
      const enrichment = await this.runPhase(
        reporter,
        "extract",
        "Extract private link details",
        failures,
        (phaseReporter) =>
          phaseReporter.trackTurn(
            "Generate private link metadata",
            BOOKMARK_MODEL_IDS.small,
            async () =>
              this.ai.generateObjectWithUsage({
                sessionID: session.sessionID,
                signal: session.signal,
                modelId: BOOKMARK_MODEL_IDS.small,
                prompt: PRIVATE_LINK_ENRICHMENT_PROMPT
                  .replace("{{URL}}", bookmark.sourceUrl)
                  .replace("{{TITLE}}", bookmark.title || "Untitled")
                  .replace(
                    "{{DESCRIPTION}}",
                    userDescription || "No description"
                  ),
                schema: z.object({
                  title: z.string().describe("A concise bookmark title"),
                  description: z
                    .string()
                    .describe("A polished description based only on user input"),
                  tags: z
                    .array(z.string())
                    .describe("Search and categorization tags"),
                  quickAccessKeywords: z
                    .array(z.string())
                    .describe("Additional phrases for quick access search"),
                }),
              })
          ),
        session.signal
      );

      if (enrichment) {
        const tags = this.normalizeTags(enrichment.tags);
        enriched = {
          ...bookmark,
          title: enrichment.title || bookmark.title,
          cosmicBriefSummary: enrichment.description || userDescription,
          cosmicTags: tags,
          quickAccess: this.buildPrivateLinkQuickAccess(
            bookmark,
            enrichment.title,
            enrichment.description,
            tags,
            enrichment.quickAccessKeywords
          ),
          metadata: {
            ...bookmark.metadata,
            privateLink: {
              userDescription,
              userProvidedTitle: context?.userProvidedTitle,
              enrichedAt: new Date().toISOString(),
            },
          },
        };
        patch.title = enriched.title;
        patch.cosmicBriefSummary = enriched.cosmicBriefSummary;
        patch.cosmicTags = enriched.cosmicTags;
        patch.quickAccess = enriched.quickAccess;
        patch.metadata = enriched.metadata;
      }
    }

    if (inScope("file")) {
      const filing = await this.runPhase(
        reporter,
        "file",
        "File private link into a collection",
        failures,
        (phaseReporter) =>
          this.filingService.file(session, enriched, phaseReporter),
        session.signal
      );
      this.applyFilingResult(enriched, filing);
    }

    return enriched;
  }

  /**
   * Reflect the filing phase's decision in the in-memory bookmark.
   *
   * Only `filed` changes anything, and only to keep the object consistent with
   * the row the phase already wrote — the write itself happened inside the
   * phase, through `fileByPipeline`. Every other outcome leaves the bookmark
   * where it is:
   *
   * - `proposed` — the collection does not exist yet, so there is nothing to
   *   file into. The bookmark waits in the Inbox until the user accepts.
   * - `inbox` — the model had no good answer. That is a resting place, not a
   *   failure, and the phase is recorded as completed.
   * - `override` — a person filed this bookmark. Nothing about it is the
   *   pipeline's to change, now or on any later run.
   *
   * `undefined` means the phase threw and `runPhase` already recorded it.
   */
  private applyFilingResult(
    bookmark: Bookmark,
    filing: FilingResult | undefined
  ): void {
    if (filing?.outcome === "filed") {
      bookmark.collectionId = filing.collectionId;
    }
  }

  private normalizeTags(tags: string[]): string[] {
    return [
      ...new Set(
        tags
          .map((tag) => tag.trim().toLowerCase().replace(/\s+/g, "-"))
          .filter(Boolean)
      ),
    ];
  }

  private buildPrivateLinkQuickAccess(
    bookmark: Bookmark,
    title: string,
    description: string,
    tags: string[],
    quickAccessKeywords: string[]
  ): string {
    return [
      title,
      bookmark.sourceUrl,
      description,
      tags.join(" "),
      quickAccessKeywords.join(" "),
    ]
      .filter(Boolean)
      .join(" ");
  }

  private promoteTweetImages(content: ScrapedUrlContents): BookmarkImage[] {
    return (content.images ?? []).map((img) => ({
      url: img.url,
      title: img.alt ?? "Tweet media",
      description: img.alt ?? "Media attached to the tweet",
    }));
  }

  /** One structured turn produces the reader brief and its reusable card data. */
  private async summarise(
    session: Session,
    bookmark: Bookmark,
    content: ProcessableContent,
    phaseReporter: BookmarkProcessingPhaseReporter
  ): Promise<SummariseResult> {
    const kind = content.kind;
    const prompt = (briefOnly: boolean) => buildSummarisePrompt({
      content: content.text,
      kind,
      title: content.title ?? bookmark.title,
      sourceUrl: bookmark.sourceUrl,
      truncated: content.truncated,
      briefOnly,
      ...(content.linked ? { linked: content.linked } : {}),
    });
    const providerOptions = summaryProviderOptions(BOOKMARK_MODEL_IDS.large);

    const metadata = {
      truncated: content.truncated,
      originalChars: content.originalChars,
      kind,
      ...(content.linked ? { linkedUrl: content.linked.url, linkedStatus: content.linked.status } : {}),
    };
    let briefOnly = false;
    let record;
    try {
      record = await phaseReporter.trackTurn(
        "Generate summary",
        BOOKMARK_MODEL_IDS.large,
        async () => {
          const result = await this.ai.generateObjectWithUsage({
            sessionID: session.sessionID,
            signal: session.signal,
            modelId: BOOKMARK_MODEL_IDS.large,
            prompt: prompt(false),
            schema: SUMMARY_SCHEMA,
            providerOptions,
          });
          return {
            ...result,
            metadata: {
              ...metadata,
              contentStatus: result.value.contentStatus,
              unusableReason: result.value.unusableReason,
            },
          };
        },
        metadata
      );
    } catch (error) {
      if (!NoObjectGeneratedError.isInstance(error)) throw error;
      briefOnly = true;

      // A failed full object is recorded as a failed turn. A second, smaller
      // turn can still produce the card data without pretending it wrote prose.
      record = await phaseReporter.trackTurn(
        "Recover brief summary",
        BOOKMARK_MODEL_IDS.large,
        async () => {
          const result = await this.ai.generateObjectWithUsage({
            sessionID: session.sessionID,
            signal: session.signal,
            modelId: BOOKMARK_MODEL_IDS.large,
            prompt: prompt(true),
            schema: BRIEF_ONLY_SCHEMA,
            providerOptions,
          });
          return {
            value: { ...result.value, overview: "", sections: [] },
            usage: result.usage,
            metadata: {
              ...metadata,
              contentStatus: result.value.contentStatus,
              unusableReason: result.value.unusableReason,
              briefOnly: true,
            },
          };
        },
        metadata
      );
    }

    if (record.contentStatus === "unusable") {
      const codes = { paywall: "paywall", consent: "blocked", error_page: "unavailable", empty: "empty", other: "empty" } as const;
      throw new UnusableSourceError(codes[record.unusableReason as keyof typeof codes] ?? "empty");
    }

    const keyPoints = normaliseKeyPoints(record.keyPoints);
    return {
      briefOnly,
      summary: record.overview.trim() || record.sections.length > 0
        ? renderSummaryMarkdown(record, keyPoints)
        : undefined,
      briefSummary: clampText(record.brief, SUMMARY_LIMITS.brief.cap),
      keyPoints,
      homeLead: parseHomeLead(record),
      title: clampText(record.title ?? "", SUMMARY_LIMITS.title.cap) || undefined,
    };
  }

  /**
   * The `tag` phase.
   *
   * The model is shown the user's own vocabulary — their 50 most-used tags —
   * before it is asked for new ones. Without that, each bookmark is tagged in
   * isolation and the library fragments: "ml", "machine-learning" and
   * "machineLearning" all describing the same shelf, none of them collecting
   * anything. docs/functional-spec/03-ai-pipeline.md § Outputs.
   *
   * A failure to read the vocabulary is not a failure to tag — an empty
   * candidate list simply means the model invents freely, which is what it did
   * before this existed.
   */
  private async generateMetadata(
    session: Session,
    bookmark: Bookmark,
    content: ProcessableContent,
    phaseReporter: BookmarkProcessingPhaseReporter
  ): Promise<string[]> {
    const candidateTags = await this.getCandidateTags(bookmark.userId);

    const response = await phaseReporter.trackTurn(
      "Generate tags",
      BOOKMARK_MODEL_IDS.small,
      async () =>
        this.ai.generateObjectWithUsage({
          sessionID: session.sessionID,
          signal: session.signal,
          modelId: BOOKMARK_MODEL_IDS.small,
          prompt: buildTagsPrompt({
            content: content.text,
            candidateTags,
          }),
          schema: z.object({
            tags: z.array(z.string()).describe("The array of tag strings"),
          }),
        })
    );

    return this.normalizeTags(response.tags);
  }

  private async getCandidateTags(userId: string): Promise<string[]> {
    try {
      return await this.bookmarkService.getTopTags(userId, TAG_CANDIDATE_LIMIT);
    } catch (error) {
      return [];
    }
  }

  private prepareContent(
    bookmark: Bookmark,
    content: ScrapedUrlContents
  ): ProcessableContent {
    // Pasted articles are escaped HTML even when the original URL is a video or post.
    const pasted = content.metadata?.extraction?.provider === "user_paste";
    const raw = content.content ?? "";
    if (!pasted && this.isTwitterBookmark(bookmark)) {
      // §8.4: a complete follow is a link-post; a failed or unreadable one is the post alone.
      const linked = content.metadata?.extraction?.linked;
      const text = linked ? this.chunkingService.stripHtml(raw) : raw;
      const summaryLinked: SummariseLinkedSource | undefined = !linked
        ? undefined
        : linked.status === "complete"
          ? { url: linked.url, status: "used", ...(linked.title ? { title: linked.title } : {}) }
          : { url: linked.url, status: linked.status };
      return {
        ...budgetText(text),
        originalChars: text.length,
        kind: summaryLinked?.status === "used" ? "link_post" : "tweet",
        title: content.title,
        ...(summaryLinked ? { linked: summaryLinked } : {}),
      };
    }
    const kind: SummariseContentKind = !pasted && this.isYouTubeBookmark(bookmark) ? "youtube" : "article";
    const text = kind === "article" ? this.chunkingService.stripHtml(raw) : raw;
    return { ...budgetText(text), originalChars: text.length, kind };
  }

  /**
   * `content` is the row the fetch phase persisted and handed down — it
   * carries the id the chunks hang off. This used to re-read it from the
   * database first, which was a query for something already in hand.
   */
  private async chunkContent(
    content: ScrapedUrlContents,
    fence?: SearchWriterFence
  ): Promise<ChunkingResult> {
    const chunks = this.chunkingService.chunkHtml(content.content ?? "");

    if (!fence?.sourceVersion) throw new Error("Missing Search source fence");
    const generation=await this.contentChunkRepository.stageTextGeneration(content.id,this.chunkingService.stripHtml(content.content ?? ""),chunks,fence.sourceVersion,fence.ownerId);
    return { textChunkIds:generation.chunkIds,chunkTexts:chunks.map(chunk => chunk.content),sourceId:content.id,sourceVersion:generation.sourceVersion,generation:generation.generation,ownerId:fence.ownerId };
  }

  private async embedChunks(
    chunkingResult: ChunkingResult,
    phaseReporter: BookmarkProcessingPhaseReporter,
    signal?: AbortSignal
  ): Promise<void> {
    if (chunkingResult.chunkTexts.length === 0) return;

    const embeddings = await phaseReporter.trackTurn(
      "Generate chunk embeddings",
      this.embeddingService.getModelId(),
      async () =>
        this.embeddingService.embedTextsWithUsage(chunkingResult.chunkTexts, {
          signal,
        })
    );

    for (let i = 0; i < chunkingResult.textChunkIds.length; i++) {
      await this.contentChunkRepository.updateTextChunkEmbedding(
        chunkingResult.textChunkIds[i],
        embeddings[i],
        this.embeddingService.getModelId()
      );
    }
    {
      const published=await this.contentChunkRepository.publishTextGeneration(chunkingResult.sourceId,chunkingResult.sourceVersion,chunkingResult.generation,this.embeddingService.getModelId(),chunkingResult.textChunkIds.length,chunkingResult.ownerId);
      if (!published) throw new SearchWriterSourceConflict();
    }
  }

  private async processImages(
    session: Session,
    bookmark: Bookmark,
    content: ScrapedUrlContents,
    phaseReporter: BookmarkProcessingPhaseReporter
  ): Promise<BookmarkImage[]> {
    if (!content.images || content.images.length === 0) {
      return [];
    }

    // The model only chooses which of the page's images belong to the article.
    // Nothing is downloaded or stored: the client loads the image from its own
    // URL, and the page text sent here is budgeted like every other model call.
    const relevantImages = await phaseReporter.trackTurn(
      "Select relevant images",
      BOOKMARK_MODEL_IDS.small,
      async () =>
        this.ai.generateObjectWithUsage({
          sessionID: session.sessionID,
          signal: session.signal,
          modelId: BOOKMARK_MODEL_IDS.small,
          prompt: FILTER_IMAGES_PROMPT.replace(
            "{{CONTENT}}",
            budgetText(content.content ?? "").text
          ),
          schema: z.object({
            images: z
              .array(
                z.object({
                  url: z.string().describe("The image URL"),
                  title: z.string().describe("The image title"),
                  description: z.string().describe("The image description"),
                })
              )
              .describe("The array of image URLs"),
          }),
        })
    );

    // Relative and non-http(s) URLs cannot be loaded by a client.
    return relevantImages.images
      .filter((image) => this.isHttpUrl(image.url))
      .map(({ url, title, description }) => ({ url, title, description }));
  }

  private isHttpUrl(value: string): boolean {
    try {
      const { protocol } = new URL(value);
      return protocol === "http:" || protocol === "https:";
    } catch {
      return false;
    }
  }
}
