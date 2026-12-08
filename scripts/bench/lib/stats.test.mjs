import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { aggregateMetrics, percentile, roundNumber, summarize } from './stats.mjs';

describe('percentile (R-7 linear interpolation)', () => {
  it('computes p50/p95 for an even sample count', () => {
    assert.equal(percentile([1, 2, 3, 4], 50), 2.5);
    assert.equal(percentile([1, 2, 3, 4], 95), 3.85);
  });

  it('matches min/max at p0/p100 and handles a single sample', () => {
    assert.equal(percentile([5, 1, 9, 3], 0), 1);
    assert.equal(percentile([5, 1, 9, 3], 100), 9);
    assert.equal(percentile([42], 50), 42);
    assert.equal(percentile([42], 95), 42);
  });

  it('is order-independent', () => {
    assert.equal(percentile([4, 1, 3, 2], 50), percentile([1, 2, 3, 4], 50));
  });

  it('fails closed on empty or invalid input', () => {
    assert.throws(() => percentile([], 50), /non-empty/);
    assert.throws(() => percentile([1], -1), /\[0,100\]/);
    assert.throws(() => percentile([1], 101), /\[0,100\]/);
    assert.throws(() => percentile([1, Number.NaN], 50), /finite/);
  });
});

describe('summarize', () => {
  it('reports count, min, max, mean and percentiles', () => {
    const summary = summarize([10, 20, 30, 40]);
    assert.equal(summary.count, 4);
    assert.equal(summary.min, 10);
    assert.equal(summary.max, 40);
    assert.equal(summary.mean, 25);
    assert.equal(summary.p50, 25);
    assert.equal(summary.p95, 38.5);
  });

  it('rejects an empty array', () => {
    assert.throws(() => summarize([]), /non-empty/);
  });
});

describe('aggregateMetrics', () => {
  it('collects each metric and records missing samples', () => {
    const out = aggregateMetrics([
      { metrics: { 'hub.resolve.ms': 10, 'download.bytes': 100 } },
      { metrics: { 'hub.resolve.ms': 20 } },
    ], { sampleCount: 2 });
    assert.equal(out['hub.resolve.ms'].count, 2);
    assert.equal(out['hub.resolve.ms'].missingSamples, 0);
    assert.equal(out['download.bytes'].count, 1);
    assert.equal(out['download.bytes'].missingSamples, 1);
    assert.equal(out['hub.resolve.ms'].p50, 15);
  });

  it('fails on no samples', () => {
    assert.throws(() => aggregateMetrics([]), /at least one sample/);
  });
});

describe('roundNumber', () => {
  it('never emits negative zero', () => {
    assert.equal(Object.is(roundNumber(-0.0001, 2), -0), false);
    assert.equal(roundNumber(1.23456, 3), 1.235);
  });
});
