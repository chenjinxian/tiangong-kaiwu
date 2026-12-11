# AF-1 WP-08 — 持久化 / 版本 / 会话边界契约提案（Persistence / Version / Session Boundary）

> **状态：Proposed / Pending。本文件不是接口冻结、不是 ADR/AIRR 批准、不是
> RPC/schema 变更、不是迁移执行、不是实现授权、不是证据、不是
> Gate/Stage/release 变化。**
>
> 本文件是
> `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md` WP-08 的具体
> 提案；所有名字/形状/版本均为建议，最终由 ARB/CCB/Owner 决定。
>
> 本文件已按
> `docs/architecture/AF-1-CONSISTENCY-AUDIT-WP04-08-2026-12-11.md` 的
> **AUD2-08 / AUD2-09 / AUD2-10 / AUD2-14** 意见做**文档级修订**；修订
> 不等于批准、冻结或阻塞解除，相关判定仍归 CCB/ARB。逐条状态见 §8。
>
> **方向批准与正式批准的区别（重要）**：Owner 已在
> `docs/architecture/AF-0.4-OWNER-DECISION-RECORD-2026-12-11.md` 记录 FZ-08
> **架构方向**按推荐解 A 批准（2026-12-11）。该记录只是方向批准，**不是**
> DQ-20/DQ-21 的决定，**不是** R-DATA-02/03/04 的批准或证据，**不是**
> C4/C5 的批准/启动/完成，**不是** 任何 AIRR/ADR/CCB 签收，也不授权
> checkpoint/version/多用户/迁移实现。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**
>
> 日期：2026-12-11
> 依据：
> - `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`
> - `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md`
> - `docs/architecture/AF-0.4-OWNER-DECISION-RECORD-2026-12-11.md`
> - `docs/architecture/AF-1-CONSISTENCY-AUDIT-WP04-08-2026-12-11.md`（AUD2-08/09/10/14）
> - `docs/architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`（D-02 A / D-03 A / D-10 A）
> - `docs/architecture/ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md`
> - `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`
> - `docs/architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md`
> - `docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`
> - `docs/architecture/AF-1-WP04-REGIONREF-RESOLVER-CPLUS-PROPOSAL-2026-12-11.md`
> - `docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`
> - `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-20、DQ-21）
> - `docs/architecture/PHASE-1-REMAINING-BACKLOG-2026-12-10.md`（R-DATA）
> - `docs/architecture/C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md`
> - `docs/architecture/C5-V1-RETIREMENT-READINESS-2026-12-10.md`
> - `docs/architecture/EXCEPTIONS.md`（X-15、X-30、X-32、X-33、X-34）
> - `docs/research/lubancad-architecture-assessment/09-INDUSTRIAL-TARGET-ARCHITECTURE.md`
>   §4（数据/版本/迁移/备份）、§5.3（会话隔离）
> - 根 `CLAUDE.md`（BIS/params 事实源、读 API 不 rebuild/写、单写者租约）
>
> 公共仓边界：只使用公开、脱敏事实；不包含私有源码、私有绝对路径、密钥、
> native 构建证据或客户数据。

---

## 0. 目标与结论摘要

### 0.1 目标

把 FZ-08 的“数据 / 版本 / 会话边界”写成可评审的文档级契约提案，明确：

1. 什么是**事实**（BIS/iModel + `params`）、什么是**持久投影/身份**
   （HistoryRow/ports/refs）、什么是**派生**（几何/cache）；
2. checkpoint/version/Named Version 与 history rows/ports/journal high-water
   的绑定与回读验证；
3. 不可变 changeset 父链/校验和与 push/autosave 的事务边界；
4. 单写者先行的会话边界，以及多用户/多 session 前必须完成的
   per-session IPC/briefcase/Editor/undo 与 server-authoritative 所有权；
5. 迁移/回滚/双读窗口/X-30 政策与备份/HITL/失败零写；
6. 读 API 零 rebuild/零写；EDE 仅存储/通知；journal 单一命令/审计权威；
   native tx 只是物理通道；
7. DQ-20/DQ-21、R-DATA-02/03/04 的评审材料与 AF-1 文档级验收条件。

### 0.2 建议结论（未批准）

1. **三层分离**：BIS/iModel 提供文档/版本/ACL/元素身份事实；feature/sketch
   `params` 是设计事实；HistoryRow/ports/refs 是**持久投影/身份**；
   几何/BRep/cache/tessellation 是**派生**。同一语义不得双持久化
   （例如同一草图既存 `params` 又存 native geometry stream）。
2. **HistoryRow 持久投影只承载身份/顺序/状态/引用**：canonical 行字段为
   `rowId/historyPosition/rowKind/status/featureInstanceId?/definition?/
   instancePath?/inputs/outputs/suppression/rollback/fault?/pending?`
   （`rollback` 必填、`suppression` 为 `null` 或显式状态）；持久化层只增加
   明确的持久化元数据（workspace 作用域、行级并发 revision、设计记录引用
   `paramsVersion/paramsDigest`），**不复制 params 作为第二设计事实**。
   具体 BIS element/aspect 形状由独立 ADR 决定。
3. **checkpoint/version**：Version = 不可变 changeset + **真实 checkpoint**；
   Named Version 是 Version 的展示名/指针；应用层绑定记录必须同时覆盖
   design head（文档/工作区作用域）、**草图设计/输出 pins
   （`sketchDesignPins`）**、history/ports/refs 摘要与 journal high-water，
   并可回读验证。未就绪的 checkpoint 应显式等待/拒绝，不得返回假快照或
   “幽灵行”。
4. **不可变 changeset**：append-only；`parentId + prevHash + SHA-256 + size`
   组成可验证链；禁止改 id/parent/index；complete 只在 blob 存在/大小/哈希
   校验通过后成立；生产环境需 DB 侧只读角色/触发器兜底。
5. **单写者先行**：当前单写租约/单 briefcase 只支撑单写者。多用户/多 session
   之前必须完成 per-session IPC 路由/requestId 域、per-session briefcase、
   per-session Editor/undo、server-authoritative 所有权（租约/fencing/TTL/
   回收）与各入口 ACL/PEP；在此之前不承诺协作。
6. **迁移显式/可分类/可回滚**：先只读盘点/dry-run/report；执行迁移另立 HITL、
   备份与回滚；可映射/需复核/仅重建三分类；不可映射走 recreate-only/X-30；
   不批量改写旧文档；迁移/回滚不伪装成用户 undo（最终由 DQ-20 裁定）。
7. **读 API 零 rebuild/零写**：树/诊断/ports/版本回读不得触发求值、几何写、
   cache 持久写、ID 分配、journal/undo/push 或 ACL 变更；冷开确定；last-healthy
   仅显示、不作为 current output/下游输入。
8. **EDE 仅存储/通知**；`CommandJournal` 是命令/审计与用户可见 undo 的协调
   权威；native `BriefcaseTxns` 是物理事务通道；不得出现第二版本/undo/历史
   权威。
9. **HA/DR/备份不在本提案宣称范围**：RPO/RTO、拓扑与演练数值须由 Gate 0/
   Owner 另行批准；本提案不写数字、不宣称可用。
10. 本提案只定义文档级契约；不实现、不迁移、不启用、不改变 v1 默认；
    AF-2 须另立开工授权。

---

## 1. 现状（只读事实）

| 事实 | 位置/依据 | 含义 |
|---|---|---|
| BIS/iModel 是文档/版本/ACL 基座；`params` 是设计事实；几何是派生 | 根 `CLAUDE.md` P0-06；D-10 A | 持久化提案不得引入第二设计事实源 |
| canonical 行契约**已 public**：`history-contract.ts` 的 `HistoryRow`/`HistoryRowDefinitionRef`/`HistoryRowSuppressionState`/`HistoryRowRollbackState`/`HistoryRowFaultState`/`HistoryRowPendingState`/`OutputRef`/`RowId`/`OutputRevision`/`HistoryContractErrorCode` 由 `modeling/index.ts`（`export * from "./history-contract.js";`）导出，并列入 modeling freeze 与 contract bundle | `luban-cad/packages/shared/src/modeling/history-contract.ts`；`modeling/index.ts`；`docs/architecture/modeling-contract-freeze.json`；`docs/contracts/contract-bundle.json` | 已公开契约；但无 RPC/UI/BIS 持久化；不得把“已导出”误写成“已持久化/已产品化” |
| `history-storage-mapping.ts` 的 `BisFeatureRowKind`/`BisRowAnchor`/`HistoryRowStorageMapping`/`BIS_FEATURE_ROW_KINDS`/`BIS_ROW_ANCHORS`/`HISTORY_ROW_STORAGE_MAPPINGS`/`BIS_HISTORY_ROW_STATUS_ALIASES` 及映射函数由 `modeling/index.ts` 显式导出，并列入 freeze/bundle | `luban-cad/packages/shared/src/modeling/history-storage-mapping.ts`；`modeling/index.ts` | 纯 logical rowKind ↔ BIS 存储判别式映射；不改 BIS schema、不写 BIS、无 RPC |
| S2 schema/read 模块 `history-schema.ts`/`history-ports.ts`/`history-edit.ts`/`history-state.ts`/`history-preview.ts`/`history-undo-group.ts` **未**从 `modeling/index.ts` 导出、不在 freeze/bundle | `luban-cad/packages/shared/src/modeling/` | internal；WP-02 的读面导出是另一提案，不属于本 WP 冻结集 |
| `SketchOutputRecord` 1.0.5 以 `sketchRevision`/`designHash`/`solvedHash`/`outputHash` 作为输出有效性 pin；`outputRevision` 只是 advisory cache generation，不是 stale-base pin | `docs/architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md` | checkpoint 绑定必须覆盖这些 pin；`paramsDigest` 不能单独证明草图 output 有效 |
| `outputRevision` 暂存 `DocumentIdentity.jsonProperties`（X-33 interim） | `docs/architecture/EXCEPTIONS.md` X-33 | FeaturePort/OutputRevision schema ADR 未批；迁移窗口未开 |
| journal durable high-water 暂存服务端 ledger（X-34 interim） | `docs/architecture/EXCEPTIONS.md` X-34 | 正式 journal/ledger schema ADR 未批；不得宣称严格 no-reuse 完成 |
| 真实 checkpoint/version/Named Version 未完成 | `PHASE-1-REMAINING-BACKLOG-2026-12-10.md` R-DATA-02（BLOCKED-DECISION） | 无回读验证；不得宣称版本可用 |
| 不可变 changeset 父链/校验和未完成 | 同上 R-DATA-03（BLOCKED-DECISION） | 账本审计测试未做；不得宣称不可变账本完成 |
| 会话隔离未完成 | 同上 R-DATA-04（BLOCKED-DECISION）；根 `CLAUDE.md` | 当前单写租约/单 briefcase 只能支撑单写者 |
| C4 迁移只有合成 fixture 与隔离真栈切片 | `C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md` | 真实数据盘点/迁移/备份/回滚未做；不得宣称迁移完成 |
| C5 未启动 | `C5-V1-RETIREMENT-READINESS-2026-12-10.md` | 就绪审计判定“未就绪”；不得开始删除 |
| v1 仍是产品默认写路径；v2 默认 off | 根 `CLAUDE.md`；C4/C5 文档 | 任何版本/迁移声明不得改变默认 |
| 读 API 不得隐式 rebuild/写事务 | 根 `CLAUDE.md`；`09` §4.2 | 当前实现尚未按本提案验收；不得宣称已满足 |
| ACL/OBO/group 部分实现；备份/DR、生产存储/HA 未完成 | R-DATA-05（BLOCKED-EVIDENCE）、R-DATA-06/07（BLOCKED-EVIDENCE） | 多用户/HA/DR 未就绪 |
| release 可复现/provenance 未完成 | R-DATA-08（BLOCKED-CCB） | 无 release；不得宣称发布门通过 |
| Owner 已记录 FZ-08 **方向**按推荐解 A 批准 | `AF-0.4-OWNER-DECISION-RECORD-2026-12-11.md` | 仅方向批准；DQ-20/21、R-DATA、C4/C5、AIRR/ADR 均未因此批准 |

> 说明：本表是只读事实汇总，不是证据重跑。私有 backend/native 状态只按
> 能力类别引用；公共仓不能独立验证私有实现细节。

---

## 2. 建议契约（Proposed，未批准）

### 2.1 事实 / 持久投影 / 派生三层

| 层 | 内容 | 权威 | 持久化建议 |
|---|---|---|---|
| **文档/版本/ACL 事实** | iModel、changeset、Version、Named Version、ACL、元素身份 | BIS/iModel + Hub PDP；MS/worker/storage 各入口 PEP | 由 BIS/Hub 持久化；应用层只引用 ID/版本，不复制 |
| **设计事实** | feature/sketch `params`（含 `paramsVersion`/`paramsDigest`） | `LubanFeatureRpcInterface` FeatureOp 写管道；单 evaluator 求值 | 作为版本化 design record 持久化；不得与 native geometry stream 双写同一语义 |
| **持久投影/身份** | `HistoryRow`（`rowId/historyPosition/rowKind/status/featureInstanceId?/definition?/instancePath?/inputs/outputs/suppression/rollback/fault?/pending?`）、`FeaturePort`/`OutputRevision`、refs/pins | 应用层 ordered history + journal；由 evaluator 决定状态 | 持久化身份/顺序/状态/引用；只引用 params 版本/摘要，不复制设计 payload |
| **命令/审计** | `CommandJournal`、receipt、journalSeq/high-water | journal 是命令/审计权威；native tx 是物理通道 | 追加式持久化；checkpoint/version 绑定 high-water |
| **派生** | BRep/几何、cache、tessellation、显示数据、last-healthy 指针 | evaluator/kernel 生成 | 可重建；不得成为事实源；读路径不得隐式生成/写回 |

**禁止**：

- 同一草图/特征设计语义同时写 `params` 与 native geometry stream；
- 用 cache/EDE 行/几何流作为设计事实或版本事实；
- 让 HistoryRow 复制整份 `params` 形成第二写权威；
- 用显示顺序/数组下标/ECInstanceId 作为持久身份。

### 2.2 HistoryRow / ports / refs 持久投影与身份

**建议的文档级字段清单**（不是 schema/wire 提案；BIS 映射由 ADR 决定）。
持久化形状是 **canonical `HistoryRow`（`history-contract.ts`）+ 显式持久化
元数据**，不另立第二套行事实：

```text
HistoryRowProjectionV1 (proposal, not schema)
  row: HistoryRow         // canonical 行，逐字段原样；不重声明、不改名
  persistence: {
    workspaceRef          // 持久化分区/作用域；不是行语义、不是身份
    rowStateRevision      // 行状态乐观并发 revision；不是有序历史 revision，
                          // 也不是 sketchRevision/OutputRevision
    designRecordRef: {
      paramsVersion
      paramsDigest
    }                     // 设计记录引用；不复制 params；不是 second design fact
  }
```

**canonical 行字段映射（逐字段；必填性以 `history-contract.ts` 为准）**：

| `HistoryRow` 字段 | 类型/必填 | 投影/回读规则 | 说明 |
|---|---|---|---|
| `rowId` | `RowId`，必填 | `row.rowId` 原样 | 稳定身份；不随 reorder/display 变化 |
| `historyPosition` | number，必填 | `row.historyPosition` 原样 | 语义执行序；可随 reorder 改变，不是身份 |
| `rowKind` | `HistoryRowType`，必填 | `row.rowKind` 原样 | 9 类；deferred kind 由 WP-02 读面显式处理 |
| `status` | `HistoryRowStatus`，必填 | `row.status` 原样 | 5 态；必须等于由 `rollback`/`suppression`/`fault`/`pending` 推导的 effective status |
| `featureInstanceId` | `FeatureInstanceId?` | `row.featureInstanceId` 原样 | 持久实例身份（如适用） |
| `definition` | `HistoryRowDefinitionRef?` = `{interfaceId, version: FeatureVersionPin}` | `row.definition` 原样 | 定义引用（`interfaceId`+`version`）；不是设计 payload，不得用 `designRef` 另立第二定义引用 |
| `instancePath` | `FeatureInstancePath?` | `row.instancePath` 原样 | pattern/mirror/derived 实例路径；非身份 |
| `inputs` | `HistoryRowInputRef[]`，必填 | `row.inputs` 原样 | 声明式消费边；`sourceRowId`/`portId`/pin |
| `outputs` | `HistoryRowOutputRef[]`，必填 | `row.outputs` 原样 | canonical `OutputRef` + `validity`；`outputRevision` 是 revision pin |
| `suppression` | `HistoryRowSuppressionState \| null`，**必填** | `row.suppression` 原样 | `null` 或 `{cause:'user'\|'cascade', reason?, causedByRowId?}`；`status=suppressed` 时不得丢失 cause/cascade |
| `rollback` | `HistoryRowRollbackState`，**必填** | `row.rollback` 原样 | `{clipped:boolean, cursorRevision?}`；`status=rollback-clipped` 时 `clipped=true` 且 `cursorRevision` 必填 |
| `fault` | `HistoryRowFaultState?` | `row.fault` 原样 | `{code, cause, failedRevision, diagnostics, lastHealthyOutputRevision?, releaseBlocked:true}` |
| `pending` | `HistoryRowPendingState?` | `row.pending` 原样 | `{sinceRevision, reason?, dirtyRowIds?}` |

**命名/域规则（AUD2-08）**：

- **不新增第二行形状**：`HistoryRowProjectionV1.row` 直接承载 canonical
  `HistoryRow`；WP-02 的 `HistoryTreeRowV1` 也是 `{ row: HistoryRow;
  treeIndex; ports }` 的读包装。生成/回读关系只有一条：evaluator/ordered
  history 产出 canonical `HistoryRow` → 持久化写入
  `HistoryRowProjectionV1`（行 + 持久化元数据）→ WP-02 读面读取**同一个**
  canonical 行并只追加 `treeIndex`/`ports`/display。禁止持久化投影与读 DTO
  各自维护独立行字段；`persistence` 元数据不得在 WP-02 读结果中冒名行语义。
- `definition`（canonical，`HistoryRowDefinitionRef {interfaceId, version}`）
  与 `designRecordRef`（持久化元数据，`paramsVersion/paramsDigest`）是两种
  引用：前者引用定义契约，后者引用版本化 design record；都不是 design
  payload，都不复制 params，都不是 second design fact。
- `rowStateRevision` 是**行级乐观并发/回读** revision（非负 safe integer，
  单行域）；与 WP-06 `FeatureOpBaseHistoryV1.revision`（有序历史 revision）、
  WP-02 `HistoryTreeReadBaseV1.revision`（读快照 base）以及
  `SketchRevision`/`OutputRevision` 均不同域。需要有序历史 revision 时，
  必须引用 WP-06/WP-02 的同一字段（同类型/同域），不得从行投影自造；投影
  中不得出现裸 `revision` 字段。
- `workspaceRef` 只是持久化分区/作用域元数据；跨 workspace 回读未显式授权
  即 fail-closed；它不是身份，也不参与行语义比较。
- `rowId`/`featureInstanceId`/`OutputRef` 是持久身份；`historyPosition`/
  `treeIndex`/`orderKey`/数组下标永远不是身份。
- `ports`/`refs` 绑定 `outputRevision` 与 pin；`outputRevision` 是 revision pin，
  不是身份/内容哈希（与 WP-03 一致）。
- 行（`row`）必须可由持久设计事实 + journal + 受控重建过程**确定性重建**，
  并以 `rowsHash`/`portsHash`/`refsHash` 校验；持久化只保存身份/顺序/状态/
  引用与上述元数据，不得把“可重建”误解为“可随意丢弃身份”。
- 具体承载方式（BIS elements/aspects、params 派生投影，或组合）由独立 ADR
  评审；本提案只冻结“不双持久化、身份稳定、单一行事实、可回读”的不变量。

### 2.3 checkpoint / Version / Named Version 绑定

**建议**：

1. **Version = 不可变 changeset + 真实 checkpoint**；Named Version 只指向
   Version/checkpoint，不得指向不存在的快照。
2. checkpoint 是 iModel 物理快照；应用层绑定记录（工作名
   `CheckpointBindingV1`）记录 checkpointId、changesetId、文档/工作区级
   design head、草图设计/输出 pins（`sketchDesignPins`）、history/ports/refs
   摘要、journal high-water 与 schema 版本；回读必须同时验证物理 checkpoint
   与绑定记录。
3. 绑定语义清单（提案，不是 schema）：

```text
CheckpointBindingV1 (proposal, not schema)
  checkpointId
  changesetId / changesetIndex
  manifestHash
  designHead: {
    scope: 'document' | 'workspace-set'   // 作用域显式；默认 document
    workspaceRefs?: string[]              // scope='workspace-set' 时必填
    paramsVersion
    paramsDigest                          // 绑定范围内 design record 的聚合摘要
  }
  sketchDesignPins: {
    pinSetHash                            // sha256 over canonical ordered pins
    pins: Array<{
      sketchId
      sketchRevision
      designHash
      solvedHash?                         // 存在 1.0.5 output record 时必填
      outputHash?                         // 存在 1.0.5 output record 时必填
    }>
  }
  historyProjection: { rowsHash, portsHash, refsHash }
  journalHighWater: { journalSeq, epoch }
  schemaVersions: {
    ecSchema
    paramsSchema
    historyProjectionSchema
    sketchOutputRecord?                   // 绑定 1.0.5 输出记录时为 '1.0.5'/'sketch-output-record-v1'
  }
  createdFromIndex
```

**字段语义（AUD2-09）**：

- **`designHead` 作用域**：默认文档级聚合（`scope:'document'`），覆盖该
  document 内所有被绑定的 feature/sketch design record；若 checkpoint 只
  绑定工作区子集，必须写 `scope:'workspace-set'` + `workspaceRefs`，不得用
  单数 `designHead` 隐式代表全部。**单 feature 不是 checkpoint 绑定域**：
  per-feature 设计引用在 `HistoryRowProjectionV1.persistence.designRecordRef`；
  `designHead.paramsDigest` 是绑定范围内所有行设计引用的聚合摘要，多
  feature/多草图由聚合 + `historyProjection.rowsHash` 共同覆盖（行数/覆盖
  范围不一致 → fail-closed）。
- **`paramsDigest` 的覆盖声明**：`designHead.paramsDigest` 只覆盖
  feature/sketch `params` design record，**不覆盖**草图 output record 的
  有效性 pin（`sketchRevision`/`designHash`/`solvedHash`/`outputHash`，
  ADR-MAP-22 §2.3）。除非另有可验证证明，不得声称 `paramsDigest` 覆盖
  sketch design/output；因此 `sketchDesignPins` 是**必填**字段。
- **`sketchDesignPins`**：对绑定文档中任何被 v2 feature `RegionRefV2`
  消费的草图，记录其设计/输出 pin，字段镜像 ADR-MAP-22 1.0.5 列
  （`sketchRevision`/`designHash`/`solvedHash`/`outputHash`；无 1.0.5
  output record 时 `solvedHash`/`outputHash` 省略）。`pins[]` 元素建议类型名
  `CheckpointSketchDesignPinV1`（见 §2.10）；`pins` 按 canonical `sketchId`
  排序；重复 `sketchId` → fail-closed。无 v2 feature refs 时 `pins` 可以为
  空，但 `pinSetHash` 必须存在（空列表的规范哈希）。
- **无假绑定**：`CheckpointBindingV1` 是版本绑定记录，不是第二版本/undo/
  历史权威；不得用 `Scheduled` 占位或空 `sketchDesignPins` 冒充已绑定。

4. **回读验证**至少包括（缺一即 fail-closed）：
   1. 打开 checkpoint；校验 changeset 父链/校验和与 `manifestHash`；
   2. 校验 `designHead`（含 scope/workspaceRefs 覆盖）与持久 design record
      一致；
   3. 校验 `historyProjection.rowsHash/portsHash/refsHash` 与持久 canonical
      rows/ports/refs 一致；
   4. **同时校验 `sketchDesignPins` 与 `historyProjection.refsHash`**：每个
      pin 对照对应草图设计/输出记录（ADR-MAP-22），且绑定 feature params
      中每个 `RegionRefV2` 的 `sketchRevision/designHash` 必须能在
      `sketchDesignPins` 中找到匹配项；缺失/多出/不一致 → fail-closed；
   5. 校验 journal high-water；
   6. schema/params/output record 版本不受支持时 fail-closed。
   验证失败不得返回部分快照冒充成功，也不得把该 checkpoint 作为有效
   Named Version 提供。
5. checkpoint 未 ready 时显式等待/拒绝；不得用 `Scheduled` 占位行或假快照
   兑现 Named Version。
6. checkpoint 生成频率、保留/GC、以及 Named Version 是否可重命名/移动，
   由 Owner/Gate 0 与 ARB 另行决定；本提案不写数值。

### 2.4 不可变 changeset 与 push/autosave 边界

- changeset append-only；禁止修改 `id/parentId/index`；历史更正以新 changeset
  表达；DELETE 需检查子节点/Named Version/checkpoint 引用，不得软删挖洞。
- 链完整性：`parentId + prevHash + SHA-256 + size`；按批构建 Merkle root，
  作为 checkpoint/Version manifest 根；读取/恢复/复制时校验。
- `complete` 只有在服务端校验 blob 存在、大小、SHA-256 后成立；失败不得标记
  uploaded；不匹配对象隔离并告警。
- “RPC ok = 本地 briefcase 已保存”不等于“hub 已持久化”；autosave/push 窗口
  必须显式，UI 必须显示未保存状态。
- push/autosave 不得静默破坏用户可见 undo 语义；与 WP-06 共同选择
  forward-revert 或显式 re-anchor；X-15 仍是登记例外，关闭条件随本 WP 评审。
- journalSeq 只追加、不重用；push 跨 changeset epoch 以 changeset 父链/token
  比较，禁止比较裸序号；X-34 interim high-water 在正式 schema ADR 前保持
  fail-closed，迁移须 id-map/回读/回滚 fixture。

### 2.5 会话隔离与单写者先行

| 阶段 | 允许声明 | 前置 |
|---|---|---|
| **S0 当前** | 仅单写者；单写租约/单 briefcase | 无多用户/协作承诺 |
| **S1 会话隔离** | 多 session（同一用户或受控测试）可隔离打开/编辑，无串响应/串 undo | per-session IPC 路由/requestId 域；per-session briefcase 文件/key；per-session Editor 命令绑定或 process-per-session；per-session undo/owner 校验；server-authoritative 租约/fencing/TTL/回收 |
| **S2 多用户** | 受 ACL/PEP 保护的多用户，真实用户归因 | S1 + 每入口 ACL/PEP + 真实用户 changeset/briefcase/OpLog/audit 归因 + WS Origin/CSRF/session 绑定 + 按 user/tenant 限流 + OBO |

- 当前 `LocalTransport` 广播/共享 requestId 域等风险按 `09` §5.3 作为目标
  差距处理；本提案不宣称现状已隔离。
- 写租约/锁必须带 user/session/briefcase；外部 lease + fencing token；
  过期/回收；A 的 undo 不得回退 B 的编辑。
- `openBriefcase` 路径白名单 + 规范化解引用；close/save/pull/push/undo 校验
  owner；briefcase 是可丢弃缓存，不是事实源。
- 任何“多用户/协作/presence/comments”承诺前必须另行 Owner 决策；ADR-MAP-09
  已排除 presence/comments 的 D1-4 范围，未获新决策不得实现。

### 2.6 迁移 / 回滚 / 双读窗口 / X-30

- **分类**：可映射（mappable）/ 需复核（needs-review）/ 仅重建
  （recreate-only）；迁移前要求 100% 分类矩阵（R-FEAT-14/B0-10 口径），
  不得用抽样代替全量分类。
- **顺序**：先只读 inventory/dry-run/report（不迁移、不写用户数据），
  再单独 HITL 迁移；迁移前备份、迁移中锁、失败零写、可回滚；迁移报告入档。
- **X-30**：pre-M3 1.0.4 文档继续以稳定码 `SCHEMA_PRE_M3_104_UNSUPPORTED`
  fail-closed，recreate-only；Owner 2026-12-07 已决定不建 in-place repair。
  **扩展 X-30 到非映射 v1 仍待 DQ-20 决策**，本提案不代签。
- **X-32**：直接服务调用不是跨阶段 all-or-nothing；只支持维护 CLI/staged
  路径；本提案不把直接服务调用升级为产品路径。
- **双读窗口**：v1 legacy snapshot/只读解码与 v2 canonical 读可并存；
  写入仍按单一迁移方向；未知版本 fail-closed；窗口退出条件（迁移/归档/
  只读冻结）由 DQ-20/CCB 定。
- **迁移与 undo**：迁移/回滚走显式迁移/恢复路径，不伪装成用户 undo；
  DQ-20 工作树记录的“迁移后可 Undo 回 legacy/Redo 恢复 designHash”观察与
  ADR-MAP-09 措辞不一致，作为待裁问题保留，不在此定案。
- **C4/C5**：C4 目前只有合成 fixture/隔离真栈切片，真实盘点/迁移/备份/
  回滚未做；C5 未启动，不得删除任何 v1 面。

### 2.7 读路径零 rebuild / 零写

**读路径**（树、诊断、ports、版本回读、迁移 report）必须：

- 零设计写/几何写/cache 持久写/ID 分配/journal 追加/undo/push/ACL 变更；
- 不触发 rebuild/evaluator；只读已持久化/已投影状态；
- 冷开确定：cache 冷时读取最后持久投影或 fail-closed，不做隐式 `ensureWarm`
  写几何；预热必须是显式 job/操作；
- 不把 last-healthy 冒充 current；非 active 行/端口不暴露 valid output；
- 未知 schema/版本 fail-closed，不静默降级。

**验收方式（文档级）**：读路径负例/仪表化计划须证明无 changeset、无
journalSeq 推进、无几何/cache 写、无 ID 分配；具体证据在 AF-2 另立，
本提案不含证据。

### 2.8 EDE / journal / native tx 权威

- **EDE 仅存储/通知**：不得执行 feature/op/kernel，不得决定 dirty/cursor/
  undo/cache 有效性；不得形成第二棵树/第二 undo。
- **CommandJournal 是命令/审计权威**：opId/groupId/actor/journalSeq/receipt；
  undo/redo 以新事件追加，不回退序号；preview/未受理拒绝不产生 journal 事件。
- **native `BriefcaseTxns` 是物理通道**：一组可含多个物理事务，但一次用户
  动作恰好一个 undo 项（与 WP-06 一致）；失败/取消零变更、无半成功。
- **checkpoint/version 绑定 journal high-water**，不复制 journal 事件、不把
  native undo 状态当版本事实；不得出现第二版本/undo/历史权威。

### 2.9 备份 / HA / DR 边界

- 备份必须同时记录“DB 快照 + 对象存储 manifest”，恢复按 runbook 对齐；
  单独恢复任一侧会产生悬挂引用。
- 生产对象存储/Postgres HA/PITR 仍是 R-DATA-06/07 BLOCKED-EVIDENCE；
  本提案不宣称可用。
- RPO/RTO 数值、拓扑与演练频率须由 Gate 0/Owner 批准；**本提案不写数字、
  不宣称 DR 演练完成**。
- Azurite 仅开发；生产对象存储与版本化/对象锁/生命周期另行 ADR/运维评审。

### 2.10 冻结导出集（共享读面 / 持久化 schema，提案）

> AUD2-10：冻结前必须能机械登记。本表是**建议**，不是已执行变更；本文件
> 仍不新增 shared 导出、不改 freeze/bundle/矩阵。

**已有 public 契约（本 WP 不重复冻结）**：

| 模块（仓库相对路径） | 现有导出项 | 状态 |
|---|---|---|
| `luban-cad/packages/shared/src/modeling/history-contract.ts` | `HistoryRow`/`HistoryRowDefinitionRef`/`HistoryRowInputRef`/`HistoryRowOutputRef`/`HistoryRowSuppressionState`/`HistoryRowRollbackState`/`HistoryRowFaultState`/`HistoryRowPendingState`/`OutputRef`/`RowId`/`OutputRevision`/`HistoryContractErrorCode`；`HISTORY_ROW_KINDS`/`HISTORY_ROW_STATUSES`/`HISTORY_CONTRACT_VERSION`（`map-history-contract/1`） | 已由 `modeling/index.ts` `export *` 导出，并列入 `docs/architecture/modeling-contract-freeze.json` 与 `docs/contracts/contract-bundle.json`；任何不兼容形状变化必须 bump 版本并按 shared→backend→web 同批 |
| `luban-cad/packages/shared/src/modeling/history-storage-mapping.ts` | `BisFeatureRowKind`/`BisRowAnchor`/`HistoryRowStorageMapping`/`BIS_FEATURE_ROW_KINDS`/`BIS_ROW_ANCHORS`/`HISTORY_ROW_STORAGE_MAPPINGS`/`BIS_HISTORY_ROW_STATUS_ALIASES` 及 `bisStorageOf` 等映射函数 | 已由 `modeling/index.ts` 显式导出，并列入 freeze/bundle；纯映射，不改 BIS schema |

**若 CCB 批准本 WP 的持久化绑定进入 shared，最小冻结集（建议，当前未执行）**：

| 模块（建议新增） | 导出项 | 种类 | parser/reader | 版本载体 | freeze/bundle/矩阵 |
|---|---|---|---|---|---|
| `luban-cad/packages/shared/src/modeling/checkpoint-binding.ts` | `CheckpointBindingV1`、`CheckpointSketchDesignPinV1` | type | 否 | `CHECKPOINT_BINDING_SCHEMA_VERSION = 'checkpoint-binding/1'` | 加入 modeling `modules` 与 contract bundle；`modeling-contract/1` additive 是否 bump 由 CCB 定 |
| 同上 | `parseCheckpointBindingV1`/`validateCheckpointBindingV1`（结果式） | function（validator） | 是 | 同上 | 纯函数；不导出 BIS/后端实现 |
| `luban-cad/packages/shared/src/modeling/history-persistence.ts`（仅当 CCB 要求跨仓行投影类型时） | `HistoryRowProjectionV1`（`{ row: HistoryRow; persistence: … }`） | type | 否 | 复用 `HISTORY_CONTRACT_VERSION`；不另立行契约版本 | 若 CCB 决定读面需要才登记；否则**不进冻结集**，持久化元数据留在私有 BIS ADR |
| `docs/architecture/modeling-contract-freeze.json` | 新模块 + `sourceHash` | freeze 清单 | — | `modeling-contract/1` | 仅在 shared 源码落地时更新 |
| `docs/contracts/contract-bundle.json` | 由 `scripts/generate-contract-bundle.mjs` 重新生成 | bundle | — | `contract-bundle/1` | 不手改生成器输出 |
| `docs/architecture/contract-freeze.json` | 本 WP 不新增 RPC 方法；若 CCB 新增 checkpoint 读方法，`LubanFeatureRpcInterface.interfaceVersion` 按 1.91 列车登记 | RPC freeze | — | 仅在方法声明落地时 | 本提案不执行 |
| `docs/architecture/rpc-validator-freeze.json` | 本 WP 不新增 `src/rpc/v2-fields.ts` validator | — | — | 不变 | 不变 |
| `docs/architecture/INTERFACE-FREEZE-MATRIX.md` | 仅当新增 public 类型/方法获批时加行 | 矩阵 | — | — | 本提案不执行 |

**明确“不在本冻结集”**：

- BIS EC schema 的 element/aspect 形状与 `LubanCAD` 生成号（由独立 ADR 决定）；
- params 存储布局、journal/ledger schema（X-34 interim 仍为暂存）、checkpoint
  生成/GC/重试实现（私有 backend）；
- Hub/storage/ACL 实现、备份/DR 拓扑、迁移 CLI/脚本（X-32）；
- `history-schema.ts`/`history-ports.ts`/`history-edit.ts`/`history-state.ts`/
  `history-preview.ts`/`history-undo-group.ts` 的 internal 实现（S2 模块，
  未从 `modeling/index.ts` 导出）；
- WP-02 的读 DTO 导出（`HistoryTreeReadResultV1` 等）按 WP-02 自己的冻结集，
  WP-08 不代冻结；
- 任何私有后端字段名/表名/路径/native 构建证据/密钥/客户数据。

---

## 3. 跨契约影响

| 契约/域 | 影响 |
|---|---|
| **FZ-01 执行权威** | checkpoint/version 绑定 journal high-water（其中含已提交 plan/receipt 的审计元数据），但 `ExecutionPlan` 仍是私有内部；不得把私有 plan 形状持久化为跨仓事实。 |
| **FZ-02 历史树** | HistoryRow 持久投影/迁移；持久化 `HistoryRowProjectionV1` 只包装 canonical `HistoryRow` + 持久化元数据；树读 DTO（WP-02）复用同一 `HistoryRow` 且必须零 rebuild/零写；`legacy-unresolved` 不得被持久化迁移静默修复。 |
| **FZ-03 Ports** | FeaturePort/OutputRevision 持久化；X-33 interim 迁移窗口；单生产者；`outputRevision` 只是 revision pin/advisory cache generation；checkpoint 可通过 `sketchDesignPins` 绑定 `solvedHash`/`outputHash`（有 1.0.5 record 时）；不得以数组下标/ECInstanceId 作为端口身份。 |
| **FZ-04 RegionRef** | refs/pins 持久化与迁移；checkpoint `sketchDesignPins` 必须覆盖被消费草图的 `sketchRevision`/`designHash` 并与 `historyProjection.refsHash` 交叉校验；旧 pin 不得被批量改写或静默重定向；修复走显式路径。 |
| **FZ-05 Manifest/表单** | `paramsVersion/paramsDigest` 是持久版本锚点；manifest/form model 是构建/读投影，不是运行时设计事实。 |
| **FZ-06 Preview/undo** | journal/receipt/undo 组与 checkpoint/push 边界；X-15/X-34；一组多物理事务、一次用户 undo。 |
| **FZ-07 编辑/fault** | `faulted/pending/suppressed/rollback-clipped` 持久状态；last-healthy 仅显示；迁移/修复不伪造成功。 |
| **WP-01** | `ExecutionPlan` 私有边界；base revision/journalSeq/rowsHash 与 checkpoint 绑定的输入语义必须一致。 |
| **WP-02** | 历史树读面 additive；`HistoryTreeRowV1.row` 必须复用 canonical `HistoryRow`，不得另立行字段；读路径零写/零 rebuild；legacy 投影不持久化为 canonical 行。 |
| **WP-03** | FeaturePort/OutputRevision schema ADR；X-33 迁移 id-map/回读/回滚 fixture；身份 vs revision 分离。 |
| **WP-04** | canonical resolver 与 refs 持久化/迁移一致；checkpoint `sketchDesignPins` 绑定被消费草图的 `sketchRevision`/`designHash`/`solvedHash`/`outputHash`，并与 `historyProjection.refsHash` 交叉校验；不存在第二套 ref 解释。 |
| **ADR-MAP-22** | 1.0.5 output record 的 `sketchRevision`/`designHash`/`solvedHash`/`outputHash` 是 checkpoint `sketchDesignPins` 的来源；`outputRevision` 只是 advisory cache generation，不进入绑定 pin。 |
| **WP-06** | FeatureOp envelope/receipt/idempotency/baseHistory；`FeatureOpBaseHistoryV1.revision` 是有序历史 revision，与本 WP `rowStateRevision`/`OutputRevision`/`SketchRevision` 不同域；journal high-water；checkpoint 绑定 journal 中已提交的回执审计元数据，不绑定 Native undo 栈。 |
| **C4** | 只读盘点/分类/报告先行；迁移执行需 HITL/备份/回滚；合成隔离真栈不能替代真实盘点。 |
| **C5** | 进入门未开；C5 未启动；删除 v1 需主版本/配对发布/Owner 签署，不能由本提案推进。 |
| **Hub/ACL/storage** | Hub 是 PDP，MS/worker/storage 每个入口是 PEP；真实用户归因进入 changeset/briefcase/OpLog/audit；对象存储/保留/校验和/备份 manifest 是版本可信前提。 |
| **release/provenance** | R-DATA-08 BLOCKED-CCB；版本/迁移可信不代表发布；产物配对、commit/digest/provenance 另走 release 门。 |

---

## 4. 待 ARB / CCB / Owner 决定的问题

1. **持久投影形状**：HistoryRow/ports/refs 采用 BIS elements/aspects、params
   派生投影，还是组合；哪些字段是持久身份、哪些可重建；如何用契约/测试
   证明“不双持久化同一语义”？
2. **HistoryRow 与 params 的边界 / 行投影命名**：持久化采用
   `HistoryRowProjectionV1 = { row: HistoryRow; persistence }` 是否成立；
   `rowStateRevision`（行级并发）与 `designRecordRef` 的命名/域是否冻结；
   row 只存 `paramsVersion/paramsDigest` 引用是否足够；行级
   fault/pending/suppression/rollback 是否必须与 design record 同事务写入；
   跨仓 schema 版本如何管理？
3. **checkpoint 内容与绑定**：`CheckpointBindingV1` 的字段集合（design head
   scope/workspaceRefs、`sketchDesignPins`/`pinSetHash`、
   rowsHash/portsHash/refsHash、journalHighWater/schemaVersions）是否完整；
   `designHead` 的文档级/工作区级作用域与多 feature 聚合规则是否按 §2.3；
   `sketchDesignPins` 与 `historyProjection.refsHash` 的交叉校验失败时产品
   行为（拒绝打开/只读/恢复）是什么？
4. **Version/Named Version 语义**：Named Version 是否不可变、是否允许重命名/
   移动；checkpoint 未 ready 的 API 行为（等待/409/其他）；由谁拥有
   checkpoint 生成/重试/GC。
5. **不可变 changeset 证据**：R-DATA-03 的最低证据集（父子链/哈希/大小/
   complete 校验/并发 push/崩溃恢复/DB 侧只读角色或触发器）是什么；生产
   数据库迁移与回滚如何验收。
6. **push/autosave 与 undo**：选择 forward-revert 还是 re-anchor；X-15 的
   关闭条件；journal high-water 跨 push/epoch 的绑定；X-34 interim 迁移到
   正式 schema 的窗口与回滚。
7. **会话隔离架构**：per-session IPC/briefcase/Editor/undo 采用单进程多会话
   还是 process-per-session；server-authoritative 所有权（租约/fencing/TTL/
   回收）的验收与 R-DATA-04 多用户证据计划。
8. **多用户启用门**：S2 多用户前必须关闭的 ACL/PEP/OBO/真实归因/WS 安全/
   限流负例清单；是否允许先开放“多只读”；presence/comments 是否继续排除。
9. **DQ-20 迁移政策**：只读盘点授权范围；X-30 是否扩展到非映射 v1；
   迁移/回滚与用户 undo 的关系（DQ-20 观察）；备份/HITL 的签署主体与
   失败零写验收。
10. **DQ-21 C5 进入**：C5 进入门是否重申；v1 默认保持到什么条件；删除 v1
    是否要求主版本/配对发布/Owner 签署/备份演练；C5 与 C4 归档的顺序。
11. **备份/HA/DR**：RPO/RTO 数值与拓扑由谁批准（Gate 0/Owner）；R-DATA-06/07
    的证据门槛与演练报告格式；本提案不写数字，需正式记录。
12. **读路径零写验收**：树/诊断/ports/版本回读的负例/仪表化方法；冷开预热
    是否必须为显式 job；last-healthy 的显示/测量/导出/BOM 策略由谁定。
13. **跨仓所有权**：checkpoint/version/journal/history 投影分别由 Hub、MS、
    backend、storage 哪一层拥有；公共仓文档能引用到什么粒度；R-DATA-08 的
    provenance 如何与版本绑定。
14. **冻结导出集**：`CheckpointBindingV1`/`CheckpointSketchDesignPinV1` 是否
    进入 shared 跨仓契约（建议模块 `checkpoint-binding.ts`、版本
    `checkpoint-binding/1`）；`HistoryRowProjectionV1` 是否只留在私有持久化
    ADR、不导出；`modeling-contract/1` 是否 bump；哪些 BIS/私有实现明确
    不在冻结集（见 §2.10）。

---

## 5. AF-1 文档级验收（不是实现）

- **DQ-20/DQ-21 作出决定**：Owner/ARB/CCB 在独立记录中给出 C4 盘点范围、
  X-30 扩展、迁移/HITL/备份/回滚政策与 C5 进入门；不得由本提案代签。
- **R-DATA-02/03/04 证据计划**：每项明确 owner、依赖、证据门与失败判据
  （checkpoint/version 回读；账本父子链/哈希/审计测试；会话隔离多用户测试），
  但**不要求本阶段执行**。
- **持久化/版本/会话边界 ADR**：以本提案为输入形成独立 ADR（工作名
  `ADR-P1A-DATA-VERSION-SESSION-BOUNDARY-DRAFT`，最终名/编号由 ARB/CCB 定），
  至少覆盖事实/投影/派生、checkpoint 绑定、changeset 账本、会话隔离、
  读路径零写。
- **迁移/回滚/双读窗口政策**：分类器/报告/备份/HITL/失败零写/双读退出条件
  写入契约；X-30 扩展（如获批）与 X-32 残余范围明确；迁移不得批量改写。
- **读路径零写验收计划**：树/诊断/ports/版本回读的负例与仪表化计划获批；
  冷开预热显式化；last-healthy 仅显示。
- **会话隔离里程碑与声明矩阵**：S0/S1/S2 的前置与允许声明写入文档；
  R-DATA-04 证据计划与“不得宣称协作”的边界明确。
- **checkpoint/Named Version 回读验证计划**：绑定字段（含
  `sketchDesignPins` 与 `historyProjection.refsHash` 交叉校验）、验证步骤、
  失败行为、checkpoint 未 ready 的 API 行为明确；不得以假快照兑现版本。
- **行投影单一事实**：`HistoryRowProjectionV1` 只是 canonical `HistoryRow` +
  持久化元数据；与 WP-02 `HistoryTreeRowV1` 共用同一 `HistoryRow`，不存在
  两套行字段；`rowStateRevision`/`definition`/`designRecordRef` 的域有单一
  记录。
- **冻结导出集登记**：§2.10 的“已有 public 契约 / 建议新增最小冻结集 /
  不在冻结集”三类经 CCB 确认；`HistoryRowProjectionV1`/`CheckpointBindingV1`
  若进入 shared，模块路径/type/const/parser/版本载体/freeze/bundle 条目可
  机械登记；未批准前不得写导出面。
- **与 WP-01/02/03/04/06 的交叉引用一致**：digest/rowsHash/journalSeq/
  outputRevision/ref pin/`sketchDesignPins` 命名与语义不冲突；与
  FZ-01..FZ-07 的持久化边界一致。
- **仍无实现**：不写 RPC/schema/迁移/产品 UI；AF-2 另立开工授权与真栈证据
  计划；本阶段不改变 v1 默认、不改变任何 flag。

---

## 6. 不宣称

- 本文件不是接口冻结、不是 ADR/AIRR 批准、不是 RPC/schema/迁移变更、不是
  实现授权、不是证据、不是 Gate/Stage/release 变化。
- Owner 对 FZ-08 **方向**的批准（AF-0.4，2026-12-11）不等于批准 DQ-20/DQ-21、
  R-DATA-02/03/04、C4/C5 或任何 Draft/Pending 文档；也不等于 ARB/CCB 签收。
- 不宣称 checkpoint/version/Named Version、不可变 changeset 账本、journal
  high-water、会话隔离、多用户、HA/DR、备份/RPO/RTO、真实迁移/回滚已实现/
  已批准/可用。
- 不宣称 `HistoryRowProjectionV1`/`CheckpointBindingV1`/`sketchDesignPins`
  已冻结/已实现/已持久化；不宣称其字段已进入 shared 导出面或 freeze/bundle；
  不宣称 `paramsDigest` 覆盖 sketch design/output pins。
- 不宣称 R-DATA-02/03/04 已决策或已验证；不宣称 X-30 扩展已生效；不宣称
  C4 真实盘点/迁移已做；不宣称 C5 已启动或 v1 可删除。
- 不宣称任何测试计数、覆盖率、证据、签字或性能/RPO/RTO 数值；本文件不写
  未经批准的数值。
- 不宣称存在第二版本/undo/历史权威；EDE 不是执行器；native tx 不是用户
  可见 undo 权威。
- 不宣称 S2/S5/S7、C2/C3/C4/C5 完成；v1 仍是产品默认写路径。
- 不宣称 P1-A/Phase 1/Gate/Stage/release 进展；Gate 不变：
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**

---

## 7. 依据与锚点

- 冻结包与 AF-1 准备：
  `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`、
  `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md`、
  `docs/architecture/AF-0.4-OWNER-DECISION-RECORD-2026-12-11.md`、
  `docs/architecture/AF-1-CONSISTENCY-AUDIT-WP04-08-2026-12-11.md`
  （AUD2-08/09/10/14）。
- 冲突决策：`docs/architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`
  （D-02 A、D-03 A、D-10 A）。
- 历史/命令/undo：
  `docs/architecture/ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md`、
  `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`。
- 草图输出/RegionRef/相关 WP：
  `docs/architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md`、
  `docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`、
  `docs/architecture/AF-1-WP04-REGIONREF-RESOLVER-CPLUS-PROPOSAL-2026-12-11.md`、
  `docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`。
- 决策队列与 backlog：
  `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-20/DQ-21）、
  `docs/architecture/PHASE-1-REMAINING-BACKLOG-2026-12-10.md`（R-DATA-01..08）。
- 迁移/退役：
  `docs/architecture/C4-V1-TO-V2-MIGRATION-INVENTORY-2026-12-09.md`、
  `docs/architecture/C5-V1-RETIREMENT-READINESS-2026-12-10.md`。
- 例外：
  `docs/architecture/EXCEPTIONS.md`（X-15、X-30、X-32、X-33、X-34）。
- 目标架构：
  `docs/research/lubancad-architecture-assessment/09-INDUSTRIAL-TARGET-ARCHITECTURE.md`
  §4/§5.3/§6。
- 契约与源码事实（只读）：
  `luban-cad/packages/shared/src/modeling/history-contract.ts`、
  `luban-cad/packages/shared/src/modeling/history-storage-mapping.ts`、
  `luban-cad/packages/shared/src/modeling/history-schema.ts`、
  `luban-cad/packages/shared/src/modeling/output-revision.ts`、
  `luban-cad/packages/shared/src/modeling/feature.ts`（`FeatureVersionPin`）、
  `luban-cad/packages/shared/src/modeling/index.ts`（public 导出面）、
  `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`。
- 根规范：根 `CLAUDE.md`（BIS/params 事实源、读 API 不 rebuild/写、单写者租约）。

---

## 8. 审计响应（2026-12-11）

本节逐条记录对
`docs/architecture/AF-1-CONSISTENCY-AUDIT-WP04-08-2026-12-11.md` 相关意见的
**文档级处理状态**。本节不是批准、不是冻结、不是阻塞解除；最终判定归
CCB/ARB/Owner。各项的 CCB/ARB 决定仍按 §4 保留。

| 审计项 | 严重度 | 处理状态 | 本文件对应修订 |
|---|---|---|---|
| **AUD2-08** `HistoryRowProjectionV1` 不是 canonical `HistoryRow` 的 1:1 投影，缺 suppression/definition/instancePath | important | **已按审计建议修订（文档级）**：投影改为 `{ row: HistoryRow; persistence: {...} }`，逐字段映射 canonical `HistoryRow`（含 `definition`/`instancePath`/`suppression`/`rollback`/`fault`/`pending`）；`rollback` 必填、`suppression` 必填（`null` 或显式）；删除裸 `designRef`/`revision`——定义引用改用 canonical `HistoryRowDefinitionRef {interfaceId, version}`，设计记录引用改名 `designRecordRef {paramsVersion, paramsDigest}` 并声明不是 second design fact，行级并发 revision 改名 `rowStateRevision` 并与 WP-06 `FeatureOpBaseHistoryV1.revision`（有序历史 revision）、`OutputRevision`、`SketchRevision` 分域；明确与 WP-02 `HistoryTreeRowV1` 共用同一 `HistoryRow` 的生成/回读关系，禁止两套行事实 | §2.1、§2.2、§3（FZ-02/WP-02/WP-06）、§5 |
| **AUD2-09** `CheckpointBindingV1.designHead` 未绑定 sketch design head pins，作用域未定义 | important | **已按审计建议修订（文档级）**：`CheckpointBindingV1` 增加必填 `sketchDesignPins {pinSetHash, pins[{sketchId, sketchRevision, designHash, solvedHash?, outputHash?}]}`（pin 镜像 ADR-MAP-22 1.0.5 列）；`designHead` 增加 `scope: 'document' \| 'workspace-set'` + `workspaceRefs`，明确文档/工作区作用域与多 feature 聚合，单 feature 不是绑定域；明确 `paramsDigest` 只覆盖 feature/sketch params design record、不覆盖 sketch output pins；回读验证同时校验 `sketchDesignPins` 与 `historyProjection.refsHash` 交叉一致，失败 fail-closed、不作为有效 Named Version | §0.2 #3、§1（ADR-MAP-22 事实行）、§2.3、§3（FZ-03/FZ-04/WP-04/ADR-MAP-22）、§5 |
| **AUD2-10** 四份提案均未给出精确冻结导出集/类型清单（本 WP 部分） | important | **已按审计建议修订（文档级）**：新增 §2.10 冻结导出集，区分“已有 public 契约（`history-contract.ts`/`history-storage-mapping.ts`，已在 freeze/bundle）”“若 CCB 批准进入 shared 的最小建议集（`checkpoint-binding.ts` + type/const/validator + 版本 `checkpoint-binding/1`；`history-persistence.ts` 仅按需）”“明确不在冻结集（BIS/私有 BIS 形状、journal/ledger schema、S2 internal 模块、WP-02 读 DTO、私有实现/路径）”；列出 freeze/bundle/矩阵条目；§4 增加 Q14，§5 增加验收项，§6 增加不宣称 | §2.10、§4 Q14、§5、§6 |
| **AUD2-14** “HistoryRow/ports/refs 仅在 internal schema”表述过宽 | minor | **已按审计建议修订（文档级）**：§1 事实表拆分——`history-contract.ts` 的 `HistoryRow`/`HistoryRowDefinitionRef`/suppression/rollback/fault/pending/`OutputRef`/`RowId`/`OutputRevision`/错误码已由 `modeling/index.ts` public 导出并列入 freeze/bundle；`history-storage-mapping.ts` 显式导出并列入 freeze/bundle；`history-schema.ts`/`history-ports.ts`/`history-edit.ts`/`history-state.ts`/`history-preview.ts`/`history-undo-group.ts` 未导出、不在 freeze/bundle；删除过宽表述 | 顶部修订说明、§1、§2.10 |

> 本文件只修改了本提案自身；未修改任何代码、测试、配置、freeze packet、
> decision record、其他 WP、contract-freeze/modeling-freeze/contract-bundle
> 或 `interfaceVersion`；未运行测试、构建、真栈或发布命令；未
> commit/push/publish；未改变任何 flag/默认值。上述“已修订”仅表示文档文字
> 已按审计意见调整，不表示对应审计项已由 CCB/ARB 关闭，也不表示提案已批准
> 或冻结。
