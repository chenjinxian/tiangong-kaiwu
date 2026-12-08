#!/usr/bin/env node
/**
 * Deterministic Feature Manifest shadow generator (ADR-MAP-20 S0/S1).
 *
 * Source of truth:
 *   - docs/parity/part-studio-interface-registry.json (122 non-X + 4 X rows);
 *   - docs/parity/feature-manifest-overlay.json (reviewed executable overlay);
 *   - docs/architecture/contract-freeze.json + the RPC source (anchor);
 *   - luban-cad/packages/shared/package.json (shared package anchor).
 *
 * Generated artifact (checked in, GENERATED, never hand-edited):
 *   luban-cad/packages/shared/src/generated/feature-manifest.json
 *
 * This script is SHADOW tooling. It never writes product data, never registers
 * RPC methods, never changes `interfaceVersion`, and never enforces the
 * manifest at runtime. The default mode is `--check` (no writes).
 *
 * Usage:
 *   node scripts/generate-feature-manifest.mjs --check
 *   node scripts/generate-feature-manifest.mjs --update
 *   node scripts/generate-feature-manifest.mjs --update-registry
 *   node scripts/generate-feature-manifest.mjs --vector v2-shadow
 *   node scripts/generate-feature-manifest.mjs --vector v2-enforce
 *   node scripts/generate-feature-manifest.mjs --print-canonical
 *
 * Exit codes:
 *   0 = match / write completed / vector printed
 *   1 = checked-in artifact drift (intentional changes must use --update)
 *   2 = configuration/generation error (fail closed)
 */

import { parseArgs } from "node:util";

import {
  MANIFEST_MODE_SHADOW,
  ManifestError,
  buildEnforceVectorSet,
  canonicalManifestJson,
  computeManifestHash,
  materializeRegistryContractHashes,
  serializeArtifact,
  sha256Hex,
  formatHash,
  stripGenerated,
  validateFeatureManifestSet,
} from "./feature-manifest/core.mjs";
import {
  PATHS,
  buildArtifact,
  loadArtifact,
  loadInputs,
  resolveRoot,
  writeArtifact,
  writeJson,
} from "./feature-manifest/io.mjs";

function usage() {
  return `Usage: node scripts/generate-feature-manifest.mjs [options]

Options:
  --root <dir>              repository root (default: this checkout)
  --artifact <file>         checked-in artifact path
                            (default: ${PATHS.artifact})
  --check                   regenerate and compare; no writes (default)
  --update                  intentionally rewrite the checked-in artifact
  --update-registry         recompute every registry row contractHash
  --registry-version <v>    with --update-registry: set registryVersion
  --vector <v2-shadow|v2-enforce>
                            print a golden-vector record (bucket 4)
  --print-canonical         print the canonical shadow manifest JSON
  --json                    machine-readable result
`;
}

function printVector(name, set) {
  const canonical = canonicalManifestJson(set);
  return {
    name,
    hashNormalization: "feature-manifest-canonical-json/v2",
    manifestHash: computeManifestHash(set),
    canonicalInputSha256: formatHash(sha256Hex(canonical)),
    canonicalByteLength: Buffer.byteLength(canonical, "utf8"),
    entryCount: set.entries.length,
    frozenCount: set.entries.filter((entry) => entry.paramVersion >= 1).length,
  };
}

function updateRegistry(inputs, registryVersion) {
  const registry = inputs.registry;
  const next = materializeRegistryContractHashes(registry);
  const ordered = {
    schemaVersion: next.schemaVersion,
    registryVersion: registryVersion ?? next.registryVersion,
    source: next.source,
    reconciliation: next.reconciliation,
    interfaces: next.interfaces,
  };
  if (ordered.registryVersion === undefined) {
    throw new ManifestError(
      "manifest/registry-version-missing",
      "registry.registryVersion is required; pass --registry-version <semver> on first use",
    );
  }
  writeJson(inputs.root, PATHS.registry, ordered);
  const changed = next.interfaces.filter(
    (row, index) =>
      registry.interfaces[index].contractHash !== row.contractHash,
  ).length;
  return {
    action: "update-registry",
    registryVersion: ordered.registryVersion,
    rows: next.interfaces.length,
    changed,
    registryPath: PATHS.registry,
  };
}

function main() {
  const { values } = parseArgs({
    options: {
      root: { type: "string" },
      artifact: { type: "string" },
      check: { type: "boolean" },
      update: { type: "boolean" },
      "update-registry": { type: "boolean" },
      "registry-version": { type: "string" },
      vector: { type: "string" },
      "print-canonical": { type: "boolean" },
      json: { type: "boolean" },
    },
    allowPositionals: false,
  });
  if (values.help === true) {
    process.stdout.write(usage());
    return 0;
  }
  const root = resolveRoot(values.root);
  if (values["update-registry"] === true) {
    const inputs = loadInputs(root);
    const result = updateRegistry(inputs, values["registry-version"]);
    process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
    return 0;
  }
  const inputs = loadInputs(root);

  if (values.vector !== undefined) {
    let set;
    let name = values.vector;
    if (name === "v2-shadow") {
      set = buildArtifact(inputs).set;
    } else if (name === "v2-enforce") {
      set = buildEnforceVectorSet({
        registry: inputs.registry,
        overlay: inputs.overlay,
        needsReview: { items: [] },
        interfaceVersion: inputs.interfaceVersion,
        sharedPackageVersion: inputs.sharedPackageVersion,
      }).set;
    } else {
      throw new ManifestError(
        "manifest/vector-unknown",
        `unknown vector "${name}" (expected v2-shadow or v2-enforce)`,
      );
    }
    if (values["print-canonical"] === true) {
      process.stdout.write(`${canonicalManifestJson(set)}\n`);
      return 0;
    }
    const record = printVector(name, set);
    process.stdout.write(`${JSON.stringify(record, null, 2)}\n`);
    return 0;
  }

  const { artifact, set } = buildArtifact(inputs);
  const canonical = canonicalManifestJson(set);
  if (values["print-canonical"] === true) {
    process.stdout.write(`${canonical}\n`);
    return 0;
  }

  const artifactPath = values.artifact ?? PATHS.artifact;
  const existing = loadArtifact(root, artifactPath);
  const expected = serializeArtifact(artifact);
  const expectedCanonical = canonicalManifestJson(set);

  if (values.update === true) {
    writeArtifact(root, artifact, artifactPath);
    const result = {
      action: "update",
      artifact: artifactPath,
      manifestHash: computeManifestHash(set),
      registryRootHash: set.contractAnchor.registryRootHash,
      registryVersion: set.contractAnchor.registryVersion,
      interfaceVersion: set.contractAnchor.interfaceVersion,
      sharedPackageVersion: set.contractAnchor.sharedPackageVersion,
      entryCount: set.entries.length,
      frozenCount: artifact._generated.frozen.count,
    };
    process.stdout.write(
      values.json === true
        ? `${JSON.stringify(result, null, 2)}\n`
        : `Wrote ${artifactPath}\nmanifestHash ${result.manifestHash}\nregistryRootHash ${result.registryRootHash}\n`,
    );
    return 0;
  }

  if (existing === undefined) {
    const message = `checked-in artifact missing: ${artifactPath} (run --update intentionally)`;
    if (values.json === true) {
      process.stdout.write(
        `${JSON.stringify({ action: "check", status: "missing", artifact: artifactPath }, null, 2)}\n`,
      );
    } else {
      process.stderr.write(`${message}\n`);
    }
    return 1;
  }

  const existingSet = stripGenerated(existing);
  const artifactErrors = validateFeatureManifestSet(existingSet, {
    registry: inputs.registry,
    mode: MANIFEST_MODE_SHADOW,
  });
  const existingCanonical = canonicalManifestJson(existingSet);
  const inSync =
    existingCanonical === expectedCanonical &&
    artifactErrors.length === 0 &&
    existing._generated?.manifestHash === computeManifestHash(set);
  if (values.json === true) {
    process.stdout.write(
      `${JSON.stringify(
        {
          action: "check",
          status: inSync ? "in-sync" : "drift",
          artifact: artifactPath,
          manifestHash: computeManifestHash(set),
          checkedInManifestHash:
            existing._generated?.manifestHash ?? undefined,
          artifactErrorCount: artifactErrors.length,
        },
        null,
        2,
      )}\n`,
    );
  } else if (inSync) {
    process.stdout.write(
      `Feature manifest shadow artifact is in sync (${artifactPath})\nmanifestHash ${computeManifestHash(set)}\n`,
    );
  } else {
    process.stderr.write(
      `Feature manifest shadow artifact is stale (${artifactPath})\n` +
        `Artifact validation errors: ${artifactErrors.length}\n` +
        "This is an S1 shadow tool and is not wired into build/enforce.\n" +
        "If the change is intentional, run --update and review the diff.\n",
    );
  }
  return inSync ? 0 : 1;
}

try {
  process.exitCode = main();
} catch (error) {
  if (error instanceof ManifestError) {
    process.stderr.write(`FAIL [${error.code}] ${error.message}\n`);
    if (error.details !== undefined) {
      process.stderr.write(`${JSON.stringify(error.details, null, 2)}\n`);
    }
  } else {
    process.stderr.write(`FAIL ${error.stack ?? error}\n`);
  }
  process.exitCode = 2;
}
