import { SearchV2Error } from "./search-v2.domain";

export class SearchClaimBuffer {
  private buffer = "";
  private emitted = false;
  readonly used = new Set<number>();
  constructor(private readonly sourceNumbers: ReadonlySet<number>) {}
  push(
    text: string,
    final = false,
  ): { sentences: string[]; abstained: boolean } {
    this.buffer += text;
    if (Buffer.byteLength(this.buffer) > 131072)
      throw new SearchV2Error("ASK_OUTPUT_LIMIT", 200);
    const sentences: string[] = [];
    if (!this.emitted && this.buffer.trim().startsWith("[[ABSTAIN]]")) {
      if (final && this.buffer.trim() !== "[[ABSTAIN]]")
        throw new SearchV2Error("GROUNDING_FAILED", 200);
      return { sentences, abstained: final };
    }
    while (this.buffer.trim()) {
      this.buffer = this.buffer.trimStart();
      const boundary = /[.!?](?=\s|\[|$)/u.exec(this.buffer);
      if (!boundary) {
        if (!final) break;
        if (!/\[\d+\]\s*$/u.test(this.buffer))
          throw new SearchV2Error("GROUNDING_FAILED", 200);
        sentences.push(this.validate(this.buffer));
        this.buffer = "";
        break;
      }
      const punctuation = boundary.index + 1,
        head = this.buffer.slice(0, punctuation),
        tail = this.buffer.slice(punctuation);
      let end = punctuation;
      if (!/\[\d+\][.!?]$/u.test(head)) {
        const citations = /^\s*(?:\[\d+\]\s*)+/u.exec(tail);
        if (!citations) {
          if (!final && (!tail.trim() || /^\s*\[\d*$/u.test(tail))) break;
          throw new SearchV2Error("GROUNDING_FAILED", 200);
        }
        end += citations[0].trimEnd().length;
      }
      const rest = this.buffer.slice(end);
      if (!final && (!rest.trim() || /^\s*\[\d*$/u.test(rest))) break;
      sentences.push(this.validate(this.buffer.slice(0, end)));
      this.buffer = rest;
    }
    if (final && !this.emitted)
      throw new SearchV2Error("GROUNDING_FAILED", 200);
    return { sentences, abstained: false };
  }
  private validate(sentence: string): string {
    const numbers = Array.from(sentence.matchAll(/\[(\d+)\]/g), (match) =>
      Number(match[1]),
    );
    if (
      !numbers.length ||
      numbers.some((number) => !this.sourceNumbers.has(number)) ||
      !/[\p{L}\p{N}]/u.test(sentence.replace(/\[\d+\]/g, ""))
    )
      throw new SearchV2Error("GROUNDING_FAILED", 200);
    numbers.forEach((number) => this.used.add(number));
    this.emitted = true;
    return sentence.trim() + " ";
  }
}
