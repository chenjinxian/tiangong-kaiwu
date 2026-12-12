/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * ADR-FT-08 S3：旧 v1 草图文档的只读判定（唯一谓词）。
 *
 * 文档内任一 sketch 行不是 v2 身份（`readFeatureTreeEntryIdentity` 非 v2，
 * 即 paramsVersion 非 2/featureInstanceId/paramsDigest 均无）→ 全文档模型只读。
 * 无 sketch 行或全部 sketch 行为 v2 → 可写。树未就绪/失败由调用方 fail-closed。
 */
import type { FeatureTreeEntry } from '@luban-cad/shared';
import { readFeatureTreeEntryIdentity } from './rpc-v2-readsurface.js';

export function isLegacySketchDocument(entries: readonly FeatureTreeEntry[]): boolean {
  return entries.some(
    (entry) => entry.featureType === 'sketch' && readFeatureTreeEntryIdentity(entry).kind !== 'v2',
  );
}
