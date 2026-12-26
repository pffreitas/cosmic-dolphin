import { expect, it } from "bun:test";
import { readFileSync } from "node:fs";
import { withLogForwarding } from "../log-forwarding/app-spec";
import { resolveApiTokenSpec } from "./api-spec";

const template = readFileSync(new URL("../../.do/api-app.yml", import.meta.url), "utf8");
const tokenMap = JSON.stringify({ test: Buffer.alloc(32, 1).toString("base64") });
const variables: Record<string, string> = {
  SEARCH_TOKEN_KEYS: tokenMap,
  SEARCH_TOKEN_KEY_ID: "test",
  SEARCH_V2_ENABLED: "true",
  SEARCH_ASK_V2_ENABLED: "true",
  SEARCH_POLICY_ID: "search-release-2026-12-05",
  OPENROUTER_API_KEY: "synthetic-provider-key",
};

for (const logging of [false, true]) {
  it(`preserves exact runtime token keys through deployment with logging ${logging}`, () => {
    const resolved = resolveApiTokenSpec(template, tokenMap, "test");
    const forwarded = withLogForwarding(Bun.YAML.parse(resolved), "api", logging ? {
      GRAFANA_LOG_BRIDGE_URL: "https://cosmic-log-bridge-review.ondigitalocean.app",
      LOG_FORWARDING_KEY: "a".repeat(40),
    } : {});
    const actionInput = forwarded.configured ? JSON.stringify(forwarded.spec) : resolved;
    const expanded = actionInput.replace(/\$\{([A-Z0-9_]+)\}/g, (placeholder, key) => variables[key] ?? placeholder);
    const deployed = JSON.parse(expanded);
    expect(Bun.YAML.parse(expanded)).toEqual(deployed);
    const keys = deployed.envs.find((entry: { key: string }) => entry.key === "SEARCH_TOKEN_KEYS");
    expect(keys).toEqual({ key: "SEARCH_TOKEN_KEYS", type: "SECRET", scope: "RUN_TIME", value: tokenMap });
    expect(JSON.parse(keys.value)).toEqual(JSON.parse(tokenMap));
    expect(deployed.envs.find((entry: { key: string }) => entry.key === "SEARCH_V2_ENABLED").value).toBe("true");
    expect(forwarded.configured).toBe(logging);
    if (logging) expect(deployed.services[0].log_destinations[0].name).toBe("cosmic-grafana-logs");
  });
}

it("rejects missing, malformed and mismatched token maps before writing a deployment spec", () => {
  expect(() => resolveApiTokenSpec(template, undefined, "test")).toThrow();
  expect(() => resolveApiTokenSpec(template, "not-json", "test")).toThrow();
  expect(() => resolveApiTokenSpec(template, "{}", "test")).toThrow();
  expect(() => resolveApiTokenSpec(template, tokenMap, "missing")).toThrow();
  expect(() => resolveApiTokenSpec(template, JSON.stringify({ test: "invalid" }), "test")).toThrow();
  expect(() => resolveApiTokenSpec(template.replace("type: SECRET\n  value: '${SEARCH_TOKEN_KEYS}'", "type: GENERAL\n  value: '${SEARCH_TOKEN_KEYS}'"), tokenMap, "test")).toThrow();
});
