/*---------------------------------------------------------------------------------------------
* Copyright (c) LubanCAD. All rights reserved.
* Licensed under the MIT License.
*
* ADR-TOPOLOGY-ID-CARDINALITY-2026-12-07: PSBRep op32/33/36 cardinality at the
* editor boundary.
*
* Native defaults to Cardinality::Unique and fails closed on a multi-carrier
* topology id unless the request opts into `allowMultiple: true` (Any). The
* editor wrappers must:
*  - forward the caller's `allowMultiple` choice on the wire;
*  - keep `facesFromId`/`edgesFromId` strict by default and surface a stable
*    `ambiguous-topology-id` error instead of silently returning undefined;
*  - keep `edgesFromOwnId`'s documented split-piece set semantics by default;
*  - propagate the native `matchCount`/`cardinality` metadata.
*
* The fake native double models the real op behavior: strict multi-carrier and
* missing both return ERROR without invoking onResult; Any multi-carrier
* invokes onResult with the full set + matchCount + cardinality.
*--------------------------------------------------------------------------------------------*/

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IModelDb } from '@itwin/core-backend';
import { OperationType, SolidModelingCommand } from '../src/EditBuiltInCommand';
import { EditCommandAdmin } from '../src/EditCommand';
import { _setPSBRepRuntimeNativeProviderForTesting } from '../src/NativeInterfaceContract';
import { matchingPSBRepRuntime } from './psbrep-runtime-fixture';

interface NativeCall {
  op: number;
  params: Record<string, unknown>;
}

interface NativeBehavior {
  /** Cache sub-entity ids the op resolves for this element, per operation. */
  matches: Partial<Record<number, Array<string | number>>>;
  /** Omit matchCount/cardinality to model an older native binary. */
  omitMetadata?: boolean;
}

interface NativeDouble {
  elementGeometryCacheOperation: ReturnType<typeof vi.fn>;
  calls: NativeCall[];
}

function makeFakeDb(behavior: NativeBehavior): { db: IModelDb; native: NativeDouble } {
  const calls: NativeCall[] = [];
  const native: NativeDouble = {
    calls,
    elementGeometryCacheOperation: vi.fn((props: any) => {
      const params = { ...(props.params ?? {}) };
      const onResult = params.onResult;
      delete params.onResult;
      calls.push({ op: props.op, params });

      const ids = (behavior.matches[props.op] ?? []).map(String);
      const allowMultiple = true === params.allowMultiple;

      // Native op32/33/36 contract: missing and strict multi-carrier both fail
      // closed with ERROR and no result callback; Any returns every match.
      if (0 === ids.length || (!allowMultiple && ids.length > 1))
        return 1; // BentleyStatus.ERROR

      const info: Record<string, unknown> = { subEntityIds: ids };
      if (!behavior.omitMetadata) {
        info.matchCount = ids.length;
        info.cardinality = allowMultiple ? 'any' : 'unique';
      }
      if ('function' === typeof onResult)
        onResult(info);
      return 0; // BentleyStatus.SUCCESS
    }),
  };

  const db: any = {
    key: 'fake-imodel',
    openMode: 0,
    isReadonly: false,
    isBriefcaseDb: () => false,
    clearCaches: () => undefined,
    // Mirror the public core method the editor dispatches through.
    elementGeometryCacheOperation: (props: any) => native.elementGeometryCacheOperation(props),
  };
  return { db: db as IModelDb, native };
}

function makeCommand(behavior: NativeBehavior): { cmd: SolidModelingCommand; native: NativeDouble } {
  const { db, native } = makeFakeDb(behavior);
  return { cmd: new SolidModelingCommand(db, 'topology-cardinality-test'), native };
}

async function captureError(fn: () => Promise<unknown> | unknown): Promise<any> {
  try {
    await fn();
  } catch (err) {
    return err;
  }
  throw new Error('expected rejection');
}

beforeEach(() => {
  EditCommandAdmin.resetForTest();
  // These tests exercise cardinality, not the X-07 handshake; install a
  // matching addon identity so legal ops still dispatch.
  _setPSBRepRuntimeNativeProviderForTesting(() => matchingPSBRepRuntime);
});

afterEach(() => {
  _setPSBRepRuntimeNativeProviderForTesting();
});

describe('op32 facesFromId cardinality (strict default)', () => {
  it('sends allowMultiple:false by default and returns the single match', async () => {
    const { cmd, native } = makeCommand({ matches: { [OperationType.FacesFromId]: [11] } });

    await expect(cmd.facesFromId('0x1', 1, 2)).resolves.toEqual(['11']);
    expect(native.calls).toHaveLength(1);
    expect(native.calls[0].params.allowMultiple).toBe(false);
  });

  it('strict multi-carrier rejects with the stable ambiguous-topology-id code (no partial set)', async () => {
    const { cmd, native } = makeCommand({ matches: { [OperationType.FacesFromId]: [11, 12] } });

    const err = await captureError(() => cmd.facesFromId('0x1', 1, 2));
    expect(err?.iTwinErrorId?.key).toBe('ambiguous-topology-id');
    expect(String(err?.message)).toMatch(/^ambiguous-topology-id: /);
    // Strict dispatch failed => one Any probe classified the ambiguity.
    expect(native.calls.map((call) => call.params.allowMultiple)).toEqual([false, true]);
  });

  it('strict missing stays the ordinary undefined answer (probe also finds nothing)', async () => {
    const { cmd, native } = makeCommand({ matches: {} });

    await expect(cmd.facesFromId('0x1', 9, 9)).resolves.toBeUndefined();
    expect(native.calls.map((call) => call.params.allowMultiple)).toEqual([false, true]);
  });

  it('opts into the full split set with allowMultiple:true', async () => {
    const { cmd, native } = makeCommand({ matches: { [OperationType.FacesFromId]: [11, 12] } });

    await expect(cmd.facesFromId('0x1', 1, 2, { allowMultiple: true })).resolves.toEqual(['11', '12']);
    expect(native.calls).toHaveLength(1);
    expect(native.calls[0].params.allowMultiple).toBe(true);
  });
});

describe('resolveTopologyIds metadata propagation', () => {
  it('returns native matchCount/cardinality for a strict unique lookup', async () => {
    const { cmd } = makeCommand({ matches: { [OperationType.FacesFromId]: [11] } });

    await expect(cmd.resolveTopologyIds('0x1', { kind: 'face', nodeId: 1, entityId: 2 })).resolves.toEqual({
      status: 'resolved',
      match: { subEntityIds: ['11'], matchCount: 1, cardinality: 'unique' },
    });
  });

  it('returns the full set and cardinality "any" when set semantics are requested', async () => {
    const { cmd } = makeCommand({ matches: { [OperationType.FacesFromId]: [11, 12] } });

    await expect(cmd.resolveTopologyIds('0x1', { kind: 'face', nodeId: 1, entityId: 2 }, { allowMultiple: true })).resolves.toEqual({
      status: 'resolved',
      match: { subEntityIds: ['11', '12'], matchCount: 2, cardinality: 'any' },
    });
  });

  it('surfaces strict ambiguity as status "ambiguous" instead of throwing', async () => {
    const { cmd } = makeCommand({ matches: { [OperationType.FacesFromId]: [11, 12] } });

    await expect(cmd.resolveTopologyIds('0x1', { kind: 'face', nodeId: 1, entityId: 2 })).resolves.toEqual({
      status: 'ambiguous',
      matchCount: 2,
    });
  });

  it('falls back to ids.length and the requested cardinality when native omits metadata', async () => {
    const { cmd } = makeCommand({ matches: { [OperationType.EdgesFromOwnId]: ['101', '102'] }, omitMetadata: true });

    await expect(cmd.resolveTopologyIds('0x1', { kind: 'edgeOwn', nodeId: 1, entityId: 3 }, { allowMultiple: true })).resolves.toEqual({
      status: 'resolved',
      match: { subEntityIds: ['101', '102'], matchCount: 2, cardinality: 'any' },
    });
  });

  it('rejects an edgePair query without exactly two faceIds before native dispatch', async () => {
    const { cmd, native } = makeCommand({ matches: {} });

    const err = await captureError(() => cmd.resolveTopologyIds('0x1', { kind: 'edgePair', faceIds: [{ nodeId: 1, entityId: 2 }] }));
    expect(String(err?.message)).toMatch(/exactly 2 faceIds/);
    expect(native.calls).toHaveLength(0);
  });

  it('rejects an unknown query kind before native dispatch', async () => {
    const { cmd, native } = makeCommand({ matches: {} });

    const err = await captureError(() => cmd.resolveTopologyIds('0x1', { kind: 'future' } as any));
    expect(String(err?.message)).toMatch(/unknown query kind/);
    expect(native.calls).toHaveLength(0);
  });
});

describe('op33 edgesFromId cardinality', () => {
  it('is strict by default and returns a unique adjacent-face edge', async () => {
    const { cmd, native } = makeCommand({ matches: { [OperationType.EdgesFromId]: [201] } });

    await expect(cmd.edgesFromId('0x1', [{ nodeId: 1, entityId: 1 }, { nodeId: 1, entityId: 3 }])).resolves.toEqual(['201']);
    expect(native.calls).toHaveLength(1);
    expect(native.calls[0].params.allowMultiple).toBe(false);
  });

  it('returns every split piece with allowMultiple:true', async () => {
    const { cmd, native } = makeCommand({ matches: { [OperationType.EdgesFromId]: [201, 202] } });

    await expect(cmd.edgesFromId('0x1', [{ nodeId: 1, entityId: 1 }, { nodeId: 1, entityId: 3 }], { allowMultiple: true }))
      .resolves.toEqual(['201', '202']);
    expect(native.calls[0].params.allowMultiple).toBe(true);
  });

  it('strict multi-carrier rejects with ambiguous-topology-id', async () => {
    const { cmd } = makeCommand({ matches: { [OperationType.EdgesFromId]: [201, 202] } });

    const err = await captureError(() => cmd.edgesFromId('0x1', [{ nodeId: 1, entityId: 1 }, { nodeId: 1, entityId: 3 }]));
    expect(err?.iTwinErrorId?.key).toBe('ambiguous-topology-id');
  });
});

describe('op36 edgesFromOwnId cardinality', () => {
  it('defaults to set semantics (backward-compatible split-piece contract)', async () => {
    const { cmd, native } = makeCommand({ matches: { [OperationType.EdgesFromOwnId]: [101, 102] } });

    await expect(cmd.edgesFromOwnId('0x1', 1, 2)).resolves.toEqual(['101', '102']);
    expect(native.calls).toHaveLength(1);
    expect(native.calls[0].params.allowMultiple).toBe(true);
  });

  it('explicit allowMultiple:false restores strict Unique and rejects a split set', async () => {
    const { cmd, native } = makeCommand({ matches: { [OperationType.EdgesFromOwnId]: [101, 102] } });

    const err = await captureError(() => cmd.edgesFromOwnId('0x1', 1, 2, { allowMultiple: false }));
    expect(err?.iTwinErrorId?.key).toBe('ambiguous-topology-id');
    expect(native.calls.map((call) => call.params.allowMultiple)).toEqual([false, true]);
  });

  it('missing own id stays undefined (with the default set-semantics request)', async () => {
    const { cmd, native } = makeCommand({ matches: {} });

    await expect(cmd.edgesFromOwnId('0x1', 9, 9)).resolves.toBeUndefined();
    expect(native.calls).toHaveLength(1);
    expect(native.calls[0].params.allowMultiple).toBe(true);
  });
});
