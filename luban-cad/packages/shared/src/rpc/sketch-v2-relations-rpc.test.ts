/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * v1.90 P1-A sketch relation RPC shape tests (Draft ADR
 * `ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10` §4; default off, CCB pending).
 *
 * Shared-only strict parser tests: additive `applySketchEdit` relation ops
 * (create/update/delete/skip), `idMap.kind:"relation"`, reserved-kind
 * fail-closed, limits and unknown-key rejection. These tests do not wire
 * RPC/backend/web and do not claim a product write path.
 */

/* eslint-disable sort-imports, no-duplicate-imports -- value/type imports are grouped by contract source */
import { describe, expect, it } from "vitest";
import type {
  SketchEntityId,
  SketchId,
} from "../modeling/identity.js";
import {
  SKETCH_RELATION_MAX_INSTANCES,
  SKETCH_RELATION_MAX_REFERENCED_SEEDS,
  type SketchRelationId,
} from "../modeling/sketch-relations.js";
import { LubanFeatureRpcInterface } from "./LubanFeatureRpcInterface.js";
import type { SketchEditRequestV2 } from "./LubanFeatureRpcInterface.js";
import {
  parseSketchEditRequestV2,
  parseSketchEditResultV2,
  validateSketchEditRequestV2,
  type RpcV2ValidationResult,
} from "./v2-fields.js";

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, "0")}`;

const sketchId = cid(1) as SketchId;
const seedLineId = cid(2) as SketchEntityId;
const seedPointId = cid(3) as SketchEntityId;
const axisId = cid(4) as SketchEntityId;
const relationId = cid(5) as SketchRelationId;
const designHash = `sha256:${"a".repeat(64)}`;

function editRequestPayload(ops: readonly unknown[]): Record<string, unknown> {
  return {
    requestVersion: 2,
    sketchId,
    baseRevision: 3,
    baseDesignHash: designHash,
    baseJournalSeq: 41,
    ops,
  };
}

function createMirrorRelationOp(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    kind: "createRelation",
    opId: "op-rel-1",
    draftKey: "draft-rel-1",
    relationKind: "mirror",
    seedEntityIds: [seedLineId, seedPointId],
    parameters: {
      kind: "mirror",
      mirrorLine: { kind: "sketchLine", entityId: axisId },
    },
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

describe("sketch relation RPC ops (1.90 additive, default off)", () => {
  it("keeps the 1.92.0 interface train and the single applySketchEdit write method", () => {
    expect(LubanFeatureRpcInterface.interfaceVersion).toBe("1.92.0");
    expect(typeof LubanFeatureRpcInterface.prototype.applySketchEdit).toBe("function");
    expect(typeof LubanFeatureRpcInterface.prototype.getSketchDesign).toBe("function");
  });

  it("parses a mirror createRelation op strictly", () => {
    const request = parseSketchEditRequestV2(
      editRequestPayload([createMirrorRelationOp()]),
    );
    expect(request.ops).toHaveLength(1);
    const op = request.ops[0];
    expect(op?.kind).toBe("createRelation");
    if (op?.kind === "createRelation") {
      expect(op.relationKind).toBe("mirror");
      expect(op.seedEntityIds).toEqual([seedLineId, seedPointId]);
      expect(op.parameters).toEqual({
        kind: "mirror",
        mirrorLine: { kind: "sketchLine", entityId: axisId },
      });
    }
  });

  it("parses updateRelation, deleteRelation and skipRelationInstance", () => {
    const update = parseSketchEditRequestV2(
      editRequestPayload([
        {
          kind: "updateRelation",
          opId: "op-rel-update",
          relationId,
          parameters: {
            kind: "mirror",
            mirrorLine: { kind: "sketchLine", entityId: axisId },
          },
        },
        { kind: "deleteRelation", opId: "op-rel-delete", relationId },
        {
          kind: "skipRelationInstance",
          opId: "op-rel-skip",
          relationId,
          instanceIndex: 1,
        },
      ]),
    );
    expect(update.ops.map((op) => op.kind)).toEqual([
      "updateRelation",
      "deleteRelation",
      "skipRelationInstance",
    ]);
  });

  it("accepts idMap.kind relation and the draft relation error codes in results", () => {
    const success = parseSketchEditResultV2({
      ok: true,
      sketchId,
      sketchRevision: 4,
      designHash,
      journalSeq: 42,
      idMap: [{ draftKey: "draft-rel-1", stableId: relationId, kind: "relation" }],
    });
    expect(success.ok).toBe(true);

    const failure = parseSketchEditResultV2({
      ok: false,
      error: "relation rejected",
      code: "sketch/relation-invalid",
      opIndex: 0,
      opId: "op-rel-1",
      path: "ops[0].parameters",
    });
    expect(failure.ok).toBe(false);

    parseSketchEditResultV2({
      ok: false,
      error: "unsupported",
      code: "sketch/unsupported-relation-kind",
    });
  });

  it("rejects unknown keys at op, parameter and mirror-line level", () => {
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([createMirrorRelationOp({ extra: true })]),
      ),
      "rpc-v2/unknown-key",
    );
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([
          createMirrorRelationOp({
            parameters: {
              kind: "mirror",
              mirrorLine: { kind: "sketchLine", entityId: axisId },
              extra: true,
            },
          }),
        ]),
      ),
      "rpc-v2/unknown-key",
    );
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([
          createMirrorRelationOp({
            parameters: {
              kind: "mirror",
              mirrorLine: { kind: "sketchLine", entityId: axisId, extra: true },
            },
          }),
        ]),
      ),
      "rpc-v2/unknown-key",
    );
  });

  it("fails closed for reserved kinds and external mirror lines", () => {
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([createMirrorRelationOp({ relationKind: "slot" })]),
      ),
      "rpc-v2/unsupported-relation-kind",
    );
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([
          createMirrorRelationOp({
            parameters: {
              kind: "slot",
              centerlineGroups: [],
              width: 10,
              widthMode: "linear",
              cap: "round",
            },
          }),
        ]),
      ),
      "rpc-v2/unsupported-relation-kind",
    );
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([createMirrorRelationOp({ relationKind: "transform" })]),
      ),
      "rpc-v2/unsupported-relation-kind",
    );
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([
          createMirrorRelationOp({
            parameters: {
              kind: "mirror",
              mirrorLine: { kind: "external", ref: {} },
            },
          }),
        ]),
      ),
      "rpc-v2/unsupported-relation-kind",
    );
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([
          {
            kind: "updateRelation",
            opId: "op-rel-update",
            relationId,
            parameters: {
              kind: "linearPattern",
              direction: { kind: "angle", angleRad: 0 },
              distance: 10,
              count: 1,
            },
          },
        ]),
      ),
      "rpc-v2/invalid-sketch-edit-op",
    );
  });

  it("parses linearPattern and circularPattern createRelation ops strictly", () => {
    const request = parseSketchEditRequestV2(
      editRequestPayload([
        {
          kind: "createRelation",
          opId: "op-linear",
          draftKey: "draft-linear",
          relationKind: "linearPattern",
          seedEntityIds: [seedLineId],
          parameters: {
            kind: "linearPattern",
            direction: { kind: "angle", angleRad: Math.PI / 2 },
            distance: 10,
            count: 3,
            centered: false,
            second: {
              direction: { kind: "line", entityId: axisId },
              distance: 5,
              count: 2,
            },
          },
        },
        {
          kind: "createRelation",
          opId: "op-circular",
          draftKey: "draft-circular",
          relationKind: "circularPattern",
          seedEntityIds: [seedPointId],
          parameters: {
            kind: "circularPattern",
            center: { kind: "entity", entityId: axisId },
            angle: Math.PI * 2,
            count: 4,
            equalSpacing: true,
            reverse: true,
          },
        },
      ]),
    );
    expect(request.ops).toHaveLength(2);
    const linearOp = request.ops[0];
    expect(linearOp?.kind).toBe("createRelation");
    if (linearOp?.kind === "createRelation" && linearOp.parameters.kind === "linearPattern") {
      expect(linearOp.relationKind).toBe("linearPattern");
      expect(linearOp.parameters.direction).toEqual({
        kind: "angle",
        angleRad: Math.PI / 2,
      });
      expect(linearOp.parameters.distance).toBe(10);
      expect(linearOp.parameters.count).toBe(3);
      expect(linearOp.parameters.centered).toBe(false);
      expect(linearOp.parameters.second).toEqual({
        direction: { kind: "line", entityId: axisId },
        distance: 5,
        count: 2,
      });
    }
    const circularOp = request.ops[1];
    expect(circularOp?.kind).toBe("createRelation");
    if (circularOp?.kind === "createRelation" && circularOp.parameters.kind === "circularPattern") {
      expect(circularOp.relationKind).toBe("circularPattern");
      expect(circularOp.parameters.center).toEqual({ kind: "entity", entityId: axisId });
      expect(circularOp.parameters.angle).toBeCloseTo(Math.PI * 2, 12);
      expect(circularOp.parameters.count).toBe(4);
      expect(circularOp.parameters.equalSpacing).toBe(true);
      expect(circularOp.parameters.reverse).toBe(true);
    }
  });

  it("rejects invalid pattern parameter shapes", () => {
    const invalidLinearParameters: readonly Record<string, unknown>[] = [
      {
        kind: "linearPattern",
        direction: { kind: "bogus" },
        distance: 10,
        count: 2,
      },
      {
        kind: "linearPattern",
        direction: { kind: "angle", angleRad: Number.NaN },
        distance: 10,
        count: 2,
      },
      {
        kind: "linearPattern",
        direction: { kind: "angle", angleRad: 0 },
        distance: 0,
        count: 2,
      },
      {
        kind: "linearPattern",
        direction: { kind: "angle", angleRad: 0 },
        distance: Infinity,
        count: 2,
      },
      {
        kind: "linearPattern",
        direction: { kind: "angle", angleRad: 0 },
        distance: 10,
        count: 1,
      },
      {
        kind: "linearPattern",
        direction: { kind: "angle", angleRad: 0 },
        distance: 10,
        count: 101,
      },
      {
        kind: "linearPattern",
        direction: { kind: "angle", angleRad: 0 },
        distance: 10,
        count: 2,
        centered: true,
      },
      {
        kind: "linearPattern",
        direction: { kind: "angle", angleRad: 0 },
        distance: 10,
        count: 100,
        second: {
          direction: { kind: "angle", angleRad: Math.PI / 2 },
          distance: 5,
          count: 11,
        },
      },
      {
        kind: "linearPattern",
        direction: { kind: "line", entityId: "entity-1" },
        distance: 10,
        count: 2,
      },
    ];
    for (const parameters of invalidLinearParameters) {
      expectCode(
        validateSketchEditRequestV2(
          editRequestPayload([
            createMirrorRelationOp({
              relationKind: "linearPattern",
              parameters,
            }),
          ]),
        ),
        parameters.direction !== undefined &&
          (parameters.direction as Record<string, unknown>).entityId === "entity-1"
          ? "rpc-v2/invalid-id"
          : "rpc-v2/invalid-sketch-edit-op",
      );
    }

    const invalidCircularParameters: readonly Record<string, unknown>[] = [
      {
        kind: "circularPattern",
        center: { kind: "bogus" },
        angle: Math.PI,
        count: 3,
        equalSpacing: true,
      },
      {
        kind: "circularPattern",
        center: { kind: "nominal", point: { x: Number.NaN, y: 0 } },
        angle: Math.PI,
        count: 3,
        equalSpacing: true,
      },
      {
        kind: "circularPattern",
        center: { kind: "nominal", point: { x: 0, y: 0 } },
        angle: 0,
        count: 3,
        equalSpacing: true,
      },
      {
        kind: "circularPattern",
        center: { kind: "nominal", point: { x: 0, y: 0 } },
        angle: Math.PI * 2 + 0.5,
        count: 3,
        equalSpacing: true,
      },
      {
        kind: "circularPattern",
        center: { kind: "nominal", point: { x: 0, y: 0 } },
        angle: Math.PI,
        count: 3,
      },
      {
        kind: "circularPattern",
        center: { kind: "nominal", point: { x: 0, y: 0 } },
        angle: Math.PI * 2,
        count: 4,
        equalSpacing: false,
      },
      {
        kind: "circularPattern",
        center: { kind: "nominal", point: { x: 0, y: 0 } },
        angle: Math.PI,
        count: 3,
        equalSpacing: true,
        reverse: "yes",
      },
    ];
    for (const parameters of invalidCircularParameters) {
      expectCode(
        validateSketchEditRequestV2(
          editRequestPayload([
            createMirrorRelationOp({
              relationKind: "circularPattern",
              parameters,
            }),
          ]),
        ),
        "rpc-v2/invalid-sketch-edit-op",
      );
    }
  });

  it("rejects unknown keys inside pattern parameter records", () => {
    const cases: readonly Record<string, unknown>[] = [
      {
        kind: "linearPattern",
        direction: { kind: "angle", angleRad: 0, extra: true },
        distance: 10,
        count: 2,
      },
      {
        kind: "linearPattern",
        direction: { kind: "angle", angleRad: 0 },
        distance: 10,
        count: 2,
        second: {
          direction: { kind: "angle", angleRad: Math.PI / 2 },
          distance: 5,
          count: 2,
          extra: true,
        },
      },
      {
        kind: "circularPattern",
        center: { kind: "nominal", point: { x: 0, y: 0, z: 0 } },
        angle: Math.PI,
        count: 3,
        equalSpacing: true,
      },
      {
        kind: "circularPattern",
        center: { kind: "nominal", point: { x: 0, y: 0 } },
        angle: Math.PI,
        count: 3,
        equalSpacing: true,
        extra: true,
      },
    ];
    for (const parameters of cases) {
      expectCode(
        validateSketchEditRequestV2(
          editRequestPayload([
            createMirrorRelationOp({
              relationKind: parameters.kind,
              parameters,
            }),
          ]),
        ),
        "rpc-v2/unknown-key",
      );
    }
  });

  it("rejects empty, duplicate, non-canonical and over-limit seeds", () => {
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([createMirrorRelationOp({ seedEntityIds: [] })]),
      ),
      "rpc-v2/invalid-sketch-edit-op",
    );
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([
          createMirrorRelationOp({ seedEntityIds: [seedLineId, seedLineId] }),
        ]),
      ),
      "rpc-v2/invalid-sketch-edit-op",
    );
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([createMirrorRelationOp({ seedEntityIds: ["entity-1"] })]),
      ),
      "rpc-v2/invalid-id",
    );
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([
          createMirrorRelationOp({
            seedEntityIds: Array.from(
              { length: SKETCH_RELATION_MAX_REFERENCED_SEEDS + 1 },
              (_value, index) => cid(0x100 + index),
            ),
          }),
        ]),
      ),
      "rpc-v2/invalid-sketch-edit-op",
    );
  });

  it("requires canonical relation IDs and bounded instance indexes", () => {
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([
          {
            kind: "deleteRelation",
            opId: "op-rel-delete",
            relationId: "relation-1",
          },
        ]),
      ),
      "rpc-v2/invalid-id",
    );
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([
          {
            kind: "skipRelationInstance",
            opId: "op-rel-skip",
            relationId,
            instanceIndex: 0,
          },
        ]),
      ),
      "rpc-v2/invalid-sketch-edit-op",
    );
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([
          {
            kind: "skipRelationInstance",
            opId: "op-rel-skip",
            relationId,
            instanceIndex: -1,
          },
        ]),
      ),
      "rpc-v2/invalid-sketch-edit-op",
    );
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([
          {
            kind: "skipRelationInstance",
            opId: "op-rel-skip",
            relationId,
            instanceIndex: 1.5,
          },
        ]),
      ),
      "rpc-v2/invalid-sketch-edit-op",
    );
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([
          {
            kind: "skipRelationInstance",
            opId: "op-rel-skip",
            relationId,
            instanceIndex: SKETCH_RELATION_MAX_INSTANCES,
          },
        ]),
      ),
      "rpc-v2/invalid-sketch-edit-op",
    );
  });

  it("rejects duplicate opIds/draftKeys and mismatched parameters.kind", () => {
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([
          createMirrorRelationOp(),
          { ...createMirrorRelationOp(), draftKey: "draft-rel-2" },
        ]),
      ),
      "rpc-v2/duplicate-op-id",
    );
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([
          createMirrorRelationOp(),
          { ...createMirrorRelationOp(), opId: "op-rel-2" },
        ]),
      ),
      "rpc-v2/duplicate-draft-key",
    );
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([
          createMirrorRelationOp({
            parameters: {
              kind: "linearPattern",
              direction: { kind: "angle", angleRad: 0 },
              distance: 10,
              count: 2,
            },
          }),
        ]),
      ),
      "rpc-v2/invalid-sketch-edit-op",
    );
  });

  it("never accepts a relation op as an unknown op kind", () => {
    expectCode(
      validateSketchEditRequestV2(
        editRequestPayload([
          {
            kind: "mirrorRelation",
            opId: "op-unknown",
            seedEntityIds: [seedLineId],
          },
        ]),
      ),
      "rpc-v2/invalid-sketch-edit-op",
    );
  });

  it("keeps the strict request type additive and typed", () => {
    const request: SketchEditRequestV2 = parseSketchEditRequestV2(
      editRequestPayload([createMirrorRelationOp()]),
    );
    expect(request.requestVersion).toBe(2);
  });
});
