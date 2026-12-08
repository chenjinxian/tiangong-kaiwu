/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * MoveFaceDialog（ADR-0014 切片 1/2 的 UI 面）。
 *
 * 证据（2026-11-08 live，私有仓 ui-evidence/feature-dialogs-20261108/onshape/
 * move-face.{json,png}）：字段顺序 要移动的面 → 偏移 → 终止类型（给定深度）→
 * 距离 → 重新应用圆角。
 *
 * 首切片只做「偏移/给定深度」：faces 来自唯一选择权威 store.canvas.selection
 * （路由快照 + 打开后存活选择），distanceMm 正=外扩/负=内缩；`重新应用圆角`
 * 产品未支持 → 禁用并提示。逐面距离（distancesMm，shared 1.46）不在本对话框
 * 编辑，edit 时只读回显并禁提交。
 *
 * 2026-11-15 live 对齐（dialog-audit group-c §3）：「要移动的面」单字段两态
 * （空 26px 蓝 / 选中 42px 白）+ 逐面 × 本地过滤；`偏移`/`终止类型` 改单一
 * disabled select（title=notImplemented）；距离行右对齐 + mm + 禁用计算器 +
 * 方向箭头（向外=正/向内=负符号不变）；删除目标实体行与冗余说明（移入 title）。
 * 载荷/校验/预览/逐面只读语义不变。
 *
 * 2026-11-16 审计 C6：live 无常驻提示块——`重新应用圆角` 的未支持理由移入
 * 复选框 title；原因文本保留为视觉隐藏（sr-only）锚点（e2e 断言 testid），
 * 逐面只读说明同样转 sr-only。载荷/校验/禁用态不变。
 */
import * as React from 'react';
import { createPortal } from 'react-dom';
import {
  IModelApp,
  NotifyMessageDetails,
  OutputMessagePriority,
  type BriefcaseConnection,
  type ScreenViewport,
} from '@itwin/core-frontend';
import { useTranslation } from 'react-i18next';
import { DialogHeaderButtons } from './DialogHeaderButtons.js';
import type {
  BodyInfo,
  FeatureOp,
  FeatureOpResult,
  FeatureParams,
  FeaturePreviewGeometryDto,
  LubanTopologyId,
  PreviewResult,
} from '@luban-cad/shared';
import { useCanvasSelection } from '../hooks/useCanvasSelection.js';
import type { CanvasSelection } from '../types.js';
import { FeaturePreviewOverlay } from '../canvas/FeaturePreviewOverlay.js';
import { useDialogCommandHandler } from '../internal/dialog-commands.js';
import { readFeatureParamsV2 } from '../internal/rpc-v2-readsurface.js';
import { readTrustedBodies } from '../internal/body-display.js';
import {
  currentRpcV2WriteMode,
  evaluateRpcV2CreateGate,
  evaluateRpcV2EditGate,
  formatRpcV2WriteIssue,
  planRpcV2CreateWrite,
  planRpcV2Preview,
  planRpcV2Write,
} from '../internal/rpc-v2-write-gate.js';
import { V2CreateDeclarationHint, V2WriteDeclarationHint } from './V2WriteDeclarationHint.js';

export interface MoveFaceDialogProps {
  featureName: string;
  featureId?: string;
  initialParams?: unknown;
  /** R2-WEB：树行 params 代际声明/非法身份（v2 → 编辑门禁写）。 */
  paramsVersion?: 1 | 2;
  paramsDigest?: string;
  paramsIdentityError?: string;
  /** R2-WEB-WRITE：树行 v2 持久身份（enforce 下 v2 写的前置）。 */
  featureInstanceId?: string;
  refVersion?: 2;
  applyOp?: (op: FeatureOp) => Promise<FeatureOpResult>;
  previewOp?: (op: FeatureOp) => Promise<PreviewResult>;
  connection?: BriefcaseConnection | null;
  viewport?: ScreenViewport | null;
  bodies?: readonly BodyInfo[];
  initialFaces?: readonly CanvasSelection[];
  canEdit?: boolean;
  onConfirm?: () => void;
  onCancel?: () => void;
}

type MoveDirection = 'outward' | 'inward';

interface SelectedFace {
  key: string;
  topologyId: LubanTopologyId;
  ownerBodyKey: string;
  label: string;
}

interface StoredMoveFaceParams {
  faces?: LubanTopologyId[];
  distanceMm?: number;
  distancesMm?: number[];
}

function readStored(value: unknown): StoredMoveFaceParams {
  if (typeof value !== 'object' || value === null) return {};
  const p = value as Record<string, unknown>;
  return {
    faces: Array.isArray(p.faces)
      ? (p.faces as unknown[]).flatMap((entry) => {
        if (typeof entry !== 'object' || entry === null) return [];
        const face = entry as { nodeId?: unknown; entityId?: unknown };
        return typeof face.nodeId === 'number' && typeof face.entityId === 'number'
          ? [{ nodeId: face.nodeId, entityId: face.entityId }]
          : [];
      })
      : undefined,
    distanceMm: typeof p.distanceMm === 'number' ? p.distanceMm : undefined,
    distancesMm: Array.isArray(p.distancesMm)
      ? (p.distancesMm as unknown[]).filter((n): n is number => typeof n === 'number')
      : undefined,
  };
}

function topologyKey(face: LubanTopologyId): string {
  return `${face.nodeId}:${face.entityId}`;
}

function numberText(value: number): string {
  return Number.isFinite(value) ? String(Number(value.toFixed(4))) : '';
}

export function MoveFaceDialog({
  featureName,
  featureId,
  initialParams,
  paramsVersion,
  paramsDigest,
  paramsIdentityError,
  featureInstanceId,
  refVersion,
  applyOp,
  previewOp,
  connection,
  viewport,
  bodies = [],
  initialFaces,
  canEdit = true,
  onConfirm,
  onCancel,
}: MoveFaceDialogProps): React.JSX.Element {
  const { t } = useTranslation();
  const { selection } = useCanvasSelection();
  const stored = React.useMemo(() => readStored(initialParams), [initialParams]);
  const editMode = featureId !== undefined;
  // R2-WEB：已落库 params 含 v2 面身份 → web 不做 v2 编辑（禁提交；非法给稳定错误）。
  const paramsV2 = React.useMemo(
    () => readFeatureParamsV2('moveFace', initialParams, 'params'),
    [initialParams],
  );

  const liveFaces = React.useMemo<SelectedFace[]>(
    () => selection.flatMap((entry) => {
      if (entry.kind !== 'face' || entry.topologyId === undefined || entry.ownerBodyKey === undefined)
        return [];
      return [{
        key: `${entry.ownerBodyKey}:${topologyKey(entry.topologyId)}`,
        topologyId: entry.topologyId,
        ownerBodyKey: entry.ownerBodyKey,
        label: entry.label ?? `${entry.ownerBodyKey} ${topologyKey(entry.topologyId)}`,
      }];
    }),
    [selection],
  );
  const storedFaces = editMode
    ? (stored.faces ?? []).map((topologyId, index): SelectedFace => ({
      key: `stored:${topologyKey(topologyId)}`,
      topologyId,
      ownerBodyKey: '',
      label: `${index + 1}: ${topologyKey(topologyId)}`,
    }))
    : [];
  const snapshotFaces = React.useMemo<SelectedFace[]>(
    () => (initialFaces ?? []).flatMap((entry) => {
      if (entry.kind !== 'face' || entry.topologyId === undefined || entry.ownerBodyKey === undefined)
        return [];
      return [{
        key: `${entry.ownerBodyKey}:${topologyKey(entry.topologyId)}`,
        topologyId: entry.topologyId,
        ownerBodyKey: entry.ownerBodyKey,
        label: entry.label ?? `${entry.ownerBodyKey} ${topologyKey(entry.topologyId)}`,
      }];
    }),
    [initialFaces],
  );
  const allFaces = React.useMemo(() => {
    if (editMode) return storedFaces;
    const deduped = new Map<string, SelectedFace>();
    for (const face of [...snapshotFaces, ...liveFaces]) deduped.set(face.key, face);
    return Array.from(deduped.values());
  }, [editMode, storedFaces, snapshotFaces, liveFaces]);
  // live 对齐：chip 的 × 仅本地过滤提交集合（不改 shared 契约）。
  const [removedFaceKeys, setRemovedFaceKeys] = React.useState<ReadonlySet<string>>(() => new Set<string>());
  const faces = React.useMemo(
    () => allFaces.filter((face) => !removedFaceKeys.has(face.key)),
    [allFaces, removedFaceKeys],
  );
  const removeFace = React.useCallback((key: string): void => {
    setRemovedFaceKeys((prev) => {
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  }, []);
  // R2-WEB-WRITE：faceRefsV2 与 legacy faces 按下标对齐；编辑态移除任一面即
  // 错位——保持禁写并给稳定诊断（本切片不裁剪 v2 数组）。
  const moveFaceV2PayloadSafe = paramsV2.hasV2 ? editMode && removedFaceKeys.size === 0 : true;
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
      payloadSafe: moveFaceV2PayloadSafe,
    }),
    [editMode, paramsVersion, paramsDigest, paramsIdentityError, featureInstanceId, refVersion, paramsV2, moveFaceV2PayloadSafe],
  );
  const v2EditBlocked = v2Gate.kind === 'blocked';
  const v2EditIssue = v2Gate.kind === 'blocked' ? v2Gate.issue : undefined;
  // R2-WEB-WRITE-CREATE：moveFace 创建载荷含面引用（后端 v2 拓扑引用暂拒）
  // 且未列入安全 allowlist → shadow/enforce 下 fail-closed；off 不变。
  const createGate = React.useMemo(
    () => (editMode
      ? undefined
      : evaluateRpcV2CreateGate({ mode: currentRpcV2WriteMode(), featureType: 'moveFace' })),
    [editMode],
  );
  const createBlocked = createGate?.kind === 'blocked';
  const createIssue = createGate?.kind === 'blocked' ? createGate.issue : undefined;

  const [distance, setDistance] = React.useState(
    () => numberText(Math.abs(stored.distanceMm ?? 5)) || '5',
  );
  const [direction, setDirection] = React.useState<MoveDirection>(
    () => (stored.distanceMm ?? 1) < 0 ? 'inward' : 'outward',
  );
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | undefined>(undefined);
  const [dynamicPreview, setDynamicPreview] = React.useState<FeaturePreviewGeometryDto | undefined>(undefined);

  const trustedBodies = React.useMemo(() => readTrustedBodies(bodies)?.bodies ?? [], [bodies]);
  const trustedBodyKeys = React.useMemo(
    () => new Set(trustedBodies.map((body) => body.bodyKey)),
    [trustedBodies],
  );
  const activeBodies = trustedBodies.filter((body) => body.active !== false && body.authored !== false);
  const ownerKeys = Array.from(new Set(faces.map((face) => face.ownerBodyKey).filter((key) => key !== '')));
  const ownerBodyKey = ownerKeys.length === 1 ? ownerKeys[0] : undefined;
  const ownerBody = ownerBodyKey === undefined ? undefined : activeBodies.find((body) => body.bodyKey === ownerBodyKey);
  const untrustedOwnerKey = !editMode && bodies.length > 0
    ? ownerKeys.find((key) => !trustedBodyKeys.has(key))
    : undefined;
  const ownerLabel = ownerBody?.name && ownerBody.name.trim() !== '' ? ownerBody.name : ownerBodyKey;
  // 目标实体可见行已按 live 删除；owner 名仍经字段 title 可查（诚实错误 alert 保留）。
  const facesFieldTitle = ownerBodyKey !== undefined
    ? `${t('partStudio.moveFaceDialog.targetBody')}: ${ownerLabel ?? ownerBodyKey}`
    : editMode
      ? `${t('partStudio.moveFaceDialog.targetBody')}: ${t('partStudio.moveFaceDialog.editTarget')}`
      : undefined;

  const parsedDistance = Number(distance);
  const distanceValid = distance.trim() !== '' && Number.isFinite(parsedDistance) && parsedDistance > 0;
  const crossBody = !editMode && ownerKeys.length > 1;
  const missingOwner = !editMode && faces.length > 0 && ownerKeys.length === 0;
  const perFaceReadOnly = editMode && stored.distancesMm !== undefined && stored.distancesMm.length > 0;
  const submitDisabled = !canEdit || busy || applyOp === undefined || faces.length === 0
    || !distanceValid || crossBody || missingOwner || untrustedOwnerKey !== undefined
    || perFaceReadOnly || v2EditBlocked || createBlocked;

  const signedDistance = direction === 'inward' ? -parsedDistance : parsedDistance;
  const buildParams = React.useCallback((): FeatureParams => {
    const base = editMode && typeof initialParams === 'object' && initialParams !== null
      ? { ...(initialParams as Record<string, unknown>) }
      : {};
    // 逐面距离改单距离形态时移除旧键，避免后端「恰一」守卫拒收。
    delete base.distancesMm;
    return {
      ...base,
      faces: faces.map((face) => face.topologyId),
      distanceMm: signedDistance,
    } as unknown as FeatureParams;
  }, [editMode, initialParams, signedDistance, faces]);

  const rootRef = React.useRef<HTMLDivElement | null>(null);
  const [previewHost, setPreviewHost] = React.useState<HTMLElement | null>(null);
  React.useEffect(() => {
    setPreviewHost((rootRef.current?.closest('.part-studio-canvas') as HTMLElement | null) ?? null);
  }, []);

  const previewSeqRef = React.useRef(0);
  React.useEffect(() => {
    if (previewOp === undefined || submitDisabled || faces.length === 0 || !distanceValid) {
      setDynamicPreview(undefined);
      return;
    }
    const seq = ++previewSeqRef.current;
    const timer = window.setTimeout(() => {
      const previewParams = buildParams();
      const previewPlan = editMode
        ? planRpcV2Preview(v2Gate, previewParams, { paramsVersion, paramsDigest }, 'moveFace')
        : undefined;
      if (previewPlan?.kind === 'no-write') {
        setDynamicPreview(undefined);
        return;
      }
      const op: FeatureOp = editMode
        ? {
          kind: 'updateParams',
          featureId: featureId!,
          params: previewParams,
          ...(previewPlan?.kind === 'legacy' || previewPlan?.kind === 'v2' ? previewPlan.declaration : {}),
        }
        : {
          kind: 'insertFeature',
          featureType: 'moveFace',
          params: previewParams,
          ...(ownerBodyKey !== undefined ? { targetBodyId: ownerBodyKey } : {}),
        };
      void previewOp(op).then(
        (result) => {
          if (previewSeqRef.current !== seq) return;
          setDynamicPreview(result.ok ? result.preview : undefined);
        },
        () => {
          if (previewSeqRef.current === seq) setDynamicPreview(undefined);
        },
      );
    }, 150);
    return () => {
      window.clearTimeout(timer);
      if (previewSeqRef.current === seq) previewSeqRef.current += 1;
    };
  }, [previewOp, submitDisabled, faces.length, distanceValid, editMode, featureId, buildParams, ownerBodyKey, paramsVersion, paramsDigest, v2Gate]);

  const confirm = React.useCallback(async (): Promise<void> => {
    // R2-WEB-WRITE-CREATE：blocked 创建 → 稳定诊断、零 applyOp（命令出口兜底）。
    if (createBlocked) {
      setError(createIssue === undefined
        ? t('partStudio.rpcV2.createBlocked')
        : formatRpcV2WriteIssue(createIssue));
      return;
    }
    if (submitDisabled || applyOp === undefined) return;
    if (v2Gate.kind === 'v2-shadow') {
      setError(t('partStudio.rpcV2.shadowNoWrite'));
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      const params = buildParams();
      const writePlan = editMode
        ? planRpcV2Write(v2Gate, params, { paramsVersion, paramsDigest }, 'moveFace')
        : createGate !== undefined
          ? planRpcV2CreateWrite(createGate, params, 'moveFace')
          : undefined;
      if (writePlan?.kind === 'no-write') {
        setError(formatRpcV2WriteIssue(writePlan.issue));
        return;
      }
      const op: FeatureOp = editMode
        ? {
          kind: 'updateParams',
          featureId: featureId!,
          params,
          ...(writePlan?.kind === 'legacy' || writePlan?.kind === 'v2' ? writePlan.declaration : {}),
        }
        : {
          kind: 'insertFeature',
          featureType: 'moveFace',
          params,
          ...(ownerBodyKey !== undefined ? { targetBodyId: ownerBodyKey } : {}),
          ...(writePlan?.kind === 'legacy' || writePlan?.kind === 'v2' ? writePlan.declaration : {}),
        };
      const result = await applyOp(op);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      IModelApp.notifications.outputMessage(
        new NotifyMessageDetails(
          OutputMessagePriority.Success,
          t('partStudio.moveFaceDialog.submitSuccess', { name: featureName }),
        ),
      );
      onConfirm?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  }, [submitDisabled, applyOp, editMode, featureId, buildParams, ownerBodyKey, paramsVersion, paramsDigest, v2Gate, createGate, createBlocked, createIssue, t, featureName, onConfirm]);

  // 2026-11-13：画布右键菜单前置「确认 / 取消」→ 与本对话框 ✓/✗ 同源命令。
  useDialogCommandHandler({ onConfirm: () => void confirm(), onCancel: () => onCancel?.(), confirmLabel: featureName });

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal={false}
      aria-label={featureName}
      data-testid="part-studio-move-face-dialog"
      data-feature="moveFace"
      className="part-studio-feature-dialog"
    >
      <header className="part-studio-feature-dialog__header">
        <h2 className="part-studio-feature-dialog__title">{featureName}</h2>
        <DialogHeaderButtons disabled={submitDisabled} onConfirm={() => void confirm()} onCancel={() => onCancel?.()} confirmTestId="part-studio-move-face-confirm" cancelTestId="part-studio-move-face-cancel" />
      </header>
      <div className="part-studio-feature-dialog__body">
        {error !== undefined && (
          <p role="alert" className="part-studio-feature-dialog__alert" data-testid="part-studio-move-face-error">
            {error}
          </p>
        )}
        {v2EditBlocked && (
          <p
            role={v2EditIssue === undefined && paramsIdentityError === undefined ? 'note' : 'alert'}
            className="part-studio-feature-dialog__hint"
            data-testid="part-studio-move-face-v2-edit-hint"
            data-v2-error={v2EditIssue?.code}
            data-v2-identity-error={paramsIdentityError}
            data-v2-face-refs={paramsV2.faceRefs?.v2 ?? 0}
          >
            {paramsIdentityError ?? (v2EditIssue === undefined
              ? t('partStudio.rpcV2.editBlocked')
              : formatRpcV2WriteIssue(v2EditIssue))}
          </p>
        )}
        <V2WriteDeclarationHint gate={v2Gate} testId="part-studio-move-face-v2-write-hint" />
        <V2CreateDeclarationHint gate={createGate} testId="part-studio-move-face-v2-create-hint" />
        <section className="part-studio-feature-dialog__entities" data-testid="part-studio-move-face-faces">
          <div
            className={`part-studio-feature-dialog__profile-field part-studio-move-face-dialog__faces-field${faces.length === 0 ? ' is-empty' : ' is-selected'}`}
            data-testid="part-studio-move-face-faces-field"
            title={facesFieldTitle}
          >
            <span className="part-studio-feature-dialog__query-label">
              {t('partStudio.moveFaceDialog.facesLabel')}
            </span>
            {faces.length > 0
              ? (
                <span className="part-studio-feature-dialog__chips">
                  {faces.map((face) => (
                    <span key={face.key} className="part-studio-move-face-dialog__face-chip">
                      <span className="part-studio-feature-dialog__profile-chip">{face.label}</span>
                      <button
                        type="button"
                        className="part-studio-move-face-dialog__chip-remove"
                        data-testid="part-studio-move-face-face-remove"
                        aria-label={`${t('partStudio.moveFaceDialog.removeFace')}: ${face.label}`}
                        onClick={() => removeFace(face.key)}
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </span>
              )
              : <span className="part-studio-feature-dialog__profile-empty">
                {t('partStudio.moveFaceDialog.facesEmpty')}
              </span>}
          </div>
        </section>

        {crossBody && (
          <p role="alert" className="part-studio-feature-dialog__alert" data-testid="part-studio-move-face-cross-body">
            {t('partStudio.moveFaceDialog.crossBody')}
          </p>
        )}
        {missingOwner && (
          <p role="alert" className="part-studio-feature-dialog__alert" data-testid="part-studio-move-face-owner-missing">
            {t('partStudio.moveFaceDialog.ownerMissing')}
          </p>
        )}
        {untrustedOwnerKey !== undefined && (
          <p role="alert" className="part-studio-feature-dialog__alert" data-testid="part-studio-move-face-untrusted-body">
            {`web-v2/untrusted-body @ ${untrustedOwnerKey}`}
          </p>
        )}
        {/* 审计 C6：live 无常驻提示块——逐面只读说明保留为 sr-only 锚点。 */}
        {perFaceReadOnly && (
          <p
            role="note"
            className="part-studio-feature-dialog__hint part-studio-feature-dialog__sr-hint"
            data-testid="part-studio-move-face-per-face-readonly"
          >
            {t('partStudio.moveFaceDialog.perFaceReadOnly')}
          </p>
        )}

        {/* 移动类型/终止类型：live 为单一禁用下拉（无重复静态值行），
            能力理由放 title。 */}
        <section className="part-studio-feature-dialog__distance part-studio-move-face-dialog__type-row">
          <label htmlFor="move-face-move-type" className="part-studio-feature-dialog__distance-label">
            {t('partStudio.moveFaceDialog.moveType')}
          </label>
          <select
            id="move-face-move-type"
            data-testid="part-studio-move-face-move-type"
            className="part-studio-feature-dialog__select"
            value="offset"
            disabled
            title={t('partStudio.featureDialog.notImplemented')}
          >
            <option value="offset">{t('partStudio.moveFaceDialog.moveTypeOffset')}</option>
          </select>
        </section>

        <section className="part-studio-feature-dialog__distance part-studio-move-face-dialog__type-row">
          <label htmlFor="move-face-termination" className="part-studio-feature-dialog__distance-label">
            {t('partStudio.moveFaceDialog.termination')}
          </label>
          <select
            id="move-face-termination"
            data-testid="part-studio-move-face-termination"
            className="part-studio-feature-dialog__select"
            value="blind"
            disabled
            title={t('partStudio.featureDialog.notImplemented')}
          >
            <option value="blind">{t('partStudio.moveFaceDialog.givenDepth')}</option>
          </select>
        </section>

        {/* 数值行：右对齐值 + mm + 禁用计算器 + 方向箭头（向外=正/向内=负）。 */}
        <section
          className="part-studio-feature-dialog__distance part-studio-move-face-dialog__distance-row"
          title={t('partStudio.moveFaceDialog.distanceHint')}
        >
          <label htmlFor="move-face-distance" className="part-studio-feature-dialog__distance-label">
            {t('partStudio.moveFaceDialog.distance')}
          </label>
          <input
            id="move-face-distance"
            data-testid="part-studio-move-face-distance"
            className="part-studio-feature-dialog__input"
            inputMode="decimal"
            value={distance}
            disabled={!canEdit || busy || perFaceReadOnly}
            onChange={(event) => setDistance(event.target.value)}
          />
          <span className="part-studio-feature-dialog__value-unit">mm</span>
          <button
            type="button"
            className="part-studio-feature-dialog__calculator"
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
          <button
            type="button"
            id="move-face-direction"
            data-testid="part-studio-move-face-direction"
            className="part-studio-move-face-dialog__direction"
            data-direction={direction}
            aria-label={direction === 'inward'
              ? t('partStudio.moveFaceDialog.inward')
              : t('partStudio.moveFaceDialog.outward')}
            aria-pressed={direction === 'outward'}
            title={direction === 'inward'
              ? t('partStudio.moveFaceDialog.inward')
              : t('partStudio.moveFaceDialog.outward')}
            disabled={!canEdit || busy || perFaceReadOnly}
            onClick={() => setDirection((prev) => (prev === 'inward' ? 'outward' : 'inward'))}
          >
            <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">
              <path d="M2.5 8h10M9.5 5l3 3-3 3" fill="none" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </section>

        <section className="part-studio-feature-dialog__distance">
          <label className="part-studio-feature-dialog__distance-label">
            <input
              type="checkbox"
              disabled
              aria-label={t('partStudio.moveFaceDialog.reFillet')}
              title={t('partStudio.moveFaceDialog.reFilletUnavailable')}
            />{' '}
            {t('partStudio.moveFaceDialog.reFillet')}
          </label>
        </section>
        {/* 审计 C6：未支持理由已在复选框 title；文本保留 sr-only（e2e 断言
            testid 的「未支持」文案），不再占 live 版式。 */}
        <p
          role="note"
          className="part-studio-feature-dialog__hint part-studio-feature-dialog__sr-hint"
          data-testid="part-studio-move-face-refillet-hint"
        >
          {t('partStudio.moveFaceDialog.reFilletUnavailable')}
        </p>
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
      {previewHost !== null && dynamicPreview !== undefined && createPortal(
        <FeaturePreviewOverlay
          viewport={viewport ?? null}
          connection={connection ?? null}
          geometry={undefined}
          dynamicPreview={dynamicPreview}
          opacity={0.06}
          hideSource
          solid
        />,
        previewHost,
      )}
    </div>
  );
}
