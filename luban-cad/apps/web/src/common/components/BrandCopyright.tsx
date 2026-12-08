/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * BrandCopyright（2026-12 品牌改造）：统一公司版权行——文案来自
 * `common.app.copyright`（zh：版权所有 © 云基智慧工程股份有限公司；
 * en：Copyright © 云基智慧工程股份有限公司，沿用中文法定名称）。
 * 默认在公司名左侧显示公司徽标；Showcase/Examples 使用完整横版 logo 时
 * 可传 showMark={false} 避免重复。
 */

import React from 'react';
import { useTranslation } from 'react-i18next';
import { CompanyLogo, type CompanyLogoTheme } from './CompanyLogo.js';

export interface BrandCopyrightProps {
  className?: string;
  /** 是否显示公司圆形徽标，默认 true。 */
  showMark?: boolean;
  /** 公司标配色：默认 auto（跟随 data-theme）。 */
  logoTheme?: CompanyLogoTheme;
}

export function BrandCopyright({
  className,
  showMark = true,
  logoTheme = 'auto',
}: BrandCopyrightProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <span className={['lx-brand-copyright', className].filter(Boolean).join(' ')}>
      {showMark && <CompanyLogo variant="mark" height={20} theme={logoTheme} />}
      <span>{t('common.app.copyright')}</span>
    </span>
  );
}
