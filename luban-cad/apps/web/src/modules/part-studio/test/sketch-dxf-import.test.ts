/**
 * S6 Stage 0b：DXF 导入提交通道的 DOC_VERSION_* 拒绝（FeatureOp.updateSketch）。
 *
 * `importSketchDxfFromFile` 在前端解析 DXF（纯函数）后才提交一次 updateSketch；
 * 服务端版本门拒绝时必须以 Error notification 透出稳定码，且：
 *  - 不写活动草图本地数据（解析结果只在内存，未并入 activeSketch）；
 *  - 不触发草图读面刷新/重试；
 *  - 一次提交只发一次 applyUpdate（无自动重试循环）。
 *
 * 文件选择/IModelApp 通知替身化；草图系统经模块 accessor 注入，零真实前端依赖。
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { waitFor } from '@testing-library/react';

import { DOC_VERSION_WRITE_DENIAL_CODES, docVersionDenialMessage } from './doc-version-denial.js';

const mocks = vi.hoisted(() => ({
  outputMessage: vi.fn(),
  getSketchSystem: vi.fn(),
}));

vi.mock('@itwin/core-frontend', () => ({
  IModelApp: { notifications: { outputMessage: mocks.outputMessage } },
  NotifyMessageDetails: class {
    public constructor(
      public readonly priority: number,
      public readonly briefMessage: string,
    ) {}
  },
  OutputMessagePriority: { Error: 1, Warning: 2, Info: 3, Success: 4 },
}));

// 模块级草图系统 accessor：只替身 getSketchSystem（提交通道的注入点）。
vi.mock('../hooks/useSketchSystem.js', () => ({
  getSketchSystem: mocks.getSketchSystem,
}));

/** 最小 ASCII DXF：一条 LINE（ENTITIES 段）。 */
const DXF_TEXT = [
  '0', 'SECTION',
  '2', 'ENTITIES',
  '0', 'LINE',
  '10', '0',
  '20', '0',
  '11', '10',
  '21', '10',
  '0', 'ENDSEC',
  '0', 'EOF',
].join('\n');

/** 取当前挂到 body 的隐藏 file input，塞入 File 并派发 change。 */
function selectDxfFile(text: string): void {
  const input = document.body.querySelector('input[type="file"]') as HTMLInputElement | null;
  if (!input)
    throw new Error('DXF 导入未创建 file input');
  const file = new File([text], 'legacy.dxf', { type: 'text/plain' });
  // jsdom 的 File.text() 实现随版本而异——测试直接钉住读取结果。
  Object.defineProperty(file, 'text', { value: async () => text });
  Object.defineProperty(input, 'files', { value: [file] });
  input.dispatchEvent(new Event('change'));
}

beforeEach(() => {
  vi.clearAllMocks();
  // 文件选择对话框在 jsdom 中不可用：click 不产生副作用。
  vi.spyOn(HTMLInputElement.prototype, 'click').mockImplementation(() => undefined);
});

afterEach(() => {
  document.body.querySelectorAll('input[type="file"]').forEach((element) => element.remove());
  vi.restoreAllMocks();
});

describe('S6 DOC_VERSION 写拒绝（DXF → updateSketch）', () => {
  it.each(DOC_VERSION_WRITE_DENIAL_CODES)(
    'updateSketch 返回 %s → 通知显示稳定码、草图不变、不刷新、不重试',
    async (code) => {
      // 每个用例取新模块实例：模块级 picking 锁不跨用例残留。
      vi.resetModules();
      const sketch = { id: 'sk-1', entities: [], constraints: [] };
      const applyUpdate = vi.fn(async () => ({
        ok: false as const,
        error: docVersionDenialMessage(code),
      }));
      const refresh = vi.fn(async () => undefined);
      mocks.getSketchSystem.mockReturnValue({ activeSketch: sketch, applyUpdate, refresh });

      const { importSketchDxfFromFile } = await import('../internal/sketch-dxf-import.js');
      importSketchDxfFromFile();
      selectDxfFile(DXF_TEXT);

      await waitFor(() => expect(mocks.outputMessage).toHaveBeenCalledTimes(1));
      const details = mocks.outputMessage.mock.calls[0]![0] as { briefMessage: string };
      expect(details.briefMessage).toContain(code);

      expect(applyUpdate).toHaveBeenCalledTimes(1);
      const [entities, constraints] = applyUpdate.mock.calls[0] as unknown as [
        unknown[],
        unknown[],
      ];
      expect(entities).toHaveLength(1); // 解析结果只进提交载荷
      expect(constraints).toEqual([]);
      // 拒绝后本地活动草图仍为空（无乐观写入），读面不刷新。
      expect(sketch.entities).toEqual([]);
      expect(refresh).not.toHaveBeenCalled();

      await new Promise((resolve) => setTimeout(resolve, 25));
      expect(applyUpdate).toHaveBeenCalledTimes(1);
      expect(mocks.outputMessage).toHaveBeenCalledTimes(1);
    },
  );
});
