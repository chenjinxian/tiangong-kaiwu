/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * B-03b sketch IR / profile / solve-result contract tests (ADR-MAP-05,
 * ADR-MAP-15). Pure unit tests only: no solver, kernel, RPC, backend or
 * live-stack claim.
 */

import { describe, expect, it } from "vitest";
import * as sketchIrModule from "./sketch-ir.js";
import {
  classifyLegacySketchRef,
  classifySketchProfileChains,
  classifySketchProfileNesting,
  classifyTextGlyphContours,
  computeSketchRegionSignature,
  computeSketchSolvedHash,
  consumeSketchOutput,
  createSketchEntityBinding,
  createSketchOutput,
  createSketchSolveResult,
  createSketchVertexBinding,
  DIMENSION_SUBFAMILIES,
  entityProfileEligibility,
  findForbiddenSketchDesignField,
  isSketchDimensionToleranceApplicable,
  isSketchOutputDownstreamConsumable,
  isSketchSolveResultConsumable,
  MANUAL_CONSTRAINT_KINDS,
  requestSolidSketchProfile,
  resolveSketchBinding,
  selectSketchOutputRegion,
  SKETCH_CONSTRAINT_CATALOG,
  SKETCH_CONTINUITY_LEVELS,
  SKETCH_ENTITY_KIND_INFO,
  SKETCH_ENTITY_KINDS,
  SKETCH_SOLVE_STATUSES,
  sketchCanonicalJson,
  sketchConstraintEffectiveContinuity,
  type SketchConstraintId,
  type SketchContractResult,
  type SketchDefinition,
  type SketchDiagnostic,
  type SketchEntity,
  type SketchEntityClass,
  type SketchEntityGeometry,
  type SketchEntityKind,
  type SketchEntityOrigin,
  type SketchOutputRegion,
  type SketchOutputWire,
  type SketchProfileChainInput,
  type SketchProfileEdgeToken,
  type SketchProfileLoop,
  type SketchProfileNestingResult,
  type SketchSolvedEntity,
  type SketchSolveResult,
  type SketchSolveResultInput,
  type SketchTextGlyphContourInput,
  validateSketchConstraintCatalog,
  validateSketchDefinition,
  validateSketchEntity,
  validateSketchOutput,
  validateSketchSolveResult,
} from "./sketch-ir.js";
import type {
  CurveId,
  FeatureInstanceId,
  PersistentRef,
  RegionId,
  SketchEntityId,
  SketchId,
  SketchVertexId,
  StableId,
} from "./identity.js";
import type { PersistedRefScope } from "./identity-v2.js";

// ---------------------------------------------------------------------------
// Test helpers
// ---------------------------------------------------------------------------

const sketchId = "lbid_sketch_1" as SketchId;
const entityId = (value: string): SketchEntityId => value as SketchEntityId;
const vertexId = (value: string): SketchVertexId => value as SketchVertexId;
const curveId = (value: string): CurveId => value as CurveId;
const regionId = (value: string): RegionId => value as RegionId;
const constraintId = (value: string): SketchConstraintId => value as SketchConstraintId;
const stableId = (value: string): StableId => value as StableId;
const featureInstanceId = (value: string): FeatureInstanceId => value as FeatureInstanceId;

const planeRef = {
  kind: "plane",
  scope: { documentRef: { documentToken: "doc-token-1" } },
  planeId: "lbid_plane_1",
} as unknown as PersistentRef;

const outputScope = {
  documentRef: { documentToken: "doc-token-1" },
  workspaceRef: { workspaceId: "workspace-1", kind: "partStudio" },
  versionRef: { kind: "pinned", changesetId: "changeset-1" },
  configContext: { mode: "default" },
} as unknown as PersistedRefScope;

function unwrap<T>(result: SketchContractResult<T>): T {
  if (result.ok === false) {
    throw new Error(
      `Expected success, got: ${result.diagnostics.map((entry) => entry.code).join(", ")}`,
    );
  }
  return result.value;
}

function failureCodes<T>(result: SketchContractResult<T>): string[] {
  if (result.ok) throw new Error("Expected failure");
  return result.diagnostics.map((entry) => entry.code);
}

function isNestingFailure(
  result: SketchProfileNestingResult,
): result is { readonly ok: false; readonly diagnostics: readonly SketchDiagnostic[] } {
  return result.ok === false;
}

function makeEntity(
  kind: SketchEntityKind,
  geometry: SketchEntityGeometry,
  options: {
    readonly id?: string;
    readonly className?: SketchEntityClass;
    readonly origin?: SketchEntityOrigin;
    readonly externalRefId?: string;
  } = {},
): SketchEntity {
  return {
    id: entityId(options.id ?? `ent_${kind}`),
    kind,
    class: options.className ?? "normal",
    origin: options.origin ?? "user",
    vertexIds: [],
    geometry,
    ...(options.externalRefId === undefined
      ? {}
      : { externalRefId: options.externalRefId as never }),
  } as unknown as SketchEntity;
}

function makeDefinition(
  entities: readonly SketchEntity[],
  extras: Partial<SketchDefinition> = {},
): SketchDefinition {
  return {
    sketchId,
    paramsVersion: 2,
    plane: { reference: planeRef },
    unitSystem: { length: "mm", angle: "rad" },
    entities,
    vertices: [],
    constraints: [],
    externalRefs: [],
    origin: { featureInstanceId: featureInstanceId("lbid_feature_1") },
    ...extras,
  };
}

function allKindEntities(): SketchEntity[] {
  return [
    makeEntity("point", { kind: "point", position: { x: 0, y: 0 } }),
    makeEntity("line", {
      kind: "line",
      start: { x: 0, y: 0 },
      end: { x: 10, y: 0 },
    }),
    makeEntity("circle", {
      kind: "circle",
      center: { x: 0, y: 0 },
      radius: 5,
    }),
    makeEntity("arc", {
      kind: "arc",
      center: { x: 0, y: 0 },
      radius: 5,
      startAngle: 0,
      endAngle: Math.PI / 2,
    }),
    makeEntity("ellipse", {
      kind: "ellipse",
      center: { x: 0, y: 0 },
      majorRadius: 5,
      minorRadius: 3,
      rotation: 0,
    }),
    makeEntity("ellipticalArc", {
      kind: "ellipticalArc",
      center: { x: 0, y: 0 },
      majorRadius: 5,
      minorRadius: 3,
      rotation: 0,
      startParameter: 0,
      endParameter: Math.PI / 2,
    }),
    makeEntity("bezier", {
      kind: "bezier",
      controlPoints: [
        { x: 0, y: 0 },
        { x: 5, y: 5 },
        { x: 10, y: 0 },
      ],
    }),
    makeEntity("fitSpline", {
      kind: "fitSpline",
      points: [
        { x: 0, y: 0 },
        { x: 5, y: 5 },
        { x: 10, y: 0 },
      ],
      closed: false,
    }),
    makeEntity("regularPolygon", {
      kind: "regularPolygon",
      center: { x: 0, y: 0 },
      firstVertex: { x: 5, y: 0 },
      sides: 5,
    }),
    makeEntity("rectangle", {
      kind: "rectangle",
      firstCorner: { x: 0, y: 0 },
      secondCorner: { x: 10, y: 5 },
    }),
    makeEntity(
      "text",
      {
        kind: "text",
        text: "Hi",
        fontName: "Arial",
        fontSize: 10,
        placement: { origin: { x: 0, y: 0 }, width: 10, height: 5, rotation: 0 },
      },
      { className: "annotation" },
    ),
    makeEntity(
      "image",
      {
        kind: "image",
        imageRef: { id: "asset_1", status: "resolved" },
        placement: {
          firstCorner: { x: 0, y: 0 },
          secondCorner: { x: 10, y: 5 },
        },
      },
      { className: "annotation" },
    ),
    makeEntity("polyline", {
      kind: "polyline",
      points: [
        { x: 0, y: 0 },
        { x: 5, y: 0 },
        { x: 5, y: 5 },
      ],
      closed: false,
    }),
  ];
}

// ---------------------------------------------------------------------------
// 13 entity kinds and classes
// ---------------------------------------------------------------------------

describe("13 sketch entity kinds", () => {
  it("declares exactly the ADR-MAP-05 kinds", () => {
    expect(SKETCH_ENTITY_KINDS).toHaveLength(13);
    expect([...SKETCH_ENTITY_KINDS]).toEqual([
      "point",
      "line",
      "circle",
      "arc",
      "ellipse",
      "ellipticalArc",
      "bezier",
      "fitSpline",
      "regularPolygon",
      "rectangle",
      "text",
      "image",
      "polyline",
    ]);
    for (const kind of SKETCH_ENTITY_KINDS) {
      expect(SKETCH_ENTITY_KIND_INFO[kind]).toBeDefined();
    }
  });

  it("validates a definition containing all 13 kinds and round-trips JSON", () => {
    const definition = makeDefinition(allKindEntities());
    const validated = unwrap(validateSketchDefinition(definition));
    expect(validated.entities).toHaveLength(13);
    const roundTripped = JSON.parse(JSON.stringify(validated)) as unknown;
    expect(unwrap(validateSketchDefinition(roundTripped))).toEqual(validated);
  });

  it("rejects class:\"reference\" and unknown classes", () => {
    const referenceEntity = makeEntity("line", {
      kind: "line",
      start: { x: 0, y: 0 },
      end: { x: 1, y: 0 },
    });
    const tampered = { ...referenceEntity, class: "reference" };
    expect(failureCodes(validateSketchEntity(tampered))).toContain(
      "sketch/reference-class-forbidden",
    );

    const unknownClass = { ...referenceEntity, class: "datum" };
    expect(failureCodes(validateSketchEntity(unknownClass))).toContain(
      "sketch/invalid-envelope",
    );
  });

  it("rejects unknown kinds and numeric local ids", () => {
    expect(
      failureCodes(validateSketchEntity({ id: "ent_x", kind: "splineV1" })),
    ).toContain("sketch/unknown-kind");
    expect(
      failureCodes(
        validateSketchEntity({
          id: 7,
          kind: "line",
          class: "normal",
          origin: "user",
          geometry: { kind: "line", start: { x: 0, y: 0 }, end: { x: 1, y: 0 } },
        }),
      ),
    ).toContain("sketch/positional-reference");
  });

  it("rejects solved and positional fields in design params", () => {
    const definition = makeDefinition(allKindEntities());
    const withSolved = { ...definition, solved: { vertices: [] } };
    expect(failureCodes(validateSketchDefinition(withSolved))).toContain(
      "sketch/legacy-solved-field",
    );

    const withSolvedPosition = {
      ...definition,
      entities: [
        {
          ...definition.entities[0],
          geometry: {
            ...(definition.entities[0].geometry as unknown as Record<string, unknown>),
            solvedPosition: { x: 0, y: 0 },
          },
        },
      ],
    };
    expect(failureCodes(validateSketchDefinition(withSolvedPosition))).toContain(
      "sketch/legacy-solved-field",
    );
    expect(findForbiddenSketchDesignField({ regionIndex: 2 })?.code).toBe(
      "sketch/positional-reference",
    );
  });
});

// ---------------------------------------------------------------------------
// Constraint catalog
// ---------------------------------------------------------------------------

describe("constraint catalog", () => {
  it("has 16 manual rows including dimension, 10 subfamilies and G1/G2/G3", () => {
    expect(MANUAL_CONSTRAINT_KINDS).toHaveLength(16);
    expect([...MANUAL_CONSTRAINT_KINDS]).toContain("dimension");
    expect(SKETCH_CONSTRAINT_CATALOG).toHaveLength(16);
    expect(DIMENSION_SUBFAMILIES).toHaveLength(10);
    expect([...SKETCH_CONTINUITY_LEVELS]).toEqual(["G1", "G2", "G3"]);
    const catalog = unwrap(validateSketchConstraintCatalog());
    expect(catalog.manualConstraintCount).toBe(16);
    expect(catalog.dimensionSubfamilyCount).toBe(10);
  });

  it("maps continuity to tangent=G1, curvature=G2, flow=G3 only", () => {
    expect(sketchConstraintEffectiveContinuity("tangent")).toBe("G1");
    expect(sketchConstraintEffectiveContinuity("curvature")).toBe("G2");
    expect(sketchConstraintEffectiveContinuity("flow")).toBe("G3");
    expect(sketchConstraintEffectiveContinuity("parallel")).toBeUndefined();
  });

  it("rejects Tolerance on arc length and single-line minimum distance", () => {
    expect(isSketchDimensionToleranceApplicable("arcLength")).toBe(false);
    expect(isSketchDimensionToleranceApplicable("minimumDistance")).toBe(true);
    expect(
      isSketchDimensionToleranceApplicable("minimumDistance", { singleLineDistance: true }),
    ).toBe(false);
    expect(isSketchDimensionToleranceApplicable("angle")).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// Profile eligibility / classification
// ---------------------------------------------------------------------------

const squareTokens: SketchProfileEdgeToken[] = [
  { edgeId: curveId("crv_e0"), entityId: entityId("ent_square"), direction: 1 },
  { edgeId: curveId("crv_e1"), entityId: entityId("ent_square"), direction: 1 },
  { edgeId: curveId("crv_e2"), entityId: entityId("ent_square"), direction: 1 },
  { edgeId: curveId("crv_e3"), entityId: entityId("ent_square"), direction: 1 },
];

const squarePoints = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
];

function chain(
  start: string,
  end: string,
  points: readonly { readonly x: number; readonly y: number }[],
  tokens: readonly SketchProfileEdgeToken[] = squareTokens,
): SketchProfileChainInput {
  return {
    edgeTokens: tokens,
    startVertexId: vertexId(start),
    endVertexId: vertexId(end),
    boundaryPoints: points,
  };
}

function firstLoop(chains: readonly SketchProfileChainInput[]): SketchProfileLoop {
  const classification = classifySketchProfileChains(chains);
  expect(classification.loops).toHaveLength(1);
  return classification.loops[0];
}

describe("profile eligibility", () => {
  it("excludes construction and image, and keeps text kind-eligible", () => {
    const construction = makeEntity(
      "line",
      { kind: "line", start: { x: 0, y: 0 }, end: { x: 1, y: 0 } },
      { className: "construction" },
    );
    expect(entityProfileEligibility(construction)).toEqual({
      eligible: false,
      reason: "constructionExcluded",
      kindRule: false,
    });

    const image = allKindEntities().find((entity) => entity.kind === "image");
    expect(entityProfileEligibility(image)).toMatchObject({
      eligible: false,
      reason: "imageProfileNotEligible",
    });

    const text = allKindEntities().find((entity) => entity.kind === "text");
    expect(entityProfileEligibility(text)).toMatchObject({
      eligible: true,
      reason: "textKindEligible",
      kindRule: true,
    });

    const point = allKindEntities().find((entity) => entity.kind === "point");
    expect(entityProfileEligibility(point)).toMatchObject({
      eligible: false,
      reason: "pointHasNoProfile",
    });
  });

  it("fails projected geometry closed when the external reference is unresolved", () => {
    const projected = makeEntity(
      "line",
      { kind: "line", start: { x: 0, y: 0 }, end: { x: 1, y: 0 } },
      { origin: "projected", externalRefId: "xref_1" },
    );
    expect(entityProfileEligibility(projected)).toMatchObject({
      eligible: false,
      reason: "externalReferenceUnresolved",
    });
  });
});

describe("profile chain classification", () => {
  it("closes a loop by persistent vertex identity", () => {
    const loop = firstLoop([chain("vtx_s", "vtx_s", squarePoints)]);
    expect(loop.closed).toBe(true);
    expect(loop.area).toBe(100);
    const result = requestSolidSketchProfile({ chains: [chain("vtx_s", "vtx_s", squarePoints)] });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.regions).toHaveLength(1);
      expect(result.extrusionEligible).toBe(true);
    }
  });

  it("keeps open chains as wires and rejects them for solid profiles", () => {
    const open = chain("vtx_s", "vtx_e", [
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 5, y: 5 },
    ]);
    const classification = classifySketchProfileChains([open]);
    expect(classification.loops).toHaveLength(0);
    expect(classification.wires).toHaveLength(1);

    const solid = requestSolidSketchProfile({ chains: [open] });
    expect(solid.ok).toBe(false);
    if (!solid.ok) {
      expect(solid.diagnostics.map((entry) => entry.code)).toContain("sketch/profile-open");
    }

    const allowed = requestSolidSketchProfile({ chains: [open], allowOpenProfiles: true });
    expect(allowed.ok).toBe(true);
    if (allowed.ok) {
      expect(allowed.extrusionEligible).toBe(false);
      expect(allowed.wires).toHaveLength(1);
    }
  });

  it("reports near-miss endpoints without closing them by display tolerance", () => {
    const nearMiss = chain("vtx_s", "vtx_e", [
      { x: 0, y: 0 },
      { x: 5, y: 0 },
      { x: 5, y: 5 },
      { x: 0.0005, y: 0 },
    ]);
    const classification = classifySketchProfileChains([nearMiss]);
    expect(classification.loops).toHaveLength(0);
    expect(classification.wires).toHaveLength(1);
    const nearMissDiagnostic = classification.diagnostics.find(
      (entry) => entry.code === "sketch/profile-near-miss",
    );
    expect(nearMissDiagnostic).toBeDefined();
    expect(nearMissDiagnostic?.details?.closedByDisplayTolerance).toBe(false);

    const solid = requestSolidSketchProfile({ chains: [nearMiss] });
    expect(solid.ok).toBe(false);
  });

  it("rejects self-intersecting and degenerate closed chains", () => {
    const bowtie = chain("vtx_b", "vtx_b", [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 10, y: 0 },
      { x: 0, y: 10 },
    ]);
    expect(
      classifySketchProfileChains([bowtie]).diagnostics.map((entry) => entry.code),
    ).toContain("sketch/profile-self-intersect");

    const collapsed = chain("vtx_c", "vtx_c", [
      { x: 0, y: 0 },
      { x: 10, y: 0 },
    ]);
    expect(
      classifySketchProfileChains([collapsed]).diagnostics.map((entry) => entry.code),
    ).toContain("sketch/profile-degenerate");
  });

  it("derives nested outer/hole loops by even-odd containment, not area order", () => {
    const outer = firstLoop([chain("vtx_o", "vtx_o", squarePoints)]);
    const inner = firstLoop([
      chain("vtx_i", "vtx_i", [
        { x: 2, y: 2 },
        { x: 4, y: 2 },
        { x: 4, y: 4 },
        { x: 2, y: 4 },
      ]),
    ]);
    const nesting = classifySketchProfileNesting([outer, inner]);
    expect(nesting.ok).toBe(true);
    if (nesting.ok) {
      expect(nesting.regions).toHaveLength(1);
      const region = nesting.regions[0];
      expect(region.loops.map((loop) => loop.role)).toEqual(["outer", "hole"]);
      expect(region.area).toBe(96);
      expect(region.signature).toContain("sketch-region-signature-v1:");
    }
  });

  it("fails closed when loops cross or touch", () => {
    const left = firstLoop([chain("vtx_l", "vtx_l", squarePoints)]);
    const right = firstLoop([
      chain("vtx_r", "vtx_r", [
        { x: 5, y: 5 },
        { x: 15, y: 5 },
        { x: 15, y: 15 },
        { x: 5, y: 15 },
      ]),
    ]);
    const nesting = classifySketchProfileNesting([left, right]);
    expect(nesting.ok).toBe(false);
    if (isNestingFailure(nesting)) {
      expect(nesting.diagnostics.map((entry) => entry.code)).toContain(
        "sketch/profile-ambiguous-nesting",
      );
    }
  });

  it("orders regions by signature, independent of input order and area", () => {
    const large = firstLoop([chain("vtx_a", "vtx_a", squarePoints)]);
    const small = firstLoop([
      chain(
        "vtx_b",
        "vtx_b",
        [
          { x: 20, y: 0 },
          { x: 25, y: 0 },
          { x: 25, y: 5 },
          { x: 20, y: 5 },
        ],
        [
          {
            edgeId: curveId("crv_small_0"),
            entityId: entityId("ent_small"),
            direction: 1,
          },
        ],
      ),
    ]);
    const forward = classifySketchProfileNesting([large, small]);
    const reverse = classifySketchProfileNesting([small, large]);
    expect(forward.ok).toBe(true);
    expect(reverse.ok).toBe(true);
    if (forward.ok && reverse.ok) {
      expect(forward.regions.map((region) => region.signature)).toEqual(
        reverse.regions.map((region) => region.signature),
      );
      const signatures = forward.regions.map((region) => region.signature);
      expect([...signatures].sort()).toEqual(signatures);
    }
  });

  it("rejects selection of unknown entities without area/index fallback", () => {
    const solid = requestSolidSketchProfile({
      chains: [chain("vtx_s", "vtx_s", squarePoints)],
      selection: { entityIds: [entityId("ent_missing")] },
    });
    expect(solid.ok).toBe(false);
    if (!solid.ok) {
      expect(solid.diagnostics.map((entry) => entry.code)).toContain("sketch/region-missing");
    }
  });
});

describe("text glyph profiles", () => {
  const glyphToken: SketchProfileEdgeToken = {
    edgeId: curveId("crv_glyph_0"),
    entityId: entityId("ent_text"),
    direction: 1,
  };

  it("accepts a closed, simple, non-degenerate glyph contour", () => {
    const result = classifyTextGlyphContours([
      { edgeToken: glyphToken, closed: true, points: squarePoints },
    ]);
    expect(result.ok).toBe(true);
    expect(result.loops).toHaveLength(1);
  });

  it("rejects open contours but keeps other valid contours", () => {
    const invalid: SketchTextGlyphContourInput = {
      edgeToken: { ...glyphToken, edgeId: curveId("crv_glyph_1") },
      closed: false,
      points: squarePoints,
    };
    const result = classifyTextGlyphContours([
      { edgeToken: glyphToken, closed: true, points: squarePoints },
      invalid,
    ]);
    expect(result.ok).toBe(true);
    expect(result.loops).toHaveLength(1);
    expect(result.diagnostics.map((entry) => entry.code)).toContain(
      "sketch/text-glyph-invalid",
    );
  });

  it("reports missing glyph contours", () => {
    const result = classifyTextGlyphContours([]);
    expect(result.ok).toBe(false);
    expect(result.diagnostics.map((entry) => entry.code)).toContain(
      "sketch/text-glyph-missing",
    );
  });
});

// ---------------------------------------------------------------------------
// Solve result / output
// ---------------------------------------------------------------------------

const lineEntityId = entityId("ent_line_solve");
const lineStartId = vertexId("vtx_line_start");
const lineEndId = vertexId("vtx_line_end");

const solvedGeometry = {
  entities: [
    {
      entityId: lineEntityId,
      kind: "line",
      class: "normal",
      geometry: {
        kind: "line",
        start: { x: 0, y: 0 },
        end: { x: 10, y: 0 },
      },
    } as SketchSolvedEntity,
  ],
  vertices: [
    {
      vertexId: lineStartId,
      entityId: lineEntityId,
      role: "start" as const,
      position: { x: 0, y: 0 },
    },
    {
      vertexId: lineEndId,
      entityId: lineEntityId,
      role: "end" as const,
      position: { x: 10, y: 0 },
    },
  ],
  draggedVertexIds: [],
};

function makeSolveInput(overrides: Partial<SketchSolveResultInput> = {}): SketchSolveResultInput {
  return {
    sketchId,
    sketchRevision: 1,
    designHash: "design-hash-1",
    paramsVersion: 2,
    status: "solved",
    dof: 0,
    residualMax: 0,
    iterations: 3,
    solverId: "solver-synthetic",
    solverVersion: "1.0.0",
    solverLengthTolerance: 1e-7,
    solverAngleTolerance: 1e-9,
    seed: 1729,
    diagnostics: [],
    failedConstraintIds: [],
    redundantConstraintIds: [],
    conflictRank: [],
    solved: solvedGeometry,
    ...overrides,
  };
}

function makeSolvedResult(overrides: Partial<SketchSolveResultInput> = {}): SketchSolveResult {
  return unwrap(createSketchSolveResult(makeSolveInput(overrides)));
}

const failureDiagnostic: SketchDiagnostic = {
  code: "sketch/solve-envelope-invalid",
  message: "solver did not converge",
};

describe("SketchSolveResult", () => {
  it("derives ok/validity only for solved", () => {
    const solved = makeSolvedResult();
    expect(solved.status).toBe("solved");
    expect(solved.ok).toBe(true);
    expect(solved.dof).toBe(0);
    expect(solved.validity.valid).toBe(true);
    expect(solved.validity.outputEligible).toBe(true);
    expect(solved.solvedHash.startsWith("sketch-solved-v1:")).toBe(true);
    expect(isSketchSolveResultConsumable(solved)).toBe(true);
  });

  it("marks under-constrained as not ok and not downstream consumable", () => {
    const under = makeSolvedResult({ status: "underConstrained", dof: 2 });
    expect(under.ok).toBe(false);
    expect(under.dof).toBe(2);
    expect(under.validity.valid).toBe(true);
    expect(under.validity.outputEligible).toBe(false);
    expect(isSketchSolveResultConsumable(under)).toBe(false);
  });

  it("marks over-constrained with conflict rank and no output eligibility", () => {
    const over = makeSolvedResult({
      status: "overConstrained",
      dof: 0,
      failedConstraintIds: [constraintId("c_failed")],
      redundantConstraintIds: [constraintId("c_redundant")],
      conflictRank: [
        { constraintId: constraintId("c_failed"), rank: 1, reason: "conflictingNominalValue" },
      ],
    });
    expect(over.ok).toBe(false);
    expect(over.validity.valid).toBe(false);
    expect(over.validity.outputEligible).toBe(false);
    expect(over.conflictRank[0].rank).toBe(1);
  });

  it("keeps failed explicit and never produces an output", () => {
    const failed = makeSolvedResult({
      status: "failed",
      dof: 0,
      diagnostics: [failureDiagnostic],
    });
    expect(failed.ok).toBe(false);
    expect(failed.validity.valid).toBe(false);
    expect(failed.validity.outputEligible).toBe(false);

    const created = createSketchOutput(failed, { curves: [], regions: [], wires: [] });
    expect(created.ok).toBe(false);
    if (!created.ok) {
      expect(created.diagnostics.map((entry) => entry.code)).toContain(
        "sketch/solve-not-consumable",
      );
    }
  });

  it("allows a non-finite residual only on failed results and marks residualsFinite=false", () => {
    const nonFinite = makeSolvedResult({
      status: "failed",
      dof: 0,
      residualMax: Number.POSITIVE_INFINITY,
      diagnostics: [failureDiagnostic],
    });
    expect(nonFinite.validity.residualsFinite).toBe(false);
    expect(nonFinite.validity.valid).toBe(false);
    expect(nonFinite.ok).toBe(false);
    expect(unwrap(validateSketchSolveResult(nonFinite)).solvedHash).toBe(nonFinite.solvedHash);

    expect(
      failureCodes(
        createSketchSolveResult(makeSolveInput({ residualMax: Number.POSITIVE_INFINITY })),
      ),
    ).toContain("sketch/solve-envelope-invalid");
  });

  it("rejects a conflict status and inconsistent DOF states", () => {
    expect(
      failureCodes(
        createSketchSolveResult(makeSolveInput({ status: "conflict" as never })),
      ),
    ).toContain("sketch/solve-envelope-invalid");

    expect(
      failureCodes(createSketchSolveResult(makeSolveInput({ status: "solved", dof: 2 }))),
    ).toContain("sketch/solve-envelope-invalid");

    expect(
      failureCodes(
        createSketchSolveResult(makeSolveInput({ status: "underConstrained", dof: 0 })),
      ),
    ).toContain("sketch/solve-envelope-invalid");

    expect(
      failureCodes(
        createSketchSolveResult(
          makeSolveInput({
            status: "overConstrained",
            failedConstraintIds: [],
            redundantConstraintIds: [],
            conflictRank: [],
          }),
        ),
      ),
    ).toContain("sketch/solve-envelope-invalid");
  });

  it("recomputes and validates solvedHash; tampering fails closed", () => {
    const solved = makeSolvedResult();
    const recomputed = computeSketchSolvedHash({
      ...solved,
    });
    expect(recomputed).toBe(solved.solvedHash);

    const hashTampered = { ...solved, solvedHash: "sketch-solved-v1:deadbeefdeadbeef" };
    expect(failureCodes(validateSketchSolveResult(hashTampered))).toContain(
      "sketch/solved-hash-mismatch",
    );

    interface MutableSolvedResult {
      solved: { entities: Array<{ geometry: unknown }> };
    }
    const geometryTampered = JSON.parse(JSON.stringify(solved)) as MutableSolvedResult;
    geometryTampered.solved.entities[0].geometry = {
      kind: "line",
      start: { x: 0, y: 0 },
      end: { x: 11, y: 0 },
    };
    expect(failureCodes(validateSketchSolveResult(geometryTampered))).toContain(
      "sketch/solved-hash-mismatch",
    );

    const okTampered = {
      ...makeSolvedResult({ status: "underConstrained", dof: 2 }),
    };
    (okTampered as { ok: boolean }).ok = true;
    expect(failureCodes(validateSketchSolveResult(okTampered))).toContain(
      "sketch/solve-envelope-invalid",
    );
  });

  it("round-trips a solve result through JSON", () => {
    const solved = makeSolvedResult();
    const parsed = JSON.parse(JSON.stringify(solved)) as unknown;
    const validated = unwrap(validateSketchSolveResult(parsed));
    expect(validated.solvedHash).toBe(solved.solvedHash);
    expect(validated.status).toBe("solved");
  });
});

// ---------------------------------------------------------------------------
// SketchOutput
// ---------------------------------------------------------------------------

function makeOutputGeometry(loop: SketchProfileLoop) {
  const region: SketchOutputRegion = {
    regionId: regionId("lbid_region_1"),
    signature: computeSketchRegionSignature(loop),
    loops: [
      {
        role: "outer",
        direction: loop.area > 0 ? 1 : -1,
        edgeTokens: loop.edgeTokens,
        area: Math.abs(loop.area),
      },
    ],
    area: Math.abs(loop.area),
  };
  return {
    curves: [
      {
        curveId: curveId("lbid_curve_1"),
        entityId: lineEntityId,
        role: "curve",
        vertexIds: [lineStartId, lineEndId],
        closedSingle: false,
      },
    ],
    regions: [region],
    wires: [] as SketchOutputWire[],
  };
}

describe("SketchOutput", () => {
  const loop = firstLoop([chain("vtx_s", "vtx_s", squarePoints)]);
  const geometry = makeOutputGeometry(loop);

  it("creates a consumable output for solved results", () => {
    const solved = makeSolvedResult();
    const output = unwrap(
      createSketchOutput(solved, geometry, {
        scope: outputScope,
        expectedRevision: solved.sketchRevision,
        expectedDesignHash: solved.designHash,
      }),
    );
    expect(output.sketchRevision).toBe(1);
    expect(output.validity.solveStatus).toBe("solved");
    expect(output.validity.valid).toBe(true);
    expect(output.validity.outputEligible).toBe(true);
    expect(isSketchOutputDownstreamConsumable(output)).toBe(true);
    expect(unwrap(consumeSketchOutput(output)).regions).toHaveLength(1);
    expect(unwrap(selectSketchOutputRegion(output.regions, regionId("lbid_region_1"))).signature).toBe(
      geometry.regions[0].signature,
    );
    const missing = selectSketchOutputRegion(output.regions, regionId("lbid_region_missing"));
    expect(missing.ok).toBe(false);
  });

  it("creates under-constrained output with outputEligible=false", () => {
    const under = makeSolvedResult({ status: "underConstrained", dof: 2 });
    const output = unwrap(createSketchOutput(under, geometry, { scope: outputScope }));
    expect(output.validity.valid).toBe(true);
    expect(output.validity.outputEligible).toBe(false);
    expect(isSketchOutputDownstreamConsumable(output)).toBe(false);
    const consumed = consumeSketchOutput(output);
    expect(consumed.ok).toBe(false);
    if (!consumed.ok) {
      expect(consumed.diagnostics.map((entry) => entry.code)).toContain(
        "sketch/solve-not-consumable",
      );
    }
  });

  it("fails stale revision/design pins and unresolved region identity", () => {
    const solved = makeSolvedResult();
    expect(
      failureCodes(createSketchOutput(solved, geometry, { scope: outputScope, expectedRevision: 2 })),
    ).toContain("sketch/stale-revision");
    expect(
      failureCodes(createSketchOutput(solved, geometry, { scope: outputScope, expectedDesignHash: "other" })),
    ).toContain("sketch/stale-design-hash");
    expect(
      failureCodes(
        createSketchOutput(solved, {
          curves: [],
          regions: [{ ...geometry.regions[0], signature: "" }],
          wires: [],
        }),
      ),
    ).toContain("sketch/invalid-value");
  });

  it("validates a JSON round-trip and never marks failed output consumable", () => {
    const solved = makeSolvedResult();
    const output = unwrap(createSketchOutput(solved, geometry, { scope: outputScope }));
    const parsed = JSON.parse(JSON.stringify(output)) as unknown;
    const validated = unwrap(validateSketchOutput(parsed));
    expect(validated.validity.outputEligible).toBe(true);

    const failedOutput = {
      ...output,
      validity: {
        ...output.validity,
        valid: false,
        outputEligible: false,
        solveStatus: "failed",
      },
    };
    const checked = validateSketchOutput(failedOutput);
    expect(checked.ok).toBe(false);
    if (!checked.ok) {
      expect(checked.diagnostics.map((entry) => entry.code)).toContain(
        "sketch/solve-not-consumable",
      );
    }

    const bogusEligible = {
      ...output,
      validity: { ...output.validity, solveStatus: "underConstrained", outputEligible: true },
    };
    expect(failureCodes(validateSketchOutput(bogusEligible))).toContain(
      "sketch/solve-not-consumable",
    );
  });
});

// ---------------------------------------------------------------------------
// Binding persistence and no rebind
// ---------------------------------------------------------------------------

describe("binding persistence", () => {
  const lineEntity = makeEntity("line", {
    kind: "line",
    start: { x: 0, y: 0 },
    end: { x: 10, y: 0 },
  });
  const startVertex = { id: lineStartId, ownerEntityId: lineEntity.id, role: "start" as const };
  const endVertex = { id: lineEndId, ownerEntityId: lineEntity.id, role: "end" as const };

  it("creates a creation-time tuple (entityId, vertexId, role, side) and resolves by id", () => {
    const binding = unwrap(
      createSketchVertexBinding(lineEntity.id, startVertex.id, "start", "start"),
    );
    expect(binding).toMatchObject({
      ref: {
        kind: "vertex",
        entityId: lineEntity.id,
        vertexId: startVertex.id,
        role: "start",
      },
      role: "vertex",
      side: "start",
    });
    const resolution = resolveSketchBinding(binding, {
      entities: [lineEntity],
      vertices: [startVertex, endVertex],
    });
    expect(resolution.status).toBe("resolved");
    if (resolution.status === "resolved") {
      expect(resolution.target.kind).toBe("vertex");
    }
  });

  it("goes stale instead of rebinding to a nearby surviving point", () => {
    const binding = unwrap(createSketchVertexBinding(lineEntity.id, startVertex.id, "start", "start"));
    const otherVertex = {
      id: vertexId("vtx_other_start"),
      ownerEntityId: lineEntity.id,
      role: "start" as const,
    };
    const resolution = resolveSketchBinding(binding, {
      entities: [lineEntity],
      vertices: [otherVertex, endVertex],
    });
    expect(resolution.status).toBe("stale");
    if (resolution.status === "stale") {
      expect(resolution.reason).toBe("missing");
      expect(resolution.diagnostics.every((entry) => entry.preventedRebind === true)).toBe(true);
      expect(resolution.diagnostics.map((entry) => entry.code)).toContain(
        "sketch/prevented-rebind",
      );
    }
  });

  it("goes stale on role/owner mismatch and tombstoned identity", () => {
    const binding = unwrap(createSketchVertexBinding(lineEntity.id, startVertex.id, "start"));
    const roleMismatch = resolveSketchBinding(binding, {
      entities: [lineEntity],
      vertices: [{ ...startVertex, role: "end" }, endVertex],
    });
    expect(roleMismatch.status).toBe("stale");
    if (roleMismatch.status === "stale") expect(roleMismatch.reason).toBe("role-mismatch");

    const tombstoned = resolveSketchBinding(binding, {
      entities: [lineEntity],
      vertices: [startVertex, endVertex],
      tombstonedIds: [startVertex.id],
    });
    expect(tombstoned.status).toBe("stale");
    if (tombstoned.status === "stale") expect(tombstoned.reason).toBe("tombstoned");
  });

  it("exposes no nearest-point/geometric rebinding helper", () => {
    expect(Object.keys(sketchIrModule).some((key) => /nearest/i.test(key))).toBe(false);
    expect(Object.keys(sketchIrModule).some((key) => /rebind/i.test(key))).toBe(false);
  });

  it("rejects entity bindings with numeric local ids", () => {
    expect(failureCodes(createSketchEntityBinding(7 as never))).toContain(
      "sketch/invalid-value",
    );
  });
});

// ---------------------------------------------------------------------------
// Legacy migration classification
// ---------------------------------------------------------------------------

describe("legacy sketch migration", () => {
  const entityRef = { kind: "legacySketchEntity", sketchId: "sketch-1", localId: 3 };
  const regionRef = {
    kind: "legacyRegion",
    sketchId: "sketch-1",
    regionIndex: 0,
    sketchRevision: 2,
  };

  it("maps only with verified provenance, hash/revision proof and one candidate", () => {
    const mapped = classifyLegacySketchRef(entityRef, {
      source: "oplog",
      preMigrationHash: "hash-1",
      destructiveEditSinceReference: false,
      candidates: [{ stableId: stableId("lbid_ent_3"), kind: "legacySketchEntity" }],
    });
    expect(mapped.status).toBe("mapped");
    if (mapped.status === "mapped") {
      expect(mapped.stableId).toBe(stableId("lbid_ent_3"));
    }
  });

  it("never treats current inventory or area index as evidence", () => {
    const currentInventory = classifyLegacySketchRef(entityRef, {
      source: "current-inventory",
      preMigrationHash: "hash-1",
      destructiveEditSinceReference: false,
      candidates: [{ stableId: stableId("lbid_ent_3"), kind: "legacySketchEntity" }],
    });
    expect(currentInventory.status).toBe("legacy-unresolved");

    const noSignature = classifyLegacySketchRef(regionRef, {
      source: "oplog",
      referenceRevision: 2,
      currentRevision: 2,
      preMigrationRevision: 2,
      destructiveEditSinceReference: false,
      candidates: [{ stableId: stableId("lbid_region_1"), kind: "legacyRegion" }],
    });
    expect(noSignature.status).toBe("legacy-unresolved");
    if (noSignature.status === "legacy-unresolved") {
      expect(noSignature.reason).toBe("region-signature-required");
    }
  });

  it("maps a region only with signature and equal revisions", () => {
    const mapped = classifyLegacySketchRef(regionRef, {
      source: "naming-ledger",
      referenceRevision: 2,
      currentRevision: 2,
      preMigrationRevision: 2,
      destructiveEditSinceReference: false,
      evidenceHash: "evidence-1",
      candidates: [
        {
          stableId: stableId("lbid_region_1"),
          kind: "legacyRegion",
          signature: "sketch-region-signature-v1:abc",
        },
      ],
    });
    expect(mapped.status).toBe("mapped");

    const reordered = classifyLegacySketchRef(regionRef, {
      source: "naming-ledger",
      referenceRevision: 2,
      currentRevision: 3,
      preMigrationRevision: 2,
      destructiveEditSinceReference: false,
      candidates: [
        {
          stableId: stableId("lbid_region_1"),
          kind: "legacyRegion",
          signature: "sketch-region-signature-v1:abc",
        },
      ],
    });
    expect(reordered.status).toBe("legacy-unresolved");
  });

  it("distinguishes ambiguous, missing and unsupported legacy refs", () => {
    const ambiguous = classifyLegacySketchRef(entityRef, {
      source: "oplog",
      preMigrationHash: "hash-1",
      destructiveEditSinceReference: false,
      candidates: [
        { stableId: stableId("lbid_ent_1"), kind: "legacySketchEntity" },
        { stableId: stableId("lbid_ent_2"), kind: "legacySketchEntity" },
      ],
    });
    expect(ambiguous.status).toBe("ambiguous");

    const missing = classifyLegacySketchRef(entityRef, {
      source: "oplog",
      preMigrationHash: "hash-1",
      destructiveEditSinceReference: false,
      candidates: [],
    });
    expect(missing.status).toBe("missing");

    const unsupported = classifyLegacySketchRef({ kind: "legacySpline", localId: 1 });
    expect(unsupported.status).toBe("unsupported");
  });
});

// ---------------------------------------------------------------------------
// Determinism / canonicalization
// ---------------------------------------------------------------------------

describe("deterministic canonicalization", () => {
  it("sorts object keys and preserves array order", () => {
    expect(sketchCanonicalJson({ b: 1, a: { d: 4, c: 3 } })).toBe(
      '{"a":{"c":3,"d":4},"b":1}',
    );
    expect(sketchCanonicalJson({ list: [2, 1], missing: undefined })).toBe(
      '{"list":[2,1]}',
    );
  });

  it("computes the same region signature regardless of token order", () => {
    const forward = firstLoop([chain("vtx_s", "vtx_s", squarePoints)]);
    const reversedTokens = [...squareTokens].reverse();
    const reversed = firstLoop([chain("vtx_s", "vtx_s", squarePoints, reversedTokens)]);
    expect(computeSketchRegionSignature(forward)).toBe(
      computeSketchRegionSignature(reversed),
    );
  });

  it("has a fixed supported solve status set without conflict", () => {
    expect([...SKETCH_SOLVE_STATUSES]).toEqual([
      "solved",
      "underConstrained",
      "overConstrained",
      "failed",
    ]);
  });
});

// ---------------------------------------------------------------------------
// Type sanity (compile-time only)
// ---------------------------------------------------------------------------

// Keep the imported `text contour` type referenced for the type-checked tests.
const _typedContour: SketchTextGlyphContourInput | undefined = undefined;
void _typedContour;
