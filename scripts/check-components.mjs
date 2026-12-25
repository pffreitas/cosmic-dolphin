#!/usr/bin/env node
/**
 * One set of parts per platform, enforced.
 *
 * docs/design-system/components.json lists every part and app component. This
 * script fails when that list and the code disagree, and when a screen draws a
 * control itself instead of using a part:
 *
 *   - a listed file does not exist, or a file in `ui` is not listed
 *   - a platform has no version and nobody wrote why
 *   - a part is not described in components.md, or a section there has no part
 *   - a file outside `ui` uses a raw control and is not on the exceptions list
 *   - an exception names a control its file no longer uses
 *
 * An exception needs a reason, or the plan step that removes it. So the list
 * only gets longer on purpose, and every finished step makes it shorter.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, sep } from "node:path";
import { fileURLToPath } from "node:url";

export const LIST = "docs/design-system/components.json";
const GUIDE = "docs/design-system/components.md";
/** Sections of the guide that describe no single part. */
const OTHER_SECTIONS = ["Remaining primitives"];

const names = (list) => new RegExp(`^(?:${list})$`);
const PLATFORMS = {
  web: {
    root: "apps/web",
    scan: ["app", "components"],
    skip: /^(?:app\/dev|components\/(?:ui|ai-elements|design-system-prototype|home-brief-prototype))\//,
    tags: /<(button|input|textarea|select|dialog)\b/g,
    imported: (from) =>
      // Slot and the state hook draw nothing.
      /^@radix-ui\/react-(?!slot$|use-)/.test(from) ? () => from : null,
  },
  mobile: {
    root: "apps/mobile",
    scan: ["app", "components", "contexts", "hooks", "lib"],
    skip: /^(?:app\/dev|components\/ui)\//,
    imported: (from) => {
      if (from === "react-native") {
        const raw = names("Pressable|Touchable\\w+|TextInput|Modal|ActivityIndicator|ActionSheetIOS|Alert|Switch|Button");
        return (name) => (raw.test(name) ? name : null);
      }
      if (from.startsWith("@expo/vector-icons")) return () => "@expo/vector-icons";
      if (/(?:^|\/)ui\/Signal$/.test(from)) return () => "Signal";
      if (/(?:^|\/)Primitives$/.test(from)) return () => "Primitives";
      return null;
    },
  },
};

const posix = (path) => path.split(sep).join("/");

function sources(root, dir, out = []) {
  const abs = join(root, dir);
  if (!existsSync(abs)) return out;
  for (const entry of readdirSync(abs, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name === "__tests__") continue;
    const path = posix(join(dir, entry.name));
    if (entry.isDirectory()) sources(root, path, out);
    else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) out.push(path);
  }
  return out;
}

/** Comments may talk about a `<button>`. A URL's `//` follows a colon and stays. */
const withoutComments = (text) =>
  text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|[^:"'`])\/\/.*$/gm, "$1");

/** The raw controls a file uses, sorted. */
export function rawControls(platform, text) {
  const { tags, imported } = PLATFORMS[platform];
  const code = withoutComments(text);
  const found = new Set();
  if (tags) for (const [, tag] of code.matchAll(tags)) found.add(`<${tag}>`);
  for (const [, type, clause, from] of code.matchAll(/\b(?:import|export)\s+(type\s+)?([\w*{}\s,$]+?)\s+from\s*["']([^"']+)["']/g)) {
    const control = type ? null : imported(from);
    if (!control) continue;
    for (const part of clause.replace(/[{}]/g, ",").split(",").map((name) => name.trim())) {
      if (!part || part.startsWith("type ")) continue;
      const name = control(part.split(/\s+as\s+/)[0]);
      if (name) found.add(name);
    }
  }
  return [...found].sort();
}

/** "Input, Textarea, Select" describes three parts. */
const sections = (markdown) => [...markdown.matchAll(/^## (.+)$/gm)].map(([, title]) => title.trim());

export function checkComponents(root) {
  const errors = [];
  const list = JSON.parse(readFileSync(join(root, LIST), "utf8"));
  const guide = sections(readFileSync(join(root, GUIDE), "utf8"));
  const parts = Object.entries(list.components);

  for (const [name, part] of parts) {
    if (part.group !== "base" && part.group !== "product") errors.push(`${name}: group must be "base" or "product"`);
    for (const platform of Object.keys(PLATFORMS)) {
      if (part[platform] === undefined) errors.push(`${name}: say which ${platform} file it is, or null`);
      if (part[platform] === null && !part.why) errors.push(`${name}: has no ${platform} file, so it needs a "why"`);
      for (const file of [part[platform] ?? []].flat()) {
        const path = `${PLATFORMS[platform].root}/components/${file}`;
        if (!existsSync(join(root, path))) errors.push(`${name}: ${path} does not exist`);
      }
    }
    if (part.guide && !guide.includes(part.guide)) errors.push(`${name}: ${GUIDE} has no section "${part.guide}"`);
  }
  for (const title of guide) {
    if (!OTHER_SECTIONS.includes(title) && !parts.some(([, part]) => part.guide === title)) errors.push(`${GUIDE}: section "${title}" has no part in ${LIST}`);
  }

  for (const [platform, { root: app, scan, skip }] of Object.entries(PLATFORMS)) {
    const listed = new Set([...parts.flatMap(([, part]) => part[platform] ?? []), ...Object.keys(list.notParts?.[platform] ?? {})]);
    const ui = existsSync(join(root, app, "components/ui")) ? readdirSync(join(root, app, "components/ui"), { withFileTypes: true }) : [];
    for (const entry of ui) {
      if (entry.isFile() && /\.tsx?$/.test(entry.name) && !listed.has(`ui/${entry.name}`)) errors.push(`${app}/components/ui/${entry.name}: not in ${LIST}`);
    }

    const exceptions = list.exceptions?.[platform] ?? {};
    const seen = new Set();
    for (const file of scan.flatMap((dir) => sources(join(root, app), dir))) {
      if (skip.test(file)) continue;
      const used = rawControls(platform, readFileSync(join(root, app, file), "utf8"));
      const allowed = exceptions[file]?.uses ?? [];
      seen.add(file);
      const extra = used.filter((control) => !allowed.includes(control));
      const stale = allowed.filter((control) => !used.includes(control));
      if (extra.length) errors.push(`${app}/${file}: uses ${extra.join(", ")}. Use a part from ${app}/components/ui instead`);
      if (stale.length) errors.push(`${app}/${file}: no longer uses ${stale.join(", ")}. Remove it from the exceptions in ${LIST}`);
    }
    for (const [file, { why, step }] of Object.entries(exceptions)) {
      if (!seen.has(file)) errors.push(`${app}/${file}: is an exception in ${LIST}, but is not a checked file`);
      if (!why && !step) errors.push(`${app}/${file}: its exception needs a "why", or the "step" that removes it`);
    }
  }
  return errors;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const errors = checkComponents(root);
  if (errors.length) {
    console.error(`components:check found ${errors.length} problem(s).\n\n${errors.map((error) => `  ${error}`).join("\n")}\n`);
    process.exit(1);
  }
  const { components, exceptions } = JSON.parse(readFileSync(join(root, LIST), "utf8"));
  const waiting = Object.values(exceptions.mobile).filter(({ step }) => step).length;
  console.log(`components:check: ${Object.keys(components).length} components listed, ${waiting} mobile files still to move.`);
}
