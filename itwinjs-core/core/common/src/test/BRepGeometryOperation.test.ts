/*---------------------------------------------------------------------------------------------
* Copyright (c) Bentley Systems, Incorporated. All rights reserved.
* See LICENSE.md in the project root for license terms and full copyright notice.
*--------------------------------------------------------------------------------------------*/

import { describe, expect, it } from "vitest";
import { BREP_GEOMETRY_OPERATION_POLICY, BRepGeometryOperation } from "../geometry/ElementGeometry";

/**
 * 2026-12-06 native-gate handoff 3.6: the public BRepGeometryOperation enum and
 * its capability policy must stay exhaustive, and the removed legacy Thicken
 * (numeric 6) must not silently become a policy-covered operation again.
 */
describe("BRepGeometryOperation capability policy", () => {
  const numericMembers = Object.keys(BRepGeometryOperation)
    .filter((key) => !Number.isNaN(Number(key)))
    .map(Number)
    .sort((a, b) => a - b);

  it("classifies every numeric enum member", () => {
    expect(numericMembers).toEqual([0, 1, 2, 3, 4, 5, 7, 8, 9, 10, 11]);
    for (const operation of numericMembers) {
      const name = (BRepGeometryOperation as Record<number, string>)[operation];
      expect((BREP_GEOMETRY_OPERATION_POLICY as Record<string, string>)[name], `policy for op ${operation} ${name}`).toBe("allowed");
    }
  });

  it("has no Thicken member or BRepThickenProps-backed operation", () => {
    expect((BRepGeometryOperation as Record<string, unknown>).Thicken).toBeUndefined();
    expect((BREP_GEOMETRY_OPERATION_POLICY as Record<string, unknown>)[6]).toBeUndefined();
  });

  it("names every map key after an enum member", () => {
    expect(Object.keys(BREP_GEOMETRY_OPERATION_POLICY).sort()).toEqual(
      numericMembers.map((value) => BRepGeometryOperation[value]).sort(),
    );
  });
});
