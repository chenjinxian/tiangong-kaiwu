/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S5-03 FeatureDefinition / OpDefinition projection (internal, not wired).
 *
 * # Scope
 *
 * A pure, read-only projection of one checked-in generated `FeatureManifest`
 * entry (`src/generated/feature-manifest.json`) into the executable
 * `FeatureDefinitionV1` / `OpDefinitionV1` shapes required by
 * AIRR-P1A-FEATURE-PLATFORM §3.2 S5-03:
 *
 * - `FeatureDefinitionV1`: feature type, params version/schema id, evaluator
 *   key, risk/HITL, typed inputs bound to `paramsSchema.properties`, output
 *   ports (`portId`/kind/cardinality/role), structural keys, the legacy `main`
 *   marker, the FeatureOp insertion shape, capability and `toolSpec.commandId`.
 * - `OpDefinitionV1`: the `insertFeature` op kind, params schema reference,
 *   required output ports, structural keys and HITL policy.
 *
 * # Authority boundary
 *
 * The generated manifest is the single projection input; the registry,
 * generator, overlay, `manifestHash` and canonicalization semantics stay in
 * `scripts/feature-manifest/*` and `feature-manifest-runtime.ts`. This module
 * neither generates, rewrites, freezes nor hashes a manifest, and it never
 * derives the expected FeatureType set from its input: the caller supplies the
 * expected set explicitly (21 today), so missing/orphan/duplicate types fail
 * closed.
 *
 * Unknown fields on a manifest entry are rejected by the S5-01 runtime parser
 * (`feature-manifest-runtime.ts`), which must validate the artifact before its
 * entries reach this projector; the entry whitelist is deliberately not
 * duplicated here. The projection still re-validates every field it consumes,
 * so a malformed in-memory entry fails closed even if the runtime check was
 * skipped.
 *
 * # Port semantics (aligned with history-schema S2-01)
 *
 * - Port roles reuse `history-schema.ts` `'main' | 'additional'` and the
 *   legacy `main` port id; no second port-role vocabulary is introduced.
 * - A single declared output projects as role `main` (history-schema
 *   `single-output-requires-main`); `legacyMainPort` is true only when that
 *   sole port is the legacy `main` id.
 * - Multi-output role assignment beyond `main`/`additional` stays owned by
 *   S2-02; this projection never invents a second producer or port identity.
 * - This module exports no port parser and does not change any S2-01 export.
 *
 * # Non-claims
 *
 * Internal only: not re-exported from `src/modeling/index.ts` or the package
 * root, no RPC method, no `interfaceVersion` change, no BIS/iModel write, no
 * backend/web wiring, no manifest freeze/enforce, no Onshape 1:1, no S5
 * completion and no Gate/Stage/release claim. It is pure data in/data out; it
 * sends no RPC, reads no clock/randomness/network and mutates no input.
 *
 * ADR: docs/architecture/ADR-MAP-20-feature-manifest-2026-12-07.md
 * AIRR: docs/architecture/AIRR-P1A-FEATURE-PLATFORM-2026-12-08.md (S5-03)
 * S2-01 ports: src/modeling/history-schema.ts
 * Evidence: docs/architecture/S5-03-FEATURE-DEFINITION-EVIDENCE-2026-12-09.md
 */

import {
  FEATURE_HITL_VALUES,
  FEATURE_INPUT_ROLES,
  FEATURE_INPUT_SOURCES,
  FEATURE_INPUT_TYPES,
  FEATURE_OUTPUT_KINDS,
  FEATURE_RISK_VALUES,
  FEATURE_STRUCTURAL_KINDS,
} from './feature-manifest-runtime.js';
import {
  HISTORY_PORT_ROLES,
  type HistoryPortRole,
  LEGACY_MAIN_PORT_ID,
} from './history-schema.js';

// =============================================================================
// Version / vocabulary
// =============================================================================

/**
 * Internal schema-slice version. Bump on an incompatible shape change to this
 * module; it is not an RPC `interfaceVersion` and authorizes no release.
 */
export const FEATURE_DEFINITION_V1_SCHEMA_VERSION = 'feature-definition/1';

/** The RPC FeatureOp kind whose `featureType` names a feature definition. */
export const FEATURE_DEFINITION_OP_KIND = 'insertFeature' as const;

/** Port roles, reusing the S2-01 history vocabulary without redefining it. */
export const FEATURE_DEFINITION_PORT_ROLES = HISTORY_PORT_ROLES;

export type FeatureDefinitionInputBindingKind =
  (typeof FEATURE_INPUT_SOURCES)[number];
export type FeatureDefinitionInputRole = (typeof FEATURE_INPUT_ROLES)[number];
export type FeatureDefinitionInputType = (typeof FEATURE_INPUT_TYPES)[number];
export type FeatureDefinitionOutputKind =
  (typeof FEATURE_OUTPUT_KINDS)[number];
export type FeatureDefinitionStructuralKind =
  (typeof FEATURE_STRUCTURAL_KINDS)[number];
export type FeatureDefinitionRisk = (typeof FEATURE_RISK_VALUES)[number];
export type FeatureDefinitionHitl = (typeof FEATURE_HITL_VALUES)[number];
export type FeatureDefinitionPortRole = HistoryPortRole;

const ENVELOPE_KEYS = new Set<string>(['targetBodyId', 'targetBodyIds']);

// =============================================================================
// Errors / diagnostics
// =============================================================================

export type FeatureDefinitionErrorCode =
  | 'feature-definition/invalid-input'
  | 'feature-definition/invalid-field'
  | 'feature-definition/missing-field'
  | 'feature-definition/params-reference-missing'
  | 'feature-definition/duplicate-port'
  | 'feature-definition/duplicate-structural-key'
  | 'feature-definition/multiple-main-ports'
  | 'feature-definition/envelope-key-in-structural'
  | 'feature-definition/capability-mismatch'
  | 'feature-definition/empty-set'
  | 'feature-definition/duplicate-type'
  | 'feature-definition/missing-type'
  | 'feature-definition/unknown-type'
  | 'feature-definition/op-map-mismatch';

/** Structured, locale-neutral failure for feature-definition projection. */
export class FeatureDefinitionError extends Error {
  public constructor(
    public readonly code: FeatureDefinitionErrorCode,
    public readonly path: string,
    message?: string,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = 'FeatureDefinitionError';
  }
}

export interface FeatureDefinitionDiagnosticV1 {
  readonly code: FeatureDefinitionErrorCode;
  readonly path: string;
  readonly message: string;
}

class ProjectionContext {
  public readonly diagnostics: FeatureDefinitionDiagnosticV1[] = [];

  public add(
    code: FeatureDefinitionErrorCode,
    path: string,
    message: string,
  ): undefined {
    this.diagnostics.push({ code, path, message });
    return undefined;
  }
}

// =============================================================================
// Definition shapes
// =============================================================================

/**
 * One input declaration bound to a `paramsSchema.properties` key.
 *
 * `bindingKind` is the manifest input `source` (how the input binds:
 * param/feature/sketch/body/port/ref/none), named explicitly so it cannot be
 * confused with the referenced value `type`.
 */
export interface FeatureDefinitionInputV1 {
  readonly paramKey: string;
  readonly bindingKind: FeatureDefinitionInputBindingKind;
  readonly required: boolean;
  readonly role: FeatureDefinitionInputRole;
  readonly type: FeatureDefinitionInputType;
  readonly multiplicity: 'one' | 'many';
}

/**
 * One output port. `kind` uses the manifest's logical port vocabulary
 * (`body`/`sheet`/`curve`/`plane`), not a materialized `BodyKind`; resolving a
 * `body` port to a concrete body kind happens on the execution side (S2).
 */
export interface FeatureDefinitionPortV1 {
  readonly portId: string;
  readonly kind: FeatureDefinitionOutputKind;
  readonly cardinality: 'one' | 'many';
  readonly role: FeatureDefinitionPortRole;
}

export interface FeatureDefinitionStructuralKeyV1 {
  readonly key: string;
  readonly kind: FeatureDefinitionStructuralKind;
  readonly readOnlyOnEdit: boolean;
}

/**
 * The FeatureOp insertion shape that names this definition.
 *
 * `shape` is `insertFeature:<featureType>`. It is a diagnostic/authoring shape
 * key, never an RPC `opId`: `FeatureOp.opId` remains a caller-supplied,
 * batch-unique correlator (LubanFeatureRpcInterface) and is not a feature or
 * port identity.
 */
export interface FeatureDefinitionOpIdShapeV1 {
  readonly opKind: typeof FEATURE_DEFINITION_OP_KIND;
  readonly featureType: string;
  readonly shape: string;
}

export interface FeatureDefinitionCapabilityV1 {
  readonly key: string;
  readonly featureFlag?: string;
}

export interface FeatureDefinitionToolSpecV1 {
  readonly commandId: string;
  readonly toolId?: string;
}

export interface FeatureDefinitionV1 {
  readonly schemaVersion: typeof FEATURE_DEFINITION_V1_SCHEMA_VERSION;
  readonly featureType: string;
  readonly paramsVersion: number;
  readonly paramsSchemaId: string;
  readonly evaluatorKey: string;
  readonly risk: FeatureDefinitionRisk;
  readonly hitl: FeatureDefinitionHitl;
  readonly opIdShape: FeatureDefinitionOpIdShapeV1;
  readonly inputs: readonly FeatureDefinitionInputV1[];
  readonly outputs: readonly FeatureDefinitionPortV1[];
  readonly structuralKeys: readonly FeatureDefinitionStructuralKeyV1[];
  /** True only when the sole output is the legacy `main` port. */
  readonly legacyMainPort: boolean;
  readonly capability: FeatureDefinitionCapabilityV1;
  readonly toolSpec: FeatureDefinitionToolSpecV1;
}

export interface OpDefinitionParamsSchemaRefV1 {
  readonly schemaId: string;
  readonly paramsVersion: number;
  /** Sorted `paramsSchema.properties` keys (deterministic, object-order free). */
  readonly propertyKeys: readonly string[];
}

export interface OpDefinitionV1 {
  readonly schemaVersion: typeof FEATURE_DEFINITION_V1_SCHEMA_VERSION;
  readonly featureType: string;
  readonly opKind: typeof FEATURE_DEFINITION_OP_KIND;
  readonly opIdShape: FeatureDefinitionOpIdShapeV1;
  readonly paramsSchemaRef: OpDefinitionParamsSchemaRefV1;
  /** Every declared output is a required product of the op, in manifest order. */
  readonly requiredPorts: readonly string[];
  readonly structuralKeys: readonly string[];
  readonly hitl: FeatureDefinitionHitl;
}

export interface FeatureDefinitionProjectionOptionsV1 {
  /**
   * Explicit expected FeatureType set. Never derived from `entries`; an orphan,
   * missing or duplicate type fails closed. 21 today.
   */
  readonly expectedTypes?: readonly string[];
}

export interface FeatureDefinitionProjectionResultV1 {
  readonly ok: boolean;
  readonly diagnostics: readonly FeatureDefinitionDiagnosticV1[];
  /** Empty on any diagnostic (whole-set fail-closed). */
  readonly definitions: readonly FeatureDefinitionV1[];
  /** Empty on any diagnostic (whole-set fail-closed). */
  readonly opDefinitions: readonly OpDefinitionV1[];
}

// =============================================================================
// Strict parsing primitives (local; the entry whitelist stays in S5-01)
// =============================================================================

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function compareStrings(left: string, right: string): number {
  if (left < right) return -1;
  if (left > right) return 1;
  return 0;
}

function expectRecord(
  value: unknown,
  path: string,
  ctx: ProjectionContext,
): Record<string, unknown> | undefined {
  if (!isPlainObject(value)) {
    return ctx.add(
      'feature-definition/invalid-field',
      path,
      'expected a plain object',
    );
  }
  return value;
}

function expectArray(
  value: unknown,
  path: string,
  ctx: ProjectionContext,
): unknown[] | undefined {
  if (!Array.isArray(value)) {
    return ctx.add(
      'feature-definition/invalid-field',
      path,
      'expected an array',
    );
  }
  for (let index = 0; index < value.length; index += 1) {
    if (!(index in value) || value[index] === undefined) {
      return ctx.add(
        'feature-definition/invalid-input',
        `${path}[${index}]`,
        'dense array items are required',
      );
    }
  }
  return value;
}

function expectNonEmptyString(
  value: unknown,
  path: string,
  ctx: ProjectionContext,
): string | undefined {
  if (typeof value !== 'string' || value.length === 0) {
    return ctx.add(
      'feature-definition/invalid-field',
      path,
      'expected a non-empty string',
    );
  }
  return value;
}

function expectBoolean(
  value: unknown,
  path: string,
  ctx: ProjectionContext,
): boolean | undefined {
  if (typeof value !== 'boolean') {
    return ctx.add(
      'feature-definition/invalid-field',
      path,
      'expected a boolean',
    );
  }
  return value;
}

function expectNonNegativeInteger(
  value: unknown,
  path: string,
  ctx: ProjectionContext,
): number | undefined {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 0) {
    return ctx.add(
      'feature-definition/invalid-field',
      path,
      'expected an integer >= 0',
    );
  }
  return value;
}

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  ctx: ProjectionContext,
): T | undefined {
  if (
    typeof value !== 'string' ||
    !(allowed as readonly string[]).includes(value)
  ) {
    return ctx.add(
      'feature-definition/invalid-field',
      path,
      `expected one of: ${allowed.join(', ')}`,
    );
  }
  return value as T;
}

function readArrayField(
  record: Record<string, unknown>,
  field: string,
  path: string,
  ctx: ProjectionContext,
): unknown[] | undefined {
  if (record[field] === undefined) {
    return ctx.add(
      'feature-definition/missing-field',
      `${path}.${field}`,
      `missing required field "${field}"`,
    );
  }
  return expectArray(record[field], `${path}.${field}`, ctx);
}

function readRecordField(
  record: Record<string, unknown>,
  field: string,
  path: string,
  ctx: ProjectionContext,
): Record<string, unknown> | undefined {
  if (record[field] === undefined) {
    return ctx.add(
      'feature-definition/missing-field',
      `${path}.${field}`,
      `missing required field "${field}"`,
    );
  }
  return expectRecord(record[field], `${path}.${field}`, ctx);
}

function omitUndefined<T extends Record<string, unknown>>(record: T): T {
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (value !== undefined) result[key] = value;
  }
  return result as T;
}

// =============================================================================
// Entry projection
// =============================================================================

interface ProjectedEntryV1 {
  readonly definition: FeatureDefinitionV1;
  readonly opDefinition: OpDefinitionV1;
}

function projectEntry(
  value: unknown,
  path: string,
  ctx: ProjectionContext,
): ProjectedEntryV1 | undefined {
  const start = ctx.diagnostics.length;
  const entry = expectRecord(value, path, ctx);
  if (entry === undefined) return undefined;

  const featureType = expectNonEmptyString(entry.type, `${path}.type`, ctx);
  const paramsVersion = expectNonNegativeInteger(
    entry.paramVersion,
    `${path}.paramVersion`,
    ctx,
  );
  const evaluatorKey = expectNonEmptyString(
    entry.evaluatorKey,
    `${path}.evaluatorKey`,
    ctx,
  );
  const risk = expectEnum(entry.risk, FEATURE_RISK_VALUES, `${path}.risk`, ctx);
  const hitl = expectEnum(entry.hitl, FEATURE_HITL_VALUES, `${path}.hitl`, ctx);
  if (risk === 'destructive' && hitl !== 'preview+confirm') {
    ctx.add(
      'feature-definition/invalid-field',
      `${path}.hitl`,
      'destructive risk requires hitl="preview+confirm"',
    );
  }

  // --- params schema: the reference surface for inputs/structural keys ------
  const paramsSchema = readRecordField(
    entry,
    'paramsSchema',
    path,
    ctx,
  );
  let paramsSchemaId: string | undefined;
  let propertyLookup: ReadonlySet<string> | undefined;
  let propertyKeys: readonly string[] = [];
  if (paramsSchema !== undefined) {
    paramsSchemaId = expectNonEmptyString(
      paramsSchema.$id,
      `${path}.paramsSchema.$id`,
      ctx,
    );
    const properties = readRecordField(
      paramsSchema,
      'properties',
      `${path}.paramsSchema`,
      ctx,
    );
    if (properties !== undefined) {
      propertyKeys = Object.keys(properties);
      if (propertyKeys.length === 0) {
        ctx.add(
          'feature-definition/missing-field',
          `${path}.paramsSchema.properties`,
          'paramsSchema.properties must be non-empty',
        );
      }
      propertyLookup = new Set(propertyKeys);
    }
  }

  // --- inputs ---------------------------------------------------------------
  const rawInputs = readArrayField(entry, 'inputs', path, ctx);
  const inputs: FeatureDefinitionInputV1[] = [];
  if (rawInputs !== undefined) {
    if (rawInputs.length === 0) {
      ctx.add(
        'feature-definition/missing-field',
        `${path}.inputs`,
        'inputs must be non-empty',
      );
    }
    rawInputs.forEach((raw, index) => {
      const inputPath = `${path}.inputs[${index}]`;
      const input = expectRecord(raw, inputPath, ctx);
      if (input === undefined) return;
      const paramKey = expectNonEmptyString(
        input.paramKey,
        `${inputPath}.paramKey`,
        ctx,
      );
      if (
        paramKey !== undefined &&
        propertyLookup !== undefined &&
        !propertyLookup.has(paramKey)
      ) {
        ctx.add(
          'feature-definition/params-reference-missing',
          `${inputPath}.paramKey`,
          `input paramKey "${paramKey}" is not a paramsSchema property`,
        );
      }
      const bindingKind = expectEnum(
        input.source,
        FEATURE_INPUT_SOURCES,
        `${inputPath}.source`,
        ctx,
      );
      const required = expectBoolean(
        input.required,
        `${inputPath}.required`,
        ctx,
      );
      const role = expectEnum(
        input.role,
        FEATURE_INPUT_ROLES,
        `${inputPath}.role`,
        ctx,
      );
      const inputType = expectEnum(
        input.type,
        FEATURE_INPUT_TYPES,
        `${inputPath}.type`,
        ctx,
      );
      const multiplicity = expectEnum(
        input.multiplicity,
        ['one', 'many'] as const,
        `${inputPath}.multiplicity`,
        ctx,
      );
      if (
        paramKey === undefined ||
        bindingKind === undefined ||
        required === undefined ||
        role === undefined ||
        inputType === undefined ||
        multiplicity === undefined
      ) {
        return;
      }
      inputs.push({
        paramKey,
        bindingKind,
        required,
        role,
        type: inputType,
        multiplicity,
      });
    });
  }

  // --- outputs / ports ------------------------------------------------------
  const rawOutputs = readArrayField(entry, 'outputs', path, ctx);
  const rawPorts: {
    portId: string;
    kind: FeatureDefinitionOutputKind;
    cardinality: 'one' | 'many';
  }[] = [];
  const seenPortIds = new Set<string>();
  if (rawOutputs !== undefined) {
    if (rawOutputs.length === 0) {
      ctx.add(
        'feature-definition/missing-field',
        `${path}.outputs`,
        'outputs must be non-empty',
      );
    }
    rawOutputs.forEach((raw, index) => {
      const outputPath = `${path}.outputs[${index}]`;
      const output = expectRecord(raw, outputPath, ctx);
      if (output === undefined) return;
      const portId = expectNonEmptyString(
        output.portId,
        `${outputPath}.portId`,
        ctx,
      );
      if (portId !== undefined) {
        if (seenPortIds.has(portId)) {
          ctx.add(
            'feature-definition/duplicate-port',
            `${outputPath}.portId`,
            `duplicate portId "${portId}" on one definition`,
          );
        } else {
          seenPortIds.add(portId);
        }
      }
      const kind = expectEnum(
        output.kind,
        FEATURE_OUTPUT_KINDS,
        `${outputPath}.kind`,
        ctx,
      );
      const cardinality = expectEnum(
        output.cardinality,
        ['one', 'many'] as const,
        `${outputPath}.cardinality`,
        ctx,
      );
      if (portId === undefined || kind === undefined || cardinality === undefined) {
        return;
      }
      // Duplicate port ids are still counted for the multiple-main check
      // below; they are not pushed into the projected port list twice.
      if (seenPortIds.has(portId) && rawPorts.some((port) => port.portId === portId)) {
        return;
      }
      rawPorts.push({ portId, kind, cardinality });
    });
    if (
      rawOutputs.filter(
        (raw) =>
          isPlainObject(raw) && raw.portId === LEGACY_MAIN_PORT_ID,
      ).length > 1
    ) {
      ctx.add(
        'feature-definition/multiple-main-ports',
        `${path}.outputs`,
        `at most one "${LEGACY_MAIN_PORT_ID}" port is allowed per definition`,
      );
    }
  }

  const singleOutput = rawOutputs !== undefined && rawOutputs.length === 1;
  const outputs: FeatureDefinitionPortV1[] = rawPorts.map((port) => ({
    ...port,
    role:
      singleOutput || port.portId === LEGACY_MAIN_PORT_ID
        ? 'main'
        : 'additional',
  }));
  const legacyMainPort =
    singleOutput &&
    outputs.length === 1 &&
    outputs[0].portId === LEGACY_MAIN_PORT_ID;

  // --- structural keys ------------------------------------------------------
  const rawStructuralKeys = readArrayField(
    entry,
    'structuralKeys',
    path,
    ctx,
  );
  const structuralKeys: FeatureDefinitionStructuralKeyV1[] = [];
  const seenStructuralKeys = new Set<string>();
  if (rawStructuralKeys !== undefined) {
    if (rawStructuralKeys.length === 0) {
      ctx.add(
        'feature-definition/missing-field',
        `${path}.structuralKeys`,
        'structuralKeys must be non-empty',
      );
    }
    rawStructuralKeys.forEach((raw, index) => {
      const keyPath = `${path}.structuralKeys[${index}]`;
      const keyRecord = expectRecord(raw, keyPath, ctx);
      if (keyRecord === undefined) return;
      const key = expectNonEmptyString(
        keyRecord.key,
        `${keyPath}.key`,
        ctx,
      );
      if (key !== undefined) {
        if (ENVELOPE_KEYS.has(key)) {
          ctx.add(
            'feature-definition/envelope-key-in-structural',
            `${keyPath}.key`,
            `"${key}" is a FeatureOp envelope key, not a params key`,
          );
        } else {
          if (seenStructuralKeys.has(key)) {
            ctx.add(
              'feature-definition/duplicate-structural-key',
              `${keyPath}.key`,
              `duplicate structural key "${key}"`,
            );
          } else {
            seenStructuralKeys.add(key);
          }
          if (propertyLookup !== undefined && !propertyLookup.has(key)) {
            ctx.add(
              'feature-definition/params-reference-missing',
              `${keyPath}.key`,
              `structural key "${key}" is not a paramsSchema property`,
            );
          }
        }
      }
      const kind = expectEnum(
        keyRecord.kind,
        FEATURE_STRUCTURAL_KINDS,
        `${keyPath}.kind`,
        ctx,
      );
      const readOnlyOnEdit = expectBoolean(
        keyRecord.readOnlyOnEdit,
        `${keyPath}.readOnlyOnEdit`,
        ctx,
      );
      if (key === undefined || kind === undefined || readOnlyOnEdit === undefined) {
        return;
      }
      if (ENVELOPE_KEYS.has(key)) return;
      structuralKeys.push({ key, kind, readOnlyOnEdit });
    });
  }

  // --- capability / toolSpec ------------------------------------------------
  const toolSpec = readRecordField(entry, 'toolSpec', path, ctx);
  let commandId: string | undefined;
  let toolId: string | undefined;
  if (toolSpec !== undefined) {
    commandId = expectNonEmptyString(
      toolSpec.commandId,
      `${path}.toolSpec.commandId`,
      ctx,
    );
    if (toolSpec.toolId !== undefined) {
      toolId = expectNonEmptyString(
        toolSpec.toolId,
        `${path}.toolSpec.toolId`,
        ctx,
      );
    }
  }
  const capability = readRecordField(entry, 'capability', path, ctx);
  let capabilityKey: string | undefined;
  let featureFlag: string | undefined;
  if (capability !== undefined) {
    capabilityKey = expectNonEmptyString(
      capability.key,
      `${path}.capability.key`,
      ctx,
    );
    if (capability.featureFlag !== undefined) {
      featureFlag = expectNonEmptyString(
        capability.featureFlag,
        `${path}.capability.featureFlag`,
        ctx,
      );
    }
    if (
      capabilityKey !== undefined &&
      commandId !== undefined &&
      capabilityKey !== commandId
    ) {
      ctx.add(
        'feature-definition/capability-mismatch',
        `${path}.capability.key`,
        `capability.key "${capabilityKey}" must equal toolSpec.commandId "${commandId}"`,
      );
    }
  }

  if (ctx.diagnostics.length > start) return undefined;
  if (
    featureType === undefined ||
    paramsVersion === undefined ||
    paramsSchemaId === undefined ||
    evaluatorKey === undefined ||
    risk === undefined ||
    hitl === undefined ||
    commandId === undefined ||
    capabilityKey === undefined
  ) {
    return undefined;
  }

  const opIdShape: FeatureDefinitionOpIdShapeV1 = {
    opKind: FEATURE_DEFINITION_OP_KIND,
    featureType,
    shape: `${FEATURE_DEFINITION_OP_KIND}:${featureType}`,
  };
  const definition: FeatureDefinitionV1 = {
    schemaVersion: FEATURE_DEFINITION_V1_SCHEMA_VERSION,
    featureType,
    paramsVersion,
    paramsSchemaId,
    evaluatorKey,
    risk,
    hitl,
    opIdShape,
    inputs,
    outputs,
    structuralKeys,
    legacyMainPort,
    capability: omitUndefined({ key: capabilityKey, featureFlag }),
    toolSpec: omitUndefined({ commandId, toolId }),
  };
  const opDefinition: OpDefinitionV1 = {
    schemaVersion: FEATURE_DEFINITION_V1_SCHEMA_VERSION,
    featureType,
    opKind: FEATURE_DEFINITION_OP_KIND,
    opIdShape,
    paramsSchemaRef: {
      schemaId: paramsSchemaId,
      paramsVersion,
      propertyKeys: [...propertyKeys].sort(compareStrings),
    },
    requiredPorts: outputs.map((port) => port.portId),
    structuralKeys: structuralKeys.map((structural) => structural.key),
    hitl,
  };
  return { definition, opDefinition };
}

// =============================================================================
// Projection API
// =============================================================================

function throwFirstDiagnostic(
  diagnostics: readonly FeatureDefinitionDiagnosticV1[],
  fallbackPath: string,
): never {
  const first = diagnostics[0];
  throw new FeatureDefinitionError(
    first?.code ?? 'feature-definition/invalid-input',
    first?.path ?? fallbackPath,
    first?.message,
  );
}

/**
 * Project one manifest entry into a FeatureDefinition. The entry should already
 * have passed the S5-01 runtime parser (which owns the entry field whitelist);
 * this function still re-validates every field it consumes and throws the first
 * structured diagnostic on any violation. Pure: the input is never mutated.
 */
export function projectFeatureDefinitionV1(
  entry: unknown,
  path = 'entry',
): FeatureDefinitionV1 {
  const ctx = new ProjectionContext();
  const projected = projectEntry(entry, path, ctx);
  if (projected === undefined || ctx.diagnostics.length > 0) {
    throwFirstDiagnostic(ctx.diagnostics, path);
  }
  return projected.definition;
}

/** Same projection as {@link projectFeatureDefinitionV1}, op-level shape. */
export function projectOpDefinitionV1(
  entry: unknown,
  path = 'entry',
): OpDefinitionV1 {
  const ctx = new ProjectionContext();
  const projected = projectEntry(entry, path, ctx);
  if (projected === undefined || ctx.diagnostics.length > 0) {
    throwFirstDiagnostic(ctx.diagnostics, path);
  }
  return projected.opDefinition;
}

interface ParsedProjectionOptions {
  readonly expectedTypes?: readonly string[];
  readonly expectedTypeLookup?: ReadonlySet<string>;
}

function parseOptions(
  options: unknown,
  ctx: ProjectionContext,
): ParsedProjectionOptions | undefined {
  const start = ctx.diagnostics.length;
  if (options === undefined) return {};
  if (!isPlainObject(options)) {
    ctx.add(
      'feature-definition/invalid-input',
      'options',
      'options must be a plain object',
    );
    return undefined;
  }
  for (const key of Object.keys(options)) {
    if (key !== 'expectedTypes') {
      ctx.add(
        'feature-definition/invalid-input',
        `options.${key}`,
        `unknown option "${key}"`,
      );
    }
  }
  if (options.expectedTypes === undefined) {
    return ctx.diagnostics.length > start ? undefined : {};
  }
  const rawTypes = expectArray(
    options.expectedTypes,
    'options.expectedTypes',
    ctx,
  );
  if (rawTypes === undefined) return undefined;
  if (rawTypes.length === 0) {
    ctx.add(
      'feature-definition/invalid-input',
      'options.expectedTypes',
      'expectedTypes must be non-empty when provided',
    );
    return undefined;
  }
  const expectedTypes: string[] = [];
  const expectedTypeLookup = new Set<string>();
  rawTypes.forEach((raw, index) => {
    const type = expectNonEmptyString(
      raw,
      `options.expectedTypes[${index}]`,
      ctx,
    );
    if (type === undefined) return;
    if (expectedTypeLookup.has(type)) {
      ctx.add(
        'feature-definition/invalid-input',
        `options.expectedTypes[${index}]`,
        `duplicate expected FeatureType "${type}"`,
      );
      return;
    }
    expectedTypeLookup.add(type);
    expectedTypes.push(type);
  });
  if (ctx.diagnostics.length > start) return undefined;
  return { expectedTypes, expectedTypeLookup };
}

/**
 * Project all manifest entries into FeatureDefinition/OpDefinition sets.
 *
 * - `expectedTypes` (when supplied) is the authority for orphan/missing types;
 *   it is never derived from the entries. 21 today.
 * - Duplicate types, duplicate ports, missing inputs/outputs/structural keys,
 *   orphan params references and capability/toolSpec mismatches fail the whole
 *   set closed (empty arrays, structured diagnostics).
 * - Definitions and op definitions are sorted by `featureType`; per-definition
 *   inputs/outputs/structural keys keep the manifest authoring order, which the
 *   generator already emits deterministically.
 */
export function projectFeatureDefinitionsV1(
  entries: unknown,
  options?: unknown,
): FeatureDefinitionProjectionResultV1 {
  const ctx = new ProjectionContext();
  const parsedOptions = parseOptions(options, ctx);
  if (parsedOptions === undefined) {
    return {
      ok: false,
      diagnostics: ctx.diagnostics,
      definitions: [],
      opDefinitions: [],
    };
  }
  const rawEntries = expectArray(entries, 'entries', ctx);
  if (rawEntries === undefined) {
    return {
      ok: false,
      diagnostics: ctx.diagnostics,
      definitions: [],
      opDefinitions: [],
    };
  }
  if (rawEntries.length === 0) {
    ctx.add(
      'feature-definition/empty-set',
      'entries',
      'at least one manifest entry is required',
    );
  }

  const definitions: FeatureDefinitionV1[] = [];
  const opDefinitions: OpDefinitionV1[] = [];
  const seenTypes = new Set<string>();
  const seenTypesByIndex = new Map<string, number>();
  rawEntries.forEach((raw, index) => {
    const entryPath = `entries[${index}]`;
    const projected = projectEntry(raw, entryPath, ctx);
    if (projected === undefined) return;
    const { featureType } = projected.definition;
    const firstIndex = seenTypesByIndex.get(featureType);
    if (firstIndex !== undefined) {
      ctx.add(
        'feature-definition/duplicate-type',
        `${entryPath}.type`,
        `duplicate FeatureType "${featureType}" (first at entries[${firstIndex}])`,
      );
      return;
    }
    seenTypesByIndex.set(featureType, index);
    seenTypes.add(featureType);
    definitions.push(projected.definition);
    opDefinitions.push(projected.opDefinition);
  });

  if (parsedOptions.expectedTypes !== undefined) {
    const expectedTypeLookup = parsedOptions.expectedTypeLookup ?? new Set();
    for (const type of parsedOptions.expectedTypes) {
      if (!seenTypes.has(type)) {
        ctx.add(
          'feature-definition/missing-type',
          'entries',
          `missing FeatureType "${type}"`,
        );
      }
    }
    for (const type of seenTypes) {
      if (!expectedTypeLookup.has(type)) {
        ctx.add(
          'feature-definition/unknown-type',
          'entries',
          `unexpected FeatureType "${type}"`,
        );
      }
    }
  }

  // One feature definition must map to exactly one op definition (1:1). The
  // arrays are built together; this check keeps the invariant explicit and
  // catches a duplicate op shape if the construction ever drifts.
  const seenOpShapes = new Set<string>();
  for (const opDefinition of opDefinitions) {
    if (seenOpShapes.has(opDefinition.opIdShape.shape)) {
      ctx.add(
        'feature-definition/op-map-mismatch',
        'opDefinitions',
        `duplicate op shape "${opDefinition.opIdShape.shape}"`,
      );
    }
    seenOpShapes.add(opDefinition.opIdShape.shape);
  }

  if (ctx.diagnostics.length > 0) {
    return {
      ok: false,
      diagnostics: ctx.diagnostics,
      definitions: [],
      opDefinitions: [],
    };
  }
  definitions.sort((left, right) =>
    compareStrings(left.featureType, right.featureType),
  );
  opDefinitions.sort((left, right) =>
    compareStrings(left.featureType, right.featureType),
  );
  return { ok: true, diagnostics: [], definitions, opDefinitions };
}
