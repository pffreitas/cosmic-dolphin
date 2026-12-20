export type EvidenceSegment = { text: string; highlight: boolean };

/** Longest run of text kept before the first match, so it stays in the first lines. */
const LEAD_IN = 40;

function rebuild(
  chars: readonly string[],
  marks: readonly boolean[],
  from = 0,
): EvidenceSegment[] {
  const segments: EvidenceSegment[] = [];
  for (let i = from; i < chars.length; i++) {
    if (!chars[i]) continue;
    const last = segments[segments.length - 1];
    if (last?.highlight === marks[i]) last.text += chars[i];
    else segments.push({ text: chars[i], highlight: marks[i] });
  }
  return segments;
}

/**
 * Removes Markdown markers from generated text without moving its highlights.
 * `inline` also drops headings that hold no match, for passages set as one paragraph.
 */
export function withoutMarkdown(
  segments: readonly EvidenceSegment[],
  { inline = false }: { inline?: boolean } = {},
): EvidenceSegment[] {
  const text = segments.map((s) => s.text).join("");
  const chars = text.split("");
  const marks = segments.flatMap((s) =>
    Array<boolean>(s.text.length).fill(s.highlight),
  );
  const drop = (start: number, end: number) => chars.fill("", start, end);
  for (const match of text.matchAll(/^[ \t]*(#{1,6}[ \t]+)(.*)$/gm)) {
    const end = match.index + match[0].length;
    const matched = marks.slice(match.index, end).includes(true);
    drop(match.index, inline && !matched ? end : end - match[2].length);
  }
  for (const match of text.matchAll(/^([ \t]*)[-*+][ \t]+/gm)) {
    if (inline) drop(match.index, match.index + match[0].length);
    else chars[match.index + match[1].length] = "•";
  }
  for (const match of text.matchAll(/!?\[([^\]\n]*)\]\([^)\n]*\)/g)) {
    const label = match.index + match[0].indexOf("[") + 1;
    drop(match.index, label);
    drop(label + match[1].length, match.index + match[0].length);
  }
  for (const match of text.matchAll(/\*\*|`/g))
    drop(match.index, match.index + match[0].length);
  return rebuild(chars, marks);
}

/** One flowing paragraph that starts at, or shortly before, the first match. */
export function excerptSegments(
  segments: readonly EvidenceSegment[],
): EvidenceSegment[] {
  const chars: string[] = [];
  const marks: boolean[] = [];
  for (const segment of segments)
    for (const char of segment.text.split("")) {
      const space = /\s/.test(char);
      if (space && (!chars.length || chars[chars.length - 1] === " ")) continue;
      chars.push(space ? " " : char);
      marks.push(segment.highlight);
    }
  const text = chars.join("");
  const first = marks.indexOf(true);
  if (first <= 0) return rebuild(chars, marks);
  const sentence = Math.max(
    ...[". ", "? ", "! "].map((end) => text.lastIndexOf(end, first - 2) + 2),
  );
  let from = sentence > 1 ? sentence : 0;
  if (first - from > LEAD_IN) {
    const word = text.indexOf(" ", first - LEAD_IN) + 1;
    from = word > 0 && word <= first ? word : first;
  }
  const excerpt = rebuild(chars, marks, from);
  return from ? [{ text: "… ", highlight: false }, ...excerpt] : excerpt;
}
