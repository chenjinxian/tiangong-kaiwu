/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W06 glyph pick（2026-12-09，默认 off）：v2 非尺寸约束 glyph 的只读命中
 * 身份与悬停实体映射。
 *
 * 边界：
 * - glyph annotation id 形如 `constraint-<lbid_...>`（`buildSketchV2ConstraintGlyphs`
 *   与显示同源）；只有 shared canonical `StableId` 才产出身份。v1 数字 id、
 *   预览哨兵、数组下标、畸形 id 一律 fail-closed（不猜、不回退数字身份）。
 * - 命中/悬停只返回 canonical `constraintId` / 设计内稳定 entity id；零 store
 *   写、零 RPC、零工具注册。
 * - 悬停实体映射只接受 entity/vertex binding（v2 写路径可稳定解析的形态）；
 *   origin/external binding 与设计里不存在的实体跳过，不猜代理实体。
 * - 本模块不改 v1 `constraintIdFromGlyphId`（数字 id 解析逐字不变）。
 */

import {
  isCanonicalStableId,
  type SketchDesignV2Read,
} from '@luban-cad/shared';
import type { SketchConstraintGlyphLayout } from '@luban-cad/viewer';
import {
  hitTestSketchConstraintGlyph,
  type ScreenPoint2,
} from './sketch-dimension-picker.js';

/** v2 glyph annotation id 前缀（与尺寸标注 `dimension-<id>` 同源口径）。 */
export const SKETCH_V2_GLYPH_ID_PREFIX = 'constraint-';

/**
 * v2 glyph id → canonical `lbid_` constraintId。
 *
 * 严格按 shared `isCanonicalStableId` 判定：`constraint-42`（v1 数字 id）、
 * `constraint--1000`（预览哨兵）、前缀不符、大写/长度不符的畸形 id → null。
 * 调用方零写（不选中、不删除、不回退 v1 数字通道）。
 */
export function canonicalConstraintIdFromGlyphId(id: string): string | null {
  if (!id.startsWith(SKETCH_V2_GLYPH_ID_PREFIX))
    return null;
  const value = id.slice(SKETCH_V2_GLYPH_ID_PREFIX.length);
  return isCanonicalStableId(value) ? value : null;
}

export interface SketchV2ConstraintGlyphHit {
  /** canonical `lbid_` constraintId（不是 v1 数字 id/数组下标）。 */
  readonly constraintId: string;
  readonly glyph: SketchConstraintGlyphLayout;
}

/**
 * glyph 屏幕命中（与绘制同一 viewer 布局）：方块矩形（含 tolerance 外扩）内取
 * 中心最近者；id 不是 canonical `constraint-<lbid_>` 时返回 null（fail-closed，
 * 不把覆盖层点击转成实体选择或数字 id）。
 */
export function hitTestSketchV2ConstraintGlyph(
  glyphs: readonly SketchConstraintGlyphLayout[],
  point: ScreenPoint2,
  tolerance = 1,
): SketchV2ConstraintGlyphHit | null {
  const glyph = hitTestSketchConstraintGlyph(glyphs, point, tolerance);
  if (glyph === null)
    return null;
  const constraintId = canonicalConstraintIdFromGlyphId(glyph.annotation.id);
  if (constraintId === null)
    return null;
  return { constraintId, glyph };
}

/**
 * v2 约束 → 设计内被引用实体 id（升序去重；悬停高亮用）。
 *
 * - `entity` binding → `entityId`；`vertex` binding → 其 `entityId`；
 * - `origin`/`external` binding 不是草图内实体 → 跳过；
 * - 约束不存在 / 实体不在当前设计 → 该条不产出（陈旧 glyph 不猜映射）。
 *
 * 只读、确定性；不修改输入设计。
 */
export function sketchV2ConstraintEntityIds(
  design: SketchDesignV2Read,
  constraintId: string,
): readonly string[] {
  const constraint = design.definition.constraints.find(
    (candidate) => candidate.id === constraintId,
  );
  if (constraint === undefined)
    return [];
  const entityIds = new Set(
    design.definition.entities.map((entity) => entity.id),
  );
  const referenced = new Set<string>();
  for (const binding of constraint.bindings) {
    const ref = binding.ref;
    if (ref.kind !== 'entity' && ref.kind !== 'vertex')
      continue;
    if (entityIds.has(ref.entityId))
      referenced.add(ref.entityId);
  }
  return [...referenced].sort();
}
