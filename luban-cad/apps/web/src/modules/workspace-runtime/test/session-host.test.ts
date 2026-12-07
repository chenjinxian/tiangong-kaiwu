// T1-AJ：fixture DocumentSessionHost —— per-session store / SelectionDomain
// 隔离、legacy CanvasSelection 只读适配、domain 校验、失败关闭。
// 本测试不触碰全局 Part Studio store / BriefcaseConnection / selectionSet。

import { describe, expect, it } from 'vitest';
import type { DocumentRef, ResolvedLegacySelectionIdentity, TypedWorkspaceRef } from '@luban-cad/shared';
import {
  FIXTURE_DOCUMENT_REF,
  FIXTURE_LEGACY_FACE_SELECTION,
  FIXTURE_PART_STUDIO_WORKSPACE,
  FIXTURE_RESOLVED_FACE_SELECTION,
  createFixtureSessionHost,
} from '../fixture.js';
import { createDocumentSessionHost } from '../session-host.js';

function expectHost(sessionId: string) {
  const created = createFixtureSessionHost(sessionId);
  if (!created.ok) throw new Error(created.diagnostics[0]?.message);
  return created.value;
}

describe('createDocumentSessionHost（fixture）', () => {
  it('domain 只读、occurrencePath=[]、domainKey 由 shared 生成且稳定', () => {
    const first = expectHost('session-a');
    const second = expectHost('session-a');
    const third = expectHost('session-b');
    expect(first.domain.documentRef.documentToken).toBe(
      FIXTURE_DOCUMENT_REF.documentToken,
    );
    expect(first.domain.workspaceRef.workspaceId).toBe(
      FIXTURE_PART_STUDIO_WORKSPACE.workspaceId,
    );
    expect(first.domain.occurrencePath).toEqual([]);
    expect(first.domain.mode).toBe('model');
    expect(first.domain.domainKey).toMatch(/^[0-9a-f]{64}$/);
    expect(second.domain.domainKey).toBe(first.domain.domainKey);
    expect(third.domain.domainKey).not.toBe(first.domain.domainKey);
    first.dispose();
    second.dispose();
    third.dispose();
  });

  it('激活前拒绝选择；激活后无 resolved identity 只 display-only，不落 selectionRefs', () => {
    const host = expectHost('session-inactive');
    const inactive = host.applyLegacyCanvasSelection(FIXTURE_LEGACY_FACE_SELECTION);
    expect(inactive.status).toBe('rejected');
    expect(inactive.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'workspace/session-inactive',
    );

    host.activate();
    const displayOnly = host.applyLegacyCanvasSelection(FIXTURE_LEGACY_FACE_SELECTION);
    expect(displayOnly.status).toBe('display-only');
    expect(displayOnly.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'selection/legacy-unresolved',
    );
    expect(host.store.getState().selectionRefs).toEqual([]);
    host.dispose();
  });

  it('resolved identity -> SelectionRef（session-only, persistable=false），legacy 字段不进入 ref', () => {
    const host = expectHost('session-resolved');
    host.activate();
    const result = host.applyLegacyCanvasSelection(
      FIXTURE_LEGACY_FACE_SELECTION,
      FIXTURE_RESOLVED_FACE_SELECTION,
    );
    expect(result.status).toBe('resolved');
    expect(result.persistable).toBe(false);
    expect(result.ref?.kind).toBe('face');
    expect(result.ref?.bodyKey).toBe(FIXTURE_RESOLVED_FACE_SELECTION.bodyKey);
    expect(result.ref?.topologyRef).toEqual(FIXTURE_RESOLVED_FACE_SELECTION.topologyRef);
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'selection/version-unpinned',
    );
    const stored = host.store.getState().selectionRefs;
    expect(stored).toHaveLength(1);
    expect(Object.keys(stored[0] ?? {})).not.toContain('ownerBodyKey');
    expect(Object.keys(stored[0] ?? {})).not.toContain('topologyId');
    expect(Object.keys(stored[0] ?? {})).not.toContain('cacheId');
    host.dispose();
  });

  it('resolved identity 跨 domain：selection/domain-mismatch，零写入', () => {
    const host = expectHost('session-domain');
    host.activate();
    const otherWorkspace: TypedWorkspaceRef = {
      workspaceId: 'fixture-workspace-partstudio-other' as never,
      kind: 'partStudio',
    };
    const foreign: ResolvedLegacySelectionIdentity = {
      ...FIXTURE_RESOLVED_FACE_SELECTION,
      workspaceRef: otherWorkspace,
    };
    const result = host.applyLegacyCanvasSelection(
      FIXTURE_LEGACY_FACE_SELECTION,
      foreign,
    );
    expect(result.status).toBe('rejected');
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'selection/domain-mismatch',
    );
    expect(host.store.getState().selectionRefs).toEqual([]);
    host.dispose();
  });

  it('kind 不匹配 / 不支持的 legacy kind：rejected，零写入', () => {
    const host = expectHost('session-kind');
    host.activate();
    const mismatch: ResolvedLegacySelectionIdentity = {
      ...FIXTURE_RESOLVED_FACE_SELECTION,
      topologyRef: { kind: 'edge', edgeId: 'lbid_fixture_edge_0001' as never },
    };
    const mismatchResult = host.applyLegacyCanvasSelection(
      FIXTURE_LEGACY_FACE_SELECTION,
      mismatch,
    );
    expect(mismatchResult.status).toBe('rejected');
    expect(mismatchResult.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'selection/identity-kind-mismatch',
    );

    const unsupported = host.applyLegacyCanvasSelection({
      kind: 'sketchConstraint',
      id: 'constraint-1',
    } as never);
    expect(unsupported.status).toBe('rejected');
    expect(unsupported.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'selection/unsupported-selection-kind',
    );
    expect(host.store.getState().selectionRefs).toEqual([]);
    host.dispose();
  });

  it('两个 host 隔离；deactivate/dispose 一个不影响另一个', () => {
    const left = expectHost('session-left');
    const right = expectHost('session-right');
    left.activate();
    right.activate();
    const leftResult = left.applyLegacyCanvasSelection(
      FIXTURE_LEGACY_FACE_SELECTION,
      FIXTURE_RESOLVED_FACE_SELECTION,
    );
    expect(leftResult.status).toBe('resolved');
    expect(left.store.getState().selectionRefs).toHaveLength(1);
    expect(right.store.getState().selectionRefs).toEqual([]);

    left.deactivate();
    expect(left.store.getState().hostState).toBe('inactive');
    expect(left.store.getState().selectionRefs).toEqual([]);
    expect(right.store.getState().hostState).toBe('active');
    expect(right.store.getState().selectionRefs).toEqual([]);

    left.dispose();
    expect(left.store.getState().hostState).toBe('disposed');
    expect(right.store.getState().hostState).toBe('active');
    expect(right.applyLegacyCanvasSelection(
      FIXTURE_LEGACY_FACE_SELECTION,
      FIXTURE_RESOLVED_FACE_SELECTION,
    ).status).toBe('resolved');
    right.dispose();
  });

  it('dispose 后选择拒绝（workspace/session-disposed）', () => {
    const host = expectHost('session-disposed');
    host.activate();
    host.dispose();
    const result = host.applyLegacyCanvasSelection(
      FIXTURE_LEGACY_FACE_SELECTION,
      FIXTURE_RESOLVED_FACE_SELECTION,
    );
    expect(result.status).toBe('rejected');
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'workspace/session-disposed',
    );
    expect(host.store.getState().selectionRefs).toEqual([]);
  });

  it('缺 documentToken：不创建 domain/store（workspace/document-token-missing）', () => {
    const created = createDocumentSessionHost({
      documentRef: {} as DocumentRef,
      workspaceRef: FIXTURE_PART_STUDIO_WORKSPACE,
      sessionId: 'session-no-token',
    });
    expect(created.ok).toBe(false);
    if (created.ok) throw new Error('missing token must not create a host');
    expect(created.diagnostics[0]?.code).toBe('workspace/document-token-missing');
  });

  it('Assembly workspace：gated，不创建 host', () => {
    const created = createDocumentSessionHost({
      documentRef: FIXTURE_DOCUMENT_REF,
      workspaceRef: {
        workspaceId: 'fixture-workspace-assembly-0001' as never,
        kind: 'assembly',
      },
      sessionId: 'session-assembly',
    });
    expect(created.ok).toBe(false);
    if (created.ok) throw new Error('assembly must not create a host');
    expect(created.diagnostics[0]?.code).toBe('workspace/not-implemented');
  });

  it('SessionUndo 只报告能力；undo/redo 诚实失败（不实现第二 undo）', async () => {
    const host = expectHost('session-undo');
    expect(host.undo.canUndo()).toBe(false);
    expect(host.undo.canRedo()).toBe(false);
    await expect(host.undo.undo()).rejects.toMatchObject({
      code: 'command/undo-unavailable',
    });
    await expect(host.undo.redo()).rejects.toMatchObject({
      code: 'command/undo-unavailable',
    });
    host.dispose();
  });

  it('ViewportHost 是 detached 占位：无连接、不写 selectionSet', () => {
    const host = expectHost('session-viewport');
    expect(host.viewport.connection).toBeUndefined();
    expect(host.viewport.status).toBe('detached');
    const projection = host.viewport.projectSelectionToSelectionSet();
    expect(projection.ok).toBe(false);
    if (projection.ok) throw new Error('projection must not succeed');
    expect(projection.diagnostics[0]?.code).toBe('workspace/not-implemented');
    host.dispose();
  });
});
