/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Web default-off sketch v2 **EDITOR write path**（D-2026-12-08-06 /
 * ADR-MAP-21 §10；`VITE_SKETCH_V2_EDITOR`）。
 *
 * 边界（最小诚实切片）：
 * - 构建期开关三态 `off|shadow|enforce`，**缺省 off**；非法值 fail-closed 到
 *   off 并给出可见稳定诊断（`web-sketch-v2-editor/invalid-mode`）。本开关
 *   **不改变**既有只读 `VITE_SKETCH_V2_MODE` 行为；编辑器写只在开关非 off
 *   **且**当前设计是 v2（`getSketchDesign` 严格解析成功）时可达。
 * - 批次只由六类已批准 op 组成（createEntity/updateEntity/deleteEntity/
 *   createConstraint/updateConstraintDimension/deleteConstraint），三基点
 *   （`baseRevision`/`baseDesignHash`/`baseJournalSeq`）取自当前 v2 设计 head；
 *   `opId` 批次内唯一，`create*` 的 `draftKey` 只是批次内关联名（不持久、
 *   不跨批次、**不是**身份）。本模块**不铸造任何持久 ID**：稳定 ID 只来自
 *   设计读面或服务端 `idMap`。
 * - 每个批次在派发前都经 shared `parseSketchEditRequestV2` 严格复验（未知
 *   key/draft 引用/非法几何一律 `rpc-v2/*` 稳定码）。
 * - `off`：稳定 `web-sketch-v2-editor/editor-off`、零发送。
 * - `shadow`：允许构建/严格校验批次并返回 `preview`，但**绝不派发**
 *   （`web-sketch-v2-editor/shadow-no-write`，零写、零 idMap 合并）。
 * - `enforce`：一次 `applySketchEdit` 调用 = 一个批次；本地三基点相等性
 *   预检失败 → `sketch/base-stale` 零发送；成功后合并服务端 `idMap` 并把
 *   head 前进到返回的新 revision/designHash/journalSeq。
 * - 后端稳定码（`sketch/base-stale`/`sketch/entity-in-use`/`sketch/lease-required`
 *   …）原样透出；不提供 drag、不写 legacy `updateSketch`、不直接写 BIS/params。
 */

import {
  type ManualConstraintKind,
  type Quantity,
  type RpcV2FieldErrorCode,
  RpcV2FieldError,
  SKETCH_EDIT_MAX_OPS_V2,
  type SketchBindingSide,
  type SketchContinuity,
  type SketchDesignV2Read,
  type SketchDiagnostic,
  type SketchDimensionConstraint,
  type SketchEditBindingRefV2,
  type SketchEditBindingV2,
  type SketchEditErrorCode,
  type SketchEditIdMapEntryV2,
  type SketchEditOpV2,
  type SketchEditRequestV2,
  type SketchEditResultV2,
  type SketchEntityClass,
  type SketchEntityGeometry,
  type SketchEntityId,
  type SketchRevision,
  type SketchConstraintId,
  type SketchId,
  type SketchVertexId,
  checkSketchEditBasePinsV2,
  parseSketchEditRequestV2,
  parseSketchEditResultV2,
} from '@luban-cad/shared';

// =============================================================================
// Flag (VITE_SKETCH_V2_EDITOR)
// =============================================================================

export type SketchV2EditorMode = 'off' | 'shadow' | 'enforce';

/** 本切片新增的 web 稳定码；shared `rpc-v2/*` 与 backend `sketch/*` 码原样保留。 */
export type SketchV2EditorErrorCode =
  | RpcV2FieldErrorCode
  | SketchEditErrorCode
  | 'web-sketch-v2-editor/invalid-mode'
  | 'web-sketch-v2-editor/editor-off'
  | 'web-sketch-v2-editor/design-not-v2'
  | 'web-sketch-v2-editor/shadow-no-write'
  | 'web-sketch-v2-editor/transport-failed'
  | 'web-sketch-v2-editor/invalid-result'
  | 'web-sketch-v2-editor/id-map-conflict';

/** Locale-neutral 稳定诊断（UI 以 code/path 呈现，message 只作细节）。 */
export interface SketchV2EditorIssue {
  readonly code: SketchV2EditorErrorCode;
  readonly path: string;
  readonly message: string;
}

export function formatSketchV2EditorIssue(issue: SketchV2EditorIssue): string {
  return `${issue.code} @ ${issue.path}`;
}

export interface SketchV2EditorModeResolution {
  /** 生效模式；非法值固定回落 off（fail-closed）。 */
  readonly mode: SketchV2EditorMode;
  /** 非法配置诊断；合法/缺省时 undefined。 */
  readonly issue?: SketchV2EditorIssue;
}

/**
 * 解析 `VITE_SKETCH_V2_EDITOR`：
 * - 缺省/空串 → off（构建缺省即产品缺省）；
 * - `off|shadow|enforce`（trim + 大小写不敏感，同既有 VITE_* 口径）→ 对应模式；
 * - 其它任何非空值 → off + `web-sketch-v2-editor/invalid-mode`（绝不猜意图）。
 */
export function resolveSketchV2EditorMode(
  raw: string | undefined = import.meta.env.VITE_SKETCH_V2_EDITOR,
): SketchV2EditorModeResolution {
  const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (normalized === '') return { mode: 'off' };
  if (normalized === 'off' || normalized === 'shadow' || normalized === 'enforce')
    return { mode: normalized };
  return {
    mode: 'off',
    issue: {
      code: 'web-sketch-v2-editor/invalid-mode',
      path: 'VITE_SKETCH_V2_EDITOR',
      message: `invalid VITE_SKETCH_V2_EDITOR value "${raw.trim()}"; sketch v2 edits are disabled`,
    },
  };
}

// =============================================================================
// Batch pins (three base pins from the current v2 design head)
// =============================================================================

export interface SketchEditBatchPins {
  readonly sketchId: SketchId;
  readonly baseRevision: SketchRevision;
  readonly baseDesignHash: string;
  readonly baseJournalSeq: number;
}

export function sketchEditBatchPinsFromDesign(design: SketchDesignV2Read): SketchEditBatchPins {
  return {
    sketchId: design.sketchId,
    baseRevision: design.sketchRevision,
    baseDesignHash: design.designHash,
    baseJournalSeq: design.journalSeq,
  };
}

// =============================================================================
// Web-facing op inputs
//
// IDs/bindings are accepted as plain strings; `build()` re-validates them with
// the shared strict parser (canonical `lbid_` only). The builder never mints
// IDs, so an invalid string fails closed instead of being "repaired".
// =============================================================================

/** `SketchEditBindingRefV2` 的 vertex 结构角色（与 shared op DTO 同源）。 */
type SketchEditVertexRole = Extract<SketchEditBindingRefV2, { readonly kind: 'vertex' }>['role'];

export type SketchEditBindingRefInputV2 =
  | { readonly kind: 'entity'; readonly entityId: string }
  | {
      readonly kind: 'vertex';
      readonly entityId: string;
      readonly vertexId: string;
      readonly role: SketchEditVertexRole;
    }
  | { readonly kind: 'origin' }
  | { readonly kind: 'draftEntity'; readonly draftKey: string }
  | { readonly kind: 'draftVertex'; readonly draftKey: string; readonly role: SketchEditVertexRole };

export interface SketchEditBindingInputV2 {
  readonly ref: SketchEditBindingRefInputV2;
  readonly role: string;
  readonly side?: SketchBindingSide;
}

export interface CreateEntityOpInput {
  readonly entityClass: SketchEntityClass;
  readonly geometry: SketchEntityGeometry;
}

export interface CreateConstraintOpInput {
  readonly constraintKind: ManualConstraintKind;
  readonly bindings: readonly SketchEditBindingInputV2[];
  readonly dimension?: SketchDimensionConstraint;
  readonly continuity?: SketchContinuity;
  readonly groupId?: string;
}

export interface UpdateConstraintDimensionOpInput {
  readonly nominal?: Quantity;
  readonly driving?: boolean;
}

/** 可选的显式 key；缺省由 builder 生成（批次内唯一、非持久）。 */
export interface SketchEditOpKeyOptions {
  readonly opId?: string;
  readonly draftKey?: string;
}

export interface SketchEditBatchOptions {
  /** 批次 id 前缀（诊断/日志用；缺省自动生成）。不是身份。 */
  readonly batchId?: string;
}

function toBindingInput(binding: SketchEditBindingInputV2): SketchEditBindingV2 {
  const ref = binding.ref;
  const mapped: SketchEditBindingRefV2 = (() => {
    switch (ref.kind) {
      case 'entity':
        return { kind: 'entity', entityId: ref.entityId as SketchEntityId };
      case 'vertex':
        return {
          kind: 'vertex',
          entityId: ref.entityId as SketchEntityId,
          vertexId: ref.vertexId as SketchVertexId,
          role: ref.role,
        };
      case 'origin':
        return { kind: 'origin' };
      case 'draftEntity':
        return { kind: 'draftEntity', draftKey: ref.draftKey };
      case 'draftVertex':
        return { kind: 'draftVertex', draftKey: ref.draftKey, role: ref.role };
    }
  })();
  return {
    ref: mapped,
    role: binding.role,
    ...(binding.side === undefined ? {} : { side: binding.side }),
  };
}

// =============================================================================
// Batch builder
// =============================================================================

interface BatchKeyState {
  readonly batchId: string;
  readonly usedOpIds: Set<string>;
  readonly usedDraftKeys: Set<string>;
  sequence: number;
}

function keyError(code: 'rpc-v2/duplicate-op-id' | 'rpc-v2/duplicate-draft-key', path: string): never {
  throw new RpcV2FieldError(code, path, `duplicate ${path.endsWith('.draftKey') ? 'draftKey' : 'opId'} in batch`);
}

function allocateOpId(state: BatchKeyState, opIndex: number, explicit?: string): string {
  const opId = explicit ?? `${state.batchId}:op:${++state.sequence}`;
  if (state.usedOpIds.has(opId))
    keyError('rpc-v2/duplicate-op-id', `sketchEditRequest.ops[${opIndex}].opId`);
  state.usedOpIds.add(opId);
  return opId;
}

function allocateDraftKey(state: BatchKeyState, opIndex: number, explicit?: string): string {
  const draftKey = explicit ?? `${state.batchId}:draft:${++state.sequence}`;
  if (state.usedDraftKeys.has(draftKey))
    keyError('rpc-v2/duplicate-draft-key', `sketchEditRequest.ops[${opIndex}].draftKey`);
  state.usedDraftKeys.add(draftKey);
  return draftKey;
}

function pushOp(ops: SketchEditOpV2[], op: SketchEditOpV2): void {
  if (ops.length >= SKETCH_EDIT_MAX_OPS_V2)
    throw new RpcV2FieldError(
      'rpc-v2/invalid-envelope',
      `sketchEditRequest.ops[${ops.length}]`,
      `ops must be a non-empty array of at most ${SKETCH_EDIT_MAX_OPS_V2} entries`,
    );
  ops.push(op);
}

let batchSequence = 0;

/**
 * 有序批次构造器。只暴露六个已批准的 op 方法 + `build()`；不提供 drag、
 * 不提供第二写 API、不铸造持久 ID。所有映射在 `build()` 时经 shared 严格
 * 解析器复验。
 */
export class SketchEditBatchBuilder {
  private readonly pins: SketchEditBatchPins;
  private readonly keyState: BatchKeyState;
  private readonly ops: SketchEditOpV2[] = [];

  public constructor(pins: SketchEditBatchPins, options?: SketchEditBatchOptions) {
    const explicitBatchId = options?.batchId;
    if (
      explicitBatchId !== undefined
      && (explicitBatchId.length === 0 || explicitBatchId.trim() !== explicitBatchId)
    ) {
      throw new RpcV2FieldError(
        'rpc-v2/invalid-envelope',
        'batchId',
        'batchId must be a non-empty trimmed string',
      );
    }
    this.pins = pins;
    this.keyState = {
      batchId: explicitBatchId ?? `skb${++batchSequence}`,
      usedOpIds: new Set<string>(),
      usedDraftKeys: new Set<string>(),
      sequence: 0,
    };
  }

  public createEntity(
    input: CreateEntityOpInput,
    keys?: SketchEditOpKeyOptions,
  ): Extract<SketchEditOpV2, { readonly kind: 'createEntity' }> {
    const index = this.ops.length;
    const op: SketchEditOpV2 = {
      kind: 'createEntity',
      opId: allocateOpId(this.keyState, index, keys?.opId),
      draftKey: allocateDraftKey(this.keyState, index, keys?.draftKey),
      entityClass: input.entityClass,
      geometry: input.geometry,
    };
    pushOp(this.ops, op);
    return op as Extract<SketchEditOpV2, { readonly kind: 'createEntity' }>;
  }

  public updateEntity(
    entityId: string,
    geometry: SketchEntityGeometry,
    keys?: SketchEditOpKeyOptions,
  ): Extract<SketchEditOpV2, { readonly kind: 'updateEntity' }> {
    const index = this.ops.length;
    const op: SketchEditOpV2 = {
      kind: 'updateEntity',
      opId: allocateOpId(this.keyState, index, keys?.opId),
      entityId: entityId as SketchEntityId,
      geometry,
    };
    pushOp(this.ops, op);
    return op as Extract<SketchEditOpV2, { readonly kind: 'updateEntity' }>;
  }

  public deleteEntity(
    entityId: string,
    keys?: SketchEditOpKeyOptions,
  ): Extract<SketchEditOpV2, { readonly kind: 'deleteEntity' }> {
    const index = this.ops.length;
    const op: SketchEditOpV2 = {
      kind: 'deleteEntity',
      opId: allocateOpId(this.keyState, index, keys?.opId),
      entityId: entityId as SketchEntityId,
    };
    pushOp(this.ops, op);
    return op as Extract<SketchEditOpV2, { readonly kind: 'deleteEntity' }>;
  }

  public createConstraint(
    input: CreateConstraintOpInput,
    keys?: SketchEditOpKeyOptions,
  ): Extract<SketchEditOpV2, { readonly kind: 'createConstraint' }> {
    const index = this.ops.length;
    const op: SketchEditOpV2 = {
      kind: 'createConstraint',
      opId: allocateOpId(this.keyState, index, keys?.opId),
      draftKey: allocateDraftKey(this.keyState, index, keys?.draftKey),
      constraintKind: input.constraintKind,
      bindings: input.bindings.map(toBindingInput),
      ...(input.dimension === undefined ? {} : { dimension: input.dimension }),
      ...(input.continuity === undefined ? {} : { continuity: input.continuity }),
      ...(input.groupId === undefined ? {} : { groupId: input.groupId }),
    };
    pushOp(this.ops, op);
    return op as Extract<SketchEditOpV2, { readonly kind: 'createConstraint' }>;
  }

  public updateConstraintDimension(
    constraintId: string,
    input: UpdateConstraintDimensionOpInput,
    keys?: SketchEditOpKeyOptions,
  ): Extract<SketchEditOpV2, { readonly kind: 'updateConstraintDimension' }> {
    const index = this.ops.length;
    const op: SketchEditOpV2 = {
      kind: 'updateConstraintDimension',
      opId: allocateOpId(this.keyState, index, keys?.opId),
      constraintId: constraintId as SketchConstraintId,
      ...(input.nominal === undefined ? {} : { nominal: input.nominal }),
      ...(input.driving === undefined ? {} : { driving: input.driving }),
    };
    pushOp(this.ops, op);
    return op as Extract<SketchEditOpV2, { readonly kind: 'updateConstraintDimension' }>;
  }

  public deleteConstraint(
    constraintId: string,
    keys?: SketchEditOpKeyOptions,
  ): Extract<SketchEditOpV2, { readonly kind: 'deleteConstraint' }> {
    const index = this.ops.length;
    const op: SketchEditOpV2 = {
      kind: 'deleteConstraint',
      opId: allocateOpId(this.keyState, index, keys?.opId),
      constraintId: constraintId as SketchConstraintId,
    };
    pushOp(this.ops, op);
    return op as Extract<SketchEditOpV2, { readonly kind: 'deleteConstraint' }>;
  }

  /** 生成并严格复验请求；空批次/非法 key/未知 draft 引用在此 fail closed。 */
  public build(): SketchEditRequestV2 {
    return buildSketchEditRequestV2(this.pins, this.ops);
  }
}

/** 从当前 v2 设计 head 开批次（三基点固定）。 */
export function createSketchEditBatch(
  design: SketchDesignV2Read,
  options?: SketchEditBatchOptions,
): SketchEditBatchBuilder {
  return new SketchEditBatchBuilder(sketchEditBatchPinsFromDesign(design), options);
}

/**
 * 用调用方 ops 构建请求（三基点 + `requestVersion:2`），并立即经 shared
 * 严格解析器复验。调用方若需草稿关联，应使用 builder 生成 draftKey。
 */
export function buildSketchEditRequestV2(
  pins: SketchEditBatchPins,
  ops: readonly SketchEditOpV2[],
): SketchEditRequestV2 {
  return parseSketchEditRequestV2(
    {
      requestVersion: 2,
      sketchId: pins.sketchId,
      baseRevision: pins.baseRevision,
      baseDesignHash: pins.baseDesignHash,
      baseJournalSeq: pins.baseJournalSeq,
      ops: [...ops],
    },
    `sketchEditRequest:${pins.sketchId}`,
  );
}

// =============================================================================
// idMap merge
// =============================================================================

export type SketchV2IdMap = ReadonlyMap<string, SketchEditIdMapEntryV2>;

export type MergeSketchEditIdMapResult =
  | {
      readonly ok: true;
      /** 新 Map（不改输入）；已存在且完全一致的条目保持一份。 */
      readonly map: SketchV2IdMap;
      /** 本次真正新增的条目（幂等重复不计入）。 */
      readonly merged: readonly SketchEditIdMapEntryV2[];
    }
  | { readonly ok: false; readonly issue: SketchV2EditorIssue };

/**
 * 合并服务端返回的 idMap：
 * - draftKey 只在批次内关联；同 key 同 stableId/kind 幂等；
 * - 同 key 不同 stableId/kind → `web-sketch-v2-editor/id-map-conflict`
 *   （不静默覆盖已合并的身份）。
 */
export function mergeSketchEditIdMap(
  existing: SketchV2IdMap | undefined,
  idMap: readonly SketchEditIdMapEntryV2[],
): MergeSketchEditIdMapResult {
  const map = new Map<string, SketchEditIdMapEntryV2>(existing ?? []);
  const merged: SketchEditIdMapEntryV2[] = [];
  for (let index = 0; index < idMap.length; index++) {
    const entry = idMap[index]!;
    const previous = map.get(entry.draftKey);
    if (previous !== undefined) {
      if (previous.stableId === entry.stableId && previous.kind === entry.kind) continue;
      return {
        ok: false,
        issue: {
          code: 'web-sketch-v2-editor/id-map-conflict',
          path: `sketchEditResult.idMap[${index}].draftKey`,
          message: `draftKey ${entry.draftKey} was already merged with a different stable identity`,
        },
      };
    }
    map.set(entry.draftKey, entry);
    merged.push(entry);
  }
  return { ok: true, map, merged };
}

// =============================================================================
// Commit (off / shadow / enforce)
// =============================================================================

export interface SketchV2EditSuccessOutcome {
  readonly ok: true;
  readonly sketchId: SketchId;
  readonly sketchRevision: SketchRevision;
  readonly designHash: string;
  readonly journalSeq: number;
  readonly idMap: readonly SketchEditIdMapEntryV2[];
  /** 既有 map + 本次 idMap 的合并结果（新 Map）。 */
  readonly mergedIdMap: SketchV2IdMap;
}

export interface SketchV2EditFailureOutcome {
  readonly ok: false;
  readonly code: SketchV2EditorErrorCode;
  readonly error: string;
  readonly opIndex?: number;
  readonly opId?: string;
  readonly path?: string;
  readonly diagnostics?: readonly SketchDiagnostic[];
  /** shadow：已构建/严格校验的批次（零写预览）。 */
  readonly preview?: SketchEditRequestV2;
  /** 本地三基点预检失败细节（`sketch/base-stale`）。 */
  readonly stalePin?: {
    readonly pin: 'revision' | 'designHash' | 'journalSeq';
    readonly expected: number | string;
    readonly actual: number | string;
  };
}

export type SketchV2EditOutcome = SketchV2EditSuccessOutcome | SketchV2EditFailureOutcome;

/** 构造稳定失败结果（hook 早期门与 commit 共用，避免两套错误形状）。 */
export function sketchV2EditorFailure(
  code: SketchV2EditorErrorCode,
  path: string,
  error: string,
): SketchV2EditFailureOutcome {
  return { ok: false, code, error, path };
}

export interface CommitSketchV2EditInput {
  readonly mode: SketchV2EditorMode;
  /** 当前 v2 设计（严格解析成功）；缺省=不可写（设计必须是 v2）。 */
  readonly design?: SketchDesignV2Read;
  readonly request: SketchEditRequestV2;
  /** 已有 draftKey→stableId 合并表（可省略）。 */
  readonly idMap?: SketchV2IdMap;
  /** enforce 传输；off/shadow 不会被调用。返回原始 `applySketchEdit` 结果。 */
  readonly send?: (request: SketchEditRequestV2) => Promise<unknown>;
}

/**
 * 唯一提交门：
 * - off → `editor-off`（零发送）；
 * - 无 v2 设计 → `design-not-v2`（零发送，绝不回退 legacy updateSketch）；
 * - request 严格复验 → shared `rpc-v2/*`（零发送）；
 * - 本地三基点相等性预检 → `sketch/base-stale`（零发送；旧 base 不复活）；
 * - shadow → `shadow-no-write` + `preview`（零发送）；
 * - enforce → 一次发送；后端失败原样透出；成功合并 idMap 并返回新 head。
 */
export async function commitSketchV2Edit(
  input: CommitSketchV2EditInput,
): Promise<SketchV2EditOutcome> {
  if (input.mode === 'off') {
    return sketchV2EditorFailure(
      'web-sketch-v2-editor/editor-off',
      'VITE_SKETCH_V2_EDITOR',
      'sketch v2 edits are disabled (VITE_SKETCH_V2_EDITOR=off)',
    );
  }
  const design = input.design;
  if (design === undefined) {
    return sketchV2EditorFailure(
      'web-sketch-v2-editor/design-not-v2',
      'sketchDesign',
      'no v2 design is loaded; v2 rows never fall back to legacy updateSketch',
    );
  }

  let request: SketchEditRequestV2;
  try {
    request = parseSketchEditRequestV2(input.request, `sketchEditRequest:${design.sketchId}`);
  } catch (error) {
    if (error instanceof RpcV2FieldError)
      return { ok: false, code: error.code, error: error.message, path: error.path };
    throw error;
  }

  if (request.sketchId !== design.sketchId) {
    return {
      ok: false,
      code: 'rpc-v2/sketch-id-mismatch',
      path: 'sketchEditRequest.sketchId',
      error: 'request.sketchId does not match the loaded v2 design',
    };
  }

  const pinCheck = checkSketchEditBasePinsV2(request, design);
  if (!pinCheck.ok) {
    return {
      ok: false,
      code: pinCheck.code,
      path: `sketchEditRequest.base${pinCheck.pin === 'revision' ? 'Revision' : pinCheck.pin === 'designHash' ? 'DesignHash' : 'JournalSeq'}`,
      error: `stale base ${pinCheck.pin}: expected ${String(pinCheck.expected)}, current head ${String(pinCheck.actual)}`,
      stalePin: {
        pin: pinCheck.pin,
        expected: pinCheck.expected,
        actual: pinCheck.actual,
      },
    };
  }

  if (input.mode === 'shadow') {
    return {
      ok: false,
      code: 'web-sketch-v2-editor/shadow-no-write',
      path: `sketch:${request.sketchId}`,
      error: 'shadow mode validates and previews sketch v2 edits but never dispatches them',
      preview: request,
    };
  }

  const send = input.send;
  if (send === undefined) {
    return sketchV2EditorFailure(
      'web-sketch-v2-editor/transport-failed',
      'applySketchEdit',
      'no applySketchEdit transport is wired',
    );
  }

  let raw: unknown;
  try {
    raw = await send(request);
  } catch (error) {
    return sketchV2EditorFailure(
      'web-sketch-v2-editor/transport-failed',
      'applySketchEdit',
      error instanceof Error ? error.message : String(error),
    );
  }

  let result: SketchEditResultV2;
  try {
    result = parseSketchEditResultV2(raw, 'sketchEditResult');
  } catch (error) {
    if (error instanceof RpcV2FieldError)
      return { ok: false, code: error.code, error: error.message, path: error.path };
    throw error;
  }

  if (!result.ok) {
    return {
      ok: false,
      code: result.code,
      error: result.error,
      ...(result.opIndex === undefined ? {} : { opIndex: result.opIndex }),
      ...(result.opId === undefined ? {} : { opId: result.opId }),
      ...(result.path === undefined ? {} : { path: result.path }),
      ...(result.diagnostics === undefined ? {} : { diagnostics: result.diagnostics }),
    };
  }

  if (result.sketchId !== request.sketchId) {
    return sketchV2EditorFailure(
      'web-sketch-v2-editor/invalid-result',
      'sketchEditResult.sketchId',
      'applySketchEdit returned a different sketchId than the request',
    );
  }

  const merge = mergeSketchEditIdMap(input.idMap, result.idMap);
  if (!merge.ok) return { ok: false, code: merge.issue.code, error: merge.issue.message, path: merge.issue.path };

  return {
    ok: true,
    sketchId: result.sketchId,
    sketchRevision: result.sketchRevision,
    designHash: result.designHash,
    journalSeq: result.journalSeq,
    idMap: result.idMap,
    mergedIdMap: merge.map,
  };
}
