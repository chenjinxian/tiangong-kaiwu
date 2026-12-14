# 特征树架构深挖与重构路线（2026-12-14）

> **状态：Owner 2026-12-14 授权研究/重构方向；本文件是架构评审与路线，不是 AIRR/ADR 批准、
> 不是接口冻结、不是证据、不是发布。**
> 基线：R1-1a/1.95；R1-2/R1-3/R1-4 未实现；G2 未冻结；能力账本 full=0；无 release。
> 私有 backend 只按类别级描述，不写私有路径/源码。

## 1. 当前事实（只读审计，file:line）

- **产品读路径仍是 legacy**：`getFeatureTree` 是唯一产品树读
  （`LubanFeatureRpcInterface.ts:3117`）；`FeatureTreeEntry` 扁平，无 inputs/ports/base/cursor
  （`:1734-1766`）；web 每 epoch 调一次并写入 React state
  （`useFeatureSystem.ts:201,265-300`）；可写性由 entries 推断
  （`useFeatureSystem.ts:267-270`），不是服务端 capability。
- **canonical 读路径 default off**：`getHistoryTree` 返回 V1/V192
  （`LubanFeatureRpcInterface.ts:3143`）；web 只有隐藏诊断 hook
  （`useHistoryTreeRead.ts:19,53,408`；`PartStudioPage.tsx:1284-1292`），未接产品树。
- **双行/多 ports 形状**：`HistoryRow`（`history-contract.ts:369-383`）与
  `HistoryRowV192`（`history-sketch-owner-v192.ts:495-519`）并存；ports 有三种形状
  （row output、`HistoryPortV1`、`HistoryPortV192`）；inputs 缺 `onMissingInput`。
- **FeatureDefinition 三源**：schema-only（`feature.ts:216-223`）、generated manifest
  （`feature-manifest-runtime.ts:364-373`）、未接线的 projection
  （`feature-definition-v1.ts:1-12`）；ordered executor 存在但非产品权威。
- **编辑/undo/cursor**：v1 FeatureOps 是产品编辑面；undo 走 native `Undo`/`Redo`
  （`useUndoRedo.ts:113,124-141`），RPC 另有语义 undo/redo；canonical history-edit
  只产 plan、不持久 cursor（`history-edit.ts:59-63,687-718`）；suppression cascade 只在内部 plan。
- **持久化/版本**：`outputRevision`/journal high-water 为 X-33/X-34 临时位；NamedVersion
  仅 metadata，无 checkpoint；push 缺 expectedHead。
- **typed tabs/capability/session**：`TabDirectory` 未实现（`workspace.ts:1085-1096`）；
  `PartStudioInfo` 是 briefcase-local EC id；写租约在 MS 内存；session sandbox 默认 off。
- **R1-1a**：identity canonical + `Unpinned*`/`Legacy*` 读面；history 行已改用新名；
  `interfaceVersion 1.95.0`。

## 2. 差距排序（vs TR-1..5）

| 差距 | 目标 | 级别 |
|---|---|---|
| 无单一读模型：legacy tree 是产品读且决定可写性；canonical read default-off，无 params locator/digest/capability | TR-1 | **P0** |
| 无“一行一权威”：HistoryRow/HistoryRowV192 双行、ports 三形状、inputs 缺 onMissingInput、cursor/suppression 双态 | TR-3 | **P0** |
| 持久化/版本/undo 未闭环：X-33/X-34、无 checkpoint/expectedHead、native+service 双 undo、cursor 不持久 | TR-4 | **P0** |
| 草图硬 pin 导致下游 stale | SK-01/TR enabler | **P0（R1-3）** |
| typed tab registry 仅契约/沙箱；BIS 无稳定 tab/partition 锚 | TR-2 | P1 |
| 会话隔离：MS 内存单写租约；产品 store 全局 | TR-5 | P1（读模型/domain store 为 P0） |
| FeatureDefinition 非单一可执行源；22/17 名称/生成链不一致；多输出契约先于 evaluator | DR-1/2/5 | P1 |
| 多输出端口未进产品；单输出隐式 `main` | TR-3 enabler | P1 |
| 变量 canonical 行/异步重算/多写者/AI 写 | later | P2 |

## 3. 重构路线（按 R1-2 → R1-3/R1-4 → R2 → R3 → R4）

| 切片 | 内容 | 验收/证据 | 门/回滚 |
|---|---|---|---|
| **R1-2** shared history/command/read 底座 | 一个 `HistoryRow`（owner union + sketch outputs + paramsDigest/locator + onMissingInput）、一个 `InputEdge`/`OutputPort`、一个 `FeatureCommand`/receipt/undo；合并 V192 行、ports 三形状、重复 command/evaluator 契约 | shared build/typecheck；preview=commit planDigest；一个 undo；零写拒绝；行/ports 契约测试；私有配对编译 | AIRR + ADR（DR-2/3、TR-3）；**现在可开工**；单 shared 提交 + 配对 backend 回滚 |
| **R1-3** 草图语义 | RegionRef ID+signature（live/pinned）、plane/face/imprint、vertex-centric design + 语义 designHash、SketchSolveInput/Result/View、preview、idempotency/undo | parser 负例；草图编辑→下游重算/fault；X-41 旧文档只读；零写负例 | ADR SK-01..06；契约可先行，产品语义需 ARB/CCB；无迁移回滚 |
| **R1-4** FeatureDefinition 单一源 | 17 canonical definitions + 22 legacy 映射；生成 TS/zod/forms/DSL/GS/AI/registry；删除 shadow 源 | 17/17 + 22/22；生成物 `--check`；无第二手写源 | ADR DR-1/5 + CCB；R1-2 后开工；重生成回滚 |
| **R2** backend 配对 | 一个 command/planner/evaluator/publisher；原子事务；durable journal/undo/cursor；删除 legacy 写接受/service undo/preview mirror | 私有 build/E1/E2；metadata；零写；读回归；provenance | R1-2/R1-3 后；配对产物回滚 |
| **R3** web 单读模型 | 一个 `PartStudioReadModel` + `CommandService`；canonical rows/ports；manifest-driven form；去 v2 开关/双分支；一个 tree/undo；rollback bar 仅在后端 cursor 存在时 | web build/typecheck/unit；E3 open/edit/suppress/rename/delete；无产品 `getFeatureTree` 调用 | TR-1/2/DR-10；R2 后；web bundle 回滚 |
| **R4** e2e/QA | spec 处置台账、V1 e2e 迁移、真栈 E2/E3、证据账本、naming/freeze 重生成 | 无 skip/grepInvert；evidenceId；独立 QA | 证据 append-only；失败阻断发布 |

**顺序**：R1-2 → R1-3/R1-4 并行 → R2 → R3 → R4。任何行身份/ports/undo/cursor、
typed tabs、document capability、持久化变更必须 ADR；每切片 AIRR 先行。

## 4. 特征树决策建议（TR-1..5）

1. **单读模型**：停止给 `FeatureTreeEntry` 打补丁；建 `getDocumentReadModel`
   （tree rows/ports/inputs/base/capabilities），legacy 只做 `Legacy*` adapter；
   产品切换一次 paired release，不做长期双读；`getFeatureTree` 删除属 2.0 paired breaking。
2. **typed tabs**：`LubanTab`/`TabDirectory` 是唯一 tab 模型；BIS 存稳定 tab/workspace 锚，
   不用 `ECInstanceId`/UserLabel；先实现 MS `listTabs`，再暴露 document capability。
3. **行身份**：`rowId` 是文档内 opaque 身份；`historyPosition` 是执行序，不是身份；
   `featureInstanceId`/`sketchId` 是 owner ID；`FeatureTreeEntry.id` 永不作为身份。
4. **多输出**：显式 ports/`(rowId, portId)` + 每 port `outputRevision`；R1-2 期间仅保留
   单输出 `main` 兼容；隐式“第一个/唯一”选择 fail-closed；GS 可否表达多输出（DR-8）先决策。
5. **Suppression**：一个持久行状态 + 一个命令/undo；把内部 cascade 矩阵提升为后端持久行为，
   不再造第二个 cascade；先 E2 测 v1 实际行为，再 ADR 用户/可选/cascade 矩阵。
6. **Rollback cursor**：持久一个 scope 级 `rollbackCursor`；行变 `rollback-clipped`，
   不删除/不 suppression；cursor 移动是一个命令/一个 undo；UI bar 只在后端命令存在时出现。
7. **Document capability**：服务端返回 `canOpen/canWrite/commandIds/reason`；删除从
   `FeatureTreeEntry` 推断只读；`LubanTabCapabilities` 是现有种子。
8. **版本/undo**：一个 journal/receipt/undo 权威；native 事务是物理通道，不是第二 undo；
   push 加 `expectedHead`；Named Version 绑定真实 checkpoint；不得把 metadata-only 版本当可重开。
9. **既有建议**：RegionRef ID+signature（live/pinned）、definition-first、17 canonical/22 legacy、
   旧文档只读不迁移。

## 5. 团队映射（槽位级；姓名由 Owner 填）

| 槽位 | 包 | 负责 | 依赖/门 |
|---|---|---|---|
| C1 (SP1) | C-C0/C-C1/C-C1a | R1-2/R1-3/R1-4 shared 契约；row/ports/inputs/command；17 definitions | A0 评审；E0；无 V1/V2 名 |
| A0 (SP1/SP8) | A-C0/X-C1/X-C2 | ADR/AIRR、supersede、freeze/bundle、naming | 不写产品代码 |
| B1 (SP3) | B-C1/B-C1a/B-C8 | R2 后端；树编辑/undo/cursor/suppression 持久化；evaluator | C1 契约；E1/E2；零写 |
| B2 (SP3) | B-C2/B-C3 | 特征定义/evaluator；ports/outputs；多输出就绪 | C1；R1-4；E2 |
| B3 (SP3) | B-C5/B-C10 | 草图 solve/I/O、变量、region ports、编辑传播 | R1-3；N4 边界；E2 |
| C2 (SP6) | C-C2/C-C2a/C-C6 | R3 单读模型/CommandService；树读/编辑 UI；rollback bar | R2+C1；E3；一个 store/undo |
| C3 (SP6) | C-C3 | 草图 UI/DOF/conflict/preview | R1-3；C2；E3 |
| C4 (SP6) | C-C4 | manifest-driven 特征表单；替换手写 dialog | R1-4；C2；E3 |
| H1 (SP5) | H-C1/DM-C1/SCH-C1 | typed tabs/BIS 锚；checkpoint/version binding；document capability | ADR + 私有 schema；E2 |
| N1/N3/N4 (SP2) | N-C1/N-C3/N-C4/N-C6/N-C7 | op schema/capability；多输出/body-set；solver-neutral 边界 | C1；E1/E2 |
| Q1 (SP7) | Q-C1/PAR-C1/PERF-C1 | E2/E3、零写、性能、parity、独立签收 | 每切片；evidenceId；不自证 |

**派工规则**：特征树 C1（契约）→ B1（后端）→ C2/C4（读/tree UI），B3 负责草图链；
特征广度 B2/B3 在 R1-4 后；版本/tab H1；每切片独立 QA。顺序：
C1 R1-2 → C1 R1-3/R1-4 + B1 配对 → B1 R2 → C2/C3/C4 R3 → Q1 R4。
不做同一文件并行写；每文件单 owner。

## 6. 持续研究机制

- **每周**：slice review（AIRR/ADR diff、naming baseline diff、freeze/contract checks）。
- **每月**：四域架构一致性审计（草图/约束、特征/求值、树/BIS、命名），登记
  `ARCHITECTURE-REVIEW-REGISTER-2026-12-13.md`。
- **每季度**：X-41/X-42/X-43 关闭、allowlist 残余、supersede 条目复核。
- **逐特征审计模板**：definition 源/版本、row kind/owner、inputs（基数/optional/onMissingInput）、
  output ports/revision、command/base/idempotency/planDigest、preview=commit、一个 undo、
  params locator、read model 可见性、capability/evidence ID、legacy 映射。
- **指标**：17/17 definitions、22/22 legacy 映射；有 inputs/ports 的 canonical row 比例；
  产品 `(rowId,portId)` 消费比例；产品 `getFeatureTree` vs `getHistoryTree` 调用点；
  无真栈 undo 测试的操作数；cursor/suppression 覆盖；naming token 严格下降；
  每切片 E2/E3/零写/独立 QA。
- **收敛规则**：一个 ADR 登记册/一个 supersede 表；每切片必须写明替代的旧决定；禁止
  新 V1/V2/V3、shim、双读/双写；shared 变更必须配对 backend+web；R5 重生成
  OpenAPI/bundle/freeze/ledger/manifest；发现更优架构先改 ADR 再全仓重构，不做代际分叉。

## 7. 不宣称

- 不宣称任何缺口已修复、任何切片已实现/验证/冻结/发布。
- 不宣称 R1-2/R1-3/R1-4 已批准或可并行绕过 AIRR/ADR。
- 不包含私有源码、私有路径、native 构建证据、密钥或客户数据。
