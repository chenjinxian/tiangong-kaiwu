// src/modules/part-studio/test/sketch-v2-relation-commit.test.ts
//
// P1-A v2 关系管理（default off）：`SketchEditBatchBuilder` 三个 relation op
// 的暴露 + skip/delete 提交助手（一个批次、一次 undo、零 v1 回退）。
// 无 store/无 RPC/无 DOM。

import { describe, expect, it } from 'vitest';
import {
  RpcV2FieldError,
  parseSketchDesignReadResultV2,
  type SketchDesignV2Read,
  type SketchEditOpV2,
} from '@luban-cad/shared';
import {
  createSketchEditBatch,
  type SketchEditBatchBuilder,
  type SketchV2EditOutcome,
} from '../internal/sketch-v2-editor.js';
import {
  commitSketchV2RelationDelete,
  commitSketchV2RelationSkip,
} from '../internal/sketch-v2-relation-commit.js';

const cid = (seed: number): string => `lbid_${seed.toString(16).padStart(32, '0')}`;

const sketchId = cid(1);
const planeId = cid(2);
const featureInstanceId = cid(3);
const pointId = cid(0x10);
const pointVertexId = cid(0x11);
const relationId = cid(0x20);
const designHash = `sha256:${'a'.repeat(64)}`;
const nextDesignHash = `sha256:${'b'.repeat(64)}`;

const planeFrame = {
  origin: { x: 0, y: 0, z: 0 },
  xAxis: { x: 1, y: 0, z: 0 },
  yAxis: { x: 0, y: 1, z: 0 },
  normal: { x: 0, y: 0, z: 1 },
};

function fixtureDesign(): SketchDesignV2Read {
  const parsed = parseSketchDesignReadResultV2({
    kind: 'v2',
    sketchId,
    paramsVersion: 2,
    sketchRevision: 3,
    designHash,
    journalSeq: 41,
    definition: {
      sketchId,
      paramsVersion: 2,
      plane: {
        ref: {
          refVersion: 2,
          kind: 'plane',
          scope: {
            documentRef: { documentToken: 'doc-token-1' },
            workspaceRef: { workspaceId: 'workspace-1', kind: 'partStudio' },
            versionRef: { kind: 'pinned', changesetId: 'changeset-1' },
            configContext: { mode: 'default' },
          },
          planeId,
        },
        resolvedFrame: planeFrame,
      },
      unitSystem: { length: 'mm', angle: 'rad' },
      entities: [
        {
          id: pointId,
          kind: 'point',
          class: 'normal',
          origin: 'user',
          vertexIds: [pointVertexId],
          geometry: { kind: 'point', position: { x: 1, y: 2 } },
        },
      ],
      vertices: [
        {
          id: pointVertexId,
          ownerEntityId: pointId,
          role: 'point',
          nominal: { x: 1, y: 2 },
          nominalSource: 'user',
        },
      ],
      constraints: [],
      externalRefs: [],
      origin: { featureInstanceId },
    },
  });
  if (parsed.kind !== 'v2') {
    throw new Error(`fixture must parse as a v2 design: ${JSON.stringify(parsed)}`);
  }
  return parsed;
}

function captureSystem(design: SketchDesignV2Read): {
  readonly calls: SketchEditOpV2[][];
  readonly system: {
    applyV2Edit(input: (builder: SketchEditBatchBuilder) => void): Promise<SketchV2EditOutcome>;
  };
} {
  const calls: SketchEditOpV2[][] = [];
  return {
    calls,
    system: {
      applyV2Edit: async (input) => {
        const builder = createSketchEditBatch(design);
        input(builder);
        const request = builder.build();
        calls.push([...request.ops]);
        return {
          ok: true,
          sketchId: design.sketchId,
          sketchRevision: 4,
          designHash: nextDesignHash,
          journalSeq: 42,
          idMap: [],
          mergedIdMap: new Map(),
        };
      },
    },
  };
}

describe('SketchEditBatchBuilder relation ops (shared strict parser)', () => {
  it('updateRelation / deleteRelation / skipRelationInstance build one op each', () => {
    const design = fixtureDesign();
    const builder = createSketchEditBatch(design);
    const update = builder.updateRelation(relationId, {
      kind: 'linearPattern',
      direction: { kind: 'angle', angleRad: 0 },
      distance: 5,
      count: 3,
    });
    const remove = builder.deleteRelation(relationId);
    const skip = builder.skipRelationInstance(relationId, 2);
    const request = builder.build();
    expect(request.ops).toHaveLength(3);
    expect(update.kind).toBe('updateRelation');
    expect(remove.kind).toBe('deleteRelation');
    expect(skip).toMatchObject({ kind: 'skipRelationInstance', instanceIndex: 2 });
    expect(request.ops[0]).toMatchObject({
      kind: 'updateRelation',
      relationId,
      parameters: { kind: 'linearPattern', distance: 5, count: 3 },
    });
    expect(request.ops[1]).toMatchObject({ kind: 'deleteRelation', relationId });
    expect(request.ops[2]).toMatchObject({ kind: 'skipRelationInstance', relationId, instanceIndex: 2 });
  });

  it('seed-slot skip (index 0) fails closed in the shared parser', () => {
    const design = fixtureDesign();
    const builder = createSketchEditBatch(design);
    builder.skipRelationInstance(relationId, 0);
    let error: unknown;
    try {
      builder.build();
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(RpcV2FieldError);
    expect((error as RpcV2FieldError).code).toBe('rpc-v2/invalid-sketch-edit-op');
  });

  it('non-canonical relation id fails closed in the shared parser', () => {
    const design = fixtureDesign();
    const builder = createSketchEditBatch(design);
    builder.deleteRelation('not-an-lbid');
    expect(() => builder.build()).toThrow(RpcV2FieldError);
  });
});

describe('commitSketchV2RelationSkip', () => {
  it('one applyV2Edit batch with ordered deduped skipRelationInstance ops', async () => {
    const design = fixtureDesign();
    const capture = captureSystem(design);
    const outcome = await commitSketchV2RelationSkip(capture.system, {
      ops: [
        { relationId, instanceIndex: 1 },
        { relationId, instanceIndex: 2 },
      ],
      relationIds: [relationId],
      instanceCount: 2,
    });
    expect(outcome.ok).toBe(true);
    expect(capture.calls).toHaveLength(1);
    expect(capture.calls[0]!.map((op) => op.kind)).toEqual([
      'skipRelationInstance',
      'skipRelationInstance',
    ]);
    expect(capture.calls[0]![0]).toMatchObject({ relationId, instanceIndex: 1 });
    expect(capture.calls[0]![1]).toMatchObject({ relationId, instanceIndex: 2 });
  });

  it('empty/invalid plans never call applyV2Edit', async () => {
    const design = fixtureDesign();
    const capture = captureSystem(design);
    const empty = await commitSketchV2RelationSkip(capture.system, {
      ops: [],
      relationIds: [],
      instanceCount: 0,
    });
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.code).toBe('sketch/relation-invalid');

    const forged = await commitSketchV2RelationSkip(capture.system, {
      ops: [{ relationId: 'bad', instanceIndex: 1 }],
      relationIds: ['bad'],
      instanceCount: 1,
    });
    expect(forged.ok).toBe(false);
    if (!forged.ok) expect(forged.code).toBe('sketch/relation-invalid');

    const seedSlot = await commitSketchV2RelationSkip(capture.system, {
      ops: [{ relationId, instanceIndex: 0 }],
      relationIds: [relationId],
      instanceCount: 1,
    });
    expect(seedSlot.ok).toBe(false);
    if (!seedSlot.ok) expect(seedSlot.code).toBe('sketch/relation-invalid');
    expect(capture.calls).toHaveLength(0);
  });

  it('missing system → stable system-unavailable (zero write)', async () => {
    const outcome = await commitSketchV2RelationSkip(undefined, {
      ops: [{ relationId, instanceIndex: 1 }],
      relationIds: [relationId],
      instanceCount: 1,
    });
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) expect(outcome.code).toBe('web-sketch-v2-relations/system-unavailable');
  });

  it('backend failure is passed through unchanged (no v1 fallback)', async () => {
    const design = fixtureDesign();
    const outcome = await commitSketchV2RelationSkip({
      applyV2Edit: async () => ({
        ok: false,
        code: 'sketch/relation-disabled',
        error: 'sketch relations are disabled on this backend',
        path: 'ops[0]',
      }),
    }, {
      ops: [{ relationId, instanceIndex: 1 }],
      relationIds: [relationId],
      instanceCount: 1,
    });
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.code).toBe('sketch/relation-disabled');
      expect(outcome.path).toBe('ops[0]');
    }
  });
});

describe('commitSketchV2RelationDelete', () => {
  it('one applyV2Edit batch with exactly one deleteRelation op', async () => {
    const design = fixtureDesign();
    const capture = captureSystem(design);
    const outcome = await commitSketchV2RelationDelete(capture.system, {
      relationId,
      relationKind: 'mirror',
      generatedEntityCount: 4,
    });
    expect(outcome.ok).toBe(true);
    expect(capture.calls).toHaveLength(1);
    expect(capture.calls[0]).toHaveLength(1);
    expect(capture.calls[0]![0]).toMatchObject({ kind: 'deleteRelation', relationId });
  });

  it('non-canonical relation id / missing system never call applyV2Edit', async () => {
    const design = fixtureDesign();
    const capture = captureSystem(design);
    const invalid = await commitSketchV2RelationDelete(capture.system, {
      relationId: 'not-an-lbid',
      relationKind: 'linearPattern',
      generatedEntityCount: 1,
    });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.code).toBe('sketch/relation-invalid');
    expect(capture.calls).toHaveLength(0);

    const missing = await commitSketchV2RelationDelete(undefined, {
      relationId,
      relationKind: 'linearPattern',
      generatedEntityCount: 1,
    });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.code).toBe('web-sketch-v2-relations/system-unavailable');
  });
});
