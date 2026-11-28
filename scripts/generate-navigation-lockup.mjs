import { createRequire } from "node:module";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(path.join(root, "apps/mobile/package.json"));
const sharp = require("sharp");
const master = path.join(root, "docs/design-system/logo-study/ring-gargantua");
const web = path.join(root, "apps/web/public/brand");
const mobile = path.join(root, "apps/mobile/assets/images");
const proof = {};
await mkdir(web, { recursive: true });
for (const variant of ["charcoal", "white"]) {
  const svg = await readFile(path.join(master, `gargantua-${variant}.svg`));
  const png = await sharp(svg, { density: 144 }).resize(192).png().toBuffer();
  await writeFile(path.join(web, `navigation-mark-${variant}.svg`), svg);
  await writeFile(path.join(mobile, `navigation-mark-${variant}.png`), png);
  proof[variant] = {
    masterSHA256: createHash("sha256").update(svg).digest("hex"),
    nativeSHA256: createHash("sha256").update(png).digest("hex"),
    nativeWidth: 192,
    aspectRatio: 859 / 695,
  };
}
await writeFile(path.join(web, "navigation-mark-manifest.json"), JSON.stringify(proof, null, 2) + "\n");
console.log("Navigation lockup artwork exported from the unchanged identity-kit masters.");
