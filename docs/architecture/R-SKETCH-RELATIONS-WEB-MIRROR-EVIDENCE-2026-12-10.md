# R-Sketch Relations Web v2 Mirror 工具证据（2026-12-10）

> 状态：**Web 工作树实现 + jsdom 证据；不是 ADR 批准、不是 CCB/ARB 签字、不是
> 产品启用、不是 Onshape 1:1、不是真栈 e2e、不是私有 materializer/持久化/
> 求解器/输出/Region 实现。默认 off；未 commit/push/release。**
> 依据：Draft `docs/architecture/ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`
> §3/§4/§5/§8 S1（Mirror 的 web 切片）；shared 证据
> `docs/architecture/R-SKETCH-RELATIONS-SHARED-MIRROR-EVIDENCE-2026-12-10.md`。
> 仅按推荐方向实现，不把 Draft 当批准。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0-A `reviewed=5`、`accepted=0`。**
>
> 边界：本文件不记录私有仓源码/路径/图片/计数；不宣称 relation 已产品可用；
> 不宣称求解器传播、输出/Region 过滤、编辑/更新/skip、Pattern/Slot/Transform
> 或真栈 undo 语义已完成。未编辑 `docs/README.md`、总表、checkpoint/plan/
> cutover/CCB 文档或 `INTERFACE-FREEZE-MATRIX.md`。

---

## 1. 实现范围（仅 `luban-cad/apps/web`）

### 1.1 新开关与分派（无第二写门）

- 新 flag `VITE_SKETCH_V2_RELATIONS=off|enforce`（`resolveSketchV2RelationsMode`）：
  - 缺省/空串 → `off`；`off|enforce` trim + 大小写不敏感；
  - 其它非空值 → `off` + 稳定诊断
    `web-sketch-v2-relations/invalid-mode @ VITE_SKETCH_V2_RELATIONS`（不猜意图）。
- 分派（`resolveSketchMirrorRelationDispatch`）：relation flag `off` → 既有 v1
  路径（逐字不变）；`enforce` 时**完全沿用既有 v2 工具运行时门**
  `readSketchV2ToolRuntime()`（`VITE_SKETCH_V2_EDITOR=enforce` +
  `VITE_SKETCH_V2_MODE≠off` + 活动草图与 v2 设计 pin 一致 + 严格平面帧）。
  `blocked` = 已进入 v2 面但写目标不可用：零写 + 稳定错误 + 退出，**不**回退 v1。
- 本 flag 不新增第二写门：写仍只经既有 `applyV2Edit` →
  `SketchEditBatchBuilder` → shared `parseSketchEditRequestV2` →
  `commitSketchV2Edit` → 一次 `applySketchEdit`。

### 1.2 `Sketch.Mirror` 工具（toolId 不变）

- 同一 toolId/同一入口；v1 状态/交互/`applyUpdate` 路径原样保留。
- v2 relation 两相交互：
  - `axis`：拾取同草图 line 作为镜像线（external/relation-owned/annotation 拒绝）；
  - `seeds`：点击 line/point/circle/arc 累积 seed（shared
    `SKETCH_RELATION_SEED_KINDS_V1`；external/relation-owned/annotation 拒绝）；
  - **Enter 一次确认** → 一次 `applyV2Edit` 批次（恰好一条 `createRelation` op）；
  - Esc/退出零写；提交失败保留选择供重试，零写、不回退 v1。
- 命中/显示复用现有唯一 v2 面：`hitTestSketchV2`（`pickSketchV2Entity`）+
  `buildSketchV2DisplayModel`；不新增第二选择/undo/预览状态机。预览/轴高亮
  只是 Dynamics overlay，不参与命中/持久化。

### 1.3 `createRelation` 载荷

`planSketchV2MirrorRelation`（纯函数）产出：

```ts
{
  kind: "createRelation",
  draftKey: "sketchMirrorRelation",       // 批次内关联名；不是身份
  relationKind: "mirror",
  seedEntityIds: [...],                   // canonical lbid_；按设计定义序规范化
  parameters: {
    kind: "mirror",
    mirrorLine: { kind: "sketchLine", entityId } // 同草图 line
  }
}
```

- seed 只接受稳定 `SketchEntityId`；同批 draft 不在本切片；不铸造持久 ID。
- seed 顺序按设计 `entities` 定义序规范化（未知 ID 保持原序）；重复 seed 不静默
  去重（shared expansion 稳定拒绝）。
- 提交后消费服务端 `idMap.kind:"relation"`：
  `sketchMirrorRelationIdFromOutcome` 从 `mergedIdMap` 取
  `draftKey → relationId`；缺失时不伪造 ID（工具提示稳定
  `web-sketch-v2-relations/missing-id-map`，不重发、不改写）。

### 1.4 预览（shared 纯展开、零写/零 RPC）

- 构造批次内 draft relation（id `sketch-mirror-preview`，**不是** `lbid_`）追加到
  设计 `editRelations` 的**本地副本**，调用 shared
  `expandSketchRelationPlan`。
- 成功：`plan.expansion` 为 shared 计划；`previewDesign` 追加
  `preview:<generatedKey>` 占位生成实体（显示层，绝不进入请求）；
  `previewEntityIds` 供工具只画受影响曲线/点。
- 失败：返回 shared 稳定 `sketch/*` code + path、无 plan；零写、零 RPC、
  **不**回退 v1 独立副本。
- 不修改输入：测试对 `JSON.stringify(definition)` 前后对比。
- 仅显示前 10 的 pattern 语义不适用（Mirror 固定单实例）。

### 1.5 一次确认 = 一次 undo 组（契约层）

- 一个确认 = 一次 `applyV2Edit` = 一个请求批次（恰好一条 `createRelation`
  op）；不产生 `createEntity`/`updateEntity`/`createConstraint` 独立副本 op。
- true-stack `BriefcaseTxns` undo/redo、冷开、提交后设计读面一致性**未在本切片
  验证**（见 §5）。

---

## 2. 失败矩阵（jsdom 实测稳定码）

| 场景 | 结果 code | path |
|---|---|---|
| 空 seed | `sketch/relation-invalid` | `createRelation.seedEntityIds` |
| 缺 seed | `sketch/relation-seed-missing` | `editRelations.seedEntityIds` |
| 重复 seed | `sketch/relation-invalid` | `editRelations.seedEntityIds` |
| unsupported seed kind（ellipse） | `sketch/relation-seed-unsupported` | `editRelations.seedEntityIds` |
| nested/relation-owned seed | `sketch/relation-cycle` | `editRelations.seedEntityIds` |
| external（projected）mirror line | `sketch/relation-seed-unsupported` | `editRelations.mirrorLine.entityId` |
| 退化轴（零长 line） | `sketch/relation-invalid` | `editRelations.mirrorLine.entityId` |
| seed 在轴上 | `sketch/relation-invalid` | `editRelations.seedEntityIds` |
| 轴非 line / 轴在 seed 集 | `sketch/relation-invalid` | `editRelations.mirrorLine.entityId` |
| seed 超限（> 256） | `sketch/relation-limit` | `createRelation.seedEntityIds` |
| 非 canonical seed/axis ID | `sketch/invalid-value` | `createRelation.seedEntityIds[0]` / `createRelation.parameters.mirrorLine.entityId` |
| 后端 relation gate off（模拟） | `sketch/relation-disabled`（服务端原码透出） | `ops[0]` |
| sketch system 未就绪 | `web-sketch-v2-relations/system-unavailable` | `sketchSystem` |

失败分支均零写、无 idMap/revision、无 v1 `applyUpdate` 调用（测试用
`applyUpdate` 计数器断言为 0）。

---

## 3. 测试与命令（实际结果，工作树）

环境：Windows；`luban-cad/apps/web`；`corepack pnpm@10`；jsdom（Vitest）。

| 命令 | 结果 |
|---|---|
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/sketch-mirror-relation-v2.test.ts` | **17/17 PASS** |
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/sketch-mirror-logic.test.ts src/modules/part-studio/test/sketch-v2-editor.test.ts src/modules/part-studio/test/sketch-v2-edit-tools.test.ts src/modules/part-studio/test/useSketchSystem.sketch-v2-editor.test.ts src/modules/part-studio/test/sketch-mirror-relation-v2.test.ts` | **5 files / 121 tests PASS** |
| `corepack pnpm@10 test`（全量 web vitest） | **249 files / 4577 tests PASS**（两次全量实跑一致；jsdom canvas `getContext` 为既有 stderr 噪声，非失败） |
| `corepack pnpm@10 exec tsc --noEmit` | **PASS**（无输出） |
| `corepack pnpm@10 exec eslint <changed ts/tsx files>` | **PASS** |
| `corepack pnpm@10 lint`（全量 web eslint） | **PASS** |

新增测试覆盖：
- flag：缺省/空串/非法值 off + 稳定诊断；`off|enforce` trim/大小写；
  off → v1（即使运行时是 v2）；enforce → 沿用既有 legacy/blocked/v2 判定。
- 计划/载荷：精确 `createRelation` 字段；canonical seed 顺序；mirrorLine
  `sketchLine`；固定 draftKey。
- shared 展开：line/point/circle/arc 反射坐标（含斜轴外的竖直轴 arc 角度映射
  `2*axisAngle - angle`）；仅 seed 内部约束复制（`origin:"constructor"`、
  `groupId=instanceKey`、binding 重映射）。
- 预览：`preview:` 占位 ID、原设计 JSON 零突变、`editRelations` 不进入
  preview 设计、零传输。
- 提交：一次 `applyV2Edit` / 一条 op / 无独立副本 op；真实
  `commitSketchV2Edit` + shared result parser 合并 `idMap.kind:"relation"`；
  `sketchMirrorRelationIdFromOutcome` 取值。
- 后端 gate off：`sketch/relation-disabled` 原样透出、无 diagnostics、零 v1
  调用。
- 失败矩阵：§2 全部；seed/axis classification 与 shared 白名单一致。

> jsdom-only；无 RPC handler、无 StandaloneDb/私有 materializer、无真栈 e2e。
> 不得据此宣称 relation 产品可用或 Onshape 1:1。

---

## 4. 改动文件

- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-mirror-relation-v2-logic.ts`
  （新增：flag/分派/纯计划/预览投影/唯一提交/idMap relation 消费）
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/SketchMirrorTool.ts`
  （v2 relation 两相交互、Enter 单批次、Dynamics 预览；v1 路径保留）
- `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-v2-edit-tool-support.ts`
  （新增 `pickSketchV2Entity`：复用 `hitTestSketchV2` 唯一命中权威）
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-editor.ts`
  （builder additive `createRelation`；web relation 稳定码）
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-mirror-relation-v2.test.ts`
  （新增，17 tests）
- `luban-cad/apps/web/src/modules/part-studio/test/sketch-v2-editor.test.ts`
  （builder 公共方法白名单 additive `createRelation`）
- `luban-cad/apps/web/src/common/i18n/locales/{en,zh-CN}/part-studio.json`
  （v2 prompt 2 键 + relation seed 不支持 toast 1 键；zh/en 同步）
- 本证据文件

未改 `luban-cad/packages/shared`、未改私有仓、未改 README/总表/能力账本/
freeze/bundle、未起真栈、未 commit/push。

---

## 5. 仍开放 / 风险

1. **真栈 e2e**：未跑；隔离真栈需验证 createRelation 实际落库、生成实体/顶点/
   约束、设计读面刷新、冷开、依赖 Region/输出、`BriefcaseTxns` 一次 undo/redo
   与 push 边界（X-15）。
2. **私有 materializer/relation gate**：本切片只按 shared 形状提交；后端
   `SKETCH_V2_RELATIONS` gate（`sketch/relation-disabled`）、relationId/生成 ID
   分配、materializer、designHash/journal 投影未在本仓验证（测试为模拟）。
3. **编辑/更新/skip/delete**：relation 编辑 UI、`updateRelation`、
   `skipRelationInstance`、`deleteRelation` 不在本切片；当前每次 Enter 创建
   一条新 relation，seed 集创建后不可变。
4. **Pattern/Slot/Transform**：未实现；shared parser/expansion 仍只实现 mirror。
5. **可视反馈/交互细节**：v2 预览为 Dynamics overlay + `preview:` 显示模型；
   未做 Onshape live 对照（SK-E07 not-collected）；seed 高亮、实例 hover、
   `Edit pattern` 类入口、拾取过滤文案均待后续。
6. **求解器传播/输出/Region**：未验证 seed 拖动后实例跟随；IR 活跃集过滤、
   output/Region 排除 skipped/tombstoned、RegionRef pin 失效均未实现。
7. **idMap 缺失处理**：工具在 createRelation 成功但无 relation idMap 条目时给
   稳定诊断且不重发；后端若尚未回填该映射，需配对方确认契约实现。
8. **能力账本/CCB/发布**：`sketchSlot` 伪 full 校正、关系能力行、失败码/上限/
   flag 名（CCB-8）、版本列车（CCB-1）、freeze/bundle、shared→backend→web
   配对发布均未签字；Gate/Stage 不变。
9. **jsdom 工具交互**：工具类交互（命中/Enter/预览 overlay）未在 jsdom 中
   mock；本证据覆盖纯计划/提交/flag/失败矩阵与既有 v1 测试回归，真实交互归
   真栈 e2e。

---

## 6. 不宣称

- 不宣称本切片已批准/已产品启用；不宣称 `Sketch.Mirror` v2 relation 已
  在产品路径可达（默认 off）。
- 不宣称 Onshape 1:1；`SK-E07` 仍 `not-collected`、`accepted=0`。
- 不宣称编辑/更新/skip/delete、Pattern/Slot/Transform、solver 传播、输出/
  Region、真栈 undo/redo 完成。
- 不宣称 Gate/Stage/能力账本/release 改变：G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、无 release。
