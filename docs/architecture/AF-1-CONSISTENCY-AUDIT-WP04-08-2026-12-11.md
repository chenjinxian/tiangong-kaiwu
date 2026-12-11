# AF-1 WP-04/05/07/08 跨文档一致性审计报告

> **状态：Proposed / 审计意见（Audit Opinion）。本文件不是接口冻结、不是
> RPC/schema 变更、不是 AIRR/ADR 批准、不是实现授权、不是证据、不是
> Gate/Stage/release 变化。**
>
> **Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**
>
> 日期：2026-12-11
>
> 审计只使用仓库相对路径；不包含私有绝对路径、私有源码、密钥、native 构建
> 证据或客户数据。审计未修改任何提案、代码、测试、配置、冻结包、决策记录或
> 其它文档；本文件是本次审计唯一写入的文件。审计未运行测试、构建、真栈或
> 发布命令；未 commit/push/publish。

---

## 0. 审计范围与方法

### 0.1 审计对象（只读）

- `docs/architecture/AF-1-WP04-REGIONREF-RESOLVER-CPLUS-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP05-MANIFEST-FORM-COMMAND-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP07-FEATURE-EDIT-FAULT-LIFECYCLE-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP08-PERSISTENCE-VERSION-SESSION-PROPOSAL-2026-12-11.md`

### 0.2 对照源（按需只读）

- `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`
- `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md`
- `docs/architecture/AF-0.2-OWNER-DECISION-RECORD-2026-12-11.md`
- `docs/architecture/AF-0.3-OWNER-DECISION-RECORD-2026-12-11.md`
- `docs/architecture/AF-0.4-OWNER-DECISION-RECORD-2026-12-11.md`
- `docs/architecture/AF-1-CONSISTENCY-AUDIT-2026-12-11.md`（第一轮审计；
  AUD-01..AUD-14，本报告不重复其已登记问题）
- `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-01/02/03/06/
  13/16/18/19/20/21/33）
- `docs/architecture/R-SKETCH-26-REGIONREF-REPIN-DECISION-2026-12-10.md`
- `docs/architecture/AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md`
- `docs/architecture/ADR-P1A-S7-UI-FRAMEWORK-DRAFT-2026-12-10.md`
- `docs/architecture/AIRR-P1A-FEATURE-PLATFORM-2026-12-08.md`
- `docs/architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`
- `docs/architecture/ADR-MAP-03/06/08/09/21/22`（DRAFT/既有 ADR，按现状只读）
- `docs/architecture/EXCEPTIONS.md`、`docs/architecture/INTERFACE-FREEZE-MATRIX.md`
- `docs/architecture/PHASE-1-REMAINING-BACKLOG-2026-12-10.md`
- shared 只读源码/生成物：
  `luban-cad/packages/shared/src/modeling/identity.ts`、
  `identity-v2.ts`、`identity-lifecycle.ts`、`sketch-ir.ts`、
  `rpc/v2-fields.ts`、`history-contract.ts`、`history-schema.ts`、
  `history-preview.ts`、`history-undo-group.ts`、
  `feature-manifest-runtime.ts`、`feature-params-schema.ts`、
  `feature-definition-v1.ts`、`feature.ts`、
  `rpc/LubanFeatureRpcInterface.ts`、
  `generated/feature-manifest.json`
- web 只读源码：`apps/web/src/modules/part-studio/dialogs/FeatureDialog.tsx`、
  `tree/FeatureTree.tsx`、`hooks/useFeatureTree.ts`、
  `internal/rpc-v2-readsurface.ts`、`internal/rpc-v2-write-gate.ts`

### 0.3 方法

1. 逐份阅读四份提案的“只读事实”表、建议 DTO、错误码、版本与兼容矩阵。
2. 以 shared 源码的类型名、字段、错误码字符串、`interfaceVersion`、导出面
   和生成物为事实源逐项对照；对不确定项直接查看定义处，不凭提案转述判断。
3. 对照 AF-0.2/0.3/0.4、Owner 决策队列、R-SKETCH-26、C+ AIRR、S7 ADR、
   S5 AIRR、ADR-MAP-03/06/08/09/21/22 与第一轮审计报告，检查状态与语义。
4. 只做文档级一致性审计；未复跑测试、构建、真栈或发布流程，不宣称任何
   实现、证据、批准或冻结状态。
5. **WP-01/02/03/06 正在按第一轮审计修复；本轮只对其与 WP-04/05/07/08 的
   交叉引用做抽查，不宣布其修复完成，也不把其当前文本当作已冻结契约。**

### 0.4 严重度定义

- **blocking**：提案按现有写法与已实现/已批准的共享契约直接冲突，或核心
  DTO 按现有写法不可冻结/不可落地；冻结前必须修正。
- **important**：实质一致性缺口或语义分叉，需要 CCB/ARB 记录决定或修正；
  不一定是重架构问题，但冻结前应解决。
- **minor**：命名、事实表措辞、编辑性/状态问题；应修正，但不单独阻塞冻结。

---

## 1. 结论摘要

| 严重度 | 数量 | 说明 |
|---|---:|---|
| blocking | 1 | WP-05 form model artifact/entry 与 S7 `FeatureFormModelV2` 未收口，且引用未定义类型、`definitionVersion` 类型冲突，按现有写法不可冻结 |
| important | 8 | S5-04 范围、版本/握手、WP-04 与 C+ AIRR 顺序/生命周期、base pin 三套命名、WP-05 与 WP-03 definition 权威、WP-08 row 投影、checkpoint 设计头、冻结导出集 |
| minor | 7 | 树行 stale reason 矛盾、`max` 事实、类型名、reason 字符串、导出面措辞、冻结准备状态、FeatureDialog 冻结例外 |
| **合计** | **16** | 本报告不构成对任何提案的整体通过或否决 |

**总体判断（只针对一致性）**：

四份提案的总体方向与 D-02 A/D-03 A/D-04 A/D-05 A/D-08 B/D-10 A、
ADR-MAP-08 的已定方向一致，且都正确地没有把 AF-0.2/0.3/0.4 的“方向批准”
写成 AIRR/ADR/CCB 正式签收或实现完成。主要问题不是方向，而是：

1. WP-05 把 S7 的 form model/命令 descriptor 重新扁平化成另一个 artifact
   entry，且引用 S7 中只出现名字、没有定义的 `FeatureFormInputV1`/
   `FeatureFormOutputV1`；
2. WP-04 的 canonical resolver 顺序与 C+ AIRR 的诊断顺序/生命周期步骤
   不一致，且没有说明 web 从哪里读 `IdentityLifecycleRecord`；
3. WP-04/06/07 对 feature 编辑 base pin 给出三套不同命名/形状，且读面
   尚未提供 `FeatureOpBaseHistoryV1` 所需的 base token；
4. WP-08 的 `HistoryRowProjectionV1` 不是 canonical `HistoryRow` 的 1:1
   投影，`CheckpointBindingV1.designHead` 也没有绑定 WP-04/07 所依赖的
   sketch design head pins。

按现有写法，四份提案均不应直接进入冻结；应先解决第 4 节的冻结前置条件。

---

## 2. 逐条发现

### AUD2-01 — WP-05 的 form model artifact/entry 是未收口的第二套 form/command 形状，且引用未定义类型（blocking）

**文件与章节**：`docs/architecture/AF-1-WP05-MANIFEST-FORM-COMMAND-PROPOSAL-2026-12-11.md`
§2.1、§2.2.1、§2.5；对照
`docs/architecture/ADR-P1A-S7-UI-FRAMEWORK-DRAFT-2026-12-10.md` §4.1、§5.1。

**问题**：

1. WP-05 §2.2.1（约 186-219 行）定义
   `FeatureFormModelArtifactV1`/`FeatureFormModelEntryV1`，但 entry 不是
   S7 `FeatureFormModelV2` 的 1:1 投影：它把 `readiness`、`paramsSchemaId`、
   `commandId`、`toolId`、`capabilityKey` 与字段/输入/输出/结构键扁平放在
   一起，同时使用 `formModelDigest`/`formModelHash`，没有 S7
   `FeatureFormModelV2.contractHash`/`manifestHash`（S7 ADR 443-458 行；
   WP-05 200-219 行）。
2. WP-05 声明复用 S7 ADR §5.1 的
   `UiFieldSpecV1`/`FeatureFormInputV1`/`FeatureFormOutputV1`（WP-05 222-223
   行），但 S7 只定义了 `UiFieldSpecV1`；`FeatureFormInputV1`/
   `FeatureFormOutputV1` 在 S7 只以名字出现（S7 453-454 行），在
   `docs/`、`luban-cad/packages/shared/src` 与 `luban-cad/apps/web/src`
   中未找到定义。按现有写法，entry 的 `inputs`/`outputs` 形状不可冻结。
3. `definitionVersion` 在 WP-05 是 `string`（WP-05 204 行），在 S7
   `FeatureFormModelV2` 是 `number`（S7 446 行）；同名字段类型冲突，且
   WP-05 没有说明二者是不同字段还是同一字段的不同编码。
4. entry 的 `commandId`/`toolId`/`capabilityKey` 与 S7
   `FeatureCommandDescriptorV2` 的字段重复（S7 392-409 行）；WP-05 没有
   说明 form entry 与 command descriptor 的嵌套/派生关系，容易被实现为
   第二套命令元数据。
5. 这与 WP-05 自己在 §2.1 的“不新增第二套 form/command DTO”、以及
   §2.2 的“与现有 `feature-manifest.json` 同一种工程模式”不一致。

**依据**：

- `docs/architecture/AF-1-WP05-MANIFEST-FORM-COMMAND-PROPOSAL-2026-12-11.md`
  186-223、§2.5（337-356 行）。
- `docs/architecture/ADR-P1A-S7-UI-FRAMEWORK-DRAFT-2026-12-10.md`
  392-409（命令 descriptor）、443-478（`FeatureFormModelV2`/
  `UiFieldSpecV1`）、446 行（`definitionVersion?: number`）。
- `luban-cad/packages/shared/src/generated/feature-manifest.json`
  （manifest `entries[*].paramVersion`、`formSchema.fields` 现有形状）。
- 工作树检索：`FeatureFormInputV1`/`FeatureFormOutputV1` 仅出现在 S7 ADR
  与 WP-05 文本，shared/web 源码无定义。

**建议修复**：

- 把 `FeatureFormModelEntryV1` 明确为 artifact 包装，例如
  `{ readiness, formModel: FeatureFormModelV2, command: FeatureCommandDescriptorV2, formModelDigest }`；
  或者给出 entry→`FeatureFormModelV2`/`FeatureCommandDescriptorV2` 的逐字段
  1:1 映射，并禁止两套独立形状。
- 在 S7 或 WP-05 中定义 `FeatureFormInputV1`/`FeatureFormOutputV1` 的完整
  字段，或直接引用 WP-03 的端口读 DTO；不得只引用名字。
- 统一 `definitionVersion` 的类型/语义；统一 `formModelDigest`/
  `formModelHash` 与 S7 `contractHash`/`manifestHash` 的层级关系。
- 在冻结集中列出 form artifact 的模块路径、导出类型/常量、版本载体与
  `contract-freeze.json`/`contract-bundle.json` 条目。

---

### AUD2-02 — WP-05 的 S5-04 范围在“anchor-only”与“ports/history DTO”之间自相矛盾（important）

**文件与章节**：`docs/architecture/AF-1-WP05-MANIFEST-FORM-COMMAND-PROPOSAL-2026-12-11.md`
§0.2 #4、§2.3、§3、§5；对照
`docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md` DQ-18 与
`docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md` WP-05。

**问题**：

- WP-05 §2.3（257-286 行）把 S5-04 收敛为“最小 additive 读面”，建议新增
  `getFeatureContractAnchor(iModelKey)`，并明确“端口/历史读面归
  WP-02/WP-03”（280 行）。
- 但 §5 的 DQ-18 验收（463 行）仍写“ARB/CCB 对 S5-04 additive
  ports/history DTO 的范围/版本作出正式决定”，把 ports/history 又放回
  WP-05 验收；freeze prep 的 WP-05 交付物第 1 项也要求
  “S5-04 additive ports/history read DTO 提案”（freeze prep 190-196 行）。
- DQ-18 选项 A（决策队列 682-699 行）建议在既有 Feature RPC 上做
  `paramsVersion`/`paramsDigest`/ports/history 的 additive 字段，而 WP-05
  默认提出一个新的 `getFeatureContractAnchor` 方法。二者不是同一范围决策；
  若走新方法，它就是一个新读面，不是“additive 字段”。
- 结果：WP-05 没有给出 S5-04 的单一范围（anchor-only / additive fields /
  ports-history read DTO / new method），冻结前无法确定要冻结哪些方法/
  字段/版本。

**依据**：

- WP-05 257-286、461-467 行。
- `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md` 682-699 行。
- `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md` 180-202 行。

**建议修复**：

- 由 CCB/ARB 先记录 S5-04 的单一范围：若 anchor-only，则明确 ports/history
  读面全部归 WP-02/WP-03，并从 WP-05 的 DQ-18 验收中删除；若需要
  additive fields，则改用既有 Feature RPC 的方式并列出字段；若新增方法，
  按新方法登记冻结集与兼容矩阵。
- 在 WP-05 内统一 §2.3 与 §5 的表述；不得同时保留两种范围。

---

### AUD2-03 — WP-05/07 的旧/新客户端矩阵与 `isVersionCompatible` 不一致；WP-04/05/07 又无条件写“1.90 只减不增”（important）

**文件与章节**：`docs/architecture/AF-1-WP05-MANIFEST-FORM-COMMAND-PROPOSAL-2026-12-11.md`
§2.3、§3；`docs/architecture/AF-1-WP07-FEATURE-EDIT-FAULT-LIFECYCLE-PROPOSAL-2026-12-11.md`
§4；`docs/architecture/AF-1-WP04-REGIONREF-RESOLVER-CPLUS-PROPOSAL-2026-12-11.md`
§0.2 #8、§2.9、§5。

**问题**：

1. **握手矩阵**：WP-05 §2.3（284-286 行）写“旧客户端忽略新增方法/字段；
   新客户端 + 旧 backend → anchor 缺失时 v2 表单不可用、诚实回退 legacy
   （未迁移类型）”。但 `LubanFeatureRpcInterface` 的握手语义是
   `isVersionCompatible(backend, frontend)`：同 major 且 backend minor ≥
   frontend minor；1.90 backend **不能**服务 1.91 web（RPC 源 353-355 行、
   `interfaceVersion = "1.90.0"` 2824 行）。因此“旧 backend + 新客户端”在
   minor 不足时是握手失败，不是“方法/字段缺失后可回退”的场景。可回退的
   只是 1.91 backend + 1.91 web 但 capability/flag 关闭的同版本三态。
   WP-07 §4.2（381-385 行）写“新客户端对旧 backend 必须 fail-closed 或显式
   回退只读”，比 WP-05 谨慎，但仍未区分“握手失败”和“同版本能力关闭”。
2. **1.90 冻结措辞**：WP-04 77、252、483、636 行，WP-05 411 行，WP-07
   211、370 行仍无条件写“1.90 只减不增”；WP-05 284 行虽写“DQ-01 签收后”，
   但同一文件 411 行又改成无条件。DQ-01 仍是 CCB 待决事项（决策队列
   250-280 行），`INTERFACE-FREEZE-MATRIX.md` 第 29 行明确 1.90.0 为工作树、
   CCB 未签字、未发布、未启用。第一轮审计 AUD-08 已指出该问题；
   WP-03/WP-06 已改为“若 DQ-01 按推荐签收则 1.90 只减不增”，本四份提案
   未全部同步。

**依据**：

- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` 353-355、
  2824 行。
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md` 第 29 行。
- `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md` DQ-01 250-280 行。
- `docs/architecture/AF-1-CONSISTENCY-AUDIT-2026-12-11.md` AUD-08（481-522 行）。
- WP-03 §3.1/§3.2（429-465 行）与 WP-06 §3.1/§3.2（562-581 行）的修订后
  措辞。

**建议修复**：

- 统一改写为：1.91 backend + 1.90 web 兼容；1.91 + 1.91 按 capability/
  flag 三态；1.90 backend + 1.91 web 握手失败、显式提示升级，不存在
  “新方法缺失→回退”；1.91 backend 能力关闭时显式不可用。
- 把“1.90 只减不增”改为“若 DQ-01 按推荐签收，则 1.90.0 内容冻结后只减
  不增；本提案不依赖该签收，所有新增字段/方法按 1.91 提案”，并在四份
  提案内统一。

---

### AUD2-04 — WP-04 的 canonical resolver 与 C+ AIRR 的诊断顺序/生命周期步骤不一致，且 web 没有 lifecycle 读面（important）

**文件与章节**：`docs/architecture/AF-1-WP04-REGIONREF-RESOLVER-CPLUS-PROPOSAL-2026-12-11.md`
§1.1、§2.2、§2.4、§2.10；对照
`docs/architecture/AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md` §3.3、
§5.4。

**问题**：

1. **顺序分叉**：WP-04 §2.2（219-254 行）建议
   `parse/paramsVersion → scope → sketchId → feature-level output 门 →
   regionId → lifecycle/lineage → signature → sketchRevision → designHash`。
   C+ AIRR §3.3（299-328 行）的实际顺序是
   `parse → 读取有效性/output → scope → sketchId → regionId → signature →
   revision/designHash → current`，**没有 lifecycle/lineage 步骤**，且 output
   有效性在 scope/sketchId 之前（C+ 第 2 步）。WP-04 在 236-238 行承认了
   output 门位置的差异，但没有承认 lifecycle 步骤的差异。
2. **原因码不一致**：WP-04 §2.10 B（522-538 行）新增
   `web-sketch-v2-repair/ref-lifecycle-deleted`、`ref-retired-undo`、
   `ref-lineage-ambiguous`、`ref-lineage-incomplete`；C+ AIRR §5.4
   （464-501 行）没有这些码。若按 WP-04 实现 C+，C+ AIRR 的诊断词表/验收
   需要同步；否则两套读侧码表。
3. **lifecycle 读面不存在**：WP-04 §2.4（314-320 行）要求 C+ 按 §2.2 顺序
   逐 ref 分类，但 §2.2 的第 5 步需要 `IdentityLifecycleRecord`。当前
   `identity-lifecycle.ts` 未从 `modeling/index.ts` 导出（`modeling/index.ts`
   仅导出 `history-contract` 等，约 839 行；WP-04 自己也写“identity-lifecycle.ts
   当前未从 modeling index 导出”，265-266 行），也没有 RPC 读面。
   `resolveRegionRef` 还会要求 lifecycle record 存在并检查 state/lineage
   （`identity-lifecycle.ts` 2811-2917 行）；现有区域是否有完整 lifecycle
   记录没有说明。C+ 若按现状实现，无法完成 lifecycle/lineage 分类，或会
   把“无记录”误报为 `ref-lifecycle-deleted`。
4. 结果：WP-04 同时存在“canonical resolver 统一顺序”和“C+ web 读侧按同一
   顺序诊断”的承诺，但 C+ AIRR 没有 lifecycle 步骤，web 也没有 lifecycle
   读面；实现者只能自造第三种顺序/第二个诊断 resolver，违反“单一身份
   权威”。

**依据**：

- WP-04 219-254、314-320、522-538 行。
- C+ AIRR 299-328、464-501 行。
- `luban-cad/packages/shared/src/modeling/identity-lifecycle.ts` 1056-1068
  （`IdentityLifecycleRecord`）、2811-2917（`resolveRegionRef`）。
- `luban-cad/packages/shared/src/modeling/index.ts`（未导出
  `identity-lifecycle`；约 839 行仅导出 `history-contract`）。

**建议修复**：

- 由 ARB/CCB 先裁定单一顺序（output 门、lifecycle、signature、head pins
  的相对位置），并让 WP-04 与 C+ AIRR 引用同一记录；不得各自保留推荐。
- 明确 C+ 第一切片是否包含 lifecycle/lineage：若包含，必须定义
  `IdentityLifecycleRecord` 的 web 读面（导出/读 RPC/缓存）与“无记录”的
  稳定分类；若不包含，则从 C+ 诊断顺序和词表中删除 lifecycle 步骤，并
  说明 fallback 到 `region-missing`/`unsupported` 的规则。
- 更新 C+ AIRR 的 stable reason 词表与验收，加入/排除 WP-04 新增码，并
  明确 web 诊断不是第二个持久 resolver。

---

### AUD2-05 — WP-04 一方面要求树/读面投影稳定 stale reason，另一方面又规定树行只显示通用 faulted（minor）

**文件与章节**：`docs/architecture/AF-1-WP04-REGIONREF-RESOLVER-CPLUS-PROPOSAL-2026-12-11.md`
§2.4、§3（FZ-02 行）；对照
`docs/architecture/AF-1-WP07-FEATURE-EDIT-FAULT-LIFECYCLE-PROPOSAL-2026-12-11.md`
§2.4。

**问题**：

- WP-04 §3 的 FZ-02 行（581 行）写“树行/读面需能投影 faulted + 稳定
  stale reason + 可修复性”。
- 但 WP-04 §2.4（320 行）写“树行只显示通用 faulted；不要求渲染期逐行
  RPC；具体原因只在打开修复入口时诊断”；WP-07 §2.4（247-249 行）也写
  “树行只投影持久状态，详细原因在打开编辑/修复/诊断入口时读取”。
- 两者对“稳定 stale reason / 可修复性”出现在哪一层（树行、读 DTO、还是
  仅修复入口）没有统一。

**依据**：WP-04 320、581 行；WP-07 247-249 行。

**建议修复**：把 FZ-02 行改为“读 DTO 可携带 fault/stale reason/repair
eligibility；树行只显示持久状态/通用 faulted，详细原因在打开入口时读”，
或反过来让树行携带稳定原因并说明读放大策略；不得两层各自承诺。

---

### AUD2-06 — WP-04/07 的 feature base pin 与 WP-06 `baseHistory`/ADR-MAP-09 `SourceToken` 形成三套命名，且读面未提供 base token（important）

**文件与章节**：`docs/architecture/AF-1-WP04-REGIONREF-RESOLVER-CPLUS-PROPOSAL-2026-12-11.md`
§2.9；`docs/architecture/AF-1-WP07-FEATURE-EDIT-FAULT-LIFECYCLE-PROPOSAL-2026-12-11.md`
§2.3、§5；`docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`
§2.1、§2.2。

**问题**：

1. **命名/形状分叉**：
   - WP-06 §2.1/§2.2（105-176 行）把有序历史 base 定为
     `baseHistory: { revision, journalSeq, rowsHash }`（`FeatureOpBaseHistoryV1`），
     并把 ADR-MAP-09 `SourceToken` 保留为 `FeatureOpReceiptV1.baseRevision`
     （348-368 行）。
   - WP-04 §2.9（477-486 行）建议在 `FeatureOpCommandV1` 增加 optional
     `baseSketchRevision?`/`baseDesignHash?`/`baseJournalSeq?`（或等价对象）。
   - WP-07 §2.3（207-214 行）建议增加 optional `expectedBase`，例如
     `baseRevision`/`baseDesignHash`/`baseParamsDigest`；其中 `baseRevision`
     与 ADR-MAP-09 `CommandEnvelope.baseRevision: SourceToken` 同名异义
     （ADR-MAP-09 45-55 行），也不同于 WP-06 的 `baseHistory`。
   - 结果：同一个“特征编辑/修复的陈旧基线”出现三套候选字段/形状，且
     WP-07 的 `baseRevision` 会重新引入第一轮审计 AUD-03 已指出的同名
     异义问题。
2. **错误码分叉**：WP-06 用 `feature-op/stale-base`（216-220 行）；
   WP-04 用 `sketch/base-stale` 或 `feature/base-stale`（481、516 行）；
   WP-07 用裸 `base-stale`（205、290、407 行）。冻结前必须统一命名空间
   与 wire/web 分层。
3. **读 token 缺口**：WP-06 的 `FeatureOpCommandV1.baseHistory` 需要
   `revision`/`journalSeq`/`rowsHash`；WP-04 §2.9 要读 `sketchRevision`/
   `designHash`/`journalSeq`；WP-07 §2.3 要读 `paramsDigest`/`design head/
   revision`。但 WP-02 当前 `HistoryTreeReadResultV1`（WP-02 §2.2，87-101 行）
   没有 `base`/`revision`/`journalSeq`/`rowsHash` 读 token；第一轮审计
   AUD-06（383-436 行）已登记该缺口，WP-02 仍在修复中。若不补齐，客户端
   只能从别的读面猜/拼 base，无法满足 WP-06 的必填 `baseHistory`。

**依据**：

- WP-06 105-176、216-220、348-368 行。
- WP-04 477-486 行；WP-07 207-214、205、290、407 行。
- `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`
  45-55、68-70 行。
- WP-02 §2.2（87-101 行）；第一轮审计 AUD-06。
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
  1499-1504（`updateParams` 无 base pin）、2171-2178
  （`SketchEditRequestV2` 的 sketch base）。

**建议修复**：

- 由 CCB/ARB 一次记录 base 命名/形状：有序历史 base 用 WP-06
  `baseHistory`；命令源 token 用 ADR-MAP-09 `SourceToken`；sketch 内容 base
  用明确的 per-sketch 字段（不得叫 `baseRevision`，除非类型与 SourceToken
  区分命名空间）；feature 行 base 若要加，明确字段名/作用域/版本。
- 统一错误码：wire 层用 `feature-op/stale-base` 或 `sketch/base-stale` 的
  单一记录；`base-stale` 仅作为 web 诊断短名并带命名空间。
- 在 WP-02 读 DTO（或其替代）中提供 `base: {revision, journalSeq,
  rowsHash}` 或等价只读 token；在 WP-02 修复完成前，不把 WP-06
  `baseHistory` 写成可消费契约。

---

### AUD2-07 — WP-05 的单一元数据链假定 S5-03 definition 为 form/port 源，但 WP-03 仍把 definition 权威留作二选一（important）

**文件与章节**：`docs/architecture/AF-1-WP05-MANIFEST-FORM-COMMAND-PROPOSAL-2026-12-11.md`
§2.1、§2.2.1；对照
`docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`
§1.2、§2.0、§5 Q1。

**问题**：

- WP-05 §2.1（131-147 行）把
  `FeatureDefinitionV1`/`OpDefinitionV1` + `FieldSpec`/params schema
  作为唯一元数据链的 definition 投影，并在 form entry 中使用
  `structuralKeys: FeatureDefinitionStructuralKeyV1[]`（212 行）。
- WP-03 §1.2（117-143 行）与 §2.0（277-290 行）明确：definition 权威仍是
  二选一——`FeatureOutputPort`（版本化后继，建议增加 `role`）或 S5-03
  `FeatureDefinitionPortV1`；§5 Q1（557 行）仍待 ARB/CCB。
- 如果 WP-03 选择 `FeatureOutputPort`+role，WP-05 的 form outputs/
  structural keys 需要从该权威映射；WP-05 没有给出映射，也没有引用
  WP-03 的这一开放决策。其 form entry 的 `outputs` 又使用未定义的
  `FeatureFormOutputV1`（见 AUD2-01），无法确定它投影哪一层。

**依据**：

- WP-05 131-147、200-219 行。
- WP-03 63-67、117-143、277-290、557-559 行。
- `luban-cad/packages/shared/src/modeling/feature-definition-v1.ts`
  184-194、221-237 行；`feature.ts` 167-185 行。

**建议修复**：

- 在 WP-05 中显式引用 WP-03 的 definition 权威决定；若选 S5-03，说明
  `FeatureOutputPort` 如何投影；若选 `FeatureOutputPort`+role，说明
  form entry outputs/structural keys 的映射。
- 把 `FeatureFormOutputV1` 与 WP-03 `FeaturePortReadV1`/`HistoryPortV1`
  的关系写成逐字段映射，避免第二套端口读形状。

---

### AUD2-08 — WP-08 的 `HistoryRowProjectionV1` 不是 canonical `HistoryRow` 的 1:1 投影，且缺 suppression/definition/instancePath（important）

**文件与章节**：`docs/architecture/AF-1-WP08-PERSISTENCE-VERSION-SESSION-PROPOSAL-2026-12-11.md`
§2.1、§2.2；对照
`luban-cad/packages/shared/src/modeling/history-contract.ts`、
`docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`
§2.2。

**问题**：

1. WP-08 §2.2（146-159 行）的 `HistoryRowProjectionV1` 字段为
   `rowId/workspaceRef/featureInstanceId/rowKind/historyPosition/status/
   designRef/inputs/outputs/fault?/pending?/rollback?/revision`。
   当前 canonical `HistoryRow`（`history-contract.ts` 367-381 行）字段为
   `rowId/historyPosition/rowKind/status/featureInstanceId?/definition?/
   instancePath?/inputs/outputs/suppression/rollback/fault?/pending?`。
   两者不一致：
   - 投影缺 `definition`、`instancePath`、`suppression`；
   - `rollback` 在 canonical 中是必填对象，投影是 optional；
   - 投影新增 `workspaceRef`、`designRef`、`revision`，这些字段在
     canonical `HistoryRow` 中不存在；
   - `designRef` 使用 `featureId + paramsVersion + paramsDigest`
     （WP-08 154 行），而 canonical `HistoryRowDefinitionRef` 是
     `interfaceId + version`（history-contract 300-303 行）；两种定义引用
     没有映射。
2. WP-08 §2.1（约 69 行）说 HistoryRow 投影承载
   `fault/pending/suppression/rollback`，但 §2.2 代码块没有
   `suppression`，内部的“可确定性重建”不成立：`status=suppressed` 的行
   丢失 suppression cause/cascade，`status=rollback-clipped` 的行丢失
   cursor。
3. WP-08 §2.2 新加的 `revision` 没有定义；它既可能是行级 revision，也可能是
   ordered-history revision。WP-06 `FeatureOpBaseHistoryV1.revision` 是
   history base revision；两者同名/同词，容易被实现为两个不同域。
4. WP-02 的读 DTO 使用 `HistoryTreeRowV1`（包含 `HistoryRow`），WP-08 没有
   说明 `HistoryRowProjectionV1` 与 `HistoryTreeRowV1`/`HistoryRow` 的
   映射；存在第二棵树行形状的风险。
5. WP-08 §1（104 行）写“HistoryRow/ports/refs 仅在 shared internal
   schema（S2-01/02/03/04）”，但 `history-contract.ts` 的
   `HistoryRow`/`OutputRef`/`RowId`/错误码已经由 `modeling/index.ts`
   public 导出（约 839 行）；不准确措辞见 AUD2-14。

**依据**：

- WP-08 63-95、125-169 行。
- `luban-cad/packages/shared/src/modeling/history-contract.ts` 300-303、
  367-381 行。
- WP-02 87-101 行。
- `luban-cad/packages/shared/src/modeling/index.ts` 约 839 行。

**建议修复**：

- 把 `HistoryRowProjectionV1` 定义为 canonical `HistoryRow` 的精确投影
  （或 `HistoryRow` + 明确的持久化元数据），逐字段映射
  `definition`/`instancePath`/`suppression`/`rollback`/`fault`/`pending`；
  明确 `designRef` 与 `HistoryRowDefinitionRef` 的关系。
- 明确 `revision` 的域：若为行级乐观并发 revision，命名避免与
  `FeatureOpBaseHistoryV1.revision` 冲突；若为 history revision，直接引用
  同一类型/字段。
- 说明 `HistoryRowProjectionV1` 与 WP-02 `HistoryTreeRowV1`/`HistoryRow`
  的生成/回读关系，禁止两套独立行事实。

---

### AUD2-09 — WP-08 的 `CheckpointBindingV1.designHead` 没有绑定 WP-04/07 依赖的 sketch design head pins（important）

**文件与章节**：`docs/architecture/AF-1-WP08-PERSISTENCE-VERSION-SESSION-PROPOSAL-2026-12-11.md`
§2.3；对照
`docs/architecture/AF-1-WP04-REGIONREF-RESOLVER-CPLUS-PROPOSAL-2026-12-11.md`
§2.3、`docs/architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md`。

**问题**：

- WP-08 §2.3（181-193 行）的 `CheckpointBindingV1` 使用
  `designHead: { paramsVersion, paramsDigest }`、
  `historyProjection: { rowsHash, portsHash, refsHash }`、
  `journalHighWater: { journalSeq, epoch }`、`schemaVersions`。
- WP-04 §2.3（268-302 行）把 `sketchRevision`/`designHash` 作为 feature
  消费的设计头硬 pin；ADR-MAP-22（68-82 行）也把
  `sketchRevision`/`designHash`/`solvedHash`/`outputHash` 作为 output
  record 的有效性 pin。
- WP-08 没有说明 `paramsDigest` 是否覆盖 sketch design，也没有在
  checkpoint binding 中记录 `sketchRevision`/`designHash`/`solvedHash`/
  `outputHash` 的摘要。若 `paramsDigest` 只是 feature params 的摘要，
  则 checkpoint 可以在被引用草图 design head 已变的情况下仍通过绑定
  验证，无法证明 feature 消费的 RegionRef pins 与 checkpoint 一致。
- `designHead` 是单数对象，但有多个 feature/sketch 设计头；其作用域
  （文档级/工作区级/单 feature）没有定义。

**依据**：WP-08 173-193 行；WP-04 268-302 行；ADR-MAP-22 68-82 行；
WP-03 68-83 行。

**建议修复**：

- 在 `CheckpointBindingV1` 中加入 `sketchDesignPins`（或等价的
  `sketchRevision`/`designHash`/`solvedHash`/`outputHash` 摘要），或明确
  `paramsDigest` 的覆盖范围包含 sketch design 并给出可验证证明。
- 定义 `designHead` 的作用域与多 feature 处理方式；在回读验证中同时
  校验 sketch design pins 与 `historyProjection.refsHash`。

---

### AUD2-10 — 四份提案均未给出精确冻结导出集/类型清单（important）

**文件与章节**：WP-04 §2.2、§4、§5；WP-05 §2.2、§2.3、§5；WP-07
§2.2、§2.4、§5；WP-08 §2.2、§2.3、§5。

**问题**：

- WP-04 建议 canonical resolver 入口（名字/位置 TBD，256-266 行），但
  没有列出若进入 shared 时要冻结的类型/常量/模块路径/版本载体；Q1/Q3/Q7
  仍把名字和归属留给 ARB/CCB。
- WP-05 列出了 `FeatureFormModelArtifactV1`/`FeatureFormModelEntryV1`/
  `FeatureContractAnchorV1` 等名字，但没有给出模块路径、导出类型/常量、
  parser/reader、版本载体、`contract-freeze.json`/`contract-bundle.json`
  条目；而且 entry 形状本身未收口（AUD2-01）。
- WP-07 的 typed fault 读面、fault cause 词表、base pin 读面都依赖
  WP-02/WP-06，但没有列出本 WP 要冻结的 shared 类型/字段/错误码清单。
- WP-08 明确“HistoryRowProjectionV1/CheckpointBindingV1 是 proposal，
  not schema”，把 BIS 形状交给 ADR；但没有给出 shared 读面/持久化
  schema 的最小冻结集与版本。
- 对照 WP-06 §3.3（583-614 行）和 WP-03 §3.4（467-516 行）已经给出的
  “类型/状态/版本载体/冻结条目”表格，本四份提案缺同类清单。冻结时无法
  机械登记，容易把内部类型误导出或把未定义类型写入 wire。

**依据**：上述章节；WP-06 583-614 行；WP-03 467-516 行；
`docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md` 3 节硬规则
（296-302 行）。

**建议修复**：

- 每份提案增加“冻结导出集”小节：模块路径、type/const、是否导出 parser/
  reader、版本载体、`INTERFACE-FREEZE-MATRIX.md`/`contract-freeze.json`/
  `contract-bundle.json` 条目、shared→backend→web 配对与旧/新矩阵。
- 对只读 proposal（未进入 shared 的 BIS/私有实现）明确标注“不在本冻结集”。

---

### AUD2-11 — WP-05 的 formSchema 事实表写有 `max`，生成物实际没有该字段（minor）

**文件与章节**：`docs/architecture/AF-1-WP05-MANIFEST-FORM-COMMAND-PROPOSAL-2026-12-11.md`
§1.1。

**问题**：WP-05 §1.1（92 行）写“formSchema 仅基础字段：……仅
`labelKey/unit/default/min/max/group`”。只读检查
`luban-cad/packages/shared/src/generated/feature-manifest.json` 的全部 202
个 `formSchema.fields`，实际出现的键为 `name/kind/labelKey/group/unit/
default/min`，没有 `max`；当前生成物也没有任何字段使用 `max`。S5-02
validator 支持 `maximum`，但 manifest 生成物当前未产出该字段。

**依据**：`luban-cad/packages/shared/src/generated/feature-manifest.json`；
`luban-cad/packages/shared/src/modeling/feature-params-schema.ts` 74-90 行。

**建议修复**：改为“当前字段键为 name/kind/labelKey/group/unit/default/min；
生成器可支持 `maximum` 但当前 manifest 无 `max` 字段”，不要把 `max` 写成
既有事实。

---

### AUD2-12 — WP-07 两处引用不存在的 `SketchEditV2BasePins` 类型（minor）

**文件与章节**：`docs/architecture/AF-1-WP07-FEATURE-EDIT-FAULT-LIFECYCLE-PROPOSAL-2026-12-11.md`
§1.3、§8。

**问题**：WP-07 129、494 行把草图编辑 base pin 写成
`SketchEditV2BasePins`；shared 中不存在该类型。实际类型是
`SketchEditRequestV2`，字段为 `baseRevision`/`baseDesignHash`/
`baseJournalSeq`（`LubanFeatureRpcInterface.ts` 2171-2178 行）；校验函数
是 `checkSketchEditBasePinsV2`（`rpc/v2-fields.ts` 3084 行）。

**依据**：上述源码位置。

**建议修复**：改为精确类型/函数名，或直接引用
`SketchEditRequestV2` 的三个字段。

---

### AUD2-13 — WP-04 的 reason 字符串与 lifecycle 实际值不一致（minor）

**文件与章节**：`docs/architecture/AF-1-WP04-REGIONREF-RESOLVER-CPLUS-PROPOSAL-2026-12-11.md`
§2.10 A。

**问题**：WP-04 509 行写 `sketch/stale-revision`（reason `sketch-revision`）。
`identity-lifecycle.ts` 的对应 reason 实际是 `sketch-revision-mismatch`
（2884-2894 行）；`matchSketchOutputRegionRef` 的 `sketch/stale-revision`
诊断没有 reason 字段（`sketch-ir.ts` 9162-9172 行）。另外 §2.2 表中的
`ref-region-missing`/`ref-ambiguous` 等是 web 诊断短名，不是 shared wire
码；建议在表中明确命名空间。

**依据**：上述源码位置。

**建议修复**：改为精确 reason 字符串，或在“建议码”列区分
`sketch/*`、`web-sketch-v2-repair/*`、私有原因三层。

---

### AUD2-14 — WP-08“HistoryRow/ports/refs 仅在 internal schema”表述过宽（minor）

**文件与章节**：`docs/architecture/AF-1-WP08-PERSISTENCE-VERSION-SESSION-PROPOSAL-2026-12-11.md`
§1。

**问题**：WP-08 104 行写“HistoryRow/ports/refs 仅在 shared internal schema
（S2-01/02/03/04）”。实际上 `history-contract.ts` 的 `HistoryRow`/
`OutputRef`/`RowId`/`OutputRevision`/错误码已经由
`luban-cad/packages/shared/src/modeling/index.ts` public 导出（约 839 行
`export * from "./history-contract.js";`）；不导出的是
`history-schema.ts`/`history-ports.ts`/`history-preview.ts`/
`history-undo-group.ts`/`history-state.ts` 等 S2 schema/read 模块。该
表述会把已公开的 canonical 契约误称为纯 internal。

**依据**：`modeling/index.ts` 约 839 行；`history-contract.ts` 367-381 行。

**建议修复**：区分“canonical `history-contract` 已 public”和“S2-01/02/
03/04 schema 模块 internal”，不要合并表述。

---

### AUD2-15 — AF-1 冻结准备清单仍写 WP-04/05/07/08“尚未起草”，与四份提案存在状态不一致（minor）

**文件与章节**：`docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md`
2026-12-11 进展块（约 18-20 行）。

**问题**：freeze prep 写“WP-01、WP-02、WP-03、WP-06 的首份契约提案已起草；
WP-04/05/07/08 尚未起草”，但本审计对象四份 WP-04/05/07/08 提案均已在
`docs/architecture/` 存在并自述为 freeze prep 的具体提案。冻结准备状态/
索引没有同步，容易让 CCB 误以为这四份尚未进入评审。

**依据**：`AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md` 约 18-20 行；四份
提案的文件顶部状态块。

**建议修复**：更新 freeze prep 的进展块/链接（由文档 owner 在独立变更中
完成；本审计不修改该文件）。

---

### AUD2-16 — WP-05 的 FeatureDialog“只修 bug”冻结与 C+ 的 FeatureDialog 窄修复模式缺少例外（minor）

**文件与章节**：`docs/architecture/AF-1-WP05-MANIFEST-FORM-COMMAND-PROPOSAL-2026-12-11.md`
§2.7；对照
`docs/architecture/AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md`
§3.2.2、WP-04 §4 Q12。

**问题**：WP-05 §2.7（380-395 行）规定 `FeatureDialog` + 8 个专用对话框
“只修 bug，不新增字段/默认/条件/禁用/校验/载荷逻辑”，并把新增内容限定
为 registry/manifest。C+ AIRR §3.2.2（212-242 行）建议在既有
`FeatureDialog` 上新增 `repair` 变体（新增模式、stored refs 表、修复动作），
WP-04 Q12 也把“FeatureDialog 窄修复模式 vs 专用修复对话框”列为待决。
若 CCB 选择 FeatureDialog 窄修复模式，WP-05 的冻结清单需要明确的 C+
例外，否则两个契约直接冲突。

**依据**：WP-05 380-395 行；C+ AIRR 212-242 行；WP-04 612 行。

**建议修复**：在 WP-05 的 legacy 冻结清单中明确：C+ 修复模式是唯一允许的
FeatureDialog 例外（若 CCB 选择该路径），并限定其只能改 ref 槽位、结构键
只读、零写/一次 undo；否则 C+ 必须使用独立对话框。

---

## 3. 六个审计重点的逐项检查结论

### 3.1 重点 1：与现有 shared 类型/字段名/错误码/版本/导出面

**有发现**：AUD2-01、AUD2-11、AUD2-12、AUD2-13、AUD2-14。

**检查过且未发现问题的项**：

- **WP-04 对 `RegionRefV2`/`IdentityLifecycleRecord` 的事实**：`RegionRefV2`
  的 `kind/refVersion/scope/sketchId/regionId/optional signature/
  sketchRevision/designHash/paramsVersion` 与 `identity-v2.ts` 774-783 行
  一致；feature 写入要求 `paramsVersion:2` + signature + sketchRevision +
  designHash 与 `v2-fields.ts` 958-1006 行一致；`IdentityLifecycleRecord`
  确实没有 `designHash` 字段（`identity-lifecycle.ts` 1056-1068 行）。
- **WP-04 对两个 matcher 顺序的事实**：`matchSketchOutputRegionRef`
  revision-first、无 lifecycle、不检查 designHash（`sketch-ir.ts`
  9122-9197 行）；`resolveRegionRef` ID-first、signature→revision→
  paramsVersion→state/lineage、不检查 designHash（`identity-lifecycle.ts`
  2811-2917 行）。除 AUD2-13 的 reason 字符串外，描述准确。
- **WP-07 对 fault/5 态/FeatureTree 的事实**：`HISTORY_ROW_STATUSES` 五态、
  优先级 `rollback-clipped > suppressed > faulted > pending > active`
  （`history-contract.ts` 167-175、1563-1577 行）；
  `HistoryRowFaultState` 含 `code/cause/failedRevision/diagnostics/
  lastHealthyOutputRevision/releaseBlocked:true`（346-354 行）；
  `HistoryFaultCause` 为 `reference/evaluation/writeback/upstream-blocked`
  （195-199 行）；`legacyStatusOf` 为 suppressed→suppressed、status!==0→
  faulted、否则 active（`history-schema.ts` 949-953 行）；
  `FeatureTreeEntry.status: number`、`FeatureDialog` 的 8 类
  `EDITABLE_EDIT_FEATURE_TYPES`、`structuralLocked`/`editReadOnly`/
  `v2OutputBlocksSketchSubmit`/`paramsV2`/`storedV2LoftRefsPresent`/
  `storedV2SweepRefsPresent`、`useFeatureTree` 的 `status !== 0` 均与源码
  一致（对应源码位置见 WP-07 §1.1/§1.2）；`FeatureTree` rollback 仍是
  `aria-hidden` 装饰条（`FeatureTree.tsx` 1345 行）。除 AUD2-12 的类型名
  外，未发现事实错误。
- **WP-08 对 X-33/X-34/R-DATA 的事实**：X-33 为
  `DocumentIdentity.jsonProperties` 的 `outputRevision` interim、只有隐式
  main 端口（`EXCEPTIONS.md` 44 行）；X-34 为服务端 ledger 的 durable
  high-water（45 行）；R-DATA-02/03/04 为 `BLOCKED-DECISION`，R-DATA-05/
  06/07 为 `BLOCKED-EVIDENCE`，R-DATA-08 为 `BLOCKED-CCB`
  （`PHASE-1-REMAINING-BACKLOG-2026-12-10.md` 205-211 行）。未发现事实错误；
  唯一问题是 AUD2-14 的 internal/public 措辞。
- **WP-05 对 manifest/paramVersion 的事实**：`feature-manifest.json` 的
  `entries` 为 21 条、`paramVersion` 全为 0、`paramsSchema.$id` 为
  `urn:lubancad:feature:<type>:params:v0`、`manifestVersion` 0.1.0、
  `manifestSchemaVersion` 0、`migrations` 空、`sketchManifest.status`
  为 `not-frozen`、`_generated.manifestHash` 为 `sha256:4c9415d0…`；
  `formSchema.fields` 共 202 个（66 string/68 boolean/68 number；59 个带
  `unit`、4 个带 `default`）；`FeatureFormFieldKind` 仅
  `number/json/boolean/edgeRefs/faceRefs/readonlyText`，`FeatureFormField`
  仅 `name/label/kind/readOnly?`；`FeatureDialog.tsx` 实为 9,231 行；
  `getFeatureFormModel` 在 1.90.0 RPC 存在且 web 源码无消费。
  除 AUD2-11 的 `max` 外，未发现事实错误。

### 3.2 重点 2：提案之间的语义分叉

**有发现**：

- WP-04 resolver 与 C+ AIRR：AUD2-04；与 WP-02 read DTO：AUD2-05/AUD2-06。
- WP-05 form model/commandId 与 WP-03 definition 权威：AUD2-07；与
  WP-06 preview/plan：AUD2-01/AUD2-02（planDigest 本身留给 WP-06/CCB，
  WP-05 未另立 plan digest，这一点是一致的）。
- WP-07 fault/edit 与 WP-04/06：AUD2-04/AUD2-06；与 WP-02 typed 读面：
  WP-07 的故障状态词表使用 canonical `HistoryRow`，方向一致，但 WP-02
  当前读 DTO 仍在修复（未宣布完成）。
- WP-08 persistence/checkpoint 与 WP-06：AUD2-08/AUD2-09；journal
  high-water 与 receipt journalSeq 方向一致，未发现第二版本/undo 权威。
- WP-01/02/03/06：本轮只做交叉引用抽查；WP-03/WP-06 已出现审计响应
  修订，WP-01/WP-02 仍在修复。本文不把其当前文本当已冻结契约。

### 3.3 重点 3：第二套执行/树/ports/undo/表单/fault/身份权威；D-02/D-03/D-04/D-05/D-08/D-10/ADR-MAP-08/09

**有发现**：

- WP-05 form artifact/entry 的第二套 form/command 风险：AUD2-01。
- WP-04 临时 web 诊断 resolver 与 canonical resolver 的并存风险：AUD2-04。
- WP-04/07 base pin 三套形状：AUD2-06。
- WP-08 row 投影与 WP-02 读 DTO 的第二行形状风险：AUD2-08。

**检查过且未发现直接冲突的项**：

- 四份提案都明确单一 ordered-history evaluator、EDE 仅存储/通知、DAG
  只做依赖/dirty/失效；与 D-02 A/D-03 A 一致。
- 四份提案都明确 `historyPosition` 是语义执行序、`orderKey`/数组下标/
  `treeIndex` 不是身份；与 D-05 A 一致。
- WP-04 明确 ID-first、四态 fail-closed、禁止 area/index/nearest 回退；
  与 D-04 A、ADR-MAP-03/06 一致。
- WP-08 明确 BIS/params 为事实、HistoryRow/ports/refs 为持久投影、
  几何/cache 为派生；与 D-10 A 一致。
- 四份提案都禁止第二套 undo/命令状态机，native txn 只是物理通道；与
  ADR-MAP-08/ADR-MAP-09 D-07 A 方向一致。ADR-MAP-09 的 `baseRevision:
  SourceToken` 与 WP-07 候选 `baseRevision` 的同名异义风险见 AUD2-06。
- 四份提案都没有提出第二棵执行树、第二套 undo 权威或第二套执行器；
  WP-08 的 `CheckpointBindingV1` 是版本绑定记录，不是第二版本权威。

### 3.4 重点 4：是否把“Owner 已批准 FZ 方向”误写成 AIRR/ADR/CCB 已批准或已实现

**无发现**。

检查过：

- WP-04 顶部与 §0.3（79-97 行）明确 AF-0.2 只是 Owner 对 FZ-04/FZ-07 的
  方向记录，不是 DQ-33 正式决定、不是 C+ AIRR 批准、不是 CCB/ARB 签收；
  C+ AIRR 仍 Draft/Pending。
- WP-05 顶部与 §0.3（115-117 行）明确 AF-0.3 只批准 FZ-05 方向；S7 ADR
  仍 Draft、S5-04 未冻结、DQ-18/19 Pending、S7-CCB-01..09 未签。
- WP-07 顶部与 §0.2 #6/§0.3/§1.5 明确 AF-0.2 仅方向；C+ AIRR、S2-04、
  DQ-33 未批准；v2 edit/fault UI 未实现。
- WP-08 顶部与 §0.2/§1 明确 AF-0.4 仅方向；DQ-20/21、R-DATA-02/03/04、
  C4/C5、AIRR/ADR 均未因此批准；checkpoint/version/多用户未实现。
- 四份提案都把 Gate/W0/能力账本状态写在顶部或“不宣称”，没有把
  Draft/Pending 写成已签。

### 3.5 重点 5：1.90 只减不增/1.91 additive/旧新客户端握手/读路径零写/迁移回滚边界

**有发现**：AUD2-03（版本/握手）；AUD2-04/AUD2-06（C+ 读面 token）。

**检查过且未发现问题的项**：

- WP-04 §2.4/§2.6（312-320、385-403 行）明确诊断零设计/几何/params/
  journal/undo 写，失败/取消零写，一次 `updateParams` 一次 undo；方向
  正确（实现顺序问题见 AUD2-04）。
- WP-05 §2.3（274-280 行）明确 anchor 读路径零分配/零写/零 rebuild；
  `getFeatureFormModel` legacy 不扩展；21/21 `paramVersion:0` 不产品化。
- WP-07 §2.2/§2.6（176-192、273-292 行）明确失败/取消零写、一次
  `updateParams` 一组 undo、修复 undo 恢复旧 refs/faulted、冷开复现
  faulted、last-healthy 不 backfill。
- WP-08 §2.6/§2.7（237-272 行）明确只读盘点/迁移 HITL/备份/回滚、
  X-30 recreate-only、X-32 仅维护 CLI/staged、双读窗口、读路径零
  rebuild/零写、冷开确定。方向与根 CLAUDE.md、09 §4/§5.3 一致。
- 迁移/回滚边界未发现新的直接冲突；WP-05 `paramVersion:0 → 1` 的迁移
  语义仍待 CCB（WP-05 §2.4.2 自己已登记），不是被审计出的新增矛盾。

### 3.6 重点 6：命名/版本/错误码/字段是否自相矛盾或不可落地；是否缺少精确冻结导出集

**有发现**：AUD2-01（form entry 不可落地）、AUD2-02（S5-04 范围）、
AUD2-06（base 命名/错误码）、AUD2-10（冻结导出集）、AUD2-12（类型名）、
AUD2-13（reason 字符串）。

**检查过且未发现问题的项**：

- WP-04 的 `RegionRefV2` 全 pin 语义、`FEATURE_REGION_REFS_MAX_V2=256`、
  loft `sectionRefs` 跨草图但每项全 pin、sweep `profileRegionRefs` 恰 1
  项、ID-only refs 不修，均与 `v2-fields.ts`/`R-SKETCH-26` 一致。
- WP-07 的 `FeatureTreeEntry.status` 数字 legacy、`HistoryRow` 五态/
  fault 字段、`history-state/*` 仅状态计划/校验、`history/source-not-active`
  整体拒收，均与 shared 源码一致（详见 3.1）。
- WP-08 的 X-33/X-34/R-DATA 事实正确；`outputRevision` 是 revision pin、
  不是身份/内容哈希的表述与 WP-03/ADR-MAP-22 方向一致。
- 四份提案都明确“不实现/不接 RPC/不启用”，没有伪造实现或测试计数。

### 3.7 无发现项（逐项说明检查过什么）

- **WP-04 `RegionRefV2`/`IdentityLifecycleRecord` 事实**：无发现（除
  AUD2-13 的 reason 字符串）；检查了 `identity-v2.ts` 774-783、
  `v2-fields.ts` 958-1006/1022-1106、`identity-lifecycle.ts` 1056-1068/
  2811-2917、`sketch-ir.ts` 7986-8028/9122-9197。
- **WP-07 fault/5 态/FeatureTree 事实**：无发现（除 AUD2-12 类型名）；
  检查了 `history-contract.ts` 167-175/195-199/346-354/367-381/1563-1577、
  `history-schema.ts` 949-953、`LubanFeatureRpcInterface.ts` 1539-1570、
  `FeatureDialog.tsx` 692-694/949-950/1823-1826/3437、`useFeatureTree.ts`
  103、`FeatureTree.tsx` 1345。
- **WP-08 X-33/X-34/R-DATA 事实**：无发现；检查了 `EXCEPTIONS.md` 24/
  41/43/44/45 行与 `PHASE-1-REMAINING-BACKLOG-2026-12-10.md` 205-211 行。
- **WP-05 manifest/paramVersion/FeatureDialog 事实**：除 AUD2-11 的 `max`
  外无发现；检查了 `feature-manifest.json` 的 entries/`_generated`/
  formSchema 字段与 `LubanFeatureRpcInterface.ts` 1637-1641、
  `FeatureDialog.tsx` 692-694/9231 行。
- **重点 4（方向批准 vs 正式批准）**：无发现；检查了四份提案的状态块、
  AF-0.2/0.3/0.4 与 DQ-33/C+ AIRR/S2-04/S7/S5-04/DQ-18/19/DQ-20/21 状态。
- **读路径零写/迁移回滚边界**：未发现新的直接冲突；检查了 WP-04 §2.4/
  §2.6、WP-05 §2.3、WP-07 §2.2/§2.6、WP-08 §2.6/§2.7。版本/握手问题见
  AUD2-03。

---

## 4. 建议的冻结前置条件（需要 CCB/ARB/Owner 先解决）

按“先决”排序；在对应记录完成前，不建议对 WP-04/05/07/08 作冻结签收，
也不建议把任何字段写入 1.91 的 freeze/bundle。

1. **WP-05 单一 form model/命令投影（AUD2-01）**：CCB/ARB 决定
   `FeatureFormModelV2` 与 `FeatureFormModelEntryV1` 的嵌套/映射；定义
   `FeatureFormInputV1`/`FeatureFormOutputV1` 或改引 WP-03；统一
   `definitionVersion` 类型、`formModelDigest`/`formModelHash` 与 S7
   `contractHash`/`manifestHash`。
2. **S5-04 范围（AUD2-02）**：CCB 在 anchor-only、既有 Feature RPC
   additive fields、ports/history read DTO、新方法之间作单一决定；更新
   WP-05 §5 与 freeze prep 的 WP-05 交付物。
3. **版本/握手/1.90 冻结（AUD2-03）**：DQ-01/CCB 明确 1.90 签收时点；
   四份提案统一“若 DQ-01 签收则 1.90 只减不增”；按
   `isVersionCompatible` 重写旧/新客户端矩阵，禁止把“旧 backend + 新
   client”写成方法缺失回退。
4. **WP-04/C+ 单一 resolver 顺序与 lifecycle 读面（AUD2-04/AUD2-05）**：
   ARB/CCB 记录 output 门、lifecycle、signature、head pins 的单一顺序；
   明确 C+ 第一切片是否含 lifecycle；若含，定义 web 可读的 lifecycle
   读面/导出/无记录分类；更新 C+ AIRR 词表与验收；确认树行/读 DTO 的
   stale reason/repair eligibility 只出现在约定层。
5. **base pin 单一信封与读 token（AUD2-06）**：CCB/ARB 统一
   `baseHistory`、`SourceToken`、per-sketch base、feature base 的命名/
   形状/错误码；完成 WP-02 的 base token 修复（第一轮 AUD-06）前，不得
   把 WP-06 `baseHistory` 写成可消费契约。
6. **definition/ports 权威（AUD2-07）**：WP-03 §5 Q1 先决定
   `FeatureOutputPort`+role 还是 S5-03 `FeatureDefinitionPortV1`；WP-05 的
   form outputs 必须映射该决定，不能同时保留未定义 `FeatureFormOutputV1`。
7. **WP-08 row 投影/checkpoint 设计头（AUD2-08/AUD2-09）**：把
   `HistoryRowProjectionV1` 定义成 `HistoryRow` 的精确投影（含
   suppression/definition/instancePath/rollback 细节），并与 WP-02
   `HistoryTreeRowV1` 映射；在 `CheckpointBindingV1` 中加入 sketch design
   pins（`sketchRevision`/`designHash`/`solvedHash`/`outputHash`）或证明
   `paramsDigest` 覆盖它们；定义 `designHead` 作用域与 `revision` 域。
8. **精确冻结导出集（AUD2-10）**：四份提案各自列出模块路径、type/const、
   parser/reader、版本载体、`INTERFACE-FREEZE-MATRIX.md`/
   `contract-freeze.json`/`contract-bundle.json` 条目、旧/新矩阵；参照
   WP-06 §3.3、WP-03 §3.4 的格式。
9. **文档级小修（AUD2-11..AUD2-16）**：修正 WP-05 `max` 事实、WP-07
   `SketchEditV2BasePins`、WP-04 reason 字符串、WP-08 internal/public
   措辞、freeze prep 进展块、WP-05 FeatureDialog C+ 例外；再交 CCB/ARB
   复核。

---

## 5. 未审计项/边界

- **WP-01/02/03/06 未在本轮重新审计**：它们正在按第一轮审计
  `docs/architecture/AF-1-CONSISTENCY-AUDIT-2026-12-11.md` 修复。本轮只
  对其与 WP-04/05/07/08 的交叉引用做抽查，不宣布其修复完成，也不把其
  当前文本当作已冻结契约。WP-02 当前文本仍可见第一轮 AUD-01/AUD-07/
  AUD-08 的若干表述（例如 §3.1 的 stableId 描述、§4.1 的近似错误码、§6
  的“1.90 已处于只减不增方向”），本报告不将其作为本轮新发现，也不代表
  它们已修复。
- **私有 `modeling-server` 实现、native geometry、TrueForm/ACIS/ShengMo
  运行时**未审计；只读 public shared 类型/字段/错误码。公共仓不验证私有
  实现细节。
- **真栈 e2e、UI 运行时、undo 实际行为、性能、发布产物**未审计；本报告
  没有运行测试/构建/真栈/发布命令，不提供测试计数或证据。
- **AF-0/AF-1 文档的实质评审**（AF-0.2/0.3/0.4、freeze packet、freeze
  prep、C+ AIRR、S7 ADR、S5 AIRR 的全文）未逐条重审；只核对其状态、
  引用与关键字段。
- **`feature-manifest.json` 的字段计数/键集合**只做只读抽查，用于
  AUD2-11 的事实核对；不代表测试基线/证据。
- **`FeatureFormInputV1`/`FeatureFormOutputV1` 的定义检索**覆盖了
  `docs/`、`luban-cad/packages/shared/src` 与
  `luban-cad/apps/web/src`；若仓库外或未来文档另有定义，本报告未发现。
- **ADR-MAP-03/06/08/09/21/22 的最终签收**未审计；只核对状态和字段方向。

---

## 6. 不宣称

- 本文件不是接口冻结、不是 RPC/schema 变更、不是 AIRR/ADR 批准、不是
  CCB/ARB 签收、不是实现授权、不是证据。
- 不宣称本报告的任何发现已被修复；审计没有修改四份提案或任何其他文件。
- 不宣称四份提案被整体通过或整体否决；本报告只列一致性意见。
- 不宣称 DQ-01/02/03/06/13/16/18/19/20/21/33 已作出决定；不宣称
  AF-0.2/0.3/0.4 的方向记录等于 AIRR/ADR/CCB 正式批准。
- 不宣称 WP-01/02/03/06 的修复完成；不宣称 S2/S5/S7、C2/C3/C4/C5 完成；
  v1 仍是产品默认写路径。
- 不宣称任何测试计数、真栈结果、证据 accepted、Onshape 1:1、发布产物或
  私有/native 状态。
- 不宣称 Gate/Stage/release/能力账本变化：**G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、
  accepted=0；能力账本 full=0。**
