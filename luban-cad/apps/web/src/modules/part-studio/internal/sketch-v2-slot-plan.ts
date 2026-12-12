/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4a Writer C（AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12 §3.2/§7/§10）：
 * 草图 v2 **单直线槽（Slot）纯规划器**（决策 D-S4A-01：只接受 construction 源线）。
 *
 * 边界（硬约束）：
 * - 纯函数：输入严格解析后的 `SketchDesignV2Read` + 宽度 + 批次内 draftKey；
 *   零 RPC、零 store、零 undo、不铸造持久 ID。失败结果 `zeroWrite: true` 且
 *   不携带 plan（调用方在发送前拦截；失败后无任何可提交内容）。
 * - 只接受一条 `kind='line'`、`class='construction'`、`origin='user'`、
 *   无 `externalRefId` 的源线。normal 源线 fail-closed（v2 当前没有
 *   `updateEntity.entityClass`，S4c 前不能把 normal 源线转成 construction）；
 *   不做 coincident-only 或“保留 normal 中线”降级。
 * - 一次规划 = AIRR §3.2 的 14 个 op（4 createEntity + 10 createConstraint）：
 *   2 个半圆帽弧 + 2 条边界线（四条新曲线全部 `entityClass:'normal'`；边界线以
 *   `vertexAttachments` 共享帽弧端点顶点，闭口不依赖 coincident 身份）、
 *   2 个帽心↔源线端点 coincident、4 个 tangent、2 个 parallel、
 *   1 个 capA diameter（`driving:true`）+ 1 个 capA/capB equal。
 *   不使用 `slotWidth`/`minimumDistance`/数值 id。
 * - 弧角度/左法向几何按 v1 `sketch-line-slot`（`buildLineSlotDraft`）移植：
 *   `n=(-dy,dx)/len`；capA 从 +n 逆时针半圆到 -n，capB 从 -n 逆时针半圆到 +n。
 * - 稳定失败码（`web-sketch-v2-edit/*`，全部 zero write）：
 *   `missing-entity`（源 id 不在设计）、`missing-vertex`（源 start/end 顶点
 *   缺失）、`external-reference`（externalRefId 或 projected/imported 来源）、
 *   `relation-product-hidden`（relation 来源）、`slot-unsupported`（非 line、
 *   非 construction、非 user origin；链/环/多成员选择无法由本 API 表达——规划器
 *   绝不展开选择）、`slot-degenerate`（w<=tol、零长/非有限几何、计算溢出）、
 *   `slot-invalid-draft-key`（空白/纯数字/重复/超长 key，保证 build 不被 key
 *   拒绝）。
 * - 预览只做本地 `preview:` 占位实体投影（显示用，不入请求）；不写
 *   store/params/BIS。
 * - 本切片不启用任何工具/入口；不改 shared/工具类/禁用集/能力账本。
 */

import {
  SKETCH_PROFILE_TOLERANCES,
  sketchVertexOwnsEntity,
  sketchVertexRoleForEntity,
  type Quantity,
  type SketchDesignV2Read,
  type SketchEntityGeometry,
  type SketchEntityId,
  type SketchEntityV2,
  type SketchPoint2,
  type SketchVertex,
} from '@luban-cad/shared';
import type {
  SketchEditBindingInputV2,
  SketchEditVertexAttachmentInputV2,
} from './sketch-v2-editor.js';
import type {
  SketchV2EditPlan,
  SketchV2EditPlanStep,
} from './sketch-v2-edit-plan.js';

// =============================================================================
// Constants
// =============================================================================

/** 几何/宽度容差（与 v2 编辑工具同一 `geometricClosureTolerance` 口径）。 */
const SLOT_TOLERANCE = SKETCH_PROFILE_TOLERANCES.geometricClosureTolerance;

/** 弧帽扫角：半圆（rad）。 */
const HALF_TURN = Math.PI;

/**
 * 批次内 draftKey（非持久身份）。默认值与 AIRR §3.2 一致：
 * capA=`v2slot:c1`、capB=`v2slot:c2`、upper=`v2slot:u`、lower=`v2slot:d`；
 * 约束 key 由本模块固定，保证 op 顺序/请求 JSON 确定。
 */
export interface SketchV2SlotDraftKeys {
  /** arc capA（源线 start 端半圆帽）。 */
  readonly capA: string;
  /** arc capB（源线 end 端半圆帽）。 */
  readonly capB: string;
  /** 边界线：源线 +左法向侧。 */
  readonly upper: string;
  /** 边界线：源线 -左法向侧。 */
  readonly lower: string;
  /** coincident：capA 圆心 ↔ 源线 start 顶点。 */
  readonly coincidentCapA: string;
  /** coincident：capB 圆心 ↔ 源线 end 顶点。 */
  readonly coincidentCapB: string;
  readonly tangentCapAUpper: string;
  readonly tangentCapBUpper: string;
  readonly tangentCapALower: string;
  readonly tangentCapBLower: string;
  readonly parallelUpper: string;
  readonly parallelLower: string;
  /** diameter dimension（capA，driving，nominal = 槽宽）。 */
  readonly diameter: string;
  /** equal：capA ↔ capB。 */
  readonly equal: string;
}

export const SKETCH_V2_SLOT_DRAFT_KEYS: SketchV2SlotDraftKeys = Object.freeze({
  capA: 'v2slot:c1',
  capB: 'v2slot:c2',
  upper: 'v2slot:u',
  lower: 'v2slot:d',
  coincidentCapA: 'v2slot:cc1',
  coincidentCapB: 'v2slot:cc2',
  tangentCapAUpper: 'v2slot:t1',
  tangentCapBUpper: 'v2slot:t2',
  tangentCapALower: 'v2slot:t3',
  tangentCapBLower: 'v2slot:t4',
  parallelUpper: 'v2slot:p1',
  parallelLower: 'v2slot:p2',
  diameter: 'v2slot:dia',
  equal: 'v2slot:eq',
});

const DRAFT_KEY_FIELDS: readonly (keyof SketchV2SlotDraftKeys)[] = Object.freeze([
  'capA',
  'capB',
  'upper',
  'lower',
  'coincidentCapA',
  'coincidentCapB',
  'tangentCapAUpper',
  'tangentCapBUpper',
  'tangentCapALower',
  'tangentCapBLower',
  'parallelUpper',
  'parallelLower',
  'diameter',
  'equal',
]);

// =============================================================================
// Result DTOs
// =============================================================================

/**
 * 本规划器的稳定失败码（`web-sketch-v2-edit/*` 命名空间；与既有 v2 编辑工具
 * 码同形，不新增第二套命名）。`slot-degenerate` 覆盖宽度/几何退化，
 * `slot-unsupported` 覆盖源实体形态/类别/来源不支持（含 D-S4A-01 的 normal
 * 源线），`slot-invalid-draft-key` 保证失败发生在 build 之前。
 */
export type SketchV2SlotPlanIssueCode =
  | 'web-sketch-v2-edit/missing-entity'
  | 'web-sketch-v2-edit/missing-vertex'
  | 'web-sketch-v2-edit/external-reference'
  | 'web-sketch-v2-edit/relation-product-hidden'
  | 'web-sketch-v2-edit/slot-unsupported'
  | 'web-sketch-v2-edit/slot-degenerate'
  | 'web-sketch-v2-edit/slot-invalid-draft-key';

export interface SketchV2SlotPlanIssue {
  readonly code: SketchV2SlotPlanIssueCode;
  /** 稳定定位（`entity:<id>` / `entity:<id>.class` / `width` / `draftKeys.*`）。 */
  readonly path: string;
  readonly message: string;
  /** 机器可读原因（同一 code 下的细分，不替代 stable code）。 */
  readonly reason?: string;
}

export interface SketchV2SlotPlanInput {
  /** 严格解析后的 v2 设计（`SketchDesignV2Read`）；本函数不重新解析。 */
  readonly design: SketchDesignV2Read;
  /** 源直线实体 id（canonical `lbid_`；由设计读面给出）。 */
  readonly sourceEntityId: string;
  /** 槽宽（= 帽弧直径，mm；必须有限且 > tolerance）。 */
  readonly width: number;
  /** 批次内 draftKey；缺省 `SKETCH_V2_SLOT_DRAFT_KEYS`（确定性）。 */
  readonly draftKeys?: SketchV2SlotDraftKeys;
}

/**
 * 成功计划：通用 `SketchV2EditPlan`（14 个有序步骤）+ 只读身份/尺寸描述 +
 * 纯本地预览设计。`previewDesign` 只追加 `preview:` 占位实体（显示投影），
 * 绝不进入请求/持久身份。
 */
export interface SketchV2SlotPlan extends SketchV2EditPlan {
  readonly sourceEntityId: string;
  readonly sourceStartVertexId: string;
  readonly sourceEndVertexId: string;
  readonly width: number;
  readonly draftKeys: SketchV2SlotDraftKeys;
  readonly previewDesign: SketchDesignV2Read;
}

export type SketchV2SlotPlanResult =
  | { readonly ok: true; readonly plan: SketchV2SlotPlan }
  | {
      readonly ok: false;
      readonly issue: SketchV2SlotPlanIssue;
      /** 恒定 true：本地失败，调用方不得发送任何写请求。 */
      readonly zeroWrite: true;
    };

// =============================================================================
// Local helpers
// =============================================================================

function failure(
  code: SketchV2SlotPlanIssueCode,
  path: string,
  message: string,
  reason?: string,
): SketchV2SlotPlanResult {
  return {
    ok: false,
    zeroWrite: true,
    issue: { code, path, message, ...(reason === undefined ? {} : { reason }) },
  };
}

function isFinitePoint(point: SketchPoint2): boolean {
  return Number.isFinite(point.x) && Number.isFinite(point.y);
}

/**
 * draftKey 必须能通过 shared builder 的 `parseOpaqueKey`（trimmed 非空、
 * ≤200、非纯数字）且批次内唯一；否则在规划阶段 fail-closed，
 * 绝不产出 build 时才失败的计划。
 */
function invalidDraftKey(
  draftKeys: SketchV2SlotDraftKeys,
): { readonly field: keyof SketchV2SlotDraftKeys; readonly value: string } | undefined {
  const seen = new Set<string>();
  for (const field of DRAFT_KEY_FIELDS) {
    const value = draftKeys[field];
    if (
      typeof value !== 'string'
      || value.length === 0
      || value.length > 200
      || value.trim() !== value
      || /^-?\d+$/.test(value)
    ) {
      return { field, value: String(value) };
    }
    if (seen.has(value)) return { field, value };
    seen.add(value);
  }
  return undefined;
}

/** 源实体在其自身结构角色 `start`/`end` 上的持久顶点（identity 唯一来源）。 */
function structuralVertex(
  design: SketchDesignV2Read,
  entityId: string,
  role: 'start' | 'end',
): SketchVertex | undefined {
  const id = entityId as SketchEntityId;
  return design.definition.vertices.find((vertex) =>
    sketchVertexOwnsEntity(vertex, id)
    && sketchVertexRoleForEntity(vertex, id) === role);
}

/** 显示投影：`preview:` 占位实体（非持久身份；vertexIds 留空，显示用几何）。 */
function previewEntity(
  step: Extract<SketchV2EditPlanStep, { kind: 'createEntity' }>,
): SketchEntityV2 {
  return {
    id: `preview:${step.draftKey}` as unknown as SketchEntityId,
    kind: step.geometry.kind,
    class: step.entityClass,
    origin: 'user',
    vertexIds: [],
    geometry: step.geometry,
  } as unknown as SketchEntityV2;
}

/**
 * 预览设计：仅把 createEntity 步骤追加为 `preview:` 占位实体；既有实体/
 * 顶点/约束原样保留，不新增约束、不写 store。输入 design 不被修改。
 */
function previewDesignFor(
  design: SketchDesignV2Read,
  steps: readonly SketchV2EditPlanStep[],
): SketchDesignV2Read {
  const creates: Extract<SketchV2EditPlanStep, { kind: 'createEntity' }>[] = [];
  for (const step of steps) {
    if (step.kind === 'createEntity') creates.push(step);
  }
  return {
    ...design,
    definition: {
      ...design.definition,
      entities: [...design.definition.entities, ...creates.map(previewEntity)],
    },
  };
}

/** 绑定构造辅助（draft arc/line 与稳定源线端点）。 */
function draftEntityBinding(draftKey: string, role: string): SketchEditBindingInputV2 {
  return { ref: { kind: 'draftEntity', draftKey }, role };
}

function draftVertexBinding(draftKey: string, role: 'center' | 'start' | 'end'): SketchEditBindingInputV2 {
  return { ref: { kind: 'draftVertex', draftKey, role }, role: 'point' };
}

function sourceVertexBinding(
  entityId: string,
  vertex: SketchVertex,
  role: 'start' | 'end',
): SketchEditBindingInputV2 {
  return {
    ref: { kind: 'vertex', entityId, vertexId: String(vertex.id), role },
    role: 'point',
  };
}

// =============================================================================
// Planner (pure; zero RPC / store / undo)
// =============================================================================

/**
 * 规划单直线槽（construction 源线；D-S4A-01）。
 *
 * 成功 = 14 个有序 op（AIRR §3.2）：
 * 1. `createEntity` arc capA（normal，圆心=源线 start，半径 w/2，+n→-n 半圆）；
 * 2. `createEntity` arc capB（normal，圆心=源线 end，半径 w/2，-n→+n 半圆）；
 * 3. `createEntity` line upper（normal，`a+n*w/2 → b+n*w/2`，
 *    start←capA.start、end←capB.end 共享顶点附件）；
 * 4. `createEntity` line lower（normal，`a-n*w/2 → b-n*w/2`，
 *    start←capA.end、end←capB.start）；
 * 5–6. `coincident`：capA/capB 圆心 ↔ 源线 start/end 顶点；
 * 7–10. `tangent` ×4：capA/capB × upper/lower；
 * 11–12. `parallel` ×2：源线 × upper/lower；
 * 13. `dimension` `diameter`（capA，nominal=w，`driving:true`）；
 * 14. `equal`：capA/capB。
 *
 * 失败返回稳定 issue + `zeroWrite: true`，不产生 plan。多线/链/环/混合选择
 * 不在本 API 的输入形状内（只接受单实体 id）；非 line 源一律
 * `slot-unsupported`，规划器绝不展开选择。
 */
export function planSketchV2Slot(input: SketchV2SlotPlanInput): SketchV2SlotPlanResult {
  const { design, sourceEntityId } = input;
  const draftKeys = input.draftKeys ?? SKETCH_V2_SLOT_DRAFT_KEYS;

  // 1. 批次内 key 先验（保证 build 不会被 key 拒绝）。
  const keyIssue = invalidDraftKey(draftKeys);
  if (keyIssue !== undefined) {
    return failure(
      'web-sketch-v2-edit/slot-invalid-draft-key',
      `draftKeys.${keyIssue.field}`,
      'slot draft keys must be unique, trimmed, non-empty, at most 200 characters and not numeric',
      'invalidDraftKey',
    );
  }

  // 2. 源实体存在性。
  const entity = design.definition.entities.find((candidate) => String(candidate.id) === sourceEntityId);
  if (entity === undefined) {
    return failure(
      'web-sketch-v2-edit/missing-entity',
      `entity:${sourceEntityId}`,
      'the slot source entity is not present in the active v2 design',
      'sourceEntityMissing',
    );
  }

  // 3. external / relation 来源先拒绝（AIRR §3.1/§3.2 失败码口径）。
  if (
    entity.externalRefId !== undefined
    || entity.origin === 'projected'
    || entity.origin === 'imported'
  ) {
    return failure(
      'web-sketch-v2-edit/external-reference',
      `entity:${sourceEntityId}.externalRefId`,
      'external/projected sketch entities cannot be slot sources',
      'externalSource',
    );
  }
  if (entity.origin === 'relation') {
    return failure(
      'web-sketch-v2-edit/relation-product-hidden',
      `entity:${sourceEntityId}.origin`,
      'relation-owned entities cannot be slot sources',
      'relationProduct',
    );
  }

  // 4. D-S4A-01：只接受 construction 单直线、user origin。
  if (entity.kind !== 'line') {
    return failure(
      'web-sketch-v2-edit/slot-unsupported',
      `entity:${sourceEntityId}.kind`,
      'slot supports exactly one straight line source; arcs/circles/chains/rings/mixed selections are not supported',
      'unsupportedEntityKind',
    );
  }
  if (entity.class !== 'construction') {
    return failure(
      'web-sketch-v2-edit/slot-unsupported',
      `entity:${sourceEntityId}.class`,
      'slot requires a construction source line (D-S4A-01); normal sources stay fail-closed until entityClass updates exist',
      'sourceNotConstruction',
    );
  }
  if (entity.origin !== 'user') {
    return failure(
      'web-sketch-v2-edit/slot-unsupported',
      `entity:${sourceEntityId}.origin`,
      'slot requires a user-authored source line',
      'unsupportedOrigin',
    );
  }

  // 5. 宽度与源线几何（有限、非零长）。
  if (!Number.isFinite(input.width) || !(input.width > SLOT_TOLERANCE)) {
    return failure(
      'web-sketch-v2-edit/slot-degenerate',
      'width',
      'slot width must be a finite value greater than the geometric tolerance',
      'zeroWidth',
    );
  }
  const geometry = entity.geometry;
  if (!isFinitePoint(geometry.start) || !isFinitePoint(geometry.end)) {
    return failure(
      'web-sketch-v2-edit/slot-degenerate',
      `entity:${sourceEntityId}.geometry`,
      'slot source endpoints must be finite points',
      'nonFiniteSource',
    );
  }
  const dx = geometry.end.x - geometry.start.x;
  const dy = geometry.end.y - geometry.start.y;
  const length = Math.hypot(dx, dy);
  if (!Number.isFinite(length) || !(length > SLOT_TOLERANCE)) {
    return failure(
      'web-sketch-v2-edit/slot-degenerate',
      `entity:${sourceEntityId}.geometry`,
      'slot source must have a finite non-zero length',
      'zeroLengthSource',
    );
  }

  // 6. 源线 start/end 顶点的稳定身份（coincident 端点锚定）。
  const startVertex = structuralVertex(design, sourceEntityId, 'start');
  if (startVertex === undefined) {
    return failure(
      'web-sketch-v2-edit/missing-vertex',
      `entity:${sourceEntityId}.vertexRoles.start`,
      'the slot source line has no persistent start vertex',
      'sourceStartVertexMissing',
    );
  }
  const endVertex = structuralVertex(design, sourceEntityId, 'end');
  if (endVertex === undefined) {
    return failure(
      'web-sketch-v2-edit/missing-vertex',
      `entity:${sourceEntityId}.vertexRoles.end`,
      'the slot source line has no persistent end vertex',
      'sourceEndVertexMissing',
    );
  }

  // 7. 几何（v1 buildLineSlotDraft 同式）。
  const half = input.width / 2;
  const nx = -dy / length;
  const ny = dx / length;
  const a = geometry.start;
  const b = geometry.end;
  const upperAngle = Math.atan2(ny, nx);
  const lowerAngle = Math.atan2(-ny, -nx);

  const capA: SketchEntityGeometry = {
    kind: 'arc',
    center: { x: a.x, y: a.y },
    radius: half,
    startAngle: upperAngle,
    endAngle: upperAngle + HALF_TURN,
  };
  const capB: SketchEntityGeometry = {
    kind: 'arc',
    center: { x: b.x, y: b.y },
    radius: half,
    startAngle: lowerAngle,
    endAngle: lowerAngle + HALF_TURN,
  };
  const upperStart = { x: a.x + nx * half, y: a.y + ny * half };
  const upperEnd = { x: b.x + nx * half, y: b.y + ny * half };
  const lowerStart = { x: a.x - nx * half, y: a.y - ny * half };
  const lowerEnd = { x: b.x - nx * half, y: b.y - ny * half };
  const upperLine: SketchEntityGeometry = { kind: 'line', start: upperStart, end: upperEnd };
  const lowerLine: SketchEntityGeometry = { kind: 'line', start: lowerStart, end: lowerEnd };

  if (
    !Number.isFinite(half)
    || !(half > 0)
    || !isFinitePoint(upperStart)
    || !isFinitePoint(upperEnd)
    || !isFinitePoint(lowerStart)
    || !isFinitePoint(lowerEnd)
    || !Number.isFinite(upperAngle)
    || !Number.isFinite(lowerAngle)
    || !Number.isFinite(capA.endAngle)
    || !Number.isFinite(capB.endAngle)
  ) {
    return failure(
      'web-sketch-v2-edit/slot-degenerate',
      'geometry',
      'slot geometry overflows or is not finite; the batch is not built',
      'nonFiniteGeometry',
    );
  }

  // 8. 附件/约束（顺序即 AIRR §3.2 的 op 顺序）。
  const attachments = {
    upper: [
      { role: 'start', target: { kind: 'draftVertex', draftKey: draftKeys.capA, role: 'start' } },
      { role: 'end', target: { kind: 'draftVertex', draftKey: draftKeys.capB, role: 'end' } },
    ] as const satisfies readonly SketchEditVertexAttachmentInputV2[],
    lower: [
      { role: 'start', target: { kind: 'draftVertex', draftKey: draftKeys.capA, role: 'end' } },
      { role: 'end', target: { kind: 'draftVertex', draftKey: draftKeys.capB, role: 'start' } },
    ] as const satisfies readonly SketchEditVertexAttachmentInputV2[],
  };

  const widthQuantity: Quantity = {
    value: input.width,
    unit: 'mm',
    dimension: { length: 1 },
  };

  const steps: SketchV2EditPlanStep[] = [
    {
      kind: 'createEntity',
      draftKey: draftKeys.capA,
      entityClass: 'normal',
      geometry: capA,
    },
    {
      kind: 'createEntity',
      draftKey: draftKeys.capB,
      entityClass: 'normal',
      geometry: capB,
    },
    {
      kind: 'createEntity',
      draftKey: draftKeys.upper,
      entityClass: 'normal',
      geometry: upperLine,
      vertexAttachments: attachments.upper,
    },
    {
      kind: 'createEntity',
      draftKey: draftKeys.lower,
      entityClass: 'normal',
      geometry: lowerLine,
      vertexAttachments: attachments.lower,
    },
    {
      kind: 'createConstraint',
      draftKey: draftKeys.coincidentCapA,
      constraintKind: 'coincident',
      bindings: [
        draftVertexBinding(draftKeys.capA, 'center'),
        sourceVertexBinding(sourceEntityId, startVertex, 'start'),
      ],
    },
    {
      kind: 'createConstraint',
      draftKey: draftKeys.coincidentCapB,
      constraintKind: 'coincident',
      bindings: [
        draftVertexBinding(draftKeys.capB, 'center'),
        sourceVertexBinding(sourceEntityId, endVertex, 'end'),
      ],
    },
    {
      kind: 'createConstraint',
      draftKey: draftKeys.tangentCapAUpper,
      constraintKind: 'tangent',
      bindings: [
        draftEntityBinding(draftKeys.capA, 'target'),
        draftEntityBinding(draftKeys.upper, 'curve'),
      ],
    },
    {
      kind: 'createConstraint',
      draftKey: draftKeys.tangentCapBUpper,
      constraintKind: 'tangent',
      bindings: [
        draftEntityBinding(draftKeys.capB, 'target'),
        draftEntityBinding(draftKeys.upper, 'curve'),
      ],
    },
    {
      kind: 'createConstraint',
      draftKey: draftKeys.tangentCapALower,
      constraintKind: 'tangent',
      bindings: [
        draftEntityBinding(draftKeys.capA, 'target'),
        draftEntityBinding(draftKeys.lower, 'curve'),
      ],
    },
    {
      kind: 'createConstraint',
      draftKey: draftKeys.tangentCapBLower,
      constraintKind: 'tangent',
      bindings: [
        draftEntityBinding(draftKeys.capB, 'target'),
        draftEntityBinding(draftKeys.lower, 'curve'),
      ],
    },
    {
      kind: 'createConstraint',
      draftKey: draftKeys.parallelUpper,
      constraintKind: 'parallel',
      bindings: [
        { ref: { kind: 'entity', entityId: sourceEntityId }, role: 'a' },
        draftEntityBinding(draftKeys.upper, 'b'),
      ],
    },
    {
      kind: 'createConstraint',
      draftKey: draftKeys.parallelLower,
      constraintKind: 'parallel',
      bindings: [
        { ref: { kind: 'entity', entityId: sourceEntityId }, role: 'a' },
        draftEntityBinding(draftKeys.lower, 'b'),
      ],
    },
    {
      kind: 'createConstraint',
      draftKey: draftKeys.diameter,
      constraintKind: 'dimension',
      bindings: [draftEntityBinding(draftKeys.capA, 'curve')],
      dimension: {
        subfamily: 'diameter',
        driving: true,
        nominal: widthQuantity,
      },
    },
    {
      kind: 'createConstraint',
      draftKey: draftKeys.equal,
      constraintKind: 'equal',
      bindings: [
        draftEntityBinding(draftKeys.capA, 'a'),
        draftEntityBinding(draftKeys.capB, 'b'),
      ],
    },
  ];

  return {
    ok: true,
    plan: {
      steps,
      sourceEntityId,
      sourceStartVertexId: String(startVertex.id),
      sourceEndVertexId: String(endVertex.id),
      width: input.width,
      draftKeys,
      previewDesign: previewDesignFor(design, steps),
    },
  };
}
