/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * P1-A sketch relations web route（Draft ADR 2026-12-10；ADR-FT-08 / S3 固定
 * `enforce`）：`resolveSketchV2RelationsMode` 的**唯一**解析点。
 *
 * Mirror（首切片）与 linear/circular pattern 共用本模块：不新增第二开关、
 * 不改变既有 v2 编辑器/读面语义。该模式只决定关系工具是否走 v2 relation
 * 路径；写仍只经既有 v2 编辑器门（`applyV2Edit`）。产品调用方不传参 → 固定
 * `enforce`；`import.meta.env.VITE_SKETCH_V2_RELATIONS` **不再读取**。显式
 * `raw` 参数仅供单元测试覆盖 off/enforce/非法值解析（非法值 fail-closed 到
 * off，带稳定诊断 `web-sketch-v2-relations/invalid-mode`）。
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
 * 解析显式 `raw` 值。**产品调用方不传参** → 固定 `enforce`；env 不再读取。
 * 显式参数仅供单元测试覆盖解析：
 * - 缺省（不传参/undefined）→ enforce（固定的产品路线）；
 * - 空串 → off（显式测试输入；无诊断）；
 * - `off|enforce`（trim + 大小写不敏感，同既有 VITE_* 口径）→ 对应模式；
 * - 其它任何非空值 → off + `web-sketch-v2-relations/invalid-mode`（绝不猜意图）。
 */
export function resolveSketchV2RelationsMode(
  raw: string | undefined = 'enforce',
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
