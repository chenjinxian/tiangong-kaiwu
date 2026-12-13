/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * v1.90 sketch v2 public RPC contract (D-2026-12-08-06 / ADR-MAP-21; v1.90
 * SK-C13 additive `vertexAttachments`/`mergeVertices`, default off).
 *
 * Shared-only contract tests: method presence/version, strict request and
 * response parsing, unknown-key rejection, base-pin semantics, ordered batch
 * rules, idMap shape and legacy DTO compatibility. These tests do not wire
 * RPC/backend/web and do not claim a product write path.
 */

/* eslint-disable sort-imports, no-duplicate-imports -- value/type imports are grouped by contract source */
import { describe, expect, expectTypeOf, it } from "vitest";
import type {
  FeatureInstanceId,
  SketchEntityId,
  SketchId,
  SketchVertexId,
} from "../modeling/identity.js";
import { computeSketchRegionSignatureFromLoopRefs } from "../modeling/sketch-ir.js";
import type {
  SketchConstraintId,
  SketchDefinitionV2,
} from "../modeling/sketch-ir.js";
import { LubanFeatureRpcInterface } from "./LubanFeatureRpcInterface.js";
import type {
  FeatureOpResult,
  SketchDesignReadResultV2,
  SketchEditableEntityClass,
  SketchEditOpV2,
  SketchEditRequestV2,
  SketchEditResultV2,
  SketchEditSuccessV2,
  SketchFeatureOpResultV2,
  SketchOutputStateV1,
} from "./LubanFeatureRpcInterface.js";
import {
  checkSketchEditBasePinsV2,
  isSketchElementIdRef,
  makeSketchDesignReadUnavailable,
  parseSketchDesignReadResultV2,
  parseSketchEditRequestV2,
  SKETCH_EDIT_MAX_FIT_POINTS_V2,
  SKETCH_EDIT_MAX_MERGE_SOURCES_V2,
  SKETCH_EDIT_MAX_OPS_V2,
  SKETCH_EDIT_MAX_VERTEX_ATTACHMENTS_V2,
  SKETCH_V2_OUTPUT_UNAVAILABLE_REASONS,
  parseSketchV2OutputReadResultV1,
  validateFeatureOpSketchResultV2,
  validateSketchDesignReadResultV2,
  validateSketchEditRequestV2,
  validateSketchEditResultV2,
  validateSketchV2OutputReadResultV1,
  type RpcV2ValidationResult,
} from "./v2-fields.js";

// ---------------------------------------------------------------------------
// Canonical fixtures
// ---------------------------------------------------------------------------

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, "0")}`;

const sketchId = cid(1) as SketchId;
const entityId = cid(2) as SketchEntityId;
const startVertexId = cid(3) as SketchVertexId;
const endVertexId = cid(4) as SketchVertexId;
const constraintId = cid(5) as SketchConstraintId;
const featureInstanceId = cid(6) as FeatureInstanceId;
const planeId = cid(7);
const designHash = `sha256:${"a".repeat(64)}`;
const baseJournalSeq = 41;

const planeFrame = {
  origin: { x: 0, y: 0, z: 0 },
  xAxis: { x: 1, y: 0, z: 0 },
  yAxis: { x: 0, y: 1, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
};

function definitionPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    sketchId,
    paramsVersion: 2,
    plane: {
      ref: {
        refVersion: 2,
        kind: "plane",
        scope: {
          documentRef: { documentToken: "doc-token-1" },
          workspaceRef: { workspaceId: "workspace-1", kind: "partStudio" },
          versionRef: { kind: "pinned", changesetId: "changeset-1" },
          configContext: { mode: "default" },
        },
        planeId,
      },
      resolvedFrame: planeFrame,
    },
    unitSystem: { length: "mm", angle: "rad" },
    entities: [
      {
        id: entityId,
        kind: "line",
        class: "normal",
        origin: "user",
        vertexIds: [startVertexId, endVertexId],
        geometry: { kind: "line", start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
      },
    ],
    vertices: [
      {
        id: startVertexId,
        ownerEntityId: entityId,
        role: "start",
        nominal: { x: 0, y: 0 },
        nominalSource: "user",
      },
      {
        id: endVertexId,
        ownerEntityId: entityId,
        role: "end",
        nominal: { x: 10, y: 0 },
        nominalSource: "user",
      },
    ],
    constraints: [],
    externalRefs: [],
    origin: { featureInstanceId },
    ...overrides,
  };
}

function readResultPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: "v2",
    sketchId,
    paramsVersion: 2,
    sketchRevision: 3,
    designHash,
    journalSeq: baseJournalSeq,
    definition: definitionPayload(),
    ...overrides,
  };
}

function createLineOp(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: "createEntity",
    opId: "op-1",
    draftKey: "draft-line-1",
    entityClass: "normal",
    geometry: { kind: "line", start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
    ...overrides,
  };
}

function editRequestPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    requestVersion: 2,
    sketchId,
    baseRevision: 3,
    baseDesignHash: designHash,
    baseJournalSeq,
    ops: [createLineOp()],
    ...overrides,
  };
}

function editSuccessPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    ok: true,
    sketchId,
    sketchRevision: 4,
    designHash: `sha256:${"b".repeat(64)}`,
    journalSeq: baseJournalSeq + 1,
    idMap: [
      { draftKey: "draft-line-1", stableId: cid(20), kind: "entity" },
      { draftKey: "draft-vertex-1", stableId: cid(21), kind: "vertex" },
    ],
    ...overrides,
  };
}

function expectCode(
  result: RpcV2ValidationResult<unknown>,
  code: string,
): void {
  expect(result.ok).toBe(false);
  expect(result.code).toBe(code);
  expect(result.value).toBeUndefined();
  expect(result.diagnostics.length).toBeGreaterThan(0);
  expect(result.diagnostics[0]?.code).toBe(code);
  expect(result.diagnostics[0]?.path.length).toBeGreaterThan(0);
}

// ---------------------------------------------------------------------------
// Version / method surface
// ---------------------------------------------------------------------------

describe("v1.90 sketch v2 RPC surface (1.89 slice + 1.90 SK-C13 additive)", () => {
  it("bumps the Feature RPC interfaceVersion to 1.94.0", () => {
    expect(LubanFeatureRpcInterface.interfaceName).toBe("LubanFeatureRpcInterface");
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.94.0");
  });

  it("adds exactly getSketchDesign/applySketchEdit on the prototype", () => {
    expect(typeof LubanFeatureRpcInterface.prototype.getSketchDesign).toBe("function");
    expect(typeof LubanFeatureRpcInterface.prototype.applySketchEdit).toBe("function");
  });

  it("keeps the legacy read/write methods unchanged", () => {
    expect(typeof LubanFeatureRpcInterface.prototype.getSketch).toBe("function");
    expect(typeof LubanFeatureRpcInterface.prototype.listSketches).toBe("function");
    expect(typeof LubanFeatureRpcInterface.prototype.applyFeatureOp).toBe("function");
    expect(typeof LubanFeatureRpcInterface.prototype.applyFeatureOps).toBe("function");
  });

  it("exposes typed DTO shapes (compile-time)", () => {
    expectTypeOf<SketchEditRequestV2["requestVersion"]>().toEqualTypeOf<2>();
    expectTypeOf<SketchEditRequestV2["sketchId"]>().toEqualTypeOf<SketchId>();
    expectTypeOf<SketchDesignReadResultV2["kind"]>().toEqualTypeOf<"v2" | "unavailable">();
    expectTypeOf<SketchEditResultV2["ok"]>().toEqualTypeOf<boolean>();
    expectTypeOf<SketchFeatureOpResultV2["sketchRevision"]>().toEqualTypeOf<number>();
    // v1.93 additive outputState：可选、严格三分支判别联合（compile-time）。
    expectTypeOf<SketchEditSuccessV2["outputState"]>()
      .toEqualTypeOf<SketchOutputStateV1 | undefined>();
    expectTypeOf<SketchOutputStateV1["state"]>()
      .toEqualTypeOf<"produced" | "failed" | "disabled">();
    // v1.94 additive updateEntity.entityClass：编译期即排除 annotation/reference，
    // 只允许 normal|construction（与严格 parser 的运行时允许集一致）。
    expectTypeOf<SketchEditableEntityClass>().toEqualTypeOf<"normal" | "construction">();
    expectTypeOf<Extract<SketchEditOpV2, { kind: "updateEntity" }>["entityClass"]>()
      .toEqualTypeOf<SketchEditableEntityClass | undefined>();
    // Legacy FeatureOpResult remains constructible without `sketch`.
    expectTypeOf<FeatureOpResult>().toExtend<{ ok: boolean }>();
    const legacy: FeatureOpResult = { ok: true, featureId: "f-1" };
    expect(legacy.ok).toBe(true);
  });

  it("exports a finite batch cap (no unbounded payloads)", () => {
    expect(Number.isInteger(SKETCH_EDIT_MAX_OPS_V2)).toBe(true);
    expect(SKETCH_EDIT_MAX_OPS_V2).toBeGreaterThan(0);
    expect(SKETCH_EDIT_MAX_OPS_V2).toBeLessThanOrEqual(1000);
  });
});

// ---------------------------------------------------------------------------
// Strict applySketchEdit request
// ---------------------------------------------------------------------------

describe("applySketchEdit request (strict v2)", () => {
  it("accepts a canonical ordered batch and returns a sanitized DTO", () => {
    const result = validateSketchEditRequestV2(editRequestPayload());
    expect(result.ok).toBe(true);
    expect(result.value?.sketchId).toBe(sketchId);
    expect(result.value?.ops).toHaveLength(1);

    const parsed = parseSketchEditRequestV2(editRequestPayload());
    expect(parsed.baseRevision).toBe(3);
    expect(parsed.baseDesignHash).toBe(designHash);
    expect(parsed.baseJournalSeq).toBe(baseJournalSeq);
    expect(parsed.ops[0]?.kind).toBe("createEntity");
  });

  it("rejects unknown keys at every level (own-data strict)", () => {
    expectCode(
      validateSketchEditRequestV2({ ...editRequestPayload(), extra: true }),
      "rpc-v2/unknown-key",
    );
    const opWithExtra = editRequestPayload({ ops: [createLineOp({ extra: 1 })] });
    expectCode(validateSketchEditRequestV2(opWithExtra), "rpc-v2/unknown-key");
    const geometryExtra = editRequestPayload({
      ops: [createLineOp({ geometry: { kind: "line", start: { x: 0, y: 0 }, end: { x: 1, y: 0 }, solved: {} } })],
    });
    const geometryResult = validateSketchEditRequestV2(geometryExtra);
    expect(geometryResult.ok).toBe(false);
    expect(geometryResult.code).toBe("rpc-v2/invalid-sketch-edit-op");
  });

  it("rejects non-plain objects, accessors and prototype pollution keys", () => {
    class NotPlain {
      public requestVersion = 2;
    }
    expectCode(validateSketchEditRequestV2(new NotPlain()), "rpc-v2/invalid-envelope");

    const withAccessor = editRequestPayload();
    Object.defineProperty(withAccessor, "sketchId", {
      enumerable: true,
      get: () => sketchId,
    });
    expectCode(validateSketchEditRequestV2(withAccessor), "rpc-v2/invalid-envelope");

    const polluted = editRequestPayload();
    Object.defineProperty(polluted, "__proto__", {
      value: { polluted: true },
      enumerable: true,
      configurable: true,
    });
    expectCode(validateSketchEditRequestV2(polluted), "rpc-v2/unknown-key");
  });

  it("rejects unsupported request versions, missing pins and non-canonical IDs", () => {
    expectCode(
      validateSketchEditRequestV2({ ...editRequestPayload(), requestVersion: 3 }),
      "rpc-v2/invalid-envelope",
    );
    expectCode(
      validateSketchEditRequestV2({ ...editRequestPayload(), sketchId: "sketch-1" }),
      "rpc-v2/invalid-id",
    );
    expectCode(
      validateSketchEditRequestV2({ ...editRequestPayload(), baseRevision: -1 }),
      "rpc-v2/invalid-sketch-revision",
    );
    expectCode(
      validateSketchEditRequestV2({ ...editRequestPayload(), baseRevision: 1.5 }),
      "rpc-v2/invalid-sketch-revision",
    );
    expectCode(
      validateSketchEditRequestV2({ ...editRequestPayload(), baseDesignHash: "abc123" }),
      "rpc-v2/invalid-design-hash",
    );
    expectCode(
      validateSketchEditRequestV2({ ...editRequestPayload(), baseJournalSeq: -1 }),
      "rpc-v2/invalid-journal-seq",
    );
    expectCode(
      validateSketchEditRequestV2({ ...editRequestPayload(), ops: [] }),
      "rpc-v2/invalid-envelope",
    );
    expectCode(
      validateSketchEditRequestV2({ ...editRequestPayload(), ops: Array.from({ length: SKETCH_EDIT_MAX_OPS_V2 + 1 }, () => createLineOp()) }),
      "rpc-v2/invalid-envelope",
    );
  });

  it("rejects duplicate opIds and duplicate draftKeys", () => {
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [createLineOp(), createLineOp({ draftKey: "draft-line-2" })],
      }),
      "rpc-v2/duplicate-op-id",
    );
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [
          createLineOp(),
          createLineOp({ opId: "op-2" }),
        ],
      }),
      "rpc-v2/duplicate-draft-key",
    );
  });

  it("enforces ordered draft resolution (earlier createEntity only)", () => {
    const constraint = {
      kind: "createConstraint",
      opId: "op-2",
      draftKey: "draft-c-1",
      constraintKind: "parallel",
      bindings: [
        { ref: { kind: "draftEntity", draftKey: "draft-line-1" }, role: "a" },
        { ref: { kind: "draftEntity", draftKey: "draft-line-later" }, role: "b" },
      ],
    };
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [createLineOp(), constraint, createLineOp({ opId: "op-3", draftKey: "draft-line-later" })],
      }),
      "rpc-v2/unknown-draft-ref",
    );
    // Same batch, target created earlier: accepted.
    expect(validateSketchEditRequestV2({
      ...editRequestPayload(),
      ops: [
        createLineOp(),
        createLineOp({ opId: "op-2", draftKey: "draft-line-later" }),
        { ...constraint, opId: "op-3", bindings: [
          { ref: { kind: "draftEntity", draftKey: "draft-line-1" }, role: "a" },
          { ref: { kind: "draftEntity", draftKey: "draft-line-later" }, role: "b" },
        ] },
      ],
    }).ok).toBe(true);
  });

  it("accepts stable-ID constraint bindings and dimension updates", () => {
    const result = validateSketchEditRequestV2({
      ...editRequestPayload(),
      ops: [
        {
          kind: "createConstraint",
          opId: "op-2",
          draftKey: "draft-dim-1",
          constraintKind: "dimension",
          bindings: [
            { ref: { kind: "vertex", entityId, vertexId: startVertexId, role: "start" }, role: "from" },
            { ref: { kind: "vertex", entityId, vertexId: endVertexId, role: "end" }, role: "to" },
          ],
          dimension: {
            subfamily: "horizontal",
            driving: true,
            nominal: { value: 10, unit: "mm", dimension: { length: 1 } },
          },
        },
        {
          kind: "updateConstraintDimension",
          opId: "op-3",
          constraintId,
          nominal: { value: 12, unit: "mm", dimension: { length: 1 } },
          driving: false,
        },
        { kind: "deleteConstraint", opId: "op-4", constraintId },
        { kind: "updateEntity", opId: "op-5", entityId, geometry: { kind: "line", start: { x: 0, y: 0 }, end: { x: 12, y: 0 } } },
        { kind: "deleteEntity", opId: "op-6", entityId },
      ],
    });
    expect(result.ok).toBe(true);
    expect(result.value?.ops).toHaveLength(5);
  });

  // v1.94 S4c-1 additive: optional updateEntity.entityClass (default off).
  function updateOp(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      kind: "updateEntity",
      opId: "op-class-1",
      entityId,
      geometry: { kind: "line", start: { x: 0, y: 0 }, end: { x: 12, y: 0 } },
      ...overrides,
    };
  }

  it("accepts updateEntity.entityClass normal/construction or absence and round-trips it", () => {
    for (const entityClass of ["normal", "construction"] as const) {
      const result = validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [updateOp({ entityClass })],
      });
      expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
      expect(result.value?.ops[0]).toMatchObject({ kind: "updateEntity", entityClass });

      // The sanitized DTO survives a JSON wire round-trip byte-for-byte.
      const parsed = parseSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [updateOp({ entityClass })],
      });
      expect(parseSketchEditRequestV2(JSON.parse(JSON.stringify(parsed)))).toEqual(parsed);
    }

    // Absence = class unchanged; the parser does not synthesize a default.
    const absent = validateSketchEditRequestV2({
      ...editRequestPayload(),
      ops: [updateOp()],
    });
    expect(absent.ok).toBe(true);
    expect(absent.value?.ops[0]).not.toHaveProperty("entityClass");
  });

  it("rejects updateEntity.entityClass outside normal/construction at .entityClass with no success DTO", () => {
    // The same op without entityClass is otherwise valid, so only the rejected
    // class causes the failure.
    expect(validateSketchEditRequestV2({
      ...editRequestPayload(),
      ops: [updateOp()],
    }).ok).toBe(true);

    for (const entityClass of ["annotation", "reference", "Normal", "CONSTRUCTION", "", null, 1, {}]) {
      const result = validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [updateOp({ entityClass })],
      });
      expectCode(result, "rpc-v2/invalid-sketch-edit-op");
      // Zero-write: no sanitized request/success DTO and no partial op.
      expect(result.value).toBeUndefined();
      expect(result.diagnostics[0]?.path).toBe("sketchEditRequest.ops[0].entityClass");
      expect(() => parseSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [updateOp({ entityClass })],
      })).toThrow(/entityClass must be normal or construction/);
    }

    // geometry stays required even for a class-only update.
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [{
          kind: "updateEntity",
          opId: "op-class-1",
          entityId,
          entityClass: "construction",
        }],
      }),
      "rpc-v2/invalid-envelope",
    );

    // Response-side failure envelopes are not touched by this slice (no new
    // response field); the generic `applySketchEdit result (strict v2)` tests
    // already pin the no-revision/no-idMap failure shape, so no
    // entityClass-specific response case is forced here.
  });

  it("rejects entity kinds outside the approved first slice", () => {
    const bezier = createLineOp({
      geometry: {
        kind: "bezier",
        controlPoints: [{ x: 0, y: 0 }, { x: 5, y: 5 }, { x: 10, y: 0 }],
      },
    });
    expectCode(
      validateSketchEditRequestV2({ ...editRequestPayload(), ops: [bezier] }),
      "rpc-v2/unsupported-entity-kind",
    );
  });

  it("accepts the additive SK-C13 conic kind in the writable whitelist", () => {
    const conic = createLineOp({
      geometry: {
        kind: "conic",
        start: { x: 0, y: 0 },
        end: { x: 10, y: 0 },
        control: { x: 5, y: 5 },
        rho: 0.5,
      },
    });
    const result = validateSketchEditRequestV2({ ...editRequestPayload(), ops: [conic] });
    expect(result.ok).toBe(true);

    for (const rho of [0, 1, 2.9]) {
      expectCode(
        validateSketchEditRequestV2({
          ...editRequestPayload(),
          ops: [
            createLineOp({
              geometry: {
                kind: "conic",
                start: { x: 0, y: 0 },
                end: { x: 10, y: 0 },
                control: { x: 5, y: 5 },
                rho,
              },
            }),
          ],
        }),
        "rpc-v2/invalid-sketch-edit-op",
      );
    }
  });

  it("accepts a normal createConstraint shape for the paired solver gate", () => {
    const createSpline = createLineOp({
      opId: "op-0",
      draftKey: "draft-spline-1",
      geometry: {
        kind: "fitSpline",
        points: [
          { x: 0, y: 0 },
          { x: 5, y: 2 },
          { x: 10, y: 0 },
        ],
        closed: false,
      },
    });
    const normalOp = {
      kind: "createConstraint",
      opId: "op-normal-1",
      draftKey: "draft-normal-1",
      constraintKind: "normal",
      bindings: [
        { ref: { kind: "entity", entityId }, role: "target" },
        { ref: { kind: "draftEntity", draftKey: "draft-spline-1" }, role: "target" },
      ],
    };
    expect(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [createSpline, normalOp],
      }).ok,
    ).toBe(true);

    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [createSpline, { ...normalOp, continuity: "G1" }],
      }),
      "rpc-v2/invalid-sketch-edit-op",
    );
  });

  it("accepts the additive conicRho dimension shape and rejects non-ratio/range values", () => {
    const rhoOp = (nominal: Record<string, unknown>): Record<string, unknown> => ({
      kind: "createConstraint",
      opId: "op-rho-1",
      draftKey: "draft-rho-1",
      constraintKind: "dimension",
      bindings: [{ ref: { kind: "entity", entityId }, role: "rho" }],
      dimension: { subfamily: "conicRho", driving: true, nominal },
    });
    expect(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [rhoOp({ value: 0.3, unit: "unitless", dimension: {} })],
      }).ok,
    ).toBe(true);

    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [rhoOp({ value: 0.3, unit: "mm", dimension: { length: 1 } })],
      }),
      "rpc-v2/invalid-sketch-edit-op",
    );
    for (const value of [0, 1, 2.9, -0.5]) {
      expectCode(
        validateSketchEditRequestV2({
          ...editRequestPayload(),
          ops: [rhoOp({ value, unit: "unitless", dimension: {} })],
        }),
        "rpc-v2/invalid-sketch-edit-op",
      );
    }
    const vertexBound = {
      ...rhoOp({ value: 0.3, unit: "unitless", dimension: {} }),
      bindings: [{
        ref: { kind: "vertex", entityId, vertexId: cid(21), role: "start" },
        role: "rho",
      }],
    };
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [vertexBound],
      }),
      "rpc-v2/invalid-sketch-edit-op",
    );
  });

  it("rejects unbounded fit-spline geometry payloads", () => {
    const points = Array.from(
      { length: SKETCH_EDIT_MAX_FIT_POINTS_V2 + 1 },
      (_, index) => ({ x: index, y: 0 }),
    );
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [createLineOp({ geometry: { kind: "fitSpline", points, closed: false } })],
      }),
      "rpc-v2/invalid-sketch-edit-op",
    );
  });

  it("rejects solved fields, external refs and invalid dimensions", () => {
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [{ ...createLineOp(), solved: { x: 0 } }],
      }),
      "rpc-v2/unknown-key",
    );
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [{
          kind: "createConstraint",
          opId: "op-2",
          draftKey: "draft-c-1",
          constraintKind: "dimension",
          bindings: [{ ref: { kind: "origin" }, role: "a" }],
          dimension: { subfamily: "horizontal", driving: true, nominal: { value: 1, unit: "mm", dimension: { length: 1 } } },
        }],
      }),
      "rpc-v2/invalid-sketch-edit-op",
    );
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [{
          kind: "createConstraint",
          opId: "op-2",
          draftKey: "draft-c-1",
          constraintKind: "parallel",
          bindings: [
            { ref: { kind: "entity", entityId }, role: "a" },
            { ref: { kind: "entity", entityId }, role: "b", externalRefId: 1 },
          ],
        }],
      }),
      "rpc-v2/unknown-key",
    );
  });
});

// ---------------------------------------------------------------------------
// Base pins
// ---------------------------------------------------------------------------

describe("SK-C13 additive vertex attachments / mergeVertices (default off)", () => {
  function conicOp(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      kind: "createEntity",
      opId: "op-conic-1",
      draftKey: "draft-conic-1",
      entityClass: "normal",
      geometry: {
        kind: "conic",
        start: { x: 0, y: 0 },
        end: { x: 10, y: 0 },
        control: { x: 5, y: 5 },
        rho: 0.5,
      },
      ...overrides,
    };
  }

  function mergeOp(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      kind: "mergeVertices",
      opId: "op-merge-1",
      survivingVertexId: startVertexId,
      sourceVertexIds: [endVertexId],
      ...overrides,
    };
  }

  it("accepts stable and earlier-draft attachment targets and round-trips the sanitized DTO", () => {
    const op = conicOp({
      vertexAttachments: [
        {
          role: "start",
          target: { kind: "draftVertex", draftKey: "draft-line-1", role: "start" },
        },
        {
          role: "end",
          target: { kind: "vertex", entityId, vertexId: endVertexId, role: "end" },
        },
      ],
    });
    const first = parseSketchEditRequestV2({
      ...editRequestPayload(),
      ops: [createLineOp(), op],
    });
    expect(first.ops).toHaveLength(2);
    const parsedOp = first.ops[1];
    expect(parsedOp?.kind).toBe("createEntity");
    if (parsedOp?.kind !== "createEntity") return;
    expect(parsedOp.vertexAttachments).toEqual([
      {
        role: "start",
        target: { kind: "draftVertex", draftKey: "draft-line-1", role: "start" },
      },
      {
        role: "end",
        target: { kind: "vertex", entityId, vertexId: endVertexId, role: "end" },
      },
    ]);
    // The sanitized DTO parses again byte-for-byte (plain own data only).
    expect(parseSketchEditRequestV2({
      ...editRequestPayload(),
      ops: [createLineOp(), parsedOp],
    })).toEqual(first);
  });

  it("rejects duplicate/unknown attachment roles, unknown drafts and unbounded lists", () => {
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [createLineOp(), conicOp({
          vertexAttachments: [
            { role: "start", target: { kind: "draftVertex", draftKey: "draft-line-1", role: "start" } },
            { role: "start", target: { kind: "draftVertex", draftKey: "draft-line-1", role: "end" } },
          ],
        })],
      }),
      "rpc-v2/invalid-sketch-edit-op",
    );
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [createLineOp(), conicOp({
          vertexAttachments: [
            { role: "center", target: { kind: "draftVertex", draftKey: "draft-line-1", role: "start" } },
          ],
        })],
      }),
      "rpc-v2/invalid-sketch-edit-op",
    );
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [createLineOp(), conicOp({
          vertexAttachments: [
            { role: "start", target: { kind: "draftVertex", draftKey: "draft-later", role: "start" } },
          ],
        })],
      }),
      "rpc-v2/unknown-draft-ref",
    );
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [conicOp({
          vertexAttachments: [
            { role: "start", target: { kind: "draftVertex", draftKey: "draft-conic-1", role: "start" } },
          ],
        })],
      }),
      "rpc-v2/unknown-draft-ref",
    );
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [createLineOp(), conicOp({
          vertexAttachments: [
            { role: "start", target: { kind: "vertex", entityId, vertexId: startVertexId, role: "start" }, extra: true },
          ],
        })],
      }),
      "rpc-v2/unknown-key",
    );
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [createLineOp(), conicOp({
          vertexAttachments: Array.from(
            { length: SKETCH_EDIT_MAX_VERTEX_ATTACHMENTS_V2 + 1 },
            () => ({ role: "start", target: { kind: "draftVertex", draftKey: "draft-line-1", role: "start" } }),
          ),
        })],
      }),
      "rpc-v2/invalid-sketch-edit-op",
    );
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [createLineOp(), conicOp({ vertexAttachments: [] })],
      }),
      "rpc-v2/invalid-sketch-edit-op",
    );
  });

  it("accepts mergeVertices with unique existing sources", () => {
    const result = validateSketchEditRequestV2({
      ...editRequestPayload(),
      ops: [mergeOp()],
    });
    expect(result.ok).toBe(true);
    expect(result.value?.ops[0]).toEqual({
      kind: "mergeVertices",
      opId: "op-merge-1",
      survivingVertexId: startVertexId,
      sourceVertexIds: [endVertexId],
    });
  });

  it("rejects empty, duplicate, survivor-source and unbounded merge sources", () => {
    for (const sourceVertexIds of [[], [endVertexId, endVertexId], [startVertexId]]) {
      expectCode(
        validateSketchEditRequestV2({
          ...editRequestPayload(),
          ops: [mergeOp({ sourceVertexIds })],
        }),
        "rpc-v2/invalid-sketch-edit-op",
      );
    }
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [mergeOp({
          sourceVertexIds: Array.from(
            { length: SKETCH_EDIT_MAX_MERGE_SOURCES_V2 + 1 },
            (_, index) => cid(100 + index),
          ),
        })],
      }),
      "rpc-v2/invalid-sketch-edit-op",
    );
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [mergeOp({ sourceVertexIds: ["not-an-lbid"] })],
      }),
      "rpc-v2/invalid-id",
    );
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [{ ...mergeOp(), unknown: true }],
      }),
      "rpc-v2/unknown-key",
    );
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [mergeOp({ opId: "op-1" }), createLineOp()],
      }),
      "rpc-v2/duplicate-op-id",
    );
  });

  it("keeps the attachment caps exported and finite", () => {
    expect(SKETCH_EDIT_MAX_VERTEX_ATTACHMENTS_V2).toBe(32);
    expect(SKETCH_EDIT_MAX_MERGE_SOURCES_V2).toBe(256);
  });
});

describe("SK-C13 additive transferVertexLineage (default off)", () => {
  function transferOp(overrides: Record<string, unknown> = {}): Record<string, unknown> {
    return {
      kind: "transferVertexLineage",
      opId: "op-transfer-1",
      vertexId: startVertexId,
      newOwnerEntityId: entityId,
      ...overrides,
    };
  }

  it("accepts a canonical transfer op and round-trips the sanitized DTO", () => {
    const first = parseSketchEditRequestV2({
      ...editRequestPayload(),
      ops: [transferOp()],
    });
    expect(first.ops).toHaveLength(1);
    expect(first.ops[0]).toEqual({
      kind: "transferVertexLineage",
      opId: "op-transfer-1",
      vertexId: startVertexId,
      newOwnerEntityId: entityId,
    });
    // The sanitized DTO parses again byte-for-byte (plain own data only).
    expect(parseSketchEditRequestV2({
      ...editRequestPayload(),
      ops: [first.ops[0]],
    })).toEqual(first);
  });

  it("rejects missing fields, unknown keys, invalid IDs and duplicate opIds", () => {
    const missingVertexId = transferOp();
    delete missingVertexId.vertexId;
    expectCode(
      validateSketchEditRequestV2({ ...editRequestPayload(), ops: [missingVertexId] }),
      "rpc-v2/invalid-id",
    );

    const missingOwner = transferOp();
    delete missingOwner.newOwnerEntityId;
    expectCode(
      validateSketchEditRequestV2({ ...editRequestPayload(), ops: [missingOwner] }),
      "rpc-v2/invalid-id",
    );

    const missingOpId = transferOp();
    delete missingOpId.opId;
    expectCode(
      validateSketchEditRequestV2({ ...editRequestPayload(), ops: [missingOpId] }),
      "rpc-v2/invalid-envelope",
    );

    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [transferOp({ extra: true })],
      }),
      "rpc-v2/unknown-key",
    );
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [transferOp({ vertexId: "not-an-lbid" })],
      }),
      "rpc-v2/invalid-id",
    );
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [transferOp({ newOwnerEntityId: "not-an-lbid" })],
      }),
      "rpc-v2/invalid-id",
    );
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [transferOp({ opId: "op-1" }), createLineOp()],
      }),
      "rpc-v2/duplicate-op-id",
    );
  });
});

describe("sketch v2 base pins", () => {
  const pins = { baseRevision: 3, baseDesignHash: designHash, baseJournalSeq };

  it("accepts exact pins and rejects each stale dimension", () => {
    expect(checkSketchEditBasePinsV2(pins, {
      sketchRevision: 3,
      designHash,
      journalSeq: baseJournalSeq,
    })).toEqual({ ok: true });

    expect(checkSketchEditBasePinsV2(pins, {
      sketchRevision: 4,
      designHash,
      journalSeq: baseJournalSeq,
    })).toMatchObject({ ok: false, code: "sketch/base-stale", pin: "revision" });

    expect(checkSketchEditBasePinsV2(pins, {
      sketchRevision: 3,
      designHash: `sha256:${"c".repeat(64)}`,
      journalSeq: baseJournalSeq,
    })).toMatchObject({ ok: false, code: "sketch/base-stale", pin: "designHash" });

    expect(checkSketchEditBasePinsV2(pins, {
      sketchRevision: 3,
      designHash,
      journalSeq: baseJournalSeq + 1,
    })).toMatchObject({ ok: false, code: "sketch/base-stale", pin: "journalSeq" });
  });

  it("does not resurrect an old base after an undo-like head advance", () => {
    expect(checkSketchEditBasePinsV2(
      { baseRevision: 3, baseDesignHash: designHash, baseJournalSeq },
      { sketchRevision: 3, designHash, journalSeq: baseJournalSeq + 2 },
    )).toMatchObject({ ok: false, pin: "journalSeq" });
  });
});

// ---------------------------------------------------------------------------
// getSketchDesign response
// ---------------------------------------------------------------------------

describe("getSketchDesign response (strict v2)", () => {
  it("accepts a v2 design envelope and parses SketchDefinitionV2", () => {
    const result = validateSketchDesignReadResultV2(readResultPayload());
    expect(result.ok).toBe(true);
    const value = result.value as SketchDesignReadResultV2 & { kind: "v2" };
    expect(value.kind).toBe("v2");
    expect(value.paramsVersion).toBe(2);
    expect(value.sketchRevision).toBe(3);
    expect(value.journalSeq).toBe(baseJournalSeq);
    expectTypeOf(value.definition).toEqualTypeOf<SketchDefinitionV2>();
    expect(value.definition.entities).toHaveLength(1);
  });

  it("accepts the unavailable branch without a definition", () => {
    expect(validateSketchDesignReadResultV2({
      kind: "unavailable",
      sketchId,
      code: "sketch/not-v2",
    })).toMatchObject({ ok: true, value: { kind: "unavailable", code: "sketch/not-v2" } });
  });

  it("unavailable: accepts exactly one identity (canonical sketchId or BIS element id)", () => {
    const canonical = validateSketchDesignReadResultV2({
      kind: "unavailable",
      sketchId,
      code: "sketch/not-v2",
    });
    expect(canonical).toMatchObject({ ok: true, value: { kind: "unavailable", sketchId, code: "sketch/not-v2" } });
    expect(canonical.value).not.toHaveProperty("sketchElementId");

    for (const sketchElementId of ["0x16", "0x20000000042", "0x1234567890abcdef"]) {
      const byElement = validateSketchDesignReadResultV2({
        kind: "unavailable",
        sketchElementId,
        code: "sketch/not-v2",
      });
      expect(byElement, sketchElementId).toMatchObject({
        ok: true,
        value: { kind: "unavailable", sketchElementId, code: "sketch/not-v2" },
      });
      expect(byElement.value).not.toHaveProperty("sketchId");
    }

    expect(isSketchElementIdRef("0x16")).toBe(true);
    expect(isSketchElementIdRef("0x20000000042")).toBe(true);
    for (const bad of [`lbid_${"a".repeat(32)}`, "0X16", "0x", "0xG1", "0x16 ", "16", 16, null])
      expect(isSketchElementIdRef(bad), String(bad)).toBe(false);
  });

  it("unavailable: rejects both or neither identity", () => {
    for (const raw of [
      { kind: "unavailable", code: "sketch/not-v2" },
      { kind: "unavailable", sketchId, sketchElementId: "0x16", code: "sketch/not-v2" },
    ]) {
      expectCode(
        validateSketchDesignReadResultV2(raw),
        "rpc-v2/invalid-id",
      );
    }
  });

  it("unavailable: rejects non-canonical sketchId and non-BIS sketchElementId", () => {
    for (const bad of ["0x16", "lbid_ABCDEF", `lbid_${"a".repeat(31)}`, "sketch-1"])
      expectCode(
        validateSketchDesignReadResultV2({
          kind: "unavailable",
          sketchId: bad,
          code: "sketch/not-v2",
        }),
        "rpc-v2/invalid-id",
      );
    for (const bad of ["sketch-1", "0X16", "0x", "0xG1", `0x${"a".repeat(17)}`, ""])
      expectCode(
        validateSketchDesignReadResultV2({
          kind: "unavailable",
          sketchElementId: bad,
          code: "sketch/not-v2",
        }),
        "rpc-v2/invalid-id",
      );
  });

  it("unavailable: strict unknown keys/codes/diagnostics still fail closed", () => {
    expectCode(
      validateSketchDesignReadResultV2({
        kind: "unavailable",
        sketchElementId: "0x16",
        code: "sketch/not-v2",
        extra: 1,
      }),
      "rpc-v2/unknown-key",
    );
    expectCode(
      validateSketchDesignReadResultV2({
        kind: "unavailable",
        sketchElementId: "0x16",
        code: "sketch/not-a-code",
      }),
      "rpc-v2/invalid-sketch-result",
    );
  });

  it("makeSketchDesignReadUnavailable builds only shape-legal envelopes", () => {
    expect(makeSketchDesignReadUnavailable({ sketchId, code: "sketch/not-v2" }))
      .toEqual({ kind: "unavailable", sketchId, code: "sketch/not-v2" });
    expect(makeSketchDesignReadUnavailable({ sketchElementId: "0x16", code: "sketch/not-v2" }))
      .toEqual({ kind: "unavailable", sketchElementId: "0x16", code: "sketch/not-v2" });
    expect(() => makeSketchDesignReadUnavailable({ code: "sketch/not-v2" })).toThrow();
    expect(() => makeSketchDesignReadUnavailable({
      sketchId,
      sketchElementId: "0x16",
      code: "sketch/not-v2",
    })).toThrow();
    expect(() => makeSketchDesignReadUnavailable({
      sketchElementId: "sketch-1",
      code: "sketch/not-v2",
    })).toThrow();
    expect(() => makeSketchDesignReadUnavailable({
      sketchId: "0x16",
      code: "sketch/not-v2",
    })).toThrow();
  });

  it("rejects unknown keys, bad hashes, sketchId mismatch and malformed definitions", () => {
    expectCode(
      validateSketchDesignReadResultV2({ ...readResultPayload(), extra: 1 }),
      "rpc-v2/unknown-key",
    );
    expectCode(
      validateSketchDesignReadResultV2({ ...readResultPayload(), designHash: "abc" }),
      "rpc-v2/invalid-design-hash",
    );
    expectCode(
      validateSketchDesignReadResultV2({ ...readResultPayload(), sketchRevision: -1 }),
      "rpc-v2/invalid-sketch-revision",
    );
    expectCode(
      validateSketchDesignReadResultV2({ ...readResultPayload(), journalSeq: 1.5 }),
      "rpc-v2/invalid-journal-seq",
    );
    expectCode(
      validateSketchDesignReadResultV2({
        ...readResultPayload(),
        definition: definitionPayload({ sketchId: cid(99) }),
      }),
      "rpc-v2/sketch-id-mismatch",
    );
    expectCode(
      validateSketchDesignReadResultV2({
        ...readResultPayload(),
        definition: definitionPayload({ solved: { entities: [] } }),
      }),
      "rpc-v2/invalid-sketch-definition",
    );
    expectCode(
      validateSketchDesignReadResultV2({
        kind: "unavailable",
        sketchId,
        code: "sketch/not-a-code",
      }),
      "rpc-v2/invalid-sketch-result",
    );
  });

  it("rejects a v2 envelope that claims paramsVersion 1 (legacy getSketch remains separate)", () => {
    const parsed = parseSketchDesignReadResultV2(readResultPayload());
    expect(parsed.kind).toBe("v2");
    expectCode(
      validateSketchDesignReadResultV2({
        kind: "v2",
        sketchId,
        paramsVersion: 1,
        sketchRevision: 1,
        designHash,
        journalSeq: 0,
        definition: definitionPayload(),
      }),
      "rpc-v2/invalid-envelope",
    );
  });
});

// ---------------------------------------------------------------------------
// applySketchEdit result / idMap
// ---------------------------------------------------------------------------

describe("applySketchEdit result (strict v2)", () => {
  it("accepts success with a canonical idMap and parses failure envelopes", () => {
    const success = validateSketchEditResultV2(editSuccessPayload());
    expect(success.ok).toBe(true);
    expect(success.value).toMatchObject({
      ok: true,
      sketchRevision: 4,
      journalSeq: baseJournalSeq + 1,
    });
    expect(success.value).toHaveProperty("idMap");

    const failure = validateSketchEditResultV2({
      ok: false,
      error: "stale base",
      code: "sketch/base-stale",
      opIndex: 1,
      opId: "op-2",
      path: "ops[1]",
    });
    expect(failure.ok).toBe(true);
    expect(failure.value).toMatchObject({ ok: false, code: "sketch/base-stale" });
  });

  it("accepts the additive outputState union; absence stays valid for old payloads", () => {
    const produced = validateSketchEditResultV2(editSuccessPayload({
      outputState: { state: "produced", outputRevision: 2, outputEligible: true },
    }));
    expect(produced.ok).toBe(true);
    expect(produced.value).toMatchObject({
      outputState: { state: "produced", outputRevision: 2, outputEligible: true },
    });

    const failed = validateSketchEditResultV2(editSuccessPayload({
      outputState: { state: "failed", reason: "output-generation-failed" },
    }));
    expect(failed.ok).toBe(true);
    expect(failed.value).toMatchObject({
      outputState: { state: "failed", reason: "output-generation-failed" },
    });

    const disabled = validateSketchEditResultV2(editSuccessPayload({
      outputState: { state: "disabled", reason: "output-disabled" },
    }));
    expect(disabled.ok).toBe(true);
    expect(disabled.value).toMatchObject({
      outputState: { state: "disabled", reason: "output-disabled" },
    });

    // v1.93 additive：字段缺省=旧后端/旧载荷，仍被接受且不合成默认值。
    const absent = validateSketchEditResultV2(editSuccessPayload());
    expect(absent.ok).toBe(true);
    expect(absent.value).not.toHaveProperty("outputState");
  });

  it("rejects malformed outputState combinations (strict discriminated union)", () => {
    const withState = (outputState: unknown): Record<string, unknown> =>
      editSuccessPayload({ outputState });

    // produced：outputRevision 正整数 + outputEligible 布尔；不接受 reason。
    expectCode(
      validateSketchEditResultV2(withState({ state: "produced", outputEligible: true })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateSketchEditResultV2(withState({ state: "produced", outputRevision: 2 })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateSketchEditResultV2(withState({
        state: "produced", outputRevision: 0, outputEligible: true,
      })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateSketchEditResultV2(withState({
        state: "produced", outputRevision: 1.5, outputEligible: true,
      })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateSketchEditResultV2(withState({
        state: "produced", outputRevision: 2, outputEligible: "yes",
      })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateSketchEditResultV2(withState({
        state: "produced",
        outputRevision: 2,
        outputEligible: true,
        reason: "output-base-stale",
      })),
      "rpc-v2/unknown-key",
    );
    // failed：reason 不得为 output-disabled，且不得携带 revision/eligible。
    expectCode(
      validateSketchEditResultV2(withState({ state: "failed", reason: "output-disabled" })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateSketchEditResultV2(withState({ state: "failed", reason: "output-nope" })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateSketchEditResultV2(withState({
        state: "failed", reason: "output-base-stale", outputRevision: 2,
      })),
      "rpc-v2/unknown-key",
    );
    expectCode(
      validateSketchEditResultV2(withState({
        state: "failed", reason: "output-base-stale", outputEligible: false,
      })),
      "rpc-v2/unknown-key",
    );
    // disabled：reason 只能是 output-disabled。
    expectCode(
      validateSketchEditResultV2(withState({ state: "disabled", reason: "output-base-stale" })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateSketchEditResultV2(withState({
        state: "disabled", reason: "output-disabled", outputRevision: 1,
      })),
      "rpc-v2/unknown-key",
    );
    // 未知 state / 未知 key。
    expectCode(
      validateSketchEditResultV2(withState({ state: "pending" })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateSketchEditResultV2(withState({
        state: "produced", outputRevision: 1, outputEligible: true, extra: 1,
      })),
      "rpc-v2/unknown-key",
    );
  });

  it("rejects outputState on the failure branch (no partial success)", () => {
    expectCode(
      validateSketchEditResultV2({
        ok: false,
        error: "stale base",
        code: "sketch/base-stale",
        outputState: { state: "failed", reason: "output-base-stale" },
      }),
      "rpc-v2/unknown-key",
    );
  });

  it("rejects malformed idMap entries and unknown result keys", () => {
    expectCode(
      validateSketchEditResultV2({ ...editSuccessPayload(), extra: 1 }),
      "rpc-v2/unknown-key",
    );
    expectCode(
      validateSketchEditResultV2(editSuccessPayload({ designHash: "abc" })),
      "rpc-v2/invalid-design-hash",
    );
    expectCode(
      validateSketchEditResultV2(editSuccessPayload({
        idMap: [{ draftKey: "d", stableId: "not-lbid", kind: "entity" }],
      })),
      "rpc-v2/invalid-id",
    );
    expectCode(
      validateSketchEditResultV2(editSuccessPayload({
        idMap: [
          { draftKey: "d", stableId: cid(30), kind: "entity" },
          { draftKey: "d", stableId: cid(31), kind: "vertex" },
        ],
      })),
      "rpc-v2/duplicate-draft-key",
    );
    expectCode(
      validateSketchEditResultV2(editSuccessPayload({
        idMap: [
          { draftKey: "d1", stableId: cid(30), kind: "entity" },
          { draftKey: "d2", stableId: cid(30), kind: "entity" },
        ],
      })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateSketchEditResultV2({ ok: false, error: "x", code: "nope" }),
      "rpc-v2/invalid-sketch-result",
    );
  });

  it("keeps FeatureOpResult.sketch additive and strict", () => {
    expect(validateFeatureOpSketchResultV2({
      sketchRevision: 4,
      designHash,
      idMap: [{ draftKey: "d", stableId: cid(40), kind: "constraint" }],
    })).toMatchObject({ ok: true, value: { sketchRevision: 4 } });

    expectCode(
      validateFeatureOpSketchResultV2({ designHash }),
      "rpc-v2/invalid-sketch-revision",
    );
    expectCode(
      validateFeatureOpSketchResultV2({ sketchRevision: 4, designHash, extra: true }),
      "rpc-v2/unknown-key",
    );
  });
});

// ---------------------------------------------------------------------------
// Existing v2 fields: designHash tightening (ADR-MAP-21 RT-15)
// ---------------------------------------------------------------------------

describe("designHash canonical tightening", () => {
  it("requires sha256:<64 lowercase hex> on legacy sketch v2 fields", async () => {
    const { validateSketchV2Fields } = await import("./v2-fields.js");
    expect(validateSketchV2Fields({ designHash })).toMatchObject({ ok: true });
    expectCode(validateSketchV2Fields({ designHash: "abc123" }), "rpc-v2/invalid-design-hash");
    expectCode(
      validateSketchV2Fields({ designHash: `sha256:${"A".repeat(64)}` }),
      "rpc-v2/invalid-design-hash",
    );
  });
});

// ---------------------------------------------------------------------------
// v1.90 C3 additive: getSketchV2Output read result (strict)
// ---------------------------------------------------------------------------

const outputSketchId = cid(50);
const outputDesignHash = `sha256:${"d".repeat(64)}`;
const outputRegionId = cid(51);
const outputCurveId = cid(52);
const outputEntityId = cid(53);
const outputStartVertexId = cid(54);
const outputEndVertexId = cid(55);
const outputSolvedHash = `sketch-solved-v1:${"e".repeat(16)}`;

function outputRegionLoops(): Array<Record<string, unknown>> {
  return [{
    role: "outer",
    direction: 1,
    edgeTokens: [{ edgeId: outputCurveId, entityId: outputEntityId, direction: 1 }],
    area: 50,
  }];
}

function outputRegionSignature(): string {
  const signature = computeSketchRegionSignatureFromLoopRefs(outputRegionLoops() as never);
  if (signature === undefined)
    throw new Error("test fixture region has no signature");
  return signature;
}

function outputPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    scope: {
      documentRef: { documentToken: "doc-token-output" },
      workspaceRef: { workspaceId: "workspace-1", kind: "partStudio" },
      versionRef: { kind: "pinned", changesetId: "changeset-1" },
      configContext: { mode: "default" },
    },
    sketchId: outputSketchId,
    sketchRevision: 7,
    designHash: outputDesignHash,
    entities: [{
      entityId: outputEntityId,
      kind: "line",
      class: "normal",
      profileEligible: true,
      geometry: {
        kind: "line",
        start: { x: 0, y: 0 },
        end: { x: 10, y: 0 },
      },
    }],
    vertices: [
      { vertexId: outputStartVertexId, entityId: outputEntityId, role: "start", position: { x: 0, y: 0 } },
      { vertexId: outputEndVertexId, entityId: outputEntityId, role: "end", position: { x: 10, y: 0 } },
    ],
    curves: [{
      curveId: outputCurveId,
      entityId: outputEntityId,
      role: "line",
      vertexIds: [outputStartVertexId, outputEndVertexId],
      closedSingle: false,
    }],
    regions: [{
      regionId: outputRegionId,
      signature: outputRegionSignature(),
      loops: outputRegionLoops(),
      area: 50,
    }],
    wires: [{
      edgeIds: [outputCurveId],
      vertexIds: [outputStartVertexId, outputEndVertexId],
      startVertexId: outputStartVertexId,
      endVertexId: outputEndVertexId,
    }],
    diagnostics: [],
    validity: {
      valid: true,
      outputEligible: true,
      solveStatus: "solved",
      solvedHash: outputSolvedHash,
      sketchRevision: 7,
    },
    ...overrides,
  };
}

function readyOutputResult(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    kind: "ready",
    sketchId: outputSketchId,
    sketchRevision: 7,
    designHash: outputDesignHash,
    outputRevision: 2,
    output: outputPayload(),
    ...overrides,
  };
}

describe("getSketchV2Output read result (strict v1.90 C3 additive)", () => {
  it("declares the read-only method on the 1.94.0 train", () => {
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.94.0");
    expect(typeof LubanFeatureRpcInterface.prototype.getSketchV2Output).toBe("function");
  });

  it("accepts a ready result with canonical pins, Region and validity", () => {
    const result = validateSketchV2OutputReadResultV1(readyOutputResult());
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
    if (result.ok !== true)
      return;
    expect(result.value.kind).toBe("ready");
    if (result.value.kind !== "ready")
      return;
    expect(result.value.outputRevision).toBe(2);
    expect(result.value.output.regions).toHaveLength(1);
    expect(result.value.output.regions[0]).toMatchObject({
      regionId: outputRegionId,
      signature: outputRegionSignature(),
      area: 50,
    });
    expect(result.value.output.regions[0].loops[0].edgeTokens[0]).toEqual({
      edgeId: outputCurveId,
      entityId: outputEntityId,
      direction: 1,
    });
    expect(result.value.output.validity).toMatchObject({
      valid: true,
      outputEligible: true,
      solveStatus: "solved",
      solvedHash: outputSolvedHash,
    });
  });

  it("rejects unknown keys, non-canonical pins and a non-positive outputRevision", () => {
    expectCode(
      validateSketchV2OutputReadResultV1({ ...readyOutputResult(), extra: true }),
      "rpc-v2/unknown-key",
    );
    expectCode(
      validateSketchV2OutputReadResultV1(readyOutputResult({ sketchId: "not-a-stable-id" })),
      "rpc-v2/invalid-id",
    );
    expectCode(
      validateSketchV2OutputReadResultV1(readyOutputResult({ designHash: "abc" })),
      "rpc-v2/invalid-design-hash",
    );
    expectCode(
      validateSketchV2OutputReadResultV1(readyOutputResult({ sketchRevision: -1 })),
      "rpc-v2/invalid-sketch-revision",
    );
    expectCode(
      validateSketchV2OutputReadResultV1(readyOutputResult({ outputRevision: 0 })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateSketchV2OutputReadResultV1(readyOutputResult({ outputRevision: -3 })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateSketchV2OutputReadResultV1(readyOutputResult({ outputRevision: 1.5 })),
      "rpc-v2/invalid-sketch-result",
    );
  });

  it("rejects an output that fails the authoritative shared validator (scope/signature)", () => {
    // Invalid scope: the shared strict validator rejects a non-pinned scope.
    expectCode(
      validateSketchV2OutputReadResultV1(readyOutputResult({
        output: outputPayload({ scope: { documentRef: { documentToken: "" } } }),
      })),
      "rpc-v2/invalid-sketch-result",
    );
    // Signature/loop-token mismatch: recomputed signature must equal the field.
    const regions = [{
      regionId: outputRegionId,
      signature: "sketch-region-signature-v1:{\"holes\":[],\"outer\":[]}",
      loops: outputRegionLoops(),
      area: 50,
    }];
    expectCode(
      validateSketchV2OutputReadResultV1(readyOutputResult({
        output: outputPayload({ regions }),
      })),
      "rpc-v2/invalid-sketch-result",
    );
  });

  it("rejects malformed Region/loop shapes beyond the shared validator", () => {
    const badRegionId = [{
      regionId: "region-1",
      signature: outputRegionSignature(),
      loops: outputRegionLoops(),
      area: 50,
    }];
    expectCode(
      validateSketchV2OutputReadResultV1(readyOutputResult({
        output: outputPayload({ regions: badRegionId }),
      })),
      "rpc-v2/invalid-id",
    );

    const extraRegionKey = [{
      regionId: outputRegionId,
      signature: outputRegionSignature(),
      loops: outputRegionLoops(),
      area: 50,
      extra: true,
    }];
    expectCode(
      validateSketchV2OutputReadResultV1(readyOutputResult({
        output: outputPayload({ regions: extraRegionKey }),
      })),
      "rpc-v2/unknown-key",
    );

    const badDirection = [{
      role: "outer",
      direction: 2,
      edgeTokens: [{ edgeId: outputCurveId, entityId: outputEntityId, direction: 1 }],
      area: 50,
    }];
    const badDirectionSignature = outputRegionSignature();
    expectCode(
      validateSketchV2OutputReadResultV1(readyOutputResult({
        output: outputPayload({
          regions: [{
            regionId: outputRegionId,
            signature: badDirectionSignature,
            loops: badDirection,
            area: 50,
          }],
        }),
      })),
      "rpc-v2/invalid-sketch-result",
    );

    const badTokenId = [{
      role: "outer",
      direction: 1,
      edgeTokens: [{ edgeId: "edge-1", entityId: outputEntityId, direction: 1 }],
      area: 50,
    }];
    const badTokenSignature = computeSketchRegionSignatureFromLoopRefs(badTokenId as never);
    expect(badTokenSignature).toBeDefined();
    expectCode(
      validateSketchV2OutputReadResultV1(readyOutputResult({
        output: outputPayload({
          regions: [{
            regionId: outputRegionId,
            signature: badTokenSignature,
            loops: badTokenId,
            area: 50,
          }],
        }),
      })),
      "rpc-v2/invalid-id",
    );

    const nanArea = [{
      regionId: outputRegionId,
      signature: outputRegionSignature(),
      loops: outputRegionLoops(),
      area: Number.NaN,
    }];
    expectCode(
      validateSketchV2OutputReadResultV1(readyOutputResult({
        output: outputPayload({ regions: nanArea }),
      })),
      "rpc-v2/invalid-sketch-result",
    );
  });

  it("rejects ready envelopes whose pins disagree with the embedded output", () => {
    expectCode(
      validateSketchV2OutputReadResultV1(readyOutputResult({ sketchId: cid(99) })),
      "rpc-v2/sketch-id-mismatch",
    );
    expectCode(
      validateSketchV2OutputReadResultV1(readyOutputResult({ sketchRevision: 8 })),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateSketchV2OutputReadResultV1(readyOutputResult({ designHash: `sha256:${"f".repeat(64)}` })),
      "rpc-v2/invalid-sketch-result",
    );
  });

  it("accepts only the stable unavailable envelope with a known reason", () => {
    for (const reason of SKETCH_V2_OUTPUT_UNAVAILABLE_REASONS) {
      const parsed = parseSketchV2OutputReadResultV1({
        kind: "unavailable",
        code: "sketch/output-unavailable",
        reason,
      });
      expect(parsed).toEqual({ kind: "unavailable", code: "sketch/output-unavailable", reason });
    }
    expectCode(
      validateSketchV2OutputReadResultV1({
        kind: "unavailable",
        code: "sketch/not-v2",
        reason: "not-v2",
      }),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateSketchV2OutputReadResultV1({
        kind: "unavailable",
        code: "sketch/output-unavailable",
        reason: "surprise",
      }),
      "rpc-v2/invalid-sketch-result",
    );
    expectCode(
      validateSketchV2OutputReadResultV1({
        kind: "unavailable",
        code: "sketch/output-unavailable",
        reason: "rpc-disabled",
        output: outputPayload(),
      }),
      "rpc-v2/unknown-key",
    );
  });
});

// ---------------------------------------------------------------------------
// v2 dimension expression Phase A (additive; default off)
// ---------------------------------------------------------------------------

function lengthExpressionPayload(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    text: "#len",
    parserVersion: 1,
    expectedDimension: { length: 1 },
    defaultUnit: "mm",
    ...overrides,
  };
}

function dimensionConstraintOp(expression?: Record<string, unknown>): Record<string, unknown> {
  return {
    kind: "createConstraint",
    opId: "dim-op-1",
    draftKey: "draft-dim-1",
    constraintKind: "dimension",
    bindings: [
      { ref: { kind: "vertex", entityId, vertexId: startVertexId, role: "start" }, role: "from" },
      { ref: { kind: "vertex", entityId, vertexId: endVertexId, role: "end" }, role: "to" },
    ],
    dimension: {
      subfamily: "horizontal",
      driving: true,
      nominal: { value: 10, unit: "mm", dimension: { length: 1 } },
      ...(expression === undefined ? {} : { expression }),
    },
  };
}

describe("v1.90 dimension expression additive RPC fields", () => {
  it("accepts a createConstraint dimension expression envelope", () => {
    const result = validateSketchEditRequestV2({
      ...editRequestPayload(),
      ops: [dimensionConstraintOp(lengthExpressionPayload())],
    });
    expect(result.ok).toBe(true);
    const op = result.value?.ops[0];
    expect(op?.kind).toBe("createConstraint");
    if (op?.kind !== "createConstraint") return;
    expect(op.dimension?.expression).toEqual({
      text: "#len",
      parserVersion: 1,
      expectedDimension: { length: 1 },
      defaultUnit: "mm",
    });
  });

  it("parses the updateConstraintDimension expression three-state", () => {
    const set = validateSketchEditRequestV2({
      ...editRequestPayload(),
      ops: [{
        kind: "updateConstraintDimension",
        opId: "op-2",
        constraintId,
        nominal: { value: 10, unit: "mm", dimension: { length: 1 } },
        expression: lengthExpressionPayload(),
      }],
    });
    expect(set.ok).toBe(true);
    const setOp = set.value?.ops[0];
    expect(setOp?.kind).toBe("updateConstraintDimension");
    if (setOp?.kind === "updateConstraintDimension")
      expect(setOp.expression).toEqual(lengthExpressionPayload());

    const clear = validateSketchEditRequestV2({
      ...editRequestPayload(),
      ops: [{
        kind: "updateConstraintDimension",
        opId: "op-2",
        constraintId,
        expression: null,
      }],
    });
    expect(clear.ok).toBe(true);
    const clearOp = clear.value?.ops[0];
    if (clearOp?.kind === "updateConstraintDimension")
      expect(clearOp.expression).toBeNull();

    const keep = validateSketchEditRequestV2({
      ...editRequestPayload(),
      ops: [{
        kind: "updateConstraintDimension",
        opId: "op-2",
        constraintId,
        nominal: { value: 12, unit: "mm", dimension: { length: 1 } },
      }],
    });
    expect(keep.ok).toBe(true);
    const keepOp = keep.value?.ops[0];
    if (keepOp?.kind === "updateConstraintDimension")
      expect(Object.prototype.hasOwnProperty.call(keepOp, "expression")).toBe(false);
  });

  it("rejects set-expression payloads without a nominal snapshot or with driven=true", () => {
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [{
          kind: "updateConstraintDimension",
          opId: "op-2",
          constraintId,
          expression: lengthExpressionPayload(),
        }],
      }),
      "rpc-v2/invalid-sketch-edit-op",
    );
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [{
          kind: "updateConstraintDimension",
          opId: "op-2",
          constraintId,
          nominal: { value: 10, unit: "mm", dimension: { length: 1 } },
          driving: false,
          expression: lengthExpressionPayload(),
        }],
      }),
      "rpc-v2/invalid-sketch-edit-op",
    );
  });

  it("rejects unknown/long expression fields deterministically", () => {
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [dimensionConstraintOp(lengthExpressionPayload({ astJson: {} }))],
      }),
      "rpc-v2/invalid-sketch-edit-op",
    );
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [dimensionConstraintOp(lengthExpressionPayload({ text: "1".repeat(1025) }))],
      }),
      "rpc-v2/invalid-sketch-edit-op",
    );
    expectCode(
      validateSketchEditRequestV2({
        ...editRequestPayload(),
        ops: [dimensionConstraintOp(lengthExpressionPayload({ parserVersion: 3 }))],
      }),
      "rpc-v2/invalid-sketch-edit-op",
    );
  });

  it("rejects an expression on a driven createConstraint dimension", () => {
    const op = dimensionConstraintOp(lengthExpressionPayload());
    (op.dimension as Record<string, unknown>).driving = false;
    expectCode(
      validateSketchEditRequestV2({ ...editRequestPayload(), ops: [op] }),
      "rpc-v2/invalid-sketch-edit-op",
    );
  });
});
