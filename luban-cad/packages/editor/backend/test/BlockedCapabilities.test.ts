/*---------------------------------------------------------------------------------------------
* Copyright (c) LubanCAD. All rights reserved.
* Licensed under the MIT License.
*
* N3 public-boundary fail-closed tests (native-gate handoff 2026-12-06).
*
* All blocked public entries must reject with the native stable codes
* (`blocked-license`, `blocked-kernel`, `blocked-unknown-capability`) before
* any native geometry call, transaction, OpLog row or write-gate invocation.
* DeleteSubEntities stays legal for edges.
*--------------------------------------------------------------------------------------------*/

import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import type { IModelDb } from '@itwin/core-backend';
import { SubEntityType } from '@itwin/editor-common';
import { EDIT_IPC_METHOD_POLICY } from '@itwin/editor-common';
import { BasicManipulationCommand, OPERATION_CAPABILITY_POLICY, OperationType, SolidModelingCommand } from '../src/EditBuiltInCommand';
import { EditCommand, EditCommandAdmin, EditorAppHandler } from '../src/EditCommand';
import {
  CHECKED_IN_PSBREP_BASELINE_OPERATION_COUNT, CHECKED_IN_PSBREP_BASELINE_OPERATIONS, CHECKED_IN_PSBREP_BASELINE_VERSION,
  _setPSBRepRuntimeNativeProviderForTesting,
  assertOperationTypeMatchesBaseline, validateOperationTypeAgainstBaseline,
} from '../src/NativeInterfaceContract';
import { matchingPSBRepRuntime } from './psbrep-runtime-fixture';

const nativeDbSymbol = Symbol.for('nativeDb_core-backend_INTERNAL_ONLY_DO_NOT_USE');

interface NativeDbDouble {
  elementGeometryCacheOperation: ReturnType<typeof vi.fn>;
  updateElementGeometryCache: ReturnType<typeof vi.fn>;
  createBRepGeometry: ReturnType<typeof vi.fn>;
}

/** Synthetic native db: records every native entry, never touches a kernel. */
function makeFakeDb(events: string[], opts?: { nativeReturnsNoGeometry?: boolean }): { db: IModelDb; nativeDb: NativeDbDouble } {
  const nativeDb: NativeDbDouble = {
    elementGeometryCacheOperation: vi.fn((props: any) => {
      events.push(`elementGeometryCacheOperation:${props.op}`);
      if (!opts?.nativeReturnsNoGeometry) {
        props.onGeometry?.({
          entryArray: [{ opcode: 1 }],
          categoryId: '0x1',
          bbox: { low: [0, 0, 0], high: [1, 1, 1] },
        });
      }
      return 0; // BentleyStatus.SUCCESS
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

/** Assert rejection with an exact ITwinError stable code and message prefix. */
async function expectBlocked(promise: Promise<unknown>, key: string): Promise<void> {
  let rejected = false;
  try {
    await promise;
  } catch (err: any) {
    rejected = true;
    expect(err?.iTwinErrorId?.key, `stable code for ${key}`).toBe(key);
    expect(String(err?.message)).toMatch(new RegExp(`^${key}: `));
  }
  expect(rejected, `expected rejection with ${key}`).toBe(true);
}

function makeCommand(events: string[], opts?: { nativeReturnsNoGeometry?: boolean }): { cmd: SolidModelingCommand; nativeDb: NativeDbDouble } {
  const { db, nativeDb } = makeFakeDb(events, opts);
  return { cmd: new SolidModelingCommand(db, 'unit-test'), nativeDb };
}

beforeEach(() => {
  EditCommandAdmin.resetForTest();
  // X-07: these tests exercise capability gates, not the runtime handshake;
  // install a matching addon identity so allowed ops still dispatch.
  _setPSBRepRuntimeNativeProviderForTesting(() => matchingPSBRepRuntime);
});

afterEach(() => {
  _setPSBRepRuntimeNativeProviderForTesting();
});

describe('ThickenSheets fail-closed (blocked-license)', () => {
  it('direct backend method rejects before any native call or transaction', async () => {
    const events: string[] = [];
    const { cmd, nativeDb } = makeCommand(events);

    await expectBlocked(
      cmd.thickenSheets('0x1', { front: 0.1, back: 0 }, { writeChanges: true }),
      'blocked-license',
    );

    expect(events).toEqual([]);
    expect(nativeDb.elementGeometryCacheOperation).not.toHaveBeenCalled();
    expect(nativeDb.updateElementGeometryCache).not.toHaveBeenCalled();
    expect(nativeDb.createBRepGeometry).not.toHaveBeenCalled();
    expect(cmd.isTxnActive).toBe(false);
  });

  it('IPC callMethod rejects before the write gate or any native call', async () => {
    const events: string[] = [];
    const { cmd, nativeDb } = makeCommand(events);
    const writeGate = vi.fn();
    EditCommandAdmin.setWriteGuard({ beforeWrite: writeGate });
    await EditCommandAdmin.runCommandFor(EditCommandAdmin.defaultOwnerKey, cmd);

    await expectBlocked(
      new EditorAppHandler().callMethod('thickenSheets', '0x1', { front: 0.1, back: 0 }, { writeChanges: true }),
      'blocked-license',
    );

    expect(writeGate).not.toHaveBeenCalled();
    expect(events).toEqual([]);
    expect(nativeDb.elementGeometryCacheOperation).not.toHaveBeenCalled();
  });

  it('rejects with blocked-license even when no command is active (policy runs first)', async () => {
    await expectBlocked(
      new EditorAppHandler().callMethod('thickenSheets', '0x1', { front: 0.1, back: 0 }, { writeChanges: true }),
      'blocked-license',
    );
  });
});

describe('DeleteSubEntities face fail-closed (blocked-kernel) / edge remains legal', () => {
  it('direct backend method rejects a single face before any native call', async () => {
    const events: string[] = [];
    const { cmd } = makeCommand(events);

    await expectBlocked(
      cmd.deleteSubEntities('0x1', { subEntities: { type: SubEntityType.Face, id: 4 } }, { writeChanges: true }),
      'blocked-kernel',
    );

    expect(events).toEqual([]);
    expect(cmd.isTxnActive).toBe(false);
  });

  it('direct backend method rejects any face in an array before any native call', async () => {
    const events: string[] = [];
    const { cmd } = makeCommand(events);

    await expectBlocked(
      cmd.deleteSubEntities('0x1', {
        subEntities: [
          { type: SubEntityType.Edge, id: 1 },
          { type: SubEntityType.Face, id: 2 },
        ],
      }, { writeChanges: true }),
      'blocked-kernel',
    );

    expect(events).toEqual([]);
  });

  it('IPC callMethod rejects a face for single object and array forms, before the write gate', async () => {
    const events: string[] = [];
    const { cmd } = makeCommand(events);
    const writeGate = vi.fn();
    EditCommandAdmin.setWriteGuard({ beforeWrite: writeGate });
    await EditCommandAdmin.runCommandFor(EditCommandAdmin.defaultOwnerKey, cmd);

    await expectBlocked(
      new EditorAppHandler().callMethod('deleteSubEntities', '0x1', { subEntities: { type: SubEntityType.Face, id: 4 } }, { writeChanges: true }),
      'blocked-kernel',
    );
    await expectBlocked(
      new EditorAppHandler().callMethod('deleteSubEntities', '0x1', { subEntities: [{ type: SubEntityType.Face, id: 4 }] }, { writeChanges: true }),
      'blocked-kernel',
    );

    expect(writeGate).not.toHaveBeenCalled();
    expect(events).toEqual([]);
  });

  it('edge-only requests still dispatch exactly once (op 22)', async () => {
    const events: string[] = [];
    const { cmd, nativeDb } = makeCommand(events);

    const result = await cmd.deleteSubEntities('0x1', { subEntities: { type: SubEntityType.Edge, id: 3 } }, {});
    expect(result).toEqual({});
    expect(events).toEqual(['elementGeometryCacheOperation:22']);
    expect(nativeDb.elementGeometryCacheOperation).toHaveBeenCalledTimes(1);
  });

  it('edge-only IPC requests still dispatch through callMethod', async () => {
    const events: string[] = [];
    const { cmd } = makeCommand(events);
    const writeGate = vi.fn();
    EditCommandAdmin.setWriteGuard({ beforeWrite: writeGate });
    await EditCommandAdmin.runCommandFor(EditCommandAdmin.defaultOwnerKey, cmd);

    const result = await new EditorAppHandler().callMethod(
      'deleteSubEntities', '0x1', { subEntities: [{ type: SubEntityType.Edge, id: 3 }] }, {},
    );
    expect(result).toEqual({});
    expect(writeGate).not.toHaveBeenCalled(); // opts without writeChanges
    expect(events).toEqual(['elementGeometryCacheOperation:22']);
  });
});

describe('operation policy and native-call failure honesty', () => {
  it('every numeric OperationType has a policy; blocked entries are exact', () => {
    const numericMembers = Object.keys(OperationType).filter((key) => !Number.isNaN(Number(key))).map(Number);
    expect(numericMembers).toHaveLength(CHECKED_IN_PSBREP_BASELINE_OPERATION_COUNT);
    for (const value of numericMembers) {
      const name = (OperationType as Record<number, string>)[value];
      expect((OPERATION_CAPABILITY_POLICY as Record<string, string>)[name], `policy for op ${value} ${name}`).toBeDefined();
    }
    expect(OPERATION_CAPABILITY_POLICY.ThickenSheets).toBe('blocked-license');
    expect(OPERATION_CAPABILITY_POLICY.DeleteSubEntity).toBe('edge-only');
  });

  it('unknown numeric op fails closed before native dispatch', async () => {
    const events: string[] = [];
    const { cmd } = makeCommand(events);

    await expectBlocked(
      (cmd as any).doElementGeometryOperation({ id: '0x1', op: 99 }, {}),
      'blocked-unknown-capability',
    );
    expect(events).toEqual([]);
  });

  it('a native operation that produces no geometry is an error, not a silent undefined', async () => {
    const events: string[] = [];
    const { cmd } = makeCommand(events, { nativeReturnsNoGeometry: true });

    await expect(cmd.booleanOperation('0x1', { mode: 0, tools: [] }, {})).rejects.toThrow(/element-geometry-operation-failed/);
    expect(events).toEqual(['elementGeometryCacheOperation:14']);
    expect(cmd.isTxnActive).toBe(false);
  });
});

describe('checked-in PSBRep baseline alignment (interfaceVersion 2 / 38 ops)', () => {
  it('publishes the checked-in manifest baseline and validates the TS OperationType against it', () => {
    expect(CHECKED_IN_PSBREP_BASELINE_VERSION).toBe(2);
    expect(CHECKED_IN_PSBREP_BASELINE_OPERATION_COUNT).toBe(38);
    expect(CHECKED_IN_PSBREP_BASELINE_OPERATIONS).toHaveLength(CHECKED_IN_PSBREP_BASELINE_OPERATION_COUNT);
    for (const { name, value } of CHECKED_IN_PSBREP_BASELINE_OPERATIONS)
      expect((OperationType as any)[name], `OperationType.${name}`).toBe(value);
    expect(validateOperationTypeAgainstBaseline(OperationType)).toEqual({ ok: true });
  });

  it('a drifted enum (new op without a manifest/baseline update) fails closed', () => {
    const drifted: any = { ...OperationType };
    drifted[38] = 'FutureOp';
    drifted.FutureOp = 38;

    expect(validateOperationTypeAgainstBaseline(drifted).ok).toBe(false);
    let thrown = false;
    try {
      assertOperationTypeMatchesBaseline(drifted);
    } catch (err: any) {
      thrown = true;
      expect(err?.iTwinErrorId?.key).toBe('blocked-unknown-capability');
      expect(String(err?.message)).toMatch(/^blocked-unknown-capability: /);
      // Accurate naming: this is a compile-time/baseline drift; the X-07
      // runtime handshake is a separate check against the loaded addon.
      expect(String(err?.message)).toMatch(/checked-in PSBRep baseline/);
      expect(String(err?.message)).toMatch(/runtime handshake cannot rescue/);
    }
    expect(thrown).toBe(true);
  });
});

describe('editor IPC method policy', () => {
  it('classifies every policy entry against a real command method', () => {
    for (const name of Object.keys(EDIT_IPC_METHOD_POLICY)) {
      const method = (SolidModelingCommand.prototype as any)[name]
        ?? (BasicManipulationCommand.prototype as any)[name]
        ?? (EditCommand.prototype as any)[name];
      expect(typeof method, `policy entry ${name} must resolve to a command method`).toBe('function');
    }
  });

  it('blocks thickenSheets and face delete, allows lifecycle and basic methods', () => {
    expect(EDIT_IPC_METHOD_POLICY.thickenSheets).toBe('blocked-license');
    expect(EDIT_IPC_METHOD_POLICY.deleteSubEntities).toBe('edge-only');
    expect(EDIT_IPC_METHOD_POLICY.ping).toBe('allowed');
    expect(EDIT_IPC_METHOD_POLICY.requestFinish).toBe('allowed');
    expect(EDIT_IPC_METHOD_POLICY.deleteElements).toBe('allowed');
  });

  it('no translator/interop/healing IPC method is allowed', () => {
    for (const [name, policy] of Object.entries(EDIT_IPC_METHOD_POLICY)) {
      if (/(step|iges|parasolid|interop|heal)/i.test(name))
        expect(policy, name).toBe('blocked-license');
    }
  });

  it('unknown IPC methods fail closed instead of dispatching', async () => {
    await expectBlocked(new EditorAppHandler().callMethod('futureNativeOp'), 'blocked-unknown-capability');
  });
});
