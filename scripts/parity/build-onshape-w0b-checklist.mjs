#!/usr/bin/env node
/**
 * Generate the W0-B Onshape 1:1 feature evidence checklist from the Phase 1
 * parity matrix JSON.
 *
 * The matrix JSON is the source of truth for row status/evidence; do not edit
 * the generated markdown status columns by hand. Update the JSON, then rerun.
 *
 * Usage: node scripts/parity/build-onshape-w0b-checklist.mjs
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../..', import.meta.url));
const matrixPath = resolve(root, 'docs/parity/phase1-parity-matrix.json');
const outPath = resolve(
  root,
  'docs/parity/ONSHAPE-1TO1-W0B-FEATURE-CHECKLIST-2026-12-08.md',
);

const matrix = JSON.parse(readFileSync(matrixPath, 'utf8'));
const rows = matrix.rows.filter((row) => /^F-/.test(row.id));

const FAMILY_TITLES = {
  1: '特征框架 / 树',
  2: '基础造体（Extrude/Revolve/Sweep/Loft/Thicken/Enclose）',
  3: 'Blend / Draft（Fillet/Face Blend/Chamfer/Draft/Body Draft）',
  4: '壁 / 孔 / 螺纹（Rib/Shell/Hole/External Thread）',
  5: 'Pattern / Mirror / Boolean / Split / Transform',
  6: 'Wrap / Emboss / Decal',
  7: '直接编辑（Delete Part/Face、Move/Replace Face、Modify Fillet）',
  8: '构造 / 参考（Plane/Helix/Mate Connector）',
  9: '参数化复用（Derived/Variable/Query/Composite/Tag/Custom）',
  10: '曲面 / 曲线',
  11: '钣金 / 框架 / Flex PCB',
  12: 'MBD / 材料 / 外观 / 表格',
  13: '选项 / 端条件',
  14: '输出 / ports / 多 body',
  15: '特征状态 / 重建',
  16: 'Configurations',
  17: 'Custom Features / FeatureScript',
};

const FOCUS = {
  'F-1':
    '特征入口/对话框/树/预览/OK/Cancel；feature framework 的 Onshape 1:1。',
  'F-2-01':
    'Extrude：创建类型/结果操作/六端条件（Blind/UpToNext/UpToFace/UpToPart/UpToVertex/ThroughAll）、第二方向、薄壁、拔模、merge scope、target body、预览/失败/树/body。',
  'F-2-02':
    'Revolve：实体/曲面/薄壁、轴/方向、角度/端条件、两侧、merge scope、预览/失败/树。',
  'F-2-03':
    'Sweep：profile/path、profile control（四类）、twist/scale、guide、端条件、薄壁/曲面、失败。',
  'F-2-04':
    'Loft：多截面顺序/连接、guides/path、端条件、thin/surface、closed/ruled、失败。',
  'F-2-05':
    'Thicken：曲面/面选择、厚度/方向/两侧、结果、失败；Onshape 1:1（FreeCAD Thickness 不等价）。',
  'F-2-06':
    'Enclose：封闭面组、结果、失败；FreeCAD 无等价。',
  'F-3-01':
    'Fillet：半径/宽度、Conic Rho、Curvature Magnitude、Variable/Partial/Full round、非对称、溢出、smooth corners、面/边选择、失败。',
  'F-3-02':
    'Face Blend：Rolling ball/Swept profile、hold lines、cliff edges、caps、limits、失败；FreeCAD 无等价。',
  'F-3-03':
    'Chamfer：等距/双距离/距离-角度、面/边混合、逐边 UI、partner coedge、失败。',
  'F-3-04':
    'Draft：中性面/分型线、方向、角度、tangent propagation、添加台阶面、失败。',
  'F-3-05':
    'Body Draft：整体拔模、中性面/等倾线、失败；FreeCAD 无等价。',
  'F-4-01':
    'Rib：草图线/目标零件/方向 Normal-Parallel/厚度/Draft/Extend profiles/Merge ribs、失败；FreeCAD 无等价。',
  'F-4-02':
    'Shell：移除面/厚度/方向/hollow、逐面厚度、0 距离、失败。',
  'F-4-03':
    'Hole：Simple/Counterbore/Countersink、Drilled/Clearance/Tapped/PEM、钻表/标准孔径、Tip angle、start plane、深/through、多孔、失败。',
  'F-4-04':
    'External Thread：ANSI/ISO、Size/TPI/Pitch、Blind/UpToNext、chamfer/undercut/split face、仅装饰螺纹、失败；FreeCAD 无等价。',
  'F-5-01':
    'Linear Pattern：Part/Feature/Face × New/Add/Remove/Intersect；方向/Distance/Count/Centered/第二方向/Skip/Reapply/merge scope、实例/body。',
  'F-5-02':
    'Circular Pattern：Part/Feature/Face × Result；轴/Angle/Count/Equal spacing/Centered/反向/Skip/Reapply、body。',
  'F-5-03':
    'Curve Pattern：路径（草图/边/wire）/Equal spacing-Distance/Orientation Tangent-Normal-Locked/Lock faces/Count/Skip、失败；FreeCAD 无等价。',
  'F-5-04':
    'Mirror：Part/Feature/Face × Result；plane/标准平面/Plane/MC/Reapply/Merge/无 skip、body/parts。',
  'F-5-05':
    'Boolean：Union/Subtract/Intersect、Tools/Targets、Keep tools、Subtract Offset/Offset all/Faces/Opposite/Reapply fillet、consumed、body/parts。',
  'F-5-06':
    'Split：Part/Surface/Face、平面/圆柱/MC/曲面/面工具、Keep tools/Trim boundary/Keep both sides/投影方向、body/ports。',
  'F-5-07':
    'Transform：Translate line/distance/XYZ、MC、Rotate、Copy in place、Scale uniform/XYZ、copy、body。',
  'F-6-01':
    'Wrap：面/草图区域→圆柱/圆锥；Angle/U/V；Solid New/Add/Remove/Intersect+厚度/Trim/anchor/Merge；Surface；Split；失败；FreeCAD 无等价。',
  'F-6-02':
    'Emboss：入口/文本/轮廓/深度/结果/预览/失败/树；仓内 Help 无页面，必须 live 采集；FreeCAD 无等价。',
  'F-6-03':
    'Decal：图片 Current/Other/Libraries/Import、PNG/JPG/GIF/BMP/4096、平面/圆柱面、Angle/Angle opposite/U/V、Placement origin/9 点/Horizontal reference、aspect/Width/Height、透明、非几何、失败。',
  'F-7-01':
    'Delete Part：入口/多选/复合件 Dissolve-Ignore/Feature list/Parts/颜色/undo/失败。',
  'F-7-02':
    'Delete Face：Heal/Cap/Leave open/Delete fillet faces/Create Selection/曲面化/失败；blocked-kernel；FreeCAD Defeaturing 仅参考。',
  'F-7-03':
    'Move Face：Offset/Translate/Rotate、Blind/UpToEntity、方向 MC/轴/边/面法向、Offset distance、Reapply fillet、失败；FreeCAD 无等价。',
  'F-7-04':
    'Replace Face：replace/with、Offset distance、Flip alignment、多面/曲面、失败；FreeCAD 无等价。',
  'F-7-05':
    'Modify Fillet：Change radius/Remove fillet/Reapply fillet/多圆角交汇、失败；FreeCAD 无等价。',
  'F-8-01':
    'Plane：8 类型 Offset/Plane point/Line angle/Point normal/Three point/Mid plane/Curve point/Tangent；基础实体 Plane/Point/Line；Flip normal/类型记忆/Size/Section/显隐/失败。',
  'F-8-02':
    'Helix：Cylinder-Cone/Axis/Circle；Turns/Pitch/Turns and pitch；Start angle-point；Height/End point；Computed revolutions/Rounding；Target；CW/CCW；Start/End radius；不消耗；失败。',
  'F-8-03':
    'Mate Connector：On entity/Between entities；推理点/Shift 锁定；Primary/Secondary axis；Realign/Move/Rotate/Flip/Reorient；Owner/Attachment；显隐/快捷键；Part Studio 复用/消费。',
  'F-9-01':
    'Derived：对象/同-其他文档/版本/released/搜索/过滤；Placement origin/MC/Base MC；Include MC-properties；子特征；版本链接/更新/单向/无环/不可重复/失败。',
  'F-9-02':
    'Variable：Variable Studio/文档级 vs per-PS；Assigned/Measured；CSV；#/表达式/自动补全/数组/即时创建/Update all/Feature 位置/失败。',
  'F-9-03':
    'Query Variable：Created-Owned by/准则/All bodies/Edge convexity/Adjacent-Shared；Evaluate on use/Show；附加查询 Union-Subtract-Intersection；空/首个有效/失败。',
  'F-9-04':
    'Composite Part：closed/open/成员消耗/MC 所有权/元数据/release/export/BOM/Dissolve-Ignore/显隐/失败。',
  'F-9-05':
    'Tag：Frame/Form/PCB holes/Standard Content/唯一性/Cut list 列/性能提示/失败。',
  'F-9-06':
    'Add Custom Features：P2/out-of-scope；仅记录边界，不实现 FeatureScript 运行时/沙箱。',
  'F-10-01':
    'Surface 7：Offset/Boundary 7 条件/Fill 每边连续性+Guides/Move Boundary End+Maintain/Ruled 4 类型+corner+overrides/Mutual Trim/Constrained points-mesh+Tolerance+Optimize+Deviation；失败。',
  'F-10-02':
    'Curve 11：Projected/3D Fit/Bridging G0-G3/Composite/Intersection/Trim-Extend/Isocline/Offset Geodesic-Euclidean+Scope/Isoparametric/Edit Approximate-Elevate-Planarize-Control/Routing points-CSV-bend-target length-table；失败。',
  'F-11-01':
    'Sheet Metal：Model Convert/Extrude/Thicken；父特征/Finish；K 0.45/BA/BD/Rolled 0.5；Corner 6 型/Bend relief 3 型；14 工具；Rip/Bend 表/flat pattern/表编辑生成 Modify joint；失败。',
  'F-11-02':
    'Frames：profile 库/Current-Other-Libraries/path/align/lock/merge/angle/corner/override/limit；Frame Trim/Gusset/End cap/Cut list/复合零件/表 override；失败。',
  'F-11-03':
    'Flex PCB：Convert/Extrude/Thicken；Default K 0（Part Studio）/0.5（PCB Studio）；Finish Unfold all-selected-none/hold wall/PCB part/删除 flat；失败。',
  'F-12-01':
    'MBD/PMI：Tolerance options 11 类型/Fit/ANSI-ISO；Datum/Dimension/GTol/Weld/对齐；Inspection 表/过滤/高亮/Copy link/CSV；默认公差库 ISO 2768；面-only/同零件/派生只读/Hole 单组；STEP 导出许可边界；失败。',
  'F-12-02':
    'Materials/Appearance：五级外观/颜色-透明-tessellation/Appearances/Add face/pattern/导入/配置；Material Library-Custom 8 属性/CSV/官方库/质量属性/零质量/共享；失败。',
  'F-12-03':
    'Tables：Hole Table 自动更新/高亮/Copy/列；Variable Table 标识符/类型/Variable Studio/同名覆盖/引用；Inspection Table 投影；Custom Tables P2 依赖。',
  'F-13-01':
    '创建类型/结果操作/端条件矩阵：Solid/Surface/Thin、New/Add/Remove/Intersect、六端条件、第二端/薄壁/merge；21 FeatureType 表单/默认/失败码。',
  'F-14-01':
    '输出/ports/多输出/多 body/merge scope/consumed：portId/kind/cardinality/role/单生产者；split/mirror/pattern/boolean 端口与下游选择；旧单输出兼容。',
  'F-15-01':
    '特征状态/重建：rollback/suppression/dynamic suppress/pause/Final/fault/pending/状态优先级/失败/重建时间/树。',
  'F-16-01':
    'Configurations：List/Checkbox/Configuration variable 5 类型/Default/Configure features/参数列/Configured properties/Exclude/part number；动态抑制/checkbox↔expression；Visibility/Option rules/Input propagation；插入实例/pattern seed/Select same；Variable Studio 配置/不可发布；失败。',
  'F-17-01':
    'FeatureScript/Custom Features：P2/out-of-scope；Feature Studio/Custom Features/Custom Tables/链接/发布/沙箱均不实现、不占位；未知自定义特征/表 fail-closed。',
};

const DEFAULT_FOCUS =
  '入口/对话框字段顺序/默认/单位/禁用/条件；创建类型/结果操作/端条件/第二方向/薄壁/merge scope；预览/OK/Cancel/失败/undo；树/body/几何 oracle。';

function escapeCell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ');
}

function familyKey(row) {
  const match = row.id.match(/^F-(\d+)/);
  return match ? match[1] : '?';
}

function statusMark(row) {
  const evidence = row.onshapeEvidence ?? {};
  const accepted = evidence.status === 'accepted';
  return {
    check: accepted ? '[x]' : '[ ]',
    status: `${evidence.status ?? 'not-collected'} / ${row.acceptanceStatus ?? 'not-started'}`,
    pointer: evidence.pointer ? evidence.pointer : '—',
    types: (evidence.types ?? []).join(', '),
  };
}

const lines = [];
lines.push('# W0-B Onshape 1:1 特征证据 Checklist（2026-12-08）');
lines.push('');
lines.push('> 状态：**生成物 / Planning；不是 Gate、不是能力 full、不是实现授权。**');
lines.push(`> 来源：\`docs/parity/phase1-parity-matrix.json\`（${matrix.counts.total} 行；本表只列 \`F-*\` 53 行）。`);
lines.push('> 规范：Onshape live 1:1；Help 只作补充；FreeCAD 只作实现参考。');
lines.push('> 不要手工改本表的状态列：更新矩阵 JSON 的 `onshapeEvidence`/`acceptanceStatus`，');
lines.push('> 然后运行 `node scripts/parity/build-onshape-w0b-checklist.mjs` 重新生成。');
lines.push('');
lines.push('## 0. 使用规则');
lines.push('');
lines.push('- 证据状态：`not-collected → captured → reviewed → accepted`；只有 `accepted` 可支撑 `F`。');
lines.push('- 每行至少采：入口/默认态 → 选项/分支/端条件 → 预览 → 提交/取消 → 失败 → undo/重做 → 树/body/持久化。');
lines.push('- 原始 DOM/截图/行为 trace/质量属性留私有仓；本表/JSON 只放脱敏指针。');
lines.push('- 无法采集登记 `blocked-evidence`；**不得用 FreeCAD 补洞**。');
lines.push('- `accepted` 不等于 `F`：仍需玄镜 E0–E5（E2 真栈、E3 UI/行为、E4 几何、E5 失败/undo/冷开）。');
lines.push('');
lines.push('### 首批优先级（FreeCAD 无等价/结构缺口）');
lines.push('');
lines.push('`F-2-05` Thicken、`F-2-06` Enclose、`F-3-02` Face Blend、`F-3-05` Body Draft、');
lines.push('`F-4-01` Rib、`F-4-04` External Thread、`F-5-03` Curve Pattern、`F-6-*` Wrap/Emboss/Decal、');
lines.push('`F-7-03/04/05` Move/Replace/Modify、`F-9-*` Derived/Query/Composite/Tag、');
lines.push('`F-10-*` 曲面/曲线、`F-11-*` 钣金/框架/Flex、`F-12-*` MBD/材料/表格、');
lines.push('`F-16-01` Configurations。');
lines.push('');

const familyKeys = [...new Set(rows.map(familyKey))].sort(
  (a, b) => Number(a) - Number(b),
);
const summary = familyKeys.map((key) => {
  const familyRows = rows.filter((row) => familyKey(row) === key);
  const counts = { 'not-collected': 0, captured: 0, reviewed: 0, accepted: 0 };
  for (const row of familyRows) {
    const status = row.onshapeEvidence?.status ?? 'not-collected';
    counts[status] = (counts[status] ?? 0) + 1;
  }
  return { key, title: FAMILY_TITLES[key] ?? `F-${key}`, total: familyRows.length, counts };
});

lines.push('## 1. 进度总览');
lines.push('');
lines.push('| 家族 | 行数 | not-collected | captured | reviewed | accepted |');
lines.push('|---|---:|---:|---:|---:|---:|');
for (const entry of summary) {
  lines.push(
    `| F-${entry.key} ${entry.title} | ${entry.total} | ${entry.counts['not-collected'] ?? 0} | ` +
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

for (const entry of summary) {
  const familyRows = rows.filter((row) => familyKey(row) === entry.key);
  lines.push(`## F-${entry.key} ${entry.title}`);
  lines.push('');
  lines.push('> 必采证据类型：OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO');
  lines.push('');
  lines.push('| 完成 | ID | Onshape 基准 | XJ 现状 | FC 参考 | 阶段 | 采集重点 | 证据状态 | 指针 | 证据类型 |');
  lines.push('|---|---|---|---|---|---|---|---|---|---|');
  for (const row of familyRows) {
    const mark = statusMark(row);
    const focus = FOCUS[row.id] ?? DEFAULT_FOCUS;
    lines.push(
      `| ${mark.check} | ${row.id} | ${escapeCell(row.onshapeBenchmark)} | ` +
        `${escapeCell(row.xjStatus)} | ${row.freecadLevel} | ${escapeCell(row.phase)} | ` +
        `${escapeCell(focus)} | ${escapeCell(mark.status)} | ${escapeCell(mark.pointer)} | ` +
        `${escapeCell(mark.types === '' ? 'OS-UI / OS-DEF / OS-BEH / OS-ERR / OS-GEO' : mark.types)} |`,
    );
  }
  lines.push('');
}

lines.push('## 2. W0-B 完成条件');
lines.push('');
lines.push('- 53 行全部至少 `reviewed`；准备进入 `F` 评审的行必须 `accepted`。');
lines.push('- 每行有脱敏 pointer；blocked 行有原因/替代/owner 裁决。');
lines.push('- 无等价/结构缺口行（Thicken/Enclose/Face Blend/Body Draft/Rib/Thread/Curve Pattern/');
lines.push('  Wrap/Emboss/Decal/Move/Replace/Modify/Derived/Query/Composite/Tag/曲面/曲线/钣金/');
lines.push('  框架/MBD/材料/表格/Configurations）必须有 live 证据；不得以“FreeCAD 也没有/FreeCAD 这样做”');
lines.push('  作为理由。');
lines.push('- 通过后仍需玄镜 E0–E5 证据；W0-B 只证明“规范已采集/复核”，不证明实现完成。');
lines.push('');
lines.push('## 3. 生成与校验');
lines.push('');
lines.push('```bash');
lines.push('node scripts/parity/build-onshape-w0b-checklist.mjs');
lines.push('node scripts/parity/verify-phase1-parity-matrix.mjs');
lines.push('```');
lines.push('');
lines.push('> 本表不是能力账本；`accepted` 不等于 `F`；Gate/Stage/release 不变。');
lines.push('');

writeFileSync(outPath, `${lines.join('\n')}\n`, 'utf8');

console.log(
  `W0-B feature checklist: ${rows.length} rows ` +
    `(accepted=${rows.filter((r) => r.onshapeEvidence?.status === 'accepted').length}, ` +
    `not-collected=${rows.filter((r) => (r.onshapeEvidence?.status ?? 'not-collected') === 'not-collected').length})`,
);
