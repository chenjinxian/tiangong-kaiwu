#!/usr/bin/env node
/**
 * Verify Onshape live-evidence state in docs/parity/phase1-parity-matrix.json.
 *
 * This does NOT validate that evidence was actually captured; it validates
 * that the public matrix is internally consistent and contains no private
 * paths/credentials. Raw evidence stays in the private channel.
 *
 * Usage: node scripts/parity/verify-onshape-evidence.mjs
 * Exit code: 0 = clean, 1 = errors.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const matrixPath = resolve(root, 'docs/parity/phase1-parity-matrix.json');
const matrix = JSON.parse(readFileSync(matrixPath, 'utf8'));

const STATUSES = new Set([
  'not-collected',
  'captured',
  'reviewed',
  'accepted',
  'blocked-evidence',
  'superseded',
]);
const COLLECTED = new Set(['captured', 'reviewed', 'accepted', 'superseded']);
const OS_TYPES = new Set(['OS-UI', 'OS-DEF', 'OS-BEH', 'OS-ERR', 'OS-GEO', 'OS-PERF']);
const ACCEPTANCE = new Set(['not-started', 'in-progress', 'blocked', 'passed']);
const PRIVATE_PATTERNS = [
  /[A-Za-z]:[\\/]/,
  /(^|[\\/])Users[\\/]/i,
  /(^|[\\/])home[\\/]/i,
  /https?:\/\//i,
  /\b(token|secret|password|apikey|api_key)\b/i,
  /@[^.\s]+\./,
];

const errors = [];
const pointers = new Map();
const counts = new Map();

for (const row of matrix.rows) {
  const ev = row.onshapeEvidence ?? {};
  const status = ev.status;
  counts.set(status, (counts.get(status) ?? 0) + 1);

  if (!STATUSES.has(status)) {
    errors.push(`${row.id}: invalid evidence status ${String(status)}`);
    continue;
  }
  if (!ACCEPTANCE.has(row.acceptanceStatus)) {
    errors.push(`${row.id}: invalid acceptanceStatus ${String(row.acceptanceStatus)}`);
  }

  const expectedPointer = new RegExp(`^OS-LIVE-${row.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-\\d{2}$`);
  const pointer = ev.pointer;
  const types = Array.isArray(ev.types) ? ev.types : [];

  if (COLLECTED.has(status)) {
    if (typeof pointer !== 'string' || !expectedPointer.test(pointer)) {
      errors.push(`${row.id}: ${status} requires pointer OS-LIVE-${row.id}-NN`);
    }
    if (types.length === 0) {
      errors.push(`${row.id}: ${status} requires at least one OS-* evidence type`);
    }
  } else if (pointer != null) {
    errors.push(`${row.id}: ${status} must not carry a pointer`);
  }

  if (types.some((type) => !OS_TYPES.has(type))) {
    errors.push(`${row.id}: evidence types must be OS-* (found ${types.join(', ')})`);
  }
  if (new Set(types).size !== types.length) {
    errors.push(`${row.id}: duplicate evidence types`);
  }
  if (status === 'not-collected' && types.length > 0) {
    errors.push(`${row.id}: not-collected must not carry evidence types`);
  }
  if (status === 'blocked-evidence') {
    if (typeof ev.blockedReason !== 'string' || ev.blockedReason.trim() === '') {
      errors.push(`${row.id}: blocked-evidence requires blockedReason`);
    }
  }
  if (status === 'superseded') {
    if (typeof ev.supersededBy !== 'string' || ev.supersededBy.trim() === '') {
      errors.push(`${row.id}: superseded requires supersededBy`);
    }
  }
  if (row.acceptanceStatus === 'passed' && status !== 'accepted') {
    errors.push(`${row.id}: acceptanceStatus=passed requires accepted evidence`);
  }
  if (typeof pointer === 'string') {
    if (pointers.has(pointer)) {
      errors.push(`${row.id}: duplicate evidence pointer ${pointer} (also ${pointers.get(pointer)})`);
    } else {
      pointers.set(pointer, row.id);
    }
    for (const pattern of PRIVATE_PATTERNS) {
      if (pattern.test(pointer)) {
        errors.push(`${row.id}: pointer must not contain private paths/credentials`);
        break;
      }
    }
  }
  for (const field of ['blockedReason', 'supersededBy']) {
    if (typeof ev[field] !== 'string') continue;
    for (const pattern of PRIVATE_PATTERNS) {
      if (pattern.test(ev[field])) {
        errors.push(`${row.id}: ${field} must not contain private paths/credentials`);
        break;
      }
    }
  }
}

if (errors.length > 0) {
  console.error(`onshape evidence FAILED (${errors.length} error(s)):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(
  `onshape evidence OK (${matrix.counts.total} rows; ` +
    [...counts.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([status, count]) => `${status}=${count}`)
      .join(', ') +
    ')',
);
