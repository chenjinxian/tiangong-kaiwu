/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * SketchV2MigrationDialog（C4 Web HITL UI；`VITE_SKETCH_V2_MIGRATION_UI`）：
 * 文档级 v1→v2 草图迁移的**唯一**入口/对话框状态机。
 *
 * 流程：
 * 1. 打开即只读 dry-run（`getSketchV2MigrationReport`）——零写，不自动提交；
 * 2. 展示分类计数（mappable/needs-review/recreate-only/already-v2）/稳定
 *    草图 ID/原因/reportHash；失败按稳定 `sketch/*` 码本地化（原始错误可见）；
 * 3. 用户必须显式勾选备份/后果确认；默认 scope=`mappable`，`recreate-only`
 *    仅显式选择（服务端零写语义原样呈现）；
 * 4. 提交只调 `applySketchV2Migration`，载荷**精确**为
 *    `{ reportHash, confirm: true, scope }`；提交中禁用重复点击/关闭；
 * 5. 逐项呈现 success/needs-review/recreate-only/already-v2/失败；绝不整批
 *    假成功；报告过期（`sketch/base-stale`）→ 提示手动重新 dry-run，不自动
 *    重试；成功后同一 reportHash 不再可提交；
 * 6. 可选「只读校验」调 `verifySketchV2Migration`（同一 reportHash），不生成
 *    output/Region、不迁移、不轮询。
 *
 * 本对话框**不做备份**（CLI 备份 + 回滚是支持路径），不写 legacy v1 DTO，
 * 不发送真实数据迁移；默认构建（env off）不渲染本组件。
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { Button, Checkbox, Dialog, LabeledSelect, Text } from '@itwin/itwinui-react';
import type {
  SketchMigrationApplySuccess,
  SketchMigrationFailure,
  SketchMigrationReport,
  SketchMigrationScope,
  SketchMigrationSketchReport,
  SketchMigrationVerifySuccess,
} from '@luban-cad/shared';
import {
  canSubmitSketchV2Migration,
  createSketchV2MigrationTransport,
  initialSketchV2MigrationUiState,
  isSketchV2MigrationBusy,
  sketchMigrationErrorKey,
  sketchMigrationScopeCount,
  sketchV2MigrationFailureFromError,
  sketchV2MigrationUiReducer,
  type SketchV2MigrationTransport,
} from '../internal/sketch-v2-migration-ui.js';
import './SketchV2MigrationDialog.css';

/** 文档菜单入口 → 对话框的最小启动上下文（页面层提供）。 */
export interface SketchV2MigrationLaunch {
  /** `connection.key`（文档库键）。 */
  readonly iModelKey: string;
  /** 共享编辑会话 ID。 */
  readonly sessionId: string;
  /** 可写会话 ∧ 持写租约；false = 只读预览/校验。 */
  readonly canApply: boolean;
}

export interface SketchV2MigrationDialogProps {
  /** 受控开合（关闭即复位；提交中拒绝关闭）。 */
  readonly isOpen: boolean;
  readonly onClose: () => void;
  /** `connection.key`（文档库键；报告/提交均为文档级）。 */
  readonly iModelKey: string;
  /** 共享编辑会话 ID（apply 必填且须持写租约）。 */
  readonly sessionId: string;
  /** 页面级写门（可写 B 会话 ∧ 持租约）；false = 只读预览/校验。 */
  readonly canApply: boolean;
  /** 测试 seam；缺省走 `LubanFeatureRpcInterface.getClient()`。 */
  readonly transport?: SketchV2MigrationTransport;
}

function classifyKey(sketch: SketchMigrationSketchReport): string {
  return `partStudio.sketchMigration.classification.${sketch.classification}`;
}

function applyStatusKey(status: string): string {
  return `partStudio.sketchMigration.applyStatus.${status}`;
}

function reportResolutionKey(resolution: string): string {
  return `partStudio.sketchMigration.resolution.${resolution}`;
}

function itemKindKey(kind: string): string {
  return `partStudio.sketchMigration.itemKind.${kind}`;
}

function FailureNotice({
  failure,
  testId,
}: {
  readonly failure: SketchMigrationFailure;
  readonly testId: string;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <div className="sketch-v2-migration-dialog__failure" data-testid={testId} data-code={failure.code}>
      <Text color="negative">
        {t(sketchMigrationErrorKey(failure.code), { code: failure.code })}
      </Text>
      <Text isMuted className="sketch-v2-migration-dialog__raw">
        {failure.code}: {failure.error}
      </Text>
      {failure.path !== undefined && (
        <Text isMuted className="sketch-v2-migration-dialog__raw">
          {failure.path}
        </Text>
      )}
      {failure.diagnostics !== undefined && failure.diagnostics.length > 0 && (
        <ul className="sketch-v2-migration-dialog__diagnostics">
          {failure.diagnostics.map((diagnostic) => (
            <li key={diagnostic}>
              <Text isMuted>{diagnostic}</Text>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ReportSketches({
  report,
}: {
  readonly report: SketchMigrationReport;
}): React.JSX.Element {
  const { t } = useTranslation();
  if (report.sketches.length === 0) {
    return <Text isMuted data-testid="sketch-v2-migration-no-sketches">{t('partStudio.sketchMigration.noSketches')}</Text>;
  }
  return (
    <ul className="sketch-v2-migration-dialog__sketches" data-testid="sketch-v2-migration-sketches">
      {report.sketches.map((sketch) => (
        <li
          key={sketch.sketchElementId}
          className="sketch-v2-migration-dialog__sketch"
          data-testid="sketch-v2-migration-sketch"
          data-sketch-id={sketch.sketchElementId}
          data-classification={sketch.classification}
        >
          <div className="sketch-v2-migration-dialog__sketch-head">
            <Text className="sketch-v2-migration-dialog__sketch-id">{sketch.sketchElementId}</Text>
            <Text>{t(classifyKey(sketch))}</Text>
            <Text isMuted>{t(reportResolutionKey(sketch.designResolution))}</Text>
            {sketch.reselectRequired && (
              <Text color="negative">{t('partStudio.sketchMigration.reselectRequired')}</Text>
            )}
            <Text isMuted>
              {t('partStudio.sketchMigration.commitAllowed')}:{' '}
              {sketch.commitAllowed
                ? t('partStudio.sketchMigration.yes')
                : t('partStudio.sketchMigration.no')}
            </Text>
          </div>
          {sketch.reason !== undefined && (
            <Text isMuted className="sketch-v2-migration-dialog__reason">
              {t('partStudio.sketchMigration.reasonLabel')}: <code>{sketch.reason}</code>
            </Text>
          )}
          {sketch.items.length > 0 && (
            <details className="sketch-v2-migration-dialog__items">
              <summary>
                {t('partStudio.sketchMigration.itemsLabel', { count: sketch.items.length })}
              </summary>
              <ul>
                {sketch.items.map((item, index) => (
                  <li
                    key={`${item.itemKind}:${String(item.legacyKey ?? index)}:${item.reason}`}
                    data-testid="sketch-v2-migration-item"
                  >
                    <Text isMuted>
                      {t(itemKindKey(item.itemKind))}
                      {item.legacyKey !== undefined ? ` · ${String(item.legacyKey)}` : ''}
                      {` · ${t(reportResolutionKey(item.resolution))}`}
                      {` · ${t('partStudio.sketchMigration.reasonLabel')}: `}
                      <code>{item.reason}</code>
                      {item.reselectRequired
                        ? ` · ${t('partStudio.sketchMigration.reselectRequired')}`
                        : ''}
                    </Text>
                  </li>
                ))}
              </ul>
            </details>
          )}
        </li>
      ))}
    </ul>
  );
}

function ApplyResultView({
  result,
  reportStale,
}: {
  readonly result: SketchMigrationApplySuccess;
  readonly reportStale: boolean;
}): React.JSX.Element {
  const { t } = useTranslation();
  const migrated = result.sketches.filter((sketch) => sketch.status === 'migrated').length;
  return (
    <div className="sketch-v2-migration-dialog__result" data-testid="sketch-v2-migration-apply-result">
      <Text>{t('partStudio.sketchMigration.applyResultTitle')}</Text>
      {result.scope === 'recreate-only' && (
        <Text color="warning" data-testid="sketch-v2-migration-recreate-only-ack">
          {t('partStudio.sketchMigration.recreateOnlyAck')}
        </Text>
      )}
      {result.alreadyMigrated ? (
        <Text>{t('partStudio.sketchMigration.alreadyMigrated')}</Text>
      ) : result.applied ? (
        <Text data-testid="sketch-v2-migration-applied">
          {t('partStudio.sketchMigration.applied', { count: migrated })}
        </Text>
      ) : (
        <Text data-testid="sketch-v2-migration-no-write">
          {t('partStudio.sketchMigration.appliedFalse')}
        </Text>
      )}
      <Text isMuted>
        {t('partStudio.sketchMigration.migrationId')}: <code>{result.migrationId}</code>
      </Text>
      <Text data-testid="sketch-v2-migration-result-verified">
        {result.verified
          ? t('partStudio.sketchMigration.verified')
          : t('partStudio.sketchMigration.verifiedFalse')}
      </Text>
      <ul className="sketch-v2-migration-dialog__apply-sketches">
        {result.sketches.map((sketch) => (
          <li key={sketch.sketchElementId} data-testid="sketch-v2-migration-apply-sketch">
            <Text>
              {sketch.sketchElementId} · {t(applyStatusKey(sketch.status))}
              {sketch.reason !== undefined ? ` · ${sketch.reason}` : ''}
            </Text>
          </li>
        ))}
      </ul>
      {result.errors.length > 0 && (
        <div className="sketch-v2-migration-dialog__failure" data-testid="sketch-v2-migration-apply-errors">
          <Text color="negative">{t('partStudio.sketchMigration.errorsTitle')}</Text>
          <ul>
            {result.errors.map((error) => (
              <li key={error}>
                <Text isMuted>{error}</Text>
              </li>
            ))}
          </ul>
        </div>
      )}
      {reportStale && (
        <Text isMuted>{t('partStudio.sketchMigration.reportStaleAfterApply')}</Text>
      )}
    </div>
  );
}

function VerifyResultView({
  result,
}: {
  readonly result: SketchMigrationVerifySuccess;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <div className="sketch-v2-migration-dialog__result" data-testid="sketch-v2-migration-verify-result">
      <Text>{t('partStudio.sketchMigration.verifyResultTitle')}</Text>
      <Text data-testid="sketch-v2-migration-verify-verified">
        {result.verified
          ? t('partStudio.sketchMigration.verifyVerified')
          : t('partStudio.sketchMigration.verifyNotVerified')}
      </Text>
      <Text isMuted>
        {t('partStudio.sketchMigration.reportHashLabel')}: <code>{result.reportHash}</code>
      </Text>
      <Text isMuted>
        {t('partStudio.sketchMigration.currentReportHash')}: <code>{result.currentReportHash}</code>
      </Text>
      {result.currentReportHash !== result.reportHash && (
        <Text isMuted>{t('partStudio.sketchMigration.reportHashChanged')}</Text>
      )}
      {result.checks.length > 0 && (
        <div data-testid="sketch-v2-migration-verify-checks">
          <Text>{t('partStudio.sketchMigration.verifyChecks')}</Text>
          <ul>
            {result.checks.map((check) => (
              <li key={check.name} data-testid="sketch-v2-migration-verify-check">
                <Text isMuted>
                  {check.name} ·{' '}
                  {check.ok
                    ? t('partStudio.sketchMigration.checkOk')
                    : t('partStudio.sketchMigration.checkFailed')}
                  {check.detail !== undefined ? ` · ${check.detail}` : ''}
                </Text>
              </li>
            ))}
          </ul>
        </div>
      )}
      {result.sketches.length > 0 && (
        <div data-testid="sketch-v2-migration-verify-sketches">
          <Text>{t('partStudio.sketchMigration.verifySketches')}</Text>
          <ul>
            {result.sketches.map((sketch) => (
              <li key={sketch.sketchElementId}>
                <Text isMuted>
                  {sketch.sketchElementId} · paramsVersion={String(sketch.paramsVersion)} ·{' '}
                  {t('partStudio.sketchMigration.migrationIdMatches')}:{' '}
                  {sketch.migrationIdMatches
                    ? t('partStudio.sketchMigration.yes')
                    : t('partStudio.sketchMigration.no')}
                </Text>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div data-testid="sketch-v2-migration-verify-outputs">
        <Text>{t('partStudio.sketchMigration.verifyOutputs')}</Text>
        {result.outputs.length === 0 ? (
          <Text isMuted>{t('partStudio.sketchMigration.outputsNone')}</Text>
        ) : (
          <ul>
            {result.outputs.map((output) => (
              <li key={output.sketchElementId}>
                <Text isMuted>
                  {output.sketchElementId} · regionCount={String(output.regionCount ?? 0)}
                </Text>
              </li>
            ))}
          </ul>
        )}
      </div>
      {result.errors.length > 0 && (
        <div className="sketch-v2-migration-dialog__failure" data-testid="sketch-v2-migration-verify-errors">
          <Text color="negative">{t('partStudio.sketchMigration.errorsTitle')}</Text>
          <ul>
            {result.errors.map((error) => (
              <li key={error}>
                <Text isMuted>{error}</Text>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

export function SketchV2MigrationDialog({
  isOpen,
  onClose,
  iModelKey,
  sessionId,
  canApply,
  transport: transportProp,
}: SketchV2MigrationDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const transport = React.useMemo(
    () => transportProp ?? createSketchV2MigrationTransport(),
    [transportProp],
  );
  const [state, dispatch] = React.useReducer(
    sketchV2MigrationUiReducer,
    initialSketchV2MigrationUiState,
  );
  // 异步结果序号：关闭/重开/刷新/新操作都会推进，旧响应不得落进新状态。
  const requestSequence = React.useRef(0);
  // 同步防重入：写提交在 React 重渲染前也不得二次发送（双写是安全边界）。
  const applyInFlight = React.useRef(false);

  const loadReport = React.useCallback(async (): Promise<void> => {
    const sequence = ++requestSequence.current;
    dispatch({ type: 'requestReport' });
    try {
      const result = await transport.getReport(iModelKey, sessionId);
      if (sequence !== requestSequence.current) return;
      if (result.ok) dispatch({ type: 'reportSuccess', report: result.report });
      else dispatch({ type: 'reportFailure', failure: result });
    } catch (error) {
      if (sequence !== requestSequence.current) return;
      dispatch({ type: 'reportFailure', failure: sketchV2MigrationFailureFromError(error) });
    }
  }, [transport, iModelKey, sessionId]);

  React.useEffect(() => {
    if (!isOpen) {
      requestSequence.current += 1;
      dispatch({ type: 'reset' });
      return;
    }
    void loadReport();
    return () => {
      requestSequence.current += 1;
    };
  }, [isOpen, loadReport]);

  const applying = state.applyStatus === 'submitting';
  const busy = isSketchV2MigrationBusy(state);
  const scopeCount = state.report
    ? sketchMigrationScopeCount(state.report, state.scope)
    : 0;
  const canSubmit = canSubmitSketchV2Migration(state, canApply);

  const handleClose = React.useCallback((): void => {
    // 写提交在途时拒绝关闭（避免「取消」后仍落库的错觉）；校验/报告可关。
    if (applying) return;
    onClose();
  }, [applying, onClose]);

  const handleApply = React.useCallback(async (): Promise<void> => {
    if (applyInFlight.current) return;
    if (state.report === undefined) return;
    if (!canSubmitSketchV2Migration(state, canApply)) return;
    applyInFlight.current = true;
    const sequence = ++requestSequence.current;
    dispatch({ type: 'applyStart' });
    try {
      const result = await transport.apply(
        iModelKey,
        {
          reportHash: state.report.reportHash,
          confirm: true,
          scope: state.scope,
        },
        sessionId,
      );
      if (sequence !== requestSequence.current) return;
      if (result.ok) dispatch({ type: 'applySuccess', result });
      else dispatch({ type: 'applyFailure', failure: result });
    } catch (error) {
      if (sequence !== requestSequence.current) return;
      dispatch({ type: 'applyFailure', failure: sketchV2MigrationFailureFromError(error) });
    } finally {
      applyInFlight.current = false;
    }
  }, [state, canApply, transport, iModelKey, sessionId]);

  const handleVerify = React.useCallback(async (): Promise<void> => {
    if (state.report === undefined) return;
    if (state.verifyStatus === 'loading' || applying) return;
    const sequence = ++requestSequence.current;
    dispatch({ type: 'verifyStart' });
    try {
      const result = await transport.verify(
        iModelKey,
        { reportHash: state.report.reportHash },
        sessionId,
      );
      if (sequence !== requestSequence.current) return;
      if (result.ok) dispatch({ type: 'verifySuccess', result });
      else dispatch({ type: 'verifyFailure', failure: result });
    } catch (error) {
      if (sequence !== requestSequence.current) return;
      dispatch({ type: 'verifyFailure', failure: sketchV2MigrationFailureFromError(error) });
    }
  }, [state.report, state.verifyStatus, applying, transport, iModelKey, sessionId]);

  const scopeOptions = React.useMemo(
    () => [
      {
        value: 'mappable',
        label: t('partStudio.sketchMigration.scopeMappable', {
          count: state.report?.counts.mappable ?? 0,
        }),
      },
      {
        value: 'recreate-only',
        label: t('partStudio.sketchMigration.scopeRecreateOnly', {
          count: state.report?.counts.recreateOnly ?? 0,
        }),
      },
    ],
    [t, state.report],
  );

  const reportLoading = state.reportStatus === 'idle' || state.reportStatus === 'loading';

  return (
    <Dialog
      isOpen={isOpen}
      onClose={handleClose}
      portal
      isDismissible={!applying}
      setFocus
    >
      <Dialog.Backdrop />
      <Dialog.Main
        styleType="default"
        title={t('partStudio.sketchMigration.title')}
        aria-label={t('partStudio.sketchMigration.title')}
        className="sketch-v2-migration-dialog"
      >
        <Dialog.TitleBar titleText={t('partStudio.sketchMigration.title')} />
        <Dialog.Content>
          <div className="sketch-v2-migration-dialog__body">
            <Text isMuted>{t('partStudio.sketchMigration.description')}</Text>
            <Text color="warning" data-testid="sketch-v2-migration-backup-warning">
              {t('partStudio.sketchMigration.backupWarning')}
            </Text>

            {reportLoading && (
              <Text data-testid="sketch-v2-migration-loading">
                {t('partStudio.sketchMigration.loading')}
              </Text>
            )}

            {state.reportStatus === 'error' && state.reportFailure !== undefined && (
              <div data-testid="sketch-v2-migration-report-error">
                <Text color="negative">{t('partStudio.sketchMigration.loadFailed')}</Text>
                <FailureNotice
                  failure={state.reportFailure}
                  testId="sketch-v2-migration-report-failure"
                />
              </div>
            )}

            {state.report !== undefined && (
              <div data-testid="sketch-v2-migration-report">
                <Text>{t('partStudio.sketchMigration.reportTitle')}</Text>
                <Text isMuted>
                  {t('partStudio.sketchMigration.documentStatus', {
                    status: state.report.documentStatus,
                  })}
                </Text>
                {!state.report.formatReady && (
                  <Text color="negative" data-testid="sketch-v2-migration-format-blocked">
                    {t('partStudio.sketchMigration.formatBlocked')}
                  </Text>
                )}
                <dl className="sketch-v2-migration-dialog__counts" data-testid="sketch-v2-migration-counts">
                  {(
                    [
                      ['total', state.report.counts.total],
                      ['mappable', state.report.counts.mappable],
                      ['needsReview', state.report.counts.needsReview],
                      ['recreateOnly', state.report.counts.recreateOnly],
                      ['alreadyV2', state.report.counts.alreadyV2],
                    ] as const
                  ).map(([key, value]) => (
                    <div key={key} className="sketch-v2-migration-dialog__count">
                      <dt>{t(`partStudio.sketchMigration.counts.${key}`)}</dt>
                      <dd data-testid={`sketch-v2-migration-count-${key}`}>{value}</dd>
                    </div>
                  ))}
                </dl>
                <Text isMuted className="sketch-v2-migration-dialog__hash" data-testid="sketch-v2-migration-report-hash">
                  {t('partStudio.sketchMigration.reportHashLabel')}: <code>{state.report.reportHash}</code>
                </Text>
                {state.report.issues.length > 0 && (
                  <div data-testid="sketch-v2-migration-issues">
                    <Text>{t('partStudio.sketchMigration.issuesTitle')}</Text>
                    <ul>
                      {state.report.issues.map((issue) => (
                        <li key={`${issue.code}:${issue.sketchElementId ?? ''}:${issue.message}`}>
                          <Text isMuted>
                            {issue.code}: {issue.message}
                            {issue.count !== undefined ? ` (${issue.count})` : ''}
                          </Text>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                <Text>{t('partStudio.sketchMigration.sketchesTitle')}</Text>
                <ReportSketches report={state.report} />
              </div>
            )}

            {state.report !== undefined && (
              <div className="sketch-v2-migration-dialog__confirm" data-testid="sketch-v2-migration-confirm">
                <LabeledSelect
                  native
                  label={t('partStudio.sketchMigration.scopeLabel')}
                  value={state.scope}
                  options={scopeOptions}
                  disabled={applying || state.reportStale}
                  onChange={(value) => {
                    if (value === 'mappable' || value === 'recreate-only') {
                      dispatch({ type: 'setScope', scope: value });
                    }
                  }}
                />
                <Text isMuted>
                  {state.scope === 'mappable'
                    ? t('partStudio.sketchMigration.scopeMappableHint')
                    : t('partStudio.sketchMigration.scopeRecreateOnlyHint')}
                </Text>
                <Checkbox
                  label={t('partStudio.sketchMigration.confirmLabel')}
                  checked={state.confirmed}
                  disabled={applying || state.reportStale}
                  onChange={(event) =>
                    dispatch({ type: 'setConfirmed', confirmed: event.target.checked })
                  }
                  data-testid="sketch-v2-migration-confirm-checkbox"
                />
                {!canApply && (
                  <Text color="negative" data-testid="sketch-v2-migration-readonly-hint">
                    {t('partStudio.sketchMigration.readOnlyHint')}
                  </Text>
                )}
                {canApply && scopeCount === 0 && (
                  <Text data-testid="sketch-v2-migration-no-candidates">
                    {t('partStudio.sketchMigration.noCandidates')}
                  </Text>
                )}
                {state.reportStale && (
                  <Text color="negative" data-testid="sketch-v2-migration-stale-hint">
                    {t('partStudio.sketchMigration.staleReport')}
                  </Text>
                )}
              </div>
            )}

            {state.applyStatus === 'error' && state.applyFailure !== undefined && (
              <div data-testid="sketch-v2-migration-apply-error">
                <Text color="negative">{t('partStudio.sketchMigration.applyFailed')}</Text>
                <FailureNotice
                  failure={state.applyFailure}
                  testId="sketch-v2-migration-apply-failure"
                />
                {state.reportStale && (
                  <Text color="negative" data-testid="sketch-v2-migration-apply-stale">
                    {t('partStudio.sketchMigration.staleReport')}
                  </Text>
                )}
              </div>
            )}

            {state.applyStatus === 'success' && state.applyResult !== undefined && (
              <ApplyResultView result={state.applyResult} reportStale={state.reportStale} />
            )}

            {state.verifyStatus === 'error' && state.verifyFailure !== undefined && (
              <div data-testid="sketch-v2-migration-verify-error">
                <Text color="negative">{t('partStudio.sketchMigration.verifyFailed')}</Text>
                <FailureNotice
                  failure={state.verifyFailure}
                  testId="sketch-v2-migration-verify-failure"
                />
              </div>
            )}

            {state.verifyStatus === 'success' && state.verifyResult !== undefined && (
              <VerifyResultView result={state.verifyResult} />
            )}
          </div>
        </Dialog.Content>
        <Dialog.ButtonBar>
          <Button
            styleType="high-visibility"
            disabled={!canSubmit}
            aria-busy={applying}
            onClick={() => void handleApply()}
            data-testid="sketch-v2-migration-apply"
          >
            {applying
              ? t('partStudio.sketchMigration.applying')
              : state.scope === 'mappable'
                ? t('partStudio.sketchMigration.applyMappable')
                : t('partStudio.sketchMigration.applyRecreateOnly')}
          </Button>
          <Button
            styleType="default"
            disabled={state.report === undefined || busy}
            onClick={() => void handleVerify()}
            data-testid="sketch-v2-migration-verify"
          >
            {state.verifyStatus === 'loading'
              ? t('partStudio.sketchMigration.verifying')
              : t('partStudio.sketchMigration.verify')}
          </Button>
          <Button
            styleType="default"
            disabled={busy || reportLoading}
            onClick={() => void loadReport()}
            data-testid="sketch-v2-migration-refresh"
          >
            {t('partStudio.sketchMigration.retry')}
          </Button>
          <Button
            styleType="default"
            disabled={applying}
            onClick={handleClose}
            data-testid="sketch-v2-migration-close"
          >
            {t('partStudio.sketchMigration.close')}
          </Button>
        </Dialog.ButtonBar>
      </Dialog.Main>
    </Dialog>
  );
}
