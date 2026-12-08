/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * 建模数值字段功能开关（Task B-07f）。
 *
 * `MODELING_FIELDS_V2_ENABLED` 是**编译期常量、缺省关**：只有显式改为 `true`
 * 才会让调用方把 `ExpressionNumberField` 切到 v2 单位感知求值；缺省走
 * `legacy`，与引入开关前的行为逐字节一致。
 *
 * 纯函数、无模块级可变状态：生产路径既不读取也不写入任何全局。ESM 导出常量
 * 只读，测试不得改写它；需要验证打开分支时，给 helper 传 override，或在测试
 * 文件内模块 mock（不触达生产路径）。
 */
import type { ExpressionFieldMode } from '../components/ExpressionNumberField.js';

/** 建模字段 v2 表达式求值总开关（缺省关；打开前按 ADR/Gate 流程评审）。 */
export const MODELING_FIELDS_V2_ENABLED = false;

/**
 * 建模数值字段应使用的表达式求值模式。
 *
 * @param enabled 显式 override（仅测试/诊断用）；缺省读取常量开关。
 * @returns `'v2'` 仅当 enabled 为 true；否则 `'legacy'`。
 */
export function expressionModeForModelingFields(
  enabled: boolean = MODELING_FIELDS_V2_ENABLED,
): ExpressionFieldMode {
  return enabled ? 'v2' : 'legacy';
}
