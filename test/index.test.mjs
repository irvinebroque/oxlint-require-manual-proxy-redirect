import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import test from 'node:test';
import plugin, { rule } from '../src/index.mjs';

const root = resolve(import.meta.dirname, '..');
const pluginPath = join(root, 'src/index.mjs');
const oxlintBin =
  process.env.OXLINT_BIN ??
  (existsSync(join(root, 'node_modules/.bin/oxlint'))
    ? join(root, 'node_modules/.bin/oxlint')
    : 'oxlint');

function lint(t, code, filename = 'proxy.ts') {
  const dir = mkdtempSync(join(tmpdir(), 'oxlint-require-manual-proxy-redirect-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const configPath = join(dir, '.oxlintrc.json');
  const filePath = join(dir, filename);
  writeFileSync(
    configPath,
    JSON.stringify({
      categories: { correctness: 'off' },
      jsPlugins: [pluginPath],
      rules: {
        'oxlint-require-manual-proxy-redirect/require-manual-proxy-redirect': 'error',
      },
    }),
  );
  writeFileSync(filePath, code);
  const result = spawnSync(oxlintBin, ['-c', configPath, '-f', 'json', filePath], {
    cwd: dir,
    encoding: 'utf8',
  });
  assert.ifError(result.error);
  assert.ok(result.status === 0 || result.status === 1, result.stderr || result.stdout);
  return JSON.parse(result.stdout).diagnostics;
}

test('flags outbound fetch calls missing literal redirect: manual or allowing later overrides', (t) => {
  const cases = [
    'fetch(request);',
    "fetch(request, { method: 'GET' });",
    'fetch(request, options);',
    "globalThis.fetch(request, { redirect: 'follow' });",
    "fetch(request, { redirect: 'error' });",
    'fetch(request, { redirect: mode });',
    "globalThis['fetch'](request, { redirect: 'manual', ...overrides });",
    "fetch(request, { redirect: 'manual', [key]: value });",
    "fetch(request, { ['redirect']: 'manual' });",
  ];
  for (const code of cases) {
    const diagnostics = lint(t, code);
    assert.equal(diagnostics.length, 1, code);
    assert.equal(
      diagnostics[0].code,
      'oxlint-require-manual-proxy-redirect(require-manual-proxy-redirect)',
    );
  }
});

test('allows fetch calls with final literal redirect: manual and non-global fetch methods', (t) => {
  const cases = [
    "fetch(request, { redirect: 'manual' });",
    "globalThis.fetch(request, { headers, redirect: 'manual' });",
    "globalThis['fetch'](request, { 'redirect': 'manual' });",
    "fetch(request, { ...overrides, redirect: 'manual' });",
    'env.ASSETS.fetch(request);',
    'serviceClient.fetch(url);',
  ];
  for (const code of cases) {
    const diagnostics = lint(t, code);
    assert.deepEqual(diagnostics, [], code);
  }
});

test('counts mixed valid and invalid calls accurately in a proxy file', (t) => {
  const diagnostics = lint(
    t,
    `
    fetch(request, { redirect: 'manual' });
    env.ASSETS.fetch(request);
    fetch(request);
    globalThis.fetch(request, { redirect: 'follow' });
    globalThis['fetch'](request, { redirect: 'manual', ...overrides });
    `,
  );
  assert.equal(diagnostics.length, 3);
});

test('exports the rule and default Oxlint plugin metadata', () => {
  assert.equal(plugin.meta.name, 'oxlint-require-manual-proxy-redirect');
  assert.equal(plugin.rules['require-manual-proxy-redirect'], rule);
  assert.equal(typeof rule.create, 'function');
});
