#!/usr/bin/env node
/**
 * C0 mechanical v1 freeze guard (SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09 §4 C0,
 * C5-V1-RETIREMENT-READINESS-2026-12-10 B0-11).
 *
 * Read-only gate over public sources: no product import, no network, no registry,
 * no docker/gh/native toolchain. It parses TypeScript with the workspace parser.
 *
 * Frozen v1 surfaces (deliberately narrow, stable-to-parse only):
 *   1. `SketchEntityDto` union-member `kind` literals in
 *      luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts.
 *   2. `SketchConstraintDto.kind` string-literal union.
 *   3. `FeatureOp` union-member `kind` literals (the v1 FeatureOp set; v2 sketch
 *      lifecycle uses dedicated `*V2` RPC methods, not FeatureOp kinds).
 *   4. `LubanFeatureType` string-literal union (allowed v1 feature types).
 *   5. RPC method names on `LubanFeatureRpcInterface`: every instance method that
 *      is not classified as a v2/additive method is v1. The manifest's
 *      `classification.v2AdditiveRpcMethods` excludes v2/additive methods so
 *      they neither count as v1 nor false-positive when added/removed.
 *   6. Web ribbon sketch tool ids in
 *      luban-cad/apps/web/src/modules/part-studio/ribbon/sketch-tools.ts
 *      (`SKETCH_RIBBON_TOOLS` main `tool(...)` entries and `menuItem(...)`
 *      variants). Entries whose `capability` is listed in
 *      `classification.v2OnlyRibbonCapabilities` are v2-only and excluded from
 *      the v1 sets (e.g. `sketchConic`/`sketchNormal`), so v2-only gated UI does
 *      not false-positive.
 *   7. Web sketch tool registrations: every `IModelApp.tools.register(...)`
 *      call in luban-cad/apps/web/src/modules/part-studio/tools/sketch
 *      (recursively, excluding tests). The `toolId` comes from the registered
 *      class's `static toolId` literal in the same source tree. Only
 *      unconditionally registered tools are the v1 registration surface;
 *      registrations inside an `if`/conditional expression are gated
 *      (default-off/v2) and are observed but not frozen.
 *
 * The gate fails closed (exit 2) when a frozen construct cannot be parsed
 * unambiguously (missing declaration, non-literal kind, duplicate tool id,
 * unreadable source, unusable manifest). It fails with drift (exit 1) when a
 * frozen set adds or removes a member.
 *
 * Hash: deterministic SHA-256 over the canonical JSON of the frozen sets
 * (fixed key order, sorted arrays): "v1-freeze-sorted-sets/v1". The manifest's
 * `counts` are validated against the set lengths. The hash detects manifest
 * tampering (manifest frozen sets vs manifest hash) and source drift (source
 * derived sets vs manifest hash).
 *
 * Usage:
 *   node scripts/check-v1-freeze.mjs [--manifest <file>] [--root <dir>]
 *   node scripts/check-v1-freeze.mjs --update [--manifest <file>] [--root <dir>]
 *
 * Defaults: --manifest <root>/docs/architecture/v1-freeze.json,
 *           --root is the repository root containing this script.
 *
 * Exit codes:
 *   0 = frozen v1 surface matches the sources
 *   1 = drift (a frozen set gained or lost a member)
 *   2 = usage/configuration error (missing/unreadable/invalid manifest or
 *       source, unparseable frozen construct, TypeScript parser unavailable)
 *
 * This gate does not claim C0 exit, does not change product behavior, does not
 * enable/disable v1 or v2, and does not replace AIRR/ADR/CCB or real-stack
 * evidence. --update is an explicit reviewed action and never runs in CI.
 */

import { createHash } from 'node:crypto';
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

import { loadTypeScript } from './check-contract-freeze.mjs';

export const SCHEMA_VERSION = 1;
export const HASH_ALGORITHM = 'sha256';
export const HASH_NORMALIZATION = 'v1-freeze-sorted-sets/v1';

const HASH_RE = /^sha256:[0-9a-f]{64}$/;

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_MANIFEST = 'docs/architecture/v1-freeze.json';
const DEFAULT_DESCRIPTION =
  'Frozen v1 sketch surface for the C0 no-new-v1-capability gate (cutover C0; C5 readiness B0-11). Update only in a reviewed C0/cutover change; --update never runs in CI.';

export const DEFAULT_SOURCES = {
  sharedRpc:
    'luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts',
  ribbon: 'luban-cad/apps/web/src/modules/part-studio/ribbon/sketch-tools.ts',
  toolRegistrations: 'luban-cad/apps/web/src/modules/part-studio/tools/sketch',
};

/**
 * Classification of RPC methods that are v2/additive rather than v1. Keep in
 * sync with the v2 sketch/query trains; any other new method is treated as a
 * v1 addition and fails the gate.
 */
export const DEFAULT_V2_ADDITIVE_RPC_METHODS = [
  'resolveQuerySpec',
  'getSketchDesign',
  'applySketchEdit',
  'createSketchV2',
  'deleteSketchV2',
  'getSketchV2MigrationReport',
  'applySketchV2Migration',
  'verifySketchV2Migration',
  'getSketchV2Output',
];

/**
 * Ribbon capabilities that mark a v2-only tool entry (not a v1 tool face).
 * `sketchSlot` is a v1 capability name and intentionally not listed here.
 */
export const DEFAULT_V2_ONLY_RIBBON_CAPABILITIES = [
  'sketchConic',
  'sketchNormal',
];

export const FROZEN_KEYS = [
  'v1SketchEntityKinds',
  'v1SketchConstraintKinds',
  'v1FeatureOpKinds',
  'v1FeatureTypes',
  'v1RpcMethods',
  'v1RibbonMainToolIds',
  'v1RibbonVariantToolIds',
  'v1RegisteredToolIds',
];

const OBSERVED_KEYS = ['v2OnlyRibbonToolIds', 'gatedRegisteredToolIds'];
const MANIFEST_KEYS = [
  'schemaVersion',
  'description',
  'hashAlgorithm',
  'hashNormalization',
  'sources',
  'classification',
  'counts',
  'frozen',
  'observed',
  'surfaceHash',
];
const SOURCE_KEYS = ['sharedRpc', 'ribbon', 'toolRegistrations'];
const CLASSIFICATION_KEYS = [
  'v2OnlyRibbonCapabilities',
  'v2AdditiveRpcMethods',
];

const SKIPPED_DIRECTORIES = new Set([
  'node_modules',
  'test',
  'tests',
  '__tests__',
]);

class ConfigError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ConfigError';
  }
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function compareStrings(left, right) {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function sortedUnique(values) {
  return [...new Set(values)].sort(compareStrings);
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

function validateRepoPath(value, path, errors) {
  const checked = requireString(value, path, errors);
  if (checked === undefined) return undefined;
  if (isAbsolute(checked) || checked.includes('\\')) {
    errors.push(`${path}: must be a repository-relative POSIX path`);
    return undefined;
  }
  const segments = checked.split('/');
  if (segments.includes('..') || segments.includes('') || segments.includes('.')) {
    errors.push(
      `${path}: must be a repository-relative POSIX path without "."/".."`,
    );
    return undefined;
  }
  return checked;
}

function validateStringArray(value, path, errors) {
  if (!Array.isArray(value)) {
    errors.push(`${path}: must be an array`);
    return undefined;
  }
  const seen = new Set();
  value.forEach((entry, index) => {
    if (typeof entry !== 'string' || entry.length === 0) {
      errors.push(`${path}[${index}]: must be a non-empty string`);
      return;
    }
    if (seen.has(entry)) {
      errors.push(`${path}[${index}]: duplicate value "${entry}"`);
    }
    seen.add(entry);
  });
  for (let index = 1; index < value.length; index += 1) {
    if (
      typeof value[index - 1] === 'string' &&
      typeof value[index] === 'string' &&
      compareStrings(value[index - 1], value[index]) >= 0 &&
      value[index - 1] !== value[index]
    ) {
      errors.push(`${path}: must be sorted ascending`);
      break;
    }
  }
  return value;
}

/**
 * Validate the manifest structure. Does not verify the hash against the source;
 * check mode additionally verifies manifest self-integrity (hash vs frozen).
 */
export function validateV1FreezeManifest(value) {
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

  if (!isPlainObject(value.sources)) {
    errors.push('sources: must be an object');
  } else {
    checkKeys(value.sources, SOURCE_KEYS, 'sources', errors);
    for (const key of SOURCE_KEYS) {
      validateRepoPath(value.sources[key], `sources.${key}`, errors);
    }
  }

  if (!isPlainObject(value.classification)) {
    errors.push('classification: must be an object');
  } else {
    checkKeys(value.classification, CLASSIFICATION_KEYS, 'classification', errors);
    validateStringArray(
      value.classification.v2OnlyRibbonCapabilities,
      'classification.v2OnlyRibbonCapabilities',
      errors,
    );
    validateStringArray(
      value.classification.v2AdditiveRpcMethods,
      'classification.v2AdditiveRpcMethods',
      errors,
    );
  }

  if (!isPlainObject(value.counts)) {
    errors.push('counts: must be an object');
  } else {
    checkKeys(value.counts, FROZEN_KEYS, 'counts', errors);
  }

  if (!isPlainObject(value.frozen)) {
    errors.push('frozen: must be an object');
  } else {
    checkKeys(value.frozen, FROZEN_KEYS, 'frozen', errors);
    for (const key of FROZEN_KEYS) {
      validateStringArray(value.frozen[key], `frozen.${key}`, errors);
    }
  }

  if (value.observed !== undefined) {
    if (!isPlainObject(value.observed)) {
      errors.push('observed: must be an object');
    } else {
      checkKeys(value.observed, OBSERVED_KEYS, 'observed', errors);
      for (const key of OBSERVED_KEYS) {
        if (value.observed[key] !== undefined) {
          validateStringArray(value.observed[key], `observed.${key}`, errors);
        }
      }
    }
  }

  // Counts must agree with the frozen set lengths.
  if (isPlainObject(value.counts) && isPlainObject(value.frozen)) {
    for (const key of FROZEN_KEYS) {
      const count = value.counts[key];
      const set = value.frozen[key];
      if (count === undefined) {
        errors.push(`counts.${key}: required`);
        continue;
      }
      if (!Number.isInteger(count) || count < 0) {
        errors.push(`counts.${key}: must be a non-negative integer`);
        continue;
      }
      if (Array.isArray(set) && count !== set.length) {
        errors.push(
          `counts.${key}: ${count} does not match frozen.${key}.length ${set.length}`,
        );
      }
    }
  }

  // The v2 classification must not overlap the frozen v1 RPC set.
  if (
    isPlainObject(value.classification) &&
    isPlainObject(value.frozen) &&
    Array.isArray(value.classification.v2AdditiveRpcMethods) &&
    Array.isArray(value.frozen.v1RpcMethods)
  ) {
    const v1 = new Set(value.frozen.v1RpcMethods);
    for (const method of value.classification.v2AdditiveRpcMethods) {
      if (typeof method === 'string' && v1.has(method)) {
        errors.push(
          `classification.v2AdditiveRpcMethods: "${method}" also appears in frozen.v1RpcMethods`,
        );
      }
    }
  }

  const surfaceHash = requireString(value.surfaceHash, 'surfaceHash', errors);
  if (surfaceHash !== undefined && !HASH_RE.test(surfaceHash)) {
    errors.push('surfaceHash: must be "sha256:<64 lowercase hex>"');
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
  return absolute;
}

function readSource(ts, root, relativePath, label) {
  const absolute = resolveWithinRoot(root, relativePath);
  let text;
  try {
    text = readFileSync(absolute, 'utf8');
  } catch {
    throw new ConfigError(`cannot read ${label}: ${relativePath}`);
  }
  return {
    absolute,
    text,
    sourceFile: ts.createSourceFile(
      absolute,
      text,
      ts.ScriptTarget.Latest,
      /* setParentNodes */ true,
      absolute.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
    ),
  };
}

function findTypeAlias(ts, sourceFile, name, label) {
  for (const statement of sourceFile.statements) {
    if (ts.isTypeAliasDeclaration(statement) && statement.name.text === name) {
      return statement;
    }
  }
  throw new ConfigError(`${label}: type alias ${name} not found`);
}

function findInterface(ts, sourceFile, name, label) {
  for (const statement of sourceFile.statements) {
    if (ts.isInterfaceDeclaration(statement) && statement.name.text === name) {
      return statement;
    }
  }
  throw new ConfigError(`${label}: interface ${name} not found`);
}

function findClass(ts, sourceFile, name, label) {
  for (const statement of sourceFile.statements) {
    if (ts.isClassDeclaration(statement) && statement.name?.text === name) {
      return statement;
    }
  }
  throw new ConfigError(`${label}: class ${name} not found`);
}

function unwrapType(ts, node) {
  let current = node;
  while (
    ts.isParenthesizedTypeNode(current) ||
    (ts.isTypeOperatorNode && ts.isTypeOperatorNode(current))
  ) {
    current = current.type;
  }
  // A string-literal type is a LiteralTypeNode wrapping the StringLiteral.
  if (ts.isLiteralTypeNode(current)) current = current.literal;
  return current;
}

function stringLiteralText(ts, node, label) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    return node.text;
  }
  throw new ConfigError(
    `${label}: expected a string literal, found ${ts.SyntaxKind[node.kind]}`,
  );
}

function collectKindLiterals(ts, typeNode, label) {
  const unwrapped = unwrapType(ts, typeNode);
  const members = ts.isUnionTypeNode(unwrapped)
    ? unwrapped.types
    : [unwrapped];
  const kinds = [];
  for (const member of members) {
    const literal = unwrapType(ts, member);
    if (!ts.isTypeLiteralNode(literal)) {
      throw new ConfigError(
        `${label}: union member is not a type literal (cannot collect 'kind')`,
      );
    }
    let kind;
    for (const property of literal.members) {
      if (
        ts.isPropertySignature(property) &&
        ts.isIdentifier(property.name) &&
        property.name.text === 'kind'
      ) {
        if (property.type === undefined) {
          throw new ConfigError(`${label}: 'kind' property has no type`);
        }
        kind = stringLiteralText(
          ts,
          unwrapType(ts, property.type),
          `${label}.kind`,
        );
        break;
      }
    }
    if (kind === undefined) {
      throw new ConfigError(`${label}: union member has no 'kind' literal`);
    }
    kinds.push(kind);
  }
  return kinds;
}

function collectStringLiteralUnion(ts, typeNode, label) {
  const unwrapped = unwrapType(ts, typeNode);
  if (!ts.isUnionTypeNode(unwrapped)) {
    throw new ConfigError(`${label}: expected a string-literal union`);
  }
  return unwrapped.types.map((member) =>
    stringLiteralText(ts, unwrapType(ts, member), label),
  );
}

function collectInterfaceKindUnion(ts, declaration, label) {
  for (const member of declaration.members) {
    if (
      ts.isPropertySignature(member) &&
      ts.isIdentifier(member.name) &&
      member.name.text === 'kind'
    ) {
      if (member.type === undefined) {
        throw new ConfigError(`${label}.kind: property has no type`);
      }
      return collectStringLiteralUnion(ts, member.type, `${label}.kind`);
    }
  }
  throw new ConfigError(`${label}: property 'kind' not found`);
}

function isStaticMember(ts, member) {
  return (
    member.modifiers?.some(
      (modifier) => modifier.kind === ts.SyntaxKind.StaticKeyword,
    ) ?? false
  );
}

function collectInstanceMethodNames(ts, declaration, label) {
  const names = [];
  for (const member of declaration.members) {
    if (!ts.isMethodDeclaration(member)) continue;
    if (isStaticMember(ts, member)) continue;
    const isPrivate =
      member.modifiers?.some(
        (modifier) =>
          modifier.kind === ts.SyntaxKind.PrivateKeyword ||
          modifier.kind === ts.SyntaxKind.ProtectedKeyword,
      ) ?? false;
    if (isPrivate) continue;
    if (!ts.isIdentifier(member.name)) {
      throw new ConfigError(
        `${label}: method name is not a plain identifier`,
      );
    }
    names.push(member.name.text);
  }
  return names;
}

// ---------------------------------------------------------------------------
// Shared RPC surface
// ---------------------------------------------------------------------------

export function extractSharedRpcSurface(ts, sourceText, label) {
  const sourceFile = ts.createSourceFile(
    label,
    sourceText,
    ts.ScriptTarget.Latest,
    /* setParentNodes */ true,
    ts.ScriptKind.TS,
  );

  const entityAlias = findTypeAlias(ts, sourceFile, 'SketchEntityDto', label);
  const entityKinds = collectKindLiterals(
    ts,
    entityAlias.type,
    `${label}:SketchEntityDto`,
  );

  const constraintInterface = findInterface(
    ts,
    sourceFile,
    'SketchConstraintDto',
    label,
  );
  const constraintKinds = collectInterfaceKindUnion(
    ts,
    constraintInterface,
    `${label}:SketchConstraintDto`,
  );

  const featureOpAlias = findTypeAlias(ts, sourceFile, 'FeatureOp', label);
  const featureOpKinds = collectKindLiterals(
    ts,
    featureOpAlias.type,
    `${label}:FeatureOp`,
  );

  const featureTypeAlias = findTypeAlias(
    ts,
    sourceFile,
    'LubanFeatureType',
    label,
  );
  const featureTypes = collectStringLiteralUnion(
    ts,
    featureTypeAlias.type,
    `${label}:LubanFeatureType`,
  );

  const rpcClass = findClass(
    ts,
    sourceFile,
    'LubanFeatureRpcInterface',
    label,
  );
  const rpcMethods = collectInstanceMethodNames(
    ts,
    rpcClass,
    `${label}:LubanFeatureRpcInterface`,
  );

  return {
    entityKinds: sortedUnique(entityKinds),
    constraintKinds: sortedUnique(constraintKinds),
    featureOpKinds: sortedUnique(featureOpKinds),
    featureTypes: sortedUnique(featureTypes),
    rpcMethods: sortedUnique(rpcMethods),
  };
}

// ---------------------------------------------------------------------------
// Web ribbon sketch tool registry
// ---------------------------------------------------------------------------

const RIBBON_ARRAY_NAME = 'SKETCH_RIBBON_TOOLS';

function collectRibbonEntries(ts, sourceFile, label) {
  let initializer;
  for (const statement of sourceFile.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (
        ts.isIdentifier(declaration.name) &&
        declaration.name.text === RIBBON_ARRAY_NAME
      ) {
        initializer = declaration.initializer;
      }
    }
  }
  if (initializer === undefined) {
    throw new ConfigError(`${label}: ${RIBBON_ARRAY_NAME} not found`);
  }
  if (!ts.isArrayLiteralExpression(initializer)) {
    throw new ConfigError(
      `${label}: ${RIBBON_ARRAY_NAME} must be an array literal`,
    );
  }

  const entries = [];
  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      if (ts.isIdentifier(callee) && (callee.text === 'tool' || callee.text === 'menuItem')) {
        const kind = callee.text === 'tool' ? 'main' : 'variant';
        const capabilityIndex = kind === 'main' ? 3 : 2;
        const idArgument = node.arguments[0];
        if (idArgument === undefined) {
          throw new ConfigError(
            `${label}: ${callee.text}() call without a tool id`,
          );
        }
        const id = stringLiteralText(
          ts,
          unwrapExpression(ts, idArgument),
          `${label}:${callee.text}().id`,
        );
        const capabilityArgument = node.arguments[capabilityIndex];
        const capability =
          capabilityArgument === undefined
            ? 'sketch'
            : stringLiteralText(
                ts,
                unwrapExpression(ts, capabilityArgument),
                `${label}:${callee.text}(${id}).capability`,
              );
        entries.push({ id, kind, capability });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(initializer);

  if (entries.length === 0) {
    throw new ConfigError(
      `${label}: ${RIBBON_ARRAY_NAME} has no tool/menuItem entries`,
    );
  }
  return entries;
}

function unwrapExpression(ts, node) {
  let current = node;
  while (ts.isParenthesizedExpression(current)) current = current.expression;
  return current;
}

export function extractRibbonSurface(ts, sourceText, label, v2Capabilities) {
  const sourceFile = ts.createSourceFile(
    label,
    sourceText,
    ts.ScriptTarget.Latest,
    /* setParentNodes */ true,
    ts.ScriptKind.TS,
  );
  const entries = collectRibbonEntries(ts, sourceFile, label);
  const v2Set = new Set(v2Capabilities);

  const seen = new Map();
  for (const entry of entries) {
    const existing = seen.get(entry.id);
    if (existing !== undefined) {
      throw new ConfigError(
        `${label}: duplicate ribbon tool id "${entry.id}"`,
      );
    }
    seen.set(entry.id, entry);
  }

  const mainIds = [];
  const variantIds = [];
  const v2OnlyIds = [];
  for (const entry of entries) {
    if (v2Set.has(entry.capability)) {
      v2OnlyIds.push(entry.id);
      continue;
    }
    if (entry.kind === 'main') mainIds.push(entry.id);
    else variantIds.push(entry.id);
  }

  return {
    mainIds: sortedUnique(mainIds),
    variantIds: sortedUnique(variantIds),
    v2OnlyIds: sortedUnique(v2OnlyIds),
  };
}

// ---------------------------------------------------------------------------
// Web sketch tool registrations
// ---------------------------------------------------------------------------

function listToolSourceFiles(root, relativeDirectory) {
  const absolute = resolveWithinRoot(root, relativeDirectory);
  const files = [];

  const walk = (directoryAbsolute, directoryRelative) => {
    let entries;
    try {
      entries = readdirSync(directoryAbsolute, { withFileTypes: true });
    } catch {
      throw new ConfigError(
        `cannot read tool registration directory: ${directoryRelative}`,
      );
    }
    entries.sort((left, right) => compareStrings(left.name, right.name));
    for (const entry of entries) {
      const childRelative = `${directoryRelative}/${entry.name}`;
      if (entry.isDirectory()) {
        if (SKIPPED_DIRECTORIES.has(entry.name)) continue;
        walk(join(directoryAbsolute, entry.name), childRelative);
        continue;
      }
      if (!entry.isFile()) continue;
      if (!entry.name.endsWith('.ts') && !entry.name.endsWith('.tsx')) continue;
      if (
        entry.name.endsWith('.test.ts') ||
        entry.name.endsWith('.test.tsx') ||
        entry.name.endsWith('.spec.ts') ||
        entry.name.endsWith('.spec.tsx') ||
        entry.name.endsWith('.d.ts')
      ) {
        continue;
      }
      files.push(childRelative);
    }
  };

  walk(absolute, relativeDirectory.replace(/\/+$/, ''));
  if (files.length === 0) {
    throw new ConfigError(
      `no tool sources found under ${relativeDirectory}`,
    );
  }
  return files.sort(compareStrings);
}

function collectStaticToolId(ts, classDeclaration) {
  for (const member of classDeclaration.members) {
    if (!ts.isPropertyDeclaration(member)) continue;
    if (!ts.isIdentifier(member.name) || member.name.text !== 'toolId') continue;
    if (!isStaticMember(ts, member)) continue;
    if (member.initializer === undefined) continue;
    const initializer = unwrapExpression(ts, member.initializer);
    if (
      ts.isStringLiteral(initializer) ||
      ts.isNoSubstitutionTemplateLiteral(initializer)
    ) {
      return initializer.text;
    }
    return undefined;
  }
  return undefined;
}

function isModelAppRegisterCall(ts, node) {
  if (!ts.isCallExpression(node)) return false;
  const callee = node.expression;
  if (!ts.isPropertyAccessExpression(callee)) return false;
  if (callee.name.text !== 'register') return false;
  const receiver = callee.expression;
  if (!ts.isPropertyAccessExpression(receiver)) return false;
  if (receiver.name.text !== 'tools') return false;
  return ts.isIdentifier(receiver.expression) && receiver.expression.text === 'IModelApp';
}

export function extractRegistrationSurface(ts, root, relativeDirectory) {
  const files = listToolSourceFiles(root, relativeDirectory);
  const parsed = [];
  const classToolIds = new Map();

  for (const relativePath of files) {
    const { sourceFile } = readSource(
      ts,
      root,
      relativePath,
      'tool source',
    );
    parsed.push({ relativePath, sourceFile });
    for (const statement of sourceFile.statements) {
      if (!ts.isClassDeclaration(statement)) continue;
      const className = statement.name?.text;
      if (className === undefined) continue;
      const toolId = collectStaticToolId(ts, statement);
      if (toolId === undefined) continue;
      const existing = classToolIds.get(className);
      if (existing !== undefined && existing !== toolId) {
        throw new ConfigError(
          `tool class ${className} declares conflicting toolIds ` +
            `("${existing}" vs "${toolId}")`,
        );
      }
      classToolIds.set(className, toolId);
    }
  }

  const registrations = [];
  for (const { relativePath, sourceFile } of parsed) {
    const visit = (node, conditional) => {
      if (ts.isIfStatement(node)) {
        visit(node.expression, conditional);
        visit(node.thenStatement, true);
        if (node.elseStatement !== undefined) visit(node.elseStatement, true);
        return;
      }
      if (ts.isConditionalExpression(node)) {
        visit(node.condition, conditional);
        visit(node.whenTrue, true);
        visit(node.whenFalse, true);
        return;
      }
      if (isModelAppRegisterCall(ts, node)) {
        const argument = node.arguments[0];
        if (argument === undefined || !ts.isIdentifier(unwrapExpression(ts, argument))) {
          throw new ConfigError(
            `${relativePath}: IModelApp.tools.register() must take a class identifier`,
          );
        }
        const className = unwrapExpression(ts, argument).text;
        const toolId = classToolIds.get(className);
        if (toolId === undefined) {
          throw new ConfigError(
            `${relativePath}: registered class ${className} has no ` +
              `static string literal toolId in the tool source tree`,
          );
        }
        registrations.push({ toolId, conditional, source: relativePath });
      }
      ts.forEachChild(node, (child) => visit(child, conditional));
    };
    visit(sourceFile, false);
  }

  const byToolId = new Map();
  for (const registration of registrations) {
    const existing = byToolId.get(registration.toolId);
    if (existing !== undefined) {
      throw new ConfigError(
        `tool ${registration.toolId} is registered more than once ` +
          `(${existing.source}, ${registration.source})`,
      );
    }
    byToolId.set(registration.toolId, registration);
  }

  const unconditional = [];
  const gated = [];
  for (const registration of registrations) {
    if (registration.conditional) gated.push(registration.toolId);
    else unconditional.push(registration.toolId);
  }

  return {
    registeredToolIds: sortedUnique(unconditional),
    gatedToolIds: sortedUnique(gated),
  };
}

// ---------------------------------------------------------------------------
// Surface derivation, canonical hash, drift
// ---------------------------------------------------------------------------

function canonicalFrozen(frozen) {
  const ordered = {};
  for (const key of FROZEN_KEYS) ordered[key] = frozen[key];
  return JSON.stringify(ordered);
}

export function computeSurfaceHash(frozen) {
  return `sha256:${createHash('sha256')
    .update(canonicalFrozen(frozen), 'utf8')
    .digest('hex')}`;
}

export function deriveV1Surface(ts, root, sources, classification) {
  const shared = extractSharedRpcSurface(
    ts,
    readSource(ts, root, sources.sharedRpc, 'shared RPC source').text,
    sources.sharedRpc,
  );

  const v2Methods = new Set(classification.v2AdditiveRpcMethods);
  const v1RpcMethods = shared.rpcMethods.filter(
    (method) => !v2Methods.has(method),
  );

  const ribbon = extractRibbonSurface(
    ts,
    readSource(ts, root, sources.ribbon, 'ribbon source').text,
    sources.ribbon,
    classification.v2OnlyRibbonCapabilities,
  );

  const registration = extractRegistrationSurface(
    ts,
    root,
    sources.toolRegistrations,
  );

  const frozen = {
    v1SketchEntityKinds: shared.entityKinds,
    v1SketchConstraintKinds: shared.constraintKinds,
    v1FeatureOpKinds: shared.featureOpKinds,
    v1FeatureTypes: shared.featureTypes,
    v1RpcMethods: sortedUnique(v1RpcMethods),
    v1RibbonMainToolIds: ribbon.mainIds,
    v1RibbonVariantToolIds: ribbon.variantIds,
    v1RegisteredToolIds: registration.registeredToolIds,
  };
  const counts = {};
  for (const key of FROZEN_KEYS) counts[key] = frozen[key].length;

  return {
    frozen,
    counts,
    observed: {
      v2OnlyRibbonToolIds: ribbon.v2OnlyIds,
      gatedRegisteredToolIds: registration.gatedToolIds,
    },
    v2RpcMethodCount: classification.v2AdditiveRpcMethods.length,
  };
}

function formatDiff(key, expected, actual) {
  const expectedSet = new Set(expected);
  const actualSet = new Set(actual);
  const added = actual.filter((entry) => !expectedSet.has(entry));
  const removed = expected.filter((entry) => !actualSet.has(entry));
  const messages = [];
  for (const entry of added) {
    messages.push(
      `${key}: source adds "${entry}" (manifest ${expected.length}, source ${actual.length})`,
    );
  }
  for (const entry of removed) {
    messages.push(
      `${key}: source removes "${entry}" (manifest ${expected.length}, source ${actual.length})`,
    );
  }
  return messages;
}

function readManifest(path, { optional = false } = {}) {
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch {
    if (optional) return undefined;
    throw new ConfigError(`cannot read v1 freeze manifest: ${path}`);
  }
  let value;
  try {
    value = JSON.parse(text);
  } catch {
    // Do not echo parser messages: they can include input content.
    throw new ConfigError(`v1 freeze manifest is not valid JSON: ${path}`);
  }
  const errors = validateV1FreezeManifest(value);
  if (errors.length > 0) {
    throw new ConfigError(
      `v1 freeze manifest is invalid (${errors.length} error(s)):\n` +
        errors.map((error) => `  - ${error}`).join('\n'),
    );
  }
  return value;
}

function defaultManifest() {
  const frozen = {};
  for (const key of FROZEN_KEYS) frozen[key] = [];
  const counts = {};
  for (const key of FROZEN_KEYS) counts[key] = 0;
  return {
    schemaVersion: SCHEMA_VERSION,
    description: DEFAULT_DESCRIPTION,
    hashAlgorithm: HASH_ALGORITHM,
    hashNormalization: HASH_NORMALIZATION,
    sources: { ...DEFAULT_SOURCES },
    classification: {
      v2OnlyRibbonCapabilities: [...DEFAULT_V2_ONLY_RIBBON_CAPABILITIES],
      v2AdditiveRpcMethods: [...DEFAULT_V2_ADDITIVE_RPC_METHODS],
    },
    counts,
    frozen,
    observed: { v2OnlyRibbonToolIds: [], gatedRegisteredToolIds: [] },
    surfaceHash: `sha256:${'0'.repeat(64)}`,
  };
}

function buildManifestValue(manifest, surface) {
  return {
    schemaVersion: SCHEMA_VERSION,
    description:
      typeof manifest.description === 'string' &&
      manifest.description.length > 0
        ? manifest.description
        : DEFAULT_DESCRIPTION,
    hashAlgorithm: HASH_ALGORITHM,
    hashNormalization: HASH_NORMALIZATION,
    sources: { ...manifest.sources },
    classification: {
      v2OnlyRibbonCapabilities: sortedUnique(
        manifest.classification.v2OnlyRibbonCapabilities,
      ),
      v2AdditiveRpcMethods: sortedUnique(
        manifest.classification.v2AdditiveRpcMethods,
      ),
    },
    counts: surface.counts,
    frozen: surface.frozen,
    observed: surface.observed,
    surfaceHash: computeSurfaceHash(surface.frozen),
  };
}

function reportDrift(errors) {
  console.error(`v1 freeze FAILED (${errors.length} drift item(s)):`);
  for (const error of errors) console.error(`  - ${error}`);
  console.error(
    'This is the C0 no-new-v1-capability gate. Intentional deletions/migrations ' +
      'or classified v2/additive additions require a reviewed manifest update: ' +
      'run `node scripts/check-v1-freeze.mjs --update` and ship the manifest in ' +
      'the same reviewed PR. --update never runs in CI.',
  );
}

function runCheck(values) {
  const root = values.root === undefined ? REPO_ROOT : resolve(values.root);
  const manifestPath =
    values.manifest === undefined
      ? join(root, DEFAULT_MANIFEST)
      : resolve(values.manifest);

  const existing = readManifest(manifestPath, { optional: values.update });
  const manifest = existing ?? defaultManifest();

  const ts = loadTypeScript(root);
  const surface = deriveV1Surface(
    ts,
    root,
    manifest.sources,
    manifest.classification,
  );

  if (values.update) {
    const updated = buildManifestValue(manifest, surface);
    try {
      mkdirSync(dirname(manifestPath), { recursive: true });
      writeFileSync(
        manifestPath,
        `${JSON.stringify(updated, null, 2)}\n`,
        'utf8',
      );
    } catch {
      throw new ConfigError(`cannot write v1 freeze manifest: ${manifestPath}`);
    }
    console.log(
      `v1 freeze updated: ${manifestPath} ` +
        `(entity=${surface.counts.v1SketchEntityKinds} ` +
        `constraint=${surface.counts.v1SketchConstraintKinds} ` +
        `featureOps=${surface.counts.v1FeatureOpKinds} ` +
        `featureTypes=${surface.counts.v1FeatureTypes} ` +
        `rpc=${surface.counts.v1RpcMethods} ` +
        `ribbon=${surface.counts.v1RibbonMainToolIds}+${surface.counts.v1RibbonVariantToolIds} ` +
        `tools=${surface.counts.v1RegisteredToolIds})`,
    );
    return 0;
  }

  const errors = [];

  // Manifest self-integrity first: a hand-edited frozen set must not silently
  // pass even if the source happens to agree with the edited set.
  const manifestHash = computeSurfaceHash(manifest.frozen);
  if (manifestHash !== manifest.surfaceHash) {
    throw new ConfigError(
      `manifest surfaceHash does not match its frozen sets ` +
        `(manifest ${manifest.surfaceHash}, computed ${manifestHash}); ` +
        'regenerate with --update after a reviewed change',
    );
  }

  for (const key of FROZEN_KEYS) {
    errors.push(
      ...formatDiff(key, manifest.frozen[key], surface.frozen[key]),
    );
  }

  if (errors.length > 0) {
    reportDrift(errors);
    return 1;
  }

  const sourceHash = computeSurfaceHash(surface.frozen);
  if (sourceHash !== manifest.surfaceHash) {
    // Defensive: sets compared equal above means this should not happen.
    throw new ConfigError(
      `surfaceHash drift without set drift (manifest ${manifest.surfaceHash}, ` +
        `source ${sourceHash})`,
    );
  }

  console.log(
    `v1 freeze OK: entity=${surface.counts.v1SketchEntityKinds} ` +
      `constraint=${surface.counts.v1SketchConstraintKinds} ` +
      `featureOps=${surface.counts.v1FeatureOpKinds} ` +
      `featureTypes=${surface.counts.v1FeatureTypes} ` +
      `rpc=${surface.counts.v1RpcMethods}(+${surface.v2RpcMethodCount} v2/additive) ` +
      `ribbon=${surface.counts.v1RibbonMainToolIds}+${surface.counts.v1RibbonVariantToolIds} ` +
      `(v2-only ${surface.observed.v2OnlyRibbonToolIds.length}) ` +
      `tools=${surface.counts.v1RegisteredToolIds} ` +
      `(gated ${surface.observed.gatedRegisteredToolIds.length}) ` +
      `surface ${manifest.surfaceHash.slice(0, 19)}...`,
  );
  return 0;
}

function printHelp() {
  console.log(`Usage:
  node scripts/check-v1-freeze.mjs [--manifest <file>] [--root <dir>]
  node scripts/check-v1-freeze.mjs --update [--manifest <file>] [--root <dir>]

C0 mechanical v1 freeze guard (cutover C0; C5 readiness B0-11).

Frozen v1 surfaces:
  - SketchEntityDto kind literals (5 in v1)
  - SketchConstraintDto.kind literals
  - FeatureOp kind literals
  - LubanFeatureType literals
  - LubanFeatureRpcInterface instance methods minus the manifest's
    classification.v2AdditiveRpcMethods
  - SKETCH_RIBBON_TOOLS main/variant ids minus entries whose capability is in
    classification.v2OnlyRibbonCapabilities (e.g. sketchConic/sketchNormal)
  - unconditionally registered web sketch toolIds (IModelApp.tools.register);
    conditionally registered (gated/default-off) tools are observed only

Hash recipe: ${HASH_NORMALIZATION} (sorted sets, fixed key order). Comments and
formatting do not matter; set membership does. Manifest counts are validated
against the set lengths.

Exit codes: 0 = frozen v1 surface matches, 1 = drift, 2 = usage/configuration
error (missing/invalid manifest or source, unparseable frozen construct,
TypeScript parser unavailable).

Intentional change: reviewed C0/cutover change only, then run --update and ship
the manifest in the same PR. --update never runs in CI. This gate does not claim
C0 exit, does not change product behavior, and is not CCB/Gate evidence.`);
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
    console.error(`v1-freeze: invalid arguments${code}`);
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
      console.error(`v1-freeze: ${error.message}`);
      return 2;
    }
    console.error(
      `v1-freeze: unexpected error (${error?.name ?? 'Error'})`,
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
