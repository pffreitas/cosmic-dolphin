import postcss, { type AtRule, type Rule } from "postcss";
import tailwindcss from "tailwindcss";
import { beforeAll, describe, expect, it } from "vitest";

import tailwindConfig from "../../tailwind.config";
import { cn } from "@/lib/utils";

const ROLES = ["title-1", "lead", "page", "title-2", "title-3", "reader", "quote", "body", "body-sm", "meta", "section", "label"];
const CLASSES = [...ROLES.map((role) => `type-${role}`), "type-lead-narrow"];
const RETIRED = ["display", "edition", "feed-row", "saving", "reader-heading", "reader-subheading", "brief-summary", "brief-key-point"];
const OVERRIDES = ["font-medium", "leading-none", "font-sans", "italic"];

describe("cn and the type roles", () => {
  it("keeps only the later of two roles", () => {
    expect(cn("type-meta", "type-body")).toBe("type-body");
    for (const earlier of CLASSES) {
      for (const later of ROLES.map((role) => `type-${role}`)) expect(cn(earlier, later)).toBe(later);
    }
  });

  it("does not let the narrow lead size take a role away", () => {
    expect(cn("type-lead", "type-lead-narrow")).toBe("type-lead type-lead-narrow");
  });

  it("keeps the narrow lead beside the wide one behind its query", () => {
    const classes = "type-lead [@container_(max-width:36rem)]:type-lead-narrow";
    expect(cn(classes)).toBe(classes);
  });

  it("leaves weight, leading, family, style, size and colour beside a role", () => {
    const classes = "type-body font-medium leading-none font-sans italic text-fg-secondary text-[color:var(--cd-fg)]";
    expect(cn(classes)).toBe("type-body font-medium leading-none font-sans italic text-[color:var(--cd-fg)]");
    expect(cn("font-medium leading-none text-accent", "type-title-3")).toBe("font-medium leading-none text-accent type-title-3");
  });
});

describe("compiled type classes", () => {
  let root: postcss.Root;
  /** Source order of each top-level rule, so "later wins" can be asserted. */
  const position = (selector: string) => root.nodes.findIndex((node) => node.type === "rule" && node.selector === selector);
  const declarations = (rule: Rule) => Object.fromEntries(rule.nodes.flatMap((node) => (node.type === "decl" ? [[node.prop, node.value]] : [])));
  const base = (name: string) => declarations(root.nodes[position(`.${name}`)] as Rule);

  beforeAll(async () => {
    const raw = [...CLASSES, ...RETIRED.map((role) => `type-${role}`), ...OVERRIDES, "[@container_(max-width:36rem)]:type-lead-narrow"].join(" ");
    const config = { ...tailwindConfig, content: [{ raw, extension: "html" }] } as unknown as Parameters<typeof tailwindcss>[0];
    const { css } = await postcss([tailwindcss(config)]).process("@tailwind components;\n@tailwind utilities;", { from: undefined });
    root = postcss.parse(css);
  });

  it("sets family, size, line, weight and tracking in one class", () => {
    expect(base("type-title-1")).toEqual({
      "font-family": 'var(--cd-font-serif),Georgia,"Times New Roman",serif',
      "font-size": "2.75rem",
      "line-height": "1.1",
      "font-weight": "600",
      "letter-spacing": "-0.022em",
    });
    expect(base("type-quote")["font-style"]).toBe("italic");
    expect(base("type-label")).toMatchObject({ "font-size": "0.75rem", "letter-spacing": "normal" });
    expect(base("type-lead-narrow")).toEqual({ "font-size": "1.75rem" });
  });

  it("sets every size in rem, so text follows the browser's text size", () => {
    root.walkDecls("font-size", (decl) => expect(decl.value).toMatch(/^[\d.]+rem$/));
  });

  it("generates no class for a retired role", () => {
    for (const role of RETIRED) expect(position(`.type-${role}`)).toBe(-1);
  });

  it("takes the narrow size below 640px by itself", () => {
    const narrow: Record<string, string> = {};
    root.walkAtRules("media", (media: AtRule) => {
      expect(media.params).toBe("not all and (min-width: 640px)");
      media.walkRules((rule) => { narrow[rule.selector] = declarations(rule)["font-size"]; });
    });
    expect(narrow).toEqual({ ".type-title-1": "2rem", ".type-lead": "1.75rem", ".type-page": "1.5rem", ".type-reader": "1.0625rem" });
  });

  it("puts every role, narrow sizes too, before the utilities that may override it", () => {
    const roleAt = CLASSES.map((name) => position(`.${name}`));
    expect(Math.min(...roleAt)).toBeGreaterThanOrEqual(0);
    for (const utility of OVERRIDES) expect(position(`.${utility}`)).toBeGreaterThan(Math.max(...roleAt));
  });

  it("changes only the size behind the column query, which sorts after the utilities", () => {
    const set: string[] = [];
    root.walkAtRules("container", (query) => query.walkDecls((decl) => { set.push(decl.prop); }));
    expect(set).toEqual(["font-size"]);
  });
});
