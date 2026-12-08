/**
 * Synthetic configuration reference model (harness tooling only, not product code).
 *
 * Models the ADR-MAP-13 / MAP-I6 contract in miniature: a versioned
 * ConfigDefinition with list/range/checkbox properties and rules, a complete
 * ConfigContext carried through command/eval/cache/ref/tree/BOM, per-config
 * cache keys, and fail-closed handling for missing, stale, unknown, or
 * cross-config contexts. There is no database, briefcase, or UI; results are
 * deterministic in-memory projections used only to execute corpus fixtures.
 */
import { createHash } from "node:crypto";

export const CONFIG_CANONICALIZATION_VERSION = "map-config-canon-1";
export const SUPPORTED_CONFIG_SCHEMA_VERSION = "1";
export const CONFIG_PROJECTION_SCHEMA_VERSION = "map-config-projection-1";

const clone = (value) => structuredClone(value);
const hasOwn = (object, key) => Object.prototype.hasOwnProperty.call(object ?? {}, key);

export function stableStringify(value) {
  if (value === undefined) return "null";
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const keys = Object.keys(value).filter((key) => value[key] !== undefined).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
}

function sha256(value) {
  return createHash("sha256").update(value).digest("hex");
}

const fail = (code, message, details) => ({
  ok: false,
  error: { code, message, ...(details === undefined ? {} : { details }) },
});
const pass = (fields) => ({ ok: true, ...fields });

function isQuantity(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    Number.isFinite(value.value) &&
    typeof value.unit === "string" &&
    value.unit.length > 0
  );
}

function isConfigScalar(value) {
  return (
    isQuantity(value) ||
    typeof value === "string" ||
    typeof value === "boolean" ||
    (typeof value === "number" && Number.isFinite(value))
  );
}

function quantity(value, unit) {
  return { value, unit };
}

function sameQuantity(a, b) {
  return isQuantity(a) && isQuantity(b) && a.unit === b.unit && a.value === b.value;
}

function quantityWithin(value, min, max) {
  return isQuantity(value) && isQuantity(min) && isQuantity(max) && value.unit === min.unit &&
    min.unit === max.unit && value.value >= min.value && value.value <= max.value;
}

function configValuesEqual(left, right) {
  if (sameQuantity(left, right)) return true;
  return stableStringify(left) === stableStringify(right);
}

function validateVersionRef(versionRef) {
  if (!versionRef || typeof versionRef !== "object" || Array.isArray(versionRef)) {
    return fail("invalidVersionRef", "VersionRef must be an object");
  }
  for (const field of ["versionId", "changesetId"]) {
    if (typeof versionRef[field] !== "string" || versionRef[field].length === 0) {
      return fail("invalidVersionRef", `VersionRef.${field} must be a non-empty string`, { field });
    }
  }
  return pass({ versionRef: { versionId: versionRef.versionId, changesetId: versionRef.changesetId } });
}

function isConfiguredWorkspace(definition) {
  return Boolean(definition) &&
    ((definition.properties?.length ?? 0) > 0 || (definition.rules?.length ?? 0) > 0);
}

export function definitionDigest(definition) {
  return `sha256:${sha256(stableStringify(definition ?? null))}`;
}

// ---------------------------------------------------------------------------
// Definition validation
// ---------------------------------------------------------------------------

function validateValueSource(source, propertyIds, label) {
  if (!source || typeof source !== "object") {
    return fail("invalidRule", `${label}: value source must be an object`);
  }
  if (!["constant", "property", "expression", "listChoice"].includes(source.kind)) {
    return fail("invalidRule", `${label}: unknown value source kind ${source.kind ?? "<missing>"}`);
  }
  if (source.kind === "constant" && !isConfigScalar(source.value)) {
    return fail("invalidRule", `${label}: constant value must be scalar`);
  }
  if (source.kind === "property") {
    if (typeof source.propertyId !== "string" || !propertyIds.has(source.propertyId)) {
      return fail("invalidRule", `${label}: property source references an unknown property`, {
        propertyId: source.propertyId ?? null,
      });
    }
  }
  if (source.kind === "listChoice") {
    if (typeof source.propertyId !== "string" || !propertyIds.has(source.propertyId)) {
      return fail("invalidRule", `${label}: listChoice references an unknown property`);
    }
    if (!Array.isArray(source.choices) || source.choices.length === 0) {
      return fail("invalidRule", `${label}: listChoice requires non-empty choices`);
    }
    const seen = new Set();
    for (const choice of source.choices) {
      if (typeof choice?.optionId !== "string" || choice.optionId.length === 0 || !isConfigScalar(choice.value)) {
        return fail("invalidRule", `${label}: malformed listChoice choice`);
      }
      if (seen.has(choice.optionId)) {
        return fail("invalidRule", `${label}: duplicate listChoice option ${choice.optionId}`);
      }
      seen.add(choice.optionId);
    }
  }
  if (source.kind === "expression" && (source.expression === undefined || source.expression === null)) {
    return fail("invalidRule", `${label}: expression source requires an expression`);
  }
  return pass({});
}

function validatePredicate(predicate, propertyIds, label) {
  if (!predicate || typeof predicate !== "object") {
    return fail("invalidRule", `${label}: predicate must be an object`);
  }
  if (Array.isArray(predicate.and) || Array.isArray(predicate.or)) {
    const operands = predicate.and ?? predicate.or;
    if (operands.length === 0) return fail("invalidRule", `${label}: logical predicate requires operands`);
    for (const [index, operand] of operands.entries()) {
      const checked = validatePredicate(operand, propertyIds, `${label}.operands[${index}]`);
      if (!checked.ok) return checked;
    }
    return pass({});
  }
  if (predicate.not !== undefined) return validatePredicate(predicate.not, propertyIds, `${label}.not`);
  if (typeof predicate.propertyId !== "string" || !propertyIds.has(predicate.propertyId)) {
    return fail("invalidRule", `${label}: predicate references an unknown property`);
  }
  if (!hasOwn(predicate, "equals") || !isConfigScalar(predicate.equals)) {
    return fail("invalidRule", `${label}: predicate requires a scalar equals value`);
  }
  return pass({});
}

export function validateConfigDefinition(definition) {
  if (!definition || typeof definition !== "object" || Array.isArray(definition)) {
    return fail("invalidDefinition", "ConfigDefinition must be an object");
  }
  if (definition.configSchemaVersion !== SUPPORTED_CONFIG_SCHEMA_VERSION) {
    const rank = Number.parseInt(String(definition.configSchemaVersion ?? ""), 10);
    if (Number.isFinite(rank) && rank > Number.parseInt(SUPPORTED_CONFIG_SCHEMA_VERSION, 10)) {
      return fail(
        "unknownHighConfigSchemaVersion",
        `configSchemaVersion ${definition.configSchemaVersion} is newer than supported ${SUPPORTED_CONFIG_SCHEMA_VERSION}`,
        { supported: SUPPORTED_CONFIG_SCHEMA_VERSION, declared: definition.configSchemaVersion },
      );
    }
    return fail("unsupportedConfigSchemaVersion", "configSchemaVersion is not supported", {
      supported: SUPPORTED_CONFIG_SCHEMA_VERSION,
      declared: definition.configSchemaVersion ?? null,
    });
  }
  if (typeof definition.configDefinitionVersion !== "string" || definition.configDefinitionVersion.length === 0) {
    return fail("invalidDefinition", "configDefinitionVersion must be a non-empty string");
  }
  if (!Array.isArray(definition.properties) || !Array.isArray(definition.rules)) {
    return fail("invalidDefinition", "properties and rules must be arrays");
  }

  const propertyIds = new Set();
  const propertyKinds = new Map();
  for (const property of definition.properties) {
    if (!property || typeof property.propertyId !== "string" || property.propertyId.length === 0) {
      return fail("invalidDefinition", "each property requires a non-empty propertyId");
    }
    if (propertyIds.has(property.propertyId)) {
      return fail("invalidDefinition", `duplicate propertyId ${property.propertyId}`);
    }
    propertyIds.add(property.propertyId);
    if (!["list", "range", "checkbox"].includes(property.kind)) {
      return fail("invalidDefinition", `unknown property kind for ${property.propertyId}`);
    }
    propertyKinds.set(property.propertyId, property.kind);
    if (property.kind === "list") {
      if (!Array.isArray(property.options) || property.options.length === 0) {
        return fail("invalidDefinition", `list property ${property.propertyId} requires options`);
      }
      const optionIds = new Set();
      for (const option of property.options) {
        if (typeof option?.optionId !== "string" || option.optionId.length === 0 || !hasOwn(option, "value")) {
          return fail("invalidDefinition", `list property ${property.propertyId} has a malformed option`);
        }
        if (optionIds.has(option.optionId)) {
          return fail("invalidDefinition", `list property ${property.propertyId} has duplicate option ${option.optionId}`);
        }
        if (!isConfigScalar(option.value)) {
          return fail("invalidDefinition", `list option ${option.optionId} value must be scalar`);
        }
        optionIds.add(option.optionId);
      }
      if (typeof property.defaultOptionId !== "string" || !optionIds.has(property.defaultOptionId)) {
        return fail("invalidDefinition", `list property ${property.propertyId} has an invalid defaultOptionId`);
      }
    } else if (property.kind === "range") {
      if (!quantityWithin(property.defaultValue, property.minimum, property.maximum)) {
        return fail("invalidDefinition", `range property ${property.propertyId} has an invalid default/min/max`, {
          defaultValue: property.defaultValue ?? null,
          minimum: property.minimum ?? null,
          maximum: property.maximum ?? null,
        });
      }
      if (property.step !== undefined && (!isQuantity(property.step) || property.step.value <= 0)) {
        return fail("invalidDefinition", `range property ${property.propertyId} has an invalid step`);
      }
    } else if (typeof property.defaultValue !== "boolean") {
      return fail("invalidDefinition", `checkbox property ${property.propertyId} requires a boolean default`);
    }
  }

  const ruleIds = new Set();
  for (const rule of definition.rules) {
    if (!rule || typeof rule.ruleId !== "string" || rule.ruleId.length === 0) {
      return fail("invalidDefinition", "each rule requires a non-empty ruleId");
    }
    if (ruleIds.has(rule.ruleId)) return fail("invalidDefinition", `duplicate ruleId ${rule.ruleId}`);
    ruleIds.add(rule.ruleId);
    if (!["feature.suppression", "feature.parameter", "variable.override", "part.property"].includes(rule.kind)) {
      return fail("invalidDefinition", `unknown rule kind ${rule.kind ?? "<missing>"}`);
    }
    if (rule.kind === "feature.suppression") {
      if (typeof rule.target?.featureId !== "string" || rule.target.featureId.length === 0) {
        return fail("invalidDefinition", `rule ${rule.ruleId} requires target.featureId`);
      }
      const checked = validatePredicate(rule.suppressed, propertyIds, `rule ${rule.ruleId}.suppressed`);
      if (!checked.ok) return checked;
    } else if (rule.kind === "feature.parameter") {
      if (typeof rule.target?.featureId !== "string" || typeof rule.target?.fieldKey !== "string") {
        return fail("invalidDefinition", `rule ${rule.ruleId} requires target.featureId/fieldKey`);
      }
      const checked = validateValueSource(rule.value, propertyIds, `rule ${rule.ruleId}`);
      if (!checked.ok) return checked;
    } else if (rule.kind === "variable.override") {
      if (typeof rule.target?.variableId !== "string") {
        return fail("invalidDefinition", `rule ${rule.ruleId} requires target.variableId`);
      }
      const checked = validateValueSource(rule.value, propertyIds, `rule ${rule.ruleId}`);
      if (!checked.ok) return checked;
    } else {
      if (typeof rule.target?.partId !== "string" || typeof rule.target?.propertyId !== "string") {
        return fail("invalidDefinition", `rule ${rule.ruleId} requires target.partId/propertyId`);
      }
      const checked = validateValueSource(rule.value, propertyIds, `rule ${rule.ruleId}`);
      if (!checked.ok) return checked;
    }
  }

  for (const [index, condition] of (definition.visibilityConditions ?? []).entries()) {
    if (typeof condition?.conditionId !== "string" || typeof condition?.targetPropertyId !== "string") {
      return fail("invalidDefinition", `visibilityConditions[${index}] requires conditionId/targetPropertyId`);
    }
    if (!propertyIds.has(condition.targetPropertyId)) {
      return fail("invalidDefinition", `visibility condition target ${condition.targetPropertyId} is unknown`);
    }
    const checked = validatePredicate(condition.visible, propertyIds, `visibilityConditions[${index}].visible`);
    if (!checked.ok) return checked;
  }

  return pass({ definition });
}

// ---------------------------------------------------------------------------
// Complete selections and ConfigContext
// ---------------------------------------------------------------------------

function normalizeSelectedValue(definition, property, raw) {
  if (!raw || typeof raw !== "object" || raw.propertyId !== property.propertyId || raw.kind !== property.kind) {
    return fail("invalidSelection", `selection for ${property.propertyId} must declare its propertyId/kind`);
  }
  const allowed = new Set(["propertyId", "kind"]);
  if (property.kind === "list") allowed.add("optionId");
  else allowed.add("value");
  for (const key of Object.keys(raw)) {
    if (!allowed.has(key)) {
      return fail("unknownKey", `selection for ${property.propertyId} has unknown key ${key}`, { key });
    }
  }
  if (property.kind === "list") {
    const option = property.options.find((entry) => entry.optionId === raw.optionId);
    if (!option) {
      return fail("unknownOption", `selection for ${property.propertyId} has unknown option`, {
        optionId: raw.optionId ?? null,
      });
    }
    return pass({ selectedValue: { propertyId: property.propertyId, kind: "list", optionId: option.optionId } });
  }
  if (property.kind === "range") {
    if (!quantityWithin(raw.value, property.minimum, property.maximum)) {
      return fail("invalidSelection", `range selection for ${property.propertyId} is out of bounds`, {
        value: raw.value ?? null,
      });
    }
    if (raw.value.unit !== property.minimum.unit) {
      return fail("invalidSelection", `range selection for ${property.propertyId} uses the wrong unit`, {
        unit: raw.value.unit,
      });
    }
    if (property.step !== undefined && property.step.unit !== raw.value.unit) {
      return fail("invalidSelection", `range selection for ${property.propertyId} does not match step unit`);
    }
    return pass({ selectedValue: { propertyId: property.propertyId, kind: "range", value: clone(raw.value) } });
  }
  if (typeof raw.value !== "boolean") {
    return fail("invalidSelection", `checkbox selection for ${property.propertyId} must be boolean`);
  }
  return pass({ selectedValue: { propertyId: property.propertyId, kind: "checkbox", value: raw.value } });
}

function completeSelection(definition, selectedValues) {
  const explicit = new Map();
  if (selectedValues !== undefined && selectedValues !== null) {
    if (!Array.isArray(selectedValues)) return fail("invalidSelection", "selectedValues must be an array");
    for (const raw of selectedValues) {
      if (!raw || typeof raw.propertyId !== "string") {
        return fail("invalidSelection", "each selected value requires propertyId");
      }
      if (explicit.has(raw.propertyId)) {
        return fail("duplicateSelection", `duplicate selection for ${raw.propertyId}`);
      }
      explicit.set(raw.propertyId, raw);
    }
  }
  const propertyIds = new Set(definition.properties.map((property) => property.propertyId));
  for (const propertyId of explicit.keys()) {
    if (!propertyIds.has(propertyId)) {
      return fail("unknownProperty", `selection references unknown property ${propertyId}`, { propertyId });
    }
  }
  const completed = [];
  for (const property of definition.properties) {
    let raw = explicit.get(property.propertyId);
    if (raw === undefined) {
      if (property.kind === "list") {
        raw = { propertyId: property.propertyId, kind: "list", optionId: property.defaultOptionId };
      } else if (property.kind === "range") {
        raw = { propertyId: property.propertyId, kind: "range", value: clone(property.defaultValue) };
      } else {
        raw = { propertyId: property.propertyId, kind: "checkbox", value: property.defaultValue };
      }
    }
    const normalized = normalizeSelectedValue(definition, property, raw);
    if (!normalized.ok) return normalized;
    completed.push(normalized.selectedValue);
  }
  const canonical = completed
    .slice()
    .sort((left, right) => left.propertyId.localeCompare(right.propertyId));
  return pass({ selectedValues: canonical });
}

/**
 * Builds a ConfigContext. When the workspace declares configuration rules,
 * defaults are completed and validated even when no explicit selection is
 * supplied (ADR-MAP-13 §2.1). A null/empty definition yields unconfigured.
 */
export function makeConfigContext(definition, { versionRef, selectedValues } = {}) {
  const checkedRef = validateVersionRef(versionRef);
  if (!checkedRef.ok) return checkedRef;
  if (!definition || !isConfiguredWorkspace(definition)) {
    if (Array.isArray(selectedValues) && selectedValues.length > 0) {
      return fail("unexpectedSelection", "unconfigured workspace cannot carry selected values");
    }
    return pass({
      context: { kind: "unconfigured", versionRef: clone(checkedRef.versionRef) },
      definitionDigest: definition ? definitionDigest(definition) : null,
    });
  }
  const checkedDefinition = validateConfigDefinition(definition);
  if (!checkedDefinition.ok) return checkedDefinition;
  const completed = completeSelection(definition, selectedValues);
  if (!completed.ok) return completed;
  const context = {
    kind: "configured",
    versionRef: clone(checkedRef.versionRef),
    instance: {
      configDefinitionVersion: definition.configDefinitionVersion,
      selectedValues: completed.selectedValues,
    },
  };
  return pass({
    context,
    definitionDigest: definitionDigest(definition),
    selectedValuesDigest: selectedValuesDigest(context),
  });
}

function validateContextShape(context) {
  if (!context || typeof context !== "object") return fail("configRequired", "ConfigContext is required");
  if (!["unconfigured", "configured"].includes(context.kind)) {
    return fail("invalidConfigContext", `unknown ConfigContext kind ${context.kind ?? "<missing>"}`);
  }
  const checkedRef = validateVersionRef(context.versionRef);
  if (!checkedRef.ok) return checkedRef;
  if (context.kind === "configured") {
    if (!context.instance || typeof context.instance !== "object") {
      return fail("invalidConfigContext", "configured ConfigContext requires an instance");
    }
    if (
      typeof context.instance.configDefinitionVersion !== "string" ||
      context.instance.configDefinitionVersion.length === 0
    ) {
      return fail("invalidConfigContext", "configured instance requires configDefinitionVersion");
    }
    if (!Array.isArray(context.instance.selectedValues)) {
      return fail("invalidConfigContext", "configured instance requires selectedValues");
    }
  } else if (context.instance !== undefined) {
    return fail("invalidConfigContext", "unconfigured ConfigContext must not carry an instance");
  }
  return pass({});
}

function validateCompleteSelectedValues(definition, values) {
  if (!Array.isArray(values)) return fail("invalidSelection", "selectedValues must be an array");
  const byId = new Map();
  const propertyById = new Map(definition.properties.map((property) => [property.propertyId, property]));
  for (const raw of values) {
    if (!raw || typeof raw.propertyId !== "string") {
      return fail("invalidSelection", "each selected value requires propertyId");
    }
    if (byId.has(raw.propertyId)) return fail("duplicateSelection", `duplicate selection for ${raw.propertyId}`);
    const property = propertyById.get(raw.propertyId);
    if (!property) {
      return fail("unknownProperty", `selection references unknown property ${raw.propertyId}`, {
        propertyId: raw.propertyId,
      });
    }
    const normalized = normalizeSelectedValue(definition, property, raw);
    if (!normalized.ok) return normalized;
    byId.set(raw.propertyId, normalized.selectedValue);
  }
  const missing = definition.properties.filter((property) => !byId.has(property.propertyId));
  if (missing.length > 0) {
    return fail("incompleteSelection", "configurations entering eval/ref/cache must be complete", {
      missing: missing.map((property) => property.propertyId),
    });
  }
  return pass({
    selectedValues: [...byId.values()].sort((left, right) => left.propertyId.localeCompare(right.propertyId)),
  });
}

export function selectedValuesDigest(context) {
  const values = context?.instance?.selectedValues ?? [];
  return `sha256:${sha256(stableStringify({ selectedValues: values }))}`;
}

/**
 * resolvedConfigDigest over canonicalized VersionRef + definition digest +
 * complete selected values (+ validated external propagation inputs). A
 * configured workspace may never be evaluated with an unconfigured context.
 */
export function contextDigest(context, definition, externalInputs = []) {
  const shape = validateContextShape(context);
  if (!shape.ok) return shape;
  if (context.kind === "configured") {
    if (!definition) {
      return fail("missingDefinitionForConfiguredContext", "configured context requires its ConfigDefinition");
    }
    const checkedDefinition = validateConfigDefinition(definition);
    if (!checkedDefinition.ok) return checkedDefinition;
    if (definition.configDefinitionVersion !== context.instance.configDefinitionVersion) {
      return fail("definitionVersionMismatch", "ConfigContext pins a different configDefinitionVersion", {
        contextVersion: context.instance.configDefinitionVersion,
        definitionVersion: definition.configDefinitionVersion,
      });
    }
    const complete = validateCompleteSelectedValues(definition, context.instance.selectedValues);
    if (!complete.ok) return complete;
    const payload = {
      canonicalizationVersion: CONFIG_CANONICALIZATION_VERSION,
      kind: "configured",
      versionRef: context.versionRef,
      definitionDigest: definitionDigest(definition),
      selectedValues: complete.selectedValues,
      externalInputs: clone(externalInputs)
        .slice()
        .sort((left, right) => stableStringify(left).localeCompare(stableStringify(right))),
    };
    return pass({
      digest: `sha256:${sha256(stableStringify(payload))}`,
      canonicalSelectedValues: complete.selectedValues,
      definitionDigest: payload.definitionDigest,
      selectedValuesDigest: selectedValuesDigest(context),
    });
  }
  if (definition && isConfiguredWorkspace(definition)) {
    return fail(
      "configuredWorkspaceRequiresContext",
      "a workspace with configuration rules must not be evaluated as unconfigured",
    );
  }
  const payload = {
    canonicalizationVersion: CONFIG_CANONICALIZATION_VERSION,
    kind: "unconfigured",
    versionRef: context.versionRef,
    externalInputs: clone(externalInputs)
      .slice()
      .sort((left, right) => stableStringify(left).localeCompare(stableStringify(right))),
  };
  return pass({
    digest: `sha256:${sha256(stableStringify(payload))}`,
    canonicalSelectedValues: [],
    definitionDigest: definition ? definitionDigest(definition) : null,
    selectedValuesDigest: selectedValuesDigest(context),
  });
}

// ---------------------------------------------------------------------------
// Rules and effective values
// ---------------------------------------------------------------------------

function selectedValueOf(definitions, selectedValues, propertyId) {
  const property = definitions.find((entry) => entry.propertyId === propertyId);
  if (!property) return fail("unknownProperty", `rule references unknown property ${propertyId}`);
  const selected = selectedValues.find((entry) => entry.propertyId === propertyId);
  if (!selected) return fail("incompleteSelection", `property ${propertyId} has no selected value`);
  if (property.kind === "list") {
    const option = property.options.find((entry) => entry.optionId === selected.optionId);
    if (!option) return fail("unknownOption", `selected option ${selected.optionId} is unknown`);
    return pass({ value: clone(option.value) });
  }
  return pass({ value: clone(selected.value) });
}

function resolveValueSource(source, definition, selectedValues) {
  if (source.kind === "constant") return pass({ value: clone(source.value) });
  if (source.kind === "property") {
    return selectedValueOf(definition.properties, selectedValues, source.propertyId);
  }
  if (source.kind === "listChoice") {
    const property = definition.properties.find((entry) => entry.propertyId === source.propertyId);
    if (!property || property.kind !== "list") {
      return fail("invalidRule", `listChoice target ${source.propertyId} is not a list property`);
    }
    const selected = selectedValues.find((entry) => entry.propertyId === source.propertyId);
    if (!selected) return fail("incompleteSelection", `property ${source.propertyId} has no selected value`);
    const choice = source.choices.find((entry) => entry.optionId === selected.optionId);
    if (!choice) {
      return fail("unknownChoice", `listChoice has no mapping for option ${selected.optionId}`, {
        propertyId: source.propertyId,
        optionId: selected.optionId,
      });
    }
    return pass({ value: clone(choice.value) });
  }
  return fail("unsupportedConfigExpression", "expression config value sources are not modeled by this slice");
}

function evaluatePredicate(predicate, definition, selectedValues) {
  if (Array.isArray(predicate.and)) {
    for (const operand of predicate.and) {
      const checked = evaluatePredicate(operand, definition, selectedValues);
      if (!checked.ok) return checked;
      if (checked.value !== true) return pass({ value: false });
    }
    return pass({ value: true });
  }
  if (Array.isArray(predicate.or)) {
    for (const operand of predicate.or) {
      const checked = evaluatePredicate(operand, definition, selectedValues);
      if (!checked.ok) return checked;
      if (checked.value === true) return pass({ value: true });
    }
    return pass({ value: false });
  }
  if (predicate.not !== undefined) {
    const checked = evaluatePredicate(predicate.not, definition, selectedValues);
    if (!checked.ok) return checked;
    return pass({ value: checked.value !== true });
  }
  const selected = selectedValueOf(definition.properties, selectedValues, predicate.propertyId);
  if (!selected.ok) return selected;
  return pass({ value: configValuesEqual(selected.value, predicate.equals) });
}

function emptyBase() {
  return { params: {}, variables: {}, suppression: {}, partProperties: {} };
}

function ruleTargetKey(rule) {
  if (rule.kind === "feature.suppression") return `feature.suppression|${rule.target.featureId}`;
  if (rule.kind === "feature.parameter") {
    return `feature.parameter|${rule.target.featureId}|${rule.target.fieldKey}`;
  }
  if (rule.kind === "variable.override") return `variable.override|${rule.target.variableId}`;
  return `part.property|${rule.target.partId}|${rule.target.propertyId}`;
}

/**
 * Applies configuration rules to the single base tree. Base params/variables/
 * suppression are cloned, never rewritten. Overlapping rules for one target are
 * rejected instead of resolved by array order.
 */
export function applyConfigRules({ definition, context, base = emptyBase() } = {}) {
  const shape = validateContextShape(context);
  if (!shape.ok) return shape;
  const checkedDefinition = definition ? validateConfigDefinition(definition) : pass({});
  if (!checkedDefinition.ok) return checkedDefinition;
  if (context.kind === "configured" && !definition) {
    return fail("missingDefinitionForConfiguredContext", "configured context requires its ConfigDefinition");
  }
  if (context.kind === "unconfigured" && definition && isConfiguredWorkspace(definition)) {
    return fail(
      "configuredWorkspaceRequiresContext",
      "a workspace with configuration rules must not be evaluated as unconfigured",
    );
  }
  const digest = contextDigest(context, definition);
  if (!digest.ok) return digest;
  const baseSnapshot = stableStringify(base);
  const effective = {
    params: clone(base.params ?? {}),
    variables: clone(base.variables ?? {}),
    suppression: clone(base.suppression ?? {}),
    partProperties: clone(base.partProperties ?? {}),
  };
  if (context.kind === "unconfigured") {
    return pass({
      effective,
      base: clone(base),
      baseUnchanged: stableStringify(base) === baseSnapshot,
      contextDigest: digest.digest,
      configDefinitionVersion: null,
      appliedRules: 0,
    });
  }

  const selectedValues = context.instance.selectedValues;
  const overlap = new Map();
  for (const rule of definition.rules) {
    const key = ruleTargetKey(rule);
    if (overlap.has(key)) {
      return fail("overlappingRules", `multiple rules target ${key}; implicit precedence is not allowed`, {
        rules: [overlap.get(key), rule.ruleId],
      });
    }
    overlap.set(key, rule.ruleId);
  }

  let appliedRules = 0;
  for (const rule of definition.rules.slice().sort((left, right) => left.ruleId.localeCompare(right.ruleId))) {
    if (rule.kind === "feature.suppression") {
      const value = evaluatePredicate(rule.suppressed, definition, selectedValues);
      if (!value.ok) return value;
      effective.suppression[rule.target.featureId] = value.value === true;
    } else {
      const value = resolveValueSource(rule.value, definition, selectedValues);
      if (!value.ok) return value;
      if (rule.kind === "feature.parameter") {
        effective.params[rule.target.featureId] ??= {};
        effective.params[rule.target.featureId][rule.target.fieldKey] = value.value;
      } else if (rule.kind === "variable.override") {
        effective.variables[rule.target.variableId] = value.value;
      } else {
        effective.partProperties[rule.target.partId] ??= {};
        effective.partProperties[rule.target.partId][rule.target.propertyId] = value.value;
      }
    }
    appliedRules += 1;
  }
  return pass({
    effective,
    base: clone(base),
    baseUnchanged: stableStringify(base) === baseSnapshot,
    contextDigest: digest.digest,
    configDefinitionVersion: definition.configDefinitionVersion,
    appliedRules,
  });
}

// ---------------------------------------------------------------------------
// Cache: keys include config revision/values; cross-config reuse fails closed
// ---------------------------------------------------------------------------

const CACHE_KEY_FIELDS = [
  "documentRef",
  "workspaceRef",
  "versionRef",
  "featureId",
  "portId",
  "paramsVersion",
  "definitionVersion",
  "queryResolutionDigest",
  "revision",
  "kernel",
  "solver",
  "tolerances",
  "seed",
];

/**
 * Complete evaluation cache key. The config component is not optional: the key
 * contains the pinned config revision, definitionVersion, selectedValues digest,
 * and resolvedConfigDigest.
 */
export function configCacheKey(input = {}) {
  for (const field of CACHE_KEY_FIELDS) {
    if (input[field] === undefined || input[field] === null) {
      return fail("cacheKeyIncomplete", `cache key is missing ${field}`, { field });
    }
  }
  if (!input.context) return fail("configRequired", "cache key requires a ConfigContext");
  const refs = validateVersionRef(input.versionRef);
  if (!refs.ok) return refs;
  if (stableStringify(input.context.versionRef) !== stableStringify(refs.versionRef)) {
    return fail("configVersionMismatch", "ConfigContext and cache key pin different VersionRefs");
  }
  const digest = contextDigest(input.context, input.definition ?? null);
  if (!digest.ok) return digest;
  const components = {
    documentRef: input.documentRef,
    workspaceRef: input.workspaceRef,
    versionRef: refs.versionRef,
    featureId: input.featureId,
    portId: input.portId,
    paramsVersion: input.paramsVersion,
    definitionVersion: input.definitionVersion,
    queryResolutionDigest: input.queryResolutionDigest,
    revision: input.revision,
    kernel: clone(input.kernel),
    solver: clone(input.solver),
    tolerances: clone(input.tolerances),
    seed: input.seed,
    configRevision: refs.versionRef.versionId,
    configDefinitionVersion: input.context.kind === "configured"
      ? input.context.instance.configDefinitionVersion
      : null,
    selectedValuesDigest: digest.selectedValuesDigest,
    resolvedConfigDigest: digest.digest,
  };
  return pass({
    key: `cfgcache:${sha256(stableStringify(components))}`,
    components,
  });
}

export class ConfigCache {
  constructor() {
    this.entries = new Map();
    this.hits = 0;
    this.misses = 0;
  }

  store({ key, resolvedConfigDigest, artifactId, value } = {}) {
    if (typeof key !== "string" || typeof resolvedConfigDigest !== "string" || typeof artifactId !== "string") {
      return fail("invalidCacheEntry", "cache entry requires key/resolvedConfigDigest/artifactId");
    }
    const existing = this.entries.get(key);
    if (existing) {
      if (existing.resolvedConfigDigest !== resolvedConfigDigest) {
        return fail("cacheKeyCollision", "one cache key maps to different configuration digests");
      }
      return pass({ status: "duplicate", stored: false, size: this.entries.size });
    }
    this.entries.set(key, clone({ key, resolvedConfigDigest, artifactId, value }));
    return pass({ status: "stored", stored: true, size: this.entries.size });
  }

  lookup({ key, context, definition } = {}) {
    if (typeof key !== "string" || key.length === 0) {
      return fail("cacheKeyRequired", "cache lookup requires a key");
    }
    const digest = contextDigest(context, definition ?? null);
    if (!digest.ok) {
      this.misses += 1;
      return { ...digest, status: "rejected", hit: false, writes: 0 };
    }
    const entry = this.entries.get(key);
    if (!entry) {
      this.misses += 1;
      return {
        ok: false,
        status: "miss",
        hit: false,
        writes: 0,
        requestedDigest: digest.digest,
        error: { code: "cacheMiss", message: "no entry for this complete evaluation key" },
      };
    }
    if (entry.resolvedConfigDigest !== digest.digest) {
      this.misses += 1;
      return {
        ok: false,
        status: "rejected",
        hit: false,
        writes: 0,
        entryDigest: entry.resolvedConfigDigest,
        requestedDigest: digest.digest,
        error: {
          code: "configDigestMismatch",
          message: "cache entry was produced under a different resolvedConfigDigest",
          details: { entryDigest: entry.resolvedConfigDigest, requestedDigest: digest.digest },
        },
      };
    }
    this.hits += 1;
    return pass({
      status: "hit",
      hit: true,
      writes: 0,
      artifactId: entry.artifactId,
      value: clone(entry.value),
      resolvedConfigDigest: digest.digest,
    });
  }

  reuseArtifact({ entry, context, definition } = {}) {
    const digest = contextDigest(context, definition ?? null);
    if (!digest.ok) return digest;
    if (!entry || typeof entry.artifactId !== "string") {
      return fail("invalidCacheEntry", "artifact reuse requires a cached artifact entry");
    }
    if (entry.resolvedConfigDigest !== digest.digest) {
      return fail("crossConfigReuse", "cached artifact cannot be reused under another configuration", {
        entryDigest: entry.resolvedConfigDigest,
        requestedDigest: digest.digest,
      });
    }
    return pass({ status: "reused", writes: 0, artifactId: entry.artifactId, resolvedConfigDigest: digest.digest });
  }

  size() {
    return this.entries.size;
  }
}

// ---------------------------------------------------------------------------
// Command / eval / receipt threading
// ---------------------------------------------------------------------------

const TOKEN_FIELDS = ["changesetId", "journalSeq", "sessionId", "branchId"];

function validateBaseToken(token) {
  if (!token || typeof token !== "object") return fail("invalidBaseRevision", "baseRevision must be a Token");
  for (const field of TOKEN_FIELDS) {
    if (token[field] === undefined || token[field] === null) {
      return fail("invalidBaseRevision", `baseRevision is missing ${field}`, { field });
    }
  }
  if (!Number.isSafeInteger(token.journalSeq) || token.journalSeq < 0) {
    return fail("invalidBaseRevision", "baseRevision.journalSeq must be a non-negative integer");
  }
  return pass({
    token: {
      changesetId: token.changesetId,
      journalSeq: token.journalSeq,
      sessionId: token.sessionId,
      branchId: token.branchId,
    },
  });
}

export function makeCommandEnvelope({
  opId,
  baseRevision,
  idempotencyKey,
  actor,
  sessionId,
  groupId,
  context,
  definition,
  payload = {},
} = {}) {
  if (typeof opId !== "string" || opId.length === 0) return fail("invalidCommand", "opId is required");
  if (typeof actor !== "string" || actor.length === 0) return fail("invalidCommand", "actor is required");
  if (typeof sessionId !== "string" || sessionId.length === 0) return fail("invalidCommand", "sessionId is required");
  const base = validateBaseToken(baseRevision);
  if (!base.ok) return base;
  if (!context) return fail("configRequired", "FeatureOp command requires a complete ConfigContext");
  const digest = contextDigest(context, definition ?? null);
  if (!digest.ok) return digest;
  return pass({
    envelope: {
      opId,
      baseRevision: base.token,
      idempotencyKey: idempotencyKey ?? `${opId}:${base.token.sessionId}:${base.token.journalSeq}`,
      actor,
      sessionId,
      groupId: groupId ?? `group-${opId}`,
      config: clone(context),
      payload: clone(payload),
      payloadHash: `sha256:${sha256(stableStringify(payload))}`,
      resolvedConfigDigest: digest.digest,
    },
    resolvedConfigDigest: digest.digest,
    configDefinitionVersion: context.kind === "configured"
      ? context.instance.configDefinitionVersion
      : null,
    selectedValuesDigest: digest.selectedValuesDigest,
  });
}

export function executeFeatureCommand({ envelope, definition, base = emptyBase(), featureId, preview = false } = {}) {
  if (!envelope || typeof envelope !== "object") return fail("invalidCommand", "command envelope is required");
  if (!envelope.config) return fail("configRequired", "FeatureOp command requires a complete ConfigContext");
  const checked = applyConfigRules({ definition, context: envelope.config, base });
  if (!checked.ok) return checked;
  const digest = contextDigest(envelope.config, definition ?? null);
  if (!digest.ok) return digest;
  if (envelope.resolvedConfigDigest !== digest.digest) {
    return fail("staleConfig", "command envelope resolvedConfigDigest no longer matches its context");
  }
  const affectedFields = Object.values(checked.effective.params).reduce(
    (count, params) => count + Object.keys(params).length,
    0,
  ) + Object.keys(checked.effective.variables).length;
  const receipt = {
    opId: envelope.opId,
    groupId: envelope.groupId,
    status: preview ? "previewed" : "committed",
    resolvedConfigDigest: digest.digest,
    configDefinitionVersion: checked.configDefinitionVersion,
    selectedValuesDigest: digest.selectedValuesDigest,
    affectedFeatureIds: featureId ? [featureId] : Object.keys(checked.effective.params),
  };
  return pass({
    preview,
    writes: preview ? 0 : Math.max(affectedFields, 1),
    receipt,
    effective: checked.effective,
    contextDigest: digest.digest,
    baseUnchanged: checked.baseUnchanged,
  });
}

export function writebackWithConfig({ receipt, currentContext, definition } = {}) {
  const digest = contextDigest(currentContext, definition ?? null);
  if (!digest.ok) return { ...digest, status: "rejected", writes: 0 };
  if (!receipt || receipt.resolvedConfigDigest !== digest.digest) {
    return {
      ok: false,
      status: "rejected",
      writes: 0,
      error: {
        code: "staleConfig",
        message: "configuration changed between evaluation and writeback",
        details: {
          receiptDigest: receipt?.resolvedConfigDigest ?? null,
          currentDigest: digest.digest,
        },
      },
    };
  }
  return pass({
    status: "accepted",
    writes: 1,
    resolvedConfigDigest: digest.digest,
    configDefinitionVersion: receipt.configDefinitionVersion,
  });
}

// ---------------------------------------------------------------------------
// Configured references
// ---------------------------------------------------------------------------

export function resolveConfiguredReference({ context, definition, ref, targetsByDigest } = {}) {
  if (!ref || typeof ref.id !== "string" || typeof ref.kind !== "string") {
    return fail("invalidReference", "reference requires kind/id");
  }
  const digest = contextDigest(context, definition ?? null);
  if (!digest.ok) return digest;
  const targets = targetsByDigest?.[digest.digest];
  if (!targets) {
    return fail("missingConfigTarget", "no per-configuration target table for this digest", {
      digest: digest.digest,
    });
  }
  const resolvedId = targets[ref.id];
  if (typeof resolvedId !== "string") {
    return fail("staleReference", `reference ${ref.id} has no target in this configuration`, {
      refId: ref.id,
    });
  }
  return pass({
    status: "resolved",
    ref: { ...clone(ref), resolvedId, resolvedConfigDigest: digest.digest },
    resolvedConfigDigest: digest.digest,
    perConfig: true,
  });
}

export function reuseCompiledResolution({ compiled, context, definition } = {}) {
  const digest = contextDigest(context, definition ?? null);
  if (!digest.ok) return digest;
  if (!compiled || compiled.resolvedConfigDigest !== digest.digest) {
    return fail("crossConfigResolution", "compiled resolution is a per-configuration derivative", {
      compiledDigest: compiled?.resolvedConfigDigest ?? null,
      requestedDigest: digest.digest,
    });
  }
  return pass({ status: "reused", reused: true, resolvedConfigDigest: digest.digest });
}

// ---------------------------------------------------------------------------
// Tree / BOM projections
// ---------------------------------------------------------------------------

export function projectConfigTree({ workspaceRef, versionRef, context, definition, features = [] } = {}) {
  if (!workspaceRef || !versionRef) return fail("invalidProjection", "tree projection requires workspace/version refs");
  const applied = applyConfigRules({ definition, context });
  if (!applied.ok) return applied;
  const configDigest = applied.contextDigest;
  const rows = features
    .filter((feature) => applied.effective.suppression[feature.featureId] !== true)
    .map((feature) => ({
      featureId: feature.featureId,
      name: feature.name ?? feature.featureId,
      suppressed: false,
      resolvedConfigDigest: configDigest,
      configDefinitionVersion: applied.configDefinitionVersion,
    }));
  const suppressed = features
    .filter((feature) => applied.effective.suppression[feature.featureId] === true)
    .map((feature) => feature.featureId);
  const key = `cfgtree:${sha256(stableStringify({
    projectionSchemaVersion: CONFIG_PROJECTION_SCHEMA_VERSION,
    workspaceRef,
    versionRef,
    resolvedConfigDigest: configDigest,
  }))}`;
  return pass({
    key,
    projectionSchemaVersion: CONFIG_PROJECTION_SCHEMA_VERSION,
    resolvedConfigDigest: configDigest,
    configDefinitionVersion: applied.configDefinitionVersion,
    rows,
    suppressed,
  });
}

export function projectConfigBom({ context, definition, parts = [] } = {}) {
  const applied = applyConfigRules({ definition, context });
  if (!applied.ok) return applied;
  const blockedPartIds = parts
    .filter((part) => part.valid !== true || typeof part.propertyRevision !== "string")
    .map((part) => part.partId);
  if (blockedPartIds.length > 0) {
    return fail("bomBlocked", "BOM consumes only valid property/output revisions", { blockedPartIds });
  }
  const configDigest = applied.contextDigest;
  const items = parts.map((part) => ({
    partId: part.partId,
    partNumber: applied.effective.partProperties[part.partId]?.number ?? part.baseNumber ?? null,
    propertyRevision: part.propertyRevision,
    valid: true,
    quantity: part.occurrenceCount ?? 1,
    resolvedConfigDigest: configDigest,
    configDefinitionVersion: applied.configDefinitionVersion,
  }));
  const key = `cfgbom:${sha256(stableStringify({
    projectionSchemaVersion: CONFIG_PROJECTION_SCHEMA_VERSION,
    resolvedConfigDigest: configDigest,
    parts: items.map((item) => ({
      partId: item.partId,
      propertyRevision: item.propertyRevision,
      quantity: item.quantity,
    })),
  }))}`;
  return pass({
    key,
    projectionSchemaVersion: CONFIG_PROJECTION_SCHEMA_VERSION,
    resolvedConfigDigest: configDigest,
    items,
    totalQuantity: items.reduce((sum, item) => sum + item.quantity, 0),
  });
}

// ---------------------------------------------------------------------------
// Shared synthetic helpers for fixtures
// ---------------------------------------------------------------------------

export const configHelpers = {
  quantity,
  isQuantity,
  sameQuantity,
};

export { TOKEN_FIELDS };
