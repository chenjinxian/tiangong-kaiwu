#!/usr/bin/env node
/**
 * Deployment-level validator for the N10/D27 local/LAN solver capacity profile.
 *
 *   node scripts/check-solver-profile.mjs --value local-lan
 *   node scripts/check-solver-profile.mjs --env-file .env
 *   LUBAN_SOLVER_PROFILE=single-user node scripts/check-solver-profile.mjs
 *
 * The modeling-server already fail-closes on an empty/unknown profile and keeps
 * its existing gate/cloud defaults when the variable is unset. Local/LAN
 * deployments must select a profile explicitly, so this checker treats a
 * missing variable as an error too. It is intentionally independent from the
 * private backend code: it only pins the public deployment contract.
 *
 * Exit codes: 0 = valid; 1 = missing/invalid; 2 = usage error.
 * It never prints unrelated environment values or file contents.
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const SOLVER_PROFILE_ENV = 'LUBAN_SOLVER_PROFILE';
export const SOLVER_PROFILE_VALUES = Object.freeze(['single-user', 'local-lan']);

const REASONS = Object.freeze({
  missing: `${SOLVER_PROFILE_ENV} is missing; local/LAN deployments must select it explicitly`,
  empty: `${SOLVER_PROFILE_ENV} is empty; expected one of ${SOLVER_PROFILE_VALUES.join('|')}`,
  invalid: `${SOLVER_PROFILE_ENV} is invalid; expected one of ${SOLVER_PROFILE_VALUES.join('|')}`,
});

export class SolverProfileError extends Error {
  constructor(code) {
    super(REASONS[code] ?? REASONS.invalid);
    this.name = 'SolverProfileError';
    this.code = code;
  }
}

/**
 * Validate a raw profile value using the same selection rules as the
 * modeling-server: trim surrounding whitespace, require an exact, case-sensitive
 * name, and fail closed on missing/empty/unknown values. The value is never
 * echoed back in the error message.
 */
export function parseSolverProfile(raw) {
  if (raw === undefined || raw === null)
    throw new SolverProfileError('missing');
  if (typeof raw !== 'string')
    throw new SolverProfileError('invalid');
  const value = raw.trim();
  if (value.length === 0)
    throw new SolverProfileError('empty');
  if (!SOLVER_PROFILE_VALUES.includes(value))
    throw new SolverProfileError('invalid');
  return value;
}

/**
 * Read LUBAN_SOLVER_PROFILE from a .env-style text. Later assignments win, as
 * with dotenv; surrounding single/double quotes are stripped and comments are
 * ignored. Returns the validated value or throws SolverProfileError.
 */
export function readSolverProfileFromEnvText(text) {
  if (typeof text !== 'string')
    throw new SolverProfileError('invalid');
  let raw;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*#/.test(line))
      continue;
    const match = /^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=(.*)$/.exec(line);
    if (!match || match[1] !== SOLVER_PROFILE_ENV)
      continue;
    let value = match[2].trim();
    if (value.length >= 2) {
      const quote = value[0];
      if ((quote === '"' || quote === "'") && value[value.length - 1] === quote)
        value = value.slice(1, -1).trim();
    }
    raw = value;
  }
  return parseSolverProfile(raw);
}

function usage() {
  return [
    'Usage:',
    '  node scripts/check-solver-profile.mjs --value <single-user|local-lan>',
    '  node scripts/check-solver-profile.mjs --env-file <path>',
    `  ${SOLVER_PROFILE_ENV}=<value> node scripts/check-solver-profile.mjs`,
  ].join('\n');
}

export function main(argv) {
  let value;
  let envFile;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--help' || arg === '-h') {
      console.log(usage());
      return 0;
    }
    if (arg === '--value' || arg === '--env-file') {
      const next = argv[index + 1];
      if (next === undefined) {
        console.error(`${arg} requires a value\n${usage()}`);
        return 2;
      }
      if (arg === '--value')
        value = next;
      else
        envFile = next;
      index += 1;
      continue;
    }
    console.error(`unknown argument: ${arg}\n${usage()}`);
    return 2;
  }

  try {
    let resolved;
    if (value !== undefined)
      resolved = parseSolverProfile(value);
    else if (envFile !== undefined)
      resolved = readSolverProfileFromEnvText(readFileSync(resolve(envFile), 'utf8'));
    else
      resolved = parseSolverProfile(process.env[SOLVER_PROFILE_ENV]);
    console.log(`${SOLVER_PROFILE_ENV}=${resolved} (local/LAN capacity profile; tenant identity is separate)`);
    return 0;
  } catch (error) {
    if (error instanceof SolverProfileError) {
      console.error(error.message);
      return 1;
    }
    console.error(error instanceof Error ? error.message : String(error));
    return 1;
  }
}

if (
  process.argv[1] !== undefined &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href
)
  process.exitCode = main(process.argv.slice(2));
