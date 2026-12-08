// T1-AJ：CommandRegistry 只读解析现有 ribbon/toolId，不派发、不新增工具。
// gated / 未知 / workspace kind 不匹配必须结构化返回，不得假可用。

import { describe, expect, it } from 'vitest';
import { makeSelectionDomain } from '@luban-cad/shared';
import {
  createFixtureSessionHost,
  FIXTURE_ASSEMBLY_WORKSPACE,
  FIXTURE_DOCUMENT_REF,
  FIXTURE_PART_STUDIO_WORKSPACE,
} from '../fixture.js';
import { createWorkspaceCommandRegistry } from '../command-registry.js';

function partStudioDomain() {
  const created = createFixtureSessionHost('command-registry-session');
  if (!created.ok) throw new Error(created.diagnostics[0]?.message);
  created.value.activate();
  return { host: created.value, domain: created.value.domain };
}

describe('createWorkspaceCommandRegistry', () => {
  it('映射现有 ribbon 命令；commandId 唯一，toolId 仅复用既有 id', () => {
    const registry = createWorkspaceCommandRegistry({ writable: true });
    const definitions = registry.list(partStudioDomain().domain);
    expect(definitions.length).toBeGreaterThan(10);
    const commandIds = definitions.map((definition) => definition.commandId);
    expect(new Set(commandIds).size).toBe(commandIds.length);
    for (const definition of definitions) {
      expect(definition.commandId.startsWith('ribbon:')).toBe(true);
      expect(definition.workspaceKinds).toEqual(['partStudio']);
    }
    expect(commandIds).toContain('ribbon:extrude');
    expect(
      definitions.find((definition) => definition.commandId === 'ribbon:extrude')
        ?.writePath,
    ).toBe('featureOp');
  });

  it('未知命令：unsupported + command/unavailable（不静默 no-op）', () => {
    const registry = createWorkspaceCommandRegistry({ writable: false });
    const result = registry.resolve('ribbon:does-not-exist', partStudioDomain().domain);
    expect(result.status).toBe('unsupported');
    expect(result.diagnostics[0]?.code).toBe('command/unavailable');
  });

  it('能力 gated：resolve 为 gated', () => {
    const registry = createWorkspaceCommandRegistry({ writable: true });
    const result = registry.resolve('ribbon:thicken', partStudioDomain().domain);
    expect(result.status).toBe('gated');
    expect(result.diagnostics[0]?.code).toBe('command/unavailable');
  });

  it('只读 host：写命令 gated；未注册命令 unsupported（无假可用）', () => {
    const registry = createWorkspaceCommandRegistry({ writable: false });
    const { domain } = partStudioDomain();
    expect(registry.resolve('ribbon:extrude', domain).status).toBe('gated');
    const selection = registry.resolve('ribbon:selection', domain);
    expect(selection.status).toBe('unsupported');
    expect(selection.diagnostics[0]?.code).toBe('command/unavailable');
  });

  it('可写 shadow 解析：full 写命令 available（仍不派发）', () => {
    const registry = createWorkspaceCommandRegistry({ writable: true });
    const { domain } = partStudioDomain();
    const result = registry.resolve('ribbon:extrude', domain);
    expect(result.status).toBe('available');
    expect(result.definition?.commandId).toBe('ribbon:extrude');
    expect((registry as unknown as { execute?: unknown }).execute).toBeUndefined();
  });

  it('Assembly domain：Part Studio 命令 unsupported（不返回假可用）', () => {
    const domain = makeSelectionDomain({
      documentRef: FIXTURE_DOCUMENT_REF,
      workspaceRef: FIXTURE_ASSEMBLY_WORKSPACE,
      occurrencePath: [{ occurrenceId: 'lbid_fixture_occurrence_0001' as never }],
      mode: 'model',
      sessionId: 'command-registry-assembly-session',
    });
    const registry = createWorkspaceCommandRegistry({ writable: true });
    const result = registry.resolve('ribbon:extrude', domain);
    expect(result.status).toBe('unsupported');
    expect(result.diagnostics[0]?.code).toBe('command/unavailable');
  });

  it('Part Studio domain fixture 使用独立 workspace（不是产品 store）', () => {
    const domain = partStudioDomain().domain;
    expect(domain.workspaceRef.workspaceId).toBe(
      FIXTURE_PART_STUDIO_WORKSPACE.workspaceId,
    );
  });
});
