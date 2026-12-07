/*---------------------------------------------------------------------------------------------
* Copyright (c) Bentley Systems, Incorporated. All rights reserved.
* See LICENSE.md in the project root for license terms and full copyright notice.
*--------------------------------------------------------------------------------------------*/

import { assert } from "chai";
import { IModelStatus } from "@itwin/core-bentley";
import { CurrentImdlVersion, MassPropertiesOperation } from "@itwin/core-common";
import { SnapshotDb } from "../../core-backend";
import { _clearNativePlatformForTesting, _setNativePlatformForTesting } from "../../internal/NativePlatform";
import { IModelTestUtils } from "../IModelTestUtils";
// Side-effect import: TestUtils registers the global before/after hooks that
// start and shut down IModelHost for standalone native tests.
import "../TestUtils";

/**
 * N7-FIX P1-1 real-native coverage: the public non-op BRep entry points must
 * pass the loaded addon handshake and reach the real native addon, and must
 * fail closed before native when the loaded addon is a pre-handshake build.
 */
describe("IModelDb non-op BRep entry points against the real native addon (N7-FIX P1-1)", () => {
  let imodel: SnapshotDb;
  const elementId = "0x29";

  before(() => {
    imodel = IModelTestUtils.createSnapshotFromSeed(
      IModelTestUtils.prepareOutputFile("NonOpBRepEntryHandshake", "NonOpBRepEntryHandshake.ibim"),
      IModelTestUtils.resolveAssetFile("mirukuru.ibim"));
  });

  after(() => {
    _clearNativePlatformForTesting();
    if (imodel && imodel.isOpen)
      imodel.close();
  });

  it("reaches the real addon for getMassProperties, elementGeometryRequest, updateElementGeometryCache and generateElementGraphics", async () => {
    const massProperties = await imodel.getMassProperties({
      operation: MassPropertiesOperation.AccumulateLengths,
      candidates: [elementId],
    });
    assert.isDefined(massProperties);

    let onGeometryCalled = false;
    const status = imodel.elementGeometryRequest({
      elementId,
      onGeometry: () => { onGeometryCalled = true; },
    });
    assert.strictEqual(status, IModelStatus.Success);
    assert.isTrue(onGeometryCalled, "native geometry stream callback must run");

    const cache = await imodel.updateElementGeometryCache({ id: elementId });
    assert.isDefined(cache);

    const graphics = await imodel.generateElementGraphics({
      id: "n7-non-op-handshake",
      elementId,
      toleranceLog10: -2,
      formatVersion: CurrentImdlVersion.Major,
    });
    assert.isTrue(undefined === graphics || graphics instanceof Uint8Array);
  });

  it("fails closed against the real addon when the loaded platform is a pre-handshake build", async () => {
    _setNativePlatformForTesting({} as any);
    try {
      const expectBlocked = async (promise: Promise<unknown>) => {
        try {
          await promise;
        } catch (err: any) {
          assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
          return;
        }
        assert.fail("expected blocked-unknown-capability");
      };

      // Element geometry is synchronous; cover it separately.
      try {
        imodel.elementGeometryRequest({ elementId, onGeometry: () => undefined });
        assert.fail("expected blocked-unknown-capability");
      } catch (err: any) {
        assert.strictEqual(err.iTwinErrorId?.key, "blocked-unknown-capability");
      }

      await expectBlocked(imodel.getMassProperties({ operation: MassPropertiesOperation.AccumulateLengths, candidates: [elementId] }));
      await expectBlocked(imodel.updateElementGeometryCache({ id: elementId }));
      await expectBlocked(imodel.generateElementGraphics({
        id: "n7-blocked",
        elementId,
        toleranceLog10: -2,
        formatVersion: CurrentImdlVersion.Major,
      }));
    } finally {
      _clearNativePlatformForTesting();
    }
  });
});
