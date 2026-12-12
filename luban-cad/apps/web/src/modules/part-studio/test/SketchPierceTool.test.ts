/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * R2-WEB（review2 P1）：草图穿透（PIERCE）模型边候选的 body 信任边界——
 * 与 Use 覆盖层/树/选择同源（readTrustedBodies）。非法 v2 body 不得进入
 * `loadSketchUseBodyCandidates`；候选 owner 不在 trusted 集 → 整批拒绝并
 * 暴露稳定诊断（绝不写 externalRefs）。
 *
 * 测试触达：私有方法经 unknown 窄化调用（工具生命周期不触 IModelApp 安装链）。
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { IModelApp, OutputMessagePriority } from '@itwin/core-frontend';
import type { BodyInfo } from '@luban-cad/shared';
import type { SketchUseBodyCandidate } from '../internal/sketch-use-candidates.js';

const systemRef = vi.hoisted(() => ({ current: undefined as unknown }));
const loader = vi.hoisted(() => ({ load: vi.fn() }));

vi.mock('@itwin/core-frontend', () => {
  class Tool {
    public static toolId = '';
    public static iconSpec = '';
    public static namespace = '';
    public get toolId(): string { return (this.constructor as typeof Tool).toolId; }
    public async run(): Promise<boolean> { return true; }
    public async exitTool(): Promise<void> { /* noop */ }
    public async onPostInstall(): Promise<void> { /* noop */ }
    public async onCleanup(): Promise<void> { /* noop */ }
    public initLocateElements(..._args: unknown[]): void { /* noop */ }
    public requireWriteableTarget(): boolean { return true; }
  }
  class PrimitiveTool extends Tool { /* 空白基类 */ }
  return {
    Tool,
    PrimitiveTool,
    EventHandled: { Yes: 1, No: 0 },
    IModelApp: {
      notifications: { outputPrompt: vi.fn(), outputMessage: vi.fn() },
      tools: { register: vi.fn() },
    },
    NotifyMessageDetails: class {
      constructor(public priority: unknown, public message: unknown) { /* 可观测 toast */ }
    },
    OutputMessagePriority: { None: 0, Error: 10, Warning: 11, Info: 12 },
    GraphicType: { WorldOverlay: 1 },
  };
});

vi.mock('../hooks/useSketchSystem.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../hooks/useSketchSystem.js')>()),
  getSketchSystem: () => systemRef.current,
}));

vi.mock('../internal/sketch-use-candidates.js', () => ({
  loadSketchUseBodyCandidates: loader.load,
}));

vi.mock('../internal/brep-topology.js', () => ({
  readBrepEdgeHandles: vi.fn(async () => []),
}));

vi.mock('../internal/brep-command-coordinator.js', () => ({
  withExclusiveBrepCommand: async <T>(run: () => Promise<T>): Promise<T> => run(),
}));

import { PierceAddTool } from '../tools/sketch/SketchPierceTool.js';

interface PierceProbe {
  _loadEdgeCandidates(): Promise<void>;
  _edgesError?: string;
  _edges: readonly SketchUseBodyCandidate[];
}

function probe(): PierceProbe {
  return new PierceAddTool() as unknown as PierceProbe;
}

const TRUSTED_BODY: BodyInfo = { bodyKey: '0x1', name: 'Body 1', active: true, authored: true };
const INVALID_V2_BODY = {
  bodyKey: '0x2',
  name: 'Bad v2 body',
  active: true,
  authored: true,
  bodyId: 'not-a-canonical-body-id',
  refVersion: 2,
} as unknown as BodyInfo;

function candidate(bodyKey: string): SketchUseBodyCandidate {
  return {
    kind: 'edge',
    bodyKey,
    subEntityId: 7,
    topologyRef: { nodeId: 1, entityId: 2 },
    part: 'curve',
    curveKind: 'line',
    curve: { kind: 'line', p0: [0, 0, 0], p1: [1, 0, 0] },
  };
}

function setSystem(bodies: readonly BodyInfo[]): void {
  systemRef.current = {
    connection: { key: 'model-key' },
    bodies,
  };
}

beforeEach(() => {
  systemRef.current = undefined;
  loader.load.mockReset();
});

describe('R2-WEB review2：PIERCE 候选加载的 body 信任边界', () => {
  it('非法 v2 body 在场 → 不调用候选加载，稳定诊断可见（fail-closed）', async () => {
    setSystem([TRUSTED_BODY, INVALID_V2_BODY]);
    const tool = probe();
    await tool._loadEdgeCandidates();
    expect(loader.load).not.toHaveBeenCalled();
    expect(tool._edges).toEqual([]);
    expect(tool._edgesError).toContain('bodies[1]');
  });

  it('候选 owner 不在 trusted 集（防御纵深）→ 整批拒绝 + 稳定诊断，绝不写入', async () => {
    setSystem([TRUSTED_BODY]);
    loader.load.mockResolvedValue({
      candidates: [candidate('0x9')],
      skipped: 0,
      errors: [],
    });
    const tool = probe();
    await tool._loadEdgeCandidates();
    expect(loader.load).toHaveBeenCalledTimes(1);
    const args = loader.load.mock.calls[0]![0] as { bodies: readonly BodyInfo[] };
    expect(args.bodies).toEqual([TRUSTED_BODY]);
    expect(tool._edges).toEqual([]);
    expect(tool._edgesError).toBe('web-v2/untrusted-body @ 0x9');
  });

  it('trusted owner 候选正常保留（合法路径不变）', async () => {
    setSystem([TRUSTED_BODY]);
    loader.load.mockResolvedValue({
      candidates: [candidate('0x1')],
      skipped: 0,
      errors: [],
    });
    const tool = probe();
    await tool._loadEdgeCandidates();
    expect(tool._edgesError).toBeUndefined();
    expect(tool._edges).toHaveLength(1);
    expect(tool._edges[0]!.bodyKey).toBe('0x1');
  });
});

describe('ADR-FT-08 S3：Sketch.Constraint.Pierce 禁用命令安装即 fail-closed', () => {
  it('onPostInstall：Error 稳定文本 + exitTool，不读取模型边候选', async () => {
    setSystem([TRUSTED_BODY]);
    const tool = new PierceAddTool();
    const exit = vi.spyOn(tool, 'exitTool');
    const output = IModelApp.notifications.outputMessage as unknown as ReturnType<typeof vi.fn>;
    output.mockClear();

    await tool.onPostInstall();

    expect(exit).toHaveBeenCalledTimes(1);
    expect(loader.load).not.toHaveBeenCalled();
    expect(output).toHaveBeenCalledTimes(1);
    expect(output.mock.calls[0]![0]).toMatchObject({
      priority: OutputMessagePriority.Error,
      message: 'web-sketch-v2/v1-write-disabled @ tool:Sketch.Constraint.Pierce',
    });
  });
});
