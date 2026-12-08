/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * R3（review3）：树「粘贴到草图中」目标行的 v2 写门（纯函数，单测直测）。
 *
 * 粘贴是 legacy `updateSketch`（entities+constraints 整表）写通道；web 尚未
 * 接线 v2 编辑，因此目标树行命中以下任一条件必须 fail-closed（FeatureTree
 * 菜单禁用 + Sidebar handler 防御性拒收，零 `updateSketch`）：
 * - 行身份非法（稳定 code/path）；
 * - 行声明 `paramsVersion:2`（ParamsEnvelope v2）；
 * - 行内 sketch params 的 v2 字段非法（revision/region 等）；
 * - 行内 sketch params 为 `paramsVersion:2`。
 * 缺行同样拒收（不按未知目标写）。`paramsVersion:1` 与 legacy 行放行。
 *
 * 菜单侧（FeatureTree）传入已解析的 FeatureNode（identity 投影 + params）；
 * handler 侧（PartStudioSidebar）传入原始 FeatureTreeEntry，identity 由本函数
 * 自行经 `readFeatureTreeEntryIdentity` 解析。两侧共用同一判定，防止漂移。
 */

import {
  readFeatureTreeEntryIdentity,
  readSketchIdentity,
  type FeatureIdentityView,
  type RpcV2Issue,
} from './rpc-v2-readsurface.js';

/** 目标行最小形状（FeatureNode 与 FeatureTreeEntry 均满足）。 */
export interface PasteSketchTargetRow {
  readonly id: string;
  readonly params?: unknown;
  /** 已解析的只读身份投影；缺省时本函数按原始条目重新校验。 */
  readonly identity?: FeatureIdentityView;
}

export type PasteSketchTargetGate =
  | { readonly kind: 'missing' }
  | { readonly kind: 'identity-invalid'; readonly issue: RpcV2Issue }
  | { readonly kind: 'identity-v2' }
  | { readonly kind: 'sketch-invalid'; readonly issue: RpcV2Issue }
  | { readonly kind: 'sketch-v2' };

/** 目标行的稳定拒绝原因（locale-neutral 部分，UI 侧再包 i18n 前缀）。 */
export function pasteSketchTargetGateIssue(
  gate: PasteSketchTargetGate,
): RpcV2Issue | undefined {
  return gate.kind === 'identity-invalid' || gate.kind === 'sketch-invalid'
    ? gate.issue
    : undefined;
}

export function pasteSketchTargetGate(
  row: PasteSketchTargetRow | undefined,
): PasteSketchTargetGate | undefined {
  if (row === undefined) return { kind: 'missing' };
  const identity = row.identity
    ?? readFeatureTreeEntryIdentity(row, `featureTree:${row.id}`);
  if (identity.kind === 'invalid') return { kind: 'identity-invalid', issue: identity.issue };
  if (identity.kind === 'v2' && identity.paramsVersion === 2) return { kind: 'identity-v2' };
  const sketchPath = `sketch:${row.id}.params`;
  const sketchIdentity = readSketchIdentity(row.params, sketchPath);
  if (sketchIdentity.kind === 'invalid') {
    return {
      kind: 'sketch-invalid',
      issue: sketchIdentity.issue ?? {
        code: 'rpc-v2/invalid-envelope',
        path: sketchPath,
        message: 'invalid v2 sketch read surface',
      },
    };
  }
  if (sketchIdentity.paramsVersion === 2) return { kind: 'sketch-v2' };
  return undefined;
}
