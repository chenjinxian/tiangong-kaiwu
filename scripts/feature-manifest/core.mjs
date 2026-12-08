/**
 * Feature Manifest shadow core (ADR-MAP-20 S0/S1; owner D-2026-12-07-02).
 *
 * Pure, dependency-free (node:crypto only) implementation of:
 *   - registry semantic row projection and per-row `contractHash`;
 *   - `registryRootHash` over all non-X registry rows (122 today);
 *   - optional `familyXRootHash` over the four X rows;
 *   - `FeatureManifestSet` construction for the 21 executable FeatureTypes;
 *   - frozen-entry filtering (shadow includes all 21; enforce must be 21/21);
 *   - `hashNormalization: feature-manifest-canonical-json/v2` and
 *     `manifestHash = sha256(canonical manifest JSON)`.
 *
 * Hard boundaries (ADR-MAP-20):
 *   - This is SHADOW tooling. It does not register an RPC method, does not
 *     change `LubanFeatureRpcInterface.interfaceVersion`, does not implement
 *     the runtime handshake, and does not enforce anything at runtime.
 *   - The registry remains the authoring source; the manifest set is a
 *     generated projection plus the reviewed executable overlay. Registry
 *     semantics are never hand-written into the overlay.
 *   - Evidence-only fields (`evidenceStatus`, `defaultsEvidence`,
 *     `acceptance.realStackRef`) are excluded from semantic hashes.
 *   - Canonical JSON follows the RFC 8785 rules used by the repository:
 *     UTF-16 code-unit key order, NFC strings, no lone surrogates, finite
 *     numbers only, `-0` -> `0`, optional fields omitted (never `null`).
 *
 * No network, clock, hostname, build path, author, generator version or
 * evidence state enters any hash input.
 */

import { createHash } from "node:crypto";

// =============================================================================
// Constants / vocabulary
// =============================================================================

export const FEATURE_MANIFEST_SCHEMA_VERSION = "0";
export const FEATURE_MANIFEST_HASH_NORMALIZATION =
  "feature-manifest-canonical-json/v2";
export const REGISTRY_ROOT_HASH_NORMALIZATION = "luban-registry-root/v1";
export const REGISTRY_ROW_CONTRACT_HASH_NORMALIZATION =
  "luban-registry-row-contract/v1";
export const FAMILY_X_ROOT_HASH_NORMALIZATION =
  "luban-registry-family-x-root/v1";

export const MANIFEST_MODE_SHADOW = "shadow";
export const MANIFEST_MODE_ENFORCE = "enforce";

/** Expected registry shape while the catalogue is unreconciled (ADR-MAP-20 §5.3). */
export const EXPECTED_NON_X_ROWS = 122;
export const EXPECTED_X_ROWS = 4;
export const EXPECTED_TOTAL_ROWS = EXPECTED_NON_X_ROWS + EXPECTED_X_ROWS;

/**
 * The 21 executable FeatureTypes. Alphabetical here; entries are emitted in
 * this order (ADR-MAP-20 §5.1.2). `scripts/feature-manifest/*.test.mjs`
 * asserts equality with `LubanFeatureType` and `opDsl.FEATURE_TYPES`.
 */
export const SUPPORTED_FEATURE_TYPES = Object.freeze([
  "booleanAdd",
  "booleanBodies",
  "booleanSubtract",
  "chamfer",
  "cPlane",
  "draft",
  "extrude",
  "faceExtrude",
  "featureMirror",
  "featurePattern",
  "fillet",
  "hole",
  "loft",
  "mirror",
  "moveFace",
  "pattern",
  "revolve",
  "shell",
  "splitPart",
  "sweep",
  "transform",
]);

const RIBBON_GROUPS = new Set([
  "selection",
  "sketch",
  "create",
  "shape",
  "pattern",
  "combine",
  "directEdit",
  "reference",
  "frames",
  "sheetMetal",
  "custom",
]);

const HASH_RE = /^sha256:[0-9a-f]{64}$/;
const SEMVER_RE =
  /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
/**
 * Existing web command/capability keys are camelCase (`splitPart`, `cPlane`,
 * `booleanAdd`). FEATURE-MANIFEST-V0 §5.6 proposed a lowercase-only pattern
 * that conflicts with the live vocabulary; shadow mode accepts both and the
 * conflict is reported for the S0/ARB command-id decision.
 */
const COMMAND_ID_RE = /^[A-Za-z][A-Za-z0-9-]*(\.[A-Za-z][A-Za-z0-9-]*)*$/;
const PORT_ID_RE = /^[a-z][A-Za-z0-9]{0,31}$/;
const I18N_KEY_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const PARAM_KEY_RE = /^[A-Za-z_][A-Za-z0-9_.\[\]]*$/;

const TOOL_SPEC_KEYS = new Set([
  "commandId",
  "toolId",
  "ribbonGroup",
  "iconKey",
]);
const AI_SPEC_KEYS = new Set([
  "toolName",
  "descriptionKey",
  "dslEligible",
  "exampleOps",
]);
const I18N_KEY_KEYS = new Set(["label", "description"]);
const CAPABILITY_KEYS = new Set(["key", "featureFlag"]);

const OVERLAY_KEYS = new Set([
  "interfaceIds",
  "frozen",
  "toolSpec",
  "aiSpec",
  "i18nKey",
  "outputs",
  "risk",
  "hitl",
  "preview",
  "evaluatorKey",
  "tests",
  "capability",
]);
const OVERLAY_REGISTRY_OVERLAP_KEYS = new Set([
  "paramsSchema",
  "formSchema",
  "inputs",
  "structuralKeys",
  "fieldMetadata",
  "acceptance",
  "defaultsEvidence",
  "onshapeSemantics",
  "migration",
  "paramsVersion",
  "registryVersion",
  "contractHash",
]);

const INPUT_ROLES = new Set([
  "target",
  "tool",
  "profile",
  "path",
  "source",
  "plane",
  "sketch",
  "body",
  "port",
  "ref",
]);
const INPUT_TYPES = new Set([
  "body",
  "sheet",
  "curve",
  "plane",
  "point",
  "edge",
  "face",
  "profile",
  "feature",
  "sketch",
]);
const INPUT_SOURCES = new Set([
  "feature",
  "sketch",
  "body",
  "port",
  "ref",
  "param",
  "none",
]);
const OUTPUT_KINDS = new Set(["body", "sheet", "curve", "plane"]);
const TEST_LEVELS = new Set(["L1", "L2", "L3", "L4"]);
const TEST_KINDS = new Set([
  "unit",
  "contract",
  "dsl",
  "standaloneDb",
  "e2e",
  "negative",
]);
const STRUCTURAL_KINDS = new Set([
  "body",
  "feature",
  "sketch",
  "topology",
  "plane",
  "booleanTarget",
  "booleanTool",
  "profile",
  "path",
]);

// =============================================================================
// Errors
// =============================================================================

export class ManifestError extends Error {
  constructor(code, message, details) {
    super(message);
    this.name = "ManifestError";
    this.code = code;
    this.details = details;
  }
}

function fail(code, message, details) {
  throw new ManifestError(code, message, details);
}

// =============================================================================
// Canonical JSON (RFC 8785-oriented, repository normalization v2)
// =============================================================================

function compareUtf16CodeUnits(left, right) {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function normalizeString(value, path) {
  const text = value.normalize("NFC");
  if (typeof text.isWellFormed === "function" && !text.isWellFormed()) {
    fail(
      "manifest/lone-surrogate",
      `lone surrogate in string at ${formatPath(path)}`,
    );
  }
  return text;
}

function formatPath(path) {
  if (!path || path.length === 0) return "$";
  let out = "$";
  for (const segment of path) {
    if (typeof segment === "number") out += `[${segment}]`;
    else out += `.${segment}`;
  }
  return out;
}

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/**
 * Serialize a JSON value to canonical bytes (returned as a JS string; callers
 * hash its UTF-8 encoding). Optional object properties with `undefined` are
 * omitted; `null` is rejected as an optional representation because
 * ADR-MAP-20 §5.1(3) requires omission rather than `null`.
 */
export function canonicalJson(value) {
  return serializeCanonical(value, []);
}

function serializeCanonical(value, path) {
  if (value === null) {
    return "null";
  }
  const type = typeof value;
  if (type === "boolean") return value ? "true" : "false";
  if (type === "number") {
    if (!Number.isFinite(value)) {
      fail(
        "manifest/non-finite-number",
        `non-finite number at ${formatPath(path)}`,
      );
    }
    if (Object.is(value, -0)) return "0";
    return JSON.stringify(value);
  }
  if (type === "string") {
    return JSON.stringify(normalizeString(value, path));
  }
  if (Array.isArray(value)) {
    const parts = [];
    for (let index = 0; index < value.length; index += 1) {
      const item = value[index];
      if (item === undefined) {
        fail(
          "manifest/undefined-array-item",
          `undefined array item at ${formatPath([...path, index])}`,
        );
      }
      parts.push(serializeCanonical(item, [...path, index]));
    }
    return `[${parts.join(",")}]`;
  }
  if (isPlainObject(value)) {
    const keys = Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort(compareUtf16CodeUnits);
    const parts = [];
    for (const key of keys) {
      const normalizedKey = normalizeString(key, [...path, key]);
      parts.push(
        `${JSON.stringify(normalizedKey)}:${serializeCanonical(value[key], [
          ...path,
          key,
        ])}`,
      );
    }
    return `{${parts.join(",")}}`;
  }
  fail(
    "manifest/unsupported-value",
    `unsupported ${type} value at ${formatPath(path)}`,
  );
  return undefined;
}

export function sha256Hex(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function formatHash(hex) {
  return `sha256:${hex}`;
}

export function hashCanonical(value, prefix = "") {
  return formatHash(sha256Hex(prefix + canonicalJson(value)));
}

export function isManifestHash(value) {
  return typeof value === "string" && HASH_RE.test(value);
}

export function isSemver(value) {
  return typeof value === "string" && SEMVER_RE.test(value);
}

// =============================================================================
// Generic validation helpers
// =============================================================================

function requireObject(value, label) {
  if (!isPlainObject(value)) {
    fail("manifest/invalid-input", `${label} must be an object`, { label });
  }
  return value;
}

function requireString(value, label) {
  if (typeof value !== "string" || value.length === 0) {
    fail("manifest/invalid-input", `${label} must be a non-empty string`, {
      label,
    });
  }
  return value;
}

function requireSemver(value, label) {
  requireString(value, label);
  if (!SEMVER_RE.test(value)) {
    fail("manifest/invalid-input", `${label} must be a SemVer string`, {
      label,
      value,
    });
  }
  return value;
}

function requireHash(value, label) {
  requireString(value, label);
  if (!HASH_RE.test(value)) {
    fail(
      "manifest/invalid-input",
      `${label} must be "sha256:<64 lowercase hex>"`,
      { label, value },
    );
  }
  return value;
}

function requireInteger(value, label, minimum = 0) {
  if (!Number.isInteger(value) || value < minimum) {
    fail(
      "manifest/invalid-input",
      `${label} must be an integer >= ${minimum}`,
      { label, value },
    );
  }
  return value;
}

function omitUndefined(object) {
  const result = {};
  for (const [key, value] of Object.entries(object)) {
    if (value !== undefined) result[key] = value;
  }
  return result;
}

function deepClone(value) {
  return JSON.parse(JSON.stringify(value));
}

function sortedStrings(values) {
  return [...values].sort(compareUtf16CodeUnits);
}

// =============================================================================
// Registry contract hashes
// =============================================================================

/**
 * Semantic row projection for per-row `contractHash`.
 *
 * Excluded: `name`/`onshapeSemantics` (localized/prose), `evidenceStatus`,
 * `defaultsEvidence`, `acceptance.realStackRef` (evidence), the stored
 * `contractHash` itself, `blockedFields` and `migrationTargets` (they enter
 * the registry root projection, not the row contract).
 */
export function registryRowContractProjection(row) {
  requireObject(row, "registry row");
  const required = [
    "interfaceId",
    "family",
    "availability",
    "paramsVersion",
    "acceptance",
    "migration",
  ];
  for (const key of required) {
    if (row[key] === undefined) {
      fail(
        "manifest/invalid-registry-row",
        `registry row ${row.interfaceId ?? "?"} is missing ${key}`,
      );
    }
  }
  const acceptance = requireObject(row.acceptance, "row.acceptance");
  const migration = requireObject(row.migration, "row.migration");
  return omitUndefined({
    interfaceId: row.interfaceId,
    family: row.family,
    variant: row.variant,
    availability: sortedStrings(row.availability),
    targetDto: row.targetDto,
    paramsVersion: row.paramsVersion,
    definitionVersion: row.definitionVersion,
    ports: row.ports ?? [],
    fieldMetadata: row.fieldMetadata,
    acceptance: {
      normal: acceptance.normal ?? [],
      boundary: acceptance.boundary ?? [],
      failure: acceptance.failure ?? [],
    },
    // Migration source/targets are semantic; free-form notes often carry
    // NR/evidence prose and are excluded to keep evidence-only edits out of
    // the contract hash (ADR-MAP-20 §5.3).
    migration: { fromLegacy: migration.fromLegacy },
  });
}

export function computeRegistryRowContractHash(row) {
  const projection = registryRowContractProjection(row);
  return hashCanonical(
    projection,
    `${REGISTRY_ROW_CONTRACT_HASH_NORMALIZATION}\n`,
  );
}

export function registryRootProjectionRows(registry) {
  requireObject(registry, "registry");
  if (!Array.isArray(registry.interfaces)) {
    fail("manifest/invalid-registry", "registry.interfaces must be an array");
  }
  return registry.interfaces
    .filter((row) => row.family !== "X")
    .map((row) =>
      omitUndefined({
        interfaceId: row.interfaceId,
        family: row.family,
        paramsVersion: row.paramsVersion,
        availability: sortedStrings(row.availability),
        targetDto: row.targetDto,
        contractHash: computeRegistryRowContractHash(row),
        blockedFields: row.blockedFields,
        migrationTargets: row.migrationTargets,
      }),
    )
    .sort((left, right) =>
      compareUtf16CodeUnits(left.interfaceId, right.interfaceId),
    );
}

/**
 * `sha256("luban-registry-root/v1" + canonicalJson({schemaVersion,
 * registryVersion, rows}))` per ADR-MAP-20 §5.3 (RT-13). Any semantic change
 * to any of the 122 non-X rows changes this hash.
 */
export function computeRegistryRootHash(registry, options = {}) {
  requireObject(registry, "registry");
  const registryVersion = requireString(
    registry.registryVersion,
    "registry.registryVersion",
  );
  requireSemver(registryVersion, "registry.registryVersion");
  const input = {
    schemaVersion: requireInteger(registry.schemaVersion, "registry.schemaVersion"),
    registryVersion,
    rows: registryRootProjectionRows(registry),
  };
  const prefix =
    options.hashNormalization ?? REGISTRY_ROOT_HASH_NORMALIZATION;
  return hashCanonical(input, prefix);
}

export function familyXRootProjectionRows(registry) {
  requireObject(registry, "registry");
  if (!Array.isArray(registry.interfaces)) {
    fail("manifest/invalid-registry", "registry.interfaces must be an array");
  }
  return registry.interfaces
    .filter((row) => row.family === "X")
    .map((row) =>
      omitUndefined({
        interfaceId: row.interfaceId,
        family: row.family,
        paramsVersion: row.paramsVersion,
        availability: sortedStrings(row.availability),
        targetDto: row.targetDto,
        contractHash: computeRegistryRowContractHash(row),
        blockedFields: row.blockedFields,
        migrationTargets: row.migrationTargets,
      }),
    )
    .sort((left, right) =>
      compareUtf16CodeUnits(left.interfaceId, right.interfaceId),
    );
}

/**
 * Optional X-family root hash. X rows do not participate in the 21-type
 * manifest today; this exists so a future manifest that references an X row
 * can record the reference without inventing a second hash recipe.
 */
export function computeFamilyXRootHash(registry) {
  requireObject(registry, "registry");
  const registryVersion = requireString(
    registry.registryVersion,
    "registry.registryVersion",
  );
  requireSemver(registryVersion, "registry.registryVersion");
  const input = {
    schemaVersion: requireInteger(registry.schemaVersion, "registry.schemaVersion"),
    registryVersion,
    rows: familyXRootProjectionRows(registry),
  };
  return hashCanonical(input, FAMILY_X_ROOT_HASH_NORMALIZATION);
}

/**
 * Return a deep-cloned registry whose rows carry the recomputed
 * `contractHash` at the end of each row (stable JSON key order). When
 * `verifyOnly` is true, stored hashes must already match.
 */
export function materializeRegistryContractHashes(registry, options = {}) {
  requireObject(registry, "registry");
  if (!Array.isArray(registry.interfaces)) {
    fail("manifest/invalid-registry", "registry.interfaces must be an array");
  }
  const verifyOnly = options.verifyOnly === true;
  const rows = registry.interfaces.map((row) => {
    const computed = computeRegistryRowContractHash(row);
    if (verifyOnly) {
      if (row.contractHash === undefined) {
        fail(
          "manifest/registry-contract-hash-missing",
          `${row.interfaceId}: registry row is missing contractHash (run the generator with --update-registry)`,
          { interfaceId: row.interfaceId },
        );
      }
      if (!HASH_RE.test(row.contractHash)) {
        fail(
          "manifest/registry-contract-hash-invalid",
          `${row.interfaceId}: contractHash must be "sha256:<64 lowercase hex>"`,
          { interfaceId: row.interfaceId, contractHash: row.contractHash },
        );
      }
      if (row.contractHash !== computed) {
        fail(
          "manifest/registry-contract-hash-mismatch",
          `${row.interfaceId}: stored contractHash does not match the semantic row projection`,
          {
            interfaceId: row.interfaceId,
            stored: row.contractHash,
            computed,
          },
        );
      }
    }
    const withoutHash = { ...row };
    delete withoutHash.contractHash;
    return { ...withoutHash, contractHash: computed };
  });
  return {
    ...registry,
    interfaces: rows,
  };
}

// =============================================================================
// Registry / overlay validation
// =============================================================================

export function validateRegistryForManifest(registry) {
  requireObject(registry, "registry");
  if (registry.schemaVersion !== 1) {
    fail(
      "manifest/registry-schema-version",
      `registry.schemaVersion must be 1 (got ${registry.schemaVersion})`,
    );
  }
  requireSemver(
    requireString(registry.registryVersion, "registry.registryVersion"),
    "registry.registryVersion",
  );
  if (!Array.isArray(registry.interfaces)) {
    fail("manifest/invalid-registry", "registry.interfaces must be an array");
  }
  const rows = registry.interfaces;
  if (rows.length !== EXPECTED_TOTAL_ROWS) {
    fail(
      "manifest/registry-row-count",
      `registry must contain ${EXPECTED_TOTAL_ROWS} rows (got ${rows.length})`,
    );
  }
  const nonX = rows.filter((row) => row.family !== "X");
  const x = rows.filter((row) => row.family === "X");
  if (nonX.length !== EXPECTED_NON_X_ROWS) {
    fail(
      "manifest/registry-row-count",
      `registry must contain ${EXPECTED_NON_X_ROWS} non-X rows (got ${nonX.length})`,
    );
  }
  if (x.length !== EXPECTED_X_ROWS) {
    fail(
      "manifest/registry-row-count",
      `registry must contain ${EXPECTED_X_ROWS} X rows (got ${x.length})`,
    );
  }
  const seen = new Set();
  for (const row of rows) {
    requireObject(row, "registry row");
    const interfaceId = requireString(
      row.interfaceId,
      "registry row interfaceId",
    );
    if (seen.has(interfaceId)) {
      fail(
        "manifest/registry-row-duplicate",
        `duplicate registry interfaceId: ${interfaceId}`,
        { interfaceId },
      );
    }
    seen.add(interfaceId);
    if (!("paramsVersion" in row)) {
      fail(
        "manifest/invalid-registry-row",
        `${interfaceId}: paramsVersion is required`,
      );
    }
    if (row.contractHash === undefined) {
      fail(
        "manifest/registry-contract-hash-missing",
        `${interfaceId}: registry row is missing contractHash (run the generator with --update-registry)`,
        { interfaceId },
      );
    }
    if (!HASH_RE.test(row.contractHash)) {
      fail(
        "manifest/registry-contract-hash-invalid",
        `${interfaceId}: contractHash must be "sha256:<64 lowercase hex>"`,
        { interfaceId },
      );
    }
    const computed = computeRegistryRowContractHash(row);
    if (row.contractHash !== computed) {
      fail(
        "manifest/registry-contract-hash-mismatch",
        `${interfaceId}: stored contractHash does not match the semantic row projection`,
        { interfaceId, stored: row.contractHash, computed },
      );
    }
  }
  return registry;
}

function checkAllowedKeys(value, allowed, label) {
  for (const key of Object.keys(value)) {
    if (!allowed.has(key)) {
      fail(
        "manifest/invalid-overlay",
        `${label}.${key}: unknown field`,
        { label, key },
      );
    }
  }
}

function validateToolSpec(value, label) {
  const toolSpec = requireObject(value, label);
  checkAllowedKeys(toolSpec, TOOL_SPEC_KEYS, label);
  const commandId = requireString(toolSpec.commandId, `${label}.commandId`);
  if (!COMMAND_ID_RE.test(commandId)) {
    fail(
      "manifest/invalid-overlay",
      `${label}.commandId "${commandId}" is not a supported command id`,
    );
  }
  if (toolSpec.toolId !== undefined) {
    requireString(toolSpec.toolId, `${label}.toolId`);
  }
  if (toolSpec.iconKey !== undefined) {
    requireString(toolSpec.iconKey, `${label}.iconKey`);
  }
  const ribbonGroup = requireString(
    toolSpec.ribbonGroup,
    `${label}.ribbonGroup`,
  );
  if (!RIBBON_GROUPS.has(ribbonGroup)) {
    fail(
      "manifest/invalid-overlay",
      `${label}.ribbonGroup "${ribbonGroup}" is not in the existing ribbon vocabulary`,
    );
  }
  return {
    commandId,
    ...(toolSpec.toolId === undefined ? {} : { toolId: toolSpec.toolId }),
    ribbonGroup,
    ...(toolSpec.iconKey === undefined ? {} : { iconKey: toolSpec.iconKey }),
  };
}

function validateOutputs(value, label) {
  if (!Array.isArray(value) || value.length === 0) {
    fail(
      "manifest/invalid-overlay",
      `${label}.outputs must be a non-empty array`,
    );
  }
  const seen = new Set();
  return value.map((output, index) => {
    const path = `${label}.outputs[${index}]`;
    requireObject(output, path);
    const portId = requireString(output.portId, `${path}.portId`);
    if (!PORT_ID_RE.test(portId)) {
      fail(
        "manifest/invalid-overlay",
        `${path}.portId "${portId}" is not a valid port id`,
      );
    }
    if (seen.has(portId)) {
      fail(
        "manifest/invalid-overlay",
        `${path}.portId "${portId}" is duplicated`,
      );
    }
    seen.add(portId);
    if (!OUTPUT_KINDS.has(output.kind)) {
      fail(
        "manifest/invalid-overlay",
        `${path}.kind "${output.kind}" is not an output kind`,
      );
    }
    if (output.cardinality !== "one" && output.cardinality !== "many") {
      fail(
        "manifest/invalid-overlay",
        `${path}.cardinality must be "one" or "many"`,
      );
    }
    return { portId, kind: output.kind, cardinality: output.cardinality };
  });
}

function validateTests(value, label) {
  if (!Array.isArray(value) || value.length === 0) {
    fail("manifest/invalid-overlay", `${label}.tests must be non-empty`);
  }
  const ids = new Set();
  const tests = value.map((test, index) => {
    const path = `${label}.tests[${index}]`;
    requireObject(test, path);
    const id = requireString(test.id, `${path}.id`);
    if (ids.has(id)) {
      fail("manifest/invalid-overlay", `${path}.id "${id}" is duplicated`);
    }
    ids.add(id);
    if (!TEST_LEVELS.has(test.level)) {
      fail(
        "manifest/invalid-overlay",
        `${path}.level "${test.level}" is not a test level`,
      );
    }
    if (!TEST_KINDS.has(test.kind)) {
      fail(
        "manifest/invalid-overlay",
        `${path}.kind "${test.kind}" is not a test kind`,
      );
    }
    if (typeof test.required !== "boolean") {
      fail("manifest/invalid-overlay", `${path}.required must be boolean`);
    }
    return {
      id,
      level: test.level,
      kind: test.kind,
      required: test.required,
    };
  });
  if (!tests.some((test) => test.kind === "dsl")) {
    fail(
      "manifest/invalid-overlay",
      `${label}.tests must include a dsl round-trip test`,
    );
  }
  if (!tests.some((test) => test.kind === "negative")) {
    fail(
      "manifest/invalid-overlay",
      `${label}.tests must include a negative test`,
    );
  }
  return tests;
}

export function validateOverlay(overlay, registry) {
  requireObject(overlay, "overlay");
  if (overlay.schemaVersion !== FEATURE_MANIFEST_SCHEMA_VERSION) {
    fail(
      "manifest/invalid-overlay",
      `overlay.schemaVersion must be "${FEATURE_MANIFEST_SCHEMA_VERSION}"`,
    );
  }
  requireSemver(
    requireString(overlay.manifestVersion, "overlay.manifestVersion"),
    "overlay.manifestVersion",
  );
  const allowedTopKeys = new Set([
    "schemaVersion",
    "manifestVersion",
    "owner",
    "reviewStatus",
    "types",
    "migrations",
  ]);
  for (const key of Object.keys(overlay)) {
    if (!allowedTopKeys.has(key)) {
      fail(
        "manifest/invalid-overlay",
        `overlay.${key}: unknown top-level field`,
        { key },
      );
    }
  }
  if (overlay.owner !== undefined) {
    requireString(overlay.owner, "overlay.owner");
  }
  if (overlay.reviewStatus !== undefined) {
    requireString(overlay.reviewStatus, "overlay.reviewStatus");
  }
  requireObject(overlay.types, "overlay.types");
  const registryRows = new Map(
    registry.interfaces.map((row) => [row.interfaceId, row]),
  );
  const types = Object.keys(overlay.types).sort(compareUtf16CodeUnits);
  if (types.length !== SUPPORTED_FEATURE_TYPES.length) {
    fail(
      "manifest/overlay-type-count",
      `overlay must define exactly ${SUPPORTED_FEATURE_TYPES.length} types (got ${types.length})`,
      { types },
    );
  }
  for (const type of SUPPORTED_FEATURE_TYPES) {
    if (!Object.prototype.hasOwnProperty.call(overlay.types, type)) {
      fail(
        "manifest/overlay-missing-type",
        `overlay is missing FeatureType "${type}"`,
        { type },
      );
    }
  }
  for (const type of types) {
    if (!SUPPORTED_FEATURE_TYPES.includes(type)) {
      fail(
        "manifest/overlay-unknown-type",
        `overlay defines unknown FeatureType "${type}"`,
        { type },
      );
    }
  }

  const commandIds = new Set();
  const toolNames = new Set();
  const testIds = new Set();
  const normalized = {};
  for (const type of SUPPORTED_FEATURE_TYPES) {
    const entry = requireObject(
      overlay.types[type],
      `overlay.types.${type}`,
    );
    for (const key of Object.keys(entry)) {
      if (OVERLAY_REGISTRY_OVERLAP_KEYS.has(key)) {
        fail(
          "manifest/overlay-registry-overlap",
          `overlay.types.${type}.${key} overlaps registry semantics (double-write is forbidden)`,
          { type, key },
        );
      }
      if (!OVERLAY_KEYS.has(key)) {
        fail(
          "manifest/invalid-overlay",
          `overlay.types.${type}.${key}: unknown overlay field`,
          { type, key },
        );
      }
    }
    if (!Array.isArray(entry.interfaceIds) || entry.interfaceIds.length === 0) {
      fail(
        "manifest/invalid-overlay",
        `overlay.types.${type}.interfaceIds must be a non-empty array`,
      );
    }
    if (typeof entry.frozen !== "boolean") {
      fail(
        "manifest/invalid-overlay",
        `overlay.types.${type}.frozen must be boolean`,
      );
    }
    const interfaceIds = sortedStrings(entry.interfaceIds);
    if (new Set(interfaceIds).size !== interfaceIds.length) {
      fail(
        "manifest/overlay-duplicate-interface",
        `overlay.types.${type}.interfaceIds contains duplicates`,
        { type, interfaceIds },
      );
    }
    for (const interfaceId of interfaceIds) {
      const row = registryRows.get(interfaceId);
      if (row === undefined) {
        fail(
          "manifest/overlay-unknown-interface",
          `overlay.types.${type}.interfaceIds references unknown registry row "${interfaceId}"`,
          { type, interfaceId },
        );
      }
      if (row.family === "X") {
        fail(
          "manifest/overlay-x-interface",
          `overlay.types.${type}.interfaceIds references X-family row "${interfaceId}" (not part of the 21-type executable set)`,
          { type, interfaceId },
        );
      }
    }
    const toolSpec = validateToolSpec(
      entry.toolSpec,
      `overlay.types.${type}.toolSpec`,
    );
    if (commandIds.has(toolSpec.commandId)) {
      fail(
        "manifest/overlay-duplicate-command",
        `duplicate overlay commandId "${toolSpec.commandId}"`,
        { type, commandId: toolSpec.commandId },
      );
    }
    commandIds.add(toolSpec.commandId);

    const aiSpec =
      entry.aiSpec === undefined
        ? {
            toolName: `luban.feature.${type}`,
            descriptionKey: `feature.${type}.description`,
            dslEligible: false,
          }
        : requireObject(entry.aiSpec, `overlay.types.${type}.aiSpec`);
    if (entry.aiSpec !== undefined) {
      checkAllowedKeys(
        aiSpec,
        AI_SPEC_KEYS,
        `overlay.types.${type}.aiSpec`,
      );
    }
    const toolName = requireString(
      aiSpec.toolName,
      `overlay.types.${type}.aiSpec.toolName`,
    );
    if (toolNames.has(toolName)) {
      fail(
        "manifest/overlay-duplicate-ai-tool",
        `duplicate overlay aiSpec.toolName "${toolName}"`,
        { type, toolName },
      );
    }
    toolNames.add(toolName);
    if (typeof aiSpec.dslEligible !== "boolean") {
      fail(
        "manifest/invalid-overlay",
        `overlay.types.${type}.aiSpec.dslEligible must be boolean`,
      );
    }
    if (aiSpec.exampleOps !== undefined) {
      if (
        !Array.isArray(aiSpec.exampleOps) ||
        !aiSpec.exampleOps.every((op) => typeof op === "string")
      ) {
        fail(
          "manifest/invalid-overlay",
          `overlay.types.${type}.aiSpec.exampleOps must be an array of strings`,
        );
      }
    }

    const capability =
      entry.capability === undefined
        ? { key: toolSpec.commandId }
        : requireObject(entry.capability, `overlay.types.${type}.capability`);
    if (entry.capability !== undefined) {
      checkAllowedKeys(
        capability,
        CAPABILITY_KEYS,
        `overlay.types.${type}.capability`,
      );
    }
    if (capability.key !== toolSpec.commandId) {
      fail(
        "manifest/invalid-overlay",
        `overlay.types.${type}.capability.key must equal toolSpec.commandId`,
      );
    }
    if (capability.featureFlag !== undefined) {
      requireString(
        capability.featureFlag,
        `overlay.types.${type}.capability.featureFlag`,
      );
    }

    const i18nKey =
      entry.i18nKey === undefined
        ? {
            label: `feature.${type}.label`,
            description: `feature.${type}.description`,
          }
        : requireObject(entry.i18nKey, `overlay.types.${type}.i18nKey`);
    if (entry.i18nKey !== undefined) {
      checkAllowedKeys(
        i18nKey,
        I18N_KEY_KEYS,
        `overlay.types.${type}.i18nKey`,
      );
    }
    requireString(
      i18nKey.label,
      `overlay.types.${type}.i18nKey.label`,
    );
    if (!I18N_KEY_RE.test(i18nKey.label)) {
      fail(
        "manifest/invalid-overlay",
        `overlay.types.${type}.i18nKey.label is not an i18n key`,
      );
    }
    if (i18nKey.description !== undefined) {
      requireString(
        i18nKey.description,
        `overlay.types.${type}.i18nKey.description`,
      );
      if (!I18N_KEY_RE.test(i18nKey.description)) {
        fail(
          "manifest/invalid-overlay",
          `overlay.types.${type}.i18nKey.description is not an i18n key`,
        );
      }
    }

    const preview = entry.preview ?? "none";
    if (preview !== "none" && preview !== "shadow") {
      fail(
        "manifest/invalid-overlay",
        `overlay.types.${type}.preview must be "none" or "shadow"`,
      );
    }
    const risk = entry.risk ?? "safe";
    if (risk !== "safe" && risk !== "destructive") {
      fail(
        "manifest/invalid-overlay",
        `overlay.types.${type}.risk must be "safe" or "destructive"`,
      );
    }
    const hitl = entry.hitl ?? (risk === "destructive" ? "preview+confirm" : "none");
    if (hitl !== "none" && hitl !== "preview+confirm") {
      fail(
        "manifest/invalid-overlay",
        `overlay.types.${type}.hitl must be "none" or "preview+confirm"`,
      );
    }
    if (risk === "destructive" && hitl !== "preview+confirm") {
      fail(
        "manifest/invalid-overlay",
        `overlay.types.${type}: destructive risk requires hitl="preview+confirm"`,
      );
    }

    const outputs =
      entry.outputs === undefined
        ? type === "cPlane"
          ? [{ portId: "main", kind: "plane", cardinality: "one" }]
          : [{ portId: "main", kind: "body", cardinality: "one" }]
        : validateOutputs(entry.outputs, `overlay.types.${type}`);
    const tests =
      entry.tests === undefined
        ? defaultTests(type)
        : validateTests(entry.tests, `overlay.types.${type}`);
    for (const test of tests) {
      if (testIds.has(test.id)) {
        fail(
          "manifest/overlay-duplicate-test",
          `duplicate overlay test id "${test.id}"`,
        );
      }
      testIds.add(test.id);
    }

    const evaluatorKey =
      entry.evaluatorKey === undefined
        ? `feature.${type}`
        : requireString(
            entry.evaluatorKey,
            `overlay.types.${type}.evaluatorKey`,
          );

    normalized[type] = {
      interfaceIds,
      frozen: entry.frozen,
      toolSpec,
      aiSpec: omitUndefined({
        toolName,
        descriptionKey: requireString(
          aiSpec.descriptionKey ??
            `feature.${type}.description`,
          `overlay.types.${type}.aiSpec.descriptionKey`,
        ),
        dslEligible: aiSpec.dslEligible,
        exampleOps: aiSpec.exampleOps,
      }),
      capability: omitUndefined({
        key: capability.key,
        featureFlag: capability.featureFlag,
      }),
      i18nKey:
        i18nKey.description === undefined
          ? { label: i18nKey.label }
          : { label: i18nKey.label, description: i18nKey.description },
      outputs,
      tests,
      risk,
      hitl,
      preview,
      evaluatorKey,
    };
  }

  const migrations = overlay.migrations ?? [];
  validateMigrations(migrations);

  return {
    schemaVersion: overlay.schemaVersion,
    manifestVersion: overlay.manifestVersion,
    owner: overlay.owner,
    types: normalized,
    migrations,
  };
}

function defaultTests(type) {
  return [
    {
      id: `feature.${type}.dsl-roundtrip`,
      level: "L1",
      kind: "dsl",
      required: true,
    },
    {
      id: `feature.${type}.params-negative`,
      level: "L1",
      kind: "negative",
      required: true,
    },
    {
      id: `feature.${type}.manifest-contract`,
      level: "L1",
      kind: "contract",
      required: true,
    },
  ];
}

function validateMigrations(migrations) {
  if (!Array.isArray(migrations)) {
    fail("manifest/invalid-overlay", "overlay.migrations must be an array");
  }
  const seen = new Set();
  for (const migration of migrations) {
    requireObject(migration, "migration");
    if (!SUPPORTED_FEATURE_TYPES.includes(migration.type)) {
      fail(
        "manifest/invalid-migration",
        `migration type "${migration.type}" is not a FeatureType`,
      );
    }
    requireInteger(migration.from, "migration.from", 1);
    requireInteger(migration.to, "migration.to", 2);
    if (migration.to !== migration.from + 1) {
      fail(
        "manifest/invalid-migration",
        `migration ${migration.type} ${migration.from}->${migration.to}: to must equal from + 1`,
      );
    }
    requireString(migration.key, "migration.key");
    if (typeof migration.reversible !== "boolean") {
      fail("manifest/invalid-migration", "migration.reversible must be boolean");
    }
    requireString(migration.fixtureId, "migration.fixtureId");
    const id = `${migration.type}:${migration.from}->${migration.to}`;
    if (seen.has(id)) {
      fail("manifest/invalid-migration", `duplicate migration ${id}`);
    }
    seen.add(id);
  }
}

// =============================================================================
// Entry materialization
// =============================================================================

function fieldSchema(field) {
  const schema = {};
  switch (field.valueKind) {
    case "number":
    case "quantity":
      schema.type = "number";
      break;
    case "boolean":
      schema.type = "boolean";
      break;
    case "enum":
    case "string":
    case "expression":
      schema.type = "string";
      break;
    case "array":
      schema.type = "array";
      schema.items = {};
      break;
    case "reference":
    case "query":
    case "tolerance":
      schema.type = "object";
      break;
    default:
      fail(
        "manifest/invalid-registry-field",
        `field "${field.name}" has unsupported valueKind "${field.valueKind}"`,
      );
  }
  if (field.default !== undefined) schema.default = field.default;
  if (typeof field.min === "number") {
    if (schema.type === "array") schema.minItems = field.min;
    else schema.minimum = field.min;
  }
  if (typeof field.max === "number") {
    if (schema.type === "array") schema.maxItems = field.max;
    else schema.maximum = field.max;
  }
  return schema;
}

function buildParamsSchema({ type, paramVersion, fields }) {
  const properties = {
    paramsVersion: { type: "integer", const: paramVersion },
  };
  for (const field of fields) {
    if (properties[field.name] !== undefined) {
      fail(
        "manifest/duplicate-param-key",
        `${type}: duplicate param key "${field.name}" in source registry rows`,
        { type, key: field.name },
      );
    }
    properties[field.name] = fieldSchema(field);
  }
  return {
    $id: `urn:lubancad:feature:${type}:params:v${paramVersion}`,
    type: "object",
    properties,
    required: ["paramsVersion"],
    additionalProperties: false,
  };
}

function formKindFor(field) {
  switch (field.valueKind) {
    case "number":
    case "quantity":
      return "number";
    case "boolean":
      return "boolean";
    case "enum":
    case "string":
    case "expression":
      return "string";
    default:
      return undefined;
  }
}

function buildFormSchema({ type, fields }) {
  const formFields = [];
  for (const field of fields) {
    const kind = formKindFor(field);
    if (kind === undefined) continue;
    const labelKey = `feature.${type}.field.${field.name
      .replace(/[^A-Za-z0-9]+/g, ".")
      .replace(/^\.+|\.+$/g, "")}`;
    const formField = {
      name: field.name,
      kind,
      labelKey,
    };
    if (field.unit !== undefined) formField.unit = field.unit;
    if (field.default !== undefined) formField.default = field.default;
    if (typeof field.min === "number") formField.min = field.min;
    if (typeof field.max === "number") formField.max = field.max;
    const group = field.name.split(/[.[]/)[0];
    if (group && group !== field.name) formField.group = group;
    formFields.push(formField);
  }
  if (formFields.length === 0) {
    fail(
      "manifest/empty-form-schema",
      `${type}: registry field metadata produced no form fields`,
      { type },
    );
  }
  return { fields: formFields };
}

function inputRoleAndType(field) {
  const name = field.name;
  const lower = name.toLowerCase();
  if (lower.includes("targets")) return { role: "target", type: "body" };
  if (lower.includes("tools")) return { role: "tool", type: "body" };
  if (lower.includes("profiles") || lower === "profile")
    return { role: "profile", type: "profile" };
  if (lower === "path" || lower.startsWith("path."))
    return { role: "path", type: "curve" };
  if (lower.includes("sketch")) return { role: "sketch", type: "sketch" };
  if (lower.includes("plane") && !lower.includes("startplane"))
    return { role: "plane", type: "plane" };
  if (lower.includes("faces") || lower.includes("edges"))
    return { role: "ref", type: lower.includes("faces") ? "face" : "edge" };
  if (lower.includes("merge")) return { role: "body", type: "body" };
  return { role: "ref", type: "feature" };
}

function isSelectionField(field) {
  return field.inputKind === "selection";
}

function buildInputs({ type, fields }) {
  const inputs = [];
  const seen = new Set();
  for (const field of fields) {
    if (!isSelectionField(field)) continue;
    if (seen.has(field.name)) continue;
    seen.add(field.name);
    const { role, type: inputType } = inputRoleAndType(field);
    inputs.push({
      role,
      type: inputType,
      source: "param",
      paramKey: field.name,
      required: false,
      multiplicity: field.valueKind === "array" ? "many" : "one",
    });
  }
  if (inputs.length === 0) {
    fail(
      "manifest/empty-inputs",
      `${type}: registry field metadata produced no input declarations`,
      { type },
    );
  }
  return inputs;
}

function structuralKindForRole(role) {
  switch (role) {
    case "target":
    case "body":
      return "body";
    case "tool":
      return "booleanTool";
    case "profile":
      return "profile";
    case "path":
      return "path";
    case "sketch":
      return "sketch";
    case "plane":
      return "plane";
    default:
      return "topology";
  }
}

function buildStructuralKeys({ type, inputs }) {
  const keys = [];
  const seen = new Set();
  for (const input of inputs) {
    if (input.source !== "param" || input.paramKey === undefined) continue;
    if (seen.has(input.paramKey)) continue;
    seen.add(input.paramKey);
    keys.push({
      key: input.paramKey,
      kind: structuralKindForRole(input.role),
      readOnlyOnEdit: true,
    });
  }
  if (keys.length === 0) {
    fail(
      "manifest/empty-structural-keys",
      `${type}: registry field metadata produced no structural keys`,
      { type },
    );
  }
  return keys;
}

function sourceContractHashes(interfaceIds, registryRows) {
  const contractHash = {};
  for (const interfaceId of interfaceIds) {
    const row = registryRows.get(interfaceId);
    if (row === undefined) {
      fail(
        "manifest/overlay-unknown-interface",
        `unknown registry row "${interfaceId}"`,
      );
    }
    contractHash[interfaceId] = computeRegistryRowContractHash(row);
  }
  return contractHash;
}

function buildEntry({ type, overlayEntry, registryRows, registryVersion }) {
  const sourceRows = overlayEntry.interfaceIds.map((interfaceId) => {
    const row = registryRows.get(interfaceId);
    if (row === undefined) {
      fail(
        "manifest/overlay-unknown-interface",
        `${type}: unknown registry row "${interfaceId}"`,
      );
    }
    return row;
  });
  const fields = [];
  for (const row of sourceRows) {
    for (const field of row.fieldMetadata ?? []) fields.push(field);
  }
  const rowVersions = sourceRows.map((row) => row.paramsVersion);
  const paramVersion = Math.min(...rowVersions);
  if (!Number.isInteger(paramVersion) || paramVersion < 0) {
    fail(
      "manifest/invalid-registry-row",
      `${type}: source registry rows must declare an integer paramsVersion`,
    );
  }
  const paramsSchema = buildParamsSchema({ type, paramVersion, fields });
  const formSchema = buildFormSchema({ type, fields });
  const inputs = buildInputs({ type, fields });
  const structuralKeys = buildStructuralKeys({ type, inputs });
  return {
    type,
    source: {
      interfaceIds: overlayEntry.interfaceIds,
      contractHash: sourceContractHashes(
        overlayEntry.interfaceIds,
        registryRows,
      ),
      registryVersion,
    },
    paramVersion,
    paramsSchema,
    formSchema,
    inputs,
    outputs: overlayEntry.outputs,
    structuralKeys,
    evaluatorKey: overlayEntry.evaluatorKey,
    preview: overlayEntry.preview,
    risk: overlayEntry.risk,
    hitl: overlayEntry.hitl,
    toolSpec: overlayEntry.toolSpec,
    aiSpec: overlayEntry.aiSpec,
    capability: overlayEntry.capability,
    i18nKey: overlayEntry.i18nKey,
    tests: overlayEntry.tests,
  };
}

function buildSketchManifest(registry) {
  const rows = registry.interfaces
    .filter((row) => (row.availability ?? []).includes("Sketch"))
    .sort((left, right) =>
      compareUtf16CodeUnits(left.interfaceId, right.interfaceId),
    );
  const contractHash = {};
  for (const row of rows) {
    contractHash[row.interfaceId] = computeRegistryRowContractHash(row);
  }
  return {
    status: "not-frozen",
    registryVersion: registry.registryVersion,
    interfaceIds: rows.map((row) => row.interfaceId),
    contractHash,
  };
}

// =============================================================================
// Frozen-entry filter
// =============================================================================

function unresolvedNeedsReviewFor({ entry, registryRows, needsReview }) {
  const items = needsReview?.items ?? [];
  const reasons = [];
  for (const item of items) {
    if (item.status !== "needs-review" && item.status !== "live-required") {
      continue;
    }
    const areas = String(item.area ?? "")
      .split(/\s*\+\s*/)
      .filter(Boolean);
    let matches = false;
    for (const interfaceId of entry.source.interfaceIds) {
      if (areas.includes(interfaceId)) {
        matches = true;
        break;
      }
      const row = registryRows.get(interfaceId);
      const blockedFields = new Set(item.blockedFields ?? []);
      if (
        row !== undefined &&
        (row.fieldMetadata ?? []).some((field) => blockedFields.has(field.name))
      ) {
        matches = true;
        break;
      }
    }
    if (matches) {
      reasons.push({
        code: "unresolved-needs-review",
        id: item.id,
        status: item.status,
      });
    }
  }
  return reasons;
}

/**
 * Freeze predicate from ADR-MAP-20 §5.1(9):
 *   paramVersion >= 1 AND source registry blockedFields empty AND no
 *   unresolved NR AND paramsSchema/formSchema/inputs/outputs/structuralKeys/
 *   tests non-empty AND the overlay entry is reviewed-frozen.
 *
 * The filter decides which entries appear in an enforce artifact. It never
 * removes fields from an entry that is present, and it is not used for the
 * shadow artifact (shadow always contains all 21 entries).
 */
export function evaluateFrozenEntries({ set, registry, overlay, needsReview }) {
  const registryRows = new Map(
    registry.interfaces.map((row) => [row.interfaceId, row]),
  );
  const report = [];
  for (const entry of set.entries) {
    const reasons = [];
    const overlayEntry = overlay.types[entry.type];
    if (overlayEntry === undefined || overlayEntry.frozen !== true) {
      reasons.push({ code: "overlay-not-frozen" });
    }
    if (!(entry.paramVersion >= 1)) {
      reasons.push({
        code: "param-version-below-one",
        paramVersion: entry.paramVersion,
      });
    }
    for (const interfaceId of entry.source.interfaceIds) {
      const row = registryRows.get(interfaceId);
      if (row === undefined) {
        reasons.push({ code: "unknown-interface", interfaceId });
        continue;
      }
      if (!(row.paramsVersion >= 1)) {
        reasons.push({
          code: "registry-param-version-below-one",
          interfaceId,
          paramsVersion: row.paramsVersion,
        });
      }
      if ((row.blockedFields ?? []).length > 0) {
        reasons.push({
          code: "registry-blocked-fields",
          interfaceId,
          blockedFields: row.blockedFields,
        });
      }
      if (
        row.evidenceStatus === "needs-review" ||
        row.evidenceStatus === "live-required"
      ) {
        reasons.push({
          code: "registry-needs-review",
          interfaceId,
          evidenceStatus: row.evidenceStatus,
        });
      }
    }
    reasons.push(
      ...unresolvedNeedsReviewFor({ entry, registryRows, needsReview }),
    );
    if ((entry.formSchema?.fields ?? []).length === 0) {
      reasons.push({ code: "empty-form-schema" });
    }
    if ((entry.inputs ?? []).length === 0) {
      reasons.push({ code: "empty-inputs" });
    }
    if ((entry.outputs ?? []).length === 0) {
      reasons.push({ code: "empty-outputs" });
    }
    if ((entry.structuralKeys ?? []).length === 0) {
      reasons.push({ code: "empty-structural-keys" });
    }
    if ((entry.tests ?? []).length === 0) {
      reasons.push({ code: "empty-tests" });
    }
    if (
      !isPlainObject(entry.paramsSchema?.properties) ||
      Object.keys(entry.paramsSchema.properties).length === 0
    ) {
      reasons.push({ code: "missing-params-schema" });
    }
    const frozen = reasons.length === 0;
    report.push({ type: entry.type, frozen, reasons });
  }
  const frozenEntries = report
    .filter((item) => item.frozen)
    .map((item) => set.entries.find((entry) => entry.type === item.type));
  return { frozenEntries, report };
}

// =============================================================================
// Manifest set builder
// =============================================================================

/**
 * Build a FeatureManifestSet.
 *
 * `mode: "shadow"` includes all 21 entries even when none are frozen (the
 * frozen report lives in the generated artifact header, not in entry
 * semantics). `mode: "enforce"` projects only frozen entries and fails unless
 * all 21 are frozen (ADR-MAP-20 §5.1(9)/(10)).
 */
export function buildFeatureManifestSet({
  registry,
  overlay,
  interfaceVersion,
  sharedPackageVersion,
  mode = MANIFEST_MODE_SHADOW,
  needsReview,
  sketchManifest,
  includeFamilyXRootHash = false,
}) {
  if (mode !== MANIFEST_MODE_SHADOW && mode !== MANIFEST_MODE_ENFORCE) {
    fail("manifest/invalid-mode", `unsupported manifest mode "${mode}"`);
  }
  validateRegistryForManifest(registry);
  const normalizedOverlay = validateOverlay(overlay, registry);
  requireSemver(interfaceVersion, "interfaceVersion");
  requireSemver(sharedPackageVersion, "sharedPackageVersion");
  if (!Array.isArray(registry.interfaces)) {
    fail("manifest/invalid-registry", "registry.interfaces must be an array");
  }
  const registryRows = new Map(
    registry.interfaces.map((row) => [row.interfaceId, row]),
  );
  const registryRootHash = computeRegistryRootHash(registry);
  const contractAnchor = omitUndefined({
    interfaceVersion,
    sharedPackageVersion,
    registryVersion: registry.registryVersion,
    registryRootHash,
    familyXRootHash: includeFamilyXRootHash
      ? computeFamilyXRootHash(registry)
      : undefined,
  });

  const entries = [];
  for (const type of SUPPORTED_FEATURE_TYPES) {
    const overlayEntry = normalizedOverlay.types[type];
    entries.push(
      buildEntry({
        type,
        overlayEntry,
        registryRows,
        registryVersion: registry.registryVersion,
      }),
    );
  }
  entries.sort((left, right) => compareUtf16CodeUnits(left.type, right.type));

  const set = {
    manifestSchemaVersion: FEATURE_MANIFEST_SCHEMA_VERSION,
    manifestVersion: normalizedOverlay.manifestVersion,
    contractAnchor,
    entries,
    migrations: normalizedOverlay.migrations,
    sketchManifest: sketchManifest ?? buildSketchManifest(registry),
  };

  if (mode === MANIFEST_MODE_ENFORCE) {
    const { frozenEntries, report } = evaluateFrozenEntries({
      set,
      registry,
      overlay: normalizedOverlay,
      needsReview,
    });
    if (frozenEntries.length !== SUPPORTED_FEATURE_TYPES.length) {
      fail(
        "manifest/enforce-incomplete",
        `enforce requires 21/21 frozen entries; got ${frozenEntries.length}/21`,
        {
          frozen: frozenEntries.map((entry) => entry.type),
          blocked: report
            .filter((item) => !item.frozen)
            .map((item) => ({ type: item.type, reasons: item.reasons })),
        },
      );
    }
    set.entries = frozenEntries;
  }

  const errors = validateFeatureManifestSet(set, { registry, mode });
  if (errors.length > 0) {
    fail(
      "manifest/invalid-set",
      `generated manifest set failed validation (${errors.length} error(s)):\n  - ${errors.join(
        "\n  - ",
      )}`,
      { errors },
    );
  }
  return { set, overlay: normalizedOverlay };
}

// =============================================================================
// Manifest set validation
// =============================================================================

function checkParamPathExists(schema, key) {
  return Object.prototype.hasOwnProperty.call(
    schema?.properties ?? {},
    key,
  );
}

export function validateFeatureManifestSet(set, { registry, mode }) {
  const errors = [];
  const push = (message) => errors.push(message);
  if (!isPlainObject(set)) return ["manifest set must be an object"];
  const allowedSetKeys = new Set([
    "manifestSchemaVersion",
    "manifestVersion",
    "contractAnchor",
    "entries",
    "migrations",
    "sketchManifest",
  ]);
  for (const key of Object.keys(set)) {
    if (!allowedSetKeys.has(key)) push(`manifest.${key}: unknown field`);
  }
  if (set.manifestSchemaVersion !== FEATURE_MANIFEST_SCHEMA_VERSION) {
    push(
      `manifestSchemaVersion must be "${FEATURE_MANIFEST_SCHEMA_VERSION}"`,
    );
  }
  if (!isSemver(set.manifestVersion)) {
    push("manifestVersion must be a SemVer string");
  }
  const anchor = set.contractAnchor;
  if (!isPlainObject(anchor)) {
    push("contractAnchor must be an object");
  } else {
    if (!isSemver(anchor.interfaceVersion)) {
      push("contractAnchor.interfaceVersion must be a SemVer string");
    }
    if (!isSemver(anchor.sharedPackageVersion)) {
      push("contractAnchor.sharedPackageVersion must be a SemVer string");
    }
    if (!isSemver(anchor.registryVersion)) {
      push("contractAnchor.registryVersion must be a SemVer string");
    }
    if (!isManifestHash(anchor.registryRootHash)) {
      push("contractAnchor.registryRootHash must be a sha256 hash");
    } else if (registry !== undefined) {
      const expected = computeRegistryRootHash(registry);
      if (anchor.registryRootHash !== expected) {
        push(
          `contractAnchor.registryRootHash ${anchor.registryRootHash} != recomputed ${expected}`,
        );
      }
    }
    if (
      anchor.familyXRootHash !== undefined &&
      !isManifestHash(anchor.familyXRootHash)
    ) {
      push("contractAnchor.familyXRootHash must be a sha256 hash when present");
    }
  }
  const registryRows =
    registry === undefined
      ? new Map()
      : new Map(registry.interfaces.map((row) => [row.interfaceId, row]));

  if (!Array.isArray(set.entries)) {
    push("entries must be an array");
    return errors;
  }
  if (set.entries.length !== SUPPORTED_FEATURE_TYPES.length) {
    push(
      `entries must contain exactly ${SUPPORTED_FEATURE_TYPES.length} items (got ${set.entries.length})`,
    );
  }
  const seenTypes = new Set();
  const commandIds = new Set();
  const toolNames = new Set();
  const testIds = new Set();
  for (const [index, entry] of set.entries.entries()) {
    const label = `entries[${index}]`;
    if (!isPlainObject(entry)) {
      push(`${label}: must be an object`);
      continue;
    }
    if (!SUPPORTED_FEATURE_TYPES.includes(entry.type)) {
      push(`${label}.type "${entry.type}" is not a FeatureType`);
      continue;
    }
    if (seenTypes.has(entry.type)) {
      push(`${label}.type "${entry.type}" is duplicated`);
    }
    seenTypes.add(entry.type);
    if (
      index > 0 &&
      compareUtf16CodeUnits(set.entries[index - 1].type, entry.type) >= 0
    ) {
      push("entries must be sorted by type ascending");
    }
    if (!isInteger(entry.paramVersion) || entry.paramVersion < 0) {
      push(`${label}.paramVersion must be an integer >= 0`);
    }
    if (mode === MANIFEST_MODE_ENFORCE && !(entry.paramVersion >= 1)) {
      push(`${label}.paramVersion must be >= 1 in enforce mode`);
    }
    const source = entry.source;
    if (!isPlainObject(source)) {
      push(`${label}.source must be an object`);
    } else {
      if (!Array.isArray(source.interfaceIds) || source.interfaceIds.length === 0) {
        push(`${label}.source.interfaceIds must be non-empty`);
      } else {
        if (
          source.interfaceIds.some(
            (interfaceId, itemIndex) =>
              itemIndex > 0 &&
              compareUtf16CodeUnits(
                source.interfaceIds[itemIndex - 1],
                interfaceId,
              ) >= 0,
          )
        ) {
          push(`${label}.source.interfaceIds must be sorted and unique`);
        }
        for (const interfaceId of source.interfaceIds) {
          if (!registryRows.has(interfaceId)) {
            push(`${label}.source.interfaceIds unknown "${interfaceId}"`);
            continue;
          }
          const row = registryRows.get(interfaceId);
          const expected = computeRegistryRowContractHash(row);
          const recorded = source.contractHash?.[interfaceId];
          if (recorded !== expected) {
            push(
              `${label}.source.contractHash[${interfaceId}] does not match the registry row`,
            );
          }
        }
      }
      if (
        !isPlainObject(source.contractHash) ||
        Object.keys(source.contractHash).length !==
          source.interfaceIds.length
      ) {
        push(
          `${label}.source.contractHash must have exactly one entry per interfaceId`,
        );
      }
      if (
        registry !== undefined &&
        source.registryVersion !== registry.registryVersion
      ) {
        push(
          `${label}.source.registryVersion must equal contractAnchor.registryVersion`,
        );
      }
    }

    const schema = entry.paramsSchema;
    if (!isPlainObject(schema) || schema.type !== "object") {
      push(`${label}.paramsSchema must be an object schema`);
    } else {
      if (
        schema.$id !==
        `urn:lubancad:feature:${entry.type}:params:v${entry.paramVersion}`
      ) {
        push(`${label}.paramsSchema.$id is not canonical`);
      }
      if (!isPlainObject(schema.properties)) {
        push(`${label}.paramsSchema.properties must be an object`);
      } else {
        const versionSchema = schema.properties.paramsVersion;
        if (
          !isPlainObject(versionSchema) ||
          versionSchema.const !== entry.paramVersion
        ) {
          push(
            `${label}.paramsSchema.properties.paramsVersion must const ${entry.paramVersion}`,
          );
        }
        for (const formField of entry.formSchema?.fields ?? []) {
          if (!checkParamPathExists(schema, formField.name)) {
            push(
              `${label}.formSchema field "${formField.name}" is not a paramsSchema property`,
            );
          }
        }
        for (const input of entry.inputs ?? []) {
          if (input.source === "param" && !checkParamPathExists(schema, input.paramKey)) {
            push(
              `${label}.inputs paramKey "${input.paramKey}" is not a paramsSchema property`,
            );
          }
        }
        for (const key of entry.structuralKeys ?? []) {
          if (
            key.key === "targetBodyId" ||
            key.key === "targetBodyIds" ||
            !checkParamPathExists(schema, key.key)
          ) {
            push(
              `${label}.structuralKeys key "${key.key}" must be a params key`,
            );
          }
        }
      }
    }
    if ((entry.formSchema?.fields ?? []).length === 0) {
      push(`${label}.formSchema.fields must be non-empty`);
    }
    for (const formField of entry.formSchema?.fields ?? []) {
      if (!isPlainObject(formField)) {
        push(`${label}.formSchema field must be an object`);
        continue;
      }
      const compatible =
        (formField.kind === "number" && schema?.properties?.[formField.name]?.type === "number") ||
        (formField.kind === "boolean" && schema?.properties?.[formField.name]?.type === "boolean") ||
        (formField.kind === "string" && schema?.properties?.[formField.name]?.type === "string");
      if (!compatible) {
        push(
          `${label}.formSchema field "${formField.name}" kind "${formField.kind}" is incompatible with its schema`,
        );
      }
    }
    if (!Array.isArray(entry.inputs) || entry.inputs.length === 0) {
      push(`${label}.inputs must be non-empty`);
    } else {
      for (const [inputIndex, input] of entry.inputs.entries()) {
        const inputLabel = `${label}.inputs[${inputIndex}]`;
        if (!INPUT_ROLES.has(input.role)) push(`${inputLabel}.role is invalid`);
        if (!INPUT_TYPES.has(input.type)) push(`${inputLabel}.type is invalid`);
        if (!INPUT_SOURCES.has(input.source)) push(`${inputLabel}.source is invalid`);
        if (input.source === "param" && typeof input.paramKey !== "string") {
          push(`${inputLabel}.paramKey is required for source=param`);
        }
        if (input.multiplicity !== "one" && input.multiplicity !== "many") {
          push(`${inputLabel}.multiplicity is invalid`);
        }
        if (typeof input.required !== "boolean") {
          push(`${inputLabel}.required must be boolean`);
        }
      }
    }
    if (!Array.isArray(entry.outputs) || entry.outputs.length === 0) {
      push(`${label}.outputs must be non-empty`);
    } else {
      const portIds = new Set();
      for (const output of entry.outputs) {
        if (portIds.has(output.portId)) {
          push(`${label}.outputs.portId "${output.portId}" is duplicated`);
        }
        portIds.add(output.portId);
        if (!OUTPUT_KINDS.has(output.kind)) {
          push(`${label}.outputs.kind "${output.kind}" is invalid`);
        }
      }
    }
    if (!Array.isArray(entry.structuralKeys) || entry.structuralKeys.length === 0) {
      push(`${label}.structuralKeys must be non-empty`);
    } else {
      for (const key of entry.structuralKeys) {
        if (!STRUCTURAL_KINDS.has(key.kind)) {
          push(`${label}.structuralKeys "${key.key}" has invalid kind`);
        }
        if (typeof key.readOnlyOnEdit !== "boolean") {
          push(`${label}.structuralKeys "${key.key}" readOnlyOnEdit must be boolean`);
        }
      }
    }
    if (typeof entry.evaluatorKey !== "string" || entry.evaluatorKey.length === 0) {
      push(`${label}.evaluatorKey must be a non-empty string`);
    }
    if (entry.preview !== "none" && entry.preview !== "shadow") {
      push(`${label}.preview is invalid`);
    }
    if (entry.risk !== "safe" && entry.risk !== "destructive") {
      push(`${label}.risk is invalid`);
    }
    if (entry.hitl !== "none" && entry.hitl !== "preview+confirm") {
      push(`${label}.hitl is invalid`);
    }
    if (entry.risk === "destructive" && entry.hitl !== "preview+confirm") {
      push(`${label}: destructive risk requires preview+confirm`);
    }
    const toolSpec = entry.toolSpec;
    if (!isPlainObject(toolSpec)) {
      push(`${label}.toolSpec must be an object`);
    } else {
      if (typeof toolSpec.commandId !== "string" || toolSpec.commandId.length === 0) {
        push(`${label}.toolSpec.commandId must be non-empty`);
      }
      if (commandIds.has(toolSpec.commandId)) {
        push(`duplicate toolSpec.commandId "${toolSpec.commandId}"`);
      }
      commandIds.add(toolSpec.commandId);
      if (
        typeof toolSpec.ribbonGroup !== "string" ||
        toolSpec.ribbonGroup.length === 0
      ) {
        push(`${label}.toolSpec.ribbonGroup must be non-empty`);
      }
      if (toolSpec.toolId !== undefined && typeof toolSpec.toolId !== "string") {
        push(`${label}.toolSpec.toolId must be a string when present`);
      }
      if (toolSpec.iconKey !== undefined && typeof toolSpec.iconKey !== "string") {
        push(`${label}.toolSpec.iconKey must be a string when present`);
      }
    }
    const aiSpec = entry.aiSpec;
    if (!isPlainObject(aiSpec)) {
      push(`${label}.aiSpec must be an object`);
    } else {
      if (typeof aiSpec.toolName !== "string" || aiSpec.toolName.length === 0) {
        push(`${label}.aiSpec.toolName must be non-empty`);
      }
      if (toolNames.has(aiSpec.toolName)) {
        push(`duplicate aiSpec.toolName "${aiSpec.toolName}"`);
      }
      toolNames.add(aiSpec.toolName);
      if (typeof aiSpec.dslEligible !== "boolean") {
        push(`${label}.aiSpec.dslEligible must be boolean`);
      }
      if (
        aiSpec.exampleOps !== undefined &&
        (!Array.isArray(aiSpec.exampleOps) ||
          !aiSpec.exampleOps.every((op) => typeof op === "string"))
      ) {
        push(`${label}.aiSpec.exampleOps must be an array of strings`);
      }
    }
    if (
      !isPlainObject(entry.capability) ||
      entry.capability.key !== entry.toolSpec?.commandId
    ) {
      push(`${label}.capability.key must equal toolSpec.commandId`);
    } else if (
      entry.capability.featureFlag !== undefined &&
      typeof entry.capability.featureFlag !== "string"
    ) {
      push(`${label}.capability.featureFlag must be a string when present`);
    }
    if (
      !isPlainObject(entry.i18nKey) ||
      typeof entry.i18nKey.label !== "string" ||
      entry.i18nKey.label.length === 0
    ) {
      push(`${label}.i18nKey.label must be non-empty`);
    } else if (
      entry.i18nKey.description !== undefined &&
      typeof entry.i18nKey.description !== "string"
    ) {
      push(`${label}.i18nKey.description must be a string when present`);
    }
    if (!Array.isArray(entry.tests) || entry.tests.length === 0) {
      push(`${label}.tests must be non-empty`);
    } else {
      for (const test of entry.tests) {
        if (testIds.has(test.id)) {
          push(`duplicate test id "${test.id}"`);
        }
        testIds.add(test.id);
      }
      if (!entry.tests.some((test) => test.kind === "dsl")) {
        push(`${label}.tests must include a dsl test`);
      }
      if (!entry.tests.some((test) => test.kind === "negative")) {
        push(`${label}.tests must include a negative test`);
      }
    }
  }
  if (seenTypes.size !== SUPPORTED_FEATURE_TYPES.length) {
    const missing = SUPPORTED_FEATURE_TYPES.filter(
      (type) => !seenTypes.has(type),
    );
    push(`missing FeatureTypes: ${missing.join(", ")}`);
  }
  if (!Array.isArray(set.migrations)) {
    push("migrations must be an array");
  } else {
    try {
      validateMigrations(set.migrations);
    } catch (error) {
      if (error instanceof ManifestError) push(error.message);
      else throw error;
    }
  }
  if (set.sketchManifest !== undefined) {
    const sketch = set.sketchManifest;
    if (!isPlainObject(sketch)) {
      push("sketchManifest must be an object when present");
    } else {
      if (sketch.status !== "not-frozen" && sketch.status !== "frozen") {
        push("sketchManifest.status must be not-frozen or frozen");
      }
      if (!isSemver(sketch.registryVersion)) {
        push("sketchManifest.registryVersion must be a SemVer string");
      }
      if (!Array.isArray(sketch.interfaceIds) || sketch.interfaceIds.length === 0) {
        push("sketchManifest.interfaceIds must be non-empty");
      }
      if (
        !isPlainObject(sketch.contractHash) ||
        Object.keys(sketch.contractHash).length !==
          (sketch.interfaceIds?.length ?? 0)
      ) {
        push("sketchManifest.contractHash must cover every interfaceId");
      } else if (registry !== undefined) {
        for (const interfaceId of sketch.interfaceIds ?? []) {
          const row = registryRows.get(interfaceId);
          if (row === undefined) {
            push(
              `sketchManifest.interfaceIds unknown "${interfaceId}"`,
            );
            continue;
          }
          const expected = computeRegistryRowContractHash(row);
          if (sketch.contractHash[interfaceId] !== expected) {
            push(
              `sketchManifest.contractHash[${interfaceId}] does not match the registry row`,
            );
          }
        }
      }
    }
  }
  return errors;
}

function isInteger(value) {
  return Number.isInteger(value);
}

// =============================================================================
// Canonical manifest hash
// =============================================================================

export function manifestCanonicalInput(set) {
  if (!isPlainObject(set)) {
    fail("manifest/invalid-set", "manifest set must be an object");
  }
  if (set._generated !== undefined) {
    fail(
      "manifest/generated-header",
      "the generated artifact header is not part of the canonical manifest input",
    );
  }
  const entries = [...(set.entries ?? [])]
    .map((entry) => ({
      ...entry,
      source: {
        ...entry.source,
        interfaceIds: sortedStrings(entry.source?.interfaceIds ?? []),
      },
    }))
    .sort((left, right) => compareUtf16CodeUnits(left.type, right.type));
  const migrations = [...(set.migrations ?? [])].sort((left, right) => {
    const typeOrder = compareUtf16CodeUnits(left.type, right.type);
    if (typeOrder !== 0) return typeOrder;
    if (left.from !== right.from) return left.from - right.from;
    return left.to - right.to;
  });
  return omitUndefined({
    manifestSchemaVersion: set.manifestSchemaVersion,
    manifestVersion: set.manifestVersion,
    contractAnchor: set.contractAnchor,
    entries,
    migrations,
    sketchManifest: set.sketchManifest,
  });
}

export function canonicalManifestJson(set) {
  return canonicalJson(manifestCanonicalInput(set));
}

/**
 * `manifestHash = sha256(canonical manifest JSON)` (ADR-MAP-20 §5.1). The
 * canonical input includes `contractAnchor.registryRootHash` (all 122 rows)
 * and `sketchManifest` whenever the section is present.
 */
export function computeManifestHash(set) {
  return formatHash(sha256Hex(canonicalManifestJson(set)));
}

// =============================================================================
// Generated artifact helpers
// =============================================================================

export function stripGenerated(artifact) {
  if (artifact === null || typeof artifact !== "object" || Array.isArray(artifact)) {
    fail("manifest/invalid-artifact", "artifact must be an object");
  }
  const { _generated, ...rest } = artifact;
  return rest;
}

/**
 * Deterministic checked-in artifact: canonical set plus a non-semantic
 * `_generated` header carrying the hash recipe and the frozen report. The
 * header never enters `manifestHash`.
 */
export function buildShadowArtifact({ set, overlay, registry, needsReview }) {
  const { report } = evaluateFrozenEntries({
    set,
    registry,
    overlay,
    needsReview,
  });
  const frozen = report.filter((item) => item.frozen).map((item) => item.type);
  const manifestHash = computeManifestHash(set);
  return {
    _generated: {
      notice:
        "GENERATED by scripts/generate-feature-manifest.mjs from docs/parity/part-studio-interface-registry.json and docs/parity/feature-manifest-overlay.json. DO NOT EDIT; edit the registry/overlay/generator instead.",
      generator: "scripts/generate-feature-manifest.mjs",
      mode: MANIFEST_MODE_SHADOW,
      hashNormalization: FEATURE_MANIFEST_HASH_NORMALIZATION,
      manifestHash,
      registryVersion: set.contractAnchor.registryVersion,
      registryRootHash: set.contractAnchor.registryRootHash,
      entryCount: set.entries.length,
      frozen: {
        count: frozen.length,
        total: SUPPORTED_FEATURE_TYPES.length,
        types: sortedStrings(frozen),
      },
    },
    ...set,
  };
}

export function serializeArtifact(artifact) {
  return `${JSON.stringify(artifact, null, 2)}\n`;
}

/**
 * Deterministic synthetic 21/21-frozen projection used only to lock the
 * v2-enforce hash vector while the real registry is still unfrozen.
 * It changes registry paramsVersion/evidence only for the source rows used by
 * the 21 types; it is NOT a product artifact and must not be checked in.
 */
export function buildEnforceVectorSet({
  registry,
  overlay,
  interfaceVersion,
  sharedPackageVersion,
  needsReview = { items: [] },
}) {
  const clonedRegistry = deepClone(registry);
  const sourceInterfaceIds = new Set();
  for (const entry of Object.values(overlay.types)) {
    for (const interfaceId of entry.interfaceIds) {
      sourceInterfaceIds.add(interfaceId);
    }
  }
  for (const row of clonedRegistry.interfaces) {
    if (sourceInterfaceIds.has(row.interfaceId)) {
      row.paramsVersion = 1;
      if (row.evidenceStatus === "needs-review" || row.evidenceStatus === "live-required") {
        row.evidenceStatus = "doc-explicit";
      }
      delete row.blockedFields;
    }
  }
  const materializedRegistry = materializeRegistryContractHashes(clonedRegistry);
  const clonedOverlay = deepClone(overlay);
  for (const entry of Object.values(clonedOverlay.types)) {
    entry.frozen = true;
  }
  return buildFeatureManifestSet({
    registry: materializedRegistry,
    overlay: clonedOverlay,
    interfaceVersion,
    sharedPackageVersion,
    mode: MANIFEST_MODE_ENFORCE,
    needsReview,
  });
}
