/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C3-W15 Web default-off v2 SketchOutput consumption（2026-12-09）。
 *
 * 边界（硬约束）：
 * - 产品路线固定（ADR-FT-08 / AIRR-FT08-S3，web v2-only）：
 *   `resolveSketchV2OutputUiMode()` / `currentSketchV2OutputUiMode()` 不带参数时
 *   恒为 `enforce`；`import.meta.env.VITE_SKETCH_V2_OUTPUT_UI` **不再读取**。
 *   显式 `raw` 参数仅供单元测试覆盖 off/enforce/非法值解析；非法值 fail-closed
 *   到 off 并给出稳定诊断 `web-sketch-v2-output/invalid-mode`。off = 不调用
 *   `getSketchDesign`/`getSketchV2Output`（该分支仅显式测试参数可达）。
 * - enforce 下只有 v2 草图走本模块（`getSketchDesign` 严格判定，不以 legacy
 *   `paramsVersion` 猜测）；`SketchOutput` 必须经 shared
 *   `parseSketchV2OutputReadResultV1` 严格解析。v2 output 不可用/非法时
 *   fail-closed：**不回退 legacy `getSketch`**、不伪造区域。
 * - 区域列表/边界只来自 output：`regions[].regionId/signature/loops/area` 与
 *   `curves/vertices/entities` 的 solved 采样。legacy `SketchRegionDto` 适配
 *   只用于既有预览组件（合成数字 id 仅存在于显示层，绝不进 params/写载荷）。
 * - 平面帧来自同一 v2 design read（`definition.plane.resolvedFrame`，严格有限/
 *   正交/右手校验）；平面非法 → 预览关闭，不退回 XY 缺省画错平面。
 * - regionRefs（v1.90 C3）、revolve axisRefV2、hole positionRefsV2 与 extrude
 *   upToVertex `endVertexRefV2`（恰一目标）由本模块生成精确载荷：身份只来自同一
 *   output 视图（canonical `lbid_`），显示层合成数字 id 绝不进 params；
 * - v1.90 C3 loft 有序 `sectionRefs`（行序 + 行内 output 序、≥2、同一草图多
 *   region 合法、`(sketchId, regionId)` 唯一、全 pin）与 sweep `profileRegionRefs`
 *   （恰 1）/`pathRefV2`（output line canonical entityId）同样只从严格 output
 *   视图生成；stored refs 回显在**当前** output 上逐项重验（stale → fail-closed）；
 * - 不改 FeatureOp/extrude/hole 契约；v2 edit 由对话框门控。
 */

import {
  buildFitSplineA1,
  FEATURE_HOLE_POSITION_REFS_MAX_V2,
  FEATURE_LOFT_SECTION_REFS_MAX_V2,
  parseExtrudeEndVertexRefV2,
  parseFeatureRegionRefsV2,
  parseHolePositionRefsV2,
  parseLoftSectionRefsV2,
  parseRevolveAxisRefV2,
  parseSketchV2OutputReadResultV1,
  parseSweepPathRefV2,
  RpcV2FieldError,
  sampleConic,
  sampleFitSplineA1,
  type ExtrudeVertexRefV2,
  type HolePositionRefV2,
  type PersistedRefScope,
  type RegionRefV2,
  type RevolveAxisRefV2,
  type SketchDesignV2Read,
  type SketchEntityDto,
  type SketchEntityKind,
  type SketchOutputCurve,
  type SketchOutputEntity,
  type SketchOutputRegion,
  type SketchOutputStateReason,
  type SketchOutputStateV1,
  type SketchOutputVertex,
  type SketchPlaneDto,
  type SketchPoint2,
  type SketchRegionDto,
  type SketchV2OutputReadReady,
  type SketchV2OutputUnavailableReason,
  type SweepPathRefV2,
} from '@luban-cad/shared';

/**
 * sketch-ir 的结构顶点角色（output.vertices 的精确类型）。shared barrel 还导出
 * identity 契约的同名 `SketchVertexRole`（无 `point` 等 design 角色且遮蔽
 * sketch-ir 类型），因此这里从 output 自身取类型，避免混用（既有先例：
 * `sketch-v2-delete-drag.ts` 的 `SketchIrVertexRole`）。
 */
type SketchIrVertexRole = SketchOutputVertex['role'];
import {
  parseSketchDesignReadV2,
  type SketchV2DesignReadOutcome,
} from './sketch-v2-readsurface.js';

// =============================================================================
// Flag
// =============================================================================

export type SketchV2OutputUiMode = 'off' | 'enforce';

/** 本切片 web 稳定码；shared `rpc-v2/*` 与 backend 设计码原样透出。 */
export type SketchV2OutputUiErrorCode =
  | 'web-sketch-v2-output/invalid-mode'
  | 'web-sketch-v2-output/design-read-failed'
  | 'web-sketch-v2-output/design-invalid'
  | 'web-sketch-v2-output/design-unavailable'
  | 'web-sketch-v2-output/output-read-failed'
  | 'web-sketch-v2-output/output-invalid'
  | 'web-sketch-v2-output/output-unavailable'
  | 'web-sketch-v2-output/pin-mismatch'
  | 'web-sketch-v2-output/invalid-plane'
  | 'web-sketch-v2-output/boundary-unavailable'
  | 'web-sketch-v2-output/edit-contract-gap'
  | 'web-sketch-v2-output/region-selection-invalid'
  | 'web-sketch-v2-output/axis-selection-invalid'
  | 'web-sketch-v2-output/hole-position-selection-invalid'
  | 'web-sketch-v2-output/end-vertex-selection-invalid'
  | 'web-sketch-v2-output/loft-section-selection-invalid'
  | 'web-sketch-v2-output/sweep-profile-selection-invalid'
  | 'web-sketch-v2-output/sweep-path-selection-invalid'
  | 'web-sketch-v2-output/stored-refs-invalid';

/** Locale-neutral 稳定诊断（UI 以 code/path/reason 呈现）。 */
export interface SketchV2OutputUiIssue {
  readonly code: string;
  readonly path: string;
  readonly message: string;
  readonly reason?: SketchV2OutputUnavailableReason;
}

export function formatSketchV2OutputUiIssue(issue: SketchV2OutputUiIssue): string {
  return `${issue.code} @ ${issue.path}`;
}

export interface SketchV2OutputUiModeResolution {
  /** 生效模式；非法值固定回落 off（fail-closed）。 */
  readonly mode: SketchV2OutputUiMode;
  /** 非法配置诊断；合法/缺省时 undefined。 */
  readonly issue?: SketchV2OutputUiIssue;
}

/**
 * 解析显式 `raw` 值。**产品调用方不传参** → 固定 `enforce`；env 不再读取。
 * 显式参数仅供单元测试覆盖解析：
 * - 缺省（不传参/undefined）→ enforce（固定的产品路线）；
 * - 空串 → off（显式测试输入；无诊断）；
 * - `off|enforce`（trim + 大小写不敏感，同既有 VITE_* 口径）→ 对应模式；
 * - 其它任何非空值 → off + `web-sketch-v2-output/invalid-mode`（绝不猜意图）。
 */
export function resolveSketchV2OutputUiMode(
  raw: string | undefined = 'enforce',
): SketchV2OutputUiModeResolution {
  const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (normalized === '') return { mode: 'off' };
  if (normalized === 'off' || normalized === 'enforce') return { mode: normalized };
  return {
    mode: 'off',
    issue: {
      code: 'web-sketch-v2-output/invalid-mode',
      path: 'VITE_SKETCH_V2_OUTPUT_UI',
      message: `invalid VITE_SKETCH_V2_OUTPUT_UI value "${raw.trim()}"; v2 output UI is disabled`,
    },
  };
}

/** 当前产品路由（固定 enforce；env 不再读取；测试请显式传 raw 调 resolver）。 */
export function currentSketchV2OutputUiMode(): SketchV2OutputUiModeResolution {
  return resolveSketchV2OutputUiMode();
}

// =============================================================================
// Strict RPC result parsing
// =============================================================================

export type SketchV2OutputReadOutcome =
  | { readonly kind: 'ready'; readonly result: SketchV2OutputReadReady }
  | {
    readonly kind: 'unavailable';
    readonly reason: SketchV2OutputUnavailableReason;
    readonly diagnostics: readonly unknown[];
    readonly issue: SketchV2OutputUiIssue;
  }
  | { readonly kind: 'invalid'; readonly issue: SketchV2OutputUiIssue };

function invalidIssue(code: string, path: string, message: string): SketchV2OutputUiIssue {
  return { code, path, message };
}

function issueFromRpcV2(error: RpcV2FieldError, fallbackPath: string): SketchV2OutputUiIssue {
  return {
    code: error.code,
    path: error.path === undefined || error.path === '' ? fallbackPath : error.path,
    message: error.message,
  };
}

/**
 * shared 严格解析的唯一 web 入口：`getSketchV2Output` 响应必须先经过这里。
 * ready 原样保留 shared 解析值；unavailable 保留 stable reason；结构非法 →
 * shared `rpc-v2/*` 稳定码（unknown key/ID/Region/loop/pins）。
 */
export function parseSketchV2OutputRead(
  raw: unknown,
  path = 'sketchV2Output',
): SketchV2OutputReadOutcome {
  try {
    const parsed = parseSketchV2OutputReadResultV1(raw, path);
    if (parsed.kind === 'unavailable') {
      return {
        kind: 'unavailable',
        reason: parsed.reason,
        diagnostics: parsed.diagnostics ?? [],
        issue: {
          code: 'web-sketch-v2-output/output-unavailable',
          path: `${path}.reason`,
          message: `sketch v2 output unavailable: ${parsed.reason}`,
          reason: parsed.reason,
        },
      };
    }
    return { kind: 'ready', result: parsed };
  } catch (error) {
    if (error instanceof RpcV2FieldError) {
      return {
        kind: 'invalid',
        issue: invalidIssue(error.code, error.path === undefined || error.path === '' ? path : error.path, error.message),
      };
    }
    throw error;
  }
}

export type SketchV2DesignProbeOutcome =
  | { readonly kind: 'v2'; readonly outcome: Extract<SketchV2DesignReadOutcome, { kind: 'ready' }> }
  | { readonly kind: 'legacy' }
  | { readonly kind: 'unavailable'; readonly issue: SketchV2OutputUiIssue; readonly code: string }
  | { readonly kind: 'invalid'; readonly issue: SketchV2OutputUiIssue };

/**
 * `getSketchDesign` 结果分派（enforce 下唯一 v2 判定依据）：
 * - ready → v2；
 * - `sketchElementId` 寻址 + `sketch/not-v2` / `sketch/migration-required` →
 *   legacy v1 行（W-16：只有元素 id 引导路径才可能是 legacy 行；走既有
 *   `getSketch` 路径）；
 * - canonical `sketchId` 寻址的 `sketch/not-v2` / `sketch/migration-required` →
 *   v2 身份已不可解析（已删除/不存在 v2 草图），fail-closed，绝不回退 legacy；
 * - 其它 unavailable/invalid → fail-closed（不回退 legacy、不伪造）。
 */
export function classifySketchV2DesignRead(
  raw: unknown,
  path = 'sketchDesign',
): SketchV2DesignProbeOutcome {
  const outcome = parseSketchDesignReadV2(raw, path);
  if (outcome.kind === 'ready') return { kind: 'v2', outcome };
  if (outcome.kind === 'invalid') {
    return {
      kind: 'invalid',
      issue: {
        code: 'web-sketch-v2-output/design-invalid',
        path: outcome.issue.path,
        message: `${outcome.issue.code} @ ${outcome.issue.path}`,
      },
    };
  }
  if (
    outcome.sketchElementId !== undefined
    && (outcome.code === 'sketch/not-v2' || outcome.code === 'sketch/migration-required')
  )
    return { kind: 'legacy' };
  return {
    kind: 'unavailable',
    issue: {
      code: 'web-sketch-v2-output/design-unavailable',
      path: outcome.issue.path,
      message: `${outcome.code} @ ${outcome.issue.path}`,
    },
    code: outcome.code,
  };
}

// =============================================================================
// View types
// =============================================================================

/**
 * v1.90 C3 v2 revolve：output line 实体的轴候选视图。身份永远是 canonical
 * `entityId`（`lbid_`）；判型/序号只用于下拉文案，绝不进入 params。
 */
export type SketchV2AxisLineKind = 'vertical' | 'horizontal' | 'slanted';

export interface SketchV2AxisLineView {
  readonly entityId: string;
  readonly kind: SketchV2AxisLineKind;
  /** 同类判型内的 1 基序号（下拉文案去重用；不是身份）。 */
  readonly ordinal: number;
  /**
   * 显示层合成数字 id（既有 `buildRevolvePreview` 预览适配）；只进入预览，
   * 绝不进入 params/写载荷。
   */
  readonly previewEntityId: number;
}

/**
 * v1.90 C3 hole：output 孔位候选。身份：`kind:"point"` = 该 point entity 的
 * canonical `entityId`；`kind:"vertex"` = entity-owned vertex 的 canonical
 * `vertexId`（`entityId` 为 owner）。solved 位置只来自 output。
 */
export interface SketchV2HolePositionView {
  /** 选择键（显示层 UI 状态）；不是写载荷身份。 */
  readonly key: string;
  readonly kind: 'point' | 'vertex';
  /** point：位置实体；vertex：拥有该顶点的实体。 */
  readonly entityId: string;
  readonly entityKind: SketchEntityKind;
  /** 同类实体的 1 基序号（只用于可读标签，不是身份）。 */
  readonly entityOrdinal: number;
  /** `kind:"vertex"` 的 canonical 顶点身份。 */
  readonly vertexId?: string;
  /** `kind:"vertex"` 的结构角色（来自 output；只做结构匹配）。 */
  readonly role?: SketchIrVertexRole;
  /** output solved 的草图局部坐标（仅显示/诊断；写载荷只带身份）。 */
  readonly position: SketchPoint2;
}

export interface SketchV2OutputRegionView {
  /** output.regions 数组下标（按 signature 排序；不是面积排名）。 */
  readonly regionIndex: number;
  readonly regionId: string;
  readonly signature: string;
  /** Derived net area (diagnostic only; never identity/order). */
  readonly area: number;
  readonly loops: readonly {
    readonly role: 'outer' | 'hole';
    readonly area: number;
    readonly edgeTokenCount: number;
  }[];
  /** 该区域全部环均可从 output 采样（否则预览/拾取关闭，但不伪造边界）。 */
  readonly boundaryAvailable: boolean;
}

export interface SketchV2OutputView {
  readonly sketchId: string;
  readonly sketchRevision: number;
  readonly designHash: string;
  readonly outputRevision: number;
  /**
   * output envelope 的 fully-pinned scope（shared 严格解析产物）。regionRefs
   * 载荷的唯一 scope 来源——不从 legacy params 或平面帧反推。
   */
  readonly scope: PersistedRefScope;
  /** v2 design 平面帧（严格校验）；undefined=非法/缺失（预览关闭）。 */
  readonly plane?: SketchPlaneDto;
  readonly regions: readonly SketchV2OutputRegionView[];
  /**
   * v1.90 C3 revolve：output 中的 line 实体（含 construction）按 output 实体序。
   * `entityId` 是唯一身份；退化（非有限/零长）线不列为候选（本地 fail-closed）。
   */
  readonly axisLines: readonly SketchV2AxisLineView[];
  /**
   * v1.90 C3 hole：output 孔位候选。point 实体（kind:"point"，取 solved
   * position）在前，其后是 entity-owned vertices（kind:"vertex"，如圆心/线端点）。
   * 只来自同一 output 视图；绝不用 legacy 数字 pointId/entityId 合成。
   */
  readonly holePositions: readonly SketchV2HolePositionView[];
  /**
   * 既有 `SketchRegionDto` 预览适配：边界来自 output 采样；`regionId/
   * signature/sketchRevision/paramsVersion:2` 为只读身份。合成数字 id 仅显示层。
   */
  readonly previewRegions: readonly SketchRegionDto[];
  /** 既有预览实体的显示层适配（合成数字 id；绝不进 params）。 */
  readonly previewEntities: readonly SketchEntityDto[];
  /**
   * revolve 预览专用的轴适配（construction/external 等无既有预览实体的 line）；
   * 合成数字 id 只交给 `buildRevolvePreview`，绝不进 params/写载荷。
   */
  readonly axisPreviewEntities: readonly SketchEntityDto[];
  readonly issues: readonly SketchV2OutputUiIssue[];
}

export type SketchV2OutputViewResult =
  | { readonly kind: 'ready'; readonly view: SketchV2OutputView }
  | { readonly kind: 'invalid'; readonly issue: SketchV2OutputUiIssue };

// =============================================================================
// Plane frame (strict) → SketchPlaneDto
// =============================================================================

interface Vector3Like { readonly x: number; readonly y: number; readonly z: number }

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isFinitePoint2(value: unknown): value is SketchPoint2 {
  if (typeof value !== 'object' || value === null) return false;
  const point = value as { x?: unknown; y?: unknown };
  return isFiniteNumber(point.x) && isFiniteNumber(point.y);
}

function vectorLength(v: Vector3Like): number {
  return Math.hypot(v.x, v.y, v.z);
}

function vectorDot(a: Vector3Like, b: Vector3Like): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function vectorCross(a: Vector3Like, b: Vector3Like): Vector3Like {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

/**
 * v2 design `resolvedFrame` → `SketchPlaneDto`（仅截取 origin/xAxis/normal；
 * yAxis 由既有 `sketchPlaneFrameFrom` 的右手系重建）。严格：有限、非零、正交、
 * right-handed；失败返回 undefined（调用方关闭预览，不退回 XY）。
 */
export function sketchPlaneDtoFromV2Frame(frame: unknown): SketchPlaneDto | undefined {
  if (typeof frame !== 'object' || frame === null) return undefined;
  const raw = frame as {
    origin?: Vector3Like;
    xAxis?: Vector3Like;
    yAxis?: Vector3Like;
    normal?: Vector3Like;
  };
  const { origin, xAxis, yAxis, normal } = raw;
  for (const vector of [origin, xAxis, yAxis, normal]) {
    if (typeof vector !== 'object' || vector === null
      || !isFiniteNumber(vector.x) || !isFiniteNumber(vector.y) || !isFiniteNumber(vector.z))
      return undefined;
  }
  const xLength = vectorLength(xAxis!);
  const yLength = vectorLength(yAxis!);
  const nLength = vectorLength(normal!);
  if (xLength <= 1e-9 || yLength <= 1e-9 || nLength <= 1e-9) return undefined;
  if (Math.abs(vectorDot(xAxis!, yAxis!)) > 1e-8 * xLength * yLength) return undefined;
  if (Math.abs(vectorDot(xAxis!, normal!)) > 1e-8 * xLength * nLength) return undefined;
  if (Math.abs(vectorDot(yAxis!, normal!)) > 1e-8 * yLength * nLength) return undefined;
  const handed = vectorCross(xAxis!, yAxis!);
  const tolerance = 1e-8 * xLength * yLength;
  if (Math.abs(handed.x - normal!.x) > tolerance
    || Math.abs(handed.y - normal!.y) > tolerance
    || Math.abs(handed.z - normal!.z) > tolerance)
    return undefined;
  return {
    origin: { x: origin!.x, y: origin!.y, z: origin!.z },
    normal: { x: normal!.x, y: normal!.y, z: normal!.z },
    xDir: { x: xAxis!.x, y: xAxis!.y, z: xAxis!.z },
  };
}

// =============================================================================
// Output geometry sampling (local 2D, from output only)
// =============================================================================

const CIRCLE_SEGMENTS = 64;
const ARC_MAX_SEGMENTS = 64;
const ARC_MIN_SEGMENTS = 8;
const BEZIER_SEGMENTS = 32;
const POINT_EPSILON = 1e-9;
// v2 轴判型（与 v1 classifyAxisLines 同款 1e-6 坐标纪律）；零长轴不产候选。
const AXIS_COORD_EPSILON = 1e-6;
const AXIS_MIN_LENGTH_SQUARED = 1e-18;

interface SampledEntity {
  readonly points: SketchPoint2[];
  readonly closed: boolean;
}

function sampleCircle(center: SketchPoint2, radius: number): SketchPoint2[] {
  const points: SketchPoint2[] = [];
  for (let index = 0; index <= CIRCLE_SEGMENTS; index++) {
    const angle = (Math.PI * 2 * index) / CIRCLE_SEGMENTS;
    points.push({
      x: center.x + radius * Math.cos(angle),
      y: center.y + radius * Math.sin(angle),
    });
  }
  return points;
}

function sampleArc(
  center: SketchPoint2,
  radius: number,
  startAngle: number,
  endAngle: number,
): SketchPoint2[] {
  const sweep = endAngle - startAngle;
  if (!Number.isFinite(sweep) || sweep === 0) return [];
  const count = Math.max(
    ARC_MIN_SEGMENTS,
    Math.min(ARC_MAX_SEGMENTS, Math.ceil((Math.abs(sweep) / (Math.PI * 2)) * CIRCLE_SEGMENTS)),
  );
  const points: SketchPoint2[] = [];
  for (let index = 0; index <= count; index++) {
    const angle = startAngle + sweep * (index / count);
    points.push({
      x: center.x + radius * Math.cos(angle),
      y: center.y + radius * Math.sin(angle),
    });
  }
  return points;
}

function sampleEllipse(
  center: SketchPoint2,
  majorRadius: number,
  minorRadius: number,
  rotation: number,
  startParameter: number,
  endParameter: number,
): SketchPoint2[] {
  const sweep = endParameter - startParameter;
  if (!Number.isFinite(sweep) || sweep === 0) return [];
  const count = Math.max(
    ARC_MIN_SEGMENTS,
    Math.min(ARC_MAX_SEGMENTS, Math.ceil((Math.abs(sweep) / (Math.PI * 2)) * CIRCLE_SEGMENTS)),
  );
  const cosRotation = Math.cos(rotation);
  const sinRotation = Math.sin(rotation);
  const points: SketchPoint2[] = [];
  for (let index = 0; index <= count; index++) {
    const parameter = startParameter + sweep * (index / count);
    const localX = majorRadius * Math.cos(parameter);
    const localY = minorRadius * Math.sin(parameter);
    points.push({
      x: center.x + localX * cosRotation - localY * sinRotation,
      y: center.y + localX * sinRotation + localY * cosRotation,
    });
  }
  return points;
}

function sampleBezier(controlPoints: readonly SketchPoint2[]): SketchPoint2[] {
  if (controlPoints.length < 2) return [];
  const points: SketchPoint2[] = [];
  for (let segment = 0; segment <= BEZIER_SEGMENTS; segment++) {
    const t = segment / BEZIER_SEGMENTS;
    let work = controlPoints.map((point) => ({ x: point.x, y: point.y }));
    for (let level = 1; level < controlPoints.length; level++) {
      const next: { x: number; y: number }[] = [];
      for (let index = 0; index + 1 < work.length; index++) {
        next.push({
          x: work[index]!.x + (work[index + 1]!.x - work[index]!.x) * t,
          y: work[index]!.y + (work[index + 1]!.y - work[index]!.y) * t,
        });
      }
      work = next;
    }
    const point = work[0];
    if (point !== undefined) points.push(point);
  }
  return points;
}

function sampleRegularPolygon(
  center: SketchPoint2,
  firstVertex: SketchPoint2,
  sides: number,
): SketchPoint2[] {
  if (!Number.isSafeInteger(sides) || sides < 3) return [];
  const radius = Math.hypot(firstVertex.x - center.x, firstVertex.y - center.y);
  if (!(radius > 0)) return [];
  const start = Math.atan2(firstVertex.y - center.y, firstVertex.x - center.x);
  const points: SketchPoint2[] = [];
  for (let index = 0; index <= sides; index++) {
    const angle = start + (Math.PI * 2 * index) / sides;
    points.push({
      x: center.x + radius * Math.cos(angle),
      y: center.y + radius * Math.sin(angle),
    });
  }
  return points;
}

function sampleRectangle(first: SketchPoint2, second: SketchPoint2): SketchPoint2[] {
  return [
    { x: first.x, y: first.y },
    { x: second.x, y: first.y },
    { x: second.x, y: second.y },
    { x: first.x, y: second.y },
    { x: first.x, y: first.y },
  ];
}

/**
 * `SketchOutputEntity.geometry`（solved 参数）→ 局部折线。只接受能从 output
 * 精确表达的 kind；text/image/external 不伪采样。
 */
function sampleOutputEntity(entity: SketchOutputEntity): SampledEntity | undefined {
  const geometry = entity.geometry;
  switch (geometry.kind) {
    case 'point':
      return isFinitePoint2(geometry.position)
        ? { points: [geometry.position], closed: false }
        : undefined;
    case 'line':
      if (!isFinitePoint2(geometry.start) || !isFinitePoint2(geometry.end)) return undefined;
      return { points: [geometry.start, geometry.end], closed: false };
    case 'circle':
      if (!isFinitePoint2(geometry.center) || !isFiniteNumber(geometry.radius) || geometry.radius <= 0)
        return undefined;
      return { points: sampleCircle(geometry.center, geometry.radius), closed: true };
    case 'arc': {
      if (!isFinitePoint2(geometry.center) || !isFiniteNumber(geometry.radius) || geometry.radius <= 0
        || !isFiniteNumber(geometry.startAngle) || !isFiniteNumber(geometry.endAngle))
        return undefined;
      const points = sampleArc(geometry.center, geometry.radius, geometry.startAngle, geometry.endAngle);
      return points.length >= 2 ? { points, closed: false } : undefined;
    }
    case 'ellipse': {
      if (!isFinitePoint2(geometry.center) || !isFiniteNumber(geometry.majorRadius)
        || !isFiniteNumber(geometry.minorRadius) || !isFiniteNumber(geometry.rotation))
        return undefined;
      const points = sampleEllipse(
        geometry.center, geometry.majorRadius, geometry.minorRadius, geometry.rotation, 0, Math.PI * 2,
      );
      return { points, closed: true };
    }
    case 'ellipticalArc': {
      if (!isFinitePoint2(geometry.center) || !isFiniteNumber(geometry.majorRadius)
        || !isFiniteNumber(geometry.minorRadius) || !isFiniteNumber(geometry.rotation)
        || !isFiniteNumber(geometry.startParameter) || !isFiniteNumber(geometry.endParameter))
        return undefined;
      const points = sampleEllipse(
        geometry.center, geometry.majorRadius, geometry.minorRadius, geometry.rotation,
        geometry.startParameter, geometry.endParameter,
      );
      return points.length >= 2 ? { points, closed: false } : undefined;
    }
    case 'bezier': {
      if (!Array.isArray(geometry.controlPoints) || !geometry.controlPoints.every(isFinitePoint2))
        return undefined;
      const points = sampleBezier(geometry.controlPoints);
      return points.length >= 2 ? { points, closed: false } : undefined;
    }
    case 'fitSpline': {
      const built = buildFitSplineA1(geometry);
      if (!built.ok) return undefined;
      const sampled = sampleFitSplineA1(built.value);
      if (!sampled.ok) return undefined;
      return {
        points: sampled.value.points.map((point) => ({ x: point.x, y: point.y })),
        closed: false,
      };
    }
    case 'regularPolygon': {
      if (!isFinitePoint2(geometry.center) || !isFinitePoint2(geometry.firstVertex)) return undefined;
      const points = sampleRegularPolygon(geometry.center, geometry.firstVertex, geometry.sides);
      return points.length >= 2 ? { points, closed: true } : undefined;
    }
    case 'rectangle': {
      if (!isFinitePoint2(geometry.firstCorner) || !isFinitePoint2(geometry.secondCorner))
        return undefined;
      return { points: sampleRectangle(geometry.firstCorner, geometry.secondCorner), closed: true };
    }
    case 'polyline': {
      if (!Array.isArray(geometry.points) || !geometry.points.every(isFinitePoint2))
        return undefined;
      const points = geometry.points.map((point) => ({ x: point.x, y: point.y }));
      if (points.length < 2) return undefined;
      if (geometry.closed) points.push({ x: points[0]!.x, y: points[0]!.y });
      return { points, closed: geometry.closed };
    }
    case 'conic': {
      const sampled = sampleConic({
        start: geometry.start,
        control: geometry.control,
        end: geometry.end,
        rho: geometry.rho,
      });
      if (!sampled.ok) return undefined;
      return { points: sampled.value.points.map((point) => ({ x: point.x, y: point.y })), closed: false };
    }
    default:
      return undefined;
  }
}

function pointDistanceSquared(a: SketchPoint2, b: SketchPoint2): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

function pointsCoincide(a: SketchPoint2, b: SketchPoint2): boolean {
  return pointDistanceSquared(a, b) <= POINT_EPSILON * POINT_EPSILON;
}

function nearestSampleIndex(points: readonly SketchPoint2[], target: SketchPoint2): number {
  let bestIndex = 0;
  let bestDistance = Number.POSITIVE_INFINITY;
  for (let index = 0; index < points.length; index++) {
    const distance = pointDistanceSquared(points[index]!, target);
    if (distance < bestDistance) {
      bestDistance = distance;
      bestIndex = index;
    }
  }
  return bestIndex;
}

function reversePoints(points: readonly SketchPoint2[]): SketchPoint2[] {
  return [...points].reverse();
}

/**
 * 单条 output curve（edge token）→ 局部折线。曲线覆盖 entity 的真子段时按
 * `curve.vertexIds` 端点在一份实体采样中裁剪（rectangle/polyline/regularPolygon
 * 的多 curve 实体）；closedSingle 曲线取整实体采样。
 */
function sampleOutputCurve(
  curve: SketchOutputCurve,
  entity: SketchOutputEntity,
  verticesById: ReadonlyMap<string, SketchOutputVertex>,
): SketchPoint2[] | undefined {
  const sampled = sampleOutputEntity(entity);
  if (sampled === undefined || sampled.points.length < 2) return undefined;
  const vertexPositions = curve.vertexIds
    .map((vertexId) => verticesById.get(vertexId)?.position)
    .filter((position): position is SketchPoint2 => isFinitePoint2(position));
  if (curve.closedSingle || vertexPositions.length < 2) {
    return sampled.closed ? sampled.points : vertexPositions.length >= 2 ? vertexPositions : sampled.points;
  }
  const start = vertexPositions[0]!;
  const end = vertexPositions[vertexPositions.length - 1]!;
  const points = sampled.points;
  const startIndex = nearestSampleIndex(points, start);
  const endIndex = nearestSampleIndex(points, end);
  let slice: SketchPoint2[];
  if (startIndex === endIndex) {
    slice = sampled.closed ? points : [start, end];
  } else if (startIndex < endIndex) {
    slice = points.slice(startIndex, endIndex + 1);
  } else if (sampled.closed) {
    const head = points.slice(startIndex);
    const tail = points.slice(1, endIndex + 1);
    slice = [...head, ...tail];
  } else {
    slice = points.slice(endIndex, startIndex + 1);
  }
  if (slice.length < 2) return undefined;
  if (!pointsCoincide(slice[0]!, start) && pointDistanceSquared(slice[slice.length - 1]!, start)
    < pointDistanceSquared(slice[0]!, start)) {
    slice = reversePoints(slice);
  }
  slice[0] = { x: start.x, y: start.y };
  slice[slice.length - 1] = { x: end.x, y: end.y };
  return slice;
}

function appendLoopPoints(accumulated: SketchPoint2[], segment: readonly SketchPoint2[]): void {
  for (const point of segment) {
    const last = accumulated[accumulated.length - 1];
    if (last !== undefined && pointsCoincide(last, point)) continue;
    accumulated.push({ x: point.x, y: point.y });
  }
}

function sampleOutputLoop(
  region: SketchOutputRegion,
  loopIndex: number,
  verticesById: ReadonlyMap<string, SketchOutputVertex>,
  entitiesById: ReadonlyMap<string, SketchOutputEntity>,
  curvesById: ReadonlyMap<string, SketchOutputCurve>,
): { points: SketchPoint2[] } | { issue: SketchV2OutputUiIssue } {
  const loop = region.loops[loopIndex]!;
  const accumulated: SketchPoint2[] = [];
  for (let tokenIndex = 0; tokenIndex < loop.edgeTokens.length; tokenIndex++) {
    const token = loop.edgeTokens[tokenIndex]!;
    const curve = curvesById.get(token.edgeId);
    if (curve === undefined || curve.entityId !== token.entityId) {
      return {
        issue: {
          code: 'web-sketch-v2-output/boundary-unavailable',
          path: `regions[${region.regionId}].loops[${loopIndex}].edgeTokens[${tokenIndex}]`,
          message: 'output curve is missing or belongs to a different entity',
        },
      };
    }
    const entity = entitiesById.get(token.entityId);
    if (entity === undefined) {
      return {
        issue: {
          code: 'web-sketch-v2-output/boundary-unavailable',
          path: `regions[${region.regionId}].loops[${loopIndex}].edgeTokens[${tokenIndex}]`,
          message: 'output entity is missing',
        },
      };
    }
    const segment = sampleOutputCurve(curve, entity, verticesById);
    if (segment === undefined || segment.length < 2) {
      return {
        issue: {
          code: 'web-sketch-v2-output/boundary-unavailable',
          path: `regions[${region.regionId}].loops[${loopIndex}].edgeTokens[${tokenIndex}]`,
          message: `output entity kind "${entity.kind}" cannot be sampled exactly`,
        },
      };
    }
    appendLoopPoints(accumulated, token.direction === -1 ? reversePoints(segment) : segment);
  }
  if (accumulated.length >= 2 && pointsCoincide(accumulated[0]!, accumulated[accumulated.length - 1]!))
    accumulated.pop();
  if (accumulated.length < 3) {
    return {
      issue: {
        code: 'web-sketch-v2-output/boundary-unavailable',
        path: `regions[${region.regionId}].loops[${loopIndex}]`,
        message: 'sampled loop has fewer than three distinct points',
      },
    };
  }
  return { points: accumulated };
}

function previewEntityForCurve(
  previewId: number,
  curve: SketchOutputCurve,
  entity: SketchOutputEntity,
  verticesById: ReadonlyMap<string, SketchOutputVertex>,
): SketchEntityDto | undefined {
  if (entity.externalRefId !== undefined || entity.class === 'construction') return undefined;
  const segment = sampleOutputCurve(curve, entity, verticesById);
  if (segment === undefined || segment.length < 2) return undefined;
  switch (entity.kind) {
    case 'line': {
      const start = segment[0]!;
      const end = segment[segment.length - 1]!;
      if (pointsCoincide(start, end)) return undefined;
      return { kind: 'line', id: previewId, p1: { x: start.x, y: start.y }, p2: { x: end.x, y: end.y } };
    }
    case 'circle':
      if (!curve.closedSingle) return undefined;
      return {
        kind: 'circle',
        id: previewId,
        center: { x: entity.geometry.center.x, y: entity.geometry.center.y },
        radius: entity.geometry.radius,
      };
    default:
      return undefined;
  }
}

// =============================================================================
// Builder
// =============================================================================

function previewRegionDto(
  region: SketchOutputRegion,
  sketchRevision: number,
  outerBoundary: readonly SketchPoint2[] | undefined,
  holeBoundaries: readonly (readonly SketchPoint2[])[] | undefined,
  outerEntityIds: readonly number[],
  holeEntityIds: readonly number[],
): SketchRegionDto {
  const dto: SketchRegionDto = {
    area: region.area,
    outerEntityIds: [...outerEntityIds],
    ...(holeEntityIds.length > 0 ? { holeEntityIds: [...holeEntityIds] } : {}),
    ...(outerBoundary === undefined
      ? {}
      : {
        outerBoundary: outerBoundary.map((point) => ({ x: point.x, y: point.y })),
        ...(holeBoundaries === undefined || holeBoundaries.length === 0
          ? {}
          : { holeBoundaries: holeBoundaries.map((loop) => loop.map((point) => ({ x: point.x, y: point.y }))) }),
      }),
    regionId: region.regionId,
    signature: region.signature,
    sketchRevision,
    paramsVersion: 2,
  };
  return dto;
}

/**
 * 严格 ready `SketchOutput` + 同一 v2 design read → 对话框消费视图。
 *
 * pins：design head（revision/designHash/sketchId）必须与 output envelope 一致；
 * 不一致 → `pin-mismatch` fail-closed。区域/边界只来自 output；plane 只来自
 * design `resolvedFrame`，平面非法时预览关闭（区域列表仍保留身份）。
 */
export function buildSketchV2OutputView(
  design: SketchDesignV2Read,
  ready: SketchV2OutputReadReady,
  path = 'sketchV2Output',
): SketchV2OutputViewResult {
  if (design.sketchId !== ready.sketchId
    || design.sketchRevision !== ready.sketchRevision
    || design.designHash !== ready.designHash) {
    return {
      kind: 'invalid',
      issue: {
        code: 'web-sketch-v2-output/pin-mismatch',
        path,
        message: 'v2 design head pins do not match the output envelope',
      },
    };
  }
  const output = ready.output;
  const issues: SketchV2OutputUiIssue[] = [];
  const plane = sketchPlaneDtoFromV2Frame(design.definition.plane.resolvedFrame);
  if (plane === undefined) {
    issues.push({
      code: 'web-sketch-v2-output/invalid-plane',
      path: 'definition.plane.resolvedFrame',
      message: 'v2 design plane frame is not finite/orthogonal/right-handed; preview is disabled',
    });
  }

  const entitiesById = new Map(output.entities.map((entity) => [entity.entityId, entity]));
  const verticesById = new Map(output.vertices.map((vertex) => [vertex.vertexId, vertex]));
  const curvesById = new Map(output.curves.map((curve) => [curve.curveId, curve]));

  const previewIdsByCurve = new Map<string, number>();
  output.curves.forEach((curve, index) => previewIdsByCurve.set(curve.curveId, index + 1));
  // entityId → 已产出的预览实体数字 id（显示层；用于 v2 轴预览复用）。
  const previewIdByEntity = new Map<string, number>();
  // entityId → 该实体首条 curve 的预览数字 id（即使该实体因 construction/
  // external 不产 profile 预览，也可安全用于轴预览适配——该 id 未被占用）。
  const curvePreviewIdByEntity = new Map<string, number>();
  output.curves.forEach((curve) => {
    if (curvePreviewIdByEntity.has(curve.entityId)) return;
    const previewId = previewIdsByCurve.get(curve.curveId);
    if (previewId !== undefined) curvePreviewIdByEntity.set(curve.entityId, previewId);
  });
  const previewEntities: SketchEntityDto[] = [];
  if (plane !== undefined) {
    output.curves.forEach((curve) => {
      const previewId = previewIdsByCurve.get(curve.curveId);
      const entity = entitiesById.get(curve.entityId);
      if (previewId === undefined || entity === undefined) return;
      const previewEntity = previewEntityForCurve(previewId, curve, entity, verticesById);
      if (previewEntity !== undefined) {
        previewEntities.push(previewEntity);
        if (!previewIdByEntity.has(curve.entityId)) previewIdByEntity.set(curve.entityId, previewId);
      }
    });
  }

  // v1.90 C3 revolve：v2 轴候选 = output 中的 line 实体（含 construction）。
  // 身份只用 canonical entityId；退化线（非有限/零长）不产候选（本地 fail-closed）。
  const axisLines: SketchV2AxisLineView[] = [];
  const axisPreviewEntities: SketchEntityDto[] = [];
  const axisCounters: Record<SketchV2AxisLineKind, number> = {
    vertical: 0,
    horizontal: 0,
    slanted: 0,
  };
  let axisExtraCounter = 0;
  for (const entity of output.entities) {
    if (entity.kind !== 'line') continue;
    const start = entity.geometry.start;
    const end = entity.geometry.end;
    if (!isFinitePoint2(start) || !isFinitePoint2(end)) continue;
    const dx = end.x - start.x;
    const dy = end.y - start.y;
    if (dx * dx + dy * dy <= AXIS_MIN_LENGTH_SQUARED) continue;
    const kind: SketchV2AxisLineKind = Math.abs(dx) <= AXIS_COORD_EPSILON
      ? 'vertical'
      : Math.abs(dy) <= AXIS_COORD_EPSILON
        ? 'horizontal'
        : 'slanted';
    axisCounters[kind] += 1;
    let previewEntityId = previewIdByEntity.get(entity.entityId);
    if (previewEntityId === undefined) {
      const curvePreviewId = curvePreviewIdByEntity.get(entity.entityId);
      if (curvePreviewId !== undefined) {
        previewEntityId = curvePreviewId;
      } else {
        axisExtraCounter += 1;
        previewEntityId = -axisExtraCounter;
      }
      axisPreviewEntities.push({
        kind: 'line',
        id: previewEntityId,
        p1: { x: start.x, y: start.y },
        p2: { x: end.x, y: end.y },
      });
    }
    axisLines.push({
      entityId: entity.entityId,
      kind,
      ordinal: axisCounters[kind],
      previewEntityId,
    });
  }

  // v1.90 C3 hole：孔位候选只来自 output solved 状态——
  //   - kind:"point" = point 实体自身的 solved position（每个 point 一条）；
  //   - kind:"vertex" = 其它实体拥有的稳定顶点（圆心/线端点等；point 实体的
  //     vertex 不再重复列为 vertex 候选——它与 kind:"point" 是同一位置实体）。
  // 身份只用 canonical entityId/vertexId；非有限坐标不产候选（不伪造）。
  const entityKindCounters = new Map<SketchEntityKind, number>();
  const entityOrdinalById = new Map<string, number>();
  for (const entity of output.entities) {
    const next = (entityKindCounters.get(entity.kind) ?? 0) + 1;
    entityKindCounters.set(entity.kind, next);
    entityOrdinalById.set(entity.entityId, next);
  }
  const holePositions: SketchV2HolePositionView[] = [];
  for (const entity of output.entities) {
    if (entity.kind !== 'point') continue;
    if (!isFinitePoint2(entity.geometry.position)) continue;
    holePositions.push({
      key: `point:${entity.entityId}`,
      kind: 'point',
      entityId: entity.entityId,
      entityKind: entity.kind,
      entityOrdinal: entityOrdinalById.get(entity.entityId) ?? 1,
      position: { x: entity.geometry.position.x, y: entity.geometry.position.y },
    });
  }
  for (const vertex of output.vertices) {
    if (!isFinitePoint2(vertex.position)) continue;
    const owner = entitiesById.get(vertex.entityId);
    if (owner === undefined || owner.kind === 'point') continue;
    holePositions.push({
      key: `vertex:${vertex.vertexId}`,
      kind: 'vertex',
      entityId: vertex.entityId,
      entityKind: owner.kind,
      entityOrdinal: entityOrdinalById.get(vertex.entityId) ?? 1,
      vertexId: vertex.vertexId,
      role: vertex.role,
      position: { x: vertex.position.x, y: vertex.position.y },
    });
  }

  const regionViews: SketchV2OutputRegionView[] = [];
  const previewRegions: SketchRegionDto[] = [];
  output.regions.forEach((region, regionIndex) => {
    const loops: { role: 'outer' | 'hole'; area: number; edgeTokenCount: number }[] = [];
    let boundaryAvailable = plane !== undefined;
    let outerBoundary: SketchPoint2[] | undefined;
    const holeBoundaries: SketchPoint2[][] = [];
    const outerEntityIds: number[] = [];
    const holeEntityIds: number[] = [];
    region.loops.forEach((loop, loopIndex) => {
      loops.push({ role: loop.role, area: loop.area, edgeTokenCount: loop.edgeTokens.length });
      if (!boundaryAvailable) return;
      const sampled = sampleOutputLoop(region, loopIndex, verticesById, entitiesById, curvesById);
      if ('issue' in sampled) {
        boundaryAvailable = false;
        issues.push(sampled.issue);
        return;
      }
      if (loop.role === 'outer') {
        outerBoundary = sampled.points;
      } else {
        holeBoundaries.push(sampled.points);
      }
      for (const token of loop.edgeTokens) {
        const previewId = previewIdsByCurve.get(token.edgeId);
        if (previewId === undefined) continue;
        if (loop.role === 'outer') outerEntityIds.push(previewId);
        else holeEntityIds.push(previewId);
      }
    });
    // 任一环失败 → 整个区域不产预览边界（不伪造/不丢孔）。
    const previewable = boundaryAvailable && outerBoundary !== undefined;
    if (!previewable && plane !== undefined) outerBoundary = undefined;
    regionViews.push({
      regionIndex,
      regionId: region.regionId,
      signature: region.signature,
      area: region.area,
      loops,
      boundaryAvailable: previewable,
    });
    previewRegions.push(previewRegionDto(
      region,
      output.sketchRevision,
      previewable ? outerBoundary : undefined,
      previewable ? holeBoundaries : undefined,
      previewable ? outerEntityIds : [],
      previewable ? holeEntityIds : [],
    ));
  });

  return {
    kind: 'ready',
    view: {
      sketchId: ready.sketchId,
      sketchRevision: ready.sketchRevision,
      designHash: ready.designHash,
      outputRevision: ready.outputRevision,
      scope: ready.output.scope,
      ...(plane === undefined ? {} : { plane }),
      regions: regionViews,
      axisLines,
      holePositions,
      previewRegions,
      previewEntities,
      axisPreviewEntities,
      issues,
    },
  };
}

/** 设计读面失败/不可用时构造稳定 issue（供对话框展示）。 */
export function sketchV2DesignIssue(
  code: SketchV2OutputUiErrorCode,
  path: string,
  message: string,
): SketchV2OutputUiIssue {
  return { code, path, message };
}

// =============================================================================
// v1.90 C3 regionRefs payload (web → FeatureOp)
// =============================================================================

export type SketchV2RegionRefsBuildResult =
  | { readonly kind: 'ready'; readonly regionRefs: readonly RegionRefV2[] }
  | { readonly kind: 'invalid'; readonly issue: SketchV2OutputUiIssue };

function regionSelectionIssue(path: string, message: string): SketchV2RegionRefsBuildResult {
  return {
    kind: 'invalid',
    issue: {
      code: 'web-sketch-v2-output/region-selection-invalid',
      path,
      message,
    },
  };
}

/** 单一 output 区域 + 同一 output 视图 pins → full-pin `RegionRefV2`。 */
function regionRefFromView(view: SketchV2OutputView, region: SketchV2OutputRegionView): RegionRefV2 {
  return {
    kind: 'region',
    refVersion: 2,
    scope: view.scope,
    sketchId: view.sketchId as RegionRefV2['sketchId'],
    regionId: region.regionId as RegionRefV2['regionId'],
    signature: region.signature,
    sketchRevision: view.sketchRevision,
    designHash: view.designHash,
    paramsVersion: 2,
  };
}

/**
 * 选中区域下标（output.regions 序）→ FeatureOp `regionRefs` 载荷。
 *
 * - 每个 ref 全 pin：output.scope（shared 严格解析的 fully-pinned scope）、
 *   output.sketchId/sketchRevision/designHash、regionId/signature、paramsVersion:2；
 * - 数组序 = output 区域序（稳定；不按点击序/面积/下标猜测）；
 * - 空选择/越界/重复下标（按集去重后为空）/未知区域 → 本地稳定拒绝
 *   `web-sketch-v2-output/region-selection-invalid`，绝不发 stale/伪造载荷；
 * - 不使用 legacy 数字下标或 v1 `SketchRegionDto` 身份。
 */
export function sketchV2RegionRefsFromView(
  view: SketchV2OutputView,
  selectedRegionIndices: readonly number[],
): SketchV2RegionRefsBuildResult {
  if (selectedRegionIndices.length === 0) {
    return regionSelectionIssue('selectedRegions', 'select at least one v2 output region');
  }
  const selected = new Set<number>();
  for (const index of selectedRegionIndices) {
    if (!Number.isSafeInteger(index) || index < 0 || index >= view.regions.length) {
      return regionSelectionIssue(
        `selectedRegions[${String(index)}]`,
        `region index ${String(index)} is outside the ${view.regions.length} stored output regions`,
      );
    }
    selected.add(index);
  }
  const picked = view.regions
    .filter((region) => selected.has(region.regionIndex))
    .sort((left, right) => left.regionIndex - right.regionIndex);
  if (picked.length === 0) {
    return regionSelectionIssue('selectedRegions', 'the v2 region selection resolved to no stored region');
  }
  const regionRefs: RegionRefV2[] = picked.map((region) => regionRefFromView(view, region));
  return { kind: 'ready', regionRefs };
}

// =============================================================================
// v1.90 C3 revolve axis payload (web → FeatureOp)
// =============================================================================

export type SketchV2AxisRefBuildResult =
  | { readonly kind: 'ready'; readonly axisRef: RevolveAxisRefV2 }
  | { readonly kind: 'invalid'; readonly issue: SketchV2OutputUiIssue };

function axisSelectionIssue(path: string, message: string): SketchV2AxisRefBuildResult {
  return {
    kind: 'invalid',
    issue: {
      code: 'web-sketch-v2-output/axis-selection-invalid',
      path,
      message,
    },
  };
}

/**
 * 选中 v2 轴线（canonical entityId）→ `RevolveParams.axisRefV2` 载荷。
 *
 * - `sketchId` 取自同一 output 视图的 canonical `lbid_` sketchId（绝不使用
 *   legacy 草图元素 id）；`entityId` 必须命中当前 output 的 line 候选；
 * - 未选/未知/legacy 数字 id/几何下标 → 本地稳定拒绝
 *   `web-sketch-v2-output/axis-selection-invalid`，绝无数字 id/下标回退；
 * - shared `parseRevolveAxisRefV2` 作为 ID 形状的唯一权威（canonical `lbid_`）。
 */
export function sketchV2AxisRefFromView(
  view: SketchV2OutputView,
  selectedEntityId: string | undefined,
): SketchV2AxisRefBuildResult {
  if (selectedEntityId === undefined || selectedEntityId === '') {
    return axisSelectionIssue('selectedAxis', 'select a stored v2 sketch line as the revolve axis');
  }
  const line = view.axisLines.find((candidate) => candidate.entityId === selectedEntityId);
  if (line === undefined) {
    return axisSelectionIssue(
      `selectedAxis[${selectedEntityId}]`,
      'the selected entity is not a stored v2 sketch line; numeric ids and geometry indices are not axis identity',
    );
  }
  try {
    const axisRef = parseRevolveAxisRefV2(
      { sketchId: view.sketchId, entityId: line.entityId },
      'axisRefV2',
    );
    return { kind: 'ready', axisRef };
  } catch (error) {
    if (error instanceof RpcV2FieldError) {
      return {
        kind: 'invalid',
        issue: {
          code: 'web-sketch-v2-output/axis-selection-invalid',
          path: error.path === undefined || error.path === '' ? 'axisRefV2' : error.path,
          message: error.message,
        },
      };
    }
    throw error;
  }
}

// =============================================================================
// v1.90 C3 hole positionRefs payload (web → FeatureOp)
// =============================================================================

export type SketchV2HolePositionRefsBuildResult =
  | { readonly kind: 'ready'; readonly positionRefsV2: readonly HolePositionRefV2[] }
  | { readonly kind: 'invalid'; readonly issue: SketchV2OutputUiIssue };

function holePositionSelectionIssue(path: string, message: string): SketchV2HolePositionRefsBuildResult {
  return {
    kind: 'invalid',
    issue: {
      code: 'web-sketch-v2-output/hole-position-selection-invalid',
      path,
      message,
    },
  };
}

function holePositionRefFromView(position: SketchV2HolePositionView, sketchId: string): HolePositionRefV2 {
  if (position.kind === 'point') {
    return {
      kind: 'point',
      sketchId: sketchId as HolePositionRefV2['sketchId'],
      entityId: position.entityId as HolePositionRefV2['entityId'],
    };
  }
  return {
    kind: 'vertex',
    sketchId: sketchId as HolePositionRefV2['sketchId'],
    entityId: position.entityId as HolePositionRefV2['entityId'],
    vertexId: position.vertexId as NonNullable<HolePositionRefV2['vertexId']>,
    ...(position.role === undefined ? {} : { role: position.role }),
  };
}

/**
 * 选中 output 孔位候选（view 选择键）→ `HoleParams.positionRefsV2` 载荷。
 *
 * - 数组序 = output 候选序（稳定；不按点击序）；
 * - 每个 ref 带同一 output 视图的 canonical `sketchId`；point 只带 `entityId`，
 *   vertex 带 `entityId` + canonical `vertexId` + output 结构 `role`；
 * - 客户端防御（非权威）：非空、上限 256、位置身份唯一、同一 sketchId——最终
 *   以 shared `parseHolePositionRefsV2` 为唯一形状权威（unknown/数字 id 拒收）；
 * - 空选择/未知键/数字 id/超上限 → 本地稳定拒绝
 *   `web-sketch-v2-output/hole-position-selection-invalid`，绝不发伪造载荷。
 */
export function sketchV2HolePositionRefsFromView(
  view: SketchV2OutputView,
  selectedKeys: ReadonlySet<string>,
): SketchV2HolePositionRefsBuildResult {
  if (selectedKeys.size === 0) {
    return holePositionSelectionIssue('selectedHolePositions', 'select at least one v2 output hole position');
  }
  if (selectedKeys.size > FEATURE_HOLE_POSITION_REFS_MAX_V2) {
    return holePositionSelectionIssue(
      'selectedHolePositions',
      `select at most ${FEATURE_HOLE_POSITION_REFS_MAX_V2} v2 hole positions`,
    );
  }
  const byKey = new Map(view.holePositions.map((position) => [position.key, position]));
  for (const key of selectedKeys) {
    if (!byKey.has(key)) {
      return holePositionSelectionIssue(
        `selectedHolePositions[${key}]`,
        'the selected hole position is not in the stored v2 output; legacy numeric ids are not position identity',
      );
    }
  }
  const picked = view.holePositions.filter((position) => selectedKeys.has(position.key));
  if (picked.length === 0) {
    return holePositionSelectionIssue('selectedHolePositions', 'the v2 hole position selection resolved to no stored output position');
  }
  try {
    const positionRefsV2 = parseHolePositionRefsV2(
      picked.map((position) => holePositionRefFromView(position, view.sketchId)),
      'positionRefsV2',
    );
    return { kind: 'ready', positionRefsV2 };
  } catch (error) {
    if (error instanceof RpcV2FieldError) {
      return {
        kind: 'invalid',
        issue: {
          code: 'web-sketch-v2-output/hole-position-selection-invalid',
          path: error.path === undefined || error.path === '' ? 'positionRefsV2' : error.path,
          message: error.message,
        },
      };
    }
    throw error;
  }
}

export type SketchV2HoleStoredRefsMatchResult =
  | { readonly kind: 'ready'; readonly selectedKeys: readonly string[] }
  | { readonly kind: 'invalid'; readonly issue: SketchV2OutputUiIssue };

function vertexRolesEqual(left: SketchIrVertexRole, right: SketchIrVertexRole): boolean {
  if (typeof left === 'string' || typeof right === 'string') return left === right;
  return JSON.stringify(left) === JSON.stringify(right);
}

/**
 * 已落库 `positionRefsV2`（编辑回显）→ 当前 output 的候选选择键。
 *
 * - 结构引用只在**当前**严格 output 上解析：ref 的 canonical `sketchId` 必须等于
 *   output sketchId；point 按 `entityId` 命中 point 候选；vertex 按 `vertexId`
 *   命中且 owner `entityId`/可选 `role` 必须一致；
 * - 任一 ref 落在当前 output 之外/身份矛盾 → `hole-position-selection-invalid`
 *   fail-closed（不提供非法编辑、不静默丢弃、不回退 legacy pointIds）；
 * - 返回键按 output 候选序（与提交载荷序一致）。
 */
export function sketchV2HoleSelectedKeysFromStoredRefs(
  view: SketchV2OutputView,
  refs: readonly HolePositionRefV2[],
  path = 'positionRefsV2',
): SketchV2HoleStoredRefsMatchResult {
  const selected = new Set<string>();
  for (let index = 0; index < refs.length; index++) {
    const ref = refs[index]!;
    const refPath = `${path}[${index}]`;
    if (ref.sketchId !== view.sketchId) {
      return {
        kind: 'invalid',
        issue: {
          code: 'web-sketch-v2-output/hole-position-selection-invalid',
          path: `${refPath}.sketchId`,
          message: 'stored hole position ref targets a different sketch than the current v2 output',
        },
      };
    }
    const candidate = ref.kind === 'point'
      ? view.holePositions.find((position) => position.kind === 'point' && position.entityId === ref.entityId)
      : view.holePositions.find((position) => position.kind === 'vertex' && position.vertexId === ref.vertexId);
    if (candidate === undefined) {
      return {
        kind: 'invalid',
        issue: {
          code: 'web-sketch-v2-output/hole-position-selection-invalid',
          path: refPath,
          message: 'stored hole position is not present in the current v2 output; re-select hole positions',
        },
      };
    }
    if (ref.kind === 'vertex') {
      if (candidate.entityId !== ref.entityId) {
        return {
          kind: 'invalid',
          issue: {
            code: 'web-sketch-v2-output/hole-position-selection-invalid',
            path: `${refPath}.entityId`,
            message: 'stored vertex ref names an entity that does not own the vertex in the current v2 output',
          },
        };
      }
      if (ref.role !== undefined && (candidate.role === undefined || !vertexRolesEqual(ref.role, candidate.role))) {
        return {
          kind: 'invalid',
          issue: {
            code: 'web-sketch-v2-output/hole-position-selection-invalid',
            path: `${refPath}.role`,
            message: 'stored vertex role no longer matches the current v2 output',
          },
        };
      }
    }
    selected.add(candidate.key);
  }
  const ordered = view.holePositions
    .filter((position) => selected.has(position.key))
    .map((position) => position.key);
  if (ordered.length === 0) {
    return {
      kind: 'invalid',
      issue: {
        code: 'web-sketch-v2-output/hole-position-selection-invalid',
        path,
        message: 'stored hole position refs resolved to no current v2 output position',
      },
    };
  }
  return { kind: 'ready', selectedKeys: ordered };
}

// =============================================================================
// v1.90 C3 extrude upToVertex endVertexRefV2 (web → FeatureOp)
// =============================================================================

/**
 * v2 目标顶点候选 = 同一严格 output 的位置候选集（point 实体 solved 位置在前，
 * 其后是 entity-owned vertex；point 实体自己的 vertex 不重复）。与 hole
 * `positionRefsV2` 同一候选来源/身份规则：canonical `entityId`/`vertexId` +
 * output 结构 `role`，**绝不**使用 legacy 数字 id 或几何下标合成目标。
 */
export function sketchV2EndVertexTargets(
  view: SketchV2OutputView,
): readonly SketchV2HolePositionView[] {
  return view.holePositions;
}

export type SketchV2EndVertexRefV2BuildResult =
  | { readonly kind: 'ready'; readonly endVertexRefV2: ExtrudeVertexRefV2 }
  | { readonly kind: 'invalid'; readonly issue: SketchV2OutputUiIssue };

function endVertexSelectionIssue(path: string, message: string): SketchV2EndVertexRefV2BuildResult {
  return {
    kind: 'invalid',
    issue: {
      code: 'web-sketch-v2-output/end-vertex-selection-invalid',
      path,
      message,
    },
  };
}

/**
 * 选中一个 v2 output 目标（`view.holePositions` 选择键）→ 恰一
 * `ExtrudeParams.endVertexRefV2`。shared `parseExtrudeEndVertexRefV2` 是唯一
 * 形状权威：`kind:"point"` 只带 `sketchId`/`entityId`（不带 vertexId/role），
 * `kind:"vertex"` 带 canonical `vertexId` + output 结构 `role`。
 *
 * 空选择/未知选择键/数字 id/下标 → 本地稳定拒绝
 * `web-sketch-v2-output/end-vertex-selection-invalid`，绝不发伪造载荷。
 */
export function sketchV2EndVertexRefV2FromView(
  view: SketchV2OutputView,
  selectedKey: string | undefined,
  path = 'endVertexRefV2',
): SketchV2EndVertexRefV2BuildResult {
  if (selectedKey === undefined || selectedKey === '') {
    return endVertexSelectionIssue(
      'endVertexKey',
      'select exactly one stored v2 output point or vertex as the upToVertex target',
    );
  }
  const target = view.holePositions.find((position) => position.key === selectedKey);
  if (target === undefined) {
    return endVertexSelectionIssue(
      `endVertexKey[${selectedKey}]`,
      'the selected target is not a position in the current v2 output; legacy numeric ids and geometry indices are not vertex identity',
    );
  }
  if (target.kind === 'vertex' && target.vertexId === undefined) {
    return endVertexSelectionIssue(path, 'the stored output vertex has no canonical vertexId');
  }
  try {
    const endVertexRefV2 = parseExtrudeEndVertexRefV2(
      target.kind === 'point'
        ? { kind: 'point', sketchId: view.sketchId, entityId: target.entityId }
        : {
          kind: 'vertex',
          sketchId: view.sketchId,
          entityId: target.entityId,
          vertexId: target.vertexId,
          ...(target.role === undefined ? {} : { role: target.role }),
        },
      path,
    );
    return { kind: 'ready', endVertexRefV2 };
  } catch (error) {
    return {
      kind: 'invalid',
      issue: sharedParserIssue('web-sketch-v2-output/end-vertex-selection-invalid', error, path),
    };
  }
}

export type SketchV2EndVertexStoredRefMatchResult =
  | { readonly kind: 'ready'; readonly selectedKey: string }
  | { readonly kind: 'invalid'; readonly issue: SketchV2OutputUiIssue };

/**
 * 已落库 `endVertexRefV2`（编辑回显）→ 当前 output 的候选选择键。
 *
 * - 结构引用只在**当前**严格 output 上解析：ref 的 canonical `sketchId` 必须等于
 *   output sketchId；point 按 `entityId` 命中 point 候选；vertex 按 `vertexId`
 *   命中且 owner `entityId`/可选 `role` 必须一致；
 * - 任一不符（stale/身份矛盾）→ `end-vertex-selection-invalid` fail-closed
 *   （不提供非法编辑、不静默改成数字 id/其它顶点）。
 */
export function sketchV2EndVertexSelectedKeyFromStoredRef(
  view: SketchV2OutputView,
  ref: ExtrudeVertexRefV2,
  path = 'params.endVertexRefV2',
): SketchV2EndVertexStoredRefMatchResult {
  if (String(ref.sketchId) !== view.sketchId) {
    return {
      kind: 'invalid',
      issue: {
        code: 'web-sketch-v2-output/end-vertex-selection-invalid',
        path: `${path}.sketchId`,
        message: 'stored upToVertex target ref targets a different sketch than the current v2 output',
      },
    };
  }
  const candidate = ref.kind === 'point'
    ? view.holePositions.find(
      (position) => position.kind === 'point' && position.entityId === String(ref.entityId),
    )
    : view.holePositions.find(
      (position) => position.kind === 'vertex' && position.vertexId === String(ref.vertexId),
    );
  if (candidate === undefined) {
    return {
      kind: 'invalid',
      issue: {
        code: 'web-sketch-v2-output/end-vertex-selection-invalid',
        path,
        message: 'stored upToVertex target is not present in the current v2 output; re-select the target vertex',
      },
    };
  }
  if (ref.kind === 'vertex') {
    if (candidate.entityId !== String(ref.entityId)) {
      return {
        kind: 'invalid',
        issue: {
          code: 'web-sketch-v2-output/end-vertex-selection-invalid',
          path: `${path}.entityId`,
          message: 'stored vertex ref names an entity that does not own the vertex in the current v2 output',
        },
      };
    }
    if (ref.role !== undefined && (candidate.role === undefined || !vertexRolesEqual(ref.role, candidate.role))) {
      return {
        kind: 'invalid',
        issue: {
          code: 'web-sketch-v2-output/end-vertex-selection-invalid',
          path: `${path}.role`,
          message: 'stored vertex role no longer matches the current v2 output',
        },
      };
    }
  }
  return { kind: 'ready', selectedKey: candidate.key };
}

// =============================================================================
// v1.90 C3 loft ordered sectionRefs (web → FeatureOp)
// =============================================================================

/**
 * 一个 UI 截面行的选择：该行草图的严格 output 视图 + 选中的 output 区域下标。
 * 行序 = UI 截面顺序；行内区域按 output 序展开——两者合成有序 `sectionRefs`。
 */
export interface SketchV2LoftSectionSelection {
  readonly view: SketchV2OutputView;
  readonly selectedRegionIndices: readonly number[];
}

export type SketchV2LoftSectionRefsBuildResult =
  | { readonly kind: 'ready'; readonly sectionRefs: readonly RegionRefV2[] }
  | { readonly kind: 'invalid'; readonly issue: SketchV2OutputUiIssue };

function loftSectionSelectionIssue(path: string, message: string): SketchV2LoftSectionRefsBuildResult {
  return {
    kind: 'invalid',
    issue: {
      code: 'web-sketch-v2-output/loft-section-selection-invalid',
      path,
      message,
    },
  };
}

function sharedParserIssue(
  code: SketchV2OutputUiErrorCode,
  error: unknown,
  fallbackPath: string,
): SketchV2OutputUiIssue {
  if (error instanceof RpcV2FieldError) {
    return {
      code,
      path: error.path === undefined || error.path === '' ? fallbackPath : error.path,
      message: error.message,
    };
  }
  throw error;
}

/**
 * 有序截面选择（行序 → 行内 output 区域序）→ `LoftParams.sectionRefs` 载荷。
 *
 * - 每个截面行必须贡献至少一个区域；总截面数 ≥2、≤256；
 * - 每个 ref 全 pin（scope/sketchId/regionId/signature/sketchRevision/
 *   designHash/paramsVersion:2）；
 * - `(sketchId, regionId)` 唯一（同一草图多区域合法，同一区域不得重复）；
 * - 最终形状以 shared `parseLoftSectionRefsV2` 为唯一权威（同 scope/稀疏/
 *   unknown-key 等）；
 * - 空行/越界/重复/混合 scope → 本地稳定拒绝
 *   `web-sketch-v2-output/loft-section-selection-invalid`，绝不发伪造载荷。
 */
export function sketchV2LoftSectionRefsFromViews(
  sections: readonly SketchV2LoftSectionSelection[],
  path = 'sectionRefs',
): SketchV2LoftSectionRefsBuildResult {
  if (sections.length === 0) {
    return loftSectionSelectionIssue(path, 'select at least 2 ordered v2 loft sections');
  }
  const refs: RegionRefV2[] = [];
  const identities = new Set<string>();
  for (let sectionIndex = 0; sectionIndex < sections.length; sectionIndex++) {
    const section = sections[sectionIndex]!;
    const sectionPath = `${path}[section:${section.view.sketchId}]`;
    if (section.selectedRegionIndices.length === 0) {
      return loftSectionSelectionIssue(
        sectionPath,
        'each v2 loft section must select at least one stored output region',
      );
    }
    const selected = new Set<number>();
    for (const index of section.selectedRegionIndices) {
      if (!Number.isSafeInteger(index) || index < 0 || index >= section.view.regions.length) {
        return loftSectionSelectionIssue(
          `${sectionPath}.selectedRegions[${String(index)}]`,
          `region index ${String(index)} is outside the ${section.view.regions.length} stored output regions`,
        );
      }
      selected.add(index);
    }
    const ordered = section.view.regions
      .filter((region) => selected.has(region.regionIndex))
      .sort((left, right) => left.regionIndex - right.regionIndex);
    if (ordered.length === 0) {
      return loftSectionSelectionIssue(sectionPath, 'the v2 section selection resolved to no stored region');
    }
    for (const region of ordered) {
      const identity = `${section.view.sketchId}|${region.regionId}`;
      if (identities.has(identity)) {
        return loftSectionSelectionIssue(
          `${sectionPath}.regionId`,
          `duplicate (sketchId, regionId) ${identity} across loft sections (one region cannot be two sections)`,
        );
      }
      identities.add(identity);
      refs.push(regionRefFromView(section.view, region));
    }
  }
  if (refs.length < 2) {
    return loftSectionSelectionIssue(
      path,
      'a v2 loft needs at least 2 ordered sections (select regions in at least 2 section rows or multiple regions in one row plus another section)',
    );
  }
  if (refs.length > FEATURE_LOFT_SECTION_REFS_MAX_V2) {
    return loftSectionSelectionIssue(
      path,
      `a v2 loft accepts at most ${FEATURE_LOFT_SECTION_REFS_MAX_V2} ordered sections`,
    );
  }
  try {
    return { kind: 'ready', sectionRefs: parseLoftSectionRefsV2(refs, path) };
  } catch (error) {
    return {
      kind: 'invalid',
      issue: sharedParserIssue('web-sketch-v2-output/loft-section-selection-invalid', error, path),
    };
  }
}

// =============================================================================
// v1.90 C3 sweep profileRegionRefs / pathRefV2 (web → FeatureOp)
// =============================================================================

export type SketchV2SweepProfileRegionRefsBuildResult =
  | { readonly kind: 'ready'; readonly profileRegionRefs: readonly RegionRefV2[] }
  | { readonly kind: 'invalid'; readonly issue: SketchV2OutputUiIssue };

function sweepProfileSelectionIssue(path: string, message: string): SketchV2SweepProfileRegionRefsBuildResult {
  return {
    kind: 'invalid',
    issue: {
      code: 'web-sketch-v2-output/sweep-profile-selection-invalid',
      path,
      message,
    },
  };
}

/**
 * 选中 v2 轮廓 output 区域（恰 1 个）→ `SweepParams.profileRegionRefs` 载荷。
 *
 * - v2 轮廓不再默认最大面域：未选/越界/未知下标 → 本地稳定拒绝
 *   `web-sketch-v2-output/sweep-profile-selection-invalid`；
 * - 单一 full-pin `RegionRefV2`，形状以 shared `parseFeatureRegionRefsV2`
 *   校验（全 pin/同 scope/唯一）；legacy `profileSketchId` 由调用方按同一
 *   草图行携带（共享 validator 要求）。
 */
export function sketchV2SweepProfileRegionRefsFromView(
  view: SketchV2OutputView,
  selectedRegionIndex: number | undefined,
  path = 'profileRegionRefs',
): SketchV2SweepProfileRegionRefsBuildResult {
  if (selectedRegionIndex === undefined) {
    return sweepProfileSelectionIssue(path, 'select exactly one stored v2 output region as the sweep profile');
  }
  if (!Number.isSafeInteger(selectedRegionIndex)
    || selectedRegionIndex < 0
    || selectedRegionIndex >= view.regions.length) {
    return sweepProfileSelectionIssue(
      `${path}[${String(selectedRegionIndex)}]`,
      `region index ${String(selectedRegionIndex)} is outside the ${view.regions.length} stored output regions`,
    );
  }
  const region = view.regions.find((candidate) => candidate.regionIndex === selectedRegionIndex);
  if (region === undefined) {
    return sweepProfileSelectionIssue(path, 'the selected v2 profile region is not in the stored output');
  }
  const ref = regionRefFromView(view, region);
  try {
    const parsed = parseFeatureRegionRefsV2([ref], path);
    if (parsed.length !== 1) {
      return sweepProfileSelectionIssue(path, 'sweep profileRegionRefs must contain exactly 1 region');
    }
    return { kind: 'ready', profileRegionRefs: parsed };
  } catch (error) {
    return {
      kind: 'invalid',
      issue: sharedParserIssue('web-sketch-v2-output/sweep-profile-selection-invalid', error, path),
    };
  }
}

export type SketchV2SweepPathRefBuildResult =
  | { readonly kind: 'ready'; readonly pathRef: SweepPathRefV2 }
  | { readonly kind: 'invalid'; readonly issue: SketchV2OutputUiIssue };

function sweepPathSelectionIssue(path: string, message: string): SketchV2SweepPathRefBuildResult {
  return {
    kind: 'invalid',
    issue: {
      code: 'web-sketch-v2-output/sweep-path-selection-invalid',
      path,
      message,
    },
  };
}

/**
 * 选中 v2 路径 output line（canonical entityId）→ `SweepParams.pathRefV2`。
 *
 * - 候选只来自同一严格 output 的 line 实体列表（与 revolve 轴共用
 *   `axisLines`；construction line 属于合法 line）；身份是 entityId，数字
 *   id/几何下标绝不回退；
 * - 未选/未知 → 本地稳定拒绝
 *   `web-sketch-v2-output/sweep-path-selection-invalid`；
 * - 形状以 shared `parseSweepPathRefV2` 为唯一权威（canonical `lbid_`、
 *   unknown-key 拒收）；legacy `pathSketchId` 由调用方按同一草图行携带。
 */
export function sketchV2SweepPathRefFromView(
  view: SketchV2OutputView,
  selectedEntityId: string | undefined,
  path = 'pathRefV2',
): SketchV2SweepPathRefBuildResult {
  if (selectedEntityId === undefined || selectedEntityId === '') {
    return sweepPathSelectionIssue(path, 'select exactly one stored v2 output line as the sweep path');
  }
  const line = view.axisLines.find((candidate) => candidate.entityId === selectedEntityId);
  if (line === undefined) {
    return sweepPathSelectionIssue(
      `${path}[${selectedEntityId}]`,
      'the selected entity is not a stored v2 output line; numeric ids and geometry indices are not path identity',
    );
  }
  try {
    return {
      kind: 'ready',
      pathRef: parseSweepPathRefV2({ sketchId: view.sketchId, entityId: line.entityId }, path),
    };
  } catch (error) {
    return {
      kind: 'invalid',
      issue: sharedParserIssue('web-sketch-v2-output/sweep-path-selection-invalid', error, path),
    };
  }
}

// =============================================================================
// v1.90 C3 stored refs echo (edit read-only; fail-closed on stale)
// =============================================================================

function jsonValuesEqual(left: unknown, right: unknown): boolean {
  if (left === right) return true;
  if (typeof left !== typeof right) return false;
  if (typeof left !== 'object' || left === null || right === null) return false;
  if (Array.isArray(left) || Array.isArray(right)) {
    if (!Array.isArray(left) || !Array.isArray(right) || left.length !== right.length) return false;
    for (let index = 0; index < left.length; index++) {
      if (!jsonValuesEqual(left[index], right[index])) return false;
    }
    return true;
  }
  const leftRecord = left as Record<string, unknown>;
  const rightRecord = right as Record<string, unknown>;
  const textKeys = (record: Record<string, unknown>): string[] =>
    Object.keys(record).filter((key) => record[key] !== undefined).sort();
  const leftKeys = textKeys(leftRecord);
  const rightKeys = textKeys(rightRecord);
  if (leftKeys.length !== rightKeys.length) return false;
  for (let index = 0; index < leftKeys.length; index++) {
    if (leftKeys[index] !== rightKeys[index]) return false;
    if (!jsonValuesEqual(leftRecord[leftKeys[index]!], rightRecord[rightKeys[index]!])) return false;
  }
  return true;
}

function storedRefsIssue(path: string, message: string): {
  kind: 'invalid';
  issue: SketchV2OutputUiIssue;
} {
  return {
    kind: 'invalid',
    issue: {
      code: 'web-sketch-v2-output/stored-refs-invalid',
      path,
      message,
    },
  };
}

export interface SketchV2StoredLoftSection {
  readonly view: SketchV2OutputView;
  readonly regionIndex: number;
  readonly regionId: string;
}

export type SketchV2StoredLoftSectionsMatchResult =
  | { readonly kind: 'ready'; readonly sections: readonly SketchV2StoredLoftSection[] }
  | { readonly kind: 'invalid'; readonly issue: SketchV2OutputUiIssue };

/**
 * 已落库 `sectionRefs`（编辑回显）→ 当前 v2 output 上逐项解析。
 *
 * - 先经 shared `parseLoftSectionRefsV2` 严格解析（有序/≥2/唯一/同 scope/全 pin）；
 * - 每个 ref 必须命中当前视图的 canonical sketchId，且 scope/revision/
 *   designHash/signature 全部一致；任一缺失/矛盾 → `stored-refs-invalid`
 *   fail-closed（不提供非法编辑、不静默改写结构引用）；
 * - 返回序 = 落库 refs 序（section 顺序保持不变）。
 */
export function sketchV2LoftSectionsFromStoredRefs(
  viewsBySketchId: ReadonlyMap<string, SketchV2OutputView>,
  refs: unknown,
  path = 'sectionRefs',
): SketchV2StoredLoftSectionsMatchResult {
  let parsed: readonly RegionRefV2[];
  try {
    parsed = parseLoftSectionRefsV2(refs, path);
  } catch (error) {
    return {
      kind: 'invalid',
      issue: sharedParserIssue('web-sketch-v2-output/stored-refs-invalid', error, path),
    };
  }
  const sections: SketchV2StoredLoftSection[] = [];
  for (let index = 0; index < parsed.length; index++) {
    const ref = parsed[index]!;
    const itemPath = `${path}[${index}]`;
    const view = viewsBySketchId.get(String(ref.sketchId));
    if (view === undefined) {
      return storedRefsIssue(
        `${itemPath}.sketchId`,
        'stored loft section ref targets a sketch that is not present in the current v2 output reads',
      );
    }
    if (!jsonValuesEqual(ref.scope, view.scope)) {
      return storedRefsIssue(
        `${itemPath}.scope`,
        'stored loft section ref scope no longer matches the current v2 output scope',
      );
    }
    if (ref.sketchRevision !== view.sketchRevision) {
      return storedRefsIssue(
        `${itemPath}.sketchRevision`,
        'stored loft section ref pins a different sketchRevision than the current v2 output',
      );
    }
    if (ref.designHash !== view.designHash) {
      return storedRefsIssue(
        `${itemPath}.designHash`,
        'stored loft section ref pins a different designHash than the current v2 output',
      );
    }
    const region = view.regions.find((candidate) => candidate.regionId === String(ref.regionId));
    if (region === undefined) {
      return storedRefsIssue(
        `${itemPath}.regionId`,
        'stored loft section region is not present in the current v2 output; re-create the feature',
      );
    }
    if (ref.signature !== region.signature) {
      return storedRefsIssue(
        `${itemPath}.signature`,
        'stored loft section signature does not match the current v2 output region',
      );
    }
    sections.push({ view, regionIndex: region.regionIndex, regionId: region.regionId });
  }
  return { kind: 'ready', sections };
}

export interface SketchV2StoredSweepProfileRegion {
  readonly regionIndex: number;
  readonly regionId: string;
}

export type SketchV2StoredSweepProfileMatchResult =
  | { readonly kind: 'ready'; readonly region: SketchV2StoredSweepProfileRegion }
  | { readonly kind: 'invalid'; readonly issue: SketchV2OutputUiIssue };

/**
 * 已落库 `profileRegionRefs`（sweep 编辑回显）→ 当前 v2 轮廓 output 区域。
 * 恰 1 项、全 pin、canonical sketchId/scope/revision/designHash/signature 必须
 * 与当前 output 一致；否则 `stored-refs-invalid` fail-closed。
 */
export function sketchV2SweepProfileRegionFromStoredRefs(
  view: SketchV2OutputView,
  refs: unknown,
  path = 'profileRegionRefs',
): SketchV2StoredSweepProfileMatchResult {
  let parsed: readonly RegionRefV2[];
  try {
    parsed = parseFeatureRegionRefsV2(refs, path);
  } catch (error) {
    return {
      kind: 'invalid',
      issue: sharedParserIssue('web-sketch-v2-output/stored-refs-invalid', error, path),
    };
  }
  if (parsed.length !== 1) {
    return storedRefsIssue(path, 'stored sweep profileRegionRefs must contain exactly 1 region');
  }
  const ref = parsed[0]!;
  const itemPath = `${path}[0]`;
  if (String(ref.sketchId) !== view.sketchId) {
    return storedRefsIssue(
      `${itemPath}.sketchId`,
      'stored sweep profile ref targets a different sketch than the current v2 profile output',
    );
  }
  if (!jsonValuesEqual(ref.scope, view.scope)) {
    return storedRefsIssue(
      `${itemPath}.scope`,
      'stored sweep profile ref scope no longer matches the current v2 output scope',
    );
  }
  if (ref.sketchRevision !== view.sketchRevision) {
    return storedRefsIssue(
      `${itemPath}.sketchRevision`,
      'stored sweep profile ref pins a different sketchRevision than the current v2 output',
    );
  }
  if (ref.designHash !== view.designHash) {
    return storedRefsIssue(
      `${itemPath}.designHash`,
      'stored sweep profile ref pins a different designHash than the current v2 output',
    );
  }
  const region = view.regions.find((candidate) => candidate.regionId === String(ref.regionId));
  if (region === undefined) {
    return storedRefsIssue(
      `${itemPath}.regionId`,
      'stored sweep profile region is not present in the current v2 output; re-create the feature',
    );
  }
  if (ref.signature !== region.signature) {
    return storedRefsIssue(
      `${itemPath}.signature`,
      'stored sweep profile signature does not match the current v2 output region',
    );
  }
  return { kind: 'ready', region: { regionIndex: region.regionIndex, regionId: region.regionId } };
}

export type SketchV2StoredSweepPathMatchResult =
  | { readonly kind: 'ready'; readonly entityId: string }
  | { readonly kind: 'invalid'; readonly issue: SketchV2OutputUiIssue };

/**
 * 已落库 `pathRefV2`（sweep 编辑回显）→ 当前 v2 路径 output line。
 * canonical sketchId 必须一致且 entityId 必须命中当前 output line 候选；
 * 否则 `stored-refs-invalid` fail-closed。
 */
export function sketchV2SweepPathEntityFromStoredRefs(
  view: SketchV2OutputView,
  ref: unknown,
  path = 'pathRefV2',
): SketchV2StoredSweepPathMatchResult {
  let parsed: SweepPathRefV2;
  try {
    parsed = parseSweepPathRefV2(ref, path);
  } catch (error) {
    return {
      kind: 'invalid',
      issue: sharedParserIssue('web-sketch-v2-output/stored-refs-invalid', error, path),
    };
  }
  if (String(parsed.sketchId) !== view.sketchId) {
    return storedRefsIssue(
      `${path}.sketchId`,
      'stored sweep path ref targets a different sketch than the current v2 path output',
    );
  }
  const line = view.axisLines.find((candidate) => candidate.entityId === String(parsed.entityId));
  if (line === undefined) {
    return storedRefsIssue(
      `${path}.entityId`,
      'stored sweep path line is not present in the current v2 output; re-create the feature',
    );
  }
  return { kind: 'ready', entityId: line.entityId };
}

/** Design/output pins that a v2 selection is bound to (reload comparison). */
export interface SketchV2SelectionPins {
  readonly sketchId: string;
  readonly sketchRevision: number;
  readonly designHash: string;
  readonly outputRevision: number;
}

export function sketchV2SelectionPins(view: SketchV2OutputView): SketchV2SelectionPins {
  return {
    sketchId: view.sketchId,
    sketchRevision: view.sketchRevision,
    designHash: view.designHash,
    outputRevision: view.outputRevision,
  };
}

/**
 * True when a re-read design/output head moved (revision/hash/sketch/output
 * generation). A prior selection pinned to the old head must not be submitted.
 */
export function sketchV2SelectionPinsChanged(
  previous: SketchV2SelectionPins,
  next: SketchV2SelectionPins,
): boolean {
  return previous.sketchId !== next.sketchId
    || previous.sketchRevision !== next.sketchRevision
    || previous.designHash !== next.designHash
    || previous.outputRevision !== next.outputRevision;
}

// =============================================================================
// v1.93 S4F-06 output receipt warning (edit + create success receipts)
// =============================================================================

/**
 * 成功 receipt（`applySketchEdit` / `createSketchV2`）可选 `outputState` 的
 * 非阻塞 warning 描述。设计/创建提交已经成功；本类型只描述「输出未按预期
 * 产出」的呈现，绝不参与 rollback，也不把提交改成失败。
 *
 * - `failed`：输出内部事务失败（reason 为 shared 稳定原因词表，非
 *   `output-disabled`）；
 * - `disabled`：输出生成被产品 gate 关闭；
 * - `ineligible`：输出已产出但 `outputEligible === false`，不可用于下游特征。
 */
export type SketchOutputStateWarning =
  | {
      readonly kind: 'failed';
      readonly reason: Exclude<SketchOutputStateReason, 'output-disabled'>;
    }
  | { readonly kind: 'disabled' }
  | { readonly kind: 'ineligible'; readonly outputRevision: number };

/**
 * 成功 receipt 的 `outputState` → 是否需要 warning。
 * - 缺省（旧后端/旧载荷）或 `produced` + `outputEligible === true` → undefined；
 * - `failed` / `disabled` / `produced` + `outputEligible === false` → 描述。
 * 纯函数：不发送、不写状态、不回滚。
 */
export function sketchOutputStateWarning(
  outputState: SketchOutputStateV1 | undefined,
): SketchOutputStateWarning | undefined {
  if (outputState === undefined) return undefined;
  if (outputState.state === 'failed') return { kind: 'failed', reason: outputState.reason };
  if (outputState.state === 'disabled') return { kind: 'disabled' };
  return outputState.outputEligible
    ? undefined
    : { kind: 'ineligible', outputRevision: outputState.outputRevision };
}

/**
 * 稳定 reason → 本地化短语 key（只呈现人话，不呈现 producer 原始码）。
 * `failed` 分支的 reason 由 shared parser 保证非 `output-disabled`。
 */
const SKETCH_OUTPUT_STATE_REASON_KEYS: Readonly<
  Record<Exclude<SketchOutputStateReason, 'output-disabled'>, string>
> = {
  'output-schema-unavailable': 'partStudio.sketch.editV2.outputWarning.reasons.schemaUnavailable',
  'output-solver-unavailable': 'partStudio.sketch.editV2.outputWarning.reasons.solverUnavailable',
  'output-base-stale': 'partStudio.sketch.editV2.outputWarning.reasons.baseStale',
  'output-generation-failed': 'partStudio.sketch.editV2.outputWarning.reasons.generationFailed',
};

/** 本地化 warning 文案（edit 与 create 共用同一组词条）。 */
export function formatSketchOutputStateWarning(
  t: (key: string, options?: Record<string, unknown>) => string,
  warning: SketchOutputStateWarning,
): string {
  switch (warning.kind) {
    case 'failed':
      return t('partStudio.sketch.editV2.outputWarning.failed', {
        reason: t(SKETCH_OUTPUT_STATE_REASON_KEYS[warning.reason]),
      });
    case 'disabled':
      return t('partStudio.sketch.editV2.outputWarning.disabled');
    case 'ineligible':
      return t('partStudio.sketch.editV2.outputWarning.ineligible', {
        outputRevision: warning.outputRevision,
      });
  }
}
