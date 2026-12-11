/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Web default-off **v2 Mirror relation** tool logic（Draft ADR
 * `ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md` §3/§4/§5；S1 Mirror 的 web
 * 切片；`VITE_SKETCH_V2_RELATIONS`）。
 *
 * 边界（硬约束）：
 * - 新开关 `VITE_SKETCH_V2_RELATIONS=off|enforce`，**缺省/非法 off**（非法值
 *   带可见稳定诊断 `web-sketch-v2-relations/invalid-mode`）。该开关只决定
 *   `Sketch.Mirror` 是否走 v2 relation 路径；**不是第二写门**：写仍只经既有
 *   `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off` + 活动 v2 设计
 *   的 `applyV2Edit`（`SketchEditBatchBuilder` → `applySketchEdit`）。
 * - off / legacy：本模块不改变任何 v1 行为；调用方保持既有 `applyUpdate`
 *   独立副本路径逐字不变。
 * - v2：一次确认 = **一个** `applySketchEdit` 批次 = 一条 `createRelation`
 *   op（Mirror 首切片）；不生成独立几何副本 op、不铸造持久 ID（relationId/
 *   生成实体 ID 只由服务端 idMap + 设计读面提供）。`idMap.kind:"relation"`
 *   的 `draftKey → relationId` 映射由本模块消费。
 * - 预览：shared `expandSketchRelationPlan` 纯函数生成本地投影（`preview:` 占位
 *   ID 仅显示，绝不进入请求）；零写、零 RPC、不进 undo。失败沿用 shared
 *   `sketch/*` 稳定码/path，零写且**不**回退 v1 独立副本。
 * - 选择/命中/装饰件不新增第二权威：工具侧复用 `hitTestSketchV2` +
 *   `buildSketchV2DisplayModel`（与 v2 Trim/Extend/Delete 同一拾取/显示面）。
 * - 创建（createRelation）之外，本模块新增 default-off 的 **仅换轴编辑**
 *   （`Edit mirror` → 生产 `Sketch.Mirror` 编辑态 → 一次 `updateRelation`）：
 *   seed 固定为持久账本、仅镜像线可变；预览仍用 shared
 *   `expandSketchRelationPlan`。skip/delete UI 仍在 manage 切片（`SketchPatternGizmo`
 *   之外的宿主菜单），Pattern/Slot、真栈 e2e、求解器传播、输出/Region 过滤
 *   均不在此处。
 */

import {
  expandSketchRelationPlan,
  isCanonicalStableId,
  SKETCH_RELATION_GEOMETRY_EPSILON,
  SKETCH_RELATION_MAX_REFERENCED_SEEDS,
  SKETCH_RELATION_SEED_KINDS_V1,
  type RelationExpansionPlanV1,
  type SketchDesignV2Read,
  type SketchDiagnostic,
  type SketchDiagnosticCode,
  type SketchEntityId,
  type SketchEntityV2,
  type SketchMirrorParametersV1,
  type SketchMirrorRelationV1,
  type SketchRelationId,
  type SketchRelationInstanceRecordV1,
} from '@luban-cad/shared';
import type {
  SketchEditBatchBuilder,
  SketchV2EditOutcome,
} from '../../internal/sketch-v2-editor.js';

// =============================================================================
// Flag (VITE_SKETCH_V2_RELATIONS) — single source in sketch-relations-v2-mode
// =============================================================================

/** 本切片新增的 web 稳定码（shared/backend 码原样保留）。 */
export type SketchV2RelationsErrorCode =
  | 'web-sketch-v2-relations/invalid-mode'
  | 'web-sketch-v2-relations/system-unavailable'
  | 'web-sketch-v2-relations/missing-id-map';

import type { SketchV2RelationsMode } from './sketch-relations-v2-mode.js';

export {
  resolveSketchV2RelationsMode,
  type SketchV2RelationsMode,
  type SketchV2RelationsModeIssue,
  type SketchV2RelationsModeResolution,
} from './sketch-relations-v2-mode.js';

/**
 * 分派门（无第二写门）：relation 开关 off → 调用方走既有 v1 路径；enforce 时
 * 完全沿用既有 v2 工具运行时判定（`readSketchV2ToolRuntime`：editor enforce +
 * v2 mode≠off + 活动 v2 设计 pin + 严格平面帧）。`blocked` 表示已进入 v2 面但
 * 写目标不可用：零写 + 稳定错误，不回退 v1。
 */
export type SketchMirrorRelationDispatch = 'legacy' | 'blocked' | 'v2';

export function resolveSketchMirrorRelationDispatch(
  relationsMode: SketchV2RelationsMode,
  runtimeMode: SketchMirrorRelationDispatch,
): SketchMirrorRelationDispatch {
  if (relationsMode !== 'enforce') return 'legacy';
  return runtimeMode;
}

// =============================================================================
// Seed / axis classification (shared Phase-1 whitelist)
// =============================================================================

type EntityClassification = Pick<
  SketchEntityV2,
  'kind' | 'class' | 'origin' | 'externalRefId'
>;

const MIRROR_SEED_KINDS: ReadonlySet<string> = new Set(SKETCH_RELATION_SEED_KINDS_V1);

/** Mirror seed 白名单（shared `SKETCH_RELATION_SEED_KINDS_V1`）且非 external/relation-owned。 */
export function isSketchMirrorSeedEntity(entity: EntityClassification): boolean {
  if (entity.class === 'annotation') return false;
  if (entity.origin !== 'user' && entity.origin !== 'constructor') return false;
  if (entity.externalRefId !== undefined) return false;
  return MIRROR_SEED_KINDS.has(entity.kind);
}

/** Mirror 线（Phase 1）：同草图、非 annotation、非 external/relation-owned 的 line。 */
export function isSketchMirrorAxisEntity(entity: EntityClassification): boolean {
  if (entity.class === 'annotation') return false;
  if (entity.origin !== 'user' && entity.origin !== 'constructor') return false;
  if (entity.externalRefId !== undefined) return false;
  return entity.kind === 'line';
}

// =============================================================================
// Plan (pure; zero write / zero RPC)
// =============================================================================

export const SKETCH_MIRROR_RELATION_DRAFT_KEY = 'sketchMirrorRelation';

/** 预览 relationId：批次内逻辑键（**不是** `lbid_`，绝不进入请求）。 */
const PREVIEW_RELATION_ID = 'sketch-mirror-preview';
const PREVIEW_ENTITY_PREFIX = 'preview:';

export interface SketchMirrorRelationSelection {
  /** 稳定 `SketchEntityId`（canonical `lbid_`）；调用方按拾取顺序传入。 */
  readonly seedEntityIds: readonly string[];
  /** 同草图 line 的稳定 `SketchEntityId`。 */
  readonly mirrorLineEntityId: string;
}

/** Mirror 编辑 draft 失败码：shared 码原样 + 本切片 web 稳定码。 */
export type SketchMirrorRelationIssueCode =
  | SketchDiagnosticCode
  | 'web-sketch-v2-relations/relation-not-found'
  | 'web-sketch-v2-relations/system-unavailable';

export interface SketchMirrorRelationIssue {
  readonly code: SketchMirrorRelationIssueCode;
  readonly path: string;
  readonly message: string;
  /** 稳定可读 reason（与 shared 诊断 details.reason 同口径；不是错误码）。 */
  readonly reason?: string;
}

/** `createRelation` op 载荷（提交前已由 shared 严格 parser 语义复验）。 */
export interface SketchMirrorCreateRelationOp {
  readonly kind: 'createRelation';
  /** 仅批次内关联；成功后由服务端 idMap 映射为 relationId。 */
  readonly draftKey: string;
  readonly relationKind: 'mirror';
  readonly seedEntityIds: readonly SketchEntityId[];
  readonly parameters: SketchMirrorParametersV1;
}

export interface SketchMirrorRelationPlan {
  readonly createRelation: SketchMirrorCreateRelationOp;
  /** shared 纯展开计划（active 实例；`generatedKey` 是批次内逻辑键）。 */
  readonly expansion: RelationExpansionPlanV1;
  /** 仅显示用设计投影：追加 `preview:` 占位生成实体；绝不进入请求。 */
  readonly previewDesign: SketchDesignV2Read;
  /** 预览生成的占位 entity id（`preview:` 前缀；非持久身份）。 */
  readonly previewEntityIds: readonly string[];
}

export type SketchMirrorRelationPlanResult =
  | { readonly ok: true; readonly plan: SketchMirrorRelationPlan }
  | {
      readonly ok: false;
      readonly issue: SketchMirrorRelationIssue;
      readonly diagnostics: readonly SketchDiagnostic[];
    };

function planFailure(
  code: SketchMirrorRelationIssueCode,
  path: string,
  message: string,
  diagnostics: readonly SketchDiagnostic[] = [],
  reason?: string,
): SketchMirrorRelationPlanResult {
  return {
    ok: false,
    issue: { code, path, message, ...(reason === undefined ? {} : { reason }) },
    diagnostics,
  };
}

/** 规范化 seed 顺序：按设计定义序（未知 ID 保持原序）；不静默去重。 */
function canonicalSeedOrder(
  seedEntityIds: readonly string[],
  entityOrder: ReadonlyMap<string, number>,
): string[] {
  return seedEntityIds
    .map((entityId, originalIndex) => ({
      entityId,
      originalIndex,
      designIndex: entityOrder.get(entityId) ?? Number.MAX_SAFE_INTEGER,
    }))
    .sort((left, right) =>
      left.designIndex === right.designIndex
        ? left.originalIndex - right.originalIndex
        : left.designIndex - right.designIndex)
    .map((entry) => entry.entityId);
}

function buildPreviewRelation(
  seedEntityIds: readonly string[],
  mirrorLineEntityId: string,
): SketchMirrorRelationV1 {
  const instance: SketchRelationInstanceRecordV1 = {
    index: 0,
    instanceKey: `${PREVIEW_RELATION_ID}:0`,
    state: 'active',
    seedEntityIds: seedEntityIds as SketchEntityId[],
    entityIds: [],
    vertexIds: [],
    constraintIds: [],
  };
  return {
    id: PREVIEW_RELATION_ID as unknown as SketchRelationId,
    kind: 'mirror',
    seedEntityIds: seedEntityIds as SketchEntityId[],
    instances: [instance],
    mirrorLine: { kind: 'sketchLine', entityId: mirrorLineEntityId as SketchEntityId },
  };
}

function buildPreviewDesign(
  design: SketchDesignV2Read,
  expansion: RelationExpansionPlanV1,
): { readonly previewDesign: SketchDesignV2Read; readonly previewEntityIds: readonly string[] } {
  const previewEntities: SketchEntityV2[] = [];
  const previewEntityIds: string[] = [];
  for (const instance of expansion.instances) {
    for (const generated of instance.entities) {
      const previewId = `${PREVIEW_ENTITY_PREFIX}${generated.generatedKey}`;
      previewEntities.push({
        id: previewId as unknown as SketchEntityId,
        kind: generated.kind,
        class: generated.class,
        origin: 'relation',
        vertexIds: [],
        geometry: generated.geometry,
      } as unknown as SketchEntityV2);
      previewEntityIds.push(previewId);
    }
  }
  const definition = design.definition;
  return {
    previewDesign: {
      ...design,
      definition: {
        ...definition,
        entities: [...definition.entities, ...previewEntities],
      },
    },
    previewEntityIds,
  };
}

/**
 * 纯计划：校验 selection（canonical/边界）、构建 draft `createRelation`、
 * 用 shared `expandSketchRelationPlan` 生成镜像预览。
 *
 * 失败（缺 seed/不支持 kind/nested/external/退化/轴在 seed/精确重叠/超限）
 * 返回 shared 稳定码 + path、零写、无部分计划；**不**回退 v1 独立副本。
 * 输入从不被修改。
 */
export function planSketchV2MirrorRelation(
  design: SketchDesignV2Read,
  selection: SketchMirrorRelationSelection,
): SketchMirrorRelationPlanResult {
  const definition = design.definition;
  const axisEntityId = selection.mirrorLineEntityId;
  if (!isCanonicalStableId(axisEntityId)) {
    return planFailure(
      'sketch/invalid-value',
      'createRelation.parameters.mirrorLine.entityId',
      'mirror line entity id must be a canonical lbid_ stable ID',
    );
  }

  const entityOrder = new Map<string, number>();
  definition.entities.forEach((entity, index) => entityOrder.set(String(entity.id), index));
  const seedEntityIds = canonicalSeedOrder(selection.seedEntityIds, entityOrder);
  for (let index = 0; index < seedEntityIds.length; index++) {
    const seedEntityId = seedEntityIds[index]!;
    if (!isCanonicalStableId(seedEntityId)) {
      return planFailure(
        'sketch/invalid-value',
        `createRelation.seedEntityIds[${index}]`,
        'seed entity id must be a canonical lbid_ stable ID',
      );
    }
  }
  if (seedEntityIds.length === 0) {
    return planFailure(
      'sketch/relation-invalid',
      'createRelation.seedEntityIds',
      'mirror requires at least one seed entity',
    );
  }
  if (seedEntityIds.length > SKETCH_RELATION_MAX_REFERENCED_SEEDS) {
    return planFailure(
      'sketch/relation-limit',
      'createRelation.seedEntityIds',
      `mirror seed count exceeds the contract limit ${SKETCH_RELATION_MAX_REFERENCED_SEEDS}`,
    );
  }

  const previewRelation = buildPreviewRelation(seedEntityIds, axisEntityId);
  const previewDefinition = {
    ...definition,
    editRelations: [...(definition.editRelations ?? []), previewRelation],
  };
  const expanded = expandSketchRelationPlan(previewDefinition, previewRelation.id);
  if (!expanded.ok) {
    const first = expanded.diagnostics[0];
    return {
      ok: false,
      issue: {
        code: first?.code ?? 'sketch/relation-invalid',
        path: first?.path ?? 'editRelations',
        message: first?.message ?? 'mirror relation expansion failed',
      },
      diagnostics: expanded.diagnostics,
    };
  }

  const parameters: SketchMirrorParametersV1 = {
    kind: 'mirror',
    mirrorLine: { kind: 'sketchLine', entityId: axisEntityId as SketchEntityId },
  };
  const preview = buildPreviewDesign(design, expanded.value);
  return {
    ok: true,
    plan: {
      createRelation: {
        kind: 'createRelation',
        draftKey: SKETCH_MIRROR_RELATION_DRAFT_KEY,
        relationKind: 'mirror',
        seedEntityIds: seedEntityIds as SketchEntityId[],
        parameters,
      },
      expansion: expanded.value,
      previewDesign: preview.previewDesign,
      previewEntityIds: preview.previewEntityIds,
    },
  };
}

// =============================================================================
// Commit (single applyV2Edit batch; no v1 fallback)
// =============================================================================

/** 工具唯一写目标（`UseSketchSystem` 的结构子集）。只调用 `applyV2Edit`。 */
export interface SketchMirrorRelationWriteSystem {
  applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome>;
}

/**
 * 唯一提交入口：一次 `applyV2Edit` 批次（恰好一条 `createRelation` op）。
 * 本地不产生独立几何副本 op、不写 store、不调用 legacy `applyUpdate`；
 * 服务端失败（含 relation gate off 的 `sketch/relation-disabled`）原样透出，
 * 零写、不回退 v1。
 */
export async function commitSketchV2MirrorRelation(
  system: SketchMirrorRelationWriteSystem | undefined,
  plan: SketchMirrorRelationPlan,
): Promise<SketchV2EditOutcome> {
  if (system === undefined) {
    return {
      ok: false,
      code: 'web-sketch-v2-relations/system-unavailable',
      error: 'the sketch system is not ready; nothing was written',
      path: 'sketchSystem',
    };
  }
  const op = plan.createRelation;
  return system.applyV2Edit((builder) => {
    builder.createRelation(
      {
        relationKind: op.relationKind,
        seedEntityIds: op.seedEntityIds,
        parameters: op.parameters,
      },
      { draftKey: op.draftKey },
    );
  });
}

/**
 * 消费服务端 `idMap.kind:"relation"`：返回 createRelation 的
 * `draftKey → relationId`。失败结果/非 relation 条目/缺失 → undefined
 * （不伪造 ID；生成身份仍从设计读面读取）。
 */
export function sketchMirrorRelationIdFromOutcome(
  outcome: SketchV2EditOutcome,
  draftKey: string = SKETCH_MIRROR_RELATION_DRAFT_KEY,
): string | undefined {
  if (!outcome.ok) return undefined;
  const entry = outcome.mergedIdMap.get(draftKey);
  return entry !== undefined && entry.kind === 'relation' ? String(entry.stableId) : undefined;
}

// =============================================================================
// Edit mode: persisted relation resolution (axis-only update; seeds immutable)
// =============================================================================

export type SketchMirrorEditRelationResolution =
  | {
      readonly ok: true;
      readonly relation: SketchMirrorRelationV1;
      /** 持久镜像线（canonical `lbid_`；已复验同草图 line/非 seed/非 external）。 */
      readonly mirrorLineEntityId: string;
      /** 持久 seed 集（编辑会话固定，不随选择改变）。 */
      readonly seedEntityIds: readonly string[];
    }
  | {
      readonly ok: false;
      readonly issue: SketchMirrorRelationIssue;
      readonly diagnostics: readonly SketchDiagnostic[];
    };

function resolveFailure(
  code: SketchMirrorRelationIssueCode,
  path: string,
  message: string,
  reason?: string,
): SketchMirrorEditRelationResolution {
  return {
    ok: false,
    issue: { code, path, message, ...(reason === undefined ? {} : { reason }) },
    diagnostics: [],
  };
}

/**
 * 镜像轴候选复验（持久轴与新轴同一门）：同草图 line、非 seed、非
 * relation-owned/external、非 annotation、非退化；返回稳定 issue 或 undefined。
 * 零写/零 RPC。
 */
function sketchMirrorAxisIssue(
  design: SketchDesignV2Read,
  mirrorLineEntityId: string,
  seedEntityIds: readonly string[],
): SketchMirrorRelationIssue | undefined {
  if (seedEntityIds.includes(mirrorLineEntityId)) {
    return {
      code: 'sketch/relation-invalid',
      path: 'editRelations.mirrorLine.entityId',
      message: 'mirror line must not be one of the seeds',
      reason: 'mirrorLineInSeeds',
    };
  }
  const axisEntity = design.definition.entities.find(
    (candidate) => String(candidate.id) === mirrorLineEntityId,
  );
  if (axisEntity === undefined) {
    return {
      code: 'sketch/relation-seed-missing',
      path: 'editRelations.mirrorLine.entityId',
      message: 'mirror line entity does not exist',
      reason: 'mirrorLineMissing',
    };
  }
  if (axisEntity.origin === 'relation') {
    return {
      code: 'sketch/relation-cycle',
      path: 'editRelations.mirrorLine.entityId',
      message: 'mirror line must not be relation-owned',
      reason: 'nestedRelationAxis',
    };
  }
  if (
    axisEntity.origin === 'projected'
    || axisEntity.origin === 'imported'
    || axisEntity.externalRefId !== undefined
  ) {
    return {
      code: 'sketch/relation-seed-unsupported',
      path: 'editRelations.mirrorLine.entityId',
      message: 'projected/imported/external-reference mirror lines are not supported in Phase 1',
      reason: 'externalAxisUnsupported',
    };
  }
  if (axisEntity.kind !== 'line' || axisEntity.class === 'annotation') {
    return {
      code: 'sketch/relation-invalid',
      path: 'editRelations.mirrorLine.entityId',
      message: 'mirror line must be a same-sketch line',
      reason: 'mirrorLineNotLine',
    };
  }
  const dx = axisEntity.geometry.end.x - axisEntity.geometry.start.x;
  const dy = axisEntity.geometry.end.y - axisEntity.geometry.start.y;
  if (!(dx * dx + dy * dy > SKETCH_RELATION_GEOMETRY_EPSILON * SKETCH_RELATION_GEOMETRY_EPSILON)) {
    return {
      code: 'sketch/relation-invalid',
      path: 'editRelations.mirrorLine.entityId',
      message: 'mirror line is degenerate',
      reason: 'degenerateMirrorAxis',
    };
  }
  return undefined;
}

/**
 * 编辑入口/工具安装时的持久关系复验（零写）：
 * - relation 必须存在且 kind=`mirror`（kind 变化 → `relation-not-found`）；
 * - `mirrorLine` 必须是同草图 sketchLine 且 canonical；外部/relation-owned/
 *   annotation/非 line/退化 → shared 稳定码或 `relation-invalid`（reason 同
 *   shared expansion 口径）；
 * - 镜像线不得属于 seed 集；seed 集非空。
 * 不修改输入、不读坐标反推身份、不铸造 ID。
 */
export function resolveSketchV2MirrorEditRelation(
  design: SketchDesignV2Read,
  relationId: string,
): SketchMirrorEditRelationResolution {
  if (!isCanonicalStableId(relationId)) {
    return resolveFailure(
      'sketch/invalid-value',
      'editRelations.id',
      'relation id must be a canonical lbid_ stable ID',
    );
  }
  const relation = design.definition.editRelations?.find(
    (candidate) => String(candidate.id) === relationId,
  );
  if (relation === undefined) {
    return resolveFailure(
      'web-sketch-v2-relations/relation-not-found',
      'editRelations',
      'the relation no longer exists in the current design',
      'relationMissing',
    );
  }
  if (relation.kind !== 'mirror') {
    return resolveFailure(
      'web-sketch-v2-relations/relation-not-found',
      'editRelations.kind',
      `the relation kind changed to ${relation.kind}; the mirror edit session cannot start`,
      'kindMismatch',
    );
  }
  if (relation.mirrorLine.kind !== 'sketchLine') {
    return resolveFailure(
      'sketch/relation-seed-unsupported',
      'editRelations.mirrorLine.kind',
      'external mirror lines are not wired in Phase 1',
      'externalMirrorLineUnsupported',
    );
  }
  const mirrorLineEntityId = String(relation.mirrorLine.entityId);
  if (!isCanonicalStableId(mirrorLineEntityId)) {
    return resolveFailure(
      'sketch/invalid-value',
      'editRelations.mirrorLine.entityId',
      'mirror line entity id must be a canonical lbid_ stable ID',
    );
  }
  const seedEntityIds = relation.seedEntityIds.map(String);
  if (seedEntityIds.length === 0) {
    return resolveFailure(
      'sketch/relation-invalid',
      'editRelations.seedEntityIds',
      'mirror requires at least one seed entity',
    );
  }
  const instance = relation.instances[0];
  if (
    relation.instances.length !== 1
    || instance === undefined
    || instance.index !== 0
    || instance.state !== 'active'
  ) {
    return resolveFailure(
      'sketch/relation-invalid',
      'editRelations.instances',
      'mirror relation must have exactly one active instance at index 0',
      'mirrorInstanceState',
    );
  }
  const axisIssue = sketchMirrorAxisIssue(design, mirrorLineEntityId, seedEntityIds);
  if (axisIssue !== undefined) return { ok: false, issue: axisIssue, diagnostics: [] };
  return {
    ok: true,
    relation,
    mirrorLineEntityId,
    seedEntityIds,
  };
}

// =============================================================================
// Edit mode: updateRelation plan/commit (one batch, seeds fixed, axis only)
// =============================================================================

export interface SketchMirrorUpdateRelationOp {
  readonly kind: 'updateRelation';
  readonly relationId: string;
  readonly parameters: SketchMirrorParametersV1;
}

export interface SketchMirrorRelationUpdatePlan {
  readonly updateRelation: SketchMirrorUpdateRelationOp;
  /** shared 纯展开计划（镜像反射用**新**轴；generatedKey 仅批次内逻辑键）。 */
  readonly expansion: RelationExpansionPlanV1;
  /** 仅显示用设计投影：追加 `preview:` 占位生成实体；绝不进入请求。 */
  readonly previewDesign: SketchDesignV2Read;
  readonly previewEntityIds: readonly string[];
  /** 编辑会话内 UI-only 抑制候选：当前 relation 的全部生成产品（零写）。 */
  readonly suppressedRelationProducts: {
    readonly entityIds: readonly string[];
    readonly vertexIds: readonly string[];
    readonly constraintIds: readonly string[];
  };
  /** 持久 seed 集（只读；与 updateRelation 不可变 seed 集一致）。 */
  readonly seedEntityIds: readonly string[];
  /** 新镜像线（canonical；与 `updateRelation.parameters.mirrorLine` 一致）。 */
  readonly mirrorLineEntityId: string;
}

export type SketchMirrorRelationUpdatePlanResult =
  | { readonly ok: true; readonly plan: SketchMirrorRelationUpdatePlan }
  | {
      readonly ok: false;
      readonly issue: SketchMirrorRelationIssue;
      readonly diagnostics: readonly SketchDiagnostic[];
    };

/**
 * Mirror 编辑预览/提交计划（`Edit mirror` 仅换轴）：
 * - relation 必须是当前设计中的 mirror；seed 集来自持久记录，**不**合成/替换；
 * - 新轴按同草图 line / 非 seed / 非 external/relation-owned / 非退化复验；
 * - 复用 shared `expandSketchRelationPlan`（预览 == 提交意图）；
 * - `preview:` 占位实体只用于显示；不铸造 ID、不写设计、不发 RPC。
 */
export function planSketchV2MirrorRelationUpdate(
  design: SketchDesignV2Read,
  relationId: string,
  mirrorLineEntityId: string,
): SketchMirrorRelationUpdatePlanResult {
  if (!isCanonicalStableId(mirrorLineEntityId)) {
    return {
      ok: false,
      issue: {
        code: 'sketch/invalid-value',
        path: 'updateRelation.parameters.mirrorLine.entityId',
        message: 'mirror line entity id must be a canonical lbid_ stable ID',
      },
      diagnostics: [],
    };
  }
  const resolved = resolveSketchV2MirrorEditRelation(design, relationId);
  if (!resolved.ok) {
    return { ok: false, issue: resolved.issue, diagnostics: resolved.diagnostics };
  }
  const { relation } = resolved;
  // 新轴自身也要通过同一分类/退化门（持久轴已在 resolve 中复验）。
  const axisIssue = sketchMirrorAxisIssue(design, mirrorLineEntityId, resolved.seedEntityIds);
  if (axisIssue !== undefined) return { ok: false, issue: axisIssue, diagnostics: [] };

  const parameters: SketchMirrorParametersV1 = {
    kind: 'mirror',
    mirrorLine: { kind: 'sketchLine', entityId: mirrorLineEntityId as SketchEntityId },
  };
  const projected: SketchMirrorRelationV1 = { ...relation, mirrorLine: parameters.mirrorLine };
  const relations = (design.definition.editRelations ?? []).map(
    (candidate) => (String(candidate.id) === relationId ? projected : candidate),
  );
  const expanded = expandSketchRelationPlan(
    { ...design.definition, editRelations: relations },
    relation.id,
  );
  if (!expanded.ok) {
    const first = expanded.diagnostics[0];
    return {
      ok: false,
      issue: {
        code: first?.code ?? 'sketch/relation-invalid',
        path: first?.path ?? 'editRelations',
        message: first?.message ?? 'mirror relation update expansion failed',
        ...(typeof first?.details?.reason === 'string' ? { reason: first.details.reason } : {}),
      },
      diagnostics: expanded.diagnostics,
    };
  }

  const preview = buildPreviewDesign(design, expanded.value);
  const suppressedEntityIds: string[] = [];
  const suppressedVertexIds: string[] = [];
  const suppressedConstraintIds: string[] = [];
  for (const instance of relation.instances) {
    suppressedEntityIds.push(...instance.entityIds.map(String));
    suppressedVertexIds.push(...instance.vertexIds.map(String));
    suppressedConstraintIds.push(...instance.constraintIds.map(String));
  }
  suppressedEntityIds.push(...(relation.sharedEntityIds ?? []).map(String));
  suppressedConstraintIds.push(...(relation.sharedConstraintIds ?? []).map(String));

  return {
    ok: true,
    plan: {
      updateRelation: {
        kind: 'updateRelation',
        relationId: String(relation.id),
        parameters,
      },
      expansion: expanded.value,
      previewDesign: preview.previewDesign,
      previewEntityIds: preview.previewEntityIds,
      suppressedRelationProducts: {
        entityIds: suppressedEntityIds,
        vertexIds: suppressedVertexIds,
        constraintIds: suppressedConstraintIds,
      },
      seedEntityIds: [...resolved.seedEntityIds],
      mirrorLineEntityId,
    },
  };
}

/**
 * 唯一编辑提交入口：一次 `applyV2Edit` 批次（恰好一条 `updateRelation` op；
 * 参数全量替换、kind/seed 由服务端保持不变）。不产生独立几何 op、不调用
 * legacy `applyUpdate`、无 idMap 依赖；服务端失败原样透出，零写、不回退 v1。
 */
export async function commitSketchV2MirrorRelationUpdate(
  system: SketchMirrorRelationWriteSystem | undefined,
  plan: SketchMirrorRelationUpdatePlan,
): Promise<SketchV2EditOutcome> {
  if (system === undefined) {
    return {
      ok: false,
      code: 'web-sketch-v2-relations/system-unavailable',
      error: 'the sketch system is not ready; nothing was written',
      path: 'sketchSystem',
    };
  }
  const op = plan.updateRelation;
  if (!isCanonicalStableId(op.relationId)) {
    return {
      ok: false,
      code: 'sketch/relation-invalid',
      error: 'updateRelation.relationId must be a canonical lbid_ stable ID; nothing was written',
      path: 'updateRelation.relationId',
    };
  }
  const parameterKind: string = op.parameters.kind;
  if (parameterKind !== 'mirror') {
    return {
      ok: false,
      code: 'sketch/unsupported-relation-kind',
      error: 'updateRelation.parameters.kind must be mirror for the mirror edit session; nothing was written',
      path: 'updateRelation.parameters.kind',
    };
  }
  if (op.parameters.mirrorLine.kind !== 'sketchLine') {
    return {
      ok: false,
      code: 'sketch/relation-seed-unsupported',
      error: 'external mirror lines are not wired in Phase 1; nothing was written',
      path: 'updateRelation.parameters.mirrorLine.kind',
    };
  }
  if (!isCanonicalStableId(String(op.parameters.mirrorLine.entityId))) {
    return {
      ok: false,
      code: 'sketch/relation-invalid',
      error: 'updateRelation.parameters.mirrorLine.entityId must be a canonical lbid_ stable ID; nothing was written',
      path: 'updateRelation.parameters.mirrorLine.entityId',
    };
  }
  return system.applyV2Edit((builder) => {
    builder.updateRelation(op.relationId, op.parameters);
  });
}
