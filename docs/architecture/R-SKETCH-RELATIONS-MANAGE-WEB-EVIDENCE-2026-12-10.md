# R-Sketch Relations v2 关系管理 Web 证据（编辑 / 跳过实例 / 删除关系）

> **状态：IMPLEMENTED-DEFAULT-OFF（web-only；无真栈 e2e；未产品启用；未 CCB）。**
> 不是 AIRR/ADR/CCB 批准，不是能力 full，不是 Onshape 1:1，不是 v1 退役，不是
> Gate/Stage/release 证据。未 commit / push / publish。本文只登记本轮工作树实现、
> 门控、测试计数与诚实残留；Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、
> G3 未开始、Stage 1 未启动、无 release；W0-A accepted=0。**
>
> 依据（均为 Draft）：`AIRR-P1A-SKETCH-RELATIONS-MANAGE-UI-DRAFT-2026-12-10.md`
> （交互模型 / OD-01..12）、`ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`
> （§3 账本 / §4 op / §5 UI 接线），以及既有 create 证据
> （Mirror 真栈 UI e2e、Pattern web/私有、R-SKETCH-24 可见性）。
>
> 范围：仅 `luban-cad/apps/web`。**未改** `packages/shared`、私有仓、契约/冻结
> 文件、能力账本、`docs/README.md`/checkpoint/board/backlog。**未新增** RPC 方法、
> schema、账本字段、工具、toolId、第二选择/预览/undo 通道；builder 只暴露 shared
> 已存在的 relation op。

---

## 1. 范围与实现

### 1.1 用户可见动作

| 动作 | 入口 | 写（一次用户动作 = 一个批次 = 一次 undo） |
|---|---|---|
| **Edit pattern** | 选中 Pattern 生成实体/顶点/约束 → 画布右键 | 一次 `applyV2Edit` / 恰一条 `updateRelation`（参数全量替换；kind/seed 不变） |
| **Skip instance** | 选中 Pattern 生成实体/顶点 → Delete 键或右键 `Skip instance` | 一次 `applyV2Edit` / 1..N 条去重 `skipRelationInstance`（index 1..999） |
| **Delete pattern** | 选中生成产品 → 右键 `Delete pattern…` → 确认框 | 一次 `applyV2Edit` / 恰一条 `deleteRelation` |
| **Delete mirror** | 选中 Mirror 生成产品 → 右键 `Delete mirror…` → 确认框 | 一次 `applyV2Edit` / 恰一条 `deleteRelation` |

- Pattern 生成**约束/尺寸**：可 `Edit pattern` / `Delete pattern`，**不可** Skip
  （Delete 键稳定拒绝，引导编辑 relation；不删除几何）。
- Mirror：只有 `Delete mirror`；无 skip；`Edit mirror` 本切片**延期**（见 §6.1）。
- 单个生成产品 Delete **不会**删除整条 relation；删除关系只能经显式菜单 + 确认。
- 非关系实体/约束的 Delete 路径逐字不变（纯 seed/用户几何选择 → 关系规划器
  返回 `none`，宿主走既有 `planSketchV2Delete`）。

### 1.2 文件（相对仓库根）

新增（web）：

- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-relation-target.ts`
  —— O(n) 所有权索引、选择 → relation/instance 解析、菜单动作矩阵、skip/delete
  规划、web 稳定码。纯函数，零 RPC/零 store 写。
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-relation-commit.ts`
  —— skip/delete 提交助手：一个 `applyV2Edit` 批次；非法计划零发送。

修改（web）：

- `internal/sketch-v2-editor.ts` —— `SketchEditBatchBuilder` additive 暴露
  `updateRelation` / `deleteRelation` / `skipRelationInstance`（shared op/parser 已
  存在；无第二写通道）。
- `tools/sketch/sketch-pattern-relation-v2-logic.ts` —— 持久参数 → gizmo 初始
  状态、OD-07 模式保留、`planSketchV2PatternRelationUpdate`（共享展开 + 仅预览
  缺失槽位 + 前 10 截断 + 抑制集合）、`commitSketchV2PatternRelationUpdate`。
- `components/SketchPatternGizmo.tsx` —— 同一 gizmo 的编辑模式：初始值来自持久
  relation、编辑会话 seed 固定为持久 seed、手柄 touched 标志、预览截断提示、
  只读模式诊断、单批次 update 提交；点 seed/生成点预览标记。
- `components/PartStudioCanvas.tsx` —— 会话 relationId → 持久 relation 解析；
  编辑会话 UI-only 抑制目标 relation 全部生成产品；Delete 先走关系 skip 路由；
  上下文菜单 `relationMenu` 模型；Edit/Skip/Delete 宿主接线（pin/设计/关系/
  实例复验；成功后清选择）。
- `canvas/CanvasContextMenu.tsx` —— v2 选择的关系菜单项与独立 HITL 确认框
  （取消零回调；确认才调用宿主）。
- `stores/use-part-studio-store.ts`、`types.ts` —— `SketchPatternSession` 可
  `relationId`；`startSketchPattern(kind, { relationId? })`（同一会话槽）。
- `common/i18n/locales/{zh-CN,en}/part-studio.json` —— 编辑提示/更新 toast/
  跳过 toast/删除确认/预览截断/菜单文案。

测试（web，新增 4 文件 / 49 tests + 既有文件内 +3 host Delete 路由 tests）：

- `test/sketch-v2-relation-target.test.ts`（20）
- `test/sketch-v2-relation-commit.test.ts`（9）
- `test/sketch-pattern-relation-v2-manage.test.ts`（15）
- `test/CanvasContextMenu.v2-relations.test.tsx`（5）
- `test/PartStudioCanvas.v2-relation-visibility.test.tsx`（既有文件；新增 3 个
  active Pattern/Mirror Delete 路由 + 零写 tests，累计 9）

housekeeping：`test/sketch-v2-editor.test.ts` 的 builder 公开方法精确断言加入
三个 additive relation 方法（有意 API 面扩展，不放水其它断言）。

---

## 2. 动作模型 vs AIRR 验收 / OD

| AIRR | 本切片状态 | 说明 |
|---|---|---|
| M-A1 发现/选择 | **implemented（web 纯逻辑）** | 账本唯一权威：`editRelations[].instances[].entityIds/vertexIds/constraintIds` → `{relationId,kind,instanceIndex,state,inGrid}`；重复选择去重；不新增选择 kind。 |
| M-A2 Pattern 编辑入口/初始值 | **implemented（default-off）** | 右键 `Edit pattern` → 同一 `SketchPatternGizmo` 编辑模式；初始值来自持久 direction/distance/count/second/center/angle/equalSpacing/reverse/centered；未改手柄不改写 `line`/`entity` 分支（OD-07）。 |
| M-A3 Pattern 编辑预览 | **implemented（web 纯逻辑）** | 复用 shared `expandSketchRelationPlan`；count/second 增大只补**仅预览**缺失槽位记录（不铸造 ID、不进请求）；>10 实例预览截断为前 10 并显式标记。 |
| M-A4 Pattern 编辑提交 | **implemented（web 纯逻辑）** | pin 复验 + 最新设计重新解析 relation/kind/seed + 当前 gizmo 状态重建计划；恰一次 `applyV2Edit`、恰一条 `updateRelation`；无 idMap 依赖。 |
| M-A5 Skip | **implemented（default-off）** | Delete 命中 Pattern 生成实体/顶点 → 去重 `skipRelationInstance` 同批；生成约束/尺寸、Mirror/slot/未知 kind、混合选择稳定拒绝（零写）。 |
| M-A6 Skip 终态 | **implemented（消费既有语义）** | skipped 记录/ID 由后端保留、永不复活（shared/private 既有契约）；产品由既有 `sketch-v2-relation-visibility` 隐藏；成功后清选择并刷新读面。 |
| M-A7 删除关系 | **implemented（default-off）** | 显式菜单 + 独立确认框；一次 `deleteRelation`；seed/方向/圆心保留由服务端语义；下游引用守卫失败原样透出稳定码（web 不预判）。 |
| M-A8 Mirror 管理 | **partial** | `Delete mirror` implemented；`Edit mirror` **deferred**（无 `IModelApp.tools.run` 参数通道；本切片不引入未批准的全局可变 handoff）。Mirror 无 skip（稳定拒绝并引导删除关系）。 |
| M-A9 失败/陈旧 | **implemented（web 纯逻辑）** | 稳定码表见 §4；隐藏/陈旧/未知/混合/kind 不符 → 零写；编辑提交前 pin + 最新设计复验。 |
| M-A10 一次批次一次 undo / 冷开 | **implemented（设计事务口径）** | 每次动作一个 `applyV2Edit` = 一个 EditTxn；冷开由既有设计 JSON 账本驱动；隐藏由既有可见性纯函数。`SKETCH_V2_OUTPUT_UNDO_GROUP` 缺省 off 的口径不变（见 §6.8）。 |
| M-A11 默认 off | **implemented** | relations off → 无关系菜单/无编辑入口/无 builder 调用；Delete 与显示逐字不变。 |
| M-A12 Onshape live | **not-collected** | 未采集；本切片不宣称 1:1。 |

开放决策映射：

- **OD-01（Delete=skip）**：采用 (a)；关系删除仅显式菜单 + 确认。
- **OD-02（入口）**：采用 (a) 右键菜单；悬停徽标 overlay 未做。
- **OD-03（Edit pattern 入口）**：采用 (a) 选中生成实体右键。
- **OD-04（多选 skip）**：多实例/多 Pattern 去重同批；混合选择稳定拒绝。
- **OD-06（Mirror 编辑）**：延期（仅删除）。
- **OD-07（参数模式保留）**：未改手柄保留 `direction.line`/`center.entity`/
  `equalSpacing`/`reverse`/`centered:false`；改动手柄才降级为 `angle`/`nominal`；
  角度被编辑才按整周/部分角重算 `equalSpacing`。无 UI 开关的模式以只读诊断
  `data-preserved-modes` 暴露（不参与持久化）。
- **OD-08（skipped 可视化）**：默认隐藏；编辑模式无 ghost 空槽标记。
- **OD-09（flag 粒度）**：沿用单一 `VITE_SKETCH_V2_RELATIONS`；manage 额外要求
  `VITE_SKETCH_V2_EDITOR=enforce` + v2 mode + 活动 v2 设计 + `canEdit`。
- **OD-10（删除确认）**：独立确认框（P0-10）。
- **OD-11（v1/legacy）**：无 v1 迁移/回退；v1 独立副本无管理 UI。

---

## 3. 门控与 off 行为（精确口径）

| 行为 | off（产品缺省） | 开启条件 |
|---|---|---|
| 关系右键菜单 | 不显示任何关系项（`relationMenu` 不注入） | `VITE_SKETCH_V2_RELATIONS=enforce` + `VITE_SKETCH_V2_EDITOR=enforce` + v2 mode≠off + 活动 v2 设计 pin + `canEdit` |
| Edit pattern 会话 | 不可达 | 同上 + 选中项经账本解析到单条 linear/circular relation |
| Delete 键路由 | 既有 `planSketchV2Delete` 逐字不变 | relations enforce 且选择含 relation-owned 产品 |
| Skip / Delete relation 写 | 无入口、无批次 | 同上；写仍经 `applyV2Edit`（`applySketchEdit`）唯一门 |
| 显示/拾取 | 既有行为逐字不变 | 既有 `sketch-v2-relation-visibility`；编辑会话另加 UI-only 抑制（零写） |
| v1 路径 | v1 gizmo/delete/显示不变 | — |

- 编辑会话期间，当前 relation 的**全部**生成产品在显示/拾取层临时抑制，由同一
  shared expansion 预览接管（避免新旧几何重叠）；取消/提交后由设计读面恢复。
- 失败/取消/预览零写：不产生 revision/designHash/journalSeq/idMap 变化。
- 无 v1 `applyUpdate` 回退；无第二工具/第二预览/第二 undo 状态机。

---

## 4. 稳定码（web 新增 + 复用）

| 场景 | 码 |
|---|---|
| 关系产品 + 非关系选择混选 | `web-sketch-v2-relations/mixed-selection`（web 新增） |
| 跨多条关系做单关系动作 | `web-sketch-v2-relations/mixed-relation`（web 新增） |
| 选择 ID 不在当前设计 | `web-sketch-v2-relations/unknown-selection`（web 新增） |
| 跨草图/缺选择 ID/账本重复 ID | `web-sketch-v2-relations/stale-selection`（web 新增） |
| 生成约束/尺寸直接 Delete | `web-sketch-v2-relations/owned-product-delete`（web 新增） |
| Mirror/slot/未知 kind 的 skip | `web-sketch-v2-relations/skip-unsupported`（web 新增） |
| 编辑时 relation 消失/kind 变化 | `web-sketch-v2-relations/relation-not-found`（web 新增） |
| 隐藏/skipped/out-of-grid 产品被陈旧选择命中 | `web-sketch-v2-edit/relation-product-hidden`（既有） |
| 草图系统未就绪 | `web-sketch-v2-relations/system-unavailable`（既有） |
| 非法参数/种子/方向/圆心/超限 | shared `sketch/relation-invalid` / `sketch/relation-limit` / `sketch/relation-seed-*` 等原样透出 |
| 后端 relation gate off | `sketch/relation-disabled` 原样透出 |
| 下游特征/用户约束引用删除关系 | 服务端稳定码原样透出（**码名不在公共仓臆造**） |
| 传输失败 | `web-sketch-v2-edit/transport-failed`（既有） |

失败分支不携带 revision/idMap；不假成功；不改用 v1 路径。

---

## 5. 验证（实际执行与计数；2026-12-10）

工作目录：`luban-cad/apps/web`；pnpm：`corepack pnpm@10`。

| 验证 | 命令 | 结果 |
|---|---|---|
| 类型检查 | `corepack pnpm@10 exec tsc --noEmit -p tsconfig.json` | **PASS（exit 0）** |
| 新增测试 | `corepack pnpm@10 exec vitest run`（§1.2 四个新文件） | **4 files / 49 tests passed** |
| 相邻批次 | 上列 4 个新文件 + `sketch-pattern-relation-v2` + `sketch-mirror-relation-v2` + `sketch-pattern` + `CanvasContextMenu` + `PartStudioCanvas`（3 个文件：canvas / delete-drag / relation-visibility；后者含新增 host Delete 路由 3 tests） | **11 files / 240 tests passed** |
| web 全量 | `corepack pnpm@10 test` | **259 files / 4698 tests passed**（切片前基线 255 files / 4646 tests；净增 4 files / 52 tests：49 新文件 + 3 host Delete 路由） |
| ESLint | 上列变更源码与测试文件 | **PASS（exit 0）** |

备注：全量运行包含既有 jsdom `HTMLCanvasElement.prototype.getContext` 未实现
告警（`SketchEntityPicker` 测试噪声），非失败；本切片未新增该噪声。

覆盖点（摘要）：

- **所有权/解析**：entity/vertex/constraint → relation/instance/state/inGrid；
  重复选择去重；跨 relation 顺序确定；纯 seed/用户几何 → `none`（既有 Delete
  不变）；混合/未知/跨草图/重复账本 ID 稳定拒绝。
- **菜单矩阵**：Pattern 实体 → Edit+Skip+Delete；生成约束 → Edit+Delete（无
  Skip）；Mirror → 仅 Delete mirror；多 Pattern 实体 → 仅 Skip；Pattern+Mirror /
  out-of-grid → 稳定拒绝；无 relationMenu → 无关系项。
- **Skip/Delete 规划**：实例 index 去重/排序；Mirror/slot/约束/混合拒绝；单
  relation delete 目标与生成实体计数；跨 relation 拒绝。
- **Builder/提交**：三个 op 各恰一条；skip index 0/non-canonical/空计划/伪造
  ID 零发送；一次 `applyV2Edit`；服务端失败原样透出；无独立几何 op。
- **Pattern 编辑**：持久参数 → gizmo 初始状态；no-op 保留 `line`/`entity`/
  `equalSpacing`/`reverse`/`centered:false`；手柄编辑降级 `angle`/`nominal`；
  角度编辑重算 `equalSpacing`；count 增大仅预览补槽（op 无 `instances`）；
  count 缩小越界不入预览但保留抑制/账本；前 10 截断；pin/最新设计提交；
  relation 缺失/kind 变化零计划。
- **确认框**：取消零回调；确认一次 `onDeleteRelation`；mirror 标题/文案。
- **宿主 Delete 路由（jsdom + fake system）**：active Pattern 生成实体 → 一次
  `skipRelationInstance` 并清选择；生成约束 → `owned-product-delete` 零写保留
  选择；active Mirror 产品 → `skip-unsupported` 零写。

---

## 6. 已知缺口（诚实登记）

1. **Mirror 线编辑（Edit mirror）延期**：`Sketch.Mirror` 的 v2 分支只有创建；
   `IModelApp.tools.run(toolId)` 无参数通道，本切片**未**引入未批准的模块级/
   全局可变 handoff。`Delete mirror` 已实现；Mirror 无 skip（零写拒绝）。
   后续切片需按既有 session/handoff 模式评审后实现。
2. **无 gizmo DOM/组件渲染测试**：编辑模式的初始状态/预览/提交由纯逻辑测试
   覆盖（§5）；手柄指针、画布叠加层、视觉样式未在 jsdom/真栈断言（与既有
   Pattern/Mirror create 证据同一口径）。无视觉基线。
3. **视觉可发现性**：只做右键菜单；Onshape Help 描述的悬停图案图标/徽标 overlay
   未实现（OD-02 a）；菜单文案不得声称 live 1:1。
4. **参数模式 UI**：`line`/`entity` 在被手柄移动前保留；`reverse`/`equalSpacing`
   无 UI 开关（只读保留并经 `data-preserved-modes` 诊断）；`centered:true` 仍由
   shared parser fail-closed。
5. **预览 >10**：编辑预览按前 10 个 in-grid 实例渲染并显式
   `previewTruncated` + 提示；**创建**预览的 10 上限仍未实现（既有 create 切片
   缺口，本切片未改变）。提交始终生成全部实例（服务端语义）。
6. **skipped 空槽可视化**：编辑模式默认不显示 ghost 标记（OD-08 a）；skipped/
   tombstoned/out-of-grid 产品继续由既有可见性纯函数隐藏。
7. **无真栈 e2e / 无私有 materializer 验证**：未起栈、未调用 RPC handler；真实
   后端对 `updateRelation`/`deleteRelation`/`skipRelationInstance` 的落地、
   下游引用守卫具体码名、in-grid 计数与 undo 分组未在本轮验证。真栈 UI e2e
   属后续切片（隔离栈 workers=1、retries=0；不得以 jsdom 宣称完成）。
8. **Undo 分组**：`SKETCH_V2_OUTPUT_UNDO_GROUP` 缺省 off；design/output 两段式
   undo 仍是 CCB 开放项。本切片的“一次批次一次 undo”指设计 EditTxn 口径
   （与既有 Mirror 证据 §5.2 一致）。
9. **外部设计换代**：编辑会话期间 relation 被并发删除/换 kind/seed → 提交
   fail-closed（`relation-not-found` 或 shared 码）；不做本地自动重指。
10. **能力账本/注册表**：未更新（主会话统一集成）；无产品入口/能力翻转声明。

---

## 7. 回滚

- **代码**：删除两个新增 internal 模块与四个测试文件；还原
  `SketchEditBatchBuilder` 三方法、gizmo 编辑分支/预览标记、`PartStudioCanvas`
  的关系会话/抑制/Delete 路由/菜单接线、`CanvasContextMenu` 关系项与确认框、
  store session `relationId`、i18n 键、`sketch-v2-editor.test.ts` 断言。
- **运行时**：保持 `VITE_SKETCH_V2_RELATIONS=off`（产品缺省）→ 关系菜单/编辑/
  skip/delete 不可达；v1/v2 只读行为与既有逐字一致。服务端 relation gate off
  时所有 relation op 仍稳定拒绝。
- **数据**：无 schema/迁移；skip/update/delete 只在 flag on 时写入；回滚后数据
  仍可严格读，写面 fail-closed（不 strip/不 downgrade/不展开为独立副本）。
- **依赖**：无 shared/backend/native 变更；无需发布配对。

---

## 8. 非宣称

- 不宣称 AIRR/relations ADR 已批准；不宣称 CCB/ARB 签字、接口冻结或产品启用。
- 不宣称 Onshape 1:1；`SK-E07`（Mirror）/`SK-E08`（Pattern）仍 `not-collected`，
  W0-A `accepted=0`；Help 二次整理不是 live 证据。
- 不宣称 Mirror 编辑、悬停徽标、skipped ghost、创建 >10 预览、solver 传播、
  Region 输出过滤、下游重 pin、多用户/ACL、release 已实现。
- 不宣称真栈 e2e/undo/冷开/下游守卫已在本轮验证；证据等级为工作树单元/jsdom。
- 不宣称 Gate/Stage/能力账本/release 改变：**G0 NO-GO、G1 formal 0/15、G2 未
  冻结、G3 未开始、Stage 1 未启动、无 release。**
