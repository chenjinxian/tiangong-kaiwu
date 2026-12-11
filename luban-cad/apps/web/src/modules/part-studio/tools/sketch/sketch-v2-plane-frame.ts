/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * K10 v2 web tool slice（2026-12-09，默认 off）：活动 v2 设计
 * `plane.resolvedFrame` → 工具坐标架的**严格**换算（有限/非零/正交/右手系）。
 *
 * 与 `sketch-conic-logic.conicPlaneFrameFromDesign` 同一严格口径（B01 显示层
 * 同源）；非法帧返回 undefined（调用方整帧 fail-closed，绝不回退 XY 缺省或
 * 把旧平面坐标写入新草图）。本模块零写、零 RPC、不注册工具。
 */

import type { SketchDesignV2Read } from '@luban-cad/shared';
import {
  sketchPlaneFrameFrom,
  type SketchPlaneFrame,
} from './sketch-plane.js';

function isFiniteNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value);
}

function isFiniteVector(value: { x: unknown; y: unknown; z: unknown } | undefined): boolean {
  return value !== undefined
    && isFiniteNumber(value.x)
    && isFiniteNumber(value.y)
    && isFiniteNumber(value.z);
}

function dot(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
): number {
  return a.x * b.x + a.y * b.y + a.z * b.z;
}

function cross(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
): { x: number; y: number; z: number } {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

function length(value: { x: number; y: number; z: number }): number {
  return Math.sqrt(dot(value, value));
}

/**
 * v2 design `plane.resolvedFrame` → 工具坐标架。严格校验：
 * 有限、非零、两两正交、右手系（normal ≈ xAxis × yAxis）。任一失败返回
 * undefined（调用方 fail-closed；不回落缺省 XY）。
 */
export function sketchV2PlaneFrameFromDesign(
  design: SketchDesignV2Read,
): SketchPlaneFrame | undefined {
  // 运行时防御：显示层测试替身可能省略 definition（类型上非可选）；此时
  // 整帧 fail-closed，绝不读 undefined.plane。
  const frame = design?.definition?.plane?.resolvedFrame;
  if (frame === undefined)
    return undefined;
  const { origin, xAxis, yAxis, normal } = frame;
  if (
    !isFiniteVector(origin)
    || !isFiniteVector(xAxis)
    || !isFiniteVector(yAxis)
    || !isFiniteVector(normal)
  ) {
    return undefined;
  }
  const xLength = length(xAxis);
  const yLength = length(yAxis);
  const nLength = length(normal);
  if (xLength <= 1e-9 || yLength <= 1e-9 || nLength <= 1e-9)
    return undefined;
  if (Math.abs(dot(xAxis, yAxis)) > 1e-8 * xLength * yLength)
    return undefined;
  if (Math.abs(dot(xAxis, normal)) > 1e-8 * xLength * nLength)
    return undefined;
  if (Math.abs(dot(yAxis, normal)) > 1e-8 * yLength * nLength)
    return undefined;
  const handed = cross(xAxis, yAxis);
  const tolerance = 1e-8 * xLength * yLength;
  if (
    Math.abs(handed.x - normal.x) > tolerance
    || Math.abs(handed.y - normal.y) > tolerance
    || Math.abs(handed.z - normal.z) > tolerance
  ) {
    return undefined;
  }
  return sketchPlaneFrameFrom({ origin, normal, xDir: xAxis });
}
