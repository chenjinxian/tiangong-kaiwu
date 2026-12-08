/**
 * File-system/IO layer for the Feature Manifest shadow generator (S1).
 *
 * All readers are deterministic: repository-relative paths, no network,
 * no clock, no hostname. The interface version anchor is derived from the
 * frozen cross-repo contract (`docs/architecture/contract-freeze.json`) and
 * cross-checked against the RPC source's `static interfaceVersion` literal.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  MANIFEST_MODE_SHADOW,
  ManifestError,
  SUPPORTED_FEATURE_TYPES,
  buildFeatureManifestSet,
  buildShadowArtifact,
  canonicalJson,
  canonicalManifestJson,
  computeManifestHash,
  serializeArtifact,
  stripGenerated,
  validateFeatureManifestSet,
} from "./core.mjs";

export const REPO_ROOT = resolve(
  dirname(fileURLToPath(import.meta.url)),
  "..",
  "..",
);

export const PATHS = Object.freeze({
  registry: "docs/parity/part-studio-interface-registry.json",
  overlay: "docs/parity/feature-manifest-overlay.json",
  needsReview: "docs/parity/part-studio-interface-needs-review.json",
  contractFreeze: "docs/architecture/contract-freeze.json",
  sharedPackage: "luban-cad/packages/shared/package.json",
  artifact:
    "luban-cad/packages/shared/src/generated/feature-manifest.json",
  rpcSource: "luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts",
  opDsl: "luban-cad/packages/shared/src/opDsl.ts",
  goldenVectors: "scripts/feature-manifest/golden-vectors.json",
});

export function resolveRoot(root) {
  return root === undefined ? REPO_ROOT : resolve(root);
}

function readText(root, relativePath) {
  const absolute = join(root, relativePath);
  try {
    return readFileSync(absolute, "utf8");
  } catch (error) {
    throw new ManifestError(
      "manifest/io",
      `cannot read ${relativePath}: ${error.message}`,
    );
  }
}

export function readJson(root, relativePath) {
  const text = readText(root, relativePath);
  try {
    return JSON.parse(text);
  } catch {
    throw new ManifestError(
      "manifest/io",
      `cannot parse JSON at ${relativePath}`,
    );
  }
}

export function writeJson(root, relativePath, value) {
  const absolute = join(root, relativePath);
  mkdirSync(dirname(absolute), { recursive: true });
  writeFileSync(
    absolute,
    typeof value === "string" ? value : `${JSON.stringify(value, null, 2)}\n`,
    "utf8",
  );
}

/**
 * The Feature RPC contract is frozen by docs/architecture/contract-freeze.json.
 * Derive the anchor from that manifest and fail if the source literal drifted.
 */
export function deriveInterfaceVersion(root) {
  const freeze = readJson(root, PATHS.contractFreeze);
  const contract = (freeze.contracts ?? []).find(
    (entry) =>
      entry.interfaceName === "LubanFeatureRpcInterface" &&
      entry.source === PATHS.rpcSource,
  );
  if (contract === undefined) {
    throw new ManifestError(
      "manifest/anchor-missing",
      `contract-freeze.json has no ${PATHS.rpcSource} contract`,
    );
  }
  const source = readText(root, PATHS.rpcSource);
  const match = source.match(
    /static\s+interfaceVersion\s*=\s*"([0-9]+\.[0-9]+\.[0-9]+)"/,
  );
  if (match === null) {
    throw new ManifestError(
      "manifest/anchor-missing",
      "LubanFeatureRpcInterface.ts has no static interfaceVersion literal",
    );
  }
  if (match[1] !== contract.interfaceVersion) {
    throw new ManifestError(
      "manifest/anchor-mismatch",
      `interfaceVersion anchor ${contract.interfaceVersion} != source ${match[1]} (run check-contract-freeze)`,
    );
  }
  return contract.interfaceVersion;
}

export function deriveSharedPackageVersion(root) {
  const packageJson = readJson(root, PATHS.sharedPackage);
  if (typeof packageJson.version !== "string") {
    throw new ManifestError(
      "manifest/shared-version-missing",
      "@luban-cad/shared package.json has no version",
    );
  }
  return packageJson.version;
}

export function loadInputs(root = REPO_ROOT) {
  const resolved = resolveRoot(root);
  return {
    root: resolved,
    registry: readJson(resolved, PATHS.registry),
    overlay: readJson(resolved, PATHS.overlay),
    needsReview: readJson(resolved, PATHS.needsReview),
    interfaceVersion: deriveInterfaceVersion(resolved),
    sharedPackageVersion: deriveSharedPackageVersion(resolved),
  };
}

export function buildShadowSet(inputs) {
  return buildFeatureManifestSet({
    registry: inputs.registry,
    overlay: inputs.overlay,
    needsReview: inputs.needsReview,
    interfaceVersion: inputs.interfaceVersion,
    sharedPackageVersion: inputs.sharedPackageVersion,
    mode: MANIFEST_MODE_SHADOW,
  });
}

export function loadArtifact(root = REPO_ROOT, artifactPath = PATHS.artifact) {
  const resolved = resolveRoot(root);
  if (!existsSync(join(resolved, artifactPath))) return undefined;
  return readJson(resolved, artifactPath);
}

export function buildArtifact(inputs) {
  const { set, overlay } = buildShadowSet(inputs);
  return {
    artifact: buildShadowArtifact({
      set,
      overlay,
      registry: inputs.registry,
      needsReview: inputs.needsReview,
    }),
    set,
  };
}

export function writeArtifact(
  root,
  artifact,
  artifactPath = PATHS.artifact,
) {
  writeJson(root, artifactPath, serializeArtifact(artifact));
}

// =============================================================================
// Handwritten surface extraction (shadow comparison only)
// =============================================================================

export function extractHandwrittenFeatureTypes(
  root = REPO_ROOT,
  options = {},
) {
  const resolved = resolveRoot(root);
  const rpcPath = options.rpcPath ?? PATHS.rpcSource;
  const opDslPath = options.opDslPath ?? PATHS.opDsl;
  const rpcSource = readText(resolved, rpcPath);
  const opDslSource = readText(resolved, opDslPath);

  const unionMatch = rpcSource.match(
    /export\s+type\s+LubanFeatureType\s*=([\s\S]*?);/,
  );
  if (unionMatch === null) {
    throw new ManifestError(
      "manifest/handwritten-missing",
      `${rpcPath}: cannot find LubanFeatureType union`,
    );
  }
  const rpcUnion = [...unionMatch[1].matchAll(/"([^"]+)"/g)].map(
    (match) => match[1],
  );

  const opDslMatch = opDslSource.match(
    /const\s+FEATURE_TYPES\s*:[^=]*=\s*\[([\s\S]*?)\];/,
  );
  if (opDslMatch === null) {
    throw new ManifestError(
      "manifest/handwritten-missing",
      `${opDslPath}: cannot find FEATURE_TYPES array`,
    );
  }
  const opDslBody = opDslMatch[1].replace(/\/\/[^\n]*/g, "");
  const opDsl = [...opDslBody.matchAll(/"([^"]+)"/g)].map(
    (match) => match[1],
  );

  return { rpcUnion, opDsl };
}

function compareTypeSets(label, expected, actual) {
  const expectedSet = new Set(expected);
  const actualSet = new Set(actual);
  const missing = [...expectedSet]
    .filter((type) => !actualSet.has(type))
    .sort();
  const extra = [...actualSet]
    .filter((type) => !expectedSet.has(type))
    .sort();
  return {
    label,
    matches: missing.length === 0 && extra.length === 0,
    expectedCount: expectedSet.size,
    actualCount: actualSet.size,
    missing,
    extra,
  };
}

// =============================================================================
// Shadow diff (non-blocking S1)
// =============================================================================

function diffEntries(generatedSet, artifactSet) {
  const differences = [];
  if (generatedSet.manifestVersion !== artifactSet.manifestVersion) {
    differences.push("manifestVersion");
  }
  if (
    canonicalJson(generatedSet.contractAnchor) !==
    canonicalJson(artifactSet.contractAnchor)
  ) {
    differences.push("contractAnchor");
  }
  const generatedSketch =
    generatedSet.sketchManifest === undefined
      ? "<absent>"
      : canonicalJson(generatedSet.sketchManifest);
  const artifactSketch =
    artifactSet.sketchManifest === undefined
      ? "<absent>"
      : canonicalJson(artifactSet.sketchManifest);
  if (generatedSketch !== artifactSketch) {
    differences.push("sketchManifest");
  }
  if (
    canonicalJson(generatedSet.migrations ?? []) !==
    canonicalJson(artifactSet.migrations ?? [])
  ) {
    differences.push("migrations");
  }
  const generatedByType = new Map(
    generatedSet.entries.map((entry) => [entry.type, entry]),
  );
  const artifactByType = new Map(
    artifactSet.entries.map((entry) => [entry.type, entry]),
  );
  const missing = [...generatedByType.keys()].filter(
    (type) => !artifactByType.has(type),
  );
  const extra = [...artifactByType.keys()].filter(
    (type) => !generatedByType.has(type),
  );
  if (missing.length > 0) differences.push(`missing entries: ${missing.join(", ")}`);
  if (extra.length > 0) differences.push(`extra entries: ${extra.join(", ")}`);
  for (const [type, entry] of generatedByType) {
    const artifactEntry = artifactByType.get(type);
    if (artifactEntry === undefined) continue;
    if (canonicalJson(entry) !== canonicalJson(artifactEntry)) {
      differences.push(`entry:${type}`);
    }
  }
  return differences;
}

export function buildShadowReport({ root = REPO_ROOT, artifactPath = PATHS.artifact }) {
  const resolved = resolveRoot(root);
  const inputs = loadInputs(resolved);
  const { artifact: generatedArtifact, set } = buildArtifact(inputs);
  const generatedHash = computeManifestHash(set);
  const artifact = loadArtifact(resolved, artifactPath);
  const handwritten = extractHandwrittenFeatureTypes(resolved);
  const generatedTypes = set.entries.map((entry) => entry.type);

  const surfaceChecks = [
    compareTypeSets(
      "LubanFeatureType",
      SUPPORTED_FEATURE_TYPES,
      handwritten.rpcUnion,
    ),
    compareTypeSets(
      "opDsl.FEATURE_TYPES",
      SUPPORTED_FEATURE_TYPES,
      handwritten.opDsl,
    ),
  ];

  const warnings = [];
  const v0LowerCommandId = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/;
  const nonV0CommandIds = set.entries
    .filter((entry) => !v0LowerCommandId.test(entry.toolSpec.commandId))
    .map((entry) => entry.toolSpec.commandId);
  if (nonV0CommandIds.length > 0) {
    warnings.push(
      `commandId casing differs from FEATURE-MANIFEST-V0 (lowercase) and needs the S0/ARB decision: ${nonV0CommandIds.join(", ")}`,
    );
  }
  const report = {
    kind: "feature-manifest-shadow-diff",
    mode: MANIFEST_MODE_SHADOW,
    blocking: false,
    generated: {
      entryCount: set.entries.length,
      manifestHash: generatedHash,
      frozen: generatedArtifact._generated.frozen,
      registryVersion: set.contractAnchor.registryVersion,
      registryRootHash: set.contractAnchor.registryRootHash,
      interfaceVersion: set.contractAnchor.interfaceVersion,
      sharedPackageVersion: set.contractAnchor.sharedPackageVersion,
    },
    handwritten: surfaceChecks,
    artifact: undefined,
    differences: [],
    status: "in-sync",
    warnings,
  };

  for (const check of surfaceChecks) {
    if (!check.matches) {
      warnings.push(
        `${check.label} drift: missing=[${check.missing.join(
          ",",
        )}] extra=[${check.extra.join(",")}]`,
      );
    }
  }
  if (
    handwritten.rpcUnion.length !== SUPPORTED_FEATURE_TYPES.length ||
    handwritten.opDsl.length !== SUPPORTED_FEATURE_TYPES.length
  ) {
    warnings.push(
      "handwritten surface counts differ from the 21-type manifest set",
    );
  }
  if (generatedTypes.length !== SUPPORTED_FEATURE_TYPES.length) {
    warnings.push("generated set does not contain 21 entries");
  }

  if (artifact === undefined) {
    report.artifact = { path: artifactPath, present: false };
    report.differences.push("artifact missing");
    report.status = "drift";
    return report;
  }

  const artifactSet = stripGenerated(artifact);
  const artifactHeader = artifact._generated ?? {};
  const artifactHash = computeManifestHash(artifactSet);
  const canonicalEqual =
    canonicalManifestJson(set) === canonicalManifestJson(artifactSet);
  const differences = canonicalEqual ? [] : diffEntries(set, artifactSet);
  const artifactErrors = validateFeatureManifestSet(artifactSet, {
    registry: inputs.registry,
    mode: MANIFEST_MODE_SHADOW,
  });
  for (const error of artifactErrors) {
    differences.push(`artifact validation: ${error}`);
  }
  if (artifactHeader.manifestHash !== generatedHash) {
    differences.push("artifact _generated.manifestHash is stale");
  }
  if (artifactHash !== generatedHash) {
    differences.push("artifact canonical manifest hash differs");
  }
  if (artifactHeader.registryRootHash !== set.contractAnchor.registryRootHash) {
    differences.push("artifact _generated.registryRootHash is stale");
  }
  report.artifact = {
    path: artifactPath,
    present: true,
    entryCount: Array.isArray(artifactSet.entries)
      ? artifactSet.entries.length
      : 0,
    manifestHash: artifactHash,
    recordedManifestHash: artifactHeader.manifestHash,
  };
  report.differences = differences;
  if (differences.length > 0) report.status = "drift";
  return report;
}

export function formatShadowReport(report) {
  const lines = [];
  lines.push("Feature Manifest shadow diff (S1; non-blocking)");
  lines.push(
    `Generated: ${report.generated.entryCount} entries; manifestHash ${report.generated.manifestHash}`,
  );
  lines.push(
    `Contract anchor: interfaceVersion ${report.generated.interfaceVersion}; sharedPackageVersion ${report.generated.sharedPackageVersion}; registryVersion ${report.generated.registryVersion}; registryRootHash ${report.generated.registryRootHash}`,
  );
  lines.push(
    `Frozen: ${report.generated.frozen.count}/${report.generated.frozen.total}`,
  );
  for (const check of report.handwritten) {
    lines.push(
      `Handwritten ${check.label}: ${check.matches ? "match" : "DRIFT"} (${check.actualCount})`,
    );
  }
  if (report.artifact?.present === false) {
    lines.push(`Checked-in artifact: MISSING (${report.artifact.path})`);
  } else if (report.artifact !== undefined) {
    lines.push(
      `Checked-in artifact: ${report.artifact.entryCount} entries; manifestHash ${report.artifact.manifestHash}`,
    );
  }
  if (report.differences.length === 0) {
    lines.push("Artifact drift: none");
  } else {
    lines.push(`Artifact drift: ${report.differences.length} difference(s)`);
    for (const difference of report.differences) {
      lines.push(`  - ${difference}`);
    }
  }
  for (const warning of report.warnings) lines.push(`WARNING: ${warning}`);
  lines.push(
    `Result: ${report.status === "in-sync" ? "IN SYNC" : "DRIFT (shadow only; build/enforce not affected)"}`,
  );
  return `${lines.join("\n")}\n`;
}
