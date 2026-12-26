/**
 * The generated parts of docs/design-system/guide.
 *
 * Guide pages are written by hand. Token tables, contrast ratios and page
 * navigation inside them are not: each sits between a pair of markers
 *
 *   <!-- generated:colours surfaces -->  …  <!-- /generated -->
 *
 * and is rewritten from tokens.json by `bun run tokens`. `bun run tokens:check`
 * fails when a page is stale, so the guide cannot quote a retired value.
 */

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

export const GUIDE = resolve(dirname(fileURLToPath(import.meta.url)), "../docs/design-system/guide");

export const PAGES = [
  ["index.html", "Start here"],
  ["principles.html", "Principles and guidelines"],
  ["tokens.html", "Colour and tokens"],
  ["typography.html", "Typography"],
  ["layout.html", "Layout"],
  ["motion.html", "Motion"],
  ["components.html", "Base components"],
  ["patterns.html", "Domain components"],
  ["native.html", "Mobile app"],
];

const COLOUR_GROUPS = {
  surfaces: ["bg", "bg-subtle", "bg-panel", "bg-inset"],
  text: ["fg", "fg-secondary", "fg-tertiary"],
  lines: ["border", "border-strong"],
  accent: ["accent", "accent-fill", "accent-hover", "accent-fg", "accent-soft", "accent-border"],
  state: ["like", "success", "warning", "danger", "hl-bg", "hl-line", "focus", "overlay"],
  identity: [1, 2, 3, 4, 5].flatMap((slot) => [`id-${slot}`, `id-${slot}-bg`]),
  chrome: [
    "nav-surface", "nav-sheen", "nav-pill",
    "sky-bg", "sky-fg", "sky-muted", "sky-field-bg", "sky-field-active-bg", "sky-field-border", "sky-field-border-active",
  ],
  brand: ["brand-ground", "brand-plum", "brand-mid", "brand-black", "brand-edge", "brand-fg"],
};

/** Colours with a Tailwind key. The rest are read as `[color:var(--cd-…)]`. */
const TAILWIND = {
  bg: "bg-bg", "bg-subtle": "bg-bg-subtle", "bg-panel": "bg-bg-panel", "bg-inset": "bg-bg-inset",
  fg: "text-fg", "fg-secondary": "text-fg-secondary", "fg-tertiary": "text-fg-tertiary",
  border: "border-line", "border-strong": "border-line-strong",
  accent: "text-accent", "accent-fill": "bg-accent-fill", "accent-hover": "hover:bg-accent-hover",
  "accent-fg": "text-accent-fg", "accent-soft": "bg-accent-soft", "accent-border": "border-accent-border",
  like: "text-like",
};
const arbitrary = (name) =>
  `${/bg$|surface|overlay|sheen|pill|ground/.test(name) ? "bg" : /line$|border/.test(name) ? "border" : "text"}-[color:var(--cd-${name})]`;

const camel = (name) => name.replace(/-([a-z0-9])/g, (_, c) => c.toUpperCase());
const escape = (value) => String(value).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const code = (value) => `<code>${escape(value)}</code>`;
const table = (head, rows, className = "") =>
  `<div class="scroll"><table${className ? ` class="${className}"` : ""}>\n<thead><tr>${head.map((cell) => `<th scope="col">${cell}</th>`).join("")}</tr></thead>\n<tbody>\n${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("\n")}\n</tbody></table></div>`;

const channel = (value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4);
const luminance = (hex) => {
  const [r, g, b] = [1, 3, 5].map((at) => channel(parseInt(hex.slice(at, at + 2), 16) / 255));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export const contrast = (a, b) => {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
};

/** Every colour says what it is for, or is listed as legacy. No third state. */
export function assertColourUsage(tokens) {
  const { usage, legacy, light } = tokens.color;
  const undecided = Object.keys(light).filter((name) => Boolean(usage[name]) === legacy.includes(name));
  if (undecided.length > 0) {
    throw new Error(`Give each colour a line in tokens.json color.usage, or list it in color.legacy: ${undecided.join(", ")}.`);
  }
  const shown = Object.values(COLOUR_GROUPS).flat();
  const hidden = Object.keys(usage).filter((name) => !shown.includes(name));
  if (hidden.length > 0) throw new Error(`Add to COLOUR_GROUPS in scripts/design-guide.mjs: ${hidden.join(", ")}.`);
}

function colours(tokens, group) {
  const { light, dark, usage } = tokens.color;
  const swatch = (value) => `<span class="swatch" style="background:${value}"></span>${code(value)}`;
  return table(
    ["Token", "Light", "Dark", "Use", "Web class, then native"],
    COLOUR_GROUPS[group].map((name) => [
      code(`--cd-${name}`), swatch(light[name]), swatch(dark[name]),
      escape(usage[name]), `${code(TAILWIND[name] ?? arbitrary(name))}<br>${code(`colors.${camel(name)}`)}`,
    ]),
    "tokens",
  );
}

const PAIRS = [
  ["fg", "bg", 4.5], ["fg-secondary", "bg", 4.5], ["fg-tertiary", "bg", 4.5], ["fg-tertiary", "bg-inset", 4.5],
  ["accent", "bg", 4.5], ["accent", "accent-soft", 4.5], ["accent-fg", "accent-fill", 4.5], ["accent-fg", "accent-hover", 4.5],
  ["danger", "bg-inset", 4.5], ["accent-fill", "bg", 3], ["accent-fill", "bg-panel", 3], ["focus", "bg-inset", 3],
];
const ratios = (tokens) =>
  table(
    ["Pair", "Needs", "Light", "Dark"],
    PAIRS.map(([ink, ground, floor]) => [
      `${code(ink)} on ${code(ground)}`, `${floor}:1`,
      ...["light", "dark"].map((mode) => `${contrast(tokens.color[mode][ink], tokens.color[mode][ground]).toFixed(1)}:1`),
    ]),
  );

/** The compact size switches where the shipped screen switches, not at one shared breakpoint. */
const COMPACT_PREFIX = { display: "max-[640px]:", lead: "[@container_(max-width:36rem)]:" };
export function typeClasses(tokens, role) {
  const spec = tokens.typography.scale[role];
  const compact = tokens.typography.compact.scale[role]?.size;
  const tidy = (value) => value.replace(/(^|-)0\./, "$1.");
  return [
    `font-${spec.family}`, `text-[${spec.size}]`,
    { 500: "font-medium", 600: "font-semibold" }[spec.weight],
    spec.style === "italic" && "italic",
    `leading-[${spec.line}]`,
    spec.tracking && `tracking-[${tidy(spec.tracking)}]`,
    compact && `${COMPACT_PREFIX[role] ?? "max-sm:"}text-[${compact}]`,
  ].filter(Boolean).join(" ");
}
function typeRoles(tokens, family) {
  const { scale, roles, compact } = tokens.typography;
  return Object.entries(scale)
    .filter(([role, spec]) => spec.family === family && !roles[role].startsWith("Legacy"))
    .map(([role, spec]) => {
      const style = `font:${spec.style ?? "normal"} ${spec.weight} ${spec.size}/${spec.line} var(--cd-font-${spec.family});letter-spacing:${spec.tracking ?? "normal"}`;
      const small = compact.scale[role]?.size;
      return `<article class="role" id="type-${role}">
<p class="sample" style='${style}'>${family === "serif" ? "What the reader came for" : "What the reader works with"}</p>
<p><b>${role}</b> · ${spec.size}${small ? ` (${small} when narrow)` : ""} · line ${spec.line} · weight ${spec.weight}${spec.tracking ? ` · tracking ${spec.tracking}` : ""}</p>
<p>${escape(roles[role])}</p>
<p>${code(typeClasses(tokens, role))}</p>
</article>`;
    })
    .join("\n");
}

const RADIUS_CLASS = { "r-xs": "rounded-xs", "r-sm": "rounded-sm", "r-md": "rounded-md", "r-lg": "rounded-lg", "r-pill": "rounded-pill" };
const RADIUS_USE = {
  "r-xs": "Kbd, favicon chip, highlight, the box around a focused text link",
  "r-sm": "Every button but the primary, menu items, Library thumbnails",
  "r-md": "Fields, panels, callouts, dialogs, menus, story images",
  "r-lg": "Shelf cards, the answer panel, top corners of a phone sheet",
  "r-brand": "The landing logo lockup. Nothing else",
  "r-pill": "Primary button, tags, avatars, segmented controls, the capture field",
  "r-masthead": "Bottom corners of the native star-field header",
};
const radius = (tokens) =>
  table(["Token", "Value", "Web class", "Native", "Use"], Object.entries(tokens.shape.radius).map(([name, value]) => [
    code(`--cd-${name.replace("r-", "radius-")}`), `<span class="corner" style="border-radius:${value}"></span>${value}`,
    RADIUS_CLASS[name] ? code(RADIUS_CLASS[name]) : "none", code(`radius.${name.slice(2)}`), RADIUS_USE[name],
  ]));
const space = (tokens) =>
  table(["Token", "Value", "Tailwind step", "Native"], Object.entries(tokens.space.scale).map(([name, value]) => [
    code(`--cd-${name.replace("s-", "space-")}`), `<span class="bar" style="width:${value}"></span>${value}`,
    code(String(parseFloat(value) / 4)), code(`space.${name.replace("-", "")}`),
  ]));
const SHADOW_USE = {
  "shadow-popover": "Menus, select lists, tooltips, toasts",
  "shadow-dialog": "Dialogs, sheets, the command palette",
  "shadow-floating-nav": "The floating menu button on phones",
  "shadow-segment": "The selected segment",
};
const elevation = (tokens) =>
  table(["Token", "Looks like", "Use", "Light value", "Dark value"], Object.keys(SHADOW_USE).map((name) => [
    code(`--cd-${name}`), `<span class="lift" style="box-shadow:var(--cd-${name})"></span>`, SHADOW_USE[name],
    code(tokens.elevation.light[name]), code(tokens.elevation.dark[name] ?? tokens.elevation.light[name]),
  ]), "shadows");
const motion = (tokens) =>
  table(["Token", "Value", "Web class", "Native", "Use"], [
    [code("--cd-duration-fast"), tokens.motion["duration-fast"], code("duration-cd-fast"), code("motion.durationFast"), "Colour, background, opacity"],
    [code("--cd-duration"), tokens.motion.duration, code("duration-cd"), code("motion.duration"), "Position and size"],
    [code("--cd-ease"), code(tokens.motion.ease), code("ease-cd"), code("motion.easing"), "Every transition above"],
  ]);
const legacy = (tokens) => `<p>${tokens.color.legacy.map((name) => code(`--cd-${name}`)).join(", ")}</p>`;

function navigation(file, html) {
  const sections = [...html.matchAll(/<h2 id="([^"]+)">([\s\S]*?)<\/h2>/g)];
  return `<ul>\n${PAGES.map(([page, title]) =>
    page === file
      ? `<li><a href="${page}" aria-current="page">${title}</a>\n<ul>\n${sections.map(([, id, name]) => `<li><a href="#${id}">${name.replace(/<[^>]+>/g, "")}</a></li>`).join("\n")}\n</ul></li>`
      : `<li><a href="${page}">${title}</a></li>`,
  ).join("\n")}\n</ul>`;
}

const REGIONS = { colours, ratios, type: typeRoles, radius, space, elevation, motion, legacy };
const REGION = /(<!-- generated:([a-z]+)(?: ([a-z-]+))? -->)[\s\S]*?(<!-- \/generated -->)/g;

export function renderPage(file, html, tokens) {
  return html.replace(REGION, (_, open, kind, argument, close) => {
    const body = kind === "navigation" ? navigation(file, html) : REGIONS[kind]?.(tokens, argument);
    if (!body) throw new Error(`${file} asks for an unknown generated region: ${kind}.`);
    return `${open}\n${body}\n${close}`;
  });
}

export function renderGuide(tokens) {
  assertColourUsage(tokens);
  if (!existsSync(GUIDE)) return [];
  return readdirSync(GUIDE).filter((name) => name.endsWith(".html")).sort().map((name) => {
    const path = resolve(GUIDE, name);
    return [path, renderPage(name, readFileSync(path, "utf8"), tokens)];
  });
}
