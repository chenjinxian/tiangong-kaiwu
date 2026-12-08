/**
 * Executable MAP-I17 parameter / units / expression / tolerance harness.
 *
 * Tooling only: this is a synthetic reference model for the params corpus, not
 * product code and not a Gate evidence source. It never connects to a real
 * modeling-server, briefcase, solver, or geometry kernel.
 *
 * Hard properties exercised here:
 * - unit registry + dimension algebra (length / angle / dimensionless);
 * - deterministic expression parser/evaluator with NO eval / new Function;
 * - expression intent is separated from EvalResult; failures stay failures
 *   (structured error, validity invalid|stale, dependsOn, revision) and are
 *   never coerced to 0;
 * - variables are history rows with historyPosition visibility, name grammar,
 *   duplicate/cycle/unknown/invalid-name/non-finite fail-closed behavior;
 * - query variables are named minimal QuerySpec rows and are reevaluated;
 * - one shared Tolerance discriminated union (11 types) with conditionally
 *   required fields and Quantity-valued deviations;
 * - modeling/annotation tolerance is separated from solver/kernel convergence
 *   tolerances and the two cannot be substituted for each other.
 */
import { createHash } from "node:crypto";

export const PARAM_SERVICE_VERSION = "map-params-harness/1";
export const NUMERIC_EPSILON = 1e-12;
export const VARIABLE_NAME_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*$/;

const DIMENSIONLESS = Object.freeze({});
const LENGTH = Object.freeze({ length: 1 });
const ANGLE = Object.freeze({ angle: 1 });

// ---------------------------------------------------------------------------
// Units and dimensions
// ---------------------------------------------------------------------------

/**
 * Canonical unit registry. Factors convert to the base unit of each dimension
 * (metre for length, radian for angle). Aliases share a canonical name.
 */
const UNIT_TABLE = Object.freeze({
  unitless: { canonical: "unitless", dimension: DIMENSIONLESS, factor: 1 },
  mm: { canonical: "mm", dimension: LENGTH, factor: 0.001 },
  cm: { canonical: "cm", dimension: LENGTH, factor: 0.01 },
  m: { canonical: "m", dimension: LENGTH, factor: 1 },
  um: { canonical: "um", dimension: LENGTH, factor: 1e-6 },
  km: { canonical: "km", dimension: LENGTH, factor: 1000 },
  in: { canonical: "in", dimension: LENGTH, factor: 0.0254 },
  ft: { canonical: "ft", dimension: LENGTH, factor: 0.3048 },
  yd: { canonical: "yd", dimension: LENGTH, factor: 0.9144 },
  deg: { canonical: "deg", dimension: ANGLE, factor: Math.PI / 180 },
  degree: { canonical: "deg", dimension: ANGLE, factor: Math.PI / 180 },
  rad: { canonical: "rad", dimension: ANGLE, factor: 1 },
  radian: { canonical: "rad", dimension: ANGLE, factor: 1 },
});

export const UNIT_NAMES = Object.freeze(Object.keys(UNIT_TABLE));

export function unitInfo(unit) {
  if (typeof unit !== "string") return null;
  const entry = UNIT_TABLE[unit];
  if (!entry) return null;
  return { unit: entry.canonical, dimension: entry.dimension, factor: entry.factor };
}

export function dimensionEquals(a, b) {
  const left = normalizeDimension(a ?? {});
  const right = normalizeDimension(b ?? {});
  const keys = Object.keys(left);
  if (keys.length !== Object.keys(right).length) return false;
  return keys.every((key) => left[key] === right[key]);
}

function normalizeDimension(dimension) {
  const out = {};
  for (const key of Object.keys(dimension ?? {}).sort()) {
    const exponent = dimension[key];
    if (exponent !== 0) out[key] = exponent;
  }
  return out;
}

/** A result dimension must be dimensionless or one base dimension at power 1. */
export function dimensionIsSupported(dimension) {
  const entries = Object.entries(normalizeDimension(dimension ?? {}));
  if (entries.length === 0) return true;
  return entries.length === 1 && entries[0][1] === 1;
}

export function dimensionLabel(dimension) {
  const entries = Object.entries(normalizeDimension(dimension ?? {}));
  if (entries.length === 0) return "dimensionless";
  return entries.map(([key, exponent]) => (exponent === 1 ? key : `${key}^${exponent}`)).join("*");
}

function combineDimensions(a, b, sign) {
  const out = {};
  const keys = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]);
  for (const key of [...keys].sort()) {
    const exponent = (a?.[key] ?? 0) + sign * (b?.[key] ?? 0);
    if (exponent !== 0) out[key] = exponent;
  }
  return out;
}

function isPlainObject(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function makeError(code, message, details) {
  const error = { code, message };
  if (details !== undefined) error.details = details;
  return error;
}

function fail(code, message, details) {
  return { ok: false, error: makeError(code, message, details) };
}

function sortedUnique(values) {
  return [...new Set(values)].sort();
}

export function makeQuantity(value, unit = "unitless") {
  const info = unitInfo(unit);
  if (!info) {
    return fail("unknownUnit", `Unknown unit ${JSON.stringify(unit)}`, { unit });
  }
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fail("nonFinite", "Quantity value must be a finite number", { valueString: String(value) });
  }
  return { ok: true, quantity: { value, unit: info.unit, dimension: info.dimension } };
}

function finiteQuantity(value, unit, operation) {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return fail("nonFinite", `Non-finite result from ${operation}`, { operation });
  }
  const info = unitInfo(unit);
  if (!info) return fail("unknownUnit", `Unknown result unit ${unit}`, { unit });
  return { ok: true, quantity: { value, unit: info.unit, dimension: info.dimension } };
}

export function isQuantity(value) {
  return (
    isPlainObject(value) &&
    typeof value.value === "number" &&
    Number.isFinite(value.value) &&
    typeof value.unit === "string" &&
    unitInfo(value.unit) !== null
  );
}

export function convertQuantity(quantity, targetUnit) {
  if (!isQuantity(quantity)) {
    return fail("dimensionMismatch", "A Quantity with finite value and known unit is required", {
      reason: "quantityRequired",
    });
  }
  const source = unitInfo(quantity.unit);
  const target = unitInfo(targetUnit);
  if (!target) return fail("unknownUnit", `Unknown target unit ${JSON.stringify(targetUnit)}`, { unit: targetUnit });
  if (!dimensionEquals(source.dimension, target.dimension)) {
    return fail("dimensionMismatch", `Cannot convert ${quantity.unit} to ${target.unit}`, {
      leftDimension: dimensionLabel(source.dimension),
      rightDimension: dimensionLabel(target.dimension),
    });
  }
  const value = (quantity.value * source.factor) / target.factor;
  return finiteQuantity(value, target.unit, "unitConversion");
}

export function numericEqual(a, b, epsilon = NUMERIC_EPSILON) {
  if (!Number.isFinite(a) || !Number.isFinite(b)) return false;
  const scale = Math.max(1, Math.abs(a), Math.abs(b));
  return Math.abs(a - b) <= epsilon * scale;
}

function baseValue(quantity) {
  const info = unitInfo(quantity.unit);
  return quantity.value * info.factor;
}

export function quantityEquivalent(a, b, epsilon = NUMERIC_EPSILON) {
  if (!isQuantity(a) || !isQuantity(b)) return false;
  if (!dimensionEquals(a.dimension, b.dimension)) return false;
  return numericEqual(baseValue(a), baseValue(b), epsilon);
}

// ---------------------------------------------------------------------------
// Expression parser (no eval / new Function)
// ---------------------------------------------------------------------------

const NUMBER_PATTERN = /^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/;
const IDENTIFIER_PATTERN = /^[A-Za-z_][A-Za-z0-9_]*/;
const PUNCTUATION = new Set(["+", "-", "*", "/", "^", "%", "(", ")", ","]);

function syntaxError(message, position) {
  return fail("syntax", message, position === undefined ? undefined : { position });
}

function tokenize(source) {
  const tokens = [];
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    if (/\s/.test(char)) {
      index += 1;
      continue;
    }
    if (PUNCTUATION.has(char)) {
      tokens.push({ kind: "punct", value: char, position: index });
      index += 1;
      continue;
    }
    if (char === "." || /[0-9]/.test(char)) {
      const match = NUMBER_PATTERN.exec(source.slice(index));
      if (!match) return syntaxError(`Invalid number at position ${index}`, index);
      tokens.push({ kind: "number", raw: match[0], value: Number(match[0]), position: index });
      index += match[0].length;
      continue;
    }
    if (/[A-Za-z_]/.test(char)) {
      const match = IDENTIFIER_PATTERN.exec(source.slice(index));
      tokens.push({ kind: "identifier", value: match[0], position: index });
      index += match[0].length;
      continue;
    }
    return syntaxError(`Unexpected character ${JSON.stringify(char)} at position ${index}`, index);
  }
  tokens.push({ kind: "end", position: source.length });
  return { ok: true, tokens };
}

/**
 * Parse an expression into an AST. The AST is the persistent design intent; it
 * never carries an evaluation result.
 */
export function parseExpression(source) {
  if (typeof source !== "string") {
    return fail("syntax", "Expression source must be a string", { reason: "notAString" });
  }
  if (source.trim() === "") {
    return fail("empty", "Expression is empty", {});
  }
  const lexed = tokenize(source);
  if (!lexed.ok) return lexed;
  const tokens = lexed.tokens;
  let index = 0;

  const peek = () => tokens[index];
  const advance = () => tokens[index++];
  const atPunct = (value) => peek().kind === "punct" && peek().value === value;

  const parsePrimary = () => {
    const token = peek();
    if (token.kind === "number") {
      advance();
      let unit = null;
      if (peek().kind === "identifier" && UNIT_TABLE[peek().value]) {
        unit = peek().value;
        advance();
      }
      return { ok: true, node: { type: "number", value: token.value, unit } };
    }
    if (token.kind === "identifier") {
      advance();
      if (atPunct("(")) {
        advance();
        const args = [];
        if (!atPunct(")")) {
          for (;;) {
            const arg = parseAdditive();
            if (!arg.ok) return arg;
            args.push(arg.node);
            if (atPunct(",")) {
              advance();
              continue;
            }
            break;
          }
        }
        if (!atPunct(")")) return syntaxError("Expected ')' in function call", peek().position);
        advance();
        return { ok: true, node: { type: "call", name: token.value, args } };
      }
      return { ok: true, node: { type: "identifier", name: token.value } };
    }
    if (atPunct("(")) {
      advance();
      const inner = parseAdditive();
      if (!inner.ok) return inner;
      if (!atPunct(")")) return syntaxError("Expected ')'", peek().position);
      advance();
      return inner;
    }
    return syntaxError("Expected an expression term", token.position);
  };

  const parsePower = () => {
    const base = parsePrimary();
    if (!base.ok) return base;
    if (atPunct("^")) {
      advance();
      const exponent = parseUnary();
      if (!exponent.ok) return exponent;
      return { ok: true, node: { type: "binary", op: "^", left: base.node, right: exponent.node } };
    }
    return base;
  };

  const parseUnary = () => {
    if (atPunct("+") || atPunct("-")) {
      const op = advance().value;
      const operand = parseUnary();
      if (!operand.ok) return operand;
      return { ok: true, node: { type: "unary", op, operand: operand.node } };
    }
    return parsePower();
  };

  const parseMultiplicative = () => {
    let left = parseUnary();
    if (!left.ok) return left;
    while (atPunct("*") || atPunct("/") || atPunct("%")) {
      const op = advance().value;
      const right = parseUnary();
      if (!right.ok) return right;
      left = { ok: true, node: { type: "binary", op, left: left.node, right: right.node } };
    }
    return left;
  };

  const parseAdditive = () => {
    let left = parseMultiplicative();
    if (!left.ok) return left;
    while (atPunct("+") || atPunct("-")) {
      const op = advance().value;
      const right = parseMultiplicative();
      if (!right.ok) return right;
      left = { ok: true, node: { type: "binary", op, left: left.node, right: right.node } };
    }
    return left;
  };

  const parsed = parseAdditive();
  if (!parsed.ok) return parsed;
  if (peek().kind !== "end") {
    return syntaxError("Unexpected token after expression", peek().position);
  }
  return { ok: true, ast: parsed.node };
}

/**
 * A persistent expression intent (source + AST hash) with no evaluation result.
 */
export function createExpressionIntent(source) {
  const parsed = parseExpression(source);
  if (!parsed.ok) return parsed;
  return {
    ok: true,
    intent: Object.freeze({
      kind: "expression",
      source,
      sourceHash: sha256(source),
      ast: parsed.ast,
    }),
  };
}

// ---------------------------------------------------------------------------
// Expression evaluator
// ---------------------------------------------------------------------------

const BUILTIN_FUNCTIONS = new Set([
  "ceil",
  "floor",
  "round",
  "exp",
  "sqrt",
  "abs",
  "max",
  "min",
  "log",
  "log10",
  "sin",
  "cos",
  "tan",
  "asin",
  "acos",
  "atan",
  "sinh",
  "cosh",
  "tanh",
]);

function arityError(name, expected, actual) {
  return fail("syntax", `Function ${name} expects ${expected} argument(s), received ${actual}`, {
    function: name,
    expected,
    actual,
  });
}

function isDimensionless(quantity) {
  return dimensionEquals(quantity.dimension, DIMENSIONLESS);
}

function angleToDegrees(quantity) {
  if (isDimensionless(quantity)) return { ok: true, value: quantity.value };
  if (dimensionEquals(quantity.dimension, ANGLE)) {
    const converted = convertQuantity(quantity, "deg");
    if (!converted.ok) return converted;
    return { ok: true, value: converted.quantity.value };
  }
  return fail("dimensionMismatch", "Trigonometric functions accept a number or an angle", {
    actualDimension: dimensionLabel(quantity.dimension),
    expectedDimension: "angle or dimensionless",
  });
}

function applyBinary(op, left, right) {
  switch (op) {
    case "+":
    case "-": {
      if (!dimensionEquals(left.dimension, right.dimension)) {
        return fail("dimensionMismatch", `Cannot apply '${op}' to ${dimensionLabel(left.dimension)} and ${dimensionLabel(right.dimension)}`, {
          operation: op,
          leftDimension: dimensionLabel(left.dimension),
          rightDimension: dimensionLabel(right.dimension),
        });
      }
      const converted = convertQuantity(right, left.unit);
      if (!converted.ok) return converted;
      const value = op === "+" ? left.value + converted.quantity.value : left.value - converted.quantity.value;
      return finiteQuantity(value, left.unit, op);
    }
    case "*": {
      const dimension = combineDimensions(left.dimension, right.dimension, 1);
      if (!dimensionIsSupported(dimension)) {
        return fail("dimensionMismatch", `Result ${dimensionLabel(dimension)} is not dimensionless or first-order`, {
          operation: op,
          reason: "unsupportedUnitPower",
          dimension,
          dimensionLabel: dimensionLabel(dimension),
        });
      }
      const unit = Object.keys(normalizeDimension(dimension)).length === 0
        ? "unitless"
        : (dimensionEquals(left.dimension, dimension) ? left.unit : right.unit);
      return finiteQuantity(left.value * right.value, unit, op);
    }
    case "/": {
      if (right.value === 0) return fail("nonFinite", "Division by zero", { operation: op });
      const dimension = combineDimensions(left.dimension, right.dimension, -1);
      if (!dimensionIsSupported(dimension)) {
        return fail("dimensionMismatch", `Result ${dimensionLabel(dimension)} is not dimensionless or first-order`, {
          operation: op,
          reason: "unsupportedUnitPower",
          dimension,
          dimensionLabel: dimensionLabel(dimension),
        });
      }
      const unit = Object.keys(normalizeDimension(dimension)).length === 0
        ? "unitless"
        : (dimensionEquals(left.dimension, dimension) ? left.unit : right.unit);
      return finiteQuantity(left.value / right.value, unit, op);
    }
    case "%": {
      if (!dimensionEquals(left.dimension, right.dimension)) {
        return fail("dimensionMismatch", "Modulo requires operands of the same dimension", {
          operation: op,
          leftDimension: dimensionLabel(left.dimension),
          rightDimension: dimensionLabel(right.dimension),
        });
      }
      const converted = convertQuantity(right, left.unit);
      if (!converted.ok) return converted;
      if (converted.quantity.value === 0) return fail("nonFinite", "Modulo by zero", { operation: op });
      return finiteQuantity(left.value % converted.quantity.value, left.unit, op);
    }
    case "^": {
      if (!isDimensionless(right)) {
        return fail("dimensionMismatch", "Exponent must be dimensionless", {
          operation: op,
          exponentDimension: dimensionLabel(right.dimension),
        });
      }
      if (isDimensionless(left)) {
        return finiteQuantity(Math.pow(left.value, right.value), "unitless", op);
      }
      if (right.value !== 0 && right.value !== 1) {
        const dimension = {};
        for (const [key, exponent] of Object.entries(left.dimension)) dimension[key] = exponent * right.value;
        return fail("dimensionMismatch", `Unit power ${right.value} is unsupported; results must be dimensionless or first-order`, {
          operation: op,
          reason: "unsupportedUnitPower",
          dimension,
          dimensionLabel: dimensionLabel(dimension),
        });
      }
      if (right.value === 0) return { ok: true, quantity: { value: 1, unit: "unitless", dimension: DIMENSIONLESS } };
      return { ok: true, quantity: { value: left.value, unit: left.unit, dimension: left.dimension } };
    }
    default:
      return fail("syntax", `Unsupported operator ${op}`, { operation: op });
  }
}

function applyCall(name, argQuantities) {
  if (!BUILTIN_FUNCTIONS.has(name)) {
    return fail("syntax", `Unknown function ${name}`, { function: name, reason: "unknownFunction" });
  }
  const count = argQuantities.length;
  if (["sin", "cos", "tan", "asin", "acos", "atan", "sinh", "cosh", "tanh", "ceil", "floor", "round", "exp", "sqrt", "abs", "log", "log10"].includes(name)) {
    if (count !== 1) return arityError(name, 1, count);
  }
  if (name === "max" || name === "min") {
    if (count < 2) return arityError(name, "2+", count);
  }

  const first = argQuantities[0];
  switch (name) {
    case "sin":
    case "cos":
    case "tan": {
      const degrees = angleToDegrees(first);
      if (!degrees.ok) return degrees;
      const radians = (degrees.value * Math.PI) / 180;
      const value = name === "sin" ? Math.sin(radians) : name === "cos" ? Math.cos(radians) : Math.tan(radians);
      return finiteQuantity(value, "unitless", name);
    }
    case "asin":
    case "acos":
    case "atan": {
      if (!isDimensionless(first)) {
        return fail("dimensionMismatch", `${name} requires a dimensionless argument`, {
          actualDimension: dimensionLabel(first.dimension),
        });
      }
      if ((name === "asin" || name === "acos") && Math.abs(first.value) > 1) {
        return fail("nonFinite", `${name} domain requires a value in [-1, 1]`, { function: name, value: first.value });
      }
      const radians = name === "asin" ? Math.asin(first.value) : name === "acos" ? Math.acos(first.value) : Math.atan(first.value);
      return finiteQuantity((radians * 180) / Math.PI, "deg", name);
    }
    case "sinh":
    case "cosh":
    case "tanh": {
      if (!isDimensionless(first)) {
        return fail("dimensionMismatch", `${name} requires a dimensionless argument`, {
          actualDimension: dimensionLabel(first.dimension),
        });
      }
      const value = name === "sinh" ? Math.sinh(first.value) : name === "cosh" ? Math.cosh(first.value) : Math.tanh(first.value);
      return finiteQuantity(value, "unitless", name);
    }
    case "ceil":
    case "floor":
    case "round": {
      const value = name === "ceil" ? Math.ceil(first.value) : name === "floor" ? Math.floor(first.value) : Math.round(first.value);
      return finiteQuantity(value, first.unit, name);
    }
    case "abs":
      return finiteQuantity(Math.abs(first.value), first.unit, name);
    case "exp": {
      if (!isDimensionless(first)) {
        return fail("dimensionMismatch", "exp requires a dimensionless argument", {
          actualDimension: dimensionLabel(first.dimension),
        });
      }
      return finiteQuantity(Math.exp(first.value), "unitless", name);
    }
    case "log":
    case "log10": {
      if (!isDimensionless(first)) {
        return fail("dimensionMismatch", `${name} requires a dimensionless argument`, {
          actualDimension: dimensionLabel(first.dimension),
        });
      }
      if (first.value <= 0) return fail("nonFinite", `${name} domain requires a positive argument`, { function: name });
      return finiteQuantity(name === "log" ? Math.log(first.value) : Math.log10(first.value), "unitless", name);
    }
    case "sqrt": {
      if (!isDimensionless(first)) {
        return fail("dimensionMismatch", "sqrt requires a dimensionless argument; unit powers stay first-order", {
          actualDimension: dimensionLabel(first.dimension),
        });
      }
      if (first.value < 0) return fail("nonFinite", "sqrt domain requires a non-negative argument", { function: name });
      return finiteQuantity(Math.sqrt(first.value), "unitless", name);
    }
    case "max":
    case "min": {
      for (const quantity of argQuantities) {
        if (!dimensionEquals(first.dimension, quantity.dimension)) {
          return fail("dimensionMismatch", `${name} requires arguments of one dimension`, {
            leftDimension: dimensionLabel(first.dimension),
            rightDimension: dimensionLabel(quantity.dimension),
          });
        }
      }
      const values = [];
      for (const quantity of argQuantities) {
        const converted = convertQuantity(quantity, first.unit);
        if (!converted.ok) return converted;
        values.push(converted.quantity.value);
      }
      const value = name === "max" ? Math.max(...values) : Math.min(...values);
      return finiteQuantity(value, first.unit, name);
    }
    default:
      return fail("syntax", `Unknown function ${name}`, { function: name });
  }
}

function evaluateAst(node, context) {
  switch (node.type) {
    case "number": {
      const made = makeQuantity(node.value, node.unit ?? "unitless");
      return made.ok ? { ok: true, quantity: made.quantity } : { ok: false, error: made.error };
    }
    case "identifier": {
      if (node.name === "pi") {
        return { ok: true, quantity: { value: Math.PI, unit: "unitless", dimension: DIMENSIONLESS } };
      }
      context.onDependency?.(node.name);
      const resolved = context.resolve(node.name);
      if (!resolved.ok) return { ok: false, error: resolved.error };
      for (const dependency of resolved.dependsOn ?? []) context.onDependency?.(dependency);
      return { ok: true, quantity: resolved.quantity };
    }
    case "unary": {
      const operand = evaluateAst(node.operand, context);
      if (!operand.ok) return operand;
      if (node.op === "+") return { ok: true, quantity: operand.quantity };
      return finiteQuantity(-operand.quantity.value, operand.quantity.unit, "unary-");
    }
    case "binary": {
      const left = evaluateAst(node.left, context);
      if (!left.ok) return left;
      const right = evaluateAst(node.right, context);
      if (!right.ok) return right;
      return applyBinary(node.op, left.quantity, right.quantity);
    }
    case "call": {
      const args = [];
      for (const arg of node.args) {
        const evaluated = evaluateAst(arg, context);
        if (!evaluated.ok) return evaluated;
        args.push(evaluated.quantity);
      }
      return applyCall(node.name, args);
    }
    default:
      return fail("syntax", `Unsupported AST node ${node.type}`, { nodeType: node.type });
  }
}

// ---------------------------------------------------------------------------
// Variables (history rows) and query variables (named QuerySpec rows)
// ---------------------------------------------------------------------------

const VARIABLE_TYPES = new Set(["length", "angle", "number", "any"]);
const QUERY_REF_KINDS = new Set([
  "body",
  "face",
  "edge",
  "vertex",
  "plane",
  "curve",
  "surface",
  "region",
  "feature",
  "sketch",
]);

export function validateVariableName(name) {
  if (typeof name !== "string" || !VARIABLE_NAME_PATTERN.test(name)) {
    return fail("invalidName", `Invalid variable name ${JSON.stringify(name)}; expected [A-Za-z_][A-Za-z0-9_]*`, {
      name,
      pattern: "[A-Za-z_][A-Za-z0-9_]*",
    });
  }
  return { ok: true, name };
}

function normalizeHistoryPosition(value) {
  return Number.isInteger(value) && value >= 0 ? value : null;
}

function validateVariableRow(row, index) {
  if (!isPlainObject(row)) {
    return fail("syntax", `Variable row ${index} must be an object`, { rowIndex: index });
  }
  const nameCheck = validateVariableName(row.name);
  if (!nameCheck.ok) return nameCheck;
  if (!VARIABLE_TYPES.has(row.type)) {
    return fail("unsupportedType", `Unsupported variable type ${JSON.stringify(row.type)}`, {
      rowId: row.id,
      name: row.name,
      type: row.type,
    });
  }
  if (typeof row.expression !== "string") {
    return fail("syntax", `Variable ${row.name} requires an expression string`, { name: row.name });
  }
  const historyPosition = normalizeHistoryPosition(row.historyPosition);
  if (historyPosition === null) {
    return fail("syntax", `Variable ${row.name} requires a non-negative integer historyPosition`, {
      name: row.name,
      historyPosition: row.historyPosition,
    });
  }
  return {
    ok: true,
    row: {
      id: typeof row.id === "string" && row.id ? row.id : `var-${index}`,
      name: row.name,
      type: row.type,
      expression: row.expression,
      historyPosition,
    },
  };
}

function validateQueryVariableRow(row, index) {
  if (!isPlainObject(row)) {
    return fail("syntax", `Query variable row ${index} must be an object`, { rowIndex: index });
  }
  const nameCheck = validateVariableName(row.name);
  if (!nameCheck.ok) return nameCheck;
  const historyPosition = normalizeHistoryPosition(row.historyPosition);
  if (historyPosition === null) {
    return fail("syntax", `Query variable ${row.name} requires a non-negative integer historyPosition`, {
      name: row.name,
      historyPosition: row.historyPosition,
    });
  }
  if (!isPlainObject(row.query)) {
    return fail("invalidQuery", `Query variable ${row.name} requires a QuerySpec`, { name: row.name });
  }
  return {
    ok: true,
    row: {
      id: typeof row.id === "string" && row.id ? row.id : `qvar-${index}`,
      name: row.name,
      historyPosition,
      paramsVersion: Number.isInteger(row.paramsVersion) ? row.paramsVersion : 1,
      query: row.query,
    },
  };
}

function visibleAt(rows, historyPosition) {
  return rows.filter((entry) => entry.row.historyPosition <= historyPosition);
}

/**
 * Validate name grammar, types, and shared visible-name uniqueness. Numeric and
 * query variables share one namespace: a visible duplicate is duplicateName.
 */
export function validateVariableHistory({
  variables = [],
  queryVariables = [],
  historyPosition = Number.MAX_SAFE_INTEGER,
} = {}) {
  const numeric = [];
  for (const [index, row] of (variables ?? []).entries()) {
    const checked = validateVariableRow(row, index);
    if (!checked.ok) return checked;
    numeric.push({ row: checked.row, index });
  }
  const query = [];
  for (const [index, row] of (queryVariables ?? []).entries()) {
    const checked = validateQueryVariableRow(row, index);
    if (!checked.ok) return checked;
    query.push({ row: checked.row, index });
  }

  const visible = [...visibleAt(numeric, historyPosition), ...visibleAt(query, historyPosition)].sort(
    (a, b) => a.row.historyPosition - b.row.historyPosition || a.index - b.index,
  );
  const byName = new Map();
  for (const entry of visible) {
    const list = byName.get(entry.row.name) ?? [];
    list.push(entry.row);
    byName.set(entry.row.name, list);
  }
  for (const [name, rows] of [...byName.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (rows.length > 1) {
      return fail("duplicateName", `Duplicate visible variable name ${name}`, {
        name,
        rows: rows.map((row) => ({ id: row.id, name: row.name, historyPosition: row.historyPosition })),
      });
    }
  }
  return { ok: true, numeric, query };
}

function variableTypeMatches(type, dimension) {
  if (type === "length") return dimensionEquals(dimension, LENGTH);
  if (type === "angle") return dimensionEquals(dimension, ANGLE);
  if (type === "number") return dimensionEquals(dimension, DIMENSIONLESS);
  return false;
}

function createVariableEvaluator({ variables = [], queryVariables = [] } = {}) {
  const numericRows = variables.map((row, index) => ({ row, index }));
  const queryRows = queryVariables.map((row, index) => ({ row, index }));
  const memo = new Map();

  function resolveName(name, visibilityPosition, stack) {
    const numericMatches = numericRows.filter(
      (entry) => entry.row.name === name && entry.row.historyPosition <= visibilityPosition,
    );
    const queryMatches = queryRows.filter(
      (entry) => entry.row.name === name && entry.row.historyPosition <= visibilityPosition,
    );
    const total = numericMatches.length + queryMatches.length;
    if (total === 0) {
      return {
        ok: false,
        error: makeError("unknownVariable", `Unknown variable ${name} at historyPosition ${visibilityPosition}`, {
          name,
          historyPosition: visibilityPosition,
          futureSearch: false,
        }),
        dependsOn: [],
      };
    }
    if (total > 1) {
      return {
        ok: false,
        error: makeError("duplicateName", `Duplicate visible variable name ${name}`, {
          name,
          rows: [...numericMatches, ...queryMatches].map((entry) => ({
            id: entry.row.id,
            historyPosition: entry.row.historyPosition,
            kind: entry.row.query ? "queryVariable" : "variable",
          })),
        }),
        dependsOn: [],
      };
    }
    if (queryMatches.length === 1) {
      return {
        ok: false,
        error: makeError("unsupportedType", `Query variable ${name} is not a numeric Quantity`, {
          name,
          reason: "queryVariableInNumericExpression",
        }),
        dependsOn: [name],
      };
    }
    return evaluateVariableRow(numericMatches[0].row, stack);
  }

  function evaluateVariableRow(row, stack) {
    const checked = validateVariableRow(row, 0);
    if (!checked.ok) return { ...checked, dependsOn: [] };
    const definition = checked.row;
    if (definition.type === "any") {
      return {
        ok: false,
        error: makeError("unsupportedType", `Variable ${definition.name} has type Any and is unsupported for numeric evaluation`, {
          name: definition.name,
          type: "any",
          reason: "AnyIsNotNumeric",
        }),
        dependsOn: [definition.name],
      };
    }

    const cycleIndex = stack.findIndex((entry) => entry.rowId === definition.id);
    if (cycleIndex >= 0) {
      const chain = [...stack.slice(cycleIndex).map((entry) => entry.name), definition.name];
      return {
        ok: false,
        error: makeError("cycle", `Variable cycle: ${chain.join(" -> ")}`, { chain }),
        dependsOn: sortedUnique(chain),
      };
    }

    const cacheKey = `${definition.id}|${definition.historyPosition}|${definition.name}`;
    if (memo.has(cacheKey)) return memo.get(cacheKey);

    const parsed = parseExpression(definition.expression);
    if (!parsed.ok) {
      const result = { ok: false, error: parsed.error, dependsOn: [definition.name] };
      memo.set(cacheKey, result);
      return result;
    }

    const nextStack = [...stack, { rowId: definition.id, name: definition.name }];
    const dependencies = new Set();
    const evaluated = evaluateAst(parsed.ast, {
      onDependency(name) {
        dependencies.add(name);
      },
      resolve(name) {
        const result = resolveName(name, definition.historyPosition, nextStack);
        for (const dependency of result.dependsOn ?? []) dependencies.add(dependency);
        return result;
      },
    });

    let result;
    if (!evaluated.ok) {
      result = { ok: false, error: evaluated.error, dependsOn: sortedUnique(dependencies) };
    } else if (!variableTypeMatches(definition.type, evaluated.quantity.dimension)) {
      result = {
        ok: false,
        error: makeError(
          "dimensionMismatch",
          `Variable ${definition.name} declares ${definition.type} but evaluates to ${dimensionLabel(evaluated.quantity.dimension)}`,
          {
            name: definition.name,
            expectedType: definition.type,
            actualDimension: dimensionLabel(evaluated.quantity.dimension),
          },
        ),
        dependsOn: sortedUnique(dependencies),
      };
    } else if (!Number.isFinite(evaluated.quantity.value)) {
      result = {
        ok: false,
        error: makeError("nonFinite", `Variable ${definition.name} is non-finite`, { name: definition.name }),
        dependsOn: sortedUnique(dependencies),
      };
    } else {
      result = {
        ok: true,
        quantity: evaluated.quantity,
        dependsOn: sortedUnique(dependencies),
        rowId: definition.id,
        name: definition.name,
        type: definition.type,
        historyPosition: definition.historyPosition,
      };
    }
    memo.set(cacheKey, result);
    return result;
  }

  return { resolveName, evaluateVariableRow, numericRows, queryRows };
}

function evalFailure(error, { validity = "invalid", dependsOn = [], revision = null } = {}) {
  return { ok: false, error, validity, dependsOn: sortedUnique(dependsOn), revision };
}

function evalSuccess(quantity, { dependsOn = [], revision = null } = {}) {
  return { ok: true, value: quantity, validity: "valid", dependsOn: sortedUnique(dependsOn), revision };
}

/**
 * Evaluate an expression intent or source string against numeric variable rows.
 * Failures never expose a numeric value property.
 */
export function evaluateExpression(expressionOrIntent, options = {}) {
  const revision = options.revision ?? "params-unpinned";
  const source =
    typeof expressionOrIntent === "string"
      ? expressionOrIntent
      : expressionOrIntent?.source ?? expressionOrIntent?.expression;
  const parsed =
    typeof expressionOrIntent === "string"
      ? parseExpression(expressionOrIntent)
      : expressionOrIntent?.ast
        ? { ok: true, ast: expressionOrIntent.ast }
        : parseExpression(source);
  if (!parsed.ok) return evalFailure(parsed.error, { revision });

  if (options.trigConvention !== undefined && options.trigConvention !== "degrees") {
    return evalFailure(
      makeError(
        "invalidTrigConvention",
        `Trigonometric convention ${JSON.stringify(options.trigConvention)} is rejected; the parameter algebra is degree-based`,
        { convention: options.trigConvention, supported: ["degrees"] },
      ),
      { revision },
    );
  }

  const variables = options.variables ?? [];
  const queryVariables = options.queryVariables ?? [];
  const historyPosition = options.historyPosition ?? Number.MAX_SAFE_INTEGER;
  const validated = validateVariableHistory({ variables, queryVariables, historyPosition });
  if (!validated.ok) return evalFailure(validated.error, { revision });

  const evaluator = createVariableEvaluator({ variables, queryVariables });
  const dependencies = new Set();
  const evaluated = evaluateAst(parsed.ast, {
    onDependency(name) {
      dependencies.add(name);
    },
    resolve(name) {
      const result = evaluator.resolveName(name, historyPosition, []);
      for (const dependency of result.dependsOn ?? []) dependencies.add(dependency);
      return result;
    },
  });

  if (!evaluated.ok) {
    return evalFailure(evaluated.error, { revision, dependsOn: [...dependencies] });
  }
  if (!dimensionIsSupported(evaluated.quantity.dimension)) {
    return evalFailure(
      makeError("dimensionMismatch", "Result dimension is not dimensionless or first-order", {
        reason: "unsupportedUnitPower",
        dimension: evaluated.quantity.dimension,
        dimensionLabel: dimensionLabel(evaluated.quantity.dimension),
      }),
      { revision, dependsOn: [...dependencies] },
    );
  }
  if (!Number.isFinite(evaluated.quantity.value)) {
    return evalFailure(makeError("nonFinite", "Non-finite expression result", {}), {
      revision,
      dependsOn: [...dependencies],
    });
  }
  return evalSuccess(evaluated.quantity, { revision, dependsOn: [...dependencies] });
}

/**
 * Evaluate one visible numeric variable by name at a history position.
 */
export function evaluateVariable({
  variables = [],
  queryVariables = [],
  name,
  historyPosition = Number.MAX_SAFE_INTEGER,
  revision = "params-unpinned",
} = {}) {
  const nameCheck = validateVariableName(name);
  if (!nameCheck.ok) return evalFailure(nameCheck.error, { revision });
  const validated = validateVariableHistory({ variables, queryVariables, historyPosition });
  if (!validated.ok) return evalFailure(validated.error, { revision });
  const evaluator = createVariableEvaluator({ variables, queryVariables });
  const resolved = evaluator.resolveName(name, historyPosition, []);
  if (!resolved.ok) {
    return evalFailure(resolved.error, { revision, dependsOn: [name, ...(resolved.dependsOn ?? [])] });
  }
  return evalSuccess(resolved.quantity, {
    revision,
    dependsOn: [name, ...(resolved.dependsOn ?? [])],
  });
}

/**
 * Evaluate the full visible variable table. Any visible type:Any row fails the
 * numeric service closed rather than being coerced to a number.
 */
export function evaluateVariables({
  variables = [],
  queryVariables = [],
  historyPosition = Number.MAX_SAFE_INTEGER,
  revision = "params-unpinned",
} = {}) {
  const validated = validateVariableHistory({ variables, queryVariables, historyPosition });
  if (!validated.ok) return evalFailure(validated.error, { revision });

  const ordered = [...validated.numeric].sort(
    (a, b) => a.row.historyPosition - b.row.historyPosition || a.index - b.index,
  );
  const values = {};
  const dependsOnByVariable = {};
  const order = [];
  for (const entry of ordered) {
    if (entry.row.historyPosition > historyPosition) continue;
    const result = evaluateVariable({
      variables,
      queryVariables,
      name: entry.row.name,
      historyPosition: entry.row.historyPosition,
      revision,
    });
    if (!result.ok) {
      return evalFailure(result.error, {
        revision,
        validity: result.validity,
        dependsOn: result.dependsOn,
      });
    }
    values[entry.row.name] = result.value;
    dependsOnByVariable[entry.row.name] = result.dependsOn;
    order.push({
      name: entry.row.name,
      historyPosition: entry.row.historyPosition,
      value: result.value,
    });
  }

  const evaluator = createVariableEvaluator({ variables, queryVariables });
  const queryVisible = [...validated.query]
    .filter((entry) => entry.row.historyPosition <= historyPosition)
    .sort((a, b) => a.row.historyPosition - b.row.historyPosition || a.index - b.index);
  const queryValues = {};
  for (const entry of queryVisible) {
    const result = evaluateQueryVariable({
      queryVariables,
      name: entry.row.name,
      historyPosition,
      revision,
    });
    if (!result.ok) return result;
    queryValues[entry.row.name] = result.refs;
  }

  return {
    ok: true,
    values,
    dependsOnByVariable,
    order,
    queryValues,
    revision,
    historyPosition,
  };
}

// ---------------------------------------------------------------------------
// Minimal query variables (named QuerySpec rows)
// ---------------------------------------------------------------------------

function refKey(ref) {
  return `${ref.kind}:${ref.id}`;
}

function normalizeRefs(refs) {
  if (!Array.isArray(refs)) {
    return fail("invalidQuery", "QuerySpec literal.refs must be an array", { reason: "refsNotArray" });
  }
  const seen = new Set();
  const out = [];
  for (const ref of refs) {
    if (!isPlainObject(ref) || !QUERY_REF_KINDS.has(ref.kind) || typeof ref.id !== "string" || !ref.id) {
      return fail("invalidQuery", "QuerySpec refs require a known kind and a non-empty id", {
        reason: "invalidRef",
        ref,
      });
    }
    const key = refKey(ref);
    if (!seen.has(key)) {
      seen.add(key);
      out.push({ kind: ref.kind, id: ref.id });
    }
  }
  return { ok: true, refs: out };
}

function evaluateQuerySpecInternal(spec, context) {
  if (!isPlainObject(spec) || typeof spec.kind !== "string") {
    return fail("invalidQuery", "QuerySpec requires a string kind", { reason: "missingKind" });
  }
  switch (spec.kind) {
    case "literal":
      return normalizeRefs(spec.refs);
    case "union":
    case "intersect": {
      if (!Array.isArray(spec.operands) || spec.operands.length < 2) {
        return fail("invalidQuery", `${spec.kind} requires at least two operands`, { kind: spec.kind });
      }
      const results = [];
      for (const operand of spec.operands) {
        const evaluated = evaluateQuerySpecInternal(operand, context);
        if (!evaluated.ok) return evaluated;
        results.push(evaluated.refs);
      }
      if (spec.kind === "union") {
        const seen = new Set();
        const refs = [];
        for (const list of results) {
          for (const ref of list) {
            if (!seen.has(refKey(ref))) {
              seen.add(refKey(ref));
              refs.push(ref);
            }
          }
        }
        return { ok: true, refs };
      }
      const [first, ...rest] = results;
      return {
        ok: true,
        refs: first.filter((ref) => rest.every((list) => list.some((candidate) => refKey(candidate) === refKey(ref)))),
      };
    }
    case "subtract": {
      const left = evaluateQuerySpecInternal(spec.left, context);
      if (!left.ok) return left;
      const right = evaluateQuerySpecInternal(spec.right, context);
      if (!right.ok) return right;
      const rightKeys = new Set(right.refs.map(refKey));
      return { ok: true, refs: left.refs.filter((ref) => !rightKeys.has(refKey(ref))) };
    }
    case "variable":
      return resolveQueryVariable(spec.name, context);
    default:
      return fail("invalidQuery", `Unsupported QuerySpec kind ${spec.kind}`, { kind: spec.kind });
  }
}

function resolveQueryVariable(name, context) {
  const validated = validateVariableName(name);
  if (!validated.ok) return validated;
  const matches = (context.queryRows ?? []).filter(
    (entry) => entry.row.name === name && entry.row.historyPosition <= context.historyPosition,
  );
  if (matches.length === 0) {
    return fail("unknownQueryVariable", `Unknown query variable ${name} at historyPosition ${context.historyPosition}`, {
      name,
      historyPosition: context.historyPosition,
      futureSearch: false,
    });
  }
  if (matches.length > 1) {
    return fail("duplicateName", `Duplicate visible query variable name ${name}`, {
      name,
      rows: matches.map((entry) => ({ id: entry.row.id, historyPosition: entry.row.historyPosition })),
    });
  }
  const row = matches[0].row;
  const cycleIndex = context.stack.findIndex((entry) => entry.rowId === row.id);
  if (cycleIndex >= 0) {
    const chain = [...context.stack.slice(cycleIndex).map((entry) => entry.name), row.name];
    return fail("queryVariableCycle", `Query variable cycle: ${chain.join(" -> ")}`, { chain });
  }
  const nested = {
    ...context,
    stack: [...context.stack, { rowId: row.id, name: row.name }],
  };
  const evaluated = evaluateQuerySpecInternal(row.query, nested);
  if (!evaluated.ok) return evaluated;
  return { ok: true, refs: evaluated.refs, paramsVersion: row.paramsVersion, name: row.name };
}

export function evaluateQuerySpec(spec, {
  queryVariables = [],
  variables = [],
  historyPosition = Number.MAX_SAFE_INTEGER,
  revision = "params-unpinned",
} = {}) {
  const validated = validateVariableHistory({ variables, queryVariables, historyPosition });
  if (!validated.ok) return evalFailure(validated.error, { revision });
  const context = {
    queryRows: validated.query,
    historyPosition,
    stack: [],
  };
  const result = evaluateQuerySpecInternal(spec, context);
  if (!result.ok) return evalFailure(result.error, { revision });
  return {
    ok: true,
    refs: result.refs,
    revision,
    historyPosition,
  };
}

export function evaluateQueryVariable({
  queryVariables = [],
  variables = [],
  name,
  historyPosition = Number.MAX_SAFE_INTEGER,
  revision = "params-unpinned",
} = {}) {
  const nameCheck = validateVariableName(name);
  if (!nameCheck.ok) return evalFailure(nameCheck.error, { revision });
  const validated = validateVariableHistory({ variables, queryVariables, historyPosition });
  if (!validated.ok) return evalFailure(validated.error, { revision });
  const resolved = resolveQueryVariable(name, {
    queryRows: validated.query,
    historyPosition,
    stack: [],
  });
  if (!resolved.ok) return evalFailure(resolved.error, { revision });
  return {
    ok: true,
    name: resolved.name,
    refs: resolved.refs,
    paramsVersion: resolved.paramsVersion,
    revision,
    historyPosition,
  };
}

export function evaluateQueryVariables({
  queryVariables = [],
  variables = [],
  historyPosition = Number.MAX_SAFE_INTEGER,
  revision = "params-unpinned",
} = {}) {
  const validated = validateVariableHistory({ variables, queryVariables, historyPosition });
  if (!validated.ok) return evalFailure(validated.error, { revision });
  const visible = [...validated.query]
    .filter((entry) => entry.row.historyPosition <= historyPosition)
    .sort((a, b) => a.row.historyPosition - b.row.historyPosition || a.index - b.index);
  const values = {};
  for (const entry of visible) {
    const result = evaluateQueryVariable({
      queryVariables,
      variables,
      name: entry.row.name,
      historyPosition,
      revision,
    });
    if (!result.ok) return result;
    values[entry.row.name] = result.refs;
  }
  return { ok: true, values, revision, historyPosition };
}

function sameRefList(a, b) {
  if (!Array.isArray(a) || !Array.isArray(b)) return false;
  if (a.length !== b.length) return false;
  return a.every((ref, index) => refKey(ref) === refKey(b[index]));
}

/**
 * Reevaluate a compiled query-variable expansion. A different pinned revision or
 * a paramsVersion change invalidates the static expansion instead of reusing it.
 */
export function evaluateCompiledQueryVariable(compiled, {
  queryVariables = [],
  variables = [],
  historyPosition = Number.MAX_SAFE_INTEGER,
  revision = "params-unpinned",
} = {}) {
  if (!isPlainObject(compiled) || typeof compiled.queryVariableName !== "string") {
    return evalFailure(makeError("invalidQuery", "Compiled query variable requires queryVariableName", {}), {
      revision,
    });
  }
  if (compiled.sourceRevision !== revision) {
    return evalFailure(
      makeError("staleCompiledQueryVariable", "Compiled expansion revision differs; dirty reevaluation required", {
        compiledRevision: compiled.sourceRevision,
        revision,
      }),
      { revision, validity: "stale" },
    );
  }
  const matches = queryVariables.filter(
    (row) => row?.name === compiled.queryVariableName && row.historyPosition <= historyPosition,
  );
  if (matches.length !== 1) {
    return evalFailure(
      makeError("staleQueryVariableDependency", "Query variable row is missing or duplicated", {
        name: compiled.queryVariableName,
        matches: matches.length,
      }),
      { revision, validity: "stale" },
    );
  }
  if (matches[0].paramsVersion !== compiled.paramsVersion) {
    return evalFailure(
      makeError("staleQueryVariableDependency", "Query variable paramsVersion changed; reevaluate", {
        name: compiled.queryVariableName,
        compiledParamsVersion: compiled.paramsVersion,
        currentParamsVersion: matches[0].paramsVersion,
      }),
      { revision, validity: "stale" },
    );
  }
  const fresh = evaluateQueryVariable({
    queryVariables,
    variables,
    name: compiled.queryVariableName,
    historyPosition,
    revision,
  });
  if (!fresh.ok) return fresh;
  return {
    ...fresh,
    reevaluated: true,
    changed: !sameRefList(compiled.refs, fresh.refs),
    previousRefs: Array.isArray(compiled.refs) ? compiled.refs : [],
  };
}

// ---------------------------------------------------------------------------
// Expression snapshots (intent / evaluated snapshot separation)
// ---------------------------------------------------------------------------

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (isPlainObject(value)) {
    return Object.fromEntries(
      Object.keys(value)
        .filter((key) => value[key] !== undefined)
        .sort()
        .map((key) => [key, canonicalize(value[key])]),
    );
  }
  return value;
}

function sha256(text) {
  return createHash("sha256").update(text).digest("hex");
}

function digestOf(value) {
  return sha256(JSON.stringify(canonicalize(value)));
}

function deepFreeze(value) {
  if (value && typeof value === "object" && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const key of Object.keys(value)) deepFreeze(value[key]);
  }
  return value;
}

function resolutionEntry(result) {
  return {
    rowId: result.rowId,
    historyPosition: result.historyPosition,
    type: result.type,
    quantity: result.quantity,
  };
}

/**
 * Create an immutable evaluated snapshot: expression intent + source revision +
 * variable resolution + EvalResult. Later edits produce new snapshots and never
 * mutate historical ones.
 */
export function createExpressionSnapshot({
  expression,
  variables = [],
  queryVariables = [],
  historyPosition = Number.MAX_SAFE_INTEGER,
  revision,
  defaultUnit = null,
} = {}) {
  if (typeof revision !== "string" || revision.length === 0) {
    return { ok: false, error: makeError("syntax", "Snapshot revision is required", { field: "revision" }) };
  }
  const intentCheck = createExpressionIntent(expression);
  const result = evaluateExpression(
    intentCheck.ok ? intentCheck.intent : expression,
    { variables, queryVariables, historyPosition, revision },
  );
  const evaluator = createVariableEvaluator({ variables, queryVariables });
  const variableResolution = {};
  for (const name of result.dependsOn ?? []) {
    if (name === "pi") continue;
    const resolved = evaluator.resolveName(name, historyPosition, []);
    variableResolution[name] = resolved.ok
      ? resolutionEntry(resolved)
      : { unresolved: true, error: resolved.error ?? null };
  }
  const snapshotId = digestOf({
    expression,
    revision,
    historyPosition,
    defaultUnit,
    result,
    variableResolution,
  });
  const snapshot = deepFreeze({
    version: PARAM_SERVICE_VERSION,
    snapshotId,
    expression,
    expressionHash: sha256(String(expression)),
    intent: {
      kind: "expression",
      source: expression,
      sourceHash: sha256(String(expression)),
      ast: intentCheck.ok ? intentCheck.intent.ast : null,
    },
    revision,
    historyPosition,
    defaultUnit,
    result,
    variableResolution,
    immutable: true,
  });
  return { ok: result.ok, snapshot, result, error: result.error };
}

function currentResolutionFor(evaluator, names, historyPosition) {
  const resolution = {};
  for (const name of names) {
    if (name === "pi") continue;
    const resolved = evaluator.resolveName(name, historyPosition, []);
    resolution[name] = resolved.ok ? resolutionEntry(resolved) : { unresolved: true };
  }
  return resolution;
}

function resolutionsEqual(a, b) {
  const keysA = Object.keys(a ?? {}).sort();
  const keysB = Object.keys(b ?? {}).sort();
  if (keysA.length !== keysB.length || keysA.some((key, index) => key !== keysB[index])) return false;
  for (const key of keysA) {
    const left = a[key];
    const right = b[key];
    if (!left || !right) return false;
    if (left.unresolved || right.unresolved) {
      if (!(left.unresolved && right.unresolved)) return false;
      continue;
    }
    if (left.rowId !== right.rowId || left.historyPosition !== right.historyPosition) return false;
    if (!quantityEquivalent(left.quantity, right.quantity)) return false;
  }
  return true;
}

/**
 * Reopen a historical snapshot. Reusing it under a different visible variable
 * scope without a new revision is rejected as a silent rewrite.
 */
export function reopenExpressionSnapshot(snapshot, options = {}) {
  if (!isPlainObject(snapshot) || snapshot.version !== PARAM_SERVICE_VERSION || snapshot.immutable !== true) {
    return evalFailure(makeError("invalidSnapshot", "A valid immutable snapshot is required", {}), {
      revision: options.revision ?? null,
    });
  }
  const revision = options.revision ?? snapshot.revision;
  if (revision !== snapshot.revision) {
    return evalFailure(
      makeError("explicitRevisionRequired", "Snapshot reuse across revisions requires explicit reevaluation", {
        snapshotRevision: snapshot.revision,
        requestedRevision: revision,
      }),
      { validity: "stale", revision: snapshot.revision, dependsOn: snapshot.result.dependsOn },
    );
  }
  const historyPosition = options.historyPosition ?? snapshot.historyPosition;
  const evaluator = createVariableEvaluator({
    variables: options.variables ?? [],
    queryVariables: options.queryVariables ?? [],
  });
  const currentResolution = currentResolutionFor(
    evaluator,
    Object.keys(snapshot.variableResolution ?? {}),
    historyPosition,
  );
  if (!resolutionsEqual(snapshot.variableResolution, currentResolution)) {
    return evalFailure(
      makeError("snapshotRewrite", "Historical snapshot would be silently rewritten under a different variable scope", {
        expected: snapshot.variableResolution,
        actual: currentResolution,
      }),
      { validity: "stale", revision: snapshot.revision, dependsOn: snapshot.result.dependsOn },
    );
  }
  const current = evaluateExpression(snapshot.expression, {
    variables: options.variables ?? [],
    queryVariables: options.queryVariables ?? [],
    historyPosition,
    revision: snapshot.revision,
  });
  if (!current.ok || !quantityEquivalent(current.value, snapshot.result.value)) {
    return evalFailure(
      makeError("snapshotRewrite", "Historical snapshot value would change without a new revision", {
        previousValue: snapshot.result.value ?? null,
        currentValue: current.ok ? current.value : null,
        cause: current.ok ? null : current.error,
      }),
      { validity: "stale", revision: snapshot.revision, dependsOn: snapshot.result.dependsOn },
    );
  }
  return { ok: true, snapshot, result: snapshot.result, unchanged: true };
}

/**
 * Explicitly create a new snapshot revision from a historical snapshot. The
 * previous snapshot stays immutable and separately addressable.
 */
export function reviseExpressionSnapshot(snapshot, {
  expression = snapshot?.expression,
  variables = [],
  queryVariables = [],
  historyPosition = snapshot?.historyPosition,
  revision,
  defaultUnit = snapshot?.defaultUnit ?? null,
} = {}) {
  if (!isPlainObject(snapshot) || snapshot.version !== PARAM_SERVICE_VERSION) {
    return { ok: false, error: makeError("invalidSnapshot", "A valid snapshot is required", {}) };
  }
  if (typeof revision !== "string" || revision.length === 0) {
    return {
      ok: false,
      error: makeError("explicitRevisionRequired", "Reevaluation requires an explicit new revision", {}),
    };
  }
  if (revision === snapshot.revision) {
    return {
      ok: false,
      error: makeError("revisionUnchanged", "Reevaluation requires a new revision distinct from the snapshot revision", {
        revision,
      }),
    };
  }
  const created = createExpressionSnapshot({
    expression,
    variables,
    queryVariables,
    historyPosition,
    revision,
    defaultUnit,
  });
  return {
    ok: created.ok,
    snapshot: created.snapshot,
    result: created.result,
    previousSnapshotId: snapshot.snapshotId,
    error: created.error,
  };
}

// ---------------------------------------------------------------------------
// Shared Tolerance DTO (11 types) with conditional validation
// ---------------------------------------------------------------------------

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
]);

export const MODELING_TOLERANCE_TYPES = Object.freeze([
  "symmetrical",
  "deviation",
  "limits",
  "fit",
  "fitWithTolerance",
  "fitToleranceOnly",
]);

export const TOLERANCE_FIT_STANDARDS = Object.freeze(["ANSI", "ISO"]);
export const TOLERANCE_FIT_TYPES = Object.freeze(["userDefined", "clearance", "transition", "interference"]);

export const TOLERANCE_DIMENSION_APPLICABILITY = Object.freeze({
  "sketch-linear-dimension": true,
  "sketch-angular-dimension": true,
  "drawing-dimension": true,
  "pmi-dimension": true,
  "single-line-distance": false,
  "arc-length": false,
});

const TOLERANCE_COMMON_KEYS = ["precision", "type"];
const TOLERANCE_NUMERIC_TYPES = new Set(["symmetrical", "deviation", "limits"]);
const TOLERANCE_FIT_TYPES_SET = new Set(["fit", "fitWithTolerance", "fitToleranceOnly"]);

function toleranceFailure(field, reason, message, details = {}) {
  return fail("invalidTolerance", message, { field, reason, ...details });
}

function validPrecision(precision) {
  if (precision === "workspace") return true;
  return Number.isInteger(precision) && precision >= 0 && precision <= 6;
}

function validateToleranceQuantity(field, quantity) {
  if (!isPlainObject(quantity)) {
    return toleranceFailure(field, "quantityRequired", `Tolerance ${field} must be a Quantity, not a bare number`);
  }
  const made = makeQuantity(quantity.value, quantity.unit);
  if (!made.ok) {
    return toleranceFailure(field, made.error.code, made.error.message, made.error.details ?? {});
  }
  const dimension = made.quantity.dimension;
  if (!dimensionEquals(dimension, LENGTH) && !dimensionEquals(dimension, ANGLE)) {
    return toleranceFailure(field, "dimensionRequired", `Tolerance ${field} must be a length or angle Quantity`, {
      actualDimension: dimensionLabel(dimension),
    });
  }
  return { ok: true, quantity: made.quantity };
}

function validateNumericPair(upper, lower, { ordered }) {
  const upperCheck = validateToleranceQuantity("upper", upper);
  if (!upperCheck.ok) return upperCheck;
  const lowerCheck = validateToleranceQuantity("lower", lower);
  if (!lowerCheck.ok) return lowerCheck;
  if (!dimensionEquals(upperCheck.quantity.dimension, lowerCheck.quantity.dimension)) {
    return toleranceFailure("lower", "dimensionMismatch", "Tolerance upper and lower must share a dimension", {
      upperDimension: dimensionLabel(upperCheck.quantity.dimension),
      lowerDimension: dimensionLabel(lowerCheck.quantity.dimension),
    });
  }
  if (ordered) {
    const convertedLower = convertQuantity(lowerCheck.quantity, upperCheck.quantity.unit);
    if (!convertedLower.ok) return convertedLower;
    if (convertedLower.quantity.value > upperCheck.quantity.value) {
      return toleranceFailure("lower", "lowerExceedsUpper", "Tolerance lower must not exceed upper", {
        upper: upperCheck.quantity,
        lower: lowerCheck.quantity,
      });
    }
  }
  return { ok: true, upper: upperCheck.quantity, lower: lowerCheck.quantity };
}

function hasAnyOwn(object, keys) {
  return keys.some((key) => Object.prototype.hasOwnProperty.call(object, key));
}

/**
 * Validate the shared Tolerance discriminated union. Conditional fields are
 * required per variant; missing fields are never defaulted (especially not to 0).
 */
export function validateTolerance(tolerance) {
  if (!isPlainObject(tolerance)) {
    return toleranceFailure("tolerance", "notAnObject", "Tolerance must be an object");
  }
  if (typeof tolerance.type !== "string" || !TOLERANCE_TYPES.includes(tolerance.type)) {
    return toleranceFailure("type", "unknownType", `Unknown tolerance type ${JSON.stringify(tolerance.type)}`, {
      allowed: TOLERANCE_TYPES,
    });
  }
  if (!Object.prototype.hasOwnProperty.call(tolerance, "precision")) {
    return toleranceFailure("precision", "required", "Tolerance precision is required");
  }
  if (!validPrecision(tolerance.precision)) {
    return toleranceFailure("precision", "invalidPrecision", "Tolerance precision must be 0..6 or workspace", {
      precision: tolerance.precision,
    });
  }

  const type = tolerance.type;
  const isFit = TOLERANCE_FIT_TYPES_SET.has(type);
  const allowedKeys = new Set(TOLERANCE_COMMON_KEYS);
  if (TOLERANCE_NUMERIC_TYPES.has(type)) {
    allowedKeys.add("deviation");
    if (type === "deviation" || type === "limits") {
      allowedKeys.add("upper");
      allowedKeys.add("lower");
    }
  }
  if (isFit) {
    for (const key of ["standard", "fitType", "holeClass", "shaftClass", "deviation", "upper", "lower"]) {
      allowedKeys.add(key);
    }
  }
  const unknownKey = Object.keys(tolerance).find((key) => !allowedKeys.has(key));
  if (unknownKey) {
    return toleranceFailure(unknownKey, "unknownField", `Field ${unknownKey} is not allowed for tolerance type ${type}`);
  }

  if (type === "default" || type === "none" || type === "basic" || type === "min" || type === "max") {
    return { ok: true, tolerance: { precision: tolerance.precision, type } };
  }

  if (type === "symmetrical") {
    if (!hasAnyOwn(tolerance, ["deviation"])) {
      return toleranceFailure("deviation", "required", "symmetrical tolerance requires deviation");
    }
    const deviation = validateToleranceQuantity("deviation", tolerance.deviation);
    if (!deviation.ok) return deviation;
    return {
      ok: true,
      tolerance: { precision: tolerance.precision, type, deviation: deviation.quantity },
    };
  }

  if (type === "deviation" || type === "limits") {
    if (!hasAnyOwn(tolerance, ["upper"])) {
      return toleranceFailure("upper", "required", `${type} tolerance requires upper`);
    }
    if (!hasAnyOwn(tolerance, ["lower"])) {
      return toleranceFailure("lower", "required", `${type} tolerance requires lower`);
    }
    if (hasAnyOwn(tolerance, ["deviation"])) {
      return toleranceFailure("deviation", "mutuallyExclusive", `${type} tolerance does not accept deviation`);
    }
    const pair = validateNumericPair(tolerance.upper, tolerance.lower, { ordered: type === "limits" });
    if (!pair.ok) return pair;
    return {
      ok: true,
      tolerance: {
        precision: tolerance.precision,
        type,
        upper: pair.upper,
        lower: pair.lower,
      },
    };
  }

  // Fit family.
  if (!hasAnyOwn(tolerance, ["standard"])) {
    return toleranceFailure("standard", "required", `${type} tolerance requires standard`);
  }
  if (!TOLERANCE_FIT_STANDARDS.includes(tolerance.standard)) {
    return toleranceFailure("standard", "invalidStandard", `Unknown fit standard ${JSON.stringify(tolerance.standard)}`, {
      allowed: TOLERANCE_FIT_STANDARDS,
    });
  }
  if (!hasAnyOwn(tolerance, ["fitType"])) {
    return toleranceFailure("fitType", "required", `${type} tolerance requires fitType`);
  }
  if (!TOLERANCE_FIT_TYPES.includes(tolerance.fitType)) {
    return toleranceFailure("fitType", "invalidFitType", `Unknown fitType ${JSON.stringify(tolerance.fitType)}`, {
      allowed: TOLERANCE_FIT_TYPES,
    });
  }
  for (const field of ["holeClass", "shaftClass"]) {
    if (Object.prototype.hasOwnProperty.call(tolerance, field) && (typeof tolerance[field] !== "string" || tolerance[field] === "")) {
      return toleranceFailure(field, "invalidClass", `Tolerance ${field} must be a non-empty string`);
    }
  }

  const hasDeviation = hasAnyOwn(tolerance, ["deviation"]);
  const hasUpper = hasAnyOwn(tolerance, ["upper"]);
  const hasLower = hasAnyOwn(tolerance, ["lower"]);
  if (hasUpper !== hasLower) {
    return toleranceFailure(hasUpper ? "lower" : "upper", "required", "Tolerance upper and lower are required together");
  }
  if (hasDeviation && hasUpper) {
    return toleranceFailure("deviation", "mutuallyExclusive", "Tolerance deviation and upper/lower are mutually exclusive");
  }

  let deviation = null;
  let upper = null;
  let lower = null;
  if (hasDeviation) {
    const checked = validateToleranceQuantity("deviation", tolerance.deviation);
    if (!checked.ok) return checked;
    deviation = checked.quantity;
  }
  if (hasUpper) {
    const pair = validateNumericPair(tolerance.upper, tolerance.lower, { ordered: false });
    if (!pair.ok) return pair;
    upper = pair.upper;
    lower = pair.lower;
  }
  const hasNumeric = Boolean(deviation || (upper && lower));
  const hasHole = typeof tolerance.holeClass === "string";
  const hasShaft = typeof tolerance.shaftClass === "string";

  if (type === "fit") {
    if (hasNumeric) {
      return toleranceFailure("deviation", "notAllowed", "fit tolerance carries classes only; use fitWithTolerance or fitToleranceOnly");
    }
    if (tolerance.fitType === "userDefined") {
      if (!hasHole && !hasShaft) {
        return toleranceFailure("holeClass", "required", "userDefined fit requires a hole or shaft class");
      }
    } else if (!hasHole || !hasShaft) {
      return toleranceFailure(hasHole ? "shaftClass" : "holeClass", "required", `${tolerance.fitType} fit requires both hole and shaft classes`);
    }
  }

  if (type === "fitWithTolerance") {
    if (!hasNumeric) {
      return toleranceFailure("deviation", "required", "fitWithTolerance requires deviation or upper/lower tolerance");
    }
    if (tolerance.fitType !== "userDefined" && (!hasHole || !hasShaft)) {
      return toleranceFailure(hasHole ? "shaftClass" : "holeClass", "required", `${tolerance.fitType} fit requires both hole and shaft classes`);
    }
    if (tolerance.fitType === "userDefined" && !hasHole && !hasShaft) {
      return toleranceFailure("holeClass", "required", "userDefined fitWithTolerance requires a hole or shaft class");
    }
  }

  if (type === "fitToleranceOnly") {
    if (hasHole || hasShaft) {
      return toleranceFailure(hasHole ? "holeClass" : "shaftClass", "notAllowed", "fitToleranceOnly carries tolerance only, not classes");
    }
    if (!hasNumeric) {
      return toleranceFailure("deviation", "required", "fitToleranceOnly requires deviation or upper/lower tolerance");
    }
  }

  const canonical = { precision: tolerance.precision, type };
  canonical.standard = tolerance.standard;
  canonical.fitType = tolerance.fitType;
  if (hasHole) canonical.holeClass = tolerance.holeClass;
  if (hasShaft) canonical.shaftClass = tolerance.shaftClass;
  if (deviation) canonical.deviation = deviation;
  if (upper) canonical.upper = upper;
  if (lower) canonical.lower = lower;
  return { ok: true, tolerance: canonical };
}

/**
 * Reject modeling tolerances on dimensions where the spec forbids them
 * (for example single-line distance and arc length).
 */
export function validateToleranceApplicability(tolerance, dimensionKind) {
  const validated = validateTolerance(tolerance);
  if (!validated.ok) return validated;
  if (!Object.prototype.hasOwnProperty.call(TOLERANCE_DIMENSION_APPLICABILITY, dimensionKind)) {
    return fail("unsupportedDimensionKind", `Unknown tolerance applicability domain ${JSON.stringify(dimensionKind)}`, {
      dimensionKind,
      knownKinds: Object.keys(TOLERANCE_DIMENSION_APPLICABILITY),
    });
  }
  if (TOLERANCE_DIMENSION_APPLICABILITY[dimensionKind] !== true) {
    return fail("toleranceNotApplicable", `Tolerance is not applicable to ${dimensionKind}`, {
      dimensionKind,
      type: validated.tolerance.type,
    });
  }
  return { ok: true, tolerance: validated.tolerance, dimensionKind };
}

/**
 * Round-trip a tolerance through canonical validation + digest.
 */
export function roundTripTolerance(tolerance) {
  const first = validateTolerance(tolerance);
  if (!first.ok) return first;
  const second = validateTolerance(first.tolerance);
  if (!second.ok) return second;
  const firstDigest = digestOf(first.tolerance);
  const secondDigest = digestOf(second.tolerance);
  return {
    ok: true,
    tolerance: second.tolerance,
    digest: secondDigest,
    stable: digestOf(first.tolerance) === digestOf(second.tolerance) && firstDigest === secondDigest,
  };
}

// ---------------------------------------------------------------------------
// Modeling tolerance vs solver/kernel convergence tolerance
// ---------------------------------------------------------------------------

const SOLVER_TOLERANCE_KINDS = Object.freeze({
  solverLengthTolerance: "mm",
  solverAngleTolerance: "deg",
  kernelTolerance: "mm",
});

const MODELING_TOLERANCE_MARKERS = [
  "type",
  "precision",
  "deviation",
  "standard",
  "fitType",
  "upper",
  "lower",
  "holeClass",
  "shaftClass",
];

function looksLikeModelingTolerance(value) {
  return isPlainObject(value) && hasAnyOwn(value, MODELING_TOLERANCE_MARKERS);
}

export function makeSolverTolerance({ kind, value, unit } = {}) {
  return validateSolverConvergenceTolerance({ kind, value, unit }, kind);
}

/**
 * Validate a solver/kernel convergence tolerance. Modeling annotation
 * tolerances are rejected here; they must never become solver inputs.
 */
export function validateSolverConvergenceTolerance(input, expectedKind) {
  if (looksLikeModelingTolerance(input)) {
    return fail(
      "modelingToleranceInSolver",
      "Modeling/annotation Tolerance cannot be used as a solver convergence tolerance",
      { suppliedType: input.type ?? null, expectedKind: expectedKind ?? null },
    );
  }
  if (!isPlainObject(input) || typeof input.kind !== "string" || !SOLVER_TOLERANCE_KINDS[input.kind]) {
    return fail("invalidSolverTolerance", "Solver tolerance requires a known kind", {
      kind: input?.kind ?? null,
      allowed: Object.keys(SOLVER_TOLERANCE_KINDS),
    });
  }
  if (expectedKind !== undefined && input.kind !== expectedKind) {
    return fail("toleranceSemanticsMismatch", `Expected ${expectedKind}, received ${input.kind}`, {
      expectedKind,
      actualKind: input.kind,
    });
  }
  if (typeof input.value !== "number" || !Number.isFinite(input.value) || input.value <= 0) {
    return fail("invalidSolverTolerance", `${input.kind} requires a finite positive value`, {
      kind: input.kind,
      value: input.value,
    });
  }
  const expectedUnit = SOLVER_TOLERANCE_KINDS[input.kind];
  if (input.unit !== expectedUnit) {
    return fail("toleranceSemanticsMismatch", `${input.kind} requires unit ${expectedUnit}`, {
      kind: input.kind,
      expectedUnit,
      actualUnit: input.unit ?? null,
    });
  }
  return {
    ok: true,
    tolerance: { kind: input.kind, value: input.value, unit: expectedUnit },
  };
}

/**
 * Build clearly separated cache/eval key components. There is deliberately no
 * unqualified `tolerance` field: modeling annotation tolerance is a digest,
 * while solver length/angle and kernel tolerances stay numeric convergence
 * tolerances in separate named slots.
 */
export function buildCacheKeyComponents({
  modelingTolerance = null,
  solverLengthTolerance = null,
  solverAngleTolerance = null,
  kernelTolerance = null,
} = {}) {
  const components = {
    modelingToleranceDigest: null,
    solverLengthTolerance: null,
    solverAngleTolerance: null,
    kernelTolerance: null,
  };

  if (modelingTolerance !== null && modelingTolerance !== undefined) {
    if (isPlainObject(modelingTolerance) && SOLVER_TOLERANCE_KINDS[modelingTolerance.kind]) {
      return fail("solverToleranceInModeling", "Solver convergence tolerance cannot be used as modeling Tolerance", {
        kind: modelingTolerance.kind,
      });
    }
    const validated = validateTolerance(modelingTolerance);
    if (!validated.ok) return validated;
    components.modelingToleranceDigest = digestOf(validated.tolerance);
  }

  const slots = [
    ["solverLengthTolerance", solverLengthTolerance],
    ["solverAngleTolerance", solverAngleTolerance],
    ["kernelTolerance", kernelTolerance],
  ];
  for (const [kind, value] of slots) {
    if (value === null || value === undefined) continue;
    const checked = validateSolverConvergenceTolerance(value, kind);
    if (!checked.ok) return checked;
    components[kind] = checked.tolerance;
  }

  return { ok: true, components };
}

/**
 * Extract a numeric value from a successful EvalResult; failures return null so
 * callers cannot silently substitute 0.
 */
export function numericValueOrNull(result) {
  if (!result || result.ok !== true || !isQuantity(result.value)) return null;
  return result.value.value;
}
