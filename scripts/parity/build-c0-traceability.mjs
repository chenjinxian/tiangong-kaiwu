// C-C0: Onshape 全量能力追踪矩阵生成器（只读 registry，输出矩阵；不改产品代码）
// 运行：node scripts/parity/build-c0-traceability.mjs
import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const registryPath = path.join(root, 'docs/parity/part-studio-interface-registry.json');
const registry = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
const rows = registry.interfaces;

const tasks = (o = {}) => ({
  contract: [],
  kernel: [],
  backend: [],
  ui: [],
  solver: [],
  fine: [],
  ...o,
});

const familyDefaults = {
  S1: {
    domain: 'sketch',
    tasks: tasks({ contract: ['C-C1', 'C-C1a'], backend: ['B-C5'], ui: ['C-C3'], solver: ['N-C6'], kernel: ['N-C4'] }),
  },
  S2: {
    domain: 'sketch',
    tasks: tasks({ contract: ['C-C1', 'C-C1a'], backend: ['B-C5'], ui: ['C-C3'], solver: ['N-C6'], kernel: ['N-C4'] }),
  },
  F1: {
    domain: 'feature',
    tasks: tasks({ contract: ['C-C1'], backend: ['B-C2'], ui: ['C-C4'] }),
  },
  F2: {
    domain: 'surface-curve',
    tasks: tasks({ contract: ['C-C1'], backend: ['B-C4'], ui: ['C-C4'] }),
  },
  F3: {
    domain: 'sheet-metal-frame',
    tasks: tasks({ contract: ['C-C1'], backend: ['B-C4'], ui: ['C-C4'] }),
  },
  X: {
    domain: 'metadata',
    tasks: tasks({ contract: ['C-C1'], backend: ['B-C5'], ui: ['C-C4'] }),
  },
};

const s1Constraint = new Set([
  'Sketch/coincident', 'Sketch/concentric', 'Sketch/curvature', 'Sketch/equal',
  'Sketch/fix', 'Sketch/flow', 'Sketch/horizontal', 'Sketch/midpoint',
  'Sketch/normal', 'Sketch/parallel', 'Sketch/perpendicular', 'Sketch/pierce',
  'Sketch/symmetric', 'Sketch/tangent', 'Sketch/vertical', 'Sketch/dimension',
  'Sketch/automatic_inferencing', 'Sketch/quadrant',
]);

const kernelF1 = {
  'PartStudio/extrude': ['N-C2'],
  'PartStudio/revolve': ['N-C2'],
  'PartStudio/sweep': ['N-C2'],
  'PartStudio/loft': ['N-C2'],
  'PartStudio/thicken': ['N-C3'],
  'PartStudio/enclose': ['N-C2', 'N-C3'],
  'PartStudio/fillet': ['N-C3'],
  'PartStudio/hole': ['N-C3'],
  'PartStudio/chamfer': ['N-C3'],
  'PartStudio/shell': ['N-C3'],
  'PartStudio/draft': ['N-C3'],
  'PartStudio/body_draft': ['N-C3'],
  'PartStudio/rib': ['N-C3'],
  'PartStudio/face_blend': ['N-C3'],
  'PartStudio/external_thread': ['N-C3'],
  'PartStudio/pattern': ['N-C4'],
  'PartStudio/mirror': ['N-C4'],
  'PartStudio/boolean': ['N-C2'],
  'PartStudio/split': ['N-C2'],
  'PartStudio/transform': ['N-C4'],
  'PartStudio/decal': null,
  'PartStudio/delete_part': null,
  'PartStudio/modify_fillet': ['N-C3'],
  'PartStudio/delete_face': ['N-C3'],
  'PartStudio/move_face': ['N-C3'],
  'PartStudio/move_boundary': ['N-C3'],
  'PartStudio/replace_face': ['N-C3'],
  'PartStudio/plane': null,
  'PartStudio/helix': ['N-C4'],
  'PartStudio/mate_connector': null,
  'PartStudio/derived': null,
  'PartStudio/composite_part': null,
  'PartStudio/add_custom_features': null,
};

const kernelF2 = {
  'PartStudio/boundary_surface': ['N-C2'],
  'PartStudio/fill': ['N-C2'],
  'PartStudio/offset_surface': ['N-C3'],
  'PartStudio/constrained_surface': ['N-C2'],
  'PartStudio/ruled_surface': ['N-C2'],
  'PartStudio/mutual_trim': ['N-C2'],
  'PartStudio/curve_pattern': ['N-C4'],
  'PartStudio/3d_fit_spline': ['N-C4'],
  'PartStudio/bridging_curve': ['N-C4'],
  'PartStudio/composite_curve': ['N-C4'],
  'PartStudio/edit_curve': ['N-C4'],
  'PartStudio/intersection_curve': ['N-C4'],
  'PartStudio/isocline': ['N-C4'],
  'PartStudio/isoparametric_curve': ['N-C4'],
  'PartStudio/offset_curve': ['N-C4'],
  'PartStudio/projected_curve': ['N-C4'],
  'PartStudio/routing_curve': ['N-C4'],
  'PartStudio/trim_curve': ['N-C4'],
};

const kernelF3 = {
  'PartStudio/sheet_metal_model': ['N-C4'],
  'PartStudio/sheet_metal_bend': ['N-C4'],
  'PartStudio/sheet_metal_bend_relief': ['N-C4'],
  'PartStudio/sheet_metal_corner': ['N-C4'],
  'PartStudio/sheet_metal_corner_break': ['N-C4'],
  'PartStudio/sheet_metal_flange': ['N-C4'],
  'PartStudio/sheet_metal_form': ['N-C4'],
  'PartStudio/sheet_metal_hem': ['N-C4'],
  'PartStudio/sheet_metal_jog': ['N-C4'],
  'PartStudio/sheet_metal_joint': ['N-C4'],
  'PartStudio/sheet_metal_loft': ['N-C4'],
  'PartStudio/sheet_metal_make_joint': ['N-C4'],
  'PartStudio/sheet_metal_tab': ['N-C4'],
  'PartStudio/sheet_metal_table': ['N-C4'],
  'PartStudio/finish_sheet_metal_model': ['N-C4'],
  'PartStudio/flex_pcb_model': null,
  'PartStudio/finish_flex_pcb_model': null,
  'PartStudio/frame': ['N-C2'],
  'PartStudio/frame_trim': ['N-C2'],
  'PartStudio/gusset': ['N-C2'],
  'PartStudio/end_cap': ['N-C2'],
  'PartStudio/cut_list': ['N-C2'],
};

const backendOverrides = {
  'PartStudio/decal': ['B-C9'],
  'PartStudio/delete_part': ['B-C8'],
  'PartStudio/mate_connector': ['B-C10'],
  'PartStudio/derived': ['B-C5'],
  'PartStudio/composite_part': ['B-C5'],
  'PartStudio/external_thread': ['B-C3'],
  'PartStudio/modify_fillet': ['B-C3'],
  'PartStudio/delete_face': ['B-C3'],
  'PartStudio/move_face': ['B-C3'],
  'PartStudio/replace_face': ['B-C3'],
  'PartStudio/fillet': ['B-C3'],
  'PartStudio/chamfer': ['B-C3'],
  'PartStudio/shell': ['B-C3'],
  'PartStudio/draft': ['B-C3'],
  'PartStudio/body_draft': ['B-C3'],
  'PartStudio/rib': ['B-C3'],
  'PartStudio/face_blend': ['B-C3'],
  'PartStudio/thicken': ['B-C3'],
  'Sketch/wrap': ['B-C5'],
  'PartStudio/variable': ['B-C5'],
  'PartStudio/query_variable': ['B-C5'],
  'PartStudio/tag': ['B-C1'],
  'PartStudio/variable_table': ['B-C5'],
};

const uiOverrides = {
  'PartStudio/decal': ['C-C7'],
  'PartStudio/delete_part': ['C-C6'],
  'PartStudio/mate_connector': ['C-C8'],
  'PartStudio/derived': ['C-C8'],
  'PartStudio/composite_part': ['C-C8'],
  'PartStudio/variable_table': ['C-C4'],
};

const kernelOverrides = {
  'Sketch/wrap': ['N-C3'],
  'PartStudio/query_variable': ['N-C4'],
  'PartStudio/pattern': ['N-105'],
  'PartStudio/mirror': null,
  'PartStudio/transform': null,
  'PartStudio/derived': null,
  'PartStudio/composite_part': null,
  'PartStudio/tag': null,
  'PartStudio/variable': null,
  'PartStudio/variable_table': null,
};

const scopeStatus = {
  'PartStudio/add_custom_features': 'excluded',
  'PartStudio/flex_pcb_model': 'excluded',
  'PartStudio/finish_flex_pcb_model': 'excluded',
};

const notes = {
  'PartStudio/enclose': 'B-145（B-C2）/C-C4。',
  'PartStudio/body_draft': 'B-148（B-C3）/C-C4。',
  'PartStudio/external_thread': 'B-149（B-C3；N-136 blocked-license）/C-C4；Legal 前 fail-closed。',
  'PartStudio/plane': 'B-146（B-C2；无内核 op）/C-C4。',
  'PartStudio/helix': 'B-147（B-C2；N-130 曲线）/C-C4。',
  'PartStudio/flex_pcb_model': 'D13：排除本期；后续单独立项。',
  'PartStudio/finish_flex_pcb_model': 'D13：排除本期；后续单独立项。',
  'PartStudio/add_custom_features': 'FeatureScript 排除（D11 #6）。',
  'PartStudio/mate_connector': 'Part Studio 输出；B-C10/C-C8。',
  'PartStudio/derived': 'B-125（B-C5）/C-C8（派生/在上下文）。',
  'PartStudio/composite_part': 'B-124（B-C5）/C-C8（复合件）。',
  'PartStudio/decal': 'B-C9/C-C7（材质/外观；D12 iTwin WebGL）。',
  'PartStudio/delete_part': 'B-C8/C-C6（body 编辑）。',
  'PartStudio/tag': '元数据；B-C1/C-C4。',
  'PartStudio/variable_table': '变量表 UI；B-C5/C-C4。',
  'Sketch/wrap': 'N-C3 HLC（wrap）；B-C5/C-C3。',
};

const noKernelNeeded = new Set([
  'Sketch/dimension', 'Sketch/automatic_inferencing', 'Sketch/quadrant',
  'PartStudio/decal', 'PartStudio/delete_part', 'PartStudio/plane',
  'PartStudio/mate_connector', 'PartStudio/derived', 'PartStudio/composite_part',
  'PartStudio/mirror', 'PartStudio/transform',
  'PartStudio/variable', 'PartStudio/tag', 'PartStudio/variable_table',
]);

const results = [];
for (const r of rows) {
  const base = familyDefaults[r.family];
  if (!base) throw new Error(`unknown family ${r.family} for ${r.interfaceId}`);
  const t = tasks(base.tasks);
  if (r.family === 'S1' && s1Constraint.has(r.interfaceId)) {
    t.kernel = [];
    t.solver = ['N-C6'];
  }
  if (r.family === 'S1' && !s1Constraint.has(r.interfaceId)) {
    t.kernel = ['N-C4'];
    t.solver = ['N-C6'];
  }
  if (r.family === 'F1') t.kernel = kernelF1[r.interfaceId] ?? [];
  if (r.family === 'F2') t.kernel = kernelF2[r.interfaceId] ?? [];
  if (r.family === 'F3') t.kernel = kernelF3[r.interfaceId] ?? [];
  if (Object.prototype.hasOwnProperty.call(kernelOverrides, r.interfaceId)) {
    const v = kernelOverrides[r.interfaceId];
    t.kernel = v === null ? [] : v;
  }
  t.backend = backendOverrides[r.interfaceId] ?? t.backend;
  t.ui = uiOverrides[r.interfaceId] ?? t.ui;
  if (r.family === 'X' && r.interfaceId === 'PartStudio/query_variable') t.kernel = ['N-C4'];
  if (r.family === 'X' && r.interfaceId === 'PartStudio/variable_table') t.kernel = [];
  if (r.family === 'X' && r.interfaceId === 'PartStudio/variable') t.kernel = [];
  if (r.family === 'X' && r.interfaceId === 'PartStudio/tag') t.kernel = [];

  let status = 'covered';
  if (scopeStatus[r.interfaceId]) status = scopeStatus[r.interfaceId];
  if (status === 'covered' && t.kernel.length === 0 && !noKernelNeeded.has(r.interfaceId)
      && ['F1', 'F2', 'F3'].includes(r.family)) {
    status = 'gap';
  }

  results.push({
    id: r.interfaceId,
    family: r.family,
    domain: base.domain,
    name: r.name,
    scope: status,
    tasks: t,
    acceptance: r.acceptance?.normal?.[0] ?? '',
    evidenceStatus: r.evidenceStatus ?? '',
    note: notes[r.interfaceId] ?? '',
  });
}

const extra = [
  {
    id: 'FT-READ', family: 'TREE', domain: 'feature-tree',
    name: 'FeatureTree/history tree 读取与状态（9 类/5 态、ports、typed rows）',
    scope: 'covered', tasks: tasks({ contract: ['C-C1a'], kernel: ['N-C1'], backend: ['B-C1a'], ui: ['C-C2a'] }),
    acceptance: '行/端口/身份/状态只读 e2e', evidenceStatus: 'planned', note: '',
  },
  {
    id: 'FT-EDIT', family: 'TREE', domain: 'feature-tree',
    name: '特征树编辑（reorder/rollback/suppress/rename/delete/copy-paste/group/folder/dependency repair）',
    scope: 'covered', tasks: tasks({ contract: ['C-C1a'], backend: ['B-C1a'], ui: ['C-C2a'], fine: ['C-026', 'B-017', 'C-027'] }),
    acceptance: '每操作 undo/零写 e2e', evidenceStatus: 'planned', note: '',
  },
  {
    id: 'EDIT-FEATURE', family: 'EDIT', domain: 'modeling-edit',
    name: '编辑特征/重定义/参数编辑/依赖修复',
    scope: 'covered', tasks: tasks({ contract: ['C-C1a'], backend: ['B-C8'], ui: ['C-C6'], fine: ['C-028', 'B-018'] }),
    acceptance: '编辑→重建→undo e2e', evidenceStatus: 'planned', note: '',
  },
  {
    id: 'EDIT-BODY', family: 'EDIT', domain: 'modeling-edit',
    name: 'delete/copy/move body',
    scope: 'covered', tasks: tasks({ contract: ['C-C1a'], backend: ['B-C8'], ui: ['C-C6'] }),
    acceptance: 'body 操作 e2e', evidenceStatus: 'planned', note: '',
  },
  {
    id: 'VIEW-STATE', family: 'EDIT', domain: 'modeling-edit',
    name: 'hide/show/isolate/section',
    scope: 'covered', tasks: tasks({ backend: ['B-C8'], ui: ['C-C6'] }),
    acceptance: '视图状态 e2e（不进设计事实源）', evidenceStatus: 'planned', note: '',
  },
  {
    id: 'SELECT-MEASURE', family: 'EDIT', domain: 'modeling-edit',
    name: 'selection/query/measure（含质量属性）',
    scope: 'covered', tasks: tasks({ backend: ['B-C8'], kernel: ['N-C4'], ui: ['C-C6'] }),
    acceptance: '选择/测量 e2e', evidenceStatus: 'planned', note: '',
  },
  {
    id: 'CONFIG-PS', family: 'CONFIG', domain: 'configuration',
    name: 'Part Studio configurations/配置表/切换',
    scope: 'covered', tasks: tasks({ contract: ['C-C1'], backend: ['B-C10'], ui: ['C-C8'], fine: ['B-020', 'C-036'] }),
    acceptance: '配置切换 e2e；不写几何', evidenceStatus: 'planned', note: '',
  },
  {
    id: 'CONFIG-ASM', family: 'CONFIG', domain: 'configuration',
    name: 'Assembly configurations',
    scope: 'covered', tasks: tasks({ contract: ['C-C1'], backend: ['B-C10'], ui: ['C-C8'] }),
    acceptance: '装配配置 e2e', evidenceStatus: 'planned', note: '',
  },
  {
    id: 'MATERIAL-APPEARANCE', family: 'RENDER', domain: 'material',
    name: 'Material/Appearance（body/face 材质、外观库）',
    scope: 'covered', tasks: tasks({ contract: ['C-C1'], backend: ['B-C9'], ui: ['C-C7'], fine: ['B-019', 'C-029'] }),
    acceptance: '材质应用 e2e', evidenceStatus: 'planned', note: 'D12：iTwin WebGL。',
  },
  {
    id: 'RENDER-ITWIN', family: 'RENDER', domain: 'render',
    name: 'Render（iTwin WebGL 视口渲染/截图）',
    scope: 'covered', tasks: tasks({ ui: ['C-C7'] }),
    acceptance: '视口渲染/截图 e2e', evidenceStatus: 'planned', note: 'D12：不做离线/DanQing。',
  },
  {
    id: 'INCONTEXT', family: 'CONTEXT', domain: 'in-context',
    name: 'In-context/Derived/Composite',
    scope: 'covered', tasks: tasks({ contract: ['C-C1'], backend: ['B-C10'], ui: ['C-C8'] }),
    acceptance: '派生/复合/在上下文 e2e', evidenceStatus: 'planned', note: '',
  },
  {
    id: 'MBD-DIM', family: 'MBD', domain: 'mbd-pmi',
    name: 'MBD 尺寸标注',
    scope: 'covered', tasks: tasks({ contract: ['C-C1'], backend: ['B-C4'], ui: ['C-C4'] }),
    acceptance: '尺寸标注 e2e', evidenceStatus: 'planned', note: '',
  },
  {
    id: 'MBD-TOL', family: 'MBD', domain: 'mbd-pmi',
    name: 'MBD 公差',
    scope: 'covered', tasks: tasks({ contract: ['C-C1'], backend: ['B-C4'], ui: ['C-C4'] }),
    acceptance: '公差 e2e', evidenceStatus: 'planned', note: '',
  },
  {
    id: 'MBD-ANNOT', family: 'MBD', domain: 'mbd-pmi',
    name: 'MBD 注释/符号',
    scope: 'covered', tasks: tasks({ contract: ['C-C1'], backend: ['B-C4'], ui: ['C-C4'] }),
    acceptance: '注释/符号 e2e', evidenceStatus: 'planned', note: '',
  },
  {
    id: 'ASM-INSTANCE', family: 'ASM', domain: 'assembly',
    name: '装配实例/occurrence/变换',
    scope: 'covered', tasks: tasks({ contract: ['C-C1'], backend: ['B-C6'], ui: ['C-C5'] }),
    acceptance: '装配实例 e2e', evidenceStatus: 'planned', note: '详细 Assembly registry 见 C-002。',
  },
  {
    id: 'ASM-MATE', family: 'ASM', domain: 'assembly',
    name: 'Mate/relations（10 类 + coupling）',
    scope: 'covered', tasks: tasks({ contract: ['C-C1'], backend: ['B-C6'], ui: ['C-C5'], solver: ['N-C6'] }),
    acceptance: 'Mate/闭环 e2e', evidenceStatus: 'planned', note: 'SolverCore 3D。',
  },
  {
    id: 'ASM-BOM', family: 'ASM', domain: 'assembly',
    name: 'BOM',
    scope: 'covered', tasks: tasks({ contract: ['C-C1'], backend: ['B-C6'], ui: ['C-C5'] }),
    acceptance: 'BOM e2e', evidenceStatus: 'planned', note: '',
  },
  {
    id: 'ASM-INTERFERENCE', family: 'ASM', domain: 'assembly',
    name: '干涉/间隙',
    scope: 'covered', tasks: tasks({ backend: ['B-C6'], kernel: ['N-C4'], ui: ['C-C5'] }),
    acceptance: '干涉/间隙 e2e', evidenceStatus: 'planned', note: '',
  },
  {
    id: 'DRAWING', family: 'OTHER', domain: 'drawing',
    name: 'Drawing/工程图',
    scope: 'deferred', tasks: tasks(), acceptance: '', evidenceStatus: 'deferred',
    note: '暂缓（D2/D11 #7）。',
  },
  {
    id: 'FEATURESCRIPT', family: 'OTHER', domain: 'featurescript',
    name: 'FeatureScript 自定义特征',
    scope: 'excluded', tasks: tasks(), acceptance: '', evidenceStatus: 'excluded',
    note: '排除（D11 #6）。',
  },
  {
    id: 'PDM-RELEASE', family: 'OTHER', domain: 'pdm',
    name: 'PDM/Release',
    scope: 'out-of-scope', tasks: tasks(), acceptance: '', evidenceStatus: 'out-of-scope',
    note: '不在本期（D2）。',
  },
];

const all = [...results, ...extra];
const summary = {
  registryRows: rows.length,
  covered: all.filter((x) => x.scope === 'covered').length,
  gap: all.filter((x) => x.scope === 'gap').length,
  excluded: all.filter((x) => x.scope === 'excluded').length,
  excludedPending: all.filter((x) => x.scope === 'excluded-pending').length,
  deferred: all.filter((x) => x.scope === 'deferred').length,
  outOfScope: all.filter((x) => x.scope === 'out-of-scope').length,
  total: all.length,
};
const byFamily = {};
for (const x of all) {
  byFamily[x.family] ??= { total: 0, covered: 0, gap: 0, excluded: 0, excludedPending: 0, deferred: 0, outOfScope: 0 };
  const b = byFamily[x.family];
  b.total++;
  if (x.scope === 'covered') b.covered++;
  else if (x.scope === 'gap') b.gap++;
  else if (x.scope === 'excluded') b.excluded++;
  else if (x.scope === 'excluded-pending') b.excludedPending++;
  else if (x.scope === 'deferred') b.deferred++;
  else if (x.scope === 'out-of-scope') b.outOfScope++;
}
const gaps = all.filter((x) => x.scope === 'gap');
const pending = all.filter((x) => x.scope === 'excluded-pending');

const outDir = path.join(root, 'docs/parity');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(
  path.join(outDir, 'c0-capability-traceability-matrix.json'),
  JSON.stringify({ schemaVersion: 1, generatedAt: new Date().toISOString(), source: registry.source, summary, byFamily, gaps, pending, rows: all }, null, 2),
  'utf8'
);

const md = [];
md.push('# C-C0 Onshape 全量能力追踪矩阵');
md.push('');
md.push(`> 生成：${new Date().toISOString()}；来源：\`docs/parity/part-studio-interface-registry.json\`（${rows.length} 行）+ 非注册表能力（特征树/编辑/配置/材质/在上下文/装配/MBD）。`);
md.push('> 这是 C-C0 的机器生成矩阵；**不是**实现/验收证据。任务 ID 对应工作拆分附录 A/B。');
md.push('');
md.push('## 汇总');
md.push('');
md.push('| 项 | 数量 |');
md.push('|---|---:|');
for (const [k, v] of Object.entries(summary)) md.push(`| ${k} | ${v} |`);
md.push('');
md.push('## 按 family');
md.push('');
md.push('| family | total | covered | gap | excluded | excluded-pending | deferred | out-of-scope |');
md.push('|---|---:|---:|---:|---:|---:|---:|---:|');
for (const [k, v] of Object.entries(byFamily)) {
  md.push(`| ${k} | ${v.total} | ${v.covered} | ${v.gap} | ${v.excluded} | ${v.excludedPending} | ${v.deferred} | ${v.outOfScope} |`);
}
md.push('');
md.push('## 缺口（gap）');
md.push('');
if (gaps.length === 0) md.push('- 无');
else for (const g of gaps) md.push(`- **${g.id}**（${g.family}/${g.domain}）：${g.name} — ${g.note || '无任务映射'}`);
md.push('');
md.push('## 待 Owner 决策（excluded-pending）');
md.push('');
if (pending.length === 0) md.push('- 无');
else for (const p of pending) md.push(`- **${p.id}**：${p.name} — ${p.note || '未纳入当前范围'}`);
md.push('');
md.push('## 全量矩阵');
md.push('');
md.push('| ID | family/domain | 能力 | scope | contract | kernel | backend | ui | solver | acceptance/evidence | note |');
md.push('|---|---|---|---|---|---|---|---|---|---|---|');
for (const x of all) {
  const cs = x.tasks.contract.join('<br>') || '—';
  const ks = x.tasks.kernel.join('<br>') || '—';
  const bs = x.tasks.backend.join('<br>') || '—';
  const us = x.tasks.ui.join('<br>') || '—';
  const ss = x.tasks.solver.join('<br>') || '—';
  const ev = [x.acceptance, x.evidenceStatus].filter(Boolean).join(' / ') || '—';
  md.push(`| ${x.id} | ${x.family}/${x.domain} | ${x.name} | ${x.scope} | ${cs} | ${ks} | ${bs} | ${us} | ${ss} | ${ev} | ${x.note || ''} |`);
}
fs.writeFileSync(path.join(outDir, 'C0-CAPABILITY-TRACEABILITY-MATRIX.md'), md.join('\n') + '\n', 'utf8');

console.log(JSON.stringify({ summary, byFamily, gaps: gaps.map((g) => g.id), pending: pending.map((p) => p.id) }, null, 2));
