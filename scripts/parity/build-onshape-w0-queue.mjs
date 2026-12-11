#!/usr/bin/env node
/**
 * Build the W0 live-evidence execution queue from the parity matrix.
 *
 * This script never creates evidence. It only lists rows that are not yet
 * accepted and the evidence types/suggested opaque ID a human must capture in
 * the private evidence channel.
 *
 * Usage: node scripts/parity/build-onshape-w0-queue.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const matrixPath = resolve(root, 'docs/parity/phase1-parity-matrix.json');
const outPath = resolve(root, 'docs/parity/ONSHAPE-1TO1-W0-QUEUE-2026-12-08.md');
const matrix = JSON.parse(readFileSync(matrixPath, 'utf8'));

const DEFAULT_TYPES = {
  'sketch.creation': ['OS-UI', 'OS-DEF', 'OS-BEH', 'OS-GEO'],
  'sketch.edit': ['OS-UI', 'OS-BEH', 'OS-ERR', 'OS-GEO'],
  'sketch.constraints': ['OS-UI', 'OS-DEF', 'OS-BEH', 'OS-ERR'],
  'sketch.dimensions': ['OS-UI', 'OS-DEF', 'OS-BEH', 'OS-ERR', 'OS-GEO'],
  'sketch.diagnostics': ['OS-UI', 'OS-BEH', 'OS-ERR'],
  features: ['OS-UI', 'OS-DEF', 'OS-BEH', 'OS-ERR', 'OS-GEO'],
  featureTree: ['OS-UI', 'OS-BEH', 'OS-ERR', 'OS-GEO'],
  uiFramework: ['OS-UI', 'OS-DEF', 'OS-BEH', 'OS-ERR'],
};

function waveOf(row) {
  if (row.id.startsWith('SK-')) return 'W0-A 草图';
  if (row.id.startsWith('FT-') || row.id.startsWith('UI-')) return 'W0-C 树/UI';
  if (row.phase === 'P1A') return 'W0-B P1A 特征';
  return 'P1B 后续';
}

function evidenceType(row) {
  const kinds = DEFAULT_TYPES;
  const key =
    row.id.startsWith('SK-C') ? 'sketch.creation' :
    row.id.startsWith('SK-E') ? 'sketch.edit' :
    row.id.startsWith('SK-K') ? 'sketch.constraints' :
    row.id.startsWith('SK-D') ? 'sketch.dimensions' :
    row.id.startsWith('SK-G') ? 'sketch.diagnostics' :
    row.id.startsWith('FT-') ? 'featureTree' :
    row.id.startsWith('UI-') ? 'uiFramework' : 'features';
  return kinds[key];
}

function suggestedId(row) {
  const pointer = row.onshapeEvidence?.pointer;
  if (typeof pointer === 'string') {
    const match = pointer.match(/^OS-LIVE-(.+)-(\d{2})$/);
    if (match) {
      const next = String(Number(match[2]) + 1).padStart(2, '0');
      return `OS-LIVE-${row.id}-${next}`;
    }
  }
  return `OS-LIVE-${row.id}-01`;
}

function escapeCell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

const outOfScope = matrix.rows.filter(
  (row) => row.phase === 'P2' || row.xjStatusCode === 'X',
);
const outOfScopeIds = new Set(outOfScope.map((row) => row.id));
const pending = matrix.rows.filter(
  (row) =>
    row.onshapeEvidence?.status !== 'accepted' && !outOfScopeIds.has(row.id),
);
const waves = ['W0-A 草图', 'W0-B P1A 特征', 'W0-C 树/UI', 'P1B 后续'];
const byWave = new Map(waves.map((wave) => [wave, []]));
for (const row of pending) byWave.get(waveOf(row)).push(row);

const statusCounts = new Map();
for (const row of matrix.rows) {
  const status = row.onshapeEvidence?.status ?? 'missing';
  statusCounts.set(status, (statusCounts.get(status) ?? 0) + 1);
}

const lines = [];
lines.push('# Onshape 1:1 W0 证据执行队列（2026-12-08）');
lines.push('');
lines.push('> **Proposed planning / execution queue；不是证据、不是批准、不是实现授权。**');
lines.push('> 本队列由 `scripts/parity/build-onshape-w0-queue.mjs` 从');
lines.push('> `docs/parity/phase1-parity-matrix.json` 生成；不创建任何证据。');
lines.push('> 原始 DOM/截图/trace/oracle 留私有仓；公共仓只放脱敏指针/状态。');
lines.push('> **禁止伪造/推断/用 FreeCAD 补洞**；未采集的行保持 `not-collected`。');
lines.push('');
lines.push('## 0. 当前计数');
lines.push('');
lines.push(
  `- 矩阵总行：${matrix.counts.total}；W0 待采集：${pending.length}；` +
    `out-of-scope（P2/X，不采集）：${outOfScope.length}。`,
);
lines.push('- 状态分布：');
for (const [status, count] of [...statusCounts.entries()].sort()) {
  lines.push(`  - \`${status}\`: ${count}`);
}
if (outOfScope.length > 0) {
  lines.push('## 0.1 out-of-scope（P2/X，不是 W0 采集任务）');
  lines.push('');
  lines.push('| 行 | benchmark | phase | 状态 | 原因 |');
  lines.push('|---|---|---|---|---|');
  for (const row of outOfScope) {
    lines.push(
      `| \`${row.id}\` | ${escapeCell(row.onshapeBenchmark)} | ${row.phase} | ` +
      `${row.onshapeEvidence?.status ?? 'missing'} | P2/X；以 F-17 边界/out-of-scope 记录为准 |`,
    );
  }
  lines.push('');
}
lines.push('## 1. 执行规则');
lines.push('');
lines.push('1. 每行至少采：入口/默认态 → 选项/分支/端条件 → 预览 → 提交/取消 → 失败 → undo/重做 → 树/持久化。');
lines.push('2. 每行证据 ID：`OS-LIVE-<rowId>-NN`；原始证据按 `<rowId>/<evidenceId>/` 留私有仓。');
lines.push('3. 公共 JSON 只更新 `onshapeEvidence`（status/pointer/types；blocked-evidence 加 blockedReason）与 `acceptanceStatus`。');
lines.push('4. 采集→第二人复核→accepted；只有 accepted + 玄镜 E0–E5 才能进入 `F` 评审。');
lines.push('5. 无法采集登记 `blocked-evidence` + 原因；不得用 Help/FreeCAD/内部惯例补洞。');
lines.push('');
for (const wave of waves) {
  const rows = byWave.get(wave);
  if (rows.length === 0) continue;
  lines.push(`## ${wave}（${rows.length} 行）`);
  lines.push('');
  lines.push('| 行 | Onshape benchmark | phase | 证据状态 | 验收 | 必采类型 | 建议下一个证据 ID |');
  lines.push('|---|---|---|---|---|---|---|');
  for (const row of rows) {
    const types = row.onshapeEvidence?.types?.length
      ? row.onshapeEvidence.types
      : evidenceType(row);
    lines.push(
      `| \`${row.id}\` | ${escapeCell(row.onshapeBenchmark)} | ${row.phase} | ` +
      `${row.onshapeEvidence?.status ?? 'missing'} | ${row.acceptanceStatus} | ` +
      `${types.join(' / ')} | \`${suggestedId(row)}\` |`,
    );
  }
  lines.push('');
}
lines.push('## 2. 采集后更新');
lines.push('');
lines.push('```bash');
lines.push('node scripts/parity/verify-onshape-evidence.mjs');
lines.push('node scripts/parity/verify-phase1-parity-matrix.mjs');
lines.push('node scripts/parity/build-onshape-w0a-checklist.mjs');
lines.push('node scripts/parity/build-onshape-w0b-checklist.mjs');
lines.push('node scripts/parity/build-onshape-w0-queue.mjs');
lines.push('```');
lines.push('');
lines.push('> 本队列不改变 G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、');
lines.push('> Stage 1 未启动、无 release。');
lines.push('');

writeFileSync(outPath, lines.join('\n'), 'utf8');
console.log(
  `W0 queue: ${pending.length} pending / ${matrix.counts.total} rows -> ${outPath}`,
);
