/**
 * N10/D27 local/LAN solver capacity profile deployment wiring tests.
 *
 *   node --test scripts/test/solver-profile-wiring.test.mjs
 *
 * Static checks only: they never start Docker, read secrets, or touch the
 * network. They pin the public deployment contract:
 *   - generate-env selects local-lan by default while preserving an explicit
 *     operator value (single-user);
 *   - the container profile passes the value through and fails closed when it
 *     is missing/empty;
 *   - start-ms-host validates and exports the value to the host MS;
 *   - missing/empty/unknown values are rejected by the deployment checker;
 *   - the docs state that this profile does not grant tenant identity.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  parseSolverProfile,
  readSolverProfileFromEnvText,
  SolverProfileError,
  SOLVER_PROFILE_VALUES,
} from '../check-solver-profile.mjs';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const COMPOSE = 'docker-compose.yml';
const GENERATE_ENV = 'scripts/generate-env.ps1';
const START_MS_HOST = 'scripts/start-ms-host.ps1';
const ENV_EXAMPLE = '.env.example';
const CI = '.github/workflows/ci.yml';
const CONTAINER_DOC = 'docs/operations/LINUX-MS-CONTAINER.md';

function read(rel) {
  return readFileSync(join(REPO_ROOT, rel), 'utf8');
}

function serviceBlock(compose, name, nextName) {
  const start = compose.indexOf(`  ${name}:`);
  const end = compose.indexOf(`  ${nextName}:`, start + 1);
  assert.ok(start >= 0, `service ${name} missing from compose`);
  assert.ok(end > start, `service ${name} block is not terminated by ${nextName}`);
  return compose.slice(start, end);
}

test('deployment checker accepts only single-user/local-lan', () => {
  assert.deepEqual([...SOLVER_PROFILE_VALUES], ['single-user', 'local-lan']);

  for (const value of SOLVER_PROFILE_VALUES)
    assert.equal(parseSolverProfile(`  ${value}  `), value);

  for (const raw of [undefined, null, '', '   ', 'unknown-profile', 'LOCAL-LAN', 'cloud'])
    assert.throws(() => parseSolverProfile(raw), SolverProfileError, String(raw));
});

test('.env parser fails closed on missing/empty/unknown profile', () => {
  const base = '# local stack\nPORT=5401\n';

  assert.throws(() => readSolverProfileFromEnvText(base), SolverProfileError);
  assert.throws(
    () => readSolverProfileFromEnvText(`${base}LUBAN_SOLVER_PROFILE=\n`),
    SolverProfileError,
  );
  assert.throws(
    () => readSolverProfileFromEnvText(`${base}LUBAN_SOLVER_PROFILE=unknown-profile\n`),
    SolverProfileError,
  );

  assert.equal(
    readSolverProfileFromEnvText(`${base}LUBAN_SOLVER_PROFILE=local-lan\n`),
    'local-lan',
  );
  assert.equal(
    readSolverProfileFromEnvText('# LUBAN_SOLVER_PROFILE=ignored\nLUBAN_SOLVER_PROFILE="single-user"\n'),
    'single-user',
  );
  assert.equal(
    readSolverProfileFromEnvText('LUBAN_SOLVER_PROFILE=local-lan\nLUBAN_SOLVER_PROFILE=single-user\n'),
    'single-user',
  );
});

test('compose container profile selects local-lan without masking empty/unknown values', () => {
  const compose = read(COMPOSE);
  const modelingServer = serviceBlock(compose, 'modeling-server', 'web');

  // Single-dash default: unset -> local-lan, while an explicitly supplied empty
  // or unknown value is passed through unchanged for the MS fail-closed check.
  assert.match(
    modelingServer,
    /LUBAN_SOLVER_PROFILE:\s*"\$\{LUBAN_SOLVER_PROFILE-local-lan\}"/,
  );
  // `:-` would silently turn an explicit empty value into local-lan.
  assert.doesNotMatch(
    modelingServer,
    /LUBAN_SOLVER_PROFILE:\s*"?\$\{LUBAN_SOLVER_PROFILE:-/,
  );
  assert.doesNotMatch(
    compose,
    /LUBAN_SOLVER_PROFILE:\s*(?:prod|production|cloud)\b/i,
  );
  assert.match(modelingServer, /不授予租户身份|tenantId/);
});

test('generate-env defaults to local-lan and preserves an explicit operator value', () => {
  const script = read(GENERATE_ENV);

  assert.match(script, /'LUBAN_SOLVER_PROFILE'\s*=\s*'local-lan'/);
  assert.match(script, /single-user/);
  assert.match(script, /-cnotcontains \$solverProfile/);
  assert.match(script, /空串\/未知值 fail-closed/);

  // Existing .env keys are merged into $envMap first; validation runs after the
  // merge (so `single-user` survives) and before the file is written.
  const mergeAt = script.indexOf('$envMap[$Matches[1]] = $Matches[2]');
  const validateAt = script.indexOf("$envMap['LUBAN_SOLVER_PROFILE'] = $solverProfile");
  assert.ok(mergeAt > 0, 'generate-env merge loop missing');
  assert.ok(validateAt > mergeAt, 'profile validation must run after the .env merge');
});

test('start-ms-host validates and exports the profile for the host MS', () => {
  const script = read(START_MS_HOST);

  assert.match(script, /LUBAN_SOLVER_PROFILE/);
  assert.match(script, /\$env:LUBAN_SOLVER_PROFILE\s*=\s*\$SolverProfile/);
  assert.match(script, /-cnotcontains \$SolverProfile/);
  assert.match(script, /缺少 LUBAN_SOLVER_PROFILE/);
  assert.match(script, /只接受 single-user\|local-lan/);
  // The MS itself walks up to the repo-root .env; the launcher must not rely
  // solely on that implicit discovery.
  assert.match(script, /process\.loadEnvFile|loadEnvFile/);
});

test('.env.example documents explicit selection and the tenant boundary', () => {
  const example = read(ENV_EXAMPLE);

  assert.match(example, /LUBAN_SOLVER_PROFILE=local-lan/);
  assert.match(example, /single-user/);
  assert.match(example, /不授予[^\n]*租户身份/);
  assert.match(example, /Hub 签发\/校验/);
  assert.match(example, /allowlisted/);
});

test('container operations doc records the profile wiring and tenant boundary', () => {
  const doc = read(CONTAINER_DOC);

  assert.match(doc, /LUBAN_SOLVER_PROFILE=local-lan/);
  assert.match(doc, /compose `modeling-server\.environment`/);
  assert.match(doc, /不授予[\s\S]{0,20}租户[\s\S]{0,10}身份/);
  assert.match(doc, /allowlisted/);
});

test('CI renders and asserts the local profile, override, and fail-closed cases', () => {
  const ci = read(CI);

  assert.match(ci, /LUBAN_SOLVER_PROFILE=local-lan/);
  assert.match(ci, /LUBAN_SOLVER_PROFILE: local-lan/);
  assert.match(ci, /check-solver-profile\.mjs/);
  assert.match(ci, /LUBAN_SOLVER_PROFILE=single-user docker compose/);
  assert.match(ci, /LUBAN_SOLVER_PROFILE= docker compose[\s\S]{0,80}config/);
  assert.match(ci, /node --test scripts\/test\/solver-profile-wiring\.test\.mjs/);
});
