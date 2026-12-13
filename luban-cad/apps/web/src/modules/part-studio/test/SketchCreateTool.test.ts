/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * M6-a T5：草图绘制工具 buildShape 纯逻辑单测（线/矩形/圆/3点弧四件）。
 * 测试触达法：子类拓宽 protected 可见性（TS 合法收窄面），直击形状构造——
 * 不实例化 IModelApp 环境。状态机面（onDataButtonDown 乐观提交/拒收回滚/toast）
 * 依赖 AccuSnap/通知桥运行态，归 T8 真实栈冒烟验证（诚实登记：本文件不覆盖）。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Point3d } from '@itwin/core-geometry';
import type { BeButtonEvent } from '@itwin/core-frontend';

/** 假视口（2026-11-16 W11）：缺省草图平面 = XY@z=0；视口坐标 (x,y) 即局部
 * (u,v)，worldToView 恒等——只钉工具的投影/配对，不碰真实渲染。 */
const mockViewManager = vi.hoisted(() => ({ selectedView: undefined as unknown }));

vi.mock('@itwin/core-frontend', () => {
  class Tool {
    public static toolId = '';
    public static iconSpec = '';
    public static namespace = '';
    public get toolId(): string { return (this.constructor as typeof Tool).toolId; }
    public get iconSpec(): string { return (this.constructor as typeof Tool).iconSpec; }
    public get isDynamicsStarted(): boolean { return true; }
    public async run(): Promise<boolean> { return true; }
    public async exitTool(): Promise<void> { /* noop */ }
    public async onPostInstall(): Promise<void> { /* noop */ }
    public async onCleanup(): Promise<void> { /* noop */ }
    public async onMouseMotion(_ev: unknown): Promise<void> { /* noop */ }
    public beginDynamics(): void { /* noop */ }
    public endDynamics(): void { /* noop */ }
    public initLocateElements(..._args: unknown[]): void { /* noop */ }
    public requireWriteableTarget(): boolean { return true; }
  }
  class PrimitiveTool extends Tool { /* 空白基类：只做生命周期占位 */ }

  return {
    Tool,
    PrimitiveTool,
    IModelApp: {
      viewManager: mockViewManager,
      accuSnap: undefined,
      tools: { register: vi.fn() },
      notifications: {
        outputPrompt: vi.fn(),
        outputMessage: vi.fn(),
        setToolAssistance: vi.fn(),
      },
    },
    EventHandled: { Yes: 1, No: 0 },
    GraphicType: { WorldOverlay: 1 },
    NotifyMessageDetails: class {
      constructor(public priority: unknown, public message: unknown) { /* 可观测 toast */ }
    },
    OutputMessagePriority: { None: 0, Error: 10, Warning: 11, Info: 12 },
    ToolAssistance: {
      inputsLabel: '',
      createInstruction: (...args: unknown[]) => args,
      createSection: (...args: unknown[]) => args,
      createInstructions: (...args: unknown[]) => args,
    },
    ToolAssistanceImage: { LeftClick: 0 },
    ToolAssistanceInputMethod: { Mouse: 0 },
  };
});

// R2-WEB（review2 P1）：草图写门替身——工具经模块级 accessor 读取活动草图
// 与 readBlockedReason；单测可改写。
const sketchSystemRef = vi.hoisted(() => ({ current: undefined as unknown }));
vi.mock('../hooks/useSketchSystem.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../hooks/useSketchSystem.js')>()),
  getSketchSystem: () => sketchSystemRef.current,
}));

import { IModelApp, OutputMessagePriority } from '@itwin/core-frontend';
import {
  clearSketchToolFeedback,
  getSketchToolFeedback,
} from '../tools/sketch/sketch-tool-feedback.js';
import type {
  SketchToolEdgeLabel,
  SketchToolFeedback,
  SketchToolPointLabel,
} from '../tools/sketch/sketch-tool-feedback.js';
import type { SketchPoint2 } from '../tools/sketch/sketch-plane.js';
import { sketchPointLabelCenter } from '../tools/sketch/sketch-edge-labels.js';
import { formatSketchLiveNumber } from '../tools/sketch/sketch-live-measures.js';
import {
  SketchArc3PointTool,
  SketchBezierTool,
  SketchCenterArcTool,
  SketchCenterCircleTool,
  SketchCenterRectangleTool,
  SketchCreateTool,
  SketchLineTool,
  SketchMidlineTool,
  SketchPerimeterCircleTool,
  SketchInscribedPolygonTool,
  SketchCircumscribedPolygonTool,
  SketchRectangleTool,
  SketchSplineTool,
  withConstructionMode,
} from '../tools/sketch/SketchCreateTool.js';

/** 子类拓宽 protected buildShape 的测试触达口。 */
class TestableLine extends SketchLineTool {
  public callBuildShape(points: SketchPoint2[]) { return this.buildShape(points); }
}
class TestableRect extends SketchRectangleTool {
  public callBuildShape(points: SketchPoint2[]) { return this.buildShape(points); }
}
class TestableMidline extends SketchMidlineTool {
  public callBuildShape(points: SketchPoint2[]) { return this.buildShape(points); }
  public callContinue(points: SketchPoint2[]) { return this.continueAnchors(points); }
}
class TestableLineContinue extends SketchLineTool {
  public callContinue(points: SketchPoint2[]) { return this.continueAnchors(points); }
}
class TestableCircle extends SketchCenterCircleTool {
  public callBuildShape(points: SketchPoint2[]) { return this.buildShape(points); }
}
class TestablePerimeterCircle extends SketchPerimeterCircleTool {
  public callBuildShape(points: SketchPoint2[]) { return this.buildShape(points); }
}
class TestableInscribedPolygon extends SketchInscribedPolygonTool {
  public callBuildShape(points: SketchPoint2[]) { return this.buildShape(points); }
}
class TestableCircumscribedPolygon extends SketchCircumscribedPolygonTool {
  public callBuildShape(points: SketchPoint2[]) { return this.buildShape(points); }
}
class TestableArc extends SketchArc3PointTool {
  public callBuildShape(points: SketchPoint2[]) { return this.buildShape(points); }
}
class TestableSpline extends SketchSplineTool {
  public callBuildShape(points: SketchPoint2[]) { return this.buildShape(points); }
}

describe('M6-a T5：SketchLineTool buildShape（v1.19 内联端点）', () => {
  it('2 点 → 1 line（端点内联，不占可见实体计数）', () => {
    const tool = new TestableLine();
    const draft = tool.callBuildShape([{ u: 0, v: 0 }, { u: 0.05, v: 0.01 }]);
    expect(draft).toBeDefined();
    expect(draft!.entities).toEqual([
      { kind: 'line', id: 1, p1: { x: 0, y: 0 }, p2: { x: 0.05, y: 0.01 } },
    ]);
    expect(draft!.constraints).toEqual([]);
  });

  it('零长度（两点重合）→ undefined', () => {
    const tool = new TestableLine();
    expect(tool.callBuildShape([{ u: 1, v: 1 }, { u: 1, v: 1 }])).toBeUndefined();
  });
});

describe('连续绘制（2026-11-13 Onshape live：提交后工具保持激活）', () => {
  it('直线链：下一段从上一段终点开始；其它绘制工具从空锚点开始', () => {
    const line = new TestableLineContinue();
    expect(line.callContinue([{ u: 1, v: 2 }, { u: 3, v: 4 }])).toEqual([{ u: 3, v: 4 }]);
    expect(line.callContinue([])).toEqual([]);
    const mid = new TestableMidline();
    expect(mid.callContinue([{ u: 1, v: 2 }, { u: 3, v: 4 }])).toEqual([]);
  });
});

describe('Sketch.Midline（2026-11-13 live 飞菜单）：首击中点、次击端点', () => {
  it('对称线 + 中点 point + midpoint 约束', () => {
    const tool = new TestableMidline();
    const draft = tool.callBuildShape([{ u: 0, v: 0 }, { u: 0.05, v: 0.01 }]);
    expect(draft).toBeDefined();
    expect(draft!.entities).toEqual([
      { kind: 'line', id: 1, p1: { x: -0.05, y: -0.01 }, p2: { x: 0.05, y: 0.01 } },
      { kind: 'point', id: 2, x: 0, y: 0 },
    ]);
    expect(draft!.constraints).toEqual([
      { kind: 'midpoint', id: 3, refs: [2, 1] },
    ]);
  });

  it('零长度（中点=端点）→ undefined', () => {
    const tool = new TestableMidline();
    expect(tool.callBuildShape([{ u: 1, v: 1 }, { u: 1, v: 1 }])).toBeUndefined();
  });
});

describe('v1.19：SketchRectangleTool buildShape（中心矩形/内联端点/自动关系）', () => {
  it('2 对角点 → 4 line（内联）+ 1 中心 point + 10 条自动关系', () => {
    const tool = new TestableRect();
    const draft = tool.callBuildShape([{ u: 0, v: 0 }, { u: 0.1, v: 0.05 }]);
    expect(draft).toBeDefined();
    const pts = draft!.entities.filter((e) => e.kind === 'point');
    const lines = draft!.entities.filter((e) => e.kind === 'line');
    expect(pts).toHaveLength(1); // 可见中心点（Onshape center rectangle）
    expect(pts[0]).toMatchObject({ x: 0.05, y: 0.025 });
    expect(lines).toHaveLength(4);
    expect(lines[0]).toMatchObject({ p1: { x: 0, y: 0 }, p2: { x: 0.1, y: 0 } });
    expect(draft!.constraints.map((c) => c.kind)).toEqual([
      'coincident', 'coincident', 'coincident', 'coincident',
      'parallel', 'parallel', 'perpendicular', 'horizontal', 'midpoint', 'midpoint',
    ]);
    // 角点 coincident 使用结构化 start/end 子实体引用（不再有显式点实体）。
    const cornerRefs = draft!.constraints.slice(0, 4).flatMap((c) => c.refs);
    for (const r of cornerRefs) expect(typeof r === 'object' && 'entity' in r).toBe(true);
    // 两条 midpoint 必须引用两条对角线（a–c、b–d）；引用边会给出不同的中点和
    // 不可满足的约束组（libslvs 会沿零空间把矩形塌缩）。
    const center = pts[0] as unknown as { x: number; y: number };
    const endpointOf = (ref: unknown): { x: number; y: number } => {
      if (typeof ref !== 'object' || ref === null || !('entity' in ref) || !('part' in ref)) throw new Error('非结构化端点引用');
      const line = lines.find((l) => l.id === (ref as { entity: number }).entity);
      if (!line || typeof line.p1 !== 'object' || typeof line.p2 !== 'object') throw new Error('悬空线段');
      return (ref as { part: string }).part === 'start' ? line.p1 : line.p2;
    };
    for (const c of draft!.constraints.filter((x) => x.kind === 'midpoint')) {
      const p = endpointOf(c.refs[1]);
      const q = endpointOf(c.refs[2]);
      expect((p.x + q.x) / 2).toBeCloseTo(center.x, 12);
      expect((p.y + q.y) / 2).toBeCloseTo(center.y, 12);
    }
  });

  it('零宽/零高 → undefined', () => {
    const tool = new TestableRect();
    expect(tool.callBuildShape([{ u: 0, v: 0 }, { u: 0, v: 0.1 }])).toBeUndefined();
    expect(tool.callBuildShape([{ u: 0, v: 0 }, { u: 0.1, v: 0 }])).toBeUndefined();
  });
});

describe('v1.19：SketchCenterCircleTool buildShape（内联圆心）', () => {
  it('圆心+半径点 → 1 circle（内联 center），radius=拖距', () => {
    const tool = new TestableCircle();
    const draft = tool.callBuildShape([{ u: 0.01, v: 0.02 }, { u: 0.04, v: 0.02 }]);
    expect(draft).toBeDefined();
    expect(draft!.entities).toEqual([
      { kind: 'circle', id: 1, center: { x: 0.01, y: 0.02 }, radius: 0.03 },
    ]);
  });

  it('零半径 → undefined', () => {
    const tool = new TestableCircle();
    expect(tool.callBuildShape([{ u: 1, v: 1 }, { u: 1, v: 1 }])).toBeUndefined();
  });
});

describe('Sketch polygon：正多边形 buildShape（默认 6 边）', () => {
  it('内切多边形：构造圆 + 6 线 + 6 coincident + 5 equal + 6 angle（外角 2π/6）', () => {
    const tool = new TestableInscribedPolygon();
    const draft = tool.callBuildShape([{ u: 0, v: 0 }, { u: 10, v: 0 }]);
    expect(draft).toBeDefined();
    const circles = draft!.entities.filter((e) => e.kind === 'circle');
    const lines = draft!.entities.filter((e) => e.kind === 'line');
    expect(circles).toHaveLength(1);
    expect(circles[0]).toMatchObject({ construction: true, radius: 10 });
    expect(lines).toHaveLength(6);
    expect(draft!.constraints.filter((c) => c.kind === 'coincident')).toHaveLength(6);
    expect(draft!.constraints.filter((c) => c.kind === 'equal')).toHaveLength(5);
    const angles = draft!.constraints.filter((c) => c.kind === 'angle');
    expect(angles).toHaveLength(6);
    for (const angle of angles) expect(angle.value).toBeCloseTo(Math.PI / 3, 12);
    // 内切（构造圆与边相切）：首顶点应偏离半径方向 π/6，顶点半径 10/cos(π/6)。
    const first = lines[0];
    if (first?.kind !== 'line' || typeof first.p1 === 'number') throw new Error('非内联线');
    expect(Math.hypot(first.p1.x, first.p1.y)).toBeCloseTo(10 / Math.cos(Math.PI / 6), 10);
    expect(Math.atan2(first.p1.y, first.p1.x)).toBeCloseTo(Math.PI / 6, 10);
  });

  it('外切多边形：首顶点在半径方向、顶点半径=构造半径；零半径拒收', () => {
    const tool = new TestableCircumscribedPolygon();
    const draft = tool.callBuildShape([{ u: 0, v: 0 }, { u: 10, v: 0 }]);
    expect(draft).toBeDefined();
    const lines = draft!.entities.filter((e) => e.kind === 'line');
    expect(lines).toHaveLength(6);
    const first = lines[0];
    if (first?.kind !== 'line' || typeof first.p1 === 'number') throw new Error('非内联线');
    expect(first.p1.x).toBeCloseTo(10, 10);
    expect(first.p1.y).toBeCloseTo(0, 10);
    expect(tool.callBuildShape([{ u: 0, v: 0 }, { u: 0, v: 0 }])).toBeUndefined();
  });
});

describe('Sketch.PerimeterCircle：三点定圆 buildShape', () => {
  it('圆上三点 (1,0)/(0,-1)/(-1,0) → 1 circle，center (0,0)、r=1（不生成圆心点）', () => {
    const tool = new TestablePerimeterCircle();
    const draft = tool.callBuildShape([{ u: 1, v: 0 }, { u: 0, v: -1 }, { u: -1, v: 0 }]);
    expect(draft).toBeDefined();
    expect(draft!.entities).toHaveLength(1);
    expect(draft!.entities[0]).toMatchObject({ kind: 'circle', id: 1 });
    const circle = draft!.entities[0];
    if (circle?.kind !== 'circle' || typeof circle.center === 'number') throw new Error('非 circle');
    expect(circle.center.x).toBeCloseTo(0, 10);
    expect(circle.center.y).toBeCloseTo(0, 10);
    expect(circle.radius).toBeCloseTo(1, 10);
    expect(draft!.constraints).toEqual([]);
  });

  it('三点共线 → undefined；任两点重合 → undefined', () => {
    const tool = new TestablePerimeterCircle();
    expect(tool.callBuildShape([{ u: 0, v: 0 }, { u: 2, v: 0 }, { u: 1, v: 0 }])).toBeUndefined();
    expect(tool.callBuildShape([{ u: 0, v: 0 }, { u: 0, v: 0 }, { u: 1, v: 1 }])).toBeUndefined();
  });
});

describe('v1.19：SketchArc3PointTool buildShape（三点定圆/内联圆心）', () => {
  it('90° 弧：起点(1,0) 弧上(√2/2,√2/2) 终点(0,1) → 单 arc，center 内联 (0,0) r=1 start=0 sweep=π/2', () => {
    const tool = new TestableArc();
    const s45 = Math.SQRT1_2;
    const draft = tool.callBuildShape([
      { u: 1, v: 0 },
      { u: 0, v: 1 },
      { u: s45, v: s45 },
    ]);
    expect(draft).toBeDefined();
    expect(draft!.entities).toHaveLength(1);
    const arc = draft!.entities[0];
    if (arc?.kind !== 'arc' || typeof arc.center === 'number') return;
    expect(arc.center.x).toBeCloseTo(0, 10);
    expect(arc.center.y).toBeCloseTo(0, 10);
    expect(arc.radius).toBeCloseTo(1, 10);
    expect(arc.startAngle).toBeCloseTo(0, 10);
    expect(arc.sweepAngle).toBeCloseTo(Math.PI / 2, 10);
  });

  it('顺时针弧（弧上点在 x 轴下方）：sweepAngle 为负，契约正=逆时针/负=顺时针', () => {
    // 起点(1,0) → 终点(-1,0)，弧上点(0,-1)：圆心(0,0) r=1，经下半圆顺时针 π。
    // createCircularStartMiddleEnd 的坐标系法线为 -z，其 sweep 恒正；DTO 必须带符号落库。
    const tool = new TestableArc();
    const draft = tool.callBuildShape([
      { u: 1, v: 0 },
      { u: -1, v: 0 },
      { u: 0, v: -1 },
    ]);
    expect(draft).toBeDefined();
    expect(draft!.entities).toHaveLength(1);
    const arc = draft!.entities[0];
    if (arc?.kind !== 'arc' || typeof arc.center === 'number') return;
    expect(arc.center.x).toBeCloseTo(0, 10);
    expect(arc.center.y).toBeCloseTo(0, 10);
    expect(arc.radius).toBeCloseTo(1, 10);
    expect(arc.startAngle).toBeCloseTo(0, 10);
    expect(arc.sweepAngle).toBeCloseTo(-Math.PI, 10);
  });

  it('三点共线 → undefined（Arc3d 退化为 LineString3d 判退）', () => {
    const tool = new TestableArc();
    expect(tool.callBuildShape([{ u: 0, v: 0 }, { u: 2, v: 0 }, { u: 1, v: 0 }])).toBeUndefined();
  });

  it('任两点重合 → undefined', () => {
    const tool = new TestableArc();
    expect(tool.callBuildShape([{ u: 0, v: 0 }, { u: 0, v: 0 }, { u: 1, v: 1 }])).toBeUndefined();
  });
});

describe('v1.19：SketchSplineTool buildShape（精确三次贝塞尔）', () => {
  it('4 拾取 → 1 spline（2 fit + 4 control）+ 2 条恒真 fit↔endpoint coincident（字面 18/48 组成）', () => {
    const tool = new TestableSpline();
    const draft = tool.callBuildShape([
      { u: -41.275, v: -9.525 },
      { u: 57.15, v: -61.9252 },
      { u: -39.539240300655365, v: -40.3054840862751 },
      { u: 16.844818368554112, v: -60.51863729953766 },
    ]);
    expect(draft).toBeDefined();
    expect(draft!.entities).toHaveLength(1); // 可见实体只 1 条曲线，控制点不占计数
    expect(draft!.entities[0]).toMatchObject({
      kind: 'spline', id: 1, periodic: false,
      fitPoints: [{ x: -41.275, y: -9.525 }, { x: 57.15, y: -61.9252 }],
      controlPoints: [
        { x: -41.275, y: -9.525 },
        { x: -39.539240300655365, y: -40.3054840862751 },
        { x: 16.844818368554112, y: -60.51863729953766 },
        { x: 57.15, y: -61.9252 },
      ],
    });
    expect(draft!.constraints).toEqual([
      { kind: 'coincident', id: 2, refs: [{ entity: 1, part: 'start' }, { entity: 1, part: 'point', index: 0 }] },
      { kind: 'coincident', id: 3, refs: [{ entity: 1, part: 'end' }, { entity: 1, part: 'point', index: 1 }] },
    ]);
  });

  it('端点重合 / 零切向手柄 → undefined', () => {
    const tool = new TestableSpline();
    expect(tool.callBuildShape([{ u: 0, v: 0 }, { u: 0, v: 0 }, { u: 1, v: 1 }, { u: 2, v: 2 }])).toBeUndefined();
    expect(tool.callBuildShape([{ u: 0, v: 0 }, { u: 5, v: 0 }, { u: 0, v: 0 }, { u: 3, v: 2 }])).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// 2026-11-16 W11：矩形拖拽贴边标签（工具发布面 pairing/投影）
// 假视口把视口坐标 (x,y) 直接映射为缺省 XY 平面的局部 (u,v)，因此边段断言
// 可逐字比较；width/height 数值取不同值（30/20、40/16）确保交换必失败。
// ---------------------------------------------------------------------------

/** 缺省平面 XY@z=0 的假视口：viewPoint=(u,v)，worldToView 恒等。 */
const fakeViewport = {
  viewToNpc: (point: Point3d) => point.clone(),
  npcToWorld: (npc: { x: number; y: number; z: number }) => Point3d.create(npc.x, npc.y, npc.z),
  worldToView: (world: Point3d) => ({ x: world.x, y: world.y }),
};

const makeEvent = (x: number, y: number): BeButtonEvent => ({
  viewPoint: { x, y },
  viewport: fakeViewport,
  point: Point3d.create(x, y, 0),
} as unknown as BeButtonEvent);

/** 走真实工具生命周期：安装 → 落第一点 → 只移动光标（不落第二点）→ 读反馈。 */
async function driveCreateTool(
  tool: SketchCreateTool,
  anchor: SketchPoint2,
  cursor: SketchPoint2,
): Promise<SketchToolFeedback> {
  await tool.onPostInstall();
  await tool.onDataButtonDown(makeEvent(anchor.u, anchor.v));
  await tool.onMouseMotion(makeEvent(cursor.u, cursor.v));
  const feedback = getSketchToolFeedback();
  if (!feedback) throw new Error('工具未发布反馈');
  return feedback;
}

/** 三点工具（W15 圆弧）：安装 → 落起点/终点 → 只移动光标（弧上点，不落点）→ 读反馈。 */
async function driveThreePointTool(
  tool: SketchCreateTool,
  start: SketchPoint2,
  end: SketchPoint2,
  cursor: SketchPoint2,
): Promise<SketchToolFeedback> {
  await tool.onPostInstall();
  await tool.onDataButtonDown(makeEvent(start.u, start.v));
  await tool.onDataButtonDown(makeEvent(end.u, end.v));
  await tool.onMouseMotion(makeEvent(cursor.u, cursor.v));
  const feedback = getSketchToolFeedback();
  if (!feedback) throw new Error('工具未发布反馈');
  return feedback;
}

describe('W11：矩形拖拽画布标签（drawLabels 与 measures 配对/边段投影）', () => {
  afterEach(() => {
    clearSketchToolFeedback();
    (IModelApp.viewManager as unknown as { selectedView: unknown }).selectedView = undefined;
  });

  const installViewport = (): void => {
    (IModelApp.viewManager as unknown as { selectedView: unknown }).selectedView = fakeViewport;
  };

  it('拐角矩形：width/height 与同名 measure 一一对应，边段 = anchor→(cursor.u,anchor.v)→cursor', async () => {
    installViewport();
    const feedback = await driveCreateTool(
      new SketchRectangleTool(),
      { u: 10, v: 5 },
      { u: 40, v: 25 },
    );

    const labels = (feedback.drawLabels ?? []).filter(
      (label): label is SketchToolEdgeLabel => label.kind === 'edge',
    );
    expect(labels).toHaveLength(2);
    const [widthMeasure, heightMeasure] = feedback.measures;
    const [widthLabel, heightLabel] = labels;
    // 标签必须按 measures 顺序复用同一 labelKey/值（交换 width/height 即失败）。
    expect(widthMeasure?.labelKey.endsWith('.width')).toBe(true);
    expect(heightMeasure?.labelKey.endsWith('.height')).toBe(true);
    expect(widthLabel?.labelKey).toBe(widthMeasure?.labelKey);
    expect(widthLabel?.value).toBe(widthMeasure?.value);
    expect(heightLabel?.labelKey).toBe(heightMeasure?.labelKey);
    expect(heightLabel?.value).toBe(heightMeasure?.value);
    expect(widthLabel?.value).toBe('30');
    expect(heightLabel?.value).toBe('20');

    // 宽边 = 首角点 → (cursor.u, 首角点.v)；高边 = 该拐角 → cursor。
    expect(widthLabel?.start).toEqual({ x: 10, y: 5 });
    expect(widthLabel?.end).toEqual({ x: 40, y: 5 });
    expect(heightLabel?.start).toEqual({ x: 40, y: 5 });
    expect(heightLabel?.end).toEqual({ x: 40, y: 25 });
  });

  it('中心矩形：从中心反射对角点起算（边长 2|Δu| / 2|Δv|），不是从中心起算', async () => {
    installViewport();
    const feedback = await driveCreateTool(
      new SketchCenterRectangleTool(),
      { u: 20, v: 20 },
      { u: 40, v: 28 },
    );

    const labels = (feedback.drawLabels ?? []).filter(
      (label): label is SketchToolEdgeLabel => label.kind === 'edge',
    );
    expect(labels).toHaveLength(2);
    const [widthLabel, heightLabel] = labels;
    expect(widthLabel?.value).toBe('40'); // 2·|40−20|
    expect(heightLabel?.value).toBe('16'); // 2·|28−20|
    expect(widthLabel?.value).toBe(feedback.measures[0]?.value);
    expect(heightLabel?.value).toBe(feedback.measures[1]?.value);

    // 反射对角点 = 2·center − cursor = (0, 12)；两条边从该角起算。
    expect(widthLabel?.start).toEqual({ x: 0, y: 12 });
    expect(widthLabel?.end).toEqual({ x: 40, y: 12 });
    expect(heightLabel?.start).toEqual({ x: 40, y: 12 });
    expect(heightLabel?.end).toEqual({ x: 40, y: 28 });
  });
});

// ---------------------------------------------------------------------------
// 2026-11-16 W12：直线长度贴边标签 + 中心点圆 Ø 直径点标签（工具发布面）
// 假视口恒等投影：标签坐标可直接与局部 (u,v) 对比；绘图工具同一状态机
// （安装 → 落第一点 → 只移动光标）驱动。
// ---------------------------------------------------------------------------
describe('W12：直线/中心点圆画布标签（drawLabels 发布）', () => {
  afterEach(() => {
    clearSketchToolFeedback();
    (IModelApp.viewManager as unknown as { selectedView: unknown }).selectedView = undefined;
  });

  const installViewport = (): void => {
    (IModelApp.viewManager as unknown as { selectedView: unknown }).selectedView = fakeViewport;
  };

  it('直线：长度复用同名 measure，边段 = anchor→cursor（随线旋转由覆盖层负责）', async () => {
    installViewport();
    const feedback = await driveCreateTool(
      new SketchLineTool(),
      { u: 10, v: 5 },
      { u: 40, v: 25 },
    );

    const labels = feedback.drawLabels ?? [];
    expect(labels).toHaveLength(1);
    const label = labels[0];
    expect(label?.kind).toBe('edge');
    const edge = label as SketchToolEdgeLabel;
    expect(edge.labelKey).toBe('partStudio.sketch.live.length');
    expect(edge.value).toBe(feedback.measures[0]?.value);
    expect(edge.value).toBe('36.06'); // √(30²+20²)
    expect(edge.start).toEqual({ x: 10, y: 5 });
    expect(edge.end).toEqual({ x: 40, y: 25 });
    // 角度保留在 measures（列表不变），但由同一标签一并抑制白卡片（live 无卡）。
    expect(feedback.measures.map((m) => m.labelKey)).toEqual([
      'partStudio.sketch.live.length',
      'partStudio.sketch.live.angle',
    ]);
    expect(edge.suppressesLabelKeys).toEqual(['partStudio.sketch.live.angle']);
  });

  it('直线：反向拖拽时端点规范化（标签仍在线上方一侧，中点/长度不变）', async () => {
    installViewport();
    const feedback = await driveCreateTool(
      new SketchLineTool(),
      { u: 40, v: 5 },
      { u: 10, v: 5 },
    );

    const edge = feedback.drawLabels?.[0] as SketchToolEdgeLabel | undefined;
    expect(edge?.start).toEqual({ x: 10, y: 5 });
    expect(edge?.end).toEqual({ x: 40, y: 5 });
    expect(edge?.value).toBe('30');
  });

  it('中心点圆：Ø 直径点标签落在圆心→光标半径段中点（直径=2×半径，半径卡配对）', async () => {
    installViewport();
    const feedback = await driveCreateTool(
      new SketchCenterCircleTool(),
      { u: 10, v: 10 },
      { u: 13, v: 14 },
    );

    // 半径 measure 原样保留（其它消费方/白卡片回退不变）。
    expect(feedback.measures).toEqual([
      { labelKey: 'partStudio.sketch.live.radius', value: '5' },
    ]);
    const label = feedback.drawLabels?.[0] as SketchToolPointLabel | undefined;
    expect(label?.kind).toBe('point');
    expect(label?.labelKey).toBe('partStudio.sketch.live.diameter');
    expect(label?.suppressesLabelKeys).toEqual(['partStudio.sketch.live.radius']);
    expect(label?.prefix).toBe('Ø');
    expect(label?.value).toBe('10'); // 2×5
    expect(label?.point).toEqual({ x: 11.5, y: 12 });
  });

  it('中心点圆：零半径（光标回到圆心）不发标签，半径白卡片回退', async () => {
    installViewport();
    const feedback = await driveCreateTool(
      new SketchCenterCircleTool(),
      { u: 10, v: 10 },
      { u: 10, v: 10 },
    );

    expect(feedback.drawLabels).toBeUndefined();
    expect(feedback.measures[0]).toEqual({ labelKey: 'partStudio.sketch.live.radius', value: '0' });
  });

  it('无视口：直线不回退到贴边标签（交给白卡片），不抛错', async () => {
    const feedback = await driveCreateTool(
      new SketchLineTool(),
      { u: 10, v: 5 },
      { u: 40, v: 25 },
    );

    expect(feedback.drawLabels).toBeUndefined();
    expect(feedback.measures[0]?.labelKey).toBe('partStudio.sketch.live.length');
  });
});

// ---------------------------------------------------------------------------
// 2026-11-16 W15：三点圆弧 `R` 半径点标签（工具发布面）
// 起点/终点已锚、光标为弧上点；半径值与 measures 同源，点标签落在弧角向
// 中点外侧（假视口恒等投影：1 局部单位 = 1 CSS px）。
// ---------------------------------------------------------------------------
describe('W15：三点圆弧 R 半径点标签（drawLabels 发布）', () => {
  afterEach(() => {
    clearSketchToolFeedback();
    (IModelApp.viewManager as unknown as { selectedView: unknown }).selectedView = undefined;
  });

  const installViewport = (): void => {
    (IModelApp.viewManager as unknown as { selectedView: unknown }).selectedView = fakeViewport;
  };

  it('起点(10,0)/终点(0,10)/弧上点 45° → R 标签复用半径 measure，落在弧中点外侧', async () => {
    installViewport();
    const s45 = Math.SQRT1_2;
    const feedback = await driveThreePointTool(
      new SketchArc3PointTool(),
      { u: 10, v: 0 },
      { u: 0, v: 10 },
      { u: 10 * s45, v: 10 * s45 },
    );

    // 半径 measure 原样保留（其它消费方/白卡片回退不变）。
    expect(feedback.measures).toEqual([
      { labelKey: 'partStudio.sketch.live.radius', value: '10' },
    ]);
    const label = feedback.drawLabels?.[0] as SketchToolPointLabel | undefined;
    expect(label?.kind).toBe('point');
    expect(label?.labelKey).toBe('partStudio.sketch.live.radius');
    expect(label?.prefix).toBe('R');
    expect(label?.value).toBe(feedback.measures[0]?.value);
    expect(label?.value).toBe('10');
    // 半径卡由同一 R 标签替代（live：拖拽同一帧只有画布读数）。
    expect(label?.suppressesLabelKeys).toEqual(['partStudio.sketch.live.radius']);
    // 弧圆心 (0,0)、角向中点 45°→(10/√2,10/√2)；标签再沿圆心→中点外移 8px。
    const offset = 8 * s45;
    expect(label?.point.x).toBeCloseTo(10 * s45 + offset, 9);
    expect(label?.point.y).toBeCloseTo(10 * s45 + offset, 9);
  });

  it('阶段 1（仅起点）：不发半径标签，保持既有引导线/长度提示', async () => {
    installViewport();
    const tool = new SketchArc3PointTool();
    await tool.onPostInstall();
    await tool.onDataButtonDown(makeEvent(0, 0));
    await tool.onMouseMotion(makeEvent(10, 10));
    const feedback = getSketchToolFeedback();
    if (!feedback) throw new Error('工具未发布反馈');

    expect(feedback.measures[0]?.labelKey).toBe('partStudio.sketch.live.length');
    expect(feedback.drawLabels).toBeUndefined();
  });

  it('共线候选（弧上点与起终点共线）：无半径 → 不发标签，保持既有回退', async () => {
    installViewport();
    const feedback = await driveThreePointTool(
      new SketchArc3PointTool(),
      { u: 0, v: 0 },
      { u: 10, v: 0 },
      { u: 5, v: 0 },
    );

    expect(feedback.measures).toEqual([]);
    expect(feedback.drawLabels).toBeUndefined();
  });
});

// ---------------------------------------------------------------------------
// 2026-11-16 W16：正多边形（内切/外切）同心+光标半径阶段的 Ø 点标签——
// 与中心点圆同一发布口径（半径 measure 原样保留，标签伙伴抑制半径白卡片）。
// ---------------------------------------------------------------------------
describe('W16：正多边形 Ø 直径点标签（drawLabels 发布）', () => {
  afterEach(() => {
    clearSketchToolFeedback();
    (IModelApp.viewManager as unknown as { selectedView: unknown }).selectedView = undefined;
  });

  const installViewport = (): void => {
    (IModelApp.viewManager as unknown as { selectedView: unknown }).selectedView = fakeViewport;
  };

  it('内切多边形：圆心+光标半径段中点发布 Ø 点标签（直径=2×半径，半径卡配对）', async () => {
    installViewport();
    const feedback = await driveCreateTool(
      new SketchInscribedPolygonTool(),
      { u: 10, v: 10 },
      { u: 13, v: 14 },
    );

    // 半径 measure 原样保留（computeSketchLiveMeasures 不变）。
    expect(feedback.measures).toEqual([
      { labelKey: 'partStudio.sketch.live.radius', value: '5' },
    ]);
    const label = feedback.drawLabels?.[0] as SketchToolPointLabel | undefined;
    expect(label?.kind).toBe('point');
    expect(label?.labelKey).toBe('partStudio.sketch.live.diameter');
    expect(label?.suppressesLabelKeys).toEqual(['partStudio.sketch.live.radius']);
    expect(label?.prefix).toBe('Ø');
    expect(label?.value).toBe('10'); // 2×5
    expect(label?.point).toEqual({ x: 11.5, y: 12 });
  });

  it('外切多边形：同一圆心+光标半径状态复用同一 Ø 点标签', async () => {
    installViewport();
    const feedback = await driveCreateTool(
      new SketchCircumscribedPolygonTool(),
      { u: 0, v: 0 },
      { u: 0, v: 2.5 },
    );

    const label = feedback.drawLabels?.[0] as SketchToolPointLabel | undefined;
    expect(label?.kind).toBe('point');
    expect(label?.labelKey).toBe('partStudio.sketch.live.diameter');
    expect(label?.prefix).toBe('Ø');
    expect(label?.value).toBe('5'); // 2×2.5
    expect(label?.point).toEqual({ x: 0, y: 1.25 });
  });

  it('多边形零半径（光标回到圆心）：不发标签，半径白卡片回退（与圆的退化路径一致）', async () => {
    installViewport();
    const feedback = await driveCreateTool(
      new SketchInscribedPolygonTool(),
      { u: 10, v: 10 },
      { u: 10, v: 10 },
    );

    expect(feedback.drawLabels).toBeUndefined();
    expect(feedback.measures[0]).toEqual({ labelKey: 'partStudio.sketch.live.radius', value: '0' });
  });
});

// ---------------------------------------------------------------------------
// 2026-11-17 W25：圆心圆弧 `R` 半径点标签（工具发布面）
// 阶段 1：圆心→光标半径段中点；阶段 2：圆心→起点中点（固定，扫角光标不移动
// 标签、不改变读数——live 实测同名同值）。假视口恒等投影：1 局部单位 = 1 CSS px。
// ---------------------------------------------------------------------------
describe('W25：圆心圆弧 R 半径点标签（drawLabels 发布）', () => {
  afterEach(() => {
    clearSketchToolFeedback();
    (IModelApp.viewManager as unknown as { selectedView: unknown }).selectedView = undefined;
  });

  const installViewport = (): void => {
    (IModelApp.viewManager as unknown as { selectedView: unknown }).selectedView = fakeViewport;
  };

  it('阶段 1（仅圆心）：R 标签复用半径 measure，落在圆心→光标半径段中点', async () => {
    installViewport();
    const feedback = await driveCreateTool(
      new SketchCenterArcTool(),
      { u: 10, v: 10 },
      { u: 13, v: 14 },
    );

    // 半径 measure 原样保留（其它消费方/白卡片回退不变）。
    expect(feedback.measures).toEqual([
      { labelKey: 'partStudio.sketch.live.radius', value: '5' },
    ]);
    const label = feedback.drawLabels?.[0] as SketchToolPointLabel | undefined;
    expect(label?.kind).toBe('point');
    expect(label?.labelKey).toBe('partStudio.sketch.live.radius');
    expect(label?.prefix).toBe('R');
    expect(label?.value).toBe(feedback.measures[0]?.value);
    expect(label?.value).toBe('5');
    // 半径卡由同一 R 标签替代（live：拖拽同一帧只有画布读数）。
    expect(label?.suppressesLabelKeys).toEqual(['partStudio.sketch.live.radius']);
    expect(label?.point).toEqual({ x: 11.5, y: 12 });
  });

  it('阶段 2（圆心+起点已锚）：标签固定在圆心→起点中点，扫角光标不移动/不改值，无角度卡', async () => {
    installViewport();
    const tool = new SketchCenterArcTool();
    await tool.onPostInstall();
    await tool.onDataButtonDown(makeEvent(10, 10));
    await tool.onDataButtonDown(makeEvent(13, 14));
    await tool.onMouseMotion(makeEvent(10, 40));
    const first = getSketchToolFeedback();
    if (!first) throw new Error('工具未发布反馈');

    // 阶段 2 live 只有半径读数（半径=圆心→起点 5），无角度 measure。
    expect(first.measures).toEqual([
      { labelKey: 'partStudio.sketch.live.radius', value: '5' },
    ]);
    const firstLabel = first.drawLabels?.[0] as SketchToolPointLabel | undefined;
    expect(firstLabel?.kind).toBe('point');
    expect(firstLabel?.prefix).toBe('R');
    expect(firstLabel?.value).toBe('5');
    expect(firstLabel?.suppressesLabelKeys).toEqual(['partStudio.sketch.live.radius']);
    expect(firstLabel?.point).toEqual({ x: 11.5, y: 12 });

    // 扫角光标换到另一象限：标签仍在圆心→起点中点、读数不变（不跟随光标）。
    await tool.onMouseMotion(makeEvent(-40, 10));
    const second = getSketchToolFeedback();
    if (!second) throw new Error('工具未发布反馈');
    expect(second.measures).toEqual(first.measures);
    const secondLabel = second.drawLabels?.[0] as SketchToolPointLabel | undefined;
    expect(secondLabel?.point).toEqual({ x: 11.5, y: 12 });
    expect(secondLabel?.value).toBe('5');
  });

  it('退化：零半径（起点/光标回到圆心）不发标签，半径白卡片回退', async () => {
    installViewport();
    const stage1 = await driveCreateTool(
      new SketchCenterArcTool(),
      { u: 10, v: 10 },
      { u: 10, v: 10 },
    );
    expect(stage1.drawLabels).toBeUndefined();
    expect(stage1.measures[0]).toEqual({ labelKey: 'partStudio.sketch.live.radius', value: '0' });

    clearSketchToolFeedback();
    const stage2 = await driveThreePointTool(
      new SketchCenterArcTool(),
      { u: 10, v: 10 },
      { u: 10, v: 10 },
      { u: 20, v: 10 },
    );
    expect(stage2.drawLabels).toBeUndefined();
    expect(stage2.measures[0]).toEqual({ labelKey: 'partStudio.sketch.live.radius', value: '0' });
  });

  it('无视口：不回退到点标签（交给白卡片），不抛错', async () => {
    const feedback = await driveThreePointTool(
      new SketchCenterArcTool(),
      { u: 10, v: 10 },
      { u: 13, v: 14 },
      { u: 10, v: 40 },
    );

    expect(feedback.drawLabels).toBeUndefined();
    expect(feedback.measures[0]?.labelKey).toBe('partStudio.sketch.live.radius');
    expect(feedback.measures[0]?.value).toBe('5');
  });
});

// ---------------------------------------------------------------------------
// 2026-11-17 W31-B Onshape live：3 点圆（周边圆）Ø 直径点标签（工具发布面）
// 前两点已锚、光标为第三点候选：直径=2×预览圆半径，锚点=预览圆圆心与第一个
// 已点点的投屏中点（live：与光标角度无关、跟随预览圆而非光标）。假视口恒等
// 投影：1 局部单位 = 1 CSS px。
// ---------------------------------------------------------------------------
describe('W31-B：3 点圆 Ø 直径点标签（drawLabels 发布）', () => {
  afterEach(() => {
    clearSketchToolFeedback();
    (IModelApp.viewManager as unknown as { selectedView: unknown }).selectedView = undefined;
  });

  const installViewport = (): void => {
    (IModelApp.viewManager as unknown as { selectedView: unknown }).selectedView = fakeViewport;
  };

  it('第一点(0,0)/第二点(10,0)/光标(5,5) → Ø 标签落在圆心(5,0)与第一点投屏中点，直径=2×半径', async () => {
    installViewport();
    const feedback = await driveThreePointTool(
      new SketchPerimeterCircleTool(),
      { u: 0, v: 0 },
      { u: 10, v: 0 },
      { u: 5, v: 5 },
    );

    // 半径 measure 原样保留（其它消费方/白卡片回退不变）。
    expect(feedback.measures).toEqual([
      { labelKey: 'partStudio.sketch.live.radius', value: '5' },
    ]);
    const label = feedback.drawLabels?.[0] as SketchToolPointLabel | undefined;
    expect(label?.kind).toBe('point');
    expect(label?.labelKey).toBe('partStudio.sketch.live.diameter');
    expect(label?.prefix).toBe('Ø');
    expect(label?.value).toBe('10'); // 2×5
    expect(label?.value).toBe(formatSketchLiveNumber(2 * 5));
    // 白卡片配对：直径点标签替代阶段 2 的半径读数。
    expect(label?.suppressesLabelKeys).toEqual(['partStudio.sketch.live.radius']);
    // 预览圆圆心 (5,0)、第一个已点点 (0,0)；标签中心 = 两点投屏中点。
    expect(label?.point).toEqual({ x: 2.5, y: 0 });
    expect(label?.point).toEqual(sketchPointLabelCenter({ x: 5, y: 0 }, { x: 0, y: 0 }));
  });

  it('光标换到同一预览圆另一侧 (5,-5)：读数/锚点不变（跟随预览圆，不跟随光标）', async () => {
    installViewport();
    const tool = new SketchPerimeterCircleTool();
    await tool.onPostInstall();
    await tool.onDataButtonDown(makeEvent(0, 0));
    await tool.onDataButtonDown(makeEvent(10, 0));
    await tool.onMouseMotion(makeEvent(5, 5));
    const first = getSketchToolFeedback();
    if (!first) throw new Error('工具未发布反馈');

    // (0,0)/(10,0)/(5,−5) 同样过圆心 (5,0)、半径 5 的圆——光标角度不同，
    // live 8 个光标角实测标签锚点/读数不变。
    await tool.onMouseMotion(makeEvent(5, -5));
    const second = getSketchToolFeedback();
    if (!second) throw new Error('工具未发布反馈');

    expect(second.measures).toEqual(first.measures);
    const firstLabel = first.drawLabels?.[0] as SketchToolPointLabel | undefined;
    const secondLabel = second.drawLabels?.[0] as SketchToolPointLabel | undefined;
    expect(secondLabel?.kind).toBe('point');
    expect(secondLabel?.value).toBe('10');
    expect(secondLabel?.value).toBe(firstLabel?.value);
    expect(secondLabel?.point).toEqual({ x: 2.5, y: 0 });
    expect(secondLabel?.point).toEqual(firstLabel?.point);
  });

  it('光标 (0,10) → 圆心 (5,5)、直径 14.14（√50×2），锚点=圆心与第一点投屏中点', async () => {
    installViewport();
    const feedback = await driveThreePointTool(
      new SketchPerimeterCircleTool(),
      { u: 0, v: 0 },
      { u: 10, v: 0 },
      { u: 0, v: 10 },
    );

    const label = feedback.drawLabels?.[0] as SketchToolPointLabel | undefined;
    expect(label?.kind).toBe('point');
    expect(label?.labelKey).toBe('partStudio.sketch.live.diameter');
    expect(label?.prefix).toBe('Ø');
    expect(label?.value).toBe('14.14'); // 2×√50=14.142…，两位去尾零
    expect(label?.suppressesLabelKeys).toEqual(['partStudio.sketch.live.radius']);
    // 预览圆圆心 (5,5)、第一个已点点 (0,0)。
    expect(label?.point).toEqual({ x: 2.5, y: 2.5 });
  });

  it('阶段 1（仅第一点）：不发点标签，保持既有长度白卡片（live 未采，产品现状不变）', async () => {
    installViewport();
    const feedback = await driveCreateTool(
      new SketchPerimeterCircleTool(),
      { u: 10, v: 10 },
      { u: 13, v: 14 },
    );

    expect(feedback.measures).toEqual([
      { labelKey: 'partStudio.sketch.live.length', value: '5' },
    ]);
    expect(feedback.drawLabels).toBeUndefined();
  });

  it('共线第三点候选：无半径 measure → 不发标签，保持既有回退', async () => {
    installViewport();
    const feedback = await driveThreePointTool(
      new SketchPerimeterCircleTool(),
      { u: 0, v: 0 },
      { u: 10, v: 0 },
      { u: 20, v: 0 },
    );

    expect(feedback.measures).toEqual([]);
    expect(feedback.drawLabels).toBeUndefined();
  });

  it('无视口：不发点标签（交给白卡片），不抛错', async () => {
    const feedback = await driveThreePointTool(
      new SketchPerimeterCircleTool(),
      { u: 0, v: 0 },
      { u: 10, v: 0 },
      { u: 5, v: 5 },
    );

    expect(feedback.drawLabels).toBeUndefined();
    expect(feedback.measures[0]).toEqual({ labelKey: 'partStudio.sketch.live.radius', value: '5' });
  });
});

describe('v1.23 ADR-0004：构造模式', () => {
  it('曲线实体带 construction=true，point 保持原样；关闭时原样返回', () => {
    const draft = {
      entities: [
        { kind: 'line' as const, id: 1, p1: { x: 0, y: 0 }, p2: { x: 1, y: 0 } },
        { kind: 'circle' as const, id: 2, center: { x: 0, y: 0 }, radius: 1 },
        { kind: 'point' as const, id: 3, x: 0, y: 0 },
      ],
      constraints: [],
    };
    const off = withConstructionMode(draft, false);
    expect(off).toBe(draft);
    const on = withConstructionMode(draft, true);
    expect(on.entities[0]).toMatchObject({ kind: 'line', construction: true });
    expect(on.entities[1]).toMatchObject({ kind: 'circle', construction: true });
    expect(on.entities[2]).toEqual(draft.entities[2]);
    expect('construction' in on.entities[2]!).toBe(false);
  });
});

// ---------------------------------------------------------------------------
// R2-WEB（review2 P1）：草图读面失败/未落位时的写门——零写 + 稳定错误
// ---------------------------------------------------------------------------
class TestableCommitLine extends SketchLineTool {
  public callCommit(points: SketchPoint2[]) {
    return this.commitAnchors(points);
  }
}

describe('R2-WEB review2：SketchCreateTool 读面失败 fail-closed', () => {
  beforeEach(() => {
    sketchSystemRef.current = undefined;
    (IModelApp.notifications.outputMessage as ReturnType<typeof vi.fn>).mockClear();
  });

  it('activeSketch 缺失 + readBlockedReason：零 applyUpdate + 稳定错误 toast', async () => {
    const applyUpdate = vi.fn(async () => ({ ok: true }));
    sketchSystemRef.current = {
      activeSketch: undefined,
      readBlockedReason: 'web-v2/region-revision-mismatch @ sketch:sk-1',
      applyUpdate,
    };
    const tool = new TestableCommitLine();
    await tool.callCommit([{ u: 0, v: 0 }, { u: 10, v: 0 }]);
    expect(applyUpdate).not.toHaveBeenCalled();
    expect(IModelApp.notifications.outputMessage).toHaveBeenCalledTimes(1);
    const details = (IModelApp.notifications.outputMessage as ReturnType<typeof vi.fn>)
      .mock.calls[0]?.[0] as { message?: string } | undefined;
    expect(details?.message).toContain('web-v2/region-revision-mismatch');
  });

  it('读面成功落位（activeSketch + 无 readBlockedReason）：正常提交（不误伤合法路径）', async () => {
    const applyUpdate = vi.fn(async () => ({ ok: true }));
    sketchSystemRef.current = {
      activeSketch: { id: 'sk-1', entities: [], constraints: [], solve: { status: 'ok', dof: 0, failedConstraintIds: [], conflictingRank: [] } },
      applyUpdate,
    };
    const tool = new TestableCommitLine();
    await tool.callCommit([{ u: 0, v: 0 }, { u: 10, v: 0 }]);
    expect(applyUpdate).toHaveBeenCalledTimes(1);
    const [entities] = applyUpdate.mock.calls[0] as unknown as [Array<{ kind: string }>];
    expect(entities.some((entity) => entity.kind === 'line')).toBe(true);
  });
});

// ---------------------------------------------------------------------------
// ADR-FT-08 S3：无 v2 写路径的创建命令（Bezier）安装即 fail-closed。
// Midline 已于 S4b Stage-2 启用，正向用例见下组。
// ---------------------------------------------------------------------------
describe('ADR-FT-08 S3：禁用创建命令安装即 fail-closed', () => {
  const cases: ReadonlyArray<readonly [string, () => SketchCreateTool]> = [
    ['Sketch.Bezier', () => new SketchBezierTool()],
  ];

  for (const [toolId, make] of cases) {
    it(`${toolId}：Error 稳定文本 + exitTool，不发反馈/不进入写准备`, async () => {
      clearSketchToolFeedback();
      const output = IModelApp.notifications.outputMessage as ReturnType<typeof vi.fn>;
      output.mockClear();
      const tool = make();
      const exit = vi.spyOn(tool, 'exitTool');

      await tool.onPostInstall();

      expect(exit).toHaveBeenCalledTimes(1);
      expect(output).toHaveBeenCalledTimes(1);
      const details = output.mock.calls[0]?.[0] as { priority?: unknown; message?: unknown } | undefined;
      expect(details?.priority).toBe(OutputMessagePriority.Error);
      expect(details?.message).toBe(`web-sketch-v2/v1-write-disabled @ tool:${toolId}`);
      expect(getSketchToolFeedback()).toBeUndefined();
    });
  }
});

// ---------------------------------------------------------------------------
// S4b Stage-2（2026-12-13，本分支）：Midline 入口启用，不再 fail-closed。
// 仅为运行产品 E2/E3；v1-equivalent caveat 与账本 partial 仍有效。
// ---------------------------------------------------------------------------
describe('S4b Stage-2：Sketch.Midline 安装不再 fail-closed', () => {
  it('安装不 exitTool、不发 v1-write-disabled 错误（零写准备，不提交）', async () => {
    clearSketchToolFeedback();
    const output = IModelApp.notifications.outputMessage as ReturnType<typeof vi.fn>;
    output.mockClear();
    const tool = new SketchMidlineTool();
    const exit = vi.spyOn(tool, 'exitTool');

    await tool.onPostInstall();

    expect(exit).not.toHaveBeenCalled();
    const disabledToasts = output.mock.calls
      .map((call) => (call[0] as { message?: unknown } | undefined)?.message)
      .filter((message) => message === 'web-sketch-v2/v1-write-disabled @ tool:Sketch.Midline');
    expect(disabledToasts).toHaveLength(0);
  });
});
