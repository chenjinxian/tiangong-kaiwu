/*---------------------------------------------------------------------------------------------
* Copyright (c) Bentley Systems, Incorporated. All rights reserved.
* See LICENSE.md in the project root for license terms and full copyright notice.
*--------------------------------------------------------------------------------------------*/

import { assert } from "chai";
import { ElementGeometryOpcode } from "@itwin/core-common";
import { EditTxn } from "../EditTxn";
import { GeometricElement2d, GeometricElement3d, GeometryPart } from "../Element";
import { IModelDb } from "../IModelDb";
import { _clearNativePlatformForTesting, _setNativePlatformForTesting } from "../internal/NativePlatform";
import { _activeTxn, _cache, _instanceKeyCache, _nativeDb } from "../internal/Symbols";

const PSBREP_INTERFACE_VERSION = 2;
const PSBREP_OPERATION_COUNT = 38;

interface NativeCall {
  readonly method: string;
  readonly request?: unknown;
}

/**
 * Fake DgnDb/MDb seam used by EditTxn and the Element/GeometryPart conversion
 * boundaries. Only the members touched by the guarded paths are implemented;
 * every native write/convert call is recorded so "zero native calls" is
 * measurable.
 */
function makeFakeIModel(): { db: any; calls: NativeCall[] } {
  const calls: NativeCall[] = [];
  const native: any = {
    hasUnsavedChanges: () => false,
    insertElement: (props: unknown) => {
      calls.push({ method: "insertElement", request: props });
      return "0x1000";
    },
    updateElement: (props: unknown) => {
      calls.push({ method: "updateElement", request: props });
    },
    convertOrUpdateGeometrySource: (props: unknown) => {
      calls.push({ method: "convertOrUpdateGeometrySource", request: props });
      return { geom: new Uint8Array([1, 2, 3]) };
    },
    convertOrUpdateGeometryPart: (props: unknown) => {
      calls.push({ method: "convertOrUpdateGeometryPart", request: props });
      return { geom: new Uint8Array([1, 2, 3]) };
    },
    inlineGeometryPartReferences: () => {
      calls.push({ method: "inlineGeometryPartReferences" });
      return { numCandidateParts: 0, numPartsDeleted: 0, numRefsInlined: 0 };
    },
    newBeGuid: () => "00000000-0000-0000-0000-000000000000",
  };
  const db: any = {
    [_nativeDb]: native,
    [_activeTxn]: undefined,
    elements: {
      [_cache]: { delete: () => undefined },
      [_instanceKeyCache]: { delete: () => undefined, deleteById: () => undefined },
    },
  };
  return { db, calls };
}

function matchingNativePlatform(): any {
  return {
    getPSBRepInterfaceVersion: () => PSBREP_INTERFACE_VERSION,
    getPSBRepOperationCount: () => PSBREP_OPERATION_COUNT,
    isPSBRepCompatible: (peerVersion: number) => PSBREP_INTERFACE_VERSION === peerVersion,
  };
}

function captureError(fn: () => unknown): any {
  try {
    fn();
  } catch (err) {
    return err;
  }
  return undefined;
}

function assertBlockedHandshake(err: any): void {
  assert.isDefined(err);
  assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
  assert.isTrue(String(err.message).startsWith("blocked-unknown-capability: "));
  assert.match(String(err.message), /native PSBRep runtime handshake failed/);
}

const baseElementProps = (overrides: Record<string, unknown> = {}): any => ({
  classFullName: "BisCore:PhysicalObject",
  model: "0x1",
  category: "0x2",
  code: { spec: "0x1", scope: "0x1", value: "" },
  federationGuid: "00000000-0000-0000-0000-000000000001",
  ...overrides,
});

const bRepGeom = (): any[] => [{ brep: { data: "AAAA", type: 0 } }];
const nonBRepGeom = (): any[] => [{ header: { flags: 0 } }];
const bRepBuilderParams = (): any => ({ entryArray: [{ opcode: ElementGeometryOpcode.BRep, data: new Uint8Array([0]) }] });
const nonBRepBuilderParams = (): any => ({ entryArray: [{ opcode: ElementGeometryOpcode.PointPrimitive, data: new Uint8Array([0]) }] });

function withEditTxn(db: any): EditTxn {
  const txn = new EditTxn(db, "x07 write guard test");
  txn.start();
  return txn;
}

function invokeInsert(props: unknown): { err: any; calls: NativeCall[] } {
  const { db, calls } = makeFakeIModel();
  const err = captureError(() => withEditTxn(db).insertElement(props as any));
  return { err, calls };
}

function invokeUpdate(props: unknown): { err: any; calls: NativeCall[] } {
  const { db, calls } = makeFakeIModel();
  const err = captureError(() => withEditTxn(db).updateElement(props as any));
  return { err, calls };
}

function invokeInlineGeometryParts(): { err: any; calls: NativeCall[] } {
  const { db, calls } = makeFakeIModel();
  // inlineGeometryParts only touches this[_nativeDb]; a fake DgnDb is sufficient.
  const err = captureError(() => (IModelDb.prototype as any).inlineGeometryParts.call(db));
  return { err, calls };
}

function invokeSerialize(staticClass: any, props: unknown): { err: any; calls: NativeCall[] } {
  const { db, calls } = makeFakeIModel();
  const err = captureError(() => staticClass.serialize(props, db));
  return { err, calls };
}

function invokeDeserialize(staticClass: any, row: unknown): { err: any; calls: NativeCall[] } {
  const { db, calls } = makeFakeIModel();
  const err = captureError(() => staticClass.deserialize({ row, iModel: db }));
  return { err, calls };
}

function makeRow(classFullName: string, geometryStream: unknown): any {
  return {
    id: "0x100",
    classFullName,
    codeValue: "",
    codeSpec: { id: "0x1" },
    codeScope: { id: "0x1" },
    model: { id: "0x1" },
    category: { id: "0x2" },
    geometryStream,
  };
}

function makePartRow(geometryStream: unknown): any {
  return makeRow("BisCore:GeometryPart", geometryStream);
}

function makePartProps(overrides: Record<string, unknown> = {}): any {
  return {
    classFullName: "BisCore:GeometryPart",
    model: "0x1",
    code: { spec: "0x1", scope: "0x1", value: "" },
    federationGuid: "00000000-0000-0000-0000-000000000002",
    bbox: { low: [0, 0, 0], high: [1, 1, 1] },
    ...overrides,
  };
}

/**
 * X-07 public BRep write/restore guard: public element writes and the
 * Element/GeometryPart serialize/deserialize conversion boundaries must verify
 * the loaded addon's PSBRep runtime handshake before native conversion or
 * storage when the payload may contain a BRep. Non-BRep geometry must keep
 * working on pre-handshake addons. A binary geometryStream is opaque on write
 * (EditTxn insert/update) and therefore treated as possibly BRep-bearing; the
 * deserialize/restore conversion boundary keeps copying stored binary streams
 * raw (documented read-path residual) so they are not inspected there.
 */
describe("X-07 public BRep write/restore handshake guard", () => {
  afterEach(() => _clearNativePlatformForTesting());

  const invalidPlatforms: ReadonlyArray<readonly [string, unknown]> = [
    ["a missing native platform", undefined],
    ["an old addon without the handshake API", {}],
    ["a partial handshake API", { getPSBRepInterfaceVersion: () => PSBREP_INTERFACE_VERSION }],
    ["version 3", {
      getPSBRepInterfaceVersion: () => 3,
      getPSBRepOperationCount: () => PSBREP_OPERATION_COUNT,
      isPSBRepCompatible: () => false,
    }],
    ["operation count 37", {
      getPSBRepInterfaceVersion: () => PSBREP_INTERFACE_VERSION,
      getPSBRepOperationCount: () => 37,
      isPSBRepCompatible: () => true,
    }],
  ];

  describe("EditTxn.insertElement", () => {
    const bRepPayloads: ReadonlyArray<readonly [string, () => unknown]> = [
      ["geom with a brep entry", () => baseElementProps({ geom: bRepGeom() })],
      ["elementGeometryBuilderParams with opcode 25", () => baseElementProps({ elementGeometryBuilderParams: bRepBuilderParams() })],
    ];

    for (const [label, platform] of invalidPlatforms) {
      for (const [payloadLabel, makePayload] of bRepPayloads) {
        it(`rejects ${payloadLabel} on ${label} with blocked-unknown-capability and zero native calls`, () => {
          _setNativePlatformForTesting(platform as any);
          const { err, calls } = invokeInsert(makePayload());

          assertBlockedHandshake(err);
          assert.strictEqual(calls.length, 0);
        });
      }
    }

    it("reaches native exactly once for BRep geom when the loaded addon matches 2/38", () => {
      _setNativePlatformForTesting(matchingNativePlatform());
      const { err, calls } = invokeInsert(baseElementProps({ geom: bRepGeom() }));

      assert.isUndefined(err);
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].method, "insertElement");
    });

    it("reaches native exactly once for a BRep builder entry when the loaded addon matches 2/38", () => {
      _setNativePlatformForTesting(matchingNativePlatform());
      const { err, calls } = invokeInsert(baseElementProps({ elementGeometryBuilderParams: bRepBuilderParams() }));

      assert.isUndefined(err);
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].method, "insertElement");
    });

    it("does not gate non-BRep geom on a pre-handshake addon", () => {
      _setNativePlatformForTesting({} as any);
      const { err, calls } = invokeInsert(baseElementProps({ geom: nonBRepGeom() }));

      assert.isUndefined(err);
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].method, "insertElement");
    });

    it("does not gate a non-BRep builder entry on a pre-handshake addon", () => {
      _setNativePlatformForTesting({} as any);
      const { err, calls } = invokeInsert(baseElementProps({ elementGeometryBuilderParams: nonBRepBuilderParams() }));

      assert.isUndefined(err);
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].method, "insertElement");
    });

    for (const [label, platform] of invalidPlatforms) {
      it(`rejects a binary geometryStream on ${label} with blocked-unknown-capability and zero native calls`, () => {
        _setNativePlatformForTesting(platform as any);
        const { err, calls } = invokeInsert(baseElementProps({ geometryStream: new Uint8Array([1, 2, 3]) }));

        assertBlockedHandshake(err);
        assert.strictEqual(calls.length, 0);
      });
    }

    it("rejects an ArrayBuffer geometryStream on a pre-handshake addon with zero native calls", () => {
      _setNativePlatformForTesting({} as any);
      const { err, calls } = invokeInsert(baseElementProps({ geometryStream: new ArrayBuffer(3) }));

      assertBlockedHandshake(err);
      assert.strictEqual(calls.length, 0);
    });

    it("reaches native exactly once for a binary geometryStream when the loaded addon matches 2/38", () => {
      _setNativePlatformForTesting(matchingNativePlatform());
      const { err, calls } = invokeInsert(baseElementProps({ geometryStream: new Uint8Array([1, 2, 3]) }));

      assert.isUndefined(err);
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].method, "insertElement");
    });

    it("gates a BRep GeometryPart insert on a pre-handshake addon", () => {
      _setNativePlatformForTesting({} as any);
      const { err, calls } = invokeInsert(makePartProps({ geom: bRepGeom() }));

      assertBlockedHandshake(err);
      assert.strictEqual(calls.length, 0);
    });

    it("reaches native for a BRep GeometryPart insert when the loaded addon matches 2/38", () => {
      _setNativePlatformForTesting(matchingNativePlatform());
      const { err, calls } = invokeInsert(makePartProps({ geom: bRepGeom() }));

      assert.isUndefined(err);
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].method, "insertElement");
    });
  });

  describe("EditTxn.updateElement", () => {
    const bRepPayloads: ReadonlyArray<readonly [string, () => unknown]> = [
      ["geom with a brep entry", () => ({ id: "0x100", geom: bRepGeom() })],
      ["elementGeometryBuilderParams with opcode 25", () => ({ id: "0x100", elementGeometryBuilderParams: bRepBuilderParams() })],
    ];

    for (const [label, platform] of invalidPlatforms) {
      for (const [payloadLabel, makePayload] of bRepPayloads) {
        it(`rejects ${payloadLabel} on ${label} with blocked-unknown-capability and zero native calls`, () => {
          _setNativePlatformForTesting(platform as any);
          const { err, calls } = invokeUpdate(makePayload());

          assertBlockedHandshake(err);
          assert.strictEqual(calls.length, 0);
        });
      }
    }

    it("reaches native exactly once for BRep geom when the loaded addon matches 2/38", () => {
      _setNativePlatformForTesting(matchingNativePlatform());
      const { err, calls } = invokeUpdate({ id: "0x100", geom: bRepGeom() });

      assert.isUndefined(err);
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].method, "updateElement");
    });

    it("reaches native exactly once for a BRep builder entry when the loaded addon matches 2/38", () => {
      _setNativePlatformForTesting(matchingNativePlatform());
      const { err, calls } = invokeUpdate({ id: "0x100", elementGeometryBuilderParams: bRepBuilderParams() });

      assert.isUndefined(err);
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].method, "updateElement");
    });

    it("does not gate non-BRep geom on a pre-handshake addon", () => {
      _setNativePlatformForTesting({} as any);
      const { err, calls } = invokeUpdate({ id: "0x100", geom: nonBRepGeom() });

      assert.isUndefined(err);
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].method, "updateElement");
    });

    for (const [label, platform] of invalidPlatforms) {
      it(`rejects a binary geometryStream on ${label} with blocked-unknown-capability and zero native calls`, () => {
        _setNativePlatformForTesting(platform as any);
        const { err, calls } = invokeUpdate({ id: "0x100", geometryStream: new Uint8Array([1, 2, 3]) });

        assertBlockedHandshake(err);
        assert.strictEqual(calls.length, 0);
      });
    }

    it("reaches native exactly once for a binary geometryStream when the loaded addon matches 2/38", () => {
      _setNativePlatformForTesting(matchingNativePlatform());
      const { err, calls } = invokeUpdate({ id: "0x100", geometryStream: new Uint8Array([1, 2, 3]) });

      assert.isUndefined(err);
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].method, "updateElement");
    });

    it("gates a BRep GeometryPart update on a pre-handshake addon", () => {
      _setNativePlatformForTesting({} as any);
      const { err, calls } = invokeUpdate({ id: "0x100", geom: bRepGeom() });

      assertBlockedHandshake(err);
      assert.strictEqual(calls.length, 0);
    });
  });

  describe("IModelDb.inlineGeometryParts", () => {
    for (const [label, platform] of invalidPlatforms) {
      it(`rejects the rewrite on ${label} with blocked-unknown-capability and zero native calls`, () => {
        _setNativePlatformForTesting(platform as any);
        const { err, calls } = invokeInlineGeometryParts();

        assertBlockedHandshake(err);
        assert.strictEqual(calls.length, 0);
      });
    }

    it("reaches native exactly once when the loaded addon matches 2/38", () => {
      _setNativePlatformForTesting(matchingNativePlatform());
      const { err, calls } = invokeInlineGeometryParts();

      assert.isUndefined(err);
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].method, "inlineGeometryPartReferences");
    });
  });

  describe("fail-closed shapes", () => {
    beforeEach(() => _setNativePlatformForTesting({} as any));

    it("treats a geom entry brep accessor as ambiguous without invoking it", () => {
      let getterCalls = 0;
      const entry: any = {};
      Object.defineProperty(entry, "brep", {
        enumerable: true,
        configurable: true,
        get: () => {
          getterCalls++;
          return { data: "AAAA" };
        },
      });

      const { err, calls } = invokeInsert(baseElementProps({ geom: [entry] }));

      assertBlockedHandshake(err);
      assert.strictEqual(getterCalls, 0);
      assert.strictEqual(calls.length, 0);
    });

    it("treats a Proxy geom entry as ambiguous", () => {
      const entry = new Proxy({ brep: { data: "AAAA" } }, {});
      const { err, calls } = invokeInsert(baseElementProps({ geom: [entry] }));

      assertBlockedHandshake(err);
      assert.strictEqual(calls.length, 0);
    });

    it("treats a non-array geom value as ambiguous", () => {
      const { err, calls } = invokeInsert(baseElementProps({ geom: new Uint8Array([1, 2, 3]) }));

      assertBlockedHandshake(err);
      assert.strictEqual(calls.length, 0);
    });

    it("treats an inherited geom accessor as ambiguous without invoking it", () => {
      let getterCalls = 0;
      const prototype = Object.defineProperty({}, "geom", {
        enumerable: true,
        configurable: true,
        get: () => {
          getterCalls++;
          return bRepGeom();
        },
      });
      const props = Object.assign(Object.create(prototype), baseElementProps());

      const { err, calls } = invokeInsert(props);

      assertBlockedHandshake(err);
      assert.strictEqual(getterCalls, 0);
      assert.strictEqual(calls.length, 0);
    });

    it("treats a Proxy element props object as ambiguous", () => {
      const props = new Proxy(baseElementProps({ geom: bRepGeom() }), {});
      const { err, calls } = invokeInsert(props);

      assertBlockedHandshake(err);
      assert.strictEqual(calls.length, 0);
    });

    it("treats a Proxy elementGeometryBuilderParams as ambiguous", () => {
      const builder = new Proxy(bRepBuilderParams(), {});
      const { err, calls } = invokeInsert(baseElementProps({ elementGeometryBuilderParams: builder }));

      assertBlockedHandshake(err);
      assert.strictEqual(calls.length, 0);
    });

    it("treats a non-number builder opcode as ambiguous", () => {
      const builder = { entryArray: [{ opcode: "25", data: new Uint8Array([0]) }] };
      const { err, calls } = invokeInsert(baseElementProps({ elementGeometryBuilderParams: builder }));

      assertBlockedHandshake(err);
      assert.strictEqual(calls.length, 0);
    });

    it("treats a non-array entryArray as ambiguous", () => {
      const { err, calls } = invokeInsert(baseElementProps({ elementGeometryBuilderParams: { entryArray: {} } }));

      assertBlockedHandshake(err);
      assert.strictEqual(calls.length, 0);
    });

    it("treats an inherited brep member on a geom entry as ambiguous", () => {
      const entry = Object.create({ brep: { data: "AAAA" } });
      const { err, calls } = invokeInsert(baseElementProps({ geom: [entry] }));

      assertBlockedHandshake(err);
      assert.strictEqual(calls.length, 0);
    });

    it("treats a sparse geom array as ambiguous", () => {
      const geom: any[] = [];
      geom[1] = nonBRepGeom()[0];
      const { err, calls } = invokeInsert(baseElementProps({ geom }));

      assertBlockedHandshake(err);
      assert.strictEqual(calls.length, 0);
    });
  });

  describe("Element serialize/deserialize conversion boundaries", () => {
    for (const [label, platform] of invalidPlatforms) {
      it(`blocks GeometricElement3d.serialize of BRep geom on ${label} with zero convert calls`, () => {
        _setNativePlatformForTesting(platform as any);
        const { err, calls } = invokeSerialize(GeometricElement3d, baseElementProps({ geom: bRepGeom() }));

        assertBlockedHandshake(err);
        assert.strictEqual(calls.length, 0);
      });

      it(`blocks GeometricElement3d.deserialize of a BRep JSON geometryStream on ${label} with zero convert calls`, () => {
        _setNativePlatformForTesting(platform as any);
        const { err, calls } = invokeDeserialize(GeometricElement3d, makeRow("BisCore:PhysicalObject", bRepGeom()));

        assertBlockedHandshake(err);
        assert.strictEqual(calls.length, 0);
      });

      it(`blocks GeometryPart.serialize of BRep geom on ${label} with zero convert calls`, () => {
        _setNativePlatformForTesting(platform as any);
        const { err, calls } = invokeSerialize(GeometryPart, makePartProps({ geom: bRepGeom() }));

        assertBlockedHandshake(err);
        assert.strictEqual(calls.length, 0);
      });

      it(`blocks GeometryPart.deserialize of a BRep JSON geometryStream on ${label} with zero convert calls`, () => {
        _setNativePlatformForTesting(platform as any);
        const { err, calls } = invokeDeserialize(GeometryPart, makePartRow(bRepGeom()));

        assertBlockedHandshake(err);
        assert.strictEqual(calls.length, 0);
      });
    }

    it("blocks GeometricElement3d.serialize of BRep geom on a pre-handshake addon with zero convert calls", () => {
      _setNativePlatformForTesting({} as any);
      const { err, calls } = invokeSerialize(GeometricElement3d, baseElementProps({ geom: bRepGeom() }));

      assertBlockedHandshake(err);
      assert.strictEqual(calls.length, 0);
    });

    it("blocks GeometricElement3d.serialize of a BRep builder entry on a pre-handshake addon with zero convert calls", () => {
      _setNativePlatformForTesting({} as any);
      const { err, calls } = invokeSerialize(GeometricElement3d, baseElementProps({ elementGeometryBuilderParams: bRepBuilderParams() }));

      assertBlockedHandshake(err);
      assert.strictEqual(calls.length, 0);
    });

    it("reaches the native source converter once for BRep geom when the loaded addon matches 2/38", () => {
      _setNativePlatformForTesting(matchingNativePlatform());
      const { err, calls } = invokeSerialize(GeometricElement3d, baseElementProps({ geom: bRepGeom() }));

      assert.isUndefined(err);
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].method, "convertOrUpdateGeometrySource");
    });

    it("does not gate non-BRep geom serialization on a pre-handshake addon", () => {
      _setNativePlatformForTesting({} as any);
      const { err, calls } = invokeSerialize(GeometricElement3d, baseElementProps({ geom: nonBRepGeom() }));

      assert.isUndefined(err);
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].method, "convertOrUpdateGeometrySource");
    });

    it("blocks GeometricElement2d.serialize of BRep geom on a pre-handshake addon", () => {
      _setNativePlatformForTesting({} as any);
      const { err, calls } = invokeSerialize(GeometricElement2d, baseElementProps({ geom: bRepGeom() }));

      assertBlockedHandshake(err);
      assert.strictEqual(calls.length, 0);
    });

    it("blocks GeometricElement3d.deserialize of a direct BRep JSON geometryStream on a pre-handshake addon", () => {
      _setNativePlatformForTesting({} as any);
      const { err, calls } = invokeDeserialize(GeometricElement3d, makeRow("BisCore:PhysicalObject", bRepGeom()));

      assertBlockedHandshake(err);
      assert.strictEqual(calls.length, 0);
    });

    it("blocks GeometricElement2d.deserialize of a direct BRep JSON geometryStream on a pre-handshake addon", () => {
      _setNativePlatformForTesting({} as any);
      const { err, calls } = invokeDeserialize(GeometricElement2d, makeRow("BisCore:AnnotationElement2d", bRepGeom()));

      assertBlockedHandshake(err);
      assert.strictEqual(calls.length, 0);
    });

    it("does not block a binary geometryStream on deserialize (copied raw, documented residual)", () => {
      _setNativePlatformForTesting({} as any);
      const { err, calls } = invokeDeserialize(GeometricElement3d, makeRow("BisCore:PhysicalObject", new Uint8Array([1, 2, 3])));

      assert.isUndefined(err);
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].method, "convertOrUpdateGeometrySource");
    });

    it("reaches the native source converter for a BRep row when the loaded addon matches 2/38", () => {
      _setNativePlatformForTesting(matchingNativePlatform());
      const { err, calls } = invokeDeserialize(GeometricElement3d, makeRow("BisCore:PhysicalObject", bRepGeom()));

      assert.isUndefined(err);
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].method, "convertOrUpdateGeometrySource");
    });

    it("blocks GeometryPart.serialize of BRep geom on a pre-handshake addon with zero convert calls", () => {
      _setNativePlatformForTesting({} as any);
      const { err, calls } = invokeSerialize(GeometryPart, makePartProps({ geom: bRepGeom() }));

      assertBlockedHandshake(err);
      assert.strictEqual(calls.length, 0);
    });

    it("reaches the native part converter once for BRep geom when the loaded addon matches 2/38", () => {
      _setNativePlatformForTesting(matchingNativePlatform());
      const { err, calls } = invokeSerialize(GeometryPart, makePartProps({ geom: bRepGeom() }));

      assert.isUndefined(err);
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].method, "convertOrUpdateGeometryPart");
    });

    it("does not gate non-BRep GeometryPart geometry on a pre-handshake addon", () => {
      _setNativePlatformForTesting({} as any);
      const { err, calls } = invokeSerialize(GeometryPart, makePartProps({ geom: nonBRepGeom() }));

      assert.isUndefined(err);
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].method, "convertOrUpdateGeometryPart");
    });

    it("blocks GeometryPart.deserialize of a direct BRep JSON geometryStream on a pre-handshake addon", () => {
      _setNativePlatformForTesting({} as any);
      const { err, calls } = invokeDeserialize(GeometryPart, makePartRow(bRepGeom()));

      assertBlockedHandshake(err);
      assert.strictEqual(calls.length, 0);
    });

    it("does not block a binary GeometryPart geometryStream on deserialize", () => {
      _setNativePlatformForTesting({} as any);
      const { err, calls } = invokeDeserialize(GeometryPart, makePartRow(new Uint8Array([1, 2, 3])));

      assert.isUndefined(err);
      assert.strictEqual(calls.length, 1);
      assert.strictEqual(calls[0].method, "convertOrUpdateGeometryPart");
    });
  });
});
