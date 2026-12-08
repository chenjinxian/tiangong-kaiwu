/**
 * Structured errors for the cold-open benchmark harness.
 *
 * Every expected failure carries a stable machine-readable code so the JSON
 * report and Markdown output can distinguish "blocked by an unavailable
 * precondition" from "the benchmark ran and failed its correctness gate".
 */

export class BenchError extends Error {
  /**
   * @param {string} code stable blocker/failure code
   * @param {string} message human-readable explanation
   * @param {{details?: unknown, exitCode?: number, blocker?: boolean, cause?: unknown}} [options]
   */
  constructor(code, message, options = {}) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = 'BenchError';
    this.code = code;
    this.details = options.details;
    this.exitCode = options.exitCode ?? 1;
    this.blocker = options.blocker ?? true;
  }

  toJSON() {
    return {
      code: this.code,
      message: this.message,
      ...(this.details === undefined ? {} : { details: this.details }),
      blocker: this.blocker,
    };
  }
}

/** Normalize an arbitrary thrown value into a JSON blocker object. */
export function toBlocker(error, fallbackCode = 'UNEXPECTED_ERROR') {
  if (error instanceof BenchError) return error.toJSON();
  const message = error instanceof Error ? error.message : String(error);
  return {
    code: fallbackCode,
    message,
    blocker: true,
  };
}

/** Build a blocked sample result without throwing. */
export function blockedResult(code, message, details) {
  return {
    ok: false,
    blocked: true,
    code,
    message,
    ...(details === undefined ? {} : { details }),
  };
}
