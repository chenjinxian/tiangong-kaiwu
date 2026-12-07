#!/usr/bin/env node
/**
 * Additive shared modeling-contract freeze gate (B-09a).
 *
 * Freezes the public `@luban-cad/shared` modeling export surface exposed at
 * `luban-cad/packages/shared/src/modeling/index.ts`. This is deliberately
 * independent of the cross-repo RPC freeze (`check-contract-freeze.mjs` and
 * `docs/architecture/contract-freeze.json`): it does not freeze
 * `interfaceVersion`, does not parse RPC classes, and does NOT authorize RPC,
 * backend, or release changes.
 *
 * Surface definition:
 *   1. Start at the manifest `entry` file (the modeling index).
 *   2. Follow every top-level relative `export ... from "./x.js"` or
 *      `export * as ns from "./x.js"` declaration, recursively, staying inside
 *      the entry's directory (`src/modeling`). Extensionless specifiers map to
 *      `.ts`; `.js` specifiers map to `.ts`.
 *   3. The freeze set is the entry plus every reached module, in sorted
 *      repository-relative POSIX path order.
 *
 * Hash input (HASH_NORMALIZATION =
 * "typescript-modeling-module-export-token-stream/v1"):
 *   1. For each file in the freeze set, parse it with the workspace TypeScript
 *      parser (no type checking, no dependency resolution) and keep the
 *      top-level exported declarations in source order: declarations with an
 *      `export` modifier plus `export ... from` / `export =` declarations.
 *   2. Tokenize each declaration's source text with the TypeScript scanner
 *      (`skipTrivia = true`). Comments and whitespace are not part of the
 *      input; string/template/regular-expression token text is preserved.
 *   3. Join tokens within a declaration with U+001F, declarations within a
 *      file with U+001E, and file records with U+001D. Each file record is
 *      `<repo-relative POSIX path>` + U+001F + its declaration stream.
 *   4. SHA-256 the UTF-8 bytes and store "sha256:<lowercase hex>".
 *
 * Consequences: comment/JSDoc/formatting-only edits do not change the hash;
 * changes to exported names, fields, types, method signatures, exported
 * constants, or the re-export graph do.
 *
 * Documented limits (v1):
 *   - Only syntactic top-level `export ... from` edges are followed. A module
 *     that does `import { X } from "./y.js"; export { X };` does not create a
 *     graph edge; export the binding directly with `from` (as index.ts does)
 *     so the module is frozen.
 *   - Bare/package re-export specifiers and re-exports escaping
 *     `src/modeling` fail closed instead of silently widening the freeze.
 *   - Unexported declarations referenced by exported shapes are not hashed
 *     directly; only the exported declaration tokens are covered.
 *   - `--update` never runs in CI. A manifest-only edit that hides an
 *     unpaired surface change is a P0-07 violation.
 *
 * Usage:
 *   node scripts/check-modeling-freeze.mjs [--manifest <file>] [--root <dir>]
 *   node scripts/check-modeling-freeze.mjs --update [--manifest <file>] [--root <dir>]
 *
 * Defaults: --manifest <root>/docs/architecture/modeling-contract-freeze.json,
 *           --root is the repository root containing this script.
 *
 * Exit codes:
 *   0 = frozen modeling surface matches the source
 *   1 = drift (hash or re-export module set changed without a manifest update)
 *   2 = usage/configuration error (missing/unreadable/invalid manifest or
 *       source, unsupported re-export, TypeScript parser unavailable)
 */

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

export const SCHEMA_VERSION = 1;
export const CONTRACT_VERSION = 'modeling-contract/1';
export const HASH_ALGORITHM = 'sha256';
export const HASH_NORMALIZATION =
  'typescript-modeling-module-export-token-stream/v1';
export const REQUIRED_SCOPE = 'shared-only';

const TOKEN_SEPARATOR = '\u001f';
const DECLARATION_SEPARATOR = '\u001e';
const FILE_SEPARATOR = '\u001d';
const HASH_RE = /^sha256:[0-9a-f]{64}$/;

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_MANIFEST = 'docs/architecture/modeling-contract-freeze.json';
const DEFAULT_PACKAGE = '@luban-cad/shared';
const DEFAULT_DESCRIPTION =
  'Frozen additive @luban-cad/shared modeling-contract export surface (public src/modeling entry and its relative re-export graph).';
const DEFAULT_NOTE =
  'Additive, shared-only modeling contract. This manifest does not authorize RPC, backend, or release changes; cross-repo RPC remains frozen by docs/architecture/contract-freeze.json and releases remain governed by the release gates.';

const MANIFEST_KEYS = [
  'schemaVersion',
  'contractVersion',
  'description',
  'hashAlgorithm',
  'hashNormalization',
  'package',
  'entry',
  'modules',
  'sourceHash',
  'additive',
  'scope',
  'authorizes',
  'note',
];
const AUTHORIZES_KEYS = ['rpc', 'backend', 'release'];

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

function validateSourcePath(value, path, errors) {
  const source = requireString(value, path, errors);
  if (source === undefined) return undefined;
  if (isAbsolute(source) || source.includes('\\')) {
    errors.push(`${path}: must be a repository-relative POSIX path`);
    return undefined;
  }
  const segments = source.split('/');
  if (segments.includes('..') || segments.includes('')) {
    errors.push(
      `${path}: must be a repository-relative POSIX path without ".."`,
    );
    return undefined;
  }
  return source;
}

/**
 * Validate the manifest's structure (not its current hash value). Returns a
 * list of human-readable errors; an empty list means the manifest is usable.
 */
export function validateModelingFreezeManifest(value) {
  const errors = [];
  if (!isPlainObject(value)) return ['manifest: must be a JSON object'];

  checkKeys(value, MANIFEST_KEYS, 'manifest', errors);

  if (value.schemaVersion !== SCHEMA_VERSION) {
    errors.push(`schemaVersion: must be ${SCHEMA_VERSION}`);
  }
  if (value.contractVersion !== CONTRACT_VERSION) {
    errors.push(`contractVersion: must be "${CONTRACT_VERSION}"`);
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
  if (value.additive !== true) {
    errors.push(
      'additive: must be true (this manifest only covers additive shared modeling changes)',
    );
  }
  if (value.scope !== REQUIRED_SCOPE) {
    errors.push(`scope: must be "${REQUIRED_SCOPE}"`);
  }
  if (value.authorizes === undefined) {
    errors.push('authorizes: required');
  } else if (!isPlainObject(value.authorizes)) {
    errors.push('authorizes: must be an object');
  } else {
    checkKeys(value.authorizes, AUTHORIZES_KEYS, 'authorizes', errors);
    for (const key of AUTHORIZES_KEYS) {
      if (value.authorizes[key] !== false) {
        errors.push(
          `authorizes.${key}: must be false (this manifest does not authorize ${key} changes)`,
        );
      }
    }
  }

  requireString(value.package, 'package', errors);
  const entry = validateSourcePath(value.entry, 'entry', errors);

  const entryDirectory =
    entry === undefined ? undefined : entry.slice(0, entry.lastIndexOf('/'));
  const moduleSet = new Set();
  if (!Array.isArray(value.modules)) {
    errors.push('modules: must be an array');
  } else {
    value.modules.forEach((modulePath, index) => {
      const checked = validateSourcePath(
        modulePath,
        `modules[${index}]`,
        errors,
      );
      if (checked === undefined) return;
      if (moduleSet.has(checked)) {
        errors.push(`modules[${index}]: duplicate module path: ${checked}`);
      }
      moduleSet.add(checked);
      if (
        entryDirectory !== undefined &&
        entryDirectory !== '' &&
        !checked.startsWith(`${entryDirectory}/`)
      ) {
        errors.push(
          `modules[${index}]: must be under the entry directory (${entryDirectory}/)`,
        );
      }
    });
    if (entry !== undefined && moduleSet.has(entry)) {
      errors.push(
        'modules: must not list the entry source (the entry is hashed separately)',
      );
    }
  }

  const sourceHash = requireString(
    value.sourceHash,
    'sourceHash',
    errors,
  );
  if (sourceHash !== undefined && !HASH_RE.test(sourceHash)) {
    errors.push('sourceHash: must be "sha256:<64 lowercase hex>"');
  }

  requireString(value.note, 'note', errors);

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
  return absolute;
}

function isWithin(parent, child) {
  const rel = relative(parent, child);
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
}

function toPosix(path) {
  return path.split('\\').join('/');
}

function compareStrings(left, right) {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

export function loadTypeScript(root) {
  const candidates = [
    join(root, 'luban-cad', 'packages', 'shared', 'package.json'),
    join(REPO_ROOT, 'luban-cad', 'packages', 'shared', 'package.json'),
    join(root, 'luban-cad', 'package.json'),
    join(REPO_ROOT, 'luban-cad', 'package.json'),
  ];
  for (const candidate of candidates) {
    if (!existsSync(candidate)) continue;
    try {
      const require = createRequire(candidate);
      return require('typescript');
    } catch {
      // Try the next candidate: the workspace layout can differ between a
      // local checkout and a hoisted CI install.
    }
  }
  throw new ConfigError(
    'cannot resolve the TypeScript parser (expected luban-cad/packages/shared/node_modules/typescript; run the workspace install first)',
  );
}

function readSourceFile(ts, root, relativePath, label) {
  const absolute = resolveWithinRoot(root, relativePath);
  let text;
  try {
    text = readFileSync(absolute, 'utf8');
  } catch {
    throw new ConfigError(
      `cannot read modeling ${label}: ${relativePath}`,
    );
  }
  const sourceFile = ts.createSourceFile(
    absolute,
    text,
    ts.ScriptTarget.Latest,
    /* setParentNodes */ true,
    ts.ScriptKind.TS,
  );
  return { absolute, text, sourceFile };
}

function resolveReexport(fromAbsolute, fromRelativePath, specifier) {
  if (!specifier.startsWith('./') && !specifier.startsWith('../')) {
    throw new ConfigError(
      `${fromRelativePath}: re-export "${specifier}" is not relative; the modeling freeze only follows relative in-directory re-exports`,
    );
  }
  const base = resolve(dirname(fromAbsolute), specifier);
  const candidates = [];
  if (base.endsWith('.js')) candidates.push(`${base.slice(0, -3)}.ts`);
  else if (base.endsWith('.ts')) candidates.push(base);
  else candidates.push(`${base}.ts`);

  for (const candidate of candidates) {
    if (existsSync(candidate) && statSync(candidate).isFile()) return candidate;
  }
  throw new ConfigError(
    `${fromRelativePath}: cannot resolve re-export "${specifier}" to a modeling .ts source`,
  );
}

/**
 * Discover every .ts module reachable from the entry through top-level
 * relative re-export declarations. Returns sorted repository-relative POSIX
 * paths, excluding the entry itself.
 */
export function discoverModelingModules(ts, root, entryRelativePath) {
  const entry = readSourceFile(ts, root, entryRelativePath, 'entry source');
  const modelingDirectory = dirname(entry.absolute);
  const parsed = new Map([[entry.absolute, entry]]);
  const modules = [];
  const queue = [entry.absolute];

  while (queue.length > 0) {
    const currentAbsolute = queue.shift();
    const current = parsed.get(currentAbsolute);
    const currentRelative = toPosix(relative(root, currentAbsolute));

    for (const statement of current.sourceFile.statements) {
      if (!ts.isExportDeclaration(statement)) continue;
      const moduleSpecifier = statement.moduleSpecifier;
      if (moduleSpecifier === undefined) continue;
      if (!ts.isStringLiteral(moduleSpecifier)) {
        throw new ConfigError(
          `${currentRelative}: non-literal re-export specifier is not supported by the modeling freeze`,
        );
      }

      const resolved = resolveReexport(
        currentAbsolute,
        currentRelative,
        moduleSpecifier.text,
      );
      if (!isWithin(modelingDirectory, resolved)) {
        throw new ConfigError(
          `${currentRelative}: re-export "${moduleSpecifier.text}" escapes the modeling directory; the freeze is shared-modeling-only`,
        );
      }
      if (parsed.has(resolved)) continue;

      const resolvedRelative = toPosix(relative(root, resolved));
      const moduleFile = readSourceFile(
        ts,
        root,
        resolvedRelative,
        'module source',
      );
      parsed.set(resolved, moduleFile);
      modules.push(resolvedRelative);
      queue.push(resolved);
    }
  }

  return modules.sort(compareStrings);
}

function collectExportedDeclarationTokens(ts, sourceFile) {
  const declarations = [];
  for (const statement of sourceFile.statements) {
    const isExportDeclaration =
      ts.isExportDeclaration(statement) || ts.isExportAssignment(statement);
    const hasExportModifier =
      statement.modifiers?.some(
        (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
      ) ?? false;
    if (!isExportDeclaration && !hasExportModifier) continue;

    const text = sourceFile.text.slice(
      statement.getStart(sourceFile),
      statement.getEnd(),
    );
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
    declarations.push(tokens.join(TOKEN_SEPARATOR));
  }
  return declarations.join(DECLARATION_SEPARATOR);
}

export function computeSurfaceHash(ts, root, entryRelativePath, modules) {
  const freezeSet = [entryRelativePath, ...modules].sort(compareStrings);
  const records = [];
  for (const relativePath of freezeSet) {
    const { sourceFile } = readSourceFile(
      ts,
      root,
      relativePath,
      relativePath === entryRelativePath ? 'entry source' : 'module source',
    );
    const declarationStream = collectExportedDeclarationTokens(ts, sourceFile);
    records.push(`${relativePath}${TOKEN_SEPARATOR}${declarationStream}`);
  }
  const hashInput = records.join(FILE_SEPARATOR);
  return `sha256:${createHash('sha256')
    .update(hashInput, 'utf8')
    .digest('hex')}`;
}

function readManifest(path) {
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    throw new ConfigError(`cannot read modeling freeze manifest: ${path}`);
  }
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    // Do not echo parser messages: they can include input content.
    throw new ConfigError(
      `modeling freeze manifest is not valid JSON: ${path}`,
    );
  }
  const errors = validateModelingFreezeManifest(value);
  if (errors.length > 0) {
    throw new ConfigError(
      `modeling freeze manifest is invalid (${errors.length} error(s)):\n` +
        errors.map((error) => `  - ${error}`).join('\n'),
    );
  }
  return value;
}

function reportDrift(errors) {
  console.error(`modeling freeze FAILED (${errors.length} drift item(s)):`);
  for (const error of errors) console.error(`  - ${error}`);
  console.error(
    'If the change is intentional: review the additive shared modeling ' +
      'contract, run `node scripts/check-modeling-freeze.mjs --update`, and ' +
      'ship the manifest change in the same PR. This manifest does NOT ' +
      'authorize RPC, backend, or release changes.',
  );
}

function runCheck(values) {
  const root = values.root === undefined ? REPO_ROOT : resolve(values.root);
  const manifestPath =
    values.manifest === undefined
      ? join(root, DEFAULT_MANIFEST)
      : resolve(values.manifest);

  const manifest = readManifest(manifestPath);
  const ts = loadTypeScript(root);

  // Check mode fails closed (exit 2) when a frozen module path disappears.
  // Read manifest modules before discovery so a deleted frozen module gets
  // the clearer "cannot read modeling module source" diagnostic. Update mode
  // skips this so a stale module list can be healed from the source graph.
  if (!values.update) {
    for (const modulePath of manifest.modules) {
      readSourceFile(ts, root, modulePath, 'module source');
    }
  }

  // The entry must always exist; discovery parses it and its re-export graph.
  const discovered = discoverModelingModules(ts, root, manifest.entry);

  if (values.update) {
    const sourceHash = computeSurfaceHash(
      ts,
      root,
      manifest.entry,
      discovered,
    );
    const updated = {
      schemaVersion: SCHEMA_VERSION,
      contractVersion: CONTRACT_VERSION,
      description:
        typeof manifest.description === 'string' &&
        manifest.description.length > 0
          ? manifest.description
          : DEFAULT_DESCRIPTION,
      hashAlgorithm: HASH_ALGORITHM,
      hashNormalization: HASH_NORMALIZATION,
      package:
        typeof manifest.package === 'string' && manifest.package.length > 0
          ? manifest.package
          : DEFAULT_PACKAGE,
      entry: manifest.entry,
      modules: discovered,
      sourceHash,
      additive: true,
      scope: REQUIRED_SCOPE,
      authorizes: { rpc: false, backend: false, release: false },
      note:
        typeof manifest.note === 'string' && manifest.note.length > 0
          ? manifest.note
          : DEFAULT_NOTE,
    };
    try {
      writeFileSync(
        manifestPath,
        `${JSON.stringify(updated, null, 2)}\n`,
        'utf8',
      );
    } catch {
      throw new ConfigError(
        `cannot write modeling freeze manifest: ${manifestPath}`,
      );
    }
    console.log(`modeling freeze updated: ${manifestPath}`);
    return 0;
  }

  const errors = [];
  const manifestModules = new Set(manifest.modules);
  const discoveredModules = new Set(discovered);
  const added = discovered.filter((path) => !manifestModules.has(path));
  const removed = manifest.modules.filter(
    (path) => !discoveredModules.has(path),
  );
  if (added.length > 0 || removed.length > 0) {
    errors.push(
      `modules: manifest has ${manifest.modules.length}, source graph has ${discovered.length}`,
    );
    for (const path of added) errors.push(`modules: source graph adds ${path}`);
    for (const path of removed) {
      errors.push(`modules: source graph no longer re-exports ${path}`);
    }
  }

  // Hash the manifest's module set so a stale extra module cannot be hidden.
  const sourceHash = computeSurfaceHash(
    ts,
    root,
    manifest.entry,
    manifest.modules,
  );
  if (sourceHash !== manifest.sourceHash) {
    errors.push(
      `sourceHash: manifest ${manifest.sourceHash}, source ${sourceHash}`,
    );
  }

  if (errors.length > 0) {
    reportDrift(errors);
    return 1;
  }

  console.log(
    `modeling freeze OK: ${CONTRACT_VERSION} ${manifest.entry} + ` +
      `${manifest.modules.length} module(s) ` +
      `(${manifest.sourceHash.slice(0, 19)}...)`,
  );
  return 0;
}

function printHelp() {
  console.log(`Usage:
  node scripts/check-modeling-freeze.mjs [--manifest <file>] [--root <dir>]
  node scripts/check-modeling-freeze.mjs --update [--manifest <file>] [--root <dir>]

Freezes the additive @luban-cad/shared modeling export surface rooted at
luban-cad/packages/shared/src/modeling/index.ts and every module reachable
through its relative re-export graph.

Hash recipe: ${HASH_NORMALIZATION}. Comments and formatting are ignored;
exported names, types, signatures, constants and re-export edges are covered.
This gate is independent of the RPC freeze and does not authorize RPC,
backend, or release changes.

Exit codes: 0 = frozen modeling surface matches, 1 = drift, 2 = usage/
configuration error (missing/invalid manifest or source, unsupported
re-export, TypeScript parser unavailable).

Intentional change: run --update and ship the manifest in the same PR.
--update never runs in CI.`);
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
    console.error(`modeling-freeze: invalid arguments${code}`);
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
      console.error(`modeling-freeze: ${error.message}`);
      return 2;
    }
    console.error(
      `modeling-freeze: unexpected error (${error?.name ?? 'Error'})`,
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
