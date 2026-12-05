import { once } from "node:events";
import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import type {
  SearchAskRequestV2,
  SearchQueryRequestV2,
} from "@cosmic-dolphin/api-client";
import {
  AI,
  createDatabase,
  EmbeddingServiceImpl,
  SearchV2Service,
  SearchV2Error,
  loadSearchV2Controls,
  SEARCH_LIMITS,
  searchPageLimit,
  isSearchUuid,
} from "@cosmic-dolphin/shared";
import { config } from "../config/environment";
import { rateLimited, RATE_LIMITS } from "../plugins/rate-limit";
import { privateSearchResponse } from "../search-privacy";
import { listenForDisconnect } from "../request-disconnect";
import { SearchFailureWindow } from "../search-health";

export async function registerSearchV2(
  fastify: FastifyInstance,
  supplied?: SearchV2Service,
) {
  const started = new WeakMap<FastifyRequest, number>();
  const failures = new SearchFailureWindow(),
    terminalFailures = new WeakSet<FastifyRequest>(),
    recorded = new WeakSet<FastifyRequest>();
  const record = (request: FastifyRequest, reply: FastifyReply) => {
    if (recorded.has(request)) return;
    recorded.add(request);
    const alert = failures.record(
      reply.statusCode >= 500 || terminalFailures.has(request),
    );
    if (alert)
      request.log.error({
        event: "search_failure_rate_alert",
        version: 2,
        ...alert,
      });
  };
  fastify.addHook("onResponse", async (request, reply) => {
    if (request.routeOptions.url?.startsWith("/search/v2/"))
      record(request, reply);
  });
  const observe = (
    request: FastifyRequest,
    event: string,
    fields: Record<string, unknown> = {},
  ) => {
    if (
      event === "search_failed" ||
      (event === "ask_terminal" && fields.reason === "error")
    )
      terminalFailures.add(request);
    const header = request.headers["x-search-platform"];
    const platform =
      header === "web" || header === "ios" || header === "android"
        ? header
        : "unknown";
    const scope = (request.body as SearchQueryRequestV2 | undefined)?.intent
      ?.scope;
    request.log.info({
      event,
      requestId: request.id,
      version: 2,
      platform,
      scopeDimensions:
        scope && typeof scope === "object"
          ? Object.keys(scope).filter((key) =>
              [
                "collectionId",
                "tag",
                "archive",
                "readStatus",
                "dateRange",
              ].includes(key),
            )
          : [],
      elapsedMs: Date.now() - (started.get(request) ?? Date.now()),
      ...fields,
    });
  };
  const controls = loadSearchV2Controls();
  const service =
    supplied ??
    (controls
      ? new SearchV2Service(
          createDatabase(config.DATABASE_URL),
          new EmbeddingServiceImpl(),
          new AI(),
          controls,
          config.DATABASE_URL,
        )
      : undefined);
  const auth = async (request: FastifyRequest, reply: FastifyReply) => {
    started.set(request, Date.now());
    reply
      .header("Cache-Control", "private, no-store")
      .header("Referrer-Policy", "no-referrer");
    const authorization = request.headers.authorization;
    if (
      !authorization?.startsWith("Bearer ") ||
      authorization.slice(7).startsWith("cdsk_")
    )
      return reply.code(401).send({
        code: "AUTH_REQUIRED",
        requestId: randomUUID(),
        retryable: false,
      });
    const controller = new AbortController();
    const abort = () => controller.abort();
    const detach = listenForDisconnect(request, reply, abort);
    try {
      const response = await fetch(`${config.SUPABASE_URL}/auth/v1/user`, {
        headers: {
          Authorization: authorization,
          apikey: config.SUPABASE_SERVICE_ROLE_KEY,
        },
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(3000)]),
      });
      const user = (await response.json()) as { id?: string };
      if (response.status >= 500 || response.status === 429)
        return reply.code(503).send({
          code: "CAPABILITY_UNAVAILABLE",
          requestId: randomUUID(),
          retryable: true,
        });
      if (!response.ok || !isSearchUuid(user.id))
        return reply.code(401).send({
          code: "AUTH_REQUIRED",
          requestId: randomUUID(),
          retryable: false,
        });
      request.userId = user.id;
    } catch {
      return reply.code(503).send({
        code: "CAPABILITY_UNAVAILABLE",
        requestId: randomUUID(),
        retryable: true,
      });
    } finally {
      detach();
    }
  };
  const execute = async (
    request: FastifyRequest,
    reply: FastifyReply,
    seconds: number,
    work: (signal: AbortSignal) => Promise<unknown>,
  ) => {
    const controller = new AbortController(),
      timeout = setTimeout(
        () =>
          controller.abort(
            new SearchV2Error(
              seconds === 60 ? "ASK_TIMEOUT" : "SEARCH_TIMEOUT",
              504,
              true,
            ),
          ),
        Math.max(
          1,
          seconds * 1000 - (Date.now() - (started.get(request) ?? Date.now())),
        ),
      );
    const abort = () => controller.abort();
    const detach = listenForDisconnect(request, reply, abort);
    try {
      return await work(controller.signal);
    } catch (error) {
      const failure =
        error instanceof SearchV2Error
          ? error
          : controller.signal.reason instanceof SearchV2Error
            ? controller.signal.reason
            : new SearchV2Error("SEARCH_UNAVAILABLE", 503, true);
      observe(request, "search_failed", { reason: failure.code });
      if (reply.raw.headersSent) {
        if (!reply.raw.destroyed) reply.raw.end();
        return;
      }
      return reply.code(failure.status).send({
        code: failure.code,
        requestId: failure.requestId,
        retryable: failure.retryable,
      });
    } finally {
      clearTimeout(timeout);
      detach();
    }
  };
  const ready = () => {
    if (!service) throw new SearchV2Error("CAPABILITY_UNAVAILABLE", 503, true);
    return service;
  };
  const options = {
    onRequest: privateSearchResponse,
    preHandler: auth,
    bodyLimit: 65536,
  };
  fastify.get("/search/v2/capabilities", options, (request, reply) =>
    execute(request, reply, 3, async (signal) =>
      service
        ? reply.send(await service.capabilities(request.userId!, signal))
        : reply.send({
            version: 2,
            find: "unavailable",
            ask: "unavailable",
            reason: "disabled",
            policyVersion: process.env.SEARCH_POLICY_ID || "search-policy-v1",
            indexVersion: 1,
            limits: SEARCH_LIMITS,
          }),
    ),
  );
  fastify.post<{ Body: SearchQueryRequestV2 }>(
    "/search/v2/query",
    { ...options, config: rateLimited(RATE_LIMITS.searchFind) },
    (request, reply) =>
      execute(request, reply, 3, async (signal) => {
        const body = request.body;
        if (!body || typeof body !== "object")
          throw new SearchV2Error("INVALID_REQUEST", 400);
        observe(request, "search_page_requested", {
          continuation: Boolean(body.cursor),
        });
        const page = await ready().query(
          request.userId!,
          body.intent,
          {
            limit: searchPageLimit(body.limit),
            cursor: body.cursor,
            mode: body.mode ?? "hybrid",
            deadline: (started.get(request) ?? Date.now()) + 2600,
          },
          signal,
        );
        observe(
          request,
          page.coverage.status === "complete"
            ? "search_completed"
            : "search_degraded",
          {
            arms: {
              literal: page.coverage.literal,
              semantic: page.coverage.semantic,
            },
            returnedCount: page.returnedCount,
            hasMore: page.hasMore,
            unembeddedSaves: page.coverage.unembeddedSaves,
          },
        );
        return reply.send(page);
      }),
  );
  fastify.get<{
    Querystring: {
      kind: "collections" | "tags";
      limit?: string;
      cursor?: string;
    };
  }>("/search/v2/facets", options, (request, reply) =>
    execute(request, reply, 3, async (signal) =>
      reply.send(
        await ready().facets(
          request.userId!,
          request.query.kind,
          {
            limit: searchPageLimit(
              request.query.limit === undefined
                ? undefined
                : Number(request.query.limit),
              100,
              200,
            ),
            cursor: request.query.cursor,
          },
          signal,
        ),
      ),
    ),
  );
  fastify.post<{ Body: { evidenceToken: string } }>(
    "/search/v2/evidence",
    options,
    (request, reply) =>
      execute(request, reply, 3, async (signal) => {
        if (!request.body || typeof request.body.evidenceToken !== "string")
          throw new SearchV2Error("INVALID_REQUEST", 400);
        return reply.send(
          await ready().resolveEvidence(
            request.userId!,
            request.body.evidenceToken,
            signal,
          ),
        );
      }),
  );
  fastify.post<{ Body: SearchAskRequestV2 }>(
    "/search/v2/ask",
    { ...options, config: rateLimited(RATE_LIMITS.searchAsk) },
    (request, reply) =>
      execute(request, reply, 60, async (signal) => {
        if (!request.body || !isSearchUuid(request.body.runId))
          throw new SearchV2Error("INVALID_REQUEST", 400);
        const events = ready().ask(request.userId!, request.body, signal);
        const iterator = events[Symbol.asyncIterator]();
        const first = await iterator.next(); // Revisions/capabilities fail before SSE headers.
        if (first.done) throw new SearchV2Error("STREAM_INVALID", 503, true);
        if (
          Buffer.byteLength(
            `event: ${first.value.event}\ndata: ${JSON.stringify(first.value)}\n\n`,
          ) > 131072
        )
          throw new SearchV2Error("ASK_OUTPUT_LIMIT", 413);
        reply.hijack();
        reply.raw.once("finish", () => record(request, reply));
        for (const [name, value] of Object.entries(reply.getHeaders()))
          if (value !== undefined)
            reply.raw.setHeader(
              name,
              Array.isArray(value) ? value.map(String) : String(value),
            );
        reply.raw.writeHead(200, {
          "Content-Type": "text/event-stream; charset=utf-8",
          "Cache-Control": "private, no-store",
          "Referrer-Policy": "no-referrer",
          "X-Accel-Buffering": "no",
        });
        let bytes = 0,
          terminal = false,
          sequence = -1;
        const used = new Set<number>();
        let attributed = false;
        const send = async (event: NonNullable<typeof first.value>) => {
          const frame = `event: ${event.event}\ndata: ${JSON.stringify(event)}\n\n`,
            length = Buffer.byteLength(frame);
          if (length > 131072 || bytes + length > 1048576)
            throw new SearchV2Error("ASK_OUTPUT_LIMIT", 200);
          bytes += length;
          if (event.event === "start")
            observe(request, "ask_started", {
              runId: event.runId,
              arms: event.coverage,
            });
          if (event.event === "delta" && !attributed) {
            attributed = true;
            observe(request, "ask_first_chunk", { runId: event.runId });
          }
          if (event.event === "error") terminalFailures.add(request);
          if (event.event === "done" || event.event === "error")
            observe(request, "ask_terminal", {
              runId: event.runId,
              reason:
                event.event === "error"
                  ? event.code
                  : (event.reason ?? event.outcome),
              ...(event.event === "done"
                ? { outputTokens: event.outputTokens }
                : {}),
            });
          sequence = event.sequence;
          if (event.event === "delta")
            for (const match of event.text.matchAll(/\[(\d+)\]/g))
              used.add(Number(match[1]));
          terminal = event.event === "done" || event.event === "error";
          if (!reply.raw.write(frame))
            await once(reply.raw, "drain", { signal });
        };
        try {
          if (!first.done) await send(first.value);
          while (!terminal) {
            const next = await iterator.next();
            if (next.done) throw new SearchV2Error("STREAM_INVALID", 200);
            await send(next.value);
          }
        } catch (error) {
          if (!signal.aborted) terminalFailures.add(request);
          observe(request, "ask_terminal", {
            runId: request.body.runId,
            reason: signal.aborted
              ? "interrupted"
              : error instanceof SearchV2Error
                ? error.code
                : "ASK_UNAVAILABLE",
          });
          if (
            !terminal &&
            !reply.raw.destroyed &&
            (!signal.aborted || signal.reason instanceof SearchV2Error)
          )
            reply.raw.write(
              `event: error\ndata: ${JSON.stringify({ event: "error", runId: request.body.runId, sequence: sequence + 1, code: signal.reason instanceof SearchV2Error ? signal.reason.code : error instanceof SearchV2Error ? error.code : "ASK_UNAVAILABLE", usedSourceNumbers: Array.from(used).sort((a, b) => a - b) })}\n\n`,
            );
        } finally {
          await iterator.return?.();
          reply.raw.end();
        }
      }),
  );
}
