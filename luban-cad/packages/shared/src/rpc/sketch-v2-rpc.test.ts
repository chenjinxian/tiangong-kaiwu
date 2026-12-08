/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * v1.89 sketch v2 public RPC contract (D-2026-12-08-06 / ADR-MAP-21).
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
import type { SketchConstraintId, SketchDefinitionV2 } from "../modeling/sketch-ir.js";
import { LubanFeatureRpcInterface } from "./LubanFeatureRpcInterface.js";
import type {
  FeatureOpResult,
  SketchDesignReadResultV2,
  SketchEditRequestV2,
  SketchEditResultV2,
  SketchFeatureOpResultV2,
} from "./LubanFeatureRpcInterface.js";
import {
  checkSketchEditBasePinsV2,
  parseSketchDesignReadResultV2,
  parseSketchEditRequestV2,
  SKETCH_EDIT_MAX_FIT_POINTS_V2,
  SKETCH_EDIT_MAX_OPS_V2,
  validateFeatureOpSketchResultV2,
  validateSketchDesignReadResultV2,
  validateSketchEditRequestV2,
  validateSketchEditResultV2,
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

describe("v1.89 sketch v2 RPC surface", () => {
  it("bumps the Feature RPC interfaceVersion to 1.89.0", () => {
    expect(LubanFeatureRpcInterface.interfaceName).toBe("LubanFeatureRpcInterface");
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.89.0");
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
