// C-002: Onshape Assembly 能力追踪矩阵生成器（只读本地 help 分析；输出矩阵）
// 运行：node scripts/parity/build-c002-assembly-traceability.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const outDir = path.join(root, 'docs/parity');

const cap = (id, section, name, opts = {}) => ({
  id,
  section,
  name,
  scope: opts.scope ?? 'covered',
  contract: opts.contract ?? ['C-C1'],
  kernel: opts.kernel ?? [],
  backend: opts.backend ?? ['B-C6'],
  ui: opts.ui ?? ['C-C5'],
  solver: opts.solver ?? [],
  acceptance: opts.acceptance ?? '真栈 e2e + 契约/负例',
  note: opts.note ?? '',
});

const rows = [
  // 2.1 结构与实例
  cap('ASM-STRUCT', '2.1', 'Assemblies（Assembly tab/结构/子装配/实例自由度/右键操作）', { acceptance: '结构/子装配/实例 e2e' }),
  cap('ASM-INSERT', '2.1', 'Insert Parts and Assemblies（插入零件/整 PS/子装配/配置/版本）', { acceptance: '插入/版本/配置 e2e' }),
  cap('ASM-LINK', '2.1', 'Linking Documents（跨文档版本链接）', { acceptance: '链接/版本 pin e2e', note: '依赖 X-003 Hub API。' }),
  cap('ASM-UPDATEREF', '2.1', 'Updating References（更新/回退/选择性更新/图钉）', { acceptance: '引用更新/回退 e2e', note: '依赖 X-003 Hub API。' }),
  cap('ASM-INSTANCES', '2.1', 'Instances List（fix/suppress/动态抑制/质心/质量/过滤）', { acceptance: '实例列表/状态 e2e' }),

  // 2.2 标准件（待决）
  cap('ASM-STD-CONTENT', '2.2', 'Standard Content（标准件库/自动选型/插入）', { scope: 'excluded', backend: [], ui: [], acceptance: '', note: 'D14：排除本期；后续单独立项。' }),
  cap('ASM-STD-LIB', '2.2', 'Onshape Standard Content Library（ANSI/DIN/ISO/NAS/PEM/SAE）', { scope: 'excluded', backend: [], ui: [], acceptance: '', note: 'D14：排除本期。' }),
  cap('ASM-STD-CUSTOM', '2.2', 'Custom Standard Content Libraries（企业/个人自定义库）', { scope: 'excluded', backend: [], ui: [], acceptance: '', note: 'D14：排除本期。' }),

  // 2.3 BOM
  cap('ASM-BOM', '2.3', 'Bill of Materials（Structured/Flattened/子装配行为/聚合）', { acceptance: 'BOM e2e' }),
  cap('ASM-BOM-TABLE', '2.3', 'Working with the BOM Table（非几何 Items/缺失料号/抑制/排除）', { acceptance: 'BOM 表操作 e2e' }),
  cap('ASM-BOM-FORMAT', '2.3', 'BOM Table formatting（列/排序/编辑）', { acceptance: 'BOM 格式化 e2e' }),
  cap('ASM-BOM-TEMPLATE', '2.3', 'BOM Table Templates（保存/应用模板）', { acceptance: 'BOM 模板 e2e' }),

  // 2.4 配合基础
  cap('ASM-MATECONN', '2.4', 'Mate Connector（显式/隐式/Reorient/Move/Flip）', { acceptance: 'MateConnector e2e' }),
  cap('ASM-MATES', '2.4', 'Mates（两实例一个 Mate/切换类型/Offset/Limits/Solve/Animate）', { solver: ['N-C6'], acceptance: 'Mate 通用机制 e2e' }),

  // 2.5 十种配合
  cap('ASM-MATE-FASTENED', '2.5', 'Fastened Mate（0 DOF + Offset/旋转）', { solver: ['N-C6'], acceptance: 'Mate e2e' }),
  cap('ASM-MATE-REVOLUTE', '2.5', 'Revolute Mate（Rz + Limits/Offset）', { solver: ['N-C6'], acceptance: 'Mate e2e' }),
  cap('ASM-MATE-SLIDER', '2.5', 'Slider Mate（Tz + Limits/Offset）', { solver: ['N-C6'], acceptance: 'Mate e2e' }),
  cap('ASM-MATE-PLANAR', '2.5', 'Planar Mate（Tx/Ty/Rz + Offset）', { solver: ['N-C6'], acceptance: 'Mate e2e', note: 'P-14 B-153a/B-153b（Mate 2）。' }),
  cap('ASM-MATE-CYLINDRICAL', '2.5', 'Cylindrical Mate（Tz/Rz + Limits）', { solver: ['N-C6'], acceptance: 'Mate e2e' }),
  cap('ASM-MATE-PINSLOT', '2.5', 'Pin Slot Mate（Rz/Tx + X Limits）', { solver: ['N-C6'], acceptance: 'Mate e2e', note: 'P-14 B-153a/B-153b（Mate 2）。' }),
  cap('ASM-MATE-BALL', '2.5', 'Ball Mate（Rx/Ry/Rz + Limits）', { solver: ['N-C6'], acceptance: 'Mate e2e' }),
  cap('ASM-MATE-PARALLEL', '2.5', 'Parallel Mate（Tx/Ty/Tz/Rz + Limits）', { solver: ['N-C6'], acceptance: 'Mate e2e' }),
  cap('ASM-MATE-TANGENT', '2.5', 'Tangent Mate（面/边/顶点，tangent propagation）', { solver: ['N-C6'], acceptance: 'Mate e2e', note: 'P-14 B-153a/B-153b（Mate 2）。' }),
  cap('ASM-MATE-WIDTH', '2.5', 'Width Mate（Tab/Width，2 DOF）', { solver: ['N-C6'], acceptance: 'Mate e2e', note: 'P-14 B-153a/B-153b（Mate 2）。' }),

  // 2.6 装配工具
  cap('ASM-TOOL-GROUP', '2.6', 'Group（刚性组/原点相对定位）', { acceptance: 'Group e2e' }),
  cap('ASM-TOOL-SNAP', '2.6', 'Snap Mode（插入/拖动自动建 Mate）', { acceptance: 'Snap e2e' }),
  cap('ASM-TOOL-SHOWMATES', '2.6', 'Show Mates（显示/编辑配合）', { acceptance: 'Show Mates e2e' }),
  cap('ASM-TOOL-REPLICATE', '2.6', 'Replicate（按相同几何批量复制+配合）', { acceptance: 'Replicate e2e' }),
  cap('ASM-TOOL-REPLACE', '2.6', 'Replace Instance（替换实例/保留配合）', { acceptance: 'Replace e2e' }),
  cap('ASM-TOOL-LINPAT', '2.6', 'Assembly Linear Pattern', { acceptance: '线性阵列 e2e' }),
  cap('ASM-TOOL-CIRPAT', '2.6', 'Assembly Circular Pattern', { acceptance: '圆周阵列 e2e' }),
  cap('ASM-TOOL-MIRROR', '2.6', 'Assembly Mirror（Transform/Derived）', { acceptance: '镜像 e2e' }),

  // 2.7 Relations
  cap('ASM-RELATIONS', '2.7', 'Relations（Gear/Rack and Pinion/Screw/Linear）', { solver: ['N-C6'], acceptance: 'Relations e2e' }),
  cap('ASM-REL-GEAR', '2.7', 'Gear Relation（角速度比/Reverse）', { solver: ['N-C6'], acceptance: 'Relation e2e' }),
  cap('ASM-REL-RACK', '2.7', 'Rack and Pinion Relation', { solver: ['N-C6'], acceptance: 'Relation e2e' }),
  cap('ASM-REL-SCREW', '2.7', 'Screw Relation（同 Cylindrical Mate 内）', { solver: ['N-C6'], acceptance: 'Relation e2e' }),
  cap('ASM-REL-LINEAR', '2.7', 'Linear Relation（两个线性自由度按比例联动）', { solver: ['N-C6'], acceptance: 'Relation e2e', note: 'P-14 B-154a/B-154b（Relations）。' }),

  // 2.8 状态与上下文
  cap('ASM-STATE-NAMED', '2.8', 'Named Positions（DOF 值+绝对变换命名存栈）', { acceptance: 'Named Position e2e' }),
  cap('ASM-STATE-DISPLAY', '2.8', 'Display States（隐藏/可见状态具名保存）', { acceptance: 'Display State e2e' }),
  cap('ASM-CONTEXT-PS', '2.8', 'Create Part Studio in Context（在装配上下文中建 PS）', { backend: ['B-C10'], ui: ['C-C8'], acceptance: '在上下文 e2e' }),

  // 2.9 仿真（不在本期）
  cap('ASM-SIM', '2.9', 'Simulation（线性静力 FEA）', { scope: 'out-of-scope', backend: [], ui: [], solver: [], acceptance: '', note: 'D2 Out：仿真/运动学。' }),
  cap('ASM-SIM-MODAL', '2.9', 'Modal Simulation', { scope: 'out-of-scope', backend: [], ui: [], solver: [], acceptance: '', note: 'D2 Out。' }),
  cap('ASM-SIM-ASYNC', '2.9', 'Asynchronous Simulation', { scope: 'out-of-scope', backend: [], ui: [], solver: [], acceptance: '', note: 'D2 Out。' }),
  cap('ASM-SIM-RIGID', '2.9', 'Rigid Body', { scope: 'out-of-scope', backend: [], ui: [], solver: [], acceptance: '', note: 'D2 Out。' }),

  // 2.10 其他
  cap('ASM-EXPLODE', '2.10', 'Exploded Views（爆炸视图）', { acceptance: '爆炸视图 e2e' }),
  cap('ASM-VARTABLE', '2.10', 'Assembly Variable Table（装配变量表）', { backend: ['B-C10'], ui: ['C-C8'], acceptance: '装配变量 e2e' }),

  // 非 help 主题但 D11 明确纳入
  cap('ASM-CONFIG', 'D11', 'Assembly Configurations（装配配置）', { backend: ['B-C10'], ui: ['C-C8'], acceptance: '装配配置 e2e' }),
  cap('ASM-INTERFERENCE', 'D11', 'Interference/Clearance（干涉/间隙）', { kernel: ['N-C4'], acceptance: '干涉/间隙 e2e' }),
];

const summary = {
  total: rows.length,
  covered: rows.filter((r) => r.scope === 'covered').length,
  gap: rows.filter((r) => r.scope === 'gap').length,
  excluded: rows.filter((r) => r.scope === 'excluded').length,
  excludedPending: rows.filter((r) => r.scope === 'excluded-pending').length,
  outOfScope: rows.filter((r) => r.scope === 'out-of-scope').length,
};
const bySection = {};
for (const r of rows) {
  bySection[r.section] ??= { total: 0, covered: 0, pending: 0, out: 0 };
  const b = bySection[r.section];
  b.total++;
  if (r.scope === 'covered') b.covered++;
  else if (r.scope === 'excluded-pending') b.pending++;
  else if (r.scope === 'out-of-scope') b.out++;
}
const pending = rows.filter((r) => r.scope === 'excluded-pending');

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(
  path.join(outDir, 'c002-assembly-capability-matrix.json'),
  JSON.stringify({ schemaVersion: 1, generatedAt: new Date().toISOString(), summary, bySection, pending, rows }, null, 2),
  'utf8'
);

const md = [];
md.push('# C-002 Onshape Assembly 能力追踪矩阵');
md.push('');
md.push(`> 生成：${new Date().toISOString()}；来源：\`docs/research/onshape-help-analysis/sections/assemblies.md\`（46 主题）+ D11 追加能力。`);
md.push('> 机器生成矩阵；**不是**实现/验收证据。任务 ID 对应工作拆分附录 A/B。');
md.push('');
md.push('## 汇总');
md.push('');
md.push('| 项 | 数量 |');
md.push('|---|---:|');
for (const [k, v] of Object.entries(summary)) md.push(`| ${k} | ${v} |`);
md.push('');
md.push('## 按 section');
md.push('');
md.push('| section | total | covered | pending | out-of-scope |');
md.push('|---|---:|---:|---:|---:|');
for (const [k, v] of Object.entries(bySection)) md.push(`| ${k} | ${v.total} | ${v.covered} | ${v.pending} | ${v.out} |`);
md.push('');
md.push('## 待 Owner 决策（excluded-pending）');
md.push('');
if (pending.length === 0) md.push('- 无');
else for (const p of pending) md.push(`- **${p.id}**：${p.name} — ${p.note || '未纳入当前范围'}`);
md.push('');
md.push('## 全量矩阵');
md.push('');
md.push('| ID | section | 能力 | scope | contract | kernel | backend | ui | solver | acceptance | note |');
md.push('|---|---|---|---|---|---|---|---|---|---|---|');
for (const r of rows) {
  md.push(`| ${r.id} | ${r.section} | ${r.name} | ${r.scope} | ${r.contract.join('<br>') || '—'} | ${r.kernel.join('<br>') || '—'} | ${r.backend.join('<br>') || '—'} | ${r.ui.join('<br>') || '—'} | ${r.solver.join('<br>') || '—'} | ${r.acceptance || '—'} | ${r.note || ''} |`);
}
fs.writeFileSync(path.join(outDir, 'C002-ASSEMBLY-CAPABILITY-MATRIX.md'), md.join('\n') + '\n', 'utf8');

console.log(JSON.stringify({ summary, bySection, pending: pending.map((p) => p.id) }, null, 2));
