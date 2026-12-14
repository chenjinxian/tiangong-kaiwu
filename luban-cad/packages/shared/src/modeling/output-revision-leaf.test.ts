/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Regression guard for the T1-AQ module-cycle fix:
 * - `query.ts` must not statically depend on `history-contract.ts`; it consumes
 *   the F-01 revision primitives from the dependency-free
 *   `output-revision.ts` leaf instead.
 * - `output-revision.ts` must stay a leaf (no static imports/re-exports).
 * - `history-contract.ts` must keep re-exporting the moved symbols.
 * - Entering through `query`, `history-contract`, `feature` or the modeling
 *   `index` loads and runs the key functions without a TDZ error.
 */

import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const STATIC_FROM_RE = /\bfrom\s+['"]([^'"]+)['"]/g;

function sourceOf(name: string): string {
  return readFileSync(new URL(`./${name}`, import.meta.url), 'utf8');
}

function staticSpecifiers(source: string): string[] {
  return [...source.matchAll(STATIC_FROM_RE)].map((match) => match[1]);
}

describe('output-revision leaf dependency direction', () => {
  it('query.ts does not import history-contract.js', () => {
    const specifiers = staticSpecifiers(sourceOf('query.ts'));
    expect(specifiers).not.toContain('./history-contract.js');
    expect(specifiers).toContain('./output-revision.js');
  });

  it('output-revision.ts is a dependency-free leaf', () => {
    const source = sourceOf('output-revision.ts');
    expect(staticSpecifiers(source)).toEqual([]);
    expect(source).not.toMatch(/\bimport\s*\(/);
  });

  it('history-contract.ts re-exports every moved revision symbol from the leaf', () => {
    const source = sourceOf('history-contract.ts');
    // Type-only edge keeps the leaf in the freeze graph without making this
    // module a lint "barrel"; runtime symbols are re-exported by local binding.
    expect(source).toMatch(
      /export\s+type\s*\{[\s\S]*?\}\s*from\s*['"]\.\/output-revision\.js['"]/,
    );
    const runtimeReExport = /export\s*\{\s*([\s\S]*?)\};/.exec(source);
    expect(runtimeReExport).not.toBeNull();
    expect(runtimeReExport?.[1]).not.toContain('from');
    for (const symbol of [
      'OUTPUT_REVISION_MAX',
      'OutputRevision',
      'isOutputRevision',
      'parseOutputRevision',
      'parseOutputRevisionWire',
      'formatOutputRevisionWire',
      'HistoryContractError',
      'HistoryContractErrorCode',
    ]) {
      expect(source, symbol).toContain(symbol);
    }
  });
});

describe('modeling module entry points', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('loads query as an entry and parses a persistent ref', async () => {
    const query = await import('./query.js');
    const ref = query.parseQueryPersistentRef({
      kind: 'body',
      scope: {
        documentId: 'doc-1',
        workspaceId: 'workspace-1',
        versionId: 'version-7',
        configContextId: 'config-default',
      },
      id: 'body-1',
    });
    expect(ref).toMatchObject({ kind: 'body', id: 'body-1' });
  });

  it('loads history-contract as an entry and keeps the revision re-exports', async () => {
    const history = await import('./history-contract.js');
    expect(history.OUTPUT_REVISION_MAX).toBe(2_147_483_647);
    const revision = history.parseOutputRevision(3);
    expect(history.isOutputRevision(revision)).toBe(true);
    expect(history.formatOutputRevisionWire(revision)).toBe('3');
    expect(history.parseOutputRevisionWire('3')).toBe(3);
    expect(history.HistoryContractError).toBeTypeOf('function');
  });

  it('loads feature as an entry and parses a version pin', async () => {
    const feature = await import('./feature.js');
    expect(
      feature.parseFeatureVersionPin({ paramsVersion: 2, definitionVersion: 1 }),
    ).toEqual({ paramsVersion: 2, definitionVersion: 1 });
  });

  it('loads the modeling index as an entry and exposes the revision primitives', async () => {
    const modeling = await import('./index.js');
    expect(modeling.OUTPUT_REVISION_MAX).toBe(2_147_483_647);
    expect(modeling.parseOutputRevision(1)).toBe(1);
  });
});
