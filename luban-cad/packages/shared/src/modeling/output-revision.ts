/**
 * Copyright (c) LubanCAD. All rights reserved.
 * Licensed under the MIT License.
 *
 * Canonical OutputRevision domain (F-01) — dependency-free leaf module.
 *
 * This module is the single definition site for the branded `OutputRevision`
 * type, its canonical number/wire parsers and `HistoryContractError` /
 * `HistoryContractErrorCode`. It deliberately has no imports so low-level
 * contract modules (`query.ts`) can consume the revision primitives without a
 * runtime dependency on `history-contract.ts` (which depends on `feature.ts`
 * and `query.ts` and would otherwise form a module cycle).
 *
 * `history-contract.ts` imports these symbols and re-exports them unchanged;
 * the public package/modeling export surface and runtime error identity are
 * exactly as before.
 */

// =============================================================================
// Contract error
// =============================================================================

export type HistoryContractErrorCode =
  | 'history/invalid-row'
  | 'history/unknown-key'
  | 'history/invalid-row-id'
  | 'history/invalid-position'
  | 'history/invalid-row-kind'
  | 'history/invalid-status'
  | 'history/status-mismatch'
  | 'history/invalid-definition'
  | 'history/invalid-input'
  | 'history/invalid-output'
  | 'history/invalid-suppression'
  | 'history/invalid-rollback'
  | 'history/invalid-fault'
  | 'history/invalid-pending'
  | 'history/duplicate-row-id'
  | 'history/duplicate-position'
  | 'history/duplicate-input-id'
  | 'history/duplicate-output-port'
  | 'history/duplicate-feature-instance-id'
  | 'history/missing-feature-instance-id'
  | 'history/missing-definition'
  | 'history/output-owner-mismatch'
  | 'history/instance-path-mismatch'
  | 'history/unknown-row'
  | 'history/unknown-source-row'
  | 'history/unknown-source-port'
  | 'history/source-not-active'
  | 'history/source-output-invalid'
  | 'history/port-type-mismatch'
  | 'history/output-revision-mismatch'
  | 'history/self-reference'
  | 'history/forward-reference'
  | 'output/invalid-ref'
  | 'output/invalid-scope'
  | 'output/unpinned-scope'
  | 'output/unknown-key'
  | 'output/legacy-identity-field'
  | 'output/invalid-kind'
  | 'output/invalid-revision'
  | 'instance-path/invalid'
  | 'instance-path/unknown-key'
  | 'instance-path/invalid-index'
  | 'instance-path/duplicate-id'
  | 'instance-path/identity-allocation-required';

/** Locale-neutral structured failure for this contract slice. */
export class HistoryContractError extends Error {
  public constructor(
    public readonly code: HistoryContractErrorCode,
    public readonly path: string,
    message?: string,
  ) {
    super(message ?? `${code} at ${path}`);
    this.name = 'HistoryContractError';
  }
}

// =============================================================================
// OutputRevision (F-01)
// =============================================================================

/**
 * Upper bound of the BIS/EC `int` storage type for logical output revisions.
 * If the private schema ADR promotes the column to `long`, this constant (and
 * the contract version) must be raised explicitly; never wrap around.
 */
export const OUTPUT_REVISION_MAX = 2_147_483_647;

declare const outputRevisionBrand: unique symbol;

/**
 * Positive, monotonically increasing logical output revision
 * (`1..OUTPUT_REVISION_MAX`), not a content hash, changeset id or history
 * position.
 *
 * Canonical JSON/BIS form is a JSON number. The GS/Interop/query string forms
 * are explicit wire/legacy encodings: pass them through
 * `parseOutputRevisionWire` (or a caller-supplied `OutputRevisionWireCodec`)
 * at the boundary. A string never satisfies this type at the canonical
 * boundary.
 */
export type OutputRevision = number & {
  readonly [outputRevisionBrand]: 'OutputRevision';
};

/** True only for a canonical in-range safe-integer revision. */
export function isOutputRevision(value: unknown): value is OutputRevision {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 1 &&
    value <= OUTPUT_REVISION_MAX
  );
}

/**
 * Canonical boundary parser: a JSON number in `1..OUTPUT_REVISION_MAX`.
 * Strings, `0`, negatives, fractions, `NaN`, infinities, unsafe integers and
 * overflow all fail closed with `output/invalid-revision`. There is no
 * truncation, rounding, coercion or wrap-around.
 */
export function parseOutputRevision(
  value: unknown,
  path = 'outputRevision',
): OutputRevision {
  if (typeof value !== 'number') {
    throw new HistoryContractError(
      'output/invalid-revision',
      path,
      'outputRevision must be a canonical JSON number; wire strings require parseOutputRevisionWire',
    );
  }
  if (!Number.isSafeInteger(value)) {
    throw new HistoryContractError(
      'output/invalid-revision',
      path,
      'outputRevision must be a safe integer',
    );
  }
  if (value < 1 || value > OUTPUT_REVISION_MAX) {
    throw new HistoryContractError(
      'output/invalid-revision',
      path,
      `outputRevision must be within 1..${OUTPUT_REVISION_MAX}`,
    );
  }
  return value as OutputRevision;
}

/**
 * Exact canonical renderer for the explicit legacy/wire form: unsigned decimal,
 * no leading zeros, no exponent.
 */
export function formatOutputRevisionWire(value: OutputRevision): string {
  return String(parseOutputRevision(value, 'outputRevision'));
}

const OUTPUT_REVISION_WIRE_PATTERN = /^[1-9][0-9]*$/;

/**
 * Explicit legacy/wire adapter: canonical decimal string -> branded number.
 *
 * This is the only sanctioned way to consume the GS/Interop/query string form.
 * It rejects zero, signs, leading zeros, fractions, exponents, surrounding
 * whitespace, `head`/`latest` and anything above `OUTPUT_REVISION_MAX`.
 */
export function parseOutputRevisionWire(
  value: unknown,
  path = 'outputRevision',
): OutputRevision {
  if (typeof value !== 'string' || !OUTPUT_REVISION_WIRE_PATTERN.test(value)) {
    throw new HistoryContractError(
      'output/invalid-revision',
      path,
      'outputRevision wire value must be canonical decimal (^[1-9][0-9]*$)',
    );
  }
  const parsed = Number(value);
  // `$` in JavaScript also matches before a trailing newline; require the
  // exact canonical text after parsing so "1\n" cannot slip through.
  if (!isOutputRevision(parsed) || String(parsed) !== value) {
    throw new HistoryContractError(
      'output/invalid-revision',
      path,
      `outputRevision wire value must round-trip within 1..${OUTPUT_REVISION_MAX}`,
    );
  }
  return parsed;
}
