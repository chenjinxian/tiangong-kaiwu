# R-Sketch Relations Web：Linear / Circular Pattern relation 切片证据（2026-12-10）

> 状态：**IMPLEMENTED-DEFAULT-OFF；web-only；无私有 materializer；无真栈 e2e；
> 未启用；不是 CCB 签字。**
> 性质：工作树实现 + 本地测试证据；未 commit/push/release；默认关闭。
> 依据：Draft `docs/architecture/ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`
> §3/§4/§5（S2 Pattern 的 Web 消费面），以及 shared 切片证据
> `docs/architecture/R-SKETCH-RELATIONS-PATTERN-SHARED-EVIDENCE-2026-12-10.md`。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、Stage 1 未启动、无 release。**
>
> 说明边界：本文件不记录私有仓源码/路径/密钥/native 证据；不宣称任何 relation
> 已产品可用；不宣称求解器传播、输出/Region 过滤、持久化或真栈行为。

---

## 1. 范围与实现（仅 `luban-cad/apps/web`）

既有 v1 草图线性/环形阵列不是 PrimitiveTool：唯一入口是 ribbon
`sketchLinearPattern` / `sketchCircularPattern` → `store.startSketchPattern`
（`use-part-studio-store`）→ 画布 `SketchPatternGizmo`，几何在
`internal/sketch-pattern.ts`（独立副本 + 整草图 `applyUpdate`）。本切片
**不注册新工具/不新增 toolId/不新增选择或预览权威**，只在该 gizmo 会话内增加
一条 v2 relation 分支：

| 文件（相对仓库根） | 变更 |
|---|---|
| `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-relations-v2-mode.ts` | **新增**：`VITE_SKETCH_V2_RELATIONS=off\|enforce` 的唯一解析点（缺省/空串/非法值 fail-closed 到 off）。Mirror 与 Pattern 共用。 |
| `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-pattern-relation-v2-logic.ts` | **新增**：strict builder、gizmo 字段映射、shared expansion 预览计划、单批次 `createRelation` 提交助手与 idMap 消费。 |
| `luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-mirror-relation-v2-logic.ts` | flag 解析实现移入上述 neutral 模块；**保留原导出**（re-export + 本地 type import），Mirror 行为与其 17 个测试不变。 |
| `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-editor.ts` | `CreateRelationOpInput.parameters` 由 Mirror-only 拓宽为 shared `SketchRelationParametersV1`（web-only 类型拓宽；无 cast、无第二写通道）。 |
| `luban-cad/apps/web/src/modules/part-studio/components/SketchPatternGizmo.tsx` | 同一 gizmo：relations off → 既有 v1 组件逐字不变；enforce → 按既有 v2 工具运行时分派；linear/circular 用 shared 计划预览并提交一条 `createRelation`。 |
| `luban-cad/apps/web/src/modules/part-studio/components/PartStudioCanvas.tsx` | v2 enforce + 活动 v2 面时同一 gizmo 可挂载（v2 读面不发布 legacy `activeSketch`）；v2 曲线 seed ids 只读投影自唯一选择权威 `store.canvas.selection`。 |
| `luban-cad/apps/web/src/common/i18n/locales/{en,zh-CN}/part-studio.json` | 新增 `patternPromptV2`、`patternPromptCircularV2`、`patternRelationCreated`（每语言 3 键）。 |
| `luban-cad/apps/web/src/modules/part-studio/test/sketch-pattern-relation-v2.test.ts` | **新增**：23 个 vitest（builder/plan/预览等价/提交/分派/gizmo 映射）。 |

说明：web 工作树在本切片之前已存在其它未提交改动；本切片只改上述文件的对应区域，
不回退、不认领其它改动。

### 1.1 参数映射（v1 gizmo → shared）

- Linear direction：gizmo 是角度手柄，映射 shared `{kind:"angle", angleRad}`；
  `centered` 永不生成 true（shared 拒绝）；第二方向仅在 `secondCount >= 2`
  时生成 `second`（shared 要求 count>=2；count=1 整体省略）。
- Circular center：gizmo 是 nominal 局部点，映射
  `{kind:"nominal", point}`（shared 允许；entity 分支 builder 也支持）。
- Circular equalSpacing：整周 360° → `true`（step=angle/count）；部分角 →
  `false`（step=angle/(count-1)，最后一实例落在 angle，保持 v1 开放扫掠几何）。
- 单位：v1 gizmo 局部=米（UI mm/1000）；v2 设计局部=canonical mm。v2 分支
  `distance = spacingMm`，中心/指针局部点经 v2 设计帧换算。
- Seeds：v2 选择权威中的曲线实体 id（canonical `lbid_`）；builder 按设计定义
  序规范化；重复/缺失/self-inclusion（direction/center 在 seed 内）在调用
  shared 前拒绝；v2 顶点选择不作为 seed（与 v1 仅曲线 seed 口径一致）。

### 1.2 预览与提交

- 预览：shared `expandSketchRelationPlan` 纯函数。shared 要求 pattern 设计
  包含 `index 1..gridTotal-1` 的实例账本记录；`createRelation` 没有 `instances`
  字段，因此 web 构造**仅预览用**合成账本（active、空生成 ID、
  `instanceKey = "sketch-pattern-preview:<index>"`，不是 StableId、绝不进入
  请求）。提交由私有 materializer 在事务内分配真实账本记录。
- 提交：一次确认 = 一次 `applyV2Edit` 批次 = 一条 `createRelation` op
  （`draftKey = sketchLinearPatternRelation / sketchCircularPatternRelation`）。
  不生成独立几何副本 op、不调用 legacy `applyUpdate`、不铸造 ID；
  `idMap.kind:"relation"` 只回填 `draftKey → relationId`。
- 失败：shared `sketch/*` / RPC `rpc-v2/*` / backend 稳定码原样透出；零写、
  零部分成功、不回退 v1。

---

## 2. 行为矩阵（默认 off）

| `VITE_SKETCH_V2_RELATIONS` | v2 工具运行时 | gizmo 动作 | 写 |
|---|---|---|---|
| 缺省/`off`/非法值 | 任意 | 既有 v1 独立副本 gizmo（代码路径/文案不变） | 既有 `applyUpdate`（未改变） |
| `enforce` | `legacy` 且有 v1 草图 | v1 gizmo | 既有 `applyUpdate` |
| `enforce` | `legacy` 且无 v1 草图 | `exit-no-write-target`：稳定文本 + 取消会话 | 无 |
| `enforce` | `blocked` | `exit-blocked`：既有 `sketchV2EditToolIssueToast` + 取消会话 | 无（绝不回退 v1） |
| `enforce` | `v2` + linear/circular | v2 relation 分支：shared 预览、Enter/单击提交 | 一个 `applyV2Edit` 批次 / 一条 `createRelation` |
| `enforce` | `v2` + transform | `exit-unsupported-kind`：`sketch/unsupported-relation-kind` + 取消 | 无 |

交互保持 v1 gizmo 形态：种子=启动前多选；方向/中心/间距/计数/角度手柄；
Enter 或画布单击提交；Esc 取消（右键仍走既有画布菜单行为，与 v1 相同）。

---

## 3. 校验矩阵（稳定码；builder 先行、shared expansion 复验）

Linear：

| 条件 | 结果 |
|---|---|
| 空 seed / 重复 seed / 非 canonical / 缺失实体 | `sketch/relation-invalid`（duplicateSeed）/ `sketch/invalid-value` / `sketch/relation-seed-missing` |
| relation-owned seed、projected/imported/external seed、annotation/非白名单 kind | `sketch/relation-cycle` / `sketch/relation-seed-unsupported` |
| direction line 缺失/非 line/annotation/relation-owned/external/degenerate | `sketch/relation-seed-missing` / `sketch/relation-invalid`（`directionNotLine` / `directionInSeeds` / `degenerateDirectionLine` 等） |
| direction angle 非有限 | `sketch/relation-invalid` |
| distance 非有限或 ≤0 / > 1e9 | `sketch/relation-invalid` / `sketch/relation-limit` |
| count 非整数或 <2 / >100 | `sketch/relation-invalid` / `sketch/relation-limit` |
| `centered:true` | `sketch/relation-invalid`（`centeredUnsupported`） |
| `centered:false` | 保留并进入参数（不静默丢字段） |
| second：count/distance/total>1000/与第一方向平行 | `sketch/relation-invalid` / `sketch/relation-limit`（平行由 shared expansion 守门） |
| seed 几何退化 / 生成几何与 seed 精确重合 | shared `sketch/relation-regeneration-failed` / `sketch/relation-invalid`（`selfIntersection`） |
| `slot` / `transform` / mirror / 未知 kind | `sketch/unsupported-relation-kind`，零计划 |

Circular：

| 条件 | 结果 |
|---|---|
| center entity 缺失/非 point/annotation/relation-owned/external/在 seed 内 | `sketch/relation-seed-missing` / `sketch/relation-invalid`（`centerNotPoint` / `centerInSeeds` 等） |
| center nominal 非有限 | `sketch/relation-invalid` |
| angle 非有限、≤0、>2π | `sketch/relation-invalid` |
| count 非整数或 <2 / >100 | `sketch/relation-invalid` / `sketch/relation-limit` |
| `equalSpacing` 非 boolean / 整周且 false | `sketch/relation-invalid`（`fullTurnRequiresEqualSpacing`） |
| `reverse` 非 boolean | `sketch/relation-invalid` |
| seed 落在旋转中心（index 1 精确重合） | shared `sketch/relation-invalid`（`selfIntersection`） |

---

## 4. 测试与命令（本机真实运行；2026-12-10）

工作目录：`luban-cad/apps/web`；统一 `corepack pnpm@10`。

| 命令 | 结果 |
|---|---|
| `corepack pnpm@10 exec tsc --noEmit` | **PASS（exit 0）** |
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/sketch-pattern-relation-v2.test.ts` | **1 file / 23 tests PASS** |
| `corepack pnpm@10 exec vitest run src/modules/part-studio/test/sketch-pattern-relation-v2.test.ts src/modules/part-studio/test/sketch-mirror-relation-v2.test.ts src/modules/part-studio/test/sketch-pattern.test.ts` | **3 files / 64 tests PASS**（23 Pattern relation + 17 Mirror relation + 24 v1 pattern） |
| `corepack pnpm@10 test`（全量 web） | **250 files / 4600 tests PASS** |
| `corepack pnpm@10 exec eslint <本切片变更文件>` | **PASS（exit 0）** |

备注：全量 vitest 输出包含 jsdom 的
`Not implemented: HTMLCanvasElement.prototype.getContext` 既有告警（来自
`SketchEntityPicker` 的 2D canvas 叠加层），非失败；本切片未改该组件与测试环境。
新型/全量测试均无 flake，无需重跑个别用例。

覆盖点：

- builder 严格矩阵（seed/direction/distance/count/centered/second；circular
  center/angle/count/equalSpacing/reverse）；`centered:false` 不被丢弃；
  `secondCount=1` 省略、`>=2` 暴露；整周/部分角 `equalSpacing` 映射。
- 预览 = 同参数 shared 展开：用计划实例 index 构造同参数“materializer 形状”
  账本后重跑 `expandSketchRelationPlan`，结果与 `plan.expansion` 深度相等；
  合成账本只存在于预览，`createRelation` op 确认没有 `instances` 字段。
- 提交：一次 `applyV2Edit` 只含一条 `createRelation`；无独立几何副本 op；
  `idMap.kind:"relation"` 消费；后端 `sketch/relation-disabled` 原样透出；
  system 不可用/伪造 unsupported kind 零 RPC；非法输入构建失败不进入提交。
- 分派：off → v1；enforce+blocked → exit（零写）；enforce+v2 → v2；
  transform → exit-unsupported；enforce+legacy 有/无 v1 草图 → v1/exit。

---

## 5. 已知缺口（诚实登记）

1. **私有 pattern materializer 未接线**：本仓不消费私有实现；真实后端对
   `linearPattern` / `circularPattern` 的 `createRelation` 落地（账本分配、
   生成实体 ID、求解器传播、输出/Region）未验证。后端未启用时预期稳定
   fail-closed（零写）；本切片不宣称任何真栈成功。
2. **无真栈 e2e**：全部证据是纯逻辑 + jsdom vitest；未起栈、未调用 RPC
   handler、未验证 undo/save/多用户。
3. **无 UI e2e / 组件渲染测试**：分派以纯 action 矩阵证明；gizmo 的 v2 分支
   未在 jsdom 中渲染（避免第二套视图 mock）。手绘预览、手柄拖拽、Enter/单击
   提交路径未做 DOM 断言。
4. **未注册/未启用**：无能力账本/README/索引更新（由主会话统一集成）；
   flag 缺省 off；无产品入口声明。
5. **仅创建**：relation 编辑/更新/skip/delete UI、count 变更后的账本交互、
   `centered`、UI reverse 开关均不在本切片。builder 支持 `reverse`，gizmo
   当前不暴露开关（仅映射 true）。
6. **seed 选择面**：v2 分支只把 `sketchV2Entity` 选择作为 seed；v2 顶点选择
   不投影为 seed（与 v1 仅曲线 seed 一致）。点实体若以顶点标记拾取，当前不
   进入 seed 集合。
7. **预览设计身份**：预览使用 gizmo 启动时 pin 的设计；提交前用
   `revalidateSketchV2ToolPin` 复验身份/帧并针对最新设计重算计划。会话期间
   其它写者改变 seed 几何时，预览可能短暂陈旧（提交仍 fail-closed 或使用
   最新设计）。
8. **非单位 `resolvedFrame`**：显示层与工具坐标架对非单位帧的既有口径差异
   （见 C13 evidence）不在本切片修复；本切片同时复用既有显示/工具帧管线。

---

## 6. 回滚

- 代码：回退上表列出的 web 文件（以及新增的
  `sketch-relations-v2-mode.ts` / `sketch-pattern-relation-v2-logic.ts` /
  `sketch-pattern-relation-v2.test.ts`）。
- 运行时：`VITE_SKETCH_V2_RELATIONS` 缺省即 off；即使代码保留，构建缺省行为
  也等同 v1（v2 gizmo 分支不可达）。
- 数据：无 schema/params/迁移变更；无持久化/账本/后端改动；无数据回滚需求。
- 依赖：无 shared/backend/native 变更；无需发布配对。

---

## 7. 明确非声明（Non-claims）

- 不是 ADR 批准、不是 ARB/CCB 签字、不是 interface freeze 变更。
- 不是 Onshape 1:1；不宣称图案阵列的完整交互/参数对齐。
- 不宣称私有 materializer、持久化、求解器传播、输出/Region 过滤、undo 语义、
  多用户/ACL、真栈 e2e 或任何产品可用性。
- 不宣称 Shared/Backend/Web 已同发布；`interfaceVersion` 与本切片无关。
- 测试计数仅指本文件第 4 节列出的本机命令输出；不构成 CI/发布基线。
