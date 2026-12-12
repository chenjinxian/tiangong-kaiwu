/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4a writer E（AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12 §3.5/§7）：
 * v2 原生剪贴板快照/paste 规划 + 会话存储的 E1 证据。
 *
 * 覆盖：
 * - 复制闭包：选中 entity/vertex → 实体闭包（被内部约束引用的 point 并入）；
 *   external/relation/不可写 kind 拒绝；约束仅在全 binding 内部解析时保留，
 *   跨复制集约束丢弃并报告。
 * - canonical 创建顺序 + 共享顶点重放：源 lineage root 排序在 co-owner 之后
 *   时，最早创建的 co-owner 自建顶点、后续 root 用 vertexAttachments 指向更早
 *   draftVertex（无前向引用）。
 * - 约束重映射 entity→draftEntity、vertex→draftVertex、origin 原样保留，
 *   role/side 逐字复制；尺寸复制 subfamily/driving/branch/
 *   minimumDistanceForm/nominal/tolerance，expression/groupId 有意不复制并
 *   报告。
 * - 成功计划经 `createSketchEditBatch` + shared `parseSketchEditRequestV2`
 *   严格复验；预览使用 `preview:` 占位 id；输入冻结不变（纯函数）。
 * - 失败矩阵：empty/unsupported/external/relation/plane-mismatch/base-stale/
 *   design-not-v2/too-large（1000 ops、256 bindings、32 attachments）；失败
 *   路径零 `applyV2Edit`（零提交）。
 * - 会话存储 has/get/set/clear，且与 legacy 剪贴板互不影响。
 *
 * 本文件是纯逻辑 E1 证据；真栈 UI/undo/冷重开未执行。
 */

import { describe, expect, it } from 'vitest';
import {
  parseSketchDesignReadResultV2,
  parseSketchEditRequestV2,
  SKETCH_EDIT_MAX_BINDINGS_V2,
  SKETCH_EDIT_MAX_OPS_V2,
  SKETCH_EDIT_MAX_VERTEX_ATTACHMENTS_V2,
  type Quantity,
  type SketchDesignV2Read,
  type SketchEditIdMapEntryV2,
  type SketchEditRequestV2,
} from '@luban-cad/shared';
import {
  createSketchEditBatch,
  type SketchEditBatchBuilder,
  type SketchV2EditOutcome,
  type SketchV2EditSuccessOutcome,
} from '../internal/sketch-v2-editor.js';
import {
  applySketchV2EditPlan,
  commitSketchV2EditPlan,
  type SketchV2EditPlan,
} from '../internal/sketch-v2-edit-plan.js';
import {
  createSketchV2ClipboardSnapshot,
  planSketchV2ClipboardPaste,
  resolveSketchV2ClipboardPastedEntities,
  type SketchV2ClipboardPastePlan,
  type SketchV2ClipboardSelection,
  type SketchV2ClipboardSnapshot,
  type SketchV2ClipboardSnapshotResult,
} from '../internal/sketch-v2-clipboard-plan.js';
import {
  SketchV2ClipboardStore,
  sketchV2ClipboardSession,
} from '../internal/sketch-v2-clipboard-store.js';
import {
  clearSketchClipboard,
  hasSketchClipboard,
} from '../internal/sketch-clipboard.js';

// =============================================================================
// Fixtures
// =============================================================================

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;
const lengthQuantity = (value: number): Quantity => ({
  value,
  unit: 'mm',
  dimension: { length: 1 },
});
const angleQuantity = (value: number): Quantity => ({
  value,
  unit: 'rad',
  dimension: { angle: 1 },
});

const SKETCH_ID = cid(1);
const FEATURE_ID = cid(2);
const PLANE_ID = cid(3);
const DESIGN_HASH = `sha256:${'a'.repeat(64)}`;
const FRAME_TOLERANCE = 1e-7;

interface Point {
  readonly x: number;
  readonly y: number;
}

const XY_FRAME = {
  origin: { x: 0, y: 0, z: 0 },
  xAxis: { x: 1, y: 0, z: 0 },
  yAxis: { x: 0, y: 1, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
} as const;

function planeRefPayload(): Record<string, unknown> {
  return {
    refVersion: 2,
    kind: 'plane',
    scope: {
      documentRef: { documentToken: 'doc-token-1' },
      workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
      versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
      configContext: { mode: 'default' },
    },
    planeId: PLANE_ID,
  };
}

function vertexPayload(
  id: string,
  ownerEntityId: string,
  role: unknown,
  nominal: Point,
  sharedOwners?: readonly { readonly entityId: string; readonly role: unknown }[],
): Record<string, unknown> {
  return {
    id,
    ownerEntityId,
    role,
    nominal,
    nominalSource: 'user',
    ...(sharedOwners === undefined ? {} : { sharedOwners }),
  };
}

interface EntityExtra {
  readonly entityClass?: string;
  readonly origin?: string;
  readonly externalRefId?: string;
  readonly name?: string;
}

function linePayload(
  id: string,
  startVertexId: string,
  endVertexId: string,
  start: Point,
  end: Point,
  extra: EntityExtra = {},
): Record<string, unknown> {
  return {
    id,
    kind: 'line',
    class: extra.entityClass ?? 'normal',
    origin: extra.origin ?? 'user',
    ...(extra.externalRefId === undefined ? {} : { externalRefId: extra.externalRefId }),
    ...(extra.name === undefined ? {} : { name: extra.name }),
    vertexIds: [startVertexId, endVertexId],
    geometry: { kind: 'line', start, end },
  };
}

function pointPayload(
  id: string,
  vertexId: string,
  position: Point,
  extra: EntityExtra = {},
): Record<string, unknown> {
  return {
    id,
    kind: 'point',
    class: extra.entityClass ?? 'normal',
    origin: extra.origin ?? 'user',
    ...(extra.externalRefId === undefined ? {} : { externalRefId: extra.externalRefId }),
    ...(extra.name === undefined ? {} : { name: extra.name }),
    vertexIds: [vertexId],
    geometry: { kind: 'point', position },
  };
}

function ellipsePayload(id: string): Record<string, unknown> {
  return {
    id,
    kind: 'ellipse',
    class: 'normal',
    origin: 'user',
    vertexIds: [],
    geometry: {
      kind: 'ellipse',
      center: { x: 0, y: 0 },
      majorRadius: 2,
      minorRadius: 1,
      rotation: 0,
    },
  };
}

function constraintPayload(
  id: string,
  kind: string,
  bindings: readonly unknown[],
  extra: Record<string, unknown> = {},
): Record<string, unknown> {
  return {
    id,
    kind,
    origin: 'user',
    bindings,
    ...extra,
  };
}

interface DesignOptions {
  readonly frame?: unknown;
  readonly externalRefs?: readonly unknown[];
  readonly sketchRevision?: number;
}

function design(
  entities: readonly unknown[],
  vertices: readonly unknown[],
  constraints: readonly unknown[] = [],
  options: DesignOptions = {},
): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2({
    kind: 'v2',
    sketchId: SKETCH_ID,
    paramsVersion: 2,
    sketchRevision: options.sketchRevision ?? 3,
    designHash: DESIGN_HASH,
    journalSeq: 7,
    definition: {
      sketchId: SKETCH_ID,
      paramsVersion: 2,
      plane: {
        ref: planeRefPayload(),
        resolvedFrame: options.frame ?? XY_FRAME,
      },
      unitSystem: { length: 'mm', angle: 'rad' },
      entities,
      vertices,
      constraints,
      externalRefs: options.externalRefs ?? [],
      origin: { featureInstanceId: FEATURE_ID },
    },
  }, 'test.sketchV2Clipboard');
  if (parsed.kind !== 'v2') throw new Error('fixture must parse as v2');
  return parsed;
}

function emptyTarget(frame: unknown = XY_FRAME): SketchDesignV2Read {
  return design([], [], [], { frame });
}

interface ClosureFixture {
  readonly design: SketchDesignV2Read;
  readonly L1: string;
  readonly L2: string;
  readonly P3: string;
  readonly L9: string;
  readonly v1: string;
  readonly v2: string;
  readonly v3: string;
  readonly v4: string;
  readonly v5: string;
  readonly cCoincident: string;
  readonly cOrigin: string;
  readonly cDim: string;
  readonly cAngle: string;
  readonly cCross: string;
}

/**
 * 闭包 fixture：选中 L1（entity）+ L2.start（vertex selection），P3 由
 * L1/P3 与 L1/P3 尺寸的内部约束拉入；L9 未选中且只出现在跨集 parallel 中。
 */
function closureSourceDesign(): ClosureFixture {
  const L1 = cid(100);
  const L2 = cid(110);
  const P3 = cid(120);
  const L9 = cid(130);
  const v1 = cid(101);
  const v2 = cid(102);
  const v4 = cid(111);
  const v5 = cid(112);
  const v3 = cid(121);
  const v9a = cid(131);
  const v9b = cid(132);
  const cCoincident = cid(200);
  const cOrigin = cid(201);
  const cDim = cid(202);
  const cAngle = cid(203);
  const cCross = cid(204);
  return {
    design: design(
      [
        linePayload(L1, v1, v2, { x: 0, y: 0 }, { x: 10, y: 0 }, { name: 'Line A' }),
        linePayload(L2, v4, v5, { x: 0, y: 10 }, { x: 10, y: 10 }, {
          entityClass: 'construction',
        }),
        pointPayload(P3, v3, { x: 10, y: 0 }),
        linePayload(L9, v9a, v9b, { x: 0, y: 20 }, { x: 10, y: 20 }),
      ],
      [
        vertexPayload(v1, L1, 'start', { x: 0, y: 0 }),
        vertexPayload(v2, L1, 'end', { x: 10, y: 0 }),
        vertexPayload(v4, L2, 'start', { x: 0, y: 10 }),
        vertexPayload(v5, L2, 'end', { x: 10, y: 10 }),
        vertexPayload(v3, P3, 'point', { x: 10, y: 0 }),
        vertexPayload(v9a, L9, 'start', { x: 0, y: 20 }),
        vertexPayload(v9b, L9, 'end', { x: 10, y: 20 }),
      ],
      [
        constraintPayload(cCoincident, 'coincident', [
          { ref: { kind: 'vertex', entityId: L1, vertexId: v2, role: 'end' }, role: 'point' },
          { ref: { kind: 'vertex', entityId: P3, vertexId: v3, role: 'point' }, role: 'point' },
        ]),
        constraintPayload(cOrigin, 'coincident', [
          { ref: { kind: 'vertex', entityId: L1, vertexId: v1, role: 'start' }, role: 'point' },
          { ref: { kind: 'origin' }, role: 'point', side: 'end' },
        ]),
        constraintPayload(cDim, 'dimension', [
          { ref: { kind: 'entity', entityId: L1 }, role: 'entity' },
          { ref: { kind: 'entity', entityId: P3 }, role: 'entity' },
        ], {
          origin: 'constructor',
          sourceOpId: 'op-1',
          deletable: false,
          acceptedAsDriven: true,
          acceptedConflictIds: [cid(300)],
          inference: { rule: 'inferred-minimum-distance', confidence: 0.5 },
          groupId: 'group-1',
          dimension: {
            subfamily: 'minimumDistance',
            driving: true,
            minimumDistanceForm: 'two-entities',
            nominal: lengthQuantity(5),
            tolerance: { precision: 1, type: 'default' },
            expression: {
              text: '5 mm',
              parserVersion: 2,
              expectedDimension: { length: 1 },
              defaultUnit: 'mm',
            },
          },
        }),
        constraintPayload(cAngle, 'dimension', [
          { ref: { kind: 'entity', entityId: L1 }, role: 'entity' },
          { ref: { kind: 'entity', entityId: L2 }, role: 'entity' },
        ], {
          dimension: {
            subfamily: 'angle',
            driving: true,
            branch: 'acute',
            nominal: angleQuantity(Math.PI / 4),
          },
        }),
        constraintPayload(cCross, 'parallel', [
          { ref: { kind: 'entity', entityId: L1 }, role: 'entity' },
          { ref: { kind: 'entity', entityId: L9 }, role: 'entity' },
        ]),
      ],
    ),
    L1,
    L2,
    P3,
    L9,
    v1,
    v2,
    v3,
    v4,
    v5,
    cCoincident,
    cOrigin,
    cDim,
    cAngle,
    cCross,
  };
}

function closureSelection(fixture: ClosureFixture): SketchV2ClipboardSelection {
  return {
    entries: [
      { kind: 'entity', entityId: fixture.L1 },
      { kind: 'vertex', entityId: fixture.L2, vertexId: fixture.v4 },
    ],
  };
}

function expectSnapshotOk(result: SketchV2ClipboardSnapshotResult): SketchV2ClipboardSnapshot {
  if (!result.ok) throw new Error(`expected snapshot, got ${result.issue.code}`);
  return result.snapshot;
}

function expectPasteOk(
  result: ReturnType<typeof planSketchV2ClipboardPaste>,
): SketchV2ClipboardPastePlan {
  if (!result.ok) throw new Error(`expected paste plan, got ${result.issue.code}`);
  return result.plan;
}

interface SharedVertexFixture {
  readonly design: SketchDesignV2Read;
  readonly coOwner: string;
  readonly root: string;
  readonly cFix: string;
  readonly vertexId: string;
}

/**
 * 源 lineage root（root，id 更大）排序在 co-owner（id 更小）之后：canonical
 * 创建顺序下 co-owner 最先创建并自建共享顶点，root 随后 attach。
 */
function sharedVertexDesign(): SharedVertexFixture {
  const coOwner = cid(400);
  const root = cid(500);
  const vertexId = cid(450);
  const coOther = cid(451);
  const rootOther = cid(501);
  const cFix = cid(600);
  return {
    design: design(
      [
        linePayload(coOwner, vertexId, coOther, { x: 5, y: 0 }, { x: 5, y: 5 }),
        linePayload(root, rootOther, vertexId, { x: 0, y: 0 }, { x: 5, y: 0 }),
      ],
      [
        vertexPayload(vertexId, root, 'end', { x: 5, y: 0 }, [
          { entityId: coOwner, role: 'start' },
        ]),
        vertexPayload(coOther, coOwner, 'end', { x: 5, y: 5 }),
        vertexPayload(rootOther, root, 'start', { x: 0, y: 0 }),
      ],
      [
        constraintPayload(cFix, 'fix', [
          { ref: { kind: 'vertex', entityId: root, vertexId, role: 'end' }, role: 'point' },
        ]),
      ],
    ),
    coOwner,
    root,
    cFix,
    vertexId,
  };
}

function externalRefPayload(id: string, entityId: string): Record<string, unknown> {
  const sourceRef = planeRefPayload();
  return {
    id,
    derivation: 'project',
    source: sourceRef,
    sourceRevision: 1,
    sourceConfig: { mode: 'default' },
    resolutionState: 'resolved',
    entityToSource: [{ entityId, sourceRef }],
  };
}

function buildRequest(
  target: SketchDesignV2Read,
  plan: SketchV2EditPlan,
  batchId = 's4a-clipboard-batch',
): SketchEditRequestV2 {
  const builder: SketchEditBatchBuilder = createSketchEditBatch(target, { batchId });
  applySketchV2EditPlan(builder, plan);
  return builder.build();
}

function expectStrictRoundTrip(request: SketchEditRequestV2): void {
  const roundTrip = parseSketchEditRequestV2(
    JSON.parse(JSON.stringify(request)),
    'test.sketchV2Clipboard.roundTrip',
  );
  expect(roundTrip).toEqual(request);
}

function successOutcome(read: SketchDesignV2Read): SketchV2EditSuccessOutcome {
  return {
    ok: true,
    sketchId: read.sketchId,
    sketchRevision: read.sketchRevision + 1,
    designHash: `sha256:${'b'.repeat(64)}`,
    journalSeq: read.journalSeq + 1,
    idMap: [],
    mergedIdMap: new Map(),
  };
}

/** 递归冻结（防止被测纯函数就地修改输入）。 */
function deepFreeze<T>(value: T): T {
  if (value === null || typeof value !== 'object') return value;
  if (Object.isFrozen(value)) return value;
  Object.freeze(value);
  for (const key of Object.keys(value as Record<string, unknown>)) {
    deepFreeze((value as Record<string, unknown>)[key]);
  }
  return value;
}

// =============================================================================
// Snapshot: closure / retained constraints / dropped report
// =============================================================================

describe('S4a v2 clipboard snapshot：闭包与约束保留', () => {
  it('选中 entity+vertex → 闭包并入内部约束引用的 point；跨集约束丢弃并报告', () => {
    const fixture = closureSourceDesign();
    const snapshot = expectSnapshotOk(
      createSketchV2ClipboardSnapshot(fixture.design, closureSelection(fixture)),
    );

    // 实体闭包：L2 经 vertex selection，P3 经 L1/P3 内部约束；L9 不入集。
    expect(snapshot.report.copiedEntityIds).toEqual([fixture.L1, fixture.L2, fixture.P3]);
    expect(snapshot.entities.map((entity) => String(entity.id))).toEqual([
      fixture.L1,
      fixture.L2,
      fixture.P3,
    ]);
    expect(snapshot.entities.find((entity) => String(entity.id) === fixture.L2)?.class)
      .toBe('construction');
    // 顶点：只包含复制集 owner 的顶点（L9 顶点不在）。
    expect(snapshot.vertices.map((vertex) => String(vertex.id))).toEqual([
      fixture.v1,
      fixture.v2,
      fixture.v4,
      fixture.v5,
      fixture.v3,
    ]);
    // 约束：4 条内部可解析；跨复制集的 parallel 丢弃并报告。
    expect(snapshot.report.copiedConstraintIds).toEqual([
      fixture.cCoincident,
      fixture.cOrigin,
      fixture.cDim,
      fixture.cAngle,
    ]);
    expect(snapshot.report.droppedConstraints).toEqual([
      { constraintId: fixture.cCross, reason: 'binding-outside-copy-set' },
    ]);
    expect(snapshot.constraints.map((constraint) => String(constraint.id))).toEqual([
      fixture.cCoincident,
      fixture.cOrigin,
      fixture.cDim,
      fixture.cAngle,
    ]);
    // 源 frame 被记录（同平面粘贴依据）。
    expect(snapshot.sourceResolvedFrame).toEqual(XY_FRAME);
    expect(snapshot.sourceSketchId).toBe(SKETCH_ID);
    expect(snapshot.sourceDesignHash).toBe(DESIGN_HASH);
  });

  it('只从可成为完全内部的约束拉入 point；注定丢弃的约束不夹带 point', () => {
    const lineId = cid(900);
    const otherLineId = cid(910);
    const pointId = cid(920);
    const startId = cid(901);
    const endId = cid(902);
    const otherStart = cid(911);
    const otherEnd = cid(912);
    const pointVertex = cid(921);
    const constraintId = cid(950);
    const source = design(
      [
        linePayload(lineId, startId, endId, { x: 0, y: 0 }, { x: 5, y: 0 }),
        linePayload(otherLineId, otherStart, otherEnd, { x: 0, y: 5 }, { x: 5, y: 5 }),
        pointPayload(pointId, pointVertex, { x: 2, y: 2 }),
      ],
      [
        vertexPayload(startId, lineId, 'start', { x: 0, y: 0 }),
        vertexPayload(endId, lineId, 'end', { x: 5, y: 0 }),
        vertexPayload(otherStart, otherLineId, 'start', { x: 0, y: 5 }),
        vertexPayload(otherEnd, otherLineId, 'end', { x: 5, y: 5 }),
        vertexPayload(pointVertex, pointId, 'point', { x: 2, y: 2 }),
      ],
      [
        constraintPayload(constraintId, 'coincident', [
          { ref: { kind: 'entity', entityId: lineId }, role: 'entity' },
          { ref: { kind: 'entity', entityId: otherLineId }, role: 'entity' },
          { ref: { kind: 'vertex', entityId: pointId, vertexId: pointVertex, role: 'point' }, role: 'point' },
        ]),
      ],
    );
    const snapshot = expectSnapshotOk(
      createSketchV2ClipboardSnapshot(source, {
        entries: [{ kind: 'entity', entityId: lineId }],
      }),
    );
    // otherLine 非 point 且在复制集外 → 该约束注定丢弃，point 不被夹带。
    expect(snapshot.report.copiedEntityIds).toEqual([lineId]);
    expect(snapshot.report.copiedConstraintIds).toEqual([]);
    expect(snapshot.report.droppedConstraints).toEqual([
      { constraintId, reason: 'binding-outside-copy-set' },
    ]);
  });

  it('丢弃字段显式报告：constraint origin/sourceOpId/inference/deletable/... 与 entity name；expression/groupId 有意不复制', () => {
    const fixture = closureSourceDesign();
    const snapshot = expectSnapshotOk(
      createSketchV2ClipboardSnapshot(fixture.design, closureSelection(fixture)),
    );
    const fieldsFor = (target: 'entity' | 'constraint', id: string): string[] =>
      snapshot.report.droppedFields
        .filter((entry) => entry.target === target && entry.id === id)
        .map((entry) => entry.field)
        .sort();

    // entity origin 无 createEntity 字段（副本由服务端记为 user），一并报告。
    expect(fieldsFor('entity', fixture.L1)).toEqual(['name', 'origin']);
    expect(fieldsFor('constraint', fixture.cDim)).toEqual([
      'acceptedAsDriven',
      'acceptedConflictIds',
      'deletable',
      'dimension.expression',
      'groupId',
      'inference',
      'origin',
      'sourceOpId',
    ]);
    // 其余保留约束至少报告无字段的 origin（createConstraint 由服务端记 user）。
    expect(fieldsFor('constraint', fixture.cCoincident)).toEqual(['origin']);
    expect(fieldsFor('constraint', fixture.cAngle)).toEqual(['origin']);
    const expression = snapshot.report.droppedFields.find(
      (entry) => entry.target === 'constraint' && entry.id === fixture.cDim
        && entry.field === 'dimension.expression',
    );
    expect(expression?.reason).toBe('intentionally-not-copied');
    const group = snapshot.report.droppedFields.find(
      (entry) => entry.target === 'constraint' && entry.id === fixture.cDim
        && entry.field === 'groupId',
    );
    expect(group?.reason).toBe('intentionally-not-copied');
    const name = snapshot.report.droppedFields.find(
      (entry) => entry.target === 'entity' && entry.id === fixture.L1 && entry.field === 'name',
    );
    expect(name?.reason).toBe('no-field');
  });

  it('constructor-origin entity 可复制但 origin/nominalSource 显式报告为 no-field 丢弃', () => {
    const lineId = cid(1_400);
    const startId = cid(1_401);
    const endId = cid(1_402);
    const source = design(
      [
        {
          id: lineId,
          kind: 'line',
          class: 'normal',
          origin: 'constructor',
          nominalSource: 'user',
          vertexIds: [startId, endId],
          geometry: { kind: 'line', start: { x: 0, y: 0 }, end: { x: 4, y: 0 } },
        },
      ],
      [
        vertexPayload(startId, lineId, 'start', { x: 0, y: 0 }),
        vertexPayload(endId, lineId, 'end', { x: 4, y: 0 }),
      ],
    );
    const snapshot = expectSnapshotOk(
      createSketchV2ClipboardSnapshot(source, {
        entries: [{ kind: 'entity', entityId: lineId }],
      }),
    );
    const fields = snapshot.report.droppedFields
      .filter((entry) => entry.target === 'entity' && entry.id === lineId)
      .map((entry) => `${entry.field}:${entry.reason}`)
      .sort();
    expect(fields).toEqual(['nominalSource:no-field', 'origin:no-field']);

    // 复制仍成功；写入 op 不携带 origin/nominalSource（服务端记 user）。
    const target = emptyTarget();
    const plan = expectPasteOk(planSketchV2ClipboardPaste({ target, snapshot }));
    const request = buildRequest(target, plan, 's4a-clipboard-constructor');
    const op = request.ops[0]!;
    if (op.kind !== 'createEntity') throw new Error('expected createEntity');
    expect(op).not.toHaveProperty('origin');
    expect(op).not.toHaveProperty('nominalSource');
    expect(op.entityClass).toBe('normal');
    expectStrictRoundTrip(request);
  });
});

// =============================================================================
// Paste plan: creation order / constraint remap / dimensions / origin / strict build
// =============================================================================

describe('S4a v2 clipboard paste：单批计划与严格 parser', () => {
  function plannedClosure(): {
    readonly fixture: ClosureFixture;
    readonly target: SketchDesignV2Read;
    readonly snapshot: SketchV2ClipboardSnapshot;
    readonly plan: SketchV2ClipboardPastePlan;
    readonly request: SketchEditRequestV2;
  } {
    const fixture = closureSourceDesign();
    const snapshot = expectSnapshotOk(
      createSketchV2ClipboardSnapshot(fixture.design, closureSelection(fixture)),
    );
    const target = emptyTarget();
    const plan = expectPasteOk(planSketchV2ClipboardPaste({ target, snapshot }));
    const request = buildRequest(target, plan);
    return { fixture, target, snapshot, plan, request };
  }

  it('确定性 op 顺序/keys：3 createEntity(canonical) + 4 createConstraint(canonical)', () => {
    const { fixture, plan, request } = plannedClosure();
    expect(request.ops.map((op) => op.kind)).toEqual([
      'createEntity',
      'createEntity',
      'createEntity',
      'createConstraint',
      'createConstraint',
      'createConstraint',
      'createConstraint',
    ]);
    expect(request.ops.map((op) => op.opId)).toEqual([
      's4a-clipboard-batch:op:1',
      's4a-clipboard-batch:op:2',
      's4a-clipboard-batch:op:3',
      's4a-clipboard-batch:op:4',
      's4a-clipboard-batch:op:5',
      's4a-clipboard-batch:op:6',
      's4a-clipboard-batch:op:7',
    ]);
    const draftKeys = ['v2clip:e1', 'v2clip:e2', 'v2clip:e3', 'v2clip:c1', 'v2clip:c2', 'v2clip:c3', 'v2clip:c4'];
    for (const [index, draftKey] of draftKeys.entries()) {
      expect(request.ops[index]).toMatchObject({ draftKey });
    }
    // entityClass 复制源类；几何保持目标局部坐标（frame 一致，无世界变换）。
    expect(request.ops[0]).toMatchObject({
      kind: 'createEntity',
      entityClass: 'normal',
      geometry: { kind: 'line', start: { x: 0, y: 0 }, end: { x: 10, y: 0 } },
    });
    expect(request.ops[1]).toMatchObject({
      kind: 'createEntity',
      entityClass: 'construction',
      geometry: { kind: 'line', start: { x: 0, y: 10 }, end: { x: 10, y: 10 } },
    });
    expect(request.ops[2]).toMatchObject({
      kind: 'createEntity',
      entityClass: 'normal',
      geometry: { kind: 'point', position: { x: 10, y: 0 } },
    });
    // entityDrafts 只用于 entity idMap 定位；计划不读取 vertex idMap。
    expect(plan.report.entityDrafts).toEqual([
      { sourceEntityId: fixture.L1, draftKey: 'v2clip:e1' },
      { sourceEntityId: fixture.L2, draftKey: 'v2clip:e2' },
      { sourceEntityId: fixture.P3, draftKey: 'v2clip:e3' },
    ]);
    // 定位面只有 entity/constraint drafts（不提供 vertex draft 映射）。
    expect(Object.keys(plan.report).sort()).toEqual([
      'attachmentCount',
      'constraintDrafts',
      'copiedConstraintIds',
      'copiedEntityIds',
      'droppedConstraints',
      'droppedFields',
      'entityDrafts',
      'sourceSketchId',
    ]);
    expect(plan.report.copiedEntityIds).toEqual([fixture.L1, fixture.L2, fixture.P3]);
    expect(plan.report.copiedConstraintIds).toEqual([
      fixture.cCoincident,
      fixture.cOrigin,
      fixture.cDim,
      fixture.cAngle,
    ]);
    expect(plan.report.droppedConstraints).toEqual([
      { constraintId: fixture.cCross, reason: 'binding-outside-copy-set' },
    ]);
  });

  it('约束重映射：entity→draftEntity、vertex→draftVertex、origin 保留、role/side 复制', () => {
    const { fixture, request } = plannedClosure();

    const coincident = request.ops[3]!;
    if (coincident.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(coincident.constraintKind).toBe('coincident');
    expect(coincident.bindings).toEqual([
      {
        ref: { kind: 'draftVertex', draftKey: 'v2clip:e1', role: 'end' },
        role: 'point',
      },
      {
        ref: { kind: 'draftVertex', draftKey: 'v2clip:e3', role: 'point' },
        role: 'point',
      },
    ]);

    // origin binding 原样保留（目标设计内解析）+ side 逐字复制。
    const origin = request.ops[4]!;
    if (origin.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(origin.bindings).toEqual([
      {
        ref: { kind: 'draftVertex', draftKey: 'v2clip:e1', role: 'start' },
        role: 'point',
      },
      { ref: { kind: 'origin' }, role: 'point', side: 'end' },
    ]);

    // 尺寸：minimumDistance 的 subfamily/driving/minimumDistanceForm/nominal/
    // tolerance 复制；expression 与 groupId 不进入 op。
    const dimension = request.ops[5]!;
    if (dimension.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(dimension.constraintKind).toBe('dimension');
    expect(dimension.bindings).toEqual([
      { ref: { kind: 'draftEntity', draftKey: 'v2clip:e1' }, role: 'entity' },
      { ref: { kind: 'draftEntity', draftKey: 'v2clip:e3' }, role: 'entity' },
    ]);
    expect(dimension.dimension).toEqual({
      subfamily: 'minimumDistance',
      driving: true,
      minimumDistanceForm: 'two-entities',
      nominal: { value: 5, unit: 'mm', dimension: { length: 1 } },
      tolerance: { precision: 1, type: 'default' },
    });
    expect(dimension.dimension).not.toHaveProperty('expression');
    expect(dimension).not.toHaveProperty('groupId');

    // angle branch 复制。
    const angle = request.ops[6]!;
    if (angle.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(angle.dimension).toMatchObject({
      subfamily: 'angle',
      driving: true,
      branch: 'acute',
    });
    expect(angle.bindings).toEqual([
      { ref: { kind: 'draftEntity', draftKey: 'v2clip:e1' }, role: 'entity' },
      { ref: { kind: 'draftEntity', draftKey: 'v2clip:e2' }, role: 'entity' },
    ]);

    // 完整 request 经 shared 严格 parser round-trip（含 base pins）。
    expectStrictRoundTrip(request);
    expect(request.baseRevision).toBe(3);
    expect(request.baseDesignHash).toBe(DESIGN_HASH);
    expect(request.baseJournalSeq).toBe(7);
    expect(fixture.L1).toBe(cid(100));
  });

  it('continuity 只复制到 tangent/curvature/flow（tangent=G1）', () => {
    const lineA = cid(1_200);
    const lineB = cid(1_210);
    const aStart = cid(1_201);
    const aEnd = cid(1_202);
    const bStart = cid(1_211);
    const bEnd = cid(1_212);
    const tangentId = cid(1_300);
    const source = design(
      [
        linePayload(lineA, aStart, aEnd, { x: 0, y: 0 }, { x: 5, y: 0 }),
        linePayload(lineB, bStart, bEnd, { x: 5, y: 0 }, { x: 5, y: 5 }),
      ],
      [
        vertexPayload(aStart, lineA, 'start', { x: 0, y: 0 }),
        vertexPayload(aEnd, lineA, 'end', { x: 5, y: 0 }),
        vertexPayload(bStart, lineB, 'start', { x: 5, y: 0 }),
        vertexPayload(bEnd, lineB, 'end', { x: 5, y: 5 }),
      ],
      [
        constraintPayload(tangentId, 'tangent', [
          { ref: { kind: 'entity', entityId: lineA }, role: 'entity' },
          { ref: { kind: 'entity', entityId: lineB }, role: 'entity' },
        ], { continuity: 'G1' }),
      ],
    );
    const snapshot = expectSnapshotOk(
      createSketchV2ClipboardSnapshot(source, {
        entries: [
          { kind: 'entity', entityId: lineA },
          { kind: 'entity', entityId: lineB },
        ],
      }),
    );
    const target = emptyTarget();
    const plan = expectPasteOk(planSketchV2ClipboardPaste({ target, snapshot }));
    const request = buildRequest(target, plan, 's4a-clipboard-continuity');
    const op = request.ops[2]!;
    if (op.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(op.constraintKind).toBe('tangent');
    expect(op.continuity).toBe('G1');
    expectStrictRoundTrip(request);
  });

  it('预览：使用 preview: 占位 id，不修改目标设计；新实体/顶点/约束被投影', () => {
    const { target, plan } = plannedClosure();
    expect(plan.previewDesign).not.toBe(target);
    expect(target.definition.entities).toHaveLength(0);
    expect(plan.previewDesign.definition.entities.map((entity) => String(entity.id))).toEqual([
      'preview:v2clip:e1',
      'preview:v2clip:e2',
      'preview:v2clip:e3',
    ]);
    expect(plan.previewDesign.definition.vertices.map((vertex) => String(vertex.id))).toEqual([
      'preview:v2clip:e1:start',
      'preview:v2clip:e1:end',
      'preview:v2clip:e2:start',
      'preview:v2clip:e2:end',
      'preview:v2clip:e3:point',
    ]);
    expect(plan.previewDesign.definition.constraints.map((constraint) => String(constraint.id))).toEqual([
      'preview:v2clip:c1',
      'preview:v2clip:c2',
      'preview:v2clip:c3',
      'preview:v2clip:c4',
    ]);
    // 预览中的 origin binding 仍是 origin（不伪造实体）。
    const originPreview = plan.previewDesign.definition.constraints.find(
      (constraint) => String(constraint.id) === 'preview:v2clip:c2',
    );
    expect(originPreview?.bindings[1]?.ref).toEqual({ kind: 'origin' });
  });
});

// =============================================================================
// Shared vertex replay: canonical order where a co-owner sorts first
// =============================================================================

describe('S4a v2 clipboard paste：共享顶点 lineage 重放', () => {
  it('非 root co-owner 排序在前 → 它自建顶点，root 用 vertexAttachments 指向更早 draft（无前向引用）', () => {
    const fixture = sharedVertexDesign();
    const snapshot = expectSnapshotOk(
      createSketchV2ClipboardSnapshot(fixture.design, {
        entries: [
          { kind: 'entity', entityId: fixture.coOwner },
          { kind: 'entity', entityId: fixture.root },
        ],
      }),
    );
    // canonical 创建顺序：coOwner(400) 先于 root(500)。
    expect(snapshot.report.copiedEntityIds).toEqual([fixture.coOwner, fixture.root]);

    const target = emptyTarget();
    const plan = expectPasteOk(planSketchV2ClipboardPaste({ target, snapshot }));
    const request = buildRequest(target, plan, 's4a-clipboard-shared');
    if (request.ops[0]?.kind !== 'createEntity' || request.ops[1]?.kind !== 'createEntity')
      throw new Error('expected two createEntity ops');

    // 最早创建的 co-owner 自己没有附件（它建立共享顶点）。
    expect(request.ops[0].draftKey).toBe('v2clip:e1');
    expect(request.ops[0].vertexAttachments).toBeUndefined();
    // 源 lineage root 后创建并 attach 到 co-owner 的 draftVertex（不引用未来 draft）。
    expect(request.ops[1].draftKey).toBe('v2clip:e2');
    expect(request.ops[1].vertexAttachments).toEqual([
      {
        role: 'end',
        target: { kind: 'draftVertex', draftKey: 'v2clip:e1', role: 'start' },
      },
    ]);
    expect(plan.report.attachmentCount).toBe(1);

    // 引用共享顶点的约束重映射到 root 的 draftKey（同一被附件复用的顶点）。
    const fix = request.ops[2]!;
    if (fix.kind !== 'createConstraint') throw new Error('expected createConstraint');
    expect(fix.bindings).toEqual([
      { ref: { kind: 'draftVertex', draftKey: 'v2clip:e2', role: 'end' }, role: 'point' },
    ]);
    expectStrictRoundTrip(request);

    // 预览顶点：lineage root 是后创建的 root；sharedOwners 指向它。
    const previewShared = plan.previewDesign.definition.vertices.find(
      (vertex) => String(vertex.id) === 'preview:v2clip:e1:start',
    );
    expect(previewShared?.ownerEntityId).toBe('preview:v2clip:e1');
    expect(previewShared?.sharedOwners).toEqual([
      { entityId: 'preview:v2clip:e2', role: 'end' },
    ]);
  });
});

// =============================================================================
// Failure matrix
// =============================================================================

describe('S4a v2 clipboard：失败矩阵（稳定码/零提交面）', () => {
  it('empty selection → empty', () => {
    const fixture = closureSourceDesign();
    const result = createSketchV2ClipboardSnapshot(fixture.design, { entries: [] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issue.code).toBe('web-sketch-v2-clipboard/empty');
  });

  it('未知 entity/未拥有 vertex/不可写 kind → unsupported-selection', () => {
    const fixture = closureSourceDesign();
    const unknown = createSketchV2ClipboardSnapshot(fixture.design, {
      entries: [{ kind: 'entity', entityId: cid(999) }],
    });
    expect(unknown.ok).toBe(false);
    if (!unknown.ok)
      expect(unknown.issue.code).toBe('web-sketch-v2-clipboard/unsupported-selection');

    const notOwned = createSketchV2ClipboardSnapshot(fixture.design, {
      entries: [{ kind: 'vertex', entityId: fixture.L1, vertexId: fixture.v3 }],
    });
    expect(notOwned.ok).toBe(false);
    if (!notOwned.ok) {
      expect(notOwned.issue.code).toBe('web-sketch-v2-clipboard/unsupported-selection');
      expect(notOwned.issue.reason).toBe('vertex-not-owned');
    }

    const ellipseId = cid(800);
    const ellipseDesign = design([ellipsePayload(ellipseId)], []);
    const unsupported = createSketchV2ClipboardSnapshot(ellipseDesign, {
      entries: [{ kind: 'entity', entityId: ellipseId }],
    });
    expect(unsupported.ok).toBe(false);
    if (!unsupported.ok) {
      expect(unsupported.issue.code).toBe('web-sketch-v2-clipboard/unsupported-selection');
      expect(unsupported.issue.reason).toBe('unsupported-entity-kind');
    }
  });

  it('external entity → external-reference；relation entity → relation-entity', () => {
    const externalEntityId = cid(700);
    const externalRefId = cid(701);
    const externalDesign = design(
      [linePayload(externalEntityId, cid(702), cid(703), { x: 0, y: 0 }, { x: 1, y: 0 }, {
        origin: 'projected',
        externalRefId,
      })],
      [
        vertexPayload(cid(702), externalEntityId, 'start', { x: 0, y: 0 }),
        vertexPayload(cid(703), externalEntityId, 'end', { x: 1, y: 0 }),
      ],
      [],
      { externalRefs: [externalRefPayload(externalRefId, externalEntityId)] },
    );
    const external = createSketchV2ClipboardSnapshot(externalDesign, {
      entries: [{ kind: 'entity', entityId: externalEntityId }],
    });
    expect(external.ok).toBe(false);
    if (!external.ok)
      expect(external.issue.code).toBe('web-sketch-v2-clipboard/external-reference');

    const relationEntityId = cid(710);
    const relationVertexId = cid(711);
    const relationDesign = design(
      [pointPayload(relationEntityId, relationVertexId, { x: 2, y: 2 }, { origin: 'relation' })],
      [vertexPayload(relationVertexId, relationEntityId, 'point', { x: 2, y: 2 })],
    );
    const relation = createSketchV2ClipboardSnapshot(relationDesign, {
      entries: [{ kind: 'entity', entityId: relationEntityId }],
    });
    expect(relation.ok).toBe(false);
    if (!relation.ok)
      expect(relation.issue.code).toBe('web-sketch-v2-clipboard/relation-entity');
  });

  it('约束级 external binding 只丢弃该约束并报告（不是整单失败）', () => {
    const lineId = cid(730);
    const startId = cid(731);
    const endId = cid(732);
    const constraintId = cid(733);
    const lineDesign = design(
      [linePayload(lineId, startId, endId, { x: 0, y: 0 }, { x: 3, y: 0 })],
      [
        vertexPayload(startId, lineId, 'start', { x: 0, y: 0 }),
        vertexPayload(endId, lineId, 'end', { x: 3, y: 0 }),
      ],
      [
        constraintPayload(constraintId, 'coincident', [
          { ref: { kind: 'entity', entityId: lineId }, role: 'entity' },
          { ref: { kind: 'external', ref: planeRefPayload() }, role: 'entity' },
        ]),
      ],
    );
    const snapshot = expectSnapshotOk(
      createSketchV2ClipboardSnapshot(lineDesign, {
        entries: [{ kind: 'entity', entityId: lineId }],
      }),
    );
    expect(snapshot.report.copiedConstraintIds).toEqual([]);
    expect(snapshot.report.droppedConstraints).toEqual([
      { constraintId, reason: 'external-binding' },
    ]);
    // 复制仍可粘贴（仅几何）。
    expect(planSketchV2ClipboardPaste({
      target: emptyTarget(),
      snapshot,
    }).ok).toBe(true);
  });

  it('design-not-v2（copy 与 paste）', () => {
    const fixture = closureSourceDesign();
    const copy = createSketchV2ClipboardSnapshot(
      { kind: 'unavailable' } as unknown as SketchDesignV2Read,
      closureSelection(fixture),
    );
    expect(copy.ok).toBe(false);
    if (!copy.ok) expect(copy.issue.code).toBe('web-sketch-v2-clipboard/design-not-v2');

    const snapshot = expectSnapshotOk(
      createSketchV2ClipboardSnapshot(fixture.design, closureSelection(fixture)),
    );
    const paste = planSketchV2ClipboardPaste({
      target: { kind: 'unavailable' } as unknown as SketchDesignV2Read,
      snapshot,
    });
    expect(paste.ok).toBe(false);
    if (!paste.ok) expect(paste.issue.code).toBe('web-sketch-v2-clipboard/design-not-v2');
  });

  it('浅 v2 信封/缺 definition.plane.resolvedFrame → design-not-v2，不抛异常', () => {
    const fixture = closureSourceDesign();
    const selection = closureSelection(fixture);
    const shallow = { kind: 'v2', paramsVersion: 2 } as unknown as SketchDesignV2Read;

    expect(() => createSketchV2ClipboardSnapshot(shallow, selection)).not.toThrow();
    const copy = createSketchV2ClipboardSnapshot(shallow, selection);
    expect(copy.ok).toBe(false);
    if (!copy.ok) expect(copy.issue.code).toBe('web-sketch-v2-clipboard/design-not-v2');

    // definition 存在但缺 plane.resolvedFrame：克隆 frame 前必须 fail-closed。
    const missingFrame = {
      kind: 'v2',
      sketchId: SKETCH_ID,
      paramsVersion: 2,
      sketchRevision: 3,
      designHash: DESIGN_HASH,
      journalSeq: 7,
      definition: {
        sketchId: SKETCH_ID,
        paramsVersion: 2,
        plane: { ref: planeRefPayload() },
        unitSystem: { length: 'mm', angle: 'rad' },
        entities: [],
        vertices: [],
        constraints: [],
        externalRefs: [],
        origin: { featureInstanceId: FEATURE_ID },
      },
    } as unknown as SketchDesignV2Read;
    expect(() => createSketchV2ClipboardSnapshot(missingFrame, selection)).not.toThrow();
    const missingFrameCopy = createSketchV2ClipboardSnapshot(missingFrame, selection);
    expect(missingFrameCopy.ok).toBe(false);
    if (!missingFrameCopy.ok)
      expect(missingFrameCopy.issue.code).toBe('web-sketch-v2-clipboard/design-not-v2');

    // paste target 同样不抛异常并稳定 fail-closed。
    const snapshot = expectSnapshotOk(createSketchV2ClipboardSnapshot(fixture.design, selection));
    expect(() => planSketchV2ClipboardPaste({ target: shallow, snapshot })).not.toThrow();
    const paste = planSketchV2ClipboardPaste({ target: shallow, snapshot });
    expect(paste.ok).toBe(false);
    if (!paste.ok) expect(paste.issue.code).toBe('web-sketch-v2-clipboard/design-not-v2');
  });

  it('target pin 不匹配 → base-stale（零规划）', () => {
    const fixture = closureSourceDesign();
    const snapshot = expectSnapshotOk(
      createSketchV2ClipboardSnapshot(fixture.design, closureSelection(fixture)),
    );
    const target = emptyTarget();
    const staleHash = planSketchV2ClipboardPaste({
      target,
      snapshot,
      expectedTarget: { designHash: `sha256:${'c'.repeat(64)}` },
    });
    expect(staleHash.ok).toBe(false);
    if (!staleHash.ok) {
      expect(staleHash.issue.code).toBe('web-sketch-v2-clipboard/base-stale');
      expect(staleHash.issue.reason).toBe('stale-design-hash');
    }
    const staleRevision = planSketchV2ClipboardPaste({
      target,
      snapshot,
      expectedTarget: { sketchRevision: 99 },
    });
    expect(staleRevision.ok).toBe(false);
    if (!staleRevision.ok)
      expect(staleRevision.issue.code).toBe('web-sketch-v2-clipboard/base-stale');
  });

  it('frame 不一致/非法 → plane-mismatch；容差内同 frame 允许', () => {
    const fixture = closureSourceDesign();
    const snapshot = expectSnapshotOk(
      createSketchV2ClipboardSnapshot(fixture.design, closureSelection(fixture)),
    );

    const shifted = planSketchV2ClipboardPaste({
      target: emptyTarget({
        ...XY_FRAME,
        origin: { x: 1, y: 0, z: 0 },
      }),
      snapshot,
    });
    expect(shifted.ok).toBe(false);
    if (!shifted.ok) {
      expect(shifted.issue.code).toBe('web-sketch-v2-clipboard/plane-mismatch');
      expect(shifted.issue.reason).toBe('frame-mismatch');
    }

    const invalidTarget = planSketchV2ClipboardPaste({
      target: emptyTarget({
        ...XY_FRAME,
        normal: { x: 0, y: 0, z: 0 },
      }),
      snapshot,
    });
    expect(invalidTarget.ok).toBe(false);
    if (!invalidTarget.ok) {
      expect(invalidTarget.issue.code).toBe('web-sketch-v2-clipboard/plane-mismatch');
      expect(invalidTarget.issue.reason).toBe('invalid-frame');
    }

    const withinTolerance = planSketchV2ClipboardPaste({
      target: emptyTarget({
        ...XY_FRAME,
        origin: { x: FRAME_TOLERANCE / 10, y: 0, z: 0 },
      }),
      snapshot,
    });
    expect(withinTolerance.ok).toBe(true);

    // 源 frame 非法（设计 parser 只查有限，不查正交）同样 fail-closed。
    const invalidSourceEntity = cid(720);
    const invalidSourceVertex = cid(721);
    const invalidSourceDesign = design(
      [pointPayload(invalidSourceEntity, invalidSourceVertex, { x: 0, y: 0 })],
      [vertexPayload(invalidSourceVertex, invalidSourceEntity, 'point', { x: 0, y: 0 })],
      [],
      { frame: { ...XY_FRAME, normal: { x: 0, y: 0, z: 0 } } },
    );
    const invalidSourceSnapshot = expectSnapshotOk(
      createSketchV2ClipboardSnapshot(invalidSourceDesign, {
        entries: [{ kind: 'entity', entityId: invalidSourceEntity }],
      }),
    );
    const invalidSourcePaste = planSketchV2ClipboardPaste({
      target: emptyTarget(),
      snapshot: invalidSourceSnapshot,
    });
    expect(invalidSourcePaste.ok).toBe(false);
    if (!invalidSourcePaste.ok) {
      expect(invalidSourcePaste.issue.code).toBe('web-sketch-v2-clipboard/plane-mismatch');
      expect(invalidSourcePaste.issue.reason).toBe('invalid-frame');
    }
  });
});

// =============================================================================
// Caps
// =============================================================================

describe('S4a v2 clipboard：批上限 fail-closed', () => {
  it('> 1000 ops → too-large', () => {
    const count = SKETCH_EDIT_MAX_OPS_V2 + 1;
    const entities: Record<string, unknown>[] = [];
    const vertices: Record<string, unknown>[] = [];
    const entries: SketchV2ClipboardSelection['entries'][number][] = [];
    for (let index = 0; index < count; index += 1) {
      const entityId = cid(10_000 + index);
      const vertexId = cid(20_000 + index);
      entities.push(pointPayload(entityId, vertexId, { x: index, y: 0 }));
      vertices.push(vertexPayload(vertexId, entityId, 'point', { x: index, y: 0 }));
      entries.push({ kind: 'entity', entityId });
    }
    const copied = createSketchV2ClipboardSnapshot(design(entities, vertices), { entries });
    expect(copied.ok).toBe(true);
    if (!copied.ok) return;
    const result = planSketchV2ClipboardPaste({
      target: emptyTarget(),
      snapshot: copied.snapshot,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issue.code).toBe('web-sketch-v2-clipboard/too-large');
  });

  it('constraint bindings > 256 → too-large', () => {
    const lineCount = SKETCH_EDIT_MAX_BINDINGS_V2 + 1;
    const entities: Record<string, unknown>[] = [];
    const vertices: Record<string, unknown>[] = [];
    const entries: SketchV2ClipboardSelection['entries'][number][] = [];
    const bindings: unknown[] = [];
    for (let index = 0; index < lineCount; index += 1) {
      const entityId = cid(30_000 + index);
      const startId = cid(31_000 + index * 2);
      const endId = cid(31_001 + index * 2);
      entities.push(linePayload(entityId, startId, endId, { x: 0, y: index }, { x: 1, y: index }));
      vertices.push(vertexPayload(startId, entityId, 'start', { x: 0, y: index }));
      vertices.push(vertexPayload(endId, entityId, 'end', { x: 1, y: index }));
      entries.push({ kind: 'entity', entityId });
      bindings.push({ ref: { kind: 'entity', entityId }, role: 'entity' });
    }
    const constraints = [constraintPayload(cid(32_000), 'parallel', bindings)];
    const copied = createSketchV2ClipboardSnapshot(design(entities, vertices, constraints), { entries });
    expect(copied.ok).toBe(true);
    if (!copied.ok) return;
    const result = planSketchV2ClipboardPaste({
      target: emptyTarget(),
      snapshot: copied.snapshot,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issue.code).toBe('web-sketch-v2-clipboard/too-large');
  });

  it('fitSpline > 4096 fit points → too-large', () => {
    const splineId = cid(50_000);
    const points = Array.from({ length: 4_097 }, (_, index) => ({ x: index, y: 0 }));
    const source = design([
      {
        id: splineId,
        kind: 'fitSpline',
        class: 'normal',
        origin: 'user',
        vertexIds: [],
        geometry: { kind: 'fitSpline', points, closed: false },
      },
    ], []);
    const result = createSketchV2ClipboardSnapshot(source, {
      entries: [{ kind: 'entity', entityId: splineId }],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issue.code).toBe('web-sketch-v2-clipboard/too-large');
  });

  it('entity shared vertices > 32 attachments → too-large', () => {
    const sharedCount = SKETCH_EDIT_MAX_VERTEX_ATTACHMENTS_V2 + 1;
    const splineId = cid(41_000);
    const entities: Record<string, unknown>[] = [];
    const vertices: Record<string, unknown>[] = [];
    const entries: SketchV2ClipboardSelection['entries'][number][] = [];
    const vertexIds: string[] = [];
    const points: Point[] = [];
    for (let index = 0; index < sharedCount; index += 1) {
      const pointEntityId = cid(40_000 + index);
      const vertexId = cid(42_000 + index);
      vertexIds.push(vertexId);
      points.push({ x: index, y: 0 });
      entities.push(pointPayload(pointEntityId, vertexId, { x: index, y: 0 }, {
        entityClass: 'construction',
      }));
      vertices.push(vertexPayload(vertexId, pointEntityId, 'point', { x: index, y: 0 }, [
        { entityId: splineId, role: { fitPoint: index } },
      ]));
      entries.push({ kind: 'entity', entityId: pointEntityId });
    }
    entities.push({
      id: splineId,
      kind: 'fitSpline',
      class: 'normal',
      origin: 'user',
      vertexIds,
      geometry: { kind: 'fitSpline', points, closed: false },
    });
    entries.push({ kind: 'entity', entityId: splineId });

    const copied = createSketchV2ClipboardSnapshot(design(entities, vertices), { entries });
    expect(copied.ok).toBe(true);
    if (!copied.ok) return;
    const result = planSketchV2ClipboardPaste({
      target: emptyTarget(),
      snapshot: copied.snapshot,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issue.code).toBe('web-sketch-v2-clipboard/too-large');
  });
});

// =============================================================================
// Purity / zero commit / one batch
// =============================================================================

describe('S4a v2 clipboard：纯函数与提交边界', () => {
  it('冻结输入不变；快照/计划都是纯数据；失败零 applyV2Edit', async () => {
    const fixture = closureSourceDesign();
    deepFreeze(fixture.design);
    const selection = closureSelection(fixture);
    deepFreeze(selection);
    const snapshot = expectSnapshotOk(createSketchV2ClipboardSnapshot(fixture.design, selection));
    const beforeDesign = JSON.stringify(fixture.design);
    const beforeSnapshot = JSON.stringify(snapshot);

    const target = emptyTarget();
    deepFreeze(target);
    const result = planSketchV2ClipboardPaste({ target, snapshot });
    expect(result.ok).toBe(true);
    expect(JSON.stringify(fixture.design)).toBe(beforeDesign);
    expect(JSON.stringify(snapshot)).toBe(beforeSnapshot);
    expect(JSON.stringify(target)).not.toContain('preview:');

    // 失败路径：调用方只有在 plan.ok 时才提交，因此零 applyV2Edit。
    const failure = planSketchV2ClipboardPaste({
      target: emptyTarget({
        ...XY_FRAME,
        origin: { x: 5, y: 0, z: 0 },
      }),
      snapshot,
    });
    let attempts = 0;
    if (failure.ok) {
      await commitSketchV2EditPlan({
        async applyV2Edit(): Promise<SketchV2EditOutcome> {
          attempts += 1;
          return successOutcome(target);
        },
      }, failure.plan);
    }
    expect(failure.ok).toBe(false);
    expect(attempts).toBe(0);
  });

  it('成功计划一次提交 = 一次 applyV2Edit = 一个批次', async () => {
    const fixture = closureSourceDesign();
    const snapshot = expectSnapshotOk(
      createSketchV2ClipboardSnapshot(fixture.design, closureSelection(fixture)),
    );
    const target = emptyTarget();
    const result = expectPasteOk(planSketchV2ClipboardPaste({ target, snapshot }));

    let attempts = 0;
    let batches = 0;
    const entityId = (seed: number): SketchEditIdMapEntryV2['stableId'] =>
      cid(seed) as unknown as SketchEditIdMapEntryV2['stableId'];
    const outcome: SketchV2EditSuccessOutcome = {
      ...successOutcome(target),
      idMap: [
        { draftKey: 'v2clip:e1', stableId: entityId(701), kind: 'entity' },
        { draftKey: 'v2clip:e2', stableId: entityId(702), kind: 'entity' },
        { draftKey: 'v2clip:e3', stableId: entityId(703), kind: 'entity' },
        // vertex/constraint 条目存在也不参与实体定位（O-4）。
        { draftKey: 'v2clip:shared-vertex', stableId: entityId(704), kind: 'vertex' },
      ],
    };
    const commit = await commitSketchV2EditPlan({
      async applyV2Edit(input): Promise<SketchV2EditOutcome> {
        attempts += 1;
        const builder = createSketchEditBatch(target, { batchId: 's4a-clipboard-commit' });
        input(builder);
        builder.build();
        batches += 1;
        return outcome;
      },
    }, result);
    expect(commit.ok).toBe(true);
    expect(attempts).toBe(1);
    expect(batches).toBe(1);

    // 提交后只用 idMap entity 条目 + entityDrafts 定位；vertex 条目被忽略。
    expect(resolveSketchV2ClipboardPastedEntities(result, outcome.idMap)).toEqual([
      { sourceEntityId: fixture.L1, entityId: cid(701) },
      { sourceEntityId: fixture.L2, entityId: cid(702) },
      { sourceEntityId: fixture.P3, entityId: cid(703) },
    ]);
    // 缺任一 entity 条目 → undefined（fail-closed，不猜）。
    expect(resolveSketchV2ClipboardPastedEntities(result, outcome.idMap.slice(0, 2))).toBeUndefined();
  });
});

// =============================================================================
// Session store
// =============================================================================

describe('S4a v2 clipboard session store', () => {
  it('has/get/set/clear（纯内存）且与 legacy 剪贴板隔离', () => {
    const fixture = closureSourceDesign();
    const snapshot = expectSnapshotOk(
      createSketchV2ClipboardSnapshot(fixture.design, closureSelection(fixture)),
    );

    clearSketchClipboard();
    const store = new SketchV2ClipboardStore();
    expect(store.has()).toBe(false);
    expect(store.get()).toBeUndefined();

    store.set(snapshot);
    expect(store.has()).toBe(true);
    expect(store.get()).toBe(snapshot);
    // 设置 v2 会话剪贴板不会填充 legacy 剪贴板。
    expect(hasSketchClipboard()).toBe(false);

    // 默认会话实例与显式 store 相互独立。
    expect(sketchV2ClipboardSession.has()).toBe(false);
    sketchV2ClipboardSession.set(snapshot);
    expect(sketchV2ClipboardSession.has()).toBe(true);
    expect(store.has()).toBe(true);
    sketchV2ClipboardSession.clear();
    expect(sketchV2ClipboardSession.has()).toBe(false);
    expect(store.has()).toBe(true);

    store.clear();
    expect(store.has()).toBe(false);
  });
});
