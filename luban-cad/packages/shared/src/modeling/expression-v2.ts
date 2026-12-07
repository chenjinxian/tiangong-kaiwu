/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * v2 unit-aware expression parser/evaluator (ADR-MAP-04, MAP-D14/D19/D21).
 *
 * This module is **additive**: the v1 pure-arithmetic evaluator
 * (`../expressions/expression-evaluator.ts`) is untouched and keeps its exact
 * semantics. v1 texts are only ever evaluated through the v1 reader when
 * `parserVersion: 1` is requested; they are never silently reinterpreted with
 * v2 unit/function semantics.
 *
 * Hard properties:
 * - Pure: no `eval` / `new Function`, no I/O, no time/random, no mutation of
 *   caller inputs. Parsing and evaluation are deterministic.
 * - Grammar (v2):
 *     expression      := additive
 *     additive        := multiplicative (("+" | "-") multiplicative)*
 *     multiplicative  := unary (("*" | "/" | "%") unary)*
 *     unary           := ("+" | "-") unary | power
 *     power           := primary ("^" unary)?          // right-associative
 *     primary         := NUMBER [UNIT] | "#" NAME | "pi" | CALL | "(" expression ")"
 *     CALL            := FUNCTION "(" [expression ("," expression)*] ")"
 * - NUMBER is decimal with an optional decimal point and exponent; hex and a
 *   bare "." are rejected. Variables are explicit `#name` references (v1
 *   compatible); bare identifiers are only `pi` and function names.
 * - Units: length mm/cm/m/in/ft/yd (plus um/km aliases) and angle deg/rad
 *   (plus degree/radian aliases); results must be dimensionless or first
 *   power. Higher-order/negative powers and mixed dimensions fail closed.
 * - Trigonometric arguments are degrees: `sin(30) = 0.5`,
 *   `sin(30deg) = 0.5`, and `sin(1rad)` converts radians to degrees first.
 *   Inverse trigonometric functions return degrees.
 * - Evaluation failures are structured (`ok: false` + `error.code`), never a
 *   zero fallback. `dependsOn` is a deterministic sorted closure of variable
 *   names; cycles are detected with an explicit reference chain.
 * - Persistence accepts `{ text, parserVersion, sourceHash?, expectedDimension?,
 *   defaultUnit? }`. Per AG1-CONTRACT-HARDENING CH-P2-02, `sourceHash` is
 *   `"sha256:" + hex(SHA256(UTF8(text)))` and `exprDigest` hashes canonical
 *   metadata `{ text, parserVersion, expectedDimension, defaultUnit }` with
 *   sorted keys/omitted undefined/canonical unit symbols (no node:crypto;
 *   browser safe). Per CH-P2-03, an object without `parserVersion` is read by
 *   the legacy v1 reader, never silently promoted to v2.
 * - Field boundary: a dimensionless result in a length/angle field is
 *   interpreted in `defaultUnit` (mm/deg by default) at the boundary only;
 *   bare literals inside the expression remain dimensionless.
 *
 * Adapter note (params.ts parallel work):
 * This module deliberately does not import `src/params/*` (not present yet at
 * the time of writing, and importing it would couple two parallel deliveries).
 * The local `V2Unit` / `V2Quantity` types are the minimal serializable shape
 * needed by the evaluator. They are structurally compatible with the future
 * shared `Quantity` (`value`, unit symbol, dimension `{length?, angle?}`);
 * a thin adapter can map `V2Quantity` to `Quantity` without changing either
 * contract. If `params.ts` later freezes different unit identity semantics,
 * keep the evaluator's local registry as the parser-side implementation and
 * adapt at the boundary rather than reinterpreting persisted text.
 *
 * No RPC/backend wiring is performed here.
 */

import {
  collectVariableReferences as collectV1VariableReferences,
  evaluateExpression as evaluateV1Expression,
  type ExpressionFailure,
} from "../expressions/expression-evaluator.js";

/**
 * Render an unvalidated contract value for an error message: strings and
 * primitives keep their natural text; objects use canonical JSON instead of
 * Object's '[object Object]'.
 */
function toDisplayText(value: unknown): string {
  if (typeof value === "string") return value;
  if (typeof value === "number") return Number.isNaN(value) ? "NaN" : String(value);
  if (value === null) return "null";
  if (value === undefined) return "undefined";
  try {
    return JSON.stringify(value) ?? "undefined";
  } catch {
    return "unserializable";
  }
}

// =============================================================================
// Constants
// =============================================================================

/** Parser version written by this module for new expressions. */
export const V2_PARSER_VERSION = 2 as const;
/** Legacy pure-arithmetic parser version (v1 reader). */
export const V1_PARSER_VERSION = 1 as const;
/** Same limit as v1: expressions longer than this fail with `syntax`. */
export const V2_MAX_EXPRESSION_LENGTH = 1024;
/** Same parse depth limit as v1: parentheses/unary/call nesting. */
export const V2_MAX_PARSE_DEPTH = 64;

export type ParserVersion = 1 | 2;

// =============================================================================
// Units and dimensions (minimal local model; see adapter note above)
// =============================================================================

export type V2LengthUnit = "mm" | "cm" | "m" | "um" | "km" | "in" | "ft" | "yd";
export type V2AngleUnit = "deg" | "rad";
export type V2Unit = V2LengthUnit | V2AngleUnit | "unitless";

/** Only length/angle are modeled; absent exponent means 0. */
export interface V2Dimension {
  readonly length?: number;
  readonly angle?: number;
}

/** A finite number with a canonical unit and its dimension. */
export interface V2Quantity {
  readonly value: number;
  readonly unit: V2Unit;
  readonly dimension: V2Dimension;
}

export interface V2UnitInfo {
  /** Requested symbol (may be an alias such as `degree`). */
  readonly symbol: string;
  /** Canonical symbol stored in quantities. */
  readonly canonicalSymbol: V2Unit;
  readonly dimension: V2Dimension;
  /** Multiplier to the base unit (metre for length, radian for angle). */
  readonly factorToBase: number;
  readonly kind: "length" | "angle" | "unitless";
}

const DIMENSIONLESS: V2Dimension = Object.freeze({});
const LENGTH: V2Dimension = Object.freeze({ length: 1 });
const ANGLE: V2Dimension = Object.freeze({ angle: 1 });

interface InternalUnitEntry {
  readonly canonical: V2Unit;
  readonly dimension: V2Dimension;
  readonly factorToBase: number;
  readonly kind: "length" | "angle" | "unitless";
}

const UNIT_TABLE: Readonly<Record<string, InternalUnitEntry>> = Object.freeze({
  unitless: { canonical: "unitless", dimension: DIMENSIONLESS, factorToBase: 1, kind: "unitless" },
  mm: { canonical: "mm", dimension: LENGTH, factorToBase: 0.001, kind: "length" },
  cm: { canonical: "cm", dimension: LENGTH, factorToBase: 0.01, kind: "length" },
  m: { canonical: "m", dimension: LENGTH, factorToBase: 1, kind: "length" },
  um: { canonical: "um", dimension: LENGTH, factorToBase: 1e-6, kind: "length" },
  km: { canonical: "km", dimension: LENGTH, factorToBase: 1000, kind: "length" },
  in: { canonical: "in", dimension: LENGTH, factorToBase: 0.0254, kind: "length" },
  ft: { canonical: "ft", dimension: LENGTH, factorToBase: 0.3048, kind: "length" },
  yd: { canonical: "yd", dimension: LENGTH, factorToBase: 0.9144, kind: "length" },
  deg: { canonical: "deg", dimension: ANGLE, factorToBase: Math.PI / 180, kind: "angle" },
  degree: { canonical: "deg", dimension: ANGLE, factorToBase: Math.PI / 180, kind: "angle" },
  rad: { canonical: "rad", dimension: ANGLE, factorToBase: 1, kind: "angle" },
  radian: { canonical: "rad", dimension: ANGLE, factorToBase: 1, kind: "angle" },
});

/** Canonical unit symbols understood by the evaluator. */
export const V2_UNIT_SYMBOLS: readonly V2Unit[] = Object.freeze([
  "unitless",
  "mm",
  "cm",
  "m",
  "um",
  "km",
  "in",
  "ft",
  "yd",
  "deg",
  "rad",
]);

function unitEntry(symbol: string): InternalUnitEntry | undefined {
  return UNIT_TABLE[symbol];
}

/** Resolve a (possibly aliased) unit symbol. Unknown symbols return `undefined`. */
export function getV2UnitInfo(symbol: string): V2UnitInfo | undefined {
  const entry = unitEntry(symbol);
  if (!entry)
    return undefined;
  return {
    symbol,
    canonicalSymbol: entry.canonical,
    dimension: entry.dimension,
    factorToBase: entry.factorToBase,
    kind: entry.kind,
  };
}

/** Normalize a dimension for comparison (drop zero/undefined exponents). */
export function normalizeV2Dimension(dimension?: V2Dimension): V2Dimension {
  if (!dimension)
    return DIMENSIONLESS;
  const out: { length?: number; angle?: number } = {};
  if (dimension.length)
    out.length = dimension.length;
  if (dimension.angle)
    out.angle = dimension.angle;
  return Object.keys(out).length === 0 ? DIMENSIONLESS : out;
}

export function dimensionEquals(a: V2Dimension | undefined, b: V2Dimension | undefined): boolean {
  const left = normalizeV2Dimension(a);
  const right = normalizeV2Dimension(b);
  const keys = Object.keys(left);
  if (keys.length !== Object.keys(right).length)
    return false;
  return keys.every((key) => (left as Record<string, number>)[key] === (right as Record<string, number>)[key]);
}

/** A result/output dimension must be dimensionless or a single first power. */
export function isSupportedDimension(dimension: V2Dimension | undefined): boolean {
  const entries = Object.entries(normalizeV2Dimension(dimension));
  if (entries.length === 0)
    return true;
  return entries.length === 1 && entries[0][1] === 1;
}

export function dimensionLabelOf(dimension: V2Dimension | undefined): string {
  const normalized = normalizeV2Dimension(dimension);
  const entries = Object.keys(normalized)
    .sort()
    .map((key) => {
      const exponent = (normalized as Record<string, number>)[key];
      return exponent === 1 ? key : `${key}^${exponent}`;
    });
  return entries.length === 0 ? "dimensionless" : entries.join("*");
}

function combineDimensions(a: V2Dimension, b: V2Dimension, sign: 1 | -1): V2Dimension {
  const out: { length?: number; angle?: number } = {};
  const keys = new Set([...Object.keys(normalizeV2Dimension(a)), ...Object.keys(normalizeV2Dimension(b))]);
  for (const key of [...keys].sort()) {
    const exponent =
      ((normalizeV2Dimension(a) as Record<string, number>)[key] ?? 0) +
      sign * ((normalizeV2Dimension(b) as Record<string, number>)[key] ?? 0);
    if (exponent !== 0)
      (out as Record<string, number>)[key] = exponent;
  }
  return out;
}

// =============================================================================
// Public expression metadata / results / errors
// =============================================================================

/** Persisted expression envelope. New writes set `parserVersion: 2`. A runtime
 *  object without `parserVersion` is read as legacy v1 (CH-P2-03), never as v2. */
export interface V2ExpressionInput {
  readonly text: string;
  readonly parserVersion?: ParserVersion;
  /** Optional integrity check; must equal `sourceHashOf(text)` when present. */
  readonly sourceHash?: string;
  readonly expectedDimension?: V2Dimension;
  /** Field default unit (used only at the field boundary). */
  readonly defaultUnit?: string;
}

/** Persisted expression after canonical metadata creation. */
export interface V2Expression {
  readonly text: string;
  readonly parserVersion: ParserVersion;
  readonly sourceHash: string;
  readonly expectedDimension?: V2Dimension;
  readonly defaultUnit?: string;
}

export type V2ErrorCode =
  | "empty"
  | "syntax"
  | "unknownVariable"
  | "cycle"
  | "duplicateName"
  | "invalidName"
  | "dimensionMismatch"
  | "higherOrderUnit"
  | "nonFinite"
  | "divisionByZero"
  | "invalidUnit"
  | "unsupportedType";

/** Locale-neutral structured detail; UI layers map `kind` to localized text. */
export type V2EvalErrorDetail =
  | { kind: "invalidNumber" }
  | { kind: "invalidChar"; char: string }
  | { kind: "invalidVariableRef" }
  | { kind: "invalidVariableName"; name: string }
  | { kind: "unknownVariable"; name: string }
  | { kind: "duplicateName"; name: string }
  | { kind: "cycle"; chain: readonly string[] }
  | { kind: "trailingCharacter"; token: string }
  | { kind: "unexpectedToken"; token: string }
  | { kind: "unexpectedEnd" }
  | { kind: "missingRightParen" }
  | { kind: "depthLimit"; limit: number }
  | { kind: "lengthLimit"; limit: number }
  | { kind: "divisionByZero" }
  | { kind: "literalOutOfRange"; text: string }
  | { kind: "resultNotFinite" }
  | { kind: "variableNotFinite"; name: string }
  | { kind: "unknownFunction"; function: string }
  | { kind: "functionArity"; function: string; expected: number | string; actual: number }
  | { kind: "functionDomain"; function: string }
  | { kind: "dimensionMismatch"; leftDimension: string; rightDimension: string }
  | { kind: "higherOrderUnit"; dimension: string }
  | { kind: "invalidUnit"; unit: string }
  | { kind: "sourceHashMismatch"; expected: string; actual: string }
  | { kind: "unsupportedType"; reason: string };

export interface V2EvalError {
  readonly code: V2ErrorCode;
  readonly message: string;
  /** 0-based position in the text this error belongs to. */
  readonly position?: number;
  readonly detail?: V2EvalErrorDetail;
  /** Variable that actually failed (attributed once). */
  readonly attributedVariable?: string;
  /** Reference chain in visiting order (names without `#`). */
  readonly referenceChain?: readonly string[];
}

export interface V2EvalWarning {
  readonly code: "implicitFieldUnit";
  readonly unit: V2Unit;
}

export interface V2EvalSuccess {
  readonly ok: true;
  readonly value: V2Quantity;
  readonly validity: "valid";
  /** Sorted unique transitive variable-name closure (excludes `pi`). */
  readonly dependsOn: readonly string[];
  readonly parserVersion: ParserVersion;
  readonly sourceHash: string;
  /** Canonical metadata digest (see `expressionDigestOf`). */
  readonly digest: string;
  readonly warnings?: readonly V2EvalWarning[];
}

export interface V2EvalFailure {
  readonly ok: false;
  readonly error: V2EvalError;
  readonly validity: "invalid";
  readonly dependsOn: readonly string[];
  readonly parserVersion: ParserVersion;
  readonly sourceHash: string;
  readonly digest: string;
}

export type V2EvalResult = V2EvalSuccess | V2EvalFailure;

function makePublicError(error: ExpressionV2Error): V2EvalError {
  const result: {
    code: V2ErrorCode;
    message: string;
    position?: number;
    detail?: V2EvalErrorDetail;
    attributedVariable?: string;
    referenceChain?: readonly string[];
  } = { code: error.code, message: error.message };
  if (error.position !== undefined)
    result.position = error.position;
  if (error.detail !== undefined)
    result.detail = error.detail;
  if (error.attributedVariable !== undefined)
    result.attributedVariable = error.attributedVariable;
  if (error.referenceChain !== undefined)
    result.referenceChain = error.referenceChain;
  return result;
}

// =============================================================================
// Internal error
// =============================================================================

class ExpressionV2Error extends Error {
  public constructor(
    public readonly code: V2ErrorCode,
    message: string,
    public readonly position?: number,
    public readonly detail?: V2EvalErrorDetail,
    public readonly attributedVariable?: string,
    public readonly referenceChain?: readonly string[],
  ) {
    super(message);
    this.name = "ExpressionV2Error";
  }
}

function syntaxError(message: string, position?: number, detail?: V2EvalErrorDetail): ExpressionV2Error {
  return new ExpressionV2Error("syntax", message, position, detail);
}

function ensureFinite(value: number, operation: string, position?: number): number {
  if (!Number.isFinite(value))
    throw new ExpressionV2Error(
      "nonFinite",
      `Non-finite result from ${operation}`,
      position,
      { kind: "resultNotFinite" },
    );
  return value;
}

// =============================================================================
// Pure SHA-256 (no node:crypto; browser safe; used for sourceHash/digest)
// =============================================================================

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function rotr32(value: number, bits: number): number {
  return ((value >>> bits) | (value << (32 - bits))) >>> 0;
}

function utf8Bytes(text: string): number[] {
  const bytes: number[] = [];
  for (const char of text) {
    const codePoint = char.codePointAt(0) ?? 0;
    if (codePoint <= 0x7f) {
      bytes.push(codePoint);
    } else if (codePoint <= 0x7ff) {
      bytes.push(0xc0 | (codePoint >>> 6), 0x80 | (codePoint & 0x3f));
    } else if (codePoint <= 0xffff) {
      bytes.push(0xe0 | (codePoint >>> 12), 0x80 | ((codePoint >>> 6) & 0x3f), 0x80 | (codePoint & 0x3f));
    } else {
      bytes.push(
        0xf0 | (codePoint >>> 18),
        0x80 | ((codePoint >>> 12) & 0x3f),
        0x80 | ((codePoint >>> 6) & 0x3f),
        0x80 | (codePoint & 0x3f),
      );
    }
  }
  return bytes;
}

function sha256Hex(value: string): string {
  const data = utf8Bytes(value);
  const bitLength = data.length * 8;
  const bitLengthHigh = Math.floor(bitLength / 0x100000000);
  const bitLengthLow = bitLength >>> 0;

  const padded = data.slice();
  padded.push(0x80);
  while (padded.length % 64 !== 56)
    padded.push(0);
  padded.push(
    (bitLengthHigh >>> 24) & 0xff,
    (bitLengthHigh >>> 16) & 0xff,
    (bitLengthHigh >>> 8) & 0xff,
    bitLengthHigh & 0xff,
    (bitLengthLow >>> 24) & 0xff,
    (bitLengthLow >>> 16) & 0xff,
    (bitLengthLow >>> 8) & 0xff,
    bitLengthLow & 0xff,
  );

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;
  const w = new Uint32Array(64);

  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let index = 0; index < 16; index++) {
      const base = offset + index * 4;
      w[index] =
        ((padded[base] << 24) | (padded[base + 1] << 16) | (padded[base + 2] << 8) | padded[base + 3]) >>> 0;
    }
    for (let index = 16; index < 64; index++) {
      const word15 = w[index - 15];
      const s0 = (rotr32(word15, 7) ^ rotr32(word15, 18) ^ (word15 >>> 3)) >>> 0;
      const word2 = w[index - 2];
      const s1 = (rotr32(word2, 17) ^ rotr32(word2, 19) ^ (word2 >>> 10)) >>> 0;
      w[index] = (w[index - 16] + s0 + w[index - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let index = 0; index < 64; index++) {
      const s1 = (rotr32(e, 6) ^ rotr32(e, 11) ^ rotr32(e, 25)) >>> 0;
      const ch = ((e & f) ^ (~e & g)) >>> 0;
      const temp1 = (h + s1 + ch + SHA256_K[index] + w[index]) >>> 0;
      const s0 = (rotr32(a, 2) ^ rotr32(a, 13) ^ rotr32(a, 22)) >>> 0;
      const maj = ((a & b) ^ (a & c) ^ (b & c)) >>> 0;
      const temp2 = (s0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  const words = [h0, h1, h2, h3, h4, h5, h6, h7];
  return words.map((word) => (word >>> 0).toString(16).padStart(8, "0")).join("");
}

function sha256Digest(value: string): string {
  return `sha256:${sha256Hex(value)}`;
}

/** `sha256:<hex>` digest of the UTF-8 source text (stable `sourceHash`, CH-P2-02). */
export function sourceHashOf(text: string): string {
  if (typeof text !== "string")
    throw new TypeError("Expression source must be a string");
  return sha256Digest(text);
}

function canonicalize(value: unknown): unknown {
  if (Array.isArray(value))
    return value.map((entry) => canonicalize(entry));
  if (value !== null && typeof value === "object") {
    const record = value as Record<string, unknown>;
    const out: Record<string, unknown> = {};
    for (const key of Object.keys(record).sort()) {
      if (record[key] !== undefined)
        out[key] = canonicalize(record[key]);
    }
    return out;
  }
  return value;
}

/** Canonical JSON (sorted keys, undefined omitted). */
export function canonicalJsonOf(value: unknown): string {
  return JSON.stringify(canonicalize(value));
}

function canonicalUnitSymbol(symbol: string): string {
  return unitEntry(symbol)?.canonical ?? symbol;
}

function normalizeDimensionForDigest(dimension?: V2Dimension): V2Dimension | undefined {
  // An explicitly provided dimensionless dimension (`{}`) stays in the digest
  // payload; only a missing field is omitted (undefined omission rule).
  if (dimension === undefined)
    return undefined;
  const out: { length?: number; angle?: number } = {};
  if (typeof dimension.length === "number" && dimension.length !== 0)
    out.length = dimension.length;
  if (typeof dimension.angle === "number" && dimension.angle !== 0)
    out.angle = dimension.angle;
  return out;
}

function computeExpressionDigest(
  text: string,
  parserVersion: ParserVersion,
  expectedDimension?: V2Dimension,
  defaultUnit?: string,
): string {
  // CH-P2-02: exprDigest = sha256(canonicalJson({ text, parserVersion,
  // expectedDimension, defaultUnit })) with keys sorted and undefined omitted.
  const payload: Record<string, unknown> = {
    text,
    parserVersion,
  };
  const dimension = normalizeDimensionForDigest(expectedDimension);
  if (dimension)
    payload.expectedDimension = dimension;
  if (defaultUnit !== undefined)
    payload.defaultUnit = canonicalUnitSymbol(defaultUnit);
  return sha256Digest(canonicalJsonOf(payload));
}

/**
 * Canonical digest helper (`exprDigest`): stable across property order,
 * omit-vs-undefined, and unit aliases (`degree` -> `deg`). Missing
 * `parserVersion` means the legacy v1 reader (CH-P2-03). Like `sourceHashOf`,
 * the result is `sha256:<hex>` prefixed (CH-P2-02).
 */
export function expressionDigestOf(input: string | V2ExpressionInput | V2Expression): string {
  if (typeof input === "string")
    return computeExpressionDigest(input, V2_PARSER_VERSION);
  if (input === null || typeof input !== "object" || typeof input.text !== "string")
    throw new TypeError("Expression input requires a string text");
  const parserVersion = input.parserVersion;
  if (parserVersion === undefined)
    return computeExpressionDigest(input.text, V1_PARSER_VERSION, input.expectedDimension, input.defaultUnit);
  if (parserVersion !== 1 && parserVersion !== 2)
    throw new TypeError("Expression parserVersion must be 1 or 2");
  return computeExpressionDigest(input.text, parserVersion, input.expectedDimension, input.defaultUnit);
}

export interface V2CreateExpressionOptions {
  readonly parserVersion?: ParserVersion;
  readonly expectedDimension?: V2Dimension;
  readonly defaultUnit?: string;
}

/** Create an immutable persisted expression envelope (AST is derived, not stored). */
export function createExpressionV2(text: string, options: V2CreateExpressionOptions = {}): V2Expression {
  if (typeof text !== "string")
    throw new TypeError("Expression text must be a string");
  const parserVersion = options.parserVersion ?? V2_PARSER_VERSION;
  if (parserVersion !== 1 && parserVersion !== 2)
    throw new RangeError("Expression parserVersion must be 1 or 2");
  const result: {
    text: string;
    parserVersion: ParserVersion;
    sourceHash: string;
    expectedDimension?: V2Dimension;
    defaultUnit?: string;
  } = {
    text,
    parserVersion,
    sourceHash: sha256Digest(text),
  };
  if (options.expectedDimension !== undefined)
    result.expectedDimension = normalizeExpectedDimension(options.expectedDimension);
  if (options.defaultUnit !== undefined)
    result.defaultUnit = canonicalUnitSymbol(options.defaultUnit);
  return Object.freeze(result);
}

function normalizeExpectedDimension(dimension: V2Dimension): V2Dimension {
  if (dimension === null || typeof dimension !== "object" || Array.isArray(dimension))
    throw syntaxError("expectedDimension must be an object", undefined, {
      kind: "unsupportedType",
      reason: "invalidExpectedDimension",
    });
  const out: { length?: number; angle?: number } = {};
  for (const key of Object.keys(dimension)) {
    if (key !== "length" && key !== "angle")
      throw syntaxError(`Unsupported dimension key "${key}"`, undefined, {
        kind: "unsupportedType",
        reason: "invalidExpectedDimension",
      });
    const raw = (dimension as Record<string, unknown>)[key];
    if (raw === undefined || raw === null)
      continue;
    if (typeof raw !== "number" || !Number.isFinite(raw))
      throw syntaxError(`Dimension exponent "${key}" must be a finite number`, undefined, {
        kind: "unsupportedType",
        reason: "invalidExpectedDimension",
      });
    if (raw !== 0)
      (out as Record<string, number>)[key] = raw;
  }
  return Object.keys(out).length === 0 ? DIMENSIONLESS : out;
}

function defaultUnitForDimension(dimension: V2Dimension): V2Unit | undefined {
  if (dimensionEquals(dimension, DIMENSIONLESS))
    return "unitless";
  if (dimensionEquals(dimension, LENGTH))
    return "mm";
  if (dimensionEquals(dimension, ANGLE))
    return "deg";
  return undefined;
}

// =============================================================================
// Lexer
// =============================================================================

type TokenKind = "number" | "variable" | "identifier" | "op" | "eof";

interface Token {
  readonly kind: TokenKind;
  readonly text: string;
  readonly start: number;
  /** Only for number tokens. */
  readonly value?: number;
}

function isWhitespace(char: string | undefined): boolean {
  return char !== undefined && /\s/.test(char);
}

function isDigit(char: string | undefined): boolean {
  return char !== undefined && char >= "0" && char <= "9";
}

function isNameStart(char: string | undefined): boolean {
  return char !== undefined && ((char >= "A" && char <= "Z") || (char >= "a" && char <= "z") || char === "_");
}

function isNamePart(char: string | undefined): boolean {
  return isNameStart(char) || isDigit(char);
}

const OPERATOR_CHARS = new Set(["+", "-", "*", "/", "^", "%", "(", ")", ","]);

function tokenize(source: string): Token[] {
  const tokens: Token[] = [];
  let index = 0;
  while (index < source.length) {
    const char = source[index];
    if (isWhitespace(char)) {
      index++;
      continue;
    }
    if (isDigit(char) || char === ".") {
      const start = index;
      let hasDigits = false;
      while (isDigit(source[index])) {
        index++;
        hasDigits = true;
      }
      if (source[index] === ".") {
        index++;
        while (isDigit(source[index])) {
          index++;
          hasDigits = true;
        }
      }
      if (!hasDigits)
        throw syntaxError("Invalid number literal", start, { kind: "invalidNumber" });
      if (source[index] === "e" || source[index] === "E") {
        const exponentStart = index;
        index++;
        if (source[index] === "+" || source[index] === "-")
          index++;
        const exponentDigitsStart = index;
        while (isDigit(source[index]))
          index++;
        if (index === exponentDigitsStart)
          throw syntaxError("Invalid number exponent", exponentStart, { kind: "invalidNumber" });
      }
      const text = source.slice(start, index);
      const value = Number(text);
      if (!Number.isFinite(value))
        throw new ExpressionV2Error(
          "nonFinite",
          `Number literal is outside the finite range: ${text}`,
          start,
          { kind: "literalOutOfRange", text },
        );
      tokens.push({ kind: "number", text, start, value });
      continue;
    }
    if (char === "#") {
      const start = index;
      index++;
      if (!isNameStart(source[index]))
        throw syntaxError("Variable reference '#' must be followed by a name", start, {
          kind: "invalidVariableRef",
        });
      const nameStart = index;
      while (isNamePart(source[index]))
        index++;
      tokens.push({ kind: "variable", text: source.slice(nameStart, index), start });
      continue;
    }
    if (isNameStart(char)) {
      const start = index;
      while (isNamePart(source[index]))
        index++;
      tokens.push({ kind: "identifier", text: source.slice(start, index), start });
      continue;
    }
    if (OPERATOR_CHARS.has(char)) {
      tokens.push({ kind: "op", text: char, start: index });
      index++;
      continue;
    }
    throw syntaxError(`Invalid character "${char}"`, index, { kind: "invalidChar", char });
  }
  tokens.push({ kind: "eof", text: "", start: source.length });
  return tokens;
}

// =============================================================================
// Parser (AST materialized; AST is derived, not persisted)
// =============================================================================

export type V2FunctionName =
  | "ceil" | "floor" | "round" | "exp" | "sqrt" | "abs" | "max" | "min"
  | "log" | "log10" | "sin" | "cos" | "tan" | "asin" | "acos" | "atan"
  | "sinh" | "cosh" | "tanh";

const FUNCTION_NAMES = new Set<string>([
  "ceil", "floor", "round", "exp", "sqrt", "abs", "max", "min",
  "log", "log10", "sin", "cos", "tan", "asin", "acos", "atan",
  "sinh", "cosh", "tanh",
]);

function isV2FunctionName(name: string): name is V2FunctionName {
  return FUNCTION_NAMES.has(name);
}

export type V2BinaryOperator = "+" | "-" | "*" | "/" | "%" | "^";

export type V2AstNode =
  | { readonly type: "number"; readonly value: number; readonly unit?: V2Unit; readonly position: number }
  | { readonly type: "variable"; readonly name: string; readonly position: number }
  | { readonly type: "constant"; readonly name: "pi"; readonly position: number }
  | { readonly type: "unary"; readonly op: "+" | "-"; readonly operand: V2AstNode; readonly position: number }
  | {
      readonly type: "binary";
      readonly op: V2BinaryOperator;
      readonly left: V2AstNode;
      readonly right: V2AstNode;
      readonly position: number;
    }
  | { readonly type: "call"; readonly name: V2FunctionName; readonly args: readonly V2AstNode[]; readonly position: number };

class V2Parser {
  private _index = 0;
  private _depth = 0;

  public constructor(private readonly _tokens: readonly Token[]) {}

  public parse(): V2AstNode {
    const node = this.parseAdditive();
    const token = this.peek();
    if (token.kind !== "eof")
      throw syntaxError(`Unexpected trailing token "${token.text}"`, token.start, {
        kind: "trailingCharacter",
        token: token.text,
      });
    return node;
  }

  private peek(): Token {
    return this._tokens[this._index];
  }

  private advance(): Token {
    const token = this._tokens[this._index];
    if (this._index < this._tokens.length - 1)
      this._index++;
    return token;
  }

  private atOp(text: string): boolean {
    const token = this.peek();
    return token.kind === "op" && token.text === text;
  }

  private enterDepth(position: number): void {
    this._depth++;
    if (this._depth > V2_MAX_PARSE_DEPTH)
      throw syntaxError(`Expression nesting exceeds ${V2_MAX_PARSE_DEPTH} levels`, position, {
        kind: "depthLimit",
        limit: V2_MAX_PARSE_DEPTH,
      });
  }

  private leaveDepth(): void {
    this._depth--;
  }

  private parseAdditive(): V2AstNode {
    let left = this.parseMultiplicative();
    for (;;) {
      const token = this.peek();
      if (token.kind !== "op" || (token.text !== "+" && token.text !== "-"))
        return left;
      this.advance();
      const right = this.parseMultiplicative();
      left = { type: "binary", op: token.text, left, right, position: token.start };
    }
  }

  private parseMultiplicative(): V2AstNode {
    let left = this.parseUnary();
    for (;;) {
      const token = this.peek();
      if (token.kind !== "op" || (token.text !== "*" && token.text !== "/" && token.text !== "%"))
        return left;
      this.advance();
      const right = this.parseUnary();
      left = { type: "binary", op: token.text, left, right, position: token.start };
    }
  }

  private parseUnary(): V2AstNode {
    const token = this.peek();
    if (token.kind === "op" && (token.text === "+" || token.text === "-")) {
      this.advance();
      this.enterDepth(token.start);
      try {
        const operand = this.parseUnary();
        return { type: "unary", op: token.text, operand, position: token.start };
      } finally {
        this.leaveDepth();
      }
    }
    return this.parsePower();
  }

  private parsePower(): V2AstNode {
    const base = this.parsePrimary();
    if (this.atOp("^")) {
      const operator = this.advance();
      const exponent = this.parseUnary();
      return { type: "binary", op: "^", left: base, right: exponent, position: operator.start };
    }
    return base;
  }

  private parsePrimary(): V2AstNode {
    const token = this.peek();
    if (token.kind === "number") {
      this.advance();
      let unit: V2Unit | undefined;
      const next = this.peek();
      if (next.kind === "identifier") {
        const entry = unitEntry(next.text);
        if (!entry)
          throw new ExpressionV2Error(
            "invalidUnit",
            `Unknown unit "${next.text}"`,
            next.start,
            { kind: "invalidUnit", unit: next.text },
          );
        this.advance();
        unit = entry.canonical;
      }
      const node: { type: "number"; value: number; unit?: V2Unit; position: number } = {
        type: "number",
        value: token.value,
        position: token.start,
      };
      if (unit !== undefined)
        node.unit = unit;
      return node;
    }
    if (token.kind === "variable") {
      this.advance();
      return { type: "variable", name: token.text, position: token.start };
    }
    if (token.kind === "identifier") {
      this.advance();
      if (this.atOp("(")) {
        if (!isV2FunctionName(token.text))
          throw syntaxError(`Unknown function "${token.text}"`, token.start, {
            kind: "unknownFunction",
            function: token.text,
          });
        this.advance();
        this.enterDepth(token.start);
        try {
          const args: V2AstNode[] = [];
          if (!this.atOp(")")) {
            for (;;) {
              args.push(this.parseAdditive());
              if (this.atOp(",")) {
                this.advance();
                continue;
              }
              break;
            }
          }
          if (!this.atOp(")"))
            throw syntaxError("Missing ')' in function call", this.peek().start, { kind: "missingRightParen" });
          this.advance();
          return { type: "call", name: token.text, args, position: token.start };
        } finally {
          this.leaveDepth();
        }
      }
      if (token.text === "pi")
        return { type: "constant", name: "pi", position: token.start };
      throw syntaxError(`Unknown identifier "${token.text}"`, token.start, {
        kind: "unexpectedToken",
        token: token.text,
      });
    }
    if (token.kind === "op" && token.text === "(") {
      this.advance();
      this.enterDepth(token.start);
      try {
        const inner = this.parseAdditive();
        if (!this.atOp(")"))
          throw syntaxError("Missing right parenthesis", token.start, { kind: "missingRightParen" });
        this.advance();
        return inner;
      } finally {
        this.leaveDepth();
      }
    }
    if (token.kind === "eof")
      throw syntaxError("Expression ended unexpectedly (missing operand)", token.start, { kind: "unexpectedEnd" });
    throw syntaxError(`Unexpected token "${token.text}"`, token.start, {
      kind: "unexpectedToken",
      token: token.text,
    });
  }
}

export type V2ParseResult =
  | { readonly ok: true; readonly ast: V2AstNode; readonly sourceHash: string }
  | { readonly ok: false; readonly error: V2EvalError; readonly sourceHash: string };

/** Parse-only entry point (v2 grammar); no evaluation. */
export function parseExpressionV2(text: string): V2ParseResult {
  const sourceHash = typeof text === "string" ? sha256Digest(text) : sha256Digest("");
  try {
    if (typeof text !== "string")
      throw syntaxError("Expression source must be a string");
    if (text.trim() === "")
      throw new ExpressionV2Error("empty", "Expression is empty");
    if (text.length > V2_MAX_EXPRESSION_LENGTH)
      throw syntaxError(`Expression exceeds ${V2_MAX_EXPRESSION_LENGTH} characters`, V2_MAX_EXPRESSION_LENGTH, {
        kind: "lengthLimit",
        limit: V2_MAX_EXPRESSION_LENGTH,
      });
    const ast = new V2Parser(tokenize(text)).parse();
    return { ok: true, ast, sourceHash };
  } catch (error) {
    if (error instanceof ExpressionV2Error)
      return { ok: false, error: makePublicError(error), sourceHash };
    throw error;
  }
}

// =============================================================================
// Evaluation helpers
// =============================================================================

function makeQuantity(value: number, unit: V2Unit, dimension: V2Dimension): V2Quantity {
  return { value, unit, dimension };
}

function unitOf(quantity: V2Quantity): InternalUnitEntry {
  const entry = unitEntry(quantity.unit);
  /* c8 ignore next 2 -- quantities always carry canonical units */
  if (!entry)
    throw new ExpressionV2Error("invalidUnit", `Unknown unit "${quantity.unit}"`, undefined, {
      kind: "invalidUnit",
      unit: quantity.unit,
    });
  return entry;
}

function convertQuantityValue(quantity: V2Quantity, targetUnit: V2Unit): number {
  const source = unitOf(quantity);
  const target = unitEntry(targetUnit);
  /* c8 ignore next 2 -- target is a canonical unit */
  if (!target)
    throw new ExpressionV2Error("invalidUnit", `Unknown unit "${targetUnit}"`, undefined, {
      kind: "invalidUnit",
      unit: targetUnit,
    });
  if (!dimensionEquals(source.dimension, target.dimension))
    throw new ExpressionV2Error(
      "dimensionMismatch",
      `Cannot convert ${quantity.unit} to ${targetUnit}`,
      undefined,
      {
        kind: "dimensionMismatch",
        leftDimension: dimensionLabelOf(source.dimension),
        rightDimension: dimensionLabelOf(target.dimension),
      },
    );
  return (quantity.value * source.factorToBase) / target.factorToBase;
}

function dimensionlessMismatch(quantity: V2Quantity, operation: string, position?: number): never {
  throw new ExpressionV2Error(
    "dimensionMismatch",
    `${operation} requires a dimensionless argument`,
    position,
    {
      kind: "dimensionMismatch",
      leftDimension: dimensionLabelOf(quantity.dimension),
      rightDimension: dimensionLabelOf(DIMENSIONLESS),
    },
  );
}

function requireDimensionless(quantity: V2Quantity, operation: string, position?: number): number {
  if (!dimensionEquals(quantity.dimension, DIMENSIONLESS))
    dimensionlessMismatch(quantity, operation, position);
  return quantity.value;
}

function angleToDegrees(quantity: V2Quantity, operation: string, position?: number): number {
  if (dimensionEquals(quantity.dimension, DIMENSIONLESS)) {
    // Bare numbers follow the degree convention (`sin(30) = 0.5`).
    return quantity.value;
  }
  if (dimensionEquals(quantity.dimension, ANGLE))
    return convertQuantityValue(quantity, "deg");
  throw new ExpressionV2Error(
    "dimensionMismatch",
    `${operation} accepts a number or an angle`,
    position,
    {
      kind: "dimensionMismatch",
      leftDimension: dimensionLabelOf(quantity.dimension),
      rightDimension: dimensionLabelOf(ANGLE),
    },
  );
}

function higherOrderFailure(dimension: V2Dimension, operation: string, position?: number): never {
  const label = dimensionLabelOf(dimension);
  throw new ExpressionV2Error(
    "higherOrderUnit",
    `${operation} result dimension ${label} is not dimensionless or first-order`,
    position,
    { kind: "higherOrderUnit", dimension: label },
  );
}

function applyBinary(
  operation: V2BinaryOperator,
  left: V2Quantity,
  right: V2Quantity,
  position: number,
): V2Quantity {
  switch (operation) {
    case "+":
    case "-": {
      if (!dimensionEquals(left.dimension, right.dimension)) {
        throw new ExpressionV2Error(
          "dimensionMismatch",
          `Cannot apply '${operation}' to ${dimensionLabelOf(left.dimension)} and ${dimensionLabelOf(right.dimension)}`,
          position,
          {
            kind: "dimensionMismatch",
            leftDimension: dimensionLabelOf(left.dimension),
            rightDimension: dimensionLabelOf(right.dimension),
          },
        );
      }
      const rightValue = convertQuantityValue(right, left.unit);
      const value = operation === "+" ? left.value + rightValue : left.value - rightValue;
      return makeQuantity(ensureFinite(value, operation, position), left.unit, left.dimension);
    }
    case "*": {
      const dimension = combineDimensions(left.dimension, right.dimension, 1);
      if (!isSupportedDimension(dimension))
        higherOrderFailure(dimension, operation, position);
      let unit: V2Unit = "unitless";
      if (!dimensionEquals(dimension, DIMENSIONLESS)) {
        unit = dimensionEquals(left.dimension, dimension) ? left.unit : right.unit;
      }
      return makeQuantity(ensureFinite(left.value * right.value, operation, position), unit, dimension);
    }
    case "/": {
      if (right.value === 0)
        throw new ExpressionV2Error("divisionByZero", "Division by zero", position, { kind: "divisionByZero" });
      const dimension = combineDimensions(left.dimension, right.dimension, -1);
      if (!isSupportedDimension(dimension))
        higherOrderFailure(dimension, operation, position);
      let value: number;
      let unit: V2Unit = "unitless";
      if (dimensionEquals(dimension, DIMENSIONLESS)) {
        if (dimensionEquals(left.dimension, DIMENSIONLESS) && dimensionEquals(right.dimension, DIMENSIONLESS)) {
          value = left.value / right.value;
        } else {
          const rightValue = convertQuantityValue(right, left.unit);
          value = left.value / rightValue;
        }
      } else {
        value = left.value / right.value;
        unit = left.unit;
      }
      return makeQuantity(ensureFinite(value, operation, position), unit, dimension);
    }
    case "%": {
      if (!dimensionEquals(left.dimension, right.dimension)) {
        throw new ExpressionV2Error(
          "dimensionMismatch",
          "Modulo requires operands of the same dimension",
          position,
          {
            kind: "dimensionMismatch",
            leftDimension: dimensionLabelOf(left.dimension),
            rightDimension: dimensionLabelOf(right.dimension),
          },
        );
      }
      const rightValue = convertQuantityValue(right, left.unit);
      if (rightValue === 0)
        throw new ExpressionV2Error("divisionByZero", "Modulo by zero", position, { kind: "divisionByZero" });
      return makeQuantity(ensureFinite(left.value % rightValue, operation, position), left.unit, left.dimension);
    }
    case "^": {
      if (!dimensionEquals(right.dimension, DIMENSIONLESS)) {
        throw new ExpressionV2Error(
          "dimensionMismatch",
          "Exponent must be dimensionless",
          position,
          {
            kind: "dimensionMismatch",
            leftDimension: dimensionLabelOf(right.dimension),
            rightDimension: dimensionLabelOf(DIMENSIONLESS),
          },
        );
      }
      if (dimensionEquals(left.dimension, DIMENSIONLESS))
        return makeQuantity(ensureFinite(Math.pow(left.value, right.value), operation, position), "unitless", DIMENSIONLESS);
      if (right.value !== 0 && right.value !== 1)
        higherOrderFailure(left.dimension, operation, position);
      if (right.value === 0)
        return makeQuantity(1, "unitless", DIMENSIONLESS);
      return left;
    }
    /* c8 ignore next 2 -- all operators are covered above */
    default:
      throw syntaxError(`Unsupported operator ${String(operation)}`, position);
  }
}

function functionArityError(name: string, expected: number | string, actual: number, position: number): never {
  throw syntaxError(`Function ${name} expects ${String(expected)} argument(s), received ${actual}`, position, {
    kind: "functionArity",
    function: name,
    expected,
    actual,
  });
}

function functionDomainError(name: string, position: number): never {
  throw new ExpressionV2Error("nonFinite", `${name} argument is outside its domain`, position, {
    kind: "functionDomain",
    function: name,
  });
}

function applyFunction(name: V2FunctionName, args: readonly V2Quantity[], position: number): V2Quantity {
  if (name === "max" || name === "min") {
    if (args.length < 2)
      functionArityError(name, "2+", args.length, position);
    const first = args[0];
    let chosen = first.value;
    for (let index = 1; index < args.length; index++) {
      const candidate = args[index];
      if (!dimensionEquals(first.dimension, candidate.dimension))
        throw new ExpressionV2Error(
          "dimensionMismatch",
          `${name} requires arguments of one dimension`,
          position,
          {
            kind: "dimensionMismatch",
            leftDimension: dimensionLabelOf(first.dimension),
            rightDimension: dimensionLabelOf(candidate.dimension),
          },
        );
      const value = convertQuantityValue(candidate, first.unit);
      chosen = name === "max" ? Math.max(chosen, value) : Math.min(chosen, value);
    }
    return makeQuantity(ensureFinite(chosen, name, position), first.unit, first.dimension);
  }

  if (args.length !== 1)
    functionArityError(name, 1, args.length, position);
  const argument = args[0];

  switch (name) {
    case "sin":
    case "cos":
    case "tan": {
      const degrees = angleToDegrees(argument, name, position);
      const radians = (degrees * Math.PI) / 180;
      const value =
        name === "sin" ? Math.sin(radians) : name === "cos" ? Math.cos(radians) : Math.tan(radians);
      return makeQuantity(ensureFinite(value, name, position), "unitless", DIMENSIONLESS);
    }
    case "asin":
    case "acos":
    case "atan": {
      requireDimensionless(argument, name, position);
      if ((name === "asin" || name === "acos") && Math.abs(argument.value) > 1)
        functionDomainError(name, position);
      const radians =
        name === "asin" ? Math.asin(argument.value) : name === "acos" ? Math.acos(argument.value) : Math.atan(argument.value);
      const degrees = (radians * 180) / Math.PI;
      return makeQuantity(ensureFinite(degrees, name, position), "deg", ANGLE);
    }
    case "sinh":
    case "cosh":
    case "tanh": {
      requireDimensionless(argument, name, position);
      const value =
        name === "sinh" ? Math.sinh(argument.value) : name === "cosh" ? Math.cosh(argument.value) : Math.tanh(argument.value);
      return makeQuantity(ensureFinite(value, name, position), "unitless", DIMENSIONLESS);
    }
    case "ceil":
    case "floor":
    case "round": {
      const value =
        name === "ceil" ? Math.ceil(argument.value) : name === "floor" ? Math.floor(argument.value) : Math.round(argument.value);
      return makeQuantity(ensureFinite(value, name, position), argument.unit, argument.dimension);
    }
    case "abs":
      return makeQuantity(ensureFinite(Math.abs(argument.value), name, position), argument.unit, argument.dimension);
    case "exp": {
      requireDimensionless(argument, name, position);
      return makeQuantity(ensureFinite(Math.exp(argument.value), name, position), "unitless", DIMENSIONLESS);
    }
    case "sqrt": {
      requireDimensionless(argument, name, position);
      if (argument.value < 0)
        functionDomainError(name, position);
      return makeQuantity(ensureFinite(Math.sqrt(argument.value), name, position), "unitless", DIMENSIONLESS);
    }
    case "log":
    case "log10": {
      requireDimensionless(argument, name, position);
      if (argument.value <= 0)
        functionDomainError(name, position);
      const value = name === "log" ? Math.log(argument.value) : Math.log10(argument.value);
      return makeQuantity(ensureFinite(value, name, position), "unitless", DIMENSIONLESS);
    }
    /* c8 ignore next 2 -- parser restricts function names */
    default:
      throw syntaxError(`Unknown function "${String(name)}"`, position, {
        kind: "unknownFunction",
        function: String(name),
      });
  }
}

// =============================================================================
// Field boundary (default unit interpretation)
// =============================================================================

interface FinalizedQuantity {
  readonly quantity: V2Quantity;
  readonly warnings: readonly V2EvalWarning[];
}

function finalizeQuantity(
  quantity: V2Quantity,
  expectedDimension?: V2Dimension,
  defaultUnit?: string,
): FinalizedQuantity {
  ensureFinite(quantity.value, "expression");
  if (!isSupportedDimension(quantity.dimension))
    higherOrderFailure(quantity.dimension, "expression");

  const expected = expectedDimension === undefined ? undefined : normalizeExpectedDimension(expectedDimension);
  let defaultInfo: InternalUnitEntry | undefined;
  if (defaultUnit !== undefined) {
    if (typeof defaultUnit !== "string" || defaultUnit.length === 0)
      throw new ExpressionV2Error("invalidUnit", "defaultUnit must be a non-empty unit symbol", undefined, {
        kind: "invalidUnit",
        unit: String(defaultUnit),
      });
    defaultInfo = unitEntry(defaultUnit);
    if (!defaultInfo)
      throw new ExpressionV2Error("invalidUnit", `Unknown default unit "${defaultUnit}"`, undefined, {
        kind: "invalidUnit",
        unit: defaultUnit,
      });
  }

  if (expected !== undefined && defaultInfo !== undefined && !dimensionEquals(expected, defaultInfo.dimension)) {
    throw new ExpressionV2Error(
      "dimensionMismatch",
      `defaultUnit ${defaultUnit} does not match expected dimension ${dimensionLabelOf(expected)}`,
      undefined,
      {
        kind: "dimensionMismatch",
        leftDimension: dimensionLabelOf(defaultInfo.dimension),
        rightDimension: dimensionLabelOf(expected),
      },
    );
  }

  const targetDimension = expected ?? defaultInfo?.dimension;
  if (targetDimension === undefined)
    return { quantity, warnings: [] };

  if (!dimensionEquals(quantity.dimension, DIMENSIONLESS)) {
    if (!dimensionEquals(quantity.dimension, targetDimension)) {
      throw new ExpressionV2Error(
        "dimensionMismatch",
        `Expression result ${dimensionLabelOf(quantity.dimension)} does not match expected dimension ${dimensionLabelOf(targetDimension)}`,
        undefined,
        {
          kind: "dimensionMismatch",
          leftDimension: dimensionLabelOf(quantity.dimension),
          rightDimension: dimensionLabelOf(targetDimension),
        },
      );
    }
    return { quantity, warnings: [] };
  }

  if (dimensionEquals(targetDimension, DIMENSIONLESS)) {
    return {
      quantity: makeQuantity(quantity.value, "unitless", DIMENSIONLESS),
      warnings: [],
    };
  }

  const attached = defaultInfo ?? unitEntry(defaultUnitForDimension(targetDimension) ?? "");
  if (!attached || !dimensionEquals(attached.dimension, targetDimension)) {
    higherOrderFailure(targetDimension, "field boundary");
  }
  return {
    quantity: makeQuantity(quantity.value, attached.canonical, targetDimension),
    warnings: [{ code: "implicitFieldUnit", unit: attached.canonical }],
  };
}

// =============================================================================
// Variable bindings
// =============================================================================

/** Variable binding accepted by v2 mode: a precomputed quantity/number, or a
 *  v2 expression text/definition (evaluated lazily with cycle detection). */
export interface V2VariableDefinition {
  readonly text: string;
  /** Defaults to the surrounding parser mode (v2 for v2 mode). */
  readonly parserVersion?: ParserVersion;
  readonly expectedDimension?: V2Dimension;
  readonly defaultUnit?: string;
}

export type V2VariableBinding = number | V2Quantity | string | V2VariableDefinition;

export interface V2EvaluateOptions {
  /** Variable name -> binding. Variables are case-sensitive and lazily resolved. */
  readonly variables?: ReadonlyMap<string, V2VariableBinding>;
  /** For string inputs: selects the reader. Object inputs must match this value. */
  readonly mode?: ParserVersion;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isVariableDefinition(value: unknown): value is V2VariableDefinition {
  return isPlainObject(value) && typeof value.text === "string";
}

function isQuantityBinding(value: unknown): value is V2Quantity {
  return (
    isPlainObject(value) &&
    typeof value.value === "number" &&
    typeof value.unit === "string"
  );
}

function normalizeBindingQuantity(value: V2Quantity): V2Quantity {
  const info = unitEntry(value.unit);
  if (!info)
    throw new ExpressionV2Error("invalidUnit", `Unknown variable unit "${value.unit}"`, undefined, {
      kind: "invalidUnit",
      unit: value.unit,
    });
  if (!Number.isFinite(value.value))
    throw new ExpressionV2Error("nonFinite", "Variable quantity value must be finite", undefined, {
      kind: "resultNotFinite",
    });
  if (value.dimension !== undefined) {
    const provided = normalizeExpectedDimension(value.dimension);
    if (!dimensionEquals(provided, info.dimension)) {
      throw new ExpressionV2Error(
        "dimensionMismatch",
        `Variable quantity unit ${value.unit} does not match its declared dimension`,
        undefined,
        {
          kind: "dimensionMismatch",
          leftDimension: dimensionLabelOf(info.dimension),
          rightDimension: dimensionLabelOf(provided),
        },
      );
    }
  }
  if (!isSupportedDimension(info.dimension))
    higherOrderFailure(info.dimension, "variable binding");
  return makeQuantity(value.value, info.canonical, info.dimension);
}

// =============================================================================
// v2 evaluator
// =============================================================================

class V2Evaluator {
  private readonly _dependencies = new Set<string>();
  private readonly _cache = new Map<string, V2Quantity>();
  private readonly _visiting: string[] = [];

  public constructor(private readonly _variables?: ReadonlyMap<string, V2VariableBinding>) {}

  public evaluateText(text: string): V2Quantity {
    if (text.trim() === "")
      throw new ExpressionV2Error("empty", "Expression is empty");
    if (text.length > V2_MAX_EXPRESSION_LENGTH)
      throw syntaxError(`Expression exceeds ${V2_MAX_EXPRESSION_LENGTH} characters`, V2_MAX_EXPRESSION_LENGTH, {
        kind: "lengthLimit",
        limit: V2_MAX_EXPRESSION_LENGTH,
      });
    const ast = new V2Parser(tokenize(text)).parse();
    return this.evaluateNode(ast);
  }

  public getDependsOn(): readonly string[] {
    return [...this._dependencies].sort();
  }

  private evaluateNode(node: V2AstNode): V2Quantity {
    switch (node.type) {
      case "number": {
        const info = unitEntry(node.unit ?? "unitless");
        /* c8 ignore next 2 -- parser only stores canonical units */
        if (!info)
          throw new ExpressionV2Error("invalidUnit", `Unknown unit "${String(node.unit)}"`, node.position, {
            kind: "invalidUnit",
            unit: String(node.unit),
          });
        return makeQuantity(node.value, info.canonical, info.dimension);
      }
      case "constant":
        return makeQuantity(Math.PI, "unitless", DIMENSIONLESS);
      case "variable":
        return this.resolveVariable(node.name, node.position);
      case "unary": {
        const operand = this.evaluateNode(node.operand);
        if (node.op === "+")
          return operand;
        return makeQuantity(ensureFinite(-operand.value, "unary '-'", node.position), operand.unit, operand.dimension);
      }
      case "binary": {
        const left = this.evaluateNode(node.left);
        const right = this.evaluateNode(node.right);
        return applyBinary(node.op, left, right, node.position);
      }
      case "call": {
        const args: V2Quantity[] = [];
        for (const argument of node.args)
          args.push(this.evaluateNode(argument));
        return applyFunction(node.name, args, node.position);
      }
    }
  }

  private resolveVariable(name: string, position: number): V2Quantity {
    this._dependencies.add(name);
    const cached = this._cache.get(name);
    if (cached !== undefined)
      return cached;

    const binding = this._variables?.get(name);
    if (binding === undefined)
      throw new ExpressionV2Error("unknownVariable", `Unknown variable: #${name}`, position, {
        kind: "unknownVariable",
        name,
      });

    const cycleIndex = this._visiting.indexOf(name);
    if (cycleIndex !== -1) {
      const chain = [...this._visiting.slice(cycleIndex), name];
      throw new ExpressionV2Error(
        "cycle",
        `Variable cycle: ${chain.map((entry) => `#${entry}`).join(" -> ")}`,
        undefined,
        { kind: "cycle", chain },
      );
    }

    this._visiting.push(name);
    try {
      const quantity = this.evaluateBinding(binding);
      this._cache.set(name, quantity);
      return quantity;
    } catch (error) {
      if (error instanceof ExpressionV2Error) {
        if (error.code === "cycle" || error.attributedVariable !== undefined)
          throw error;
        throw new ExpressionV2Error(
          error.code,
          `Variable "${name}": ${error.message}`,
          error.position,
          error.detail,
          name,
          [...this._visiting],
        );
      }
      throw error;
    } finally {
      this._visiting.pop();
    }
  }

  private evaluateBinding(binding: V2VariableBinding): V2Quantity {
    if (typeof binding === "number") {
      if (!Number.isFinite(binding))
        throw new ExpressionV2Error("nonFinite", "Variable value must be finite", undefined, {
          kind: "resultNotFinite",
        });
      return makeQuantity(binding, "unitless", DIMENSIONLESS);
    }
    if (typeof binding === "string")
      return this.evaluateText(binding);
    if (isVariableDefinition(binding)) {
      const parserVersion = binding.parserVersion ?? V2_PARSER_VERSION;
      if (parserVersion === 1)
        throw new ExpressionV2Error(
          "unsupportedType",
          "v1 variable expressions are not allowed inside v2 mode; persist them as v1 expressions instead",
          undefined,
          { kind: "unsupportedType", reason: "v1VariableDefinitionInV2Mode" },
        );
      if (parserVersion !== 2)
        throw syntaxError("Variable parserVersion must be 1 or 2");
      const raw = this.evaluateText(binding.text);
      return finalizeQuantity(raw, binding.expectedDimension, binding.defaultUnit).quantity;
    }
    if (isQuantityBinding(binding))
      return normalizeBindingQuantity(binding);
    throw new ExpressionV2Error("unsupportedType", "Unsupported variable binding", undefined, {
      kind: "unsupportedType",
      reason: "invalidVariableBinding",
    });
  }
}

// =============================================================================
// v1 mode (legacy reader; never reinterpreted with v2 semantics)
// =============================================================================

function convertV1Failure(failure: ExpressionFailure): ExpressionV2Error {
  let code: V2ErrorCode = failure.code;
  if (failure.code === "nonFinite" && failure.detail?.kind === "divisionByZero")
    code = "divisionByZero";
  return new ExpressionV2Error(
    code,
    failure.message,
    failure.position,
    failure.detail,
    failure.attributedVariable,
    failure.referenceChain,
  );
}

function evaluateV1Core(
  text: string,
  variables: ReadonlyMap<string, V2VariableBinding> | undefined,
  dependencies: Set<string>,
): number {
  const definitions = new Map<string, string>();
  const numeric = new Map<string, number>();
  if (variables) {
    for (const [name, binding] of variables) {
      if (typeof binding === "number") {
        if (!Number.isFinite(binding))
          throw new ExpressionV2Error("nonFinite", `Variable "${name}" is not finite`, undefined, {
            kind: "variableNotFinite",
            name,
          });
        numeric.set(name, binding);
        continue;
      }
      if (typeof binding === "string") {
        definitions.set(name, binding);
        continue;
      }
      if (isVariableDefinition(binding)) {
        const parserVersion = binding.parserVersion ?? V1_PARSER_VERSION;
        if (parserVersion !== 1)
          throw new ExpressionV2Error(
            "unsupportedType",
            "v2 variable expressions are not allowed inside v1 mode; evaluate them as v2 expressions instead",
            undefined,
            { kind: "unsupportedType", reason: "v2VariableDefinitionInV1Mode" },
          );
        definitions.set(name, binding.text);
        continue;
      }
      if (isQuantityBinding(binding)) {
        const info = unitEntry(binding.unit);
        if (!info)
          throw new ExpressionV2Error("invalidUnit", `Unknown variable unit "${binding.unit}"`, undefined, {
            kind: "invalidUnit",
            unit: binding.unit,
          });
        if (binding.dimension !== undefined) {
          const provided = normalizeExpectedDimension(binding.dimension);
          if (!dimensionEquals(provided, info.dimension)) {
            throw new ExpressionV2Error(
              "dimensionMismatch",
              `Variable quantity unit ${binding.unit} does not match its declared dimension`,
              undefined,
              {
                kind: "dimensionMismatch",
                leftDimension: dimensionLabelOf(info.dimension),
                rightDimension: dimensionLabelOf(provided),
              },
            );
          }
        }
        if (!dimensionEquals(info.dimension, DIMENSIONLESS)) {
          throw new ExpressionV2Error(
            "dimensionMismatch",
            `v1 mode variables must be dimensionless numbers (variable "${name}")`,
            undefined,
            {
              kind: "dimensionMismatch",
              leftDimension: dimensionLabelOf(info.dimension),
              rightDimension: dimensionLabelOf(DIMENSIONLESS),
            },
          );
        }
        if (!Number.isFinite(binding.value))
          throw new ExpressionV2Error("nonFinite", `Variable "${name}" is not finite`, undefined, {
            kind: "variableNotFinite",
            name,
          });
        numeric.set(name, binding.value);
        continue;
      }
      throw new ExpressionV2Error("unsupportedType", `Unsupported variable binding for "${name}"`, undefined, {
        kind: "unsupportedType",
        reason: "invalidVariableBinding",
      });
    }
  }

  const memo = new Map<string, number>();
  const visiting: string[] = [];

  const resolve = (name: string): number => {
    const direct = numeric.get(name);
    if (direct !== undefined)
      return direct;
    const cached = memo.get(name);
    if (cached !== undefined)
      return cached;
    const expression = definitions.get(name);
    if (expression === undefined)
      throw new ExpressionV2Error("unknownVariable", `Unknown variable: #${name}`, undefined, {
        kind: "unknownVariable",
        name,
      });

    const cycleIndex = visiting.indexOf(name);
    if (cycleIndex !== -1) {
      const chain = [...visiting.slice(cycleIndex), name];
      throw new ExpressionV2Error(
        "cycle",
        `Variable cycle: ${chain.map((entry) => `#${entry}`).join(" -> ")}`,
        undefined,
        { kind: "cycle", chain },
      );
    }

    visiting.push(name);
    try {
      const variableReferences = collectV1VariableReferences(expression);
      const variableScope = new Map<string, number>(numeric);
      for (const reference of variableReferences) {
        dependencies.add(reference);
        if (numeric.has(reference) || definitions.has(reference))
          variableScope.set(reference, resolve(reference));
      }
      const evaluation = evaluateV1Expression(expression, variableScope);
      if (evaluation.ok === false)
        throw convertV1Failure(evaluation);
      memo.set(name, evaluation.value);
      return evaluation.value;
    } catch (error) {
      if (error instanceof ExpressionV2Error) {
        if (error.code === "cycle" || error.attributedVariable !== undefined)
          throw error;
        throw new ExpressionV2Error(
          error.code,
          `Variable "${name}": ${error.message}`,
          error.position,
          error.detail,
          name,
          [...visiting],
        );
      }
      throw error;
    } finally {
      visiting.pop();
    }
  };

  const references = collectV1VariableReferences(text);
  const scope = new Map<string, number>(numeric);
  for (const reference of references) {
    dependencies.add(reference);
    if (numeric.has(reference) || definitions.has(reference))
      scope.set(reference, resolve(reference));
  }
  const result = evaluateV1Expression(text, scope);
  if (result.ok === false)
    throw convertV1Failure(result);
  return result.value;
}

// =============================================================================
// Preparation / public entry
// =============================================================================

interface PreparedExpression {
  readonly text: string;
  readonly parserVersion: ParserVersion;
  readonly sourceHash: string;
  readonly expectedDimension?: V2Dimension;
  readonly defaultUnit?: string;
}

type PrepareResult =
  | { readonly ok: true; readonly prepared: PreparedExpression }
  | {
      readonly ok: false;
      readonly error: ExpressionV2Error;
      readonly text: string;
      readonly parserVersion: ParserVersion;
      readonly sourceHash: string;
    };

function prepareExpression(
  input: string | V2ExpressionInput,
  options: V2EvaluateOptions,
): PrepareResult {
  let text: string;
  let inputVersion: ParserVersion | undefined;
  let providedSourceHash: unknown;
  let expectedDimension: V2Dimension | undefined;
  let defaultUnit: string | undefined;

  if (typeof input === "string") {
    text = input;
  } else if (isPlainObject(input) && typeof input.text === "string") {
    text = input.text;
    inputVersion = input.parserVersion;
    providedSourceHash = input.sourceHash;
    expectedDimension = input.expectedDimension;
    defaultUnit = input.defaultUnit;
  } else {
    const error = syntaxError("Expression input requires a string text");
    return { ok: false, error, text: "", parserVersion: V2_PARSER_VERSION, sourceHash: sha256Digest("") };
  }

  const sourceHash = sha256Digest(text);

  try {
    if (options.mode !== undefined && options.mode !== 1 && options.mode !== 2)
      throw syntaxError("mode must be 1 or 2");

    let parserVersion: ParserVersion;
    if (typeof input === "string") {
      parserVersion = options.mode ?? V2_PARSER_VERSION;
    } else {
      // CH-P2-03: a missing parserVersion is a legacy v1 expression, never a
      // silent v2 reinterpretation.
      if (inputVersion === undefined) {
        parserVersion = V1_PARSER_VERSION;
      } else if (inputVersion === 1 || inputVersion === 2) {
        parserVersion = inputVersion;
      } else {
        throw new ExpressionV2Error(
          "unsupportedType",
          `Unsupported parserVersion ${String(inputVersion)}; only 1 and 2 are readable`,
          undefined,
          { kind: "unsupportedType", reason: "unsupportedParserVersion" },
        );
      }
      if (options.mode !== undefined && options.mode !== parserVersion)
        throw syntaxError(`mode ${options.mode} does not match parserVersion ${parserVersion}`);
      if (providedSourceHash !== undefined) {
        if (typeof providedSourceHash !== "string" || providedSourceHash !== sourceHash) {
          throw syntaxError("sourceHash does not match the expression text", undefined, {
            kind: "sourceHashMismatch",
            expected: toDisplayText(providedSourceHash),
            actual: sourceHash,
          });
        }
      }
    }

    if (defaultUnit !== undefined) {
      if (typeof defaultUnit !== "string" || defaultUnit.length === 0)
        throw new ExpressionV2Error("invalidUnit", "defaultUnit must be a non-empty unit symbol", undefined, {
          kind: "invalidUnit",
          unit: String(defaultUnit),
        });
    }

    const normalizedExpected = expectedDimension === undefined ? undefined : normalizeExpectedDimension(expectedDimension);
    const prepared: {
      text: string;
      parserVersion: ParserVersion;
      sourceHash: string;
      expectedDimension?: V2Dimension;
      defaultUnit?: string;
    } = { text, parserVersion, sourceHash };
    if (normalizedExpected !== undefined)
      prepared.expectedDimension = normalizedExpected;
    if (defaultUnit !== undefined)
      prepared.defaultUnit = defaultUnit;
    return { ok: true, prepared };
  } catch (error) {
    if (error instanceof ExpressionV2Error) {
      // Report the reader that would have applied: strings follow `mode`
      // (default v2); objects without parserVersion are legacy v1.
      const parserVersion: ParserVersion =
        typeof input === "string"
          ? options.mode === 1
            ? V1_PARSER_VERSION
            : V2_PARSER_VERSION
          : inputVersion === undefined || inputVersion === 1 || options.mode === 1
            ? V1_PARSER_VERSION
            : V2_PARSER_VERSION;
      return { ok: false, error, text, parserVersion, sourceHash };
    }
    throw error;
  }
}

function makeFailureResult(
  error: ExpressionV2Error,
  dependsOn: readonly string[],
  parserVersion: ParserVersion,
  sourceHash: string,
  digest: string,
): V2EvalFailure {
  return {
    ok: false,
    error: makePublicError(error),
    validity: "invalid",
    dependsOn: [...new Set(dependsOn)].sort(),
    parserVersion,
    sourceHash,
    digest,
  };
}

/**
 * Evaluate a v2 expression (or a versioned expression envelope) with optional
 * variable bindings. Pure and deterministic; failures never carry a value.
 */
export function evaluateExpressionV2(
  input: string | V2ExpressionInput,
  options: V2EvaluateOptions = {},
): V2EvalResult {
  const prepared = prepareExpression(input, options);
  if (prepared.ok === false) {
    const failureDigest = computeExpressionDigest(prepared.text, prepared.parserVersion);
    return makeFailureResult(prepared.error, [], prepared.parserVersion, prepared.sourceHash, failureDigest);
  }

  const { text, parserVersion, sourceHash, expectedDimension, defaultUnit } = prepared.prepared;
  const digest = computeExpressionDigest(text, parserVersion, expectedDimension, defaultUnit);

  if (parserVersion === V1_PARSER_VERSION) {
    const dependencies = new Set<string>();
    try {
      const numeric = evaluateV1Core(text, options.variables, dependencies);
      const finalized = finalizeQuantity(
        makeQuantity(numeric, "unitless", DIMENSIONLESS),
        expectedDimension,
        defaultUnit,
      );
      const success: {
        ok: true;
        value: V2Quantity;
        validity: "valid";
        dependsOn: readonly string[];
        parserVersion: ParserVersion;
        sourceHash: string;
        digest: string;
        warnings?: readonly V2EvalWarning[];
      } = {
        ok: true,
        value: finalized.quantity,
        validity: "valid",
        dependsOn: [...dependencies].sort(),
        parserVersion,
        sourceHash,
        digest,
      };
      if (finalized.warnings.length > 0)
        success.warnings = finalized.warnings;
      return success;
    } catch (error) {
      if (error instanceof ExpressionV2Error)
        return makeFailureResult(error, [...dependencies], parserVersion, sourceHash, digest);
      throw error;
    }
  }

  const evaluator = new V2Evaluator(options.variables);
  try {
    const raw = evaluator.evaluateText(text);
    const finalized = finalizeQuantity(raw, expectedDimension, defaultUnit);
    const success: {
      ok: true;
      value: V2Quantity;
      validity: "valid";
      dependsOn: readonly string[];
      parserVersion: ParserVersion;
      sourceHash: string;
      digest: string;
      warnings?: readonly V2EvalWarning[];
    } = {
      ok: true,
      value: finalized.quantity,
      validity: "valid",
      dependsOn: evaluator.getDependsOn(),
      parserVersion,
      sourceHash,
      digest,
    };
    if (finalized.warnings.length > 0)
      success.warnings = finalized.warnings;
    return success;
  } catch (error) {
    if (error instanceof ExpressionV2Error)
      return makeFailureResult(error, evaluator.getDependsOn(), parserVersion, sourceHash, digest);
    throw error;
  }
}

/** Convenience factory for a canonical, finite quantity (throws on bad input). */
export function makeV2Quantity(value: number, unit: string): V2Quantity {
  const info = getV2UnitInfo(unit);
  if (!info)
    throw new RangeError(`Unknown unit "${unit}"`);
  if (typeof value !== "number" || !Number.isFinite(value))
    throw new RangeError("Quantity value must be a finite number");
  return makeQuantity(value, info.canonicalSymbol, info.dimension);
}
