/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * C2-W07 v2 dimension slice（2026-12-09，默认 off）：活动 v2 草图的尺寸标注
 * 显示生命周期。
 *
 * 只做显示投影：复用 viewer `SketchDimensionsDecoration`（屏幕空间尺寸线/
 * 箭头/数值）；标注来自 `buildSketchV2Dimensions`（design-nominal 测量，
 * 非法/缺失跳过）。不参与拾取/写事务/undo，不宣称 solved；v1
 * `useSketchAnnotations` 在 v2 active 时保持关闭，避免两套标注重叠。
 */
import { useEffect, useMemo, useRef } from 'react';
import type { ScreenViewport } from '@itwin/core-frontend';
import { SketchDimensionsDecoration } from '@luban-cad/viewer';
import type { SketchDimensionAnnotation } from '@luban-cad/viewer';
import type { SketchDesignV2Read } from '@luban-cad/shared';
import {
  buildSketchV2Dimensions,
  type SketchV2DimensionAnnotationOptions,
} from '../internal/sketch-v2-dimensions.js';

export function useSketchV2Dimensions(
  viewport: ScreenViewport | null | undefined,
  design: SketchDesignV2Read | undefined,
  active: boolean,
  options?: SketchV2DimensionAnnotationOptions,
): readonly SketchDimensionAnnotation[] {
  const showExpressions = options?.showExpressions === true;
  const showDrivenReference = options?.showDrivenReference === true;
  // Phase B：只消费宿主已获取的输出（严格 pin 校验在 builder 内）；本 hook
  // 绝不发起 RPC/solve。
  const solvedOutput = options?.solvedOutput;
  const annotations = useMemo<readonly SketchDimensionAnnotation[]>(
    () => (active && design !== undefined
      ? buildSketchV2Dimensions(design, {
          showExpressions,
          showDrivenReference,
          ...(solvedOutput === undefined ? {} : { solvedOutput }),
        })
      : []),
    [active, design, showExpressions, showDrivenReference, solvedOutput],
  );

  const decorationRef = useRef<SketchDimensionsDecoration | null>(null);

  useEffect(() => {
    if (!viewport || !active) {
      decorationRef.current?.dispose();
      decorationRef.current = null;
      return;
    }
    const decoration = new SketchDimensionsDecoration(viewport, annotations);
    decorationRef.current = decoration;
    return () => {
      decoration.dispose();
      if (decorationRef.current === decoration)
        decorationRef.current = null;
    };
    // annotations 首次值用于构造；后续变化由下方 effect 同步。
  }, [viewport, active]);

  useEffect(() => {
    decorationRef.current?.setAnnotations(annotations);
  }, [annotations]);

  // C2-W02：内联编辑的命中层复用同一 annotations（位置/文本与绘制同源），
  // 不复制第二套标注计算。
  return annotations;
}
