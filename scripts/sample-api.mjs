/**
 * A stand-in for the backend and for sign-in, with made-up data, so a screen can
 * be opened and used with no account, no database and no network.
 *
 *   bun run sample:api      the server alone, on http://127.0.0.1:9780
 *   bun run sample:web      the server and the web app, pointed at it
 *   bun run sample:mobile   the server and Expo, pointed at it
 *
 * Both apps can run at once; the second one joins the server the first started.
 * Any email and password sign in. Writes change the copy in memory and are gone
 * when the server stops. To see an error, a wait or an empty library, send
 *   curl -X POST http://127.0.0.1:9780/__sample -d '{"state":"empty"}'
 * with any of `state` (full or empty), `fail` (a pattern matched against
 * "GET /bookmarks/feed", or null) and `delayMs`.
 *
 * It answers in the shapes of packages/apispec, but it is not the API. It checks
 * no permissions, and passing against it proves nothing about the real backend.
 */
import { createServer } from "node:http";
import { spawn } from "node:child_process";
import { existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { actor as findActor, emptyLibrary, library, READER } from "./fixtures/sample-api.mjs";

const ROOT = join(import.meta.dirname, "..");
const IMAGES = join(ROOT, "apps/web/public/reading");
const HOST = "127.0.0.1";
const PROCESSING_MS = 6_000;

class NotFound extends Error {}
class BadRequest extends Error {}
const orMissing = (value) => {
  if (value === undefined || value === null) throw new NotFound();
  return value;
};
const omit = (object, ...keys) => Object.fromEntries(Object.entries(object).filter(([k]) => !keys.includes(k)));
const now = () => new Date().toISOString();
const newId = (prefix) => `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
const domainOf = (url) => new URL(url).hostname.replace(/^www\./, "");

function signIn() {
  const seconds = Math.floor(Date.now() / 1000);
  const user = {
    id: READER.id, aud: "authenticated", role: "authenticated", email: READER.email,
    user_metadata: { full_name: READER.name }, app_metadata: { provider: "email" }, identities: [],
    created_at: "2026-01-01T00:00:00Z",
  };
  const part = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const claims = { sub: user.id, email: user.email, role: user.role, session_id: "sample", iat: seconds, exp: seconds + 86_400 };
  return {
    access_token: `${part({ alg: "HS256", typ: "JWT" })}.${part(claims)}.sample`,
    refresh_token: "sample", token_type: "bearer", expires_in: 86_400, expires_at: seconds + 86_400, user,
  };
}

/** Reads over the library. Everything the routes below need to know about it. */
function views(db) {
  const save = (id) => orMissing(db.saves.find((s) => s.bookmark.id === id));
  const topicPath = (id) => {
    const topic = db.topics.find((t) => t.id === id);
    return topic ? [...topicPath(topic.parentId), { id: topic.id, name: topic.name }] : [];
  };
  const inTopic = (b, id) => topicPath(b.collectionId).some((t) => t.id === id);
  const wire = (s) => {
    settle(s.bookmark);
    return { ...s.bookmark, collectionPath: topicPath(s.bookmark.collectionId) };
  };
  const settle = (b) => {
    if (!b.settlesAt || Date.now() < b.settlesAt) return;
    delete b.settlesAt;
    Object.assign(b, {
      processingStatus: "completed", processingCompletedAt: now(), processingFailureCode: undefined,
      title: b.title ?? `A page from ${domainOf(b.sourceUrl)}`,
      ...(!b.isPrivateLink && {
        cosmicBriefSummary: b.cosmicBriefSummary ?? "The sample server made up this summary. It did not read the page.",
        cosmicKeyPoints: b.cosmicKeyPoints ?? ["This save came from you.", "Its text came from the sample server."],
      }),
    });
  };
  const mine = () => db.saves.filter((s) => s.bookmark.userId === READER.id);
  const active = () => mine().filter((s) => !s.bookmark.isArchived);
  const publicOnly = (s) => omit(wire(s), "userNote", "laterUntil", "processingFailureCode", "processingError");
  const feedItem = (s) => {
    const own = s.bookmark.userId === READER.id;
    const pending = ["idle", "processing"].includes(wire(s).processingStatus);
    return {
      type: pending ? "pending" : (s.kind ?? (own ? "own_save" : "followed_save")),
      bookmark: wire(s), actor: own ? undefined : findActor(s.bookmark.userId),
      rankingReason: s.reason, lead: s.lead, image: s.image,
    };
  };
  const digest = (id) => {
    const found = orMissing(db.digests.find((d) => d.id === id));
    const sources = found.sources.flatMap((source) => {
      const b = db.saves.find((s) => s.bookmark.id === source)?.bookmark;
      return b ? [{ bookmarkId: b.id, title: b.title, url: b.sourceUrl, domain: domainOf(b.sourceUrl) }] : [];
    });
    return { ...found, sources };
  };
  const comment = (c) => ({
    ...omit(c, "authorId"), author: c.isDeleted ? undefined : findActor(c.authorId),
    isOwn: c.authorId === "me", canEdit: c.authorId === "me" && !c.isDeleted,
  });
  const comments = (id) => db.comments.filter((c) => c.bookmarkId === id).map(comment);
  const person = (handle) => {
    if (handle === db.profile.handle) {
      return { ...findActor("me"), joinedAt: db.profile.createdAt, isSelf: true,
        counts: { followers: 38, following: db.people.filter((p) => p.followed).length, publicSaves: mine().filter((s) => s.bookmark.isPublic).length, collections: db.topics.length } };
    }
    const p = orMissing(db.people.find((x) => x.handle === handle));
    return { ...findActor(p.id), joinedAt: db.profile.createdAt, isSelf: false, isFollowedByViewer: p.followed, followsViewer: p.id === "p-iris", isBlockedByViewer: p.blocked ?? false,
      counts: { followers: p.followers, following: 61, publicSaves: p.saves, collections: 3 } };
  };
  const savedBy = (handle) => {
    const { id } = person(handle);
    return db.saves.filter((s) => s.bookmark.userId === id && s.bookmark.isPublic).map(publicOnly);
  };
  return { save, wire, mine, active, inTopic, publicOnly, feedItem, digest, comment, comments, person, savedBy };
}

function page(items, query, key = "cursor") {
  const start = Number(query.get(key) ?? 0) || 0;
  const size = Number(query.get("limit") ?? 20) || 20;
  const next = start + size;
  return { items: items.slice(start, next), nextCursor: next < items.length ? String(next) : undefined };
}

/* ---- Search ------------------------------------------------------------- */

const COVERAGE = { literal: "ok", semantic: "ok", unembeddedSaves: 0, status: "complete" };
const WEEK = 7 * 86_400_000;
const WINDOW = { week: WEEK, month: 31 * 86_400_000, year: 366 * 86_400_000 };

/** Where a match can be: the field, who wrote it, and its text. */
const EVIDENCE = [
  ["title", "metadata", (b) => b.title],
  ["generated_summary", "generated", (b) => b.cosmicBriefSummary],
  ["tags", "metadata", (b) => b.cosmicTags.join(", ")],
];

function findSaves(view, { query, scope }) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = [];
  for (const s of view.mine()) {
    const b = view.wire(s);
    if (scope.archive === "active" && b.isArchived) continue;
    if (scope.archive === "archived" && !b.isArchived) continue;
    if (scope.readStatus === "read" && !b.isRead) continue;
    if (scope.readStatus === "unread" && b.isRead) continue;
    if (scope.collectionId && !view.inTopic(b, scope.collectionId)) continue;
    if (scope.tag && !b.cosmicTags.includes(scope.tag)) continue;
    if (WINDOW[scope.dateRange] && Date.now() - Date.parse(b.createdAt) > WINDOW[scope.dateRange]) continue;
    const places = EVIDENCE.map(([field, origin, read]) => [field, origin, read(b)]);
    const place = places.find(([, , text]) => text && words.some((w) => text.toLowerCase().includes(w)));
    if (words.length && !place) continue;
    const [field, origin, text] = place ?? places[0];
    const word = words.find((w) => text?.toLowerCase().includes(w));
    const start = word ? text.toLowerCase().indexOf(word) : 0;
    hits.push({
      bookmarkId: b.id, title: b.title ?? domainOf(b.sourceUrl), sourceUrl: b.sourceUrl, domain: domainOf(b.sourceUrl),
      savedAt: b.createdAt, updatedAt: b.updatedAt, collectionPath: b.collectionPath, tags: b.cosmicTags,
      isRead: b.isRead, isArchived: b.isArchived, isPrivateLink: b.isPrivateLink, processingStatus: b.processingStatus,
      readingTimeMinutes: b.metadata?.readingTime, match: "literal", displayTruncated: [],
      evidence: { field, origin, text: text ?? "", ranges: word ? [{ start, end: start + word.length }] : [], sourceVersion: "1", evidenceToken: `${b.id}:${field}` },
    });
  }
  return hits;
}

/** The answer stream. Clients check it strictly: start, sources, text, done. */
function answer(db, view, { intent, runId, dateAnchor, ownerRevision }) {
  const sources = findSaves(view, intent).filter((h) => db.content[h.bookmarkId]).slice(0, 3).map((h, i) => ({
    number: i + 1, bookmarkId: h.bookmarkId, title: h.title, domain: h.domain,
    passages: [{ field: "article", origin: "extracted_article", text: db.content[h.bookmarkId].blocks[2].text, ranges: [], sourceVersion: "1", evidenceToken: `${h.bookmarkId}:article` }],
  }));
  const text = sources.map((s) => `${view.save(s.bookmarkId).bookmark.cosmicBriefSummary} [${s.number}] `);
  const events = [
    { event: "start", intent, dateAnchor, ownerRevision, policyVersion: "sample", coverage: COVERAGE },
    { event: "sources", sources },
    ...text.map((t) => ({ event: "delta", text: t })),
    { event: "done", outcome: sources.length ? "answered" : "abstained", reason: sources.length ? undefined : "no_sources", usedSourceNumbers: sources.map((s) => s.number) },
  ];
  return { stream: events.map((e, sequence) => ({ ...e, runId, sequence })) };
}

/* ---- Routes ------------------------------------------------------------- */

const edit = (target, changes) => Object.assign(target, changes, { updatedAt: now() });
const setLike = (target, liked) => {
  if (target.isLikedByCurrentUser !== liked) target.likeCount += liked ? 1 : -1;
  target.isLikedByCurrentUser = liked;
  return { likeCount: target.likeCount, isLikedByCurrentUser: liked };
};
const setRead = (view, id, isRead) => {
  const s = view.save(id);
  edit(s.bookmark, { isRead, readAt: isRead ? now() : undefined });
  return view.wire(s);
};
const setPublic = (target, isPublic, url) => {
  target.isPublic = isPublic;
  return { isPublic, shareUrl: url };
};
const setFollow = (db, handle, followed) => {
  const p = orMissing(db.people.find((x) => x.handle === handle));
  if (p.followed !== followed) p.followers += followed ? 1 : -1;
  p.followed = followed;
  return { following: followed, followerCount: p.followers };
};
const setBlock = (db, handle, blocked) => {
  orMissing(db.people.find((x) => x.handle === handle)).blocked = blocked;
  return { blocked };
};
const dropFrom = (list, id) => {
  const at = list.findIndex((x) => (x.bookmark ?? x).id === id);
  if (at < 0) throw new NotFound();
  list.splice(at, 1);
  return { message: "Deleted" };
};
/** A new save is the one request whose field names are in snake case. */
const createSave = (db, view, body) => {
  const sourceUrl = body.source_url;
  if (!sourceUrl) throw new BadRequest("source_url is required");
  const existing = view.mine().find((s) => s.bookmark.sourceUrl === sourceUrl);
  if (existing) return { bookmark: view.wire(existing), message: "Already saved", alreadySaved: true };
  const s = {
    bookmark: {
      id: newId("s"), userId: READER.id, sourceUrl, title: body.title, createdAt: now(), updatedAt: now(),
      collectionId: body.collection_id, userNote: body.user_note, laterUntil: body.later_until, isPrivateLink: body.is_private_link ?? false,
      cosmicTags: body.tags ?? [], isArchived: false, isRead: false, isPublic: false, likeCount: 0, commentCount: 0, isLikedByCurrentUser: false,
      metadata: {}, processingStatus: "processing", processingStartedAt: now(), settlesAt: Date.now() + PROCESSING_MS,
    },
  };
  db.saves.unshift(s);
  return { bookmark: view.wire(s), message: "Saved" };
};

/** `[method and path, handler, status]`. A `:name` segment arrives as `params.name`. First match wins. */
const ROUTES = [
  ["POST /auth/v1/token", () => signIn()],
  ["POST /auth/v1/signup", () => signIn()],
  ["POST /auth/v1/otp", () => ({})],
  ["GET /auth/v1/user", () => signIn().user],
  ["PUT /auth/v1/user", () => signIn().user],
  ["POST /auth/v1/logout", () => ({})],
  ["POST /auth/v1/recover", () => ({})],

  ["GET /bookmarks", ({ view, query }) => {
    const scope = query.get("scope");
    const read = query.get("read_status");
    const topic = query.get("collection_id");
    const list = (scope === "archive" ? view.mine().filter((s) => s.bookmark.isArchived) : view.active())
      .map(view.wire)
      .filter((b) => (scope !== "inbox" || !b.collectionId) && (!topic || view.inTopic(b, topic)))
      .filter((b) => (read !== "read" || b.isRead) && (read !== "unread" || !b.isRead))
      .sort((a, b) => (query.get("sort") === "oldest" ? 1 : -1) * a.createdAt.localeCompare(b.createdAt));
    const { items, nextCursor } = page(list, query, query.has("offset") ? "offset" : "cursor");
    return { bookmarks: items, nextCursor };
  }],
  ["POST /bookmarks", ({ db, view, body }) => createSave(db, view, body)],
  ["GET /bookmarks/counts", ({ db, view }) => {
    const list = view.active().map(view.wire);
    return {
      all: list.length, inbox: list.filter((b) => !b.collectionId).length, unread: list.filter((b) => !b.isRead).length,
      archived: view.mine().length - list.length,
      collections: db.topics.map((t) => ({ collectionId: t.id, count: list.filter((b) => view.inTopic(b, t.id)).length })),
    };
  }],
  ["GET /bookmarks/continue-reading", ({ view }) => ({
    items: view.active().filter((s) => s.progress > 0 && s.progress < 100).map((s) => ({
      bookmark: view.wire(s), lead: s.lead, image: s.image,
      progress: { bookmarkId: s.bookmark.id, percent: s.progress, updatedAt: s.bookmark.updatedAt },
    })),
  })],
  ["GET /bookmarks/feed", ({ db, view, query }) => {
    const scope = query.get("scope") ?? "for_you";
    const others = db.saves.filter((s) => db.people.some((p) => p.id === s.bookmark.userId && p.followed));
    const lists = {
      following: others.map(view.feedItem),
      unread: view.active().filter((s) => !s.bookmark.isRead).map(view.feedItem),
      for_you: [...others, ...view.active()].map(view.feedItem),
    };
    if (scope === "for_you" && db.digests[0]) lists.for_you.splice(2, 0, { type: "digest", digest: view.digest(db.digests[0].id) });
    return { ...page(lists[scope] ?? lists.for_you, query), computedAt: now() };
  }],
  ["POST /bookmarks/preview", ({ body }) => ({
    scrapable: true,
    metadata: { url: body.url, title: `A page from ${domainOf(body.url)}`, siteName: domainOf(body.url), description: "The sample server made up this preview." },
  })],
  ["GET /bookmarks/search", ({ view, query }) => {
    const hits = findSaves(view, { query: query.get("query") ?? "", scope: {} });
    return { bookmarks: hits.map((h) => view.wire(view.save(h.bookmarkId))), total: hits.length };
  }],
  ["GET /bookmarks/shared/:slug", ({ db, view, params }) => view.publicOnly(orMissing(db.saves.find((s) => s.bookmark.isPublic && s.bookmark.shareSlug === params.slug)))],
  ["GET /bookmarks/:id", ({ view, params }) => view.wire(view.save(params.id))],
  ["PATCH /bookmarks/:id", ({ view, params, body }) => {
    const s = view.save(params.id);
    edit(s.bookmark, { ...omit(body, "tags"), ...(body.tags && { cosmicTags: body.tags }) });
    return view.wire(s);
  }],
  ["DELETE /bookmarks/:id", ({ db, params }) => dropFrom(db.saves, params.id)],
  ["PATCH /bookmarks/:id/collection", ({ view, params, body }) => {
    const s = view.save(params.id);
    edit(s.bookmark, { collectionId: body.collectionId ?? undefined });
    return view.wire(s);
  }],
  ["GET /bookmarks/:id/comments", ({ view, params }) => {
    const comments = view.comments(params.id);
    return { comments, commentCount: comments.filter((c) => !c.isDeleted).length };
  }],
  ["POST /bookmarks/:id/comments", ({ db, view, params, body }) => {
    const c = { id: newId("c"), bookmarkId: params.id, parentId: body.parentId, body: body.body, authorId: "me", createdAt: now(), updatedAt: now(), isEdited: false, isDeleted: false };
    db.comments.push(c);
    view.save(params.id).bookmark.commentCount += 1;
    return view.comment(c);
  }, 201],
  ["GET /bookmarks/:id/content", ({ db, params }) => orMissing(db.content[params.id])],
  ["PUT /bookmarks/:id/content", ({ db, view, params, body }) => {
    const { bookmark } = view.save(params.id);
    edit(bookmark, { processingStatus: "processing", settlesAt: Date.now() + PROCESSING_MS });
    const blocks = body.text.split(/\n{2,}/).map((text) => ({ kind: "paragraph", text }));
    db.content[params.id] = { blocks, wordCount: body.text.split(/\s+/).length, source: "pasted", updatedAt: now() };
    return { bookmark: view.wire(view.save(params.id)), message: "Reprocessing this bookmark" };
  }],
  ["GET /bookmarks/:id/highlights", ({ db, params }) => ({ highlights: db.highlights.filter((h) => h.bookmarkId === params.id) })],
  ["POST /bookmarks/:id/highlights", ({ db, params, body }) => {
    db.highlights.push({ ...body, id: newId("h"), bookmarkId: params.id, userId: READER.id, createdAt: now() });
    return db.highlights.at(-1);
  }, 201],
  ["PUT /bookmarks/:id/like", ({ view, params }) => setLike(view.save(params.id).bookmark, true)],
  ["DELETE /bookmarks/:id/like", ({ view, params }) => setLike(view.save(params.id).bookmark, false)],
  ["GET /bookmarks/:id/processing-timeline", ({ view, params }) => {
    const bookmark = view.wire(view.save(params.id));
    return { bookmark, events: [], pollAfterMs: bookmark.processingStatus === "processing" ? 1500 : 0 };
  }],
  ["GET /bookmarks/:id/progress", ({ view, params }) => {
    const s = view.save(params.id);
    return { progress: s.progress ? { bookmarkId: s.bookmark.id, percent: s.progress, scrollOffset: s.scrollOffset, updatedAt: s.bookmark.updatedAt } : null };
  }],
  ["PUT /bookmarks/:id/progress", ({ view, params, body }) => {
    const s = Object.assign(view.save(params.id), { progress: body.percent, scrollOffset: body.scrollOffset ?? undefined });
    return { accepted: true, progress: { bookmarkId: s.bookmark.id, percent: s.progress, scrollOffset: s.scrollOffset, updatedAt: now() } };
  }],
  ["PUT /bookmarks/:id/read", ({ view, params }) => setRead(view, params.id, true)],
  ["DELETE /bookmarks/:id/read", ({ view, params }) => setRead(view, params.id, false)],
  ["POST /bookmarks/:id/reprocess", ({ view, params }) => {
    const s = view.save(params.id);
    edit(s.bookmark, { processingStatus: "processing", processingFailureCode: undefined, settlesAt: Date.now() + PROCESSING_MS });
    return { bookmark: view.wire(s), message: "Reprocessing this bookmark" };
  }, 202],
  ["POST /bookmarks/:id/reshare", ({ db, view, params }) => {
    const { sourceUrl, title } = view.save(params.id).bookmark;
    return createSave(db, view, { source_url: sourceUrl, title });
  }],
  ["PUT /bookmarks/:id/share", ({ view, params, web }) => {
    const { bookmark } = view.save(params.id);
    bookmark.shareSlug = bookmark.id;
    return setPublic(bookmark, true, `${web}/s/${bookmark.id}`);
  }],
  ["DELETE /bookmarks/:id/share", ({ view, params, web }) => setPublic(view.save(params.id).bookmark, false, `${web}/s/${params.id}`)],

  ["GET /collections", ({ db }) => ({ collections: db.topics })],
  ["POST /collections", ({ db, body }) => {
    db.topics.push({ isPublic: false, ...body, parentId: body.parentId ?? undefined, id: newId("t"), userId: READER.id });
    return db.topics.at(-1);
  }, 201],
  ["GET /collections/suggestions", ({ db }) => ({ suggestions: db.suggestions.filter((g) => g.status === "pending") })],
  ["POST /collections/suggestions/:id/accept", ({ db, view, params }) => {
    const suggestion = orMissing(db.suggestions.find((g) => g.id === params.id));
    suggestion.status = "accepted";
    const collection = { id: newId("t"), name: suggestion.name, userId: READER.id, isPublic: false };
    db.topics.push(collection);
    for (const id of suggestion.bookmarkIds) view.save(id).bookmark.collectionId = collection.id;
    return { collection, suggestion, filedCount: suggestion.bookmarkIds.length };
  }],
  ["POST /collections/suggestions/:id/dismiss", ({ db, params }) => {
    const suggestion = orMissing(db.suggestions.find((g) => g.id === params.id));
    suggestion.status = "dismissed";
    return { suggestion };
  }],
  ["PATCH /collections/:id", ({ db, params, body }) => Object.assign(orMissing(db.topics.find((t) => t.id === params.id)), body)],
  ["DELETE /collections/:id", ({ db, params }) => {
    for (const s of db.saves) if (s.bookmark.collectionId === params.id) s.bookmark.collectionId = undefined;
    return dropFrom(db.topics, params.id);
  }],

  ["PATCH /comments/:id", ({ db, view, params, body }) => view.comment(edit(orMissing(db.comments.find((c) => c.id === params.id)), { body: body.body, isEdited: true }))],
  ["DELETE /comments/:id", ({ db, view, params }) => {
    const c = orMissing(db.comments.find((x) => x.id === params.id));
    const { bookmark } = view.save(c.bookmarkId);
    bookmark.commentCount -= 1;
    if (!db.comments.some((x) => x.parentId === c.id)) {
      dropFrom(db.comments, c.id);
      return { deleted: true, commentCount: bookmark.commentCount };
    }
    edit(c, { isDeleted: true, body: undefined });
    return { deleted: false, comment: view.comment(c), commentCount: bookmark.commentCount };
  }],
  ["PATCH /highlights/:id", ({ db, params, body }) => Object.assign(orMissing(db.highlights.find((h) => h.id === params.id)), { note: body.note ?? undefined })],
  ["DELETE /highlights/:id", ({ db, params }) => dropFrom(db.highlights, params.id)],

  ["GET /digests/:id", ({ view, params }) => view.digest(params.id)],
  ["PUT /digests/:id/like", ({ db, params }) => setLike(orMissing(db.digests.find((d) => d.id === params.id)), true)],
  ["DELETE /digests/:id/like", ({ db, params }) => setLike(orMissing(db.digests.find((d) => d.id === params.id)), false)],
  ["PUT /digests/:id/share", ({ db, params, web }) => setPublic(orMissing(db.digests.find((d) => d.id === params.id)), true, `${web}/digest/${params.id}`)],
  ["DELETE /digests/:id/share", ({ db, params, web }) => setPublic(orMissing(db.digests.find((d) => d.id === params.id)), false, `${web}/digest/${params.id}`)],

  ["GET /explore", ({ db, view, query }) => {
    const shared = db.saves.filter((s) => s.bookmark.userId !== READER.id);
    const tags = [...new Set(shared.flatMap((s) => s.bookmark.cosmicTags))];
    const topic = query.get("topic");
    const list = shared.filter((s) => !topic || s.bookmark.cosmicTags.includes(topic)).map(view.feedItem);
    return { ...page(list, query), topics: tags.map((t) => ({ topic: t, count: shared.filter((s) => s.bookmark.cosmicTags.includes(t)).length })), computedAt: now() };
  }],
  ["GET /explore/rail", ({ db }) => ({
    collections: db.saves.length ? [{ id: "t-lost", name: "Lost places", description: "Maps, towns and coastlines that are gone", saveCount: 31, owner: findActor("p-iris") }] : [],
    people: db.people.map((p) => ({ person: findActor(p.id), savesThisWeek: p.saves % 9, followers: p.followers, isFollowedByViewer: p.followed })),
  })],
  ["POST /feed/feedback", ({ db, body }) => {
    db.preferences.feedback.push(body);
    return { ...body, rankingInvalidated: true };
  }],
  ["GET /feed/rail", ({ db, view }) => {
    const tags = view.active().flatMap((s) => s.bookmark.cosmicTags);
    return {
      topics: [...new Set(tags)].slice(0, 5).map((topic) => ({ topic, count: tags.filter((t) => t === topic).length })),
      people: db.people.filter((p) => p.followed).map((p) => ({ person: findActor(p.id), savesThisWeek: p.saves % 9 })),
    };
  }],
  ["GET /feed/sections", ({ view }) => {
    const recent = view.active().slice(0, 4).map(view.feedItem);
    return { sections: recent.length ? [{ kind: "recent_saves", title: "Recently saved", items: recent }] : [] };
  }],
  ["GET /picks/today", ({ view }) => ({
    localDate: now().slice(0, 10), refreshesAt: new Date(Date.now() + 36_000_000).toISOString(), computedAt: now(),
    items: view.active().filter((s) => s.bookmark.cosmicBriefSummary).slice(0, 3)
      .map((s, i) => ({ position: i + 1, bookmark: view.wire(s), reason: "Short, and you saved it this week." })),
  })],

  ["GET /profile", ({ db }) => db.profile],
  ["PATCH /profile", ({ db, body }) => edit(db.profile, { ...body, ...(body.handle && { handleClaimed: true }) })],
  ["POST /reports", ({ db, body }) => {
    db.preferences.reports.push(body);
    return { reported: true };
  }],
  ["POST /share-keys", ({ db }) => {
    db.preferences.shareKeys.push(newId("k"));
    return { id: db.preferences.shareKeys.at(-1), key: `cdsk_${"sample".padEnd(43, "0")}` };
  }, 201],
  ["DELETE /share-keys/:id", () => undefined],

  ["GET /users/:handle", ({ view, params }) => view.person(params.handle)],
  ["GET /users/:handle/collections", ({ db, view, params }) => ({
    collections: view.person(params.handle).isSelf ? [] : db.topics.slice(0, 2).map((t) => ({ id: `${t.id}-public`, name: t.name, saveCount: 12, createdAt: db.profile.createdAt })),
  })],
  ["GET /users/:handle/followers", ({ db, view }) => ({ profiles: db.people.slice(0, 2).map((p) => view.person(p.handle)) })],
  ["GET /users/:handle/following", ({ db, view }) => ({ profiles: db.people.filter((p) => p.followed).map((p) => view.person(p.handle)) })],
  ["GET /users/:handle/likes", ({ db, view }) => ({ bookmarks: db.saves.filter((s) => s.bookmark.isLikedByCurrentUser && s.bookmark.isPublic).map(view.publicOnly) })],
  ["GET /users/:handle/saves", ({ view, params }) => ({ bookmarks: view.savedBy(params.handle) })],
  ["PUT /users/:handle/follow", ({ db, params }) => setFollow(db, params.handle, true)],
  ["DELETE /users/:handle/follow", ({ db, params }) => setFollow(db, params.handle, false)],
  ["PUT /users/:handle/block", ({ db, params }) => setBlock(db, params.handle, true)],
  ["DELETE /users/:handle/block", ({ db, params }) => setBlock(db, params.handle, false)],

  ["GET /search/v2/capabilities", () => ({
    version: 2, find: "ready", ask: "ready", policyVersion: "sample", indexVersion: 1,
    limits: { queryCodePoints: 512, queryBytes: 2048, defaultPageSize: 20, maxPageSize: 50, pageBytes: 262144, cursorBytes: 2048, askSeconds: 30, askOutputTokens: 800, askContextCodePoints: 24000, maxSources: 8, maxPassagesPerSource: 2 },
  })],
  ["GET /search/v2/facets", ({ db, view, query }) => {
    const kind = query.get("kind") ?? "collections";
    const items = kind === "tags"
      ? [...new Set(view.mine().flatMap((s) => s.bookmark.cosmicTags))].sort().map((t) => ({ id: t, label: t }))
      : db.topics.map((t) => ({ id: t.id, label: t.name }));
    return { kind, ownerRevision: "1", items, hasMore: false };
  }],
  ["POST /search/v2/query", ({ view, body }) => {
    const hits = findSaves(view, body.intent);
    return { version: 2, requestId: newId("q"), intent: body.intent, dateAnchor: now(), ownerRevision: "1", policyVersion: "sample", coverage: COVERAGE, hits, returnedCount: hits.length, hasMore: false };
  }],
  ["POST /search/v2/evidence", ({ db, view, body }) => {
    const [id, field] = body.evidenceToken.split(":");
    const { bookmark } = view.save(id);
    const [origin, text] = field === "article"
      ? ["extracted_article", orMissing(db.content[id]).blocks[2].text]
      : EVIDENCE.map(([name, from, read]) => name === field && [from, read(bookmark)]).find(Boolean) ?? orMissing();
    return {
      bookmarkId: id, title: bookmark.title, domain: domainOf(bookmark.sourceUrl),
      evidence: { field, origin, text, ranges: [], sourceVersion: "1", evidenceToken: body.evidenceToken },
    };
  }],
  ["POST /search/v2/ask", ({ db, view, body }) => answer(db, view, body)],
].map(([route, handler, status = 200]) => {
  const [method, path] = route.split(" ");
  return { method, pattern: new RegExp(`^${path.replace(/:(\w+)/g, "(?<$1>[^/]+)")}$`), handler, status };
});

/* ---- Server ------------------------------------------------------------- */

const TYPES = { ".webp": "image/webp", ".jpg": "image/jpeg" };
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** An `http.Server`, not yet listening. `web` is where share links point. */
export function createSampleApi({ web = "http://127.0.0.1:3001", log = () => {} } = {}) {
  let control;
  let db;
  const reset = (state, base) => {
    db = state === "empty" ? emptyLibrary() : library(Date.now(), base);
    control = { state, fail: null, delayMs: 0 };
  };

  return createServer(async (request, response) => {
    const base = `http://${request.headers.host}`;
    const url = new URL(request.url, base);
    if (!db) reset("full", base);
    const headers = {
      "access-control-allow-origin": request.headers.origin ?? "*",
      "access-control-allow-headers": request.headers["access-control-request-headers"] ?? "*",
      "access-control-allow-methods": "GET,POST,PUT,PATCH,DELETE",
      "access-control-allow-credentials": "true",
    };
    const send = (status, value) => {
      log(`${status} ${request.method} ${url.pathname}${url.search}`);
      response.writeHead(status, { ...headers, ...(value !== undefined && { "content-type": "application/json" }) });
      response.end(value === undefined ? undefined : JSON.stringify(value));
    };
    if (request.method === "OPTIONS") return send(204);

    let text = "";
    for await (const chunk of request) text += chunk;
    let body = {};
    try {
      if (text) body = JSON.parse(text);
    } catch {
      return send(400, { error: "The body is not JSON" });
    }

    if (url.pathname === "/__sample") {
      if (request.method === "POST") {
        if (body.state) reset(body.state, base);
        Object.assign(control, omit(body, "state"));
      }
      return send(200, control);
    }
    if (url.pathname.startsWith("/sample-images/")) {
      const file = join(IMAGES, basename(url.pathname));
      if (!existsSync(file)) return send(404, { error: "No such picture" });
      response.writeHead(200, { ...headers, "content-type": TYPES[extname(file)] ?? "application/octet-stream" });
      return response.end(readFileSync(file));
    }

    const path = url.pathname.replace(/^\/api\/v1/, "");
    const name = `${request.method} ${path}`;
    if (!path.startsWith("/auth/")) {
      if (control.delayMs) await wait(control.delayMs);
      if (control.fail && new RegExp(control.fail).test(name)) return send(500, { error: "The sample server was told to fail" });
    }
    for (const { method, pattern, handler, status } of ROUTES) {
      const match = method === request.method && path.match(pattern);
      if (!match) continue;
      const params = Object.fromEntries(Object.entries(match.groups ?? {}).map(([k, v]) => [k, decodeURIComponent(v)]));
      try {
        const result = handler({ db, view: views(db), params, query: url.searchParams, body, web });
        if (!result?.stream) return send(result === undefined ? 204 : status, result);
        log(`200 ${name}`);
        response.writeHead(200, { ...headers, "content-type": "text/event-stream" });
        for (const event of result.stream) {
          response.write(`event: ${event.event}\ndata: ${JSON.stringify(event)}\n\n`);
          await wait(250);
        }
        return response.end();
      } catch (error) {
        if (error instanceof NotFound) return send(404, { error: "Not found" });
        if (error instanceof BadRequest) return send(400, { error: error.message });
        log(error.stack);
        return send(500, { error: error.message });
      }
    }
    log(`NOT IN THE SAMPLE SERVER: ${name}`);
    return send(404, { error: `The sample server has no ${name}` });
  });
}

/** Next.js puts variables set here above the app's `.env` files. Expo does not: see `overrideExpoEnv`. */
const APPS = {
  web: { cwd: "apps/web", command: ["bun", "run", "dev"], prefix: "NEXT_PUBLIC" },
  mobile: { cwd: "apps/mobile", command: ["bunx", "expo", "start", "--clear"], prefix: "EXPO_PUBLIC" },
};

const SAMPLE_ENV_NOTE = "# Written by `bun run sample:mobile`, and removed when it stops.";

/**
 * In development Expo copies the values of `.env` files into the app, whatever
 * the environment says, so a checkout with a hosted `.env` would reach hosted
 * data. The file with the highest rank is the only way past that. Returns a
 * function that takes it away again.
 */
export function overrideExpoEnv(directory, values) {
  const path = join(directory, ".env.development.local");
  // One left by a run that was killed is ours to replace. Any other is not.
  if (existsSync(path) && !readFileSync(path, "utf8").startsWith(SAMPLE_ENV_NOTE)) {
    throw new Error(`${path} would send the app somewhere else. Move it away first.`);
  }
  const lines = Object.entries(values).map(([key, value]) => `${key}=${value}`);
  writeFileSync(path, `${[SAMPLE_ENV_NOTE, ...lines].join("\n")}\n`);
  return () => rmSync(path, { force: true });
}

if (process.argv[1] === import.meta.filename) {
  const [name, ...rest] = process.argv.slice(2);
  const app = name && APPS[name];
  if (name && !app) {
    console.error(`Unknown app "${name}". Use web or mobile, or nothing for the server alone.`);
    process.exit(1);
  }
  const port = Number(process.env.SAMPLE_API_PORT ?? 9780);
  const address = `http://${HOST}:${port}`;
  const start = () => {
    console.log(`Sample API on ${address}. Any email and password sign in.`);
    if (!app) return;
    const [command, ...args] = app.command;
    const cwd = join(ROOT, app.cwd);
    const values = { [`${app.prefix}_API_URL`]: address, [`${app.prefix}_SUPABASE_URL`]: address, [`${app.prefix}_SUPABASE_ANON_KEY`]: "sample" };
    if (name === "mobile") {
      process.on("exit", overrideExpoEnv(cwd, values));
      for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"]) process.on(signal, () => child.kill(signal));
    }
    const child = spawn(command, [...args, ...rest], { cwd, stdio: "inherit", env: { ...process.env, ...values } });
    child.on("exit", (code) => process.exit(code ?? 0));
  };
  const server = createSampleApi({ log: console.log });
  server.on("error", async (error) => {
    if (error.code !== "EADDRINUSE") throw error;
    const running = await fetch(`${address}/__sample`).then((r) => r.ok, () => false);
    if (running && app) return start();
    console.error(running ? `A sample API is already running on ${address}.` : `Port ${port} is taken. Set SAMPLE_API_PORT to another one.`);
    process.exit(1);
  });
  server.listen(port, HOST, start);
}
