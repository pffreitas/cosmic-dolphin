import type { FastifyReply, FastifyRequest } from "fastify";

type AbortCallback = (...arguments_: unknown[]) => void;
interface BunHttpHandle {
  aborted: boolean;
  ended: boolean;
  finished: boolean;
  onabort: AbortCallback | null | undefined;
}

// Bun 1.3.11 clears its Node HTTP abort callback when a POST body finishes,
// before the response finishes. Keep that native request lifetime connected
// until Search completes. This adapter is pinned and covered by real HTTP tests.
function bunHandle(
  request: FastifyRequest,
  reply: FastifyReply,
): BunHttpHandle | undefined {
  if (typeof Bun === "undefined" || Bun.version !== "1.3.11") return;
  for (const message of [reply.raw, request.raw]) {
    const key = Object.getOwnPropertySymbols(message).find(
      (symbol) => symbol.description === "handle",
    );
    const value: unknown = key ? Reflect.get(message, key) : undefined;
    if (
      value &&
      typeof value === "object" &&
      "onabort" in value &&
      "aborted" in value &&
      typeof value.aborted === "boolean"
    )
      return value as BunHttpHandle;
  }
}

export function listenForDisconnect(
  request: FastifyRequest,
  reply: FastifyReply,
  abort: () => void,
): () => void {
  const socket = request.raw.socket,
    native = bunHandle(request, reply);
  let previous: AbortCallback | null | undefined;
  const nativeAbort: AbortCallback = (...arguments_) => {
    abort();
    previous?.(...arguments_);
  };
  const armNative = () => {
    if (!native || native.ended || native.finished) return;
    if (native.aborted) {
      abort();
      return;
    }
    if (native.onabort !== nativeAbort) {
      previous = native.onabort;
      native.onabort = nativeAbort;
    }
  };
  request.raw.once("aborted", abort);
  reply.raw.once("close", abort);
  socket.once("close", abort);
  request.raw.once("close", armNative);
  armNative();
  if (socket.destroyed) abort();
  return () => {
    request.raw.removeListener("aborted", abort);
    request.raw.removeListener("close", armNative);
    reply.raw.removeListener("close", abort);
    socket.removeListener("close", abort);
    if (
      native &&
      !native.ended &&
      !native.finished &&
      native.onabort === nativeAbort
    )
      native.onabort = previous;
  };
}
