/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * R2-WEB：Feature RPC 1.88 additive optional v2 字段的 **web 只读消费适配层**。
 *
 * 边界（ADR-MAP-16 / R2）：
 * - 只消费 getFeatureTree/getBodies/getSketch 等读面与已落库特征 params 上的
 *   optional v2 字段；**不写** v2 字段、不新增第二个选择/undo/建模权威。合法
 *   body v2 元数据可随 `partSelectionsFromTree` 派生选择进入 store.canvas
 *   .selection（只读等值元数据；selectionSet/undo/写载荷仍只认 legacy id），
 *   但非法 v2 绝不进入选择/写目标；
 * - legacy 字段（`id`/`stableId`/`bodyKey`/`{nodeId,entityId}`/面积下标）仍是
 *   现有交互的定位句柄；v2 投影只用于显示、混合版本提示与 fail-closed 校验；
 * - v2 字段在场但非法 → 结构化稳定错误；调用方必须拒绝该 v2 读面，不得静默
 *   回退 legacy 去改指/改目标；
 * - 校验优先复用 shared `src/rpc/v2-fields.ts` 的 canonical 入口；shared 未提供
 *   单条 EdgeRefV2 校验入口，这里用同一 `validateFaceRefsV2Alignment` 的
 *   PersistentRefV2 parser 结果做「任意 kind」判定（edge kind 另行精确匹配），
 *   不复制第二套 ID/scope 语法。
 */

import type {
  BodyInfo,
  FeatureTreeEntry,
  SketchDto,
  SketchRegionDto,
} from "@luban-cad/shared";
import {
  parsePersistentRefV2,
  PersistentRefV2Error,
  type RpcV2FieldErrorCode,
  validateBodyInfoV2Fields,
  validateBodyRefV2Fields,
  validateFaceRefsV2Alignment,
  validateFeatureTreeEntryV2Fields,
  validateSketchV2Fields,
} from "@luban-cad/shared";

// =============================================================================
// Diagnostics
// =============================================================================

/** shared 稳定错误码 + web 读面等价的 pin/kind/bound 校验码。 */
export type WebV2ErrorCode =
  | RpcV2FieldErrorCode
  | "web-v2/edge-ref-kind-mismatch"
  | "web-v2/face-ref-kind-mismatch"
  | "web-v2/face-ref-bound-mismatch"
  | "web-v2/region-revision-mismatch";

/** Locale-neutral 稳定诊断（UI 侧以 code/path 呈现，message 只作诊断细节）。 */
export interface RpcV2Issue {
  readonly code: WebV2ErrorCode;
  readonly path: string;
  readonly message: string;
}

interface InvalidView {
  readonly kind: "invalid";
  readonly issue: RpcV2Issue;
}

function issueFrom(
  diagnostics: readonly { readonly code: RpcV2FieldErrorCode; readonly path: string; readonly message: string }[],
  fallbackPath: string,
): RpcV2Issue {
  const first = diagnostics[0];
  return first === undefined
    ? { code: "rpc-v2/invalid-envelope", path: fallbackPath, message: "invalid v2 field" }
    : { code: first.code, path: first.path, message: first.message };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** 稳定、locale-neutral 的错误文本（UI 侧可再用 code/path 本地化）。 */
export function formatRpcV2Issue(issue: RpcV2Issue): string {
  return `${issue.code} @ ${issue.path}`;
}

// =============================================================================
// FeatureTreeEntry
// =============================================================================

export type FeatureIdentityView =
  /** `paramsVersion:1` 是 legacy 代际声明：不构成 v2 行（无徽标），但保留给写入声明。 */
  | { readonly kind: "legacy"; readonly paramsVersion?: 1 }
  | {
    readonly kind: "v2";
    readonly featureInstanceId?: string;
    readonly refVersion: 2 | undefined;
    readonly paramsVersion?: 1 | 2;
    readonly paramsDigest?: string;
  }
  | InvalidView;

/**
 * 校验 `FeatureTreeEntry.featureInstanceId/refVersion/paramsVersion/paramsDigest`。
 * 只返回只读投影；`id`/`stableId` 的 legacy 定位语义不变。
 */
export function readFeatureTreeEntryIdentity(
  entry: unknown,
  path = "featureTreeEntry",
): FeatureIdentityView {
  const result = validateFeatureTreeEntryV2Fields(entry, path);
  const value = result.value;
  if (!result.ok || value === undefined)
    return { kind: "invalid", issue: issueFrom(result.diagnostics, path) };
  // paramsVersion:1 只是 legacy 代际声明，不足以把行升级为 v2（不显示 v2 徽标）。
  const hasV2 = value.featureInstanceId !== undefined
    || value.paramsVersion === 2
    || value.paramsDigest !== undefined;
  if (!hasV2)
    return { kind: "legacy", ...(value.paramsVersion === 1 ? { paramsVersion: 1 } : {}) };
  return {
    kind: "v2",
    ...(value.featureInstanceId === undefined ? {} : { featureInstanceId: value.featureInstanceId }),
    refVersion: value.refVersion,
    ...(value.paramsVersion === undefined ? {} : { paramsVersion: value.paramsVersion }),
    ...(value.paramsDigest === undefined ? {} : { paramsDigest: value.paramsDigest }),
  };
}

// =============================================================================
// BodyInfo
// =============================================================================

export type BodyIdentityView =
  | { readonly kind: "legacy" }
  | {
    readonly kind: "v2";
    readonly bodyId: string;
    readonly partId?: string;
  }
  | InvalidView;

/** 校验 `BodyInfo.bodyId/partId/refVersion`；非法 v2 body 不得按 bodyKey 读面消费。 */
export function readBodyIdentity(body: unknown, path = "bodyInfo"): BodyIdentityView {
  const result = validateBodyInfoV2Fields(body, path);
  const value = result.value;
  if (!result.ok || value === undefined)
    return { kind: "invalid", issue: issueFrom(result.diagnostics, path) };
  if (value.bodyId === undefined)
    return { kind: "legacy" };
  return {
    kind: "v2",
    bodyId: value.bodyId,
    ...(value.partId === undefined ? {} : { partId: value.partId }),
  };
}

// =============================================================================
// Sketch / regions
// =============================================================================

export type RegionIdentityView =
  | { readonly kind: "legacy"; readonly regionIndex: number }
  | {
    readonly kind: "v2";
    readonly regionIndex: number;
    readonly regionId: string;
    readonly signature?: string;
    readonly sketchRevision?: number;
    readonly paramsVersion?: 1 | 2;
  }
  | (InvalidView & { readonly regionIndex: number });

export interface SketchIdentityView {
  readonly kind: "legacy" | "v2" | "invalid";
  /** 整张草图非法时的稳定诊断；legacy/v2 时为 undefined。 */
  readonly issue?: RpcV2Issue;
  readonly paramsVersion?: 1 | 2;
  readonly sketchRevision?: number;
  readonly designHash?: string;
  readonly regions: readonly RegionIdentityView[];
}

/**
 * 校验 `SketchDto.paramsVersion/sketchRevision/designHash` 与
 * `SketchRegionDto.regionId/signature/sketchRevision/paramsVersion`。
 * 任一面域 v2 非法 → 整张草图 v2 读面 fail-closed（不按面积下标静默改指）。
 */
export function readSketchIdentity(sketch: unknown, path = "sketch"): SketchIdentityView {
  const result = validateSketchV2Fields(sketch, path);
  const value = result.value;
  const regionsRaw = isRecord(sketch) && Array.isArray(sketch.regions) ? sketch.regions : [];
  const regions: RegionIdentityView[] = regionsRaw.map((region, index) =>
    readRegionIdentity(region, index, value?.sketchRevision,
      `${path}.regions[${index}]`));
  if (!result.ok || value === undefined)
    return { kind: "invalid", issue: issueFrom(result.diagnostics, path), regions };

  const firstInvalid = regions.find((region): region is InvalidView & { regionIndex: number } =>
    region.kind === "invalid");
  if (firstInvalid !== undefined)
    return { kind: "invalid", issue: firstInvalid.issue, regions };

  const hasV2 = value.paramsVersion !== undefined
    || value.sketchRevision !== undefined
    || value.designHash !== undefined
    || regions.some((region) => region.kind === "v2");
  return {
    kind: hasV2 ? "v2" : "legacy",
    ...(value.paramsVersion === undefined ? {} : { paramsVersion: value.paramsVersion }),
    ...(value.sketchRevision === undefined ? {} : { sketchRevision: value.sketchRevision }),
    ...(value.designHash === undefined ? {} : { designHash: value.designHash }),
    regions,
  };
}

/** v2 读面拒绝的稳定异常（message 即 `code @ path`）。 */
export class RpcV2ReadError extends Error {
  public constructor(public readonly issue: RpcV2Issue) {
    super(formatRpcV2Issue(issue));
    this.name = "RpcV2ReadError";
  }
}

/**
 * 统一草图 v2 读入口（paste-to-sketch / Hole / upToVertex / Sketch Use 共用）：
 * 合法返回草图 + 只读身份；非法 v2 抛 `RpcV2ReadError`（稳定 code/path），
 * 调用方必须拒收整个读面并零写（不按坐标/面积下标回退 legacy）。
 */
export function readSketchOrThrow(
  sketch: unknown,
  path = "sketch",
): { readonly sketch: SketchDto; readonly identity: SketchIdentityView } {
  const identity = readSketchIdentity(sketch, path);
  if (identity.kind === "invalid") {
    throw new RpcV2ReadError(identity.issue ?? {
      code: "rpc-v2/invalid-envelope",
      path,
      message: "invalid v2 sketch read surface",
    });
  }
  return { sketch: sketch as SketchDto, identity };
}

/** 单 region v2 投影；`sketchRevisionPin` 用于 ID 命中后的 revision 校验。 */
export function readRegionIdentity(
  region: unknown,
  regionIndex: number,
  sketchRevisionPin?: number,
  path = "sketchRegion",
): RegionIdentityView {
  const result = validateSketchV2Fields(region, path);
  const value = result.value;
  if (!result.ok || value === undefined)
    return { kind: "invalid", regionIndex, issue: issueFrom(result.diagnostics, path) };
  if (value.regionId === undefined) {
    // signature/revision 可作为 v2 行标记，但没有 regionId 时不构成持久身份。
    return { kind: "legacy", regionIndex };
  }
  if (
    sketchRevisionPin !== undefined
    && value.sketchRevision !== undefined
    && value.sketchRevision !== sketchRevisionPin
  ) {
    return {
      kind: "invalid",
      regionIndex,
      issue: {
        code: "web-v2/region-revision-mismatch",
        path: `${path}.sketchRevision`,
        message: `region sketchRevision ${value.sketchRevision} does not match sketch revision ${sketchRevisionPin}`,
      },
    };
  }
  return {
    kind: "v2",
    regionIndex,
    regionId: value.regionId,
    ...(value.signature === undefined ? {} : { signature: value.signature }),
    ...(value.sketchRevision === undefined ? {} : { sketchRevision: value.sketchRevision }),
    ...(value.paramsVersion === undefined ? {} : { paramsVersion: value.paramsVersion }),
  };
}

// =============================================================================
// PersistentRefV2（edge/face）
// =============================================================================

export interface ParsedRefV2Kind {
  readonly kind: string;
}

type AnyRefV2Read =
  | { readonly ok: true; readonly kind: string }
  | { readonly ok: false; readonly issue: RpcV2Issue };

/**
 * 用 shared `validateFaceRefsV2Alignment` 的 PersistentRefV2 parser 解析任意
 * kind 的 v2 引用：face kind 直接通过；其它合法 kind 以 `face-refs-kind-mismatch`
 * 区分（shared parser 先完成全量结构校验，再判 kind）。
 */
function readAnyPersistentRefV2(value: unknown, path: string): AnyRefV2Read {
  // 单条 ref 直接走 shared canonical parser：诊断 path 是 ref 自身
  //（`...bodyId`），不再经过 `faceRefsV2[0]` 数组包装路径。
  try {
    const ref = parsePersistentRefV2(value, path);
    return { ok: true, kind: ref.kind };
  } catch (error) {
    if (error instanceof PersistentRefV2Error) {
      return {
        ok: false,
        issue: {
          code: "rpc-v2/invalid-ref",
          path: error.path || path,
          message: error.message,
        },
      };
    }
    throw error;
  }
}

/** 合法 PersistentRefV2 的 kind；非法/缺省返回 undefined。 */
export function readPersistentRefV2Kind(value: unknown): string | undefined {
  const parsed = readAnyPersistentRefV2(value, "persistentRefV2");
  return parsed.ok ? parsed.kind : undefined;
}

export type EdgeRefIdentityView =
  | { readonly kind: "legacy" }
  | { readonly kind: "v2"; readonly bodyId: string; readonly edgeId: string }
  | InvalidView;

/** 校验 `FilletEdgeRef.edgeRefV2`；在场非法 → 拒绝，不静默退回 legacy `{edge}`。 */
export function readFilletEdgeRefIdentity(
  ref: unknown,
  path = "filletEdgeRef",
): EdgeRefIdentityView {
  if (!isRecord(ref) || ref.edgeRefV2 === undefined)
    return { kind: "legacy" };
  const parsed = readAnyPersistentRefV2(ref.edgeRefV2, `${path}.edgeRefV2`);
  if (!parsed.ok)
    return { kind: "invalid", issue: parsed.issue };
  if (parsed.kind !== "edge") {
    return {
      kind: "invalid",
      issue: {
        code: "web-v2/edge-ref-kind-mismatch",
        path: `${path}.edgeRefV2.kind`,
        message: `expected an edge ref, received ${parsed.kind}`,
      },
    };
  }
  const record = ref.edgeRefV2 as { bodyId?: unknown; edgeId?: unknown };
  return {
    kind: "v2",
    bodyId: String(record.bodyId),
    edgeId: String(record.edgeId),
  };
}

export type FaceRefIdentityView =
  | { readonly kind: "legacy" }
  | { readonly kind: "v2"; readonly bodyId: string; readonly faceId: string }
  | InvalidView;

/** 校验单个 `FaceRefV2`（`faceRefV2`/`neutralFaceRefV2`/`endFaceRefV2`）。 */
export function readPersistentFaceRefIdentity(
  ref: unknown,
  path = "faceRefV2",
): FaceRefIdentityView {
  if (ref === undefined)
    return { kind: "legacy" };
  const parsed = readAnyPersistentRefV2(ref, path);
  if (!parsed.ok)
    return { kind: "invalid", issue: parsed.issue };
  if (parsed.kind !== "face") {
    return {
      kind: "invalid",
      issue: {
        code: "web-v2/face-ref-kind-mismatch",
        path: `${path}.kind`,
        message: `expected a face ref, received ${parsed.kind}`,
      },
    };
  }
  const record = ref as { bodyId?: unknown; faceId?: unknown };
  return { kind: "v2", bodyId: String(record.bodyId), faceId: String(record.faceId) };
}

// =============================================================================
// Feature params（只读校验；不写回、不重排）
// =============================================================================

export interface EdgeRefV2Counts {
  readonly v2: number;
  readonly legacy: number;
  readonly invalid: number;
}

export interface FaceRefV2Counts {
  readonly v2: number;
  readonly legacy: number;
  readonly invalid: number;
}

/** `mergeScope[]` BodyRef v2 计数（v2 与 legacy 并存=mixed）。 */
export interface BodyRefV2Counts {
  readonly v2: number;
  readonly legacy: number;
  readonly invalid: number;
  readonly mixed: boolean;
}

export interface FeatureParamsV2Read {
  readonly hasV2: boolean;
  readonly diagnostics: readonly RpcV2Issue[];
  readonly edgeRefs?: EdgeRefV2Counts;
  readonly faceRefs?: FaceRefV2Counts;
  readonly mergeScope?: BodyRefV2Counts;
}

const FILLET_LIKE = new Set(["fillet", "chamfer"]);
const FACE_SET_LIKE = new Set(["shell", "moveFace", "draft"]);

/**
 * 校验已落库/回显 params 上的 v2 字段。只做读面判定：
 * - `edgeRefV2` / `faceRefsV2` / `neutralFaceRefV2` / `faceRef2` / `endFaceRefV2` /
 *   `mergeScope[].bodyId/refVersion`（BodyRef v2）；
 * - 非法 → diagnostics（调用方必须禁提交/显示稳定错误）；
 * - 返回值不含 params 引用，绝不用于生成写载荷（web 不是 v2 writer）。
 *
 * mergeScope 策略（R2-WEB-FIX）：BodyRef v2 合法在场同样只读——web **既不
 * strip 成 legacy `{bodyKey}` 转发，也不生成 v2 写载荷**；编辑门以 hasV2 禁写，
 * 非法/混合保留稳定诊断由调用方呈现。
 */
export function readFeatureParamsV2(
  featureType: unknown,
  params: unknown,
  path = "params",
): FeatureParamsV2Read {
  if (typeof featureType !== "string" || !isRecord(params))
    return { hasV2: false, diagnostics: [] };

  const diagnostics: RpcV2Issue[] = [];
  let edgeRefs: EdgeRefV2Counts | undefined;
  let faceRefs: FaceRefV2Counts | undefined;
  let mergeScope: BodyRefV2Counts | undefined;

  if (FILLET_LIKE.has(featureType) && Array.isArray(params.edges)) {
    let v2 = 0;
    let legacy = 0;
    let invalid = 0;
    params.edges.forEach((edge, index) => {
      const identity = readFilletEdgeRefIdentity(edge, `${path}.edges[${index}]`);
      if (identity.kind === "v2") v2 += 1;
      else if (identity.kind === "legacy") legacy += 1;
      else {
        invalid += 1;
        diagnostics.push(identity.issue);
      }
    });
    edgeRefs = { v2, legacy, invalid };
    return { hasV2: v2 + invalid > 0, diagnostics, ...(edgeRefs === undefined ? {} : { edgeRefs }) };
  }

  if (FACE_SET_LIKE.has(featureType) && params.faceRefsV2 !== undefined) {
    const v2Entries = Array.isArray(params.faceRefsV2) ? params.faceRefsV2.length : 0;
    const alignment = validateFaceRefsV2Alignment(
      params.faces,
      params.faceRefsV2,
      {},
      path,
    );
    if (alignment.ok) {
      faceRefs = { v2: v2Entries, legacy: 0, invalid: 0 };
    } else {
      faceRefs = { v2: 0, legacy: 0, invalid: v2Entries };
      diagnostics.push(issueFrom(alignment.diagnostics, `${path}.faceRefsV2`));
    }
  }

  if (FACE_SET_LIKE.has(featureType) && params.neutralFaceRefV2 !== undefined) {
    const neutral = readPersistentFaceRefIdentity(params.neutralFaceRefV2, `${path}.neutralFaceRefV2`);
    if (neutral.kind === "invalid")
      diagnostics.push(neutral.issue);
  }

  if (featureType === "mirror" && params.faceRefV2 !== undefined) {
    const face = readPersistentFaceRefIdentity(params.faceRefV2, `${path}.faceRefV2`);
    if (face.kind === "invalid")
      diagnostics.push(face.issue);
  }

  if (featureType === "extrude" && params.endFaceRefV2 !== undefined) {
    const face = readPersistentFaceRefIdentity(params.endFaceRefV2, `${path}.endFaceRefV2`);
    if (face.kind === "invalid")
      diagnostics.push(face.issue);
    if (params.endBound !== "upToSurface") {
      diagnostics.push({
        code: "web-v2/face-ref-bound-mismatch",
        path: `${path}.endFaceRefV2`,
        message: "endFaceRefV2 is only valid with endBound=upToSurface",
      });
    }
  }

  if (featureType === "faceExtrude" && params.faceRefV2 !== undefined) {
    const face = readPersistentFaceRefIdentity(params.faceRefV2, `${path}.faceRefV2`);
    if (face.kind === "invalid")
      diagnostics.push(face.issue);
  }

  // mergeScope（extrude/revolve 的 BodyRef[]）：BodyRef v2 = bodyId + refVersion:2。
  // 合法/混合/非法均视为 v2 在场（编辑禁写）；不 strip、不重排、不生成写载荷。
  if ((featureType === "extrude" || featureType === "revolve") && params.mergeScope !== undefined) {
    if (!Array.isArray(params.mergeScope)) {
      mergeScope = { v2: 0, legacy: 0, invalid: 1, mixed: false };
      diagnostics.push({
        code: "rpc-v2/invalid-envelope",
        path: `${path}.mergeScope`,
        message: "mergeScope must be an array of BodyRef",
      });
    } else {
      let v2 = 0;
      let legacy = 0;
      let invalid = 0;
      params.mergeScope.forEach((entry, index) => {
        const entryPath = `${path}.mergeScope[${index}]`;
        const result = validateBodyRefV2Fields(entry, entryPath);
        if (!result.ok || result.value === undefined) {
          invalid += 1;
          diagnostics.push(issueFrom(result.diagnostics, entryPath));
        } else if (result.value.bodyId !== undefined) {
          v2 += 1;
        } else {
          legacy += 1;
        }
      });
      mergeScope = { v2, legacy, invalid, mixed: v2 > 0 && legacy > 0 };
    }
  }

  const hasFaceSetV2 = params.faceRefsV2 !== undefined;
  const hasSingleFaceV2 = params.neutralFaceRefV2 !== undefined
    || params.faceRefV2 !== undefined
    || params.endFaceRefV2 !== undefined;
  const hasMergeScopeV2 = mergeScope !== undefined && (mergeScope.v2 > 0 || mergeScope.invalid > 0);
  return {
    hasV2: hasFaceSetV2 || hasSingleFaceV2 || hasMergeScopeV2,
    diagnostics,
    ...(faceRefs === undefined ? {} : { faceRefs }),
    ...(mergeScope === undefined ? {} : { mergeScope }),
  };
}

// =============================================================================
// Summaries（混合版本提示）
// =============================================================================

export interface V2IdentityCounts {
  readonly v2: number;
  readonly legacy: number;
  readonly invalid: number;
  /** v2 与 legacy 并存（混合版本提示的数据来源）。 */
  readonly mixed: boolean;
}

function summarizeKinds(kinds: readonly ("legacy" | "v2" | "invalid")[]): V2IdentityCounts {
  let v2 = 0;
  let legacy = 0;
  let invalid = 0;
  for (const kind of kinds) {
    if (kind === "v2") v2 += 1;
    else if (kind === "legacy") legacy += 1;
    else invalid += 1;
  }
  return { v2, legacy, invalid, mixed: v2 > 0 && legacy > 0 };
}

export function summarizeFeatureIdentities(entries: readonly FeatureTreeEntry[]): V2IdentityCounts {
  return summarizeKinds(entries.map((entry, index) => {
    const identity = readFeatureTreeEntryIdentity(entry, `featureTree[${index}]`);
    return identity.kind;
  }));
}

export function summarizeBodyIdentities(bodies: readonly BodyInfo[]): V2IdentityCounts {
  return summarizeKinds(bodies.map((body, index) => {
    const identity = readBodyIdentity(body, `bodies[${index}]`);
    return identity.kind;
  }));
}

export function summarizeRegionIdentities(regions: readonly SketchRegionDto[]): V2IdentityCounts {
  return summarizeKinds(regions.map((region, index) => {
    const identity = readRegionIdentity(region, index, undefined, `regions[${index}]`);
    return identity.kind;
  }));
}
