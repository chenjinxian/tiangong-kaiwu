/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * R-SKETCH-24 READY 子集（审计 gap 7，2026-12-10，默认 off）：**会话内保留**
 * 非活动 v2 草图显示。
 *
 * 现状约束（诚实边界）：
 * - v1 树行转换器跳过 `paramsVersion===2`（`sketch-curves.ts`），v2 读面
 *   （`useSketchSystem`）只服务活动草图；为非活动行显示需要在树刷新时对每个
 *   v2 行发 `getSketchDesign`——那是跨草图读投影/性能/会话策略，**本切片不做**
 *   （blocked-design；需 S7 读投影 DQ-19 与请求数决策）。
 * - 本切片只保留**最后一次退出的活动 v2 草图**显示模型（纯内存、零 RPC），
 *   以既有灰色非活动样式绘制；不可拾取、不可编辑。
 * - 失效（fail-closed）：连接 key 变化、Part Studio 变化、特征树引用变化
 *   （撤销/重做/外部提交/任何写后刷新）、进入任意草图。任何失效后不再显示，
 *   绝不显示可能已过期的几何。
 *
 * 纯函数：不读环境/时钟/随机，不发 RPC，不写模型。
 */

import type { FeatureTreeEntry } from '@luban-cad/shared';
import type { SketchV2DisplayModel } from './sketch-v2-display.js';
import type { SketchV2Mode } from './sketch-v2-readsurface.js';

export interface SketchV2InactiveDisplaySnapshot {
  readonly model: SketchV2DisplayModel;
  /** 捕获时的连接 key（undefined 与 undefined 相等）。 */
  readonly connectionKey: string | undefined;
  /** 捕获时的 Part Studio scope（undefined 与 undefined 相等）。 */
  readonly partStudioId: string | undefined;
  /** 捕获时的特征树引用（仅按引用比较；任何刷新都会使快照失效）。 */
  readonly tree: readonly FeatureTreeEntry[];
  /** 捕获时的活动草图元素 id（显示层身份，不是 canonical design id）。 */
  readonly activeSketchElementId: string;
}

export interface SketchV2InactiveDisplayContext {
  readonly sketchV2Mode: SketchV2Mode;
  /** 草图模式是否激活（任意草图，含 v1/新建草稿）。 */
  readonly sketchActive: boolean;
  readonly activeSketchElementId: string | null;
  readonly connectionKey: string | undefined;
  readonly partStudioId: string | undefined;
  readonly tree: readonly FeatureTreeEntry[];
}

/**
 * 会话保留快照是否应显示：
 * - v2 mode off → 否（legacy 界面逐字不变）；
 * - 任意草图激活（含新建草稿）→ 否（会话保留只在建模态显示）；
 * - 连接/Part Studio/特征树引用变化 → 否（过期几何不显示）。
 */
export function shouldShowSketchV2InactiveDisplay(
  snapshot: SketchV2InactiveDisplaySnapshot | null | undefined,
  context: SketchV2InactiveDisplayContext,
): boolean {
  if (snapshot === null || snapshot === undefined)
    return false;
  if (context.sketchV2Mode === 'off')
    return false;
  if (context.sketchActive || context.activeSketchElementId !== null)
    return false;
  if (snapshot.connectionKey !== context.connectionKey)
    return false;
  if (snapshot.partStudioId !== context.partStudioId)
    return false;
  return snapshot.tree === context.tree;
}
