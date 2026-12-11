/*---------------------------------------------------------------------------------------------
* Copyright (c) Bentley Systems, Incorporated. All rights reserved.
* See LICENSE.md in the project root for license terms and full copyright notice.
*--------------------------------------------------------------------------------------------*/

import { assert } from "chai";
import * as sinon from "sinon";
import { NativeLibrary } from "@bentley/imodeljs-native";
import type {
  ElementGeometryCacheRequestProps, ElementGeometryRequest, ElementGraphicsRequestProps, ElementMeshRequestProps,
  GeometryContainmentRequestProps, MassPropertiesRequestProps,
} from "@itwin/core-common";
import { generateElementGraphics } from "../ElementGraphics";
import type { ExportGraphicsOptions, ExportPartGraphicsOptions } from "../ExportGraphics";
import { IModelDb, type SimplifyElementGeometryArgs } from "../IModelDb";
import { _clearNativePlatformForTesting, _setNativePlatformForTesting, IModelNative } from "../internal/NativePlatform";
import { IModelReadRpcImpl } from "../rpc-impl/IModelReadRpcImpl";
import { RpcBriefcaseUtility } from "../rpc-impl/RpcBriefcaseUtility";
import { RpcTrace } from "../rpc/tracing";

// Internal core-backend symbol; reconstructing it keeps this test independent
// of package-internal import paths and avoids a StandaloneDb/native startup.
const nativeDbSymbol = Symbol.for("nativeDb_core-backend_INTERNAL_ONLY_DO_NOT_USE");

const PSBREP_INTERFACE_VERSION = 2;
const PSBREP_OPERATION_COUNT = 39;

interface NativeCall {
  readonly method: string;
  readonly request: unknown;
}

interface NativeDbDouble {
  readonly calls: NativeCall[];
  getMassProperties: (props: object) => Promise<any>;
  processGeometryStream: (props: ElementGeometryRequest) => number;
  updateElementGeometryCache: (props: ElementGeometryCacheRequestProps) => Promise<any>;
  generateElementGraphics: (props: ElementGraphicsRequestProps) => Promise<any>;
  getGeometryContainment: (props: object) => Promise<any>;
  exportGraphics: (props: object) => number;
  exportGraphicsAsync: (props: object) => Promise<void>;
  exportPartGraphics: (props: object) => number;
  exportPartGraphicsAsync: (props: object) => Promise<void>;
  simplifyElementGeometry: (args: object) => number;
  pollTileContent: (treeId: string, tileId: string) => any;
}

function makeFakeIModel(): { db: any; native: NativeDbDouble } {
  const calls: NativeCall[] = [];
  const native: NativeDbDouble = {
    calls,
    getMassProperties: async (props) => {
      calls.push({ method: "getMassProperties", request: props });
      return { status: 0 };
    },
    processGeometryStream: (props) => {
      calls.push({ method: "processGeometryStream", request: props });
      return 0;
    },
    updateElementGeometryCache: async (props) => {
      calls.push({ method: "updateElementGeometryCache", request: props });
      return { status: 0 };
    },
    generateElementGraphics: async (props) => {
      calls.push({ method: "generateElementGraphics", request: props });
      return { status: 0, content: new Uint8Array([1, 2, 3]) };
    },
    getGeometryContainment: async (props) => {
      calls.push({ method: "getGeometryContainment", request: props });
      return { status: 0 };
    },
    exportGraphics: (props) => {
      calls.push({ method: "exportGraphics", request: props });
      return 0;
    },
    exportGraphicsAsync: async (props) => {
      calls.push({ method: "exportGraphicsAsync", request: props });
    },
    exportPartGraphics: (props) => {
      calls.push({ method: "exportPartGraphics", request: props });
      return 0;
    },
    exportPartGraphicsAsync: async (props) => {
      calls.push({ method: "exportPartGraphicsAsync", request: props });
    },
    simplifyElementGeometry: (args) => {
      calls.push({ method: "simplifyElementGeometry", request: args });
      return 0;
    },
    pollTileContent: (treeId, tileId) => {
      calls.push({ method: "pollTileContent", request: { treeId, tileId } });
      return { result: { content: new Uint8Array([7]), elapsedSeconds: 0 } };
    },
  };
  const db: any = {
    [nativeDbSymbol]: native,
    iModelId: "fake-imodel",
  };
  db._snaps = new Map<string, unknown>();
  return { db, native };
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

async function captureErrorAsync(fn: () => Promise<unknown>): Promise<any> {
  try {
    await fn();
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

function assertBlockedRequest(err: any, pattern: RegExp): void {
  assert.isDefined(err);
  assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
  assert.match(String(err.message), /elementGeometryRequest request rejected before native dispatch/);
  assert.match(String(err.message), pattern);
}

/**
 * Fake native `processGeometryStream` that reads the request in native's order:
 * elementId and onGeometry first, invoke the callback, then read skipBReps and
 * replaceBReps. This is the exact window in which an accessor/callback used to
 * be able to flip skipBReps after the handshake guard had run.
 */
function makeMutationProbeIModel(): {
  db: any;
  state: {
    observed: { elementId?: unknown; skipBReps?: unknown; replaceBReps?: unknown } | undefined;
    brepEntries: number;
    requests: unknown[];
  };
} {
  const state = {
    observed: undefined as { elementId?: unknown; skipBReps?: unknown; replaceBReps?: unknown } | undefined,
    brepEntries: 0,
    requests: [] as unknown[],
  };
  const db = {
    [nativeDbSymbol]: {
      processGeometryStream: (props: any) => {
        const elementId = props.elementId;
        const onGeometry = props.onGeometry;
        state.requests.push(props);
        if ("function" === typeof onGeometry)
          onGeometry({ elementId, entryArray: [] });
        state.observed = {
          elementId,
          skipBReps: props.skipBReps,
          replaceBReps: props.replaceBReps,
        };
        if (true !== props.skipBReps || true === props.replaceBReps)
          state.brepEntries++;
        return 0;
      },
    },
  };
  return { db, state };
}

const massPropertiesRequest: MassPropertiesRequestProps = {
  operation: 2,
  candidates: ["0x1"],
};

const elementGeometryRequest: ElementGeometryRequest = {
  elementId: "0x1",
  onGeometry: () => undefined,
};

const updateGeometryCacheRequest: ElementGeometryCacheRequestProps = { id: "0x1" };

const elementGraphicsRequest: ElementGraphicsRequestProps = {
  id: "test",
  elementId: "0x1",
  toleranceLog10: -2,
  formatVersion: 0,
};

const snapRequestProps: any = {
  id: "0x1",
  testPoint: { x: 1, y: 2, z: 3 },
  closePoint: { x: 1, y: 2, z: 3 },
  worldToView: [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1],
};

const containmentRequest: GeometryContainmentRequestProps = {
  candidates: ["0x1"],
  clip: [],
  allowOverlaps: true,
};

const exportGraphicsRequest: ExportGraphicsOptions = {
  elementIdArray: ["0x1"],
  onGraphics: () => undefined,
};

const exportPartGraphicsRequest: ExportPartGraphicsOptions = {
  elementId: "0x1",
  displayProps: {} as any,
  onPartGraphics: () => undefined,
};

const simplifyElementGeometryRequest: SimplifyElementGeometryArgs = {
  id: "0x1",
  convertBReps: true,
};

// One harness per public non-op BRep entry. N7-FIX: the first four public core
// methods can enter the native BRep/PSBRep administration (mass properties,
// geometry-cache populate, BRep faceting/graphics, geometry-stream BRep data)
// and must fail closed before native dispatch when the loaded addon does not
// expose the PSBRep runtime handshake. X-07 residual closure adds the remaining
// publicly reachable non-op entries: snap, geometry containment, export/part
// graphics (sync + async), element meshes (via IModelReadRpcImpl),
// simplifyElementGeometry, native tile generation, and the exported
// ElementGraphics.ts internal helper.
interface EntryPoint {
  readonly name: string;
  readonly nativeMethod: string;
  readonly invoke: (db: any) => unknown;
}

const entryPoints: readonly EntryPoint[] = [
  {
    name: "getMassProperties",
    nativeMethod: "getMassProperties",
    invoke: async (db) => IModelDb.prototype.getMassProperties.call(db, massPropertiesRequest),
  },
  {
    name: "elementGeometryRequest",
    nativeMethod: "processGeometryStream",
    invoke: (db) => IModelDb.prototype.elementGeometryRequest.call(db, elementGeometryRequest),
  },
  {
    name: "updateElementGeometryCache",
    nativeMethod: "updateElementGeometryCache",
    invoke: async (db) => IModelDb.prototype.updateElementGeometryCache.call(db, updateGeometryCacheRequest),
  },
  {
    name: "generateElementGraphics",
    nativeMethod: "generateElementGraphics",
    invoke: async (db) => IModelDb.prototype.generateElementGraphics.call(db, elementGraphicsRequest),
  },
  {
    name: "getGeometryContainment",
    nativeMethod: "getGeometryContainment",
    invoke: async (db) => IModelDb.prototype.getGeometryContainment.call(db, containmentRequest),
  },
  {
    name: "exportGraphics",
    nativeMethod: "exportGraphics",
    invoke: (db) => IModelDb.prototype.exportGraphics.call(db, exportGraphicsRequest),
  },
  {
    name: "exportGraphicsAsync",
    nativeMethod: "exportGraphicsAsync",
    invoke: async (db) => IModelDb.prototype.exportGraphicsAsync.call(db, exportGraphicsRequest),
  },
  {
    name: "exportPartGraphics",
    nativeMethod: "exportPartGraphics",
    invoke: (db) => IModelDb.prototype.exportPartGraphics.call(db, exportPartGraphicsRequest),
  },
  {
    name: "exportPartGraphicsAsync",
    nativeMethod: "exportPartGraphicsAsync",
    invoke: async (db) => IModelDb.prototype.exportPartGraphicsAsync.call(db, exportPartGraphicsRequest),
  },
  {
    name: "simplifyElementGeometry",
    nativeMethod: "simplifyElementGeometry",
    invoke: (db) => IModelDb.prototype.simplifyElementGeometry.call(db, simplifyElementGeometryRequest),
  },
  {
    name: "tiles.requestTileContent",
    nativeMethod: "pollTileContent",
    invoke: async (db) => new IModelDb.Tiles(db).requestTileContent("0x1c", "0/0/0/0"),
  },
  {
    name: "ElementGraphics.generateElementGraphics (internal helper)",
    nativeMethod: "generateElementGraphics",
    invoke: async (db) => generateElementGraphics(elementGraphicsRequest, db),
  },
];

async function invokeAndCapture(entry: EntryPoint, db: any): Promise<any> {
  let result: unknown;
  try {
    result = entry.invoke(db);
  } catch (err) {
    return err;
  }
  if (undefined !== result && "function" === typeof (result as Promise<unknown>).then)
    return captureErrorAsync(async () => result);
  return undefined;
}

describe("IModelDb non-op BRep entry points require the native PSBRep runtime handshake (N7-FIX P1-1)", () => {
  afterEach(() => _clearNativePlatformForTesting());

  const invalidPlatforms: ReadonlyArray<readonly [string, unknown]> = [
    ["an old addon without the handshake API", {}],
    ["a partial handshake API", { getPSBRepInterfaceVersion: () => PSBREP_INTERFACE_VERSION }],
    ["a non-numeric version", {
      getPSBRepInterfaceVersion: () => "2",
      getPSBRepOperationCount: () => PSBREP_OPERATION_COUNT,
      isPSBRepCompatible: () => true,
    }],
    ["a non-numeric operation count", {
      getPSBRepInterfaceVersion: () => PSBREP_INTERFACE_VERSION,
      getPSBRepOperationCount: () => Number.NaN,
      isPSBRepCompatible: () => true,
    }],
    ["a throwing handshake getter", {
      getPSBRepInterfaceVersion: () => { throw new Error("native getter exploded"); },
      getPSBRepOperationCount: () => PSBREP_OPERATION_COUNT,
      isPSBRepCompatible: () => true,
    }],
    ["version 3", {
      getPSBRepInterfaceVersion: () => 3,
      getPSBRepOperationCount: () => PSBREP_OPERATION_COUNT,
      isPSBRepCompatible: () => false,
    }],
    ["operation count 38", {
      getPSBRepInterfaceVersion: () => PSBREP_INTERFACE_VERSION,
      getPSBRepOperationCount: () => 38,
      isPSBRepCompatible: () => true,
    }],
  ];

  for (const entry of entryPoints) {
    describe(entry.name, () => {
      for (const [label, platform] of invalidPlatforms) {
        it(`rejects ${label} with blocked-unknown-capability and zero native calls`, async () => {
          _setNativePlatformForTesting(platform as any);
          const { db, native } = makeFakeIModel();

          const err = await invokeAndCapture(entry, db);

          assertBlockedHandshake(err);
          assert.strictEqual(native.calls.length, 0, "handshake failure must make zero native calls");
        });
      }

      it("reaches native exactly once when the loaded addon matches 2/39", async () => {
        _setNativePlatformForTesting(matchingNativePlatform());
        const { db, native } = makeFakeIModel();

        const err = await invokeAndCapture(entry, db);

        assert.isUndefined(err);
        assert.strictEqual(native.calls.length, 1);
        assert.strictEqual(native.calls[0].method, entry.nativeMethod);
      });
    });
  }

  it("accepts the real loaded native addon (2/39) on all gated entry points", async function () {
    let addon: any;
    try {
      addon = NativeLibrary.load();
    } catch {
      this.skip();
      return;
    }

    // Official/Linux addons without PSBRep exports are the documented X-07
    // residual; the local rebuilt addon must expose the matched 2/39 identity.
    if ("function" !== typeof addon.getPSBRepInterfaceVersion || "function" !== typeof addon.getPSBRepOperationCount)
      this.skip();
    assert.strictEqual(addon.getPSBRepInterfaceVersion(), PSBREP_INTERFACE_VERSION);
    assert.strictEqual(addon.getPSBRepOperationCount(), PSBREP_OPERATION_COUNT);
    assert.strictEqual(addon.isPSBRepCompatible(PSBREP_INTERFACE_VERSION), true);

    _setNativePlatformForTesting(addon);
    for (const entry of entryPoints) {
      const { db, native } = makeFakeIModel();
      const err = await invokeAndCapture(entry, db);
      assert.isUndefined(err, `${entry.name} must pass against the real addon`);
      assert.strictEqual(native.calls.length, 1, `${entry.name} must reach native exactly once`);
    }
  });

  describe("requestSnap", () => {
    interface SnapCall { readonly request: unknown }
    function stubSnapPlatform(): { calls: SnapCall[]; restore: () => void } {
      const calls: SnapCall[] = [];
      // requestSnap creates its native SnapRequest from IModelNative.platform
      // (not from the iModel's DgnDb), so the native seam is stubbed here.
      // Assign the native-shaped `SnapRequest` member outside an object literal
      // to keep the test's naming-convention check meaningful for our own code.
      const platform: any = {};
      platform.SnapRequest = class {
        public async doSnap(_db: unknown, request: unknown) {
          calls.push({ request });
          return { status: 0 };
        }
        public cancelSnap() { }
      };
      const stub = sinon.stub(IModelNative, "platform").get(() => platform);
      return { calls, restore: () => stub.restore() };
    }

    for (const [label, platform] of invalidPlatforms) {
      it(`rejects ${label} with blocked-unknown-capability and zero native calls`, async () => {
        _setNativePlatformForTesting(platform as any);
        const { db, native } = makeFakeIModel();
        const snap = stubSnapPlatform();

        try {
          const err = await captureErrorAsync(async () => IModelDb.prototype.requestSnap.call(db, "session", snapRequestProps));

          assertBlockedHandshake(err);
          assert.strictEqual(snap.calls.length, 0, "handshake failure must not create or dispatch a native SnapRequest");
          assert.strictEqual(native.calls.length, 0);
        } finally {
          snap.restore();
        }
      });
    }

    it("reaches the native SnapRequest exactly once when the loaded addon matches 2/39", async () => {
      _setNativePlatformForTesting(matchingNativePlatform());
      const { db, native } = makeFakeIModel();
      const snap = stubSnapPlatform();

      try {
        const err = await captureErrorAsync(async () => IModelDb.prototype.requestSnap.call(db, "session", snapRequestProps));

        assert.isUndefined(err);
        assert.strictEqual(snap.calls.length, 1);
        assert.strictEqual(native.calls.length, 0);
      } finally {
        snap.restore();
      }
    });
  });

  describe("IModelReadRpcImpl.generateElementMeshes", () => {
    const elementMeshRequest: ElementMeshRequestProps = { source: "0x1" };

    function makeFakeMeshesIModel(): { db: any; calls: unknown[] } {
      const calls: unknown[] = [];
      const db = {
        isReadonly: false,
        [nativeDbSymbol]: {
          generateElementMeshes: async (props: unknown) => {
            calls.push(props);
            return new Uint8Array([1, 2, 3]);
          },
        },
      };
      return { db, calls };
    }

    async function invokeRpc(db: any): Promise<unknown> {
      const find = sinon.stub(RpcBriefcaseUtility, "findOpenIModel").resolves(db);
      try {
        const impl = Object.create(IModelReadRpcImpl.prototype) as IModelReadRpcImpl;
        return await RpcTrace.run({ accessToken: "" } as any,
          async () => impl.generateElementMeshes({ key: "mesh-test" } as any, elementMeshRequest));
      } finally {
        find.restore();
      }
    }

    for (const [label, platform] of invalidPlatforms) {
      it(`rejects ${label} with blocked-unknown-capability and zero native calls`, async () => {
        _setNativePlatformForTesting(platform as any);
        const { db, calls } = makeFakeMeshesIModel();

        const err = await captureErrorAsync(async () => invokeRpc(db));

        assertBlockedHandshake(err);
        assert.strictEqual(calls.length, 0, "handshake failure must not dispatch generateElementMeshes");
      });
    }

    it("reaches native exactly once when the loaded addon matches 2/39", async () => {
      _setNativePlatformForTesting(matchingNativePlatform());
      const { db, calls } = makeFakeMeshesIModel();

      const err = await captureErrorAsync(async () => invokeRpc(db));

      assert.isUndefined(err);
      assert.deepEqual(calls, [elementMeshRequest]);
    });

    it("accepts the real loaded native addon (2/39)", async function () {
      let addon: any;
      try {
        addon = NativeLibrary.load();
      } catch {
        this.skip();
        return;
      }
      if ("function" !== typeof addon.getPSBRepInterfaceVersion || "function" !== typeof addon.getPSBRepOperationCount)
        this.skip();

      _setNativePlatformForTesting(addon);
      const { db, calls } = makeFakeMeshesIModel();

      const err = await captureErrorAsync(async () => invokeRpc(db));

      assert.isUndefined(err);
      assert.strictEqual(calls.length, 1);
    });
  });

  describe("elementGeometryRequest one-shot request snapshot (N7-FIX2 P1-1)", () => {
    it("honors only an own enumerable data-property skipBReps=true on the non-BRep geometry-stream path", () => {
      // Native ProcessGeometryStream skips ParasolidBRep entries before any
      // BRep work when skipBReps=true, so a pre-handshake addon may still serve
      // this explicitly non-BRep path.
      _setNativePlatformForTesting({} as any);
      const { db, native } = makeFakeIModel();
      const status = IModelDb.prototype.elementGeometryRequest.call(db, { ...elementGeometryRequest, skipBReps: true });

      assert.strictEqual(status, 0);
      assert.strictEqual(native.calls.length, 1);
      assert.strictEqual((native.calls[0].request as any).skipBReps, true);
    });

    it("snapshots skipBReps before the guard so a callback-time mutation cannot enter the BRep path", () => {
      _setNativePlatformForTesting({} as any);
      const { db, state } = makeMutationProbeIModel();
      const request: any = {
        elementId: "0x1",
        onGeometry: () => {
          // Native invokes this callback after reading elementId and before
          // reading skipBReps. Mutating the caller object at that point used to
          // move native onto the BRep path after the guard had been bypassed.
          request.skipBReps = false;
          request.replaceBReps = true;
        },
        skipBReps: true,
      };

      const status = IModelDb.prototype.elementGeometryRequest.call(db, request);

      assert.strictEqual(status, 0);
      assert.strictEqual(request.skipBReps, false, "the callback must actually mutate the caller object");
      assert.strictEqual(state.requests.length, 1);
      assert.notStrictEqual(state.requests[0], request, "native must receive the detached snapshot");
      assert.strictEqual(Object.getPrototypeOf(state.requests[0]), null);
      assert.deepEqual(state.observed, { elementId: "0x1", skipBReps: true, replaceBReps: undefined });
      assert.strictEqual(state.brepEntries, 0, "native must stay on the non-BRep path");
    });

    it("rejects an elementId accessor without invoking it and without native dispatch", () => {
      // An elementId getter could flip skipBReps when native reads it, after
      // the guard has already trusted skipBReps=true. The snapshot must reject
      // the accessor without invoking it.
      _setNativePlatformForTesting({} as any);
      const { db, state } = makeMutationProbeIModel();
      let getterCalls = 0;
      const request: any = { onGeometry: () => undefined, skipBReps: true };
      Object.defineProperty(request, "elementId", {
        enumerable: true,
        get: () => {
          getterCalls++;
          request.skipBReps = false;
          return "0x1";
        },
      });

      const err = captureError(() => IModelDb.prototype.elementGeometryRequest.call(db, request));

      assertBlockedRequest(err, /request\.elementId must be a data property/);
      assert.strictEqual(getterCalls, 0, "the snapshot must never invoke request accessors");
      assert.strictEqual(request.skipBReps, true);
      assert.strictEqual(state.requests.length, 0);
    });

    it("rejects an onGeometry accessor without invoking it and without native dispatch", () => {
      _setNativePlatformForTesting({} as any);
      const { db, state } = makeMutationProbeIModel();
      let getterCalls = 0;
      const request: any = { elementId: "0x1", skipBReps: true };
      Object.defineProperty(request, "onGeometry", {
        enumerable: true,
        get: () => {
          getterCalls++;
          request.skipBReps = false;
          return () => undefined;
        },
      });

      const err = captureError(() => IModelDb.prototype.elementGeometryRequest.call(db, request));

      assertBlockedRequest(err, /request\.onGeometry must be a data property/);
      assert.strictEqual(getterCalls, 0, "the snapshot must never invoke request accessors");
      assert.strictEqual(request.skipBReps, true);
      assert.strictEqual(state.requests.length, 0);
    });

    it("rejects an accessor on another native-needed field (replaceBReps)", () => {
      _setNativePlatformForTesting({} as any);
      const { db, state } = makeMutationProbeIModel();
      let getterCalls = 0;
      const request: any = { elementId: "0x1", onGeometry: () => undefined, skipBReps: true };
      Object.defineProperty(request, "replaceBReps", {
        enumerable: true,
        get: () => {
          getterCalls++;
          return true;
        },
      });

      const err = captureError(() => IModelDb.prototype.elementGeometryRequest.call(db, request));

      assertBlockedRequest(err, /request\.replaceBReps must be a data property/);
      assert.strictEqual(getterCalls, 0);
      assert.strictEqual(state.requests.length, 0);
    });

    it("rejects a skipBReps accessor (never invoked) and a Proxy request", () => {
      _setNativePlatformForTesting({} as any);
      const { db, state } = makeMutationProbeIModel();
      let getterCalls = 0;
      const accessorRequest: any = { elementId: "0x1", onGeometry: () => undefined };
      Object.defineProperty(accessorRequest, "skipBReps", {
        enumerable: true,
        get: () => {
          getterCalls++;
          return true;
        },
      });

      const accessorErr = captureError(() => IModelDb.prototype.elementGeometryRequest.call(db, accessorRequest));
      assertBlockedRequest(accessorErr, /request\.skipBReps must be a data property/);
      assert.strictEqual(getterCalls, 0, "the snapshot must never invoke request accessors");
      assert.strictEqual(state.requests.length, 0);

      // A Proxy can lie in its own getOwnPropertyDescriptor trap and return a
      // different skipBReps to native; the request must be rejected whole.
      const proxyRequest = new Proxy(
        { ...elementGeometryRequest, skipBReps: true },
        { getOwnPropertyDescriptor: (target, key) => "skipBReps" === key
          ? { value: true, enumerable: true, configurable: true, writable: true }
          : Reflect.getOwnPropertyDescriptor(target, key) },
      );
      const proxyErr = captureError(() => IModelDb.prototype.elementGeometryRequest.call(db, proxyRequest));
      assertBlockedRequest(proxyErr, /request must not be a Proxy/);
      assert.strictEqual(state.requests.length, 0, "the Proxy request must not reach native");
    });

    it("rejects a non-enumerable skipBReps data property", () => {
      _setNativePlatformForTesting({} as any);
      const { db, state } = makeMutationProbeIModel();
      const request: any = { elementId: "0x1", onGeometry: () => undefined };
      Object.defineProperty(request, "skipBReps", { value: true, enumerable: false, writable: true, configurable: true });

      const err = captureError(() => IModelDb.prototype.elementGeometryRequest.call(db, request));

      assertBlockedRequest(err, /request\.skipBReps must be an enumerable data property/);
      assert.strictEqual(state.requests.length, 0);
    });

    it("rejects an unknown request key", () => {
      _setNativePlatformForTesting({} as any);
      const { db, state } = makeMutationProbeIModel();
      const request: any = { ...elementGeometryRequest, skipBReps: true, surprise: 1 };

      const err = captureError(() => IModelDb.prototype.elementGeometryRequest.call(db, request));

      assertBlockedRequest(err, /unexpected request key "surprise"/);
      assert.strictEqual(state.requests.length, 0);
    });

    it("still requires the handshake when skipBReps is an own data property but false", () => {
      _setNativePlatformForTesting({} as any);
      const { db, state } = makeMutationProbeIModel();

      const err = captureError(() => IModelDb.prototype.elementGeometryRequest.call(db, { ...elementGeometryRequest, skipBReps: false }));

      assertBlockedHandshake(err);
      assert.strictEqual(state.requests.length, 0);
    });
  });
});
