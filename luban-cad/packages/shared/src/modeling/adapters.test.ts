/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Contract tests for the B-06a boundary adapters. Pure unit tests only; no RPC,
 * backend, persistence or live-stack claim.
 */

/* eslint-disable @itwin/no-internal-barrel-imports -- the unified barrel is the subject under test */
/* eslint-disable @typescript-eslint/naming-convention -- legacy field spellings are rejection fixtures */

import { describe, expect, it } from "vitest";

import * as expressionV2 from "./expression-v2.js";
import * as identity from "./identity.js";
import * as params from "./params.js";
import * as query from "./query.js";
import * as modeling from "./index.js";
import * as unpinnedIdentity from "./unpinned-identity.js";
import {
  configContextFromQueryConfigContextId,
  DEFAULT_QUERY_CONFIG_CONTEXT_ID,
  evaluatePersistedExpressionV2,
  fromParamsQuantity,
  fromUnpinnedPersistentRef,
  identityRoleFromQueryRole,
  LossyRefError,
  pinnedVersionRefFromVersionId,
  QuantityMappingError,
  queryConfigContextIdFromConfigContext,
  queryRoleFromIdentityRole,
  queryScopeFromUnpinnedRefScope,
  toParamsQuantity,
  toUnpinnedPersistentRef,
  unpinnedRefScopeFromQueryScope,
  versionIdFromPinnedVersionRef,
} from "./adapters.js";

const sid = (value: string): identity.StableId => value as identity.StableId;

const queryScope: query.QueryRefScope = {
  documentId: "doc-1",
  workspaceId: "workspace-1",
  versionId: "changeset-7",
  configContextId: "config-default",
};

const identityScope: unpinnedIdentity.UnpinnedRefScope = {
  documentRef: { documentToken: "doc-1" as identity.DocumentToken },
  workspaceRef: { workspaceId: sid("workspace-1") },
  versionRef: { kind: "pinned", changesetId: "changeset-7" },
  configContext: { mode: "named", configId: "config-default" },
};

function queryRefs(): query.QueryPersistentRef[] {
  return [
    { kind: "body", scope: queryScope, id: "body-1" },
    { kind: "face", scope: queryScope, bodyId: "body-1", id: "face-1" },
    { kind: "edge", scope: queryScope, bodyId: "body-1", id: "edge-1" },
    { kind: "vertex", scope: queryScope, bodyId: "body-1", id: "vertex-1" },
    { kind: "plane", scope: queryScope, id: "plane-1" },
    { kind: "curve", scope: queryScope, id: "curve-1" },
    { kind: "surface", scope: queryScope, id: "surface-1" },
    { kind: "mateConnector", scope: queryScope, id: "mate-connector-1" },
    {
      kind: "region",
      scope: queryScope,
      sketchId: "sketch-1",
      regionId: "region-1",
      signature: "region-signature-v1:test",
      paramsVersion: 2,
    },
    { kind: "part", scope: queryScope, partId: "part-1" },
    { kind: "feature", scope: queryScope, featureId: "feature-instance-1", portId: "body" },
    { kind: "sketch", scope: queryScope, sketchId: "sketch-1" },
    { kind: "sketchEntity", scope: queryScope, sketchId: "sketch-1", entityId: "entity-1" },
    {
      kind: "sketchVertex",
      scope: queryScope,
      sketchId: "sketch-1",
      entityId: "entity-1",
      vertexId: "vertex-2",
      role: "start",
    },
  ];
}

function identityRefs(): unpinnedIdentity.UnpinnedPersistentRef[] {
  return [
    { kind: "body", scope: identityScope, bodyId: sid("body-1") },
    { kind: "face", scope: identityScope, bodyId: sid("body-1"), faceId: sid("face-1") },
    { kind: "edge", scope: identityScope, bodyId: sid("body-1"), edgeId: sid("edge-1") },
    { kind: "vertex", scope: identityScope, bodyId: sid("body-1"), vertexId: sid("vertex-1") },
    { kind: "plane", scope: identityScope, planeId: sid("plane-1") },
    { kind: "curve", scope: identityScope, curveId: sid("curve-1") },
    { kind: "surface", scope: identityScope, surfaceId: sid("surface-1") },
    { kind: "mateConnector", scope: identityScope, mateConnectorId: sid("mate-connector-1") },
    {
      kind: "region",
      scope: identityScope,
      sketchId: sid("sketch-1"),
      regionId: sid("region-1"),
      paramsVersion: 2,
      signature: "region-signature-v1:test",
    },
    { kind: "part", scope: identityScope, partId: sid("part-1") },
    {
      kind: "feature",
      scope: identityScope,
      featureInstanceId: sid("feature-instance-1"),
      portId: "body",
    },
    { kind: "sketch", scope: identityScope, sketchId: sid("sketch-1") },
    {
      kind: "sketchEntity",
      scope: identityScope,
      sketchId: sid("sketch-1"),
      entityId: sid("entity-1"),
    },
    {
      kind: "sketchVertex",
      scope: identityScope,
      sketchId: sid("sketch-1"),
      entityId: sid("entity-1"),
      vertexId: sid("vertex-2"),
      role: "start",
    },
  ];
}

function expectLossy(fn: () => unknown, code: LossyRefError["code"]): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(LossyRefError);
    expect((error as LossyRefError).code).toBe(code);
    return;
  }
  throw new Error(`Expected LossyRefError ${code}, but no error was thrown`);
}

function expectQuantityError(fn: () => unknown, code: QuantityMappingError["code"]): void {
  try {
    fn();
  } catch (error) {
    expect(error).toBeInstanceOf(QuantityMappingError);
    expect((error as QuantityMappingError).code).toBe(code);
    return;
  }
  throw new Error(`Expected QuantityMappingError ${code}, but no error was thrown`);
}

// =============================================================================
// Scope mapping
// =============================================================================

describe("scope mapping (query <-> identity)", () => {
  it("maps every explicit scope field in both directions", () => {
    expect(unpinnedRefScopeFromQueryScope(queryScope)).toEqual(identityScope);
    expect(queryScopeFromUnpinnedRefScope(identityScope)).toEqual(queryScope);
  });

  it("maps the reserved default config id to an explicit default context", () => {
    const defaultContext = configContextFromQueryConfigContextId(DEFAULT_QUERY_CONFIG_CONTEXT_ID);
    expect(defaultContext).toEqual({ mode: "default" });
    expect(queryConfigContextIdFromConfigContext({ mode: "default" })).toBe(
      DEFAULT_QUERY_CONFIG_CONTEXT_ID,
    );

    const defaultScope: unpinnedIdentity.UnpinnedRefScope = {
      ...identityScope,
      configContext: { mode: "default" },
    };
    const queryDefault = queryScopeFromUnpinnedRefScope(defaultScope);
    expect(queryDefault.configContextId).toBe(DEFAULT_QUERY_CONFIG_CONTEXT_ID);
    expect(unpinnedRefScopeFromQueryScope(queryDefault)).toEqual(defaultScope);
  });

  it("maps a concrete versionId to a pinned changeset and back", () => {
    expect(pinnedVersionRefFromVersionId("changeset-9")).toEqual({
      kind: "pinned",
      changesetId: "changeset-9",
    });
    expect(
      versionIdFromPinnedVersionRef({ kind: "pinned", changesetId: "changeset-9" }),
    ).toBe("changeset-9");
  });

  it("rejects version pins query cannot express as one versionId", () => {
    expectLossy(
      () => versionIdFromPinnedVersionRef({ kind: "pinned", namedVersionId: "named-1" }),
      "unrepresentable-field",
    );
    expectLossy(
      () => versionIdFromPinnedVersionRef({ kind: "pinned", changesetIndex: 7 }),
      "unrepresentable-field",
    );
    expectLossy(
      () =>
        versionIdFromPinnedVersionRef({
          kind: "pinned",
          changesetId: "changeset-9",
          changesetIndex: 7,
        }),
      "unrepresentable-field",
    );
  });

  it("fails closed instead of dropping scope locators query cannot carry", () => {
    expectLossy(
      () =>
        queryScopeFromUnpinnedRefScope({
          ...identityScope,
          documentRef: {
            ...identityScope.documentRef,
            iModelId: "imodel-locator-1",
          },
        }),
      "unrepresentable-field",
    );
    expectLossy(
      () =>
        queryScopeFromUnpinnedRefScope({
          ...identityScope,
          workspaceRef: {
            workspaceId: sid("workspace-1"),
            workspaceKind: "partStudio",
          },
        }),
      "unrepresentable-field",
    );
    expectLossy(
      () =>
        queryScopeFromUnpinnedRefScope({
          ...identityScope,
          workspaceRef: {
            workspaceId: sid("workspace-1"),
            ledgerId: "ledger-element-1",
          },
        }),
      "unrepresentable-field",
    );
  });

  it("rejects config revisions and owner-scope inheritance that query cannot carry", () => {
    expectLossy(
      () =>
        queryConfigContextIdFromConfigContext({
          mode: "named",
          configId: "cfg-1",
          configRevision: "rev-2",
        }),
      "unrepresentable-field",
    );
    expectLossy(
      () =>
        queryScopeFromUnpinnedRefScope({
          documentRef: identityScope.documentRef,
          versionRef: identityScope.versionRef,
          configContext: identityScope.configContext,
        }),
      "missing-scope",
    );
    expectLossy(
      () =>
        queryScopeFromUnpinnedRefScope({
          documentRef: identityScope.documentRef,
          workspaceRef: identityScope.workspaceRef,
          configContext: identityScope.configContext,
        }),
      "missing-scope",
    );
    expectLossy(
      () =>
        queryScopeFromUnpinnedRefScope({
          documentRef: identityScope.documentRef,
          workspaceRef: identityScope.workspaceRef,
          versionRef: identityScope.versionRef,
        }),
      "missing-scope",
    );
  });
});

// =============================================================================
// PersistentRef round-trip (14 kinds)
// =============================================================================

describe("persistent ref mapping (query <-> identity)", () => {
  it("covers all 14 kinds and round-trips query -> identity -> query", () => {
    const refs = queryRefs();
    expect(refs).toHaveLength(14);
    expect(new Set(refs.map((ref) => ref.kind)).size).toBe(14);

    for (const ref of refs) {
      const canonical = toUnpinnedPersistentRef(ref);
      expect(fromUnpinnedPersistentRef(canonical), `${ref.kind} round-trip`).toEqual(ref);
    }
  });

  it("round-trips all 14 identity kinds -> query -> identity", () => {
    const refs = identityRefs();
    expect(refs).toHaveLength(14);
    expect(new Set(refs.map((ref) => ref.kind)).size).toBe(14);

    for (const ref of refs) {
      const compiled = fromUnpinnedPersistentRef(ref);
      expect(toUnpinnedPersistentRef(compiled), `${ref.kind} round-trip`).toEqual(ref);
    }
  });

  it("round-trips every sketch vertex role encoding", () => {
    const roles: identity.SketchVertexRefRole[] = [
      "start",
      "end",
      "center",
      { vertex: 0 },
      { controlPoint: 2 },
      { fitPoint: 1 },
      { handle: 3 },
    ];
    for (const role of roles) {
      const encoded = queryRoleFromIdentityRole(role);
      expect(identityRoleFromQueryRole(encoded)).toEqual(role);
    }
  });

  it("rejects a sketchVertex without entityId (identity requires it)", () => {
    const legacy: query.QueryPersistentRef = {
      kind: "sketchVertex",
      scope: queryScope,
      sketchId: "sketch-1",
      vertexId: "vertex-2",
    };
    expectLossy(() => toUnpinnedPersistentRef(legacy), "missing-entity-id");
  });

  it("rejects query-only fields identity cannot represent", () => {
    expectLossy(
      () =>
        toUnpinnedPersistentRef({
          kind: "feature",
          scope: queryScope,
          featureId: "feature-1",
          outputRevision: "3",
        }),
      "unrepresentable-field",
    );
    expectLossy(
      () =>
        toUnpinnedPersistentRef({
          kind: "sketchVertex",
          scope: queryScope,
          sketchId: "sketch-1",
          entityId: "entity-1",
          vertexId: "vertex-2",
          role: "corner:0",
        }),
      "unrepresentable-field",
    );
  });

  it("rejects identity fields query cannot represent", () => {
    expectLossy(
      () =>
        fromUnpinnedPersistentRef({
          kind: "region",
          scope: identityScope,
          sketchId: sid("sketch-1"),
          regionId: sid("region-1"),
          sketchRevision: 3,
        }),
      "unrepresentable-field",
    );
    expectLossy(
      () =>
        fromUnpinnedPersistentRef({
          kind: "region",
          scope: identityScope,
          sketchId: sid("sketch-1"),
          regionId: sid("region-1"),
          paramsVersion: 3,
        }),
      "unrepresentable-field",
    );
    expectLossy(
      () =>
        fromUnpinnedPersistentRef({
          kind: "mateConnector",
          scope: identityScope,
          mateConnectorId: sid("mate-connector-1"),
          bodyId: sid("body-1"),
        }),
      "unrepresentable-field",
    );
  });

  it("rejects legacy storage and positional identity fields", () => {
    expectLossy(
      () =>
        toUnpinnedPersistentRef({
          kind: "body",
          scope: queryScope,
          id: "body-1",
          bodyKey: "0x1234",
        } as unknown as query.QueryPersistentRef),
      "legacy-field",
    );
    expectLossy(
      () =>
        toUnpinnedPersistentRef({
          kind: "face",
          scope: queryScope,
          bodyId: "body-1",
          id: "face-1",
          ECInstanceId: "0x42",
        } as unknown as query.QueryPersistentRef),
      "legacy-field",
    );
    expectLossy(
      () =>
        fromUnpinnedPersistentRef({
          kind: "body",
          scope: identityScope,
          bodyId: sid("body-1"),
          ECInstanceId: "0x42",
        } as unknown as unpinnedIdentity.UnpinnedPersistentRef),
      "legacy-field",
    );
    for (const id of ["5", "42", "-1", "0x1f", "1e3", " ", "__proto__", "constructor", "prototype"]) {
      expectLossy(
        () =>
          toUnpinnedPersistentRef({
            kind: "body",
            scope: queryScope,
            id,
          }),
        "invalid-ref",
      );
    }

    // The adapter must never emit an identity ref its own canonical identity
    // validator would reject.
    expect(unpinnedIdentity.isUnpinnedPersistentRef(toUnpinnedPersistentRef({
      kind: "body",
      scope: queryScope,
      id: "lbid_body_1",
    }))).toBe(true);
    expectLossy(
      () =>
        toUnpinnedPersistentRef({
          kind: "sketchEntity",
          scope: queryScope,
          sketchId: "sketch-1",
          entityId: 7,
        } as unknown as query.QueryPersistentRef),
      "invalid-ref",
    );
  });

  it("rejects unknown fields instead of silently dropping them", () => {
    expectLossy(
      () =>
        fromUnpinnedPersistentRef({
          kind: "body",
          scope: identityScope,
          bodyId: sid("body-1"),
          futureField: true,
        } as unknown as unpinnedIdentity.UnpinnedPersistentRef),
      "unknown-field",
    );
  });
});

// =============================================================================
// Quantity mapping
// =============================================================================

describe("quantity mapping (expression-v2 <-> params)", () => {
  it("round-trips canonical units and dimensions deterministically", () => {
    const quantities: expressionV2.V2Quantity[] = [
      { value: 12.5, unit: "mm", dimension: { length: 1 } },
      { value: 90, unit: "deg", dimension: { angle: 1 } },
      { value: 2, unit: "unitless", dimension: {} },
      { value: 1, unit: "in", dimension: { length: 1 } },
    ];
    for (const quantity of quantities) {
      const paramsQuantity = toParamsQuantity(quantity);
      expect(paramsQuantity).toEqual({
        value: quantity.value,
        unit: quantity.unit,
        dimension: quantity.dimension,
      });
      expect(fromParamsQuantity(paramsQuantity)).toEqual(quantity);
      expect(toParamsQuantity(fromParamsQuantity(paramsQuantity))).toEqual(paramsQuantity);
    }
  });

  it("rejects unknown units, non-finite values and dimension mismatches", () => {
    expectQuantityError(
      () =>
        toParamsQuantity({
          value: 1,
          unit: "furlong" as expressionV2.V2Unit,
          dimension: { length: 1 },
        }),
      "unknown-unit",
    );
    expectQuantityError(
      () =>
        toParamsQuantity({
          value: Number.NaN,
          unit: "mm",
          dimension: { length: 1 },
        }),
      "non-finite",
    );
    expectQuantityError(
      () =>
        toParamsQuantity({
          value: 1,
          unit: "mm",
          dimension: { angle: 1 },
        }),
      "dimension-mismatch",
    );
    expectQuantityError(
      () => fromParamsQuantity({ value: 1, unit: "mm", dimension: { angle: 1 } }),
      "dimension-mismatch",
    );
  });

  it("rejects higher-order unit powers on both sides", () => {
    expectQuantityError(
      () =>
        toParamsQuantity({
          value: 1,
          unit: "mm",
          dimension: { length: 2 },
        }),
      "higher-order-unit",
    );
    expectQuantityError(
      () => fromParamsQuantity({ value: 1, unit: "mm", dimension: { length: 2 } }),
      "higher-order-unit",
    );
  });

  it("rejects unsupported dimension bases instead of dropping them", () => {
    expectQuantityError(
      () =>
        toParamsQuantity({
          value: 1,
          unit: "unitless",
          // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion -- intentionally invalid shape
          dimension: { mass: 1 } as unknown as expressionV2.V2Dimension,
        }),
      "unsupported-dimension",
    );
    expectQuantityError(
      () =>
        fromParamsQuantity({
          value: 1,
          unit: "unitless",
          // eslint-disable-next-line @typescript-eslint/no-unnecessary-type-assertion -- intentionally invalid shape
          dimension: { mass: 1 } as unknown as params.Dimension,
        }),
      "unsupported-dimension",
    );
  });
});

// =============================================================================
// Persisted expression evaluation
// =============================================================================

describe("evaluatePersistedExpressionV2", () => {
  it("evaluates parserVersion 2 through expression-v2 with metadata", () => {
    const result = evaluatePersistedExpressionV2({ text: "sin(30)", parserVersion: 2 });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected success");
    expect(result.value.unit).toBe("unitless");
    expect(result.value.dimension).toEqual({});
    expect(result.value.value).toBeCloseTo(0.5, 12);
    expect(result.dependsOn).toEqual([]);
    expect(result.validity).toBe("valid");
    expect(result.revision).toMatch(/^sha256:[0-9a-f]{64}$/);

    const metadata = result.warnings?.find(
      (warning) => warning.code === "expressionMetadata",
    );
    expect(metadata).toBeDefined();
    expect(metadata?.sourceHash).toBe(expressionV2.sourceHashOf("sin(30)"));
    expect(metadata?.parserVersion).toBe(2);
    expect(metadata?.digest).toBe(result.revision);
  });

  it("evaluates v2 variables and reports dependsOn", () => {
    const variables = new Map<string, expressionV2.V2VariableBinding>([
      ["width", expressionV2.makeV2Quantity(10, "mm")],
    ]);
    const result = evaluatePersistedExpressionV2(
      { text: "#width * 2", parserVersion: 2 },
      variables,
    );
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected success");
    expect(result.value).toEqual({ value: 20, unit: "mm", dimension: { length: 1 } });
    expect(result.dependsOn).toEqual(["width"]);
  });

  it("uses the field default unit only at the boundary", () => {
    const result = evaluatePersistedExpressionV2({
      text: "5",
      parserVersion: 2,
      expectedDimension: { length: 1 },
      defaultUnit: "mm",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error("expected success");
    expect(result.value).toEqual({ value: 5, unit: "mm", dimension: { length: 1 } });
    expect(result.warnings?.some((warning) => warning.code === "implicitFieldUnit")).toBe(true);
  });

  it("keeps parserVersion 1 on the v1 reader (no v2 reinterpretation)", () => {
    const success = evaluatePersistedExpressionV2({ text: "3 + 2", parserVersion: 1 });
    expect(success.ok).toBe(true);
    if (!success.ok) throw new Error("expected success");
    expect(success.value).toEqual({ value: 5, unit: "unitless", dimension: {} });

    const variables = new Map<string, expressionV2.V2VariableBinding>([["a", 2]]);
    const withVariable = evaluatePersistedExpressionV2(
      { text: "#a * 4", parserVersion: 1 },
      variables,
    );
    expect(withVariable.ok).toBe(true);
    if (!withVariable.ok) throw new Error("expected success");
    expect(withVariable.value.value).toBe(8);

    // `%` is a v2 operator; v1 must return a syntax failure, not evaluate it.
    const modulo = evaluatePersistedExpressionV2({ text: "5 % 2", parserVersion: 1 });
    expect(modulo.ok).toBe(false);
    if (modulo.ok) throw new Error("expected failure");
    expect("value" in modulo).toBe(false);
    // v1 tokenization rejects `%` as an invalid character; it is never
    // reinterpreted as the v2 modulo operator.
    expect((modulo as params.EvalFailure).error.code).toBe("invalidChar");

    // v2 keeps its own `%` semantics.
    const v2Modulo = evaluatePersistedExpressionV2({ text: "5 % 2", parserVersion: 2 });
    expect(v2Modulo.ok).toBe(true);
    if (!v2Modulo.ok) throw new Error("expected success");
    expect(v2Modulo.value.value).toBe(1);
  });

  it("rejects dimensioned v1 variables (v1 is numeric-only)", () => {
    const variables = new Map<string, expressionV2.V2VariableBinding>([
      ["len", expressionV2.makeV2Quantity(10, "mm")],
    ]);
    const result = evaluatePersistedExpressionV2(
      { text: "#len", parserVersion: 1 },
      variables,
    );
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected failure");
    expect("value" in result).toBe(false);
    expect((result as params.EvalFailure).error.code).toBe("dimensionMismatch");
  });

  it("never carries a value on failure and preserves metadata/dependsOn", () => {
    const result = evaluatePersistedExpressionV2({ text: "1 / 0", parserVersion: 2 });
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error("expected failure");
    expect("value" in result).toBe(false);
    expect(result.validity).toBe("invalid");
    expect((result as params.EvalFailure).error.code).toBe("divisionByZero");
    expect(result.revision).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(result.dependsOn).toEqual([]);
    expect((result as params.EvalFailure).error.detail?.sourceHash).toBe(expressionV2.sourceHashOf("1 / 0"));
    expect((result as params.EvalFailure).error.detail?.digest).toBe(result.revision);
  });

  it("fails closed on higher parser versions and sourceHash mismatch", () => {
    const unsupported = evaluatePersistedExpressionV2({
      text: "1 + 1",
      parserVersion: 3,
    } as unknown as params.PersistedExpression);
    expect(unsupported.ok).toBe(false);
    if (unsupported.ok) throw new Error("expected failure");
    expect((unsupported as params.EvalFailure).error.code).toBe("PARAMS_VERSION_UNSUPPORTED");
    expect("value" in unsupported).toBe(false);

    const tampered = evaluatePersistedExpressionV2({
      text: "1 + 1",
      parserVersion: 2,
      sourceHash: expressionV2.sourceHashOf("1 + 2"),
    });
    expect(tampered.ok).toBe(false);
    if (tampered.ok) throw new Error("expected failure");
    expect((tampered as params.EvalFailure).error.code).toBe("invalidSnapshot");
    expect("value" in tampered).toBe(false);
  });

  it("honors an explicit evaluation revision", () => {
    const result = evaluatePersistedExpressionV2(
      { text: "2 + 2", parserVersion: 2 },
      undefined,
      { revision: "eval-rev-7" },
    );
    expect(result.revision).toBe("eval-rev-7");
  });
});

// =============================================================================
// Unified modeling export
// =============================================================================

describe("modeling/index unified export", () => {
  it("exposes canonical names plus the aliased parallel surfaces", () => {
    expect(modeling.isPersistentRef).toBeTypeOf("function");
    expect(modeling.parsePersistentRef).toBeTypeOf("function");
    expect(modeling.dimensionEquals).toBeTypeOf("function");
    expect(modeling.expressionV2DimensionEquals).toBeTypeOf("function");
    expect(modeling.evaluateExpressionV2).toBeTypeOf("function");
    expect(modeling.parseOpDefinition).toBeTypeOf("function");
    expect(modeling.toUnpinnedPersistentRef).toBeTypeOf("function");
    expect(modeling.fromUnpinnedPersistentRef).toBeTypeOf("function");
    expect(modeling.toParamsQuantity).toBeTypeOf("function");
    expect(modeling.evaluatePersistedExpressionV2).toBeTypeOf("function");

    // The two dimension comparators are distinct implementations.
    expect(modeling.dimensionEquals).not.toBe(modeling.expressionV2DimensionEquals);
  });
});
