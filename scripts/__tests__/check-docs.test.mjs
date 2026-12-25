import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { execFileSync } from 'node:child_process';
import { checkContext, checkRepository, checkTaskState, headingIds, markdownLinks } from '../check-docs.mjs';

function fixture(t, mutate = () => {}) {
  const root = mkdtempSync(join(tmpdir(), 'context-check-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const texts = {
    'README.md': '# Guide\n\n> Context: **active** — current guide\n\n[Behavior](docs/behavior.md#reading-progress)\n',
    'docs/behavior.md': '# Behavior\n\n> Context: **reference** — requirements\n\n## Reading progress\n',
    'apps/api/src/index.ts': '// fixture entry point\n',
    'package.json': JSON.stringify({ scripts: { 'docs:check': 'node scripts/check-docs.mjs' } }),
  };
  const manifest = { documents: {
    'README.md': { status: 'active', purpose: 'entry', code: ['apps/api/src/index.ts'], commands: [{ cwd: '.', script: 'docs:check' }] },
    'docs/behavior.md': { status: 'reference', purpose: 'behavior' },
  } };
  mutate(texts, manifest);
  for (const [path, text] of Object.entries(texts)) { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); }
  return checkContext({ root, files: Object.keys(texts), manifest });
}
test('valid scoped guide resolves local headings, commands and code', t => assert.deepEqual(fixture(t), []));
test('new unregistered context document fails', t => assert.match(fixture(t, texts => { texts['docs/new.md'] = '# New'; }).join('\n'), /missing context-map entry/));
test('removed code reference fails even with valid Markdown links', t => assert.match(fixture(t, texts => { delete texts['apps/api/src/index.ts']; }).join('\n'), /declared code path missing/));
test('renamed package command fails', t => assert.match(fixture(t, texts => { texts['package.json'] = '{"scripts":{}}'; }).join('\n'), /missing script/));
test('missing local target fails', t => assert.match(fixture(t, texts => { texts['README.md'] += '\n[Missing](docs/missing.md)'; }).join('\n'), /broken local link/));
test('missing section anchor fails', t => assert.match(fixture(t, texts => { texts['README.md'] += '\n[Missing](docs/behavior.md#old-section)'; }).join('\n'), /missing heading/));
test('lifecycle mismatch fails', t => assert.match(fixture(t, (_, map) => { map.documents['README.md'].status = 'historical'; }).join('\n'), /lifecycle banner mismatch/));
test('active route to superseded document fails until explicitly labeled', t => {
  const change = (_, map) => { map.documents['docs/behavior.md'].supersededBy = ['README.md']; };
  assert.match(fixture(t, change).join('\n'), /active route links superseded/);
  assert.deepEqual(fixture(t, (texts, map) => { change(texts, map); map.documents['README.md'].allowHistoricalLinks = ['docs/behavior.md']; }), []);
});
test('completed task cannot keep Todo states', t => {
  const errors = fixture(t, (texts, map) => {
    map.documents['README.md'].task = true;
    texts['README.md'] += '\n' + ['Execution', 'Owner', 'Next action', 'Blocker / uncertainty', 'Observation', 'Outcome', 'Approval', 'Review', 'Evidence'].map(f => `| ${f} | ${f === 'Execution' ? 'complete' : 'recorded'} |`).join('\n') + '\n| Status | Todo |\n';
  });
  assert.match(errors.join('\n'), /unfinished checklist/);
});
test('summary budget and missing state fields fail', t => {
  const errors = fixture(t, (_, map) => { map.documents['README.md'].maxBytes = 10; map.documents['README.md'].task = true; });
  assert.match(errors.join('\n'), /context budget/); assert.match(errors.join('\n'), /task state missing Owner/);
});
test('historical contradictory cells remain evidence, not active task state', t => assert.deepEqual(fixture(t, (texts, map) => {
  texts['docs/behavior.md'] = '# History\n\n> Context: **historical** — snapshot\n\n## Reading progress\n\n| Execution | complete |\n| Status | Todo |\n';
  map.documents['docs/behavior.md'].status = 'historical';
}), []));
test('heading lookup handles fenced examples, punctuation, Unicode and duplicate headings', () => {
  assert.deepEqual([...headingIds('# One\n```md\n## Fake\n```\n## Reading `progress`\n## Reading `progress`\n## Café')], ['one', 'reading-progress', 'reading-progress-1', 'café']);
  assert.deepEqual(markdownLinks('[Real](docs/a.md#one)\n```md\n[Example](not-a-real-file.md)\n```\n![Image](foo.png)'), ['docs/a.md#one']);
});

const taskState = {
  Observation: '2026-11-27; local source observation, no live check',
  Candidate: '0123456789abcdef0123456789abcdef01234567; tested implementation',
  Approval: 'Approved for local fixture', Execution: 'complete',
  Owner: 'Fixture coordinator — owns local verification and handback',
  'Next action': 'None for implementation; operator owns pending live proof',
  'Blocker / uncertainty': 'Deployment and acceptance not established',
  Outcome: 'Implementation finished', Review: 'Local review only', Evidence: 'Fictional test fixture',
  Implementation: 'complete; code verified locally', Merge: 'pending; no target merge',
  Deployment: 'unknown; no live check', Acceptance: 'pending; operational proof outstanding',
};
function stateText(overrides = {}) {
  return Object.entries({ ...taskState, ...overrides }).filter(([, v]) => v !== undefined).map(([k, v]) => `| ${k} | ${v} |`).join('\n');
}
test('completed implementation keeps pending merge/deployment/acceptance explicit', () => assert.deepEqual(checkTaskState(stateText(), 'task.md'), []));
for (const [label, field, value, message] of [
  ['absent candidate', 'Candidate', undefined, /task state missing Candidate/],
  ['unidentified source', 'Candidate', 'latest build', /Candidate needs a source SHA/],
  ['unassigned completed source', 'Candidate', 'unassigned — not recorded yet', /completed implementation needs a source SHA/],
  ['undated observation', 'Observation', 'recently observed', /valid YYYY-MM-DD/],
  ['impossible observation date', 'Observation', '2026-02-30; source observed', /valid YYYY-MM-DD/],
  ['generic owner', 'Owner', 'Current coordinator — owns next action', /Owner needs a named/],
  ['unexplained owner', 'Owner', 'Unassigned', /Owner needs a named/],
  ['missing deployment', 'Deployment', undefined, /task state missing Deployment/],
  ['unexplained deployment state', 'Deployment', 'unknown', /Deployment needs/],
  ['premature completion', 'Implementation', 'pending; still coding', /complete execution requires/],
]) {
  test(`task state rejects ${label}`, () => assert.match(checkTaskState(stateText({ [field]: value }), 'task.md').join('\n'), message));
}
test('in-progress task may explicitly leave candidate and owner unassigned with reasons', () => assert.deepEqual(checkTaskState(stateText({
  Execution: 'in-progress', Candidate: 'unassigned — design-only task before source selection',
  Owner: 'unassigned — sponsor must assign before execution', Implementation: 'pending; planning only',
}), 'task.md'), []));
test('merged implementation cannot be marked pending', () => assert.match(checkTaskState(stateText({ Execution: 'in-progress', Implementation: 'pending; not built', Merge: 'complete; claimed merged' }), 'task.md').join('\n'), /merged implementation cannot still be pending/));
test('duplicate state fields fail rather than silently taking the last value', () => assert.match(checkTaskState(stateText() + '\n| Owner | Someone else — owns rollout |', 'task.md').join('\n'), /duplicate task field Owner/));

function repositoryFixture(t, mutate = () => {}) {
  const root = mkdtempSync(join(tmpdir(), 'context-repository-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const template = '# Generated client\n\nUse Bun and the workspace guide.\n';
  const texts = {
    'package.json': JSON.stringify({ workspaces: ['apps/*', 'packages/*'] }),
    'apps/api/package.json': JSON.stringify({ scripts: { typecheck: 'tsc --noEmit' } }),
    'apps/api/tsconfig.json': '{}',
    'apps/api/src/config/environment.ts': 'const config = { PORT: parseInt(process.env.API_PORT || "3001", 10) };\n',
    'apps/mobile/package.json': JSON.stringify({ scripts: { typecheck: 'tsc --noEmit' } }),
    'apps/mobile/tsconfig.json': '{}',
    'apps/mobile/lib/api.ts': 'const url = process.env.EXPO_PUBLIC_API_URL;\n',
    'packages/apispec/package.json': '{"scripts":{"compile":"tsp compile ."}}',
    'packages/apispec/main.tsp': 'namespace Fixture;\n',
    'packages/apispec/templates/README.mustache': template,
    'packages/api-client/src/README.md': template,
    'docs/agents/backend.md': '# Backend\n\n> Context: **active** — setup\n\nAPI uses `API_PORT` (default `3001`).\n',
    'apps/mobile/README.md': '# Mobile\n\n> Context: **active** — setup\n\nSet `EXPO_PUBLIC_API_URL`.\n',
  };
  const manifest = { documents: {
    'docs/agents/backend.md': { status: 'active', purpose: 'API setup' },
    'apps/mobile/README.md': { status: 'active', purpose: 'Mobile setup' },
  }, typecheckExceptions: {} };
  mutate(texts, manifest);
  texts['docs/context-map.json'] = JSON.stringify(manifest);
  for (const [path, text] of Object.entries(texts)) { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); }
  // Real repository orchestration with no dependencies, network, commits or hosted state.
  execFileSync('git', ['init', '--quiet'], { cwd: root });
  return checkRepository(root);
}
test('repository check discovers TS projects and leaves TypeSpec-only package separate', t => {
  const result = repositoryFixture(t);
  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.typecheckWorkspaces, ['apps/api', 'apps/mobile']);
});
for (const [label, mutate, message] of [
  ['API port drift', texts => { texts['apps/api/src/config/environment.ts'] = 'process.env.API_PORT || "3030"'; }, /API port guidance differs/],
  ['API variable rename', texts => { texts['apps/api/src/config/environment.ts'] = 'process.env.PORT || "3001"'; }, /API port guidance differs/],
  ['mobile adapter environment drift', texts => { texts['apps/mobile/lib/api.ts'] = 'process.env.API_URL'; }, /Mobile API environment guidance differs/],
  ['mobile documented environment drift', texts => { texts['apps/mobile/README.md'] = texts['apps/mobile/README.md'].replace('EXPO_PUBLIC_API_URL', 'API_URL'); }, /Mobile API environment guidance differs/],
  ['generated README drift', texts => { texts['packages/api-client/src/README.md'] += 'stale publishing advice'; }, /Generated README missing or differs/],
  ['missing generated README', texts => { delete texts['packages/api-client/src/README.md']; }, /Generated README missing or differs/],
  ['npm setup in generator template', texts => { texts['packages/apispec/templates/README.mustache'] += 'npm install'; }, /template contains npm/],
  ['missing workspace script', texts => { texts['apps/mobile/package.json'] = '{}'; }, /apps\/mobile: explicit typecheck script required/],
  ['new uncovered workspace', texts => { texts['apps/new/package.json'] = '{}'; texts['apps/new/tsconfig.json'] = '{}'; }, /apps\/new: explicit typecheck script required/],
  ['TS source without configuration', texts => { texts['apps/new/package.json'] = '{"scripts":{"typecheck":"tsc --noEmit"}}'; texts['apps/new/src/index.ts'] = 'export const sample = 1;'; }, /TypeScript source found without tsconfig/],
  ['stale exception', (_, map) => { map.typecheckExceptions['apps/removed'] = 'Former project was deleted in a scoped change.'; }, /stale typecheck exception/],
]) {
  test(`repository check rejects ${label}`, t => assert.match(repositoryFixture(t, mutate).errors.join('\n'), message));
}
test('new workspace is covered without updating a hand-maintained list', t => assert.deepEqual(repositoryFixture(t, texts => {
  texts['apps/new/package.json'] = '{"scripts":{"typecheck":"tsc --noEmit"}}'; texts['apps/new/tsconfig.json'] = '{}';
}).typecheckWorkspaces, ['apps/api', 'apps/mobile', 'apps/new']));
test('unsupported workspace patterns fail explicitly instead of skipping coverage', t => assert.throws(() => repositoryFixture(t, texts => {
  texts['package.json'] = '{"workspaces":["apps/{api,mobile}"]}';
}), /Unsupported workspace pattern/));
test('explained TS exceptions are supported but not silently inferred', t => assert.deepEqual(repositoryFixture(t, (texts, map) => {
  texts['apps/tooling/package.json'] = '{}'; texts['apps/tooling/source.ts'] = 'export const fixture = 1;';
  map.typecheckExceptions['apps/tooling'] = 'Fixture-only TS input checked by the parent integration harness.';
}).errors, []));
test('vague TS exception is rejected', t => assert.match(repositoryFixture(t, (texts, map) => {
  map.typecheckExceptions['apps/mobile'] = 'skip';
}).errors.join('\n'), /exception needs a specific reason/));
test('object-form workspaces and nested glob projects are discovered', t => assert.deepEqual(repositoryFixture(t, texts => {
  texts['package.json'] = '{"workspaces":{"packages":["apps/*","packages/**"]}}';
  texts['packages/tools/nested/package.json'] = '{"scripts":{"typecheck":"tsc --noEmit"}}';
  texts['packages/tools/nested/tsconfig.json'] = '{}';
}).typecheckWorkspaces, ['apps/api', 'apps/mobile', 'packages/tools/nested']));
test('double-star intermediate workspace segment also matches zero directories', t => assert.deepEqual(repositoryFixture(t, texts => {
  texts['package.json'] = '{"workspaces":["apps/**/mobile","apps/api","packages/*"]}';
}).typecheckWorkspaces, ['apps/api', 'apps/mobile']));
test('malformed percent-encoded heading reports a link error instead of aborting all checks', t => assert.match(fixture(t, texts => {
  texts['README.md'] += '\n[Bad](docs/behavior.md#%GG)';
}).join('\n'), /malformed link/));
test('non-string typecheck command fails as coverage error', t => assert.match(repositoryFixture(t, texts => {
  texts['apps/mobile/package.json'] = '{"scripts":{"typecheck":true}}';
}).errors.join('\n'), /explicit typecheck script required/));
test('coverage check asserts script presence, not arbitrary shell semantics', t => assert.deepEqual(repositoryFixture(t, texts => {
  texts['apps/mobile/package.json'] = '{"scripts":{"typecheck":"echo this is not a compiler"}}';
}).errors, []));
test('inline links keep balanced and escaped route-group parentheses', () => {
  assert.deepEqual(markdownLinks('[Auth](../../app/(auth-pages)/auth-shell.tsx) [Escape](app/\\(group\\)/page.tsx) [Title](docs/a.md "Reference") [Angle](<app/(auth-pages)/page.tsx>)'),
    ['../../app/(auth-pages)/auth-shell.tsx', 'app/(group)/page.tsx', 'docs/a.md', 'app/(auth-pages)/page.tsx']);
});
