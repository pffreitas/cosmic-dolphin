import { describe, it, expect } from "bun:test";
import { validateReceipt, type ReadinessReceipt } from "./readiness";
const sha = "a".repeat(40),
  repository = "example/cosmic",
  now = Date.now();
const receipt = {
  version: 1,
  sha,
  repository,
  runId: 42,
  generatedAt: new Date(now).toISOString(),
  api: { sha, deploymentId: "api" },
  worker: { sha, deploymentId: "worker" },
  index: {
    dirty: 0,
    missing: 0,
    invalid: 0,
    preChangeFinalizers: 0,
    migrationHash: "invalid",
  },
} as ReadinessReceipt;
describe("Search publication fails closed", () => {
  it("rejects missing, mismatched and stale receipts before any live publication", async () => {
    await expect(
      validateReceipt({} as ReadinessReceipt, sha, repository, 42, now),
    ).rejects.toThrow("commit mismatch");
    await expect(
      validateReceipt(
        { ...receipt, sha: "b".repeat(40) },
        sha,
        repository,
        42,
        now,
      ),
    ).rejects.toThrow("commit mismatch");
    await expect(
      validateReceipt(receipt, sha, "foreign/repository", 42, now),
    ).rejects.toThrow("provenance mismatch");
    await expect(
      validateReceipt(
        { ...receipt, generatedAt: new Date(now - 7 * 3600000).toISOString() },
        sha,
        repository,
        42,
        now,
      ),
    ).rejects.toThrow("stale");
    await expect(
      validateReceipt(
        { ...receipt, worker: { sha: "b".repeat(40), deploymentId: "worker" } },
        sha,
        repository,
        42,
        now,
      ),
    ).rejects.toThrow("Backend images");
    await expect(
      validateReceipt(
        { ...receipt, index: { ...receipt.index, dirty: 1 } },
        sha,
        repository,
        42,
        now,
      ),
    ).rejects.toThrow("not ready");
    await expect(
      validateReceipt(receipt, sha, repository, 42, now),
    ).rejects.toThrow("migration");
  });
});
