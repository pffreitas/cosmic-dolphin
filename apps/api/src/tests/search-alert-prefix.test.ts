import { it, expect } from "bun:test";
import Fastify from "fastify";
import { SearchV2Error, type SearchV2Service } from "@cosmic-dolphin/shared";
import { config } from "../config/environment";
import { registerSearchV2 } from "../routes/search-v2";
import { registerRateLimiting } from "../plugins/rate-limit";

it("records production-prefixed HTTP outcomes once and alerts at the real request window", async () => {
  const logs: Record<string, unknown>[] = [];
  const api = Fastify({
    logger: {
      level: "error",
      stream: {
        write(line: string) {
          logs.push(JSON.parse(line));
        },
      },
    },
  });
  const auth = Fastify({ logger: false });
  auth.get("/auth/v1/user", () => ({
    id: "00000000-0000-4000-8000-000000000001",
  }));
  const prior = {
    url: config.SUPABASE_URL,
    key: config.SUPABASE_SERVICE_ROLE_KEY,
  };
  const service = {
    query: async () => {
      throw new SearchV2Error("SEARCH_UNAVAILABLE", 503, true);
    },
  } as unknown as SearchV2Service;
  try {
    config.SUPABASE_URL = await auth.listen({ host: "127.0.0.1", port: 0 });
    config.SUPABASE_SERVICE_ROLE_KEY = "local-prefix-fixture";
    await registerRateLimiting(api);
    await api.register(
      async (scoped) => {
        await registerSearchV2(scoped, service);
      },
      { prefix: "/api/v1" },
    );
    const origin = await api.listen({ host: "127.0.0.1", port: 0 });
    const statuses: number[] = [];
    for (let n = 0; n < 101; n++) {
      const response = await fetch(origin + "/api/v1/search/v2/query", {
        method: "POST",
        headers: {
          authorization: "Bearer local-prefix-fixture",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          intent: {
            query: "local fixture",
            scope: { archive: "all", dateRange: "any", readStatus: "all" },
          },
          mode: "hybrid",
          limit: 20,
        }),
      });
      statuses.push(response.status);
      await response.text();
    }
    expect(statuses.filter((status) => status === 503)).toHaveLength(60);
    expect(statuses.filter((status) => status === 429)).toHaveLength(41);
    const alerts = logs.filter(
      (entry) => entry.event === "search_failure_rate_alert",
    );
    expect(alerts).toHaveLength(1);
    expect(alerts[0]).toMatchObject({
      requests: 100,
      failures: 60,
      windowSeconds: 300,
    });
  } finally {
    config.SUPABASE_URL = prior.url;
    config.SUPABASE_SERVICE_ROLE_KEY = prior.key;
    await api.close();
    await auth.close();
  }
});
