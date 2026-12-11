/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * D3（default-off）Web v2 草图**删除**接线 helper（2026-12-10）。
 *
 * 边界：
 * - 门控复用既有 v2 UI 组合（`VITE_SKETCH_V2_EDITOR=enforce` +
 *   `VITE_SKETCH_V2_MODE≠off`，即 `resolveSketchV2CreateGate()` 的同一判定）；
 *   **不新增 Vite flag**，默认构建行为逐字不变。后端另有 `SKETCH_V2_DELETE`
 *   默认 off；off 时返回稳定 `sketch/delete-v2-disabled`，本模块**不**回退 legacy。
 * - 目标分类复用 W-16 的同一 classifier（`classifySketchV2DesignRead`）：
 *   ready=v2；元素 id 寻址的 `sketch/not-v2`/`sketch/migration-required`=legacy；
 *   canonical 寻址的同码（v2 已删除/不存在）与其它 unavailable/invalid=
 *   fail-closed。不引入第二套 v2/legacy 判定。
 * - 请求由 shared `DeleteSketchV2RequestV1` 严格 parser 本地复验后再发送；
 *   响应再经 shared 严格 parser 复验；非法结果 = `web-sketch-v2-delete/invalid-result`，
 *   绝不部分成功。backend `sketch/*` 稳定码原样透出（含 referrers）。
 * - idempotencyKey（D-5）：每个新用户命令生成新 key；本模块不缓存 key——失败
 *   后重试是新命令（新 key）；undo 后旧 key 不会被本模块重放。key 只随单次
 *   transport 调用存在。
 * - 本模块只读分类 + 构造/校验请求/响应；写路径只经
 *   `useFeatureSystem.deleteSketchV2`（单 RPC、单事务、单 undo）。不直接
 *   `deleteElement`、不构造第二套删除语义。
 */

import { LubanFeatureRpcInterface } from '@luban-cad/shared';
import {
  type DeleteSketchV2ErrorCode,
  type DeleteSketchV2FailureV1,
  type DeleteSketchV2RequestV1,
  type DeleteSketchV2ResultV1,
  validateDeleteSketchV2RequestV1,
  validateDeleteSketchV2ResultV1,
} from '@luban-cad/shared';
import {
  resolveSketchV2CreateGate,
  type SketchV2CreateGate,
} from './sketch-v2-create.js';
import { classifySketchV2DesignRead } from './sketch-v2-output-ui.js';

/** Local + backend stable codes surfaced by the web delete slice. */
export type SketchV2DeleteIssueCode =
  | DeleteSketchV2ErrorCode
  // W-16 classifier codes (shared, not re-invented here).
  | 'web-sketch-v2-output/design-invalid'
  | 'web-sketch-v2-output/design-unavailable'
  | 'web-sketch-v2-delete/connection-unavailable'
  | 'web-sketch-v2-delete/design-read-failed'
  | 'web-sketch-v2-delete/invalid-request'
  | 'web-sketch-v2-delete/invalid-result'
  | 'web-sketch-v2-delete/transport-failed'
  | 'web-sketch-v2-delete/readonly';

export interface SketchV2DeleteIssue {
  readonly code: SketchV2DeleteIssueCode;
  readonly path: string;
  readonly message: string;
  /** `sketch/referenced-by-feature` only: deduplicated referrer ids. */
  readonly referrers?: readonly string[];
}

// =============================================================================
// Gate
// =============================================================================

/**
 * Web 删除门 = W-03 创建门的同一组合（editor enforce + v2 mode≠off）。
 * 设计 D1 明确不新增独立 Vite kill switch；后端 `SKETCH_V2_DELETE` 是另一层
 * 默认 off 门，off 时稳定 `sketch/delete-v2-disabled`。
 */
export function resolveSketchV2DeleteGate(
  editorRaw?: string,
  v2Raw?: string,
): SketchV2CreateGate {
  return resolveSketchV2CreateGate(editorRaw, v2Raw);
}

// =============================================================================
// Idempotency key (D-5: one per user command, never cached)
// =============================================================================

/** Fresh opaque retry key for exactly one delete command attempt. */
export function newSketchV2DeleteIdempotencyKey(): string {
  const cryptoObject = (globalThis as { crypto?: { randomUUID?: () => string } }).crypto;
  if (typeof cryptoObject?.randomUUID === 'function') return cryptoObject.randomUUID();
  return `w-d3-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

// =============================================================================
// Target classification (W-16 same classifier)
// =============================================================================

export type SketchV2DeleteTarget =
  | {
    readonly kind: 'v2';
    readonly sketchId: string;
    readonly sketchRevision: number;
    readonly designHash: string;
  }
  | { readonly kind: 'legacy' }
  | { readonly kind: 'blocked'; readonly issue: SketchV2DeleteIssue };

/**
 * Read-only probe of the current design head before routing a delete.
 * Reuses the W-16 classifier semantics; `ready` yields the canonical identity
 * and pins that a v2 delete request must carry.
 */
export async function readSketchV2DeleteTarget(
  connectionKey: string,
  sketchElementId: string,
  scopeArgs: [] | [string] = [],
): Promise<SketchV2DeleteTarget> {
  const path = `sketchDesign:${sketchElementId}`;
  let raw: unknown;
  try {
    raw = await LubanFeatureRpcInterface.getClient().getSketchDesign(
      connectionKey,
      sketchElementId,
      ...scopeArgs,
    );
  } catch {
    return {
      kind: 'blocked',
      issue: {
        code: 'web-sketch-v2-delete/design-read-failed',
        path,
        message: 'getSketchDesign failed; the delete was not attempted',
      },
    };
  }
  const probe = classifySketchV2DesignRead(raw, path);
  if (probe.kind === 'legacy') return { kind: 'legacy' };
  if (probe.kind === 'v2') {
    return {
      kind: 'v2',
      sketchId: probe.outcome.design.sketchId,
      sketchRevision: probe.outcome.design.sketchRevision,
      designHash: probe.outcome.design.designHash,
    };
  }
  return {
    kind: 'blocked',
    issue: {
      code: probe.issue.code as SketchV2DeleteIssueCode,
      path: probe.issue.path,
      message: probe.issue.message,
    },
  };
}

// =============================================================================
// Request / response
// =============================================================================

export interface BuildDeleteSketchV2RequestInput {
  readonly sketchId: string;
  readonly sketchElementId?: string;
  readonly baseRevision: number;
  readonly baseDesignHash: string;
  readonly idempotencyKey: string;
  readonly workspaceId?: string;
  readonly workspaceKind?: 'partStudio';
}

export type BuildDeleteSketchV2RequestResult =
  | { readonly ok: true; readonly request: DeleteSketchV2RequestV1 }
  | { readonly ok: false; readonly issue: SketchV2DeleteIssue };

/**
 * Build the strict shared request and re-validate it locally before sending.
 * Pins come from the current design head read (or the create receipt head for
 * an unedited freshly created sketch).
 */
export function buildDeleteSketchV2Request(
  input: BuildDeleteSketchV2RequestInput,
): BuildDeleteSketchV2RequestResult {
  const candidate: DeleteSketchV2RequestV1 = {
    requestVersion: 1,
    sketchId: input.sketchId as DeleteSketchV2RequestV1['sketchId'],
    ...(input.sketchElementId === undefined ? {} : { sketchElementId: input.sketchElementId }),
    baseRevision: input.baseRevision as DeleteSketchV2RequestV1['baseRevision'],
    baseDesignHash: input.baseDesignHash,
    idempotencyKey: input.idempotencyKey,
    ...(input.workspaceId === undefined ? {} : { workspaceId: input.workspaceId }),
    ...(input.workspaceKind === undefined ? {} : { workspaceKind: input.workspaceKind }),
  };
  const validated = validateDeleteSketchV2RequestV1(candidate);
  if (validated.ok === false || validated.value === undefined) {
    const first = validated.diagnostics[0];
    return {
      ok: false,
      issue: {
        code: 'web-sketch-v2-delete/invalid-request',
        path: first?.path ?? 'request',
        message: first?.message ?? validated.code ?? 'invalid deleteSketchV2 request',
      },
    };
  }
  return { ok: true, request: validated.value };
}

export type ParseDeleteSketchV2ResultResult =
  | { readonly ok: true; readonly result: DeleteSketchV2ResultV1 }
  | { readonly ok: false; readonly issue: SketchV2DeleteIssue };

/** Strict local re-validation of the backend response (no partial success). */
export function parseDeleteSketchV2Result(raw: unknown): ParseDeleteSketchV2ResultResult {
  const validated = validateDeleteSketchV2ResultV1(raw);
  if (validated.ok === false || validated.value === undefined) {
    const first = validated.diagnostics[0];
    return {
      ok: false,
      issue: {
        code: 'web-sketch-v2-delete/invalid-result',
        path: first?.path ?? 'result',
        message: first?.message ?? validated.code ?? 'invalid deleteSketchV2 result',
      },
    };
  }
  return { ok: true, result: validated.value };
}

/** Map a strict backend failure to a UI issue (keeps referrers). */
export function deleteSketchV2FailureIssue(failure: DeleteSketchV2FailureV1): SketchV2DeleteIssue {
  return {
    code: failure.code,
    path: failure.path ?? 'result',
    message: failure.error,
    ...(failure.referrers === undefined ? {} : { referrers: failure.referrers }),
  };
}

// =============================================================================
// Localization
// =============================================================================

/** Stable code → zh/en dictionary key (both locales carry every entry). */
export const DELETE_V2_ERROR_KEYS: Readonly<Record<string, string>> = {
  'sketch/delete-v2-disabled': 'partStudio.sketchDialog.deleteV2.errors.disabled',
  'sketch/invalid-request': 'partStudio.sketchDialog.deleteV2.errors.invalidRequest',
  'sketch/not-authorized': 'partStudio.sketchDialog.deleteV2.errors.notAuthorized',
  'sketch/lease-required': 'partStudio.sketchDialog.deleteV2.errors.leaseRequired',
  'sketch/format-unavailable': 'partStudio.sketchDialog.deleteV2.errors.formatUnavailable',
  'sketch/not-v2': 'partStudio.sketchDialog.deleteV2.errors.notV2',
  'sketch/not-found': 'partStudio.sketchDialog.deleteV2.errors.notFound',
  'sketch/sketch-id-mismatch': 'partStudio.sketchDialog.deleteV2.errors.idMismatch',
  'sketch/base-stale': 'partStudio.sketchDialog.deleteV2.errors.baseStale',
  'sketch/referenced-by-feature': 'partStudio.sketchDialog.deleteV2.errors.referencedByFeature',
  'sketch/delete-reference-scan-failed': 'partStudio.sketchDialog.deleteV2.errors.referenceScanFailed',
  'sketch/workspace-mismatch': 'partStudio.sketchDialog.deleteV2.errors.workspaceMismatch',
  'sketch/idempotency-conflict': 'partStudio.sketchDialog.deleteV2.errors.idempotencyConflict',
  'sketch/idempotency-corrupt': 'partStudio.sketchDialog.deleteV2.errors.idempotencyCorrupt',
  'sketch/journal-unavailable': 'partStudio.sketchDialog.deleteV2.errors.journalUnavailable',
  'sketch/invalid-design': 'partStudio.sketchDialog.deleteV2.errors.invalidDesign',
  'sketch/internal': 'partStudio.sketchDialog.deleteV2.errors.internal',
  'web-sketch-v2-output/design-invalid': 'partStudio.sketchDialog.deleteV2.errors.designInvalid',
  'web-sketch-v2-output/design-unavailable': 'partStudio.sketchDialog.deleteV2.errors.designUnavailable',
  'web-sketch-v2-delete/connection-unavailable': 'partStudio.sketchDialog.deleteV2.errors.connectionUnavailable',
  'web-sketch-v2-delete/design-read-failed': 'partStudio.sketchDialog.deleteV2.errors.designReadFailed',
  'web-sketch-v2-delete/invalid-request': 'partStudio.sketchDialog.deleteV2.errors.invalidRequest',
  'web-sketch-v2-delete/invalid-result': 'partStudio.sketchDialog.deleteV2.errors.invalidResult',
  'web-sketch-v2-delete/transport-failed': 'partStudio.sketchDialog.deleteV2.errors.transportFailed',
  'web-sketch-v2-delete/readonly': 'partStudio.sketchDialog.deleteV2.errors.readonly',
};

/**
 * Localized message with the stable code (and path when present), never
 * swallowing the error. Unknown codes fall back to `internal` text but still
 * show the code.
 */
export function formatSketchV2DeleteIssue(
  t: (key: string, options?: Record<string, unknown>) => string,
  issue: SketchV2DeleteIssue,
): string {
  const key = DELETE_V2_ERROR_KEYS[issue.code]
    ?? 'partStudio.sketchDialog.deleteV2.errors.internal';
  const suffix = issue.path.length > 0 ? ` @ ${issue.path}` : '';
  const base = issue.code === 'sketch/referenced-by-feature'
    ? t(key, { referrers: (issue.referrers ?? []).join(', ') })
    : t(key);
  return `${base} (${issue.code}${suffix})`;
}
