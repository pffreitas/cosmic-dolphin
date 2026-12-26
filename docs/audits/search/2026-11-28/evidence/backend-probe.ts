import { SearchServiceImpl } from "../../../../../packages/shared/src/services/search.service.ts";

const user = "audit-owner";
const rawRow = (id: string, collection: string | null = null) => ({
  id, source_url: "https://example.com/" + id, title: id, user_id: user,
  is_archived: false, is_private_link: false, is_public: false,
  processing_status: "completed", created_at: new Date(), updated_at: new Date(),
  collection_id: collection, cosmic_tags: [], read_at: null,
});
const embedding = { embedText: async () => [0.1] } as any;
const ai = { getModel: () => { throw new Error("No model calls in audit"); } } as any;
const bothFail = new SearchServiceImpl({
  fullTextSearch: async () => { throw new Error("audit full text failure"); },
  vectorSearch: async () => { throw new Error("audit vector failure"); },
} as any, embedding, ai);
console.log(JSON.stringify({ probe: "both retrieval arms fail", returned: await bothFail.hybridSearch(user, "audit") }));

const candidates = Array.from({length: 120}, (_, i) => rawRow("other-" + i, "other"));
candidates.push(rawRow("real-filtered-match", "wanted"));
const filtered = new SearchServiceImpl({
  fullTextSearch: async (_u: string, _q: string, options: any) => candidates.slice(0, options.limit).map(bookmark => ({bookmark, score: 1})),
  vectorSearch: async () => [],
} as any, embedding, ai);
console.log(JSON.stringify({probe: "matching save at rank121, collection filter, limit20", returned: await filtered.hybridSearch(user, "audit", {collectionId: "wanted", limit: 20})}));

const lowSimilarity = new SearchServiceImpl({
  fullTextSearch: async () => [],
  vectorSearch: async () => [{bookmark: rawRow("unrelated"), score: -0.5, matchedChunk: "No relevant match"}],
} as any, embedding, ai);
console.log(JSON.stringify({probe: "negative similarity candidate", returned: (await lowSimilarity.hybridSearch(user, "audit")).map(r => ({id: r.bookmark.id, score: r.score, match: r.match}))}));
