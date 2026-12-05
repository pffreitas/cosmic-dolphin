import {
  Configuration,
  ResponseError,
  SearchV2Api,
  type SearchAskRequestV2,
  type SearchAskEventV2,
  type SearchIntentV2,
} from "@cosmic-dolphin/api-client";
import { createClient } from "@/utils/supabase/client";
import { readAskStream, SearchFailure } from "@/lib/search/stream";

export interface SearchAuthority {
  ownerId: string;
  current: () => boolean;
  signal: AbortSignal;
}
async function client(authority: SearchAuthority) {
  if (!authority.current() || authority.signal.aborted)
    throw new DOMException("Aborted", "AbortError");
  const { data, error } = await createClient().auth.getSession();
  if (!authority.current() || authority.signal.aborted)
    throw new DOMException("Aborted", "AbortError");
  if (
    error ||
    data.session?.user.id !== authority.ownerId ||
    !data.session.access_token
  )
    throw new SearchFailure("AUTH_REQUIRED");
  const basePath = process.env.NEXT_PUBLIC_API_URL;
  if (!basePath) throw new SearchFailure("CAPABILITY_UNAVAILABLE");
  return new SearchV2Api(
    new Configuration({
      basePath,
      accessToken: data.session.access_token,
      headers:{ "X-Search-Platform":"web" },
    }),
  );
}
async function request<T>(
  authority: SearchAuthority,
  run: (api: SearchV2Api, init: RequestInit) => Promise<T>,
): Promise<T> {
  try {
    const api = await client(authority);
    const result = await run(api, {
      signal: authority.signal,
      cache: "no-store",
      referrerPolicy: "no-referrer",
    });
    if (!authority.current() || authority.signal.aborted)
      throw new DOMException("Aborted", "AbortError");
    return result;
  } catch (cause) {
    if (cause instanceof ResponseError) {
      const retry = Number(cause.response.headers.get("Retry-After"));
      let code =
        cause.response.status === 401
          ? "AUTH_REQUIRED"
          : cause.response.status === 429
            ? "RATE_LIMITED"
            : "SEARCH_UNAVAILABLE";
      try {
        const body = await cause.response.json();
        if (typeof body.code === "string") code = body.code;
      } catch {
        /* Status remains actionable. */
      }
      throw new SearchFailure(
        code,
        Number.isInteger(retry) && retry > 0 ? retry : undefined,
      );
    }
    throw cause;
  }
}
export const SearchClientAPI = {
  capabilities: (a: SearchAuthority) =>
    request(a, (api, init) => api.searchV2Capabilities(init)),
  query: (
    a: SearchAuthority,
    intent: SearchIntentV2,
    cursor?: string,
    mode: "hybrid" | "literal" = "hybrid",
    limit = 20,
  ) =>
    request(a, (api, init) =>
      api.searchV2Query(
        { searchQueryRequestV2: { intent, cursor, mode, limit } },
        init,
      ),
    ),
  facets: (a: SearchAuthority, kind: "collections" | "tags", cursor?: string) =>
    request(a, (api, init) =>
      api.searchV2Facets({ kind, cursor, limit: 50 }, init),
    ),
  evidence: (a: SearchAuthority, evidenceToken: string) =>
    request(a, (api, init) =>
      api.searchV2Evidence(
        { searchV2EvidenceRequest: { evidenceToken } },
        init,
      ),
    ),
  ask: async (
    a: SearchAuthority,
    input: SearchAskRequestV2,
    accept: (event: SearchAskEventV2) => void,
  ) => {
    const raw = await request(a, (api, init) =>
      api.searchV2AskV2Raw({ searchAskRequestV2: input }, init),
    );
    if (
      !raw.raw.headers.get("Content-Type")?.includes("text/event-stream") ||
      !raw.raw.body
    )
      throw new SearchFailure("STREAM_INVALID");
    await readAskStream(raw.raw.body, input.runId, a.signal, (event) => {
      if (a.current() && !a.signal.aborted) accept(event);
    });
  },
};
