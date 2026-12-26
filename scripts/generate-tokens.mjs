#!/usr/bin/env node
/**
 * One source of truth, two clients and a generated reference stylesheet.
 *
 * `docs/design-system/tokens.json` is the canonical Signal palette. This script
 * compiles it into what actually gets imported:
 *
 *   apps/web/app/tokens.css       CSS custom properties + the shadcn HSL bridge
 *   apps/web/lib/type-roles.mjs   the `type-<role>` classes
 *   apps/mobile/constants/theme.ts  a typed theme object for React Native
 *
 * and refreshes the token tables and type classes inside docs/design-system/guide.
 *
 * Neither output may be hand-edited. Change the JSON, run the generator, and
 * both clients move together — which is the whole point: a transcribed palette
 * drifts, a generated one cannot.
 *
 *   bun run tokens          rewrite both outputs
 *   bun run tokens:check    fail if either output is stale (wired into lint)
 *
 * Adding a token: put it in tokens.json, give it a home in COLOR_SECTIONS
 * below (the generator refuses to run if a token has no section), say what it is
 * for under `color.usage`, and regenerate. The guide picks it up from there.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderGuide } from "./design-guide.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(here, "..");

export const TOKENS = resolve(REPO_ROOT, "docs/design-system/tokens.json");
export const WEB_OUT = resolve(REPO_ROOT, "apps/web/app/tokens.css");
export const REFERENCE_OUT = resolve(REPO_ROOT, "docs/design-system/tokens.css");
export const MOBILE_OUT = resolve(REPO_ROOT, "apps/mobile/constants/theme.ts");
export const WEB_TYPE_OUT = resolve(REPO_ROOT, "apps/web/lib/type-roles.mjs");
export const GUIDE_TYPE_OUT = resolve(REPO_ROOT, "docs/design-system/guide/assets/type.css");

/** Tailwind's `max-sm`: the narrow sizes apply below this width. */
const NARROW_QUERY = "@media not all and (min-width: 640px)";

/**
 * Colour tokens, grouped and ordered for output. Every key under
 * `color.light` must appear exactly once; an unplaced token is an error, so a
 * token added to the JSON cannot silently miss both clients.
 */
const COLOR_SECTIONS = [
  ["Star-field header", ["sky-bg", "sky-fg", "sky-muted", "sky-field-bg", "sky-field-active-bg", "sky-field-border", "sky-field-border-active"]],
  ["Mobile Home header (opt-in)", ["home-header-bg", "home-header-fg", "home-header-focus", "home-header-border", "home-header-pressed"]],
  ["Plum shadow brand", ["brand-plum", "brand-mid", "brand-black", "brand-edge", "brand-fg", "brand-gradient"]],
  ["Surfaces", ["bg", "bg-subtle", "bg-panel", "bg-inset"]],
  ["Text", ["fg", "fg-secondary", "fg-tertiary"]],
  ["Lines", ["border", "border-strong"]],
  ["Accent", ["accent", "accent-fill", "accent-hover", "accent-fg", "accent-soft", "accent-border"]],
  ["State", ["like", "success", "warning", "danger", "hl-bg", "hl-line", "focus", "overlay"]],
  [
    "Identity",
    ["id-1", "id-1-bg", "id-2", "id-2-bg", "id-3", "id-3-bg", "id-4", "id-4-bg", "id-5", "id-5-bg"],
  ],
  [
    "Header capsule",
    ["nav-glass", "nav-edge", "nav-sheen", "nav-pill", "nav-surface", "nav-shadow"],
  ],
  // The app icon's own night-sky ground. The same in both modes: it belongs
  // to the artwork, not to the theme.
  ["Brand artwork", ["brand-ground"]],
];

/**
 * shadcn's primitives read unprefixed HSL-triplet variables that mean
 * something different from ours (`--accent` is a muted hover surface, not the
 * brand). The bridge is derived from Signal rather than typed out, so it moves
 * with the palette too.
 */
const SHADCN_BRIDGE = [
  ["background", "bg"],
  ["foreground", "fg"],
  ["card", "bg-panel"],
  ["card-foreground", "fg"],
  ["popover", "bg-panel"],
  ["popover-foreground", "fg"],
  ["primary", "accent-fill"],
  ["primary-foreground", "accent-fg"],
  ["secondary", "bg-inset"],
  ["secondary-foreground", "fg"],
  ["muted", "bg-subtle"],
  ["muted-foreground", "fg-secondary"],
  ["accent", "bg-inset"],
  ["accent-foreground", "fg"],
  ["destructive", "danger"],
  // Dark danger is light, so its label is the page ground, not accent-fg.
  ["destructive-foreground", "bg"],
  ["border", "border"],
  ["input", "border-strong"],
  ["ring", "accent"],
];

/** shadcn's own `--radius`. Cards and dialogs, so it tracks r-md. */
const SHADCN_RADIUS = "r-md";

// ---------------------------------------------------------------------------
// helpers
// ---------------------------------------------------------------------------

const ALIAS = /^\{([a-z0-9-]+)\}$/;
const IS_COLOR = /^(#[0-9a-fA-F]{3,8}|rgba?\(|hsla?\()/;

/** `#RRGGBB` → shadcn's space-separated `H S% L%` triplet. */
export function hexToHslTriplet(hex) {
  const raw = hex.replace("#", "");
  const full =
    raw.length === 3
      ? raw
          .split("")
          .map((c) => c + c)
          .join("")
      : raw;
  const r = parseInt(full.slice(0, 2), 16) / 255;
  const g = parseInt(full.slice(2, 4), 16) / 255;
  const b = parseInt(full.slice(4, 6), 16) / 255;

  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;
  if (d !== 0) {
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) (h = (b - r) / d), (h += 2);
    else (h = (r - g) / d), (h += 4);
    h *= 60;
    if (h < 0) h += 360;
  }

  return `${h.toFixed(1)} ${(s * 100).toFixed(1)}% ${(l * 100).toFixed(1)}%`;
}

function assertSectionsCover(tokens) {
  const placed = COLOR_SECTIONS.flatMap(([, names]) => names);
  const declared = Object.keys(tokens.color.light);

  const orphan = declared.filter((name) => !placed.includes(name));
  if (orphan.length > 0) {
    throw new Error(
      `tokens.json declares colour token(s) with no section in the generator: ${orphan.join(", ")}.\n` +
        "Add them to COLOR_SECTIONS in scripts/generate-tokens.mjs so both clients pick them up.",
    );
  }

  const ghost = placed.filter((name) => !declared.includes(name));
  if (ghost.length > 0) {
    throw new Error(
      `COLOR_SECTIONS references token(s) that tokens.json no longer declares: ${ghost.join(", ")}.`,
    );
  }

  for (const mode of ["light", "dark"]) {
    const missing = declared.filter((name) => !(name in tokens.color[mode]));
    if (missing.length > 0) {
      throw new Error(`color.${mode} is missing: ${missing.join(", ")}.`);
    }
  }
}

/** Resolve `{other-token}` aliases against a mode's colour set. */
function resolveAlias(value, mode, tokens) {
  const match = typeof value === "string" && value.match(ALIAS);
  if (!match) return { value, aliasOf: null };
  const target = match[1];
  const resolved = tokens.color[mode][target];
  if (resolved === undefined) {
    throw new Error(`Alias {${target}} does not resolve in color.${mode}.`);
  }
  return { value: resolved, aliasOf: target };
}

const camel = (name) => name.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());

// ---------------------------------------------------------------------------
// apps/web/app/tokens.css
// ---------------------------------------------------------------------------

export function renderCss(tokens) {
  assertSectionsCover(tokens);

  const out = [];
  const push = (line = "") => out.push(line);
  const decl = (name, value) => push(`  --cd-${name}: ${value};`);

  push("/* ============================================================================");
  push("   Cosmic Dolphin — design tokens (direction: Signal)");
  push("");
  push("   Generated from docs/design-system/tokens.json. Do not hand-edit: change the");
  push("   JSON and regenerate, so the spec and the stylesheet cannot drift apart.");
  push("");
  push("   Import at the top of apps/web/app/globals.css, before the Tailwind layers.");
  push("   Every token is prefixed --cd-* because several unprefixed shadcn variables");
  push("   (--accent, --border, --ring) mean something different from ours; the");
  push("   compatibility layer at the bottom of this file bridges the two.");
  push("   ============================================================================ */");
  push("");
  push(":root {");

  push("  /* -------- Type -------- */");
  for (const [role, stack] of Object.entries(tokens.typography.families)) {
    decl(`font-${role}`, stack);
  }
  push("");

  push("  /* -------- Shape -------- */");
  for (const [name, value] of Object.entries(tokens.shape.radius)) {
    decl(name.replace(/^r-/, "radius-"), value);
  }
  push("");

  push("  /* -------- Space (4px base) -------- */");
  for (const [name, value] of Object.entries(tokens.space.scale)) {
    decl(name.replace(/^s-/, "space-"), value);
  }
  decl("measure", tokens.space.measure);
  push("");

  push("  /* -------- Motion -------- */");
  for (const [name, value] of Object.entries(tokens.motion)) {
    decl(name, value);
  }
  push("");

  if (tokens.identity?.navigation) {
    push("  /* -------- Identity-kit navigation lockup -------- */");
    for (const [name, value] of Object.entries(tokens.identity.navigation)) {
      decl(`brand-nav-${name}`, value);
    }
    push("");
  }

  push("  /* -------- Colour · light -------- */");
  renderCssColorSections(tokens, "light", push, decl);

  push("");
  push("  /* -------- Elevation -------- */");
  renderCssElevation(tokens, "light", decl);
  push("}");

  push("");
  push(".dark {");
  push("  /* -------- Colour · dark -------- */");
  renderCssColorSections(tokens, "dark", push, decl);
  push("");
  renderCssElevation(tokens, "dark", decl);
  push("}");

  push("");
  push("/* ----------------------------------------------------------------------------");
  push("   shadcn / Radix compatibility layer");
  push("");
  push("   components/ui/* consume shadcn's HSL-triplet variables. These map them onto");
  push("   Signal so existing primitives inherit the new palette before any of them are");
  push("   rewritten. Note --accent: shadcn uses it for a muted hover surface, so it");
  push("   maps to our --cd-bg-inset, NOT to our brand accent. Reach for the brand");
  push("   accent through Tailwind's `accent` key or var(--cd-accent).");
  push("");
  push("   Delete this block once no component reads the unprefixed variables.");
  push("   ---------------------------------------------------------------------------- */");
  push(":root {");
  renderShadcn(tokens, "light", push);
  push("}");
  push("");
  push(".dark {");
  renderShadcn(tokens, "dark", push);
  push("}");

  return out.join("\n") + "\n";
}

function renderCssColorSections(tokens, mode, push, decl) {
  COLOR_SECTIONS.forEach(([label, names], index) => {
    if (index > 0) push("");
    push(`  /* ${label} */`);
    for (const name of names) decl(name, tokens.color[mode][name]);
  });
}

function renderCssElevation(tokens, mode, decl) {
  for (const [name, value] of Object.entries(tokens.elevation[mode])) {
    const match = typeof value === "string" && value.match(ALIAS);
    decl(name, match ? `var(--cd-${match[1]})` : value);
  }
}

function renderShadcn(tokens, mode, push) {
  for (const [shadcn, signal] of SHADCN_BRIDGE) {
    push(`  --${shadcn}: ${hexToHslTriplet(tokens.color[mode][signal])};`);
  }
  push(`  --radius: ${tokens.shape.radius[SHADCN_RADIUS]};`);
}

// ---------------------------------------------------------------------------
// type roles: one class each, for apps/web and for the guide
// ---------------------------------------------------------------------------

/**
 * `{ ".type-page": { "font-size": "28px", … } }` for every role that is not
 * retired. `lead` also gets its narrow size as a class, for a layout that
 * switches on its column and not the window. It sets the size and nothing else:
 * behind a query it sorts after plain utilities, and must not undo one.
 */
function typeRules(tokens) {
  // In rem, so text follows the size a reader sets in the browser.
  const rem = (size) => `${Number.parseFloat(size) / 16}rem`;
  const { families, scale, compact } = tokens.typography;
  const current = Object.keys(scale).filter((role) => !scale[role].retired);
  for (const [role, { retired }] of Object.entries(scale)) {
    if (retired && !current.includes(retired)) {
      throw new Error(`typography.scale.${role}.retired names no current role: ${retired}.`);
    }
  }

  const rules = {};
  for (const role of current) {
    const spec = scale[role];
    const narrow = compact?.scale[role] && rem(compact.scale[role].size);
    const [, ...fallbacks] = families[spec.family].split(",");
    const rule = {
      "font-family": [`var(--cd-font-${spec.family})`, ...fallbacks].join(","),
      "font-size": rem(spec.size),
      "line-height": spec.line,
      "font-weight": String(spec.weight),
      "letter-spacing": spec.tracking ?? "normal",
      ...(spec.style && { "font-style": spec.style }),
    };
    rules[`.type-${role}`] = narrow ? { ...rule, [NARROW_QUERY]: { "font-size": narrow } } : rule;
    if (role === "lead" && narrow) rules[".type-lead-narrow"] = { "font-size": narrow };
  }
  return rules;
}

/** Imported by the Tailwind config, which adds the rules, and by `cn`. */
export function renderTypeModule(tokens) {
  const rules = typeRules(tokens);
  const names = Object.keys(rules).map((selector) => selector.slice(".type-".length));
  return [
    "// Generated from docs/design-system/tokens.json by `bun run tokens`. Do not edit.",
    "",
    "/** Every `type-*` class there is, without the prefix. */",
    `export const TYPE_CLASSES = ${JSON.stringify(names)};`,
    "",
    "/** Added to Tailwind's components layer, so a utility beside a role wins. */",
    `export const TYPE_RULES = ${JSON.stringify(rules, null, 2)};`,
    "",
  ].join("\n");
}

/** The same rules as plain CSS, for the guide's hand-written pages. */
export function renderTypeClasses(tokens) {
  const block = (selector, rule) => {
    const lines = Object.entries(rule).filter(([, value]) => typeof value === "string")
      .map(([property, value]) => `  ${property}: ${value};`);
    return `${selector} {\n${lines.join("\n")}\n}`;
  };
  const out = ["/* Generated from docs/design-system/tokens.json by `bun run tokens`. Do not edit. */"];
  for (const [selector, rule] of Object.entries(typeRules(tokens))) {
    out.push(block(selector, rule));
    if (rule[NARROW_QUERY]) out.push(`${NARROW_QUERY} {\n${block(selector, rule[NARROW_QUERY])}\n}`);
  }
  return out.join("\n") + "\n";
}

// ---------------------------------------------------------------------------
// apps/mobile/constants/theme.ts
// ---------------------------------------------------------------------------

const px = (value) => Number.parseFloat(String(value).replace("px", ""));

/**
 * CSS-valued gradients/shadows are omitted from numeric native exports.
 * Parity renderers must translate these effects with platform adapters; their
 * omission from the serialized theme does not remove them from the reference.
 */
function mobileColorTokens(tokens) {
  return COLOR_SECTIONS.flatMap(([, names]) => names).filter((name) =>
    IS_COLOR.test(tokens.color.light[name]),
  );
}

function resolvedPalette(palette, context) {
  const resolveColor = (name, seen = new Set()) => {
    if (!Object.hasOwn(palette, name) || seen.has(name)) {
      throw new Error(`Alias {${name}} is missing or circular in ${context}.`);
    }
    const alias = typeof palette[name] === "string" && palette[name].match(ALIAS);
    return alias ? resolveColor(alias[1], new Set([...seen, name])) : palette[name];
  };
  return Object.fromEntries(Object.keys(palette).map(name => [name, resolveColor(name)]));
}

export function renderMobileTheme(tokens) {
  assertSectionsCover(tokens);
  const canonical = { ...tokens, color: {
    light: resolvedPalette(tokens.color.light, "color.light"),
    dark: resolvedPalette(tokens.color.dark, "color.dark"),
  } };
  for (const mode of ["light", "dark"]) {
    const unknown = Object.keys(tokens.color.mobile?.[mode] ?? {}).filter(
      name => !Object.hasOwn(tokens.color.light, name),
    );
    if (unknown.length) throw new Error(`color.mobile.${mode} has unknown canonical keys: ${unknown.join(", ")}.`);
  }
  tokens = { ...tokens, color: {
    light: { ...tokens.color.light, ...tokens.color.mobile?.light },
    dark: { ...tokens.color.dark, ...tokens.color.mobile?.dark },
  } };

  for (const mode of ["light", "dark"]) {
    tokens.color[mode] = resolvedPalette(tokens.color[mode], `color.mobile.${mode}`);
  }
  const names = mobileColorTokens(tokens);
  const skipped = COLOR_SECTIONS.flatMap(([, n]) => n).filter((n) => !names.includes(n));

  const out = [];
  const push = (line = "") => out.push(line);

  push("/**");
  push(" * Cosmic Dolphin — Signal theme for React Native.");
  push(" *");
  push(" * GENERATED FILE — do not edit. Every value here comes from");
  push(" * docs/design-system/tokens.json, the same source apps/web/app/tokens.css is");
  push(" * built from. Platform differences are explicit overrides, not implicit parity.");
  push(" *");
  push(" *   bun run tokens          regenerate");
  push(" *   bun run tokens:check    fail if this file is stale");
  push(" *");
  push(` * Left out on purpose: ${skipped.join(", ")} and the elevation tokens are CSS`);
  push(" * gradients and box-shadows; native adapters must translate them explicitly.");
  push(" * `type` is the web's scale with its values for small screens. A color.mobile");
  push(" * override, if there ever is one, lands in `colors`.");
  push(" */");
  push("");

  push("export const colors = {");
  for (const mode of ["light", "dark"]) {
    push(`  ${mode}: {`);
    for (const [label, sectionNames] of COLOR_SECTIONS) {
      const usable = sectionNames.filter((name) => names.includes(name));
      if (usable.length === 0) continue;
      push(`    /* ${label} */`);
      for (const name of usable) {
        push(`    ${camel(name)}: '${tokens.color[mode][name]}',`);
      }
    }
    push("  },");
  }
  push("} as const;");
  push("");

  push("/** Shadows, as CSS values for React Native's `boxShadow`. */");
  push("export const effects = {");
  for (const mode of ["light", "dark"]) {
    push(`  ${mode}: {`);
    for (const [name, raw] of Object.entries({ ...tokens.elevation.light, ...tokens.elevation[mode] })) {
      const { value } = resolveAlias(raw, mode, canonical);
      const effect = value.replace(/var\(--cd-([a-z0-9-]+)\)/g, (_, key) => canonical.color[mode][key]);
      push(`    ${camel(name)}: ${JSON.stringify(effect)},`);
    }
    push("  },");
  }
  push("} as const;");
  push("");

  push("export type ColorSchemeName = keyof typeof colors;");
  push("export type ThemeColors = (typeof colors)[ColorSchemeName];");
  push("export type ColorToken = keyof ThemeColors;");
  push("");

  push("/** Shape: 6 compact controls, 8 fields/panels, 12 sheet top corners. */");
  push("export const radius = {");
  for (const [name, value] of Object.entries(tokens.shape.radius)) {
    push(`  ${camel(name.replace(/^r-/, ""))}: ${px(value)},`);
  }
  push("} as const;");
  push("");

  push("/** 4px base scale. Lay groups out with `gap`, never stacked margins. */");
  push("export const space = {");
  for (const [name, value] of Object.entries(tokens.space.scale)) {
    push(`  ${camel(name.replace("-", ""))}: ${px(value)},`);
  }
  push("} as const;");
  push("");

  if (tokens.identity?.navigation) {
    push("/** Approved identity-kit lockup; em offsets scale with the name's rendered font. */");
    push("export const navigationBrand = {");
    for (const [name, value] of Object.entries(tokens.identity.navigation)) {
      const em = typeof value === "string" && value.endsWith("em");
      const key = camel(name) + (em ? "Em" : "");
      push(`  ${key}: ${typeof value === "number" ? value : Number.parseFloat(value)},`);
    }
    push("} as const;");
    push("");
  }

  push("/** The raw CSS stacks. `constants/fonts.ts` maps them to platform families. */");
  push("export const fontStacks = {");
  for (const [role, stack] of Object.entries(tokens.typography.families)) {
    push(`  ${role}: ${JSON.stringify(stack)},`);
  }
  push("} as const;");
  push("");
  push("export type FontRole = keyof typeof fontStacks;");
  push("");

  push("/**");
  push(" * The type scale. `family` is the role, not a font name — resolve it through");
  push(" * `textStyle(role)` in `constants/fonts.ts`. Serif is content the user evaluates, sans is");
  push(" * everything the user operates; never a serif button, never a sans title.");
  push(" */");
  const writeType = (name, scale) => {
    const numeric = value => Number(value.toFixed(6));
    push(`export const ${name} = {`);
    for (const [role, spec] of Object.entries(scale)) {
      const size = px(spec.size);
      const parts = [
        `family: '${spec.family}' as FontRole`,
        `fontSize: ${size}`,
        `lineHeight: ${numeric(size * Number(spec.line))}`,
        `fontWeight: '${spec.weight}' as const`,
      ];
      if (spec.transform) parts.push(`textTransform: '${spec.transform}' as const`);
      if (spec.tracking) {
        const em = Number.parseFloat(spec.tracking);
        parts.push(`letterSpacing: ${numeric(size * em)}`);
      }
      if (spec.style) parts.push(`fontStyle: '${spec.style}' as const`);
      push(`  ${camel(role)}: { ${parts.join(", ")} },`);
    }
    push("} as const;");
    push("");
  };

  const compact = tokens.typography.compact?.scale ?? {};
  for (const role of Object.keys(compact)) {
    if (!Object.hasOwn(tokens.typography.scale, role)) {
      throw new Error(`typography.compact.scale has unknown role: ${role}`);
    }
  }
  writeType("type", Object.fromEntries(Object.entries(tokens.typography.scale)
    .map(([role, spec]) => [role, { ...spec, ...compact[role] }])));
  push("export type TypeRole = keyof typeof type;");
  push("");

  push("/** Motion is for continuity, not delight. Durations in ms. */");
  push("export const motion = {");
  push(`  duration: ${px(tokens.motion.duration.replace("ms", ""))},`);
  push(`  durationFast: ${px(tokens.motion["duration-fast"].replace("ms", ""))},`);
  const bezier = tokens.motion.ease.match(/cubic-bezier\(([^)]+)\)/);
  push(`  easing: [${bezier[1].split(",").map((n) => Number.parseFloat(n)).join(", ")}] as const,`);
  push("} as const;");
  push("");

  push("export const theme = { colors, radius, space, type, fontStacks, motion } as const;");

  return out.join("\n") + "\n";
}

// ---------------------------------------------------------------------------
// main
// ---------------------------------------------------------------------------

export function build() {
  const tokens = JSON.parse(readFileSync(TOKENS, "utf8"));
  // Aliases are resolved per output; validate them once here so a broken alias
  // fails loudly instead of shipping a `var()` that resolves to nothing.
  for (const mode of ["light", "dark"]) {
    for (const value of Object.values(tokens.elevation[mode])) {
      resolveAlias(value, mode, tokens);
    }
  }
  return [
    [WEB_OUT, renderCss(tokens)],
    [REFERENCE_OUT, renderCss(tokens)],
    [MOBILE_OUT, renderMobileTheme(tokens)],
    [WEB_TYPE_OUT, renderTypeModule(tokens)],
    [GUIDE_TYPE_OUT, renderTypeClasses(tokens)],
    ...renderGuide(tokens),
  ];
}

function main(check) {
  const outputs = build();
  const stale = [];

  for (const [path, content] of outputs) {
    let current = null;
    try {
      current = readFileSync(path, "utf8");
    } catch {
      /* missing counts as stale */
    }
    if (current === content) continue;
    if (check) {
      stale.push(relative(REPO_ROOT, path));
    } else {
      writeFileSync(path, content);
      console.log(`tokens — wrote ${relative(REPO_ROOT, path)}`);
    }
  }

  if (check && stale.length > 0) {
    console.error("\ntokens:check — generated output is stale:\n");
    for (const path of stale) console.error(`  ${path}`);
    console.error("\nRun `bun run tokens` from the repo root and commit the result.\n");
    process.exit(1);
  }

  console.log(
    check
      ? `tokens:check — ${outputs.length} generated file(s) match docs/design-system/tokens.json.`
      : "tokens — both clients and the design guide regenerated from docs/design-system/tokens.json.",
  );
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  main(process.argv.includes("--check"));
}
