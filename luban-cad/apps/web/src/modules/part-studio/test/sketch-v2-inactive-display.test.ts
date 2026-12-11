// R-SKETCH-24 READY 子集（gap 7，default off）：会话保留非活动 v2 草图显示的
// 纯失效判据。快照只在 v2 mode≠off、无活动草图、连接/Part Studio/特征树引用
// 全部一致时显示；任何刷新/切换都 fail-closed 不显示（过期几何绝不显示）。

import { describe, expect, it } from 'vitest';
import type { FeatureTreeEntry } from '@luban-cad/shared';
import { Point3d } from '@itwin/core-geometry';
import type { SketchV2DisplayModel } from '../internal/sketch-v2-display.js';
import {
  shouldShowSketchV2InactiveDisplay,
  type SketchV2InactiveDisplayContext,
  type SketchV2InactiveDisplaySnapshot,
} from '../internal/sketch-v2-inactive-display.js';

const MODEL: SketchV2DisplayModel = {
  sketchId: `lbid_${'1'.repeat(32)}`,
  sketchRevision: 3,
  designHash: `sha256:${'a'.repeat(64)}`,
  curves: [{
    entityId: `lbid_${'2'.repeat(32)}`,
    kind: 'line',
    points: [Point3d.create(0, 0, 0), Point3d.create(10, 0, 0)],
    closed: false,
    construction: false,
  }],
  vertices: [],
  points: [],
  issues: [],
};

const TREE: readonly FeatureTreeEntry[] = Object.freeze([{
  id: 'sketch-1',
  featureType: 'sketch',
  orderKey: 1,
  suppressed: false,
  status: 0,
  params: {},
}]);

const SNAPSHOT: SketchV2InactiveDisplaySnapshot = {
  model: MODEL,
  connectionKey: 'conn-1',
  partStudioId: 'ps-1',
  tree: TREE,
  activeSketchElementId: 'sketch-element-1',
};

function context(overrides: Partial<SketchV2InactiveDisplayContext> = {}): SketchV2InactiveDisplayContext {
  return {
    sketchV2Mode: 'enforce',
    sketchActive: false,
    activeSketchElementId: null,
    connectionKey: 'conn-1',
    partStudioId: 'ps-1',
    tree: TREE,
    ...overrides,
  };
}

describe('shouldShowSketchV2InactiveDisplay', () => {
  it('无快照 → false', () => {
    expect(shouldShowSketchV2InactiveDisplay(null, context())).toBe(false);
    expect(shouldShowSketchV2InactiveDisplay(undefined, context())).toBe(false);
  });

  it('v2 mode off → false（legacy 界面逐字不变）', () => {
    expect(shouldShowSketchV2InactiveDisplay(SNAPSHOT, context({ sketchV2Mode: 'off' })))
      .toBe(false);
  });

  it('任意草图激活（含无 activeSketchId 的草稿）→ false', () => {
    expect(shouldShowSketchV2InactiveDisplay(SNAPSHOT, context({ sketchActive: true })))
      .toBe(false);
    expect(shouldShowSketchV2InactiveDisplay(
      SNAPSHOT,
      context({ activeSketchElementId: 'sketch-element-2' }),
    )).toBe(false);
  });

  it('连接 key 变化 → false（快照不跨连接复用）', () => {
    expect(shouldShowSketchV2InactiveDisplay(SNAPSHOT, context({ connectionKey: 'conn-2' })))
      .toBe(false);
  });

  it('Part Studio 变化 → false', () => {
    expect(shouldShowSketchV2InactiveDisplay(SNAPSHOT, context({ partStudioId: 'ps-2' })))
      .toBe(false);
  });

  it('特征树引用变化（撤销/重做/外部提交刷新）→ false', () => {
    const refreshed: readonly FeatureTreeEntry[] = [...TREE];
    expect(shouldShowSketchV2InactiveDisplay(SNAPSHOT, context({ tree: refreshed })))
      .toBe(false);
  });

  it('mode≠off、无活动草图、连接/PS/树引用一致 → true', () => {
    expect(shouldShowSketchV2InactiveDisplay(SNAPSHOT, context())).toBe(true);
    expect(shouldShowSketchV2InactiveDisplay(SNAPSHOT, context({ sketchV2Mode: 'shadow' })))
      .toBe(true);
  });

  it('undefined 连接/Part Studio 按相等比较（同一 undefined 可显示）', () => {
    const snapshot: SketchV2InactiveDisplaySnapshot = {
      ...SNAPSHOT,
      connectionKey: undefined,
      partStudioId: undefined,
    };
    expect(shouldShowSketchV2InactiveDisplay(snapshot, context({
      connectionKey: undefined,
      partStudioId: undefined,
    }))).toBe(true);
    expect(shouldShowSketchV2InactiveDisplay(snapshot, context({ connectionKey: 'conn-1' })))
      .toBe(false);
  });
});
