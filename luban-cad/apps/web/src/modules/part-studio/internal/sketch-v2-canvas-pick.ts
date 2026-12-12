/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * R-SKETCH-19（默认 off，jsdom 切片）：**受控画布拾取**——HoleDialog 孔位与
 * extrude upToVertex 目标在对话框打开时，可显式进入一个只拾取当前严格
 * `getSketchV2Output` 视图的点/顶点候选的拾取模式。
 *
 * 边界（硬约束）：
 * - 产品路线固定（ADR-FT-08 / AIRR-FT08-S3，web v2-only）：
 *   `resolveSketchV2CanvasPickMode()` / `currentSketchV2CanvasPickMode()` 不带参数
 *   时恒为 `enforce`；`import.meta.env.VITE_SKETCH_V2_CANVAS_PICK` **不再读取**。
 *   显式 `raw` 参数仅供单元测试覆盖 off/enforce/非法值解析（非法值 fail-closed
 *   到 off 并给稳定诊断）。off = 零监听、零 RPC、既有列表/下拉逐字不变（仅显式
 *   测试参数可达）。
 * - 本模块不是第二套选择权威：不写 `store.canvas.selection` / iTwin selection /
 *   `connection.selectionSet`；一次拾取只把**既有候选键**回调给对话框，由对话框
 *   复用列表/下拉的同一 `setSelected` / `setEndVertexKey` 更新本地选择，提交载荷
 *   与列表/下拉选择完全一致。
 * - 身份只来自同一 output 视图：候选键 = 既有对话框候选键（hole
 *   `position.key`；upToVertex `v2|sketchElementId|positionKey`），绝不按数字
 *   id/坐标反推或铸造新身份。
 * - 非法/非候选/陈旧 output → 稳定错误（`web-sketch-v2-canvas-pick/*`），
 *   零写：不改选择、不发 FeatureOp/RPC。陈旧判定以 design/output pins
 *   （sketchRevision/designHash/outputRevision）为准。
 * - 命中阈值与既有 picker 同口径（控制点 ≤6px）；投影非有限 fail-closed。
 */

import * as React from 'react';
import type { ScreenViewport } from '@itwin/core-frontend';
import type { Point3d } from '@itwin/core-geometry';
import i18next from 'i18next';
import { sketchPlaneFrameFrom } from '../tools/sketch/sketch-plane.js';
import { HIT_CONTROL_POINT_PX, type ScreenPoint2 } from './sketch-entity-picker.js';
import {
  sketchV2SelectionPins,
  sketchV2SelectionPinsChanged,
  type SketchV2HolePositionView,
  type SketchV2OutputView,
  type SketchV2SelectionPins,
} from './sketch-v2-output-ui.js';

// =============================================================================
// Flag
// =============================================================================

export type SketchV2CanvasPickMode = 'off' | 'enforce';

export type SketchV2CanvasPickIssueCode =
  | 'web-sketch-v2-canvas-pick/invalid-mode'
  | 'web-sketch-v2-canvas-pick/unavailable'
  | 'web-sketch-v2-canvas-pick/miss'
  | 'web-sketch-v2-canvas-pick/not-candidate'
  | 'web-sketch-v2-canvas-pick/stale-output';

/** Locale-neutral 稳定诊断（UI 以 message key + `code @ path` 呈现）。 */
export interface SketchV2CanvasPickIssue {
  readonly code: SketchV2CanvasPickIssueCode;
  readonly path: string;
  readonly message: string;
}

const ISSUE_MESSAGE_KEYS: Readonly<Record<SketchV2CanvasPickIssueCode, string>> = Object.freeze({
  'web-sketch-v2-canvas-pick/invalid-mode': 'partStudio.sketchV2CanvasPick.invalidMode',
  'web-sketch-v2-canvas-pick/unavailable': 'partStudio.sketchV2CanvasPick.unavailable',
  'web-sketch-v2-canvas-pick/miss': 'partStudio.sketchV2CanvasPick.miss',
  'web-sketch-v2-canvas-pick/not-candidate': 'partStudio.sketchV2CanvasPick.notCandidate',
  'web-sketch-v2-canvas-pick/stale-output': 'partStudio.sketchV2CanvasPick.stale',
});

/** 本地化失败文案（颜色/severity 由调用方决定；文本恒含 `code @ path`）。 */
export function sketchV2CanvasPickIssueMessage(issue: SketchV2CanvasPickIssue): string {
  return i18next.t(ISSUE_MESSAGE_KEYS[issue.code], {
    code: issue.code,
    path: issue.path,
  });
}

export interface SketchV2CanvasPickModeResolution {
  /** 生效模式；非法值固定回落 off（fail-closed）。 */
  readonly mode: SketchV2CanvasPickMode;
  /** 非法配置诊断；合法/缺省时 undefined。 */
  readonly issue?: SketchV2CanvasPickIssue;
}

/**
 * 解析显式 `raw` 值。**产品调用方不传参** → 固定 `enforce`；env 不再读取。
 * 显式参数仅供单元测试覆盖解析：
 * - 缺省（不传参/undefined）→ enforce（固定的产品路线）；
 * - 空串 → off（显式测试输入；无诊断）；
 * - `off|enforce`（trim + 大小写不敏感，同既有 VITE_* 口径）→ 对应模式；
 * - 其它任何非空值 → off + `web-sketch-v2-canvas-pick/invalid-mode`（不猜意图）。
 */
export function resolveSketchV2CanvasPickMode(
  raw: string | undefined = 'enforce',
): SketchV2CanvasPickModeResolution {
  const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (normalized === '') return { mode: 'off' };
  if (normalized === 'off' || normalized === 'enforce') return { mode: normalized };
  return {
    mode: 'off',
    issue: {
      code: 'web-sketch-v2-canvas-pick/invalid-mode',
      path: 'VITE_SKETCH_V2_CANVAS_PICK',
      message: `invalid VITE_SKETCH_V2_CANVAS_PICK value "${raw.trim()}"; canvas pick stays off`,
    },
  };
}

/** 当前产品路由（固定 enforce；env 不再读取；测试请显式传 raw 调 resolver）。 */
export function currentSketchV2CanvasPickMode(): SketchV2CanvasPickModeResolution {
  return resolveSketchV2CanvasPickMode();
}

// =============================================================================
// Candidates / hit test (pure)
// =============================================================================

/**
 * 一个画布候选：既有对话框候选键 + output solved 局部坐标 + 世界坐标。
 * 身份只用 `key`（由调用方从既有候选映射）；`position/world` 只做命中/显示。
 */
export interface SketchV2CanvasPickCandidate {
  readonly key: string;
  readonly position: { readonly x: number; readonly y: number };
  readonly world: Point3d;
}

/**
 * output 视图 → 画布候选。`plane` 缺失（严格帧不可用）→ undefined（调用方禁用
 * 拾取，不回退 XY 缺省）。`keyFor` 缺省 = hole 候选自身的 `position.key`。
 */
export function buildSketchV2CanvasPickCandidates(
  view: SketchV2OutputView,
  keyFor: (position: SketchV2HolePositionView) => string = (position) => position.key,
): readonly SketchV2CanvasPickCandidate[] | undefined {
  if (view.plane === undefined) return undefined;
  const frame = sketchPlaneFrameFrom(view.plane);
  return view.holePositions.map((position) => ({
    key: keyFor(position),
    position: { x: position.position.x, y: position.position.y },
    world: frame.toWorld({ u: position.position.x, v: position.position.y }),
  }));
}

export interface SketchV2CanvasPickHit {
  readonly candidate: SketchV2CanvasPickCandidate;
  readonly distance: number;
}

/**
 * 屏幕命中最近的候选（控制点阈值，与既有 picker 同口径）。非有限投影/空候选
 * 返回 null（不猜最近元素）。
 */
export function hitTestSketchV2CanvasPickCandidates(
  candidates: readonly SketchV2CanvasPickCandidate[],
  point: ScreenPoint2,
  project: (world: Point3d) => ScreenPoint2,
  thresholdPx: number = HIT_CONTROL_POINT_PX,
): SketchV2CanvasPickHit | null {
  let best: SketchV2CanvasPickHit | undefined;
  for (const candidate of candidates) {
    const view = project(candidate.world);
    if (!Number.isFinite(view.x) || !Number.isFinite(view.y)) continue;
    const distance = Math.hypot(point.x - view.x, point.y - view.y);
    if (distance > thresholdPx) continue;
    if (best === undefined || distance < best.distance) best = { candidate, distance };
  }
  return best ?? null;
}

/** 命中 → 既有候选键，或稳定拒绝（miss / not-candidate）；不铸造新身份。 */
export type SketchV2CanvasPickDecision =
  | { readonly kind: 'pick'; readonly key: string }
  | { readonly kind: 'issue'; readonly issue: SketchV2CanvasPickIssue };

export function resolveSketchV2CanvasPickHit(
  hit: SketchV2CanvasPickHit | null,
  allowedKeys?: ReadonlySet<string>,
): SketchV2CanvasPickDecision {
  if (hit === null) {
    return {
      kind: 'issue',
      issue: {
        code: 'web-sketch-v2-canvas-pick/miss',
        path: 'canvas.pick',
        message: 'the canvas click did not hit a v2 output point/vertex candidate',
      },
    };
  }
  if (allowedKeys !== undefined && !allowedKeys.has(hit.candidate.key)) {
    return {
      kind: 'issue',
      issue: {
        code: 'web-sketch-v2-canvas-pick/not-candidate',
        path: `candidate:${hit.candidate.key}`,
        message: 'the hit identity is not one of the current dialog candidates',
      },
    };
  }
  return { kind: 'pick', key: hit.candidate.key };
}

export interface SketchV2CanvasPickArm {
  readonly view: SketchV2OutputView;
  readonly pins: SketchV2SelectionPins;
}

/**
 * 拾取会话期间 output/design 头是否移动（stale）。按 sketchId 对位比较
 * sketchRevision/designHash/outputRevision；视图集合变化同样视为 stale。
 */
export function sketchV2CanvasPickPinsChanged(
  armed: readonly SketchV2CanvasPickArm[],
  views: readonly SketchV2OutputView[],
): boolean {
  if (armed.length !== views.length) return true;
  const bySketchId = new Map(views.map((view) => [view.sketchId, view]));
  for (const entry of armed) {
    const current = bySketchId.get(entry.pins.sketchId);
    if (current === undefined) return true;
    if (sketchV2SelectionPinsChanged(entry.pins, sketchV2SelectionPins(current))) return true;
  }
  return false;
}

// =============================================================================
// Controlled pick hook (no selection authority, no writes)
// =============================================================================

const CLICK_SLOP_PX = 4;

export interface UseSketchV2CanvasPickOptions {
  /** 调用方显式武装的拾取模式（按钮进入；成功后调用方负责复位）。 */
  readonly active: boolean;
  readonly viewport?: ScreenViewport | null;
  /** 允许拾取的严格 output 视图（1..N；FeatureDialog 多目标草图）。 */
  readonly views: readonly SketchV2OutputView[];
  /** 视图 + output 位置 → 既有对话框候选键（不得铸造新身份）。 */
  readonly keyFor: (view: SketchV2OutputView, position: SketchV2HolePositionView) => string;
  /** 当前候选中允许拾取的键集（非法/陈旧键 → not-candidate 零写）。 */
  readonly allowedKeys?: ReadonlySet<string>;
  /** 对话框根节点：其内部指针事件不进入画布拾取。 */
  readonly ignoreRef?: React.RefObject<HTMLElement | null>;
  readonly onPick: (key: string) => void;
  readonly onIssue: (issue: SketchV2CanvasPickIssue) => void;
  readonly onCancel?: () => void;
}

interface ArmedSession {
  readonly candidates: readonly SketchV2CanvasPickCandidate[];
  readonly pins: readonly SketchV2CanvasPickArm[];
}

function staleIssue(armed: ArmedSession): SketchV2CanvasPickIssue {
  return {
    code: 'web-sketch-v2-canvas-pick/stale-output',
    path: `sketchV2Output:${armed.pins.map((entry) => entry.pins.sketchId).join(',')}`,
    message: 'the sketch output head changed after the canvas pick session armed',
  };
}

/**
 * 受控画布拾取会话。仅在 `active` 且 viewport/候选可用时挂 window capture
 * 监听；画布点击被本层吞掉（不触发相机/选择工具），命中只回调既有候选键。
 * 不写 store/模型，不发 RPC。
 */
export function useSketchV2CanvasPick(options: UseSketchV2CanvasPickOptions): void {
  const { active, viewport, views } = options;
  const optionsRef = React.useRef(options);
  optionsRef.current = options;
  const armedRef = React.useRef<ArmedSession | null>(null);
  const downRef = React.useRef<ScreenPoint2 | null>(null);

  React.useEffect(() => {
    if (!active || !viewport?.canvas) {
      armedRef.current = null;
      downRef.current = null;
      return;
    }
    const current = optionsRef.current;
    const candidates: SketchV2CanvasPickCandidate[] = [];
    const pins: SketchV2CanvasPickArm[] = [];
    for (const view of current.views) {
      const built = buildSketchV2CanvasPickCandidates(
        view,
        (position) => current.keyFor(view, position),
      );
      if (built === undefined) continue;
      candidates.push(...built);
      pins.push({ view, pins: sketchV2SelectionPins(view) });
    }
    if (candidates.length === 0) {
      armedRef.current = null;
      current.onIssue({
        code: 'web-sketch-v2-canvas-pick/unavailable',
        path: 'canvas.pick.candidates',
        message: 'no v2 output point/vertex candidate is available for canvas picking',
      });
      return;
    }
    const armed: ArmedSession = { candidates, pins };
    armedRef.current = armed;
    downRef.current = null;

    const canvas = viewport.canvas;
    const previousCursor = canvas.style.cursor;
    canvas.style.cursor = 'crosshair';
    const local = (event: PointerEvent): ScreenPoint2 => {
      const rect = canvas.getBoundingClientRect();
      return { x: event.clientX - rect.left, y: event.clientY - rect.top };
    };
    const inCanvas = (point: ScreenPoint2): boolean => {
      const rect = canvas.getBoundingClientRect();
      return point.x >= 0 && point.y >= 0 && point.x <= rect.width && point.y <= rect.height;
    };
    const project = (world: Point3d): ScreenPoint2 => {
      const view = viewport.worldToView(world);
      return { x: view.x, y: view.y };
    };

    const onDown = (event: PointerEvent): void => {
      if (event.button !== 0) return;
      const target = event.target;
      if (!(target instanceof Node)) return;
      if (current.ignoreRef?.current?.contains(target) === true) return;
      if (target !== canvas && !canvas.contains(target)) return;
      const point = local(event);
      if (!inCanvas(point)) return;
      downRef.current = point;
      // 拾取模式下画布点击不启动相机旋转/选择工具手势。
      event.preventDefault();
      event.stopPropagation();
    };

    const onUp = (event: PointerEvent): void => {
      const pending = downRef.current;
      downRef.current = null;
      if (pending === null || event.button !== 0) return;
      const up = local(event);
      if (!inCanvas(up)) return;
      if (Math.hypot(up.x - pending.x, up.y - pending.y) > CLICK_SLOP_PX) return;
      event.preventDefault();
      event.stopPropagation();
      const latest = optionsRef.current;
      if (sketchV2CanvasPickPinsChanged(armed.pins, latest.views)) {
        latest.onIssue(staleIssue(armed));
        latest.onCancel?.();
        return;
      }
      const decision = resolveSketchV2CanvasPickHit(
        hitTestSketchV2CanvasPickCandidates(armed.candidates, up, project),
        latest.allowedKeys,
      );
      if (decision.kind === 'issue') {
        latest.onIssue(decision.issue);
        latest.onCancel?.();
        return;
      }
      latest.onPick(decision.key);
    };

    const onPointerCancel = (): void => {
      downRef.current = null;
      optionsRef.current.onCancel?.();
    };

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape') return;
      downRef.current = null;
      event.preventDefault();
      event.stopPropagation();
      optionsRef.current.onCancel?.();
    };

    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('pointerup', onUp, true);
    window.addEventListener('pointercancel', onPointerCancel, true);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      armedRef.current = null;
      downRef.current = null;
      canvas.style.cursor = previousCursor;
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('pointerup', onUp, true);
      window.removeEventListener('pointercancel', onPointerCancel, true);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [active, viewport]);

  // 会话期间 output/design 头移动 → 主动作废（不等到下一次点击）。
  React.useEffect(() => {
    if (!active) return;
    const armed = armedRef.current;
    if (armed === null) return;
    if (!sketchV2CanvasPickPinsChanged(armed.pins, views)) return;
    optionsRef.current.onIssue(staleIssue(armed));
    optionsRef.current.onCancel?.();
  }, [active, views]);
}
