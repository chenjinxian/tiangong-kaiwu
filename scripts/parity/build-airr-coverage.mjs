#!/usr/bin/env node
/**
 * Build planning coverage of the 145 parity rows by the P1 AIRR drafts.
 *
 * Coverage means "a Draft AIRR names this row as in scope"; it is NOT approval,
 * implementation, accepted evidence, or Gate progress.
 *
 * Usage: node scripts/parity/build-airr-coverage.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const matrixPath = resolve(root, 'docs/parity/phase1-parity-matrix.json');
const outJson = resolve(root, 'docs/parity/airr-coverage.json');
const outMd = resolve(root, 'docs/parity/AIRR-COVERAGE-2026-12-08.md');
const matrix = JSON.parse(readFileSync(matrixPath, 'utf8'));

const AIRR = {
  S1: 'AIRR-P1A-IDENTITY-WIRING-2026-12-08',
  S3: 'AIRR-P1A-SOLVER-WORKER-2026-12-08',
  S2_01: 'AIRR-P1A-HISTORY-SCHEMA-2026-12-08',
  S2_02: 'AIRR-P1A-PORTS-MULTIOUTPUT-2026-12-08',
  S2_03: 'AIRR-P1A-HISTORY-EDIT-2026-12-08',
  S2_04: 'AIRR-P1A-SUPPRESSION-FAULT-2026-12-08',
  S2_05: 'AIRR-P1A-PREVIEW-PLAN-2026-12-08',
  S2_06: 'AIRR-P1A-UNDO-GROUP-2026-12-08',
  S4: 'AIRR-P1A-SKETCH-DOMAIN-2026-12-08',
  S4_ENTITIES: 'AIRR-P1A-S4-ENTITIES-2026-12-08',
  S4_CONSTRAINTS: 'AIRR-P1A-S4-CONSTRAINTS-2026-12-08',
  S4_DIMENSIONS: 'AIRR-P1A-S4-DIMENSIONS-2026-12-08',
  S4_EDIT: 'AIRR-P1A-S4-EDIT-2026-12-08',
  S4_DIAGNOSTICS: 'AIRR-P1A-S4-DIAGNOSTICS-2026-12-08',
  S4_EXTERNAL: 'AIRR-P1A-S4-EXTERNAL-2026-12-08',
  S4_OUTPUT: 'AIRR-P1A-S4-OUTPUT-2026-12-08',
  S4_MIGRATION: 'AIRR-P1A-S4-MIGRATION-2026-12-08',
  S5: 'AIRR-P1A-FEATURE-PLATFORM-2026-12-08',
  S6: 'AIRR-P1A-DATA-MINIMUM-2026-12-08',
  S7: 'AIRR-P1A-UI-FRAMEWORK-2026-12-08',
  S8: 'AIRR-P1A-EVIDENCE-SCALE-2026-12-08',
  F2: 'AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08',
  F3: 'AIRR-P1A-F3-BLEND-DRAFT-2026-12-08',
  F4: 'AIRR-P1A-F4-WALL-HOLE-THREAD-2026-12-08',
  F5: 'AIRR-P1A-F5-PATTERN-MIRROR-BOOLEAN-SPLIT-TRANSFORM-2026-12-08',
  F6: 'AIRR-P1B-F6-WRAP-EMBOSS-DECAL-2026-12-08',
  F7: 'AIRR-P1A-F7-DIRECT-EDIT-2026-12-08',
  F8: 'AIRR-P1A-F8-CONSTRUCTION-REFERENCE-2026-12-08',
  F9: 'AIRR-P1A-F9-PARAMETRIC-REUSE-2026-12-08',
  F10: 'AIRR-P1B-F10-SURFACES-CURVES-2026-12-08',
  F11: 'AIRR-P1B-F11-SHEETMETAL-FRAMES-FLEXPCB-2026-12-08',
  F12: 'AIRR-P1B-F12-MBD-MATERIALS-TABLES-2026-12-08',
  F13_15: 'AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08',
  F16: 'AIRR-P1B-F16-CONFIGURATIONS-2026-12-08',
  F17: 'AIRR-P2-F17-FEATURESCRIPT-BOUNDARY-2026-12-08',
};

function airrsFor(id) {
  if (id.startsWith('SK-C')) return [AIRR.S4_ENTITIES];
  if (id.startsWith('SK-E')) return [AIRR.S4_EDIT];
  if (id.startsWith('SK-K')) return [AIRR.S4_CONSTRAINTS];
  if (id.startsWith('SK-D')) return [AIRR.S4_DIMENSIONS];
  if (id.startsWith('SK-G')) {
    if (id === 'SK-G10') return [AIRR.S4_EXTERNAL];
    if (id === 'SK-G11') return [AIRR.S4_OUTPUT, AIRR.S4_MIGRATION];
    return [AIRR.S4_DIAGNOSTICS];
  }
  if (id === 'F-1') return [AIRR.S7, AIRR.F13_15, AIRR.S5];
  if (id === 'F-2' || id.startsWith('F-2-')) return [AIRR.F2];
  if (id === 'F-3' || id.startsWith('F-3-')) return [AIRR.F3];
  if (id === 'F-4' || id.startsWith('F-4-')) return [AIRR.F4];
  if (id === 'F-5' || id.startsWith('F-5-')) return [AIRR.F5];
  if (id === 'F-6' || id.startsWith('F-6-')) return [AIRR.F6];
  if (id === 'F-7' || id.startsWith('F-7-')) return [AIRR.F7];
  if (id === 'F-8' || id.startsWith('F-8-')) return [AIRR.F8];
  if (id === 'F-9' || id.startsWith('F-9-')) {
    return id === 'F-9-06' ? [AIRR.F9, AIRR.F17] : [AIRR.F9];
  }
  if (id === 'F-10' || id.startsWith('F-10-')) return [AIRR.F10];
  if (id === 'F-11' || id.startsWith('F-11-')) return [AIRR.F11];
  if (id === 'F-12' || id.startsWith('F-12-')) return [AIRR.F12];
  if (id === 'F-13' || id.startsWith('F-13-')) return [AIRR.F13_15, AIRR.S5];
  if (id === 'F-14' || id.startsWith('F-14-')) {
    return [AIRR.F13_15, AIRR.S2_02, AIRR.S2_01];
  }
  if (id === 'F-15' || id.startsWith('F-15-')) {
    return [AIRR.F13_15, AIRR.S2_01, AIRR.S2_03, AIRR.S2_04, AIRR.S7];
  }
  if (id === 'F-16' || id.startsWith('F-16-')) return [AIRR.F16];
  if (id === 'F-17' || id.startsWith('F-17-')) return [AIRR.F17];
  if (id.startsWith('FT-')) {
    return [AIRR.S2_03, AIRR.S2_04, AIRR.S7, AIRR.F13_15];
  }
  if (id.startsWith('UI-')) return [AIRR.S7, AIRR.F13_15];
  return [];
}

const rows = matrix.rows.map((row) => {
  const airrs = airrsFor(row.id);
  return {
    id: row.id,
    benchmark: row.onshapeBenchmark,
    phase: row.phase,
    airrs,
    covered: airrs.length > 0,
    evidenceStatus: row.onshapeEvidence?.status ?? 'missing',
  };
});
const uncovered = rows.filter((row) => !row.covered);
const byAirr = new Map();
for (const row of rows) {
  for (const airr of row.airrs) {
    byAirr.set(airr, (byAirr.get(airr) ?? 0) + 1);
  }
}
const evidenceCounts = {};
for (const row of rows) {
  evidenceCounts[row.evidenceStatus] = (evidenceCounts[row.evidenceStatus] ?? 0) + 1;
}
const evidenceSummary = Object.entries(evidenceCounts)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([status, count]) => `${status}=${count}`)
  .join(', ');

const coverage = {
  kind: 'airr-coverage',
  status: 'proposed-planning-only',
  date: '2026-12-08',
  sourceMatrix: 'docs/parity/phase1-parity-matrix.json',
  sourceSha256: matrix.sourceSha256,
  note:
    'Coverage means a Draft AIRR names the row as in scope. It is not approval, implementation, accepted evidence, or Gate progress.',
  summary: {
    total: rows.length,
    covered: rows.length - uncovered.length,
    uncovered: uncovered.length,
    evidence: evidenceCounts,
    byAirr: Object.fromEntries([...byAirr.entries()].sort()),
  },
  uncovered,
  rows,
};
writeFileSync(outJson, `${JSON.stringify(coverage, null, 2)}\n`, 'utf8');

const lines = [];
lines.push('# AIRR 规划覆盖矩阵（2026-12-08）');
lines.push('');
lines.push('> **Proposed planning-only；不是批准、不是实现授权、不是证据、不是 Gate/Stage 进度。**');
lines.push('> 覆盖 = 某个 **Draft AIRR** 把该行列为 in-scope；不代表 AIRR 已批准、已实现、');
lines.push('> 已有 accepted 证据或能力 full。');
lines.push('> 源：`docs/parity/phase1-parity-matrix.json`；机器可读：');
lines.push('> `docs/parity/airr-coverage.json`。');
lines.push('');
lines.push('## 1. 汇总');
lines.push('');
lines.push(`- 矩阵行：${rows.length}；有 Draft AIRR：${rows.length - uncovered.length}；未覆盖：${uncovered.length}。`);
lines.push(`- 仍是 Draft/Pending；证据状态：${evidenceSummary}（见证据队列）。`);
lines.push('- AIRR 计数（一行可被多个 AIRR 覆盖）：');
for (const [airr, count] of [...byAirr.entries()].sort()) {
  lines.push(`  - \`${airr}\`：${count}`);
}
lines.push('');
if (uncovered.length > 0) {
  lines.push('## 2. 未覆盖行');
  lines.push('');
  lines.push('| 行 | benchmark | phase |');
  lines.push('|---|---|---|');
  for (const row of uncovered) {
    lines.push(`| \`${row.id}\` | ${row.benchmark} | ${row.phase} |`);
  }
  lines.push('');
} else {
  lines.push('## 2. 未覆盖行');
  lines.push('');
  lines.push('无。');
  lines.push('');
}
lines.push('## 3. 跨切面 AIRR（不一一映射到单行）');
lines.push('');
lines.push('| AIRR | 作用 |');
lines.push('|---|---|');
lines.push(`| \`${AIRR.S1}\` | 持久身份/命名 |`);
lines.push(`| \`${AIRR.S3}\` | solver worker/求解 |`);
lines.push(`| \`${AIRR.S2_01}\` | history schema/ports 基础 |`);
lines.push(`| \`${AIRR.S2_02}\` | outputs/ports/多输出 |`);
lines.push(`| \`${AIRR.S2_03}\` | 历史编辑/rollback |`);
lines.push(`| \`${AIRR.S2_04}\` | suppression/fault/pending |`);
lines.push(`| \`${AIRR.S2_05}\` | preview/commit plan |`);
lines.push(`| \`${AIRR.S2_06}\` | undo group/push 边界 |`);
lines.push(`| \`${AIRR.S4}\` | 草图域父 AIRR |`);
lines.push(`| \`${AIRR.S5}\` | 特征平台/manifest |`);
lines.push(`| \`${AIRR.S6}\` | 数据最小集 |`);
lines.push(`| \`${AIRR.S7}\` | UI 框架/命令/树/预览 |`);
lines.push(`| \`${AIRR.S8}\` | 证据/规模/oracle |`);
lines.push('');
lines.push('## 4. 逐行覆盖');
lines.push('');
lines.push('| 行 | benchmark | phase | 覆盖 AIRR | 证据 |');
lines.push('|---|---|---|---|---|');
for (const row of rows) {
  lines.push(
    `| \`${row.id}\` | ${String(row.benchmark).replace(/\|/g, '\\|')} | ${row.phase} | ` +
    `${row.airrs.map((airr) => `\`${airr}\``).join('<br>') || '**未覆盖**'} | ` +
    `${row.evidenceStatus} |`,
  );
}
lines.push('');
lines.push('## 5. 已知边界/缺口');
lines.push('');
lines.push('- **F-1** 没有单独 family AIRR；按 UI 框架 + F-13/14/15 横切覆盖。Owner 复核');
lines.push('  时可决定是否单列 Feature Entry AIRR。');
lines.push('- **SK-G10** 归 S4-EXTERNAL；**SK-G11** 归 S4-OUTPUT + S4-MIGRATION；');
lines.push('  不重复实现。');
lines.push('- **F-9-06/F-17-01** 为 P2/out-of-scope；只由 F-17 边界记录覆盖，不进入 W0');
lines.push('  实现队列。');
lines.push('- 所有 AIRR 仍 Draft/Pending；覆盖不等于批准，也不改变 Gate。');
lines.push('');

writeFileSync(outMd, lines.join('\n'), 'utf8');
console.log(
  `AIRR coverage: ${rows.length - uncovered.length}/${rows.length} covered; ` +
  `uncovered=${uncovered.length} -> ${outJson}`,
);
