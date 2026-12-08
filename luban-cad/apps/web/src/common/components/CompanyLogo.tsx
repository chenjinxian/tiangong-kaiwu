/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * CompanyLogo（2026-12）：云基智慧工程股份有限公司公司标的统一渲染件。
 * 用途是“公司背书”，不替代玄镜CAD 产品标/favicon：
 *  - mark：圆形公司徽标，适用于版权行、紧凑页脚；
 *  - full：横版 YUNJI 云基 logo，适用于 Showcase/Examples/README 等公司展示位。
 * 原始 PNG 由 owner 提供（public/brand/company）；深色背景使用派生的白色
 * 透明镂空版；产品顶栏和 favicon 继续使用 xuanjing-mark.svg。
 */

import React from 'react';
import './CompanyLogo.css';

export type CompanyLogoVariant = 'mark' | 'full';
export type CompanyLogoTheme = 'auto' | 'light' | 'dark';

export interface CompanyLogoProps {
  variant?: CompanyLogoVariant;
  /** 显示高度（px）；宽度按原始比例自适应。 */
  height?: number;
  /**
   * auto：跟随 documentElement[data-theme]；
   * light：固定使用蓝/灰原始标（浅色底）；
   * dark：固定使用白色镂空标（深色底）。
   */
  theme?: CompanyLogoTheme;
  className?: string;
}

export function CompanyLogo({
  variant = 'mark',
  height = 20,
  theme = 'auto',
  className,
}: CompanyLogoProps): React.JSX.Element {
  const baseName = variant === 'full' ? 'yunji-logo' : 'yunji-mark';
  const classes = [
    'lx-company-logo',
    `lx-company-logo--${variant}`,
    `lx-company-logo--theme-${theme}`,
    className,
  ].filter(Boolean).join(' ');

  return (
    <span
      className={classes}
      style={{ blockSize: `${height}px` }}
      role="img"
      aria-label="云基智慧"
    >
      <img
        className="lx-company-logo__img lx-company-logo__img--on-light"
        src={`/brand/company/${baseName}.png`}
        alt=""
        aria-hidden="true"
        draggable={false}
      />
      <img
        className="lx-company-logo__img lx-company-logo__img--on-dark"
        src={`/brand/company/${baseName}-on-dark.png`}
        alt=""
        aria-hidden="true"
        draggable={false}
      />
    </span>
  );
}
