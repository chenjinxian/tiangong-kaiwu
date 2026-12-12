/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Web C4 v1→v2 sketch migration **HITL UI**（Owner 2026-12-09 C4 decision；
 * ADR-FT-08 / S3 固定 `off`，入口不可达）。
 *
 * 边界（fixed-off 最小诚实切片）：
 * - 产品调用方不传参 → 固定 `off`；`import.meta.env.VITE_SKETCH_V2_MIGRATION_UI`
 *   **不再读取**（P-18 A / X-41：不提供迁移 UI）。显式 `raw` 参数仅供单元测试
 *   覆盖两态/非法值解析；非法值 fail-closed 到 off 并给出稳定诊断
 *   （`web-sketch-v2-migration/invalid-mode`）。产品构建不渲染入口/对话框；
 *   本模式**不改变** capability 表、工具注册表、草稿 v2 读写门。
 * - 单入口/单对话框状态机：打开 → 只读 `getSketchV2MigrationReport` →
 *   显式勾选确认 → `applySketchV2Migration`（同一 `reportHash` + `confirm:true`）。
 *   `recreate-only` 仅在用户显式选择时携带，服务端零写语义由 UI 原样呈现。
 * - verify 是独立只读动作（`verifySketchV2Migration`），不迁移、不重试、不轮询。
 * - 状态机**不自动重试**：`sketch/base-stale` 后必须手动重新 dry-run；失败
 *   逐项/逐错误呈现，绝不整批假成功。
 * - 本模块不创建/恢复备份（RPC 语义；CLI 备份 + 回滚是支持路径），不写
 *   legacy v1 DTO，不发送任何真实数据迁移。
 */

import {
  LubanFeatureRpcInterface,
  type SketchMigrationApplyResult,
  type SketchMigrationApplySuccess,
  type SketchMigrationFailure,
  type SketchMigrationReport,
  type SketchMigrationReportResult,
  type SketchMigrationScope,
  type SketchMigrationVerifyResult,
  type SketchMigrationVerifySuccess,
  type SketchV2MigrationApplyRequest,
  type SketchV2MigrationVerifyRequest,
} from '@luban-cad/shared';

// =============================================================================
// Flag (VITE_SKETCH_V2_MIGRATION_UI)
// =============================================================================

export type SketchV2MigrationUiMode = 'off' | 'enforce';

/** 本切片新增的 web 稳定码；shared/backend 的 `sketch/*` 码原样透出。 */
export type SketchV2MigrationUiIssueCode = 'web-sketch-v2-migration/invalid-mode';

/** Locale-neutral 稳定诊断（UI 以 code/path 呈现，message 只作细节）。 */
export interface SketchV2MigrationUiIssue {
  readonly code: SketchV2MigrationUiIssueCode;
  readonly path: 'VITE_SKETCH_V2_MIGRATION_UI';
  readonly message: string;
}

export interface SketchV2MigrationUiModeResolution {
  /** 生效模式；非法值固定回落 off（fail-closed）。 */
  readonly mode: SketchV2MigrationUiMode;
  /** 非法配置诊断；合法/缺省时 undefined。 */
  readonly issue?: SketchV2MigrationUiIssue;
}

/**
 * 解析显式 `raw` 值。**产品调用方不传参** → 固定 `off`；env 不再读取。
 * 显式参数仅供单元测试覆盖解析：
 * - 缺省（不传参/undefined）→ off（固定的产品路线：迁移 UI 不可达）；
 * - 空串 → off（显式测试输入；无诊断）；
 * - `off|enforce`（trim + 大小写不敏感，同既有 VITE_* 口径）→ 对应模式；
 * - 其它任何非空值 → off + `web-sketch-v2-migration/invalid-mode`（绝不猜意图）。
 */
export function resolveSketchV2MigrationUiMode(
  raw: string | undefined = 'off',
): SketchV2MigrationUiModeResolution {
  const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (normalized === '') return { mode: 'off' };
  if (normalized === 'off' || normalized === 'enforce') return { mode: normalized };
  return {
    mode: 'off',
    issue: {
      code: 'web-sketch-v2-migration/invalid-mode',
      path: 'VITE_SKETCH_V2_MIGRATION_UI',
      message: `invalid VITE_SKETCH_V2_MIGRATION_UI value "${raw.trim()}"; the migration UI is disabled`,
    },
  };
}

// =============================================================================
// RPC transport (test seam)
// =============================================================================

/**
 * 三个 additive migration RPC 的最小传输面。默认实现直接经
 * `LubanFeatureRpcInterface.getClient()`；`partStudioId` 一律省略——报告与
 * 提交是文档级（RPC JSDoc：`partStudioId` 只是 scope 提示且当前不缩小范围）。
 */
export interface SketchV2MigrationTransport {
  getReport(iModelKey: string, sessionId: string): Promise<SketchMigrationReportResult>;
  apply(
    iModelKey: string,
    request: SketchV2MigrationApplyRequest,
    sessionId: string,
  ): Promise<SketchMigrationApplyResult>;
  verify(
    iModelKey: string,
    request: SketchV2MigrationVerifyRequest,
    sessionId: string,
  ): Promise<SketchMigrationVerifyResult>;
}

export function createSketchV2MigrationTransport(): SketchV2MigrationTransport {
  return {
    getReport: (iModelKey, sessionId) =>
      LubanFeatureRpcInterface.getClient().getSketchV2MigrationReport(iModelKey, undefined, sessionId),
    apply: (iModelKey, request, sessionId) =>
      LubanFeatureRpcInterface.getClient().applySketchV2Migration(iModelKey, request, sessionId),
    verify: (iModelKey, request, sessionId) =>
      LubanFeatureRpcInterface.getClient().verifySketchV2Migration(iModelKey, request, sessionId),
  };
}

// =============================================================================
// Error localization keys (stable `sketch/*` codes)
// =============================================================================

/**
 * 失败码 → i18n 键。未知/未来码回落到通用键（同时显示原始 code/error，
 * 不隐藏错误）。
 */
export function sketchMigrationErrorKey(code: string): string {
  switch (code) {
    case 'sketch/migration-disabled':
      return 'partStudio.sketchMigration.errors.disabled';
    case 'sketch/not-authorized':
      return 'partStudio.sketchMigration.errors.notAuthorized';
    case 'sketch/lease-required':
      return 'partStudio.sketchMigration.errors.leaseRequired';
    case 'sketch/invalid-request':
      return 'partStudio.sketchMigration.errors.invalidRequest';
    case 'sketch/format-unavailable':
      return 'partStudio.sketchMigration.errors.formatUnavailable';
    case 'sketch/migration-required':
      return 'partStudio.sketchMigration.errors.migrationRequired';
    case 'sketch/base-stale':
      return 'partStudio.sketchMigration.errors.baseStale';
    case 'sketch/invalid-design':
      return 'partStudio.sketchMigration.errors.invalidDesign';
    case 'sketch/internal':
      return 'partStudio.sketchMigration.errors.internal';
    default:
      return 'partStudio.sketchMigration.errors.unknown';
  }
}

/** 构造稳定内部失败（传输异常等），避免 UI 出现第二种错误形状。 */
export function sketchV2MigrationFailureFromError(error: unknown): SketchMigrationFailure {
  return {
    ok: false,
    code: 'sketch/internal',
    error: error instanceof Error ? error.message : String(error),
  };
}

// =============================================================================
// UI state machine
// =============================================================================

export type SketchV2MigrationRequestStatus = 'idle' | 'loading' | 'ready' | 'error';
export type SketchV2MigrationApplyStatus = 'idle' | 'submitting' | 'success' | 'error';
export type SketchV2MigrationVerifyStatus = 'idle' | 'loading' | 'success' | 'error';

export interface SketchV2MigrationUiState {
  readonly reportStatus: SketchV2MigrationRequestStatus;
  readonly applyStatus: SketchV2MigrationApplyStatus;
  readonly verifyStatus: SketchV2MigrationVerifyStatus;
  readonly report?: SketchMigrationReport;
  readonly reportFailure?: SketchMigrationFailure;
  readonly applyResult?: SketchMigrationApplySuccess;
  readonly applyFailure?: SketchMigrationFailure;
  readonly verifyResult?: SketchMigrationVerifySuccess;
  readonly verifyFailure?: SketchMigrationFailure;
  /** 显式人工确认（勾选备份/逐项后果）。 */
  readonly confirmed: boolean;
  /** 提交范围；`recreate-only` 仅显式选择（服务端零写）。 */
  readonly scope: SketchMigrationScope;
  /** true = 当前 reportHash 不得再用于提交，必须重新 dry-run。 */
  readonly reportStale: boolean;
}

export const initialSketchV2MigrationUiState: SketchV2MigrationUiState = {
  reportStatus: 'idle',
  applyStatus: 'idle',
  verifyStatus: 'idle',
  confirmed: false,
  scope: 'mappable',
  reportStale: false,
};

export type SketchV2MigrationUiAction =
  | { readonly type: 'requestReport' }
  | { readonly type: 'reportSuccess'; readonly report: SketchMigrationReport }
  | { readonly type: 'reportFailure'; readonly failure: SketchMigrationFailure }
  | { readonly type: 'setConfirmed'; readonly confirmed: boolean }
  | { readonly type: 'setScope'; readonly scope: SketchMigrationScope }
  | { readonly type: 'applyStart' }
  | { readonly type: 'applySuccess'; readonly result: SketchMigrationApplySuccess }
  | { readonly type: 'applyFailure'; readonly failure: SketchMigrationFailure }
  | { readonly type: 'verifyStart' }
  | { readonly type: 'verifySuccess'; readonly result: SketchMigrationVerifySuccess }
  | { readonly type: 'verifyFailure'; readonly failure: SketchMigrationFailure }
  | { readonly type: 'reset' };

/**
 * 单对话框状态机：
 * - 报告刷新清除全部报告派生状态（确认、提交/校验结果、stale）；
 * - 确认/切换 scope 只在可提交报告上生效（提交中冻结）；
 * - apply 成功 → `reportStale=true`（同一 reportHash 不再可提交，重跑需新 dry-run）；
 * - `sketch/base-stale` → `reportStale=true` 且清空确认（必须手动重新 dry-run）；
 * - 其它 apply 失败保留确认（人工可重试同一 dry-run，绝不自动重试）；
 * - verify 与 apply 解耦（只读动作不改变报告/确认）。
 */
export function sketchV2MigrationUiReducer(
  state: SketchV2MigrationUiState,
  action: SketchV2MigrationUiAction,
): SketchV2MigrationUiState {
  switch (action.type) {
    case 'requestReport':
      if (state.applyStatus === 'submitting') return state;
      return { ...initialSketchV2MigrationUiState, reportStatus: 'loading' };
    case 'reportSuccess':
      return {
        ...initialSketchV2MigrationUiState,
        reportStatus: 'ready',
        report: action.report,
      };
    case 'reportFailure':
      return {
        ...initialSketchV2MigrationUiState,
        reportStatus: 'error',
        reportFailure: action.failure,
      };
    case 'setConfirmed':
      if (state.reportStatus !== 'ready' || state.reportStale) return state;
      if (state.applyStatus === 'submitting') return state;
      return { ...state, confirmed: action.confirmed };
    case 'setScope':
      if (state.reportStatus !== 'ready' || state.applyStatus === 'submitting') return state;
      return { ...state, scope: action.scope };
    case 'applyStart':
      if (
        state.reportStatus !== 'ready'
        || state.report === undefined
        || state.reportStale
        || !state.confirmed
        || state.applyStatus === 'submitting'
        || state.verifyStatus === 'loading'
      ) {
        return state;
      }
      return { ...state, applyStatus: 'submitting', applyFailure: undefined };
    case 'applySuccess':
      return {
        ...state,
        applyStatus: 'success',
        applyResult: action.result,
        applyFailure: undefined,
        confirmed: false,
        reportStale: true,
      };
    case 'applyFailure': {
      const stale = action.failure.code === 'sketch/base-stale';
      return {
        ...state,
        applyStatus: 'error',
        applyFailure: action.failure,
        confirmed: stale ? false : state.confirmed,
        reportStale: stale || state.reportStale,
      };
    }
    case 'verifyStart':
      if (state.report === undefined || state.verifyStatus === 'loading') return state;
      if (state.applyStatus === 'submitting') return state;
      return { ...state, verifyStatus: 'loading', verifyFailure: undefined };
    case 'verifySuccess':
      return { ...state, verifyStatus: 'success', verifyResult: action.result, verifyFailure: undefined };
    case 'verifyFailure':
      return { ...state, verifyStatus: 'error', verifyFailure: action.failure };
    case 'reset':
      return initialSketchV2MigrationUiState;
  }
}

/** 当前 scope 在报告中的候选草图数。 */
export function sketchMigrationScopeCount(
  report: SketchMigrationReport,
  scope: SketchMigrationScope,
): number {
  return scope === 'mappable' ? report.counts.mappable : report.counts.recreateOnly;
}

/** 提交中/校验中（入口防重入与按钮禁用共用）。 */
export function isSketchV2MigrationBusy(state: SketchV2MigrationUiState): boolean {
  return state.applyStatus === 'submitting' || state.verifyStatus === 'loading';
}

/**
 * 是否允许提交 apply：
 * - 可写会话（页面级 canApply）+ ready 报告 + 未 stale + 已显式确认 +
 *   scope 有候选 + mappable 范围要求 `formatReady`；
 * - 非 stale 的 apply 失败后允许人工重试同一 dry-run；成功后必须重新 dry-run。
 */
export function canSubmitSketchV2Migration(
  state: SketchV2MigrationUiState,
  canApply: boolean,
): boolean {
  if (!canApply) return false;
  if (state.reportStatus !== 'ready' || state.report === undefined) return false;
  if (state.reportStale || !state.confirmed) return false;
  if (state.applyStatus === 'submitting' || state.applyStatus === 'success') return false;
  if (state.verifyStatus === 'loading') return false;
  if (sketchMigrationScopeCount(state.report, state.scope) <= 0) return false;
  if (state.scope === 'mappable' && !state.report.formatReady) return false;
  return true;
}
