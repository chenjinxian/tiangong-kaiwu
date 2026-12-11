/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * B1-SKETCH-SHARED first slice tests (ADR-MAP-15 / B0-SKETCH B0-OD-01).
 *
 * Pure shared-contract tests only: no solver, kernel, RPC, backend, drag
 * session, migration execution or live-stack claim. X-05/X-11/S-4/AT-12/
 * NR-008/009/010/conic remain B1 implementation gates.
 */

import { describe, expect, it } from "vitest";
import * as sketchModule from "./sketch-ir.js";
import {
  canonicalSolverNeutralConstraintOrder,
  classifySketchParamsVersion,
  computeSketchRegionSignatureFromLoopRefs,
  createLegacySolvedSnapshot,
  createSketchOutput,
  createSketchSolveResult,
  entityProfileEligibility,
  findForbiddenSketchDesignField,
  matchSketchOutputRegionRef,
  parseSketchDefinitionV2,
  parseSolverNeutralSketchIR,
  planSketchV2Write,
  readSketchParams,
  SKETCH_B1_IMPLEMENTATION_GATES,
  sketchCanonicalJson,
  type SketchConstraintId,
  sketchContentDigest,
  type SketchContractResult,
  type SketchDiagnostic,
  type SketchEntity,
  type SketchSolveResult,
  type SketchSolveResultInput,
  sketchVertexOwnerEntityIds,
  sketchVertexOwnsEntity,
  sketchVertexRoleForEntity,
  SOLVER_NEUTRAL_SKETCH_IR_VERSION,
  type SolverNeutralSketchIR,
  validateSketchConstraint,
  validateSketchDefinition,
  validateSketchEntity,
  validateSketchOutput,
  validateSketchSolveResult,
} from "./sketch-ir.js";
import type { RegionRefV2 } from "./identity-v2.js";
import type { WritePlan } from "./version-gate.js";
import type {
  ConfigContext,
  FeatureInstanceId,
  PersistentRef,
  SketchEntityId,
  SketchId,
  SketchVertexId,
} from "./identity.js";
import type { QuerySpecV2 } from "./query-v2.js";

// ---------------------------------------------------------------------------
// Canonical fixtures (opaque lbid_ + 32 lowercase hex; no positional ids)
// ---------------------------------------------------------------------------

const cid = (suffix: string): string => `lbid_${suffix.padStart(32, "0")}`;

const sketchId = cid("1") as SketchId;
const entityId = cid("2") as SketchEntityId;
const startVertexId = cid("3") as SketchVertexId;
const endVertexId = cid("4") as SketchVertexId;
const constraintId = cid("5") as SketchConstraintId;
const featureInstanceId = cid("6") as FeatureInstanceId;
const planeId = cid("7");
const regionId = cid("8") as RegionRefV2["regionId"];
const externalSketchEntityId = cid("9") as SketchEntityId;

const defaultConfig: ConfigContext = { mode: "default" };

const planeFrame = {
  origin: { x: 0, y: 0, z: 0 },
  xAxis: { x: 1, y: 0, z: 0 },
  yAxis: { x: 0, y: 1, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
};

function v2PlaneRef(): unknown {
  return {
    refVersion: 2,
    kind: "plane",
    scope: {
      documentRef: { documentToken: "doc-token-1" },
      workspaceRef: { workspaceId: "workspace-1", kind: "partStudio" },
      versionRef: { kind: "pinned", changesetId: "changeset-1" },
      configContext: defaultConfig,
    },
    planeId,
  };
}

function v2RegionRef(signature?: string, revision = 1): RegionRefV2 {
  return {
    refVersion: 2,
    kind: "region",
    scope: {
      documentRef: { documentToken: "doc-token-1" },
      workspaceRef: { workspaceId: "workspace-1", kind: "partStudio" },
      versionRef: { kind: "pinned", changesetId: "changeset-1" },
      configContext: defaultConfig,
    },
    sketchId,
    regionId,
    paramsVersion: 2,
    sketchRevision: revision,
    ...(signature === undefined ? {} : { signature }),
  } as unknown as RegionRefV2;
}

const lineEntity: SketchEntity = {
  id: entityId,
  kind: "line",
  class: "normal",
  origin: "user",
  vertexIds: [startVertexId, endVertexId],
  geometry: {
    kind: "line",
    start: { x: 0, y: 0 },
    end: { x: 10, y: 0 },
  },
};

const imageEntity: SketchEntity = {
  id: externalSketchEntityId,
  kind: "image",
  class: "annotation",
  origin: "user",
  vertexIds: [],
  geometry: {
    kind: "image",
    imageRef: { id: "asset-1", status: "resolved" },
    placement: {
      firstCorner: { x: 0, y: 0 },
      secondCorner: { x: 10, y: 5 },
    },
  },
};

function v2Vertex(
  id: SketchVertexId,
  role: "start" | "end",
  x: number,
): {
  readonly id: SketchVertexId;
  readonly ownerEntityId: SketchEntityId;
  readonly role: "start" | "end";
  readonly nominal: { readonly x: number; readonly y: number };
  readonly nominalSource: "user";
} {
  return {
    id,
    ownerEntityId: entityId,
    role,
    nominal: { x, y: 0 },
    nominalSource: "user",
  };
}

const horizontalDimension = {
  id: constraintId,
  kind: "dimension",
  bindings: [
    { ref: { kind: "vertex", entityId, vertexId: startVertexId, role: "start" }, role: "from" },
    { ref: { kind: "vertex", entityId, vertexId: endVertexId, role: "end" }, role: "to" },
  ],
  dimension: {
    subfamily: "horizontal",
    driving: true,
    nominal: { value: 10, unit: "mm", dimension: { length: 1 } },
  },
  origin: "user",
  deletable: true,
} as const;

function v2Definition(overrides: Record<string, unknown> = {}): unknown {
  return {
    sketchId,
    paramsVersion: 2,
    plane: { ref: v2PlaneRef(), resolvedFrame: planeFrame },
    unitSystem: { length: "mm", angle: "rad" },
    entities: [lineEntity],
    vertices: [v2Vertex(startVertexId, "start", 0), v2Vertex(endVertexId, "end", 10)],
    constraints: [horizontalDimension],
    externalRefs: [],
    origin: { featureInstanceId },
    ...overrides,
  };
}

const conicEntityId = cid("c1") as SketchEntityId;
const conicStartVertexId = cid("c2") as SketchVertexId;
const conicEndVertexId = cid("c3") as SketchVertexId;
const conicControlVertexId = cid("c4") as SketchVertexId;

function conicDefinition(rho: number = 0.5): unknown {
  return v2Definition({
    entities: [
      {
        id: conicEntityId,
        kind: "conic",
        class: "normal",
        origin: "user",
        vertexIds: [conicStartVertexId, conicEndVertexId, conicControlVertexId],
        geometry: {
          kind: "conic",
          start: { x: 0, y: 0 },
          end: { x: 10, y: 0 },
          control: { x: 5, y: 5 },
          rho,
        },
      },
    ],
    vertices: [
      {
        id: conicStartVertexId,
        ownerEntityId: conicEntityId,
        role: "start",
        nominal: { x: 0, y: 0 },
        nominalSource: "user",
      },
      {
        id: conicEndVertexId,
        ownerEntityId: conicEntityId,
        role: "end",
        nominal: { x: 10, y: 0 },
        nominalSource: "user",
      },
      {
        id: conicControlVertexId,
        ownerEntityId: conicEntityId,
        role: { controlPoint: 0 },
        nominal: { x: 5, y: 5 },
        nominalSource: "user",
      },
    ],
    constraints: [],
  });
}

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

type PlanGateResult = ReturnType<typeof planSketchV2Write>;

function unwrapPlan(result: PlanGateResult): WritePlan {
  if ((result as { readonly ok: boolean }).ok === false) {
    throw new Error(
      `Expected a write plan, got: ${String((result as { readonly code?: string }).code)}`,
    );
  }
  return (result as { readonly value: WritePlan }).value;
}

function planFailureCode(result: PlanGateResult): string | undefined {
  return (result as { readonly ok: boolean }).ok
    ? undefined
    : (result as { readonly code: string }).code;
}

// ---------------------------------------------------------------------------
// v2 design schema: round-trip / cold open / row-level version discipline
// ---------------------------------------------------------------------------

describe("SketchDefinitionV2 schema", () => {
  it("round-trips and cold-opens a JSON payload without solved coordinates", () => {
    const definition = unwrap(parseSketchDefinitionV2(v2Definition()));
    expect(definition.paramsVersion).toBe(2);
    expect(definition.vertices).toHaveLength(2);
    expect(definition.vertices[0].nominal).toEqual({ x: 0, y: 0 });
    expect(definition.constraints[0].id).toBe(constraintId);

    const cold = JSON.parse(JSON.stringify(definition)) as unknown;
    const reopened = unwrap(parseSketchDefinitionV2(cold));
    expect(sketchContentDigest(reopened)).toBe(sketchContentDigest(definition));
    expect(Object.keys(reopened).some((key) => /solved/i.test(key))).toBe(false);
  });

  it("requires exactly paramsVersion 2 and rejects row-level schemaVersion/namingRecordSchemaVersion", () => {
    expect(failureCodes(parseSketchDefinitionV2({ ...(v2Definition() as object), paramsVersion: 1 })))
      .toContain("sketch/invalid-envelope");
    expect(
      failureCodes(parseSketchDefinitionV2({ ...(v2Definition() as object), paramsVersion: undefined })),
    ).toContain("sketch/invalid-envelope");

    expect(
      failureCodes(parseSketchDefinitionV2({ ...(v2Definition() as object), schemaVersion: 2 })),
    ).toContain("sketch/invalid-envelope");
    expect(
      failureCodes(
        parseSketchDefinitionV2({
          ...(v2Definition() as object),
          namingRecordSchemaVersion: 3,
        }),
      ),
    ).toContain("sketch/invalid-envelope");
  });

  it("fails closed on unknown high paramsVersion", () => {
    expect(
      failureCodes(parseSketchDefinitionV2({ ...(v2Definition() as object), paramsVersion: 3 })),
    ).toContain("PARAMS_VERSION_UNSUPPORTED");
  });

  it("rejects solved/solve/solvedPosition keys in v2 design params", () => {
    expect(
      failureCodes(parseSketchDefinitionV2({ ...(v2Definition() as object), solved: {} })),
    ).toContain("sketch/legacy-solved-field");

    const nested = v2Definition() as { entities: Array<Record<string, unknown>> };
    nested.entities[0] = { ...nested.entities[0], solvedPosition: { x: 1, y: 2 } };
    expect(failureCodes(parseSketchDefinitionV2(nested))).toContain("sketch/legacy-solved-field");
  });

  it("requires a fully pinned v2 plane ref and a resolved frame", () => {
    const legacyPlane = {
      kind: "plane",
      scope: { documentRef: { documentToken: "doc-token-1" } },
      planeId: "3",
    } as unknown as PersistentRef;
    const candidates = [
      v2Definition({ plane: { ref: legacyPlane, resolvedFrame: planeFrame } }),
      v2Definition({ plane: { ref: { ...(v2PlaneRef() as object), scope: undefined }, resolvedFrame: planeFrame } }),
      v2Definition({ plane: { ref: v2PlaneRef() } }),
    ];
    for (const candidate of candidates) {
      expect(failureCodes(parseSketchDefinitionV2(candidate))).toContain("sketch/invalid-envelope");
    }
  });

  it("requires design-time vertex positions and rejects duplicate (entityId, role)", () => {
    const withoutNominal = v2Definition() as { vertices: Array<Record<string, unknown>> };
    delete withoutNominal.vertices[0].nominal;
    expect(failureCodes(parseSketchDefinitionV2(withoutNominal))).toContain("sketch/invalid-value");

    const duplicateRole = v2Definition() as { vertices: Array<Record<string, unknown>> };
    duplicateRole.vertices[1] = { ...duplicateRole.vertices[1], role: "start" };
    expect(failureCodes(parseSketchDefinitionV2(duplicateRole))).toContain("sketch/duplicate-id");
  });

  it("keeps image profile-ineligible by default and rejects persisted profileEligible:true", () => {
    const image = imageEntity;
    expect(entityProfileEligibility(image).eligible).toBe(false);

    const withImage = v2Definition({ entities: [lineEntity, image] });
    expect(unwrap(parseSketchDefinitionV2(withImage)).entities).toHaveLength(2);

    const claimedImage = { ...image, profileEligible: true };
    expect(
      failureCodes(parseSketchDefinitionV2({ ...(v2Definition() as object), entities: [claimedImage] })),
    ).toContain("sketch/profile-image-not-eligible");
  });

  it("rejects class:\"reference\" and unsupported entity classes in v2", () => {
    const referenceClass = { ...lineEntity, class: "reference" };
    expect(
      failureCodes(parseSketchDefinitionV2({ ...(v2Definition() as object), entities: [referenceClass] })),
    ).toContain("sketch/reference-class-forbidden");
  });

  it("accepts the additive SK-C13 conic kind and cold-opens it", () => {
    const parsed = unwrap(parseSketchDefinitionV2(conicDefinition()));
    expect(parsed.entities).toHaveLength(1);
    const conic = parsed.entities[0];
    expect(conic.kind).toBe("conic");
    expect(conic.vertexIds).toEqual([
      conicStartVertexId,
      conicEndVertexId,
      conicControlVertexId,
    ]);
    expect(entityProfileEligibility(conic)).toMatchObject({
      eligible: true,
      reason: "normalCurve",
      kindRule: true,
    });

    const cold = JSON.parse(JSON.stringify(parsed)) as unknown;
    const reopened = unwrap(parseSketchDefinitionV2(cold));
    expect(reopened.entities[0].kind).toBe("conic");
    expect(sketchContentDigest(reopened)).toBe(sketchContentDigest(parsed));
  });

  it("rejects invalid conic rho and start=end in v2 design params", () => {
    for (const rho of [0, 1, 2.9, Number.NaN]) {
      expect(failureCodes(parseSketchDefinitionV2(conicDefinition(rho))), `rho=${rho}`).toContain(
        "sketch/invalid-value",
      );
    }
    const closed = JSON.parse(JSON.stringify(conicDefinition())) as {
      entities: Array<Record<string, unknown>>;
    };
    closed.entities[0].geometry = {
      kind: "conic",
      start: { x: 1, y: 1 },
      end: { x: 1, y: 1 },
      control: { x: 5, y: 5 },
      rho: 0.5,
    };
    expect(failureCodes(parseSketchDefinitionV2(closed))).toContain("sketch/invalid-value");
  });

  it("accepts an SK-C13 conicRho dimension bound to a conic (single design fact)", () => {
    const rhoConstraintId = cid("e1") as SketchConstraintId;
    const rhoDimension = (value: unknown, overrides: Record<string, unknown> = {}): Record<string, unknown> => ({
      id: rhoConstraintId,
      kind: "dimension",
      bindings: [{ ref: { kind: "entity", entityId: conicEntityId }, role: "rho" }],
      dimension: {
        subfamily: "conicRho",
        driving: true,
        nominal: { value, unit: "unitless", dimension: {} },
      },
      origin: "user",
      deletable: true,
      ...overrides,
    });
    const conicWithRho = (rho: number, constraint: Record<string, unknown>): unknown => {
      const definition = conicDefinition(rho) as { constraints: unknown[] };
      definition.constraints = [constraint];
      return definition;
    };

    const parsed = unwrap(parseSketchDefinitionV2(conicWithRho(0.3, rhoDimension(0.3))));
    expect(parsed.constraints).toHaveLength(1);
    expect(parsed.constraints[0]?.dimension?.subfamily).toBe("conicRho");
    expect(parsed.constraints[0]?.dimension?.nominal).toEqual({
      value: 0.3,
      unit: "unitless",
      dimension: {},
    });
    const reopened = unwrap(
      parseSketchDefinitionV2(JSON.parse(JSON.stringify(parsed)) as unknown),
    );
    expect(sketchContentDigest(reopened)).toBe(sketchContentDigest(parsed));
  });

  it("rejects invalid conicRho targets, ranges, units, tolerance and duplicates", () => {
    const rhoConstraintId = cid("e1") as SketchConstraintId;
    const secondConstraintId = cid("e2") as SketchConstraintId;
    const rhoDimension = (
      value: unknown,
      options: { readonly bindingEntityId?: string; readonly tolerance?: unknown } = {},
    ): Record<string, unknown> => ({
      id: rhoConstraintId,
      kind: "dimension",
      bindings: [
        { ref: { kind: "entity", entityId: options.bindingEntityId ?? conicEntityId }, role: "rho" },
      ],
      dimension: {
        subfamily: "conicRho",
        driving: true,
        nominal: { value, unit: "unitless", dimension: {} },
        ...(options.tolerance === undefined ? {} : { tolerance: options.tolerance }),
      },
      origin: "user",
      deletable: true,
    });
    const conicWithConstraints = (
      rho: number,
      constraints: readonly Record<string, unknown>[],
    ): unknown => {
      const definition = conicDefinition(rho) as { constraints: unknown[] };
      definition.constraints = [...constraints];
      return definition;
    };

    // Nominal must equal the persisted conic rho (one scalar, not two facts).
    expect(
      failureCodes(parseSketchDefinitionV2(conicWithConstraints(0.5, [rhoDimension(0.3)]))),
    ).toContain("sketch/invalid-dimension");
    // 0 and 1 are outside the strict rho range.
    for (const bad of [0, 1, 2.9, Number.NaN]) {
      expect(
        failureCodes(parseSketchDefinitionV2(conicWithConstraints(0.5, [rhoDimension(bad)]))),
        `rho=${String(bad)}`,
      ).toContain("sketch/invalid-dimension");
    }
    // Length quantities are not ratios.
    const lengthNominal = {
      subfamily: "conicRho",
      driving: true,
      nominal: { value: 0.5, unit: "mm", dimension: { length: 1 } },
    };
    const lengthConstraint = {
      id: rhoConstraintId,
      kind: "dimension",
      bindings: [{ ref: { kind: "entity", entityId: conicEntityId }, role: "rho" }],
      dimension: lengthNominal,
      origin: "user",
      deletable: true,
    };
    expect(
      failureCodes(parseSketchDefinitionV2(conicWithConstraints(0.5, [lengthConstraint]))),
    ).toContain("sketch/invalid-dimension");
    // Vertex bindings are not entity bindings.
    const vertexBinding = {
      ...rhoDimension(0.5),
      bindings: [
        {
          ref: { kind: "vertex", entityId: conicEntityId, vertexId: conicStartVertexId, role: "start" },
          role: "rho",
        },
      ],
    };
    expect(
      failureCodes(parseSketchDefinitionV2(conicWithConstraints(0.5, [vertexBinding]))),
    ).toContain("sketch/invalid-dimension");
    // Tolerance is not applicable to a dimensionless ratio.
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          conicWithConstraints(0.5, [rhoDimension(0.5, { tolerance: { value: 1e-3, unit: "mm" } })]),
        ),
      ),
    ).toContain("sketch/tolerance-not-applicable");
    // A conic entity owns at most one rho dimension.
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          conicWithConstraints(0.5, [
            rhoDimension(0.5),
            { ...rhoDimension(0.5), id: secondConstraintId },
          ]),
        ),
      ),
    ).toContain("sketch/invalid-dimension");
    // A non-conic entity target is rejected in the design parser.
    const lineTarget = { ...rhoDimension(0.5, { bindingEntityId: entityId }) };
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          v2Definition({
            entities: [lineEntity],
            vertices: [v2Vertex(startVertexId, "start", 0), v2Vertex(endVertexId, "end", 10)],
            constraints: [lineTarget],
          }),
        ),
      ),
    ).toContain("sketch/invalid-dimension");
  });

  it("fails closed on conic entity-level constraints with a stable binding code", () => {
    const constraintId = cid("e3") as SketchConstraintId;
    const entityConstraint = (kind: string, bindings: readonly unknown[]): Record<string, unknown> => ({
      id: constraintId,
      kind,
      bindings,
      origin: "user",
      deletable: true,
    });
    const definitions = [
      // tangent conic + line (no exact/grounded entity mapping in this slice)
      entityConstraint("tangent", [
        { ref: { kind: "entity", entityId: conicEntityId }, role: "curve" },
        { ref: { kind: "entity", entityId }, role: "line" },
      ]),
      // whole-curve fix on the conic entity
      entityConstraint("fix", [
        { ref: { kind: "entity", entityId: conicEntityId }, role: "curve" },
      ]),
      // vertex+entity coincident still carries an unsupported conic entity ref
      entityConstraint("coincident", [
        {
          ref: { kind: "vertex", entityId: conicEntityId, vertexId: conicStartVertexId, role: "start" },
          role: "point",
        },
        { ref: { kind: "entity", entityId: conicEntityId }, role: "curve" },
      ]),
    ];
    for (const constraint of definitions) {
      const definition = conicDefinition() as { constraints: unknown[] };
      definition.constraints = [constraint];
      const result = parseSketchDefinitionV2(definition);
      expect(result.ok).toBe(false);
      if (result.ok) continue;
      expect(result.diagnostics.map((entry) => entry.code)).toContain("sketch/unsupported-binding");
      expect(
        result.diagnostics.some(
          (entry) =>
            entry.details?.reason === "conicEntityConstraintUnsupported"
            || entry.details?.reason === "normalTargetKindsUnsupported",
        ),
      ).toBe(true);
    }
    // The rho dimension remains the only allowed conic entity binding.
    const rhoAllowed = conicDefinition(0.5) as { constraints: unknown[] };
    rhoAllowed.constraints = [{
      id: constraintId,
      kind: "dimension",
      bindings: [{ ref: { kind: "entity", entityId: conicEntityId }, role: "rho" }],
      dimension: {
        subfamily: "conicRho",
        driving: true,
        nominal: { value: 0.5, unit: "unitless", dimension: {} },
      },
      origin: "user",
      deletable: true,
    }];
    expect(parseSketchDefinitionV2(rhoAllowed).ok).toBe(true);
  });

  it("enforces the SK-K10 normal target policy in v2 design params", () => {
    const splineEntityId = cid("d1") as SketchEntityId;
    const normalConstraintId = cid("d2") as SketchConstraintId;
    const fitSplineEntity = {
      id: splineEntityId,
      kind: "fitSpline",
      class: "normal",
      origin: "user",
      vertexIds: [],
      geometry: {
        kind: "fitSpline",
        points: [
          { x: 10, y: 0 },
          { x: 15, y: 5 },
          { x: 20, y: 0 },
        ],
        closed: false,
      },
    };
    const normal = (first: string, second: string): Record<string, unknown> => ({
      id: normalConstraintId,
      kind: "normal",
      origin: "user",
      bindings: [
        { ref: { kind: "entity", entityId: first }, role: "target" },
        { ref: { kind: "entity", entityId: second }, role: "target" },
      ],
    });

    for (const bindings of [
      normal(entityId, splineEntityId),
      normal(splineEntityId, entityId),
    ]) {
      expect(
        unwrap(
          parseSketchDefinitionV2(
            v2Definition({ entities: [lineEntity, fitSplineEntity], constraints: [bindings] }),
          ),
        ).constraints,
      ).toHaveLength(1);
    }

    expect(
      failureCodes(
        parseSketchDefinitionV2(
          v2Definition({ constraints: [normal(entityId, entityId)] }),
        ),
      ),
    ).toContain("sketch/unsupported-binding");

    expect(
      failureCodes(
        parseSketchDefinitionV2(
          v2Definition({
            entities: [lineEntity, fitSplineEntity],
            constraints: [{ ...normal(entityId, splineEntityId), continuity: "G1" }],
          }),
        ),
      ),
    ).toContain("sketch/continuity-kind-mismatch");
  });
});

// ---------------------------------------------------------------------------
// Shared vertex identity (D-2026-12-08-04 amendment to ADR-MAP-05/15/21)
// ---------------------------------------------------------------------------

const sharedSketchId = cid("a0") as SketchId;
const sharedLineIds = {
  l1: cid("a1") as SketchEntityId,
  l2: cid("a2") as SketchEntityId,
  l3: cid("a3") as SketchEntityId,
  l4: cid("a4") as SketchEntityId,
} as const;
const sharedConstraintId = cid("a5") as SketchConstraintId;
const sharedCornerIds = {
  a: cid("b1") as SketchVertexId,
  b: cid("b2") as SketchVertexId,
  c: cid("b3") as SketchVertexId,
  d: cid("b4") as SketchVertexId,
} as const;

type MutableRecord = Record<string, unknown>;

interface MutableEntityRecord extends MutableRecord {
  vertexIds: string[];
}

interface MutableVertexRecord extends MutableRecord {
  sharedOwners: unknown[];
}

interface MutableSharedRectangle {
  entities: MutableEntityRecord[];
  vertices: MutableVertexRecord[];
  constraints: MutableRecord[];
}

function sharedCorner(
  id: SketchVertexId,
  ownerEntityId: SketchEntityId,
  role: "start" | "end",
  sharedEntityId: SketchEntityId,
  sharedRole: "start" | "end",
  x: number,
  y: number,
): MutableRecord {
  return {
    id,
    ownerEntityId,
    role,
    sharedOwners: [{ entityId: sharedEntityId, role: sharedRole }],
    nominal: { x, y },
    nominalSource: "user",
  };
}

function sharedLine(
  id: SketchEntityId,
  lineStartVertexId: SketchVertexId,
  lineEndVertexId: SketchVertexId,
  start: { readonly x: number; readonly y: number },
  end: { readonly x: number; readonly y: number },
): MutableRecord {
  return {
    id,
    kind: "line",
    class: "normal",
    origin: "user",
    vertexIds: [lineStartVertexId, lineEndVertexId],
    geometry: { kind: "line", start, end },
  };
}

/**
 * Four line entities forming a 10x10 rectangle. Each corner is one vertex
 * co-owned by the two adjacent lines; closure is by persistent vertex identity,
 * never by coincident coordinates.
 */
function sharedRectangleDefinition(): unknown {
  return {
    sketchId: sharedSketchId,
    paramsVersion: 2,
    plane: { ref: v2PlaneRef(), resolvedFrame: planeFrame },
    unitSystem: { length: "mm", angle: "rad" },
    entities: [
      sharedLine(sharedLineIds.l1, sharedCornerIds.a, sharedCornerIds.b, { x: 0, y: 0 }, { x: 10, y: 0 }),
      sharedLine(sharedLineIds.l2, sharedCornerIds.b, sharedCornerIds.c, { x: 10, y: 0 }, { x: 10, y: 10 }),
      sharedLine(sharedLineIds.l3, sharedCornerIds.c, sharedCornerIds.d, { x: 10, y: 10 }, { x: 0, y: 10 }),
      sharedLine(sharedLineIds.l4, sharedCornerIds.d, sharedCornerIds.a, { x: 0, y: 10 }, { x: 0, y: 0 }),
    ],
    vertices: [
      sharedCorner(sharedCornerIds.a, sharedLineIds.l1, "start", sharedLineIds.l4, "end", 0, 0),
      sharedCorner(sharedCornerIds.b, sharedLineIds.l1, "end", sharedLineIds.l2, "start", 10, 0),
      sharedCorner(sharedCornerIds.c, sharedLineIds.l2, "end", sharedLineIds.l3, "start", 10, 10),
      sharedCorner(sharedCornerIds.d, sharedLineIds.l3, "end", sharedLineIds.l4, "start", 0, 10),
    ],
    constraints: [],
    externalRefs: [],
    origin: { featureInstanceId },
  };
}

function mutableSharedRectangle(): MutableSharedRectangle {
  return JSON.parse(JSON.stringify(sharedRectangleDefinition())) as MutableSharedRectangle;
}

describe("shared vertex identity (D-2026-12-08-04)", () => {
  it("parses a four-line rectangle whose corners are each owned by two entities", () => {
    const parsed = unwrap(parseSketchDefinitionV2(sharedRectangleDefinition()));
    expect(parsed.sketchId).toBe(sharedSketchId);
    expect(parsed.entities).toHaveLength(4);
    expect(parsed.vertices).toHaveLength(4);

    const cornerB = parsed.vertices.find((vertex) => vertex.id === sharedCornerIds.b);
    expect(cornerB).toBeDefined();
    if (cornerB === undefined) return;
    expect(sketchVertexOwnerEntityIds(cornerB)).toEqual([
      sharedLineIds.l1,
      sharedLineIds.l2,
    ]);
    expect(sketchVertexOwnsEntity(cornerB, sharedLineIds.l1)).toBe(true);
    expect(sketchVertexOwnsEntity(cornerB, sharedLineIds.l2)).toBe(true);
    expect(sketchVertexOwnsEntity(cornerB, sharedLineIds.l3)).toBe(false);
    expect(sketchVertexRoleForEntity(cornerB, sharedLineIds.l1)).toBe("end");
    expect(sketchVertexRoleForEntity(cornerB, sharedLineIds.l2)).toBe("start");
    expect(sketchVertexRoleForEntity(cornerB, sharedLineIds.l3)).toBeUndefined();

    // Canonical round-trip: cold-open preserves the shared identity and roles.
    const cold = JSON.parse(sketchCanonicalJson(parsed)) as unknown;
    const reopened = unwrap(parseSketchDefinitionV2(cold));
    expect(sketchContentDigest(reopened)).toBe(sketchContentDigest(parsed));
    expect(reopened.vertices.map((vertex) => vertex.id)).toEqual(
      parsed.vertices.map((vertex) => vertex.id),
    );
  });

  it("parses an arc loop whose endpoints are shared between two arc entities", () => {
    const upperArcId = cid("c1") as SketchEntityId;
    const lowerArcId = cid("c2") as SketchEntityId;
    const rightVertexId = cid("d1") as SketchVertexId;
    const leftVertexId = cid("d2") as SketchVertexId;
    const arcDefinition = {
      sketchId: sharedSketchId,
      paramsVersion: 2,
      plane: { ref: v2PlaneRef(), resolvedFrame: planeFrame },
      unitSystem: { length: "mm", angle: "rad" },
      entities: [
        {
          id: upperArcId,
          kind: "arc",
          class: "normal",
          origin: "user",
          vertexIds: [rightVertexId, leftVertexId],
          geometry: {
            kind: "arc",
            center: { x: 5, y: 0 },
            radius: 5,
            startAngle: 0,
            endAngle: Math.PI,
          },
        },
        {
          id: lowerArcId,
          kind: "arc",
          class: "normal",
          origin: "user",
          vertexIds: [leftVertexId, rightVertexId],
          geometry: {
            kind: "arc",
            center: { x: 5, y: 0 },
            radius: 5,
            startAngle: Math.PI,
            endAngle: 2 * Math.PI,
          },
        },
      ],
      vertices: [
        {
          id: rightVertexId,
          ownerEntityId: upperArcId,
          role: "start",
          sharedOwners: [{ entityId: lowerArcId, role: "end" }],
          nominal: { x: 10, y: 0 },
          nominalSource: "user",
        },
        {
          id: leftVertexId,
          ownerEntityId: upperArcId,
          role: "end",
          sharedOwners: [{ entityId: lowerArcId, role: "start" }],
          nominal: { x: 0, y: 0 },
          nominalSource: "user",
        },
      ],
      constraints: [],
      externalRefs: [],
      origin: { featureInstanceId },
    };
    const parsed = unwrap(parseSketchDefinitionV2(arcDefinition));
    expect(parsed.entities.map((entity) => entity.kind)).toEqual(["arc", "arc"]);
    const right = parsed.vertices.find((vertex) => vertex.id === rightVertexId);
    expect(right).toBeDefined();
    if (right === undefined) return;
    expect(sketchVertexOwnerEntityIds(right)).toEqual([upperArcId, lowerArcId]);
    expect(sketchVertexRoleForEntity(right, upperArcId)).toBe("start");
    expect(sketchVertexRoleForEntity(right, lowerArcId)).toBe("end");
    expect(sketchContentDigest(unwrap(parseSketchDefinitionV2(JSON.parse(sketchCanonicalJson(parsed)))))).toBe(
      sketchContentDigest(parsed),
    );
  });

  it("keeps legacy single-owner vertex rows byte-identical and design-content-stable", () => {
    const parsed = unwrap(parseSketchDefinitionV2(v2Definition()));
    // Golden digest captured before the shared-vertex amendment; old rows must
    // not grow new fields or change canonical key/value content.
    expect(sketchContentDigest(parsed)).toBe("dbacfb9ae2a79e0d");
    for (const vertex of parsed.vertices) {
      expect(Object.prototype.hasOwnProperty.call(vertex, "sharedOwners")).toBe(false);
      expect(Object.keys(vertex)).toEqual([
        "id",
        "ownerEntityId",
        "role",
        "nominal",
        "nominalSource",
      ]);
    }
  });

  it("resolves bindings from every owner using the owner-specific role", () => {
    const good = sharedRectangleDefinition() as MutableRecord;
    good.constraints = [
      {
        id: sharedConstraintId,
        kind: "fix",
        bindings: [
          {
            ref: {
              kind: "vertex",
              entityId: sharedLineIds.l2,
              vertexId: sharedCornerIds.b,
              role: "start",
            },
            role: "point",
          },
        ],
        origin: "user",
        deletable: true,
      },
    ];
    expect(unwrap(parseSketchDefinitionV2(good)).constraints).toHaveLength(1);

    const wrongRole = sharedRectangleDefinition() as MutableRecord;
    wrongRole.constraints = [
      {
        id: sharedConstraintId,
        kind: "fix",
        bindings: [
          {
            ref: {
              kind: "vertex",
              entityId: sharedLineIds.l2,
              vertexId: sharedCornerIds.b,
              role: "end",
            },
            role: "point",
          },
        ],
        origin: "user",
        deletable: true,
      },
    ];
    expect(failureCodes(parseSketchDefinitionV2(wrongRole))).toContain(
      "sketch/stale-binding",
    );

    const notAnOwner = sharedRectangleDefinition() as MutableRecord;
    notAnOwner.constraints = [
      {
        id: sharedConstraintId,
        kind: "fix",
        bindings: [
          {
            ref: {
              kind: "vertex",
              entityId: sharedLineIds.l3,
              vertexId: sharedCornerIds.b,
              role: "start",
            },
            role: "point",
          },
        ],
        origin: "user",
        deletable: true,
      },
    ];
    expect(failureCodes(parseSketchDefinitionV2(notAnOwner))).toContain(
      "sketch/stale-binding",
    );
  });

  it("rejects duplicate, non-canonical and ambiguous shared ownership", () => {
    const emptyOwners = mutableSharedRectangle();
    emptyOwners.vertices[0].sharedOwners = [];
    expect(failureCodes(parseSketchDefinitionV2(emptyOwners))).toContain(
      "sketch/invalid-value",
    );

    const unsortedOwners = mutableSharedRectangle();
    unsortedOwners.vertices[0].sharedOwners = [
      { entityId: sharedLineIds.l4, role: "end" },
      { entityId: sharedLineIds.l2, role: "start" },
    ];
    unsortedOwners.entities[1].vertexIds.push(sharedCornerIds.a);
    expect(failureCodes(parseSketchDefinitionV2(unsortedOwners))).toContain(
      "sketch/invalid-value",
    );

    const duplicateOwner = mutableSharedRectangle();
    duplicateOwner.vertices[0].sharedOwners = [
      { entityId: sharedLineIds.l4, role: "end" },
      { entityId: sharedLineIds.l4, role: "start" },
    ];
    expect(failureCodes(parseSketchDefinitionV2(duplicateOwner))).toContain(
      "sketch/invalid-value",
    );

    const repeatsLineageOwner = mutableSharedRectangle();
    repeatsLineageOwner.vertices[0].sharedOwners = [
      { entityId: sharedLineIds.l1, role: "start" },
    ];
    expect(failureCodes(parseSketchDefinitionV2(repeatsLineageOwner))).toContain(
      "sketch/invalid-value",
    );

    const duplicateEntityRole = mutableSharedRectangle();
    duplicateEntityRole.vertices[2].sharedOwners = [
      { entityId: sharedLineIds.l1, role: "start" },
      { entityId: sharedLineIds.l3, role: "start" },
    ];
    duplicateEntityRole.entities[0].vertexIds.push(sharedCornerIds.c);
    expect(failureCodes(parseSketchDefinitionV2(duplicateEntityRole))).toContain(
      "sketch/duplicate-id",
    );

    const foreignReference = mutableSharedRectangle();
    foreignReference.entities[1].vertexIds.push(sharedCornerIds.a);
    expect(failureCodes(parseSketchDefinitionV2(foreignReference))).toContain(
      "sketch/stale-binding",
    );

    const missingOwnerList = mutableSharedRectangle();
    missingOwnerList.entities[3].vertexIds = [sharedCornerIds.d];
    expect(failureCodes(parseSketchDefinitionV2(missingOwnerList))).toContain(
      "sketch/missing-binding",
    );

    const unknownOwner = mutableSharedRectangle();
    unknownOwner.vertices[0].sharedOwners = [
      { entityId: cid("c9"), role: "end" },
    ];
    expect(failureCodes(parseSketchDefinitionV2(unknownOwner))).toContain(
      "sketch/missing-binding",
    );

    const unknownKey = mutableSharedRectangle();
    unknownKey.vertices[0].sharedOwners = [
      { entityId: sharedLineIds.l4, role: "end", side: "start" },
    ];
    expect(failureCodes(parseSketchDefinitionV2(unknownKey))).toContain(
      "sketch/invalid-envelope",
    );

    const badRole = mutableSharedRectangle();
    badRole.vertices[0].sharedOwners = [
      { entityId: sharedLineIds.l4, role: "corner" },
    ];
    expect(failureCodes(parseSketchDefinitionV2(badRole))).toContain(
      "sketch/invalid-value",
    );

    const duplicateListEntry = mutableSharedRectangle();
    duplicateListEntry.entities[0].vertexIds = [
      sharedCornerIds.a,
      sharedCornerIds.b,
      sharedCornerIds.a,
    ];
    expect(failureCodes(parseSketchDefinitionV2(duplicateListEntry))).toContain(
      "sketch/duplicate-id",
    );
  });
});

// ---------------------------------------------------------------------------
// Constraint/dimension references: v2 PersistentRefV2 / QuerySpecV2 only
// ---------------------------------------------------------------------------

function externalPlaneRef(): PersistentRefV2Fixture {
  return {
    refVersion: 2,
    kind: "plane",
    scope: {
      documentRef: { documentToken: "doc-token-1" },
      workspaceRef: { workspaceId: "workspace-1", kind: "partStudio" },
      versionRef: { kind: "pinned", changesetId: "changeset-1" },
      configContext: defaultConfig,
    },
    planeId: cid("a"),
  };
}

interface PersistentRefV2Fixture {
  readonly refVersion: 2;
  readonly kind: "plane";
  readonly scope: Record<string, unknown>;
  readonly planeId: string;
}

function variableQuery(): QuerySpecV2 {
  return {
    queryVersion: 2,
    query: {
      kind: "variable",
      version: 1,
      nodeId: "qnd_0123456789abcdef0123456789abcdef",
      name: "thickness",
    },
  } as unknown as QuerySpecV2;
}

describe("external references and bindings", () => {
  it("accepts v2 PersistentRefV2 and QuerySpecV2 sources", () => {
    const persistent = unwrap(
      parseSketchDefinitionV2(
        v2Definition({
          externalRefs: [
            {
              id: cid("b"),
              derivation: "project",
              source: externalPlaneRef(),
              sourceRevision: 3,
              sourceConfig: defaultConfig,
              resolutionState: "resolved",
              entityToSource: [],
            },
          ],
        }),
      ),
    );
    expect(persistent.externalRefs).toHaveLength(1);

    const queried = unwrap(
      parseSketchDefinitionV2(
        v2Definition({
          externalRefs: [
            {
              id: cid("c"),
              derivation: "use",
              source: variableQuery(),
              sourceRevision: { kind: "pinned", changesetId: "changeset-2" },
              sourceConfig: defaultConfig,
              resolutionState: "resolved",
              entityToSource: [{ entityId, sourceRef: externalPlaneRef() }],
            },
          ],
        }),
      ),
    );
    expect(queried.externalRefs[0].source).toMatchObject({ queryVersion: 2 });
  });

  it("rejects legacy v1 refs, missing scopes and unversioned queries", () => {
    const legacyRef = {
      kind: "plane",
      scope: { documentRef: { documentToken: "doc-token-1" } },
      planeId: "3",
    };
    const unscopedRef = { ...externalPlaneRef(), scope: undefined };
    const legacyQuery = { queryVersion: 1, query: { kind: "variable", name: "x" } };
    for (const source of [legacyRef, unscopedRef, legacyQuery]) {
      expect(
        failureCodes(
          parseSketchDefinitionV2(
            v2Definition({
              externalRefs: [
                {
                  id: cid("d"),
                  derivation: "project",
                  source,
                  sourceRevision: 1,
                  sourceConfig: defaultConfig,
                  resolutionState: "resolved",
                  entityToSource: [],
                },
              ],
            }),
          ),
        ),
      ).toContain("sketch/invalid-envelope");
    }
  });

  it("requires external constraint bindings to carry PersistentRefV2, not externalRefId", () => {
    const externalBinding = {
      id: cid("e"),
      kind: "tangent",
      bindings: [
        { ref: { kind: "entity", entityId }, role: "curve" },
        { ref: { kind: "external", externalRefId: cid("f") }, role: "plane" },
      ],
      origin: "user",
    };
    expect(
      failureCodes(parseSketchDefinitionV2(v2Definition({ constraints: [externalBinding] }))),
    ).toContain("sketch/invalid-envelope");

    const v2Binding = {
      ...externalBinding,
      bindings: [
        { ref: { kind: "entity", entityId }, role: "curve" },
        { ref: { kind: "external", ref: externalPlaneRef() }, role: "plane" },
      ],
    };
    expect(unwrap(parseSketchDefinitionV2(v2Definition({ constraints: [v2Binding] })))).toBeTruthy();
  });
});

// ---------------------------------------------------------------------------
// Legacy params = read-only legacySolvedSnapshot; unknown high version zero-write
// ---------------------------------------------------------------------------

describe("legacySolvedSnapshot", () => {
  it("wraps v1 params as an immutable snapshot without interpreting design/solved values", () => {
    const raw = {
      entities: [
        { id: 0, kind: "line", x1: 0, y1: 0, x2: 10, y2: 0, solved: { x2: 10 } },
      ],
      constraints: [{ kind: "length", value: 10 }],
      regions: [0, 2],
    };
    const snapshot = unwrap(createLegacySolvedSnapshot(raw));
    expect(snapshot.kind).toBe("legacySolvedSnapshot");
    expect(snapshot.paramsVersion).toBe(1);
    expect(snapshot.sourceParamsHash).toBe(`legacy-params-v1:${sketchContentDigest(raw)}`);
    expect(Object.isFrozen(snapshot)).toBe(true);
    expect(Object.isFrozen(snapshot.snapshot)).toBe(true);
    const frozenEntities = (snapshot.snapshot as { entities: unknown[] }).entities;
    expect(Object.isFrozen(frozenEntities)).toBe(true);
    expect(Object.isFrozen(frozenEntities[0])).toBe(true);

    expect(() => {
      (snapshot.snapshot as { entities: Array<Record<string, unknown>> }).entities[0].x2 = 99;
    }).toThrow();
    // The input is never mutated or upgraded.
    expect(raw.entities[0].x2).toBe(10);

    expect(classifySketchParamsVersion(raw)).toEqual(
      expect.objectContaining({ ok: true, value: 1 }),
    );
  });

  it("does not treat v2 design params as legacy and fails closed on unknown high versions", () => {
    expect(failureCodes(createLegacySolvedSnapshot(v2Definition()))).toContain(
      "sketch/invalid-envelope",
    );
    expect(failureCodes(classifySketchParamsVersion({ paramsVersion: 3 }))).toContain(
      "PARAMS_VERSION_UNSUPPORTED",
    );
    expect(failureCodes(classifySketchParamsVersion({ paramsVersion: "2" }))).toContain(
      "sketch/invalid-envelope",
    );
  });

  it("dual-reads v1 as a snapshot and v2 as strict design without migration", () => {
    const legacy = unwrap(readSketchParams({ entities: [], constraints: [] }));
    expect(legacy.kind).toBe("legacySolvedSnapshot");
    if (legacy.kind === "legacySolvedSnapshot") {
      expect(legacy.snapshot.paramsVersion).toBe(1);
    }

    const v2 = unwrap(readSketchParams(v2Definition()));
    expect(v2.kind).toBe("v2");
    if (v2.kind === "v2") expect(v2.definition.paramsVersion).toBe(2);

    expect(failureCodes(readSketchParams({ paramsVersion: 9 }))).toContain(
      "PARAMS_VERSION_UNSUPPORTED",
    );
  });
});

// ---------------------------------------------------------------------------
// B1-SKETCH-FIX4: legacy snapshot own-data/null-prototype hardening
// ---------------------------------------------------------------------------

describe("B1-SKETCH-FIX4 legacySolvedSnapshot own-data hardening", () => {
  it("keeps own __proto__ keys at every level as own data with null prototypes", () => {
    const raw = JSON.parse(
      '{"paramsVersion":1,"__proto__":{"polluted":true},"nested":{"__proto__":{"polluted":true},"value":1}}',
    ) as Record<string, unknown>;
    const snapshot = unwrap(createLegacySolvedSnapshot(raw));
    expect(snapshot.sourceParamsHash).toBe(`legacy-params-v1:${sketchContentDigest(raw)}`);
    expect(snapshot.sourceParamsHash).toBe(
      `legacy-params-v1:${sketchContentDigest(snapshot.snapshot)}`,
    );

    const top = snapshot.snapshot as Record<string, unknown>;
    expect(Object.getPrototypeOf(top)).toBeNull();
    expect(Object.prototype.hasOwnProperty.call(top, "__proto__")).toBe(true);
    const topProto = Object.getOwnPropertyDescriptor(top, "__proto__")?.value as Record<
      string,
      unknown
    >;
    expect(topProto).toEqual({ polluted: true });
    expect(top.polluted).toBeUndefined();
    expect(Object.isFrozen(top)).toBe(true);
    expect(Object.isFrozen(topProto)).toBe(true);

    const nested = top.nested as Record<string, unknown>;
    expect(Object.getPrototypeOf(nested)).toBeNull();
    expect(Object.prototype.hasOwnProperty.call(nested, "__proto__")).toBe(true);
    expect(nested.polluted).toBeUndefined();
    expect(Object.isFrozen(nested)).toBe(true);
    expect(Object.isFrozen(nested.__proto__)).toBe(true);

    expect(sketchCanonicalJson(top)).toContain('"__proto__"');
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(Object.prototype, "polluted")).toBe(false);
  });

  it("keeps constructor/prototype keys as frozen own data without global pollution", () => {
    const raw = JSON.parse(
      '{"paramsVersion":1,"constructor":{"prototype":{"polluted":true}},"prototype":{"polluted":true}}',
    ) as Record<string, unknown>;
    const snapshot = unwrap(createLegacySolvedSnapshot(raw));
    const top = snapshot.snapshot as Record<string, unknown>;
    expect(Object.getPrototypeOf(top)).toBeNull();
    expect(Object.keys(top).sort()).toEqual(["constructor", "paramsVersion", "prototype"]);

    const constructorValue = top.constructor as unknown as Record<string, unknown>;
    expect(constructorValue.prototype).toEqual({ polluted: true });
    expect(top.prototype).toEqual({ polluted: true });
    expect(Object.isFrozen(constructorValue)).toBe(true);
    expect(Object.isFrozen(constructorValue.prototype)).toBe(true);
    expect(Object.isFrozen(top.prototype)).toBe(true);

    expect(snapshot.sourceParamsHash).toBe(
      `legacy-params-v1:${sketchContentDigest(snapshot.snapshot)}`,
    );
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
    expect(Object.prototype.hasOwnProperty.call(Object.prototype, "polluted")).toBe(false);
  });

  it("rejects sparse arrays, holes and undefined values with stable diagnostics", () => {
    const sparse: unknown[] = [];
    sparse.length = 3;
    sparse[0] = 1;
    sparse[2] = 3;
    const sparseResult = createLegacySolvedSnapshot({ paramsVersion: 1, sparse });
    expect(failureCodes(sparseResult)).toContain("sketch/invalid-value");
    if (sparseResult.ok === false) {
      expect(sparseResult.diagnostics[0]?.details?.reason).toBe("nonOwnDataField");
      expect(sparseResult.diagnostics[0]?.path).toBe("params.sparse[1]");
    }

    const undefinedObject = createLegacySolvedSnapshot({
      paramsVersion: 1,
      nested: { missing: undefined },
    });
    expect(failureCodes(undefinedObject)).toContain("sketch/invalid-value");
    if (undefinedObject.ok === false) {
      expect(undefinedObject.diagnostics[0]?.details?.reason).toBe("undefinedValue");
    }

    const undefinedArray = createLegacySolvedSnapshot({ paramsVersion: 1, list: [1, undefined] });
    expect(failureCodes(undefinedArray)).toContain("sketch/invalid-value");
  });

  it("rejects cycles, accessors and non-plain objects without invoking getters", () => {
    const cyclic: Record<string, unknown> = { paramsVersion: 1 };
    cyclic.self = cyclic;
    const cyclicResult = createLegacySolvedSnapshot(cyclic);
    expect(failureCodes(cyclicResult)).toContain("sketch/invalid-value");
    if (cyclicResult.ok === false) {
      expect(cyclicResult.diagnostics[0]?.details?.reason).toBe("cycle");
    }

    let nestedCalls = 0;
    const nested: Record<string, unknown> = {};
    Object.defineProperty(nested, "secret", {
      enumerable: true,
      configurable: true,
      get() {
        nestedCalls += 1;
        throw new Error("legacy getter must not run");
      },
    });
    const accessorResult = createLegacySolvedSnapshot({ paramsVersion: 1, nested });
    expect(failureCodes(accessorResult)).toContain("sketch/invalid-value");
    if (accessorResult.ok === false) {
      expect(accessorResult.diagnostics[0]?.details?.reason).toBe("nonOwnDataField");
    }
    expect(nestedCalls).toBe(0);

    let topCalls = 0;
    const topAccessor: Record<string, unknown> = {};
    Object.defineProperty(topAccessor, "paramsVersion", {
      enumerable: true,
      configurable: true,
      get() {
        topCalls += 1;
        throw new Error("paramsVersion getter must not run");
      },
    });
    const topResult = createLegacySolvedSnapshot(topAccessor);
    expect(failureCodes(topResult)).toContain("sketch/invalid-value");
    expect(topCalls).toBe(0);

    const nonPlain = createLegacySolvedSnapshot({ paramsVersion: 1, when: new Date(0) });
    expect(failureCodes(nonPlain)).toContain("sketch/invalid-value");
    if (nonPlain.ok === false) {
      expect(nonPlain.diagnostics[0]?.details?.reason).toBe("nonOwnDataField");
    }
  });
});

// ---------------------------------------------------------------------------
// SketchSolveResult: ok only solved, separate tolerance fields, output gating
// ---------------------------------------------------------------------------

const solvedGeometry = {
  entities: [
    {
      entityId,
      kind: "line" as const,
      class: "normal" as const,
      geometry: (lineEntity as { geometry: { kind: "line"; start: { x: number; y: number }; end: { x: number; y: number } } }).geometry,
    },
  ],
  vertices: [
    { vertexId: startVertexId, entityId, role: "start" as const, position: { x: 0, y: 0 } },
    { vertexId: endVertexId, entityId, role: "end" as const, position: { x: 10, y: 0 } },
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
    modelingToleranceDigest: "modeling-tolerance-digest-1",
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

describe("SketchSolveResult v2 envelope", () => {
  it("uses solver-length/angle tolerance fields and keeps modelingToleranceDigest out of solvedHash", () => {
    const solved = makeSolvedResult();
    expect(solved.solverLengthTolerance).toBe(1e-7);
    expect(solved.solverAngleTolerance).toBe(1e-9);
    expect(solved.modelingToleranceDigest).toBe("modeling-tolerance-digest-1");
    expect(solved.ok).toBe(true);

    const otherDigest = makeSolvedResult({ modelingToleranceDigest: "modeling-tolerance-digest-2" });
    expect(otherDigest.solvedHash).toBe(solved.solvedHash);

    const legacyShape = {
      ...makeSolveInput(),
      lengthTolerance: 1e-7,
      angleTolerance: 1e-9,
    } as unknown as SketchSolveResultInput;
    expect(failureCodes(createSketchSolveResult(legacyShape))).toContain(
      "sketch/tolerance-semantics-mismatch",
    );
  });

  it("derives ok only for solved; under is not consumable; over/failed never yield output", () => {
    const under = makeSolvedResult({ status: "underConstrained", dof: 2 });
    expect(under.ok).toBe(false);
    expect(under.validity.valid).toBe(true);
    expect(under.validity.outputEligible).toBe(false);
    expect(
      unwrap(
        createSketchOutput(under, {
          curves: [],
          regions: [],
          wires: [],
        }, { scope: v2RegionRef().scope }),
      ).validity.outputEligible,
    ).toBe(false);

    const over = makeSolvedResult({
      status: "overConstrained",
      failedConstraintIds: [constraintId],
      conflictRank: [{ constraintId, rank: 1, reason: "conflicting" }],
    });
    expect(over.ok).toBe(false);
    expect(over.validity.valid).toBe(false);
    expect(createSketchOutput(over, { curves: [], regions: [], wires: [] }).ok).toBe(false);

    const failed = makeSolvedResult({
      status: "failed",
      diagnostics: [failureDiagnostic],
    });
    expect(failed.ok).toBe(false);
    expect(createSketchOutput(failed, { curves: [], regions: [], wires: [] }).ok).toBe(false);
  });

  it("rejects a conflict status and keeps the status set closed", () => {
    expect(
      failureCodes(createSketchSolveResult(makeSolveInput({ status: "conflict" as never }))),
    ).toContain("sketch/solve-envelope-invalid");
  });

  it("round-trips through JSON and validates solvedHash/validity", () => {
    const solved = makeSolvedResult();
    const reopened = unwrap(
      validateSketchSolveResult(JSON.parse(JSON.stringify(solved)) as unknown),
    );
    expect(reopened.solvedHash).toBe(solved.solvedHash);
    expect(reopened.modelingToleranceDigest).toBe(solved.modelingToleranceDigest);
  });
});

// ---------------------------------------------------------------------------
// RegionRefV2 matcher: ID-first, signature only, no area/index/nearest fallback
// ---------------------------------------------------------------------------

function outputRegionFixture(): {
  readonly output: ReturnType<typeof createSketchOutput> extends SketchContractResult<infer T> ? T : never;
  readonly signature: string;
} {
  const solved = makeSolvedResult();
  const loops = [
    {
      role: "outer" as const,
      direction: 1 as const,
      edgeTokens: [
        {
          edgeId: cid("10") as unknown as Parameters<
            typeof computeSketchRegionSignatureFromLoopRefs
          >[0][number]["edgeTokens"][number]["edgeId"],
          entityId,
          direction: 1 as const,
        },
      ],
      area: 100,
    },
  ];
  const signature = computeSketchRegionSignatureFromLoopRefs(loops);
  if (signature === undefined) throw new Error("fixture loop must produce a signature");
  const output = unwrap(
    createSketchOutput(solved, {
      curves: [
        {
          curveId: cid("10") as never,
          entityId,
          role: "curve",
          vertexIds: [startVertexId, endVertexId],
          closedSingle: false,
        },
      ],
      regions: [
        {
          regionId,
          signature,
          loops,
          area: 100,
        },
      ],
      wires: [],
    }, { scope: v2RegionRef().scope }),
  );
  return { output, signature };
}

describe("RegionRefV2 matcher", () => {
  it("matches by exact sketchId + regionId and verifies the signature", () => {
    const { output, signature } = outputRegionFixture();
    const region = unwrap(
      matchSketchOutputRegionRef(output, v2RegionRef(signature)),
    );
    expect(region.regionId).toBe(regionId);
    expect(region.area).toBe(100);
  });

  it("fails closed on missing ids, stale revisions and signature mismatch", () => {
    const { output, signature } = outputRegionFixture();
    expect(
      failureCodes(
        matchSketchOutputRegionRef(output, { ...v2RegionRef(signature), regionId: cid("11") }),
      ),
    ).toContain("sketch/region-missing");
    expect(
      failureCodes(matchSketchOutputRegionRef(output, v2RegionRef(signature, 2))),
    ).toContain("sketch/stale-revision");
    expect(
      failureCodes(matchSketchOutputRegionRef(output, v2RegionRef("region-signature-other"))),
    ).toContain("sketch/region-signature-mismatch");
  });

  it("rejects v1 refs and exposes no area/nearest/bbox fallback helper", () => {
    const { output } = outputRegionFixture();
    const v1Ref = {
      kind: "region",
      scope: { documentRef: { documentToken: "doc-token-1" } },
      sketchId,
      regionId,
    };
    expect(failureCodes(matchSketchOutputRegionRef(output, v1Ref))).toContain(
      "sketch/invalid-envelope",
    );
    expect(Object.keys(sketchModule).some((key) => /nearest|bbox|areaFallback/i.test(key))).toBe(
      false,
    );
  });

  it("validates output without accepting duplicate region ids", () => {
    const { output } = outputRegionFixture();
    const duplicate = {
      ...output,
      regions: [output.regions[0], output.regions[0]],
    };
    expect(failureCodes(validateSketchOutput(duplicate))).toContain("sketch/region-ambiguous");
  });
});

// ---------------------------------------------------------------------------
// Document/row writer gate: contract fields only; namingRecordSchemaVersion
// is not a sketch generation
// ---------------------------------------------------------------------------

const writerV1 = {
  interfaceVersion: "1.87.0",
  contractVersions: [1],
  paramsVersions: [1],
  definitionVersions: [1],
  unknownKeyPolicy: "reject" as const,
  namingV2: false,
};

const writerV2 = {
  interfaceVersion: "1.88.0",
  contractVersions: [1, 2],
  paramsVersions: [1, 2],
  definitionVersions: [1, 2],
  unknownKeyPolicy: "passthrough" as const,
  namingV2: true,
};

describe("sketch v2 writer gate", () => {
  it("requires a v2 passthrough writer and plans the same-transaction document upgrade", () => {
    const planned = unwrapPlan(
      planSketchV2Write({
        document: { contractVersion: 1, minWriterContractVersion: 1 },
        paramsVersion: 2,
        writer: writerV2,
      }),
    );
    expect(planned.writesV2).toBe(true);
    expect(planned.upgradeRequired).toBe(true);
    expect(planned.nextDocument.contractVersion).toBe(2);
    expect(planned.nextDocument.minWriterContractVersion).toBe(2);
  });

  it("rejects an old writer with CONTRACT_WRITER_TOO_OLD and no write plan", () => {
    const result = planSketchV2Write({
      document: { contractVersion: 1, minWriterContractVersion: 1 },
      paramsVersion: 2,
      writer: writerV1,
    });
    expect(result.ok).toBe(false);
    expect(planFailureCode(result)).toBe("CONTRACT_WRITER_TOO_OLD");
    const failureDiagnostics =
      (result as { readonly diagnostics?: readonly SketchDiagnostic[] }).diagnostics ?? [];
    expect(failureDiagnostics.map((entry) => entry.code)).toContain(
      "CONTRACT_WRITER_TOO_OLD",
    );
  });

  it("fails closed on unknown high row/document versions", () => {
    const highRow = planSketchV2Write({
      document: { contractVersion: 1, minWriterContractVersion: 1 },
      writer: writerV2,
      paramsVersion: 3,
    });
    expect(highRow.ok).toBe(false);
    expect(planFailureCode(highRow)).toBe("PARAMS_VERSION_UNSUPPORTED");

    const highDocument = planSketchV2Write({
      document: { contractVersion: 3, minWriterContractVersion: 3 },
      paramsVersion: 2,
      writer: writerV2,
    });
    expect(highDocument.ok).toBe(false);
    expect(planFailureCode(highDocument)).toBe("sketch/high-version");
  });

  it("does not use namingRecordSchemaVersion as the sketch/document generation", () => {
    const planned = unwrapPlan(
      planSketchV2Write({
        document: {
          contractVersion: 1,
          minWriterContractVersion: 1,
          // A future naming-record schema must not block or advance sketch v2.
          namingRecordSchemaVersion: 9,
        } as never,
        paramsVersion: 2,
        writer: writerV2,
      }),
    );
    expect(planned.requiredContractVersion).toBe(2);
    expect(planned.nextDocument.contractVersion).toBe(2);

    const v1WriterWithHighNaming = planSketchV2Write({
      document: {
        contractVersion: 1,
        minWriterContractVersion: 1,
        namingRecordSchemaVersion: 9,
      } as never,
      paramsVersion: 2,
      writer: writerV1,
    });
    expect(v1WriterWithNamingCode(v1WriterWithHighNaming)).toBe("CONTRACT_WRITER_TOO_OLD");
  });
});

function v1WriterWithNamingCode(
  result: ReturnType<typeof planSketchV2Write>,
): string | undefined {
  return planFailureCode(result);
}

// ---------------------------------------------------------------------------
// Solver-neutral IR: no modeling Tolerance / kernel handles; deterministic order
// ---------------------------------------------------------------------------

function solverNeutralIR(overrides: Record<string, unknown> = {}): unknown {
  return {
    irVersion: SOLVER_NEUTRAL_SKETCH_IR_VERSION,
    sketchRevision: 1,
    designHash: "design-hash-1",
    paramsVersion: 2,
    plane: planeFrame,
    unitSystem: { length: "mm", angle: "rad" },
    seed: 1729,
    tolerances: { solverLengthTolerance: 1e-7, solverAngleTolerance: 1e-9 },
    iterationBudget: 100,
    entities: [
      {
        id: entityId,
        kind: "line",
        params: { kind: "line", start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
        vertices: [
          { id: startVertexId, role: "start" },
          { id: endVertexId, role: "end" },
        ],
        construction: false,
      },
    ],
    constraints: [
      {
        id: constraintId,
        kind: "horizontal",
        bindings: [{ ref: { kind: "entity", entityId }, role: "line" }],
        origin: "user",
      },
    ],
    draggedSet: [],
    modelingToleranceDigest: "modeling-tolerance-digest-1",
    ...overrides,
  };
}

describe("SolverNeutralSketchIR", () => {
  it("round-trips a strict IR without modeling Tolerance or kernel handles", () => {
    const ir = unwrap(parseSolverNeutralSketchIR(solverNeutralIR()));
    expect(ir.irVersion).toBe(SOLVER_NEUTRAL_SKETCH_IR_VERSION);
    expect(ir.tolerances.solverLengthTolerance).toBe(1e-7);
    expect(ir.modelingToleranceDigest).toBe("modeling-tolerance-digest-1");
    expect(unwrap(parseSolverNeutralSketchIR(JSON.parse(JSON.stringify(ir))))).toEqual(ir);
  });

  it("accepts a conic entity with start/end/controlPoint vertices", () => {
    const parsed = unwrap(
      parseSolverNeutralSketchIR(
        solverNeutralIR({
          entities: [
            {
              id: conicEntityId,
              kind: "conic",
              params: {
                kind: "conic",
                start: { x: 0, y: 0 },
                end: { x: 10, y: 0 },
                control: { x: 5, y: 5 },
                rho: 0.5,
              },
              vertices: [
                { id: conicStartVertexId, role: "start" },
                { id: conicEndVertexId, role: "end" },
                { id: conicControlVertexId, role: { controlPoint: 0 } },
              ],
              construction: false,
            },
          ],
          constraints: [],
        }),
      ),
    );
    expect(parsed.entities).toHaveLength(1);
    expect(parsed.entities[0].kind).toBe("conic");
    expect(parsed.entities[0].vertices.map((vertex) => vertex.role)).toEqual([
      "start",
      "end",
      { controlPoint: 0 },
    ]);

    expect(
      failureCodes(
        parseSolverNeutralSketchIR(
          solverNeutralIR({
            entities: [
              {
                id: conicEntityId,
                kind: "conic",
                params: {
                  kind: "conic",
                  start: { x: 0, y: 0 },
                  end: { x: 10, y: 0 },
                  control: { x: 5, y: 5 },
                  rho: 1,
                },
                vertices: [
                  { id: conicStartVertexId, role: "start" },
                  { id: conicEndVertexId, role: "end" },
                  { id: conicControlVertexId, role: { controlPoint: 0 } },
                ],
                construction: false,
              },
            ],
            constraints: [],
          }),
        ),
      ),
    ).toContain("sketch/invalid-value");
  });

  it("accepts a conicRho dimension in the solver-neutral IR and rejects non-ratio/range values", () => {
    const conicEntity = {
      id: conicEntityId,
      kind: "conic",
      params: {
        kind: "conic",
        start: { x: 0, y: 0 },
        end: { x: 10, y: 0 },
        control: { x: 5, y: 5 },
        rho: 0.5,
      },
      vertices: [
        { id: conicStartVertexId, role: "start" },
        { id: conicEndVertexId, role: "end" },
        { id: conicControlVertexId, role: { controlPoint: 0 } },
      ],
      construction: false,
    };
    const rhoConstraint = (nominal: unknown): Record<string, unknown> => ({
      id: constraintId,
      kind: "dimension",
      bindings: [{ ref: { kind: "entity", entityId: conicEntityId }, role: "rho" }],
      dimension: { subfamily: "conicRho", driving: true, nominal },
      origin: "user",
    });
    const ir = unwrap(
      parseSolverNeutralSketchIR(
        solverNeutralIR({
          entities: [conicEntity],
          constraints: [
            rhoConstraint({ value: 0.5, unit: "unitless", dimension: {} }),
          ],
        }),
      ),
    );
    expect(ir.constraints[0]?.dimension?.subfamily).toBe("conicRho");
    expect(
      failureCodes(
        parseSolverNeutralSketchIR(
          solverNeutralIR({
            entities: [conicEntity],
            constraints: [
              rhoConstraint({ value: 0.5, unit: "mm", dimension: { length: 1 } }),
            ],
          }),
        ),
      ),
    ).toContain("sketch/invalid-dimension");
    expect(
      failureCodes(
        parseSolverNeutralSketchIR(
          solverNeutralIR({
            entities: [conicEntity],
            constraints: [
              rhoConstraint({ value: 1.5, unit: "unitless", dimension: {} }),
            ],
          }),
        ),
      ),
    ).toContain("sketch/invalid-dimension");
  });

  it("resolves a shared vertex per owning entity and role", () => {
    const secondEntityId = cid("a8") as SketchEntityId;
    const secondEndVertexId = cid("b8") as SketchVertexId;
    const sharedVertexId = endVertexId;
    const entities = [
      {
        id: entityId,
        kind: "line",
        params: { kind: "line", start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
        vertices: [
          { id: startVertexId, role: "start" },
          { id: sharedVertexId, role: "end" },
        ],
        construction: false,
      },
      {
        id: secondEntityId,
        kind: "line",
        params: { kind: "line", start: { x: 10, y: 0 }, end: { x: 10, y: 10 } },
        vertices: [
          { id: sharedVertexId, role: "start" },
          { id: secondEndVertexId, role: "end" },
        ],
        construction: false,
      },
    ];
    const sharedConstraint = (role: string, owner: string): unknown => ({
      id: cid("a9"),
      kind: "fix",
      bindings: [
        {
          ref: { kind: "vertex", entityId: owner, vertexId: sharedVertexId, role },
          role: "point",
        },
      ],
      origin: "user",
    });

    expect(
      unwrap(
        parseSolverNeutralSketchIR(
          solverNeutralIR({
            entities,
            constraints: [sharedConstraint("start", secondEntityId)],
          }),
        ),
      ).constraints,
    ).toHaveLength(1);

    // The same vertex ID has a different role inside each owning entity.
    expect(
      failureCodes(
        parseSolverNeutralSketchIR(
          solverNeutralIR({
            entities,
            constraints: [sharedConstraint("end", secondEntityId)],
          }),
        ),
      ),
    ).toContain("sketch/stale-binding");

    expect(
      failureCodes(
        parseSolverNeutralSketchIR(
          solverNeutralIR({
            entities,
            constraints: [sharedConstraint("start", cid("a7"))],
          }),
        ),
      ),
    ).toContain("sketch/stale-binding");
  });

  it("rejects modeling Tolerance, unqualified tolerance fields and backend handles", () => {
    const baseEntity = (solverNeutralIR() as { entities: Record<string, unknown>[] }).entities[0];
    const toleranceCases = [
      solverNeutralIR({ tolerance: { kind: "fit", value: 0.1 } }),
      solverNeutralIR({ modelingTolerance: { kind: "fit", value: 0.1 } }),
      solverNeutralIR({ tolerances: { length: 1e-7, angle: 1e-9 } }),
      solverNeutralIR({ entities: [{ ...baseEntity, tolerance: { kind: "fit", value: 0.1 } }] }),
    ];
    for (const candidate of toleranceCases) {
      expect(failureCodes(parseSolverNeutralSketchIR(candidate))).toContain(
        "sketch/invalid-envelope",
      );
    }

    const handleCases = [
      solverNeutralIR({ workplane: { handle: 1 } }),
      solverNeutralIR({ entities: [{ ...(solverNeutralIR() as { entities: object[] }).entities[0], slvsHandle: 7 }] }),
    ];
    for (const candidate of handleCases) {
      expect(failureCodes(parseSolverNeutralSketchIR(candidate))).toContain(
        "sketch/backend-specific-handle",
      );
    }
  });

  it("orders constraints deterministically by (kind, id) without mutating the input", () => {
    const ir = unwrap(parseSolverNeutralSketchIR(solverNeutralIR()));
    const secondId = cid("12") as SketchConstraintId;
    const withParallel = {
      ...ir,
      constraints: [
        ...ir.constraints,
        {
          id: secondId,
          kind: "parallel",
          bindings: [{ ref: { kind: "entity", entityId }, role: "line" }],
          origin: "user",
        },
      ],
    } as SolverNeutralSketchIR;
    const ordered = canonicalSolverNeutralConstraintOrder(withParallel);
    expect(ordered.constraints.map((entry) => entry.kind)).toEqual(["horizontal", "parallel"]);
    expect(withParallel.constraints[0].kind).toBe("horizontal");
    expect(withParallel.constraints[1].id).toBe(secondId);
  });

  it("requires a dimension payload exactly for kind dimension", () => {
    const base = (solverNeutralIR() as { constraints: Record<string, unknown>[] }).constraints[0];
    expect(
      failureCodes(
        parseSolverNeutralSketchIR(
          solverNeutralIR({
            constraints: [{ ...base, kind: "horizontal", dimension: { subfamily: "horizontal" } }],
          }),
        ),
      ),
    ).toContain("sketch/invalid-envelope");
    expect(
      failureCodes(
        parseSolverNeutralSketchIR(
          solverNeutralIR({ constraints: [{ ...base, kind: "dimension" }] }),
        ),
      ),
    ).toContain("sketch/invalid-dimension");
  });

  it("keeps warm-start initialParams and draggedSet but never solved output tables", () => {
    const withWarmStart = unwrap(
      parseSolverNeutralSketchIR(
        solverNeutralIR({
          initialParams: { [startVertexId]: { x: 0, y: 0 } },
          draggedSet: [{ vertexId: startVertexId, target: { x: 1, y: 0 } }],
        }),
      ),
    );
    expect(withWarmStart.initialParams?.[startVertexId]).toEqual({ x: 0, y: 0 });
    expect(withWarmStart.draggedSet).toHaveLength(1);

    expect(
      failureCodes(parseSolverNeutralSketchIR(solverNeutralIR({ solved: solvedGeometry }))),
    ).toContain("sketch/legacy-solved-field");
  });
});

// ---------------------------------------------------------------------------
// Tolerance boundary + X-05/X-11/S-4/AT-12/NR/conic gates remain blocked
// ---------------------------------------------------------------------------

describe("Tolerance boundaries", () => {
  it("rejects modeling Tolerance on arc length and single-line minimum distance in v2", () => {
    const arcLength = {
      id: cid("13"),
      kind: "dimension",
      bindings: [
        {
          ref: { kind: "entity", entityId },
          role: "arc",
        },
      ],
      dimension: {
        subfamily: "arcLength",
        driving: true,
        nominal: { value: 10, unit: "mm", dimension: { length: 1 } },
        tolerance: { kind: "fit", value: 0.1 },
      },
      origin: "user",
    };
    // A line entity is not an arc; the parser reports both cardinality/kind and
    // tolerance errors. The stable requirement is that Tolerance is rejected.
    expect(
      failureCodes(parseSketchDefinitionV2(v2Definition({ constraints: [arcLength] }))),
    ).toContain("sketch/tolerance-not-applicable");
  });

  it("keeps modelingToleranceDigest as an audit-only string, never numeric solver input", () => {
    expect(
      failureCodes(createSketchSolveResult(makeSolveInput({ modelingToleranceDigest: 0.1 as never }))),
    ).toContain("sketch/solve-envelope-invalid");
  });
});

// ---------------------------------------------------------------------------
// B1-SKETCH-FIX: forbidden derived state, handle variants, legacy dual shapes
// ---------------------------------------------------------------------------

function v2ExternalRef(extra: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    id: cid("b"),
    derivation: "project",
    source: externalPlaneRef(),
    sourceRevision: 3,
    sourceConfig: defaultConfig,
    resolutionState: "resolved",
    entityToSource: [],
    ...extra,
  };
}

function legacyPlaneRef(): unknown {
  return {
    kind: "plane",
    scope: { documentRef: { documentToken: "doc-token-1" } },
    planeId: "3",
  };
}

describe("B1-SKETCH-FIX forbidden derived state and handles", () => {
  it("rejects every solve/solved/solution/warm-start key variant in design data", () => {
    const keys = [
      "solveResult",
      "solveState",
      "solution",
      "warmStart",
      "warm_start",
      "Warm_Start",
      "__solve_result",
      "SOLVE_STATE",
      "solve_state",
      "cachedSolution",
      "resultOfSolve",
    ];
    for (const key of keys) {
      expect(findForbiddenSketchDesignField({ [key]: {} })?.code, key).toBe(
        "sketch/legacy-solved-field",
      );
      const entity = { ...(lineEntity as unknown as Record<string, unknown>), [key]: {} };
      expect(
        failureCodes(parseSketchDefinitionV2(v2Definition({ entities: [entity] }))),
        key,
      ).toContain("sketch/legacy-solved-field");
    }

    const geometry = {
      ...(lineEntity.geometry as unknown as Record<string, unknown>),
      solveState: {},
    };
    expect(
      failureCodes(
        parseSketchDefinitionV2(v2Definition({ entities: [{ ...lineEntity, geometry }] })),
      ),
    ).toContain("sketch/legacy-solved-field");
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          v2Definition({ constraints: [{ ...horizontalDimension, solveResult: {} }] }),
        ),
      ),
    ).toContain("sketch/legacy-solved-field");
    expect(
      failureCodes(
        parseSketchDefinitionV2(v2Definition({ externalRefs: [v2ExternalRef({ warmStart: {} })] })),
      ),
    ).toContain("sketch/legacy-solved-field");

    expect(
      failureCodes(parseSolverNeutralSketchIR(solverNeutralIR({ solveResult: {} }))),
    ).toContain("sketch/legacy-solved-field");
    const irEntity = (solverNeutralIR() as { entities: Record<string, unknown>[] }).entities[0];
    const irParams = { ...(irEntity.params as Record<string, unknown>), solution: {} };
    expect(
      failureCodes(
        parseSolverNeutralSketchIR(
          solverNeutralIR({ entities: [{ ...irEntity, params: irParams }] }),
        ),
      ),
    ).toContain("sketch/legacy-solved-field");
  });

  it("rejects libslvs/slvs/kernel handles, workplanes and sessions at every depth", () => {
    const keys = [
      "libslvsHandle",
      "slvs_handle",
      "kernelHandle",
      "kernel_persistent_id",
      "work_plane",
      "sketchWorkplane",
      "sessionId",
      "libslvs_session",
      "dragSession",
    ];
    for (const key of keys) {
      expect(findForbiddenSketchDesignField({ [key]: 1 })?.code, key).toBe(
        "sketch/backend-specific-handle",
      );
      const entity = { ...(lineEntity as unknown as Record<string, unknown>), [key]: 1 };
      expect(
        failureCodes(parseSketchDefinitionV2(v2Definition({ entities: [entity] }))),
        key,
      ).toContain("sketch/backend-specific-handle");
    }

    const irEntity = (solverNeutralIR() as { entities: Record<string, unknown>[] }).entities[0];
    const irParams = { ...(irEntity.params as Record<string, unknown>), kernelHandle: 7 };
    expect(
      failureCodes(
        parseSolverNeutralSketchIR(
          solverNeutralIR({ entities: [{ ...irEntity, params: irParams }] }),
        ),
      ),
    ).toContain("sketch/backend-specific-handle");

    const irConstraint = (solverNeutralIR() as { constraints: Record<string, unknown>[] })
      .constraints[0];
    const slvsHandleField = "slvs_handle";
    const bindings = [
      {
        ref: {
          kind: "entity",
          entityId: (irConstraint.bindings as Array<{ ref: Record<string, unknown> }>)[0].ref
            .entityId,
          [slvsHandleField]: 3,
        },
        role: "line",
      },
    ];
    expect(
      failureCodes(
        parseSolverNeutralSketchIR(
          solverNeutralIR({ constraints: [{ ...irConstraint, bindings }] }),
        ),
      ),
    ).toContain("sketch/backend-specific-handle");
  });

  it("returns detached own-data copies and rejects accessor fields", () => {
    const raw = v2Definition() as {
      entities: Array<Record<string, unknown>>;
    };
    const parsed = unwrap(parseSketchDefinitionV2(raw));
    raw.entities[0].name = "mutated-after-parse";
    expect((parsed.entities[0] as unknown as Record<string, unknown>).name).toBeUndefined();
    expect(parsed.entities[0]).not.toBe(raw.entities[0]);

    const prototypeBag = Object.prototype as unknown as Record<string, unknown>;
    prototypeBag.warmStart = { x: 1 };
    try {
      const clean = unwrap(parseSketchDefinitionV2(v2Definition()));
      expect(Object.prototype.hasOwnProperty.call(clean, "warmStart")).toBe(false);
    } finally {
      delete prototypeBag.warmStart;
    }

    const accessor = { ...(lineEntity as unknown as Record<string, unknown>) };
    Object.defineProperty(accessor, "kind", { enumerable: true, get: () => "line" });
    expect(
      failureCodes(parseSketchDefinitionV2(v2Definition({ entities: [accessor] }))),
    ).toContain("sketch/invalid-value");
  });
});

describe("B1-SKETCH-FIX legacy ref and dual-shape rejection", () => {
  it("rejects a v2 plane that keeps both ref and legacy reference", () => {
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          v2Definition({
            plane: { ref: v2PlaneRef(), reference: legacyPlaneRef(), resolvedFrame: planeFrame },
          }),
        ),
      ),
    ).toContain("sketch/invalid-envelope");
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          v2Definition({ plane: { reference: legacyPlaneRef(), resolvedFrame: planeFrame } }),
        ),
      ),
    ).toContain("sketch/invalid-envelope");
  });

  it("rejects a binding-level externalRefId next to a v2 external ref", () => {
    const constraint = {
      id: cid("e"),
      kind: "tangent",
      bindings: [
        { ref: { kind: "entity", entityId }, role: "curve" },
        {
          ref: { kind: "external", ref: externalPlaneRef() },
          role: "plane",
          externalRefId: cid("f"),
        },
      ],
      origin: "user",
    };
    expect(
      failureCodes(parseSketchDefinitionV2(v2Definition({ constraints: [constraint] }))),
    ).toContain("sketch/invalid-envelope");

    const dualInsideRef = {
      ...constraint,
      bindings: [
        { ref: { kind: "entity", entityId }, role: "curve" },
        {
          ref: {
            kind: "external",
            ref: externalPlaneRef(),
            externalRefId: cid("f"),
          },
          role: "plane",
        },
      ],
    };
    expect(
      failureCodes(parseSketchDefinitionV2(v2Definition({ constraints: [dualInsideRef] }))),
    ).toContain("sketch/invalid-envelope");
  });

  it("rejects legacy externalRef fields when a v2 source is present", () => {
    for (const legacyKey of ["entityIds", "LubanTopologyId", "externalRefId"] as const) {
      expect(
        failureCodes(
          parseSketchDefinitionV2(
            v2Definition({ externalRefs: [v2ExternalRef({ [legacyKey]: [entityId] })] }),
          ),
        ),
        legacyKey,
      ).toContain("sketch/invalid-envelope");
    }
  });

  it("returns a sanitized copy of external references, never the raw object", () => {
    const raw = v2ExternalRef();
    const definition = unwrap(
      parseSketchDefinitionV2(v2Definition({ externalRefs: [raw] })),
    );
    raw.sourceRevision = 99;
    expect(definition.externalRefs[0].sourceRevision).toBe(3);
    expect(definition.externalRefs[0]).not.toBe(raw);
  });
});

// ---------------------------------------------------------------------------
// B1-SKETCH-FIX P2 hardening
// ---------------------------------------------------------------------------

describe("B1-SKETCH-FIX P2 hardening", () => {
  it("requires an explicit paramsVersion in planSketchV2Write (no 2 default)", () => {
    const base = {
      document: { contractVersion: 1, minWriterContractVersion: 1 },
      writer: writerV2,
    };
    const missing = planSketchV2Write(base as never);
    expect(missing.ok).toBe(false);
    expect(planFailureCode(missing)).toBe("sketch/invalid-envelope");

    const explicitNull = planSketchV2Write({ ...base, paramsVersion: null });
    expect(explicitNull.ok).toBe(false);
    expect(planFailureCode(explicitNull)).toBe("sketch/invalid-envelope");

    expect(
      unwrapPlan(planSketchV2Write({ ...base, paramsVersion: 2 })).writesV2,
    ).toBe(true);
  });

  it("never lets solved/under results carry conflict evidence", () => {
    const conflictRank = [{ constraintId, rank: 1, reason: "conflicting" }];
    const evidenceSets: Array<Record<string, unknown>> = [
      { failedConstraintIds: [constraintId] },
      { redundantConstraintIds: [constraintId] },
      { conflictRank },
    ];
    for (const evidence of evidenceSets) {
      expect(
        failureCodes(createSketchSolveResult(makeSolveInput(evidence))),
        JSON.stringify(evidence),
      ).toContain("sketch/solve-envelope-invalid");
      expect(
        failureCodes(
          createSketchSolveResult(
            makeSolveInput({ status: "underConstrained", dof: 2, ...evidence }),
          ),
        ),
        JSON.stringify(evidence),
      ).toContain("sketch/solve-envelope-invalid");
    }
    // over/failed are the only statuses where conflict evidence belongs.
    const over = makeSolvedResult({
      status: "overConstrained",
      failedConstraintIds: [constraintId],
      conflictRank,
    });
    expect(over.ok).toBe(false);
  });

  it("requires canonical lbid curveIds/vertexIds and set-consistent vertex lists", () => {
    const opaqueCurve = { ...(lineEntity as unknown as Record<string, unknown>), curveIds: ["ent_curve"] };
    expect(
      failureCodes(parseSketchDefinitionV2(v2Definition({ entities: [opaqueCurve] }))),
    ).toContain("sketch/invalid-value");

    const canonicalCurve = {
      ...(lineEntity as unknown as Record<string, unknown>),
      curveIds: [cid("20")],
    };
    expect(
      unwrap(parseSketchDefinitionV2(v2Definition({ entities: [canonicalCurve] }))),
    ).toBeTruthy();

    const opaqueVertex = {
      ...(lineEntity as unknown as Record<string, unknown>),
      vertexIds: ["vtx_opaque"],
    };
    expect(
      failureCodes(parseSketchDefinitionV2(v2Definition({ entities: [opaqueVertex] }))),
    ).toContain("sketch/invalid-value");

    const partialVertexSet = {
      ...(lineEntity as unknown as Record<string, unknown>),
      vertexIds: [startVertexId],
    };
    expect(
      failureCodes(parseSketchDefinitionV2(v2Definition({ entities: [partialVertexSet] }))),
    ).toContain("sketch/missing-binding");
  });

  it("requires IR bindings/initialParams/anchorVertices to reference existing IDs", () => {
    const ir = solverNeutralIR() as {
      entities: Record<string, unknown>[];
      constraints: Record<string, unknown>[];
      draggedSet: unknown[];
    };
    const entityConstraint = ir.constraints[0];
    const unknownEntityBinding = [
      {
        ref: { kind: "entity", entityId: cid("99") },
        role: "line",
      },
    ];
    expect(
      failureCodes(
        parseSolverNeutralSketchIR(
          solverNeutralIR({ constraints: [{ ...entityConstraint, bindings: unknownEntityBinding }] }),
        ),
      ),
    ).toContain("sketch/missing-binding");

    const unknownVertexBinding = [
      {
        ref: {
          kind: "vertex",
          entityId,
          vertexId: cid("98"),
          role: "start",
        },
        role: "from",
      },
    ];
    expect(
      failureCodes(
        parseSolverNeutralSketchIR(
          solverNeutralIR({ constraints: [{ ...entityConstraint, bindings: unknownVertexBinding }] }),
        ),
      ),
    ).toContain("sketch/missing-binding");

    const wrongRoleBinding = [
      {
        ref: { kind: "vertex", entityId, vertexId: startVertexId, role: "end" },
        role: "from",
      },
    ];
    expect(
      failureCodes(
        parseSolverNeutralSketchIR(
          solverNeutralIR({ constraints: [{ ...entityConstraint, bindings: wrongRoleBinding }] }),
        ),
      ),
    ).toContain("sketch/stale-binding");

    expect(
      failureCodes(
        parseSolverNeutralSketchIR(
          solverNeutralIR({ initialParams: { [cid("97")]: { x: 0, y: 0 } } }),
        ),
      ),
    ).toContain("sketch/invalid-envelope");
    expect(
      failureCodes(
        parseSolverNeutralSketchIR(
          solverNeutralIR({ motionPolicy: { anchorVertices: [cid("96")] } }),
        ),
      ),
    ).toContain("sketch/invalid-envelope");
    expect(
      failureCodes(
        parseSolverNeutralSketchIR(
          solverNeutralIR({ draggedSet: [{ vertexId: cid("95"), target: { x: 1, y: 0 } }] }),
        ),
      ),
    ).toContain("sketch/invalid-envelope");
  });

  it("requires document/workspace scope on SketchOutput and fails closed across scopes", () => {
    const solved = makeSolvedResult();
    const geometry = { curves: [], regions: [], wires: [] };
    const scope = v2RegionRef().scope;

    expect(failureCodes(createSketchOutput(solved, geometry))).toContain(
      "sketch/invalid-envelope",
    );

    const output = unwrap(createSketchOutput(solved, geometry, { scope }));
    expect((output as unknown as { scope: unknown }).scope).toEqual(scope);

    const otherDocument = {
      ...scope,
      documentRef: { documentToken: "doc-token-2" },
    };
    expect(
      failureCodes(
        matchSketchOutputRegionRef(output, {
          ...v2RegionRef("region-signature-other"),
          scope: otherDocument,
        }),
      ),
    ).toContain("sketch/invalid-envelope");

    const otherWorkspace = {
      ...scope,
      workspaceRef: { workspaceId: "workspace-2", kind: "partStudio" },
    };
    expect(
      failureCodes(
        matchSketchOutputRegionRef(output, {
          ...v2RegionRef("region-signature-other"),
          scope: otherWorkspace,
        }),
      ),
    ).toContain("sketch/invalid-envelope");

    expect(
      failureCodes(validateSketchOutput({ ...(output as object), scope: undefined })),
    ).toContain("sketch/invalid-envelope");
  });
});

// ---------------------------------------------------------------------------
// B1-SKETCH-FIX2: residual P1 (nested entityToSource legacy fields, solver
// aliases) and key P2 (normalized legacy keys, role.handle, required vertexIds,
// unknown-key whitelists)
// ---------------------------------------------------------------------------

function sketchVertexPersistentRef(role: unknown): Record<string, unknown> {
  return {
    refVersion: 2,
    kind: "sketchVertex",
    scope: {
      documentRef: { documentToken: "doc-token-1" },
      workspaceRef: { workspaceId: "workspace-1", kind: "partStudio" },
      versionRef: { kind: "pinned", changesetId: "changeset-1" },
      configContext: defaultConfig,
    },
    sketchId,
    entityId,
    vertexId: startVertexId,
    role,
  };
}

describe("B1-SKETCH-FIX2 entityToSource whitelist", () => {
  const legacyKeys = [
    "entityIds",
    "entity_ids",
    "entity-ids",
    "LubanTopologyId",
    "luban_topology_id",
    "luban-topology-id",
    "externalRefId",
    "external_ref_id",
    "external-ref-id",
  ] as const;

  it("rejects legacy/unknown keys nested inside entityToSource entries", () => {
    for (const legacyKey of legacyKeys) {
      const entry = {
        entityId,
        sourceRef: externalPlaneRef(),
        [legacyKey]: [entityId],
      };
      expect(
        failureCodes(
          parseSketchDefinitionV2(
            v2Definition({ externalRefs: [v2ExternalRef({ entityToSource: [entry] })] }),
          ),
        ),
        legacyKey,
      ).toContain("sketch/invalid-envelope");
    }

    const unknownEntry = {
      entityId,
      sourceRef: externalPlaneRef(),
      legacySource: { entityId },
    };
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          v2Definition({ externalRefs: [v2ExternalRef({ entityToSource: [unknownEntry] })] }),
        ),
      ),
    ).toContain("sketch/invalid-envelope");
  });

  it("rejects normalized legacy keys at the external-ref top level", () => {
    for (const legacyKey of legacyKeys) {
      expect(
        failureCodes(
          parseSketchDefinitionV2(
            v2Definition({ externalRefs: [v2ExternalRef({ [legacyKey]: [entityId] })] }),
          ),
        ),
        legacyKey,
      ).toContain("sketch/invalid-envelope");
    }
  });

  it("returns an own-data entityToSource containing only entityId/sourceRef", () => {
    const rawEntry = { entityId, sourceRef: externalPlaneRef() };
    const rawRef = v2ExternalRef({ entityToSource: [rawEntry] });
    const parsed = unwrap(
      parseSketchDefinitionV2(v2Definition({ externalRefs: [rawRef] })),
    );
    const entry = parsed.externalRefs[0].entityToSource[0] as unknown as Record<string, unknown>;
    expect(Object.keys(entry).sort()).toEqual(["entityId", "sourceRef"]);
    expect(entry).not.toBe(rawEntry);

    rawEntry.sourceRef = externalPlaneRef();
    expect(parsed.externalRefs[0].entityToSource[0].sourceRef).not.toBe(
      rawEntry.sourceRef,
    );
  });
});

describe("B1-SKETCH-FIX2 solved-state aliases", () => {
  const aliases = [
    "solverResult",
    "solver_result",
    "solver-results",
    "lastSolverResult",
    "cachedSolverState",
    "solverOutput",
    "solverOutputs",
    "solverCache",
    "solverData",
    "solverSnapshot",
    "solverSolution",
    "SolverState",
    "resultOfSolver",
    "warmCache",
    "fully_solved",
    "notSolvedYet",
  ] as const;

  const legalSolverKeys: ReadonlyArray<readonly [string, unknown]> = [
    ["solverId", "solver-synthetic"],
    ["solverVersion", "1.0.0"],
    ["solverLengthTolerance", 1e-7],
    ["solverAngleTolerance", 1e-9],
  ];

  it("classifies solver result/state/cache/output aliases as derived state", () => {
    for (const key of aliases) {
      expect(findForbiddenSketchDesignField({ [key]: {} })?.code, key).toBe(
        "sketch/legacy-solved-field",
      );
    }
    for (const [key, value] of legalSolverKeys) {
      expect(findForbiddenSketchDesignField({ [key]: value }), key).toBeUndefined();
    }
    // `resolved`/`unresolved` are legitimate contract spelling, not solve state.
    expect(findForbiddenSketchDesignField({ resolvedFrame: {} })).toBeUndefined();
    expect(findForbiddenSketchDesignField({ resolutionState: "resolved" })).toBeUndefined();
    expect(findForbiddenSketchDesignField({ unresolvedReason: "x" })).toBeUndefined();
  });

  it("fails closed on aliases in entities, constraints, external refs and the IR", () => {
    for (const alias of aliases) {
      const entity = { ...(lineEntity as unknown as Record<string, unknown>), [alias]: {} };
      expect(
        failureCodes(parseSketchDefinitionV2(v2Definition({ entities: [entity] }))),
        alias,
      ).toContain("sketch/legacy-solved-field");
      expect(
        failureCodes(
          parseSketchDefinitionV2(
            v2Definition({ constraints: [{ ...horizontalDimension, [alias]: {} }] }),
          ),
        ),
        alias,
      ).toContain("sketch/legacy-solved-field");
      expect(
        failureCodes(
          parseSketchDefinitionV2(v2Definition({ externalRefs: [v2ExternalRef({ [alias]: {} })] })),
        ),
        alias,
      ).toContain("sketch/legacy-solved-field");
      expect(
        failureCodes(parseSolverNeutralSketchIR(solverNeutralIR({ [alias]: {} }))),
        alias,
      ).toContain("sketch/legacy-solved-field");
    }
  });
});

describe("B1-SKETCH-FIX2 normalized legacy keys and role.handle", () => {
  const legacyConstraintKeys = ["entity_ids", "luban_topology_id", "external-ref-id"] as const;

  it("rejects normalized legacy keys on constraints and bindings", () => {
    for (const legacyKey of legacyConstraintKeys) {
      expect(
        failureCodes(
          parseSketchDefinitionV2(
            v2Definition({
              constraints: [{ ...horizontalDimension, [legacyKey]: cid("f") }],
            }),
          ),
        ),
        legacyKey,
      ).toContain("sketch/invalid-envelope");

      const bindingWithLegacy = {
        ...horizontalDimension,
        bindings: [
          {
            ...horizontalDimension.bindings[0],
            [legacyKey]: [entityId],
          },
          horizontalDimension.bindings[1],
        ],
      };
      expect(
        failureCodes(parseSketchDefinitionV2(v2Definition({ constraints: [bindingWithLegacy] }))),
        legacyKey,
      ).toContain("sketch/invalid-envelope");

      const externalRefWithLegacy = {
        id: cid("e"),
        kind: "tangent",
        bindings: [
          { ref: { kind: "entity", entityId }, role: "curve" },
          {
            ref: { kind: "external", ref: externalPlaneRef(), [legacyKey]: cid("f") },
            role: "plane",
          },
        ],
        origin: "user",
      };
      expect(
        failureCodes(
          parseSketchDefinitionV2(v2Definition({ constraints: [externalRefWithLegacy] })),
        ),
        legacyKey,
      ).toContain("sketch/invalid-envelope");
    }
  });

  it("accepts PersistentRefV2 sketchVertex role {handle:1} but rejects bare handles", () => {
    const binding = {
      id: cid("e"),
      kind: "tangent",
      bindings: [
        { ref: { kind: "entity", entityId }, role: "curve" },
        {
          ref: {
            kind: "external",
            ref: sketchVertexPersistentRef({ handle: 1 }),
          },
          role: "vertex",
        },
      ],
      origin: "user",
    };
    expect(
      unwrap(parseSketchDefinitionV2(v2Definition({ constraints: [binding] }))),
    ).toBeTruthy();
    expect(findForbiddenSketchDesignField({ role: { handle: 1 } })).toBeUndefined();

    const bareHandle = {
      ...(lineEntity as unknown as Record<string, unknown>),
      handle: 1,
    };
    expect(
      failureCodes(parseSketchDefinitionV2(v2Definition({ entities: [bareHandle] }))),
    ).toContain("sketch/backend-specific-handle");

    const invalidRole = {
      ...binding,
      bindings: [
        binding.bindings[0],
        {
          ref: {
            kind: "external",
            ref: sketchVertexPersistentRef({ handle: 1, vertex: 0 }),
          },
          role: "vertex",
        },
      ],
    };
    expect(
      failureCodes(parseSketchDefinitionV2(v2Definition({ constraints: [invalidRole] }))).length,
    ).toBeGreaterThan(0);
  });
});

describe("B1-SKETCH-FIX2 required vertexIds and unknown-key whitelists", () => {
  it("requires vertexIds on every entity and keeps it set-consistent with owned vertices", () => {
    const missing = JSON.parse(JSON.stringify(v2Definition())) as {
      entities: Array<Record<string, unknown>>;
    };
    delete missing.entities[0].vertexIds;
    expect(failureCodes(parseSketchDefinitionV2(missing))).toContain("sketch/invalid-value");

    const partial = JSON.parse(JSON.stringify(v2Definition())) as {
      entities: Array<Record<string, unknown>>;
    };
    partial.entities[0].vertexIds = [startVertexId];
    expect(failureCodes(parseSketchDefinitionV2(partial))).toContain("sketch/missing-binding");

    const foreign = JSON.parse(JSON.stringify(v2Definition())) as {
      entities: Array<Record<string, unknown>>;
    };
    foreign.entities[0].vertexIds = [startVertexId, cid("77")];
    expect(failureCodes(parseSketchDefinitionV2(foreign))).toContain("sketch/missing-binding");

    const dup = JSON.parse(JSON.stringify(v2Definition())) as {
      entities: Array<Record<string, unknown>>;
    };
    dup.entities[0].vertexIds = [startVertexId, startVertexId, endVertexId];
    expect(failureCodes(parseSketchDefinitionV2(dup))).toContain("sketch/duplicate-id");
  });

  it("rejects unknown keys on entity, geometry, constraint, binding and binding ref", () => {
    const entityKey = { ...(lineEntity as unknown as Record<string, unknown>), legacyField: 1 };
    expect(
      failureCodes(parseSketchDefinitionV2(v2Definition({ entities: [entityKey] }))),
    ).toContain("sketch/invalid-envelope");

    const geometryKey = {
      ...lineEntity,
      geometry: {
        ...(lineEntity.geometry as unknown as Record<string, unknown>),
        width: 10,
      },
    };
    expect(
      failureCodes(parseSketchDefinitionV2(v2Definition({ entities: [geometryKey] }))),
    ).toContain("sketch/invalid-envelope");

    const constraintKey = { ...horizontalDimension, legacyField: 1 };
    expect(
      failureCodes(parseSketchDefinitionV2(v2Definition({ constraints: [constraintKey] }))),
    ).toContain("sketch/invalid-envelope");

    const bindingKey = {
      ...horizontalDimension,
      bindings: [
        { ...horizontalDimension.bindings[0], legacyField: 1 },
        horizontalDimension.bindings[1],
      ],
    };
    expect(
      failureCodes(parseSketchDefinitionV2(v2Definition({ constraints: [bindingKey] }))),
    ).toContain("sketch/invalid-envelope");

    const bindingRefKey = {
      ...horizontalDimension,
      bindings: [
        {
          ref: { ...horizontalDimension.bindings[0].ref, legacyField: 1 },
          role: horizontalDimension.bindings[0].role,
        },
        horizontalDimension.bindings[1],
      ],
    };
    expect(
      failureCodes(parseSketchDefinitionV2(v2Definition({ constraints: [bindingRefKey] }))),
    ).toContain("sketch/invalid-envelope");

    const dimensionKey = {
      ...horizontalDimension,
      dimension: { ...horizontalDimension.dimension, legacyField: 1 },
    };
    expect(
      failureCodes(parseSketchDefinitionV2(v2Definition({ constraints: [dimensionKey] }))),
    ).toContain("sketch/invalid-envelope");
  });

  it("rejects unknown keys on externalRef, entityToSource, and the solver-neutral IR", () => {
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          v2Definition({ externalRefs: [v2ExternalRef({ legacyField: 1 })] }),
        ),
      ),
    ).toContain("sketch/invalid-envelope");

    const ir = solverNeutralIR() as {
      entities: Array<Record<string, unknown>>;
      constraints: Array<Record<string, unknown>>;
      draggedSet: Array<Record<string, unknown>>;
    };
    const unknownTop = solverNeutralIR({ legacyField: 1 });
    expect(failureCodes(parseSolverNeutralSketchIR(unknownTop))).toContain(
      "sketch/invalid-envelope",
    );

    const unknownEntity = {
      ...ir,
      entities: [{ ...ir.entities[0], legacyField: 1 }],
    };
    expect(failureCodes(parseSolverNeutralSketchIR(unknownEntity))).toContain(
      "sketch/invalid-envelope",
    );

    const unknownGeometry = {
      ...ir,
      entities: [
        {
          ...ir.entities[0],
          params: {
            ...(ir.entities[0].params as Record<string, unknown>),
            width: 10,
          },
        },
      ],
    };
    expect(failureCodes(parseSolverNeutralSketchIR(unknownGeometry))).toContain(
      "sketch/invalid-envelope",
    );

    const unknownConstraint = {
      ...ir,
      constraints: [{ ...ir.constraints[0], legacyField: 1 }],
    };
    expect(failureCodes(parseSolverNeutralSketchIR(unknownConstraint))).toContain(
      "sketch/invalid-envelope",
    );

    const unknownMotion = solverNeutralIR({
      motionPolicy: { minimizeMovement: true, legacyField: 1 },
    });
    expect(failureCodes(parseSolverNeutralSketchIR(unknownMotion))).toContain(
      "sketch/invalid-envelope",
    );
  });
});

describe("B1-SKETCH-FIX3 v1 compatibility, non-own-data short-circuit and scalar whitelists", () => {
  function accessorProbe(
    base: Record<string, unknown>,
    key: string,
  ): { readonly value: Record<string, unknown>; readonly calls: () => number } {
    let calls = 0;
    const value: Record<string, unknown> = { ...base };
    Object.defineProperty(value, key, {
      enumerable: true,
      configurable: true,
      get() {
        calls += 1;
        throw new Error(`accessor ${key} must not be invoked`);
      },
    });
    return { value, calls: () => calls };
  }

  const legacyLineEntity = {
    id: entityId,
    kind: "line",
    class: "normal",
    origin: "user",
    geometry: { kind: "line", start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
  };

  function v1Definition(overrides: Record<string, unknown> = {}): unknown {
    return {
      sketchId,
      paramsVersion: 1,
      plane: { reference: { kind: "plane", scope: {} } },
      unitSystem: { length: "mm", angle: "rad" },
      entities: [legacyLineEntity],
      vertices: [],
      constraints: [],
      externalRefs: [],
      origin: { featureInstanceId },
      ...overrides,
    };
  }

  it("keeps v1 definitions without entity vertexIds readable while v2 still requires them", () => {
    const validated = unwrap(validateSketchDefinition(v1Definition()));
    expect(validated.paramsVersion).toBe(1);
    expect(validated.entities[0].vertexIds).toBeUndefined();

    // A legacy row may own a vertex row without persisting entity.vertexIds.
    const withVertex = v1Definition({
      vertices: [{ id: startVertexId, ownerEntityId: entityId, role: "start" }],
    });
    expect(unwrap(validateSketchDefinition(withVertex)).vertices).toHaveLength(1);

    const badV1 = v1Definition({
      entities: [{ ...legacyLineEntity, vertexIds: [7] }],
    });
    expect(failureCodes(validateSketchDefinition(badV1))).toContain("sketch/invalid-value");

    const v2Missing = JSON.parse(JSON.stringify(v2Definition())) as {
      entities: Array<Record<string, unknown>>;
    };
    delete v2Missing.entities[0].vertexIds;
    expect(failureCodes(parseSketchDefinitionV2(v2Missing))).toContain("sketch/invalid-value");
  });

  it("rejects non-own-data before invoking an entity/constraint/definition/IR accessor", () => {
    const entityProbe = accessorProbe(
      lineEntity as unknown as Record<string, unknown>,
      "id",
    );
    const entityResult = validateSketchEntity(entityProbe.value);
    expect(entityResult.ok).toBe(false);
    if (entityResult.ok === false) {
      expect(entityResult.diagnostics[0]?.code).toBe("sketch/invalid-value");
      expect(entityResult.diagnostics[0]?.details?.reason).toBe("nonOwnDataField");
    }
    expect(entityProbe.calls()).toBe(0);

    let nestedCalls = 0;
    const nestedGeometry: Record<string, unknown> = {
      ...(lineEntity.geometry as unknown as Record<string, unknown>),
      start: { x: 0, y: 0 },
    };
    Object.defineProperty(nestedGeometry.start, "x", {
      enumerable: true,
      configurable: true,
      get() {
        nestedCalls += 1;
        throw new Error("nested accessor must not be invoked");
      },
    });
    const nestedEntity = { ...(lineEntity as unknown as Record<string, unknown>), geometry: nestedGeometry };
    expect(failureCodes(validateSketchEntity(nestedEntity))).toContain("sketch/invalid-value");
    expect(nestedCalls).toBe(0);

    const constraintProbe = accessorProbe(horizontalDimension, "id");
    const constraintResult = validateSketchConstraint(constraintProbe.value);
    expect(constraintResult.ok).toBe(false);
    if (constraintResult.ok === false) {
      expect(constraintResult.diagnostics[0]?.details?.reason).toBe("nonOwnDataField");
    }
    expect(constraintProbe.calls()).toBe(0);

    const v1Probe = accessorProbe(v1Definition() as Record<string, unknown>, "sketchId");
    expect(validateSketchDefinition(v1Probe.value).ok).toBe(false);
    expect(v1Probe.calls()).toBe(0);

    const v2Probe = accessorProbe(v2Definition() as Record<string, unknown>, "sketchId");
    expect(parseSketchDefinitionV2(v2Probe.value).ok).toBe(false);
    expect(v2Probe.calls()).toBe(0);

    const irProbe = accessorProbe(solverNeutralIR() as Record<string, unknown>, "irVersion");
    expect(parseSolverNeutralSketchIR(irProbe.value).ok).toBe(false);
    expect(irProbe.calls()).toBe(0);
  });

  it("rejects unknown keys on nested point objects and Quantity nominals", () => {
    const linePointKey = {
      ...lineEntity,
      geometry: {
        ...(lineEntity.geometry as unknown as Record<string, unknown>),
        start: { x: 0, y: 0, legacyField: 1 },
      },
    };
    expect(
      failureCodes(parseSketchDefinitionV2(v2Definition({ entities: [linePointKey] }))),
    ).toContain("sketch/invalid-envelope");

    const textEntity = {
      id: cid("10"),
      kind: "text",
      class: "annotation",
      origin: "user",
      vertexIds: [],
      geometry: {
        kind: "text",
        text: "A",
        fontName: "default",
        fontSize: 10,
        placement: {
          origin: { x: 0, y: 0, legacyField: 1 },
          width: 5,
          height: 5,
          rotation: 0,
        },
      },
    };
    expect(
      failureCodes(parseSketchDefinitionV2(v2Definition({ entities: [textEntity] }))),
    ).toContain("sketch/invalid-envelope");

    const imagePointKey = {
      ...imageEntity,
      geometry: {
        ...(imageEntity.geometry as unknown as Record<string, unknown>),
        placement: {
          firstCorner: { x: 0, y: 0, legacyField: 1 },
          secondCorner: { x: 10, y: 5 },
        },
      },
    };
    expect(
      failureCodes(parseSketchDefinitionV2(v2Definition({ entities: [imagePointKey] }))),
    ).toContain("sketch/invalid-envelope");

    const vertexPointKey = JSON.parse(JSON.stringify(v2Definition())) as {
      vertices: Array<Record<string, unknown>>;
    };
    vertexPointKey.vertices[0].nominal = { x: 0, y: 0, legacyField: 1 };
    expect(failureCodes(parseSketchDefinitionV2(vertexPointKey))).toContain(
      "sketch/invalid-envelope",
    );

    const quantityKey = JSON.parse(JSON.stringify(v2Definition())) as {
      constraints: Array<{ dimension?: { nominal: Record<string, unknown> } }>;
    };
    const quantityDimension = quantityKey.constraints[0].dimension;
    if (quantityDimension === undefined) throw new Error("expected a dimension");
    quantityDimension.nominal.legacyField = 1;
    expect(failureCodes(parseSketchDefinitionV2(quantityKey))).toContain(
      "sketch/invalid-envelope",
    );

    const dimensionKey = JSON.parse(JSON.stringify(v2Definition())) as {
      constraints: Array<{
        dimension?: { nominal: { dimension: Record<string, unknown> } };
      }>;
    };
    const dimensionNominal = dimensionKey.constraints[0].dimension;
    if (dimensionNominal === undefined) throw new Error("expected a dimension");
    dimensionNominal.nominal.dimension.legacyField = 1;
    expect(failureCodes(parseSketchDefinitionV2(dimensionKey))).toContain(
      "sketch/invalid-envelope",
    );

    const irQuantity = solverNeutralIR({
      constraints: [
        {
          id: constraintId,
          kind: "dimension",
          bindings: horizontalDimension.bindings,
          dimension: {
            subfamily: "horizontal",
            driving: true,
            nominal: { value: 10, unit: "mm", dimension: { length: 1, legacyField: 1 } },
          },
          origin: "user",
        },
      ],
    });
    expect(failureCodes(parseSolverNeutralSketchIR(irQuantity))).toContain(
      "sketch/invalid-envelope",
    );
  });
});

describe("B1 implementation gates", () => {
  it("marks X-05/X-11/S-4/AT-12/NR-008/009/010/conic/conicRho and A8/A10 blocked", () => {
    expect(SKETCH_B1_IMPLEMENTATION_GATES).toEqual({
      x05: "blocked",
      x11: "blocked",
      s4At12: "notRunnable",
      nr008: "pending",
      nr009: "pending",
      nr010: "pending",
      conic: "pending",
      conicRho: "pending",
      a8: "blocked",
      a10: "blocked",
    });
    expect(Object.isFrozen(SKETCH_B1_IMPLEMENTATION_GATES)).toBe(true);
  });

  it("exposes no drag/HITL/inference-commit implementation surface", () => {
    for (const key of Object.keys(sketchModule)) {
      expect(key).not.toMatch(/startSketchDrag|solveSketchDragFrame|commitSketchDrag/);
      expect(key).not.toMatch(/acceptSketchDimensionAsDriven|inferSketchConstraints/);
      expect(key).not.toMatch(/reversibleSketchOp|sketchHitl/);
    }
  });
});

// ---------------------------------------------------------------------------
// v2 dimension expression Phase A (additive; parser/design facts only)
// ---------------------------------------------------------------------------

function lengthExpression(text = "10", overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    text,
    parserVersion: 1,
    expectedDimension: { length: 1 },
    defaultUnit: "mm",
    ...overrides,
  };
}

function dimensionWithExpression(
  expression: Record<string, unknown>,
  dimensionOverrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    ...horizontalDimension,
    dimension: {
      subfamily: "horizontal",
      driving: true,
      nominal: { value: 10, unit: "mm", dimension: { length: 1 } },
      expression,
      ...dimensionOverrides,
    },
  };
}

function firstDiagnostic<T>(result: SketchContractResult<T>): SketchDiagnostic {
  if (result.ok) throw new Error("Expected failure");
  const diagnostic = result.diagnostics[0];
  if (diagnostic === undefined) throw new Error("Expected at least one diagnostic");
  return diagnostic;
}

describe("v2 dimension expression design facts", () => {
  it("round-trips a driving expression and keeps nominal as the snapshot", () => {
    const parsed = unwrap(parseSketchDefinitionV2(v2Definition({
      constraints: [dimensionWithExpression(lengthExpression("10"))],
    })));
    const dimension = parsed.constraints[0].dimension;
    expect(dimension?.driving).toBe(true);
    expect(dimension?.nominal).toEqual({ value: 10, unit: "mm", dimension: { length: 1 } });
    expect(dimension?.expression).toEqual({
      text: "10",
      parserVersion: 1,
      expectedDimension: { length: 1 },
      defaultUnit: "mm",
    });
    const reopened = unwrap(parseSketchDefinitionV2(JSON.parse(sketchCanonicalJson(parsed))));
    expect(reopened.constraints[0].dimension?.expression).toEqual(dimension?.expression);
  });

  it("changes the canonical design digest when only the expression text changes", () => {
    const left = unwrap(parseSketchDefinitionV2(v2Definition({
      constraints: [dimensionWithExpression(lengthExpression("10"))],
    })));
    const right = unwrap(parseSketchDefinitionV2(v2Definition({
      constraints: [dimensionWithExpression(lengthExpression("5*2"))],
    })));
    // Same evaluated nominal and subfamily; the design intent changed.
    expect(left.constraints[0].dimension?.nominal).toEqual(right.constraints[0].dimension?.nominal);
    expect(sketchCanonicalJson(left)).not.toBe(sketchCanonicalJson(right));
    expect(sketchContentDigest(left)).not.toBe(sketchContentDigest(right));
  });

  it("rejects an expression on a driven dimension", () => {
    const diagnostic = firstDiagnostic(parseSketchDefinitionV2(v2Definition({
      constraints: [dimensionWithExpression(lengthExpression(), { driving: false })],
    })));
    expect(diagnostic.code).toBe("sketch/invalid-dimension");
    expect(diagnostic.details?.reason).toBe("expressionRequiresDriving");
  });

  it("rejects AST/unknown expression keys, empty and over-limit text", () => {
    const ast = firstDiagnostic(parseSketchDefinitionV2(v2Definition({
      constraints: [dimensionWithExpression({ ...lengthExpression(), astJson: {} })],
    })));
    expect(ast.details?.reason).toBe("expressionShapeInvalid");
    expect(ast.details?.expressionCode).toBe("invalidField");

    const empty = firstDiagnostic(parseSketchDefinitionV2(v2Definition({
      constraints: [dimensionWithExpression(lengthExpression("  "))],
    })));
    expect(empty.details?.reason).toBe("expressionEmpty");

    const tooLong = firstDiagnostic(parseSketchDefinitionV2(v2Definition({
      constraints: [dimensionWithExpression(lengthExpression("1".repeat(1025)))],
    })));
    expect(tooLong.details?.reason).toBe("expressionLengthLimit");
    expect(tooLong.details?.expressionCode).toBe("lengthLimit");
  });

  it("rejects unknown parserVersion and missing/inconsistent metadata", () => {
    const unknownVersion = firstDiagnostic(parseSketchDefinitionV2(v2Definition({
      constraints: [dimensionWithExpression(lengthExpression("10", { parserVersion: 3 }))],
    })));
    expect(unknownVersion.details?.reason).toBe("expressionParserVersionUnsupported");
    expect(unknownVersion.details?.expressionCode).toBe("PARAMS_VERSION_UNSUPPORTED");

    const missingDimension = firstDiagnostic(parseSketchDefinitionV2(v2Definition({
      constraints: [dimensionWithExpression({
        text: "10", parserVersion: 1, defaultUnit: "mm",
      })],
    })));
    expect(missingDimension.details?.reason).toBe("expressionMetadataRequired");
    expect(missingDimension.details?.field).toBe("expectedDimension");

    const missingUnit = firstDiagnostic(parseSketchDefinitionV2(v2Definition({
      constraints: [dimensionWithExpression({
        text: "10", parserVersion: 1, expectedDimension: { length: 1 },
      })],
    })));
    expect(missingUnit.details?.reason).toBe("expressionMetadataRequired");
    expect(missingUnit.details?.field).toBe("defaultUnit");

    const wrongDimension = firstDiagnostic(parseSketchDefinitionV2(v2Definition({
      constraints: [dimensionWithExpression(lengthExpression("10", {
        expectedDimension: { angle: 1 }, defaultUnit: "deg",
      }))],
    })));
    expect(wrongDimension.details?.reason).toBe("expressionExpectedDimensionMismatch");

    const wrongUnit = firstDiagnostic(parseSketchDefinitionV2(v2Definition({
      constraints: [dimensionWithExpression(lengthExpression("10", { defaultUnit: "cm" }))],
    })));
    expect(wrongUnit.details?.reason).toBe("expressionDefaultUnitMismatch");
  });

  it("rejects a sourceHash that does not match the expression text", () => {
    const diagnostic = firstDiagnostic(parseSketchDefinitionV2(v2Definition({
      constraints: [dimensionWithExpression(lengthExpression("10", {
        sourceHash: `sha256:${"0".repeat(64)}`,
      }))],
    })));
    expect(diagnostic.code).toBe("sketch/invalid-dimension");
    expect(diagnostic.details?.reason).toBe("expressionSourceHashMismatch");
  });

  it("defines the frozen 11-subfamily expression metadata/type/domain map", () => {
    const specs = sketchModule.SKETCH_DIMENSION_EXPRESSION_SPECS;
    expect(Object.keys(specs)).toHaveLength(11);
    for (const subfamily of sketchModule.DIMENSION_SUBFAMILIES) {
      const spec = specs[subfamily];
      expect(spec.subfamily).toBe(subfamily);
      expect(spec.acceptedVariableTypes.length).toBeGreaterThan(0);
      if (subfamily === "angle") {
        expect(spec.dimension).toBe("angle");
        expect(spec.expectedDimension).toEqual({ angle: 1 });
        expect(spec.defaultUnit).toBe("deg");
        expect(spec.acceptedVariableTypes).toEqual(["angle", "number"]);
      } else if (subfamily === "conicRho") {
        expect(spec.dimension).toBe("ratio");
        expect(spec.expectedDimension).toEqual({});
        expect(spec.defaultUnit).toBe("unitless");
        expect(spec.acceptedVariableTypes).toEqual(["number"]);
      } else {
        expect(spec.dimension).toBe("length");
        expect(spec.expectedDimension).toEqual({ length: 1 });
        expect(spec.defaultUnit).toBe("mm");
        expect(spec.acceptedVariableTypes).toEqual(["length", "number"]);
      }
    }
  });

  it("does not leak the expression into the solver-neutral IR", () => {
    const definition = unwrap(parseSketchDefinitionV2(v2Definition({
      constraints: [dimensionWithExpression(lengthExpression("10"))],
    })));
    const ir = {
      irVersion: SOLVER_NEUTRAL_SKETCH_IR_VERSION,
      sketchRevision: 1,
      designHash: `sha256:${"a".repeat(64)}`,
      paramsVersion: 2,
      plane: planeFrame,
      unitSystem: { length: "mm", angle: "rad" },
      seed: 0,
      tolerances: { solverLengthTolerance: 1e-9, solverAngleTolerance: 1e-12 },
      iterationBudget: 1000,
      entities: definition.entities.map((entity) => ({
        id: entity.id,
        kind: entity.kind,
        params: entity.geometry,
        vertices: (entity.vertexIds ?? []).map((id) => ({
          id,
          role: definition.vertices.find((vertex) => vertex.id === id)?.role,
        })),
        construction: entity.class === "construction",
      })),
      constraints: definition.constraints.map((constraint) => ({
        id: constraint.id,
        kind: constraint.kind,
        bindings: constraint.bindings,
        dimension: {
          subfamily: constraint.dimension?.subfamily,
          nominal: constraint.dimension?.nominal,
          driving: constraint.dimension?.driving,
          ...(constraint.dimension?.branch === undefined ? {} : { branch: constraint.dimension.branch }),
        },
        origin: constraint.origin,
      })),
      draggedSet: [],
      initialParams: Object.fromEntries(definition.vertices.map((vertex) => [vertex.id, vertex.nominal])),
    };
    const parsed = unwrap(parseSolverNeutralSketchIR(ir));
    const dimension = parsed.constraints[0]?.dimension as unknown as Record<string, unknown> | undefined;
    expect(dimension).toEqual({
      subfamily: "horizontal",
      nominal: { value: 10, unit: "mm", dimension: { length: 1 } },
      driving: true,
    });
    expect(dimension?.expression).toBeUndefined();
  });
});
