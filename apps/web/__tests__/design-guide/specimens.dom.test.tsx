import * as React from "react";
import type { AnchorHTMLAttributes, ReactNode } from "react";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import postcss from "postcss";
import tailwindcss from "tailwindcss";
import { createRoot } from "react-dom/client";
import { act } from "react-dom/test-utils";
import { Provider } from "react-redux";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import tailwindConfig from "../../tailwind.config";
import { TYPE_CLASSES } from "@/lib/type-roles.mjs";
import { ToastProvider } from "@/components/ui/toast";
import { makeStore } from "@/lib/store";
import { SPECIMENS, type Specimen } from "./specimens";

/**
 * Keeps the live examples in docs/design-system/guide identical to the product.
 *
 * Renders each specimen from the real components, compiles the Tailwind classes
 * they use, and compares both with the committed files. A component or token
 * change therefore fails here until the guide is regenerated:
 *
 *   bun run design:guide     (from the repo root)
 */
const WEB = path.resolve(__dirname, "../..");
const OUT = path.resolve(WEB, "../../docs/design-system/guide/specimens");
const UPDATE = process.env.UPDATE_DESIGN_GUIDE === "1";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock("next/link", () => ({
  default: ({ href, children, ...props }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string; children: ReactNode }) => <a href={href} {...props}>{children}</a>,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: () => undefined, refresh: () => undefined }),
  usePathname: () => "/my/dashboard",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("@/utils/supabase/client", () => ({ createClient: () => ({}) }));
vi.mock("@/app/actions", () => ({ signOutAction: () => undefined }));
vi.mock("@/components/providers/command-dialog-provider", () => ({ useCommandDialog: () => ({ open: false, setOpen: () => undefined }) }));
vi.mock("@/components/search/search-view", () => ({ SEARCH_INPUT_ID: "search-input" }));
vi.mock("@/lib/api/comments-client", () => {
  const comment = (over: object) => ({
    bookmarkId: "bk_1", createdAt: new Date("2026-12-23T12:00:00Z"), updatedAt: new Date("2026-12-23T12:00:00Z"),
    isEdited: false, isDeleted: false, isOwn: false, canEdit: false, ...over,
  });
  return {
    CommentRequestError: class extends Error {},
    CommentsClientAPI: {
      list: async () => ({
        commentCount: 2,
        comments: [
          comment({ id: "c1", body: "The log idea works for support teams too.", author: { name: "Tom Okafor", handle: "tom" } }),
          comment({ id: "c2", parentId: "c1", body: "We tried it. Two weeks in, the repeats stopped.", author: { name: "Maya Rodrigues", handle: "maya" }, isOwn: true, canEdit: true }),
        ],
      }),
    },
  };
});

/** React and Radix number ids from a global counter; number them per file instead. */
function stableIds(html: string) {
  const seen = new Map<string, string>();
  return html.replace(/:r[0-9a-z]+:/g, (id) => {
    if (!seen.has(id)) seen.set(id, `s${seen.size + 1}`);
    return seen.get(id)!;
  });
}

async function markup(specimen: Specimen) {
  document.body.replaceChildren();
  const container = document.body.appendChild(document.createElement("div"));
  const root = createRoot(container);
  await act(async () => {
    root.render(<Provider store={makeStore()}><ToastProvider>{specimen.render()}</ToastProvider></Provider>);
  });
  const nodes = specimen.overlay
    ? [...document.body.children].filter((node) => node !== container && !node.hasAttribute("data-radix-focus-guard"))
    : [...container.children];
  const html = nodes.map((node) => node.outerHTML).join("\n");
  await act(async () => root.unmount());
  return stableIds(html)
    .replaceAll('src="/', 'src="../../../../apps/web/public/')
    // CSS modules are compiled below under their written names.
    .replace(/\b_([A-Za-z]+)_[0-9a-f]{6}\b/g, "$1")
    .replace(/ style="pointer-events: auto;"/g, "")
    .replace(/(<\/(?:section|article|li|p|h[1-6])>)/g, "$1\n");
}

const page = (specimen: Specimen, body: string) => `<!doctype html>
<!-- Generated from apps/web/__tests__/design-guide/specimens.tsx. Do not edit: run \`bun run design:guide\`. -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${specimen.title} specimen</title>
<link rel="stylesheet" href="../assets/fonts.css">
<link rel="stylesheet" href="app.css">
<link rel="stylesheet" href="../assets/specimen.css">
<script src="../assets/specimen.js"></script>
</head>
<body class="${specimen.overlay ? "overlay" : "flow"}">
${body.trim()}
</body>
</html>
`;

async function stylesheet(html: string) {
  const read = (file: string) => readFileSync(path.join(WEB, file), "utf8");
  const source = [
    read("app/tokens.css"),
    read("app/globals.css").replace('@import "./tokens.css";', "").split("/* TipTap")[0],
    read("components/brand/logo.module.css"),
  ].join("\n");
  // Markup escapes `&` and `>`; Tailwind matches class names as they were written.
  const raw = html.replaceAll("&amp;", "&").replaceAll("&gt;", ">").replaceAll("&lt;", "<").replaceAll("&quot;", '"');
  // Every role is compiled, whether or not an example uses it yet.
  const roles = TYPE_CLASSES.map((name) => `type-${name}`).join(" ");
  const config = { ...tailwindConfig, content: [{ raw: `${raw} ${roles}`, extension: "html" }] } as unknown as Parameters<typeof tailwindcss>[0];
  const { css } = await postcss([tailwindcss(config)]).process(source, { from: undefined });
  return `/* Generated by bun run design:guide. Do not edit. */\n${css.trim()}\n`;
}

const files = new Map<string, string>();

beforeAll(async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-25T12:00:00Z") });
  window.matchMedia ??= ((query: string) => ({ matches: false, media: query, addEventListener: () => undefined, removeEventListener: () => undefined })) as unknown as typeof window.matchMedia;
  globalThis.ResizeObserver ??= class { observe() {} unobserve() {} disconnect() {} } as unknown as typeof ResizeObserver;
  Element.prototype.scrollIntoView ??= () => undefined;
  Element.prototype.hasPointerCapture ??= () => false;
  for (const specimen of SPECIMENS) files.set(`${specimen.name}.html`, page(specimen, await markup(specimen)));
  files.set("app.css", await stylesheet([...files.values()].join("\n")));
  if (UPDATE) {
    mkdirSync(OUT, { recursive: true });
    for (const name of readdirSync(OUT)) if (!files.has(name)) rmSync(path.join(OUT, name));
    for (const [name, content] of files) writeFileSync(path.join(OUT, name), content);
  }
}, 60_000);
afterAll(() => { vi.useRealTimers(); });

describe("design guide specimens match the components", () => {
  it.each([...SPECIMENS.map((specimen) => `${specimen.name}.html`), "app.css"])("%s", (name) => {
    const file = path.join(OUT, name);
    const same = existsSync(file) && readFileSync(file, "utf8") === files.get(name);
    expect(same, `${name} is stale. Run \`bun run design:guide\` from the repo root and commit the result.`).toBe(true);
  });

  it("has no leftover files", () => {
    expect(readdirSync(OUT).sort()).toEqual([...files.keys()].sort());
  });
});
