/**
 * Tests for the public contract bundle generator/checker (T1-A Phase 0).
 *
 * Dependency-free: run with `node --test scripts/check-contract-bundle.test.mjs`.
 * Synthetic fixtures prove that:
 *   - generation is deterministic for identical inputs;
 *   - missing fields and unknown high bundle versions fail closed (exit 2);
 *   - version/hash/manifest drift fails (exit 1);
 *   - a stale freeze manifest stops generation instead of being masked with
 *     `--update`;
 *   - an artifact whose RPC version differs from source is reported as drift.
 * No network access. The real-repository case uses the committed
 * docs/contracts/contract-bundle.json.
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
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('..', import.meta.url));
const GENERATOR = join(REPO_ROOT, 'scripts', 'generate-contract-bundle.mjs');
const CHECKER = join(REPO_ROOT, 'scripts', 'check-contract-bundle.mjs');
const CONTRACT_FREEZE = join(REPO_ROOT, 'scripts', 'check-contract-freeze.mjs');
const MODELING_FREEZE = join(
  REPO_ROOT,
  'scripts',
  'check-modeling-freeze.mjs',
);

const FEATURE_RPC_REL =
  'luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts';
const LEGACY_RPC_REL =
  'luban-cad/packages/shared/src/rpc/LubanRpcInterface.ts';
const IPC_REL = 'luban-cad/packages/shared/src/LubanIpcInterface.ts';
const MODELING_ENTRY_REL =
  'luban-cad/packages/shared/src/modeling/index.ts';
const MODELING_ALPHA_REL =
  'luban-cad/packages/shared/src/modeling/alpha.ts';
const SHARED_PACKAGE_REL = 'luban-cad/packages/shared/package.json';
const CONTRACT_FREEZE_REL = 'docs/architecture/contract-freeze.json';
const MODELING_FREEZE_REL =
  'docs/architecture/modeling-contract-freeze.json';
const CAPABILITY_LEDGER_REL = 'docs/parity/capability-ledger.json';
const REGISTRY_SCHEMA_REL =
  'docs/parity/part-studio-interface-registry.schema.json';
const BUNDLE_REL = 'docs/contracts/contract-bundle.json';

const COMMIT = '0123456789abcdef0123456789abcdef01234567';
const COMMIT_TIME = '2026-12-06T00:00:00+00:00';
const GENERATED_AT = '2026-12-06T01:02:03.000Z';

const FEATURE_RPC = `// Synthetic Feature RPC fixture.
export type FeatureMode = "add" | "remove";

export interface FeatureInput {
  kind: FeatureMode;
  value: number;
}

export abstract class LubanFeatureRpcInterface {
  public static interfaceName = "LubanFeatureRpcInterface";
  public static interfaceVersion = "1.87.0";

  public async applyFeatureOp(_input: FeatureInput): Promise<void> {
    return this.forward(arguments);
  }
}

export const FEATURE_LIMIT = 10;
`;

const LEGACY_RPC = `// Synthetic legacy RPC fixture.
export abstract class LubanRpcInterface {
  public static interfaceName = "LubanRpcInterface";
  public static interfaceVersion = "1.1.0";

  public async ping(): Promise<void> {
    return this.forward(arguments);
  }
}
`;

const IPC = `// Synthetic IPC fixture.
export const LUBAN_IPC_INTERFACE_VERSION = "1.1.0";
export const lubanIpcChannel = "luban-ipc";
`;

const MODELING_INDEX = `// Synthetic modeling index fixture.
export type { Alpha } from "./alpha.js";
export const MODELING_ENTRY = "fixture";
`;

const MODELING_ALPHA = `export interface Alpha {
  id: string;
  count: number;
}

export const ALPHA_LIMIT = 3;
`;

function runScript(script, args, options = {}) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd: options.cwd ?? REPO_ROOT,
    encoding: 'utf8',
  });
}

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'contract-bundle-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function readJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

const ZERO_HASH = `sha256:${'0'.repeat(64)}`;

function seedFreezeManifests(dir) {
  writeJson(join(dir, CONTRACT_FREEZE_REL), {
    schemaVersion: 1,
    description: 'Synthetic contract freeze fixture.',
    hashAlgorithm: 'sha256',
    hashNormalization: 'typescript-exported-declarations-token-stream/v1',
    contracts: [
      {
        id: '@luban-cad/shared:LubanFeatureRpcInterface',
        package: '@luban-cad/shared',
        interfaceName: 'LubanFeatureRpcInterface',
        source: FEATURE_RPC_REL,
        interfaceVersion: '1.87.0',
        sourceHash: ZERO_HASH,
        note: 'fixture',
      },
      {
        id: '@luban-cad/shared:LubanRpcInterface',
        package: '@luban-cad/shared',
        interfaceName: 'LubanRpcInterface',
        source: LEGACY_RPC_REL,
        interfaceVersion: '1.1.0',
        sourceHash: ZERO_HASH,
        note: 'fixture',
      },
    ],
  });
  writeJson(join(dir, MODELING_FREEZE_REL), {
    schemaVersion: 1,
    contractVersion: 'modeling-contract/1',
    description: 'Synthetic modeling freeze fixture.',
    hashAlgorithm: 'sha256',
    hashNormalization: 'typescript-modeling-module-export-token-stream/v1',
    package: '@luban-cad/shared',
    entry: MODELING_ENTRY_REL,
    modules: [MODELING_ALPHA_REL],
    sourceHash: ZERO_HASH,
    additive: true,
    scope: 'shared-only',
    authorizes: { rpc: false, backend: false, release: false },
    note: 'Synthetic fixture note.',
  });

  const contract = runScript(CONTRACT_FREEZE, [
    '--update',
    '--root',
    dir,
    '--manifest',
    join(dir, CONTRACT_FREEZE_REL),
  ]);
  assert.equal(contract.status, 0, contract.stderr);

  const modeling = runScript(MODELING_FREEZE, [
    '--update',
    '--root',
    dir,
    '--manifest',
    join(dir, MODELING_FREEZE_REL),
  ]);
  assert.equal(modeling.status, 0, modeling.stderr);
}

function writeFixture(t) {
  const dir = tempDir(t);
  for (const [rel, text] of [
    [FEATURE_RPC_REL, FEATURE_RPC],
    [LEGACY_RPC_REL, LEGACY_RPC],
    [IPC_REL, IPC],
    [MODELING_ENTRY_REL, MODELING_INDEX],
    [MODELING_ALPHA_REL, MODELING_ALPHA],
  ]) {
    const absolute = join(dir, rel);
    mkdirSync(join(absolute, '..'), { recursive: true });
    writeFileSync(absolute, text, 'utf8');
  }

  writeJson(join(dir, SHARED_PACKAGE_REL), {
    name: '@luban-cad/shared',
    version: '1.0.0',
  });
  mkdirSync(join(dir, 'docs', 'architecture'), { recursive: true });
  mkdirSync(join(dir, 'docs', 'parity'), { recursive: true });
  mkdirSync(join(dir, 'docs', 'contracts'), { recursive: true });
  writeJson(join(dir, CAPABILITY_LEDGER_REL), {
    schemaVersion: 1,
    generatedAt: '2026-12-06',
    sources: {
      sharedInterfaceVersion: '1.87.0',
      sharedFile: FEATURE_RPC_REL,
    },
    counts: { total: 2, byStatus: { gated: 2 } },
    sourceHash: 'a'.repeat(64),
  });
  writeJson(join(dir, REGISTRY_SCHEMA_REL), {
    $id: 'https://example.invalid/fixture.schema.json',
    title: 'FixtureRegistry',
    schemaVersion: 1,
  });

  seedFreezeManifests(dir);
  return dir;
}

function generate(dir, bundlePath = join(dir, BUNDLE_REL), extra = []) {
  return runScript(GENERATOR, [
    '--root',
    dir,
    '--out',
    bundlePath,
    '--generated-at',
    GENERATED_AT,
    '--source-commit',
    COMMIT,
    '--source-commit-time',
    COMMIT_TIME,
    ...extra,
  ]);
}

function check(dir, bundlePath = join(dir, BUNDLE_REL), extra = []) {
  return runScript(CHECKER, [
    '--root',
    dir,
    '--bundle',
    bundlePath,
    '--mode',
    'ci',
    ...extra,
  ]);
}

function mutateBundle(dir, mutate, bundlePath = join(dir, BUNDLE_REL)) {
  const bundle = readJson(bundlePath);
  mutate(bundle);
  writeJson(bundlePath, bundle);
}

test('generation is deterministic and the checker accepts the bundle', (t) => {
  const dir = writeFixture(t);
  const first = join(dir, 'bundle-a.json');
  const second = join(dir, 'bundle-b.json');

  const generated = generate(dir, first);
  assert.equal(generated.status, 0, generated.stderr);
  assert.match(generated.stdout, /contract bundle written/);

  const regenerated = generate(dir, second);
  assert.equal(regenerated.status, 0, regenerated.stderr);
  assert.equal(
    readFileSync(first, 'utf8'),
    readFileSync(second, 'utf8'),
    'identical inputs must produce byte-identical bundles',
  );

  const bundle = readJson(first);
  assert.equal(bundle.schemaVersion, 1);
  assert.equal(bundle.bundleVersion, 'contract-bundle/1');
  assert.equal(bundle.shared.version, '1.0.0');
  assert.equal(bundle.rpc.version, '1.87.0');
  assert.equal(bundle.rpc.legacy.version, '1.1.0');
  assert.equal(bundle.ipc.version, '1.1.0');
  assert.equal(bundle.ipc.channel, 'luban-ipc');
  assert.equal(bundle.modeling.contractVersion, 'modeling-contract/1');
  assert.equal(bundle.modeling.moduleCount, 1);
  assert.match(bundle.modeling.sourceHash, /^sha256:[0-9a-f]{64}$/);
  assert.match(bundle.rpc.sourceHash, /^sha256:[0-9a-f]{64}$/);
  assert.match(bundle.shared && bundle.source.commit, /^[0-9a-f]{40}$/);

  const accepted = check(dir, first);
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.match(accepted.stdout, /contract bundle OK/);
});

test('a missing required field fails closed as configuration error', (t) => {
  const dir = writeFixture(t);
  const bundlePath = join(dir, BUNDLE_REL);
  assert.equal(generate(dir, bundlePath).status, 0);

  mutateBundle(dir, (bundle) => {
    delete bundle.shared.version;
  });

  const checked = check(dir, bundlePath);
  assert.equal(checked.status, 2);
  assert.match(checked.stderr, /shared\.version: required/);
});

test('bundle/source version mismatch fails as drift', (t) => {
  const dir = writeFixture(t);
  const bundlePath = join(dir, BUNDLE_REL);
  assert.equal(generate(dir, bundlePath).status, 0);

  mutateBundle(dir, (bundle) => {
    bundle.rpc.version = '1.86.0';
  });

  const checked = check(dir, bundlePath);
  assert.equal(checked.status, 1);
  assert.match(checked.stderr, /rpc\.version/);
  assert.match(checked.stderr, /bundle 1\.86\.0, source 1\.87\.0/);
});

test('bundle hash mismatch fails as drift', (t) => {
  const dir = writeFixture(t);
  const bundlePath = join(dir, BUNDLE_REL);
  assert.equal(generate(dir, bundlePath).status, 0);

  mutateBundle(dir, (bundle) => {
    bundle.modeling.sourceHash = `sha256:${'0'.repeat(64)}`;
  });

  const checked = check(dir, bundlePath);
  assert.equal(checked.status, 1);
  assert.match(checked.stderr, /modeling\.sourceHash/);
});

test('capability manifest hash mismatch fails as drift', (t) => {
  const dir = writeFixture(t);
  const bundlePath = join(dir, BUNDLE_REL);
  assert.equal(generate(dir, bundlePath).status, 0);

  mutateBundle(dir, (bundle) => {
    bundle.manifests.capabilityLedger.fileSha256 = `sha256:${'0'.repeat(64)}`;
  });

  const checked = check(dir, bundlePath);
  assert.equal(checked.status, 1);
  assert.match(checked.stderr, /manifests\.capabilityLedger\.fileSha256/);
});

test('unknown high bundle schema version fails closed', (t) => {
  const dir = writeFixture(t);
  const bundlePath = join(dir, BUNDLE_REL);
  assert.equal(generate(dir, bundlePath).status, 0);

  mutateBundle(dir, (bundle) => {
    bundle.schemaVersion = 2;
  });

  const checked = check(dir, bundlePath);
  assert.equal(checked.status, 2);
  assert.match(checked.stderr, /schemaVersion 2/);
  assert.match(checked.stderr, /supports 1/);
});

test('source drift after generation is detected', (t) => {
  const dir = writeFixture(t);
  const bundlePath = join(dir, BUNDLE_REL);
  assert.equal(generate(dir, bundlePath).status, 0);

  writeFileSync(
    join(dir, FEATURE_RPC_REL),
    FEATURE_RPC.replace('"1.87.0"', '"1.88.0"'),
    'utf8',
  );

  const checked = check(dir, bundlePath);
  assert.equal(checked.status, 1);
  assert.match(checked.stderr, /rpc\.version/);
  assert.match(checked.stderr, /bundle 1\.87\.0, source 1\.88\.0/);
  assert.match(checked.stderr, /rpc\.sourceHash/);
});

test('generation refuses a stale freeze manifest instead of masking it', (t) => {
  const dir = writeFixture(t);
  writeFileSync(
    join(dir, FEATURE_RPC_REL),
    FEATURE_RPC.replace('"1.87.0"', '"1.88.0"'),
    'utf8',
  );

  const generated = generate(dir);
  assert.equal(generated.status, 2);
  assert.match(generated.stderr, /contract freeze manifest is stale/);
  assert.match(generated.stderr, /check-contract-freeze\.mjs/);
});

test('artifact provenance with a different RPC version is reported as drift', (t) => {
  const dir = writeFixture(t);
  const bundlePath = join(dir, BUNDLE_REL);
  assert.equal(generate(dir, bundlePath).status, 0);

  const artifactPath = join(dir, 'provenance.public.json');
  writeJson(artifactPath, {
    artifact: { name: 'modeling-server', tag: 'fixture' },
    rpc: { interface: 'LubanFeatureRpcInterface', version: '1.86.0' },
  });

  const checked = check(dir, bundlePath, ['--artifact', artifactPath]);
  assert.equal(checked.status, 1);
  assert.match(checked.stderr, /rpc\.version: artifact 1\.86\.0, source 1\.87\.0/);
});

test('release mode rejects a bundle generated from a dirty tree', (t) => {
  const dir = writeFixture(t);
  const bundlePath = join(dir, BUNDLE_REL);
  assert.equal(
    generate(dir, bundlePath, ['--source-dirty']).status,
    0,
  );

  const ci = check(dir, bundlePath);
  assert.equal(ci.status, 0, ci.stderr);
  assert.match(ci.stderr, /source\.dirty/);

  const release = runScript(CHECKER, [
    '--root',
    dir,
    '--bundle',
    bundlePath,
    '--mode',
    'release',
  ]);
  assert.equal(release.status, 1);
  assert.match(release.stderr, /source\.dirty/);
  assert.match(release.stderr, /release/);
});

test('real repository contract bundle matches current sources', () => {
  const checked = runScript(CHECKER, ['--mode', 'ci']);
  assert.equal(checked.status, 0, checked.stderr);
  assert.match(checked.stdout, /contract bundle OK/);
  assert.match(checked.stdout, /LubanFeatureRpcInterface 1\.89\.0/);
});
