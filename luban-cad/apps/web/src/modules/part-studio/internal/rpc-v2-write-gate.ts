/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * R2-WEB-WRITE：RPC v2 **写路径** 的首个 web 切片（`VITE_RPC_V2_WRITE_MODE`）。
 *
 * 边界（ADR-MAP-16 / R2 / AG1）：
 * - 构建期开关三态 `off|shadow|enforce`，**缺省 off**（非法值/空串一律 off）。
 * - `off`：与既有 v2 编辑门逐字一致——任何 v2 行级声明/params v2 字段/非法
 *   v2 身份都禁写；legacy v1 路径不变。
 * - `shadow`：允许同一套 v2 校验与预览（`previewFeatureOp` 影子求值），但
 *   **绝不派发 v2 写**：提交返回稳定 `web-v2/shadow-no-write` 且零 applyOp。
 * - `enforce`：仅当树行具备完整 v2 身份（`featureInstanceId` + `refVersion:2`
 *   + `paramsVersion:2`）、stored params v2 校验通过、且对话框能安全保真 v2
 *   引用时，才允许 `updateParams` 携带 `paramsVersion:2` + canonical
 *   `paramsDigest`（对**新载荷**重算）。身份字段仍由读面（FeatureTreeEntry）
 *   校验，FeatureOp 契约本身不新增字段；后端按 `featureId` 解析身份并复验
 *   digest。
 * - 任何无法安全生成 v2 载荷的形态（缺身份、v2 引用会被 strip/错位、载荷
 *   非 canonical JSON）→ 稳定诊断并保持禁写；绝不静默降级为 v1。
 * - `useFeatureSystem` 另设中央防御门（`guardRpcV2WriteOp`）：off/shadow 下
 *   任何带 v2 声明或 v2 params 标记的写 op 在 RPC 之前被拒收（双保险）。
 *
 * R2-WEB-WRITE-CREATE（本文件追加）：创建路径（`insertFeature`）的 v2 切片。
 * - `off`：逐字保持既有 v1 创建（不携带任何代际声明）。
 * - `enforce`：后端 v2 insertFeature allowlist 中的类型允许携带 `paramsVersion:2`
 *   + 对新载荷重算的 canonical digest；**不发送** `featureInstanceId`——身份由
 *   后端分配。extrude/revolve/hole 不需要拓扑引用；fillet/chamfer/shell 仅当
 *   对话框把全部目标 canonical 化（`RpcV2CreateTopologyPlan.kind='ready'`）
 *   后放行。
 * - `shadow`：允许同一套校验/预览（预览声明携带 digest），但提交为显式 no-op。
 * - 目标 refs 无法无歧义 canonical 化（legacy-only/混排/缺 bodyKey/跨 scope）
 *   或类型未列入 allowlist：shadow/enforce 下创建 fail-closed，给稳定诊断，
 *   绝不静默降级为 v1。
 */

import {
  computeParamsDigest,
  isParamsDigest,
  parseFeatureInstanceId,
  parsePersistentRefV2,
  PersistentRefV2Error,
  validateBodyRefV2Fields,
  validateFaceRefsV2Alignment,
  validateLoftSectionFieldsV2,
  validateSweepPathRefFieldsV2,
  validateSweepProfileRegionRefsV2,
} from '@luban-cad/shared';
import type {
  BodyRef,
  EdgeRefV2,
  FaceRefV2,
  FeatureOp,
  LubanTopologyId,
} from '@luban-cad/shared';
import {
  type FeatureOpParamsDeclaration,
  featureOpParamsDeclaration,
} from './params-write-declaration.js';
import {
  type FeatureParamsV2Read,
  formatRpcV2Issue,
  readBodyIdentity,
  readFeatureParamsV2,
  type WebV2ErrorCode,
} from './rpc-v2-readsurface.js';

// =============================================================================
// Flag
// =============================================================================

export type RpcV2WriteMode = 'off' | 'shadow' | 'enforce';

/** 与既有 VITE_* 开关同口径：构建期读取，缺省 off。 */
export function resolveRpcV2WriteMode(
  raw: string | undefined = import.meta.env.VITE_RPC_V2_WRITE_MODE,
): RpcV2WriteMode {
  const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return normalized === 'shadow' || normalized === 'enforce' ? normalized : 'off';
}

/** 当前构建的 v2 写模式（组件渲染期读取；测试可用 `vi.stubEnv` 注入）。 */
export function currentRpcV2WriteMode(): RpcV2WriteMode {
  return resolveRpcV2WriteMode();
}

// =============================================================================
// Stable diagnostics
// =============================================================================

/** web 写路径新增稳定码（读面码仍来自 `WebV2ErrorCode`）。 */
export type WebV2WriteErrorCode =
  | 'web-v2/identity-missing'
  | 'web-v2/payload-unsafe'
  | 'web-v2/write-mode-off'
  | 'web-v2/shadow-no-write'
  /** 该 featureType 不在后端 v2 insertFeature allowlist（或未列入安全集）。 */
  | 'web-v2/create-unsupported'
  /** 该类型创建需要 v2 拓扑/体引用，而当前 web 入口无法产出 canonical refs。 */
  | 'web-v2/topology-refs-unsupported'
  /** 目标 ref 缺失（legacy-only/未选择/无 canonical v2 身份）。 */
  | 'web-v2/ref-missing'
  /** 目标 ref 结构非法（canonical parser 拒绝）。 */
  | 'web-v2/ref-invalid'
  /** 目标 ref 的 kind 与字段不符（如 face 位置出现 edge）。 */
  | 'web-v2/ref-kind-unsupported'
  /** 同一特征的目标 refs 跨 document/workspace（canonical scope 不一致）。 */
  | 'web-v2/ref-scope-mismatch'
  /** 目标无法唯一确定（同 key 多条 body / 多 owner 需要单目标）。 */
  | 'web-v2/ref-ambiguous'
  /** 目标集合混合 legacy/v2（无法整体 canonical 化）。 */
  | 'web-v2/ref-set-mixed'
  /** BodyRef v2 过渡期必需的 non-empty `bodyKey` 缺失。 */
  | 'web-v2/body-key-missing';

export type RpcV2WriteErrorCode = WebV2ErrorCode | WebV2WriteErrorCode;

/** Locale-neutral 稳定诊断（UI 以 `code @ path` 呈现）。 */
export interface RpcV2WriteIssue {
  readonly code: RpcV2WriteErrorCode;
  readonly path: string;
  readonly message: string;
}

export function formatRpcV2WriteIssue(issue: RpcV2WriteIssue): string {
  return `${issue.code} @ ${issue.path}`;
}

export function rpcV2WriteIssue(
  code: RpcV2WriteErrorCode,
  path: string,
  message: string,
): RpcV2WriteIssue {
  return { code, path, message };
}

/** `payloadSafe=false` 时的统一稳定诊断（对话框可提供更精确的 issue）。 */
export function payloadUnsafeIssue(path = 'params'): RpcV2WriteIssue {
  return rpcV2WriteIssue(
    'web-v2/payload-unsafe',
    path,
    'The edit payload cannot preserve the stored v2 identity fields',
  );
}

function sharedIssueToWriteIssue(issue: {
  readonly code: WebV2ErrorCode;
  readonly path: string;
  readonly message: string;
}): RpcV2WriteIssue {
  return issue;
}

// =============================================================================
// Canonical v2 target refs (selection → write payload)
// =============================================================================

/**
 * R2-WEB-WRITE-TOPOLOGY：把对话框当前选择/落库目标转换为 **canonical v2 refs**
 * 的唯一纯函数入口。
 *
 * 语义（fail-closed，绝不合成回退 ID）：
 * - 只接受读面已经给出的 canonical `EdgeRefV2`/`FaceRefV2` 与 `BodyInfo.bodyId`；
 * - **不**把 legacy `{nodeId,entityId}`/`bodyKey`/ECInstanceId/index/nearest 猜成
 *   v2 id，也不生成任何新 ID；
 * - 目标集合必须整体可 canonical 化：任一 legacy-only 条目 → `ref-missing`；
 *   legacy 与 v2 混排 → `ref-set-mixed`；kind/scope 不一致分别稳定拒收；
 * - BodyRef v2 需要过渡期 non-empty `bodyKey`（`body-key-missing`）。
 *
 * 返回值是可直接嵌入 FeatureOp params 的 shared DTO 形状；调用方不得再改写。
 */
export type RpcV2TargetRefsResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly issue: RpcV2WriteIssue };

function targetIssue(
  code: WebV2WriteErrorCode,
  path: string,
  message: string,
): RpcV2TargetRefsResult<never> {
  return { ok: false, issue: rpcV2WriteIssue(code, path, message) };
}

function isRecordValue(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTopologyId(value: unknown): value is LubanTopologyId {
  return isRecordValue(value)
    && typeof value.nodeId === 'number'
    && typeof value.entityId === 'number';
}

/** canonical v2 body 目标（BodyRef v2 形状；bodyKey 只作过渡期定位句柄）。 */
export interface CanonicalBodyTargetRef {
  readonly bodyKey: string;
  readonly bodyId: NonNullable<BodyRef['bodyId']>;
  readonly refVersion: 2;
}

/**
 * 单个 bodyKey → canonical `BodyRef` v2。
 * 依据唯一 body 读面（`getBodies`/`BodyInfo.bodyId`）；读面缺失、legacy body、
 * 同 key 多条或非法 v2 身份全部 fail-closed。
 */
export function canonicalBodyTargetRef(
  bodyKey: unknown,
  bodies: readonly unknown[] | undefined,
  path = 'bodyRef',
): RpcV2TargetRefsResult<CanonicalBodyTargetRef> {
  if (typeof bodyKey !== 'string' || bodyKey === '')
    return targetIssue('web-v2/body-key-missing', `${path}.bodyKey`, 'BodyRef v2 requires a non-empty transitional bodyKey');
  if (bodies === undefined || bodies.length === 0)
    return targetIssue('web-v2/ref-missing', path, 'the body read surface is unavailable; no canonical BodyRef v2 can be produced');
  const matches = bodies.filter((body) =>
    isRecordValue(body) && (body as { bodyKey?: unknown }).bodyKey === bodyKey);
  if (matches.length === 0)
    return targetIssue('web-v2/ref-missing', path, `bodyKey ${bodyKey} does not resolve to exactly one body`);
  if (matches.length > 1)
    return targetIssue('web-v2/ref-ambiguous', path, `bodyKey ${bodyKey} matches multiple bodies`);
  const identity = readBodyIdentity(matches[0], path);
  if (identity.kind === 'invalid') {
    return {
      ok: false,
      issue: rpcV2WriteIssue('web-v2/ref-invalid', identity.issue.path, identity.issue.message),
    };
  }
  if (identity.kind !== 'v2')
    return targetIssue('web-v2/ref-missing', path, 'the selected body has no canonical v2 bodyId');
  return {
    ok: true,
    value: {
      bodyKey,
      bodyId: identity.bodyId as NonNullable<BodyRef['bodyId']>,
      refVersion: 2,
    },
  };
}

/**
 * `BodyRef[]`（如 extrude/revolve `mergeScope`）整体的 canonical 化：
 * 每个条目都必须已是 `{bodyKey, bodyId, refVersion:2}`；任一 legacy-only →
 * `ref-missing`，混排 → `ref-set-mixed`，重复 bodyKey → `ref-ambiguous`。
 */
export function canonicalBodyTargetRefs(
  refs: readonly unknown[] | undefined,
  path = 'params.mergeScope',
): RpcV2TargetRefsResult<readonly CanonicalBodyTargetRef[]> {
  if (refs === undefined) return { ok: true, value: [] };
  const out: CanonicalBodyTargetRef[] = [];
  const seen = new Set<string>();
  let v2 = 0;
  let legacy = 0;
  let firstLegacyPath: string | undefined;
  for (let index = 0; index < refs.length; index++) {
    const entryPath = `${path}[${index}]`;
    const entry = refs[index];
    if (!isRecordValue(entry))
      return targetIssue('web-v2/ref-missing', entryPath, 'BodyRef entry is missing');
    const bodyKey = entry.bodyKey;
    if (typeof bodyKey !== 'string' || bodyKey === '')
      return targetIssue('web-v2/body-key-missing', `${entryPath}.bodyKey`, 'BodyRef v2 requires a non-empty transitional bodyKey');
    const parsed = validateBodyRefV2Fields(entry, entryPath);
    if (!parsed.ok || parsed.value === undefined) {
      const first = parsed.diagnostics[0];
      return {
        ok: false,
        issue: rpcV2WriteIssue(
          'web-v2/ref-invalid',
          first?.path ?? entryPath,
          first?.message ?? 'invalid BodyRef v2 field',
        ),
      };
    }
    if (parsed.value.bodyId === undefined) {
      legacy += 1;
      firstLegacyPath ??= `${entryPath}.bodyId`;
      continue;
    }
    if (seen.has(bodyKey))
      return targetIssue('web-v2/ref-ambiguous', `${entryPath}.bodyKey`, `duplicate BodyRef bodyKey ${bodyKey}`);
    seen.add(bodyKey);
    v2 += 1;
    out.push({
      bodyKey,
      bodyId: parsed.value.bodyId,
      refVersion: 2,
    });
  }
  if (legacy > 0 && v2 > 0)
    return targetIssue('web-v2/ref-set-mixed', firstLegacyPath ?? path, 'BodyRef set mixes legacy and canonical v2 entries');
  if (legacy > 0)
    return targetIssue('web-v2/ref-missing', firstLegacyPath ?? path, 'BodyRef set carries no canonical v2 bodyId');
  return { ok: true, value: out };
}

/** canonical FilletEdgeRef 目标（legacy `edge` 定位句柄 + canonical `EdgeRefV2`）。 */
export interface CanonicalEdgeTargetRef {
  readonly edge: LubanTopologyId;
  readonly bodyKey?: string;
  readonly edgeRefV2: EdgeRefV2;
}

export interface CanonicalizeEdgeTargetsOptions {
  readonly path?: string;
  /** v2 创建时要求每条边都带过渡期 bodyKey（BodyRef v2 同纪律）。 */
  readonly requireBodyKey?: boolean;
}

/** document/workspace 身份键（task 口径：document token + typed workspace）。 */
function edgeScopeKey(ref: EdgeRefV2): string {
  return [
    ref.scope.documentRef.documentToken,
    ref.scope.workspaceRef.workspaceId,
    ref.scope.workspaceRef.kind,
  ].join(' ');
}

/**
 * fillet/chamfer `edges` 整体的 canonical 化（all-or-nothing）：
 * - 空集 → `ref-missing`；legacy-only → `ref-missing`；混排 → `ref-set-mixed`；
 * - `edgeRefV2` 非法 → `ref-invalid`；kind≠edge → `ref-kind-unsupported`；
 * - 跨 document/workspace → `ref-scope-mismatch`；
 * - 输出只保留 `{edge, bodyKey?, edgeRefV2}`（canonical parser 的副本）。
 */
export function canonicalEdgeTargetRefs(
  refs: readonly unknown[] | undefined,
  options: CanonicalizeEdgeTargetsOptions = {},
): RpcV2TargetRefsResult<readonly CanonicalEdgeTargetRef[]> {
  const path = options.path ?? 'params.edges';
  if (refs === undefined || refs.length === 0)
    return targetIssue('web-v2/ref-missing', path, 'no edge targets were selected');
  const out: CanonicalEdgeTargetRef[] = [];
  let v2 = 0;
  let legacy = 0;
  let firstLegacyPath: string | undefined;
  let scopeKey: string | undefined;
  for (let index = 0; index < refs.length; index++) {
    const entryPath = `${path}[${index}]`;
    const entry = refs[index];
    if (!isRecordValue(entry))
      return targetIssue('web-v2/ref-missing', entryPath, 'edge target is missing');
    if (!isTopologyId(entry.edge))
      return targetIssue('web-v2/ref-missing', `${entryPath}.edge`, 'edge target has no legacy topology locator');
    const bodyKey = typeof entry.bodyKey === 'string' && entry.bodyKey !== ''
      ? entry.bodyKey
      : undefined;
    if (options.requireBodyKey === true && bodyKey === undefined)
      return targetIssue('web-v2/body-key-missing', `${entryPath}.bodyKey`, 'v2 edge targets require a non-empty transitional bodyKey');
    if (entry.edgeRefV2 === undefined) {
      legacy += 1;
      firstLegacyPath ??= `${entryPath}.edgeRefV2`;
      continue;
    }
    let parsed: EdgeRefV2;
    try {
      const ref = parsePersistentRefV2(entry.edgeRefV2, `${entryPath}.edgeRefV2`);
      if (ref.kind !== 'edge')
        return targetIssue('web-v2/ref-kind-unsupported', `${entryPath}.edgeRefV2.kind`, `expected an edge ref, received ${ref.kind}`);
      parsed = ref;
    } catch (error) {
      if (error instanceof PersistentRefV2Error) {
        return {
          ok: false,
          issue: rpcV2WriteIssue('web-v2/ref-invalid', error.path || `${entryPath}.edgeRefV2`, error.message),
        };
      }
      throw error;
    }
    const key = edgeScopeKey(parsed);
    if (scopeKey === undefined) scopeKey = key;
    else if (scopeKey !== key)
      return targetIssue('web-v2/ref-scope-mismatch', `${entryPath}.edgeRefV2.scope`, 'edge targets must share one document/workspace scope');
    v2 += 1;
    out.push({
      edge: entry.edge,
      ...(bodyKey === undefined ? {} : { bodyKey }),
      edgeRefV2: parsed,
    });
  }
  if (legacy > 0 && v2 > 0)
    return targetIssue('web-v2/ref-set-mixed', firstLegacyPath ?? path, 'edge target set mixes legacy and canonical v2 entries');
  if (legacy > 0)
    return targetIssue('web-v2/ref-missing', firstLegacyPath ?? path, 'edge target set carries no canonical v2 refs');
  return { ok: true, value: out };
}

/** First-reference legacy seed (OD-IP-1/OD-IP-3): kernel locator + owning body. */
export interface FirstWriteEdgeSeed {
  readonly edge: LubanTopologyId;
  readonly bodyKey: string;
}

/**
 * OD-IP-3 web first-write seed gate (fillet/chamfer creation only).
 *
 * When the selection surface still carries only the legacy kernel locator
 * (`resolveEdgeRef` -> `{edge}`, no canonical `edgeRefV2`), the backend's
 * write-time seed producer can allocate the canonical identity in the same
 * FeatureOp transaction. This helper accepts exactly that payload: every edge
 * has a valid legacy locator and a non-empty owning `bodyKey` (the transition
 * handle), and **no** entry carries a canonical ref (mixed/partial sets stay
 * fail-closed via `canonicalEdgeTargetRefs`). It never synthesizes an ID.
 */
export function firstWriteSeedEdgeTargets(
  refs: readonly unknown[] | undefined,
  path = 'params.edges',
): RpcV2TargetRefsResult<readonly FirstWriteEdgeSeed[]> {
  if (refs === undefined || refs.length === 0)
    return targetIssue('web-v2/ref-missing', path, 'no edge targets were selected');
  const out: FirstWriteEdgeSeed[] = [];
  for (let index = 0; index < refs.length; index++) {
    const entryPath = `${path}[${index}]`;
    const entry = refs[index];
    if (!isRecordValue(entry))
      return targetIssue('web-v2/ref-missing', entryPath, 'edge target is missing');
    if (entry.edgeRefV2 !== undefined)
      return targetIssue(
        'web-v2/ref-set-mixed',
        `${entryPath}.edgeRefV2`,
        'a first-write seed set cannot contain canonical v2 refs',
      );
    if (!isTopologyId(entry.edge))
      return targetIssue(
        'web-v2/ref-missing',
        `${entryPath}.edge`,
        'first-write seed requires the legacy edge locator from resolveEdgeRef',
      );
    const bodyKey = entry.bodyKey;
    if (typeof bodyKey !== 'string' || bodyKey === '')
      return targetIssue(
        'web-v2/body-key-missing',
        `${entryPath}.bodyKey`,
        'first-write seed requires a non-empty owning bodyKey (transition handle)',
      );
    out.push({ edge: entry.edge, bodyKey });
  }
  return { ok: true, value: out };
}

export interface CanonicalFaceTargetRefs {
  readonly faceRefsV2: readonly FaceRefV2[];
}

/**
 * shell/moveFace/draft 风格 `faces` + `faceRefsV2` 的 canonical 化：复用 shared
 * `validateFaceRefsV2Alignment`（等长、同序、kind、唯一、单 scope）。缺失 refs
 * → `web-v2/ref-missing`；结构失败保留 shared 稳定码。
 */
export function canonicalFaceTargetRefs(
  faces: readonly unknown[] | undefined,
  faceRefsV2: readonly unknown[] | undefined,
  path = 'params',
): RpcV2TargetRefsResult<CanonicalFaceTargetRefs> {
  if (faceRefsV2 === undefined || faceRefsV2.length === 0)
    return targetIssue('web-v2/ref-missing', `${path}.faceRefsV2`, 'no canonical FaceRefV2 targets were produced');
  const alignment = validateFaceRefsV2Alignment(
    Array.isArray(faces) ? faces : [],
    faceRefsV2,
    {},
    path,
  );
  const refs = alignment.value?.faceRefsV2;
  if (!alignment.ok || refs === undefined) {
    const first = alignment.diagnostics[0];
    return {
      ok: false,
      issue: rpcV2WriteIssue(
        first?.code ?? 'rpc-v2/invalid-envelope',
        first?.path ?? `${path}.faceRefsV2`,
        first?.message ?? 'invalid FaceRefV2 set',
      ),
    };
  }
  return { ok: true, value: { faceRefsV2: refs } };
}

// =============================================================================
// Creation allowlist
// =============================================================================

/**
 * 后端 v2 `insertFeature` 中**不要求** v2 拓扑/体引用的安全创建类型。
 * 这些类型在 enforce 下携带 `paramsVersion:2` + canonical digest；需要拓扑/体
 * 引用的类型见 `RPC_V2_TOPOLOGY_CREATE_FEATURE_TYPES`（能否放行取决于对话框
 * 能否把全部目标 canonical 化）。
 *
 * v1.90 C3：loft/sweep 的 v2 写载荷只携带草图区域/路径 line 引用（不是拓扑/体
 * 引用），由对话框产出 sectionRefs/profileRegionRefs/pathRefV2；共享严格
 * parser 在 `validateRpcV2CreateTargetRefs` 中复验，故列入安全创建类型。
 */
export const RPC_V2_SAFE_CREATE_FEATURE_TYPES: readonly string[] = Object.freeze([
  'extrude',
  'revolve',
  'hole',
  'loft',
  'sweep',
]);

const RPC_V2_SAFE_CREATE_SET = new Set(RPC_V2_SAFE_CREATE_FEATURE_TYPES);

/**
 * 后端 v2 `insertFeature` 支持、且创建载荷需要 v2 拓扑/体引用的类型。
 * 只有对话框能从选择/落库数据整体产出 canonical refs 时才放行（见
 * `RpcV2CreateTopologyPlan`）；无法产出时保持 fail-closed，给
 * `web-v2/topology-refs-unsupported` 或 helper 的稳定诊断。
 */
export const RPC_V2_TOPOLOGY_CREATE_FEATURE_TYPES: readonly string[] = Object.freeze([
  'fillet',
  'chamfer',
  'shell',
]);

const RPC_V2_TOPOLOGY_CREATE_SET = new Set(RPC_V2_TOPOLOGY_CREATE_FEATURE_TYPES);

// =============================================================================
// Edit gate
// =============================================================================

export interface RpcV2EditGateInput {
  readonly mode: RpcV2WriteMode;
  readonly editMode: boolean;
  /** 树行 `FeatureTreeEntry.paramsVersion`。 */
  readonly paramsVersion?: 1 | 2;
  /** 树行 `FeatureTreeEntry.paramsDigest`。 */
  readonly paramsDigest?: string;
  /** 树行 v2 身份非法时的稳定错误（`code @ path`）。 */
  readonly paramsIdentityError?: string;
  /** 树行 `FeatureTreeEntry.featureInstanceId`。 */
  readonly featureInstanceId?: string;
  /** 树行 `FeatureTreeEntry.refVersion`。 */
  readonly refVersion?: 2;
  /** `readFeatureParamsV2(featureType, initialParams)` 的只读结果。 */
  readonly paramsV2: FeatureParamsV2Read;
  /** 对话框能否把 stored v2 引用原样保真进新载荷。 */
  readonly payloadSafe: boolean;
  /** `payloadSafe=false` 时的稳定诊断（缺省 `web-v2/payload-unsafe @ params`）。 */
  readonly payloadIssue?: RpcV2WriteIssue;
}

export type RpcV2EditGate =
  /** 无 v2 声明/字段：走原 legacy 写路径（行为不变）。 */
  | { readonly kind: 'legacy' }
  /** 禁写（off 的全部 v2 形态 + 非法身份 + 不安全 v2 载荷）。 */
  | {
    readonly kind: 'blocked';
    /** 非法 v2 身份原文（UI 优先展示）。 */
    readonly identityError?: string;
    /** 结构化稳定诊断；off 的合法 v2 行没有错误码，只禁写。 */
    readonly issue?: RpcV2WriteIssue;
  }
  /** enforce：允许 v2 写（提交时重算 canonical digest）。 */
  | { readonly kind: 'v2-enforce' }
  /** shadow：允许校验/预览，提交为显式 no-op（零写入）。 */
  | { readonly kind: 'v2-shadow' };

function blockedWithIssue(issue: RpcV2WriteIssue): RpcV2EditGate {
  return { kind: 'blocked', issue };
}

function blockedIdentity(identityError: string): RpcV2EditGate {
  return { kind: 'blocked', identityError };
}

function hasV2Declaration(
  input: Pick<RpcV2EditGateInput, 'paramsVersion' | 'paramsDigest' | 'paramsV2'>,
): boolean {
  return input.paramsVersion === 2
    || input.paramsDigest !== undefined
    || input.paramsV2.hasV2;
}

/**
 * 唯一 v2 编辑门。调用方（9 个 FeatureOp 对话框 + FeatureTree/Canvas 编辑入口）
 * 必须共用本判定，不得各写一份条件。
 */
export function evaluateRpcV2EditGate(input: RpcV2EditGateInput): RpcV2EditGate {
  const {
    mode, editMode, paramsVersion, paramsDigest, paramsIdentityError,
    featureInstanceId, refVersion, paramsV2, payloadSafe, payloadIssue,
  } = input;

  // 非法 v2 身份：所有模式 fail-closed（稳定原文优先）。
  if (paramsIdentityError !== undefined)
    return blockedIdentity(paramsIdentityError);

  // digest 形状/配对（shared 契约：canonical + 仅显式 v2）。
  if (paramsDigest !== undefined) {
    if (!isParamsDigest(paramsDigest)) {
      return blockedWithIssue(rpcV2WriteIssue(
        'rpc-v2/invalid-params-digest',
        'paramsDigest',
        'paramsDigest must be sha256:<64 lowercase hex>',
      ));
    }
    if (paramsVersion !== 2) {
      return blockedWithIssue(rpcV2WriteIssue(
        'rpc-v2/digest-without-v2',
        'paramsDigest',
        'paramsDigest requires an explicit paramsVersion=2',
      ));
    }
  }

  // stored params 上的非法 v2 字段：所有模式 fail-closed。
  const firstParamIssue = paramsV2.diagnostics[0];
  if (firstParamIssue !== undefined)
    return blockedWithIssue(sharedIssueToWriteIssue(firstParamIssue));

  if (mode === 'off') {
    // 与 R2-WEB 现行为逐字一致：v2 行/params v2 一律禁编辑（无错误码分支给
    // 旧 i18n「editBlocked」文案，非法字段仍给稳定 code/path）。
    return hasV2Declaration(input) ? { kind: 'blocked' } : { kind: 'legacy' };
  }

  if (!hasV2Declaration(input))
    return { kind: 'legacy' };

  if (!editMode) {
    return blockedWithIssue(rpcV2WriteIssue(
      'web-v2/identity-missing',
      'featureId',
      'v2 writes require an existing feature row',
    ));
  }
  // 完整 v2 身份：paramsVersion=2 + featureInstanceId + refVersion=2。
  if (paramsVersion !== 2) {
    return blockedWithIssue(rpcV2WriteIssue(
      'web-v2/identity-missing',
      'paramsVersion',
      'v2 writes require the tree row to declare paramsVersion=2',
    ));
  }
  if (featureInstanceId === undefined || featureInstanceId === '') {
    return blockedWithIssue(rpcV2WriteIssue(
      'web-v2/identity-missing',
      'featureInstanceId',
      'v2 writes require a persistent FeatureInstanceId from the tree row',
    ));
  }
  try {
    parseFeatureInstanceId(featureInstanceId, 'featureInstanceId');
  } catch (error) {
    return blockedWithIssue(rpcV2WriteIssue(
      'rpc-v2/invalid-id',
      'featureInstanceId',
      error instanceof PersistentRefV2Error ? error.message : 'invalid FeatureInstanceId',
    ));
  }
  if (refVersion !== 2) {
    return blockedWithIssue(rpcV2WriteIssue(
      'web-v2/identity-missing',
      'refVersion',
      'featureInstanceId requires refVersion:2',
    ));
  }
  if (!payloadSafe)
    return blockedWithIssue(payloadIssue ?? payloadUnsafeIssue());

  return mode === 'enforce' ? { kind: 'v2-enforce' } : { kind: 'v2-shadow' };
}

// =============================================================================
// Creation gate
// =============================================================================

/**
 * 创建时拓扑/体目标的 canonical 化能力（由对话框从当前选择数据计算）：
 * - `not-required`：该通道不需要 v2 拓扑/体引用（extrude/revolve 无 mergeScope、
 *   hole、cplane/pattern 等）；
 * - `ready`：所有会进入载荷的目标都已 canonical 化；
 * - `blocked`：无法无歧义产出 canonical refs（稳定诊断原样禁写）。
 */
export type RpcV2CreateTopologyPlan =
  | { readonly kind: 'not-required' }
  | { readonly kind: 'ready' }
  | { readonly kind: 'blocked'; readonly issue: RpcV2WriteIssue };

export interface RpcV2CreateGateInput {
  readonly mode: RpcV2WriteMode;
  /** 实际提交的 `insertFeature.featureType`。 */
  readonly featureType?: string;
  /** 对话框产出的目标 refs 能力；缺省=按类型旧口径（需要拓扑引用的类型 blocked）。 */
  readonly topology?: RpcV2CreateTopologyPlan;
}

export type RpcV2CreateGate =
  /** 无 v2 创建切片：走原 legacy v1 创建（off 行为逐字不变）。 */
  | { readonly kind: 'legacy' }
  /** shadow/enforce 下不允许 v2 创建（类型不支持或 refs 无法 canonical 化）。 */
  | { readonly kind: 'blocked'; readonly issue: RpcV2WriteIssue }
  /** enforce：允许 v2 创建（提交时对新载荷重算 canonical digest）。 */
  | { readonly kind: 'v2-enforce' }
  /** shadow：允许校验/预览，提交为显式 no-op（零写入）。 */
  | { readonly kind: 'v2-shadow' };

/** 该 web 入口无法为创建载荷产出 canonical v2 拓扑/体引用（如 shell 的面）。 */
export function topologyTargetsUnavailableIssue(
  featureType: string,
  path = 'op.params',
): RpcV2WriteIssue {
  return rpcV2WriteIssue(
    'web-v2/topology-refs-unsupported',
    path,
    `v2 ${featureType} creation requires canonical v2 topology refs that the current web selection surface cannot produce`,
  );
}

/** 创建类型的稳定诊断：拓扑引用 vs 未支持 payload 分开定码。 */
export function creationUnsupportedIssue(
  featureType: string | undefined,
  path = 'op.featureType',
): RpcV2WriteIssue {
  if (featureType !== undefined && RPC_V2_TOPOLOGY_CREATE_SET.has(featureType))
    return topologyTargetsUnavailableIssue(featureType);
  return rpcV2WriteIssue(
    'web-v2/create-unsupported',
    path,
    'v2 creation is not supported for this feature type',
  );
}

/**
 * 唯一 v2 创建门。所有创建入口（FeatureDialog/HoleDialog/ShellDialog 及其余
 * FeatureOp 对话框）共用本判定，不得各写一份条件。
 *
 * - `off` → legacy（v1 创建逐字不变）；
 * - `shadow`/`enforce` + 安全类型 → 对应 v2 门；
 * - 拓扑类型（fillet/chamfer/shell）仅当对话框给出 `topology.kind='ready'`
 *   （全部目标已 canonical 化）才放行；`blocked` 原样透出稳定诊断；缺省保持
 *   旧 fail-closed 诊断；
 * - 其余类型 → blocked（稳定诊断，fail-closed，绝不静默降级 v1）。
 */
export function evaluateRpcV2CreateGate(input: RpcV2CreateGateInput): RpcV2CreateGate {
  if (input.mode === 'off') return { kind: 'legacy' };
  const featureType = input.featureType;
  if (featureType === undefined || featureType === '')
    return { kind: 'blocked', issue: creationUnsupportedIssue(featureType) };
  const topology = input.topology ?? { kind: 'not-required' } as const;
  if (topology.kind === 'blocked') return { kind: 'blocked', issue: topology.issue };
  if (RPC_V2_SAFE_CREATE_SET.has(featureType))
    return input.mode === 'enforce' ? { kind: 'v2-enforce' } : { kind: 'v2-shadow' };
  if (RPC_V2_TOPOLOGY_CREATE_SET.has(featureType)) {
    if (topology.kind === 'ready')
      return input.mode === 'enforce' ? { kind: 'v2-enforce' } : { kind: 'v2-shadow' };
    return { kind: 'blocked', issue: creationUnsupportedIssue(featureType) };
  }
  return { kind: 'blocked', issue: creationUnsupportedIssue(featureType) };
}

/**
 * 创建载荷的 v2 目标引用校验（enforce/shadow 共用）：
 * - fillet/chamfer：`edges` 必须整体是 canonical `EdgeRefV2`（legacy-only/
 *   混排/缺 bodyKey 各自稳定拒收）；
 * - shell：`faces` 与 `faceRefsV2` 必须等长同序且共享单一 canonical scope；
 * - extrude/revolve：`mergeScope` 若在场则每个 BodyRef 必须是 v2（bodyKey 非空）；
 * - 其余类型不得携带 v2 拓扑/体标记（防御性）。
 */
export function validateRpcV2CreateTargetRefs(
  featureType: string | undefined,
  params: unknown,
): RpcV2WriteIssue | undefined {
  const record = isRecordValue(params) ? params : {};
  if (featureType === 'fillet' || featureType === 'chamfer') {
    const edges = Array.isArray(record.edges) ? record.edges : undefined;
    const result = canonicalEdgeTargetRefs(edges, { path: 'params.edges' });
    if (result.ok) return undefined;
    // OD-IP-3: a payload with no canonical refs at all may be a first-write
    // seed set (legacy locators + owning bodyKey). Mixed/invalid sets still
    // surface the canonical helper's stable issue.
    if (result.issue.code === 'web-v2/ref-missing') {
      const seed = firstWriteSeedEdgeTargets(edges, 'params.edges');
      if (seed.ok) return undefined;
      return seed.issue;
    }
    return result.issue;
  }
  if (featureType === 'shell') {
    const faces = Array.isArray(record.faces) ? record.faces : undefined;
    const refs = Array.isArray(record.faceRefsV2) ? record.faceRefsV2 : undefined;
    const result = canonicalFaceTargetRefs(faces, refs, 'params');
    return result.ok ? undefined : result.issue;
  }
  if (featureType === 'extrude' || featureType === 'revolve') {
    // 这两个类型的 v2 创建切片只接受 `mergeScope` BodyRef v2；其它位置
    // （edges/faceRefsV2/endFaceRefV2…）出现 v2 标记一律 fail-closed。
    const rest: Record<string, unknown> = {};
    for (const key of Object.keys(record)) {
      if (key !== 'mergeScope') rest[key] = record[key];
    }
    if (hasRpcV2WriteMarkers(rest)) {
      return rpcV2WriteIssue(
        'web-v2/ref-kind-unsupported',
        'op.params',
        'only mergeScope BodyRef v2 is accepted in a v2 extrude/revolve creation payload',
      );
    }
    if (record.mergeScope === undefined) return undefined;
    if (!Array.isArray(record.mergeScope)) {
      return rpcV2WriteIssue(
        'web-v2/ref-invalid',
        'params.mergeScope',
        'mergeScope must be an array of BodyRef',
      );
    }
    const result = canonicalBodyTargetRefs(record.mergeScope, 'params.mergeScope');
    return result.ok ? undefined : result.issue;
  }
  if (featureType === 'loft') {
    // v1.90 C3 loft：v2 有序 sectionRefs 或 legacy sketchIds 恰一；共享严格
    // parser 是唯一形状权威（有序/≥2/唯一/同 scope/全 pin/legacy 互斥）。
    if (hasRpcV2WriteMarkers(params)) {
      return rpcV2WriteIssue(
        'web-v2/ref-kind-unsupported',
        'op.params',
        'a v2 loft creation payload only accepts sectionRefs sketch-region refs',
      );
    }
    const result = validateLoftSectionFieldsV2(params, 'params');
    if (result.ok) return undefined;
    const first = result.diagnostics[0];
    return rpcV2WriteIssue(
      first?.code ?? 'rpc-v2/invalid-envelope',
      first?.path ?? 'params.sectionRefs',
      first?.message ?? 'invalid loft section refs',
    );
  }
  if (featureType === 'sweep') {
    // v1.90 C3 sweep：profileRegionRefs（v2 轮廓）与 pathRefV2（v2 路径）各自
    // 可选、可混合；共享严格 parser 复验全 pin/恰 1/两键 canonical ID。
    if (hasRpcV2WriteMarkers(params)) {
      return rpcV2WriteIssue(
        'web-v2/ref-kind-unsupported',
        'op.params',
        'a v2 sweep creation payload only accepts profileRegionRefs/pathRefV2 sketch refs',
      );
    }
    const profile = validateSweepProfileRegionRefsV2(params, 'params');
    if (!profile.ok) {
      const first = profile.diagnostics[0];
      return rpcV2WriteIssue(
        first?.code ?? 'rpc-v2/invalid-envelope',
        first?.path ?? 'params.profileRegionRefs',
        first?.message ?? 'invalid sweep profile refs',
      );
    }
    const path = validateSweepPathRefFieldsV2(params, 'params');
    if (!path.ok) {
      const first = path.diagnostics[0];
      return rpcV2WriteIssue(
        first?.code ?? 'rpc-v2/invalid-envelope',
        first?.path ?? 'params.pathRefV2',
        first?.message ?? 'invalid sweep path ref',
      );
    }
    return undefined;
  }
  if (hasRpcV2WriteMarkers(params)) {
    return rpcV2WriteIssue(
      'web-v2/create-unsupported',
      'op.params',
      'v2 creation for this feature type does not accept v2 topology/body refs',
    );
  }
  return undefined;
}

// =============================================================================
// Creation write plan (digest at submit time)
// =============================================================================

export type RpcV2CreateWritePlan =
  /** v1 创建逐字不变（空声明，调用方原样展开无副作用）。 */
  | { readonly kind: 'legacy'; readonly declaration: FeatureOpParamsDeclaration }
  | {
    readonly kind: 'v2';
    readonly declaration: { readonly paramsVersion: 2; readonly paramsDigest: string };
  }
  | { readonly kind: 'no-write'; readonly issue: RpcV2WriteIssue };

/**
 * 创建提交载荷计划：
 * - enforce：校验新载荷（结构 + 目标 refs 的 canonical 完整性；canonical JSON
 *   必须可 digest），对**实际发送的 params** 重算 `sha256:<64hex>`；
 * - shadow：显式 no-write（稳定诊断，零 RPC）；
 * - legacy：v1 创建逐字不变（不携带 digest）；
 * - blocked：稳定诊断。
 */
export function planRpcV2CreateWrite(
  gate: RpcV2CreateGate,
  params: unknown,
  featureType?: string,
): RpcV2CreateWritePlan {
  if (gate.kind === 'blocked') return { kind: 'no-write', issue: gate.issue };
  if (gate.kind === 'v2-shadow') {
    return {
      kind: 'no-write',
      issue: rpcV2WriteIssue(
        'web-v2/shadow-no-write',
        'op.paramsVersion',
        'shadow mode validates and previews v2 creation but never dispatches it',
      ),
    };
  }
  if (gate.kind === 'legacy')
    return { kind: 'legacy', declaration: featureOpParamsDeclaration(undefined, undefined) };

  // 类型必须在 v2 创建 allowlist（安全类型或拓扑类型）；调用方门禁已保证，
  // 这里防御性复验，绝不把未知类型静默升级为 v2。
  if (featureType === undefined
    || (!RPC_V2_SAFE_CREATE_SET.has(featureType) && !RPC_V2_TOPOLOGY_CREATE_SET.has(featureType))) {
    return { kind: 'no-write', issue: creationUnsupportedIssue(featureType) };
  }
  const payloadIssue = validateRpcV2WritePayload(featureType, params);
  if (payloadIssue !== undefined) return { kind: 'no-write', issue: payloadIssue };
  // 拓扑/体目标必须整体 canonical：legacy-only/混排/缺 bodyKey/跨 scope 一律
  // fail-closed（绝不把 v2 引用静默降级成 legacy，也不合成回退 ID）。
  const targetIssue = validateRpcV2CreateTargetRefs(featureType, params);
  if (targetIssue !== undefined) return { kind: 'no-write', issue: targetIssue };
  try {
    const digest = computeParamsDigest(params);
    const declaration = featureOpParamsDeclaration(2, digest);
    if (declaration.paramsVersion !== 2 || declaration.paramsDigest !== digest) {
      return {
        kind: 'no-write',
        issue: rpcV2WriteIssue(
          'web-v2/payload-unsafe',
          'op.params',
          'canonical params digest declaration could not be constructed',
        ),
      };
    }
    return { kind: 'v2', declaration: { paramsVersion: 2, paramsDigest: digest } };
  } catch (error) {
    return {
      kind: 'no-write',
      issue: rpcV2WriteIssue(
        'web-v2/payload-unsafe',
        'op.params',
        error instanceof Error ? error.message : 'params are not canonical JSON',
      ),
    };
  }
}

/**
 * 创建预览计划：shadow 允许影子求值（不落库），因此预览可携带 v2 声明与
 * canonical digest；enforce 同提交；legacy/blocked 同提交口径。
 */
export function planRpcV2CreatePreview(
  gate: RpcV2CreateGate,
  params: unknown,
  featureType?: string,
): RpcV2CreateWritePlan {
  if (gate.kind === 'v2-shadow') {
    return planRpcV2CreateWrite({ kind: 'v2-enforce' }, params, featureType);
  }
  return planRpcV2CreateWrite(gate, params, featureType);
}

/** 门禁结果是否为 v2 创建路径（enforce 或 shadow）。 */
export function isRpcV2CreateGate(gate: RpcV2CreateGate | undefined): gate is
  { readonly kind: 'v2-enforce' } | { readonly kind: 'v2-shadow' } {
  return gate !== undefined && (gate.kind === 'v2-enforce' || gate.kind === 'v2-shadow');
}

// =============================================================================
// Write plan (digest at submit time)
// =============================================================================

export type RpcV2WritePlan =
  | { readonly kind: 'legacy'; readonly declaration: FeatureOpParamsDeclaration }
  | {
    readonly kind: 'v2';
    readonly declaration: { readonly paramsVersion: 2; readonly paramsDigest: string };
  }
  | { readonly kind: 'no-write'; readonly issue: RpcV2WriteIssue };

/**
 * 提交/预览前的最终载荷校验：
 * - stored 校验已在门禁完成；这里只校验**新载荷**的 v2 结构（面引用对齐、
 *   digest 配对、bound 匹配等），非法即稳定诊断；
 * - 不做深拷贝/改写，只读。
 */
export function validateRpcV2WritePayload(
  featureType: string | undefined,
  params: unknown,
): RpcV2WriteIssue | undefined {
  const read = readFeatureParamsV2(featureType, params, 'params');
  const first = read.diagnostics[0];
  return first === undefined ? undefined : sharedIssueToWriteIssue(first);
}

/**
 * 计算需随 `updateParams` 派发的声明：
 * - `v2-enforce`：对**新载荷**重算 `sha256:<64hex>` canonical digest；
 * - `v2-shadow`：显式 no-write（稳定诊断，零 RPC）；
 * - `legacy`：原 `paramsVersion/paramsDigest` 声明逐字不变（v1 不携带 digest）；
 * - `blocked`：稳定诊断（调用方不应调用，防御性兜底）。
 */
export function planRpcV2Write(
  gate: RpcV2EditGate,
  params: unknown,
  legacy: { readonly paramsVersion?: 1 | 2; readonly paramsDigest?: string },
  featureType?: string,
): RpcV2WritePlan {
  if (gate.kind === 'blocked') {
    if (gate.issue !== undefined) return { kind: 'no-write', issue: gate.issue };
    return {
      kind: 'no-write',
      issue: rpcV2WriteIssue(
        'web-v2/write-mode-off',
        'op.paramsVersion',
        'v2 edits are blocked in the current write mode',
      ),
    };
  }
  if (gate.kind === 'v2-shadow') {
    return {
      kind: 'no-write',
      issue: rpcV2WriteIssue(
        'web-v2/shadow-no-write',
        'op.paramsVersion',
        'shadow mode validates and previews v2 writes but never dispatches them',
      ),
    };
  }
  if (gate.kind === 'legacy') {
    return {
      kind: 'legacy',
      declaration: featureOpParamsDeclaration(legacy.paramsVersion, legacy.paramsDigest),
    };
  }

  const payloadIssue = validateRpcV2WritePayload(featureType, params);
  if (payloadIssue !== undefined) return { kind: 'no-write', issue: payloadIssue };
  try {
    const digest = computeParamsDigest(params);
    const declaration = featureOpParamsDeclaration(2, digest);
    if (declaration.paramsVersion !== 2 || declaration.paramsDigest !== digest) {
      return {
        kind: 'no-write',
        issue: rpcV2WriteIssue(
          'web-v2/payload-unsafe',
          'params',
          'canonical params digest declaration could not be constructed',
        ),
      };
    }
    return {
      kind: 'v2',
      declaration: { paramsVersion: 2, paramsDigest: digest },
    };
  } catch (error) {
    return {
      kind: 'no-write',
      issue: rpcV2WriteIssue(
        'web-v2/payload-unsafe',
        'params',
        error instanceof Error ? error.message : 'params are not canonical JSON',
      ),
    };
  }
}

/**
 * 预览声明：shadow 允许影子求值（不落库），因此与提交不同——v2 声明照常
 * 携带 canonical digest；enforce 同提交；legacy 逐字不变；blocked 给稳定诊断。
 */
export function planRpcV2Preview(
  gate: RpcV2EditGate,
  params: unknown,
  legacy: { readonly paramsVersion?: 1 | 2; readonly paramsDigest?: string },
  featureType?: string,
): RpcV2WritePlan {
  if (gate.kind === 'v2-shadow') {
    const shadowEnforce: RpcV2EditGate = { kind: 'v2-enforce' };
    return planRpcV2Write(shadowEnforce, params, legacy, featureType);
  }
  return planRpcV2Write(gate, params, legacy, featureType);
}

/** 门禁结果是否为 v2 写路径（enforce 或 shadow），用于提示/预览声明。 */
export function isRpcV2WriteGate(
  gate: RpcV2EditGate | RpcV2CreateGate | undefined,
): gate is { readonly kind: 'v2-enforce' } | { readonly kind: 'v2-shadow' } {
  return gate !== undefined && (gate.kind === 'v2-enforce' || gate.kind === 'v2-shadow');
}

// =============================================================================
// Central defense-in-depth guard (useFeatureSystem)
// =============================================================================

const V2_PARAM_KEYS = new Set([
  'edgeRefV2',
  'faceRefsV2',
  'neutralFaceRefV2',
  'faceRefV2',
  'endFaceRefV2',
]);

function hasV2Markers(value: unknown, depth: number): boolean {
  if (depth > 16 || value === null || typeof value !== 'object') return false;
  if (Array.isArray(value))
    return value.some((entry) => hasV2Markers(entry, depth + 1));
  const record = value as Record<string, unknown>;
  for (const key of Object.keys(record)) {
    const entry = record[key];
    if (entry === undefined) continue;
    if (V2_PARAM_KEYS.has(key)) return true;
    if (key === 'mergeScope' && Array.isArray(entry)) {
      if (entry.some((ref) =>
        typeof ref === 'object' && ref !== null
        && (ref as { bodyId?: unknown }).bodyId !== undefined))
        return true;
    }
    if (hasV2Markers(entry, depth + 1)) return true;
  }
  return false;
}

/** params 内是否含 v2 引用标记（不区分 featureType；深度有界）。 */
export function hasRpcV2WriteMarkers(params: unknown): boolean {
  return hasV2Markers(params, 0);
}

/** `insertFeature`/`updateParams` 是否声明或携带 v2 写入。 */
export function featureOpHasRpcV2Write(op: FeatureOp): boolean {
  if (op.kind !== 'insertFeature' && op.kind !== 'updateParams') return false;
  return op.paramsVersion === 2
    || op.paramsDigest !== undefined
    || hasRpcV2WriteMarkers(op.params);
}

function guardRpcV2CreateWriteOp(
  op: Extract<FeatureOp, { kind: 'insertFeature' }>,
  mode: RpcV2WriteMode,
): RpcV2WriteIssue | undefined {
  const featureType = typeof op.featureType === 'string' ? op.featureType : undefined;
  // off：与既有行为逐字一致——带 v2 声明/标记的创建拒收；legacy 创建放行。
  if (mode === 'off') {
    return featureOpHasRpcV2Write(op)
      ? rpcV2WriteIssue(
        'web-v2/write-mode-off',
        'op.params',
        'v2 writes are disabled (VITE_RPC_V2_WRITE_MODE=off)',
      )
      : undefined;
  }
  // shadow/enforce：类型必须在 v2 创建 allowlist 内（安全类型或可 canonical
  // 化的拓扑类型）；其余类型（镜像/阵列/cPlane/booleanBodies…）fail-closed。
  if (featureType === undefined
    || (!RPC_V2_SAFE_CREATE_SET.has(featureType) && !RPC_V2_TOPOLOGY_CREATE_SET.has(featureType))) {
    return creationUnsupportedIssue(featureType, 'op.featureType');
  }
  // 载荷结构与目标 refs 必须可 canonical（shadow 同样校验——预览会走同一载荷）。
  const payloadIssue = validateRpcV2WritePayload(featureType, op.params);
  if (payloadIssue !== undefined) return payloadIssue;
  const targetIssue = validateRpcV2CreateTargetRefs(featureType, op.params);
  if (targetIssue !== undefined) return targetIssue;
  // shadow：允许校验/预览，绝不派发写。
  if (mode === 'shadow') {
    return rpcV2WriteIssue(
      'web-v2/shadow-no-write',
      'op.paramsVersion',
      'shadow mode never dispatches v2 creation',
    );
  }
  // enforce：必须显式声明 v2 + canonical digest（对**实际发送的载荷**重算）。
  if (op.paramsVersion !== 2 || op.paramsDigest === undefined) {
    return rpcV2WriteIssue(
      'web-v2/payload-unsafe',
      'op.paramsVersion',
      'v2 creation requires an explicit paramsVersion=2 and canonical paramsDigest',
    );
  }
  if (!isParamsDigest(op.paramsDigest)) {
    return rpcV2WriteIssue(
      'rpc-v2/invalid-params-digest',
      'op.paramsDigest',
      'paramsDigest must be sha256:<64 lowercase hex>',
    );
  }
  try {
    if (computeParamsDigest(op.params) !== op.paramsDigest) {
      return rpcV2WriteIssue(
        'web-v2/payload-unsafe',
        'op.paramsDigest',
        'paramsDigest does not cover the exact creation payload',
      );
    }
  } catch (error) {
    return rpcV2WriteIssue(
      'web-v2/payload-unsafe',
      'op.params',
      error instanceof Error ? error.message : 'params are not canonical JSON',
    );
  }
  return undefined;
}

/**
 * 中央写门（RPC 前；`useFeatureSystem.applyOp/applyOps` 调用）：
 * - `insertFeature` 走创建门：off 逐字 legacy；shadow 永零写；enforce 只放行
 *   v2 创建 allowlist + canonical 目标 refs + 显式 v2 声明 + 与载荷一致的
 *   digest；其余类型/载荷稳定拒收；
 * - `updateParams` 等：off 下任何 v2 声明/标记都拒收；shadow 下 v2 一律
 *   no-write；enforce 放行（后端 RPC_V2_WRITE_MODE 仍须为 enforce，否则后端
 *   fail-closed）。
 */
export function guardRpcV2WriteOp(
  op: FeatureOp,
  mode: RpcV2WriteMode = currentRpcV2WriteMode(),
): RpcV2WriteIssue | undefined {
  if (op.kind === 'insertFeature') return guardRpcV2CreateWriteOp(op, mode);
  if (!featureOpHasRpcV2Write(op)) return undefined;
  if (mode === 'enforce') return undefined;
  return rpcV2WriteIssue(
    mode === 'shadow' ? 'web-v2/shadow-no-write' : 'web-v2/write-mode-off',
    op.kind === 'updateParams' ? 'op.paramsVersion' : 'op.params',
    mode === 'shadow'
      ? 'shadow mode never dispatches v2 writes'
      : 'v2 writes are disabled (VITE_RPC_V2_WRITE_MODE=off)',
  );
}

/**
 * 预览门：off 下 v2 预览同样拒收（保持既有 v2 编辑全禁）；shadow/enforce 允许
 * ——预览是影子求值，不落库/不进 OpLog。
 */
export function guardRpcV2PreviewOp(
  op: FeatureOp,
  mode: RpcV2WriteMode = currentRpcV2WriteMode(),
): RpcV2WriteIssue | undefined {
  if (mode !== 'off' || !featureOpHasRpcV2Write(op)) return undefined;
  return rpcV2WriteIssue(
    'web-v2/write-mode-off',
    'op.paramsVersion',
    'v2 previews are disabled (VITE_RPC_V2_WRITE_MODE=off)',
  );
}

// Re-export so dialogs share one import surface for UI text.
export { formatRpcV2Issue };
