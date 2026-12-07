/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * 参数 / 单位 / 表达式 / 公差共享契约（ADR-MAP-04，AG1 Phase B / B-02a，additive）。
 *
 * 本模块是公开、可序列化的**契约 + 纯校验**切片，不包含 RPC/backend 接线，
 * 不 import 任何私有实现或其它 shared 模块（避免 query/identity 循环依赖）。
 *
 * 硬性质：
 * - `Quantity` 必须带已知单位；没有“静默 unitless”回退。加减同量纲并换算，
 *   乘除跟踪量纲幂次，结果必须是无量纲或一次单位；高阶单位 fail-closed。
 * - 表达式持久形态是 `{ text, parserVersion, sourceHash?, expectedDimension?,
 *   defaultUnit? }`（文本是设计意图）；AST 是派生，不得持久化。
 * - `EvalResult` 失败是显式 `ok:false`（结构化错误、validity、dependsOn、
 *   revision），失败结果不得携带 value；任何 helper 失败返回 null，绝不用 0 兜底。
 * - legacy `type:"any"` 规范化为 `any-readonly`：可读透传，**永不参与数值求值**
 *   （P-1=A）；读取/求值投影标记 `legacyReadOnly`，新 authored Any 在写入门
 *   拒绝，持久 token 仍为 `"any"`，不新增 BIS 第四 tombstoneState。
 * - 持久读入口 `parsePersistedVariableRow`/`validateVariableRow` 只接受 wire
 *   token `"any"`；内部 `"any-readonly"` 作为持久拼写显式拒绝
 *   （`reason:"anyReadonlyNotPersisted"`）。JSON round-trip 必须经
 *   `toPersistedVariableType` 回写 `"any"`。
 * - 判别字段（`kind`/`type`/`parserVersion`）只从 own enumerable data
 *   descriptor 读取；继承值视为缺失，accessor/非枚举/非 plain 对象 fail-closed，
 *   防止 `Object.prototype` 污染与读取期变值。
 * - `validateFieldSpecs(..., { requireFreshResult:true })` 拒绝持久表达式
 *   `result.ok:true` 快照（`invalidSnapshot`/`freshResultRequired`）；调用方必须
 *   先 re-evaluate `expr.text`。默认路径只做形状校验（legacy 兼容）。
 * - `Tolerance` 是 11 类型判别 union（精度 + 条件必填/互斥字段），deviation/
 *   upper/lower 必须是 length/angle `Quantity`；建模公差与 solver/kernel 收敛
 *   容差是不同字段、不同语义，互相拒绝。
 * - 字段元数据（inputKind/valueKind/unit/min/max/ordered/conditional/mutex/
 *   tolerance）在 plan 阶段纯函数校验，失败零写。
 *
 * 公开仓不包含私有 schema/resolver/迁移实现；本模块不宣称任何服务已实现。
 */

// =============================================================================
// 错误与结果
// =============================================================================

/** 参数/单位/表达式/公差错误码（locale-neutral；web 映射 zh/en 文案）。 */
export type ParamErrorCode =
  | "empty" | "syntax" | "invalidNumber" | "invalidChar" | "invalidVariableRef"
  | "trailingCharacter" | "unexpectedToken" | "unexpectedEnd" | "missingRightParen"
  | "depthLimit" | "lengthLimit" | "invalidName"
  | "unknownVariable" | "cycle" | "duplicateName" | "variableNotFinite"
  | "queryVariableCycle" | "invalidQuery" | "unsupportedType"
  | "unknownQueryVariable" | "staleCompiledQueryVariable" | "staleQueryVariableDependency"
  | "nonFinite" | "divisionByZero" | "literalOutOfRange" | "resultNotFinite"
  | "unknownUnit" | "dimensionMismatch" | "unsupportedUnitPower" | "invalidTrigConvention"
  | "unknownFunction" | "arityMismatch" | "functionDomain"
  | "invalidSnapshot" | "explicitRevisionRequired" | "snapshotRewrite"
  | "invalidTolerance" | "toleranceNotApplicable" | "unsupportedDimensionKind"
  | "modelingToleranceInSolver" | "solverToleranceInModeling"
  | "toleranceSemanticsMismatch" | "invalidSolverTolerance"
  | "invalidField" | "unknownField" | "conditionalRequired" | "mutexViolation"
  | "missingFieldUnit" | "fieldDimensionMismatch"
  | "PARAMS_VERSION_UNSUPPORTED" | "SCHEMA_VERSION_UNSUPPORTED" | "legacyUnresolved";

export type ParamErrorDetail = Readonly<Record<string, unknown>>;

/** 结构化错误；`message` 只作兼容/日志，消费方必须用 `code` + `detail`。 */
export interface ParamError {
  code: ParamErrorCode;
  message: string;
  position?: number;
  detail?: ParamErrorDetail;
  attributedVariable?: string;
  referenceChain?: readonly string[];
}

export interface ParamSuccess<T> {
  ok: true;
  value: T;
}

export interface ParamFailure {
  ok: false;
  error: ParamError;
}

/** 契约校验统一结果；失败分支绝不携带 `value`。 */
export type ParamResult<T> = ParamSuccess<T> | ParamFailure;

function succeed<T>(value: T): ParamSuccess<T> {
  return { ok: true, value };
}

function fail(code: ParamErrorCode, message: string, detail?: ParamErrorDetail, position?: number): ParamFailure {
  const error: ParamError = { code, message };
  if (position !== undefined)
    error.position = position;
  if (detail !== undefined)
    error.detail = detail;
  return { ok: false, error };
}

/**
 * Plain records only: object literals or null-prototype objects. Class
 * instances, `Object.create(proto)` shapes and arrays are rejected so an
 * inherited property can never act as a contract field.
 */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (value === null || typeof value !== "object" || Array.isArray(value))
    return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function hasOwn(record: Record<string, unknown>, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(record, key);
}

/**
 * Marker for a discriminator (`kind`/`type`/…) that is present but not an own
 * enumerable data property: an inherited value, an accessor, or a
 * non-enumerable hidden value. Such shapes fail closed.
 */
const INVALID_DISCRIMINATOR = Symbol("invalidDiscriminator");

/**
 * Read a contract discriminator from an own, enumerable data descriptor.
 * Inherited values return `undefined` (treated as missing), while accessors
 * and non-enumerable data properties return `INVALID_DISCRIMINATOR`.
 */
function readOwnDiscriminator(
  record: Record<string, unknown>,
  key: string,
): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(record, key);
  if (descriptor === undefined)
    return undefined;
  if (!("value" in descriptor) || descriptor.enumerable !== true)
    return INVALID_DISCRIMINATOR;
  return descriptor.value;
}

/**
 * B1-PARAMS-FIX2 P2-3: required fields (`value`/`name`/`expression`/
 * `historyPosition`/`paramsVersion`/…) are read only from own enumerable data
 * descriptors. Inherited `Object.prototype` pollution is treated as missing;
 * accessors and non-enumerable data properties fail closed.
 */
const INVALID_OWN_FIELD = Symbol("invalidOwnField");

function readOwnDataField(
  record: Record<string, unknown>,
  key: string,
): unknown {
  const descriptor = Object.getOwnPropertyDescriptor(record, key);
  if (descriptor === undefined)
    return undefined;
  if (!("value" in descriptor) || descriptor.enumerable !== true)
    return INVALID_OWN_FIELD;
  return descriptor.value;
}

function requiredFieldFailure(field: string, reason: "required" | "invalidDiscriminator"): ParamFailure {
  return reason === "required"
    ? fail("invalidField", `${field} is required`, { field, reason })
    : fail("invalidField", `${field} must be an own enumerable data property`, { field, reason });
}

function firstUnknownKey(record: Record<string, unknown>, allowed: readonly string[]): string | undefined {
  const allowedSet = new Set(allowed);
  return Object.keys(record).find((key) => !allowedSet.has(key));
}

// =============================================================================
// Dimension / Unit / Quantity
// =============================================================================

/**
 * 量纲幂次。只允许 length / angle 两个基；无量纲 = `{}`。
 * 结果量纲必须是 `{}` 或恰好一个基的一次幂（见 `dimensionIsSupported`）。
 */
export interface Dimension {
  length?: number;
  angle?: number;
}

export const DIMENSIONLESS: Dimension = Object.freeze({});
export const LENGTH_DIMENSION: Dimension = Object.freeze({ length: 1 });
export const ANGLE_DIMENSION: Dimension = Object.freeze({ angle: 1 });

/** 去掉 0 次幂；语义等价量纲比较必须先归一化。 */
export function normalizeDimension(dimension?: Dimension | null): Dimension {
  const out: Dimension = {};
  if (dimension && typeof dimension.length === "number" && dimension.length !== 0)
    out.length = dimension.length;
  if (dimension && typeof dimension.angle === "number" && dimension.angle !== 0)
    out.angle = dimension.angle;
  return out;
}

/** 运行时量纲校验：只接受 length/angle 基、有限幂次；未知基 fail-closed。 */
export function validateDimension(input: unknown): ParamResult<Dimension> {
  if (input === undefined || input === null)
    return succeed(DIMENSIONLESS);
  if (!isPlainObject(input))
    return fail("unsupportedDimensionKind", "Dimension must be an object", { reason: "notAnObject" });
  const out: Dimension = {};
  for (const key of Object.keys(input)) {
    const exponent = input[key];
    if (key === "length") {
      if (exponent === undefined)
        continue;
      if (typeof exponent !== "number" || !Number.isFinite(exponent))
        return fail("invalidField", "Dimension exponent for length must be finite", { field: "dimension", base: "length", reason: "invalidExponent" });
      if (exponent !== 0)
        out.length = exponent;
      continue;
    }
    if (key === "angle") {
      if (exponent === undefined)
        continue;
      if (typeof exponent !== "number" || !Number.isFinite(exponent))
        return fail("invalidField", "Dimension exponent for angle must be finite", { field: "dimension", base: "angle", reason: "invalidExponent" });
      if (exponent !== 0)
        out.angle = exponent;
      continue;
    }
    return fail("unsupportedDimensionKind", `Unsupported dimension base "${key}"`, { reason: "unknownBase", base: key });
  }
  return succeed(out);
}

export function dimensionEquals(left?: Dimension | null, right?: Dimension | null): boolean {
  const a = normalizeDimension(left);
  const b = normalizeDimension(right);
  const aKeys = Object.keys(a);
  const bKeys = Object.keys(b);
  if (aKeys.length !== bKeys.length)
    return false;
  return aKeys.every((key) => a[key as keyof Dimension] === b[key as keyof Dimension]);
}

/** 加减/取模用：同量纲、分别 +1/-1 合并幂次。 */
export function combineDimensions(left?: Dimension | null, right?: Dimension | null, sign: 1 | -1 = 1): Dimension {
  const a = normalizeDimension(left);
  const b = normalizeDimension(right);
  const out: Dimension = {};
  const length = (a.length ?? 0) + sign * (b.length ?? 0);
  const angle = (a.angle ?? 0) + sign * (b.angle ?? 0);
  if (length !== 0)
    out.length = length;
  if (angle !== 0)
    out.angle = angle;
  return out;
}

export function dimensionLabel(dimension?: Dimension | null): string {
  const normalized = normalizeDimension(dimension);
  const entries = Object.entries(normalized);
  if (entries.length === 0)
    return "dimensionless";
  return entries
    .sort((left, right) => left[0].localeCompare(right[0]))
    .map(([key, exponent]) => (exponent === 1 ? key : `${key}^${exponent}`))
    .join("*");
}

/** 参数代数只允许无量纲或一次单量；高阶/混合幂次必须 fail-closed。 */
export function dimensionIsSupported(dimension?: Dimension | null): boolean {
  const normalized = normalizeDimension(dimension);
  const entries = Object.entries(normalized);
  if (entries.length === 0)
    return true;
  return entries.length === 1 && entries[0][1] === 1;
}

/**
 * 单位符号。规范单位：unitless/mm/cm/m/um/km/in/ft/yd/deg/rad；
 * degree/radian 为别名（canonical 为 deg/rad）。
 */
export const UNIT_SYMBOLS = [
  "unitless",
  "mm", "cm", "m", "um", "km", "in", "ft", "yd",
  "deg", "degree", "rad", "radian",
] as const;

export type Unit = (typeof UNIT_SYMBOLS)[number];

export interface UnitInfo {
  /** 用户书写单位（别名保留）。 */
  symbol: Unit;
  /** 规范单位（Quantity.unit 恒为 canonical）。 */
  canonicalSymbol: Unit;
  dimension: Dimension;
  /** 到该量纲基准（m / rad / 1）的换算因子。 */
  factorToBase: number;
  kind: "length" | "angle" | "unitless";
}

function unitInfo(symbol: Unit, canonicalSymbol: Unit, dimension: Dimension, factorToBase: number, kind: UnitInfo["kind"]): UnitInfo {
  return Object.freeze({ symbol, canonicalSymbol, dimension, factorToBase, kind });
}

/** 单位注册表：长度 / 角度 / 无量纲；所有换算只从这里取因子。 */
export const UNIT_REGISTRY: Readonly<Record<Unit, UnitInfo>> = Object.freeze({
  unitless: unitInfo("unitless", "unitless", DIMENSIONLESS, 1, "unitless"),
  mm: unitInfo("mm", "mm", LENGTH_DIMENSION, 0.001, "length"),
  cm: unitInfo("cm", "cm", LENGTH_DIMENSION, 0.01, "length"),
  m: unitInfo("m", "m", LENGTH_DIMENSION, 1, "length"),
  um: unitInfo("um", "um", LENGTH_DIMENSION, 1e-6, "length"),
  km: unitInfo("km", "km", LENGTH_DIMENSION, 1000, "length"),
  in: unitInfo("in", "in", LENGTH_DIMENSION, 0.0254, "length"),
  ft: unitInfo("ft", "ft", LENGTH_DIMENSION, 0.3048, "length"),
  yd: unitInfo("yd", "yd", LENGTH_DIMENSION, 0.9144, "length"),
  deg: unitInfo("deg", "deg", ANGLE_DIMENSION, Math.PI / 180, "angle"),
  degree: unitInfo("degree", "deg", ANGLE_DIMENSION, Math.PI / 180, "angle"),
  rad: unitInfo("rad", "rad", ANGLE_DIMENSION, 1, "angle"),
  radian: unitInfo("radian", "rad", ANGLE_DIMENSION, 1, "angle"),
});

export function getUnitInfo(unit: unknown): UnitInfo | undefined {
  if (typeof unit !== "string")
    return undefined;
  return Object.prototype.hasOwnProperty.call(UNIT_REGISTRY, unit)
    ? UNIT_REGISTRY[unit as Unit]
    : undefined;
}

/** 校验单位符号并返回 canonical 符号；空/未知单位 fail-closed。 */
export function normalizeUnitSymbol(input: unknown): ParamResult<Unit> {
  if (typeof input !== "string" || input.trim() === "")
    return fail("unknownUnit", "Unit symbol is required (no silent unitless fallback)", { unit: input ?? null, reason: "unitRequired" });
  const info = getUnitInfo(input);
  if (!info)
    return fail("unknownUnit", `Unknown unit "${input}"`, { unit: input });
  return succeed(info.canonicalSymbol);
}

/**
 * 带量纲数值。`unit` 永远是 canonical symbol，`dimension` 由单位决定；
 * 不存在“单位丢失”的合法路径——创建 Quantity 必须给单位。
 */
export interface Quantity {
  value: number;
  unit: Unit;
  dimension: Dimension;
}

/** 创建 Quantity；value 必须有限，unit 必须已知。 */
export function createQuantity(value: number, unit: unknown): ParamResult<Quantity> {
  if (typeof value !== "number" || !Number.isFinite(value))
    return fail("nonFinite", "Quantity value must be a finite number", { value: String(value) });
  if (typeof unit !== "string" || unit.trim() === "")
    return fail("unknownUnit", "Quantity unit is required (no silent unitless fallback)", { unit: unit ?? null, reason: "unitRequired" });
  const info = getUnitInfo(unit);
  if (!info)
    return fail("unknownUnit", `Unknown unit "${unit}"`, { unit });
  return succeed({ value, unit: info.canonicalSymbol, dimension: info.dimension });
}

/** 校验任意 JSON 形状的 Quantity（value + unit，dimension 可选且必须与单位一致）。 */
export function validateQuantity(input: unknown): ParamResult<Quantity> {
  if (!isPlainObject(input))
    return fail("invalidField", "Quantity must be an object", { field: "quantity", reason: "notAnObject" });
  const unknownKey = firstUnknownKey(input, ["value", "unit", "dimension"]);
  if (unknownKey !== undefined)
    return fail("invalidField", `Quantity does not allow field "${unknownKey}"`, { field: "quantity", reason: "unknownField", key: unknownKey });
  const value = readOwnDataField(input, "value");
  const unit = readOwnDataField(input, "unit");
  if (value === INVALID_OWN_FIELD || unit === INVALID_OWN_FIELD)
    return requiredFieldFailure("quantity", "invalidDiscriminator");
  if (value === undefined || unit === undefined)
    return fail("invalidField", "Quantity requires value and unit", { field: "quantity", reason: "required" });
  const created = createQuantity(value as number, unit);
  if (created.ok === false)
    return created;
  if (hasOwn(input, "dimension")) {
    const checkedDimension = validateDimension(input.dimension);
    if (checkedDimension.ok === false)
      return checkedDimension;
    if (!dimensionEquals(checkedDimension.value, created.value.dimension))
      return fail("dimensionMismatch", "Quantity dimension does not match its unit", {
        leftDimension: dimensionLabel(checkedDimension.value),
        rightDimension: dimensionLabel(created.value.dimension),
      });
  }
  return created;
}

export function isQuantity(value: unknown): value is Quantity {
  return validateQuantity(value).ok;
}

/** 同量纲换算；结果单位取目标单位的 canonical 符号。 */
export function convertQuantity(quantity: Quantity, targetUnit: string): ParamResult<Quantity> {
  const source = validateQuantity(quantity);
  if (source.ok === false)
    return source;
  const sourceInfo = getUnitInfo(source.value.unit);
  const targetInfo = getUnitInfo(targetUnit);
  if (!sourceInfo)
    return fail("unknownUnit", `Unknown source unit "${source.value.unit}"`, { unit: source.value.unit });
  if (!targetInfo)
    return fail("unknownUnit", `Unknown target unit "${targetUnit}"`, { unit: targetUnit });
  if (!dimensionEquals(sourceInfo.dimension, targetInfo.dimension))
    return fail("dimensionMismatch", `Cannot convert ${sourceInfo.canonicalSymbol} to ${targetInfo.canonicalSymbol}`, {
      leftDimension: dimensionLabel(sourceInfo.dimension),
      rightDimension: dimensionLabel(targetInfo.dimension),
    });
  const value = (source.value.value * sourceInfo.factorToBase) / targetInfo.factorToBase;
  return createQuantity(value, targetInfo.canonicalSymbol);
}

function finiteResultQuantity(value: number, unit: Unit, operation: string): ParamResult<Quantity> {
  if (!Number.isFinite(value))
    return fail("nonFinite", `Non-finite result from ${operation}`, { operation });
  return createQuantity(value, unit);
}

/** 结果量纲门：只允许无量纲或一次单量；高阶/负幂/混合 fail-closed。 */
export function checkResultDimension(dimension: unknown): ParamResult<Dimension> {
  const checked = validateDimension(dimension);
  if (checked.ok === false)
    return checked;
  if (!dimensionIsSupported(checked.value)) {
    return fail("dimensionMismatch", `Result dimension ${dimensionLabel(checked.value)} is not dimensionless or first-order`, {
      reason: "unsupportedUnitPower",
      dimensionLabel: dimensionLabel(checked.value),
    });
  }
  return checked;
}

function additiveQuantities(left: Quantity, right: Quantity, operation: "+" | "-"): ParamResult<Quantity> {
  const a = validateQuantity(left);
  if (a.ok === false)
    return a;
  const b = validateQuantity(right);
  if (b.ok === false)
    return b;
  if (!dimensionEquals(a.value.dimension, b.value.dimension))
    return fail("dimensionMismatch", `Cannot apply '${operation}' to ${dimensionLabel(a.value.dimension)} and ${dimensionLabel(b.value.dimension)}`, {
      operation,
      leftDimension: dimensionLabel(a.value.dimension),
      rightDimension: dimensionLabel(b.value.dimension),
    });
  const converted = convertQuantity(b.value, a.value.unit);
  if (converted.ok === false)
    return converted;
  const value = operation === "+"
    ? a.value.value + converted.value.value
    : a.value.value - converted.value.value;
  return finiteResultQuantity(value, a.value.unit, operation);
}

export function addQuantities(left: Quantity, right: Quantity): ParamResult<Quantity> {
  return additiveQuantities(left, right, "+");
}

export function subtractQuantities(left: Quantity, right: Quantity): ParamResult<Quantity> {
  return additiveQuantities(left, right, "-");
}

function pickCombinedUnit(dimension: Dimension, left: Quantity, right: Quantity): Unit {
  if (Object.keys(normalizeDimension(dimension)).length === 0)
    return "unitless";
  if (dimensionEquals(dimension, left.dimension))
    return left.unit;
  if (dimensionEquals(dimension, right.dimension))
    return right.unit;
  return "unitless";
}

/** 乘法：跟踪量纲幂次；高阶结果（如 mm*mm）显式拒绝，不丢单位指数。 */
export function multiplyQuantities(left: Quantity, right: Quantity): ParamResult<Quantity> {
  const a = validateQuantity(left);
  if (a.ok === false)
    return a;
  const b = validateQuantity(right);
  if (b.ok === false)
    return b;
  const dimension = combineDimensions(a.value.dimension, b.value.dimension, 1);
  if (!dimensionIsSupported(dimension))
    return fail("dimensionMismatch", `Result ${dimensionLabel(dimension)} is not dimensionless or first-order`, {
      operation: "*",
      reason: "unsupportedUnitPower",
      dimensionLabel: dimensionLabel(dimension),
    });
  const unit = pickCombinedUnit(dimension, a.value, b.value);
  return finiteResultQuantity(a.value.value * b.value.value, unit, "*");
}

/** 除法：除数为零 -> nonFinite；量纲幂次按 -1 跟踪。 */
export function divideQuantities(left: Quantity, right: Quantity): ParamResult<Quantity> {
  const a = validateQuantity(left);
  if (a.ok === false)
    return a;
  const b = validateQuantity(right);
  if (b.ok === false)
    return b;
  if (b.value.value === 0)
    return fail("nonFinite", "Division by zero", { operation: "/" });
  const dimension = combineDimensions(a.value.dimension, b.value.dimension, -1);
  if (!dimensionIsSupported(dimension))
    return fail("dimensionMismatch", `Result ${dimensionLabel(dimension)} is not dimensionless or first-order`, {
      operation: "/",
      reason: "unsupportedUnitPower",
      dimensionLabel: dimensionLabel(dimension),
    });
  const unit = pickCombinedUnit(dimension, a.value, b.value);
  return finiteResultQuantity(a.value.value / b.value.value, unit, "/");
}

/** 取模：同量纲；除数零 -> nonFinite。 */
export function moduloQuantities(left: Quantity, right: Quantity): ParamResult<Quantity> {
  const a = validateQuantity(left);
  if (a.ok === false)
    return a;
  const b = validateQuantity(right);
  if (b.ok === false)
    return b;
  if (!dimensionEquals(a.value.dimension, b.value.dimension))
    return fail("dimensionMismatch", "Modulo requires operands of the same dimension", {
      operation: "%",
      leftDimension: dimensionLabel(a.value.dimension),
      rightDimension: dimensionLabel(b.value.dimension),
    });
  const converted = convertQuantity(b.value, a.value.unit);
  if (converted.ok === false)
    return converted;
  if (converted.value.value === 0)
    return fail("nonFinite", "Modulo by zero", { operation: "%" });
  return finiteResultQuantity(a.value.value % converted.value.value, a.value.unit, "%");
}

/**
 * 幂：指数必须无量纲；有量纲底只允许 0/1 次幂（结果必须无量纲或一次单位）。
 */
export function powerQuantity(base: Quantity, exponent: Quantity): ParamResult<Quantity> {
  const a = validateQuantity(base);
  if (a.ok === false)
    return a;
  const b = validateQuantity(exponent);
  if (b.ok === false)
    return b;
  if (!dimensionEquals(b.value.dimension, DIMENSIONLESS))
    return fail("dimensionMismatch", "Exponent must be dimensionless", {
      operation: "^",
      exponentDimension: dimensionLabel(b.value.dimension),
    });
  if (Object.keys(normalizeDimension(a.value.dimension)).length === 0)
    return finiteResultQuantity(Math.pow(a.value.value, b.value.value), "unitless", "^");
  if (b.value.value !== 0 && b.value.value !== 1) {
    return fail("dimensionMismatch", `Unit power ${b.value.value} is unsupported; results must be dimensionless or first-order`, {
      operation: "^",
      reason: "unsupportedUnitPower",
      dimensionLabel: dimensionLabel(a.value.dimension),
      power: b.value.value,
    });
  }
  if (b.value.value === 0)
    return succeed({ value: 1, unit: "unitless", dimension: DIMENSIONLESS });
  return succeed(a.value);
}

// =============================================================================
// 稳定摘要（cache key 组件用；非加密哈希，生产可在外层包裹 SHA-256）
// =============================================================================

function canonicalJson(value: unknown): string {
  if (Array.isArray(value))
    return `[${value.map(canonicalJson).join(",")}]`;
  if (isPlainObject(value)) {
    const keys = Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort();
    return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(",")}}`;
  }
  if (typeof value === "number" && !Number.isFinite(value))
    return "null";
  const serialized = JSON.stringify(value);
  return serialized === undefined ? "null" : serialized;
}

/**
 * 确定性 64-bit FNV-1a 摘要（16 hex）。只用于 cache/eval key 的稳定摘要；
 * 不是加密哈希、不用于安全边界。身份/审计 hash 必须由后端 SHA-256 负责。
 */
export function stableDigest(value: unknown): string {
  const text = canonicalJson(value);
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let index = 0; index < text.length; index++) {
    hash ^= BigInt(text.charCodeAt(index));
    hash = BigInt.asUintN(64, hash * prime);
  }
  return hash.toString(16).padStart(16, "0");
}

// =============================================================================
// Tolerance（全平台唯一建模/标注公差 DTO，11 类型）
// =============================================================================

export const TOLERANCE_TYPES = Object.freeze([
  "default",
  "none",
  "symmetrical",
  "deviation",
  "limits",
  "min",
  "max",
  "basic",
  "fit",
  "fitWithTolerance",
  "fitToleranceOnly",
] as const);

export type ToleranceType = (typeof TOLERANCE_TYPES)[number];

export const TOLERANCE_FIT_STANDARDS = Object.freeze(["ANSI", "ISO"] as const);
export type ToleranceFitStandard = (typeof TOLERANCE_FIT_STANDARDS)[number];

export const TOLERANCE_FIT_TYPES = Object.freeze([
  "userDefined",
  "clearance",
  "transition",
  "interference",
] as const);
export type ToleranceFitType = (typeof TOLERANCE_FIT_TYPES)[number];

/** 0..6 或 workspace（workspace 持久位置另定，见设计包 §4.6/§8）。 */
export type TolerancePrecision = number | "workspace";

export interface SimpleTolerance {
  precision: TolerancePrecision;
  type: "default" | "none" | "basic" | "min" | "max";
}

export interface SymmetricalTolerance {
  precision: TolerancePrecision;
  type: "symmetrical";
  deviation: Quantity;
}

export interface DeviationTolerance {
  precision: TolerancePrecision;
  type: "deviation" | "limits";
  upper: Quantity;
  lower: Quantity;
}

export interface FitTolerance {
  precision: TolerancePrecision;
  type: "fit" | "fitWithTolerance" | "fitToleranceOnly";
  standard: ToleranceFitStandard;
  fitType: ToleranceFitType;
  holeClass?: string;
  shaftClass?: string;
  deviation?: Quantity;
  upper?: Quantity;
  lower?: Quantity;
}

/** 唯一共享 Tolerance DTO：11 类型，判别 union；建模/标注语义。 */
export type Tolerance = SimpleTolerance | SymmetricalTolerance | DeviationTolerance | FitTolerance;

function isToleranceType(value: unknown): value is ToleranceType {
  return typeof value === "string" && (TOLERANCE_TYPES as readonly string[]).includes(value);
}

function isFitStandard(value: unknown): value is ToleranceFitStandard {
  return typeof value === "string" && (TOLERANCE_FIT_STANDARDS as readonly string[]).includes(value);
}

function isFitType(value: unknown): value is ToleranceFitType {
  return typeof value === "string" && (TOLERANCE_FIT_TYPES as readonly string[]).includes(value);
}

function toleranceFailure(field: string, reason: string, message: string, details: Readonly<Record<string, unknown>> = {}): ParamFailure {
  return fail("invalidTolerance", message, { field, reason, ...details });
}

function validateTolerancePrecision(input: unknown): ParamResult<TolerancePrecision> {
  if (input === "workspace")
    return succeed("workspace");
  if (typeof input === "number" && Number.isInteger(input) && input >= 0 && input <= 6)
    return succeed(input);
  return toleranceFailure("precision", "invalidPrecision", "Tolerance precision must be an integer 0..6 or \"workspace\"", { precision: input ?? null });
}

/** deviation/upper/lower 必须是带 length/angle 量纲的 Quantity，不是裸 number。 */
function validateToleranceQuantity(field: string, input: unknown): ParamResult<Quantity> {
  if (typeof input === "number" || !isPlainObject(input))
    return toleranceFailure(field, "quantityRequired", `Tolerance ${field} must be a Quantity, not a bare number`);
  const checked = validateQuantity(input);
  if (checked.ok === false)
    return toleranceFailure(field, checked.error.code, checked.error.message, { cause: checked.error.detail ?? {} });
  const dimension = checked.value.dimension;
  if (!dimensionEquals(dimension, LENGTH_DIMENSION) && !dimensionEquals(dimension, ANGLE_DIMENSION))
    return toleranceFailure(field, "dimensionRequired", `Tolerance ${field} must be a length or angle Quantity`, { actualDimension: dimensionLabel(dimension) });
  return succeed(checked.value);
}

function validateTolerancePair(
  upperInput: unknown,
  lowerInput: unknown,
  ordered: boolean,
): ParamResult<{ upper: Quantity; lower: Quantity }> {
  const upper = validateToleranceQuantity("upper", upperInput);
  if (upper.ok === false)
    return upper;
  const lower = validateToleranceQuantity("lower", lowerInput);
  if (lower.ok === false)
    return lower;
  if (!dimensionEquals(upper.value.dimension, lower.value.dimension))
    return toleranceFailure("lower", "dimensionMismatch", "Tolerance upper and lower must share a dimension", {
      upperDimension: dimensionLabel(upper.value.dimension),
      lowerDimension: dimensionLabel(lower.value.dimension),
    });
  if (ordered) {
    const converted = convertQuantity(lower.value, upper.value.unit);
    if (converted.ok === false)
      return toleranceFailure("lower", converted.error.code, converted.error.message);
    if (converted.value.value > upper.value.value)
      return toleranceFailure("lower", "lowerExceedsUpper", "Tolerance lower must not exceed upper", {
        upper: upper.value,
        lower: lower.value,
      });
  }
  return succeed({ upper: upper.value, lower: lower.value });
}

/**
 * 校验 11 类型 Tolerance 判别 union。
 *
 * 条件矩阵（严格解释，需 WP-06B 冻结）：
 * - default/none/basic/min/max：只允许 precision/type；
 * - symmetrical：必须有 deviation(Quantity)，禁止 upper/lower；
 * - deviation：必须有 upper+lower，禁止 deviation，不做排序约束；
 * - limits：必须有 upper+lower，禁止 deviation，且 lower <= upper；
 * - fit：必须有 standard/fitType，禁止数值；userDefined 需 hole 或 shaft，
 *   其他 fitType 需 hole+shaft；
 * - fitWithTolerance：必须有 standard/fitType + 数值（deviation 或 upper+lower），
 *   class 条件同 fit；
 * - fitToleranceOnly：必须有 standard/fitType + 数值，禁止 hole/shaft class。
 *
 * 缺字段绝不默认（尤其不默认 0）；未知字段按类型拒绝。
 */
export function validateTolerance(input: unknown): ParamResult<Tolerance> {
  if (!isPlainObject(input))
    return toleranceFailure("tolerance", "notAnObject", "Tolerance must be an object");
  const record = input;
  const type = readOwnDiscriminator(record, "type");
  if (type === INVALID_DISCRIMINATOR) {
    return toleranceFailure("type", "invalidDiscriminator", "Tolerance type must be an own enumerable data property");
  }
  if (!isToleranceType(type))
    return toleranceFailure("type", "unknownType", `Unknown tolerance type ${JSON.stringify(type)}`, { allowed: TOLERANCE_TYPES });
  if (!hasOwn(record, "precision"))
    return toleranceFailure("precision", "required", "Tolerance precision is required");
  const precision = validateTolerancePrecision(record.precision);
  if (precision.ok === false)
    return precision;
  const isFit = type === "fit" || type === "fitWithTolerance" || type === "fitToleranceOnly";

  const allowedKeys = new Set<string>(["precision", "type"]);
  if (type === "symmetrical")
    allowedKeys.add("deviation");
  if (type === "deviation" || type === "limits") {
    allowedKeys.add("upper");
    allowedKeys.add("lower");
  }
  if (isFit) {
    for (const key of ["standard", "fitType", "holeClass", "shaftClass", "deviation", "upper", "lower"])
      allowedKeys.add(key);
  }
  const unknownKey = Object.keys(record).find((key) => !allowedKeys.has(key));
  if (unknownKey !== undefined)
    return toleranceFailure(unknownKey, "unknownField", `Field ${unknownKey} is not allowed for tolerance type ${type}`);

  if (type === "default" || type === "none" || type === "basic" || type === "min" || type === "max")
    return succeed({ precision: precision.value, type });

  if (type === "symmetrical") {
    if (!hasOwn(record, "deviation"))
      return toleranceFailure("deviation", "required", "symmetrical tolerance requires deviation");
    const symmetricalDeviation = validateToleranceQuantity("deviation", record.deviation);
    if (symmetricalDeviation.ok === false)
      return symmetricalDeviation;
    return succeed({ precision: precision.value, type, deviation: symmetricalDeviation.value });
  }

  if (type === "deviation" || type === "limits") {
    if (!hasOwn(record, "upper"))
      return toleranceFailure("upper", "required", `${type} tolerance requires upper`);
    if (!hasOwn(record, "lower"))
      return toleranceFailure("lower", "required", `${type} tolerance requires lower`);
    if (hasOwn(record, "deviation"))
      return toleranceFailure("deviation", "mutuallyExclusive", `${type} tolerance does not accept deviation`);
    const pair = validateTolerancePair(record.upper, record.lower, type === "limits");
    if (pair.ok === false)
      return pair;
    return succeed({ precision: precision.value, type, upper: pair.value.upper, lower: pair.value.lower });
  }

  // fit family
  if (!hasOwn(record, "standard"))
    return toleranceFailure("standard", "required", `${type} tolerance requires standard`);
  if (!isFitStandard(record.standard))
    return toleranceFailure("standard", "invalidStandard", `Unknown fit standard ${JSON.stringify(record.standard)}`, { allowed: TOLERANCE_FIT_STANDARDS });
  if (!hasOwn(record, "fitType"))
    return toleranceFailure("fitType", "required", `${type} tolerance requires fitType`);
  if (!isFitType(record.fitType))
    return toleranceFailure("fitType", "invalidFitType", `Unknown fitType ${JSON.stringify(record.fitType)}`, { allowed: TOLERANCE_FIT_TYPES });

  for (const field of ["holeClass", "shaftClass"] as const) {
    if (hasOwn(record, field) && (typeof record[field] !== "string" || record[field] === ""))
      return toleranceFailure(field, "invalidClass", `Tolerance ${field} must be a non-empty string`);
  }

  const hasDeviation = hasOwn(record, "deviation");
  const hasUpper = hasOwn(record, "upper");
  const hasLower = hasOwn(record, "lower");
  if (hasUpper !== hasLower)
    return toleranceFailure(hasUpper ? "lower" : "upper", "required", "Tolerance upper and lower are required together");
  if (hasDeviation && hasUpper)
    return toleranceFailure("deviation", "mutuallyExclusive", "Tolerance deviation and upper/lower are mutually exclusive");

  let deviation: Quantity | undefined;
  let upper: Quantity | undefined;
  let lower: Quantity | undefined;
  if (hasDeviation) {
    const checked = validateToleranceQuantity("deviation", record.deviation);
    if (checked.ok === false)
      return checked;
    deviation = checked.value;
  }
  if (hasUpper) {
    const pair = validateTolerancePair(record.upper, record.lower, false);
    if (pair.ok === false)
      return pair;
    upper = pair.value.upper;
    lower = pair.value.lower;
  }
  const hasNumeric = deviation !== undefined || upper !== undefined;
  const hasHole = hasOwn(record, "holeClass");
  const hasShaft = hasOwn(record, "shaftClass");

  if (type === "fit") {
    if (hasNumeric)
      return toleranceFailure("deviation", "notAllowed", "fit tolerance carries classes only; use fitWithTolerance or fitToleranceOnly");
    if (record.fitType === "userDefined") {
      if (!hasHole && !hasShaft)
        return toleranceFailure("holeClass", "required", "userDefined fit requires a hole or shaft class");
    } else if (!hasHole || !hasShaft) {
      return toleranceFailure(hasHole ? "shaftClass" : "holeClass", "required", `${record.fitType} fit requires both hole and shaft classes`);
    }
  } else if (type === "fitWithTolerance") {
    if (!hasNumeric)
      return toleranceFailure("deviation", "required", "fitWithTolerance requires deviation or upper/lower tolerance");
    if (record.fitType === "userDefined") {
      if (!hasHole && !hasShaft)
        return toleranceFailure("holeClass", "required", "userDefined fitWithTolerance requires a hole or shaft class");
    } else if (!hasHole || !hasShaft) {
      return toleranceFailure(hasHole ? "shaftClass" : "holeClass", "required", `${record.fitType} fit requires both hole and shaft classes`);
    }
  } else {
    // fitToleranceOnly
    if (hasHole || hasShaft)
      return toleranceFailure(hasHole ? "holeClass" : "shaftClass", "notAllowed", "fitToleranceOnly carries tolerance only, not classes");
    if (!hasNumeric)
      return toleranceFailure("deviation", "required", "fitToleranceOnly requires deviation or upper/lower tolerance");
  }

  const canonical: Tolerance = {
    precision: precision.value,
    type,
    standard: record.standard,
    fitType: record.fitType,
    ...(hasHole ? { holeClass: record.holeClass as string } : {}),
    ...(hasShaft ? { shaftClass: record.shaftClass as string } : {}),
    ...(deviation ? { deviation } : {}),
    ...(upper ? { upper, lower } : {}),
  };
  return succeed(canonical);
}

/** 公差适用性维度种类（草图/图纸/PMI 共用同一枚举，不各域自造）。 */
export type ToleranceDimensionKind =
  | "sketch-linear-dimension"
  | "sketch-angular-dimension"
  | "drawing-dimension"
  | "pmi-dimension"
  | "single-line-distance"
  | "arc-length";

export const TOLERANCE_DIMENSION_APPLICABILITY: Readonly<Record<ToleranceDimensionKind, boolean>> = Object.freeze({
  "sketch-linear-dimension": true,
  "sketch-angular-dimension": true,
  "drawing-dimension": true,
  "pmi-dimension": true,
  "single-line-distance": false,
  "arc-length": false,
});

/** 不适用项（单线距离/弧长）拒收；未知 dimensionKind fail-closed。 */
export function validateToleranceApplicability(
  toleranceInput: unknown,
  dimensionKind: string,
): ParamResult<{ tolerance: Tolerance; dimensionKind: ToleranceDimensionKind }> {
  const tolerance = validateTolerance(toleranceInput);
  if (tolerance.ok === false)
    return tolerance;
  if (!Object.prototype.hasOwnProperty.call(TOLERANCE_DIMENSION_APPLICABILITY, dimensionKind)) {
    return fail("unsupportedDimensionKind", `Unknown tolerance applicability domain ${JSON.stringify(dimensionKind)}`, {
      dimensionKind,
      knownKinds: Object.keys(TOLERANCE_DIMENSION_APPLICABILITY),
    });
  }
  const kind = dimensionKind as ToleranceDimensionKind;
  if (TOLERANCE_DIMENSION_APPLICABILITY[kind] !== true)
    return fail("toleranceNotApplicable", `Tolerance is not applicable to ${dimensionKind}`, { dimensionKind, type: tolerance.value.type });
  return succeed({ tolerance: tolerance.value, dimensionKind: kind });
}

// =============================================================================
// 建模公差 vs solver/kernel 收敛容差（不同字段、不同语义、互相拒绝）
// =============================================================================

export const CONVERGENCE_TOLERANCE_UNITS = Object.freeze({
  solverLengthTolerance: "mm",
  solverAngleTolerance: "deg",
  kernelTolerance: "mm",
} as const);

export type ConvergenceToleranceKind = keyof typeof CONVERGENCE_TOLERANCE_UNITS;
export type ConvergenceToleranceUnit = "mm" | "deg";

/** 数值求解/内核收敛容差；不是建模/标注 Tolerance。 */
export interface ConvergenceTolerance {
  kind: ConvergenceToleranceKind;
  value: number;
  unit: ConvergenceToleranceUnit;
}

function isConvergenceToleranceKind(value: unknown): value is ConvergenceToleranceKind {
  return typeof value === "string" && Object.prototype.hasOwnProperty.call(CONVERGENCE_TOLERANCE_UNITS, value);
}

function looksLikeConvergenceTolerance(value: unknown): boolean {
  return isPlainObject(value) && isConvergenceToleranceKind(value.kind);
}

const MODELING_TOLERANCE_MARKERS = [
  "precision", "type", "deviation", "upper", "lower",
  "standard", "fitType", "holeClass", "shaftClass",
];

/**
 * 校验 solver/kernel 收敛容差。建模公差形状（type/precision/class 等）在这里
 * 显式拒绝（modelingToleranceInSolver），不得作为几何求解输入。
 */
export function validateConvergenceTolerance(
  input: unknown,
  expectedKind?: ConvergenceToleranceKind,
): ParamResult<ConvergenceTolerance> {
  if (isPlainObject(input) && MODELING_TOLERANCE_MARKERS.some((key) => hasOwn(input, key))) {
    return fail("modelingToleranceInSolver", "Modeling/annotation Tolerance cannot be used as a solver convergence tolerance", {
      suppliedType: input.type ?? null,
      expectedKind: expectedKind ?? null,
    });
  }
  if (!isPlainObject(input))
    return fail("invalidSolverTolerance", "Solver convergence tolerance must be an object", { reason: "notAnObject" });
  const unknownKey = firstUnknownKey(input, ["kind", "value", "unit"]);
  if (unknownKey !== undefined)
    return fail("invalidSolverTolerance", `Convergence tolerance does not allow field "${unknownKey}"`, { field: unknownKey, reason: "unknownField" });
  const kind = readOwnDiscriminator(input, "kind");
  if (kind === INVALID_DISCRIMINATOR) {
    return fail("invalidSolverTolerance", "Convergence tolerance kind must be an own enumerable data property", {
      field: "kind",
      reason: "invalidDiscriminator",
    });
  }
  if (!isConvergenceToleranceKind(kind))
    return fail("invalidSolverTolerance", "Convergence tolerance requires a known kind", { kind: kind ?? null, allowed: Object.keys(CONVERGENCE_TOLERANCE_UNITS) });
  if (expectedKind !== undefined && kind !== expectedKind)
    return fail("toleranceSemanticsMismatch", `Expected ${expectedKind}, received ${kind}`, { expectedKind, actualKind: kind });
  if (typeof input.value !== "number" || !Number.isFinite(input.value) || input.value <= 0)
    return fail("invalidSolverTolerance", `${kind} requires a finite positive value`, { kind, value: input.value });
  const expectedUnit = CONVERGENCE_TOLERANCE_UNITS[kind];
  if (input.unit !== expectedUnit)
    return fail("toleranceSemanticsMismatch", `${kind} requires unit ${expectedUnit}`, { kind, expectedUnit, actualUnit: input.unit ?? null });
  return succeed({ kind, value: input.value, unit: expectedUnit });
}

/**
 * cache/eval key 的公差组件。没有未限定的 `tolerance` 字段：
 * 建模公差存 digest；solver length/angle 与 kernel 各自是数值收敛容差。
 */
export interface ToleranceKeyComponents {
  modelingToleranceDigest: string | null;
  solverLengthTolerance: ConvergenceTolerance | null;
  solverAngleTolerance: ConvergenceTolerance | null;
  kernelTolerance: ConvergenceTolerance | null;
}

export interface ToleranceKeyInput {
  modelingTolerance?: unknown;
  solverLengthTolerance?: unknown;
  solverAngleTolerance?: unknown;
  kernelTolerance?: unknown;
}

export function buildToleranceKeyComponents(input: ToleranceKeyInput = {}): ParamResult<ToleranceKeyComponents> {
  const components: ToleranceKeyComponents = {
    modelingToleranceDigest: null,
    solverLengthTolerance: null,
    solverAngleTolerance: null,
    kernelTolerance: null,
  };

  if (input.modelingTolerance !== undefined && input.modelingTolerance !== null) {
    if (looksLikeConvergenceTolerance(input.modelingTolerance))
      return fail("solverToleranceInModeling", "Solver convergence tolerance cannot be used as modeling Tolerance", { kind: (input.modelingTolerance as Record<string, unknown>).kind ?? null });
    const validated = validateTolerance(input.modelingTolerance);
    if (validated.ok === false)
      return validated;
    components.modelingToleranceDigest = stableDigest(validated.value);
  }

  const slots: Array<[ConvergenceToleranceKind, unknown]> = [
    ["solverLengthTolerance", input.solverLengthTolerance],
    ["solverAngleTolerance", input.solverAngleTolerance],
    ["kernelTolerance", input.kernelTolerance],
  ];
  for (const [kind, value] of slots) {
    if (value === undefined || value === null)
      continue;
    const checked = validateConvergenceTolerance(value, kind);
    if (checked.ok === false)
      return checked;
    components[kind] = checked.value;
  }

  return succeed(components);
}

// =============================================================================
// 持久表达式 / EvalResult / Any / ParamValue
// =============================================================================

/** 表达式长度上限（与 v1 求值器一致）。 */
export const MAX_EXPRESSION_LENGTH = 1024;

/**
 * 持久表达式：`text` 是设计意图（持久），parserVersion 选择 reader；
 * AST 是派生、可重算，不在 params 中持久化。旧 v1 表达式保持 parserVersion:1，
 * 不得被 v2 静默重解释。
 */
export interface PersistedExpression {
  text: string;
  parserVersion: 1 | 2;
  sourceHash?: string;
  expectedDimension?: Dimension;
  defaultUnit?: Unit;
}

const PERSISTED_EXPRESSION_KEYS = ["text", "parserVersion", "sourceHash", "expectedDimension", "defaultUnit"] as const;

/**
 * 校验持久表达式形态：
 * - 文本非空、长度 ≤ 1024；
 * - parserVersion 只接受 1/2，未知高版本 PARAMS_VERSION_UNSUPPORTED；
 * - 拒绝 `ast`/`astJson`（AST 不是持久事实）；
 * - expectedDimension 必须是无量纲或一次单量；defaultUnit 必须与它同量纲。
 */
export function validatePersistedExpression(input: unknown): ParamResult<PersistedExpression> {
  if (!isPlainObject(input))
    return fail("invalidField", "Persisted expression must be an object", { field: "expr", reason: "notAnObject" });
  const record = input;
  if (hasOwn(record, "ast") || hasOwn(record, "astJson")) {
    return fail("invalidField", "Persisted expressions store text, not AST; the AST is derived and may not be persisted", {
      field: "expr",
      reason: "astNotPersisted",
    });
  }
  const unknownKey = firstUnknownKey(record, PERSISTED_EXPRESSION_KEYS);
  if (unknownKey !== undefined)
    return fail("invalidField", `Persisted expression does not allow field "${unknownKey}"`, { field: "expr", reason: "unknownField", key: unknownKey });
  const text = readOwnDataField(record, "text");
  if (text === INVALID_OWN_FIELD)
    return requiredFieldFailure("expr.text", "invalidDiscriminator");
  if (typeof text !== "string")
    return fail("invalidField", "Persisted expression requires text", { field: "expr.text", reason: "required" });
  if (text.trim() === "")
    return fail("empty", "Expression is empty", { field: "expr.text" });
  if (text.length > MAX_EXPRESSION_LENGTH)
    return fail("lengthLimit", `Expression exceeds ${MAX_EXPRESSION_LENGTH} characters`, { field: "expr.text", limit: MAX_EXPRESSION_LENGTH });
  const parserVersion = readOwnDiscriminator(record, "parserVersion");
  if (parserVersion === INVALID_DISCRIMINATOR) {
    return fail("invalidField", "Expression parserVersion must be an own enumerable data property", {
      field: "expr.parserVersion",
      reason: "invalidDiscriminator",
    });
  }
  if (parserVersion === undefined)
    return fail("invalidField", "Persisted expression requires parserVersion", { field: "expr.parserVersion", reason: "required" });
  if (parserVersion !== 1 && parserVersion !== 2) {
    return fail("PARAMS_VERSION_UNSUPPORTED", `Unsupported expression parserVersion ${JSON.stringify(parserVersion)}`, {
      field: "expr.parserVersion",
      parserVersion: parserVersion ?? null,
      supported: [1, 2],
    });
  }
  const sourceHash = readOwnDataField(record, "sourceHash");
  if (sourceHash === INVALID_OWN_FIELD)
    return requiredFieldFailure("expr.sourceHash", "invalidDiscriminator");
  if (sourceHash !== undefined && (typeof sourceHash !== "string" || sourceHash === ""))
    return fail("invalidField", "Expression sourceHash must be a non-empty string", { field: "expr.sourceHash", reason: "invalidSourceHash" });

  let expectedDimension: Dimension | undefined;
  if (hasOwn(record, "expectedDimension")) {
    const checked = validateDimension(record.expectedDimension);
    if (checked.ok === false)
      return checked;
    if (!dimensionIsSupported(checked.value)) {
      return fail("unsupportedDimensionKind", `Unsupported expectedDimension ${dimensionLabel(checked.value)}`, {
        field: "expr.expectedDimension",
        dimension: checked.value,
      });
    }
    expectedDimension = checked.value;
  }

  let defaultUnit: Unit | undefined;
  if (hasOwn(record, "defaultUnit")) {
    const checked = normalizeUnitSymbol(record.defaultUnit);
    if (checked.ok === false)
      return checked;
    const info = getUnitInfo(checked.value);
    if (expectedDimension !== undefined && info && !dimensionEquals(info.dimension, expectedDimension)) {
      return fail("dimensionMismatch", "Expression defaultUnit does not match expectedDimension", {
        field: "expr.defaultUnit",
        expectedDimension: dimensionLabel(expectedDimension),
        unitDimension: dimensionLabel(info.dimension),
      });
    }
    defaultUnit = checked.value;
  }

  return succeed({
    text,
    parserVersion,
    ...(sourceHash !== undefined ? { sourceHash: sourceHash as string } : {}),
    ...(expectedDimension !== undefined ? { expectedDimension } : {}),
    ...(defaultUnit !== undefined ? { defaultUnit } : {}),
  });
}

export type EvalValidity = "valid" | "invalid" | "stale";

export interface EvalWarning {
  code: string;
  readonly [key: string]: unknown;
}

export interface EvalSuccess {
  ok: true;
  value: Quantity;
  validity: "valid";
  dependsOn: readonly string[];
  revision: string;
  warnings?: readonly EvalWarning[];
}

/** 失败是合法持久状态：结构化错误 + validity，但绝不携带 value。 */
export interface EvalFailure {
  ok: false;
  error: ParamError;
  validity: "invalid" | "stale";
  dependsOn: readonly string[];
  revision: string;
}

export type EvalResult = EvalSuccess | EvalFailure;

export interface EvalSuccessOptions {
  dependsOn?: readonly string[];
  revision?: string;
  warnings?: readonly EvalWarning[];
}

export interface EvalFailureOptions {
  validity?: "invalid" | "stale";
  dependsOn?: readonly string[];
  revision?: string;
}

export function makeEvalSuccess(value: Quantity, options: EvalSuccessOptions = {}): EvalSuccess {
  return {
    ok: true,
    value,
    validity: "valid",
    dependsOn: options.dependsOn ?? [],
    revision: options.revision ?? "params-unpinned",
    ...(options.warnings !== undefined ? { warnings: options.warnings } : {}),
  };
}

export function makeEvalFailure(error: ParamError, options: EvalFailureOptions = {}): EvalFailure {
  return {
    ok: false,
    error,
    validity: options.validity ?? "invalid",
    dependsOn: options.dependsOn ?? [],
    revision: options.revision ?? "params-unpinned",
  };
}

function validateDependsOn(input: unknown): ParamResult<readonly string[]> {
  if (!Array.isArray(input))
    return fail("invalidField", "EvalResult dependsOn must be an array", { field: "dependsOn", reason: "notArray" });
  for (const name of input) {
    if (typeof name !== "string" || name === "")
      return fail("invalidField", "EvalResult dependsOn entries must be non-empty strings", { field: "dependsOn", reason: "invalidEntry" });
  }
  return succeed(input as readonly string[]);
}

function validateRevision(input: unknown): ParamResult<string> {
  if (typeof input !== "string" || input === "")
    return fail("invalidField", "EvalResult revision must be a non-empty string", { field: "revision", reason: "required" });
  return succeed(input);
}

function validateParamErrorShape(input: unknown): ParamResult<ParamError> {
  if (!isPlainObject(input))
    return fail("invalidField", "EvalResult error must be an object", { field: "error", reason: "notAnObject" });
  const code = readOwnDataField(input, "code");
  if (code === INVALID_OWN_FIELD)
    return requiredFieldFailure("error.code", "invalidDiscriminator");
  if (typeof code !== "string" || code === "")
    return fail("invalidField", "EvalResult error requires a code", { field: "error.code", reason: "required" });
  const message = readOwnDataField(input, "message");
  if (message === INVALID_OWN_FIELD)
    return requiredFieldFailure("error.message", "invalidDiscriminator");
  if (typeof message !== "string")
    return fail("invalidField", "EvalResult error requires a message", { field: "error.message", reason: "required" });
  const error: ParamError = { code: code as ParamErrorCode, message };
  const position = readOwnDataField(input, "position");
  if (position === INVALID_OWN_FIELD)
    return requiredFieldFailure("error.position", "invalidDiscriminator");
  if (position !== undefined) {
    if (typeof position !== "number" || !Number.isInteger(position) || position < 0)
      return fail("invalidField", "EvalResult error position must be a non-negative integer", { field: "error.position", reason: "invalidPosition" });
    error.position = position;
  }
  const detail = readOwnDataField(input, "detail");
  if (detail === INVALID_OWN_FIELD)
    return requiredFieldFailure("error.detail", "invalidDiscriminator");
  if (detail !== undefined) {
    if (!isPlainObject(detail))
      return fail("invalidField", "EvalResult error detail must be an object", { field: "error.detail", reason: "notAnObject" });
    error.detail = detail;
  }
  const attributedVariable = readOwnDataField(input, "attributedVariable");
  if (attributedVariable === INVALID_OWN_FIELD)
    return requiredFieldFailure("error.attributedVariable", "invalidDiscriminator");
  if (attributedVariable !== undefined) {
    if (typeof attributedVariable !== "string")
      return fail("invalidField", "EvalResult attributedVariable must be a string", { field: "error.attributedVariable", reason: "invalid" });
    error.attributedVariable = attributedVariable;
  }
  const referenceChain = readOwnDataField(input, "referenceChain");
  if (referenceChain === INVALID_OWN_FIELD)
    return requiredFieldFailure("error.referenceChain", "invalidDiscriminator");
  if (referenceChain !== undefined) {
    if (!Array.isArray(referenceChain) || referenceChain.some((name) => typeof name !== "string"))
      return fail("invalidField", "EvalResult error referenceChain must be a string array", { field: "error.referenceChain", reason: "invalid" });
    error.referenceChain = referenceChain as readonly string[];
  }
  return succeed(error);
}

/**
 * 校验 EvalResult JSON 形状。`ok:false` 携带 `value`（哪怕是 0）会被显式拒绝：
 * 失败不得伪装成 0 值成功。
 */
export function validateEvalResult(input: unknown): ParamResult<EvalResult> {
  if (!isPlainObject(input))
    return fail("invalidField", "EvalResult must be an object", { field: "result", reason: "notAnObject" });
  const record = input;
  const ok = readOwnDataField(record, "ok");
  if (ok === INVALID_OWN_FIELD)
    return requiredFieldFailure("result.ok", "invalidDiscriminator");
  if (ok === true) {
    const unknownKey = firstUnknownKey(record, ["ok", "value", "validity", "dependsOn", "revision", "warnings"]);
    if (unknownKey !== undefined)
      return fail("invalidField", `EvalResult does not allow field "${unknownKey}"`, { field: "result", reason: "unknownField", key: unknownKey });
    const rawValue = readOwnDataField(record, "value");
    if (rawValue === INVALID_OWN_FIELD)
      return requiredFieldFailure("result.value", "invalidDiscriminator");
    if (rawValue === undefined)
      return fail("invalidField", "Successful EvalResult requires value", { field: "result.value", reason: "required" });
    const value = validateQuantity(rawValue);
    if (value.ok === false)
      return value;
    const validity = readOwnDataField(record, "validity");
    if (validity === INVALID_OWN_FIELD)
      return requiredFieldFailure("result.validity", "invalidDiscriminator");
    if (validity !== "valid")
      return fail("invalidField", "Successful EvalResult validity must be \"valid\"", { field: "result.validity", reason: "invalid" });
    const dependsOnRaw = readOwnDataField(record, "dependsOn");
    if (dependsOnRaw === INVALID_OWN_FIELD)
      return requiredFieldFailure("result.dependsOn", "invalidDiscriminator");
    const dependsOn = validateDependsOn(dependsOnRaw);
    if (dependsOn.ok === false)
      return dependsOn;
    const revisionRaw = readOwnDataField(record, "revision");
    if (revisionRaw === INVALID_OWN_FIELD)
      return requiredFieldFailure("result.revision", "invalidDiscriminator");
    const revision = validateRevision(revisionRaw);
    if (revision.ok === false)
      return revision;
    let warnings: readonly EvalWarning[] | undefined;
    const warningsRaw = readOwnDataField(record, "warnings");
    if (warningsRaw === INVALID_OWN_FIELD)
      return requiredFieldFailure("result.warnings", "invalidDiscriminator");
    if (warningsRaw !== undefined) {
      if (!Array.isArray(warningsRaw))
        return fail("invalidField", "EvalResult warnings must be an array", { field: "result.warnings", reason: "notArray" });
      warnings = warningsRaw as readonly EvalWarning[];
    }
    return succeed({
      ok: true,
      value: value.value,
      validity: "valid",
      dependsOn: dependsOn.value,
      revision: revision.value,
      ...(warnings !== undefined ? { warnings } : {}),
    });
  }
  if (ok === false) {
    const valueOnFailure = readOwnDataField(record, "value");
    if (valueOnFailure === INVALID_OWN_FIELD)
      return requiredFieldFailure("result.value", "invalidDiscriminator");
    if (valueOnFailure !== undefined) {
      return fail("invalidField", "Failed EvalResult must not carry a value (no zero fallback)", {
        field: "result.value",
        reason: "valueOnFailedResult",
      });
    }
    const unknownKey = firstUnknownKey(record, ["ok", "error", "validity", "dependsOn", "revision"]);
    if (unknownKey !== undefined)
      return fail("invalidField", `Failed EvalResult does not allow field "${unknownKey}"`, { field: "result", reason: "unknownField", key: unknownKey });
    const validity = readOwnDataField(record, "validity");
    if (validity === INVALID_OWN_FIELD)
      return requiredFieldFailure("result.validity", "invalidDiscriminator");
    if (validity !== "invalid" && validity !== "stale")
      return fail("invalidField", "Failed EvalResult validity must be invalid or stale", { field: "result.validity", reason: "invalid" });
    const errorRaw = readOwnDataField(record, "error");
    if (errorRaw === INVALID_OWN_FIELD)
      return requiredFieldFailure("result.error", "invalidDiscriminator");
    const error = validateParamErrorShape(errorRaw);
    if (error.ok === false)
      return error;
    const dependsOnRaw = readOwnDataField(record, "dependsOn");
    if (dependsOnRaw === INVALID_OWN_FIELD)
      return requiredFieldFailure("result.dependsOn", "invalidDiscriminator");
    const dependsOn = validateDependsOn(dependsOnRaw);
    if (dependsOn.ok === false)
      return dependsOn;
    const revisionRaw = readOwnDataField(record, "revision");
    if (revisionRaw === INVALID_OWN_FIELD)
      return requiredFieldFailure("result.revision", "invalidDiscriminator");
    const revision = validateRevision(revisionRaw);
    if (revision.ok === false)
      return revision;
    return succeed({
      ok: false,
      error: error.value,
      validity,
      dependsOn: dependsOn.value,
      revision: revision.value,
    });
  }
  return fail("invalidField", "EvalResult requires boolean ok", { field: "result.ok", reason: "required" });
}

// =============================================================================
// Any（P-1=A）：legacy 只读透传，永不数值
// =============================================================================

/**
 * Any 读取/求值投影标记。`legacyReadOnly` 只是运行时投影，**不是** BIS
 * `VariableRow.tombstoneState` 的第四个枚举值（见 `VARIABLE_ROW_TOMBSTONE_STATES`）。
 */
export type LegacyReadOnlyProjection = "legacyReadOnly";

/** Any 的只读透传值：不是 Quantity，也不得被数值服务消费。 */
export interface AnyReadonlyValue {
  kind: "any-readonly";
  readable: true;
  numeric: false;
  /** 读取/求值投影；不得写入 BIS tombstoneState。 */
  projection: LegacyReadOnlyProjection;
  /** 持久 token 仍为 legacy `"any"`，内部 `any-readonly` 不回写。 */
  persistedType: "any";
  value: unknown;
}

export function createAnyReadonlyValue(value: unknown): AnyReadonlyValue {
  return {
    kind: "any-readonly",
    readable: true,
    numeric: false,
    projection: "legacyReadOnly",
    persistedType: "any",
    value,
  };
}

export function isAnyReadonlyValue(value: unknown): value is AnyReadonlyValue {
  return isPlainObject(value) && value.kind === "any-readonly" && value.numeric === false;
}

/**
 * 规范化的 Any 非数值错误：`code:"unsupportedType"`，
 * `detail.kind:"anyNotNumeric"`，并保留 legacy 兼容的
 * `detail.reason:"AnyIsNotNumeric"`。所有数值上下文（变量解析、表达式、
 * 尺寸/字段、query numeric、solver 输入）统一使用该错误，绝不回退 0。
 */
export function anyNotNumericError(variable?: string): ParamError {
  const detail: Record<string, unknown> = {
    kind: "anyNotNumeric",
    reason: "AnyIsNotNumeric",
    type: "any-readonly",
  };
  if (variable !== undefined)
    detail.variable = variable;
  return {
    code: "unsupportedType",
    message:
      variable === undefined
        ? "Variable type Any is read-only passthrough and is never numeric"
        : `Variable ${variable} has type Any (read-only passthrough) and is never numeric`,
    detail,
  };
}

/**
 * BIS `VariableRow.tombstoneState` 词表（BIS 设计）。`legacyReadOnly` 是 Any
 * 行的读取/求值投影，不是持久状态；不得作为第四项写入。
 */
export const VARIABLE_ROW_TOMBSTONE_STATES = Object.freeze([
  "active",
  "tombstoned",
  "legacyUnresolved",
] as const);

export type VariableRowTombstoneState = (typeof VARIABLE_ROW_TOMBSTONE_STATES)[number];

/** 校验持久 tombstoneState；`legacyReadOnly` 作为第四枚举显式拒绝。 */
export function validateVariableRowTombstoneState(input: unknown): ParamResult<VariableRowTombstoneState> {
  if (typeof input === "string" && (VARIABLE_ROW_TOMBSTONE_STATES as readonly string[]).includes(input))
    return succeed(input as VariableRowTombstoneState);
  if (input === "legacyReadOnly") {
    return fail(
      "invalidField",
      "legacyReadOnly is the read/eval projection for legacy Any rows, not a persisted tombstoneState",
      { field: "tombstoneState", reason: "legacyReadOnlyIsProjection" },
    );
  }
  return fail("invalidField", `Unknown VariableRow tombstoneState ${JSON.stringify(input)}`, {
    field: "tombstoneState",
    reason: "unknownTombstoneState",
    allowed: VARIABLE_ROW_TOMBSTONE_STATES,
  });
}

/**
 * 从成功 EvalResult 提取数值；失败或 Any 只读值返回 null。
 * 绝不返回 0 作为错误兜底（合法的 0 值仍返回 0）。
 */
export function numericValueOrNull(input: EvalResult | AnyReadonlyValue | null | undefined): number | null {
  if (!input || typeof input !== "object")
    return null;
  if (isAnyReadonlyValue(input))
    return null;
  if (input.ok !== true)
    return null;
  const quantity = validateQuantity(input.value);
  if (quantity.ok === false || !Number.isFinite(quantity.value.value))
    return null;
  return quantity.value.value;
}

/** 不透明持久引用；具体 PersistentRef union 由 identity 模块（ADR-MAP-03）收紧。 */
export interface OpaquePersistentRef {
  kind: string;
  readonly [key: string]: unknown;
}

/** 不透明 QuerySpec；执行/解析归 ADR-MAP-06，本模块不 import query 模块以避免循环。 */
export interface OpaqueQuerySpec {
  kind: string;
  readonly [key: string]: unknown;
}

export interface QuerySpecRefLike {
  queryVersion: number;
  query: OpaqueQuerySpec;
}

export function validateOpaquePersistentRef(input: unknown): ParamResult<OpaquePersistentRef> {
  if (!isPlainObject(input))
    return fail("invalidField", "Persistent reference must be an opaque plain object, not a local int/string", { field: "reference", reason: "notAnObject" });
  const kind = readOwnDiscriminator(input, "kind");
  if (kind === INVALID_DISCRIMINATOR) {
    return fail("invalidField", "Persistent reference kind must be an own enumerable data property", {
      field: "reference.kind",
      reason: "invalidDiscriminator",
    });
  }
  if (typeof kind !== "string" || kind.trim() === "")
    return fail("invalidField", "Persistent reference requires a non-empty kind", { field: "reference.kind", reason: "required" });
  return succeed(input as unknown as OpaquePersistentRef);
}

export function validateOpaqueQuerySpec(input: unknown): ParamResult<OpaqueQuerySpec> {
  if (!isPlainObject(input))
    return fail("invalidQuery", "QuerySpec must be an opaque plain object", { reason: "notAnObject" });
  const kind = readOwnDiscriminator(input, "kind");
  if (kind === INVALID_DISCRIMINATOR) {
    return fail("invalidQuery", "QuerySpec kind must be an own enumerable data property", {
      field: "query.kind",
      reason: "invalidDiscriminator",
    });
  }
  if (typeof kind !== "string" || kind.trim() === "")
    return fail("invalidQuery", "QuerySpec requires a non-empty kind", { reason: "missingKind" });
  return succeed(input as unknown as OpaqueQuerySpec);
}

function validateQuerySpecRef(input: unknown): ParamResult<QuerySpecRefLike> {
  if (!isPlainObject(input))
    return fail("invalidQuery", "QuerySpecRef must be an object", { reason: "notAnObject" });
  const unknownKey = firstUnknownKey(input, ["queryVersion", "query"]);
  if (unknownKey !== undefined)
    return fail("invalidQuery", `QuerySpecRef does not allow field "${unknownKey}"`, { reason: "unknownField", key: unknownKey });
  const queryVersion = readOwnDataField(input, "queryVersion");
  if (queryVersion === INVALID_OWN_FIELD)
    return requiredFieldFailure("query.queryVersion", "invalidDiscriminator");
  if (typeof queryVersion !== "number" || !Number.isInteger(queryVersion) || queryVersion < 0)
    return fail("invalidQuery", "QuerySpecRef queryVersion must be a non-negative integer", { reason: "invalidQueryVersion" });
  const queryValue = readOwnDataField(input, "query");
  if (queryValue === INVALID_OWN_FIELD)
    return requiredFieldFailure("query.query", "invalidDiscriminator");
  const query = validateOpaqueQuerySpec(queryValue);
  if (query.ok === false)
    return query;
  return succeed({ queryVersion, query: query.value });
}

/**
 * 统一参数代数（ADR-MAP-04 §2.1）。数值字段新写优先 quantity/expression；
 * number 仅用于字段默认单位下的裸值/legacy 适配。
 */
export type ParamValue =
  | { kind: "number"; value: number; unit?: Unit; dimension?: Dimension }
  | { kind: "expression"; expr: PersistedExpression; result: EvalResult }
  | { kind: "quantity"; value: Quantity }
  | { kind: "boolean"; value: boolean }
  | { kind: "enum"; value: string; enumId?: string }
  | { kind: "string"; value: string }
  | { kind: "reference"; value: OpaquePersistentRef }
  | { kind: "query"; value: QuerySpecRefLike }
  | { kind: "array"; items: readonly ParamValue[]; ordered: boolean }
  | { kind: "tolerance"; value: Tolerance };

function validateParamNumber(record: Record<string, unknown>): ParamResult<ParamValue> {
  const unknownKey = firstUnknownKey(record, ["kind", "value", "unit", "dimension"]);
  if (unknownKey !== undefined)
    return fail("invalidField", `ParamValue(number) does not allow field "${unknownKey}"`, { field: "param", reason: "unknownField", key: unknownKey });
  const value = readOwnDataField(record, "value");
  if (value === INVALID_OWN_FIELD)
    return requiredFieldFailure("param.value", "invalidDiscriminator");
  if (typeof value !== "number" || !Number.isFinite(value))
    return fail("nonFinite", "ParamValue(number) requires a finite number", { field: "param.value" });
  let unit: Unit | undefined;
  if (hasOwn(record, "unit")) {
    const checked = normalizeUnitSymbol(record.unit);
    if (checked.ok === false)
      return checked;
    unit = checked.value;
  }
  let dimension: Dimension | undefined;
  if (hasOwn(record, "dimension")) {
    const checked = validateDimension(record.dimension);
    if (checked.ok === false)
      return checked;
    if (!dimensionIsSupported(checked.value))
      return fail("unsupportedDimensionKind", `Unsupported ParamValue dimension ${dimensionLabel(checked.value)}`, { field: "param.dimension" });
    dimension = checked.value;
  }
  if (unit !== undefined && dimension !== undefined) {
    const info = getUnitInfo(unit);
    if (info && !dimensionEquals(info.dimension, dimension))
      return fail("dimensionMismatch", "ParamValue number unit and dimension disagree", {
        field: "param",
        unitDimension: dimensionLabel(info.dimension),
        declaredDimension: dimensionLabel(dimension),
      });
  }
  return succeed({
    kind: "number",
    value,
    ...(unit !== undefined ? { unit } : {}),
    ...(dimension !== undefined ? { dimension } : {}),
  });
}

function validateParamExpression(record: Record<string, unknown>): ParamResult<ParamValue> {
  const unknownKey = firstUnknownKey(record, ["kind", "expr", "result"]);
  if (unknownKey !== undefined)
    return fail("invalidField", `ParamValue(expression) does not allow field "${unknownKey}"`, { field: "param", reason: "unknownField", key: unknownKey });
  const exprValue = readOwnDataField(record, "expr");
  const resultValue = readOwnDataField(record, "result");
  if (exprValue === INVALID_OWN_FIELD || resultValue === INVALID_OWN_FIELD)
    return requiredFieldFailure("param.expr", "invalidDiscriminator");
  if (exprValue === undefined || resultValue === undefined)
    return fail("invalidField", "ParamValue(expression) requires expr and result", { field: "param", reason: "required" });
  const expr = validatePersistedExpression(exprValue);
  if (expr.ok === false)
    return expr;
  const result = validateEvalResult(resultValue);
  if (result.ok === false)
    return result;
  if (expr.value.expectedDimension !== undefined && result.value.ok) {
    if (!dimensionEquals(expr.value.expectedDimension, result.value.value.dimension)) {
      return fail("dimensionMismatch", "Expression result dimension does not match expectedDimension", {
        field: "param.expr.expectedDimension",
        expectedDimension: dimensionLabel(expr.value.expectedDimension),
        actualDimension: dimensionLabel(result.value.value.dimension),
      });
    }
  }
  return succeed({ kind: "expression", expr: expr.value, result: result.value });
}

/**
 * 校验任意 JSON 形状的 ParamValue。判别 union 严格：
 * - number：有限数值；unit/dimension 可选，但二者必须一致；
 * - expression：持久文本 + 派生 EvalResult（失败结果合法，但必须 ok:false）；
 * - reference：只能是不透明持久引用对象（拒绝局部 int/字符串）；
 * - query：QuerySpecRefLike（不展开为静态集合）；
 * - array：ordered 显式；
 * - tolerance：唯一共享 Tolerance DTO。
 */
export function validateParamValue(input: unknown): ParamResult<ParamValue> {
  if (!isPlainObject(input))
    return fail("invalidField", "ParamValue must be a plain object", { field: "param", reason: "notAnObject" });
  const record = input;
  const kind = readOwnDiscriminator(record, "kind");
  if (kind === INVALID_DISCRIMINATOR) {
    return fail("invalidField", "ParamValue kind must be an own enumerable data property", {
      field: "param.kind",
      reason: "invalidDiscriminator",
    });
  }
  if (typeof kind !== "string")
    return fail("invalidField", "ParamValue requires kind", { field: "param.kind", reason: "required" });
  switch (kind) {
    case "number":
      return validateParamNumber(record);
    case "expression":
      return validateParamExpression(record);
    case "quantity": {
      const unknownKey = firstUnknownKey(record, ["kind", "value"]);
      if (unknownKey !== undefined)
        return fail("invalidField", `ParamValue(quantity) does not allow field "${unknownKey}"`, { field: "param", reason: "unknownField", key: unknownKey });
      const rawValue = readOwnDataField(record, "value");
      if (rawValue === INVALID_OWN_FIELD)
        return requiredFieldFailure("param.value", "invalidDiscriminator");
      if (rawValue === undefined)
        return requiredFieldFailure("param.value", "required");
      const value = validateQuantity(rawValue);
      if (value.ok === false)
        return value;
      return succeed({ kind: "quantity", value: value.value });
    }
    case "boolean": {
      const unknownKey = firstUnknownKey(record, ["kind", "value"]);
      if (unknownKey !== undefined)
        return fail("invalidField", `ParamValue(boolean) does not allow field "${unknownKey}"`, { field: "param", reason: "unknownField", key: unknownKey });
      const value = readOwnDataField(record, "value");
      if (value === INVALID_OWN_FIELD)
        return requiredFieldFailure("param.value", "invalidDiscriminator");
      if (typeof value !== "boolean")
        return fail("invalidField", "ParamValue(boolean) requires a boolean", { field: "param.value" });
      return succeed({ kind: "boolean", value });
    }
    case "enum": {
      const unknownKey = firstUnknownKey(record, ["kind", "value", "enumId"]);
      if (unknownKey !== undefined)
        return fail("invalidField", `ParamValue(enum) does not allow field "${unknownKey}"`, { field: "param", reason: "unknownField", key: unknownKey });
      const value = readOwnDataField(record, "value");
      if (value === INVALID_OWN_FIELD)
        return requiredFieldFailure("param.value", "invalidDiscriminator");
      if (typeof value !== "string" || value === "")
        return fail("invalidField", "ParamValue(enum) requires a non-empty string value", { field: "param.value" });
      const enumId = readOwnDataField(record, "enumId");
      if (enumId === INVALID_OWN_FIELD)
        return requiredFieldFailure("param.enumId", "invalidDiscriminator");
      if (enumId !== undefined && (typeof enumId !== "string" || enumId === ""))
        return fail("invalidField", "ParamValue(enum) enumId must be a non-empty string", { field: "param.enumId" });
      return succeed({
        kind: "enum",
        value,
        ...(enumId !== undefined ? { enumId: enumId as string } : {}),
      });
    }
    case "string": {
      const unknownKey = firstUnknownKey(record, ["kind", "value"]);
      if (unknownKey !== undefined)
        return fail("invalidField", `ParamValue(string) does not allow field "${unknownKey}"`, { field: "param", reason: "unknownField", key: unknownKey });
      const value = readOwnDataField(record, "value");
      if (value === INVALID_OWN_FIELD)
        return requiredFieldFailure("param.value", "invalidDiscriminator");
      if (typeof value !== "string")
        return fail("invalidField", "ParamValue(string) requires a string", { field: "param.value" });
      return succeed({ kind: "string", value });
    }
    case "reference": {
      const unknownKey = firstUnknownKey(record, ["kind", "value"]);
      if (unknownKey !== undefined)
        return fail("invalidField", `ParamValue(reference) does not allow field "${unknownKey}"`, { field: "param", reason: "unknownField", key: unknownKey });
      const rawValue = readOwnDataField(record, "value");
      if (rawValue === INVALID_OWN_FIELD)
        return requiredFieldFailure("param.value", "invalidDiscriminator");
      if (rawValue === undefined)
        return requiredFieldFailure("param.value", "required");
      const value = validateOpaquePersistentRef(rawValue);
      if (value.ok === false)
        return value;
      return succeed({ kind: "reference", value: value.value });
    }
    case "query": {
      const unknownKey = firstUnknownKey(record, ["kind", "value"]);
      if (unknownKey !== undefined)
        return fail("invalidField", `ParamValue(query) does not allow field "${unknownKey}"`, { field: "param", reason: "unknownField", key: unknownKey });
      const rawValue = readOwnDataField(record, "value");
      if (rawValue === INVALID_OWN_FIELD)
        return requiredFieldFailure("param.value", "invalidDiscriminator");
      if (rawValue === undefined)
        return requiredFieldFailure("param.value", "required");
      const value = validateQuerySpecRef(rawValue);
      if (value.ok === false)
        return value;
      return succeed({ kind: "query", value: value.value });
    }
    case "array": {
      const unknownKey = firstUnknownKey(record, ["kind", "items", "ordered"]);
      if (unknownKey !== undefined)
        return fail("invalidField", `ParamValue(array) does not allow field "${unknownKey}"`, { field: "param", reason: "unknownField", key: unknownKey });
      const itemsValue = readOwnDataField(record, "items");
      const orderedValue = readOwnDataField(record, "ordered");
      if (itemsValue === INVALID_OWN_FIELD || orderedValue === INVALID_OWN_FIELD)
        return requiredFieldFailure("param.items", "invalidDiscriminator");
      if (!Array.isArray(itemsValue))
        return fail("invalidField", "ParamValue(array) requires items array", { field: "param.items", reason: "required" });
      if (typeof orderedValue !== "boolean")
        return fail("invalidField", "ParamValue(array) requires explicit ordered", { field: "param.ordered", reason: "required" });
      const items: ParamValue[] = [];
      for (const item of itemsValue) {
        const checked = validateParamValue(item);
        if (checked.ok === false)
          return checked;
        items.push(checked.value);
      }
      return succeed({ kind: "array", items, ordered: orderedValue });
    }
    case "tolerance": {
      const unknownKey = firstUnknownKey(record, ["kind", "value"]);
      if (unknownKey !== undefined)
        return fail("invalidField", `ParamValue(tolerance) does not allow field "${unknownKey}"`, { field: "param", reason: "unknownField", key: unknownKey });
      const rawValue = readOwnDataField(record, "value");
      if (rawValue === INVALID_OWN_FIELD)
        return requiredFieldFailure("param.value", "invalidDiscriminator");
      if (rawValue === undefined)
        return requiredFieldFailure("param.value", "required");
      const value = validateTolerance(rawValue);
      if (value.ok === false)
        return value;
      return succeed({ kind: "tolerance", value: value.value });
    }
    case "any":
    case "any-readonly": {
      const error = anyNotNumericError();
      error.detail = { ...(error.detail ?? {}), field: "param.kind", authored: kind };
      return { ok: false, error };
    }
    default:
      return fail("invalidField", `Unknown ParamValue kind ${JSON.stringify(kind)}`, { field: "param.kind", reason: "unknownKind" });
  }
}

// =============================================================================
// 变量行 / 查询变量行（Any = any-readonly，永不数值化）
// =============================================================================

export const VARIABLE_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

/** 变量名文法：`[A-Za-z_][A-Za-z0-9_]*`，大小写敏感，不得以数字开头。 */
export function validateVariableName(name: unknown): ParamResult<string> {
  if (typeof name !== "string" || !VARIABLE_NAME_PATTERN.test(name)) {
    return fail("invalidName", `Invalid variable name ${JSON.stringify(name)}; expected [A-Za-z_][A-Za-z0-9_]*`, {
      name: name ?? null,
      pattern: "[A-Za-z_][A-Za-z0-9_]*",
    });
  }
  return succeed(name);
}

export type LegacyVariableType = "length" | "angle" | "number" | "any";

/**
 * 新写入的变量类型。legacy `any` 规范化为 `any-readonly`：
 * 可读/透传，但数值参数服务不消费它（ADR-MAP-04 §2.4，redteam P-1 方向）。
 */
export type ParamVariableType = "length" | "angle" | "number" | "any-readonly";

export function normalizeVariableType(input: unknown): ParamResult<ParamVariableType> {
  if (input === "length" || input === "angle" || input === "number" || input === "any-readonly")
    return succeed(input);
  if (input === "any")
    return succeed("any-readonly");
  return fail("unsupportedType", `Unsupported variable type ${JSON.stringify(input)}`, { type: input ?? null });
}

/** 数值求值前置：Any 只读类型显式 unsupported，绝不按 number 求值。 */
export function validateNumericVariableType(input: unknown): ParamResult<"length" | "angle" | "number"> {
  const normalized = normalizeVariableType(input);
  if (normalized.ok === false)
    return normalized;
  if (normalized.value === "any-readonly")
    return { ok: false, error: anyNotNumericError() };
  return succeed(normalized.value);
}

export function isNumericVariableType(type: ParamVariableType): boolean {
  return type === "length" || type === "angle" || type === "number";
}

/** Any 只读类型没有数值量纲（返回 undefined），不能被当作无量纲 number。 */
export function variableTypeDimension(type: ParamVariableType): Dimension | undefined {
  switch (type) {
    case "length":
      return LENGTH_DIMENSION;
    case "angle":
      return ANGLE_DIMENSION;
    case "number":
      return DIMENSIONLESS;
    default:
      return undefined;
  }
}

/** 参数/查询变量行版本：reader 支持 1/2；未知高版本 fail-closed。 */
function validateParamsVersion(input: unknown): ParamResult<number> {
  if (typeof input !== "number" || !Number.isInteger(input) || input < 1)
    return fail("invalidField", "paramsVersion must be a positive integer", { field: "paramsVersion", reason: "invalid" });
  if (input > 2)
    return fail("PARAMS_VERSION_UNSUPPORTED", `Unsupported paramsVersion ${input}`, { paramsVersion: input, supported: [1, 2] });
  return succeed(input);
}

function validateHistoryPosition(input: unknown): ParamResult<number> {
  if (typeof input !== "number" || !Number.isInteger(input) || input < 0)
    return fail("invalidField", "historyPosition must be a non-negative integer", { field: "historyPosition", reason: "invalid" });
  return succeed(input);
}

/** 变量行（history 行）：表达式持久、结果派生可选；Any 行只读。 */
export interface ParamVariableRow {
  kind: "variable";
  id?: string;
  name: string;
  type: ParamVariableType;
  expression: PersistedExpression;
  historyPosition: number;
  paramsVersion: number;
  description?: string;
}

/**
 * 持久拼写形态：wire 只接受 legacy `"any"`（以及数值类型）；内部
 * `"any-readonly"` 是读取/求值投影，不是持久 token。
 */
export type PersistedParamVariableRow = Omit<ParamVariableRow, "type"> & {
  type: LegacyVariableType;
};

const VARIABLE_ROW_KEYS = ["kind", "id", "name", "type", "expression", "historyPosition", "paramsVersion", "description"] as const;

/**
 * 解析持久变量行（JSON/旧整表读取入口）。`type:"any"` 规范化为内部
 * `any-readonly`；内部 token `"any-readonly"` 显式拒绝（不是持久拼写）。
 */
export function parsePersistedVariableRow(input: unknown): ParamResult<ParamVariableRow> {
  if (!isPlainObject(input))
    return fail("invalidField", "Variable row must be a plain object", { field: "variable", reason: "notAnObject" });
  const record = input;
  const unknownKey = firstUnknownKey(record, VARIABLE_ROW_KEYS);
  if (unknownKey !== undefined)
    return fail("invalidField", `Variable row does not allow field "${unknownKey}"`, { field: "variable", reason: "unknownField", key: unknownKey });
  const rowKind = readOwnDiscriminator(record, "kind");
  if (rowKind === INVALID_DISCRIMINATOR) {
    return fail("invalidField", "Variable row kind must be an own enumerable data property", {
      field: "variable.kind",
      reason: "invalidDiscriminator",
    });
  }
  if (rowKind !== undefined && rowKind !== "variable")
    return fail("invalidField", "Variable row kind must be \"variable\"", { field: "variable.kind", reason: "invalid" });
  const nameValue = readOwnDataField(record, "name");
  if (nameValue === INVALID_OWN_FIELD)
    return requiredFieldFailure("variable.name", "invalidDiscriminator");
  if (nameValue === undefined)
    return requiredFieldFailure("variable.name", "required");
  const name = validateVariableName(nameValue);
  if (name.ok === false)
    return name;
  const persistedType = readOwnDiscriminator(record, "type");
  if (persistedType === INVALID_DISCRIMINATOR) {
    return fail("invalidField", "Variable row type must be an own enumerable data property", {
      field: "variable.type",
      reason: "invalidDiscriminator",
    });
  }
  if (persistedType === "any-readonly") {
    return fail(
      "invalidField",
      "Internal any-readonly is a projection; persisted rows keep the legacy \"any\" token",
      { field: "variable.type", reason: "anyReadonlyNotPersisted" },
    );
  }
  if (persistedType === undefined)
    return fail("invalidField", "Variable row requires type", { field: "variable.type", reason: "required" });
  const type = normalizeVariableType(persistedType);
  if (type.ok === false)
    return type;
  const expressionValue = readOwnDataField(record, "expression");
  if (expressionValue === INVALID_OWN_FIELD)
    return requiredFieldFailure("variable.expression", "invalidDiscriminator");
  if (expressionValue === undefined)
    return requiredFieldFailure("variable.expression", "required");
  const expression = validatePersistedExpression(expressionValue);
  if (expression.ok === false)
    return expression;
  const historyPositionValue = readOwnDataField(record, "historyPosition");
  if (historyPositionValue === INVALID_OWN_FIELD)
    return requiredFieldFailure("variable.historyPosition", "invalidDiscriminator");
  if (historyPositionValue === undefined)
    return requiredFieldFailure("variable.historyPosition", "required");
  const historyPosition = validateHistoryPosition(historyPositionValue);
  if (historyPosition.ok === false)
    return historyPosition;
  const paramsVersionValue = readOwnDataField(record, "paramsVersion");
  if (paramsVersionValue === INVALID_OWN_FIELD)
    return requiredFieldFailure("variable.paramsVersion", "invalidDiscriminator");
  if (paramsVersionValue === undefined)
    return requiredFieldFailure("variable.paramsVersion", "required");
  const paramsVersion = validateParamsVersion(paramsVersionValue);
  if (paramsVersion.ok === false)
    return paramsVersion;
  const idValue = readOwnDataField(record, "id");
  if (idValue === INVALID_OWN_FIELD)
    return requiredFieldFailure("variable.id", "invalidDiscriminator");
  if (idValue !== undefined && (typeof idValue !== "string" || idValue === ""))
    return fail("invalidField", "Variable row id must be a non-empty string", { field: "variable.id", reason: "invalid" });
  const descriptionValue = readOwnDataField(record, "description");
  if (descriptionValue === INVALID_OWN_FIELD)
    return requiredFieldFailure("variable.description", "invalidDiscriminator");
  if (descriptionValue !== undefined && typeof descriptionValue !== "string")
    return fail("invalidField", "Variable row description must be a string", { field: "variable.description", reason: "invalid" });

  if (type.value !== "any-readonly" && expression.value.expectedDimension !== undefined) {
    const expected = variableTypeDimension(type.value);
    if (!expected || !dimensionEquals(expected, expression.value.expectedDimension)) {
      return fail("dimensionMismatch", `Variable type ${type.value} does not match expression expectedDimension`, {
        field: "variable",
        type: type.value,
        expectedDimension: dimensionLabel(expression.value.expectedDimension),
      });
    }
  }

  return succeed({
    kind: "variable",
    ...(idValue !== undefined ? { id: idValue as string } : {}),
    name: name.value,
    type: type.value,
    expression: expression.value,
    historyPosition: historyPosition.value,
    paramsVersion: paramsVersion.value,
    ...(descriptionValue !== undefined ? { description: descriptionValue as string } : {}),
  });
}

/**
 * Legacy 变量行读取入口（历史名称）：等价于
 * `parsePersistedVariableRow`。持久拼写只接受 `"any"`；内部
 * `"any-readonly"` 被拒绝（`reason:"anyReadonlyNotPersisted"`）。
 */
export function validateVariableRow(input: unknown): ParamResult<ParamVariableRow> {
  return parsePersistedVariableRow(input);
}

/**
 * 持久 token：内部 `any-readonly` 投影回写为 legacy `"any"`；数值类型不变。
 * 序列化必须使用本函数，禁止把内部投影名落库。
 */
export function toPersistedVariableType(type: ParamVariableType): LegacyVariableType {
  return type === "any-readonly" ? "any" : type;
}

/**
 * B1-PARAMS-FIX2 P2-5: explicit `ParamVariableRow` (read projection) ->
 * `PersistedParamVariableRow` (wire) serializer.
 *
 * `parsePersistedVariableRow` returns an **internal** row: `type` may be the
 * projection token `"any-readonly"` and `expression` is a `PersistedExpression`
 * object (not a raw string). Do not feed that projection back into
 * `parsePersistedVariableRow` / `evaluateParamVariables` (or the legacy v1
 * `evaluateVariableTable`, whose rows need `expression: string`): serialize
 * through this function first so the legacy `"any"` token is restored. The
 * evaluator then re-parses the wire row and keeps Any read-only/non-numeric.
 */
export function toPersistedVariableRow(row: ParamVariableRow): PersistedParamVariableRow {
  return {
    ...row,
    type: toPersistedVariableType(row.type),
  };
}

/** v2 新写入的变量行：不含 Any（legacy Any 只走读取/legacy 适配路径）。 */
export interface AuthoredVariableRow extends Omit<ParamVariableRow, "type"> {
  type: "length" | "angle" | "number";
}

/**
 * v2 authored 写入门（P-1=A）：新写的 `"any"` 与内部 `"any-readonly"` 一律
 * `unsupportedType`/`anyNotNumeric` 拒绝；`paramsVersion:1` 不是 v2 authored
 * 路径，也 fail-closed。legacy 读取/求值继续使用 `validateVariableRow`。
 */
export function validateVariableRowForWrite(input: unknown): ParamResult<AuthoredVariableRow> {
  const authoredType = isPlainObject(input) ? readOwnDiscriminator(input, "type") : undefined;
  const checked = validateVariableRow(input);
  if (checked.ok === false)
    return checked;
  if (checked.value.type === "any-readonly") {
    const error = anyNotNumericError();
    error.detail = {
      ...(error.detail ?? {}),
      field: "variable.type",
      authored: authoredType === INVALID_DISCRIMINATOR || authoredType === undefined
        ? null
        : authoredType,
    };
    return { ok: false, error };
  }
  if (checked.value.paramsVersion !== 2) {
    return fail(
      "invalidField",
      "Authored variable rows are v2-only; v1 documents stay on the legacy write path",
      {
        field: "variable.paramsVersion",
        reason: "legacyWritePath",
        paramsVersion: checked.value.paramsVersion,
      },
    );
  }
  return succeed({ ...checked.value, type: checked.value.type });
}

/**
 * legacy Any 行的读取/求值投影。BIS 行保持 `tombstoneState:"active"` 且存在；
 * `legacyReadOnly` 只是投影标记，不是持久 tombstone 枚举。持久 token 仍为
 * `"any"`；内部 `"any-readonly"` 不允许作为持久拼写出现。
 *
 * 这是唯一允许的 Any 路径：显式、只读（`numeric:false`/`readable:true`）。
 * 可写路径（`validateVariableRowForWrite`、ParamsEnvelope）一律拒绝 Any。
 */
export interface LegacyReadOnlyVariableRowProjection {
  kind: "any-readonly";
  projection: "legacyReadOnly";
  persistedType: "any";
  tombstoneState: "active";
  numeric: false;
  readable: true;
  name: string;
  expression: PersistedExpression;
  rowId?: string;
  historyPosition: number;
  paramsVersion: number;
}

export function projectLegacyAnyRowForRead(
  input: unknown,
): ParamResult<LegacyReadOnlyVariableRowProjection> {
  const persistedType = isPlainObject(input) ? readOwnDiscriminator(input, "type") : undefined;
  if (persistedType === "any-readonly") {
    return fail(
      "invalidField",
      "Internal any-readonly is a projection; persisted rows keep the legacy \"any\" token",
      { field: "variable.type", reason: "anyReadonlyNotPersisted" },
    );
  }
  const checked = validateVariableRow(input);
  if (checked.ok === false)
    return checked;
  if (checked.value.type !== "any-readonly") {
    return fail("invalidField", "Only legacy Any rows project to legacyReadOnly", {
      field: "variable.type",
      reason: "notLegacyAny",
      type: checked.value.type,
    });
  }
  return succeed({
    kind: "any-readonly",
    projection: "legacyReadOnly",
    persistedType: "any",
    tombstoneState: "active",
    numeric: false,
    readable: true,
    name: checked.value.name,
    expression: checked.value.expression,
    ...(checked.value.id !== undefined ? { rowId: checked.value.id } : {}),
    historyPosition: checked.value.historyPosition,
    paramsVersion: checked.value.paramsVersion,
  });
}

/**
 * 查询变量行（最小形态）：name + 不透明 QuerySpec + historyPosition +
 * paramsVersion。本模块不 import QuerySpec 实现，避免 shared 内部循环；
 * 引用/展开/失效由 ADR-MAP-06 负责。
 */
export interface QueryVariableRow {
  id?: string;
  name: string;
  query: OpaqueQuerySpec;
  historyPosition: number;
  paramsVersion: number;
}

const QUERY_VARIABLE_ROW_KEYS = ["id", "name", "query", "historyPosition", "paramsVersion"] as const;

export function validateQueryVariableRow(input: unknown): ParamResult<QueryVariableRow> {
  if (!isPlainObject(input))
    return fail("invalidField", "Query variable row must be an object", { field: "queryVariable", reason: "notAnObject" });
  const record = input;
  const unknownKey = firstUnknownKey(record, QUERY_VARIABLE_ROW_KEYS);
  if (unknownKey !== undefined)
    return fail("invalidField", `Query variable row does not allow field "${unknownKey}"`, { field: "queryVariable", reason: "unknownField", key: unknownKey });
  const nameValue = readOwnDataField(record, "name");
  if (nameValue === INVALID_OWN_FIELD)
    return requiredFieldFailure("queryVariable.name", "invalidDiscriminator");
  if (nameValue === undefined)
    return requiredFieldFailure("queryVariable.name", "required");
  const name = validateVariableName(nameValue);
  if (name.ok === false)
    return name;
  const queryValue = readOwnDataField(record, "query");
  if (queryValue === INVALID_OWN_FIELD)
    return requiredFieldFailure("queryVariable.query", "invalidDiscriminator");
  if (queryValue === undefined)
    return requiredFieldFailure("queryVariable.query", "required");
  const query = validateOpaqueQuerySpec(queryValue);
  if (query.ok === false)
    return query;
  const historyPositionValue = readOwnDataField(record, "historyPosition");
  if (historyPositionValue === INVALID_OWN_FIELD)
    return requiredFieldFailure("queryVariable.historyPosition", "invalidDiscriminator");
  if (historyPositionValue === undefined)
    return requiredFieldFailure("queryVariable.historyPosition", "required");
  const historyPosition = validateHistoryPosition(historyPositionValue);
  if (historyPosition.ok === false)
    return historyPosition;
  const paramsVersionValue = readOwnDataField(record, "paramsVersion");
  if (paramsVersionValue === INVALID_OWN_FIELD)
    return requiredFieldFailure("queryVariable.paramsVersion", "invalidDiscriminator");
  if (paramsVersionValue === undefined)
    return requiredFieldFailure("queryVariable.paramsVersion", "required");
  const paramsVersion = validateParamsVersion(paramsVersionValue);
  if (paramsVersion.ok === false)
    return paramsVersion;
  const idValue = readOwnDataField(record, "id");
  if (idValue === INVALID_OWN_FIELD)
    return requiredFieldFailure("queryVariable.id", "invalidDiscriminator");
  if (idValue !== undefined && (typeof idValue !== "string" || idValue === ""))
    return fail("invalidField", "Query variable row id must be a non-empty string", { field: "queryVariable.id", reason: "invalid" });
  return succeed({
    ...(idValue !== undefined ? { id: idValue as string } : {}),
    name: name.value,
    query: query.value,
    historyPosition: historyPosition.value,
    paramsVersion: paramsVersion.value,
  });
}

// =============================================================================
// 字段元数据与校验（plan 阶段纯函数；失败零写）
// =============================================================================

export type InputKind = "selection" | "keyboard" | "toggle" | "list" | "readonlyText";
export const INPUT_KINDS: readonly InputKind[] = Object.freeze(["selection", "keyboard", "toggle", "list", "readonlyText"]);

export type ValueKind =
  | "length" | "angle" | "number" | "boolean" | "enum" | "string"
  | "reference" | "query" | "array" | "tolerance" | "json";

export const VALUE_KINDS: readonly ValueKind[] = Object.freeze([
  "length", "angle", "number", "boolean", "enum", "string",
  "reference", "query", "array", "tolerance", "json",
]);

export interface FieldCondition {
  field: string;
  op: "eq" | "ne" | "in" | "truthy";
  value?: unknown;
  effect: "required" | "visible" | "enabled";
  messageCode?: string;
}

export interface FieldToleranceSpec {
  applicable: boolean;
  dimensionKind?: ToleranceDimensionKind;
}

/**
 * v2 字段元数据。数值字段用 valueKind length/angle/number 声明量纲；
 * 默认单位：length=mm、angle=deg、number=unitless（可由 unit/defaultUnit 覆盖）。
 */
export interface FieldSpec {
  name: string;
  label?: string;
  inputKind: InputKind;
  valueKind: ValueKind;
  unit?: Unit;
  dimension?: Dimension;
  defaultUnit?: Unit;
  min?: Quantity;
  max?: Quantity;
  ordered?: boolean;
  conditional?: readonly FieldCondition[];
  mutex?: readonly (readonly string[])[];
  tolerance?: FieldToleranceSpec;
}

export type FieldValidationResult = ParamResult<readonly FieldSpec[]>;

/**
 * `validateFieldSpecs` options.
 *
 * `requireFreshResult` addresses persisted `ParamValue(expression).result`
 * snapshots: this module cannot verify a stored success result, so callers
 * that must not trust stale/forged snapshots (plan/commit gates) opt in here.
 * With the flag, any expression value carrying `result.ok:true` is rejected
 * with `invalidSnapshot` / `reason:"freshResultRequired"`; the caller must
 * re-evaluate the persisted `expr.text` (e.g. via `evaluateParamValue`, which
 * always recomputes) instead of reusing the snapshot. Explicit failed
 * snapshots keep failing closed with their own error in both modes. The
 * default (false) preserves the legacy shape-only validation path.
 */
export interface FieldValidationOptions {
  requireFreshResult?: boolean;
}

const FIELD_SPEC_KEYS = [
  "name", "label", "inputKind", "valueKind", "unit", "dimension", "defaultUnit",
  "min", "max", "ordered", "conditional", "mutex", "tolerance",
] as const;

function numericKindDimension(kind: ValueKind): Dimension | undefined {
  if (kind === "length")
    return LENGTH_DIMENSION;
  if (kind === "angle")
    return ANGLE_DIMENSION;
  if (kind === "number")
    return DIMENSIONLESS;
  return undefined;
}

function fieldNumericDimension(field: FieldSpec): Dimension {
  if (field.dimension)
    return normalizeDimension(field.dimension);
  return numericKindDimension(field.valueKind) ?? DIMENSIONLESS;
}

function fieldEffectiveUnit(field: FieldSpec): Unit {
  if (field.unit)
    return field.unit;
  if (field.defaultUnit)
    return field.defaultUnit;
  if (field.valueKind === "length")
    return "mm";
  if (field.valueKind === "angle")
    return "deg";
  return "unitless";
}

function validateFieldSpecMetadata(rawInput: unknown): ParamResult<FieldSpec> {
  if (!isPlainObject(rawInput))
    return fail("invalidField", "Field spec must be an object", { field: "spec", reason: "notAnObject" });
  const raw = rawInput;
  const unknownKey = firstUnknownKey(raw, FIELD_SPEC_KEYS);
  if (unknownKey !== undefined)
    return fail("invalidField", `Field spec does not allow field "${unknownKey}"`, { field: "spec", reason: "unknownField", key: unknownKey });

  if (typeof raw.name !== "string" || !VARIABLE_NAME_PATTERN.test(raw.name))
    return fail("invalidField", "Field name must match [A-Za-z_][A-Za-z0-9_]*", { field: "name", reason: "invalidName", name: raw.name ?? null });
  if (typeof raw.inputKind !== "string" || !INPUT_KINDS.includes(raw.inputKind as InputKind))
    return fail("invalidField", `Unsupported inputKind ${JSON.stringify(raw.inputKind)}`, { field: "inputKind", reason: "unknownInputKind" });
  if (typeof raw.valueKind !== "string" || !VALUE_KINDS.includes(raw.valueKind as ValueKind))
    return fail("invalidField", `Unsupported valueKind ${JSON.stringify(raw.valueKind)}`, { field: "valueKind", reason: "unknownValueKind" });
  if (raw.label !== undefined && typeof raw.label !== "string")
    return fail("invalidField", "Field label must be a string", { field: "label", reason: "invalid" });

  const inputKind = raw.inputKind as InputKind;
  const valueKind = raw.valueKind as ValueKind;
  const name = raw.name;

  const expectedDimension = numericKindDimension(valueKind);

  let dimension: Dimension | undefined;
  if (hasOwn(raw, "dimension")) {
    const checked = validateDimension(raw.dimension);
    if (checked.ok === false)
      return checked;
    dimension = checked.value;
  }

  let unit: Unit | undefined;
  if (hasOwn(raw, "unit")) {
    const checked = normalizeUnitSymbol(raw.unit);
    if (checked.ok === false)
      return checked;
    unit = checked.value;
  }

  let defaultUnit: Unit | undefined;
  if (hasOwn(raw, "defaultUnit")) {
    const checked = normalizeUnitSymbol(raw.defaultUnit);
    if (checked.ok === false)
      return checked;
    defaultUnit = checked.value;
  }

  let min: Quantity | undefined;
  let max: Quantity | undefined;

  if (expectedDimension !== undefined) {
    if (dimension !== undefined && !dimensionEquals(dimension, expectedDimension)) {
      return fail("fieldDimensionMismatch", `Field "${name}" declares dimension ${dimensionLabel(dimension)} for valueKind ${valueKind}`, {
        field: name,
        valueKind,
        expectedDimension: dimensionLabel(expectedDimension),
        actualDimension: dimensionLabel(dimension),
      });
    }
    dimension = expectedDimension;
    for (const [label, declaredUnit] of [["unit", unit], ["defaultUnit", defaultUnit]] as const) {
      if (declaredUnit === undefined)
        continue;
      const info = getUnitInfo(declaredUnit);
      if (!info || !dimensionEquals(info.dimension, expectedDimension)) {
        return fail("fieldDimensionMismatch", `Field "${name}" ${label} does not match valueKind ${valueKind}`, {
          field: name,
          valueKind,
          expectedDimension: dimensionLabel(expectedDimension),
          unitDimension: info ? dimensionLabel(info.dimension) : "unknown",
        });
      }
    }
    if (hasOwn(raw, "min")) {
      const checked = validateQuantity(raw.min);
      if (checked.ok === false)
        return checked;
      if (!dimensionEquals(checked.value.dimension, expectedDimension)) {
        return fail("fieldDimensionMismatch", `Field "${name}" min does not match valueKind ${valueKind}`, {
          field: name,
          expectedDimension: dimensionLabel(expectedDimension),
          actualDimension: dimensionLabel(checked.value.dimension),
        });
      }
      min = checked.value;
    }
    if (hasOwn(raw, "max")) {
      const checked = validateQuantity(raw.max);
      if (checked.ok === false)
        return checked;
      if (!dimensionEquals(checked.value.dimension, expectedDimension)) {
        return fail("fieldDimensionMismatch", `Field "${name}" max does not match valueKind ${valueKind}`, {
          field: name,
          expectedDimension: dimensionLabel(expectedDimension),
          actualDimension: dimensionLabel(checked.value.dimension),
        });
      }
      max = checked.value;
    }
    if (min !== undefined && max !== undefined) {
      const convertedMax = convertQuantity(max, min.unit);
      if (convertedMax.ok === false)
        return convertedMax;
      if (min.value > convertedMax.value.value) {
        return fail("invalidField", `Field "${name}" min must not exceed max`, {
          field: name,
          reason: "minGreaterThanMax",
        });
      }
    }
  } else {
    if (dimension !== undefined || unit !== undefined || defaultUnit !== undefined || hasOwn(raw, "min") || hasOwn(raw, "max")) {
      return fail("invalidField", `Field kind ${valueKind} does not allow numeric unit/dimension/min/max metadata`, {
        field: name,
        valueKind,
        reason: "numericMetadataNotAllowed",
      });
    }
  }

  let ordered: boolean | undefined;
  if (valueKind === "array") {
    if (!hasOwn(raw, "ordered") || typeof raw.ordered !== "boolean")
      return fail("invalidField", `Array field "${name}" must declare ordered explicitly`, { field: name, reason: "orderedRequired" });
    ordered = raw.ordered;
  } else if (hasOwn(raw, "ordered")) {
    return fail("invalidField", `ordered is only valid for array fields (field "${name}")`, { field: name, reason: "orderedNotAllowed" });
  }

  let tolerance: FieldToleranceSpec | undefined;
  if (hasOwn(raw, "tolerance")) {
    if (!isPlainObject(raw.tolerance))
      return fail("invalidField", `Field "${name}" tolerance spec must be an object`, { field: name, reason: "invalidToleranceSpec" });
    const rawTolerance = raw.tolerance;
    const unknownToleranceKey = firstUnknownKey(rawTolerance, ["applicable", "dimensionKind"]);
    if (unknownToleranceKey !== undefined)
      return fail("invalidField", `Field tolerance spec does not allow "${unknownToleranceKey}"`, { field: name, reason: "unknownField", key: unknownToleranceKey });
    if (typeof rawTolerance.applicable !== "boolean")
      return fail("invalidField", `Field "${name}" tolerance.applicable must be boolean`, { field: name, reason: "invalidToleranceApplicability" });
    let dimensionKind: ToleranceDimensionKind | undefined;
    if (hasOwn(rawTolerance, "dimensionKind")) {
      const kind = rawTolerance.dimensionKind;
      if (typeof kind !== "string" || !Object.prototype.hasOwnProperty.call(TOLERANCE_DIMENSION_APPLICABILITY, kind)) {
        return fail("unsupportedDimensionKind", `Unknown tolerance dimensionKind ${JSON.stringify(kind)}`, {
          field: name,
          dimensionKind: kind ?? null,
          knownKinds: Object.keys(TOLERANCE_DIMENSION_APPLICABILITY),
        });
      }
      dimensionKind = kind as ToleranceDimensionKind;
    }
    tolerance = {
      applicable: rawTolerance.applicable,
      ...(dimensionKind !== undefined ? { dimensionKind } : {}),
    };
  }

  let conditional: readonly FieldCondition[] | undefined;
  if (hasOwn(raw, "conditional")) {
    if (!Array.isArray(raw.conditional))
      return fail("invalidField", `Field "${name}" conditional must be an array`, { field: name, reason: "conditionalNotArray" });
    conditional = raw.conditional as readonly FieldCondition[];
  }

  let mutex: readonly (readonly string[])[] | undefined;
  if (hasOwn(raw, "mutex")) {
    if (!Array.isArray(raw.mutex))
      return fail("invalidField", `Field "${name}" mutex must be an array of groups`, { field: name, reason: "mutexNotArray" });
    mutex = raw.mutex as readonly (readonly string[])[];
  }

  return succeed({
    name,
    ...(raw.label !== undefined ? { label: raw.label as string } : {}),
    inputKind,
    valueKind,
    ...(unit !== undefined ? { unit } : {}),
    ...(dimension !== undefined ? { dimension } : {}),
    ...(defaultUnit !== undefined ? { defaultUnit } : {}),
    ...(min !== undefined ? { min } : {}),
    ...(max !== undefined ? { max } : {}),
    ...(ordered !== undefined ? { ordered } : {}),
    ...(conditional !== undefined ? { conditional } : {}),
    ...(mutex !== undefined ? { mutex } : {}),
    ...(tolerance !== undefined ? { tolerance } : {}),
  });
}

const CONDITION_OPS = new Set(["eq", "ne", "in", "truthy"]);
const CONDITION_EFFECTS = new Set(["required", "visible", "enabled"]);

function validateFieldCrossReferences(
  fields: readonly FieldSpec[],
  byName: ReadonlyMap<string, FieldSpec>,
): ParamFailure | undefined {
  for (const field of fields) {
    if (field.conditional) {
      for (const rawCondition of field.conditional) {
        if (!isPlainObject(rawCondition))
          return fail("invalidField", `Field "${field.name}" condition must be an object`, { field: field.name, reason: "invalidCondition" });
        const condition = rawCondition;
        if (typeof condition.field !== "string" || !byName.has(condition.field)) {
          return fail("invalidField", `Field "${field.name}" condition references unknown field ${JSON.stringify(condition.field)}`, {
            field: field.name,
            conditionField: condition.field ?? null,
            reason: "unknownConditionField",
          });
        }
        if (typeof condition.op !== "string" || !CONDITION_OPS.has(condition.op))
          return fail("invalidField", `Field "${field.name}" condition op is invalid`, { field: field.name, reason: "invalidConditionOp" });
        if (typeof condition.effect !== "string" || !CONDITION_EFFECTS.has(condition.effect))
          return fail("invalidField", `Field "${field.name}" condition effect is invalid`, { field: field.name, reason: "invalidConditionEffect" });
        if ((condition.op === "eq" || condition.op === "ne") && !hasOwn(condition, "value"))
          return fail("invalidField", `Field "${field.name}" condition ${condition.op} requires value`, { field: field.name, reason: "missingConditionValue" });
        if (condition.op === "in" && !Array.isArray(condition.value))
          return fail("invalidField", `Field "${field.name}" condition in requires an array value`, { field: field.name, reason: "invalidConditionValue" });
        if (condition.messageCode !== undefined && typeof condition.messageCode !== "string")
          return fail("invalidField", `Field "${field.name}" condition messageCode must be a string`, { field: field.name, reason: "invalidMessageCode" });
      }
    }
    if (field.mutex) {
      for (const rawGroup of field.mutex) {
        if (!Array.isArray(rawGroup) || rawGroup.length < 2)
          return fail("invalidField", `Field "${field.name}" mutex group requires at least two fields`, { field: field.name, reason: "invalidMutexGroup" });
        const seen = new Set<string>();
        for (const member of rawGroup) {
          if (typeof member !== "string" || !byName.has(member)) {
            return fail("invalidField", `Field "${field.name}" mutex references unknown field ${JSON.stringify(member)}`, {
              field: field.name,
              member: member ?? null,
              reason: "unknownMutexField",
            });
          }
          if (seen.has(member))
            return fail("invalidField", `Field "${field.name}" mutex group repeats "${member}"`, { field: field.name, reason: "duplicateMutexField" });
          seen.add(member);
        }
      }
    }
  }
  return undefined;
}

function fieldValuePresent(values: Readonly<Record<string, unknown>>, name: string): boolean {
  if (!Object.prototype.hasOwnProperty.call(values, name))
    return false;
  const value = values[name];
  return value !== undefined && value !== null && value !== "";
}

function fieldConditionHolds(condition: FieldCondition, values: Readonly<Record<string, unknown>>): boolean {
  const actual = values[condition.field];
  if (condition.op === "eq")
    return Object.is(actual, condition.value);
  if (condition.op === "ne")
    return !Object.is(actual, condition.value);
  if (condition.op === "in")
    return Array.isArray(condition.value) && condition.value.some((candidate) => Object.is(candidate, actual));
  return Boolean(actual);
}

function fieldQuantityFromValue(
  field: FieldSpec,
  value: unknown,
  options: FieldValidationOptions,
): ParamResult<Quantity> {
  let quantity: Quantity;
  if (typeof value === "number") {
    if (!Number.isFinite(value))
      return fail("nonFinite", `Field "${field.name}" value must be finite`, { field: field.name });
    const created = createQuantity(value, fieldEffectiveUnit(field));
    if (created.ok === false)
      return created;
    quantity = created.value;
  } else if (isPlainObject(value) && !hasOwn(value, "kind") && hasOwn(value, "value") && hasOwn(value, "unit")) {
    const checked = validateQuantity(value);
    if (checked.ok === false)
      return checked;
    quantity = checked.value;
  } else if (isPlainObject(value) && hasOwn(value, "kind")) {
    // Hand any own-kind candidate to the strict ParamValue parser so
    // accessor/non-data discriminators fail closed instead of being coerced.
    const checked = validateParamValue(value);
    if (checked.ok === false)
      return checked;
    const param = checked.value;
    if (param.kind === "number") {
      const created = createQuantity(param.value, param.unit ?? fieldEffectiveUnit(field));
      if (created.ok === false)
        return created;
      if (param.dimension !== undefined && !dimensionEquals(param.dimension, created.value.dimension)) {
        return fail("fieldDimensionMismatch", `Field "${field.name}" ParamValue(number) dimension disagrees with its unit`, {
          field: field.name,
          declaredDimension: dimensionLabel(param.dimension),
          unitDimension: dimensionLabel(created.value.dimension),
        });
      }
      quantity = created.value;
    } else if (param.kind === "quantity") {
      quantity = param.value;
    } else if (param.kind === "expression") {
      if (options.requireFreshResult === true && param.result.ok === true) {
        return fail("invalidSnapshot", `Field "${field.name}" expression result must be re-evaluated before validation`, {
          field: field.name,
          reason: "freshResultRequired",
        });
      }
      if (param.result.ok === false)
        return { ok: false, error: param.result.error };
      quantity = param.result.value;
    } else {
      return fail("invalidField", `Field "${field.name}" expects a numeric value`, { field: field.name, reason: "expectedNumeric" });
    }
  } else {
    return fail("invalidField", `Field "${field.name}" expects a numeric value`, { field: field.name, reason: "expectedNumeric" });
  }

  const expectedDimension = fieldNumericDimension(field);
  if (!dimensionEquals(quantity.dimension, expectedDimension)) {
    return fail("fieldDimensionMismatch", `Field "${field.name}" value dimension does not match its valueKind`, {
      field: field.name,
      expectedDimension: dimensionLabel(expectedDimension),
      actualDimension: dimensionLabel(quantity.dimension),
    });
  }
  return succeed(quantity);
}

function validateToleranceFieldValue(field: FieldSpec, value: unknown): ParamResult<unknown> {
  let tolerance: Tolerance;
  if (isPlainObject(value) && hasOwn(value, "kind")) {
    const checked = validateParamValue(value);
    if (checked.ok === false)
      return checked;
    if (checked.value.kind !== "tolerance")
      return fail("invalidField", `Field "${field.name}" expects a tolerance ParamValue`, { field: field.name, reason: "expectedTolerance" });
    tolerance = checked.value.value;
  } else {
    const checked = validateTolerance(value);
    if (checked.ok === false)
      return checked;
    tolerance = checked.value;
  }
  if (field.tolerance) {
    if (!field.tolerance.applicable)
      return fail("toleranceNotApplicable", `Tolerance is not applicable to field "${field.name}"`, { field: field.name, type: tolerance.type });
    if (field.tolerance.dimensionKind) {
      const applicability = validateToleranceApplicability(tolerance, field.tolerance.dimensionKind);
      if (applicability.ok === false)
        return applicability;
    }
  }
  return succeed(value);
}

/**
 * B1-PARAMS-FIX2 P2-2: recursively find a persisted expression success snapshot
 * inside a ParamValue (array items may nest further arrays). Returns the
 * field-relative path of the first hit.
 */
function findExpressionSuccessSnapshot(value: ParamValue, path: string): string | undefined {
  if (value.kind === "expression" && value.result.ok === true)
    return path;
  if (value.kind === "array") {
    for (let index = 0; index < value.items.length; index++) {
      const hit = findExpressionSuccessSnapshot(value.items[index], `${path}.items[${index}]`);
      if (hit !== undefined)
        return hit;
    }
  }
  return undefined;
}

function validateFieldValue(
  field: FieldSpec,
  value: unknown,
  options: FieldValidationOptions,
): ParamResult<unknown> {
  switch (field.valueKind) {
    case "length":
    case "angle":
    case "number": {
      const quantity = fieldQuantityFromValue(field, value, options);
      if (quantity.ok === false)
        return quantity;
      if (field.min !== undefined) {
        const converted = convertQuantity(quantity.value, field.min.unit);
        if (converted.ok === false)
          return converted;
        if (converted.value.value < field.min.value) {
          return fail("invalidField", `Field "${field.name}" is below min`, {
            field: field.name,
            reason: "belowMin",
            min: field.min,
            actual: quantity.value,
          });
        }
      }
      if (field.max !== undefined) {
        const converted = convertQuantity(quantity.value, field.max.unit);
        if (converted.ok === false)
          return converted;
        if (converted.value.value > field.max.value) {
          return fail("invalidField", `Field "${field.name}" is above max`, {
            field: field.name,
            reason: "aboveMax",
            max: field.max,
            actual: quantity.value,
          });
        }
      }
      return succeed(value);
    }
    case "boolean": {
      if (typeof value === "boolean")
        return succeed(value);
      if (isPlainObject(value) && value.kind === "boolean") {
        const checked = validateParamValue(value);
        if (checked.ok === false)
          return checked;
        return succeed(value);
      }
      return fail("invalidField", `Field "${field.name}" expects a boolean`, { field: field.name, reason: "expectedBoolean" });
    }
    case "enum": {
      if (typeof value === "string")
        return succeed(value);
      if (isPlainObject(value) && value.kind === "enum") {
        const checked = validateParamValue(value);
        if (checked.ok === false)
          return checked;
        return succeed(value);
      }
      return fail("invalidField", `Field "${field.name}" expects an enum value`, { field: field.name, reason: "expectedEnum" });
    }
    case "string": {
      if (typeof value === "string")
        return succeed(value);
      if (isPlainObject(value) && value.kind === "string") {
        const checked = validateParamValue(value);
        if (checked.ok === false)
          return checked;
        return succeed(value);
      }
      return fail("invalidField", `Field "${field.name}" expects a string`, { field: field.name, reason: "expectedString" });
    }
    case "reference": {
      if (!isPlainObject(value) || value.kind !== "reference")
        return fail("invalidField", `Field "${field.name}" expects a reference ParamValue`, { field: field.name, reason: "expectedReference" });
      const checked = validateParamValue(value);
      if (checked.ok === false)
        return checked;
      return succeed(value);
    }
    case "query": {
      if (!isPlainObject(value) || value.kind !== "query")
        return fail("invalidField", `Field "${field.name}" expects a query ParamValue`, { field: field.name, reason: "expectedQuery" });
      const checked = validateParamValue(value);
      if (checked.ok === false)
        return checked;
      return succeed(value);
    }
    case "array": {
      if (!isPlainObject(value) || value.kind !== "array")
        return fail("invalidField", `Field "${field.name}" expects an array ParamValue`, { field: field.name, reason: "expectedArray" });
      const checked = validateParamValue(value);
      if (checked.ok === false)
        return checked;
      if (checked.value.kind !== "array")
        return fail("invalidField", `Field "${field.name}" expects an array ParamValue`, { field: field.name, reason: "expectedArray" });
      if (checked.value.ordered !== field.ordered) {
        return fail("invalidField", `Field "${field.name}" ordered flag does not match its ParamValue`, {
          field: field.name,
          reason: "orderedMismatch",
          fieldOrdered: field.ordered,
          valueOrdered: checked.value.ordered,
        });
      }
      if (options.requireFreshResult === true) {
        const snapshotPath = findExpressionSuccessSnapshot(checked.value, field.name);
        if (snapshotPath !== undefined) {
          return fail("invalidSnapshot", `Field "${field.name}" array item expression result must be re-evaluated before validation`, {
            field: field.name,
            reason: "freshResultRequired",
            path: snapshotPath,
          });
        }
      }
      return succeed(value);
    }
    case "tolerance":
      return validateToleranceFieldValue(field, value);
    default:
      return succeed(value);
  }
}

function validateFieldValues(
  fields: readonly FieldSpec[],
  byName: ReadonlyMap<string, FieldSpec>,
  values: unknown,
  options: FieldValidationOptions,
): ParamFailure | undefined {
  if (!isPlainObject(values))
    return fail("invalidField", "Field values must be an object", { field: "values", reason: "notAnObject" });
  const record = values;

  for (const key of Object.keys(record)) {
    if (!byName.has(key))
      return fail("unknownField", `Unknown field "${key}"`, { field: key, reason: "unknownField" });
  }

  // 1) conditional required（条件成立且目标字段无值 -> conditionalRequired）。
  for (const field of fields) {
    if (!field.conditional)
      continue;
    for (const condition of field.conditional) {
      if (condition.effect !== "required")
        continue;
      if (!fieldConditionHolds(condition, record))
        continue;
      if (!fieldValuePresent(record, field.name)) {
        return fail("conditionalRequired", `Field "${field.name}" is required by condition on "${condition.field}"`, {
          field: field.name,
          conditionField: condition.field,
          reason: "conditionalRequired",
        });
      }
    }
  }

  // 2) mutex：同组内至多一个字段有值。
  const seenGroups = new Set<string>();
  for (const field of fields) {
    if (!field.mutex)
      continue;
    for (const group of field.mutex) {
      const groupKey = [...group].sort().join("|");
      if (seenGroups.has(groupKey))
        continue;
      seenGroups.add(groupKey);
      const present = group.filter((name) => fieldValuePresent(record, name));
      if (present.length > 1) {
        return fail("mutexViolation", `Fields [${present.join(", ")}] are mutually exclusive`, {
          group,
          fields: present,
          reason: "mutexViolation",
        });
      }
    }
  }

  // 3) 类型/单位/量纲/min/max/tolerance 适用性。
  for (const [name, value] of Object.entries(record)) {
    if (value === undefined)
      continue;
    const field = byName.get(name);
    if (!field)
      continue;
    const checked = validateFieldValue(field, value, options);
    if (checked.ok === false)
      return checked;
  }
  return undefined;
}

/**
 * 校验字段元数据 + （可选）值的条件/互斥/类型/单位/量纲/公差适用性。
 * 纯函数；任何失败都返回结构化错误（不写任何状态），供 preview/commit
 * 共用的 validate→plan 阶段使用。
 *
 * 持久 `ParamValue(expression).result` 是派生快照；默认校验只检查其形状与
 * 量纲。需要拒绝伪造/陈旧成功快照的调用方必须传
 * `{ requireFreshResult: true }` 并先 re-evaluate `expr.text`（见
 * `FieldValidationOptions`）。
 */
export function validateFieldSpecs(
  fields: readonly FieldSpec[],
  values?: Readonly<Record<string, unknown>>,
  options: FieldValidationOptions = {},
): FieldValidationResult {
  const normalized: FieldSpec[] = [];
  const byName = new Map<string, FieldSpec>();

  for (const raw of fields as readonly unknown[]) {
    const checked = validateFieldSpecMetadata(raw);
    if (checked.ok === false)
      return checked;
    if (byName.has(checked.value.name)) {
      return fail("invalidField", `Duplicate field "${checked.value.name}"`, {
        field: checked.value.name,
        reason: "duplicateField",
      });
    }
    normalized.push(checked.value);
    byName.set(checked.value.name, checked.value);
  }

  const crossReferenceFailure = validateFieldCrossReferences(normalized, byName);
  if (crossReferenceFailure)
    return crossReferenceFailure;

  if (values !== undefined) {
    const valueFailure = validateFieldValues(normalized, byName, values, options);
    if (valueFailure)
      return valueFailure;
  }

  return succeed(normalized);
}
