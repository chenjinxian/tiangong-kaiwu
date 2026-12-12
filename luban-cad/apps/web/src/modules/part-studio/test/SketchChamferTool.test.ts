/**
 * Copyright (c) LubanCAD. All rights reserved.
 *
 * ADR-FT-08 S3：草图倒角（Sketch.Chamfer）无 v2 写路径，安装即 fail-closed。
 * 交互态仍归真栈 e2e；本文件只钉禁用门（绕过 Ribbon/快捷键的激活同样拒收）。
 */
import { describe, expect, it, vi } from 'vitest';

vi.mock('@itwin/core-frontend', () => {
  class Tool {
    static toolId = '';
    static iconSpec = '';
    public get toolId(): string { return (this.constructor as typeof Tool).toolId; }
    async run(): Promise<boolean> { return true; }
    async exitTool(): Promise<void> { /* noop */ }
  }
  class PrimitiveTool extends Tool {
    async onPostInstall(): Promise<void> { /* noop */ }
    async onCleanup(): Promise<void> { /* noop */ }
    initLocateElements(..._args: unknown[]): void { /* noop */ }
    requireWriteableTarget(): boolean { return true; }
  }
  return {
    Tool,
    PrimitiveTool,
    IModelApp: {
      tools: { register: vi.fn() },
      notifications: { outputPrompt: vi.fn(), outputMessage: vi.fn() },
      viewManager: { selectedView: undefined },
      accuSnap: undefined,
      locateManager: undefined,
    },
    EventHandled: { Yes: 1, No: 0 },
    NotifyMessageDetails: class {
      priority: number;
      briefMessage: string;
      constructor(priority: number, briefMessage: string) {
        this.priority = priority;
        this.briefMessage = briefMessage;
      }
    },
    OutputMessagePriority: { None: 0, Error: 10, Warning: 11, Info: 12 },
  };
});

import { IModelApp, OutputMessagePriority } from '@itwin/core-frontend';
import { SketchChamferTool } from '../tools/sketch/SketchChamferTool.js';

describe('ADR-FT-08 S3：Sketch.Chamfer 禁用命令安装即 fail-closed', () => {
  it('onPostInstall：Error 稳定文本 + exitTool，不进入任何写准备', async () => {
    const tool = new SketchChamferTool();
    const exit = vi.spyOn(tool, 'exitTool');
    const output = IModelApp.notifications.outputMessage as unknown as ReturnType<typeof vi.fn>;
    output.mockClear();

    await tool.onPostInstall();

    expect(exit).toHaveBeenCalledTimes(1);
    expect(output).toHaveBeenCalledTimes(1);
    expect(output.mock.calls[0]![0]).toMatchObject({
      priority: OutputMessagePriority.Error,
      briefMessage: 'web-sketch-v2/v1-write-disabled @ tool:Sketch.Chamfer',
    });
  });
});
