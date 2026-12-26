#!/usr/bin/env node
import { readFileSync, existsSync } from 'node:fs';
import { resolve, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

export const statuses = new Set(['active', 'reference', 'historical', 'exploratory']);
const taskFields = ['Execution', 'Owner', 'Next action', 'Blocker / uncertainty', 'Observation',
  'Candidate', 'Outcome', 'Approval', 'Review', 'Evidence', 'Implementation', 'Merge', 'Deployment', 'Acceptance'];
const stageStates = new Set(['complete', 'pending', 'unknown', 'not-applicable']);

export function checkTaskState(text, path) {
  const errors = [];
  const state = {};
  for (const match of text.matchAll(/^\| ([^|]+) \| (.+) \|$/gm)) {
    if (!taskFields.includes(match[1])) continue;
    if (state[match[1]]) errors.push(`${path}: duplicate task field ${match[1]}`);
    state[match[1]] = match[2].trim();
  }
  for (const field of taskFields) if (!state[field]) errors.push(`${path}: task state missing ${field}`);
  if (!['complete', 'in-progress', 'blocked', 'historical'].includes(state.Execution)) errors.push(`${path}: invalid execution state`);
  const date = state.Observation?.match(/^\d{4}-\d{2}-\d{2}\b/)?.[0];
  if (!date || Number.isNaN(Date.parse(date)) || new Date(date).toISOString().slice(0, 10) !== date) errors.push(`${path}: Observation must start with a valid YYYY-MM-DD date`);
  if (!/\b[0-9a-f]{12,40}\b/.test(state.Candidate || '') && !/^unassigned — \S.+/.test(state.Candidate || '')) errors.push(`${path}: Candidate needs a source SHA (12–40 hex), or unassigned — reason`);
  if (/^complete;/.test(state.Implementation || '') && !/\b[0-9a-f]{12,40}\b/.test(state.Candidate || '')) errors.push(`${path}: completed implementation needs a source SHA`);
  const owner = state.Owner?.split(' — ')[0];
  if (!owner || !/ — \S.+/.test(state.Owner) || /^(?:current coordinator|future task coordinator|root|agent|user|tbd|unknown)$/i.test(owner)) errors.push(`${path}: Owner needs a named person/task role — responsibility, or unassigned — reason`);
  for (const field of ['Implementation', 'Merge', 'Deployment', 'Acceptance']) {
    if (!stageStates.has(state[field]?.split(';')[0]) || !/; \S/.test(state[field] || '')) errors.push(`${path}: ${field} needs complete/pending/unknown/not-applicable; evidence or reason`);
  }
  if (state.Execution === 'complete' && !/^(?:complete|not-applicable);/.test(state.Implementation || '')) errors.push(`${path}: complete execution requires completed implementation or an explicit not-applicable reason`);
  if (/^complete;/.test(state.Merge || '') && /^pending;/.test(state.Implementation || '')) errors.push(`${path}: merged implementation cannot still be pending`);
  if (state.Execution === 'complete' && /\| Status \| (Todo|In progress) \||^- \[ \]/m.test(text)) errors.push(`${path}: complete summary contains unfinished checklist; archive or reconcile it`);
  if (/## How to work this plan/.test(text)) errors.push(`${path}: copied execution protocol; link instead`);
  return errors;
}

// Root workspace patterns support literal paths, * segments and ** segments. Fail on
// unsupported patterns rather than silently omit a workspace from the coverage check.
function workspacePattern(pattern) {
  if (typeof pattern !== 'string' || /[!?{}[\]\\]/.test(pattern)) throw new Error(`Unsupported workspace pattern: ${pattern}`);
  const segments = pattern.replace(/\/$/, '').split('/');
  const expression = segments.map((segment, index) => {
    const last = index === segments.length - 1;
    if (segment === '**') return last ? '.*' : '(?:[^/]+/)*';
    return segment.split('*').map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*') + (last ? '' : '/');
  }).join('');
  return new RegExp('^' + expression + '$');
}

export function checkWorkspaceCoverage(root, files, exceptions = {}) {
  const read = p => JSON.parse(readFileSync(resolve(root, p), 'utf8'));
  const configured = read('package.json').workspaces;
  const patterns = (Array.isArray(configured) ? configured : configured?.packages);
  if (!Array.isArray(patterns) || !patterns.length) return { errors: ['Root package.json needs workspace patterns'], workspaces: [] };
  const matchers = patterns.map(workspacePattern);
  const directories = [...new Set(files.filter(p => p.endsWith('/package.json')).map(p => p.slice(0, -13)))]
    .filter(p => matchers.some(pattern => pattern.test(p))).sort();
  const errors = []; const workspaces = []; const usedExceptions = new Set();
  for (const cwd of directories) {
    if (!existsSync(resolve(root, cwd, 'package.json'))) continue;
    const hasConfig = existsSync(resolve(root, cwd, 'tsconfig.json'));
    const hasSource = files.some(p => p.startsWith(cwd + '/') && /\.(?:ts|tsx|mts|cts)$/.test(p) && !/\.d\.(?:ts|mts|cts)$/.test(p));
    if (!hasConfig && !hasSource) continue; // TypeSpec-only workspaces are not TS projects.
    if (Object.hasOwn(exceptions, cwd)) {
      usedExceptions.add(cwd);
      if (typeof exceptions[cwd] !== 'string' || exceptions[cwd].trim().length < 20) errors.push(`${cwd}: typecheck exception needs a specific reason`);
      continue;
    }
    workspaces.push(cwd);
    if (!hasConfig) errors.push(`${cwd}: TypeScript source found without tsconfig.json; configure checking or declare an explained exception`);
    const command = read(`${cwd}/package.json`).scripts?.typecheck;
    if (typeof command !== 'string' || !command.trim()) errors.push(`${cwd}: explicit typecheck script required`);
  }
  for (const cwd of Object.keys(exceptions)) if (!usedExceptions.has(cwd)) errors.push(`${cwd}: stale typecheck exception (not a discovered TS workspace)`);
  return { errors, workspaces };
}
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
  const links = [];
  for (const match of clean.matchAll(/(?<!!)\[[^\]\n]*\]\(/g)) {
    const start = match.index + match[0].length;
    if (clean[start] === '<') {
      const end = clean.indexOf('>', start + 1);
      if (end !== -1 && !clean.slice(start, end).includes('\n')) links.push(clean.slice(start + 1, end));
      continue;
    }
    let depth = 1; let end = start;
    while (end < clean.length) {
      const char = clean[end];
      if (char === '\\') { end += 2; continue; }
      if (char === '(') depth++;
      if (char === ')' && --depth === 0) break;
      if (/\s/.test(char)) break;
      end++;
    }
    if (end > start) links.push(clean.slice(start, end).replace(/\\([()\\])/g, '$1'));
  }
  return links;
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
      errors.push(...checkTaskState(text, path));
    }
    for (const target of markdownLinks(text)) {
      if (/^(?:[a-z][a-z0-9+.-]*:|\/)/i.test(target)) continue;
      const [raw, fragment] = target.split('#'); let decoded; let anchor;
      try { decoded = decodeURIComponent(raw); anchor = fragment && decodeURIComponent(fragment); } catch { errors.push(`${path}: malformed link ${target}`); continue; }
      const dest = raw ? relative(root, resolve(root, dirname(path), decoded)) : path;
      if (!exists(dest)) { errors.push(`${path}: broken local link ${target}`); continue; }
      if (anchor && dest.endsWith('.md') && !headingIds(read(dest)).has(anchor)) errors.push(`${path}: missing heading ${target}`);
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
  const coverage = checkWorkspaceCoverage(root, files, manifest.typecheckExceptions);
  errors.push(...coverage.errors);
  const backend = read('docs/agents/backend.md'); const source = read('apps/api/src/config/environment.ts');
  const port = source.match(/\bprocess\.env\.API_PORT\s*\|\|\s*['"](\d+)['"]/)?.[1];
  if (!port || !backend.includes("`API_PORT` (default `" + port + "`)")) errors.push('API port guidance differs from server config');
  if (!read('apps/mobile/lib/api.ts').includes('process.env.EXPO_PUBLIC_API_URL') || !read('apps/mobile/README.md').includes('`EXPO_PUBLIC_API_URL`')) errors.push('Mobile API environment guidance differs from adapter');
  const template = read('packages/apispec/templates/README.mustache');
  if (/npm (install|publish|run)/.test(template)) errors.push('Generated README template contains npm setup/publish instructions');
  const generated = resolve(root, 'packages/api-client/src/README.md');
  if (!existsSync(generated) || readFileSync(generated, 'utf8') !== template) errors.push('Generated README missing or differs from maintained template; run bun run apispec');
  return { errors, count: Object.keys(manifest.documents).length, typecheckWorkspaces: coverage.workspaces };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
  try {
    const { errors, count } = checkRepository(root);
    if (errors.length) { console.error(errors.join('\n')); process.exitCode = 1; }
    else console.log(`docs:check — ${count} documents: lifecycle, links, declared paths/commands and task state passed.`);
  } catch (error) { console.error(`docs:check — ${error.message}`); process.exitCode = 1; }
}
