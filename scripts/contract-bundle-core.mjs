/**
 * Shared implementation for the public contract bundle (T1-A Phase 0).
 *
 * The bundle is a machine-readable snapshot of the public contract train:
 * shared package semver, Feature RPC / legacy RPC interfaceVersion values and
 * source hashes, IPC interfaceVersion/channel, the additive modeling freeze
 * hash, and hashes of the capability/schema manifests. It is generated from
 * repository sources only; no network, npm registry, docker, gh, or native
 * toolchain access.
 *
 * The generator refuses to run when a freeze manifest disagrees with source.
 * The checker recomputes every fact from source and fails closed on drift,
 * missing/invalid fields, and unknown higher bundle format versions.
 */

import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { isAbsolute, relative, resolve } from 'node:path';
import {
  loadTypeScript as loadContractTypeScript,
  computeContract,
} from './check-contract-freeze.mjs';
import {
  loadTypeScript as loadModelingTypeScript,
  discoverModelingModules,
  computeSurfaceHash,
} from './check-modeling-freeze.mjs';

export const BUNDLE_SCHEMA_VERSION = 1;
export const BUNDLE_VERSION = 'contract-bundle/1';
export const SUPPORTED_MODELING_CONTRACT = 'modeling-contract/1';
export const SUPPORTED_LEDGER_SCHEMA_VERSION = 1;

export const DEFAULT_BUNDLE_PATH = 'docs/contracts/contract-bundle.json';
export const FEATURE_RPC_INTERFACE = 'LubanFeatureRpcInterface';
export const LEGACY_RPC_INTERFACE = 'LubanRpcInterface';
export const IPC_INTERFACE = 'LubanIpcInterface';

export const SHARED_PACKAGE_REL = 'luban-cad/packages/shared/package.json';
export const FEATURE_RPC_REL =
  'luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts';
export const LEGACY_RPC_REL =
  'luban-cad/packages/shared/src/rpc/LubanRpcInterface.ts';
export const IPC_SOURCE_REL =
  'luban-cad/packages/shared/src/LubanIpcInterface.ts';
export const CONTRACT_FREEZE_REL = 'docs/architecture/contract-freeze.json';
export const MODELING_FREEZE_REL =
  'docs/architecture/modeling-contract-freeze.json';
export const CAPABILITY_LEDGER_REL = 'docs/parity/capability-ledger.json';
export const REGISTRY_SCHEMA_REL =
  'docs/parity/part-studio-interface-registry.schema.json';

const SEMVER_RE = /^\d+\.\d+\.\d+$/;
const HASH_RE = /^sha256:[0-9a-f]{64}$/;
const BARE_HASH_RE = /^[0-9a-f]{64}$/;
const COMMIT_RE = /^[0-9a-f]{40}$/;
const ISO_RE =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/;

const BUNDLE_KEYS = [
  '$schema',
  'schemaVersion',
  'bundleVersion',
  'generatedAt',
  'generator',
  'source',
  'shared',
  'rpc',
  'ipc',
  'modeling',
  'manifests',
];
const SOURCE_KEYS = ['commit', 'commitTime', 'dirty', 'dirtyEntryCount'];
const SHARED_KEYS = ['package', 'version'];
const RPC_KEYS = ['interface', 'version', 'sourceHash', 'legacy'];
const LEGACY_KEYS = ['interface', 'version', 'sourceHash'];
const IPC_KEYS = ['interface', 'version', 'channel'];
const MODELING_KEYS = [
  'contractVersion',
  'entry',
  'modules',
  'moduleCount',
  'sourceHash',
];
const MANIFESTS_KEYS = [
  'contractFreeze',
  'modelingFreeze',
  'capabilityLedger',
  'interfaceRegistrySchema',
];
const MANIFEST_FILE_KEYS = ['path', 'fileSha256'];
const LEDGER_KEYS = [
  'path',
  'fileSha256',
  'declaredSourceHash',
  'counts',
];
const COUNTS_KEYS = ['total', 'byStatus'];

export class ConfigError extends Error {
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

function requireVersion(value, path, errors) {
  const text = requireString(value, path, errors);
  if (text !== undefined && !SEMVER_RE.test(text)) {
    errors.push(`${path}: must be MAJOR.MINOR.PATCH`);
  }
  return text;
}

function requireHash(value, path, errors) {
  const text = requireString(value, path, errors);
  if (text !== undefined && !HASH_RE.test(text)) {
    errors.push(`${path}: must be "sha256:<64 lowercase hex>"`);
  }
  return text;
}

function requireInteger(value, path, errors, minimum = 0) {
  if (value === undefined) {
    errors.push(`${path}: required`);
    return undefined;
  }
  if (!Number.isInteger(value) || value < minimum) {
    errors.push(`${path}: must be an integer >= ${minimum}`);
    return undefined;
  }
  return value;
}

function requireRelativePath(value, path, errors) {
  const text = requireString(value, path, errors);
  if (text === undefined) return undefined;
  if (
    isAbsolute(text) ||
    text.includes('\\') ||
    text.split('/').includes('..')
  ) {
    errors.push(
      `${path}: must be a repository-relative POSIX path without ".."`,
    );
    return undefined;
  }
  return text;
}

function validateManifestFile(value, path, errors) {
  if (!isPlainObject(value)) {
    errors.push(`${path}: must be an object`);
    return;
  }
  checkKeys(value, MANIFEST_FILE_KEYS, path, errors);
  requireRelativePath(value.path, `${path}.path`, errors);
  requireHash(value.fileSha256, `${path}.fileSha256`, errors);
}

/**
 * Validate the bundle's structure (not its current hash values). Returns a
 * list of human-readable errors; an empty list means the bundle is usable.
 * Unsupported higher `schemaVersion` values are reported as errors so callers
 * fail closed instead of guessing at an unknown format.
 */
export function validateContractBundle(value) {
  const errors = [];
  if (!isPlainObject(value)) return ['bundle: must be a JSON object'];

  checkKeys(value, BUNDLE_KEYS, 'bundle', errors);

  if (value.schemaVersion !== BUNDLE_SCHEMA_VERSION) {
    const seen = JSON.stringify(value.schemaVersion);
    errors.push(
      `schemaVersion: unsupported contract bundle schemaVersion ${seen}` +
        ` (this checker supports ${BUNDLE_SCHEMA_VERSION}); fail-closed`,
    );
  }
  if (value.bundleVersion !== BUNDLE_VERSION) {
    errors.push(
      `bundleVersion: unsupported ${JSON.stringify(value.bundleVersion)}` +
        ` (this checker supports "${BUNDLE_VERSION}"); fail-closed`,
    );
  }
  if (value.$schema !== undefined && typeof value.$schema !== 'string') {
    errors.push('$schema: must be a string');
  }

  const generatedAt = requireString(
    value.generatedAt,
    'generatedAt',
    errors,
  );
  if (
    generatedAt !== undefined &&
    (!ISO_RE.test(generatedAt) || Number.isNaN(Date.parse(generatedAt)))
  ) {
    errors.push('generatedAt: must be an ISO-8601 date-time');
  }
  requireString(value.generator, 'generator', errors);

  if (!isPlainObject(value.source)) {
    errors.push('source: must be an object');
  } else {
    checkKeys(value.source, SOURCE_KEYS, 'source', errors);
    const commit = requireString(value.source.commit, 'source.commit', errors);
    if (commit !== undefined && !COMMIT_RE.test(commit)) {
      errors.push('source.commit: must be a 40-character lowercase hex sha');
    }
    if (
      value.source.commitTime !== undefined &&
      (typeof value.source.commitTime !== 'string' ||
        Number.isNaN(Date.parse(value.source.commitTime)))
    ) {
      errors.push('source.commitTime: must be an ISO-8601 date-time');
    }
    if (typeof value.source.dirty !== 'boolean') {
      errors.push('source.dirty: must be a boolean');
    }
    requireInteger(
      value.source.dirtyEntryCount,
      'source.dirtyEntryCount',
      errors,
    );
  }

  if (!isPlainObject(value.shared)) {
    errors.push('shared: must be an object');
  } else {
    checkKeys(value.shared, SHARED_KEYS, 'shared', errors);
    requireString(value.shared.package, 'shared.package', errors);
    requireVersion(value.shared.version, 'shared.version', errors);
  }

  if (!isPlainObject(value.rpc)) {
    errors.push('rpc: must be an object');
  } else {
    checkKeys(value.rpc, RPC_KEYS, 'rpc', errors);
    const rpcInterface = requireString(
      value.rpc.interface,
      'rpc.interface',
      errors,
    );
    if (rpcInterface !== undefined && rpcInterface !== FEATURE_RPC_INTERFACE) {
      errors.push(
        `rpc.interface: must be "${FEATURE_RPC_INTERFACE}" (got "${rpcInterface}")`,
      );
    }
    requireVersion(value.rpc.version, 'rpc.version', errors);
    requireHash(value.rpc.sourceHash, 'rpc.sourceHash', errors);
    if (!isPlainObject(value.rpc.legacy)) {
      errors.push('rpc.legacy: must be an object');
    } else {
      checkKeys(value.rpc.legacy, LEGACY_KEYS, 'rpc.legacy', errors);
      const legacyInterface = requireString(
        value.rpc.legacy.interface,
        'rpc.legacy.interface',
        errors,
      );
      if (
        legacyInterface !== undefined &&
        legacyInterface !== LEGACY_RPC_INTERFACE
      ) {
        errors.push(
          `rpc.legacy.interface: must be "${LEGACY_RPC_INTERFACE}"`,
        );
      }
      requireVersion(
        value.rpc.legacy.version,
        'rpc.legacy.version',
        errors,
      );
      requireHash(
        value.rpc.legacy.sourceHash,
        'rpc.legacy.sourceHash',
        errors,
      );
    }
  }

  if (!isPlainObject(value.ipc)) {
    errors.push('ipc: must be an object');
  } else {
    checkKeys(value.ipc, IPC_KEYS, 'ipc', errors);
    const ipcInterface = requireString(
      value.ipc.interface,
      'ipc.interface',
      errors,
    );
    if (ipcInterface !== undefined && ipcInterface !== IPC_INTERFACE) {
      errors.push(`ipc.interface: must be "${IPC_INTERFACE}"`);
    }
    requireVersion(value.ipc.version, 'ipc.version', errors);
    requireString(value.ipc.channel, 'ipc.channel', errors);
  }

  if (!isPlainObject(value.modeling)) {
    errors.push('modeling: must be an object');
  } else {
    checkKeys(value.modeling, MODELING_KEYS, 'modeling', errors);
    const contractVersion = requireString(
      value.modeling.contractVersion,
      'modeling.contractVersion',
      errors,
    );
    if (
      contractVersion !== undefined &&
      contractVersion !== SUPPORTED_MODELING_CONTRACT
    ) {
      errors.push(
        `modeling.contractVersion: unsupported ` +
          `${JSON.stringify(contractVersion)} (this checker supports ` +
          `"${SUPPORTED_MODELING_CONTRACT}"); fail-closed`,
      );
    }
    requireRelativePath(value.modeling.entry, 'modeling.entry', errors);
    if (!Array.isArray(value.modeling.modules)) {
      errors.push('modeling.modules: must be an array');
    } else {
      const seen = new Set();
      value.modeling.modules.forEach((modulePath, index) => {
        const checked = requireRelativePath(
          modulePath,
          `modeling.modules[${index}]`,
          errors,
        );
        if (checked === undefined) return;
        if (seen.has(checked)) {
          errors.push(
            `modeling.modules[${index}]: duplicate module path: ${checked}`,
          );
        }
        seen.add(checked);
      });
    }
    const moduleCount = requireInteger(
      value.modeling.moduleCount,
      'modeling.moduleCount',
      errors,
    );
    if (
      moduleCount !== undefined &&
      Array.isArray(value.modeling.modules) &&
      moduleCount !== value.modeling.modules.length
    ) {
      errors.push(
        `modeling.moduleCount: ${moduleCount} does not match ` +
          `modeling.modules length ${value.modeling.modules.length}`,
      );
    }
    requireHash(value.modeling.sourceHash, 'modeling.sourceHash', errors);
  }

  if (!isPlainObject(value.manifests)) {
    errors.push('manifests: must be an object');
  } else {
    checkKeys(value.manifests, MANIFESTS_KEYS, 'manifests', errors);
    for (const key of [
      'contractFreeze',
      'modelingFreeze',
      'interfaceRegistrySchema',
    ]) {
      validateManifestFile(value.manifests[key], `manifests.${key}`, errors);
    }

    const ledger = value.manifests.capabilityLedger;
    if (!isPlainObject(ledger)) {
      errors.push('manifests.capabilityLedger: must be an object');
    } else {
      checkKeys(
        ledger,
        LEDGER_KEYS,
        'manifests.capabilityLedger',
        errors,
      );
      requireRelativePath(
        ledger.path,
        'manifests.capabilityLedger.path',
        errors,
      );
      requireHash(
        ledger.fileSha256,
        'manifests.capabilityLedger.fileSha256',
        errors,
      );
      const declared = requireString(
        ledger.declaredSourceHash,
        'manifests.capabilityLedger.declaredSourceHash',
        errors,
      );
      if (declared !== undefined && !BARE_HASH_RE.test(declared)) {
        errors.push(
          'manifests.capabilityLedger.declaredSourceHash: must be 64 lowercase hex',
        );
      }
      if (!isPlainObject(ledger.counts)) {
        errors.push('manifests.capabilityLedger.counts: must be an object');
      } else {
        checkKeys(
          ledger.counts,
          COUNTS_KEYS,
          'manifests.capabilityLedger.counts',
          errors,
        );
        requireInteger(
          ledger.counts.total,
          'manifests.capabilityLedger.counts.total',
          errors,
        );
        if (!isPlainObject(ledger.counts.byStatus)) {
          errors.push(
            'manifests.capabilityLedger.counts.byStatus: must be an object',
          );
        } else {
          for (const [status, count] of Object.entries(
            ledger.counts.byStatus,
          )) {
            if (!Number.isInteger(count) || count < 0) {
              errors.push(
                `manifests.capabilityLedger.counts.byStatus.${status}: must be an integer >= 0`,
              );
            }
          }
        }
      }
    }
  }

  return errors;
}

function resolveWithinRoot(root, relativePath) {
  const absolute = resolve(root, relativePath);
  const rel = relative(root, absolute);
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) {
    throw new ConfigError(
      `path escapes the repository root: ${relativePath}`,
    );
  }
  return absolute;
}

function readFileEnvelope(root, relativePath, label) {
  const absolute = resolveWithinRoot(root, relativePath);
  let buffer;
  try {
    buffer = readFileSync(absolute);
  } catch {
    throw new ConfigError(`cannot read ${label}: ${relativePath}`);
  }
  return {
    absolute,
    buffer,
    text: buffer.toString('utf8'),
    fileSha256: `sha256:${createHash('sha256').update(buffer).digest('hex')}`,
  };
}

export function readJsonAt(root, relativePath, label) {
  const envelope = readFileEnvelope(root, relativePath, label);
  try {
    return { ...envelope, value: JSON.parse(envelope.text) };
  } catch {
    // Do not echo parser messages: they can include input content.
    throw new ConfigError(`${label} is not valid JSON: ${relativePath}`);
  }
}

function readStringConstant(ts, sourceFile, name, label) {
  for (const statement of sourceFile.statements) {
    if (!ts.isVariableStatement(statement)) continue;
    const hasExport =
      statement.modifiers?.some(
        (modifier) => modifier.kind === ts.SyntaxKind.ExportKeyword,
      ) ?? false;
    if (!hasExport) continue;
    for (const declaration of statement.declarationList.declarations) {
      if (!ts.isIdentifier(declaration.name)) continue;
      if (declaration.name.text !== name) continue;
      if (
        declaration.initializer !== undefined &&
        ts.isStringLiteral(declaration.initializer)
      ) {
        return declaration.initializer.text;
      }
    }
  }
  throw new ConfigError(
    `${label}: missing exported string constant ${name}`,
  );
}

function readCapabilityLedger(root) {
  const ledger = readJsonAt(root, CAPABILITY_LEDGER_REL, 'capability ledger');
  if (!isPlainObject(ledger.value)) {
    throw new ConfigError('capability ledger: must be a JSON object');
  }
  if (
    ledger.value.schemaVersion !== SUPPORTED_LEDGER_SCHEMA_VERSION
  ) {
    throw new ConfigError(
      `capability ledger schemaVersion: unsupported ` +
        `${JSON.stringify(ledger.value.schemaVersion)} ` +
        `(this tool supports ${SUPPORTED_LEDGER_SCHEMA_VERSION}); fail-closed`,
    );
  }
  if (
    typeof ledger.value.sourceHash !== 'string' ||
    !BARE_HASH_RE.test(ledger.value.sourceHash)
  ) {
    throw new ConfigError(
      'capability ledger sourceHash: must be 64 lowercase hex',
    );
  }
  if (!isPlainObject(ledger.value.counts)) {
    throw new ConfigError('capability ledger counts: must be an object');
  }
  if (!Number.isInteger(ledger.value.counts.total)) {
    throw new ConfigError(
      'capability ledger counts.total: must be an integer',
    );
  }
  if (!isPlainObject(ledger.value.counts.byStatus)) {
    throw new ConfigError(
      'capability ledger counts.byStatus: must be an object',
    );
  }
  return {
    path: CAPABILITY_LEDGER_REL,
    fileSha256: ledger.fileSha256,
    declaredSourceHash: ledger.value.sourceHash,
    counts: {
      total: ledger.value.counts.total,
      byStatus: ledger.value.counts.byStatus,
    },
  };
}

function readContractFreeze(root) {
  const manifest = readJsonAt(
    root,
    CONTRACT_FREEZE_REL,
    'contract freeze manifest',
  );
  if (
    !isPlainObject(manifest.value) ||
    !Array.isArray(manifest.value.contracts)
  ) {
    throw new ConfigError(
      'contract freeze manifest: contracts must be an array',
    );
  }
  return manifest;
}

function readModelingFreeze(root) {
  const manifest = readJsonAt(
    root,
    MODELING_FREEZE_REL,
    'modeling freeze manifest',
  );
  if (!isPlainObject(manifest.value)) {
    throw new ConfigError('modeling freeze manifest: must be a JSON object');
  }
  return manifest;
}

/**
 * Recompute every contract fact from repository sources. Throws ConfigError
 * on unreadable/invalid inputs or unsupported higher manifest versions.
 */
export function collectContractFacts(root) {
  const absoluteRoot = resolve(root);
  let ts;
  try {
    ts = loadContractTypeScript(absoluteRoot);
  } catch (error) {
    throw new ConfigError(error?.message ?? 'cannot load TypeScript parser');
  }

  const feature = computeContract(ts, absoluteRoot, {
    source: FEATURE_RPC_REL,
    interfaceName: FEATURE_RPC_INTERFACE,
  });
  const legacy = computeContract(ts, absoluteRoot, {
    source: LEGACY_RPC_REL,
    interfaceName: LEGACY_RPC_INTERFACE,
  });

  const ipcFile = readFileEnvelope(
    absoluteRoot,
    IPC_SOURCE_REL,
    'IPC contract source',
  );
  const ipcSource = ts.createSourceFile(
    ipcFile.absolute,
    ipcFile.text,
    ts.ScriptTarget.Latest,
    /* setParentNodes */ true,
    ts.ScriptKind.TS,
  );
  const ipcVersion = readStringConstant(
    ts,
    ipcSource,
    'LUBAN_IPC_INTERFACE_VERSION',
    IPC_SOURCE_REL,
  );
  const ipcChannel = readStringConstant(
    ts,
    ipcSource,
    'lubanIpcChannel',
    IPC_SOURCE_REL,
  );
  if (!SEMVER_RE.test(ipcVersion)) {
    throw new ConfigError(
      `${IPC_SOURCE_REL}: LUBAN_IPC_INTERFACE_VERSION must be MAJOR.MINOR.PATCH`,
    );
  }

  const sharedPackage = readJsonAt(
    absoluteRoot,
    SHARED_PACKAGE_REL,
    'shared package.json',
  );
  if (!isPlainObject(sharedPackage.value)) {
    throw new ConfigError('shared package.json: must be a JSON object');
  }
  if (typeof sharedPackage.value.name !== 'string') {
    throw new ConfigError('shared package.json: name must be a string');
  }
  if (typeof sharedPackage.value.version !== 'string') {
    throw new ConfigError('shared package.json: version must be a string');
  }

  const contractFreeze = readContractFreeze(absoluteRoot);
  const modelingFreeze = readModelingFreeze(absoluteRoot);
  if (typeof modelingFreeze.value.entry !== 'string') {
    throw new ConfigError('modeling freeze manifest: entry must be a string');
  }
  if (typeof modelingFreeze.value.contractVersion !== 'string') {
    throw new ConfigError(
      'modeling freeze manifest: contractVersion must be a string',
    );
  }
  if (modelingFreeze.value.contractVersion !== SUPPORTED_MODELING_CONTRACT) {
    throw new ConfigError(
      `modeling freeze contractVersion: unsupported ` +
        `${JSON.stringify(modelingFreeze.value.contractVersion)} ` +
        `(this tool supports "${SUPPORTED_MODELING_CONTRACT}"); fail-closed`,
    );
  }

  let modelingTs;
  try {
    modelingTs = loadModelingTypeScript(absoluteRoot);
  } catch (error) {
    throw new ConfigError(error?.message ?? 'cannot load TypeScript parser');
  }
  const modules = discoverModelingModules(
    modelingTs,
    absoluteRoot,
    modelingFreeze.value.entry,
  );
  const modelingHash = computeSurfaceHash(
    modelingTs,
    absoluteRoot,
    modelingFreeze.value.entry,
    modules,
  );

  const capabilityLedger = readCapabilityLedger(absoluteRoot);
  const registrySchema = readFileEnvelope(
    absoluteRoot,
    REGISTRY_SCHEMA_REL,
    'Part Studio interface registry schema',
  );
  try {
    JSON.parse(registrySchema.text);
  } catch {
    throw new ConfigError(
      `Part Studio interface registry schema is not valid JSON: ${REGISTRY_SCHEMA_REL}`,
    );
  }

  return {
    shared: {
      package: sharedPackage.value.name,
      version: sharedPackage.value.version,
    },
    rpc: {
      interface: FEATURE_RPC_INTERFACE,
      version: feature.interfaceVersion,
      sourceHash: feature.sourceHash,
      legacy: {
        interface: LEGACY_RPC_INTERFACE,
        version: legacy.interfaceVersion,
        sourceHash: legacy.sourceHash,
      },
    },
    ipc: {
      interface: IPC_INTERFACE,
      version: ipcVersion,
      channel: ipcChannel,
    },
    modeling: {
      contractVersion: modelingFreeze.value.contractVersion,
      entry: modelingFreeze.value.entry,
      modules,
      moduleCount: modules.length,
      sourceHash: modelingHash,
    },
    manifests: {
      contractFreeze: {
        path: CONTRACT_FREEZE_REL,
        fileSha256: contractFreeze.fileSha256,
      },
      modelingFreeze: {
        path: MODELING_FREEZE_REL,
        fileSha256: modelingFreeze.fileSha256,
      },
      capabilityLedger,
      interfaceRegistrySchema: {
        path: REGISTRY_SCHEMA_REL,
        fileSha256: registrySchema.fileSha256,
      },
    },
    // Kept out of the serialized bundle: used by the generator to prove the
    // freeze manifests are current before writing anything.
    freezeDeclarations: {
      contracts: contractFreeze.value.contracts,
      modeling: modelingFreeze.value,
    },
  };
}

/**
 * Build the serialized bundle. `source` must be a real provenance block:
 * commit/time from git (or explicit CLI values) and the dirty state.
 */
export function buildContractBundle(facts, { generatedAt, source }) {
  return {
    $schema: './contract-bundle.schema.json',
    schemaVersion: BUNDLE_SCHEMA_VERSION,
    bundleVersion: BUNDLE_VERSION,
    generatedAt,
    generator: 'scripts/generate-contract-bundle.mjs',
    source,
    shared: facts.shared,
    rpc: facts.rpc,
    ipc: facts.ipc,
    modeling: facts.modeling,
    manifests: facts.manifests,
  };
}

function freezeContract(declarations, interfaceName) {
  const matches = declarations.filter(
    (contract) =>
      isPlainObject(contract) && contract.interfaceName === interfaceName,
  );
  if (matches.length !== 1) {
    throw new ConfigError(
      `contract freeze manifest must contain exactly one ${interfaceName} ` +
        `contract (found ${matches.length})`,
    );
  }
  return matches[0];
}

/**
 * Fail closed when a freeze manifest disagrees with source. Returns an array
 * of actionable messages (empty means the manifests are current).
 */
export function freezeDriftMessages(facts) {
  const messages = [];
  const declarations = facts.freezeDeclarations.contracts;

  for (const [label, expected] of [
    ['LubanFeatureRpcInterface', facts.rpc],
    ['LubanRpcInterface', facts.rpc.legacy],
  ]) {
    let contract;
    try {
      contract = freezeContract(declarations, label);
    } catch (error) {
      messages.push(error.message);
      continue;
    }
    if (contract.interfaceVersion !== expected.version) {
      messages.push(
        `${label}.interfaceVersion: freeze manifest ` +
          `${JSON.stringify(contract.interfaceVersion)}, source ` +
          `${JSON.stringify(expected.version)}`,
      );
    }
    if (contract.sourceHash !== expected.sourceHash) {
      messages.push(
        `${label}.sourceHash: freeze manifest ${contract.sourceHash}, ` +
          `source ${expected.sourceHash}`,
      );
    }
  }

  const modeling = facts.freezeDeclarations.modeling;
  if (modeling.entry !== facts.modeling.entry) {
    messages.push(
      `modeling freeze entry: manifest ${JSON.stringify(modeling.entry)}, ` +
        `source ${JSON.stringify(facts.modeling.entry)}`,
    );
  }
  if (modeling.sourceHash !== facts.modeling.sourceHash) {
    messages.push(
      `modeling freeze sourceHash: manifest ${modeling.sourceHash}, ` +
        `source ${facts.modeling.sourceHash}`,
    );
  }
  const declaredModules = Array.isArray(modeling.modules)
    ? [...modeling.modules].sort(compareStrings)
    : null;
  const actualModules = [...facts.modeling.modules].sort(compareStrings);
  if (
    declaredModules === null ||
    JSON.stringify(declaredModules) !== JSON.stringify(actualModules)
  ) {
    messages.push(
      `modeling freeze modules: manifest ${
        declaredModules === null ? 'missing' : declaredModules.length
      }, source graph ${actualModules.length}`,
    );
  }

  return messages;
}

function compareStrings(left, right) {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function describe(value) {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

function compareField(errors, label, bundleValue, actualValue) {
  if (JSON.stringify(bundleValue) !== JSON.stringify(actualValue)) {
    errors.push(
      `${label}: bundle ${describe(bundleValue)}, source ${describe(actualValue)}`,
    );
  }
}

/**
 * Compare a validated bundle against recomputed source facts. Returns drift
 * labels; an empty list means the bundle is current.
 */
export function compareContractBundle(bundle, facts) {
  const errors = [];

  compareField(errors, 'shared.package', bundle.shared.package, facts.shared.package);
  compareField(errors, 'shared.version', bundle.shared.version, facts.shared.version);

  compareField(errors, 'rpc.interface', bundle.rpc.interface, facts.rpc.interface);
  compareField(errors, 'rpc.version', bundle.rpc.version, facts.rpc.version);
  compareField(errors, 'rpc.sourceHash', bundle.rpc.sourceHash, facts.rpc.sourceHash);
  compareField(
    errors,
    'rpc.legacy.interface',
    bundle.rpc.legacy.interface,
    facts.rpc.legacy.interface,
  );
  compareField(
    errors,
    'rpc.legacy.version',
    bundle.rpc.legacy.version,
    facts.rpc.legacy.version,
  );
  compareField(
    errors,
    'rpc.legacy.sourceHash',
    bundle.rpc.legacy.sourceHash,
    facts.rpc.legacy.sourceHash,
  );

  compareField(errors, 'ipc.interface', bundle.ipc.interface, facts.ipc.interface);
  compareField(errors, 'ipc.version', bundle.ipc.version, facts.ipc.version);
  compareField(errors, 'ipc.channel', bundle.ipc.channel, facts.ipc.channel);

  compareField(
    errors,
    'modeling.contractVersion',
    bundle.modeling.contractVersion,
    facts.modeling.contractVersion,
  );
  compareField(errors, 'modeling.entry', bundle.modeling.entry, facts.modeling.entry);
  compareField(
    errors,
    'modeling.modules',
    bundle.modeling.modules,
    facts.modeling.modules,
  );
  compareField(
    errors,
    'modeling.moduleCount',
    bundle.modeling.moduleCount,
    facts.modeling.moduleCount,
  );
  compareField(
    errors,
    'modeling.sourceHash',
    bundle.modeling.sourceHash,
    facts.modeling.sourceHash,
  );

  for (const key of [
    'contractFreeze',
    'modelingFreeze',
    'interfaceRegistrySchema',
  ]) {
    compareField(
      errors,
      `manifests.${key}.path`,
      bundle.manifests[key].path,
      facts.manifests[key].path,
    );
    compareField(
      errors,
      `manifests.${key}.fileSha256`,
      bundle.manifests[key].fileSha256,
      facts.manifests[key].fileSha256,
    );
  }

  compareField(
    errors,
    'manifests.capabilityLedger.path',
    bundle.manifests.capabilityLedger.path,
    facts.manifests.capabilityLedger.path,
  );
  compareField(
    errors,
    'manifests.capabilityLedger.fileSha256',
    bundle.manifests.capabilityLedger.fileSha256,
    facts.manifests.capabilityLedger.fileSha256,
  );
  compareField(
    errors,
    'manifests.capabilityLedger.declaredSourceHash',
    bundle.manifests.capabilityLedger.declaredSourceHash,
    facts.manifests.capabilityLedger.declaredSourceHash,
  );
  compareField(
    errors,
    'manifests.capabilityLedger.counts',
    bundle.manifests.capabilityLedger.counts,
    facts.manifests.capabilityLedger.counts,
  );

  return errors;
}

function runGit(root, args) {
  const result = spawnSync('git', ['-C', root, ...args], {
    encoding: 'utf8',
    windowsHide: true,
  });
  if (result.error || result.status !== 0) return null;
  return result.stdout.trimEnd();
}

/**
 * Read real provenance from git. Returns null when the root is not a git
 * checkout (callers must then supply an explicit source commit).
 */
export function detectSource(root) {
  const commit = runGit(root, ['rev-parse', 'HEAD']);
  if (commit === null || !COMMIT_RE.test(commit)) return null;
  const commitTime = runGit(root, ['show', '-s', '--format=%cI', 'HEAD']);
  const status = runGit(root, ['status', '--porcelain=v1']);
  const shallow = runGit(root, ['rev-parse', '--is-shallow-repository']);
  const dirtyEntries =
    status === null ? [] : status.split('\n').filter((line) => line !== '');
  return {
    commit,
    commitTime:
      commitTime !== null && commitTime !== '' ? commitTime : undefined,
    dirty: dirtyEntries.length > 0,
    dirtyEntryCount: dirtyEntries.length,
    isShallow: shallow === 'true',
    hasGit: true,
  };
}

/**
 * True when `commit` is an ancestor of HEAD in the checkout at `root`.
 * Returns null when ancestry cannot be determined (not a git repo).
 */
export function isAncestorOfHead(root, commit) {
  const result = spawnSync(
    'git',
    ['-C', root, 'merge-base', '--is-ancestor', commit, 'HEAD'],
    { encoding: 'utf8', windowsHide: true },
  );
  if (result.error) return null;
  if (result.status === 0) return true;
  if (result.status === 1) return false;
  return null;
}

/**
 * Read an artifact provenance file and compare its RPC declaration with the
 * source contract. Throws ConfigError for unreadable/invalid artifacts.
 */
export function compareArtifact(artifactPath, facts) {
  let value;
  try {
    value = JSON.parse(readFileSync(artifactPath, 'utf8'));
  } catch {
    throw new ConfigError(
      `cannot read artifact provenance JSON: ${artifactPath}`,
    );
  }
  if (!isPlainObject(value) || !isPlainObject(value.rpc)) {
    throw new ConfigError(
      `artifact provenance has no rpc object: ${artifactPath}`,
    );
  }
  const errors = [];
  if (typeof value.rpc.interface !== 'string') {
    errors.push(
      `rpc.interface: artifact missing interface (${artifactPath})`,
    );
  } else if (value.rpc.interface !== facts.rpc.interface) {
    errors.push(
      `rpc.interface: artifact ${describe(value.rpc.interface)}, ` +
        `source ${describe(facts.rpc.interface)} (${artifactPath})`,
    );
  }
  if (typeof value.rpc.version !== 'string') {
    errors.push(`rpc.version: artifact missing version (${artifactPath})`);
  } else if (value.rpc.version !== facts.rpc.version) {
    errors.push(
      `rpc.version: artifact ${describe(value.rpc.version)}, ` +
        `source ${describe(facts.rpc.version)} (${artifactPath})`,
    );
  }
  return errors;
}
