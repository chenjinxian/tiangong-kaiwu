/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Web default-off sketch v2 **只读**读数（D-2026-12-08-06 / ADR-MAP-21 §10）。
 *
 * 最小诚实面：只展示 `getSketchDesign` 严格解析后的设计摘要（实体/约束计数、
 * revision/designHash/journalSeq），并提供非法 `VITE_SKETCH_V2_MODE` 与设计读面
 * 失败的稳定诊断。**无 drag、无写入口、无 applySketchEdit**；off 且无诊断时
 * 渲染为空（legacy 界面逐字不变）。
 */
import React from 'react';
import { useTranslation } from 'react-i18next';
import type {
  SketchV2DesignSummary,
  SketchV2Mode,
} from '../internal/sketch-v2-readsurface.js';
import './SketchV2DesignReadout.css';

export interface SketchV2DesignReadoutProps {
  /** `VITE_SKETCH_V2_MODE` 生效模式（缺省/非法回落 off）。 */
  mode: SketchV2Mode;
  /** 非法配置稳定诊断（`code @ path`）。 */
  modeIssue?: string;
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
  design,
  error,
}: SketchV2DesignReadoutProps): React.JSX.Element | null {
  const { t } = useTranslation();
  if (mode === 'off' && modeIssue === undefined && design === undefined && error === undefined)
    return null;

  const summary = design?.summary;

  return (
    <div
      className="part-studio-sketch-v2"
      data-testid="sketch-v2-readout"
      data-mode={mode}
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
          <span className="part-studio-sketch-v2__readonly">
            {t('partStudio.sketch.system.v2.readOnly')}
          </span>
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
