import { describe, it, expect } from "bun:test";
import { SearchClaimBuffer } from "@cosmic-dolphin/shared";
describe("attributed Search claims", () => {
  it("buffers fragmented Unicode prose and citations before emitting", () => {
    const buffer = new SearchClaimBuffer(new Set([1, 2]));
    expect(buffer.push("Café trees retain water. [").sentences).toEqual([]);
    expect(buffer.push("1] [2").sentences).toEqual([]);
    expect(buffer.push("] Next claim [2]. ").sentences).toEqual([
      "Café trees retain water. [1] [2] ",
    ]);
    expect(buffer.push("", true).sentences).toEqual(["Next claim [2]. "]);
  });
  it("does not let a later citation attribute an uncited earlier sentence", () => {
    const buffer = new SearchClaimBuffer(new Set([1]));
    expect(() =>
      buffer.push("Uncited first claim. A later claim. [1]", true),
    ).toThrow("GROUNDING_FAILED");
  });
  it("rejects unresolved markers, empty output and uncited tails", () => {
    expect(() =>
      new SearchClaimBuffer(new Set([1])).push("Claim. [2]", true),
    ).toThrow("GROUNDING_FAILED");
    expect(() => new SearchClaimBuffer(new Set([1])).push("", true)).toThrow(
      "GROUNDING_FAILED",
    );
    expect(() => new SearchClaimBuffer(new Set([1])).push("[1]", true)).toThrow(
      "GROUNDING_FAILED",
    );
    const buffer = new SearchClaimBuffer(new Set([1]));
    buffer.push("Cited claim. [1] Next");
    expect(() => buffer.push("", true)).toThrow("GROUNDING_FAILED");
  });
  it("accepts only exact model abstention before any prose", () => {
    const buffer = new SearchClaimBuffer(new Set([1]));
    expect(buffer.push("[[ABS").sentences).toEqual([]);
    expect(buffer.push("TAIN]]", true)).toEqual({
      sentences: [],
      abstained: true,
    });
    expect(() =>
      new SearchClaimBuffer(new Set([1])).push(
        "[[ABSTAIN]] fabricated tail",
        true,
      ),
    ).toThrow("GROUNDING_FAILED");
  });
});
