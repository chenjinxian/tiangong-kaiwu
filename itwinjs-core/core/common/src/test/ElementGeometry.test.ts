/*---------------------------------------------------------------------------------------------
* Copyright (c) Bentley Systems, Incorporated. All rights reserved.
* See LICENSE.md in the project root for license terms and full copyright notice.
*--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { BRepGeometryCreate, BRepGeometryOperation, BRepGeometrySweepHelixParameters, BRepSweepProps } from "../geometry/ElementGeometry";

describe("BRepGeometryCreate sweepHelix", () => {
  it("accepts and JSON round-trips right-handed parameters with startDirection", () => {
    const sweepHelix: BRepGeometrySweepHelixParameters = {
      origin: [0.1, 0.2, 0.3],
      axis: [0, 0, 1],
      radius: 0.05,
      pitch: 0.02,
      turns: 3.5,
      handedness: "right",
      startDirection: [1, 0, 0],
    };
    const createProps: BRepGeometryCreate = {
      operation: BRepGeometryOperation.Sweep,
      entryArray: [],
      onResult: () => undefined,
      parameters: { sweepHelix },
    };

    const roundTripped = JSON.parse(JSON.stringify(createProps.parameters)) as BRepSweepProps;
    expect(roundTripped).toEqual({ sweepHelix });
    expect(roundTripped.sweepHelix).toEqual(sweepHelix);
    expect(roundTripped.sweepHelix?.origin).toEqual([0.1, 0.2, 0.3]);
    expect(roundTripped.sweepHelix?.axis).toEqual([0, 0, 1]);
    expect(roundTripped.sweepHelix?.radius).toBe(0.05);
    expect(roundTripped.sweepHelix?.pitch).toBe(0.02);
    expect(roundTripped.sweepHelix?.turns).toBe(3.5);
    expect(roundTripped.sweepHelix?.handedness).toBe("right");
    expect(roundTripped.sweepHelix?.startDirection).toEqual([1, 0, 0]);
  });

  it("accepts and JSON round-trips left-handed parameters without startDirection", () => {
    const sweepHelix: BRepGeometrySweepHelixParameters = {
      origin: { x: 0, y: 0, z: 0 },
      axis: [0, 1, 0],
      radius: 1.25,
      pitch: 4,
      turns: 2,
      handedness: "left",
    };
    const parameters: BRepSweepProps = { sweepHelix };
    const createProps: BRepGeometryCreate = {
      operation: BRepGeometryOperation.Sweep,
      entryArray: [],
      onResult: () => undefined,
      parameters,
    };

    const roundTripped = JSON.parse(JSON.stringify(createProps.parameters)) as BRepSweepProps;
    expect(roundTripped).toEqual({ sweepHelix });
    expect(roundTripped.sweepHelix).toEqual(sweepHelix);
    expect(roundTripped.sweepHelix?.handedness).toBe("left");
    expect(roundTripped.sweepHelix).not.toHaveProperty("startDirection");
  });
});
