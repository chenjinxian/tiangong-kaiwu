/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Neutral canonical-JSON primitives (AIRR-R1-1A D-R1A-3 / D-R1A-11).
 *
 * This module is intentionally free of `query.ts`/`identity.ts` dependencies so
 * canonical identity/history code can digest values without depending on the
 * v1 query contract. `query.ts` keeps the `canonicalizeQueryValue` /
 * `stableStringify` wrappers; they inject a failure callback that throws
 * `QueryContractError("query/invalid-value", path, message)`, so observable
 * code/path/message pairs stay byte-identical.
 *
 * Canonical rules (unchanged from the original query implementation):
 * - object keys sorted;
 * - `undefined` object values omitted;
 * - arrays preserved in authored order;
 * - sparse arrays or `undefined` array items rejected;
 * - non-finite numbers rejected;
 * - non-plain objects (class instances, `Date`, `Map`, ...) rejected;
 * - result containers are null-prototype, so an own `__proto__` key is
 *   preserved as data instead of invoking the prototype setter.
 */

export type CanonicalJsonErrorReason =
  | "non-finite-number"
  | "undefined-array-item"
  | "non-plain-object"
  | "unsupported-type";

/**
 * Failure hook invoked with the structured reason, the canonical path and the
 * exact message. Must not return (throws); the return type is `never` so the
 * canonicalizer stops at the offending value.
 */
export type CanonicalJsonFailure = (
  reason: CanonicalJsonErrorReason,
  path: string,
  message: string,
) => never;

/** Structured failure thrown by the default handler when no callback is supplied. */
export class CanonicalJsonError extends Error {
  public constructor(
    public readonly reason: CanonicalJsonErrorReason,
    public readonly path: string,
    message?: string,
  ) {
    super(message ?? `${reason} at ${path}`);
    this.name = "CanonicalJsonError";
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const prototype = Object.getPrototypeOf(value);
  return prototype === Object.prototype || prototype === null;
}

function defaultFailure(
  reason: CanonicalJsonErrorReason,
  path: string,
  message: string,
): never {
  throw new CanonicalJsonError(reason, path, message);
}

/**
 * Canonicalize a JSON-compatible value: object keys sorted, `undefined` object
 * values omitted, arrays preserved, non-finite numbers and non-JSON values
 * rejected. Never reorders arrays (ordered operands stay authored order).
 */
export function canonicalizeJsonValue(
  value: unknown,
  path = "value",
  onInvalid: CanonicalJsonFailure = defaultFailure,
): unknown {
  if (value === null) return null;
  switch (typeof value) {
    case "string":
    case "boolean":
      return value;
    case "number":
      if (!Number.isFinite(value)) {
        onInvalid("non-finite-number", path, "Non-finite number is not canonical JSON");
      }
      return value;
    case "object": {
      if (Array.isArray(value)) {
        // Iterate by index so a sparse hole is treated as `undefined` and
        // rejected, matching ParamsEnvelope's canonical-JSON rule.
        const items: unknown[] = [];
        for (let index = 0; index < value.length; index++) {
          if (!(index in value) || value[index] === undefined) {
            onInvalid(
              "undefined-array-item",
              `${path}[${index}]`,
              "undefined array item is not canonical JSON",
            );
          }
          items.push(canonicalizeJsonValue(value[index], `${path}[${index}]`, onInvalid));
        }
        return items;
      }
      if (!isPlainObject(value)) {
        onInvalid("non-plain-object", path, "Expected a plain JSON object");
      }
      // Null prototype so an own key named `__proto__` is preserved as data
      // instead of invoking the Object.prototype setter (which would silently
      // drop it from digests).
      const result: Record<string, unknown> = Object.create(null);
      for (const key of Object.keys(value).sort()) {
        const item = value[key];
        if (item === undefined) continue;
        result[key] = canonicalizeJsonValue(item, `${path}.${key}`, onInvalid);
      }
      return result;
    }
    default:
      onInvalid("unsupported-type", path, `Unsupported value type ${typeof value}`);
  }
}

/** Stable JSON text: sorted keys, preserved arrays, no `undefined`. */
export function stableStringifyJson(
  value: unknown,
  path = "value",
  onInvalid?: CanonicalJsonFailure,
): string {
  return JSON.stringify(canonicalizeJsonValue(value, path, onInvalid));
}
