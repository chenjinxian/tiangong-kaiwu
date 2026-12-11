/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * HistoryTreeReadDiagnostics（AF-2 W4；隐藏诊断面板）：只读展示
 * `useHistoryTreeRead` 的 state（kind/mode/code/reason/message/摘要），供隔离
 * 真栈 e2e 与人工取证使用。
 *
 * 边界（`docs/architecture/AF-2-W4-OWNER-DECISION-2026-12-11.md`）：
 * - **默认不渲染**：`VITE_HISTORY_TREE_READ_MODE` 必须是 `shadow`/`enforce`
 *   **且** URL 显式 `?historyTreeDiagnostics=1` 才挂载；`off`（缺省）/非法值/
 *   无 opt-in 一律返回 null——零渲染、零 RPC、零布局影响。
 * - **只读、非导航入口**：只消费 hook 的 state；ready 只显示计数摘要，不渲染
 *   第二棵树，不把 `LegacyHistoryRowV1` 反向映射为 `FeatureTreeEntry`。V2
 *   （`history-tree-read/2`）摘要显示真实 envelope 计数
 *   （`rows`/`sketchRows`/`sketchPorts`/`deferredRows`/`legacyRows`/
 *   `diagnostics`/`source`）与只读 `base.revision`、`schemaVersion` 标量，
 *   同样只有计数/标量、没有行内容。
 * - **不接产品数据面**：不 import store/FeatureTree，不订阅
 *   onCommitted/onAfterUndoRedo，不调用 `useFeatureSystem.refresh`。
 * - 固定定位 + `pointer-events:none`：不进入布局、不拦截画布交互。
 *
 * Gate 不变：不是产品功能入口，不启用 typed rows/base，不改变 v1 默认。
 */

import React from 'react';
import {
  currentHistoryTreeReadMode,
  useHistoryTreeRead,
  type HistoryTreeReadMode,
  type HistoryTreeReadState,
  type HistoryTreeReadSummary,
} from '../hooks/useHistoryTreeRead.js';

/** 显式诊断 opt-in 的 URL query 参数（值必须精确为 `1`）。 */
export const HISTORY_TREE_DIAGNOSTICS_QUERY_PARAM = 'historyTreeDiagnostics';
export const HISTORY_TREE_DIAGNOSTICS_QUERY_VALUE = '1';

/**
 * 诊断面板是否显式开启：构建期 mode 为 shadow/enforce **且** URL query
 * `historyTreeDiagnostics=1`。off（缺省）恒 false，挂载点据此零渲染。
 */
export function isHistoryTreeDiagnosticsOptedIn(
  mode: HistoryTreeReadMode = currentHistoryTreeReadMode(),
  search: string = typeof window === 'undefined' ? '' : window.location.search,
): boolean {
  if (mode === 'off') return false;
  return new URLSearchParams(search).get(HISTORY_TREE_DIAGNOSTICS_QUERY_PARAM)
    === HISTORY_TREE_DIAGNOSTICS_QUERY_VALUE;
}

export interface HistoryTreeReadDiagnosticsProps {
  /** briefcase 连接键；无连接时传 undefined（disabled/no-connection，零 RPC）。 */
  connectionKey: string | undefined;
  /** 活动 Part Studio scope（与 `getFeatureTree` 同语义；缺省省略实参）。 */
  partStudioId?: string;
}

/** 稳定诊断码：unavailable 用 wire code，invalid/error 用严格解析/失败码。 */
function stateCode(state: HistoryTreeReadState): string | undefined {
  switch (state.kind) {
    case 'unavailable':
      return state.code;
    case 'invalid':
    case 'error':
      return state.issue.code;
    default:
      return undefined;
  }
}

/** 可呈现消息（disabled/unavailable 的 message 或 invalid/error 的 issue）。 */
function stateMessage(state: HistoryTreeReadState): string | undefined {
  switch (state.kind) {
    case 'disabled':
    case 'unavailable':
      return state.message;
    case 'invalid':
    case 'error':
      return state.issue.message;
    default:
      return undefined;
  }
}

/** ready 只呈现计数/标量摘要——不携带行内容，不构成第二棵树。 */
function summaryText(summary: HistoryTreeReadSummary): string {
  if ('schemaVersion' in summary) {
    // V2：真实 envelope 计数 + sketch owner/port 计数 + 只读 base revision；
    // 全部是计数/标量，不包含 canonical/deferred/legacy 行的内容。
    return [
      `rows=${summary.rows}`,
      `sketchRows=${summary.sketchRows}`,
      `sketchPorts=${summary.sketchPorts}`,
      `deferredRows=${summary.deferredRows}`,
      `legacyRows=${summary.legacyRows}`,
      `diagnostics=${summary.diagnostics}`,
      `source=${summary.source}`,
      `base.revision=${summary.baseRevision}`,
      `schemaVersion=${summary.schemaVersion}`,
    ].join(' ');
  }
  return [
    `rows=${summary.rows}`,
    `deferredRows=${summary.deferredRows}`,
    `legacyRows=${summary.legacyRows}`,
    `diagnostics=${summary.diagnostics}`,
    `source=${summary.source}`,
  ].join(' ');
}

/**
 * 隐藏诊断面板。off / 无 opt-in 时返回 null（不调用 hook，零 RPC）；显式
 * opt-in 后由内层面板以 `enabled:true` 发起一次按需只读。
 */
export function HistoryTreeReadDiagnostics(
  props: HistoryTreeReadDiagnosticsProps,
): React.JSX.Element | null {
  if (!isHistoryTreeDiagnosticsOptedIn()) return null;
  return <HistoryTreeReadDiagnosticsPanel {...props} />;
}

function HistoryTreeReadDiagnosticsPanel({
  connectionKey,
  partStudioId,
}: HistoryTreeReadDiagnosticsProps): React.JSX.Element {
  const { mode, state } = useHistoryTreeRead(connectionKey, {
    enabled: true,
    ...(partStudioId === undefined ? {} : { partStudioId }),
  });
  const code = stateCode(state);
  const reason = state.kind === 'unavailable' ? state.reason : undefined;
  const message = stateMessage(state);
  const summary = state.kind === 'ready' ? summaryText(state.summary) : undefined;

  return (
    <div
      data-testid="history-tree-read-diagnostics"
      data-mode={mode}
      data-state={state.kind}
      data-code={code}
      data-reason={reason}
      role="status"
      style={{
        position: 'fixed',
        right: 12,
        bottom: 44,
        zIndex: 2147483000,
        maxWidth: 'min(460px, 40vw)',
        padding: '6px 10px',
        border: '1px solid rgba(255, 255, 255, 0.25)',
        borderRadius: 4,
        background: 'rgba(20, 20, 20, 0.86)',
        color: '#ffffff',
        font: '11px/1.45 ui-monospace, SFMono-Regular, Consolas, monospace',
        whiteSpace: 'pre-wrap',
        overflowWrap: 'anywhere',
        // 固定定位浮层不进入布局；事件穿透，不拦截画布交互。
        pointerEvents: 'none',
      }}
    >
      <div data-testid="history-tree-read-diagnostics-state">state: {state.kind}</div>
      <div data-testid="history-tree-read-diagnostics-mode">mode: {mode}</div>
      <div data-testid="history-tree-read-diagnostics-code">code: {code ?? '—'}</div>
      <div data-testid="history-tree-read-diagnostics-reason">reason: {reason ?? '—'}</div>
      <div data-testid="history-tree-read-diagnostics-message">message: {message ?? '—'}</div>
      <div data-testid="history-tree-read-diagnostics-summary">summary: {summary ?? '—'}</div>
    </div>
  );
}
