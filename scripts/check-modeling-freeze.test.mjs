/**
 * Tests for scripts/check-modeling-freeze.mjs (B-09a).
 *
 * Dependency-free: run with `node --test scripts/check-modeling-freeze.test.mjs`.
 * Synthetic TypeScript fixtures prove the modeling freeze is stable across
 * comment/format-only edits, drifts on exported-shape or re-export-graph
 * changes, and fails closed on missing/duplicate/invalid manifest
 * configuration. No network access. The real-repository case uses the
 * workspace TypeScript install and the committed
 * docs/architecture/modeling-contract-freeze.json.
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
const SCRIPT = join(REPO_ROOT, 'scripts', 'check-modeling-freeze.mjs');
const ENTRY_REL = 'src/modeling/index.ts';
const ALPHA_REL = 'src/modeling/alpha.ts';
const BETA_REL = 'src/modeling/beta.ts';
const GAMMA_REL = 'src/modeling/gamma.ts';

const INDEX = `// Synthetic modeling index fixture.
export type { Alpha } from "./alpha.js";

export * from "./beta.js";
`;

const ALPHA = `export interface Alpha {
  id: string;
  count: number;
}

export const ALPHA_LIMIT = 3;
`;

const BETA = `export type BetaMode = "a" | "b";

export function parseBeta(value: string): BetaMode {
  return value === "b" ? "b" : "a";
}
`;

const GAMMA = `export const GAMMA_LIMIT = 7;
`;

function run(args, options = {}) {
  return spawnSync(process.execPath, [SCRIPT, ...args], {
    cwd: options.cwd ?? REPO_ROOT,
    encoding: 'utf8',
  });
}

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'modeling-freeze-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function manifestTemplate() {
  return {
    schemaVersion: 1,
    contractVersion: 'modeling-contract/1',
    description: 'Synthetic modeling freeze fixture.',
    hashAlgorithm: 'sha256',
    hashNormalization: 'typescript-modeling-module-export-token-stream/v1',
    package: '@luban-cad/shared',
    entry: ENTRY_REL,
    modules: [ALPHA_REL, BETA_REL],
    sourceHash: `sha256:${'0'.repeat(64)}`,
    additive: true,
    scope: 'shared-only',
    authorizes: { rpc: false, backend: false, release: false },
    note: 'Synthetic fixture note.',
  };
}

function writeFixture(t) {
  const dir = tempDir(t);
  mkdirSync(join(dir, 'src', 'modeling'), { recursive: true });
  writeFileSync(join(dir, ENTRY_REL), INDEX, 'utf8');
  writeFileSync(join(dir, ALPHA_REL), ALPHA, 'utf8');
  writeFileSync(join(dir, BETA_REL), BETA, 'utf8');
  const manifestPath = join(dir, 'modeling-contract-freeze.json');
  writeJson(manifestPath, manifestTemplate());
  return { dir, manifestPath };
}

function readManifest(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function update(dir, manifestPath) {
  return run(['--update', '--root', dir, '--manifest', manifestPath]);
}

function check(dir, manifestPath) {
  return run(['--root', dir, '--manifest', manifestPath]);
}

test('--update computes the real hash/module list and the gate then passes', (t) => {
  const { dir, manifestPath } = writeFixture(t);

  const updated = update(dir, manifestPath);
  assert.equal(updated.status, 0, updated.stderr);
  assert.match(updated.stdout, /modeling freeze updated/);

  const manifest = readManifest(manifestPath);
  assert.equal(manifest.schemaVersion, 1);
  assert.equal(manifest.contractVersion, 'modeling-contract/1');
  assert.equal(
    manifest.hashNormalization,
    'typescript-modeling-module-export-token-stream/v1',
  );
  assert.deepEqual(manifest.modules, [ALPHA_REL, BETA_REL]);
  assert.match(manifest.sourceHash, /^sha256:[0-9a-f]{64}$/);
  assert.notEqual(manifest.sourceHash, `sha256:${'0'.repeat(64)}`);
  assert.equal(manifest.description, 'Synthetic modeling freeze fixture.');
  assert.equal(manifest.note, 'Synthetic fixture note.');
  assert.equal(manifest.entry, ENTRY_REL);
  assert.equal(manifest.additive, true);
  assert.equal(manifest.scope, 'shared-only');
  assert.deepEqual(manifest.authorizes, {
    rpc: false,
    backend: false,
    release: false,
  });

  const passing = check(dir, manifestPath);
  assert.equal(passing.status, 0, passing.stderr);
  assert.match(passing.stdout, /modeling freeze OK/);
  assert.match(passing.stdout, /modeling-contract\/1/);
  assert.match(passing.stdout, /index\.ts \+ 2 module\(s\)/);
});

test('comment and formatting-only edits are not drift', (t) => {
  const { dir, manifestPath } = writeFixture(t);
  assert.equal(update(dir, manifestPath).status, 0);

  // Same tokens, different comments/whitespace/line breaks.
  writeFileSync(
    join(dir, ENTRY_REL),
    `/**
 * This JSDoc and the inline comments must not affect the hash.
 */
export type { Alpha } from "./alpha.js";

/* wildcard re-export below */
export   *   from   "./beta.js";
`,
    'utf8',
  );
  writeFileSync(
    join(dir, ALPHA_REL),
    `// Alpha contract, reformatted.
export interface Alpha
{
    id: string; // identity
    count: number;
}

/* exported constant */
export const ALPHA_LIMIT = 3;
`,
    'utf8',
  );
  writeFileSync(
    join(dir, BETA_REL),
    `export type BetaMode =
  "a" | "b";

export function parseBeta(value: string): BetaMode
{
  // Same body, different formatting.
  return value === "b" ? "b" : "a";
}
`,
    'utf8',
  );

  const passing = check(dir, manifestPath);
  assert.equal(passing.status, 0, passing.stderr);
  assert.match(passing.stdout, /modeling freeze OK/);
});

test('exported shape change fails closed without a manifest update', (t) => {
  const { dir, manifestPath } = writeFixture(t);
  assert.equal(update(dir, manifestPath).status, 0);

  writeFileSync(
    join(dir, ALPHA_REL),
    ALPHA.replace('  count: number;', '  count: number;\n  extra?: string;'),
    'utf8',
  );

  const drifting = check(dir, manifestPath);
  assert.equal(drifting.status, 1);
  assert.match(drifting.stderr, /modeling freeze FAILED/);
  assert.match(drifting.stderr, /sourceHash/);
  assert.match(drifting.stderr, /--update/);
  assert.doesNotMatch(drifting.stderr, /contractVersion/);
});

test('added re-exported module is drift until --update records it', (t) => {
  const { dir, manifestPath } = writeFixture(t);
  assert.equal(update(dir, manifestPath).status, 0);

  writeFileSync(join(dir, GAMMA_REL), GAMMA, 'utf8');
  writeFileSync(
    join(dir, ENTRY_REL),
    `${INDEX}\nexport * from "./gamma.js";\n`,
    'utf8',
  );

  const drifting = check(dir, manifestPath);
  assert.equal(drifting.status, 1);
  assert.match(drifting.stderr, /modules: manifest has 2, source graph has 3/);
  assert.match(
    drifting.stderr,
    /modules: source graph adds src\/modeling\/gamma\.ts/,
  );
  assert.match(drifting.stderr, /sourceHash/);

  assert.equal(update(dir, manifestPath).status, 0);
  assert.deepEqual(readManifest(manifestPath).modules, [
    ALPHA_REL,
    BETA_REL,
    GAMMA_REL,
  ]);
  assert.equal(check(dir, manifestPath).status, 0);
});

test('missing sources and duplicate module config are configuration failures (exit 2)', (t) => {
  const { dir, manifestPath } = writeFixture(t);
  assert.equal(update(dir, manifestPath).status, 0);

  unlinkSync(join(dir, ALPHA_REL));
  const missingModule = check(dir, manifestPath);
  assert.equal(missingModule.status, 2);
  assert.match(
    missingModule.stderr,
    /cannot read modeling module source: src\/modeling\/alpha\.ts/,
  );
  writeFileSync(join(dir, ALPHA_REL), ALPHA, 'utf8');

  const duplicate = manifestTemplate();
  duplicate.modules = [ALPHA_REL, ALPHA_REL, BETA_REL];
  writeJson(manifestPath, duplicate);
  const duplicateModules = check(dir, manifestPath);
  assert.equal(duplicateModules.status, 2);
  assert.match(
    duplicateModules.stderr,
    /modules\[1\]: duplicate module path: src\/modeling\/alpha\.ts/,
  );

  const entryAgain = manifestTemplate();
  entryAgain.modules = [ENTRY_REL, ALPHA_REL, BETA_REL];
  writeJson(manifestPath, entryAgain);
  const entryListed = check(dir, manifestPath);
  assert.equal(entryListed.status, 2);
  assert.match(entryListed.stderr, /must not list the entry source/);

  const outsideModeling = manifestTemplate();
  outsideModeling.modules = ['src/outside.ts', ALPHA_REL, BETA_REL];
  writeJson(manifestPath, outsideModeling);
  const outside = check(dir, manifestPath);
  assert.equal(outside.status, 2);
  assert.match(outside.stderr, /must be under the entry directory/);

  writeJson(manifestPath, manifestTemplate());
  unlinkSync(join(dir, ENTRY_REL));
  const missingEntry = check(dir, manifestPath);
  assert.equal(missingEntry.status, 2);
  assert.match(
    missingEntry.stderr,
    /cannot read modeling entry source: src\/modeling\/index\.ts/,
  );
});

test('manifest hash tampering fails closed', (t) => {
  const { dir, manifestPath } = writeFixture(t);
  assert.equal(update(dir, manifestPath).status, 0);

  const manifest = readManifest(manifestPath);
  manifest.sourceHash = `sha256:${'0'.repeat(64)}`;
  writeJson(manifestPath, manifest);

  const drifting = check(dir, manifestPath);
  assert.equal(drifting.status, 1);
  assert.match(drifting.stderr, /sourceHash/);
  assert.match(drifting.stderr, /manifest sha256:0{64}/);
});

test('invalid contract configuration fails closed with exit 2', (t) => {
  const { dir, manifestPath } = writeFixture(t);

  const wrongContract = manifestTemplate();
  wrongContract.contractVersion = 'modeling-contract/2';
  writeJson(manifestPath, wrongContract);
  const contract = check(dir, manifestPath);
  assert.equal(contract.status, 2);
  assert.match(
    contract.stderr,
    /contractVersion: must be "modeling-contract\/1"/,
  );

  const notAdditive = manifestTemplate();
  notAdditive.additive = false;
  writeJson(manifestPath, notAdditive);
  const additive = check(dir, manifestPath);
  assert.equal(additive.status, 2);
  assert.match(additive.stderr, /additive: must be true/);

  const wrongScope = manifestTemplate();
  wrongScope.scope = 'global';
  writeJson(manifestPath, wrongScope);
  const scope = check(dir, manifestPath);
  assert.equal(scope.status, 2);
  assert.match(scope.stderr, /scope: must be "shared-only"/);

  const authorizing = manifestTemplate();
  authorizing.authorizes.rpc = true;
  writeJson(manifestPath, authorizing);
  const authorizes = check(dir, manifestPath);
  assert.equal(authorizes.status, 2);
  assert.match(authorizes.stderr, /authorizes\.rpc: must be false/);
});

test('real repository modeling surface matches the committed manifest', () => {
  const seen = run([]);
  assert.equal(seen.status, 0, seen.stderr);
  assert.match(seen.stdout, /modeling freeze OK/);
  assert.match(seen.stdout, /modeling-contract\/1/);
  assert.match(
    seen.stdout,
    /luban-cad\/packages\/shared\/src\/modeling\/index\.ts/,
  );
});
