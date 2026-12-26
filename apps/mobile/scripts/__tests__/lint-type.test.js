/** @jest-environment node */
const { spawnSync } = require("node:child_process");
const { mkdtempSync, rmSync, writeFileSync } = require("node:fs");
const { tmpdir } = require("node:os");
const path = require("node:path");

const SCRIPT = path.resolve(__dirname, "../lint-type.mjs");
const dir = mkdtempSync(path.join(tmpdir(), "lint-type-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const lint = (...lines) => {
  writeFileSync(path.join(dir, "screen.tsx"), lines.join("\n"));
  return spawnSync("node", [SCRIPT, "screen.tsx"], { cwd: dir, encoding: "utf8" });
};

describe("lint:type", () => {
  it.each([
    "const style = { fontSize: 14 };",
    "return { ...style, fontSize, lineHeight };",
    "<SvgText fontSize={12} />",
    "text: { fontSize: small ? 12.5 : 13.5 },",
  ])("reports %s", (line) => {
    const result = lint(line);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain("screen.tsx:1");
  });

  it("passes roles and reading a size", () => {
    const result = lint(
      'const style = textStyle("body");',
      "const line = style.fontSize! * 2 + (inherited?.fontSize ?? type.body.fontSize);",
    );
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it("accepts cd-type-allow with a reason on the line, above it or around a block", () => {
    const result = lint(
      "const a = { fontSize: 9 }; // cd-type-allow: a letter drawn as a picture",
      "{/* cd-type-allow: a letter drawn as a picture */}",
      "<Text style={{ fontSize: 44 }} />",
      "// cd-type-allow-start: reader zoom",
      "const b = { fontSize: 1 };",
      "const c = { fontSize: 2 };",
      "// cd-type-allow-end",
    );
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });

  it("refuses an exception with no reason, or one that reaches further than a line", () => {
    const result = lint(
      "const a = { fontSize: 9 }; // cd-type-allow",
      "// cd-type-allow: only the next line",
      "const b = 1;",
      "const c = { fontSize: 2 };",
    );
    expect(result.status).toBe(1);
    for (const line of [1, 4]) expect(result.stderr).toContain(`screen.tsx:${line}`);
  });

  it("passes the app as it stands", () => {
    const result = spawnSync("node", [SCRIPT], { encoding: "utf8" });
    expect(result.stderr).toBe("");
    expect(result.status).toBe(0);
  });
});
