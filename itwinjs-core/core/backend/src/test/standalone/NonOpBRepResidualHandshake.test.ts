/*---------------------------------------------------------------------------------------------
* Copyright (c) Bentley Systems, Incorporated. All rights reserved.
* See LICENSE.md in the project root for license terms and full copyright notice.
*--------------------------------------------------------------------------------------------*/

import { assert } from "chai";
import * as sinon from "sinon";
import { DbResult, IModelStatus } from "@itwin/core-bentley";
import {
  BatchType, Code, ContentIdProvider, CurrentImdlVersion, defaultTileOptions, ElementMeshRequestProps, GeometryPartProps,
  GeometryStreamBuilder, IModel, iModelTileTreeIdToString, PhysicalElementProps,
} from "@itwin/core-common";
import {
  ClipMaskXYZRangePlanes, ClipShape, ClipVector, Loop, Matrix4d, Point3d, Range3d, Sphere,
} from "@itwin/core-geometry";
import { IModelDb, PhysicalObject, SnapshotDb } from "../../core-backend";
import { withEditTxn } from "../../EditTxn";
import { GeometricElement, GeometryPart } from "../../Element";
import { generateElementGraphics } from "../../ElementGraphics";
import type { ExportPartInstanceInfo } from "../../ExportGraphics";
import { _clearNativePlatformForTesting, _setNativePlatformForTesting, tryGetNativePlatform } from "../../internal/NativePlatform";
import { GeometricModel3d } from "../../Model";
import { IModelReadRpcImpl } from "../../rpc-impl/IModelReadRpcImpl";
import { RpcBriefcaseUtility } from "../../rpc-impl/RpcBriefcaseUtility";
import { RpcTrace } from "../../rpc/tracing";
import { IModelTestUtils } from "../IModelTestUtils";
// Side-effect import: TestUtils registers the global before/after hooks that
// start and shut down IModelHost for standalone native tests.
import "../TestUtils";

/**
 * X-07 residual closure: every publicly reachable non-op BRep entry that is
 * left after N7-FIX/N7-FIX2 (snap, geometry containment, export/part graphics,
 * element meshes, simplifyElementGeometry, native tile generation and the
 * exported ElementGraphics.ts helper) must pass the loaded addon handshake and
 * must fail closed before native on a pre-handshake addon.
 */
describe("X-07 residual non-op BRep entries against the real native addon", () => {
  let imodel: SnapshotDb;
  let seedModel: string;
  let seedCategory: string;
  let sphereElementId: string;
  let partId: string;
  let partInstanceId: string;
  let partDisplayProps: any;

  function addonMatchesBaseline(): boolean {
    const native = tryGetNativePlatform() as any;
    return "function" === typeof native?.getPSBRepInterfaceVersion
      && 2 === native.getPSBRepInterfaceVersion()
      && "function" === typeof native?.getPSBRepOperationCount
      && 38 === native.getPSBRepOperationCount();
  }

  before(function () {
    imodel = IModelTestUtils.createSnapshotFromSeed(
      IModelTestUtils.prepareOutputFile("NonOpBRepResidualHandshake", "NonOpBRepResidualHandshake.bim"),
      IModelTestUtils.resolveAssetFile("CompatibilityTestSeed.bim"));

    const seedElement = imodel.elements.getElement<GeometricElement>("0x1d");
    assert.exists(seedElement);
    seedModel = seedElement.model;
    seedCategory = seedElement.category;

    const elementBuilder = new GeometryStreamBuilder();
    elementBuilder.appendGeometry(Sphere.createCenterRadius(Point3d.createZero(), 1));
    const elementProps: PhysicalElementProps = {
      classFullName: PhysicalObject.classFullName,
      model: seedModel,
      category: seedCategory,
      code: Code.createEmpty(),
      geom: elementBuilder.geometryStream,
    };
    sphereElementId = withEditTxn(imodel, (txn) => txn.insertElement(elementProps));

    const partBuilder = new GeometryStreamBuilder();
    partBuilder.appendGeometry(Loop.createPolygon([
      Point3d.createZero(), Point3d.create(1, 0, 0), Point3d.create(1, 1, 0), Point3d.create(0, 1, 0),
    ]));
    const partProps: GeometryPartProps = {
      classFullName: GeometryPart.classFullName,
      model: IModel.dictionaryId,
      code: Code.createEmpty(),
      geom: partBuilder.geometryStream,
    };
    partId = withEditTxn(imodel, (txn) => txn.insertElement(partProps));

    const instanceBuilder = new GeometryStreamBuilder();
    instanceBuilder.appendGeometryPart3d(partId, Point3d.create(7, 8, 9));
    const instanceProps: PhysicalElementProps = {
      classFullName: PhysicalObject.classFullName,
      model: seedModel,
      category: seedCategory,
      code: Code.createEmpty(),
      geom: instanceBuilder.geometryStream,
    };
    partInstanceId = withEditTxn(imodel, (txn) => txn.insertElement(instanceProps));

    const partInstanceArray: ExportPartInstanceInfo[] = [];
    const exportStatus = imodel.exportGraphics({
      elementIdArray: [partInstanceId],
      onGraphics: () => undefined,
      partInstanceArray,
    });
    assert.strictEqual(exportStatus, DbResult.BE_SQLITE_OK);
    assert.lengthOf(partInstanceArray, 1);
    partDisplayProps = partInstanceArray[0].displayProps;
  });

  after(() => {
    _clearNativePlatformForTesting();
    if (imodel && imodel.isOpen)
      imodel.close();
  });

  function expectBlocked(fn: () => unknown): void {
    try {
      const result = fn();
      if (undefined !== result && "function" === typeof (result as Promise<unknown>).then)
        throw new Error("expected a synchronous rejection");
    } catch (err: any) {
      assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
      assert.match(String(err.message), /native PSBRep runtime handshake failed/);
      return;
    }
    assert.fail("expected blocked-unknown-capability");
  }

  async function expectBlockedAsync(fn: () => Promise<unknown>): Promise<void> {
    try {
      await fn();
    } catch (err: any) {
      assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
      assert.match(String(err.message), /native PSBRep runtime handshake failed/);
      return;
    }
    assert.fail("expected blocked-unknown-capability");
  }

  async function invokeGenerateElementMeshes(props: ElementMeshRequestProps): Promise<Uint8Array> {
    return RpcTrace.run({ accessToken: "dummy" } as any, async () => {
      const find = sinon.stub(RpcBriefcaseUtility, "findOpenIModel").resolves(imodel);
      try {
        const impl = Object.create(IModelReadRpcImpl.prototype) as IModelReadRpcImpl;
        return await impl.generateElementMeshes({ key: "x07-residual" }, props);
      } finally {
        find.restore();
      }
    });
  }

  it("reaches the real addon for snap, containment, export/part graphics and simplifyElementGeometry", async function () {
    if (!addonMatchesBaseline())
      this.skip();

    const snap = await imodel.requestSnap("x07-residual", {
      id: sphereElementId,
      testPoint: { x: 0, y: 0, z: 0 },
      closePoint: { x: 0, y: 0, z: 0 },
      worldToView: Matrix4d.createIdentity().toJSON(),
    });
    assert.isDefined(snap.status);

    const clip = ClipVector.createEmpty();
    clip.appendReference(ClipShape.createBlock(
      Range3d.createXYZXYZ(-2, -2, -2, 2, 2, 2), ClipMaskXYZRangePlanes.All, false, false));
    const containment = await imodel.getGeometryContainment({
      candidates: [sphereElementId],
      clip: clip.toJSON(),
      allowOverlaps: true,
    });
    assert.isDefined(containment.status);

    const infos: unknown[] = [];
    assert.strictEqual(imodel.exportGraphics({
      elementIdArray: [sphereElementId],
      onGraphics: (info) => infos.push(info),
    }), DbResult.BE_SQLITE_OK);
    assert.isAtLeast(infos.length, 1);

    const asyncInfos: unknown[] = [];
    await imodel.exportGraphicsAsync({
      elementIdArray: [sphereElementId],
      onGraphics: (info) => asyncInfos.push(info),
    });
    assert.isAtLeast(asyncInfos.length, 1);

    const partInfos: unknown[] = [];
    assert.strictEqual(imodel.exportPartGraphics({
      elementId: partId,
      displayProps: partDisplayProps,
      onPartGraphics: (info) => partInfos.push(info),
    }), DbResult.BE_SQLITE_OK);
    assert.isAtLeast(partInfos.length, 1);

    const asyncPartInfos: unknown[] = [];
    await imodel.exportPartGraphicsAsync({
      elementId: partId,
      displayProps: partDisplayProps,
      onPartGraphics: (info) => asyncPartInfos.push(info),
    });
    assert.isAtLeast(asyncPartInfos.length, 1);

    assert.strictEqual(imodel.simplifyElementGeometry({ id: sphereElementId, convertBReps: false }), IModelStatus.Success);
  });

  it("reaches the real addon for generateElementMeshes and the ElementGraphics helper", async function () {
    if (!addonMatchesBaseline())
      this.skip();

    const meshes = await invokeGenerateElementMeshes({ source: sphereElementId });
    assert.instanceOf(meshes, Uint8Array);
    assert.isAbove(meshes.length, 0);

    const graphics = await generateElementGraphics({
      id: "x07-residual-helper",
      elementId: sphereElementId,
      toleranceLog10: -2,
      formatVersion: CurrentImdlVersion.Major,
    }, imodel);
    assert.isTrue(undefined === graphics || graphics instanceof Uint8Array);
  });

  it("reaches the real addon for native tile generation", async function () {
    if (!addonMatchesBaseline())
      this.skip();

    let tileProps: { treeId: string; contentId: string } | undefined;
    for (const modelId of imodel.queryEntityIds({ from: GeometricModel3d.classFullName, limit: IModelDb.maxLimit })) {
      let model: GeometricModel3d;
      try {
        model = imodel.models.getModel<GeometricModel3d>(modelId);
      } catch {
        continue;
      }
      if (model.isNotSpatiallyLocated || model.isTemplate)
        continue;

      const treeId = iModelTileTreeIdToString(modelId, { type: BatchType.Primary, edges: false as const }, defaultTileOptions);
      try {
        const treePropsForModel = await imodel.tiles.requestTileTreeProps(treeId);
        if (treePropsForModel.rootTile.maximumSize === 0 && treePropsForModel.rootTile.isLeaf === true)
          continue;
      } catch {
        continue;
      }

      tileProps = { treeId, contentId: ContentIdProvider.create(true, defaultTileOptions).rootContentId };
      break;
    }

    if (undefined === tileProps)
      this.skip();

    const tile = await imodel.tiles.requestTileContent(tileProps.treeId, tileProps.contentId);
    assert.instanceOf(tile.content, Uint8Array);
  });

  it("fails closed against the real addon when the loaded platform is a pre-handshake build", async () => {
    _setNativePlatformForTesting({} as any);
    try {
      await expectBlockedAsync(async () => imodel.requestSnap("x07-blocked", {
        id: sphereElementId,
        testPoint: { x: 0, y: 0, z: 0 },
        closePoint: { x: 0, y: 0, z: 0 },
        worldToView: Matrix4d.createIdentity().toJSON(),
      }));

      await expectBlockedAsync(async () => imodel.getGeometryContainment({
        candidates: [sphereElementId],
        clip: ClipVector.createEmpty().toJSON(),
        allowOverlaps: true,
      }));

      expectBlocked(() => imodel.exportGraphics({
        elementIdArray: [sphereElementId],
        onGraphics: () => undefined,
      }));

      await expectBlockedAsync(async () => imodel.exportGraphicsAsync({
        elementIdArray: [sphereElementId],
        onGraphics: () => undefined,
      }));

      expectBlocked(() => imodel.exportPartGraphics({
        elementId: partId,
        displayProps: partDisplayProps,
        onPartGraphics: () => undefined,
      }));

      await expectBlockedAsync(async () => imodel.exportPartGraphicsAsync({
        elementId: partId,
        displayProps: partDisplayProps,
        onPartGraphics: () => undefined,
      }));

      expectBlocked(() => imodel.simplifyElementGeometry({ id: sphereElementId, convertBReps: false }));

      await expectBlockedAsync(async () => invokeGenerateElementMeshes({ source: sphereElementId }));

      await expectBlockedAsync(async () => imodel.tiles.requestTileContent("0x1c", "0/0/0/0"));

      await expectBlockedAsync(async () => generateElementGraphics({
        id: "x07-blocked-helper",
        elementId: sphereElementId,
        toleranceLog10: -2,
        formatVersion: CurrentImdlVersion.Major,
      }, imodel));
    } finally {
      _clearNativePlatformForTesting();
    }
  });
});
