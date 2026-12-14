/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * B-06c configuration contract tests (ADR-MAP-13).
 *
 * These tests mirror the MAP-I6 configuration harness cases in
 * `scripts/map-harness/corpus/config/context.json`:
 * - per-configuration effective values on one base tree;
 * - configured defaults still evaluate rules, unconfigured stays base-only;
 * - complete config-aware cache keys, miss/isolation and no leaks;
 * - command/eval receipt threading and stale writeback;
 * - per-configuration reference resolution;
 * - tree/BOM keys and occurrence quantities;
 * - missing/unknown/version-mismatched configuration fails closed;
 * plus contract-only coverage of visibility conditions, input propagation and
 * overlay cleanup. Pure unit tests only: no RPC, no backend, no persistence,
 * no live stack, no product-evidence claim.
 */

import { describe, expect, it } from "vitest";

import { createQuantity, type Quantity } from "./params.js";
import { stableStringifyJson } from "./canonical-json.js";
import {
  applyConfigRules,
  type ConfigBaseTree,
  type ConfigBomPart,
  ConfigCache,
  configCacheKey,
  type ConfigContext,
  configContextDigest,
  type ConfigDefinition,
  configDefinitionDigest,
  type ConfigError,
  type ConfigErrorCode,
  type ConfigListPropertyDef,
  type ConfigRangePropertyDef,
  type ConfigResult,
  type ConfigTreeFeature,
  type ConfigVisibilityCondition,
  executeConfigCommand,
  isConfiguredConfigDefinition,
  makeConfigCommandEnvelope,
  makeConfigContext,
  planConfigOverlayCleanup,
  preflightConfigOverlayRemoval,
  projectConfigBom,
  projectConfigTree,
  resolveConfigInputPropagations,
  resolveConfiguredReference,
  resolveConfigVisibility,
  reuseCompiledConfigResolution,
  type SelectedConfigValue,
  validateConfigContextShape,
  validateConfigDefinition,
  validateConfigVersionRef,
  writebackWithConfig,
} from "./config.js";

// =============================================================================
// Helpers
// =============================================================================

const V1 = { kind: "pinned", changesetId: "cs-1" } as const;
const V2 = { kind: "pinned", changesetId: "cs-2" } as const;
const WORKSPACE = { documentId: "doc-1", workspaceId: "ws-ps-1" };
const BASE_REVISION = {
  changesetId: "cs-1",
  journalSeq: 10,
  sessionId: "session-a",
  branchId: "branch-main",
};

function expectOk<T>(result: ConfigResult<T>): T {
  if (result.ok === false) {
    throw new Error(`expected success, got ${result.error.code}: ${result.error.message}`);
  }
  return result.value;
}

function expectFailure<T>(
  result: ConfigResult<T>,
  code: ConfigErrorCode,
): ConfigError {
  expect(result.ok).toBe(false);
  if (result.ok === true) {
    throw new Error(`expected failure ${code}, got success`);
  }
  expect(result.error.code).toBe(code);
  return result.error;
}

function q(value: number, unit: string): Quantity {
  const created = createQuantity(value, unit);
  if (created.ok === false) {
    throw new Error(`bad test quantity ${value} ${unit}: ${created.error.code}`);
  }
  return created.value;
}

function expectQuantity(value: unknown, expected: number, unit: string): void {
  expect(value).toBeDefined();
  const quantity = value as Quantity;
  expect(quantity.unit).toBe(unit);
  expect(quantity.value).toBeCloseTo(expected, 12);
}

function definitionV1(defaultOptionId = "small"): ConfigDefinition {
  return {
    workspaceRef: { ...WORKSPACE },
    configSchemaVersion: "1",
    configDefinitionVersion: "cdv-1",
    properties: [
      {
        propertyId: "size",
        name: "Size",
        kind: "list",
        options: [
          { optionId: "small", value: "small" },
          { optionId: "large", value: "large" },
        ],
        defaultOptionId,
      },
      {
        propertyId: "thickness",
        name: "Thickness",
        kind: "range",
        valueType: "length",
        minimum: q(1, "mm"),
        maximum: q(10, "mm"),
        step: q(1, "mm"),
        defaultValue: q(2, "mm"),
      },
      {
        propertyId: "paint",
        name: "Paint",
        kind: "checkbox",
        defaultValue: true,
      },
    ],
    rules: [
      {
        ruleId: "r-suppress",
        kind: "feature.suppression",
        target: { featureId: "feature-chamfer" },
        suppressed: { propertyId: "size", equals: "large" },
      },
      {
        ruleId: "r-depth",
        kind: "feature.parameter",
        target: { featureId: "feature-extrude", fieldKey: "depth" },
        value: { kind: "property", propertyId: "thickness" },
      },
      {
        ruleId: "r-width",
        kind: "variable.override",
        target: { variableId: "var-width" },
        value: {
          kind: "listChoice",
          propertyId: "size",
          choices: [
            { optionId: "small", value: q(10, "mm") },
            { optionId: "large", value: q(20, "mm") },
          ],
        },
      },
      {
        ruleId: "r-number",
        kind: "part.property",
        target: { partId: "part-1", propertyId: "number" },
        value: {
          kind: "listChoice",
          propertyId: "size",
          choices: [
            { optionId: "small", value: "PN-S" },
            { optionId: "large", value: "PN-L" },
          ],
        },
      },
    ],
    visibilityConditions: [],
    inputPropagations: [],
  };
}

function selection(
  size: string,
  thickness: number,
  paint: boolean,
): unknown[] {
  return [
    { propertyId: "size", kind: "list", optionId: size },
    { propertyId: "thickness", kind: "range", value: q(thickness, "mm") },
    { propertyId: "paint", kind: "checkbox", value: paint },
  ];
}

function makeContext(
  definition: ConfigDefinition | null,
  values?: unknown,
): ConfigContext {
  return expectOk(
    makeConfigContext(definition, { versionRef: V1, selectedValues: values }),
  ).context;
}

function ctxA(definition: ConfigDefinition): ConfigContext {
  return makeContext(definition, selection("small", 2, true));
}

function ctxB(definition: ConfigDefinition): ConfigContext {
  return makeContext(definition, selection("large", 8, false));
}

function baseTree(): ConfigBaseTree {
  return {
    params: {
      "feature-extrude": { depth: q(5, "mm") },
      "feature-chamfer": {},
    },
    variables: { "var-width": q(12, "mm") },
    suppression: { "feature-chamfer": false },
    partProperties: { "part-1": { ["number"]: "PN-BASE" } },
  };
}

function cacheInput(
  context: ConfigContext,
  definition: ConfigDefinition,
  overrides: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    documentRef: "doc-1",
    workspaceRef: "ws-ps-1",
    versionRef: V1,
    featureId: "feature-extrude",
    portId: "main",
    paramsVersion: 3,
    definitionVersion: 2,
    context,
    definition,
    queryResolutionDigest: "sha256:q-1",
    revision: "cs-1",
    kernel: { id: "trueform", version: "1" },
    solver: { id: "shengmo", version: "1" },
    tolerances: { solverLengthTolerance: { kind: "solverLengthTolerance", value: 1e-6, unit: "mm" } },
    seed: 7,
    ...overrides,
  };
}

function selectedValue(
  context: ConfigContext,
  propertyId: string,
): SelectedConfigValue {
  if (context.kind !== "configured") {
    throw new Error("expected a configured context");
  }
  const found = context.instance.selectedValues.find(
    (entry) => entry.propertyId === propertyId,
  );
  if (found === undefined) {
    throw new Error(`no selected value for ${propertyId}`);
  }
  return found;
}

function selectedRangeQuantity(
  context: ConfigContext,
  propertyId: string,
): Quantity {
  const selected = selectedValue(context, propertyId);
  if (selected.kind !== "range") {
    throw new Error(`selection for ${propertyId} is not a range`);
  }
  return selected.value;
}

function sizeProperty(definition: ConfigDefinition): ConfigListPropertyDef {
  return definition.properties.find(
    (property) => property.propertyId === "size",
  ) as ConfigListPropertyDef;
}

function thicknessProperty(definition: ConfigDefinition): ConfigRangePropertyDef {
  return definition.properties.find(
    (property) => property.propertyId === "thickness",
  ) as ConfigRangePropertyDef;
}

// =============================================================================
// Definition validation
// =============================================================================

describe("config definition validation", () => {
  it("validates list/range/checkbox properties and canonicalizes range units", () => {
    const definition = definitionV1();
    (definition.properties[1] as ConfigRangePropertyDef).maximum = q(1, "cm");
    (definition.properties[1] as ConfigRangePropertyDef).defaultValue = q(0.2, "cm");
    const checked = expectOk(validateConfigDefinition(definition));
    expect(checked.properties).toHaveLength(3);
    expect(checked.rules).toHaveLength(4);
    const thickness = checked.properties.find(
      (property) => property.propertyId === "thickness",
    ) as ConfigRangePropertyDef;
    expectQuantity(thickness.maximum, 10, "mm");
    expectQuantity(thickness.defaultValue, 2, "mm");
    expectQuantity(thickness.step, 1, "mm");
    expect(isConfiguredConfigDefinition(checked)).toBe(true);
    expect(configDefinitionDigest(checked)).toBe(configDefinitionDigest(checked));
  });

  it("treats an empty definition as unconfigured", () => {
    const checked = expectOk(
      validateConfigDefinition({
        workspaceRef: { ...WORKSPACE },
        configSchemaVersion: "1",
        configDefinitionVersion: "cdv-empty",
        properties: [],
        rules: [],
        visibilityConditions: [],
        inputPropagations: [],
      }),
    );
    expect(isConfiguredConfigDefinition(checked)).toBe(false);
  });

  it("rejects an invalid list default option", () => {
    const definition = definitionV1("missing");
    expectFailure(validateConfigDefinition(definition), "invalidDefinition");
  });

  it("rejects an out-of-bounds range default", () => {
    const definition = definitionV1();
    thicknessProperty(definition).defaultValue = q(11, "mm");
    expectFailure(validateConfigDefinition(definition), "invalidDefinition");
  });

  it("rejects an invalid range step", () => {
    const definition = definitionV1();
    thicknessProperty(definition).step = q(0, "mm");
    expectFailure(validateConfigDefinition(definition), "invalidDefinition");
  });

  it("rejects unknown high and unsupported schema versions", () => {
    const high = { ...definitionV1(), configSchemaVersion: "2" };
    expectFailure(validateConfigDefinition(high), "unknownHighConfigSchemaVersion");
    const odd = { ...definitionV1(), configSchemaVersion: "v1" };
    expectFailure(validateConfigDefinition(odd), "unsupportedConfigSchemaVersion");
  });

  it("rejects duplicate property and rule ids", () => {
    const duplicateProperty = definitionV1();
    duplicateProperty.properties.push({
      propertyId: "size",
      name: "Other size",
      kind: "checkbox",
      defaultValue: false,
    });
    expectFailure(validateConfigDefinition(duplicateProperty), "duplicateDefinitionId");

    const duplicateRule = definitionV1();
    duplicateRule.rules.push({ ...duplicateRule.rules[1] });
    expectFailure(validateConfigDefinition(duplicateRule), "duplicateDefinitionId");
  });

  it("rejects overlapping rules on one target instead of using array order", () => {
    const definition = definitionV1();
    definition.rules.push({
      ruleId: "r-depth-2",
      kind: "feature.parameter",
      target: { featureId: "feature-extrude", fieldKey: "depth" },
      value: { kind: "constant", value: q(9, "mm") },
    });
    expectFailure(validateConfigDefinition(definition), "overlappingRules");
  });

  it("requires listChoice to map every list option", () => {
    const definition = definitionV1();
    const rule = definition.rules.find((entry) => entry.ruleId === "r-width");
    if (rule === undefined || rule.kind !== "variable.override" || rule.value.kind !== "listChoice") {
      throw new Error("test definition changed");
    }
    rule.value.choices = [{ optionId: "small", value: q(10, "mm") }];
    expectFailure(validateConfigDefinition(definition), "invalidRule");
  });

  it("rejects predicates and value sources with unknown properties", () => {
    const badPredicate = definitionV1();
    const suppression = badPredicate.rules[0];
    if (suppression.kind !== "feature.suppression") throw new Error("test definition changed");
    suppression.suppressed = { propertyId: "ghost", equals: "large" };
    expectFailure(validateConfigDefinition(badPredicate), "invalidRule");

    const badSource = definitionV1();
    const depth = badSource.rules[1];
    if (depth.kind !== "feature.parameter") throw new Error("test definition changed");
    depth.value = { kind: "property", propertyId: "ghost" };
    expectFailure(validateConfigDefinition(badSource), "invalidRule");
  });

  it("rejects unknown visibility targets and unknown list options", () => {
    const unknownTarget = definitionV1();
    unknownTarget.visibilityConditions.push({
      conditionId: "c-bad",
      targetPropertyId: "feature-chamfer",
      visible: { propertyId: "size", equals: "large" },
    });
    expectFailure(validateConfigDefinition(unknownTarget), "invalidDefinition");

    const unknownOption = definitionV1();
    unknownOption.visibilityConditions.push({
      conditionId: "c-bad-option",
      targetPropertyId: "size",
      targetOptionId: "ghost",
      visible: { propertyId: "size", equals: "large" },
    });
    expectFailure(validateConfigDefinition(unknownOption), "invalidDefinition");
  });

  it("rejects propagation type mismatch and duplicate targets", () => {
    const typeMismatch = definitionV1();
    typeMismatch.inputPropagations.push({
      propagationId: "prop-paint",
      sourcePropertyId: "paint",
      sourceWorkspaceRef: { ...WORKSPACE },
      sourceVersionRef: V1,
      sourceConfigDefinitionVersion: "cdv-1",
      targetInputId: "asm-paint",
      valueType: "length",
      required: true,
    });
    expectFailure(validateConfigDefinition(typeMismatch), "propagationTypeMismatch");

    const duplicateTarget = definitionV1();
    duplicateTarget.inputPropagations.push(
      {
        propagationId: "prop-size",
        sourcePropertyId: "size",
        sourceWorkspaceRef: { ...WORKSPACE },
        sourceVersionRef: V1,
        sourceConfigDefinitionVersion: "cdv-1",
        targetInputId: "asm-input",
        valueType: "string",
        required: true,
      },
      {
        propagationId: "prop-paint",
        sourcePropertyId: "paint",
        sourceWorkspaceRef: { ...WORKSPACE },
        sourceVersionRef: V1,
        sourceConfigDefinitionVersion: "cdv-1",
        targetInputId: "asm-input",
        valueType: "boolean",
        required: false,
      },
    );
    expectFailure(validateConfigDefinition(duplicateTarget), "duplicatePropagationTarget");
  });
});

// =============================================================================
// Version pin / ConfigContext / defaults
// =============================================================================

describe("version pin and ConfigContext", () => {
  it("accepts only explicit pinned versions and rejects head/latest fallback", () => {
    expect(expectOk(validateConfigVersionRef(V1)).kind).toBe("pinned");
    expectFailure(validateConfigVersionRef({ kind: "head", changesetId: "cs-1" }), "invalidVersionRef");
    expectFailure(validateConfigVersionRef({ kind: "pinned", namedVersionId: "latest" }), "invalidVersionRef");
    expectFailure(validateConfigVersionRef({ kind: "pinned" }), "invalidVersionRef");
    expectFailure(validateConfigVersionRef(undefined), "invalidVersionRef");
  });

  it("completes and validates the default configuration without explicit selection", () => {
    const definition = definitionV1("large");
    const made = expectOk(
      makeConfigContext(definition, { versionRef: V1 }),
    );
    expect(made.context.kind).toBe("configured");
    if (made.context.kind !== "configured") return;
    expect(made.context.instance.configDefinitionVersion).toBe("cdv-1");
    expect(made.context.instance.selectedValues).toHaveLength(3);
    expect(selectedValue(made.context, "size")).toEqual({
      propertyId: "size",
      kind: "list",
      optionId: "large",
    });
    expectQuantity(selectedRangeQuantity(made.context, "thickness"), 2, "mm");
    expect(selectedValue(made.context, "paint")).toEqual({
      propertyId: "paint",
      kind: "checkbox",
      value: true,
    });

    const applied = expectOk(
      applyConfigRules({
        definition,
        context: made.context,
        base: baseTree(),
      }),
    );
    expect(applied.appliedRules).toBe(4);
    expect(applied.effective.suppression["feature-chamfer"]).toBe(true);
    expect(applied.configDefinitionVersion).toBe("cdv-1");
    expectQuantity(applied.effective.params["feature-extrude"].depth, 2, "mm");
    expectQuantity(applied.effective.variables["var-width"], 20, "mm");
    expect(applied.effective.partProperties["part-1"].number).toBe("PN-L");
  });

  it("sorts explicit selections deterministically regardless of input order", () => {
    const definition = definitionV1();
    const reversed = selection("small", 2, true).slice().reverse();
    const context = makeContext(definition, reversed);
    if (context.kind !== "configured") throw new Error("expected configured context");
    const ids = context.instance.selectedValues.map((entry) => entry.propertyId);
    expect(ids).toEqual(ids.slice().sort((left, right) => left.localeCompare(right)));
  });

  it("keeps unconfigured workspaces base-only and applies zero rules", () => {
    const unconfigured = makeContext(null);
    expect(unconfigured.kind).toBe("unconfigured");
    const base = baseTree();
    const baseSnapshot = stableStringifyJson(base);
    const applied = expectOk(
      applyConfigRules({ definition: null, context: unconfigured, base }),
    );
    expect(applied.appliedRules).toBe(0);
    expect(applied.configDefinitionVersion).toBeNull();
    expect(applied.baseUnchanged).toBe(true);
    expect(stableStringifyJson(base)).toBe(baseSnapshot);
    expect(applied.effective.suppression["feature-chamfer"]).toBe(false);
    expectQuantity(applied.effective.params["feature-extrude"].depth, 5, "mm");
  });

  it("fails closed on unknown, duplicate, out-of-bounds and misaligned selections", () => {
    const definition = definitionV1();
    expectFailure(
      makeConfigContext(definition, {
        versionRef: V1,
        selectedValues: [
          ...selection("small", 2, true),
          { propertyId: "ghost", kind: "checkbox", value: true },
        ],
      }),
      "unknownProperty",
    );
    expectFailure(
      makeConfigContext(definition, {
        versionRef: V1,
        selectedValues: [
          { propertyId: "size", kind: "list", optionId: "ghost" },
          ...selection("small", 2, true).slice(1),
        ],
      }),
      "unknownOption",
    );
    expectFailure(
      makeConfigContext(definition, {
        versionRef: V1,
        selectedValues: selection("small", 11, true),
      }),
      "invalidSelection",
    );
    expectFailure(
      makeConfigContext(definition, {
        versionRef: V1,
        selectedValues: selection("small", 2.5, true),
      }),
      "invalidSelection",
    );
    expectFailure(
      makeConfigContext(definition, {
        versionRef: V1,
        selectedValues: [...selection("small", 2, true), {
          propertyId: "size",
          kind: "list",
          optionId: "large",
        }],
      }),
      "duplicateSelection",
    );
  });

  it("rejects selected values on an unconfigured workspace", () => {
    expectFailure(
      makeConfigContext(null, {
        versionRef: V1,
        selectedValues: selection("small", 2, true),
      }),
      "unexpectedSelection",
    );
  });
});

// =============================================================================
// Override/default rules on one base tree
// =============================================================================

describe("configuration overlay on one base tree", () => {
  it("produces per-configuration effective values without rewriting base values", () => {
    const definition = definitionV1();
    const contextA = ctxA(definition);
    const contextB = ctxB(definition);
    const base = baseTree();
    const baseSnapshot = stableStringifyJson(base);

    const appliedA = expectOk(applyConfigRules({ definition, context: contextA, base }));
    const appliedB = expectOk(applyConfigRules({ definition, context: contextB, base }));

    expectQuantity(appliedA.effective.params["feature-extrude"].depth, 2, "mm");
    expectQuantity(appliedB.effective.params["feature-extrude"].depth, 8, "mm");
    expectQuantity(appliedA.effective.variables["var-width"], 10, "mm");
    expectQuantity(appliedB.effective.variables["var-width"], 20, "mm");
    expect(appliedA.effective.suppression["feature-chamfer"]).toBe(false);
    expect(appliedB.effective.suppression["feature-chamfer"]).toBe(true);
    expect(appliedA.effective.partProperties["part-1"].number).toBe("PN-S");
    expect(appliedB.effective.partProperties["part-1"].number).toBe("PN-L");

    expect(stableStringifyJson(base)).toBe(baseSnapshot);
    expect(appliedA.baseUnchanged).toBe(true);
    expect(appliedB.baseUnchanged).toBe(true);
    expect(appliedA.resolvedConfigDigest).not.toBe(appliedB.resolvedConfigDigest);
  });

  it("matches an independently computed resolvedConfigDigest in every projection", () => {
    const definition = definitionV1();
    const contextA = ctxA(definition);
    const contextB = ctxB(definition);
    const digestA = expectOk(configContextDigest(contextA, definition));
    const digestB = expectOk(configContextDigest(contextB, definition));
    const appliedA = expectOk(
      applyConfigRules({ definition, context: contextA, base: baseTree() }),
    );
    const appliedB = expectOk(
      applyConfigRules({ definition, context: contextB, base: baseTree() }),
    );
    expect(appliedA.resolvedConfigDigest).toBe(digestA.digest);
    expect(appliedB.resolvedConfigDigest).toBe(digestB.digest);
    expect(digestA.digest).not.toBe(digestB.digest);
  });

  it("is insensitive to rule array order for effective values", () => {
    const definition = definitionV1();
    const reversed: ConfigDefinition = {
      ...definition,
      rules: definition.rules.slice().reverse(),
    };
    const context = ctxA(definition);
    const normal = expectOk(
      applyConfigRules({ definition, context, base: baseTree() }),
    );
    const reordered = expectOk(
      applyConfigRules({ definition: reversed, context, base: baseTree() }),
    );
    expect(stableStringifyJson(normal.effective)).toBe(stableStringifyJson(reordered.effective));
  });

  it("fails closed for expression value sources instead of falling back to base", () => {
    const definition = definitionV1();
    const depth = definition.rules[1];
    if (depth.kind !== "feature.parameter") throw new Error("test definition changed");
    depth.value = {
      kind: "expression",
      expression: { text: "thickness + 1mm", parserVersion: 2 },
    };
    const context = ctxA(definition);
    expectFailure(
      applyConfigRules({ definition, context, base: baseTree() }),
      "unsupportedConfigExpression",
    );
  });

  it("requires a context and rejects unconfigured/incomplete/stale contexts", () => {
    const definition = definitionV1();
    expectFailure(
      applyConfigRules({ definition, context: undefined, base: baseTree() }),
      "configRequired",
    );

    const unconfigured = makeContext(null);
    expectFailure(
      applyConfigRules({ definition, context: unconfigured, base: baseTree() }),
      "configuredWorkspaceRequiresContext",
    );

    const incomplete = {
      kind: "configured",
      versionRef: V1,
      instance: {
        configDefinitionVersion: "cdv-1",
        selectedValues: [{ propertyId: "size", kind: "list", optionId: "small" }],
      },
    };
    const incompleteError = expectFailure(
      configContextDigest(incomplete, definition),
      "incompleteSelection",
    );
    expect(incompleteError.details?.missing).toEqual(["thickness", "paint"]);

    const wrongVersion = {
      kind: "configured",
      versionRef: V1,
      instance: {
        configDefinitionVersion: "cdv-99",
        selectedValues: selection("small", 2, true),
      },
    };
    expectFailure(
      configContextDigest(wrongVersion, definition),
      "definitionVersionMismatch",
    );
  });
});

// =============================================================================
// Cache: complete keys and isolation
// =============================================================================

describe("config-aware cache keys and isolation", () => {
  it("builds a complete deterministic key with config revision and digests", () => {
    const definition = definitionV1();
    const context = ctxA(definition);
    const keyA = expectOk(configCacheKey(cacheInput(context, definition)));
    const keyARepeat = expectOk(configCacheKey(cacheInput(context, definition)));
    const keyB = expectOk(configCacheKey(cacheInput(ctxB(definition), definition)));

    expect(keyA.key).toBe(keyARepeat.key);
    expect(keyA.key).not.toBe(keyB.key);
    expect(keyA.components.configVersion).toBe(stableStringifyJson(V1));
    expect(keyA.components.configDefinitionVersion).toBe("cdv-1");
    expect(typeof keyA.components.selectedValuesDigest).toBe("string");
    expect(keyA.components.resolvedConfigDigest.startsWith("sha256:")).toBe(true);
    expect(keyA.components.paramsVersion).toBe(3);
    expect(keyA.components.definitionVersion).toBe(2);
  });

  it("misses on another configuration and never consumes an artifact", () => {
    const definition = definitionV1();
    const contextA = ctxA(definition);
    const contextB = ctxB(definition);
    const keyA = expectOk(configCacheKey(cacheInput(contextA, definition)));
    const keyB = expectOk(configCacheKey(cacheInput(contextB, definition)));

    const cache = new ConfigCache();
    expectOk(
      cache.store({
        key: keyA.key,
        resolvedConfigDigest: keyA.components.resolvedConfigDigest,
        artifactId: "artifact-A",
        value: { depth: q(2, "mm") },
      }),
    );
    const miss = expectFailure(
      cache.lookup({ key: keyB.key, context: contextB, definition }),
      "cacheMiss",
    );
    expect(miss.details?.requestedDigest).toBe(keyB.components.resolvedConfigDigest);
    expect(cache.size()).toBe(1);
    expect(cache.misses).toBe(1);

    const hit = expectOk(
      cache.lookup({ key: keyA.key, context: contextA, definition }),
    );
    expect(hit.artifactId).toBe("artifact-A");
    expect(hit.resolvedConfigDigest).toBe(keyA.components.resolvedConfigDigest);
    expect(hit.value).toEqual({ depth: q(2, "mm") });
    expect(cache.hits).toBe(1);
  });

  it("rejects a cache lookup under a different configuration digest", () => {
    const definition = definitionV1();
    const contextA = ctxA(definition);
    const contextB = ctxB(definition);
    const keyA = expectOk(configCacheKey(cacheInput(contextA, definition)));
    const digestB = expectOk(configContextDigest(contextB, definition));
    const cache = new ConfigCache();
    expectOk(
      cache.store({
        key: keyA.key,
        resolvedConfigDigest: keyA.components.resolvedConfigDigest,
        artifactId: "artifact-A",
        value: { only: "A" },
      }),
    );

    const leaked = expectFailure(
      cache.lookup({ key: keyA.key, context: contextB, definition }),
      "configDigestMismatch",
    );
    expect(leaked.details?.entryDigest).toBe(keyA.components.resolvedConfigDigest);
    expect(leaked.details?.requestedDigest).toBe(digestB.digest);
    expect(cache.hits).toBe(0);
  });

  it("rejects cross-config artifact reuse and key rebinding", () => {
    const definition = definitionV1();
    const contextA = ctxA(definition);
    const contextB = ctxB(definition);
    const keyA = expectOk(configCacheKey(cacheInput(contextA, definition)));
    const keyB = expectOk(configCacheKey(cacheInput(contextB, definition)));
    const cache = new ConfigCache();
    expectOk(
      cache.store({
        key: keyA.key,
        resolvedConfigDigest: keyA.components.resolvedConfigDigest,
        artifactId: "artifact-A",
        value: { only: "A" },
      }),
    );
    const entry = cache.getEntry(keyA.key);
    expect(entry).toBeDefined();
    expectFailure(
      cache.reuseArtifact({ entry, context: contextB, definition }),
      "crossConfigReuse",
    );
    expectFailure(
      cache.store({
        key: keyA.key,
        resolvedConfigDigest: keyB.components.resolvedConfigDigest,
        artifactId: "artifact-B",
        value: { only: "B" },
      }),
      "cacheKeyCollision",
    );
  });

  it("rejects incomplete keys and mismatched version pins", () => {
    const definition = definitionV1();
    const context = ctxA(definition);
    expectFailure(
      configCacheKey(cacheInput(context, definition, { kernel: undefined })),
      "cacheKeyIncomplete",
    );
    expectFailure(
      configCacheKey(cacheInput(context, definition, { context: undefined })),
      "configRequired",
    );
    expectFailure(
      configCacheKey(cacheInput(context, definition, { versionRef: V2 })),
      "configVersionMismatch",
    );
  });

  it("changes the key on definition/version changes and keeps old entries scoped", () => {
    const definitionV1Def = definitionV1();
    const definitionV2Def: ConfigDefinition = {
      ...definitionV1(),
      configDefinitionVersion: "cdv-2",
    };
    const contextA = ctxA(definitionV1Def);
    const keyA = expectOk(configCacheKey(cacheInput(contextA, definitionV1Def)));
    const cache = new ConfigCache();
    expectOk(
      cache.store({
        key: keyA.key,
        resolvedConfigDigest: keyA.components.resolvedConfigDigest,
        artifactId: "artifact-A",
        value: { only: "A" },
      }),
    );

    const contextV2 = expectOk(
      makeConfigContext(definitionV2Def, {
        versionRef: V2,
        selectedValues: selection("small", 2, true),
      }),
    ).context;
    const keyV2 = expectOk(
      configCacheKey(
        cacheInput(contextV2, definitionV2Def, {
          versionRef: V2,
          revision: "cs-2",
        }),
      ),
    );
    expect(keyV2.key).not.toBe(keyA.key);

    expectFailure(
      cache.lookup({ key: keyA.key, context: contextV2, definition: definitionV2Def }),
      "configDigestMismatch",
    );
    expectOk(cache.lookup({ key: keyA.key, context: contextA, definition: definitionV1Def }));
  });
});

// =============================================================================
// Command / eval receipt / writeback
// =============================================================================

describe("command/eval receipt threading", () => {
  it("carries the complete context and digest through preview, commit and writeback", () => {
    const definition = definitionV1();
    const context = ctxA(definition);
    const envelopeResult = expectOk(
      makeConfigCommandEnvelope({
        opId: "op-config-1",
        baseRevision: BASE_REVISION,
        idempotencyKey: "idem-config-1",
        actor: "user-1",
        sessionId: "session-a",
        groupId: "group-config-1",
        context,
        definition,
        payload: { featureId: "feature-extrude", depthRule: "thickness" },
      }),
    );
    const digest = expectOk(configContextDigest(context, definition));
    expect(stableStringifyJson(envelopeResult.envelope.config)).toBe(stableStringifyJson(context));
    expect(envelopeResult.envelope.resolvedConfigDigest).toBe(digest.digest);
    expect(envelopeResult.envelope.payloadHash.startsWith("sha256:")).toBe(true);

    const preview = expectOk(
      executeConfigCommand({
        envelope: envelopeResult.envelope,
        definition,
        base: baseTree(),
        featureId: "feature-extrude",
        preview: true,
      }),
    );
    const commit = expectOk(
      executeConfigCommand({
        envelope: envelopeResult.envelope,
        definition,
        base: baseTree(),
        featureId: "feature-extrude",
        preview: false,
      }),
    );
    expect(preview.writes).toBe(0);
    expect(preview.receipt.status).toBe("previewed");
    expect(commit.writes).toBeGreaterThan(0);
    expect(commit.receipt.status).toBe("committed");
    expect(preview.receipt.resolvedConfigDigest).toBe(commit.receipt.resolvedConfigDigest);
    expect(commit.receipt.resolvedConfigDigest).toBe(digest.digest);
    expect(commit.receipt.configDefinitionVersion).toBe("cdv-1");
    expect(commit.receipt.selectedValuesDigest).toBe(digest.selectedValuesDigest);
    expect(commit.receipt.affectedFeatureIds).toEqual(["feature-extrude"]);

    const writeback = expectOk(
      writebackWithConfig({
        receipt: commit.receipt,
        currentContext: context,
        definition,
      }),
    );
    expect(writeback.status).toBe("accepted");
    expect(writeback.writes).toBe(1);

    expectFailure(
      writebackWithConfig({
        receipt: commit.receipt,
        currentContext: ctxB(definition),
        definition,
      }),
      "staleConfig",
    );
  });

  it("rejects a stale envelope and commands/eval without a ConfigContext", () => {
    const definition = definitionV1();
    const context = ctxA(definition);
    const made = expectOk(
      makeConfigCommandEnvelope({
        opId: "op-stale",
        baseRevision: BASE_REVISION,
        actor: "user-1",
        sessionId: "session-a",
        context,
        definition,
      }),
    );
    const staleEnvelope = {
      ...made.envelope,
      resolvedConfigDigest: "sha256:stale",
    };
    expectFailure(
      executeConfigCommand({ envelope: staleEnvelope, definition, base: baseTree() }),
      "staleConfig",
    );

    expectFailure(
      makeConfigCommandEnvelope({
        opId: "op-missing",
        baseRevision: BASE_REVISION,
        actor: "user-1",
        sessionId: "session-a",
        definition,
      }),
      "configRequired",
    );
    expectFailure(
      executeConfigCommand({
        envelope: { opId: "op-missing", groupId: "group" },
        definition,
        base: baseTree(),
      }),
      "configRequired",
    );
  });
});

// =============================================================================
// Per-configuration references
// =============================================================================

describe("per-configuration references", () => {
  it("resolves the same reference differently per configuration at one pinned version", () => {
    const definition = definitionV1();
    const contextA = ctxA(definition);
    const contextB = ctxB(definition);
    const digestA = expectOk(configContextDigest(contextA, definition));
    const digestB = expectOk(configContextDigest(contextB, definition));
    const targetsByDigest = {
      [digestA.digest]: { "face-anchor": "face-a" },
      [digestB.digest]: { "face-anchor": "face-b" },
    };
    const ref = { kind: "face", id: "face-anchor" };
    const resolvedA = expectOk(
      resolveConfiguredReference({ context: contextA, definition, ref, targetsByDigest }),
    );
    const resolvedB = expectOk(
      resolveConfiguredReference({ context: contextB, definition, ref, targetsByDigest }),
    );
    expect(resolvedA.resolvedId).toBe("face-a");
    expect(resolvedB.resolvedId).toBe("face-b");
    expect(resolvedA.resolvedConfigDigest).toBe(digestA.digest);
    expect(resolvedB.resolvedConfigDigest).toBe(digestB.digest);

    const compiledA = { resolvedConfigDigest: digestA.digest, refs: [resolvedA] };
    expectOk(
      reuseCompiledConfigResolution({ compiled: compiledA, context: contextA, definition }),
    );
    const cross = expectFailure(
      reuseCompiledConfigResolution({ compiled: compiledA, context: contextB, definition }),
      "crossConfigResolution",
    );
    expect(cross.details?.compiledDigest).toBe(digestA.digest);
    expect(cross.details?.requestedDigest).toBe(digestB.digest);
  });

  it("fails closed when a per-config target table is missing (no head fallback)", () => {
    const definition = definitionV1();
    const contextB = ctxB(definition);
    const digestA = expectOk(configContextDigest(ctxA(definition), definition));
    const digestB = expectOk(configContextDigest(contextB, definition));
    const missing = expectFailure(
      resolveConfiguredReference({
        context: contextB,
        definition,
        ref: { kind: "face", id: "face-anchor" },
        targetsByDigest: { [digestA.digest]: { "face-anchor": "face-a" } },
      }),
      "missingConfigTarget",
    );
    expect(JSON.stringify(missing)).not.toContain("face-a");

    expectFailure(
      resolveConfiguredReference({
        context: contextB,
        definition,
        ref: { kind: "face", id: "missing-ref" },
        targetsByDigest: {
          [digestA.digest]: { "face-anchor": "face-a" },
          [digestB.digest]: { "face-anchor": "face-b" },
        },
      }),
      "staleReference",
    );
    expectFailure(
      resolveConfiguredReference({ context: contextB, definition, ref: { kind: "face" } }),
      "invalidReference",
    );
  });
});

// =============================================================================
// Tree / BOM projections
// =============================================================================

describe("configuration-aware tree and BOM", () => {
  it("projects a per-configuration tree without cloning feature identity", () => {
    const definition = definitionV1();
    const features: ConfigTreeFeature[] = [
      { featureId: "feature-extrude", name: "Extrude" },
      { featureId: "feature-chamfer", name: "Chamfer" },
    ];
    const treeA = expectOk(
      projectConfigTree({
        workspaceRef: WORKSPACE,
        versionRef: V1,
        context: ctxA(definition),
        definition,
        features,
        base: baseTree(),
      }),
    );
    const treeB = expectOk(
      projectConfigTree({
        workspaceRef: WORKSPACE,
        versionRef: V1,
        context: ctxB(definition),
        definition,
        features,
        base: baseTree(),
      }),
    );
    expect(treeA.rows.map((row) => row.featureId)).toEqual([
      "feature-extrude",
      "feature-chamfer",
    ]);
    expect(treeB.rows.map((row) => row.featureId)).toEqual(["feature-extrude"]);
    expect(treeB.suppressed).toEqual(["feature-chamfer"]);
    expect(treeA.key).not.toBe(treeB.key);
    expect(treeA.rows.every((row) => row.resolvedConfigDigest === treeA.resolvedConfigDigest)).toBe(true);
    expect(treeB.rows.every((row) => row.resolvedConfigDigest === treeB.resolvedConfigDigest)).toBe(true);
    expect(treeA.rows[0].featureId).toBe(treeB.rows[0].featureId);
  });

  it("rejects tree projection when the pinned version drifts from the context", () => {
    const definition = definitionV1();
    expectFailure(
      projectConfigTree({
        workspaceRef: WORKSPACE,
        versionRef: V2,
        context: ctxA(definition),
        definition,
        features: [],
      }),
      "configVersionMismatch",
    );
  });

  it("projects a BOM with configured part numbers and occurrence quantities", () => {
    const definition = definitionV1();
    const parts: ConfigBomPart[] = [
      {
        partId: "part-1",
        valid: true,
        propertyRevision: "props-r1",
        occurrenceCount: 2,
        baseNumber: "PN-BASE",
      },
    ];
    const bomA = expectOk(
      projectConfigBom({ context: ctxA(definition), definition, parts, versionRef: V1 }),
    );
    const bomB = expectOk(
      projectConfigBom({ context: ctxB(definition), definition, parts, versionRef: V1 }),
    );
    expect(bomA.items[0].partNumber).toBe("PN-S");
    expect(bomB.items[0].partNumber).toBe("PN-L");
    expect(bomA.items[0].quantity).toBe(2);
    expect(bomB.items[0].quantity).toBe(2);
    expect(bomA.totalQuantity).toBe(2);
    expect(bomB.totalQuantity).toBe(2);
    expect(bomA.key).not.toBe(bomB.key);
    expect(bomA.items[0].resolvedConfigDigest).toBe(bomA.resolvedConfigDigest);
    expect(bomB.items[0].resolvedConfigDigest).toBe(bomB.resolvedConfigDigest);
  });

  it("blocks the BOM on invalid revisions and rejects duplicate parts", () => {
    const definition = definitionV1();
    const blocked = expectFailure(
      projectConfigBom({
        context: ctxA(definition),
        definition,
        parts: [
          {
            partId: "part-1",
            valid: false,
            propertyRevision: "props-r1",
          },
        ],
      }),
      "bomBlocked",
    );
    expect(blocked.details?.blockedPartIds).toEqual(["part-1"]);

    expectFailure(
      projectConfigBom({
        context: ctxA(definition),
        definition,
        parts: [
          { partId: "part-1", valid: true, propertyRevision: "r1" },
          { partId: "part-1", valid: true, propertyRevision: "r2" },
        ],
      }),
      "invalidProjection",
    );
  });

  it("rejects a non-string configured part number", () => {
    const definition = definitionV1();
    const numberRule = definition.rules.find((rule) => rule.ruleId === "r-number");
    if (numberRule === undefined || numberRule.kind !== "part.property") {
      throw new Error("test definition changed");
    }
    numberRule.value = { kind: "constant", value: q(5, "mm") };
    expectFailure(
      projectConfigBom({
        context: ctxA(definition),
        definition,
        parts: [{ partId: "part-1", valid: true, propertyRevision: "r1" }],
      }),
      "invalidPartProperty",
    );
  });
});

// =============================================================================
// Visibility conditions
// =============================================================================

function visibilityDefinition(): ConfigDefinition {
  const definition = definitionV1();
  const conditions: ConfigVisibilityCondition[] = [
    {
      conditionId: "c-large-visible",
      targetPropertyId: "size",
      targetOptionId: "large",
      visible: { propertyId: "paint", equals: true },
    },
    {
      conditionId: "c-paint-visible",
      targetPropertyId: "paint",
      visible: { propertyId: "size", equals: "small" },
    },
  ];
  definition.visibilityConditions = conditions;
  return definition;
}

describe("visibility conditions on configuration inputs/options", () => {
  it("applies declaration-ordered conditions and hides without clearing values", () => {
    const definition = visibilityDefinition();
    const contextA = ctxA(definition);
    const contextB = ctxB(definition);
    const visibilityA = expectOk(resolveConfigVisibility({ definition, context: contextA }));
    const visibilityB = expectOk(resolveConfigVisibility({ definition, context: contextB }));

    expect(visibilityA.hiddenPropertyIds).toEqual([]);
    expect(visibilityA.hiddenOptions).toEqual([]);
    expect(
      visibilityA.options.find(
        (option) => option.propertyId === "size" && option.optionId === "large",
      )?.visible,
    ).toBe(true);

    expect(visibilityB.hiddenPropertyIds).toEqual(["paint"]);
    expect(visibilityB.hiddenOptions).toEqual([
      { propertyId: "size", optionId: "large" },
    ]);
    expect(visibilityB.key).not.toBe(visibilityA.key);
    expect(visibilityB.resolvedConfigDigest).toBe(
      expectOk(configContextDigest(contextB, definition)).digest,
    );

    // Hidden values stay selected and still drive rules. The hidden paint value
    // also still drives the option visibility predicate.
    expect(selectedValue(contextB, "size")).toEqual({
      propertyId: "size",
      kind: "list",
      optionId: "large",
    });
    expect(selectedValue(contextB, "paint")).toEqual({
      propertyId: "paint",
      kind: "checkbox",
      value: false,
    });
    const applied = expectOk(
      applyConfigRules({ definition, context: contextB, base: baseTree() }),
    );
    expect(applied.effective.suppression["feature-chamfer"]).toBe(true);
    expectQuantity(applied.effective.params["feature-extrude"].depth, 8, "mm");
  });

  it("uses the first true condition in declaration order", () => {
    const definition = definitionV1();
    definition.visibilityConditions = [
      {
        conditionId: "c-first",
        targetPropertyId: "paint",
        visible: { propertyId: "size", equals: "small" },
      },
      {
        conditionId: "c-second",
        targetPropertyId: "paint",
        visible: { propertyId: "size", equals: "large" },
      },
    ];
    const visibilityB = expectOk(
      resolveConfigVisibility({ definition, context: ctxB(definition) }),
    );
    const paint = visibilityB.properties.find((entry) => entry.propertyId === "paint");
    expect(paint?.matchedConditionId).toBe("c-second");

    definition.visibilityConditions.reverse();
    const reordered = expectOk(
      resolveConfigVisibility({ definition, context: ctxB(definition) }),
    );
    const reorderedPaint = reordered.properties.find(
      (entry) => entry.propertyId === "paint",
    );
    expect(reorderedPaint?.matchedConditionId).toBe("c-second");
    expect(reordered.key).not.toBe(visibilityB.key);
  });

  it("does not treat visibility as suppression or as a feature-tree concept", () => {
    const definition = visibilityDefinition();
    const contextB = ctxB(definition);
    const applied = expectOk(
      applyConfigRules({ definition, context: contextB, base: baseTree() }),
    );
    const tree = expectOk(
      projectConfigTree({
        workspaceRef: WORKSPACE,
        versionRef: V1,
        context: contextB,
        definition,
        features: [
          { featureId: "feature-extrude" },
          { featureId: "feature-chamfer" },
        ],
        base: baseTree(),
      }),
    );
    // Chamfer is suppressed by the suppression rule, not by visibility.
    expect(applied.effective.suppression["feature-chamfer"]).toBe(true);
    expect(tree.suppressed).toEqual(["feature-chamfer"]);
    expect(tree.rows.map((row) => row.featureId)).toEqual(["feature-extrude"]);

    const badDefinition = definitionV1();
    badDefinition.visibilityConditions.push({
      conditionId: "c-feature",
      targetPropertyId: "feature-chamfer",
      visible: { propertyId: "size", equals: "large" },
    });
    expectFailure(validateConfigDefinition(badDefinition), "invalidDefinition");
  });
});

// =============================================================================
// Input propagation
// =============================================================================

function propagationDefinition(): ConfigDefinition {
  const definition = definitionV1();
  definition.inputPropagations = [
    {
      propagationId: "prop-size",
      sourcePropertyId: "size",
      sourceWorkspaceRef: { ...WORKSPACE },
      sourceVersionRef: V1,
      sourceConfigDefinitionVersion: "cdv-1",
      targetInputId: "asm-size",
      valueType: "string",
      required: true,
    },
    {
      propagationId: "prop-thickness",
      sourcePropertyId: "thickness",
      sourceWorkspaceRef: { ...WORKSPACE },
      sourceVersionRef: V1,
      sourceConfigDefinitionVersion: "cdv-1",
      targetInputId: "asm-thickness",
      valueType: "length",
      required: false,
    },
  ];
  return definition;
}

describe("configuration input propagation", () => {
  it("resolves pinned values into assembly typed inputs without writing back", () => {
    const definition = propagationDefinition();
    const contextA = ctxA(definition);
    const contextB = ctxB(definition);
    const resolvedA = expectOk(
      resolveConfigInputPropagations({ definition, context: contextA }),
    );
    const resolvedB = expectOk(
      resolveConfigInputPropagations({ definition, context: contextB }),
    );
    expect(resolvedA.resolvedConfigDigest).toBe(
      expectOk(configContextDigest(contextA, definition)).digest,
    );
    expect(resolvedA.entries).toHaveLength(2);
    const sizeEntryA = resolvedA.entries.find((entry) => entry.targetInputId === "asm-size");
    const thicknessEntryA = resolvedA.entries.find(
      (entry) => entry.targetInputId === "asm-thickness",
    );
    expect(sizeEntryA?.value).toBe("small");
    expectQuantity(thicknessEntryA?.value, 2, "mm");
    const sizeEntryB = resolvedB.entries.find((entry) => entry.targetInputId === "asm-size");
    expect(sizeEntryB?.value).toBe("large");
    expect(selectedValue(contextA, "size")).toEqual({
      propertyId: "size",
      kind: "list",
      optionId: "small",
    });
  });

  it("fails closed on version drift and workspace mismatch", () => {
    const definition = propagationDefinition();
    const drifted = expectOk(
      makeConfigContext(definition, {
        versionRef: V2,
        selectedValues: selection("small", 2, true),
      }),
    ).context;
    expectFailure(
      resolveConfigInputPropagations({ definition, context: drifted }),
      "propagationVersionMismatch",
    );

    const otherWorkspace = propagationDefinition();
    otherWorkspace.inputPropagations[0].sourceWorkspaceRef = {
      documentId: "doc-2",
      workspaceId: "ws-other",
    };
    expectFailure(
      resolveConfigInputPropagations({
        definition: otherWorkspace,
        context: ctxA(otherWorkspace),
      }),
      "invalidPropagation",
    );
  });
});

// =============================================================================
// Overlay cleanup
// =============================================================================

describe("overlay cleanup", () => {
  it("preflights reverse references without writes", () => {
    const definition = propagationDefinition();
    definition.visibilityConditions.push({
      conditionId: "c-size-visible",
      targetPropertyId: "size",
      visible: { propertyId: "paint", equals: true },
    });
    const report = expectOk(
      preflightConfigOverlayRemoval({
        definition,
        context: ctxA(definition),
        targets: [{ kind: "configProperty", propertyId: "size" }],
      }),
    );
    expect(report.blocked).toBe(true);
    expect(report.affectedRuleIds).toEqual(["r-number", "r-suppress", "r-width"]);
    expect(report.affectedConditionIds).toEqual(["c-size-visible"]);
    expect(report.affectedPropagationIds).toEqual(["prop-size"]);
    expect(report.affectedSelectedValues).toHaveLength(1);
    expect(report.affectedSelectedValues[0].propertyId).toBe("size");
  });

  it("rejects deletion of a referenced target under the default policy", () => {
    const definition = definitionV1();
    expectFailure(
      planConfigOverlayCleanup({
        definition,
        context: ctxA(definition),
        targets: [{ kind: "feature", featureId: "feature-chamfer" }],
        strategy: "reject-if-referenced",
      }),
      "configTargetReferenced",
    );
  });

  it("cascade-cleans a feature rule atomically with a new definition version", () => {
    const definition = definitionV1();
    const context = ctxA(definition);
    const base = baseTree();
    const baseSnapshot = stableStringifyJson(base);
    const previousDigest = expectOk(configContextDigest(context, definition)).digest;

    const plan = expectOk(
      planConfigOverlayCleanup({
        definition,
        context,
        targets: [{ kind: "feature", featureId: "feature-chamfer" }],
        strategy: "cascade-cleanup",
        nextConfigDefinitionVersion: "cdv-2",
      }),
    );
    expect(plan.removedRuleIds).toEqual(["r-suppress"]);
    expect(plan.nextConfigDefinitionVersion).toBe("cdv-2");
    expect(plan.definition.rules.some((rule) => rule.ruleId === "r-suppress")).toBe(false);
    expect(plan.context?.kind).toBe("configured");
    if (plan.context?.kind === "configured") {
      expect(plan.context.instance.configDefinitionVersion).toBe("cdv-2");
    }
    expect(plan.requiresReselection).toBe(false);
    expect(plan.nextResolvedConfigDigest).not.toBeNull();
    expect(plan.nextResolvedConfigDigest).not.toBe(previousDigest);

    // The original definition is untouched; the base tree is not part of the plan.
    expect(definition.rules.some((rule) => rule.ruleId === "r-suppress")).toBe(true);
    expect(stableStringifyJson(base)).toBe(baseSnapshot);

    const applied = expectOk(
      applyConfigRules({
        definition: plan.definition,
        context: plan.context,
        base,
      }),
    );
    expect(applied.appliedRules).toBe(3);
    expect(applied.effective.suppression["feature-chamfer"]).toBe(false);
    expect(applied.baseUnchanged).toBe(true);
  });

  it("cascade-cleans every reverse reference to a deleted config property", () => {
    const definition = propagationDefinition();
    definition.visibilityConditions.push({
      conditionId: "c-size-visible",
      targetPropertyId: "size",
      visible: { propertyId: "paint", equals: true },
    });
    const context = ctxA(definition);
    const plan = expectOk(
      planConfigOverlayCleanup({
        definition,
        context,
        targets: [{ kind: "configProperty", propertyId: "size" }],
        strategy: "cascade-cleanup",
        nextConfigDefinitionVersion: "cdv-2",
      }),
    );
    expect(plan.removedPropertyIds).toEqual(["size"]);
    expect(plan.removedRuleIds).toEqual(["r-number", "r-suppress", "r-width"]);
    expect(plan.removedConditionIds).toEqual(["c-size-visible"]);
    expect(plan.removedPropagationIds).toEqual(["prop-size"]);
    expect(
      plan.definition.properties.some((property) => property.propertyId === "size"),
    ).toBe(false);
    expect(plan.definition.visibilityConditions).toHaveLength(0);
    expect(plan.definition.inputPropagations).toHaveLength(1);
    // No orphan rules: the remaining depth rule only references thickness.
    expect(plan.definition.rules.map((rule) => rule.ruleId)).toEqual(["r-depth"]);
    const reapplied = expectOk(
      applyConfigRules({
        definition: plan.definition,
        context: plan.context,
        base: baseTree(),
      }),
    );
    expect(reapplied.appliedRules).toBe(1);
    expectQuantity(reapplied.effective.params["feature-extrude"].depth, 2, "mm");
    expect(reapplied.effective.suppression["feature-chamfer"]).toBe(false);
  });

  it("drops a selected removed option or completes an explicit remap", () => {
    const definition = definitionV1("small");
    const context = ctxB(definition);

    const withoutRemap = expectOk(
      planConfigOverlayCleanup({
        definition,
        context,
        targets: [{ kind: "configOption", propertyId: "size", optionId: "large" }],
        strategy: "cascade-cleanup",
        nextConfigDefinitionVersion: "cdv-2",
      }),
    );
    expect(withoutRemap.requiresReselection).toBe(true);
    expect(withoutRemap.nextResolvedConfigDigest).toBeNull();
    if (withoutRemap.context?.kind === "configured") {
      expect(
        withoutRemap.context.instance.selectedValues.some(
          (entry) => entry.propertyId === "size",
        ),
      ).toBe(false);
    }
    expectFailure(
      applyConfigRules({
        definition: withoutRemap.definition,
        context: withoutRemap.context,
        base: baseTree(),
      }),
      "incompleteSelection",
    );

    const plan = expectOk(
      planConfigOverlayCleanup({
        definition,
        context,
        targets: [{ kind: "configOption", propertyId: "size", optionId: "large" }],
        strategy: "cascade-cleanup",
        optionRemap: { "size:large": "small" },
        nextConfigDefinitionVersion: "cdv-2",
      }),
    );
    expect(plan.removedOptions).toEqual([{ propertyId: "size", optionId: "large" }]);
    expect(sizeProperty(plan.definition).options.map((option) => option.optionId)).toEqual([
      "small",
    ]);
    expect(plan.requiresReselection).toBe(false);
    if (plan.context?.kind === "configured") {
      expect(selectedValue(plan.context, "size")).toEqual({
        propertyId: "size",
        kind: "list",
        optionId: "small",
      });
    }
    expect(plan.nextResolvedConfigDigest).not.toBeNull();
  });

  it("requires a remap when the deleted option is the default", () => {
    const definition = definitionV1("large");
    const context = ctxA(definition);
    expectFailure(
      planConfigOverlayCleanup({
        definition,
        context,
        targets: [{ kind: "configOption", propertyId: "size", optionId: "large" }],
        strategy: "cascade-cleanup",
        nextConfigDefinitionVersion: "cdv-2",
      }),
      "unresolvedOptionRemap",
    );
    const plan = expectOk(
      planConfigOverlayCleanup({
        definition,
        context,
        targets: [{ kind: "configOption", propertyId: "size", optionId: "large" }],
        strategy: "cascade-cleanup",
        optionRemap: { "size:large": "small" },
        nextConfigDefinitionVersion: "cdv-2",
      }),
    );
    expect(sizeProperty(plan.definition).defaultOptionId).toBe("small");
  });

  it("requires a distinct next definition version for a changing cascade", () => {
    const definition = definitionV1();
    expectFailure(
      planConfigOverlayCleanup({
        definition,
        context: ctxA(definition),
        targets: [{ kind: "feature", featureId: "feature-chamfer" }],
        strategy: "cascade-cleanup",
      }),
      "invalidDefinition",
    );
    expectFailure(
      planConfigOverlayCleanup({
        definition,
        context: ctxA(definition),
        targets: [{ kind: "feature", featureId: "feature-chamfer" }],
        strategy: "cascade-cleanup",
        nextConfigDefinitionVersion: "cdv-1",
      }),
      "invalidDefinition",
    );
  });
});

// =============================================================================
// Determinism
// =============================================================================

describe("determinism", () => {
  it("produces stable digests and is insensitive to external input ordering", () => {
    const definition = definitionV1();
    const context = ctxA(definition);
    const first = expectOk(configContextDigest(context, definition));
    const second = expectOk(configContextDigest(context, definition));
    expect(first.digest).toBe(second.digest);
    const ordered = expectOk(
      configContextDigest(context, definition, ["alpha", "beta"]),
    );
    const reordered = expectOk(
      configContextDigest(context, definition, ["beta", "alpha"]),
    );
    expect(ordered.digest).toBe(reordered.digest);
    const different = expectOk(
      configContextDigest(context, definition, ["alpha", "gamma"]),
    );
    expect(different.digest).not.toBe(ordered.digest);
  });

  it("canonicalizes selected-value order inside the digest", () => {
    const definition = definitionV1();
    const context = ctxA(definition);
    if (context.kind !== "configured") throw new Error("expected configured context");
    const reversedContext = {
      kind: "configured",
      versionRef: V1,
      instance: {
        configDefinitionVersion: "cdv-1",
        selectedValues: context.instance.selectedValues.slice().reverse(),
      },
    };
    expect(expectOk(validateConfigContextShape(reversedContext)).kind).toBe("configured");
    expect(expectOk(configContextDigest(reversedContext, definition)).digest).toBe(
      expectOk(configContextDigest(context, definition)).digest,
    );
  });
});

describe("clone safety for prototype-named keys", () => {
  it("keeps an own __proto__ payload key instead of mutating the envelope prototype", () => {
    const definition = definitionV1();
    const payload = JSON.parse(
      '{"__proto__":{"polluted":true},"depthRule":"thickness"}',
    ) as Record<string, unknown>;
    const envelope = expectOk(
      makeConfigCommandEnvelope({
        opId: "op-config-proto",
        baseRevision: BASE_REVISION,
        actor: "user-1",
        sessionId: "session-a",
        context: ctxA(definition),
        definition,
        payload,
      }),
    ).envelope;

    expect(Object.prototype.hasOwnProperty.call(envelope.payload, "__proto__")).toBe(true);
    expect(Object.getPrototypeOf(envelope.payload)).toBe(Object.prototype);
    expect(({} as { polluted?: boolean }).polluted).toBeUndefined();
  });
});
