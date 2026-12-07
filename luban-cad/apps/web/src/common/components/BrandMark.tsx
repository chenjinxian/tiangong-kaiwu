/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * BrandMark（2026-12 品牌改造）：产品品牌标的可复用渲染件——紧邻产品名
 * 展示，纯装饰（alt="" / aria-hidden），不参与可访问名与命中。
 * 资源来自 `public/brand/xuanjing-mark.svg`（由品牌资源波次产出）。
 */

import React from 'react';

export interface BrandMarkProps {
  /** 边长（px），默认 24（对齐 iTwinUI header-brand-icon 槽）。 */
  size?: number;
  className?: string;
}

export function BrandMark({ size = 24, className }: BrandMarkProps): React.JSX.Element {
  return (
    <img
      src="/brand/xuanjing-mark.svg"
      alt=""
      aria-hidden="true"
      draggable={false}
      width={size}
      height={size}
      className={['lx-brand-mark', className].filter(Boolean).join(' ')}
      style={{ inlineSize: size, blockSize: size }}
    />
  );
}
