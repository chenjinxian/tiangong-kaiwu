/*---------------------------------------------------------------------------------------------
* Copyright (c) LubanCAD. All rights reserved.
* Licensed under the MIT License.
*
* N3C P1-1: `deleteSubEntities` is an edge-only strict whitelist, not a
* face denylist. Every malformed shape (single/array/mixed, missing type,
* string type, nested array, null, boolean, unknown enum, vertex) is rejected
* at the policy stage with a stable blocked code, before the write gate and
* before any native dispatch. A legal edge request still dispatches once.
*--------------------------------------------------------------------------------------------*/

import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import type { IModelDb } from '@itwin/core-backend';
import {
  EDIT_IPC_METHOD_POLICY,
  SubEntityType,
  findBlockedDeleteSubEntitiesCall,
  parseEdgeOnlyDeleteSubEntities,
} from '@itwin/editor-common';
import { SolidModelingCommand } from '../src/EditBuiltInCommand';
import { EditCommandAdmin, EditorAppHandler } from '../src/EditCommand';
import { _setPSBRepRuntimeNativeProviderForTesting } from '../src/NativeInterfaceContract';
import { matchingPSBRepRuntime } from './psbrep-runtime-fixture';

const nativeDbSymbol = Symbol.for('nativeDb_core-backend_INTERNAL_ONLY_DO_NOT_USE');

interface NativeDbDouble {
  elementGeometryCacheOperation: ReturnType<typeof vi.fn>;
  updateElementGeometryCache: ReturnType<typeof vi.fn>;
  createBRepGeometry: ReturnType<typeof vi.fn>;
}

function makeFakeDb(events: string[]): { db: IModelDb; nativeDb: NativeDbDouble } {
  const nativeDb: NativeDbDouble = {
    elementGeometryCacheOperation: vi.fn((props: any) => {
      events.push(`elementGeometryCacheOperation:${props.op}`);
      props.onGeometry?.({
        entryArray: [{ opcode: 1 }],
        categoryId: '0x1',
        bbox: { low: [0, 0, 0], high: [1, 1, 1] },
      });
      return 0;
    }),
    updateElementGeometryCache: vi.fn(() => {
      events.push('updateElementGeometryCache');
      return { status: 0 };
    }),
    createBRepGeometry: vi.fn(() => {
      events.push('createBRepGeometry');
      return 0;
    }),
  };
  const db: any = {
    key: 'fake-imodel',
    openMode: 0,
    isReadonly: false,
    isBriefcaseDb: () => false,
    clearCaches: () => undefined,
    // Mirror the public core method the editor now dispatches through.
    elementGeometryCacheOperation: (props: any) => nativeDb.elementGeometryCacheOperation(props),
    [nativeDbSymbol]: nativeDb,
  };
  return { db: db as IModelDb, nativeDb };
}

function makeCommand(events: string[]): { cmd: SolidModelingCommand; nativeDb: NativeDbDouble } {
  const { db, nativeDb } = makeFakeDb(events);
  return { cmd: new SolidModelingCommand(db, 'unit-test'), nativeDb };
}

async function captureRejection(promise: Promise<unknown>): Promise<{ key?: string; message?: string }> {
  try {
    await promise;
  } catch (err: any) {
    return { key: err?.iTwinErrorId?.key, message: String(err?.message) };
  }
  throw new Error('expected rejection');
}

beforeEach(() => {
  EditCommandAdmin.resetForTest();
  // X-07: keep the runtime identity matched so capability tests stay focused.
  _setPSBRepRuntimeNativeProviderForTesting(() => matchingPSBRepRuntime);
});

afterEach(() => {
  _setPSBRepRuntimeNativeProviderForTesting();
});

const malformedParams: ReadonlyArray<readonly [string, unknown]> = [
  ['missing params', undefined],
  ['null params', null],
  ['array params', [{ type: SubEntityType.Edge, id: 1 }]],
  ['missing subEntities', {}],
  ['null subEntities', { subEntities: null }],
  ['boolean subEntities', { subEntities: true }],
  ['string subEntities', { subEntities: 'edge' }],
  ['nested array subEntities', { subEntities: [[{ type: SubEntityType.Edge, id: 1 }]] }],
  ['missing type', { subEntities: { id: 1 } }],
  ['string type', { subEntities: { type: '1', id: 1 } }],
  ['null type', { subEntities: { type: null, id: 1 } }],
  ['boolean type', { subEntities: { type: true, id: 1 } }],
  ['unknown enum type', { subEntities: { type: 99, id: 1 } }],
  ['vertex type', { subEntities: { type: SubEntityType.Vertex, id: 1 } }],
  ['missing id', { subEntities: { type: SubEntityType.Edge } }],
  ['string id', { subEntities: { type: SubEntityType.Edge, id: '1' } }],
  ['fractional id', { subEntities: { type: SubEntityType.Edge, id: 1.5 } }],
  ['null entry', { subEntities: [null] }],
  ['boolean entry', { subEntities: [true] }],
  ['empty array', { subEntities: [] }],
  ['unknown entry key', { subEntities: { type: SubEntityType.Edge, id: 1, smuggled: true } }],
  ['unknown params key', { subEntities: { type: SubEntityType.Edge, id: 1 }, smuggled: true }],
];

describe('deleteSubEntities direct command is an edge-only strict whitelist', () => {
  for (const [label, params] of malformedParams) {
    it(`rejects malformed params (${label}) with blocked-unknown-capability before native/transaction`, async () => {
      const events: string[] = [];
      const { cmd, nativeDb } = makeCommand(events);

      const err = await captureRejection(
        (cmd as any).deleteSubEntities('0x1', params, { writeChanges: true }),
      );

      expect(err.key, label).toBe('blocked-unknown-capability');
      expect(err.message, label).toMatch(/^blocked-unknown-capability: /);
      expect(events, label).toEqual([]);
      expect(nativeDb.elementGeometryCacheOperation, label).not.toHaveBeenCalled();
      expect(cmd.isTxnActive, label).toBe(false);
    });
  }

  it('rejects a face in the single-object form with blocked-kernel', async () => {
    const events: string[] = [];
    const { cmd, nativeDb } = makeCommand(events);

    const err = await captureRejection(
      cmd.deleteSubEntities('0x1', { subEntities: { type: SubEntityType.Face, id: 4 } }, { writeChanges: true }),
    );

    expect(err.key).toBe('blocked-kernel');
    expect(events).toEqual([]);
    expect(nativeDb.elementGeometryCacheOperation).not.toHaveBeenCalled();
  });

  it('rejects a face mixed into an edge array with blocked-kernel', async () => {
    const events: string[] = [];
    const { cmd, nativeDb } = makeCommand(events);

    const err = await captureRejection(
      cmd.deleteSubEntities('0x1', {
        subEntities: [
          { type: SubEntityType.Edge, id: 1 },
          { type: SubEntityType.Face, id: 2 },
        ],
      }, { writeChanges: true }),
    );

    expect(err.key).toBe('blocked-kernel');
    expect(events).toEqual([]);
    expect(nativeDb.elementGeometryCacheOperation).not.toHaveBeenCalled();
  });

  it('prefers blocked-kernel when a face appears alongside a malformed entry', async () => {
    const events: string[] = [];
    const { cmd, nativeDb } = makeCommand(events);

    const err = await captureRejection(
      cmd.deleteSubEntities('0x1', {
        subEntities: [
          { type: SubEntityType.Edge, id: 'bad' },
          { type: SubEntityType.Face, id: 2 },
        ],
      }, { writeChanges: true }),
    );

    expect(err.key).toBe('blocked-kernel');
    expect(events).toEqual([]);
    expect(nativeDb.elementGeometryCacheOperation).not.toHaveBeenCalled();
  });

  it('keeps a legal edge request on the native path exactly once', async () => {
    const events: string[] = [];
    const { cmd, nativeDb } = makeCommand(events);

    const result = await cmd.deleteSubEntities('0x1', { subEntities: { type: SubEntityType.Edge, id: 3 } }, {});
    expect(result).toEqual({});
    expect(events).toEqual(['elementGeometryCacheOperation:22']);
    expect(nativeDb.elementGeometryCacheOperation).toHaveBeenCalledTimes(1);
  });

  it('keeps a legal edge array (with optional index) on the native path exactly once', async () => {
    const events: string[] = [];
    const { cmd, nativeDb } = makeCommand(events);

    await cmd.deleteSubEntities('0x1', {
      subEntities: [{ type: SubEntityType.Edge, id: 3, index: 0 }, { type: SubEntityType.Edge, id: 4 }],
    }, {});

    expect(events).toEqual(['elementGeometryCacheOperation:22']);
    expect(nativeDb.elementGeometryCacheOperation).toHaveBeenCalledTimes(1);
  });
});

describe('deleteSubEntities IPC policy extracts the real callMethod signature', () => {
  const edgeParams = { subEntities: { type: SubEntityType.Edge, id: 3 } };

  it('rejects missing/malformed call arguments at the policy stage, before any active command is needed', async () => {
    const handler = new EditorAppHandler();
    const cases: ReadonlyArray<readonly [string, unknown[]]> = [
      ['no args', []],
      ['id only', ['0x1']],
      ['non-string id', [123, edgeParams, {}]],
      ['null opts', ['0x1', edgeParams, null]],
      ['array opts', ['0x1', edgeParams, []]],
      ['string opts', ['0x1', edgeParams, 'write']],
      ['too many args', ['0x1', edgeParams, {}, {}]],
    ];

    for (const [label, args] of cases) {
      const err = await captureRejection((handler.callMethod as any)('deleteSubEntities', ...args));
      expect(err.key, label).toBe('blocked-unknown-capability');
      expect(err.message, label).toMatch(/^blocked-unknown-capability: /);
    }
  });

  it('rejects malformed sub-entity params before the write gate and native dispatch', async () => {
    const events: string[] = [];
    const { cmd, nativeDb } = makeCommand(events);
    const writeGate = vi.fn();
    EditCommandAdmin.setWriteGuard({ beforeWrite: writeGate });
    await EditCommandAdmin.runCommandFor(EditCommandAdmin.defaultOwnerKey, cmd);

    for (const [label, params] of malformedParams) {
      const err = await captureRejection(
        new EditorAppHandler().callMethod('deleteSubEntities', '0x1', params, { writeChanges: true }),
      );
      expect(err.key, label).toBe('blocked-unknown-capability');
    }

    expect(writeGate).not.toHaveBeenCalled();
    expect(events).toEqual([]);
    expect(nativeDb.elementGeometryCacheOperation).not.toHaveBeenCalled();
  });

  it('rejects a face before the write gate and native dispatch', async () => {
    const events: string[] = [];
    const { cmd } = makeCommand(events);
    const writeGate = vi.fn();
    EditCommandAdmin.setWriteGuard({ beforeWrite: writeGate });
    await EditCommandAdmin.runCommandFor(EditCommandAdmin.defaultOwnerKey, cmd);

    const err = await captureRejection(
      new EditorAppHandler().callMethod('deleteSubEntities', '0x1', { subEntities: { type: SubEntityType.Face, id: 4 } }, { writeChanges: true }),
    );

    expect(err.key).toBe('blocked-kernel');
    expect(writeGate).not.toHaveBeenCalled();
    expect(events).toEqual([]);
  });

  it('keeps a legal edge IPC call on the native path exactly once', async () => {
    const events: string[] = [];
    const { cmd } = makeCommand(events);
    const writeGate = vi.fn();
    EditCommandAdmin.setWriteGuard({ beforeWrite: writeGate });
    await EditCommandAdmin.runCommandFor(EditCommandAdmin.defaultOwnerKey, cmd);

    const result = await new EditorAppHandler().callMethod('deleteSubEntities', '0x1', edgeParams, {});
    expect(result).toEqual({});
    expect(writeGate).not.toHaveBeenCalled(); // opts without writeChanges
    expect(events).toEqual(['elementGeometryCacheOperation:22']);
  });

  it('declares the edge-only policy', () => {
    expect(EDIT_IPC_METHOD_POLICY.deleteSubEntities).toBe('edge-only');
  });
});

describe('parseEdgeOnlyDeleteSubEntities / findBlockedDeleteSubEntitiesCall', () => {
  it('accepts single and array edge forms and normalizes to an array', () => {
    const single = parseEdgeOnlyDeleteSubEntities({ subEntities: { type: SubEntityType.Edge, id: 3 } });
    expect(single).toEqual({ allowed: true, subEntities: [{ type: SubEntityType.Edge, id: 3 }] });

    const array = parseEdgeOnlyDeleteSubEntities({
      subEntities: [{ type: SubEntityType.Edge, id: 3, index: 0 }, { type: SubEntityType.Edge, id: 4 }],
    });
    expect(array).toEqual({
      allowed: true,
      subEntities: [{ type: SubEntityType.Edge, id: 3, index: 0 }, { type: SubEntityType.Edge, id: 4 }],
    });
  });

  it('classifies a face as blocked-kernel and every malformed shape as blocked-unknown-capability', () => {
    expect(parseEdgeOnlyDeleteSubEntities({ subEntities: { type: SubEntityType.Face, id: 1 } }))
      .toEqual({ allowed: false, code: 'blocked-kernel' });
    for (const [, params] of malformedParams)
      expect(parseEdgeOnlyDeleteSubEntities(params), JSON.stringify(params)).toEqual({ allowed: false, code: 'blocked-unknown-capability' });
  });

  it('finds blocked calls from the actual (id, params, opts) signature only', () => {
    expect(findBlockedDeleteSubEntitiesCall(['0x1', { subEntities: { type: SubEntityType.Edge, id: 1 } }, {}])).toBeUndefined();
    expect(findBlockedDeleteSubEntitiesCall(['0x1', { subEntities: { type: SubEntityType.Face, id: 1 } }, {}])).toBe('blocked-kernel');
    expect(findBlockedDeleteSubEntitiesCall(['0x1'])).toBe('blocked-unknown-capability');
    expect(findBlockedDeleteSubEntitiesCall([1, { subEntities: { type: SubEntityType.Edge, id: 1 } }, {}])).toBe('blocked-unknown-capability');
    expect(findBlockedDeleteSubEntitiesCall(['0x1', { subEntities: { type: SubEntityType.Edge, id: 1 } }, null])).toBe('blocked-unknown-capability');
  });
});
