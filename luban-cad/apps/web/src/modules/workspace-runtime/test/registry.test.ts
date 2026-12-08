// T1-AJ：WorkspaceRegistry 只注册 descriptor + createHost；gated Assembly
// 必须 canOpen=false、无 BriefcaseConnection 要求、零 host；未知 kind 结构化失败。

import { describe, expect, it } from 'vitest';
import type { TypedWorkspaceRef } from '@luban-cad/shared';
import {
  FIXTURE_ASSEMBLY_WORKSPACE,
  FIXTURE_DOCUMENT_REF,
  FIXTURE_PART_STUDIO_WORKSPACE,
} from '../fixture.js';
import {
  createDefaultWorkspaceRegistry,
  createWorkspaceRegistry,
  type WorkspaceSessionContext,
} from '../registry.js';

const partStudioContext: WorkspaceSessionContext = {
  documentRef: FIXTURE_DOCUMENT_REF,
  workspaceRef: FIXTURE_PART_STUDIO_WORKSPACE,
  sessionId: 'registry-session-part-studio',
};

const assemblyContext: WorkspaceSessionContext = {
  documentRef: FIXTURE_DOCUMENT_REF,
  workspaceRef: FIXTURE_ASSEMBLY_WORKSPACE,
  sessionId: 'registry-session-assembly',
};

describe('WorkspaceRegistry（内置 descriptor）', () => {
  it('注册 Part Studio 与 gated Assembly 两个内置模块', () => {
    const registry = createDefaultWorkspaceRegistry();
    expect(registry.list().map((runtime) => runtime.module.kind).sort()).toEqual([
      'assembly',
      'partStudio',
    ]);

    const partStudio = registry.get('partStudio');
    expect(partStudio?.module.capabilities.canOpen).toBe(true);
    // typed runtime 首切片只读：产品写入仍只走 legacy Part Studio 路径。
    expect(partStudio?.module.capabilities.canWrite).toBe(false);
    expect(partStudio?.module.mount.requiresBriefcaseConnection).toBe(false);
    expect(partStudio?.module.toolset.writePath).toBe('readOnly');
    expect(partStudio?.module.undoPolicy).toBe('none');

    const assembly = registry.get('assembly');
    expect(assembly?.module.capabilities.canOpen).toBe(false);
    expect(assembly?.module.capabilities.canWrite).toBe(false);
    expect(assembly?.module.capabilities.reason).toBe('not-implemented');
    expect(assembly?.module.mount.host).toBe('none');
    expect(assembly?.module.mount.requiresBriefcaseConnection).toBe(false);
    expect(assembly?.module.toolset.writePath).toBe('readOnly');
    expect(assembly?.module.undoPolicy).toBe('none');
  });
});

describe('WorkspaceRegistry.createHost', () => {
  it('Assembly gated：不创建 host，返回 workspace/not-implemented', () => {
    const registry = createDefaultWorkspaceRegistry();
    const created = registry.createHost('assembly', assemblyContext);
    expect(created.ok).toBe(false);
    if (created.ok) throw new Error('assembly must not create a host');
    expect(created.diagnostics[0]?.code).toBe('workspace/not-implemented');
  });

  it('Part Studio：创建 fixture session host（只读、无连接）', () => {
    const registry = createDefaultWorkspaceRegistry();
    const created = registry.createHost('partStudio', partStudioContext);
    expect(created.ok).toBe(true);
    if (!created.ok) throw new Error(created.diagnostics[0]?.message);
    expect(created.value.viewport.connection).toBeUndefined();
    expect(created.value.domain.workspaceRef.kind).toBe('partStudio');
    expect(created.value.domain.occurrencePath).toEqual([]);
    created.value.dispose();
  });

  it('未知 kind：workspace/unsupported-kind，不创建 host', () => {
    const registry = createDefaultWorkspaceRegistry();
    const created = registry.createHost('drawing', {
      ...partStudioContext,
      workspaceRef: {
        workspaceId: 'fixture-workspace-drawing-0001' as never,
        kind: 'drawing',
      } satisfies TypedWorkspaceRef,
    });
    expect(created.ok).toBe(false);
    if (created.ok) throw new Error('unknown kind must not create a host');
    expect(created.diagnostics[0]?.code).toBe('workspace/unsupported-kind');
  });

  it('context 与模块 kind 不一致：workspace/tab-workspace-kind-mismatch', () => {
    const registry = createDefaultWorkspaceRegistry();
    const created = registry.createHost('partStudio', assemblyContext);
    expect(created.ok).toBe(false);
    if (created.ok) throw new Error('kind mismatch must not create a host');
    expect(created.diagnostics[0]?.code).toBe('workspace/tab-workspace-kind-mismatch');
  });

  it('重复 kind 注册 fail-closed', () => {
    const registry = createDefaultWorkspaceRegistry();
    const partStudio = registry.get('partStudio');
    if (!partStudio) throw new Error('missing builtin partStudio module');
    expect(() => createWorkspaceRegistry([partStudio, partStudio])).toThrow(
      /duplicate|kind/i,
    );
  });
});
