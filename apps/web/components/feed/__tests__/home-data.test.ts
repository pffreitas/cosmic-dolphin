import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FeedItemFromJSON } from "@cosmic-dolphin/api-client";

import cases from "../../../../mobile/dev/home-row-cases.json";
import { previewBrief } from "../brief-preview";
import { homeRows, toHomeEntries, type HomeBookmarkEntry, type HomeDigestEntry } from "../home-data";

/**
 * Home's pure half — docs/specs/2026-11-27-headline-brief-home.md §8.4.
 *
 * The sentence cases and row cases are shared with the native client
 * (apps/mobile/dev/home-row-cases.json). The approved prototype's own
 * `segment()` is run over the same sentences, so the rule here is the rule
 * that was approved, not a reading of it.
 */

const ROOT = path.resolve(__dirname, "../../../../..");
const NOW = new Date(cases.now);

function prototypeSegment(): (text: string) => { first: string; more: boolean } {
  const html = readFileSync(path.join(ROOT, "docs/specs/2026-11-27-headline-brief-home/prototype.html"), "utf8");
  const source = html.match(/^function segment\(t\)\{.*$/m)?.[0];
  if (!source) throw new Error("The approved prototype no longer defines segment()");
  return new Function(`${source}; return segment;`)();
}

describe("the first-sentence rule", () => {
  const segment = prototypeSegment();

  it.each(cases.sentences)("$name", ({ text, first, more }) => {
    expect(previewBrief(text)).toEqual({ full: text.trim(), first, more });
    expect(segment(text)).toMatchObject({ first, more });
  });

  it("is the same file on web and native", () => {
    const web = readFileSync(path.join(ROOT, "apps/web/components/feed/brief-preview.ts"), "utf8");
    const native = readFileSync(path.join(ROOT, "apps/mobile/components/web-home/brief-preview.ts"), "utf8");
    expect(native).toBe(web);
  });
});

describe("Home rows from the feed payload", () => {
  it.each(cases.rows)("$name", ({ item, expect: want }) => {
    const [entry] = toHomeEntries([FeedItemFromJSON(item)], NOW) as HomeBookmarkEntry[];

    expect(entry.title).toBe(want.headline);
    expect(entry.source).toEqual({ label: want.source, href: want.sourceUrl ?? undefined });
    expect(entry.savedAt).toBe(want.age);
    expect(entry.like).toEqual(want.like);
    expect(entry.text.kind).toBe(want.text.kind);
    if (entry.text.kind === "cosmic" || entry.text.kind === "publisher") {
      expect(entry.text.preview.first).toBe(want.text.shown);
      expect(entry.text.preview.more).toBe(want.text.expandable);
    }
    expect(entry.actor ? `${entry.actor.name} ${entry.actor.action}` : null).toBe(want.attribution);
    expect(Boolean(entry.shareUrl)).toBe(want.controls.includes("share"));
    expect(!entry.own).toBe(want.controls.includes("save"));

    const id = item.bookmark!.id;
    if (want.opens === "owner") expect(entry.href).toBe(`/bookmarks/${id}`);
    if (want.opens === "public") expect(entry.href).toBe(want.webHref ?? `/s/${want.slug}`);
    if (want.opens === "unavailable") expect(entry.href).toBeUndefined();

    // Nothing image-, tag-, time- or reason-shaped reaches a Home row.
    expect(Object.keys(entry)).not.toEqual(expect.arrayContaining(["thumbnailUrl"]));
    for (const field of ["thumbnailUrl", "readingTime", "rankingReason", "summary", "variant"]) {
      expect(entry).not.toHaveProperty(field);
    }
  });

  it("forwards the original source URL without normalization", () => {
    const url = "https://EXAMPLE.invalid:443/a/%2f?q=%7e#section";
    const [entry] = toHomeEntries([FeedItemFromJSON({ ...cases.rows[0].item, bookmark: { ...cases.rows[0].item.bookmark, sourceUrl: url } })], NOW) as HomeBookmarkEntry[];
    expect(entry.source.href).toBe(url);
  });

  it("keeps a digest's text, key points, every source in order and its like truth", () => {
    const [entry] = toHomeEntries([FeedItemFromJSON(cases.digest.item)], NOW) as HomeDigestEntry[];
    expect(entry.title).toBe(cases.digest.expect.heading);
    expect(entry.summary).toBe(cases.digest.expect.summary);
    expect(entry.keyPoints.map((point) => [point.term, point.text].filter(Boolean).join(" "))).toEqual(
      cases.digest.expect.keyPoints
    );
    expect(entry.sources.map((source) => source.bookmarkId)).toEqual(cases.digest.expect.sources);
    expect(entry.sources.map((source) => source.href)).toEqual(
      cases.digest.expect.sources.map((id) => `/bookmarks/${id}`)
    );
    expect(entry.sources.every((source) => source.title.startsWith("Source title"))).toBe(true);
    expect(entry.like).toEqual(cases.digest.expect.like);
  });

  it("promotes the first finished bookmark without moving anything else", () => {
    const entries = toHomeEntries(cases.order.items.map((item) => FeedItemFromJSON(item)), NOW);
    expect(homeRows(entries).rows.map((entry) => entry.key)).toEqual(cases.order.expect);
  });

  it("sends saves still in the pipeline to Saving now", () => {
    const entries = toHomeEntries(
      [
        FeedItemFromJSON({ ...cases.rows[0].item, type: "pending", bookmark: { ...cases.rows[0].item.bookmark, id: "p", processingStatus: "processing" } }),
        FeedItemFromJSON(cases.rows[1].item),
      ],
      NOW
    );
    const { saving, rows } = homeRows(entries);
    expect(saving.map((entry) => entry.bookmarkId)).toEqual(["p"]);
    expect(saving[0].text).toEqual({ kind: "processing" });
    expect(rows.map((entry) => entry.key)).toEqual(["bookmark:followed-single"]);
  });

  it("stamps the read that produced each entry", () => {
    const [entry] = toHomeEntries([FeedItemFromJSON(cases.rows[0].item)], NOW, 7);
    expect(entry.readSeq).toBe(7);
  });
});
