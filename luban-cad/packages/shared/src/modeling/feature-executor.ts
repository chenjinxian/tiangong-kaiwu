/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Additive, pure ordered-history Feature/Op executor (Task B-08a).
 *
 * Scope: contract/reference model only. This module executes a synthetic,
 * in-memory plan over the ADR-MAP-01/07/08/09 contracts. It does not call a
 * geometry kernel, does not touch iModel/BIS/briefcase/RPC, does not register
 * tools or commands, and does not replace the eventual single ordered-history
 * evaluator described by ADR-MAP-01/08. No production write path may depend on
 * this module.
 *
 * Invariants enforced here:
 * - User-visible order is the row array order; every row exposes a unique,
 *   semantic `historyPosition` that reorder may change while `rowId` and
 *   `featureId` stay put. Positions, indexes or display order are never
 *   identities.
 * - Dependency edges point producer/source -> consumer/target. A source after
 *   its consumer (forward edge), a self edge and a cycle fail closed with zero
 *   writes. Cycle detection runs before edge/type validation for legacy or
 *   untrusted rows.
 * - Reorder is committed only when every dependency still points backward;
 *   otherwise the model is unchanged and no other row is topologically sorted.
 * - Delete rejects rows with consumers unless an explicit consumer-cascade is
 *   requested. Rollback clips a suffix without deleting rows or params.
 *   Suppression cascades to declared consumers and resume recomputes the
 *   cascade; a user-owned suppression is never overwritten by resume.
 * - Typed ports are feature-owned. Every produced port must be declared by the
 *   pinned FeatureDefinition, must be produced exactly once, and its kind must
 *   be accepted by both the OpDefinition and the FeatureDefinition. Consumers
 *   bind one concrete port and revision; a missing port, wrong kind or wrong
 *   revision fails closed and never falls back to a latest revision.
 * - A feature composes 1..N registered ops. OpResult provenance (op id, type,
 *   version, input/output digest) is computed by the executor; handlers cannot
 *   supply it. Entity created/modified/consumed buckets stay locally
 *   consistent, and per-entity provenance is derived from them.
 * - Dirty closure follows declared input edges only. Config change dirties the
 *   whole active history; a definition change dirties every row pinned to that
 *   interface. Unaffected committed rows may be carried forward explicitly; no
 *   ambient cache is ever read and `cacheReads` stays empty.
 * - Preview and commit build the same immutable plan and therefore the same
 *   plan digest. Preview writes nothing. Commit with a stale expected digest is
 *   rejected before execution with zero writes. Faults and partials are never
 *   valid outputs; a previous healthy output may be reported only as
 *   explicitly non-consumable last-healthy display data.
 * - Exactly one evaluator identity exists. Legacy/plan-gated/EDE-storage are
 *   request-surface labels only. An EDE adapter, if supplied, may store/notify
 *   artifacts but is never asked to execute, decide dirty closure or undo.
 * - Direct edits are direct history rows: they validate the standard
 *   `EditTools.startCommand` + `basicManipulationIpc`/`solidModelingIpc`
 *   channel and share the same ordered execution, ports and dirty closure.
 *
 * Deterministic: no clock, randomness, network, Node-only APIs, npm dependency
 * or kernel. Digests use the in-package canonical SHA-256 helper.
 */

import {
  type BodyKind,
  type EntityProvenance,
  FeatureContractError,
  type FeatureDefinition,
  type FeatureInstance,
  type FeatureVersionPin,
  type OpDefinition,
  type OpPartialDisposition,
  type OpReceipt,
  opRegistryKey,
  type OpResult,
  type OpStatus,
  type ParamValue,
  parseFeatureDefinition,
  parseFeatureInstance,
  parseOpDefinition,
  parseOpResult,
  type ProducedPort,
} from "./feature.js";
import { stableStringifyJson } from "./canonical-json.js";
import { sha256Hex } from "./sha256.js";
import {
  diagnostic,
  type QueryDiagnostic,
  type QueryPersistentRef,
  type SelectionInput,
} from "./query.js";
import { isRowId } from "./history-contract.js";

// =============================================================================
// Public constants and error type
// =============================================================================

/** The only evaluator identity in this reference model. */
export const FEATURE_EXECUTOR_EVALUATOR_ID = "ordered-history-evaluator@1";

/** Plan/result digest versions. Bump only with a contract review. */
export const FEATURE_EXECUTOR_PLAN_VERSION = "feature-history-plan/v1";
export const FEATURE_EXECUTOR_RESULT_VERSION = "feature-history-result/v1";

export const HISTORY_SURFACES = Object.freeze(["legacy", "plan-gated", "ede-storage"] as const);
export type HistorySurface = (typeof HISTORY_SURFACES)[number];

export const DIRECT_EDIT_CHANNEL = "EditTools.startCommand";
export const DIRECT_EDIT_IPCS = Object.freeze(["basicManipulationIpc", "solidModelingIpc"] as const);
export type DirectEditIpc = (typeof DIRECT_EDIT_IPCS)[number];

export type FeatureExecutorCode =
  // ordered history / graph validation
  | "history/invalid-row"
  | "history/duplicate-row"
  | "history/duplicate-feature"
  | "history/unknown-definition"
  | "history/invalid-definition"
  | "history/invalid-instance"
  | "history/trust-rejected"
  | "history/unknown-row"
  | "history/unknown-feature"
  | "history/unknown-interface"
  | "history/invalid-position"
  | "history/row-in-use"
  | "history/unknown-source-row"
  | "history/unknown-source-port"
  | "history/port-type-mismatch"
  | "history/self-reference"
  | "history/forward-reference"
  | "history/cycle"
  | "history/direct-edit-channel-bypass"
  | "history/invalid-direct-edit"
  | "history/invalid-changed-set"
  // execution / planning
  | "executor/empty-history"
  | "executor/unknown-op"
  | "executor/invalid-plan"
  | "executor/duplicate-op-id"
  | "executor/plan-error"
  | "executor/output-not-consumable"
  | "executor/unknown-output"
  | "executor/wrong-revision"
  | "executor/port-kind-mismatch"
  | "executor/undeclared-port"
  | "executor/duplicate-port-producer"
  | "executor/missing-output-port"
  | "executor/invalid-op-result"
  | "executor/op-handler-error"
  | "executor/unknown-entity"
  | "executor/duplicate-entity"
  | "executor/consumed-entity"
  | "executor/partial-not-valid"
  | "executor/fault"
  | "executor/downstream-blocked"
  | "executor/plan-mismatch"
  | "executor/unknown-surface"
  | "executor/ede-executor-role"
  | "executor/ede-error"
  | "executor/second-executor"
  | "executor/invalid-request";

/** Programmer/configuration error. History operations return structured results. */
export class FeatureExecutorError extends Error {
  public constructor(
    public readonly code: FeatureExecutorCode,
    public readonly path: string,
    message?: string,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = "FeatureExecutorError";
  }
}

// =============================================================================
// Generic helpers (platform-neutral; no Node crypto, no structuredClone)
// =============================================================================

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Boolean shape guard for already-typed parameters. A type predicate would
 * intersect the parameter with `Record<string, unknown>` and lose the declared
 * property types; this helper only validates the runtime shape.
 */
function isPlainObject(value: unknown): boolean {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === "string" && value.length > 0;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0;
}

function isPositiveInteger(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1;
}

/**
 * Copy an own JSON key without invoking the inherited `__proto__` setter. A
 * plain `result[key] = value` assignment drops an own `"__proto__"` key and
 * mutates the clone's prototype instead.
 */
function setOwnValue(target: Record<string, unknown>, key: string, value: unknown): void {
  Object.defineProperty(target, key, {
    value,
    enumerable: true,
    configurable: true,
    writable: true,
  });
}

/** Clone JSON-like data; drops `undefined` object values like canonical JSON. */
function cloneData<T>(value: T): T {
  if (value === null || typeof value !== "object") return value;
  if (Array.isArray(value)) {
    return value.map((item) => cloneData(item)) as unknown as T;
  }
  if (!isRecord(value)) return value;
  const result: Record<string, unknown> = {};
  for (const key of Object.keys(value)) {
    const item = value[key];
    if (item === undefined) continue;
    setOwnValue(result, key, cloneData(item));
  }
  return result as unknown as T;
}

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object") {
    for (const key of Object.keys(value)) {
      deepFreeze((value as Record<string, unknown>)[key]);
    }
    Object.freeze(value);
  }
  return value;
}

function contractErrorToCode(error: unknown): FeatureExecutorCode {
  if (error instanceof FeatureContractError && error.code === "feature/trust-rejected") {
    return "history/trust-rejected";
  }
  return "history/invalid-instance";
}

function errorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  return typeof error === "string" ? error : "unknown error";
}

function definitionKey(interfaceId: string, version: FeatureVersionPin): string {
  return `${interfaceId}@${version.paramsVersion}@${version.definitionVersion}`;
}

function refKey(ref: QueryPersistentRef): string {
  return stableStringifyJson(ref);
}

// =============================================================================
// Ordered history model
// =============================================================================

export interface HistoryInputBinding {
  /** Local input role; unique per row. Not a persisted identity. */
  inputId: string;
  sourceRowId: string;
  portId: string;
  expectedKind?: BodyKind;
  /**
   * Exact producer revision. When present it is enforced; when omitted the
   * consumer binds the revision produced in the same ordered evaluation.
   * There is never a latest-revision fallback.
   */
  expectedOutputRevision?: string;
}

export interface HistoryDirectEditRef {
  editKind: string;
  channel: string;
  ipc: string;
}

export type HistoryRowKind = "feature" | "direct-edit";

export interface HistoryRowInit {
  rowId: string;
  instance: FeatureInstance;
  kind?: HistoryRowKind;
  inputs?: readonly HistoryInputBinding[];
  directEdit?: HistoryDirectEditRef;
}

export interface HistoryRowSnapshot extends HistoryRowInit {
  kind: HistoryRowKind;
  inputs: HistoryInputBinding[];
  historyPosition: number;
}

interface MutableHistoryRow {
  rowId: string;
  kind: HistoryRowKind;
  instance: FeatureInstance;
  inputs: HistoryInputBinding[];
  directEdit?: HistoryDirectEditRef;
}

export type RowHistoryStatus = "active" | "suppressed" | "rollback-clipped";

export interface RowHistoryStatusEntry {
  status: RowHistoryStatus;
  cause?: "user" | "cascade";
}

export interface HistoryEdge {
  sourceRowId: string;
  sourcePortId: string;
  targetRowId: string;
  targetInputId: string;
  kind: BodyKind;
  sourceHistoryPosition: number;
  targetHistoryPosition: number;
}

export interface HistoryValidationResult {
  ok: boolean;
  code: FeatureExecutorCode | null;
  diagnostics: QueryDiagnostic[];
  order: string[];
  edges: HistoryEdge[];
}

export interface HistoryMutationResult {
  ok: boolean;
  code: FeatureExecutorCode | null;
  diagnostics: QueryDiagnostic[];
  writes: number;
  revision: number;
  order: string[];
  historyPositions: Record<string, number>;
  deletedRowIds?: string[];
  clippedRowIds?: string[];
  requestedPosition?: number;
  rowId?: string;
  historyPosition?: number;
  oldHistoryPosition?: number;
  newHistoryPosition?: number;
  statuses?: Record<string, RowHistoryStatusEntry>;
}

export interface DirtyChangeSet {
  /** Rows whose params or persisted instance state changed. */
  rowIds?: readonly string[];
  /** Feature instances whose params (or pinned definition use) changed. */
  featureIds?: readonly string[];
  /** Changed definition interfaces: every row pinned to one is dirty. */
  interfaceIds?: readonly string[];
  /** Config context change dirties the full active history and eval key. */
  configChanged?: boolean;
}

export interface DirtyClosure {
  ok: boolean;
  code: FeatureExecutorCode | null;
  changed: string[];
  dirty: string[];
  affected: string[];
  unaffected: string[];
  fullHistoryRecompute: boolean;
  /** Always empty: the closure reads declared graph edges only. */
  cacheReads: string[];
  order: string[];
  diagnostics: QueryDiagnostic[];
}

export interface OrderedHistoryModelOptions {
  definitions: readonly FeatureDefinition[];
  rows?: readonly HistoryRowInit[];
  /** Legacy/untrusted rows are stored without validation; evaluate fails closed. */
  untrusted?: boolean;
  workspaceId?: string;
}

export interface HistoryModelSnapshot {
  workspaceId: string;
  revision: number;
  rollbackCursor: number | null;
  userSuppressed: string[];
  rows: HistoryRowSnapshot[];
  statuses: Record<string, RowHistoryStatusEntry>;
}

interface HistoryValidationContext {
  definitions: Map<string, FeatureDefinition>;
  rows: MutableHistoryRow[];
}

function normalizeInputs(value: unknown): HistoryInputBinding[] | null {
  if (value === undefined) return [];
  if (!Array.isArray(value)) return null;
  const seen = new Set<string>();
  const result: HistoryInputBinding[] = [];
  for (const raw of value) {
    if (!isRecord(raw)) return null;
    if (!isNonEmptyString(raw.inputId) || !isNonEmptyString(raw.sourceRowId) || !isNonEmptyString(raw.portId)) {
      return null;
    }
    if (seen.has(raw.inputId)) return null;
    seen.add(raw.inputId);
    const input: HistoryInputBinding = {
      inputId: raw.inputId,
      sourceRowId: raw.sourceRowId,
      portId: raw.portId,
    };
    if (raw.expectedKind !== undefined) {
      if (!isNonEmptyString(raw.expectedKind)) return null;
      input.expectedKind = raw.expectedKind as BodyKind;
    }
    if (raw.expectedOutputRevision !== undefined) {
      if (!isNonEmptyString(raw.expectedOutputRevision)) return null;
      input.expectedOutputRevision = raw.expectedOutputRevision;
    }
    result.push(input);
  }
  return result;
}

function normalizeDirectEdit(value: unknown): HistoryDirectEditRef | undefined | null {
  if (value === undefined) return undefined;
  if (!isRecord(value)) return null;
  if (!isNonEmptyString(value.editKind) || !isNonEmptyString(value.channel) || !isNonEmptyString(value.ipc)) {
    return null;
  }
  return { editKind: value.editKind, channel: value.channel, ipc: value.ipc };
}

function normalizeRow(raw: unknown): MutableHistoryRow | null {
  if (!isRecord(raw)) return null;
  if (!isRowId(raw.rowId)) return null;
  if (!isRecord(raw.instance)) return null;
  const kind = raw.kind === undefined ? "feature" : raw.kind;
  if (kind !== "feature" && kind !== "direct-edit") return null;
  const inputs = normalizeInputs(raw.inputs);
  if (inputs === null) return null;
  const directEdit = normalizeDirectEdit(raw.directEdit);
  if (directEdit === null) return null;
  const row: MutableHistoryRow = {
    rowId: raw.rowId,
    kind,
    instance: cloneData(raw.instance) as unknown as FeatureInstance,
    inputs,
  };
  if (directEdit !== undefined) row.directEdit = directEdit;
  return row;
}

function findCycle(rows: readonly MutableHistoryRow[]): string[] | null {
  const index = new Map<string, number>();
  for (const [position, row] of rows.entries()) index.set(row.rowId, position);
  const colors = new Map<string, 0 | 1 | 2>();
  const stack: string[] = [];
  let found: string[] | null = null;

  const visit = (rowId: string): void => {
    if (found !== null) return;
    colors.set(rowId, 1);
    stack.push(rowId);
    const row = rows[index.get(rowId) ?? -1];
    for (const input of row?.inputs ?? []) {
      if (!index.has(input.sourceRowId)) continue;
      const color = colors.get(input.sourceRowId) ?? 0;
      if (color === 1) {
        const start = stack.indexOf(input.sourceRowId);
        found = [...stack.slice(start), input.sourceRowId];
        return;
      }
      if (color === 0) {
        visit(input.sourceRowId);
        if (found !== null) return;
      }
    }
    stack.pop();
    colors.set(rowId, 2);
  };

  for (const row of rows) {
    if (found !== null) break;
    if ((colors.get(row.rowId) ?? 0) === 0) visit(row.rowId);
  }
  return found;
}

function historyPositions(rows: readonly MutableHistoryRow[]): Record<string, number> {
  const positions: Record<string, number> = {};
  for (const [index, row] of rows.entries()) {
    setOwnValue(positions, row.rowId, index + 1);
  }
  return positions;
}

/**
 * Validate an ordered row list. Cycle detection runs first (legacy/untrusted
 * documents), then structural IDs, definition/instance reconciliation,
 * direct-edit channel, input producer existence, typed ports and direction.
 */
function validateHistory(context: HistoryValidationContext): HistoryValidationResult {
  const { definitions, rows } = context;
  const diagnostics: QueryDiagnostic[] = [];
  const order = rows.map((row) => row.rowId);
  const edges: HistoryEdge[] = [];
  const fail = (code: FeatureExecutorCode): HistoryValidationResult => ({
    ok: false,
    code,
    diagnostics,
    order,
    edges,
  });

  // 1) Structural row identity.
  const seenRowIds = new Set<string>();
  const seenFeatureIds = new Set<string>();
  for (const [index, row] of rows.entries()) {
    const path = `rows[${index}]`;
    if (!isRowId(row.rowId)) {
      diagnostics.push(
        diagnostic(
          "history/invalid-row",
          "rowId must be an opaque, non-numeric identity without prototype-reserved names",
          `${path}.rowId`,
        ),
      );
      continue;
    }
    if (seenRowIds.has(row.rowId)) {
      diagnostics.push(diagnostic("history/duplicate-row", `Duplicate rowId ${row.rowId}`, `${path}.rowId`));
    }
    seenRowIds.add(row.rowId);
    if (!isRecord(row.instance) || !isNonEmptyString(row.instance.featureId)) {
      diagnostics.push(diagnostic("history/invalid-row", "instance.featureId is required", `${path}.instance.featureId`));
      continue;
    }
    if (seenFeatureIds.has(row.instance.featureId)) {
      diagnostics.push(
        diagnostic("history/duplicate-feature", `Duplicate featureId ${row.instance.featureId}`, `${path}.instance.featureId`),
      );
    }
    seenFeatureIds.add(row.instance.featureId);
  }
  if (diagnostics.length > 0) return fail(diagnostics[0].code as FeatureExecutorCode);

  // 2) Self references are a distinct, always-illegal edge; report them before
  // the generic cycle scan so callers get the more precise fail-closed code.
  for (const [index, row] of rows.entries()) {
    if (row.inputs.some((entry) => entry.sourceRowId === row.rowId)) {
      diagnostics.push(
        diagnostic("history/self-reference", "A row cannot consume its own output", `rows[${index}].inputs`),
      );
    }
  }
  if (diagnostics.length > 0) return fail("history/self-reference");

  // 3) Cycle detection before dependency/type checks.
  const cycle = findCycle(rows);
  if (cycle !== null) {
    diagnostics.push(diagnostic("history/cycle", `Dependency cycle: ${cycle.join(" -> ")}`, "rows", { chain: cycle }));
    return fail("history/cycle");
  }

  // 4) Definitions, instances, direct-edit channel.
  for (const [index, row] of rows.entries()) {
    const path = `rows[${index}]`;
    let definition: FeatureDefinition | undefined;
    if (!isRecord(row.instance.version)) {
      diagnostics.push(diagnostic("history/invalid-instance", "instance.version is required", `${path}.instance.version`));
    } else {
      const key = definitionKey(row.instance.interfaceId, row.instance.version);
      definition = definitions.get(key);
    }
    if (definition === undefined) {
      diagnostics.push(
        diagnostic(
          "history/unknown-definition",
          `No pinned definition for ${row.instance.interfaceId}`,
          `${path}.instance`,
          {
            interfaceId: row.instance.interfaceId,
            ...(isRecord(row.instance.version) ? { version: cloneData(row.instance.version) } : {}),
          },
        ),
      );
    } else {
      try {
        parseFeatureInstance(row.instance, definition);
      } catch (error) {
        diagnostics.push(
          diagnostic(
            contractErrorToCode(error),
            errorMessage(error),
            `${path}.instance`,
            error instanceof FeatureContractError ? { contractCode: error.code, path: error.path } : undefined,
          ),
        );
      }
    }

    if (row.kind === "direct-edit") {
      if (row.directEdit === undefined) {
        diagnostics.push(
          diagnostic("history/invalid-direct-edit", "Direct-edit rows require a directEdit record", `${path}.directEdit`),
        );
      } else {
        if (!isNonEmptyString(row.directEdit.editKind)) {
          diagnostics.push(
            diagnostic("history/invalid-direct-edit", "editKind is required", `${path}.directEdit.editKind`),
          );
        }
        if (row.directEdit.channel !== DIRECT_EDIT_CHANNEL) {
          diagnostics.push(
            diagnostic(
              "history/direct-edit-channel-bypass",
              `Direct edit must enter through ${DIRECT_EDIT_CHANNEL}`,
              `${path}.directEdit.channel`,
              { expectedChannel: DIRECT_EDIT_CHANNEL, actualChannel: row.directEdit.channel },
            ),
          );
        }
        if (!(DIRECT_EDIT_IPCS as readonly string[]).includes(row.directEdit.ipc)) {
          diagnostics.push(
            diagnostic(
              "history/direct-edit-channel-bypass",
              "Direct edit must use a standard manipulation IPC",
              `${path}.directEdit.ipc`,
              { allowedIpc: [...DIRECT_EDIT_IPCS], actualIpc: row.directEdit.ipc },
            ),
          );
        }
      }
    } else if (row.directEdit !== undefined) {
      diagnostics.push(
        diagnostic("history/invalid-direct-edit", "Parametric feature rows must not carry directEdit", `${path}.directEdit`),
      );
    }
  }
  if (diagnostics.length > 0) return fail(diagnostics[0].code as FeatureExecutorCode);

  // 5) Dependency edges and typed ports.
  const rowIndex = new Map<string, number>();
  for (const [position, row] of rows.entries()) rowIndex.set(row.rowId, position);

  for (const [targetIndex, row] of rows.entries()) {
    for (const input of row.inputs) {
      const path = `rows[${targetIndex}].inputs.${input.inputId}`;
      const sourceIndex = rowIndex.get(input.sourceRowId);
      if (sourceIndex === undefined) {
        diagnostics.push(
          diagnostic("history/unknown-source-row", `Unknown source row ${input.sourceRowId}`, path, {
            sourceRowId: input.sourceRowId,
          }),
        );
        continue;
      }
      if (input.sourceRowId === row.rowId) {
        diagnostics.push(diagnostic("history/self-reference", "A row cannot consume its own output", path));
        continue;
      }
      const sourceRow = rows[sourceIndex];
      const sourceDefinition = definitions.get(
        definitionKey(sourceRow.instance.interfaceId, sourceRow.instance.version),
      );
      const port = sourceDefinition?.outputSpecs.find((entry) => entry.portId === input.portId);
      if (port === undefined) {
        diagnostics.push(
          diagnostic(
            "history/unknown-source-port",
            `Source ${input.sourceRowId} has no output port ${input.portId}`,
            path,
            { sourceRowId: input.sourceRowId, portId: input.portId },
          ),
        );
        continue;
      }
      if (input.expectedKind !== undefined && input.expectedKind !== port.kind) {
        diagnostics.push(
          diagnostic("history/port-type-mismatch", "Consumer expects a different typed port", path, {
            sourceRowId: input.sourceRowId,
            portId: input.portId,
            expectedKind: input.expectedKind,
            actualKind: port.kind,
          }),
        );
        continue;
      }
      if (sourceIndex >= targetIndex) {
        diagnostics.push(
          diagnostic(
            "history/forward-reference",
            "Dependency source must precede its consumer in history order",
            path,
            {
              sourceRowId: input.sourceRowId,
              sourceHistoryPosition: sourceIndex + 1,
              targetHistoryPosition: targetIndex + 1,
            },
          ),
        );
        continue;
      }
      edges.push({
        sourceRowId: input.sourceRowId,
        sourcePortId: input.portId,
        targetRowId: row.rowId,
        targetInputId: input.inputId,
        kind: port.kind,
        sourceHistoryPosition: sourceIndex + 1,
        targetHistoryPosition: targetIndex + 1,
      });
    }
  }
  if (diagnostics.length > 0) return fail(diagnostics[0].code as FeatureExecutorCode);

  return { ok: true, code: null, diagnostics: [], order, edges };
}

/**
 * In-memory ordered history with explicit insert/delete/reorder/rollback/
 * suppression validation. Every mutating operation is all-or-nothing and
 * reports `writes: 0` on rejection.
 */
export class OrderedHistoryModel {
  public readonly workspaceId: string;

  private readonly _definitions: Map<string, FeatureDefinition>;
  private _rows: MutableHistoryRow[];
  private readonly _userSuppressed = new Set<string>();
  private _rollbackCursor: number | null = null;
  private _revisionValue = 1;

  public constructor(options: OrderedHistoryModelOptions) {
    if (!isPlainObject(options) || !Array.isArray(options.definitions)) {
      throw new FeatureExecutorError("history/invalid-definition", "options.definitions");
    }
    this.workspaceId = isNonEmptyString(options.workspaceId) ? options.workspaceId : "workspace-history";
    this._definitions = new Map<string, FeatureDefinition>();
    for (const [index, definition] of options.definitions.entries()) {
      let parsed: FeatureDefinition;
      try {
        parsed = parseFeatureDefinition(definition);
      } catch (error) {
        throw new FeatureExecutorError(
          "history/invalid-definition",
          `definitions[${index}]`,
          errorMessage(error),
        );
      }
      const key = definitionKey(parsed.interfaceId, parsed.version);
      if (this._definitions.has(key)) {
        throw new FeatureExecutorError(
          "history/invalid-definition",
          `definitions[${index}]`,
          `Duplicate definition ${key}`,
        );
      }
      this._definitions.set(key, parsed);
    }

    this._rows = [];
    for (const [index, raw] of (options.rows ?? []).entries()) {
      const row = normalizeRow(raw);
      if (row === null) {
        throw new FeatureExecutorError("history/invalid-row", `rows[${index}]`);
      }
      this._rows.push(row);
    }
    this.refreshHistoryPositions();

    if (options.rows !== undefined && options.untrusted !== true) {
      const validation = this.validate();
      if (!validation.ok) {
        throw new FeatureExecutorError(
          validation.code ?? "history/invalid-row",
          "rows",
          validation.diagnostics.map((entry) => entry.code).join(", "),
        );
      }
    }
  }

  public get revision(): number {
    return this._revisionValue;
  }

  public definitionOf(interfaceId: string, version: FeatureVersionPin): FeatureDefinition | null {
    return this._definitions.get(definitionKey(interfaceId, version)) ?? null;
  }

  public order(): string[] {
    return this._rows.map((row) => row.rowId);
  }

  public historyPositionOf(rowId: string): number | null {
    const index = this._rows.findIndex((row) => row.rowId === rowId);
    return index < 0 ? null : index + 1;
  }

  public rowsSnapshot(): HistoryRowSnapshot[] {
    return this._rows.map((row, index) => {
      const instance = cloneData(row.instance);
      instance.historyPosition = index + 1;
      const snapshot: HistoryRowSnapshot = {
        rowId: row.rowId,
        kind: row.kind,
        instance,
        inputs: cloneData(row.inputs),
        historyPosition: index + 1,
      };
      if (row.directEdit !== undefined) snapshot.directEdit = cloneData(row.directEdit);
      return snapshot;
    });
  }

  public row(rowId: string): HistoryRowSnapshot | null {
    return this.rowsSnapshot().find((entry) => entry.rowId === rowId) ?? null;
  }

  public snapshot(): HistoryModelSnapshot {
    return {
      workspaceId: this.workspaceId,
      revision: this._revisionValue,
      rollbackCursor: this._rollbackCursor,
      userSuppressed: [...this._userSuppressed],
      rows: this.rowsSnapshot(),
      statuses: this.rowStatuses(),
    };
  }

  public validate(): HistoryValidationResult {
    return validateHistory({ definitions: this._definitions, rows: this._rows });
  }

  /**
   * Effective status in priority order: rollback-clipped > suppressed >
   * faulted (fault state is owned by the evaluator) > active. Suppression
   * cascades only through declared consumers, in history order.
   */
  public rowStatuses(): Record<string, RowHistoryStatusEntry> {
    const result: Record<string, RowHistoryStatusEntry> = {};
    for (const [index, row] of this._rows.entries()) {
      if (this._rollbackCursor !== null && index >= this._rollbackCursor) {
        setOwnValue(result, row.rowId, { status: "rollback-clipped" });
        continue;
      }
      if (this._userSuppressed.has(row.rowId)) {
        setOwnValue(result, row.rowId, { status: "suppressed", cause: "user" });
        continue;
      }
      const cascade = row.inputs.some((input) => {
        const source = result[input.sourceRowId];
        return source !== undefined && source.status === "suppressed";
      });
      setOwnValue(
        result,
        row.rowId,
        cascade ? { status: "suppressed", cause: "cascade" } : { status: "active" },
      );
    }
    return result;
  }

  public insert(row: HistoryRowInit, position = this._rows.length + 1): HistoryMutationResult {
    if (!isPositiveInteger(position) || position > this._rows.length + 1) {
      return this.mutationFailure("history/invalid-position", `position ${String(position)}`, {
        requestedPosition: position,
        rowId: isRecord(row) ? row.rowId : undefined,
      });
    }
    const normalized = normalizeRow(row);
    if (normalized === null) {
      return this.mutationFailure("history/invalid-row", "row");
    }
    if (this._rows.some((entry) => entry.rowId === normalized.rowId)) {
      return this.mutationFailure("history/duplicate-row", normalized.rowId, { rowId: normalized.rowId });
    }
    if (this._rows.some((entry) => entry.instance.featureId === normalized.instance.featureId)) {
      return this.mutationFailure("history/duplicate-feature", normalized.rowId, { rowId: normalized.rowId });
    }
    const candidate = [...this._rows];
    candidate.splice(position - 1, 0, normalized);
    const validation = validateHistory({ definitions: this._definitions, rows: candidate });
    if (!validation.ok) {
      return {
        ok: false,
        code: validation.code,
        diagnostics: validation.diagnostics,
        writes: 0,
        revision: this._revisionValue,
        order: this.order(),
        historyPositions: historyPositions(this._rows),
        rowId: normalized.rowId,
        requestedPosition: position,
      };
    }
    this._rows = candidate;
    this._revisionValue += 1;
    this.refreshHistoryPositions();
    return {
      ok: true,
      code: null,
      diagnostics: [],
      writes: 1,
      revision: this._revisionValue,
      order: this.order(),
      historyPositions: historyPositions(this._rows),
      rowId: normalized.rowId,
      historyPosition: this.historyPositionOf(normalized.rowId) ?? undefined,
      requestedPosition: position,
    };
  }

  public append(row: HistoryRowInit): HistoryMutationResult {
    return this.insert(row, this._rows.length + 1);
  }

  public deleteRow(
    rowId: string,
    options: { cascade?: "reject" | "delete-consumers" } = {},
  ): HistoryMutationResult {
    const index = this._rows.findIndex((row) => row.rowId === rowId);
    if (index < 0) {
      return this.mutationFailure("history/unknown-row", rowId, { rowId });
    }
    const cascade = options.cascade ?? "reject";

    const consumerIds = new Set<string>();
    const queue = [rowId];
    while (queue.length > 0) {
      const current = queue.shift();
      for (const row of this._rows) {
        if (consumerIds.has(row.rowId) || row.rowId === rowId) continue;
        if (row.inputs.some((input) => input.sourceRowId === current)) {
          consumerIds.add(row.rowId);
          queue.push(row.rowId);
        }
      }
    }

    if (consumerIds.size > 0 && cascade === "reject") {
      const failure = this.mutationFailure("history/row-in-use", rowId, { rowId });
      failure.diagnostics = [
        diagnostic("history/row-in-use", `Row ${rowId} is still consumed by other rows`, rowId, {
          consumers: [...consumerIds],
        }),
      ];
      return failure;
    }

    const deleted = new Set<string>([rowId]);
    if (cascade === "delete-consumers") {
      for (const id of consumerIds) deleted.add(id);
    }
    const deletedRowIds = this._rows.filter((row) => deleted.has(row.rowId)).map((row) => row.rowId);
    this._rows = this._rows.filter((row) => !deleted.has(row.rowId));
    for (const id of deleted) this._userSuppressed.delete(id);
    if (this._rollbackCursor !== null && this._rollbackCursor > this._rows.length) {
      this._rollbackCursor = this._rows.length;
    }
    this._revisionValue += 1;
    this.refreshHistoryPositions();
    return {
      ok: true,
      code: null,
      diagnostics: [],
      writes: 1,
      revision: this._revisionValue,
      order: this.order(),
      historyPositions: historyPositions(this._rows),
      deletedRowIds,
      rowId,
    };
  }

  public reorderRow(rowId: string, newPosition: number): HistoryMutationResult {
    const currentIndex = this._rows.findIndex((row) => row.rowId === rowId);
    if (currentIndex < 0) {
      return this.mutationFailure("history/unknown-row", rowId, { rowId });
    }
    if (!isPositiveInteger(newPosition) || newPosition > this._rows.length) {
      return this.mutationFailure("history/invalid-position", `${String(newPosition)}`, {
        rowId,
        requestedPosition: newPosition,
      });
    }
    if (newPosition === currentIndex + 1) {
      return {
        ok: true,
        code: null,
        diagnostics: [],
        writes: 0,
        revision: this._revisionValue,
        order: this.order(),
        historyPositions: historyPositions(this._rows),
        rowId,
        oldHistoryPosition: currentIndex + 1,
        newHistoryPosition: newPosition,
      };
    }
    const candidate = [...this._rows];
    const [moved] = candidate.splice(currentIndex, 1);
    candidate.splice(newPosition - 1, 0, moved);
    const validation = validateHistory({ definitions: this._definitions, rows: candidate });
    if (!validation.ok) {
      return {
        ok: false,
        code: validation.code,
        diagnostics: validation.diagnostics,
        writes: 0,
        revision: this._revisionValue,
        order: this.order(),
        historyPositions: historyPositions(this._rows),
        rowId,
        requestedPosition: newPosition,
      };
    }
    this._rows = candidate;
    this._revisionValue += 1;
    this.refreshHistoryPositions();
    return {
      ok: true,
      code: null,
      diagnostics: [],
      writes: 1,
      revision: this._revisionValue,
      order: this.order(),
      historyPositions: historyPositions(this._rows),
      rowId,
      oldHistoryPosition: currentIndex + 1,
      newHistoryPosition: this.historyPositionOf(rowId) ?? undefined,
    };
  }

  /**
   * Set the rollback boundary (prefix length). `0` clips the whole history,
   * `rows.length` includes everything, `null` clears the cursor. Clipped rows
   * keep their params and identities; only their outputs stop being current.
   */
  public setRollbackCursor(position: number | null): HistoryMutationResult {
    if (position !== null && (!isNonNegativeInteger(position) || position > this._rows.length)) {
      return this.mutationFailure("history/invalid-position", `${String(position)}`, {
        requestedPosition: position ?? undefined,
      });
    }
    if (position === this._rollbackCursor) {
      return {
        ok: true,
        code: null,
        diagnostics: [],
        writes: 0,
        revision: this._revisionValue,
        order: this.order(),
        historyPositions: historyPositions(this._rows),
      };
    }
    this._rollbackCursor = position;
    this._revisionValue += 1;
    const clipped =
      position === null ? [] : this._rows.slice(position).map((row) => row.rowId);
    return {
      ok: true,
      code: null,
      diagnostics: [],
      writes: 1,
      revision: this._revisionValue,
      order: this.order(),
      historyPositions: historyPositions(this._rows),
      clippedRowIds: clipped,
      requestedPosition: position ?? undefined,
      statuses: this.rowStatuses(),
    };
  }

  public setSuppressed(rowId: string, suppressed: boolean): HistoryMutationResult {
    const row = this._rows.find((entry) => entry.rowId === rowId);
    if (row === undefined) {
      return this.mutationFailure("history/unknown-row", rowId, { rowId });
    }
    const currentlySuppressed = this._userSuppressed.has(rowId);
    if (currentlySuppressed === suppressed) {
      return {
        ok: true,
        code: null,
        diagnostics: [],
        writes: 0,
        revision: this._revisionValue,
        order: this.order(),
        historyPositions: historyPositions(this._rows),
        rowId,
        statuses: this.rowStatuses(),
      };
    }
    if (suppressed) this._userSuppressed.add(rowId);
    else this._userSuppressed.delete(rowId);
    this._revisionValue += 1;
    return {
      ok: true,
      code: null,
      diagnostics: [],
      writes: 1,
      revision: this._revisionValue,
      order: this.order(),
      historyPositions: historyPositions(this._rows),
      rowId,
      statuses: this.rowStatuses(),
    };
  }

  /**
   * Dirty closure over declared consumers. Depends only on the ordered history
   * graph: no ambient cache or "latest output" lookup is consulted.
   */
  public computeDirtyClosure(changed: DirtyChangeSet): DirtyClosure {
    const empty = (code: FeatureExecutorCode, errors: QueryDiagnostic[]): DirtyClosure => ({
      ok: false,
      code,
      changed: [],
      dirty: [],
      affected: [],
      unaffected: this.order(),
      fullHistoryRecompute: false,
      cacheReads: [],
      order: this.order(),
      diagnostics: errors,
    });

    if (!isRecord(changed)) {
      return empty("history/invalid-changed-set", [
        diagnostic("history/invalid-changed-set", "changed must be an object", "changed"),
      ]);
    }
    const hasConfigChange = changed.configChanged === true;
    const rowSelectors = changed.rowIds ?? [];
    const featureSelectors = changed.featureIds ?? [];
    const interfaceSelectors = changed.interfaceIds ?? [];
    if (
      !Array.isArray(rowSelectors) ||
      !Array.isArray(featureSelectors) ||
      !Array.isArray(interfaceSelectors)
    ) {
      return empty("history/invalid-changed-set", [
        diagnostic("history/invalid-changed-set", "selector lists must be arrays", "changed"),
      ]);
    }
    if (rowSelectors.length === 0 && featureSelectors.length === 0 && interfaceSelectors.length === 0 && !hasConfigChange) {
      return empty("history/invalid-changed-set", [
        diagnostic("history/invalid-changed-set", "At least one change selector is required", "changed"),
      ]);
    }

    const validation = this.validate();
    if (!validation.ok) {
      return empty(validation.code ?? "history/invalid-row", validation.diagnostics);
    }

    const rowIds = new Set(this._rows.map((row) => row.rowId));
    const changedIds = new Set<string>();
    const diagnostics: QueryDiagnostic[] = [];

    for (const [index, rowId] of rowSelectors.entries()) {
      if (!isNonEmptyString(rowId) || !rowIds.has(rowId)) {
        diagnostics.push(
          diagnostic("history/unknown-row", `Unknown changed row ${String(rowId)}`, `changed.rowIds[${index}]`),
        );
      } else {
        changedIds.add(rowId);
      }
    }
    for (const [index, featureId] of featureSelectors.entries()) {
      const row = isNonEmptyString(featureId)
        ? this._rows.find((entry) => entry.instance.featureId === featureId)
        : undefined;
      if (row === undefined) {
        diagnostics.push(
          diagnostic(
            "history/unknown-feature",
            `Unknown changed feature ${String(featureId)}`,
            `changed.featureIds[${index}]`,
          ),
        );
      } else {
        changedIds.add(row.rowId);
      }
    }
    for (const [index, interfaceId] of interfaceSelectors.entries()) {
      const matches = isNonEmptyString(interfaceId)
        ? this._rows.filter((entry) => entry.instance.interfaceId === interfaceId)
        : [];
      if (matches.length === 0) {
        diagnostics.push(
          diagnostic(
            "history/unknown-interface",
            `Unknown changed interface ${String(interfaceId)}`,
            `changed.interfaceIds[${index}]`,
          ),
        );
      }
      for (const row of matches) changedIds.add(row.rowId);
    }
    if (hasConfigChange) {
      for (const row of this._rows) changedIds.add(row.rowId);
    }
    if (diagnostics.length > 0) {
      return empty(diagnostics[0].code as FeatureExecutorCode, diagnostics);
    }

    const consumers = new Map<string, string[]>();
    for (const row of this._rows) consumers.set(row.rowId, []);
    for (const row of this._rows) {
      for (const input of row.inputs) {
        consumers.get(input.sourceRowId)?.push(row.rowId);
      }
    }

    const visited = new Set(changedIds);
    const queue = [...changedIds];
    while (queue.length > 0) {
      const current = queue.shift();
      for (const consumer of consumers.get(current) ?? []) {
        if (visited.has(consumer)) continue;
        visited.add(consumer);
        queue.push(consumer);
      }
    }

    const position = (rowId: string): number => this.historyPositionOf(rowId) ?? Number.MAX_SAFE_INTEGER;
    const byPosition = (left: string, right: string): number => position(left) - position(right);
    const changedList = [...changedIds].sort(byPosition);
    const affected = [...visited].sort(byPosition);
    const changedSet = new Set(changedIds);
    const dirty = affected.filter((id) => !changedSet.has(id));

    return {
      ok: true,
      code: null,
      changed: changedList,
      dirty,
      affected,
      unaffected: this._rows.map((row) => row.rowId).filter((id) => !visited.has(id)),
      fullHistoryRecompute: affected.length === this._rows.length,
      cacheReads: [],
      order: this.order(),
      diagnostics: [],
    };
  }

  private refreshHistoryPositions(): void {
    for (const [index, row] of this._rows.entries()) {
      row.instance.historyPosition = index + 1;
    }
  }

  private mutationFailure(
    code: FeatureExecutorCode,
    path: string,
    extra: {
      rowId?: string;
      requestedPosition?: number;
      deletedRowIds?: string[];
      clippedRowIds?: string[];
    } = {},
  ): HistoryMutationResult {
    return {
      ok: false,
      code,
      diagnostics: [diagnostic(code, undefined, path)],
      writes: 0,
      revision: this._revisionValue,
      order: this.order(),
      historyPositions: historyPositions(this._rows),
      ...(extra.rowId === undefined ? {} : { rowId: extra.rowId }),
      ...(extra.requestedPosition === undefined ? {} : { requestedPosition: extra.requestedPosition }),
      ...(extra.deletedRowIds === undefined ? {} : { deletedRowIds: extra.deletedRowIds }),
      ...(extra.clippedRowIds === undefined ? {} : { clippedRowIds: extra.clippedRowIds }),
    };
  }
}

// =============================================================================
// Execution plan
// =============================================================================

export interface PlannedOp {
  /** Unique logical op id inside one plan; never a public RPC opIid. */
  opId: string;
  opType: string;
  opVersion: number;
  args: Record<string, ParamValue>;
  /** Explicit savepoint commit for a partial result (still never valid). */
  commitPartial?: boolean;
}

export interface PlannedFeatureRow {
  rowId: string;
  featureId: string;
  historyPosition: number;
  kind: HistoryRowKind;
  status: RowHistoryStatus;
  statusCause?: "user" | "cascade";
  execution: "evaluate" | "carry-forward" | "skip";
  interfaceId: string;
  version: FeatureVersionPin;
  params: Record<string, ParamValue>;
  queries: Record<string, SelectionInput>;
  inputs: HistoryInputBinding[];
  outputSpecs: FeatureDefinition["outputSpecs"];
  ops: PlannedOp[];
  directEdit?: HistoryDirectEditRef;
  carriedOutputs?: EvaluatedOutputRef[];
}

export interface FeatureEvaluationPlan {
  planVersion: typeof FEATURE_EXECUTOR_PLAN_VERSION;
  evaluatorId: string;
  workspaceId: string;
  configContextId: string;
  rows: PlannedFeatureRow[];
}

export interface FeatureOpPlanningContext {
  rowId: string;
  featureId: string;
  historyPosition: number;
  kind: HistoryRowKind;
  instance: FeatureInstance;
  definition: FeatureDefinition;
  inputs: readonly HistoryInputBinding[];
  configContextId: string;
  directEdit?: HistoryDirectEditRef;
}

/** Pure feature -> 1..N op planner. It may read declared inputs only. */
export type FeatureOpPlanner = (context: FeatureOpPlanningContext) => readonly PlannedOp[];

// =============================================================================
// Synthetic op execution
// =============================================================================

export interface SyntheticProducedPort {
  portId: string;
  bodySetId?: string;
  /** Optional; when present it must match the FeatureDefinition port kind. */
  kind?: string;
  /** Ignored by execution; the executor assigns the canonical revision. */
  outputRevision?: string;
  /** Synthetic body count checked against the port bodySet min/max when set. */
  bodySetCount?: number;
}

export interface SyntheticOpRawResult {
  status?: OpStatus;
  created?: QueryPersistentRef[];
  modified?: QueryPersistentRef[];
  consumed?: QueryPersistentRef[];
  producedPorts?: SyntheticProducedPort[];
  receipts?: OpReceipt[];
  diagnostics?: QueryDiagnostic[];
  partialDisposition?: OpPartialDisposition;
  /** Synthetic per-port content used only for content-addressed revisions. */
  portContents?: Record<string, ParamValue>;
}

export interface SyntheticOpInputSnapshot {
  inputId: string;
  sourceRowId: string;
  portId: string;
  outputRevision: string;
  kind: BodyKind;
  content: Record<string, ParamValue> | null;
}

export interface SyntheticOpExecutionContext {
  evaluatorId: string;
  opId: string;
  featureId: string;
  rowId: string;
  historyPosition: number;
  configContextId: string;
  args: Record<string, ParamValue>;
  inputs: readonly SyntheticOpInputSnapshot[];
  priorResults: readonly OpResult[];
  directEdit?: HistoryDirectEditRef;
}

export type SyntheticOpHandler = (context: SyntheticOpExecutionContext) => SyntheticOpRawResult;

export interface SyntheticOpEntry {
  definition: OpDefinition;
  handler: SyntheticOpHandler;
}

export interface EdeStorageAdapterLike {
  store?: (manifest: Record<string, unknown>) => unknown;
  notify?: (event: Record<string, unknown>) => unknown;
  /** Deliberately never invoked; EDE is not an executor. */
  execute?: (...args: unknown[]) => unknown;
}

// =============================================================================
// Evaluation results
// =============================================================================

export interface EvaluatedOutputRef {
  featureId: string;
  rowId: string;
  portId: string;
  outputRevision: string;
  kind: BodyKind;
  bodySetId?: string;
  bodySetCount?: number;
  contentHash: string;
  /** Synthetic output content; display/consumption only, never a fact source. */
  content?: Record<string, ParamValue>;
}

export interface ConsumedInputBinding {
  inputId: string;
  sourceRowId: string;
  portId: string;
  outputRevision: string;
  kind: BodyKind;
}

export interface LastHealthyOutputs {
  featureId: string;
  outputs: EvaluatedOutputRef[];
  consumableAsCurrent: false;
}

export interface FeatureRowFault {
  rowId: string;
  featureId: string;
  status: "faulted" | "partial" | "blocked";
  code: FeatureExecutorCode;
  failedRevision: number;
  diagnostics: QueryDiagnostic[];
  lastHealthy?: LastHealthyOutputs;
  releaseBlocked: true;
}

export type EvaluatedRowStatus =
  | "done"
  | "carried-forward"
  | "partial"
  | "faulted"
  | "blocked"
  | "suppressed"
  | "rollback-clipped";

export interface EvaluatedFeatureRow {
  rowId: string;
  featureId: string;
  historyPosition: number;
  kind: HistoryRowKind;
  status: EvaluatedRowStatus;
  cause?: "user" | "cascade";
  reused: boolean;
  ops: OpResult[];
  outputs: EvaluatedOutputRef[];
  boundInputs: ConsumedInputBinding[];
  entityProvenance: EntityProvenance[];
  diagnostics: QueryDiagnostic[];
  lastHealthy?: LastHealthyOutputs;
}

export interface FeatureEvaluationRequest {
  configContextId?: string;
  changed?: DirtyChangeSet;
  surface?: HistorySurface;
  executeWith?: "evaluator" | "ede";
  /** Commit-only parity guard; a mismatch fails before execution. */
  expectedPlanDigest?: string;
}

export interface FeatureEvaluationResult {
  ok: boolean;
  evaluatorId: string;
  mode: "preview" | "commit";
  surface: HistorySurface;
  code: FeatureExecutorCode | null;
  diagnostics: QueryDiagnostic[];
  planDigest: string | null;
  resultDigest: string | null;
  plan: FeatureEvaluationPlan | null;
  rows: EvaluatedFeatureRow[];
  order: string[];
  dirty: DirtyClosure | null;
  writes: number;
  documentRevision: number;
  declaredReads: string[];
  /** Always empty: no hidden/ambient cache read exists. */
  cacheReads: string[];
  faults: FeatureRowFault[];
  ede: { stored: boolean; notified: boolean };
  expectedPlanDigest?: string;
}

export interface OrderedHistoryEvaluatorOptions {
  ops: readonly SyntheticOpEntry[];
  planner: FeatureOpPlanner;
  ede?: EdeStorageAdapterLike | null;
  configContextId?: string;
}

interface RevisionState {
  portRevisions: Map<string, string>;
  portContentHashes: Map<string, string>;
  incrementCounters: Map<string, number>;
}

interface InternalExecution {
  result: FeatureEvaluationResult;
  revisionState: RevisionState;
}

interface ResolvedInput {
  binding: HistoryInputBinding;
  output: EvaluatedOutputRef;
}

interface BuildPlanOutcome {
  ok: boolean;
  plan?: FeatureEvaluationPlan | null;
  planDigest?: string | null;
  dirty?: DirtyClosure | null;
  code?: FeatureExecutorCode | null;
  diagnostics?: QueryDiagnostic[];
}

interface OutputValidationOutcome {
  ok: boolean;
  code?: FeatureExecutorCode;
  diagnostics: QueryDiagnostic[];
  outputs?: EvaluatedOutputRef[];
  finalizedOps?: OpResult[];
  entityProvenance?: EntityProvenance[];
}

/**
 * Single ordered-history evaluator (reference model). The evaluator keeps
 * synthetic committed output revisions so preview/commit parity, dirty
 * carry-forward and last-healthy display can be exercised without any real
 * document store. It is not wired to a real stack.
 */
export class OrderedHistoryEvaluator {
  public readonly evaluatorId = FEATURE_EXECUTOR_EVALUATOR_ID;

  private readonly _ops = new Map<string, SyntheticOpEntry>();
  private readonly _planner: FeatureOpPlanner;
  private readonly _ede: EdeStorageAdapterLike | null;
  private readonly _defaultConfigContextId: string;

  private _documentRevisionValue = 0;
  private _committedRowOutputs = new Map<string, EvaluatedOutputRef[]>();
  private _committedRowStatus = new Map<string, "done">();
  private _portRevisions = new Map<string, string>();
  private _portContentHashes = new Map<string, string>();
  private _incrementCounters = new Map<string, number>();
  private _faults = new Map<string, FeatureRowFault>();

  public constructor(options: OrderedHistoryEvaluatorOptions) {
    if (!isPlainObject(options) || !Array.isArray(options.ops) || typeof options.planner !== "function") {
      throw new FeatureExecutorError("executor/invalid-plan", "options");
    }
    for (const [index, entry] of options.ops.entries()) {
      if (!isPlainObject(entry) || !isPlainObject(entry.definition) || typeof entry.handler !== "function") {
        throw new FeatureExecutorError("executor/invalid-plan", `ops[${index}]`);
      }
      let definition: OpDefinition;
      try {
        definition = parseOpDefinition(entry.definition);
      } catch (error) {
        throw new FeatureExecutorError("executor/invalid-plan", `ops[${index}].definition`, errorMessage(error));
      }
      const key = opRegistryKey(definition.opType, definition.opVersion);
      if (this._ops.has(key)) {
        throw new FeatureExecutorError("executor/invalid-plan", `ops[${index}]`, `Duplicate op ${key}`);
      }
      this._ops.set(key, { definition, handler: entry.handler });
    }
    this._planner = options.planner;
    this._ede = options.ede ?? null;
    this._defaultConfigContextId = isNonEmptyString(options.configContextId)
      ? options.configContextId
      : "config-default";
  }

  public get documentRevision(): number {
    return this._documentRevisionValue;
  }

  public get committedFaults(): FeatureRowFault[] {
    return [...this._faults.values()].map((fault) => cloneData(fault));
  }

  public committedOutputsOf(rowId: string): EvaluatedOutputRef[] {
    return cloneData(this._committedRowOutputs.get(rowId) ?? []);
  }

  /** Preview and commit both build the same plan; only commit may apply it. */
  public preview(model: OrderedHistoryModel, request: FeatureEvaluationRequest = {}): FeatureEvaluationResult {
    return this.run(model, request, "preview").result;
  }

  public commit(model: OrderedHistoryModel, request: FeatureEvaluationRequest = {}): FeatureEvaluationResult {
    if (!isPlainObject(request)) {
      return this.requestFailure("preview", "plan-gated", [
        diagnostic("executor/invalid-request", "request must be an object", "request"),
      ]);
    }
    const surface: HistorySurface = request.surface ?? "plan-gated";
    if (!(HISTORY_SURFACES as readonly string[]).includes(surface)) {
      return this.requestFailure("commit", "plan-gated", [
        diagnostic("executor/unknown-surface", `Unknown evaluation surface ${String(surface)}`, "surface"),
      ]);
    }
    if (request.executeWith === "ede") {
      return this.requestFailure("commit", surface, [
        diagnostic(
          "executor/ede-executor-role",
          "EDE is an optional storage/notification adapter and cannot execute a plan",
          "executeWith",
        ),
      ]);
    }

    const built = this.buildPlan(model, request);
    if (!built.ok || built.plan == null || built.planDigest == null) {
      return this.planFailure(
        "commit",
        surface,
        built.code ?? "executor/invalid-plan",
        built.diagnostics ?? [],
      );
    }
    if (
      request.expectedPlanDigest !== undefined &&
      request.expectedPlanDigest !== built.planDigest
    ) {
      const planFailureResult = this.planFailure("commit", surface, "executor/plan-mismatch", [
        diagnostic(
          "executor/plan-mismatch",
          "Commit plan does not match the previewed plan",
          "expectedPlanDigest",
          { expectedPlanDigest: request.expectedPlanDigest, actualPlanDigest: built.planDigest },
        ),
      ]);
      planFailureResult.plan = built.plan;
      planFailureResult.planDigest = built.planDigest;
      planFailureResult.dirty = built.dirty ?? null;
      planFailureResult.expectedPlanDigest = request.expectedPlanDigest;
      return planFailureResult;
    }

    const executed = this.executePlan(model, built, "commit", surface, request);
    const result = executed.result;
    result.expectedPlanDigest = request.expectedPlanDigest;

    if (!result.ok) {
      this.recordFaults(model, result.faults);
      return result;
    }

    const plan = built.plan;
    const hasWork = plan.rows.some((row) => row.execution === "evaluate");
    if (!hasWork) {
      return result;
    }

    this.applyCommitState(model, executed);
    const committed: FeatureEvaluationResult = {
      ...result,
      writes: 1,
      documentRevision: this._documentRevisionValue,
    };
    const ede = this.storeAndNotify(committed);
    return { ...committed, ede };
  }

  private run(
    model: OrderedHistoryModel,
    request: FeatureEvaluationRequest,
    mode: "preview",
  ): InternalExecution {
    if (!isPlainObject(request)) {
      return {
        result: this.requestFailure(mode, "plan-gated", [
          diagnostic("executor/invalid-request", "request must be an object", "request"),
        ]),
        revisionState: this.cloneRevisionState(),
      };
    }
    const surface: HistorySurface = request.surface ?? "plan-gated";
    if (!(HISTORY_SURFACES as readonly string[]).includes(surface)) {
      return {
        result: this.requestFailure(mode, "plan-gated", [
          diagnostic("executor/unknown-surface", `Unknown evaluation surface ${String(surface)}`, "surface"),
        ]),
        revisionState: this.cloneRevisionState(),
      };
    }
    if (request.executeWith === "ede") {
      return {
        result: this.requestFailure(mode, surface, [
          diagnostic(
            "executor/ede-executor-role",
            "EDE is an optional storage/notification adapter and cannot execute a plan",
            "executeWith",
          ),
        ]),
        revisionState: this.cloneRevisionState(),
      };
    }
    const built = this.buildPlan(model, request);
    if (!built.ok || built.plan == null || built.planDigest == null) {
      return {
        result: this.planFailure(
          mode,
          surface,
          built.code ?? "executor/invalid-plan",
          built.diagnostics ?? [],
        ),
        revisionState: this.cloneRevisionState(),
      };
    }
    return this.executePlan(model, built, mode, surface, request);
  }

  // -------------------------------------------------------------------------
  // Plan
  // -------------------------------------------------------------------------

  private buildPlan(model: OrderedHistoryModel, request: FeatureEvaluationRequest): BuildPlanOutcome {
    const validation = model.validate();
    if (!validation.ok) {
      return {
        ok: false,
        code: validation.code ?? "history/invalid-row",
        diagnostics: validation.diagnostics,
        dirty: null,
      };
    }
    if (validation.order.length === 0) {
      return {
        ok: false,
        code: "executor/empty-history",
        diagnostics: [diagnostic("executor/empty-history", "History is empty", "rows")],
        dirty: null,
      };
    }

    let dirty: DirtyClosure | null = null;
    if (request.changed !== undefined) {
      dirty = model.computeDirtyClosure(request.changed);
      if (!dirty.ok) {
        return {
          ok: false,
          code: dirty.code ?? "history/invalid-changed-set",
          diagnostics: dirty.diagnostics,
          dirty,
        };
      }
    }

    const configContextId = request.configContextId ?? this._defaultConfigContextId;
    const statuses = model.rowStatuses();
    const snapshots = model.rowsSnapshot();
    const affected = dirty === null ? null : new Set(dirty.affected);
    const configChanged = request.changed?.configChanged === true;
    const canCarry = dirty !== null && !configChanged;

    const planRows: PlannedFeatureRow[] = [];
    const usedOpIds = new Set<string>();

    for (const snapshot of snapshots) {
      const status = statuses[snapshot.rowId] ?? { status: "active" as const };
      const definition = model.definitionOf(snapshot.instance.interfaceId, snapshot.instance.version);
      if (definition === null) {
        return {
          ok: false,
          code: "history/unknown-definition",
          diagnostics: [
            diagnostic(
              "history/unknown-definition",
              `No pinned definition for ${snapshot.instance.interfaceId}`,
              `rows.${snapshot.rowId}`,
            ),
          ],
          dirty,
        };
      }

      if (status.status !== "active") {
        planRows.push(this.planRow(snapshot, definition, status.status, status.cause, "skip", [], undefined));
        continue;
      }

      const committedOutputs = this._committedRowOutputs.get(snapshot.rowId);
      const canCarryRow =
        canCarry &&
        affected !== null &&
        !affected.has(snapshot.rowId) &&
        this._committedRowStatus.get(snapshot.rowId) === "done" &&
        committedOutputs !== undefined &&
        committedOutputs.length > 0;

      if (canCarryRow) {
        planRows.push(
          this.planRow(snapshot, definition, "active", undefined, "carry-forward", [], cloneData(committedOutputs)),
        );
        continue;
      }

      let plannedOps: readonly PlannedOp[];
      try {
        plannedOps = this._planner({
          rowId: snapshot.rowId,
          featureId: snapshot.instance.featureId,
          historyPosition: snapshot.historyPosition,
          kind: snapshot.kind,
          instance: cloneData(snapshot.instance),
          definition: cloneData(definition),
          inputs: cloneData(snapshot.inputs),
          configContextId,
          ...(snapshot.directEdit === undefined ? {} : { directEdit: cloneData(snapshot.directEdit) }),
        });
      } catch (error) {
        return {
          ok: false,
          code: "executor/plan-error",
          diagnostics: [
            diagnostic("executor/plan-error", errorMessage(error), `rows.${snapshot.rowId}.ops`),
          ],
          dirty,
        };
      }
      if (!Array.isArray(plannedOps) || plannedOps.length === 0) {
        return {
          ok: false,
          code: "executor/invalid-plan",
          diagnostics: [
            diagnostic(
              "executor/invalid-plan",
              `Feature ${snapshot.instance.featureId} must compose at least one op`,
              `rows.${snapshot.rowId}.ops`,
            ),
          ],
          dirty,
        };
      }

      const ops: PlannedOp[] = [];
      for (const [index, candidate] of plannedOps.entries()) {
        const path = `rows.${snapshot.rowId}.ops[${index}]`;
        if (!isPlainObject(candidate)) {
          return {
            ok: false,
            code: "executor/invalid-plan",
            diagnostics: [diagnostic("executor/invalid-plan", "Planned op must be an object", path)],
            dirty,
          };
        }
        if (!isNonEmptyString(candidate.opId)) {
          return {
            ok: false,
            code: "executor/invalid-plan",
            diagnostics: [diagnostic("executor/invalid-plan", "opId is required", `${path}.opId`)],
            dirty,
          };
        }
        if (!isNonEmptyString(candidate.opType) || !isPositiveInteger(candidate.opVersion)) {
          return {
            ok: false,
            code: "executor/invalid-plan",
            diagnostics: [
              diagnostic("executor/invalid-plan", "opType and positive opVersion are required", path),
            ],
            dirty,
          };
        }
        const key = opRegistryKey(candidate.opType, candidate.opVersion);
        if (!this._ops.has(key)) {
          return {
            ok: false,
            code: "executor/unknown-op",
            diagnostics: [
              diagnostic("executor/unknown-op", `Unregistered op ${key}`, `${path}.opType`, { key }),
            ],
            dirty,
          };
        }
        if (usedOpIds.has(candidate.opId)) {
          return {
            ok: false,
            code: "executor/duplicate-op-id",
            diagnostics: [
              diagnostic("executor/duplicate-op-id", `Duplicate planned opId ${candidate.opId}`, `${path}.opId`),
            ],
            dirty,
          };
        }
        usedOpIds.add(candidate.opId);

        const args: Record<string, ParamValue> =
          candidate.args === undefined
            ? {}
            : cloneData(candidate.args);
        try {
          stableStringifyJson(args);
        } catch (error) {
          return {
            ok: false,
            code: "executor/invalid-plan",
            diagnostics: [
              diagnostic("executor/invalid-plan", `Op args are not canonical JSON: ${errorMessage(error)}`, `${path}.args`),
            ],
            dirty,
          };
        }
        if (candidate.commitPartial !== undefined && typeof candidate.commitPartial !== "boolean") {
          return {
            ok: false,
            code: "executor/invalid-plan",
            diagnostics: [diagnostic("executor/invalid-plan", "commitPartial must be a boolean", `${path}.commitPartial`)],
            dirty,
          };
        }
        const op: PlannedOp = {
          opId: candidate.opId,
          opType: candidate.opType,
          opVersion: candidate.opVersion,
          args,
        };
        if (candidate.commitPartial === true) op.commitPartial = true;
        ops.push(op);
      }

      planRows.push(this.planRow(snapshot, definition, "active", undefined, "evaluate", ops, undefined));
    }

    const plan = deepFreeze<FeatureEvaluationPlan>({
      planVersion: FEATURE_EXECUTOR_PLAN_VERSION,
      evaluatorId: this.evaluatorId,
      workspaceId: model.workspaceId,
      configContextId,
      rows: planRows,
    });
    const planDigest = `plan-v1:${sha256Hex(stableStringifyJson(plan))}`;
    return { ok: true, plan, planDigest, dirty };
  }

  private planRow(
    snapshot: HistoryRowSnapshot,
    definition: FeatureDefinition,
    status: RowHistoryStatus,
    statusCause: "user" | "cascade" | undefined,
    execution: "evaluate" | "carry-forward" | "skip",
    ops: PlannedOp[],
    carriedOutputs: EvaluatedOutputRef[] | undefined,
  ): PlannedFeatureRow {
    const row: PlannedFeatureRow = {
      rowId: snapshot.rowId,
      featureId: snapshot.instance.featureId,
      historyPosition: snapshot.historyPosition,
      kind: snapshot.kind,
      status,
      execution,
      interfaceId: definition.interfaceId,
      version: cloneData(definition.version),
      params: cloneData(snapshot.instance.params),
      queries: cloneData(snapshot.instance.queries),
      inputs: cloneData(snapshot.inputs),
      outputSpecs: cloneData(definition.outputSpecs),
      ops: cloneData(ops),
    };
    if (statusCause !== undefined) row.statusCause = statusCause;
    if (snapshot.directEdit !== undefined) row.directEdit = cloneData(snapshot.directEdit);
    if (carriedOutputs !== undefined) row.carriedOutputs = cloneData(carriedOutputs);
    return row;
  }

  // -------------------------------------------------------------------------
  // Execution
  // -------------------------------------------------------------------------

  private executePlan(
    model: OrderedHistoryModel,
    built: BuildPlanOutcome,
    mode: "preview" | "commit",
    surface: HistorySurface,
    request: FeatureEvaluationRequest,
  ): InternalExecution {
    const revisionState = this.cloneRevisionState();
    const plan = built.plan;
    const planDigest = built.planDigest;
    const rows: EvaluatedFeatureRow[] = [];
    const faults: FeatureRowFault[] = [];
    const declaredReads: string[] = [];
    const runOutputs = new Map<string, EvaluatedOutputRef[]>();
    const unavailable = new Set<string>();
    const failedRevision = this._documentRevisionValue + 1;

    for (const planRow of plan.rows) {
      if (planRow.execution === "skip") {
        rows.push({
          rowId: planRow.rowId,
          featureId: planRow.featureId,
          historyPosition: planRow.historyPosition,
          kind: planRow.kind,
          status: planRow.status === "suppressed" ? "suppressed" : "rollback-clipped",
          ...(planRow.statusCause === undefined ? {} : { cause: planRow.statusCause }),
          reused: false,
          ops: [],
          outputs: [],
          boundInputs: [],
          entityProvenance: [],
          diagnostics: [],
        });
        continue;
      }

      if (planRow.execution === "carry-forward") {
        const outputs = cloneData(planRow.carriedOutputs ?? []);
        runOutputs.set(planRow.rowId, outputs);
        rows.push({
          rowId: planRow.rowId,
          featureId: planRow.featureId,
          historyPosition: planRow.historyPosition,
          kind: planRow.kind,
          status: "carried-forward",
          reused: true,
          ops: [],
          outputs,
          boundInputs: [],
          entityProvenance: [],
          diagnostics: [],
        });
        continue;
      }

      const rowResult = this.executeRow(
        planRow,
        plan,
        revisionState,
        runOutputs,
        unavailable,
        declaredReads,
        failedRevision,
      );
      rows.push(rowResult.row);
      if (rowResult.fault !== undefined) {
        faults.push(rowResult.fault);
      }
      if (rowResult.row.status === "done") {
        runOutputs.set(planRow.rowId, rowResult.row.outputs);
      } else {
        unavailable.add(planRow.rowId);
      }
    }

    const firstFault = faults.find((fault) => fault.status === "faulted");
    const partialFault = faults.find((fault) => fault.status === "partial");
    const blockedFault = faults.find((fault) => fault.status === "blocked");
    const ok = faults.length === 0;
    const code: FeatureExecutorCode | null = ok
      ? null
      : firstFault?.code ?? partialFault?.code ?? blockedFault?.code ?? "executor/fault";
    const diagnostics = faults.flatMap((fault) => fault.diagnostics);
    const resultDigest = `result-v1:${sha256Hex(
      stableStringifyJson({
        resultVersion: FEATURE_EXECUTOR_RESULT_VERSION,
        planDigest,
        rows,
      }),
    )}`;

    const result: FeatureEvaluationResult = {
      ok,
      evaluatorId: this.evaluatorId,
      mode,
      surface,
      code,
      diagnostics,
      planDigest,
      resultDigest,
      plan,
      rows,
      order: model.order(),
      dirty: built.dirty ?? null,
      writes: 0,
      documentRevision: this._documentRevisionValue,
      declaredReads,
      cacheReads: [],
      faults: faults.map((fault) => cloneData(fault)),
      ede: { stored: false, notified: false },
    };
    if (request.expectedPlanDigest !== undefined) result.expectedPlanDigest = request.expectedPlanDigest;
    return { result, revisionState };
  }

  private executeRow(
    planRow: PlannedFeatureRow,
    plan: FeatureEvaluationPlan,
    revisionState: RevisionState,
    runOutputs: Map<string, EvaluatedOutputRef[]>,
    unavailable: Set<string>,
    declaredReads: string[],
    failedRevision: number,
  ): { row: EvaluatedFeatureRow; fault?: FeatureRowFault } {
    const baseRow: EvaluatedFeatureRow = {
      rowId: planRow.rowId,
      featureId: planRow.featureId,
      historyPosition: planRow.historyPosition,
      kind: planRow.kind,
      status: "faulted",
      reused: false,
      ops: [],
      outputs: [],
      boundInputs: [],
      entityProvenance: [],
      diagnostics: [],
    };

    const faultRow = (
      status: "faulted" | "partial" | "blocked",
      code: FeatureExecutorCode,
      diagnostics: QueryDiagnostic[],
      extras: Partial<EvaluatedFeatureRow> = {},
    ): { row: EvaluatedFeatureRow; fault: FeatureRowFault } => {
      const lastHealthy = this.lastHealthyOf(planRow.rowId);
      const row: EvaluatedFeatureRow = {
        ...baseRow,
        ...extras,
        status,
        diagnostics,
        ...(lastHealthy === undefined ? {} : { lastHealthy }),
      };
      const fault: FeatureRowFault = {
        rowId: planRow.rowId,
        featureId: planRow.featureId,
        status,
        code,
        failedRevision,
        diagnostics: cloneData(diagnostics),
        releaseBlocked: true,
        ...(lastHealthy === undefined ? {} : { lastHealthy: cloneData(lastHealthy) }),
      };
      return { row, fault };
    };

    // Declared input resolution. No ambient lookup exists.
    const resolved: ResolvedInput[] = [];
    const boundInputs: ConsumedInputBinding[] = [];
    for (const binding of planRow.inputs) {
      const path = `rows.${planRow.rowId}.inputs.${binding.inputId}`;
      if (unavailable.has(binding.sourceRowId)) {
        return faultRow("blocked", "executor/downstream-blocked", [
          diagnostic(
            "executor/downstream-blocked",
            `Input source ${binding.sourceRowId} is not a valid current output`,
            path,
            { sourceRowId: binding.sourceRowId },
          ),
        ]);
      }
      const sourceOutputs = runOutputs.get(binding.sourceRowId);
      if (sourceOutputs === undefined) {
        return faultRow("faulted", "executor/output-not-consumable", [
          diagnostic(
            "executor/output-not-consumable",
            `Input source ${binding.sourceRowId} has no current outputs`,
            path,
          ),
        ]);
      }
      const output = sourceOutputs.find((entry) => entry.portId === binding.portId);
      if (output === undefined) {
        return faultRow("faulted", "executor/unknown-output", [
          diagnostic(
            "executor/unknown-output",
            `Input source ${binding.sourceRowId} has no port ${binding.portId}`,
            path,
            { sourceRowId: binding.sourceRowId, portId: binding.portId },
          ),
        ]);
      }
      if (binding.expectedKind !== undefined && binding.expectedKind !== output.kind) {
        return faultRow("faulted", "executor/port-kind-mismatch", [
          diagnostic("executor/port-kind-mismatch", "Typed port mismatch", path, {
            expectedKind: binding.expectedKind,
            actualKind: output.kind,
          }),
        ]);
      }
      if (
        binding.expectedOutputRevision !== undefined &&
        binding.expectedOutputRevision !== output.outputRevision
      ) {
        return faultRow("faulted", "executor/wrong-revision", [
          diagnostic(
            "executor/wrong-revision",
            "Bound output revision is not the produced revision; no latest fallback is allowed",
            path,
            {
              boundRevision: binding.expectedOutputRevision,
              currentRevision: output.outputRevision,
              latestFallback: false,
            },
          ),
        ]);
      }
      declaredReads.push(`row:${binding.sourceRowId}:${binding.portId}@${output.outputRevision}`);
      resolved.push({ binding, output });
      boundInputs.push({
        inputId: binding.inputId,
        sourceRowId: binding.sourceRowId,
        portId: binding.portId,
        outputRevision: output.outputRevision,
        kind: output.kind,
      });
    }

    const inputSnapshots: SyntheticOpInputSnapshot[] = resolved.map((entry) => ({
      inputId: entry.binding.inputId,
      sourceRowId: entry.binding.sourceRowId,
      portId: entry.binding.portId,
      outputRevision: entry.output.outputRevision,
      kind: entry.output.kind,
      content: entry.output.content === undefined ? null : cloneData(entry.output.content),
    }));

    const opResults: OpResult[] = [];
    const rawByOpId = new Map<string, SyntheticOpRawResult>();
    const localEntities = new Map<string, "active" | "consumed">();

    for (const plannedOp of planRow.ops) {
      const entry = this._ops.get(opRegistryKey(plannedOp.opType, plannedOp.opVersion));
      if (entry === undefined) {
        return faultRow("faulted", "executor/unknown-op", [
          diagnostic("executor/unknown-op", `Unregistered op ${plannedOp.opType}@${plannedOp.opVersion}`, plannedOp.opId),
        ]);
      }

      const inputDigest = sha256Hex(
        stableStringifyJson({
          opId: plannedOp.opId,
          opType: plannedOp.opType,
          opVersion: plannedOp.opVersion,
          args: plannedOp.args,
          inputs: inputSnapshots.map((input) => ({
            inputId: input.inputId,
            sourceRowId: input.sourceRowId,
            portId: input.portId,
            outputRevision: input.outputRevision,
            kind: input.kind,
          })),
          featureId: planRow.featureId,
          rowId: planRow.rowId,
          historyPosition: planRow.historyPosition,
          configContextId: plan.configContextId,
        }),
      );

      let raw: SyntheticOpRawResult;
      try {
        const context: SyntheticOpExecutionContext = {
          evaluatorId: this.evaluatorId,
          opId: plannedOp.opId,
          featureId: planRow.featureId,
          rowId: planRow.rowId,
          historyPosition: planRow.historyPosition,
          configContextId: plan.configContextId,
          args: deepFreeze(cloneData(plannedOp.args)),
          inputs: deepFreeze(cloneData(inputSnapshots)),
          priorResults: deepFreeze(cloneData(opResults)),
          ...(planRow.directEdit === undefined ? {} : { directEdit: cloneData(planRow.directEdit) }),
        };
        raw = entry.handler(context);
      } catch (error) {
        return faultRow("faulted", "executor/op-handler-error", [
          diagnostic("executor/op-handler-error", errorMessage(error), plannedOp.opId, {
            opType: plannedOp.opType,
            opVersion: plannedOp.opVersion,
          }),
        ]);
      }
      if (!isPlainObject(raw)) {
        return faultRow("faulted", "executor/invalid-op-result", [
          diagnostic("executor/invalid-op-result", "Op handler must return an object", plannedOp.opId),
        ]);
      }

      const status: OpStatus = raw.status ?? "done";
      if (status !== "done" && status !== "partial" && status !== "failed") {
        return faultRow("faulted", "executor/invalid-op-result", [
          diagnostic("executor/invalid-op-result", `Unknown op status ${String(status)}`, plannedOp.opId),
        ]);
      }
      const producedPorts: ProducedPort[] = [];
      if (raw.producedPorts !== undefined) {
        if (!Array.isArray(raw.producedPorts)) {
          return faultRow("faulted", "executor/invalid-op-result", [
            diagnostic("executor/invalid-op-result", "producedPorts must be an array", plannedOp.opId),
          ]);
        }
        for (const rawPort of raw.producedPorts) {
          if (!isPlainObject(rawPort) || !isNonEmptyString(rawPort.portId)) {
            return faultRow("faulted", "executor/invalid-op-result", [
              diagnostic("executor/invalid-op-result", "Produced port requires a portId", plannedOp.opId),
            ]);
          }
          producedPorts.push({
            portId: rawPort.portId,
            outputRevision: isNonEmptyString(rawPort.outputRevision) ? rawPort.outputRevision : "pending",
            ...(isNonEmptyString(rawPort.bodySetId) ? { bodySetId: rawPort.bodySetId } : {}),
          });
        }
      }

      const partialDisposition: OpPartialDisposition =
        status === "partial"
          ? raw.partialDisposition ??
            (plannedOp.commitPartial === true ? "savepoint-committed" : "diagnostic-only")
          : raw.partialDisposition ?? "none";

      const candidateForDigest = {
        opId: plannedOp.opId,
        status,
        changes: {
          created: cloneData(raw.created ?? []),
          modified: cloneData(raw.modified ?? []),
          consumed: cloneData(raw.consumed ?? []),
        },
        producedPorts: producedPorts.map((port) => ({
          portId: port.portId,
          ...(port.bodySetId === undefined ? {} : { bodySetId: port.bodySetId }),
        })),
        receipts: cloneData(raw.receipts ?? []),
        diagnostics: cloneData(raw.diagnostics ?? []),
        partialDisposition,
      };
      let outputDigest: string;
      try {
        outputDigest = sha256Hex(stableStringifyJson(candidateForDigest));
      } catch (error) {
        return faultRow("faulted", "executor/invalid-op-result", [
          diagnostic("executor/invalid-op-result", errorMessage(error), plannedOp.opId),
        ]);
      }

      let result: OpResult;
      try {
        result = parseOpResult({
          status,
          changes: candidateForDigest.changes,
          producedPorts,
          receipts: candidateForDigest.receipts,
          diagnostics: candidateForDigest.diagnostics,
          partialDisposition,
          provenance: {
            geometryOpId: plannedOp.opId,
            opType: plannedOp.opType,
            opVersion: plannedOp.opVersion,
            inputDigest,
            outputDigest,
          },
        });
      } catch (error) {
        return faultRow("faulted", "executor/invalid-op-result", [
          diagnostic(
            "executor/invalid-op-result",
            errorMessage(error),
            plannedOp.opId,
            error instanceof FeatureContractError ? { contractCode: error.code, path: error.path } : undefined,
          ),
        ]);
      }

      // Local entity bookkeeping across the feature's op sequence.
      for (const ref of result.changes.created) {
        const key = refKey(ref);
        if (localEntities.has(key)) {
          return faultRow("faulted", "executor/duplicate-entity", [
            diagnostic("executor/duplicate-entity", `Created entity already exists: ${key}`, plannedOp.opId),
          ]);
        }
        localEntities.set(key, "active");
      }
      for (const ref of result.changes.modified) {
        const key = refKey(ref);
        if (localEntities.get(key) !== "active") {
          return faultRow("faulted", "executor/unknown-entity", [
            diagnostic("executor/unknown-entity", `Modified entity is not locally active: ${key}`, plannedOp.opId),
          ]);
        }
      }
      for (const ref of result.changes.consumed) {
        const key = refKey(ref);
        if (localEntities.get(key) !== "active") {
          return faultRow("faulted", "executor/consumed-entity", [
            diagnostic(
              "executor/consumed-entity",
              `Consumed entity is not locally active: ${key}`,
              plannedOp.opId,
            ),
          ]);
        }
        localEntities.set(key, "consumed");
      }

      opResults.push(result);
      rawByOpId.set(plannedOp.opId, raw);
    }

    const hasFailed = opResults.some((result) => result.status === "failed");
    const hasPartial = opResults.some((result) => result.status === "partial");

    if (hasFailed) {
      return faultRow(
        "faulted",
        "executor/fault",
        [
          diagnostic(
            "executor/fault",
            `Feature ${planRow.featureId} faulted; no output revision was advanced`,
            planRow.rowId,
          ),
          ...opResults.flatMap((result) => result.diagnostics),
        ],
        { ops: cloneData(opResults) },
      );
    }
    if (hasPartial) {
      return faultRow(
        "partial",
        "executor/partial-not-valid",
        [
          diagnostic(
            "executor/partial-not-valid",
            `Feature ${planRow.featureId} produced a partial result; partial is never a valid output`,
            planRow.rowId,
            { downstreamBlocked: true },
          ),
          ...opResults.flatMap((result) => result.diagnostics),
        ],
        { ops: cloneData(opResults) },
      );
    }

    const outputsOutcome = this.buildOutputs(planRow, opResults, rawByOpId, revisionState, failedRevision);
    if (!outputsOutcome.ok) {
      return faultRow(
        "faulted",
        outputsOutcome.code ?? "executor/port-kind-mismatch",
        outputsOutcome.diagnostics,
        { ops: cloneData(opResults) },
      );
    }

    return {
      row: {
        rowId: planRow.rowId,
        featureId: planRow.featureId,
        historyPosition: planRow.historyPosition,
        kind: planRow.kind,
        status: "done",
        reused: false,
        ops: outputsOutcome.finalizedOps ?? cloneData(opResults),
        outputs: outputsOutcome.outputs ?? [],
        boundInputs,
        entityProvenance: outputsOutcome.entityProvenance ?? [],
        diagnostics: [],
      },
    };
  }

  private buildOutputs(
    planRow: PlannedFeatureRow,
    opResults: OpResult[],
    rawByOpId: Map<string, SyntheticOpRawResult>,
    revisionState: RevisionState,
    _failedRevision: number,
  ): OutputValidationOutcome {
    const diagnostics: QueryDiagnostic[] = [];
    const specs = planRow.outputSpecs;
    const rawKinds = new Map<string, string>();
    const rawCounts = new Map<string, number>();
    const contents = new Map<string, ParamValue | undefined>();
    const producerOp = new Map<string, number>();

    const fail = (code: FeatureExecutorCode): OutputValidationOutcome => ({
      ok: false,
      code,
      diagnostics,
    });

    for (const [opIndex, result] of opResults.entries()) {
      const raw = rawByOpId.get(result.provenance.geometryOpId);
      const plannedOp = planRow.ops.find((entry) => entry.opId === result.provenance.geometryOpId);
      const opDefinition =
        plannedOp === undefined
          ? undefined
          : this._ops.get(opRegistryKey(plannedOp.opType, plannedOp.opVersion))?.definition;
      for (const rawPort of raw?.producedPorts ?? []) {
        if (isNonEmptyString(rawPort.kind)) rawKinds.set(rawPort.portId, rawPort.kind);
        if (rawPort.bodySetCount !== undefined) {
          if (!isNonNegativeInteger(rawPort.bodySetCount)) {
            diagnostics.push(
              diagnostic("executor/invalid-op-result", "bodySetCount must be a non-negative integer", rawPort.portId),
            );
            return fail("executor/invalid-op-result");
          }
          rawCounts.set(rawPort.portId, rawPort.bodySetCount);
        }
        if (raw?.portContents !== undefined && raw.portContents[rawPort.portId] !== undefined) {
          contents.set(rawPort.portId, cloneData(raw.portContents[rawPort.portId]));
        }
      }
      for (const port of result.producedPorts) {
        if (producerOp.has(port.portId)) {
          diagnostics.push(
            diagnostic("executor/duplicate-port-producer", `Port ${port.portId} is produced more than once`, planRow.rowId, {
              firstOp: planRow.ops[producerOp.get(port.portId)]?.opId ?? null,
              duplicateOp: result.provenance.geometryOpId,
            }),
          );
          return fail("executor/duplicate-port-producer");
        }
        producerOp.set(port.portId, opIndex);
        const spec = specs.find((entry) => entry.portId === port.portId);
        if (spec === undefined) {
          diagnostics.push(
            diagnostic("executor/undeclared-port", `Port ${port.portId} is not declared by the feature`, planRow.rowId, {
              portId: port.portId,
            }),
          );
          return fail("executor/undeclared-port");
        }
        if (opDefinition !== undefined && !opDefinition.outputKinds.includes(spec.kind)) {
          diagnostics.push(
            diagnostic("executor/port-kind-mismatch", "Op definition does not accept the declared port kind", planRow.rowId, {
              portId: port.portId,
              portKind: spec.kind,
              opType: opDefinition.opType,
              outputKinds: [...opDefinition.outputKinds],
            }),
          );
          return fail("executor/port-kind-mismatch");
        }
        const rawKind = rawKinds.get(port.portId);
        if (rawKind !== undefined && rawKind !== spec.kind) {
          diagnostics.push(
            diagnostic("executor/port-kind-mismatch", "Produced port kind does not match the feature port", planRow.rowId, {
              portId: port.portId,
              expectedKind: spec.kind,
              actualKind: rawKind,
            }),
          );
          return fail("executor/port-kind-mismatch");
        }
        const count = rawCounts.get(port.portId);
        if (count !== undefined) {
          if (count < spec.bodySet.min || (spec.bodySet.max !== null && count > spec.bodySet.max)) {
            diagnostics.push(
              diagnostic("executor/invalid-op-result", "Produced body set violates its multiplicity", planRow.rowId, {
                portId: port.portId,
                count,
                min: spec.bodySet.min,
                max: spec.bodySet.max,
              }),
            );
            return fail("executor/invalid-op-result");
          }
        }
      }
    }

    for (const spec of specs) {
      if (!producerOp.has(spec.portId)) {
        diagnostics.push(
          diagnostic("executor/missing-output-port", `Declared port ${spec.portId} was not produced`, planRow.rowId, {
            portId: spec.portId,
            expectedKind: spec.kind,
          }),
        );
        return fail("executor/missing-output-port");
      }
    }

    const outputs: EvaluatedOutputRef[] = [];
    const revisionByPort = new Map<string, string>();
    for (const spec of specs) {
      const opIndex = producerOp.get(spec.portId);
      const opResult = opResults[opIndex];
      const produced = opResult.producedPorts.find((port) => port.portId === spec.portId);
      if (produced === undefined) continue;
      const content = contents.get(spec.portId);
      const count = rawCounts.get(spec.portId);
      const contentHash = sha256Hex(
        stableStringifyJson({
          featureId: planRow.featureId,
          portId: spec.portId,
          kind: spec.kind,
          bodySetId: produced.bodySetId ?? null,
          bodySetCount: count ?? null,
          content: content ?? null,
        }),
      );
      const revision = this.nextOutputRevision(
        planRow.featureId,
        spec.portId,
        spec.revision,
        planRow.version,
        contentHash,
        revisionState,
      );
      revisionByPort.set(spec.portId, revision);
      const output: EvaluatedOutputRef = {
        featureId: planRow.featureId,
        rowId: planRow.rowId,
        portId: spec.portId,
        outputRevision: revision,
        kind: spec.kind,
        contentHash,
        ...(produced.bodySetId === undefined ? {} : { bodySetId: produced.bodySetId }),
        ...(count === undefined ? {} : { bodySetCount: count }),
        ...(content === undefined
          ? {}
          : { content: content as Record<string, ParamValue> }),
      };
      outputs.push(output);
    }

    // Finalize op results with canonical output revisions and digests.
    const finalizedOps: OpResult[] = opResults.map((result) => {
      const producedPorts = result.producedPorts.map((port) => {
        const revision = revisionByPort.get(port.portId);
        return revision === undefined ? { ...port } : { ...port, outputRevision: revision };
      });
      const outputDigest = sha256Hex(
        stableStringifyJson({
          geometryOpId: result.provenance.geometryOpId,
          opType: result.provenance.opType,
          opVersion: result.provenance.opVersion,
          status: result.status,
          changes: result.changes,
          producedPorts,
          receipts: result.receipts,
          diagnostics: result.diagnostics,
          partialDisposition: result.partialDisposition,
        }),
      );
      return {
        ...result,
        producedPorts,
        provenance: { ...result.provenance, outputDigest },
      };
    });

    return {
      ok: true,
      diagnostics: [],
      outputs,
      finalizedOps,
      entityProvenance: buildEntityProvenance(finalizedOps),
    };
  }

  private nextOutputRevision(
    featureId: string,
    portId: string,
    rule: FeatureDefinition["outputSpecs"][number]["revision"],
    version: FeatureVersionPin,
    contentHash: string,
    revisionState: RevisionState,
  ): string {
    const key = `${featureId}\u0000${portId}`;
    if (rule === "increment-per-evaluation") {
      const next = (revisionState.incrementCounters.get(key) ?? 0) + 1;
      revisionState.incrementCounters.set(key, next);
      const incrementRevision = `${featureId}:${portId}:rev${next}`;
      revisionState.portRevisions.set(key, incrementRevision);
      revisionState.portContentHashes.set(key, contentHash);
      return incrementRevision;
    }
    if (rule === "content-addressed") {
      const previousHash = revisionState.portContentHashes.get(key);
      const previousRevision = revisionState.portRevisions.get(key);
      if (previousHash === contentHash && previousRevision !== undefined) {
        revisionState.portRevisions.set(key, previousRevision);
        return previousRevision;
      }
      const contentRevision = `${featureId}:${portId}:ca:${contentHash}`;
      revisionState.portRevisions.set(key, contentRevision);
      revisionState.portContentHashes.set(key, contentHash);
      return contentRevision;
    }
    // stable-per-version: only a definition/params version bump can change the
    // revision; repeated evaluations keep the same revision.
    const revision = `${featureId}:${portId}:v${version.definitionVersion}.p${version.paramsVersion}`;
    revisionState.portRevisions.set(key, revision);
    revisionState.portContentHashes.set(key, contentHash);
    return revision;
  }

  // -------------------------------------------------------------------------
  // Commit state and EDE storage/notification
  // -------------------------------------------------------------------------

  private applyCommitState(model: OrderedHistoryModel, executed: InternalExecution): void {
    this._portRevisions = executed.revisionState.portRevisions;
    this._portContentHashes = executed.revisionState.portContentHashes;
    this._incrementCounters = executed.revisionState.incrementCounters;

    const outputs = new Map<string, EvaluatedOutputRef[]>();
    const statuses = new Map<string, "done">();
    for (const row of executed.result.rows) {
      if (row.status === "done" || row.status === "carried-forward") {
        outputs.set(row.rowId, cloneData(row.outputs));
        statuses.set(row.rowId, "done");
      }
    }
    this._committedRowOutputs = outputs;
    this._committedRowStatus = statuses;

    const currentRowIds = new Set(model.order());
    for (const row of executed.result.rows) {
      if (row.status === "done" || row.status === "carried-forward") {
        this._faults.delete(row.rowId);
      }
    }
    for (const rowId of [...this._faults.keys()]) {
      if (!currentRowIds.has(rowId)) this._faults.delete(rowId);
    }
    this._documentRevisionValue += 1;
  }

  private recordFaults(model: OrderedHistoryModel, faults: readonly FeatureRowFault[]): void {
    const currentRowIds = new Set(model.order());
    for (const [rowId] of this._faults) {
      if (!currentRowIds.has(rowId)) this._faults.delete(rowId);
    }
    for (const fault of faults) {
      this._faults.set(fault.rowId, cloneData(fault));
    }
  }

  private storeAndNotify(result: FeatureEvaluationResult): { stored: boolean; notified: boolean } {
    if (this._ede === null) return { stored: false, notified: false };
    let stored = false;
    let notified = false;
    try {
      if (typeof this._ede.store === "function") {
        this._ede.store({
          kind: "artifact-manifest",
          evaluatorId: this.evaluatorId,
          documentRevision: result.documentRevision,
          planDigest: result.planDigest,
          resultDigest: result.resultDigest,
          rows: result.rows.map((row) => ({
            rowId: row.rowId,
            featureId: row.featureId,
            status: row.status,
            outputs: row.outputs,
          })),
        });
        stored = true;
      }
      if (typeof this._ede.notify === "function") {
        this._ede.notify({
          kind: "committed",
          evaluatorId: this.evaluatorId,
          documentRevision: result.documentRevision,
          planDigest: result.planDigest,
        });
        notified = true;
      }
    } catch {
      // EDE is an optional adapter. Its failure must not become a second
      // execution/undo authority or corrupt the committed result.
      return { stored, notified };
    }
    return { stored, notified };
  }

  private lastHealthyOf(rowId: string): LastHealthyOutputs | undefined {
    const outputs = this._committedRowOutputs.get(rowId);
    if (outputs === undefined || outputs.length === 0) return undefined;
    const featureId = outputs[0].featureId;
    return {
      featureId,
      outputs: cloneData(outputs),
      consumableAsCurrent: false,
    };
  }

  private cloneRevisionState(): RevisionState {
    return {
      portRevisions: new Map(this._portRevisions),
      portContentHashes: new Map(this._portContentHashes),
      incrementCounters: new Map(this._incrementCounters),
    };
  }

  // -------------------------------------------------------------------------
  // Failure helpers / single-evaluator guard
  // -------------------------------------------------------------------------

  /**
   * Ingest a result claiming to come from an evaluator. Only the canonical
   * evaluator identity may produce committed results.
   */
  public ingestExternalResult(result: { evaluatorId?: string } | null | undefined): {
    accepted: boolean;
    code: FeatureExecutorCode | null;
    evaluatorId: string | null;
  } {
    if (!isRecord(result) || result.evaluatorId !== this.evaluatorId) {
      return {
        accepted: false,
        code: "executor/second-executor",
        evaluatorId: isRecord(result) && isNonEmptyString(result.evaluatorId) ? result.evaluatorId : null,
      };
    }
    return { accepted: true, code: null, evaluatorId: this.evaluatorId };
  }

  private requestFailure(
    mode: "preview" | "commit",
    surface: HistorySurface,
    diagnostics: QueryDiagnostic[],
  ): FeatureEvaluationResult {
    return {
      ok: false,
      evaluatorId: this.evaluatorId,
      mode,
      surface,
      code: diagnostics[0]?.code as FeatureExecutorCode | undefined ?? "executor/invalid-request",
      diagnostics,
      planDigest: null,
      resultDigest: null,
      plan: null,
      rows: [],
      order: [],
      dirty: null,
      writes: 0,
      documentRevision: this._documentRevisionValue,
      declaredReads: [],
      cacheReads: [],
      faults: [],
      ede: { stored: false, notified: false },
    };
  }

  private planFailure(
    mode: "preview" | "commit",
    surface: HistorySurface,
    code: FeatureExecutorCode,
    diagnostics: QueryDiagnostic[],
  ): FeatureEvaluationResult {
    return {
      ok: false,
      evaluatorId: this.evaluatorId,
      mode,
      surface,
      code,
      diagnostics,
      planDigest: null,
      resultDigest: null,
      plan: null,
      rows: [],
      order: [],
      dirty: null,
      writes: 0,
      documentRevision: this._documentRevisionValue,
      declaredReads: [],
      cacheReads: [],
      faults: [],
      ede: { stored: false, notified: false },
    };
  }
}

// =============================================================================
// Entity provenance and output consumption helpers
// =============================================================================

function buildEntityProvenance(results: readonly OpResult[]): EntityProvenance[] {
  interface Accumulator {
    ref: QueryPersistentRef;
    createdByOpId?: string;
    modifiedByOpIds: string[];
    consumedByOpId?: string;
  }
  const byRef = new Map<string, Accumulator>();
  for (const result of results) {
    const opId = result.provenance.geometryOpId;
    for (const ref of result.changes.created) {
      const key = refKey(ref);
      const existing = byRef.get(key);
      if (existing === undefined) {
        byRef.set(key, { ref: cloneData(ref), createdByOpId: opId, modifiedByOpIds: [] });
      }
    }
    for (const ref of result.changes.modified) {
      const key = refKey(ref);
      const existing = byRef.get(key);
      if (existing !== undefined && !existing.modifiedByOpIds.includes(opId)) {
        existing.modifiedByOpIds.push(opId);
      }
    }
    for (const ref of result.changes.consumed) {
      const key = refKey(ref);
      const existing = byRef.get(key);
      if (existing !== undefined && existing.consumedByOpId === undefined) {
        existing.consumedByOpId = opId;
      }
    }
  }

  const provenance: EntityProvenance[] = [];
  for (const entry of byRef.values()) {
    const item: EntityProvenance = { ref: entry.ref };
    if (entry.createdByOpId !== undefined) item.createdByOpId = entry.createdByOpId;
    if (entry.modifiedByOpIds.length > 0) item.modifiedByOpIds = [...entry.modifiedByOpIds];
    if (entry.consumedByOpId !== undefined) item.consumedByOpId = entry.consumedByOpId;
    provenance.push(item);
  }
  return provenance;
}

export interface OutputConsumptionRequest {
  rowId?: string;
  featureId?: string;
  portId: string;
  outputRevision: string;
  expectedKind?: BodyKind;
}

export interface OutputConsumptionResult {
  ok: boolean;
  code: FeatureExecutorCode | null;
  diagnostics: QueryDiagnostic[];
  output?: EvaluatedOutputRef;
  content?: Record<string, ParamValue> | null;
  latestFallback: false;
  lastHealthy?: LastHealthyOutputs;
  lastHealthyConsumableAsCurrent: false;
}

/**
 * Consume a specific output revision from an evaluation result. Only `done` or
 * `carried-forward` rows are consumable; partial, faulted, blocked, suppressed
 * and rollback-clipped rows fail closed and expose last-healthy only as
 * explicitly non-consumable data.
 */
export function consumeEvaluatedOutput(
  rows: readonly EvaluatedFeatureRow[],
  request: OutputConsumptionRequest,
): OutputConsumptionResult {
  const base: OutputConsumptionResult = {
    ok: false,
    code: null,
    diagnostics: [],
    latestFallback: false,
    lastHealthyConsumableAsCurrent: false,
  };
  if (!isRecord(request) || !isNonEmptyString(request.portId) || !isNonEmptyString(request.outputRevision)) {
    return {
      ...base,
      code: "executor/invalid-request",
      diagnostics: [diagnostic("executor/invalid-request", "portId and outputRevision are required", "request")],
    };
  }
  if (request.rowId === undefined && request.featureId === undefined) {
    return {
      ...base,
      code: "executor/invalid-request",
      diagnostics: [
        diagnostic("executor/invalid-request", "rowId or featureId must identify the producing row", "request"),
      ],
    };
  }
  const matches = rows.filter(
    (candidateRow) =>
      (request.rowId === undefined || candidateRow.rowId === request.rowId) &&
      (request.featureId === undefined || candidateRow.featureId === request.featureId),
  );
  if (matches.length !== 1) {
    return {
      ...base,
      code: "executor/unknown-output",
      diagnostics: [
        diagnostic("executor/unknown-output", "Consumption must name exactly one evaluation row", "request", {
          rowId: request.rowId ?? null,
          featureId: request.featureId ?? null,
        }),
      ],
    };
  }
  const row = matches[0];
  if (row.status !== "done" && row.status !== "carried-forward") {
    return {
      ...base,
      code: "executor/output-not-consumable",
      diagnostics: [
        diagnostic(
          "executor/output-not-consumable",
          `Row ${row.rowId} is ${row.status} and its outputs are not current`,
          "request",
          { rowId: row.rowId, status: row.status },
        ),
      ],
      ...(row.lastHealthy === undefined ? {} : { lastHealthy: cloneData(row.lastHealthy) }),
    };
  }
  const output = row.outputs.find((entry) => entry.portId === request.portId);
  if (output === undefined) {
    return {
      ...base,
      code: "executor/unknown-output",
      diagnostics: [
        diagnostic("executor/unknown-output", `No output port ${request.portId}`, "request", {
          rowId: row.rowId,
          portId: request.portId,
        }),
      ],
    };
  }
  if (request.expectedKind !== undefined && request.expectedKind !== output.kind) {
    return {
      ...base,
      code: "executor/port-kind-mismatch",
      diagnostics: [
        diagnostic("executor/port-kind-mismatch", "Typed output mismatch", "request", {
          expectedKind: request.expectedKind,
          actualKind: output.kind,
        }),
      ],
    };
  }
  if (request.outputRevision !== output.outputRevision) {
    return {
      ...base,
      code: "executor/wrong-revision",
      diagnostics: [
        diagnostic(
          "executor/wrong-revision",
          "Requested output revision is not the produced revision; no latest fallback is allowed",
          "request",
          {
            boundRevision: request.outputRevision,
            currentRevision: output.outputRevision,
            latestFallback: false,
          },
        ),
      ],
    };
  }
  return {
    ok: true,
    code: null,
    diagnostics: [],
    output: cloneData(output),
    content: output.content === undefined ? null : cloneData(output.content),
    latestFallback: false,
    lastHealthyConsumableAsCurrent: false,
  };
}

