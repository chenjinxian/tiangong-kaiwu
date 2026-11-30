/**
 * Release storage wiring tests.
 *
 *   node --test scripts/test/release-storage.test.mjs
 *
 * Static checks only: they never start Docker or read secrets. The goal is to
 * prevent the release profile from falling back to the image-baked dev .env
 * (azure + localhost:10000 + FILE_DRIVER=local with no durable volume) and to
 * keep the webhook-agent forward queue across container re-creation.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = fileURLToPath(new URL('../../', import.meta.url));
const RELEASE_COMPOSE = 'docker-compose.release.yml';
const DEV_COMPOSE = 'docker-compose.yml';
const RELEASE_PROFILE = 'deploy/release/release-profile.json';

function read(rel) {
  return readFileSync(join(REPO_ROOT, rel), 'utf8');
}

function serviceBlock(compose, name, nextName) {
  const start = compose.indexOf(`  ${name}:`);
  const end = compose.indexOf(`  ${nextName}:`, start + 1);
  assert.ok(start >= 0, `service ${name} missing from release compose`);
  assert.ok(end > start, `service ${name} block is not terminated by ${nextName}`);
  return compose.slice(start, end);
}

test('release Hub pins storage driver, base URL and file driver explicitly', () => {
  const compose = read(RELEASE_COMPOSE);
  const hub = serviceBlock(compose, 'imodelhub', 'webhook-agent');

  assert.match(hub, /BLOB_DRIVER:\s*"\$\{RELEASE_BLOB_DRIVER:\?/);
  assert.match(hub, /STORAGE_BASE_URL:\s*"\$\{RELEASE_STORAGE_BASE_URL:\?/);
  assert.match(hub, /FILE_DRIVER:\s*"\$\{RELEASE_FILE_DRIVER:\?/);
});

test('release profile declares the storage inputs', () => {
  const profile = JSON.parse(read(RELEASE_PROFILE));
  const required = new Set(profile.requiredInputs);

  for (const name of [
    'RELEASE_BLOB_DRIVER',
    'RELEASE_STORAGE_BASE_URL',
    'RELEASE_FILE_DRIVER',
  ]) {
    assert.equal(required.has(name), true, `${name} missing from requiredInputs`);
  }
});

test('release Hub mounts durable local-file storage', () => {
  const compose = read(RELEASE_COMPOSE);
  const hub = serviceBlock(compose, 'imodelhub', 'webhook-agent');

  assert.match(hub, /hub-files:\/usr\/src\/app\/files/);
  assert.match(compose, /^  hub-files:$/m);
});

test('release webhook-agent persists its forward queue', () => {
  const compose = read(RELEASE_COMPOSE);
  const wa = serviceBlock(compose, 'webhook-agent', 'bff');

  assert.match(wa, /wa-data:\/build\/luban-backend\/webhook-agent\/data/);
  assert.match(compose, /^  wa-data:$/m);
});

test('dev stack pins the Azurite posture and explicit dev waiver', () => {
  const compose = read(DEV_COMPOSE);

  assert.match(compose, /BLOB_DRIVER:\s*azure/);
  assert.match(compose, /FILE_DRIVER:\s*local/);
  assert.match(
    compose,
    /STORAGE_BASE_URL:\s*http:\/\/azurite:10000\/devstoreaccount1/,
  );
  assert.match(compose, /ALLOW_DEV_STORAGE_IN_PRODUCTION:\s*"true"/);
  assert.match(compose, /hub-files:\/usr\/src\/app\/files/);
  assert.match(compose, /wa-data:\/build\/luban-backend\/webhook-agent\/data/);
});
