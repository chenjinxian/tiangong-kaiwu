/**
 * Copyright (c) LubanCAD. All rights reserved.
 *
 * B6 M-A5.2：面/边删除通道单测——同一 SolidModeling 命令内建缓存，
 * 持久拓扑 id 反查 cache id（facesFromId/edgesFromOwnId），再调
 * `deleteSubEntities` 并保存事务；不走 body 删除。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const editorMocks = vi.hoisted(() => ({
  startCommand: vi.fn(),
  createElementGeometryCache: vi.fn(),
  facesFromId: vi.fn(),
  edgesFromOwnId: vi.fn(),
  deleteSubEntities: vi.fn(),
}));

vi.mock('@itwin/editor-frontend', () => ({
  EditTools: { startCommand: editorMocks.startCommand },
  solidModelingIpc: {
    createElementGeometryCache: editorMocks.createElementGeometryCache,
    facesFromId: editorMocks.facesFromId,
    edgesFromOwnId: editorMocks.edgesFromOwnId,
    deleteSubEntities: editorMocks.deleteSubEntities,
  },
}));

import { editorBuiltInCmdIds, SubEntityType } from '@itwin/editor-common';
import type { BriefcaseConnection } from '@itwin/core-frontend';
import { deleteSelectedSubEntity } from '../canvas/subentity-delete.js';
import { registerBrepHoverController } from '../internal/brep-command-coordinator.js';
import type { CanvasSelection } from '../types.js';
import { DOC_VERSION_WRITE_DENIAL_CODES, docVersionDenialMessage } from './doc-version-denial.js';

function connection(): { key: string; saveChanges: ReturnType<typeof vi.fn> } {
  return { key: 'briefcase-key', saveChanges: vi.fn() };
}

beforeEach(() => {
  editorMocks.startCommand.mockReset().mockResolvedValue('cmd-1');
  editorMocks.createElementGeometryCache.mockReset().mockResolvedValue(true);
  editorMocks.facesFromId.mockReset().mockResolvedValue(['7']);
  editorMocks.edgesFromOwnId.mockReset().mockResolvedValue(['9']);
  editorMocks.deleteSubEntities.mockReset().mockResolvedValue({});
});

let unregisterHoverController: (() => void) | undefined;

afterEach(() => {
  unregisterHoverController?.();
  unregisterHoverController = undefined;
});

describe('deleteSelectedSubEntity', () => {
  it('face：blocked-kernel 前置拒绝——零 startCommand/缓存/反查/native/saveChanges', async () => {
    const conn = connection();
    const selection: CanvasSelection[] = [
      { kind: 'face', id: 'face:1:3', ownerBodyKey: '0x18', topologyId: { nodeId: 1, entityId: 3 }, cacheId: 7 },
    ];

    let rejected: unknown;
    try {
      await deleteSelectedSubEntity(conn as unknown as BriefcaseConnection, selection);
    } catch (err) {
      rejected = err;
    }

    expect(rejected).toMatchObject({ iTwinErrorId: { key: 'blocked-kernel' } });
    expect(String((rejected as Error).message)).toMatch(/^blocked-kernel: /);
    expect(editorMocks.startCommand).not.toHaveBeenCalled();
    expect(editorMocks.createElementGeometryCache).not.toHaveBeenCalled();
    expect(editorMocks.facesFromId).not.toHaveBeenCalled();
    expect(editorMocks.edgesFromOwnId).not.toHaveBeenCalled();
    expect(editorMocks.deleteSubEntities).not.toHaveBeenCalled();
    expect(conn.saveChanges).not.toHaveBeenCalled();
  });

  it('face 混在 edge 多选（face 非主选择）→ 整单 blocked-kernel 拒绝，不发 native', async () => {
    const conn = connection();
    const selection: CanvasSelection[] = [
      { kind: 'face', id: 'face:1:3', ownerBodyKey: '0x18', topologyId: { nodeId: 1, entityId: 3 } },
      { kind: 'edge', id: 'edge:2:5', ownerBodyKey: '0x19', topologyId: { nodeId: 2, entityId: 5 } },
    ];

    await expect(
      deleteSelectedSubEntity(conn as unknown as BriefcaseConnection, selection),
    ).rejects.toMatchObject({ iTwinErrorId: { key: 'blocked-kernel' } });
    expect(editorMocks.startCommand).not.toHaveBeenCalled();
    expect(editorMocks.createElementGeometryCache).not.toHaveBeenCalled();
    expect(editorMocks.deleteSubEntities).not.toHaveBeenCalled();
    expect(conn.saveChanges).not.toHaveBeenCalled();
  });

  it('edge：edgesFromOwnId → type=Edge', async () => {
    const conn = connection();
    await deleteSelectedSubEntity(conn as unknown as BriefcaseConnection, [
      { kind: 'edge', id: 'edge:2:5', ownerBodyKey: '0x19', topologyId: { nodeId: 2, entityId: 5 } },
    ]);

    expect(editorMocks.edgesFromOwnId).toHaveBeenCalledWith('0x19', 2, 5);
    expect(editorMocks.deleteSubEntities).toHaveBeenCalledWith(
      '0x19',
      { subEntities: [{ id: 9, type: SubEntityType.Edge }] },
      expect.anything(),
    );
  });

  it('edge 缺 topologyId / owner → 拒绝且不发起命令', async () => {
    const conn = connection();
    await expect(deleteSelectedSubEntity(conn as unknown as BriefcaseConnection, [
      { kind: 'edge', id: 'edge:2:5', ownerBodyKey: '0x18' },
    ])).rejects.toThrow(/topologyId/);
    await expect(deleteSelectedSubEntity(conn as unknown as BriefcaseConnection, [
      { kind: 'edge', id: 'edge:2:5', topologyId: { nodeId: 1, entityId: 2 } },
    ])).rejects.toThrow(/ownerBodyKey/);
    expect(editorMocks.startCommand).not.toHaveBeenCalled();
  });

  it('非 edge 选择（part/vertex/空）→ 稳定 blocked-unknown-capability，零命令/缓存/native', async () => {
    const conn = connection();
    const nonEdgeSelections: CanvasSelection[][] = [
      [{ kind: 'part', id: 'p1', ownerBodyKey: '0x18', topologyId: { nodeId: 1, entityId: 2 } }],
      [{ kind: 'vertex', id: 'v1', ownerBodyKey: '0x18', topologyId: { nodeId: 1, entityId: 2 } }],
      [],
      [{ kind: 'edge', id: 'edge:2:5', ownerBodyKey: '0x19', topologyId: { nodeId: 2, entityId: 5 } }, { kind: 'part', id: 'p1' }],
    ];

    for (const selection of nonEdgeSelections) {
      await expect(
        deleteSelectedSubEntity(conn as unknown as BriefcaseConnection, selection),
      ).rejects.toMatchObject({ iTwinErrorId: { key: 'blocked-unknown-capability' } });
    }

    expect(editorMocks.startCommand).not.toHaveBeenCalled();
    expect(editorMocks.createElementGeometryCache).not.toHaveBeenCalled();
    expect(editorMocks.deleteSubEntities).not.toHaveBeenCalled();
    expect(conn.saveChanges).not.toHaveBeenCalled();
  });

  it('native 反查 id 不能构成合法 edge 记录 → 在 deleteSubEntities IPC 前稳定拒绝，零保存', async () => {
    editorMocks.edgesFromOwnId.mockResolvedValue(['not-a-number']);
    const conn = connection();

    await expect(deleteSelectedSubEntity(conn as unknown as BriefcaseConnection, [
      { kind: 'edge', id: 'edge:2:5', ownerBodyKey: '0x19', topologyId: { nodeId: 2, entityId: 5 } },
    ])).rejects.toMatchObject({ iTwinErrorId: { key: 'blocked-unknown-capability' } });

    expect(editorMocks.deleteSubEntities).not.toHaveBeenCalled();
    expect(conn.saveChanges).not.toHaveBeenCalled();
  });

  // N3D (N3-REVIEW2 P2): `Number("")`/`Number(" ")` is 0, so the old mapping
  // could turn a malformed native cache id into a real cache id 0 and delete
  // the wrong edge. Only non-empty decimal integers (safe JS integer) are
  // accepted; every other wire string fails closed before the IPC.
  it.each([
    '', ' ', '\t', '\n', ' 9', '9 ', '+9', '-1', '1.0', '1e2', '0x10', '9,0', '9007199254740993',
  ])('native 反查 id 非十进制整数 (%j) → blocked-unknown-capability，零 deleteSubEntities/saveChanges', async (rawId) => {
    editorMocks.edgesFromOwnId.mockResolvedValue([rawId]);
    const conn = connection();

    await expect(deleteSelectedSubEntity(conn as unknown as BriefcaseConnection, [
      { kind: 'edge', id: 'edge:2:5', ownerBodyKey: '0x19', topologyId: { nodeId: 2, entityId: 5 } },
    ])).rejects.toMatchObject({ iTwinErrorId: { key: 'blocked-unknown-capability' } });

    expect(editorMocks.deleteSubEntities).not.toHaveBeenCalled();
    expect(conn.saveChanges).not.toHaveBeenCalled();
  });

  it('mixed 合法/非法 native cache id → 整单拒绝，零 deleteSubEntities/saveChanges', async () => {
    editorMocks.edgesFromOwnId.mockResolvedValue(['7', '']);
    const conn = connection();

    await expect(deleteSelectedSubEntity(conn as unknown as BriefcaseConnection, [
      { kind: 'edge', id: 'edge:2:5', ownerBodyKey: '0x19', topologyId: { nodeId: 2, entityId: 5 } },
    ])).rejects.toMatchObject({ iTwinErrorId: { key: 'blocked-unknown-capability' } });

    expect(editorMocks.deleteSubEntities).not.toHaveBeenCalled();
    expect(conn.saveChanges).not.toHaveBeenCalled();
  });

  it('合法的 "0" 十进制 cache id 仍可选址（拒绝的是空串/空白导致的隐式 0）', async () => {
    editorMocks.edgesFromOwnId.mockResolvedValue(['0']);
    const conn = connection();

    await deleteSelectedSubEntity(conn as unknown as BriefcaseConnection, [
      { kind: 'edge', id: 'edge:2:5', ownerBodyKey: '0x19', topologyId: { nodeId: 2, entityId: 5 } },
    ]);

    expect(editorMocks.deleteSubEntities).toHaveBeenCalledWith(
      '0x19',
      { subEntities: [{ id: 0, type: SubEntityType.Edge }] },
      expect.anything(),
    );
  });

  it('edge 反查无 cache id → 抛错且不删除', async () => {
    editorMocks.edgesFromOwnId.mockResolvedValue([]);
    const conn = connection();
    await expect(deleteSelectedSubEntity(conn as unknown as BriefcaseConnection, [
      { kind: 'edge', id: 'edge:2:5', ownerBodyKey: '0x19', topologyId: { nodeId: 2, entityId: 5 } },
    ])).rejects.toThrow(/反查边/);
    expect(editorMocks.deleteSubEntities).not.toHaveBeenCalled();
  });

  it('IPC 返回 undefined → 抛错且不保存', async () => {
    editorMocks.deleteSubEntities.mockResolvedValue(undefined);
    const conn = connection();
    await expect(deleteSelectedSubEntity(conn as unknown as BriefcaseConnection, [
      { kind: 'edge', id: 'edge:2:5', ownerBodyKey: '0x19', topologyId: { nodeId: 2, entityId: 5 } },
    ])).rejects.toThrow(/未返回几何结果/);
    expect(conn.saveChanges).not.toHaveBeenCalled();
  });

  it('注册 hover 控制器时：建缓存/反查/删除/保存全在 suspend 与 resume 之间', async () => {
    const events: string[] = [];
    unregisterHoverController = registerBrepHoverController({
      suspend: async () => { events.push('suspend'); },
      resume: () => { events.push('resume'); },
    });
    editorMocks.startCommand.mockImplementation(async () => { events.push('startCommand'); return 'cmd-1'; });
    editorMocks.createElementGeometryCache.mockImplementation(async () => { events.push('cache'); return true; });
    editorMocks.edgesFromOwnId.mockImplementation(async () => { events.push('edgesFromOwnId'); return ['9']; });
    editorMocks.deleteSubEntities.mockImplementation(async () => { events.push('delete'); return {}; });
    const conn = connection();
    conn.saveChanges.mockImplementation(async () => { events.push('saveChanges'); });

    await deleteSelectedSubEntity(conn as unknown as BriefcaseConnection, [
      { kind: 'edge', id: 'edge:2:5', ownerBodyKey: '0x19', topologyId: { nodeId: 2, entityId: 5 } },
    ]);

    expect(events).toEqual([
      'suspend', 'startCommand', 'cache', 'edgesFromOwnId', 'delete', 'saveChanges', 'resume',
    ]);
  });

  it('注册 hover 控制器时：命令失败仍 resume（队列不悬挂）', async () => {
    const events: string[] = [];
    unregisterHoverController = registerBrepHoverController({
      suspend: async () => { events.push('suspend'); },
      resume: () => { events.push('resume'); },
    });
    editorMocks.deleteSubEntities.mockImplementation(async () => { events.push('delete'); return undefined; });
    const conn = connection();

    await expect(deleteSelectedSubEntity(conn as unknown as BriefcaseConnection, [
      { kind: 'edge', id: 'edge:2:5', ownerBodyKey: '0x19', topologyId: { nodeId: 2, entityId: 5 } },
    ])).rejects.toThrow(/未返回几何结果/);

    expect(events).toEqual(['suspend', 'delete', 'resume']);
    expect(conn.saveChanges).not.toHaveBeenCalled();
  });

  it('face 拒绝不触发 hover suspend/resume（零命令协调器参与）', async () => {
    const events: string[] = [];
    unregisterHoverController = registerBrepHoverController({
      suspend: async () => { events.push('suspend'); },
      resume: () => { events.push('resume'); },
    });
    const conn = connection();

    await expect(deleteSelectedSubEntity(conn as unknown as BriefcaseConnection, [
      { kind: 'face', id: 'face:1:3', ownerBodyKey: '0x18', topologyId: { nodeId: 1, entityId: 3 } },
    ])).rejects.toMatchObject({ iTwinErrorId: { key: 'blocked-kernel' } });

    expect(events).toEqual([]);
    expect(editorMocks.startCommand).not.toHaveBeenCalled();
  });

  // S6 Stage 0b：direct edit 的 DOC_VERSION_* 拒绝发生在 editor 写门
  // （deleteSubEntities 之前/之中）；前端必须把稳定码原样上抛给宿主 toast，
  // 且不得 saveChanges（本地事务零写）、不得重试。
  it.each(DOC_VERSION_WRITE_DENIAL_CODES)(
    'S6：deleteSubEntities 拒绝 %s → 稳定码上抛、零 saveChanges、零重试',
    async (code) => {
      editorMocks.deleteSubEntities.mockRejectedValueOnce(new Error(docVersionDenialMessage(code)));
      const conn = connection();

      await expect(deleteSelectedSubEntity(conn as unknown as BriefcaseConnection, [
        { kind: 'edge', id: 'edge:2:5', ownerBodyKey: '0x19', topologyId: { nodeId: 2, entityId: 5 } },
      ])).rejects.toThrow(code);

      expect(editorMocks.startCommand).toHaveBeenCalledTimes(1);
      expect(editorMocks.createElementGeometryCache).toHaveBeenCalledTimes(1);
      expect(editorMocks.deleteSubEntities).toHaveBeenCalledTimes(1);
      expect(conn.saveChanges).not.toHaveBeenCalled();
      await new Promise((resolve) => setTimeout(resolve, 25));
      expect(editorMocks.deleteSubEntities).toHaveBeenCalledTimes(1);
    },
  );
});
