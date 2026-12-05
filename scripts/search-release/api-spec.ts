import { closeSync, constants, fchmodSync, openSync, readFileSync, writeFileSync } from "node:fs";

const record = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export function resolveApiTokenSpec(template: string, tokenMap: string | undefined, keyId: string | undefined): string {
  const spec: unknown = Bun.YAML.parse(template);
  if (!record(spec) || spec.name !== "cosmic-dolphin-api-nodejs" || !Array.isArray(spec.envs))
    throw new Error("Invalid API deployment spec");
  if (!tokenMap || !keyId || !/^[A-Za-z0-9_-]+$/.test(keyId))
    throw new Error("Missing API Search token keys");
  const keys: unknown = JSON.parse(tokenMap);
  if (!record(keys) || typeof keys[keyId] !== "string" || !Object.entries(keys).every(([id, key]) =>
    /^[A-Za-z0-9_-]+$/.test(id) && typeof key === "string" && /^[A-Za-z0-9+/]{43}=$/.test(key)))
    throw new Error("Invalid API Search token keys");
  const entries = spec.envs.filter((entry): entry is Record<string, unknown> => record(entry) && entry.key === "SEARCH_TOKEN_KEYS");
  if (entries.length !== 1 || entries[0].type !== "SECRET" || entries[0].scope !== "RUN_TIME")
    throw new Error("Invalid API Search token key boundary");
  entries[0].value = tokenMap;
  return JSON.stringify(spec, null, 2) + "\n";
}

if (import.meta.main) {
  try {
    const [file, ...extra] = process.argv.slice(2);
    if (!file || extra.length) throw new Error("Invalid API spec arguments");
    const resolved = resolveApiTokenSpec(readFileSync(file, "utf8"), process.env.SEARCH_TOKEN_KEYS, process.env.SEARCH_TOKEN_KEY_ID);
    const fd = openSync(file, constants.O_WRONLY | constants.O_TRUNC | constants.O_NOFOLLOW);
    try { fchmodSync(fd, 0o600); writeFileSync(fd, resolved); } finally { closeSync(fd); }
    console.log("API Search token map resolved as a structured secret string");
  } catch {
    console.error("API deployment secret resolution failed");
    process.exitCode = 2;
  }
}
