/**
 * S5-06 feature-platform cross-consistency core.
 *
 * Pure, deterministic, read-only cross-checks between:
 *   - the checked-in generated Feature Manifest artifact
 *     (`luban-cad/packages/shared/src/generated/feature-manifest.json`);
 *   - the generator projection rebuilt from the interface registry + overlay
 *     (`scripts/feature-manifest/core.mjs`, `scripts/feature-manifest/io.mjs`
 *     are the only generator authorities; this module never re-derives them);
 *   - the curated Onshape interface registry
 *     (`docs/parity/part-studio-interface-registry.json`);
 *   - the generated capability ledger (`docs/parity/capability-ledger.json`);
 *   - the reviewed overlay (`docs/parity/feature-manifest-overlay.json`);
 *   - optional curated-form / UI-consumer signals supplied by the CLI.
 *
 * Boundaries:
 *   - This is verification only. It never writes, regenerates, freezes,
 *     enforces or upgrades any ledger/registry/manifest/status.
 *   - "Shadow manifest" presence is the 21-type executable contract set, not a
 *     capability `full` claim. `partial` is a legal executable state; only
 *     `gated`/`planned`/`excluded`/`blocked-*` contradict an executable entry.
 *   - `full` requires the STATUS-DEFINITIONS evidence/refs invariant.
 *   - A legal gated/excluded/blocked ledger row is reported as `info` (or is
 *     simply ignored when it has no manifest correlation), never as a data
 *     error. Findings carry `severity: error | warning | info`; only `error`
 *     findings make the CLI fail.
 *   - No network, clock, hostname, private path or repository write.
 *
 * No Gate/Stage/S5-06 completion claim is made by this module.
 */

import {
  EXPECTED_NON_X_ROWS,
  EXPECTED_TOTAL_ROWS,
  EXPECTED_X_ROWS,
  FEATURE_MANIFEST_HASH_NORMALIZATION,
  FEATURE_MANIFEST_SCHEMA_VERSION,
  MANIFEST_MODE_ENFORCE,
  MANIFEST_MODE_SHADOW,
  ManifestError,
  SUPPORTED_FEATURE_TYPES,
  canonicalJson,
  canonicalManifestJson,
  computeManifestHash,
  computeRegistryRootHash,
  computeRegistryRowContractHash,
  evaluateFrozenEntries,
  isManifestHash,
  isSemver,
  stripGenerated,
  validateFeatureManifestSet,
  validateRegistryForManifest,
} from "../feature-manifest/core.mjs";
import { ALLOWED_STATUSES } from "../parity/lib/capability-ledger.mjs";

export const FEATURE_PLATFORM_CONSISTENCY_SCHEMA_VERSION = 1;
export const FEATURE_PLATFORM_CONSISTENCY_KIND =
  "feature-platform-consistency";

export const SEVERITIES = Object.freeze(["error", "warning", "info"]);

/** Ledger states that mean "a real implementation exists" (STATUS-DEFINITIONS §1). */
export const EXECUTABLE_LEDGER_STATUSES = Object.freeze(["full", "partial"]);

/** Ledger states that must never back an executable manifest entry. */
export const NON_EXECUTABLE_LEDGER_STATUSES = Object.freeze([
  "gated",
  "planned",
  "excluded",
  "blocked-license",
  "blocked-kernel",
  "blocked-design",
]);

const NON_EXECUTABLE = new Set(NON_EXECUTABLE_LEDGER_STATUSES);
const EXECUTABLE = new Set(EXECUTABLE_LEDGER_STATUSES);
const FULL_CLAIM_VALUES = new Set([
  "full",
  "supported",
  "executable",
  "frozen",
]);
const EXECUTABLE_CLAIM_VALUES = new Set([
  "supported",
  "executable",
  "frozen",
]);
const HASH_64_RE = /^[0-9a-f]{64}$/;
const ARTIFACT = "luban-cad/packages/shared/src/generated/feature-manifest.json";
const LEDGER = "docs/parity/capability-ledger.json";
const LEDGER_MD = "docs/parity/CAPABILITY-LEDGER.md";
const REGISTRY = "docs/parity/part-studio-interface-registry.json";
const OVERLAY = "docs/parity/feature-manifest-overlay.json";

// =============================================================================
// Small helpers
// =============================================================================

function isPlainObject(value) {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function isNonEmptyString(value) {
  return typeof value === "string" && value.length > 0;
}

function isStringArray(value) {
  return Array.isArray(value) && value.every((item) => typeof item === "string");
}

function compareText(left, right) {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function sortedUnique(values) {
  return [...new Set(values)].sort(compareText);
}

function canonicalOrRaw(value) {
  try {
    return canonicalJson(value);
  } catch {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
}

function plainStatusCounts(rows) {
  const counts = {};
  for (const row of rows) {
    const status = typeof row?.status === "string" ? row.status : "<invalid>";
    counts[status] = (counts[status] ?? 0) + 1;
  }
  return Object.fromEntries(
    Object.entries(counts).sort(([left], [right]) =>
      compareText(left, right),
    ),
  );
}

// =============================================================================
// Finding collection
// =============================================================================

class FindingCollector {
  constructor() {
    this.findings = [];
    this.keys = new Set();
  }

  add(code, severity, path, message, details) {
    const key = JSON.stringify([code, path, message]);
    if (this.keys.has(key)) return;
    this.keys.add(key);
    const finding = { code, severity, path, message };
    if (details !== undefined) finding.details = details;
    this.findings.push(finding);
  }

  list() {
    const rank = new Map(SEVERITIES.map((severity, index) => [severity, index]));
    return [...this.findings].sort(
      (left, right) =>
        (rank.get(left.severity) ?? 99) - (rank.get(right.severity) ?? 99) ||
        compareText(left.path, right.path) ||
        compareText(left.code, right.code) ||
        compareText(left.message, right.message),
    );
  }
}

function countSeverities(findings) {
  const counts = { error: 0, warning: 0, info: 0 };
  for (const finding of findings) {
    if (counts[finding.severity] !== undefined) counts[finding.severity] += 1;
  }
  return counts;
}

// =============================================================================
// Manifest artifact checks (self, header, drift)
// =============================================================================

function manifestMode(header) {
  return header?.mode === MANIFEST_MODE_ENFORCE
    ? MANIFEST_MODE_ENFORCE
    : MANIFEST_MODE_SHADOW;
}

function checkHeader(header, set, state, collector) {
  const { registry, overlay, needsReview } = state;
  const path = `${ARTIFACT}._generated`;
  if (header.generator !== "scripts/generate-feature-manifest.mjs") {
    collector.add(
      "manifest.header-generator",
      "warning",
      `${path}.generator`,
      `unexpected generator identifier "${String(header.generator)}"`,
    );
  }
  if (
    header.mode !== MANIFEST_MODE_SHADOW &&
    header.mode !== MANIFEST_MODE_ENFORCE
  ) {
    collector.add(
      "manifest.header-mode",
      "error",
      `${path}.mode`,
      `mode must be "${MANIFEST_MODE_SHADOW}" or "${MANIFEST_MODE_ENFORCE}"`,
    );
  }
  if (header.hashNormalization !== FEATURE_MANIFEST_HASH_NORMALIZATION) {
    collector.add(
      "manifest.header-hash-normalization",
      "error",
      `${path}.hashNormalization`,
      `hashNormalization must be "${FEATURE_MANIFEST_HASH_NORMALIZATION}"`,
    );
  }
  let computedManifestHash;
  try {
    computedManifestHash = computeManifestHash(set);
  } catch (error) {
    collector.add(
      "manifest.hash-uncomputable",
      "error",
      `${path}.manifestHash`,
      `cannot recompute manifestHash: ${error.message}`,
    );
  }
  if (!isManifestHash(header.manifestHash)) {
    collector.add(
      "manifest.header-hash-missing",
      "error",
      `${path}.manifestHash`,
      "manifestHash must be a sha256:<64 hex> string",
    );
  } else if (
    computedManifestHash !== undefined &&
    header.manifestHash !== computedManifestHash
  ) {
    collector.add(
      "manifest.header-hash-mismatch",
      "error",
      `${path}.manifestHash`,
      "stored manifestHash does not match the canonical artifact bytes",
      { stored: header.manifestHash, computed: computedManifestHash },
    );
  }
  let registryRootHash;
  try {
    registryRootHash = computeRegistryRootHash(registry);
  } catch {
    registryRootHash = undefined;
  }
  if (!isManifestHash(header.registryRootHash)) {
    collector.add(
      "manifest.header-registry-hash-missing",
      "error",
      `${path}.registryRootHash`,
      "registryRootHash must be a sha256:<64 hex> string",
    );
  } else if (
    registryRootHash !== undefined &&
    header.registryRootHash !== registryRootHash
  ) {
    collector.add(
      "manifest.header-registry-hash-mismatch",
      "error",
      `${path}.registryRootHash`,
      "stored registryRootHash does not match the registry root projection",
      { stored: header.registryRootHash, computed: registryRootHash },
    );
  }
  if (header.registryVersion !== registry?.registryVersion) {
    collector.add(
      "manifest.header-registry-version-mismatch",
      "error",
      `${path}.registryVersion`,
      `stored registryVersion "${String(header.registryVersion)}" != registry "${String(
        registry?.registryVersion,
      )}"`,
    );
  }
  const entryCount = Array.isArray(set.entries) ? set.entries.length : 0;
  if (header.entryCount !== entryCount) {
    collector.add(
      "manifest.header-entry-count",
      "error",
      `${path}.entryCount`,
      `entryCount ${String(header.entryCount)} != artifact entries ${entryCount}`,
    );
  }
  if (entryCount !== SUPPORTED_FEATURE_TYPES.length) {
    collector.add(
      "manifest.entry-count",
      "error",
      `${ARTIFACT}.entries`,
      `artifact must contain exactly ${SUPPORTED_FEATURE_TYPES.length} entries (got ${entryCount})`,
    );
  }

  if (!isPlainObject(header.frozen)) {
    collector.add(
      "manifest.header-frozen-missing",
      "error",
      `${path}.frozen`,
      "frozen header object is required",
    );
    return;
  }
  const frozen = header.frozen;
  if (frozen.total !== SUPPORTED_FEATURE_TYPES.length) {
    collector.add(
      "manifest.header-frozen-total",
      "error",
      `${path}.frozen.total`,
      `frozen.total must be ${SUPPORTED_FEATURE_TYPES.length}`,
    );
  }
  if (!isStringArray(frozen.types)) {
    collector.add(
      "manifest.header-frozen-types",
      "error",
      `${path}.frozen.types`,
      "frozen.types must be a string array",
    );
    return;
  }
  const frozenTypes = [...frozen.types].sort(compareText);
  if (frozenTypes.some((type, index) => type !== frozen.types?.[index])) {
    collector.add(
      "manifest.header-frozen-unsorted",
      "warning",
      `${path}.frozen.types`,
      "frozen.types must be sorted for a deterministic artifact",
    );
  }
  if (frozen.count !== frozen.types.length) {
    collector.add(
      "manifest.header-frozen-count",
      "error",
      `${path}.frozen.count`,
      `frozen.count ${String(frozen.count)} != frozen.types.length ${frozen.types.length}`,
    );
  }
  try {
    const { report } = evaluateFrozenEntries({
      set,
      registry,
      overlay,
      needsReview,
    });
    const expected = report
      .filter((item) => item.frozen)
      .map((item) => item.type)
      .sort(compareText);
    if (canonicalOrRaw(expected) !== canonicalOrRaw(frozenTypes)) {
      collector.add(
        "manifest.header-frozen-mismatch",
        "error",
        `${path}.frozen.types`,
        "stored frozen types do not match the recomputed freeze predicate",
        { stored: frozenTypes, expected },
      );
    }
  } catch (error) {
    collector.add(
      "manifest.header-frozen-uncomputable",
      "warning",
      `${path}.frozen`,
      `cannot recompute the frozen set: ${error.message}`,
    );
  }
}

function checkContractAnchor(set, state, collector) {
  const anchor = set.contractAnchor;
  const path = `${ARTIFACT}.contractAnchor`;
  if (!isPlainObject(anchor)) {
    collector.add(
      "manifest.anchor-missing",
      "error",
      path,
      "contractAnchor must be an object",
    );
    return;
  }
  const { registry, anchors, sharedPackageVersion } = state;
  if (!isSemver(anchor.interfaceVersion)) {
    collector.add(
      "manifest.anchor-interface-version",
      "error",
      `${path}.interfaceVersion`,
      "interfaceVersion must be a SemVer string",
    );
  } else if (
    anchors?.interfaceVersion !== undefined &&
    anchor.interfaceVersion !== anchors.interfaceVersion
  ) {
    collector.add(
      "manifest.anchor-interface-version-mismatch",
      "error",
      `${path}.interfaceVersion`,
      `manifest interfaceVersion "${anchor.interfaceVersion}" != frozen anchor "${anchors.interfaceVersion}"`,
    );
  }
  if (!isSemver(anchor.sharedPackageVersion)) {
    collector.add(
      "manifest.anchor-shared-version",
      "error",
      `${path}.sharedPackageVersion`,
      "sharedPackageVersion must be a SemVer string",
    );
  } else if (
    sharedPackageVersion !== undefined &&
    anchor.sharedPackageVersion !== sharedPackageVersion
  ) {
    collector.add(
      "manifest.anchor-shared-version-mismatch",
      "error",
      `${path}.sharedPackageVersion`,
      `manifest sharedPackageVersion "${anchor.sharedPackageVersion}" != @luban-cad/shared "${sharedPackageVersion}"`,
    );
  }
  if (!isSemver(anchor.registryVersion)) {
    collector.add(
      "manifest.anchor-registry-version",
      "error",
      `${path}.registryVersion`,
      "registryVersion must be a SemVer string",
    );
  } else if (
    registry?.registryVersion !== undefined &&
    anchor.registryVersion !== registry.registryVersion
  ) {
    collector.add(
      "manifest.anchor-registry-version-mismatch",
      "error",
      `${path}.registryVersion`,
      `manifest registryVersion "${anchor.registryVersion}" != registry "${registry.registryVersion}"`,
    );
  }
  if (!isManifestHash(anchor.registryRootHash)) {
    collector.add(
      "manifest.anchor-registry-hash",
      "error",
      `${path}.registryRootHash`,
      "registryRootHash must be a sha256:<64 hex> string",
    );
  } else {
    try {
      const expected = computeRegistryRootHash(registry);
      if (anchor.registryRootHash !== expected) {
        collector.add(
          "manifest.anchor-registry-hash-mismatch",
          "error",
          `${path}.registryRootHash`,
          "registryRootHash does not match the registry root projection",
          { stored: anchor.registryRootHash, expected },
        );
      }
    } catch {
      // The registry checks report the underlying cause.
    }
  }
  if (
    anchor.familyXRootHash !== undefined &&
    !isManifestHash(anchor.familyXRootHash)
  ) {
    collector.add(
      "manifest.anchor-family-x-hash",
      "error",
      `${path}.familyXRootHash`,
      "familyXRootHash must be a sha256:<64 hex> string when present",
    );
  }
}

function checkSketchManifest(set, state, collector) {
  const sketch = set.sketchManifest;
  const path = `${ARTIFACT}.sketchManifest`;
  if (!isPlainObject(sketch)) {
    collector.add(
      "manifest.sketch-missing",
      "error",
      path,
      "sketchManifest must be an object",
    );
    return;
  }
  const { registry } = state;
  if (sketch.status !== "not-frozen" && sketch.status !== "frozen") {
    collector.add(
      "manifest.sketch-status",
      "error",
      `${path}.status`,
      'status must be "not-frozen" or "frozen"',
    );
  }
  if (!isSemver(sketch.registryVersion)) {
    collector.add(
      "manifest.sketch-registry-version",
      "error",
      `${path}.registryVersion`,
      "registryVersion must be a SemVer string",
    );
  } else if (
    registry?.registryVersion !== undefined &&
    sketch.registryVersion !== registry.registryVersion
  ) {
    collector.add(
      "manifest.sketch-registry-version-mismatch",
      "error",
      `${path}.registryVersion`,
      `sketch registryVersion "${sketch.registryVersion}" != registry "${registry.registryVersion}"`,
    );
  }
  if (!isStringArray(sketch.interfaceIds) || sketch.interfaceIds.length === 0) {
    collector.add(
      "manifest.sketch-interface-ids",
      "error",
      `${path}.interfaceIds`,
      "interfaceIds must be a non-empty string array",
    );
    return;
  }
  const ids = sketch.interfaceIds;
  if (new Set(ids).size !== ids.length) {
    collector.add(
      "manifest.sketch-interface-duplicate",
      "error",
      `${path}.interfaceIds`,
      "interfaceIds contains duplicates",
    );
  }
  if (ids.some((id, index) => index > 0 && compareText(ids[index - 1], id) >= 0)) {
    collector.add(
      "manifest.sketch-interface-unsorted",
      "warning",
      `${path}.interfaceIds`,
      "interfaceIds must be sorted and unique",
    );
  }
  const contractHash = sketch.contractHash;
  if (!isPlainObject(contractHash)) {
    collector.add(
      "manifest.sketch-contract-hash",
      "error",
      `${path}.contractHash`,
      "contractHash must be an object covering every interfaceId",
    );
    return;
  }
  if (Object.keys(contractHash).length !== ids.length) {
    collector.add(
      "manifest.sketch-contract-hash-coverage",
      "error",
      `${path}.contractHash`,
      `contractHash must have exactly one entry per interfaceId (${ids.length})`,
    );
  }
  const rows = Array.isArray(registry?.interfaces) ? registry.interfaces : [];
  const byId = new Map(rows.map((row) => [row.interfaceId, row]));
  for (const interfaceId of ids) {
    const row = byId.get(interfaceId);
    if (row === undefined) {
      collector.add(
        "manifest.sketch-unknown-interface",
        "error",
        `${path}.interfaceIds`,
        `unknown registry interfaceId "${interfaceId}"`,
      );
      continue;
    }
    if (row.family === "X") {
      collector.add(
        "manifest.sketch-x-interface",
        "error",
        `${path}.interfaceIds`,
        `X-family interfaceId "${interfaceId}" is not part of the sketch manifest`,
      );
    }
    try {
      const expected = computeRegistryRowContractHash(row);
      if (contractHash[interfaceId] !== expected) {
        collector.add(
          "manifest.sketch-contract-hash-mismatch",
          "error",
          `${path}.contractHash`,
          `contractHash["${interfaceId}"] does not match the registry row`,
        );
      }
    } catch {
      // Registry checks report the underlying cause.
    }
  }
  if (
    sketch.status === "frozen" &&
    registry?.reconciliation?.status !== "reconciled"
  ) {
    collector.add(
      "manifest.sketch-frozen-on-unreconciled-registry",
      "error",
      `${path}.status`,
      "a frozen sketch manifest requires a reconciled interface registry",
    );
  }
}

function diffManifestSets(expected, actual) {
  const differences = [];
  if (expected.manifestVersion !== actual.manifestVersion) {
    differences.push("manifestVersion");
  }
  if (canonicalOrRaw(expected.contractAnchor) !== canonicalOrRaw(actual.contractAnchor)) {
    differences.push("contractAnchor");
  }
  if (canonicalOrRaw(expected.sketchManifest) !== canonicalOrRaw(actual.sketchManifest)) {
    differences.push("sketchManifest");
  }
  if (canonicalOrRaw(expected.migrations ?? []) !== canonicalOrRaw(actual.migrations ?? [])) {
    differences.push("migrations");
  }
  const expectedEntries = new Map(
    (Array.isArray(expected.entries) ? expected.entries : []).map((entry) => [
      entry?.type,
      entry,
    ]),
  );
  const actualEntries = new Map(
    (Array.isArray(actual.entries) ? actual.entries : []).map((entry) => [
      entry?.type,
      entry,
    ]),
  );
  for (const type of expectedEntries.keys()) {
    if (!actualEntries.has(type)) differences.push(`missing-entry:${type}`);
  }
  for (const type of actualEntries.keys()) {
    if (!expectedEntries.has(type)) differences.push(`extra-entry:${type}`);
  }
  for (const [type, entry] of expectedEntries) {
    const other = actualEntries.get(type);
    if (other !== undefined && canonicalOrRaw(entry) !== canonicalOrRaw(other)) {
      differences.push(`entry:${type}`);
    }
  }
  return differences;
}

function checkDrift(manifest, set, state, collector) {
  const header = isPlainObject(manifest._generated) ? manifest._generated : {};
  if (header.mode === MANIFEST_MODE_ENFORCE) {
    // A real enforce artifact is a frozen projection, not the shadow set; it is
    // not byte-comparable to the shadow generator output. Enforce is not
    // authorized in this repository today; report it, but do not call it drift.
    collector.add(
      "manifest.mode-enforce",
      "info",
      `${ARTIFACT}._generated.mode`,
      "artifact declares enforce mode; canonical drift is checked only for shadow artifacts",
    );
    return;
  }
  if (state.generatedSet === undefined) return;
  let generated;
  try {
    generated = stripGenerated(manifest);
  } catch {
    return;
  }
  const actualCanonical = canonicalManifestJson(generated);
  const expectedCanonical = canonicalManifestJson(state.generatedSet);
  if (actualCanonical === expectedCanonical) {
    return;
  }
  const differences = diffManifestSets(state.generatedSet, generated);
  collector.add(
    "manifest.drift",
    "error",
    ARTIFACT,
    `checked-in artifact differs from the generator projection (${differences.length} difference(s))`,
    { differences },
  );
  for (const difference of differences) {
    if (difference.startsWith("entry:")) {
      const type = difference.slice("entry:".length);
      collector.add(
        "manifest.entry-drift",
        "error",
        `${ARTIFACT}.entries[${type}]`,
        `entry "${type}" differs from the generated projection`,
      );
    }
  }
  let generatedHash;
  try {
    generatedHash = computeManifestHash(state.generatedSet);
  } catch {
    generatedHash = undefined;
  }
  if (
    generatedHash !== undefined &&
    header.manifestHash !== generatedHash
  ) {
    collector.add(
      "manifest.generated-hash-mismatch",
      "error",
      `${ARTIFACT}._generated.manifestHash`,
      "stored manifestHash does not match the regenerated projection",
      { stored: header.manifestHash, generated: generatedHash },
    );
  }
}

function checkManifestArtifact(state, collector) {
  const { manifest } = state;
  if (manifest === undefined) {
    collector.add(
      "manifest.missing",
      "error",
      ARTIFACT,
      "checked-in feature manifest artifact is missing (run scripts/generate-feature-manifest.mjs --check)",
    );
    return;
  }
  if (!isPlainObject(manifest)) {
    collector.add(
      "manifest.invalid-root",
      "error",
      ARTIFACT,
      "feature manifest artifact must be an object",
    );
    return;
  }
  let set;
  try {
    set = stripGenerated(manifest);
  } catch (error) {
    collector.add(
      "manifest.invalid-root",
      "error",
      ARTIFACT,
      `cannot strip the generated header: ${error.message}`,
    );
    return;
  }
  const header = isPlainObject(manifest._generated)
    ? manifest._generated
    : undefined;
  if (header === undefined) {
    collector.add(
      "manifest.header-missing",
      "error",
      `${ARTIFACT}._generated`,
      "generated header is required (mode/hash/frozen metadata)",
    );
  } else {
    checkHeader(header, set, state, collector);
  }
  if (set.manifestSchemaVersion !== FEATURE_MANIFEST_SCHEMA_VERSION) {
    collector.add(
      "manifest.schema-version",
      "error",
      `${ARTIFACT}.manifestSchemaVersion`,
      `manifestSchemaVersion must be "${FEATURE_MANIFEST_SCHEMA_VERSION}"`,
    );
  }
  if (!isSemver(set.manifestVersion)) {
    collector.add(
      "manifest.version",
      "error",
      `${ARTIFACT}.manifestVersion`,
      "manifestVersion must be a SemVer string",
    );
  }
  checkContractAnchor(set, state, collector);
  checkSketchManifest(set, state, collector);

  if (Array.isArray(set.entries)) {
    const types = set.entries.map((entry) => entry?.type);
    const seen = new Set();
    for (const type of types) {
      if (typeof type !== "string") {
        collector.add(
          "manifest.entry-type",
          "error",
          `${ARTIFACT}.entries`,
          "every entry must declare a string type",
        );
        continue;
      }
      if (seen.has(type)) {
        collector.add(
          "manifest.duplicate-entry-type",
          "error",
          `${ARTIFACT}.entries[${type}]`,
          `duplicate manifest entry type "${type}"`,
        );
      }
      seen.add(type);
      if (!SUPPORTED_FEATURE_TYPES.includes(type)) {
        collector.add(
          "manifest.unknown-entry-type",
          "error",
          `${ARTIFACT}.entries[${type}]`,
          `"${type}" is not one of the 21 executable FeatureTypes`,
        );
      }
    }
    for (const type of SUPPORTED_FEATURE_TYPES) {
      if (!seen.has(type)) {
        collector.add(
          "manifest.missing-entry-type",
          "error",
          `${ARTIFACT}.entries`,
          `missing executable FeatureType "${type}"`,
        );
      }
    }
  }

  try {
    const errors = validateFeatureManifestSet(set, {
      registry: state.registry,
      mode: manifestMode(header),
    });
    for (const message of errors) {
      collector.add("manifest.invalid", "error", ARTIFACT, message);
    }
  } catch (error) {
    collector.add(
      "manifest.unvalidatable",
      "error",
      ARTIFACT,
      `manifest validation failed closed: ${error.message}`,
    );
  }

  checkDrift(manifest, set, state, collector);
}

// =============================================================================
// Manifest <-> interface registry
// =============================================================================

function entryExecutableClaim(entry, overlayEntry, manifest) {
  const reasons = [];
  if (overlayEntry?.frozen === true) reasons.push("overlay.frozen");
  const header = isPlainObject(manifest?._generated) ? manifest._generated : {};
  if (header.mode === MANIFEST_MODE_ENFORCE) reasons.push("_generated.mode=enforce");
  if (
    Array.isArray(header.frozen?.types) &&
    header.frozen.types.includes(entry?.type)
  ) {
    reasons.push("_generated.frozen.types");
  }
  return reasons;
}

function explicitClaim(entry, overlayEntry) {
  const candidates = [
    ["artifact.claim.status", entry?.claim?.status],
    ["artifact.claimedStatus", entry?.claimedStatus],
    ["artifact.status", entry?.status],
    ["overlay.claimedStatus", overlayEntry?.claimedStatus],
    ["overlay.status", overlayEntry?.status],
  ];
  for (const [source, value] of candidates) {
    if (typeof value === "string" && value.length > 0) {
      return { source, value };
    }
  }
  return undefined;
}

function checkManifestRegistry(state, collector) {
  const { manifest, registry, overlay } = state;
  if (!isPlainObject(manifest) || !Array.isArray(manifest.entries)) return;
  if (!isPlainObject(registry)) {
    collector.add(
      "registry.invalid-root",
      "error",
      REGISTRY,
      "interface registry must be an object",
    );
    return;
  }
  try {
    validateRegistryForManifest(registry);
  } catch (error) {
    if (error instanceof ManifestError) {
      collector.add(
        "registry.invalid",
        "error",
        REGISTRY,
        `[${error.code}] ${error.message}`,
        error.details,
      );
    } else {
      throw error;
    }
  }
  if (!Array.isArray(registry.interfaces)) {
    collector.add(
      "registry.invalid-interfaces",
      "error",
      REGISTRY,
      "registry.interfaces must be an array",
    );
    return;
  }
  const rows = registry.interfaces;
  const byId = new Map(rows.map((row) => [row.interfaceId, row]));
  if (byId.size !== rows.length) {
    collector.add(
      "registry.duplicate-interface",
      "error",
      REGISTRY,
      "registry contains duplicate interfaceId rows",
    );
  }
  const nonX = rows.filter((row) => row?.family !== "X").length;
  const x = rows.filter((row) => row?.family === "X").length;
  if (rows.length !== EXPECTED_TOTAL_ROWS || nonX !== EXPECTED_NON_X_ROWS || x !== EXPECTED_X_ROWS) {
    collector.add(
      "registry.count-mismatch",
      "error",
      REGISTRY,
      `expected ${EXPECTED_TOTAL_ROWS} rows (${EXPECTED_NON_X_ROWS} non-X + ${EXPECTED_X_ROWS} X); got ${rows.length} (${nonX} + ${x})`,
    );
  }
  if (
    Number.isInteger(registry.source?.nonConceptCount) &&
    registry.source.nonConceptCount !== nonX
  ) {
    collector.add(
      "registry.declared-count-mismatch",
      "error",
      `${REGISTRY}.source.nonConceptCount`,
      `declared nonConceptCount ${registry.source.nonConceptCount} != actual non-X rows ${nonX}`,
    );
  }
  if (registry.registryVersion !== undefined && !isSemver(registry.registryVersion)) {
    collector.add(
      "registry.version",
      "error",
      `${REGISTRY}.registryVersion`,
      "registryVersion must be a SemVer string",
    );
  }
  if (
    registry.reconciliation?.status !== "unreconciled" &&
    registry.reconciliation?.status !== "reconciled"
  ) {
    collector.add(
      "registry.reconciliation",
      "error",
      `${REGISTRY}.reconciliation.status`,
      'reconciliation.status must be "unreconciled" or "reconciled"',
    );
  }

  let executableClaims = 0;
  for (const entry of manifest.entries) {
    const type = entry?.type;
    if (typeof type !== "string") continue;
    const overlayEntry = overlay?.types?.[type];
    const claimReasons = entryExecutableClaim(entry, overlayEntry, manifest);
    if (claimReasons.length > 0) executableClaims += 1;
    const source = entry.source;
    if (!isPlainObject(source) || !isStringArray(source.interfaceIds)) {
      collector.add(
        "manifest.source-interface-ids",
        "error",
        `${ARTIFACT}.entries[${type}].source.interfaceIds`,
        "source.interfaceIds must be a string array",
      );
      continue;
    }
    if (source.interfaceIds.length === 0) {
      collector.add(
        "manifest.source-empty",
        "error",
        `${ARTIFACT}.entries[${type}].source.interfaceIds`,
        "source.interfaceIds must be non-empty",
      );
      continue;
    }
    const referenced = [];
    for (const interfaceId of source.interfaceIds) {
      const row = byId.get(interfaceId);
      if (row === undefined) {
        collector.add(
          "registry.unknown-interface",
          "error",
          `${ARTIFACT}.entries[${type}].source.interfaceIds`,
          `unknown registry interfaceId "${interfaceId}"`,
        );
        continue;
      }
      referenced.push(row);
      if (row.family === "X") {
        collector.add(
          "registry.x-family-interface",
          "error",
          `${ARTIFACT}.entries[${type}].source.interfaceIds`,
          `X-family interfaceId "${interfaceId}" cannot back an executable FeatureType`,
        );
      }
      try {
        const expectedHash = computeRegistryRowContractHash(row);
        const recorded = source.contractHash?.[interfaceId];
        if (recorded !== expectedHash) {
          collector.add(
            "registry.contract-hash-mismatch",
            "error",
            `${ARTIFACT}.entries[${type}].source.contractHash`,
            `contractHash["${interfaceId}"] does not match the registry row`,
          );
        }
      } catch (error) {
        collector.add(
          "registry.row-unhashable",
          "error",
          `${REGISTRY}.interfaces[${interfaceId}]`,
          `cannot hash registry row: ${error.message}`,
        );
      }
      if (!Array.isArray(row.availability) || row.availability.length === 0) {
        collector.add(
          "registry.availability",
          "error",
          `${REGISTRY}.interfaces[${interfaceId}].availability`,
          "availability must be a non-empty array",
        );
      } else if (!row.availability.includes("PartStudio")) {
        collector.add(
          "registry.availability-missing-partstudio",
          "warning",
          `${REGISTRY}.interfaces[${interfaceId}].availability`,
          `interfaceId "${interfaceId}" backs a Part Studio FeatureType but does not declare PartStudio availability`,
          { availability: row.availability },
        );
      }
      if ((row.blockedFields ?? []).length > 0) {
        collector.add(
          "registry.blocked-fields",
          "warning",
          `${REGISTRY}.interfaces[${interfaceId}].blockedFields`,
          `interfaceId "${interfaceId}" has blockedFields; the manifest entry is executable but that param branch is blocked`,
          { blockedFields: row.blockedFields },
        );
        if (claimReasons.length > 0) {
          collector.add(
            "manifest.executable-from-blocked-registry",
            "error",
            `${ARTIFACT}.entries[${type}]`,
            `entry "${type}" is claimed executable/frozen (${claimReasons.join(
              ", ",
            )}) while registry row "${interfaceId}" has blockedFields`,
          );
        }
      }
      if (
        row.evidenceStatus === "needs-review" ||
        row.evidenceStatus === "live-required"
      ) {
        collector.add(
          "registry.needs-review",
          "warning",
          `${REGISTRY}.interfaces[${interfaceId}].evidenceStatus`,
          `interfaceId "${interfaceId}" evidenceStatus is "${row.evidenceStatus}"`,
        );
        if (claimReasons.length > 0) {
          collector.add(
            "manifest.frozen-from-unreviewed-registry",
            "error",
            `${ARTIFACT}.entries[${type}]`,
            `entry "${type}" is claimed executable/frozen (${claimReasons.join(
              ", ",
            )}) while registry row "${interfaceId}" is "${row.evidenceStatus}"`,
          );
        }
      }
    }
    if (referenced.length !== source.interfaceIds.length) continue;
    const versions = referenced.map((row) => row.paramsVersion);
    if (
      versions.every((value) => Number.isInteger(value) && value >= 0) &&
      Number.isInteger(entry.paramVersion) &&
      entry.paramVersion !== Math.min(...versions)
    ) {
      collector.add(
        "manifest.param-version-drift",
        "error",
        `${ARTIFACT}.entries[${type}].paramVersion`,
        `entry paramVersion ${entry.paramVersion} != min registry paramsVersion ${Math.min(
          ...versions,
        )}`,
      );
    }
    checkParamsSchemaAgainstRegistry(entry, referenced, collector);
    checkInputsAgainstRegistry(entry, referenced, collector);
  }

  if (
    executableClaims > 0 &&
    registry.reconciliation?.status !== "reconciled"
  ) {
    collector.add(
      "manifest.executable-on-unreconciled-registry",
      "error",
      `${ARTIFACT}._generated`,
      "an executable/frozen manifest claim requires a reconciled interface registry",
      { executableClaims, reconciliation: registry.reconciliation?.status },
    );
  }
}

function checkParamsSchemaAgainstRegistry(entry, referencedRows, collector) {
  if (!isPlainObject(entry.paramsSchema)) return;
  const properties = entry.paramsSchema.properties;
  if (!isPlainObject(properties)) return;
  const actual = new Set(Object.keys(properties));
  const expected = new Set(["paramsVersion"]);
  for (const row of referencedRows) {
    if (!Array.isArray(row.fieldMetadata)) continue;
    for (const field of row.fieldMetadata) {
      if (typeof field?.name === "string") expected.add(field.name);
    }
  }
  const missing = [...expected].filter((key) => !actual.has(key)).sort(compareText);
  const extra = [...actual].filter((key) => !expected.has(key)).sort(compareText);
  if (missing.length > 0 || extra.length > 0) {
    collector.add(
      "manifest.params-schema-drift",
      "error",
      `${ARTIFACT}.entries[${entry.type}].paramsSchema`,
      "paramsSchema properties do not match the registry field metadata union",
      { missing, extra },
    );
  }
}

function checkInputsAgainstRegistry(entry, referencedRows, collector) {
  if (!Array.isArray(entry.inputs)) return;
  const fieldByName = new Map();
  for (const row of referencedRows) {
    if (!Array.isArray(row.fieldMetadata)) continue;
    for (const field of row.fieldMetadata) {
      if (typeof field?.name === "string") fieldByName.set(field.name, field);
    }
  }
  for (const input of entry.inputs) {
    if (input?.source !== "param" || typeof input.paramKey !== "string") continue;
    const field = fieldByName.get(input.paramKey);
    if (field === undefined) {
      collector.add(
        "manifest.input-unknown-field",
        "error",
        `${ARTIFACT}.entries[${entry.type}].inputs`,
        `param input "${input.paramKey}" does not exist in the referenced registry fieldMetadata`,
      );
    } else if (field.inputKind !== "selection") {
      collector.add(
        "manifest.input-not-selection",
        "error",
        `${ARTIFACT}.entries[${entry.type}].inputs`,
        `param input "${input.paramKey}" maps to registry inputKind "${field.inputKind}", not "selection"`,
      );
    }
  }
}

// =============================================================================
// Manifest <-> capability ledger
// =============================================================================

function checkLedgerStructure(ledger, state, collector) {
  if (!isPlainObject(ledger)) {
    collector.add(
      "ledger.missing",
      "error",
      LEDGER,
      "capability ledger is missing or not an object",
    );
    return false;
  }
  if (ledger.schemaVersion !== 1) {
    collector.add(
      "ledger.schema-version",
      "error",
      `${LEDGER}.schemaVersion`,
      `schemaVersion must be 1 (got ${String(ledger.schemaVersion)})`,
    );
  }
  if (!isNonEmptyString(ledger.generatedAt)) {
    collector.add(
      "ledger.generated-at",
      "error",
      `${LEDGER}.generatedAt`,
      "generatedAt must be a non-empty string",
    );
  }
  if (!isPlainObject(ledger.sources)) {
    collector.add(
      "ledger.sources",
      "error",
      `${LEDGER}.sources`,
      "sources must be an object",
    );
  }
  if (!isPlainObject(ledger.counts)) {
    collector.add(
      "ledger.counts",
      "error",
      `${LEDGER}.counts`,
      "counts must be an object",
    );
  }
  if (
    !isNonEmptyString(ledger.sourceHash) ||
    !HASH_64_RE.test(ledger.sourceHash)
  ) {
    collector.add(
      "ledger.source-hash",
      "error",
      `${LEDGER}.sourceHash`,
      "sourceHash must be a 64-character lowercase hex string",
    );
  }
  if (!Array.isArray(ledger.rows)) {
    collector.add(
      "ledger.rows",
      "error",
      `${LEDGER}.rows`,
      "rows must be an array",
    );
    return false;
  }
  const rows = ledger.rows;
  const seen = new Set();
  for (const [index, row] of rows.entries()) {
    const path = `${LEDGER}.rows[${index}]`;
    if (!isPlainObject(row)) {
      collector.add("ledger.row", "error", path, "row must be an object");
      continue;
    }
    if (!isNonEmptyString(row.id)) {
      collector.add("ledger.row-id", "error", path, "row id must be a non-empty string");
    } else {
      if (seen.has(row.id)) {
        collector.add(
          "ledger.duplicate-id",
          "error",
          `${LEDGER}.rows[${row.id}]`,
          `duplicate capability id "${row.id}"`,
        );
      }
      seen.add(row.id);
    }
    if (!isNonEmptyString(row.family)) {
      collector.add(
        "ledger.row-family",
        "error",
        `${LEDGER}.rows[${row.id ?? index}]`,
        "row family must be a non-empty string",
      );
    }
    if (!ALLOWED_STATUSES.has(row.status)) {
      collector.add(
        "ledger.status",
        "error",
        `${LEDGER}.rows[${row.id ?? index}].status`,
        `status "${String(row.status)}" is not in the STATUS-DEFINITIONS vocabulary`,
      );
    }
    if (row.status === "full") {
      checkFullRow(row, collector);
    }
  }
  const actualStatuses = plainStatusCounts(rows);
  if (isPlainObject(ledger.counts)) {
    if (ledger.counts.total !== rows.length) {
      collector.add(
        "ledger.count-total",
        "error",
        `${LEDGER}.counts.total`,
        `counts.total ${String(ledger.counts.total)} != rows.length ${rows.length}`,
      );
    }
    const declared = isPlainObject(ledger.counts.byStatus)
      ? ledger.counts.byStatus
      : {};
    if (canonicalOrRaw(declared) !== canonicalOrRaw(actualStatuses)) {
      collector.add(
        "ledger.count-by-status",
        "error",
        `${LEDGER}.counts.byStatus`,
        "counts.byStatus does not match the actual row statuses",
        { declared, actual: actualStatuses },
      );
    }
  }
  const featureRows = rows.filter(
    (row) => typeof row?.id === "string" && row.id.startsWith("feature."),
  );
  const constraintRows = rows.filter(
    (row) => typeof row?.id === "string" && row.id.startsWith("constraint."),
  );
  const entityRows = rows.filter(
    (row) => typeof row?.id === "string" && row.id.startsWith("entity."),
  );
  const uiRows = rows.filter(
    (row) => typeof row?.id === "string" && row.id.startsWith("ui."),
  );
  const sources = isPlainObject(ledger.sources) ? ledger.sources : {};
  const countChecks = [
    ["featureTypes", featureRows.length],
    ["constraintKinds", constraintRows.length],
    ["entityKinds", entityRows.length],
    ["uiCapabilities", uiRows.length],
  ];
  for (const [key, actual] of countChecks) {
    if (sources[key] !== actual) {
      collector.add(
        "ledger.sources-count",
        "error",
        `${LEDGER}.sources.${key}`,
        `sources.${key} ${String(sources[key])} != actual ${actual}`,
      );
    }
  }
  if (
    sources.sharedInterfaceVersion !== undefined &&
    state.anchors?.interfaceVersion !== undefined &&
    sources.sharedInterfaceVersion !== state.anchors.interfaceVersion
  ) {
    collector.add(
      "ledger.interface-version-mismatch",
      "error",
      `${LEDGER}.sources.sharedInterfaceVersion`,
      `ledger sharedInterfaceVersion "${String(
        sources.sharedInterfaceVersion,
      )}" != frozen anchor "${state.anchors.interfaceVersion}"`,
    );
  }
  return true;
}

function checkFullRow(row, collector) {
  const path = `${LEDGER}.rows[${row.id ?? "?"}]`;
  if (!Array.isArray(row.evidence) || row.evidence.length === 0) {
    collector.add(
      "ledger.full-without-evidence",
      "error",
      path,
      `full capability "${row.id}" has no evidence (STATUS-DEFINITIONS §1 requires evidence)`,
    );
  }
  for (const key of ["uiRef", "contractRef", "backendRef", "kernelRef"]) {
    if (!isNonEmptyString(row[key])) {
      collector.add(
        "ledger.full-without-refs",
        "error",
        `${path}.${key}`,
        `full capability "${row.id}" is missing ${key}`,
      );
    }
  }
}

function checkManifestLedger(state, collector) {
  const { manifest, ledger, overlay } = state;
  if (!isPlainObject(manifest) || !Array.isArray(manifest.entries)) return;
  if (!isPlainObject(ledger) || !Array.isArray(ledger.rows)) return;
  const entries = manifest.entries.filter((entry) => typeof entry?.type === "string");
  const manifestTypes = new Set(entries.map((entry) => entry.type));
  const featureRows = new Map();
  for (const row of ledger.rows) {
    if (typeof row?.id !== "string" || !row.id.startsWith("feature.")) continue;
    const type = row.id.slice("feature.".length);
    if (featureRows.has(type)) {
      collector.add(
        "ledger.duplicate-feature-row",
        "error",
        `${LEDGER}.rows[${row.id}]`,
        `duplicate feature ledger row for "${type}"`,
      );
      continue;
    }
    featureRows.set(type, row);
  }
  for (const [type, row] of featureRows) {
    // A contract-only FeatureType may exist in the RPC union before the
    // product/manifest wiring lands. Only an executable ledger claim
    // (STATUS-DEFINITIONS §1 full/partial) contradicts the executable set;
    // gated/planned/blocked-* rows are legal ledger-only states and are
    // already reported through the `ledger.legal-*` info findings.
    if (!manifestTypes.has(type) && EXECUTABLE.has(row.status)) {
      collector.add(
        "ledger.orphan-feature-row",
        "error",
        `${LEDGER}.rows[feature.${type}]`,
        `executable feature ledger row "feature.${type}" has no manifest entry`,
      );
    }
  }

  const partialTypes = [];
  const fullTypes = [];
  const explicitFullClaims = [];
  for (const entry of entries) {
    const type = entry.type;
    const row = featureRows.get(type);
    if (row === undefined) {
      collector.add(
        "ledger.missing-feature-row",
        "error",
        `${LEDGER}.rows[feature.${type}]`,
        `executable manifest type "${type}" has no feature ledger row`,
      );
      continue;
    }
    if (row.family !== "feature") {
      collector.add(
        "ledger.feature-family",
        "error",
        `${LEDGER}.rows[feature.${type}].family`,
        `feature ledger row "${type}" must use family "feature" (got "${String(
          row.family,
        )}")`,
      );
    }
    if (row.onshapeEntry !== type) {
      collector.add(
        "ledger.feature-onshape-entry",
        "error",
        `${LEDGER}.rows[feature.${type}].onshapeEntry`,
        `onshapeEntry "${String(row.onshapeEntry)}" must equal the FeatureType "${type}"`,
      );
    }
    const overlayEntry = overlay?.types?.[type];
    const claim = explicitClaim(entry, overlayEntry);
    if (claim !== undefined) {
      if (FULL_CLAIM_VALUES.has(claim.value)) {
        explicitFullClaims.push({ type, ...claim });
        if (row.status !== "full") {
          collector.add(
            "manifest.fake-full",
            "error",
            `${ARTIFACT}.entries[${type}]`,
            `entry "${type}" claims "${claim.value}" (${claim.source}) but the capability ledger status is "${String(
              row.status,
            )}"`,
            { claim, ledgerStatus: row.status },
          );
        }
      }
      if (
        EXECUTABLE_CLAIM_VALUES.has(claim.value) &&
        !EXECUTABLE.has(row.status)
      ) {
        collector.add(
          "manifest.executable-ledger-mismatch",
          "error",
          `${ARTIFACT}.entries[${type}]`,
          `entry "${type}" claims executable/frozen (${claim.source}="${claim.value}") but the capability ledger status is "${String(
            row.status,
          )}"`,
          { claim, ledgerStatus: row.status },
        );
      }
    }
    // Any status that is not demonstrably executable (`full`/`partial`) — an
    // unknown/future state such as "not-collected" included — contradicts an
    // executable manifest entry. Unknown vocabulary is also reported by the
    // ledger structure check.
    if (!EXECUTABLE.has(row.status)) {
      collector.add(
        "manifest.executable-ledger-mismatch",
        "error",
        `${ARTIFACT}.entries[${type}]`,
        `executable manifest type "${type}" cannot map to ledger status "${row.status}"`,
        { ledgerStatus: row.status },
      );
    } else if (row.status === "partial") {
      partialTypes.push(type);
    } else if (row.status === "full") {
      fullTypes.push(type);
    }
  }

  if (partialTypes.length > 0) {
    collector.add(
      "ledger.legal-partial",
      "info",
      `${LEDGER}.rows`,
      `${partialTypes.length} executable FeatureType(s) are partial (legal: real implementation exists, not full)`,
      { status: "partial", types: sortedUnique(partialTypes) },
    );
  }
  if (fullTypes.length > 0) {
    collector.add(
      "ledger.full-types",
      "info",
      `${LEDGER}.rows`,
      `${fullTypes.length} executable FeatureType(s) are full in the ledger`,
      { status: "full", types: sortedUnique(fullTypes) },
    );
  }

  const statusGroups = new Map();
  for (const row of ledger.rows) {
    if (!NON_EXECUTABLE.has(row?.status)) continue;
    if (!statusGroups.has(row.status)) statusGroups.set(row.status, []);
    statusGroups.get(row.status).push(row.id);
  }
  for (const status of [...statusGroups.keys()].sort(compareText)) {
    const ids = sortedUnique(statusGroups.get(status));
    collector.add(
      `ledger.legal-${status}`,
      "info",
      `${LEDGER}.rows`,
      `${ids.length} row(s) are legally "${status}" (honest non-executable state, not a data error)`,
      { status, ids },
    );
  }
}

// =============================================================================
// Ledger freshness / markdown / UI form model
// =============================================================================

function checkLedgerFreshness(state, collector) {
  const errors = state.ledgerFreshnessErrors;
  if (!Array.isArray(errors) || errors.length === 0) return;
  collector.add(
    "ledger.stale",
    "error",
    LEDGER,
    `generated capability ledger is stale relative to its sources (${errors.length} verifier error(s)); regenerate with scripts/parity/build-capability-ledger.mjs`,
    { errors: [...errors] },
  );
}

function checkLedgerMarkdown(state, collector) {
  if (state.ledgerMarkdown === undefined) return;
  if (!isPlainObject(state.ledger) || !Array.isArray(state.ledger.rows)) return;
  let expected;
  try {
    // Reuse the ledger renderer; the markdown is a generated projection of the
    // same JSON, never a second source of truth.
    expected = renderMarkdownVia(state);
  } catch (error) {
    collector.add(
      "ledger.markdown-unrenderable",
      "warning",
      LEDGER_MD,
      `cannot render the ledger markdown for comparison: ${error.message}`,
    );
    return;
  }
  if (expected === undefined) return;
  if (state.ledgerMarkdown !== expected) {
    collector.add(
      "ledger.markdown-stale",
      "warning",
      LEDGER_MD,
      "generated CAPABILITY-LEDGER.md does not match the checked-in ledger JSON",
    );
  }
}

// Indirection so tests can exercise the check without importing the renderer.
function renderMarkdownVia(state) {
  if (typeof state.renderLedgerMarkdown !== "function") return undefined;
  return state.renderLedgerMarkdown(state.ledger);
}

function checkUiFormModel(state, collector) {
  if (state.uiFormModelConsumerCount === 0) {
    collector.add(
      "ui.form-model-unconsumed",
      "info",
      "luban-cad/apps/web",
      "FeatureFormModel/getFeatureFormModel has no consumer outside its RPC declaration/tests; manifest-driven form consumption remains open (S5-08)",
    );
  }
}

// =============================================================================
// Summary
// =============================================================================

function summarize(state, findings) {
  const manifest = isPlainObject(state.manifest) ? state.manifest : undefined;
  const header =
    manifest !== undefined && isPlainObject(manifest._generated)
      ? manifest._generated
      : {};
  const entries = Array.isArray(manifest?.entries) ? manifest.entries : [];
  const ledger = isPlainObject(state.ledger) ? state.ledger : undefined;
  const ledgerRows = Array.isArray(ledger?.rows) ? ledger.rows : [];
  const registry = isPlainObject(state.registry) ? state.registry : undefined;
  const registryRows = Array.isArray(registry?.interfaces)
    ? registry.interfaces
    : [];
  const manifestTypes = new Set(
    entries
      .map((entry) => entry?.type)
      .filter((type) => typeof type === "string"),
  );
  const featureStatuses = {};
  for (const row of ledgerRows) {
    if (typeof row?.id !== "string" || !row.id.startsWith("feature.")) continue;
    const type = row.id.slice("feature.".length);
    if (!manifestTypes.has(type)) continue;
    featureStatuses[type] = row.status;
  }
  const byFeatureStatus = {};
  for (const status of Object.values(featureStatuses)) {
    byFeatureStatus[status] = (byFeatureStatus[status] ?? 0) + 1;
  }
  const anchoredEntries = entries.filter((entry) => isPlainObject(entry));
  const claimCounts = { executable: 0, explicitFull: 0 };
  for (const entry of anchoredEntries) {
    const overlayEntry = state.overlay?.types?.[entry.type];
    if (entryExecutableClaim(entry, overlayEntry, manifest).length > 0) {
      claimCounts.executable += 1;
    }
    const claim = explicitClaim(entry, overlayEntry);
    if (claim !== undefined && FULL_CLAIM_VALUES.has(claim.value)) {
      claimCounts.explicitFull += 1;
    }
  }
  const counts = countSeverities(findings);
  return {
    manifest: {
      present: manifest !== undefined,
      entryCount: entries.length,
      mode: header.mode ?? null,
      frozenCount:
        Number.isInteger(header.frozen?.count) ? header.frozen.count : null,
      frozenTotal:
        Number.isInteger(header.frozen?.total) ? header.frozen.total : null,
      manifestHash: header.manifestHash ?? null,
    },
    ledger: {
      present: ledger !== undefined,
      rowCount: ledgerRows.length,
      featureRowCount: ledgerRows.filter(
        (row) => typeof row?.id === "string" && row.id.startsWith("feature."),
      ).length,
      statusCounts: plainStatusCounts(ledgerRows),
      manifestFeatureStatusCounts: Object.fromEntries(
        Object.entries(byFeatureStatus).sort(([left], [right]) =>
          compareText(left, right),
        ),
      ),
      interfaceVersion: ledger?.sources?.sharedInterfaceVersion ?? null,
      sourceHash: ledger?.sourceHash ?? null,
      stale: findings.some((finding) => finding.code === "ledger.stale"),
    },
    registry: {
      present: registry !== undefined,
      rowCount: registryRows.length,
      nonXRows: registryRows.filter((row) => row?.family !== "X").length,
      xRows: registryRows.filter((row) => row?.family === "X").length,
      registryVersion: registry?.registryVersion ?? null,
      reconciliation: registry?.reconciliation?.status ?? null,
    },
    anchors: {
      interfaceVersion: state.anchors?.interfaceVersion ?? null,
      sharedPackageVersion: state.sharedPackageVersion ?? null,
    },
    claims: {
      executableEntries: claimCounts.executable,
      explicitFullClaims: claimCounts.explicitFull,
    },
    legal: {
      executablePartialTypes: sortedUnique(
        Object.entries(featureStatuses)
          .filter(([, status]) => status === "partial")
          .map(([type]) => type),
      ),
      executableFullTypes: sortedUnique(
        Object.entries(featureStatuses)
          .filter(([, status]) => status === "full")
          .map(([type]) => type),
      ),
    },
    open: {
      uiFormModelConsumerCount:
        typeof state.uiFormModelConsumerCount === "number"
          ? state.uiFormModelConsumerCount
          : null,
    },
    counts,
    drift: findings.some((finding) => finding.code === "manifest.drift"),
    fakeFull: findings.some(
      (finding) =>
        finding.code === "manifest.fake-full" ||
        finding.code === "ledger.full-without-evidence" ||
        finding.code === "ledger.full-without-refs",
    ),
    orphans: findings.some(
      (finding) =>
        finding.code === "ledger.orphan-feature-row" ||
        finding.code === "ledger.missing-feature-row" ||
        finding.code === "registry.unknown-interface",
    ),
    duplicates: findings.some((finding) =>
      [
        "manifest.duplicate-entry-type",
        "ledger.duplicate-id",
        "ledger.duplicate-feature-row",
        "registry.duplicate-interface",
      ].includes(finding.code),
    ),
  };
}

// =============================================================================
// Public entry point
// =============================================================================

/**
 * Evaluate cross-consistency over already-loaded inputs.
 *
 * @param {object} state
 * @param {object|undefined} state.manifest checked-in generated artifact
 * @param {object|undefined} state.generatedSet generator shadow set
 * @param {object|undefined} state.registry interface registry
 * @param {object|undefined} state.overlay reviewed overlay
 * @param {object|undefined} state.needsReview needs-review file
 * @param {object|undefined} state.ledger capability ledger JSON
 * @param {string|undefined} state.ledgerMarkdown CAPABILITY-LEDGER.md text
 * @param {Array<string>|undefined} state.ledgerFreshnessErrors verifyLedger output
 * @param {object|undefined} state.anchors {interfaceVersion, ...}
 * @param {string|undefined} state.sharedPackageVersion
 * @param {number|undefined} state.uiFormModelConsumerCount
 * @param {Function|undefined} state.renderLedgerMarkdown injectable renderer
 * @returns {object} deterministic report
 */
export function evaluateFeaturePlatformConsistency(state) {
  const collector = new FindingCollector();
  checkManifestArtifact(state, collector);
  checkManifestRegistry(state, collector);
  if (checkLedgerStructure(state.ledger, state, collector)) {
    checkManifestLedger(state, collector);
  }
  checkLedgerFreshness(state, collector);
  checkLedgerMarkdown(state, collector);
  checkUiFormModel(state, collector);
  const findings = collector.list();
  const counts = countSeverities(findings);
  return {
    schemaVersion: FEATURE_PLATFORM_CONSISTENCY_SCHEMA_VERSION,
    kind: FEATURE_PLATFORM_CONSISTENCY_KIND,
    status: counts.error > 0 ? "fail" : "pass",
    counts,
    summary: summarize(state, findings),
    findings,
  };
}
