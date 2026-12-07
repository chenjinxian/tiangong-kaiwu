/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * R1-FIX（review2）：FeatureOp 写者 params 代际声明（`paramsVersion`/`paramsDigest`）
 * 的唯一构造口径。
 *
 * 契约（shared `modeling/params-envelope.ts` 的 `readRawParamsDeclaration`）：
 * - `paramsDigest` 只在**显式 `paramsVersion:2`** 时合法；digest 无 version 或
 *   v1 + digest 都会 fail-closed（`params-envelope/invalid` / `legacy-params`）；
 * - v2 声明必须携带 canonical digest（若读面提供了 digest，则原样透传由后端
 *   复验）；v1/legacy 声明**不得**携带 digest。
 *
 * 此前对话框的预览/提交构造写作
 * `paramsVersion === 2 || paramsDigest === undefined ? {} : { paramsDigest }`，
 * 语义恰好倒置（v2 丢 digest、v1 带 digest）。本函数是修正后的单点实现。
 *
 * 现状：所有 FeatureOp 参数对话框（FeatureDialog/Hole/CPlane/Shell/MoveFace/
 * Draft/FeaturePattern/SplitPart/Transform）的 edit 模式预览/提交统一复用本
 * 函数，不得再各写一份条件（创建走 insertFeature，不携带代际声明）。
 */

export interface FeatureOpParamsDeclaration {
  readonly paramsVersion?: 1 | 2;
  readonly paramsDigest?: string;
}

/**
 * 构造 `insertFeature`/`updateParams` 的写者声明：
 * - `paramsVersion` 原样透传（undefined=旧载荷逐字不变）；
 * - `paramsDigest` 仅当 `paramsVersion === 2` 时透传。
 *
 * 注意：`paramsDigest` 是否等于当前 `params` 的 canonical digest 由调用方
 * 保证（读面 digest 只适用于未改写的 params；web 的 v2 编辑当前在门禁层整体
 * 禁写），后端仍会复验。
 */
export function featureOpParamsDeclaration(
  paramsVersion: 1 | 2 | undefined,
  paramsDigest: string | undefined,
): FeatureOpParamsDeclaration {
  return {
    ...(paramsVersion === undefined ? {} : { paramsVersion }),
    ...(paramsVersion === 2 && paramsDigest !== undefined ? { paramsDigest } : {}),
  };
}
