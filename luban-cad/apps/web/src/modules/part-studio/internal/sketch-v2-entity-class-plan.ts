/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4c-1 E1（Owner 2026-12-13 授权；shared 1.94 additive
 * `updateEntity.entityClass`）：草图 v2 **normal↔construction 实体类别纯规划器**。
 *
 * 边界（硬约束）：
 * - 纯函数：输入 = 严格解析后的 `SketchDesignV2Read` + canonical 选中实体 id +
 *   **显式**目标 class（`normal`|`construction`）。toggle 入口由调用方计算相反
 *   目标后显式传入；规划器绝不做逐实体反转，也不合成默认目标。零 RPC、零
 *   store、零 undo、不铸造持久 ID、无 idMap、不触碰约束/尺寸/顶点身份。
 * - 成功 = 每条准入实体恰好一个 `updateEntity`：geometry **原样回传**（不做
 *   任何归一化/重算；序列化逐字节不变）+ 目标 `entityClass`，按 canonical
 *   entity id 升序固定请求顺序。服务端按 shared 契约校验几何未变后才切 class。
 * - 准入子集与 S4b Transform 曲线白名单同源：`origin ∈ {user, constructor}`
 *   （S4c 决策包 D-S4C-03；constructor 源不携带外部/关系归属）、无
 *   `externalRefId`、非 projected/imported/relation、class 非 annotation、
 *   kind ∈ {line, circle, arc, fitSpline}。**point 明确不在本切片**（点类别
 *   切换留待后续切片）；text/image 属 annotation 域；rectangle/ellipse/... 等
 *   kind 超范围。持久 `class:"reference"` 从不存在（shared schema），外部参考行
 *   由 projected/imported/externalRefId 通道识别并拒收。
 * - 失败稳定码（全部 `web-sketch-v2-edit/entity-class-*`，`zeroWrite:true`，
 *   结果不携带 plan/steps；调用方零发送、零本地推进）：
 *   `entity-class-invalid-input`（input/targetClass/design/entity 形态非法）、
 *   `entity-class-invalid-selection`（空/重复/非法 id；重复不静默去重）、
 *   `entity-class-missing-entity`、`entity-class-external-reference`
 *   （externalRefId/projected/imported）、`entity-class-relation-product`
 *   （relation 来源）、`entity-class-annotation`（annotation class 或
 *   text/image kind）、`entity-class-unsupported-origin`（其它非
 *   user/constructor 来源；决策包允许 constructor）、`entity-class-unsupported-kind`、
 *   `entity-class-already-target`（已处于目标 class：稳定失败，禁止静默
 *   no-op）、`entity-class-too-many-ops`（选择数超过 `SKETCH_EDIT_MAX_OPS_V2`）。
 * - 本切片不启用 `sketchConstruction`、不注册/修改工具，不改能力账本；仅
 *   E1 规划器 + edit-plan/editor 的 additive 透传支持。
 */

import {
  SKETCH_EDIT_MAX_OPS_V2,
  type SketchDesignV2Read,
  type SketchEditableEntityClass,
  type SketchEntityV2,
} from '@luban-cad/shared';
import type {
  SketchV2EditPlan,
  SketchV2EditPlanStep,
} from './sketch-v2-edit-plan.js';

// =============================================================================
// Issues
// =============================================================================

/** 本规划器稳定失败码（全部 zero write；命名空间与既有 v2 编辑码同源）。 */
export type SketchV2EntityClassPlanIssueCode =
  | 'web-sketch-v2-edit/entity-class-invalid-input'
  | 'web-sketch-v2-edit/entity-class-invalid-selection'
  | 'web-sketch-v2-edit/entity-class-missing-entity'
  | 'web-sketch-v2-edit/entity-class-external-reference'
  | 'web-sketch-v2-edit/entity-class-relation-product'
  | 'web-sketch-v2-edit/entity-class-annotation'
  | 'web-sketch-v2-edit/entity-class-unsupported-origin'
  | 'web-sketch-v2-edit/entity-class-unsupported-kind'
  | 'web-sketch-v2-edit/entity-class-already-target'
  | 'web-sketch-v2-edit/entity-class-too-many-ops';

export interface SketchV2EntityClassPlanIssue {
  readonly code: SketchV2EntityClassPlanIssueCode;
  /** 稳定定位（`input` / `entityIds[i]` / `entity:<id>.class` / `ops`）。 */
  readonly path: string;
  readonly message: string;
  /** 机器可读原因（同一 code 下的细分，不替代 stable code）。 */
  readonly reason?: string;
}

// =============================================================================
// Input / plan DTOs
// =============================================================================

/** 显式目标 class：normal↔construction。annotation/reference 不可写。 */
export type SketchV2EntityClassTarget = SketchEditableEntityClass;

/**
 * 规划输入。`targetClass` 必填且显式：toggle 由调用方依据当前选择计算相反的
 * 显式目标；规划器不推断“全部 normal 就切 construction”之类的隐式规则。
 */
export interface SketchV2EntityClassPlanInput {
  /** 选中实体的 canonical id（`lbid_`）；重复 id 稳定失败，不静默去重。 */
  readonly entityIds: readonly string[];
  /** 目标 class（`normal`|`construction`）。 */
  readonly targetClass: SketchV2EntityClassTarget;
}

/** 成功计划：通用 `SketchV2EditPlan`（每条准入实体一个 updateEntity）。 */
export interface SketchV2EntityClassPlan extends SketchV2EditPlan {
  /** 已排序的选中 entity id（canonical order；与 request op 顺序一致）。 */
  readonly selectedEntityIds: readonly string[];
  /** 实际更新的 entity id（本切片恒等于 selectedEntityIds；无展开/无新身份）。 */
  readonly updatedEntityIds: readonly string[];
  readonly targetClass: SketchV2EntityClassTarget;
}

export type SketchV2EntityClassPlanResult =
  | { readonly ok: true; readonly plan: SketchV2EntityClassPlan }
  | {
      readonly ok: false;
      readonly issue: SketchV2EntityClassPlanIssue;
      /** 恒定 true：本地失败，调用方不得发送任何写请求。 */
      readonly zeroWrite: true;
    };

// =============================================================================
// Local helpers
// =============================================================================

/**
 * 准入 kind 白名单（与 S4b Transform 曲线子集一致）。point 明确排除：
 * 本切片只做曲线类别切换，不猜测点/构造点的语义。
 */
const ADMITTED_KINDS: ReadonlySet<string> = new Set([
  'line',
  'circle',
  'arc',
  'fitSpline',
]);

function issue(
  code: SketchV2EntityClassPlanIssueCode,
  path: string,
  message: string,
  reason?: string,
): SketchV2EntityClassPlanIssue {
  return { code, path, message, ...(reason === undefined ? {} : { reason }) };
}

function failure(
  code: SketchV2EntityClassPlanIssueCode,
  path: string,
  message: string,
  reason?: string,
): SketchV2EntityClassPlanResult {
  return { ok: false, zeroWrite: true, issue: issue(code, path, message, reason) };
}

function compareEntityIds(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** 运行时 design 形态守卫（类型层之外；损坏输入稳定失败而非抛异常）。 */
function isDesignShape(value: unknown): value is SketchDesignV2Read {
  if (!isRecord(value)) return false;
  const definition = value.definition;
  return isRecord(definition) && Array.isArray(definition.entities);
}

/**
 * 运行时 entity 形态守卫（access control 前先确认字段可用）。
 * 额外要求 `geometry.kind === entity.kind`：plan 原样回传几何，若判别字段不一致
 * 则可能在后续 parser/服务端产生与 entity 不符的更新，直接 fail-closed。
 */
function isEntityShape(value: unknown): value is SketchEntityV2 {
  if (!isRecord(value)) return false;
  const geometry = value.geometry;
  return typeof value.id === 'string'
    && typeof value.kind === 'string'
    && typeof value.class === 'string'
    && typeof value.origin === 'string'
    && isRecord(geometry)
    && typeof geometry.kind === 'string'
    && geometry.kind === value.kind;
}

interface NormalizedPlanInput {
  readonly entityIds: readonly string[];
  readonly targetClass: SketchV2EntityClassTarget;
}

/**
 * 运行时输入守卫：undefined/null/非对象 input、非数组 entityIds、缺失/非法
 * targetClass 一律稳定失败（不抛异常）。单个 id 的字符串/重复校验在
 * `resolveSelection` 中区分 `invalid-selection-id` / `duplicate-selection`。
 */
function normalizeInput(input: unknown): NormalizedPlanInput | SketchV2EntityClassPlanIssue {
  if (!isRecord(input)) {
    return issue(
      'web-sketch-v2-edit/entity-class-invalid-input',
      'input',
      'entity-class input must be an object with entityIds and targetClass',
      'invalid-input',
    );
  }
  const entityIds = input.entityIds;
  if (!Array.isArray(entityIds)) {
    return issue(
      'web-sketch-v2-edit/entity-class-invalid-selection',
      'entityIds',
      'entity-class entityIds must be an array of canonical entity ids',
      'invalid-selection',
    );
  }
  const targetClass = input.targetClass;
  if (targetClass !== 'normal' && targetClass !== 'construction') {
    return issue(
      'web-sketch-v2-edit/entity-class-invalid-input',
      'targetClass',
      'entity-class targetClass must be explicitly "normal" or "construction"',
      'invalid-target-class',
    );
  }
  return { entityIds: entityIds as readonly string[], targetClass };
}

interface ResolvedSelection {
  readonly ok: true;
  readonly entityIds: readonly string[];
  readonly entitiesById: ReadonlyMap<string, SketchEntityV2>;
}

type SelectionResolution =
  | ResolvedSelection
  | { readonly ok: false; readonly issue: SketchV2EntityClassPlanIssue };

/**
 * 选择解析与准入前检查：
 * - 非字符串/空 id → `invalid-selection-id`；重复 id → `duplicate-selection`
 *   （不静默去重）；空选择 → `empty-selection`；
 * - 去重后（失败语义下不存在去重）立即超过 `SKETCH_EDIT_MAX_OPS_V2` →
 *   `too-many-ops`（先于实体解析，无部分计划）；
 * - 缺失实体 → `missing-entity`；运行时 entity 形态非法 → `invalid-input`
 *   （`invalid-entity`）。
 */
function resolveSelection(
  design: SketchDesignV2Read,
  entityIds: readonly string[],
): SelectionResolution {
  const unique = new Set<string>();
  for (let index = 0; index < entityIds.length; index += 1) {
    const entityId = entityIds[index];
    if (typeof entityId !== 'string' || entityId.length === 0) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/entity-class-invalid-selection',
          `entityIds[${index}]`,
          'selected entity ids must be non-empty strings',
          'invalid-selection-id',
        ),
      };
    }
    if (unique.has(entityId)) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/entity-class-invalid-selection',
          `entityIds[${index}]`,
          `duplicate selected entity id ${entityId}; select each entity once`,
          'duplicate-selection',
        ),
      };
    }
    unique.add(entityId);
  }
  if (unique.size === 0) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/entity-class-invalid-selection',
        'entityIds',
        'entity-class change requires at least one selected entity',
        'empty-selection',
      ),
    };
  }
  if (unique.size > SKETCH_EDIT_MAX_OPS_V2) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/entity-class-too-many-ops',
        'entityIds',
        `selection contains ${unique.size} entities, exceeding the batch cap ${SKETCH_EDIT_MAX_OPS_V2}`,
        'too-many-ops',
      ),
    };
  }

  const entitiesById = new Map<string, SketchEntityV2>();
  const rawEntities: readonly unknown[] = design.definition.entities;
  for (let index = 0; index < rawEntities.length; index += 1) {
    const entity = rawEntities[index];
    if (!isEntityShape(entity)) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/entity-class-invalid-input',
          `definition.entities[${index}]`,
          'design entity is malformed; refusing to plan a class change',
          'invalid-entity',
        ),
      };
    }
    entitiesById.set(String(entity.id), entity);
  }

  const sortedEntityIds = [...unique].sort(compareEntityIds);
  for (const entityId of sortedEntityIds) {
    if (!entitiesById.has(entityId)) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/entity-class-missing-entity',
          `entity:${entityId}`,
          `entity ${entityId} is not present in design ${String(design.sketchId)}`,
          'missing-entity',
        ),
      };
    }
  }
  return { ok: true, entityIds: sortedEntityIds, entitiesById };
}

/**
 * 单实体准入（顺序固定，先来源/类别再 kind 再目标态）：
 * externalRefId/projected/imported → relation → annotation → 非
 * user/constructor origin → kind 白名单 → 已是目标 class。任何一项失败整批
 * zero write，不部分切换。
 */
function admitEntity(
  entity: SketchEntityV2,
  targetClass: SketchV2EntityClassTarget,
): SketchV2EntityClassPlanIssue | undefined {
  const entityId = String(entity.id);
  if (
    entity.externalRefId !== undefined
    || entity.origin === 'projected'
    || entity.origin === 'imported'
  ) {
    // 原因按来源细分（projected/imported 优先于 externalRefId）；稳定 code 不变。
    const reason = entity.origin === 'projected'
      ? 'projected-origin'
      : entity.origin === 'imported'
        ? 'imported-origin'
        : 'external-reference';
    return issue(
      'web-sketch-v2-edit/entity-class-external-reference',
      `entity:${entityId}.externalRefId`,
      'external/projected/imported sketch entities cannot change class',
      reason,
    );
  }
  if (entity.origin === 'relation') {
    return issue(
      'web-sketch-v2-edit/entity-class-relation-product',
      `entity:${entityId}.origin`,
      'relation-generated entities cannot change class directly',
      'relation-product',
    );
  }
  if (entity.class === 'annotation' || entity.kind === 'text' || entity.kind === 'image') {
    return issue(
      'web-sketch-v2-edit/entity-class-annotation',
      `entity:${entityId}.class`,
      'annotation-class entities (text/image) do not participate in normal/construction switching',
      entity.class === 'annotation' ? 'annotation-class' : 'annotation-kind',
    );
  }
  if (entity.origin !== 'user' && entity.origin !== 'constructor') {
    // 决策包 D-S4C-03：origin ∈ {user, constructor}；projected/imported 已在
    // external 通道拒收，relation 已在上一分支拒收，其余未知 origin fail-closed。
    return issue(
      'web-sketch-v2-edit/entity-class-unsupported-origin',
      `entity:${entityId}.origin`,
      `entity-class change requires origin user or constructor (origin=${entity.origin})`,
      'unsupported-origin',
    );
  }
  if (!ADMITTED_KINDS.has(entity.kind)) {
    return issue(
      'web-sketch-v2-edit/entity-class-unsupported-kind',
      `entity:${entityId}.kind`,
      `entity-class change supports line/circle/arc/fitSpline only; got ${entity.kind}`,
      'unsupported-kind',
    );
  }
  if (entity.class === targetClass) {
    return issue(
      'web-sketch-v2-edit/entity-class-already-target',
      `entity:${entityId}.class`,
      `entity ${entityId} is already ${targetClass}; refusing a silent no-op`,
      'already-target',
    );
  }
  return undefined;
}

// =============================================================================
// Planner (pure; zero RPC / store / undo)
// =============================================================================

/**
 * 规划 normal↔construction 类别切换（显式目标；一次确认 = 一个批次 = 一次
 * undo）。
 *
 * 成功步骤：每条准入实体恰好一个 `updateEntity`，按 canonical entity id 升序；
 * `geometry` 原样回传，`entityClass` 为目标 class；无 create/constraint/
 * delete/lineage op，因此没有新身份（idMap 为空）。
 *
 * 失败返回稳定 issue + `zeroWrite: true` 且不携带 plan（调用方零发送、零本地
 * 推进；不部分切换）。
 */
export function planSketchV2EntityClass(
  design: SketchDesignV2Read,
  input: SketchV2EntityClassPlanInput,
): SketchV2EntityClassPlanResult {
  // 0) 运行时守卫：损坏 design/input 不抛异常，稳定 zeroWrite 失败。
  if (!isDesignShape(design)) {
    return failure(
      'web-sketch-v2-edit/entity-class-invalid-input',
      'design',
      'entity-class planning requires a parsed v2 design with an entities array',
      'invalid-design',
    );
  }
  const normalized = normalizeInput(input);
  if (!('entityIds' in normalized)) {
    return { ok: false, zeroWrite: true, issue: normalized };
  }

  const selection = resolveSelection(design, normalized.entityIds);
  if (!selection.ok) return { ok: false, zeroWrite: true, issue: selection.issue };

  // 1) 全量准入（任一项失败整批零写，不输出部分步骤）。
  for (const entityId of selection.entityIds) {
    const entity = selection.entitiesById.get(entityId);
    if (entity === undefined) {
      // resolveSelection 已保证存在；防御性稳定失败。
      return failure(
        'web-sketch-v2-edit/entity-class-missing-entity',
        `entity:${entityId}`,
        `entity ${entityId} is not present in the design`,
        'missing-entity',
      );
    }
    const admitted = admitEntity(entity, normalized.targetClass);
    if (admitted !== undefined) {
      return { ok: false, zeroWrite: true, issue: admitted };
    }
  }

  // 2) 确定性步骤：canonical id 升序；每实体一次 updateEntity；几何逐字节原样。
  const orderedEntityIds = [...selection.entityIds];
  const steps: SketchV2EditPlanStep[] = orderedEntityIds.map((entityId) => {
    const entity = selection.entitiesById.get(entityId)!;
    return {
      kind: 'updateEntity',
      entityId,
      entityClass: normalized.targetClass,
      geometry: entity.geometry,
    };
  });

  return {
    ok: true,
    plan: {
      steps,
      selectedEntityIds: orderedEntityIds,
      // 本切片无共享顶点展开/无 co-owner：更新集恒等于选择集，不另造身份。
      updatedEntityIds: [...orderedEntityIds],
      targetClass: normalized.targetClass,
    },
  };
}
