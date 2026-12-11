/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * v2 尺寸表达式 Web 接线（Phase A，默认 off；`VITE_SKETCH_V2_DIMENSION_EXPRESSIONS`）。
 *
 * 边界（硬约束）：
 * - **不新增第二套门控/求值器**：表达式只在本开关=enforce 且既有 v2 写门
 *   （`VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off`）已放行时
 *   可达；客户端预校验直接复用 shared `evaluateSketchDimensionExpression`
 *   （同一 strict parser/域门/变量表展开），本模块只负责构造
 *   `PersistedExpression` metadata 与稳定错误路径。
 * - **不自造哈希**：`sourceHash` 一律走 shared `sourceHashOf`（与 strict
 *   parser/后端校验同一实现）。
 * - **不静默重解释旧文本**：新表达式固定 `parserVersion: 1`（设计第一阶段）；
 *   编辑既有表达式时沿用其 `parserVersion`（1 或 2），只重建 sourceHash。
 * - **default off**：缺省/非法值回落 off 并给稳定诊断；off 时本模块不被任何
 *   现有 UI 路径调用，既有载荷逐字不变。
 * - 纯函数：无 RPC/无 store/无 IO；失败带稳定 code/path，绝不返回值/0 回退。
 */
import {
  MAX_EXPRESSION_LENGTH,
  SKETCH_DIMENSION_EXPRESSION_SPECS,
  evaluateSketchDimensionExpression,
  sourceHashOf,
  type DimensionSubfamily,
  type PersistedExpression,
  type Quantity,
  type SketchDimensionExpressionErrorCode,
  type VariableDto,
} from '@luban-cad/shared';
import type { SketchV2EditFailureOutcome } from './sketch-v2-editor.js';

// =============================================================================
// Flag (VITE_SKETCH_V2_DIMENSION_EXPRESSIONS)
// =============================================================================

export type SketchV2DimensionExpressionMode = 'off' | 'enforce';

/** 本切片新增的 web 稳定码（不扩 shared/RPC 错误 union）。 */
export const SKETCH_V2_DIMENSION_EXPRESSION_INVALID_MODE =
  'web-sketch-dimension-expression/invalid-mode';

export interface SketchV2DimensionExpressionIssue {
  readonly code: typeof SKETCH_V2_DIMENSION_EXPRESSION_INVALID_MODE;
  readonly path: 'VITE_SKETCH_V2_DIMENSION_EXPRESSIONS';
  readonly message: string;
}

export interface SketchV2DimensionExpressionModeResolution {
  /** 生效模式；缺省/非法固定回落 off（fail-closed）。 */
  readonly mode: SketchV2DimensionExpressionMode;
  /** 非法配置诊断；合法/缺省时 undefined。 */
  readonly issue?: SketchV2DimensionExpressionIssue;
}

/**
 * 解析 `VITE_SKETCH_V2_DIMENSION_EXPRESSIONS`：
 * - 缺省/空串 → off（构建缺省即产品缺省）；
 * - `off|enforce`（trim + 大小写不敏感，同既有 VITE_* 口径）→ 对应模式；
 * - 其它任何非空值 → off + 稳定诊断（绝不猜意图）。
 */
export function resolveSketchV2DimensionExpressionMode(
  raw: string | undefined = import.meta.env.VITE_SKETCH_V2_DIMENSION_EXPRESSIONS,
): SketchV2DimensionExpressionModeResolution {
  const normalized = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  if (normalized === '') return { mode: 'off' };
  if (normalized === 'off' || normalized === 'enforce') return { mode: normalized };
  return {
    mode: 'off',
    issue: {
      code: SKETCH_V2_DIMENSION_EXPRESSION_INVALID_MODE,
      path: 'VITE_SKETCH_V2_DIMENSION_EXPRESSIONS',
      message: `invalid VITE_SKETCH_V2_DIMENSION_EXPRESSIONS value "${raw.trim()}"; dimension expressions stay off`,
    },
  };
}

export function formatSketchV2DimensionExpressionIssue(
  issue: SketchV2DimensionExpressionIssue,
): string {
  return `${issue.code} @ ${issue.path}`;
}

/** 设计第一阶段新写表达式固定的 reader 版本（unit-aware 预留 2，不静默升级）。 */
export const SKETCH_V2_DIMENSION_EXPRESSION_PARSER_VERSION = 1 as const;

// =============================================================================
// PersistedExpression construction + shared pre-validation
// =============================================================================

export interface SketchV2DimensionExpressionInput {
  readonly subfamily: DimensionSubfamily;
  readonly text: string;
  readonly variables?: readonly VariableDto[];
  /**
   * 仅编辑既有表达式时传入其持久 parserVersion（不静默重解释旧文本）；
   * 缺省 = 新写固定 1。
   */
  readonly parserVersion?: 1 | 2;
}

export interface SketchV2DimensionExpressionFailure {
  readonly ok: false;
  /** shared `SketchDimensionExpressionErrorCode`（稳定判别）。 */
  readonly code: SketchDimensionExpressionErrorCode;
  /** 稳定设计路径（`expression.text` / `variables.#name` / `expression.value`…）。 */
  readonly path: string;
  /** shared 原文（调试/后端错误面；UI 不直出，按 code/path 本地化）。 */
  readonly message: string;
  readonly variable?: string;
  readonly position?: number;
  /** 底层 params/v1/v2 求值器 code（稳定）。 */
  readonly expressionCode?: string;
}

export interface SketchV2DimensionExpressionSuccess {
  readonly ok: true;
  /** 可直接提交的持久形态（text/parserVersion/sourceHash/expectedDimension/defaultUnit）。 */
  readonly expression: PersistedExpression;
  /** 求值快照（canonical mm/rad/unitless；后端权威覆盖）。 */
  readonly nominal: Quantity;
  readonly dependsOn: readonly string[];
}

export type SketchV2DimensionExpressionResult =
  | SketchV2DimensionExpressionSuccess
  | SketchV2DimensionExpressionFailure;

function failurePath(
  code: SketchDimensionExpressionErrorCode,
  variable: string | undefined,
): string {
  switch (code) {
    case 'expression/unsupportedSubfamily':
      return 'expression.subfamily';
    case 'expression/sourceHashMismatch':
      return 'expression.sourceHash';
    case 'expression/invalidUnit':
    case 'expression/dimensionMismatch':
      return 'expression.unit';
    case 'expression/unsupportedType':
      return 'expression.type';
    case 'expression/invalidMetadata':
      return 'expression.metadata';
    case 'expression/valueOutOfRange':
      return 'expression.value';
    case 'expression/variableTypeMismatch':
      return variable === undefined ? 'expression.variables' : `variables.#${variable}`;
    case 'expression/unknownVariable':
      return variable === undefined ? 'expression.text' : `expression.variables.#${variable}`;
    case 'expression/empty':
    case 'expression/lengthLimit':
    case 'expression/syntax':
    case 'expression/cycle':
    case 'expression/duplicateName':
    case 'expression/invalidName':
    case 'expression/nonFinite':
    case 'expression/divisionByZero':
    default:
      return 'expression.text';
  }
}

function toSharedVariable(variable: VariableDto): {
  readonly name: string;
  readonly expression: string;
  readonly type?: VariableDto['type'];
} {
  return {
    name: variable.name,
    expression: variable.expression,
    ...(variable.type === undefined ? {} : { type: variable.type }),
  };
}

/**
 * 表达式输入 → `PersistedExpression` + shared 求值快照（客户端预校验唯一入口）。
 *
 * - 先 trim；metadata 精确使用 shared `SKETCH_DIMENSION_EXPRESSION_SPECS`
 *   的 `expectedDimension`/`defaultUnit`（不静默回退字段单位）；
 * - `sourceHash = sourceHashOf(text)`（与 strict parser 同一实现）；
 * - 变量表原样交给 shared helper（含 `type`，`any` 永不被数值化）；
 * - 失败返回稳定的 `expression/*` code + 设计路径；任何失败不产生值。
 */
export function evaluateSketchV2DimensionExpressionInput(
  input: SketchV2DimensionExpressionInput,
): SketchV2DimensionExpressionResult {
  const spec = SKETCH_DIMENSION_EXPRESSION_SPECS[input.subfamily];
  if (spec === undefined) {
    return {
      ok: false,
      code: 'expression/unsupportedSubfamily',
      path: failurePath('expression/unsupportedSubfamily', undefined),
      message: `unknown dimension subfamily ${String(input.subfamily)}`,
    };
  }
  const text = input.text.trim();
  // 长度上限先于 metadata/哈希（与 shared `MAX_EXPRESSION_LENGTH` 同值；
  // 超限不裁剪、不求值）。
  if (text.length > MAX_EXPRESSION_LENGTH) {
    return {
      ok: false,
      code: 'expression/lengthLimit',
      path: failurePath('expression/lengthLimit', undefined),
      message: `Expression exceeds ${MAX_EXPRESSION_LENGTH} characters`,
      expressionCode: 'lengthLimit',
    };
  }
  const parserVersion = input.parserVersion === 2 ? 2 : SKETCH_V2_DIMENSION_EXPRESSION_PARSER_VERSION;
  const expression: PersistedExpression = {
    text,
    parserVersion,
    sourceHash: sourceHashOf(text),
    expectedDimension: spec.expectedDimension,
    defaultUnit: spec.defaultUnit,
  };
  const evaluated = evaluateSketchDimensionExpression({
    subfamily: input.subfamily,
    expression,
    variables: (input.variables ?? []).map(toSharedVariable),
  });
  if (evaluated.ok === false) {
    // shared 的 unknownVariable 归因在 detail.name（`variable` 字段只覆盖
    // 类型门/变量链归因）；两者任一在场都映射到稳定 path。
    const detailName = typeof evaluated.detail?.name === 'string'
      ? evaluated.detail.name
      : undefined;
    const variable = evaluated.variable ?? detailName;
    return {
      ok: false,
      code: evaluated.code,
      path: failurePath(evaluated.code, variable),
      message: evaluated.message,
      ...(variable === undefined ? {} : { variable }),
      ...(evaluated.position === undefined ? {} : { position: evaluated.position }),
      ...(evaluated.expressionCode === undefined
        ? {}
        : { expressionCode: evaluated.expressionCode }),
    };
  }
  return {
    ok: true,
    expression,
    nominal: evaluated.nominal,
    dependsOn: evaluated.dependsOn,
  };
}

// =============================================================================
// Display (expression bubble)
// =============================================================================

/**
 * 尺寸表达式气泡文本：`(<text>) mm|deg`；ratio（unitless）不显示单位
 * （设计 §3.7.1；与 v1 live `({expr}) mm` 同构）。
 */
export function formatSketchV2DimensionExpressionBubble(
  subfamily: DimensionSubfamily,
  expression: PersistedExpression,
): string | undefined {
  const text = expression.text.trim();
  if (text === '') return undefined;
  const spec = SKETCH_DIMENSION_EXPRESSION_SPECS[subfamily];
  const unit = spec === undefined || spec.defaultUnit === 'unitless'
    ? ''
    : ` ${spec.defaultUnit}`;
  return `(${text})${unit}`;
}

// =============================================================================
// Backend expression failure (stable code/path)
// =============================================================================

export interface SketchV2DimensionExpressionBackendFailure {
  /** 诊断（或顶层 outcome）稳定 code。 */
  readonly code: string;
  readonly path: string;
  /** 后端稳定 reason（`details.kind` 优先，兼容 `details.reason`）。 */
  readonly reason?: string;
  /** 底层 shared 求值器 code（`details.expressionCode`）。 */
  readonly expressionCode?: string;
  /** 稳定展示文本：`code @ path (reason/expressionCode)`。 */
  readonly detail: string;
}

function recordOf(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function stringField(record: Record<string, unknown> | undefined, key: string): string | undefined {
  const value = record?.[key];
  return typeof value === 'string' && value !== '' ? value : undefined;
}

function isExpressionReason(reason: string | undefined): boolean {
  return reason !== undefined
    && (reason.startsWith('expression')
      || reason === 'variableTableInvalid'
      || reason === 'v2DesignUnreadable');
}

/**
 * 后端 `applySketchEdit` 失败 → 表达式稳定 code/path/reason。
 *
 * 优先表达式相关诊断（`sketch/invalid-dimension` + `details.kind/reason`
 * `expression*` / `variableTableInvalid` / `v2DesignUnreadable`），否则取首个
 * `sketch/invalid-dimension`，再否则取首个诊断；无诊断时回落到顶层
 * `outcome.code`/`outcome.path`。绝不隐藏失败（无值/无假成功）。
 */
export function sketchV2DimensionExpressionBackendFailure(
  outcome: SketchV2EditFailureOutcome,
): SketchV2DimensionExpressionBackendFailure {
  const diagnostics = outcome.diagnostics ?? [];
  const classified = diagnostics.map((diagnostic) => {
    const details = recordOf(diagnostic.details);
    const reason = stringField(details, 'kind') ?? stringField(details, 'reason');
    return {
      diagnostic,
      details,
      reason,
      expressionCode: stringField(details, 'expressionCode'),
    };
  });
  const selected = classified.find((entry) => isExpressionReason(entry.reason))
    ?? classified.find((entry) => entry.diagnostic.code === 'sketch/invalid-dimension')
    ?? classified[0];
  const code = selected?.diagnostic.code ?? outcome.code;
  const path = selected?.diagnostic.path ?? outcome.path ?? 'applySketchEdit';
  const reason = selected?.reason;
  const expressionCode = selected?.expressionCode;
  const suffix = [reason, expressionCode].filter(
    (part): part is string => part !== undefined && part !== '',
  ).join('/');
  return {
    code,
    path,
    ...(reason === undefined ? {} : { reason }),
    ...(expressionCode === undefined ? {} : { expressionCode }),
    detail: `${code} @ ${path}${suffix === '' ? '' : ` (${suffix})`}`,
  };
}

/** 后端表达式失败 → zh/en 本地化文案（稳定 code/path 通过 {{detail}} 可见）。 */
export function sketchV2DimensionExpressionBackendFailureText(
  t: (key: string, options?: Record<string, unknown>) => string,
  failure: SketchV2DimensionExpressionBackendFailure,
): string {
  return t('partStudio.sketch.dimension.v2.expression.backendRejected', {
    detail: failure.detail,
  });
}

/** 客户端预校验失败 → zh/en 本地化文案（稳定 code/path 可见；不直出 shared 中文）。 */
export function sketchV2DimensionExpressionErrorText(
  t: (key: string, options?: Record<string, unknown>) => string,
  failure: SketchV2DimensionExpressionFailure,
): string {
  return t('partStudio.sketch.dimension.v2.expression.invalid', {
    code: failure.code,
    path: failure.path,
  });
}
