/**
 * Tests for the MAP registry/page-map CI gate (T1-E).
 *
 * Dependency-free: run with `node --test scripts/test/map-parity.test.mjs`.
 *
 * Covers:
 *   - the live registry/page-map pass the structural gate and print an
 *     explicit UNRECONCILED marker (the catalogue is not reconciled yet);
 *   - `--expect 122` fails while unreconciled and writes an honest report,
 *     rather than being turned into a success;
 *   - broken row schema, broken page-map references and broken count
 *     formulas fail closed;
 *   - an unknown higher registry/page-map schemaVersion is refused (exit 2)
 *     instead of being guessed at.
 *
 * Mutation tests copy the real JSON files into a temp `--root`, mutate that
 * copy, and run the validator against it. The real files are never changed.
 */

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  copyFileSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PARITY_DIR = join(REPO_ROOT, 'docs', 'parity');
const VALIDATOR = join(PARITY_DIR, 'validate-registry.mjs');
const REGISTRY_FILE = 'part-studio-interface-registry.json';
const NEEDS_REVIEW_FILE = 'part-studio-interface-needs-review.json';
const PAGE_MAP_FILE = 'part-studio-interface-page-map.json';

function runValidator(args, options = {}) {
  return spawnSync(process.execPath, [VALIDATOR, ...args], {
    cwd: options.cwd ?? REPO_ROOT,
    encoding: 'utf8',
  });
}

function tempDir(t) {
  const dir = mkdtempSync(join(tmpdir(), 'map-parity-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function fixtureRoot(t) {
  const dir = tempDir(t);
  for (const name of [REGISTRY_FILE, NEEDS_REVIEW_FILE, PAGE_MAP_FILE]) {
    copyFileSync(join(PARITY_DIR, name), join(dir, name));
  }
  return dir;
}

function mutateJson(file, mutate) {
  const value = JSON.parse(readFileSync(file, 'utf8'));
  mutate(value);
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

test('live registry/page-map pass the structural gate and report UNRECONCILED', () => {
  const result = runValidator([]);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /PASS: registry is structurally valid/);
  assert.match(result.stdout, /MAP RECONCILIATION: UNRECONCILED/);
  assert.match(result.stdout, /reconciliation=unreconciled/);
});

test('--expect 122 fails while unreconciled and writes an honest report', (t) => {
  const dir = tempDir(t);
  const reportPath = join(dir, 'map-reconciliation.json');
  const result = runValidator(['--expect', '122', '--report-out', reportPath]);

  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /reconciliation\.status must be "reconciled"/);

  const report = JSON.parse(readFileSync(reportPath, 'utf8'));
  assert.equal(report.kind, 'map-reconciliation-report');
  assert.equal(report.structure.pass, true);
  assert.equal(report.registry.reconciliation, 'UNRECONCILED');
  assert.equal(report.pageMap.reconciliation, 'UNRECONCILED');
  assert.equal(report.targetGate.expect, 122);
  assert.equal(report.targetGate.met, false);
  assert.match(report.targetGate.reason, /UNRECONCILED/);
  assert.deepEqual(report.pageMap.unresolvedChecks, ['declaredPages', 'conceptTopics']);
});

test('broken registry row schema fails closed', (t) => {
  const root = fixtureRoot(t);
  mutateJson(join(root, REGISTRY_FILE), (registry) => {
    registry.interfaces[0].family = 'ZZ';
  });

  const result = runValidator(['--root', root]);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /family "ZZ" is not one of/);
});

test('broken page-map reference fails closed', (t) => {
  const root = fixtureRoot(t);
  mutateJson(join(root, PAGE_MAP_FILE), (pageMap) => {
    const row = pageMap.rows.find((entry) => entry.countedIn122 === true);
    assert.ok(row, 'fixture must contain a counted row');
    row.semanticInterfaceId = 'Sketch/not_a_real_interface';
  });

  const result = runValidator(['--root', root]);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /do not match registry non-X rows/);
});

test('broken count formula fails closed', (t) => {
  const root = fixtureRoot(t);
  mutateJson(join(root, PAGE_MAP_FILE), (pageMap) => {
    pageMap.counts.countedNonX = 121;
  });

  const result = runValidator(['--root', root]);
  assert.equal(result.status, 1, result.stderr);
  assert.match(result.stderr, /counts\.countedNonX 121 != 122/);
});

test('unknown higher registry schemaVersion is refused', (t) => {
  const root = fixtureRoot(t);
  mutateJson(join(root, REGISTRY_FILE), (registry) => {
    registry.schemaVersion = 2;
  });

  const result = runValidator(['--root', root]);
  assert.equal(result.status, 2, result.stderr);
  assert.match(result.stderr, /registry schemaVersion 2 is newer than supported/);
});

test('unknown higher page-map schemaVersion is refused', (t) => {
  const root = fixtureRoot(t);
  mutateJson(join(root, PAGE_MAP_FILE), (pageMap) => {
    pageMap.schemaVersion = 2;
  });

  const result = runValidator(['--root', root]);
  assert.equal(result.status, 2, result.stderr);
  assert.match(result.stderr, /page map schemaVersion 2 is newer than supported/);
});
