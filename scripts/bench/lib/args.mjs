/**
 * Strict CLI parsing and validation for the benchmark harness.
 *
 * No third-party argument parser: the harness must keep the dependency
 * surface at Node built-ins only. Unknown options, missing values, duplicate
 * options and out-of-range numbers fail closed before any network or native
 * work starts.
 */

import { BenchError } from './errors.mjs';

const VALUE_TYPES = new Set(['string', 'int', 'number', 'enum']);

/** Return the first positional (command) and the remaining argv. */
export function parseCommand(argv, allowedCommands) {
  if (!Array.isArray(argv)) throw new TypeError('argv must be an array');
  if (argv.length === 0) {
    throw new BenchError('ARG_COMMAND_REQUIRED', `missing command (expected one of: ${allowedCommands.join(', ')})`, {
      exitCode: 3,
    });
  }
  const [command, ...rest] = argv;
  if (!allowedCommands.includes(command)) {
    throw new BenchError(
      'ARG_COMMAND_UNKNOWN',
      `unknown command "${command}" (expected one of: ${allowedCommands.join(', ')})`,
      { exitCode: 3 },
    );
  }
  return { command, argv: rest };
}

/**
 * Parse `--name value` style flags.
 *
 * @param {string[]} argv
 * @param {Record<string, {
 *   type: 'string'|'boolean'|'int'|'number'|'enum',
 *   aliases?: string[],
 *   required?: boolean,
 *   default?: unknown,
 *   values?: string[],
 *   min?: number,
 *   max?: number,
 *   describe?: string,
 * }>} spec
 */
export function parseArgv(argv, spec) {
  if (!Array.isArray(argv)) throw new TypeError('argv must be an array');
  if (spec === null || typeof spec !== 'object') throw new TypeError('spec must be an object');

  const byName = new Map();
  for (const [name, def] of Object.entries(spec)) {
    for (const key of [name, ...(def.aliases ?? [])]) {
      if (byName.has(key)) throw new Error(`duplicate argument name in spec: ${key}`);
      byName.set(key, name);
    }
  }

  const values = {};
  const seen = new Set();
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === '--') {
      const leftovers = argv.slice(i + 1);
      if (leftovers.length > 0) {
        throw new BenchError('ARG_POSITIONAL_UNEXPECTED', `unexpected positional arguments: ${leftovers.join(' ')}`, {
          exitCode: 3,
        });
      }
      break;
    }
    if (!token.startsWith('--')) {
      throw new BenchError('ARG_POSITIONAL_UNEXPECTED', `unexpected positional argument: ${token}`, { exitCode: 3 });
    }

    let rawName = token.slice(2);
    let inlineValue;
    const equals = rawName.indexOf('=');
    if (equals >= 0) {
      inlineValue = rawName.slice(equals + 1);
      rawName = rawName.slice(0, equals);
    }

    let negated = false;
    if (!byName.has(rawName) && rawName.startsWith('no-')) {
      rawName = rawName.slice(3);
      negated = true;
    }

    const canonical = byName.get(rawName);
    if (!canonical) {
      throw new BenchError('ARG_UNKNOWN', `unknown option --${rawName}`, { exitCode: 3 });
    }
    if (seen.has(canonical)) {
      throw new BenchError('ARG_DUPLICATE', `option --${canonical} was provided more than once`, { exitCode: 3 });
    }
    seen.add(canonical);

    const def = spec[canonical];
    if (def.type === 'boolean') {
      if (negated && inlineValue !== undefined) {
        throw new BenchError('ARG_INVALID', `option --${canonical} does not take a value`, { exitCode: 3 });
      }
      values[canonical] = negated ? false : parseBooleanInline(inlineValue, canonical);
      continue;
    }
    if (negated) {
      throw new BenchError('ARG_INVALID', `option --${canonical} cannot be negated`, { exitCode: 3 });
    }

    let raw = inlineValue;
    if (raw === undefined) {
      if (i + 1 >= argv.length) {
        throw new BenchError('ARG_MISSING_VALUE', `option --${canonical} requires a value`, { exitCode: 3 });
      }
      const next = argv[i + 1];
      if (next.startsWith('--') && !looksLikeNegativeNumber(next, def)) {
        throw new BenchError('ARG_MISSING_VALUE', `option --${canonical} requires a value`, { exitCode: 3 });
      }
      raw = next;
      i += 1;
    }

    values[canonical] = coerceValue(raw, canonical, def);
  }

  for (const [name, def] of Object.entries(spec)) {
    if (values[name] === undefined) {
      if (def.default !== undefined) values[name] = def.default;
      else if (def.required) {
        throw new BenchError('ARG_REQUIRED', `missing required option --${name}`, { exitCode: 3 });
      }
    }
  }

  return values;
}

function looksLikeNegativeNumber(token, def) {
  return (def.type === 'int' || def.type === 'number') && /^-\d/.test(token);
}

function parseBooleanInline(raw, name) {
  if (raw === undefined) return true;
  const normalized = raw.trim().toLowerCase();
  if (['true', '1', 'yes', 'on'].includes(normalized)) return true;
  if (['false', '0', 'no', 'off'].includes(normalized)) return false;
  throw new BenchError('ARG_INVALID', `option --${name} expects true/false (got "${raw}")`, { exitCode: 3 });
}

function coerceValue(raw, name, def) {
  if (!VALUE_TYPES.has(def.type)) {
    throw new Error(`unsupported spec type for --${name}: ${def.type}`);
  }
  if (def.type === 'string') {
    const value = String(raw);
    if (value.length === 0) {
      throw new BenchError('ARG_INVALID', `option --${name} must not be empty`, { exitCode: 3 });
    }
    return value;
  }
  if (def.type === 'enum') {
    const value = String(raw);
    if (!(def.values ?? []).includes(value)) {
      throw new BenchError(
        'ARG_INVALID',
        `option --${name} must be one of ${(def.values ?? []).join(', ')} (got "${value}")`,
        { exitCode: 3 },
      );
    }
    return value;
  }
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw new BenchError('ARG_INVALID', `option --${name} expects a number (got "${raw}")`, { exitCode: 3 });
  }
  if (def.type === 'int' && !Number.isInteger(value)) {
    throw new BenchError('ARG_INVALID', `option --${name} expects an integer (got "${raw}")`, { exitCode: 3 });
  }
  if (def.min !== undefined && value < def.min) {
    throw new BenchError('ARG_INVALID', `option --${name} must be >= ${def.min} (got ${value})`, { exitCode: 3 });
  }
  if (def.max !== undefined && value > def.max) {
    throw new BenchError('ARG_INVALID', `option --${name} must be <= ${def.max} (got ${value})`, { exitCode: 3 });
  }
  return value;
}

/** The benchmark is defined for exactly two change-set scales. */
export function parseCount(raw) {
  const text = String(raw).trim();
  const value = /^\d+$/.test(text) ? Number(text) : Number.NaN;
  if (!Number.isInteger(value) || !(value === 200 || value === 1000)) {
    throw new BenchError('ARG_INVALID', `--count must be 200 or 1000 (got "${raw}")`, { exitCode: 3 });
  }
  return value;
}

/** Require a loopback Hub URL unless the caller explicitly opts into remote. */
export function normalizeHubUrl(raw, { allowRemote = false, name = '--hub-url' } = {}) {
  let url;
  try {
    url = new URL(String(raw));
  } catch {
    throw new BenchError('ARG_INVALID', `${name} is not a valid URL: ${raw}`, { exitCode: 3 });
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new BenchError('ARG_INVALID', `${name} must use http or https`, { exitCode: 3 });
  }
  if (url.username || url.password) {
    throw new BenchError('ARG_INVALID', `${name} must not embed credentials`, { exitCode: 3 });
  }
  if (!allowRemote && !isLoopbackHostname(url.hostname)) {
    throw new BenchError(
      'ARG_UNSAFE_REMOTE_HUB',
      `${name} must point at loopback (127.0.0.1/localhost/::1) for create/cleanup; ` +
        'the benchmark must never create or delete data in a live deployment',
      { exitCode: 3 },
    );
  }
  url.search = '';
  url.hash = '';
  return url.toString().replace(/\/+$/, '');
}

export function isLoopbackHostname(hostname) {
  const host = String(hostname).toLowerCase();
  return host === 'localhost' || host === '::1' || host === '[::1]' || /^127(?:\.\d{1,3}){3}$/.test(host);
}

/**
 * Ports used by the checked-in live stack (docker-compose.yml). Create/cleanup
 * must never target these, even on loopback: benchmark resources belong in an
 * isolated project on alternate ports.
 */
export const LIVE_STACK_PORTS = Object.freeze(['5400', '5401', '5402', '5301']);

export function assertNotLiveStackUrl(urlString) {
  const url = new URL(String(urlString));
  if (LIVE_STACK_PORTS.includes(url.port)) {
    throw new BenchError(
      'ARG_UNSAFE_LIVE_STACK',
      `refusing to create/delete benchmark data on live stack port ${url.port}; ` +
        'use the isolated stack (imodelhub 15400) from scripts/bench/isolated-compose.override.yml',
      { exitCode: 3 },
    );
  }
  return urlString;
}

/** Only harness-created, clearly prefixed resources may be deleted. */
export function assertBenchResourceName(name, { kind = 'resource', prefix = 'bench-' } = {}) {
  const value = String(name ?? '');
  if (!new RegExp(`^${escapeRegExp(prefix)}[a-z0-9][a-z0-9-]{0,62}$`).test(value)) {
    throw new BenchError(
      'ARG_UNSAFE_RESOURCE',
      `refusing to touch ${kind} "${value}": name must match ^${prefix}[a-z0-9][a-z0-9-]{0,62}$`,
      { exitCode: 3 },
    );
  }
  return value;
}

export function ensureExplicitYes(value, action) {
  if (value !== true) {
    throw new BenchError('HITL_CONFIRMATION_REQUIRED', `refusing to ${action} without --yes`, { exitCode: 3 });
  }
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function usage(command, spec, { summary } = {}) {
  const lines = [];
  if (summary) lines.push(summary, '');
  lines.push(`Usage: node scripts/bench/${command} [options]`, '', 'Options:');
  for (const [name, def] of Object.entries(spec)) {
    const arg = def.type === 'boolean' ? `--${name}` : `--${name} <${def.type}>`;
    const extras = [];
    if (def.required) extras.push('required');
    if (def.default !== undefined) extras.push(`default: ${JSON.stringify(def.default)}`);
    if (def.values) extras.push(`values: ${def.values.join('|')}`);
    const suffix = extras.length > 0 ? ` (${extras.join('; ')})` : '';
    lines.push(`  ${arg.padEnd(30)} ${def.describe ?? ''}${suffix}`.trimEnd());
  }
  return lines.join('\n');
}
