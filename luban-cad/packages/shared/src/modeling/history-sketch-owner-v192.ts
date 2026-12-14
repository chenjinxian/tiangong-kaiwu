/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * AF-2 shared 1.92 additive sketch owner / sketch ports / feature->sketch
 * input edges (public additive 1.92 slice, default off).
 *
 * # Status and non-claims
 *
 * This module implements the public additive 1.92 slice authorized by
 * `AF-2-SKETCH-OWNER-1.92-EXPORT-OWNER-DECISION-2026-12-11.md` (D-EX-1..5)
 * and `AIRR-AF-2-SKETCH-OWNER-1.92-2026-12-11.md` (D-SK-1..11, Proposed /
 * Owner-directed implementation; `CCB-20261211-003` accepted, not signed).
 * It is explicitly re-exported (named exports, no wildcard) from
 * `src/modeling/index.ts`; `LubanFeatureRpcInterface.interfaceVersion`
 * advances to 1.92.0 and `getHistoryTree` widens its result to
 * `HistoryTreeReadResultV1 | HistorySketchTreeReadResultV192` (old 1.91 data
 * still reads as `history-tree-read/1`). It does not change
 * `HISTORY_CONTRACT_VERSION` / `HISTORY_TREE_SCHEMA_VERSION` and never
 * reinterprets a `history-tree-read/1` result. It registers no new RPC
 * method, writes no BIS/iModel, migrates/backfills nothing, wires no
 * backend/web/UI and enables no product flag. v1 remains the product default
 * write path; `getHistoryTree` remains default off.
 *
 * # Reuse (no second canonical base)
 *
 * - `history-contract.ts` remains the single canonical row authority:
 *   `HistoryRow`, the nine row kinds, five statuses, suppression/rollback/
 *   fault/pending, input/output refs and the cross-row validator
 *   (`validateHistoryRows`) are reused, never redefined.
 * - `HistoryRowV192` is `HistoryRow` with only the two 1.92 additions:
 *   an optional `sketchId` row owner and the feature/sketch discriminated
 *   output + extended input unions. `OutputRef` itself is unchanged.
 * - `history-schema.ts` / `history-ports.ts` remain the single port
 *   authorities: feature ports are parsed by `parseHistoryPortV1` (strict id
 *   syntax by `parseHistoryPortIdV1`) and feature tree rows are validated by
 *   `parseHistoryTreeRowV1`, so 1.91 feature/plane/variable row semantics are
 *   the same code path, not a copy.
 * - Identity brands and strict per-kind parsers are reused from `identity.ts`
 *   (`SketchId`, `RegionId`, `CurveId`, `SketchVertexId`); the v1 unpinned
 *   scope shape is `unpinned-identity.ts` (`UnpinnedRefScope`). The wire
 *   format cannot distinguish owner
 *   kinds, so every owner is explicit by field (`sketchId` vs
 *   `featureInstanceId`) and by port `ownerKind`.
 * - `SketchOutputRevision` is the independent per-sketch output-generation
 *   brand required by D-EX-2 / AIRR D-SK-8 (open question 8). It deliberately
 *   does not reuse the feature `OutputRevision` domain even though both are
 *   positive JSON integers bounded by `OUTPUT_REVISION_MAX`; the distinct
 *   brand keeps the two domains apart at compile time. Feature outputs and
 *   non-sketch input pins keep `OutputRevision`.
 *
 * # 1.92 rules implemented (see AIRR D-SK-1..9)
 *
 * - **Exactly-one owner.** A canonical `sketch` row requires exactly one
 *   `sketchId` and must not carry `featureInstanceId`. Every other row kind
 *   keeps its 1.91 semantics byte-for-byte (`feature`/`directEdit`/
 *   `mateConnector`/`compositePart` still require `featureInstanceId`; a row
 *   with feature outputs still requires it). Rows with outputs always have
 *   exactly one owner.
 * - **Sketch outputs.** `SketchOutputRefV1` is the read projection
 *   `{scope, sketchId, portId, outputRevision, kind}`. `portId` is one of the
 *   fixed minimal classes `regions | curves | wires | points` and `kind` is
 *   the honest sketch vocabulary `region | curve | wire | point` (a region is
 *   never mapped to a `BodyKind`). The class/kind pairing is fixed, so a
 *   `regions` port cannot claim kind `solid`.
 * - **Sketch ports.** `HistoryPortV192` is
 *   `{ownerKind: 'sketchId', sketchId, portId, revision, kind, cardinality,
 *   role}` with cardinality exactly `{min: 0, max: null}` and role exactly
 *   `additional` (zero `main`, per D-SK-3). One port per output (1:1), owner
 *   equal to the row owner, revision/kind equal to the output. Feature ports
 *   on sketch rows and sketch ports on feature rows fail closed.
 * - **Input edges.** `HistoryRowInputRefV192` reuses the canonical input
 *   shape and additively accepts `sourceRegionRef` / `sourceCurveId` /
 *   `sourceVertexId` (mutually exclusive) and the sketch `expectedKind`
 *   vocabulary. A persistent sketch output edge must carry an explicit
 *   `expectedOutputRevision`; item fields are only legal on sketch sources.
 *   Scope is not copied into the tree (no second fully-pinned scope); the
 *   private projection is responsible for stored-scope/document equality and
 *   item-membership checks (D-SK-4).
 * - **Fail closed.** Unknown owner/kind/field, a legacy sketch row without
 *   `sketchId`, duplicate `sketchId`, owner mismatch, a missing revision pin,
 *   cross-kind item usage and non-active/validity violations all produce
 *   stable structured codes. Legacy `LegacyHistoryRowV1` projections are a
 *   different shape and can never be parsed as canonical 1.92 rows.
 * - **Old data unchanged.** Rows without any 1.92 field are parsed by
 *   delegating to the canonical `parseHistoryRow`/`validateHistoryRows`
 *   through a 1.91 shadow row (extensions stripped), so old feature/plane/
 *   variable rows and their error codes keep their exact semantics.
 *
 * # Read surface (V1-aligned envelope; D-GAP-1/D-GAP-4)
 *
 * `HistorySketchTreeReadResultV192` is the additive `history-tree-read/2`
 * envelope and a strict superset of the 1.91 read result: it keeps
 * `contractVersion 'map-history-sketch-owner/1'` (both version constants are
 * exported, D-EX-5) and the same envelope members as
 * `HistoryTreeReadResultV1` — `base` (the pinned
 * `map-history-preview-base/1` `{revision, journalSeq, rowsHash}` shape parsed
 * by the single S2-05 base parser), `deferredRows`, `legacyRows`, `order`,
 * `display`, `diagnostics` and `source` — plus canonical 1.92 `rows`
 * (`HistorySketchTreeRowV192`: canonical `HistoryRowV192` + port union
 * `HistoryPortV1 | HistoryPortV192`). A mixed read may carry canonical
 * feature/sketch rows and explicit legacy v1 projection rows at the same
 * time; one owner identity may never appear in both representations. Order
 * follows the V1 rule: canonical rows by `historyPosition`, then deferred
 * rows, then legacy rows. V1 (`history-tree-read/1`) types, behavior and
 * module stay untouched.
 *
 * # Error vocabulary
 *
 * `history/sketch-*` codes are the public proposal namespace for the slice
 * (D-EX-3; AIRR D-SK-5/D-SK-7 leave the final vocabulary to CCB). Existing
 * `history/*`, `history-schema/*`, `output/*` and `output/invalid-revision`
 * codes are reused unchanged where the semantics are identical.
 *
 * No I/O, clock, randomness, allocation or input mutation: every function is
 * deterministic and returns fresh parsed objects. Tests are workspace unit
 * tests, not product evidence and not a capability `full` claim.
 */

import type { BodyKind } from './feature.js';
import {
  HISTORY_ROW_KINDS,
  HISTORY_ROW_STATUSES,
  type HistoryRow,
  type HistoryRowInputRef,
  isRowId,
  OUTPUT_VALIDITIES,
  type OutputRef,
  type OutputValidity,
  parseHistoryRow,
  type RowId,
  validateHistoryRows,
} from './history-contract.js';
import {
  HISTORY_PORT_FEATURE_ID_KINDS,
  HISTORY_PORT_ROLES,
  type HistoryPortCardinalityV1,
  type HistoryPortRole,
  type HistoryPortV1,
  historyRowKindSupport,
  HistorySchemaError,
  type LegacyHistoryFeatureOwner,
  type LegacyHistoryRowV1,
  parseHistoryPortV1,
  parseHistoryTreeRowV1,
  S2_01_HISTORY_ROW_KINDS,
  synthesizeLegacyMainPort,
} from './history-schema.js';
import {
  HistoryPortSchemaError,
  type HistoryPortSchemaErrorCode,
  parseHistoryPortIdV1,
} from './history-ports.js';
import {
  type CurveId,
  isOpaquePersistentId,
  parseCurveId,
  parseRegionId,
  parseSketchId,
  parseSketchVertexId,
  PersistentRefError,
  type RegionId,
  type SketchId,
  type SketchVertexId,
} from './identity.js';
import {
  parseStrictUnpinnedRefScope,
  type UnpinnedRefScope,
  UnpinnedRefScopeContractError,
} from './unpinned-identity.js';
import {
  HistoryPreviewError,
  parseHistoryPreviewBaseV1,
} from './history-preview.js';
import {
  type DeferredHistoryTreeRowV1,
  HISTORY_TREE_READ_DEFERRED_DIAGNOSTIC_CODE,
  HISTORY_TREE_READ_DEFERRED_ROW_REASON,
  HISTORY_TREE_READ_SOURCES,
  type HistoryTreeDisplayV1,
  type HistoryTreeReadBaseV1,
  type HistoryTreeReadIssueCode,
  type HistoryTreeReadSourceV1,
  type HistoryTreeReadVersionCode,
} from './history-tree-read.js';
import {
  HistoryContractError,
  type HistoryContractErrorCode,
  OUTPUT_REVISION_MAX,
  type OutputRevision,
} from './output-revision.js';
import { stableStringifyJson } from './canonical-json.js';
import {
  diagnostic,
  type QueryDiagnostic,
} from './query.js';

// =============================================================================
// Version constants (public; D-EX-5)
// =============================================================================

/**
 * Strict-parser contract version for the 1.92 sketch owner/ports/input slice.
 * It is not the RPC `interfaceVersion`; it is the `contractVersion` member of
 * the additive `history-tree-read/2` result. The public constant is exported
 * so consumers can name the wire version without string guessing.
 */
export const HISTORY_SKETCH_OWNER_SCHEMA_VERSION = 'map-history-sketch-owner/1';

/**
 * Additive read-result version used only when canonical sketch rows are
 * present. Pure 1.91 data keeps `history-tree-read/1`; this module never
 * silently reinterprets a `/1` result.
 */
export const HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION = 'history-tree-read/2';

// =============================================================================
// Sketch vocabulary
// =============================================================================

/**
 * Honest sketch output kinds. A region is not a B-Rep sheet/solid and is never
 * mapped onto `BodyKind` (AIRR D-SK-3 option B is rejected).
 */
export const SKETCH_OUTPUT_PORT_KINDS = Object.freeze([
  'region',
  'curve',
  'wire',
  'point',
] as const);

export type SketchOutputPortKind = (typeof SKETCH_OUTPUT_PORT_KINDS)[number];

/**
 * Minimal fixed sketch port classes (AIRR D-SK-3). The AIRR leaves it open
 * whether these stay reserved names or become backend-declared; this slice
 * reserves them so an owner/kind mismatch cannot be invented at read time.
 */
export const SKETCH_OUTPUT_PORT_IDS = Object.freeze([
  'regions',
  'curves',
  'wires',
  'points',
] as const);

export type SketchOutputPortId = (typeof SKETCH_OUTPUT_PORT_IDS)[number];

/** Fixed class -> kind pairing. */
const SKETCH_PORT_KIND_BY_ID: Readonly<
  Record<SketchOutputPortId, SketchOutputPortKind>
> = Object.freeze({
  regions: 'region',
  curves: 'curve',
  wires: 'wire',
  points: 'point',
});

/** Sketch ports are always empty-or-more; no upper bound is implied. */
export const SKETCH_PORT_CARDINALITY: HistoryPortCardinalityV1 = Object.freeze({
  min: 0,
  max: null,
});

/** Sketch ports have no natural main output; every sketch port is additional. */
export const SKETCH_PORT_ROLE: HistoryPortRole = 'additional';

const SKETCH_KIND_SET = new Set<string>(SKETCH_OUTPUT_PORT_KINDS);
const SKETCH_PORT_ID_SET = new Set<string>(SKETCH_OUTPUT_PORT_IDS);
const SKETCH_REGION_DESIGN_HASH_PATTERN = /^sha256:[0-9a-f]{64}$/u;

// =============================================================================
// Errors / result shapes
// =============================================================================

/** New public sketch-owner issue codes (not a CCB-frozen vocabulary yet). */
export type HistorySketchOwnerIssueCode =
  | 'history/sketch-invalid-id'
  | 'history/sketch-invalid-output'
  | 'history/sketch-invalid-output-revision'
  | 'history/sketch-invalid-port'
  | 'history/sketch-invalid-source-region-ref'
  | 'history/sketch-invalid-source-item-ref'
  | 'history/sketch-non-sketch-row-owner'
  | 'history/sketch-missing-id'
  | 'history/sketch-row-feature-owner'
  | 'history/sketch-duplicate-id'
  | 'history/sketch-output-owner-mismatch'
  | 'history/sketch-feature-output-on-sketch-row'
  | 'history/sketch-output-on-non-sketch-row'
  | 'history/sketch-port-owner-mismatch'
  | 'history/sketch-port-output-mismatch'
  | 'history/sketch-missing-output-revision-pin'
  | 'history/sketch-item-on-feature-source'
  | 'history/sketch-expected-kind-owner-mismatch'
  | 'history/sketch-source-instance-path'
  | 'history/sketch-source-item-kind-mismatch'
  | 'history/sketch-invalid-tree-row'
  | 'history/sketch-invalid-read-result'
  | 'history/sketch-invalid-order'
  | 'history/sketch-unsupported-schema-version';

/**
 * Every stable code this module can return. Existing codes are reused:
 * canonical `history/*`, S2-01 `history-schema/*`, S2-02 port codes and the
 * V1 read-envelope codes (`history-tree-read/*`) for the members that keep
 * the V1 shape (`base`/`deferredRows`/`legacyRows`/`display`/`diagnostics`).
 */
export type HistorySketchOwnerErrorCode =
  | HistoryPortSchemaErrorCode
  | HistoryTreeReadVersionCode
  | HistoryTreeReadIssueCode
  | HistorySketchOwnerIssueCode;

/** Structured, locale-neutral failure for the 1.92 sketch-owner slice. */
export class HistorySketchOwnerContractError extends Error {
  public constructor(
    public readonly code: HistorySketchOwnerErrorCode,
    public readonly path: string,
    message?: string,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = 'HistorySketchOwnerContractError';
  }
}

// =============================================================================
// SketchOutputRevision (independent per-sketch output-generation brand)
// =============================================================================

declare const sketchOutputRevisionBrand: unique symbol;

/**
 * Positive, monotonically increasing per-sketch output generation
 * (`1..OUTPUT_REVISION_MAX`). This is deliberately a **separate brand** from
 * the feature `OutputRevision` domain (D-EX-2 / AIRR D-SK-8): a feature
 * revision can never be assigned to a sketch output slot or vice versa at
 * compile time, even though both are positive JSON integers.
 */
export type SketchOutputRevision = number & {
  readonly [sketchOutputRevisionBrand]: 'SketchOutputRevision';
};

/** True only for a canonical in-range safe-integer sketch output revision. */
export function isSketchOutputRevision(
  value: unknown,
): value is SketchOutputRevision {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 1 &&
    value <= OUTPUT_REVISION_MAX
  );
}

/**
 * Canonical boundary parser: a JSON number in `1..OUTPUT_REVISION_MAX`.
 * Strings, `0`, negatives, fractions, `NaN`, infinities, unsafe integers and
 * overflow fail closed with `history/sketch-invalid-output-revision`. There is
 * no truncation, rounding, coercion or wrap-around.
 */
export function parseSketchOutputRevision(
  value: unknown,
  path = 'sketchOutputRevision',
): SketchOutputRevision {
  if (typeof value !== 'number') {
    throw new HistorySketchOwnerContractError(
      'history/sketch-invalid-output-revision',
      path,
      'sketchOutputRevision must be a canonical JSON number',
    );
  }
  if (!Number.isSafeInteger(value)) {
    throw new HistorySketchOwnerContractError(
      'history/sketch-invalid-output-revision',
      path,
      'sketchOutputRevision must be a safe integer',
    );
  }
  if (value < 1 || value > OUTPUT_REVISION_MAX) {
    throw new HistorySketchOwnerContractError(
      'history/sketch-invalid-output-revision',
      path,
      `sketchOutputRevision must be within 1..${OUTPUT_REVISION_MAX}`,
    );
  }
  return value as SketchOutputRevision;
}

export interface HistorySketchRowValidationResultV192 {
  ok: boolean;
  code: HistorySketchOwnerErrorCode | null;
  diagnostics: QueryDiagnostic[];
  row?: HistoryRowV192;
}

export interface HistorySketchRowsValidationResultV192 {
  ok: boolean;
  code: HistorySketchOwnerErrorCode | null;
  diagnostics: QueryDiagnostic[];
  rows: HistoryRowV192[];
  order: RowId[];
  historyPositions: Record<string, number>;
}

export interface HistorySketchTreeRowValidationResultV192 {
  ok: boolean;
  code: HistorySketchOwnerErrorCode | null;
  diagnostics: QueryDiagnostic[];
  row?: HistorySketchTreeRowV192;
}

export interface HistorySketchTreeReadResultEnvelopeV192 {
  ok: boolean;
  code: HistorySketchOwnerErrorCode | null;
  diagnostics: QueryDiagnostic[];
  result?: HistorySketchTreeReadResultV192;
}

// =============================================================================
// Shapes
// =============================================================================

/**
 * Read projection of one sketch output. The `Regions`/`curves`/`wires`/
 * `points` item identities stay in the sketch output record; they are not
 * copied into the tree (AIRR D-SK-2).
 */
export interface SketchOutputRefV1 {
  readonly scope: UnpinnedRefScope;
  readonly sketchId: SketchId;
  readonly portId: string;
  /**
   * Canonical positive revision of the persistent sketch output. This is the
   * independent `SketchOutputRevision` brand, never a feature `OutputRevision`
   * (D-EX-2).
   */
  readonly outputRevision: SketchOutputRevision;
  readonly kind: SketchOutputPortKind;
}

/** 1.92 row output union: feature `OutputRef` | sketch `SketchOutputRefV1`. */
export type HistoryOutputRefV192 = OutputRef | SketchOutputRefV1;

/**
 * One row output entry. The wrapper shape is identical to
 * `HistoryRowOutputRef`; only the `output` member is widened. The union is
 * discriminated by the owner field (`featureId` vs `sketchId`).
 */
export interface HistoryRowOutputRefV192 {
  readonly portId: string;
  readonly output: HistoryOutputRefV192;
  readonly validity: OutputValidity;
  /**
   * Display-only last healthy revision. Feature entries carry the feature
   * `OutputRevision`; sketch entries carry `SketchOutputRevision`.
   */
  readonly lastHealthyOutputRevision?: OutputRevision | SketchOutputRevision;
}

/**
 * Read-edge projection of a stored `RegionRefV2` member. `scope` and
 * `paramsVersion` are deliberately not copied into the tree (D-SK-4); the
 * private projection validates the stored scope/document and item membership.
 */
export interface SketchSourceRegionRefV1 {
  readonly regionId: RegionId;
  /** Matcher after the ID hit, never a candidate-search key. */
  readonly signature?: string;
  readonly sketchRevision?: number;
  /** Canonical design-head pin (`sha256:<64 lowercase hex>`) when present. */
  readonly designHash?: string;
}

/**
 * 1.92 input edge: the canonical input ref plus the additive sketch target
 * fields. `expectedKind` is widened to the sketch vocabulary; a feature
 * source still only accepts a `BodyKind` (cross-row checked). The explicit
 * revision pin is the feature `OutputRevision` for feature sources and the
 * independent `SketchOutputRevision` for canonical sketch sources.
 */
export interface HistoryRowInputRefV192
  extends Omit<HistoryRowInputRef, 'expectedKind' | 'expectedOutputRevision'> {
  readonly expectedKind?: BodyKind | SketchOutputPortKind;
  readonly expectedOutputRevision?: OutputRevision | SketchOutputRevision;
  readonly sourceRegionRef?: SketchSourceRegionRefV1;
  readonly sourceCurveId?: CurveId;
  readonly sourceVertexId?: SketchVertexId;
}

/**
 * Canonical 1.92 row: the existing `HistoryRow` with an optional `sketchId`
 * owner (only `rowKind === 'sketch'`) and the widened output/input unions.
 * No field of the 1.91 `HistoryRow` changes meaning.
 */
export interface HistoryRowV192
  extends Omit<HistoryRow, 'inputs' | 'outputs'> {
  readonly sketchId?: SketchId;
  readonly inputs: readonly HistoryRowInputRefV192[];
  readonly outputs: readonly HistoryRowOutputRefV192[];
}

/**
 * 1.92 sketch-owned port. `ownerKind` is the explicit wire discriminant:
 * `SketchId` and `FeatureInstanceId` are the same string format, so the owner
 * kind can never be inferred from the id text.
 */
export interface HistoryPortV192 {
  readonly ownerKind: 'sketchId';
  readonly sketchId: SketchId;
  readonly portId: string;
  /** Sketch output generation; independent from the feature `OutputRevision`. */
  readonly revision: SketchOutputRevision;
  readonly kind: SketchOutputPortKind;
  readonly cardinality: HistoryPortCardinalityV1;
  readonly role: HistoryPortRole;
}

/** 1.92 row port union: feature-owned `HistoryPortV1` | sketch `HistoryPortV192`. */
export type HistoryTreePortV192 = HistoryPortV1 | HistoryPortV192;

/**
 * Tree row: the canonical 1.92 row plus its 1:1 port projection. Feature rows
 * keep 1.91 port rules; sketch rows use the sketch port rules.
 */
export interface HistorySketchTreeRowV192 {
  readonly row: HistoryRowV192;
  readonly ports: readonly HistoryTreePortV192[];
}

/**
 * Additive read result used only when canonical sketch rows are present.
 * `schemaVersion` is `history-tree-read/2` and `contractVersion` is
 * `map-history-sketch-owner/1` (both exported constants; D-EX-5).
 *
 * The envelope is a strict superset of `HistoryTreeReadResultV1`: `base`,
 * `deferredRows`, `legacyRows`, `order`, `display`, `diagnostics` and `source`
 * keep the V1 shape and semantics, while `rows` carries canonical 1.92 rows.
 */
export interface HistorySketchTreeReadResultV192 {
  readonly schemaVersion: typeof HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION;
  readonly contractVersion: typeof HISTORY_SKETCH_OWNER_SCHEMA_VERSION;
  /** Pinned read base (`map-history-preview-base/1`; same V1 shape/parser). */
  readonly base: HistoryTreeReadBaseV1;
  /** Canonical rows (feature/sketch/plane/variable; no legacy rows). */
  readonly rows: readonly HistorySketchTreeRowV192[];
  /** Canonical rows of the five deferred kinds; never silently dropped. */
  readonly deferredRows: readonly DeferredHistoryTreeRowV1[];
  /** Legacy-only projection rows; never promoted to canonical rows. */
  readonly legacyRows: readonly LegacyHistoryRowV1[];
  /**
   * Unified display order: canonical rows by `historyPosition`, then deferred
   * rows by `historyPosition`, then legacy projection rows (V1 rule).
   */
  readonly order: readonly RowId[];
  /** Display-only metadata, exactly one entry per rowId in `order`. */
  readonly display: readonly HistoryTreeDisplayV1[];
  /** Non-fatal read diagnostics; empty on a clean read. */
  readonly diagnostics: readonly QueryDiagnostic[];
  /** Honest classification of the input representation. */
  readonly source: HistoryTreeReadSourceV1;
}

/**
 * Pure input for `buildHistorySketchTreeReadResultV192` (V1-aligned).
 * Row/display/diagnostic arrays are accepted as raw wire values: the builder
 * is a strict parser and never trusts an unchecked typed value.
 */
export interface HistorySketchTreeReadBuildInputV192 {
  readonly base: unknown;
  readonly canonicalRows?: readonly unknown[];
  readonly deferredRows?: readonly unknown[];
  readonly legacyRows?: readonly unknown[];
  readonly display?: readonly unknown[];
  readonly diagnostics?: readonly unknown[];
}

// =============================================================================
// Strict parsing primitives (local; 1.91 modules stay untouched)
// =============================================================================

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (!isRecord(value)) return false;
  if (value === Object.prototype) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

/** Own enumerable data properties only, copied into a null-prototype record. */
function snapshotRecord(
  value: unknown,
  path: string,
  code: HistorySketchOwnerErrorCode,
): Record<string, unknown> {
  if (!isPlainObject(value)) {
    throw new HistorySketchOwnerContractError(code, path, 'Expected a plain object');
  }
  const normalized: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(value)) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (descriptor === undefined || !('value' in descriptor) || !descriptor.enumerable) {
      throw new HistorySketchOwnerContractError(
        code,
        `${path}.${key}`,
        'Contract fields must be own enumerable data properties',
      );
    }
    normalized[key] = descriptor.value;
  }
  return normalized;
}

function rejectUnknownKeys(
  value: Record<string, unknown>,
  allowed: readonly string[],
  path: string,
  code: HistorySketchOwnerErrorCode,
): void {
  const allowedSet = new Set(allowed);
  for (const key of Object.keys(value)) {
    if (allowedSet.has(key)) continue;
    throw new HistorySketchOwnerContractError(code, `${path}.${key}`, `Unknown field "${key}"`);
  }
}

function expectArray(
  value: unknown,
  path: string,
  code: HistorySketchOwnerErrorCode,
): readonly unknown[] {
  if (!Array.isArray(value)) {
    throw new HistorySketchOwnerContractError(code, path, 'Expected an array');
  }
  for (let index = 0; index < value.length; index++) {
    if (!(index in value) || value[index] === undefined) {
      throw new HistorySketchOwnerContractError(
        code,
        `${path}[${index}]`,
        'Sparse or undefined array items are not canonical JSON',
      );
    }
  }
  return value;
}

function expectNonEmptyString(
  value: unknown,
  path: string,
  code: HistorySketchOwnerErrorCode,
): string {
  if (typeof value !== 'string' || value.length === 0) {
    throw new HistorySketchOwnerContractError(code, path, 'Expected a non-empty string');
  }
  return value;
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function expectNonNegativeInteger(
  value: unknown,
  path: string,
  code: HistorySketchOwnerErrorCode,
): number {
  if (!isNonNegativeInteger(value)) {
    throw new HistorySketchOwnerContractError(code, path, 'Expected a non-negative integer');
  }
  return value;
}

function expectEnum<T extends string>(
  value: unknown,
  allowed: readonly T[],
  path: string,
  code: HistorySketchOwnerErrorCode,
): T {
  if (typeof value !== 'string' || !(allowed as readonly string[]).includes(value)) {
    throw new HistorySketchOwnerContractError(
      code,
      path,
      `Expected one of: ${allowed.join(', ')}`,
    );
  }
  return value as T;
}

function isSketchKind(value: unknown): value is SketchOutputPortKind {
  return typeof value === 'string' && SKETCH_KIND_SET.has(value);
}

function expectSketchKind(
  value: unknown,
  path: string,
  code: HistorySketchOwnerErrorCode,
): SketchOutputPortKind {
  if (!isSketchKind(value)) {
    throw new HistorySketchOwnerContractError(
      code,
      path,
      `Expected one of: ${SKETCH_OUTPUT_PORT_KINDS.join(', ')}`,
    );
  }
  return value;
}

function expectSketchPortId(
  value: unknown,
  path: string,
): SketchOutputPortId {
  let portId: string;
  try {
    portId = parseHistoryPortIdV1(value, path);
  } catch (error) {
    if (error instanceof HistoryPortSchemaError) {
      throw new HistorySketchOwnerContractError(
        'history/sketch-invalid-port',
        error.path,
        error.message,
      );
    }
    throw error;
  }
  if (!SKETCH_PORT_ID_SET.has(portId)) {
    throw new HistorySketchOwnerContractError(
      'history/sketch-invalid-port',
      path,
      `Sketch port id must be one of: ${SKETCH_OUTPUT_PORT_IDS.join(', ')}`,
    );
  }
  return portId as SketchOutputPortId;
}

function expectSketchIdValue(value: unknown, path: string): SketchId {
  try {
    return parseSketchId(value, path);
  } catch (error) {
    if (error instanceof PersistentRefError) {
      throw new HistorySketchOwnerContractError(
        'history/sketch-invalid-id',
        error.path,
        error.message,
      );
    }
    throw error;
  }
}

function expectRegionIdValue(value: unknown, path: string): RegionId {
  try {
    return parseRegionId(value, path);
  } catch (error) {
    if (error instanceof PersistentRefError) {
      throw new HistorySketchOwnerContractError(
        'history/sketch-invalid-source-region-ref',
        error.path,
        error.message,
      );
    }
    throw error;
  }
}

function expectCurveIdValue(value: unknown, path: string): CurveId {
  try {
    return parseCurveId(value, path);
  } catch (error) {
    if (error instanceof PersistentRefError) {
      throw new HistorySketchOwnerContractError(
        'history/sketch-invalid-source-item-ref',
        error.path,
        error.message,
      );
    }
    throw error;
  }
}

function expectSketchVertexIdValue(value: unknown, path: string): SketchVertexId {
  try {
    return parseSketchVertexId(value, path);
  } catch (error) {
    if (error instanceof PersistentRefError) {
      throw new HistorySketchOwnerContractError(
        'history/sketch-invalid-source-item-ref',
        error.path,
        error.message,
      );
    }
    throw error;
  }
}

function expectSketchScope(value: unknown, path: string): UnpinnedRefScope {
  try {
    return parseStrictUnpinnedRefScope(value, path);
  } catch (error) {
    if (error instanceof UnpinnedRefScopeContractError) {
      const code: HistoryContractErrorCode =
        error.reason === 'legacy-field'
          ? 'output/legacy-identity-field'
          : 'output/invalid-scope';
      throw new HistorySketchOwnerContractError(code, error.path, error.message);
    }
    throw error;
  }
}

function expectSketchRevision(
  value: unknown,
  path: string,
  code: HistorySketchOwnerIssueCode,
): SketchOutputRevision {
  try {
    return parseSketchOutputRevision(value, path);
  } catch (error) {
    if (error instanceof HistorySketchOwnerContractError) {
      throw new HistorySketchOwnerContractError(code, error.path, error.message);
    }
    throw error;
  }
}

function diagnosticOf(
  error:
    | HistorySketchOwnerContractError
    | HistorySchemaError
    | HistoryContractError
    | HistoryPortSchemaError,
): QueryDiagnostic {
  return diagnostic(error.code, error.message, error.path);
}

function failure<T extends {
  ok: boolean;
  code: HistorySketchOwnerErrorCode | null;
  diagnostics: QueryDiagnostic[];
}>(base: T, error: unknown): T {
  if (
    error instanceof HistorySketchOwnerContractError ||
    error instanceof HistorySchemaError ||
    error instanceof HistoryContractError ||
    error instanceof HistoryPortSchemaError
  ) {
    return { ...base, ok: false, code: error.code, diagnostics: [diagnosticOf(error)] };
  }
  const message = error instanceof Error ? error.message : 'unknown error';
  return {
    ...base,
    ok: false,
    code: 'history/sketch-invalid-read-result',
    diagnostics: [diagnostic('history/sketch-invalid-read-result', message)],
  };
}

// =============================================================================
// Sketch output ref
// =============================================================================

const SKETCH_OUTPUT_REF_KEYS = [
  'scope',
  'sketchId',
  'portId',
  'outputRevision',
  'kind',
] as const;

/** Strictly parse one sketch output read projection. */
export function parseSketchOutputRefV1(
  value: unknown,
  path = 'sketchOutputRef',
): SketchOutputRefV1 {
  const code = 'history/sketch-invalid-output' as const;
  const obj = snapshotRecord(value, path, code);
  rejectUnknownKeys(obj, SKETCH_OUTPUT_REF_KEYS, path, code);

  const scope = expectSketchScope(obj.scope, `${path}.scope`);
  const sketchId = expectSketchIdValue(obj.sketchId, `${path}.sketchId`);
  const portId = expectSketchPortId(obj.portId, `${path}.portId`);
  const outputRevision = expectSketchRevision(
    obj.outputRevision,
    `${path}.outputRevision`,
    code,
  );
  const kind = expectSketchKind(obj.kind, `${path}.kind`, code);
  const expectedKind = SKETCH_PORT_KIND_BY_ID[portId];
  if (kind !== expectedKind) {
    throw new HistorySketchOwnerContractError(
      code,
      `${path}.kind`,
      `Sketch port "${portId}" carries kind "${expectedKind}", not "${kind}"`,
    );
  }
  return { scope, sketchId, portId, outputRevision, kind };
}

export function isSketchOutputRefV1(value: unknown): value is SketchOutputRefV1 {
  try {
    parseSketchOutputRefV1(value);
    return true;
  } catch {
    return false;
  }
}

/**
 * Explicit owner-kind discriminant for the 1.92 output union. The id text
 * alone can never distinguish `SketchId` from `FeatureInstanceId`.
 */
export function outputRefOwnerKindV192(
  ref: HistoryOutputRefV192,
): 'featureInstanceId' | 'sketchId' {
  return 'sketchId' in ref ? 'sketchId' : 'featureInstanceId';
}

// =============================================================================
// Sketch port
// =============================================================================

const SKETCH_PORT_KEYS = [
  'ownerKind',
  'sketchId',
  'portId',
  'revision',
  'kind',
  'cardinality',
  'role',
] as const;

function expectSketchCardinality(
  value: unknown,
  path: string,
): HistoryPortCardinalityV1 {
  const code = 'history/sketch-invalid-port' as const;
  const obj = snapshotRecord(value, path, code);
  rejectUnknownKeys(obj, ['min', 'max'], path, code);
  if (obj.min !== 0) {
    throw new HistorySketchOwnerContractError(
      code,
      `${path}.min`,
      'Sketch port cardinality min must be 0',
    );
  }
  if (obj.max !== null) {
    throw new HistorySketchOwnerContractError(
      code,
      `${path}.max`,
      'Sketch port cardinality max must be null (empty or unbounded)',
    );
  }
  return { min: 0, max: null };
}

/** Strictly parse one sketch-owned port projection. */
export function parseHistoryPortV192(
  value: unknown,
  path = 'port',
): HistoryPortV192 {
  const code = 'history/sketch-invalid-port' as const;
  const obj = snapshotRecord(value, path, code);
  rejectUnknownKeys(obj, SKETCH_PORT_KEYS, path, code);

  if (obj.ownerKind !== 'sketchId') {
    throw new HistorySketchOwnerContractError(
      'history/sketch-port-owner-mismatch',
      `${path}.ownerKind`,
      'A sketch port requires ownerKind "sketchId"',
    );
  }
  const sketchId = expectSketchIdValue(obj.sketchId, `${path}.sketchId`);
  const portId = expectSketchPortId(obj.portId, `${path}.portId`);
  const revision = expectSketchRevision(obj.revision, `${path}.revision`, code);
  const kind = expectSketchKind(obj.kind, `${path}.kind`, code);
  const expectedKind = SKETCH_PORT_KIND_BY_ID[portId];
  if (kind !== expectedKind) {
    throw new HistorySketchOwnerContractError(
      code,
      `${path}.kind`,
      `Sketch port "${portId}" carries kind "${expectedKind}", not "${kind}"`,
    );
  }
  const cardinality = expectSketchCardinality(obj.cardinality, `${path}.cardinality`);
  const role = expectEnum(
    obj.role,
    HISTORY_PORT_ROLES,
    `${path}.role`,
    code,
  );
  if (role !== SKETCH_PORT_ROLE) {
    throw new HistorySketchOwnerContractError(
      code,
      `${path}.role`,
      'Sketch ports have no main output; role must be "additional"',
    );
  }
  return { ownerKind: 'sketchId', sketchId, portId, revision, kind, cardinality, role };
}

export function isHistoryPortV192(value: unknown): value is HistoryPortV192 {
  if (!isPlainObject(value)) return false;
  if (!Object.hasOwn(value, 'ownerKind')) return false;
  try {
    parseHistoryPortV192(value);
    return true;
  } catch {
    return false;
  }
}

function parseHistoryTreePortV192(
  value: unknown,
  path: string,
): HistoryTreePortV192 {
  // `ownerKind` is the explicit discriminator. A feature port keeps the 1.91
  // parser and therefore the 1.91 exact codes.
  if (isPlainObject(value) && Object.hasOwn(value, 'ownerKind')) {
    return parseHistoryPortV192(value, path);
  }
  return parseHistoryPortV1(value, path);
}

// =============================================================================
// Input edges (additive sketch target fields)
// =============================================================================

const SOURCE_REGION_REF_KEYS = [
  'regionId',
  'signature',
  'sketchRevision',
  'designHash',
] as const;

function parseSourceRegionRefV1(
  value: unknown,
  path: string,
): SketchSourceRegionRefV1 {
  const code = 'history/sketch-invalid-source-region-ref' as const;
  const obj = snapshotRecord(value, path, code);
  rejectUnknownKeys(obj, SOURCE_REGION_REF_KEYS, path, code);

  const regionId = expectRegionIdValue(obj.regionId, `${path}.regionId`);
  const signature = obj.signature === undefined
    ? undefined
    : expectNonEmptyString(obj.signature, `${path}.signature`, code);
  const sketchRevision = obj.sketchRevision === undefined
    ? undefined
    : expectNonNegativeInteger(obj.sketchRevision, `${path}.sketchRevision`, code);
  let designHash: string | undefined;
  if (obj.designHash !== undefined) {
    if (
      typeof obj.designHash !== 'string' ||
      !SKETCH_REGION_DESIGN_HASH_PATTERN.test(obj.designHash)
    ) {
      throw new HistorySketchOwnerContractError(
        code,
        `${path}.designHash`,
        'designHash must be sha256:<64 lowercase hex>',
      );
    }
    designHash = obj.designHash;
  }
  return {
    regionId,
    ...(signature === undefined ? {} : { signature }),
    ...(sketchRevision === undefined ? {} : { sketchRevision }),
    ...(designHash === undefined ? {} : { designHash }),
  };
}

/** 1.92-only input fields plus the sketch expected-kind widening. */
interface InputExtrasV192 {
  readonly expectedKind?: SketchOutputPortKind;
  readonly sourceRegionRef?: SketchSourceRegionRefV1;
  readonly sourceCurveId?: CurveId;
  readonly sourceVertexId?: SketchVertexId;
}

function hasSketchInputExtras(extras: InputExtrasV192): boolean {
  return (
    extras.expectedKind !== undefined ||
    extras.sourceRegionRef !== undefined ||
    extras.sourceCurveId !== undefined ||
    extras.sourceVertexId !== undefined
  );
}

/**
 * Parse the additive fields of one raw input entry. Base fields are left to
 * the canonical 1.91 `parseHistoryRow` via the shadow row, so their error
 * codes/messages stay unchanged.
 */
function parseInputExtrasV192(
  raw: Record<string, unknown>,
  path: string,
): InputExtrasV192 {
  const hasRegion = Object.hasOwn(raw, 'sourceRegionRef');
  const hasCurve = Object.hasOwn(raw, 'sourceCurveId');
  const hasVertex = Object.hasOwn(raw, 'sourceVertexId');
  const selectorCount = (hasRegion ? 1 : 0) + (hasCurve ? 1 : 0) + (hasVertex ? 1 : 0);
  if (selectorCount > 1) {
    throw new HistorySketchOwnerContractError(
      'history/sketch-invalid-source-item-ref',
      path,
      'An input edge names at most one sketch item selector (region/curve/vertex)',
    );
  }
  const rawExpectedKind = raw.expectedKind;
  const expectedKind = isSketchKind(rawExpectedKind) ? rawExpectedKind : undefined;
  return {
    ...(expectedKind === undefined ? {} : { expectedKind }),
    ...(hasRegion
      ? { sourceRegionRef: parseSourceRegionRefV1(raw.sourceRegionRef, `${path}.sourceRegionRef`) }
      : {}),
    ...(hasCurve
      ? { sourceCurveId: expectCurveIdValue(raw.sourceCurveId, `${path}.sourceCurveId`) }
      : {}),
    ...(hasVertex
      ? { sourceVertexId: expectSketchVertexIdValue(raw.sourceVertexId, `${path}.sourceVertexId`) }
      : {}),
  };
}

/** Remove the 1.92-only fields before delegating base input parsing. */
function shadowInputRecord(
  raw: Record<string, unknown>,
  extras: InputExtrasV192,
): Record<string, unknown> {
  const shadow: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(raw)) {
    if (
      key === 'sourceRegionRef' ||
      key === 'sourceCurveId' ||
      key === 'sourceVertexId'
    ) {
      continue;
    }
    if (key === 'expectedKind' && extras.expectedKind !== undefined) continue;
    shadow[key] = raw[key];
  }
  return shadow;
}

function toBaseInput(input: HistoryRowInputRefV192): Record<string, unknown> {
  const base: Record<string, unknown> = {
    inputId: input.inputId,
    sourceRowId: input.sourceRowId,
    portId: input.portId,
  };
  if (input.optional !== undefined) base.optional = input.optional;
  if (input.expectedOutputRevision !== undefined) {
    base.expectedOutputRevision = input.expectedOutputRevision;
  }
  if (input.expectedKind !== undefined && !isSketchKind(input.expectedKind)) {
    base.expectedKind = input.expectedKind;
  }
  if (input.sourceInstancePath !== undefined) base.sourceInstancePath = input.sourceInstancePath;
  return base;
}

function hasSketchItem(input: HistoryRowInputRefV192): boolean {
  return (
    input.sourceRegionRef !== undefined ||
    input.sourceCurveId !== undefined ||
    input.sourceVertexId !== undefined
  );
}

// =============================================================================
// Sketch output entry (row output wrapper)
// =============================================================================

const SKETCH_OUTPUT_ENTRY_KEYS = [
  'portId',
  'output',
  'validity',
  'lastHealthyOutputRevision',
] as const;

function parseSketchOutputEntryV192(
  value: unknown,
  path: string,
): HistoryRowOutputRefV192 {
  const code = 'history/sketch-invalid-output' as const;
  const obj = snapshotRecord(value, path, code);
  rejectUnknownKeys(obj, SKETCH_OUTPUT_ENTRY_KEYS, path, code);

  const portId = expectNonEmptyString(obj.portId, `${path}.portId`, code);
  const output = parseSketchOutputRefV1(obj.output, `${path}.output`);
  if (output.portId !== portId) {
    throw new HistorySketchOwnerContractError(
      code,
      `${path}.portId`,
      'Declared portId must match output.portId',
    );
  }
  const validity = expectEnum(
    obj.validity,
    OUTPUT_VALIDITIES,
    `${path}.validity`,
    code,
  );
  const lastHealthyOutputRevision = obj.lastHealthyOutputRevision === undefined
    ? undefined
    : expectSketchRevision(obj.lastHealthyOutputRevision, `${path}.lastHealthyOutputRevision`, code);
  if (
    lastHealthyOutputRevision !== undefined &&
    lastHealthyOutputRevision >= output.outputRevision
  ) {
    throw new HistorySketchOwnerContractError(
      code,
      `${path}.lastHealthyOutputRevision`,
      'lastHealthyOutputRevision must precede the current outputRevision',
    );
  }
  return {
    portId,
    output,
    validity,
    ...(lastHealthyOutputRevision === undefined ? {} : { lastHealthyOutputRevision }),
  };
}

/** True when the raw output entry's `output` member names a sketch owner. */
function rawEntryHasSketchOutput(entry: Record<string, unknown>): boolean {
  const output = entry.output;
  return isPlainObject(output) && Object.hasOwn(output, 'sketchId');
}

// =============================================================================
// 1.92 row parsing (1.91 shadow delegation)
// =============================================================================

/**
 * Build the 1.91 shadow row: every 1.92-only field is removed/neutralized so
 * `parseHistoryRow` applies the exact canonical 1.91 rules. Unknown top-level
 * keys are intentionally not pre-rejected here; the canonical parser keeps
 * ownership of the unknown-key/legacy-field codes.
 */
function buildShadowRow(
  obj: Record<string, unknown>,
  shadowInputs: readonly unknown[] | undefined,
  shadowOutputs: unknown,
  replaceOutputs: boolean,
): Record<string, unknown> {
  const shadow: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  for (const key of Object.keys(obj)) {
    if (key === 'sketchId') continue;
    if (key === 'inputs' && shadowInputs !== undefined) {
      shadow.inputs = shadowInputs;
      continue;
    }
    if (key === 'outputs' && replaceOutputs) {
      shadow.outputs = shadowOutputs;
      continue;
    }
    shadow[key] = obj[key];
  }
  return shadow;
}

/**
 * Strictly parse one 1.92 canonical row.
 *
 * Rows without any 1.92 field are fully handled by the canonical
 * `parseHistoryRow` (their parse result is the same shape/value as 1.91).
 * Rows with a `sketchId`, sketch outputs or extended input edges run the 1.92
 * owner/port/input rules on top of the same canonical core.
 */
export function parseHistoryRowV192(value: unknown, path = 'row'): HistoryRowV192 {
  const obj = snapshotRecord(value, path, 'history/invalid-row');

  let sketchId: SketchId | undefined;
  if (obj.sketchId !== undefined) {
    sketchId = expectSketchIdValue(obj.sketchId, `${path}.sketchId`);
  }

  const rawKind = obj.rowKind;
  const sketchMode = rawKind === 'sketch';
  const knownNonSketchKind =
    typeof rawKind === 'string' &&
    (HISTORY_ROW_KINDS as readonly string[]).includes(rawKind) &&
    rawKind !== 'sketch';

  if (sketchId !== undefined && knownNonSketchKind) {
    throw new HistorySketchOwnerContractError(
      'history/sketch-non-sketch-row-owner',
      `${path}.sketchId`,
      `A ${String(rawKind)} row cannot carry the sketch owner sketchId`,
    );
  }

  // Inputs: strip/parse 1.92-only fields; everything else is delegated.
  const inputExtras = new Map<number, InputExtrasV192>();
  let shadowInputs: unknown[] | undefined;
  if (Array.isArray(obj.inputs)) {
    shadowInputs = obj.inputs.map((entry, index) => {
      if (!isPlainObject(entry)) return entry;
      const raw = snapshotRecord(entry, `${path}.inputs[${index}]`, 'history/invalid-input');
      const extras = parseInputExtrasV192(raw, `${path}.inputs[${index}]`);
      if (!hasSketchInputExtras(extras)) return raw;
      inputExtras.set(index, extras);
      return shadowInputRecord(raw, extras);
    });
  }

  // Outputs: sketch rows project sketch refs; non-sketch rows keep feature
  // refs and reject a sketch discriminant up front.
  const sketchOutputs: HistoryRowOutputRefV192[] = [];
  let shadowOutputs: unknown = obj.outputs;
  let replaceOutputs = false;
  if (sketchMode) {
    if (Array.isArray(obj.outputs)) {
      for (const [index, entry] of obj.outputs.entries()) {
        const outputPath = `${path}.outputs[${index}]`;
        // Snapshot the wrapper first so an accessor `output` is never invoked
        // while the feature/sketch discriminant is being inspected.
        const snapshot = isPlainObject(entry)
          ? snapshotRecord(entry, outputPath, 'history/sketch-invalid-output')
          : entry;
        if (
          isPlainObject(snapshot) &&
          isPlainObject(snapshot.output) &&
          Object.hasOwn(snapshot.output, 'featureId')
        ) {
          throw new HistorySketchOwnerContractError(
            'history/sketch-feature-output-on-sketch-row',
            `${outputPath}.output`,
            'A sketch row cannot own a feature output',
          );
        }
        sketchOutputs.push(parseSketchOutputEntryV192(snapshot, outputPath));
      }
      shadowOutputs = [];
      replaceOutputs = true;
    }
  } else if (knownNonSketchKind && Array.isArray(obj.outputs)) {
    shadowOutputs = obj.outputs.map((entry, index) => {
      if (!isPlainObject(entry)) return entry;
      const raw = snapshotRecord(entry, `${path}.outputs[${index}]`, 'history/invalid-output');
      if (rawEntryHasSketchOutput(raw)) {
        throw new HistorySketchOwnerContractError(
          'history/sketch-output-on-non-sketch-row',
          `${path}.outputs[${index}].output`,
          'A non-sketch row cannot own a sketch output',
        );
      }
      return raw;
    });
    replaceOutputs = true;
  }

  const shadow = buildShadowRow(obj, shadowInputs, shadowOutputs, replaceOutputs);
  const baseRow: HistoryRow = parseHistoryRow(shadow, path);

  // Merge the 1.92 input extras back in original order. The canonical parser
  // parsed the same number of (shadow) inputs, so index mapping is exact.
  const inputs: HistoryRowInputRefV192[] = baseRow.inputs.map((input, index) => {
    const extras = inputExtras.get(index);
    if (extras === undefined) return input;
    return { ...input, ...extras };
  });

  let outputs: readonly HistoryRowOutputRefV192[];
  if (baseRow.rowKind === 'sketch') {
    if (sketchId === undefined) {
      throw new HistorySketchOwnerContractError(
        'history/sketch-missing-id',
        `${path}.sketchId`,
        'A canonical sketch row requires exactly one sketchId owner; a legacy sketch cannot enter canonical rows',
      );
    }
    if (baseRow.featureInstanceId !== undefined) {
      throw new HistorySketchOwnerContractError(
        'history/sketch-row-feature-owner',
        `${path}.featureInstanceId`,
        'A sketch row must not carry featureInstanceId; owners are exclusive',
      );
    }
    const seenPorts = new Set<string>();
    for (const [index, entry] of sketchOutputs.entries()) {
      if (seenPorts.has(entry.portId)) {
        throw new HistorySketchOwnerContractError(
          'history/duplicate-output-port',
          `${path}.outputs[${index}].portId`,
          `Duplicate output port ${entry.portId}`,
        );
      }
      seenPorts.add(entry.portId);
      const output = entry.output as SketchOutputRefV1;
      if (output.sketchId !== sketchId) {
        throw new HistorySketchOwnerContractError(
          'history/sketch-output-owner-mismatch',
          `${path}.outputs[${index}].output.sketchId`,
          'Sketch output owner must equal the owning row sketchId',
        );
      }
    }
    // The canonical parser validated status against the (empty) shadow output
    // list, so the sketch-specific output/status invariant is re-applied here.
    if (baseRow.status !== 'active' && sketchOutputs.some((entry) => entry.validity === 'valid')) {
      throw new HistorySketchOwnerContractError(
        'history/status-mismatch',
        `${path}.outputs`,
        `${baseRow.status} rows cannot expose a valid current output`,
      );
    }
    outputs = sketchOutputs;
  } else {
    if (sketchId !== undefined) {
      throw new HistorySketchOwnerContractError(
        'history/sketch-non-sketch-row-owner',
        `${path}.sketchId`,
        `A ${baseRow.rowKind} row cannot carry the sketch owner sketchId`,
      );
    }
    outputs = baseRow.outputs;
  }

  return {
    ...baseRow,
    ...(sketchId === undefined ? {} : { sketchId }),
    inputs,
    outputs,
  };
}

/** Result-oriented wrapper for one 1.92 row. */
export function validateHistoryRowV192(
  value: unknown,
  path = 'row',
): HistorySketchRowValidationResultV192 {
  const base: HistorySketchRowValidationResultV192 = {
    ok: false,
    code: null,
    diagnostics: [],
  };
  try {
    return { ok: true, code: null, diagnostics: [], row: parseHistoryRowV192(value, path) };
  } catch (error) {
    return failure(base, error);
  }
}

// =============================================================================
// 1.92 cross-row validation
// =============================================================================

function baseRowForValidation(
  row: HistoryRowV192,
  inputs: readonly HistoryRowInputRefV192[],
): Record<string, unknown> {
  const base: Record<string, unknown> = {
    rowId: row.rowId,
    historyPosition: row.historyPosition,
    rowKind: row.rowKind,
    status: row.status,
    inputs: inputs.map(toBaseInput),
    outputs: row.rowKind === 'sketch' ? [] : row.outputs,
    suppression: row.suppression,
    rollback: row.rollback,
  };
  if (row.featureInstanceId !== undefined) base.featureInstanceId = row.featureInstanceId;
  if (row.definition !== undefined) base.definition = row.definition;
  if (row.instancePath !== undefined) base.instancePath = row.instancePath;
  if (row.fault !== undefined) base.fault = row.fault;
  if (row.pending !== undefined) base.pending = row.pending;
  return base;
}

function rowsFailureV192(
  code: HistorySketchOwnerErrorCode,
  message: string,
  path: string,
  details: Record<string, unknown> | undefined,
  rows: readonly HistoryRowV192[],
  order: readonly RowId[],
  positions: Record<string, number>,
): HistorySketchRowsValidationResultV192 {
  return {
    ok: false,
    code,
    diagnostics: [diagnostic(code, message, path, details)],
    rows: [...rows],
    order: [...order],
    historyPositions: positions,
  };
}

function validateParsedHistoryRowsV192(
  rows: readonly HistoryRowV192[],
): HistorySketchRowsValidationResultV192 {
  const byId = new Map<string, HistoryRowV192>();
  for (const row of rows) byId.set(row.rowId, row);

  // The canonical cross-row authority sees a 1.91 shadow of every row:
  // - sketch rows expose no outputs (their ports/status are re-checked below);
  // - sketch-target input edges are removed (the 1.92 checks own them);
  // - 1.92-only input fields are stripped.
  // Everything else (rowId/position uniqueness, featureInstanceId uniqueness,
  // cascade/pending, producer-before-consumer, feature port/kind/revision
  // pins, instance paths, source status/validity) stays exactly 1.91.
  const shadowRows = rows.map((row) => {
    const retainedInputs = row.inputs.filter(
      (input) => byId.get(input.sourceRowId)?.rowKind !== 'sketch',
    );
    return baseRowForValidation(row, retainedInputs);
  });
  const canonical = validateHistoryRows(shadowRows);
  if (!canonical.ok) {
    return {
      ok: false,
      code: canonical.code,
      diagnostics: canonical.diagnostics,
      rows: [...rows],
      order: canonical.order,
      historyPositions: canonical.historyPositions,
    };
  }

  const order = canonical.order;
  const positions = canonical.historyPositions;

  // SketchId is a tree-wide identity, parallel to FeatureInstanceId.
  const sketchIds = new Set<string>();
  for (const row of rows) {
    if (row.sketchId === undefined) continue;
    if (sketchIds.has(row.sketchId)) {
      return rowsFailureV192(
        'history/sketch-duplicate-id',
        `Duplicate SketchId ${row.sketchId}`,
        `rows.${row.rowId}.sketchId`,
        { sketchId: row.sketchId },
        rows,
        order,
        positions,
      );
    }
    sketchIds.add(row.sketchId);
  }

  const sorted = [...rows].sort((left, right) => left.historyPosition - right.historyPosition);
  for (const row of sorted) {
    for (const input of row.inputs) {
      const source = byId.get(input.sourceRowId);
      // Unknown/self/forward references for retained 1.91 edges were already
      // rejected by the canonical validator. A sketch source is only possible
      // here for an existing row.
      if (source === undefined) continue;
      const inputPath = `rows.${row.rowId}.inputs.${input.inputId}`;

      if (source.rowKind !== 'sketch') {
        if (hasSketchItem(input)) {
          return rowsFailureV192(
            'history/sketch-item-on-feature-source',
            'Sketch item fields are only valid when the source row is a canonical sketch',
            inputPath,
            { sourceRowId: source.rowId, sourceRowKind: source.rowKind },
            rows,
            order,
            positions,
          );
        }
        if (isSketchKind(input.expectedKind)) {
          return rowsFailureV192(
            'history/sketch-expected-kind-owner-mismatch',
            'A sketch expectedKind can only target a canonical sketch port',
            inputPath,
            {
              sourceRowId: source.rowId,
              sourceRowKind: source.rowKind,
              expectedKind: input.expectedKind,
            },
            rows,
            order,
            positions,
          );
        }
        // Feature source: the canonical validator checked the edge.
        continue;
      }

      // --- sketch source edge (excluded from the 1.91 shadow validator) ---
      if (input.sourceRowId === row.rowId) {
        return rowsFailureV192(
          'history/self-reference',
          'A row cannot consume its own output',
          inputPath,
          { sourceRowId: input.sourceRowId },
          rows,
          order,
          positions,
        );
      }
      if (source.historyPosition >= row.historyPosition) {
        return rowsFailureV192(
          'history/forward-reference',
          'A producer must precede its consumer in history order',
          inputPath,
          {
            sourceRowId: input.sourceRowId,
            sourceHistoryPosition: source.historyPosition,
            targetHistoryPosition: row.historyPosition,
          },
          rows,
          order,
          positions,
        );
      }
      if (input.sourceInstancePath !== undefined) {
        return rowsFailureV192(
          'history/sketch-source-instance-path',
          'Sketch outputs are not feature instances and have no instance path',
          inputPath,
          { sourceRowId: input.sourceRowId },
          rows,
          order,
          positions,
        );
      }
      if (input.expectedOutputRevision === undefined) {
        return rowsFailureV192(
          'history/sketch-missing-output-revision-pin',
          'Consuming a persistent sketch output requires an explicit expectedOutputRevision pin',
          inputPath,
          { sourceRowId: input.sourceRowId, portId: input.portId },
          rows,
          order,
          positions,
        );
      }
      const sourceOutput = source.outputs.find((entry) => entry.portId === input.portId);
      if (sourceOutput === undefined) {
        return rowsFailureV192(
          'history/unknown-source-port',
          `Source ${input.sourceRowId} has no output port ${input.portId}`,
          inputPath,
          { sourceRowId: input.sourceRowId, portId: input.portId },
          rows,
          order,
          positions,
        );
      }
      if (input.expectedKind !== undefined && input.expectedKind !== sourceOutput.output.kind) {
        return rowsFailureV192(
          'history/port-type-mismatch',
          'Consumer expects a different typed port',
          inputPath,
          {
            sourceRowId: input.sourceRowId,
            portId: input.portId,
            expectedKind: input.expectedKind,
            actualKind: sourceOutput.output.kind,
          },
          rows,
          order,
          positions,
        );
      }
      if (input.expectedOutputRevision !== sourceOutput.output.outputRevision) {
        return rowsFailureV192(
          'history/output-revision-mismatch',
          'Consumer revision pin does not match the source output revision',
          inputPath,
          {
            sourceRowId: input.sourceRowId,
            portId: input.portId,
            expectedOutputRevision: input.expectedOutputRevision,
            actualOutputRevision: sourceOutput.output.outputRevision,
          },
          rows,
          order,
          positions,
        );
      }
      if (
        input.sourceRegionRef !== undefined &&
        sourceOutput.output.kind !== 'region'
      ) {
        return rowsFailureV192(
          'history/sketch-source-item-kind-mismatch',
          'sourceRegionRef requires a region port',
          `${inputPath}.sourceRegionRef`,
          { sourceRowId: input.sourceRowId, portId: input.portId, actualKind: sourceOutput.output.kind },
          rows,
          order,
          positions,
        );
      }
      if (
        input.sourceCurveId !== undefined &&
        sourceOutput.output.kind !== 'curve' &&
        sourceOutput.output.kind !== 'wire'
      ) {
        return rowsFailureV192(
          'history/sketch-source-item-kind-mismatch',
          'sourceCurveId requires a curve or wire port',
          `${inputPath}.sourceCurveId`,
          { sourceRowId: input.sourceRowId, portId: input.portId, actualKind: sourceOutput.output.kind },
          rows,
          order,
          positions,
        );
      }
      if (
        input.sourceVertexId !== undefined &&
        sourceOutput.output.kind !== 'point'
      ) {
        return rowsFailureV192(
          'history/sketch-source-item-kind-mismatch',
          'sourceVertexId requires a point port',
          `${inputPath}.sourceVertexId`,
          { sourceRowId: input.sourceRowId, portId: input.portId, actualKind: sourceOutput.output.kind },
          rows,
          order,
          positions,
        );
      }
      // Same active-consumer rules as the canonical validator.
      if (source.status !== 'active' && row.status === 'active') {
        return rowsFailureV192(
          'history/source-not-active',
          `Active consumer depends on ${source.status} source row ${input.sourceRowId}`,
          inputPath,
          {
            sourceRowId: input.sourceRowId,
            sourceStatus: source.status,
            outputValidity: sourceOutput.validity,
            optional: input.optional === true,
          },
          rows,
          order,
          positions,
        );
      }
      if (source.status === 'active' && sourceOutput.validity !== 'valid' && row.status === 'active') {
        return rowsFailureV192(
          'history/source-output-invalid',
          `Active consumer depends on a ${sourceOutput.validity} source output`,
          inputPath,
          {
            sourceRowId: input.sourceRowId,
            sourceStatus: source.status,
            outputValidity: sourceOutput.validity,
            optional: input.optional === true,
          },
          rows,
          order,
          positions,
        );
      }
    }
  }

  return {
    ok: true,
    code: null,
    diagnostics: [],
    rows: [...rows],
    order,
    historyPositions: positions,
  };
}

/**
 * Validate one 1.92 row list: exact 1.91 rules on the shadow rows plus the
 * 1.92 exactly-one-owner / sketchId uniqueness / sketch-edge rules.
 */
export function validateHistoryRowsV192(value: unknown): HistorySketchRowsValidationResultV192 {
  const base: HistorySketchRowsValidationResultV192 = {
    ok: false,
    code: null,
    diagnostics: [],
    rows: [],
    order: [],
    historyPositions: {},
  };
  try {
    const rawRows = expectArray(value, 'rows', 'history/invalid-row');
    const rows = rawRows.map((row, index) => parseHistoryRowV192(row, `rows[${index}]`));
    return validateParsedHistoryRowsV192(rows);
  } catch (error) {
    return failure(base, error);
  }
}

/** Parse and cross-validate 1.92 rows; throws on the first failure. */
export function parseHistoryRowsV192(value: unknown): HistoryRowV192[] {
  const result = validateHistoryRowsV192(value);
  if (!result.ok) {
    const first = result.diagnostics[0];
    throw new HistorySketchOwnerContractError(
      result.code ?? 'history/invalid-row',
      first?.path ?? 'rows',
      first?.message,
    );
  }
  return result.rows;
}

// =============================================================================
// Tree row / tree read result
// =============================================================================

const TREE_ROW_V192_KEYS = ['row', 'ports'] as const;

function assertSketchPortsMatchRow(
  row: HistoryRowV192,
  sketchId: SketchId,
  ports: readonly HistoryPortV192[],
  path: string,
): void {
  const seen = new Set<string>();
  for (const [index, port] of ports.entries()) {
    const portPath = `${path}.ports[${index}]`;
    if (seen.has(port.portId)) {
      throw new HistorySketchOwnerContractError(
        'history-schema/duplicate-port',
        `${portPath}.portId`,
        `Duplicate portId ${port.portId} on one row`,
      );
    }
    seen.add(port.portId);
    if (port.ownerKind !== 'sketchId' || port.sketchId !== sketchId) {
      throw new HistorySketchOwnerContractError(
        'history/sketch-port-owner-mismatch',
        `${portPath}.sketchId`,
        'Sketch port owner must equal the owning row sketchId',
      );
    }
  }

  if (ports.length !== row.outputs.length) {
    throw new HistorySketchOwnerContractError(
      'history/sketch-port-output-mismatch',
      `${path}.ports`,
      'A sketch row must project exactly one port per sketch output',
    );
  }
  const outputsByPort = new Map(row.outputs.map((entry) => [entry.portId, entry]));
  for (const [index, port] of ports.entries()) {
    const output = outputsByPort.get(port.portId);
    if (output === undefined) {
      throw new HistorySketchOwnerContractError(
        'history/sketch-port-output-mismatch',
        `${path}.ports[${index}].portId`,
        `Port ${port.portId} has no matching sketch output`,
      );
    }
    if (port.revision !== output.output.outputRevision) {
      throw new HistorySketchOwnerContractError(
        'history-schema/port-revision-mismatch',
        `${path}.ports[${index}].revision`,
        'Port revision must equal the canonical sketch output revision',
      );
    }
    if (port.kind !== output.output.kind) {
      throw new HistorySketchOwnerContractError(
        'history-schema/port-kind-mismatch',
        `${path}.ports[${index}].kind`,
        'Port kind must equal the canonical sketch output kind',
      );
    }
  }
  for (const [index, output] of row.outputs.entries()) {
    if (!seen.has(output.portId)) {
      throw new HistorySketchOwnerContractError(
        'history/sketch-port-output-mismatch',
        `${path}.row.outputs[${index}].portId`,
        `Sketch output ${output.portId} has no matching port projection`,
      );
    }
  }
}

/** Strictly parse one 1.92 tree row (canonical row + port projection). */
export function parseHistorySketchTreeRowV192(
  value: unknown,
  path = 'treeRow',
): HistorySketchTreeRowV192 {
  const code = 'history/sketch-invalid-tree-row' as const;
  const obj = snapshotRecord(value, path, code);
  rejectUnknownKeys(obj, TREE_ROW_V192_KEYS, path, code);

  const row = parseHistoryRowV192(obj.row, `${path}.row`);
  const rawPorts = expectArray(obj.ports, `${path}.ports`, code);
  const ports = rawPorts.map((port, index) =>
    parseHistoryTreePortV192(port, `${path}.ports[${index}]`));

  if (row.rowKind === 'sketch') {
    const sketchId = row.sketchId;
    if (sketchId === undefined) {
      // parseHistoryRowV192 already guarantees this; keep the type narrow.
      throw new HistorySketchOwnerContractError(
        'history/sketch-missing-id',
        `${path}.row.sketchId`,
        'A canonical sketch row requires a sketchId owner',
      );
    }
    const sketchPorts: HistoryPortV192[] = [];
    for (const [index, port] of ports.entries()) {
      if (!isHistoryPortV192(port)) {
        throw new HistorySketchOwnerContractError(
          'history/sketch-port-owner-mismatch',
          `${path}.ports[${index}]`,
          'A sketch row accepts only sketch-owned ports',
        );
      }
      sketchPorts.push(port);
    }
    assertSketchPortsMatchRow(row, sketchId, sketchPorts, path);
    return { row, ports: sketchPorts };
  }

  for (const [index, port] of ports.entries()) {
    if (isHistoryPortV192(port)) {
      throw new HistorySketchOwnerContractError(
        'history/sketch-port-owner-mismatch',
        `${path}.ports[${index}]`,
        'A non-sketch row cannot project a sketch-owned port',
      );
    }
  }

  // Reuse the 1.91 tree-row validator for feature/plane/variable rows. The
  // shadow row strips 1.92-only input fields; the port rules are unchanged.
  const treeRow = parseHistoryTreeRowV1(
    { row: baseRowForValidation(row, row.inputs), treeIndex: 0, ports },
    path,
  );
  return { row, ports: treeRow.ports };
}

/** Result-oriented wrapper for one 1.92 tree row. */
export function validateHistorySketchTreeRowV192(
  value: unknown,
  path = 'treeRow',
): HistorySketchTreeRowValidationResultV192 {
  const base: HistorySketchTreeRowValidationResultV192 = {
    ok: false,
    code: null,
    diagnostics: [],
  };
  try {
    return {
      ok: true,
      code: null,
      diagnostics: [],
      row: parseHistorySketchTreeRowV192(value, path),
    };
  } catch (error) {
    return failure(base, error);
  }
}

// =============================================================================
// V1-aligned envelope members (base / deferred / legacy / display / diagnostics)
// =============================================================================
//
// `history-tree-read.ts` keeps its parsers private and is intentionally not
// modified. The V2 envelope reuses the V1 *types* and the single S2-05 base
// parser (`parseHistoryPreviewBaseV1`); the local functions below apply the
// same wire rules and stable codes to the members whose shape is identical to
// V1, so a V2 envelope is exactly a V1 envelope plus canonical 1.92 rows.

function expectPositiveIntegerV192(
  value: unknown,
  path: string,
  code: HistorySketchOwnerErrorCode,
): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) {
    throw new HistorySketchOwnerContractError(code, path, 'Expected a positive integer');
  }
  return value;
}

function expectRowIdValueV192(
  value: unknown,
  path: string,
  code: HistorySketchOwnerErrorCode,
): RowId {
  if (!isRowId(value)) {
    throw new HistorySketchOwnerContractError(
      code,
      path,
      'Expected an opaque, prototype-safe row id; indexes and positional ids are not identity',
    );
  }
  return value;
}

function optionalArrayV192(
  value: unknown,
  path: string,
  code: HistorySketchOwnerErrorCode,
): readonly unknown[] {
  return value === undefined ? [] : expectArray(value, path, code);
}

/** Parse the pinned base through the single S2-05 parser; V1-compatible codes. */
function parseTreeReadBaseV192(
  value: unknown,
  path: string,
): HistoryTreeReadBaseV1 {
  try {
    return parseHistoryPreviewBaseV1(value, path);
  } catch (error) {
    if (error instanceof HistoryPreviewError) {
      const code: HistorySketchOwnerErrorCode =
        error.code === 'history-preview/unknown-version'
          ? 'history-schema/unsupported-schema-version'
          : 'history-tree-read/invalid-base';
      throw new HistorySketchOwnerContractError(code, error.path, error.message);
    }
    throw error;
  }
}

const DEFERRED_ROW_V192_KEYS = ['row', 'treeIndex', 'reason'] as const;

/** Strictly parse one deferred canonical row envelope (same V1 rules). */
function parseDeferredHistoryTreeRowV192(
  value: unknown,
  path: string,
): DeferredHistoryTreeRowV1 {
  const code = 'history-tree-read/invalid-deferred-row' as const;
  const obj = snapshotRecord(value, path, code);
  rejectUnknownKeys(obj, DEFERRED_ROW_V192_KEYS, path, code);
  const row = parseHistoryRow(obj.row, `${path}.row`);
  if (historyRowKindSupport(row.rowKind, `${path}.row.rowKind`) !== 'deferred') {
    throw new HistorySketchOwnerContractError(
      code,
      `${path}.row.rowKind`,
      `Row kind ${row.rowKind} has an S2-01 read projection and cannot appear as a deferred read row`,
    );
  }
  const treeIndex = expectNonNegativeInteger(obj.treeIndex, `${path}.treeIndex`, code);
  if (obj.reason !== HISTORY_TREE_READ_DEFERRED_ROW_REASON) {
    throw new HistorySketchOwnerContractError(
      code,
      `${path}.reason`,
      `Expected reason "${HISTORY_TREE_READ_DEFERRED_ROW_REASON}"`,
    );
  }
  return { row, treeIndex, reason: HISTORY_TREE_READ_DEFERRED_ROW_REASON };
}

const LEGACY_ROW_V192_KEYS = [
  'rowId',
  'historyPosition',
  'treeIndex',
  'rowKind',
  'status',
  'featureType',
  'owner',
  'ports',
  'legacyMainSynthesized',
] as const;

const LEGACY_OWNER_V192_KEYS = ['featureId', 'featureIdKind'] as const;

/** Legacy statuses the S2-01 mapping can produce; pending/rollback are never invented. */
const LEGACY_READ_STATUSES_V192 = Object.freeze([
  'active',
  'suppressed',
  'faulted',
] as const);

/** Strictly parse one legacy projection row against the S2-01 rules. */
function parseLegacyHistoryRowV192(
  value: unknown,
  path: string,
): LegacyHistoryRowV1 {
  const code = 'history-tree-read/invalid-legacy-row' as const;
  const obj = snapshotRecord(value, path, code);
  rejectUnknownKeys(obj, LEGACY_ROW_V192_KEYS, path, code);

  const rowId = expectRowIdValueV192(obj.rowId, `${path}.rowId`, code);
  const historyPosition = expectPositiveIntegerV192(
    obj.historyPosition,
    `${path}.historyPosition`,
    code,
  );
  const treeIndex = expectNonNegativeInteger(obj.treeIndex, `${path}.treeIndex`, code);
  const rowKind = expectEnum(
    obj.rowKind,
    S2_01_HISTORY_ROW_KINDS,
    `${path}.rowKind`,
    code,
  );
  const status = expectEnum(
    obj.status,
    HISTORY_ROW_STATUSES,
    `${path}.status`,
    code,
  );
  if (!(LEGACY_READ_STATUSES_V192 as readonly string[]).includes(status)) {
    throw new HistorySketchOwnerContractError(
      code,
      `${path}.status`,
      'Legacy rows project only active/suppressed/faulted; pending and rollback-clipped are never invented',
    );
  }
  const featureType = expectNonEmptyString(obj.featureType, `${path}.featureType`, code);

  const ownerObj = snapshotRecord(obj.owner, `${path}.owner`, code);
  rejectUnknownKeys(ownerObj, LEGACY_OWNER_V192_KEYS, `${path}.owner`, code);
  if (!isOpaquePersistentId(ownerObj.featureId)) {
    throw new HistorySketchOwnerContractError(
      code,
      `${path}.owner.featureId`,
      'Expected a non-empty opaque persistent owner id; entry ids and indexes are not identity',
    );
  }
  const featureIdKind = expectEnum(
    ownerObj.featureIdKind,
    HISTORY_PORT_FEATURE_ID_KINDS,
    `${path}.owner.featureIdKind`,
    code,
  );
  const owner: LegacyHistoryFeatureOwner = {
    featureId: ownerObj.featureId,
    featureIdKind,
  };

  const prefix = featureIdKind === 'featureInstanceId'
    ? 'legacy-feature:'
    : 'legacy-stable:';
  const expectedRowId = `${prefix}${owner.featureId}`;
  if (rowId !== expectedRowId) {
    throw new HistorySketchOwnerContractError(
      code,
      `${path}.rowId`,
      `Legacy rowId must be "${expectedRowId}"; canonical/legacy row ids never convert`,
    );
  }

  const rawPorts = expectArray(obj.ports, `${path}.ports`, code);
  const ports = rawPorts.map((port, index) =>
    parseHistoryPortV1(port, `${path}.ports[${index}]`));

  if (typeof obj.legacyMainSynthesized !== 'boolean') {
    throw new HistorySketchOwnerContractError(
      code,
      `${path}.legacyMainSynthesized`,
      'legacyMainSynthesized must be a boolean',
    );
  }
  const isFeatureRow = rowKind === 'feature';
  if (obj.legacyMainSynthesized !== isFeatureRow) {
    throw new HistorySketchOwnerContractError(
      code,
      `${path}.legacyMainSynthesized`,
      'legacyMainSynthesized must be true exactly for legacy feature rows',
    );
  }
  if (isFeatureRow) {
    const expected = synthesizeLegacyMainPort(owner);
    if (ports.length !== 1 || stableStringifyJson(ports[0]) !== stableStringifyJson(expected)) {
      throw new HistorySketchOwnerContractError(
        code,
        `${path}.ports`,
        'A legacy feature row carries exactly one synthesized legacy main port (revision 1, kind solid, role main)',
      );
    }
  } else if (ports.length !== 0) {
    throw new HistorySketchOwnerContractError(
      code,
      `${path}.ports`,
      'A legacy sketch/plane/variable row has no synthesized body port',
    );
  }

  return {
    rowId,
    historyPosition,
    treeIndex,
    rowKind,
    status,
    featureType,
    owner,
    ports,
    legacyMainSynthesized: obj.legacyMainSynthesized,
  };
}

const DISPLAY_V192_KEYS = [
  'rowId',
  'featureType',
  'name',
  'labelKey',
  'iconKey',
  'visible',
  'legacyId',
  'stableId',
] as const;

function optionalDisplayStringV192(
  obj: Record<string, unknown>,
  key: string,
  path: string,
  code: HistorySketchOwnerErrorCode,
): string | undefined {
  return obj[key] === undefined
    ? undefined
    : expectNonEmptyString(obj[key], `${path}.${key}`, code);
}

/** Strictly parse one display-only metadata entry (same V1 rules). */
function parseHistoryTreeDisplayV192(
  value: unknown,
  path: string,
): HistoryTreeDisplayV1 {
  const code = 'history-tree-read/invalid-display' as const;
  const obj = snapshotRecord(value, path, code);
  rejectUnknownKeys(obj, DISPLAY_V192_KEYS, path, code);
  const rowId = expectRowIdValueV192(obj.rowId, `${path}.rowId`, code);
  const featureType = optionalDisplayStringV192(obj, 'featureType', path, code);
  const name = optionalDisplayStringV192(obj, 'name', path, code);
  const labelKey = optionalDisplayStringV192(obj, 'labelKey', path, code);
  const iconKey = optionalDisplayStringV192(obj, 'iconKey', path, code);
  const legacyId = optionalDisplayStringV192(obj, 'legacyId', path, code);
  const stableId = optionalDisplayStringV192(obj, 'stableId', path, code);
  if (obj.visible !== undefined && typeof obj.visible !== 'boolean') {
    throw new HistorySketchOwnerContractError(
      code,
      `${path}.visible`,
      'visible must be a boolean',
    );
  }
  return {
    rowId,
    ...(featureType === undefined ? {} : { featureType }),
    ...(name === undefined ? {} : { name }),
    ...(labelKey === undefined ? {} : { labelKey }),
    ...(iconKey === undefined ? {} : { iconKey }),
    ...(obj.visible === undefined ? {} : { visible: obj.visible as boolean }),
    ...(legacyId === undefined ? {} : { legacyId }),
    ...(stableId === undefined ? {} : { stableId }),
  };
}

const DIAGNOSTIC_V192_KEYS = ['code', 'severity', 'message', 'path', 'details'] as const;

function parseReadDiagnosticV192(
  value: unknown,
  path: string,
): QueryDiagnostic {
  const code = 'history-tree-read/invalid-result' as const;
  const obj = snapshotRecord(value, path, code);
  rejectUnknownKeys(obj, DIAGNOSTIC_V192_KEYS, path, code);
  const result: QueryDiagnostic = {
    code: expectNonEmptyString(obj.code, `${path}.code`, code),
  };
  if (obj.severity !== undefined) {
    result.severity = expectEnum(
      obj.severity,
      ['error', 'warning', 'info'] as const,
      `${path}.severity`,
      code,
    );
  }
  if (obj.message !== undefined) {
    result.message = expectNonEmptyString(obj.message, `${path}.message`, code);
  }
  if (obj.path !== undefined) {
    result.path = expectNonEmptyString(obj.path, `${path}.path`, code);
  }
  if (obj.details !== undefined) {
    result.details = snapshotRecord(obj.details, `${path}.details`, code);
  }
  return result;
}

function parseDisplayProjectionV192(
  value: unknown,
  path: string,
  order: readonly RowId[],
): HistoryTreeDisplayV1[] {
  const code = 'history-tree-read/invalid-display' as const;
  const raw = expectArray(value, path, code);
  const entries = raw.map((entry, index) =>
    parseHistoryTreeDisplayV192(entry, `${path}[${index}]`));

  const byId = new Map<string, HistoryTreeDisplayV1>();
  for (const entry of entries) {
    if (byId.has(entry.rowId)) {
      throw new HistorySketchOwnerContractError(
        code,
        `${path}.${entry.rowId}`,
        `Duplicate display entry for rowId ${entry.rowId}`,
      );
    }
    byId.set(entry.rowId, entry);
  }
  const orderSet = new Set<string>(order);
  for (const rowId of byId.keys()) {
    if (!orderSet.has(rowId)) {
      throw new HistorySketchOwnerContractError(
        code,
        `${path}.${rowId}`,
        'Display entry names a rowId that is not part of the read result',
      );
    }
  }
  return order.map((rowId) => {
    const entry = byId.get(rowId);
    if (entry === undefined) {
      throw new HistorySketchOwnerContractError(
        code,
        `${path}.${rowId}`,
        'Every result row requires exactly one display-only entry',
      );
    }
    return entry;
  });
}

function historyTreeReadSourceOfV192(
  canonicalCount: number,
  deferredCount: number,
  legacyCount: number,
): HistoryTreeReadSourceV1 {
  if (canonicalCount + deferredCount > 0) {
    return legacyCount > 0 ? 'mixed' : 'canonical';
  }
  return legacyCount > 0 ? 'legacy' : 'canonical';
}

const READ_RESULT_V192_KEYS = [
  'schemaVersion',
  'contractVersion',
  'base',
  'rows',
  'deferredRows',
  'legacyRows',
  'order',
  'display',
  'diagnostics',
  'source',
] as const;

/**
 * Strictly parse an additive 1.92 read result. It never reinterprets a
 * `history-tree-read/1` result and never accepts a mixed version.
 *
 * The envelope is the V1 envelope plus canonical 1.92 rows: mandatory pinned
 * base, one rowId namespace across canonical/deferred/legacy rows, unique
 * legacy projection positions, no canonical+legacy double representation of
 * one owner, one deferred diagnostic per deferred row, and exact
 * `order`/`display`/`source` consistency. Diagnostics are non-fatal; only
 * structural/envelope violations are rejected.
 */
export function parseHistorySketchTreeReadResultV192(
  value: unknown,
  path = 'result',
): HistorySketchTreeReadResultV192 {
  const code = 'history/sketch-invalid-read-result' as const;
  const invalidResult = 'history-tree-read/invalid-result' as const;
  const obj = snapshotRecord(value, path, code);
  rejectUnknownKeys(obj, READ_RESULT_V192_KEYS, path, code);

  if (obj.schemaVersion !== HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION) {
    throw new HistorySketchOwnerContractError(
      'history/sketch-unsupported-schema-version',
      `${path}.schemaVersion`,
      `Unknown read-result version ${JSON.stringify(obj.schemaVersion) ?? 'undefined'}; expected ${HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION}`,
    );
  }
  if (obj.contractVersion !== HISTORY_SKETCH_OWNER_SCHEMA_VERSION) {
    throw new HistorySketchOwnerContractError(
      'history/sketch-unsupported-schema-version',
      `${path}.contractVersion`,
      `Unknown sketch-owner contract version ${JSON.stringify(obj.contractVersion) ?? 'undefined'}; expected ${HISTORY_SKETCH_OWNER_SCHEMA_VERSION}`,
    );
  }

  const base = parseTreeReadBaseV192(obj.base, `${path}.base`);

  const rawRows = expectArray(obj.rows, `${path}.rows`, code);
  const parsedRows = rawRows.map((entry, index) =>
    parseHistorySketchTreeRowV192(entry, `${path}.rows[${index}]`));
  const rows = [...parsedRows].sort(
    (left, right) => left.row.historyPosition - right.row.historyPosition,
  );

  const rawDeferred = expectArray(
    obj.deferredRows,
    `${path}.deferredRows`,
    invalidResult,
  );
  const deferredRows = rawDeferred.map((entry, index) =>
    parseDeferredHistoryTreeRowV192(entry, `${path}.deferredRows[${index}]`));

  const rawLegacy = expectArray(obj.legacyRows, `${path}.legacyRows`, invalidResult);
  const legacyRows = rawLegacy.map((entry, index) =>
    parseLegacyHistoryRowV192(entry, `${path}.legacyRows[${index}]`));

  const source = expectEnum(
    obj.source,
    HISTORY_TREE_READ_SOURCES,
    `${path}.source`,
    invalidResult,
  );

  // Canonical, deferred and legacy rows share one rowId namespace; canonical
  // and legacy row ids must never collide or be converted into each other.
  const seenRowIds = new Map<string, string>();
  const registerRowId = (rowId: RowId, collection: string): void => {
    if (seenRowIds.has(rowId)) {
      throw new HistorySketchOwnerContractError(
        'history/duplicate-row-id',
        `${path}.${collection}.${rowId}`,
        `Duplicate rowId ${rowId}; canonical, deferred and legacy rows share one rowId namespace`,
      );
    }
    seenRowIds.set(rowId, collection);
  };
  for (const treeRow of rows) registerRowId(treeRow.row.rowId, 'rows');
  for (const deferred of deferredRows) {
    registerRowId(deferred.row.rowId, 'deferredRows');
  }
  for (const legacy of legacyRows) registerRowId(legacy.rowId, 'legacyRows');

  const legacyPositions = new Set<number>();
  for (const legacy of legacyRows) {
    if (legacyPositions.has(legacy.historyPosition)) {
      throw new HistorySketchOwnerContractError(
        'history/duplicate-position',
        `${path}.legacyRows.${legacy.rowId}.historyPosition`,
        'Duplicate legacy projection historyPosition',
      );
    }
    legacyPositions.add(legacy.historyPosition);
  }

  // One owner identity may not be represented both canonically and as a
  // legacy projection row (D-GAP-4). Row ids are already unique above; this
  // check covers the persisted owner id carried by both shapes.
  const canonicalFeatureIds = new Set<string>();
  const canonicalSketchIds = new Set<string>();
  for (const treeRow of rows) {
    if (treeRow.row.featureInstanceId !== undefined) {
      canonicalFeatureIds.add(treeRow.row.featureInstanceId);
    }
    if (treeRow.row.sketchId !== undefined) {
      canonicalSketchIds.add(treeRow.row.sketchId);
    }
  }
  for (const deferred of deferredRows) {
    if (deferred.row.featureInstanceId !== undefined) {
      canonicalFeatureIds.add(deferred.row.featureInstanceId);
    }
  }
  for (const legacy of legacyRows) {
    const ownerId = legacy.owner.featureId;
    if (canonicalSketchIds.has(ownerId)) {
      throw new HistorySketchOwnerContractError(
        'history/sketch-duplicate-id',
        `${path}.legacyRows.${legacy.rowId}.owner.featureId`,
        'The same sketch owner cannot appear as both a canonical row and a legacy projection row',
      );
    }
    if (canonicalFeatureIds.has(ownerId)) {
      throw new HistorySketchOwnerContractError(
        'history/duplicate-feature-instance-id',
        `${path}.legacyRows.${legacy.rowId}.owner.featureId`,
        'The same feature owner cannot appear as both a canonical row and a legacy projection row',
      );
    }
  }

  // The canonical cross-row authority sees canonical + deferred rows (a
  // consumer may consume a deferred canonical producer); legacy rows are never
  // canonical sources.
  const validated = validateParsedHistoryRowsV192([
    ...rows.map((treeRow) => treeRow.row),
    ...deferredRows.map((deferred) => deferred.row),
  ]);
  if (!validated.ok) {
    const first = validated.diagnostics[0];
    throw new HistorySketchOwnerContractError(
      validated.code ?? 'history/invalid-row',
      first?.path ?? `${path}.rows`,
      first?.message,
    );
  }

  const deferredSorted = [...deferredRows].sort(
    (left, right) => left.row.historyPosition - right.row.historyPosition,
  );
  const legacySorted = [...legacyRows].sort(
    (left, right) => left.historyPosition - right.historyPosition,
  );
  const expectedOrder: RowId[] = [
    ...rows.map((treeRow) => treeRow.row.rowId),
    ...deferredSorted.map((deferred) => deferred.row.rowId),
    ...legacySorted.map((legacy) => legacy.rowId),
  ];

  for (const [index, deferred] of deferredSorted.entries()) {
    const expectedTreeIndex = rows.length + index;
    if (deferred.treeIndex !== expectedTreeIndex) {
      throw new HistorySketchOwnerContractError(
        'history-tree-read/invalid-deferred-row',
        `${path}.deferredRows.${deferred.row.rowId}.treeIndex`,
        `Deferred treeIndex must equal the merged read position ${expectedTreeIndex}`,
      );
    }
  }

  const rawOrder = expectArray(obj.order, `${path}.order`, 'history/sketch-invalid-order');
  if (rawOrder.length !== expectedOrder.length) {
    throw new HistorySketchOwnerContractError(
      'history/sketch-invalid-order',
      `${path}.order`,
      'order must list every canonical, deferred and legacy row exactly once',
    );
  }
  for (const [index, entry] of rawOrder.entries()) {
    const rowId = expectRowIdValueV192(
      entry,
      `${path}.order[${index}]`,
      'history/sketch-invalid-order',
    );
    if (rowId !== expectedOrder[index]) {
      throw new HistorySketchOwnerContractError(
        'history/sketch-invalid-order',
        `${path}.order[${index}]`,
        'order must be canonical rows by historyPosition, then deferred rows, then legacy rows',
      );
    }
  }

  const display = parseDisplayProjectionV192(obj.display, `${path}.display`, expectedOrder);

  const rawDiagnostics = expectArray(obj.diagnostics, `${path}.diagnostics`, invalidResult);
  const diagnostics = rawDiagnostics.map((entry, index) =>
    parseReadDiagnosticV192(entry, `${path}.diagnostics[${index}]`));
  for (const deferred of deferredSorted) {
    const rowId = deferred.row.rowId;
    const hasDeferredDiagnostic = diagnostics.some(
      (entry) =>
        entry.code === HISTORY_TREE_READ_DEFERRED_DIAGNOSTIC_CODE &&
        entry.details !== undefined &&
        entry.details.rowId === rowId,
    );
    if (!hasDeferredDiagnostic) {
      throw new HistorySketchOwnerContractError(
        'history-tree-read/invalid-deferred-row',
        `${path}.deferredRows.${rowId}`,
        'A deferred canonical row requires an explicit history-schema/deferred-row-kind diagnostic',
      );
    }
  }

  const expectedSource = historyTreeReadSourceOfV192(
    rows.length,
    deferredRows.length,
    legacyRows.length,
  );
  if (source !== expectedSource) {
    throw new HistorySketchOwnerContractError(
      invalidResult,
      `${path}.source`,
      `source must be "${expectedSource}" for the supplied canonical/deferred/legacy rows`,
    );
  }

  return {
    schemaVersion: HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION,
    contractVersion: HISTORY_SKETCH_OWNER_SCHEMA_VERSION,
    base,
    rows,
    deferredRows: deferredSorted,
    legacyRows: legacySorted,
    order: expectedOrder,
    display,
    diagnostics,
    source,
  };
}

/** Result-oriented wrapper for the strict 1.92 read-result parser. */
export function validateHistorySketchTreeReadResultV192(
  value: unknown,
  path = 'result',
): HistorySketchTreeReadResultEnvelopeV192 {
  const base: HistorySketchTreeReadResultEnvelopeV192 = {
    ok: false,
    code: null,
    diagnostics: [],
  };
  try {
    return {
      ok: true,
      code: null,
      diagnostics: [],
      result: parseHistorySketchTreeReadResultV192(value, path),
    };
  } catch (error) {
    return failure(base, error);
  }
}

const BUILD_INPUT_V192_KEYS = [
  'base',
  'canonicalRows',
  'deferredRows',
  'legacyRows',
  'display',
  'diagnostics',
] as const;

/**
 * Pure builder: parse every tree/deferred/legacy row, derive the merged V1
 * order (`historyPosition`) and deferred `treeIndex` (never from input array
 * order), append the mandatory deferred diagnostic, then round-trip the
 * candidate through the strict parser. No clock/randomness/I/O.
 */
export function buildHistorySketchTreeReadResultV192(
  input: HistorySketchTreeReadBuildInputV192,
): HistorySketchTreeReadResultEnvelopeV192 {
  const base: HistorySketchTreeReadResultEnvelopeV192 = {
    ok: false,
    code: null,
    diagnostics: [],
  };
  try {
    const invalidResult = 'history-tree-read/invalid-result' as const;
    const obj = snapshotRecord(input, 'input', invalidResult);
    rejectUnknownKeys(obj, BUILD_INPUT_V192_KEYS, 'input', invalidResult);

    const readBase = parseTreeReadBaseV192(obj.base, 'input.base');

    const rawCanonical = optionalArrayV192(
      obj.canonicalRows,
      'input.canonicalRows',
      'history/sketch-invalid-read-result',
    );
    const treeRows = rawCanonical.map((entry, index) =>
      parseHistorySketchTreeRowV192(entry, `input.canonicalRows[${index}]`));

    const rawDeferred = optionalArrayV192(
      obj.deferredRows,
      'input.deferredRows',
      invalidResult,
    );
    const deferredRows = rawDeferred.map((entry, index) =>
      parseDeferredHistoryTreeRowV192(entry, `input.deferredRows[${index}]`));

    const rawLegacy = optionalArrayV192(
      obj.legacyRows,
      'input.legacyRows',
      invalidResult,
    );
    const legacyRows = rawLegacy.map((entry, index) =>
      parseLegacyHistoryRowV192(entry, `input.legacyRows[${index}]`));

    const rawDiagnostics = optionalArrayV192(
      obj.diagnostics,
      'input.diagnostics',
      invalidResult,
    );
    const diagnostics = rawDiagnostics.map((entry, index) =>
      parseReadDiagnosticV192(entry, `input.diagnostics[${index}]`));

    const canonicalSorted = [...treeRows].sort(
      (left, right) => left.row.historyPosition - right.row.historyPosition,
    );
    const deferredSorted = [...deferredRows].sort(
      (left, right) => left.row.historyPosition - right.row.historyPosition,
    );
    const legacySorted = [...legacyRows].sort(
      (left, right) => left.historyPosition - right.historyPosition,
    );
    const order: RowId[] = [
      ...canonicalSorted.map((treeRow) => treeRow.row.rowId),
      ...deferredSorted.map((deferred) => deferred.row.rowId),
      ...legacySorted.map((legacy) => legacy.rowId),
    ];

    const deferredWithIndex: DeferredHistoryTreeRowV1[] = deferredSorted.map(
      (deferred, index) => ({
        row: deferred.row,
        treeIndex: canonicalSorted.length + index,
        reason: HISTORY_TREE_READ_DEFERRED_ROW_REASON,
      }),
    );

    const allRowIds = new Set<string>(order);
    const rawDisplay = optionalArrayV192(
      obj.display,
      'input.display',
      'history-tree-read/invalid-display',
    );
    const displayEntries = rawDisplay.map((entry, index) =>
      parseHistoryTreeDisplayV192(entry, `input.display[${index}]`));
    const displayById = new Map<string, HistoryTreeDisplayV1>();
    for (const entry of displayEntries) {
      if (displayById.has(entry.rowId)) {
        throw new HistorySketchOwnerContractError(
          'history-tree-read/invalid-display',
          `input.display.${entry.rowId}`,
          `Duplicate display entry for rowId ${entry.rowId}`,
        );
      }
      if (!allRowIds.has(entry.rowId)) {
        throw new HistorySketchOwnerContractError(
          'history-tree-read/invalid-display',
          `input.display.${entry.rowId}`,
          'Display entry names a rowId that is not part of the read result',
        );
      }
      displayById.set(entry.rowId, entry);
    }
    const display: HistoryTreeDisplayV1[] = order.map((rowId) =>
      displayById.get(rowId) ?? { rowId });

    const mergedDiagnostics: QueryDiagnostic[] = [...diagnostics];
    for (const deferred of deferredWithIndex) {
      const rowId = deferred.row.rowId;
      const hasDeferredDiagnostic = mergedDiagnostics.some(
        (entry) =>
          entry.code === HISTORY_TREE_READ_DEFERRED_DIAGNOSTIC_CODE &&
          entry.details !== undefined &&
          entry.details.rowId === rowId,
      );
      if (!hasDeferredDiagnostic) {
        mergedDiagnostics.push(
          diagnostic(
            HISTORY_TREE_READ_DEFERRED_DIAGNOSTIC_CODE,
            'Canonical row kind is deferred beyond the S2-01 read projection; the full canonical row is retained',
            `deferredRows.${rowId}`,
            { rowId, rowKind: deferred.row.rowKind },
          ),
        );
      }
    }

    const source = historyTreeReadSourceOfV192(
      canonicalSorted.length,
      deferredWithIndex.length,
      legacySorted.length,
    );

    const candidate: HistorySketchTreeReadResultV192 = {
      schemaVersion: HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION,
      contractVersion: HISTORY_SKETCH_OWNER_SCHEMA_VERSION,
      base: readBase,
      rows: canonicalSorted,
      deferredRows: deferredWithIndex,
      legacyRows: legacySorted,
      order,
      display,
      diagnostics: mergedDiagnostics,
      source,
    };
    return {
      ok: true,
      code: null,
      diagnostics: [],
      result: parseHistorySketchTreeReadResultV192(candidate),
    };
  } catch (error) {
    return failure(base, error);
  }
}
