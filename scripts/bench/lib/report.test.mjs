import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  createReport,
  renderMarkdown,
  REPORT_SCHEMA_VERSION,
  validateReport,
  redactSecrets,
} from './report.mjs';

const HEAD_ID = 'a'.repeat(40);
const TARGET_ID = 'b'.repeat(40);

function validInput(overrides = {}) {
  return {
    runId: 'run-1',
    mode: 'cold',
    arm: 'baseline',
    requestedSamples: 2,
    count: 200,
    command: ['node', 'scripts/bench/run.mjs', '--fixture', 'fixture.json'],
    environment: {
      node: process.version,
      platform: process.platform,
      arch: process.arch,
      cpuCount: 8,
      totalMemoryBytes: 16 * 1024 ** 3,
      hubUrl: 'http://127.0.0.1:5400',
      repo: {
        commit: 'c'.repeat(40),
        tag: 'v1.2.3',
        describe: 'v1.2.3-1-gabc',
        branch: 'main',
        dirty: false,
        statusEntryCount: 0,
      },
    },
    fixture: {
      fixtureId: 'bench-1',
      changesetCount: 200,
      head: { id: HEAD_ID, index: 200 },
      target: { id: TARGET_ID, index: 200 },
      checkpoint: { available: false },
      source: { iModelId: '00000000-0000-4000-8000-000000000001' },
    },
    nativeProbe: { available: true, packageDir: 'dist-backend/modeling-server', versions: { imodeljsNative: '5.15.5' } },
    samples: [
      {
        index: 1,
        cold: true,
        ok: true,
        metrics: { 'hub.resolve.ms': 10, 'download.bytes': 2048, 'native.openReadonly.ms': 50 },
        checks: [{ name: 'hub.target.matchesFixture', pass: true, expected: 1, actual: 1 }],
        details: {},
      },
      {
        index: 2,
        cold: true,
        ok: true,
        metrics: { 'hub.resolve.ms': 30, 'download.bytes': 2048, 'native.openReadonly.ms': 70 },
        checks: [{ name: 'hub.target.matchesFixture', pass: true, expected: 1, actual: 1 }],
        details: {},
      },
    ],
    correctness: {
      pass: true,
      targetUnchanged: true,
      headUnchanged: true,
      failures: [],
      before: { id: HEAD_ID, index: 200 },
      after: { id: HEAD_ID, index: 200 },
    },
    blockers: [],
    notes: [],
    limitations: ['limitation one'],
    startedAt: '2026-11-24T00:00:00.000Z',
    ...overrides,
  };
}

describe('createReport and schema validation', () => {
  it('builds a valid pass report with p50/p95 for every metric', () => {
    const report = createReport(validInput());
    assert.equal(report.schemaVersion, REPORT_SCHEMA_VERSION);
    assert.equal(report.verdict, 'pass');
    assert.equal(report.config.completedSamples, 2);
    assert.equal(report.metrics['hub.resolve.ms'].p50, 20);
    assert.equal(report.metrics['hub.resolve.ms'].p95, 29);
    assert.equal(report.metrics['download.bytes'].p50, 2048);
    assert.equal(report.metricUnits['download.bytes'], 'bytes');
    assert.doesNotThrow(() => validateReport(report, { requirePass: true }));
    assert.equal(JSON.parse(JSON.stringify(report)).verdict, 'pass');
  });

  it('uses the requested sample count to record missing sample metrics', () => {
    const input = validInput();
    input.samples = [input.samples[0]];
    input.requestedSamples = 2;
    const report = createReport(input);
    assert.equal(report.metrics['hub.resolve.ms'].count, 1);
    assert.equal(report.metrics['hub.resolve.ms'].missingSamples, 1);
    assert.equal(report.config.completedSamples, 1);
  });

  it('marks a blocked report with no samples as blocked, not pass', () => {
    const input = validInput({
      requestedSamples: 5,
      samples: [],
      correctness: {
        pass: false,
        targetUnchanged: undefined,
        headUnchanged: undefined,
        failures: ['not evaluated: native unavailable'],
        before: null,
        after: null,
      },
      blockers: [{ code: 'NATIVE_RUNTIME_UNAVAILABLE', message: 'no native addon', blocker: true }],
    });
    const report = createReport(input);
    assert.equal(report.verdict, 'blocked');
    assert.doesNotThrow(() => validateReport(report));
    assert.match(renderMarkdown(report), /BLOCKED/);
    assert.match(renderMarkdown(report), /NATIVE_RUNTIME_UNAVAILABLE/);
  });

  it('marks correctness failures as fail', () => {
    const input = validInput({
      correctness: {
        pass: false,
        targetUnchanged: false,
        headUnchanged: true,
        failures: ['head changed'],
        before: { id: HEAD_ID, index: 200 },
        after: { id: HEAD_ID, index: 200 },
      },
    });
    const report = createReport(input);
    assert.equal(report.verdict, 'fail');
  });

  it('marks a blocked sample as blocked even though it has Hub metrics', () => {
    const input = validInput();
    input.samples = [
      {
        index: 1,
        cold: true,
        ok: false,
        blocked: true,
        code: 'NATIVE_RUNTIME_UNAVAILABLE',
        message: 'no native addon',
        metrics: { 'hub.resolve.ms': 10 },
        checks: [],
        details: {},
      },
    ];
    input.requestedSamples = 1;
    input.correctness.pass = false;
    input.correctness.failures = ['not evaluated'];
    const report = createReport(input);
    assert.equal(report.verdict, 'blocked');
  });

  it('rejects malformed reports', () => {
    const report = createReport(validInput());
    const missingCommit = structuredClone(report);
    delete missingCommit.environment.repo.commit;
    assert.throws(() => validateReport(missingCommit), /repo\.commit/);

    const missingTag = structuredClone(report);
    delete missingTag.environment.repo.tag;
    assert.throws(() => validateReport(missingTag), /repo\.tag/);

    const badMetrics = structuredClone(report);
    delete badMetrics.metrics['hub.resolve.ms'].p95;
    assert.throws(() => validateReport(badMetrics), /p95/);

    const passWithBlocker = structuredClone(report);
    passWithBlocker.blockers = [{ code: 'X', message: 'x', blocker: true }];
    assert.throws(() => validateReport(passWithBlocker), /verdict pass cannot carry blockers/);

    const badCount = structuredClone(report);
    badCount.config.completedSamples = 99;
    assert.throws(() => validateReport(badCount), /completedSamples/);
  });

  it('rejects a pass verdict when correctness did not pass', () => {
    const report = createReport(validInput());
    const mutated = structuredClone(report);
    mutated.correctness.pass = false;
    assert.throws(() => validateReport(mutated), /verdict pass requires correctness\.pass/);
  });
});

describe('Markdown rendering', () => {
  it('contains the required sections and provenance', () => {
    const markdown = renderMarkdown(createReport(validInput()));
    assert.match(markdown, /# Cold-open benchmark report/);
    assert.match(markdown, /Verdict: \*\*PASS\*\*/);
    assert.match(markdown, /## Environment/);
    assert.match(markdown, /Commit/);
    assert.match(markdown, /## Metrics/);
    assert.match(markdown, /hub\.resolve\.ms/);
    assert.match(markdown, /## What this run proves and does not prove/);
    assert.match(markdown, /## Reproduce/);
  });
});

describe('secret redaction', () => {
  it('redacts credentials, bearer tokens and SAS query parameters', () => {
    const report = createReport(validInput({
      environment: {
        ...validInput().environment,
        apiKey: 'super-secret-api-key',
        authorization: 'Bearer abc.def.ghi',
        hubUrl: 'http://127.0.0.1:5400?sig=secret-signature&se=2026-01-01',
      },
      notes: ['token=super-secret-api-key', 'presigned https://x/y?sig=secret-signature&sp=r'],
      samples: [
        {
          index: 1,
          cold: true,
          ok: true,
          metrics: { 'hub.resolve.ms': 10 },
          checks: [],
          details: { sasToken: 'super-secret-sas' },
        },
        {
          index: 2,
          cold: true,
          ok: true,
          metrics: { 'hub.resolve.ms': 20 },
          checks: [],
          details: {},
        },
      ],
    }));
    const text = JSON.stringify(report);
    assert.equal(text.includes('super-secret-api-key'), false);
    assert.equal(text.includes('super-secret-sas'), false);
    assert.equal(text.includes('secret-signature'), false);
    assert.equal(text.includes('abc.def.ghi'), false);
  });

  it('redacts recursively', () => {
    const redacted = redactSecrets({
      password: 'p',
      nested: { token: 't', value: 1 },
      url: 'https://x/y?sv=1&sig=abc',
    });
    assert.equal(redacted.password, '[redacted]');
    assert.equal(redacted.nested.token, '[redacted]');
    assert.equal(redacted.nested.value, 1);
    assert.equal(redacted.url.includes('abc'), false);
  });
});
