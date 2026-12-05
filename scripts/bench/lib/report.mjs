/**
 * Cold-open benchmark report: schema, validation, JSON and Markdown output.
 *
 * The report is the audit artifact. It records provenance (git commit/tag,
 * environment, Node version), the fixture identity, cold/warm mode, sample
 * count, per-phase p50/p95, and explicit correctness gates (target id/index
 * unchanged, head id/index unchanged). It never records credentials or SAS
 * tokens.
 */

import { BenchError } from './errors.mjs';
import { aggregateMetrics, formatMetric, PERCENTILE_METHOD, roundNumber } from './stats.mjs';

export const REPORT_SCHEMA_VERSION = 'bench.cold-open.report.v1';
export const REPORT_KIND = 'cold-open-benchmark';
export const VERDICTS = Object.freeze(['pass', 'fail', 'blocked']);

const METRIC_UNITS = Object.freeze({
  'hub.resolve.ms': 'ms',
  'download.bytes': 'bytes',
  'download.changesetBytes': 'bytes',
  'download.checkpointBytes': 'bytes',
  'native.download.ms': 'ms',
  'native.pullApply.ms': 'ms',
  'native.openReadonly.ms': 'ms',
  'native.firstTree.ms': 'ms',
  'native.firstBodies.ms': 'ms',
  'native.firstSketch.ms': 'ms',
  'native.close.ms': 'ms',
  'native.changesetsApplied': 'count',
});

export function unitForMetric(name) {
  if (METRIC_UNITS[name]) return METRIC_UNITS[name];
  if (name.endsWith('.bytes')) return 'bytes';
  if (name.endsWith('.count')) return 'count';
  return 'ms';
}

/**
 * Build the report object. Callers pass raw samples; this function owns
 * aggregation and verdict selection.
 */
export function createReport({
  runId,
  mode,
  arm,
  requestedSamples,
  count,
  command,
  environment,
  fixture,
  nativeProbe,
  samples,
  correctness,
  blockers = [],
  notes = [],
  limitations = [],
  startedAt,
  finishedAt = new Date().toISOString(),
}) {
  if (!Array.isArray(samples)) throw new TypeError('samples must be an array');
  const completedSamples = samples.length;
  const metrics = completedSamples === 0 ? {} : aggregateMetrics(samples, { sampleCount: requestedSamples });
  const metricUnits = {};
  for (const name of Object.keys(metrics)) metricUnits[name] = unitForMetric(name);

  const fatalBlockers = blockers.filter((blocker) => blocker?.blocker !== false);
  const hardSampleFailure = samples.some((sample) => sample.ok !== true && sample.blocked !== true);
  const blockedSample = samples.some((sample) => sample.ok !== true && sample.blocked === true);
  let verdict = 'pass';
  if (hardSampleFailure) verdict = 'fail';
  else if (blockedSample) verdict = 'blocked';
  else if (completedSamples === 0 && fatalBlockers.length > 0) verdict = 'blocked';
  else if (correctness?.pass !== true) verdict = 'fail';
  else if (fatalBlockers.length > 0) verdict = 'blocked';

  const report = {
    schemaVersion: REPORT_SCHEMA_VERSION,
    kind: REPORT_KIND,
    runId,
    generatedAt: finishedAt,
    startedAt,
    finishedAt,
    verdict,
    command: redactSecrets(command ?? []),
    mode,
    arm,
    config: {
      count,
      requestedSamples,
      completedSamples,
      percentileMethod: PERCENTILE_METHOD,
    },
    environment: redactSecrets(environment ?? {}),
    native: redactSecrets(nativeProbe ?? { available: false }),
    fixture: redactSecrets(fixture ?? {}),
    correctness: redactSecrets(correctness ?? { pass: false, failures: ['correctness not evaluated'] }),
    metrics,
    metricUnits,
    samples: redactSecrets(samples),
    blockers: redactSecrets(fatalBlockers),
    notes: redactSecrets(notes),
    limitations: redactSecrets(limitations),
  };
  validateReport(report);
  return report;
}

/** Validate the entire report contract; throws BenchError on any violation. */
export function validateReport(report, { requirePass = false } = {}) {
  const fail = (message) => {
    throw new BenchError('REPORT_INVALID', message, { blocker: false });
  };
  if (report === null || typeof report !== 'object' || Array.isArray(report)) fail('report must be an object');
  if (report.schemaVersion !== REPORT_SCHEMA_VERSION) fail(`schemaVersion must be ${REPORT_SCHEMA_VERSION}`);
  if (report.kind !== REPORT_KIND) fail(`kind must be ${REPORT_KIND}`);
  if (!VERDICTS.includes(report.verdict)) fail(`verdict must be one of ${VERDICTS.join(',')}`);
  if (typeof report.runId !== 'string' || report.runId.trim() === '') fail('runId is required');
  assertIsoDate(report.generatedAt, 'generatedAt', fail);
  if (!['cold', 'warm'].includes(report.mode)) fail('mode must be cold or warm');
  if (!['baseline', 'checkpoint'].includes(report.arm)) fail('arm must be baseline or checkpoint');

  const cfg = report.config ?? {};
  if (!(cfg.count === 200 || cfg.count === 1000)) fail('config.count must be 200 or 1000');
  if (!Number.isInteger(cfg.requestedSamples) || cfg.requestedSamples < 1) fail('config.requestedSamples must be a positive integer');
  if (!Number.isInteger(cfg.completedSamples) || cfg.completedSamples < 0) fail('config.completedSamples must be a non-negative integer');
  if (cfg.percentileMethod !== PERCENTILE_METHOD) fail(`config.percentileMethod must be ${PERCENTILE_METHOD}`);

  const env = report.environment ?? {};
  if (typeof env.node !== 'string' || env.node === '') fail('environment.node is required');
  if (typeof env.platform !== 'string' || env.platform === '') fail('environment.platform is required');
  if (typeof env.arch !== 'string' || env.arch === '') fail('environment.arch is required');
  if (env.repo === null || typeof env.repo !== 'object') fail('environment.repo is required');
  if (!('commit' in env.repo)) fail('environment.repo.commit must be present (null when unavailable)');
  if (!('tag' in env.repo)) fail('environment.repo.tag must be present (null when no tag)');
  if (!('describe' in env.repo)) fail('environment.repo.describe must be present (tag or short SHA; null when unavailable)');
  if (!('dirty' in env.repo)) fail('environment.repo.dirty must be present');

  const fixture = report.fixture ?? {};
  if (!(fixture.changesetCount === 200 || fixture.changesetCount === 1000)) fail('fixture.changesetCount must be 200 or 1000');
  assertVersionRef(fixture.head, 'fixture.head', fail);
  assertVersionRef(fixture.target, 'fixture.target', fail);
  if (fixture.head.index !== fixture.changesetCount) fail('fixture.head.index must equal changesetCount');
  if (fixture.checkpoint !== undefined && typeof fixture.checkpoint?.available !== 'boolean') {
    fail('fixture.checkpoint.available must be a boolean');
  }

  const correctness = report.correctness ?? {};
  if (typeof correctness.pass !== 'boolean') fail('correctness.pass must be a boolean');
  if (!Array.isArray(correctness.failures)) fail('correctness.failures must be an array');
  if (!Array.isArray(report.samples)) fail('samples must be an array');
  if (report.samples.length > cfg.requestedSamples) fail('completed samples exceed requested samples');
  if (report.config.completedSamples !== report.samples.length) fail('config.completedSamples must equal samples.length');

  const sampleKeys = new Set();
  for (const sample of report.samples) {
    if (!Number.isInteger(sample.index) || sample.index < 1) fail('sample.index must be a positive integer');
    if (sampleKeys.has(sample.index)) fail(`duplicate sample.index ${sample.index}`);
    sampleKeys.add(sample.index);
    if (typeof sample.cold !== 'boolean') fail(`sample ${sample.index}: cold must be a boolean`);
    if (typeof sample.ok !== 'boolean') fail(`sample ${sample.index}: ok must be a boolean`);
    if (sample.metrics === null || typeof sample.metrics !== 'object' || Array.isArray(sample.metrics)) {
      fail(`sample ${sample.index}: metrics must be an object`);
    }
    for (const [name, value] of Object.entries(sample.metrics)) {
      if (typeof value !== 'number' || !Number.isFinite(value)) {
        fail(`sample ${sample.index}: metric ${name} must be a finite number`);
      }
    }
    if (!Array.isArray(sample.checks)) fail(`sample ${sample.index}: checks must be an array`);
  }

  const metrics = report.metrics ?? {};
  const anySampleMetric = report.samples.some((sample) => Object.keys(sample.metrics ?? {}).length > 0);
  if (anySampleMetric && Object.keys(metrics).length === 0) fail('metrics summary is empty');
  for (const [name, stats] of Object.entries(metrics)) {
    if (!Number.isInteger(stats.count) || stats.count < 1) fail(`metrics.${name}.count must be >= 1`);
    for (const key of ['p50', 'p95', 'min', 'max', 'mean']) {
      if (typeof stats[key] !== 'number' || !Number.isFinite(stats[key])) {
        fail(`metrics.${name}.${key} must be a finite number`);
      }
    }
    if (stats.p50 > stats.p95) fail(`metrics.${name}: p50 must be <= p95`);
    if (!(report.metricUnits ?? {})[name]) fail(`metricUnits is missing ${name}`);
  }

  if (!Array.isArray(report.blockers)) fail('blockers must be an array');
  if (!Array.isArray(report.limitations)) fail('limitations must be an array');
  if (report.verdict === 'pass' && report.correctness.pass !== true) fail('verdict pass requires correctness.pass');
  if (report.verdict === 'pass' && report.blockers.length > 0) fail('verdict pass cannot carry blockers');
  if (requirePass && report.verdict !== 'pass') fail(`expected verdict pass, got ${report.verdict}`);
  return true;
}

function assertVersionRef(value, label, fail) {
  if (value === null || typeof value !== 'object') fail(`${label} must be an object`);
  if (typeof value.id !== 'string' || value.id === '') fail(`${label}.id is required`);
  if (!Number.isInteger(value.index) || value.index < 0) fail(`${label}.index must be a non-negative integer`);
}

function assertIsoDate(value, label, fail) {
  if (typeof value !== 'string' || Number.isNaN(Date.parse(value))) fail(`${label} must be an ISO timestamp`);
}

/** Recursively remove credentials, tokens and presigned-URL secrets. */
export function redactSecrets(value, depth = 0) {
  if (depth > 12) return '[depth-limit]';
  if (typeof value === 'string') return redactString(value);
  if (Array.isArray(value)) return value.map((item) => redactSecrets(item, depth + 1));
  if (value !== null && typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      if (/^(password|passwd|secret|token|apikey|api_key|authorization|sas|sastoken|cookie)$/i.test(key)) {
        out[key] = '[redacted]';
      } else if (key.toLowerCase().startsWith('x-api-key')) {
        out[key] = '[redacted]';
      } else {
        out[key] = redactSecrets(item, depth + 1);
      }
    }
    return out;
  }
  return value;
}

function redactString(value) {
  return String(value)
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]')
    .replace(/\b(password|passwd|secret|token|api[_-]?key)\s*=\s*[^\s&]+/gi, '$1=[redacted]')
    .replace(/([?&](?:sig|se|sp|sv|spr|srt|ss|st|sip|si|sr|sn|skoid|sktid|skt|ske|sks|skv)=)[^&\s]+/gi, '$1[redacted]');
}

/** Render a complete Markdown report. */
export function renderMarkdown(report) {
  validateReport(report);
  const lines = [];
  lines.push('# Cold-open benchmark report', '');
  lines.push(`- Verdict: **${report.verdict.toUpperCase()}**`);
  lines.push(`- Run: \`${report.runId}\``);
  lines.push(`- Generated: ${report.generatedAt}`);
  lines.push(`- Scale: ${report.config.count} changesets`);
  lines.push(`- Arm: \`${report.arm}\``);
  lines.push(`- Mode: \`${report.mode}\` (fresh process per sample; cache policy recorded below)`);
  lines.push(`- Samples: ${report.config.completedSamples} completed / ${report.config.requestedSamples} requested`);
  lines.push('');

  lines.push('## Environment', '');
  lines.push('| Item | Value |');
  lines.push('|---|---|');
  const env = report.environment;
  const repo = env.repo ?? {};
  lines.push(`| Node | ${escapeCell(env.node)} |`);
  lines.push(`| Platform | ${escapeCell(`${env.platform}/${env.arch}`)} |`);
  lines.push(`| CPU | ${escapeCell(`${env.cpuCount ?? 'n/a'} x ${env.cpuModel ?? 'unknown'}`)} |`);
  lines.push(`| Memory | ${escapeCell(`${formatBytes(env.totalMemoryBytes)} total`)} |`);
  lines.push(`| Commit | \`${escapeCell(repo.commit ?? 'unavailable')}\` |`);
  lines.push(`| Tag | \`${escapeCell(repo.tag ?? 'none')}\` |`);
  lines.push(`| Describe | \`${escapeCell(repo.describe ?? 'unavailable')}\` |`);
  lines.push(`| Branch | \`${escapeCell(repo.branch ?? 'detached')}\` |`);
  lines.push(`| Worktree dirty | ${repo.dirty ? 'yes' : 'no'}${repo.statusEntryCount ? ` (${repo.statusEntryCount} entries)` : ''} |`);
  if (env.hubUrl) lines.push(`| Hub | \`${escapeCell(env.hubUrl)}\` |`);
  if (env.nativePackageDir) lines.push(`| Native package dir | \`${escapeCell(env.nativePackageDir)}\` |`);
  lines.push('');

  lines.push('## Fixture and correctness', '');
  const fixture = report.fixture;
  const correctness = report.correctness;
  lines.push(`- Fixture: \`${escapeCell(fixture.fixtureId ?? 'unknown')}\``);
  lines.push(`- Target: index ${fixture.target.index}, id \`${escapeCell(fixture.target.id)}\``);
  lines.push(`- Head: index ${fixture.head.index}, id \`${escapeCell(fixture.head.id)}\``);
  if (fixture.checkpoint?.available) {
    lines.push(`- Checkpoint arm target: index ${fixture.checkpoint.index}, id \`${escapeCell(fixture.checkpoint.id)}\``);
  } else {
    lines.push('- Checkpoint arm target: not available');
  }
  lines.push(`- Target identity unchanged: ${booleanMark(correctness.targetUnchanged)}`);
  lines.push(`- Head identity unchanged before/after: ${booleanMark(correctness.headUnchanged)}`);
  lines.push(`- Correctness gate: ${correctness.pass ? 'PASS' : 'FAIL'}`);
  if (correctness.failures.length > 0) {
    lines.push('', 'Failures:');
    for (const failure of correctness.failures) lines.push(`- ${failure}`);
  }
  lines.push('');

  lines.push('## Metrics', '');
  lines.push(`Percentiles use ${report.config.percentileMethod}. "count" is the number of samples contributing to that metric.`);
  lines.push('');
  lines.push('| Metric | Unit | Count | p50 | p95 | min | max |');
  lines.push('|---|---|---:|---:|---:|---:|---:|');
  for (const [name, stats] of Object.entries(report.metrics)) {
    lines.push(
      `| \`${escapeCell(name)}\` | ${report.metricUnits[name]} | ${stats.count} | ${formatMetric(stats.p50)} | ${formatMetric(stats.p95)} | ${formatMetric(stats.min)} | ${formatMetric(stats.max)} |`,
    );
  }
  lines.push('');

  if (report.blockers.length > 0) {
    lines.push('## Blockers', '');
    for (const blocker of report.blockers) {
      lines.push(`- \`${escapeCell(blocker.code ?? 'BLOCKED')}\`: ${escapeCell(blocker.message ?? '')}`);
    }
    lines.push('');
  }

  if (report.notes.length > 0) {
    lines.push('## Notes', '');
    for (const note of report.notes) lines.push(`- ${note}`);
    lines.push('');
  }

  lines.push('## What this run proves and does not prove', '');
  for (const limitation of report.limitations) lines.push(`- ${limitation}`);
  lines.push('');

  lines.push('## Reproduce', '');
  lines.push('```text');
  lines.push(Array.isArray(report.command) ? report.command.join(' ') : String(report.command ?? ''));
  lines.push('```');
  lines.push('');
  return `${lines.join('\n')}\n`;
}

function booleanMark(value) {
  return value === true ? 'yes' : value === false ? 'no' : 'not evaluated';
}

function escapeCell(value) {
  return String(value).replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function formatBytes(value) {
  if (!Number.isFinite(value)) return 'n/a';
  if (value >= 1024 ** 3) return `${roundNumber(value / 1024 ** 3, 1)} GiB`;
  if (value >= 1024 ** 2) return `${roundNumber(value / 1024 ** 2, 1)} MiB`;
  if (value >= 1024) return `${roundNumber(value / 1024, 1)} KiB`;
  return `${value} B`;
}
