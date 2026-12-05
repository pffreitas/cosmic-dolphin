import { readFile, writeFile, mkdir, rm } from "node:fs/promises";
import { createHash, randomUUID } from "node:crypto";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { sql } from "kysely";
import {
  AI,
  EmbeddingServiceImpl,
  BookmarkRepositoryImpl,
  ContentChunkRepositoryImpl,
  ChunkingServiceImpl,
  SearchTokenCodec,
  SearchV2Service,
  SearchClaimBuffer,
  rebuildSearchProjection,
} from "@cosmic-dolphin/shared";
import type {
  EmbeddingService,
  SearchV2Controls,
} from "@cosmic-dolphin/shared";
import {
  validateEvaluationSplit,
  chooseRelatedThreshold,
  semanticMetrics,
  thresholdCandidates,
  answerMetrics,
  chooseAskThreshold,
} from "../packages/shared/src/services/search-evaluation";
import type {
  SearchSimilarityObservation,
  SearchAnswerObservation,
  SearchGroundingJudgment,
  SearchEvaluationQuery,
} from "../packages/shared/src/services/search-evaluation";
import {
  getTestDatabase,
  clearDatabase,
  closeTestDatabase,
} from "../packages/shared/src/test-utils/database";

const option = (name: string, fallback: string) =>
  process.argv.includes(name)
    ? process.argv[process.argv.indexOf(name) + 1]
    : fallback;
const input = option(
    "--input",
    fileURLToPath(
      new URL("./fixtures/search/corpus-and-key-v1.json", import.meta.url),
    ),
  ),
  output = option("--output", "/tmp/search-evaluation");
const bytes = await readFile(input),
  corpus = JSON.parse(bytes.toString("utf8")),
  corpusHash = createHash("sha256").update(bytes).digest("hex");
const queries: SearchEvaluationQuery[] = corpus.queries;
validateEvaluationSplit(queries);
if (!corpus.provenance?.createdBeforeResults)
  throw new Error("Evaluation labels must be frozen before outputs");
await mkdir(output, { recursive: true });
await writeFile(join(output, "input-sha256.txt"), corpusHash + "\n");
const split = option("--split", "development");
if (!["development", "heldout"].includes(split))
  throw new Error("Invalid evaluation split");
const developmentIds = new Set(
  queries
    .filter((query) => query.split === "development")
    .map((query) => query.id),
);
if (process.argv.includes("--judge-only")) {
  const recorded = JSON.parse(
      await readFile(join(output, "similarity-observations.json"), "utf8"),
    ),
    answered = JSON.parse(
      await readFile(join(output, "answer-observations.json"), "utf8"),
    );
  if (recorded.corpusHash !== corpusHash || answered.corpusHash !== corpusHash)
    throw new Error("Frozen corpus does not match recorded observations");
  const judgments: SearchGroundingJudgment[] = JSON.parse(
    await readFile(option("--judgments", ""), "utf8"),
  );
  const candidates = thresholdCandidates(
    recorded.observations.filter((observation: SearchSimilarityObservation) =>
      developmentIds.has(observation.queryId),
    ),
  );
  const threshold = chooseAskThreshold(
    queries,
    answered.answers,
    judgments,
    candidates,
  );
  const related = chooseRelatedThreshold(queries, recorded.observations);
  const relatedDevelopment = related === undefined ? null : semanticMetrics(
    queries, recorded.observations, related, "development",
  );
  const metrics = {
    corpusHash,
    policyActive: false,
    selectedAskThreshold: threshold ?? null,
    relatedDevelopment,
    development:
      threshold === undefined
        ? null
        : answerMetrics(
            queries,
            answered.answers,
            judgments,
            threshold,
            "development",
          ),
    heldout:
      threshold === undefined
        ? null
        : answerMetrics(
            queries,
            answered.answers,
            judgments,
            threshold,
            "heldout",
          ),
    activationHold:
      "Development recovery, complete observations and human ratings are required before freezing. Ratings bind to immutable claims; heldout uses only the frozen selection.",
  };
  if (threshold !== undefined && related !== undefined && relatedDevelopment?.pass)
    await writeFile(
      join(output, "frozen-policy-selection.json"),
      JSON.stringify(
        {
          corpusHash,
          embeddingModel: recorded.model,
          ragModel: answered.model,
          relatedThreshold: related,
          askThreshold: threshold,
          selectedAt: new Date().toISOString(),
        },
        null,
        2,
      ),
    );
  else
    await rm(join(output, "frozen-policy-selection.json"), { force: true });
  await writeFile(
    join(output, "human-rated-metrics.json"),
    JSON.stringify(metrics, null, 2),
  );
  console.log(JSON.stringify(metrics));
  process.exit(0);
}
const db = getTestDatabase(),
  owner = corpus.ownerId;
const realEmbeddings = new EmbeddingServiceImpl(),
  model = realEmbeddings.getModelId();
const cachePath = join(output, "embedding-cache.json");
let cache: Record<string, number[]> = {};
try {
  const previous = JSON.parse(await readFile(cachePath, "utf8"));
  if (previous.model === model && previous.corpusHash === corpusHash)
    cache = previous.values;
} catch {}
const memo: EmbeddingService = {
  getModelId: () => model,
  embedText: async (text) => (await memo.embedTextWithUsage(text)).value,
  embedTexts: async (texts) => (await memo.embedTextsWithUsage(texts)).value,
  embedTextsWithUsage: async (texts, options) => ({
    value: await Promise.all(
      texts.map(
        async (text) => (await memo.embedTextWithUsage(text, options)).value,
      ),
    ),
  }),
  embedTextWithUsage: async (text, options = {}) => {
    const key = createHash("sha256").update(text).digest("hex");
    if (cache[key]) return { value: cache[key] };
    const result = await realEmbeddings.embedTextWithUsage(text, {
      ...options,
      maxRetries: 0,
    });
    if (result.value.length !== 1536)
      throw new Error("Evaluation model dimension mismatch");
    cache[key] = Array.from(Float32Array.from(result.value));
    await writeFile(
      cachePath,
      JSON.stringify({ model, corpusHash, values: cache }),
    );
    return { ...result, value: cache[key] };
  },
};
const frozen =
  split === "heldout"
    ? JSON.parse(
        await readFile(join(output, "frozen-policy-selection.json"), "utf8"),
      )
    : undefined;
if (
  frozen &&
  (frozen.corpusHash !== corpusHash ||
    frozen.embeddingModel !== model ||
    frozen.ragModel !== (process.env.RAG_MODEL || "openai/gpt-4o-mini"))
)
  throw new Error("Frozen selection model or corpus mismatch");
try {
  await clearDatabase(db);
  for (const collection of corpus.collections)
    await db
      .insertInto("collections")
      .values({
        id: collection.id,
        user_id: owner,
        name: collection.name,
        parent_id: collection.parentId ?? null,
      })
      .execute();
  const repository = new BookmarkRepositoryImpl(db),
    chunks = new ContentChunkRepositoryImpl(db),
    chunking = new ChunkingServiceImpl();
  const documents = [...corpus.documents, ...corpus.controls];
  for (const document of documents) {
    await repository.create({
      id: document.id,
      user_id: owner,
      source_url: document.sourceUrl,
      title: document.title,
      user_note: document.note ?? null,
      is_archived: document.isArchived ?? false,
      read_at: document.isRead ? new Date(corpus.dateAnchor) : null,
      created_at: new Date(document.savedAt ?? corpus.dateAnchor),
      collection_id: document.collectionId ?? null,
      cosmic_tags: document.tags ?? null,
      is_private_link: document.isPrivateLink ?? false,
      processing_status: document.processingStatus ?? "completed",
    } as any);
    if (!document.body) continue;
    const article =
      document.origin === "pasted_article" ||
      document.origin === "extracted_article";
    await repository.insertScrapedUrlContents(document.id, {
      title: document.title,
      content: document.body,
      metadata: article
        ? {
            extraction: {
              provider:
                document.origin === "pasted_article" ? "user_paste" : "direct",
              status: "complete",
            },
          }
        : {},
    } as any);
    const source = await db
      .selectFrom("scraped_url_contents")
      .selectAll()
      .where("bookmark_id", "=", document.id)
      .executeTakeFirstOrThrow();
    const pieces = chunking.chunkHtml(document.body),
      generation = await chunks.stageTextGeneration(
        source.id,
        source.search_text!,
        pieces,
        source.search_source_version,
        owner,
      );
    for (let index = 0; index < generation.chunkIds.length; index++)
      await chunks.updateTextChunkEmbedding(
        generation.chunkIds[index],
        (
          await memo.embedTextWithUsage(pieces[index].content, {
            signal: AbortSignal.timeout(30000),
          })
        ).value,
        model,
      );
    if (generation.chunkIds.length)
      await chunks.publishTextGeneration(
        source.id,
        generation.sourceVersion,
        generation.generation,
        model,
        generation.chunkIds.length,
        owner,
      );
    await db
      .transaction()
      .execute((trx) => rebuildSearchProjection(trx, document.id));
    console.log(`Indexed fixture ${document.id}`);
  }
  let observations: SearchSimilarityObservation[] = [];
  try {
    const previous = JSON.parse(
      await readFile(join(output, "similarity-observations.json"), "utf8"),
    );
    if (previous.corpusHash !== corpusHash || previous.model !== model)
      throw new Error("Observation model or corpus mismatch");
    observations = previous.observations;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  for (const query of queries.filter((query) => query.split === split)) {
    const scope = query.intent.scope,
      descendants = new Set<string>();
    if (scope.collectionId) {
      descendants.add(scope.collectionId);
      for (let changed = true; changed; ) {
        changed = false;
        for (const collection of corpus.collections)
          if (
            collection.parentId &&
            descendants.has(collection.parentId) &&
            !descendants.has(collection.id)
          ) {
            descendants.add(collection.id);
            changed = true;
          }
      }
    }
    const anchor = Date.parse(corpus.dateAnchor),
      days = { week: 7, month: 30, year: 365 };
    const eligible = documents.filter(
      (document) =>
        (!scope.collectionId || descendants.has(document.collectionId)) &&
        (!scope.tag ||
          (document.tags ?? [])
            .map((tag: string) => tag.normalize("NFC").toLowerCase())
            .includes(scope.tag.normalize("NFC").toLowerCase())) &&
        (scope.archive === "all" ||
          Boolean(document.isArchived) === (scope.archive === "archived")) &&
        (scope.readStatus === "all" ||
          Boolean(document.isRead) === (scope.readStatus === "read")) &&
        (scope.dateRange === "any" ||
          Date.parse(document.savedAt ?? corpus.dateAnchor) >=
            anchor - days[scope.dateRange as keyof typeof days] * 86400000),
    );
    const vector = (
      await memo.embedTextWithUsage(query.intent.query, {
        signal: AbortSignal.timeout(30000),
      })
    ).value;
    const result = eligible.length
      ? await sql<{
          bookmark_id: string;
          similarity: number;
          original_article: boolean;
        }>`select b.id as bookmark_id,max(1-(t.embedding <=> ${`[${vector.join(",")}]`}::vector)) as similarity,
      s.search_origin in ('pasted_article','extracted_article') as original_article
      from bookmarks b join scraped_url_contents s on s.bookmark_id=b.id join content_chunks c on c.scraped_content_id=s.id join text_chunks t on t.chunk_id=c.id
      where b.user_id=${owner} and b.id=any(${eligible.map((document) => document.id)}::uuid[]) and c.source_version=s.search_source_version and c.generation=s.active_chunk_generation
      and t.embedding_model=${model} and t.embedding is not null and t.content=substring(s.search_text from c.start_position+1 for c.end_position-c.start_position)
      group by b.id,b.created_at,s.search_origin,b.is_private_link order by similarity desc,b.created_at desc,b.id asc`.execute(
          db,
        )
      : { rows: [] };
    observations = observations.filter(
      (observation) => observation.queryId !== query.id,
    );
    observations.push({
      queryId: query.id,
      hits: result.rows.map((row) => ({
        bookmarkId: row.bookmark_id,
        similarity: row.similarity,
        originalArticle: row.original_article,
      })),
    });
    await writeFile(
      join(output, "similarity-observations.json"),
      JSON.stringify({ corpusHash, model, observations }, null, 2),
    );
    console.log(`Measured fixture query ${query.id}`);
  }
  const development = observations.filter((observation) =>
    developmentIds.has(observation.queryId),
  );
  const candidates = thresholdCandidates(development);
  const related =
    frozen?.relatedThreshold ?? chooseRelatedThreshold(queries, observations);
  const requested = option("--candidates", "");
  const selectedCandidates =
    split === "heldout"
      ? [frozen.askThreshold]
      : requested
        ? requested.split(",").map(Number)
        : [];
  if (
    selectedCandidates.length > 2 ||
    selectedCandidates.some(
      (threshold: number) =>
        !Number.isFinite(threshold) || !candidates.includes(threshold),
    )
  )
    throw new Error(
      "Supply at most two observed development candidate thresholds per run",
    );
  let answers: SearchAnswerObservation[] = [],
    reviewBundle: any[] = [];
  try {
    const previous = JSON.parse(
      await readFile(join(output, "answer-observations.json"), "utf8"),
    );
    if (
      previous.corpusHash !== corpusHash ||
      previous.model !== (process.env.RAG_MODEL || "openai/gpt-4o-mini")
    )
      throw new Error("Answer model or corpus mismatch");
    answers = previous.answers;
    reviewBundle = JSON.parse(
      await readFile(join(output, "human-review-bundle.json"), "utf8"),
    ).queries;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }
  await writeFile(
    join(output, "development-candidates.json"),
    JSON.stringify(
      {
        corpusHash,
        candidates,
        relatedThreshold: related ?? null,
        mode: "Exploratory bounded observations. No Ask threshold selected until complete development model outcomes and human judgments pass.",
      },
      null,
      2,
    ),
  );
  for (const askCandidate of selectedCandidates) {
    const controls: SearchV2Controls = {
      enabled: true,
      askEnabled: true,
      policy: {
        id: "unactivated-evaluation-candidate",
        active: true,
        embeddingModel: model,
        ragModel: process.env.RAG_MODEL || "openai/gpt-4o-mini",
        normalization: "nfc-lowercase-v1",
        dimension: 1536,
        corpusHash,
        relatedThreshold: related ?? 1,
        askThreshold: askCandidate,
      },
      tokens: new SearchTokenCodec(
        "eval",
        new Map([["eval", Buffer.alloc(32, 1)]]),
      ),
    };
    const service = new SearchV2Service(
      db,
      memo,
      new AI(),
      controls,
      process.env.DATABASE_URL!,
    );
    for (const query of queries.filter((query) => query.split === split)) {
      if (
        answers.some(
          (answer) =>
            answer.queryId === query.id && answer.threshold === askCandidate,
        )
      )
        continue;
      const revision = (await db
        .selectFrom("search_owner_revisions")
        .select("revision")
        .where("user_id", "=", owner)
        .executeTakeFirst())!.revision;
      let text = "",
        outcome: SearchAnswerObservation["outcome"] = "error",
        sources: unknown[] = [];
      const events = [];
      try {
        for await (const event of service.ask(
          owner,
          {
            intent: query.intent,
            runId: randomUUID(),
            dateAnchor: new Date(corpus.dateAnchor),
            ownerRevision: String(revision),
          },
          AbortSignal.timeout(60000),
        )) {
          events.push(event);
          if (event.event === "sources") sources = event.sources;
          if (event.event === "delta") text += event.text;
          if (event.event === "done") outcome = event.outcome;
        }
      } catch (error) {
        events.push({
          event: "failure",
          code: error instanceof Error ? error.name : "unknown",
        });
      }
      const numbers = new Set(
        (sources as { number: number }[]).map((source) => source.number),
      );
      const sentences = text
        ? new SearchClaimBuffer(numbers).push(text, true).sentences
        : [];
      const claims = sentences.map((sentence, index) => ({
        index,
        text: sentence,
        sourceNumbers: Array.from(sentence.matchAll(/\[(\d+)\]/g), (citation) =>
          Number(citation[1]),
        ),
        hash: createHash("sha256")
          .update(JSON.stringify({ text: sentence, sources }))
          .digest("hex"),
      }));
      answers.push({
        queryId: query.id,
        threshold: askCandidate,
        outcome,
        text,
        claims,
      });
      reviewBundle.push({
        queryId: query.id,
        intent: query.intent,
        expectedAnswerFragment: query.expectedAnswerFragment,
        expectsAbstention: query.expectsAbstention,
        threshold: askCandidate,
        outcome,
        claims,
        sources,
        events,
        judgments: [],
      });
      await writeFile(
        join(output, "answer-observations.json"),
        JSON.stringify(
          { corpusHash, model: controls.policy.ragModel, answers },
          null,
          2,
        ),
      );
      await writeFile(
        join(output, "human-review-bundle.json"),
        JSON.stringify(
          {
            corpusHash,
            provenance: corpus.provenance,
            unjudged: true,
            queries: reviewBundle,
          },
          null,
          2,
        ),
      );
      console.log(`Answered fixture query ${query.id}: ${outcome}`);
    }
  }
  const judgmentsPath = option("--judgments", ""),
    judgments: SearchGroundingJudgment[] = judgmentsPath
      ? JSON.parse(await readFile(judgmentsPath, "utf8"))
      : [];
  const selected = chooseAskThreshold(queries, answers, judgments, candidates);
  const metrics = {
    corpusHash,
    provenance: corpus.provenance,
    policyActive: false,
    split,
    relatedThreshold: related ?? null,
    relatedDevelopment:
      related === undefined
        ? null
        : semanticMetrics(queries, observations, related, "development"),
    relatedHeldout:
      split === "heldout" && related !== undefined
        ? semanticMetrics(queries, observations, related, "heldout")
        : null,
    observedAskCandidates: selectedCandidates,
    selectedAskThreshold: selected ?? null,
    mode: "Exploratory candidate observations until human-only development selection is frozen",
    activationHold:
      "Runtime policy remains inactive. Missing human judgments/candidate observations and physical/proxy gates are not waived.",
  };
  await writeFile(
    join(output, "metrics.json"),
    JSON.stringify(metrics, null, 2),
  );
  console.log(JSON.stringify(metrics));
} finally {
  await closeTestDatabase();
}
