/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * P1-A sketch relations web flag（Draft ADR 2026-12-10，default off）：
 * `VITE_SKETCH_V2_RELATIONS=off|enforce` 的**唯一**解析点。
 *
 * Mirror（首切片）与 linear/circular pattern 共用本模块：不新增第二开关、
 * 不改变既有 `VITE_SKETCH_V2_EDITOR` / `VITE_SKETCH_V2_MODE` 语义。该开关只
 * 决定关系工具是否走 v2 relation 路径；写仍只经既有 v2 编辑器门
 * （`applyV2Edit`）。缺省/空串/非法值一律 fail-closed 到 off（非法值带稳定
 * 诊断 `web-sketch-v2-relations/invalid-mode`）。
 */

export type SketchV2RelationsMode = 'off' | 'enforce';

export interface SketchV2RelationsModeIssue {
  readonly code: 'web-sketch-v2-relations/invalid-mode';
  readonly path: 'VITE_SKETCH_V2_RELATIONS';
  readonly message: string;
}

export interface SketchV2RelationsModeResolution {
  /** 生效模式；非法值固定回落 off（fail-closed）。 */
  readonly mode: SketchV2RelationsMode;
  /** 非法配置诊断；合法/缺省时 undefined。 */
  readonly issue?: SketchV2RelationsModeIssue;
}

/**
 * 解析 `VITE_SKETCH_V2_RELATIONS`：
 * - 缺省/空串 → off（构建缺省即产品缺省）；
 * - `off|enforce`（trim + 大小写不敏感，同既有 VITE_* 口径）→ 对应模式；
 * - 其它任何非空值 → off + `web-sketch-v2-relations/invalid-mode`（绝不猜意图）。
 */
export function resolveSketchV2RelationsMode(
  raw: string | undefined = import.meta.env.VITE_SKETCH_V2_RELATIONS,
): SketchV2RelationsModeResolution {
  const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (normalized === '') return { mode: 'off' };
  if (normalized === 'off' || normalized === 'enforce') return { mode: normalized };
  return {
    mode: 'off',
    issue: {
      code: 'web-sketch-v2-relations/invalid-mode',
      path: 'VITE_SKETCH_V2_RELATIONS',
      message: `invalid VITE_SKETCH_V2_RELATIONS value "${raw.trim()}"; sketch v2 relations stay off`,
    },
  };
}
