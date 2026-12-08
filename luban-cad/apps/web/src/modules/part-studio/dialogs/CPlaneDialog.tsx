/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * CPlaneDialog（ADR-0006 切片 B1，shared 1.29）——按 2026-11-05 live Onshape 证据
 * （onshape-parity-data/ui-evidence/cplane-dialog-20261105）实现 Plane 对话框：
 *   图元（参考基准面芯片 + ×）、偏移（复选）、偏移距离、反转法线（复选）。
 * live 的「偏移」下拉多模式/表达式入口/「成品」按钮未采集，本切片不做；不静默伪造。
 *
 * 2026-11-15（dialog-audit group-d §2）：图元收进 Onshape query field 两态外壳
 *（空 26px 浅蓝 / 已选 42px 白底；字段内 12px「图元」标签 + 右侧装饰时钟）；
 * 偏移/偏移距离改 live 值行皮肤（标签左/值右 + 下划线 + mm + 禁用计算器）；
 * 类型行保留（产品扩展：平面点=世界原点子集）并加 title；底栏滑杆诚实禁用。
 * 载荷 / 默认值 / 校验 / 反转法线 / 预览 / 高级定义只读守卫均不变。
 *
 * 提交走 FeatureService 的 cPlane 特征（insertFeature / updateParams）；平面三向量不在后端
 * 计算——前端 internal/cplane.ts 在草图插入时派生快照（含 sourceFeatureId）。
 */
import * as React from 'react';
import { IModelApp, NotifyMessageDetails, OutputMessagePriority } from '@itwin/core-frontend';
import { useTranslation } from 'react-i18next';
import { DialogHeaderButtons } from './DialogHeaderButtons.js';
import type { CPlaneParams, FeatureOp, FeatureOpResult } from '@luban-cad/shared';
import { CPLANE_REFERENCES, isCPlaneReference } from '../internal/cplane.js';
import type { CPlaneReference } from '../internal/cplane.js';
import { useDialogCommandHandler } from '../internal/dialog-commands.js';
import { readFeatureParamsV2 } from '../internal/rpc-v2-readsurface.js';
import {
  currentRpcV2WriteMode,
  evaluateRpcV2CreateGate,
  evaluateRpcV2EditGate,
  formatRpcV2WriteIssue,
  planRpcV2CreateWrite,
  planRpcV2Write,
} from '../internal/rpc-v2-write-gate.js';
import { V2CreateDeclarationHint, V2WriteDeclarationHint } from './V2WriteDeclarationHint.js';

export interface CPlaneDialogProps {
  featureName: string;
  /** edit 模式：已落库 feature id（提交走 updateParams，否则 insertFeature）。 */
  featureId?: string;
  /** edit 模式：既有 cPlane 参数回显。 */
  initialParams?: unknown;
  /** R1-FIX：树行 params 代际声明/非法身份（v2 → 编辑门禁写）。 */
  paramsVersion?: 1 | 2;
  paramsDigest?: string;
  paramsIdentityError?: string;
  /** R2-WEB-WRITE：树行 v2 持久身份（enforce 下 v2 写的前置）。 */
  featureInstanceId?: string;
  refVersion?: 2;
  applyOp?: (op: FeatureOp) => Promise<FeatureOpResult>;
  canEdit?: boolean;
  onConfirm?: () => void;
  onCancel?: () => void;
}

function readInitialParams(value: unknown): Partial<CPlaneParams> {
  if (typeof value !== 'object' || value === null) return {};
  const p = value as Record<string, unknown>;
  const origin = typeof p.origin === 'object' && p.origin !== null
    ? p.origin as Record<string, unknown>
    : undefined;
  const finiteOrigin = origin !== undefined
    && typeof origin.x === 'number' && Number.isFinite(origin.x)
    && typeof origin.y === 'number' && Number.isFinite(origin.y)
    && typeof origin.z === 'number' && Number.isFinite(origin.z)
    ? { x: origin.x, y: origin.y, z: origin.z }
    : undefined;
  return {
    reference: isCPlaneReference(p.reference) ? p.reference : undefined,
    offsetMm: typeof p.offsetMm === 'number' && Number.isFinite(p.offsetMm) ? p.offsetMm : undefined,
    origin: finiteOrigin,
    flipNormal: p.flipNormal === true,
  };
}

/**
 * 2026-11-15 P0：落库 cPlane 的高级定义（ADR-0013：LINE_ANGLE / LINE_POINT /
 * THREE_POINT）本对话框不支持编辑。检测到这些键后整体切只读——绝不能把
 * `{reference, offsetMm?, origin?, flipNormal?}` 这样的降级载荷提交回去。
 */
type AdvancedCPlaneDefinition = 'lineAngle' | 'linePoint' | 'threePoint';

function readAdvancedCPlaneDefinition(value: unknown): AdvancedCPlaneDefinition | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const p = value as Record<string, unknown>;
  if (Array.isArray(p.threePoints) && p.threePoints.length > 0) return 'threePoint';
  if (typeof p.line !== 'object' || p.line === null) return undefined;
  // 与 internal/cplane.ts 的派生优先级一致：point 先于 angleDeg（同存本身非法，
  // 但仍按高级定义只读处理，不猜用户意图）。
  if (p.point !== undefined) return 'linePoint';
  if (p.angleDeg !== undefined) return 'lineAngle';
  return undefined;
}

function numberText(value: number): string {
  return Number.isFinite(value) ? String(Number(value.toFixed(4))) : '';
}

export function CPlaneDialog({
  featureName, featureId, initialParams, paramsVersion, paramsDigest, paramsIdentityError,
  featureInstanceId, refVersion,
  applyOp, canEdit = true, onConfirm, onCancel,
}: CPlaneDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const initial = React.useMemo(() => readInitialParams(initialParams), [initialParams]);
  const editMode = featureId !== undefined;
  // R1-FIX：树行 params 代际 v2/非法身份 → web 不做 v2 编辑（禁提交；
  // 非法身份给稳定 code/path）。cPlane 的 params 无面/边 v2 字段，但行级
  // 声明仍是写门禁的一部分。
  const paramsV2 = React.useMemo(
    () => readFeatureParamsV2('cPlane', initialParams, 'params'),
    [initialParams],
  );
  // R2-WEB-WRITE：三态开关（off=旧禁写；shadow=校验/预览不写；enforce=v2 写）。
  const v2Gate = React.useMemo(
    () => evaluateRpcV2EditGate({
      mode: currentRpcV2WriteMode(),
      editMode,
      paramsVersion,
      paramsDigest,
      paramsIdentityError,
      featureInstanceId,
      refVersion,
      paramsV2,
      payloadSafe: true,
    }),
    [editMode, paramsVersion, paramsDigest, paramsIdentityError, featureInstanceId, refVersion, paramsV2],
  );
  const v2EditBlocked = v2Gate.kind === 'blocked';
  const v2EditIssue = v2Gate.kind === 'blocked' ? v2Gate.issue : undefined;
  // R2-WEB-WRITE-CREATE：cPlane 未列入后端 v2 insertFeature allowlist →
  // shadow/enforce 下创建 fail-closed（off 的 v1 创建逐字不变）。
  const createGate = React.useMemo(
    () => (editMode
      ? undefined
      : evaluateRpcV2CreateGate({ mode: currentRpcV2WriteMode(), featureType: 'cPlane' })),
    [editMode],
  );
  const createBlocked = createGate?.kind === 'blocked';
  const createIssue = createGate?.kind === 'blocked' ? createGate.issue : undefined;
  // 高级定义（线角度/线点/三点）：本对话框只支持基准面偏移与世界原点编辑，
  // 打开即只读并给出「删除后重建」的诚实提示，✓ 禁用且 confirm 提前返回。
  const advancedDefinition = React.useMemo(
    () => readAdvancedCPlaneDefinition(initialParams),
    [initialParams],
  );
  const advancedReadOnly = advancedDefinition !== undefined;
  const [reference, setReference] = React.useState<CPlaneReference | undefined>(() => initial.reference);
  const [menuOpen, setMenuOpen] = React.useState(false);
  const [offsetEnabled, setOffsetEnabled] = React.useState(initial.offsetMm !== undefined);
  const [offset, setOffset] = React.useState(() => numberText(initial.offsetMm ?? 0));
  // v1.31：平面点（世界参考法线 + 世界原点）；旧 offset 形态默认 reference 模式。
  const [planeMode, setPlaneMode] = React.useState<'reference' | 'point'>(
    initial.origin !== undefined ? 'point' : 'reference',
  );
  const [originX, setOriginX] = React.useState(() => numberText(initial.origin?.x ?? 0));
  const [originY, setOriginY] = React.useState(() => numberText(initial.origin?.y ?? 0));
  const [originZ, setOriginZ] = React.useState(() => numberText(initial.origin?.z ?? 0));
  const [flipNormal, setFlipNormal] = React.useState(initial.flipNormal === true);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | undefined>(undefined);

  const offsetMm = Number(offset);
  const offsetValid = planeMode !== 'reference' || !offsetEnabled
    || (offset.trim() !== '' && Number.isFinite(offsetMm));
  const originNumbers = [Number(originX), Number(originY), Number(originZ)];
  const originValid = planeMode !== 'point'
    || ([originX, originY, originZ].every((text) => text.trim() !== '') && originNumbers.every(Number.isFinite));
  const submitDisabled = advancedReadOnly || v2EditBlocked || createBlocked || !canEdit || busy || !applyOp
    || reference === undefined || !offsetValid || !originValid;

  const confirm = async (): Promise<void> => {
    // R2-WEB-WRITE-CREATE：创建门 blocked → 稳定诊断、零 applyOp（命令出口兜底）。
    if (createBlocked) {
      setError(createIssue === undefined
        ? t('partStudio.rpcV2.createBlocked')
        : formatRpcV2WriteIssue(createIssue));
      return;
    }
    // 高级定义不可在此编辑：显式提前返回，杜绝降级参数集覆盖落库定义。
    if (advancedReadOnly || submitDisabled || reference === undefined || !applyOp) return;
    // shadow：允许校验/预览，但提交必须是显式 no-op（零 applyOp / 零写入）。
    if (v2Gate.kind === 'v2-shadow') {
      setError(t('partStudio.rpcV2.shadowNoWrite'));
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const params: CPlaneParams = planeMode === 'point'
        ? {
            reference,
            origin: { x: originNumbers[0]!, y: originNumbers[1]!, z: originNumbers[2]! },
            ...(flipNormal ? { flipNormal: true } : {}),
          }
        : {
            reference,
            ...(offsetEnabled ? { offsetMm } : {}),
            ...(flipNormal ? { flipNormal: true } : {}),
          };
      // 写声明唯一构造口径：enforce 对新载荷重算 canonical digest；legacy v1
      // 逐字不变；shadow 已在上方 no-op。
      const writePlan = featureId !== undefined
        ? planRpcV2Write(v2Gate, params, { paramsVersion, paramsDigest }, 'cPlane')
        : createGate !== undefined
          ? planRpcV2CreateWrite(createGate, params, 'cPlane')
          : undefined;
      if (writePlan?.kind === 'no-write') {
        setError(formatRpcV2WriteIssue(writePlan.issue));
        return;
      }
      const result = await applyOp(featureId !== undefined
        ? {
            kind: 'updateParams',
            featureId,
            params,
            ...(writePlan?.kind === 'legacy' || writePlan?.kind === 'v2' ? writePlan.declaration : {}),
          }
        : {
            kind: 'insertFeature',
            featureType: 'cPlane',
            params,
            ...(writePlan?.kind === 'legacy' || writePlan?.kind === 'v2' ? writePlan.declaration : {}),
          });
      if (!result.ok) {
        setError(result.error ?? t('partStudio.cPlaneDialog.submitFailed'));
        return;
      }
      IModelApp.notifications.outputMessage(
        new NotifyMessageDetails(
          OutputMessagePriority.Success,
          t(featureId !== undefined ? 'partStudio.cPlaneDialog.updateSuccess' : 'partStudio.cPlaneDialog.submitSuccess', { name: featureName }),
        ),
      );
      onConfirm?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  // 2026-11-13：画布右键菜单前置「确认 / 取消」→ 与本对话框 ✓/✗ 同源命令。
  useDialogCommandHandler({ onConfirm: () => void confirm(), onCancel: () => onCancel?.(), confirmLabel: featureName });

  return (
    <div
      role="dialog"
      aria-modal={false}
      aria-label={featureName}
      aria-busy={busy || undefined}
      data-testid="part-studio-cplane-dialog"
      data-feature="cplane"
      className="part-studio-feature-dialog"
    >
      <header className="part-studio-feature-dialog__header">
        <h2 className="part-studio-feature-dialog__title">{featureName}</h2>
        <DialogHeaderButtons disabled={submitDisabled} onConfirm={() => void confirm()} onCancel={() => onCancel?.()} />
      </header>
      <div className="part-studio-feature-dialog__body">
        {error && (
          <p role="alert" className="part-studio-feature-dialog__alert" data-testid="part-studio-cplane-dialog-error">
            {error}
          </p>
        )}
        {v2EditBlocked && (
          <p
            role={v2EditIssue === undefined && paramsIdentityError === undefined ? 'note' : 'alert'}
            className="part-studio-feature-dialog__hint"
            data-testid="part-studio-cplane-v2-edit-hint"
            data-v2-error={v2EditIssue?.code}
            data-v2-identity-error={paramsIdentityError}
          >
            {paramsIdentityError ?? (v2EditIssue === undefined
              ? t('partStudio.rpcV2.editBlocked')
              : formatRpcV2WriteIssue(v2EditIssue))}
          </p>
        )}
        <V2WriteDeclarationHint gate={v2Gate} testId="part-studio-cplane-v2-write-hint" />
        <V2CreateDeclarationHint gate={createGate} testId="part-studio-cplane-v2-create-hint" />
        {!canEdit && (
          <p className="part-studio-feature-dialog__hint" data-testid="part-studio-cplane-readonly-hint">
            {t('partStudio.cPlaneDialog.readonlyHint')}
          </p>
        )}

        {/* 高级定义只读态：不渲染任何看似可编辑的基准面/偏移/原点控件。 */}
        {advancedReadOnly && (
          <React.Fragment>
            <section
              className="part-studio-feature-dialog__distance part-studio-cplane__mode"
              data-testid="part-studio-cplane-advanced-definition"
            >
              <span className="part-studio-feature-dialog__distance-label">
                {t('partStudio.cPlaneDialog.advancedDefinition')}
              </span>
              <span className="part-studio-feature-dialog__static-value">
                {t(`partStudio.cPlaneDialog.advancedDefinitions.${advancedDefinition}`)}
              </span>
            </section>
            <p
              role="note"
              className="part-studio-feature-dialog__hint"
              data-testid="part-studio-cplane-advanced-readonly-hint"
            >
              {t('partStudio.cPlaneDialog.advancedReadonlyHint', {
                definition: t(`partStudio.cPlaneDialog.advancedDefinitions.${advancedDefinition}`),
              })}
            </p>
          </React.Fragment>
        )}

        {!advancedReadOnly && (
        <React.Fragment>
        {/* v1.31：平面点模式（Onshape「平面点」的 B2a 子集：世界参考法线 + 世界原点）。
            live 无独立类型行（参考类型由图元推断，且参考类型列表未能采集）；本行是
            产品扩展，title 说明「平面点」映射到世界原点子集。 */}
        <section
          className="part-studio-feature-dialog__distance part-studio-cplane__mode"
          data-testid="cplane-mode-row"
          title={t('partStudio.cPlaneDialog.modeRowTitle')}
        >
          <label className="part-studio-feature-dialog__distance-label" htmlFor="cplane-mode">
            {t('partStudio.cPlaneDialog.mode')}
          </label>
          <select
            id="cplane-mode"
            data-testid="cplane-mode"
            aria-label={t('partStudio.cPlaneDialog.mode')}
            className="part-studio-feature-dialog__select"
            value={planeMode}
            disabled={!canEdit}
            onChange={(event) => setPlaneMode(event.target.value === 'point' ? 'point' : 'reference')}
          >
            <option value="reference">{t('partStudio.cPlaneDialog.modeReference')}</option>
            <option value="point">{t('partStudio.cPlaneDialog.modePoint')}</option>
          </select>
        </section>

        {/* Onshape live：图元是 query field 两态外壳（空 26px 浅蓝 / 已选 42px 白底，
            字段内 12px 标签 + 13.3333px 值行 + ×），右外置装饰时钟；偏移是整行
            下拉；偏移距离是数值行（右对齐 + mm + 禁用计算器）。 */}
        <section className="part-studio-feature-dialog__entities">
          <div className="part-studio-cplane__reference-row">
            <div
              className={`part-studio-feature-dialog__profile-field part-studio-cplane__reference-field${reference === undefined ? ' is-empty' : ' is-selected'}`}
              data-testid="cplane-reference-field"
              title={t('partStudio.cPlaneDialog.onlyDatumHint')}
            >
              <span id="cplane-reference-label" className="part-studio-feature-dialog__query-label">
                {t('partStudio.cPlaneDialog.reference')}
              </span>
              <span className="part-studio-cplane__reference-value">
                <button
                  type="button"
                  aria-labelledby="cplane-reference-label"
                  aria-haspopup="listbox"
                  aria-expanded={menuOpen}
                  data-testid="cplane-reference-chip"
                  disabled={!canEdit}
                  className="part-studio-cplane__reference-trigger"
                  onClick={() => setMenuOpen((open) => !open)}
                >
                  {reference === undefined
                    ? (
                      <span className="part-studio-feature-dialog__profile-empty">
                        {t('partStudio.cPlaneDialog.referencePlaceholder')}
                      </span>
                    )
                    : (
                      <span className="part-studio-cplane__reference-chip-text">
                        {t(`partStudio.cPlaneDialog.planes.${reference}`)}
                      </span>
                    )}
                </button>
                {reference !== undefined && canEdit && (
                  <button
                    type="button"
                    aria-label={t('partStudio.cPlaneDialog.clearReference')}
                    data-testid="cplane-reference-clear"
                    className="part-studio-cplane__reference-clear"
                    onClick={() => {
                      setReference(undefined);
                      setMenuOpen(false);
                    }}
                  >
                    ×
                  </button>
                )}
              </span>
            </div>
            <span
              className="part-studio-cplane__clock"
              data-testid="cplane-reference-clock"
              aria-hidden="true"
            >
              <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                <circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" strokeWidth="1.2" />
                <path d="M8 4.5V8l2.5 1.5" fill="none" stroke="currentColor" strokeWidth="1.2" />
              </svg>
            </span>
          </div>
          {menuOpen && canEdit && (
            <ul
              role="listbox"
              aria-label={t('partStudio.cPlaneDialog.reference')}
              data-testid="cplane-reference-menu"
              className="part-studio-cplane__menu"
            >
              {CPLANE_REFERENCES.map((candidate) => (
                <li key={candidate} role="none">
                  <button
                    type="button"
                    role="option"
                    aria-selected={candidate === reference}
                    data-testid={`cplane-reference-${candidate}`}
                    className="part-studio-cplane__menu-option"
                    onClick={() => {
                      setReference(candidate);
                      setMenuOpen(false);
                    }}
                  >
                    {t(`partStudio.cPlaneDialog.planes.${candidate}`)}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* 审计 D2（2026-11-16）：图元菜单只有三基准面，live 的面/边/点参考
            未实现——常驻诚实提示（字段 title 同文案）。 */}
        <p
          role="note"
          className="part-studio-feature-dialog__hint"
          data-testid="part-studio-cplane-only-datum-hint"
        >
          {t('partStudio.cPlaneDialog.onlyDatumHint')}
        </p>

        {planeMode === 'reference' && (
          <section className="part-studio-feature-dialog__distance part-studio-cplane__offset-row">
            <label className="part-studio-feature-dialog__distance-label" htmlFor="cplane-offset-mode">
              {t('partStudio.cPlaneDialog.offset')}
            </label>
            <select
              id="cplane-offset-mode"
              data-testid="cplane-offset"
              aria-label={t('partStudio.cPlaneDialog.offset')}
              className="part-studio-feature-dialog__select"
              value={offsetEnabled ? 'offset' : 'none'}
              disabled={!canEdit}
              onChange={(event) => setOffsetEnabled(event.target.value === 'offset')}
            >
              <option value="none">{t('partStudio.cPlaneDialog.offsetNone')}</option>
              <option value="offset">{t('partStudio.cPlaneDialog.offset')}</option>
            </select>
          </section>
        )}

        {planeMode === 'reference' && offsetEnabled && (
          <section className="part-studio-feature-dialog__distance part-studio-cplane__distance-row">
            <label className="part-studio-feature-dialog__distance-label" htmlFor="cplane-offset-distance">
              {t('partStudio.cPlaneDialog.offsetDistance')}
            </label>
            <input
              id="cplane-offset-distance"
              data-testid="cplane-offset-distance"
              aria-label={t('partStudio.cPlaneDialog.offsetDistance')}
              className="part-studio-feature-dialog__input"
              inputMode="decimal"
              value={offset}
              disabled={!canEdit}
              onChange={(event) => setOffset(event.target.value)}
            />
            <span className="part-studio-feature-dialog__value-unit">mm</span>
            <button
              type="button"
              className="part-studio-feature-dialog__calculator"
              data-testid="cplane-offset-calculator"
              aria-label={t('partStudio.featureDialog.calculatorLabel')}
              disabled
              title={t('partStudio.featureDialog.notImplemented')}
            >
              <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                <rect x="2.5" y="1.5" width="11" height="13" rx="1.5" fill="none" stroke="currentColor" />
                <rect x="4.5" y="3.5" width="7" height="3" fill="none" stroke="currentColor" />
                <circle cx="5.4" cy="9.4" r="0.8" fill="currentColor" />
                <circle cx="8" cy="9.4" r="0.8" fill="currentColor" />
                <circle cx="10.6" cy="9.4" r="0.8" fill="currentColor" />
                <circle cx="5.4" cy="12" r="0.8" fill="currentColor" />
                <circle cx="8" cy="12" r="0.8" fill="currentColor" />
                <circle cx="10.6" cy="12" r="0.8" fill="currentColor" />
              </svg>
            </button>
          </section>
        )}

        {planeMode === 'point' && (
          <React.Fragment>
            {/* 审计 C3（2026-11-16）：原点 X/Y/Z 数值行补禁用计算器（与偏移距离行同壳）。 */}
            {(['x', 'y', 'z'] as const).map((axis) => {
              const value = axis === 'x' ? originX : axis === 'y' ? originY : originZ;
              const setValue = axis === 'x' ? setOriginX : axis === 'y' ? setOriginY : setOriginZ;
              return (
                <section key={axis} className="part-studio-feature-dialog__distance">
                  <label className="part-studio-feature-dialog__distance-label" htmlFor={`cplane-origin-${axis}`}>
                    {t('partStudio.cPlaneDialog.origin')} {axis.toUpperCase()}
                  </label>
                  <input
                    id={`cplane-origin-${axis}`}
                    data-testid={`cplane-origin-${axis}`}
                    aria-label={`${t('partStudio.cPlaneDialog.origin')} ${axis.toUpperCase()}`}
                    className="part-studio-feature-dialog__input"
                    inputMode="decimal"
                    value={value}
                    disabled={!canEdit}
                    onChange={(event) => setValue(event.target.value)}
                  />
                  <button
                    type="button"
                    className="part-studio-feature-dialog__calculator"
                    data-testid={`cplane-origin-${axis}-calculator`}
                    aria-label={t('partStudio.featureDialog.calculatorLabel')}
                    disabled
                    title={t('partStudio.featureDialog.notImplemented')}
                  >
                    <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
                      <rect x="2.5" y="1.5" width="11" height="13" rx="1.5" fill="none" stroke="currentColor" />
                      <rect x="4.5" y="3.5" width="7" height="3" fill="none" stroke="currentColor" />
                      <circle cx="5.4" cy="9.4" r="0.8" fill="currentColor" />
                      <circle cx="8" cy="9.4" r="0.8" fill="currentColor" />
                      <circle cx="10.6" cy="9.4" r="0.8" fill="currentColor" />
                      <circle cx="5.4" cy="12" r="0.8" fill="currentColor" />
                      <circle cx="8" cy="12" r="0.8" fill="currentColor" />
                      <circle cx="10.6" cy="12" r="0.8" fill="currentColor" />
                    </svg>
                  </button>
                </section>
              );
            })}
          </React.Fragment>
        )}

        <label className="part-studio-feature-dialog__checkbox">
          <input
            type="checkbox"
            data-testid="cplane-flip-normal"
            checked={flipNormal}
            disabled={!canEdit}
            onChange={(event) => setFlipNormal(event.target.checked)}
          />
          {t('partStudio.cPlaneDialog.flipNormal')}
        </label>
        </React.Fragment>
        )}
      </div>
      <footer className="part-studio-feature-dialog__footer">
        <div className="part-studio-feature-dialog__transparency">
          <input
            type="range"
            min={0}
            max={100}
            defaultValue={0}
            disabled
            aria-label={t('partStudio.featureDialog.transparencyLabel')}
            className="part-studio-feature-dialog__transparency-slider"
          />
        </div>
        <button type="button" className="part-studio-feature-dialog__help" aria-label={t('partStudio.featureDialog.help')}>?</button>
      </footer>
    </div>
  );
}
