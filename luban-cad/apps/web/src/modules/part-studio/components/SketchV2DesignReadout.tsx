/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Web default-off sketch v2 设计读数（D-2026-12-08-06 / ADR-MAP-21 §10；
 * R-SKETCH-24 READY gap 12：状态文案跟随实际写入模式）。
 *
 * 最小诚实面：展示 `getSketchDesign` 严格解析后的设计摘要（实体/约束计数、
 * revision/designHash/journalSeq），按既有 `VITE_SKETCH_V2_MODE` /
 * `VITE_SKETCH_V2_EDITOR` 解析结果显示 read-only / shadow / writes-enabled /
 * blocked 状态，并提供非法 flag 与设计读面失败的稳定诊断。面板本身**无 drag、
 * 无写入口、无 applySketchEdit**；off 且无诊断时渲染为空（legacy 界面逐字不变）。
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import type { SketchV2EditorMode } from '../internal/sketch-v2-editor.js';
import {
  resolveSketchV2DesignWriteStatus,
  sketchV2DesignWriteStatusMessageKey,
} from '../internal/sketch-v2-readout-status.js';
import type {
  SketchV2DesignSummary,
  SketchV2Mode,
} from '../internal/sketch-v2-readsurface.js';
import './SketchV2DesignReadout.css';

export interface SketchV2DesignReadoutProps {
  /** `VITE_SKETCH_V2_MODE` 生效模式（缺省/非法回落 off）。 */
  mode: SketchV2Mode;
  /** 非法 `VITE_SKETCH_V2_MODE` 稳定诊断（`code @ path`）。 */
  modeIssue?: string;
  /** `VITE_SKETCH_V2_EDITOR` 生效模式（缺省/非法回落 off）。 */
  editorMode: SketchV2EditorMode;
  /** 非法 `VITE_SKETCH_V2_EDITOR` 稳定诊断（`code @ path`）。 */
  editorModeIssue?: string;
  /** 只读设计摘要；只需 summary，避免 UI 触碰完整 definition。 */
  design?: { readonly summary: SketchV2DesignSummary };
  /** 设计不可用/未授权的稳定原文（`code @ path`）。 */
  error?: string;
}

/** 稳定、可断言的 kind 计数串（按 kind 字典序，`kind:count` 逗号分隔）。 */
function kindCountsAttribute(counts: Readonly<Record<string, number>>): string {
  return Object.keys(counts)
    .sort()
    .map((kind) => `${kind}:${counts[kind]}`)
    .join(',');
}

/** 可见文本：`line 1 · circle 2`（按 kind 字典序）。 */
function kindCountsText(counts: Readonly<Record<string, number>>): string {
  return Object.keys(counts)
    .sort()
    .map((kind) => `${kind} ${counts[kind]}`)
    .join(' · ');
}

export function SketchV2DesignReadout({
  mode,
  modeIssue,
  editorMode,
  editorModeIssue,
  design,
  error,
}: SketchV2DesignReadoutProps): React.JSX.Element | null {
  const { t } = useTranslation();
  if (
    mode === 'off'
    && modeIssue === undefined
    && editorModeIssue === undefined
    && design === undefined
    && error === undefined
  ) {
    return null;
  }

  const summary = design?.summary;
  const writeStatus = resolveSketchV2DesignWriteStatus({
    mode,
    editorMode,
    ...(editorModeIssue === undefined ? {} : { editorModeIssue }),
    designReady: summary !== undefined,
  });
  // 状态行只在 v2 读数面有内容（设计/错误/editor 诊断）时出现；纯 legacy
  // （mode off、无设计/诊断）不渲染状态，避免误报。
  const showWriteStatus = mode !== 'off'
    && (summary !== undefined || error !== undefined || editorModeIssue !== undefined);

  return (
    <div
      className="part-studio-sketch-v2"
      data-testid="sketch-v2-readout"
      data-mode={mode}
      data-editor-mode={editorMode}
      data-write-status={writeStatus}
    >
      {modeIssue !== undefined && (
        <div
          className="part-studio-sketch-v2__error"
          role="alert"
          data-testid="sketch-v2-mode-error"
          data-error={modeIssue}
        >
          <span className="part-studio-sketch-v2__error-title">
            {t('partStudio.sketch.system.v2.modeInvalid')}
          </span>
          <span className="part-studio-sketch-v2__error-detail">{modeIssue}</span>
        </div>
      )}
      {editorModeIssue !== undefined && (
        <div
          className="part-studio-sketch-v2__error"
          role="alert"
          data-testid="sketch-v2-editor-mode-error"
          data-error={editorModeIssue}
        >
          <span className="part-studio-sketch-v2__error-title">
            {t('partStudio.sketch.system.v2.editorModeInvalid')}
          </span>
          <span className="part-studio-sketch-v2__error-detail">{editorModeIssue}</span>
        </div>
      )}
      {showWriteStatus && (
        <span
          className="part-studio-sketch-v2__readonly"
          data-testid="sketch-v2-write-status"
          data-write-status={writeStatus}
        >
          {t(sketchV2DesignWriteStatusMessageKey(writeStatus))}
        </span>
      )}
      {summary !== undefined && (
        <div
          className="part-studio-sketch-v2__design"
          role="note"
          data-testid="sketch-v2-design-readout"
          data-mode={mode}
          data-sketch-id={summary.sketchId}
          data-sketch-revision={summary.sketchRevision}
          data-design-hash={summary.designHash}
          data-journal-seq={summary.journalSeq}
          data-entity-count={summary.entityCount}
          data-vertex-count={summary.vertexCount}
          data-constraint-count={summary.constraintCount}
          data-entities-by-kind={kindCountsAttribute(summary.entitiesByKind)}
          data-constraints-by-kind={kindCountsAttribute(summary.constraintsByKind)}
          data-external-ref-count={summary.externalRefCount}
        >
          <span className="part-studio-sketch-v2__title">
            {t('partStudio.sketch.system.v2.title')}
          </span>
          <span className="part-studio-sketch-v2__summary">
            {t('partStudio.sketch.system.v2.summary', {
              entities: summary.entityCount,
              constraints: summary.constraintCount,
              revision: summary.sketchRevision,
            })}
          </span>
          {summary.entityCount > 0 && (
            <span className="part-studio-sketch-v2__kinds">
              {t('partStudio.sketch.system.v2.entityKinds')}: {kindCountsText(summary.entitiesByKind)}
            </span>
          )}
          {summary.constraintCount > 0 && (
            <span className="part-studio-sketch-v2__kinds">
              {t('partStudio.sketch.system.v2.constraintKinds')}: {kindCountsText(summary.constraintsByKind)}
            </span>
          )}
        </div>
      )}
      {error !== undefined && (
        <div
          className="part-studio-sketch-v2__error"
          role="alert"
          data-testid="sketch-v2-design-error"
          data-error={error}
        >
          <span className="part-studio-sketch-v2__error-title">
            {t('partStudio.sketch.system.v2.designUnavailable')}
          </span>
          <span className="part-studio-sketch-v2__error-detail">{error}</span>
        </div>
      )}
    </div>
  );
}
