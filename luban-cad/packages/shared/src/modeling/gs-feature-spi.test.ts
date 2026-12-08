/**
 * GSP-P0 GeometryOp SPI tests (ADR-MAP-19 §4.4 / D-03).
 *
 * Pure shared-contract tests: no GS/MS runtime, no process, no RPC, no BIS,
 * no kernel and no product enablement. They cover the closed 21-feature
 * mapping, per-feature typed materialization, explicit unsupported entries,
 * stable fail-closed codes and digest coverage.
 */
import { describe, expect, it } from 'vitest';
import {
  classifyGsFeatureSpiSupport,
  GS_FEATURE_FIELD_KINDS,
  GS_FEATURE_SPI_ENTRIES,
  GS_FEATURE_SPI_FEATURE_TYPES,
  GS_FEATURE_SPI_UNSUPPORTED_FEATURE_TYPES,
  GS_FEATURE_SPI_UNSUPPORTED_INTERFACES,
  GS_FEATURE_SPI_VERSION,
  GS_FEATURE_VALUE_KINDS,
  type GsFeatureFieldSpec,
  type GsFeatureSpiEntry,
  gsFeatureSpiEntryOf,
  GsFeatureSpiError,
  parseGsFeatureMaterializedParams,
} from "./gs-feature-spi.js";
import {
  type CommandEnvelope,
  computeGsQueryResolutionDigestV2,
  type EvalEnvelope,
  type GsConfigContext,
  GsProtocolError,
  type GsQueryNodeV2,
  parseEvalRequest,
  parseOpPlan,
  type SourceToken,
  verifyEvalRequest,
} from "./gs-protocol.js";
import { buildParamsEnvelope } from "./params-envelope.js";
import {
  querySubtreeHashV2,
  type ResolvedAnchorBindingV2,
} from "./query-v2.js";

// =============================================================================
// Deterministic fixtures
// =============================================================================

const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const lbid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, "0")}`;
const qnd = (seed: number): string => `qnd_${seed.toString(16).padStart(32, "0")}`;

const RESOLVER_VERSION = "q7-resolver/1";

const refScope = {
  documentRef: { documentToken: "doc-token-1" },
  workspaceRef: { workspaceId: "workspace-uuid-1", kind: "partStudio" },
  versionRef: { kind: "pinned", changesetId: "cs-base-41" },
  configContext: { mode: "default" },
};

const faceRefV2 = {
  kind: "face",
  refVersion: 2,
  scope: refScope,
  bodyId: lbid(100),
  faceId: lbid(1),
};

const BASE_TOKEN: SourceToken = {
  changesetId: "cs-base-41",
  journalSeq: 41,
  sessionId: "session-a",
  branchId: "branch-main",
};

const BASE_CONFIG: GsConfigContext = {
  configId: "cfg-default",
  revision: 3,
  variables: { width: 20 },
};

function baseCommand(overrides: Partial<CommandEnvelope> = {}): CommandEnvelope {
  return {
    opId: "op-feature-41",
    baseRevision: clone(BASE_TOKEN),
    actor: "actor-a",
    config: clone(BASE_CONFIG),
    groupId: "group-op-41",
    ...overrides,
  };
}

function baseEvalEnvelope(overrides: Partial<EvalEnvelope> = {}): EvalEnvelope {
  return {
    kernelId: "trueform",
    kernelVersion: "1.0.0",
    solverId: "shengmo",
    solverVersion: "0.9.0",
    kernelTolerance: 0.001,
    kernelSeed: 17,
    solverLengthTolerance: 0.0001,
    solverAngleTolerance: 0.00001,
    solverSeed: 23,
    modelingToleranceDigest: "sha256:modeling-tolerance",
    paramsVersion: 2,
    definitionVersion: 1,
    ...overrides,
  };
}

/** Document-anchor literal node (strict QuerySpecV2). */
function literalAnchorNode(seed = 1): Record<string, unknown> {
  return {
    version: 1,
    nodeId: qnd(seed),
    kind: "literal",
    anchor: "MS",
    refs: [clone(faceRefV2)],
  };
}

function gsQueryNode(spec: Record<string, unknown>): GsQueryNodeV2 {
  return {
    nodeVersion: 2,
    kind: (spec.query as Record<string, unknown>).kind as GsQueryNodeV2["kind"],
    spec: spec as never,
  };
}

function specOf(node: Record<string, unknown>): Record<string, unknown> {
  return { queryVersion: 2, query: node };
}

function anchorBindingsFor(
  node: Record<string, unknown>,
  refs: readonly unknown[] = [clone(faceRefV2)],
): ResolvedAnchorBindingV2[] {
  return [
    {
      queryHash: querySubtreeHashV2(node),
      nodeId: node.nodeId as never,
      refs: refs as never,
      diagnostics: [],
    },
  ];
}

function expectGsError(
  fn: () => unknown,
  code: GsProtocolError["code"],
): GsProtocolError {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(GsProtocolError);
    const gs = error as GsProtocolError;
    expect(gs.code).toBe(code);
    return gs;
  }
  throw new Error(`Expected GsProtocolError ${code}, but no error was thrown`);
}

function expectSpiError(
  fn: () => unknown,
  code: GsFeatureSpiError["code"],
): GsFeatureSpiError {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(GsFeatureSpiError);
    const spi = error as GsFeatureSpiError;
    expect(spi.code).toBe(code);
    return spi;
  }
  throw new Error(`Expected GsFeatureSpiError ${code}, but no error was thrown`);
}

// =============================================================================
// Expected 21-feature projection (from generated feature-manifest.json)
// =============================================================================

const EXPECTED_TYPES = [
  "booleanAdd",
  "booleanBodies",
  "booleanSubtract",
  "cPlane",
  "chamfer",
  "draft",
  "extrude",
  "faceExtrude",
  "featureMirror",
  "featurePattern",
  "fillet",
  "hole",
  "loft",
  "mirror",
  "moveFace",
  "pattern",
  "revolve",
  "shell",
  "splitPart",
  "sweep",
  "transform",
] as const;

const EXPECTED_INPUT_IDS: Record<string, readonly string[]> = {
  booleanAdd: ["tools", "targets", "offset.faces"],
  booleanBodies: ["tools", "targets", "offset.faces"],
  booleanSubtract: ["tools", "targets", "offset.faces"],
  cPlane: [
    "base",
    "plane",
    "point",
    "line",
    "reference",
    "axis",
    "points",
    "plane1",
    "plane2",
    "curve",
    "cylinderFace",
  ],
  chamfer: ["entities"],
  draft: ["neutralPlane", "faces", "pullDirection", "partingEdges"],
  extrude: [
    "profiles",
    "endRef",
    "direction.axis",
    "direction.ref",
    "startOffset.ref",
    "secondEnd.endRef",
    "mergeScope",
  ],
  faceExtrude: [
    "profiles",
    "endRef",
    "direction.axis",
    "direction.ref",
    "startOffset.ref",
    "secondEnd.endRef",
    "mergeScope",
  ],
  featureMirror: ["entities", "mirrorPlane", "mergeScope"],
  featurePattern: [
    "entities",
    "linear.direction",
    "linear.secondDirection.direction",
    "circular.axis",
    "mergeScope",
  ],
  fillet: [
    "entities",
    "partial.start.ref",
    "partial.secondBound.ref",
    "keepEdges",
    "excludeCorners",
  ],
  hole: ["positions", "mergeScope", "startPlaneRef", "endRef"],
  loft: [
    "profiles",
    "startCondition.direction",
    "endCondition.direction",
    "path.curves",
    "mergeScope",
  ],
  mirror: ["entities", "mirrorPlane", "mergeScope"],
  moveFace: ["faces", "rotation"],
  pattern: [
    "entities",
    "linear.direction",
    "linear.secondDirection.direction",
    "circular.axis",
    "mergeScope",
  ],
  revolve: ["entities", "axis.ref", "endRef", "secondEnd.endRef", "mergeScope"],
  shell: ["removeFaces"],
  splitPart: ["entities", "tool", "direction.ref"],
  sweep: ["profile", "path", "mergeScope"],
  transform: [
    "entities",
    "method.line",
    "method.from",
    "method.to",
    "method.direction",
    "method.axis",
    "method.about",
  ],
};

const EXPECTED_BODY_EFFECT: Record<string, string> = {
  booleanAdd: "create-or-modify",
  booleanBodies: "create-or-modify",
  booleanSubtract: "create-or-modify",
  cPlane: "none",
  chamfer: "modify",
  draft: "modify",
  extrude: "create-or-modify",
  faceExtrude: "create-or-modify",
  featureMirror: "create-or-modify",
  featurePattern: "create-or-modify",
  fillet: "modify",
  hole: "create-or-modify",
  loft: "create-or-modify",
  mirror: "create-or-modify",
  moveFace: "modify",
  pattern: "create-or-modify",
  revolve: "create-or-modify",
  shell: "modify",
  splitPart: "create-or-modify",
  sweep: "create-or-modify",
  transform: "create-or-modify",
};

// =============================================================================
// Per-feature materialization fixtures
// =============================================================================

function valueForField(field: GsFeatureFieldSpec): unknown {
  switch (field.kind) {
    case "boolean":
      return true;
    case "number":
      return field.min !== undefined ? Math.max(field.min, 1) : 1;
    case "integer":
      if (field.const !== undefined) return field.const;
      return field.min !== undefined ? Math.max(field.min, 1) : 1;
    case "string":
      return "x";
    case "vec3":
      return { x: 0, y: 0, z: 0 };
    case "line":
      return {
        origin: { x: 0, y: 0, z: 0 },
        direction: { x: 0, y: 0, z: 1 },
      };
    case "tolerance":
      return { precision: 2, type: "default" };
    case "reference":
      return clone(faceRefV2);
    case "variablePoint":
      return { at: clone(faceRefV2), radius: 1 };
    case "guide":
      return { ref: clone(faceRefV2), continuity: "tangent" };
    case "array": {
      const count = Math.max(field.minItems ?? 0, 1);
      const item: GsFeatureFieldSpec = {
        name: "item",
        kind: field.items ?? "reference",
        required: false,
      };
      return Array.from({ length: count }, () => valueForField(item));
    }
    default:
      throw new Error(`Unhandled field kind ${String(field.kind)}`);
  }
}

function fullParams(entry: GsFeatureSpiEntry): Record<string, unknown> {
  const params: Record<string, unknown> = {};
  for (const field of entry.fields) {
    params[field.name] = valueForField(field);
  }
  return params;
}

function featureOp(
  entry: GsFeatureSpiEntry,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id: `op-${entry.featureType}`,
    type: "feature",
    featureType: entry.featureType,
    opVersion: GS_FEATURE_SPI_VERSION,
    paramsVersion: entry.paramsVersion,
    paramsSchemaId: entry.paramsSchemaId,
    outputRevision: "1",
    materializedParams: buildParamsEnvelope(fullParams(entry), {
      unknownKeyPolicy: "passthrough",
    }),
    outputs: entry.outputs.map((output) => ({ ...output })),
    ...overrides,
  };
}

function queryOp(
  id: string,
  outputRevision: string,
  node: Record<string, unknown>,
): Record<string, unknown> {
  return {
    id,
    type: "query",
    outputRevision,
    queries: [gsQueryNode(specOf(node))],
  };
}

// =============================================================================
// 1. Closed 21-feature mapping
// =============================================================================

describe("GSP-P0 closed 21-feature mapping", () => {
  it("declares exactly the 21 executable FeatureTypes", () => {
    expect(Array.from(GS_FEATURE_SPI_FEATURE_TYPES)).toEqual([...EXPECTED_TYPES]);
    expect(new Set(GS_FEATURE_SPI_FEATURE_TYPES).size).toBe(21);
    expect(Object.keys(GS_FEATURE_SPI_ENTRIES).sort()).toEqual(
      [...EXPECTED_TYPES].sort(),
    );
    expect(GS_FEATURE_SPI_VERSION).toBe(1);
  });

  it("has no explicitly unsupported FeatureType in SPI v1 (21/21 supported)", () => {
    expect(Array.from(GS_FEATURE_SPI_UNSUPPORTED_FEATURE_TYPES)).toEqual([]);
  });

  it.each(EXPECTED_TYPES)(
    "%s pins the generated manifest schema and output/input mapping",
    (type) => {
      const entry = GS_FEATURE_SPI_ENTRIES[type];
      expect(entry.featureType).toBe(type);
      expect(entry.opType).toBe("feature");
      expect(entry.opVersion).toBe(GS_FEATURE_SPI_VERSION);
      expect(entry.paramsVersion).toBe(0);
      expect(entry.paramsSchemaId).toBe(
        `urn:lubancad:feature:${type}:params:v0`,
      );
      expect(entry.inputIds).toEqual(EXPECTED_INPUT_IDS[type]);
      expect(entry.planMapping.opType).toBe("feature");
      expect(entry.planMapping.acceptsInputQueries).toBe(true);
      expect(entry.planMapping.bodyEffect).toBe(EXPECTED_BODY_EFFECT[type]);
      expect(entry.planMapping.outputKinds).toEqual(
        entry.outputs.map((output) => output.kind),
      );
      expect(entry.outputs.length).toBeGreaterThanOrEqual(1);
      const expectedKind = type === "cPlane" ? "plane" : "body";
      for (const output of entry.outputs) {
        expect(output.portId).toBe("main");
        expect(output.kind).toBe(expectedKind);
        expect(output.cardinality).toBe("one");
      }
      const paramsVersion = entry.fields.find(
        (field) => field.name === "paramsVersion",
      );
      expect(paramsVersion).toMatchObject({
        kind: "integer",
        required: true,
        const: 0,
      });
    },
  );

  it.each(EXPECTED_TYPES)(
    "%s materializes every declared field and parses as a GsFeatureOpV2",
    (type) => {
      const entry = GS_FEATURE_SPI_ENTRIES[type];
      const params = fullParams(entry);
      const parsed = parseGsFeatureMaterializedParams(
        buildParamsEnvelope(params),
        type,
      );
      expect(parsed.params).toEqual(params);
      expect(parsed.paramsDigest).toMatch(/^sha256:[0-9a-f]{64}$/);

      const plan = [featureOp(entry, { materializedParams: parsed })];
      const ops = parseOpPlan(plan);
      expect(ops).toHaveLength(1);
      expect(ops[0]).toMatchObject({
        type: "feature",
        featureType: type,
        opVersion: GS_FEATURE_SPI_VERSION,
      });
      if (ops[0].type === "feature") {
        expect(ops[0].outputs).toEqual(entry.outputs);
      }
    },
  );

  it("maps a feature op into a mixed create-merge/query/feature plan", () => {
    const entry = GS_FEATURE_SPI_ENTRIES.extrude;
    const queryNode = literalAnchorNode();
    const plan = [
      {
        id: "op-create",
        type: "create-merge",
        outputRevision: "1",
        creates: [{ kind: "body", id: "BODY-1" }],
      },
      queryOp("op-q1", "2", queryNode),
      featureOp(entry, {
        id: "op-feature",
        outputRevision: "3",
        inputs: [{ inputId: "profiles", queryOpId: "op-q1" }],
      }),
      queryOp("op-q2", "4", {
        version: 1,
        nodeId: qnd(9),
        kind: "createdBy",
        geometryOpId: "op-feature",
        entity: "body",
      }),
    ];
    const parsed = parseOpPlan(plan);
    expect(parsed.map((op) => op.type)).toEqual([
      "create-merge",
      "query",
      "feature",
      "query",
    ]);
    const feature = parsed[2];
    expect(feature.type).toBe("feature");
    if (feature.type === "feature") {
      expect(feature.inputs).toEqual([
        { inputId: "profiles", queryOpId: "op-q1" },
      ]);
    }
  });

  it("rejects a forward op-local reference to a later feature op", () => {
    const entry = GS_FEATURE_SPI_ENTRIES.extrude;
    const plan = [
      queryOp("op-q1", "1", {
        version: 1,
        nodeId: qnd(7),
        kind: "createdBy",
        geometryOpId: "op-feature",
        entity: "body",
      }),
      featureOp(entry, {
        id: "op-feature",
        outputRevision: "2",
        inputs: [{ inputId: "profiles", queryOpId: "op-q1" }],
      }),
    ];
    expectGsError(() => parseOpPlan(plan), "ERR_GS_OP_PLAN");
  });

  it("rejects a feature input that references a non-query earlier op", () => {
    const entry = GS_FEATURE_SPI_ENTRIES.extrude;
    const plan = [
      {
        id: "op-create",
        type: "create-merge",
        outputRevision: "1",
        creates: [{ kind: "body", id: "BODY-1" }],
      },
      featureOp(entry, {
        id: "op-feature",
        outputRevision: "2",
        inputs: [{ inputId: "profiles", queryOpId: "op-create" }],
      }),
    ];
    expectGsError(() => parseOpPlan(plan), "ERR_GS_OP_PLAN");
  });
});

// =============================================================================
// 2. Unknown feature/op/field rejection
// =============================================================================

describe("GSP-P0 unknown feature/op/field rejection", () => {
  const entry = GS_FEATURE_SPI_ENTRIES.extrude;

  it("rejects an unknown op type", () => {
    const plan = [featureOp(entry, { type: "materialize" })];
    expectGsError(() => parseOpPlan(plan), "ERR_GS_OP_PLAN");
  });

  it("rejects an unknown feature type with a stable code", () => {
    const plan = [featureOp(entry, { featureType: "notAFeature" })];
    expectGsError(() => parseOpPlan(plan), "ERR_GS_FEATURE_TYPE");
    expectSpiError(
      () => gsFeatureSpiEntryOf("notAFeature"),
      "gs-feature/unknown-feature",
    );
  });

  it("rejects an explicitly unsupported registry interface", () => {
    const plan = [featureOp(entry, { featureType: "PartStudio/thicken" })];
    expectGsError(() => parseOpPlan(plan), "ERR_GS_FEATURE_UNSUPPORTED");
    expectSpiError(
      () => gsFeatureSpiEntryOf("PartStudio/thicken"),
      "gs-feature/unsupported-feature",
    );
  });

  it("rejects an unknown materialized field even when the envelope digest is recomputed", () => {
    const entryPin = GS_FEATURE_SPI_ENTRIES.extrude;
    const params = { ...fullParams(entryPin), bogusField: 1 };
    const op = featureOp(entryPin, {
      materializedParams: buildParamsEnvelope(params),
    });
    expectGsError(() => parseOpPlan([op]), "ERR_GS_FEATURE_FIELD");
  });

  it("rejects a wrong materialized field type", () => {
    const params = { ...fullParams(entry), depth: "not-a-number" };
    const op = featureOp(entry, {
      materializedParams: buildParamsEnvelope(params),
    });
    expectGsError(() => parseOpPlan([op]), "ERR_GS_FEATURE_FIELD");
  });

  it("rejects a missing required paramsVersion pin field", () => {
    const params = fullParams(entry);
    delete params.paramsVersion;
    const op = featureOp(entry, {
      materializedParams: buildParamsEnvelope(params),
    });
    expectGsError(() => parseOpPlan([op]), "ERR_GS_FEATURE_FIELD");
  });

  it("rejects a paramsVersion field that does not match the pin", () => {
    const params = { ...fullParams(entry), paramsVersion: 1 };
    const op = featureOp(entry, {
      materializedParams: buildParamsEnvelope(params),
    });
    expectGsError(() => parseOpPlan([op]), "ERR_GS_FEATURE_FIELD");
  });

  it("rejects a materialized envelope whose digest no longer matches", () => {
    const op = featureOp(entry);
    const envelope = clone(
      op.materializedParams as ReturnType<typeof buildParamsEnvelope>,
    );
    envelope.params.depth = 999;
    expectGsError(
      () => parseOpPlan([{ ...op, materializedParams: envelope }]),
      "ERR_GS_FEATURE_FIELD",
    );
  });

  it("rejects unknown materialized envelopes (top-level untyped bag)", () => {
    const op = featureOp(entry, {
      materializedParams: { ...fullParams(entry) },
    });
    expectGsError(() => parseOpPlan([op]), "ERR_GS_FEATURE_FIELD");
  });
});

// =============================================================================
// 3. Per-feature pins, outputs and input mapping
// =============================================================================

describe("GSP-P0 per-feature pins and mapping", () => {
  const entry = GS_FEATURE_SPI_ENTRIES.extrude;

  it("rejects a wrong SPI op version", () => {
    expectGsError(
      () => parseOpPlan([featureOp(entry, { opVersion: 2 })]),
      "ERR_GS_FEATURE_MAPPING",
    );
  });

  it("rejects a wrong feature paramsVersion pin", () => {
    expectGsError(
      () => parseOpPlan([featureOp(entry, { paramsVersion: 1 })]),
      "ERR_GS_FEATURE_MAPPING",
    );
  });

  it("rejects a wrong paramsSchemaId pin", () => {
    expectGsError(
      () =>
        parseOpPlan([
          featureOp(entry, {
            paramsSchemaId: "urn:lubancad:feature:extrude:params:v9",
          }),
        ]),
      "ERR_GS_FEATURE_MAPPING",
    );
  });

  it("rejects an output port/kind that does not match the SPI mapping", () => {
    expectGsError(
      () =>
        parseOpPlan([
          featureOp(entry, {
            outputs: [{ portId: "main", kind: "plane", cardinality: "one" }],
          }),
        ]),
      "ERR_GS_FEATURE_MAPPING",
    );
  });

  it("rejects an undeclared feature input id", () => {
    expectGsError(
      () =>
        parseOpPlan([
          featureOp(entry, {
            inputs: [{ inputId: "notAnInput", queryOpId: "op-q1" }],
          }),
        ]),
      "ERR_GS_FEATURE_MAPPING",
    );
  });

  it("rejects a duplicate feature input id", () => {
    const plan = [
      queryOp("op-q1", "1", literalAnchorNode()),
      featureOp(entry, {
        id: "op-feature",
        outputRevision: "2",
        inputs: [
          { inputId: "profiles", queryOpId: "op-q1" },
          { inputId: "profiles", queryOpId: "op-q1" },
        ],
      }),
    ];
    expectGsError(() => parseOpPlan(plan), "ERR_GS_FEATURE_MAPPING");
  });

  it("accepts an input that references an earlier query op", () => {
    const plan = [
      queryOp("op-q1", "1", literalAnchorNode()),
      featureOp(entry, {
        id: "op-feature",
        outputRevision: "2",
        inputs: [{ inputId: "profiles", queryOpId: "op-q1" }],
      }),
    ];
    expect(parseOpPlan(plan)).toHaveLength(2);
  });

  it("accepts multiple ordered feature ops with distinct output revisions", () => {
    const filletEntry = GS_FEATURE_SPI_ENTRIES.fillet;
    const plan = [
      featureOp(entry, { id: "op-extrude", outputRevision: "1" }),
      featureOp(filletEntry, { id: "op-fillet", outputRevision: "2" }),
    ];
    const parsed = parseOpPlan(plan);
    expect(parsed.map((op) => op.type)).toEqual(["feature", "feature"]);
    expect(parsed[1]).toMatchObject({
      type: "feature",
      featureType: "fillet",
    });
  });
});

// =============================================================================
// 4. Explicit unsupported list
// =============================================================================

describe("GSP-P0 explicit unsupported list", () => {
  it("classifies representative unsupported registry interfaces", () => {
    for (const interfaceId of [
      "PartStudio/thicken",
      "PartStudio/rib",
      "PartStudio/sheet_metal_bend",
      "PartStudio/helix",
    ]) {
      const support = classifyGsFeatureSpiSupport(interfaceId);
      expect(support.supported).toBe(false);
      const unsupported = support as {
        code: string;
        interfaceId?: string;
      };
      expect(unsupported.code).toBe("gs-feature/unsupported-feature");
      expect(unsupported.interfaceId).toBe(interfaceId);
    }
    expect(
      GS_FEATURE_SPI_UNSUPPORTED_INTERFACES.some(
        (entry) => entry.interfaceId === "PartStudio/thicken",
      ),
    ).toBe(true);
  });

  it("classifies supported and unknown values explicitly", () => {
    const supported = classifyGsFeatureSpiSupport("extrude");
    expect(supported.supported).toBe(true);
    if (supported.supported) {
      expect(supported.featureType).toBe("extrude");
      expect(supported.entry.paramsSchemaId).toBe(
        "urn:lubancad:feature:extrude:params:v0",
      );
    }
    const unknown = classifyGsFeatureSpiSupport("not-a-feature");
    expect(unknown.supported).toBe(false);
    expect((unknown as { code: string }).code).toBe(
      "gs-feature/unknown-feature",
    );
    const nonString = classifyGsFeatureSpiSupport(42);
    expect(nonString.supported).toBe(false);
  });
});

// =============================================================================
// 5. Digest coverage
// =============================================================================

describe("GSP-P0 digest coverage", () => {
  const entry = GS_FEATURE_SPI_ENTRIES.extrude;

  it("paramsDigest covers every materialized field and pin", () => {
    const params = fullParams(entry);
    const envelope = buildParamsEnvelope(params);
    const tampered = clone(envelope);
    tampered.params.depth = 123456;
    expectSpiError(
      () =>
        parseGsFeatureMaterializedParams(tampered, "extrude"),
      "gs-feature/invalid-envelope",
    );

    const unknown = clone(envelope);
    unknown.params.unknownField = true;
    expectSpiError(
      () => parseGsFeatureMaterializedParams(unknown, "extrude"),
      "gs-feature/invalid-envelope",
    );
  });

  it("queryResolutionDigest still covers the actual op-local query payload", () => {
    const queryNode = literalAnchorNode();
    const bindings = anchorBindingsFor(queryNode);
    const plan = [
      queryOp("op-q1", "1", queryNode),
      featureOp(entry, {
        id: "op-feature",
        outputRevision: "2",
        inputs: [{ inputId: "profiles", queryOpId: "op-q1" }],
      }),
    ];
    const digest = computeGsQueryResolutionDigestV2(
      plan as never,
      bindings,
    );
    const request = {
      gsProtocolVersion: 2 as const,
      resolverVersion: RESOLVER_VERSION,
      sourceToken: clone(BASE_TOKEN),
      command: baseCommand(),
      config: clone(BASE_CONFIG),
      queryResolutionDigest: digest,
      evalEnvelope: baseEvalEnvelope(),
      opPlan: clone(plan),
      resolvedAnchorBindings: clone(bindings),
    };
    expect(parseEvalRequest(request).gsProtocolVersion).toBe(2);
    expect(verifyEvalRequest(request)).toMatchObject({ ok: true });

    const tampered = clone(request);
    const tamperedQuery = literalAnchorNode(2);
    tampered.opPlan[0] = queryOp("op-q1", "1", tamperedQuery);
    tampered.resolvedAnchorBindings = clone(
      anchorBindingsFor(tamperedQuery),
    );
    expect(verifyEvalRequest(tampered)).toMatchObject({
      ok: false,
      reason: "digest-mismatch",
    });
  });

  it("does not treat feature materialized params as an EvalRequest top-level bag", () => {
    const request = {
      gsProtocolVersion: 2 as const,
      resolverVersion: RESOLVER_VERSION,
      sourceToken: clone(BASE_TOKEN),
      command: baseCommand(),
      config: clone(BASE_CONFIG),
      queryResolutionDigest: computeGsQueryResolutionDigestV2([]),
      evalEnvelope: baseEvalEnvelope(),
      opPlan: [featureOp(entry)],
      resolvedAnchorBindings: [],
      materializedParams: buildParamsEnvelope(fullParams(entry)),
    };
    expectGsError(() => parseEvalRequest(request), "ERR_GS_REQUEST");
  });
});

// =============================================================================
// 6. Table integrity: no duplicate/untyped fields
// =============================================================================

describe("GSP-P0 SPI table integrity", () => {
  it("has no duplicate field names and every field is typed", () => {
    for (const entry of Object.values(GS_FEATURE_SPI_ENTRIES)) {
      const names = entry.fields.map((field) => field.name);
      expect(new Set(names).size).toBe(names.length);
      for (const field of entry.fields) {
        expect(GS_FEATURE_FIELD_KINDS).toContain(field.kind);
        expect(["any", "json", "object", "unknown"]).not.toContain(
          field.kind,
        );
        if (field.kind === "array") {
          expect(GS_FEATURE_VALUE_KINDS).toContain(field.items);
          expect(field.items).not.toBe("array");
        } else {
          expect(field.items).toBeUndefined();
        }
        expect(typeof field.name).toBe("string");
        expect(field.name.length).toBeGreaterThan(0);
      }
    }
  });

  it("has unique output port ids per feature", () => {
    for (const entry of Object.values(GS_FEATURE_SPI_ENTRIES)) {
      const ports = entry.outputs.map((output) => output.portId);
      expect(new Set(ports).size).toBe(ports.length);
      const inputIds = [...entry.inputIds];
      expect(new Set(inputIds).size).toBe(inputIds.length);
    }
  });

  it("freezes the SPI tables", () => {
    expect(Object.isFrozen(GS_FEATURE_SPI_ENTRIES)).toBe(true);
    expect(Object.isFrozen(GS_FEATURE_SPI_FEATURE_TYPES)).toBe(true);
    expect(Object.isFrozen(GS_FEATURE_SPI_UNSUPPORTED_INTERFACES)).toBe(true);
    for (const entry of Object.values(GS_FEATURE_SPI_ENTRIES)) {
      expect(Object.isFrozen(entry)).toBe(true);
      expect(Object.isFrozen(entry.fields)).toBe(true);
    }
  });
});
