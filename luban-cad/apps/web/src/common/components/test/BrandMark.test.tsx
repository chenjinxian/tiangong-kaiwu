// src/common/components/test/BrandMark.test.tsx
//
// 品牌改造（2026-12）：可复用品牌标 + 公司版权行。
//  - BrandMark 是产品名旁的装饰图（alt="" / aria-hidden），固定指向
//    public/brand/xuanjing-mark.svg；尺寸由 size prop 控制。
//  - BrandCopyright 统一从 i18n common.app.copyright 取版权行，归属
//    云基智慧工程股份有限公司。

import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { BrandMark } from '../BrandMark.js';
import { BrandCopyright } from '../BrandCopyright.js';

describe('BrandMark', () => {
  it('指向 /brand/xuanjing-mark.svg 且为装饰图（alt 空、aria-hidden、不可拖拽）', () => {
    const { container } = render(<BrandMark />);
    const img = container.querySelector('img');
    expect(img).not.toBeNull();
    expect(img?.getAttribute('src')).toBe('/brand/xuanjing-mark.svg');
    expect(img?.getAttribute('alt')).toBe('');
    expect(img?.getAttribute('aria-hidden')).toBe('true');
    expect(img?.getAttribute('draggable')).toBe('false');
  });

  it('size prop 驱动宽高（默认 24）', () => {
    const { container, rerender } = render(<BrandMark />);
    let img = container.querySelector('img');
    expect(img?.getAttribute('width')).toBe('24');
    expect(img?.getAttribute('height')).toBe('24');
    rerender(<BrandMark size={32} />);
    img = container.querySelector('img');
    expect(img?.getAttribute('width')).toBe('32');
    expect(img?.getAttribute('height')).toBe('32');
    expect(img?.className).toContain('lx-brand-mark');
  });
});

describe('BrandCopyright', () => {
  it('渲染云基智慧工程股份有限公司版权行 + 公司徽标', () => {
    const { container } = render(<BrandCopyright />);
    expect(screen.getByText('版权所有 © 云基智慧工程股份有限公司')).toBeDefined();
    expect(container.querySelector('img[src="/brand/company/yunji-mark.png"]')).not.toBeNull();
  });

  it('showMark=false 时只渲染版权文字（完整横版 logo 场景）', () => {
    const { container } = render(<BrandCopyright showMark={false} />);
    expect(screen.getByText('版权所有 © 云基智慧工程股份有限公司')).toBeDefined();
    expect(container.querySelector('img[src="/brand/company/yunji-mark.png"]')).toBeNull();
  });
});
