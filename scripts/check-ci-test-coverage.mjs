#!/usr/bin/env node
/**
 * T1-Z: CI test coverage guard for packages that CI invokes with
 * `pnpm --filter <pkg> test`.
 *
 *   node scripts/check-ci-test-coverage.mjs
 *   node scripts/check-ci-test-coverage.mjs --root <repo-root>
 *
 * Background: `pnpm --filter <pkg> test` can complete successfully without
 * running any tests when the package has no `test` script (or when the test
 * runner is configured to pass on an empty suite). A CI job that only chains
 * those filters can therefore look green while exercising nothing.
 *
 * This guard fails closed (exit 1) unless every expected package:
 *   - exists at the recorded directory and its package.json `name` matches the
 *     name used by CI (`pnpm --filter` matches by name, not path);
 *   - exposes a non-empty `scripts.test`; and
 *   - contains at least one test file (`*.test.*` / `*.spec.*`) outside build
 *     output and dependency directories.
 *
 * `@itwin/editor-common` is a type/contract-only package with no unit test
 * script. It is the ONLY explicit exemption; adding another requires editing
 * ALLOWLISTED_TEST_EXEMPT_PACKAGES and the review that goes with it.
 *
 * Exit codes: 0 = every expectation holds; 1 = coverage gap (or unreadable
 * package); 2 = usage/config error.
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));

/**
 * Packages that CI runs through `pnpm --filter <name> test` and that MUST have
 * a test script plus at least one test file. Keep in sync with the unit and
 * BFF jobs in .github/workflows/ci.yml.
 */
export const EXPECTED_TEST_PACKAGES = Object.freeze([
  Object.freeze({ name: '@luban-cad/shared', dir: 'luban-cad/packages/shared' }),
  Object.freeze({
    name: '@itwin/editor-backend',
    dir: 'luban-cad/packages/editor/backend',
  }),
  Object.freeze({
    name: '@itwin/editor-frontend',
    dir: 'luban-cad/packages/editor/frontend',
  }),
  Object.freeze({ name: '@luban-cad/viewer', dir: 'luban-cad/packages/viewer' }),
  Object.freeze({ name: '@luban-cad/web', dir: 'luban-cad/apps/web' }),
  Object.freeze({ name: '@luban-cad/bff', dir: 'services/bff' }),
]);

/**
 * Packages explicitly allowed to have no test script / test files. Each entry
 * must still exist and keep the expected package name.
 */
export const ALLOWLISTED_TEST_EXEMPT_PACKAGES = Object.freeze([
  Object.freeze({
    name: '@itwin/editor-common',
    dir: 'luban-cad/packages/editor/common',
    reason:
      'type/contract-only first-party package with no unit test script; behavior is covered by editor-backend/editor-frontend tests',
  }),
]);

/** Test file naming convention picked up by the unit test runners. */
const TEST_FILE_PATTERN = /\.(?:test|spec)\.(?:[cm]?[jt]sx?)$/;

/**
 * Directories that never contain source-of-truth unit tests: dependency and
 * build output trees (a stale `lib/` must not satisfy the check) plus e2e
 * suites, which the unit `test` scripts do not execute.
 */
const IGNORED_DIRECTORIES = new Set([
  'node_modules',
  'dist',
  'lib',
  'coverage',
  'build',
  'out',
  'e2e',
  'test-results',
  'playwright-report',
  'playwright',
  'tmp',
  'temp',
]);

function isTestFileName(name) {
  return TEST_FILE_PATTERN.test(name);
}

/** Recursively collect test files, skipping build/dependency/e2e trees. */
export function findTestFiles(packageDir) {
  const files = [];
  const stack = [packageDir];

  while (stack.length > 0) {
    const current = stack.pop();
    let entries;
    try {
      entries = readdirSync(current, { withFileTypes: true });
    } catch {
      continue;
    }

    for (const entry of entries) {
      const absolute = join(current, entry.name);
      if (entry.isDirectory()) {
        if (
          IGNORED_DIRECTORIES.has(entry.name) ||
          entry.name.startsWith('.')
        ) {
          continue;
        }
        stack.push(absolute);
      } else if (entry.isFile() && isTestFileName(entry.name)) {
        files.push(absolute);
      }
    }
  }

  files.sort();
  return files;
}

/**
 * Load and validate one package directory. Returns `{ packageJson, packageDir,
 * packageJsonPath }` or `{ failure }` (never throws for user-input problems).
 */
function loadPackage(root, entry) {
  const packageDir = resolve(root, entry.dir);
  const packageJsonPath = join(packageDir, 'package.json');

  if (!existsSync(packageJsonPath)) {
    return {
      failure: {
        code: 'missing-package',
        package: entry.name,
        dir: entry.dir,
        message: `${entry.name}: package.json not found at ${packageJsonPath}; ` +
          'CI expects this package, but its test step would cover nothing',
      },
    };
  }

  let packageJson;
  try {
    packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf8'));
  } catch (error) {
    return {
      failure: {
        code: 'invalid-package-json',
        package: entry.name,
        dir: entry.dir,
        message:
          `${entry.name}: cannot parse ${packageJsonPath}: ` +
          (error instanceof Error ? error.message : String(error)),
      },
    };
  }

  if (packageJson?.name !== entry.name) {
    return {
      failure: {
        code: 'name-mismatch',
        package: entry.name,
        dir: entry.dir,
        message:
          `${entry.name}: ${packageJsonPath} declares name ` +
          `${JSON.stringify(packageJson?.name)}; package name drift breaks ` +
          'CI package selection and silently skips the intended tests',
      },
    };
  }

  return { packageJson, packageDir, packageJsonPath };
}

function evaluateRequiredPackage(root, entry, failures) {
  const loaded = loadPackage(root, entry);
  if (loaded.failure) {
    failures.push(loaded.failure);
    return undefined;
  }

  const { packageJson, packageDir, packageJsonPath } = loaded;
  const testScript = packageJson.scripts?.test;
  if (typeof testScript !== 'string' || testScript.trim() === '') {
    failures.push({
      code: 'missing-test-script',
      package: entry.name,
      dir: entry.dir,
      message:
        `${entry.name}: scripts.test is missing or empty in ` +
        `${packageJsonPath}; CI can exit 0 without running any tests for ` +
        'this package',
    });
  }

  const testFiles = findTestFiles(packageDir);
  if (testFiles.length === 0) {
    failures.push({
      code: 'missing-test-files',
      package: entry.name,
      dir: entry.dir,
      message:
        `${entry.name}: no test files found under ${packageDir} ` +
        '(looked for *.test.* / *.spec.* outside node_modules, build output ' +
        'and e2e directories)',
    });
  }

  return {
    name: entry.name,
    dir: entry.dir,
    testScript: typeof testScript === 'string' ? testScript.trim() : undefined,
    testFileCount: testFiles.length,
  };
}

function evaluateAllowlistedPackage(root, entry, failures) {
  const loaded = loadPackage(root, entry);
  if (loaded.failure) {
    failures.push(loaded.failure);
    return undefined;
  }

  return {
    name: entry.name,
    dir: entry.dir,
    reason: entry.reason ?? 'explicitly allowlisted as having no tests',
  };
}

/**
 * Evaluate the guard. Pure read-only inspection; never executes package
 * scripts. Exposed for node:test fixtures.
 *
 * @param {{
 *   root?: string,
 *   expected?: ReadonlyArray<{ name: string, dir: string }>,
 *   allowlist?: ReadonlyArray<{ name: string, dir: string, reason?: string }>,
 * }} [options]
 */
export function checkTestCoverage(options = {}) {
  const root = resolve(options.root ?? REPO_ROOT);
  const expected = options.expected ?? EXPECTED_TEST_PACKAGES;
  const allowlist = options.allowlist ?? ALLOWLISTED_TEST_EXEMPT_PACKAGES;

  const failures = [];

  if (expected.length === 0) {
    failures.push({
      code: 'empty-expectation',
      package: '<config>',
      dir: '.',
      message:
        'no expected test packages configured; a guard with nothing to check ' +
        'must fail instead of reporting success',
    });
  }

  const seenNames = new Set();
  for (const entry of [...expected, ...allowlist]) {
    if (seenNames.has(entry.name)) {
      failures.push({
        code: 'duplicate-package',
        package: entry.name,
        dir: entry.dir,
        message:
          `duplicate package name in expected/allowlisted configuration: ` +
          `${entry.name} (a package cannot be both required and exempt)`,
      });
    }
    seenNames.add(entry.name);
  }

  const required = [];
  for (const entry of expected) {
    const evaluated = evaluateRequiredPackage(root, entry, failures);
    if (evaluated !== undefined) required.push(evaluated);
  }

  const allowlisted = [];
  for (const entry of allowlist) {
    const evaluated = evaluateAllowlistedPackage(root, entry, failures);
    if (evaluated !== undefined) allowlisted.push(evaluated);
  }

  return {
    ok: failures.length === 0,
    root,
    required,
    allowlisted,
    failures,
  };
}

function usage() {
  return [
    'Usage:',
    '  node scripts/check-ci-test-coverage.mjs [--root <repo-root>]',
    '',
    'Verifies that every CI-tested package has a non-empty scripts.test and at',
    'least one test file. @itwin/editor-common is explicitly allowlisted.',
    '',
    'Exit codes: 0 = OK; 1 = coverage gap; 2 = usage error.',
  ].join('\n');
}

export function main(argv) {
  let root;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      console.log(usage());
      return 0;
    }
    if (arg === '--root') {
      const next = argv[index + 1];
      if (next === undefined) {
        console.error(`--root requires a value\n${usage()}`);
        return 2;
      }
      root = next;
      index += 1;
      continue;
    }
    console.error(`unknown argument: ${arg}\n${usage()}`);
    return 2;
  }

  const result = checkTestCoverage(root === undefined ? {} : { root });

  if (result.ok) {
    console.log(
      `CI test coverage check (T1-Z) at ${result.root}: ` +
        `${result.required.length} package(s) with tests, ` +
        `${result.allowlisted.length} explicitly allowlisted`,
    );
    for (const entry of result.required) {
      console.log(
        `  OK   ${entry.name} (${entry.dir}): ` +
          `${entry.testFileCount} test file(s); test script present`,
      );
    }
    for (const entry of result.allowlisted) {
      console.log(
        `  SKIP ${entry.name} (${entry.dir}): allowlisted - ${entry.reason}`,
      );
    }
    console.log(
      `CI test coverage: OK (${result.required.length} with tests; ` +
        `${result.allowlisted.length} allowlisted)`,
    );
    return 0;
  }

  console.error(
    `CI test coverage check failed (${result.failures.length} issue(s)):`,
  );
  for (const failure of result.failures) {
    console.error(`  [${failure.code}] ${failure.message}`);
  }
  console.error(
    'CI test coverage: FAILED - fix the package/test layout; do not rely on ' +
      'pnpm --filter exiting 0 without a test script.',
  );
  return 1;
}

if (
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
) {
  process.exitCode = main(process.argv.slice(2));
}
