# R-SKETCH-26 — 下游 RegionRefV2 陈 pin：自动 re-pin / 显式重选决策与设计（Draft / Proposed）

> **状态：Draft / Proposed。未批准、未实现、不是证据、不是产品启用、不是
> Onshape 1:1、不是 CCB/ADR/ARB 签字、不是 release。** 本文件只做决策/设计
> 分析，不修改 shared/RPC/schema/feature params/账本/freeze/bundle，不写产品
> 代码/测试/应用/e2e，不改变任何默认 flag，不新增契约。任何实现必须先有
> AIRR（及需要时的 ADR/CCB），且本文件的建议不构成开工授权。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未
> 启动、无 release；W0-A accepted=0。** v2 relations / v2 output / v2 feature
> consume 产品默认仍 off；本文件不改变这一点。

- 日期：2026-12-10
- 关联任务：`R-SKETCH-26`（PHASE-1-REMAINING-BACKLOG）、`R-FEAT-14`（下游
  region 引用矩阵）、`OD-12`（AIRR-P1A-SKETCH-RELATIONS-MANAGE-UI-DRAFT）
- 关联决定：`DQ-06`（relations ADR）、`DQ-13`（shared-vertex/merge Region
  ADR）、`CCB-7`（RegionRef 旧 pin 重解析）、`CCB-1`（1.90/1.91 版本列车）
- 决策者（建议）：Owner/ARB 定策略；CCB 定契约/版本/错误码；S1/Region ADR
  定身份语义。本文件不是批准。

---

## 0. 结论摘要（TL;DR）

1. 观察到的失败不是“Region 身份丢失”，而是下游特征里保存的
   `RegionRefV2.sketchRevision` + `designHash` 是**设计头等值 pin**；关系
   edit/skip/delete 改变 `SketchDefinitionV2`（含 relation 参数/账本/名称），
   设计头前进，旧 pin 变陈，特征求值失败（`Status=1`），保留最后成功几何。
2. **当前没有自动 re-pin**；隔离真栈里的生产 UI 路径是删除特征后重建成
   40/20 mm³。参数不改写；草图 undo 可让旧特征重新有效；冷开是否保持
   `Status=1` 未被证据直接断言。这就是 manage AIRR **OD-12(a)** 的现状
   口径；本文件评估它是否需要、以及如何演进。
3. 受影响的是 **`RegionRefV2` 全 pin 的 profile 消费者**：extrude/revolve/
   boolean `regionRefs`、loft `sectionRefs`、sweep `profileRegionRefs`。
   hole `positionRefsV2`、extrude `endVertexRefV2`、revolve `axisRefV2`、sweep
   `pathRefV2` 在 wire 上是 ID-only（无 designHash/revision pin），按契约
   推断不会仅因设计头前进而 stale（见 §1.3 注）；但目标 ID 消失时仍会失败。
4. **禁止静默 retarget**。Region 身份是 `regionId`，`signature` 只能在 ID
   命中后做一致性 matcher；ID 丢失后按 signature/面积/下标/最近几何找候选
   都是几何巧合，不是身份。自动丢弃缺失 ref 或自动吸收新增 Region 也会静默
   改变体积/设计意图。
5. 推荐 **混合（Option E）**：默认继续保持 fail-closed（A）；第一个产品切片
   做**显式修复 UX**（C+：稳定 stale 原因 + 身份预检 + 每特征一次
   `updateParams`，缺失 ref 必须用户显式处理）；自动 re-pin 只有在 CCB 批准、
   独立版本/flag、且“所有 ref 仍按 regionId+signature 存活、ref 集不变”的
   子集上才允许（B）。先做 B0（内容 hash 相等、几何不变）再说 B1（身份存活但
   内容变化）。D（relation-owned binding）Phase 1 不做。
6. 契约上：C+ 可复用现有 `updateParams`，不改 wire shape；但 Web v2 特征编辑
   目前是 fail-closed，需要独立 AIRR。任何改变 `designHash`/`sketchRevision`
   pin 语义的方案都是**行为语义变更**，必须 CCB + 版本列车裁决（1.90 仅当
   该未发布列车仍可扩且 CCB 书面签收；否则 1.91），并更新 freeze/bundle、
   旧/新栈矩阵、迁移/冷开/undo 证据。禁止读路径隐式写 params。

---

## 1. 失败重述（事实与边界）

### 1.1 哪些 pin 变陈

`RegionRefV2`（`luban-cad/packages/shared/src/modeling/identity-v2.ts`
§`RegionRefV2`/`parseRegionRefV2`）对 feature 写入要求：

- `kind:"region"`、`refVersion:2`、`paramsVersion:2`；
- fully-pinned `scope`、canonical `sketchId`/`regionId`；
- `signature`、`sketchRevision`、`designHash` 三个 pin 全部必填
  （`rpc/v2-fields.ts` `parsePinnedFeatureRegionRefV2`）；
- extrude/revolve/boolean/sweep profile 的同一 feature 全部 `regionRefs`
  共享同一 sketch/scope/revision/designHash；loft `sectionRefs` 允许跨草图，
  但每项仍各自全 pin（仅 scope 共享）。

关系操作改变的是设计内容：

- `editRelations`（relation 参数、实例账本、`name`）位于
  `SketchDefinitionV2` canonical JSON 内，参与
  `designHash = sha256(sketchCanonicalJson(SketchDefinitionV2))`
  （`sketch-relations.test.ts` 明确断言 relation facts/参数/账本状态/名称进入
  designHash）；
- 每次成功设计写推进 `sketchRevision`（ADR-MAP-21 D-21.4 口径）；内容变化时
  `designHash` 也改变；
- 因此关系 edit（count/spacing/angle 等）、skip、delete、rename 都会推进
  `sketchRevision`；其中真正改变设计内容/名称的操作会改变 `designHash`。
  即使一次成功写的内容与之前完全相同（no-op/undo 回相同内容），
  `sketchRevision` 仍可能前进——这是 B0（内容相等放宽）存在的理由之一。

陈 pin 的精确分类：

| 字段 | 关系 edit/skip/delete 后 | 说明 |
|---|---|---|
| `sketchRevision` | **变陈**（旧值 ≠ 当前头） | 设计头前进；等值 pin 失败 |
| `designHash` | **变陈**（旧值 ≠ 当前内容 hash） | 内容变化；等值 pin 失败 |
| `signature` | **未必变陈** | survival Region 的 loop token 集不变时 signature 不变；方向翻转/split/merge 才会变 |
| `regionId` | **未必变陈** | 存活 Region 保持 ID；被移除/越界/skip 的 Region 在 output 中消失 |
| `paramsVersion` | 不变 | 仍为 2 |

> 关键：失败的直接触发是设计头等值 pin（revision/designHash），不是 Region
> 身份必然丢失。编辑 count 3→2 时，seed 与 instance 1 的 Region 身份/签名
> 可以仍存活，但所有 ref 的 revision/designHash 已陈；同时 instance 2 的
> Region 消失，形成“头陈 + 单 ref 缺失”的混合状态。

### 1.2 `Status=1` 是什么

- `FeatureTreeEntry.status` 是 legacy 数字状态；shared
  `history-schema.ts` `legacyStatusOf` 明确 `0 = success，非 0 = evaluation
  failure`，投影为 `faulted`。因此 `Status=1` = 特征求值失败/故障行。
- 它不是“新几何失败后回滚为成功”。manage e2e 记录：旧 extrude
  `Status=1`，`getMassProperties` 仍返回最后一次成功几何 60 mm³，且无
  `massError`。也就是说：**求值失败 fail-closed，但最后成功 body 仍可被
  质量属性读取**；显示/测量/导出/BOM 是否应继续暴露该 body 未决（见 §7）。
- 求值失败原因（陈 revision、陈 designHash、region 缺失、signature 不符、
  output 不可用）在 public 证据中没有被逐项映射到独立稳定码；C3 证据只记录
  stale `signature`/未知 `regionId` 归到 `sketch/output-unavailable`。当前
  证据只读取数字 `status`；FeatureTree 代码中未见按 stale 原因区分的徽标
  （见 §7/§8）。

### 1.3 哪些特征受影响（精确面）

按 v1.90 C3 wire 契约（`rpc/v2-fields.ts`、`LubanFeatureRpcInterface.ts`）：

| 特征/字段 | 是否携带 `RegionRefV2` 全 pin | 是否会被设计头前进直接 stale |
|---|---|---|
| extrude `regionRefs` | 是（scope/sketchId/regionId/signature/sketchRevision/designHash/paramsVersion） | **是** |
| revolve `regionRefs` | 是（同形） | **是** |
| boolean `regionRefs` | 是（同形，草图驱动布尔共用 profile materializer） | **是** |
| loft `sectionRefs` | 是（有序、每项全 pin；允许跨多个草图，各自 pin 各自头） | **是**（被编辑草图的那部分 ref） |
| sweep `profileRegionRefs` | 是（恰 1 项全 pin） | **是** |
| extrude `endVertexRefV2` | 否（kind/sketchId/entityId/vertexId/role，ID-only） | 否；目标 vertex 消失才失败 |
| revolve `axisRefV2` | 否（sketchId/entityId，ID-only） | 否；目标 entity 消失才失败 |
| sweep `pathRefV2` | 否（sketchId/entityId，ID-only） | 否；目标 entity 消失才失败 |
| hole `positionRefsV2` | 否（kind/sketchId/entityId/vertexId/role，ID-only） | 否；point/vertex 消失才失败 |

> 标注“否”的 ID-only 行是 **wire 契约推断**：它们没有 designHash/
> `sketchRevision` 字段，因此不存在“仅因设计头前进而等值 pin 失败”的字段；
> 但私有消费者是否另有设计头检查、目标 ID 消失后的具体稳定码，公共证据未
> 记录，需 T19/T20/T23/T24 真栈确认。不得把它们当作“已证明不受影响”。

补充：

- 引用 **v1 草图**或使用 legacy `regions`/`regionIndex` 的特征不受 v2 设计头
  pin 影响（它们按 solved regions 解析，上游编辑后重算），这是为什么 v1 路径
  没有暴露同类问题。
- 关系操作只影响**引用同一被编辑草图**的 v2 特征；引用其它 v2 草图的特征
  不受该草图头变化影响（loft 多草图时按 ref 各自 pin）。
- 已观察证据只有 **extrude 3 Region** 一个族；其它族是契约推断，未在本切片
  真栈逐族验证（§5 矩阵把它们列为待补证据，不当作已证明）。

### 1.4 当前 params / undo / redo / 冷开 / 保存的真实行为

| 维度 | 当前行为 | 证据等级 |
|---|---|---|
| 特征 params | **不改写**；旧 revision/designHash/regionRefs 原样保留；不删除缺失 ref；无自动重解析 | manage e2e 观察到 Status=1 且参数仍在；无 auto 写 |
| 新一轮设计写 | 头继续前进，旧 pin 继续陈；特征不会自愈 | 契约推断（等值 pin），未单独跑多轮 |
| 草图 undo | undo 恢复编辑前的 revision/designHash，旧 extrude 重新有效、回到 60 mm³ | manage e2e §4.1/§4.2 直接观察 |
| 草图 redo | 头再次前进；被测试特征已被删除/重建，未直接观察旧特征再次 `Status=1`；按等值 pin 语义应再次失败 | 推断，待补 |
| 关系删除 undo | 设计+output 成组恢复 relation/IDs/3 Region/60 mm³（`SKETCH_V2_OUTPUT_UNDO_GROUP=on` 的隔离栈构建） | manage e2e §4.3 直接观察 |
| 冷开（已重建） | 40/20 mm³、Region/关系 ID/账本一致 | manage e2e §4.1–§4.3 直接观察 |
| 冷开（仍陈 pin、未重建） | 按持久 params 的等值 pin 语义应仍为 `Status=1`；**未被本证据直接断言** | **gap** |
| 最后成功几何冷开 | 是否仍可被 `getMassProperties` 读到、是否显示/可导出，**未测** | **gap** |
| 保存/推送/checkpoint | 隔离单写者测试栈，未 push/checkpoint；长期历史/多用户未验证 | 明确未宣称 |

### 1.5 为什么“静默自动改指”危险

1. **身份不是几何**。`RegionId` 是身份；`signature` 只在 ID 命中后做一致性
   matcher（`sketch-ir.ts` `matchSketchOutputRegionRef`；S1
   `identity-lifecycle.ts` `resolveRegionRef` 明确 “signatures never select a
   candidate”“no auto-weld by coincident geometry”）。ID 丢失后按 signature/
   面积/质心/下标/最近曲线找候选，都是几何巧合。
2. **删除+重建关系可产生形状相同、ID 全新的 Region**。按 signature/面积自动
   匹配会把下游特征静默绑到新设计元素，用户意图并未授权。
3. **split/merge 是 1→N / M→1**，自动跟随不收敛或产生多个候选；S1 只在显式
   lineage 且唯一收敛时允许后继，否则 `ambiguous`/`stale`。自动 re-pin 不得
   绕过这一裁决。
4. **自动丢弃缺失 ref** 会把 3 Region 拉伸静默变成 2 Region（60→40 mm³），
   **自动吸收新增 Region** 会在 count 增大时静默加材料；两者都是静默改变
   设计语义/体积。
5. **头前进可能来自其它用户/Agent/undo-redo**。`designHash` pin 的一个目的
   就是检测“特征不是针对当前设计头写的”；自动重指会把这种不一致掩盖掉。
6. 参数化 CAD 中“改草图→下游重算”本身是正常行为（Onshape Help
   `ps-core.md` 明确“修改草图/变量/上游特征会触发下游重算”），但正常重算必须
   限定在**同一身份**上；危险的是身份歧义，而不是重算本身。

---

## 2. 选项与权衡

> 记号：A = 现状；B = 自动 re-pin/放宽；C = 显式重选/修复；D =
> relation-owned binding；E = 混合。所有选项都必须保持“无 area/index/最近
> 几何回退”和“无读路径隐式写”。

### 2.1 Option A — 保持 fail-closed（当前）

做法：不改契约、不自动、不新增 UX；关系操作导致下游特征 `Status=1`；用户
删除特征后重建（当前隔离真栈的生产 UI 路径），或未来手工重选。

| 维度 | 评价 |
|---|---|
| 安全/身份 | **最高**；零静默 retarget；零新写路径 |
| 契约 | 零变更；1.90 现状即证据 |
| UX | 差：任何关系编辑（包括只改 spacing、只 rename）都会打断所有下游
  profile 特征；删除/重建丢失特征 ID/名称/历史，并可能影响引用该特征的下游 |
| 诊断 | 弱：只有 `Status=1`，没有 stale 原因/修复入口 |
| 证据 | manage e2e 已证明（60→40/20 通过重建） |
| 适用 | 默认回退/发布安全位；不能作为产品长期体验 |

### 2.2 Option B — 按稳定 Region 身份自动 re-pin

基本做法：在求值/重建时，如果当前 output 仍能按身份解析每个 ref，则使用当前
头的 pins 继续求值；否则 fail-closed。不能按 signature/面积/下标做候选搜索。

#### 2.2.1 精确身份键（建议）

**身份键 = `scope` + `sketchId` + `regionId` 的唯一 ID 命中**；`signature` 是
**必需的 matcher**；`paramsVersion:2` 是版本门。`instanceKey`/seed lineage 只
作为 relation-owned Region 的**所有权佐证**，不是主键；不得单独用
`instanceKey`/seed lineage/signature 定位 Region。

自动/预检必须同时满足：

1. **唯一 ID 命中**：当前有效 `SketchOutput` 中恰有一个 Region 的
   `regionId` 等于 ref；0 → `region-missing`；>1 → `region-ambiguous`。
2. **signature 相等**：ref.signature 必须存在且等于该 Region 的 signature。
3. **版本/scope 相等**：`paramsVersion:2`；`scope` 与 output 的 fully-pinned
   scope 相同；`sketchId` 相同。
4. **output 有效**：当前 output record 的 sketchRevision/designHash 与设计头
   一致、solved、`outputEligible=true`；不能拿 last-healthy/陈旧 output 冒充。
5. **ref 集不变**：feature 的 ref 数量与 regionId 集不变；不新增、不丢弃。
6. **Region 仍 active**：命名账本中该 regionId 不是 tombstoned/retiredUndo；
   没有 split/merge successor 需要跟随（有后继即 fail-closed，显式处理）。
7. **relation-owned 佐证**（当 Region 由 relation 生成）：其 loop token 的生成
   entityId 仍由同一 `relationId:index`（instanceKey）拥有、实例为 `active`、
   relation kind 与 `seedEntityIds` 未变。seed Region 的 loop token 必须仍是
   活跃的非生成用户实体。
8. **提交时复验**：若 re-pin 落盘，必须用最新设计/头重新验证
   （`revalidateSketchV2ToolPin`/base pins），不能使用启动时的陈旧读取。

不满足任一条 → 不做部分 re-pin，保持 fail-closed。

#### 2.2.2 何时安全

| 场景 | 全部 ref 身份存活？ | 建议 |
|---|---|---|
| 关系**改名**（仅 name 进 designHash） | 是 | 可 re-pin；几何不变 |
| 关系 spacing/angle 改变、count 不变 | 是 | 可 re-pin；几何可移动但身份不变 |
| count 增大、原 ref 不指向新增 Region | 是 | 可 re-pin；新增 Region 不自动进入 ref 集 |
| seed 驱动尺寸改变 | 是（token 不变） | 可 re-pin；面积/体积按参数化重算 |
| mirror 轴改变（生成实体 ID 不变） | 是（未验证） | 可 re-pin；镜像几何移动；需 T10 |
| count 缩小/skip/delete，且**有 ref 指向被移除 Region** | **否** | **fail-closed**；显式修复/重选 |
| split/merge lineage | 否（1→N/M→1） | fail-closed；显式 |
| redo `retiredUndo` 分配新 ID | 否 | fail-closed；显式 |
| 同形状/同 signature 的新 Region（旧 ID 已 tombstone） | 否 | fail-closed；禁止巧合匹配 |
| output 不可用/under-constrained | n/a | fail-closed；不得修复 |

#### 2.2.3 为什么它不是 silent retargeting，以及它仍然危险在哪里

不是 retargeting 的理由：`regionId` 保持权威且不变，signature 只做一致性，
所有候选由 ID 唯一命中；没有搜索新目标；ref 集不变。

仍然需要 CCB 的理由：它改变了 `sketchRevision`/`designHash` 的**语义**——
从“设计头等值 pin”变为“身份命中后按新头重算”。这可能让下游几何随
spacing/angle/尺寸编辑而移动，属于参数化重算，但会掩盖“特征不是针对当前头
创建”的事实；且必须决定是**求值期放宽**还是**持久化重写 pins**：

- 求值期放宽：不写 params，但冷开/重启必须复现同一规则；规则必须由版本/数据
  表达，不能只靠进程环境；否则不可确定性。
- 持久化重写：必须走 `updateParams`（标准 FeatureOp，事务/undo/审计/租约），
  不能在读/重建路径隐式写。

#### 2.2.4 推荐分层：B0 先于 B1

| 子选项 | 语义 | 是否可能静默改变几何 | 评价 |
|---|---|---|---|
| **B0 内容相等放宽** | `designHash` 相等（内容完全相同）+ regionId/signature 命中，即使 `sketchRevision` 不同也接受/重写 | **否**（内容 hash 相同 ⇒ 设计相同） | 最安全的自动子集；可覆盖 undo/redo 到相同内容、delete relation 回到 seed rev 2 内容等；仍需 CCB/版本（改 revision pin 语义） |
| **B1 身份存活重基** | 内容变了，但 regionId+signature 仍存活；用新头 pins 重算 | **是**（位置/面积可能变） | 必须 CCB/flag；默认不动；全 ref 存活才允许 |

> 备注：manage/true-stack 证据显示 delete relation 后 designHash 可回到 seed
> 早期内容 hash，而 revision 已前进；B0 正是为“内容相同但 revision 不同”
> 这类情况设计的安全放宽。它不能解决 count/spacing 等真正的内容变化。

### 2.3 Option C — 显式重选/修复 UX（C+）

做法：特征行显示 **stale 徽标 + 原因**（revision/designHash/region-missing/
signature-mismatch）；用户打开修复对话框，看到已存 refs 与当前 output
Regions；对存活 ref 做身份预检（同 B 的 ID+signature 条件），对缺失/变更 ref
要求**显式**选择替代或确认移除；一次 `updateParams`（标准 FeatureOp）提交新
全 pin；取消/失败零写；一次 undo 组。

C+ 与纯 C 的差别：纯 C 要求用户重新逐项 pick；C+ 允许“对存活 ref 一键重
pin（用户触发）”，缺失项仍必须显式处理。这既保留用户意图，也不做静默写。

| 维度 | 评价 |
|---|---|
| 安全/身份 | 高：ID+signature 预检；无巧合匹配；缺失 ref 不静默丢弃 |
| 契约 | wire 形状不变（仍写全 pin `RegionRefV2`）；复用 `updateParams`；**不需要 1.91**；若新增 shared 纯 helper 则走 additive 评审/冻结 |
| UX | 比删除+重建好：保留特征 ID/名称/下游引用/历史；但仍是用户动作，不能自动化解 |
| 当前阻塞 | **Web v2 特征编辑 fail-closed**：`FeatureDialog.tsx` 对 v2 sketch channel 的 `mode==='edit'` 直接禁止提交（注释明确 updateParams 会重写面域语义）；`storedV2Echo` 目前只覆盖 loft/sweep。要落地 C+ 必须新 AIRR + 可能的新编辑/修复入口，不能假设“现成 updateFeature” |
| Onshape 参考 | Help 的 Repair/Replace reference 是**显式** 1:1 替换 + Propagate，非自动；一次只能替换一个引用，不支持 1-to-many/many-to-1。支持“显式修复”方向，但不是 region 特化 live 证据 |
| 证据 | 无；需真栈 UI e2e |

### 2.4 Option D — relation-owned Region binding（instanceKey/seed lineage）

做法：feature params 不再存具体 `RegionRefV2`，而是新增一种“relation-owned
Region”绑定，如 `{scope, sketchId, relationId, instanceKey, regionRole?}`，
由下游按 relation 实例解析 Region；或用 instanceKey/seed lineage 替代
designHash pin。

| 维度 | 评价 |
|---|---|
| 身份/语义 | 把“这个 Region”改成“这个 relation 实例产生的 Region”；当实例产生多个 Region、seed 多闭环、count 变化或 skip 时，语义不明确 |
| 自动吸收新增 | 若绑定“某 relation 的全部 Region”，count 增大可能静默加体积；若绑定单实例，实例内多 Region 仍需 ordinal/role（几何巧合） |
| 契约 | 新引用 kind/字段 → `PersistentRefV2`/feature params/解析器/冻结面/版本（很可能 1.91）；旧 reader fail-closed；迁移/冷开/undo/Query 全链 |
| 适用性 | 与 Onshape 的 sketch pattern 实例引用无 live 证据；`SK-E08` 仍 `not-collected`；phase 1 明确不做 feature 级 pattern/mirror |
| 结论 | **Phase 1 拒绝**；最多作为未来 matcher companion（佐证），不替代 RegionId；需要独立 ADR |

### 2.5 Option E — 混合（推荐）

分阶段：

- **E0 = A（现在）**：保持 fail-closed；先补稳定原因码/诊断，不改任何行为。
- **E1 = C+（第一个产品切片）**：显式修复 UX；身份预检；缺失 ref 显式处理；
  每特征一次 `updateParams`；零写/undo/冷开/真栈 e2e。
- **E2 = B0（可选，CCB 后）**：内容 hash 相等时放宽/重写 revision pin；几何
  不变；默认 off 或版本化。
- **E3 = B1（可选，CCB 后 + 证据）**：身份存活且全 ref 不缺失时自动重基；
  默认 off；任何缺失/歧义/lineage 退回 C+。
- **E4 = D（不排期）**：仅在 live/ADR 证明需要时。

|  | A | B | C+ | D | E |
|---|---|---|---|---|---|
| 身份安全 | 最高 | 中高（需严格条件） | 高 | 低（语义歧义） | 高（默认 C+，B 有门） |
| 用户意图 | 保留但需重建 | 自动重算，可能移动几何 | 显式确认 | 语义改变 | 显式优先 |
| 契约变更 | 无 | 语义变更/可能新字段+版本 | 无 wire 变更 | 大（新 kind/版本） | 先无，后按 B |
| UX | 差 | 最好 | 中 | 未知 | 好 |
| 风险 | 交付体验 | 静默重算/掩盖变化 | 需要新编辑入口 | 过度设计/歧义 | 需分阶段治理 |
| 建议 | 默认安全位 | 仅 B0/B1 门后 | **先做** | 拒绝 | **推荐** |

---

## 3. 建议与决策映射

### 3.1 推荐

**Option E**：保持 A 为默认；先交付 C+（显式修复 + stale 原因 + 身份预检 +
一次 `updateParams`）；不实现自动 re-pin。若 Owner/CCB 要求自动体验，先批准
并版本化 B0（内容相等放宽），再按证据批准 B1（身份存活重基）；D 不在 Phase 1。

理由：

1. 它保留 `RegionRefV2` 的 ID-first 身份和用户对 ref 集的显式意图；
2. 它先解决最痛的产品问题（不必删除+重建），且不改变契约语义；
3. 它把自动化的风险限制在“所有 ref 身份存活且 ref 集不变”的可证明子集；
4. 它为未来 B 保留跑道，但不把未裁决的语义偷偷塞进 1.90。

### 3.2 决策映射

| 决策面 | 归属 | 本文件的建议/边界 |
|---|---|---|
| relations ADR / OD-12 | `DQ-06`（Owner/ARB） | 修订 OD-12：A 为默认；C+ 为第一切片；B 仅在 CCB 后作为独立版本化策略；禁止 signature/面积/下标候选搜索 |
| Region 身份/lineage（split/merge） | `DQ-13`（Owner/ARB/CCB） | 自动 re-pin **不跟随** split/merge；只接受 active regionId + signature；1→N/M→1 一律显式 |
| S3 solver 产品化 | `DQ-17`（Owner/ARB/Legal） | 不是本决策的所有者；任何 re-pin/重算必须仍以 solved/`outputEligible` 为门，不改变 solver-neutral/S3 conformance，不把 solver 失败伪装成 pin 失效 |
| RegionRef pin 重解析 | `CCB-7` | 核心裁决点：A/C+/B0/B1；本文件建议 C+ 先行、B 分阶段 |
| 版本列车 | `CCB-1` | C+ 不需要 bump；B 的语义放宽/新字段需要 1.90（仅当未发布列车仍可扩且书面签收）或 1.91 |
| 失败码/文案 | `CCB-5` | 需要可测试的 stale 原因码（revision/designHash/region-missing/signature-mismatch/output-unavailable），不得只给数字 Status |
| freeze/bundle/配对 | `CCB-6` | 任何 shared/feature params 变更同 PR 更新 freeze/bundle，shared→backend→web 同批；旧/新栈矩阵 |
| flag/默认 | `CCB-8` | 任何自动行为默认 off；非法值 fail-closed；不得以 env 单独决定持久语义 |
| Region 身份解析 | S1 `identity-lifecycle` | ID-first；signature 只做 matcher；显式 split/merge lineage；无几何重合自动焊接。B 必须与 `resolveRegionRef` 同口径 |
| output/pin 设计 | ADR-MAP-22（Accepted）+ `SKETCH-OUTPUT-REGION-DESIGN` | output record 的 revision/designHash/solvedHash 是有效性 pin；不得用 last-healthy 冒充当前；stale 原因归一到 `sketch/output-unavailable` 家族（具体 reason 待 CCB-5） |
| 下游引用矩阵/迁移 | `R-FEAT-14` / C4 | 修复/重选 policy 必须进入下游 region 引用矩阵；v1→v2 迁移不改设计、不自动 merge；旧 pin 的迁移/recreate-only 口径需与 C4-OD 对齐 |

### 3.3 解锁所需证据（建议的“unblock”清单）

1. CCB-1/CCB-7 书面裁决 + 1.90 签收/冻结（或明确 1.91 计划）。
2. S1/Region 语义统一：`designHash` 由谁执行、`sketchRevision` 是等值 pin
   还是 provenance、undo 后 revision 是回退还是追加；形成一份可引用的契约
   裁决（不是本文件）。
3. 真栈打印并断言：关系 edit/skip/delete/restore 前后的 **RegionId**（不只
   体积/数量）、signature、instanceKey、生成 ID。
4. 私有消费者逐原因稳定码（revision/designHash/region-missing/
   signature-mismatch/output-unavailable）与 FeatureTree 诊断映射。
5. C+ 的真栈 UI e2e：extrude + revolve/loft/sweep/boolean；hole/upToVertex/
   axis/path 的 ID-only 行为对照。
6. 负例：同 signature 不同 ID、split/merge、redo 新 ID、output 不可用、
   取消/失败零写、陈旧 base 重试。
7. 持久化：冷开（陈 pin 未修/修复后）、保存/重开、undo/redo、单写者之外的
   边界（至少声明未测）。
8. `SK-E08` live（edit pattern 后下游特征行为）或显式 blocked-evidence；
   Help 只证明一般“改草图会重算”，未采集 pattern relation 特例。

---

## 4. 契约影响

### 4.1 各选项的 wire/语义影响

| 选项 | wire 形状 | 语义 | 版本/冻结 | 备注 |
|---|---|---|---|---|
| A | 不变 | 不变 | 无 | 现状 |
| C+ | 不变（仍写全 pin `RegionRefV2`） | 不变（等值 pin；用户显式重写） | 无（若只复用 `updateParams`）；若新增 shared helper，additive 评审 + freeze | 需要 Web v2 特征编辑/修复入口（新 AIRR） |
| B0 | 不变（若纯求值放宽）或新增 optional policy 字段 | **变更**：revision pin 从等值放宽为内容相等 | **CCB + 版本**：1.90 或 1.91；freeze/bundle/旧新矩阵 | 不改变几何，风险最低的自动子集 |
| B1 | 不变（纯求值）或 optional policy 字段 | **变更**：身份命中后按新头重算 | 同上 + 更严格证据 | 几何可能变化；必须全 ref 存活 |
| D | **新增**引用 kind/字段 | 变更（目标类从 Region 变成 relation 实例） | 新 ADR + 很可能 1.91 + `PersistentRefV2` 扩展 | Phase 1 拒绝 |

### 4.2 版本列车：1.90 还是 1.91

- `RegionRefV2.designHash` 与全 pin 已在**未发布 1.90.0** 列车内（CCB 未签）。
  `PHASE-1A-CONTRACT-CCB-PACKET` 明确 1.90 可服务 1.89 web；1.89 不能服务
  1.90 web。
- **C+ 不需要改 wire**：复用现有 `updateParams`（C3 证据已用同一
  `regionRefs` 做 updateParams 重建），因此不因本决策 bump。**待确认**：
  私有 op 边界是否允许同一 sketch 内更换 ref 集、以及哪些键算结构键；
  C3 只证明了“相同 refs 的 updateParams 重建”，未证明“换 ref 集”。
  若服务端把 ref 集当结构键，C+ 需要专用 repair op 或 FeatureDialog 扩展
  （仍是现有 RPC 面内的实现选择，不是新 wire 形状）。
- **B 的自动语义**：
  - 若做成纯后端求值放宽、无新字段：这是对既有字段语义的变更，仍应 CCB +
    版本化（否则 1.90/1.91 行为不可区分，审计无法复现）。建议 **1.91**。
  - 若新增 optional `pinPolicy`/`headPolicy` 类字段：additive，但严格 parser
    会拒绝旧 reader 的 unknown key；必须配对发布并声明旧 reader fail-closed。
    若 1.90 仍未发布且 CCB **书面**签收扩大 scope，可并入 1.90；否则 1.91。
  - 不建议把 evaluation policy 加到 `RegionRefV2` 身份 DTO 上（污染身份语义）；
    优先放 feature params envelope 或 FeatureOp 字段，需独立 ADR。
- **任何**把 `designHash` 从必填改为可选、或把 `sketchRevision` 从等值改为
  下界/provenance 的方案，都是**语义变更**，不是 additive 字段；必须 1.91 +
  旧/新客户端夹具 + freeze/bundle 重算，不得只在 backend 暗改。

### 4.3 禁止事项（P0-10 / P0-06）

1. **禁止读路径隐式写 feature params**（re-pin 不能是读/重建的副作用）。
   若持久化，必须走标准 FeatureOp/EditTxn、写租约、ACL、审计、undo。
2. **禁止部分成功/静默丢弃 ref**。一次修复要么显式生成用户确认的新 ref 集，
   要么零写。
3. **禁止用 area/index/centroid/nearest/bbox/ordinal 作候选搜索**，也禁止
   在 ID 缺失时仅凭 signature 命中（S1 明确 `signature-is-not-identity`）。
4. **禁止把 last-healthy/last successful geometry 当当前 output** 重建下游；
   陈旧 output 不得被 re-pin 消费。
5. **禁止新建第二写路径/第二 undo/第二选择权威**；C+/B 都复用
   `LubanFeatureRpcInterface` 的 FeatureOp/`updateParams` 与既有事务。

### 4.4 迁移 / 冷开 / undo 口径

- **迁移**：无 schema/数据迁移。旧 refs 默认保持等值 pin（A）语义；新 policy
  只在显式字段/版本下生效，旧 refs 缺省 exact。
- **冷开**：陈 pin 仍应按持久 params 失败；修复后的新 pin 应精确重建；修复
  不得依赖会话 cache。若 B 是求值期放宽，冷开/重启必须复现同一结果（规则由
  版本/数据表达，不能只靠环境变量）。
- **undo**：C+ 的一次 `updateParams` = 一个用户可见 undo 组；undo 恢复旧
  （陈）refs，redo 重新应用新 pins。B 若持久化，遵循同一规则；B 若纯求值
  放宽，不新增 undo 单元，但必须保证 undo 后设计头与特征结果一致。草图
  undo/redo 与关系 undo/redo 的交互需在真栈断言（当前证据只覆盖部分）。

---

## 5. 测试 / 证据矩阵（建议）

> 目标不是证明某个选项“已实现”，而是定义 CCB/实现前必须补齐的证据。
> 现有证据：manage e2e 覆盖 extrude 3 Region 的 edit/skip/delete + 重建；
> 其它单元格均为待补。

### 5.1 关系操作与 Region 结果

| # | 用例 | output Regions | ref 结果 | 建议期望（C+/B） | 证据 |
|---|---|---|---|---|---|
| T1 | linear count 3→2，ref=seed+inst1+inst2 | 2（seed, inst1） | 2 存活、1 缺失 | fail-closed；C+ 显式修复为 2 refs → 40 mm³；不得静默丢 | manage e2e 部分（只观察 40 重建） |
| T2 | count 3→4，ref=原 3 | 4 | 3 全存活 | C+/B 允许；体积仍 60；新增 Region 不自动进入 ref | 待补 |
| T3 | spacing 10→20，count 3，ref=3 | 3 | 全存活 | C+ 一键重 pin；体积 60；centroid/bbox 位置 oracle 变化 | 待补 |
| T4 | 仅 relation rename，ref=3 | 3 | 全存活 | 可重 pin；体积 60；证明“装饰性编辑”不必删除重建 | 待补 |
| T5 | count 3→2→3（恢复） | 3 | 被移除 Region 以同 ID/signature 返回 | 潜 ref 可再次解析；不得把“暂时越界”当永久删除；skipped 不复活 | true-stack 已证 count 2→3 恢复同 ID/3 Region（无 UI 下游） |
| T6 | skip instance 1，ref=3 | 2 | 2 存活、1 缺失（skipped 终态） | fail-closed；C+ 显式替换/移除 → 40；改 count 不复活 | manage e2e 部分（40 重建） |
| T7 | skip instance 1，ref=seed only | 2 | 1/1 存活 | C+/B 允许；体积 20 | 待补 |
| T8 | delete pattern，ref=3 | 1（seed） | 2 缺失 | fail-closed；C+ 显式 → 20 | manage e2e 部分（20 重建） |
| T9 | delete mirror，ref=generated | 1（seed） | 1 缺失 | fail-closed；seed-only ref 可重 pin | 待补 |
| T10 | edit mirror axis（生成 ID 稳定） | 2（seed+generated） | 全存活 | C+/B 允许；体积不变、位置/朝向按镜像变化 | 待补（Mirror edit 未实现/未测） |

### 5.2 Region 身份 / signature / lineage（负例）

| # | 用例 | 期望 |
|---|---|---|
| T11 | 旧 regionId 被 tombstone，另一个 Region 同 signature/同面积 | **fail-closed**；不得按巧合匹配 |
| T12 | 同一 regionId，signature 变（方向翻转/split/merge） | **fail-closed**（signature matcher 失败）；显式处理 |
| T13 | split → 旧 regionId 有多个显式后继 | **ambiguous/stale**；不自动跟随，显式 |
| T14 | merge → 旧 regionId 有 merge successor | 只有显式唯一收敛且 CCB 规则允许时才可；默认 fail-closed |
| T15 | redo `retiredUndo` 分配新 Region ID | 旧 ref 缺失；不得复用/猜测；显式 |
| T16 | 旧 regionId 缺失但同 signature 的 Region 存在于**另一个 sketch** | **fail-closed**（sketchId 不符） |
| T17 | output `outputEligible=false`/under-constrained | **fail-closed**；不修复、不 last-healthy |

### 5.3 特征族覆盖

| # | 特征 | 用例 | 期望 |
|---|---|---|---|
| T18 | extrude `regionRefs` | T1/T2/T3/T6/T8 | 已有一条证据链；补 C+ 修复与冷开 |
| T19 | extrude `endVertexRefV2` | 关系编辑后目标 vertex 存活/消失 | 设计头前进**不应**单独 stale（ID-only）；vertex 消失才失败；不得误报 |
| T20 | revolve `regionRefs` + `axisRefV2` | Region 全 pin；axis ID-only | region refs 按 T2；axis 存活即不因头前进失败；轴 entity 消失 → fail |
| T21 | boolean `regionRefs` | profile ref 全 pin | 同 extrude；减法/布尔体积 oracle |
| T22 | loft `sectionRefs`（多草图） | 只编辑其中一草图 | 被编辑草图 ref 需重 pin；其它草图 refs 仍等值有效；不得整特征误判 |
| T23 | sweep `profileRegionRefs` + `pathRefV2` | 同 T2；path ID-only | profile 重 pin；path 存活不因头前进失败 |
| T24 | hole `positionRefsV2` | 关系编辑后 point/vertex 存活/消失 | **不应**因 designHash/revision 头前进而 stale；ID 消失才 fail；证明线形/点引用与 RegionRef 的区别 |
| T25 | upToVertex + relation-owned vertex | 生成实例 shrink/skip/delete | vertex 消失 → fail；恢复 count（非 skip）同 ID 可再解析 |

### 5.4 零写 / 诊断 / 持久化 / undo

| # | 用例 | 期望 |
|---|---|---|
| T26 | 打开 stale 特征/修复对话框/读取 output | **零写**；revision/designHash/journalSeq/params 不变；无自动 re-pin |
| T27 | 修复取消/失败/陈旧 base | 零写；稳定码；选择保留；无 idMap |
| T28 | 修复提交 | 恰一次 `updateParams`（每特征）；新全 pin；一次 undo 组；结构键（operation/mergeScope/newBody 等）原样保留 |
| T29 | 冷开（陈 pin 未修） | 仍 `Status=1`；最后成功几何是否可见/可测/可导出按 §7 决策；不得 last-healthy 重算 |
| T30 | 冷开（C+ 修复后） | 体积/Region/refs 精确复现；无读路径写 |
| T31 | 草图 undo（关系编辑前） | 旧特征重新有效；C+ 修复 undo 恢复旧 pins；两个 undo 组互不串 |
| T32 | 草图 redo（旧特征仍在） | 旧特征再次 stale/`Status=1`；不得因 redo 自动写 params |
| T33 | 特征树 stale 原因 | 显示 revision/designHash/region-missing/signature-mismatch 可区分；非关系故障不被误标 |
| T34 | save/reopen（单写者） | 持久 pins 与状态一致；不支持多用户/checkpoint 声明 |

### 5.5 Oracle

- **解析体积**：seed 4 mm² ×5 = 20；2 Region = 40；3 Region = 60。
- **Region 数/面积**：每次 4 mm²（本夹具）；signature/RegionId 逐项断言。
- **位置**：spacing/angle 变化用 centroid/bbox（非质量）作 oracle，验证“同一
  身份移动”而不是“换了一个 Region”。
- **质量属性**：精确 native 通道或明确 approx；不得用渲染公差做金标。
- **零写**：applySketchEdit/FeatureOp 计数、revision/designHash/journalSeq/
  idMap 不变。
- **真栈**：workers=1、retries=0、独立栈/端口；真实 worker solve + ACIS；
  禁止 jsdom-only 宣称完成。

---

## 6. 跨仓影响（预览）

| 仓/层 | C+ | B0/B1 | D |
|---|---|---|---|
| shared | 预期无变更；若拆纯 helper 则 additive + freeze | 若新增 policy 字段/additive helper：契约变更、freeze/bundle | 新引用 kind/`PersistentRefV2` 扩展，需 ADR |
| web | 新 stale 徽标/修复入口/一次 updateParams；当前 v2 特征编辑需先解禁（新 AIRR） | 若自动：默认 off 的 UI 提示/状态；零新写通道 | 新选择/绑定 UI |
| 私有 modeling-server | 消费现有 `updateParams`/regionRefs；补原因码 | 求值策略变更（feature consume）；需版本/flag/审计 | 新 resolver/迁移 |
| 文档/冻结 | 不需要 1.90 bump；需 R-SKETCH-26/AIRR 证据 | 1.90 或 1.91 + freeze/bundle + 兼容矩阵 | 1.91+ ADR |
| Gate/Stage | 不变 | 不变 | 不变 |

---

## 7. 开放决策（供 Owner/ARB/CCB）

| # | 决策 | 选项 | 建议 |
|---|---|---|---|
| OD-R1 | 自动行为是否允许 | 仅显式 / 先 C+ 后 B / 直接 B | 先 C+；B 分 B0→B1 |
| OD-R2 | re-pin 持久化 | 求值期放宽 / `updateParams` 持久化 / 两者 | 显式修复持久化；自动若做优先求值期但必须版本化可复现 |
| OD-R3 | 精确身份条件 | ID+signature+ref 集不变 / 含 lineage 跟随 / 仅 signature | 前者；lineage 显式；禁止仅 signature |
| OD-R4 | 版本列车 | 1.90 扩 / 1.91 / 不 bump（仅 C+） | C+ 不 bump；B0/B1 1.91（除非 1.90 未发布且 CCB 书面扩） |
| OD-R5 | 错误码/原因 | 新增细分 / 复用 `sketch/output-unavailable` | 细分 reason（CCB-5），顶层沿用既有家族 |
| OD-R6 | 缺失 ref 的修复语义 | 必选替代 / 允许显式移除 / 保留 latent | 区分 out-of-grid（latent，可保留）vs skipped/tombstoned（终态，必须显式替换/移除） |
| OD-R7 | 一次性修一个特征 vs 批量 | 每特征一次 updateParams / 组/batch | 先用现有 FeatureOp 组语义；无第二 undo |
| OD-R8 | 最后成功几何 | 保留显示+警告 / 隐藏 body / 阻断导出/测量 | 至少 stale 警告；不得让静默导出成为“假成功”（需产品决定） |
| OD-R9 | v2 特征编辑入口 | 解禁 `updateParams` / 专用修复对话框 | 专用修复入口更容易保持结构键与 fail-closed；需 AIRR |
| OD-R10 | relation delete 的下游守卫 | 阻断 / 允许并标 stale | 当前证据是允许；若产品要求阻断，需私有守卫补 RegionRef 扫描（CCB/私有确认） |
| OD-R11 | loft 多草图部分修复 | 整体 / 按 ref | 按 ref；不得因一个草图头变化误伤其它 section |
| OD-R12 | 自动/批量与 suppressed/rollback | 修复所有 / 只修 active | 只对 active/可见且用户确认的特征；不把 rollback 前后状态混写 |

---

## 8. 发现的矛盾 / 缺口（诚实登记）

1. **`sketchRevision` 语义冲突**：`SKETCH-OUTPUT-REGION-DESIGN-2026-12-08-DRAFT`
   §5.3 说 `RegionRefV2.sketchRevision` 是 provenance/可选 expected pin，
   “不是必须等于当前 revision”；但 shared `matchSketchOutputRegionRef`
   （`sketch-ir.ts`）与 S1 `resolveRegionRef`（`identity-lifecycle.ts`）都对
   存在的 `sketchRevision` 做等值检查，且 v1.90 feature 写入**强制**该 pin。
   谁拥有最终语义未定。
2. **revision 单调 vs undo 回退**：ADR-MAP-21 D-21.4 说 `sketchRevision` 是
   per-sketch 单调、CommandJournal append-only；manage e2e §4.1/§4.2 记录
   “undo 后 rev 与 designHash 回到编辑前”。这触及 ADR-MAP-21 已登记的 C06
   风险；需要私有/CommandJournal 层确认 undo 到底是回退设计行还是追加新事件。
3. **`designHash` 在 RegionRef 解析路径中无 shared 执行点**：
   `matchSketchOutputRegionRef` 与 `resolveRegionRef` 都**不检查**
   `designHash`；feature wire parser 只要求它**存在**，等值比较发生在私有
   消费者/输出门（C3 证据）。“designHash pin 语义”因此没有单一 shared 契约
   所有者。任何 B 方案必须先把这件事统一，否则 shared/private 会各说各话。
4. **deleteRelation 下游守卫与证据冲突**：AIRR manage §3.2.4/§5.4 说
   `deleteRelation` 受下游 feature params 引用/用户约束绑定守卫；但 manage
   e2e §4.3 在旧 extrude 仍持有该 relation 生成 Region 的 `regionRefs` 时，
   `deleteRelation` **成功执行**（随后旧 E1 `Status=1`，删除+重建才 20 mm³）。
   说明守卫要么不覆盖 `RegionRefV2`，要么 AIRR 的表述不成立；公共仓不能裁定，
   需私有仓确认。这也是为什么 C+ 的“显式修复”必须存在：关系删除可能直接
   留下悬空 ref。
5. **“fail-closed” vs 最后成功几何仍可读**：manage e2e 记录
   `getMassProperties` 仍返回 60 mm³ 且无 `massError`。若该 body 仍显示/可
   导出，则“求值 fail-closed”不等于“产品面 fail-closed”；需要在 R-SKETCH-26
   的 AIRR 中明确显示/测量/导出/BOM 策略，否则会形成“假成功”观感。
6. **v2 特征编辑当前不可用**：`FeatureDialog.tsx` 对 v2 sketch channel
   （extrude/revolve 等）的 `mode==='edit'` 明确 fail-closed（注释：
   updateParams 会重写面域语义）；`storedV2Echo` 目前只覆盖 loft/sweep。
   C3 证据中的 `updateParams` 重建是测试/私有路径。C+ 不能假设
   “一个 batch updateFeature”已存在，必须新 AIRR/可能新入口；同时需确认
   同一 sketch 内更换 ref 集是否被服务端视为结构键翻转。
7. **Region ID 稳定性证据不足**：manage e2e 打印了生成 entity/vertex/
   constraint StableId，并用 undo/redo 断言“同一组 Region ID”，但**没有**在
   edit/skip/delete 前后逐项打印 RegionId。B 的“身份存活”判断必须以显式
   RegionId 断言为准，不能只凭体积/数量。
8. **陈 pin 冷开未直接测**：冷开证据都在删除+重建之后；未直接断言“未修复的
   stale 特征冷开仍 Status=1”“最后成功几何是否跨冷开保留”。这是 B/C+ 的
   关键缺口。
9. **Onshape 证据边界**：Help 明确一般“改草图→下游重算”，Repair/Replace
   reference 是显式 1:1 + Propagate，非自动；但 **sketch pattern relation
   编辑后下游特征行为**没有 live 采集（`SK-E08` `not-collected`）。不得把
   Help 二次整理当 1:1 证据。
10. **AIRR §1.4 非目标 vs 本决策**：manage AIRR 明确“不实现 RegionRef 自动
    re-pin”；本文件不是实现，但任何 B/E 实现都必须先修订 AIRR 的非目标与
    OD-12，而不是绕过。

---

## 9. 不宣称

- 不宣称本文件已批准/已实现/已产品启用；不宣称 R-SKETCH-26 已解决。
- 不宣称 relations ADR、1.90/1.91、Region/identity ADR、CCB-7 已签字。
- 不宣称 Onshape 1:1；`SK-E07/E08` 仍 `not-collected`，W0-A `accepted=0`。
- 不宣称自动 re-pin、显式修复 UX、feature 编辑解禁、stale 徽标、错误码、
  批量 updateParams 已设计/已实现。
- 不宣称关系删除的下游守卫、最后成功几何显示/导出策略已决定。
- 不宣称 v2 output/Region 已被全部特征族消费；不宣称 multi-user/ACL/
  checkpoint/长期历史/发布。
- 不宣称 Gate/Stage/能力账本/release 改变：**G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 accepted=0。**
- 本文件未编辑任何 shared/RPC/schema/source/test/CI/其它文档；未 commit/push。

---

## 10. 参考（相对路径）

**证据/决策**

- `docs/architecture/R-SKETCH-RELATIONS-MANAGE-UI-E2E-EVIDENCE-2026-12-10.md`
  §关键诚实发现、§4.1–§4.3、§7
- `docs/architecture/AIRR-P1A-SKETCH-RELATIONS-MANAGE-UI-DRAFT-2026-12-10.md`
  §1.4、OD-12、§3.2.6、§5.4
- `docs/architecture/ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md` R-15、
  §3.6、CCB-7、风险与开放问题 11
- `docs/architecture/PHASE-1-REMAINING-BACKLOG-2026-12-10.md` R-SKETCH-26、
  R-FEAT-14
- `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md` DQ-06/DQ-13/DQ-17
- `docs/architecture/SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md` S-03/
  S-08/W-15/P-04/P-07/C3
- `docs/architecture/PHASE-1A-CONTRACT-CCB-PACKET-2026-12-08.md` §3.2/§10.1
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md` 1.90 RegionRef 行
- `docs/architecture/S1-IDENTITY-LIFECYCLE-SHARED-EVIDENCE-2026-12-09.md`
- `docs/architecture/C3-V2-REGION-REF-SELECTION-EVIDENCE-2026-12-09.md`
- `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`
  D-21.2/D-21.4
- `docs/architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md`
- `docs/architecture/SKETCH-OUTPUT-REGION-DESIGN-2026-12-08-DRAFT.md`
  §5.3/§5.4/§5.5
- `docs/architecture/ADR-P1A-SHARED-VERTEX-MERGE-REGION-DRAFT-2026-12-08.md`

**shared 源码**

- `luban-cad/packages/shared/src/modeling/identity-v2.ts`（`RegionRefV2`/
  `parseRegionRefV2`/designHash pin）
- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
  （`matchSketchOutputRegionRef`/signature/designHash）
- `luban-cad/packages/shared/src/modeling/identity-lifecycle.ts`
  （`resolveRegionRef`/lineage/`signature-is-not-identity`）
- `luban-cad/packages/shared/src/modeling/sketch-relations.ts`
  （instanceKey/账本/designHash 输入）
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
  （`parsePinnedFeatureRegionRefV2`/`parseFeatureRegionRefsV2`/
  `checkSketchEditBasePinsV2`）
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
  （`regionRefs` 注释/`FeatureTreeEntry.status`）
- `luban-cad/packages/shared/src/modeling/history-schema.ts`
  （`legacyStatusOf`：非 0 = faulted）

**web 源码（只读引用）**

- `luban-cad/apps/web/src/modules/part-studio/dialogs/FeatureDialog.tsx`
  （v2 edit 门/stored refs/pin 变化清空）
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-output-ui.ts`
  （regionRefs builder/pins）

**Onshape Help 二次整理（非 live）**

- `docs/research/onshape-help-analysis/sections/ps-sketch.md` §4.5/§附录
- `docs/research/onshape-help-analysis/sections/ps-core.md`（改草图触发下游
  重算）
- `docs/research/onshape-help-analysis/sections/documents.md` Repair
  （Replace reference 1:1 + Propagate）
- `docs/research/onshape-help-analysis/sections/view-eval-glossary.md`
  （Feature list 错误/断选择）
