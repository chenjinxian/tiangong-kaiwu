/*---------------------------------------------------------------------------------------------
* Copyright (c) LubanCAD. All rights reserved.
* Licensed under the MIT License.
*
* Task 3: editor IPC `getFaceMassProperties` on native PSBRep op 38.
*
* Contract:
*  - read-only / non-writing: allowed in EDIT_IPC_METHOD_POLICY and in
*    NON_WRITING_METHODS, so `callMethod` never runs the write gate;
*  - the DTO is passed through verbatim (area m^2, centroid m, faceId is the
*    1-based api_get_faces order index, surfacePlanar is surface-type only);
*  - a missing native op (pre-op-38 addon) fails closed: undefined result, no
*    fallback to another op and no synthesized values;
*  - a two-body element fails closed: the native op rejects it (ERROR, no
*    result callback) and the editor must return undefined rather than join an
*    ambiguous faceId space.
*--------------------------------------------------------------------------------------------*/

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { IModelDb } from '@itwin/core-backend';
import type { FaceMassPropertiesProps } from '@itwin/editor-common';
import { EDIT_IPC_METHOD_POLICY } from '@itwin/editor-common';
import { OPERATION_CAPABILITY_POLICY, OperationType, SolidModelingCommand } from '../src/EditBuiltInCommand';
import { EditorAppHandler, EditCommandAdmin, isEditWriteMethod } from '../src/EditCommand';
import { _setPSBRepRuntimeNativeProviderForTesting } from '../src/NativeInterfaceContract';
import { matchingPSBRepRuntime } from './psbrep-runtime-fixture';

const MEASURE_FACE_MASS_PROPERTIES_OP = 38;

/** Native op 38 result: one planar, one curved, and one fail-closed face (world m/m^2). */
const SAMPLE_RESULT: FaceMassPropertiesProps[] = [
  {
    faceId: 1,
    measurable: true,
    surfacePlanar: true,
    effectiveChordTolerance: 1e-3,
    area: 4,
    areaRelativeError: 0,
    centroid: { x: 1, y: 2, z: 3 },
    centroidError: 1e-12,
  },
  {
    faceId: 2,
    measurable: true,
    surfacePlanar: false,
    effectiveChordTolerance: 1e-3,
    area: 2.5,
    areaRelativeError: 4e-4,
    centroid: { x: -0.5, y: 0.25, z: 1 },
    centroidError: 2e-4,
  },
  {
    faceId: 3,
    measurable: false,
    surfacePlanar: false,
    effectiveChordTolerance: 1e-3,
    area: 0,
    areaRelativeError: 0,
    centroid: { x: 0, y: 0, z: 0 },
    centroidError: 0,
  },
];

type Op38Behavior =
  /** A single-body element; native measures and invokes onResult. */
  | 'single-body'
  /** Pre-op-38 addon: the op is absent and no result callback runs. */
  | 'missing-op'
  /** Multi-body element: native op 38 fails closed (ERROR, no callback). */
  | 'two-body';

interface NativeCall {
  op: number;
  params: Record<string, unknown>;
}

/** Synthetic native db: models op 38's SUCCESS-with-callback vs ERROR-no-callback contract. */
function makeFakeDb(behavior: Op38Behavior): { db: IModelDb; calls: NativeCall[]; nativeDb: { elementGeometryCacheOperation: ReturnType<typeof vi.fn> } } {
  const calls: NativeCall[] = [];
  const nativeDb = {
    elementGeometryCacheOperation: vi.fn((props: any) => {
      const params = { ...(props.params ?? {}) };
      delete params.onResult;
      calls.push({ op: props.op, params });

      if (MEASURE_FACE_MASS_PROPERTIES_OP !== props.op)
        return 0; // Other ops are not expected in these tests.

      // Native op 38 fails closed with ERROR and no result callback when the
      // element has more than one body (or when the op is missing entirely).
      if ('single-body' !== behavior)
        return 1; // BentleyStatus.ERROR

      props.params.onResult(SAMPLE_RESULT.map((item) => ({ ...item, centroid: { ...item.centroid } })));
      return 0; // BentleyStatus.SUCCESS
    }),
    updateElementGeometryCache: vi.fn(() => ({ status: 0 })),
    createBRepGeometry: vi.fn(() => 0),
  };
  const db: any = {
    key: 'fake-imodel',
    openMode: 0,
    isReadonly: false,
    isBriefcaseDb: () => false,
    clearCaches: () => undefined,
    // Mirror the public core method the editor dispatches through.
    elementGeometryCacheOperation: (props: any) => nativeDb.elementGeometryCacheOperation(props),
  };
  return { db: db as IModelDb, calls, nativeDb };
}

function makeCommand(behavior: Op38Behavior): { cmd: SolidModelingCommand; calls: NativeCall[]; nativeDb: { elementGeometryCacheOperation: ReturnType<typeof vi.fn> } } {
  const { db, calls, nativeDb } = makeFakeDb(behavior);
  return { cmd: new SolidModelingCommand(db, 'face-mass-properties-test'), calls, nativeDb };
}

beforeEach(() => {
  EditCommandAdmin.resetForTest();
  // These tests exercise the op-38 IPC contract, not the X-07 handshake;
  // install a matching addon identity so the allowed op dispatches.
  _setPSBRepRuntimeNativeProviderForTesting(() => matchingPSBRepRuntime);
});

afterEach(() => {
  _setPSBRepRuntimeNativeProviderForTesting();
});

describe('getFaceMassProperties policy (allowed, non-writing)', () => {
  it('is an allowed editor IPC method classified as non-writing', () => {
    expect(EDIT_IPC_METHOD_POLICY.getFaceMassProperties).toBe('allowed');
    expect(isEditWriteMethod('getFaceMassProperties', ['0x1', { tolerance: 1e-3 }])).toBe(false);
  });

  it('pins PSBRep MeasureFaceMassProperties to op 38 and classifies it allowed', () => {
    expect(OperationType.MeasureFaceMassProperties).toBe(MEASURE_FACE_MASS_PROPERTIES_OP);
    expect((OperationType as Record<number, string>)[MEASURE_FACE_MASS_PROPERTIES_OP]).toBe('MeasureFaceMassProperties');
    expect(OPERATION_CAPABILITY_POLICY.MeasureFaceMassProperties).toBe('allowed');
  });
});

describe('getFaceMassProperties round-trip', () => {
  it('returns the native per-face array and forwards the chord tolerance', async () => {
    const { cmd, calls, nativeDb } = makeCommand('single-body');

    await expect(cmd.getFaceMassProperties('0x1', { tolerance: 0.005 })).resolves.toEqual(SAMPLE_RESULT);

    expect(nativeDb.elementGeometryCacheOperation).toHaveBeenCalledTimes(1);
    expect(calls).toHaveLength(1);
    expect(calls[0].op).toBe(MEASURE_FACE_MASS_PROPERTIES_OP);
    expect(calls[0].params.tolerance).toBe(0.005);
  });

  it('omits tolerance when opts are omitted so native applies its default', async () => {
    const { cmd, calls } = makeCommand('single-body');

    await expect(cmd.getFaceMassProperties('0x1')).resolves.toEqual(SAMPLE_RESULT);
    expect(calls).toHaveLength(1);
    expect(calls[0].params.tolerance).toBeUndefined();
  });

  it('round-trips through IPC callMethod without invoking the write gate', async () => {
    const { cmd, calls } = makeCommand('single-body');
    const writeGate = vi.fn();
    EditCommandAdmin.setWriteGuard({ beforeWrite: writeGate });
    await EditCommandAdmin.runCommandFor(EditCommandAdmin.defaultOwnerKey, cmd);

    const result = await new EditorAppHandler().callMethod('getFaceMassProperties', '0x1', { tolerance: 1e-3 });

    expect(result).toEqual(SAMPLE_RESULT);
    expect(writeGate).not.toHaveBeenCalled();
    expect(calls.map((call) => call.op)).toEqual([MEASURE_FACE_MASS_PROPERTIES_OP]);
  });
});

describe('getFaceMassProperties fail-closed', () => {
  it('missing native op (pre-op-38 addon) returns undefined with no fallback op', async () => {
    const { cmd, calls } = makeCommand('missing-op');

    await expect(cmd.getFaceMassProperties('0x1')).resolves.toBeUndefined();
    // Exactly one attempted op-38 dispatch; nothing is synthesized and no
    // other op is used as a silent fallback.
    expect(calls.map((call) => call.op)).toEqual([MEASURE_FACE_MASS_PROPERTIES_OP]);
  });

  it('two-body element fails closed instead of joining an ambiguous faceId space', async () => {
    const { cmd, calls } = makeCommand('two-body');

    await expect(cmd.getFaceMassProperties('0x1', { tolerance: 1e-3 })).resolves.toBeUndefined();
    expect(calls.map((call) => call.op)).toEqual([MEASURE_FACE_MASS_PROPERTIES_OP]);
  });
});
