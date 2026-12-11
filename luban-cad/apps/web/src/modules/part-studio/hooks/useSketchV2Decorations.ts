/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * V2-B01 S1（AIRR-P1A-V2-DISPLAY-PICK-2026-12-08，默认 off）：v2 草图的
 * design-nominal 曲线/顶点显示生命周期。
 *
 * 只做显示投影：复用 `SketchCurvesDecoration`（`displayMode='designNominal'`，
 * 中性色、不读 solve 状态、不画 Region）；不参与拾取/持久化，不写模型。
 *
 * R-SKETCH-24 gap 7（default off）：`options.inactive=true` 时同一模型以既有
 * 非活动灰色虚线样式绘制（不画控制点/不参与高亮）；缺省行为逐字不变。
 */
import { useEffect, useMemo, useRef } from 'react';
import type { ScreenViewport } from '@itwin/core-frontend';
import { SketchCurvesDecoration } from '@luban-cad/viewer';
import type {
  SketchControlPointGeometry,
  SketchCurveGeometry,
} from '@luban-cad/viewer';
import type { SketchV2DisplayModel } from '../internal/sketch-v2-display.js';

export interface UseSketchV2DecorationsOptions {
  /**
   * true = 非活动草图（会话保留的最后 v2 模型）：灰色虚线、无控制点、
   * 无 glyph 高亮、不可拾取（拾取层另行以 v2Active 门控）。
   */
  readonly inactive?: boolean;
}

export function useSketchV2Decorations(
  viewport: ScreenViewport | null | undefined,
  model: SketchV2DisplayModel | undefined,
  active: boolean,
  /**
   * 高亮实体集（未来约束 glyph hover；S2 暂不接线）。canonical `lbid_` 字符串。
   */
  highlightedEntityIds?: readonly string[],
  options?: UseSketchV2DecorationsOptions,
): void {
  const inactive = options?.inactive === true;
  const polylines = useMemo<readonly SketchCurveGeometry[]>(() => {
    if (!active || model === undefined)
      return [];
    return model.curves.map((curve) => ({
      points: curve.points,
      sketchId: model.sketchId,
      entityId: curve.entityId,
      ...(curve.construction ? { construction: true } : {}),
    }));
  }, [active, model]);

  const controlPoints = useMemo<readonly SketchControlPointGeometry[]>(() => {
    if (inactive || !active || model === undefined)
      return [];
    return [
      ...model.vertices.map((vertex) => ({
        position: vertex.position,
        sketchId: model.sketchId,
        entityId: vertex.entityId,
      })),
      ...model.points.map((point) => ({
        position: point.position,
        sketchId: model.sketchId,
        entityId: point.entityId,
      })),
    ];
  }, [active, inactive, model]);

  const decorationRef = useRef<SketchCurvesDecoration | null>(null);
  const activeSketchId = inactive ? undefined : model?.sketchId;
  const highlights = inactive ? undefined : highlightedEntityIds;

  useEffect(() => {
    if (!viewport || !active) {
      decorationRef.current?.dispose();
      decorationRef.current = null;
      return;
    }
    const decoration = new SketchCurvesDecoration(viewport, polylines, activeSketchId, {
      displayMode: 'designNominal',
      controlPoints,
      ...(highlights === undefined ? {} : { highlightedEntityIds: highlights }),
    });
    decorationRef.current = decoration;
    return () => {
      decoration.dispose();
      if (decorationRef.current === decoration)
        decorationRef.current = null;
    };
    // polylines/controlPoints 首次值用于构造；后续变化由下方 effect 同步。
  }, [viewport, active]);

  useEffect(() => {
    decorationRef.current?.setPolylines(polylines, activeSketchId, {
      displayMode: 'designNominal',
      controlPoints,
      ...(highlights === undefined ? {} : { highlightedEntityIds: highlights }),
    });
  }, [polylines, controlPoints, activeSketchId, highlights, inactive]);
}
