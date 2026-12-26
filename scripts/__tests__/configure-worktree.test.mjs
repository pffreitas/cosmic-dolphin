import assert from 'node:assert/strict';
import { execFile, execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseEnv, promisify } from 'node:util';
import { configureWorktree, moveLocalUrls, portsFor, setEnv } from '../configure-worktree.mjs';

const script = join(import.meta.dirname, '..', 'configure-worktree.mjs');
const git = (cwd, ...args) => execFileSync('git', ['-C', cwd, '-c', 'user.name=t', '-c', 'user.email=t@example.test', ...args], { stdio: 'pipe' });
const env = (root, path) => parseEnv(readFileSync(join(root, path), 'utf8'));

function repository(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'worktree-ports-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const main = join(base, 'main');
  mkdirSync(main);
  git(main, 'init', '--quiet');
  git(main, 'commit', '--quiet', '--allow-empty', '-m', 'init');
  const add = (name) => {
    const root = join(base, name);
    git(main, 'worktree', 'add', '--quiet', '--detach', root);
    for (const dir of ['apps/web', 'apps/api', 'apps/worker', 'apps/mobile']) mkdirSync(join(root, dir), { recursive: true });
    writeFileSync(join(root, '.env'), 'API_PORT=3002\nWORKER_PORT=3003\nJWT_SECRET="a=b"\nSUPABASE_URL=https://example.supabase.co\n');
    writeFileSync(join(root, 'apps/web/.env.local'), 'NEXT_PUBLIC_BASE_URL=http://localhost:3001\nNEXT_PUBLIC_API_URL=http://localhost:3002\n');
    writeFileSync(join(root, 'apps/mobile/.env'), 'EXPO_PUBLIC_API_URL=http://192.168.1.20:3002\n');
    return root;
  };
  return { main, add };
}

test('a worktree gets its own ports, queue-free worker and test database', (t) => {
  const { add } = repository(t);
  const root = add('one');
  const { ports, slot } = configureWorktree(root);
  assert.equal(slot, 1);
  assert.deepEqual(ports, { web: 20011, api: 20012, worker: 20013, testDb: 20014 });

  const backend = env(root, '.env');
  assert.equal(backend.API_PORT, '20012');
  assert.equal(backend.WORKER_PORT, '20013');
  assert.equal(backend.FRONTEND_URL, 'http://localhost:20011');
  assert.equal(backend.QUEUE_AUTO_START, 'false');
  assert.equal(backend.DIGEST_SCHEDULER_ENABLED, 'false');
  assert.equal(backend.JWT_SECRET, 'a=b');
  assert.equal(backend.SUPABASE_URL, 'https://example.supabase.co');

  const web = env(root, 'apps/web/.env.local');
  assert.equal(web.WEB_PORT, '20011');
  assert.equal(web.NEXT_PUBLIC_BASE_URL, 'http://localhost:20011');
  assert.equal(web.NEXT_PUBLIC_API_URL, 'http://localhost:20012');
  assert.equal(env(root, 'apps/mobile/.env').EXPO_PUBLIC_API_URL, 'http://192.168.1.20:20012');

  for (const path of ['.env.test', 'apps/api/.env.test', 'apps/worker/.env.test']) {
    assert.equal(env(root, path).DATABASE_URL, 'postgres://postgres:postgres@127.0.0.1:20014/postgres');
    assert.equal(env(root, path).COMPOSE_PROJECT_NAME, 'cosmic-dolphin-wt1');
  }
});

test('the worker gets the shared browser unless the env file names another', (t) => {
  const { add } = repository(t);
  const [shared, own] = [add('shared'), add('own')];
  writeFileSync(join(own, '.env'), 'LIGHTPANDA_BINARY_PATH=/opt/lightpanda\n');
  for (const root of [shared, own]) configureWorktree(root, '/repo/.git/lightpanda-1.0.2');
  assert.equal(env(shared, '.env').LIGHTPANDA_BINARY_PATH, '/repo/.git/lightpanda-1.0.2');
  assert.equal(env(own, '.env').LIGHTPANDA_BINARY_PATH, '/opt/lightpanda');
});

test('the main checkout is left alone', (t) => {
  const { main, add } = repository(t);
  add('one');
  writeFileSync(join(main, '.env'), 'API_PORT=3002\n');
  assert.equal(configureWorktree(main), null);
  assert.equal(readFileSync(join(main, '.env'), 'utf8'), 'API_PORT=3002\n');
  assert.equal(existsSync(join(main, '.env.test')), false);
});

test('a repeat run keeps the slot and changes nothing', (t) => {
  const { add } = repository(t);
  const root = add('one');
  configureWorktree(root);
  const before = readFileSync(join(root, '.env'), 'utf8');
  assert.equal(configureWorktree(root).slot, 1);
  assert.equal(readFileSync(join(root, '.env'), 'utf8'), before);
});

test('removing a worktree frees its slot', (t) => {
  const { main, add } = repository(t);
  const one = add('one');
  configureWorktree(one);
  assert.equal(configureWorktree(add('two')).slot, 2);
  git(main, 'worktree', 'remove', '--force', one);
  assert.equal(configureWorktree(add('three')).slot, 1);
});

test('worktrees set up at the same moment get different slots', async (t) => {
  const { add } = repository(t);
  const roots = Array.from({ length: 8 }, (_, i) => add(`w${i}`));
  await Promise.all(roots.map((root) => promisify(execFile)(process.execPath, [script, root])));
  const ports = roots.map((root) => env(root, '.env').API_PORT);
  assert.equal(new Set(ports).size, roots.length);
});

test('setEnv replaces duplicates and moveLocalUrls keeps hosted and unrelated URLs', () => {
  const text = setEnv('A=1\nB=2\nexport A=3\n', { A: 4 });
  assert.equal(text.match(/^(export )?A=/gm).length, 1);
  assert.deepEqual({ ...parseEnv(text) }, { B: '2', A: '4' });
  const urls = 'https://api.example.com:3002 http://localhost:30021 http://127.0.0.1:3002/x';
  assert.equal(moveLocalUrls(urls, { 3002: portsFor(1).api }), 'https://api.example.com:3002 http://localhost:30021 http://127.0.0.1:20012/x');
});
