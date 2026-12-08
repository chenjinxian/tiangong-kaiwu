/**
 * Tests for scripts/check-rpc-validator-freeze.mjs (X-31).
 *
 * Dependency-free: run with `node --test scripts/check-rpc-validator-freeze.test.mjs`.
 * Synthetic TypeScript fixtures prove comment/format-only edits do not drift,
 * while exported-surface changes AND internal function-body semantic changes
 * do. No network access. The real-repository case uses the workspace TypeScript
 * install and the committed docs/architecture/rpc-validator-freeze.json.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCRIPT = join(REPO_ROOT, 'scripts', 'check-rpc-validator-freeze.mjs');
const SOURCE_REL = 'rpc/v2-fields.ts';
const MODULE_ID = '@luban-cad/shared:src/rpc/v2-fields';

function run(args, options = {}) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: options.cwd ?? REPO_ROOT,
    encoding: 'utf8',
  });
}

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'rpc-validator-freeze-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

const SOURCE = `// Synthetic fixture for the RPC v2-field validator freeze gate.
export type RpcV2FieldErrorCode =
  | "rpc-v2/invalid-envelope"
  | "rpc-v2/unsupported-ref-version";

export interface RpcV2FieldDiagnostic {
  readonly code: RpcV2FieldErrorCode;
  readonly path: string;
}

/**
 * Internal helper: the validation semantics live in this body, not in an
 * exported declaration. Changing it must be drift (X-31).
 */
function parseRefVersion(value: unknown): 2 | undefined {
  if (value === undefined) return undefined;
  if (value !== 2) {
    throw new Error("rpc-v2/unsupported-ref-version");
  }
  return 2;
}

export function validateFeatureTreeEntryV2Fields(
  value: unknown,
): RpcV2FieldDiagnostic | undefined {
  try {
    parseRefVersion(value);
    return undefined;
  } catch {
    return { code: "rpc-v2/unsupported-ref-version", path: "refVersion" };
  }
}
`;

function manifestTemplate() {
  return {
    schemaVersion: 1,
    description: 'Synthetic RPC validator freeze fixture.',
    hashAlgorithm: 'sha256',
    hashNormalization: 'typescript-module-token-stream/v1',
    modules: [
      {
        id: MODULE_ID,
        package: '@luban-cad/shared',
        source: SOURCE_REL,
        sourceHash: `sha256:${'0'.repeat(64)}`,
        note: 'fixture',
      },
    ],
  };
}

function writeFixture(t) {
  const dir = tempDir(t);
  mkdirSync(join(dir, 'rpc'), { recursive: true });
  writeFileSync(join(dir, SOURCE_REL), SOURCE, 'utf8');
  const manifestPath = join(dir, 'rpc-validator-freeze.json');
  writeFileSync(
    manifestPath,
    `${JSON.stringify(manifestTemplate(), null, 2)}\n`,
    'utf8',
  );
  return { dir, manifestPath };
}

function readManifest(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

test('--update computes the real hash and the gate then passes', (t) => {
  const { dir, manifestPath } = writeFixture(t);

  const update = run([
    '--update',
    '--root',
    dir,
    '--manifest',
    manifestPath,
  ]);
  assert.equal(update.status, 0, update.stderr);
  assert.match(update.stdout, /rpc validator freeze updated/);

  const manifest = readManifest(manifestPath);
  assert.match(manifest.modules[0].sourceHash, /^sha256:[0-9a-f]{64}$/);
  assert.notEqual(manifest.modules[0].sourceHash, `sha256:${'0'.repeat(64)}`);

  const check = run(['--root', dir, '--manifest', manifestPath]);
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /rpc validator freeze OK/);
  assert.match(check.stdout, /src\/rpc\/v2-fields/);
});

test('CRLF checkout hashes the same as the repository LF source', (t) => {
  const { dir, manifestPath } = writeFixture(t);
  assert.equal(
    run(['--update', '--root', dir, '--manifest', manifestPath]).status,
    0,
  );

  // Simulate a Windows autocrlf checkout of the same repository source.
  writeFileSync(
    join(dir, SOURCE_REL),
    SOURCE.replace(/\n/g, '\r\n'),
    'utf8',
  );

  const check = run(['--root', dir, '--manifest', manifestPath]);
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /rpc validator freeze OK/);
});

test('comment and formatting-only edits are not drift', (t) => {
  const { dir, manifestPath } = writeFixture(t);
  assert.equal(
    run(['--update', '--root', dir, '--manifest', manifestPath]).status,
    0,
  );

  const reformatted = `/**
 * Synthetic fixture for the RPC v2-field validator freeze gate.
 * This JSDoc and the inline comments below must not affect the hash.
 */
export type RpcV2FieldErrorCode
  = | "rpc-v2/invalid-envelope"
    | "rpc-v2/unsupported-ref-version";
export interface RpcV2FieldDiagnostic
{
    /* field comment */
    readonly code: RpcV2FieldErrorCode;
    readonly path: string;
}
function parseRefVersion(value: unknown): 2 | undefined
{
  // body comment
  if (value === undefined) return undefined;
  if (value !== 2)
  {
    throw new Error("rpc-v2/unsupported-ref-version");
  }
  return 2;
}
export function validateFeatureTreeEntryV2Fields(
  value: unknown,
): RpcV2FieldDiagnostic | undefined
{
  try
  {
    parseRefVersion(value);
    return undefined;
  }
  catch
  {
    return { code: "rpc-v2/unsupported-ref-version", path: "refVersion" };
  }
}
`;
  writeFileSync(join(dir, SOURCE_REL), reformatted, 'utf8');

  const check = run(['--root', dir, '--manifest', manifestPath]);
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /rpc validator freeze OK/);
});

test('internal function-body semantics change is drift even when exports are untouched', (t) => {
  const { dir, manifestPath } = writeFixture(t);
  assert.equal(
    run(['--update', '--root', dir, '--manifest', manifestPath]).status,
    0,
  );

  // Same exported declarations, different accepted refVersion. This is the
  // X-31 blind spot: the RPC exported-surface freeze would not see it.
  writeFileSync(
    join(dir, SOURCE_REL),
    SOURCE.replace('if (value !== 2)', 'if (value !== 3)'),
    'utf8',
  );

  const check = run(['--root', dir, '--manifest', manifestPath]);
  assert.equal(check.status, 1);
  assert.match(check.stderr, /sourceHash/);
  assert.match(check.stderr, /--update/);
});

test('exported declaration change is drift', (t) => {
  const { dir, manifestPath } = writeFixture(t);
  assert.equal(
    run(['--update', '--root', dir, '--manifest', manifestPath]).status,
    0,
  );

  writeFileSync(
    join(dir, SOURCE_REL),
    SOURCE.replace(
      '  readonly path: string;',
      '  readonly path: string;\n  readonly message?: string;',
    ),
    'utf8',
  );

  const check = run(['--root', dir, '--manifest', manifestPath]);
  assert.equal(check.status, 1);
  assert.match(check.stderr, /sourceHash/);
});

test('manifest hash tampering fails closed', (t) => {
  const { dir, manifestPath } = writeFixture(t);
  assert.equal(
    run(['--update', '--root', dir, '--manifest', manifestPath]).status,
    0,
  );

  const manifest = readManifest(manifestPath);
  manifest.modules[0].sourceHash = `sha256:${'0'.repeat(64)}`;
  writeJson(manifestPath, manifest);

  const check = run(['--root', dir, '--manifest', manifestPath]);
  assert.equal(check.status, 1);
  assert.match(check.stderr, /sourceHash/);
  assert.match(check.stderr, /manifest sha256:0{64}/);
});

test('missing source and manifest are configuration failures (exit 2)', (t) => {
  const { dir, manifestPath } = writeFixture(t);
  assert.equal(
    run(['--update', '--root', dir, '--manifest', manifestPath]).status,
    0,
  );

  unlinkSync(join(dir, SOURCE_REL));
  const missingSource = run(['--root', dir, '--manifest', manifestPath]);
  assert.equal(missingSource.status, 2);
  assert.match(missingSource.stderr, /cannot read validator module/);

  const missingManifest = run([
    '--root',
    dir,
    '--manifest',
    join(dir, 'nope.json'),
  ]);
  assert.equal(missingManifest.status, 2);
  assert.match(
    missingManifest.stderr,
    /cannot read validator freeze manifest/,
  );
});

test('invalid manifests fail closed with actionable diagnostics', (t) => {
  const { dir, manifestPath } = writeFixture(t);

  writeFileSync(manifestPath, '{"schemaVersion": 1,', 'utf8');
  const badJson = run(['--root', dir, '--manifest', manifestPath]);
  assert.equal(badJson.status, 2);
  assert.match(badJson.stderr, /not valid JSON/);

  const noValidator = manifestTemplate();
  noValidator.modules[0].id = '@luban-cad/shared:src/rpc/something-else';
  writeJson(manifestPath, noValidator);
  const missingValidator = run(['--root', dir, '--manifest', manifestPath]);
  assert.equal(missingValidator.status, 2);
  assert.match(
    missingValidator.stderr,
    /must include @luban-cad\/shared:src\/rpc\/v2-fields/,
  );

  const escaping = manifestTemplate();
  escaping.modules[0].source = '../outside.ts';
  writeJson(manifestPath, escaping);
  const escape = run(['--root', dir, '--manifest', manifestPath]);
  assert.equal(escape.status, 2);
  assert.match(escape.stderr, /repository-relative POSIX path/);

  const redirected = manifestTemplate();
  redirected.modules[0].source = 'rpc/other-validator.ts';
  writeJson(manifestPath, redirected);
  const redirect = run(['--root', dir, '--manifest', manifestPath]);
  assert.equal(redirect.status, 2);
  assert.match(redirect.stderr, /must point at \.\.\.\/rpc\/v2-fields\.ts/);

  const unknownField = manifestTemplate();
  unknownField.modules[0].interfaceVersion = '1.0.0';
  writeJson(manifestPath, unknownField);
  const unknown = run(['--root', dir, '--manifest', manifestPath]);
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /unknown field/);
});

test('real repository validator matches the committed freeze manifest', () => {
  const check = run([]);
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /rpc validator freeze OK/);
  assert.match(check.stdout, /@luban-cad\/shared:src\/rpc\/v2-fields/);
});
