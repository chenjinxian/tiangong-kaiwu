#!/usr/bin/env node
/**
 * Build the Phase 1 execution backlog (JSON + Markdown) from:
 *   - docs/parity/phase1-parity-matrix.json (145 rows)
 *   - docs/parity/airr-coverage.json (row -> Draft AIRR coverage)
 *   - scripts/parity/lib/phase1-execution-tasks.mjs (static catalog)
 *
 * Planning only. This script does not approve AIRR/ADR, does not authorize
 * implementation, and does not change any Gate/Stage/release status.
 *
 * Usage: node scripts/parity/build-phase1-execution-backlog.mjs
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ADR_TASKS,
  AIRR_TASKS,
  CARRY_OVER_TASKS,
  ENABLER_TASKS,
  EXPECTED_COUNTS,
  FEATURE_FAMILY_TASKS,
  GATE,
  KIND_ENUM,
  KERNEL_LICENSE_TASKS,
  RELEASE_TASKS,
  STATIC_TASKS,
  STATUS_ENUM,
  TEST_TASKS,
  evidenceRowTask,
  matrixRowTask,
} from './lib/phase1-execution-tasks.mjs';

const root = fileURLToPath(new URL('../..', import.meta.url));
const MATRIX_REL = 'docs/parity/phase1-parity-matrix.json';
const COVERAGE_REL = 'docs/parity/airr-coverage.json';
const JSON_REL = 'docs/parity/phase1-execution-backlog.json';
const MD_REL = 'docs/parity/PHASE-1-EXECUTION-BACKLOG-2026-12-08.md';

const matrix = readJson(MATRIX_REL);
const coverage = readJson(COVERAGE_REL);

function readJson(rel) {
  return JSON.parse(readFileSync(resolve(root, rel), 'utf8'));
}

function fail(message) {
  console.error(`phase1 execution backlog FAILED: ${message}`);
  process.exit(1);
}

function airrKey(source) {
  return basename(source).replace(/\.md$/, '');
}

// ---------------------------------------------------------------------------
// Validate inputs and static catalog
// ---------------------------------------------------------------------------

if (matrix.rows.length !== EXPECTED_COUNTS.matrixRow) {
  fail(`matrix rows=${matrix.rows.length}, expected ${EXPECTED_COUNTS.matrixRow}`);
}
if (coverage.rows.length !== EXPECTED_COUNTS.matrixRow) {
  fail(`coverage rows=${coverage.rows.length}, expected ${EXPECTED_COUNTS.matrixRow}`);
}
if (AIRR_TASKS.length !== EXPECTED_COUNTS.airr) {
  fail(`AIRR tasks=${AIRR_TASKS.length}, expected ${EXPECTED_COUNTS.airr}`);
}
if (ADR_TASKS.length !== EXPECTED_COUNTS.adr) {
  fail(`ADR tasks=${ADR_TASKS.length}, expected ${EXPECTED_COUNTS.adr}`);
}
if (ENABLER_TASKS.length + FEATURE_FAMILY_TASKS.length !== EXPECTED_COUNTS.enabler) {
  fail(
    `enabler tasks=${ENABLER_TASKS.length + FEATURE_FAMILY_TASKS.length}, ` +
      `expected ${EXPECTED_COUNTS.enabler}`,
  );
}
for (const airr of AIRR_TASKS) {
  const file = resolve(root, airr.source);
  if (!existsSync(file)) fail(`missing AIRR file: ${airr.source}`);
  if (airr.status !== 'pending-owner') {
    fail(`${airr.id} must stay pending-owner (Draft/Pending), got ${airr.status}`);
  }
}
for (const adr of ADR_TASKS) {
  const file = resolve(root, adr.source);
  if (!existsSync(file)) fail(`missing ADR file: ${adr.source}`);
  if (adr.status !== 'draft') {
    fail(`${adr.id} must stay draft, got ${adr.status}`);
  }
}

const airrTaskByFile = new Map();
for (const airr of AIRR_TASKS) {
  const key = airrKey(airr.source);
  if (airrTaskByFile.has(key)) fail(`duplicate AIRR file key: ${key}`);
  airrTaskByFile.set(key, airr.id);
}

const coverageByRow = new Map();
for (const row of coverage.rows) {
  coverageByRow.set(row.id, row);
  for (const airr of row.airrs) {
    if (!airrTaskByFile.has(airr)) {
      fail(`coverage references unknown AIRR ${airr} for row ${row.id}`);
    }
  }
}

// ---------------------------------------------------------------------------
// Row-level planning metadata
// ---------------------------------------------------------------------------

const EXTRA_ROW_BLOCKERS = Object.freeze({
  'SK-C13': ['P1-ADR-CONIC-SLOT-SCHEMA'],
  'SK-C20': ['P1-ADR-TEXT-GLYPH-PROVIDER', 'P1-KL-FONT-GLYPH'],
  'SK-C21': ['P1-ADR-CONIC-SLOT-SCHEMA'],
  'SK-E08': ['P1-ADR-SKETCH-EDIT-RELATIONS'],
  'SK-E09': ['P1-ADR-SKETCH-EDIT-RELATIONS'],
  'SK-K14': ['P1-ADR-CONTINUITY-CAPABILITY-GATE'],
  'SK-K15': ['P1-ADR-CONTINUITY-CAPABILITY-GATE'],
  'SK-K17': ['P1-ADR-INTERSECTION-QUADRANT-CONSTRAINTS'],
  'F-2-05': ['P1-KL-THICKEN'],
  'F-2-06': ['P1-KL-ENCLOSE'],
  'F-3-02': ['P1-KL-FACE-BLEND'],
  'F-3-05': ['P1-KL-BODY-DRAFT'],
  'F-4-01': ['P1-KL-RIB'],
  'F-4-03': ['P1-KL-HOLE-STANDARDS'],
  'F-4-04': ['P1-KL-EXTERNAL-THREAD'],
  'F-5-03': ['P1-KL-CURVE-PATTERN'],
  'F-6-01': ['P1-KL-SURFACES-CURVES'],
  'F-6-02': ['P1-KL-SURFACES-CURVES'],
  'F-6-03': ['P1-KL-DECAL-DISPLAY'],
  'F-7-02': ['P1-KL-DELETE-FACE'],
  'F-7-04': ['P1-KL-REPLACE-MODIFY-FACE'],
  'F-7-05': ['P1-KL-REPLACE-MODIFY-FACE'],
  'F-8-02': ['P1-KL-SURFACES-CURVES'],
  'F-10-01': ['P1-KL-SURFACES-CURVES'],
  'F-10-02': ['P1-KL-SURFACES-CURVES'],
  'F-11-01': ['P1-KL-SHEETMETAL-FRAMES'],
  'F-11-02': ['P1-KL-SHEETMETAL-FRAMES'],
  'F-11-03': ['P1-KL-SHEETMETAL-FRAMES'],
  'F-12-01': ['P1-KL-MBD-STEP'],
});

const LICENSE_ROWS = new Set(['F-2-05', 'F-4-03', 'F-12-01', 'SK-C20']);
const KERNEL_ROWS = new Set([
  'F-2-06',
  'F-3-02',
  'F-3-05',
  'F-4-01',
  'F-4-04',
  'F-5-03',
  'F-7-02',
  'F-7-04',
  'F-7-05',
  'F-10-01',
  'F-10-02',
  'F-11-01',
  'F-11-02',
  'F-11-03',
]);

function implementationWave(row) {
  if (row.phase === 'P1B' || row.phase === 'P2') return 'W7';
  if (row.id.startsWith('SK-C')) return 'W2';
  if (
    row.id.startsWith('SK-E') ||
    row.id.startsWith('SK-K') ||
    row.id.startsWith('SK-D')
  ) {
    return 'W3';
  }
  if (row.id.startsWith('SK-G')) return 'W4';
  if (row.id === 'F-1') return 'W5';
  if (
    row.id.startsWith('F-2') ||
    row.id.startsWith('F-3') ||
    row.id.startsWith('F-4') ||
    row.id.startsWith('F-5') ||
    row.id.startsWith('F-7') ||
    row.id.startsWith('F-8') ||
    row.id === 'F-9-02'
  ) {
    return 'W5';
  }
  if (
    row.id.startsWith('F-13') ||
    row.id.startsWith('F-14') ||
    row.id.startsWith('F-15')
  ) {
    return 'W6';
  }
  if (row.id.startsWith('FT-')) return row.id === 'FT-10' ? 'W7' : 'W6';
  if (row.id.startsWith('UI-')) return row.id === 'UI-08' ? 'W7' : 'W6';
  return 'W6';
}

function implementationStatus(row) {
  if (row.phase === 'P2') return 'out-of-scope';
  if (LICENSE_ROWS.has(row.id)) return 'blocked-license';
  if (KERNEL_ROWS.has(row.id)) return 'blocked-kernel';
  return 'blocked';
}

function implementationNote(row) {
  if (row.phase === 'P2') {
    return 'P2/out-of-scope（Batch 0 D-R9）；不实现、不占位；不得以规划行冒充实现。';
  }
  if (row.id === 'SK-C20') {
    return 'Text in-scope（D-R2）但字体 provider/许可未批准；AIRR 未批准、证据未 accepted 前不得开工。';
  }
  if (LICENSE_ROWS.has(row.id) || KERNEL_ROWS.has(row.id)) {
    return '内核/许可阻塞未裁决；AIRR 未批准、证据未 accepted 前不得开工；保持 fail-closed/gated。';
  }
  return '矩阵行实现/验收；AIRR 未批准、证据未 accepted 前不得开工或宣称完成。';
}

// ---------------------------------------------------------------------------
// Materialize matrix-row and evidence-row tasks
// ---------------------------------------------------------------------------

const matrixRowTasks = [];
const evidenceRowTasks = [];

for (const row of matrix.rows) {
  const rowCoverage = coverageByRow.get(row.id);
  if (!rowCoverage) fail(`matrix row ${row.id} missing from airr-coverage.json`);
  if (!rowCoverage.covered || rowCoverage.airrs.length === 0) {
    fail(`matrix row ${row.id} has no Draft AIRR coverage`);
  }
  const evidence = evidenceRowTask(row);
  evidenceRowTasks.push(evidence);

  const airrTaskIds = rowCoverage.airrs.map((airr) => airrTaskByFile.get(airr));
  const extra = EXTRA_ROW_BLOCKERS[row.id] ?? [];
  matrixRowTasks.push(
    matrixRowTask(row, {
      evidenceTaskId: evidence.id,
      airrTaskIds,
      extraBlockers: extra,
      status: implementationStatus(row),
      wave: implementationWave(row),
      ownerType: row.id.startsWith('SK-') ? 'sketch' : row.id.startsWith('UI-') ? 'ui' : 'feature/platform',
      notes: implementationNote(row),
    }),
  );
}

const tasks = [...STATIC_TASKS, ...matrixRowTasks, ...evidenceRowTasks];

// ---------------------------------------------------------------------------
// Validate task shape and references
// ---------------------------------------------------------------------------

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
const ids = new Set();
for (const task of tasks) {
  for (const field of REQUIRED_FIELDS) {
    if (!(field in task)) fail(`${task.id ?? '<unknown>'} missing field ${field}`);
  }
  if (ids.has(task.id)) fail(`duplicate task id: ${task.id}`);
  ids.add(task.id);
  if (!KIND_ENUM.includes(task.kind)) fail(`${task.id} invalid kind ${task.kind}`);
  if (!STATUS_ENUM.includes(task.status)) fail(`${task.id} invalid status ${task.status}`);
  if (task.gate !== GATE) fail(`${task.id} gate mismatch`);
  if (!Array.isArray(task.blockedBy)) fail(`${task.id} blockedBy must be an array`);
}

for (const task of tasks) {
  for (const dependency of task.blockedBy) {
    if (dependency === task.id) fail(`${task.id} depends on itself`);
    if (!ids.has(dependency)) fail(`${task.id} depends on unknown task ${dependency}`);
  }
}

// Cycle detection (defensive; backlog should be a DAG).
const byId = new Map(tasks.map((task) => [task.id, task]));
const visitState = new Map();
function visit(id, stack) {
  const state = visitState.get(id);
  if (state === 'done') return;
  if (state === 'visiting') {
    fail(`blockedBy cycle: ${stack.concat(id).join(' -> ')}`);
  }
  visitState.set(id, 'visiting');
  for (const dependency of byId.get(id).blockedBy) {
    visit(dependency, stack.concat(id));
  }
  visitState.set(id, 'done');
}
for (const task of tasks) visit(task.id, []);

// Matrix coverage checks.
const mxByRow = new Map();
for (const task of matrixRowTasks) {
  if (mxByRow.has(task.matrixRowId)) fail(`duplicate matrix-row task for ${task.matrixRowId}`);
  mxByRow.set(task.matrixRowId, task);
}
const evByRow = new Map();
for (const task of evidenceRowTasks) {
  if (evByRow.has(task.matrixRowId)) fail(`duplicate evidence-row task for ${task.matrixRowId}`);
  evByRow.set(task.matrixRowId, task);
}
for (const row of matrix.rows) {
  if (!mxByRow.has(row.id)) fail(`matrix row ${row.id} missing matrix-row task`);
  if (!evByRow.has(row.id)) fail(`matrix row ${row.id} missing evidence-row task`);
}

// ---------------------------------------------------------------------------
// Counts
// ---------------------------------------------------------------------------

function sortObject(object, order) {
  const sorted = {};
  for (const key of order) {
    if (object[key] !== undefined) sorted[key] = object[key];
  }
  for (const key of Object.keys(object).sort()) {
    if (sorted[key] === undefined) sorted[key] = object[key];
  }
  return sorted;
}

function countBy(items, selector) {
  const counts = {};
  for (const item of items) {
    const key = selector(item);
    counts[key] = (counts[key] ?? 0) + 1;
  }
  return counts;
}

const byKind = sortObject(countBy(tasks, (task) => task.kind), KIND_ENUM);
const byStatus = sortObject(countBy(tasks, (task) => task.status), STATUS_ENUM);
const byWave = sortObject(countBy(tasks, (task) => task.wave), [
  'W0',
  'W1',
  'W2',
  'W3',
  'W4',
  'W5',
  'W6',
  'W7',
]);
const byPhase = sortObject(countBy(tasks, (task) => task.phase), [
  'P1A',
  'P1B',
  'P2',
  'P1A/P1B',
  'P1A/P1B/P2',
]);

const counts = {
  total: tasks.length,
  byKind,
  byStatus,
  byWave,
  byPhase,
  matrixRows: {
    total: matrix.rows.length,
    matrixRowTasks: matrixRowTasks.length,
    evidenceRowTasks: evidenceRowTasks.length,
    covered: [...mxByRow.keys()].filter((id) => evByRow.has(id)).length,
  },
  airr: AIRR_TASKS.length,
  adr: ADR_TASKS.length,
  evidenceStatus: countBy(matrix.rows, (row) => row.onshapeEvidence.status),
  acceptanceStatus: countBy(matrix.rows, (row) => row.acceptanceStatus),
};

for (const [kind, expected] of Object.entries(EXPECTED_COUNTS)) {
  const actual = byKind[kind === 'matrixRow' ? 'matrix-row' : kind === 'evidenceRow' ? 'evidence-row' : kind];
  if (actual !== expected) fail(`kind ${kind} expected ${expected}, got ${actual}`);
}

const backlog = {
  schemaVersion: 1,
  kind: 'phase1-execution-backlog',
  status: 'proposed-planning-only',
  generatedDate: '2026-12-08',
  ownerDecision: {
    decision: 'A',
    date: '2026-12-08',
    scope: 'two-ring Phase 1 (P1-A core + P1-B 1C/config)',
    oneToOneOnshape: true,
    freecadRole: 'implementation-reference-only',
  },
  gate: GATE,
  note:
    'Planning only. No task in this backlog is an AIRR/ADR approval, an implementation authorization, ' +
    'accepted evidence, or Gate/Stage/release progress. AIRR tasks stay pending-owner; ADR tasks stay draft.',
  sources: {
    matrix: MATRIX_REL,
    coverage: COVERAGE_REL,
    staticCatalog: 'scripts/parity/lib/phase1-execution-tasks.mjs',
    evidencePlan: 'docs/parity/ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md',
    enablers: 'docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md',
    reviewPacket: 'docs/architecture/AIRR-P1-REVIEW-PACKET-2026-12-08.md',
    masterPlan: 'docs/architecture/PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md',
  },
  statusEnum: STATUS_ENUM,
  kindEnum: KIND_ENUM,
  counts,
  tasks,
};

writeFileSync(resolve(root, JSON_REL), `${JSON.stringify(backlog, null, 2)}\n`, 'utf8');

// ---------------------------------------------------------------------------
// Markdown
// ---------------------------------------------------------------------------

function esc(value) {
  return String(value ?? '')
    .replace(/\|/g, '\\|')
    .replace(/\r?\n/g, ' ')
    .trim();
}

function table(headers, rows) {
  const lines = [
    `| ${headers.map(esc).join(' | ')} |`,
    `| ${headers.map(() => '---').join(' | ')} |`,
  ];
  for (const row of rows) lines.push(`| ${row.map(esc).join(' | ')} |`);
  return lines.join('\n');
}

function taskTable(items, columns) {
  return table(
    columns.map((column) => column.label),
    items.map((item) => columns.map((column) => column.value(item))),
  );
}

const staticRows = (kind) => tasks.filter((task) => task.kind === kind);

const summaryRows = [
  ['总任务', counts.total, `含 ${counts.byKind['matrix-row']} matrix-row + ${counts.byKind['evidence-row']} evidence-row`],
  ['AIRR', counts.byKind.airr, '全部 Draft / Pending Owner；未批准'],
  ['ADR', counts.byKind.adr, '全部 DRAFT；未批准'],
  ['使能/工作包（enabler）', counts.byKind.enabler, 'S1–S8 + F-2..F-17'],
  ['矩阵行（matrix-row）', counts.byKind['matrix-row'], `${counts.matrixRows.matrixRowTasks}/${matrix.rows.length} 行全覆盖`],
  ['证据行（evidence-row）', counts.byKind['evidence-row'], `${counts.matrixRows.evidenceRowTasks}/${matrix.rows.length} 行全覆盖`],
  ['内核/许可', counts.byKind['kernel-license'], 'blocked/gated'],
  ['测试', counts.byKind.test, '含真栈/oracle/视觉/规模'],
  ['发布', counts.byKind.release, '无 release；均被 Gate/AIRR 阻塞'],
  ['carry-over', counts.byKind['carry-over'], '仅登记文档中有依据的遗留项'],
];

const md = [];
md.push('# Phase 1 执行 Backlog（机器生成，2026-12-08）');
md.push('');
md.push('> 状态：**Proposed planning only；不是 AIRR/ADR 批准、不是实现授权、不是证据、不是 Gate/Stage/release 进展。**');
md.push('> 本文件由 `node scripts/parity/build-phase1-execution-backlog.mjs` 生成；请勿手工修改。');
md.push('> 机器可读：`docs/parity/phase1-execution-backlog.json`；主计划：`docs/architecture/PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`。');
md.push(`> Gate：**${GATE}**。`);
md.push('');
md.push('## 1. 计数');
md.push('');
md.push(table(['分组', '数量', '说明'], summaryRows.map((row) => [row[0], row[1], row[2]])));
md.push('');
md.push('### 1.1 按状态');
md.push('');
md.push(table(['状态', '数量'], Object.entries(byStatus).map(([key, value]) => [key, value])));
md.push('');
md.push('### 1.2 按波次');
md.push('');
md.push(table(['波次', '数量'], Object.entries(byWave).map(([key, value]) => [key, value])));
md.push('');
md.push('### 1.3 按阶段');
md.push('');
md.push(table(['阶段', '数量'], Object.entries(byPhase).map(([key, value]) => [key, value])));
md.push('');
md.push('### 1.4 矩阵证据状态（来自 phase1-parity-matrix.json）');
md.push('');
md.push(
  table(
    ['onshapeEvidence.status', '行数'],
    Object.entries(counts.evidenceStatus).map(([key, value]) => [key, value]),
  ),
);
md.push('');
md.push('> `reviewed=5`（SK-C13/C20/K10/K14/K15）仅为 Owner 确认、无第二人复核；`accepted=0`。');
md.push('> 未 accepted 不得标 `F`；Draft AIRR 覆盖不等于批准/实现。');
md.push('');

md.push('## 2. AIRR 任务（35，全部 Draft / Pending Owner）');
md.push('');
md.push(
  taskTable(staticRows('airr'), [
    { label: 'ID', value: (task) => task.id },
    { label: 'Wave', value: (task) => task.wave },
    { label: '状态', value: (task) => task.status },
    { label: '来源', value: (task) => task.source },
    { label: 'blockedBy', value: (task) => task.blockedBy.join(', ') || '—' },
    { label: '备注', value: (task) => task.notes },
  ]),
);
md.push('');
md.push('## 3. ADR 任务（5，全部 DRAFT）');
md.push('');
md.push(
  taskTable(staticRows('adr'), [
    { label: 'ID', value: (task) => task.id },
    { label: 'Wave', value: (task) => task.wave },
    { label: '状态', value: (task) => task.status },
    { label: '来源', value: (task) => task.source },
    { label: '备注', value: (task) => task.notes },
  ]),
);
md.push('');
md.push('## 4. S1–S8 工作包');
md.push('');
md.push(
  taskTable(
    tasks.filter((task) => task.kind === 'enabler' && task.id.startsWith('P1-EN-S')),
    [
      { label: 'ID', value: (task) => task.id },
      { label: '标题', value: (task) => task.title },
      { label: 'Wave', value: (task) => task.wave },
      { label: '状态', value: (task) => task.status },
      { label: 'blockedBy', value: (task) => task.blockedBy.join(', ') || '—' },
      { label: '备注', value: (task) => task.notes },
    ],
  ),
);
md.push('');
md.push('## 5. 特征族工作包 F-2..F-17');
md.push('');
md.push(
  taskTable(
    tasks.filter((task) => task.kind === 'enabler' && task.id.startsWith('P1-EN-F')),
    [
      { label: 'ID', value: (task) => task.id },
      { label: '标题', value: (task) => task.title },
      { label: 'Phase', value: (task) => task.phase },
      { label: 'Wave', value: (task) => task.wave },
      { label: '状态', value: (task) => task.status },
      { label: 'blockedBy', value: (task) => task.blockedBy.join(', ') || '—' },
      { label: '备注', value: (task) => task.notes },
    ],
  ),
);
md.push('');
md.push('## 6. 内核 / 许可 / 标准库 / 字体 ADR');
md.push('');
md.push(
  taskTable(staticRows('kernel-license'), [
    { label: 'ID', value: (task) => task.id },
    { label: '标题', value: (task) => task.title },
    { label: 'Phase', value: (task) => task.phase },
    { label: '状态', value: (task) => task.status },
    { label: '来源', value: (task) => task.source },
    { label: '备注', value: (task) => task.notes },
  ]),
);
md.push('');
md.push('## 7. 测试 / 发布 / carry-over');
md.push('');
for (const [heading, kind] of [
  ['测试', 'test'],
  ['发布', 'release'],
  ['carry-over', 'carry-over'],
]) {
  md.push(`### 7.${kind === 'test' ? '1' : kind === 'release' ? '2' : '3'} ${heading}`);
  md.push('');
  md.push(
    taskTable(staticRows(kind), [
      { label: 'ID', value: (task) => task.id },
      { label: '标题', value: (task) => task.title },
      { label: 'Wave', value: (task) => task.wave },
      { label: '状态', value: (task) => task.status },
      { label: '来源', value: (task) => task.source },
      { label: '备注', value: (task) => task.notes },
    ]),
  );
  md.push('');
}

md.push(`## 8. 矩阵 ${matrix.rows.length} 行（实现 + 证据）`);
md.push('');
md.push('> 每行至少一个 matrix-row 任务与一个 evidence-row 任务；证据状态来自矩阵 JSON。');
md.push('');
const matrixRows = matrix.rows.map((row) => {
  const mx = mxByRow.get(row.id);
  const ev = evByRow.get(row.id);
  return [
    row.id,
    row.onshapeBenchmark,
    row.phase,
    mx.wave,
    mx.status,
    ev.status,
    ev.id,
    row.onshapeEvidence.status,
    row.onshapeEvidence.pointer ?? '—',
    (coverageByRow.get(row.id)?.airrs ?? []).join(', '),
  ];
});
md.push(
  table(
    ['行', 'Onshape benchmark', 'Phase', 'Impl Wave', '实现状态', '证据状态', '证据任务', 'onshapeEvidence', '指针', '覆盖 AIRR'],
    matrixRows,
  ),
);
md.push('');
md.push('## 9. 校验');
md.push('');
md.push('```bash');
md.push('node scripts/parity/build-phase1-execution-backlog.mjs');
md.push('node scripts/parity/verify-phase1-execution-backlog.mjs');
md.push('```');
md.push('');
md.push('## 10. 不宣称');
md.push('');
md.push('- 不宣称任何 AIRR/ADR 已批准；35 AIRR 全部 Draft/Pending Owner，5 ADR 全部 DRAFT。');
md.push('- 不宣称任何矩阵行已实现/已 full；accepted=0。');
md.push('- 不宣称 G0/G1/G2/G3/Stage 1/release 有任何进展。');
md.push('- 不把 FreeCAD 或内部惯例当作 Onshape 证据。');
md.push('');

writeFileSync(resolve(root, MD_REL), `${md.join('\n')}\n`, 'utf8');

console.log(
  `phase1 execution backlog: ${counts.total} tasks ` +
    `(${Object.entries(byKind)
      .map(([key, value]) => `${key}=${value}`)
      .join(', ')}; ` +
    `matrix ${counts.matrixRows.matrixRowTasks}/${matrix.rows.length}; ` +
    `evidence ${counts.matrixRows.evidenceRowTasks}/${matrix.rows.length}; ` +
    `AIRR ${counts.airr}; ADR ${counts.adr})`,
);
