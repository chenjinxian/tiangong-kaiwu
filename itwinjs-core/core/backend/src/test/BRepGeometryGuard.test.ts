/*---------------------------------------------------------------------------------------------
* Copyright (c) Bentley Systems, Incorporated. All rights reserved.
* See LICENSE.md in the project root for license terms and full copyright notice.
*--------------------------------------------------------------------------------------------*/

import { assert } from "chai";
import type { BRepGeometryCreate } from "@itwin/core-common";
import { IModelDb } from "../IModelDb";
import { _clearNativePlatformForTesting, _setNativePlatformForTesting } from "../internal/NativePlatform";

// Internal core-backend symbol; reconstructing it keeps this test independent
// of package-internal import paths and avoids a StandaloneDb/native startup.
const nativeDbSymbol = Symbol.for("nativeDb_core-backend_INTERNAL_ONLY_DO_NOT_USE");

interface NativeDbDouble {
  calls: BRepGeometryCreate[];
  createBRepGeometry: (props: BRepGeometryCreate) => number;
}

function makeFakeIModel(): { db: any; native: NativeDbDouble } {
  const native: NativeDbDouble = {
    calls: [],
    createBRepGeometry: (props) => {
      native.calls.push(props);
      return 0;
    },
  };
  return { db: { [nativeDbSymbol]: native }, native };
}

function makeProps(operation: number): BRepGeometryCreate {
  return { operation, entryArray: [], onResult: () => undefined };
}

function captureError(fn: () => unknown): any {
  try {
    fn();
  } catch (err) {
    return err;
  }
  return undefined;
}

/**
 * 2026-12-06 native-gate handoff 3.6/5.4: `IModelDb.createBRepGeometry` rejects
 * the removed legacy Thicken numeric op (6) and unknown ops before the native
 * kernel call, with the stable public codes.
 */
// X-07: the public gate now also validates the loaded native addon's PSBRep
// runtime identity. Unit tests install a matching fake platform; the real
// addon is exercised by tools/smoke-psbrep-handshake.js in imodel-native and
// by the standalone suite.
const PSBREP_INTERFACE_VERSION = 2;
const PSBREP_OPERATION_COUNT = 38;

function matchingNativePlatform(): any {
  return {
    getPSBRepInterfaceVersion: () => PSBREP_INTERFACE_VERSION,
    getPSBRepOperationCount: () => PSBREP_OPERATION_COUNT,
    isPSBRepCompatible: (peerVersion: number) => PSBREP_INTERFACE_VERSION === peerVersion,
  };
}

describe("IModelDb.createBRepGeometry capability guard", () => {
  beforeEach(() => {
    _setNativePlatformForTesting(matchingNativePlatform());
  });

  // N3E: inherited-accessor tests temporarily pollute Object.prototype. Always
  // remove those keys, even when an assertion fails before the inline cleanup.
  afterEach(() => {
    _clearNativePlatformForTesting();
    for (const key of ["op", "operation", "entryArray", "parameters", "subEntities", "type", "id", "index"])
      delete (Object.prototype as any)[key];
  });

  it("rejects legacy Thicken numeric 6 with blocked-license and zero native calls", () => {
    const { db, native } = makeFakeIModel();
    const err = captureError(() => IModelDb.prototype.createBRepGeometry.call(db, makeProps(6)));

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-license");
    assert.isTrue(String(err.message).startsWith("blocked-license: "));
    assert.strictEqual(native.calls.length, 0);
  });

  it("rejects an unclassified numeric op with blocked-unknown-capability and zero native calls", () => {
    const { db, native } = makeFakeIModel();
    const err = captureError(() => IModelDb.prototype.createBRepGeometry.call(db, makeProps(12)));

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.isTrue(String(err.message).startsWith("blocked-unknown-capability: "));
    assert.strictEqual(native.calls.length, 0);
  });

  it("keeps allowed ops on the native path", () => {
    const { db, native } = makeFakeIModel();
    const status = IModelDb.prototype.createBRepGeometry.call(db, makeProps(0));

    assert.strictEqual(status, 0);
    assert.strictEqual(native.calls.length, 1);
  });

  // N3D (N3-REVIEW2 P2): same one-shot snapshot discipline as
  // elementGeometryCacheOperation. The public @alpha API must not let an
  // accessor/Proxy change `operation` between the capability guard and native.
  it("rejects an operation accessor without invoking it or reaching native", () => {
    const { db, native } = makeFakeIModel();
    let reads = 0;
    const props: any = { entryArray: [], onResult: () => undefined };
    Object.defineProperty(props, "operation", {
      enumerable: true,
      configurable: true,
      get: () => (0 === reads++ ? 0 : 6),
    });

    const err = captureError(() => IModelDb.prototype.createBRepGeometry.call(db, props));

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.strictEqual(reads, 0, "guard must reject the accessor without reading it");
    assert.strictEqual(native.calls.length, 0);
  });

  it("rejects a Proxy request whose operation changes per read without reaching native", () => {
    const { db, native } = makeFakeIModel();
    let reads = 0;
    const proxy = new Proxy(makeProps(0), {
      get: (target, key, receiver) => {
        if ("operation" === key)
          return 0 === reads++ ? 0 : 6;
        return Reflect.get(target, key, receiver);
      },
    });

    const err = captureError(() => IModelDb.prototype.createBRepGeometry.call(db, proxy));

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.strictEqual(reads, 0, "guard must reject the Proxy without invoking its traps");
    assert.strictEqual(native.calls.length, 0);
  });

  it("rejects unknown request-level keys and functions in data positions", () => {
    const { db, native } = makeFakeIModel();

    const aliasErr = captureError(() => IModelDb.prototype.createBRepGeometry.call(db, { ...makeProps(0), op: 6 } as any));
    assert.isDefined(aliasErr);
    assert.strictEqual(aliasErr.iTwinErrorId?.key, "blocked-unknown-capability");

    const dataFunction = makeProps(0) as any;
    dataFunction.entryArray = [{ opcode: 1, data: () => undefined }];
    const fnErr = captureError(() => IModelDb.prototype.createBRepGeometry.call(db, dataFunction));
    assert.isDefined(fnErr);
    assert.strictEqual(fnErr.iTwinErrorId?.key, "blocked-unknown-capability");

    assert.strictEqual(native.calls.length, 0);
  });

  // N3E (N3-REVIEW3): prototype-free snapshots + own-data-descriptor reads for
  // safety-critical fields, plus bounded traversal and detached-buffer
  // normalization.
  it("rejects a request whose operation exists only as an inherited Object.prototype accessor", () => {
    const { db, native } = makeFakeIModel();
    let reads = 0;
    Object.defineProperty(Object.prototype, "operation", {
      configurable: true,
      get: () => {
        reads++;
        return 0;
      },
    });

    const props: any = { entryArray: [], onResult: () => undefined };
    const err = captureError(() => IModelDb.prototype.createBRepGeometry.call(db, props));
    delete (Object.prototype as any).operation;

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.isTrue(String(err.message).startsWith("blocked-unknown-capability: "));
    assert.strictEqual(reads, 0, "the inherited operation accessor must never be invoked");
    assert.strictEqual(native.calls.length, 0);
  });

  it("rejects cyclic parameters with blocked-unknown-capability before native", () => {
    const { db, native } = makeFakeIModel();
    const parameters: any = {};
    parameters.self = parameters;
    const props: any = { ...makeProps(0), parameters };

    const err = captureError(() => IModelDb.prototype.createBRepGeometry.call(db, props));

    assert.isDefined(err);
    assert.isFalse(err instanceof RangeError, "cycles must not surface a stack RangeError");
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.strictEqual(native.calls.length, 0);
  });

  it("rejects an over-deep entryArray with blocked-unknown-capability before native", () => {
    const { db, native } = makeFakeIModel();
    let deep: any = { opcode: 1 };
    for (let i = 0; i < 10_000; i++)
      deep = { nested: deep };
    const props: any = { ...makeProps(0), entryArray: [deep] };

    const err = captureError(() => IModelDb.prototype.createBRepGeometry.call(db, props));

    assert.isDefined(err);
    assert.isFalse(err instanceof RangeError, "depth limits must prevent a stack RangeError");
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.strictEqual(native.calls.length, 0);
  });

  it("rejects a Uint8Array over a detached ArrayBuffer with blocked-unknown-capability", () => {
    const { db, native } = makeFakeIModel();
    const buffer = new ArrayBuffer(8);
    const data = new Uint8Array(buffer);
    (globalThis as any).structuredClone(buffer, { transfer: [buffer] });
    assert.strictEqual(buffer.byteLength, 0, "test setup must detach the buffer");
    const props: any = { ...makeProps(0), entryArray: [{ opcode: 1, data }] };

    const err = captureError(() => IModelDb.prototype.createBRepGeometry.call(db, props));

    assert.isDefined(err);
    assert.isFalse(err instanceof TypeError, "detached buffers must not surface a native TypeError");
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.strictEqual(native.calls.length, 0);
  });

  it("rejects a non-numeric operation object without a native TypeError", () => {
    const { db, native } = makeFakeIModel();
    const props: any = { ...makeProps(0), operation: {} };

    const err = captureError(() => IModelDb.prototype.createBRepGeometry.call(db, props));

    assert.isDefined(err);
    assert.isFalse(err instanceof TypeError, "untrusted operation objects must not reach enum coercion");
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.strictEqual(native.calls.length, 0);
  });

  it("rejects a sparse entryArray with blocked-unknown-capability before native", () => {
    const { db, native } = makeFakeIModel();
    const entryArray = new Array(2);
    entryArray[0] = { opcode: 1 };
    const props: any = { ...makeProps(0), entryArray };

    const err = captureError(() => IModelDb.prototype.createBRepGeometry.call(db, props));

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.strictEqual(native.calls.length, 0);
  });

  it("copies Buffer/Uint8Array payloads and dense arrays, preserving callbacks and native-once", () => {
    const { db, native } = makeFakeIModel();
    const uint8 = new Uint8Array([4, 5, 6]);
    const nodeBuffer = Buffer.from([7, 8, 9]);
    const onResult = () => undefined;
    const props: any = {
      operation: 0,
      entryArray: [
        { opcode: 1, data: uint8 },
        { opcode: 2, data: nodeBuffer, nested: [1, 2, 3] },
      ],
      onResult,
      parameters: { dense: [10, 20, 30] },
    };

    const status = IModelDb.prototype.createBRepGeometry.call(db, props);

    assert.strictEqual(status, 0);
    assert.strictEqual(native.calls.length, 1);
    const snapshot: any = native.calls[0];
    assert.strictEqual(Object.getPrototypeOf(snapshot), null);
    assert.strictEqual(Object.getPrototypeOf(snapshot.entryArray[0]), null);
    assert.strictEqual(Object.getPrototypeOf(snapshot.parameters), null);
    assert.notStrictEqual(snapshot.entryArray, props.entryArray);
    assert.notStrictEqual(snapshot.entryArray[0].data, uint8);
    assert.notStrictEqual(snapshot.entryArray[1].data, nodeBuffer);
    assert.deepStrictEqual(Array.from(snapshot.entryArray[0].data as Uint8Array), [4, 5, 6]);
    assert.deepStrictEqual(Array.from(snapshot.entryArray[1].data as Uint8Array), [7, 8, 9]);
    assert.isTrue(Array.isArray(snapshot.entryArray));
    assert.isTrue(Array.isArray(snapshot.entryArray[1].nested));
    assert.deepStrictEqual(Array.from(snapshot.entryArray[1].nested as number[]), [1, 2, 3]);
    assert.isTrue(Array.isArray(snapshot.parameters.dense));
    assert.deepStrictEqual(Array.from(snapshot.parameters.dense as number[]), [10, 20, 30]);
    assert.strictEqual(snapshot.onResult, onResult);
  });

  it("hands native a detached snapshot including copied entryArray bytes", () => {
    const { db, native } = makeFakeIModel();
    const data = new Uint8Array([1, 2, 3]);
    const onResult = () => undefined;
    const props: any = {
      operation: 0,
      entryArray: [{ opcode: 1, data }],
      onResult,
      separateDisjoint: true,
      parameters: { distance: 1 },
    };

    const status = IModelDb.prototype.createBRepGeometry.call(db, props);

    assert.strictEqual(status, 0);
    assert.strictEqual(native.calls.length, 1);
    const snapshot = native.calls[0];
    assert.notStrictEqual(snapshot, props);
    assert.notStrictEqual(snapshot.entryArray, props.entryArray);
    assert.notStrictEqual((snapshot.entryArray[0] as any).data, data);
    assert.deepStrictEqual(Array.from((snapshot.entryArray[0] as any).data as Uint8Array), [1, 2, 3]);
    assert.strictEqual(snapshot.onResult, onResult);
    assert.deepStrictEqual(snapshot.parameters, { distance: 1 });

    props.operation = 6;
    data[0] = 99;
    props.parameters.distance = 5;

    assert.strictEqual(snapshot.operation, 0);
    assert.deepStrictEqual(Array.from((snapshot.entryArray[0] as any).data as Uint8Array), [1, 2, 3]);
    assert.deepStrictEqual(snapshot.parameters, { distance: 1 });
  });
});

describe("IModelDb native PSBRep runtime handshake (X-07)", () => {
  afterEach(() => _clearNativePlatformForTesting());

  function expectRuntimeBlocked(platform: unknown): void {
    _setNativePlatformForTesting(platform as any);
    const { db, native } = makeFakeIModel();
    const err = captureError(() => IModelDb.prototype.createBRepGeometry.call(db, makeProps(0)));

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.isTrue(String(err.message).startsWith("blocked-unknown-capability: "));
    assert.match(String(err.message), /native PSBRep runtime handshake failed/);
    assert.strictEqual(native.calls.length, 0, "handshake failure must make zero native calls");
  }

  it("rejects a runtime interfaceVersion mismatch with zero native calls", () => {
    expectRuntimeBlocked({
      getPSBRepInterfaceVersion: () => PSBREP_INTERFACE_VERSION + 1,
      getPSBRepOperationCount: () => PSBREP_OPERATION_COUNT,
      isPSBRepCompatible: () => false,
    });
  });

  it("rejects a runtime operationCount mismatch with zero native calls", () => {
    expectRuntimeBlocked({
      getPSBRepInterfaceVersion: () => PSBREP_INTERFACE_VERSION,
      getPSBRepOperationCount: () => PSBREP_OPERATION_COUNT - 1,
      isPSBRepCompatible: () => true,
    });
  });

  it("rejects IsCompatible=false even when the numeric version matches", () => {
    expectRuntimeBlocked({
      getPSBRepInterfaceVersion: () => PSBREP_INTERFACE_VERSION,
      getPSBRepOperationCount: () => PSBREP_OPERATION_COUNT,
      isPSBRepCompatible: () => false,
    });
  });

  it("rejects an addon without the handshake API (X-07 missing export)", () => {
    expectRuntimeBlocked({});
  });

  it("rejects a partial handshake API", () => {
    expectRuntimeBlocked({ getPSBRepInterfaceVersion: () => PSBREP_INTERFACE_VERSION });
  });

  it("rejects non-numeric handshake results", () => {
    expectRuntimeBlocked({
      getPSBRepInterfaceVersion: () => "2",
      getPSBRepOperationCount: () => PSBREP_OPERATION_COUNT,
      isPSBRepCompatible: () => true,
    });
    expectRuntimeBlocked({
      getPSBRepInterfaceVersion: () => PSBREP_INTERFACE_VERSION,
      getPSBRepOperationCount: () => Number.NaN,
      isPSBRepCompatible: () => true,
    });
  });

  it("rejects a throwing handshake getter", () => {
    expectRuntimeBlocked({
      getPSBRepInterfaceVersion: () => { throw new Error("native getter exploded"); },
      getPSBRepOperationCount: () => PSBREP_OPERATION_COUNT,
      isPSBRepCompatible: () => true,
    });
  });

  it("lets an allowed op reach native exactly once when the runtime matches", () => {
    _setNativePlatformForTesting(matchingNativePlatform());
    const { db, native } = makeFakeIModel();
    const status = IModelDb.prototype.createBRepGeometry.call(db, makeProps(0));

    assert.strictEqual(status, 0);
    assert.strictEqual(native.calls.length, 1);
  });
});
