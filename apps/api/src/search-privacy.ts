import type { FastifyReply, FastifyRequest } from "fastify";
export async function privateSearchResponse(
  _request: FastifyRequest,
  reply: FastifyReply,
) {
  reply
    .header("Cache-Control", "private, no-store")
    .header("Referrer-Policy", "no-referrer");
}
export function privateSearchLogUrl(url: string): string {
  const pathname = url.split("?", 1)[0];
  return /(?:^|\/)search(?:\/|$)/.test(pathname) ? pathname : url;
}
export function searchRequestSerializer(request: {
  method?: string;
  url?: string;
  hostname?: string;
  ip?: string;
  socket?: { remotePort?: number };
}) {
  return {
    method: request.method,
    url: privateSearchLogUrl(request.url ?? ""),
    hostname: request.hostname,
    remoteAddress: request.ip,
    remotePort: request.socket?.remotePort,
  };
}
