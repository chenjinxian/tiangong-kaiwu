/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * R-SKETCH-24 READY 子集（审计 gap 12，2026-12-10）：v2 设计读数的**写入状态**
 * 纯解析（取代固定 “read-only / writes are not enabled” 文案）。
 *
 * 口径（与既有执行门一致，不新增第二写门）：
 * - v2 mode `off` → `off`（legacy；读数不显示状态）；
 * - 非法 `VITE_SKETCH_V2_EDITOR` → `blocked`（fail-closed 到 off + 稳定诊断）；
 * - editor `off` → `read-only`（设计事实只读投影，写入未启用）；
 * - editor `shadow` → `shadow`（校验/预览但绝不派发，仍无写入）；
 * - editor `enforce` + 活动 v2 设计就绪 → `writes-enabled`（本构建默认关闭的
 *   v2 写入切片可达；**不是**产品启用声明）；
 * - editor `enforce` + 无 v2 设计（读数失败/不可用）→ `blocked`。
 *
 * 纯函数：不读环境/时钟/随机，不发 RPC，不写状态。
 */

import type { SketchV2EditorMode } from './sketch-v2-editor.js';
import type { SketchV2Mode } from './sketch-v2-readsurface.js';

export type SketchV2DesignWriteStatus =
  | 'off'
  | 'read-only'
  | 'shadow'
  | 'writes-enabled'
  | 'blocked';

export interface SketchV2DesignWriteStatusInput {
  readonly mode: SketchV2Mode;
  readonly editorMode: SketchV2EditorMode;
  /** 非法 editor 配置稳定诊断（`code @ path`）；缺省=合法。 */
  readonly editorModeIssue?: string;
  /** 当前读数是否有活动 v2 设计摘要（design 不可用=false）。 */
  readonly designReady: boolean;
}

export function resolveSketchV2DesignWriteStatus(
  input: SketchV2DesignWriteStatusInput,
): SketchV2DesignWriteStatus {
  if (input.mode === 'off')
    return 'off';
  if (input.editorModeIssue !== undefined)
    return 'blocked';
  if (input.editorMode === 'off')
    return 'read-only';
  if (input.editorMode === 'shadow')
    return 'shadow';
  return input.designReady ? 'writes-enabled' : 'blocked';
}

/** 稳定 i18n 键（zh-CN/en 同步维护；不拼接动态文本）。 */
export function sketchV2DesignWriteStatusMessageKey(
  status: SketchV2DesignWriteStatus,
): string {
  switch (status) {
    case 'off':
      return 'partStudio.sketch.system.v2.off';
    case 'read-only':
      return 'partStudio.sketch.system.v2.readOnly';
    case 'shadow':
      return 'partStudio.sketch.system.v2.shadow';
    case 'writes-enabled':
      return 'partStudio.sketch.system.v2.writesEnabled';
    case 'blocked':
      return 'partStudio.sketch.system.v2.writesBlocked';
  }
}
