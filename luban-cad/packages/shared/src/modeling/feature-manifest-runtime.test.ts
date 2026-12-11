/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S5-01 Feature Manifest runtime consumer tests (internal, default off).
 *
 * These are pure unit/contract tests: no RPC, backend, BIS, iModel, kernel,
 * clock, randomness or network. They prove the v2 golden hash recomputation,
 * strict fail-closed parsing (duplicates/missing/orphan/unknown fields),
 * tamper detection for entry contract hashes / registryRootHash /
 * sketchManifest, canonical determinism, non-mutation, and the off/shadow/
 * enforce handshake semantics.
 *
 * The golden artifact is read with `node:fs`. This file is intentionally not
 * listed in `tsconfig.test.json` (that typecheck scope has no Node type
 * declarations; `output-revision-leaf.test.ts` and `generateEnv.test.ts`
 * follow the same precedent). Vitest runs it normally.
 *
 * No product wiring, manifest freeze, enforce enablement, Onshape 1:1, Gate,
 * Stage or release is claimed by these tests.
 */

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  canonicalFeatureManifestJson,
  computeFeatureManifestHash,
  DEFAULT_FEATURE_CONTRACT_HANDSHAKE_MODE,
  evaluateFeatureContractHandshake,
  FEATURE_CONTRACT_HANDSHAKE_MODES,
  FEATURE_MANIFEST_RUNTIME_HASH_NORMALIZATION,
  type FeatureManifestArtifactValidationResultV1,
  FeatureManifestRuntimeError,
  type FeatureManifestVerificationResultV1,
  parseFeatureManifestArtifact,
  validateFeatureManifestArtifact,
  verifyFeatureManifestArtifact,
} from './feature-manifest-runtime.js';

const GENERATED_ARTIFACT_URL = new URL(
  '../generated/feature-manifest.json',
  import.meta.url,
);

/**
 * Golden v2-shadow vector recorded in the checked-in generated artifact
 * (`_generated.manifestHash`, generator `feature-manifest-canonical-json/v2`).
 */
const GENERATED_MANIFEST_HASH =
  'sha256:c68e832007d61b4dda4d64c0d61313ec00bb3a1e6eefac0d7965cb0ffcee6cb1';

/** The 21 executable FeatureTypes in the checked-in artifact (test expectation). */
const EXPECTED_TYPES = [
  'booleanAdd',
  'booleanBodies',
  'booleanSubtract',
  'cPlane',
  'chamfer',
  'draft',
  'extrude',
  'faceExtrude',
  'featureMirror',
  'featurePattern',
  'fillet',
  'hole',
  'loft',
  'mirror',
  'moveFace',
  'pattern',
  'revolve',
  'shell',
  'splitPart',
  'sweep',
  'transform',
] as const;

interface MutableArtifact {
  manifestSchemaVersion?: unknown;
  manifestVersion?: unknown;
  contractAnchor?: Record<string, any>;
  entries: any[];
  migrations: any[];
  sketchManifest?: Record<string, any>;
  [key: string]: any;
}

function loadArtifact(): MutableArtifact {
  return JSON.parse(
    readFileSync(GENERATED_ARTIFACT_URL, 'utf8'),
  ) as MutableArtifact;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === 'object') {
    for (const key of Object.keys(value)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
    Object.freeze(value);
  }
  return value;
}

function options(
  extra: Partial<{
    expectedInterfaceVersion: string;
    expectedManifestHash: string;
  }> = {},
): { expectedTypes: readonly string[] } & typeof extra {
  return { expectedTypes: EXPECTED_TYPES, ...extra };
}

function codesOf(
  result:
    | FeatureManifestArtifactValidationResultV1
    | FeatureManifestVerificationResultV1,
): string[] {
  return result.diagnostics.map((diagnostic) => diagnostic.code);
}

function pathsOf(
  result:
    | FeatureManifestArtifactValidationResultV1
    | FeatureManifestVerificationResultV1,
): string[] {
  return result.diagnostics.map((diagnostic) => diagnostic.path);
}

function flipLastHashChar(hash: string): string {
  const last = hash.slice(-1);
  const replacement = last === '0' ? '1' : '0';
  return `${hash.slice(0, -1)}${replacement}`;
}

function canonicalSet(): ReturnType<typeof parseFeatureManifestArtifact> {
  return parseFeatureManifestArtifact(loadArtifact(), options());
}

const HANDSHAKE_HASH = GENERATED_MANIFEST_HASH;

function endpoint(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    interfaceVersion: '1.90.0',
    manifestHash: HANDSHAKE_HASH,
    sharedPackageVersion: '1.0.0',
    ...overrides,
  };
}

// =============================================================================
// Golden hash / canonicalization
// =============================================================================

describe('S5-01 feature manifest runtime: golden hash', () => {
  it('recomputes the checked-in v2-shadow manifestHash byte-for-byte', () => {
    const artifact = loadArtifact();
    const result = verifyFeatureManifestArtifact(artifact, options());
    expect(result.ok).toBe(true);
    expect(result.diagnostics).toEqual([]);
    expect(result.manifestHash).toBe(GENERATED_MANIFEST_HASH);
    expect(result.recordedManifestHash).toBe(GENERATED_MANIFEST_HASH);
    expect(result.artifact?.set.entries).toHaveLength(21);
    expect(result.artifact?.generated?.hashNormalization).toBe(
      FEATURE_MANIFEST_RUNTIME_HASH_NORMALIZATION,
    );
  });

  it('parses the 21-type set and requires the caller-supplied expected set', () => {
    const parsed = canonicalSet();
    expect(parsed.set.entries.map((entry) => entry.type)).toEqual(
      [...EXPECTED_TYPES],
    );
    const missingOptions = validateFeatureManifestArtifact(
      loadArtifact(),
      undefined,
    );
    expect(missingOptions.ok).toBe(false);
    expect(codesOf(missingOptions)).toContain('manifest-runtime/invalid-field');
    expect(pathsOf(missingOptions)).toContain('options');
    const emptyExpected = validateFeatureManifestArtifact(loadArtifact(), {
      expectedTypes: [],
    });
    expect(emptyExpected.ok).toBe(false);
    expect(codesOf(emptyExpected)).toContain(
      'manifest-runtime/invalid-input',
    );
  });

  it('is deterministic under shuffled entries and interfaceIds', () => {
    const artifact = loadArtifact();
    const parsed = parseFeatureManifestArtifact(artifact, options());
    const shuffled = loadArtifact();
    shuffled.entries = [...shuffled.entries]
      .reverse()
      .map((entry) => ({
        ...entry,
        source: {
          ...entry.source,
          interfaceIds: [...entry.source.interfaceIds].reverse(),
        },
      }));
    const parsedShuffled = parseFeatureManifestArtifact(shuffled, options());
    expect(canonicalFeatureManifestJson(parsedShuffled.set)).toBe(
      canonicalFeatureManifestJson(parsed.set),
    );
    expect(computeFeatureManifestHash(parsedShuffled.set)).toBe(
      GENERATED_MANIFEST_HASH,
    );
  });

  it('does not mutate its input (deep-frozen artifact)', () => {
    const artifact = deepFreeze(loadArtifact());
    const before = JSON.stringify(artifact);
    const parsed = parseFeatureManifestArtifact(artifact, options());
    expect(JSON.stringify(artifact)).toBe(before);
    expect(computeFeatureManifestHash(parsed.set)).toBe(
      GENERATED_MANIFEST_HASH,
    );
  });

  it('rejects a set that still carries the generated header', () => {
    expect(() => computeFeatureManifestHash(loadArtifact() as never)).toThrow(
      expect.objectContaining({
        code: 'manifest-runtime/generated-header',
      }),
    );
  });
});

// =============================================================================
// Tamper detection (hash-covered semantics)
// =============================================================================

describe('S5-01 feature manifest runtime: tamper detection', () => {
  it('detects a tampered entry source.contractHash', () => {
    const tampered = loadArtifact();
    const source = tampered.entries[0].source;
    const interfaceId = source.interfaceIds[0];
    source.contractHash[interfaceId] = flipLastHashChar(
      source.contractHash[interfaceId],
    );
    const result = verifyFeatureManifestArtifact(tampered, options());
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toContain('manifest-runtime/hash-mismatch');
    expect(pathsOf(result)).toContain('artifact._generated.manifestHash');
    expect(result.manifestHash).not.toBe(GENERATED_MANIFEST_HASH);
    expect(result.recordedManifestHash).toBe(GENERATED_MANIFEST_HASH);
  });

  it('detects a tampered contractAnchor.registryRootHash', () => {
    const tampered = loadArtifact();
    tampered.contractAnchor.registryRootHash = flipLastHashChar(
      tampered.contractAnchor.registryRootHash,
    );
    const result = verifyFeatureManifestArtifact(tampered, options());
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toContain('manifest-runtime/hash-mismatch');
    expect(result.manifestHash).not.toBe(GENERATED_MANIFEST_HASH);
  });

  it('detects a tampered sketchManifest status', () => {
    const tampered = loadArtifact();
    tampered.sketchManifest.status = 'frozen';
    const result = verifyFeatureManifestArtifact(tampered, options());
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toContain('manifest-runtime/hash-mismatch');
    expect(result.manifestHash).not.toBe(GENERATED_MANIFEST_HASH);
  });

  it('includes sketchManifest in the hash (removal changes the hash)', () => {
    const tampered = loadArtifact();
    const withSketch = parseFeatureManifestArtifact(tampered, options());
    delete tampered.sketchManifest;
    const withoutSketch = parseFeatureManifestArtifact(tampered, options());
    expect(computeFeatureManifestHash(withoutSketch.set)).not.toBe(
      computeFeatureManifestHash(withSketch.set),
    );
    const result = verifyFeatureManifestArtifact(tampered, options());
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toContain('manifest-runtime/hash-mismatch');
  });

  it('detects a tampered sketch contractHash value', () => {
    const tampered = loadArtifact();
    const sketch = tampered.sketchManifest;
    const interfaceId = sketch.interfaceIds[0];
    sketch.contractHash[interfaceId] = flipLastHashChar(
      sketch.contractHash[interfaceId],
    );
    const result = verifyFeatureManifestArtifact(tampered, options());
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toContain('manifest-runtime/hash-mismatch');
  });

  it('accepts an explicit expectedManifestHash match and rejects a mismatch', () => {
    const artifact = loadArtifact();
    const matching = verifyFeatureManifestArtifact(
      artifact,
      options({ expectedManifestHash: GENERATED_MANIFEST_HASH }),
    );
    expect(matching.ok).toBe(true);
    const mismatching = verifyFeatureManifestArtifact(
      artifact,
      options({ expectedManifestHash: flipLastHashChar(GENERATED_MANIFEST_HASH) }),
    );
    expect(mismatching.ok).toBe(false);
    expect(pathsOf(mismatching)).toContain('options.expectedManifestHash');
  });
});

// =============================================================================
// Strict structural parsing
// =============================================================================

describe('S5-01 feature manifest runtime: strict parsing', () => {
  it('rejects duplicate FeatureTypes', () => {
    const tampered = loadArtifact();
    tampered.entries[1].type = tampered.entries[0].type;
    const result = validateFeatureManifestArtifact(tampered, options());
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toContain('manifest-runtime/duplicate-type');
    expect(codesOf(result)).toContain('manifest-runtime/missing-type');
  });

  it('rejects a missing FeatureType and the wrong entry count', () => {
    const tampered = loadArtifact();
    tampered.entries.pop();
    const result = validateFeatureManifestArtifact(tampered, options());
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toContain('manifest-runtime/entry-count');
    expect(codesOf(result)).toContain('manifest-runtime/missing-type');
  });

  it('rejects an orphan FeatureType', () => {
    const tampered = loadArtifact();
    tampered.entries[0].type = 'notAFeature';
    const result = validateFeatureManifestArtifact(tampered, options());
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toContain('manifest-runtime/unknown-type');
    expect(codesOf(result)).toContain('manifest-runtime/missing-type');
  });

  it('rejects unknown top-level, entry, anchor and source fields', () => {
    const top = loadArtifact();
    top.extraTopLevel = true;
    const topResult = validateFeatureManifestArtifact(top, options());
    expect(codesOf(topResult)).toContain('manifest-runtime/unknown-field');
    expect(pathsOf(topResult)).toContain('artifact.extraTopLevel');

    const entry = loadArtifact();
    entry.entries[0].extraEntryField = 1;
    const entryResult = validateFeatureManifestArtifact(entry, options());
    expect(codesOf(entryResult)).toContain('manifest-runtime/unknown-field');
    expect(pathsOf(entryResult)).toContain(
      'artifact.entries[0].extraEntryField',
    );

    const anchor = loadArtifact();
    anchor.contractAnchor.extraAnchorField = 1;
    const anchorResult = validateFeatureManifestArtifact(anchor, options());
    expect(codesOf(anchorResult)).toContain('manifest-runtime/unknown-field');
    expect(pathsOf(anchorResult)).toContain(
      'artifact.contractAnchor.extraAnchorField',
    );

    const source = loadArtifact();
    source.entries[0].source.extraSourceField = 1;
    const sourceResult = validateFeatureManifestArtifact(source, options());
    expect(codesOf(sourceResult)).toContain('manifest-runtime/unknown-field');
    expect(pathsOf(sourceResult)).toContain(
      'artifact.entries[0].source.extraSourceField',
    );
  });

  it('rejects incomplete source.contractHash coverage', () => {
    const tampered = loadArtifact();
    const source = tampered.entries[0].source;
    const interfaceId = source.interfaceIds[0];
    delete source.contractHash[interfaceId];
    const result = validateFeatureManifestArtifact(tampered, options());
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toContain(
      'manifest-runtime/contract-hash-coverage',
    );
  });

  it('rejects duplicate interfaceIds', () => {
    const tampered = loadArtifact();
    const source = tampered.entries[0].source;
    source.interfaceIds.push(source.interfaceIds[0]);
    const result = validateFeatureManifestArtifact(tampered, options());
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toContain(
      'manifest-runtime/duplicate-interface-id',
    );
  });

  it('rejects a non-canonical paramsSchema $id', () => {
    const tampered = loadArtifact();
    tampered.entries[0].paramsSchema.$id =
      'urn:lubancad:feature:hole:params:v0';
    const result = validateFeatureManifestArtifact(tampered, options());
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toContain('manifest-runtime/schema-id-mismatch');
    expect(pathsOf(result)).toContain(
      'artifact.entries[0].paramsSchema.$id',
    );
  });

  it('rejects a FeatureOp envelope key in structuralKeys', () => {
    const tampered = loadArtifact();
    tampered.entries[0].structuralKeys.push({
      key: 'targetBodyId',
      kind: 'body',
      readOnlyOnEdit: true,
    });
    const result = validateFeatureManifestArtifact(tampered, options());
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toContain(
      'manifest-runtime/envelope-key-in-structural',
    );
  });

  it('rejects destructive risk without preview+confirm HITL', () => {
    const tampered = loadArtifact();
    tampered.entries[0].risk = 'destructive';
    tampered.entries[0].hitl = 'none';
    const result = validateFeatureManifestArtifact(tampered, options());
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toContain('manifest-runtime/invalid-field');
  });

  it('rejects duplicate toolSpec.commandId values', () => {
    const tampered = loadArtifact();
    tampered.entries[1].toolSpec.commandId =
      tampered.entries[0].toolSpec.commandId;
    tampered.entries[1].capability.key =
      tampered.entries[0].toolSpec.commandId;
    const result = validateFeatureManifestArtifact(tampered, options());
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toContain('manifest-runtime/duplicate-command-id');
  });

  it('rejects a source.registryVersion that differs from the anchor', () => {
    const tampered = loadArtifact();
    tampered.entries[0].source.registryVersion = '9.9.9';
    const result = validateFeatureManifestArtifact(tampered, options());
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toContain(
      'manifest-runtime/registry-version-mismatch',
    );
  });

  it('rejects an unexpected contractAnchor.interfaceVersion', () => {
    const artifact = loadArtifact();
    const anchorVersion = String(artifact.contractAnchor.interfaceVersion);
    const wrong = anchorVersion === '9.9.9' ? '9.9.8' : '9.9.9';
    const result = validateFeatureManifestArtifact(
      artifact,
      options({ expectedInterfaceVersion: wrong }),
    );
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toContain(
      'manifest-runtime/interface-version-mismatch',
    );
    expect(pathsOf(result)).toContain(
      'artifact.contractAnchor.interfaceVersion',
    );
  });

  it('rejects a v1 hashNormalization in the generated header', () => {
    const tampered = loadArtifact();
    tampered._generated.hashNormalization =
      'feature-manifest-canonical-json/v1';
    const result = validateFeatureManifestArtifact(tampered, options());
    expect(result.ok).toBe(false);
    expect(codesOf(result)).toContain(
      'manifest-runtime/hash-normalization-mismatch',
    );
  });

  it('throws a structured error from the throwing parser', () => {
    let thrown: FeatureManifestRuntimeError | undefined;
    try {
      parseFeatureManifestArtifact(null, options());
    } catch (error) {
      thrown = error as FeatureManifestRuntimeError;
    }
    expect(thrown).toBeInstanceOf(FeatureManifestRuntimeError);
    expect(thrown?.code).toBe('manifest-runtime/invalid-field');
    expect(thrown?.path).toBe('artifact');
  });
});

// =============================================================================
// Handshake
// =============================================================================

describe('S5-01 feature manifest runtime: contract handshake', () => {
  it('defaults to off and performs no checks', () => {
    expect(DEFAULT_FEATURE_CONTRACT_HANDSHAKE_MODE).toBe('off');
    expect(FEATURE_CONTRACT_HANDSHAKE_MODES).toEqual([
      'off',
      'shadow',
      'enforce',
    ]);
    const result = evaluateFeatureContractHandshake({
      local: endpoint({ manifestHash: 'sha256:deadbeef' }),
      remote: endpoint({ interfaceVersion: '9.9.9' }),
    });
    expect(result.mode).toBe('off');
    expect(result.status).toBe('skipped');
    expect(result.action).toBe('none');
    expect(result.hardMismatch).toBe(false);
    expect(result.diagnostics).toEqual([]);
  });

  it('shadow matches equal endpoints without diagnostics', () => {
    const result = evaluateFeatureContractHandshake({
      local: endpoint(),
      remote: endpoint(),
      mode: 'shadow',
    });
    expect(result.status).toBe('match');
    expect(result.action).toBe('none');
    expect(result.hardMismatch).toBe(false);
    expect(result.diagnostics).toEqual([]);
  });

  it('shadow only warns on a manifestHash mismatch', () => {
    const result = evaluateFeatureContractHandshake({
      local: endpoint(),
      remote: endpoint({
        manifestHash: flipLastHashChar(HANDSHAKE_HASH),
      }),
      mode: 'shadow',
    });
    expect(result.status).toBe('mismatch');
    expect(result.action).toBe('warn');
    expect(result.hardMismatch).toBe(true);
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'manifest-hash-mismatch',
    );
  });

  it('shadow only warns when either endpoint has no hash', () => {
    const withoutHash = {
      interfaceVersion: '1.90.0',
      sharedPackageVersion: '1.0.0',
    };
    const localMissing = evaluateFeatureContractHandshake({
      local: withoutHash,
      remote: endpoint(),
      mode: 'shadow',
    });
    expect(localMissing.action).toBe('warn');
    expect(
      localMissing.diagnostics.map((diagnostic) => diagnostic.code),
    ).toContain('manifest-hash-missing');

    const remoteMissing = evaluateFeatureContractHandshake({
      local: endpoint(),
      remote: withoutHash,
      mode: 'shadow',
    });
    expect(remoteMissing.action).toBe('warn');
    expect(
      remoteMissing.diagnostics.map((diagnostic) => diagnostic.code),
    ).toContain('manifest-hash-missing');
  });

  it('enforce accepts equal endpoints', () => {
    const result = evaluateFeatureContractHandshake({
      local: endpoint(),
      remote: endpoint(),
      mode: 'enforce',
    });
    expect(result.status).toBe('match');
    expect(result.action).toBe('none');
    expect(result.diagnostics).toEqual([]);
  });

  it('enforce rejects a manifestHash mismatch', () => {
    const result = evaluateFeatureContractHandshake({
      local: endpoint(),
      remote: endpoint({
        manifestHash: flipLastHashChar(HANDSHAKE_HASH),
      }),
      mode: 'enforce',
    });
    expect(result.status).toBe('mismatch');
    expect(result.action).toBe('reject');
    expect(result.hardMismatch).toBe(true);
  });

  it('enforce rejects an interfaceVersion mismatch', () => {
    const result = evaluateFeatureContractHandshake({
      local: endpoint({ interfaceVersion: '1.90.0' }),
      remote: endpoint({ interfaceVersion: '1.89.0' }),
      mode: 'enforce',
    });
    expect(result.status).toBe('mismatch');
    expect(result.action).toBe('reject');
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'interface-version-mismatch',
    );
  });

  it('enforce rejects a missing hash on either endpoint', () => {
    const result = evaluateFeatureContractHandshake({
      local: {
        interfaceVersion: '1.90.0',
        sharedPackageVersion: '1.0.0',
      },
      remote: endpoint(),
      mode: 'enforce',
    });
    expect(result.status).toBe('mismatch');
    expect(result.action).toBe('reject');
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'manifest-hash-missing',
    );
  });

  it('enforce keeps sharedPackageVersion mismatch diagnostic-only', () => {
    const result = evaluateFeatureContractHandshake({
      local: endpoint({ sharedPackageVersion: '1.0.0' }),
      remote: endpoint({ sharedPackageVersion: '1.0.1' }),
      mode: 'enforce',
    });
    expect(result.status).toBe('match');
    expect(result.action).toBe('none');
    expect(result.hardMismatch).toBe(false);
    const packageDiagnostic = result.diagnostics.find(
      (diagnostic) => diagnostic.code === 'package-version-mismatch',
    );
    expect(packageDiagnostic?.severity).toBe('warning');
  });

  it('treats a malformed endpoint as a hard mismatch instead of throwing', () => {
    const result = evaluateFeatureContractHandshake({
      local: null,
      remote: endpoint(),
      mode: 'enforce',
    });
    expect(result.status).toBe('mismatch');
    expect(result.action).toBe('reject');
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'endpoint-invalid',
    );
  });

  it('throws on an unsupported handshake mode', () => {
    expect(() =>
      evaluateFeatureContractHandshake({
        local: endpoint(),
        remote: endpoint(),
        mode: 'strict',
      }),
    ).toThrow(
      expect.objectContaining({
        code: 'manifest-runtime/invalid-handshake-mode',
      }),
    );
  });

  it('does not mutate endpoints and is deterministic', () => {
    const local = deepFreeze(endpoint());
    const remote = deepFreeze(endpoint());
    const first = evaluateFeatureContractHandshake({
      local,
      remote,
      mode: 'shadow',
    });
    const second = evaluateFeatureContractHandshake({
      local,
      remote,
      mode: 'shadow',
    });
    expect(first).toEqual(second);
  });
});
