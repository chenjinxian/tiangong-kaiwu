/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4a writer B（AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12 §3.1/§7/§10）：
 * 草图 v2 **单成员 Offset 纯规划器**。
 *
 * 边界（硬约束）：
 * - 只接受一条 `origin:"user"`、非 external/relation 的 line/arc/circle；
 *   链/多成员一律 fail-closed（S4a 不扩展链）。
 * - 产出通用 `SketchV2EditPlan`（`createEntity` + `createConstraint`）；
 *   line = 平行 + line-line `minimumDistance`（`minimumDistanceForm:
 *   'two-entities'`，显式 driving）；arc/circle = 同心 + radius（`R±d`）。
 *   `entityClass` 复制源实体（H3）；arc 保持起止角/扫掠方向。
 * - 纯函数：无 RPC、无 store、无 undo、不铸造持久 ID。失败返回稳定码且
 *   **不产生 plan/preview**（调用方因此零提交、零写）。
 * - 预览只做本地 `preview:` 显示投影（entity/vertex/constraint 占位 id），
 *   不改输入设计、不进入请求批次。
 * - 不实现 v1 fallback、链式 offset、自由点/point+anchor 方案；`d>tol`
 *   由调用方按光标侧给出 `side`（+1 = 左法向/外扩）。
 */

import {
  SKETCH_PROFILE_TOLERANCES,
  type Quantity,
  type SketchConstraint,
  type SketchConstraintBinding,
  type SketchConstraintId,
  type SketchDesignV2Read,
  type SketchDimensionConstraint,
  type SketchEntityClass,
  type SketchEntityGeometry,
  type SketchEntityId,
  type SketchEntityV2,
  type SketchPoint2,
  type SketchVertexId,
  type SketchVertexV2,
} from '@luban-cad/shared';
import type { SketchEditBindingInputV2 } from './sketch-v2-editor.js';
import type {
  SketchV2CreateConstraintPlanStep,
  SketchV2EditPlan,
  SketchV2EditPlanStep,
} from './sketch-v2-edit-plan.js';

// =============================================================================
// Issues (stable codes from the S4a AIRR)
// =============================================================================

/**
 * Offset 规划器稳定失败码：
 * - `offset-unsupported`：非 line/arc/circle、链/多成员、非法 side；
 * - `offset-degenerate`：`d<=tol`、零长/零扫角/零半径、`R-d<=tol`、非有限；
 * - `offset-invalid-draft-key`：空白/非法命名空间/重复/超过 200 字符（保证
 *   build 时 `parseOpaqueKey` 不会拒绝一个已返回 ok 的计划）；
 * - `external-reference`：external/projected/imported 实体；
 * - `relation-product-hidden`：relation 来源的生成实体；
 * - `missing-entity`：源实体不在设计中（既有 C2 稳定码）。
 */
export type SketchV2OffsetPlanIssueCode =
  | 'web-sketch-v2-edit/offset-unsupported'
  | 'web-sketch-v2-edit/offset-degenerate'
  | 'web-sketch-v2-edit/offset-invalid-draft-key'
  | 'web-sketch-v2-edit/external-reference'
  | 'web-sketch-v2-edit/relation-product-hidden'
  | 'web-sketch-v2-edit/missing-entity';

export interface SketchV2OffsetPlanIssue {
  readonly code: SketchV2OffsetPlanIssueCode;
  readonly path: string;
  readonly message: string;
  /** 稳定子原因（诊断/测试用，非契约枚举）。 */
  readonly reason: string;
}

// =============================================================================
// Input / plan DTOs
// =============================================================================

/**
 * 可选 draftKey 覆盖（必须保留 `v2offset:` 命名空间、互不相同、且 ≤200
 * 字符——与 shared `parseOpaqueKey` 同口径，规划阶段即 fail-closed）。
 */
export interface SketchV2OffsetDraftKeys {
  /** 新建 offset 实体。缺省 `v2offset:e1`。 */
  readonly entity?: string;
  /** 第一条约束（parallel/concentric）。缺省 `v2offset:c1`。 */
  readonly constraint?: string;
  /** 第二条约束（dimension）。缺省 `v2offset:c2`。 */
  readonly dimension?: string;
}

export interface SketchV2OffsetInput {
  /** 源实体持久 id（单成员）。 */
  readonly entityId: string;
  /** 偏移距离（局部 mm，必须有限且 > `geometricClosureTolerance`）。 */
  readonly distance: number;
  /**
   * 偏移侧：line 相对左法向 `(-dy,dx)`；arc/circle `+1 = R+d`（外扩）、
   * `-1 = R-d`（内缩）。
   */
  readonly side: 1 | -1;
  /**
   * 调用方按 v1 链入口解析出的成员列表。S4a 仅支持恰好一个成员且必须等于
   * `entityId`；缺省 = 单实体调用。任何链/多成员形态稳定拒收。
   */
  readonly memberEntityIds?: readonly string[];
  /** 确定性 draftKey 覆盖；缺省见各字段。 */
  readonly draftKeys?: SketchV2OffsetDraftKeys;
}

/** 单成员 Offset 计划：通用计划步骤 + 本地显示投影。 */
export interface SketchV2OffsetPlan extends SketchV2EditPlan {
  readonly targetEntityId: string;
  /**
   * 仅显示用设计投影：追加 `preview:` 占位 entity/vertex/constraint；
   * **不是**持久身份、绝不进入请求批次。
   */
  readonly previewDesign: SketchDesignV2Read;
}

export type SketchV2OffsetPlanResult =
  | { readonly ok: true; readonly plan: SketchV2OffsetPlan }
  | { readonly ok: false; readonly issue: SketchV2OffsetPlanIssue };

// =============================================================================
// Constants / local helpers
// =============================================================================

const TOLERANCE = SKETCH_PROFILE_TOLERANCES.geometricClosureTolerance;

const DRAFT_KEY_NAMESPACE = 'v2offset:';
/**
 * shared `parseOpaqueKey`（v2-fields `parseNonEmptyText` 缺省 maxLength）：
 * draftKey/opId 最长 200 字符。规划器必须在返回 ok 前同口径预检，否则
 * `build()` 才会拒绝（Low 1）。
 */
const OPAQUE_KEY_MAX_LENGTH = 200;
const DEFAULT_DRAFT_KEYS = Object.freeze({
  entity: `${DRAFT_KEY_NAMESPACE}e1`,
  constraint: `${DRAFT_KEY_NAMESPACE}c1`,
  dimension: `${DRAFT_KEY_NAMESPACE}c2`,
} as const);

const PREVIEW_PREFIX = 'preview:';

type OffsetSourceKind = 'line' | 'arc' | 'circle';

interface ResolvedDraftKeys {
  readonly entity: string;
  readonly constraint: string;
  readonly dimension: string;
}

function issue(
  code: SketchV2OffsetPlanIssueCode,
  path: string,
  message: string,
  reason: string,
): SketchV2OffsetPlanIssue {
  return { code, path, message, reason };
}

function fail(
  code: SketchV2OffsetPlanIssueCode,
  path: string,
  message: string,
  reason: string,
): SketchV2OffsetPlanResult {
  return { ok: false, issue: issue(code, path, message, reason) };
}

function isFinitePoint(point: SketchPoint2): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y);
}

/** Canonical length quantity（mm）；与既有 dimension 计划同形。 */
function lengthQuantity(value: number): Quantity {
  return { value, unit: 'mm', dimension: { length: 1 } };
}

function resolveDraftKeys(
  input: SketchV2OffsetDraftKeys | undefined,
): { readonly ok: true; readonly keys: ResolvedDraftKeys } | { readonly ok: false; readonly issue: SketchV2OffsetPlanIssue } {
  const entity = input?.entity ?? DEFAULT_DRAFT_KEYS.entity;
  const constraint = input?.constraint ?? DEFAULT_DRAFT_KEYS.constraint;
  const dimension = input?.dimension ?? DEFAULT_DRAFT_KEYS.dimension;
  const entries: readonly (readonly [keyof ResolvedDraftKeys, string])[] = [
    ['entity', entity],
    ['constraint', constraint],
    ['dimension', dimension],
  ];
  for (const [field, key] of entries) {
    if (typeof key !== 'string' || key.length === 0) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/offset-invalid-draft-key',
          `draftKeys.${field}`,
          'draftKey must be a non-empty string',
          'invalid-draft-key',
        ),
      };
    }
    if (key.length > OPAQUE_KEY_MAX_LENGTH) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/offset-invalid-draft-key',
          `draftKeys.${field}`,
          `draftKey must be at most ${OPAQUE_KEY_MAX_LENGTH} characters (shared parseOpaqueKey cap)`,
          'oversized-draft-key',
        ),
      };
    }
    if (
      key.length <= DRAFT_KEY_NAMESPACE.length
      || !key.startsWith(DRAFT_KEY_NAMESPACE)
      || key.trim() !== key
      || /^-?\d+$/.test(key)
    ) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/offset-invalid-draft-key',
          `draftKeys.${field}`,
          `draftKey must be a non-empty trimmed non-numeric string in the ${DRAFT_KEY_NAMESPACE} namespace`,
          'invalid-draft-key',
        ),
      };
    }
  }
  if (new Set([entity, constraint, dimension]).size !== 3) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/offset-invalid-draft-key',
        'draftKeys',
        'offset draftKeys must be distinct within the batch',
        'duplicate-draft-key',
      ),
    };
  }
  return { ok: true, keys: { entity, constraint, dimension } };
}

// =============================================================================
// Geometry
// =============================================================================

/** 设计读面（sketch-ir）的结构角色；与 shared 顶层 identity `SketchVertexRole` 不同。 */
type SketchStructuralVertexRole = SketchVertexV2['role'];

interface PreviewVertexInput {
  readonly role: SketchStructuralVertexRole;
  readonly nominal: SketchPoint2;
}

type DraftGeometryResult =
  | {
      readonly ok: true;
      readonly geometry: SketchEntityGeometry;
      /** 预览顶点（role/nominal）；顺序与创建语义一致。 */
      readonly previewVertices: readonly PreviewVertexInput[];
    }
  | {
      readonly ok: false;
      readonly reason: string;
      readonly path: string;
      readonly message: string;
    };

function failDraftGeometry(reason: string, path: string, message: string): DraftGeometryResult {
  return { ok: false, reason, path, message };
}

/**
 * 单成员偏移几何：
 * - line：沿单位左法向 `(-dy,dx)/len` 平移 `side*d`（起点/终点同向）；
 * - arc：同心 `R+side*d`，起止角与扫掠方向原样保留；
 * - circle：同心 `R+side*d`。
 * 所有源/结果坐标与半径必须有限；零长/零扫角/零半径/半径坍缩一律 degenerate。
 */
function buildDraftGeometry(
  kind: OffsetSourceKind,
  geometry: SketchEntityGeometry,
  distance: number,
  side: 1 | -1,
): DraftGeometryResult {
  switch (kind) {
    case 'line': {
      if (geometry.kind !== 'line') {
        return failDraftGeometry('geometry-kind-mismatch', 'entity.geometry.kind', 'line entity must carry line geometry');
      }
      const { start, end } = geometry;
      if (!isFinitePoint(start) || !isFinitePoint(end)) {
        return failDraftGeometry('non-finite-geometry', 'entity.geometry', 'line endpoints must be finite');
      }
      const dx = end.x - start.x;
      const dy = end.y - start.y;
      const length = Math.hypot(dx, dy);
      if (!(length > TOLERANCE) || !Number.isFinite(length)) {
        return failDraftGeometry('zero-length', 'entity.geometry', 'offset source line must have non-zero finite length');
      }
      const normalX = -dy / length;
      const normalY = dx / length;
      const shiftX = side * distance * normalX;
      const shiftY = side * distance * normalY;
      const offsetStart: SketchPoint2 = { x: start.x + shiftX, y: start.y + shiftY };
      const offsetEnd: SketchPoint2 = { x: end.x + shiftX, y: end.y + shiftY };
      if (!isFinitePoint(offsetStart) || !isFinitePoint(offsetEnd)) {
        return failDraftGeometry('non-finite-result', 'entity.geometry', 'offset line endpoints must be finite');
      }
      return {
        ok: true,
        geometry: { kind: 'line', start: offsetStart, end: offsetEnd },
        previewVertices: [
          { role: 'start', nominal: offsetStart },
          { role: 'end', nominal: offsetEnd },
        ],
      };
    }
    case 'arc': {
      if (geometry.kind !== 'arc') {
        return failDraftGeometry('geometry-kind-mismatch', 'entity.geometry.kind', 'arc entity must carry arc geometry');
      }
      const { center, radius, startAngle, endAngle } = geometry;
      if (
        !isFinitePoint(center)
        || !Number.isFinite(radius)
        || !Number.isFinite(startAngle)
        || !Number.isFinite(endAngle)
      ) {
        return failDraftGeometry('non-finite-geometry', 'entity.geometry', 'arc center/radius/angles must be finite');
      }
      if (!(radius > TOLERANCE)) {
        return failDraftGeometry('zero-radius', 'entity.geometry.radius', 'offset source arc radius must be positive');
      }
      if (startAngle === endAngle) {
        return failDraftGeometry('zero-sweep', 'entity.geometry', 'offset source arc must have a non-zero sweep');
      }
      const offsetRadius = radius + side * distance;
      if (!Number.isFinite(offsetRadius) || !(offsetRadius > TOLERANCE)) {
        return failDraftGeometry('radius-collapse', 'entity.geometry.radius', 'offset would collapse the arc radius');
      }
      return {
        ok: true,
        geometry: { kind: 'arc', center, radius: offsetRadius, startAngle, endAngle },
        previewVertices: [
          {
            role: 'center',
            nominal: center,
          },
          {
            role: 'start',
            nominal: {
              x: center.x + offsetRadius * Math.cos(startAngle),
              y: center.y + offsetRadius * Math.sin(startAngle),
            },
          },
          {
            role: 'end',
            nominal: {
              x: center.x + offsetRadius * Math.cos(endAngle),
              y: center.y + offsetRadius * Math.sin(endAngle),
            },
          },
        ],
      };
    }
    case 'circle': {
      if (geometry.kind !== 'circle') {
        return failDraftGeometry('geometry-kind-mismatch', 'entity.geometry.kind', 'circle entity must carry circle geometry');
      }
      const { center, radius } = geometry;
      if (!isFinitePoint(center) || !Number.isFinite(radius)) {
        return failDraftGeometry('non-finite-geometry', 'entity.geometry', 'circle center/radius must be finite');
      }
      if (!(radius > TOLERANCE)) {
        return failDraftGeometry('zero-radius', 'entity.geometry.radius', 'offset source circle radius must be positive');
      }
      const offsetRadius = radius + side * distance;
      if (!Number.isFinite(offsetRadius) || !(offsetRadius > TOLERANCE)) {
        return failDraftGeometry('radius-collapse', 'entity.geometry.radius', 'offset would collapse the circle radius');
      }
      return {
        ok: true,
        geometry: { kind: 'circle', center, radius: offsetRadius },
        previewVertices: [{ role: 'center', nominal: center }],
      };
    }
  }
}

// =============================================================================
// Steps
// =============================================================================

function entityBinding(entityId: string, role: string): SketchEditBindingInputV2 {
  return { ref: { kind: 'entity', entityId }, role };
}

function draftBinding(draftKey: string, role: string): SketchEditBindingInputV2 {
  return { ref: { kind: 'draftEntity', draftKey }, role };
}

function createEntityStep(
  draftKey: string,
  entityClass: SketchEntityClass,
  geometry: SketchEntityGeometry,
): Extract<SketchV2EditPlanStep, { kind: 'createEntity' }> {
  return { kind: 'createEntity', draftKey, entityClass, geometry };
}

function createConstraintStep(
  draftKey: string,
  constraintKind: 'parallel' | 'concentric' | 'dimension',
  bindings: readonly SketchEditBindingInputV2[],
  dimension?: SketchDimensionConstraint,
): SketchV2CreateConstraintPlanStep {
  return {
    kind: 'createConstraint',
    draftKey,
    constraintKind,
    bindings,
    ...(dimension === undefined ? {} : { dimension }),
  };
}

// =============================================================================
// Preview projection (pure; preview: ids only)
// =============================================================================

function previewId(...parts: readonly string[]): string {
  return `${PREVIEW_PREFIX}${parts.join(':')}`;
}

function previewVerticesFor(
  entityDraftKey: string,
  previewEntityId: SketchEntityId,
  vertices: readonly PreviewVertexInput[],
): readonly SketchVertexV2[] {
  return vertices.map((vertex) => ({
    id: previewId(entityDraftKey, String(vertex.role)) as unknown as SketchVertexId,
    ownerEntityId: previewEntityId,
    role: vertex.role,
    nominal: vertex.nominal,
    nominalSource: 'user' as const,
  }));
}

function previewBinding(
  binding: SketchEditBindingInputV2,
  previewEntityId: SketchEntityId,
): SketchConstraintBinding {
  const base = binding.side === undefined ? {} : { side: binding.side };
  switch (binding.ref.kind) {
    case 'entity':
      return {
        ref: { kind: 'entity', entityId: binding.ref.entityId as SketchEntityId },
        role: binding.role,
        ...base,
      };
    case 'draftEntity':
      return {
        ref: { kind: 'entity', entityId: previewEntityId },
        role: binding.role,
        ...base,
      };
    case 'vertex':
    case 'draftVertex':
    case 'origin':
      // Offset 计划只发出 entity/draftEntity 绑定；其他形态是编程错误。
      throw new Error(`offset plan preview does not support ${binding.ref.kind} bindings`);
  }
}

function previewDesignFor(
  design: SketchDesignV2Read,
  createStep: Extract<SketchV2EditPlanStep, { kind: 'createEntity' }>,
  createVertices: readonly PreviewVertexInput[],
  constraintSteps: readonly SketchV2CreateConstraintPlanStep[],
): SketchDesignV2Read {
  const previewEntityId = previewId(createStep.draftKey) as unknown as SketchEntityId;
  const previewEntity = {
    id: previewEntityId,
    kind: createStep.geometry.kind,
    class: createStep.entityClass,
    origin: 'user',
    vertexIds: createVertices.map(
      (vertex) => previewId(createStep.draftKey, String(vertex.role)) as unknown as SketchVertexId,
    ),
    geometry: createStep.geometry,
  } as unknown as SketchEntityV2;
  const previewVertices = previewVerticesFor(createStep.draftKey, previewEntityId, createVertices);
  const previewConstraints: SketchConstraint[] = constraintSteps.map((step) => ({
    id: previewId(step.draftKey) as unknown as SketchConstraintId,
    kind: step.constraintKind,
    bindings: step.bindings.map((binding) => previewBinding(binding, previewEntityId)),
    origin: 'user',
    ...(step.dimension === undefined ? {} : { dimension: step.dimension }),
    ...(step.continuity === undefined ? {} : { continuity: step.continuity }),
    ...(step.groupId === undefined ? {} : { groupId: step.groupId }),
  }));
  return {
    ...design,
    definition: {
      ...design.definition,
      entities: [...design.definition.entities, previewEntity],
      vertices: [...design.definition.vertices, ...previewVertices],
      constraints: [...design.definition.constraints, ...previewConstraints],
    },
  };
}

// =============================================================================
// Planner
// =============================================================================

/**
 * 单成员 Offset 纯规划器：校验 → 确定性 steps → 纯预览设计。
 *
 * 成功步骤（固定顺序）：
 * 1. `createEntity`（`v2offset:e1`，class 复制源）；
 * 2. `createConstraint` parallel/concentric（`v2offset:c1`）；
 * 3. `createConstraint` dimension（`v2offset:c2`）——line 为 line-line
 *    `minimumDistance`（`two-entities`），arc/circle 为 radius `R±d`。
 *
 * 失败不返回 plan（零提交/零写）。
 */
export function planSketchV2Offset(
  design: SketchDesignV2Read,
  input: SketchV2OffsetInput,
): SketchV2OffsetPlanResult {
  if (
    input.memberEntityIds !== undefined
    && (input.memberEntityIds.length !== 1 || input.memberEntityIds[0] !== input.entityId)
  ) {
    return fail(
      'web-sketch-v2-edit/offset-unsupported',
      'memberEntityIds',
      'S4a offset supports exactly one source member; chains and multi-selections are not supported',
      'chain-multi',
    );
  }

  const entity = design.definition.entities.find(
    (candidate) => String(candidate.id) === input.entityId,
  );
  if (entity === undefined) {
    return fail(
      'web-sketch-v2-edit/missing-entity',
      `entity:${input.entityId}`,
      `entity ${input.entityId} is not present in design ${String(design.sketchId)}`,
      'missing-entity',
    );
  }

  // 来源：relation 产品隐藏；external/projected/imported 只读；仅 user 可偏移。
  if (entity.origin === 'relation') {
    return fail(
      'web-sketch-v2-edit/relation-product-hidden',
      `entity:${entity.id}.origin`,
      'relation-generated entities cannot be offset',
      'relation-origin',
    );
  }
  if (
    entity.externalRefId !== undefined
    || entity.origin === 'projected'
    || entity.origin === 'imported'
  ) {
    return fail(
      'web-sketch-v2-edit/external-reference',
      `entity:${entity.id}.externalRefId`,
      'external/referenced entities cannot be offset',
      'external-reference',
    );
  }
  if (entity.origin !== 'user') {
    return fail(
      'web-sketch-v2-edit/offset-unsupported',
      `entity:${entity.id}.origin`,
      `offset source must be a user-authored entity (origin=${entity.origin})`,
      'unsupported-origin',
    );
  }

  if (entity.kind !== 'line' && entity.kind !== 'arc' && entity.kind !== 'circle') {
    return fail(
      'web-sketch-v2-edit/offset-unsupported',
      `entity:${entity.id}.kind`,
      `offset supports line, arc or circle; got ${entity.kind}`,
      'unsupported-kind',
    );
  }
  const kind: OffsetSourceKind = entity.kind;

  if (input.side !== 1 && input.side !== -1) {
    return fail(
      'web-sketch-v2-edit/offset-unsupported',
      'side',
      'offset side must be +1 (left normal / outward) or -1 (right normal / inward)',
      'invalid-side',
    );
  }
  if (!Number.isFinite(input.distance)) {
    return fail(
      'web-sketch-v2-edit/offset-degenerate',
      'distance',
      'offset distance must be finite',
      'non-finite-distance',
    );
  }
  if (!(input.distance > TOLERANCE)) {
    return fail(
      'web-sketch-v2-edit/offset-degenerate',
      'distance',
      'offset distance must be greater than geometricClosureTolerance',
      'invalid-distance',
    );
  }

  const drafts = resolveDraftKeys(input.draftKeys);
  if (!drafts.ok) return { ok: false, issue: drafts.issue };
  const draftKeys = drafts.keys;

  const draftGeometry = buildDraftGeometry(kind, entity.geometry, input.distance, input.side);
  if (!draftGeometry.ok) {
    return fail(
      'web-sketch-v2-edit/offset-degenerate',
      draftGeometry.path,
      draftGeometry.message,
      draftGeometry.reason,
    );
  }

  const createStep = createEntityStep(
    draftKeys.entity,
    entity.class,
    draftGeometry.geometry,
  );

  const sourceRoleA = entityBinding(input.entityId, 'a');
  const draftRoleB = draftBinding(draftKeys.entity, 'b');

  let firstConstraint: SketchV2CreateConstraintPlanStep;
  let dimensionConstraint: SketchV2CreateConstraintPlanStep;
  const offsetGeometry = draftGeometry.geometry;
  if (kind === 'line') {
    if (offsetGeometry.kind !== 'line') {
      return fail(
        'web-sketch-v2-edit/offset-unsupported',
        `entity:${entity.id}.geometry.kind`,
        'line entity must carry line geometry',
        'geometry-kind-mismatch',
      );
    }
    firstConstraint = createConstraintStep(
      draftKeys.constraint,
      'parallel',
      [sourceRoleA, draftRoleB],
    );
    dimensionConstraint = createConstraintStep(
      draftKeys.dimension,
      'dimension',
      [sourceRoleA, draftRoleB],
      {
        subfamily: 'minimumDistance',
        driving: true,
        minimumDistanceForm: 'two-entities',
        nominal: lengthQuantity(input.distance),
      },
    );
  } else {
    if (offsetGeometry.kind !== 'arc' && offsetGeometry.kind !== 'circle') {
      return fail(
        'web-sketch-v2-edit/offset-unsupported',
        `entity:${entity.id}.geometry.kind`,
        `${kind} entity must carry ${kind} geometry`,
        'geometry-kind-mismatch',
      );
    }
    firstConstraint = createConstraintStep(
      draftKeys.constraint,
      'concentric',
      [sourceRoleA, draftRoleB],
    );
    dimensionConstraint = createConstraintStep(
      draftKeys.dimension,
      'dimension',
      [draftBinding(draftKeys.entity, 'curve')],
      {
        subfamily: 'radius',
        driving: true,
        nominal: lengthQuantity(offsetGeometry.radius),
      },
    );
  }

  const steps: readonly SketchV2EditPlanStep[] = [
    createStep,
    firstConstraint,
    dimensionConstraint,
  ];

  return {
    ok: true,
    plan: {
      targetEntityId: input.entityId,
      steps,
      previewDesign: previewDesignFor(
        design,
        createStep,
        draftGeometry.previewVertices,
        [firstConstraint, dimensionConstraint],
      ),
    },
  };
}
