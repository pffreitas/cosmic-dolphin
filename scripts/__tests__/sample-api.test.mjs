import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, beforeEach, test } from "node:test";
import { createSampleApi, overrideExpoEnv } from "../sample-api.mjs";

const server = createSampleApi();
let base;
before(async () => {
  await new Promise((ready) => server.listen(0, "127.0.0.1", ready));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

const call = async (method, path, body) => {
  const response = await fetch(`${base}${path}`, { method, body: body && JSON.stringify(body) });
  const text = await response.text();
  return { status: response.status, body: text ? JSON.parse(text) : undefined };
};
const get = async (path) => (await call("GET", path)).body;
beforeEach(() => call("POST", "/__sample", { state: "full" }));

test("any email and password sign in, as a reader the API also knows", async () => {
  const { body: session } = await call("POST", "/auth/v1/token?grant_type=password", { email: "a", password: "b" });
  const claims = JSON.parse(Buffer.from(session.access_token.split(".")[1], "base64url"));
  assert.ok(claims.exp * 1000 > Date.now());
  assert.equal(claims.sub, (await get("/api/v1/profile")).id);
});

test("the /api/v1 prefix is optional", async () => {
  assert.deepEqual(await get("/api/v1/bookmarks/counts"), await get("/bookmarks/counts"));
});

test("counts agree with the lists they describe", async () => {
  const counts = await get("/bookmarks/counts");
  for (const [scope, key] of [["active", "all"], ["inbox", "inbox"], ["archive", "archived"]]) {
    assert.equal((await get(`/bookmarks?scope=${scope}&limit=100`)).bookmarks.length, counts[key], key);
  }
  for (const { collectionId, count } of counts.collections) {
    assert.equal((await get(`/bookmarks?collection_id=${collectionId}&limit=100`)).bookmarks.length, count, collectionId);
  }
});

test("a list hands out every save once across its pages", async () => {
  const seen = [];
  let cursor = "";
  do {
    const page = await get(`/bookmarks?limit=3${cursor && `&cursor=${cursor}`}`);
    seen.push(...page.bookmarks.map((b) => b.id));
    cursor = page.nextCursor ?? "";
  } while (cursor);
  assert.equal(new Set(seen).size, seen.length);
  assert.equal(seen.length, (await get("/bookmarks/counts")).all);
});

test("moving, archiving and deleting a save changes what is read next", async () => {
  await call("PATCH", "/bookmarks/s-button/collection", { collectionId: "t-math" });
  assert.deepEqual((await get("/bookmarks/s-button")).collectionPath.map((t) => t.name), ["Science", "Mathematics"]);
  const { all, archived } = await get("/bookmarks/counts");
  await call("PATCH", "/bookmarks/s-button", { isArchived: true });
  const after = await get("/bookmarks/counts");
  assert.deepEqual([after.all, after.archived], [all - 1, archived + 1]);
  assert.equal((await call("DELETE", "/bookmarks/s-button")).status, 200);
  assert.equal((await call("GET", "/bookmarks/s-button")).status, 404);
});

test("a new link is being read first, and the same link twice is one save", async () => {
  const first = await call("POST", "/bookmarks", { source_url: "https://new.example/a" });
  assert.equal(first.body.bookmark.processingStatus, "processing");
  const second = await call("POST", "/bookmarks", { source_url: "https://new.example/a" });
  assert.equal(second.body.alreadySaved, true);
  assert.equal(second.body.bookmark.id, first.body.bookmark.id);
});

test("a new save reads the field names the apps send, and refuses one without an address", async () => {
  const { body } = await call("POST", "/bookmarks", { source_url: "https://bank.example/a", is_private_link: true, user_note: "Rent" });
  assert.deepEqual([body.bookmark.sourceUrl, body.bookmark.isPrivateLink, body.bookmark.userNote], ["https://bank.example/a", true, "Rent"]);
  assert.equal((await call("POST", "/bookmarks", { sourceUrl: "https://bank.example/b" })).status, 400);
});

test("a match opens the same passage it showed", async () => {
  const { body } = await call("POST", "/search/v2/query", { intent: { query: "the", scope: {} } });
  assert.ok(new Set(body.hits.map((hit) => hit.evidence.field)).size > 1);
  for (const { bookmarkId, evidence } of body.hits) {
    const { body: shown } = await call("POST", "/search/v2/evidence", { evidenceToken: evidence.evidenceToken });
    assert.deepEqual([shown.bookmarkId, shown.evidence.field, shown.evidence.text], [bookmarkId, evidence.field, evidence.text]);
  }
});

test("the control address empties the library, breaks one route and slows it", async () => {
  await call("POST", "/__sample", { state: "empty" });
  assert.deepEqual((await get("/bookmarks/feed")).items, []);
  await call("POST", "/__sample", { state: "full", fail: "^GET /bookmarks/feed", delayMs: 60 });
  const start = Date.now();
  assert.equal((await call("GET", "/bookmarks/feed")).status, 500);
  assert.ok(Date.now() - start >= 55);
  assert.equal((await call("GET", "/bookmarks/counts")).status, 200);
});

test("an answer streams its sources before the text that names them", async () => {
  const intent = { query: "tide", scope: { readStatus: "all", dateRange: "any", archive: "active" } };
  const response = await fetch(`${base}/search/v2/ask`, { method: "POST", body: JSON.stringify({ intent, runId: "r", dateAnchor: new Date(), ownerRevision: "1" }) });
  const events = (await response.text()).trim().split("\n\n").map((frame) => JSON.parse(frame.split("\ndata: ")[1]));
  assert.deepEqual(events.map((e) => e.sequence), events.map((_, i) => i));
  assert.deepEqual([...new Set(events.map((e) => e.event))], ["start", "sources", "delta", "done"]);
  const numbers = events[1].sources.map((s) => s.number);
  assert.ok(numbers.length);
  assert.deepEqual(events.at(-1).usedSourceNumbers, numbers);
});

test("an address it does not have says so", async () => {
  const { status, body } = await call("GET", "/nothing-here");
  assert.equal(status, 404);
  assert.match(body.error, /no GET \/nothing-here/);
});

test("the mobile app is kept off hosted data by the env file Expo ranks highest", () => {
  const directory = mkdtempSync(join(tmpdir(), "sample-env-"));
  const path = join(directory, ".env.development.local");
  try {
    const restore = overrideExpoEnv(directory, { EXPO_PUBLIC_API_URL: "http://127.0.0.1:1" });
    assert.match(readFileSync(path, "utf8"), /^EXPO_PUBLIC_API_URL=http:\/\/127\.0\.0\.1:1$/m);
    // A run that was killed leaves the file. The next one replaces it.
    overrideExpoEnv(directory, { EXPO_PUBLIC_API_URL: "http://127.0.0.1:2" });
    assert.match(readFileSync(path, "utf8"), /127\.0\.0\.1:2/);
    restore();
    assert.equal(existsSync(path), false);

    writeFileSync(path, "EXPO_PUBLIC_API_URL=https://mine.example\n");
    assert.throws(() => overrideExpoEnv(directory, {}), /Move it away/);
    assert.match(readFileSync(path, "utf8"), /mine\.example/);
  } finally {
    rmSync(directory, { recursive: true });
  }
});
