/*---------------------------------------------------------------------------------------------
* Copyright (c) Bentley Systems, Incorporated. All rights reserved.
* See LICENSE.md in the project root for license terms and full copyright notice.
*--------------------------------------------------------------------------------------------*/

import { assert } from "chai";
import type { ElementGeometryCacheOperationRequestProps } from "@itwin/core-common";
import { IModelDb } from "../IModelDb";
import { _clearNativePlatformForTesting, _setNativePlatformForTesting } from "../internal/NativePlatform";

// Internal core-backend symbol; reconstructing it keeps this test independent
// of package-internal import paths and avoids a StandaloneDb/native startup.
const nativeDbSymbol = Symbol.for("nativeDb_core-backend_INTERNAL_ONLY_DO_NOT_USE");

interface NativeDbDouble {
  calls: ElementGeometryCacheOperationRequestProps[];
  elementGeometryCacheOperation: (props: ElementGeometryCacheOperationRequestProps) => number;
}

function makeFakeIModel(): { db: any; native: NativeDbDouble } {
  const native: NativeDbDouble = {
    calls: [],
    elementGeometryCacheOperation: (props) => {
      native.calls.push(props);
      return 0;
    },
  };
  return { db: { [nativeDbSymbol]: native }, native };
}

function makeProps(op: unknown, params?: unknown): ElementGeometryCacheOperationRequestProps {
  return { id: "0x1", op: op as number, params };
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
 * 2026-12-06 N3C P0-1: `IModelDb.elementGeometryCacheOperation` is a public
 * @beta API. It must apply the same fail-closed capability gate as
 * `createBRepGeometry` in the public method itself, before the native call:
 * - op 16 (ThickenSheets) is `blocked-license`;
 * - op 22 (DeleteSubEntity) is an edge-only whitelist (`blocked-kernel` for a
 *   face, `blocked-unknown-capability` for any malformed/unknown shape);
 * - numeric ops outside the checked-in PSBRep baseline are
 *   `blocked-unknown-capability`;
 * - allowed ops and legal edge deletes still reach native exactly once.
 */
// X-07: the public gate also validates the loaded native addon's PSBRep
// runtime identity. Unit tests install a matching fake platform.
const PSBREP_INTERFACE_VERSION = 2;
const PSBREP_OPERATION_COUNT = 39;

function matchingNativePlatform(): any {
  return {
    getPSBRepInterfaceVersion: () => PSBREP_INTERFACE_VERSION,
    getPSBRepOperationCount: () => PSBREP_OPERATION_COUNT,
    isPSBRepCompatible: (peerVersion: number) => PSBREP_INTERFACE_VERSION === peerVersion,
  };
}

describe("IModelDb.elementGeometryCacheOperation capability guard", () => {
  beforeEach(() => {
    _setNativePlatformForTesting(matchingNativePlatform());
  });

  // N3E: inherited-accessor tests temporarily pollute Object.prototype. Always
  // remove those keys, even when an assertion fails before the inline cleanup.
  afterEach(() => {
    _clearNativePlatformForTesting();
    for (const key of ["op", "operation", "params", "subEntities", "type", "id", "index"])
      delete (Object.prototype as any)[key];
  });

  it("rejects ThickenSheets (op 16) with blocked-license and zero native calls", () => {
    const { db, native } = makeFakeIModel();
    const err = captureError(() => IModelDb.prototype.elementGeometryCacheOperation.call(db, makeProps(16, { distance: 1 })));

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-license");
    assert.isTrue(String(err.message).startsWith("blocked-license: "));
    assert.strictEqual(native.calls.length, 0);
  });

  it("rejects a single face delete (op 22) with blocked-kernel and zero native calls", () => {
    const { db, native } = makeFakeIModel();
    const err = captureError(() => IModelDb.prototype.elementGeometryCacheOperation.call(
      db, makeProps(22, { subEntities: { type: 0, id: 4 } })));

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-kernel");
    assert.isTrue(String(err.message).startsWith("blocked-kernel: "));
    assert.strictEqual(native.calls.length, 0);
  });

  it("rejects a mixed face/edge delete array with blocked-kernel and zero native calls", () => {
    const { db, native } = makeFakeIModel();
    const err = captureError(() => IModelDb.prototype.elementGeometryCacheOperation.call(
      db, makeProps(22, { subEntities: [{ type: 1, id: 1 }, { type: 0, id: 2 }] })));

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-kernel");
    assert.strictEqual(native.calls.length, 0);
  });

  it("prefers blocked-kernel when a face appears alongside a malformed entry", () => {
    const { db, native } = makeFakeIModel();
    const err = captureError(() => IModelDb.prototype.elementGeometryCacheOperation.call(
      db, makeProps(22, { subEntities: [{ type: 1, id: "bad" }, { type: 0, id: 2 }] })));

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-kernel");
    assert.strictEqual(native.calls.length, 0);
  });

  const malformedEdgeDeleteParams: ReadonlyArray<readonly [string, unknown]> = [
    ["missing params", undefined],
    ["null params", null],
    ["non-object params", true],
    ["missing subEntities", {}],
    ["null subEntities", { subEntities: null }],
    ["boolean subEntities", { subEntities: [true] }],
    ["nested array subEntities", { subEntities: [[{ type: 1, id: 1 }]] }],
    ["missing type", { subEntities: { id: 1 } }],
    ["string type", { subEntities: { type: "1", id: 1 } }],
    ["unknown enum type", { subEntities: { type: 99, id: 1 } }],
    ["vertex type", { subEntities: { type: 2, id: 1 } }],
    ["missing id", { subEntities: { type: 1 } }],
    ["string id", { subEntities: { type: 1, id: "1" } }],
    ["NaN id", { subEntities: { type: 1, id: Number.NaN } }],
    ["empty array", { subEntities: [] }],
    ["unknown entry key", { subEntities: { type: 1, id: 1, smuggled: true } }],
  ];

  for (const [label, params] of malformedEdgeDeleteParams) {
    it(`rejects malformed edge delete (${label}) with blocked-unknown-capability and zero native calls`, () => {
      const { db, native } = makeFakeIModel();
      const err = captureError(() => IModelDb.prototype.elementGeometryCacheOperation.call(db, makeProps(22, params)));

      assert.isDefined(err);
      assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability", label);
      assert.isTrue(String(err.message).startsWith("blocked-unknown-capability: "), label);
      assert.strictEqual(native.calls.length, 0, label);
    });
  }

  const unknownOps: ReadonlyArray<readonly [string, unknown]> = [
    ["baseline end + 1", 39],
    ["large number", 99],
    ["negative", -1],
    ["fractional", 1.5],
    ["string", "22"],
    ["object", {}],
    ["null", null],
    ["undefined", undefined],
  ];

  for (const [label, op] of unknownOps) {
    it(`rejects unknown operation (${label}) with blocked-unknown-capability and zero native calls`, () => {
      const { db, native } = makeFakeIModel();
      const props = { id: "0x1", op } as unknown as ElementGeometryCacheOperationRequestProps;
      const err = captureError(() => IModelDb.prototype.elementGeometryCacheOperation.call(db, props));

      assert.isDefined(err);
      assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability", label);
      assert.strictEqual(native.calls.length, 0, label);
    });
  }

  it("rejects a null request before touching native", () => {
    const { db, native } = makeFakeIModel();
    const err = captureError(() => IModelDb.prototype.elementGeometryCacheOperation.call(db, null as any));

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.strictEqual(native.calls.length, 0);
  });

  it("keeps the baseline GeometrySummary op (0) on the native path exactly once", () => {
    const { db, native } = makeFakeIModel();
    const status = IModelDb.prototype.elementGeometryCacheOperation.call(db, makeProps(0, { onResult: () => undefined }));

    assert.strictEqual(status, 0);
    assert.strictEqual(native.calls.length, 1);
    assert.strictEqual(native.calls[0].op, 0);
  });

  it("keeps a single edge delete (op 22) on the native path exactly once", () => {
    const { db, native } = makeFakeIModel();
    const status = IModelDb.prototype.elementGeometryCacheOperation.call(
      db, makeProps(22, { subEntities: { type: 1, id: 3 } }));

    assert.strictEqual(status, 0);
    assert.strictEqual(native.calls.length, 1);
    assert.strictEqual(native.calls[0].op, 22);
  });

  it("keeps an edge delete array with optional index on the native path exactly once", () => {
    const { db, native } = makeFakeIModel();
    const status = IModelDb.prototype.elementGeometryCacheOperation.call(
      db, makeProps(22, { subEntities: [{ type: 1, id: 3, index: 0 }, { type: 1, id: 4 }] }));

    assert.strictEqual(status, 0);
    assert.strictEqual(native.calls.length, 1);
  });

  // The tail of the checked-in baseline is the off-by-one boundary this guard exists to
  // catch: the highest accepted op must reach native (op 38), while baseline end + 1 (39)
  // is rejected below. Pinned independently of the fake platform's operation count.
  it("keeps the last checked-in baseline op (38 MeasureFaceMassProperties) on the native path exactly once", () => {
    const { db, native } = makeFakeIModel();
    const status = IModelDb.prototype.elementGeometryCacheOperation.call(db, makeProps(38, {}));

    assert.strictEqual(status, 0);
    assert.strictEqual(native.calls.length, 1);
    assert.strictEqual(native.calls[0].op, 38);
  });

  it("keeps the previous baseline op (37 TaperFaces) on the native path exactly once", () => {
    const { db, native } = makeFakeIModel();
    const status = IModelDb.prototype.elementGeometryCacheOperation.call(db, makeProps(37, {}));

    assert.strictEqual(status, 0);
    assert.strictEqual(native.calls.length, 1);
    assert.strictEqual(native.calls[0].op, 37);
  });

  // N3D (N3-REVIEW2 P2): the request must be snapshotted once into plain data
  // before the guard runs. Accessors and Proxy `get` traps can return a
  // different `op`/`subEntities` on every read (TOCTOU); both guard and native
  // must consume the same detached snapshot, and unstable shapes fail closed.
  it("rejects an op accessor without invoking it or reaching native", () => {
    const { db, native } = makeFakeIModel();
    let reads = 0;
    const props = makeProps(0, {});
    Object.defineProperty(props, "op", {
      enumerable: true,
      configurable: true,
      get: () => (0 === reads++ ? 0 : 16),
    });

    const err = captureError(() => IModelDb.prototype.elementGeometryCacheOperation.call(db, props));

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.isTrue(String(err.message).startsWith("blocked-unknown-capability: "));
    assert.strictEqual(reads, 0, "guard must reject the accessor without reading it");
    assert.strictEqual(native.calls.length, 0);
  });

  it("rejects a subEntities accessor without invoking it or reaching native", () => {
    const { db, native } = makeFakeIModel();
    let reads = 0;
    const params: any = {};
    Object.defineProperty(params, "subEntities", {
      enumerable: true,
      configurable: true,
      get: () => (0 === reads++ ? { type: 1, id: 3 } : { type: 0, id: 4 }),
    });

    const err = captureError(() => IModelDb.prototype.elementGeometryCacheOperation.call(db, makeProps(22, params)));

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.strictEqual(reads, 0, "guard must reject the accessor without reading it");
    assert.strictEqual(native.calls.length, 0);
  });

  it("rejects a Proxy request whose op changes per read without reaching native", () => {
    const { db, native } = makeFakeIModel();
    let reads = 0;
    const proxy = new Proxy(makeProps(0, {}), {
      get: (target, key, receiver) => {
        if ("op" === key)
          return 0 === reads++ ? 0 : 16;
        return Reflect.get(target, key, receiver);
      },
    });

    const err = captureError(() => IModelDb.prototype.elementGeometryCacheOperation.call(db, proxy));

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.strictEqual(reads, 0, "guard must reject the Proxy without invoking its traps");
    assert.strictEqual(native.calls.length, 0);
  });

  it("rejects a Proxy params object whose subEntities changes per read without reaching native", () => {
    const { db, native } = makeFakeIModel();
    let reads = 0;
    const params: any = new Proxy({ subEntities: { type: 1, id: 3 } }, {
      get: (target, key, receiver) => {
        if ("subEntities" === key)
          return 0 === reads++ ? { type: 1, id: 3 } : { type: 0, id: 4 };
        return Reflect.get(target, key, receiver);
      },
    });

    const err = captureError(() => IModelDb.prototype.elementGeometryCacheOperation.call(db, makeProps(22, params)));

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.strictEqual(reads, 0, "guard must reject the nested Proxy without invoking its traps");
    assert.strictEqual(native.calls.length, 0);
  });

  it("rejects an unknown request-level key that could alias op semantics", () => {
    const { db, native } = makeFakeIModel();
    const props = { ...makeProps(0, {}), operation: 16 } as any;

    const err = captureError(() => IModelDb.prototype.elementGeometryCacheOperation.call(db, props));

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.strictEqual(native.calls.length, 0);
  });

  // N3E (N3-REVIEW3): snapshots must be prototype-free, and safety-critical
  // fields must be read as own data descriptors only. An inherited
  // Object.prototype accessor is never a valid request field and must not be
  // invoked by the guard or by native.
  it("rejects a request whose op exists only as an inherited Object.prototype accessor", () => {
    const { db, native } = makeFakeIModel();
    let reads = 0;
    Object.defineProperty(Object.prototype, "op", {
      configurable: true,
      get: () => {
        reads++;
        return 0;
      },
    });

    const props = { id: "0x1", params: {} } as unknown as ElementGeometryCacheOperationRequestProps;
    const err = captureError(() => IModelDb.prototype.elementGeometryCacheOperation.call(db, props));
    delete (Object.prototype as any).op;

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.isTrue(String(err.message).startsWith("blocked-unknown-capability: "));
    assert.strictEqual(reads, 0, "the inherited op accessor must never be invoked");
    assert.strictEqual(native.calls.length, 0);
  });

  it("rejects op 22 when subEntities exists only as an inherited Object.prototype accessor", () => {
    const { db, native } = makeFakeIModel();
    let reads = 0;
    Object.defineProperty(Object.prototype, "subEntities", {
      configurable: true,
      get: () => {
        reads++;
        return { type: 1, id: 3 };
      },
    });

    const err = captureError(() => IModelDb.prototype.elementGeometryCacheOperation.call(db, makeProps(22, {})));
    delete (Object.prototype as any).subEntities;

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.strictEqual(reads, 0, "the inherited subEntities accessor must never be invoked");
    assert.strictEqual(native.calls.length, 0);
  });

  it("rejects op 22 when an edge entry only inherits type from Object.prototype", () => {
    const { db, native } = makeFakeIModel();
    let reads = 0;
    Object.defineProperty(Object.prototype, "type", {
      configurable: true,
      get: () => {
        reads++;
        return 1;
      },
    });

    const err = captureError(() => IModelDb.prototype.elementGeometryCacheOperation.call(
      db, makeProps(22, { subEntities: { id: 3 } })));
    delete (Object.prototype as any).type;

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.strictEqual(reads, 0, "the inherited type accessor must never be invoked");
    assert.strictEqual(native.calls.length, 0);
  });

  it("rejects cyclic params with blocked-unknown-capability before native", () => {
    const { db, native } = makeFakeIModel();
    const params: any = {};
    params.self = params;

    const err = captureError(() => IModelDb.prototype.elementGeometryCacheOperation.call(db, makeProps(0, params)));

    assert.isDefined(err);
    assert.isFalse(err instanceof RangeError, "cycles must not surface a stack RangeError");
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.strictEqual(native.calls.length, 0);
  });

  it("rejects over-deep params with blocked-unknown-capability before native", () => {
    const { db, native } = makeFakeIModel();
    let deep: any = { leaf: true };
    for (let i = 0; i < 10_000; i++)
      deep = { child: deep };

    const err = captureError(() => IModelDb.prototype.elementGeometryCacheOperation.call(db, makeProps(0, deep)));

    assert.isDefined(err);
    assert.isFalse(err instanceof RangeError, "depth limits must prevent a stack RangeError");
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.strictEqual(native.calls.length, 0);
  });

  it("rejects a Uint8Array over a detached ArrayBuffer with blocked-unknown-capability", () => {
    const { db, native } = makeFakeIModel();
    const buffer = new ArrayBuffer(8);
    const view = new Uint8Array(buffer);
    (globalThis as any).structuredClone(buffer, { transfer: [buffer] });
    assert.strictEqual(buffer.byteLength, 0, "test setup must detach the buffer");

    const err = captureError(() => IModelDb.prototype.elementGeometryCacheOperation.call(
      db, makeProps(0, { payload: view })));

    assert.isDefined(err);
    assert.isFalse(err instanceof TypeError, "detached buffers must not surface a native TypeError");
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.strictEqual(native.calls.length, 0);
  });

  it("hands native a detached snapshot; later caller mutation cannot change op/params", () => {
    const { db, native } = makeFakeIModel();
    const props = makeProps(22, { subEntities: [{ type: 1, id: 3, index: 0 }] });

    const status = IModelDb.prototype.elementGeometryCacheOperation.call(db, props);

    assert.strictEqual(status, 0);
    assert.strictEqual(native.calls.length, 1);
    assert.notStrictEqual(native.calls[0], props);
    assert.notStrictEqual(native.calls[0].params, props.params);
    assert.strictEqual(Object.getPrototypeOf(native.calls[0]), null);
    assert.strictEqual(Object.getPrototypeOf(native.calls[0].params), null);

    props.op = 16;
    props.params.subEntities[0].type = 0;
    props.params.subEntities[0].id = 999;

    assert.strictEqual(native.calls[0].op, 22);
    assert.deepStrictEqual(native.calls[0].params, { subEntities: [{ type: 1, id: 3, index: 0 }] });
  });

  it("preserves callback references in the snapshot", () => {
    const { db, native } = makeFakeIModel();
    const onGeometry = () => undefined;
    const onResult = () => undefined;
    const props = { id: "0x1", op: 0, params: { onResult }, onGeometry };

    const status = IModelDb.prototype.elementGeometryCacheOperation.call(db, props);

    assert.strictEqual(status, 0);
    assert.strictEqual(native.calls.length, 1);
    assert.strictEqual(native.calls[0].onGeometry, onGeometry);
    assert.strictEqual(native.calls[0].params.onResult, onResult);
  });
});

describe("IModelDb.elementGeometryCacheOperation native PSBRep runtime handshake (X-07)", () => {
  afterEach(() => _clearNativePlatformForTesting());

  it("rejects a runtime version/opCount mismatch before native dispatch", () => {
    for (const platform of [
      { getPSBRepInterfaceVersion: () => 3, getPSBRepOperationCount: () => 39, isPSBRepCompatible: () => false },
      { getPSBRepInterfaceVersion: () => 2, getPSBRepOperationCount: () => 38, isPSBRepCompatible: () => true },
    ]) {
      _setNativePlatformForTesting(platform as any);
      const { db, native } = makeFakeIModel();
      const err = captureError(() => IModelDb.prototype.elementGeometryCacheOperation.call(db, makeProps(0)));

      assert.isDefined(err);
      assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
      assert.match(String(err.message), /native PSBRep runtime handshake failed/);
      assert.strictEqual(native.calls.length, 0);
    }
  });

  it("rejects a missing handshake API before native dispatch", () => {
    _setNativePlatformForTesting({} as any);
    const { db, native } = makeFakeIModel();
    const err = captureError(() => IModelDb.prototype.elementGeometryCacheOperation.call(db, makeProps(0)));

    assert.isDefined(err);
    assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
    assert.strictEqual(native.calls.length, 0);
  });

  it("keeps a matched runtime allowed op on the native path exactly once", () => {
    _setNativePlatformForTesting(matchingNativePlatform());
    const { db, native } = makeFakeIModel();
    const status = IModelDb.prototype.elementGeometryCacheOperation.call(db, makeProps(0));

    assert.strictEqual(status, 0);
    assert.strictEqual(native.calls.length, 1);
  });
});
