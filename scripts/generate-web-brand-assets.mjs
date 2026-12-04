/** Web-only assets from the approved identity kit; native outputs are untouched. */
import { createRequire } from "node:module";
import { readFile, writeFile, unlink, mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
const root = fileURLToPath(new URL("..", import.meta.url));
const require = createRequire(path.join(root, "apps/mobile/package.json"));
const sharp = require("sharp");
const source = path.join(root, "docs/design-system/logo-study/ring-gargantua");
const web = path.join(root, "apps/web");
const tokens = JSON.parse(await readFile(path.join(root, "docs/design-system/tokens.json"), "utf8"));
await mkdir(path.join(web, "public/brand"), { recursive: true });
for (const variant of ["charcoal", "white"]) {
  await writeFile(path.join(web, `public/brand/navigation-mark-${variant}.svg`), await readFile(path.join(source, `gargantua-${variant}.svg`)));
}
// Retire the old glowing mark, Avenir raster wordmark and capsule assets.
for (const file of ["header-light.png", "header-dark.png", "header-capsule.png", "tile.png", "mark-128.webp", "mark-256.webp", "mark-light-128.webp", "mark-light-256.webp", "mark-dark-128.webp", "mark-dark-256.webp"]) {
  await unlink(path.join(web, "public/brand", file)).catch(error => { if (error.code !== "ENOENT") throw error; });
}
for (const file of ["compact.webp", "wordmark-dark.webp"]) {
  await unlink(path.join(web, "public/images/landing/brand", file)).catch(error => { if (error.code !== "ENOENT") throw error; });
}
// Browser icon: mono masters with the page's light/dark grounds and generous clear space.
const charcoal = (await readFile(path.join(source, "gargantua-charcoal.svg"))).toString("base64");
const white = (await readFile(path.join(source, "gargantua-white.svg"))).toString("base64");
const height = 800 * 695 / 859, top = (1024 - height) / 2;
const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><style>.dark{display:none}@media(prefers-color-scheme:dark){.light{display:none}.dark{display:block}}</style><g class="light"><rect width="1024" height="1024" fill="${tokens.color.light.bg}"/><image x="112" y="${top}" width="800" height="${height}" href="data:image/svg+xml;base64,${charcoal}"/></g><g class="dark"><rect width="1024" height="1024" fill="${tokens.color.dark.bg}"/><image x="112" y="${top}" width="800" height="${height}" href="data:image/svg+xml;base64,${white}"/></g></svg>\n`;
await writeFile(path.join(web, "app/icon.svg"), favicon);
const art = await sharp(path.join(source, "gargantua-colour.svg"), { density: 144 }).resize(140).png().toBuffer();
await sharp({ create: { width: 180, height: 180, channels: 4, background: tokens.color.light["brand-ground"] } }).composite([{ input: art, gravity: "centre" }]).removeAlpha().png().toFile(path.join(web, "app/apple-icon.png"));
console.log("Web branding and browser/Apple icons now use the identity-kit masters.");
