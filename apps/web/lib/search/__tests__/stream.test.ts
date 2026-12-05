import { describe, expect, it } from "vitest";
import { readAskStream } from "../stream";
const runId = "10000000-0000-4000-8000-000000000001";
const events = [
  {
    event: "start",
    runId,
    sequence: 0,
    intent: {
      query: "idea",
      scope: { readStatus: "all", dateRange: "any", archive: "all" },
    },
    dateAnchor: "2026-12-04T00:00:00Z",
    ownerRevision: "1",
    policyVersion: "1",
    coverage: {
      literal: "ok",
      semantic: "ok",
      status: "complete",
      unembeddedSaves: 0,
    },
  },
  {
    event: "sources",
    runId,
    sequence: 1,
    sources: [
      {
        number: 1,
        bookmarkId: "save",
        title: "The idea",
        domain: "example.com",
        passages: [
          {
            field: "article",
            origin: "pasted_article",
            text: "café 💡 idea",
            ranges: [],
            sourceVersion: "version",
            evidenceToken: "token",
          },
        ],
      },
    ],
  },
  { event: "delta", runId, sequence: 2, text: "A café idea 💡 [1]. " },
  {
    event: "done",
    runId,
    sequence: 3,
    outcome: "answered",
    usedSourceNumbers: [1],
  },
];
const frame = (v: object, eol = "\n") =>
  `event: ${(v as { event: string }).event}${eol}data: ${JSON.stringify(v)}${eol}${eol}`;
const stream = (text: string, chunk = 1) =>
  new ReadableStream<Uint8Array>({
    start(controller) {
      const bytes = new TextEncoder().encode(text);
      for (let i = 0; i < bytes.length; i += chunk)
        controller.enqueue(bytes.slice(i, i + chunk));
      controller.close();
    },
  });
describe("Ask framing and immutable source identity", () => {
  it.each(["\n", "\r\n"])(
    "decodes fragmented UTF-8 and complete %j multiline frames",
    async (eol) => {
      const wire = events
        .map((v, i) =>
          i === 0
            ? `: heartbeat${eol}${eol}event: start${eol}data: {${eol}data: ${JSON.stringify(v).slice(1)}${eol}${eol}`
            : frame(v, eol),
        )
        .join("");
      const received: unknown[] = [];
      await readAskStream(
        stream(wire),
        runId,
        new AbortController().signal,
        (e) => received.push(e),
      );
      expect(received).toHaveLength(4);
      expect(received[2]).toMatchObject({ text: "A café idea 💡 [1]. " });
    },
  );
  it.each([
    "missing delimiter",
    "EOF",
    "sequence gap",
    "foreign run",
    "unknown event",
    "invalid citation",
    "changed sources",
    "trailing event",
  ])("classifies %s as STREAM_INVALID", async (kind) => {
    const copy = JSON.parse(JSON.stringify(events));
    if (kind === "EOF") copy.pop();
    if (kind === "sequence gap") copy[2].sequence = 9;
    if (kind === "foreign run") copy[2].runId = "foreign";
    if (kind === "unknown event") copy[2].event = "noise";
    if (kind === "invalid citation") copy[2].text = "Invalid [9].";
    if (kind === "changed sources")
      copy.splice(2, 0, { ...copy[1], sequence: 2 });
    if (kind === "trailing event") copy.push(copy[3]);
    let text = copy.map((v: object) => frame(v)).join("");
    if (kind === "missing delimiter") text = text.slice(0, -2);
    await expect(
      readAskStream(
        stream(text, 13),
        runId,
        new AbortController().signal,
        () => {},
      ),
    ).rejects.toMatchObject({ code: "STREAM_INVALID" });
  });
  it("rejects malformed UTF-8 and oversized frames", async () => {
    const bad = new ReadableStream<Uint8Array>({
      start(c) {
        c.enqueue(new Uint8Array([0xc3, 0x28]));
        c.close();
      },
    });
    await expect(
      readAskStream(bad, runId, new AbortController().signal, () => {}),
    ).rejects.toMatchObject({ code: "STREAM_INVALID" });
    await expect(
      readAskStream(
        stream(`:${"x".repeat(128 * 1024)}\n\n`, 8192),
        runId,
        new AbortController().signal,
        () => {},
      ),
    ).rejects.toMatchObject({ code: "STREAM_INVALID" });
  });
  it("propagates deliberate cancellation to a held reader", async () => {
    let cancelled = false;
    const body = new ReadableStream<Uint8Array>({
      cancel() {
        cancelled = true;
      },
    });
    const c = new AbortController();
    const reading = readAskStream(body, runId, c.signal, () => {});
    c.abort();
    await expect(reading).rejects.toMatchObject({ name: "AbortError" });
    expect(cancelled).toBe(true);
  });
});
