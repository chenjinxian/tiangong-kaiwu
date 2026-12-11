#!/usr/bin/env node
/**
 * Generate docs/parity/phase1-parity-matrix.json from the Phase 1 Onshape
 * parity markdown.
 *
 * Usage: node scripts/parity/build-phase1-parity-matrix.mjs
 */
import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildMatrix, JSON_REL } from './lib/phase1-parity-matrix.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const matrix = buildMatrix(root);

writeFileSync(
  resolve(root, JSON_REL),
  `${JSON.stringify(matrix, null, 2)}\n`,
  'utf8',
);

console.log(
  `phase1 parity matrix: ${matrix.counts.total} rows ` +
    `(${Object.entries(matrix.counts.byPrefix)
      .map(([key, value]) => `${key}=${value}`)
      .join(', ')}; ` +
    `phases=${Object.entries(matrix.counts.byPhase)
      .map(([key, value]) => `${key}:${value}`)
      .join(', ')})`,
);
