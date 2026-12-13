/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Web W-03 default-off v2 sketch **creation** helpers.
 *
 * Boundary:
 * - The v2 creation path is reachable ONLY when
 *   `VITE_SKETCH_V2_EDITOR=enforce` AND `VITE_SKETCH_V2_MODE !== off` (both
 *   existing fail-closed resolvers). Otherwise the existing legacy
 *   `insertSketch` path is used byte-for-byte.
 * - This module builds the strict shared `CreateSketchV2RequestV1` from the
 *   dialog plane snapshot (`SketchPlaneDto` -> orthonormal right-handed
 *   `SketchPlaneFrame`) and re-validates it with the shared parser before any
 *   send. It never mints IDs and never writes BIS/params directly.
 * - The response is re-validated with the shared strict parser; a malformed
 *   response is a local `web-sketch-v2-create/invalid-result`, never a partial
 *   success. Backend `sketch/*` codes are surfaced unchanged.
 * - No capability flag/registry change; the default build behavior is
 *   unchanged.
 */

import {
  type CreateSketchV2ErrorCode,
  type CreateSketchV2RequestV1,
  type CreateSketchV2ResultV1,
  type SketchOutputStateV1,
  type SketchPlaneDto,
  type SketchPlaneFrame,
  type SketchPoint3,
  type SketchVector3,
  validateCreateSketchV2RequestV1,
  validateCreateSketchV2ResultV1,
} from '@luban-cad/shared';
import { resolveSketchV2EditorMode } from './sketch-v2-editor.js';
import { resolveSketchV2Mode } from './sketch-v2-readsurface.js';

/** Local + backend stable codes surfaced by the web create slice. */
export type SketchV2CreateIssueCode =
  | CreateSketchV2ErrorCode
  | 'web-sketch-v2-create/invalid-plane'
  | 'web-sketch-v2-create/invalid-request'
  | 'web-sketch-v2-create/invalid-result'
  | 'web-sketch-v2-create/transport-failed';

export interface SketchV2CreateIssue {
  readonly code: SketchV2CreateIssueCode;
  readonly path: string;
  readonly message: string;
}

// =============================================================================
// Gate
// =============================================================================

export interface SketchV2CreateGate {
  readonly enabled: boolean;
  readonly editorMode: 'off' | 'shadow' | 'enforce';
  readonly v2Mode: 'off' | 'shadow' | 'enforce';
}

/**
 * `enforce` editor + non-off v2 read mode. Invalid values already fall back to
 * `off` in the underlying resolvers, so this is fail-closed by construction.
 */
export function resolveSketchV2CreateGate(
  // ADR-FT-08 S3：产品默认固定 enforce；env 不再读取。显式 raw 仅供测试/工具。
  editorRaw: string | undefined = 'enforce',
  v2Raw: string | undefined = 'enforce',
): SketchV2CreateGate {
  const editorMode = resolveSketchV2EditorMode(editorRaw).mode;
  const v2Mode = resolveSketchV2Mode(v2Raw).mode;
  return {
    enabled: editorMode === 'enforce' && v2Mode !== 'off',
    editorMode,
    v2Mode,
  };
}

// =============================================================================
// Plane mapping (SketchPlaneDto -> SketchPlaneFrame)
// =============================================================================

function finiteVector(value: unknown): value is SketchVector3 {
  if (value === null || typeof value !== 'object') return false;
  const v = value as { x?: unknown; y?: unknown; z?: unknown };
  return typeof v.x === 'number' && Number.isFinite(v.x)
    && typeof v.y === 'number' && Number.isFinite(v.y)
    && typeof v.z === 'number' && Number.isFinite(v.z);
}

function finitePoint(value: unknown): value is SketchPoint3 {
  return finiteVector(value);
}

function normalize(v: SketchVector3): SketchVector3 | undefined {
  const length = Math.hypot(v.x, v.y, v.z);
  if (!Number.isFinite(length) || length < 1e-12) return undefined;
  return { x: v.x / length, y: v.y / length, z: v.z / length };
}

function cross(a: SketchVector3, b: SketchVector3): SketchVector3 {
  return {
    x: a.y * b.z - a.z * b.y,
    y: a.z * b.x - a.x * b.z,
    z: a.x * b.y - a.y * b.x,
  };
}

export type SketchPlaneFrameMapping =
  | { readonly ok: true; readonly frame: SketchPlaneFrame }
  | { readonly ok: false; readonly issue: SketchV2CreateIssue };

/**
 * Convert the existing world-space `SketchPlaneDto` snapshot (origin/normal/
 * xDir) into a full orthonormal right-handed `SketchPlaneFrame`:
 * `yAxis = normal × xAxis`, then `xAxis = yAxis × normal` to remove numeric
 * drift; `normal` is unchanged (normalized). Degenerate/parallel inputs fail
 * closed; the backend strict parser independently re-checks the frame.
 */
export function sketchPlaneFrameFromDto(plane: SketchPlaneDto): SketchPlaneFrameMapping {
  if (!finitePoint(plane?.origin) || !finiteVector(plane?.normal) || !finiteVector(plane?.xDir)) {
    return {
      ok: false,
      issue: {
        code: 'web-sketch-v2-create/invalid-plane',
        path: 'plane',
        message: 'plane origin/normal/xDir must be finite 3D vectors',
      },
    };
  }
  const normal = normalize(plane.normal);
  const rawX = normalize(plane.xDir);
  if (normal === undefined || rawX === undefined) {
    return {
      ok: false,
      issue: {
        code: 'web-sketch-v2-create/invalid-plane',
        path: 'plane',
        message: 'plane normal/xDir must be non-zero',
      },
    };
  }
  const y = normalize(cross(normal, rawX));
  if (y === undefined) {
    return {
      ok: false,
      issue: {
        code: 'web-sketch-v2-create/invalid-plane',
        path: 'plane',
        message: 'plane normal and xDir must not be parallel',
      },
    };
  }
  const x = normalize(cross(y, normal));
  if (x === undefined) {
    return {
      ok: false,
      issue: {
        code: 'web-sketch-v2-create/invalid-plane',
        path: 'plane',
        message: 'plane frame is degenerate',
      },
    };
  }
  // Normalize IEEE -0 to 0 so the local request and its JSON transport are
  // byte-stable (the backend parser accepts both; this only removes noise).
  const clean = (value: number): number => (value === 0 ? 0 : value);
  const cleanVector = (v: SketchVector3): SketchVector3 => ({
    x: clean(v.x), y: clean(v.y), z: clean(v.z),
  });
  return {
    ok: true,
    frame: {
      origin: {
        x: clean(plane.origin.x),
        y: clean(plane.origin.y),
        z: clean(plane.origin.z),
      },
      xAxis: cleanVector(x),
      yAxis: cleanVector(y),
      normal: cleanVector(normal),
    },
  };
}

// =============================================================================
// Request / response
// =============================================================================

export interface BuildCreateSketchV2RequestInput {
  readonly plane: SketchPlaneDto;
  readonly name?: string;
  readonly workspaceId?: string;
  readonly idempotencyKey?: string;
}

export type BuildCreateSketchV2RequestResult =
  | { readonly ok: true; readonly request: CreateSketchV2RequestV1 }
  | { readonly ok: false; readonly issue: SketchV2CreateIssue };

export function buildCreateSketchV2Request(
  input: BuildCreateSketchV2RequestInput,
): BuildCreateSketchV2RequestResult {
  const mapped = sketchPlaneFrameFromDto(input.plane);
  if (mapped.ok === false) return mapped;
  const name = input.name?.trim();
  const candidate: CreateSketchV2RequestV1 = {
    requestVersion: 1,
    plane: mapped.frame,
    ...(name === undefined || name.length === 0 ? {} : { name }),
    ...(input.workspaceId === undefined ? {} : { workspaceId: input.workspaceId }),
    ...(input.idempotencyKey === undefined ? {} : { idempotencyKey: input.idempotencyKey }),
  };
  const validated = validateCreateSketchV2RequestV1(candidate);
  if (validated.ok === false || validated.value === undefined) {
    const first = validated.diagnostics[0];
    return {
      ok: false,
      issue: {
        code: 'web-sketch-v2-create/invalid-request',
        path: first?.path ?? 'request',
        message: first?.message ?? validated.code ?? 'invalid createSketchV2 request',
      },
    };
  }
  return { ok: true, request: validated.value };
}

export type ParseCreateSketchV2ResultResult =
  | { readonly ok: true; readonly result: CreateSketchV2ResultV1 }
  | { readonly ok: false; readonly issue: SketchV2CreateIssue };

/** Strict local re-validation of the backend response (no partial success). */
export function parseCreateSketchV2Result(raw: unknown): ParseCreateSketchV2ResultResult {
  const validated = validateCreateSketchV2ResultV1(raw);
  if (validated.ok === false || validated.value === undefined) {
    const first = validated.diagnostics[0];
    return {
      ok: false,
      issue: {
        code: 'web-sketch-v2-create/invalid-result',
        path: first?.path ?? 'result',
        message: first?.message ?? validated.code ?? 'invalid createSketchV2 result',
      },
    };
  }
  return { ok: true, result: validated.value };
}

/**
 * v1.93 additive（S4F-06）：严格 create result 上可省略的输出 receipt。
 * - `result.ok === true` 且后端携带时原样返回（shared parser 已做三分支校验）；
 * - 缺省（旧后端/旧载荷）保持 `undefined`——绝不合成 produced/failed/disabled；
 * - 失败分支不携带（设计未提交），恒为 `undefined`。
 */
export function createSketchV2OutputState(
  result: CreateSketchV2ResultV1,
): SketchOutputStateV1 | undefined {
  return result.ok ? result.outputState : undefined;
}
