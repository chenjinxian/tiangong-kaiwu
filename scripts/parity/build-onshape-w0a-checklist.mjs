#!/usr/bin/env node
/**
 * Generate the W0-A Onshape 1:1 sketch evidence checklist from the Phase 1
 * parity matrix JSON.
 *
 * The matrix JSON is the source of truth for row status/evidence; do not edit
 * the generated markdown status columns by hand. Update the JSON, then rerun.
 *
 * Usage: node scripts/parity/build-onshape-w0a-checklist.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const matrixPath = resolve(root, 'docs/parity/phase1-parity-matrix.json');
const outPath = resolve(
  root,
  'docs/parity/ONSHAPE-1TO1-W0A-SKETCH-CHECKLIST-2026-12-08.md',
);

const matrix = JSON.parse(readFileSync(matrixPath, 'utf8'));
const rows = matrix.rows.filter((row) => row.id.startsWith('SK-'));

const FAMILIES = [
  {
    prefix: 'SK-C',
    title: '草图创建实体（21）',
    evidence: 'OS-UI / OS-DEF / OS-BEH / OS-GEO',
    focus:
      '工具激活、光标/提示、默认构造模式、预览、点击序列、完成/取消、重编辑；自动约束/尺寸；退化/失败；DOF/坐标。',
  },
  {
    prefix: 'SK-E',
    title: '草图编辑工具（10）',
    evidence: 'OS-UI / OS-BEH / OS-ERR / OS-GEO',
    focus:
      '选择顺序、可接受/拒绝实体、边界情况、预览、结果、undo；不支持类型提示。',
  },
  {
    prefix: 'SK-K',
    title: '草图约束（18）',
    evidence: 'OS-UI / OS-DEF / OS-BEH / OS-ERR',
    focus:
      '可选实体/点/轴/外部引用、选择顺序、glyph 位置、驱动/从动、冲突/冗余、删除/重解。',
  },
  {
    prefix: 'SK-D',
    title: '草图尺寸（10）',
    evidence: 'OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO',
    focus:
      '拾取序列、值输入、单位、负值、表达式、放置、驱动/从动、公差/精度。',
  },
  {
    prefix: 'SK-G',
    title: '草图诊断/生命周期（11）',
    evidence: 'OS-UI / OS-BEH / OS-ERR',
    focus:
      '入口、状态、颜色、文案、选择联动、修复/删除/转从动、undo/取消。',
  },
];

const FOCUS = {
  'SK-C08':
    '椭圆：激活/三点或中心+轴序列、默认长/短轴、预览、约束/推断、DOF、退化（零轴/重合焦点）、编辑/重开。',
  'SK-C09':
    '椭圆弧：激活、起点/终点/方向、参数范围、约束/推断、退化、编辑/重开。',
  'SK-C13':
    '圆锥曲线：Onshape conic 定义/控制点/rho、选择序列、默认、预览、约束/推断、退化/失败；FreeCAD 无 conic，必须 live。',
  'SK-C16':
    '样条：控制点数量/阶数、切线手柄、闭合/周期、预览、约束、编辑/重开。',
  'SK-C17':
    'Bezier：最大阶数（Onshape 规则）、控制点、闭合限制、预览、编辑、失败提示。',
  'SK-C18':
    '样条控制点创建模式：入口、控制点/切线、与普通样条差异、默认、编辑；FreeCAD 仅参考。',
  'SK-C20':
    '文本：文本对话框、字体/大小/对齐/方向、250 字符限制、轮廓/求解行为、放置/编辑、失败；FreeCAD 无等价，必须 live。',
  'SK-C21':
    '槽：直线/弧/线链/混合/整圆等模式、选择序列、默认宽度、约束/尺寸、退化、编辑。',
  'SK-E08':
    '草图阵列：线性/圆周、实例数/间距/角度/closed、>10 预览规则、参数化关系（是否可编辑实例）、undo；FreeCAD 独立副本不是规范。',
  'SK-E09':
    '变换：平移/旋转/缩放、基点/轴、副本/原对象、约束/尺寸、undo。',
  'SK-K10':
    '法向：可选实体/曲线、选择顺序、glyph、求解/诊断、失败；FreeCAD 无等价，必须 live。',
  'SK-K14':
    '曲率：连续条件/G1-G3、可选实体、glyph、求解/诊断、失败；FreeCAD 无等价，必须 live。',
  'SK-K15':
    'Flow：连续/流条件、可选实体、glyph、求解/诊断、失败；FreeCAD 无等价，必须 live。',
  'SK-K16':
    '自动推断：触发条件（水平/垂直/相切/重合/等长/中点等）、吸附提示、Shift 抑制、自动约束设置、关闭后差异、provenance。',
  'SK-K17':
    '交点：选择两条曲线/边、生成点/约束、外部引用、失败/退化、glyph。',
  'SK-D05':
    '弧长：拾取、值/单位/负值、放置、驱动/从动、过定义。',
  'SK-D06':
    '样条点间距：点对选择、值/单位、驱动/从动、放置、失败。',
  'SK-D07':
    '草图到平面：选择草图实体/平面、值/单位/负值、驱动/从动、放置。',
  'SK-D08':
    '中心线尺寸：中心线创建/选择、尺寸行为、驱动/从动、放置。',
  'SK-D10':
    '驱动/从动+公差/单位/负值：9 类尺寸的驱动切换、单位显示、负值规则（距离/角度/线长/样条 vs 弧/半径/直径）、公差 UI、过定义自动转从动。',
  'SK-G01':
    'DOF 展示：欠/全/过颜色、状态文字、图标、选择联动、空草图。',
  'SK-G02':
    'Constraint manager：列/Type/Mode/Status 过滤、选择/删除/重命名、驱动/从动/虚拟空间、与 3D 选择联动。',
  'SK-G03':
    'Profile inspector：未闭合环/开放顶点、zoom/select、修复、与草图区域关系。',
  'SK-G04':
    '冲突/冗余/部分冗余：文案、颜色、定位、选择、删除/修复/转从动、过定义整体行为。',
  'SK-G05':
    '绘制/拖拽自动推断：触发条件、接受/拒绝、Shift 抑制、自动约束 provenance、关闭后差异。',
  'SK-G06':
    '拖拽求解：哪些点/线/圆/弧移动、约束保持、预览帧、失败/回弹、松开一次 undo、取消。',
  'SK-G07':
    'Accept-as-driven：过定义 UI、接受为从动、驱动↔从动切换、删除/修复、负值/单位/表达式；FreeCAD 无等价，必须 live。',
  'SK-G08':
    '会话分组/undo/取消：连续绘制/约束/尺寸/拖拽的 undo 粒度、取消草图是否回滚子工具、完成草图、重开。',
  'SK-G09':
    '变量/表达式/单位：变量表/Variable Studio、#引用、单位/函数/幂、错误、跨 scope、配置叠加。',
  'SK-G10':
    '外部引用/投影：模型边/面/平面、Use/Project、版本 pin、缺失/重选、方向翻转、更新。',
  'SK-G11':
    'v2 设计/持久化/编辑批：Onshape 的编辑/重开/undo/版本行为作为参照；XJ v2 切片需真实栈证据；不要用 FreeCAD 默认替代。',
};

function escapeCell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function statusMark(row) {
  const evidence = row.onshapeEvidence ?? {};
  const accepted = evidence.status === 'accepted';
  const pointer = evidence.pointer ? evidence.pointer : '—';
  const status = `${evidence.status ?? 'not-collected'} / ${row.acceptanceStatus ?? 'not-started'}`;
  return {
    check: accepted ? '[x]' : '[ ]',
    status,
    pointer,
    types: (evidence.types ?? []).join(', ') || '—',
  };
}

const lines = [];
lines.push('# W0-A Onshape 1:1 草图证据 Checklist（2026-12-08）');
lines.push('');
lines.push('> 状态：**生成物 / Planning；不是 Gate、不是能力 full、不是实现授权。**');
lines.push(`> 来源：\`docs/parity/phase1-parity-matrix.json\`（${matrix.counts.total} 行；本表只列 \`SK-*\` ${rows.length} 行）。`);
lines.push('> 规范：Onshape live 1:1；Help 只作补充；FreeCAD 只作实现参考。');
lines.push('> 不要手工改本表的状态列：更新矩阵 JSON 的 `onshapeEvidence`/`acceptanceStatus`，');
lines.push('> 然后运行 `node scripts/parity/build-onshape-w0a-checklist.mjs` 重新生成。');
lines.push('');
lines.push('## 0. 使用规则');
lines.push('');
lines.push('- 证据状态生命周期：`not-collected → captured → reviewed → accepted`；只有 `accepted` 可支撑 `F`。');
lines.push('- 原始 DOM/截图/行为 trace/几何 oracle 留私有仓；本表/JSON 只放脱敏指针。');
lines.push('- 每行至少采：入口/默认态 → 选项/分支 → 预览 → 提交/取消 → 失败 → undo/重做 → 树/持久化。');
lines.push('- 无法采集时登记 `blocked-evidence`（原因/替代），**不得用 FreeCAD 补洞**。');
lines.push('- `accepted` 不等于 `F`：仍需玄镜 E0–E5（E3 UI/行为、E4 几何、E5 失败/undo/冷开）。');
lines.push('');
lines.push('### 首批优先级（FreeCAD 无等价/缺口，必须 live）');
lines.push('');
lines.push('`SK-C08` 椭圆、`SK-C09` 椭圆弧、`SK-C13` conic、`SK-C18` 控制点、`SK-C20` 文本、');
lines.push('`SK-K10` 法向、`SK-K14` 曲率、`SK-K15` flow、`SK-K16` 自动推断、`SK-D05` 弧长、');
lines.push('`SK-D06` 样条点间距、`SK-D07` 草图到平面、`SK-D08` 中心线、`SK-G02` 约束管理器、');
lines.push('`SK-G03` Profile inspector、`SK-G06` 拖拽、`SK-G07` accept-as-driven、`SK-G11` v2 持久化。');
lines.push('');

const summary = [];
for (const family of FAMILIES) {
  const familyRows = rows.filter((row) => row.id.startsWith(family.prefix));
  const counts = { 'not-collected': 0, captured: 0, reviewed: 0, accepted: 0 };
  for (const row of familyRows) {
    const status = row.onshapeEvidence?.status ?? 'not-collected';
    if (counts[status] === undefined) counts[status] = 0;
    counts[status] += 1;
  }
  summary.push({
    title: family.title,
    total: familyRows.length,
    counts,
  });
}
lines.push('## 1. 进度总览');
lines.push('');
lines.push('| 家族 | 行数 | not-collected | captured | reviewed | accepted |');
lines.push('|---|---:|---:|---:|---:|---:|');
for (const entry of summary) {
  lines.push(
    `| ${entry.title} | ${entry.total} | ${entry.counts['not-collected'] ?? 0} | ` +
      `${entry.counts.captured ?? 0} | ${entry.counts.reviewed ?? 0} | ` +
      `${entry.counts.accepted ?? 0} |`,
  );
}
lines.push(
  `| **合计** | **${rows.length}** | **${rows.filter((r) => (r.onshapeEvidence?.status ?? 'not-collected') === 'not-collected').length}** | ` +
    `**${rows.filter((r) => r.onshapeEvidence?.status === 'captured').length}** | ` +
    `**${rows.filter((r) => r.onshapeEvidence?.status === 'reviewed').length}** | ` +
    `**${rows.filter((r) => r.onshapeEvidence?.status === 'accepted').length}** |`,
);
lines.push('');

for (const family of FAMILIES) {
  const familyRows = rows.filter((row) => row.id.startsWith(family.prefix));
  lines.push(`## ${family.title}`);
  lines.push('');
  lines.push(`> 必采证据类型：${family.evidence}`);
  lines.push('');
  lines.push('| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 采集重点 | 证据状态 | 指针 | 证据类型 |');
  lines.push('|---|---|---|---|---|---|---|---|---|');
  for (const row of familyRows) {
    const mark = statusMark(row);
    const focus = FOCUS[row.id] ?? family.focus;
    lines.push(
      `| ${mark.check} | ${row.id} | ${escapeCell(row.onshapeBenchmark)} | ` +
        `${escapeCell(row.xjStatus)} | ${row.freecadLevel} | ` +
        `${escapeCell(focus)} | ${escapeCell(mark.status)} | ${escapeCell(mark.pointer)} | ` +
        `${escapeCell(mark.types === '—' ? family.evidence : mark.types)} |`,
    );
  }
  lines.push('');
}

lines.push('## 2. W0-A 完成条件');
lines.push('');
lines.push(`- ${rows.length} 行全部至少 \`reviewed\`；准备进入 \`F\` 评审的行必须 \`accepted\`。`);
lines.push('- 每行有脱敏 pointer；blocked 行有原因/替代/owner 裁决。');
lines.push('- 关键缺口（conic/text/normal/curvature/flow/accept-as-driven/drag/inference/尺寸族）');
lines.push('  必须有 live 证据，不能以“FreeCAD 也没有/FreeCAD 这样做”作为理由。');
lines.push('- 通过后仍需玄镜 E0–E5 证据；W0-A 只证明“规范已采集/复核”，不证明实现完成。');
lines.push('');
lines.push('## 3. 生成与校验');
lines.push('');
lines.push('```bash');
lines.push('node scripts/parity/build-onshape-w0a-checklist.mjs');
lines.push('node scripts/parity/verify-phase1-parity-matrix.mjs');
lines.push('```');
lines.push('');
lines.push('> 本表不是能力账本；`accepted` 不等于 `F`；Gate/Stage/release 不变。');
lines.push('');

writeFileSync(outPath, `${lines.join('\n')}\n`, 'utf8');

console.log(
  `W0-A sketch checklist: ${rows.length} rows ` +
    `(accepted=${rows.filter((r) => r.onshapeEvidence?.status === 'accepted').length}, ` +
    `not-collected=${rows.filter((r) => (r.onshapeEvidence?.status ?? 'not-collected') === 'not-collected').length})`,
);
