import { fetch as expoFetch } from "expo/fetch";
import { Platform } from "react-native";
import {
  Configuration,
  FetchError,
  SearchV2Api,
  SearchAskEventV2FromJSON,
  type SearchAskEventV2,
  type SearchAskRequestV2,
} from "@cosmic-dolphin/api-client";
import { supabase } from "./supabase";

export class SearchFailure extends Error {
  constructor(
    public code: string,
    public retryAfter?: number,
  ) {
    super(code);
  }
}
export async function searchFailure(error: unknown): Promise<SearchFailure> {
  if (error instanceof SearchFailure) return error;
  const response = (error as { response?: Response })?.response;
  if (response) {
    let body: { code?: unknown; retryAfterSeconds?: unknown } | null = null;
    try {
      // Expo's native response supports json() but clone() throws.
      body = await response.json();
    } catch {
      // A proxy or a failed body read can leave only the HTTP status.
    }
    let retryAfter: number | undefined;
    try {
      retryAfter = positiveSeconds(Number(response.headers.get("retry-after")));
    } catch {
      // Native headers may be unreadable even when the status is available.
    }
    return new SearchFailure(
      typeof body?.code === "string" && body.code.trim()
        ? body.code
        : searchStatusFallback(response.status),
      retryAfter ?? positiveSeconds(body?.retryAfterSeconds),
    );
  }
  return new SearchFailure(
    error instanceof FetchError ? "NETWORK_UNAVAILABLE" : "SEARCH_UNAVAILABLE",
  );
}

function positiveSeconds(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isSafeInteger(value) && value > 0)
    return value;
}

function searchStatusFallback(status: number): string {
  switch (status) {
    case 401:
      return "AUTH_REQUIRED";
    case 429:
      return "RATE_LIMITED";
    case 504:
      return "SEARCH_TIMEOUT";
    default:
      return "SEARCH_UNAVAILABLE";
  }
}

export async function searchClient(
  owner: string,
  signal: AbortSignal,
  current: () => boolean,
) {
  if (signal.aborted || !current()) throw new SearchFailure("CANCELLED");
  const session = await supabase.auth
    .getSession()
    .then((result) => result.data.session)
    .catch(() => {
      throw new SearchFailure(
        signal.aborted || !current() ? "CANCELLED" : "AUTH_REQUIRED",
      );
    });
  if (signal.aborted || !current()) throw new SearchFailure("CANCELLED");
  if (!session || session.user.id !== owner)
    throw new SearchFailure("AUTH_REQUIRED");
  return new SearchV2Api(
    new Configuration({
      basePath: `${(process.env.EXPO_PUBLIC_API_URL || "").replace(/\/$/, "")}/api/v1`,
      accessToken: session.access_token,
      headers: { "X-Search-Platform": Platform.OS },
      fetchApi: expoFetch as unknown as typeof fetch,
    }),
  );
}

/** Bytes are decoded incrementally; only a blank line completes an SSE frame. */
export class AskDecoder {
  private decoder = new TextDecoder("utf-8", { fatal: true });
  private pending = "";
  private bytes = 0;
  private sequence = 0;
  private phase: "start" | "sources" | "delta" | "terminal" = "start";
  private numbers = new Set<number>();
  private emittedCitations = new Set<number>();
  private hasCitedProse = false;
  constructor(
    private runId: string,
    private admit: (event: SearchAskEventV2) => void,
  ) {}
  push(bytes: Uint8Array) {
    this.bytes += bytes.byteLength;
    if (this.bytes > 1048576) this.invalid();
    try {
      this.pending += this.decoder.decode(bytes, { stream: true });
    } catch {
      this.invalid();
    }
    this.frames();
  }
  end() {
    try {
      this.pending += this.decoder.decode();
    } catch {
      this.invalid();
    }
    this.frames();
    if (this.phase !== "terminal" || this.pending.trim()) this.invalid();
  }
  private invalid(): never {
    throw new SearchFailure("STREAM_INVALID");
  }
  private reconcileCitations(value: unknown) {
    if (
      !Array.isArray(value) ||
      value.length !== this.emittedCitations.size ||
      new Set(value).size !== value.length ||
      value.some((number) => !this.emittedCitations.has(number))
    )
      this.invalid();
  }
  private frames() {
    let match: RegExpExecArray | null;
    while ((match = /\r?\n\r?\n/.exec(this.pending))) {
      const frame = this.pending.slice(0, match.index);
      this.pending = this.pending.slice(match.index + match[0].length);
      if (new TextEncoder().encode(frame).length > 131072) this.invalid();
      const data: string[] = [];
      let name: string | undefined;
      for (const line of frame.split(/\r?\n/)) {
        if (!line || line.startsWith(":")) continue;
        const separator = line.indexOf(":");
        const field = separator < 0 ? line : line.slice(0, separator);
        const value =
          separator < 0 ? "" : line.slice(separator + 1).replace(/^ /, "");
        if (field === "event") {
          if (name) this.invalid();
          name = value;
        } else if (field === "data") data.push(value);
        else if (!["id", "retry"].includes(field)) this.invalid();
      }
      if (!data.length && !name) continue;
      if (!name || !data.length || this.phase === "terminal") this.invalid();
      let raw: any;
      try {
        raw = JSON.parse(data.join("\n"));
      } catch {
        this.invalid();
      }
      if (
        raw?.event !== name ||
        raw.runId !== this.runId ||
        raw.sequence !== this.sequence++
      )
        this.invalid();
      if (this.phase === "start") {
        if (
          name !== "start" ||
          !raw.intent?.query ||
          !raw.coverage ||
          !raw.ownerRevision ||
          !raw.policyVersion ||
          !Number.isFinite(Date.parse(raw.dateAnchor))
        )
          this.invalid();
        this.phase = "sources";
      } else if (name === "error") {
        if (typeof raw.code !== "string") this.invalid();
        this.reconcileCitations(raw.usedSourceNumbers);
        this.phase = "terminal";
      } else if (this.phase === "sources") {
        if (
          name !== "sources" ||
          !Array.isArray(raw.sources) ||
          raw.sources.length > 8
        )
          this.invalid();
        raw.sources.forEach((source: any, index: number) => {
          if (
            source.number !== index + 1 ||
            typeof source.title !== "string" ||
            typeof source.domain !== "string" ||
            typeof source.bookmarkId !== "string" ||
            !Array.isArray(source.passages) ||
            !source.passages.length ||
            source.passages.length > 2
          )
            this.invalid();
          source.passages.forEach((p: any) => {
            if (
              p.field !== "article" ||
              !["extracted_article", "pasted_article"].includes(p.origin) ||
              typeof p.text !== "string" ||
              !p.evidenceToken ||
              !p.sourceVersion ||
              !Array.isArray(p.ranges)
            )
              this.invalid();
          });
          this.numbers.add(source.number);
        });
        this.phase = "delta";
      } else if (name === "delta") {
        if (typeof raw.text !== "string" || !raw.text.length) this.invalid();
        const citations = Array.from(
          raw.text.matchAll(/\[(\d+)\]/g),
          (m: any) => Number(m[1]),
        );
        if (
          !citations.length ||
          citations.some((n) => !this.numbers.has(n)) ||
          !/[\p{L}\p{N}]/u.test(raw.text.replace(/\[\d+\]/g, ""))
        )
          this.invalid();
        citations.forEach((number) => this.emittedCitations.add(number));
        this.hasCitedProse = true;
      } else if (name === "done") {
        this.reconcileCitations(raw.usedSourceNumbers);
        if (
          !["answered", "abstained"].includes(raw.outcome) ||
          (raw.outcome === "answered" && !this.hasCitedProse) ||
          (raw.outcome === "abstained" && this.hasCitedProse)
        )
          this.invalid();
        this.phase = "terminal";
      } else this.invalid();
      try {
        this.admit(SearchAskEventV2FromJSON(raw));
      } catch (error) {
        if (error instanceof SearchFailure) throw error;
        this.invalid();
      }
    }
    if (new TextEncoder().encode(this.pending).length > 131072) this.invalid();
  }
}
export async function streamAsk(
  client: SearchV2Api,
  request: SearchAskRequestV2,
  signal: AbortSignal,
  onEvent: (event: SearchAskEventV2) => void,
) {
  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined;
  try {
    if (signal.aborted) throw new SearchFailure("CANCELLED");
    const response = (
      await client.searchV2AskV2Raw({ searchAskRequestV2: request }, { signal })
    ).raw;
    if (signal.aborted) throw new SearchFailure("CANCELLED");
    if (
      !response.headers.get("content-type")?.includes("text/event-stream") ||
      !response.body
    )
      throw new SearchFailure("STREAM_INVALID");
    reader = response.body.getReader();
    const decoder = new AskDecoder(request.runId, onEvent);
    for (;;) {
      if (signal.aborted) throw new SearchFailure("CANCELLED");
      const chunk = await reader.read();
      if (signal.aborted) throw new SearchFailure("CANCELLED");
      if (chunk.done) {
        decoder.end();
        break;
      }
      decoder.push(chunk.value);
    }
  } catch (error) {
    if (signal.aborted) throw new SearchFailure("CANCELLED");
    throw error;
  } finally {
    if (reader) {
      try {
        await reader.cancel();
      } catch {
        // The native stream may already be closed or errored.
      } finally {
        reader.releaseLock();
      }
    }
  }
}
