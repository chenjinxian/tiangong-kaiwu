/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Web default-off sketch v2 **EDITOR write path**（D-2026-12-08-06 /
 * ADR-MAP-21 §10；`VITE_SKETCH_V2_EDITOR`）。
 *
 * 边界（最小诚实切片）：
 * - 产品路线固定（ADR-FT-08 / AIRR-FT08-S3，web v2-only）：
 *   `resolveSketchV2EditorMode()` 不带参数时恒为 `enforce`；
 *   `import.meta.env.VITE_SKETCH_V2_EDITOR` **不再读取**。显式 `raw` 参数仅供
 *   单元测试覆盖三态/非法值解析；非法值 fail-closed 到 off 并给出可见稳定诊断
 *   （`web-sketch-v2-editor/invalid-mode`）。编辑器写仍只在当前设计是 v2
 *   （`getSketchDesign` 严格解析成功）时可达。
 * - 批次只由六类已批准 op（createEntity/updateEntity/deleteEntity/
 *   createConstraint/updateConstraintDimension/deleteConstraint）与 SK-C13
 *   additive（`transferVertexLineage`；C2-W08 A1 追加 web-only
 *   `mergeVertices` 暴露）组成，三基点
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
  type PersistedExpression,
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
  type SketchEditVertexAttachmentV2,
  type SketchEditableEntityClass,
  type SketchEntityClass,
  type SketchEntityGeometry,
  type SketchEntityId,
  type SketchRelationId,
  type SketchRelationKind,
  type SketchRelationParametersV1,
  type SketchRevision,
  type SketchConstraintId,
  type SketchId,
  type SketchOutputStateV1,
  type SketchVertexId,
  checkSketchEditBasePinsV2,
  parseSketchEditRequestV2,
  parseSketchEditResultV2,
} from '@luban-cad/shared';
import type { SketchV2DesignView } from './sketch-v2-readsurface.js';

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
  | 'web-sketch-v2-editor/id-map-conflict'
  // S4a/S4b 通用计划助手 `commitSketchV2EditPlan` 的本地稳定码（无写系统 /
  // 传输异常）。仅补类型面，运行时码不变。
  | 'web-sketch-v2-edit/system-unavailable'
  | 'web-sketch-v2-edit/transport-failed'
  // P1-A relations web slice（Draft ADR 2026-12-10，default off）：
  // 工具侧关系批次稳定码；不新增第二写入/契约通道。
  | 'web-sketch-v2-relations/system-unavailable'
  | 'web-sketch-v2-relations/missing-id-map';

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
 * 解析显式 `raw` 值。**产品调用方不传参** → 固定 `enforce`；env 不再读取。
 * 显式参数仅供单元测试覆盖解析：
 * - 缺省（不传参/undefined）→ enforce（固定的产品路线）；
 * - 空串 → off（显式测试输入；无诊断）；
 * - `off|shadow|enforce`（trim + 大小写不敏感，同既有 VITE_* 口径）→ 对应模式；
 * - 其它任何非空值 → off + `web-sketch-v2-editor/invalid-mode`（绝不猜意图）。
 */
export function resolveSketchV2EditorMode(
  raw: string | undefined = 'enforce',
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

/**
 * SK-C13 additive（shared v1.90，默认 off）：createEntity 的创建期顶点附着输入。
 * 目标必须是稳定 vertex（`lbid_`）或同批更早的 draftVertex；本模块不铸造 ID。
 */
export type SketchEditVertexAttachmentTargetInputV2 =
  | {
      readonly kind: 'vertex';
      readonly entityId: string;
      readonly vertexId: string;
      readonly role: SketchEditVertexRole;
    }
  | { readonly kind: 'draftVertex'; readonly draftKey: string; readonly role: SketchEditVertexRole };

export interface SketchEditVertexAttachmentInputV2 {
  /** 新实体自身的结构角色（line: start/end）。 */
  readonly role: SketchEditVertexRole;
  readonly target: SketchEditVertexAttachmentTargetInputV2;
}

export interface CreateEntityOpInput {
  readonly entityClass: SketchEntityClass;
  readonly geometry: SketchEntityGeometry;
  /** 创建期顶点附着（缺省=全部新建单 owner 顶点）；build() 经 shared 严格复验。 */
  readonly vertexAttachments?: readonly SketchEditVertexAttachmentInputV2[];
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
  /**
   * v1.90 additive（Phase A，default off）：表达式三态——缺省=保持；
   * `null`=显式清除；对象=设置（必须同批 nominal、driving!==false）。
   * shared `parseSketchEditRequestV2` 在 build() 时严格复验。
   */
  readonly expression?: PersistedExpression | null;
}

/**
 * v1.90 relation op 输入（Draft ADR 2026-12-10，default off）：Mirror + Pattern。
 * 参数形状直接复用 shared 设计 schema；`build()` 经 shared `parseSketchEditRequestV2`
 * 复验 canonical seed/参数 kind 一致性/reserved kind（稳定 `rpc-v2/*` 拒收）。
 */
export interface CreateRelationOpInput {
  readonly relationKind: SketchRelationKind;
  readonly seedEntityIds: readonly string[];
  readonly parameters: SketchRelationParametersV1;
}

/** 可选的显式 key；缺省由 builder 生成（批次内唯一、非持久）。 */
export interface SketchEditOpKeyOptions {
  readonly opId?: string;
  readonly draftKey?: string;
}

/**
 * `updateEntity` 附加选项：既有显式 op key + v1.94 S4c-1 可选 `entityClass`。
 *
 * `entityClass` 只在显式给出时进入 op；缺省**不合成**任何默认值（class 保持
 * 不变）。值域 `normal|construction` 由 shared `parseSketchEditRequestV2` 在
 * `build()` 时复验（annotation/reference/未知值 fail-closed）。
 */
export interface UpdateEntityOpOptions extends SketchEditOpKeyOptions {
  readonly entityClass?: SketchEditableEntityClass;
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
 * 有序批次构造器。暴露 ADR-MAP-21 D-21.6 六个已批准 op 方法、SK-C13
 * additive 的显式 `transferVertexLineage`/`mergeVertices`（默认 off；后者为
 * C2-W08 A1 端点身份合并的 web-only additive 暴露，shared 契约 1.90.0 既有
 * op，不新增契约）、v1.90 relation op（`createRelation`/`updateRelation`/
 * `deleteRelation`/`skipRelationInstance`；shared 契约已存在，web 仅暴露调用面）
 * 与 `build()`；不提供 drag、不提供第二写 API、不铸造持久 ID。所有映射在
 * `build()` 时经 shared 严格解析器复验。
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
      ...(input.vertexAttachments === undefined
        ? {}
        : {
            vertexAttachments: input.vertexAttachments.map((attachment) => ({
              role: attachment.role,
              target: attachment.target.kind === 'vertex'
                ? {
                    kind: 'vertex' as const,
                    entityId: attachment.target.entityId as SketchEntityId,
                    vertexId: attachment.target.vertexId as SketchVertexId,
                    role: attachment.target.role,
                  }
                : {
                    kind: 'draftVertex' as const,
                    draftKey: attachment.target.draftKey,
                    role: attachment.target.role,
                  },
            })),
          }),
    };
    pushOp(this.ops, op);
    return op as Extract<SketchEditOpV2, { readonly kind: 'createEntity' }>;
  }

  public updateEntity(
    entityId: string,
    geometry: SketchEntityGeometry,
    options?: UpdateEntityOpOptions,
  ): Extract<SketchEditOpV2, { readonly kind: 'updateEntity' }> {
    const index = this.ops.length;
    const op: SketchEditOpV2 = {
      kind: 'updateEntity',
      opId: allocateOpId(this.keyState, index, options?.opId),
      entityId: entityId as SketchEntityId,
      // v1.94 S4c-1 additive：只在显式给出时携带；缺省=class 不变（不合成默认）。
      ...(options?.entityClass === undefined ? {} : { entityClass: options.entityClass }),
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
      ...(input.expression === undefined ? {} : { expression: input.expression }),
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

  /**
   * v1.90 relation op（Draft ADR 2026-12-10，default off；Mirror 首切片）：
   * 一条 `createRelation` 由服务端在同一事务内生成整组实例；本方法**不**生成
   * 独立几何副本、不铸造 ID。seed 只接受稳定 `lbid_`（同批 draft 不在本切片）。
   * `build()` 经 shared 严格 parser 复验；reserved kind/external mirror line
   * 稳定拒收。
   */
  public createRelation(
    input: CreateRelationOpInput,
    keys?: SketchEditOpKeyOptions,
  ): Extract<SketchEditOpV2, { readonly kind: 'createRelation' }> {
    const index = this.ops.length;
    const op: SketchEditOpV2 = {
      kind: 'createRelation',
      opId: allocateOpId(this.keyState, index, keys?.opId),
      draftKey: allocateDraftKey(this.keyState, index, keys?.draftKey),
      relationKind: input.relationKind,
      seedEntityIds: input.seedEntityIds.map((entityId) => entityId as SketchEntityId),
      parameters: input.parameters,
    };
    pushOp(this.ops, op);
    return op as Extract<SketchEditOpV2, { readonly kind: 'createRelation' }>;
  }

  /**
   * v1.90 relation op（Draft ADR 2026-12-10 §4.1，default off）：参数**全量
   * 替换**；kind/seed 集不可变（Phase 1）。一条 op 一次 undo；count 增大的
   * 新实例由服务端在同一事务内分配。`build()` 经 shared 严格 parser 复验。
   */
  public updateRelation(
    relationId: string,
    parameters: SketchRelationParametersV1,
    keys?: SketchEditOpKeyOptions,
  ): Extract<SketchEditOpV2, { readonly kind: 'updateRelation' }> {
    const index = this.ops.length;
    const op: SketchEditOpV2 = {
      kind: 'updateRelation',
      opId: allocateOpId(this.keyState, index, keys?.opId),
      relationId: relationId as SketchRelationId,
      parameters,
    };
    pushOp(this.ops, op);
    return op as Extract<SketchEditOpV2, { readonly kind: 'updateRelation' }>;
  }

  /**
   * v1.90 relation op（default off）：删除整条关系；服务端级联 tombstone 生成
   * 实体/顶点/约束，seed 保留。下游引用守卫失败由服务端稳定码透出（零写）。
   */
  public deleteRelation(
    relationId: string,
    keys?: SketchEditOpKeyOptions,
  ): Extract<SketchEditOpV2, { readonly kind: 'deleteRelation' }> {
    const index = this.ops.length;
    const op: SketchEditOpV2 = {
      kind: 'deleteRelation',
      opId: allocateOpId(this.keyState, index, keys?.opId),
      relationId: relationId as SketchRelationId,
    };
    pushOp(this.ops, op);
    return op as Extract<SketchEditOpV2, { readonly kind: 'deleteRelation' }>;
  }

  /**
   * v1.90 relation op（default off）：跳过 Pattern 生成实例（index 1..999；
   * index 0 是 seed 槽，shared parser 拒绝）。skipped 记录/ID 保留、永不复活；
   * 一次用户动作 = 同批多条去重 skip = 一次 undo。
   */
  public skipRelationInstance(
    relationId: string,
    instanceIndex: number,
    keys?: SketchEditOpKeyOptions,
  ): Extract<SketchEditOpV2, { readonly kind: 'skipRelationInstance' }> {
    const index = this.ops.length;
    const op: SketchEditOpV2 = {
      kind: 'skipRelationInstance',
      opId: allocateOpId(this.keyState, index, keys?.opId),
      relationId: relationId as SketchRelationId,
      instanceIndex,
    };
    pushOp(this.ops, op);
    return op as Extract<SketchEditOpV2, { readonly kind: 'skipRelationInstance' }>;
  }

  /**
   * SK-C13 additive（默认 off）：显式转移 shared vertex 的 lineage root 给
   * 既有 co-owner。只接受稳定 ID；不移动几何/nominal，不铸造 ID。调用方须在
   * 同批次内先 transfer 再 delete 旧 root（顺序即 ops 顺序）。
   */
  public transferVertexLineage(
    vertexId: string,
    newOwnerEntityId: string,
    keys?: SketchEditOpKeyOptions,
  ): Extract<SketchEditOpV2, { readonly kind: 'transferVertexLineage' }> {
    const index = this.ops.length;
    const op: SketchEditOpV2 = {
      kind: 'transferVertexLineage',
      opId: allocateOpId(this.keyState, index, keys?.opId),
      vertexId: vertexId as SketchVertexId,
      newOwnerEntityId: newOwnerEntityId as SketchEntityId,
    };
    pushOp(this.ops, op);
    return op as Extract<SketchEditOpV2, { readonly kind: 'transferVertexLineage' }>;
  }

  /**
   * SK-C13 additive（默认 off；C2-W08 A1 web-only 暴露）：显式合并既有顶点。
   * `survivingVertexId` 保留 ID/lineage owner/role；`sourceVertexIds` 非空、
   * 唯一、不含 survivor（shared `parseSketchEditRequestV2` 在 `build()` 时复验）。
   * 不移动几何/nominal，不铸造 ID；调用方负责同批先 `updateEntity` 再 merge。
   */
  public mergeVertices(
    survivingVertexId: string,
    sourceVertexIds: readonly string[],
    keys?: SketchEditOpKeyOptions,
  ): Extract<SketchEditOpV2, { readonly kind: 'mergeVertices' }> {
    const index = this.ops.length;
    const op: SketchEditOpV2 = {
      kind: 'mergeVertices',
      opId: allocateOpId(this.keyState, index, keys?.opId),
      survivingVertexId: survivingVertexId as SketchVertexId,
      sourceVertexIds: sourceVertexIds.map((vertexId) => vertexId as SketchVertexId),
    };
    pushOp(this.ops, op);
    return op as Extract<SketchEditOpV2, { readonly kind: 'mergeVertices' }>;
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
  /**
   * v1.93 additive（S4F-06；可省略）：服务端成功 receipt 携带的输出状态。
   * 设计提交与输出生成是两个内部事务；设计已成功时输出 failed/disabled
   * 必须可观察（调用方只做非阻塞提示，绝不回滚 head/idMap）。字段缺省
   * （旧后端/旧载荷）保持缺省——本模块不合成任何状态。
   */
  readonly outputState?: SketchOutputStateV1;
  /**
   * 提交成功后、`UseSketchSystem.applyV2Edit` 刷新得到的最新设计视图
   * （工具据此按稳定 entityId 解析新建实体的顶点身份；`commitSketchV2Edit`
   * 纯逻辑不产生本字段）。读面刷新失败时缺省。
   */
  readonly designView?: SketchV2DesignView;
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
    // v1.93 additive：缺省保持缺省（旧后端/旧载荷），不合成 key。
    ...(result.outputState === undefined ? {} : { outputState: result.outputState }),
  };
}
