/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * W-16：草图树编辑入口的 **default-off v2 路由**（2026-12-09）。
 *
 * 背景：FeatureTree 双击 / 右键「编辑…」/ 特征行「编辑 <基础草图>…」三路都经
 * `handleEditSketch`，其存量语义是 legacy `SketchDialog`（✓ 提交 legacy
 * `updateSketch`）。v2 草图绝不能进该对话框；本模块提供：
 * - 入口开关 `isSketchV2EditEntryEnabled()`：仅当
 *   `VITE_SKETCH_V2_EDITOR=enforce` **且** `VITE_SKETCH_V2_MODE≠off`（两个
 *   既有 resolver 的组合）时为真；默认/off/shadow 构建行为逐字不变。
 * - 只读探针 `readSketchV2EditEntryDesign()`：`getSketchDesign` → shared 严格
 *   解析后按 C3b `classifySketchV2DesignRead` 的**同一判定语义**分派——
 *   ready=v2；元素 id 寻址的 `sketch/not-v2`/`sketch/migration-required`=legacy；
 *   canonical 寻址的同码与其它 unavailable/invalid=fail-closed 稳定错误。
 *   不引入第二套 v2/legacy 判定。
 * - 平面只取 v2 design 的 `definition.plane.resolvedFrame`（经 C3b 同一严格
 *   帧校验转 `SketchPlaneDto`）；不读树行 legacy `params.plane`，避免旧平面
 *   串场。帧非法 → fail-closed（不按 XY 缺省进入）。
 *
 * 边界：本模块只读（`getSketchDesign`），不写参数/不调 `applySketchEdit`、
 * 不打开 legacy 对话框；写路径仍归 useSketchSystem/applyV2Edit。
 */

import { LubanFeatureRpcInterface } from '@luban-cad/shared';
import type { SketchPlaneDto } from '@luban-cad/shared';
import { resolveSketchV2EditorMode } from './sketch-v2-editor.js';
import { resolveSketchV2Mode } from './sketch-v2-readsurface.js';
import {
  classifySketchV2DesignRead,
  sketchPlaneDtoFromV2Frame,
} from './sketch-v2-output-ui.js';

/** 本切片 web 稳定码（失败时 UI 以 code/path 本地化呈现）。 */
export type SketchV2EditEntryErrorCode =
  | 'web-sketch-v2-edit-entry/connection-unavailable'
  | 'web-sketch-v2-edit-entry/design-read-failed'
  | 'web-sketch-v2-edit-entry/identity-mismatch'
  | 'web-sketch-v2-edit-entry/invalid-plane';

export interface SketchV2EditEntryIssue {
  readonly code: string;
  readonly path: string;
}

/**
 * 入口开关：编辑器写开关必须 enforce，且只读 v2 模式不为 off（探针/设计读
 * 只在 shadow/enforce 有意义）。两个 resolver 都是既有唯一来源，非法值
 * fail-closed 到 off。
 */
export function isSketchV2EditEntryEnabled(): boolean {
  return resolveSketchV2EditorMode().mode === 'enforce'
    && resolveSketchV2Mode().mode !== 'off';
}

export type SketchV2EditEntryProbe =
  | { readonly kind: 'v2'; readonly plane: SketchPlaneDto }
  | { readonly kind: 'legacy' }
  | { readonly kind: 'blocked'; readonly issue: SketchV2EditEntryIssue };

/**
 * 只读探针：`getSketchDesign` + shared 严格解析 + C3b 同一分派。
 * - ready → v2（带 design 平面帧转换后的 DTO）；
 * - 元素 id 寻址的 `sketch/not-v2` / `sketch/migration-required` → legacy
 *   （调用方走原路径）；canonical 寻址的同码（v2 已删除/不存在）→ blocked；
 * - 传输失败 / 其它 unavailable / invalid / 平面帧非法 → blocked 稳定错误
 *   （调用方不得打开 legacy 对话框、不得进入草图模式）。
 */
export async function readSketchV2EditEntryDesign(
  connectionKey: string,
  sketchId: string,
  partStudioId?: string,
): Promise<SketchV2EditEntryProbe> {
  const path = `sketchDesign:${sketchId}`;
  let raw: unknown;
  try {
    const scopeArgs: [] | [string] = partStudioId === undefined ? [] : [partStudioId];
    raw = await LubanFeatureRpcInterface.getClient().getSketchDesign(
      connectionKey,
      sketchId,
      ...scopeArgs,
    );
  } catch {
    return {
      kind: 'blocked',
      issue: { code: 'web-sketch-v2-edit-entry/design-read-failed', path },
    };
  }
  const probe = classifySketchV2DesignRead(raw, path);
  if (probe.kind === 'legacy') return { kind: 'legacy' };
  if (probe.kind === 'v2') {
    const plane = sketchPlaneDtoFromV2Frame(probe.outcome.design.definition.plane.resolvedFrame);
    if (plane === undefined) {
      return {
        kind: 'blocked',
        issue: {
          code: 'web-sketch-v2-edit-entry/invalid-plane',
          path: `${path}.definition.plane.resolvedFrame`,
        },
      };
    }
    return { kind: 'v2', plane };
  }
  return { kind: 'blocked', issue: { code: probe.issue.code, path: probe.issue.path } };
}

/** 显式 v2 行与探针结果矛盾的稳定错误（fail-closed，不按 legacy 进入）。 */
export function sketchV2EditEntryIdentityMismatch(sketchId: string): SketchV2EditEntryIssue {
  return {
    code: 'web-sketch-v2-edit-entry/identity-mismatch',
    path: `sketch:${sketchId}`,
  };
}

/** 连接缺失时的稳定错误（不猜 scope、不打开 legacy 对话框）。 */
export function sketchV2EditEntryConnectionUnavailable(sketchId: string): SketchV2EditEntryIssue {
  return {
    code: 'web-sketch-v2-edit-entry/connection-unavailable',
    path: `sketch:${sketchId}`,
  };
}
