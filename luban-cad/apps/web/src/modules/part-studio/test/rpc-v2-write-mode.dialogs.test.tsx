// src/modules/part-studio/test/rpc-v2-write-mode.dialogs.test.tsx
//
// R2-WEB-WRITE：`VITE_RPC_V2_WRITE_MODE` 三态的对话框级验收（CPlane / Shell /
// Draft）。覆盖：
//  - off：既有禁写逐字不变；
//  - shadow：允许校验/预览，提交显式 no-op（零 applyOp）+ 可见 shadow 状态；
//  - enforce：完整 v2 身份 + 安全载荷 → updateParams 携带 paramsVersion:2 +
//    **对新载荷重算**的 canonical paramsDigest；
//  - 缺身份 / v2 引用不能保真 → 稳定诊断禁写；
//  - legacy v1 在 enforce 下逐字不变（不携带 digest）。

import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { computeParamsDigest, type FeatureOp, type FeatureOpResult } from '@luban-cad/shared';

const mocks = vi.hoisted(() => ({
  selection: [] as Array<{
    kind: string;
    id: string;
    label?: string;
    ownerBodyKey?: string;
    topologyId?: { nodeId: number; entityId: number };
  }>,
  outputMessage: vi.fn(),
}));

vi.mock('@itwin/core-frontend', () => ({
  IModelApp: { notifications: { outputMessage: mocks.outputMessage } },
  NotifyMessageDetails: class {
    constructor(public priority: unknown, public message: string) {}
  },
  OutputMessagePriority: { Success: 1 },
}));

vi.mock('../hooks/useCanvasSelection.js', () => ({
  useCanvasSelection: () => ({ selection: mocks.selection }),
}));

vi.mock('../canvas/FeaturePreviewOverlay.js', () => ({
  FeaturePreviewOverlay: () => null,
}));

import { CPlaneDialog } from '../dialogs/CPlaneDialog.js';
import { ShellDialog } from '../dialogs/ShellDialog.js';
import { DraftDialog } from '../dialogs/DraftDialog.js';
import { TransformDialog } from '../dialogs/TransformDialog.js';
import { SplitPartDialog } from '../dialogs/SplitPartDialog.js';
import { FeaturePatternDialog } from '../dialogs/FeaturePatternDialog.js';
import { MoveFaceDialog } from '../dialogs/MoveFaceDialog.js';

const featureInstanceId = `lbid_${'a'.repeat(32)}`;
const readDigest = `sha256:${'b'.repeat(64)}`;
const bodyId = `lbid_${'2'.repeat(32)}`;
const scope = {
  documentRef: { documentToken: 'doc-token' },
  workspaceRef: { workspaceId: 'ps-1', kind: 'partStudio' },
  versionRef: { kind: 'pinned', changesetIndex: 4 },
  configContext: { mode: 'default' },
} as const;

function faceRefV2(faceDigit: string) {
  return {
    kind: 'face',
    refVersion: 2,
    scope,
    bodyId,
    faceId: `lbid_${faceDigit.repeat(32)}`,
  };
}

const v2Identity = {
  paramsVersion: 2 as const,
  paramsDigest: readDigest,
  featureInstanceId,
  refVersion: 2 as const,
};

const bodies = [{ bodyKey: 'body-1', name: 'Body 1', active: true, authored: true }];

function makeApplyOp() {
  return vi.fn(async (_op: FeatureOp): Promise<FeatureOpResult> => ({ ok: true }));
}

beforeEach(() => {
  mocks.selection = [];
  mocks.outputMessage.mockReset();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('CPlaneDialog × VITE_RPC_V2_WRITE_MODE', () => {
  function renderCPlane(overrides: Partial<React.ComponentProps<typeof CPlaneDialog>> = {}) {
    const applyOp = makeApplyOp();
    render(
      <CPlaneDialog
        featureName="平面 1"
        featureId="0x42"
        initialParams={{ reference: 'right' }}
        applyOp={applyOp}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
        {...overrides}
      />,
    );
    return { applyOp };
  }

  function confirmButton(): HTMLButtonElement {
    return screen.getByRole('button', { name: /确认/ }) as HTMLButtonElement;
  }

  it('off：合法 v2 行仍禁写（既有 hint/零 applyOp）', () => {
    const { applyOp } = renderCPlane(v2Identity);
    expect(screen.getByTestId('part-studio-cplane-v2-edit-hint')).toBeDefined();
    expect(screen.queryByTestId('part-studio-cplane-v2-write-hint')).toBeNull();
    expect(confirmButton().disabled).toBe(true);
    fireEvent.click(confirmButton());
    expect(applyOp).not.toHaveBeenCalled();
  });

  it('enforce：v2 身份 + 新载荷 canonical digest → updateParams paramsVersion:2', async () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'enforce');
    const { applyOp } = renderCPlane(v2Identity);
    const hint = screen.getByTestId('part-studio-cplane-v2-write-hint');
    expect(hint.getAttribute('data-v2-write-mode')).toBe('enforce');
    expect(hint.getAttribute('data-v2-params-version')).toBe('2');

    fireEvent.change(screen.getByTestId('cplane-offset'), { target: { value: 'offset' } });
    fireEvent.change(screen.getByTestId('cplane-offset-distance'), { target: { value: '60' } });
    fireEvent.click(confirmButton());
    await waitFor(() => expect(applyOp).toHaveBeenCalledTimes(1));
    const op = applyOp.mock.calls[0]![0] as Extract<FeatureOp, { kind: 'updateParams' }>;
    expect(op.kind).toBe('updateParams');
    expect(op.paramsVersion).toBe(2);
    expect(op.paramsDigest).toBe(computeParamsDigest(op.params));
    expect(op.paramsDigest).not.toBe(readDigest);
  });

  it('enforce：缺 featureInstanceId/refVersion → web-v2/identity-missing，零 applyOp', () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'enforce');
    const { applyOp } = renderCPlane({
      paramsVersion: 2,
      paramsDigest: readDigest,
    });
    const hint = screen.getByTestId('part-studio-cplane-v2-edit-hint');
    expect(hint.getAttribute('data-v2-error')).toBe('web-v2/identity-missing');
    expect(confirmButton().disabled).toBe(true);
    fireEvent.click(confirmButton());
    expect(applyOp).not.toHaveBeenCalled();
  });

  it('enforce：legacy v1 行逐字不变（paramsVersion:1、无 digest）', async () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'enforce');
    const { applyOp } = renderCPlane({ paramsVersion: 1 });
    expect(confirmButton().disabled).toBe(false);
    fireEvent.click(confirmButton());
    await waitFor(() => expect(applyOp).toHaveBeenCalledTimes(1));
    const op = applyOp.mock.calls[0]![0] as Record<string, unknown>;
    expect(op.paramsVersion).toBe(1);
    expect('paramsDigest' in op).toBe(false);
  });

  it('shadow：校验可用但提交显式 no-op（零 applyOp + 可见 shadow 状态）', () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'shadow');
    const { applyOp } = renderCPlane(v2Identity);
    const hint = screen.getByTestId('part-studio-cplane-v2-write-hint');
    expect(hint.getAttribute('data-v2-write-mode')).toBe('shadow');
    expect(hint.textContent).toContain('shadow');
    expect(confirmButton().disabled).toBe(false);
    fireEvent.click(confirmButton());
    expect(applyOp).not.toHaveBeenCalled();
    expect(screen.getByTestId('part-studio-cplane-dialog-error').textContent)
      .toContain('shadow');
  });
});

describe('ShellDialog × VITE_RPC_V2_WRITE_MODE', () => {
  const shellParams = {
    defaultDistance: -1.5,
    faces: [{ nodeId: 3, entityId: 4 }, { nodeId: 3, entityId: 5 }],
    faceRefsV2: [faceRefV2('1'), faceRefV2('8')],
    distances: 0,
  };

  function renderShell(overrides: Partial<React.ComponentProps<typeof ShellDialog>> = {}) {
    const applyOp = makeApplyOp();
    render(
      <ShellDialog
        featureName="抽壳 1"
        featureId="feat-shell"
        initialParams={shellParams}
        applyOp={applyOp}
        bodies={bodies}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
        {...overrides}
      />,
    );
    return { applyOp };
  }

  it('enforce：faceRefsV2 原样保真 + 新载荷 digest', async () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'enforce');
    const { applyOp } = renderShell(v2Identity);
    expect(screen.getByTestId('part-studio-shell-v2-write-hint').getAttribute('data-v2-write-mode'))
      .toBe('enforce');
    fireEvent.click(screen.getByTestId('part-studio-shell-confirm'));
    await waitFor(() => expect(applyOp).toHaveBeenCalledTimes(1));
    const op = applyOp.mock.calls[0]![0] as Extract<FeatureOp, { kind: 'updateParams' }>;
    expect(op.paramsVersion).toBe(2);
    expect(op.paramsDigest).toBe(computeParamsDigest(op.params));
    expect((op.params as { faceRefsV2?: unknown }).faceRefsV2).toEqual(shellParams.faceRefsV2);
  });

  it('enforce：移除任一面使 v2 数组错位 → web-v2/payload-unsafe，禁提交', () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'enforce');
    const { applyOp } = renderShell(v2Identity);
    fireEvent.click(screen.getAllByTestId('part-studio-shell-face-remove')[0]!);
    const hint = screen.getByTestId('part-studio-shell-v2-edit-hint');
    expect(hint.getAttribute('data-v2-error')).toBe('web-v2/payload-unsafe');
    const confirm = screen.getByTestId('part-studio-shell-confirm') as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    expect(applyOp).not.toHaveBeenCalled();
  });

  it('shadow：确认按钮可用但零写 + shadow 状态', () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'shadow');
    const { applyOp } = renderShell(v2Identity);
    fireEvent.click(screen.getByTestId('part-studio-shell-confirm'));
    expect(applyOp).not.toHaveBeenCalled();
    expect(screen.getByTestId('part-studio-shell-error').textContent).toContain('shadow');
  });
});

describe('DraftDialog × VITE_RPC_V2_WRITE_MODE', () => {
  const draftParams = {
    bodyId: 'body-1',
    faces: [{ nodeId: 7, entityId: 11 }],
    neutralFace: { nodeId: 7, entityId: 12 },
    pullDirection: 'Z',
    angleDeg: 15,
    faceRefsV2: [faceRefV2('1')],
    neutralFaceRefV2: faceRefV2('2'),
  };

  function renderDraft(overrides: Partial<React.ComponentProps<typeof DraftDialog>> = {}) {
    const applyOp = makeApplyOp();
    render(
      <DraftDialog
        featureName="拔模 1"
        featureId="feat-draft"
        initialParams={draftParams}
        applyOp={applyOp}
        bodies={bodies}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
        {...overrides}
      />,
    );
    return { applyOp };
  }

  it('enforce：faceRefsV2/neutralFaceRefV2 原样保真 + 新载荷 digest', async () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'enforce');
    const { applyOp } = renderDraft(v2Identity);
    expect(screen.getByTestId('part-studio-draft-v2-write-hint').getAttribute('data-v2-write-mode'))
      .toBe('enforce');
    fireEvent.click(screen.getByTestId('part-studio-draft-confirm'));
    await waitFor(() => expect(applyOp).toHaveBeenCalledTimes(1));
    const op = applyOp.mock.calls[0]![0] as Extract<FeatureOp, { kind: 'updateParams' }>;
    expect(op.paramsVersion).toBe(2);
    expect(op.paramsDigest).toBe(computeParamsDigest(op.params));
    expect((op.params as { faceRefsV2?: unknown }).faceRefsV2).toEqual(draftParams.faceRefsV2);
    expect((op.params as { neutralFaceRefV2?: unknown }).neutralFaceRefV2)
      .toEqual(draftParams.neutralFaceRefV2);
  });

  it('enforce：切换中性面使 targets 重排 → web-v2/payload-unsafe，禁提交', () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'enforce');
    const { applyOp } = renderDraft(v2Identity);
    fireEvent.change(screen.getByTestId('part-studio-draft-neutral'), {
      target: { value: 'stored:7:11' },
    });
    const hint = screen.getByTestId('part-studio-draft-v2-edit-hint');
    expect(hint.getAttribute('data-v2-error')).toBe('web-v2/payload-unsafe');
    const confirm = screen.getByTestId('part-studio-draft-confirm') as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    expect(applyOp).not.toHaveBeenCalled();
  });

  it('shadow：确认零写 + shadow 状态', () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'shadow');
    const { applyOp } = renderDraft(v2Identity);
    fireEvent.click(screen.getByTestId('part-studio-draft-confirm'));
    expect(applyOp).not.toHaveBeenCalled();
    expect(screen.getByTestId('part-studio-draft-error').textContent).toContain('shadow');
  });
});

describe('创建路径：未支持类型在 shadow/enforce 下 fail-closed', () => {
  function confirmButton(): HTMLButtonElement {
    return screen.getByRole('button', { name: /确认/ }) as HTMLButtonElement;
  }

  it('CPlaneDialog 创建：enforce → create-unsupported，✓ 禁用且零 applyOp', () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'enforce');
    const applyOp = makeApplyOp();
    render(
      <CPlaneDialog
        featureName="平面 1"
        applyOp={applyOp}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTestId('cplane-reference-chip'));
    fireEvent.click(screen.getByTestId('cplane-reference-front'));
    const hint = screen.getByTestId('part-studio-cplane-v2-create-hint');
    expect(hint.getAttribute('data-v2-error')).toBe('web-v2/create-unsupported');
    expect(confirmButton().disabled).toBe(true);
    fireEvent.click(confirmButton());
    expect(applyOp).not.toHaveBeenCalled();
  });

  it('CPlaneDialog 创建：off → 原有 v1 行为不变（无 create hint）', () => {
    const applyOp = makeApplyOp();
    render(
      <CPlaneDialog
        featureName="平面 1"
        applyOp={applyOp}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.queryByTestId('part-studio-cplane-v2-create-hint')).toBeNull();
  });

  it('ShellDialog 创建：enforce → topology-refs-unsupported，✓ 禁用且零 applyOp', () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'enforce');
    const applyOp = makeApplyOp();
    render(
      <ShellDialog
        featureName="抽壳 1"
        applyOp={applyOp}
        bodies={bodies}
        initialFaces={[{
          kind: 'face',
          id: 'face-1',
          ownerBodyKey: 'body-1',
          topologyId: { nodeId: 3, entityId: 4 },
        }]}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    const hint = screen.getByTestId('part-studio-shell-v2-create-hint');
    expect(hint.getAttribute('data-v2-error')).toBe('web-v2/topology-refs-unsupported');
    const confirm = screen.getByTestId('part-studio-shell-confirm') as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    fireEvent.click(confirm);
    expect(applyOp).not.toHaveBeenCalled();
  });
});

describe('其余 FeatureOp 对话框在 enforce 下共用同一 v2 声明', () => {
  function expectV2Write(applyOp: ReturnType<typeof makeApplyOp>): void {
    expect(applyOp).toHaveBeenCalledTimes(1);
    const op = applyOp.mock.calls[0]![0] as Extract<FeatureOp, { kind: 'updateParams' }>;
    expect(op.paramsVersion).toBe(2);
    expect(op.paramsDigest).toBe(computeParamsDigest(op.params));
  }

  it('TransformDialog：updateParams → paramsVersion:2 + digest', async () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'enforce');
    const applyOp = makeApplyOp();
    render(
      <TransformDialog
        featureName="变换 1"
        featureId="feat-transform"
        initialParams={{ translation: { x: 1, y: 0, z: 0 } }}
        applyOp={applyOp}
        bodies={bodies}
        {...v2Identity}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    expect(screen.getByTestId('part-studio-transform-v2-write-hint')
      .getAttribute('data-v2-write-mode')).toBe('enforce');
    fireEvent.click(screen.getByTestId('part-studio-transform-confirm'));
    await waitFor(() => expect(applyOp).toHaveBeenCalledTimes(1));
    expectV2Write(applyOp);
  });

  it('SplitPartDialog：updateParams → paramsVersion:2 + digest', async () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'enforce');
    const applyOp = makeApplyOp();
    render(
      <SplitPartDialog
        featureName="分割 1"
        featureId="feat-split"
        initialParams={{ plane: 'XY', offsetMm: 5, keepSide: 'positive' }}
        applyOp={applyOp}
        bodies={bodies}
        {...v2Identity}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTestId('part-studio-split-part-confirm'));
    await waitFor(() => expect(applyOp).toHaveBeenCalledTimes(1));
    expectV2Write(applyOp);
  });

  it('FeaturePatternDialog：updateParams → paramsVersion:2 + digest', async () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'enforce');
    const applyOp = makeApplyOp();
    render(
      <FeaturePatternDialog
        featureName="特征阵列 1"
        featureId="feat-pattern"
        initialParams={{
          sourceFeatureId: 'src',
          kind: 'linear',
          count: 2,
          spacing: 10,
          axis: { origin: { x: 0, y: 0, z: 0 }, direction: { x: 1, y: 0, z: 0 } },
        }}
        applyOp={applyOp}
        {...v2Identity}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTestId('part-studio-feature-pattern-confirm'));
    await waitFor(() => expect(applyOp).toHaveBeenCalledTimes(1));
    expectV2Write(applyOp);
  });

  it('MoveFaceDialog：updateParams → paramsVersion:2 + digest', async () => {
    vi.stubEnv('VITE_RPC_V2_WRITE_MODE', 'enforce');
    const applyOp = makeApplyOp();
    render(
      <MoveFaceDialog
        featureName="移动面 1"
        featureId="feat-move-face"
        initialParams={{ faces: [{ nodeId: 3, entityId: 4 }], distanceMm: 1 }}
        applyOp={applyOp}
        bodies={bodies}
        {...v2Identity}
        onConfirm={vi.fn()}
        onCancel={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTestId('part-studio-move-face-confirm'));
    await waitFor(() => expect(applyOp).toHaveBeenCalledTimes(1));
    expectV2Write(applyOp);
  });
});
