/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * 既有特征数值字段 ↔ 新增 shared 建模契约的**加法式**适配层（Task B-07b）。
 *
 * 本模块不改动 `feature-expression-field.ts` / `ExpressionNumberField.tsx` /
 * `sketch-dimension-expression.ts` 的任何现有行为，也不接入 RPC/后端；它只把
 * 既有字段状态（`ExpressionFieldKind` + 文本 + `VariableDto[]` +
 * `FeatureFormField` 元数据）映射为 shared `FieldSpec` / `ParamValue`，并复用
 * shared 求值器返回**结构化**结果。纯函数、确定性、无 I/O。
 *
 * 硬性质（AG1-CONTRACT-HARDENING CH-P1/CH-P2）：
 * - **Any 只读**：`VariableDto.type:"any"` 规范化为 `any-readonly`，永不参与
 *   数值求值；直接或经变量依赖链引用 Any 都返回 `unsupportedType` /
 *   `detail.kind:"anyNotNumeric"`，绝不按 number 解释、绝不用 0 兜底。
 * - **v1/v2 不互相重解释**：缺失 `parserVersion` 按 legacy v1 读取
 *   （CH-P2-03），v1 纯算术不认单位后缀/`%`/函数；只有显式
 *   `parserVersion:2` 才走单位感知 v2。持久 `text` 不改写。
 * - **量纲默认**：length/signedLength = mm，angleDeg/angleRadFromDeg = deg，
 *   number = unitless；显式单位必须与字段量纲一致，否则结构化失败。
 *   `angleRadFromDeg` 的输入文本是**度**，legacy 结果仍是契约弧度。
 * - **失败显式**：所有失败带 `code` + 结构化 detail，结果不携带 `value`；
 *   合法 0 值仍可返回 0，但错误绝不映射成 0。
 * - **legacy 兼容**：`fromSharedEvalResult` 产出与
 *   `FeatureExpressionFieldResult` 同形的结果（成功 `{ok:true,value,expression?}`，
 *   失败 `{ok:false,error}`），现有宿主可原样消费。
 *
 * 变量可见性（legacy 适配约定）：`VariableDto[]` 没有 `historyPosition`；适配层
 * 用数组下标作为确定性位置，显式传入 `historyPosition` 时只保留
 * `index <= historyPosition` 的行。缺省全部可见，并保留既有变量表的前向引用/
 * 循环检测语义（表级求值仍走 shared `evaluateVariableTable`）。
 */
import {
  ANGLE_DIMENSION,
  DIMENSIONLESS,
  LENGTH_DIMENSION,
  collectParamVariableReferences,
  convertQuantity,
  createQuantity,
  dimensionEquals,
  dimensionLabel,
  evaluateParamValue,
  evaluatePersistedExpressionV2,
  evaluateVariableTable,
  fromParamsQuantity,
  getUnitInfo,
  makeEvalFailure,
  normalizeUnitSymbol,
  normalizeVariableType,
  validateFieldSpecs,
  validateParamValue,
  validatePersistedExpression,
  validateQuantity,
  type Dimension,
  type EvalResult,
  type ExpressionErrorCode,
  type ExpressionErrorDetail,
  type ExpressionFailure,
  type FeatureFormField,
  type FieldSpec,
  type InputKind,
  type ParamError,
  type ParamErrorCode,
  type ParamErrorDetail,
  type ParamEvalFailure,
  type ParamEvalResult,
  type ParamFailure,
  type ParamResult,
  type ParamValue,
  type ParamVariableType,
  type PersistedExpression,
  type Quantity,
  type Unit,
  type V2VariableBinding,
  type ValueKind,
  type VariableDto,
} from '@luban-cad/shared';
import type {
  ExpressionFieldKind,
  FeatureExpressionFieldError,
  FeatureExpressionFieldResult,
} from './feature-expression-field.js';
import { isNumericDimensionText } from './sketch-dimension-expression.js';

// =============================================================================
// Public types
// =============================================================================

/**
 * 适配层支持的字段量纲类别：既有 `ExpressionFieldKind` 加一个无量纲
 * `"number"`（对应 shared `FieldSpec.valueKind:"number"` / FeatureFormField
 * `kind:"number"` 的纯数值字段）。既有字段行为不变。
 */
export type ModelingFieldKind = ExpressionFieldKind | 'number';

/** `toSharedFieldSpec` 输入：既有字段量纲 + 可选 FeatureFormField 元数据。 */
export interface SharedFieldSpecInput {
  kind: ModelingFieldKind;
  /** 既有 `FeatureFormField` 元数据（name/label/kind/readOnly）。 */
  field?: Pick<FeatureFormField, 'name' | 'label' | 'kind' | 'readOnly'>;
  /** 无 FeatureFormField 时的显式字段名（name 文法同 shared）。 */
  name?: string;
  /** 无 FeatureFormField 时的显式标签。 */
  label?: string;
  /** 显式书写单位；缺省 length=mm、angle=deg、number=unitless。 */
  unit?: Unit;
  /** 可选下界（字段单位下的裸数值；映射为 Quantity）。 */
  min?: number;
  /** 可选上界（字段单位下的裸数值；映射为 Quantity）。 */
  max?: number;
}

/** 既有字段值 → shared `ParamValue` / 求值输入。 */
export interface ModelingFieldValueInput {
  kind: ModelingFieldKind;
  /** 当前输入文本（纯数字或表达式原文）。 */
  text: string;
  /** 既有 Part Studio 变量表（`VariableDto`，legacy 整表形态）。 */
  variables?: readonly VariableDto[];
  /**
   * 持久表达式 reader 版本。缺省/`1` = legacy v1 纯算术；
   * `2` = 单位感知 v2。缺失绝不静默升级为 v2（CH-P2-03）。
   */
  parserVersion?: 1 | 2;
  /** 显式书写单位；缺省 length=mm、angle=deg、number=unitless。 */
  unit?: Unit;
  /**
   * legacy 变量表可见性截断（按 `VariableDto[]` 下标）：
   * 只保留 `index <= historyPosition` 的行；缺省全部可见。
   */
  historyPosition?: number;
  /** 确定性 revision（写入 shared EvalResult；缺省由 shared 生成 digest）。 */
  revision?: string;
}

/** shared 求值结果（`evaluatePersistedExpressionV2` 或 `evaluateParamValue`）。 */
export type SharedFieldEvalResult = EvalResult | ParamEvalResult;

/** `fromSharedEvalResult` 选项（legacy 投影）。 */
export interface FromSharedEvalResultOptions {
  /** 输入为表达式时回显的 trim 后原文（legacy 成功结果同形）。 */
  expression?: string;
  /** 既有字段域校验（角度类收到**度**；同 `evaluateFeatureNumberField`）。 */
  validate?: (value: number) => boolean;
}

// =============================================================================
// Field-kind helpers
// =============================================================================

function valueKindFor(kind: ModelingFieldKind): ValueKind {
  switch (kind) {
    case 'length':
    case 'signedLength':
      return 'length';
    case 'angleDeg':
    case 'angleRadFromDeg':
      return 'angle';
    default:
      return 'number';
  }
}

function expectedDimensionFor(kind: ModelingFieldKind): Dimension {
  const valueKind = valueKindFor(kind);
  if (valueKind === 'length')
    return LENGTH_DIMENSION;
  if (valueKind === 'angle')
    return ANGLE_DIMENSION;
  return DIMENSIONLESS;
}

function defaultUnitFor(kind: ModelingFieldKind): Unit {
  const valueKind = valueKindFor(kind);
  if (valueKind === 'length')
    return 'mm';
  if (valueKind === 'angle')
    return 'deg';
  return 'unitless';
}

/** 字段可接受的变量类型（Any 永不在列：CH-P1-02）。 */
function acceptedVariableTypes(kind: ModelingFieldKind): readonly ParamVariableType[] {
  const valueKind = valueKindFor(kind);
  if (valueKind === 'length')
    return ['length', 'number'];
  if (valueKind === 'angle')
    return ['angle', 'number'];
  return ['number'];
}

function expectedVariableTypesLabel(kind: ModelingFieldKind): string {
  return acceptedVariableTypes(kind).join('/');
}

function isAngleKind(kind: ModelingFieldKind): boolean {
  return kind === 'angleDeg' || kind === 'angleRadFromDeg';
}

function domainError(kind: ModelingFieldKind): FeatureExpressionFieldError {
  return isAngleKind(kind) ? { code: 'invalidAngle' } : { code: 'invalidValue' };
}

// =============================================================================
// Structured failures
// =============================================================================

function failure(
  code: ParamErrorCode,
  message: string,
  detail?: ParamErrorDetail,
): ParamFailure {
  const error: ParamError = { code, message };
  if (detail !== undefined)
    error.detail = detail;
  return { ok: false, error };
}

function evalFailure(error: ParamError, revision: string): ParamEvalFailure {
  return { ok: false, error, validity: 'invalid', dependsOn: [], revision };
}

function anyNotNumericError(name: string): ParamError {
  return {
    code: 'unsupportedType',
    message: `Variable #${name} has type Any (read-only passthrough) and is never numeric`,
    detail: { kind: 'anyNotNumeric', variable: name, type: 'any-readonly' },
  };
}

function duplicateNameError(name: string): ParamError {
  return {
    code: 'duplicateName',
    message: `Duplicate visible variable name ${name}`,
    detail: { kind: 'duplicateName', name },
  };
}

function variableTypeError(
  name: string,
  type: ParamVariableType,
  kind: ModelingFieldKind,
): ParamError {
  return {
    code: 'unsupportedType',
    message: `Variable #${name} has type ${type}, which is not numeric for a ${valueKindFor(kind)} field`,
    detail: {
      kind: 'variableType',
      variableName: name,
      variableType: type,
      expected: expectedVariableTypesLabel(kind),
    },
  };
}

function paramErrorFromExpressionFailure(failure: ExpressionFailure): ParamError {
  return {
    code: failure.code,
    message: failure.message,
    ...(failure.position !== undefined ? { position: failure.position } : {}),
    ...(failure.detail !== undefined
      ? { detail: failure.detail as unknown as ParamErrorDetail }
      : {}),
    ...(failure.attributedVariable !== undefined
      ? { attributedVariable: failure.attributedVariable }
      : {}),
    ...(failure.referenceChain !== undefined
      ? { referenceChain: [...failure.referenceChain] }
      : {}),
  };
}

// =============================================================================
// Unit / dimension
// =============================================================================

/**
 * 解析字段书写单位：显式 unit 或按 kind 缺省；单位必须与字段量纲一致。
 * 不存在的“静默 unitless”回退：未知/空单位由 shared `normalizeUnitSymbol`
 * fail-closed。
 */
function effectiveFieldUnit(kind: ModelingFieldKind, unit?: Unit): ParamResult<Unit> {
  const requested = unit ?? defaultUnitFor(kind);
  const normalized = normalizeUnitSymbol(requested);
  if (normalized.ok === false)
    return normalized;
  const info = getUnitInfo(normalized.value);
  if (info === undefined) {
    return failure('unknownUnit', `Unknown unit "${normalized.value}"`, {
      unit: normalized.value,
    });
  }
  const expected = expectedDimensionFor(kind);
  if (!dimensionEquals(info.dimension, expected)) {
    return failure(
      'fieldDimensionMismatch',
      `Field unit ${normalized.value} does not match ${valueKindFor(kind)} fields`,
      {
        reason: 'unitDimensionMismatch',
        unit: normalized.value,
        expectedDimension: dimensionLabel(expected),
        unitDimension: dimensionLabel(info.dimension),
      },
    );
  }
  return normalized;
}

function quantityForField(
  kind: ModelingFieldKind,
  value: number,
  unit: Unit,
): ParamResult<Quantity> {
  if (!Number.isFinite(value))
    return failure('nonFinite', 'Field value must be a finite number', { value: String(value) });
  const created = createQuantity(value, unit);
  if (created.ok === false)
    return created;
  if (!dimensionEquals(created.value.dimension, expectedDimensionFor(kind))) {
    return failure('fieldDimensionMismatch', 'Field value dimension does not match its kind', {
      expectedDimension: dimensionLabel(expectedDimensionFor(kind)),
      actualDimension: dimensionLabel(created.value.dimension),
    });
  }
  return created;
}

// =============================================================================
// FieldSpec mapping
// =============================================================================

/**
 * 既有字段 kind/unit/FeatureFormField → shared `FieldSpec`。
 *
 * - length/signedLength → valueKind `length`、mm；angle 类 → `angle`、deg；
 *   `number` → `number`、unitless。
 * - FeatureFormField `kind:"number"` → inputKind `keyboard`；`readOnly:true` 或
 *   `kind:"readonlyText"` → `readonlyText`；其它 kind 无法作为数值字段，
 *   结构化 `unsupportedType`（不猜映射）。
 * - 结果经 shared `validateFieldSpecs` 规范化（name 文法、单位/量纲、min/max
 *   同量纲等）；失败零值、无默认兜底。
 */
export function toSharedFieldSpec(input: SharedFieldSpecInput): ParamResult<FieldSpec> {
  const name = input.field?.name ?? input.name;
  if (typeof name !== 'string' || name.trim() === '') {
    return failure('invalidField', 'A numeric field requires a field name', {
      field: 'name',
      reason: 'missingFieldName',
    });
  }

  const unitResult = effectiveFieldUnit(input.kind, input.unit);
  if (unitResult.ok === false)
    return unitResult;
  const unit = unitResult.value;

  const featureKind = input.field?.kind;
  let inputKind: InputKind = 'keyboard';
  if (input.field?.readOnly === true || featureKind === 'readonlyText') {
    inputKind = 'readonlyText';
  } else if (featureKind !== undefined && featureKind !== 'number') {
    return failure(
      'unsupportedType',
      `FeatureFormField kind "${featureKind}" cannot back a numeric field`,
      { kind: 'fieldKindIncompatible', fieldKind: featureKind },
    );
  }

  const label = input.field?.label ?? input.label;
  const candidate: FieldSpec = {
    name,
    ...(label !== undefined ? { label } : {}),
    inputKind,
    valueKind: valueKindFor(input.kind),
    unit,
    defaultUnit: unit,
  };

  if (input.min !== undefined) {
    const min = quantityForField(input.kind, input.min, unit);
    if (min.ok === false)
      return min;
    candidate.min = min.value;
  }
  if (input.max !== undefined) {
    const max = quantityForField(input.kind, input.max, unit);
    if (max.ok === false)
      return max;
    candidate.max = max.value;
  }

  // 单一 field-spec 校验来源（shared）；失败零写。
  const checked = validateFieldSpecs([candidate]);
  if (checked.ok === false)
    return checked;
  const spec = checked.value[0];
  if (spec === undefined) {
    return failure('invalidField', 'Field spec validation produced no field', {
      field: name,
      reason: 'missingNormalizedField',
    });
  }
  return { ok: true, value: spec };
}

// =============================================================================
// Variable table adaptation
// =============================================================================

interface VariableContext {
  /** 可见变量（按 legacy historyPosition 截断后的原顺序）。 */
  visible: readonly VariableDto[];
  /** 与 visible 逐行对齐的规范化类型（Any 行据此排除出数值表）。 */
  rowTypes: readonly ParamVariableType[];
  /** 首个同名可见变量（引用到重复名时由类型门报 duplicateName）。 */
  byName: ReadonlyMap<string, VariableDto>;
  /** 首见名字的规范化类型；legacy 未声明 type 按 length（既有行为）。 */
  types: ReadonlyMap<string, ParamVariableType>;
  /** 同名重复的变量名（引用时结构化 duplicateName）。 */
  duplicateNames: ReadonlySet<string>;
}

/**
 * 变量表 → 可见上下文。`type` 缺失按 length（既有口径）；`any` 规范化为
 * `any-readonly`；未知类型结构化失败。`historyPosition` 只做 legacy 下标截断。
 */
function prepareVariableContext(input: ModelingFieldValueInput): ParamResult<VariableContext> {
  if (
    input.historyPosition !== undefined &&
    (typeof input.historyPosition !== 'number' ||
      !Number.isInteger(input.historyPosition) ||
      input.historyPosition < 0)
  ) {
    return failure('invalidField', 'historyPosition must be a non-negative integer', {
      field: 'historyPosition',
      reason: 'invalid',
    });
  }

  const variables = input.variables ?? [];
  const visible = input.historyPosition === undefined
    ? variables
    : variables.filter((_, index) => index <= (input.historyPosition as number));

  const byName = new Map<string, VariableDto>();
  const types = new Map<string, ParamVariableType>();
  const counts = new Map<string, number>();
  const rowTypes: ParamVariableType[] = [];

  for (const variable of visible) {
    counts.set(variable.name, (counts.get(variable.name) ?? 0) + 1);
    // 逐行规范化（重复名也校验）；Any 行永不进入数值表。
    const normalized = normalizeVariableType(variable.type ?? 'length');
    if (normalized.ok === false)
      return normalized;
    rowTypes.push(normalized.value);
    if (!byName.has(variable.name))
      byName.set(variable.name, variable);
    if (!types.has(variable.name))
      types.set(variable.name, normalized.value);
  }

  const duplicateNames = new Set<string>();
  for (const [name, count] of counts) {
    if (count > 1)
      duplicateNames.add(name);
  }

  return { ok: true, value: { visible, rowTypes, byName, types, duplicateNames } };
}

/** 字段表达式直接引用的变量类型门（与既有 `LENGTH_FIELD_VARIABLE_TYPES` 同序，Any 除外）。 */
function gateVariableReferences(
  text: string,
  kind: ModelingFieldKind,
  context: VariableContext,
): ParamError | undefined {
  const accepted = new Set<ParamVariableType>(acceptedVariableTypes(kind));
  for (const name of collectParamVariableReferences(text)) {
    // Any 行不进入数值表，重复名不再由表求值统一报错：这里显式给出结构错误。
    if (context.duplicateNames.has(name))
      return duplicateNameError(name);
    if (!context.byName.has(name))
      continue;
    const type = context.types.get(name);
    if (type === undefined)
      continue;
    if (type === 'any-readonly')
      return anyNotNumericError(name);
    if (!accepted.has(type))
      return variableTypeError(name, type, kind);
  }
  return undefined;
}

/**
 * 直接或经变量依赖链找到 Any（只读、永不可数值化）。循环安全；与 shared
 * `anyNotNumeric` 错误码/detail 对齐。
 */
function findAnyDependency(
  text: string,
  context: VariableContext,
): string | undefined {
  const visited = new Set<string>();
  const visit = (expressionText: string): string | undefined => {
    for (const name of collectParamVariableReferences(expressionText)) {
      if (visited.has(name))
        continue;
      visited.add(name);
      if (context.duplicateNames.has(name))
        continue;
      const variable = context.byName.get(name);
      if (variable === undefined)
        continue;
      if (context.types.get(name) === 'any-readonly')
        return name;
      const transitive = visit(variable.expression);
      if (transitive !== undefined)
        return transitive;
    }
    return undefined;
  };
  return visit(text);
}

// =============================================================================
// Expression preparation / evaluation
// =============================================================================

interface PreparedExpression {
  expr: PersistedExpression;
  context: VariableContext;
}

function parserVersionOf(input: ModelingFieldValueInput): ParamResult<1 | 2> {
  if (input.parserVersion === undefined)
    return { ok: true, value: 1 }; // CH-P2-03：缺失 = legacy v1，绝不静默 v2。
  if (input.parserVersion === 1 || input.parserVersion === 2)
    return { ok: true, value: input.parserVersion };
  return failure(
    'PARAMS_VERSION_UNSUPPORTED',
    `Unsupported expression parserVersion ${String(input.parserVersion)}`,
    { parserVersion: input.parserVersion, supported: [1, 2] },
  );
}

/** 表达式文本 + 模式 → 持久表达式信封 + 变量上下文（映射失败，非求值失败）。 */
function prepareExpression(
  input: ModelingFieldValueInput,
  unit: Unit,
): ParamResult<PreparedExpression> {
  const version = parserVersionOf(input);
  if (version.ok === false)
    return version;
  const context = prepareVariableContext(input);
  if (context.ok === false)
    return context;

  const expr: PersistedExpression = {
    text: input.text.trim(),
    parserVersion: version.value,
    expectedDimension: expectedDimensionFor(input.kind),
    defaultUnit: unit,
  };
  const checked = validatePersistedExpression(expr);
  if (checked.ok === false)
    return checked;
  return { ok: true, value: { expr: checked.value, context: context.value } };
}

/**
 * 表达式求值：变量表（legacy v1 整表）→ 模式相关的绑定 → shared
 * `evaluatePersistedExpressionV2`。v1 绑定裸数值（纯算术、不重解释单位）；
 * v2 按变量声明类型绑定 `Quantity`（单位感知）。失败结构化、无 value。
 */
function evaluatePreparedExpression(
  input: ModelingFieldValueInput,
  prepared: PreparedExpression,
): EvalResult {
  const revision = input.revision;
  const { expr, context } = prepared;

  const gate = gateVariableReferences(expr.text, input.kind, context);
  if (gate !== undefined)
    return makeEvalFailure(gate, { revision });

  const anyName = findAnyDependency(expr.text, context);
  if (anyName !== undefined)
    return makeEvalFailure(anyNotNumericError(anyName), { revision });

  // Any 是只读透传：不进入数值表求值（即使未被引用也不 numeric 解释）。
  // 直接被引用/经依赖链可达的 Any 已在上方 gate 中 fail-closed。
  const numericVariables = context.visible.filter(
    (_, index) => context.rowTypes[index] !== 'any-readonly',
  );

  let values: ReadonlyMap<string, number> | undefined;
  if (numericVariables.length > 0) {
    const table = evaluateVariableTable(numericVariables.map((variable) => ({
      name: variable.name,
      expression: variable.expression,
    })));
    if (table.ok === false)
      return makeEvalFailure(paramErrorFromExpressionFailure(table), { revision });
    values = table.values;
  }

  let bindings: ReadonlyMap<string, V2VariableBinding> | undefined;
  if (expr.parserVersion === 1) {
    // v1 纯算术：变量是裸数值（既有人工求值器口径），不被 v2 单位重解释。
    bindings = values;
  } else if (values !== undefined && values.size > 0) {
    const typed = new Map<string, V2VariableBinding>();
    for (const [name, value] of values) {
      const type = context.types.get(name) ?? 'length';
      // 同名 Any 行被上面的重复名门拦截；这里只做防御性跳过，绝不数值化 Any。
      if (type === 'any-readonly')
        continue;
      const variableUnit: Unit = type === 'length' ? 'mm' : type === 'angle' ? 'deg' : 'unitless';
      const quantity = createQuantity(value, variableUnit);
      if (quantity.ok === false)
        return makeEvalFailure(quantity.error, { revision });
      try {
        typed.set(name, fromParamsQuantity(quantity.value));
      } catch (error) {
        return makeEvalFailure(
          {
            code: 'invalidField',
            message: `Variable binding conversion failed: ${error instanceof Error ? error.message : String(error)}`,
            detail: { variable: name, reason: 'bindingConversionFailed' },
          },
          { revision },
        );
      }
    }
    bindings = typed;
  }

  return evaluatePersistedExpressionV2(
    expr,
    bindings,
    revision === undefined ? {} : { revision },
  );
}

function evalResultToParamEvalResult(result: EvalResult): ParamEvalResult {
  if (result.ok) {
    return {
      ok: true,
      value: { kind: 'number', value: result.value, source: 'expression' },
      validity: 'valid',
      dependsOn: result.dependsOn,
      revision: result.revision,
      ...(result.warnings !== undefined ? { warnings: result.warnings } : {}),
    };
  }
  return {
    ok: false,
    error: result.error,
    validity: result.validity,
    dependsOn: result.dependsOn,
    revision: result.revision,
  };
}

// =============================================================================
// ParamValue mapping
// =============================================================================

/**
 * 既有字段文本 → shared `ParamValue`：
 * - 纯数字 → `kind:"number"`（带字段单位/量纲）；
 * - 表达式 → `kind:"expression"`（持久 `text` + `parserVersion` + 派生
 *   `result` 快照）。求值失败是合法持久状态（`result.ok:false`），不带 value；
 * - 空文本 → 结构化 `empty` 失败（不伪造 0/unitless）。
 */
export function toSharedParamValue(input: ModelingFieldValueInput): ParamResult<ParamValue> {
  const unitResult = effectiveFieldUnit(input.kind, input.unit);
  if (unitResult.ok === false)
    return unitResult;
  const unit = unitResult.value;

  const text = input.text.trim();
  if (text === '') {
    return failure('empty', 'Expression is empty', { field: 'text' });
  }

  if (isNumericDimensionText(text)) {
    const value = Number(text);
    const info = getUnitInfo(unit);
    if (info === undefined)
      return failure('unknownUnit', `Unknown unit "${unit}"`, { unit });
    const candidate: ParamValue = {
      kind: 'number',
      value,
      unit,
      dimension: info.dimension,
    };
    return validateParamValue(candidate);
  }

  const prepared = prepareExpression(input, unit);
  if (prepared.ok === false)
    return prepared;
  const result = evaluatePreparedExpression(input, prepared.value);
  const candidate: ParamValue = {
    kind: 'expression',
    expr: prepared.value.expr,
    result,
  };
  return validateParamValue(candidate);
}

// =============================================================================
// Evaluation
// =============================================================================

/**
 * 既有字段输入 → shared 求值结果（`ParamEvalResult`）。
 *
 * - 纯数字：`evaluateParamValue` + 字段边界（expectedDimension/defaultUnit）；
 * - 表达式：变量表 legacy v1 求值 + `evaluatePersistedExpressionV2`
 *   （`parserVersion` 显式选择 v1/v2；缺失 = v1）。
 *
 * 失败是显式 `ok:false`（含 empty/unknownVariable/cycle/Any/量纲/单位），
 * 结果不携带 value；合法 0 值仍返回 0。
 */
export function evaluateWithSharedParams(input: ModelingFieldValueInput): ParamEvalResult {
  const revision = input.revision ?? 'params-unpinned';
  const unitResult = effectiveFieldUnit(input.kind, input.unit);
  if (unitResult.ok === false)
    return evalFailure(unitResult.error, revision);
  const unit = unitResult.value;

  const text = input.text.trim();
  if (text === '') {
    return evalFailure({ code: 'empty', message: 'Expression is empty' }, revision);
  }

  if (isNumericDimensionText(text)) {
    const value = Number(text);
    const info = getUnitInfo(unit);
    if (info === undefined)
      return evalFailure({ code: 'unknownUnit', message: `Unknown unit "${unit}"`, detail: { unit } }, revision);
    const param: ParamValue = {
      kind: 'number',
      value,
      unit,
      dimension: info.dimension,
    };
    return evaluateParamValue(param, {
      expectedDimension: expectedDimensionFor(input.kind),
      defaultUnit: unit,
      ...(input.revision !== undefined ? { revision: input.revision } : {}),
    });
  }

  const prepared = prepareExpression(input, unit);
  if (prepared.ok === false)
    return evalFailure(prepared.error, revision);
  return evalResultToParamEvalResult(evaluatePreparedExpression(input, prepared.value));
}

// =============================================================================
// Legacy result projection
// =============================================================================

const V1_SOURCE_CODES: ReadonlySet<string> = new Set<ExpressionErrorCode>([
  'empty',
  'syntax',
  'unknownVariable',
  'cycle',
  'duplicateName',
  'nonFinite',
]);

function expressionSourceCode(code: ParamErrorCode): ExpressionErrorCode | undefined {
  return V1_SOURCE_CODES.has(code) ? code as ExpressionErrorCode : undefined;
}

/** 仅结构化提取数字：失败/非数字 → ParamFailure（绝不 0 兜底）。 */
function extractQuantity(value: unknown): ParamResult<Quantity> {
  if (value !== null && typeof value === 'object') {
    const record = value as Record<string, unknown>;
    if (record.kind === 'number' && record.value !== null && typeof record.value === 'object') {
      const checked = validateQuantity(record.value);
      if (checked.ok === false)
        return checked;
      return { ok: true, value: checked.value };
    }
    if (typeof record.unit === 'string' && typeof record.value === 'number') {
      const checked = validateQuantity(record);
      if (checked.ok === false)
        return checked;
      return { ok: true, value: checked.value };
    }
  }
  return failure('invalidField', 'Shared evaluation produced a non-numeric value', {
    reason: 'expectedNumeric',
  });
}

/**
 * ParamError → 既有字段错误形状：`empty`/`variableType` 保持独立错误码，
 * 其余包装为 `expression`（`sourceCode` 仅保留 v1 已知码，detail 结构化透传）。
 */
function legacyErrorFromParamError(error: ParamError): FeatureExpressionFieldError {
  if (error.code === 'empty')
    return { code: 'empty' };

  const detail = error.detail;
  if (detail !== undefined && detail['kind'] === 'variableType') {
    const variableName = detail['variableName'];
    const variableType = detail['variableType'];
    // 既有 variableType 错误不带 message（P0-07：文案由 i18n 组装），保持同形。
    return {
      code: 'variableType',
      ...(typeof variableName === 'string' ? { variableName } : {}),
      ...(typeof variableType === 'string' ? { variableType } : {}),
    };
  }

  const sourceCode = expressionSourceCode(error.code);
  return {
    code: 'expression',
    message: error.message,
    ...(sourceCode !== undefined ? { sourceCode } : {}),
    ...(error.position !== undefined ? { position: error.position } : {}),
    ...(error.detail !== undefined
      ? { detail: error.detail as unknown as ExpressionErrorDetail }
      : {}),
    ...(error.attributedVariable !== undefined
      ? { attributedVariable: error.attributedVariable }
      : {}),
    ...(error.referenceChain !== undefined
      ? { referenceChain: [...error.referenceChain] }
      : {}),
  };
}

function quantityForLegacyDomain(
  kind: ModelingFieldKind,
  quantity: Quantity,
): ParamResult<Quantity> {
  const target: Unit = valueKindFor(kind) === 'length'
    ? 'mm'
    : valueKindFor(kind) === 'angle'
      ? 'deg'
      : 'unitless';
  // 已经是目标规范单位时原样校验，避免 ×factor/÷factor 的浮点往返漂移
  // （legacy 结果必须与既有求值器逐值一致）。
  if (quantity.unit === target)
    return validateQuantity(quantity);
  return convertQuantity(quantity, target);
}

/**
 * shared 成功值 → legacy 字段值：
 * - length 必须有限且 > 0；signedLength 仅有限（允许负/零）；
 * - angleDeg 返回度；angleRadFromDeg 校验度后 ×π/180 返回契约弧度；
 * - number 必须无量纲。失败返回既有错误码（不吞成 0）。
 */
function legacyDomainValue(
  kind: ModelingFieldKind,
  quantity: Quantity,
  validate: ((value: number) => boolean) | undefined,
): { ok: true; value: number } | { ok: false; error: FeatureExpressionFieldError } {
  const converted = quantityForLegacyDomain(kind, quantity);
  if (converted.ok === false)
    return { ok: false, error: legacyErrorFromParamError(converted.error) };

  const value = converted.value.value;
  if (!Number.isFinite(value))
    return { ok: false, error: domainError(kind) };
  if (kind === 'length' && !(value > 0))
    return { ok: false, error: { code: 'invalidValue' } };
  if (isAngleKind(kind) && validate !== undefined && !validate(value))
    return { ok: false, error: { code: 'invalidAngle' } };

  const projected = kind === 'angleRadFromDeg' ? value * Math.PI / 180 : value;
  if (!Number.isFinite(projected))
    return { ok: false, error: domainError(kind) };
  return { ok: true, value: projected };
}

/**
 * shared 求值结果 → 既有 `FeatureExpressionFieldResult`（legacy 兼容）：
 * - 成功：数值域投影 + 可选表达式原文回显；
 * - 失败：`empty`/`variableType`/`expression` 结构化错误（detail/position/
 *   attributedVariable/referenceChain 透传），绝不返回 0 值。
 */
export function fromSharedEvalResult(
  kind: ModelingFieldKind,
  result: SharedFieldEvalResult,
  options: FromSharedEvalResultOptions = {},
): FeatureExpressionFieldResult {
  if (result.ok === false)
    return { ok: false, error: legacyErrorFromParamError(result.error) };

  const quantity = extractQuantity(result.value);
  if (quantity.ok === false)
    return { ok: false, error: legacyErrorFromParamError(quantity.error) };

  const domain = legacyDomainValue(kind, quantity.value, options.validate);
  if (domain.ok === false)
    return { ok: false, error: domain.error };
  return {
    ok: true,
    value: domain.value,
    ...(options.expression !== undefined ? { expression: options.expression } : {}),
  };
}
