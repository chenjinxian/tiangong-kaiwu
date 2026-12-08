#!/usr/bin/env node
/**
 * RPC v2-field validator freeze gate (X-31).
 *
 * `docs/architecture/contract-freeze.json` freezes only the exported surface of
 * the RPC interface source files (`LubanFeatureRpcInterface.ts` /
 * `LubanRpcInterface.ts`). The shared v2-field validators live in a separate
 * module (`luban-cad/packages/shared/src/rpc/v2-fields.ts`) whose behavior is
 * implemented in function bodies. A semantic regression there (for example,
 * accepting a `paramsVersion` other than 1|2) changes validation without
 * changing the RPC exported surface hash.
 *
 * This gate freezes the FULL token stream (signatures and bodies) of the
 * validator module(s), so an implementation-only change is drift even when the
 * exported declarations are untouched.
 *
 * This manifest is deliberately independent of `contract-freeze.json`,
 * `modeling-contract-freeze.json`, and the contract bundle: it does not freeze
 * `interfaceVersion`, does not change the existing freeze/bundle recipes, and
 * does NOT authorize RPC, backend, or release changes.
 *
 * Hash input (HASH_NORMALIZATION = "typescript-module-token-stream/v1"):
 *   1. Read one repository-relative POSIX `.ts` source per manifest module and
 *      normalize CRLF to LF, so a Windows checkout hashes the same bytes as the
 *      repository (and CI) LF source.
 *   2. Tokenize the WHOLE file with the workspace TypeScript scanner
 *      (`skipTrivia = true`). Comments and whitespace are not part of the
 *      input; string/template/regular-expression token text is preserved.
 *   3. Join the tokens with U+001F and prefix the repository-relative source
 *      path plus U+001F, so substituting a different file cannot collide.
 *   4. SHA-256 the UTF-8 bytes and store "sha256:<lowercase hex>".
 *
 * Consequences: comment/JSDoc/formatting-only edits do not change the hash;
 * changes to exported names/types, internal helpers, function bodies, or the
 * file's token set do.
 *
 * Documented limits (v1):
 *   - Only the modules listed in the manifest are frozen. Delegated parsers
 *     (`identity-v2`, `params-envelope`, ...) remain covered by the modeling
 *     exported-surface freeze and by unit tests, not by their bodies.
 *   - `--update` never runs in CI. A manifest-only edit that hides an unpaired
 *     validator change is a P0-07 violation.
 *
 * Usage:
 *   node scripts/check-rpc-validator-freeze.mjs [--manifest <file>] [--root <dir>]
 *   node scripts/check-rpc-validator-freeze.mjs --update [--manifest <file>] [--root <dir>]
 *
 * Defaults: --manifest <root>/docs/architecture/rpc-validator-freeze.json,
 *           --root is the repository root containing this script.
 *
 * Exit codes:
 *   0 = frozen validator modules match the source
 *   1 = drift (hash or module set changed without a manifest update)
 *   2 = usage/configuration error (missing/unreadable/invalid manifest or
 *       source, TypeScript parser unavailable)
 */

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { loadTypeScript } from './check-contract-freeze.mjs';

export const SCHEMA_VERSION = 1;
export const HASH_ALGORITHM = 'sha256';
export const HASH_NORMALIZATION = 'typescript-module-token-stream/v1';
export const REQUIRED_MODULE_ID = '@luban-cad/shared:src/rpc/v2-fields';

const TOKEN_SEPARATOR = '\u001F';
const HASH_RE = /^sha256:[0-9a-f]{64}$/;
const V2_FIELDS_SOURCE_RE = /(?:^|\/)rpc\/v2-fields\.ts$/;

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_MANIFEST = 'docs/architecture/rpc-validator-freeze.json';
const DEFAULT_DESCRIPTION =
  'Frozen @luban-cad/shared RPC v2-field validator implementation (X-31). Independent of contract-freeze.json: full module token stream, not only exported declarations. Update only with a reviewed validation-semantics change.';

const MANIFEST_KEYS = [
  'schemaVersion',
  'description',
  'hashAlgorithm',
  'hashNormalization',
  'modules',
];
const MODULE_KEYS = ['id', 'package', 'source', 'sourceHash', 'note'];

class ConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigError';
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function checkKeys(value, allowed, path, errors) {
  for (const key of Object.keys(value)) {
    if (!allowed.includes(key)) errors.push(`${path}.${key}: unknown field`);
  }
}

function requireString(value, path, errors) {
  if (value === undefined) {
    errors.push(`${path}: required`);
    return undefined;
  }
  if (typeof value !== 'string') {
    errors.push(`${path}: must be a string`);
    return undefined;
  }
  if (value.length === 0) {
    errors.push(`${path}: must not be empty`);
    return undefined;
  }
  return value;
}

/**
 * Validate the manifest's structure (not its current hash values). Returns a
 * list of human-readable errors; an empty list means the manifest is usable.
 */
export function validateValidatorFreezeManifest(value) {
  const errors = [];
  if (!isPlainObject(value)) return ['manifest: must be a JSON object'];

  checkKeys(value, MANIFEST_KEYS, 'manifest', errors);

  if (value.schemaVersion !== SCHEMA_VERSION) {
    errors.push(`schemaVersion: must be ${SCHEMA_VERSION}`);
  }
  if (value.description !== undefined && typeof value.description !== 'string') {
    errors.push('description: must be a string');
  }
  if (value.hashAlgorithm !== HASH_ALGORITHM) {
    errors.push(`hashAlgorithm: must be "${HASH_ALGORITHM}"`);
  }
  if (value.hashNormalization !== HASH_NORMALIZATION) {
    errors.push(
      `hashNormalization: must be "${HASH_NORMALIZATION}" (do not silently change the hash recipe)`,
    );
  }

  if (!Array.isArray(value.modules)) {
    errors.push('modules: must be an array');
    return errors;
  }
  if (value.modules.length === 0) {
    errors.push('modules: must contain at least one module');
    return errors;
  }

  const ids = new Set();
  const sources = new Set();
  value.modules.forEach((moduleRecord, index) => {
    const path = `modules[${index}]`;
    if (!isPlainObject(moduleRecord)) {
      errors.push(`${path}: must be an object`);
      return;
    }
    checkKeys(moduleRecord, MODULE_KEYS, path, errors);

    const id = requireString(moduleRecord.id, `${path}.id`, errors);
    if (id !== undefined) {
      if (ids.has(id)) errors.push(`${path}.id: duplicate id`);
      ids.add(id);
    }
    requireString(moduleRecord.package, `${path}.package`, errors);

    const source = requireString(moduleRecord.source, `${path}.source`, errors);
    if (source !== undefined) {
      const segments = source.split('/');
      if (
        isAbsolute(source) ||
        source.includes('\\') ||
        segments.includes('..')
      ) {
        errors.push(
          `${path}.source: must be a repository-relative POSIX path without ".."`,
        );
      }
      if (sources.has(source)) errors.push(`${path}.source: duplicate source`);
      sources.add(source);
      if (id === REQUIRED_MODULE_ID && !V2_FIELDS_SOURCE_RE.test(source)) {
        errors.push(
          `${path}.source: ${REQUIRED_MODULE_ID} must point at .../rpc/v2-fields.ts`,
        );
      }
    }

    const sourceHash = requireString(
      moduleRecord.sourceHash,
      `${path}.sourceHash`,
      errors,
    );
    if (sourceHash !== undefined && !HASH_RE.test(sourceHash)) {
      errors.push(`${path}.sourceHash: must be "sha256:<64 lowercase hex>"`);
    }

    if (
      moduleRecord.note !== undefined &&
      typeof moduleRecord.note !== 'string'
    ) {
      errors.push(`${path}.note: must be a string`);
    }
  });

  if (!ids.has(REQUIRED_MODULE_ID)) {
    errors.push(
      `modules: must include ${REQUIRED_MODULE_ID} (the v2-field validator module)`,
    );
  }

  return errors;
}

function resolveWithinRoot(root, relativePath) {
  const absolute = resolve(root, relativePath);
  const rel = relative(root, absolute);
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) {
    throw new ConfigError(
      `manifest source escapes the repository root: ${relativePath}`,
    );
  }
  if (!existsSync(absolute)) {
    throw new ConfigError(`cannot read validator module: ${relativePath}`);
  }
  return absolute;
}

/**
 * Hash the full token stream of one validator module (comments/whitespace
 * skipped). The repository-relative path is part of the hash input.
 */
export function computeModuleHash(ts, root, moduleRecord) {
  const absolute = resolveWithinRoot(root, moduleRecord.source);
  let text;
  try {
    text = readFileSync(absolute, 'utf8');
  } catch {
    throw new ConfigError(`cannot read validator module: ${moduleRecord.source}`);
  }
  // Hash the repository LF form regardless of the checkout's line endings.
  // Without this, a Windows CRLF working tree produces a false drift while
  // the committed LF source (and Linux CI) matches the manifest.
  text = text.replace(/\r\n/g, '\n');

  const scanner = ts.createScanner(
    ts.ScriptTarget.Latest,
    /* skipTrivia */ true,
    ts.LanguageVariant.Standard,
    text,
  );
  const tokens = [];
  for (
    let kind = scanner.scan();
    kind !== ts.SyntaxKind.EndOfFileToken;
    kind = scanner.scan()
  ) {
    tokens.push(scanner.getTokenText());
  }

  const payload =
    moduleRecord.source + TOKEN_SEPARATOR + tokens.join(TOKEN_SEPARATOR);
  return `sha256:${createHash('sha256').update(payload, 'utf8').digest('hex')}`;
}

function readManifest(path) {
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    throw new ConfigError(`cannot read validator freeze manifest: ${path}`);
  }
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    // Do not echo parser messages: they can include input content.
    throw new ConfigError(
      `validator freeze manifest is not valid JSON: ${path}`,
    );
  }
  const errors = validateValidatorFreezeManifest(value);
  if (errors.length > 0) {
    throw new ConfigError(
      `validator freeze manifest is invalid (${errors.length} error(s)):\n` +
        errors.map((error) => `  - ${error}`).join('\n'),
    );
  }
  return value;
}

function reportDrift(errors) {
  console.error(`rpc validator freeze FAILED (${errors.length} drift item(s)):`);
  for (const error of errors) console.error(`  - ${error}`);
  console.error(
    'If the change is intentional: review the validator semantics change and ' +
      'run `node scripts/check-rpc-validator-freeze.mjs --update`, then ship ' +
      'the manifest with the paired shared/backend/web change. --update never ' +
      'runs in CI.',
  );
}

function compareStrings(left, right) {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function runCheck(values) {
  const root = values.root === undefined ? REPO_ROOT : resolve(values.root);
  const manifestPath =
    values.manifest === undefined
      ? join(root, DEFAULT_MANIFEST)
      : resolve(values.manifest);

  const manifest = readManifest(manifestPath);
  const ts = loadTypeScript(root);

  const errors = [];
  const results = [];
  for (const moduleRecord of manifest.modules) {
    const actual = computeModuleHash(ts, root, moduleRecord);
    if (actual !== moduleRecord.sourceHash) {
      errors.push(
        `${moduleRecord.id}.sourceHash: manifest ` +
          `${moduleRecord.sourceHash}, source ${actual}`,
      );
    }
    results.push({ moduleRecord, actual });
  }

  if (values.update) {
    const updated = {
      schemaVersion: SCHEMA_VERSION,
      description:
        typeof manifest.description === 'string' &&
        manifest.description.length > 0
          ? manifest.description
          : DEFAULT_DESCRIPTION,
      hashAlgorithm: HASH_ALGORITHM,
      hashNormalization: HASH_NORMALIZATION,
      modules: [...results]
        .sort((a, b) =>
          compareStrings(a.moduleRecord.id, b.moduleRecord.id),
        )
        .map(({ moduleRecord, actual }) => ({
          id: moduleRecord.id,
          package: moduleRecord.package,
          source: moduleRecord.source,
          sourceHash: actual,
          ...(moduleRecord.note === undefined
            ? {}
            : { note: moduleRecord.note }),
        })),
    };
    try {
      writeFileSync(
        manifestPath,
        `${JSON.stringify(updated, null, 2)}\n`,
        'utf8',
      );
    } catch {
      throw new ConfigError(
        `cannot write validator freeze manifest: ${manifestPath}`,
      );
    }
    console.log(`rpc validator freeze updated: ${manifestPath}`);
    return 0;
  }

  if (errors.length > 0) {
    reportDrift(errors);
    return 1;
  }

  const summary = results
    .map(
      ({ moduleRecord }) =>
        `${moduleRecord.id} (${moduleRecord.sourceHash.slice(0, 19)}...)`,
    )
    .join(', ');
  console.log(`rpc validator freeze OK: ${summary}`);
  return 0;
}

function printHelp() {
  console.log(`Usage:
  node scripts/check-rpc-validator-freeze.mjs [--manifest <file>] [--root <dir>]
  node scripts/check-rpc-validator-freeze.mjs --update [--manifest <file>] [--root <dir>]

Freezes the full TypeScript token stream (signatures and bodies) of the shared
RPC v2-field validator module(s) listed in
docs/architecture/rpc-validator-freeze.json (X-31).

Hash recipe: ${HASH_NORMALIZATION}. Comments and formatting are ignored;
exported declarations AND internal function bodies are covered.

This gate is independent of contract-freeze.json / the contract bundle and does
not freeze RPC interfaceVersion. Exit codes: 0 = match, 1 = drift,
2 = usage/configuration error.

Intentional change: review the validation semantics, run --update, and ship the
manifest with the paired shared/backend/web PRs. --update never runs in CI.`);
}

const OPTIONS = {
  help: { type: 'boolean', short: 'h' },
  manifest: { type: 'string' },
  root: { type: 'string' },
  update: { type: 'boolean' },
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
    // Do not echo argv: an unknown option could carry a secret value.
    const code = typeof error?.code === 'string' ? ` (${error.code})` : '';
    console.error(`rpc-validator-freeze: invalid arguments${code}`);
    console.error('Run with --help for usage.');
    return 2;
  }

  const { values } = parsed;
  if (values.help) {
    printHelp();
    return 0;
  }

  try {
    return runCheck(values);
  } catch (error) {
    if (error instanceof ConfigError) {
      console.error(`rpc-validator-freeze: ${error.message}`);
      return 2;
    }
    console.error(
      `rpc-validator-freeze: unexpected error (${error?.name ?? 'Error'})`,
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
