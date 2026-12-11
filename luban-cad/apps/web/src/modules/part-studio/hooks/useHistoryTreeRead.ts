/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * useHistoryTreeRead（AF-2 W4；default off）：1.91/1.92 `getHistoryTree` 的独立
 * 只读消费 hook。边界（`docs/architecture/AF-2-HISTORY-TREE-BACKEND-INTEGRATION-PLAN-
 * 2026-12-11.md` §2.2/§5 W4）：
 *
 * - **独立按需读取**：不挂 `useFeatureSystem.refresh`，不订阅 onCommitted/
 *   onAfterUndoRedo，不写 `store.tree`，不进入 `FeatureTree` 数据面——产品树仍
 *   唯一由 `getFeatureTree` 驱动；本 hook 未接任何 UI/产品入口。
 * - **V1|V2 union 判别**：shared 1.92 起 `getHistoryTree` 返回
 *   `HistoryTreeReadResultV1 | HistorySketchTreeReadResultV192`。仅当返回值显式
 *   `schemaVersion === 'history-tree-read/2'`（导出的
 *   `HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION`）时走 V2 严格校验器
 *   `validateHistorySketchTreeReadResultV192`；其余（含缺版本/未知版本）一律走
 *   1.91 V1 校验器 `validateHistoryTreeReadResultV1`，行为逐字不变。判别只按
 *   版本字段，不按行形状猜测，不升级/降级，不把 V2 解释成 V1。
 * - **构建期开关** `VITE_HISTORY_TREE_READ_MODE=off|shadow|enforce`，缺省/非法值
 *   一律 `off`。`off` 零 RPC、零行为变化，仅返回显式 disabled 状态。
 * - `shadow`/`enforce` 本波都只暴露严格校验后的 typed 只读结果/诊断（enforce
 *   不额外接管产品树）；**不**把 `LegacyHistoryRowV1` 反向映射成
 *   `FeatureTreeEntry`，也绝不伪造 rows/base。
 * - **失败封闭**：后端 default-off（`history/read-disabled`）、后端 on 但无
 *   canonical base（`history/read-unavailable` + reason
 *   `canonical-history-base-unavailable`）、方法缺失/版本握手不兼容（旧
 *   backend + 当前 1.92 web）、超时、严格失败（V1/V2 各自）都落定为显式状态；不静默回退
 *   `getFeatureTree`（回退由产品树自身完成，本 hook 不越权）。
 * - 超时复用 `withOpTimeout`（15s，与特征 RPC 同口径），错误按稳定判别分类。
 *
 * Gate 不变：不改变 v1 默认、不启用任何 v2 能力、不改能力账本/shared 版本。
 */

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION,
  type HistorySketchTreeReadResultV192,
  type HistoryTreeReadResultV1,
  LubanFeatureRpcInterface,
  validateHistorySketchTreeReadResultV192,
  validateHistoryTreeReadResultV1,
} from '@luban-cad/shared';
import { isFeatureOpTimeoutError, withOpTimeout } from './feature-rpc.js';

// =============================================================================
// Flag（与 VITE_RPC_V2_WRITE_MODE 同口径：构建期读取，缺省 off）
// =============================================================================

export type HistoryTreeReadMode = 'off' | 'shadow' | 'enforce';

/** 非法值/空串一律 off；合法值 trim + 小写归一。 */
export function resolveHistoryTreeReadMode(
  raw: string | undefined = import.meta.env.VITE_HISTORY_TREE_READ_MODE,
): HistoryTreeReadMode {
  const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return normalized === 'shadow' || normalized === 'enforce' ? normalized : 'off';
}

/** 当前构建的历史树读模式（测试可用 `vi.stubEnv` 注入）。 */
export function currentHistoryTreeReadMode(): HistoryTreeReadMode {
  return resolveHistoryTreeReadMode();
}

// =============================================================================
// 状态（只读；不承载第二棵产品树）
// =============================================================================

/** 非 off 的活动模式（读取发起/结果状态只在其下存在）。 */
export type HistoryTreeReadActiveMode = Exclude<HistoryTreeReadMode, 'off'>;

/** 本地 disabled 原因：flags 关闭 / 未显式请求 / 无连接。均为零 RPC。 */
export type HistoryTreeReadDisabledReason = 'flag-off' | 'not-requested' | 'no-connection';

/**
 * 显式不可用码（均为失败封闭，不返回结果）：
 * - `history/read-disabled`：后端 default-off（1.91 稳定码）；
 * - `history/read-unavailable`：后端 on 但读面不可用（W3 真栈：
 *   `canonical-history-base-unavailable`；不伪造 base/rows）；
 * - `web-history-tree/handshake-incompatible`：1.90 backend + 1.91 web 握手失败；
 * - `web-history-tree/method-unavailable`：后端未注册 `getHistoryTree`。
 */
export type HistoryTreeReadUnavailableCode =
  | 'history/read-disabled'
  | 'history/read-unavailable'
  | 'web-history-tree/handshake-incompatible'
  | 'web-history-tree/method-unavailable';

/** 通用失败码（web 本地稳定码，不进 shared/wire 词表）。 */
export type HistoryTreeReadFailureCode =
  | 'web-history-tree/timeout'
  | 'web-history-tree/failed';

export interface HistoryTreeReadIssue {
  readonly code: string;
  readonly path?: string;
  readonly message: string;
}

/** `getHistoryTree` 的 1.91/1.92 只读结果 union（shared 1.92 返回值）。 */
export type HistoryTreeReadResult =
  | HistoryTreeReadResultV1
  | HistorySketchTreeReadResultV192;

/** 只读计数摘要（诊断/呈现用；不是第二套行数据）。 */
export interface HistoryTreeReadSummaryV1 {
  readonly rows: number;
  readonly deferredRows: number;
  readonly legacyRows: number;
  readonly diagnostics: number;
  readonly source: HistoryTreeReadResultV1['source'];
}

/**
 * V2（`history-tree-read/2`）摘要：V1 envelope + canonical 1.92 行。V2 是 V1
 * 的严格超集，可同时携带 canonical/deferred/legacy 行，因此基础五项按真实
 * envelope 计数（`source` 可为 `mixed`）；另附 sketch owner/port 计数与只读
 * `base.revision` 标量（只读展示，不携带 base 对象或行内容）。
 */
export interface HistoryTreeReadSummaryV2 extends HistoryTreeReadSummaryV1 {
  readonly schemaVersion: typeof HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION;
  readonly sketchRows: number;
  readonly sketchPorts: number;
  /** 只读 canonical base revision pin（诊断标量；不携带 base 对象）。 */
  readonly baseRevision: number;
}

export type HistoryTreeReadSummary =
  | HistoryTreeReadSummaryV1
  | HistoryTreeReadSummaryV2;

/**
 * V1|V2 判别：仅显式 `schemaVersion === 'history-tree-read/2'` 选中 V2 校验器。
 * 缺版本/未知版本/`/2` 但没有合法结构都走对应校验器严格失败（invalid），
 * 绝不按行形状猜测或把一种读结果改写为另一种。
 */
export function isHistorySketchTreeReadResultV192(
  raw: unknown,
): raw is HistorySketchTreeReadResultV192 {
  return (
    typeof raw === 'object' &&
    raw !== null &&
    (raw as { schemaVersion?: unknown }).schemaVersion
      === HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION
  );
}

/** 由严格校验后的 union 结果生成只读计数摘要（不携带行内容）。 */
export function summarizeHistoryTreeReadResult(
  result: HistoryTreeReadResult,
): HistoryTreeReadSummary {
  if (result.schemaVersion === HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION) {
    let sketchRows = 0;
    let sketchPorts = 0;
    for (const treeRow of result.rows) {
      if (treeRow.row.rowKind === 'sketch') sketchRows += 1;
      for (const port of treeRow.ports) {
        if ('ownerKind' in port && port.ownerKind === 'sketchId') sketchPorts += 1;
      }
    }
    return {
      rows: result.rows.length,
      // V2 是 V1 envelope 的严格超集：deferred/legacy/diagnostics/source 按
      // 真实结果读取，混合读（mixed）不得被压成 canonical/0。
      deferredRows: result.deferredRows.length,
      legacyRows: result.legacyRows.length,
      diagnostics: result.diagnostics.length,
      source: result.source,
      schemaVersion: HISTORY_SKETCH_OWNER_READ_SCHEMA_VERSION,
      sketchRows,
      sketchPorts,
      baseRevision: result.base.revision,
    };
  }
  return {
    rows: result.rows.length,
    deferredRows: result.deferredRows.length,
    legacyRows: result.legacyRows.length,
    diagnostics: result.diagnostics.length,
    source: result.source,
  };
}

export type HistoryTreeReadState =
  /** 本地关闭/未请求/无连接——零 RPC，显式 disabled（不是空树）。 */
  | {
    readonly kind: 'disabled';
    readonly mode: HistoryTreeReadMode;
    readonly reason: HistoryTreeReadDisabledReason;
    readonly message: string;
  }
  | { readonly kind: 'loading'; readonly mode: HistoryTreeReadActiveMode }
  /** 严格校验通过的 typed 只读结果（V1|V2 union；本 hook 唯一的数据面）。 */
  | {
    readonly kind: 'ready';
    readonly mode: HistoryTreeReadActiveMode;
    readonly result: HistoryTreeReadResult;
    readonly summary: HistoryTreeReadSummary;
  }
  /**
   * 后端 disabled / read-unavailable / 握手失败 / 方法缺失——显式不可用，
   * 绝不回退成空树。
   */
  | {
    readonly kind: 'unavailable';
    readonly mode: HistoryTreeReadActiveMode;
    readonly code: HistoryTreeReadUnavailableCode;
    readonly message: string;
    /**
     * 后端 wire reason（若提供；如 `canonical-history-base-unavailable`）。
     * 仅诊断呈现，不参与任何数据面判定。
     */
    readonly reason?: string;
    /** true = 需要升级 backend（或换匹配的 web 构建）；UI 应明确提示。 */
    readonly upgradeRequired: boolean;
  }
  /** 返回值未通过 shared 严格读结果校验——稳定 code/path，不猜 rows。 */
  | {
    readonly kind: 'invalid';
    readonly mode: HistoryTreeReadActiveMode;
    readonly issue: HistoryTreeReadIssue;
  }
  /** 超时/传输/未知错误——稳定 code + 原始消息。 */
  | {
    readonly kind: 'error';
    readonly mode: HistoryTreeReadActiveMode;
    readonly issue: HistoryTreeReadIssue;
  };

function disabledState(
  mode: HistoryTreeReadMode,
  reason: HistoryTreeReadDisabledReason,
): HistoryTreeReadState {
  const message = reason === 'flag-off'
    ? 'History tree read is disabled (VITE_HISTORY_TREE_READ_MODE=off)'
    : reason === 'not-requested'
      ? 'History tree read is not requested (enabled:true is required)'
      : 'History tree read requires an open connection';
  return { kind: 'disabled', mode, reason, message };
}

// =============================================================================
// 稳定错误分类（1.90 backend + 1.91 web 不得静默回退）
// =============================================================================

/** iTwin 版本握手拒绝：`Backend version X does not match frontend version Y ...`。 */
const HANDSHAKE_INCOMPATIBLE_PATTERN =
  /does not match frontend version|incompatible[\s_-]?version|interface version[^.]*mismatch/i;

/** 后端未注册/未知方法（旧 backend 上方法不存在）。 */
const METHOD_UNAVAILABLE_PATTERN =
  /unknown operation|not implemented|no handler|method[^.]*not (?:found|registered)|not registered/i;

/** AF-2 W2/W3 稳定码：backend default-off（原样透出，不当作空树）。 */
const READ_DISABLED_PATTERN = /history(?:\/|\s+)read[\s-]?disabled/i;

/** AF-2 W3 稳定码：backend on 但读面不可用（不伪造 base/rows）。 */
const READ_UNAVAILABLE_PATTERN = /history(?:\/|\s+)read[\s-]?unavailable/i;

/** W3 已知稳定 reason：无 canonical ordered-history base。 */
export const CANONICAL_HISTORY_BASE_UNAVAILABLE_REASON = 'canonical-history-base-unavailable';

const CANONICAL_HISTORY_BASE_UNAVAILABLE_PATTERN =
  /canonical[\s-]history[\s-]base[\s-]unavailable/i;

/** `reason: xxx` / JSON `"reason":"xxx"` 形态的通用 reason 抽取。 */
const READ_UNAVAILABLE_REASON_PATTERN = /reason["'\s:=]+([a-z][a-z0-9]*(?:-[a-z0-9]+)+)/i;

/** `history/read-unavailable (xxx)` / `: xxx` 形态的通用 reason 抽取。 */
const READ_UNAVAILABLE_AFTER_CODE_REASON_PATTERN =
  /history\/read-unavailable\s*[:([]\s*([a-z][a-z0-9]*(?:-[a-z0-9]+)+)/i;

function readUnavailableReason(message: string): string | undefined {
  if (CANONICAL_HISTORY_BASE_UNAVAILABLE_PATTERN.test(message)) {
    return CANONICAL_HISTORY_BASE_UNAVAILABLE_REASON;
  }
  const match = READ_UNAVAILABLE_REASON_PATTERN.exec(message)
    ?? READ_UNAVAILABLE_AFTER_CODE_REASON_PATTERN.exec(message);
  return match?.[1];
}

function classifyHistoryTreeReadFailure(
  error: unknown,
  mode: HistoryTreeReadActiveMode,
): HistoryTreeReadState {
  const message = error instanceof Error ? error.message : String(error);
  if (isFeatureOpTimeoutError(error)) {
    return { kind: 'error', mode, issue: { code: 'web-history-tree/timeout', message } };
  }
  if (HANDSHAKE_INCOMPATIBLE_PATTERN.test(message)) {
    return {
      kind: 'unavailable',
      mode,
      code: 'web-history-tree/handshake-incompatible',
      message: `${message} — upgrade modeling-server to the web client's LubanFeatureRpcInterface contract (1.92) or use a matching web build`,
      upgradeRequired: true,
    };
  }
  if (READ_UNAVAILABLE_PATTERN.test(message)) {
    const reason = readUnavailableReason(message);
    return {
      kind: 'unavailable',
      mode,
      code: 'history/read-unavailable',
      message,
      ...(reason === undefined ? {} : { reason }),
      upgradeRequired: false,
    };
  }
  if (READ_DISABLED_PATTERN.test(message)) {
    return {
      kind: 'unavailable',
      mode,
      code: 'history/read-disabled',
      message,
      upgradeRequired: false,
    };
  }
  if (METHOD_UNAVAILABLE_PATTERN.test(message)) {
    return {
      kind: 'unavailable',
      mode,
      code: 'web-history-tree/method-unavailable',
      message: `${message} — upgrade modeling-server so getHistoryTree is registered`,
      upgradeRequired: true,
    };
  }
  return { kind: 'error', mode, issue: { code: 'web-history-tree/failed', message } };
}

// =============================================================================
// Hook
// =============================================================================

export interface UseHistoryTreeReadOptions {
  /**
   * 显式按需触发（缺省 false）：挂载本身不读；`true` 才在 shadow/enforce 下
   * 发起一次 `getHistoryTree`。off/无连接恒零 RPC。
   */
  enabled?: boolean;
  /**
   * 活动 Part Studio scope（与 `getFeatureTree` 同语义；缺省=legacy 单工作室
   * 读面——实参省略而非显式 `undefined`）。
   */
  partStudioId?: string;
}

export interface UseHistoryTreeReadResult {
  /** 构建期模式（off/shadow/enforce）。 */
  mode: HistoryTreeReadMode;
  state: HistoryTreeReadState;
  /** 触发一次按需重读；off/未启用/无连接时零 RPC。 */
  reload(): void;
}

function initialHistoryTreeReadState(
  mode: HistoryTreeReadMode,
  enabled: boolean,
  connectionKey: string | undefined,
): HistoryTreeReadState {
  if (mode === 'off') return disabledState(mode, 'flag-off');
  if (!enabled) return disabledState(mode, 'not-requested');
  if (!connectionKey) return disabledState(mode, 'no-connection');
  return { kind: 'loading', mode };
}

/**
 * 历史树 typed 只读面（AF-2 W4）。调用方显式 `enabled:true` 才发起读取；
 * 读取不进入产品树刷新链，结果只经 `state` 暴露（typed rows/诊断/摘要）。
 */
export function useHistoryTreeRead(
  connectionKey: string | undefined,
  options: UseHistoryTreeReadOptions = {},
): UseHistoryTreeReadResult {
  const enabled = options.enabled ?? false;
  const partStudioId = options.partStudioId;
  // 构建期常量；与 currentRpcV2WriteMode 同口径（渲染期读取，测试 stubEnv 可注入）。
  const mode = currentHistoryTreeReadMode();
  const [reloadToken, setReloadToken] = useState(0);
  const [state, setState] = useState<HistoryTreeReadState>(
    () => initialHistoryTreeReadState(mode, enabled, connectionKey),
  );
  // 纪元守卫（同 useFeatureSystem.refresh）：晚到响应/卸载后的落定一律丢弃。
  const seqRef = useRef(0);

  useEffect(() => {
    const seq = ++seqRef.current;
    const invalidate = () => {
      if (seqRef.current === seq) seqRef.current += 1;
    };
    if (mode === 'off') {
      setState(disabledState(mode, 'flag-off'));
      return invalidate;
    }
    if (!enabled) {
      setState(disabledState(mode, 'not-requested'));
      return invalidate;
    }
    if (!connectionKey) {
      setState(disabledState(mode, 'no-connection'));
      return invalidate;
    }
    setState({ kind: 'loading', mode });
    const client = LubanFeatureRpcInterface.getClient();
    // 省略 vs 显式 undefined：无 scope 时不得多发实参（与 getFeatureTree 同纪律）。
    const scopeArgs: [] | [string] = partStudioId === undefined ? [] : [partStudioId];
    void (async () => {
      try {
        const raw = await withOpTimeout(client.getHistoryTree(connectionKey, ...scopeArgs));
        if (seqRef.current !== seq) return;
        // 版本字段是唯一判别依据：/2 → V2 严格校验；其余（含 1.91 V1、缺版本、
        // 未知版本）→ 1.91 V1 校验器，语义逐字不变。两条路径失败都落 invalid。
        const validated = isHistorySketchTreeReadResultV192(raw)
          ? validateHistorySketchTreeReadResultV192(raw)
          : validateHistoryTreeReadResultV1(raw);
        if (!validated.ok || validated.result === undefined) {
          const first = validated.diagnostics[0];
          setState({
            kind: 'invalid',
            mode,
            issue: {
              code: validated.code ?? 'history-tree-read/invalid-result',
              ...(first?.path === undefined ? {} : { path: first.path }),
              message: first?.message
                ?? validated.code
                ?? 'history tree read result failed strict validation',
            },
          });
          return;
        }
        const result = validated.result;
        setState({
          kind: 'ready',
          mode,
          result,
          summary: summarizeHistoryTreeReadResult(result),
        });
      } catch (error) {
        if (seqRef.current !== seq) return;
        setState(classifyHistoryTreeReadFailure(error, mode));
      }
    })();
    return invalidate;
  }, [mode, enabled, connectionKey, partStudioId, reloadToken]);

  const reload = useCallback(() => {
    if (mode === 'off' || !enabled || !connectionKey) return; // 零 RPC
    setReloadToken((token) => token + 1);
  }, [mode, enabled, connectionKey]);

  return { mode, state, reload };
}
