import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderCss, renderMobileTheme, TOKENS, WEB_OUT } from '../generate-tokens.mjs';

const source = () => JSON.parse(readFileSync(TOKENS, 'utf8'));
// The palette carries no mobile overrides today; these exercise the mechanism.
const overrides = {
  light: { accent: '#5A2950', 'accent-hover': '#6E3563', 'accent-fg': '#FCF7FB', 'accent-soft': '#F4E8F1', 'accent-border': '#D9BCD2', focus: '{accent}' },
  dark: { accent: '#E3B9DA', 'accent-hover': '#D4A5CB', 'accent-fg': '#2A1026', 'accent-soft': '#36202F', 'accent-border': '#6B4462', focus: '{accent}' },
};
test('mobile overrides replace only the named tokens', () => {
  const tokens = source();
  tokens.color.mobile = structuredClone(overrides);
  const output = renderMobileTheme(tokens);
  for (const mode of ['light', 'dark']) {
    const block = output.split(`  ${mode}: {`)[1].split('  },')[0];
    for (const [name, value] of Object.entries(overrides[mode]).filter(([name]) => name !== 'focus')) {
      const key = name.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
      assert.ok(block.includes(`${key}: '${value}'`), `${mode} ${name} must use the mobile override`);
    }
    assert.ok(block.includes(`bg: '${tokens.color[mode].bg}'`));
  }
});

test('unknown mobile color keys reject in either mode instead of silently disappearing', () => {
  for (const mode of ['light', 'dark']) {
    const tokens = source();
    tokens.color.mobile = { [mode]: { accnet: '#ffffff' } };
    assert.throws(() => renderMobileTheme(tokens), /color\.mobile\.(light|dark).*accnet/);
  }
});

test('mobile aliases resolve after merge, including inherited and chained aliases', () => {
  const tokens = source();
  tokens.color.mobile = structuredClone(overrides);
  for (const mode of ['light', 'dark']) {
    delete tokens.color.mobile[mode].focus;
    tokens.color[mode].focus = '{accent}';
    tokens.color.mobile[mode]['accent-border'] = '{focus}';
  }
  const output = renderMobileTheme(tokens);
  for (const mode of ['light', 'dark']) {
    const block = output.split(`  ${mode}: {`)[1].split('  },')[0];
    for (const name of ['accent', 'focus', 'accentBorder']) {
      assert.ok(block.includes(`${name}: '${overrides[mode].accent}'`), `${mode} ${name} must resolve against the merged palette`);
    }
  }
});

test('invalid and circular mobile aliases reject with an actionable error', () => {
  for (const alias of ['{missing}', '{focus}']) {
    const tokens = source();
    tokens.color.mobile = { light: { focus: alias } };
    assert.throws(() => renderMobileTheme(tokens), /Alias.*(missing|focus).*color\.mobile\.light/);
  }
});

test('mobile overrides leave web CSS byte-identical and do not mutate canonical colors', () => {
  const tokens = source();
  tokens.color.mobile = structuredClone(overrides);
  const before = structuredClone(tokens);
  const withoutMobile = source();
  renderMobileTheme(tokens);
  assert.deepEqual(tokens, before);
  assert.equal(renderCss(tokens), renderCss(withoutMobile));
  assert.equal(renderCss(tokens), readFileSync(WEB_OUT, 'utf8'));
});

test('Plum is the one accent: web and mobile share every colour', () => {
  const tokens = source();
  assert.equal(tokens.color.mobile, undefined);
  assert.match(renderMobileTheme(tokens), /accent: '#702562'/);
});

test('mobile has one type scale: the web\'s, with its values for small screens', () => {
  const tokens = source();
  const before = structuredClone(tokens);
  const type = output => output.split('export const type = {')[1].split('} as const;')[0];
  const output = renderMobileTheme(tokens);
  assert.match(type(output), /title1: \{ family: 'serif'.*fontSize: 32, lineHeight: 35\.2.*letterSpacing: -0\.704/);
  assert.match(type(output), /reader: \{ family: 'serif'.*fontSize: 17, lineHeight: 29\.24/);
  assert.match(type(output), /bodySm: .*lineHeight: 20\.925/);
  assert.doesNotMatch(type(output), /textTransform/);
  assert.doesNotMatch(output, /webType|webColors/);
  assert.deepEqual(tokens, before, 'generating must not change the source');
  tokens.typography.scale['title-2'].size = '21px';
  assert.match(type(renderMobileTheme(tokens)), /title2: \{ family: 'serif'.*fontSize: 21/);
});

test('compact overrides reject unknown roles rather than dropping a typo', () => {
  const tokens = source();
  tokens.typography.compact.scale.titel = { size: '12px' };
  assert.throws(() => renderMobileTheme(tokens), /typography\.compact\.scale.*titel/);
});

test('reference CSS and runtime CSS are generated together', async () => {
  const { build, REFERENCE_OUT } = await import('../generate-tokens.mjs');
  const outputs = new Map(build());
  assert.equal(outputs.get(REFERENCE_OUT), outputs.get(WEB_OUT));
  assert.equal(readFileSync(REFERENCE_OUT, 'utf8'), outputs.get(WEB_OUT));
});

test('twelve roles are current, and each retired one names a current replacement', () => {
  const { scale } = source().typography;
  const current = Object.keys(scale).filter(role => !scale[role].retired);
  assert.equal(current.length, 12);
  assert.deepEqual(
    Object.fromEntries(Object.entries(scale).filter(([, spec]) => spec.retired).map(([role, spec]) => [role, spec.retired])),
    {
      display: 'title-1', edition: 'lead', 'feed-row': 'title-2', saving: 'title-3',
      'reader-heading': 'page', 'reader-subheading': 'title-2', 'brief-summary': 'body', 'brief-key-point': 'body',
    },
  );
  assert.match(renderMobileTheme(source()), /label: \{ family: 'sans'.*fontSize: 12, lineHeight: 15\.6/);
});

test('web classes and the guide stylesheet come from the same roles', async () => {
  const { build, renderTypeClasses, WEB_TYPE_OUT, GUIDE_TYPE_OUT } = await import('../generate-tokens.mjs');
  const outputs = new Map(build());
  assert.equal(readFileSync(WEB_TYPE_OUT, 'utf8'), outputs.get(WEB_TYPE_OUT));
  assert.equal(readFileSync(GUIDE_TYPE_OUT, 'utf8'), outputs.get(GUIDE_TYPE_OUT));
  const tokens = source();
  tokens.typography.scale.meta.size = '80px';
  assert.match(renderTypeClasses(tokens), /\.type-meta[^}]*5rem/);
  assert.doesNotMatch(outputs.get(GUIDE_TYPE_OUT), /type-(display|edition|feed-row|saving|brief)/);
  tokens.typography.scale.meta.retired = 'nothing';
  assert.throws(() => renderTypeClasses(tokens), /nothing/);
});
