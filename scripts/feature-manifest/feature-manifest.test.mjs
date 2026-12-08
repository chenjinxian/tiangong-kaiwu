/**
 * Feature Manifest shadow generator tests (ADR-MAP-20 S0/S1).
 *
 *   node --test scripts/feature-manifest/feature-manifest.test.mjs
 *
 * Covers:
 *   - deterministic generation (same input -> same canonical bytes/hash);
 *   - per-row contractHash and evidence-only exclusion;
 *   - registryRootHash sensitivity for non-21 (non-X) rows;
 *   - sketchManifest inclusion in the v2 manifest hash;
 *   - frozen-entry filtering (shadow all 21; enforce 21/21 or fail);
 *   - v2-shadow / v2-enforce golden vectors (stable bytes);
 *   - unknown/duplicate rows and overlay double-write rejection;
 *   - shadow diff behavior (drift is non-blocking, invalid input is not);
 *   - the generated 21-type set, tool/capability/test invariants;
 *   - mapping parity with the legacy FeatureType<->interface helper.
 *
 * No network access. Tests only read the real repository files; mutation tests
 * copy them into a temp root and never modify the checkout.
 */

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  EXPECTED_NON_X_ROWS,
  EXPECTED_TOTAL_ROWS,
  FEATURE_MANIFEST_HASH_NORMALIZATION,
  FEATURE_MANIFEST_SCHEMA_VERSION,
  MANIFEST_MODE_ENFORCE,
  MANIFEST_MODE_SHADOW,
  ManifestError,
  SUPPORTED_FEATURE_TYPES,
  buildEnforceVectorSet,
  buildFeatureManifestSet,
  buildShadowArtifact,
  canonicalJson,
  canonicalManifestJson,
  computeFamilyXRootHash,
  computeManifestHash,
  computeRegistryRootHash,
  computeRegistryRowContractHash,
  evaluateFrozenEntries,
  materializeRegistryContractHashes,
  serializeArtifact,
  validateFeatureManifestSet,
  validateOverlay,
  validateRegistryForManifest,
} from "./core.mjs";
import {
  PATHS,
  REPO_ROOT,
  buildArtifact,
  buildShadowReport,
  extractHandwrittenFeatureTypes,
  loadInputs,
} from "./io.mjs";

const INPUTS = loadInputs(REPO_ROOT);
const GOLDEN = JSON.parse(
  readFileSync(join(REPO_ROOT, PATHS.goldenVectors), "utf8"),
);
const CLI = join(REPO_ROOT, "scripts", "generate-feature-manifest.mjs");
const SHADOW_CLI = join(REPO_ROOT, "scripts", "shadow-feature-manifest.mjs");

function clone(value) {
  return structuredClone(value);
}

function buildShadow(overrides = {}) {
  return buildFeatureManifestSet({
    registry: overrides.registry ?? INPUTS.registry,
    overlay: overrides.overlay ?? INPUTS.overlay,
    needsReview: overrides.needsReview ?? INPUTS.needsReview,
    interfaceVersion: overrides.interfaceVersion ?? INPUTS.interfaceVersion,
    sharedPackageVersion:
      overrides.sharedPackageVersion ?? INPUTS.sharedPackageVersion,
    mode: MANIFEST_MODE_SHADOW,
  });
}

function reverseObjectKeys(value) {
  if (Array.isArray(value)) return value.map(reverseObjectKeys);
  if (value !== null && typeof value === "object") {
    const result = {};
    for (const key of Object.keys(value).reverse()) {
      result[key] = reverseObjectKeys(value[key]);
    }
    return result;
  }
  return value;
}

function run(args, cwd = REPO_ROOT) {
  return spawnSync(process.execPath, args, {
    cwd,
    encoding: "utf8",
  });
}

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), "feature-manifest-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function copyInto(root, relativePath) {
  const target = join(root, relativePath);
  mkdirSync(dirname(target), { recursive: true });
  copyFileSync(join(REPO_ROOT, relativePath), target);
  return target;
}

function fixtureRoot(t) {
  const root = tempDir(t);
  for (const relativePath of [
    PATHS.registry,
    PATHS.overlay,
    PATHS.needsReview,
    PATHS.contractFreeze,
    PATHS.sharedPackage,
    PATHS.rpcSource,
    PATHS.opDsl,
    PATHS.artifact,
  ]) {
    copyInto(root, relativePath);
  }
  return root;
}

function readJsonAt(root, relativePath) {
  return JSON.parse(readFileSync(join(root, relativePath), "utf8"));
}

function writeJsonAt(root, relativePath, value) {
  writeFileSync(
    join(root, relativePath),
    `${JSON.stringify(value, null, 2)}\n`,
    "utf8",
  );
}

function assertManifestError(code, fn) {
  assert.throws(fn, (error) => {
    assert.ok(error instanceof ManifestError, error?.stack);
    assert.equal(error.code, code);
    return true;
  });
}

// =============================================================================
// Determinism / stable generation
// =============================================================================

test("shadow generation is deterministic and independent of input key order", () => {
  const first = buildShadow().set;
  const second = buildShadow().set;
  assert.equal(canonicalManifestJson(first), canonicalManifestJson(second));

  const shuffledRegistry = reverseObjectKeys(clone(INPUTS.registry));
  shuffledRegistry.interfaces.reverse();
  const shuffledOverlay = reverseObjectKeys(clone(INPUTS.overlay));
  const shuffled = buildShadow({
    registry: shuffledRegistry,
    overlay: shuffledOverlay,
  }).set;
  assert.equal(canonicalManifestJson(shuffled), canonicalManifestJson(first));
  assert.equal(computeManifestHash(shuffled), computeManifestHash(first));
});

test("generated artifact bytes are stable and header is excluded from the hash", () => {
  const first = buildArtifact(INPUTS).artifact;
  const second = buildArtifact(INPUTS).artifact;
  assert.equal(serializeArtifact(first), serializeArtifact(second));
  assert.match(first._generated.notice, /GENERATED/);
  assert.match(first._generated.notice, /DO NOT EDIT/);
  assert.equal(
    first._generated.hashNormalization,
    FEATURE_MANIFEST_HASH_NORMALIZATION,
  );
  assert.equal(
    first._generated.manifestHash,
    computeManifestHash(buildShadow().set),
  );
  const { _generated, ...withoutHeader } = first;
  assert.equal(
    computeManifestHash(withoutHeader),
    computeManifestHash(buildShadow().set),
  );
});

test("21/21 FeatureType set matches the handwritten union and opDsl list", () => {
  const { set } = buildShadow();
  const types = set.entries.map((entry) => entry.type);
  assert.deepEqual(types, [...SUPPORTED_FEATURE_TYPES].sort());
  const handwritten = extractHandwrittenFeatureTypes(REPO_ROOT);
  assert.deepEqual([...handwritten.rpcUnion].sort(), [...types].sort());
  assert.deepEqual([...handwritten.opDsl].sort(), [...types].sort());
  assert.equal(types.length, 21);
});

test("the generated set satisfies every materialized invariant", () => {
  const { set } = buildShadow();
  assert.deepEqual(
    validateFeatureManifestSet(set, {
      registry: INPUTS.registry,
      mode: MANIFEST_MODE_SHADOW,
    }),
    [],
  );
  const commandIds = new Set();
  const toolNames = new Set();
  const testIds = new Set();
  for (const entry of set.entries) {
    assert.equal(entry.capability.key, entry.toolSpec.commandId);
    commandIds.add(entry.toolSpec.commandId);
    toolNames.add(entry.aiSpec.toolName);
    for (const test of entry.tests) {
      testIds.add(test.id);
      assert.notEqual(test.kind, "e2e");
    }
    assert.equal(entry.preview, "none");
    if (entry.risk === "destructive") {
      assert.equal(entry.hitl, "preview+confirm");
    }
    assert.ok(entry.tests.some((test) => test.kind === "dsl"));
    assert.ok(entry.tests.some((test) => test.kind === "negative"));
  }
  assert.equal(commandIds.size, 21);
  assert.equal(toolNames.size, 21);
  assert.equal(testIds.size, 21 * 3);
});

test("anchor uses the frozen interfaceVersion and shared package version", () => {
  const { set } = buildShadow();
  assert.equal(set.contractAnchor.interfaceVersion, "1.88.0");
  assert.equal(set.contractAnchor.sharedPackageVersion, "1.0.0");
  assert.equal(set.contractAnchor.registryVersion, "0.1.0");
  assert.equal(set.manifestSchemaVersion, FEATURE_MANIFEST_SCHEMA_VERSION);
  assert.match(set.contractAnchor.registryRootHash, /^sha256:[0-9a-f]{64}$/);
});

// =============================================================================
// Per-row contractHash / registry root
// =============================================================================

test("every stored registry row contractHash matches recomputation", () => {
  assert.deepEqual(
    materializeRegistryContractHashes(INPUTS.registry, {
      verifyOnly: true,
    }),
    INPUTS.registry,
  );
  assert.equal(
    INPUTS.registry.interfaces.filter((row) => row.contractHash).length,
    EXPECTED_TOTAL_ROWS,
  );
  for (const row of INPUTS.registry.interfaces) {
    assert.equal(row.contractHash, computeRegistryRowContractHash(row));
  }
});

test("per-row contractHash ignores evidence, prose and names but tracks semantics", () => {
  const row = INPUTS.registry.interfaces.find(
    (entry) => entry.interfaceId === "Sketch/trim",
  );
  assert.ok(row);
  const baseline = computeRegistryRowContractHash(row);
  const evidenceOnly = clone(row);
  evidenceOnly.evidenceStatus = "doc-implied";
  evidenceOnly.defaultsEvidence = "changed evidence";
  evidenceOnly.name = "changed name";
  evidenceOnly.onshapeSemantics = "changed prose";
  evidenceOnly.acceptance.realStackRef = "changed evidence";
  evidenceOnly.migration.notes = "changed migration/evidence notes";
  assert.equal(computeRegistryRowContractHash(evidenceOnly), baseline);

  const semantic = clone(row);
  semantic.fieldMetadata[0].default = "changed-default";
  assert.notEqual(computeRegistryRowContractHash(semantic), baseline);
});

test("registryRootHash changes for a non-21 (non-X) row semantic change", () => {
  const baseline = computeRegistryRootHash(INPUTS.registry);
  assert.equal(
    baseline,
    buildShadow().set.contractAnchor.registryRootHash,
  );

  const mutated = clone(INPUTS.registry);
  const row = mutated.interfaces.find(
    (entry) => entry.interfaceId === "Sketch/trim",
  );
  assert.ok(row, "fixture must contain a non-21 PartStudio row");
  row.fieldMetadata[0].default = "changed-default";
  const materialized = materializeRegistryContractHashes(mutated);
  const mutatedRoot = computeRegistryRootHash(materialized);
  assert.notEqual(mutatedRoot, baseline);

  const { set } = buildShadow({ registry: materialized });
  assert.equal(set.contractAnchor.registryRootHash, mutatedRoot);
  assert.notEqual(
    computeManifestHash(set),
    computeManifestHash(buildShadow().set),
  );
});

test("registryRootHash ignores evidence-only changes (MF-T13)", () => {
  const baseline = computeRegistryRootHash(INPUTS.registry);
  const mutated = clone(INPUTS.registry);
  const row = mutated.interfaces.find(
    (entry) => entry.interfaceId === "Sketch/trim",
  );
  assert.ok(row);
  row.evidenceStatus = "doc-implied";
  row.defaultsEvidence = "new live evidence";
  row.acceptance.realStackRef = "evidence/location";
  const materialized = materializeRegistryContractHashes(mutated);
  assert.equal(computeRegistryRootHash(materialized), baseline);
});

test("registryRootHash includes blockedFields (RT-13 root projection)", () => {
  const baseline = computeRegistryRootHash(INPUTS.registry);
  const mutated = clone(INPUTS.registry);
  const row = mutated.interfaces.find(
    (entry) => entry.interfaceId === "Sketch/trim",
  );
  row.blockedFields = ["keepTools"];
  const materialized = materializeRegistryContractHashes(mutated);
  assert.notEqual(computeRegistryRootHash(materialized), baseline);
});

test("familyXRootHash covers the 4 X rows independently", () => {
  const baseline = computeFamilyXRootHash(INPUTS.registry);
  assert.match(baseline, /^sha256:[0-9a-f]{64}$/);
  const mutated = clone(INPUTS.registry);
  const row = mutated.interfaces.find((entry) => entry.family === "X");
  row.fieldMetadata = [];
  const materialized = materializeRegistryContractHashes(mutated);
  assert.notEqual(computeFamilyXRootHash(materialized), baseline);
});

// =============================================================================
// sketchManifest inclusion
// =============================================================================

test("sketchManifest is present in the shadow set and enters the v2 hash", () => {
  const { set } = buildShadow();
  assert.ok(set.sketchManifest);
  assert.equal(set.sketchManifest.status, "not-frozen");
  assert.ok(set.sketchManifest.interfaceIds.length > 0);
  assert.equal(
    Object.keys(set.sketchManifest.contractHash).length,
    set.sketchManifest.interfaceIds.length,
  );

  const without = clone(set);
  delete without.sketchManifest;
  assert.notEqual(computeManifestHash(without), computeManifestHash(set));

  const modified = clone(set);
  modified.sketchManifest.status = "frozen";
  assert.notEqual(computeManifestHash(modified), computeManifestHash(set));

  const modifiedIds = clone(set);
  modifiedIds.sketchManifest.interfaceIds = modifiedIds.sketchManifest.interfaceIds.slice(1);
  assert.notEqual(
    computeManifestHash(modifiedIds),
    computeManifestHash(set),
  );
});

// =============================================================================
// Frozen-entry filtering / enforce
// =============================================================================

test("shadow includes all 21 entries even when none are frozen", () => {
  const { set, overlay } = buildShadow();
  assert.equal(set.entries.length, 21);
  const { frozenEntries, report } = evaluateFrozenEntries({
    set,
    registry: INPUTS.registry,
    overlay,
    needsReview: INPUTS.needsReview,
  });
  assert.equal(frozenEntries.length, 0);
  assert.equal(report.length, 21);
  assert.ok(
    report.every((item) =>
      item.reasons.some((reason) => reason.code === "overlay-not-frozen"),
    ),
  );
  assert.ok(
    report.every((item) =>
      item.reasons.some(
        (reason) => reason.code === "param-version-below-one",
      ),
    ),
  );
});

test("enforce from the real unfrozen registry fails closed (not 21/21)", () => {
  assertManifestError("manifest/enforce-incomplete", () =>
    buildFeatureManifestSet({
      registry: INPUTS.registry,
      overlay: INPUTS.overlay,
      needsReview: INPUTS.needsReview,
      interfaceVersion: INPUTS.interfaceVersion,
      sharedPackageVersion: INPUTS.sharedPackageVersion,
      mode: MANIFEST_MODE_ENFORCE,
    }),
  );
});

test("synthetic 21/21-frozen projection produces a valid enforce set", () => {
  const { set } = buildEnforceVectorSet({
    registry: INPUTS.registry,
    overlay: INPUTS.overlay,
    needsReview: { items: [] },
    interfaceVersion: INPUTS.interfaceVersion,
    sharedPackageVersion: INPUTS.sharedPackageVersion,
  });
  assert.equal(set.entries.length, 21);
  assert.ok(set.entries.every((entry) => entry.paramVersion >= 1));
  assert.deepEqual(
    validateFeatureManifestSet(set, {
      registry: materializeRegistryContractHashes(
        (() => {
          const cloned = clone(INPUTS.registry);
          const ids = new Set(
            set.entries.flatMap((entry) => entry.source.interfaceIds),
          );
          for (const row of cloned.interfaces) {
            if (ids.has(row.interfaceId)) {
              row.paramsVersion = 1;
              if (
                row.evidenceStatus === "needs-review" ||
                row.evidenceStatus === "live-required"
              ) {
                row.evidenceStatus = "doc-explicit";
              }
              delete row.blockedFields;
            }
          }
          return materializeRegistryContractHashes(cloned, {
            verifyOnly: false,
          });
        })(),
      ),
      mode: MANIFEST_MODE_ENFORCE,
    }),
    [],
  );
});

test("frozen filter rejects an entry with empty tests even if everything else is frozen", () => {
  const { set } = buildEnforceVectorSet({
    registry: INPUTS.registry,
    overlay: INPUTS.overlay,
    needsReview: { items: [] },
    interfaceVersion: INPUTS.interfaceVersion,
    sharedPackageVersion: INPUTS.sharedPackageVersion,
  });
  const frozenOverlay = clone(INPUTS.overlay);
  for (const entry of Object.values(frozenOverlay.types)) entry.frozen = true;
  const broken = clone(set);
  broken.entries[0].tests = [];
  const { frozenEntries, report } = evaluateFrozenEntries({
    set: broken,
    registry: materializeRegistryContractHashes(
      (() => {
        const cloned = clone(INPUTS.registry);
        const ids = new Set(
          broken.entries.flatMap((entry) => entry.source.interfaceIds),
        );
        for (const row of cloned.interfaces) {
          if (ids.has(row.interfaceId)) {
            row.paramsVersion = 1;
            if (
              row.evidenceStatus === "needs-review" ||
              row.evidenceStatus === "live-required"
            ) {
              row.evidenceStatus = "doc-explicit";
            }
          }
        }
        return materializeRegistryContractHashes(cloned, {
          verifyOnly: false,
        });
      })(),
    ),
    overlay: frozenOverlay,
    needsReview: { items: [] },
  });
  assert.equal(frozenEntries.length, 20);
  assert.ok(
    report
      .find((item) => !item.frozen)
      .reasons.some((reason) => reason.code === "empty-tests"),
  );
});

test("unresolved needs-review items keep an entry unfrozen", () => {
  const { set, overlay } = buildShadow();
  const entry = clone(set.entries.find((item) => item.type === "extrude"));
  entry.paramVersion = 1;
  const frozenSet = clone(set);
  frozenSet.entries = [entry];
  const { frozenEntries, report } = evaluateFrozenEntries({
    set: frozenSet,
    registry: {
      ...INPUTS.registry,
      interfaces: INPUTS.registry.interfaces.map((row) =>
        row.interfaceId === "PartStudio/extrude"
          ? { ...row, paramsVersion: 1 }
          : row,
      ),
    },
    overlay: {
      ...overlay,
      types: {
        ...overlay.types,
        extrude: { ...overlay.types.extrude, frozen: true },
      },
    },
    needsReview: INPUTS.needsReview,
  });
  assert.equal(frozenEntries.length, 0);
  const reasons = report[0].reasons;
  assert.ok(
    reasons.some(
      (reason) =>
        reason.code === "unresolved-needs-review" && reason.id === "NR-007",
    ),
  );
});

// =============================================================================
// Golden vectors
// =============================================================================

test("golden vectors: hashNormalization is v2 and both vectors are present", () => {
  assert.equal(GOLDEN.hashNormalization, FEATURE_MANIFEST_HASH_NORMALIZATION);
  assert.ok(GOLDEN["v2-shadow"]);
  assert.ok(GOLDEN["v2-enforce"]);
  assert.notEqual(
    GOLDEN["v2-shadow"].manifestHash,
    GOLDEN["v2-enforce"].manifestHash,
  );
});

test("golden vector v2-shadow matches stable canonical bytes", () => {
  const { set } = buildShadow();
  const canonical = canonicalManifestJson(set);
  assert.equal(
    computeManifestHash(set),
    GOLDEN["v2-shadow"].manifestHash,
    "v2-shadow hash drift: recompute intentionally with --vector v2-shadow",
  );
  assert.equal(
    Buffer.byteLength(canonical, "utf8"),
    GOLDEN["v2-shadow"].canonicalByteLength,
  );
  assert.equal(set.entries.length, GOLDEN["v2-shadow"].entryCount);
  assert.equal(
    set.entries.filter((entry) => entry.paramVersion >= 1).length,
    GOLDEN["v2-shadow"].frozenCount,
  );
  assert.equal(
    buildArtifact(INPUTS).artifact._generated.manifestHash,
    GOLDEN["v2-shadow"].manifestHash,
  );
});

test("golden vector v2-enforce matches the provisional frozen projection", () => {
  const { set } = buildEnforceVectorSet({
    registry: INPUTS.registry,
    overlay: INPUTS.overlay,
    needsReview: { items: [] },
    interfaceVersion: INPUTS.interfaceVersion,
    sharedPackageVersion: INPUTS.sharedPackageVersion,
  });
  const canonical = canonicalManifestJson(set);
  assert.equal(
    computeManifestHash(set),
    GOLDEN["v2-enforce"].manifestHash,
    "v2-enforce hash drift: recompute intentionally with --vector v2-enforce",
  );
  assert.equal(
    Buffer.byteLength(canonical, "utf8"),
    GOLDEN["v2-enforce"].canonicalByteLength,
  );
  assert.equal(set.entries.length, 21);
  assert.equal(
    set.entries.filter((entry) => entry.paramVersion >= 1).length,
    21,
  );
});

test("the v1 golden vector is historical and is not the v2 recipe", () => {
  const v1Canonical =
    '{"contractAnchor":{"interfaceVersion":"0.0.0","sharedPackageVersion":"0.0.0"},"entries":[],"manifestSchemaVersion":"0","manifestVersion":"0.0.0-hash-vector","migrations":[]}';
  const v1Hash = `sha256:${createHash("sha256")
    .update(v1Canonical, "utf8")
    .digest("hex")}`;
  assert.equal(
    v1Hash,
    "sha256:261dddfceef64c5d7bc4713a44556c397353ce0053dbc56fca69156edd18e817",
  );
  assert.notEqual(v1Hash, GOLDEN["v2-shadow"].manifestHash);
  assert.notEqual(v1Hash, GOLDEN["v2-enforce"].manifestHash);
});

test("CLI vector commands reproduce the golden records", () => {
  for (const name of ["v2-shadow", "v2-enforce"]) {
    const result = run([CLI, "--vector", name]);
    assert.equal(result.status, 0, result.stderr);
    const record = JSON.parse(result.stdout);
    assert.equal(record.hashNormalization, GOLDEN.hashNormalization);
    assert.equal(record.manifestHash, GOLDEN[name].manifestHash);
    assert.equal(
      record.canonicalByteLength,
      GOLDEN[name].canonicalByteLength,
    );
    assert.equal(record.entryCount, GOLDEN[name].entryCount);
  }
});

// =============================================================================
// Unknown/duplicate rows and overlay double-write
// =============================================================================

test("duplicate registry interfaceId is rejected", () => {
  const mutated = clone(INPUTS.registry);
  // Keep the 126-row count intact so the duplicate-specific guard fires.
  mutated.interfaces[1] = clone(mutated.interfaces[0]);
  assertManifestError("manifest/registry-row-duplicate", () =>
    validateRegistryForManifest(mutated),
  );
});

test("a non-122/non-X row count is rejected", () => {
  const mutated = clone(INPUTS.registry);
  mutated.interfaces = mutated.interfaces.filter(
    (row) => row.interfaceId !== "Sketch/trim",
  );
  assertManifestError("manifest/registry-row-count", () =>
    validateRegistryForManifest(mutated),
  );
  assert.equal(EXPECTED_NON_X_ROWS, 122);
});

test("missing registryVersion is rejected", () => {
  const mutated = clone(INPUTS.registry);
  delete mutated.registryVersion;
  assertManifestError("manifest/invalid-input", () =>
    validateRegistryForManifest(mutated),
  );
});

test("stale/missing per-row contractHash is rejected", () => {
  const stale = clone(INPUTS.registry);
  stale.interfaces[0].contractHash = `sha256:${"0".repeat(64)}`;
  assertManifestError("manifest/registry-contract-hash-mismatch", () =>
    validateRegistryForManifest(stale),
  );
  const missing = clone(INPUTS.registry);
  delete missing.interfaces[0].contractHash;
  assertManifestError("manifest/registry-contract-hash-missing", () =>
    validateRegistryForManifest(missing),
  );
});

test("overlay unknown/missing types and unknown interfaces are rejected", () => {
  const unknownType = clone(INPUTS.overlay);
  unknownType.types.notAFeature = clone(unknownType.types.extrude);
  assertManifestError("manifest/overlay-type-count", () =>
    validateOverlay(unknownType, INPUTS.registry),
  );

  const missingType = clone(INPUTS.overlay);
  delete missingType.types.extrude;
  // Keep the count at 21 so the missing-type guard (not the count guard) fires.
  missingType.types.notAFeature = clone(INPUTS.overlay.types.extrude);
  assertManifestError("manifest/overlay-missing-type", () =>
    validateOverlay(missingType, INPUTS.registry),
  );

  const unknownInterface = clone(INPUTS.overlay);
  unknownInterface.types.extrude.interfaceIds = ["PartStudio/not_real"];
  assertManifestError("manifest/overlay-unknown-interface", () =>
    validateOverlay(unknownInterface, INPUTS.registry),
  );
});

test("overlay X rows and duplicated interface ids are rejected", () => {
  const xRow = clone(INPUTS.overlay);
  xRow.types.extrude.interfaceIds = ["PartStudio/variable"];
  assertManifestError("manifest/overlay-x-interface", () =>
    validateOverlay(xRow, INPUTS.registry),
  );

  const duplicate = clone(INPUTS.overlay);
  duplicate.types.mirror.interfaceIds = [
    "PartStudio/mirror",
    "PartStudio/mirror",
  ];
  assertManifestError("manifest/overlay-duplicate-interface", () =>
    validateOverlay(duplicate, INPUTS.registry),
  );
});

test("overlay cannot double-write registry semantics", () => {
  const mutated = clone(INPUTS.overlay);
  mutated.types.extrude.paramsSchema = { type: "object" };
  assertManifestError("manifest/overlay-registry-overlap", () =>
    validateOverlay(mutated, INPUTS.registry),
  );
});

test("overlay top-level unknown fields are rejected", () => {
  const mutated = clone(INPUTS.overlay);
  mutated.unexpected = true;
  assertManifestError("manifest/invalid-overlay", () =>
    validateOverlay(mutated, INPUTS.registry),
  );
});

test("duplicate command ids, AI tool names and capability mismatches are rejected", () => {
  const duplicateCommand = clone(INPUTS.overlay);
  duplicateCommand.types.hole.toolSpec.commandId =
    duplicateCommand.types.fillet.toolSpec.commandId;
  assertManifestError("manifest/overlay-duplicate-command", () =>
    validateOverlay(duplicateCommand, INPUTS.registry),
  );

  const capabilityMismatch = clone(INPUTS.overlay);
  capabilityMismatch.types.extrude.capability = { key: "not.extrude" };
  assertManifestError("manifest/invalid-overlay", () =>
    validateOverlay(capabilityMismatch, INPUTS.registry),
  );

  const destructive = clone(INPUTS.overlay);
  destructive.types.extrude.risk = "destructive";
  destructive.types.extrude.hitl = "none";
  assertManifestError("manifest/invalid-overlay", () =>
    validateOverlay(destructive, INPUTS.registry),
  );
});

test("set validation catches duplicate entry types and missing types", () => {
  const { set } = buildShadow();
  const duplicated = clone(set);
  duplicated.entries[1] = clone(duplicated.entries[0]);
  const errors = validateFeatureManifestSet(duplicated, {
    registry: INPUTS.registry,
    mode: MANIFEST_MODE_SHADOW,
  });
  assert.ok(errors.some((message) => message.includes("is duplicated")));
  assert.ok(errors.some((message) => message.includes("missing FeatureTypes")));
});

// =============================================================================
// Shadow diff behavior
// =============================================================================

test("shadow diff reports in-sync and exits 0 on the real repository", () => {
  const report = buildShadowReport({ root: REPO_ROOT });
  assert.equal(report.status, "in-sync");
  assert.deepEqual(report.differences, []);
  assert.ok(report.handwritten.every((check) => check.matches));
  const result = run([SHADOW_CLI]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /Result: IN SYNC/);
});

test("shadow diff reports artifact drift without failing (exit 0)", (t) => {
  const root = fixtureRoot(t);
  const artifact = readJsonAt(root, PATHS.artifact);
  artifact.manifestVersion = "9.9.9";
  writeJsonAt(root, PATHS.artifact, artifact);

  const report = buildShadowReport({ root });
  assert.equal(report.status, "drift");
  assert.ok(report.differences.length > 0);
  const result = run([SHADOW_CLI, "--root", root]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /DRIFT \(shadow only/);
});

test("shadow diff reports a missing artifact without failing (exit 0)", (t) => {
  const root = fixtureRoot(t);
  rmSync(join(root, PATHS.artifact));
  const result = run([SHADOW_CLI, "--root", root]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /artifact missing/i);
});

test("shadow diff warns on handwritten type drift without failing (exit 0)", (t) => {
  const root = fixtureRoot(t);
  const rpcPath = join(root, PATHS.rpcSource);
  const source = readFileSync(rpcPath, "utf8").replace(
    '| "draft";',
    ';',
  );
  writeFileSync(rpcPath, source, "utf8");
  const report = buildShadowReport({ root });
  assert.ok(
    report.handwritten.some((check) => check.label === "LubanFeatureType" && !check.matches),
  );
  assert.ok(report.warnings.some((warning) => warning.includes("drift")));
  const result = run([SHADOW_CLI, "--root", root]);
  assert.equal(result.status, 0, result.stderr);
});

test("shadow diff exits nonzero only for invalid inputs", (t) => {
  const root = fixtureRoot(t);
  const registry = readJsonAt(root, PATHS.registry);
  registry.interfaces.push(clone(registry.interfaces[0]));
  writeJsonAt(root, PATHS.registry, registry);
  const result = run([SHADOW_CLI, "--root", root]);
  assert.equal(result.status, 2, result.stderr);
});

test("generator --check fails on stale artifact; --update rewrites it", (t) => {
  const root = fixtureRoot(t);
  const artifact = readJsonAt(root, PATHS.artifact);
  artifact.manifestVersion = "9.9.9";
  writeJsonAt(root, PATHS.artifact, artifact);

  const stale = run([CLI, "--root", root, "--check"]);
  assert.equal(stale.status, 1, stale.stderr);

  const updated = run([CLI, "--root", root, "--update"]);
  assert.equal(updated.status, 0, updated.stderr);
  const fresh = run([CLI, "--root", root, "--check"]);
  assert.equal(fresh.status, 0, fresh.stderr);
});

// =============================================================================
// Canonicalization
// =============================================================================

test("canonical JSON sorts keys, normalizes NFC, folds -0 and rejects invalid values", () => {
  assert.equal(
    canonicalJson({ b: 1, a: [true, null, "x"] }),
    '{"a":[true,null,"x"],"b":1}',
  );
  assert.equal(canonicalJson({ a: -0 }), '{"a":0}');
  assert.equal(canonicalJson({ a: "é" }), '{"a":"é"}');
  assert.throws(() => canonicalJson(NaN), /non-finite/);
  assert.throws(() => canonicalJson(Infinity), /non-finite/);
  assert.throws(() => canonicalJson("\ud800"), /lone surrogate/);
  assert.throws(() => canonicalJson(undefined), /unsupported/);
});

// =============================================================================
// Mapping parity with the legacy generator helper
// =============================================================================

test("overlay interfaceIds match the legacy FeatureType<->interface mapping", () => {
  const source = readFileSync(
    join(REPO_ROOT, "scripts", "generate-part-studio-interface-registry.mjs"),
    "utf8",
  );
  const mappingMatch = source.match(
    /const LEGACY_BY_INTERFACE = \{([\s\S]*?)\n\};/,
  );
  assert.ok(mappingMatch, "LEGACY_BY_INTERFACE mapping must exist");
  const legacyToTypes = {};
  for (const pair of mappingMatch[1].matchAll(/"([^"]+)"\s*:\s*\[([^\]]*)\]/g)) {
    const interfaceId = pair[1];
    const types = [...pair[2].matchAll(/"([^"]+)"/g)].map((match) => match[1]);
    for (const type of types) legacyToTypes[type] = [interfaceId];
  }
  const typesMatch = source.match(/const ALL_LEGACY_TYPES = \[([\s\S]*?)\];/);
  assert.ok(typesMatch);
  const allLegacyTypes = [...typesMatch[1].matchAll(/"([^"]+)"/g)].map(
    (match) => match[1],
  );
  assert.deepEqual(
    [...allLegacyTypes].sort(),
    [...SUPPORTED_FEATURE_TYPES].sort(),
  );
  for (const type of SUPPORTED_FEATURE_TYPES) {
    assert.deepEqual(
      INPUTS.overlay.types[type].interfaceIds,
      legacyToTypes[type],
      `${type} mapping drifted from the legacy helper`,
    );
  }
});
