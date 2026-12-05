import { it, expect } from "bun:test";
import { generateKeyPairSync, sign, createHash } from "node:crypto";
import { mkdtemp, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { qualify, validateQualificationEvidence } from "./qualify";

const sha = "a".repeat(40);
it("rejects unsigned, stale, foreign-candidate and tampered evidence intake", async () => {
  const directory = await mkdtemp(join(tmpdir(), "search-qualification-")),
    path = join(directory, "manifest.json");
  const { publicKey, privateKey } = generateKeyPairSync("ed25519");
  const keys = {
    reviewer: publicKey.export({ format: "pem", type: "spki" }).toString(),
  };
  const payload = {
    version: 1,
    sha,
    createdAt: new Date().toISOString(),
    files: {
      "corpus.json": createHash("sha256").update("original").digest("hex"),
    },
  };
  const signed = (value: typeof payload) => ({
    payload: value,
    signatures: [
      {
        reviewerKeyId: "reviewer",
        signatureBase64: sign(
          null,
          Buffer.from(JSON.stringify(value)),
          privateKey,
        ).toString("base64"),
      },
    ],
  });
  try {
    await writeFile(path, JSON.stringify({ payload }));
    await expect(qualify(path, sha, keys)).rejects.toThrow(
      "No trusted human reviewer signature",
    );
    await writeFile(
      path,
      JSON.stringify(
        signed({
          ...payload,
          createdAt: new Date(Date.now() - 8 * 86400000).toISOString(),
        }),
      ),
    );
    await expect(qualify(path, sha, keys)).rejects.toThrow("stale");
    await writeFile(
      path,
      JSON.stringify(signed({ ...payload, sha: "b".repeat(40) })),
    );
    await expect(qualify(path, sha, keys)).rejects.toThrow(
      "candidate mismatch",
    );
    await writeFile(path, JSON.stringify(signed(payload)));
    await writeFile(join(directory, "corpus.json"), "tampered");
    await expect(qualify(path, sha, keys)).rejects.toThrow(
      "hash or bound mismatch",
    );
    const envelope = signed(payload);
    envelope.payload.createdAt = new Date(Date.now() - 1000).toISOString();
    await writeFile(path, JSON.stringify(envelope));
    await expect(qualify(path, sha, keys)).rejects.toThrow(
      "No trusted human reviewer signature",
    );
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

it("keeps simulator, incomplete human observations and missing numeric capacity receipts closed", () => {
  const files = new Set(["raw.json"]),
    common = { sha, pass: true, receipts: ["raw.json"] };
  expect(() =>
    validateQualificationEvidence(
      "physicalIosProxy",
      {
        ...common,
        gate: "physicalIosProxy",
        deviceKind: "simulator",
        platform: "ios",
        checks: {
          incremental: true,
          abort: true,
          eof: true,
          actualProxy: true,
        },
      },
      sha,
      files,
    ),
  ).toThrow("not physical");
  expect(() =>
    validateQualificationEvidence(
      "spokenAccessibility",
      {
        ...common,
        gate: "spokenAccessibility",
        observerKind: "human",
        checks: { keyboard: true },
      },
      sha,
      files,
    ),
  ).toThrow("incomplete");
  expect(() =>
    validateQualificationEvidence(
      "linuxCapacity",
      {
        ...common,
        gate: "linuxCapacity",
        runtime: "linux",
        owners: 10,
        savesPerOwner: 10000,
        chunksPerOwner: 250000,
        rttMs: 50,
        megabitsPerSecond: 5,
        largerObservedCorpusTested: true,
      },
      sha,
      files,
    ),
  ).toThrow("incomplete");
  expect(() =>
    validateQualificationEvidence(
      "physicalAndroidProxy",
      { ...common, gate: "physicalAndroidProxy", synthetic: true },
      sha,
      files,
    ),
  ).toThrow("Unqualified");
});
