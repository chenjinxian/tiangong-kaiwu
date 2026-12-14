/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * 既有选择输入 ↔ shared Query/Selection/identity 契约的**加法式**适配层（Task B-07c）。
 *
 * ## 权威边界（必须保持）
 *
 * - `apps/web` 的 `store.canvas.selection` 仍是**唯一选择权威**；
 *   `BriefcaseConnection.selectionSet` 只是它的单向元素投影。本模块是纯函数层，
 *   既不读取也不写入 store/selectionSet，不注册工具/RPC，不改变任何既有选择行为。
 * - 反向投影（`projectSelectionRefForDisplay` /
 *   `projectLiteralSelectionForDisplay`）只产出 `displayOnly: true` 的 UI 描述符，
 *   不是可持久化事实源，也不得回灌选择权威；调用方不得把它写回
 *   `store.canvas.selection` 或 `selectionSet`。
 *
 * ## 身份边界（ADR-MAP-03 / ADR-MAP-06）
 *
 * - 输入里的 `ownerBodyKey`（BIS ECInstanceId）、`topologyId`
 *   （legacy `LubanTopologyId{nodeId,entityId}`）、`cacheId`、`id` 全部是
 *   **legacy 存储/会话寻址**，本模块从不把它们当身份读取。持久身份必须由
 *   MS 命名服务解析后经 `resolved` 显式传入；缺失或非法一律 fail-closed。
 * - 本模块不分配、不猜测、不改写任何 persistent ID，也不使用
 *   area/index/centroid/nearest/数组下标回退。没有“最近命中”兜底。
 * - `resolved` 的 kind 决定身份域：既有画布 `kind:"part"` 只是当前 UI 对
 *   body 元素选择的叫法，`PartRef ≠ BodyRef` 由 resolver 显式给出，适配层
 *   绝不自行把二者互转。
 *
 * ## 映射产物
 *
 * - 单个选择 → v1 ID-only `unpinned-identity.UnpinnedPersistentRef` + compiled
 *   `query.QueryPersistentRef`（后者经 `adapters.fromUnpinnedPersistentRef` 转换，
 *   供 `literal` QuerySpec 使用）。
 * - 选择集合 → `literal` QuerySpec（顺序保留，不排序/不去重）。
 * - 既有选择种类 → `SelectionSpec`（filter/min/max/mode/ordered）与 cardinality 检查。
 * - 有序选择组、Boundary U/V、pattern seed → shared 校验器可消费的结构。
 *
 * 所有函数确定性、无 I/O、无副作用；失败以结构化 `QueryDiagnostic[]` 返回。
 */

import {
  assertUnpinnedPersistentRef,
  type BodyId,
  type BoundarySelectionGroups,
  cardinalityFor,
  diagnostic,
  type EdgeId,
  type FaceId,
  type FeatureInstanceId,
  fromUnpinnedPersistentRef,
  type LiteralQuerySpec,
  LossyRefError,
  type OrderedSelectionGroups,
  parsePatternSeedSelection,
  parseQueryPersistentRef,
  parseQuerySpec,
  parseSelectionSpec,
  type PartId,
  type PatternSeedSelection,
  type PropagationRule,
  QueryCardinality,
  QueryContractError,
  QueryDiagnostic,
  QueryPersistentRef,
  QueryRefScope,
  queryScopeFromUnpinnedRefScope,
  QuerySpec,
  RegionId,
  SelectionEntityKind,
  SelectionFilter,
  SelectionMode,
  SelectionSpec,
  SketchEntityId,
  SketchId,
  SketchVertexId,
  SketchVertexRefRole,
  stableStringify,
  type UnpinnedPersistentRef,
  type UnpinnedRefScope,
  validateBoundarySelectionGroups,
  validateOrderedSelectionGroups,
  VertexId,
} from "@luban-cad/shared";


// =============================================================================
// Stable diagnostic codes
// =============================================================================

/** Locale-neutral codes emitted by this adapter (details carry the specifics). */
export const MODELING_SELECTION_DIAGNOSTIC_CODES = Object.freeze({
  /** No naming-service-resolved persistent identity was supplied (legacy-only). */
  missingPersistentId: "selection/missing-persistent-id",
  /** A supplied persistent identity is not a valid opaque identity value. */
  invalidPersistentId: "selection/invalid-persistent-id",
  /** The existing selection kind cannot be represented by the shared contract. */
  unsupportedSelectionKind: "selection/unsupported-selection-kind",
  /** Existing selection kind and resolved identity kind disagree. */
  identityKindMismatch: "selection/identity-kind-mismatch",
  /** The UnpinnedRefScope/QueryRefScope is incomplete or invalid (no head/default guess). */
  invalidScope: "selection/invalid-scope",
} as const);

// =============================================================================
// Existing selection input shapes (structural mirrors)
// =============================================================================

/**
 * 既有画布选择种类（apps/web `CanvasSelectionKind`）。用 `string` 接收运行时
 * 输入并在映射中 fail-closed，避免跨包类型漂移时静默通过。
 */
export type ExistingSelectionKind =
  | "part"
  | "face"
  | "edge"
  | "vertex"
  | "feature"
  | "sketchEntity"
  | "sketchConstraint"
  // V2-B01 S2（AIRR-P1A-V2-DISPLAY-PICK-2026-12-08）：v2 design-nominal 选择。
  // entity/vertex 映射到既有 shared sketchEntity/sketchVertex 身份；constraint
  // 仍无 UnpinnedPersistentRef。
  | "sketchV2Entity"
  | "sketchV2Vertex"
  | "sketchV2Constraint";

/**
 * Structural mirror of shared `LubanTopologyId`（legacy 内核拓扑句柄）。
 * `{nodeId,entityId}` 不是持久身份；本模块只把它视为 legacy 字段并忽略。
 */
export interface LegacyLubanTopologyIdLike {
  readonly nodeId: number;
  readonly entityId: number;
}

/**
 * Structural mirror of apps/web `CanvasSelection`（viewer 不能依赖 app 包）。
 * 这里只有 `kind` 参与种类映射；`ownerBodyKey`/`topologyId`/`cacheId`/`id`
 * 仅保留为 legacy 诊断上下文，**绝不用于构造身份**。
 */
export interface ExistingCanvasSelectionLike {
  readonly kind: string;
  readonly id: string;
  readonly label?: string;
  readonly featureType?: string;
  /** legacy BIS body element id（ECInstanceId 口径）；不是 BodyId。 */
  readonly ownerBodyKey?: string;
  /** legacy 拓扑句柄；不是持久 face/edge/vertex id。 */
  readonly topologyId?: LegacyLubanTopologyIdLike;
  /** 会话级几何缓存 id；工具退出即失效。 */
  readonly cacheId?: number;
  readonly sketchId?: string;
  /** legacy per-sketch 局部整数 id；不是 SketchEntityId。 */
  readonly entityId?: number;
  readonly sketchPart?: "curve" | "handle";
  readonly handleIndex?: number;
  readonly constraintId?: number;
  /** V2-B01：v2 选择条目的 canonical stable ID（`lbid_`）。 */
  readonly sketchV2EntityId?: string;
  readonly sketchV2VertexId?: string;
  readonly sketchV2ConstraintId?: string;
}

/**
 * Structural mirror of `@itwin/editor-common` `SubEntityProps`（alpha）。
 * `type` 取值与 `SubEntityType` 一致：Face=0、Edge=1、Vertex=2；未知值
 * fail-closed，不做猜测。
 */
export interface ExistingSubEntityPropsLike {
  readonly type: number;
  readonly id: number;
  readonly index?: number;
}

/** `SubEntityType` values exposed by the public editor contract. */
export const EXISTING_SUB_ENTITY_TYPE = Object.freeze({
  face: 0,
  edge: 1,
  vertex: 2,
} as const);

// =============================================================================
// Naming-service-resolved persistent identity (caller supplied)
// =============================================================================

/**
 * Opaque persistent IDs supplied by the MS naming service (ADR-MAP-03).
 * The adapter never allocates, resolves or rewrites these values.
 *
 * - face/edge/vertex identity is `(bodyId, topologyId)`.
 * - `part` and `body` are intentionally distinct (`PartRef ≠ BodyRef`).
 * - `region.paramsVersion` must be 1 or 2 (query contract), `signature` is only
 *   a consistency matcher.
 */
export type ResolvedSelectionIdentity =
  | { readonly kind: "body"; readonly bodyId: string }
  | { readonly kind: "part"; readonly partId: string }
  | { readonly kind: "face"; readonly bodyId: string; readonly topologyId: string }
  | { readonly kind: "edge"; readonly bodyId: string; readonly topologyId: string }
  | { readonly kind: "vertex"; readonly bodyId: string; readonly topologyId: string }
  | {
      readonly kind: "feature";
      readonly featureInstanceId: string;
      readonly portId?: string;
    }
  | { readonly kind: "sketchEntity"; readonly sketchId: string; readonly entityId: string }
  | {
      readonly kind: "sketchVertex";
      readonly sketchId: string;
      readonly entityId: string;
      readonly vertexId: string;
      readonly role?: SketchVertexRefRole;
    }
  | {
      readonly kind: "region";
      readonly sketchId: string;
      readonly regionId: string;
      readonly signature?: string;
      readonly paramsVersion?: 1 | 2;
    };

export type ResolvedSelectionKind = ResolvedSelectionIdentity["kind"];

/** Runtime allow-list (fail closed before any switch over `kind`). */
const RESOLVED_SELECTION_KINDS: readonly ResolvedSelectionKind[] = Object.freeze([
  "body",
  "part",
  "face",
  "edge",
  "vertex",
  "feature",
  "sketchEntity",
  "sketchVertex",
  "region",
]);

/**
 * One existing selection entry plus its naming-service-resolved identity.
 * `resolved` is optional on purpose: absence is a fail-closed condition, never
 * an invitation to fall back to `ownerBodyKey`/`topologyId`.
 */
export interface ModelingSelectionRefInput {
  readonly selection: ExistingCanvasSelectionLike;
  readonly resolved?: ResolvedSelectionIdentity;
}

// =============================================================================
// Result shapes
// =============================================================================

/** Shared failure shape: zero values, structured diagnostics only. */
export interface SelectionMappingFailure {
  readonly ok: false;
  readonly diagnostics: readonly QueryDiagnostic[];
}

export interface SelectionRefSuccess {
  readonly ok: true;
  /** v1 ID-only identity ref (`unpinned-identity.UnpinnedPersistentRef`). */
  readonly identityRef: UnpinnedPersistentRef;
  /** Query-shaped compiled ref (`query.QueryPersistentRef`) for `literal` QuerySpec. */
  readonly queryRef: QueryPersistentRef;
}

export type SelectionRefMappingResult = SelectionRefSuccess | SelectionMappingFailure;

export interface LiteralSelectionQuerySuccess {
  readonly ok: true;
  readonly spec: LiteralQuerySpec;
  /** Identity refs in authored order (parallel to `spec.refs`). */
  readonly identityRefs: readonly UnpinnedPersistentRef[];
}

export type LiteralSelectionQueryResult = LiteralSelectionQuerySuccess | SelectionMappingFailure;

export interface SelectionOperandSuccess {
  readonly ok: true;
  /** One-item `literal` QuerySpec (`refs:[queryRef]`). */
  readonly spec: LiteralQuerySpec;
  readonly identityRef: UnpinnedPersistentRef;
  readonly queryRef: QueryPersistentRef;
}

export type SelectionOperandResult = SelectionOperandSuccess | SelectionMappingFailure;

export interface SelectionSpecSuccess {
  readonly ok: true;
  readonly spec: SelectionSpec;
}

export type SelectionSpecMappingResult = SelectionSpecSuccess | SelectionMappingFailure;

export interface SelectionCardinalitySuccess {
  readonly ok: true;
  readonly cardinality: QueryCardinality;
}

export interface SelectionCardinalityFailure {
  readonly ok: false;
  /** Present when the range itself was valid (tooFew/tooMany). */
  readonly cardinality?: QueryCardinality;
  readonly diagnostics: readonly QueryDiagnostic[];
}

export type SelectionCardinalityResult =
  | SelectionCardinalitySuccess
  | SelectionCardinalityFailure;

export interface OrderedSelectionMappingSuccess {
  readonly ok: true;
  readonly groups: OrderedSelectionGroups;
  /** Identity refs in role-traversal + authored order. */
  readonly identityRefs: readonly UnpinnedPersistentRef[];
}

export type OrderedSelectionMappingResult =
  | OrderedSelectionMappingSuccess
  | SelectionMappingFailure;

export interface BoundarySelectionMappingSuccess {
  readonly ok: true;
  readonly groups: BoundarySelectionGroups;
  /** Identity refs in U then V authored order. */
  readonly identityRefs: readonly UnpinnedPersistentRef[];
}

export type BoundarySelectionMappingResult =
  | BoundarySelectionMappingSuccess
  | SelectionMappingFailure;

export interface PatternSeedMappingSuccess {
  readonly ok: true;
  readonly selection: PatternSeedSelection;
  readonly identityRefs: readonly UnpinnedPersistentRef[];
}

export type PatternSeedMappingResult = PatternSeedMappingSuccess | SelectionMappingFailure;

// =============================================================================
// Internal helpers
// =============================================================================

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function failure(
  code: string,
  message: string,
  path?: string,
  details?: Record<string, unknown>,
): SelectionMappingFailure {
  return { ok: false, diagnostics: [diagnostic(code, message, path, details)] };
}

function failureFrom(
  diagnostics: readonly QueryDiagnostic[],
): SelectionMappingFailure {
  return { ok: false, diagnostics };
}

/** Convert contract errors to locale-neutral diagnostics without leaking values. */
function errorDiagnostic(
  error: unknown,
  fallbackCode: string,
  fallbackPath: string,
): QueryDiagnostic {
  if (error instanceof QueryContractError) {
    return {
      code: error.code,
      severity: "error",
      message: error.message,
      path: error.path,
    };
  }
  if (error instanceof LossyRefError) {
    return diagnostic(
      fallbackCode,
      error.message,
      fallbackPath,
      { reason: error.code, refPath: error.path },
    );
  }
  const message = error instanceof Error ? error.message : String(error);
  return diagnostic(fallbackCode, message, fallbackPath);
}

/**
 * Probe one required opaque ID field. Empty/whitespace/absent => missing;
 * non-string, padded, or numeric-looking => invalid (legacy local IDs such as
 * `"42"` are never persistent identities).
 */
function classifyIdField(value: unknown): "ok" | "missing" | "invalid" {
  if (value === undefined || value === null) return "missing";
  if (typeof value !== "string") return "invalid";
  if (value.length === 0 || value.trim() === "") return "missing";
  if (value.trim() !== value) return "invalid";
  if (/^-?\d+$/.test(value)) return "invalid";
  return "ok";
}

function requiredResolvedFields(
  resolved: ResolvedSelectionIdentity,
): ReadonlyArray<readonly [field: string, value: unknown]> {
  switch (resolved.kind) {
    case "body":
      return [["bodyId", resolved.bodyId]];
    case "part":
      return [["partId", resolved.partId]];
    case "face":
    case "edge":
    case "vertex":
      return [
        ["bodyId", resolved.bodyId],
        ["topologyId", resolved.topologyId],
      ];
    case "feature":
      return [["featureInstanceId", resolved.featureInstanceId]];
    case "sketchEntity":
      return [
        ["sketchId", resolved.sketchId],
        ["entityId", resolved.entityId],
      ];
    case "sketchVertex":
      return [
        ["sketchId", resolved.sketchId],
        ["entityId", resolved.entityId],
        ["vertexId", resolved.vertexId],
      ];
    case "region":
      return [
        ["sketchId", resolved.sketchId],
        ["regionId", resolved.regionId],
      ];
  }
}

function identityRefFor(
  scope: UnpinnedRefScope,
  resolved: ResolvedSelectionIdentity,
): UnpinnedPersistentRef {
  switch (resolved.kind) {
    case "body":
      return {
        kind: "body",
        scope,
        bodyId: resolved.bodyId as BodyId,
      };
    case "part":
      return {
        kind: "part",
        scope,
        partId: resolved.partId as PartId,
      };
    case "face":
      return {
        kind: "face",
        scope,
        bodyId: resolved.bodyId as BodyId,
        faceId: resolved.topologyId as FaceId,
      };
    case "edge":
      return {
        kind: "edge",
        scope,
        bodyId: resolved.bodyId as BodyId,
        edgeId: resolved.topologyId as EdgeId,
      };
    case "vertex":
      return {
        kind: "vertex",
        scope,
        bodyId: resolved.bodyId as BodyId,
        vertexId: resolved.topologyId as VertexId,
      };
    case "feature":
      return {
        kind: "feature",
        scope,
        featureInstanceId: resolved.featureInstanceId as FeatureInstanceId,
        ...(resolved.portId === undefined ? {} : { portId: resolved.portId }),
      };
    case "sketchEntity":
      return {
        kind: "sketchEntity",
        scope,
        sketchId: resolved.sketchId as SketchId,
        entityId: resolved.entityId as SketchEntityId,
      };
    case "sketchVertex":
      return {
        kind: "sketchVertex",
        scope,
        sketchId: resolved.sketchId as SketchId,
        entityId: resolved.entityId as SketchEntityId,
        vertexId: resolved.vertexId as SketchVertexId,
        ...(resolved.role === undefined ? {} : { role: resolved.role }),
      };
    case "region":
      return {
        kind: "region",
        scope,
        sketchId: resolved.sketchId as SketchId,
        regionId: resolved.regionId as RegionId,
        ...(resolved.signature === undefined
          ? {}
          : { signature: resolved.signature }),
        ...(resolved.paramsVersion === undefined
          ? {}
          : { paramsVersion: resolved.paramsVersion }),
      };
  }
}

/**
 * Validate the v1 ID-only (`UnpinnedRefScope`) identity scope once. Incomplete
 * owner-inheritance scopes (missing workspace/version/config) fail closed here:
 * the query contract requires an explicit pinned scope and forbids
 * head/default fallback.
 */
function queryScopeFor(
  scope: UnpinnedRefScope,
  path = "scope",
): { readonly ok: true; readonly value: QueryRefScope } | SelectionMappingFailure {
  try {
    return { ok: true, value: queryScopeFromUnpinnedRefScope(scope) };
  } catch (error) {
    return failureFrom([errorDiagnostic(
      error,
      MODELING_SELECTION_DIAGNOSTIC_CODES.invalidScope,
      path,
    )]);
  }
}

/**
 * Map one **already-resolved** identity into canonical identity + query refs.
 * No legacy field is read. Missing/blank IDs are distinguished from supplied
 * but invalid IDs (e.g. `"42"` or `" x"`).
 */
export function mapResolvedSelectionToPersistentRef(
  scope: UnpinnedRefScope,
  resolved: ResolvedSelectionIdentity,
  path = "resolved",
): SelectionRefMappingResult {
  const queryScope = queryScopeFor(scope);
  if (!queryScope.ok) return queryScope;

  if (!isRecord(resolved) || typeof resolved.kind !== "string") {
    return failure(
      MODELING_SELECTION_DIAGNOSTIC_CODES.missingPersistentId,
      "A naming-service-resolved persistent identity is required",
      path,
    );
  }
  if (!RESOLVED_SELECTION_KINDS.includes(resolved.kind)) {
    return failure(
      MODELING_SELECTION_DIAGNOSTIC_CODES.unsupportedSelectionKind,
      `Resolved identity kind "${String(resolved.kind)}" is not supported`,
      `${path}.kind`,
      { kind: String(resolved.kind) },
    );
  }

  for (const [field, value] of requiredResolvedFields(resolved)) {
    const classified = classifyIdField(value);
    if (classified === "missing") {
      return failure(
        MODELING_SELECTION_DIAGNOSTIC_CODES.missingPersistentId,
        `Missing persistent id "${field}"`,
        `${path}.${field}`,
        { kind: resolved.kind, field },
      );
    }
    if (classified === "invalid") {
      return failure(
        MODELING_SELECTION_DIAGNOSTIC_CODES.invalidPersistentId,
        `"${field}" must be a non-empty opaque persistent id (not a numeric/local id)`,
        `${path}.${field}`,
        { kind: resolved.kind, field },
      );
    }
  }

  if (
    resolved.kind === "region" &&
    resolved.paramsVersion !== undefined &&
    resolved.paramsVersion !== 1 &&
    resolved.paramsVersion !== 2
  ) {
    return failure(
      MODELING_SELECTION_DIAGNOSTIC_CODES.invalidPersistentId,
      "region paramsVersion must be 1 or 2",
      `${path}.paramsVersion`,
      { kind: resolved.kind, field: "paramsVersion" },
    );
  }

  const identityRef = identityRefFor(scope, resolved);
  try {
    // v1 ID-only gate: rejects numeric IDs, legacy keys, malformed scope, etc.
    assertUnpinnedPersistentRef(identityRef);
  } catch (error) {
    return failureFrom([errorDiagnostic(
      error,
      MODELING_SELECTION_DIAGNOSTIC_CODES.invalidPersistentId,
      path,
    )]);
  }

  let queryRef: QueryPersistentRef;
  try {
    // Single documented cross-contract conversion (identity -> compiled query).
    queryRef = fromUnpinnedPersistentRef(identityRef);
  } catch (error) {
    return failureFrom([errorDiagnostic(
      error,
      MODELING_SELECTION_DIAGNOSTIC_CODES.invalidPersistentId,
      path,
    )]);
  }

  try {
    queryRef = parseQueryPersistentRef(queryRef, `${path}.queryRef`);
  } catch (error) {
    return failureFrom([errorDiagnostic(
      error,
      MODELING_SELECTION_DIAGNOSTIC_CODES.invalidPersistentId,
      `${path}.queryRef`,
    )]);
  }

  return { ok: true, identityRef, queryRef };
}

// =============================================================================
// Existing selection kind -> shared entity kind / resolved identity kind
// =============================================================================

/**
 * Compatibility matrix. Current canvas `kind:"part"` entries address body
 * elements (`ownerBodyKey`), but the adapter never infers Body vs Part: the
 * resolved kind must say which identity domain it is.
 */
function allowedResolvedKinds(
  selection: ExistingCanvasSelectionLike,
): readonly ResolvedSelectionKind[] | undefined {
  switch (selection.kind) {
    case "part":
      return ["body", "part"];
    case "face":
      return ["face"];
    case "edge":
      return ["edge"];
    case "vertex":
      return ["vertex"];
    case "feature":
      return ["feature"];
    case "sketchEntity":
      if (selection.sketchPart === "handle") return ["sketchVertex"];
      if (selection.sketchPart === "curve") return ["sketchEntity"];
      return ["sketchEntity", "sketchVertex"];
    case "sketchConstraint":
      // No UnpinnedPersistentRef/SelectionEntityKind exists for sketch constraints.
      return [];
    case "sketchV2Entity":
      return ["sketchEntity"];
    case "sketchV2Vertex":
      return ["sketchVertex"];
    case "sketchV2Constraint":
      // No UnpinnedPersistentRef exists for sketch constraints (v1 or v2): fail closed.
      return [];
    default:
      return undefined;
  }
}

/** Existing selection kind -> shared `SelectionEntityKind` (or undefined). */
function selectionEntityKindFor(kind: string): SelectionEntityKind | undefined {
  switch (kind) {
    case "part":
      return "body";
    case "face":
      return "face";
    case "edge":
      return "edge";
    case "vertex":
      return "vertex";
    case "feature":
      return "feature";
    case "sketchEntity":
    case "sketchV2Entity":
      return "sketchEntity";
    case "sketchV2Vertex":
      return "sketchVertex";
    default:
      return undefined;
  }
}

// =============================================================================
// Existing selection -> persistent refs
// =============================================================================

/**
 * Map one existing selection entry (plus its resolved persistent identity) to
 * canonical identity/query refs.
 *
 * `ownerBodyKey`, `topologyId`, `cacheId` and `id` are deliberately not read for
 * identity. Missing `resolved` or a kind mismatch fails closed; there is no
 * nearest/area/index/legacy-handle fallback.
 */
export function mapSelectionRef(
  scope: UnpinnedRefScope,
  input: ModelingSelectionRefInput,
  path = "selection",
): SelectionRefMappingResult {
  if (!isRecord(input) || !isRecord(input.selection)) {
    return failure(
      MODELING_SELECTION_DIAGNOSTIC_CODES.missingPersistentId,
      "Selection input must carry a selection object and a resolved identity",
      path,
    );
  }
  const selection = input.selection;
  if (!isRecord(selection) || typeof selection.kind !== "string") {
    return failure(
      MODELING_SELECTION_DIAGNOSTIC_CODES.unsupportedSelectionKind,
      "Existing selection entry must carry a string kind",
      `${path}.kind`,
    );
  }

  const allowed = allowedResolvedKinds(selection);
  if (allowed === undefined) {
    return failure(
      MODELING_SELECTION_DIAGNOSTIC_CODES.unsupportedSelectionKind,
      `Existing selection kind "${selection.kind}" has no shared modeling selection mapping`,
      `${path}.kind`,
      { kind: selection.kind },
    );
  }
  if (allowed.length === 0) {
    return failure(
      MODELING_SELECTION_DIAGNOSTIC_CODES.unsupportedSelectionKind,
      `Existing selection kind "${selection.kind}" is not a persistent modeling entity`,
      `${path}.kind`,
      { kind: selection.kind },
    );
  }

  const resolved = input.resolved;
  if (resolved === undefined || resolved === null) {
    return failure(
      MODELING_SELECTION_DIAGNOSTIC_CODES.missingPersistentId,
      "Existing selection has no naming-service-resolved persistent identity",
      `${path}.resolved`,
      { kind: selection.kind },
    );
  }
  if (!isRecord(resolved) || typeof resolved.kind !== "string") {
    return failure(
      MODELING_SELECTION_DIAGNOSTIC_CODES.missingPersistentId,
      "A naming-service-resolved persistent identity is required",
      `${path}.resolved`,
      { kind: selection.kind },
    );
  }
  if (!allowed.includes(resolved.kind)) {
    return failure(
      MODELING_SELECTION_DIAGNOSTIC_CODES.identityKindMismatch,
      `Resolved identity kind "${resolved.kind}" does not match selection kind "${selection.kind}"`,
      `${path}.resolved.kind`,
      { selectionKind: selection.kind, resolvedKind: resolved.kind, allowed },
    );
  }

  return mapResolvedSelectionToPersistentRef(scope, resolved, `${path}.resolved`);
}

// =============================================================================
// SubEntityProps normalisation
// =============================================================================

/** Map the public `SubEntityType` numeric value to a selection kind. */
export function selectionKindFromSubEntityType(
  type: number,
): "face" | "edge" | "vertex" | undefined {
  if (type === EXISTING_SUB_ENTITY_TYPE.face) return "face";
  if (type === EXISTING_SUB_ENTITY_TYPE.edge) return "edge";
  if (type === EXISTING_SUB_ENTITY_TYPE.vertex) return "vertex";
  return undefined;
}

export interface ExistingSubEntitySelectionInput {
  readonly ownerBodyKey?: string;
  readonly subEntity: ExistingSubEntityPropsLike;
  readonly resolved?: ResolvedSelectionIdentity;
}

/**
 * Normalise `SubEntityProps` into the canvas-selection-shaped input used by
 * `mapSelectionRef`. The generated `id`/`cacheId` are display/session tokens
 * only; identity still comes exclusively from `resolved`.
 */
export function toExistingSelectionFromSubEntity(
  input: ExistingSubEntitySelectionInput,
): ExistingCanvasSelectionLike | undefined {
  if (!isRecord(input)) return undefined;
  const subEntity = input.subEntity;
  if (!isRecord(subEntity)) return undefined;
  const kind = selectionKindFromSubEntityType(subEntity.type);
  if (kind === undefined) return undefined;
  if (
    typeof subEntity.id !== "number" ||
    !Number.isInteger(subEntity.id) ||
    subEntity.id < 0
  ) {
    return undefined;
  }
  return {
    kind,
    id: `legacy-subentity:${kind}:${subEntity.id}`,
    ...(input.ownerBodyKey === undefined
      ? {}
      : { ownerBodyKey: input.ownerBodyKey }),
    cacheId: subEntity.id,
  };
}

/**
 * Map one `SubEntityProps` pick (face/edge/vertex) to persistent refs.
 * Unknown `type` values fail closed; legacy `cacheId`/`ownerBodyKey` are never
 * promoted to identity.
 */
export function mapSubEntitySelectionToPersistentRef(
  scope: UnpinnedRefScope,
  input: ExistingSubEntitySelectionInput,
  path = "subEntity",
): SelectionRefMappingResult {
  if (!isRecord(input) || !isRecord(input.subEntity)) {
    return failure(
      MODELING_SELECTION_DIAGNOSTIC_CODES.unsupportedSelectionKind,
      "SubEntityProps does not describe a face, edge or vertex pick",
      `${path}.subEntity`,
    );
  }
  const selection = toExistingSelectionFromSubEntity(input);
  if (selection === undefined) {
    return failure(
      MODELING_SELECTION_DIAGNOSTIC_CODES.unsupportedSelectionKind,
      "SubEntityProps does not describe a face, edge or vertex pick",
      `${path}.subEntity`,
      {
        type: input.subEntity.type,
        id: input.subEntity.id,
      },
    );
  }
  return mapSelectionRef(scope, { selection, resolved: input.resolved }, path);
}

// =============================================================================
// Literal QuerySpec mapping
// =============================================================================

function literalSpecFor(
  nodeId: string,
  refs: readonly QueryPersistentRef[],
  path: string,
): { readonly ok: true; readonly spec: LiteralQuerySpec } | SelectionMappingFailure {
  if (typeof nodeId !== "string" || nodeId.length === 0) {
    return failure(
      "query/missing-node-id",
      "Every QuerySpec node requires a creation-time nodeId",
      `${path}.nodeId`,
    );
  }
  try {
    const parsed = parseQuerySpec(
      { version: 1, nodeId, kind: "literal", refs },
      path,
    );
    if (parsed.kind !== "literal") {
      return failure(
        "query/invalid-query",
        "Literal selection mapping produced a non-literal QuerySpec",
        path,
      );
    }
    return { ok: true, spec: parsed };
  } catch (error) {
    return failureFrom([errorDiagnostic(error, "query/invalid-query", path)]);
  }
}

export interface LiteralSelectionQueryInput {
  readonly scope: UnpinnedRefScope;
  /** Node id allocated by the authoring layer (never derived from an index). */
  readonly nodeId: string;
  /** Existing selections in authored order. */
  readonly selections: readonly ModelingSelectionRefInput[];
}

/**
 * Map an ordered selection set to one `literal` QuerySpec. Order is preserved
 * exactly; duplicates are not deduped and nothing is sorted.
 */
export function literalSelectionQuery(
  input: LiteralSelectionQueryInput,
): LiteralSelectionQueryResult {
  if (!isRecord(input) || !Array.isArray(input.selections)) {
    return failure(
      "query/invalid-selection",
      "Literal selection mapping requires a selections array",
      "selections",
    );
  }
  const selections = input.selections;
  const identityRefs: UnpinnedPersistentRef[] = [];
  const queryRefs: QueryPersistentRef[] = [];
  const diagnostics: QueryDiagnostic[] = [];

  selections.forEach((entry, index) => {
    const mapped = mapSelectionRef(input.scope, entry, `selections[${index}]`);
    if (!mapped.ok) {
      diagnostics.push(...mapped.diagnostics);
      return;
    }
    identityRefs.push(mapped.identityRef);
    queryRefs.push(mapped.queryRef);
  });

  if (diagnostics.length > 0) return failureFrom(diagnostics);

  const literal = literalSpecFor(input.nodeId, queryRefs, "spec");
  if (!literal.ok) return literal;
  return { ok: true, spec: literal.spec, identityRefs };
}

// =============================================================================
// SelectionSpec + cardinality
// =============================================================================

export interface SelectionSpecMappingOptions {
  /** Explicit entity allow-list; overrides derivation from existing entries. */
  readonly entityKinds?: readonly SelectionEntityKind[];
  /** Extra filters appended after the derived entity filter (AND dimensions). */
  readonly filters?: readonly SelectionFilter[];
  readonly min?: number;
  readonly max?: number | null;
  readonly mode?: SelectionMode;
  readonly ordered?: boolean;
  readonly propagation?: readonly PropagationRule[];
}

/**
 * Derive a `SelectionSpec` from existing selection entries. Only `kind` is
 * read; persistent identity is irrelevant to a filter spec. `ordered` defaults
 * to true because canvas selection order is authored order. Unsupported kinds
 * (e.g. `sketchConstraint`) fail closed instead of being silently dropped.
 */
export function selectionSpecFromExistingSelection(
  selection: readonly Pick<ExistingCanvasSelectionLike, "kind">[] = [],
  options: SelectionSpecMappingOptions = {},
): SelectionSpecMappingResult {
  if (!Array.isArray(selection)) {
    return failure(
      "query/invalid-selection",
      "SelectionSpec mapping requires an existing selection array",
      "selection",
    );
  }
  const entries = selection;
  const derived: SelectionEntityKind[] = [];
  for (const [index, entry] of entries.entries()) {
    const kind = isRecord(entry) && typeof entry.kind === "string"
      ? entry.kind
      : undefined;
    if (kind === undefined) {
      return failure(
        MODELING_SELECTION_DIAGNOSTIC_CODES.unsupportedSelectionKind,
        "Existing selection entry must carry a string kind",
        `selection[${index}].kind`,
      );
    }
    const mapped = selectionEntityKindFor(kind);
    if (mapped === undefined) {
      return failure(
        MODELING_SELECTION_DIAGNOSTIC_CODES.unsupportedSelectionKind,
        `Existing selection kind "${kind}" has no SelectionEntityKind mapping`,
        `selection[${index}].kind`,
        { kind },
      );
    }
    if (!derived.includes(mapped)) derived.push(mapped);
  }

  const entityKinds =
    options.entityKinds === undefined ? derived : [...options.entityKinds];
  const filters: SelectionFilter[] = [];
  if (entityKinds.length > 0) {
    filters.push({ kind: "entity", allow: entityKinds });
  }
  if (options.filters !== undefined) filters.push(...options.filters);

  const candidate: SelectionSpec = {
    filters,
    min: options.min === undefined ? 0 : options.min,
    max: options.max === undefined ? null : options.max,
    mode: options.mode === undefined ? "toggle" : options.mode,
    ordered: options.ordered === undefined ? true : options.ordered,
    ...(options.propagation === undefined
      ? {}
      : { propagation: [...options.propagation] }),
  };

  try {
    return { ok: true, spec: parseSelectionSpec(candidate, "spec") };
  } catch (error) {
    return failureFrom([errorDiagnostic(error, "query/invalid-selection", "spec")]);
  }
}

/**
 * Cardinality check against the shared contract. Too few/too many and invalid
 * ranges produce structured diagnostics; no first-item truncation or padding.
 */
export function checkSelectionCardinality(
  spec: Pick<SelectionSpec, "min" | "max">,
  count: number,
): SelectionCardinalityResult {
  let cardinality: QueryCardinality;
  try {
    cardinality = cardinalityFor(count, spec.min, spec.max);
  } catch (error) {
    return {
      ok: false,
      diagnostics: [errorDiagnostic(error, "query/invalid-range", "cardinality")],
    };
  }
  if (!cardinality.ok) {
    return {
      ok: false,
      cardinality,
      diagnostics: [
        diagnostic(
          "query/invalid-selection",
          `Selection cardinality ${cardinality.code ?? "invalid"} (count=${count}, min=${cardinality.min}, max=${cardinality.max ?? "unbounded"})`,
          "cardinality",
          {
            code: cardinality.code ?? "invalid",
            count,
            min: cardinality.min,
            max: cardinality.max,
          },
        ),
      ],
    };
  }
  return { ok: true, cardinality };
}

// =============================================================================
// Ordered / boundary / pattern-seed mapping
// =============================================================================

/**
 * One ordered operand: an existing selection, its resolved identity, and the
 * QuerySpec `nodeId` allocated for this operand. Node ids are never derived
 * from array position.
 */
export interface SelectionOperandInput extends ModelingSelectionRefInput {
  readonly nodeId: string;
}

function mapOperandAt(
  scope: UnpinnedRefScope,
  operand: SelectionOperandInput,
  path: string,
): SelectionOperandResult {
  if (!isRecord(operand)) {
    return failure(
      MODELING_SELECTION_DIAGNOSTIC_CODES.missingPersistentId,
      "Ordered selection operand must be an object",
      path,
    );
  }
  const mapped = mapSelectionRef(scope, operand, path);
  if (!mapped.ok) return mapped;

  const literal = literalSpecFor(operand.nodeId, [mapped.queryRef], `${path}.spec`);
  if (!literal.ok) return literal;
  return {
    ok: true,
    spec: literal.spec,
    identityRef: mapped.identityRef,
    queryRef: mapped.queryRef,
  };
}

/** Map one ordered operand to a single-item `literal` QuerySpec. */
export function mapSelectionOperand(
  scope: UnpinnedRefScope,
  operand: SelectionOperandInput,
  path = "operand",
): SelectionOperandResult {
  return mapOperandAt(scope, operand, path);
}

interface OperandGroup {
  readonly specs: QuerySpec[];
  readonly identityRefs: UnpinnedPersistentRef[];
  readonly diagnostics: QueryDiagnostic[];
}

function mapOperandGroup(
  scope: UnpinnedRefScope,
  role: string,
  operands: unknown,
  path: string,
): OperandGroup {
  const specs: QuerySpec[] = [];
  const identityRefs: UnpinnedPersistentRef[] = [];
  const diagnostics: QueryDiagnostic[] = [];

  if (!Array.isArray(operands)) {
    diagnostics.push(diagnostic(
      "query/invalid-order",
      `Ordered group ${role} must be an array`,
      path,
    ));
    return { specs, identityRefs, diagnostics };
  }

  operands.forEach((operand, index) => {
    const mapped = mapOperandAt(
      scope,
      operand as SelectionOperandInput,
      `${path}[${index}]`,
    );
    if (!mapped.ok) {
      diagnostics.push(...mapped.diagnostics);
      return;
    }
    specs.push(mapped.spec);
    identityRefs.push(mapped.identityRef);
  });

  return { specs, identityRefs, diagnostics };
}

/**
 * Map named ordered groups (Loft profiles, guide/path, ordered operands) to
 * `OrderedSelectionGroups`. Groups stay named; flattening is rejected by the
 * shared validator (`query/role-loss`). Authored order is preserved.
 */
export function mapOrderedSelectionGroups(
  scope: UnpinnedRefScope,
  groups: Readonly<Record<string, readonly SelectionOperandInput[]>>,
  options: { readonly requiredRoles?: readonly string[] } = {},
): OrderedSelectionMappingResult {
  // Shared validator's option type is mutable; copy instead of exposing it.
  const validationOptions =
    options.requiredRoles === undefined
      ? {}
      : { requiredRoles: [...options.requiredRoles] };

  if (!isRecord(groups)) {
    const shapeCheck = validateOrderedSelectionGroups(groups, validationOptions);
    return shapeCheck.ok
      ? failure("query/invalid-order", "Ordered selection requires named groups", "groups")
      : failureFrom(shapeCheck.diagnostics);
  }

  const diagnostics: QueryDiagnostic[] = [];
  const built: OrderedSelectionGroups = {};
  const identityRefs: UnpinnedPersistentRef[] = [];

  for (const [role, operands] of Object.entries(groups)) {
    if (role.length === 0) {
      diagnostics.push(diagnostic(
        "query/invalid-order",
        "Ordered group role must be non-empty",
        "groups",
      ));
      continue;
    }
    const group = mapOperandGroup(scope, role, operands, `groups.${role}`);
    diagnostics.push(...group.diagnostics);
    built[role] = group.specs;
    identityRefs.push(...group.identityRefs);
  }

  if (diagnostics.length > 0) return failureFrom(diagnostics);

  const groupCheck = validateOrderedSelectionGroups(built, validationOptions);
  if (!groupCheck.ok) return failureFrom(groupCheck.diagnostics);
  return { ok: true, groups: built, identityRefs };
}

/**
 * Map Boundary U/V groups. U and V remain two separate ordered groups; extra
 * or missing roles fail closed (no flatten/swap).
 */
export function mapBoundarySelectionGroups(
  scope: UnpinnedRefScope,
  groups: Readonly<Record<"U" | "V", readonly SelectionOperandInput[]>>,
): BoundarySelectionMappingResult {
  if (!isRecord(groups)) {
    const shapeCheck = validateBoundarySelectionGroups(groups);
    return shapeCheck.ok
      ? failure("query/role-loss", "Boundary selection requires U and V groups", "groups")
      : failureFrom(shapeCheck.diagnostics);
  }

  const diagnostics: QueryDiagnostic[] = [];
  for (const role of Object.keys(groups)) {
    if (role !== "U" && role !== "V") {
      diagnostics.push(diagnostic(
        "query/role-loss",
        `Unexpected boundary role ${role}`,
        `groups.${role}`,
      ));
    }
  }
  for (const role of ["U", "V"] as const) {
    if (!(role in groups)) {
      diagnostics.push(diagnostic(
        "query/role-loss",
        `Missing boundary role ${role}`,
        `groups.${role}`,
      ));
    }
  }
  if (diagnostics.length > 0) return failureFrom(diagnostics);

  const u = mapOperandGroup(scope, "U", groups.U, "groups.U");
  const v = mapOperandGroup(scope, "V", groups.V, "groups.V");
  diagnostics.push(...u.diagnostics, ...v.diagnostics);
  if (diagnostics.length > 0) return failureFrom(diagnostics);

  /* eslint-disable @typescript-eslint/naming-convention -- U/V are contractual boundary roles (ADR-MAP-06) */
  const built: BoundarySelectionGroups = { U: u.specs, V: v.specs };
  /* eslint-enable @typescript-eslint/naming-convention */
  const groupCheck = validateBoundarySelectionGroups(built);
  if (!groupCheck.ok) return failureFrom(groupCheck.diagnostics);

  return {
    ok: true,
    groups: built,
    identityRefs: [...u.identityRefs, ...v.identityRefs],
  };
}

export interface PatternSeedMappingInput {
  readonly scope: UnpinnedRefScope;
  /** Seed selections in authored order (seed first). */
  readonly seeds: readonly SelectionOperandInput[];
  readonly patternOpId?: string;
  readonly instanceNames?: readonly string[];
  readonly includeSeed: boolean;
}

/**
 * Map pattern seed selections. Seeds precede generated instances; instance
 * names are metadata only (identity remains the persistent refs). Shared
 * validation rejects empty seeds and duplicate/empty instance names.
 */
export function mapPatternSeedSelection(
  input: PatternSeedMappingInput,
): PatternSeedMappingResult {
  if (!isRecord(input) || !Array.isArray(input.seeds)) {
    return failure(
      "query/invalid-order",
      "Pattern seed mapping requires a seeds array",
      "seeds",
    );
  }
  const seeds = input.seeds;
  const identityRefs: UnpinnedPersistentRef[] = [];
  const specs: QuerySpec[] = [];
  const diagnostics: QueryDiagnostic[] = [];

  seeds.forEach((seed, index) => {
    const mapped = mapOperandAt(input.scope, seed, `seeds[${index}]`);
    if (!mapped.ok) {
      diagnostics.push(...mapped.diagnostics);
      return;
    }
    specs.push(mapped.spec);
    identityRefs.push(mapped.identityRef);
  });
  if (diagnostics.length > 0) return failureFrom(diagnostics);

  try {
    const selection = parsePatternSeedSelection(
      {
        seeds: specs,
        includeSeed: input.includeSeed,
        ...(input.patternOpId === undefined
          ? {}
          : { patternOpId: input.patternOpId }),
        ...(input.instanceNames === undefined
          ? {}
          : { instanceNames: [...input.instanceNames] }),
      },
      "patternSelection",
    );
    return { ok: true, selection, identityRefs };
  } catch (error) {
    return failureFrom([errorDiagnostic(error, "query/invalid-order", "patternSelection")]);
  }
}

// =============================================================================
// Reverse projection — display only, never a selection authority
// =============================================================================

export type DisplayOnlySelectionKind =
  | "body"
  | "part"
  | "face"
  | "edge"
  | "vertex"
  | "plane"
  | "curve"
  | "surface"
  | "region"
  | "feature"
  | "sketch"
  | "sketchEntity"
  | "sketchVertex"
  | "mateConnector";

/**
 * UI display descriptor produced from a compiled/query persistent ref.
 *
 * **Display only.** This is not a `CanvasSelection`, not a persistable design
 * reference, and never a second selection authority. `store.canvas.selection`
 * remains authoritative; callers must not write this back to the store or to
 * `BriefcaseConnection.selectionSet`.
 */
export interface DisplayOnlySelectionItem {
  readonly displayOnly: true;
  readonly kind: DisplayOnlySelectionKind;
  /** Stable deterministic list key derived from the canonical ref. */
  readonly key: string;
  readonly ref: QueryPersistentRef;
}

export interface DisplaySelectionSuccess {
  readonly ok: true;
  readonly item: DisplayOnlySelectionItem;
}

export type DisplaySelectionProjection =
  | DisplaySelectionSuccess
  | SelectionMappingFailure;

export interface DisplaySelectionListSuccess {
  readonly ok: true;
  readonly items: readonly DisplayOnlySelectionItem[];
}

export type DisplaySelectionListProjection =
  | DisplaySelectionListSuccess
  | SelectionMappingFailure;

/**
 * Project one compiled/query ref to a display-only descriptor. The ref is
 * re-parsed strictly (legacy keys fail closed); no geometry or resolution
 * fallback occurs.
 */
export function projectSelectionRefForDisplay(
  ref: QueryPersistentRef,
  path = "ref",
): DisplaySelectionProjection {
  let parsed: QueryPersistentRef;
  try {
    parsed = parseQueryPersistentRef(ref, path);
  } catch (error) {
    return failureFrom([errorDiagnostic(error, "query/invalid-ref", path)]);
  }

  const kind: DisplayOnlySelectionKind = parsed.kind;
  return {
    ok: true,
    item: {
      displayOnly: true,
      kind,
      key: stableStringify(parsed),
      ref: parsed,
    },
  };
}

/**
 * Reverse-project a persisted `literal` QuerySpec to display descriptors in
 * authored order. Non-literal queries are rejected: the adapter must not
 * resolve/evaluate queries to invent a display selection.
 */
export function projectLiteralSelectionForDisplay(
  spec: QuerySpec,
  path = "spec",
): DisplaySelectionListProjection {
  let parsed: QuerySpec;
  try {
    parsed = parseQuerySpec(spec, path);
  } catch (error) {
    return failureFrom([errorDiagnostic(error, "query/invalid-query", path)]);
  }

  if (parsed.kind !== "literal") {
    return failure(
      MODELING_SELECTION_DIAGNOSTIC_CODES.unsupportedSelectionKind,
      `QuerySpec kind "${parsed.kind}" is not display-projectable without resolution; only literal selections are supported`,
      path,
      { queryKind: parsed.kind },
    );
  }

  const items: DisplayOnlySelectionItem[] = [];
  for (const [index, ref] of parsed.refs.entries()) {
    const projected = projectSelectionRefForDisplay(ref, `${path}.refs[${index}]`);
    if (!projected.ok) return projected;
    items.push(projected.item);
  }
  return { ok: true, items };
}
