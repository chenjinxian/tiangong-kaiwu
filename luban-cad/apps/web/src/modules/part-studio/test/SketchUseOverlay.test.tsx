// R2-WEB：草图「使用」源草图统一走 readSketchOrThrow——非法 v2 整次 Use 读面
// 拒收（稳定 code/path、零候选/零写），不得按 legacy 坐标/实体继续投影。
import React from 'react';
import { render, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BriefcaseConnection, ScreenViewport } from '@itwin/core-frontend';

const mocks = vi.hoisted(() => ({
  getSketch: vi.fn(),
}));

vi.mock('@luban-cad/shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@luban-cad/shared')>()),
  LubanFeatureRpcInterface: {
    getClient: () => ({ getSketch: mocks.getSketch }),
  },
}));

import { SketchUseOverlay } from '../components/SketchUseOverlay.js';

const connection = { key: 'model-key' } as BriefcaseConnection;
const viewport = {} as ScreenViewport;

function renderOverlay(onError: (message: string) => void) {
  render(
    <SketchUseOverlay
      viewport={viewport}
      connection={connection}
      sourceSketchIds={['sk-1']}
      onPick={vi.fn()}
      onPickBody={vi.fn()}
      onError={onError}
      onCancel={vi.fn()}
    />,
  );
}

beforeEach(() => {
  mocks.getSketch.mockReset();
});

describe('SketchUseOverlay R2-WEB 源草图 v2 读入口', () => {
  it('非法 v2 源草图 → 稳定错误、不消费 legacy 实体', async () => {
    mocks.getSketch.mockResolvedValue({
      id: 'sk-1',
      entities: [{ kind: 'line', id: 11, p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 } }],
      constraints: [],
      solve: { status: 'ok', dof: 0, failedConstraintIds: [], conflictingRank: [] },
      paramsVersion: 2,
      sketchRevision: 1,
      regions: [{
        area: 1,
        outerEntityIds: [11],
        regionId: `lbid_${'7'.repeat(32)}`,
        sketchRevision: 2,
      }],
    });
    const onError = vi.fn();
    renderOverlay(onError);
    await waitFor(() => expect(onError).toHaveBeenCalledTimes(1));
    expect(onError.mock.calls[0]![0]).toContain(
      'web-v2/region-revision-mismatch @ sketch:sk-1',
    );
  });

  it('legacy 源草图照常读取（缺省路径不变）', async () => {
    mocks.getSketch.mockResolvedValue({
      id: 'sk-1',
      entities: [{ kind: 'line', id: 11, p1: { x: 0, y: 0 }, p2: { x: 10, y: 0 } }],
      constraints: [],
      solve: { status: 'ok', dof: 0, failedConstraintIds: [], conflictingRank: [] },
      regions: [{ area: 1, outerEntityIds: [11] }],
    });
    const onError = vi.fn();
    renderOverlay(onError);
    await waitFor(() => expect(mocks.getSketch).toHaveBeenCalled());
    expect(onError).not.toHaveBeenCalled();
  });
});
