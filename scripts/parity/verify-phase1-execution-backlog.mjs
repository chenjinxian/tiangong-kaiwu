#!/usr/bin/env node
/**
 * Verify docs/parity/phase1-execution-backlog.json.
 *
 * Checks:
 *   - unique task IDs and required fields
 *   - status/kind enums
 *   - 145/145 matrix rows have one matrix-row and one evidence-row task
 *   - 35 AIRR tasks (all pending-owner; Draft/Pending) and 5 ADR tasks (all draft)
 *   - counts match the task list
 *   - no fake "Approved" state for AIRR/ADR
 *   - blockedBy references exist, no self-reference, no cycles
 *
 * Usage: node scripts/parity/verify-phase1-execution-backlog.mjs
 * Exit code: 0 = clean, 1 = errors.
 */
import { readFileSync, existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const BACKLOG_REL = 'docs/parity/phase1-execution-backlog.json';
const MATRIX_REL = 'docs/parity/phase1-parity-matrix.json';
const COVERAGE_REL = 'docs/parity/airr-coverage.json';

const REQUIRED_FIELDS = [
  'id',
  'kind',
  'title',
  'source',
  'phase',
  'wave',
  'status',
  'blockedBy',
  'gate',
  'ownerType',
  'notes',
];

const EXPECTED_KIND_COUNTS = {
  airr: 35,
  adr: 5,
  enabler: 59,
  'matrix-row': 145,
  'evidence-row': 145,
};

const EXPECTED_MATRIX_ROWS = 145;
const EXPECTED_AIRR = 35;
const EXPECTED_ADR = 5;
const GATE =
  'G0 NO-GO; G1 formal 0/15; G2 not frozen; G3 not started; Stage 1 not started; no release';

function readJson(rel) {
  return JSON.parse(readFileSync(resolve(root, rel), 'utf8'));
}

const errors = [];
function check(condition, message) {
  if (!condition) errors.push(message);
}

const backlog = readJson(BACKLOG_REL);
const matrix = readJson(MATRIX_REL);
const coverage = readJson(COVERAGE_REL);
const tasks = backlog.tasks;
const statusEnum = backlog.statusEnum;
const kindEnum = backlog.kindEnum;

if (!Array.isArray(tasks)) {
  console.error('phase1 execution backlog FAILED: tasks is not an array');
  process.exit(1);
}

// ---------------------------------------------------------------------------
// Shape / enums / uniqueness
// ---------------------------------------------------------------------------

const ids = new Set();
const byId = new Map();
for (const task of tasks) {
  for (const field of REQUIRED_FIELDS) {
    check(field in task, `${task.id ?? '<unknown>'} missing field ${field}`);
  }
  check(typeof task.id === 'string' && task.id.length > 0, 'task id must be a non-empty string');
  check(!ids.has(task.id), `duplicate task id: ${task.id}`);
  ids.add(task.id);
  byId.set(task.id, task);
  check(kindEnum.includes(task.kind), `${task.id} invalid kind ${task.kind}`);
  check(statusEnum.includes(task.status), `${task.id} invalid status ${task.status}`);
  check(task.gate === GATE, `${task.id} gate mismatch`);
  check(Array.isArray(task.blockedBy), `${task.id} blockedBy must be an array`);
  check(
    typeof task.wave === 'string' && /^W[0-7]$/.test(task.wave),
    `${task.id} invalid wave ${task.wave}`,
  );
  check(
    typeof task.source === 'string' && task.source.length > 0,
    `${task.id} missing source`,
  );
  check(
    typeof task.ownerType === 'string' && task.ownerType.length > 0,
    `${task.id} missing ownerType`,
  );
}

// blockedBy references, self-reference, cycles
for (const task of tasks) {
  for (const dependency of task.blockedBy) {
    check(
      byId.has(dependency),
      `${task.id} blockedBy unknown task ${dependency}`,
    );
    check(dependency !== task.id, `${task.id} blockedBy self-reference`);
  }
}
const visitState = new Map();
let cycleFound = false;
function visit(id, stack) {
  if (cycleFound) return;
  const state = visitState.get(id);
  if (state === 'done') return;
  if (state === 'visiting') {
    errors.push(`blockedBy cycle: ${stack.concat(id).join(' -> ')}`);
    cycleFound = true;
    return;
  }
  visitState.set(id, 'visiting');
  for (const dependency of byId.get(id).blockedBy) {
    if (byId.has(dependency)) visit(dependency, stack.concat(id));
  }
  visitState.set(id, 'done');
}
for (const task of tasks) visit(task.id, []);

// ---------------------------------------------------------------------------
// AIRR / ADR honesty
// ---------------------------------------------------------------------------

const airrTasks = tasks.filter((task) => task.kind === 'airr');
const adrTasks = tasks.filter((task) => task.kind === 'adr');
check(
  airrTasks.length === EXPECTED_AIRR,
  `AIRR tasks=${airrTasks.length}, expected ${EXPECTED_AIRR}`,
);
check(adrTasks.length === EXPECTED_ADR, `ADR tasks=${adrTasks.length}, expected ${EXPECTED_ADR}`);

for (const task of airrTasks) {
  check(task.status === 'pending-owner', `${task.id} must stay pending-owner, got ${task.status}`);
  check(
    /Draft\s*\/\s*Pending/.test(task.notes),
    `${task.id} notes must state Draft / Pending Owner`,
  );
  check(
    !/approved|已批准/i.test(task.status),
    `${task.id} has forbidden approval status`,
  );
  check(
    !Object.prototype.hasOwnProperty.call(task, 'approved'),
    `${task.id} must not carry an approved flag`,
  );
  const file = resolve(root, task.source);
  check(existsSync(file), `${task.id} source AIRR file missing: ${task.source}`);
}

for (const task of adrTasks) {
  check(task.status === 'draft', `${task.id} must stay draft, got ${task.status}`);
  check(/DRAFT/.test(task.notes), `${task.id} notes must state DRAFT`);
  check(
    !Object.prototype.hasOwnProperty.call(task, 'approved'),
    `${task.id} must not carry an approved flag`,
  );
  const file = resolve(root, task.source);
  check(existsSync(file), `${task.id} source ADR file missing: ${task.source}`);
}

for (const task of tasks) {
  check(task.status !== 'approved', `${task.id} uses forbidden status approved`);
}
for (const task of [...airrTasks, ...adrTasks]) {
  check(task.status !== 'done', `${task.id} AIRR/ADR must not be done`);
}

// ---------------------------------------------------------------------------
// Matrix / coverage completeness
// ---------------------------------------------------------------------------

check(
  matrix.rows.length === EXPECTED_MATRIX_ROWS,
  `matrix rows=${matrix.rows.length}, expected ${EXPECTED_MATRIX_ROWS}`,
);
check(
  coverage.rows.length === EXPECTED_MATRIX_ROWS,
  `coverage rows=${coverage.rows.length}, expected ${EXPECTED_MATRIX_ROWS}`,
);

const matrixRowTasks = tasks.filter((task) => task.kind === 'matrix-row');
const evidenceRowTasks = tasks.filter((task) => task.kind === 'evidence-row');
check(
  matrixRowTasks.length === EXPECTED_MATRIX_ROWS,
  `matrix-row tasks=${matrixRowTasks.length}, expected ${EXPECTED_MATRIX_ROWS}`,
);
check(
  evidenceRowTasks.length === EXPECTED_MATRIX_ROWS,
  `evidence-row tasks=${evidenceRowTasks.length}, expected ${EXPECTED_MATRIX_ROWS}`,
);

const matrixByRow = new Map();
for (const task of matrixRowTasks) {
  check(typeof task.matrixRowId === 'string', `${task.id} missing matrixRowId`);
  check(!matrixByRow.has(task.matrixRowId), `duplicate matrix-row task for ${task.matrixRowId}`);
  matrixByRow.set(task.matrixRowId, task);
  check(
    Array.isArray(task.airrCoverage) && task.airrCoverage.length > 0,
    `${task.id} missing airrCoverage`,
  );
  for (const airrId of task.airrCoverage ?? []) {
    check(byId.has(airrId), `${task.id} airrCoverage references unknown task ${airrId}`);
    check(byId.get(airrId)?.kind === 'airr', `${task.id} airrCoverage ${airrId} is not an AIRR task`);
  }
  check(
    task.blockedBy.some((dependency) => byId.get(dependency)?.kind === 'evidence-row'),
    `${task.id} must be blocked by its evidence-row task`,
  );
}

const evidenceByRow = new Map();
for (const task of evidenceRowTasks) {
  check(typeof task.matrixRowId === 'string', `${task.id} missing matrixRowId`);
  check(!evidenceByRow.has(task.matrixRowId), `duplicate evidence-row task for ${task.matrixRowId}`);
  evidenceByRow.set(task.matrixRowId, task);
}

const matrixRowIds = new Set();
const coverageByRow = new Map(coverage.rows.map((row) => [row.id, row]));
const airrByFile = new Map(
  airrTasks.map((task) => [basename(task.source).replace(/\.md$/, ''), task.id]),
);
for (const row of matrix.rows) {
  check(!matrixRowIds.has(row.id), `matrix row ${row.id} duplicated`);
  matrixRowIds.add(row.id);
  check(matrixByRow.has(row.id), `matrix row ${row.id} missing matrix-row task`);
  check(evidenceByRow.has(row.id), `matrix row ${row.id} missing evidence-row task`);
  const covered = coverageByRow.get(row.id);
  check(Boolean(covered), `matrix row ${row.id} missing from airr-coverage.json`);
  check(
    Boolean(covered?.covered) && (covered?.airrs?.length ?? 0) > 0,
    `matrix row ${row.id} has no Draft AIRR coverage`,
  );
  const expectedAirrs = (covered?.airrs ?? []).map((file) => airrByFile.get(file));
  for (const airrId of expectedAirrs) {
    check(Boolean(airrId), `row ${row.id} coverage references an unknown AIRR task`);
  }
  const actualAirrs = matrixByRow.get(row.id)?.airrCoverage ?? [];
  check(
    JSON.stringify([...actualAirrs].sort()) ===
      JSON.stringify(expectedAirrs.filter(Boolean).sort()),
    `row ${row.id} airrCoverage mismatch with airr-coverage.json`,
  );
  check(
    matrixByRow.get(row.id)?.id === `P1-MX-${row.id}`,
    `row ${row.id} matrix-row task id mismatch`,
  );
  const evidenceTask = evidenceByRow.get(row.id);
  check(
    evidenceTask?.id === `P1-EV-${row.id}`,
    `row ${row.id} evidence-row task id mismatch`,
  );
  check(
    evidenceTask?.evidenceStatus === row.onshapeEvidence.status,
    `row ${row.id} evidence status mismatch: task=${evidenceTask?.evidenceStatus} matrix=${row.onshapeEvidence.status}`,
  );
  if (row.phase === 'P2') {
    check(
      evidenceTask?.status === 'out-of-scope',
      `row ${row.id} P2 evidence task must be out-of-scope`,
    );
    check(
      matrixByRow.get(row.id)?.status === 'out-of-scope',
      `row ${row.id} P2 matrix task must be out-of-scope`,
    );
  }
}

for (const rowId of matrixByRow.keys()) {
  check(matrixRowIds.has(rowId), `matrix-row task references unknown row ${rowId}`);
}
for (const rowId of evidenceByRow.keys()) {
  check(matrixRowIds.has(rowId), `evidence-row task references unknown row ${rowId}`);
}

// ---------------------------------------------------------------------------
// Counts consistency
// ---------------------------------------------------------------------------

function countBy(items, selector) {
  const counts = {};
  for (const item of items) {
    const key = selector(item);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

function sameCounts(actual, expected, label) {
  const actualKeys = Object.keys(actual ?? {}).sort();
  const expectedKeys = Object.keys(expected ?? {}).sort();
  check(
    JSON.stringify(actualKeys) === JSON.stringify(expectedKeys),
    `${label} keys mismatch: actual=${actualKeys.join(',')} expected=${expectedKeys.join(',')}`,
  );
  for (const key of expectedKeys) {
    check(actual?.[key] === expected[key], `${label}.${key}=${actual?.[key]}, expected ${expected[key]}`);
  }
}

const byKind = countBy(tasks, (task) => task.kind);
const byStatus = countBy(tasks, (task) => task.status);
const byWave = countBy(tasks, (task) => task.wave);
const byPhase = countBy(tasks, (task) => task.phase);

check(backlog.counts?.total === tasks.length, `counts.total=${backlog.counts?.total}, expected ${tasks.length}`);
sameCounts(backlog.counts?.byKind, byKind, 'counts.byKind');
sameCounts(backlog.counts?.byStatus, byStatus, 'counts.byStatus');
sameCounts(backlog.counts?.byWave, byWave, 'counts.byWave');
sameCounts(backlog.counts?.byPhase, byPhase, 'counts.byPhase');

for (const [kind, expected] of Object.entries(EXPECTED_KIND_COUNTS)) {
  check(byKind[kind] === expected, `kind ${kind}=${byKind[kind]}, expected ${expected}`);
}

check(backlog.counts?.airr === EXPECTED_AIRR, `counts.airr=${backlog.counts?.airr}`);
check(backlog.counts?.adr === EXPECTED_ADR, `counts.adr=${backlog.counts?.adr}`);
check(
  backlog.counts?.matrixRows?.matrixRowTasks === EXPECTED_MATRIX_ROWS,
  `counts.matrixRows.matrixRowTasks=${backlog.counts?.matrixRows?.matrixRowTasks}`,
);
check(
  backlog.counts?.matrixRows?.evidenceRowTasks === EXPECTED_MATRIX_ROWS,
  `counts.matrixRows.evidenceRowTasks=${backlog.counts?.matrixRows?.evidenceRowTasks}`,
);
check(
  backlog.counts?.matrixRows?.covered === EXPECTED_MATRIX_ROWS,
  `counts.matrixRows.covered=${backlog.counts?.matrixRows?.covered}`,
);

// Evidence status distribution must match the matrix.
sameCounts(
  backlog.counts?.evidenceStatus,
  countBy(matrix.rows, (row) => row.onshapeEvidence.status),
  'counts.evidenceStatus',
);

// No fabricated approval markers anywhere in AIRR/ADR tasks.
for (const task of [...airrTasks, ...adrTasks]) {
  check(
    !/\bapproved\b/i.test(JSON.stringify({ status: task.status, title: task.title })),
    `${task.id} carries approval wording in status/title`,
  );
}

// ---------------------------------------------------------------------------
// Report
// ---------------------------------------------------------------------------

if (errors.length > 0) {
  console.error(`phase1 execution backlog FAILED (${errors.length} error(s)):`);
  for (const error of errors) console.error(`  - ${error}`);
  process.exit(1);
}

console.log(
  `phase1 execution backlog OK (${tasks.length} tasks; ` +
    `airr=${EXPECTED_AIRR}, adr=${EXPECTED_ADR}, ` +
    `matrix-row=${EXPECTED_MATRIX_ROWS}/${EXPECTED_MATRIX_ROWS}, ` +
    `evidence-row=${EXPECTED_MATRIX_ROWS}/${EXPECTED_MATRIX_ROWS}; ` +
    `states=${Object.entries(byStatus)
      .map(([key, value]) => `${key}:${value}`)
      .join(', ')})`,
);
