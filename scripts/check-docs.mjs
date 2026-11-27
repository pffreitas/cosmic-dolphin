#!/usr/bin/env node
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

export const statuses = new Set(['active', 'reference', 'historical', 'exploratory']);
export function managedMarkdown(path) {
  if (!path.endsWith('.md') || path.startsWith('packages/api-client/src/')) return false;
  return ['AGENTS.md', 'CLAUDE.md', 'README.md', 'PRODUCT.md'].includes(path)
    || /^(docs|assets|scripts|apps|packages)\//.test(path);
}
export function headingIds(text) {
  const ids = new Set(); const seen = new Map(); let fence = false;
  for (const line of text.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) { fence = !fence; continue; }
    if (fence || !/^#{1,6} /.test(line)) continue;
    const base = line.replace(/^#+\s+/, '').replace(/\s+#+\s*$/, '').toLowerCase()
      .replace(/<[^>]*>/g, '').replace(/[^\p{L}\p{N}_\-\s]/gu, '').replace(/\s/g, '-');
    const n = seen.get(base) || 0; seen.set(base, n + 1); ids.add(n ? `${base}-${n}` : base);
  }
  return ids;
}
export function markdownLinks(text) {
  // Match inline links outside fenced examples. References/images are deliberately outside this check.
  const clean = text.replace(/^\s*(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\s*\1\s*$/gm, '');
  return [...clean.matchAll(/(?<!!)\[[^\]\n]*\]\((<[^>]+>|[^\s)]+)(?:\s+"[^"]*")?\)/g)]
    .map(m => m[1].replace(/^<|>$/g, ''));
}
export function checkContext({ root, files, manifest }) {
  const errors = [];
  const read = p => readFileSync(resolve(root, p), 'utf8');
  const exists = p => existsSync(resolve(root, p));
  const entries = manifest.documents || {};
  for (const path of files.filter(managedMarkdown)) if (!entries[path]) errors.push(`${path}: missing context-map entry`);
  for (const [path, entry] of Object.entries(entries)) {
    if (!exists(path)) { errors.push(`${path}: registered document missing`); continue; }
    if (!statuses.has(entry.status)) errors.push(`${path}: invalid lifecycle status`);
    const text = read(path);
    if (!text.includes(`> Context: **${entry.status}**`)) errors.push(`${path}: lifecycle banner mismatch`);
    if (!entry.purpose) errors.push(`${path}: purpose required`);
    if (entry.maxBytes && Buffer.byteLength(text) > entry.maxBytes) errors.push(`${path}: exceeds ${entry.maxBytes}-byte context budget`);
    for (const code of entry.code || []) if (!exists(code)) errors.push(`${path}: declared code path missing: ${code}`);
    for (const command of entry.commands || []) {
      const pkg = `${command.cwd === '.' ? '' : command.cwd + '/'}package.json`;
      if (!exists(pkg) || !JSON.parse(read(pkg)).scripts?.[command.script]) errors.push(`${path}: missing script ${command.cwd}:${command.script}`);
    }
    for (const successor of entry.supersededBy || []) if (!entries[successor] || entries[successor].status === 'historical') errors.push(`${path}: successor must be a maintained document: ${successor}`);
    if (entry.task) {
      const state = Object.fromEntries([...text.matchAll(/^\| (Execution|Owner|Next action|Blocker \/ uncertainty|Observation|Outcome|Approval|Review|Evidence) \| (.+) \|$/gm)].map(m => [m[1], m[2]]));
      for (const field of ['Execution', 'Owner', 'Next action', 'Blocker / uncertainty', 'Observation', 'Outcome', 'Approval', 'Review', 'Evidence']) if (!state[field]) errors.push(`${path}: task state missing ${field}`);
      if (!['complete', 'in-progress', 'blocked', 'historical'].includes(state.Execution)) errors.push(`${path}: invalid execution state`);
      if (state.Execution === 'complete' && /\| Status \| (Todo|In progress) \||^- \[ \]/m.test(text)) errors.push(`${path}: complete summary contains unfinished checklist; archive or reconcile it`);
      if (/## How to work this plan/.test(text)) errors.push(`${path}: copied execution protocol; link instead`);
    }
    for (const target of markdownLinks(text)) {
      if (/^(?:[a-z][a-z0-9+.-]*:|\/)/i.test(target)) continue;
      const [raw, fragment] = target.split('#'); let decoded;
      try { decoded = decodeURIComponent(raw); } catch { errors.push(`${path}: malformed link ${target}`); continue; }
      const dest = raw ? relative(root, resolve(root, dirname(path), decoded)) : path;
      if (!exists(dest)) { errors.push(`${path}: broken local link ${target}`); continue; }
      if (fragment && dest.endsWith('.md') && !headingIds(read(dest)).has(decodeURIComponent(fragment))) errors.push(`${path}: missing heading ${target}`);
      if (entry.status === 'active' && entries[dest]?.supersededBy?.length && !entry.allowHistoricalLinks?.includes(dest)) errors.push(`${path}: active route links superseded ${dest}; route to successor or explicitly label historical reference`);
    }
  }
  return errors;
}
export function checkRepository(root) {
  const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { cwd: root, encoding: 'utf8' }).trim().split('\n');
  const read = p => readFileSync(resolve(root, p), 'utf8');
  const manifest = JSON.parse(read('docs/context-map.json'));
  const errors = checkContext({root, files, manifest});
  for (const cwd of manifest.typecheckWorkspaces || []) {
    if (!JSON.parse(read(`${cwd}/package.json`)).scripts.typecheck) errors.push(`${cwd}: explicit typecheck script required`);
  }
  const backend = read('docs/agents/backend.md'); const source = read('apps/api/src/index.ts');
  const port = source.match(/PORT:\s*\{[^}]*default:\s*['"](\d+)['"]/s)?.[1];
  if (!port || !backend.includes("`PORT` (default `" + port + "`)")) errors.push('API port guidance differs from server schema');
  if (!read('apps/mobile/lib/api.ts').includes('process.env.EXPO_PUBLIC_API_URL') || !read('apps/mobile/README.md').includes('`EXPO_PUBLIC_API_URL`')) errors.push('Mobile API environment guidance differs from adapter');
  const template = read('packages/apispec/templates/README.mustache');
  if (/npm (install|publish|run)/.test(template)) errors.push('Generated README template contains npm setup/publish instructions');
  const generated = resolve(root, 'packages/api-client/src/README.md');
  if (existsSync(generated) && readFileSync(generated, 'utf8') !== template) errors.push('Generated README differs from maintained template; run bun run apispec');
  return { errors, count: Object.keys(manifest.documents).length };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  try {
    const { errors, count } = checkRepository(root);
    if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
    else console.log(`docs:check — ${count} documents: lifecycle, links, declared paths/commands and task state passed.`);
  } catch (error) { console.error(`docs:check — ${error.message}`); process.exitCode = 1; }
}
