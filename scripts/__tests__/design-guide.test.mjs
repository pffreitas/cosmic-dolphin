import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { GUIDE, PAGES, assertColourUsage, contrast, renderPage } from '../design-guide.mjs';
import { TOKENS } from '../generate-tokens.mjs';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const tokens = JSON.parse(readFileSync(TOKENS, 'utf8'));
const pages = new Map(PAGES.map(([file]) => [file, readFileSync(resolve(GUIDE, file), 'utf8')]));
const all = [...pages.values()].join('\n');
const matches = (text, pattern) => [...text.matchAll(pattern)].map((match) => match.slice(1));

test('every page is listed, and small enough for an agent to read whole', () => {
  const files = readdirSync(GUIDE).filter((file) => file.endsWith('.html')).sort();
  assert.deepEqual(files, [...pages.keys()].sort());
  for (const [file] of pages) {
    const size = statSync(resolve(GUIDE, file)).size;
    assert.ok(size < 60_000, `${file} is ${size} bytes. Split it, or cut it.`);
  }
});

test('ids are unique and every link lands', () => {
  const ids = new Map([...pages].map(([file, html]) => [file, matches(html, /\sid="([^"]+)"/g).flat()]));
  for (const [file, found] of ids) assert.equal(new Set(found).size, found.length, `${file} repeats an id`);
  for (const [file, html] of pages) {
    const written = html.replace(/<pre>[\s\S]*?<\/pre>|<code[^>]*>[^<]*<\/code>/g, ''); // examples are not links
    for (const [target] of matches(written, /(?:href|src)="([^"]+)"/g)) {
      if (/^[a-z]+:/.test(target)) continue;
      const [path, anchor] = target.split('#');
      const page = path || file;
      assert.ok(existsSync(resolve(GUIDE, page)), `${file} links to ${target}, which does not exist`);
      if (anchor) assert.ok(ids.get(page)?.includes(anchor), `${file} links to ${target}, which has no such section`);
    }
  }
});

test('every specimen is shown, and every one shown exists', () => {
  const made = readdirSync(resolve(GUIDE, 'specimens')).filter((file) => file.endsWith('.html')).sort();
  const shown = [...new Set(matches(all, /src="specimens\/([^"]+)"/g).flat())].sort();
  assert.deepEqual(shown, made);
});

test('named source files exist and export what the guide says they do', () => {
  const sources = matches(all, /data-source="([^"]+)"(?: data-exports="([^"]+)")?/g);
  assert.ok(sources.length > 50);
  for (const [path, names] of sources) {
    const file = resolve(ROOT, path);
    assert.ok(existsSync(file), `${path} does not exist`);
    const code = readFileSync(file, 'utf8');
    for (const name of names?.split(',').map((item) => item.trim()) ?? []) {
      const exported =
        new RegExp(`export (?:default )?(?:async )?(?:function|const|class) ${name}\\b`).test(code) ||
        matches(code, /export\s*\{([^}]*)\}/g).some(([list]) => new RegExp(`\\b${name}\\b`).test(list));
      assert.ok(exported, `${path} does not export ${name}`);
    }
  }
});

test('repository paths written in the text exist', () => {
  const paths = matches(all, /<code[^>]*>((?:apps|docs|scripts)\/[\w./()[\]-]+)<\/code>/g).flat();
  for (const path of new Set(paths)) assert.ok(existsSync(resolve(ROOT, path)), `${path} does not exist`);
});

test('every base component has a place in the guide', () => {
  const html = pages.get('components.html');
  for (const file of readdirSync(resolve(ROOT, 'apps/web/components/ui'))) {
    assert.ok(html.includes(`ui/${file}`), `components.html does not mention ui/${file}`);
  }
});

test('every component on the list has a place in the guide, on both platforms', () => {
  const { components } = JSON.parse(readFileSync(resolve(ROOT, 'docs/design-system/components.json'), 'utf8'));
  const native = pages.get('native.html');
  const web = pages.get('components.html') + pages.get('patterns.html');
  for (const [name, part] of Object.entries(components)) {
    for (const file of [part.mobile ?? []].flat()) assert.ok(native.includes(`apps/mobile/components/${file}`), `native.html does not mention ${name} (${file})`);
    for (const file of [part.web ?? []].flat()) assert.ok(web.includes(`apps/web/components/${file}`) || web.includes(`>${file}<`), `components.html and patterns.html do not mention ${name} (${file})`);
  }
});

test('component files the guide names still exist', () => {
  for (const [path] of matches(pages.get('components.html'), />(ui\/[\w-]+\.tsx?)</g)) {
    assert.ok(existsSync(resolve(ROOT, 'apps/web/components', path)), `components.html names ${path}, which is gone`);
  }
});

test('every custom property the guide names is generated', () => {
  const css = readFileSync(resolve(ROOT, 'docs/design-system/tokens.css'), 'utf8');
  for (const [name] of matches(all, /(--cd-[a-z0-9-]+[a-z0-9])/g)) {
    assert.ok(css.includes(`${name}:`), `${name} is not a token`);
  }
});

test('generated regions are current and settle after one pass', () => {
  for (const [file, html] of pages) assert.equal(renderPage(file, html, tokens), html, `${file} is stale. Run bun run tokens.`);
});

test('every colour states its use, and new ones cannot skip it', () => {
  assertColourUsage(tokens);
  const extra = structuredClone(tokens);
  extra.color.light.surprise = '#ffffff';
  assert.throws(() => assertColourUsage(extra), /surprise/);
});

test('contrast matches the published formula', () => {
  assert.equal(contrast('#000000', '#ffffff'), 21);
  assert.equal(contrast('#777777', '#ffffff').toFixed(2), '4.48');
});
