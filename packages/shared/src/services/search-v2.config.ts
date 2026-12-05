import { SearchTokenCodec } from "./search-v2.domain";
import type { SearchV2Controls, SearchPolicyV1 } from "./search-v2.service";
export const SEARCH_EXCEPTION_POLICY_ID = "search-release-2026-12-05";
export const SEARCH_POLICIES: Readonly<Record<string, SearchPolicyV1>> = {
  "search-policy-v1": {
    id: "search-policy-v1",
    active: false,
    embeddingModel: "openai/text-embedding-3-small",
    ragModel: "openai/gpt-4o-mini",
    normalization: "nfc-lowercase-v1",
    dimension: 1536,
    corpusHash: "",
    relatedThreshold: 1,
    askThreshold: 1,
  },
  [SEARCH_EXCEPTION_POLICY_ID]: {
    id: SEARCH_EXCEPTION_POLICY_ID,
    active: true,
    embeddingModel: "openai/text-embedding-3-small",
    ragModel: "openai/gpt-4o-mini",
    normalization: "nfc-lowercase-v1",
    dimension: 1536,
    corpusHash:
      "9122cedea52109e3754c9640b22939374f3600425312b294004c2bc78a83db37",
    relatedThreshold: 0.415063554376844,
    askThreshold: 0.415063554376844,
  },
};
export function loadSearchV2Controls(
  environment: NodeJS.ProcessEnv = process.env,
): SearchV2Controls | undefined {
  if (environment.SEARCH_V2_ENABLED !== "true") return undefined;
  const policy =
    SEARCH_POLICIES[environment.SEARCH_POLICY_ID || "search-policy-v1"];
  if (!policy) throw new Error("Unknown Search policy");
  const keyId = environment.SEARCH_TOKEN_KEY_ID;
  if (
    !keyId ||
    !/^[A-Za-z0-9_-]+$/.test(keyId) ||
    !environment.SEARCH_TOKEN_KEYS
  )
    throw new Error("Missing Search token keys");
  let parsed: Record<string, string>;
  try {
    parsed = JSON.parse(environment.SEARCH_TOKEN_KEYS);
  } catch {
    throw new Error("Invalid Search token keys");
  }
  if (
    !parsed ||
    typeof parsed !== "object" ||
    Array.isArray(parsed) ||
    Object.entries(parsed).some(
      ([id, key]) =>
        !/^[A-Za-z0-9_-]+$/.test(id) ||
        typeof key !== "string" ||
        !/^[A-Za-z0-9+/]{43}=$/.test(key),
    )
  )
    throw new Error("Invalid Search token keys");
  const tokens = new SearchTokenCodec(
    keyId,
    new Map(
      Object.entries(parsed).map(([id, key]) => [
        id,
        Buffer.from(key, "base64"),
      ]),
    ),
  );
  return {
    enabled: true,
    askEnabled: environment.SEARCH_ASK_V2_ENABLED === "true",
    policy,
    tokens,
  };
}
