/**
 * Report math for the cold-open harness.
 *
 * Percentiles use the R-7 / linear-interpolation definition (the default in
 * NumPy, Excel INC and most performance tooling):
 *
 *   rank = (n - 1) * p / 100
 *   value = sorted[floor(rank)] + (rank - floor(rank)) *
 *           (sorted[floor(rank) + 1] - sorted[floor(rank)])
 *
 * The method is recorded in the report so p50/p95 values are reproducible and
 * comparable across harness versions.
 */

import { BenchError } from './errors.mjs';

export const PERCENTILE_METHOD = 'r7-linear-interpolation';

/** Validate a finite numeric sample. */
export function assertFiniteNumber(value, label = 'value') {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new BenchError('STATS_INVALID_SAMPLE', `${label} must be a finite number (got ${String(value)})`, {
      blocker: false,
    });
  }
  return value;
}

/** Percentile of an array of finite numbers; p is 0..100. */
export function percentile(values, p) {
  if (!Array.isArray(values) || values.length === 0) {
    throw new BenchError('STATS_EMPTY', 'percentile requires a non-empty array', { blocker: false });
  }
  const pct = assertFiniteNumber(p, 'percentile');
  if (pct < 0 || pct > 100) {
    throw new BenchError('STATS_INVALID_PERCENTILE', `percentile must be in [0,100] (got ${pct})`, {
      blocker: false,
    });
  }
  const sorted = values.map((value, index) => assertFiniteNumber(value, `value[${index}]`)).sort((a, b) => a - b);
  const rank = ((sorted.length - 1) * pct) / 100;
  const lower = Math.floor(rank);
  const upper = Math.min(lower + 1, sorted.length - 1);
  const fraction = rank - lower;
  return sorted[lower] + fraction * (sorted[upper] - sorted[lower]);
}

/** Summarize one metric across samples. */
export function summarize(values) {
  if (!Array.isArray(values) || values.length === 0) {
    throw new BenchError('STATS_EMPTY', 'summarize requires a non-empty array', { blocker: false });
  }
  const sorted = values.map((value, index) => assertFiniteNumber(value, `value[${index}]`)).sort((a, b) => a - b);
  const sum = sorted.reduce((acc, value) => acc + value, 0);
  return {
    count: sorted.length,
    min: sorted[0],
    max: sorted[sorted.length - 1],
    mean: sum / sorted.length,
    p50: percentile(sorted, 50),
    p95: percentile(sorted, 95),
  };
}

/**
 * Aggregate every metric present in the sample list.
 *
 * @param {Array<{metrics?: Record<string, number>}>} samples
 * @param {{sampleCount?: number}} [options]
 */
export function aggregateMetrics(samples, options = {}) {
  if (!Array.isArray(samples) || samples.length === 0) {
    throw new BenchError('STATS_EMPTY', 'aggregateMetrics requires at least one sample', { blocker: false });
  }
  const expectedSampleCount = options.sampleCount ?? samples.length;
  /** @type {Record<string, number[]>} */
  const collected = {};
  for (const sample of samples) {
    for (const [name, value] of Object.entries(sample.metrics ?? {})) {
      if (value === undefined || value === null) continue;
      (collected[name] ??= []).push(assertFiniteNumber(value, `${name} sample value`));
    }
  }
  const out = {};
  for (const name of Object.keys(collected).sort()) {
    const stats = summarize(collected[name]);
    out[name] = {
      ...stats,
      missingSamples: expectedSampleCount - stats.count,
    };
  }
  return out;
}

/** Fixed-decimal rounding that never emits -0. */
export function roundNumber(value, digits = 3) {
  assertFiniteNumber(value, 'roundNumber value');
  const factor = 10 ** digits;
  const rounded = Math.round(value * factor) / factor;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/** Format a numeric metric for Markdown without exposing float noise. */
export function formatMetric(value) {
  if (!Number.isFinite(value)) return 'n/a';
  if (Math.abs(value) >= 1000) return String(Math.round(value));
  return String(roundNumber(value, 1));
}
