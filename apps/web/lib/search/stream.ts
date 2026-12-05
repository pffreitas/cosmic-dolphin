import {
  SearchAskEventV2FromJSON,
  type SearchAskEventV2,
  type SearchAskSourceV2,
} from "@cosmic-dolphin/api-client";

export class SearchFailure extends Error {
  constructor(
    readonly code: string,
    readonly retryAfter?: number,
  ) {
    super(code);
  }
}
const invalid = () => {
  throw new SearchFailure("STREAM_INVALID");
};
const bytes = (text: string) => new TextEncoder().encode(text).length;

export async function readAskStream(
  body: ReadableStream<Uint8Array>,
  runId: string,
  signal: AbortSignal,
  accept: (event: SearchAskEventV2) => void,
) {
  const reader = body.getReader(),
    decoder = new TextDecoder("utf-8", { fatal: true });
  let buffer = "",
    size = 0,
    sequence = 0,
    started = false,
    sourced = false,
    terminal = false,
    emittedCitedProse = false;
  const emittedCitations = new Set<number>();
  let sources: SearchAskSourceV2[] = [];
  const cancel = () => {
    void reader.cancel().catch(() => undefined);
  };
  signal.addEventListener("abort", cancel);
  function frame(text: string) {
    if (bytes(text) > 128 * 1024) invalid();
    let name = "";
    const data: string[] = [];
    for (const line of text.split(/\r?\n/u)) {
      if (line.startsWith(":")) continue;
      const at = line.indexOf(":"),
        key = at < 0 ? line : line.slice(0, at);
      let value = at < 0 ? "" : line.slice(at + 1);
      if (value.startsWith(" ")) value = value.slice(1);
      if (key === "event") {
        if (name) invalid();
        name = value;
      } else if (key === "data") data.push(value);
      else if (line) invalid();
    }
    if (!name && !data.length) return;
    if (
      terminal ||
      !["start", "sources", "delta", "done", "error"].includes(name) ||
      !data.length
    )
      invalid();
    let raw;
    try {
      raw = JSON.parse(data.join("\n"));
    } catch {
      invalid();
    }
    if (
      !raw ||
      raw.event !== name ||
      raw.runId !== runId ||
      raw.sequence !== sequence++
    )
      invalid();
    if ((!started && name !== "start") || (started && name === "start"))
      invalid();
    if (name === "start") {
      if (
        !raw.intent ||
        typeof raw.ownerRevision !== "string" ||
        !Number.isFinite(Date.parse(raw.dateAnchor)) ||
        !raw.coverage
      )
        invalid();
      started = true;
    }
    if (name === "sources") {
      if (sourced || !Array.isArray(raw.sources) || raw.sources.length > 8)
        invalid();
      const numbers = new Set<number>();
      for (const source of raw.sources) {
        if (
          !Number.isInteger(source.number) ||
          source.number < 1 ||
          numbers.has(source.number) ||
          typeof source.title !== "string" ||
          typeof source.domain !== "string" ||
          typeof source.bookmarkId !== "string" ||
          !Array.isArray(source.passages) ||
          source.passages.length < 1 ||
          source.passages.length > 2
        )
          invalid();
        numbers.add(source.number);
        for (const passage of source.passages)
          if (
            passage.field !== "article" ||
            !["extracted_article", "pasted_article"].includes(passage.origin) ||
            typeof passage.sourceVersion !== "string" ||
            typeof passage.evidenceToken !== "string" ||
            typeof passage.text !== "string" ||
            !Array.isArray(passage.ranges)
          )
            invalid();
      }
      sources = raw.sources;
      sourced = true;
    }
    if (name === "delta") {
      if (
        !sourced ||
        !sources.length ||
        typeof raw.text !== "string" ||
        !raw.text.trim()
      )
        invalid();
      const citations = [...raw.text.matchAll(/\[(\d+)\]/g)].map((m) =>
        Number(m[1]),
      );
      if (
        !citations.length ||
        citations.some((n) => !sources.some((s) => s.number === n)) ||
        !/[\p{L}\p{N}]/u.test(raw.text.replace(/\[\d+\]/g, ""))
      )
        invalid();
      citations.forEach((number) => emittedCitations.add(number));
      emittedCitedProse = true;
    }
    if (name === "done" || name === "error") {
      if (
        !Array.isArray(raw.usedSourceNumbers) ||
        new Set(raw.usedSourceNumbers).size !== raw.usedSourceNumbers.length ||
        raw.usedSourceNumbers.length !== emittedCitations.size ||
        raw.usedSourceNumbers.some((n: number) => !emittedCitations.has(n))
      )
        invalid();
      if (
        name === "done" &&
        (!sourced ||
          !["answered", "abstained"].includes(raw.outcome) ||
          (raw.outcome === "answered" && !emittedCitedProse) ||
          (raw.outcome === "abstained" && emittedCitedProse))
      )
        invalid();
      if (name === "error" && typeof raw.code !== "string") invalid();
      terminal = true;
    }
    try {
      accept(SearchAskEventV2FromJSON(raw));
    } catch (cause) {
      if (cause instanceof SearchFailure) throw cause;
      invalid();
    }
  }
  try {
    while (!signal.aborted) {
      const { done, value } = await reader.read();
      if (signal.aborted) throw new DOMException("Aborted", "AbortError");
      if (value) {
        size += value.byteLength;
        if (size > 1024 * 1024) invalid();
      }
      try {
        buffer += done
          ? decoder.decode()
          : decoder.decode(value, { stream: true });
      } catch {
        invalid();
      }
      let match: RegExpExecArray | null;
      while ((match = /\r?\n\r?\n/u.exec(buffer))) {
        const text = buffer.slice(0, match.index);
        if (bytes(text) + bytes(match[0]) > 128 * 1024) invalid();
        buffer = buffer.slice(match.index + match[0].length);
        frame(text);
      }
      if (bytes(buffer) > 128 * 1024) invalid();
      if (done) {
        if (buffer.length || !terminal) invalid();
        return;
      }
    }
    throw new DOMException("Aborted", "AbortError");
  } finally {
    signal.removeEventListener("abort", cancel);
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
