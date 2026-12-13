/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * S4b E1（AIRR-FT08-S4B-MIDLINE-TRANSFORM-2026-12-13 §4.1）：
 * 草图 v2 **Midline（中点线）v1-equivalent 纯规划器**。
 *
 * 状态（不得过度宣称）：
 * - Owner 2026-12-13 授权 E1（D-S4B-01 B / D-S4B-02）与产品接线/启用：
 *   这是 v1-equivalent 规划器，不是 Onshape 1:1 证据、不是 E2/E3、不是接口
 *   冻结；Stage-2 入口启用仅供运行产品 E2/E3。
 * - `Sketch.Midline` 已于 S4b Stage-2 从禁用集
 *   （`sketch-v2-disabled-commands.ts`）移除且 capability 为 `full`（scope
 *   note 保留 v1-equivalent/auto-weld 未复制 caveat）；提交只经
 *   `tools/sketch/sketch-midline-v2-logic.ts` 的 per-commit draftKey 接线，
 *   本规划器不直接触达 Ribbon/store/能力账本。
 *
 * v1 事实（`SketchCreateTool.ts:1026-1064`，AIRR §3.2）：
 * - 首击中点 M、次击端点 A，B = 2M − A；产出 line + 可见 point + midpoint
 *   约束（v1 refs `[idMid, idLine]`）。
 * - 构造模式只作用于曲线；point 保持 normal。
 *
 * 边界（硬约束）：
 * - 纯函数：零 RPC、零 store、零 undo、不铸造持久 ID；`draftKey` 只是批次内
 *   关联名，持久身份/`idMap` 由服务端给出。
 * - 固定 3 个有序 op：`createEntity` line → `createEntity` point →
 *   `createConstraint` midpoint。不拆批、不回落 v1、无 relation/symmetric/
 *   隐藏点/额外自动约束。
 * - midpoint binding 固定采用既有 v2 约束工具形态（point vertex
 *   `role:'point'` + line entity `role:'curve'`，见
 *   `sketch-elementary-constraint-v2-logic.ts:600-613`）；不提供第二套形态。
 * - 失败 = 稳定 `web-sketch-v2-edit/midline-*` 码 + `zeroWrite: true`，且不
 *   返回 plan（调用方无法提交，零写）。失败结果同时提供 S4a planner 同形的
 *   嵌套 `issue` 与顶层 `code`/`path`/`error`。
 */

import type { SketchPoint2 } from '@luban-cad/shared';
import type { SketchEditBindingInputV2 } from './sketch-v2-editor.js';
import type { SketchV2EditPlan, SketchV2EditPlanStep } from './sketch-v2-edit-plan.js';

// =============================================================================
// Stable codes (AIRR §4.1)
// =============================================================================

/**
 * Midline 规划器稳定失败码（`web-sketch-v2-edit/*` 命名空间）：
 * - `midline-unsupported`：缺失/重复输入、非有限输入、非法 construction 标记；
 * - `midline-degenerate`：`|end-start| < 1e-12`、零长、计算溢出；
 * - `midline-invalid-draft-key`：空白/超 200/纯数字/重复 draftKey。
 */
export type SketchV2MidlineIssueCode =
  | 'web-sketch-v2-edit/midline-unsupported'
  | 'web-sketch-v2-edit/midline-degenerate'
  | 'web-sketch-v2-edit/midline-invalid-draft-key';

/** 同一稳定 code 下的机器可读细分（诊断/测试用，不替代枚举）。 */
export type SketchV2MidlineIssueReason =
  | 'missing-input'
  | 'duplicate-input'
  | 'non-finite-input'
  | 'invalid-construction-flag'
  | 'zero-length'
  | 'non-finite-result'
  | 'invalid-draft-key'
  | 'duplicate-draft-key';

export interface SketchV2MidlineIssue {
  readonly code: SketchV2MidlineIssueCode;
  /** 稳定定位（`input` / `mid.u` / `end` / `construction` / `draftKeys.*`）。 */
  readonly path: string;
  readonly message: string;
  readonly reason: SketchV2MidlineIssueReason;
}

// =============================================================================
// Input / plan DTOs
// =============================================================================

/** 草图局部坐标（mm）；输入采用 AIRR §4.1 的 `{u,v}` 字段名。 */
export interface SketchV2MidlinePointInput {
  readonly u: number;
  readonly v: number;
}

/** 可选 draftKey 覆盖；缺省见 `SKETCH_V2_MIDLINE_DRAFT_KEYS`（AIRR 固定值）。 */
export interface SketchV2MidlineDraftKeys {
  /** 新建 line。缺省 `v2midline:line`。 */
  readonly line?: string;
  /** 新建可见 point。缺省 `v2midline:mid`。 */
  readonly mid?: string;
  /** midpoint 约束。缺省 `v2midline:midpoint`。 */
  readonly midpoint?: string;
}

/** 已解析（补齐缺省）的 draftKey；批次内唯一，非持久身份。 */
export interface SketchV2MidlineResolvedDraftKeys {
  readonly line: string;
  readonly mid: string;
  readonly midpoint: string;
}

/**
 * AIRR §4.1 固定 draftKey（保证请求 JSON 确定性）。本规划器只铸造批次内
 * draftKey；持久 entity/vertex/constraint ID 全部由服务端 `idMap` 给出。
 */
export const SKETCH_V2_MIDLINE_DRAFT_KEYS: SketchV2MidlineResolvedDraftKeys = Object.freeze({
  line: 'v2midline:line',
  mid: 'v2midline:mid',
  midpoint: 'v2midline:midpoint',
});

export interface SketchV2MidlineInput {
  /** 首击中点 M（草图局部 mm）。 */
  readonly mid: SketchV2MidlinePointInput;
  /** 次击端点 A（草图局部 mm）；线起点 B = 2M − A。 */
  readonly end: SketchV2MidlinePointInput;
  /** 曲线构造模式；缺省 false。point 恒为 normal（v1 构造模式不作用于 point）。 */
  readonly construction?: boolean;
  /** 可选 draftKey 覆盖；缺省为 AIRR 固定值。 */
  readonly draftKeys?: SketchV2MidlineDraftKeys;
}

/** 成功计划：通用 `SketchV2EditPlan`（固定 3 个有序步骤）+ 输入回显。 */
export interface SketchV2MidlinePlan extends SketchV2EditPlan {
  readonly mid: SketchPoint2;
  readonly end: SketchPoint2;
  readonly start: SketchPoint2;
  readonly construction: boolean;
  readonly draftKeys: SketchV2MidlineResolvedDraftKeys;
}

export interface SketchV2MidlinePlanFailure {
  readonly ok: false;
  /**
   * 稳定失败码（顶层字段，供 S4b 调用面直接消费）；与嵌套 `issue.code`
   * 恒一致。
   */
  readonly code: SketchV2MidlineIssueCode;
  readonly path: string;
  /** 人类可读信息；与 `issue.message` 恒一致。 */
  readonly error: string;
  readonly reason: SketchV2MidlineIssueReason;
  /** 恒定 true：本地规划失败，调用方不得发送任何写请求。 */
  readonly zeroWrite: true;
  /** S4a planner 同形嵌套 issue（字段值与顶层一致）。 */
  readonly issue: SketchV2MidlineIssue;
}

export type SketchV2MidlinePlanResult =
  | { readonly ok: true; readonly plan: SketchV2MidlinePlan }
  | SketchV2MidlinePlanFailure;

// =============================================================================
// Constants / validation helpers
// =============================================================================

/**
 * AIRR §4.1：`|end-start| < 1e-12` 视为零长/退化（草图局部 mm）。这是本
 * v1-equivalent 切片的明确数值口径，不替换 shared profile tolerance。
 */
const MIDLINE_MIN_LINE_LENGTH = 1e-12;

/**
 * shared `parseOpaqueKey`（v2-fields `parseNonEmptyText` 缺省 maxLength）：
 * draftKey/opId 最长 200 字符。规划阶段同口径预检，避免返回 ok 后 `build()`
 * 才拒绝（与 S4a Offset/Slot 一致）。
 */
const OPAQUE_KEY_MAX_LENGTH = 200;

function fail(
  code: SketchV2MidlineIssueCode,
  path: string,
  error: string,
  reason: SketchV2MidlineIssueReason,
): SketchV2MidlinePlanFailure {
  const issue: SketchV2MidlineIssue = { code, path, message: error, reason };
  return { ok: false, code, path, error, reason, zeroWrite: true, issue };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

type PointReadResult =
  | { readonly ok: true; readonly point: SketchPoint2 }
  | { readonly ok: false; readonly failure: SketchV2MidlinePlanFailure };

/** 缺失/非对象/字段缺失 → unsupported；字段存在但非有限 → unsupported。 */
function readPoint(value: unknown, path: string): PointReadResult {
  if (!isRecord(value)) {
    return {
      ok: false,
      failure: fail(
        'web-sketch-v2-edit/midline-unsupported',
        path,
        `${path} must be a {u,v} point`,
        'missing-input',
      ),
    };
  }
  const components = ['u', 'v'] as const;
  for (const component of components) {
    if (!(component in value)) {
      return {
        ok: false,
        failure: fail(
          'web-sketch-v2-edit/midline-unsupported',
          `${path}.${component}`,
          `${path}.${component} is required`,
          'missing-input',
        ),
      };
    }
    const raw = value[component];
    if (typeof raw !== 'number') {
      return {
        ok: false,
        failure: fail(
          'web-sketch-v2-edit/midline-unsupported',
          `${path}.${component}`,
          `${path}.${component} must be a number`,
          'missing-input',
        ),
      };
    }
    if (!Number.isFinite(raw)) {
      return {
        ok: false,
        failure: fail(
          'web-sketch-v2-edit/midline-unsupported',
          `${path}.${component}`,
          `${path}.${component} must be finite`,
          'non-finite-input',
        ),
      };
    }
  }
  return { ok: true, point: { x: value.u as number, y: value.v as number } };
}

/** shared `parseOpaqueKey` 同口径：trimmed 非空、≤200、非纯数字。 */
function isValidDraftKey(value: unknown): value is string {
  return typeof value === 'string'
    && value.length > 0
    && value.length <= OPAQUE_KEY_MAX_LENGTH
    && value.trim() === value
    && !/^-?\d+$/.test(value);
}

type DraftKeyResult =
  | { readonly ok: true; readonly keys: SketchV2MidlineResolvedDraftKeys }
  | { readonly ok: false; readonly failure: SketchV2MidlinePlanFailure };

function resolveDraftKeys(
  draftKeys: SketchV2MidlineDraftKeys | undefined,
): DraftKeyResult {
  if (draftKeys !== undefined && !isRecord(draftKeys)) {
    return {
      ok: false,
      failure: fail(
        'web-sketch-v2-edit/midline-invalid-draft-key',
        'draftKeys',
        'draftKeys must be an object with optional line/mid/midpoint strings',
        'invalid-draft-key',
      ),
    };
  }
  const overrides: Record<string, unknown> = isRecord(draftKeys) ? draftKeys : {};
  const candidates: readonly (readonly [keyof SketchV2MidlineResolvedDraftKeys, unknown])[] = [
    ['line', overrides.line === undefined ? SKETCH_V2_MIDLINE_DRAFT_KEYS.line : overrides.line],
    ['mid', overrides.mid === undefined ? SKETCH_V2_MIDLINE_DRAFT_KEYS.mid : overrides.mid],
    [
      'midpoint',
      overrides.midpoint === undefined
        ? SKETCH_V2_MIDLINE_DRAFT_KEYS.midpoint
        : overrides.midpoint,
    ],
  ];
  let line: string | undefined;
  let mid: string | undefined;
  let midpoint: string | undefined;
  for (const [field, key] of candidates) {
    if (!isValidDraftKey(key)) {
      return {
        ok: false,
        failure: fail(
          'web-sketch-v2-edit/midline-invalid-draft-key',
          `draftKeys.${field}`,
          `draftKeys.${field} must be a trimmed non-empty non-numeric string of at most ${OPAQUE_KEY_MAX_LENGTH} characters`,
          'invalid-draft-key',
        ),
      };
    }
    if (field === 'line') line = key;
    else if (field === 'mid') mid = key;
    else midpoint = key;
  }
  if (line === undefined || mid === undefined || midpoint === undefined) {
    // 不可达：上面的候选表恰好覆盖三个字段；保留 fail-closed 而非断言。
    return {
      ok: false,
      failure: fail(
        'web-sketch-v2-edit/midline-invalid-draft-key',
        'draftKeys',
        'midline draftKey resolution is incomplete',
        'invalid-draft-key',
      ),
    };
  }
  if (new Set([line, mid, midpoint]).size !== 3) {
    return {
      ok: false,
      failure: fail(
        'web-sketch-v2-edit/midline-invalid-draft-key',
        'draftKeys',
        'midline draftKeys must be distinct within the batch',
        'duplicate-draft-key',
      ),
    };
  }
  return { ok: true, keys: { line, mid, midpoint } };
}

// =============================================================================
// Planner (pure; zero RPC / store / undo)
// =============================================================================

/**
 * 规划 v1-equivalent Midline：`createEntity` line → `createEntity` point →
 * `createConstraint` midpoint（固定顺序；一次提交 = 一个批次 = 一次 undo）。
 *
 * 几何：`start = 2*mid - end`，line 为 `start→end`，point 在 `mid`。line 的
 * `entityClass` 由 `construction` 决定；point 恒为 `normal`。midpoint 绑定固定
 * 为 `draftVertex(mid,'point') role:'point'` + `draftEntity(line) role:'curve'`。
 *
 * 本函数不铸造持久 ID、不发 RPC、不改 store；失败返回稳定码 + `zeroWrite`，
 * 不返回 plan。
 */
export function planSketchV2Midline(
  input: SketchV2MidlineInput,
): SketchV2MidlinePlanResult {
  if (!isRecord(input)) {
    return fail(
      'web-sketch-v2-edit/midline-unsupported',
      'input',
      'midline input must be an object with mid and end points',
      'missing-input',
    );
  }

  const midRead = readPoint(input.mid, 'mid');
  if (!midRead.ok) return midRead.failure;
  const endRead = readPoint(input.end, 'end');
  if (!endRead.ok) return endRead.failure;
  const mid = midRead.point;
  const end = endRead.point;

  if (input.construction !== undefined && typeof input.construction !== 'boolean') {
    return fail(
      'web-sketch-v2-edit/midline-unsupported',
      'construction',
      'construction must be a boolean when present',
      'invalid-construction-flag',
    );
  }
  const construction = input.construction === true;

  // 完全相同的 mid/end 归入 unsupported（AIRR §4.1 的“重复输入”）；近似但
  // 仍可区分的浮点值由下方 1e-12 零长检查归入 degenerate。
  if (mid.x === end.x && mid.y === end.y) {
    return fail(
      'web-sketch-v2-edit/midline-unsupported',
      'end',
      'midline requires distinct midpoint and endpoint inputs',
      'duplicate-input',
    );
  }

  const draft = resolveDraftKeys(input.draftKeys);
  if (!draft.ok) return draft.failure;
  const draftKeys = draft.keys;

  const start: SketchPoint2 = {
    x: 2 * mid.x - end.x,
    y: 2 * mid.y - end.y,
  };
  if (!Number.isFinite(start.x) || !Number.isFinite(start.y)) {
    return fail(
      'web-sketch-v2-edit/midline-degenerate',
      'geometry',
      'midline start point overflows to a non-finite coordinate',
      'non-finite-result',
    );
  }
  const length = Math.hypot(end.x - start.x, end.y - start.y);
  if (!Number.isFinite(length)) {
    return fail(
      'web-sketch-v2-edit/midline-degenerate',
      'geometry',
      'midline length is not finite',
      'non-finite-result',
    );
  }
  if (!(length >= MIDLINE_MIN_LINE_LENGTH)) {
    return fail(
      'web-sketch-v2-edit/midline-degenerate',
      'geometry',
      `midline endpoints must be at least ${MIDLINE_MIN_LINE_LENGTH} mm apart`,
      'zero-length',
    );
  }

  const pointVertexRole = 'point' as const;
  const bindings: readonly SketchEditBindingInputV2[] = [
    {
      ref: { kind: 'draftVertex', draftKey: draftKeys.mid, role: pointVertexRole },
      role: 'point',
    },
    {
      ref: { kind: 'draftEntity', draftKey: draftKeys.line },
      role: 'curve',
    },
  ];

  const steps: readonly SketchV2EditPlanStep[] = [
    {
      kind: 'createEntity',
      draftKey: draftKeys.line,
      entityClass: construction ? 'construction' : 'normal',
      geometry: { kind: 'line', start, end },
    },
    {
      kind: 'createEntity',
      draftKey: draftKeys.mid,
      entityClass: 'normal',
      geometry: { kind: 'point', position: mid },
    },
    {
      kind: 'createConstraint',
      draftKey: draftKeys.midpoint,
      constraintKind: 'midpoint',
      bindings,
    },
  ];

  return {
    ok: true,
    plan: {
      steps,
      mid,
      end,
      start,
      construction,
      draftKeys,
    },
  };
}
