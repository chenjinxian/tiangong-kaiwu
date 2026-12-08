#!/usr/bin/env node
/**
 * Validate the public contract bundle against repository sources (T1-A).
 *
 * Recomputes every recorded fact from source (shared package semver, Feature
 * and legacy RPC interfaceVersion/source hashes, IPC version/channel, modeling
 * freeze hash, freeze/capability/schema manifest hashes) and fails when the
 * committed bundle drifted.
 *
 * Fail-closed rules:
 *   - unknown higher bundle schemaVersion / bundleVersion / modeling
 *     contractVersion => exit 2 (the checker refuses to guess);
 *   - missing/invalid fields, unreadable sources, invalid artifact provenance
 *     => exit 2;
 *   - version/hash/manifest mismatch => exit 1;
 *   - `--mode release` additionally requires a clean source and a source
 *     commit that is an ancestor of HEAD.
 *
 * Usage:
 *   node scripts/check-contract-bundle.mjs [--root <dir>] [--bundle <file>]
 *       [--mode ci|release|dev] [--artifact <provenance.json>]...
 *
 * Defaults: --root is this checkout, --bundle
 * <root>/docs/contracts/contract-bundle.json, --mode ci.
 *
 * --artifact compares an artifact provenance file's `rpc.interface` /
 * `rpc.version` with the source contract (used to detect a stale local
 * modeling-server or published backend artifact). Repeat the flag to check
 * several artifacts. No network access.
 *
 * Exit codes:
 *   0 = bundle matches source (warnings are non-fatal in ci/dev mode)
 *   1 = drift (version/hash/manifest/artifact mismatch, or dirty release
 *       source)
 *   2 = configuration error / unsupported version (fail-closed)
 */

import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  ConfigError,
  DEFAULT_BUNDLE_PATH,
  collectContractFacts,
  compareArtifact,
  compareContractBundle,
  detectSource,
  isAncestorOfHead,
  validateContractBundle,
} from './contract-bundle-core.mjs';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MODES = ['ci', 'release', 'dev'];

function readBundle(path) {
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    throw new ConfigError(`cannot read contract bundle: ${path}`);
  }
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    throw new ConfigError(`contract bundle is not valid JSON: ${path}`);
  }
  return value;
}

function reportDrift(errors) {
  console.error(`contract bundle FAILED (${errors.length} drift item(s)):`);
  for (const error of errors) console.error(`  - ${error}`);
  console.error(
    'If the contract change is intentional: review it, update the matching ' +
      'freeze manifest through its normal checker flow, then run ' +
      '`node scripts/generate-contract-bundle.mjs` and ship the bundle in the ' +
      'same PR. Never use --update to mask an unpaired change.',
  );
}

function run(values) {
  const root = values.root === undefined ? REPO_ROOT : resolve(values.root);
  const bundlePath =
    values.bundle === undefined
      ? resolve(root, DEFAULT_BUNDLE_PATH)
      : resolve(values.bundle);
  const mode = values.mode ?? 'ci';
  if (!MODES.includes(mode)) {
    throw new ConfigError(
      `--mode must be one of: ${MODES.join(', ')}`,
    );
  }

  const bundle = readBundle(bundlePath);
  const structureErrors = validateContractBundle(bundle);
  if (structureErrors.length > 0) {
    throw new ConfigError(
      `contract bundle is invalid (${structureErrors.length} error(s)):\n` +
        structureErrors.map((error) => `  - ${error}`).join('\n'),
    );
  }

  const facts = collectContractFacts(root);
  const errors = compareContractBundle(bundle, facts);

  const artifacts = values.artifact ?? [];
  for (const artifactPath of artifacts) {
    errors.push(...compareArtifact(resolve(artifactPath), facts));
  }

  if (bundle.source.dirty) {
    if (mode === 'release') {
      errors.push(
        'source.dirty: bundle was generated from a dirty tree; release mode ' +
          'requires a clean source (commit the contract changes, regenerate ' +
          'the bundle, then rerun)',
      );
    } else {
      console.error(
        'contract-bundle: WARN source.dirty=true — the bundle was generated ' +
          'from a dirty tree; release mode will reject it. Regenerate from a ' +
          'clean commit before release.',
      );
    }
  }

  if (mode === 'release') {
    const detected = detectSource(root);
    if (detected === null) {
      console.error(
        'contract-bundle: WARN cannot inspect git provenance; source commit ' +
          'ancestry was not verified (release should run in a git checkout)',
      );
    } else if (detected.isShallow) {
      console.error(
        'contract-bundle: WARN shallow checkout; source commit ancestry was ' +
          'not verified',
      );
    } else {
      const ancestor = isAncestorOfHead(root, bundle.source.commit);
      if (ancestor === false) {
        errors.push(
          `source.commit: ${bundle.source.commit} is not an ancestor of HEAD ` +
            '(regenerate the bundle from this checkout)',
        );
      } else if (ancestor === null) {
        console.error(
          'contract-bundle: WARN git ancestry check could not run; source ' +
            'commit was not verified',
        );
      }
    }
  }

  if (errors.length > 0) {
    reportDrift(errors);
    return 1;
  }

  console.log(
    `contract bundle OK: ${bundle.rpc.interface} ${bundle.rpc.version}, ` +
      `${bundle.rpc.legacy.interface} ${bundle.rpc.legacy.version}, ` +
      `IPC ${bundle.ipc.version}, ` +
      `${bundle.modeling.contractVersion} (${bundle.modeling.sourceHash.slice(0, 19)}...)`,
  );
  console.log(
    `  source ${bundle.source.commit}` +
      `${bundle.source.dirty ? ' (dirty)' : ' (clean)'}` +
      `; shared package ${bundle.shared.version}`,
  );
  if (bundle.shared.version !== bundle.rpc.version) {
    console.log(
      `  note: shared package semver ${bundle.shared.version} differs from ` +
        `Feature RPC interfaceVersion ${bundle.rpc.version}; the version-train ` +
        'policy (package semver vs interfaceVersion) is an Owner decision and ' +
        'is recorded, not enforced.',
    );
  }
  return 0;
}

function printHelp() {
  console.log(`Usage:
  node scripts/check-contract-bundle.mjs [--root <dir>] [--bundle <file>]
      [--mode ci|release|dev] [--artifact <provenance.json>]...

Recomputes the public contract bundle facts from source and fails closed on
drift. --artifact compares an artifact's rpc.interface/rpc.version with source
(repeatable). release mode also rejects a dirty source and requires the
recorded source commit to be an ancestor of HEAD.

Exit codes: 0 = OK, 1 = drift, 2 = configuration/unsupported version.`);
}

const OPTIONS = {
  help: { type: 'boolean', short: 'h' },
  root: { type: 'string' },
  bundle: { type: 'string' },
  mode: { type: 'string' },
  artifact: { type: 'string', multiple: true },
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
    console.error(`check-contract-bundle: invalid arguments${code}`);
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
      console.error(`contract-bundle: ${error.message}`);
      return 2;
    }
    console.error(
      `contract-bundle: unexpected error (${error?.name ?? 'Error'})`,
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
