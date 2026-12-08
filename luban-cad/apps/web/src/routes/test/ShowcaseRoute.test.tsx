// ShowcaseRoute（2026-12-07）结构验收：公开产品介绍页必须承载
// 4K 实机截图与真实能力/示例文案，且不依赖登录态；旧品牌视频已下线。
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { ShowcaseRoute } from '../ShowcaseRoute.js';

describe('ShowcaseRoute 产品介绍页', () => {
  it('渲染 4K 实机截图与能力/示例区块', () => {
    render(
      <MemoryRouter>
        <ShowcaseRoute />
      </MemoryRouter>,
    );

    expect(screen.getByRole('heading', { level: 1 }).textContent).toContain('BRep');
    // 旧品牌视频已从页面下线：Hero 展示裁掉旧顶栏的 Tutorial 2 实机截图。
    expect(document.querySelector('video')).toBeNull();
    expect(document.body.innerHTML).not.toContain('.webm');
    const heroImage = document.querySelector('.showcase-hero__media img') as HTMLImageElement;
    expect(heroImage).not.toBeNull();
    expect(heroImage.getAttribute('src')).toBe('/showcase/hero-tutorial2.webp');
    expect(heroImage.getAttribute('alt')).toContain('Tutorial 2');
    expect(screen.getByText('Tutorial 2 实机截图 · 演示视频将在品牌重录后发布')).toBeDefined();
    expect(screen.getByRole('link', { name: '实机演示' }).getAttribute('href')).toBe('#video');
    // UI 网格不再引用含旧品牌/Free-Plan 横幅的文档中心图。
    expect(document.querySelector('img[src="/showcase/documents.webp"]')).toBeNull();
    expect(document.querySelector('img[src="/showcase/create-document.webp"]')).toBeNull();
    expect(document.querySelector('img[src="/showcase/chamfer.webp"]')).not.toBeNull();
    expect(document.querySelector('img[src="/showcase/sketch.webp"]')).not.toBeNull();
    expect(document.querySelectorAll('img[src^="/showcase/"]').length).toBeGreaterThanOrEqual(10);
    // 2026-11-10：Intro Part 4 已由分量质心证据转严格绿；Part 1–4 卡片必须由
    // 真实截图守护。Bumper/Fox 等未公开示例不得用已知红充数。
    expect(screen.getByText('Intro to CAD 1.2 / Part 1–4')).toBeDefined();
    expect(screen.getByText('409,676.600 / 294,967.152 / 229,418.896 / 262,193.024 mm³')).toBeDefined();
    expect(document.querySelector('img[src="/showcase/example-intro-part4.webp"]')).not.toBeNull();
    expect(screen.queryByText('Bumper Block')).toBeNull();
    expect(screen.queryByText('Fox RP23')).toBeNull();
    // hero/CTA 计数与 2026-11-10 发布闭口一致（strict 19；目录页为独立入口）。
    const heroFacts = Array.from(document.querySelectorAll('.showcase-hero__facts li'))
      .map((item) => item.textContent);
    expect(heroFacts).toContain('19 个严格验证示例');
    expect(screen.getByText('打开应用，或在全部示例目录查看 19 个示例的封面、目标体积与打开入口。')).toBeDefined();
    expect(screen.getByRole('link', { name: '浏览全部示例' }).getAttribute('href')).toBe('/examples');
    expect(screen.getByText('Tutorial 2 - Build a Part')).toBeDefined();
    expect(screen.getByText('真形（TrueForm）')).toBeDefined();
    expect(screen.getByRole('link', { name: '进入玄镜CAD' }).getAttribute('href')).toBe('/login');
    // 品牌改造：新名称、公司版权与统一特征契约显示名（接口内部名不出现于展示层）。
    expect(screen.getAllByText('玄镜CAD').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText('统一特征契约')).toBeDefined();
    expect(screen.queryByText('LubanFeatureRpcInterface')).toBeNull();
    expect(document.querySelector('img[src="/brand/xuanjing-mark.svg"]')).not.toBeNull();
    // 公司背书：Showcase 页脚使用横版 YUNJI 云基 logo（产品标仍在顶栏）。
    expect(document.querySelector('img[src="/brand/company/yunji-logo.png"]')).not.toBeNull();
    expect(screen.getAllByText('版权所有 © 云基智慧工程股份有限公司').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText(/鲁班CAD/)).toBeNull();
  });
});
