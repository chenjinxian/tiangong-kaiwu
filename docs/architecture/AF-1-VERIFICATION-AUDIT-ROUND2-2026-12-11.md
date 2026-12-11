# AF-1 WP-04/05/07/08 第二轮复核审计报告（Verification Audit Round 2）

> **状态：Proposed / 审计意见（Audit Opinion）。本文件不是接口冻结、不是
> RPC/schema 变更、不是 AIRR/ADR 批准、不是实现授权、不是证据、不是
> Gate/Stage/release 变化。**
>
> **Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**
>
> 日期：2026-12-11
>
> 本轮为**只读复核**：只读取当前 WP-04/05/07/08 正文与其文末
> “审计响应（2026-12-11）”，并抽查 WP-01/02/03/06 的交叉引用；未修改
> 任何提案、代码、测试、配置、冻结包或决策记录；本文件是本次唯一写入的
> 文件。审计只使用仓库相对路径；不包含私有绝对路径、私有源码、密钥、
> native 构建证据或客户数据；未运行测试、构建、真栈或发布命令；未
> commit/push/publish。

---

## 0. 复核范围与方法

### 0.1 复核对象

- `docs/architecture/AF-1-WP04-REGIONREF-RESOLVER-CPLUS-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP05-MANIFEST-FORM-COMMAND-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP07-FEATURE-EDIT-FAULT-LIFECYCLE-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP08-PERSISTENCE-VERSION-SESSION-PROPOSAL-2026-12-11.md`

### 0.2 对照源（按需只读）

- `docs/architecture/AF-1-CONSISTENCY-AUDIT-WP04-08-2026-12-11.md`（第二轮
  AUD2-01..AUD2-16 原始审计意见）
- `docs/architecture/AF-1-CONSISTENCY-AUDIT-2026-12-11.md`（第一轮
  AUD-01..AUD-14）
- `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md`
- `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-01/DQ-18）
- `docs/architecture/AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md`（C+ AIRR）
- `docs/architecture/ADR-P1A-S7-UI-FRAMEWORK-DRAFT-2026-12-10.md`（S7 ADR）
- `docs/architecture/AF-1-WP01-EXECUTION-BOUNDARY-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`
- shared 只读源码/生成物：
  `luban-cad/packages/shared/src/modeling/identity-v2.ts`、
  `identity-lifecycle.ts`、`sketch-ir.ts`、`rpc/v2-fields.ts`、
  `history-contract.ts`、`history-schema.ts`、`history-preview.ts`、
  `history-undo-group.ts`、`feature-manifest-runtime.ts`、
  `feature-params-schema.ts`、`feature-definition-v1.ts`、
  `rpc/LubanFeatureRpcInterface.ts`、
  `generated/feature-manifest.json`

### 0.3 方法

1. 对每个 AUD2 项，先看当前正文是否已改，再看文末“审计响应”是否只是
   声明；两者不一致时以正文为准。
2. 对 WP-05 form model，检查 artifact/entry 是否确实包装 S7
   `FeatureFormModelV2`/`FeatureCommandDescriptorV2`，并核对
   `definitionVersion`、`FeatureFormInputV1`/`FeatureFormOutputV1` 的
   定义/绑定。
3. 对 WP-04 resolver，逐行核对 §2.2 与 C+ AIRR §3.3 的步骤、lifecycle
   边界和 reason 词表。
4. 对 base pin，检索 WP-04/06/07 是否仍存在 `baseRevision`/
   `expectedBase`/`baseHistory` 的 feature 级多套形状，并核对 WP-02 的
   base 读 token。
5. 对 WP-08，核对 `HistoryRowProjectionV1` 是否精确承载 canonical
   `HistoryRow`，以及 `CheckpointBindingV1` 是否绑定 sketch design pins。
6. 对 WP-01/02/03/06 只做交叉引用抽查，不重新审计其全部细节。
7. 状态词：
   - **fixed（文档级）**：当前正文已消除对应审计问题；不代表批准/冻结。
   - **partially-fixed**：提案自身主要问题已改，但跨文档/外部类型/决定
     仍未闭合，原问题仍可复现或仍阻塞冻结。
   - **open**：当前正文仍未处理。
   - **not-applicable**：不适用；本报告无此类。

---

## 1. 逐条 AUD2 状态表

| 审计项 | 当前状态 | 依据/核对结论 | 剩余问题 |
|---|---|---|---|
| **AUD2-01** WP-05 form artifact/entry 扁平第二 DTO、未定义输入/输出类型、`definitionVersion` 类型冲突 | **partially-fixed（blocking 仍开放）** | WP-05 §2.2.1（198-233 行）已改为 `FeatureFormModelEntryV1 = {readiness, formModel: FeatureFormModelV2, command: FeatureCommandDescriptorV2, formModelDigest}`；删除 entry 顶层命令字段；`definitionVersion` 改为 S7 `number`（245-250 行）；`inputs` 绑定 S5-03 `FeatureDefinitionInputV1`，`outputs` 绑定 WP-03 四字段投影（265-276 行）。但 `FeatureFormModelV2`/`FeatureCommandDescriptorV2` 仍只是 S7 ADR 提案类型（S7 443-458 行），shared 未定义；S7 的 `FeatureFormModelV2.inputs/outputs` 仍写 `FeatureFormInputV1`/`FeatureFormOutputV1`（S7 453-454 行），二者没有在 S7/shared 中定义。WP-05 自己在 772-782 行注明“AUD2-01 仍为 blocking，不算关闭”。 | WP-05 内部结构已修；**blocking 未消除**：需 S7 ADR 定义/批准 `FeatureFormModelV2`/`FeatureCommandDescriptorV2`（含输入/输出槽位类型），并由 CCB/ARB 记录；在记录前不能冻结 artifact。 |
| **AUD2-02** WP-05 S5-04 范围在 anchor-only 与 ports/history 之间矛盾 | **partially-fixed** | WP-05 §2.3（350-410 行）统一为 **anchor-only**；§3.1（555 行）与 §5（663-666 行）把 ports/history 明确归 WP-02/WP-03；内部矛盾已消除。WP-02 现有 `getHistoryTree` 承接 history 读面；WP-03 只有 port 读 DTO/ADR，明确“不新增 RPC 方法”（WP-03 §3.1，444 行）。**DQ-18 仍是 Pending**（决策队列 682-699 行），其标题/选项仍写 ports/history additive DTO；freeze prep 的 WP-05 交付物第 1 项仍写 “S5-04 additive ports/history read DTO”（freeze prep 187-212 行）。 | WP-05 文本已自洽；**跨文档未闭合**：CCB 需在 DQ-18 记录 anchor-only 还是 ports/history；freeze prep 需同步；WP-03 是否提供 ports 读 RPC 仍未定。 |
| **AUD2-03** 旧/新客户端握手矩阵错误；WP-04/05/07 无条件写“1.90 只减不增” | **fixed（文档级）** | WP-04 §2.14（729-746 行）、WP-05 §2.3（393-410 行）、WP-07 §4（402-422 行）均已改为 `isVersionCompatible` 四行/三态矩阵；1.90 backend + 1.91 web 明确为握手失败，不是方法缺失回退；“1.90 只减不增”均已改为 DQ-01 条件句。与 `LubanFeatureRpcInterface.ts` 353-355、`interfaceVersion = "1.90.0"`（2824 行）及第一轮 AUD-08 一致。 | DQ-01 仍未决；这是版本决策，不是本审计未修项。 |
| **AUD2-04** WP-04 canonical resolver 与 C+ AIRR 顺序/lifecycle 分叉，web 无 lifecycle 读面 | **partially-fixed** | WP-04 §2.2（240-315 行）已收敛为**唯一推荐顺序**：parse/paramsVersion → scope → sketchId → feature-level output 门 → regionId → signature → sketchRevision → designHash；明确首切片**不含 lifecycle/lineage**，需要时只返回 `web-sketch-v2-repair/ref-lifecycle-unavailable`（254-282 行）；§2.12（675-694 行）列出 C+ AIRR 必须同步项，并声明 C+ AIRR 未同步前不得宣称一致。**但 C+ AIRR §3.3（299-328 行）仍是旧顺序**：读取有效性/output 为第 2 步（在 scope/sketchId 之前），无 `ref-lifecycle-unavailable` 词表；C+ AIRR 文末也没有对应修订。 | WP-04 侧已修，lifecycle 边界诚实；**跨文档仍有两套顺序**：C+ AIRR Owner 需按 WP-04 §2.12 更新 §3.3/§5.4/§7/§10；在此之前 AUD2-04 不能算关闭。 |
| **AUD2-05** WP-04 要求树/读面投影稳定 stale reason，又规定树行只显示通用 faulted | **fixed（文档级）** | WP-04 §2.4（376-378 行）与 §3 FZ-02（755 行）已统一：canonical 读 DTO（WP-02）可携带 fault/稳定 stale reason/repair eligibility（由 WP-02 最终形状决定）；**树行只显示持久状态/通用 faulted**；详细原因在打开修复入口时读取/计算。与 WP-07 §2.4（271-273 行）一致。 | 无本审计遗留；WP-02 最终读面是否包含该字段仍由 CCB 决定。 |
| **AUD2-06** WP-04/07 base pin 三套命名；读面缺 base token；错误码分叉 | **fixed（文档级）** | WP-04 §2.9（521-561 行）删除 `baseSketchRevision`/`baseDesignHash`/`baseJournalSeq`/`expectedBase` 作为 feature base 候选；有序历史 base 唯一为 WP-06 `baseHistory`；错误码改为 wire `feature-op/stale-base`/`sketch/base-stale` 与 web `web-sketch-v2-repair/base-stale`。WP-07 §2.3（202-235 行）同样删除 `expectedBase`/`baseRevision` 等 feature 候选，只保留 `baseHistory`。WP-06 §2.1（109-176 行）仍有 `baseHistory`，`FeatureOpReceiptV1.baseRevision` 是 ADR-MAP-09 `SourceToken`（WP-06 367-368 行），不是 feature base；WP-02 §2.2（121-160 行）新增 `HistoryTreeReadBaseV1 {revision,journalSeq,rowsHash}` 读 token。 | 无本审计遗留；读 token 与写 base 是不同域（WP-04/07 已明确），仍需 CCB/ARB 记录，WP-02/WP-06 冻结前不得当已冻结。 |
| **AUD2-07** WP-05 假定 S5-03 definition 为 form/port 源，WP-03 仍二选一 | **fixed（文档级）** | WP-05 §2.2.1（265-298 行）明确按 WP-03 §1.2/§2.0/§5 Q1 的二选一执行：分支 A S5-03 `FeatureDefinitionPortV1`，分支 B `FeatureOutputPort`+role；两分支投影为同一四字段，并写明与 `HistoryPortV1` 的逐字段关系；structural keys 固定 S5-03 形状。 | WP-03 §5 Q1 仍未决；这是外部决定，不是 WP-05 未修项。 |
| **AUD2-08** WP-08 `HistoryRowProjectionV1` 不是 canonical `HistoryRow` 1:1，缺 suppression/definition/instancePath | **fixed（文档级）** | WP-08 §2.2（159-226 行）已改为 `{ row: HistoryRow; persistence: {...} }`；逐字段映射表（179-195 行）覆盖 `definition`/`instancePath`/`suppression`/`rollback`/`fault`/`pending`；`suppression`/`rollback` 必填；`designRecordRef` 与 canonical `HistoryRowDefinitionRef` 分离；裸 `revision` 删除，改为 `rowStateRevision` 并与有序历史 revision/`OutputRevision`/`SketchRevision` 分域；明确与 WP-02 `HistoryTreeRowV1` 共用同一 `HistoryRow`。 | 无本审计遗留；BIS 持久化形状仍由独立 ADR 决定，CCB 仍需确认。 |
| **AUD2-09** WP-08 `CheckpointBindingV1.designHead` 未绑定 sketch design pins，作用域未定义 | **fixed（文档级）** | WP-08 §2.3（228-315 行）新增必填 `sketchDesignPins {pinSetHash, pins[{sketchId, sketchRevision, designHash, solvedHash?, outputHash?}]}`；`designHead` 增加 `scope: 'document' \| 'workspace-set'` + `workspaceRefs`；明确 `paramsDigest` 只覆盖 feature/sketch params design record、不覆盖 sketch output pins；回读同时校验 `sketchDesignPins` 与 `historyProjection.refsHash`。 | 无本审计遗留；具体 BIS/ADR 实现与 CCB 登记仍待。 |
| **AUD2-10** 四份提案缺精确冻结导出集 | **fixed（文档级）** | WP-04 §2.13（696-727 行）、WP-05 §3.2（560-597 行）、WP-07 §4（432-462 行）、WP-08 §2.10（407-443 行）均新增冻结导出集/依赖表（模块路径、type/const、parser/reader、版本载体、freeze/bundle/矩阵、排除项）。 | 无本审计遗留；具体登记与是否入 shared 仍由 CCB 决定。 |
| **AUD2-11** WP-05 formSchema 事实表写成有 `max` | **fixed（文档级）** | WP-05 §1.1（106 行）已改为实际键 `name/kind/labelKey/group/unit/default/min`，并明确当前 202 字段无 `max`/`maximum`；保留类型 optional `max` 与 S5-02 `maximum` 支持，但不再写成既有事实。 | 无。 |
| **AUD2-12** WP-07 引用不存在的 `SketchEditV2BasePins` | **fixed（文档级）** | WP-07 §1.3（137 行）与 §8（568 行）已改为 `SketchEditRequestV2` 的 `baseRevision`/`baseDesignHash`/`baseJournalSeq` 及 `checkSketchEditBasePinsV2`。 | 无。 |
| **AUD2-13** WP-04 reason 字符串/命名空间不准 | **fixed（文档级）** | WP-04 §1.1（134-135 行）与 §2.10（574-597 行）已明确 `sketch/stale-revision` 无 `reason` 字段；`sketch-revision-mismatch` 等只是 lifecycle resolver 内部 `details.reason`；`sketch/stale-design-hash` 是既有 shared 码但无 feature RegionRef 执行点；web 短名统一 `web-sketch-v2-repair/*`。 | 无本审计遗留；CCB-5 词表仍待裁决。 |
| **AUD2-14** WP-08 “HistoryRow/ports/refs 仅在 internal schema”过宽 | **fixed（文档级）** | WP-08 §1（118 行）已拆分：`history-contract.ts`/`history-storage-mapping.ts` 的 public 导出已列出；`history-schema.ts`/`history-ports.ts`/`history-edit.ts`/`history-state.ts`/`history-preview.ts`/`history-undo-group.ts` 未导出、不在 freeze/bundle；§2.10（416-417 行）同口径。 | 无。 |
| **AUD2-15** freeze prep 仍写 WP-04/05/07/08 “尚未起草” | **fixed（文档级）** | `AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md` 18-23 行已更新为 WP-01..WP-08 首份提案均已起草，并记录两轮审计；明确 blocking/冻结仍由 ARB/CCB 判定。 | 无本审计遗留；后续状态仍由 CCB/ARB 更新。 |
| **AUD2-16** WP-05 FeatureDialog“只修 bug”冻结与 C+ 窄修复缺少例外 | **fixed（文档级）** | WP-05 §2.7（519-531 行）已明确：若 CCB 选择 C+ AIRR §3.2.2 的“同一 FeatureDialog repair 变体”，它是**唯一**允许的 FeatureDialog 例外，且只改 ref 槽位、结构键只读、不新增字段/默认/条件/校验/载荷、一次 `updateParams`/一次 undo、失败零写；否则 C+ 使用独立对话框。 | CCB 仍需选择 C+ 对话框路径；不属于内容矛盾。 |

**统计**：fixed（文档级）13 项；partially-fixed 3 项（AUD2-01/02/04）；
open 0 项；not-applicable 0 项。**其中 AUD2-01 仍为 blocking；AUD2-02/
AUD2-04 仍为 important 开放项。**

---

## 2. 关键验证

### 2.1 AUD2-01：blocking 是否消除

**结论：未完全消除；WP-05 文本层面已修，blocking 仍存在。**

已核对：

- Artifact/entry 已是明确的 S7 包装：
  `FeatureFormModelEntryV1 = {readiness, formModel: FeatureFormModelV2,
  command: FeatureCommandDescriptorV2, formModelDigest}`（WP-05 227-233 行）；
  entry 不再扁平携带 `commandId`/`toolId`/`capabilityKey`；命令/表单只在
  S7 §4.1/§5.1 定义一次（WP-05 200-203、226-233 行）。
- `definitionVersion` 已改为 S7 `number`（WP-05 245-250 行），不再使用早期
  草案的 `string`。
- `FeatureFormInputV1`/`FeatureFormOutputV1` 已声明只是 S7 槽名，不是
  独立 DTO；`inputs` 绑定 S5-03 `FeatureDefinitionInputV1`（字段与
  `feature-definition-v1.ts` 170-177 行一致），`outputs` 绑定 WP-03
  definition 四字段投影（WP-05 265-276 行）。
- 仍有未定义/未批准类型：S7 ADR 的 `FeatureFormModelV2` 仍写
  `inputs: FeatureFormInputV1[]`/`outputs: FeatureFormOutputV1[]`
  （S7 453-454 行），而 S7/shared 没有定义 `FeatureFormInputV1`/
  `FeatureFormOutputV1`；WP-05 只是把它们解释为槽名并绑定到 S5-03/WP-03。
  `FeatureFormModelV2`/`FeatureCommandDescriptorV2` 仍仅存在于 S7 ADR
  提案，shared 未定义（WP-05 242-244、577 行）。
- WP-05 自己的审计响应 772-782 行明确：“在记录前 AUD2-01 仍为 blocking、
  不算关闭”。

因此本轮只能判定 **partially-fixed**；要消除 blocking，至少需要：

1. S7 ADR 正式定义/批准 `FeatureFormModelV2`/`FeatureCommandDescriptorV2`
   及其 `FeatureFormInputV1`/`FeatureFormOutputV1` 槽位（或等价别名）；
2. CCB/ARB 确认 WP-05 artifact entry 包装与摘要输入；
3. WP-03 §5 Q1 definition 权威决定；
4. 将这些类型登记到 WP-05 §3.2 冻结集。

### 2.2 AUD2-04：resolver 顺序与 C+ AIRR delta

**结论：WP-04 内部已收敛为单一推荐，lifecycle 首切片边界诚实；C+ AIRR
仍未同步，跨文档 delta 仍开放。**

已核对：

- WP-04 §2.2（240-315 行）已经只有一套推荐顺序：
  `parse/paramsVersion → scope → sketchId → feature-level output 门 →
  regionId → signature → sketchRevision → designHash → current`；
  明确本批不加入 lifecycle/lineage，lifecycle 后续切片另行定义 web 读面
  （254-264 行）；需要 lifecycle 语义时只返回
  `web-sketch-v2-repair/ref-lifecycle-unavailable`（261-262、612 行），
  不推断 deleted/retired/lineage。
- WP-04 §2.12（675-694 行）列出 C+ AIRR 必须同步的具体位置（§3.3、§5.4、
  §1.2、§3.2.2/§3.2.3、§7.1、§7.2、§9.1、§10），并声明 C+ AIRR 未同步前
  不得宣称 C+ 契约一致。
- **C+ AIRR 当前 §3.3（299-328 行）仍是旧顺序**：步骤 2 是“读取有效性/
  output”，在 scope/sketchId 之前；没有 `ref-lifecycle-unavailable`；
  §5.4（464-501 行）也没有该 web 短名。C+ AIRR 是 Draft/Pending，文末
  没有对应本轮修订。
- 因此 WP-04 内部“只有一套推荐”成立；**跨 WP-04 与 C+ AIRR 仍有两套
  顺序/词表**。AUD2-04 只能判 **partially-fixed**；C+ AIRR Owner 按
  WP-04 §2.12 修订后，才能判跨文档一致。

### 2.3 AUD2-06：base pin 是否仍多套命名

**结论：feature 级多套 base 形状已消除；保留的三类 base 是明确分域的，
不是重复命名。**

已核对：

- WP-04 §2.9（521-561 行）不再提议 `baseSketchRevision`/`baseDesignHash`/
  `baseJournalSeq`/`expectedBase` 作为 `FeatureOpCommandV1` 候选；有序历史
  base 唯一为 WP-06 `baseHistory`；读 token 为 WP-02 `base:
  {revision, journalSeq, rowsHash}`；错误码分层为 wire
  `feature-op/stale-base`/`sketch/base-stale` 与 web
  `web-sketch-v2-repair/base-stale`。
- WP-07 §2.3（202-235 行）同样删除 `expectedBase`/`baseRevision` 等
  feature 候选，只保留 WP-06 `baseHistory`；其 `baseRevision` 提及均指
  ADR-MAP-09 `SourceToken` 或 `SketchEditRequestV2` 的 sketch 内容 base，
  并明确“不得复用为 feature base”。
- WP-06 §2.1/§2.2（105-176 行）`FeatureOpCommandV1.baseHistory` 为
  `FeatureOpBaseHistoryV1`；`FeatureOpReceiptV1.baseRevision` 保持
  ADR-MAP-09 `SourceToken`（367-368 行），是 command source token，不是
  feature base revision。
- WP-02 §2.2（121-160 行）已提供 `HistoryTreeReadBaseV1
  {revision, journalSeq, rowsHash}` 读 token；WP-04/07 都引用它作为只读
  快照 token，不把它当写 base。
- 因此 **AUD2-06 可判 fixed（文档级）**；剩余是 CCB/ARB 对基础命名与
  WP-02/WP-06 冻结集的记录，不是当前文本的多套命名。

### 2.4 AUD2-08/09：row 投影与 checkpoint pins

**结论：两项均已 fixed（文档级）。**

AUD2-08：

- WP-08 §2.2（159-226 行）的 `HistoryRowProjectionV1` 现在是
  `{ row: HistoryRow; persistence: {...} }`；`row` 逐字段原样承载
  canonical `HistoryRow`，不再另立第二行形状。
- 逐字段表（179-195 行）覆盖 canonical `definition`/`instancePath`/
  `suppression`/`rollback`/`fault`/`pending`；`suppression` 与 `rollback`
  标为必填，`status=suppressed`/`rollback-clipped` 不丢 cause/cursor。
- 新增的持久化元数据是 `workspaceRef`、`rowStateRevision`、
  `designRecordRef {paramsVersion, paramsDigest}`；明确 `rowStateRevision`
  与 `FeatureOpBaseHistoryV1.revision`/`HistoryTreeReadBaseV1.revision`/
  `SketchRevision`/`OutputRevision` 分域；`designRecordRef` 不是设计 payload，
  不是 second design fact（197-226 行）。
- 明确与 WP-02 `HistoryTreeRowV1` 共用同一 canonical `HistoryRow` 的生成/
  回读关系（199-205 行）。

AUD2-09：

- WP-08 §2.3（228-315 行）`CheckpointBindingV1` 现含必填
  `sketchDesignPins {pinSetHash, pins[{sketchId, sketchRevision,
  designHash, solvedHash?, outputHash?}]}`；`designHead` 增加
  `scope: 'document' | 'workspace-set'` + `workspaceRefs`；单 feature 不再
  被当作绑定域。
- 明确 `paramsDigest` 只覆盖 feature/sketch params design record，不覆盖
  sketch output pins；因此 `sketchDesignPins` 必填（283-294 行）。
- 回读验证同时校验 `sketchDesignPins` 与 `historyProjection.refsHash`，
  失败 fail-closed，不作为有效 Named Version（298-311 行）。

### 2.5 AUD2-10：冻结导出集是否每份都有

**结论：四份均有；fixed（文档级）。**

- WP-04 §2.13（696-727 行）：本批 C+ 是 web 读侧提案、不在 shared 冻结集；
  并给出若未来 canonical resolver/诊断类型进入 shared 的模块/type/const/
  parser/版本/freeze/bundle 表。
- WP-05 §3.2（560-597 行）：模块/type/const/parser/reader/版本载体/
  freeze/bundle/矩阵/发布配对，及“不在本冻结集”清单。
- WP-07 §4（432-462 行）：本提案不新增 shared 导出，按依赖项列出
  typed fault 读面、fault cause 词表、有序历史 base 写面、base 读 token、
  web 诊断的唯一来源/版本载体/冻结登记位置。
- WP-08 §2.10（407-443 行）：已有 public 契约、若 CCB 批准进入 shared 的
  `checkpoint-binding.ts` 最小集、`history-persistence.ts` 按需、明确排除项。

因此 AUD2-10 fixed（文档级）；CCB 仍须实际登记/批准。

### 2.6 AUD2-02：WP-05 S5-04 anchor-only 与 DQ-18/WP-02/03

**结论：WP-05 文本已自洽，但与 DQ-18/freeze prep 尚未对齐；判
partially-fixed。**

- WP-05 §2.3（350-410 行）统一为 **anchor-only**；§3.1（555 行）与
  §5（663-666 行）把 ports/history 归 WP-02/WP-03；不再同时声称
  S5-04 包含 ports/history。该方向与 WP-02 的 `getHistoryTree`（history
  读面）不冲突，与 WP-03 的 port 读 DTO/ADR 方向不冲突。
- 但 **DQ-18 仍是 Pending**（决策队列 682-699 行），其当前标题/选项仍
  以 ports/history additive DTO 为对象；**freeze prep 的 WP-05 交付物
  第 1 项仍写“S5-04 additive ports/history read DTO”**（freeze prep
  187-212 行）。
- WP-03 明确“本提案不新增 RPC 方法”（444 行），只给 port 读
  DTO/ADR；若 CCB 要求 ports/history 作为 S5-04 additive RPC，WP-02/03
  当前没有对应的完整读 RPC 方案（WP-02 只有 history read；WP-03 只有
  port read DTO）。WP-05 把“若选择 additive fields/ports/history，由
  WP-02/03 承接并另立修订”写成条件，但没有消除 DQ-18 的范围歧义。
- 因此：WP-05 内部 fixed；**跨文档 AUD2-02 仍为 partially-fixed /
  important open**，需 CCB 在 DQ-18 记录单一范围并同步 freeze prep；若
  CCB 选择 ports/history additive，则需 WP-03 明示对应读 RPC/字段。

---

## 3. 剩余 blocking/important 汇总

| 审计项 | 状态 | 剩余问题 |
|---|---|---|
| **AUD2-01** | **blocking（未消除）** | WP-05 artifact wrapper 已改好；但 `FeatureFormModelV2`/`FeatureCommandDescriptorV2` 仍是 S7 ADR 提案类型、shared 未定义；S7 的 `FeatureFormInputV1`/`FeatureFormOutputV1` 仍无定义；WP-05 自身也声明此 blocking 需 S7/CCB 才关闭。 |
| **AUD2-02** | important（open） | WP-05 anchor-only 与 DQ-18/freeze prep 的 ports/history 范围未对齐；WP-03 没有 ports 读 RPC；需 CCB 决定 S5-04 单一范围并同步文档。 |
| **AUD2-04** | important（open） | WP-04 已收敛单套顺序/lifecycle 边界；C+ AIRR §3.3 仍是旧顺序、无 `ref-lifecycle-unavailable`；需 C+ AIRR Owner 按 WP-04 §2.12 修订。 |

**剩余总数：blocking 1 项；important 2 项；minor 0 项。**

其余 13 项均为 fixed（文档级）。清单：
AUD2-03/05/06/07/08/09/10/11/12/13/14/15/16。

> 注：AUD2-06/07/08/09/10 的“fixed”只表示当前提案文本已消除第二轮审计
> 问题；它们仍需 CCB/ARB 记录、S7/WP-03/WP-02/WP-06 冻结集登记，不能把
> “文档级 fixed”读成已批准/已冻结。

---

## 4. 是否达到可提交 CCB/ARB 冻结评审的文档级条件

**作为“可提交评审”的文档：基本达到；作为“可冻结签收”的包：未达到。**

支持可提交评审的理由：

1. 16 项 AUD2 全部有正文处置或明确说明；13 项已 fixed（文档级）。
2. 四份提案均保留了 Proposed/Pending 状态，未把方向批准、审计响应或
   文档修订写成 AIRR/ADR/CCB 批准。
3. 四份均有冻结导出集/排除项；Gate/Stage/W0/能力账本状态未被改写。
4. 6 项重点（shared 事实、语义分叉、第二权威、方向批准、版本/零写、
   命名/导出集）都已有明确正文位置，没有发现新的未登记第二套执行器/
   树/undo/身份权威。

**但仍不满足“冻结签收”条件**：

- **AUD2-01 仍为 blocking**：WP-05 内部 wrapper 已修，但 S7
  `FeatureFormModelV2`/`FeatureCommandDescriptorV2` 未在 shared 定义/批准，
  S7 的 `FeatureFormInputV1`/`FeatureFormOutputV1` 仍未定义；WP-05 §3.2
  冻结集明确说 S7 批准前不可执行。
- **AUD2-02 仍 open（important）**：DQ-18 的 S5-04 范围与 freeze prep 的
  ports/history 交付物未同步到 anchor-only；WP-03 无 ports 读 RPC。
- **AUD2-04 仍 open（important）**：C+ AIRR §3.3 还没有按 WP-04 §2.12
  同步；跨文档仍存在旧顺序。
- 外部依赖：S7 ADR、WP-03 §5 Q1、DQ-18、C+ AIRR Owner、WP-02/WP-06
  freeze 登记、CCB 版本/错误词表，均未完成。

因此建议：**可以提交 CCB/ARB 作为“带开放项的冻结评审材料”**，但不得在
AUD2-01/02/04 关闭前签收"冻结/已批准"；也不得把本报告当作冻结建议或
批准。

---

## 5. WP-01/02/03/06 交叉引用抽查（只读，不重审计）

- **WP-02**：当前 §2.2（121-160 行）已有 `HistoryTreeReadBaseV1
  {revision, journalSeq, rowsHash}` 读 token，以及 deferred rows 处理；
  与 WP-04 §2.9、WP-07 §2.3 的读 token 引用一致。WP-02 的
  `HistoryTreeReadBaseV1` 与 WP-06 `FeatureOpBaseHistoryV1` 是读/写两个
  类型，字段同形但类型身份不同；两份提案都把它作为读 token/写 base 的
  边界，未发现新的第二套 feature base。
- **WP-03**：§1.2/§2.0/§5 Q1 仍把 definition 权威留作 S5-03
  `FeatureDefinitionPortV1` 或 `FeatureOutputPort`+role 二选一；WP-05
  §2.2.1 已按两分支处理，未发现新的 definition 冲突。WP-03 明确本提案
  不新增 RPC 方法（444 行），这是 AUD2-02 仍 open 的原因之一。
- **WP-06**：§2.1（105-176 行）仍以 `baseHistory` 为唯一有序历史 base；
  `FeatureOpReceiptV1.baseRevision` 保持 ADR-MAP-09 `SourceToken`；与
  WP-04/07 的单一 base 口径一致。
- **WP-01**：仍把 `ExecutionPlan` 作为私有 evaluator 内部类型，
  `planDigest` 白名单待 CCB；未发现与 WP-04/07/08 新增内容冲突。
- **C+ AIRR**（不属 WP-01/02/03/06，但为 AUD2-04 对照）：§3.3/§5.4
  仍是旧顺序/旧词表；这是 AUD2-04 仍 open 的直接依据。

> 本轮未重新审计 WP-01/02/03/06 的全部细节，不宣布其第一轮修复完成；
> 只确认其当前文本没有因 WP-04/05/07/08 修订产生新的明显冲突。

---

## 6. 审计边界与残余风险

- 本报告只做**文档级一致性**复核；没有运行测试、构建、真栈、UI 或发布
  命令，不对实现/证据/产品状态作任何声明。
- “fixed（文档级）”不等于 CCB/ARB 批准、不等于 shared 类型已存在、不
  等于冻结、不等于实现；尤其 WP-05 的 S7 类型、WP-03 definition 权威、
  DQ-18、C+ AIRR 仍需外部记录。
- 未审计私有 `modeling-server`、native/几何内核、真实数据迁移、发布
  产物与多用户/HA/DR；公共仓只引用公开/脱敏事实。
- 未重新打开第一轮 AUD-01..AUD-14 的实质评审；WP-01/02/03/06 的修复
  完整性由各自 owner/CCB 判定。
- 未修改任何提案、代码、测试、配置、冻结包或决策记录；本文件是本次
  唯一写入的文件；未 commit/push/publish。

---

## 7. 不宣称

- 本文件不是接口冻结、不是 RPC/schema 变更、不是 AIRR/ADR 批准、不是
  CCB/ARB 签收、不是实现授权、不是证据。
- 不宣称 AUD2-01/02/04 已关闭；不宣称任何审计项已被 CCB/ARB 接受；
  不宣称四份提案已达到冻结签收条件。
- 不宣称 WP-01/02/03/06 的修复完成；不宣称 S2/S5/S7、C2/C3/C4/C5 完成；
  v1 仍是产品默认写路径。
- 不宣称任何测试计数、真栈结果、证据 accepted、Onshape 1:1、发布产物或
  私有/native 状态。
- 不宣称 DQ-01/DQ-18、C+ AIRR、S7 ADR、WP-03 Q1 或任何 Owner/ARB/CCB
  决定已作出。
- 不宣称 Gate/Stage/release/能力账本变化：**G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、
  accepted=0；能力账本 full=0。**
