/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Web default-off **v2 Linear/Circular Pattern relation** gizmo logic
 * （Draft ADR `ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md` §3/§4/§5；S2
 * Pattern 的 web 切片；`VITE_SKETCH_V2_RELATIONS`，与 Mirror 共用同一开关）。
 *
 * 边界（硬约束）：
 * - v1 草图阵列不是 PrimitiveTool：唯一入口是 ribbon
 *   `sketchLinearPattern`/`sketchCircularPattern` → `store.startSketchPattern`
 *   → `SketchPatternGizmo`。本模块不注册工具/不新增 toolId/不新增选择或预览
 *   权威；只给 gizmo 提供纯 builder/plan/commit 逻辑。
 * - 开关 off / 非 v2 面：调用方保持既有 v1 独立副本路径逐字不变。
 * - v2：一次确认 = **一个** `applyV2Edit` 批次 = 一条 `createRelation` op；
 *   不生成独立几何副本 op、不铸造持久 ID（relationId/生成实体 ID 只由服务端
 *   idMap + 设计读面提供）。`idMap.kind:"relation"` 的 `draftKey → relationId`
 *   映射由本模块消费。
 * - 预览：shared `expandSketchRelationPlan` 纯函数。shared 要求 pattern 设计
 *   包含 `index 1..gridTotal-1` 的实例账本记录；`createRelation` 没有
 *   instances 字段，因此本模块构造**仅预览用**的合成账本（active、空生成
 *   ID、逻辑 key `${previewRelationId}:${index}`，不是 StableId、绝不进入
 *   请求）；提交让私有 materializer 分配真实账本。失败沿用 shared `sketch/*`
 *   稳定码/path，零写且**不**回退 v1 独立副本。
 * - 校验子集：linear `direction` 的 `line`/`angle` 两支、`distance`、`count`、
 *   `second`（仅 count>=2 暴露）、`centered:false`；`centered:true` fail-closed。
 *   circular `center` 的 `entity`/`nominal` 两支、`angle`、`count`、
 *   `equalSpacing`（整周 true / 部分角 false，与 v1 几何一致）、`reverse`。
 *   `slot`/`transform`/其它 kind 稳定 `sketch/unsupported-relation-kind`。
 * - 本切片只有“创建”；relation 编辑/更新/skip/delete UI、真栈 e2e、求解器
 *   传播、输出/Region 过滤均不在此处。
 */

import {
  SKETCH_RELATION_GEOMETRY_EPSILON,
  SKETCH_RELATION_MAX_PATTERN_COUNT_PER_DIRECTION,
  SKETCH_RELATION_MAX_PATTERN_DISTANCE,
  SKETCH_RELATION_MAX_PATTERN_TOTAL_INSTANCES,
  SKETCH_RELATION_MAX_REFERENCED_SEEDS,
  SKETCH_RELATION_SEED_KINDS_V1,
  expandSketchRelationPlan,
  isCanonicalStableId,
  sketchRelationInstanceKey,
  type RelationExpansionPlanV1,
  type SketchCircularPatternParametersV1,
  type SketchCircularPatternRelationV1,
  type SketchDesignV2Read,
  type SketchDiagnostic,
  type SketchDiagnosticCode,
  type SketchEditRelationV1,
  type SketchEntityId,
  type SketchLinearPatternParametersV1,
  type SketchLinearPatternRelationV1,
  type SketchRelationId,
  type SketchRelationInstanceRecordV1,
} from '@luban-cad/shared';
import type {
  SketchEditBatchBuilder,
  SketchV2EditOutcome,
} from '../../internal/sketch-v2-editor.js';
import type { SketchV2RelationsMode } from './sketch-relations-v2-mode.js';

/** shared `SketchEntityV2` 的只读别名（避免本模块重复 geometry 类型）。 */
type SketchEntityV2 = SketchDesignV2Read['definition']['entities'][number];

// =============================================================================
// Flag / dispatch (same switch as Mirror)
// =============================================================================

export type SketchV2PatternRuntimeMode = 'legacy' | 'blocked' | 'v2';

/**
 * 分派门（无第二写门）：relation 开关 off → 既有 v1 gizmo；enforce 时完全沿用
 * 既有 v2 工具运行时判定（`readSketchV2ToolRuntime`）。`blocked` = 已进入 v2
 * 面但写目标不可用：零写 + 稳定错误 + 取消会话，绝不回退 v1。
 */
export type SketchV2PatternDispatch = 'legacy' | 'blocked' | 'v2';

export function resolveSketchV2PatternDispatch(
  relationsMode: SketchV2RelationsMode,
  runtimeMode: SketchV2PatternRuntimeMode,
): SketchV2PatternDispatch {
  if (relationsMode !== 'enforce') return 'legacy';
  return runtimeMode;
}

/**
 * Gizmo 会话动作（wrapper 的唯一决策点；exit-* 动作只 toast + cancel，
 * 零写、无 v1 回退）。S4b Stage-1 起 transform 在 v2 运行时也走 `v2`
 * （translation-only 分支），不再有 unsupported-kind 退出动作。
 */
export type SketchV2PatternGizmoAction =
  | 'v1'
  | 'v2'
  | 'exit-blocked'
  | 'exit-no-write-target';

export interface SketchV2PatternGizmoActionInput {
  readonly relationsMode: SketchV2RelationsMode;
  readonly runtimeMode: SketchV2PatternRuntimeMode;
  readonly kind: 'linear' | 'circular' | 'transform';
  /** 当前 gizmo 是否有可用的 v1 活动草图（非 v2 面）。 */
  readonly hasV1Sketch: boolean;
}

export function resolveSketchV2PatternGizmoAction(
  input: SketchV2PatternGizmoActionInput,
): SketchV2PatternGizmoAction {
  if (input.relationsMode !== 'enforce') return 'v1';
  if (input.runtimeMode === 'blocked') return 'exit-blocked';
  if (input.runtimeMode === 'v2') {
    // linear/circular 走 relation 分支；transform 走 S4b Stage-1
    // translation-only 分支（同一 gizmo/同一写管道，不是 relation）。
    return 'v2';
  }
  // enforce + legacy：只有真正存在 v1 草图时才走 v1；v2 面上的 legacy
  // 写目标不可用 → 零写退出（不猜、不回退）。
  return input.hasV1Sketch ? 'v1' : 'exit-no-write-target';
}

// =============================================================================
// Errors / builder inputs
// =============================================================================

/** 本切片新增的 web 稳定码（shared/backend 码原样保留）。 */
export type SketchPatternRelationErrorCode =
  | SketchDiagnosticCode
  | 'web-sketch-v2-relations/system-unavailable'
  | 'web-sketch-v2-relations/missing-id-map'
  /** 管理切片（default off）：编辑会话目标关系已不存在/kind 已变。 */
  | 'web-sketch-v2-relations/relation-not-found';

export interface SketchPatternRelationIssue {
  readonly code: SketchPatternRelationErrorCode;
  readonly path: string;
  readonly message: string;
  readonly reason?: string;
}

export type SketchLinearPatternDirectionInput =
  | { readonly kind: 'line'; readonly entityId: string }
  | { readonly kind: 'angle'; readonly angleRad: number };

export interface SketchLinearPatternCreateInput {
  readonly seedEntityIds: readonly string[];
  readonly direction: SketchLinearPatternDirectionInput;
  /** 步距（canonical mm，> 0 有限）。 */
  readonly distance: number;
  /** 含 seed；整数 2..100。 */
  readonly count: number;
  /** 本切片只接受 false / 缺省；true fail-closed（SK-E08 未定案）。 */
  readonly centered?: boolean;
  /** v1 gizmo 第二方向 v1 默认 count=1（禁用）；只在 count>=2 时传入。 */
  readonly second?: {
    readonly direction: SketchLinearPatternDirectionInput;
    readonly distance: number;
    readonly count: number;
  };
}

export type SketchCircularPatternCenterInput =
  | { readonly kind: 'entity'; readonly entityId: string }
  | { readonly kind: 'nominal'; readonly point: { readonly x: number; readonly y: number } };

export interface SketchCircularPatternCreateInput {
  readonly seedEntityIds: readonly string[];
  readonly center: SketchCircularPatternCenterInput;
  /** 总扫掠角（rad），0 < angle <= 2π。 */
  readonly angleRad: number;
  /** 含 seed；整数 2..100。 */
  readonly count: number;
  /** true: step=angle/count（整周）；false: step=angle/(count-1)（部分角）。 */
  readonly equalSpacing: boolean;
  /** true = 负方向旋转。 */
  readonly reverse?: boolean;
}

export type SketchPatternRelationCreateInput =
  | ({ readonly kind: 'linearPattern' } & SketchLinearPatternCreateInput)
  | ({ readonly kind: 'circularPattern' } & SketchCircularPatternCreateInput);

/** `createRelation` op 载荷（提交前经 shared 严格 parser 复验）。 */
export interface SketchPatternCreateRelationOp {
  readonly kind: 'createRelation';
  /** 仅批次内关联；成功后由服务端 idMap 映射为 relationId。 */
  readonly draftKey: string;
  readonly relationKind: 'linearPattern' | 'circularPattern';
  readonly seedEntityIds: readonly SketchEntityId[];
  readonly parameters:
    | SketchLinearPatternParametersV1
    | SketchCircularPatternParametersV1;
}

export type SketchPatternCreateOpResult =
  | { readonly ok: true; readonly op: SketchPatternCreateRelationOp }
  | {
      readonly ok: false;
      readonly issue: SketchPatternRelationIssue;
      readonly diagnostics: readonly SketchDiagnostic[];
    };

export interface SketchPatternRelationPlan {
  readonly createRelation: SketchPatternCreateRelationOp;
  /** shared 纯展开计划（active 实例；`generatedKey` 是批次内逻辑键）。 */
  readonly expansion: RelationExpansionPlanV1;
  /** 仅显示用设计投影：追加 `preview:` 占位生成实体；绝不进入请求。 */
  readonly previewDesign: SketchDesignV2Read;
  /** 预览生成的占位 entity id（`preview:` 前缀；非持久身份）。 */
  readonly previewEntityIds: readonly string[];
}

export type SketchPatternRelationPlanResult =
  | { readonly ok: true; readonly plan: SketchPatternRelationPlan }
  | {
      readonly ok: false;
      readonly issue: SketchPatternRelationIssue;
      readonly diagnostics: readonly SketchDiagnostic[];
    };

export const SKETCH_LINEAR_PATTERN_RELATION_DRAFT_KEY = 'sketchLinearPatternRelation';
export const SKETCH_CIRCULAR_PATTERN_RELATION_DRAFT_KEY = 'sketchCircularPatternRelation';

/** 预览 relationId：批次内逻辑键（**不是** `lbid_`，绝不进入请求）。 */
export const SKETCH_PATTERN_PREVIEW_RELATION_ID = 'sketch-pattern-preview';
const PREVIEW_ENTITY_PREFIX = 'preview:';

const SEED_KINDS: ReadonlySet<string> = new Set(SKETCH_RELATION_SEED_KINDS_V1);
const FULL_TURN = Math.PI * 2;
/** v1 gizmo 第二方向默认间距（mm；仅用于无 second 的持久 relation 初值）。 */
const DEFAULT_SECOND_DISTANCE = 10;

// =============================================================================
// Validation helpers
// =============================================================================

interface ValidationFailure {
  readonly ok: false;
  readonly issue: SketchPatternRelationIssue;
  readonly diagnostics: readonly SketchDiagnostic[];
}

function failure(
  code: SketchPatternRelationErrorCode,
  path: string,
  message: string,
  reason?: string,
): ValidationFailure {
  return {
    ok: false,
    issue: { code, path, message, ...(reason === undefined ? {} : { reason }) },
    diagnostics: [],
  };
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isEntityReferenceable(entity: SketchEntityV2 | undefined): boolean {
  return entity !== undefined
    && entity.origin !== 'relation'
    && entity.origin !== 'projected'
    && entity.origin !== 'imported'
    && entity.externalRefId === undefined;
}

interface ValidatedSeeds {
  readonly seedEntityIds: SketchEntityId[];
  readonly seedIdSet: ReadonlySet<string>;
}

/**
 * 严格 seed 校验：canonical ID、非空、上限、重复、存在、非 relation-owned /
 * projected / imported / external、kind 白名单（point/line/circle/arc）且非
 * annotation。返回设计定义序（确定性），不静默去重。
 */
function validateSeedEntities(
  design: SketchDesignV2Read,
  rawSeedEntityIds: readonly string[],
): { readonly ok: true; readonly value: ValidatedSeeds } | ValidationFailure {
  const entities = design.definition.entities;
  const byId = new Map(entities.map((entity) => [String(entity.id), entity]));
  const order = new Map(entities.map((entity, index) => [String(entity.id), index]));
  if (!Array.isArray(rawSeedEntityIds) || rawSeedEntityIds.length === 0) {
    return failure(
      'sketch/relation-invalid',
      'createRelation.seedEntityIds',
      'pattern requires at least one seed entity',
      'emptySeedList',
    );
  }
  if (rawSeedEntityIds.length > SKETCH_RELATION_MAX_REFERENCED_SEEDS) {
    return failure(
      'sketch/relation-limit',
      'createRelation.seedEntityIds',
      `pattern seed count exceeds the contract limit ${SKETCH_RELATION_MAX_REFERENCED_SEEDS}`,
      'limit',
    );
  }
  const seen = new Set<string>();
  for (let index = 0; index < rawSeedEntityIds.length; index++) {
    const rawId = rawSeedEntityIds[index];
    const path = `createRelation.seedEntityIds[${index}]`;
    if (!isCanonicalStableId(rawId)) {
      return failure('sketch/invalid-value', path, 'seed entity id must be a canonical lbid_ stable ID', 'nonCanonicalId');
    }
    if (seen.has(rawId)) {
      return failure('sketch/relation-invalid', 'createRelation.seedEntityIds', 'pattern seed list repeats an entity', 'duplicateSeed');
    }
    seen.add(rawId);
    const entity = byId.get(rawId);
    if (entity === undefined) {
      return failure('sketch/relation-seed-missing', path, 'pattern seed entity does not exist', 'seedMissing');
    }
    if (entity.origin === 'relation') {
      return failure('sketch/relation-cycle', path, 'pattern seeds must not be relation-owned (nested relations are forbidden)', 'nestedRelationSeed');
    }
    if (entity.origin === 'projected' || entity.origin === 'imported' || entity.externalRefId !== undefined) {
      return failure(
        'sketch/relation-seed-unsupported',
        path,
        'projected/imported/external-reference seeds are not supported in Phase 1',
        'externalSeedUnsupported',
      );
    }
    if (entity.class === 'annotation' || !SEED_KINDS.has(entity.kind)) {
      return failure(
        'sketch/relation-seed-unsupported',
        path,
        `seed entity kind ${entity.kind} is not supported by this relation slice`,
        'unsupportedSeedKind',
      );
    }
  }
  const ordered = [...seen].sort(
    (left, right) => (order.get(left) ?? Number.MAX_SAFE_INTEGER) - (order.get(right) ?? Number.MAX_SAFE_INTEGER),
  );
  return {
    ok: true,
    value: {
      seedEntityIds: ordered as SketchEntityId[],
      seedIdSet: new Set(ordered),
    },
  };
}

function validateDirectionReference(
  design: SketchDesignV2Read,
  direction: SketchLinearPatternDirectionInput,
  path: string,
  seedIdSet: ReadonlySet<string>,
): ValidationFailure | { readonly ok: true } {
  if (typeof direction !== 'object' || direction === null) {
    return failure('sketch/relation-invalid', path, 'linear pattern direction is missing', 'missingDirection');
  }
  if (direction.kind === 'angle') {
    if (!isFiniteNumber(direction.angleRad)) {
      return failure('sketch/relation-invalid', `${path}.angleRad`, 'linear pattern direction angle must be finite', 'nonFiniteAngle');
    }
    return { ok: true };
  }
  if (direction.kind !== 'line') {
    return failure('sketch/relation-invalid', `${path}.kind`, 'linear pattern direction kind must be "line" or "angle"', 'invalidDirectionKind');
  }
  if (!isCanonicalStableId(direction.entityId)) {
    return failure('sketch/invalid-value', `${path}.entityId`, 'linear pattern direction entityId must be a canonical lbid_ stable ID', 'nonCanonicalId');
  }
  const entity = design.definition.entities.find((candidate) => String(candidate.id) === direction.entityId);
  if (entity === undefined) {
    return failure('sketch/relation-seed-missing', `${path}.entityId`, 'linear pattern direction line does not exist', 'directionLineMissing');
  }
  if (entity.origin === 'relation') {
    return failure('sketch/relation-cycle', `${path}.entityId`, 'linear pattern direction must not be relation-owned (nested relations are forbidden)', 'nestedRelationDirection');
  }
  if (entity.origin === 'projected' || entity.origin === 'imported' || entity.externalRefId !== undefined) {
    return failure(
      'sketch/relation-seed-unsupported',
      `${path}.entityId`,
      'projected/imported/external-reference direction lines are not supported in Phase 1',
      'externalDirectionUnsupported',
    );
  }
  if (entity.kind !== 'line' || entity.class === 'annotation') {
    return failure('sketch/relation-invalid', `${path}.entityId`, 'linear pattern direction must be a same-sketch line', 'directionNotLine');
  }
  if (seedIdSet.has(direction.entityId)) {
    return failure('sketch/relation-invalid', `${path}.entityId`, 'linear pattern direction must not be one of the seeds', 'directionInSeeds');
  }
  const geometry = entity.geometry;
  const dx = geometry.end.x - geometry.start.x;
  const dy = geometry.end.y - geometry.start.y;
  const epsilon = SKETCH_RELATION_GEOMETRY_EPSILON;
  if (
    !Number.isFinite(dx)
    || !Number.isFinite(dy)
    || !(dx * dx + dy * dy > epsilon * epsilon)
  ) {
    return failure('sketch/relation-invalid', `${path}.entityId`, 'linear pattern direction line is degenerate', 'degenerateDirectionLine');
  }
  return { ok: true };
}

function validatePatternDistance(
  value: unknown,
  path: string,
  label: string,
): ValidationFailure | { readonly ok: true } {
  if (!isFiniteNumber(value) || value <= 0) {
    return failure('sketch/relation-invalid', path, `${label} must be a positive finite number`, 'invalidPatternDistance');
  }
  if (value > SKETCH_RELATION_MAX_PATTERN_DISTANCE) {
    return failure('sketch/relation-limit', path, `${label} exceeds the contract limit`, 'limit');
  }
  return { ok: true };
}

function validatePatternCount(
  value: unknown,
  path: string,
): ValidationFailure | { readonly ok: true } {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < 2) {
    return failure('sketch/relation-invalid', path, 'pattern count must be an integer >= 2 (the seed is included)', 'invalidPatternCount');
  }
  if (value > SKETCH_RELATION_MAX_PATTERN_COUNT_PER_DIRECTION) {
    return failure('sketch/relation-limit', path, 'pattern count exceeds the contract limit', 'limit');
  }
  return { ok: true };
}

function mapDirectionInput(
  direction: SketchLinearPatternDirectionInput,
): SketchLinearPatternParametersV1['direction'] {
  return direction.kind === 'line'
    ? { kind: 'line', entityId: direction.entityId as SketchEntityId }
    : { kind: 'angle', angleRad: direction.angleRad };
}

function validateLinearParameters(
  design: SketchDesignV2Read,
  input: SketchLinearPatternCreateInput,
  seedIdSet: ReadonlySet<string>,
  opPath: 'createRelation' | 'updateRelation' = 'createRelation',
): { readonly ok: true; readonly value: SketchLinearPatternParametersV1 } | ValidationFailure {
  const directionPath = `${opPath}.parameters.direction`;
  const directionCheck = validateDirectionReference(design, input.direction, directionPath, seedIdSet);
  if (directionCheck.ok === false) return directionCheck;

  const distanceCheck = validatePatternDistance(
    input.distance,
    `${opPath}.parameters.distance`,
    'linear pattern distance',
  );
  if (distanceCheck.ok === false) return distanceCheck;
  const countCheck = validatePatternCount(input.count, `${opPath}.parameters.count`);
  if (countCheck.ok === false) return countCheck;

  let centered: boolean | undefined;
  if (input.centered !== undefined) {
    if (typeof input.centered !== 'boolean') {
      return failure('sketch/relation-invalid', `${opPath}.parameters.centered`, 'centered must be boolean', 'invalidCentered');
    }
    if (input.centered) {
      return failure(
        'sketch/relation-invalid',
        `${opPath}.parameters.centered`,
        'centered linear patterns are not implemented in this slice',
        'centeredUnsupported',
      );
    }
    centered = false;
  }

  let second: SketchLinearPatternParametersV1['second'];
  if (input.second !== undefined) {
    const secondPath = `${opPath}.parameters.second`;
    const secondDirectionCheck = validateDirectionReference(
      design,
      input.second.direction,
      `${secondPath}.direction`,
      seedIdSet,
    );
    if (secondDirectionCheck.ok === false) return secondDirectionCheck;
    const secondDistanceCheck = validatePatternDistance(
      input.second.distance,
      `${secondPath}.distance`,
      'linear pattern second distance',
    );
    if (secondDistanceCheck.ok === false) return secondDistanceCheck;
    const secondCountCheck = validatePatternCount(input.second.count, `${secondPath}.count`);
    if (secondCountCheck.ok === false) return secondCountCheck;
    if (input.count * input.second.count > SKETCH_RELATION_MAX_PATTERN_TOTAL_INSTANCES) {
      return failure(
        'sketch/relation-limit',
        `${secondPath}.count`,
        'linear pattern total instances exceed the contract limit',
        'limit',
      );
    }
    second = {
      direction: mapDirectionInput(input.second.direction),
      distance: input.second.distance,
      count: input.second.count,
    };
  }

  return {
    ok: true,
    value: {
      kind: 'linearPattern',
      direction: mapDirectionInput(input.direction),
      distance: input.distance,
      count: input.count,
      ...(centered === undefined ? {} : { centered }),
      ...(second === undefined ? {} : { second }),
    },
  };
}

function validateCircularCenter(
  design: SketchDesignV2Read,
  center: SketchCircularPatternCenterInput,
  seedIdSet: ReadonlySet<string>,
  opPath: 'createRelation' | 'updateRelation' = 'createRelation',
): ValidationFailure | { readonly ok: true } {
  if (typeof center !== 'object' || center === null) {
    return failure('sketch/relation-invalid', `${opPath}.parameters.center`, 'circular pattern center is missing', 'missingCenter');
  }
  if (center.kind === 'nominal') {
    if (
      typeof center.point !== 'object'
      || center.point === null
      || !isFiniteNumber(center.point.x)
      || !isFiniteNumber(center.point.y)
    ) {
      return failure('sketch/relation-invalid', `${opPath}.parameters.center.point`, 'circular pattern center point must be finite', 'nonFiniteCenter');
    }
    return { ok: true };
  }
  if (center.kind !== 'entity') {
    return failure('sketch/relation-invalid', `${opPath}.parameters.center.kind`, 'circular pattern center kind must be "entity" or "nominal"', 'invalidCenterKind');
  }
  if (!isCanonicalStableId(center.entityId)) {
    return failure('sketch/invalid-value', `${opPath}.parameters.center.entityId`, 'circular pattern center entityId must be a canonical lbid_ stable ID', 'nonCanonicalId');
  }
  const entity = design.definition.entities.find((candidate) => String(candidate.id) === center.entityId);
  if (entity === undefined) {
    return failure('sketch/relation-seed-missing', `${opPath}.parameters.center.entityId`, 'circular pattern center entity does not exist', 'centerEntityMissing');
  }
  if (entity.origin === 'relation') {
    return failure('sketch/relation-cycle', `${opPath}.parameters.center.entityId`, 'circular pattern center must not be relation-owned (nested relations are forbidden)', 'nestedRelationCenter');
  }
  if (entity.origin === 'projected' || entity.origin === 'imported' || entity.externalRefId !== undefined) {
    return failure(
      'sketch/relation-seed-unsupported',
      `${opPath}.parameters.center.entityId`,
      'projected/imported/external-reference circular pattern centers are not supported in Phase 1',
      'externalCenterUnsupported',
    );
  }
  if (entity.kind !== 'point' || entity.class === 'annotation') {
    return failure('sketch/relation-invalid', `${opPath}.parameters.center.entityId`, 'circular pattern center must be a same-sketch point', 'centerNotPoint');
  }
  if (seedIdSet.has(center.entityId)) {
    return failure('sketch/relation-invalid', `${opPath}.parameters.center.entityId`, 'circular pattern center must not be one of the seeds', 'centerInSeeds');
  }
  return { ok: true };
}

function validateCircularParameters(
  design: SketchDesignV2Read,
  input: SketchCircularPatternCreateInput,
  seedIdSet: ReadonlySet<string>,
  opPath: 'createRelation' | 'updateRelation' = 'createRelation',
): { readonly ok: true; readonly value: SketchCircularPatternParametersV1 } | ValidationFailure {
  const centerCheck = validateCircularCenter(design, input.center, seedIdSet, opPath);
  if (centerCheck.ok === false) return centerCheck;

  if (!isFiniteNumber(input.angleRad) || input.angleRad <= 0 || input.angleRad > FULL_TURN) {
    return failure('sketch/relation-invalid', `${opPath}.parameters.angle`, 'circular pattern angle must be finite and in (0, 2π]', 'invalidPatternAngle');
  }
  const countCheck = validatePatternCount(input.count, `${opPath}.parameters.count`);
  if (countCheck.ok === false) return countCheck;
  if (typeof input.equalSpacing !== 'boolean') {
    return failure('sketch/relation-invalid', `${opPath}.parameters.equalSpacing`, 'equalSpacing must be boolean', 'invalidEqualSpacing');
  }
  if (!input.equalSpacing && Math.abs(input.angleRad - FULL_TURN) <= SKETCH_RELATION_GEOMETRY_EPSILON) {
    return failure(
      'sketch/relation-invalid',
      `${opPath}.parameters.equalSpacing`,
      'a full-turn circular pattern requires equalSpacing; otherwise the last instance coincides with the seed',
      'fullTurnRequiresEqualSpacing',
    );
  }
  if (input.reverse !== undefined && typeof input.reverse !== 'boolean') {
    return failure('sketch/relation-invalid', `${opPath}.parameters.reverse`, 'reverse must be boolean', 'invalidReverse');
  }

  return {
    ok: true,
    value: {
      kind: 'circularPattern',
      center: input.center.kind === 'entity'
        ? { kind: 'entity', entityId: input.center.entityId as SketchEntityId }
        : { kind: 'nominal', point: { x: input.center.point.x, y: input.center.point.y } },
      angle: input.angleRad,
      count: input.count,
      equalSpacing: input.equalSpacing,
      ...(input.reverse === undefined ? {} : { reverse: input.reverse }),
    },
  };
}

// =============================================================================
// Builders (strict; zero write / zero RPC)
// =============================================================================

/**
 * Linear pattern `createRelation` 载荷。严格校验 seed/direction/distance/
 * count/second/centered；失败返回 shared 稳定码 + path、零部分结果。
 */
export function buildLinearPatternCreateOp(
  design: SketchDesignV2Read,
  input: SketchLinearPatternCreateInput,
): SketchPatternCreateOpResult {
  const seeds = validateSeedEntities(design, input.seedEntityIds);
  if (seeds.ok === false) return seeds;
  const parameters = validateLinearParameters(design, input, seeds.value.seedIdSet);
  if (parameters.ok === false) return parameters;
  return {
    ok: true,
    op: {
      kind: 'createRelation',
      draftKey: SKETCH_LINEAR_PATTERN_RELATION_DRAFT_KEY,
      relationKind: 'linearPattern',
      seedEntityIds: seeds.value.seedEntityIds,
      parameters: parameters.value,
    },
  };
}

/**
 * Circular pattern `createRelation` 载荷。严格校验 seed/center/angle/count/
 * equalSpacing/reverse；失败返回 shared 稳定码 + path、零部分结果。
 */
export function buildCircularPatternCreateOp(
  design: SketchDesignV2Read,
  input: SketchCircularPatternCreateInput,
): SketchPatternCreateOpResult {
  const seeds = validateSeedEntities(design, input.seedEntityIds);
  if (seeds.ok === false) return seeds;
  const parameters = validateCircularParameters(design, input, seeds.value.seedIdSet);
  if (parameters.ok === false) return parameters;
  return {
    ok: true,
    op: {
      kind: 'createRelation',
      draftKey: SKETCH_CIRCULAR_PATTERN_RELATION_DRAFT_KEY,
      relationKind: 'circularPattern',
      seedEntityIds: seeds.value.seedEntityIds,
      parameters: parameters.value,
    },
  };
}

/**
 * 统一入口：仅接受 `linearPattern` / `circularPattern`；`slot`/`transform`/
 * mirror/未知 kind 一律 `sketch/unsupported-relation-kind` fail-closed。
 */
export function buildSketchV2PatternCreateOp(
  design: SketchDesignV2Read,
  input: SketchPatternRelationCreateInput,
): SketchPatternCreateOpResult {
  const kind = typeof input === 'object' && input !== null
    ? (input as { readonly kind?: unknown }).kind
    : undefined;
  if (kind === 'linearPattern') {
    return buildLinearPatternCreateOp(design, input as SketchLinearPatternCreateInput);
  }
  if (kind === 'circularPattern') {
    return buildCircularPatternCreateOp(design, input as SketchCircularPatternCreateInput);
  }
  return failure(
    'sketch/unsupported-relation-kind',
    'createRelation.relationKind',
    `pattern relation kind ${String(kind)} is not implemented in this slice`,
    'unsupportedRelationKind',
  );
}

// =============================================================================
// Preview plan (shared expansion; synthetic preview-only ledger)
// =============================================================================

function patternGridTotal(
  parameters: SketchLinearPatternParametersV1 | SketchCircularPatternParametersV1,
): number {
  return parameters.kind === 'circularPattern'
    ? parameters.count
    : parameters.count * (parameters.second?.count ?? 1);
}

/**
 * **仅预览**的合成账本：shared expansion 要求 index 1..gridTotal-1 每个槽位
 * 都有记录；`createRelation` 没有 instances 字段。这里生成 active、空生成 ID、
 * `instanceKey = previewRelationId:index` 的记录（逻辑键，不是 StableId），
 * 绝不进入请求。真实账本由私有 materializer 在提交事务内分配。
 */
function buildPreviewInstances(
  parameters: SketchPatternCreateRelationOp['parameters'],
  seedEntityIds: readonly SketchEntityId[],
): SketchRelationInstanceRecordV1[] {
  const gridTotal = patternGridTotal(parameters);
  const instances: SketchRelationInstanceRecordV1[] = [];
  for (let index = 1; index < gridTotal; index++) {
    instances.push({
      index,
      instanceKey: `${SKETCH_PATTERN_PREVIEW_RELATION_ID}:${index}`,
      state: 'active',
      seedEntityIds,
      entityIds: [],
      vertexIds: [],
      constraintIds: [],
    });
  }
  return instances;
}

function buildPreviewRelation(
  op: SketchPatternCreateRelationOp,
): SketchLinearPatternRelationV1 | SketchCircularPatternRelationV1 {
  const instances = buildPreviewInstances(op.parameters, op.seedEntityIds);
  const id = SKETCH_PATTERN_PREVIEW_RELATION_ID as unknown as SketchRelationId;
  const parameters = op.parameters;
  if (parameters.kind === 'linearPattern') {
    return {
      id,
      kind: 'linearPattern',
      seedEntityIds: op.seedEntityIds,
      instances,
      direction: parameters.direction,
      distance: parameters.distance,
      count: parameters.count,
      ...(parameters.centered === undefined ? {} : { centered: parameters.centered }),
      ...(parameters.second === undefined ? {} : { second: parameters.second }),
    };
  }
  return {
    id,
    kind: 'circularPattern',
    seedEntityIds: op.seedEntityIds,
    instances,
    center: parameters.center,
    angle: parameters.angle,
    count: parameters.count,
    equalSpacing: parameters.equalSpacing,
    ...(parameters.reverse === undefined ? {} : { reverse: parameters.reverse }),
  };
}

function buildPreviewDesign(
  design: SketchDesignV2Read,
  expansion: RelationExpansionPlanV1,
): { readonly previewDesign: SketchDesignV2Read; readonly previewEntityIds: readonly string[] } {
  const previewEntities: SketchDesignV2Read['definition']['entities'][number][] = [];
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

function planFromOp(
  design: SketchDesignV2Read,
  op: SketchPatternCreateRelationOp,
): SketchPatternRelationPlanResult {
  const previewRelation = buildPreviewRelation(op);
  const previewDefinition = {
    ...design.definition,
    editRelations: [...(design.definition.editRelations ?? []), previewRelation],
  };
  const expanded = expandSketchRelationPlan(previewDefinition, previewRelation.id);
  if (!expanded.ok) {
    const first = expanded.diagnostics[0];
    return {
      ok: false,
      issue: {
        code: first?.code ?? 'sketch/relation-invalid',
        path: first?.path ?? 'createRelation.parameters',
        message: first?.message ?? 'pattern relation expansion failed',
        ...(typeof first?.details?.reason === 'string' ? { reason: first.details.reason } : {}),
      },
      diagnostics: expanded.diagnostics,
    };
  }
  const preview = buildPreviewDesign(design, expanded.value);
  return {
    ok: true,
    plan: {
      createRelation: op,
      expansion: expanded.value,
      previewDesign: preview.previewDesign,
      previewEntityIds: preview.previewEntityIds,
    },
  };
}

/** 纯计划：严格 builder → shared 展开（合成预览账本），预览 == 提交意图。 */
export function planSketchV2PatternRelation(
  design: SketchDesignV2Read,
  input: SketchPatternRelationCreateInput,
): SketchPatternRelationPlanResult {
  const built = buildSketchV2PatternCreateOp(design, input);
  if (built.ok === false) {
    return { ok: false, issue: built.issue, diagnostics: built.diagnostics };
  }
  return planFromOp(design, built.op);
}

export function planSketchV2LinearPatternRelation(
  design: SketchDesignV2Read,
  input: SketchLinearPatternCreateInput,
): SketchPatternRelationPlanResult {
  return planSketchV2PatternRelation(design, { kind: 'linearPattern', ...input });
}

export function planSketchV2CircularPatternRelation(
  design: SketchDesignV2Read,
  input: SketchCircularPatternCreateInput,
): SketchPatternRelationPlanResult {
  return planSketchV2PatternRelation(design, { kind: 'circularPattern', ...input });
}

// =============================================================================
// Edit mode (same gizmo; persisted parameters; OD-07 mode preservation)
// =============================================================================

/**
 * 编辑会话初始状态（持久 relation → gizmo 字段）。`directionMode`/`centerMode`
 * 等“模式”字段只作显示/初始化线索；提交时仍以**持久 relation** 为准做原样
 * 保留（见 `buildSketchV2PatternUpdateParameters`），避免无操作编辑重写语义。
 */
export interface SketchV2PatternEditInitialState {
  readonly relationId: string;
  readonly kind: 'linearPattern' | 'circularPattern';
  readonly seedEntityIds: readonly string[];
  readonly directionRad: number;
  readonly distance: number;
  readonly count: number;
  readonly secondDirectionRad: number;
  readonly secondDistance: number;
  readonly secondCount: number;
  readonly center: { readonly x: number; readonly y: number };
  readonly angleRad: number;
  readonly equalSpacing: boolean;
  readonly reverse?: boolean;
  readonly centered?: boolean;
  readonly directionMode: { readonly kind: 'line'; readonly entityId: string } | { readonly kind: 'angle' };
  readonly secondDirectionMode?: { readonly kind: 'line'; readonly entityId: string } | { readonly kind: 'angle' };
  readonly centerMode?: { readonly kind: 'entity'; readonly entityId: string } | { readonly kind: 'nominal' };
}

export type SketchV2PatternEditInitialStateResult =
  | { readonly ok: true; readonly state: SketchV2PatternEditInitialState }
  | {
      readonly ok: false;
      readonly issue: SketchPatternRelationIssue;
      readonly diagnostics: readonly SketchDiagnostic[];
    };

function lineDirectionRad(
  design: SketchDesignV2Read,
  entityId: string,
  path: string,
): number | ValidationFailure {
  const entity = design.definition.entities.find((candidate) => String(candidate.id) === entityId);
  if (entity === undefined) {
    return failure('sketch/relation-seed-missing', path, 'persisted direction line does not exist', 'directionLineMissing');
  }
  if (entity.kind !== 'line') {
    return failure('sketch/relation-invalid', path, 'persisted direction must be a same-sketch line', 'directionNotLine');
  }
  const dx = entity.geometry.end.x - entity.geometry.start.x;
  const dy = entity.geometry.end.y - entity.geometry.start.y;
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || !(dx * dx + dy * dy > 0)) {
    return failure('sketch/relation-invalid', path, 'persisted direction line is degenerate', 'degenerateDirectionLine');
  }
  return Math.atan2(dy, dx);
}

/** 持久 relation → gizmo 编辑初始状态（纯函数；不写 store/params）。 */
export function sketchV2PatternEditInitialState(
  design: SketchDesignV2Read,
  relation: SketchEditRelationV1,
): SketchV2PatternEditInitialStateResult {
  const basePath = `editRelations.${String(relation.id)}`;
  if (relation.kind === 'linearPattern') {
    const directionMode = relation.direction.kind === 'line'
      ? { kind: 'line' as const, entityId: String(relation.direction.entityId) }
      : { kind: 'angle' as const };
    const directionRad = relation.direction.kind === 'line'
      ? lineDirectionRad(design, String(relation.direction.entityId), `${basePath}.direction.entityId`)
      : relation.direction.angleRad;
    if (typeof directionRad !== 'number') return directionRad;
    let secondDirectionMode: SketchV2PatternEditInitialState['secondDirectionMode'];
    let secondDirectionRad = Math.PI / 2;
    if (relation.second !== undefined) {
      secondDirectionMode = relation.second.direction.kind === 'line'
        ? { kind: 'line' as const, entityId: String(relation.second.direction.entityId) }
        : { kind: 'angle' as const };
      const resolved = relation.second.direction.kind === 'line'
        ? lineDirectionRad(
            design,
            String(relation.second.direction.entityId),
            `${basePath}.second.direction.entityId`,
          )
        : relation.second.direction.angleRad;
      if (typeof resolved !== 'number') return resolved;
      secondDirectionRad = resolved;
    }
    return {
      ok: true,
      state: {
        relationId: String(relation.id),
        kind: 'linearPattern',
        seedEntityIds: [...relation.seedEntityIds],
        directionRad,
        distance: relation.distance,
        count: relation.count,
        secondDirectionRad,
        secondDistance: relation.second?.distance ?? DEFAULT_SECOND_DISTANCE,
        secondCount: relation.second?.count ?? 1,
        center: { x: 0, y: 0 },
        angleRad: Math.PI * 2,
        equalSpacing: true,
        directionMode,
        ...(secondDirectionMode === undefined ? {} : { secondDirectionMode }),
        ...(relation.centered === undefined ? {} : { centered: relation.centered }),
      },
    };
  }
  if (relation.kind === 'circularPattern') {
    const centerMode = relation.center.kind === 'entity'
      ? { kind: 'entity' as const, entityId: String(relation.center.entityId) }
      : { kind: 'nominal' as const };
    let center: { x: number; y: number };
    if (relation.center.kind === 'entity') {
      const centerEntityId = String(relation.center.entityId);
      const entity = design.definition.entities.find(
        (candidate) => String(candidate.id) === centerEntityId,
      );
      if (entity === undefined) {
        return failure(
          'sketch/relation-seed-missing',
          `${basePath}.center.entityId`,
          'persisted circular pattern center does not exist',
          'centerEntityMissing',
        );
      }
      if (entity.kind !== 'point') {
        return failure(
          'sketch/relation-invalid',
          `${basePath}.center.entityId`,
          'persisted circular pattern center must be a same-sketch point',
          'centerNotPoint',
        );
      }
      center = { x: entity.geometry.position.x, y: entity.geometry.position.y };
    } else {
      center = { x: relation.center.point.x, y: relation.center.point.y };
    }
    return {
      ok: true,
      state: {
        relationId: String(relation.id),
        kind: 'circularPattern',
        seedEntityIds: [...relation.seedEntityIds],
        directionRad: 0,
        distance: DEFAULT_SECOND_DISTANCE,
        count: relation.count,
        secondDirectionRad: 0,
        secondDistance: DEFAULT_SECOND_DISTANCE,
        secondCount: 1,
        center,
        angleRad: relation.angle,
        equalSpacing: relation.equalSpacing,
        ...(relation.reverse === undefined ? {} : { reverse: relation.reverse }),
        directionMode: { kind: 'angle' },
        centerMode,
      },
    };
  }
  return failure(
    'sketch/unsupported-relation-kind',
    'editRelations.kind',
    `relation kind ${relation.kind} has no pattern edit mode`,
    'unsupportedRelationKind',
  );
}

/** 编辑提交参数（`parameters` 全量替换；kind/seed 不在 op 中）。 */
export type SketchPatternUpdateParameters =
  | SketchLinearPatternParametersV1
  | SketchCircularPatternParametersV1;

export type SketchPatternUpdateParametersResult =
  | { readonly ok: true; readonly parameters: SketchPatternUpdateParameters }
  | {
      readonly ok: false;
      readonly issue: SketchPatternRelationIssue;
      readonly diagnostics: readonly SketchDiagnostic[];
    };

/**
 * 持久 relation + gizmo 状态 → `updateRelation.parameters`（严格校验）。
 * OD-07：未改动手柄时保留持久 `direction.line`/`center.entity` 分支；
 * `equalSpacing`/`reverse`/`centered` 原样保留，只有角度被编辑时才按
 * 整周/部分角同一口径重算 `equalSpacing`。
 */
export function buildSketchV2PatternUpdateParameters(
  design: SketchDesignV2Read,
  relation: SketchEditRelationV1,
  state: SketchV2PatternGizmoState,
  flags: SketchPatternEditFlags = {},
): SketchPatternUpdateParametersResult {
  const seeds = validateSeedEntities(design, relation.seedEntityIds);
  if (seeds.ok === false) return seeds;

  if (relation.kind === 'linearPattern') {
    if (state.kind !== 'linear') {
      return failure(
        'sketch/relation-invalid',
        'updateRelation.parameters.kind',
        'a linear pattern relation cannot be edited by the circular gizmo',
        'kindMismatch',
      );
    }
    const direction: SketchLinearPatternDirectionInput =
      flags.directionEdited !== true && relation.direction.kind === 'line'
        ? { kind: 'line', entityId: String(relation.direction.entityId) }
        : { kind: 'angle', angleRad: state.directionRad };
    const second = state.secondCount >= 2
      ? {
          direction: (flags.secondDirectionEdited !== true
            && relation.second?.direction.kind === 'line'
            ? { kind: 'line' as const, entityId: String(relation.second.direction.entityId) }
            : { kind: 'angle' as const, angleRad: state.secondDirectionRad }),
          distance: state.secondDistance,
          count: state.secondCount,
        }
      : undefined;
    const validated = validateLinearParameters(
      design,
      {
        seedEntityIds: [...relation.seedEntityIds],
        direction,
        distance: state.distance,
        count: state.count,
        ...(relation.centered === undefined ? {} : { centered: relation.centered }),
        ...(second === undefined ? {} : { second }),
      },
      seeds.value.seedIdSet,
      'updateRelation',
    );
    if (validated.ok === false) return validated;
    return { ok: true, parameters: validated.value };
  }

  if (relation.kind === 'circularPattern') {
    if (state.kind !== 'circular') {
      return failure(
        'sketch/relation-invalid',
        'updateRelation.parameters.kind',
        'a circular pattern relation cannot be edited by the linear gizmo',
        'kindMismatch',
      );
    }
    const center: SketchCircularPatternCenterInput =
      flags.centerEdited !== true && relation.center.kind === 'entity'
        ? { kind: 'entity', entityId: String(relation.center.entityId) }
        : { kind: 'nominal', point: { x: state.center.x, y: state.center.y } };
    const equalSpacing = flags.angleEdited === true
      ? Math.abs(state.angleRad - FULL_TURN) <= SKETCH_RELATION_GEOMETRY_EPSILON
      : relation.equalSpacing;
    const validated = validateCircularParameters(
      design,
      {
        seedEntityIds: [...relation.seedEntityIds],
        center,
        angleRad: state.angleRad,
        count: state.count,
        equalSpacing,
        ...(relation.reverse === undefined ? {} : { reverse: relation.reverse }),
      },
      seeds.value.seedIdSet,
      'updateRelation',
    );
    if (validated.ok === false) return validated;
    return { ok: true, parameters: validated.value };
  }

  return failure(
    'sketch/unsupported-relation-kind',
    'updateRelation.parameters.kind',
    `relation kind ${relation.kind} has no pattern edit mode`,
    'unsupportedRelationKind',
  );
}

export interface SketchPatternUpdateRelationOp {
  readonly kind: 'updateRelation';
  readonly relationId: string;
  readonly parameters: SketchPatternUpdateParameters;
}

/** 编辑预览实例上限（Onshape Help：只预览前 10；提交仍生成全部）。 */
export const SKETCH_PATTERN_PREVIEW_INSTANCE_LIMIT = 10;

export interface SketchPatternRelationUpdatePlan {
  readonly updateRelation: SketchPatternUpdateRelationOp;
  /** shared 纯展开计划（active 实例；`generatedKey` 是批次内逻辑键）。 */
  readonly expansion: RelationExpansionPlanV1;
  /** 仅显示用设计投影：追加 `preview:` 占位生成实体；绝不进入请求。 */
  readonly previewDesign: SketchDesignV2Read;
  readonly previewEntityIds: readonly string[];
  /** 编辑会话内 UI-only 抑制：当前 relation 的全部生成产品（零写）。 */
  readonly suppressedRelationProducts: {
    readonly entityIds: readonly string[];
    readonly vertexIds: readonly string[];
    readonly constraintIds: readonly string[];
  };
  readonly previewInstanceCount: number;
  readonly previewInstanceLimit: number;
  readonly previewTruncated: boolean;
}

export type SketchPatternRelationUpdatePlanResult =
  | { readonly ok: true; readonly plan: SketchPatternRelationUpdatePlan }
  | {
      readonly ok: false;
      readonly issue: SketchPatternRelationIssue;
      readonly diagnostics: readonly SketchDiagnostic[];
    };

function buildUpdatePreviewInstances(
  relation: SketchEditRelationV1,
  parameters: SketchPatternUpdateParameters,
): SketchRelationInstanceRecordV1[] {
  const gridTotal = patternGridTotal(parameters);
  const existing = new Set(relation.instances.map((instance) => instance.index));
  const records: SketchRelationInstanceRecordV1[] = relation.instances.map((instance) => ({
    index: instance.index,
    instanceKey: instance.instanceKey,
    state: instance.state,
    seedEntityIds: [...instance.seedEntityIds],
    entityIds: [...instance.entityIds],
    vertexIds: [...instance.vertexIds],
    constraintIds: [...instance.constraintIds],
  }));
  for (let index = 1; index < gridTotal; index++) {
    if (existing.has(index)) continue;
    records.push({
      index,
      instanceKey: sketchRelationInstanceKey(relation.id, index),
      state: 'active',
      seedEntityIds: [...relation.seedEntityIds],
      entityIds: [],
      vertexIds: [],
      constraintIds: [],
    });
  }
  records.sort((left, right) => left.index - right.index);
  return records;
}

/**
 * Pattern 编辑预览/提交计划（同一 gizmo 的编辑模式）：
 * - relation 必须仍存在且 kind 与 gizmo kind 一致；seed 集来自持久记录，
 *   不以当前选择替换；
 * - 合成**仅预览**缺失槽位账本记录（count/second 增大时），绝不进入请求；
 * - 复用 shared `expandSketchRelationPlan`（preview == 提交意图）；
 * - `preview:` 占位实体只用于显示；`suppressedRelationProducts` 供宿主在编辑
 *   会话内 UI-only 隐藏旧几何（零写）；
 * - 预览只显示前 `SKETCH_PATTERN_PREVIEW_INSTANCE_LIMIT` 个实例（明示截断）。
 */
export function planSketchV2PatternRelationUpdate(
  design: SketchDesignV2Read,
  relationId: string,
  state: SketchV2PatternGizmoState,
  flags: SketchPatternEditFlags = {},
): SketchPatternRelationUpdatePlanResult {
  const relation = design.definition.editRelations?.find(
    (candidate) => String(candidate.id) === relationId,
  );
  if (relation === undefined) {
    return failure(
      'web-sketch-v2-relations/relation-not-found',
      'editRelations',
      'the relation no longer exists in the current design',
      'relationMissing',
    );
  }
  if (relation.kind !== 'linearPattern' && relation.kind !== 'circularPattern') {
    return failure(
      'sketch/unsupported-relation-kind',
      'editRelations.kind',
      `relation kind ${relation.kind} has no pattern edit mode`,
      'unsupportedRelationKind',
    );
  }
  const expectedKind = relation.kind === 'linearPattern' ? 'linear' : 'circular';
  if (state.kind !== expectedKind) {
    return failure(
      'web-sketch-v2-relations/relation-not-found',
      'editRelations.kind',
      `the relation kind changed from ${relation.kind} during the edit session`,
      'kindMismatch',
    );
  }
  const parameters = buildSketchV2PatternUpdateParameters(design, relation, state, flags);
  if (parameters.ok === false) return parameters;

  const projected = {
    ...relation,
    ...parameters.parameters,
    instances: buildUpdatePreviewInstances(relation, parameters.parameters),
  } as SketchEditRelationV1;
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
        path: first?.path ?? 'updateRelation.parameters',
        message: first?.message ?? 'pattern relation update expansion failed',
        ...(typeof first?.details?.reason === 'string' ? { reason: first.details.reason } : {}),
      },
      diagnostics: expanded.diagnostics,
    };
  }

  const plannedInGrid = expanded.value.instances.filter(
    (instance) => instance.countInRange !== false,
  );
  const limitedInstances = plannedInGrid.slice(0, SKETCH_PATTERN_PREVIEW_INSTANCE_LIMIT);
  const previewEntities: SketchDesignV2Read['definition']['entities'][number][] = [];
  const previewEntityIds: string[] = [];
  for (const instance of limitedInstances) {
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

  const definition = design.definition;
  return {
    ok: true,
    plan: {
      updateRelation: {
        kind: 'updateRelation',
        relationId: String(relation.id),
        parameters: parameters.parameters,
      },
      expansion: expanded.value,
      previewDesign: {
        ...design,
        definition: {
          ...definition,
          entities: [...definition.entities, ...previewEntities],
        },
      },
      previewEntityIds,
      suppressedRelationProducts: {
        entityIds: suppressedEntityIds,
        vertexIds: suppressedVertexIds,
        constraintIds: suppressedConstraintIds,
      },
      previewInstanceCount: plannedInGrid.length,
      previewInstanceLimit: SKETCH_PATTERN_PREVIEW_INSTANCE_LIMIT,
      previewTruncated: plannedInGrid.length > SKETCH_PATTERN_PREVIEW_INSTANCE_LIMIT,
    },
  };
}

/**
 * 唯一编辑提交入口：一次 `applyV2Edit` 批次（恰好一条 `updateRelation` op）。
 * 不产生独立几何 op、不调用 legacy `applyUpdate`、无 idMap 依赖（生成身份从
 * 刷新后的设计读面读取）；服务端失败原样透出，零写、不回退 v1。
 */
export async function commitSketchV2PatternRelationUpdate(
  system: SketchPatternRelationWriteSystem | undefined,
  plan: SketchPatternRelationUpdatePlan,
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
  if (parameterKind !== 'linearPattern' && parameterKind !== 'circularPattern') {
    return {
      ok: false,
      code: 'sketch/unsupported-relation-kind',
      error: `relation kind ${parameterKind} is not a supported pattern kind; nothing was written`,
      path: 'updateRelation.parameters.kind',
    };
  }
  return system.applyV2Edit((builder) => {
    builder.updateRelation(op.relationId, op.parameters);
  });
}

// =============================================================================
// Gizmo state mapping (v1 gizmo fields → shared parameters)
// =============================================================================

/**
 * v1 canvas gizmo 的受控状态（单位=设计 canonical mm / rad；由 gizmo 提供）。
 * `secondCount <= 1` 时第二方向整体省略（shared 只接受 count>=2）。
 */
export interface SketchV2PatternGizmoState {
  readonly kind: 'linear' | 'circular';
  readonly seedEntityIds: readonly string[];
  readonly directionRad: number;
  /** 第一方向步距（canonical mm）。 */
  readonly distance: number;
  readonly count: number;
  readonly secondDirectionRad: number;
  readonly secondDistance: number;
  readonly secondCount: number;
  /** 环形阵列中心（sketch-local canonical mm）。 */
  readonly center: { readonly x: number; readonly y: number };
  readonly angleRad: number;
  readonly reverse?: boolean;
  /**
   * 编辑会话（OD-07）参数模式保留输入（web-only；create 缺省=angle/nominal）：
   * 用户未改动手柄时保留持久 `line`/`entity` 分支，避免一次无操作编辑重写
   * 语义。`equalSpacing`/`centered` 同样原样保留，只有角度被编辑时才按既有一
   * 口径重算 `equalSpacing`。
   */
  readonly directionMode?: { readonly kind: 'line'; readonly entityId: string } | { readonly kind: 'angle' };
  readonly secondDirectionMode?: { readonly kind: 'line'; readonly entityId: string } | { readonly kind: 'angle' };
  readonly centerMode?: { readonly kind: 'entity'; readonly entityId: string } | { readonly kind: 'nominal' };
  readonly equalSpacing?: boolean;
  readonly centered?: boolean;
}

/** 编辑会话中用户是否改动过对应手柄（决定是否放弃持久参数分支）。 */
export interface SketchPatternEditFlags {
  readonly directionEdited?: boolean;
  readonly secondDirectionEdited?: boolean;
  readonly centerEdited?: boolean;
  /** 角度被编辑时 `equalSpacing` 按整周/部分角重算（否则保留持久值）。 */
  readonly angleEdited?: boolean;
}

/**
 * 将 gizmo 字段映射为 shared create input。整周（2π）→ `equalSpacing:true`；
 * 部分角 → `equalSpacing:false`（最后一实例落在 angle，保持 v1 开放扫掠几何）。
 * 只有 `secondCount >= 2` 才暴露 second；`centered` 永不生成。
 */
export function sketchV2PatternInputFromGizmo(
  state: SketchV2PatternGizmoState,
): SketchPatternRelationCreateInput {
  if (state.kind === 'circular') {
    const equalSpacing =
      Math.abs(state.angleRad - FULL_TURN) <= SKETCH_RELATION_GEOMETRY_EPSILON;
    return {
      kind: 'circularPattern',
      seedEntityIds: state.seedEntityIds,
      center: { kind: 'nominal', point: { x: state.center.x, y: state.center.y } },
      angleRad: state.angleRad,
      count: state.count,
      equalSpacing,
      ...(state.reverse === true ? { reverse: true } : {}),
    };
  }
  return {
    kind: 'linearPattern',
    seedEntityIds: state.seedEntityIds,
    direction: { kind: 'angle', angleRad: state.directionRad },
    distance: state.distance,
    count: state.count,
    ...(state.secondCount >= 2
      ? {
          second: {
            direction: { kind: 'angle', angleRad: state.secondDirectionRad },
            distance: state.secondDistance,
            count: state.secondCount,
          },
        }
      : {}),
  };
}

// =============================================================================
// Commit (single applyV2Edit batch; no v1 fallback)
// =============================================================================

/** Gizmo 唯一写目标（`UseSketchSystem` 的结构子集）。只调用 `applyV2Edit`。 */
export interface SketchPatternRelationWriteSystem {
  applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome>;
}

/**
 * 唯一提交入口：一次 `applyV2Edit` 批次（恰好一条 `createRelation` op）。
 * 本地不产生独立几何副本 op、不写 store、不调用 legacy `applyUpdate`；服务端
 * 失败（含 relation gate off 的 `sketch/relation-disabled`）原样透出，零写、
 * 不回退 v1。
 */
export async function commitSketchV2PatternRelation(
  system: SketchPatternRelationWriteSystem | undefined,
  plan: SketchPatternRelationPlan,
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
  if (op.relationKind !== 'linearPattern' && op.relationKind !== 'circularPattern') {
    return {
      ok: false,
      code: 'sketch/unsupported-relation-kind',
      error: `relation kind ${String(op.relationKind)} is not a supported pattern kind; nothing was written`,
      path: 'createRelation.relationKind',
    };
  }
  if (op.parameters.kind !== op.relationKind) {
    return {
      ok: false,
      code: 'sketch/edit-batch-invalid',
      error: 'createRelation parameters.kind must equal relationKind; nothing was written',
      path: 'createRelation.parameters.kind',
    };
  }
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
export function sketchPatternRelationIdFromOutcome(
  outcome: SketchV2EditOutcome,
  draftKey: string,
): string | undefined {
  if (!outcome.ok) return undefined;
  const entry = outcome.mergedIdMap.get(draftKey);
  return entry !== undefined && entry.kind === 'relation' ? String(entry.stableId) : undefined;
}
