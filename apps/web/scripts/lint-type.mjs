#!/usr/bin/env node
/**
 * Text takes a role: one `type-<role>` class, see the guide's typography page.
 *
 * Reports a size set by hand (`text-[…px|rem|em]`, `fontSize`, `font-size`, a
 * `font:` shorthand) and Tailwind's own (`text-xs` to `text-9xl`).
 *
 *   node scripts/lint-type.mjs [file or directory …]
 *
 * With no path it checks apps/web. Paths are read from the working directory.
 *
 * An exception says why, in a comment on its line or the line above:
 *
 *   // cd-type-allow: iOS zooms a field under 16px
 *
 * or around a block: `cd-type-allow-start: reason` / `cd-type-allow-end`.
 */

import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const WEB_ROOT = fileURLToPath(new URL("..", import.meta.url));
const ROOTS = ["app", "components", "lib", "hooks", "utils"];
const SOURCE = /\.(tsx?|jsx?|css)$/;
const TEST = /(^|\/)__tests__\/|\.test\.[jt]sx?$/;

/** Generated from the tokens: where the sizes are meant to live. */
const GENERATED = ["app/tokens.css", "lib/type-roles.mjs", "../mobile/constants/theme.ts"]
  .map((path) => resolve(WEB_ROOT, path));

const RULES = [
  // `text-[color:…]` and other colours carry no length.
  /(?<![\w-])text-\[(?:length:(?!inherit\])[^\]]*|(?!color:)[^\]]*?\d(?:px|rem|em)\b[^\]]*)\]/,
  /(?<![\w-])text-(?:xs|sm|base|lg|xl|[2-9]xl)(?![\w-])/,
  /\bfontSize\b/,
  /(?<![\w-])font-size(?![\w-])(?!\s*:\s*inherit\b)/,
  /(?<![\w-])font\s*:\s*[^;"'`]*\d(?:px|rem|em)\b/,
];

const COMMENTED = String.raw`(?:\/\/|\/\*|<!--|^\s*\*).*`;
const ALLOW = new RegExp(`${COMMENTED}cd-type-allow:\\s*[^\\s*]`);
const ALLOW_START = new RegExp(`${COMMENTED}cd-type-allow-start:\\s*[^\\s*]`);
const ALLOW_END = /cd-type-allow-end\b/;

function walk(path) {
  if (!statSync(path).isDirectory()) return [path];
  return readdirSync(path)
    .filter((name) => name !== "node_modules" && !name.startsWith("."))
    .flatMap((name) => walk(join(path, name)))
    .filter((file) => SOURCE.test(file) && !TEST.test(relative(path, file).split(sep).join("/")));
}

function scan(file) {
  const lines = readFileSync(file, "utf8").split("\n");
  const found = [];
  let inBlock = false;
  lines.forEach((line, index) => {
    if (ALLOW_START.test(line)) inBlock = true;
    if (inBlock) {
      if (ALLOW_END.test(line)) inBlock = false;
      return;
    }
    if (ALLOW.test(line) || (index > 0 && ALLOW.test(lines[index - 1]))) return;
    const match = RULES.map((rule) => line.match(rule)).find(Boolean);
    if (match) found.push({ line: index + 1, snippet: match[0] });
  });
  return found;
}

const args = process.argv.slice(2);
const missing = args.filter((path) => !existsSync(path));
if (missing.length > 0) {
  console.error(`lint:type — no such path: ${missing.join(", ")}`);
  process.exit(2);
}
const targets = args.length > 0
  ? args.map((path) => resolve(path))
  : ROOTS.map((root) => resolve(WEB_ROOT, root)).filter(existsSync);
const base = args.length > 0 ? process.cwd() : WEB_ROOT;
const files = [...new Set(targets.flatMap(walk))].filter((file) => !GENERATED.includes(file));

let count = 0;
for (const file of files) {
  for (const { line, snippet } of scan(file)) {
    count += 1;
    console.error(`  ${relative(base, file).split(sep).join("/")}:${line}  ${snippet}`);
  }
}

if (count > 0) {
  console.error(`\nlint:type — ${count} hand-set size(s). Use a type-<role> class, or say why with cd-type-allow.`);
  process.exit(1);
}
console.log(`lint:type — ${files.length} files checked, every size comes from a role.`);
