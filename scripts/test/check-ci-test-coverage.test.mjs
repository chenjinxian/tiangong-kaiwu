/**
 * Tests for the T1-Z CI test coverage guard.
 *
 *   node --test scripts/test/check-ci-test-coverage.test.mjs
 *
 * Synthetic packages live under the OS temp directory. The guard must fail
 * closed when a CI expectation points at a missing package, a package name
 * drifts from its directory, a test script is missing/empty, or a package has
 * no test files. `@itwin/editor-common` is allowed to have no tests, but only
 * through an explicit allowlist entry.
 *
 * No network access; the real-repository case only reads package.json files and
 * test file names.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  ALLOWLISTED_TEST_EXEMPT_PACKAGES,
  EXPECTED_TEST_PACKAGES,
  checkTestCoverage,
} from '../check-ci-test-coverage.mjs';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SCRIPT = join(REPO_ROOT, 'scripts', 'check-ci-test-coverage.mjs');
const CI_WORKFLOW = join(REPO_ROOT, '.github', 'workflows', 'ci.yml');

function tempRoot(t) {
  const root = mkdtempSync(join(tmpdir(), 'ci-test-coverage-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function write(root, rel, text) {
  const absolute = join(root, rel);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(absolute, text);
}

function packageJson(name, scripts) {
  return JSON.stringify(
    { name, version: '0.0.0', private: true, scripts },
    null,
    2,
  );
}

function runCli(args) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
}

test('real repository: expected CI packages have test scripts and test files', () => {
  const result = checkTestCoverage({ root: REPO_ROOT });

  assert.equal(result.ok, true, JSON.stringify(result.failures, null, 2));
  assert.deepEqual(
    result.required.map((entry) => entry.name),
    EXPECTED_TEST_PACKAGES.map((entry) => entry.name),
  );
  for (const entry of result.required) {
    assert.ok(
      entry.testFileCount > 0,
      `${entry.name} must expose at least one test file`,
    );
    assert.ok(
      typeof entry.testScript === 'string' && entry.testScript.trim() !== '',
      `${entry.name} must expose a non-empty test script`,
    );
  }

  const editorCommon = result.allowlisted.find(
    (entry) => entry.name === '@itwin/editor-common',
  );
  assert.ok(editorCommon, '@itwin/editor-common must be explicitly allowlisted');
  assert.equal(
    ALLOWLISTED_TEST_EXEMPT_PACKAGES.some(
      (entry) => entry.name === '@itwin/editor-common',
    ),
    true,
  );
});

test('package with a test script and a test file passes', (t) => {
  const root = tempRoot(t);
  write(
    root,
    'packages/good/package.json',
    packageJson('@fixture/good', { test: 'vitest run' }),
  );
  write(root, 'packages/good/src/good.test.ts', 'export {};\n');

  const result = checkTestCoverage({
    root,
    expected: [{ name: '@fixture/good', dir: 'packages/good' }],
    allowlist: [],
  });

  assert.equal(result.ok, true, JSON.stringify(result.failures, null, 2));
  assert.equal(result.required.length, 1);
  assert.equal(result.required[0].name, '@fixture/good');
  assert.equal(result.required[0].testScript, 'vitest run');
  assert.equal(result.required[0].testFileCount, 1);
  assert.deepEqual(result.failures, []);
});

test('missing test script fails instead of exiting 0', (t) => {
  const root = tempRoot(t);
  write(
    root,
    'packages/no-script/package.json',
    packageJson('@fixture/no-script', { build: 'tsc' }),
  );
  write(root, 'packages/no-script/src/no-script.test.ts', 'export {};\n');

  const result = checkTestCoverage({
    root,
    expected: [{ name: '@fixture/no-script', dir: 'packages/no-script' }],
    allowlist: [],
  });

  assert.equal(result.ok, false);
  assert.equal(result.failures.length, 1);
  assert.equal(result.failures[0].code, 'missing-test-script');
  assert.match(result.failures[0].message, /scripts\.test/);
});

test('empty test script fails instead of exiting 0', (t) => {
  const root = tempRoot(t);
  write(
    root,
    'packages/empty-script/package.json',
    packageJson('@fixture/empty-script', { test: '   ' }),
  );
  write(root, 'packages/empty-script/src/empty-script.test.ts', 'export {};\n');

  const result = checkTestCoverage({
    root,
    expected: [{ name: '@fixture/empty-script', dir: 'packages/empty-script' }],
    allowlist: [],
  });

  assert.equal(result.ok, false);
  assert.equal(result.failures[0].code, 'missing-test-script');
});

test('package with a test script but no test files fails', (t) => {
  const root = tempRoot(t);
  write(
    root,
    'packages/no-files/package.json',
    packageJson('@fixture/no-files', { test: 'vitest run' }),
  );
  write(root, 'packages/no-files/src/index.ts', 'export const value = 1;\n');

  const result = checkTestCoverage({
    root,
    expected: [{ name: '@fixture/no-files', dir: 'packages/no-files' }],
    allowlist: [],
  });

  assert.equal(result.ok, false);
  assert.equal(result.failures.length, 1);
  assert.equal(result.failures[0].code, 'missing-test-files');
  assert.match(result.failures[0].message, /no test files/i);
});

test('stale build output and node_modules do not count as test files', (t) => {
  const root = tempRoot(t);
  write(
    root,
    'packages/build-only/package.json',
    packageJson('@fixture/build-only', { test: 'vitest run' }),
  );
  write(root, 'packages/build-only/src/index.ts', 'export const value = 1;\n');
  write(root, 'packages/build-only/lib/index.test.js', 'export {};\n');
  write(root, 'packages/build-only/dist/index.test.js', 'export {};\n');
  write(
    root,
    'packages/build-only/node_modules/dep/index.test.js',
    'export {};\n',
  );

  const result = checkTestCoverage({
    root,
    expected: [{ name: '@fixture/build-only', dir: 'packages/build-only' }],
    allowlist: [],
  });

  assert.equal(result.ok, false);
  assert.equal(result.failures[0].code, 'missing-test-files');
});

test('allowlisted package passes without a test script or test files', (t) => {
  const root = tempRoot(t);
  write(
    root,
    'packages/good/package.json',
    packageJson('@fixture/good', { test: 'vitest run' }),
  );
  write(root, 'packages/good/src/good.test.ts', 'export {};\n');
  write(
    root,
    'packages/editor-common/package.json',
    packageJson('@fixture/editor-common', { build: 'tsc' }),
  );

  const result = checkTestCoverage({
    root,
    expected: [{ name: '@fixture/good', dir: 'packages/good' }],
    allowlist: [
      {
        name: '@fixture/editor-common',
        dir: 'packages/editor-common',
        reason: 'types-only fixture package',
      },
    ],
  });

  assert.equal(result.ok, true, JSON.stringify(result.failures, null, 2));
  assert.equal(result.required.length, 1);
  assert.equal(result.allowlisted.length, 1);
  assert.equal(result.allowlisted[0].name, '@fixture/editor-common');
  assert.equal(result.allowlisted[0].reason, 'types-only fixture package');
});

test('missing expected package directory fails', (t) => {
  const root = tempRoot(t);

  const result = checkTestCoverage({
    root,
    expected: [{ name: '@fixture/ghost', dir: 'packages/ghost' }],
    allowlist: [],
  });

  assert.equal(result.ok, false);
  assert.equal(result.failures[0].code, 'missing-package');
  assert.match(result.failures[0].message, /package\.json/);
});

test('package name drift fails so pnpm --filter cannot silently match nothing', (t) => {
  const root = tempRoot(t);
  write(
    root,
    'packages/misnamed/package.json',
    packageJson('@fixture/renamed', { test: 'vitest run' }),
  );
  write(root, 'packages/misnamed/src/misnamed.test.ts', 'export {};\n');

  const result = checkTestCoverage({
    root,
    expected: [{ name: '@fixture/misnamed', dir: 'packages/misnamed' }],
    allowlist: [],
  });

  assert.equal(result.ok, false);
  assert.equal(result.failures[0].code, 'name-mismatch');
});

test('malformed package.json fails closed', (t) => {
  const root = tempRoot(t);
  write(root, 'packages/broken/package.json', '{ not valid json');

  const result = checkTestCoverage({
    root,
    expected: [{ name: '@fixture/broken', dir: 'packages/broken' }],
    allowlist: [],
  });

  assert.equal(result.ok, false);
  assert.equal(result.failures[0].code, 'invalid-package-json');
});

test('duplicate package expectations fail closed', (t) => {
  const root = tempRoot(t);
  write(
    root,
    'packages/dup/package.json',
    packageJson('@fixture/dup', { test: 'vitest run' }),
  );
  write(root, 'packages/dup/src/dup.test.ts', 'export {};\n');

  const result = checkTestCoverage({
    root,
    expected: [
      { name: '@fixture/dup', dir: 'packages/dup' },
      { name: '@fixture/dup', dir: 'packages/dup' },
    ],
    allowlist: [],
  });

  assert.equal(result.ok, false);
  assert.match(result.failures[0].message, /duplicate/i);
});

test('CLI exits 0 on the real repository', () => {
  const result = runCli([]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /CI test coverage/i);
});

test('CLI exits 1 when packages are missing (no silent success)', (t) => {
  const root = tempRoot(t);
  const result = runCli(['--root', root]);

  assert.equal(result.status, 1, result.stdout);
  assert.match(result.stderr, /CI test coverage check failed/i);
  assert.match(result.stderr, /missing-package/);
});

test('CLI usage: --help exits 0 and unknown arguments exit 2', () => {
  const help = runCli(['--help']);
  assert.equal(help.status, 0);
  assert.match(help.stdout, /Usage:/);

  const unknown = runCli(['--definitely-not-an-option']);
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /unknown argument/);
});

test('CI workflow runs the guard and its node:test suite', () => {
  const workflow = readFileSync(CI_WORKFLOW, 'utf8');
  assert.match(workflow, /node scripts\/check-ci-test-coverage\.mjs/);
  assert.match(
    workflow,
    /node --test scripts\/test\/check-ci-test-coverage\.test\.mjs/,
  );
});
