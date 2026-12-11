# v2 草图删除生命周期 Draft 设计（2026-12-10）

> 状态：**Draft 设计提案（只读研究）；不是 AIRR/ADR/CCB 批准，不是实现，不是 C5
> 开始/授权，不是删除/迁移执行，不是能力 full/1:1，不是 Gate/Stage/release 证据。**
> 本文只新增自身；不改产品代码/契约/默认值/flags/能力账本；不改
> `docs/README.md` 或其他总表；不 commit/push/publish；未读取或写入用户数据。
>
> **Gate 不变**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0。
>
> 输入（相对路径）：
> - `docs/architecture/C5-V1-RETIREMENT-READINESS-2026-12-10.md`（B1-01、RPC-06、
>   LC-04、B0-08）
> - `docs/architecture/SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md`（S-04、P-09、
>   W-03、W-16）
> - `docs/architecture/V2-SKETCH-CREATION-EVIDENCE-2026-12-09.md`（W-03）
> - `docs/architecture/W16-V2-SKETCH-EDIT-ENTRY-EVIDENCE-2026-12-09.md`（W-16）
> - `docs/architecture/V2-PROGRESS-CHECKPOINT-2026-12-09.md`
> - `docs/architecture/S1-IDENTITY-LIFECYCLE-SHARED-EVIDENCE-2026-12-09.md`
> - `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`、
>   `docs/architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md`
> - `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`docs/architecture/EXCEPTIONS.md`
>   （X-05、X-30、X-31、X-34）
> - 公开源码（只读）：`luban-cad/packages/shared`、`luban-cad/apps/web`
> - 私有 backend（仓外，只读参考）：只按**能力类别**引用；本文不写私有路径、
>   源码、日志、用户数据或 native 证据。
>
> 说明：本设计**没有复跑测试**，也没有访问真实用户数据；文中“当前行为”均为
> 2026-12-10 工作树的只读代码审阅结论，必须由 §5 的真栈/契约证据关闭，不能当作
> 已实现或已批准。

---

## 0. 摘要与推荐

**缺口一句话**：v2 草图已有创建（W-03）与编辑入口（W-16），但没有删除生命周期。
v2 创建成功后取消、树上删除 v2 草图行、以及任何后续 v2 删除，仍走 legacy
`deleteSketch` FeatureOp。该路径在 v2 行上的设计/输出/缓存/身份清理没有契约、没有
稳定错误码、没有幂等、没有设计 pin，也没有真栈证据；引用守卫只覆盖
sketch→feature drive 边，漏掉 target-only 引用。C5 的 B1-01 因此未关闭。

**推荐（提案，不是决定）**：

1. **单一 v2 删除生命周期**：私有后端实现一个 v2 删除用例（引用守卫 → 单一
   `EditTxn` 内清 drive 边/派生缓存/身份记录 → 删元素（级联 design/solve receipt/
   output unique aspect）→ 追加 CommandJournal 删除事件 → 一次 save），一次用户
   操作 = 一次 undo。
2. **新 additive RPC `deleteSketchV2`**（严格 canonical `sketchId` + revision/
   designHash pin + 必填 idempotency key；稳定错误码），在**未发布的 1.90.0 列车**
   续车；不修改 legacy `deleteSketch` 的请求/响应形状，也不新增第二套 v2 删除语义。
3. **引用默认 fail-closed**：被任何 feature 行（含 suppressed、含 target-only
   `endVertexRef`/`endVertexRefV2`）结构引用即拒收，零写；不做隐式级联。显式级联
   只在未来另立 ADR + HITL 后考虑。
4. **Web 单点路由**：SketchDialog 取消/清除平面、FeatureTree/PartStudioSidebar
   删除 v2 行时，复用 W-16 的 v2/legacy 分类器取当前设计 pins，走
   `deleteSketchV2`；legacy 行继续走 legacy `deleteSketch`（逐字不变）。当 v2 删除门
   开启时，legacy `deleteSketch` 对 v2 行必须稳定拒收（`sketch/delete-v2-required`），
   不允许两条路径都能删同一张 v2 草图。
5. **默认 off**：后端 `SKETCH_V2_DELETE=off`；Web 复用既有
   `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off` 组合门（不新增 Vite
   flag，除非 Owner 要求独立 kill switch）。所有产品启用/CCB/发布门不变。

---

## 1. 现状与缺口

### 1.1 契约与实现面（公开）

| 面 | 现状 | 位置（相对路径） |
|---|---|---|
| legacy 删除请求 | `FeatureOp` 判别项 `{ kind: "deleteSketch"; sketchId: string }`；无 requestVersion、无 design pin、无 idempotencyKey | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`（`FeatureOp`，约 L1525-1526） |
| legacy 删除结果 | `FeatureOpResult` 仅 `{ok:true, featureId?}` / `{ok:false, error}`；错误是自由文本，不是稳定码（约 L1583-1585） | 同上 |
| v2 创建 | `createSketchV2` additive（1.90.0 未发布列车）；严格 request/response parser；服务端单一 `EditTxn` 创建元素 + 空 design；output 在第二个内部事务（默认 off） | 同上（约 L2500-2740）；`luban-cad/packages/shared/src/rpc/v2-fields.ts`（`CREATE_SKETCH_V2_*`，约 L3500-3820） |
| v2 编辑 | `applySketchEdit` 严格请求（`sketchId` + `baseRevision`/`baseDesignHash`/`baseJournalSeq`）；编辑批次一次 undo | 同上（约 L2076-2126、L2707-2714） |
| v2 设计读 | `getSketchDesign`（element id 与 canonical `lbid_` 两种寻址；稳定 unavailable 码） | 同上（约 L2693-2705、L1900-1909） |
| 中央 v2 写门 | `guardRpcV2WriteOp` 只拦 `insertFeature`/`updateParams` 的 v2 声明；`deleteSketch` 不含 v2 标记，**恒放行** | `luban-cad/apps/web/src/modules/part-studio/internal/rpc-v2-write-gate.ts`（`featureOpHasRpcV2Write` 约 L1128-1133；`guardRpcV2WriteOp` 约 L1211-1235） |
| DSL/Agent | `opDsl` 有 `deleteSketch` 文本形态；Agent 白名单/工具族不感知 v2 删除 | `luban-cad/packages/shared/src/opDsl.ts`（约 L68-72、L155-156、L486-488）；`.../modeling/agent.ts` |
| 接口版本 | `LubanFeatureRpcInterface.interfaceVersion = "1.90.0"`；未发布、CCB 未签收；1.89 backend 不能服务 1.90 web，1.90 backend 可服务 1.89 web；R2 应用层门未实现 | `LubanFeatureRpcInterface.ts`（约 L2609）；`docs/architecture/INTERFACE-FREEZE-MATRIX.md` |

私有 modeling-server（类别级，只读审阅）：

- legacy `deleteSketch` 校验段：存在性（按 legacy params 读取）+ “被特征引用”
  守卫（扫 sketch→feature drive 边，`sourceId === sketchId`），拒收文案为自由文本
  “草图被特征引用，不可删除（引用方: …）”。
- legacy `deleteSketch` apply 段：清 in/out drive 边 → 删 solved-cache envelope →
  `deleteElement` → 写非 invertible OpLog → save；**不触碰**私有身份账本，
  也不写 v2 design journal 删除事件。
- v2 feature 消费接线对 profile/section/path 建 sketch→feature drive 边；
  `ExtrudeParams.endVertexRefV2` 的 target-only 草图只参与预认证闭包/严格解析，
  **不建独立 drive 边**（代码审阅结论；C3 可另立切片修正，不应由删除逻辑假设）。
- 私有身份账本已具备 tombstone / undo-retire 能力（类别级），但当前 sketch 删除
  路径**没有调用**；region/vertex/entity 的分配也没有删除退役。

### 1.2 legacy `deleteSketch` 落在 v2 行上：逐件产物与风险

> 前提：W-03 greenfield v2 行保留空的 legacy bootstrap `params`（`entities: []`/
> `constraints: []`/plane）；C4 迁移行按 ADR-MAP-21 保留 legacy `Sketch.params`
> 原字节作为只读 `legacySolvedSnapshot`。两类 v2 行都能通过 legacy params 存在性
> 检查；删元素也会连同元素上的 legacy snapshot 字节一起删除。下面“预期”不是已
> 证明行为。

| 产物 | v2 删除应有语义 | legacy `deleteSketch` 当前代码审阅行为 | 证据状态 / 风险 |
|---|---|---|---|
| `LubanCAD.Sketch` 元素 | 删除 | `txn.deleteElement` 删除 | 旧行有证据；**v2 行无删除测试** |
| `LubanCAD.SketchDesign`（unique aspect） | 随元素原子删除 | BIS unique aspect 归元素所有；元素删除应级联 | **未证明**；若不级联会残留设计权威 |
| `LubanCAD.SketchSolveReceipt`（unique aspect） | 随元素删除 | 同上 | **未证明** |
| `LubanCAD.SketchOutputRecord` 1.0.5（unique aspect） | 随元素删除 | 同上 | **未证明**；output enforce 下必须无残留 |
| solved-cache envelope（repository 行） | 同事务删除 | 显式删除 solved-cache envelope（按 canonical sketchId） | 代码路径存在；v2 行未证明 |
| sketch→feature / 投影 drive 边 | 清 in/out | 扫 `sourceId===sketchId || targetId===sketchId` 删除 | 旧路径存在；**只覆盖 drive 边** |
| feature params 的结构引用 | 任一引用 → 拒收 | **只查 drive 边**；`endVertexRef`（legacy）与 `endVertexRefV2` 的 target-only 引用没有独立 drive 边，可被漏检 | **高风险**：删成功但下游特征引用悬空，下一次刷新/重建失败或 status=1 |
| 私有身份账本记录（sketch/plane/feature/entity/vertex/region） | tombstone，ID 永不复用 | **完全不触碰**；记录保持 active | **身份残留**；违反 S1 退役不变量/审计口径 |
| CommandJournal（ADR-MAP-09） | 端到端审计事件，不伪造设计 revision | 只有 legacy OpLog `deleteSketch` 入口；无 v2 design 删除事件 | 删除审计形状未定义 |
| 树/读面 | 行消失、设计读稳定 unavailable | 旧路径通常使树刷新；`getSketchDesign` 删除后行为未定义 | **未证明** |
| undo/redo | 一次删除 = 一次 undo；redo 重新删除 | legacy 单事务；output 是 aspect 随元素删除（预期 1 步） | **未测**；create 在 output enforce 下是 2 步 undo（W-03） |
| 错误面 | 稳定码 + 幂等 | 自由文本；第二次调用因元素不存在而报错（非幂等） | **无契约** |

**结论**：legacy `deleteSketch` 在 v2 行上“可能能删掉”，但它是**未定义、未验证、
非幂等、无稳定码、无身份退役**的路径，不能作为 C5 生命周期证据；且引用守卫漏掉
target-only 引用，存在破坏下游特征的真实风险。

### 1.3 取消新建流程（v2 创建成功后取消）

代码路径（相对路径）：

1. `luban-cad/apps/web/src/modules/part-studio/dialogs/SketchDialog.tsx`
   - `useV2Create = !editing && createGate.enabled`（约 L237）；创建请求在
     `handleConfirm` 的 v2 分支（约 L301-362）。
   - 创建成功：`createdSketchIdRef.current = result.sketchElementId`、
     `setNewlyCreated(true)`、`enterSketch(result.sketchElementId)`、
     `onConfirm?.(...)`（约 L348-353）。
   - `handleCancel`（约 L425-453）：当 `createdId !== undefined && applyOp && canEdit`
     时调用 **legacy** `applyOp({ kind: 'deleteSketch', sketchId: createdId })`；成功才
     `exitSketch`/`onCancel`；失败就地 Alert、对话框保持。
   - `handleClearPlane`（约 L462-491）：同样走 legacy `deleteSketch`，成功后清平面并
     退出草图模式。
   - `createdSketchIdRef` 只保存 **element id**，没有保存 create receipt 的 canonical
     `sketchId`/`sketchRevision`/`designHash`/`journalSeq`。
2. `luban-cad/apps/web/src/modules/part-studio/components/PartStudioCanvas.tsx`
   - 创建成功后宿主 `handleSketchConfirm` **不关闭对话框**，切换到编辑态
     （约 L1317-1337）；因此“创建成功后、第二次 ✓ 之前点 ✗/×”是可达路径。
   - SketchDialog 渲染处只传 `applyOp`/`createSketchV2`/`canEdit`（约 L2502-2525），
     没有删除传输。
3. `luban-cad/apps/web/src/modules/part-studio/hooks/useFeatureSystem.ts`
   - `applyOp` 是 legacy FeatureOp 传输（约 L297-332）；中央 v2 写门对 `deleteSketch`
     不生效（见 §1.1）。
   - `createSketchV2` 传输（约 L462-502）有连接/只读/租约/超时门，但取消不复用它。

**取消流程风险**：

- 在 `applyOp` 在场且 `canEdit=true` 时，v2 创建成功后取消必然落到 legacy
  `deleteSketch`；上面的残留/引用风险全部适用。
- 若宿主没有传 `applyOp`（或 `canEdit=false`），`handleCancel` 直接
  `exitSketch`/`onCancel`，**不会删除刚创建的 v2 行**，留下孤儿草图（生产宿主当前
  两者都有，但代码路径存在，且权限中途变化可达）。
- 删除失败只有自由文本 Alert；无稳定 code/path，用户/Agent 无法区分“网络失败、
  引用拒收、门关闭”。
- 创建门与删除能力没有配对：`SKETCH_V2_CREATE=on` 时若 v2 删除未启用/后端未部署，
  取消没有可靠语义。
- `handleClearPlane` 在“创建后已画了几笔”的 pending 草图上也会删除整张草图；对 v2
  目前同样走 legacy。该行为是否与 Onshape 一致未采集（见 §1.6）。

### 1.4 FeatureTree / PartStudioSidebar 删除入口

- `luban-cad/apps/web/src/modules/part-studio/tree/FeatureTree.tsx`
  - 草图/特征行右键删除项：`disabled={!canEdit || featureIdentityInvalid(menuNode)}`；
    合法 v2 身份行**可点**（约 L1854-1883）。
  - 注释明确“Onshape live：特征树删除草图/特征=直接删除（无确认框）；删除仍走
    `deleteSketch`/`deleteFeature` 标准事务，Ctrl+Z 可撤销”（约 L1864-1867）。
  - `featureEditBlocked` 只阻断**编辑**（v2 行禁入 legacy 对话框），注释说明
    “删除/抑制等不改写 params 的行仍按既有合法性判定”（约 L370-380）；删除没有 v2
    生命周期判断。
- `luban-cad/apps/web/src/modules/part-studio/components/PartStudioSidebar.tsx`
  - `handleDelete`（约 L480-509）：草图节点 → `applyOp({ kind:'deleteSketch',
    sketchId: node.id })`；特征节点 → `deleteFeature`。成功/失败 toast，不乐观改树。
  - 头注描述私有后端“引用即拒收；清投影驱动边后删元素”（约 L473-479），但这是
    v1 语义，未覆盖 v2 design/output/身份。
- 现有测试只钉 legacy 路由：
  - `SketchDialog.test.tsx`（约 L456-480：✗/清除平面 → `deleteSketch`）。
  - `PartStudioSidebar.test.tsx`（约 L165-174：草图删除 → `deleteSketch`）。
  - `FeatureTree.test.tsx`（约 L566：草图行删除直接回调）。
  - **没有 v2 删除行/取消的测试。**

### 1.5 引用守卫缺口（最重要）

当前 legacy 守卫是 **drive 边扫描**，不是 feature params 结构扫描：

- legacy 行插入时对 profile sketchId/sketchIds/profileSketchId/pathSketchId 建
  sketch→feature 边；v2 行对 `regionRefs`/`sectionRefs`/`profileRegionRefs`/
  `pathRefV2` 等同样建边（profile/消费角色）。
- `ExtrudeParams.endVertexRef`（legacy）与 `endVertexRefV2`（v2）的**目标草图**只是
  结构引用，不建独立 drive 边；私有 v2 消费侧会把它归为 output-only 供预认证，
  但删除守卫不读它。
- 因此：**A 草图作 profile、B 草图作 upToVertex 目标时，删除 B 会被 legacy 守卫
  放行**，extrude 行仍引用 B；下一次 rebuild/读面将失败或降级。该行为在 v1/v2 都
  可能存在，不是 v2 独有，但 v2 生命周期必须修掉，不能复制。
- `_referencedSketchIds` 这个审计概念名在公开/私有审阅范围内**没有同名符号**；
  对应的实际机制是：结构键递归收集（`sketchId`/`sketchIds`/`profileSketchId`/
  `pathSketchId`/`sourceSketchId`/`endVertexRef` 等）+ canonical v2 ref 解析 +
  drive 边。本设计以“feature params 结构扫描 + drive 边”作为守卫定义，不依赖
  概念名。

### 1.6 Onshape Help 语料与现有产品证据

- 语料中可确认：
  - 草图/特征右键菜单有 `Delete`（`docs/research/onshape-help-analysis/sections/
    foundations.md` 草图选中菜单；`ps-core.md` 特征参数化/可撤销口径）。
  - Feature list 有 `Show dependencies`（上箭头 parents、下箭头 children）
    （`sections/ps-advanced-mbd.md` 特征右键）；所有特征/Delete Part/绘图区 Delete
    均为参数化可撤销（`sections/ps-core.md`）。
- **未采集**：删除“被下游特征引用的草图”时 Onshape 的行为（允许并让下游报错 /
  拒绝 / 警告后级联），以及取消 pending 草图的确认/undo 语义。Help 语料没有该
  条目；本仓也未找到对应的 Onshape live 证据。不得声称本设计与 Onshape 1:1。
- 现有产品先例（不是 Onshape 语料证据）：
  - `docs/superpowers/specs/2026-11-13-tree-direct-delete-airr.md`：树删除草图/特征
    直接删除（无确认框），后端拒收（如被特征引用）原样透出 Error toast，Ctrl+Z
    可撤销。
  - `docs/superpowers/specs/2026-11-12-edit-ops-audit.md`：删除草图“直接删除；被
    特征引用拒收（后端文案）；引用解除后可删”。
- 本设计因此以“**最小破坏 + 可撤销 + 引用 fail-closed**”为默认，不凭空补级联。

---

## 2. 目标语义（提案）

### 2.1 领域规则

1. **只删除 v2 设计行**：请求必须指向 `paramsVersion=2` 的 sketch 行；legacy 行由
   legacy `deleteSketch` 处理。v2 删除不接受“按面积/序号/名字猜测”。
2. **精确身份**：canonical `lbid_` 是设计身份；可选 `sketchElementId` 只作一致性
   校验；canonical 与 element 不一致 → 稳定拒收，零写。
3. **设计 pin**：请求必须携带 `baseRevision` + `baseDesignHash`（取自当前
   `getSketchDesign`/create receipt）；任一与当前行/aspect 不一致 →
   `sketch/base-stale`，零写。这样用户删除的是“看到的那份设计”，并发编辑不会误删。
4. **引用 fail-closed**：任何 feature 行（含 suppressed、含跨代际引用、含
   target-only 引用）结构引用该草图 → `sketch/referenced-by-feature`，零写，返回
   引用方；不做级联、不做 area/index 兜底。
5. **原子删除**：元素、design/solve receipt/output unique aspects、solved-cache、
   身份记录 tombstone、drive 边、CommandJournal 删除事件全部在**同一
   `EditTxn`**；任何一步失败 → abandon，零残留/零半成功。
6. **一次用户操作 = 一次 undo**：删除不与 output 生成拆成两个事务；undo 一次恢复
   元素+design+output+身份记录状态；redo 一次重新删除。
7. **零残留**：删除后树/读面/缓存/身份账本/派生数据均不得把该草图当作活跃对象。
8. **默认 off**：后端门默认 off；off 在解析/寻址/读文档之前返回稳定码，零写。
9. **不降级**：不把 v2 设计展开回 v1 params；不把删除当作迁移/修复路径；不构建
   in-place repair。
10. **无第二套删除语义**：v2 行只经过 v2 生命周期；legacy 行只经过 legacy 生命周期；
    gate 开启时 legacy 对 v2 行稳定拒收。

### 2.2 目标清理矩阵

| 对象 | 删除动作 | 事务 | 证据 |
|---|---|---|---|
| `Sketch` 元素 | `deleteElement` | 同一 EditTxn | BIS 真值：元素不存在 |
| `SketchDesign` unique aspect | 随元素级联（不单独删） | 同一 EditTxn | BIS 真值：0 aspect；design 读 unavailable |
| `SketchSolveReceipt` unique aspect | 随元素级联 | 同一 EditTxn | BIS 真值：0 aspect |
| `SketchOutputRecord` 1.0.5 unique aspect | 随元素级联 | 同一 EditTxn | BIS 真值：0 aspect；output 读 unavailable |
| solved-cache envelope（repository） | 显式删除（canonical sketchId） | 同一 EditTxn | 0 行；缓存冷开不复活 |
| sketch→feature / 投影 drive 边 | 删除 in/out | 同一 EditTxn | 0 悬挂边 |
| 身份账本（sketch/plane/feature/entity/vertex/region） | 全 owned closure tombstone（reason `deleted`），高水位保留 | 同一 EditTxn | recordState=tombstoned；ID 不复用 |
| CommandJournal | 追加既有 `commandJournal` 删除事件（idempotency/结果事实）；不伪造设计 revision | 同一 EditTxn | 链连续；undo 后行随事务回滚/按既有 reanchor 规则重建 |
| 树/读面 | 行消失；读稳定 unavailable | 下次 refresh | 树无行；无半设计 |
| legacy `Sketch.params` | 随元素删除（greenfield 是空 bootstrap；迁移行是只读 legacySolvedSnapshot）；不写回 v1 | 同一 EditTxn | legacy 读面不复活；迁移证据/report 另存 |

> “随元素级联”依赖 BIS unique aspect 归元素所有（iTwin bulk deletion 文档亦说明
> unique aspect 先于元素删除）。这是**预期实现路径，不是现有证据**；必须以 §5.5
> 的 BIS 真值 oracle 对 v2 行证明。若实测不级联，必须在同一事务显式删除这些 aspect，
> 仍保持一次 undo。

### 2.3 引用守卫规格（建议实现）

**目标**：在任何 `EditTxn` 之前，只读回答“这张草图是否被任何 feature 行引用”。

必查项：

1. **全部 feature 行**（本 scope + 可能的跨 scope/legacy 全局行），包括 suppressed。
   不做“当前 studio 无引用就放行”的乐观判断。
2. **单权威 params 读取**：v2 行走 ParamsEnvelope 权威；legacy 行走内联 params。
   损坏/不可解析的 feature 行 → `sketch/delete-reference-scan-failed`，零写（不得
   跳过损坏行）。
3. **结构键递归**：`sketchId`/`sketchIds`/`profileSketchId`/`pathSketchId`/
   `sourceSketchId`/`endVertexRef.sketchId`/`vertexRefs[].sketchId`/`projections[]`
   等；含 `endVertexRef`（legacy）与 `endVertexRefV2`（v2）target-only 引用。
4. **canonical v2 引用解析**：`RegionRefV2`/`loft sectionRefs`/`sweep
   profileRegionRefs`/`pathRefV2`/`axisRefV2`/`HolePositionRefV2` 的 `sketchId`
   （canonical `lbid_`）必须解析到目标草图元素；解析歧义/无效 →
   `sketch/delete-reference-scan-failed`。
5. **drive 边**：`sourceId === sketchId`（本草图驱动 feature/其它草图）是引用证据；
   `targetId === sketchId`（本草图消费其它投影源）不构成对本草图的引用——删除本草图
   应清退这些入边，不能因此拒收。作为纵深防御，不得只依赖 drive 边。
6. **其它草图的投影引用**：legacy `projections[].sourceSketchId` 使本草图成为源
   （source）时按引用拒收；本草图是消费方时只清理入边。当前 v2 行不可写
   external/projection，但仍应以测试证明不存在；不得因为“只扫 feature 行”而放行源
   方向的引用。
7. **Config overlay**：结构参数（草图引用/newBody/operation/refs 等）不允许被 config
   覆盖（现有结构覆盖拒绝路径），因此基础 params 扫描即可；若未来放开，必须同批
   扩展扫描。该假设需在 D2 测试中钉住。
8. **TOCTOU**：守卫完成后、`txn.start` 之前复查文档 changeset/epoch（与既有 N9
   预认证 stale 口径一致）；若变化 → 稳定 stale 拒收，零写。单写租约仍是第一道门。

引用命中时返回：`sketch/referenced-by-feature` + `referrers`（去重、限界的引用方
id；不含自由文本设计数据）。UI 展示“请先删除/重选下游特征/引用”。

### 2.4 被引用时的行为：fail-closed vs 显式级联

| 选项 | 语义 | 优点 | 缺点/风险 | 建议 |
|---|---|---|---|---|
| **A. fail-closed（推荐）** | 零写拒收，列出引用方；用户先处理下游 | 最小破坏；与现有 prod 行为（被引用拒收）一致；可审计；不引入 feature 链级联 | 用户需多步操作；与 Onshape 未采集行为可能不同 | **D1 采用** |
| B. 显式级联删除下游 feature | 一次删除草图 + 其（直接/传递）feature 消费者 | 一键清理 | 会破坏特征链/body 历史；需要 HITL 预览+确认；级联范围/顺序/回滚复杂；非最小破坏 | 仅在 Owner/ARB 另立 ADR+HITL 后 |
| C. 清空/重指引用 | 改写 feature params（删 regionRefs/换草图） | 保留 feature 行 | 静默改变设计意图；多数结构键不可经 updateParams 更换（现有“删特征后重建”裁决）；不可接受 | 不采用 |
| D. 只看 drive 边 | 当前 legacy 行为 | 实现便宜 | 漏 target-only/结构引用，产生悬空引用 | **禁止** |

**建议**：D1 只做 A；把“Onshape 对被引用草图删除的行为”列为未采集的决策输入
（§6.3-D13），不得用 B/C 冒充对齐。

### 2.5 undo / redo / 冷开 / 重建

- **一次删除 = 一个 EditTxn = 一个原生 undo**。output record 是元素上的 unique
  aspect，随元素在同一事务删除，不额外计一步；不能为了删除 output 另开事务。
- **undo**：恢复元素 + design + solve receipt + output + solved-cache + 身份记录
  状态 + drive 边 + journal 删除事件（原生 undo 回滚同一事务内的所有 BIS 变更；
  如果 CommandJournal 使用非 undoable 的高水位预约，按既有 X-34/reanchor 规则，
  不产生第二 undo 游标）。
- **redo**：重新执行同一删除事实；不得复活旧分支/复用被撤销的 ID（私有身份账本的
  allocator 高水位 / undo-retire 语义）。
- **冷开**：删除保存后关闭/重开文档，元素/design/output/cache/身份记录均不得复活；
  树/读面稳定 unavailable。undo 后 cold reopen 必须恢复同一 revision/designHash/
  output（按 output 生成策略）。
- **重建**：未被引用的草图删除不改变任何 body/特征图，不触发几何 rebuild；被引用
  时守卫拒收，因此不存在“先删后重建”的级联。若文档已有历史悬空引用（pre-existing
  corrupt），删除必须 fail-closed，不得以删除“清理”它。

### 2.6 tombstone / lineage / S1 身份

- S1 shared 生命周期口径（`luban-cad/packages/shared/src/modeling/identity-lifecycle.ts`；
  证据 `S1-IDENTITY-LIFECYCLE-SHARED-EVIDENCE-2026-12-09.md`）要求：
  删除身份 → tombstone，永不复活；ID 永不复用；split/merge 走显式 lineage；
  “deleted still active”/“id reuse” 是审计违规。
- 本设计的 v2 删除应在同一事务内：
  1. 对 sketch 记录及其 owned plane/feature 记录 tombstone（reason `deleted`）；
  2. 对该草图在私有身份账本中已分配的 entity/vertex/region 记录做 owned-closure
     tombstone（若私有账本可按 owner/parent 枚举；否则列为 D2b 阻塞，不能宣称零残留）；
  3. 保留 allocator high-water 与 operation receipt；不删除账本行（append-only）。
- 纯删除没有 successor，因此**不写 split/merge 类 lineage 边**；S1 的 delete
  tombstone 语义即可。若未来“删除并重建”需要 lineage，另立 ADR。
- **undo 与 tombstone**：tombstone 写在删除同一 `EditTxn`，undo 原生回滚记录状态
  到 active；不得把 tombstone 写到不可回滚的旁路，否则 undo 后身份与设计不一致。
- **ID 永不复用**：新草图必须得到新 `lbid_`；测试必须证明删除→新建不会复用旧 id。

### 2.7 X-30 / 迁移关系

- v2 删除只接受可严格读取的 v2 行；`paramsVersion=1`/pre-M3 1.0.4/
  `SCHEMA_PRE_M3_104_UNSUPPORTED` 一律不进入 v2 删除。X-30 的 recreate-only 结论
  不变；删除不得成为 in-place repair 或格式升级路径。
- C4 迁移报告/回执/哈希是 append-only 证据：迁移后删除草图**不回滚**迁移证据，也不
  把设计降级为 v1。报告/消费者必须容忍“报告中的 sketch 已删除”（按稳定码/实时读
  判断，不得把历史报告当作活跃对象）。
- 迁移行的 legacy `Sketch.params` 是元素上的只读 `legacySolvedSnapshot`；元素删除会
  一并删除这些字节。C5 KEEP-05 的“保留 legacy bytes”在用户删除后的适用范围需
  Owner 在 D0 明确（裁决点 D-16）；本设计建议：删除是新的用户数据动作，迁移报告/
  回执/hash 仍是审计证据，迁移 rollback 不得复活已删除草图，恢复只能走迁移前备份。
  该边界必须在 D2/D4 oracle 和 C4 回滚演练中钉住，不得让迁移报告假装 sketch 仍活跃。
- C5 的 FEAT-07（下游 region 引用迁移）是比本设计更强的门：本设计只保证“删除时
  有引用就拒收”，不替代“所有引用已迁移/重选”的 C5 逐文档矩阵。C5 P3/P4/P5 删除
  v1 前仍需 C4 全量分类/迁移/回滚演练。

### 2.8 HITL / 确认

- **未被引用**：沿用现有树删除直接执行（无确认框；`docs/superpowers/specs/
  2026-11-13-tree-direct-delete-airr.md` 的产品先例），因为它是标准事务、Ctrl+Z
  可撤销；P0-10 的“不可逆才强制 HITL”不适用。
- **被引用**：不删除，显示稳定错误和引用方；这是 fail-closed，不是静默失败。
- **未来显式级联**：必须 HITL 预览（列出将被删除的特征/body、顺序、影响范围）→
  确认 → 单事务提交 + 审计；不属于 D1。
- 若未来把删除做成不可撤销（例如脱离 undo 的批量清理），必须登记例外并走 HITL；
  本设计不支持该形态。

---

## 3. RPC / 契约选项

### 3.1 选项比较

| 选项 | 形态 | 优点 | 缺点 | 结论 |
|---|---|---|---|---|
| **A. 新 `deleteSketchV2`（推荐）** | 新 additive RPC：严格 request/response、canonical id、design pins、idempotencyKey、稳定错误码 | 与 `createSketchV2`/`applySketchEdit` 同族；严格校验/幂等/错误面；不破坏 legacy DTO；可独立 default-off 门；旧客户端方法缺失自然 fail-closed | 新增方法面 → 1.90 列车 scope/冻结/bundle/validator freeze 变更；需要 Web 路由；必须禁止 legacy 同时删 v2 行 | **采用** |
| **B. legacy `deleteSketch` additive v2 行为** | 在 FeatureOp 上追加可选 v2 字段/结构化错误，后端按行代际分派 | 不新增方法；现有 UI 可直接工作 | 改 legacy 请求/响应形状（`FeatureOpResult` 无 code 字段）；旧客户端/DSL/Agent 语义模糊；无法表达设计 pin/幂等；默认-off 门难做；易形成“同一 op 两代语义” | 不推荐 |
| **C. 复用通用 element delete** | 走 BIS/通用元素删除工具或 `deleteElement` 直通 | 实现最短 | 绕过 feature 引用守卫/身份退役/缓存清理/CommandJournal/稳定错误；违反 P0-05/P0-06/P0-10；审计与撤销语义不受控 | **禁止** |

### 3.2 推荐：A + 单一 v2 生命周期实现

- 私有后端只实现**一个** v2 删除用例（§2.2）；`deleteSketchV2` 是它的唯一传输。
- legacy `deleteSketch` 继续服务 legacy 行；**当 `SKETCH_V2_DELETE=on` 时**，对
  `paramsVersion=2` 行返回稳定拒收（`sketch/delete-v2-required`，legacy 结果以错误
  文本承载稳定码），零写。这样 v2 行只有一个删除语义；默认 off 期间保持现状，避免
  老客户端/测试行无法清理。
- C5 P3 删除 legacy `deleteSketch` 后，`deleteSketchV2` 成为唯一草图删除方法；
  不保留“通用 element delete”后门。
- 不重复使用 `applyFeatureOp` 删除 v2 行；不新增第二套 FeatureOp 删除语义。

### 3.3 提案 DTO（Draft；不是冻结契约）

```ts
// 新 additive 方法；与 createSketchV2 同族的严格 envelope。
deleteSketchV2(
  iModelKey: string,
  request: DeleteSketchV2RequestV1,
  sessionId: string,
  partStudioId?: string,
): Promise<DeleteSketchV2ResultV1>;

export type DeleteSketchV2ErrorCode =
  | "sketch/delete-v2-disabled"       // 门 off/非法；解析/寻址/读文档前返回，零写
  | "sketch/invalid-request"          // shared 严格 parser 拒收
  | "sketch/not-authorized"           // ACL/PEP
  | "sketch/lease-required"           // 写租约
  | "sketch/format-unavailable"       // 文档格式门
  | "sketch/not-v2"                   // legacy 行；必须走 legacy deleteSketch
  | "sketch/not-found"                // 目标不存在（非幂等重试）
  | "sketch/sketch-id-mismatch"       // canonical 与 element id 不一致
  | "sketch/base-stale"               // revision/designHash 与当前 head 不一致
  | "sketch/referenced-by-feature"    // 任一 feature 结构引用；带 referrers
  | "sketch/delete-reference-scan-failed" // 引用扫描不可判定/损坏行/歧义
  | "sketch/workspace-mismatch"       // workspace/partStudio scope 不一致
  | "sketch/idempotency-conflict"     // 同 key 不同 payload
  | "sketch/idempotency-corrupt"      // receipt 与当前状态矛盾（如行复活）
  | "sketch/journal-unavailable"      // CommandJournal authority 未接线
  | "sketch/invalid-design"           // 行/aspect 损坏；fail-closed，不做删除修复
  | "sketch/internal";

export interface DeleteSketchV2RequestV1 {
  readonly requestVersion: 1;
  /** canonical `lbid_` 设计身份（不是 legacy 元素 id）。 */
  readonly sketchId: SketchId;
  /** 可选一致性校验：若给出，必须解析到同一行。 */
  readonly sketchElementId?: string;
  /** 删除所针对的当前设计 head；必须与行/aspect 完全一致。 */
  readonly baseRevision: SketchRevision;
  readonly baseDesignHash: string; // sha256:<64 lowercase hex>
  /** 必填；同一 key+同一 canonical payload 幂等；不同 payload 冲突。 */
  readonly idempotencyKey: string;
  readonly workspaceId?: string;
  /** 可选 scope 声明；当前仅 partStudio。 */
  readonly workspaceKind?: "partStudio";
}

export interface DeleteSketchV2SuccessV1 {
  readonly ok: true;
  readonly kind: "v2";
  readonly sketchId: SketchId;
  readonly deletedRevision: SketchRevision;
  readonly deletedDesignHash: string;
  /** 删除命令在 CommandJournal 的 seq（不是设计 revision）。 */
  readonly journalSeq: number;
}

export interface DeleteSketchV2FailureV1 {
  readonly ok: false;
  readonly code: DeleteSketchV2ErrorCode;
  readonly error: string;
  readonly path?: string;
  /** 被引用时：去重、限界（如 ≤256）的引用方 id（feature/sketch）；
   *  不含自由文本设计数据。 */
  readonly referrers?: readonly string[];
  readonly diagnostics?: readonly SketchDiagnostic[];
}

export type DeleteSketchV2ResultV1 =
  | DeleteSketchV2SuccessV1
  | DeleteSketchV2FailureV1;
```

严格 parser 约束（提案）：

- 仅 plain object；unknown key、accessor、非有限数、稀疏数组拒绝；
- `requestVersion` 必须 1；`sketchId` canonical `lbid_`；
- `sketchElementId` 非空、非数字 key；
- `baseRevision` 非负整数；`baseDesignHash` `^sha256:[0-9a-f]{64}$`；
- `idempotencyKey` 非空、非纯数字、限长（沿用 shared `parseOpaqueKey` 口径）；
- `workspaceKind` 仅 `partStudio`；
- 成功分支必须带 canonical sketchId、revision/hash、journalSeq；失败分支不得携带
  revision/hash/journalSeq（无部分成功）；`referrers` 去重、限界；
- 响应必须先经 shared parser 自检后返回；Web 接收端再校验（同 create 模式）。

> `baseJournalSeq` 本提案**不要求**：删除只关心该草图的设计 head；文档级 journal
> head 会被无关草图/特征编辑推进，要求它会误伤正常删除。若 CCB 要求与
> `applySketchEdit` 三 pin 完全对称，可另加 optional `baseJournalSeq`（裁决点）。

### 3.4 服务端门序与事务（提案）

```
1. 解析 SKETCH_V2_DELETE：缺省/空/invalid = off → sketch/delete-v2-disabled
   （在请求解析、findByKey、文档读取之前，零写）
2. shared 严格 request parser（服务端接收端必须再跑；不信任 Web）
3. guardKey(write) / ACL feature.write / 写租约 assertHeld / 文档版本+格式门
4. workspace 解析（request.workspaceId 与 partStudioId 不一致 → workspace-mismatch）
5. CommandJournal idempotency 查询：
   - replay：校验 receipt 是删除事实、row 仍不存在 → 返回原 receipt；
     row 存在 → idempotency-corrupt/conflict（绝不二次删除）
   - none：继续
6. 由 canonical sketchId（+可选 element id）解析行：
   - 不存在 → not-found；paramsVersion=1 → not-v2
   - element id 不一致 → sketch-id-mismatch
   - 行/aspect 损坏 → invalid-design（fail-closed）
7. 校验 baseRevision/baseDesignHash 与当前设计 head 一致 → 否则 base-stale
8. 引用扫描（§2.3）：任一引用 → referenced-by-feature；扫描失败 →
   delete-reference-scan-failed；零写
9. 复查文档 changeset/epoch（守卫后窗口）→ stale 则零写
10. 单一 journal-aware EditTxn（CommandJournal）：
    - 删 in/out drive 边（投影防御）
    - 删 solved-cache envelope
    - 对 sketch/plane/feature/entity/vertex/region 记录 tombstone（owned closure；
      失败 → abandon）
    - txn.deleteElement(sketchId)（unique aspects 级联：design/solve receipt/output）
    - 追加 CommandJournal 删除事件（受影响 sketchId、idempotencyKey/payloadHash、
      result={deleted:true, deletedRevision, deletedDesignHash}）；不伪造设计 revision
    - end save（一次）
11. 返回成功 receipt（journalSeq=删除事件 seq）
```

其他要求：

- 与 `applySketchEdit` 一样，v2 删除依赖 CommandJournal authority；未接线稳定
  `sketch/journal-unavailable`，零写（不得退回 legacy oplog）。
- CommandJournal idempotency 的作用域是 document + workspace + server-derived actor +
  session；跨会话/重启后的重放不保证命中 receipt。D1 的幂等承诺只覆盖同一会话内的
  传输重试；跨会话幂等需 D-5 的 durable receipt 决策。
- 不写 legacy `updateSketch`/`Sketch.params`；不新增第二 undo 游标。
- 失败路径全部在 txn 前返回或 txn abandon；不得“先删一部分再报错”。
- 不调用通用 element delete 工具；只在生命周期用例内 `deleteElement`。

### 3.5 版本列车、握手、旧客户端

| 项 | 1.90.0 续车（推荐） | 1.91.0 新列车 |
|---|---|---|
| 现状 | 1.90.0 未发布、CCB 未签收，已叠加 C13/C4/C3/W-03 等 additive scope | 需要新 bump；两套未发布列车并行 |
| 冻结/bundle | 只更新一次 `contract-freeze`/bundle/validator freeze 的 1.90 scope | 需要 1.90+1.91 两次记录；协调成本更高 |
| 握手 | 1.90 backend 可服务 1.89 web（方法不存在时新 web fail-closed） | 1.90 backend 不能服务 1.91 web；跨列车更易漂移 |
| CCB | 需在同一 1.90 未发布列车签收扩大 scope（方法+parser） | 需签 1.91；1.90 可先冻结 |
| 发布 | `dist-backend` packaged shared 仍 1.86.0，必须先重建配对产物 | 同左；不会因新列车自动解决 |

**推荐**：并入 **1.90.0 未发布列车**。理由：1.90 尚未发布/未签收，重复 bump 没有
兼容收益；C5/B1-01 需要方法与 W-03/C3/C4 同批评审。若 CCB 决定先冻结 1.90，
则改用 1.91.0，并接受上述成本（裁决点 D-2）。

握手/旧客户端：

- 新 Web（1.90）+ 旧 backend（1.89）：方法缺失/握手失败 → Web 必须映射为
  `web-sketch-v2-delete/transport-failed` 稳定错误，**不得回退 legacy 删除**。
- 旧 Web（1.89）+ 新 backend（1.90）：旧 Web 只会 legacy 删除；若目标是 v2 行且
  `SKETCH_V2_DELETE=on`，legacy 稳定拒收（错误文本含 `sketch/delete-v2-required`），
  零写；要求用户升级或改用支持 v2 的客户端。R2 应用层版本门仍未实现，不能声称
  握手自动保护。
- backend 1.90 + `dist-backend` packaged shared 1.86：发布卫生缺口仍需先修复；
  本设计不把 artifact 当作已发布证据。

### 3.6 CCB / AIRR / ADR / 冻结门

新 RPC 方法必须：

1. **AIRR**（P0-04）：复用矩阵（shared `getSketchDesign`/`applySketchEdit`/
   `createSketchV2`、私有 v2 生命周期、Web W-16 分类器）、跨仓影响、回滚、测试计划。
2. **ADR**：删除生命周期（引用 fail-closed、身份 tombstone、CommandJournal 事件、
   幂等语义、legacy 退役策略）；若决定做显式级联，必须单独 ADR + HITL。
3. **接口冻结矩阵**：`LubanFeatureRpcInterface` 方法面 + `v2-fields.ts` parser
   变更；`interfaceVersion` 1.90.0（或 1.91.0）；`contract-freeze.json`、
   `generate-contract-bundle.mjs`、`check-contract-bundle.mjs --mode ci/release`；
   `check-rpc-validator-freeze.mjs`/`rpc-validator-freeze.json`（X-31）同 PR。
4. **CCB**：签收 1.90.0 扩大 scope（含 delete 方法/错误码/parser）；未签收前只能
   default-off/test-only，不能产品启用/发布。
5. **配对发布**：shared → backend → web 同批；旧客户端 fail-closed；release
   manifest/SBOM/provenance 由 release owner 执行，不改变 Gate/Stage。

### 3.7 legacy `deleteSketch` 对 v2 行的处理

| 阶段 | `SKETCH_V2_DELETE=off`（默认/过渡） | `SKETCH_V2_DELETE=on` |
|---|---|---|
| legacy `deleteSketch` 收到 v2 行 | 保持 2026-12-10 现状（未定义/弱清理；仅用于过渡，不作为证据） | 稳定拒收 `sketch/delete-v2-required`（错误文本承载 code），零写 |
| Web v2 删除 | 使用 legacy 现状（仅默认构建/未启用 v2 删除时） | 只使用 `deleteSketchV2`；不回退 legacy |
| C5 P3 后 | legacy 方法删除（主版本） | `deleteSketchV2` 唯一 |

> 不建议在 `SKETCH_V2_DELETE=off` 时也拒绝 legacy 删 v2 行：那会让默认构建下已存在
> 的 v2 测试行无法清理；也超出本切片默认-off 边界。产品启用必须把
> `SKETCH_V2_CREATE`/`SKETCH_V2_DELETE` 成对打开（写入 W-03/D1 的启用检查清单）。

---

## 4. Web UI

### 4.1 新 helper（提案，相对路径）

建议新增
`luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-delete.ts`：

- **gate**：复用 `resolveSketchV2CreateGate()` 的同一组合（`VITE_SKETCH_V2_EDITOR=
  enforce` + `VITE_SKETCH_V2_MODE≠off`）；不新增 Vite flag（除非 Owner 要独立
  kill switch，另批登记）。
- **分类**：复用 W-16 的 `readSketchV2EditEntryDesign()`/`classifySketchV2DesignRead`
  语义（同一判定，不新增第二套 v2/legacy 分类）；v2 分支需要当前
  `sketchId`/`sketchRevision`/`designHash`（可扩展该 helper 返回 identity pins，
  或新增同源只读函数，仍复用同一 classifier）。
- **请求构造**：shared 严格 parser 本地复验后再发送；`sketchElementId` 由树行传入，
  canonical id/revision/hash 来自设计读（或 create receipt 仅在“创建后未编辑”的
  优化路径；统一走设计读更简单）。
- **响应解析**：shared 严格 parser 再校验；非法结果 →
  `web-sketch-v2-delete/invalid-result`；backend `sketch/*` 码原样透出。
- **本地稳定码**：
  - `web-sketch-v2-delete/connection-unavailable`
  - `web-sketch-v2-delete/design-read-failed`（分类/取 pins 失败）
  - `web-sketch-v2-delete/invalid-request`
  - `web-sketch-v2-delete/invalid-result`
  - `web-sketch-v2-delete/transport-failed`
  - `web-sketch-v2-delete/legacy-required`（探针判定 legacy；调用方走旧路径）
- **不做**：不在 Web 直接 `deleteElement`；不构造第二套取消/删除语义；不在 gate 外
  探测 v2 行。

### 4.2 `SketchDialog` 取消 / 清除平面

变更点（`SketchDialog.tsx`）：

1. 新增 prop：
   `deleteSketchV2?: (request: DeleteSketchV2RequestV1) => Promise<DeleteSketchV2ResultV1>`。
2. v2 创建成功时保存完整 receipt：
   `{ sketchElementId, sketchId, sketchRevision, designHash, journalSeq }`（当前只存
   element id）。后续设计编辑会推进 revision/hash，取消时应以**当前设计读**为准；
   若 receipt 之后没有任何编辑，可用 receipt pins 作为优化（必须校验一致）。
3. `handleCancel`：
   - pending 行来自 v2 创建（记录标记）：
     - gate on 且 `deleteSketchV2` 在场 → 读取当前设计（严格 parser）→ 发
       `deleteSketchV2`；成功：清 refs/newlyCreated、`exitSketch`、`onCancel`；
       失败：就地 Alert（稳定 code/path，`data-testid="part-studio-sketch-dialog-error"`），
       **不关框、不退出草图、不回退 legacy**。
     - gate on 但传输缺失/门拒绝 → 如实显示错误；不得静默退出留下孤儿。
     - gate off → 保持 2026-12-10 legacy 行为（逐字），但默认构建不创建 v2 行。
   - legacy pending 行 → 现有 `applyOp({kind:'deleteSketch'})` 逐字不变。
   - `applyOp` 缺失/`canEdit=false`：对 v2 pending 行不得直接 `exitSketch` 当成功；
     至少显示稳定错误并保持可重试（具体交互可裁决）。
4. `handleClearPlane`：同一分支逻辑；成功后清平面并退出草图模式；失败保持。
5. 创建门增强（建议）：`useV2Create` 还要求 `deleteSketchV2 !== undefined`，
   否则禁用 v2 创建并提示（“没有删除生命周期就不能安全创建”）；避免孤儿。
6. idempotency：
   - 每次用户取消/删除意图生成新 key；传输失败重试复用同一 key；成功后清除；
   - 监听 undo/redo 或设计刷新后丢弃未完成 key（防止 undo 后旧重试误删）。
7. 一次取消 = 一次删除事务 = 一次 undo；不要拆成“先删 output 再删元素”。

### 4.3 `FeatureTree` / `PartStudioSidebar`

- `FeatureTree` 保持“删除菜单直接触发”的现有交互（无确认框）；不在此组件内决定
  v2/legacy（仍调用 `onDelete`）。
- `PartStudioSidebar.handleDelete`：
  - 草图节点：
    - gate off → legacy `deleteSketch` 逐字；
    - gate on → 用 W-16 同源分类器读目标：
      - v2 → `deleteSketchV2`；
      - legacy → legacy `deleteSketch`；
      - blocked → Error toast（稳定 code/path），零写。
    - 不能只依赖树行 `identity.kind`（树可能落后）；以设计读为准，但非法 v2 身份
      仍按 `featureIdentityInvalid` fail-closed。
  - 特征节点：`deleteFeature` 逐字不变。
  - 成功：Success toast；树/body 刷新由 `applyOp`/`createSketchV2` 同款
    `refresh()` 或 `onCommitted`/`onAfterUndoRedo` 驱动；**不乐观改树**。
  - 失败：Error toast + 稳定 code；树行保留。
- `PartStudioPage` → `PartStudioCanvas` → `SketchDialog` / `PartStudioSidebar`
  传递新 transport（`useFeatureSystem.deleteSketchV2`），不在组件里自建 RPC 客户端。
- `useFeatureSystem` 新增 `deleteSketchV2`：与 `createSketchV2` 相同的连接/只读门/
  写租约/超时通道；成功后 `refresh()`；失败返回 shared 稳定结果，不抛裸错。

### 4.4 错误面 / HITL / flags

| 稳定码 | UI 文案（zh/en 键，示意） | 行为 |
|---|---|---|
| `sketch/delete-v2-disabled` | “v2 草图删除未启用” | Alert/toast；零写 |
| `sketch/referenced-by-feature` | “草图被特征引用（引用方: …）；请先删除/重选下游特征” | Alert/toast + referrers；树保留 |
| `sketch/base-stale` | “草图已变化，请重新打开后再删除” | 刷新设计/树；不重试旧 key |
| `sketch/not-v2` | “该草图不是 v2 设计” | 走 legacy 路径（由分类器决定） |
| `sketch/not-found` | “草图不存在或已删除” | 刷新树 |
| `sketch/sketch-id-mismatch` / `sketch/invalid-design` / `sketch/delete-reference-scan-failed` | 诊断错误（含 code/path） | fail-closed；不改数据 |
| `sketch/idempotency-conflict` / `idempotency-corrupt` | “重试参数不一致” | fail-closed；生成新 key 重新开始 |
| `sketch/not-authorized` / `sketch/lease-required` / `sketch/format-unavailable` / `sketch/journal-unavailable` / `sketch/internal` | 既有错误面 | 零写；只读/重试 |
| `web-sketch-v2-delete/*` | 本地传输/解析错误 | 不伪造成功；保留草图 |

- 未知 code：回退 `internal` 文案但仍展示稳定 code，绝不吞错。
- HITL：D1 无确认框（未引用删除可撤销）；被引用 fail-closed，不进入确认流程；
  显式级联未来另做 HITL 预览。
- flags：
  - 默认构建：`VITE_SKETCH_V2_EDITOR` 未设置 → legacy 路径逐字不变。
  - 证据/隔离真栈：editor enforce + v2 mode≠off + 后端 `SKETCH_V2_DELETE=on`。
  - 不新增 capability/manifest/工具注册；能力账本不变；LBL 清理归 C5 P6。

---

## 5. 测试 / 证据计划

> 本设计不产生测试计数；执行时必须记录实际命令/计数/结果，禁止编造或复用历史
> 计数。jsdom-only、StandaloneDb-only、未提交工作树、未冷开/未 undo 的结果不能
> 作为 B1-01/C5 证据。

### 5.1 shared 契约

- `v2-fields.test.ts`（或新 `sketch-v2-delete.test.ts`）：
  - request：unknown key/accessor/非 plain/稀疏/非有限数拒绝；`requestVersion` 非 1；
    canonical `sketchId`/`sketchElementId` 形状；revision 非法；designHash 非
    `sha256:`；idempotencyKey 空/纯数字/超长；workspaceKind 非 partStudio；
  - result：成功缺 canonical id/revision/hash/journalSeq；失败携带 revision/hash；
    `referrers` 重复/超界/非字符串；`code` 不在词表；partial payload；
  - parser 往返/规范化（-0、key 顺序不影响 hash）；
  - 与 create/edit parser 的错误码不混用（`rpc-v2/*` vs `sketch/*`）。
- contract freeze/bundle/validator freeze：
  - `node scripts/check-contract-freeze.mjs`（含 update 后的 hash）；
  - `node scripts/check-modeling-freeze.mjs`（预计无 modeling export 变化）；
  - `node scripts/check-rpc-validator-freeze.mjs`；
  - `node scripts/generate-contract-bundle.mjs` +
    `node scripts/check-contract-bundle.mjs --mode ci`；`--mode release` 在 clean
    提交前必须如实 FAIL（dirty），不得伪造。
- `interfaceVersion` 1.90.0（或 CCB 裁定的 1.91.0）；双端 handshake 负例/旧客户端
  方法缺失 fail-closed。
- `opDsl`/Agent：若新增 DSL/工具入口，必须同批；D1 建议不新增 Agent/DSL 删除路由
  （Agent 删除 v2 行归后续契约列车），避免第二入口未受门控。

### 5.2 私有 StandaloneDb / 契约测试

至少覆盖：

1. **空 design**：创建 v2（空）→ 删除 → `Sketch`/`SketchDesign`/`SketchSolveReceipt`/
   `SketchOutputRecord` 均 0；solved-cache 0；drive 边 0；身份记录 tombstoned。
2. **有实体/约束/Region/output**：先画实体、求解、output enforce → 删除 → 同上
   全 0；output record 不残留。
3. **引用 fail-closed**：
   - extrude/revolve/boolean `regionRefs` 引用；
   - hole `positionRefsV2`；
   - loft `sectionRefs`、sweep `profileRegionRefs`/`pathRefV2`；
   - **upToVertex target-only**：profile 草图 A + target 草图 B，删除 B 必须拒收
     （证明不依赖 drive 边）；
   - legacy feature 行以 legacy `sketchId` 引用 v2 行（若构造可达）；
   - suppressed feature 仍算引用；
   - corrupt/不可解析 feature 行 → `delete-reference-scan-failed`，零写；
   - 被引用失败路径：元素/design/output/cache/身份记录/journal 字节不变。
4. **幂等**：
   - 同 key+同 payload 成功；重试返回原 receipt 且零写（字节不变）；
   - 同 key+不同 payload → conflict 零写；
   - receipt 与状态矛盾（如删除后行被并发复活/undo）→ corrupt/conflict，不二次删；
   - 记录并裁决“undo 后旧 key 重放”的语义（§6.3-D5）。
5. **undo/redo**：
   - 一次 undo 恢复元素+design+receipt+output+cache+身份记录；revision/hash 与删除
     前一致；redo 再次全删；
   - 创建（2 步 undo：output+design/element）→ 取消删除 → undo 一步恢复 sketch；
     再 undo 去掉 output；再 undo 去掉 design/element，历史自洽。
6. **冷开**：删除保存 → 关闭/重开 → 全 0；undo 后保存 → 关闭/重开 → 恢复同一
   design/output；journal 链连续/按 reanchor 规则可校验。
7. **失败零写**：门 off、非法 request、ACL 拒、租约拒、格式门、stale pins、id
   mismatch、引用命中、journal authority 缺失、注入内部失败（txn abandon）——
   全部前后 BIS 字节一致。
8. **身份**：删除后新建草图得到新 `lbid_`（永不复用）；tombstone reason=`deleted`；
   `checkIdentityLifecycle` 不报 deleted-still-active/id-reuse；region/entity/vertex
   记录若在账本中，必须同批 tombstone（否则登记 D2b 阻塞，不能宣称零残留）。
9. **scope/workspace**：workspace 不一致、跨 Part Studio 引用、legacy 无 scope 文档
   的守卫行为。

### 5.3 隔离真栈（backend RPC + 真实 briefcase）

- 形态沿用 W-03 的隔离 canary（非 live 端口、synthetic fixture、无真实用户数据）；
  不写私有路径/证据到公共仓。
- 场景：
  1. 创建 v2 → 删除（RPC 直接调用）→ BIS 真值 0 残留；cold close/reopen 仍 0；
     undo 恢复；redo 再删。
  2. 创建 v2 → 画实体/Region → output enforce → 删除 → output/design/cache 0；
     undo 恢复后 `getSketchV2Output` 读取一致。
  3. 被引用：extrude regionRefs / upToVertex target-only → 删除拒收；feature 行/
     body/几何不变；错误 referrers 正确。
  4. 幂等：同 key 重试零写；不同 payload conflict；transport 失败重试。
  5. gate off：`sketch/delete-v2-disabled` 零写（BIS 字节一致）。
  6. legacy delete 对 v2 行：gate on 时 `delete-v2-required` 零写；gate off 时记录
     过渡行为（不作为删除正确性证据）。
- 证据：命令、栈 id、运行时间、实际断言计数、零写前后 hash、日志摘要（不含用户
  数据/私有路径）。

### 5.4 Web jsdom + 真栈 UI

jsdom（默认 off 路径必须逐字回归）：

1. gate off：SketchDialog 取消/清除平面仍走 legacy `deleteSketch`，零 v2 RPC。
2. gate on：v2 创建 → ✗ → 发 `deleteSketchV2`（canonical id + 当前 revision/hash +
   idempotencyKey），不发 legacy `deleteSketch`；成功 exit/close；失败就地 Alert、
   对话框/草图保持、无 legacy 回退。
3. 清除平面 ×：同一分支；成功后清平面并退出。
4. 传输缺失/门拒绝：不静默退出留下孤儿；显示稳定错误。
5. 树删除 v2 行：Sidebar 先分类再走 v2；legacy 行逐字走旧路径；blocked 零写+
   错误 toast；树不乐观变更。
6. 引用错误：toast/alert 含 `sketch/referenced-by-feature` 与 referrers；树保留。
7. undo/redo：删除后 Ctrl+Z 树行恢复（onAfterUndoRedo refresh），redo 再消失。
8. 树行过期/设计读失败：fail-closed，不按 legacy 进入删除。
9. 只读/无连接/租约拒：零写、稳定错误。
10. i18n：zh/en 全 code 覆盖；未知 code 回退 internal 但展示 code。

真栈 UI（隔离栈，非 jsdom）：

- 创建 v2 → 画一笔 → ✗ 取消 → 行消失、无 design/output 残留 → 一次 undo 恢复
  → redo 再删。
- 创建 v2 → 树上删除（未引用）→ 行消失；undo 恢复；cold reopen。
- 创建 v2 + extrude 引用 → 树上删除被拒 → 行保留、几何不变；删除 extrude 后再删
  sketch 成功。
- FeatureDialog/HoleDialog 等下游读面在删除后不显示已删草图。

### 5.5 零残留 oracle（建议）

每次删除/失败/undo 后，用独立只读 oracle 断言：

- BIS：目标 `Sketch` 元素 0；`SketchDesign`/`SketchSolveReceipt`/`SketchOutputRecord`
  aspect 0；solved-cache 0；相关 drive 边 0；scope 树行 0。
- 读面：`getSketchDesign` 返回稳定 unavailable（不是半设计）；`getSketchV2Output`
  unavailable；`getSketch` undefined/稳定错误；`getFeatureTree` 无行。
- 身份：ledger 记录 tombstoned（reason `deleted`）；high-water 前进；新建不复用 id；
  `checkIdentityLifecycle` 通过。
- Journal：删除事件存在且 idempotency/结果事实正确；链连续；undo 后按既有规则
  reanchor/无第二游标。
- 引用：feature 行/params/body 几何在拒收路径字节不变；无悬挂 sketch 引用。
- 失败零写：删除前后对全部相关 BIS 行取 hash/字节快照比对（W-03 做法）。

### 5.6 必须拒绝的“证据”

- jsdom-only 代替真栈 UI；StandaloneDb-only 代替真实 briefcase。
- 未 commit 工作树、历史计数、单次运行、未冷开/未 undo 的结果。
- 只测成功路径、不测引用拒收/失败零写/幂等/undo。
- 用测试放宽/断言删减/跳过失败制造绿色。
- 删除后只查“树行消失”，不查 design/output/cache/身份/journal 残留。
- 未 CCB/未配对发布的“已实现/可启用”声明。

### 5.7 Onshape 语料缺口

- 未采集：被引用草图删除的真实行为（拒绝/允许并下游报错/警告级联）；取消 pending
  草图的确认/undo 次数；v2（或任何）草图删除后身份是否复用。
- 上述不得由本设计补写为“Onshape 1:1”；如需对齐，先补 live/DOM/截图证据并登记。

---

## 6. 分片实施计划与回滚

### 6.1 建议切片（全部默认 off/未启用；不改变 Gate）

| 切片 | 内容 | 出口证据 | 默认 |
|---|---|---|---|
| **D0 决策** | Owner/ARB 裁决 §6.3；AIRR + ADR Draft；CCB 预审 1.90 续车 vs 1.91 | 文档、决策记录 | 无代码 |
| **D1 shared 契约** | `deleteSketchV2` DTO + 严格 parser + 错误码 + freeze/bundle/validator freeze 更新（1.90 或 1.91） | shared 单测、freeze/bundle/validator 门、handshake 负例 | 方法未消费；后端 off |
| **D2 私有生命周期** | 单一 v2 删除用例；引用 params 扫描+drive 边；原子清理；CommandJournal 事件；幂等；tombstone（top-level） | StandaloneDb 契约测试、失败零写、身份测试 | `SKETCH_V2_DELETE=off` |
| **D2b 身份闭包（如需）** | entity/vertex/region owned-closure tombstone（若 D2 不能枚举） | ledger 闭包测试、checkIdentityLifecycle | off |
| **D3 Web 接线** | helper + hook transport + SketchDialog 取消/清除平面 + Sidebar 路由 + i18n + jsdom | Web 单测/tsc/lint/build；默认路径回归 | Web gate off |
| **D4 真栈证据** | 隔离栈：删除零残留、引用拒收、幂等、undo/redo、冷开、取消 UI、cold reopen | 真栈 RPC + UI 证据；实际计数 | 仅隔离 on |
| **D5 legacy 对 v2 行拒收** | `SKETCH_V2_DELETE=on` 时 legacy 删除 v2 行稳定拒收；引用扫描机械 guard（可选） | 负例、零写、旧 Web 行为记录 | 随 gate |
| **D6 C5 前置收口（不执行 C5）** | B1-01 证据归档；引用扫描/删除清单输入；不删 v1 | 文档/证据索引；不改变 Gate | — |

依赖：D1 → D2 → D3 → D4；D5 依赖 D2；D6 依赖 D4 + CCB。C5 P3 删除 legacy 方法
仍必须等 C0–C4 全绿，本计划不提前。

### 6.2 回滚

| 切片 | 回滚 | 数据风险 |
|---|---|---|
| D0 | 文档 revert | 无 |
| D1 | 回滚 shared commit；未发布前无旧客户端影响；已发布则随配对 release 回滚 | 无数据格式变化 |
| D2 | 关闭 `SKETCH_V2_DELETE` / 回滚 backend 产物；已提交的删除是用户数据变更，**不能靠回滚 backend 恢复**；恢复走 undo（会话内）或备份 | 中：删除已发生则需备份/undo |
| D2b | 回滚代码；已写 tombstone 是 forward-only，不回滚为 active（否则 ID 复用风险） | 中：账本 append-only |
| D3 | 回滚 Web build；legacy 路径逐字；v2 数据只读 | 低 |
| D4 | 停止隔离栈；删除 synthetic fixture | 无真实数据 |
| D5 | 关闭 gate 恢复过渡行为；C5 P3 后不可逆（legacy 方法删除） | 低（过渡） |

### 6.3 未决裁决点

| ID | 裁决点 | 选项 | 建议 |
|---|---|---|---|
| **D-1** | 传输形态 | A 新 RPC / B legacy additive / C 通用元素删除 | A；单私有生命周期 + legacy 对 v2 行 gate-on 拒收 |
| **D-2** | 版本列车 | 1.90 续车 / 1.91 新列车 | 1.90（未发布/未签收）；若 CCB 先冻结则 1.91 |
| **D-3** | 被引用行为 | fail-closed / 显式级联 / 清空引用 | fail-closed；级联另 ADR+HITL |
| **D-4** | 设计 pin | revision+designHash 必填 / 仅 revision / 无 pin；是否要 baseJournalSeq | revision+hash 必填；journalSeq 不强制（避免文档级误伤） |
| **D-5** | 幂等强度 | journal-only（undo 后旧 key 无强保证）/ 不可 undo 的 durable receipt（类似 X-34 高水位）/ 不做幂等 | D1 可 journal-only + 新 key/undo 清理；**产品启用前**决定是否做 durable receipt |
| **D-6** | 身份退役范围 | 仅 sketch/plane/feature / 全 owned closure（含 entity/vertex/region） | B1-01 关闭前做全闭包；否则登记 D2b 阻塞，不宣称零残留 |
| **D-7** | legacy 删 v2 行 | 无条件拒收 / gate-on 拒收 / 不改 | gate-on 拒收；C5 P3 后 legacy 删除 |
| **D-8** | Journal 删除事件形状 | 既有 `commandJournal` 事件 + 删除 result / 新 event kind / 新 schema | 既有事件，避免新 schema/第二 high-water |
| **D-9** | 损坏 design 行 | fail-closed 不删 / HITL 修复删除 | fail-closed；X-30 recreate-only，另立 HITL 修复流程 |
| **D-10** | push 语义 | 与 v2 edit 相同本地提交 / 显式 `maybePush` | 随 v2 写路径统一；真栈验证 hub 持久化后再定 |
| **D-11** | 确认/HITL | 直接删（可撤销）/ 每次确认 | 未引用直接删；级联才 HITL |
| **D-12** | target-only drive 边 | 删除守卫修 / 另修 C3 插入 drive 边 / 两者 | 删除守卫必须修；drive 边另立 C3 切片（不阻塞删除） |
| **D-13** | Onshape 被引用删除行为 | 补 live 语料 / 按本设计 fail-closed | 先 fail-closed；补语料后再裁决是否对齐 |
| **D-14** | 错误码/文案命名 | 新增 `sketch/delete-*` / 复用 `sketch/*` 现有族 | 新增最短集合，CCB 审词表 |
| **D-15** | 网关配对 | 独立 `SKETCH_V2_DELETE` / 复用 `SKETCH_V2_CREATE` | 独立 flag + 产品启用成对检查；测试可单独打开 |
| **D-16** | 迁移行 legacy snapshot 删除 | 允许随元素删除（推荐）/ 删除前另行归档/禁止删迁移行 | D0 Owner 明确；迁移证据/report 保留，rollback 不复活已删除草图 |

### 6.4 主要风险

1. **未证明的 aspect 级联**：若 v2 行删除后 design/output 不随元素删除，属于 P0-06
   设计权威残留；D2 oracle 必须先证。
2. **引用扫描成本**：全 feature 行 + 单权威 params 读取可能较慢；必须限界并证明
   不阻塞 UI（读 RPC 超时口径）。
3. **身份闭包不可枚举**：若私有账本没有 owner closure 查询，D2b 会成为 B1-01 的
   硬阻塞；不得用“树行消失”代替零残留。
4. **幂等/undo 交互**：旧 key 在 undo 后重放可能误删恢复的草图；D3 必须清理未完成
   key，产品启用前做 D-5 决定。
5. **旧客户端/旧 artifact**：1.89 Web + 1.90 backend 的 v2 行删除只能 fail-closed；
   `dist-backend` packaged 1.86 必须先重建，否则不能宣称配对。
6. **与 C5 混淆**：本设计不关闭 C5、不开始 C5、不删除 v1；C5 仍需 C0–C4 全绿、
   备份/HITL、CCB/主版本/配对发布。

---

## 7. 不宣称

- 本文件不是 AIRR/ADR/CCB 批准，不是实现，不是 C5 开始/授权/完成，不是删除/
  迁移执行，不是能力 full/对等/1:1，不是 Gate/Stage/release 证据。
- 不宣称 legacy `deleteSketch` 在 v2 行上已安全/已验证；本文只记录代码审阅与缺口。
- 不宣称 Onshape 对被引用草图删除的行为已采集或本设计与其 1:1。
- 不宣称 1.90.0/1.91.0 已发布、已签收、已配对；不宣称 `dist-backend` 与源码一致。
- 不宣称 v2 全量/对等、C2/C3/C4/C5 完成；不宣称 v1 可退役/可删除。
- 不改变 G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无
  release；不改变 W0 reviewed=5/accepted=0、能力账本或冻结矩阵。
- 私有 backend 只按能力类别引用；公共仓不写私有路径、源码、日志、用户数据或
  native 证据。

---

## 8. 参考（相对路径）

- `docs/architecture/C5-V1-RETIREMENT-READINESS-2026-12-10.md`
- `docs/architecture/SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md`
- `docs/architecture/V2-PROGRESS-CHECKPOINT-2026-12-09.md`
- `docs/architecture/V2-SKETCH-CREATION-EVIDENCE-2026-12-09.md`
- `docs/architecture/W16-V2-SKETCH-EDIT-ENTRY-EVIDENCE-2026-12-09.md`
- `docs/architecture/S1-IDENTITY-LIFECYCLE-SHARED-EVIDENCE-2026-12-09.md`
- `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`
- `docs/architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
- `docs/architecture/EXCEPTIONS.md`（X-05、X-30、X-31、X-34）
- `docs/superpowers/specs/2026-11-13-tree-direct-delete-airr.md`
- `docs/superpowers/specs/2026-11-12-edit-ops-audit.md`
- `docs/research/onshape-help-analysis/sections/ps-sketch.md`
- `docs/research/onshape-help-analysis/sections/ps-core.md`
- `docs/research/onshape-help-analysis/sections/foundations.md`
- `docs/research/onshape-help-analysis/sections/ps-advanced-mbd.md`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
- `luban-cad/packages/shared/src/modeling/identity-lifecycle.ts`
- `luban-cad/packages/shared/src/modeling/naming-service.ts`
- `luban-cad/packages/shared/src/opDsl.ts`
- `luban-cad/apps/web/src/modules/part-studio/dialogs/SketchDialog.tsx`
- `luban-cad/apps/web/src/modules/part-studio/components/PartStudioCanvas.tsx`
- `luban-cad/apps/web/src/modules/part-studio/components/PartStudioSidebar.tsx`
- `luban-cad/apps/web/src/modules/part-studio/tree/FeatureTree.tsx`
- `luban-cad/apps/web/src/modules/part-studio/hooks/useFeatureSystem.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-create.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-edit-entry.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/rpc-v2-write-gate.ts`
- `luban-cad/apps/web/src/modules/part-studio/test/SketchDialog.test.tsx`
- `luban-cad/apps/web/src/modules/part-studio/test/PartStudioSidebar.test.tsx`
- `luban-cad/apps/web/src/modules/part-studio/test/FeatureTree.test.tsx`
- `scripts/check-contract-freeze.mjs`
- `scripts/check-modeling-freeze.mjs`
- `scripts/check-rpc-validator-freeze.mjs`
- `scripts/generate-contract-bundle.mjs`
- `scripts/check-contract-bundle.mjs`

---

*Draft v2 草图删除生命周期设计；2026-12-10；只读研究 + 新文档；未修改产品代码/
契约/默认值/flags/能力账本，未删除/移动文档，未执行删除/迁移/发布，未 commit/push。*
