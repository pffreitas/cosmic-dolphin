import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

const script = join(import.meta.dirname, '..', 'install-lightpanda.sh');

/** Runs the installer as another machine, with a download that is not the browser. */
function install(t, system, machine) {
  const root = mkdtempSync(join(tmpdir(), 'install-lightpanda-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const bin = join(root, 'bin');
  const out = join(root, 'out');
  mkdirSync(bin);
  mkdirSync(out);
  const stub = (name, body) => writeFileSync(join(bin, name), `#!/bin/sh\n${body}\n`, { mode: 0o755 });
  stub('uname', `[ "$1" = -s ] && echo ${system} || echo ${machine}`);
  stub('curl', `for last; do :; done; echo "$@" > '${join(root, 'request')}'; echo tampered > "$last"`);
  const destination = join(out, 'lightpanda');
  writeFileSync(destination, 'previous');
  const result = spawnSync('sh', [script, destination], {
    encoding: 'utf8', env: { ...process.env, PATH: `${bin}:${process.env.PATH}` },
  });
  const request = join(root, 'request');
  return { ...result, out, destination, request: existsSync(request) ? readFileSync(request, 'utf8') : '' };
}

for (const [system, machine, asset] of [
  ['Linux', 'x86_64', 'x86_64-linux'],
  ['Linux', 'aarch64', 'aarch64-linux'],
  ['Darwin', 'x86_64', 'x86_64-macos'],
  ['Darwin', 'arm64', 'aarch64-macos'],
]) {
  test(`${system} ${machine} downloads its own build and rejects a wrong checksum`, (t) => {
    const { status, stderr, request, out, destination } = install(t, system, machine);
    assert.match(request, new RegExp(`/lightpanda-${asset} `));
    assert.notEqual(status, 0);
    assert.match(stderr, /checksum mismatch/);
    assert.equal(readFileSync(destination, 'utf8'), 'previous');
    assert.deepEqual(readdirSync(out), ['lightpanda']);
  });
}

test('an unsupported platform downloads nothing', (t) => {
  const { status, stderr, request } = install(t, 'FreeBSD', 'amd64');
  assert.notEqual(status, 0);
  assert.match(stderr, /Unsupported Lightpanda platform/);
  assert.equal(request, '');
});
