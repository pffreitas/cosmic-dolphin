// Takes the pictures a failed CI run drew and puts them in this checkout.
//   bun run visual:accept            the run for the commit you are on
//   bun run visual:accept <run-id>   any other run, for example one on main
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const pictures = path.join(path.dirname(fileURLToPath(import.meta.url)), "pictures");
const run = (command, args) => execFileSync(command, args, { encoding: "utf8" }).trim();

function latestRun() {
  const sha = run("git", ["rev-parse", "HEAD"]);
  const [latest] = JSON.parse(run("gh", ["run", "list", "--workflow", "web-pictures.yml", "--commit", sha, "--limit", "1", "--json", "databaseId,status,conclusion"]));
  if (!latest) throw new Error(`No "Web part pictures" run for ${sha}. Push the commit first.`);
  if (latest.status !== "completed") throw new Error(`Run ${latest.databaseId} has not finished.`);
  if (latest.conclusion !== "failure") throw new Error(`Run ${latest.databaseId} ended in ${latest.conclusion}. Only a failed run has new pictures.`);
  return String(latest.databaseId);
}

const id = process.argv[2] ?? latestRun();
const download = mkdtempSync(path.join(tmpdir(), "web-pictures-"));
try {
  run("gh", ["run", "download", id, "--name", "web-pictures", "--dir", download]);
  const names = readdirSync(download).filter((file) => /^[\w-]+\.png$/.test(file));
  if (names.length === 0) throw new Error(`Run ${id} uploaded no pictures.`);
  rmSync(pictures, { recursive: true, force: true });
  mkdirSync(pictures);
  for (const name of names) copyFileSync(path.join(download, name), path.join(pictures, name));
  console.log(`Took ${names.length} pictures from run ${id}. Check "git status", then commit and push.`);
} finally {
  rmSync(download, { recursive: true, force: true });
}
