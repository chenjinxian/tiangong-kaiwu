/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Web default-off sketch v2 **read-only consumer**（D-2026-12-08-06 / ADR-MAP-21 §10）。
 *
 * 边界：
 * - 产品路线固定（ADR-FT-08 / AIRR-FT08-S3，web v2-only）：`resolveSketchV2Mode()`
 *   不带参数时恒为 `enforce`；`import.meta.env.VITE_SKETCH_V2_MODE` **不再读取**。
 *   显式 `raw` 参数仅供单元测试覆盖 off/shadow/enforce/非法值的解析；非法值
 *   fail-closed 到 off 并给出可见稳定诊断（`web-sketch-v2/invalid-mode`）。
 * - off：v1 草图保持 legacy `getSketch`/`updateSketch` 行为，**零** `getSketchDesign`
 *   RPC；**v2 草图行在任何模式都不得走 legacy 写**（见下方写门）。
 * - shadow/enforce：只在读面消费 `getSketchDesign`，用 shared
 *   `parseSketchDesignReadResultV2` 严格解析（未知 key/非法 ID/hash 一律 fail-closed）；
 *   `SketchDefinitionV2` 是唯一设计事实，摘要只做计数。
 * - **不写 v2**：本模块不构造 `SketchEditRequestV2`、不调用 `applySketchEdit`、不提供
 *   drag；v2 草图的 legacy `updateSketch`/`updateSketchConstraint` 写路径在**所有模式**
 *   以 `web-sketch-v2/legacy-write-blocked` 零写阻断。
 * - backend `sketch/not-v2`、`sketch/migration-required`、`sketch/format-unavailable`、
 *   `PARAMS_VERSION_UNSUPPORTED`、`sketch/invalid-design`、`sketch/not-authorized`、
 *   `sketch/internal` 原样作为稳定码透出；unavailable 信封携带恰一身份
 *   （canonical `sketchId` 或元素 id 寻址的 `sketchElementId`）；v2 设计不可用
 *   时**不得**回退 legacy 读面（legacy 分类由 W-16 classifier 按身份字段判定）。
 */

import {
  type RpcV2FieldErrorCode,
  RpcV2FieldError,
  type SketchDesignReadErrorCode,
  type SketchDesignReadResultV2,
  type SketchDesignV2Read,
  type SketchDiagnostic,
  parseSketchDesignReadResultV2,
} from '@luban-cad/shared';

// =============================================================================
// Flag
// =============================================================================

export type SketchV2Mode = 'off' | 'shadow' | 'enforce';

/** web sketch v2 读面稳定错误码（shared `rpc-v2/*` 与 backend 设计码原样保留）。 */
export type SketchV2ErrorCode =
  | RpcV2FieldErrorCode
  | SketchDesignReadErrorCode
  | 'web-sketch-v2/invalid-mode'
  | 'web-sketch-v2/legacy-write-blocked'
  | 'web-sketch-v2/design-read-failed';

/** Locale-neutral 稳定诊断（UI 以 code/path 呈现，message 只作诊断细节）。 */
export interface SketchV2Issue {
  readonly code: SketchV2ErrorCode;
  readonly path: string;
  readonly message: string;
}

export function formatSketchV2Issue(issue: SketchV2Issue): string {
  return `${issue.code} @ ${issue.path}`;
}

export interface SketchV2ModeResolution {
  /** 生效模式；非法值固定回落 off（fail-closed）。 */
  readonly mode: SketchV2Mode;
  /** 非法配置诊断；合法/缺省时 undefined。 */
  readonly issue?: SketchV2Issue;
}

/**
 * 解析显式 `raw` 值。**产品调用方不传参** → 固定 `enforce`；env 不再读取。
 * 显式参数仅供单元测试覆盖解析：
 * - 缺省（不传参/undefined）→ enforce（固定的产品路线）；
 * - 空串 → off（显式测试输入；无诊断）；
 * - `off|shadow|enforce`（trim + 大小写不敏感，同既有 VITE_RPC_V2_WRITE_MODE 口径）
 *   → 对应模式；
 * - 其它任何非空值 → off + `web-sketch-v2/invalid-mode`（可见诊断，绝不猜意图）。
 */
export function resolveSketchV2Mode(
  raw: string | undefined = 'enforce',
): SketchV2ModeResolution {
  const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (normalized === '') return { mode: 'off' };
  if (normalized === 'off' || normalized === 'shadow' || normalized === 'enforce')
    return { mode: normalized };
  return {
    mode: 'off',
    issue: {
      code: 'web-sketch-v2/invalid-mode',
      path: 'VITE_SKETCH_V2_MODE',
      message: `invalid VITE_SKETCH_V2_MODE value "${raw.trim()}"; sketch v2 is disabled`,
    },
  };
}

// =============================================================================
// Read-only design surface
// =============================================================================

/** 设计只读摘要（只计数；不复制/不重算几何，不把 solved 坐标当设计）。 */
export interface SketchV2DesignSummary {
  readonly sketchId: string;
  readonly paramsVersion: 2;
  readonly sketchRevision: number;
  readonly designHash: string;
  readonly journalSeq: number;
  readonly entityCount: number;
  readonly entitiesByKind: Readonly<Record<string, number>>;
  readonly vertexCount: number;
  readonly constraintCount: number;
  readonly constraintsByKind: Readonly<Record<string, number>>;
  readonly externalRefCount: number;
}

/** 读面暴露给 UI 的唯一只读投影（design 为 shared 解析结果，summary 为派生计数）。 */
export interface SketchV2DesignView {
  readonly design: SketchDesignV2Read;
  readonly summary: SketchV2DesignSummary;
  /**
   * V2-B01：该设计读面对应的活动草图身份（store.sketch.activeSketchId，草图
   * 元素 id；**不是** canonical design.sketchId）。仅用于显示层门（切换草图时
   * 防止旧设计短暂串显）；不参与身份寻址。
   */
  readonly activeSketchId?: string;
}

function countKinds(items: readonly { readonly kind: string }[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const item of items) counts[item.kind] = (counts[item.kind] ?? 0) + 1;
  return counts;
}

export function summarizeSketchDesignV2(read: SketchDesignV2Read): SketchV2DesignSummary {
  const definition = read.definition;
  return {
    sketchId: read.sketchId,
    paramsVersion: 2,
    sketchRevision: read.sketchRevision,
    designHash: read.designHash,
    journalSeq: read.journalSeq,
    entityCount: definition.entities.length,
    entitiesByKind: countKinds(definition.entities),
    vertexCount: definition.vertices.length,
    constraintCount: definition.constraints.length,
    constraintsByKind: countKinds(definition.constraints),
    externalRefCount: definition.externalRefs.length,
  };
}

export type SketchV2DesignReadOutcome =
  | {
    readonly kind: 'ready';
    readonly design: SketchDesignV2Read;
    readonly summary: SketchV2DesignSummary;
  }
  | {
    readonly kind: 'unavailable';
    /** backend 设计读面稳定码（不降级、不猜）。 */
    readonly code: SketchDesignReadErrorCode;
    /**
     * v1.90 additive（2026-12-10）：unavailable 信封的身份恰一。
     * 目标解析到 v2 设计身份时给出 canonical `lbid_` `sketchId`；按元素 id
     * 寻址（legacy 行/不存在/已删除草图）时给出 `sketchElementId`。二者不会
     * 同时出现；不得互相推导/伪造。
     */
    readonly sketchId?: string;
    readonly sketchElementId?: string;
    readonly diagnostics: readonly SketchDiagnostic[];
    readonly issue: SketchV2Issue;
  }
  | {
    /** 响应结构非法（shared 严格解析拒绝）；绝不当 legacy 设计消费。 */
    readonly kind: 'invalid';
    readonly issue: SketchV2Issue;
  };

/**
 * shared 严格解析的唯一 web 入口：`getSketchDesign` 结果必须先经过这里。
 * - v2 → ready（definition 已由 `parseSketchDefinitionV2` 复验）；
 * - unavailable → 原样保留 backend code；
 * - 结构非法 → shared `rpc-v2/*` 稳定码（unknown key/ID/hash/sketchId mismatch…）。
 */
export function parseSketchDesignReadV2(
  raw: unknown,
  path = 'sketchDesign',
): SketchV2DesignReadOutcome {
  let parsed: SketchDesignReadResultV2;
  try {
    parsed = parseSketchDesignReadResultV2(raw, path);
  } catch (error) {
    if (error instanceof RpcV2FieldError) {
      return {
        kind: 'invalid',
        issue: { code: error.code, path: error.path, message: error.message },
      };
    }
    throw error;
  }
  if (parsed.kind === 'unavailable') {
    return {
      kind: 'unavailable',
      code: parsed.code,
      ...(parsed.sketchId === undefined ? {} : { sketchId: parsed.sketchId }),
      ...(parsed.sketchElementId === undefined
        ? {}
        : { sketchElementId: parsed.sketchElementId }),
      diagnostics: parsed.diagnostics ?? [],
      issue: {
        code: parsed.code,
        path: `${path}.code`,
        message: `sketch design unavailable: ${parsed.code}`,
      },
    };
  }
  return {
    kind: 'ready',
    design: parsed,
    summary: summarizeSketchDesignV2(parsed),
  };
}

// =============================================================================
// Fail-closed legacy write gate (v2 sketches)
// =============================================================================

/** v2 草图 legacy 写路径的稳定阻断码（零 RPC 写入）。 */
export const SKETCH_V2_LEGACY_WRITE_BLOCKED_CODE = 'web-sketch-v2/legacy-write-blocked' as const;

export function sketchV2LegacyWriteBlockedIssue(sketchId: string): SketchV2Issue {
  return {
    code: SKETCH_V2_LEGACY_WRITE_BLOCKED_CODE,
    path: `sketch:${sketchId}`,
    message: 'sketch v2 is read-only in this build; legacy updateSketch writes are blocked',
  };
}

export interface SketchV2LegacyWriteGateInput {
  readonly mode: SketchV2Mode;
  readonly sketchId: string;
  /** `getSketch` v2 summary 字段（paramsVersion/sketchRevision/designHash/region v2）。 */
  readonly v2Summary: boolean;
  /** `getSketchDesign` 严格解析成功（summary 缺字段时仍能识别 v2 设计）。 */
  readonly designReady: boolean;
}

export type SketchV2LegacyWriteGate =
  | { readonly kind: 'legacy' }
  | { readonly kind: 'blocked'; readonly issue: SketchV2Issue };

/**
 * 唯一 legacy 草图写门：
 * - v2 识别（summary 或 design read）→ blocked 稳定码，**与 mode 无关**；
 * - 非 v2 草图 → legacy（v1 历史行为；off/shadow/enforce 均不误伤 v1）。
 */
export function evaluateSketchV2LegacyWriteGate(
  input: SketchV2LegacyWriteGateInput,
): SketchV2LegacyWriteGate {
  if (input.v2Summary || input.designReady)
    return { kind: 'blocked', issue: sketchV2LegacyWriteBlockedIssue(input.sketchId) };
  return { kind: 'legacy' };
}
