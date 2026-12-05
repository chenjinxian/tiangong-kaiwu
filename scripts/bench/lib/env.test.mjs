import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  DEFAULT_HUB_TIMEOUT_MS,
  MAX_HUB_TIMEOUT_MS,
  MIN_HUB_TIMEOUT_MS,
  resolveHubTimeoutMs,
} from './env.mjs';

describe('resolveHubTimeoutMs', () => {
  it('defaults to 30 s when unset or blank', () => {
    assert.equal(resolveHubTimeoutMs({}), DEFAULT_HUB_TIMEOUT_MS);
    assert.equal(resolveHubTimeoutMs({ BENCH_HUB_TIMEOUT_MS: '   ' }), DEFAULT_HUB_TIMEOUT_MS);
  });

  it('accepts an explicit integer inside the allowed range', () => {
    assert.equal(resolveHubTimeoutMs({ BENCH_HUB_TIMEOUT_MS: '180000' }), 180000);
    assert.equal(resolveHubTimeoutMs({ BENCH_HUB_TIMEOUT_MS: String(MIN_HUB_TIMEOUT_MS) }), MIN_HUB_TIMEOUT_MS);
    assert.equal(resolveHubTimeoutMs({ BENCH_HUB_TIMEOUT_MS: String(MAX_HUB_TIMEOUT_MS) }), MAX_HUB_TIMEOUT_MS);
  });

  it('fails closed outside the range or on non-integers', () => {
    assert.throws(() => resolveHubTimeoutMs({ BENCH_HUB_TIMEOUT_MS: '1000' }), /ARG_INVALID|BENCH_HUB_TIMEOUT_MS/);
    assert.throws(() => resolveHubTimeoutMs({ BENCH_HUB_TIMEOUT_MS: '600001' }), /ARG_INVALID|BENCH_HUB_TIMEOUT_MS/);
    assert.throws(() => resolveHubTimeoutMs({ BENCH_HUB_TIMEOUT_MS: '30.5' }), /ARG_INVALID|BENCH_HUB_TIMEOUT_MS/);
    assert.throws(() => resolveHubTimeoutMs({ BENCH_HUB_TIMEOUT_MS: 'soon' }), /ARG_INVALID|BENCH_HUB_TIMEOUT_MS/);
  });
});
