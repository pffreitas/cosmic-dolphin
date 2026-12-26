import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  randomUUID,
} from "node:crypto";
import type {
  SearchIntentV2,
  SearchScopeV2,
  SearchEvidenceV2,
  SearchLimitsV2,
} from "@cosmic-dolphin/api-client";

export const SEARCH_LIMITS: SearchLimitsV2 = {
  queryCodePoints: 500,
  queryBytes: 2000,
  defaultPageSize: 20,
  maxPageSize: 50,
  pageBytes: 500000,
  cursorBytes: 24576,
  askSeconds: 60,
  askOutputTokens: 1024,
  askContextCodePoints: 16000,
  maxSources: 8,
  maxPassagesPerSource: 2,
};
export const GLOBAL_SEARCH_SCOPE: SearchScopeV2 = {
  readStatus: "all",
  dateRange: "any",
  archive: "all",
};
export class SearchV2Error extends Error {
  readonly requestId = randomUUID();
  constructor(
    readonly code: string,
    readonly status: number,
    readonly retryable = false,
  ) {
    super(code);
  }
}
export const normalizeSearchText = (text: string) =>
  text.normalize("NFC").toLowerCase();
export const normalizeSearchQuery = (text: string) =>
  text.normalize("NFC").trim().replace(/\s+/gu, " ");
export const isSearchUuid = (value: unknown): value is string =>
  typeof value === "string" &&
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);

export function parseSearchIntent(value: unknown): SearchIntentV2 {
  if (!value || typeof value !== "object")
    throw new SearchV2Error("INVALID_REQUEST", 400);
  const input = value as Record<string, unknown>;
  if (typeof input.query !== "string")
    throw new SearchV2Error("INVALID_REQUEST", 400);
  if (
    /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/u.test(
      input.query,
    )
  )
    throw new SearchV2Error("INVALID_REQUEST", 400);
  const query = normalizeSearchQuery(input.query);
  if (!query) throw new SearchV2Error("INVALID_QUERY", 400);
  if (
    Array.from(input.query).length > SEARCH_LIMITS.queryCodePoints ||
    Buffer.byteLength(input.query) > SEARCH_LIMITS.queryBytes
  )
    throw new SearchV2Error("INVALID_REQUEST", 400);
  if (
    input.scope !== undefined &&
    (!input.scope ||
      typeof input.scope !== "object" ||
      Array.isArray(input.scope))
  )
    throw new SearchV2Error("INVALID_REQUEST", 400);
  const scope = (input.scope ?? {}) as Record<string, unknown>;
  const readStatus = scope.readStatus ?? "all",
    dateRange = scope.dateRange ?? "any",
    archive = scope.archive ?? "all";
  if (
    !["all", "read", "unread"].includes(String(readStatus)) ||
    !["any", "week", "month", "year"].includes(String(dateRange)) ||
    !["all", "active", "archived"].includes(String(archive))
  )
    throw new SearchV2Error("INVALID_REQUEST", 400);
  if (scope.collectionId !== undefined && !isSearchUuid(scope.collectionId))
    throw new SearchV2Error("INVALID_REQUEST", 400);
  if (
    scope.tag !== undefined &&
    (typeof scope.tag !== "string" ||
      !scope.tag ||
      Array.from(scope.tag).length > 128 ||
      Buffer.byteLength(scope.tag) > 512)
  )
    throw new SearchV2Error("INVALID_REQUEST", 400);
  const tag =
    typeof scope.tag === "string" ? normalizeSearchText(scope.tag) : undefined;
  if (tag && (Array.from(tag).length > 128 || Buffer.byteLength(tag) > 512))
    throw new SearchV2Error("INVALID_REQUEST", 400);
  return {
    query,
    scope: {
      readStatus,
      dateRange,
      archive,
      ...(scope.collectionId ? { collectionId: scope.collectionId } : {}),
      ...(tag ? { tag } : {}),
    } as SearchScopeV2,
  };
}

export function searchPageLimit(
  value: unknown,
  fallback = 20,
  max = 50,
): number {
  if (value === undefined) return fallback;
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > max
  )
    throw new SearchV2Error("INVALID_REQUEST", 400);
  return value;
}

export interface SearchTokenPayload {
  kind: "query" | "facet" | "evidence";
  owner: string;
  expires: number;
  [key: string]: unknown;
}
export class SearchTokenCodec {
  constructor(
    private readonly keyId: string,
    private readonly keys: ReadonlyMap<string, Buffer>,
    private readonly now = Date.now,
  ) {
    if (
      !keys.has(keyId) ||
      Array.from(keys.values()).some((key) => key.length !== 32)
    )
      throw new Error("Invalid Search token key configuration");
  }
  seal(payload: SearchTokenPayload): string {
    const nonce = randomBytes(12),
      cipher = createCipheriv("aes-256-gcm", this.keys.get(this.keyId)!, nonce);
    cipher.setAAD(Buffer.from(`search-v2:${this.keyId}`));
    const bytes = Buffer.concat([
      cipher.update(JSON.stringify(payload), "utf8"),
      cipher.final(),
    ]);
    const token = `${this.keyId}.${Buffer.concat([nonce, cipher.getAuthTag(), bytes]).toString("base64url")}`;
    if (Buffer.byteLength(token) > SEARCH_LIMITS.cursorBytes)
      throw new SearchV2Error("PAYLOAD_TOO_LARGE", 413);
    return token;
  }
  open(
    token: string,
    kind: SearchTokenPayload["kind"],
    owner: string,
  ): SearchTokenPayload {
    const invalid = () =>
      new SearchV2Error(
        kind === "evidence" ? "INVALID_REQUEST" : "INVALID_CURSOR",
        400,
      );
    if (
      typeof token !== "string" ||
      Buffer.byteLength(token) > SEARCH_LIMITS.cursorBytes
    )
      throw invalid();
    const parts = token.split(".");
    if (parts.length !== 2 || !/^[A-Za-z0-9_-]+$/.test(parts[1]))
      throw invalid();
    const key = this.keys.get(parts[0]);
    if (!key)
      throw new SearchV2Error(
        kind === "evidence" ? "EVIDENCE_CHANGED" : "RESULTS_CHANGED",
        409,
      );
    let payload: SearchTokenPayload;
    try {
      const bytes = Buffer.from(parts[1], "base64url");
      if (bytes.length < 29) throw invalid();
      const decipher = createDecipheriv(
        "aes-256-gcm",
        key,
        bytes.subarray(0, 12),
      );
      decipher.setAAD(Buffer.from(`search-v2:${parts[0]}`));
      decipher.setAuthTag(bytes.subarray(12, 28));
      payload = JSON.parse(
        Buffer.concat([
          decipher.update(bytes.subarray(28)),
          decipher.final(),
        ]).toString("utf8"),
      );
    } catch {
      throw invalid();
    }
    if (
      payload.kind !== kind ||
      payload.owner !== owner ||
      !Number.isFinite(payload.expires)
    )
      throw invalid();
    if (payload.expires <= this.now())
      throw new SearchV2Error(
        kind === "evidence" ? "EVIDENCE_EXPIRED" : "CURSOR_EXPIRED",
        410,
      );
    return payload;
  }
}

// NFC and lowercase can change length; each normalized code point retains its source span.
function foldedPositions(text: string): {
  text: string;
  starts: Int32Array;
  ends: Int32Array;
} {
  const folded = normalizeSearchText(text),
    starts = new Int32Array(folded.length),
    ends = new Int32Array(folded.length);
  let at = 0,
    start = 0;
  for (const segment of new Intl.Segmenter("und", {
    granularity: "grapheme",
  }).segment(text)) {
    const raw = segment.segment,
      normalized = raw.normalize("NFC"),
      end = start + Array.from(raw).length;
    if (raw === normalized) {
      let pointAt = start;
      for (const point of Array.from(raw)) {
        for (let unit = 0; unit < point.toLowerCase().length; unit++) {
          starts[at] = pointAt;
          ends[at++] = pointAt + 1;
        }
        pointAt++;
      }
    } else
      for (let unit = 0; unit < normalized.toLowerCase().length; unit++) {
        starts[at] = start;
        ends[at++] = end;
      }
    start = end;
  }
  return { text: folded, starts, ends };
}

export function searchExcerpt(
  text: string,
  query: string,
  related = false,
  at = 0,
): {
  text: string;
  ranges: SearchEvidenceV2["ranges"];
  start: number;
  end: number;
} {
  const points = Array.from(text);
  if (related) {
    const start = Math.max(0, Math.min(at - 180, points.length - 1000)),
      end = Math.min(points.length, start + 1000);
    return { text: points.slice(start, end).join(""), ranges: [], start, end };
  }
  const folded = foldedPositions(text),
    terms = Array.from(new Set(normalizeSearchText(query).split(/\s+/u)));
  const spans: { start: number; end: number; term: number }[] = [];
  if (!related) {
    for (const [termId, term] of terms.entries()) {
      let from = 0;
      while (from < folded.text.length) {
        const index = folded.text.indexOf(term, from);
        if (index < 0) break;
        const start = folded.starts[index],
          end = folded.ends[index + term.length - 1];
        if (start !== undefined && end !== undefined)
          spans.push({ start, end, term: termId });
        from = index + Math.max(1, term.length);
      }
    }
  }
  const phrase = related ? -1 : folded.text.indexOf(normalizeSearchText(query));
  let focus = phrase >= 0 ? folded.starts[phrase] : (spans[0]?.start ?? at);
  if (phrase < 0 && spans.length) {
    const byStart = spans
        .map((span, id) => ({ ...span, id }))
        .sort((a, b) => a.start - b.start),
      byEnd = [...byStart].sort((a, b) => a.end - b.end),
      active = new Set<number>(),
      counts = new Map<number, number>();
    let left = 0,
      right = 0,
      best = 0;
    for (const candidate of byStart) {
      const start = Math.max(
          0,
          Math.min(candidate.start - 180, points.length - 1000),
        ),
        end = Math.min(points.length, start + 1000);
      while (right < byEnd.length && byEnd[right].end <= end) {
        const span = byEnd[right++];
        if (span.start >= start) {
          active.add(span.id);
          counts.set(span.term, (counts.get(span.term) ?? 0) + 1);
        }
      }
      while (left < byStart.length && byStart[left].start < start) {
        const span = byStart[left++];
        if (active.delete(span.id)) {
          const count = counts.get(span.term)! - 1;
          if (count) counts.set(span.term, count);
          else counts.delete(span.term);
        }
      }
      if (counts.size > best) {
        best = counts.size;
        focus = candidate.start;
      }
    }
  }
  const start = Math.max(0, Math.min(focus - 180, points.length - 1000));
  const end = Math.min(points.length, start + 1000);
  return {
    text: points.slice(start, end).join(""),
    start,
    end,
    ranges: spans
      .filter((span) => span.start >= start && span.end <= end)
      .sort((a, b) => a.start - b.start)
      .filter((span, index, all) => !index || span.start >= all[index - 1].end)
      .map((span) => ({ start: span.start - start, end: span.end - start })),
  };
}
