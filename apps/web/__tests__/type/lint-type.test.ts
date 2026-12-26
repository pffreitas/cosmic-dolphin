import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";

const SCRIPT = path.resolve(__dirname, "../../scripts/lint-type.mjs");
const dir = mkdtempSync(path.join(tmpdir(), "lint-type-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const lint = (...args: string[]) => spawnSync("node", [SCRIPT, ...args], { cwd: dir, encoding: "utf8" });
const file = (name: string, content: string) => {
  mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
  writeFileSync(path.join(dir, name), content);
  return name;
};

describe("lint:type", () => {
  it.each([
    'className="text-[15px]"',
    'className="max-sm:text-[1.0625rem] leading-none"',
    'className="text-[2em]"',
    'className="text-[length:14px]"',
    'className="text-[clamp(2rem,5vw,3rem)]"',
    'className="text-xs"',
    'className="sm:text-base"',
    'className="!text-9xl"',
    'className="text-sm/6"',
    "const style = { fontSize: 14 };",
    "<text fontSize={12} />",
    ".a { font-size: 14px; }",
    'className="[font-size:14px]"',
    ".a { font: 600 14px/1.4 var(--cd-font-sans); }",
  ])("reports %s", (line) => {
    const result = lint(file("bad.tsx", `${line}\n`));
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("bad.tsx:1");
  });

  it("passes roles, colours and unrelated classes", () => {
    const result = lint(file("good.tsx", [
      'className="type-body font-medium text-fg text-center text-balance text-[color:var(--cd-fg)]"',
      'className="text-fg-secondary shadow-sm rounded-xs gap-2 text-ellipsis"',
      ".a { font-size: inherit; font-family: var(--cd-font-sans); }",
      "const context = text(sm);",
      'className="text-[length:inherit]"',
    ].join("\n")));
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it("accepts cd-type-allow with a reason on the line or the line above", () => {
    const result = lint(file("allowed.tsx", [
      'const a = "text-[16px]"; // cd-type-allow: iOS zooms below 16px',
      "// cd-type-allow: a letter drawn as a picture",
      'const b = "text-[11px]";',
      "{/* cd-type-allow: a letter drawn as a picture */}",
      '<span className="text-[11px]" />',
      "/* cd-type-allow-start: page-only landing headings */",
      ".hero { font-size: 56px; }",
      ".section { font-size: 40px; }",
      "/* cd-type-allow-end */",
    ].join("\n")));
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it("refuses an exception with no reason, or one that reaches further than a line", () => {
    const result = lint(file("unexplained.tsx", [
      'const a = "text-[16px]"; // cd-type-allow',
      "// cd-type-allow: only the next line",
      "const b = 1;",
      'const c = "text-[11px]";',
      "/* cd-type-allow-start */",
      ".hero { font-size: 56px; }",
    ].join("\n")));
    expect(result.status).toBe(1);
    for (const line of [1, 4, 6]) expect(result.stderr).toContain(`unexplained.tsx:${line}`);
  });

  it("walks the directories it is given and nothing else", () => {
    file("some/deep/a.tsx", 'const a = "text-sm";\n');
    file("some/deep/a.test.tsx", 'const a = "text-lg";\n');
    file("clean/b.ts", "export {};\n");
    expect(lint("clean").status).toBe(0);
    const result = lint("clean", "some");
    expect(result.stderr).toContain("some/deep/a.tsx:1");
    expect(result.stderr).not.toContain("a.test.tsx");
  });

  it("fails on a path that does not exist", () => {
    expect(lint("nowhere").status).toBe(2);
  });
});
