# R-Sketch Relations v2 Mirror `Edit mirror` Web 证据（2026-12-10）

> **状态：IMPLEMENTED-DEFAULT-OFF（web-only；无真栈 e2e；未产品启用；未 CCB）。**
> 不是 AIRR/ADR/CCB 批准，不是能力 full，不是 Onshape 1:1，不是 v1 退役，不是
> Gate/Stage/release 证据。未 commit / push / publish。本文只登记本轮工作树实现、
> 门控、测试计数与诚实残留；Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、
> G3 未开始、Stage 1 未启动、无 release；W0-A accepted=0。**
>
> 依据（均为 Draft）：`AIRR-P1A-SKETCH-RELATIONS-MANAGE-UI-DRAFT-2026-12-10.md`
> （OD-06 / M-A8 / §3.2.5 Mirror 管理）、
> `ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`（§3 账本 / §4 op / §5 UI 接线），
> 以及既有 Mirror create 真栈 UI e2e 与 manage web/UI e2e 证据。上一 manage 切片
> 将 `Edit mirror` 登记为延期（`IModelApp.tools.run` 无参数通道）；本切片用
> **store 一次性 handoff** 关闭 OD-06，不新增第二工具/第二预览/第二 undo。
>
> 范围：仅 `luban-cad/apps/web`。**未改** `packages/shared`、私有仓、契约/冻结
> 文件、能力账本、`docs/README.md`/checkpoint/board/backlog。**未新增** RPC 方法、
> schema、账本字段、工具、toolId；写仍只经既有 `applyV2Edit`（恰一条
> `updateRelation`）。

---

## 1. 范围与实现

### 1.1 用户可见动作

| 动作 | 入口 | 写（一次用户动作 = 一个批次 = 一次 undo） |
|---|---|---|
| **Edit mirror** | 选中 Mirror 生成实体/顶点/约束 → 画布右键 `编辑镜像关系…` | 生产 `Sketch.Mirror` 进入**仅换轴**编辑态；Enter 一次 `applyV2Edit` / 恰一条 `updateRelation`（`parameters = {kind:"mirror", mirrorLine:{kind:"sketchLine",entityId}}`） |

- **seeds 固定**为持久账本 `seedEntityIds`，编辑态不提供 seed 拾取；只有镜像线
  可变。
- 进入编辑态即加载持久镜像线并高亮；预览用 shared
  `expandSketchRelationPlan` 对新轴做镜像反射（`preview:` 占位实体仅显示）。
- **取消**：Esc / 右键 / 命令行“退出工具” → 零写退出；非法轴/陈旧 relation/
  seed 集变化/服务端拒收 → 稳定码 toast + 零写。
- **提交成功**：清空 v2 选择、toast `已更新镜像关系；可通过撤销恢复`、退出工具
  （一次性编辑会话）。
- Pattern 关系的菜单仍是 `编辑阵列关系…`（同一 gizmo）；Mirror 菜单**不出现**
  `编辑阵列关系…`/`跳过实例`；Pattern 菜单**不出现** `编辑镜像关系…`。

### 1.2 文件（相对仓库根）

新增（web）：

- `luban-cad/apps/web/src/modules/part-studio/test/sketch-mirror-relation-edit-v2.test.ts`
  —— 持久 relation 解析、仅换轴计划、`updateRelation` 提交（8 tests）。
- `luban-cad/apps/web/src/modules/part-studio/test/SketchMirrorTool.edit.test.ts`
  —— 生产工具编辑态 handoff/预览/提交/取消（假 sketch system；8 tests）。

修改（web）：

- `src/modules/part-studio/types.ts` —— `SketchMirrorEditSession`
  （`relationId` + 会话内 `sessionId`，非持久身份）；`sketch.mirrorEdit` 会话字段。
- `src/modules/part-studio/stores/use-part-studio-store.ts` ——
  `startSketchMirrorEdit` / `consumeSketchMirrorEdit` / `clearSketchMirrorEdit`
  （一次性 handoff；仅活动草图、无 pattern 会话时接受；`enterSketch`/`exitSketch`
  复位；带 `sessionId` 的清理只清自己消费的会话）。
- `src/modules/part-studio/tools/sketch/sketch-mirror-relation-v2-logic.ts` ——
  `resolveSketchV2MirrorEditRelation`（存在/kind/同草图 line/非 seed/非
  relation-owned/external/非退化）、`planSketchV2MirrorRelationUpdate`（持久 seed
  固定 + shared 展开 + `preview:` 投影 + 抑制候选）、
  `commitSketchV2MirrorRelationUpdate`（一次 `applyV2Edit` 恰一条
  `updateRelation`）。
- `src/modules/part-studio/tools/sketch/SketchMirrorTool.ts` —— `Edit mirror`
  编辑态：安装消费 handoff、加载持久轴、仅轴拾取、shared 预览、Enter 提交、
  Esc/右键零写退出、relation/seed 集复验、成功后清选择退出；`onCleanup`
  按 `sessionId` 清理；`onRestartTool` 编辑态直接退出（不漂移成创建流程）。
- `src/modules/part-studio/internal/sketch-v2-relation-target.ts` —— 菜单模型的
  `edit` 动作支持 `relationKind:"mirror"`（kind 判别；Mirror 无 skip）。
- `src/modules/part-studio/canvas/CanvasContextMenu.tsx` —— `Edit mirror…` 文案与
  回调（`onEditRelation` 目标 kind 扩至 mirror）。
- `src/modules/part-studio/components/PartStudioCanvas.tsx` —— `Edit mirror`
  宿主接线：v2 门 + relation/轴复验 → `startSketchMirrorEdit` → 生产
  `Sketch.Mirror`（`IModelApp.tools.run`）；与 pattern 会话/已激活 Mirror 工具
  互斥；连接/Part Studio/设计换代清 handoff；启动失败清 handoff + 稳定码。
- `src/common/i18n/locales/{zh-CN,en}/part-studio.json` —— `editMirror` 菜单文案、
  `editPickAxisV2` 提示、`updatedMirror` toast。
- 测试期望同步（仅状态形状/菜单新增，非行为放水）：
  `test/use-part-studio-store.test.ts`（初始/进出草图 `mirrorEdit: null` + 新
  session 用例）、`test/sketch-v2-relation-target.test.ts`（Mirror 菜单新增
  Edit）、`test/CanvasContextMenu.v2-relations.test.tsx`（Edit mirror 文案/回调，
  无 Edit pattern/skip）、`test/PartStudioCanvas.v2-relation-visibility.test.tsx`
  （宿主 handoff + 菜单 gating 3 tests）、`test/SketchDialog.test.tsx` /
  `test/PartStudioCanvas.test.tsx`（精确 sketch 状态快照仅加 `mirrorEdit: null`）。

未改：`packages/shared`、私有仓、RPC/schema/账本/契约冻结文件、工具注册表、
`toolId`、能力账本/README/checkpoint/board/backlog。

---

## 2. 会话 / 事务设计

### 2.1 一次性 handoff（无全局可变工具参数）

`IModelApp.tools.run(toolId)` 没有参数注入通道。宿主在启动生产
`Sketch.Mirror` 前写入 store `sketch.mirrorEdit = { relationId, sessionId }`；
工具 `onPostInstall` 在 v2 分派成功时**消费并清零**（`consumeSketchMirrorEdit`），
随后从当前设计读面重新解析 relation，而不是信任宿主快照：

1. `resolveSketchV2MirrorEditRelation(design, relationId)`：relation 存在、
   kind=mirror、`mirrorLine` 为同草图 canonical line、非 seed、非
   relation-owned/external/projected/imported、非 annotation、非退化；
2. `planSketchV2MirrorRelationUpdate`：seed 集 = 持久账本（不合成/不替换），
   以持久轴做 shared 展开预览。

`sessionId` 是 store 内单调 nonce（非 StableId）：工具 cleanup 只清
`clearSketchMirrorEdit(sessionId)` 匹配的会话，避免“前任工具 cleanup 误清后继
工具刚写入的 handoff”。宿主的运行失败/连接/Part Studio/设计换代清理不带
`sessionId`（无条件清）。

### 2.2 编辑交互

- **轴 pick**：复用 `pickSketchV2Entity`（唯一 v2 命中权威）+ `revalidateSketchV2ToolPin`；
  新轴经与持久轴同一分类/退化门 + shared 展开复验（非 seed、seed 不落轴、无
  精确重叠）后才更新本地轴/预览；失败保留上一个有效轴并透出稳定码（零写）。
- **提交**：Enter → pin 复验 → **最新设计**重新解析 relation/kind/seed 集
  （与安装时捕获的 seed 集逐项比较）→ 当前轴重建计划 → **一次** `applyV2Edit`
  恰一条 `updateRelation`；成功后清 v2 选择并退出。服务端失败（含
  `sketch/relation-disabled`）原样透出、零写、保留编辑态供重试。
- **取消**：Esc / 右键 / 退出工具 → 零写退出；不产生 revision/designHash/
  journalSeq/idMap 变化、无 v1 `applyUpdate`、无独立几何 op。
- **冲突互斥**：`Edit mirror` 入口在 Pattern gizmo 会话或 `Sketch.Mirror` 工具
  激活时不显示；处理器再次防御性拒绝。不会覆盖未完成的 Pattern 草稿，也不会
  把编辑 handoff 留给创建流程误消费。

### 2.3 生命周期

- 工具安装消费 handoff；提交/取消/右键/失败路径退出工具。
- `onCleanup` 重置编辑字段并按 `sessionId` 清理残留（消费后为 no-op；不误清
  后继 handoff）。
- 宿主在 `connection.key` / Part Studio / 设计 `sketchId` / `sketchRevision`
  变化时无条件清理未消费 handoff。
- 无 handoff 时 `Sketch.Mirror`（ribbon 创建）行为逐字不变。

---

## 3. 门控与 off 行为（精确口径）

| 行为 | off（产品缺省） | 开启条件 |
|---|---|---|
| `编辑镜像关系…` 菜单项 | 不显示（`relationMenu` 不注入） | `VITE_SKETCH_V2_RELATIONS=enforce` + `VITE_SKETCH_V2_EDITOR=enforce` + v2 mode≠off + 活动 v2 设计 pin + `canEdit` |
| 编辑工具启动 | 不可达 | 同上 + 选择经账本解析到单条 mirror + 持久轴/seed 复验通过 |
| 工具安装分派 | v1 路径逐字不变 | v2 门内消费 handoff；blocked/非 v2 时清 handoff、稳定码、零写退出（**不回退 v1/创建**） |
| 写 | 无入口、无批次 | 一次 `applyV2Edit`（`applySketchEdit`）唯一门；恰一条 `updateRelation` |
| 显示/拾取 | 既有行为逐字不变 | 既有 `sketch-v2-relation-visibility`；编辑预览为 dynamics 显示层，零写 |
| Pattern 菜单/编辑/删除 | 不变 | Mirror `edit` 仅为 kind 判别新增；Pattern 路径逐字不变 |

- 编辑会话不写 store/params/BIS；预览/取消/失败零写。
- `mirrorEdit: null` 是唯一新增的 store 会话字段；off 路径既不写也不读该字段
  （`clearSketchMirrorEdit` 对 null 为 no-op）。

---

## 4. 稳定码（web 新增 + 复用）

| 场景 | 码 |
|---|---|
| 编辑时 relation 消失 / kind 变化 | `web-sketch-v2-relations/relation-not-found`（web 新增；`reason=relationMissing/kindMismatch`） |
| 编辑 handoff 在 v2/relations 门不可用（防御） | `web-sketch-v2-relations/system-unavailable`（既有 web 码） |
| seed 集在会话期间变化 | `web-sketch-v2-relations/relation-not-found @ editRelations.seedEntityIds`（`reason=seedSetChanged`） |
| 轴为 seed | `sketch/relation-invalid @ editRelations.mirrorLine.entityId`（`reason=mirrorLineInSeeds`） |
| 退化轴 / 非 line / annotation | `sketch/relation-invalid`（`reason=degenerateMirrorAxis/mirrorLineNotLine`） |
| relation-owned 轴 | `sketch/relation-cycle`（`reason=nestedRelationAxis`） |
| external/projected/imported 轴 | `sketch/relation-seed-unsupported`（`reason=externalAxisUnsupported/externalMirrorLineUnsupported`） |
| 缺轴实体 | `sketch/relation-seed-missing`（`reason=mirrorLineMissing`） |
| 非法 ID | `sketch/invalid-value`（计划层）/ `sketch/relation-invalid`（提交守卫） |
| seed 落新轴 / 反射重叠 / 超限 | shared `sketch/relation-invalid` / `sketch/relation-regeneration-failed` / `sketch/relation-limit`（shared 展开原样透出） |
| 后端 relation gate off | `sketch/relation-disabled` 原样透出 |
| 传输失败 | `web-sketch-v2-edit/transport-failed`（既有） |

失败分支不携带 revision/idMap；不假成功；无 v1 回退。

---

## 5. 验证（实际执行与计数；2026-12-10）

工作目录：`luban-cad/apps/web`；pnpm：`corepack pnpm@10`。

| 验证 | 命令 | 结果 |
|---|---|---|
| 类型检查 | `corepack pnpm@10 exec tsc --noEmit -p tsconfig.json` | **PASS（exit 0）** |
| 新增 + 关键定向 | `corepack pnpm@10 exec vitest run`（`sketch-mirror-relation-edit-v2`、`SketchMirrorTool.edit`、`sketch-mirror-relation-v2`、`sketch-v2-relation-target`、`CanvasContextMenu.v2-relations`、`use-part-studio-store`、`PartStudioCanvas.v2-relation-visibility`） | **7 files / 98 tests passed** |
| 相邻批次（含 create/manage/delete） | 上列 + `sketch-mirror-logic`、`sketch-pattern-relation-v2`、`sketch-pattern-relation-v2-manage`、`sketch-v2-relation-commit` | **11 files / 153 tests passed** |
| Mirror create 回归 | `sketch-mirror-relation-v2.test.ts` | **17/17 passed** |
| web 全量 | `corepack pnpm@10 test` | **261 files / 4720 tests passed**（切片前基线 259/4700；净增 2 files / 20 tests = 新增 16 + store 1 + host 3） |
| ESLint | 上列变更源码与测试文件 | **PASS（exit 0）** |

备注：全量运行包含既有 jsdom `HTMLCanvasElement.prototype.getContext` 未实现
告警（`SketchEntityPicker` 测试噪声），非失败；本切片未新增该噪声。

覆盖点（摘要）：

- **持久解析/计划**：mirror → 持久轴/seed；缺失/非 canonical/kind 不符/非 active
  index-0 实例稳定拒绝；新轴载荷、shared 反射几何（新轴）、`preview:` 仅显示、
  输入零突变；seed/退化/非 line/relation-owned 轴拒绝。
- **提交**：一次 `applyV2Edit` 恰一条 `updateRelation`；无几何/relation 其它 op；
  无 v1；服务端 gate off 原样透出；system 未就绪/伪造 plan 零发送。
- **工具编辑态**：安装消费 handoff（store 清零）、seeds 固定、持久轴载入、shared
  预览、零写；轴 pick 复用分类/展开门（seed 轴拒绝且保留上一个有效轴）；
  Enter 成功清选择/退出/一次批次；Esc/右键零写退出；relation 缺失/seed 集变化
  稳定码零写退出；服务端拒收保留编辑态；cleanup 按 sessionId 清理且不误清后继
  handoff；无 handoff 时创建流程不变。
- **菜单/宿主**：Mirror 选择显示 `编辑镜像关系…` + `删除镜像关系…`（无
  Edit pattern/skip）；Pattern 选择只显示 `编辑阵列关系…`；`Sketch.Mirror`
  激活时关系项隐藏；`Edit mirror` 只写 store handoff + 启动生产工具，零 RPC。
- **既有路径**：Mirror create 17/17、Pattern manage 15 tests、Delete/skip 路由
  tests 全绿；仅精确 sketch 状态快照补 `mirrorEdit: null`。

---

## 6. 已知缺口（诚实登记）

1. **Mirror 只有镜像线参数**：`SketchMirrorParametersV1` 仅 `mirrorLine`；本切片
   不提供 count/方向/第二方向等参数编辑（Mirror 渲染无这些参数）。
2. **seed 不可编辑**：`updateRelation` 契约 kind/seed 集不可变；编辑态固定持久
   `seedEntityIds`，不提供 seed 增删。
3. **无真栈 e2e**：未起隔离栈、未调用真实 RPC handler；`updateRelation` 的
   服务端落地、下游引用守卫具体码名、undo 分组与冷开未在本轮验证。真栈
   `Edit mirror`（换轴 → 一次 `updateRelation` → undo/redo/冷开 + 陈旧/拒收负例）
   属后续切片（隔离栈 workers=1、retries=0；不得以 jsdom 宣称完成）。
4. **无可视基线/徽标**：入口仅右键菜单（OD-02 a）；Onshape 悬停图案图标/徽标
   overlay 未做；`SK-E07` 仍 `not-collected`，文案不宣称 live 1:1。
5. **预览不抑制持久生成产品**：编辑预览是 dynamics 覆盖层；旧镜像生成几何在
   设计中仍可见（Pattern manage 的 UI-only 抑制未套用到 Mirror 工具）。
6. **一次性编辑会话**：提交成功即退出工具；不支持连续多次换轴而不退出。
7. **Undo 分组**：`SKETCH_V2_OUTPUT_UNDO_GROUP` 缺省 off；design/output 两段式
   undo 仍是 CCB 开放项。本切片的“一次批次一次 undo”指设计 EditTxn 口径。
8. **下游 RegionRefV2 自动 re-pin 未实现**（OD-12 a fail-closed）；旧 pin 在
   设计头变化后仍 fail-closed，不自动重指。
9. **单写者**：无多用户/ACL/push-checkpoint 边界验证。

---

## 7. 回滚

- **代码**：删除 `resolveSketchV2MirrorEditRelation` /
  `planSketchV2MirrorRelationUpdate` / `commitSketchV2MirrorRelationUpdate` 与
  `SketchMirrorTool` 编辑态分支/handoff；还原 store session 字段与三个 action、
  `types.ts`、`sketch-v2-relation-target.ts` 的 mirror edit 动作、
  `CanvasContextMenu` 的 `Edit mirror…`、`PartStudioCanvas` 的镜像编辑接线与
  清理 effect、i18n 键；删除两个新测试文件并还原精确 sketch 状态测试期望
  （`mirrorEdit: null`）。既有 create/Pattern manage/Delete 路径不受影响。
- **运行时**：保持 `VITE_SKETCH_V2_RELATIONS=off`（产品缺省）→ `Edit mirror`
  不可达；`Sketch.Mirror` 创建与 v1 行为逐字不变；服务端 relation gate off 时
  一切 relation op 稳定拒绝。
- **数据**：无 schema/迁移；只在 flag on 时经 `updateRelation` 写入；回滚后数据
  仍可严格读，写面 fail-closed（不 strip/不 downgrade）。
- **依赖**：无 shared/backend/native 变更；无需发布配对。

---

## 8. 非宣称

- 不宣称 AIRR/relations ADR 已批准；不宣称 CCB/ARB 签字、接口冻结或产品启用。
- 不宣称 Onshape 1:1；`SK-E07`（Mirror）/`SK-E08`（Pattern）仍
  `not-collected`，W0-A `accepted=0`。
- 不宣称 Mirror 编辑已真栈验证、undo/redo/冷开/下游守卫已在本轮验证；证据等级
  为工作树单元/jsdom（工具生命周期用假 sketch system）。
- 不宣称 seed 编辑、Mirror count/其它参数、悬停徽标、skipped ghost、Pattern
  create >10 预览、solver 传播、Region 输出过滤、下游重 pin、多用户/ACL、
  release。
- 不宣称 Gate/Stage/能力账本/release 改变：**G0 NO-GO、G1 formal 0/15、G2 未
  冻结、G3 未开始、Stage 1 未启动、无 release。**
