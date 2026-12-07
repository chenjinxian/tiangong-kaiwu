#!/usr/bin/env node
/**
 * Generate the public contract bundle (T1-A Phase 0).
 *
 * Writes docs/contracts/contract-bundle.json from repository sources:
 *   - @luban-cad/shared package semver;
 *   - LubanFeatureRpcInterface / LubanRpcInterface interfaceVersion + source
 *     hash (same recipe as scripts/check-contract-freeze.mjs);
 *   - LUBAN_IPC_INTERFACE_VERSION + luban-ipc channel;
 *   - the additive modeling freeze contractVersion/hash/module list;
 *   - hashes of the contract/modeling freeze manifests, the capability ledger
 *     and the Part Studio interface registry schema;
 *   - real generation time and source commit/dirty state.
 *
 * The generator refuses to write a bundle when either freeze manifest is
 * stale against source. Never run `--update` on a freeze manifest to mask an
 * unpaired change: fix the contract change or restore the source first.
 *
 * No network, npm registry, docker, gh, or native toolchain access. `link:`
 * dependencies are read from the checkout and are never re-resolved.
 *
 * Usage:
 *   node scripts/generate-contract-bundle.mjs [options]
 *
 * Options:
 *   --root <dir>                 repository root (default: this checkout)
 *   --out <file>                 output path (default:
 *                                <root>/docs/contracts/contract-bundle.json)
 *   --generated-at <ISO>         generation time (default: now)
 *   --source-commit <sha>        source commit (default: git HEAD; required
 *                                when --root is not a git checkout)
 *   --source-commit-time <ISO>   source commit time (default: git %cI)
 *   --source-dirty               mark the source as dirty (also auto-detected
 *                                from git status)
 *
 * Exit codes:
 *   0 = bundle written
 *   2 = configuration error (missing/invalid sources, stale freeze manifest,
 *       no source commit available, TypeScript parser unavailable)
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  BUNDLE_SCHEMA_VERSION,
  BUNDLE_VERSION,
  ConfigError,
  DEFAULT_BUNDLE_PATH,
  buildContractBundle,
  collectContractFacts,
  detectSource,
  freezeDriftMessages,
  validateContractBundle,
} from './contract-bundle-core.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const COMMIT_RE = /^[0-9a-f]{40}$/;
const ISO_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

function requireIso(value, label) {
  if (!ISO_RE.test(value) || Number.isNaN(Date.parse(value))) {
    throw new ConfigError(`${label}: must be an ISO-8601 date-time`);
  }
  return value;
}

function resolveSource(root, values) {
  const detected = detectSource(root);
  const commit = values['source-commit'] ?? detected?.commit;
  if (commit === undefined) {
    throw new ConfigError(
      'source commit unavailable (not a git checkout); pass --source-commit <40-hex sha>',
    );
  }
  if (!COMMIT_RE.test(commit)) {
    throw new ConfigError('--source-commit: must be a 40-character lowercase hex sha');
  }
  const commitTime =
    values['source-commit-time'] ?? detected?.commitTime ?? undefined;
  if (commitTime !== undefined) {
    requireIso(commitTime, '--source-commit-time');
  }
  const explicitDirty = values['source-dirty'] === true;
  const dirty = explicitDirty || detected?.dirty === true;
  const dirtyEntryCount = dirty
    ? Math.max(1, detected?.dirtyEntryCount ?? 1)
    : 0;
  return {
    commit,
    ...(commitTime === undefined ? {} : { commitTime }),
    dirty,
    dirtyEntryCount,
  };
}

function reportFreezeDrift(messages) {
  const contractMessages = messages.filter(
    (message) => !message.startsWith('modeling '),
  );
  const modelingMessages = messages.filter((message) =>
    message.startsWith('modeling '),
  );

  if (contractMessages.length > 0) {
    console.error(
      `contract freeze manifest is stale against source ` +
        `(${contractMessages.length} item(s)):`,
    );
    for (const message of contractMessages) console.error(`  - ${message}`);
    console.error(
      '  Run `node scripts/check-contract-freeze.mjs` to identify the drift. ' +
        'Do not use --update to mask an unpaired change.',
    );
  }
  if (modelingMessages.length > 0) {
    console.error(
      `modeling freeze manifest is stale against source ` +
        `(${modelingMessages.length} item(s)):`,
    );
    for (const message of modelingMessages) console.error(`  - ${message}`);
    console.error(
      '  Run `node scripts/check-modeling-freeze.mjs` to identify the drift. ' +
        'Do not use --update to mask an unpaired change.',
    );
  }
}

function run(values) {
  const root = values.root === undefined ? REPO_ROOT : resolve(values.root);
  const out =
    values.out === undefined
      ? resolve(root, DEFAULT_BUNDLE_PATH)
      : resolve(values.out);
  const generatedAt = requireIso(
    values['generated-at'] ?? new Date().toISOString(),
    '--generated-at',
  );

  const facts = collectContractFacts(root);
  const freezeDrift = freezeDriftMessages(facts);
  if (freezeDrift.length > 0) {
    reportFreezeDrift(freezeDrift);
    return 2;
  }

  const source = resolveSource(root, values);
  const bundle = buildContractBundle(facts, { generatedAt, source });
  const errors = validateContractBundle(bundle);
  if (errors.length > 0) {
    throw new ConfigError(
      `generated bundle failed its own schema (${errors.length} error(s)):\n` +
        errors.map((error) => `  - ${error}`).join('\n'),
    );
  }

  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, `${JSON.stringify(bundle, null, 2)}\n`, 'utf8');

  console.log(`contract bundle written: ${out}`);
  console.log(
    `  schemaVersion ${BUNDLE_SCHEMA_VERSION} (${BUNDLE_VERSION}); ` +
      `shared ${bundle.shared.version}; ` +
      `RPC ${bundle.rpc.version}; IPC ${bundle.ipc.version}; ` +
      `modeling ${bundle.modeling.contractVersion} ` +
      `(${bundle.modeling.moduleCount} module(s))`,
  );
  console.log(
    `  source ${bundle.source.commit}` +
      `${bundle.source.dirty ? ' (dirty)' : ' (clean)'}` +
      `; generatedAt ${bundle.generatedAt}`,
  );
  return 0;
}

function printHelp() {
  console.log(`Usage:
  node scripts/generate-contract-bundle.mjs [--root <dir>] [--out <file>]
      [--generated-at <ISO>] [--source-commit <sha>]
      [--source-commit-time <ISO>] [--source-dirty]

Writes the public contract bundle (shared semver, Feature/legacy RPC versions
and hashes, IPC version/channel, modeling freeze hash, capability/schema
manifest hashes, generation time and source commit).

The command refuses to run when a freeze manifest is stale against source.
Review the change and use the matching freeze checker; never mask it with
--update.

Exit codes: 0 = written, 2 = configuration error. No network access.`);
}

const OPTIONS = {
  help: { type: 'boolean', short: 'h' },
  root: { type: 'string' },
  out: { type: 'string' },
  'generated-at': { type: 'string' },
  'source-commit': { type: 'string' },
  'source-commit-time': { type: 'string' },
  'source-dirty': { type: 'boolean' },
};

export function main(argv) {
  let parsed;
  try {
    parsed = parseArgs({
      args: argv,
      strict: true,
      allowPositionals: false,
      options: OPTIONS,
    });
  } catch (error) {
    const code = typeof error?.code === 'string' ? ` (${error.code})` : '';
    console.error(`generate-contract-bundle: invalid arguments${code}`);
    console.error('Run with --help for usage.');
    return 2;
  }

  const { values } = parsed;
  if (values.help) {
    printHelp();
    return 0;
  }

  try {
    return run(values);
  } catch (error) {
    if (error?.name === 'ConfigError') {
      console.error(`generate-contract-bundle: ${error.message}`);
      return 2;
    }
    console.error(
      `generate-contract-bundle: unexpected error ` +
        `(${error?.name ?? 'Error'})`,
    );
    return 2;
  }
}

const isMain =
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isMain) {
  process.exitCode = main(process.argv.slice(2));
}
