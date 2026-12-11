// src/modules/part-studio/test/useHistoryTreeRead.test.ts
//
// AF-2 W4（default off）：独立历史树读 hook 的验收面。
//  - flag 解析：VITE_HISTORY_TREE_READ_MODE 三态，缺省/非法值 off；
//  - off：零 RPC、显式 disabled（enabled:true 也不读）；
//  - shadow/enforce：按需读取 + shared 严格校验后的 typed 只读结果，
//    V1（history-tree-read/1）与 V2（history-tree-read/2）按 schemaVersion
//    分流到各自严格校验器；V2 summary 读取真实 envelope 计数
//    （deferredRows/legacyRows/diagnostics/source）并追加 sketch owner/port
//    计数与只读 base.revision；V2 缺 base/非法 source/同 owner 双表示走
//    invalid 严格失败；不调用 getFeatureTree、不反向映射
//    LegacyHistoryRowV1 → FeatureTreeEntry；
//  - 后端 disabled（history/read-disabled）/后端 on 但不可用
//    （history/read-unavailable + reason canonical-history-base-unavailable，
//    重复调用一致）/握手不兼容（1.90 backend + 1.91 web）/方法缺失/超时/
//    严格解析失败：显式状态，不伪造 rows/base、不静默回退；
//  - reload：显式重读；off/未启用/无连接零 RPC。
//
// 本文件是 jsdom 定向单测；W4 真栈 e2e 不在本波（依赖 W3 可启用证据）。

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import {
  buildHistorySketchTreeReadResultV192,
  buildHistoryTreeReadResultV1,
  HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION,
  HISTORY_TREE_READ_BASE_SCHEMA_VERSION,
  type HistorySketchTreeReadResultV192,
  type HistoryTreeReadBaseV1,
  type HistoryTreeReadResultV1,
  type LegacyHistoryRowV1,
  type RowId,
} from '@luban-cad/shared';
import { FEATURE_OP_TIMEOUT_MS } from '../hooks/feature-rpc.js';
import {
  currentHistoryTreeReadMode,
  resolveHistoryTreeReadMode,
  useHistoryTreeRead,
  type HistoryTreeReadState,
} from '../hooks/useHistoryTreeRead.js';

// ---------------------------------------------------------------------------
// LubanFeatureRpcInterface.getClient() 可编程替身：只有读面。
// getFeatureTree 是产品树读通道——本 hook 绝不调用（零数据面接管）的回归钉。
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
// 合法读结果 fixtures（shared 公共 builder；只读、无 I/O）
// ---------------------------------------------------------------------------

function readBase(revision = 4): HistoryTreeReadBaseV1 {
  return {
    schemaVersion: HISTORY_TREE_READ_BASE_SCHEMA_VERSION,
    revision,
    journalSeq: 9,
    rowsHash: `sha256:${'a'.repeat(64)}`,
  };
}

function buildValidRead(revision = 4): HistoryTreeReadResultV1 {
  const built = buildHistoryTreeReadResultV1({ base: readBase(revision) });
  if (!built.ok || built.result === undefined) {
    throw new Error(`history tree read fixture failed: ${built.code ?? 'unknown'}`);
  }
  return built.result;
}

// ---------------------------------------------------------------------------
// 1.92 V2 fixtures（sketch owner/ports + feature 消费边；形状与 shared
// history-sketch-owner-v192.test.ts 的 canonical fixtures 同源，经公共 builder
// 严格重解析生成，非手写「看起来像」的结果）。
// ---------------------------------------------------------------------------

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

/** 消费 canonical sketch 输出的 feature 行（显式 revision pin + region 引用）。 */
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

/** 合法 V2 读结果（canonical sketch + feature；`history-tree-read/2`）。 */
function buildSketchReadV192(revision = 4): HistorySketchTreeReadResultV192 {
  const built = buildHistorySketchTreeReadResultV192({
    base: readBase(revision),
    canonicalRows: [sketchTreeRowRaw(), sketchConsumerTreeRowRaw()],
  });
  if (!built.ok || built.result === undefined) {
    throw new Error(`history sketch tree read fixture failed: ${built.code ?? 'unknown'}`);
  }
  return built.result;
}

/**
 * V2 混合读：canonical sketch/feature + 仅 legacy 投影的 sketch 行
 * （source='mixed'）。用于钉死真实 envelope 计数与「legacyRows 原样只读
 * 暴露，不反向映射成 FeatureTreeEntry」。
 */
function buildMixedSketchReadV192(revision = 6): HistorySketchTreeReadResultV192 {
  const built = buildHistorySketchTreeReadResultV192({
    base: readBase(revision),
    canonicalRows: [sketchTreeRowRaw(), sketchConsumerTreeRowRaw()],
    legacyRows: [legacySketchRow('lbid_stable_1', 3)],
  });
  if (!built.ok || built.result === undefined) {
    throw new Error(`history sketch mixed read fixture failed: ${built.code ?? 'unknown'}`);
  }
  return built.result;
}

/** Legacy sketch 投影行（V2 legacyRows / V1 legacyRows 共用形状）。 */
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

/**
 * 仅 legacy 投影的合法 V1 读结果：用于钉死「legacyRows 原样只读暴露，不反向
 * 映射成 FeatureTreeEntry」。
 */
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

type ReadyState = Extract<HistoryTreeReadState, { kind: 'ready' }>;
type UnavailableState = Extract<HistoryTreeReadState, { kind: 'unavailable' }>;
type InvalidState = Extract<HistoryTreeReadState, { kind: 'invalid' }>;

function expectReady(state: HistoryTreeReadState): ReadyState {
  if (state.kind !== 'ready') {
    throw new Error(`expected ready state, received ${state.kind}`);
  }
  return state;
}

/** union 收窄辅助：断言 ready 结果确为 1.91 V1 成员。 */
function expectV1Result(state: ReadyState): HistoryTreeReadResultV1 {
  if (state.result.schemaVersion !== 'history-tree-read/1') {
    throw new Error(`expected a history-tree-read/1 result, received ${state.result.schemaVersion}`);
  }
  return state.result;
}

function expectUnavailable(state: HistoryTreeReadState): UnavailableState {
  if (state.kind !== 'unavailable') {
    throw new Error(`expected unavailable state, received ${state.kind}`);
  }
  return state;
}

function expectInvalid(state: HistoryTreeReadState): InvalidState {
  if (state.kind !== 'invalid') {
    throw new Error(`expected invalid state, received ${state.kind}`);
  }
  return state;
}

// =============================================================================
// Flag 解析
// =============================================================================

describe('resolveHistoryTreeReadMode / currentHistoryTreeReadMode', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it.each([
    [undefined, 'off'],
    ['', 'off'],
    ['off', 'off'],
    ['shadow', 'shadow'],
    ['enforce', 'enforce'],
    [' shadow ', 'shadow'],
    ['ENFORCE', 'enforce'],
    ['true', 'off'],
    ['1', 'off'],
    ['dual', 'off'],
  ] as const)('VITE_HISTORY_TREE_READ_MODE=%j → %s', (raw, expected) => {
    expect(resolveHistoryTreeReadMode(raw)).toBe(expected);
  });

  it('缺省（未注入）为 off', () => {
    vi.unstubAllEnvs();
    expect(currentHistoryTreeReadMode()).toBe('off');
  });
});

// =============================================================================
// Hook 行为
// =============================================================================

describe('useHistoryTreeRead（AF-2 W4 default off）', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    fakeClient.getHistoryTree.mockResolvedValue(buildValidRead());
    vi.stubEnv('VITE_HISTORY_TREE_READ_MODE', 'shadow');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  // ── off / 按需 ───────────────────────────────────────────────────────────

  it('off：零 RPC、显式 disabled（enabled:true 与 reload 也不读）', () => {
    vi.stubEnv('VITE_HISTORY_TREE_READ_MODE', 'off');
    const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));

    expect(result.current.mode).toBe('off');
    expect(result.current.state).toMatchObject({
      kind: 'disabled',
      mode: 'off',
      reason: 'flag-off',
    });

    act(() => {
      result.current.reload();
    });
    expect(fakeClient.getHistoryTree).not.toHaveBeenCalled();
    expect(fakeClient.getFeatureTree).not.toHaveBeenCalled();
  });

  it('shadow 未 enabled：按需语义——零 RPC + not-requested', () => {
    const { result } = renderHook(() => useHistoryTreeRead('conn-1'));

    expect(result.current.state).toMatchObject({
      kind: 'disabled',
      reason: 'not-requested',
    });
    expect(fakeClient.getHistoryTree).not.toHaveBeenCalled();
  });

  it('无连接：disabled/no-connection，零 RPC', () => {
    const { result } = renderHook(() => useHistoryTreeRead(undefined, { enabled: true }));

    expect(result.current.state).toMatchObject({
      kind: 'disabled',
      reason: 'no-connection',
    });
    expect(fakeClient.getHistoryTree).not.toHaveBeenCalled();
  });

  // ── shadow / enforce：typed 只读结果 ─────────────────────────────────────

  it('shadow 成功：shared 严格校验后的 typed 只读结果；不读产品树', async () => {
    const fixture = buildValidRead();
    fakeClient.getHistoryTree.mockResolvedValueOnce(fixture);

    const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));

    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
    const state = expectReady(result.current.state);
    expect(state.mode).toBe('shadow');
    // V1（history-tree-read/1）仍走 1.91 校验器并以 union 成员原样暴露。
    expect(state.result.schemaVersion).toBe('history-tree-read/1');
    expect(state.result).toEqual(fixture);
    expect(state.summary).toEqual({
      rows: 0,
      deferredRows: 0,
      legacyRows: 0,
      diagnostics: 0,
      source: 'canonical',
    });
    expect(fakeClient.getHistoryTree).toHaveBeenCalledTimes(1);
    expect(fakeClient.getHistoryTree).toHaveBeenCalledWith('conn-1');
    expect(fakeClient.getFeatureTree).not.toHaveBeenCalled();
  });

  it('V2（history-tree-read/2）带 sketch owner/ports：V2 校验器通过且 summary 正确', async () => {
    const fixture = buildSketchReadV192();
    fakeClient.getHistoryTree.mockResolvedValueOnce(fixture);

    const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));

    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
    const state = expectReady(result.current.state);
    expect(state.mode).toBe('shadow');
    expect(state.result.schemaVersion).toBe(HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION);
    if (state.result.schemaVersion !== HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION) {
      throw new Error('expected the V2 union member');
    }
    // V2 结果原样只读暴露（union 判别后被 TS 收窄）。
    expect(state.result).toEqual(fixture);
    expect(state.result.contractVersion).toBe('map-history-sketch-owner/1');
    expect(state.result.rows.map((treeRow) => treeRow.row.rowKind)).toEqual([
      'sketch',
      'feature',
    ]);
    const sketchTreeRow = state.result.rows[0];
    expect(sketchTreeRow?.row.sketchId).toBe(SKETCH_A);
    expect(sketchTreeRow?.ports).toEqual([
      expect.objectContaining({ ownerKind: 'sketchId', sketchId: SKETCH_A, portId: 'regions' }),
    ]);
    // V2 纯 canonical：envelope 计数为真实值（0/0/0），source=canonical；
    // owner/port 计数来自 canonical 行；base.revision 为只读标量。
    expect(state.summary).toEqual({
      rows: 2,
      deferredRows: 0,
      legacyRows: 0,
      diagnostics: 0,
      source: 'canonical',
      schemaVersion: HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION,
      sketchRows: 1,
      sketchPorts: 1,
      baseRevision: 4,
    });
    expect(fakeClient.getHistoryTree).toHaveBeenCalledTimes(1);
    expect(fakeClient.getFeatureTree).not.toHaveBeenCalled();
  });

  it('V2 mixed（canonical feature/sketch + legacy sketch）：summary 反映真实计数与 base.revision', async () => {
    const fixture = buildMixedSketchReadV192(6);
    fakeClient.getHistoryTree.mockResolvedValueOnce(fixture);

    const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));

    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
    const state = expectReady(result.current.state);
    expect(state.result.schemaVersion).toBe(HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION);
    if (state.result.schemaVersion !== HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION) {
      throw new Error('expected the V2 union member');
    }
    expect(state.result.source).toBe('mixed');
    expect(state.result.base.revision).toBe(6);
    expect(state.result.legacyRows).toHaveLength(1);
    // V2 summary 不再硬编码 0/'canonical'：legacy 行与 mixed source 原样计数。
    expect(state.summary).toEqual({
      rows: 2,
      deferredRows: 0,
      legacyRows: 1,
      diagnostics: 0,
      source: 'mixed',
      schemaVersion: HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION,
      sketchRows: 1,
      sketchPorts: 1,
      baseRevision: 6,
    });
    // legacy 行保持 legacy 读形状，不获得 FeatureTreeEntry 字段。
    const legacyRow = state.result.legacyRows[0];
    expect(legacyRow?.rowId).toBe('legacy-stable:lbid_stable_1');
    expect('id' in (legacyRow ?? {})).toBe(false);
    expect('orderKey' in (legacyRow ?? {})).toBe(false);
    expect(fakeClient.getFeatureTree).not.toHaveBeenCalled();
  });

  it('V2 缺 base：invalid（history-tree-read/invalid-base），不伪造 base/rows', async () => {
    const { base: _base, ...withoutBase } = buildSketchReadV192();
    fakeClient.getHistoryTree.mockResolvedValueOnce(withoutBase);

    const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));

    await waitFor(() => expect(result.current.state.kind).toBe('invalid'));
    const state = expectInvalid(result.current.state);
    expect(state.issue.code).toBe('history-tree-read/invalid-base');
    expect(state.issue.path).toBe('result.base');
    expect('result' in state).toBe(false);
    expect('summary' in state).toBe(false);
    expect(fakeClient.getFeatureTree).not.toHaveBeenCalled();
  });

  it('V2 非法 source：invalid（history-tree-read/invalid-result），不猜计数', async () => {
    fakeClient.getHistoryTree.mockResolvedValueOnce({
      ...buildSketchReadV192(),
      source: 'bogus',
    });

    const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));

    await waitFor(() => expect(result.current.state.kind).toBe('invalid'));
    const state = expectInvalid(result.current.state);
    expect(state.issue.code).toBe('history-tree-read/invalid-result');
    expect(state.issue.path).toBe('result.source');
    expect('result' in state).toBe(false);
    expect('summary' in state).toBe(false);
  });

  it('V2 同 sketch owner 双表示（canonical + legacy）：invalid，不选边/不合并', async () => {
    fakeClient.getHistoryTree.mockResolvedValueOnce({
      ...buildSketchReadV192(),
      // legacy 行 owner 与 canonical sketch 行同一持久身份。
      legacyRows: [legacySketchRow(SKETCH_A, 3)],
    });

    const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));

    await waitFor(() => expect(result.current.state.kind).toBe('invalid'));
    const state = expectInvalid(result.current.state);
    expect(state.issue.code).toBe('history/sketch-duplicate-id');
    expect(state.issue.path).toBe(
      `result.legacyRows.legacy-stable:${SKETCH_A}.owner.featureId`,
    );
    expect('result' in state).toBe(false);
    expect('summary' in state).toBe(false);
    expect(fakeClient.getFeatureTree).not.toHaveBeenCalled();
  });

  it('V2 版本但结构非法（sketch 行缺 sketchId）：invalid，不猜/不伪造', async () => {
    const fixture = buildSketchReadV192();
    const sketchRow = fixture.rows[0];
    if (sketchRow === undefined || sketchRow.row.rowKind !== 'sketch') {
      throw new Error('fixture must start with a sketch row');
    }
    const { sketchId: _sketchId, ...rowWithoutOwner } = sketchRow.row;
    fakeClient.getHistoryTree.mockResolvedValueOnce({
      ...fixture,
      rows: [{ ...sketchRow, row: rowWithoutOwner }, ...fixture.rows.slice(1)],
    });

    const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));

    await waitFor(() => expect(result.current.state.kind).toBe('invalid'));
    const state = expectInvalid(result.current.state);
    expect(state.issue.code).toBe('history/sketch-missing-id');
    expect(state.issue.path).toBe('result.rows[0].row.sketchId');
    expect('result' in state).toBe(false);
    expect('summary' in state).toBe(false);
    expect(fakeClient.getFeatureTree).not.toHaveBeenCalled();
  });

  it('scope：partStudioId 在场时显式携带（缺省省略实参）', async () => {
    fakeClient.getHistoryTree.mockResolvedValue(buildValidRead());

    const { result } = renderHook(() =>
      useHistoryTreeRead('conn-1', { enabled: true, partStudioId: 'ps-1' }));

    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
    expect(fakeClient.getHistoryTree).toHaveBeenCalledWith('conn-1', 'ps-1');
  });

  it('enforce：legacyRows 原样只读暴露，不反向映射 FeatureTreeEntry', async () => {
    vi.stubEnv('VITE_HISTORY_TREE_READ_MODE', 'enforce');
    const fixture = buildLegacyRead();
    fakeClient.getHistoryTree.mockResolvedValueOnce(fixture);

    const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));

    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
    const state = expectReady(result.current.state);
    expect(state.mode).toBe('enforce');
    const v1Result = expectV1Result(state);
    expect(v1Result.source).toBe('legacy');
    expect(state.summary.legacyRows).toBe(1);

    const row = v1Result.legacyRows[0];
    expect(row).toBeDefined();
    if (row === undefined) return;
    expect(row.rowId).toBe('legacy-stable:lbid_stable_1');
    expect(row.rowKind).toBe('sketch');
    // 反向映射回归钉：legacy 行保持 legacy 读形状，不获得 FeatureTreeEntry 字段。
    expect('id' in row).toBe(false);
    expect('orderKey' in row).toBe(false);
    expect('params' in row).toBe(false);
    expect(fakeClient.getFeatureTree).not.toHaveBeenCalled();
  });

  // ── 失败封闭：disabled / 握手 / 方法缺失 / 超时 / schema ─────────────────

  it('后端 default-off（history/read-disabled）：显式 unavailable，不伪造行', async () => {
    fakeClient.getHistoryTree.mockRejectedValueOnce(new Error('history/read-disabled'));

    const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));

    await waitFor(() => expect(result.current.state.kind).toBe('unavailable'));
    const state = expectUnavailable(result.current.state);
    expect(state.code).toBe('history/read-disabled');
    expect(state.upgradeRequired).toBe(false);
    expect('result' in state).toBe(false);
  });

  it('后端 on 但不可用（history/read-unavailable）：显式 unavailable，不落 generic error', async () => {
    fakeClient.getHistoryTree.mockRejectedValueOnce(new Error('history/read-unavailable'));

    const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));

    await waitFor(() => expect(result.current.state.kind).toBe('unavailable'));
    const state = expectUnavailable(result.current.state);
    expect(state.code).toBe('history/read-unavailable');
    expect(state.upgradeRequired).toBe(false);
    expect(state.reason).toBeUndefined();
    // 不伪造 rows/base：unavailable 状态没有 result/summary 字段。
    expect('result' in state).toBe(false);
    expect('summary' in state).toBe(false);
  });

  it('history/read-unavailable + canonical-history-base-unavailable：reason 原样透出诊断', async () => {
    fakeClient.getHistoryTree.mockRejectedValueOnce(new Error(
      'history/read-unavailable: canonical-history-base-unavailable',
    ));

    const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));

    await waitFor(() => expect(result.current.state.kind).toBe('unavailable'));
    const state = expectUnavailable(result.current.state);
    expect(state.code).toBe('history/read-unavailable');
    expect(state.reason).toBe('canonical-history-base-unavailable');
    expect(state.message).toContain('canonical-history-base-unavailable');
    expect('result' in state).toBe(false);
    expect('summary' in state).toBe(false);
  });

  it.each([
    'history/read-unavailable canonical-history-base-unavailable',
    '{"code":"history/read-unavailable","reason":"canonical-history-base-unavailable"}',
  ])('history/read-unavailable 消息形态 %j 均稳定透出 reason', async (wireMessage) => {
    fakeClient.getHistoryTree.mockRejectedValueOnce(new Error(wireMessage));

    const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));

    await waitFor(() => expect(result.current.state.kind).toBe('unavailable'));
    const state = expectUnavailable(result.current.state);
    expect(state.code).toBe('history/read-unavailable');
    expect(state.reason).toBe('canonical-history-base-unavailable');
    expect(state.upgradeRequired).toBe(false);
  });

  it('history/read-unavailable 重复调用稳定：同一 code/reason，不伪造 rows/base', async () => {
    fakeClient.getHistoryTree.mockRejectedValue(
      new Error('history/read-unavailable: canonical-history-base-unavailable'),
    );

    const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));
    await waitFor(() => expect(result.current.state.kind).toBe('unavailable'));
    const first = expectUnavailable(result.current.state);

    act(() => {
      result.current.reload();
    });

    await waitFor(() => expect(fakeClient.getHistoryTree).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.state.kind).toBe('unavailable'));
    const second = expectUnavailable(result.current.state);
    expect(second.code).toBe(first.code);
    expect(second.reason).toBe(first.reason);
    expect('result' in second).toBe(false);
    expect(fakeClient.getFeatureTree).not.toHaveBeenCalled();
  });

  it('旧 backend + 当前 web 握手失败：显式提示升级，不静默回退', async () => {
    fakeClient.getHistoryTree.mockRejectedValueOnce(new Error(
      'Backend version 1.90.0 does not match frontend version 1.91.0 for RPC interface getHistoryTree.',
    ));

    const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));

    await waitFor(() => expect(result.current.state.kind).toBe('unavailable'));
    const state = expectUnavailable(result.current.state);
    expect(state.code).toBe('web-history-tree/handshake-incompatible');
    expect(state.upgradeRequired).toBe(true);
    expect(state.message).toMatch(/upgrade modeling-server/i);
    expect(fakeClient.getFeatureTree).not.toHaveBeenCalled();
  });

  it('后端未注册 getHistoryTree（unknown operation）：显式 unavailable + 升级提示', async () => {
    fakeClient.getHistoryTree.mockRejectedValueOnce(new Error('Unknown operation getHistoryTree'));

    const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));

    await waitFor(() => expect(result.current.state.kind).toBe('unavailable'));
    const state = expectUnavailable(result.current.state);
    expect(state.code).toBe('web-history-tree/method-unavailable');
    expect(state.upgradeRequired).toBe(true);
  });

  it('超时：withOpTimeout 15s 后落定为显式 timeout 状态，不伪造 rows', async () => {
    fakeClient.getHistoryTree.mockImplementation(() => new Promise(() => undefined));

    vi.useFakeTimers();
    try {
      const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(0);
      });
      expect(result.current.state.kind).toBe('loading');

      await act(async () => {
        await vi.advanceTimersByTimeAsync(FEATURE_OP_TIMEOUT_MS);
      });
      expect(result.current.state.kind).toBe('error');
      if (result.current.state.kind !== 'error') return;
      expect(result.current.state.issue.code).toBe('web-history-tree/timeout');
      expect(fakeClient.getHistoryTree).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('严格解析失败（schema error）：稳定 code/path，不猜 typed rows', async () => {
    fakeClient.getHistoryTree.mockResolvedValueOnce({
      schemaVersion: 'history-tree-read/1',
      base: null,
    });

    const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));

    await waitFor(() => expect(result.current.state.kind).toBe('invalid'));
    const state = expectInvalid(result.current.state);
    expect(state.issue.code).toBe('history-tree-read/invalid-base');
    expect(state.issue.path).toBe('result.base');
    expect('result' in state).toBe(false);
  });

  it('读结果版本不支持（history-tree-read/3）：V1 unsupported-schema-version（不静默升级/降级）', async () => {
    fakeClient.getHistoryTree.mockResolvedValueOnce({
      schemaVersion: 'history-tree-read/3',
    });

    const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));

    await waitFor(() => expect(result.current.state.kind).toBe('invalid'));
    const state = expectInvalid(result.current.state);
    expect(state.issue.code).toBe('history-schema/unsupported-schema-version');
    expect(state.issue.path).toBe('result.schemaVersion');
  });

  it('history-tree-read/2 判别进 V2 校验器：结构不完整按 V2 严格失败，不降级到 V1', async () => {
    fakeClient.getHistoryTree.mockResolvedValueOnce({
      schemaVersion: HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION,
    });

    const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));

    await waitFor(() => expect(result.current.state.kind).toBe('invalid'));
    const state = expectInvalid(result.current.state);
    expect(state.issue.code).toBe('history/sketch-unsupported-schema-version');
    expect(state.issue.path).toBe('result.contractVersion');
    expect('result' in state).toBe(false);
  });

  // ── 显式重读 ─────────────────────────────────────────────────────────────

  it('reload：按需重读并更新只读结果（不改变产品树通道）', async () => {
    const first = buildValidRead(4);
    const second = buildValidRead(5);
    fakeClient.getHistoryTree.mockResolvedValueOnce(first).mockResolvedValueOnce(second);

    const { result } = renderHook(() => useHistoryTreeRead('conn-1', { enabled: true }));
    await waitFor(() => expect(result.current.state.kind).toBe('ready'));
    expect(expectV1Result(expectReady(result.current.state)).base.revision).toBe(4);

    act(() => {
      result.current.reload();
    });

    await waitFor(() => expect(fakeClient.getHistoryTree).toHaveBeenCalledTimes(2));
    await waitFor(() => {
      expect(expectV1Result(expectReady(result.current.state)).base.revision).toBe(5);
    });
    expect(fakeClient.getFeatureTree).not.toHaveBeenCalled();
  });
});
