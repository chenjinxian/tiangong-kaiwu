/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * P1-A sketch relations shared contract skeleton tests (Draft ADR
 * `ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10`).
 *
 * Pure shared-contract tests only: strict `editRelations` parser / ledger
 * invariants, `origin:"relation"` design schema, canonical designHash input,
 * and the deterministic Mirror expansion plan. No solver, kernel, RPC,
 * persistence, backend materializer, output/Region or live-stack claim. The
 * Mirror expansion is a shared plan, not a product feature.
 */

import { describe, expect, it } from "vitest";
import type {
  ConfigContext,
  FeatureInstanceId,
  SketchEntityId,
  SketchId,
  SketchVertexId,
} from "./identity.js";
import {
  parseSketchDefinitionV2,
  sketchCanonicalJson,
  type SketchConstraintId,
  sketchContentDigest,
  type SketchContractResult,
  type SketchDefinitionV2,
  validateSketchDefinition,
} from "./sketch-ir.js";
import {
  expandSketchRelationPlan,
  isSketchRelationInstanceActive,
  parseSketchEditRelationsV1,
  SKETCH_RELATION_EXPANSION_PLAN_VERSION,
  SKETCH_RELATION_MAX_PATTERN_COUNT_PER_DIRECTION,
  SKETCH_RELATION_MAX_PATTERN_DISTANCE,
  SKETCH_RELATION_MAX_REFERENCED_SEEDS,
  SKETCH_RELATION_SCHEMA_VERSION,
  type SketchCircularPatternExpansionPlanV1,
  type SketchLinearPatternExpansionPlanV1,
  type SketchMirrorExpansionPlanV1,
  type SketchRelationId,
  sketchRelationInstanceKey,
  type SketchRelationInstanceState,
} from "./sketch-relations.js";

// ---------------------------------------------------------------------------
// Canonical fixtures
// ---------------------------------------------------------------------------

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, "0")}`;

const sketchId = cid(1) as SketchId;
const featureInstanceId = cid(2) as FeatureInstanceId;
const planeId = cid(3);

const axisEntityId = cid(0x10) as SketchEntityId;
const axisStartVertexId = cid(0x11) as SketchVertexId;
const axisEndVertexId = cid(0x12) as SketchVertexId;

const seedLineId = cid(0x20) as SketchEntityId;
const seedLineStartId = cid(0x21) as SketchVertexId;
const seedLineEndId = cid(0x22) as SketchVertexId;

const seedPointId = cid(0x30) as SketchEntityId;
const seedPointVertexId = cid(0x31) as SketchVertexId;

const seedCircleId = cid(0x40) as SketchEntityId;
const seedCircleCenterId = cid(0x41) as SketchVertexId;

const seedArcId = cid(0x50) as SketchEntityId;
const seedArcCenterId = cid(0x51) as SketchVertexId;
const seedArcStartId = cid(0x52) as SketchVertexId;
const seedArcEndId = cid(0x53) as SketchVertexId;

const relationId = cid(0x60) as SketchRelationId;

const generatedLineId = cid(0x70) as SketchEntityId;
const generatedLineStartId = cid(0x71) as SketchVertexId;
const generatedLineEndId = cid(0x72) as SketchVertexId;

const generatedPointId = cid(0x73) as SketchEntityId;
const generatedPointVertexId = cid(0x74) as SketchVertexId;

const generatedCircleId = cid(0x75) as SketchEntityId;
const generatedCircleCenterId = cid(0x76) as SketchVertexId;

const generatedArcId = cid(0x77) as SketchEntityId;
const generatedArcCenterId = cid(0x78) as SketchVertexId;
const generatedArcStartId = cid(0x79) as SketchVertexId;
const generatedArcEndId = cid(0x7a) as SketchVertexId;

const generatedConstraintId = cid(0x80) as SketchConstraintId;
const seedConstraintId = cid(0x81) as SketchConstraintId;
const axisTouchConstraintId = cid(0x82) as SketchConstraintId;

const defaultConfig: ConfigContext = { mode: "default" };

const planeFrame = {
  origin: { x: 0, y: 0, z: 0 },
  xAxis: { x: 1, y: 0, z: 0 },
  yAxis: { x: 0, y: 1, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
};

function planeRef(): unknown {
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

function vertex(
  id: SketchVertexId,
  ownerEntityId: SketchEntityId,
  role: string | { readonly [key: string]: number },
  x: number,
  y: number,
): Record<string, unknown> {
  return {
    id,
    ownerEntityId,
    role,
    nominal: { x, y },
    nominalSource: "user",
  };
}

function dimensionConstraint(
  id: SketchConstraintId,
  entityId: SketchEntityId,
  startVertexId: SketchVertexId,
  endVertexId: SketchVertexId,
  origin: "user" | "constructor",
): Record<string, unknown> {
  return {
    id,
    kind: "dimension",
    bindings: [
      {
        ref: { kind: "vertex", entityId, vertexId: startVertexId, role: "start" },
        role: "from",
      },
      {
        ref: { kind: "vertex", entityId, vertexId: endVertexId, role: "end" },
        role: "to",
      },
    ],
    dimension: {
      subfamily: "horizontal",
      driving: true,
      nominal: { value: 10, unit: "mm", dimension: { length: 1 } },
    },
    origin,
  };
}

/**
 * Full materialized-v2 fixture: four seeds (line/point/circle/arc), a vertical
 * mirror axis at x=0, four relation-owned generated entities at their reflected
 * positions, one generated constraint, and one instance ledger record.
 */
function relationDefinition(
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    sketchId,
    paramsVersion: 2,
    plane: { ref: planeRef(), resolvedFrame: planeFrame },
    unitSystem: { length: "mm", angle: "rad" },
    entities: [
      {
        id: axisEntityId,
        kind: "line",
        class: "construction",
        origin: "user",
        vertexIds: [axisStartVertexId, axisEndVertexId],
        geometry: { kind: "line", start: { x: 0, y: -10 }, end: { x: 0, y: 10 } },
      },
      {
        id: seedLineId,
        kind: "line",
        class: "normal",
        origin: "user",
        vertexIds: [seedLineStartId, seedLineEndId],
        geometry: { kind: "line", start: { x: 5, y: 0 }, end: { x: 5, y: 10 } },
      },
      {
        id: seedPointId,
        kind: "point",
        class: "normal",
        origin: "user",
        vertexIds: [seedPointVertexId],
        geometry: { kind: "point", position: { x: 3, y: 4 } },
      },
      {
        id: seedCircleId,
        kind: "circle",
        class: "normal",
        origin: "user",
        vertexIds: [seedCircleCenterId],
        geometry: { kind: "circle", center: { x: 10, y: 0 }, radius: 5 },
      },
      {
        id: seedArcId,
        kind: "arc",
        class: "normal",
        origin: "user",
        vertexIds: [seedArcCenterId, seedArcStartId, seedArcEndId],
        geometry: {
          kind: "arc",
          center: { x: 10, y: 0 },
          radius: 5,
          startAngle: 0,
          endAngle: Math.PI / 2,
        },
      },
      {
        id: generatedLineId,
        kind: "line",
        class: "normal",
        origin: "relation",
        vertexIds: [generatedLineStartId, generatedLineEndId],
        geometry: { kind: "line", start: { x: -5, y: 0 }, end: { x: -5, y: 10 } },
      },
      {
        id: generatedPointId,
        kind: "point",
        class: "normal",
        origin: "relation",
        vertexIds: [generatedPointVertexId],
        geometry: { kind: "point", position: { x: -3, y: 4 } },
      },
      {
        id: generatedCircleId,
        kind: "circle",
        class: "normal",
        origin: "relation",
        vertexIds: [generatedCircleCenterId],
        geometry: { kind: "circle", center: { x: -10, y: 0 }, radius: 5 },
      },
      {
        id: generatedArcId,
        kind: "arc",
        class: "normal",
        origin: "relation",
        vertexIds: [generatedArcCenterId, generatedArcStartId, generatedArcEndId],
        geometry: {
          kind: "arc",
          center: { x: -10, y: 0 },
          radius: 5,
          startAngle: Math.PI,
          endAngle: Math.PI / 2,
        },
      },
    ],
    vertices: [
      vertex(axisStartVertexId, axisEntityId, "start", 0, -10),
      vertex(axisEndVertexId, axisEntityId, "end", 0, 10),
      vertex(seedLineStartId, seedLineId, "start", 5, 0),
      vertex(seedLineEndId, seedLineId, "end", 5, 10),
      vertex(seedPointVertexId, seedPointId, "point", 3, 4),
      vertex(seedCircleCenterId, seedCircleId, "center", 10, 0),
      vertex(seedArcCenterId, seedArcId, "center", 10, 0),
      vertex(seedArcStartId, seedArcId, "start", 15, 0),
      vertex(seedArcEndId, seedArcId, "end", 10, 5),
      vertex(generatedLineStartId, generatedLineId, "start", -5, 0),
      vertex(generatedLineEndId, generatedLineId, "end", -5, 10),
      vertex(generatedPointVertexId, generatedPointId, "point", -3, 4),
      vertex(generatedCircleCenterId, generatedCircleId, "center", -10, 0),
      vertex(generatedArcCenterId, generatedArcId, "center", -10, 0),
      vertex(generatedArcStartId, generatedArcId, "start", -15, 0),
      vertex(generatedArcEndId, generatedArcId, "end", -10, 5),
    ],
    constraints: [
      dimensionConstraint(
        seedConstraintId,
        seedLineId,
        seedLineStartId,
        seedLineEndId,
        "user",
      ),
      {
        // Touches the axis (not a seed) and therefore must not be copied by
        // the expansion plan.
        id: axisTouchConstraintId,
        kind: "coincident",
        bindings: [
          {
            ref: { kind: "vertex", entityId: seedLineId, vertexId: seedLineStartId, role: "start" },
            role: "a",
          },
          {
            ref: { kind: "vertex", entityId: axisEntityId, vertexId: axisStartVertexId, role: "start" },
            role: "b",
          },
        ],
        origin: "user",
      },
      {
        // Relation-owned generated constraint; never copied by expansion.
        id: generatedConstraintId,
        kind: "horizontal",
        bindings: [
          {
            ref: {
              kind: "vertex",
              entityId: generatedLineId,
              vertexId: generatedLineStartId,
              role: "start",
            },
            role: "a",
          },
          {
            ref: {
              kind: "vertex",
              entityId: generatedLineId,
              vertexId: generatedLineEndId,
              role: "end",
            },
            role: "b",
          },
        ],
        origin: "constructor",
      },
    ],
    externalRefs: [],
    origin: { featureInstanceId },
    editRelations: [
      {
        id: relationId,
        kind: "mirror",
        name: "Mirror 1",
        seedEntityIds: [seedLineId, seedPointId, seedCircleId, seedArcId],
        mirrorLine: { kind: "sketchLine", entityId: axisEntityId },
        instances: [
          {
            index: 0,
            instanceKey: sketchRelationInstanceKey(relationId, 0),
            state: "active",
            seedEntityIds: [seedLineId, seedPointId, seedCircleId, seedArcId],
            entityIds: [generatedLineId, generatedPointId, generatedCircleId, generatedArcId],
            vertexIds: [
              generatedLineStartId,
              generatedLineEndId,
              generatedPointVertexId,
              generatedCircleCenterId,
              generatedArcCenterId,
              generatedArcStartId,
              generatedArcEndId,
            ],
            constraintIds: [generatedConstraintId],
          },
        ],
      },
    ],
    ...overrides,
  };
}

/** Relation-free v2 fixture (axis + seeds only) for canonical-empty tests. */
function plainDefinition(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  const base = relationDefinition();
  const entities = (base.entities as Record<string, unknown>[]).filter(
    (entity) => entity.origin !== "relation",
  );
  const entityIds = new Set(entities.map((entity) => entity.id));
  const vertices = (base.vertices as Record<string, unknown>[]).filter((entry) =>
    entityIds.has(entry.ownerEntityId),
  );
  const constraints = (base.constraints as Record<string, unknown>[]).filter(
    (constraint) => constraint.id !== generatedConstraintId,
  );
  const { editRelations: _editRelations, ...withoutRelations } = base;
  void _editRelations;
  return {
    ...withoutRelations,
    entities,
    vertices,
    constraints,
    ...overrides,
  };
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function withRelation(
  definition: Record<string, unknown>,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const next = clone(definition);
  const relations = next.editRelations as Record<string, unknown>[];
  relations[0] = { ...relations[0], ...patch };
  return next;
}

function withInstance(
  definition: Record<string, unknown>,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const next = clone(definition);
  const relation = (next.editRelations as Record<string, unknown>[])[0];
  const instances = relation.instances as Record<string, unknown>[];
  instances[0] = { ...instances[0], ...patch };
  return next;
}

function withEntity(
  definition: Record<string, unknown>,
  entityId: string,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const next = clone(definition);
  const entities = next.entities as Record<string, unknown>[];
  next.entities = entities.map((entity) =>
    entity.id === entityId ? { ...entity, ...patch } : entity,
  );
  return next;
}

function unwrap<T>(result: SketchContractResult<T>): T {
  if (result.ok === false) {
    throw new Error(
      `Expected success, got: ${result.diagnostics.map((entry) => entry.code).join(", ")}`,
    );
  }
  return result.value;
}

function expandMirrorPlan(
  definition: SketchDefinitionV2,
  relation: SketchRelationId = relationId,
): SketchMirrorExpansionPlanV1 {
  const plan = unwrap(expandSketchRelationPlan(definition, relation));
  if (plan.relationKind !== "mirror") {
    throw new Error(`expected a mirror plan, got ${plan.relationKind}`);
  }
  return plan;
}

function expandLinearPatternPlan(
  definition: SketchDefinitionV2,
  relation: SketchRelationId,
): SketchLinearPatternExpansionPlanV1 {
  const plan = unwrap(expandSketchRelationPlan(definition, relation));
  if (plan.relationKind !== "linearPattern") {
    throw new Error(`expected a linear pattern plan, got ${plan.relationKind}`);
  }
  return plan;
}

function expandCircularPatternPlan(
  definition: SketchDefinitionV2,
  relation: SketchRelationId,
): SketchCircularPatternExpansionPlanV1 {
  const plan = unwrap(expandSketchRelationPlan(definition, relation));
  if (plan.relationKind !== "circularPattern") {
    throw new Error(`expected a circular pattern plan, got ${plan.relationKind}`);
  }
  return plan;
}

function failureCodes<T>(result: SketchContractResult<T>): string[] {
  if (result.ok) throw new Error("Expected failure");
  return result.diagnostics.map((entry) => entry.code);
}

function parseFixture(
  definition: Record<string, unknown> = relationDefinition(),
): SketchDefinitionV2 {
  return unwrap(parseSketchDefinitionV2(definition));
}

/** Mutable JSON copy of a parsed design for negative expansion fixtures. */
function mutableDesign(definition: SketchDefinitionV2): Record<string, unknown> {
  return clone(definition) as unknown as Record<string, unknown>;
}

function asDesign(value: Record<string, unknown>): SketchDefinitionV2 {
  return value as unknown as SketchDefinitionV2;
}

// ---------------------------------------------------------------------------
// Vocabulary / ledger helpers
// ---------------------------------------------------------------------------

describe("sketch relation vocabulary", () => {
  it("exposes the draft schema version and canonical instance key derivation", () => {
    expect(SKETCH_RELATION_SCHEMA_VERSION).toBe("map-sketch-relation/1");
    expect(sketchRelationInstanceKey(relationId, 0)).toBe(`${relationId}:0`);
    expect(sketchRelationInstanceKey(relationId, 7)).toBe(`${relationId}:7`);
  });

  it("treats only active instances as expandable", () => {
    const base = {
      index: 0,
      instanceKey: sketchRelationInstanceKey(relationId, 0),
      seedEntityIds: [] as SketchEntityId[],
      entityIds: [] as SketchEntityId[],
      vertexIds: [] as SketchVertexId[],
      constraintIds: [] as SketchConstraintId[],
    };
    expect(isSketchRelationInstanceActive({ ...base, state: "active" })).toBe(true);
    expect(isSketchRelationInstanceActive({ ...base, state: "skipped" })).toBe(false);
    expect(isSketchRelationInstanceActive({ ...base, state: "tombstoned" })).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Strict design parser / ledger invariants
// ---------------------------------------------------------------------------

describe("SketchDefinitionV2.editRelations parser", () => {
  it("parses and round-trips a Mirror ledger with origin relation entities", () => {
    const definition = parseFixture();
    expect(definition.editRelations).toBeDefined();
    const relation = definition.editRelations?.[0];
    expect(relation.id).toBe(relationId);
    expect(relation.kind).toBe("mirror");
    expect(relation.seedEntityIds).toEqual([
      seedLineId,
      seedPointId,
      seedCircleId,
      seedArcId,
    ]);
    expect(relation.instances).toHaveLength(1);
    expect(relation.instances[0]?.instanceKey).toBe(`${relationId}:0`);
    expect(relation.instances[0]?.state).toBe("active");
    const generated = definition.entities.filter((entity) => entity.origin === "relation");
    expect(generated.map((entity) => entity.id)).toEqual([
      generatedLineId,
      generatedPointId,
      generatedCircleId,
      generatedArcId,
    ]);

    const cold = unwrap(parseSketchDefinitionV2(JSON.parse(JSON.stringify(definition))));
    expect(sketchCanonicalJson(cold)).toBe(sketchCanonicalJson(definition));
  });

  it("treats an absent editRelations key and an empty array as the same canonical design", () => {
    const absent = unwrap(parseSketchDefinitionV2(plainDefinition()));
    const empty = unwrap(
      parseSketchDefinitionV2(plainDefinition({ editRelations: [] })),
    );
    expect(absent.editRelations).toBeUndefined();
    expect(empty.editRelations).toBeUndefined();
    expect(sketchCanonicalJson(empty)).toBe(sketchCanonicalJson(absent));
    expect(sketchContentDigest(empty)).toBe(sketchContentDigest(absent));
  });

  it("includes relation facts in the canonical designHash input", () => {
    const active = parseFixture();
    const renamed = unwrap(
      parseSketchDefinitionV2(
        withRelation(relationDefinition(), { name: "Mirror 2" }),
      ),
    );
    expect(sketchContentDigest(renamed)).not.toBe(sketchContentDigest(active));

    const skipped = unwrap(
      parseSketchDefinitionV2(
        withInstance(relationDefinition(), { state: "skipped" }),
      ),
    );
    expect(sketchContentDigest(skipped)).not.toBe(sketchContentDigest(active));
    expect(skipped.editRelations?.[0]?.instances[0]?.state).toBe("skipped");
  });

  it("accepts skipped/tombstoned ledger records without reviving them", () => {
    for (const state of ["skipped", "tombstoned"] as const) {
      const definition = parseFixture(withInstance(relationDefinition(), { state }));
      const instance = definition.editRelations?.[0]?.instances[0];
      expect(instance?.state).toBe(state);
      expect(instance?.entityIds).toHaveLength(4);
    }
  });

  it("rejects unknown keys at relation, instance and mirror-line level", () => {
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          withRelation(relationDefinition(), { extra: true }),
        ),
      ),
    ).toContain("sketch/invalid-value");
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          withInstance(relationDefinition(), { extra: true }),
        ),
      ),
    ).toContain("sketch/invalid-value");
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          withRelation(relationDefinition(), {
            mirrorLine: { kind: "sketchLine", entityId: axisEntityId, extra: true },
          }),
        ),
      ),
    ).toContain("sketch/invalid-value");
  });

  it("rejects duplicate relation ids and malformed instance keys/indexes", () => {
    const duplicated = clone(relationDefinition());
    const relations = duplicated.editRelations as Record<string, unknown>[];
    relations.push(clone(relations[0]));
    expect(failureCodes(parseSketchDefinitionV2(duplicated))).toContain(
      "sketch/duplicate-id",
    );

    expect(
      failureCodes(
        parseSketchDefinitionV2(
          withInstance(relationDefinition(), { instanceKey: `${relationId}:1` }),
        ),
      ),
    ).toContain("sketch/relation-invalid");
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          withInstance(relationDefinition(), { index: 1 }),
        ),
      ),
    ).toContain("sketch/relation-invalid");
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          withInstance(relationDefinition(), { state: "disabled" }),
        ),
      ),
    ).toContain("sketch/invalid-value");
  });

  it("rejects nested seeds, orphan generated entities and non-relation generated entities", () => {
    const nested = withRelation(relationDefinition(), {
      seedEntityIds: [generatedLineId],
    });
    const nestedInstance = (nested.editRelations as Record<string, unknown>[])[0]
      ?.instances as Record<string, unknown>[];
    nestedInstance[0] = { ...nestedInstance[0], seedEntityIds: [generatedLineId] };
    expect(failureCodes(parseSketchDefinitionV2(nested))).toContain(
      "sketch/relation-cycle",
    );

    const orphan = clone(relationDefinition());
    (orphan.entities as Record<string, unknown>[]).push({
      id: cid(0x90),
      kind: "point",
      class: "normal",
      origin: "relation",
      vertexIds: [],
      geometry: { kind: "point", position: { x: 1, y: 2 } },
    });
    expect(failureCodes(parseSketchDefinitionV2(orphan))).toContain(
      "sketch/relation-invalid",
    );

    expect(
      failureCodes(
        parseSketchDefinitionV2(
          withEntity(relationDefinition(), generatedLineId, { origin: "user" }),
        ),
      ),
    ).toContain("sketch/relation-invalid");
  });

  it("rejects generated entities that reference vertices outside the ledger", () => {
    const next = clone(relationDefinition());
    const extraVertexId = cid(0xb0);
    const entities = next.entities as Record<string, unknown>[];
    const generatedLine = entities.find((entity) => entity.id === generatedLineId);
    if (generatedLine !== undefined) {
      (generatedLine.vertexIds as string[]).push(extraVertexId);
    }
    (next.vertices as Record<string, unknown>[]).push({
      id: extraVertexId,
      ownerEntityId: generatedLineId,
      role: { vertex: 0 },
      nominal: { x: -5, y: 5 },
      nominalSource: "user",
    });
    expect(failureCodes(parseSketchDefinitionV2(next))).toContain(
      "sketch/relation-invalid",
    );
  });

  it("rejects generated constraints that are not constructor-origin", () => {
    const next = clone(relationDefinition());
    const constraints = next.constraints as Record<string, unknown>[];
    const generated = constraints.find((entry) => entry.id === generatedConstraintId);
    if (generated !== undefined) generated.origin = "user";
    expect(failureCodes(parseSketchDefinitionV2(next))).toContain(
      "sketch/relation-owned-edit",
    );
  });

  it("rejects unsupported reserved kinds and external mirror lines fail-closed", () => {
    const slot = withRelation(relationDefinition(), {
      kind: "slot",
      centerlineGroups: [],
      width: 10,
      widthMode: "linear",
      cap: "round",
    });
    expect(failureCodes(parseSketchDefinitionV2(slot))).toContain(
      "sketch/unsupported-relation-kind",
    );

    // A supported pattern kind still carrying mirror-only fields is rejected by
    // the strict unknown-key gate (no silent fallback).
    const linearWithMirrorShape = withRelation(relationDefinition(), {
      kind: "linearPattern",
      direction: { kind: "angle", angleRad: 0 },
      distance: 10,
      count: 2,
    });
    expect(failureCodes(parseSketchDefinitionV2(linearWithMirrorShape))).toContain(
      "sketch/invalid-value",
    );

    const external = withRelation(relationDefinition(), {
      mirrorLine: { kind: "external", ref: {} },
    });
    expect(failureCodes(parseSketchDefinitionV2(external))).toContain(
      "sketch/relation-seed-unsupported",
    );
  });

  it("rejects unsupported seed kinds (ellipse) and annotation seeds", () => {
    const withEllipse = clone(relationDefinition());
    (withEllipse.entities as Record<string, unknown>[]).push({
      id: cid(0xa0),
      kind: "ellipse",
      class: "normal",
      origin: "user",
      vertexIds: [cid(0xa1)],
      geometry: {
        kind: "ellipse",
        center: { x: 1, y: 1 },
        majorRadius: 2,
        minorRadius: 1,
        rotation: 0,
      },
    });
    (withEllipse.vertices as Record<string, unknown>[]).push({
      id: cid(0xa1),
      ownerEntityId: cid(0xa0),
      role: "center",
      nominal: { x: 1, y: 1 },
      nominalSource: "user",
    });
    const relation = (withEllipse.editRelations as Record<string, unknown>[])[0];
    (relation.seedEntityIds as string[]).push(cid(0xa0));
    const instance = (relation.instances as Record<string, unknown>[])[0];
    (instance.seedEntityIds as string[]).push(cid(0xa0));
    expect(failureCodes(parseSketchDefinitionV2(withEllipse))).toContain(
      "sketch/relation-seed-unsupported",
    );

    expect(
      failureCodes(
        parseSketchDefinitionV2(
          withEntity(relationDefinition(), seedLineId, { class: "annotation" }),
        ),
      ),
    ).toContain("sketch/relation-seed-unsupported");
  });

  it("rejects non-canonical IDs, duplicate generated IDs, sparse arrays and limits", () => {
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          withRelation(relationDefinition(), { id: "relation-1" }),
        ),
      ),
    ).toContain("sketch/invalid-value");

    expect(
      failureCodes(
        parseSketchDefinitionV2(
          withInstance(relationDefinition(), {
            entityIds: [generatedLineId, generatedLineId],
          }),
        ),
      ),
    ).toContain("sketch/duplicate-id");

    const sparse = clone(relationDefinition());
    const sparseRelation = (sparse.editRelations as Record<string, unknown>[])[0];
    sparseRelation.instances = new Array(1);
    expect(failureCodes(parseSketchDefinitionV2(sparse))).toContain(
      "sketch/invalid-value",
    );

    const tooManySeeds = clone(relationDefinition());
    const limited = (tooManySeeds.editRelations as Record<string, unknown>[])[0];
    limited.seedEntityIds = Array.from(
      { length: SKETCH_RELATION_MAX_REFERENCED_SEEDS + 1 },
      (_value, index) => cid(0x1000 + index),
    );
    expect(failureCodes(parseSketchDefinitionV2(tooManySeeds))).toContain(
      "sketch/relation-limit",
    );
  });

  it("rejects non-empty shared generated lists for Mirror", () => {
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          withRelation(relationDefinition(), {
            sharedEntityIds: [generatedLineId],
          }),
        ),
      ),
    ).toContain("sketch/relation-invalid");
  });

  it("keeps relation rows out of the v1 dual-read path", () => {
    const legacyPlane = {
      reference: {
        kind: "plane",
        scope: {
          documentRef: { documentToken: "doc-token-1" },
          workspaceRef: { workspaceId: "workspace-1", kind: "partStudio" },
          versionRef: { kind: "pinned", changesetId: "changeset-1" },
          configContext: defaultConfig,
        },
      },
    };
    const v1 = clone(plainDefinition());
    v1.paramsVersion = 1;
    v1.plane = legacyPlane;
    v1.editRelations = [];
    const codes = failureCodes(validateSketchDefinition(v1));
    expect(codes).toContain("sketch/invalid-envelope");

    const v1RelationOrigin = clone(plainDefinition());
    v1RelationOrigin.paramsVersion = 1;
    v1RelationOrigin.plane = legacyPlane;
    const entities = v1RelationOrigin.entities as Record<string, unknown>[];
    entities[1] = { ...entities[1], origin: "relation" };
    const relationOriginCodes = failureCodes(validateSketchDefinition(v1RelationOrigin));
    expect(relationOriginCodes).toContain("sketch/unsupported-legacy-kind");
  });

  it("parses relations directly with the exported strict parser", () => {
    const definition = parseFixture();
    const result = parseSketchEditRelationsV1(
      clone(relationDefinition()).editRelations,
      {
        entities: definition.entities,
        vertices: definition.vertices,
        constraints: definition.constraints,
      },
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.value).toHaveLength(1);
      expect(result.value[0]?.kind).toBe("mirror");
    }
    const failing = parseSketchEditRelationsV1("not-an-array", {
      entities: definition.entities,
      vertices: definition.vertices,
      constraints: definition.constraints,
    });
    expect(failing.ok).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// Mirror expansion plan
// ---------------------------------------------------------------------------

describe("expandSketchRelationPlan (mirror)", () => {
  it("reflects line/point/circle/arc geometry and maps vertex identities", () => {
    const definition = parseFixture();
    const plan = expandMirrorPlan(definition);
    expect(plan.planVersion).toBe(SKETCH_RELATION_EXPANSION_PLAN_VERSION);
    expect(plan.relationKind).toBe("mirror");
    expect(plan.mirrorLineEntityId).toBe(axisEntityId);
    expect(plan.mirrorLine).toEqual({
      start: { x: 0, y: -10 },
      end: { x: 0, y: 10 },
    });
    expect(plan.instances).toHaveLength(1);
    const instance = plan.instances[0];
    expect(instance?.index).toBe(0);
    expect(instance?.instanceKey).toBe(`${relationId}:0`);
    expect(instance?.state).toBe("active");
    expect(instance?.entities.map((entity) => entity.seedEntityId)).toEqual([
      seedLineId,
      seedPointId,
      seedCircleId,
      seedArcId,
    ]);

    const [line, point, circle, arc] = instance?.entities ?? [];
    expect(line?.generatedKey).toBe(`${relationId}:0:entity:${seedLineId}`);
    expect(line?.geometry).toEqual({
      kind: "line",
      start: { x: -5, y: 0 },
      end: { x: -5, y: 10 },
    });
    expect(line?.vertexKeys).toEqual([
      `${relationId}:0:vertex:${seedLineStartId}`,
      `${relationId}:0:vertex:${seedLineEndId}`,
    ]);
    expect(point?.geometry).toEqual({
      kind: "point",
      position: { x: -3, y: 4 },
    });
    expect(circle?.geometry).toEqual({
      kind: "circle",
      center: { x: -10, y: 0 },
      radius: 5,
    });
    const arcGeometry = arc?.geometry;
    expect(arcGeometry?.kind).toBe("arc");
    if (arcGeometry?.kind === "arc") {
      expect(arcGeometry.center).toEqual({ x: -10, y: 0 });
      expect(arcGeometry.radius).toBe(5);
      expect(arcGeometry.startAngle).toBeCloseTo(Math.PI, 12);
      expect(arcGeometry.endAngle).toBeCloseTo(Math.PI / 2, 12);
    }

    const vertexBySeed = new Map(
      (instance?.vertices ?? []).map((entry) => [entry.seedVertexId, entry]),
    );
    expect(vertexBySeed.get(seedLineStartId)?.nominal).toEqual({ x: -5, y: 0 });
    expect(vertexBySeed.get(seedLineEndId)?.nominal).toEqual({ x: -5, y: 10 });
    expect(vertexBySeed.get(seedPointVertexId)?.nominal).toEqual({ x: -3, y: 4 });
    expect(vertexBySeed.get(seedCircleCenterId)?.nominal).toEqual({ x: -10, y: 0 });
    expect(vertexBySeed.get(seedArcStartId)?.nominal).toEqual({ x: -15, y: 0 });
    expect(vertexBySeed.get(seedArcEndId)?.nominal).toEqual({ x: -10, y: 5 });
    expect(vertexBySeed.get(seedArcCenterId)?.owners).toEqual([
      { generatedEntityKey: `${relationId}:0:entity:${seedArcId}`, role: "center" },
    ]);
  });

  it("reflects a point and arc across a slanted axis with endpoint identity mapping", () => {
    const definition = parseFixture();
    const slanted = mutableDesign(definition);
    const entities = slanted.entities as Record<string, unknown>[];
    slanted.entities = entities.map((entity) =>
      entity.id === axisEntityId
        ? {
            ...entity,
            geometry: { kind: "line", start: { x: 0, y: 0 }, end: { x: 10, y: 10 } },
          }
        : entity,
    );
    const relations = slanted.editRelations as Record<string, unknown>[];
    relations[0] = {
      ...relations[0],
      seedEntityIds: [seedPointId, seedArcId],
    };
    const plan = unwrap(
      expandSketchRelationPlan(asDesign(slanted), relationId),
    );
    const instance = plan.instances[0];
    expect(instance?.entities.map((entity) => entity.seedEntityId)).toEqual([
      seedPointId,
      seedArcId,
    ]);
    const point = instance?.entities[0];
    expect(point?.geometry.kind).toBe("point");
    if (point?.geometry.kind === "point") {
      expect(point.geometry.position.x).toBeCloseTo(4, 12);
      expect(point.geometry.position.y).toBeCloseTo(3, 12);
    }
    const arc = instance?.entities[1];
    expect(arc?.geometry.kind).toBe("arc");
    if (arc?.geometry.kind === "arc") {
      expect(arc.geometry.center.x).toBeCloseTo(0, 12);
      expect(arc.geometry.center.y).toBeCloseTo(10, 12);
      expect(arc.geometry.startAngle).toBeCloseTo(Math.PI / 2, 12);
      expect(arc.geometry.endAngle).toBeCloseTo(0, 12);
    }
    const vertices = new Map(
      (instance?.vertices ?? []).map((entry) => [entry.seedVertexId, entry]),
    );
    expect(vertices.get(seedPointVertexId)?.nominal.x).toBeCloseTo(4, 12);
    expect(vertices.get(seedPointVertexId)?.nominal.y).toBeCloseTo(3, 12);
    expect(vertices.get(seedArcStartId)?.nominal.x).toBeCloseTo(0, 12);
    expect(vertices.get(seedArcStartId)?.nominal.y).toBeCloseTo(15, 12);
    expect(vertices.get(seedArcEndId)?.nominal.x).toBeCloseTo(5, 12);
    expect(vertices.get(seedArcEndId)?.nominal.y).toBeCloseTo(10, 12);
  });

  it("copies only seed-internal constraints with generated binding keys", () => {
    const definition = parseFixture();
    const plan = unwrap(expandSketchRelationPlan(definition, relationId));
    const instance = plan.instances[0];
    expect(instance?.constraints).toHaveLength(1);
    const copied = instance?.constraints[0];
    expect(copied?.seedConstraintId).toBe(seedConstraintId);
    expect(copied?.origin).toBe("constructor");
    expect(copied?.groupId).toBe(`${relationId}:0`);
    expect(copied?.generatedKey).toBe(`${relationId}:0:constraint:${seedConstraintId}`);
    expect(copied?.dimension).toBeDefined();
    expect(copied?.bindings).toHaveLength(2);
    expect(copied?.bindings[0]?.ref).toEqual({
      kind: "vertex",
      generatedVertexKey: `${relationId}:0:vertex:${seedLineStartId}`,
      generatedEntityKey: `${relationId}:0:entity:${seedLineId}`,
      seedEntityId: seedLineId,
      seedVertexId: seedLineStartId,
      role: "start",
    });
    // The axis-touching user constraint and the relation-owned generated
    // constraint are never copied.
    const copiedSeedIds = instance?.constraints.map((entry) => entry.seedConstraintId);
    expect(copiedSeedIds).not.toContain(axisTouchConstraintId);
    expect(copiedSeedIds).not.toContain(generatedConstraintId);
  });

  it("is deterministic and never mutates the input design", () => {
    const definition = parseFixture();
    const before = sketchCanonicalJson(definition);
    const first = unwrap(expandSketchRelationPlan(definition, relationId));
    const second = unwrap(expandSketchRelationPlan(definition, relationId));
    expect(sketchCanonicalJson(first)).toBe(sketchCanonicalJson(second));
    expect(sketchCanonicalJson(definition)).toBe(before);
  });

  it("expands nothing for skipped or tombstoned instances", () => {
    for (const state of ["skipped", "tombstoned"] as const) {
      const definition = parseFixture(
        withInstance(relationDefinition(), { state }),
      );
      const plan = unwrap(expandSketchRelationPlan(definition, relationId));
      expect(plan.instances).toEqual([]);
    }
  });

  it("fails with no plan for missing relations and unsupported kinds", () => {
    const definition = parseFixture();
    expect(
      failureCodes(
        expandSketchRelationPlan(definition, cid(0xdead) as SketchRelationId),
      ),
    ).toContain("sketch/relation-invalid");

    const slot = mutableDesign(definition);
    const slotRelations = slot.editRelations as Record<string, unknown>[];
    slotRelations[0] = { ...slotRelations[0], kind: "slot" };
    expect(failureCodes(expandSketchRelationPlan(asDesign(slot), relationId))).toContain(
      "sketch/unsupported-relation-kind",
    );

    // A linearPattern row without its pattern parameters is now a supported
    // kind with an invalid shape (no partial plan).
    const malformedLinear = mutableDesign(definition);
    const malformedRelations = malformedLinear.editRelations as Record<string, unknown>[];
    malformedRelations[0] = { ...malformedRelations[0], kind: "linearPattern" };
    expect(
      failureCodes(expandSketchRelationPlan(asDesign(malformedLinear), relationId)),
    ).toContain("sketch/relation-invalid");
  });

  it("fails for nested seeds, external axes and non-line/degenerate/seed axes", () => {
    const definition = parseFixture();
    const nested = mutableDesign(definition);
    const nestedRelations = nested.editRelations as Record<string, unknown>[];
    nestedRelations[0] = {
      ...nestedRelations[0],
      seedEntityIds: [generatedLineId],
    };
    expect(failureCodes(expandSketchRelationPlan(asDesign(nested), relationId))).toContain(
      "sketch/relation-cycle",
    );

    const external = mutableDesign(definition);
    const externalRelations = external.editRelations as Record<string, unknown>[];
    externalRelations[0] = {
      ...externalRelations[0],
      mirrorLine: { kind: "external", ref: {} },
    };
    expect(failureCodes(expandSketchRelationPlan(asDesign(external), relationId))).toContain(
      "sketch/relation-seed-unsupported",
    );

    const nonLine = mutableDesign(definition);
    const nonLineRelations = nonLine.editRelations as Record<string, unknown>[];
    nonLineRelations[0] = {
      ...nonLineRelations[0],
      mirrorLine: { kind: "sketchLine", entityId: seedCircleId },
    };
    expect(failureCodes(expandSketchRelationPlan(asDesign(nonLine), relationId))).toContain(
      "sketch/relation-invalid",
    );

    const seedAxis = mutableDesign(definition);
    const seedAxisRelations = seedAxis.editRelations as Record<string, unknown>[];
    seedAxisRelations[0] = {
      ...seedAxisRelations[0],
      mirrorLine: { kind: "sketchLine", entityId: seedLineId },
    };
    expect(failureCodes(expandSketchRelationPlan(asDesign(seedAxis), relationId))).toContain(
      "sketch/relation-invalid",
    );
  });

  it("fails for duplicate or malformed seed/instance ledgers", () => {
    const definition = parseFixture();
    const duplicatedSeed = mutableDesign(definition);
    const duplicatedRelations = duplicatedSeed.editRelations as Record<string, unknown>[];
    duplicatedRelations[0] = {
      ...duplicatedRelations[0],
      seedEntityIds: [seedLineId, seedPointId, seedLineId],
    };
    expect(
      failureCodes(expandSketchRelationPlan(asDesign(duplicatedSeed), relationId)),
    ).toContain("sketch/relation-invalid");

    const malformedInstance = mutableDesign(definition);
    const instanceRelations = malformedInstance.editRelations as Record<string, unknown>[];
    const instances = instanceRelations[0]?.instances as Record<string, unknown>[];
    instanceRelations[0] = {
      ...instanceRelations[0],
      instances: [{ ...instances[0], index: 1 }],
    };
    expect(
      failureCodes(expandSketchRelationPlan(asDesign(malformedInstance), relationId)),
    ).toContain("sketch/relation-invalid");
  });

  it("fails for seed geometry on the axis and for exact self-overlap", () => {
    const definition = parseFixture();
    const onAxis = mutableDesign(definition);
    const onAxisEntities = onAxis.entities as Record<string, unknown>[];
    onAxis.entities = onAxisEntities.map((entity) =>
      entity.id === seedPointId
        ? { ...entity, geometry: { kind: "point", position: { x: 0, y: 5 } } }
        : entity,
    );
    const onAxisVertices = onAxis.vertices as Record<string, unknown>[];
    onAxis.vertices = onAxisVertices.map((entry) =>
      entry.id === seedPointVertexId
        ? { ...entry, nominal: { x: 0, y: 5 } }
        : entry,
    );
    expect(failureCodes(expandSketchRelationPlan(asDesign(onAxis), relationId))).toContain(
      "sketch/relation-invalid",
    );

    const selfOverlap = mutableDesign(definition);
    const selfOverlapEntities = selfOverlap.entities as Record<string, unknown>[];
    selfOverlap.entities = selfOverlapEntities.map((entity) =>
      entity.id === seedLineId
        ? {
            ...entity,
            geometry: { kind: "line", start: { x: -5, y: 5 }, end: { x: 5, y: 5 } },
          }
        : entity,
    );
    expect(failureCodes(expandSketchRelationPlan(asDesign(selfOverlap), relationId))).toContain(
      "sketch/relation-invalid",
    );
  });
});

// ---------------------------------------------------------------------------
// Pattern fixtures (point/line seed; coordinates stay exact and readable)
// ---------------------------------------------------------------------------

const patternRelationId = cid(0x300) as SketchRelationId;
const patternSeedEntityId = cid(0x301) as SketchEntityId;
const patternSeedVertexId = cid(0x302) as SketchVertexId;
const patternSeedEndVertexId = cid(0x303) as SketchVertexId;

interface SketchPoint2Like {
  readonly x: number;
  readonly y: number;
}

interface PatternFixtureOptions {
  readonly count?: number;
  readonly recordIndexes?: readonly number[];
  readonly states?: Readonly<Record<number, SketchRelationInstanceState>>;
  readonly seedPosition?: SketchPoint2Like;
  readonly seedKind?: "point" | "line";
  readonly extraEntities?: readonly Record<string, unknown>[];
  readonly extraVertices?: readonly Record<string, unknown>[];
}

function patternDefinition(
  kind: "linearPattern" | "circularPattern",
  parameters: Record<string, unknown>,
  options: PatternFixtureOptions = {},
): Record<string, unknown> {
  const count = options.count ?? 3;
  const recordIndexes =
    options.recordIndexes ??
    Array.from({ length: Math.max(0, count - 1) }, (_value, index) => index + 1);
  const seedPosition = options.seedPosition ?? { x: 10, y: 0 };
  const seedKind = options.seedKind ?? "point";
  const entities: Record<string, unknown>[] = [];
  const vertices: Record<string, unknown>[] = [];
  const instances: Record<string, unknown>[] = [];

  if (seedKind === "line") {
    entities.push({
      id: patternSeedEntityId,
      kind: "line",
      class: "normal",
      origin: "user",
      vertexIds: [patternSeedVertexId, patternSeedEndVertexId],
      geometry: {
        kind: "line",
        start: seedPosition,
        end: { x: seedPosition.x, y: seedPosition.y + 10 },
      },
    });
    vertices.push(
      vertex(patternSeedVertexId, patternSeedEntityId, "start", seedPosition.x, seedPosition.y),
      vertex(
        patternSeedEndVertexId,
        patternSeedEntityId,
        "end",
        seedPosition.x,
        seedPosition.y + 10,
      ),
    );
  } else {
    entities.push({
      id: patternSeedEntityId,
      kind: "point",
      class: "normal",
      origin: "user",
      vertexIds: [patternSeedVertexId],
      geometry: { kind: "point", position: seedPosition },
    });
    vertices.push(
      vertex(patternSeedVertexId, patternSeedEntityId, "point", seedPosition.x, seedPosition.y),
    );
  }

  for (const index of recordIndexes) {
    const entityId = cid(0x400 + index) as SketchEntityId;
    if (seedKind === "line") {
      const startVertexId = cid(0x500 + index * 2) as SketchVertexId;
      const endVertexId = cid(0x501 + index * 2) as SketchVertexId;
      entities.push({
        id: entityId,
        kind: "line",
        class: "normal",
        origin: "relation",
        vertexIds: [startVertexId, endVertexId],
        geometry: {
          kind: "line",
          start: { x: 100 + index, y: 0 },
          end: { x: 100 + index, y: 10 },
        },
      });
      vertices.push(
        vertex(startVertexId, entityId, "start", 100 + index, 0),
        vertex(endVertexId, entityId, "end", 100 + index, 10),
      );
      instances.push({
        index,
        instanceKey: sketchRelationInstanceKey(patternRelationId, index),
        state: options.states?.[index] ?? "active",
        seedEntityIds: [patternSeedEntityId],
        entityIds: [entityId],
        vertexIds: [startVertexId, endVertexId],
        constraintIds: [],
      });
    } else {
      const vertexId = cid(0x500 + index) as SketchVertexId;
      entities.push({
        id: entityId,
        kind: "point",
        class: "normal",
        origin: "relation",
        vertexIds: [vertexId],
        geometry: { kind: "point", position: { x: 100 + index, y: 0 } },
      });
      vertices.push(vertex(vertexId, entityId, "point", 100 + index, 0));
      instances.push({
        index,
        instanceKey: sketchRelationInstanceKey(patternRelationId, index),
        state: options.states?.[index] ?? "active",
        seedEntityIds: [patternSeedEntityId],
        entityIds: [entityId],
        vertexIds: [vertexId],
        constraintIds: [],
      });
    }
  }

  return {
    sketchId,
    paramsVersion: 2,
    plane: { ref: planeRef(), resolvedFrame: planeFrame },
    unitSystem: { length: "mm", angle: "rad" },
    entities: [...entities, ...(options.extraEntities ?? [])],
    vertices: [...vertices, ...(options.extraVertices ?? [])],
    constraints: [],
    externalRefs: [],
    origin: { featureInstanceId },
    editRelations: [
      {
        id: patternRelationId,
        kind,
        seedEntityIds: [patternSeedEntityId],
        ...parameters,
        instances,
      },
    ],
  };
}

function linearPointDefinition(options: PatternFixtureOptions = {}): Record<string, unknown> {
  const count = options.count ?? 3;
  return patternDefinition(
    "linearPattern",
    { direction: { kind: "angle", angleRad: 0 }, distance: 10, count },
    { ...options, count },
  );
}

function circularPointDefinition(options: PatternFixtureOptions = {}): Record<string, unknown> {
  const count = options.count ?? 3;
  return patternDefinition(
    "circularPattern",
    {
      center: { kind: "nominal", point: { x: 0, y: 0 } },
      angle: Math.PI,
      count,
      equalSpacing: false,
    },
    { ...options, count },
  );
}

function patchPatternRelation(
  definition: Record<string, unknown>,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const relations = definition.editRelations as Record<string, unknown>[];
  relations[0] = { ...relations[0], ...patch };
  return definition;
}

function patchPatternInstance(
  definition: Record<string, unknown>,
  instanceSlot: number,
  patch: Record<string, unknown>,
): Record<string, unknown> {
  const relations = definition.editRelations as Record<string, unknown>[];
  const instances = relations[0]?.instances as Record<string, unknown>[];
  instances[instanceSlot] = { ...instances[instanceSlot], ...patch };
  return definition;
}

function setPatternSeeds(
  definition: Record<string, unknown>,
  seedEntityIds: readonly string[],
): Record<string, unknown> {
  const relations = definition.editRelations as Record<string, unknown>[];
  relations[0] = { ...relations[0], seedEntityIds };
  for (const instance of relations[0]?.instances as Record<string, unknown>[]) {
    instance.seedEntityIds = seedEntityIds;
  }
  return definition;
}

function patternEntityPosition(
  plan: ReturnType<typeof expandLinearPatternPlan> | ReturnType<typeof expandCircularPatternPlan>,
  index: number,
): SketchPoint2Like | undefined {
  const instance = plan.instances.find((candidate) => candidate.index === index);
  const geometry = instance?.entities[0]?.geometry;
  if (geometry?.kind === "point") return geometry.position;
  return undefined;
}

// ---------------------------------------------------------------------------
// Linear / circular pattern relation parser
// ---------------------------------------------------------------------------

describe("SketchDefinitionV2.editRelations parser (patterns)", () => {
  it("parses a linear pattern with a same-sketch line direction", () => {
    const directionLineId = cid(0x350) as SketchEntityId;
    const directionStartId = cid(0x351) as SketchVertexId;
    const directionEndId = cid(0x352) as SketchVertexId;
    const definition = patternDefinition(
      "linearPattern",
      {
        direction: { kind: "line", entityId: directionLineId },
        distance: 10,
        count: 3,
      },
      {
        extraEntities: [
          {
            id: directionLineId,
            kind: "line",
            class: "construction",
            origin: "user",
            vertexIds: [directionStartId, directionEndId],
            geometry: { kind: "line", start: { x: 0, y: -10 }, end: { x: 10, y: -10 } },
          },
        ],
        extraVertices: [
          vertex(directionStartId, directionLineId, "start", 0, -10),
          vertex(directionEndId, directionLineId, "end", 10, -10),
        ],
      },
    );
    const design = parseFixture(definition);
    const relation = design.editRelations?.[0];
    expect(relation?.kind).toBe("linearPattern");
    expect(relation?.id).toBe(patternRelationId);
    expect(relation?.instances).toHaveLength(2);
    expect(relation?.instances.map((instance) => instance.instanceKey)).toEqual([
      sketchRelationInstanceKey(patternRelationId, 1),
      sketchRelationInstanceKey(patternRelationId, 2),
    ]);
    if (relation?.kind === "linearPattern") {
      expect(relation.direction).toEqual({ kind: "line", entityId: directionLineId });
      expect(relation.distance).toBe(10);
      expect(relation.count).toBe(3);
    }
    const generated = design.entities.filter((entity) => entity.origin === "relation");
    expect(generated).toHaveLength(2);

    const cold = unwrap(parseSketchDefinitionV2(JSON.parse(JSON.stringify(design))));
    expect(sketchCanonicalJson(cold)).toBe(sketchCanonicalJson(design));
  });

  it("parses a circular pattern with a nominal center and angle semantics", () => {
    const design = parseFixture(circularPointDefinition());
    const relation = design.editRelations?.[0];
    expect(relation?.kind).toBe("circularPattern");
    expect(relation?.instances).toHaveLength(2);
    if (relation?.kind === "circularPattern") {
      expect(relation.center).toEqual({ kind: "nominal", point: { x: 0, y: 0 } });
      expect(relation.angle).toBeCloseTo(Math.PI, 12);
      expect(relation.count).toBe(3);
      expect(relation.equalSpacing).toBe(false);
      expect(relation.reverse).toBeUndefined();
    }
  });

  it("includes pattern parameters and ledger state in the canonical designHash", () => {
    const base = parseFixture(linearPointDefinition());
    const moved = parseFixture(
      patchPatternRelation(linearPointDefinition(), { distance: 20 }),
    );
    expect(sketchContentDigest(moved)).not.toBe(sketchContentDigest(base));

    const skipped = parseFixture(
      patchPatternInstance(linearPointDefinition(), 0, { state: "skipped" }),
    );
    expect(sketchContentDigest(skipped)).not.toBe(sketchContentDigest(base));
    expect(skipped.editRelations?.[0]?.instances[0]?.state).toBe("skipped");
  });

  it("accepts skipped/tombstoned ledger records without reviving them", () => {
    for (const state of ["skipped", "tombstoned"] as const) {
      const design = parseFixture(
        linearPointDefinition({ count: 4, states: { 2: state } }),
      );
      const instance = design.editRelations?.[0]?.instances[1];
      expect(instance?.index).toBe(2);
      expect(instance?.state).toBe(state);
      expect(instance?.entityIds).toHaveLength(1);
    }
  });

  it("accepts out-of-grid active records and restores the same IDs", () => {
    const raw = linearPointDefinition({ count: 2, recordIndexes: [1, 2, 3] });
    const shrunk = parseFixture(raw);
    const entityIdAtThree = shrunk.editRelations?.[0]?.instances[2]?.entityIds[0];
    expect(entityIdAtThree).toBe(cid(0x403));
    expect(shrunk.editRelations?.[0]?.instances.map((instance) => instance.index)).toEqual([
      1, 2, 3,
    ]);

    patchPatternRelation(raw, { count: 3 });
    const restored = parseFixture(raw);
    expect(restored.editRelations?.[0]?.instances[2]?.entityIds[0]).toBe(entityIdAtThree);
    expect(restored.editRelations?.[0]?.instances[2]?.instanceKey).toBe(
      sketchRelationInstanceKey(patternRelationId, 3),
    );
  });

  it("rejects invalid pattern parameters fail-closed", () => {
    const invalidCounts = [1, 2.5, NaN];
    for (const count of invalidCounts) {
      expect(
        failureCodes(
          parseSketchDefinitionV2(patchPatternRelation(linearPointDefinition(), { count })),
        ),
      ).toContain("sketch/relation-invalid");
    }
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          patchPatternRelation(linearPointDefinition(), {
            count: SKETCH_RELATION_MAX_PATTERN_COUNT_PER_DIRECTION + 1,
          }),
        ),
      ),
    ).toContain("sketch/relation-limit");

    for (const distance of [0, -5, NaN, Infinity]) {
      expect(
        failureCodes(
          parseSketchDefinitionV2(
            patchPatternRelation(linearPointDefinition(), { distance }),
          ),
        ),
      ).toContain("sketch/relation-invalid");
    }
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          patchPatternRelation(linearPointDefinition(), {
            distance: SKETCH_RELATION_MAX_PATTERN_DISTANCE + 1,
          }),
        ),
      ),
    ).toContain("sketch/relation-limit");

    expect(
      failureCodes(
        parseSketchDefinitionV2(
          patchPatternRelation(linearPointDefinition(), { centered: true }),
        ),
      ),
    ).toContain("sketch/relation-invalid");
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          patchPatternRelation(linearPointDefinition(), { direction: { kind: "bogus" } }),
        ),
      ),
    ).toContain("sketch/relation-invalid");
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          patchPatternRelation(linearPointDefinition(), {
            direction: { kind: "line", entityId: "not-an-lbid" },
          }),
        ),
      ),
    ).toContain("sketch/invalid-value");
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          patchPatternRelation(linearPointDefinition(), {
            direction: { kind: "line", entityId: cid(0x999) },
          }),
        ),
      ),
    ).toContain("sketch/relation-seed-missing");

    for (const angle of [0, -1, NaN, Math.PI * 2 + 0.5]) {
      expect(
        failureCodes(
          parseSketchDefinitionV2(patchPatternRelation(circularPointDefinition(), { angle })),
        ),
      ).toContain("sketch/relation-invalid");
    }
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          patchPatternRelation(circularPointDefinition({ count: 4 }), {
            angle: Math.PI * 2,
            equalSpacing: false,
          }),
        ),
      ),
    ).toContain("sketch/relation-invalid");
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          patchPatternRelation(circularPointDefinition(), { equalSpacing: "yes" }),
        ),
      ),
    ).toContain("sketch/relation-invalid");
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          patchPatternRelation(circularPointDefinition(), { reverse: "yes" }),
        ),
      ),
    ).toContain("sketch/relation-invalid");
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          patchPatternRelation(circularPointDefinition(), {
            center: { kind: "nominal", point: { x: NaN, y: 0 } },
          }),
        ),
      ),
    ).toContain("sketch/relation-invalid");
    expect(
      failureCodes(
        parseSketchDefinitionV2(
          patchPatternRelation(circularPointDefinition(), {
            center: { kind: "entity", entityId: "not-an-lbid" },
          }),
        ),
      ),
    ).toContain("sketch/invalid-value");

    expect(
      failureCodes(
        parseSketchDefinitionV2(
          patchPatternRelation(linearPointDefinition(), {
            second: {
              direction: { kind: "angle", angleRad: 0 },
              distance: 5,
              count: 2,
            },
          }),
        ),
      ),
    ).toContain("sketch/relation-invalid");

    expect(
      failureCodes(
        parseSketchDefinitionV2(
          patchPatternRelation(
            linearPointDefinition({
              count: SKETCH_RELATION_MAX_PATTERN_COUNT_PER_DIRECTION,
              recordIndexes: [1],
            }),
            {
              second: {
                direction: { kind: "angle", angleRad: Math.PI / 2 },
                distance: 5,
                count: 11,
              },
            },
          ),
        ),
      ),
    ).toContain("sketch/relation-limit");
  });

  it("rejects ledger violations: index 0, ordering, keys, seeds and missing slots", () => {
    const indexZero = linearPointDefinition();
    patchPatternInstance(indexZero, 0, {
      index: 0,
      instanceKey: sketchRelationInstanceKey(patternRelationId, 0),
    });
    expect(failureCodes(parseSketchDefinitionV2(indexZero))).toContain(
      "sketch/relation-invalid",
    );

    const unordered = linearPointDefinition();
    const unorderedInstances = (unordered.editRelations as Record<string, unknown>[])[0]
      ?.instances as Record<string, unknown>[];
    unorderedInstances.reverse();
    expect(failureCodes(parseSketchDefinitionV2(unordered))).toContain(
      "sketch/relation-invalid",
    );

    expect(
      failureCodes(
        parseSketchDefinitionV2(
          patchPatternInstance(linearPointDefinition(), 0, {
            instanceKey: `${patternRelationId}:9`,
          }),
        ),
      ),
    ).toContain("sketch/relation-invalid");

    expect(
      failureCodes(
        parseSketchDefinitionV2(
          patchPatternInstance(linearPointDefinition(), 0, {
            seedEntityIds: [cid(0x499)],
          }),
        ),
      ),
    ).toContain("sketch/relation-invalid");

    expect(
      failureCodes(
        parseSketchDefinitionV2(linearPointDefinition({ count: 3, recordIndexes: [1] })),
      ),
    ).toContain("sketch/relation-invalid");
  });

  it("rejects nested seeds, unsupported seed kinds and non-point centers", () => {
    const nested = linearPointDefinition();
    setPatternSeeds(nested, [cid(0x401)]);
    expect(failureCodes(parseSketchDefinitionV2(nested))).toContain(
      "sketch/relation-cycle",
    );

    const ellipseId = cid(0x470) as SketchEntityId;
    const ellipseVertexId = cid(0x471) as SketchVertexId;
    const ellipse = linearPointDefinition({
      extraEntities: [
        {
          id: ellipseId,
          kind: "ellipse",
          class: "normal",
          origin: "user",
          vertexIds: [ellipseVertexId],
          geometry: {
            kind: "ellipse",
            center: { x: 1, y: 1 },
            majorRadius: 2,
            minorRadius: 1,
            rotation: 0,
          },
        },
      ],
      extraVertices: [vertex(ellipseVertexId, ellipseId, "center", 1, 1)],
    });
    setPatternSeeds(ellipse, [ellipseId]);
    expect(failureCodes(parseSketchDefinitionV2(ellipse))).toContain(
      "sketch/relation-seed-unsupported",
    );

    const centerLineId = cid(0x480) as SketchEntityId;
    const centerLineStartId = cid(0x481) as SketchVertexId;
    const centerLineEndId = cid(0x482) as SketchVertexId;
    const badCenter = circularPointDefinition({
      extraEntities: [
        {
          id: centerLineId,
          kind: "line",
          class: "construction",
          origin: "user",
          vertexIds: [centerLineStartId, centerLineEndId],
          geometry: { kind: "line", start: { x: 0, y: 0 }, end: { x: 1, y: 0 } },
        },
      ],
      extraVertices: [
        vertex(centerLineStartId, centerLineId, "start", 0, 0),
        vertex(centerLineEndId, centerLineId, "end", 1, 0),
      ],
    });
    patchPatternRelation(badCenter, {
      center: { kind: "entity", entityId: centerLineId },
    });
    expect(failureCodes(parseSketchDefinitionV2(badCenter))).toContain(
      "sketch/relation-invalid",
    );

    const centerInSeeds = circularPointDefinition();
    patchPatternRelation(centerInSeeds, {
      center: { kind: "entity", entityId: patternSeedEntityId },
    });
    expect(failureCodes(parseSketchDefinitionV2(centerInSeeds))).toContain(
      "sketch/relation-invalid",
    );

    const directionInSeeds = patternDefinition(
      "linearPattern",
      {
        direction: { kind: "line", entityId: patternSeedEntityId },
        distance: 10,
        count: 3,
      },
      { seedKind: "line" },
    );
    expect(failureCodes(parseSketchDefinitionV2(directionInSeeds))).toContain(
      "sketch/relation-invalid",
    );
  });
});

// ---------------------------------------------------------------------------
// Pattern expansion plan
// ---------------------------------------------------------------------------

describe("expandSketchRelationPlan (patterns)", () => {
  it("translates 1D linear pattern copies deterministically", () => {
    const design = parseFixture(linearPointDefinition());
    const plan = expandLinearPatternPlan(design, patternRelationId);
    expect(plan.direction).toEqual({ x: 1, y: 0 });
    expect(plan.distance).toBe(10);
    expect(plan.count).toBe(3);
    expect(plan.second).toBeUndefined();
    expect(plan.instances.map((instance) => instance.index)).toEqual([1, 2]);
    expect(plan.instances.map((instance) => instance.countInRange)).toEqual([true, true]);
    expect(plan.instances[0]?.instanceKey).toBe(
      sketchRelationInstanceKey(patternRelationId, 1),
    );
    expect(plan.instances[0]?.entities[0]?.generatedKey).toBe(
      `${patternRelationId}:1:entity:${patternSeedEntityId}`,
    );
    expect(patternEntityPosition(plan, 1)).toEqual({ x: 20, y: 0 });
    expect(patternEntityPosition(plan, 2)).toEqual({ x: 30, y: 0 });
    expect(plan.instances[0]?.vertices[0]?.generatedKey).toBe(
      `${patternRelationId}:1:vertex:${patternSeedVertexId}`,
    );
  });

  it("supports a second direction with a row-major grid", () => {
    const definition = patternDefinition(
      "linearPattern",
      {
        direction: { kind: "angle", angleRad: 0 },
        distance: 10,
        count: 3,
        second: {
          direction: { kind: "angle", angleRad: Math.PI / 2 },
          distance: 5,
          count: 2,
        },
      },
      { count: 3, recordIndexes: [1, 2, 3, 4, 5] },
    );
    const design = parseFixture(definition);
    const plan = expandLinearPatternPlan(design, patternRelationId);
    expect(plan.second?.distance).toBe(5);
    expect(plan.second?.count).toBe(2);
    expect(plan.second?.direction.x).toBeCloseTo(0, 12);
    expect(plan.second?.direction.y).toBe(1);
    expect(plan.instances.map((instance) => instance.index)).toEqual([1, 2, 3, 4, 5]);
    expect(patternEntityPosition(plan, 1)).toEqual({ x: 20, y: 0 });
    expect(patternEntityPosition(plan, 2)).toEqual({ x: 30, y: 0 });
    expect(patternEntityPosition(plan, 3)).toEqual({ x: 10, y: 5 });
    expect(patternEntityPosition(plan, 4)).toEqual({ x: 20, y: 5 });
    expect(patternEntityPosition(plan, 5)).toEqual({ x: 30, y: 5 });
  });

  it("rejects parallel second directions with no plan", () => {
    const definition = patternDefinition(
      "linearPattern",
      {
        direction: { kind: "angle", angleRad: 0 },
        distance: 10,
        count: 3,
        second: {
          direction: { kind: "angle", angleRad: 0 },
          distance: 5,
          count: 2,
        },
      },
      { count: 3, recordIndexes: [1, 2, 3, 4, 5] },
    );
    expect(
      failureCodes(expandSketchRelationPlan(asDesign(definition), patternRelationId)),
    ).toContain("sketch/relation-invalid");
  });

  it("rotates circular pattern copies for partial/full sweeps and reverse", () => {
    const partial = expandCircularPatternPlan(
      parseFixture(circularPointDefinition()),
      patternRelationId,
    );
    expect(partial.center).toEqual({ x: 0, y: 0 });
    expect(partial.stepRad).toBeCloseTo(Math.PI / 2, 12);
    expect(partial.equalSpacing).toBe(false);
    expect(partial.reverse).toBe(false);
    expect(patternEntityPosition(partial, 1)?.x).toBeCloseTo(0, 12);
    expect(patternEntityPosition(partial, 1)?.y).toBeCloseTo(10, 12);
    expect(patternEntityPosition(partial, 2)?.x).toBeCloseTo(-10, 12);
    expect(patternEntityPosition(partial, 2)?.y).toBeCloseTo(0, 12);

    const fullDefinition = patchPatternRelation(
      circularPointDefinition({ count: 4 }),
      { angle: Math.PI * 2, equalSpacing: true },
    );
    const full = expandCircularPatternPlan(
      parseFixture(fullDefinition),
      patternRelationId,
    );
    expect(full.stepRad).toBeCloseTo(Math.PI / 2, 12);
    expect(full.instances.map((instance) => instance.index)).toEqual([1, 2, 3]);
    expect(patternEntityPosition(full, 1)?.y).toBeCloseTo(10, 12);
    expect(patternEntityPosition(full, 2)?.x).toBeCloseTo(-10, 12);
    expect(patternEntityPosition(full, 3)?.y).toBeCloseTo(-10, 12);

    const reversedDefinition = patchPatternRelation(
      circularPointDefinition(),
      { reverse: true },
    );
    const reversed = expandCircularPatternPlan(
      parseFixture(reversedDefinition),
      patternRelationId,
    );
    expect(reversed.reverse).toBe(true);
    expect(patternEntityPosition(reversed, 1)?.y).toBeCloseTo(-10, 12);
    expect(patternEntityPosition(reversed, 2)?.x).toBeCloseTo(-10, 12);
  });

  it("regenerates out-of-range active records and reuses IDs when count is restored", () => {
    const raw = linearPointDefinition({ count: 2, recordIndexes: [1, 2, 3] });
    const shrunkDesign = parseFixture(raw);
    const shrunkPlan = expandLinearPatternPlan(shrunkDesign, patternRelationId);
    expect(shrunkPlan.instances.map((instance) => instance.index)).toEqual([1, 2, 3]);
    expect(shrunkPlan.instances.map((instance) => instance.countInRange)).toEqual([
      true,
      false,
      false,
    ]);
    expect(patternEntityPosition(shrunkPlan, 2)).toEqual({ x: 30, y: 0 });
    expect(patternEntityPosition(shrunkPlan, 3)).toEqual({ x: 40, y: 0 });
    const keyAtThree = shrunkPlan.instances.find((instance) => instance.index === 3)
      ?.instanceKey;

    patchPatternRelation(raw, { count: 3 });
    const restoredPlan = expandLinearPatternPlan(parseFixture(raw), patternRelationId);
    expect(restoredPlan.instances.map((instance) => instance.countInRange)).toEqual([
      true,
      true,
      false,
    ]);
    expect(
      restoredPlan.instances.find((instance) => instance.index === 3)?.instanceKey,
    ).toBe(keyAtThree);
    expect(patternEntityPosition(restoredPlan, 3)).toEqual({ x: 40, y: 0 });

    patchPatternRelation(raw, { count: 4 });
    const fullPlan = expandLinearPatternPlan(parseFixture(raw), patternRelationId);
    expect(fullPlan.instances.map((instance) => instance.countInRange)).toEqual([
      true,
      true,
      true,
    ]);
    expect(
      fullPlan.instances.find((instance) => instance.index === 3)?.instanceKey,
    ).toBe(keyAtThree);
  });

  it("zero-generates skipped and tombstoned pattern instances", () => {
    for (const state of ["skipped", "tombstoned"] as const) {
      const design = parseFixture(
        linearPointDefinition({ count: 4, recordIndexes: [1, 2, 3], states: { 2: state } }),
      );
      const plan = expandLinearPatternPlan(design, patternRelationId);
      expect(plan.instances.map((instance) => instance.index)).toEqual([1, 3]);
      expect(
        plan.instances.some((instance) =>
          instance.entities.some((entity) =>
            entity.generatedKey.includes(`${patternRelationId}:2:`),
          ),
        ),
      ).toBe(false);
    }

    const allSkipped = expandLinearPatternPlan(
      parseFixture(
        linearPointDefinition({ count: 3, states: { 1: "skipped", 2: "tombstoned" } }),
      ),
      patternRelationId,
    );
    expect(allSkipped.instances).toEqual([]);
  });

  it("is deterministic and never mutates the input design", () => {
    const design = parseFixture(linearPointDefinition());
    const before = sketchCanonicalJson(design);
    const first = expandLinearPatternPlan(design, patternRelationId);
    const second = expandLinearPatternPlan(design, patternRelationId);
    expect(sketchCanonicalJson(first)).toBe(sketchCanonicalJson(second));
    expect(sketchCanonicalJson(design)).toBe(before);

    const circular = parseFixture(circularPointDefinition());
    const circularBefore = sketchCanonicalJson(circular);
    const circularFirst = expandCircularPatternPlan(circular, patternRelationId);
    const circularSecond = expandCircularPatternPlan(circular, patternRelationId);
    expect(sketchCanonicalJson(circularFirst)).toBe(sketchCanonicalJson(circularSecond));
    expect(sketchCanonicalJson(circular)).toBe(circularBefore);
  });

  it("fails fail-closed for nested/external/degenerate pattern inputs", () => {
    const nestedRaw = linearPointDefinition();
    setPatternSeeds(nestedRaw, [cid(0x401)]);
    expect(
      failureCodes(expandSketchRelationPlan(asDesign(nestedRaw), patternRelationId)),
    ).toContain("sketch/relation-cycle");

    const externalRaw = linearPointDefinition();
    (externalRaw.entities as Record<string, unknown>[])[0] = {
      ...(externalRaw.entities as Record<string, unknown>[])[0],
      origin: "projected",
    };
    expect(
      failureCodes(expandSketchRelationPlan(asDesign(externalRaw), patternRelationId)),
    ).toContain("sketch/relation-seed-unsupported");

    const degenerateDirectionLineId = cid(0x490) as SketchEntityId;
    const degenerateStartId = cid(0x491) as SketchVertexId;
    const degenerateEndId = cid(0x492) as SketchVertexId;
    const degenerate = patternDefinition(
      "linearPattern",
      {
        direction: { kind: "line", entityId: degenerateDirectionLineId },
        distance: 10,
        count: 3,
      },
      {
        extraEntities: [
          {
            id: degenerateDirectionLineId,
            kind: "line",
            class: "construction",
            origin: "user",
            vertexIds: [degenerateStartId, degenerateEndId],
            geometry: { kind: "line", start: { x: 1, y: 1 }, end: { x: 1, y: 1 } },
          },
        ],
        extraVertices: [
          vertex(degenerateStartId, degenerateDirectionLineId, "start", 1, 1),
          vertex(degenerateEndId, degenerateDirectionLineId, "end", 1, 1),
        ],
      },
    );
    expect(
      failureCodes(expandSketchRelationPlan(asDesign(degenerate), patternRelationId)),
    ).toContain("sketch/relation-invalid");

    const directionInSeeds = patternDefinition(
      "linearPattern",
      {
        direction: { kind: "line", entityId: patternSeedEntityId },
        distance: 10,
        count: 3,
      },
      { seedKind: "line" },
    );
    expect(
      failureCodes(expandSketchRelationPlan(asDesign(directionInSeeds), patternRelationId)),
    ).toContain("sketch/relation-invalid");

    const missingDirection = patchPatternRelation(linearPointDefinition(), {
      direction: { kind: "line", entityId: cid(0x999) },
    });
    expect(
      failureCodes(expandSketchRelationPlan(asDesign(missingDirection), patternRelationId)),
    ).toContain("sketch/relation-seed-missing");

    const missingCenter = patchPatternRelation(circularPointDefinition(), {
      center: { kind: "entity", entityId: cid(0x999) },
    });
    expect(
      failureCodes(expandSketchRelationPlan(asDesign(missingCenter), patternRelationId)),
    ).toContain("sketch/relation-seed-missing");

    const missingSlot = linearPointDefinition({ count: 3, recordIndexes: [1] });
    expect(
      failureCodes(expandSketchRelationPlan(asDesign(missingSlot), patternRelationId)),
    ).toContain("sketch/relation-invalid");

    const badCount = patchPatternRelation(linearPointDefinition(), { count: 1 });
    expect(
      failureCodes(expandSketchRelationPlan(asDesign(badCount), patternRelationId)),
    ).toContain("sketch/relation-invalid");

    const badDistance = patchPatternRelation(linearPointDefinition(), { distance: 0 });
    expect(
      failureCodes(expandSketchRelationPlan(asDesign(badDistance), patternRelationId)),
    ).toContain("sketch/relation-invalid");

    const badAngle = patchPatternRelation(circularPointDefinition(), {
      angle: Math.PI * 2 + 0.5,
    });
    expect(
      failureCodes(expandSketchRelationPlan(asDesign(badAngle), patternRelationId)),
    ).toContain("sketch/relation-invalid");

    const fullTurnWithoutEqualSpacing = patchPatternRelation(
      circularPointDefinition({ count: 4 }),
      { angle: Math.PI * 2, equalSpacing: false },
    );
    expect(
      failureCodes(
        expandSketchRelationPlan(asDesign(fullTurnWithoutEqualSpacing), patternRelationId),
      ),
    ).toContain("sketch/relation-invalid");

    const centered = patchPatternRelation(linearPointDefinition(), { centered: true });
    expect(
      failureCodes(expandSketchRelationPlan(asDesign(centered), patternRelationId)),
    ).toContain("sketch/relation-invalid");

    const selfOverlap = circularPointDefinition({ seedPosition: { x: 0, y: 0 } });
    expect(
      failureCodes(expandSketchRelationPlan(asDesign(selfOverlap), patternRelationId)),
    ).toContain("sketch/relation-invalid");
  });

  it("rotates line/circle/arc geometry and vertex nominals about the center", () => {
    const definition = circularPointDefinition({ count: 3 });
    const lineSeedId = cid(0x600) as SketchEntityId;
    const lineStartId = cid(0x601) as SketchVertexId;
    const lineEndId = cid(0x602) as SketchVertexId;
    const circleSeedId = cid(0x610) as SketchEntityId;
    const circleCenterId = cid(0x611) as SketchVertexId;
    const arcSeedId = cid(0x620) as SketchEntityId;
    const arcCenterId = cid(0x621) as SketchVertexId;
    const arcStartId = cid(0x622) as SketchVertexId;
    const arcEndId = cid(0x623) as SketchVertexId;

    const entities = definition.entities as Record<string, unknown>[];
    definition.entities = [
      ...entities.filter(
        (entity) =>
          entity.id !== patternSeedEntityId && entity.origin !== "relation",
      ),
      {
        id: lineSeedId,
        kind: "line",
        class: "normal",
        origin: "user",
        vertexIds: [lineStartId, lineEndId],
        geometry: { kind: "line", start: { x: 10, y: 0 }, end: { x: 10, y: 10 } },
      },
      {
        id: circleSeedId,
        kind: "circle",
        class: "normal",
        origin: "user",
        vertexIds: [circleCenterId],
        geometry: { kind: "circle", center: { x: 10, y: 0 }, radius: 5 },
      },
      {
        id: arcSeedId,
        kind: "arc",
        class: "normal",
        origin: "user",
        vertexIds: [arcCenterId, arcStartId, arcEndId],
        geometry: {
          kind: "arc",
          center: { x: 10, y: 0 },
          radius: 5,
          startAngle: 0,
          endAngle: Math.PI / 2,
        },
      },
      ...entities.filter((entity) => entity.origin === "relation"),
    ];
    const vertices = definition.vertices as Record<string, unknown>[];
    definition.vertices = [
      ...vertices.filter(
        (entry) =>
          entry.ownerEntityId !== patternSeedEntityId &&
          !(definition.entities as Record<string, unknown>[]).some(
            (entity) => entity.id === entry.ownerEntityId && entity.origin === "relation",
          ),
      ),
      vertex(lineStartId, lineSeedId, "start", 10, 0),
      vertex(lineEndId, lineSeedId, "end", 10, 10),
      vertex(circleCenterId, circleSeedId, "center", 10, 0),
      vertex(arcCenterId, arcSeedId, "center", 10, 0),
      vertex(arcStartId, arcSeedId, "start", 15, 0),
      vertex(arcEndId, arcSeedId, "end", 10, 5),
      ...vertices.filter(
        (entry) =>
          (definition.entities as Record<string, unknown>[]).some(
            (entity) => entity.id === entry.ownerEntityId && entity.origin === "relation",
          ),
      ),
    ];
    setPatternSeeds(definition, [lineSeedId, circleSeedId, arcSeedId]);

    const design = parseFixture(definition);
    const plan = expandCircularPatternPlan(design, patternRelationId);
    const instance = plan.instances.find((candidate) => candidate.index === 1);
    const entityBySeed = new Map(
      (instance?.entities ?? []).map((entity) => [entity.seedEntityId, entity]),
    );

    const line = entityBySeed.get(lineSeedId);
    expect(line?.geometry).toEqual({
      kind: "line",
      start: { x: expect.closeTo(0, 12), y: expect.closeTo(10, 12) },
      end: { x: expect.closeTo(-10, 12), y: expect.closeTo(10, 12) },
    });
    const circle = entityBySeed.get(circleSeedId);
    expect(circle?.geometry.kind).toBe("circle");
    if (circle?.geometry.kind === "circle") {
      expect(circle.geometry.center.x).toBeCloseTo(0, 12);
      expect(circle.geometry.center.y).toBeCloseTo(10, 12);
      expect(circle.geometry.radius).toBe(5);
    }
    const arc = entityBySeed.get(arcSeedId);
    expect(arc?.geometry.kind).toBe("arc");
    if (arc?.geometry.kind === "arc") {
      expect(arc.geometry.center.x).toBeCloseTo(0, 12);
      expect(arc.geometry.center.y).toBeCloseTo(10, 12);
      expect(arc.geometry.radius).toBe(5);
      expect(arc.geometry.startAngle).toBeCloseTo(Math.PI / 2, 12);
      expect(arc.geometry.endAngle).toBeCloseTo(Math.PI, 12);
    }

    const vertexBySeed = new Map(
      (instance?.vertices ?? []).map((entry) => [entry.seedVertexId, entry]),
    );
    expect(vertexBySeed.get(lineStartId)?.nominal.x).toBeCloseTo(0, 12);
    expect(vertexBySeed.get(lineStartId)?.nominal.y).toBeCloseTo(10, 12);
    expect(vertexBySeed.get(lineEndId)?.nominal.x).toBeCloseTo(-10, 12);
    expect(vertexBySeed.get(arcStartId)?.nominal.x).toBeCloseTo(0, 12);
    expect(vertexBySeed.get(arcStartId)?.nominal.y).toBeCloseTo(15, 12);
    expect(vertexBySeed.get(arcEndId)?.nominal.x).toBeCloseTo(-5, 12);
    expect(vertexBySeed.get(arcEndId)?.nominal.y).toBeCloseTo(10, 12);
  });

  it("copies only seed-internal constraints with groupId=instanceKey for patterns", () => {
    const seedDimensionId = cid(0x700) as SketchConstraintId;
    const definition = patternDefinition(
      "linearPattern",
      { direction: { kind: "angle", angleRad: 0 }, distance: 10, count: 3 },
      { seedKind: "line" },
    );
    (definition.constraints as Record<string, unknown>[]).push(
      dimensionConstraint(
        seedDimensionId,
        patternSeedEntityId,
        patternSeedVertexId,
        patternSeedEndVertexId,
        "user",
      ),
    );
    const design = parseFixture(definition);
    const plan = expandLinearPatternPlan(design, patternRelationId);
    const instance = plan.instances.find((candidate) => candidate.index === 1);
    expect(instance?.constraints).toHaveLength(1);
    const copied = instance?.constraints[0];
    expect(copied?.seedConstraintId).toBe(seedDimensionId);
    expect(copied?.origin).toBe("constructor");
    expect(copied?.groupId).toBe(`${patternRelationId}:1`);
    expect(copied?.generatedKey).toBe(
      `${patternRelationId}:1:constraint:${seedDimensionId}`,
    );
    expect(copied?.dimension?.subfamily).toBe("horizontal");
    expect(copied?.bindings[0]?.ref).toEqual({
      kind: "vertex",
      generatedVertexKey: `${patternRelationId}:1:vertex:${patternSeedVertexId}`,
      generatedEntityKey: `${patternRelationId}:1:entity:${patternSeedEntityId}`,
      seedEntityId: patternSeedEntityId,
      seedVertexId: patternSeedVertexId,
      role: "start",
    });
  });
});
