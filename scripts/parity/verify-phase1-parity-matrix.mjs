#!/usr/bin/env node
/**
 * Verify docs/parity/phase1-parity-matrix.json is fresh and structurally valid.
 *
 * Usage: node scripts/parity/verify-phase1-parity-matrix.mjs
 * Exit code: 0 = clean, 1 = errors.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildMatrix,
  JSON_REL,
  validateMatrix,
} from './lib/phase1-parity-matrix.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const matrix = JSON.parse(readFileSync(resolve(root, JSON_REL), 'utf8'));
const expected = buildMatrix(root);
const errors = validateMatrix(matrix, root);

if (JSON.stringify(matrix) !== JSON.stringify(expected)) {
  errors.push(`JSON is stale; run node scripts/parity/build-phase1-parity-matrix.mjs`);
}

if (errors.length > 0) {
  console.error(`phase1 parity matrix FAILED (${errors.length} error(s)):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(
  `phase1 parity matrix OK (${matrix.counts.total} rows: ` +
    Object.entries(matrix.counts.byPrefix)
      .map(([key, value]) => `${key}=${value}`)
      .join(', ') +
    ')',
);
