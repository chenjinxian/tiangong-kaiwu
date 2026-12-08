import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const css = readFileSync(resolve(__dirname, '../tokens/onshape-skin.css'), 'utf8');

describe('onshape-skin 令牌', () => {
  it('定义 accent/backdrop/密度/字阶/圆角核心变量', () => {
    for (const name of ['--lx-accent-hsl', '--lx-backdrop', '--lx-surface', '--lx-border',
      '--lx-control-height', '--lx-font-size-body', '--lx-radius']) {
      expect(css).toContain(name);
    }
  });
  it('accent 钉 Onshape 实测蓝（os-01 取色）', () => {
    expect(css).toMatch(/--lx-accent-hsl:\s*\d+ \d+% \d+%/);
  });
  it('提供暗色主题覆写', () => {
    expect(css).toContain("[data-theme='dark']");
  });
  it('backdrop 钉实测中性灰', () => {
    expect(css).toMatch(/--lx-backdrop:\s*#f[0-9a-f]{5}/i);
  });
  it('R6 负向守卫：不覆写 iTwin scrim 语义令牌 --iui-color-background-backdrop', () => {
    // 该变量是 iTwin 遮罩层（scrim）语义锚点，皮肤层覆写会撕裂模态/遮罩表现——
    // 皮肤只定义自有 --lx-* 命名空间令牌（R6 裁决），不得回写 iTwin 令牌。
    expect(css).not.toMatch(/^\s*--iui-color-background-backdrop\s*:/m);
  });
});

// ── M4 Task 8（M3 终审挂账清偿）────────────────────────────────────────────

const partStudioCss = readFileSync(
  resolve(__dirname, '../../modules/part-studio/PartStudioPage.css'),
  'utf8',
);

/** 取选择器所属规则体（单层大括号；本仓 CSS 无嵌套）。 */
function ruleBlock(css: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, String.fromCharCode(92) + '$&');
  const match = css.match(new RegExp(`${escaped}\\s*\\{([^}]*)\\}`));
  if (!match) throw new Error(`rule not found: ${selector}`);
  return match[1] ?? '';
}

// 品牌改造（2026-12）：旧文字方块 logo（`.part-studio-logo-mark` 的
// --lx-brand-gradient 渐变块）已被 BrandMark 组件替代；原 token guard 改为
// 「旧规则不得回归 + 品牌标资源/共享规则在场」守卫。皮肤层令牌本体不动。
describe('品牌改造：旧文字 logo 规则移除（BrandMark 替代）', () => {
  it('Part Studio 不再定义旧文字 logo 方块/渐变规则', () => {
    expect(partStudioCss).not.toContain('.part-studio-logo-mark');
  });

  it('BrandMark 指向 /brand/xuanjing-mark.svg；.lx-brand-mark 共享规则无裸色值', () => {
    const brandMarkTsx = readFileSync(
      resolve(__dirname, '../../common/components/BrandMark.tsx'),
      'utf8',
    );
    expect(brandMarkTsx).toContain('/brand/xuanjing-mark.svg');
    const globalCss = readFileSync(resolve(__dirname, '../global.css'), 'utf8');
    const block = ruleBlock(globalCss, '.lx-brand-mark');
    expect(block).toContain('display: block');
    expect(block).toContain('border-radius');
    expect(block).toContain('flex-shrink: 0');
    expect(block).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});

describe('M4-T8 D2：分享钮形态（非全高直角）', () => {
  it('分享钮规则限高 + 小圆角（2026-11-02 Onshape live：34px 高 / 3px 圆角 / 14px 字）', () => {
    const block = ruleBlock(partStudioCss, '.part-studio-share-button');
    expect(block).toMatch(/block-size:\s*34px/);
    expect(block).toMatch(/border-radius:\s*3px/);
    expect(block).toMatch(/font-size:\s*14px/);
  });
});
