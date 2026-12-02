import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { AI } from "../packages/shared/src/ai";
import { buildSummarisePrompt } from "../packages/shared/src/services/bookmark.processor.prompt";
import { BOOKMARK_MODEL_IDS, summaryProviderOptions } from "../packages/shared/src/services/bookmark.model-ids";
import { SUMMARY_SCHEMA, BRIEF_ONLY_SCHEMA } from "../packages/shared/src/services/bookmark.summary";
import { SupadataTranscriptProvider } from "../packages/shared/src/services/extraction-providers";

const key = process.env.SUPADATA_API_KEY_FILE
  ? (await readFile(process.env.SUPADATA_API_KEY_FILE, "utf8")).trim()
  : process.env.SUPADATA_API_KEY;
assert(key && process.env.OPENROUTER_API_KEY, "Supadata and OpenRouter credentials are required");

let check = "reported-video-english-captions";
try {
  const transcript = await new SupadataTranscriptProvider(key, "native").fetchTranscript(
    "https://www.youtube.com/watch?v=Efq3zvodO_w",
  );
  assert(transcript.status === "complete", "Caption retrieval is pending");
  assert.match(transcript.language ?? "", /^en(?:-|$)/);
  assert.match(transcript.text, /P\s*(?:versus|vs\.?)\s*NP/i);
  console.log(JSON.stringify({ check: "reported-video-english-captions", passed: true, provider: transcript.provider, language: transcript.language }));

  const cachedArabic = "تشرح المحاضرة الفرق بين التحقق من حل مسألة وإيجاد الحل. يمكن التحقق من بعض الحلول بسرعة، لكن إيجادها قد يكون صعباً. لم يثبت الباحثون أن P تساوي NP أو أنها تختلف عنها. لا تدعي المحاضرة حل هذه المسألة المفتوحة.";
  const ai = new AI();
  const session = await ai.newSession("verify-summary-language");
  for (const kind of ["youtube", "link_post"] as const) {
    for (const briefOnly of [false, true]) {
      check = `${kind}-${briefOnly ? "brief" : "full"}-english-summary`;
      const prompt = buildSummarisePrompt({
        content: cachedArabic,
        sourceUrl: "https://example.com/language-fixture",
        title: "التحقق من الحلول وإيجادها",
        truncated: false,
        kind,
        briefOnly,
        ...(kind === "link_post" ? { linked: { url: "https://example.com/article", status: "used" as const } } : {}),
      });
      const result = await ai.generateObjectWithUsage({
        sessionID: session.sessionID,
        modelId: BOOKMARK_MODEL_IDS.large,
        prompt,
        schema: briefOnly ? BRIEF_ONLY_SCHEMA : SUMMARY_SCHEMA,
        providerOptions: summaryProviderOptions(BOOKMARK_MODEL_IDS.large),
        maxOutputTokens: 2000,
        signal: AbortSignal.timeout(90_000),
      });
      const record = result.value;
      assert.equal(record.contentStatus, "ok");
      assert(record.title.trim() && record.brief.trim() && record.keyPoints.length);
      const prose = JSON.stringify(record);
      assert(!/\p{Script=Arabic}/u.test(prose), "Generated fields still contain Arabic");
      assert.match(prose, /\b(?:verif\w*|check\w*)\b/i);
      assert.match(prose, /\b(?:open|unresolved|unsolved|unproven|not (?:yet )?proven|has not been proven)\b/i);
      console.log(JSON.stringify({ check: "cached-arabic-source-english-summary", kind, briefOnly, model: BOOKMARK_MODEL_IDS.large, passed: true, title: record.title, brief: record.brief, keyPoints: record.keyPoints }));
    }
  }
} catch (error) {
  console.error(JSON.stringify({ check, passed: false, error: error instanceof assert.AssertionError ? `assertion-${error.operator}` : "provider-or-transport" }));
  process.exitCode = 1;
}
