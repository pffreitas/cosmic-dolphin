import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { checkContext, headingIds, markdownLinks } from '../check-docs.mjs';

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
