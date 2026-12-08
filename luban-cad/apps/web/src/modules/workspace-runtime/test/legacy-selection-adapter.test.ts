// T1-AJ：唯一一条 legacy 适配链：web CanvasSelection -> shared
// adaptLegacyCanvasSelection -> SelectionRef。无 resolved = display-only；
// 非法/kind 不匹配 = rejected；ownerBodyKey/topologyId/cacheId 永不回退。

import { describe, expect, it } from 'vitest';
import type { ResolvedLegacySelectionIdentity } from '@luban-cad/shared';
import {
  FIXTURE_ASSEMBLY_WORKSPACE,
  FIXTURE_DOCUMENT_REF,
  FIXTURE_LEGACY_FACE_SELECTION,
  FIXTURE_RESOLVED_FACE_SELECTION,
} from '../fixture.js';
import { adaptWorkspaceRuntimeSelection } from '../selection.js';

describe('adaptWorkspaceRuntimeSelection', () => {
  it('无 resolved identity：display-only + selection/legacy-unresolved', () => {
    const result = adaptWorkspaceRuntimeSelection(FIXTURE_LEGACY_FACE_SELECTION);
    expect(result.status).toBe('display-only');
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'selection/legacy-unresolved',
    );
  });

  it('有 resolved identity：生成 SelectionRef，但无版本 pin -> persistable=false', () => {
    const result = adaptWorkspaceRuntimeSelection(
      FIXTURE_LEGACY_FACE_SELECTION,
      FIXTURE_RESOLVED_FACE_SELECTION,
    );
    expect(result.status).toBe('resolved');
    if (result.status !== 'resolved') throw new Error('expected resolved');
    expect(result.ref.kind).toBe('face');
    expect(result.ref.bodyKey).toBe(FIXTURE_RESOLVED_FACE_SELECTION.bodyKey);
    expect(result.ref.topologyRef).toEqual(FIXTURE_RESOLVED_FACE_SELECTION.topologyRef);
    expect(result.persistable).toBe(false);
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'selection/version-unpinned',
    );
    expect(JSON.stringify(result.ref)).not.toContain('ownerBodyKey');
    expect(JSON.stringify(result.ref)).not.toContain('topologyId');
    expect(JSON.stringify(result.ref)).not.toContain('cacheId');
  });

  it('resolved 缺 bodyKey：rejected，不回退 ownerBodyKey/topologyId', () => {
    const missingBody: ResolvedLegacySelectionIdentity = {
      documentRef: FIXTURE_RESOLVED_FACE_SELECTION.documentRef,
      workspaceRef: FIXTURE_RESOLVED_FACE_SELECTION.workspaceRef,
      topologyRef: FIXTURE_RESOLVED_FACE_SELECTION.topologyRef,
    };
    const result = adaptWorkspaceRuntimeSelection(
      FIXTURE_LEGACY_FACE_SELECTION,
      missingBody,
    );
    expect(result.status).toBe('rejected');
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'selection/missing-required-field',
    );
  });

  it('kind 与 resolved topology 不匹配：rejected', () => {
    const mismatch: ResolvedLegacySelectionIdentity = {
      ...FIXTURE_RESOLVED_FACE_SELECTION,
      topologyRef: { kind: 'edge', edgeId: 'lbid_fixture_edge_0002' as never },
    };
    const result = adaptWorkspaceRuntimeSelection(
      FIXTURE_LEGACY_FACE_SELECTION,
      mismatch,
    );
    expect(result.status).toBe('rejected');
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'selection/identity-kind-mismatch',
    );
  });

  it('未知 legacy kind（sketchConstraint）：rejected', () => {
    const result = adaptWorkspaceRuntimeSelection(
      { kind: 'sketchConstraint', id: 'constraint-1' } as never,
      FIXTURE_RESOLVED_FACE_SELECTION,
    );
    expect(result.status).toBe('rejected');
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'selection/unsupported-selection-kind',
    );
  });

  it('Assembly 缺 occurrence identity：display-only，不伪造根路径', () => {
    const assemblyResolved: ResolvedLegacySelectionIdentity = {
      documentRef: FIXTURE_DOCUMENT_REF,
      workspaceRef: FIXTURE_ASSEMBLY_WORKSPACE,
      topologyRef: FIXTURE_RESOLVED_FACE_SELECTION.topologyRef,
      bodyKey: FIXTURE_RESOLVED_FACE_SELECTION.bodyKey,
    };
    const result = adaptWorkspaceRuntimeSelection(
      FIXTURE_LEGACY_FACE_SELECTION,
      assemblyResolved,
    );
    expect(result.status).toBe('display-only');
    expect(result.diagnostics.map((diagnostic) => diagnostic.code)).toContain(
      'selection/legacy-unresolved',
    );
  });
});
