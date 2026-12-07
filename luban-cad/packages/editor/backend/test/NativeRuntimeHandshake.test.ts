/*---------------------------------------------------------------------------------------------
* Copyright (c) LubanCAD. All rights reserved.
* Licensed under the MIT License.
*
* X-07: PSBRep native runtime version handshake at the editor backend boundary.
*
* `SolidModelingCommand.onStart` and the first native dispatch must query the
* loaded addon's PSBRep identity (getPSBRepInterfaceVersion / getPSBRepOperationCount /
* isPSBRepCompatible) and fail closed with `blocked-unknown-capability` - zero
* native ops - when the API is missing, throws, returns non-numbers, or disagrees
* with the checked-in baseline. A matched runtime still dispatches legal ops.
*--------------------------------------------------------------------------------------------*/

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IModelDb } from '@itwin/core-backend';
import { SolidModelingCommand } from '../src/EditBuiltInCommand';
import { EditCommandAdmin } from '../src/EditCommand';
import {
  CHECKED_IN_PSBREP_BASELINE_OPERATION_COUNT as BASELINE_OPERATION_COUNT,
  CHECKED_IN_PSBREP_BASELINE_VERSION as BASELINE_VERSION,
  _setPSBRepRuntimeNativeProviderForTesting,
  validatePSBRepRuntimeHandshakeAgainstBaseline,
} from '../src/NativeInterfaceContract';
import { matchingPSBRepRuntime } from './psbrep-runtime-fixture';

const nativeDbSymbol = Symbol.for('nativeDb_core-backend_INTERNAL_ONLY_DO_NOT_USE');

interface NativeDbDouble {
  elementGeometryCacheOperation: ReturnType<typeof vi.fn>;
  updateElementGeometryCache: ReturnType<typeof vi.fn>;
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
  };
  const db: any = {
    key: 'fake-imodel',
    openMode: 0,
    isReadonly: false,
    isBriefcaseDb: () => false,
    clearCaches: () => undefined,
    // Mirror the public core method the editor dispatches through.
    elementGeometryCacheOperation: (props: any) => nativeDb.elementGeometryCacheOperation(props),
    [nativeDbSymbol]: nativeDb,
  };
  return { db: db as IModelDb, nativeDb };
}

function makeCommand(events: string[]): { cmd: SolidModelingCommand; nativeDb: NativeDbDouble } {
  const { db, nativeDb } = makeFakeDb(events);
  return { cmd: new SolidModelingCommand(db, 'unit-test'), nativeDb };
}

async function captureError(fn: () => Promise<unknown> | unknown): Promise<any> {
  try {
    await fn();
  } catch (err) {
    return err;
  }
  throw new Error('expected rejection');
}

function expectBlockedHandshake(err: any): void {
  expect(err?.iTwinErrorId?.key).toBe('blocked-unknown-capability');
  expect(String(err?.message)).toMatch(/^blocked-unknown-capability: /);
  expect(String(err?.message)).toMatch(/native PSBRep runtime handshake failed/);
}

beforeEach(() => {
  EditCommandAdmin.resetForTest();
});

afterEach(() => {
  _setPSBRepRuntimeNativeProviderForTesting();
});

describe('SolidModelingCommand.onStart runtime handshake (X-07)', () => {
  it('fails closed on a runtime interfaceVersion mismatch with zero native ops', async () => {
    const events: string[] = [];
    const { cmd, nativeDb } = makeCommand(events);
    _setPSBRepRuntimeNativeProviderForTesting(() => ({
      ...matchingPSBRepRuntime,
      getPSBRepInterfaceVersion: () => BASELINE_VERSION + 1,
      isPSBRepCompatible: () => false,
    }));

    expectBlockedHandshake(await captureError(() => cmd.onStart()));

    expect(events).toEqual([]);
    expect(nativeDb.elementGeometryCacheOperation).not.toHaveBeenCalled();
    expect(nativeDb.updateElementGeometryCache).not.toHaveBeenCalled();
  });

  it('fails closed on a runtime operationCount mismatch with zero native ops', async () => {
    const events: string[] = [];
    const { cmd, nativeDb } = makeCommand(events);
    _setPSBRepRuntimeNativeProviderForTesting(() => ({
      ...matchingPSBRepRuntime,
      getPSBRepOperationCount: () => BASELINE_OPERATION_COUNT - 1,
    }));

    expectBlockedHandshake(await captureError(() => cmd.onStart()));

    expect(events).toEqual([]);
    expect(nativeDb.elementGeometryCacheOperation).not.toHaveBeenCalled();
  });

  it('fails closed when the addon lacks the handshake API (old binary)', async () => {
    const events: string[] = [];
    const { cmd, nativeDb } = makeCommand(events);
    _setPSBRepRuntimeNativeProviderForTesting(() => ({}));

    const err = await captureError(() => cmd.onStart());
    expectBlockedHandshake(err);
    expect(String(err.message)).toMatch(/does not expose/);

    expect(events).toEqual([]);
    expect(nativeDb.elementGeometryCacheOperation).not.toHaveBeenCalled();
  });

  it('fails closed on non-numeric or throwing handshake getters', async () => {
    for (const runtime of [
      { ...matchingPSBRepRuntime, getPSBRepInterfaceVersion: () => '2' },
      { ...matchingPSBRepRuntime, getPSBRepOperationCount: () => Number.NaN },
      { ...matchingPSBRepRuntime, getPSBRepInterfaceVersion: () => { throw new Error('boom'); } },
      { getPSBRepInterfaceVersion: () => BASELINE_VERSION }, // partial API
    ]) {
      const events: string[] = [];
      const { cmd, nativeDb } = makeCommand(events);
      _setPSBRepRuntimeNativeProviderForTesting(() => runtime);

      expectBlockedHandshake(await captureError(() => cmd.onStart()));

      expect(events).toEqual([]);
      expect(nativeDb.elementGeometryCacheOperation).not.toHaveBeenCalled();
    }
  });

  it('starts successfully when the runtime identity matches the baseline', async () => {
    const events: string[] = [];
    const { cmd } = makeCommand(events);
    _setPSBRepRuntimeNativeProviderForTesting(() => matchingPSBRepRuntime);

    await expect(cmd.onStart()).resolves.toBe(SolidModelingCommand.commandId);
    expect(events).toEqual([]);
  });
});

describe('first native dispatch runtime handshake without onStart (X-07)', () => {
  it('fails closed before the first geometry operation when the runtime mismatches', async () => {
    const events: string[] = [];
    const { cmd, nativeDb } = makeCommand(events);
    _setPSBRepRuntimeNativeProviderForTesting(() => ({
      ...matchingPSBRepRuntime,
      getPSBRepOperationCount: () => BASELINE_OPERATION_COUNT + 1,
    }));

    expectBlockedHandshake(await captureError(() => cmd.booleanOperation('0x1', { mode: 0, tools: [] }, {})));

    expect(events).toEqual([]);
    expect(nativeDb.elementGeometryCacheOperation).not.toHaveBeenCalled();
  });

  it('fails closed before geometry-cache population when the runtime is missing', async () => {
    const events: string[] = [];
    const { cmd, nativeDb } = makeCommand(events);
    _setPSBRepRuntimeNativeProviderForTesting(() => undefined);

    expectBlockedHandshake(await captureError(() => cmd.createElementGeometryCache('0x1')));

    expect(events).toEqual([]);
    expect(nativeDb.updateElementGeometryCache).not.toHaveBeenCalled();
  });

  it('dispatches a legal op once when the runtime matches', async () => {
    const events: string[] = [];
    const { cmd, nativeDb } = makeCommand(events);
    _setPSBRepRuntimeNativeProviderForTesting(() => matchingPSBRepRuntime);

    const result = await cmd.booleanOperation('0x1', { mode: 0, tools: [] }, {});

    expect(result).toEqual({});
    expect(events).toEqual(['elementGeometryCacheOperation:14']);
    expect(nativeDb.elementGeometryCacheOperation).toHaveBeenCalledTimes(1);
  });

  it('runs the handshake once per command instance (onStart satisfies the first dispatch)', async () => {
    const events: string[] = [];
    const { cmd } = makeCommand(events);
    const provider = vi.fn(() => matchingPSBRepRuntime);
    _setPSBRepRuntimeNativeProviderForTesting(provider);

    await cmd.onStart();
    await cmd.booleanOperation('0x1', { mode: 0, tools: [] }, {});
    await cmd.booleanOperation('0x1', { mode: 0, tools: [] }, {});

    expect(provider).toHaveBeenCalledTimes(1);
    expect(events).toEqual(['elementGeometryCacheOperation:14', 'elementGeometryCacheOperation:14']);
  });
});

describe('runtime handshake validation result', () => {
  it('reports a matched addon as ok and an old addon as missingApi', () => {
    expect(validatePSBRepRuntimeHandshakeAgainstBaseline(matchingPSBRepRuntime)).toEqual({
      ok: true,
      interfaceVersion: BASELINE_VERSION,
      operationCount: BASELINE_OPERATION_COUNT,
    });

    const oldAddon = validatePSBRepRuntimeHandshakeAgainstBaseline({});
    expect(oldAddon.ok).toBe(false);
    if (!oldAddon.ok)
      expect(oldAddon.missingApi).toBe(true);
  });
});
