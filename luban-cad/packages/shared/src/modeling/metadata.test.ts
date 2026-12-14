/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Unit tests for the additive Part metadata / Drawing / PMI / Artifact shared
 * contract (B-06e, ADR-MAP-14).
 *
 * Pure in-memory contract tests: no BIS/iModel, no RPC, no backend, no kernel,
 * no renderer and no live stack. They exercise PartId ownership, pinned
 * material/appearance references, appearance-vs-render separation, pattern
 * property inheritance addressed by FeatureInstanceId, valid-revision-only BOM
 * consumption, drawing/PMI exact pins, shared Tolerance reuse, artifact
 * tessellation/topology-flag metadata versus view-dependent silhouettes, and
 * gold-path rejection of render tolerances.
 */

import { describe, expect, it } from "vitest";
import {
  BOM_MINIMUM_FIELDS,
  evaluatePmiAnchors,
  featurePathKey,
  goldPathSourceKey,
  isRenderAppearanceProjection,
  legacyFeaturePathKey,
  materialRefKey,
  type MetadataErrorCode,
  type MetadataResult,
  PART_PROPERTY_SCHEMA_VERSION,
  type PartPropertySchema,
  projectAppearanceForRender,
  projectBomMinimum,
  projectPatternProperties,
  silhouetteCacheKey,
  validateAppearanceAssignment,
  validateArtifactDisplayMetadata,
  validateDrawingDefinition,
  validateGoldPathSource,
  validateMaterialRef,
  validateOutputRef,
  validatePartProperties,
  validatePmiAnnotationRecord,
  validatePropertySchema,
  validateSilhouetteArtifact,
} from "./metadata.js";
import type { FeatureInstanceId, StableId } from "./identity.js";
import type {
  RefResolution,
  UnpinnedEdgeRef,
  UnpinnedFaceRef,
  UnpinnedRefScope,
} from "./unpinned-identity.js";
import type { OutputRef } from "./mate.js";
import {
  featureInstancePathIdentityKey,
  featurePathIdentityKey,
  OUTPUT_REVISION_MAX,
  parseFeatureInstancePath,
} from "./history-contract.js";

// =============================================================================
// Helpers
// =============================================================================

function expectOk<T>(result: MetadataResult<T>): T {
  if (result.ok === false) {
    throw new Error(`unexpected failure ${result.error.code}: ${result.error.message}`);
  }
  return result.value;
}

function expectFailure(
  result: MetadataResult<unknown>,
  code?: MetadataErrorCode,
): { code: MetadataErrorCode; message: string; details?: Record<string, unknown> } {
  expect(result.ok).toBe(false);
  if (result.ok === true) throw new Error("expected a contract failure");
  if (code !== undefined) expect(result.error.code).toBe(code);
  return result.error;
}

function scope(overrides: { pinned?: boolean } = {}): UnpinnedRefScope {
  return {
    documentRef: { documentToken: "doc-meta" },
    workspaceRef: { workspaceId: "ws-part", workspaceKind: "partStudio" },
    ...(overrides.pinned === false
      ? {}
      : { versionRef: { kind: "pinned" as const, changesetId: "cs-1" } }),
    configContext: { mode: "default" },
  } as unknown as UnpinnedRefScope;
}

function outputRef(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: "output",
    outputKind: "body",
    featureInstanceId: "feat-extrude",
    portId: "bodies",
    outputRevision: 7,
    ...overrides,
  };
}

const SCHEMA: PartPropertySchema = {
  schemaVersion: PART_PROPERTY_SCHEMA_VERSION,
  definitions: [
    { name: "finish", valueKind: "enum", enumValues: ["anodized", "painted"] },
    { name: "thickness", valueKind: "length", unit: "mm" },
    { name: "serial", valueKind: "string" },
  ],
};

function partPropertiesInput(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    partId: "part-bracket",
    scope: scope(),
    propertySchemaVersion: PART_PROPERTY_SCHEMA_VERSION,
    name: "Bracket",
    partNumber: "PN-BRACKET",
    description: "Mounting bracket",
    material: {
      libraryId: "lib-materials",
      version: "2026.12",
      materialId: "al-6061-t6",
    },
    customProperties: {
      finish: { kind: "enum", value: "anodized" },
      thickness: { kind: "length", value: { value: 6, unit: "mm" } },
      serial: { kind: "string", value: "BR-001" },
    },
    ...overrides,
  };
}

const SYMMETRICAL_TOLERANCE = {
  precision: 2,
  type: "symmetrical",
  deviation: { value: 0.05, unit: "mm" },
};

function faceRef(id = "face-1", bodyId = "body-1"): UnpinnedFaceRef {
  return {
    kind: "face",
    scope: scope(),
    bodyId: bodyId as UnpinnedFaceRef["bodyId"],
    faceId: id as UnpinnedFaceRef["faceId"],
  };
}

function edgeRef(id = "edge-1", bodyId = "body-1"): UnpinnedEdgeRef {
  return {
    kind: "edge",
    scope: scope(),
    bodyId: bodyId as UnpinnedEdgeRef["bodyId"],
    edgeId: id as UnpinnedEdgeRef["edgeId"],
  };
}

function resolvedFace(id = "face-1"): RefResolution {
  return {
    status: "resolved",
    target: {
      stableId: id as StableId,
      kind: "face",
      scope: scope(),
    },
    diagnostics: [],
  };
}

function displayMetadata(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    artifactId: "artifact-display-1",
    sourceOutputRef: outputRef(),
    tessellation: {
      chordTolerance: { value: 0.1, unit: "mm" },
      angleTolerance: { value: 5, unit: "deg" },
    },
    tessellatorVersion: "tess-2026.12",
    displayOnly: true,
    topologyFlags: [
      {
        lineage: {
          sourceOutputRef: outputRef(),
          edgeRef: edgeRef("edge-1"),
          createdByOpId: "op-1",
        },
        flags: ["tangent", "sharp"],
      },
      {
        lineage: {
          sourceOutputRef: outputRef(),
          edgeRef: edgeRef("edge-2"),
        },
        flags: ["tangent"],
      },
    ],
    ...overrides,
  };
}

function silhouette(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    artifactId: "artifact-silhouette-1",
    kind: "silhouette",
    sourceOutputRef: outputRef(),
    projectionContext: { viewDirection: [0, 0, -1] },
    tessellatorVersion: "tess-2026.12",
    displayOnly: true,
    segments: [0, 0, 0, 1, 0, 0],
    ...overrides,
  };
}

function exactSource(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: "exact-geometry",
    sourceOutputRef: outputRef(),
    sourceScope: scope(),
    geometryRevision: 7,
    ...overrides,
  };
}

// =============================================================================
// Property schema / PartProperties (PartId binding)
// =============================================================================

describe("PartProperties and versioned property schema", () => {
  it("validates a typed PartProperties record owned by PartId", () => {
    expectOk(validatePropertySchema(SCHEMA));
    const record = expectOk(validatePartProperties(partPropertiesInput(), SCHEMA));
    expect(record.partId).toBe("part-bracket");
    expect(record.propertySchemaVersion).toBe(PART_PROPERTY_SCHEMA_VERSION);
    expect(record.material?.materialId).toBe("al-6061-t6");
    expect(record.customProperties.thickness).toEqual({
      kind: "length",
      value: { value: 6, unit: "mm", dimension: { length: 1 } },
    });
  });

  it("rejects undeclared custom properties and wrong typed values", () => {
    expectFailure(
      validatePartProperties(
        partPropertiesInput({
          customProperties: {
            undeclared: { kind: "string", value: "x" },
          },
        }),
        SCHEMA,
      ),
      "metadata/invalid-property-schema",
    );

    expectFailure(
      validatePartProperties(
        partPropertiesInput({
          customProperties: {
            finish: { kind: "enum", value: "polished" },
          },
        }),
        SCHEMA,
      ),
      "metadata/invalid-property-value",
    );

    expectFailure(
      validatePartProperties(
        partPropertiesInput({
          customProperties: {
            thickness: { kind: "length", value: { value: 1, unit: "deg" } },
          },
        }),
        SCHEMA,
      ),
      "metadata/invalid-property-value",
    );
  });

  it("never accepts a BodyId/bodyKey/ECInstanceId as the property owner", () => {
    for (const forbidden of [
      { bodyId: "body-1" },
      { bodyKey: "0x1234" },
      { ["ECInstanceId"]: "55" },
      { instanceIndex: 2 },
    ]) {
      const error = expectFailure(
        validatePartProperties(partPropertiesInput(forbidden), SCHEMA),
        "metadata/body-identity-forbidden",
      );
      expect(error.message).toContain(Object.keys(forbidden)[0]);
    }

    expectFailure(
      validatePartProperties(partPropertiesInput({ partId: "42" }), SCHEMA),
      "metadata/part-id-required",
    );
  });

  it("fails closed on an unknown-high property schema version", () => {
    expectFailure(
      validatePartProperties(
        partPropertiesInput({ propertySchemaVersion: "2.0.0" }),
        SCHEMA,
      ),
      "metadata/schema-version-unsupported",
    );

    expectFailure(
      validatePropertySchema({
        schemaVersion: "2.1.0",
        definitions: [],
      }),
      "metadata/schema-version-unsupported",
    );
  });
});

// =============================================================================
// Material reference / appearance vs render
// =============================================================================

describe("material reference and appearance/render separation", () => {
  it("pins a material library reference and derives a versioned key", () => {
    const ref = expectOk(
      validateMaterialRef({
        libraryId: "lib-materials",
        version: "2026.12",
        materialId: "al-6061-t6",
      }),
    );
    expect(materialRefKey(ref)).toBe("lib-materials@2026.12/al-6061-t6");

    const other = expectOk(
      validateMaterialRef({
        libraryId: "lib-materials",
        version: "2027.01",
        materialId: "al-6061-t6",
      }),
    );
    expect(materialRefKey(other)).not.toBe(materialRefKey(ref));
  });

  it("rejects free material strings and unpinned versions", () => {
    expectFailure(validateMaterialRef("Aluminium 6061"), "metadata/invalid-material-ref");
    expectFailure(
      validateMaterialRef({ libraryId: "lib", version: "latest", materialId: "m" }),
      "metadata/material-version-unpinned",
    );
    expectFailure(
      validateMaterialRef({ libraryId: "lib", version: "*", materialId: "m" }),
      "metadata/material-version-unpinned",
    );
  });

  it("validates appearance assignment separately from material", () => {
    const assignment = expectOk(
      validateAppearanceAssignment({
        assignmentId: "appearance-assignment-1",
        partId: "part-bracket",
        scope: scope(),
        appearance: {
          libraryId: "lib-appearances",
          version: "2026.12",
          appearanceId: "brushed-steel",
        },
      }),
    );
    expect(assignment.appearance.appearanceId).toBe("brushed-steel");

    for (const forbidden of [
      { material: { libraryId: "lib", version: "1", materialId: "m" } },
      { density: 2700 },
      { bodyKey: "0x1234" },
    ]) {
      expectFailure(
        validateAppearanceAssignment({
          assignmentId: "appearance-assignment-1",
          partId: "part-bracket",
          scope: scope(),
          appearance: {
            libraryId: "lib-appearances",
            version: "2026.12",
            appearanceId: "brushed-steel",
          },
          ...forbidden,
        }),
        "metadata/invalid-appearance-assignment",
      );
    }

    expectFailure(
      validateAppearanceAssignment({
        assignmentId: "appearance-assignment-1",
        partId: "part-bracket",
        scope: scope(),
        appearance: {
          libraryId: "lib-appearances",
          version: "latest",
          appearanceId: "brushed-steel",
        },
      }),
      "metadata/appearance-version-unpinned",
    );
  });

  it("projects appearance into a non-persistable, mass-neutral render state", () => {
    const projection = expectOk(
      projectAppearanceForRender({
        assignmentId: "appearance-assignment-1",
        partId: "part-bracket",
        scope: scope(),
        appearance: {
          libraryId: "lib-appearances",
          version: "2026.12",
          appearanceId: "brushed-steel",
        },
      }),
    );
    expect(projection.projectionOnly).toBe(true);
    expect(projection.affectsMass).toBe(false);
    expect(projection.persistable).toBe(false);
    expect(isRenderAppearanceProjection(projection)).toBe(true);

    // Render output is not a model assignment: render flags/fields are rejected.
    expectFailure(
      validateAppearanceAssignment(projection),
      "metadata/invalid-appearance-assignment",
    );
  });
});

// =============================================================================
// Pattern property copy (FeatureInstanceId)
// =============================================================================

describe("pattern property inheritance", () => {
  const seed = partPropertiesInput();

  function patternInput(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      seed,
      seedPropertyRevision: "props-r1",
      instances: [
        { partId: "part-instance-1", featurePath: ["feat-pattern-1"] },
        { partId: "part-instance-2", featurePath: ["feat-pattern-2"] },
      ],
      overrides: [
        {
          featurePath: ["feat-pattern-1"],
          propertyName: "finish",
          value: { kind: "enum", value: "painted" },
        },
      ],
      ...overrides,
    };
  }

  it("defaults copyPropertiesAndAttributes to true and inherits seed properties", () => {
    const projection = expectOk(projectPatternProperties(patternInput()));
    expect(projection.copyPropertiesAndAttributes).toBe(true);
    const first = projection.rows.find((row) => row.partId === "part-instance-1");
    expect(first).toBeDefined();
    expect(first?.inheritedFromSeed).toBe(true);
    expect(first?.properties.finish).toEqual({ kind: "enum", value: "painted" });
    expect(first?.properties.thickness).toEqual({
      kind: "length",
      value: { value: 6, unit: "mm", dimension: { length: 1 } },
    });
    expect(first?.material?.materialId).toBe("al-6061-t6");
    expect(first?.overriddenPropertyNames).toEqual(["finish"]);

    const second = projection.rows.find((row) => row.partId === "part-instance-2");
    expect(second?.properties.finish).toEqual({ kind: "enum", value: "anodized" });
    expect(second?.overriddenPropertyNames).toEqual([]);
  });

  it("honours an explicit false: only instance-owned values remain", () => {
    const projection = expectOk(
      projectPatternProperties(
        patternInput({ copyPropertiesAndAttributes: false }),
      ),
    );
    expect(projection.copyPropertiesAndAttributes).toBe(false);
    const first = projection.rows.find((row) => row.partId === "part-instance-1");
    expect(first?.inheritedFromSeed).toBe(false);
    expect(first?.material).toBeNull();
    expect(first?.properties).toEqual({
      finish: { kind: "enum", value: "painted" },
    });
    expect(first?.copiedPropertyNames).toEqual([]);

    const second = projection.rows.find((row) => row.partId === "part-instance-2");
    expect(second?.properties).toEqual({});
  });

  it("rejects instanceIndex/ordinal addressing and unknown target paths", () => {
    expectFailure(
      projectPatternProperties(
        patternInput({
          overrides: [
            {
              featurePath: ["feat-pattern-1"],
              instanceIndex: 0,
              propertyName: "finish",
              value: { kind: "enum", value: "painted" },
            },
          ],
        }),
      ),
      "metadata/pattern-instance-index-forbidden",
    );

    expectFailure(
      projectPatternProperties(
        patternInput({
          overrides: [
            {
              featurePath: ["feat-not-a-pattern-instance"],
              propertyName: "finish",
              value: { kind: "enum", value: "painted" },
            },
          ],
        }),
      ),
      "metadata/invalid-target",
    );
  });

  it("never reuses the seed or another instance PartId", () => {
    expectFailure(
      projectPatternProperties(
        patternInput({
          instances: [
            { partId: "part-bracket", featurePath: ["feat-pattern-1"] },
          ],
        }),
      ),
      "metadata/duplicate-part-id",
    );

    expectFailure(
      projectPatternProperties(
        patternInput({
          instances: [
            { partId: "part-instance-1", featurePath: ["feat-pattern-1"] },
            { partId: "part-instance-1", featurePath: ["feat-pattern-2"] },
          ],
        }),
      ),
      "metadata/duplicate-part-id",
    );
  });

  it("produces a deterministic projection key", () => {
    const first = expectOk(projectPatternProperties(patternInput()));
    const second = expectOk(projectPatternProperties(patternInput()));
    expect(first.key).toBe(second.key);
    expect(first.key.startsWith("pattern-props:")).toBe(true);

    const noCopy = expectOk(
      projectPatternProperties(patternInput({ copyPropertiesAndAttributes: false })),
    );
    expect(noCopy.key).not.toBe(first.key);
  });

  it("uses the canonical history identity key and keeps the legacy key readable (F-05)", () => {
    const ids = ["feat-pattern-1", "feat-pattern-2"] as FeatureInstanceId[];
    const path = parseFeatureInstancePath({
      segments: ids.map((featureInstanceId) => ({ featureInstanceId, origin: "pattern" })),
    });
    expect(featurePathKey(ids)).toBe(featurePathIdentityKey(ids));
    expect(featurePathKey(ids)).toBe(featureInstancePathIdentityKey(path));
    // Legacy FNV-1a cache keys remain available for read-only migration.
    expect(legacyFeaturePathKey(ids)).not.toBe(featurePathKey(ids));
    expect(legacyFeaturePathKey(ids)).toMatch(/^[0-9a-f]{16}$/);
  });

  it("rejects duplicate FeatureInstanceIds in one metadata path", () => {
    expectFailure(
      projectPatternProperties(
        patternInput({
          instances: [
            { partId: "part-duplicate-path", featurePath: ["feat-pattern-1", "feat-pattern-1"] },
          ],
        }),
      ),
      "metadata/invalid-target",
    );
  });
});

// =============================================================================
// BOM minimum consumption
// =============================================================================

// =============================================================================
// F-01 P1-1: one canonical outputRevision domain
// =============================================================================

describe("OutputRef.outputRevision canonical domain (F-01)", () => {
  const invalidRevisions = [
    0,
    -1,
    1.5,
    Number.NaN,
    2 ** 53,
    OUTPUT_REVISION_MAX + 1,
  ];

  it("rejects zero, negatives, fractions, NaN, unsafe and out-of-range revisions", () => {
    for (const outputRevision of invalidRevisions) {
      const result = validateOutputRef(outputRef({ outputRevision }));
      expect(result.ok, String(outputRevision)).toBe(false);
      if (result.ok === false) {
        expect(result.error.code, String(outputRevision)).toBe("metadata/invalid-input");
        expect(result.error.path, String(outputRevision)).toBe("outputRef.outputRevision");
      }
    }
  });

  it("accepts the canonical bounds 1 and OUTPUT_REVISION_MAX", () => {
    for (const outputRevision of [1, OUTPUT_REVISION_MAX]) {
      const result = validateOutputRef(outputRef({ outputRevision }));
      expect(result.ok, String(outputRevision)).toBe(true);
      if (result.ok === true) {
        expect(result.value.outputRevision).toBe(outputRevision);
      }
    }
  });

  it("BOM candidates reject an invalid outputRevision instead of projecting", () => {
    const candidate = (outputRevision: number): Record<string, unknown> => ({
      part: partPropertiesInput(),
      propertyRevision: "props-r1",
      outputRef: outputRef({ outputRevision }),
      sourceValidity: "valid",
      revision: { revisionId: "pdm-rev-9", valid: true, owner: "pdm" },
      occurrenceCount: 3,
    });
    for (const outputRevision of invalidRevisions) {
      expectFailure(
        projectBomMinimum({ candidates: [candidate(outputRevision)] }),
        "metadata/invalid-input",
      );
    }
  });

  it("drawing views map an invalid outputRevision to drawing/unpinned-source", () => {
    for (const outputRevision of invalidRevisions) {
      expectFailure(
        validateDrawingDefinition({
          drawingId: "drawing-1",
          scope: scope(),
          name: "Bracket drawing",
          schemaVersion: "1.0.0",
          views: [
            {
              viewId: "view-front",
              name: "Front",
              viewType: "base",
              source: { scope: scope(), outputRef: outputRef({ outputRevision }) },
            },
          ],
          annotations: [],
        }),
        "drawing/unpinned-source",
      );
    }
  });
});

describe("BOM minimum fields from valid revisions only", () => {
  function candidate(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      part: partPropertiesInput(),
      propertyRevision: "props-r1",
      outputRef: outputRef(),
      sourceValidity: "valid",
      revision: { revisionId: "pdm-rev-9", valid: true, owner: "pdm" },
      occurrenceCount: 3,
      ...overrides,
    };
  }

  function bom(overrides: Record<string, unknown> = {}): MetadataResult<unknown> {
    return projectBomMinimum({ candidates: [candidate(overrides)] });
  }

  it("emits every minimum field and quantity from the occurrence count", () => {
    const projection = expectOk(projectBomMinimum({ candidates: [candidate()] }));
    expect(projection.lines).toHaveLength(1);
    const line = projection.lines[0] as unknown as Record<string, unknown>;
    for (const field of BOM_MINIMUM_FIELDS) {
      expect(Object.prototype.hasOwnProperty.call(line, field)).toBe(true);
    }
    expect(line.quantity).toBe(3);
    expect(line.revision).toBe("pdm-rev-9");
    expect(line.revisionOwner).toBe("pdm");
    expect(line.outputRevision).toBe(7);
    expect(projection.totalQuantity).toBe(3);
    expect(projection.key.startsWith("bom-min:")).toBe(true);
  });

  it("blocks the whole BOM on an invalid PDM revision (zero lines)", () => {
    const error = expectFailure(
      bom({ revision: { revisionId: "pdm-rev-9", valid: false, owner: "pdm" } }),
      "bom/blocked",
    );
    expect(error.details?.blockedPartIds).toEqual(["part-bracket"]);
    expect(JSON.stringify(error.details)).toContain("revision-invalid");
  });

  it("blocks stale/faulted/config-unresolved sources", () => {
    for (const validity of ["stale", "faulted", "ambiguous", "unsupported", "configUnresolved"]) {
      const error = expectFailure(
        bom({ sourceValidity: validity }),
        "bom/blocked",
      );
      expect(JSON.stringify(error.details)).toContain(`source:${validity}`);
    }
  });

  it("never substitutes last-healthy data for a valid result", () => {
    const error = expectFailure(
      bom({ lastHealthy: true }),
      "bom/last-healthy-blocked",
    );
    expect(error.message).toContain("last-healthy");
  });

  it("blocks missing material/part number and invalid quantities", () => {
    const part = partPropertiesInput();
    delete part.material;
    delete part.partNumber;
    const error = expectFailure(bom({ part }), "bom/blocked");
    const text = JSON.stringify(error.details);
    expect(text).toContain("missing-material");
    expect(text).toContain("missing-part-number");

    expectFailure(bom({ occurrenceCount: 0 }), "bom/blocked");
  });

  it("is deterministic across identical inputs", () => {
    const first = expectOk(projectBomMinimum({ candidates: [candidate()] }));
    const second = expectOk(projectBomMinimum({ candidates: [candidate()] }));
    expect(first.key).toBe(second.key);
  });
});

// =============================================================================
// Drawing definition pins + shared Tolerance
// =============================================================================

describe("drawing definition pins exact revisions", () => {
  function drawingInput(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      drawingId: "drawing-1",
      scope: scope(),
      name: "Bracket drawing",
      schemaVersion: "1.0.0",
      views: [
        {
          viewId: "view-front",
          name: "Front",
          viewType: "base",
          source: { scope: scope(), outputRef: outputRef() },
          scale: { numerator: 1, denominator: 2 },
        },
      ],
      annotations: [
        {
          annotationId: "dim-width",
          annotationType: "linearDimension",
          viewId: "view-front",
          tolerance: SYMMETRICAL_TOLERANCE,
        },
      ],
      ...overrides,
    };
  }

  it("accepts a pinned view and a shared Tolerance annotation", () => {
    const drawing = expectOk(validateDrawingDefinition(drawingInput()));
    expect(drawing.views[0].source.outputRef.outputRevision).toBe(7);
    expect(drawing.annotations[0].tolerance).toEqual({
      precision: 2,
      type: "symmetrical",
      deviation: { value: 0.05, unit: "mm", dimension: { length: 1 } },
    });
  });

  it("rejects a source without a pinned versionRef (no head fallback)", () => {
    const draft = drawingInput({
      views: [
        {
          viewId: "view-front",
          name: "Front",
          viewType: "base",
          source: { scope: scope({ pinned: false }), outputRef: outputRef() },
        },
      ],
      annotations: [],
    });
    expectFailure(
      validateDrawingDefinition(draft),
      "drawing/unpinned-source",
    );

    // ConfigContext is part of the pinned drawing source (default must be explicit).
    const noConfig = drawingInput({
      views: [
        {
          viewId: "view-front",
          name: "Front",
          viewType: "base",
          source: {
            scope: {
              documentRef: { documentToken: "doc-meta" },
              workspaceRef: { workspaceId: "ws-part", workspaceKind: "partStudio" },
              versionRef: { kind: "pinned", changesetId: "cs-1" },
            },
            outputRef: outputRef(),
          },
        },
      ],
      annotations: [],
    });
    expectFailure(
      validateDrawingDefinition(noConfig),
      "drawing/unpinned-source",
    );
  });

  it("rejects a missing exact output revision and unknown annotation view", () => {
    const missingRevision = drawingInput({
      views: [
        {
          viewId: "view-front",
          name: "Front",
          viewType: "base",
          source: {
            scope: scope(),
            outputRef: outputRef({ outputRevision: undefined }),
          },
        },
      ],
      annotations: [],
    });
    expectFailure(
      validateDrawingDefinition(missingRevision),
      "drawing/unpinned-source",
    );

    expectFailure(
      validateDrawingDefinition(
        drawingInput({
          annotations: [
            {
              annotationId: "dim-width",
              annotationType: "linearDimension",
              viewId: "view-missing",
              tolerance: SYMMETRICAL_TOLERANCE,
            },
          ],
        }),
      ),
      "drawing/invalid-annotation",
    );
  });

  it("only allows the shared Tolerance DTO on dimension annotations", () => {
    expectFailure(
      validateDrawingDefinition(
        drawingInput({
          annotations: [
            {
              annotationId: "note-1",
              annotationType: "note",
              viewId: "view-front",
              tolerance: SYMMETRICAL_TOLERANCE,
            },
          ],
        }),
      ),
      "drawing/invalid-annotation",
    );
  });
});

// =============================================================================
// PMI = TopologyRef[] + shared Tolerance
// =============================================================================

describe("PMI topology anchors and shared tolerance", () => {
  function pmiInput(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      annotationId: "pmi-1",
      annotationVersion: 1,
      scope: scope(),
      sourceOutputRef: outputRef(),
      pmiType: "dimension",
      topologyRefs: [faceRef("face-1")],
      tolerance: SYMMETRICAL_TOLERANCE,
      validity: "valid",
      ...overrides,
    };
  }

  it("accepts a PMI record with a TopologyRef and the shared Tolerance DTO", () => {
    const record = expectOk(validatePmiAnnotationRecord(pmiInput()));
    expect(record.topologyRefs[0].kind).toBe("face");
    expect(record.tolerance?.type).toBe("symmetrical");
  });

  it("rejects PMI sourceOutputRef revisions outside the canonical outputRevision domain", () => {
    for (const outputRevision of [
      0,
      -1,
      1.5,
      Number.NaN,
      2 ** 53,
      OUTPUT_REVISION_MAX + 1,
      "1",
      "head",
    ]) {
      expectFailure(
        validatePmiAnnotationRecord(pmiInput({
          sourceOutputRef: outputRef({ outputRevision }),
        })),
        "metadata/invalid-input",
      );
    }
    const valid = expectOk(validatePmiAnnotationRecord(pmiInput({
      sourceOutputRef: outputRef({ outputRevision: OUTPUT_REVISION_MAX }),
    })));
    expect(valid.sourceOutputRef.outputRevision).toBe(OUTPUT_REVISION_MAX);
  });

  it("requires ID-only topology refs and rejects legacy bodyKey/ECInstanceId shapes", () => {
    expectFailure(
      validatePmiAnnotationRecord(pmiInput({ topologyRefs: [] })),
      "pmi/topology-required",
    );
    expectFailure(
      validatePmiAnnotationRecord(
        pmiInput({
          topologyRefs: [
            { kind: "face", bodyKey: "0x1234", faceId: "face-1" },
          ],
        }),
      ),
      "pmi/non-topology-ref",
    );
    expectFailure(
      validatePmiAnnotationRecord(
        pmiInput({
          topologyRefs: [{ kind: "face", scope: scope(), bodyId: "1", faceId: "2" }],
        }),
      ),
      "pmi/non-topology-ref",
    );
  });

  it("rejects tolerance on non-dimension PMI records", () => {
    expectFailure(
      validatePmiAnnotationRecord(pmiInput({ pmiType: "note" })),
      "pmi/tolerance-not-allowed",
    );
  });

  it("evaluates every required anchor as exactly-one, fail-closed", () => {
    const refs = [faceRef("face-1")];

    const resolved = expectOk(evaluatePmiAnchors(refs, [resolvedFace("face-1")]));
    expect(resolved.status).toBe("resolved");
    expect(resolved.anchors).toHaveLength(1);

    expectFailure(
      evaluatePmiAnchors(refs, [
        { status: "stale", reason: "missing", diagnostics: [] },
      ]),
      "pmi/anchor-unresolved",
    );
    expectFailure(
      evaluatePmiAnchors(refs, [
        {
          status: "ambiguous",
          reason: "multiple-candidates",
          candidateIds: ["face-1", "face-2"] as StableId[],
          diagnostics: [],
        },
      ]),
      "pmi/anchor-ambiguous",
    );
    expectFailure(
      evaluatePmiAnchors(refs, [
        { status: "unsupported", reason: "invalid-ref", diagnostics: [] },
      ]),
      "pmi/anchor-unresolved",
    );
    expectFailure(
      evaluatePmiAnchors(refs, [resolvedFace("face-2")]),
      "pmi/anchor-unresolved",
    );
  });
});

// =============================================================================
// Artifact display metadata / topology flags / silhouette
// =============================================================================

describe("artifact display metadata and view-dependent silhouettes", () => {
  it("records actual tessellation and multi-label sharp/tangent topology flags", () => {
    const artifact = expectOk(validateArtifactDisplayMetadata(displayMetadata()));
    expect(artifact.tessellation.chordTolerance.value).toBe(0.1);
    expect(artifact.tessellation.angleTolerance.unit).toBe("deg");
    expect(artifact.displayOnly).toBe(true);
    expect(artifact.topologyFlags).toHaveLength(2);
    expect(artifact.topologyFlags?.[0].flags).toEqual(["sharp", "tangent"]);
    expect(artifact.topologyFlags?.[0].lineage.createdByOpId).toBe("op-1");
  });

  it("rejects empty/duplicate/unknown topology flags and lineage revision drift", () => {
    const emptyFlags = displayMetadata({
      topologyFlags: [
        {
          lineage: { sourceOutputRef: outputRef(), edgeRef: edgeRef("edge-1") },
          flags: [],
        },
      ],
    });
    expectFailure(validateArtifactDisplayMetadata(emptyFlags), "artifact/invalid-topology-flag");

    const duplicateFlags = displayMetadata({
      topologyFlags: [
        {
          lineage: { sourceOutputRef: outputRef(), edgeRef: edgeRef("edge-1") },
          flags: ["sharp", "sharp"],
        },
      ],
    });
    expectFailure(validateArtifactDisplayMetadata(duplicateFlags), "artifact/invalid-topology-flag");

    const unknownFlag = displayMetadata({
      topologyFlags: [
        {
          lineage: { sourceOutputRef: outputRef(), edgeRef: edgeRef("edge-1") },
          flags: ["smooth"],
        },
      ],
    });
    expectFailure(validateArtifactDisplayMetadata(unknownFlag), "artifact/invalid-topology-flag");

    const lineageDrift = displayMetadata({
      topologyFlags: [
        {
          lineage: {
            sourceOutputRef: outputRef({ outputRevision: 8 }),
            edgeRef: edgeRef("edge-1"),
          },
          flags: ["sharp"],
        },
      ],
    });
    expectFailure(validateArtifactDisplayMetadata(lineageDrift), "artifact/invalid-topology-flag");
  });

  it("requires displayOnly and records actual values, not requested values", () => {
    expectFailure(
      validateArtifactDisplayMetadata(displayMetadata({ displayOnly: false })),
      "artifact/invalid-display-metadata",
    );
    expectFailure(
      validateArtifactDisplayMetadata(
        displayMetadata({
          tessellation: {
            chordTolerance: { value: 0, unit: "mm" },
            angleTolerance: { value: 5, unit: "deg" },
          },
        }),
      ),
      "artifact/invalid-tessellation",
    );
    expectFailure(
      validateArtifactDisplayMetadata(
        displayMetadata({
          tessellation: {
            chordTolerance: { value: 0.1, unit: "mm" },
            angleTolerance: { value: 5, unit: "mm" },
          },
        }),
      ),
      "artifact/invalid-tessellation",
    );
  });

  it("keys silhouettes by projection context and never persists them as topology", () => {
    const first = expectOk(validateSilhouetteArtifact(silhouette()));
    expect(first.kind).toBe("silhouette");

    const keyA = expectOk(
      silhouetteCacheKey({
        sourceOutputRef: outputRef() as unknown as OutputRef,
        projectionContext: first.projectionContext,
        tessellatorVersion: first.tessellatorVersion,
      }),
    );
    const keyARepeat = expectOk(
      silhouetteCacheKey({
        sourceOutputRef: outputRef() as unknown as OutputRef,
        projectionContext: first.projectionContext,
        tessellatorVersion: first.tessellatorVersion,
      }),
    );
    const keyB = expectOk(
      silhouetteCacheKey({
        sourceOutputRef: outputRef() as unknown as OutputRef,
        projectionContext: { viewDirection: [1, 0, 0] },
        tessellatorVersion: first.tessellatorVersion,
      }),
    );
    expect(keyA).toBe(keyARepeat);
    expect(keyA).not.toBe(keyB);
    expect(keyA.startsWith("silhouette:")).toBe(true);

    // A silhouette is not persistent topology: topologyFlags is rejected.
    expectFailure(
      validateSilhouetteArtifact(silhouette({ topologyFlags: [] })),
      "artifact/invalid-silhouette",
    );
    expectFailure(
      validateSilhouetteArtifact(silhouette({ projectionContext: undefined })),
      "artifact/projection-context-required",
    );
  });
});

// =============================================================================
// Gold-path separation
// =============================================================================

describe("render tolerance never feeds measure/mass/export/BOM", () => {
  it("rejects display artifacts and nested render fields in gold paths", () => {
    const display = displayMetadata();
    expectFailure(
      validateGoldPathSource("mass", display),
      "gold/render-tolerance-forbidden",
    );

    const nested = exactSource({
      note: { tessellation: { chordTolerance: { value: 0.1, unit: "mm" } } },
    });
    expectFailure(
      validateGoldPathSource("export", nested),
      "gold/render-tolerance-forbidden",
    );

    expectFailure(
      validateGoldPathSource("render", exactSource()),
      "gold/unknown-consumer",
    );
  });

  it("accepts an exact source and derives a deterministic render-free key", () => {
    const source = expectOk(validateGoldPathSource("mass", exactSource()));
    expect(source.kind).toBe("exact-geometry");
    expect(source.renderArtifactUsed).toBe(false);
    expect(source.geometryRevision).toBe(source.sourceOutputRef.outputRevision);

    const key = expectOk(goldPathSourceKey("mass", exactSource()));
    const repeat = expectOk(goldPathSourceKey("mass", exactSource()));
    expect(key).toBe(repeat);
    expect(key.startsWith("gold:")).toBe(true);

    const nextRevision = exactSource({
      sourceOutputRef: outputRef({ outputRevision: 8 }),
      geometryRevision: 8,
    });
    const nextKey = expectOk(goldPathSourceKey("mass", nextRevision));
    expect(nextKey).not.toBe(key);
  });

  it("rejects geometryRevision outside the canonical output revision domain", () => {
    for (const geometryRevision of [
      0,
      -1,
      1.5,
      Number.NaN,
      2 ** 53,
      OUTPUT_REVISION_MAX + 1,
    ]) {
      expectFailure(
        validateGoldPathSource("mass", exactSource({ geometryRevision })),
        "gold/invalid-source",
      );
    }
    expectOk(validateGoldPathSource("mass", exactSource({
      sourceOutputRef: outputRef({ outputRevision: OUTPUT_REVISION_MAX }),
      geometryRevision: OUTPUT_REVISION_MAX,
    })));
  });

  it("rejects a mismatched exact geometry revision", () => {
    expectFailure(
      validateGoldPathSource(
        "measure",
        exactSource({ sourceOutputRef: outputRef({ outputRevision: 8 }) }),
      ),
      "gold/invalid-source",
    );
  });
});
