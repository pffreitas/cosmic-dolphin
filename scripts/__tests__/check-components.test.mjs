import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { checkComponents, LIST, rawControls } from '../check-components.mjs';

function check(t, change = () => {}) {
  const root = mkdtempSync(join(tmpdir(), 'components-check-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const files = {
    'docs/design-system/components.md': '# Components\n\n## Button\n\n## Remaining primitives\n',
    'apps/web/components/ui/button.tsx': 'export const Button = () => <button />;',
    'apps/web/components/row.tsx': 'export const Row = () => <button />;',
    'apps/mobile/components/ui/Button.tsx': 'import { Pressable } from "react-native";',
    'apps/mobile/components/ui/theme.ts': 'export {};',
    'apps/mobile/app/home.tsx': 'import { Alert, View } from "react-native";',
  };
  const list = {
    components: { Button: { group: 'base', guide: 'Button', web: 'ui/button.tsx', mobile: 'ui/Button.tsx' } },
    notParts: { mobile: { 'ui/theme.ts': 'Values.' } },
    exceptions: { web: { 'components/row.tsx': { uses: ['<button>'], why: 'The whole row is a button.' } }, mobile: { 'app/home.tsx': { uses: ['Alert'], step: 6 } } },
  };
  change(files, list);
  for (const [path, text] of Object.entries({ ...files, [LIST]: JSON.stringify(list) })) { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); }
  return checkComponents(root).join('\n');
}

test('a list that matches the code passes', t => assert.equal(check(t), ''));
test('a listed file that does not exist fails', t => assert.match(check(t, (_, list) => { list.components.Button.web = 'ui/gone.tsx'; }), /ui\/gone\.tsx does not exist/));
test('a new file in ui that is not listed fails', t => assert.match(check(t, files => { files['apps/mobile/components/ui/Chip.tsx'] = ''; }), /ui\/Chip\.tsx: not in/));
test('a missing platform needs a reason', t => {
  const only = why => (files, list) => { delete files['apps/mobile/components/ui/Button.tsx']; Object.assign(list.components.Button, { mobile: null, why }); };
  assert.match(check(t, only()), /has no mobile file, so it needs a "why"/);
  assert.equal(check(t, only('Phones use rows.')), '');
});
test('the guide and the list describe the same parts', t => {
  assert.match(check(t, files => { files['docs/design-system/components.md'] += '\n## Slider\n'; }), /section "Slider" has no part/);
  assert.match(check(t, (_, list) => { list.components.Button.guide = 'Buttons'; }), /has no section "Buttons"/);
});
test('a screen that draws its own control fails', t => {
  assert.match(check(t, files => { files['apps/web/app/page.tsx'] = '<textarea />'; }), /app\/page\.tsx: uses <textarea>/);
  assert.match(check(t, files => { files['apps/mobile/app/home.tsx'] = 'import { Alert, Modal } from "react-native";'; }), /app\/home\.tsx: uses Modal\./);
});
test('an exception that is no longer needed fails, so the list shrinks', t => {
  assert.match(check(t, files => { files['apps/mobile/app/home.tsx'] = 'import { View } from "react-native";'; }), /no longer uses Alert/);
  assert.match(check(t, files => { delete files['apps/mobile/app/home.tsx']; }), /is not a checked file/);
});
test('an exception needs a reason or a step', t => assert.match(check(t, (_, list) => { delete list.exceptions.web['components/row.tsx'].why; }), /needs a "why"/));
test('reads imports, not words', () => {
  assert.deepEqual(rawControls('mobile', 'import React from "react";\nimport {\n  Pressable as Touch,\n  type TextInputProps,\n  View,\n} from "react-native";\nimport type { Modal } from "react-native";\n// import { Alert } from "react-native";'), ['Pressable']);
  assert.deepEqual(rawControls('mobile', 'import { Ionicons } from "@expo/vector-icons";\nimport { Button } from "./ui/Signal";\nimport { Button as New } from "./ui/Button";'), ['@expo/vector-icons', 'Signal']);
  assert.deepEqual(rawControls('web', '/** A `<button>` here. */\nimport * as Dialog from "@radix-ui/react-dialog";\nimport { Slot } from "@radix-ui/react-slot";\n<input />'), ['<input>', '@radix-ui/react-dialog']);
});
