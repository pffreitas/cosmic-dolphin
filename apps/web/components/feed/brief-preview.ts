/**
 * The first-sentence preview of a Home row's brief — headline-brief-home spec
 * §8.4 (D-9, D-15).
 *
 * This file is byte-identical in apps/web/components/feed and
 * apps/mobile/components/web-home, and both run the shared cases in
 * apps/mobile/dev/home-row-cases.json. Hermes has no Intl.Segmenter, so the
 * rule is plain string logic: the first terminal run that ends a sentence, and
 * the whole field whenever a period boundary could be an abbreviation.
 */

export interface BriefPreview {
  /** The field with outer whitespace trimmed. */
  full: string;
  /** What a collapsed row shows: the first sentence, or the whole field. */
  first: string;
  /** Whether Expand has anything left to reveal. */
  more: boolean;
}

const TERMINAL_RUN = "[.!?。！？]+[\"'”’»)\\]}」』】》〉]*";
const TERMINALS = new RegExp("[.!?。！？]+", "u");
const CJK_TERMINAL = new RegExp("[。！？]", "u");
const WHITESPACE = new RegExp("\\s", "u");
const OPENING = new RegExp("^[\"'“‘«(\\[{「『【《〈]+", "u");
const SHORT_WORD = new RegExp("^\\p{L}{1,4}$", "u");
const DOTTED = new RegExp("^\\p{L}{1,4}(?:\\.\\p{L}{1,4})+$", "u");
const UPPER_INITIAL = new RegExp("^\\p{Lu}", "u");

/** A period after "Dr", "EU", "e.g" or a lone short word might not end a sentence. */
function uncertainPeriod(before: string): boolean {
  const words = before.split(WHITESPACE);
  const token = words[words.length - 1].replace(OPENING, "");
  const lone = before.replace(OPENING, "") === token;
  return DOTTED.test(token) || (SHORT_WORD.test(token) && (UPPER_INITIAL.test(token) || lone));
}

export function previewBrief(text: string | null | undefined): BriefPreview {
  const full = (text ?? "").trim();
  const whole = { full, first: full, more: false };
  const runs = new RegExp(TERMINAL_RUN, "gu");

  for (let match = runs.exec(full); match; match = runs.exec(full)) {
    const end = match.index + match[0].length;
    const terminals = (TERMINALS.exec(match[0]) as RegExpExecArray)[0];
    const last = terminals[terminals.length - 1];
    if (!CJK_TERMINAL.test(last) && end < full.length && !WHITESPACE.test(full[end])) continue;
    if (last === "." && uncertainPeriod(full.slice(0, match.index).trim())) return whole;
    return { full, first: full.slice(0, end), more: full.slice(end).trim().length > 0 };
  }

  return whole;
}
