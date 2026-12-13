/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * ADR-FT-08 S3/S4：草图工具中没有 v2 写路径的命令集合。
 *
 * - 产品路线是 SketchDesign v2-only；这些命令的 v1 写路径已关闭。多数命令的
 *   v2 写路径尚未实现（S4），入口必须禁用/fail-closed，不得回退 v1。
 * - `Sketch.Midline` 与 `sketchTransform` 已在 S4b Stage-1 完成 v2 写路径
 *   接线，并在 Stage-2（本分支，2026-12-13）解除入口禁用以运行产品 E2/E3；
 *   二者仅为 v1-equivalent、非 1:1，产品 E2/E3 通过前不得合并/宣称完成。
 *   启用后仍只经 v2 写管道提交，不回退 v1。
 * - 保留 toolId 注册（不改 `v1-freeze` 的 39 registered toolIds）；S5 再处理
 *   退役。
 * - 不改变共享 capability `sketch`（否则会禁用全部草图工具）。
 */

/** Ribbon 命令 id 或真实 toolId（两者都可能出现在激活路径）。 */
export const SKETCH_V2_DISABLED_COMMANDS: ReadonlySet<string> = new Set([
  // 绘制/编辑工具
  'Sketch.Offset',
  'sketchSlot', // 真实 toolId Sketch.Slot（Ribbon 特例）
  'Sketch.Slot',
  'sketchFillet', // 真实 toolId Sketch.Fillet
  'Sketch.Fillet',
  'sketchChamfer', // 真实 toolId Sketch.Chamfer
  'Sketch.Chamfer',
  'Sketch.Bezier',
  // 约束
  'Sketch.Constraint.Pierce',
  'sketchPierce',
  // 投影/变换/导入/剪贴板/构造
  'sketchUse',
  'sketchIntersection',
  'sketchInsertDxf',
  'sketchConstruction',
  'sketchCopy',
  'sketchPaste',
]);

export function isSketchV2DisabledCommand(id: string): boolean {
  return SKETCH_V2_DISABLED_COMMANDS.has(id);
}

/** 稳定错误文本（`web-sketch-v2/v1-write-disabled @ tool:<id>`）。 */
export function sketchV2DisabledCommandMessage(id: string): string {
  return `web-sketch-v2/v1-write-disabled @ tool:${id}`;
}
