/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * ADR-FT-08 S3：旧 v1 草图文档只读谓词表示测试。
 */
import { describe, expect, it } from 'vitest';
import type { FeatureTreeEntry } from '@luban-cad/shared';
import { isLegacySketchDocument } from '../internal/sketch-v2-document-readonly.js';

function sketchRow(id: string, extra: Partial<FeatureTreeEntry> = {}): FeatureTreeEntry {
  return { id, featureType: 'sketch', name: id, ...extra } as FeatureTreeEntry;
}

describe('isLegacySketchDocument', () => {
  it('v2 sketch row（paramsVersion:2）→ 文档可写', () => {
    expect(isLegacySketchDocument([sketchRow('s1', { paramsVersion: 2 } as never)])).toBe(false);
  });

  it('非法 v2 身份 → fail-closed 为只读', () => {
    expect(isLegacySketchDocument([sketchRow('s1', { featureInstanceId: 'lbid_s1' } as never)])).toBe(true);
  });

  it('legacy sketch row → 文档只读', () => {
    expect(isLegacySketchDocument([sketchRow('s1')])).toBe(true);
    expect(isLegacySketchDocument([sketchRow('s1', { paramsVersion: 1 } as never)])).toBe(true);
  });

  it('无草图或非草图行 → 可写（树是否就绪由调用方 fail-closed）', () => {
    expect(isLegacySketchDocument([])).toBe(false);
    expect(isLegacySketchDocument([{ id: 'f1', featureType: 'extrude', name: 'e' } as FeatureTreeEntry])).toBe(false);
  });
});
