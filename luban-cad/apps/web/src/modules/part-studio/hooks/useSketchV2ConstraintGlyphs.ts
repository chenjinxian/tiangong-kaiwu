/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * K10 v2 glyph slice（2026-12-09，默认 off）：活动 v2 草图的 normal 约束
 * glyph 显示生命周期。
 *
 * 只做显示投影：复用 viewer `SketchConstraintGlyphsDecoration`（屏幕空间
 * 白底 chip + 独立 `normal` 符号）；锚点来自 `buildSketchV2ConstraintGlyphs`
 * （显式共享端点/coincident 才产出）。hook 同时返回同一份 annotations，供
 * enforce v2 的 glyph 命中层复用（显示与命中同源，不重算第二份）。
 *
 * 本 hook 不参与写事务/undo，不宣称 solved 状态；v1 `useSketchAnnotations`
 * 在 v2 active 时保持关闭，避免两套 glyph 重叠。
 */
import { useEffect, useMemo, useRef } from 'react';
import type { ScreenViewport } from '@itwin/core-frontend';
import { SketchConstraintGlyphsDecoration } from '@luban-cad/viewer';
import type { SketchConstraintGlyphAnnotation } from '@luban-cad/viewer';
import type { SketchDesignV2Read } from '@luban-cad/shared';
import { buildSketchV2ConstraintGlyphs } from '../internal/sketch-v2-constraint-glyphs.js';

export function useSketchV2ConstraintGlyphs(
  viewport: ScreenViewport | null | undefined,
  design: SketchDesignV2Read | undefined,
  active: boolean,
): readonly SketchConstraintGlyphAnnotation[] {
  const glyphs = useMemo(
    () => (active && design !== undefined ? buildSketchV2ConstraintGlyphs(design) : []),
    [active, design],
  );

  const decorationRef = useRef<SketchConstraintGlyphsDecoration | null>(null);

  useEffect(() => {
    if (!viewport || !active) {
      decorationRef.current?.dispose();
      decorationRef.current = null;
      return;
    }
    const decoration = new SketchConstraintGlyphsDecoration(viewport, glyphs);
    decorationRef.current = decoration;
    return () => {
      decoration.dispose();
      if (decorationRef.current === decoration)
        decorationRef.current = null;
    };
    // glyphs 首次值用于构造；后续变化由下方 effect 同步。
  }, [viewport, active]);

  useEffect(() => {
    decorationRef.current?.setGlyphs(glyphs);
  }, [glyphs]);

  return glyphs;
}
