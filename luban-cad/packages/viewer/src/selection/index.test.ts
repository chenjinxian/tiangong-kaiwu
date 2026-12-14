/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * selection barrel（Task B-07h）验收：
 * - API 经 `./index.js` barrel 公开，关键 face 映射与直接实现一致，legacy
 *   ownerBodyKey/topologyId/cacheId 仍不参与身份；
 * - 诊断码 / SubEntity 常量 / literal 与 display-only 投影行为不变；
 * - viewer 根 barrel 以同名再导出（类型级校验：根 barrel 会静态引入查看器
 *   startup 链，测试不在 node 中执行它）。
 */
import { describe, expect, it } from 'vitest';
import type {
  DocumentToken,
  QueryRefScope,
  StableId,
  UnpinnedRefScope,
} from '@luban-cad/shared';
// eslint-disable-next-line @itwin/no-internal-barrel-imports -- 测试目的即验证包级 barrel 导出
import {
  checkSelectionCardinality,
  EXISTING_SUB_ENTITY_TYPE,
  type ExistingCanvasSelectionLike,
  literalSelectionQuery,
  mapSelectionRef,
  MODELING_SELECTION_DIAGNOSTIC_CODES,
  projectLiteralSelectionForDisplay,
  type ResolvedSelectionIdentity,
  selectionKindFromSubEntityType,
  selectionSpecFromExistingSelection,
  toExistingSelectionFromSubEntity,
} from './index.js';

const scope: UnpinnedRefScope = {
  documentRef: { documentToken: 'doc_1' as DocumentToken },
  workspaceRef: { workspaceId: 'ws_1' as StableId },
  versionRef: { kind: 'pinned', changesetId: 'cs_1' },
  configContext: { mode: 'default' },
};

const queryScope: QueryRefScope = {
  documentId: 'doc_1',
  workspaceId: 'ws_1',
  versionId: 'cs_1',
  configContextId: 'default',
};

function faceSelection(): ExistingCanvasSelectionLike {
  return {
    kind: 'face',
    id: 'legacy:face',
    ownerBodyKey: '0x1234',
    topologyId: { nodeId: 7, entityId: 11 },
    cacheId: 42,
  };
}

function faceResolved(
  topologyId = 'lbid_face_9',
): ResolvedSelectionIdentity {
  return { kind: 'face', bodyId: 'lbid_body_1', topologyId };
}

describe('selection barrel export', () => {
  it('maps a face selection through the barrel and ignores legacy handles', () => {
    const result = mapSelectionRef(scope, {
      selection: faceSelection(),
      resolved: faceResolved(),
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.identityRef).toEqual({
      kind: 'face',
      scope,
      bodyId: 'lbid_body_1',
      faceId: 'lbid_face_9',
    });
    expect(result.queryRef).toEqual({
      kind: 'face',
      scope: queryScope,
      bodyId: 'lbid_body_1',
      id: 'lbid_face_9',
    });

    const text = JSON.stringify([result.identityRef, result.queryRef]);
    expect(text).not.toContain('0x1234');
    expect(text).not.toContain('nodeId');
    expect(text).not.toContain('entityId');
    expect(text).not.toContain('cacheId');
  });

  it('exposes the diagnostic codes, SubEntity constants and helpers unchanged', () => {
    expect(MODELING_SELECTION_DIAGNOSTIC_CODES.missingPersistentId).toBe(
      'selection/missing-persistent-id',
    );
    expect(EXISTING_SUB_ENTITY_TYPE).toEqual({ face: 0, edge: 1, vertex: 2 });
    expect(selectionKindFromSubEntityType(0)).toBe('face');
    expect(selectionKindFromSubEntityType(1)).toBe('edge');
    expect(selectionKindFromSubEntityType(2)).toBe('vertex');
    expect(selectionKindFromSubEntityType(9)).toBeUndefined();

    expect(
      toExistingSelectionFromSubEntity({
        ownerBodyKey: '0xabc',
        subEntity: { type: 1, id: 5 },
      }),
    ).toEqual({
      kind: 'edge',
      id: 'legacy-subentity:edge:5',
      ownerBodyKey: '0xabc',
      cacheId: 5,
    });

    const missing = mapSelectionRef(scope, { selection: faceSelection() });
    expect(missing.ok).toBe(false);
    if (!missing.ok) {
      expect(missing.diagnostics[0]?.code).toBe(
        MODELING_SELECTION_DIAGNOSTIC_CODES.missingPersistentId,
      );
    }
  });

  it('keeps literal order, SelectionSpec derivation and display-only projection', () => {
    const literal = literalSelectionQuery({
      scope,
      nodeId: 'qnd_root',
      selections: [
        { selection: faceSelection(), resolved: faceResolved('lbid_face_2') },
        { selection: faceSelection(), resolved: faceResolved('lbid_face_1') },
      ],
    });
    expect(literal.ok).toBe(true);
    if (literal.ok) {
      expect(
        literal.spec.refs.map((ref) => (ref.kind === 'face' ? ref.id : undefined)),
      ).toEqual(['lbid_face_2', 'lbid_face_1']);
    }

    const spec = selectionSpecFromExistingSelection([{ kind: 'face' }]);
    expect(spec.ok).toBe(true);
    if (spec.ok) {
      expect(spec.spec.filters).toEqual([{ kind: 'entity', allow: ['face'] }]);
      expect(spec.spec.ordered).toBe(true);
    }

    const cardinality = checkSelectionCardinality({ min: 1, max: 2 }, 0);
    expect(cardinality.ok).toBe(false);
    if (!cardinality.ok) {
      expect(cardinality.cardinality?.code).toBe('tooFew');
    }

    if (literal.ok) {
      const before = JSON.stringify(literal.spec);
      const display = projectLiteralSelectionForDisplay(literal.spec);
      expect(display.ok).toBe(true);
      if (display.ok) {
        expect(display.items.every((item) => item.displayOnly)).toBe(true);
        expect(display.items.map((item) => item.kind)).toEqual(['face', 'face']);
      }
      // Display projection must not touch the literal spec.
      expect(JSON.stringify(literal.spec)).toBe(before);
    }
  });

  it('is re-exported from the viewer package root with the same API types', () => {
    // `typeof import('../index.js')` is type-only: it checks the root barrel
    // re-export without executing the viewer startup/graphics module graph.
    const rootMapSelectionRef: typeof import('../index.js').mapSelectionRef =
      mapSelectionRef;
    const rootCodes: typeof import('../index.js').MODELING_SELECTION_DIAGNOSTIC_CODES =
      MODELING_SELECTION_DIAGNOSTIC_CODES;
    const rootSelection: import('../index.js').ExistingCanvasSelectionLike =
      faceSelection();

    const mapped = rootMapSelectionRef(scope, {
      selection: rootSelection,
      resolved: faceResolved(),
    });
    expect(mapped.ok).toBe(true);
    if (mapped.ok) {
      expect(mapped.queryRef).toEqual({
        kind: 'face',
        scope: queryScope,
        bodyId: 'lbid_body_1',
        id: 'lbid_face_9',
      });
    }
    expect(rootCodes.identityKindMismatch).toBe('selection/identity-kind-mismatch');
  });
});
