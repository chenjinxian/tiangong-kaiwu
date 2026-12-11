// src/modules/part-studio/test/HistoryTreeReadDiagnostics.test.tsx
//
// AF-2 W4 隐藏诊断面板（Owner 2026-12-11 批准范围）的 jsdom 验收面：
//  - 构建期 off（缺省）/无显式 opt-in：零渲染、零 RPC（即使 URL 带 opt-in）；
//  - shadow/enforce + ?historyTreeDiagnostics=1：渲染只读诊断，无连接时
//    disabled/no-connection；调用后显示 unavailable（稳定 code/reason）或
//    ready（仅计数/标量摘要；V2 显示 rows/sketchRows/sketchPorts/
//    deferredRows/legacyRows/diagnostics/source/base.revision/schemaVersion）；
//  - 不调用 getFeatureTree、不渲染 legacy 行/第二棵树、不写 store/FeatureTree
//    （组件不 import 它们；这里以零产品树 RPC + 无行内容回归钉保证）。
//
// 本文件是定向单测；真栈 e2e（隔离栈 + 显式 flag）不在本波。

import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildHistorySketchTreeReadResultV192,
  buildHistoryTreeReadResultV1,
  HISTORY_TREE_READ_BASE_SCHEMA_VERSION,
  type HistorySketchTreeReadResultV192,
  type HistoryTreeReadBaseV1,
  type HistoryTreeReadResultV1,
  type LegacyHistoryRowV1,
  type RowId,
} from '@luban-cad/shared';
import {
  HistoryTreeReadDiagnostics,
  isHistoryTreeDiagnosticsOptedIn,
} from '../components/HistoryTreeReadDiagnostics.js';

// ---------------------------------------------------------------------------
// 只读 RPC 替身：getFeatureTree 是产品树通道——本面板绝不调用（回归钉）。
// ---------------------------------------------------------------------------
const fakeClient = vi.hoisted(() => ({
  getHistoryTree: vi.fn(),
  getFeatureTree: vi.fn(async (): Promise<unknown[]> => []),
}));

vi.mock('@luban-cad/shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@luban-cad/shared')>()),
  LubanFeatureRpcInterface: {
    getClient: () => fakeClient,
  },
}));

// ---------------------------------------------------------------------------
// fixtures（shared 公共 builder；只读、无 I/O）
// ---------------------------------------------------------------------------

function readBase(revision = 4): HistoryTreeReadBaseV1 {
  return {
    schemaVersion: HISTORY_TREE_READ_BASE_SCHEMA_VERSION,
    revision,
    journalSeq: 9,
    rowsHash: `sha256:${'a'.repeat(64)}`,
  };
}

function buildValidRead(): HistoryTreeReadResultV1 {
  const built = buildHistoryTreeReadResultV1({ base: readBase() });
  if (!built.ok || built.result === undefined) {
    throw new Error(`history tree read fixture failed: ${built.code ?? 'unknown'}`);
  }
  return built.result;
}

// 1.92 V2 fixture：canonical sketch 行（regions owner/port）+ 消费它的 feature
// 行，经 shared 公共 builder 严格重解析；不是手写「看起来像」的结果。
const SKETCH_A = `lbid_${'a'.repeat(32)}`;
const FEATURE_B = `lbid_${'2'.repeat(32)}`;

function sketchScope(): Record<string, unknown> {
  return { documentRef: { documentToken: 'doc-token-1' } };
}

function sketchTreeRowRaw(): Record<string, unknown> {
  return {
    row: {
      rowId: 'row-sketch-a',
      historyPosition: 1,
      rowKind: 'sketch',
      status: 'active',
      sketchId: SKETCH_A,
      inputs: [],
      outputs: [{
        portId: 'regions',
        output: {
          scope: sketchScope(),
          sketchId: SKETCH_A,
          portId: 'regions',
          outputRevision: 1,
          kind: 'region',
        },
        validity: 'valid',
      }],
      suppression: null,
      rollback: { clipped: false },
    },
    ports: [{
      ownerKind: 'sketchId',
      sketchId: SKETCH_A,
      portId: 'regions',
      revision: 1,
      kind: 'region',
      cardinality: { min: 0, max: null },
      role: 'additional',
    }],
  };
}

function sketchConsumerTreeRowRaw(): Record<string, unknown> {
  return {
    row: {
      rowId: 'row-extrude-a',
      historyPosition: 2,
      rowKind: 'feature',
      status: 'active',
      featureInstanceId: FEATURE_B,
      definition: {
        interfaceId: 'luban.extrude',
        version: { paramsVersion: 1, definitionVersion: 1 },
      },
      inputs: [{
        inputId: 'profile',
        sourceRowId: 'row-sketch-a',
        portId: 'regions',
        expectedKind: 'region',
        expectedOutputRevision: 1,
        sourceRegionRef: {
          regionId: `lbid_${'c'.repeat(32)}`,
          signature: 'region-signature-1',
          sketchRevision: 1,
        },
      }],
      outputs: [{
        portId: 'body',
        output: {
          scope: sketchScope(),
          featureId: FEATURE_B,
          portId: 'body',
          outputRevision: 3,
          kind: 'solid',
        },
        validity: 'valid',
      }],
      suppression: null,
      rollback: { clipped: false },
    },
    ports: [{
      featureId: FEATURE_B,
      featureIdKind: 'featureInstanceId',
      portId: 'body',
      revision: 3,
      kind: 'solid',
      cardinality: { min: 1, max: 1 },
      role: 'main',
    }],
  };
}

function buildSketchReadV192(): HistorySketchTreeReadResultV192 {
  const built = buildHistorySketchTreeReadResultV192({
    base: readBase(),
    canonicalRows: [sketchTreeRowRaw(), sketchConsumerTreeRowRaw()],
  });
  if (!built.ok || built.result === undefined) {
    throw new Error(`history sketch tree read fixture failed: ${built.code ?? 'unknown'}`);
  }
  return built.result;
}

/** V2 混合读：canonical sketch/feature + legacy sketch 投影（source=mixed）。 */
function buildMixedSketchReadV192(): HistorySketchTreeReadResultV192 {
  const built = buildHistorySketchTreeReadResultV192({
    base: readBase(6),
    canonicalRows: [sketchTreeRowRaw(), sketchConsumerTreeRowRaw()],
    legacyRows: [legacySketchRow('lbid_stable_1', 3)],
  });
  if (!built.ok || built.result === undefined) {
    throw new Error(`history sketch mixed read fixture failed: ${built.code ?? 'unknown'}`);
  }
  return built.result;
}

function legacySketchRow(
  ownerId = 'lbid_stable_1',
  historyPosition = 1,
): LegacyHistoryRowV1 {
  return {
    rowId: `legacy-stable:${ownerId}` as RowId,
    historyPosition,
    treeIndex: 0,
    rowKind: 'sketch',
    status: 'active',
    featureType: 'sketch',
    owner: { featureId: ownerId, featureIdKind: 'legacyStableId' },
    ports: [],
    legacyMainSynthesized: false,
  };
}

function buildLegacyRead(): HistoryTreeReadResultV1 {
  const built = buildHistoryTreeReadResultV1({
    base: readBase(5),
    legacyRows: [legacySketchRow('lbid_stable_1', 1)],
  });
  if (!built.ok || built.result === undefined) {
    throw new Error(`history tree legacy fixture failed: ${built.code ?? 'unknown'}`);
  }
  return built.result;
}

function setSearch(search: string): void {
  window.history.replaceState({}, '', `/${search}`);
}

function panel(): HTMLElement {
  return screen.getByTestId('history-tree-read-diagnostics');
}

function panelText(testId: string): string {
  return screen.getByTestId(testId).textContent ?? '';
}

// =============================================================================
// opt-in 判定（构建期 mode + URL query）
// =============================================================================

describe('isHistoryTreeDiagnosticsOptedIn', () => {
  it.each([
    ['off', '?historyTreeDiagnostics=1', false],
    ['shadow', '', false],
    ['shadow', '?foo=1', false],
    ['shadow', '?historyTreeDiagnostics=0', false],
    ['shadow', '?historyTreeDiagnostics=true', false],
    ['shadow', '?historyTreeDiagnostics=1', true],
    ['enforce', '?historyTreeDiagnostics=1', true],
  ] as const)('mode=%s search=%j → %s', (mode, search, expected) => {
    expect(isHistoryTreeDiagnosticsOptedIn(mode, search)).toBe(expected);
  });
});

// =============================================================================
// 面板渲染
// =============================================================================

describe('HistoryTreeReadDiagnostics（AF-2 W4 hidden / default off）', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    fakeClient.getHistoryTree.mockResolvedValue(buildValidRead());
    setSearch('');
  });

  afterEach(() => {
    setSearch('');
    vi.unstubAllEnvs();
  });

  it('off：即使 URL 带 opt-in 也不渲染、零 RPC', () => {
    vi.stubEnv('VITE_HISTORY_TREE_READ_MODE', 'off');
    setSearch('?historyTreeDiagnostics=1');

    const { container } = render(
      <HistoryTreeReadDiagnostics connectionKey="conn-1" partStudioId="ps-1" />,
    );

    expect(container.innerHTML).toBe('');
    expect(fakeClient.getHistoryTree).not.toHaveBeenCalled();
    expect(fakeClient.getFeatureTree).not.toHaveBeenCalled();
  });

  it('shadow 无显式 opt-in：不渲染、零 RPC', () => {
    vi.stubEnv('VITE_HISTORY_TREE_READ_MODE', 'shadow');

    const { container } = render(
      <HistoryTreeReadDiagnostics connectionKey="conn-1" partStudioId="ps-1" />,
    );

    expect(container.innerHTML).toBe('');
    expect(fakeClient.getHistoryTree).not.toHaveBeenCalled();
  });

  it('shadow + opt-in 无连接：渲染 disabled/no-connection，零 RPC', () => {
    vi.stubEnv('VITE_HISTORY_TREE_READ_MODE', 'shadow');
    setSearch('?historyTreeDiagnostics=1');

    render(<HistoryTreeReadDiagnostics connectionKey={undefined} />);

    const root = panel();
    expect(root.getAttribute('data-mode')).toBe('shadow');
    expect(root.getAttribute('data-state')).toBe('disabled');
    expect(panelText('history-tree-read-diagnostics-state')).toContain('disabled');
    expect(panelText('history-tree-read-diagnostics-reason')).toContain('—');
    expect(fakeClient.getHistoryTree).not.toHaveBeenCalled();
    expect(fakeClient.getFeatureTree).not.toHaveBeenCalled();
  });

  it('shadow + opt-in：unavailable 显示稳定 code/reason，不显示 rows/base', async () => {
    vi.stubEnv('VITE_HISTORY_TREE_READ_MODE', 'shadow');
    setSearch('?historyTreeDiagnostics=1');
    fakeClient.getHistoryTree.mockRejectedValueOnce(new Error(
      'history/read-unavailable: canonical-history-base-unavailable',
    ));

    render(<HistoryTreeReadDiagnostics connectionKey="conn-1" partStudioId="ps-1" />);

    await waitFor(() => {
      expect(panel().getAttribute('data-state')).toBe('unavailable');
    });
    const root = panel();
    expect(root.getAttribute('data-code')).toBe('history/read-unavailable');
    expect(root.getAttribute('data-reason')).toBe('canonical-history-base-unavailable');
    expect(panelText('history-tree-read-diagnostics-code')).toContain('history/read-unavailable');
    expect(panelText('history-tree-read-diagnostics-reason'))
      .toContain('canonical-history-base-unavailable');
    expect(panelText('history-tree-read-diagnostics-summary')).toContain('—');
    expect(fakeClient.getHistoryTree).toHaveBeenCalledTimes(1);
    expect(fakeClient.getHistoryTree).toHaveBeenCalledWith('conn-1', 'ps-1');
    expect(fakeClient.getFeatureTree).not.toHaveBeenCalled();
  });

  it('shadow + opt-in：ready 只显示计数摘要，不渲染 legacy 行/第二棵树', async () => {
    vi.stubEnv('VITE_HISTORY_TREE_READ_MODE', 'shadow');
    setSearch('?historyTreeDiagnostics=1');
    fakeClient.getHistoryTree.mockResolvedValueOnce(buildLegacyRead());

    const { container } = render(
      <HistoryTreeReadDiagnostics connectionKey="conn-1" partStudioId="ps-1" />,
    );

    await waitFor(() => {
      expect(panel().getAttribute('data-state')).toBe('ready');
    });
    const root = panel();
    expect(root.getAttribute('data-mode')).toBe('shadow');
    expect(root.getAttribute('data-code')).toBeNull();
    expect(root.getAttribute('data-reason')).toBeNull();

    const summary = panelText('history-tree-read-diagnostics-summary');
    expect(summary).toContain('rows=0');
    expect(summary).toContain('deferredRows=0');
    expect(summary).toContain('legacyRows=1');
    expect(summary).toContain('diagnostics=0');
    expect(summary).toContain('source=legacy');

    // 行内容不进入诊断 DOM（只有计数）——不是第二棵树、不映射 FeatureTreeEntry。
    expect(container.textContent ?? '').not.toContain('lbid_stable_1');
    expect(container.querySelector('[data-testid="feature-tree"]')).toBeNull();
    expect(fakeClient.getFeatureTree).not.toHaveBeenCalled();
  });

  it('shadow + opt-in：V2 summary 显示真实计数/base.revision/sketch 计数，不渲染行/第二棵树', async () => {
    vi.stubEnv('VITE_HISTORY_TREE_READ_MODE', 'shadow');
    setSearch('?historyTreeDiagnostics=1');
    fakeClient.getHistoryTree.mockResolvedValueOnce(buildSketchReadV192());

    const { container } = render(
      <HistoryTreeReadDiagnostics connectionKey="conn-1" partStudioId="ps-1" />,
    );

    await waitFor(() => {
      expect(panel().getAttribute('data-state')).toBe('ready');
    });
    expect(panel().getAttribute('data-code')).toBeNull();
    expect(panel().getAttribute('data-reason')).toBeNull();

    const summary = panelText('history-tree-read-diagnostics-summary');
    expect(summary).toContain('rows=2');
    expect(summary).toContain('sketchRows=1');
    expect(summary).toContain('sketchPorts=1');
    expect(summary).toContain('deferredRows=0');
    expect(summary).toContain('legacyRows=0');
    expect(summary).toContain('diagnostics=0');
    expect(summary).toContain('source=canonical');
    expect(summary).toContain('base.revision=4');
    expect(summary).toContain('schemaVersion=history-tree-read/2');

    // 只有计数/标量：sketch/feature 行身份与端口细节不进入诊断 DOM。
    expect(container.textContent ?? '').not.toContain(SKETCH_A);
    expect(container.textContent ?? '').not.toContain(FEATURE_B);
    expect(container.querySelector('[data-testid="feature-tree"]')).toBeNull();
    expect(fakeClient.getFeatureTree).not.toHaveBeenCalled();
  });

  it('shadow + opt-in：V2 mixed 显示真实 legacy 计数/source/base.revision，不渲染 legacy 行', async () => {
    vi.stubEnv('VITE_HISTORY_TREE_READ_MODE', 'shadow');
    setSearch('?historyTreeDiagnostics=1');
    fakeClient.getHistoryTree.mockResolvedValueOnce(buildMixedSketchReadV192());

    const { container } = render(
      <HistoryTreeReadDiagnostics connectionKey="conn-1" partStudioId="ps-1" />,
    );

    await waitFor(() => {
      expect(panel().getAttribute('data-state')).toBe('ready');
    });

    const summary = panelText('history-tree-read-diagnostics-summary');
    expect(summary).toContain('rows=2');
    expect(summary).toContain('sketchRows=1');
    expect(summary).toContain('sketchPorts=1');
    expect(summary).toContain('legacyRows=1');
    expect(summary).toContain('source=mixed');
    expect(summary).toContain('base.revision=6');

    // legacy 行内容（owner id）只计不渲染。
    expect(container.textContent ?? '').not.toContain('lbid_stable_1');
    expect(container.querySelector('[data-testid="feature-tree"]')).toBeNull();
    expect(fakeClient.getFeatureTree).not.toHaveBeenCalled();
  });

  it('shadow + opt-in：V2 缺 base → invalid + 稳定 code/path，summary 不伪造', async () => {
    vi.stubEnv('VITE_HISTORY_TREE_READ_MODE', 'shadow');
    setSearch('?historyTreeDiagnostics=1');
    const { base: _base, ...withoutBase } = buildSketchReadV192();
    fakeClient.getHistoryTree.mockResolvedValueOnce(withoutBase);

    render(<HistoryTreeReadDiagnostics connectionKey="conn-1" partStudioId="ps-1" />);

    await waitFor(() => {
      expect(panel().getAttribute('data-state')).toBe('invalid');
    });
    const root = panel();
    expect(root.getAttribute('data-code')).toBe('history-tree-read/invalid-base');
    expect(panelText('history-tree-read-diagnostics-message')).toContain('plain object');
    expect(panelText('history-tree-read-diagnostics-summary')).toContain('—');
    expect(fakeClient.getFeatureTree).not.toHaveBeenCalled();
  });
});
