// T1-AJ：模块边界静态守卫。
// - workspace-runtime 只消费 shared 契约、react/zustand 与 Part Studio 的纯静态目录
//   （ribbon-registry / capabilities / 契约类型），不得触碰 store/hooks/components/
//   connection/RPC/viewer；
// - Part Studio 模块不得反向 import workspace-runtime；
// - 沙箱路由构建器只依赖 flags 与懒加载路由模块。

import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const runtimeDir = path.resolve(here, '..');
const webSrcDir = path.resolve(runtimeDir, '..', '..');
const partStudioDir = path.join(webSrcDir, 'modules', 'part-studio');

function sourceFiles(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (entry === 'test' || entry === 'node_modules') continue;
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      files.push(...sourceFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry)) {
      files.push(full);
    }
  }
  return files;
}

function moduleSpecifiers(source: string): string[] {
  const specifiers: string[] = [];
  const staticPattern = /\bfrom\s+['"]([^'"]+)['"]/g;
  const dynamicPattern = /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g;
  for (const pattern of [staticPattern, dynamicPattern]) {
    let match: RegExpExecArray | null;
    while ((match = pattern.exec(source)) !== null) {
      if (match[1]) specifiers.push(match[1]);
    }
  }
  return specifiers;
}

const allowedPartStudioSpecifiers = new Set([
  '../part-studio/types.js',
  '../part-studio/ribbon/ribbon-registry.js',
  '../part-studio/internal/capabilities.js',
]);

describe('workspace-runtime 依赖边界', () => {
  it('只允许 shared/react/zustand/自身 + Part Studio 纯静态目录', () => {
    const violations: string[] = [];
    for (const file of sourceFiles(runtimeDir)) {
      const source = readFileSync(file, 'utf8');
      for (const specifier of moduleSpecifiers(source)) {
        const relative = !specifier.startsWith('@') && specifier.startsWith('.');
        if (relative) {
          if (
            specifier.startsWith('../part-studio/') &&
            !allowedPartStudioSpecifiers.has(specifier)
          ) {
            violations.push(`${path.basename(file)}: ${specifier}`);
          }
          continue;
        }
        if (
          specifier === '@luban-cad/shared' ||
          specifier === 'react' ||
          specifier === 'react-router-dom' ||
          specifier === 'zustand/vanilla'
        ) {
          continue;
        }
        // 仅 preview-route 允许懒加载路由模块（不静态 import 页面/运行时）。
        if (
          specifier === '@routes/WorkspaceRuntimePreviewRoute.js' &&
          path.basename(file) === 'preview-route.tsx'
        ) {
          continue;
        }
        violations.push(`${path.basename(file)}: ${specifier}`);
      }
    }
    expect(violations).toEqual([]);
  });

  it('不静态 import Part Studio store/hooks/components/connection/RPC/viewer', () => {
    const forbidden = [
      'usePartStudioStore',
      'PartStudioPage',
      'selection-authority',
      'useBriefcaseConnection',
      'BriefcaseConnection',
      'ScreenViewport',
      'LubanFeatureRpcInterface',
      '@luban-cad/viewer',
      '@itwin/core-frontend',
      '@clients/',
      '@app/',
      '@config/',
      '@components/',
    ];
    const violations: string[] = [];
    for (const file of sourceFiles(runtimeDir)) {
      const source = readFileSync(file, 'utf8');
      for (const specifier of moduleSpecifiers(source)) {
        for (const token of forbidden) {
          if (specifier.includes(token)) {
            violations.push(`${path.basename(file)}: ${specifier}`);
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('Part Studio 模块不得反向 import workspace-runtime', () => {
    const violations: string[] = [];
    for (const file of sourceFiles(partStudioDir)) {
      if (/\.test\.(ts|tsx)$/.test(file)) continue;
      const source = readFileSync(file, 'utf8');
      for (const specifier of moduleSpecifiers(source)) {
        if (specifier.includes('workspace-runtime')) {
          violations.push(`${path.relative(webSrcDir, file)}: ${specifier}`);
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('preview-route 只依赖 flags 与 react（页面模块走懒加载）', () => {
    const source = readFileSync(path.join(runtimeDir, 'preview-route.tsx'), 'utf8');
    const specifiers = moduleSpecifiers(source);
    const staticSpecifiers = Array.from(
      source.matchAll(/\bfrom\s+['"]([^'"]+)['"]/g),
      (match) => match[1],
    );
    expect(staticSpecifiers).toContain('./flags.js');
    expect(staticSpecifiers).toContain('react');
    expect(staticSpecifiers).not.toContain('react-router-dom');
    for (const specifier of specifiers) {
      expect(specifier).not.toContain('session-host');
      expect(specifier).not.toContain('registry.js');
      expect(specifier).not.toContain('fixture.js');
      expect(specifier).not.toContain('WorkspaceRuntimePreviewPage');
    }
  });

  it('config/routes 只在构建期开关后挂载沙箱路由', () => {
    const source = readFileSync(
      path.join(webSrcDir, 'config', 'routes.tsx'),
      'utf8',
    );
    expect(source).toContain('createWorkspaceRuntimePreviewRoute');
    expect(source).toContain('@modules/workspace-runtime/preview-route.js');
    // flags off 路径不静态加载页面/host/fixture。
    expect(source).not.toContain('WorkspaceRuntimePreviewPage');
    expect(source).not.toContain('session-host');
    expect(source).not.toContain('fixture.js');
  });
});
