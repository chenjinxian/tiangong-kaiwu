/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4b E1（AIRR-FT08-S4B-MIDLINE-TRANSFORM-2026-12-13 §4.2/§7）：
 * 草图 v2 **translation-only Transform 纯规划器**（v1-equivalent 子集，
 * 非 1:1；入口于 S4b Stage-2 启用仅供产品 E2/E3，见
 * `sketch-v2-disabled-commands.ts`）。
 *
 * 边界（硬约束）：
 * - 输入 = 严格解析后的 `SketchDesignV2Read` + canonical `lbid_` 曲线选择 +
 *   `{u,v}` 平移 + 可选近零容差；零 RPC、零 store、零 undo、不铸造持久 ID。
 * - 只准入 `origin:"user"`、无 externalRefId、非 relation、`class:"normal"`、
 *   kind ∈ {line, circle, arc, fitSpline} 的曲线；point-only / mixed /
 *   external/projected/imported/relation / construction/annotation / 其余
 *   kind 一律稳定 fail-closed（不静默忽略、不部分移动）。
 * - 移动集 = 选中曲线 + 其每个结构顶点在**所有** co-owner 上的同批展开
 *   （复用 C2-W08 `expandSketchV2SharedVertexOwners` /
 *   `validateSketchV2SharedVertexMoves`，不复制 role→geometry 映射或一致性
 *   预检）；co-owner 为 external/relation/不可映射 kind 时稳定失败。
 * - 几何只平移：line 两端点、circle/arc 圆心、fitSpline 拟合点 +du/dv；
 *   radius/角度/closed/端点导数/约束/尺寸全部原样保留。
 * - 只产出 `updateEntity` 步骤，按 canonical entity id 升序固定请求顺序；
 *   无 createEntity/约束 op，因此没有新身份（idMap 为空）。
 * - S4b Stage-1 起由 `tools/sketch/sketch-transform-v2-logic.ts` 消费
 *   （入口准入/预览/提交接线）；Stage-2 已解除入口禁用仅供产品 E2/E3，
 *   证据未通过前不得合并/宣称完成。本模块仍不写 store/禁用集/能力账本。
 */

import {
  SKETCH_EDIT_MAX_OPS_V2,
  SKETCH_PROFILE_TOLERANCES,
  sketchVertexOwnsEntity,
  sketchVertexRoleForEntity,
  type SketchDesignV2Read,
  type SketchEntityGeometry,
  type SketchEntityV2,
  type SketchPoint2,
} from '@luban-cad/shared';
import type {
  SketchV2EditPlan,
  SketchV2EditPlanStep,
} from './sketch-v2-edit-plan.js';
import {
  expandSketchV2SharedVertexOwners,
  validateSketchV2SharedVertexMoves,
  type SketchV2EditToolIssue,
  type SketchV2MovedVertex,
} from './sketch-v2-edit-tools.js';
import { deriveRoleNominal, withGeometry } from './sketch-v2-delete-drag.js';

// =============================================================================
// Issues / result DTOs
// =============================================================================

/**
 * Transform 规划器稳定失败码（`web-sketch-v2-edit/*` 命名空间）：
 * - `transform-unsupported`：point-only、非 user origin、construction/annotation、
 *   非 line/circle/arc/fitSpline kind；
 * - `transform-degenerate`：非有限/零/近零 delta、非法 tolerance、非有限/退化
 *   目标几何（含共享 owner 无法表达的退化目标）；
 * - `transform-invalid-selection`：空选择 / point+curve 混合；
 * - 复用既有 C2 码：`missing-entity`、`external-reference`、
 *   `relation-product-hidden`、`unmapped-role`、`position-mismatch`、
 *   `incomplete-shared-move`；
 * - `too-many-ops`：展开后更新实体数超过 `SKETCH_EDIT_MAX_OPS_V2`。
 */
export type SketchV2TransformPlanIssueCode =
  | 'web-sketch-v2-edit/transform-unsupported'
  | 'web-sketch-v2-edit/transform-degenerate'
  | 'web-sketch-v2-edit/transform-invalid-selection'
  | 'web-sketch-v2-edit/missing-entity'
  | 'web-sketch-v2-edit/external-reference'
  | 'web-sketch-v2-edit/relation-product-hidden'
  | 'web-sketch-v2-edit/unmapped-role'
  | 'web-sketch-v2-edit/position-mismatch'
  | 'web-sketch-v2-edit/incomplete-shared-move'
  | 'web-sketch-v2-edit/too-many-ops';

export interface SketchV2TransformPlanIssue {
  readonly code: SketchV2TransformPlanIssueCode;
  readonly path: string;
  readonly message: string;
  /** 机器可读原因（同一 code 下的细分，不替代 stable code）。 */
  readonly reason?: string;
}

/** 草图局部 (u,v) 平移（mm）。 */
export interface SketchV2TransformDelta {
  readonly u: number;
  readonly v: number;
}

export interface SketchV2TransformInput {
  /** 选中曲线的 canonical entity id（`lbid_`）；重复 id 按集合去重。 */
  readonly entityIds: readonly string[];
  readonly delta: SketchV2TransformDelta;
  /**
   * 可选的“近零位移”容差；缺省 `geometricClosureTolerance`（1e-7）。
   * `hypot(du,dv) <= tolerance` → 稳定 `transform-degenerate`，禁止静默 no-op。
   */
  readonly tolerance?: number;
}

/** 成功计划：通用 `SketchV2EditPlan`（仅 updateEntity）+ 稳定身份/位移描述。 */
export interface SketchV2TransformPlan extends SketchV2EditPlan {
  /** 已排序去重的选中曲线 id。 */
  readonly selectedEntityIds: readonly string[];
  /** 实际更新的 entity id（含共享顶点 co-owner），canonical id 升序。 */
  readonly updatedEntityIds: readonly string[];
  readonly delta: SketchV2TransformDelta;
}

export type SketchV2TransformPlanResult =
  | { readonly ok: true; readonly plan: SketchV2TransformPlan }
  | {
      readonly ok: false;
      readonly issue: SketchV2TransformPlanIssue;
      /** 恒定 true：本地失败，调用方不得发送任何写请求。 */
      readonly zeroWrite: true;
    };

type TransformableGeometry = Extract<
  SketchEntityGeometry,
  { readonly kind: 'line' | 'circle' | 'arc' | 'fitSpline' }
>;

// =============================================================================
// Local helpers
// =============================================================================

const DEFAULT_TOLERANCE = SKETCH_PROFILE_TOLERANCES.geometricClosureTolerance;

function issue(
  code: SketchV2TransformPlanIssueCode,
  path: string,
  message: string,
  reason?: string,
): SketchV2TransformPlanIssue {
  return { code, path, message, ...(reason === undefined ? {} : { reason }) };
}

function failure(
  code: SketchV2TransformPlanIssueCode,
  path: string,
  message: string,
  reason?: string,
): SketchV2TransformPlanResult {
  return { ok: false, zeroWrite: true, issue: issue(code, path, message, reason) };
}

/**
 * 把共享顶点 helper 的 issue 收敛到 Transform 稳定码：`degenerate-target`
 * 归入 `transform-degenerate`；其余允许的 C2 码原样透出；未知码 fail-closed
 * 到 `transform-degenerate`（防御）。
 */
function transformIssueFromShared(toolIssue: SketchV2EditToolIssue): SketchV2TransformPlanIssue {
  switch (toolIssue.code) {
    case 'web-sketch-v2-edit/missing-entity':
    case 'web-sketch-v2-edit/external-reference':
    case 'web-sketch-v2-edit/relation-product-hidden':
    case 'web-sketch-v2-edit/unmapped-role':
    case 'web-sketch-v2-edit/position-mismatch':
    case 'web-sketch-v2-edit/incomplete-shared-move':
      return {
        code: toolIssue.code,
        path: toolIssue.path,
        message: toolIssue.message,
        ...(toolIssue.reason === undefined ? {} : { reason: toolIssue.reason }),
      };
    case 'web-sketch-v2-edit/unsupported-entity':
      return {
        code: 'web-sketch-v2-edit/transform-unsupported',
        path: toolIssue.path,
        message: toolIssue.message,
        ...(toolIssue.reason === undefined ? {} : { reason: toolIssue.reason }),
      };
    case 'web-sketch-v2-edit/degenerate-target':
    default:
      return {
        code: 'web-sketch-v2-edit/transform-degenerate',
        path: toolIssue.path,
        message: toolIssue.message,
        ...(toolIssue.reason === undefined ? {} : { reason: toolIssue.reason }),
      };
  }
}

function compareEntityIds(left: string, right: string): number {
  return left < right ? -1 : left > right ? 1 : 0;
}

function isTransformableGeometry(geometry: SketchEntityGeometry): geometry is TransformableGeometry {
  return geometry.kind === 'line'
    || geometry.kind === 'circle'
    || geometry.kind === 'arc'
    || geometry.kind === 'fitSpline';
}

function translatePoint(
  point: SketchPoint2,
  du: number,
  dv: number,
): SketchPoint2 | undefined {
  if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) return undefined;
  const x = point.x + du;
  const y = point.y + dv;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return undefined;
  return { x, y };
}

interface GeometryTranslationFailure {
  readonly path: string;
  readonly message: string;
  readonly reason: string;
}

/**
 * 平移几何（只改位置字段）：line 两端点、circle/arc 圆心、fitSpline 拟合点。
 * radius/角度/closed/端点导数原样保留；非有限输入或结果 fail-closed。
 */
function translateGeometry(
  geometry: TransformableGeometry,
  du: number,
  dv: number,
): { readonly ok: true; readonly geometry: TransformableGeometry } | ({ readonly ok: false } & GeometryTranslationFailure) {
  switch (geometry.kind) {
    case 'line': {
      const start = translatePoint(geometry.start, du, dv);
      const end = translatePoint(geometry.end, du, dv);
      if (start === undefined || end === undefined) {
        return {
          ok: false,
          path: 'geometry',
          message: 'line endpoints and their translated positions must be finite',
          reason: 'non-finite-geometry',
        };
      }
      return { ok: true, geometry: { kind: 'line', start, end } };
    }
    case 'circle': {
      const center = translatePoint(geometry.center, du, dv);
      if (center === undefined
        || !Number.isFinite(geometry.radius)
        || !(geometry.radius > 0)) {
        return {
          ok: false,
          path: 'geometry',
          message: 'circle center must be finite and the radius must be finite and positive',
          reason: 'non-finite-geometry',
        };
      }
      return { ok: true, geometry: { kind: 'circle', center, radius: geometry.radius } };
    }
    case 'arc': {
      const center = translatePoint(geometry.center, du, dv);
      if (center === undefined
        || !Number.isFinite(geometry.radius)
        || !(geometry.radius > 0)
        || !Number.isFinite(geometry.startAngle)
        || !Number.isFinite(geometry.endAngle)) {
        return {
          ok: false,
          path: 'geometry',
          message: 'arc center must be finite and radius/startAngle/endAngle must be finite',
          reason: 'non-finite-geometry',
        };
      }
      return {
        ok: true,
        geometry: {
          kind: 'arc',
          center,
          radius: geometry.radius,
          startAngle: geometry.startAngle,
          endAngle: geometry.endAngle,
        },
      };
    }
    case 'fitSpline': {
      const points: SketchPoint2[] = [];
      for (const point of geometry.points) {
        const translated = translatePoint(point, du, dv);
        if (translated === undefined) {
          return {
            ok: false,
            path: 'geometry.points',
            message: 'fitSpline points and their translated positions must be finite',
            reason: 'non-finite-geometry',
          };
        }
        points.push(translated);
      }
      if (points.length < 2) {
        return {
          ok: false,
          path: 'geometry.points',
          message: 'fitSpline requires at least two points',
          reason: 'degenerate-target',
        };
      }
      return {
        ok: true,
        geometry: {
          kind: 'fitSpline',
          points,
          closed: geometry.closed,
          ...(geometry.startDerivative === undefined
            ? {}
            : { startDerivative: geometry.startDerivative }),
          ...(geometry.endDerivative === undefined
            ? {}
            : { endDerivative: geometry.endDerivative }),
        },
      };
    }
  }
}

// =============================================================================
// Selection admission
// =============================================================================

const SUPPORTED_KINDS: ReadonlySet<string> = new Set([
  'line',
  'circle',
  'arc',
  'fitSpline',
]);

/**
 * Transform 允许同批更新的 co-owner kind：point 作为正常几何整体平移；
 * conic/ellipse/bezier/rectangle/... 等超出本切片，稳定
 * `transform-unsupported`（不发出范围外 updateEntity）。
 */
const TRANSFORMABLE_CO_OWNER_KINDS: ReadonlySet<string> = new Set([
  'point',
  'line',
  'circle',
  'arc',
  'fitSpline',
]);

interface NormalizedTransformInput {
  readonly entityIds: readonly string[];
  readonly delta: SketchV2TransformDelta;
  readonly tolerance?: number;
}

type NormalizeInputResult =
  | { readonly ok: true; readonly input: NormalizedTransformInput }
  | { readonly ok: false; readonly issue: SketchV2TransformPlanIssue };

/**
 * 运行时输入守卫（类型层之外）：undefined/null input、非数组 entityIds、
 * 缺失/非对象 delta、非数字 u/v、非数字 tolerance 一律稳定失败，不抛异常。
 * 非字符串 id 由 `resolveSelection` 以 `transform-invalid-selection` 拒收。
 */
function normalizeTransformInput(input: unknown): NormalizeInputResult {
  if (typeof input !== 'object' || input === null || Array.isArray(input)) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/transform-invalid-selection',
        'input',
        'transform input must be an object with entityIds and delta',
        'invalid-input',
      ),
    };
  }
  const record = input as Record<string, unknown>;
  const entityIds = record.entityIds;
  if (!Array.isArray(entityIds)) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/transform-invalid-selection',
        'entityIds',
        'transform entityIds must be an array of canonical entity ids',
        'invalid-selection',
      ),
    };
  }
  const delta = record.delta;
  if (typeof delta !== 'object' || delta === null || Array.isArray(delta)) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/transform-degenerate',
        'delta',
        'transform delta must be an object with finite numeric u and v',
        'invalid-delta',
      ),
    };
  }
  const deltaRecord = delta as Record<string, unknown>;
  const u = deltaRecord.u;
  const v = deltaRecord.v;
  if (typeof u !== 'number' || typeof v !== 'number') {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/transform-degenerate',
        'delta',
        'transform delta u and v must be numbers',
        'invalid-delta',
      ),
    };
  }
  const tolerance = record.tolerance;
  if (tolerance !== undefined && typeof tolerance !== 'number') {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/transform-degenerate',
        'tolerance',
        'transform tolerance must be a finite positive number',
        'invalid-tolerance',
      ),
    };
  }
  return {
    ok: true,
    input: {
      entityIds: entityIds as readonly string[],
      delta: { u, v },
      ...(tolerance === undefined ? {} : { tolerance }),
    },
  };
}

interface SelectionResolutionOk {
  readonly ok: true;
  readonly entities: readonly SketchEntityV2[];
  readonly entityIds: readonly string[];
}

type SelectionResolution =
  | SelectionResolutionOk
  | { readonly ok: false; readonly issue: SketchV2TransformPlanIssue };

/**
 * 选择解析与 `part:"curve"` 准入：
 * - 空选择 / point+curve 混合 → `transform-invalid-selection`；
 * - 去重后立即超过 `SKETCH_EDIT_MAX_OPS_V2` → `too-many-ops`；
 * - point-only → `transform-unsupported`；
 * - 非 point 实体逐个做 origin/external/relation/class/kind 准入。
 */
function resolveSelection(
  design: SketchDesignV2Read,
  entityIds: readonly string[],
): SelectionResolution {
  const unique = new Set<string>();
  for (const entityId of entityIds) {
    if (typeof entityId !== 'string' || entityId.length === 0) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/transform-invalid-selection',
          'entityIds',
          'selected entity ids must be non-empty strings',
          'invalid-selection-id',
        ),
      };
    }
    unique.add(entityId);
  }
  if (unique.size === 0) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/transform-invalid-selection',
        'entityIds',
        'transform requires at least one selected curve',
        'empty-selection',
      ),
    };
  }
  if (unique.size > SKETCH_EDIT_MAX_OPS_V2) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/too-many-ops',
        'entityIds',
        `selection contains ${unique.size} entities, exceeding the batch cap ${SKETCH_EDIT_MAX_OPS_V2}`,
        'too-many-ops',
      ),
    };
  }

  const entitiesById = new Map(
    design.definition.entities.map((entity) => [String(entity.id), entity] as const),
  );
  const sortedIds = [...unique].sort(compareEntityIds);
  const entities: SketchEntityV2[] = [];
  for (const entityId of sortedIds) {
    const entity = entitiesById.get(entityId);
    if (entity === undefined) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/missing-entity',
          `entity:${entityId}`,
          `entity ${entityId} is not present in design ${String(design.sketchId)}`,
          'missing-entity',
        ),
      };
    }
    entities.push(entity);
  }

  const pointCount = entities.filter((entity) => entity.kind === 'point').length;
  if (pointCount === entities.length) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/transform-unsupported',
        `entity:${String(entities[0]!.id)}.kind`,
        'point-only selections cannot be transformed; select curves',
        'point-only-selection',
      ),
    };
  }
  if (pointCount > 0) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/transform-invalid-selection',
        'entityIds',
        'point and curve selections cannot be mixed in one transform batch',
        'mixed-point-curve-selection',
      ),
    };
  }

  for (const entity of entities) {
    const admitted = admitEntity(entity);
    if (admitted !== undefined) return { ok: false, issue: admitted };
  }
  return { ok: true, entities, entityIds: sortedIds };
}

/**
 * 选择准入结果（S4b Stage-1 产品接线用；不含 delta/几何计划）。
 * `ok:true` 返回已排序去重的 canonical entity id；失败时与规划器同一稳定
 * issue 且 `zeroWrite: true`（调用方不得发送任何写请求）。
 */
export type SketchV2TransformSelectionResult =
  | { readonly ok: true; readonly entityIds: readonly string[] }
  | {
      readonly ok: false;
      readonly issue: SketchV2TransformPlanIssue;
      readonly zeroWrite: true;
    };

/**
 * 纯选择准入（`resolveSelection` 的薄包装）：仅校验选中 id 是否可作为
 * Transform 源（origin/class/kind/external/relation/上限），不需要 delta，
 * 不发 RPC、不写 store。入口/预览用它在拖动开始前验证选择；规划器行为不变。
 */
export function resolveSketchV2TransformSelection(
  design: SketchDesignV2Read,
  entityIds: readonly string[],
): SketchV2TransformSelectionResult {
  if (!Array.isArray(entityIds)) {
    return {
      ok: false,
      zeroWrite: true,
      issue: issue(
        'web-sketch-v2-edit/transform-invalid-selection',
        'entityIds',
        'transform entityIds must be an array of canonical entity ids',
        'invalid-selection',
      ),
    };
  }
  const selection = resolveSelection(design, entityIds);
  return selection.ok
    ? { ok: true, entityIds: selection.entityIds }
    : { ok: false, zeroWrite: true, issue: selection.issue };
}

function admitEntity(entity: SketchEntityV2): SketchV2TransformPlanIssue | undefined {
  const entityId = String(entity.id);
  if (
    entity.externalRefId !== undefined
    || entity.origin === 'projected'
    || entity.origin === 'imported'
  ) {
    return issue(
      'web-sketch-v2-edit/external-reference',
      `entity:${entityId}.externalRefId`,
      'external/projected/imported sketch entities cannot be transformed',
      'external-reference',
    );
  }
  if (entity.origin === 'relation') {
    return issue(
      'web-sketch-v2-edit/relation-product-hidden',
      `entity:${entityId}.origin`,
      'relation-generated entities cannot be transformed',
      'relation-product',
    );
  }
  if (entity.origin !== 'user') {
    return issue(
      'web-sketch-v2-edit/transform-unsupported',
      `entity:${entityId}.origin`,
      `transform source must be a user-authored entity (origin=${entity.origin})`,
      'unsupported-origin',
    );
  }
  if (entity.class !== 'normal') {
    return issue(
      'web-sketch-v2-edit/transform-unsupported',
      `entity:${entityId}.class`,
      `transform supports only normal entities (class=${entity.class})`,
      'unsupported-class',
    );
  }
  if (!SUPPORTED_KINDS.has(entity.kind)) {
    return issue(
      'web-sketch-v2-edit/transform-unsupported',
      `entity:${entityId}.kind`,
      `transform supports line/circle/arc/fitSpline; got ${entity.kind}`,
      'unsupported-kind',
    );
  }
  return undefined;
}

// =============================================================================
// Delta / tolerance
// =============================================================================

function resolveTolerance(
  tolerance: number | undefined,
): { readonly ok: true; readonly tolerance: number } | { readonly ok: false; readonly issue: SketchV2TransformPlanIssue } {
  if (tolerance === undefined) return { ok: true, tolerance: DEFAULT_TOLERANCE };
  if (!Number.isFinite(tolerance) || !(tolerance > 0)) {
    return {
      ok: false,
      issue: issue(
        'web-sketch-v2-edit/transform-degenerate',
        'tolerance',
        'transform tolerance must be a finite positive value',
        'invalid-tolerance',
      ),
    };
  }
  return { ok: true, tolerance };
}

function validateDelta(
  delta: SketchV2TransformDelta,
  tolerance: number,
): SketchV2TransformPlanIssue | undefined {
  if (!Number.isFinite(delta.u) || !Number.isFinite(delta.v)) {
    return issue(
      'web-sketch-v2-edit/transform-degenerate',
      'delta',
      'transform delta must be finite',
      'non-finite-delta',
    );
  }
  const magnitude = Math.hypot(delta.u, delta.v);
  if (!Number.isFinite(magnitude) || magnitude <= tolerance) {
    return issue(
      'web-sketch-v2-edit/transform-degenerate',
      'delta',
      'transform delta is zero or within tolerance; refusing a silent no-op',
      'degenerate-delta',
    );
  }
  return undefined;
}

// =============================================================================
// Moved vertices (all structural vertices of a selected curve)
// =============================================================================

interface MovedVerticesResolution {
  readonly ok: true;
  readonly moved: readonly SketchV2MovedVertex[];
}

type MovedVerticesResult =
  | MovedVerticesResolution
  | { readonly ok: false; readonly issue: SketchV2TransformPlanIssue };

/**
 * 选中曲线的每个结构顶点（含其作为 co-owner 的共享顶点）从平移后几何派生
 * 新位置；派生失败 → `unmapped-role`（不猜坐标）。
 */
function collectMovedVertices(
  design: SketchDesignV2Read,
  entity: SketchEntityV2,
  translated: SketchEntityGeometry,
): MovedVerticesResult {
  const moved: SketchV2MovedVertex[] = [];
  const translatedEntity = withGeometry(entity, translated);
  for (const vertex of design.definition.vertices) {
    if (!sketchVertexOwnsEntity(vertex, entity.id)) continue;
    const role = sketchVertexRoleForEntity(vertex, entity.id);
    const position = role === undefined
      ? undefined
      : deriveRoleNominal(translatedEntity, role);
    if (position === undefined) {
      return {
        ok: false,
        issue: issue(
          'web-sketch-v2-edit/unmapped-role',
          `vertices.${String(vertex.id)}`,
          `cannot derive vertex ${String(vertex.id)} position for entity ${String(entity.id)}`,
          'unmapped-role',
        ),
      };
    }
    moved.push({ vertex, position });
  }
  return { ok: true, moved };
}

// =============================================================================
// Planner (pure; zero RPC / store / undo)
// =============================================================================

/**
 * Translation-only Transform 规划器（v1-equivalent 子集；非 1:1）。
 *
 * 成功步骤：仅 `updateEntity`，按 canonical entity id 升序；更新集 = 选中曲线
 * + 其共享顶点的所有 co-owner（同批 all-owner 展开）。失败返回稳定 issue +
 * `zeroWrite: true` 且不携带 plan（调用方零发送、零本地推进）。
 */
export function planSketchV2Transform(
  design: SketchDesignV2Read,
  input: SketchV2TransformInput,
): SketchV2TransformPlanResult {
  // 0) 运行时输入守卫：malformed raw input 不抛异常，稳定 zeroWrite 失败。
  const normalized = normalizeTransformInput(input);
  if (!normalized.ok) return { ok: false, zeroWrite: true, issue: normalized.issue };
  const safeInput = normalized.input;

  const selection = resolveSelection(design, safeInput.entityIds);
  if (!selection.ok) return { ok: false, zeroWrite: true, issue: selection.issue };

  const tolerance = resolveTolerance(safeInput.tolerance);
  if (!tolerance.ok) return { ok: false, zeroWrite: true, issue: tolerance.issue };
  const deltaIssue = validateDelta(safeInput.delta, tolerance.tolerance);
  if (deltaIssue !== undefined) return { ok: false, zeroWrite: true, issue: deltaIssue };

  // 1) 选中曲线整体平移（几何只改位置字段）。
  const selectedEntityIds = new Set(selection.entityIds);
  const translatedById = new Map<string, SketchEntityGeometry>();
  const geometries = new Map<string, SketchEntityGeometry>();
  for (const entity of selection.entities) {
    if (!isTransformableGeometry(entity.geometry)) {
      // 防御：admitEntity 已按 kind 拒收；此处保证类型收窄。
      return failure(
        'web-sketch-v2-edit/transform-unsupported',
        `entity:${String(entity.id)}.kind`,
        `transform supports line/circle/arc/fitSpline; got ${entity.geometry.kind}`,
        'unsupported-kind',
      );
    }
    const translated = translateGeometry(entity.geometry, safeInput.delta.u, safeInput.delta.v);
    if (!translated.ok) {
      return failure(
        'web-sketch-v2-edit/transform-degenerate',
        `entity:${String(entity.id)}.${translated.path}`,
        translated.message,
        translated.reason,
      );
    }
    const entityId = String(entity.id);
    translatedById.set(entityId, translated.geometry);
    geometries.set(entityId, translated.geometry);
  }

  // 2) 收集选中曲线的每个结构顶点（平移后位置），再对 co-owner 做两阶段展开：
  //    frame（center）先于 endpoint（start/end/fitPoint/point），避免同一 arc
  //    co-owner 的 center 与 endpoint 同时被共享时依赖选中实体处理顺序。
  const movedVertices: SketchV2MovedVertex[] = [];
  for (const entity of selection.entities) {
    const entityId = String(entity.id);
    const translated = translatedById.get(entityId);
    if (translated === undefined) continue;
    const moved = collectMovedVertices(design, entity, translated);
    if (!moved.ok) return { ok: false, zeroWrite: true, issue: moved.issue };
    movedVertices.push(...moved.moved);
  }

  for (const rolePhase of ['frame', 'endpoint'] as const) {
    for (const movedVertex of movedVertices) {
      const expanded = expandSketchV2SharedVertexOwners(
        design,
        geometries,
        movedVertex,
        selectedEntityIds,
        {
          rejectRelationOwners: true,
          allowedCoOwnerKinds: TRANSFORMABLE_CO_OWNER_KINDS,
          rolePhase,
        },
      );
      if (!expanded.ok) {
        return {
          ok: false,
          zeroWrite: true,
          issue: transformIssueFromShared(expanded.issue),
        };
      }
    }
  }

  // 3) 批次上限（展开后每个实体一条 updateEntity）。
  if (geometries.size > SKETCH_EDIT_MAX_OPS_V2) {
    return failure(
      'web-sketch-v2-edit/too-many-ops',
      'ops',
      `transform would update ${geometries.size} entities, exceeding the batch cap ${SKETCH_EDIT_MAX_OPS_V2}`,
      'too-many-ops',
    );
  }

  // 4) 共享顶点一致性预检（与 C2-W05 drag/trim 同一口径）。
  const validation = validateSketchV2SharedVertexMoves(design, geometries);
  if (!validation.ok) {
    return {
      ok: false,
      zeroWrite: true,
      issue: transformIssueFromShared(validation.issue),
    };
  }

  // 5) 确定性步骤：canonical entity id 升序；只有 updateEntity（无新身份）。
  const updatedEntityIds = [...geometries.keys()].sort(compareEntityIds);
  const steps: SketchV2EditPlanStep[] = updatedEntityIds.map((entityId) => ({
    kind: 'updateEntity',
    entityId,
    geometry: geometries.get(entityId)!,
  }));

  return {
    ok: true,
    plan: {
      steps,
      selectedEntityIds: selection.entityIds,
      updatedEntityIds,
      delta: { u: safeInput.delta.u, v: safeInput.delta.v },
    },
  };
}
