import type { SearchIntentV2, SearchScopeV2 } from "@cosmic-dolphin/api-client";

export const GLOBAL_SCOPE: SearchScopeV2 = {
  readStatus: "all",
  dateRange: "any",
  archive: "all",
};
export const normalizeQuery = (query: string) =>
  query.normalize("NFC").replace(/\s+/gu, " ").trim();
export function queryError(query: string): string | undefined {
  return Array.from(query).length > 500 ||
    new TextEncoder().encode(query).length > 2000
    ? "Use at most 500 characters and 2,000 UTF-8 bytes."
    : undefined;
}
export function canonicalIntent(intent: SearchIntentV2): SearchIntentV2 {
  const { collectionId, tag, readStatus, dateRange, archive } = intent.scope;
  return {
    query: normalizeQuery(intent.query),
    scope: {
      ...(collectionId ? { collectionId } : {}),
      ...(tag ? { tag: tag.normalize("NFC").toLowerCase() } : {}),
      readStatus,
      dateRange,
      archive,
    },
  };
}
export const intentKey = (intent: SearchIntentV2) =>
  JSON.stringify(canonicalIntent(intent));
export function isIntent(value: unknown): value is SearchIntentV2 {
  if (!value || typeof value !== "object") return false;
  const v = value as SearchIntentV2;
  return (
    typeof v.query === "string" &&
    !!normalizeQuery(v.query) &&
    !queryError(v.query) &&
    !!v.scope &&
    ["all", "read", "unread"].includes(v.scope.readStatus) &&
    ["any", "week", "month", "year"].includes(v.scope.dateRange) &&
    ["all", "active", "archived"].includes(v.scope.archive) &&
    (v.scope.collectionId === undefined ||
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        v.scope.collectionId,
      )) &&
    (v.scope.tag === undefined ||
      (typeof v.scope.tag === "string" &&
        Array.from(v.scope.tag).length <= 128 &&
        new TextEncoder().encode(v.scope.tag).length <= 512))
  );
}
export function scopeLabel(scope: SearchScopeV2, collection?: string): string {
  return [
    collection ??
      (scope.collectionId
        ? "Selected collection and descendants"
        : "All your saves"),
    scope.tag,
    scope.readStatus !== "all" ? scope.readStatus : null,
    scope.dateRange !== "any" ? `Past ${scope.dateRange}` : null,
    scope.archive !== "all" ? scope.archive : null,
  ]
    .filter(Boolean)
    .join(" · ");
}
