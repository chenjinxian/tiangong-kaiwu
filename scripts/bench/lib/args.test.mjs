import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  assertBenchResourceName,
  assertNotLiveStackUrl,
  ensureExplicitYes,
  normalizeHubUrl,
  parseArgv,
  parseCommand,
  parseCount,
} from './args.mjs';

describe('parseCommand', () => {
  it('returns the command and remaining argv', () => {
    assert.deepEqual(parseCommand(['run', '--x'], ['run', 'prepare']), { command: 'run', argv: ['--x'] });
  });

  it('rejects a missing or unknown command', () => {
    assert.throws(() => parseCommand([], ['run']), /missing command/);
    assert.throws(() => parseCommand(['nope'], ['run']), /unknown command/);
  });
});

describe('parseArgv', () => {
  const spec = {
    count: { type: 'int', min: 1, max: 1000 },
    arm: { type: 'enum', values: ['baseline', 'checkpoint'], default: 'baseline' },
    samples: { type: 'int', default: 5, min: 1, max: 50 },
    out: { type: 'string', required: true },
    yes: { type: 'boolean', default: false },
    'hub-url': { type: 'string', aliases: ['hub'] },
  };

  it('parses values, defaults and equals syntax', () => {
    const args = parseArgv(['--count', '200', '--out=dir', '--yes', '--hub-url', 'http://127.0.0.1:5400'], spec);
    assert.equal(args.count, 200);
    assert.equal(args.out, 'dir');
    assert.equal(args.yes, true);
    assert.equal(args.arm, 'baseline');
    assert.equal(args.samples, 5);
    assert.equal(args['hub-url'], 'http://127.0.0.1:5400');
  });

  it('supports aliases and negated booleans', () => {
    const aliased = parseArgv(['--out', 'dir', '--hub', 'http://x'], spec);
    assert.equal(aliased['hub-url'], 'http://x');
    const negated = parseArgv(['--out', 'dir', '--no-yes'], spec);
    assert.equal(negated.yes, false);
  });

  it('rejects unknown, duplicate and missing values', () => {
    assert.throws(() => parseArgv(['--out', 'dir', '--wat'], spec), /unknown option/);
    assert.throws(() => parseArgv(['--out', 'dir', '--out', 'x'], spec), /more than once/);
    assert.throws(() => parseArgv(['--out'], spec), /requires a value/);
    assert.throws(() => parseArgv(['--out', 'dir', 'extra'], spec), /positional/);
  });

  it('rejects invalid numbers and enums', () => {
    assert.throws(() => parseArgv(['--out', 'dir', '--count', 'abc'], spec), /number/);
    assert.throws(() => parseArgv(['--out', 'dir', '--count', '1.5'], spec), /integer/);
    assert.throws(() => parseArgv(['--out', 'dir', '--count', '0'], spec), />= 1/);
    assert.throws(() => parseArgv(['--out', 'dir', '--count', '2000'], spec), /<= 1000/);
    assert.throws(() => parseArgv(['--out', 'dir', '--arm', 'other'], spec), /must be one of/);
  });

  it('requires required options', () => {
    assert.throws(() => parseArgv(['--count', '200'], spec), /--out/);
  });

  it('accepts negative numbers for numeric options without a lower bound', () => {
    const args = parseArgv(['--limit', '-1'], { limit: { type: 'int' } });
    assert.equal(args.limit, -1);
  });
});

describe('parseCount', () => {
  it('accepts only 200 and 1000', () => {
    assert.equal(parseCount('200'), 200);
    assert.equal(parseCount(1000), 1000);
    assert.throws(() => parseCount('201'), /200 or 1000/);
    assert.throws(() => parseCount('1e3'), /200 or 1000/);
  });
});

describe('normalizeHubUrl', () => {
  it('accepts loopback and strips trailing slash/query', () => {
    assert.equal(normalizeHubUrl('http://127.0.0.1:5400/'), 'http://127.0.0.1:5400');
    assert.equal(normalizeHubUrl('http://localhost:5400/?x=1'), 'http://localhost:5400');
    assert.equal(normalizeHubUrl('http://[::1]:5400'), 'http://[::1]:5400');
  });

  it('rejects remote hosts unless explicitly allowed', () => {
    assert.throws(() => normalizeHubUrl('https://example.com'), /loopback/);
    assert.equal(normalizeHubUrl('https://example.com', { allowRemote: true }), 'https://example.com');
  });

  it('rejects credentials, non-http schemes and malformed URLs', () => {
    assert.throws(() => normalizeHubUrl('http://user:pass@127.0.0.1:5400'), /credentials/);
    assert.throws(() => normalizeHubUrl('ftp://127.0.0.1'), /http/);
    assert.throws(() => normalizeHubUrl('not a url'), /valid URL/);
  });
});

describe('live-stack safety', () => {
  it('refuses create/cleanup on the checked-in live stack ports', () => {
    for (const port of ['5400', '5401', '5402', '5301']) {
      assert.throws(
        () => assertNotLiveStackUrl(`http://127.0.0.1:${port}`),
        /live stack port/,
      );
    }
    assert.doesNotThrow(() => assertNotLiveStackUrl('http://127.0.0.1:15400'));
    assert.doesNotThrow(() => assertNotLiveStackUrl('http://127.0.0.1:4400'));
  });
});

describe('resource safety helpers', () => {
  it('accepts only clearly prefixed benchmark names', () => {
    assert.equal(assertBenchResourceName('bench-20261124-abc'), 'bench-20261124-abc');
    assert.throws(() => assertBenchResourceName('production-db'), /refusing/);
    assert.throws(() => assertBenchResourceName('bench-'), /refusing/);
    assert.throws(() => assertBenchResourceName('bench-ABC'), /refusing/);
  });

  it('requires explicit --yes', () => {
    assert.doesNotThrow(() => ensureExplicitYes(true, 'delete'));
    assert.throws(() => ensureExplicitYes(false, 'delete'), /without --yes/);
    assert.throws(() => ensureExplicitYes(undefined, 'delete'), /without --yes/);
  });
});
