// src/common/components/test/CompanyLogo.test.tsx
//
// 公司背书标（2026-12）：圆形徽标/横版 logo 的资产路径、主题变体与
// 可访问名。公司标不替代玄镜CAD 产品标（Xuanjing mark 由 BrandMark 渲染）。

import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { CompanyLogo } from '../CompanyLogo.js';

describe('CompanyLogo', () => {
  it('默认圆形徽标：浅色/深色双资产，aria-label=云基智慧', () => {
    const { container } = render(<CompanyLogo />);
    const root = container.querySelector('.lx-company-logo');
    expect(root?.getAttribute('role')).toBe('img');
    expect(root?.getAttribute('aria-label')).toBe('云基智慧');
    expect(root?.getAttribute('style')).toContain('block-size: 20px');
    expect(container.querySelector('img[src="/brand/company/yunji-mark.png"]')).not.toBeNull();
    expect(container.querySelector('img[src="/brand/company/yunji-mark-on-dark.png"]')).not.toBeNull();
  });

  it('full 变体指向横版 YUNJI 云基 logo，并支持高度/主题', () => {
    const { container } = render(<CompanyLogo variant="full" height={30} theme="light" />);
    const root = container.querySelector('.lx-company-logo');
    expect(root?.className).toContain('lx-company-logo--full');
    expect(root?.className).toContain('lx-company-logo--theme-light');
    expect(root?.getAttribute('style')).toContain('block-size: 30px');
    expect(container.querySelector('img[src="/brand/company/yunji-logo.png"]')).not.toBeNull();
    expect(container.querySelector('img[src="/brand/company/yunji-logo-on-dark.png"]')).not.toBeNull();
  });
});
