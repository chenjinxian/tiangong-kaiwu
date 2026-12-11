# AF-1 WP-01/02/03/06 契约提案跨文档一致性审计报告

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
> 证据或客户数据。审计未修改任何提案、代码、测试、配置、冻结包或决策记录；
> 本文件是本次审计唯一写入的文件。审计未运行测试、构建、真栈或发布命令。

---

## 0. 审计范围与方法

### 0.1 审计对象（只读）

- `docs/architecture/AF-1-WP01-EXECUTION-BOUNDARY-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`

### 0.2 对照源（按需只读）

- `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`
- `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md`
- `docs/architecture/AF-0.1-OWNER-DECISION-RECORD-2026-12-11.md`
- `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`
- `docs/architecture/AIRR-P1A-HISTORY-SCHEMA-2026-12-08.md`
- `docs/architecture/AIRR-P1A-HISTORY-EDIT-2026-12-08.md`
- `docs/architecture/AIRR-P1A-PORTS-MULTIOUTPUT-2026-12-08.md`
- `docs/architecture/AIRR-P1A-PREVIEW-PLAN-2026-12-08.md`
- `docs/architecture/AIRR-P1A-UNDO-GROUP-2026-12-08.md`
- `docs/architecture/ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md`
- `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`
- `docs/architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
- `docs/architecture/EXCEPTIONS.md`（X-33、X-15）
- `luban-cad/packages/shared/src/modeling/history-contract.ts`
- `luban-cad/packages/shared/src/modeling/history-schema.ts`
- `luban-cad/packages/shared/src/modeling/history-ports.ts`
- `luban-cad/packages/shared/src/modeling/history-preview.ts`
- `luban-cad/packages/shared/src/modeling/history-undo-group.ts`
- `luban-cad/packages/shared/src/modeling/output-revision.ts`
- `luban-cad/packages/shared/src/modeling/feature.ts`
- `luban-cad/packages/shared/src/modeling/feature-executor.ts`
- `luban-cad/packages/shared/src/modeling/feature-manifest-runtime.ts`
- `luban-cad/packages/shared/src/modeling/feature-definition-v1.ts`
- `luban-cad/packages/shared/src/modeling/mate.ts`
- `luban-cad/packages/shared/src/modeling/index.ts`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `luban-cad/packages/shared/src/generated/feature-manifest.json`（仅抽查）

### 0.3 方法

1. 逐份阅读四份提案，列出其“只读事实”表、建议 DTO、错误码、版本与兼容矩阵。
2. 以 shared 源码的类型名、字段、错误码字符串、`interfaceVersion` 和导出面
   逐项对照；对不确定的字段直接查看定义处/调用处，不凭文档转述判断。
3. 对照 AF-0.1、Owner 决策队列、S2 AIRR 状态、ADR-MAP-08/09、D-02/D-03/
   D-05/D-08，检查“Owner 方向”与“AIRR/ADR/CCB 批准”的边界。
4. 检查四份提案之间的交叉引用与字段/身份/摘要语义，不把未批准内容当作已批准。
5. 本报告只给文档级审计意见；没有复跑测试或真栈，不宣称任何实现/证据状态。

### 0.4 严重度定义

- **blocking**：提案按现有写法与已实现/已批准的共享契约直接冲突，或核心
  DTO 按现有写法不可冻结/不可落地；冻结前必须修正。
- **important**：实质一致性缺口或语义分叉，需要 CCB/ARB 记录决定或修正；
  不一定是重架构问题，但冻结前应解决。
- **minor**：命名、事实表措辞、编辑性/风格问题；应修正，但不单独阻塞冻结。

---

## 1. 结论摘要

| 严重度 | 数量 | 说明 |
|---|---:|---|
| blocking | 4 | WP-02 legacy 投影误述；WP-03 端口层清单不成立；WP-06 命令信封与 ADR-MAP-09/sketch v2 撞名/分叉；WP-06 preview=commit 线形不完整且 preview 无法返回 canonical OutputRef |
| important | 8 | planDigest 范围分叉；读 DTO 缺 deferred 行/base pin/port role 来源；错误码不精确；1.91 握手兼容矩阵错误；outputRevision 语义与现有实现冲突；undo/command/journal 映射缺口；冻结导出集未枚举；DAG dirty 归属自相矛盾 |
| minor | 2 | WP-01“同一事务边界”措辞；零散命名/事实表/版本措辞 |
| **合计** | **14** | 本报告不构成对任何提案的整体通过或否决 |

**总体判断（只针对一致性）**：四份提案的架构方向与 D-02 A/D-03 A/D-05 A/
D-08 B、ADR-MAP-08 方向以及 AF-0.1 的 FZ-01/02/03/06 方向基本一致，
并且正确地没有把 S2-01..S2-06 AIRR 写成“已批准”。主要问题不是方向，
而是**对现有 shared 内部类型/字段/错误码的事实描述不准确**，以及
**WP-01/03/06 之间的 planDigest、baseRevision、端口层、preview/undo 语义尚未
收敛**。按现有写法，四份提案均不应直接进入冻结；需要先解决第 4 节的
冻结前置条件。

---

## 2. 逐条发现

### AUD-01 — WP-02 对已实现 S2-01 legacy 投影的描述与代码相反（blocking）

**文件与章节**：`docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md` §0.2 #4、§2.2、§2.3、§3.1。

**问题**：

1. WP-02 §3.1 写“`FeatureTreeEntry.id`/`stableId` 只作为 legacy read-only
   参考，不作为 `rowId`/`historyPosition`/端口身份”。这与已实现的
   `history-schema.ts` S2-01 投影相反：legacy 行/端口的 owner 明确来自
   `featureInstanceId`，否则来自 v1.87+ `stableId`；`LegacyHistoryRowV1.rowId`
   以 `legacy-feature:`/`legacy-stable:` 前缀从该 owner 派生，端口
   `featureIdKind` 可为 `legacyStableId`。也就是说，`stableId` 不是纯 display，
   它是 legacy 行/端口的**legacy owner**（仍不是 canonical `FeatureInstanceId`）。
2. WP-02 §3.1 写“单输出 feature 合成 legacy `main` port；多输出/旧特例不在首
   切片猜测”。但 `projectLegacyFeatureTree` 对所有 `rowKind === "feature"`
   的行**无条件**合成一个 `main` 端口（`legacyMainSynthesized = rowKind ===
   "feature"`）；旧 `FeatureTreeEntry` 不携带 output 数量，投影无法区分单输出
   与多输出。提案应明确“legacy entry 被假定为单输出”，而不是说会在首切片
   区分多输出。
3. WP-02 §0.2 #4 写“`FeatureTreeEntry`→`HistoryTreeRowV1` 的映射仅在
   `orderKey` 唯一全序时成立”，但 §2.3 又论证“不得把 `LegacyHistoryRowV1`
   放进 `HistoryTreeRowV1[]`，否则制造假 canonical 行”。两处自相矛盾：
   正确映射目标是 `LegacyHistoryRowV1`，不是 `HistoryTreeRowV1`。
4. 同节没有交代 legacy `status` 的映射。已实现映射为
   `suppressed → suppressed`、`status !== 0 → faulted`、否则 `active`；
   提案应引用该映射，不得另立状态语义。

**依据**：

- `luban-cad/packages/shared/src/modeling/history-schema.ts`
  - 1022-1034：`rowId` 与 port owner 只来自 `featureInstanceId` 或
    v1.87+ `stableId`；entry `id`/数组下标/`orderKey` 从不是身份。
  - 955-971：`resolveLegacyOwner` 优先 `featureInstanceId`，否则 `stableId`，
    并标注 `featureIdKind: "legacyStableId"`。
  - 973-987：`legacyRowIdOf` 使用 `legacy-feature:`/`legacy-stable:` 前缀。
  - 1134-1144：所有 `feature` 行合成 legacy `main`；sketch/plane/variable
    不合成。
  - 949-953：legacy status 映射。
- `luban-cad/packages/shared/src/modeling/history-contract.ts` 29-30、
  367-381：canonical `HistoryRow.rowId` 是不透明文档作用域身份，不能由
  `FeatureTreeEntry.id` 派生；legacy rowId 是另一投影，两者不能混同。
- `luban-cad/packages/shared/src/modeling/history-schema.ts` 298-312：
  `LegacyHistoryRowV1` 是独立读形状，不是 `HistoryRow`。

**建议修复**：

- 把 §3.1 改为：`FeatureTreeEntry.id` 从不是身份；legacy owner 为
  `featureInstanceId` 或 `stableId`；legacy `rowId` 是 `legacy-*` 前缀的
  投影身份，不是 canonical `RowId`；端口 owner 可为 `legacyStableId`。
- 明确 legacy entry 假定为单输出；合成 `main` 的 revision=1 只是读时占位，
  不是持久 revision，不得作为当前 pin 消费。
- 把 §0.2 #4 的 `HistoryTreeRowV1` 改为 `LegacyHistoryRowV1`，并在 §3.2
  声明 canonical/legacy 两种 rowId 不得互相转换。
- 引用 S2-01 status 映射，不新增状态码。

---

### AUD-02 — WP-03“三个层次”清单不成立：现有端口形状至少六种，且 role/kind/cardinality/revision 未统一（blocking）

**文件与章节**：`docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md` §0.1、§0.2 #1、§1、§2.4。

**问题**：

WP-03 声称统一“定义层 `FeatureOutputPort` / 运行时层 `OutputRef` / 读投影层
`HistoryPortV1`”三个层次，并“不新增第四套 `FeaturePort` 运行时形状”。
但 shared 中实际存在的端口/输出形状至少包括：

1. Manifest 输出：`FeatureManifestOutputV1 { portId, kind: "body" | "sheet" |
   "curve" | "plane", cardinality: "one" | "many" }`，**无 role、无 revision**。
2. S5-03 定义投影（internal）：`FeatureDefinitionPortV1 { portId, kind:
   FeatureDefinitionOutputKind, cardinality: "one" | "many", role:
   "main" | "additional" }`，**有 role**，但未从 `modeling/index.ts` 导出。
3. `feature.ts` `FeatureOutputPort { portId, kind: BodyKind, bodySet:
   {min,max}, revision: OutputRevisionRule }`，**无 role**。
4. 参考执行器 `EvaluatedOutputRef { featureId: string, rowId: string, portId,
   outputRevision: string, kind: BodyKind, ... }`（public export），
   revision 是字符串。
5. `history-contract.ts` `OutputRef { scope, featureId: FeatureInstanceId,
   portId, outputRevision: OutputRevision（正整数）, kind, ... }`。
6. `history-schema.ts` `HistoryPortV1 { featureId, featureIdKind, portId,
   revision: OutputRevision, kind, cardinality, role }`。

因此提案的“三层”既漏掉 manifest 与 S5-03（真正的声明/定义层），也漏掉
public 的参考执行器。更具体地：

- **role 来源缺失**：`FeatureOutputPort` 没有 role；manifest 输出没有 role；
  只有 internal `FeatureDefinitionPortV1` 由单输出/`portId === "main"` 推导
  role。WP-03 §2.4 要求多输出“每个 output 显式声明 port”，但没有说 role
  由哪一层声明/持久化。
- **kind 词表不一致**：manifest/S5-03 用 `"body"/"sheet"/"curve"/"plane"`；
  `BodyKind` 用 `"solid"/"sheet"/"wire"/"curve"/"point"/"plane"/
  "mateConnector"/"composite"`。提案没有给出 `body → solid` 等映射规则。
- **cardinality 词表不一致**：manifest/S5-03 用 `"one"|"many"`；
  `FeatureOutputPort` 用 `bodySet {min,max}`；`HistoryPortV1` 用
  `{min,max|null}`。这不是“同一字段换名”，而是三种语义/编码。
- **revision 域不一致**：`FeatureOutputPort.revision` 是生成策略；
  `EvaluatedOutputRef.outputRevision` 是字符串（`revN` / `ca:<hash>` /
  `v<def>.p<params>`）；`OutputRef.outputRevision`/`HistoryPortV1.revision`
  是 1..2_147_483_647 的正整数。WP-03 只描述了“策略 vs 数值”的两层，
  没有描述参考执行器的字符串域。

**依据**：

- `luban-cad/packages/shared/src/modeling/feature-manifest-runtime.ts`
  126-131（`FEATURE_OUTPUT_KINDS`）、317-321（`FeatureManifestOutputV1`）。
- `luban-cad/packages/shared/src/modeling/feature-definition-v1.ts`
  16-17、38-47、179-189（manifest 词表 + role）、655-670（role 推导）。
- `luban-cad/packages/shared/src/modeling/feature.ts` 167-185
  （`OutputRevisionRule`/`FeatureOutputPort`）。
- `luban-cad/packages/shared/src/modeling/feature-executor.ts` 1407-1418
  （`EvaluatedOutputRef.outputRevision: string`）、2673-2708
  （字符串 revision 生成）。
- `luban-cad/packages/shared/src/modeling/history-schema.ts` 251-273
  （`HistoryPortV1`/`HistoryTreeRowV1`）。
- `luban-cad/packages/shared/src/modeling/index.ts` 823
  （`feature-executor` 已 public 导出）、839（`history-contract` 已 public 导出）。
- `luban-cad/packages/shared/src/generated/feature-manifest.json`：21/21 输出为
  `{portId:"main", kind:"body", cardinality:"one"}`（抽查，全清单无 role）。

**建议修复**：

- 把 §1 的“现状”清单扩展为全部六种（或明确声明哪些是 target 三层、哪些是
  legacy/internal adapter），并给出逐字段映射表：portId/kind/cardinality/
  role/revision 的来源与转换。
- 明确多输出 role 的权威：是 `FeatureDefinitionPortV1`（S5-03）还是新的
  definition 字段；若沿用 S5-03，需将其列入导出/冻结集或定义读投影。
- 明确 `body`/`sheet`/`curve`/`plane` 与 `BodyKind` 的映射；未知值 fail-closed。
- 明确 `"one"|"many"`、`bodySet {min,max}`、`{min,max|null}` 的等价/迁移规则。
- 增加“参考执行器字符串 revision → canonical 正整数 revision”的显式适配器；
  否则“不新增第四套”的结论不成立。

---

### AUD-03 — WP-06 `baseRevision`/actor/groupId 与 ADR-MAP-09 及 sketch v2 同名异义（blocking）

**文件与章节**：`docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md` §2.1、§2.3。

**问题**：

WP-06 的 `FeatureOpCommandV1` 使用 `baseRevision: number`（注释为
“Base ordered-history revision”）、`baseJournalSeq?: number`、可选
`groupId`、客户端 `actor`。这与既有已批准方向的字段名/语义不一致：

1. ADR-MAP-09 §2.2 的 `CommandEnvelope` 定义
   `baseRevision: SourceToken {changesetId, journalSeq, sessionId, branchId}`。
   WP-06 把同名 `baseRevision` 定义为有序历史 revision 数字，且只可选
   `baseJournalSeq`，缺少 changeset/branch/session 等 token 组成。
2. 现有 `SketchEditRequestV2` 已有 `baseRevision: SketchRevision`（per-sketch
   内容 revision）、`baseDesignHash`、`baseJournalSeq`。同一字段名
   `baseRevision` 在 sketch v2、ADR-MAP-09、WP-06 三处分别为
   `SketchRevision`、`SourceToken`、ordered-history number。
3. ADR-MAP-09 注释 `actor` 为“服务端从认证 SessionContext 派生”，并明确
   客户端提交的 actor 仅作关联信息；WP-06 的 `actor` 是客户端命令信封的
   必填字段，未声明“服务端必须派生/覆盖”。这会被读成客户端可决定归因。
4. ADR-MAP-09 明确 `groupId` 由服务端在受理时绑定，重试回显同一组；WP-06
   的 `groupId` 是可选客户端字段，且没有说明服务端绑定/拒绝规则。
5. `applyFeatureOp` 已有 `sessionId` 参数，`FeatureOpCommandV1.actor.sessionId`
   再带一次，但两者关系未定义；`baseJournalSeq` 可选又与 S2-05
   `HistoryPreviewBaseV1.journalSeq` 必填不一致。

**依据**：

- `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`
  41-55（`SourceToken`/`CommandEnvelope`）、68-70（actor 由服务端派生、
  groupId 服务端绑定、已提交重试返回原 receipt）、85-89（一组多物理事务）。
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
  2165-2178（`SketchEditRequestV2` 的 `baseRevision: SketchRevision`、
  `baseDesignHash`、`baseJournalSeq`）、2859（`applyFeatureOp` 签名）。
- `luban-cad/packages/shared/src/modeling/history-preview.ts` 230-238
  （S2-05 base 的 `revision`/`journalSeq`/`rowsHash` 均为必填）。
- WP-06 §2.1（本提案）。

**建议修复**：

- 在 CCB/ARB 记录单一命名方案：例如 `baseHistory: {revision, journalSeq,
  rowsHash}`（WP-06/有序历史）与 `sourceToken: {changesetId, journalSeq,
  sessionId, branchId}`（ADR-MAP-09）分开命名；明确与 `SketchRevision`
  的关系，避免三个 `baseRevision`。
- 声明 `actor` 必须由服务端从认证上下文派生/覆盖，客户端字段只作关联；
  或从命令信封中移除 `actor`，只保留服务端 receipt 的 actor。
- 声明 `groupId` 由服务端受理时绑定，客户端不得决定；重试回显同一组。
- 明确 `baseJournalSeq` 缺失时的 fail-closed 规则，及与 S2-05
  `journalSeq` 必填的关系。
- 给出 `applyFeatureOp` 与 `applySketchEdit` 在同一组语义下的映射/共存
  方案，避免第二套 base/撤销语义。

---

### AUD-04 — WP-06 preview=commit 的线形不完整；preview 按提案规则无法返回 canonical `OutputRef`（blocking）

**文件与章节**：`docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md` §0.2 #3、§1、§2.2、§2.3。

**问题**：

1. 提案要求 preview 与 commit 返回同一 canonical `planDigest`、一致的
   `outputs/affected/warnings`；但 §2.2 只给 `FeatureOpResult` 增加
   optional 字段（命名 `FeatureOpResultV2`），没有给 `PreviewResult` 定义
   任何 additive 字段。现有 `PreviewResult` 只有
   `{ok, error?, affected, preview?, previewError?}`，没有 `planDigest`、
   `outputs`、`receipt`、`warnings`；`previewFeatureOp` 签名也未带
   `FeatureOpCommandV1`。因此“preview 返回同一 planDigest”在 wire 上不存在。
2. 提案要求 `outputs` 必须是 canonical `OutputRef`（`featureId` 为
   `FeatureInstanceId`）；同时要求 preview 零副作用、不分配持久 ID。
   对新建特征，preview 既未分配 `FeatureInstanceId`，就无法构造合法的
   canonical `OutputRef`。这不是措辞问题，而是 preview 结果类型的硬冲突。
3. `AffectedRowV1` 与 `FeatureOpReceiptV1` 在 `luban-cad/packages/shared/src`
   与 `docs/`（除 WP-06 提案文本本身外）均无定义；WP-06 没有给出字段。
   现有 `PreviewResult.affected` 是 `Array<{featureId: string; status: number}>`，
   与提案的 `AffectedRowV1[]` 不是同一形状，“preview/commit 一致”无法落地。
4. `FeatureOpGroupResult`（C7）的 `results` 使用旧 `FeatureOpResult`；
   若组结果的 receipt 要包含 per-op `opId/planDigest`，也需要明确升级为
   V2，但提案未说。

**依据**：

- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
  1627-1634（`PreviewResult`）、2870（`previewFeatureOp` 签名）、
  1591-1604（`FeatureOpResult`/`FeatureOpGroupResult`）、
  1578-1588（`SketchFeatureOpResultV2`，已有 `idMap` 模式可参考）、
  2165-2178（`SketchEditRequestV2`/`draftKey` 先例）。
- `luban-cad/packages/shared/src/modeling/history-contract.ts` 285-294
  （`OutputRef.featureId: FeatureInstanceId`）、62-64（只有 MS naming service
  可以分配 `FeatureInstanceId`）。
- `luban-cad/packages/shared/src/modeling/history-preview.ts` 341-351、
  380-386（plan/receipt 需要 planDigest/base/summary）。
- 全仓检索：`AffectedRowV1`/`FeatureOpReceiptV1` 仅出现在 WP-06 提案文本
  （`docs/architecture/AF-1-WP06-...`），shared 无定义。

**建议修复**：

- 新增 `PreviewResultV2`（或等价）并定义：`planDigest`、与 commit 对齐的
  `affected`、`outputs`、`warnings/diagnostics`、`receipt`；`previewFeatureOp`
  增加 command/plan 入参。
- 定义 preview 专用输出形状（draft port refs / 无 `FeatureInstanceId` 的
  preview refs）或明确“preview 只返回 plan/ports 摘要，不返回 canonical
  `OutputRef`”；commit 时用 `draftKey → FeatureInstanceId/OutputRef` 映射。
- 明确定义 `AffectedRowV1`、`FeatureOpReceiptV1` 的字段；若 receipt 是
  command receipt，则引用 ADR-MAP-09 `CommandReceipt` 的
  status/physicalTxnRefs/affectedOutputRefs 等，不要另立同名不同义的 receipt。
- 明确 `FeatureOpGroupResult.results` 是否升级为 V2，以及 per-op
  opId/planDigest 的位置。

---

### AUD-05 — WP-01 与 WP-06 的 planDigest 输入范围互相分叉，S2-05 现有 digest 不含 pins（important）

**文件与章节**：`docs/architecture/AF-1-WP01-EXECUTION-BOUNDARY-PROPOSAL-2026-12-11.md` §0.2 #3、§2.2、§4 Q2；`docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md` §2.3 #6、§4 Q2。

**问题**：

- WP-01 建议 `planDigest` 覆盖 base（revision/journalSeq/rowsHash）、有序
  rows、intent/params envelope、**kernel/solver/config pins**。
- S2-05 现有 `HistoryPreviewPlanV1.planDigest` 的实际 canonical 输入是
  `{schemaVersion, base, intent, rows, order, summary}`，**不含**
  kernel/solver/config pins；且 `summary` 是输入的一部分，WP-01 的清单未提。
- WP-06 又说 preview/commit 与 S2-05 共享同一摘要语义，并且“同一操作只能
  有一个 canonical digest，不得双 digest 并存”。
- 三者不能同时成立：要么扩展 S2-05 的 plan schema/digest 输入（改变内部
  版本），要么定义更宽的 `FeatureOpPlanV1` 并禁止把 S2-05 digest 当作
  commit digest；提案没有选定，只把问题留给 CCB。
- 另外，WP-01 §2.2 用 `insert/delete/reorder/rollback/suppress/unsuppress/
  fault/pending` 概括 intent，而 S2-05 的实际 intent 名是
  `rollback-clip`/`set-fault`/`clear-fault`/`set-pending`/`clear-pending`
  等。若 canonical digest 用 intent 名称，这种概括会造成不同 canonical JSON。

**依据**：

- `luban-cad/packages/shared/src/modeling/history-preview.ts` 1357-1382
  （`planDigestOf` 的实际输入）、341-351（plan 形状）、273-303（intent 词表）。
- `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`
  182-183（推荐解要求 config/kernel/solver 版本进入 digest）。
- WP-01 §2.2、§4 Q2；WP-06 §2.3 #6、§4 Q2（本提案）。

**建议修复**：

- 由 CCB/ARB 出具单一决定：planDigest 的 canonical 输入白名单、intent
  词表、是否包含 pins/summary、schemaVersion 是否 bump。
- 若扩展 S2-05：同步更新 `history-preview.ts` 的内部 schema 版本、digest
  公式与测试；若另立 `FeatureOpPlanV1`：明确其与 S2-05 plan 的映射，并
  禁止把两者互相冒充。
- 在 WP-01 与 WP-06 中引用同一决定，不要各自保留不同推荐。

---

### AUD-06 — WP-02 读 DTO 不能表示 deferred canonical 行，且缺 base pin、port role/cardinality 来源与 mixed 排序规则（important）

**文件与章节**：`docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md` §2.2、§3.1、§3.2、§4.2。

**问题**：

1. **deferred canonical 行不可表示**：`HistoryTreeRowV1.row` 的类型是
   `S2HistoryRow`，只允许 feature/sketch/plane/variable 四类；其余五类
   （queryVariable/compositePart/derived/mateConnector/directEdit）是显式
   deferred。`parseHistoryTreeRowV1` 遇到 deferred kind 会以
   `history-schema/unsupported-row-kind` fail-closed。WP-02 的
   `HistoryTreeReadResultV1` 没有 deferred 区域/诊断策略；若按类型实现，
   含 deferred 行的 canonical 文档只能整树失败（或被实现者静默丢弃），
   但 WP-02 没有声明采用哪种策略。AF-0.1 要求“显式 deferred、不静默丢弃”，
   至少需要可区分的诊断/表示；当前提案没有给出。
2. **缺 base pin**：返回类型没有 `revision`/`journalSeq`/`rowsHash` 或读
   token。WP-06 的 `baseRevision` 需要客户端提供有序历史 base；若
   `getHistoryTree` 不返回 base，客户端只能从别的读面猜/取，读 DTO 不是
   自描述快照。
3. **port role/cardinality 来源未定义**：`HistoryRow.outputs` 只有
   `portId/output/validity`，没有 role/cardinality；`FeatureOutputPort`
   没有 role；S2-02 多输出需要显式 `HistoryMultiOutputPortSpecV1`。读 RPC
   必须说明 role/cardinality 从 definition/manifest 还是持久 port 记录来，
   否则 `HistoryPortV1` 无法生成。
4. **mixed 排序规则不足**：canonical `historyPosition` 与 legacy
   `LegacyHistoryRowV1.historyPosition` 都是 1-based rank，但来源不同；
   WP-02 只说“按 historyPosition 合并，冲突 fail-closed”，没有定义
   legacy 行在 mixed 文档中的重新编号/排除规则。

**依据**：

- `luban-cad/packages/shared/src/modeling/history-schema.ts` 80-103
  （四类/五类 deferred）、267-273（`HistoryTreeRowV1.row: S2HistoryRow`）、
  711-732（`parseHistoryTreeRowV1` 调用 `assertS2HistoryRowKind`）、
  780-845（整树验证）。
- `luban-cad/packages/shared/src/modeling/history-contract.ts` 324-331
  （`HistoryRowOutputRef` 无 role/cardinality）。
- `luban-cad/packages/shared/src/modeling/history-ports.ts` 169-183
  （`HistoryMultiOutputPortSpecV1` 需要显式 role/cardinality）。
- `luban-cad/packages/shared/src/modeling/history-preview.ts` 230-238
  （base 的 revision/journalSeq/rowsHash）。
- WP-02 §2.2（本提案）。

**建议修复**：

- 在返回类型中增加 `deferredRows`（typed 或 opaque）和/或明确整树
  fail-closed 的稳定诊断码；不得静默丢弃。
- 增加 `base: {revision, journalSeq, rowsHash}` 或等价 read token，并说明
  它是只读快照 pin，不触发 rebuild。
- 明确 `ports` 的生成来源（definition/S5-03/manifest/持久行），并把
  role/cardinality 的来源写入 WP-03 的端口层契约。
- 定义 mixed 文档的合并规则（例如 legacy 行只补 canonical 缺失项；位置
  冲突 fail-closed 并给出稳定码）。

---

### AUD-07 — 错误码表误引/近似重复既有码，会产生第二套 wire 词表（important）

**文件与章节**：`docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md` §4.1；`docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md` §2.4。

**问题**：

- WP-02 把重复 rowId 的码写成 `history/duplicate-row`（提案）。现有码是
  `history/duplicate-row-id`；再新增 `history/duplicate-row` 会形成近似
  重复的 wire 词表。
- WP-02 把 `history/duplicate-position` 标成“提案”，但该码已存在于
  `HistoryContractErrorCode`，不是新码。
- WP-02 把端口单生产者冲突写成 `history/duplicate-port-producer`（称
  “既有 S2-01 码”），实际 S2-01 码是
  `history-schema/duplicate-port-producer`；前缀不是可选项。
- WP-03 写“拒绝（`multiple-main-ports`）”，但 shared 里已有两个不同命名
  空间的同概念码：`history-schema/multiple-main-ports`（S2-02）与
  `feature-definition/multiple-main-ports`（S5-03）。裸写
  `multiple-main-ports` 无法确定归属。
- WP-02 新提议 `history/schema-unsupported`，与既有 `history-schema/*`
  命名空间不一致；若冻结会再分叉一类。

**依据**：

- `luban-cad/packages/shared/src/modeling/output-revision.ts` 23-67
  （`history/duplicate-row-id`、`history/duplicate-position` 等）。
- `luban-cad/packages/shared/src/modeling/history-schema.ts` 151-164
  （`history-schema/duplicate-port-producer`、`history-schema/multiple-main-ports`）。
- `luban-cad/packages/shared/src/modeling/feature-definition-v1.ts` 112-126
  （`feature-definition/multiple-main-ports`）。
- `luban-cad/packages/shared/src/modeling/history-ports.ts` 145-150
  （`history-schema/port-role-conflict` 等）。

**建议修复**：

- 采用精确既有码：`history/duplicate-row-id`、`history/duplicate-position`、
  `history-schema/duplicate-port-producer`、`history-schema/multiple-main-ports`。
- 新增码统一到既有命名空间（如 `history-schema/unsupported-schema-version`），
  并在提案中列“新增 vs 复用”两栏。
- 在冻结前由 CCB 出具单一错误码词表；增加跨模块码字符串一致性检查。

---

### AUD-08 — 1.91 兼容矩阵与 `isVersionCompatible` 握手不一致；1.90 冻结仍是待决 CCB 事项（important）

**文件与章节**：`docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md` §3.3、§6；`docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md` §3；`docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md` §3。

**问题**：

- WP-02/WP-06 的兼容矩阵都有“旧 backend + 新客户端 → 新方法不存在 →
  客户端回退旧方法”。但 `LubanFeatureRpcInterface` 的握手是 iTwin
  `RpcInterface.isVersionCompatible(backend, frontend)`：同 major 且
  backend minor ≥ frontend minor。按现有口径，1.89 backend 不能服务
  1.90 web；1.90 backend 可服务 1.89 web。因此 1.90 backend 不能服务
  1.91 web，“旧 backend + 新客户端”不是“方法不存在可回退”的场景，而是
  握手失败。可回退的场景只应是“1.91 backend 已存在但新方法/能力被 flag
  关闭”。
- WP-02 §6 写“1.90.0 已处于‘只减不增’方向（DQ-01）”；WP-03 §3、WP-06 §3
  写“1.90 只减不增”。DQ-01 是 CCB 决策，当前 1.90.0 仍是工作树、
  CCB 未签字、未发布、未启用；“只减不增”在 DQ-01 记录前只是提案规则，
  不是已生效冻结。
- 三个提案的矩阵应明确 1.91 backend 对 1.90 web 的兼容行，以及新方法
  default-off/不可用时的行为。

**依据**：

- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` 353-355
  （1.89/1.90 握手语义）、2824（`interfaceVersion = "1.90.0"`）。
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md` 第 29 行
  （1.90.0 工作树、CCB 未签字、未发布、未启用）。
- `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md` DQ-01
  （250-280：签收/内容冻结仍待 CCB）。
- WP-02 §3.3/§6、WP-03 §3、WP-06 §3（本提案）。

**建议修复**：

- 重写兼容矩阵为：
  - 1.91 backend + 1.90 web：旧方法/字段逐字兼容；
  - 1.91 backend + 1.91 web：新方法 default-off/不可用/启用三态；
  - 1.90 backend + 1.91 web：握手不兼容，客户端必须显式提示升级；
  - 1.91 web + 1.91 backend 但方法关闭：显式 capability/flag 不可用，不猜。
- 把“1.90 只减不增”改写为“若 DQ-01 按推荐签收则 1.90 只减不增；本提案
  不依赖该签收，所有新增字段均按 1.91 提案”。

---

### AUD-09 — WP-03 `outputRevision` 语义与参考执行器、现有可选 pin 规则及 X-33 粒度冲突（important）

**文件与章节**：`docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md` §1、§2.3、§2.7。

**问题**：

1. 提案说 `outputRevision` 是“正整数、每逻辑输出单调递增、不是内容哈希”。
   现有 public 参考执行器 `EvaluatedOutputRef.outputRevision` 是字符串：
   `increment-per-evaluation` → `featureId:portId:revN`；
   `content-addressed` → `featureId:portId:ca:<hash>`；
   `stable-per-version` → `featureId:portId:v<def>.p<params>`。其中
   content-addressed 的值包含内容哈希，stable/content-addressed 在重复求值时
   返回**同一** revision：是“非递减”，不是严格递增。提案未定义从字符串到
   正整数 `OutputRevision` 的适配器，也未说明策略到数值的映射。
2. 提案说“读取/消费必须 pin revision；缺失/不匹配 fail-closed”。但
   `history-contract.ts` 的 `HistoryRowInputRef.expectedOutputRevision` 是
   可选的，并明确“omitted means same ordered evaluation”。若把“必须 pin”
   解释为所有消费者，便与已实现的 canonical 契约冲突；若只指跨行/外部消费，
   应显式限定。
3. X-33 interim 是“文档级单调 sequence + 每 Feature 最近成功求值 revision”，
   只有隐式 `main` 端口；WP-03 提议“每个逻辑输出（scope+featureId+portId+
   instancePath）单调递增”。迁移不能只做 id-map 就“语义不变”：多输出时
   per-Feature revision 需拆成 per-port revision，旧 binding 必须 fail-closed。

**依据**：

- `luban-cad/packages/shared/src/modeling/output-revision.ts` 90-107
  （正整数 `OutputRevision`）、125-151（严格 parser）。
- `luban-cad/packages/shared/src/modeling/feature-executor.ts` 1407-1418、
  2673-2708（字符串 revision 与三种策略）。
- `luban-cad/packages/shared/src/modeling/history-contract.ts` 306-322
  （`expectedOutputRevision?` 可选、同序求值省略规则）。
- `docs/architecture/EXCEPTIONS.md` 第 44 行（X-33：每 Feature 最近成功
  revision、只有隐式 main port）。
- WP-03 §2.3/§2.7（本提案）。

**建议修复**：

- 定义 canonical 正整数字段与执行器字符串 revision 的显式适配/迁移规则；
  明确 `content-addressed`/`stable-per-version` 何时推进数值。
- 把“单调递增”改为“单调非递减（同一逻辑输出；具体推进由策略决定）”，
  或在契约中强制每次求值递增并废弃 stable/content-addressed 的复用语义
  （二选一并记录）。
- 把“必须 pin”限定为跨行/跨版本/外部消费；保留同序求值省略 pin 的既有规则。
- 写入 X-33 per-Feature→per-port 的迁移/id-map/fail-closed 规则；多输出前
  不宣称严格 FeaturePort。

---

### AUD-10 — WP-06 的 undo/command/journal 权威与 C7/S2-06/ADR-MAP-09 未对齐（important）

**文件与章节**：`docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md` §1、§2.1、§2.4。

**问题**：

1. **C7 与 S2-06 两套组语义未收口**：现有 `applyFeatureOps`/`FeatureOpGroupResult`
   是 v1.86 的产品 RPC 切片，注释明确“all members share one native undo
   operation”；ADR-MAP-09 允许“一组多物理事务”，S2-06 `UndoGroupV1` 的组
   模型按 `opId/planDigest` 聚合多个成员。WP-06 只给 C7 结果加 optional
   字段，没有说明 C7 是成为新组的 transport、还是保留为 legacy adapter、
   还是被 CommandJournal 包装；这有形成两套 group 权威的风险。
2. **owner 字段不可构造**：WP-06 `actor.briefcaseId?: string` 可选；S2-06
   `UndoGroupOwnerV1` 的 `briefcaseId` 必填。若命令不带 briefcaseId，
   无法生成合法的 undo group owner。
3. **groupId 可选 vs 一次动作一组**：AF-0.1 D-FZ-06 与 ADR-MAP-09 说一次已
   提交用户动作对应一个 operation group；WP-06 的 `groupId?` 可选，未定义
   无组命令（system/内部）与用户命令的区分。
4. **字段名误述**：WP-06 §1 写 S2-06 members 为
   “opId/planDigest/kind/owner/base/reversible/receiptKey”；实际字段是
   `ownerUserId` 与 `receiptIdempotencyKey`。
5. **receipt 形状**：WP-06 说 receipt 含
   `planDigest/base/opId/groupId/idempotencyKey/summary`；ADR-MAP-09
   `CommandReceipt` 还要求 `status`（accepted/committed/rejected/failed/
   cancelled）、`journalSeq`、`physicalTxnRefs[]`、`childOpReceipts[]`、
   `affectedFeatureIds[]`、`affectedOutputRefs[]`、`resultRevision?`、
   `changesetId?`。若 `FeatureOpReceiptV1` 是 command receipt，则字段不足；
   若是 plan receipt，应明确它是 child receipt 并引用 command receipt。
6. **幂等重试规则**：WP-06 写“同 key + 同 base + 同 payload 返回同一
   receipt”；ADR-MAP-09 明确“已提交命令的合法重试即使较晚到达也返回原
   receipt，不错误地按 stale-base 再执行”。按 WP-06 的“同 base”条件，
   base 前进后的合法重试可能被 stale 拒绝，与已批准方向相反。

**依据**：

- `luban-cad/packages/shared/src/modeling/history-undo-group.ts` 215-220
  （owner 必填 briefcaseId）、230-248（`ownerUserId`/`receiptIdempotencyKey`）、
  259-272（groupId 必填）。
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` 1595-1604
  （C7 group result）、2865（`applyFeatureOps`）。
- `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`
  57-70（CommandReceipt/actor/groupId/idempotency）、85-89（一组多物理事务）。
- `docs/architecture/AF-0.1-OWNER-DECISION-RECORD-2026-12-11.md` 125-151
  （FZ-06 方向）。
- WP-06 §1/§2.1/§2.4（本提案）。

**建议修复**：

- 明确 C7 `applyFeatureOps` 与新 CommandJournal/UndoGroup 的关系：是新组的
  transport、包装层还是 legacy adapter；若保留 C7，更新其“一 native undo”
  的注释/契约，或将其标记为 legacy 只读/默认 off。
- 使 `briefcaseId` 对可进入 undo 组的命令必填，或定义从 session/租约派生
  的规则。
- 由服务端绑定 `groupId`；对用户可见命令要求恰一组，对 system/内部命令
  提供显式 `userVisible: false` 语义。
- 修正 S2-06 字段名；定义 `FeatureOpReceiptV1` 与 `CommandReceipt` 的层级
  关系（command receipt vs plan child receipt），补齐状态/物理事务/受影响
  输出字段。
- 幂等优先级：先按 `idempotencyKey + payloadHash` 查已提交 receipt，命中
  则返回原 receipt；不要用“同 base”作为已提交重试的前置条件。

---

### AUD-11 — 冻结导出集未枚举：`HistoryTreeRowV1`/`HistoryPortV1` 的传递类型与 receipt base 未列入（important）

**文件与章节**：`docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md` §0.2 #3、§7 Q5；`docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md` §3、§4 Q7；`docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md` §2.2。

**问题**：

- WP-02 说“`HistoryTreeRowV1` 在 CCB 批准后仅作为读面导出”，但其定义引用
  `S2HistoryRow`、`HistoryPortV1`；`HistoryPortV1` 又引用
  `HistoryPortFeatureIdKind`、`HistoryPortRole`、`HistoryPortCardinalityV1`；
  `LegacyHistoryRowV1` 又引用 `LegacyHistoryFeatureOwner`。这些类型当前都
  未从 `luban-cad/packages/shared/src/modeling/index.ts` 导出。只导出
  `HistoryTreeRowV1` 会留下未导出的传递类型，public 类型面不闭合；消费者
  无法命名/校验这些类型，若在 public 模块重声明又会形成第二套形状。
- 若选择重声明，可能形成第二套形状；若选择导出内部模块，又会把校验函数/
  内部实现暴露出去。提案没有列出冻结集，也没有说导出路径。
- WP-06 的 `FeatureOpReceiptV1` 若包含 `base`，很可能引用 S2-05
  `HistoryPreviewBaseV1`（internal），同样需要导出或定义 public base 类型。
- WP-03 若导出 `HistoryPortV1` 或另立 `FeaturePortReadV1`，也必须列出
  `HistoryPortRole`/cardinality/featureIdKind 等传递类型。

**依据**：

- `luban-cad/packages/shared/src/modeling/history-schema.ts` 251-273、
  298-312（类型引用关系）。
- `luban-cad/packages/shared/src/modeling/index.ts` 839（只导出
  `history-contract`；未导出 `history-schema`/`history-ports`/
  `history-preview`/`history-undo-group`）。
- `luban-cad/packages/shared/src/modeling/history-preview.ts` 230-238
  （`HistoryPreviewBaseV1` 是 internal）。
- WP-02 §7 Q5、WP-03 §4 Q7、WP-06 §2.2（本提案）。

**建议修复**：

- 列出精确冻结集：模块路径、每个 type/const、是否导出校验函数、版本 bump、
  freeze/bundle 条目；明确“只导出读类型 + 纯 parser，不导出内部实现”。
- 若 `HistoryTreeReadResultV1` 引用 internal `HistoryTreeRowV1`，考虑定义
  public read DTO 镜像/重命名，避免把 S2-01 内部形状直接变成跨仓事实源。
- 为 `FeatureOpReceiptV1.base` 定义 public base 类型或明确复用 S2-05 并
  导出 `HistoryPreviewBaseV1`。

---

### AUD-12 — WP-01 对 dirty closure 归属自相矛盾，存在第二 dirty 权威风险（important）

**文件与章节**：`docs/architecture/AF-1-WP01-EXECUTION-BOUNDARY-PROPOSAL-2026-12-11.md` §2.5、§4 Q5。

**问题**：

- §2.5 写 DAG“可以/必须：……计算 dirty/affected 闭包与失效传播”。
- §4 Q5 又问“dirty closure 是否由 DAG 还是 evaluator 计算；如何证明不重排
  执行”。
- D-03 A 与 AF-0.1 D-FZ-01 的已批准方向是：DAG 只做依赖合法性/cycle/前向边/
  dirty 传播/失效；执行顺序是 `historyPosition`。如果 DAG 与 evaluator 都
  计算 dirty，就是第二 dirty 权威；如果 evaluator 也决定 dirty，则与 D-03
  冲突。提案应明确“DAG 计算 dirty/affected；evaluator 只消费该闭包并做
  重建/求值”，或明确二者边界（例如 DAG 负责依赖 dirty，evaluator 负责
  rebuild closure，但不得改变语义），不能同时保留“DAG 必须”和“待定”。

**依据**：

- `docs/architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md` 第 81 行
  （D-03 A：history-ordered；DAG 只校验/失效）。
- `docs/architecture/AF-0.1-OWNER-DECISION-RECORD-2026-12-11.md` 44-66
  （D-FZ-01：DAG 仅依赖合法性/cycle/前向边/dirty 传播/失效）。
- `docs/architecture/ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md`
  41-43（historyPosition 执行；DAG 只用于依赖/cycle/dirty/失效/显示）。
- WP-01 §2.5/§4 Q5（本提案）。

**建议修复**：

- 改成单一权威表述：DAG 负责 dependency dirty/invalidations；evaluator
  按 `historyPosition` 消费 dirty 集合并求值；任何 evaluator 自行推导
  dirty 的路径必须删除或登记为 legacy adapter。
- 把 §4 Q5 改为“如何证明 evaluator 不重排/不自行推导 dirty”，而不是
  “由谁计算 dirty”。

---

### AUD-13 — WP-01“同一事务边界”措辞与 WP-06/ADR-MAP-09 的多物理事务组冲突（minor）

**文件与章节**：`docs/architecture/AF-1-WP01-EXECUTION-BOUNDARY-PROPOSAL-2026-12-11.md` §2.3。

**问题**：

WP-01 §2.3 写“输出写回与 undo/journal 在同一事务边界内（与 WP-06 协同）”。
WP-06 §2.4 写“一组可含多个 FeatureOp/物理事务”；ADR-MAP-09 §2.4 明确
“不强制一组一个事务”。如果“同一事务边界”被读成同一 native
`BriefcaseTxns`，则与已批准方向冲突；如果指同一逻辑 operation group，则
措辞应改为“同一逻辑组/原子边界，可跨多个 native txn”。

**依据**：

- WP-01 §2.3（第 113 行）。
- WP-06 §2.4。
- `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`
  85-89。

**建议修复**：改为“同一逻辑 operation group/原子边界；native txn 是物理
通道，可一组多 txn，按 ADR-MAP-09”。

---

### AUD-14 — 零散命名/事实表/版本措辞问题（minor）

**文件与章节**：WP-02 §1、§2.2、§6；WP-03 §3；WP-06 §2.2、§3；WP-01 §2.6。

**问题**：

1. WP-02 §1 写“S2 模块不导出、无 RPC/UI”。这过于宽泛：
   `history-contract.ts`（`HistoryRow`/`OutputRef`/`RowId`/错误码）已由
   `modeling/index.ts` 第 839 行 public 导出；不导出的是 S2-01/03/04
   的 `history-schema.ts`/`history-edit.ts`/`history-state.ts` 等 schema 模块。
   应区分“canonical history-contract 已导出”与“S2 schema 模块未导出”。
2. WP-02 §2.2 的 `schemaVersion: "history-tree-read/1"` 与现有
   `HISTORY_TREE_SCHEMA_VERSION = "map-history-tree-schema/1"` 命名风格
   不一致；若这是新的 wire schema，应说明与内部 schema 的关系/版本列车。
3. WP-06 §2.2 把结果类型命名为 `FeatureOpResultV2`，但又说“保留现有 union、
   增加 optional detail”。如果目标是 additive 扩展现有 `FeatureOpResult`，
   应明确是“扩展同名类型”还是“新类型别名”，避免消费者误以为要迁移返回
   类型名。
4. WP-06 的 `expectedPlanDigest?: string` 未约束格式（S2-05 digest 是
   `sha256:<64 lowercase hex>`）；`baseRevision: number` 未约束
   non-negative safe integer 或与 S2-05 revision 的同一域。
5. WP-01 §2.6 的 compatibility adapter “登记”未指定登记位置/格式
   （EXCEPTIONS、ADR-MAP-08 appendix 或私有仓）；应指定唯一登记处。
6. WP-03 §3 写“旧客户端忽略新增字段；新客户端对旧 backend 回退/显式不可用，
   不得猜”；与 AUD-08 的握手规则一起改写为明确三态。

**依据**：对应文件与章节；`luban-cad/packages/shared/src/modeling/index.ts`
839；`luban-cad/packages/shared/src/modeling/history-schema.ts` 73
（`HISTORY_TREE_SCHEMA_VERSION`）；`luban-cad/packages/shared/src/modeling/history-preview.ts`
1357-1382（digest 格式）。

**建议修复**：逐项改为精确事实/版本/格式；把 S2 的“已导出/未导出”列成
清单；为 compatibility adapter 指定登记处。

---

## 3. 六个审计重点的逐项检查结论

### 3.1 重点 1：与现有 shared 类型/字段名/错误码/版本/导出面是否冲突或误述

**有发现**：AUD-02（端口层清单/词表）、AUD-07（错误码）、AUD-08（版本
握手/1.90 冻结措辞）、AUD-11（导出集）、AUD-14（导出面事实表/命名）。

**检查过且未发现问题的项**：

- WP-02 对 `FeatureTreeEntry` 字段、`HistoryRow` 字段、`HistoryTreeRowV1`/
  `LegacyHistoryRowV1` 形状的转述，除 AUD-01 的 legacy owner/role 问题外，
  与 `history-contract.ts`/`history-schema.ts` 一致。
- WP-03 对 `OutputRef`（`history-contract.ts`）、`FeatureOutputPort`、
  `HistoryPortV1`、`mate.ts OutputRef` 的字段转述本身正确（问题在层清单，
  见 AUD-02）。
- WP-06 对 `FeatureOp`/`FeatureOpResult`/`FeatureOpGroupResult`/
  `PreviewResult` 的顶层字段转述正确；对 S2-05 `HistoryPreviewPlanV1`/
  `HistoryPreviewReceiptV1` 的转述基本正确（问题在 digest 范围，见 AUD-05）。
- WP-01 对 S2-05 `HistoryPreviewPlanV1`、S2-06 `UndoGroupV1` 的存在性/
  internal 状态的转述正确；S2-05/06 模块确实未导出。
- 没有发现提案把 `history-schema.ts`/`history-ports.ts`/
  `history-preview.ts`/`history-undo-group.ts` 误称为已导出。相反，WP-02
  的“S2 模块不导出”过宽（AUD-14），但不是把 internal 说成 public。

### 3.2 重点 2：提案之间的语义分叉

**有发现**：

- history tree read DTO 与 ports/outputRef：AUD-02、AUD-06。
- FeatureOp planDigest 与 S2-05 HistoryPreviewPlan：AUD-05。
- operation group 与 S2-06 UndoGroup：AUD-10。
- legacy main/多输出零 main：AUD-01、AUD-02。
- featureId/outputRevision 身份：AUD-09、AUD-03。

**检查过且未发现问题的项**：

- 四份提案都同意 `FeatureInstanceId`/`OutputRef.featureId` 不是
  `FeatureTreeEntry.id`/`stableId` 的别名；方向与 D-08 B 一致。
- 四份提案都同意单输出 `main`、多输出零/一 `main`；与 S2-02 的通用规则
  一致（问题在 role 来源，见 AUD-02）。
- 四份提案都同意 `outputRevision` 不参与身份比较；与 D-08 B/ADR-MAP-08 一致
  （问题在数值/字符串域，见 AUD-09）。

### 3.3 重点 3：第二套执行/树/ports/undo/表单权威；与 D-02/D-03/D-05/D-08/ADR-MAP-08/09 冲突

**有发现**：

- WP-03 的端口层清单遗漏导致事实上存在多套端口/输出形状（AUD-02）。
- WP-06 的 command/undo 映射未收口 C7 与 S2-06（AUD-10）；`baseRevision`
  与 ADR-MAP-09 冲突（AUD-03）。
- WP-01 的 dirty 归属自相矛盾（AUD-12）。

**检查过且未发现问题的项**：

- 四份提案都明确禁止第二执行器/EDE 执行/DAG 拓扑重排；与 D-02 A/D-03 A
  一致。
- 四份提案都明确 `historyPosition` 是语义执行序、`orderKey`/treeIndex 只
  显示；与 D-05 A 一致。
- WP-02 明确 `HistoryRow` 是唯一树事实、`FeatureTreeEntry` 仅 legacy 读投影；
  与 ADR-MAP-08 方向一致（但 legacy 投影细节见 AUD-01）。
- 四份提案都没有提出第二套表单权威；四份都没有起草 manifest/form model
  契约（WP-05 未纳入本次审计，见第 5 节）。
- WP-06 明确 native `BriefcaseTxns` 是物理通道、不是第二用户 undo；方向与
  ADR-MAP-09 一致（映射缺口见 AUD-10）。

### 3.4 重点 4：是否把“Owner 已批准方向”误写成 AIRR/ADR/CCB 已批准或已实现

**无发现**。

检查过：

- 四份提案的顶部状态块均为 Proposed/Pending，并明确不是 AIRR/ADR 批准、
  不是 CCB 签收、不是实现授权、不是证据。
- WP-01 正确写 ADR-MAP-08“Owner 批准方向，但 contract draft/not-run”。
- WP-02 正确写 S2-01/03/04 AIRR 仍 Draft/Pending；WP-03 正确写 S2-02
  Draft/Pending；WP-06 正确写 S2-05/06 Draft/Pending。
- WP-03/WP-06 的验收条件写“AIRR 获 Owner 批准”，不是“已批准”。
- AF-0.1 的状态块明确不是独立 ARB/CCB 意见；提案没有把它写成 CCB/ARB 签收。
- 唯一相关措辞问题是 1.90 冻结的待决状态（AUD-08），不是把 Owner 方向写成
  AIRR/ADR 批准。

### 3.5 重点 5：是否缺少 1.90 只减不增/1.91 additive/旧客户端兼容/读路径零写边界

**有发现**：

- 1.90 冻结措辞与握手矩阵：AUD-08。
- 读 DTO 的 base/版本自描述：AUD-06。

**检查过且未发现问题的项**：

- WP-02 §4.2 明确读路径零设计写/几何写/cache 持久写/ID 分配/OpLog/undo/
  push，不触发 rebuild/evaluator，不读 last-healthy 冒充 current。
- WP-06 §2.3 明确 preview 零副作用、冷 base fail-closed、不 ensureWarm/
  写几何；commit stale/plan 变化在执行前拒绝且零写。
- WP-01 §2.6 明确 compatibility adapter 默认 off/只读、不得新增写语义。
- WP-03 没有新增读 RPC；其读时 `main` 合成是纯 schema 投影；没有发现
  “读路径写”表述。
- 四份提案都写 1.91 additive（WP-01 不涉及共享 RPC）；但 1.90 冻结的
  状态需按 AUD-08 改写。

### 3.6 重点 6：命名/版本/错误码/字段建议是否自相矛盾或不可落地

**有发现**：AUD-02、AUD-04、AUD-07、AUD-09、AUD-14。

**检查过且未发现问题的项**：

- WP-02 的 `HistoryTreeReadResultV1` 字段整体可序列化；`HistoryTreeDisplayV1`
  的 display-only 声明明确；`source` 三态可表达 canonical/legacy/mixed。
- WP-03 的 `OutputRef` 字段与 `history-contract.ts` 一致；`bodySetId`/
  `instancePath` 的可选性正确。
- WP-06 的 `FeatureOpCommandV1.schemaVersion`/`FeatureOpResultV2` 的 JSON
  additive 方向正确；旧字段 `ok/featureId/sketch/error` 保留。
- 四份提案都声明“不实现/不接 RPC/不启用”，没有伪造实现。

---

## 4. 建议的冻结前置条件（需要 CCB/ARB 先解决）

以下条目按“先决”排序；在对应记录完成前，不建议对 WP-01/02/03/06 作冻结
签收，也不建议把任何字段写入 1.91 的 freeze/bundle。

1. **planDigest 单一权威决定（AUD-05）**：CCB/ARB 记录 canonical 输入白名单
   （base/rows/intent/params/pins/summary 的取舍）、intent 词表、是否 bump
   S2-05 内部 plan schema；WP-01 与 WP-06 同步改写。
2. **CommandEnvelope 单一权威决定（AUD-03/AUD-10）**：base 字段命名/形状、
   actor 服务端派生、groupId 服务端绑定、CommandReceipt 与 plan receipt 的
   层级、幂等重试优先级（已提交 receipt 优先于 stale-base）。
3. **preview=commit 线形（AUD-04）**：preview 结果类型、planDigest、outputs
   的 draft/ID 方案、affected/receipt 定义；没有这些，preview 无法与 commit
   “同一输入同一 digest”。
4. **端口层权威（AUD-02/AUD-09）**：CCB/ARB 确认 target 端口层与现有
   manifest/S5-03/FeatureOutputPort/EvaluatedOutputRef 的映射；明确 role
   来源、kind/cardinality 映射、字符串→正整数 revision 适配；WP-03 与
   WP-05（manifest/definition）协调，避免两边各自定义端口。
5. **读 DTO 完整性（AUD-06）**：deferred canonical 行的显式表示/诊断、
   base revision/journalSeq/rowsHash、port role/cardinality 来源、mixed
   canonical/legacy 排序与冲突规则。
6. **错误码词表（AUD-07）**：CCB 出具“复用 vs 新增”表；禁止
   `history/duplicate-row` 这类近似重复；保留精确前缀
   `history-schema/`/`history/`。
7. **冻结导出集（AUD-11）**：列出 `HistoryTreeRowV1`/`HistoryPortV1`/
   `LegacyHistoryRowV1`/receipt base 的传递类型、模块路径、版本 bump、
   freeze/bundle 条目；明确“只导出读类型 + 纯 parser”。
8. **1.91 兼容矩阵与 DQ-01（AUD-08）**：按 `isVersionCompatible` 重写矩阵；
   把“1.90 只减不增”改为待 DQ-01 的条件规则；明确 default-off 方法的
   capability 三态。
9. **DAG dirty 归属（AUD-12）**：ARB 记录“DAG 计算 dirty/失效，evaluator
   消费且不得重排/自行推导 dirty”或等价边界；删除 WP-01 的自相矛盾表述。
10. **S2 AIRR 与 DQ 状态**：S2-01/02/03/04/05/06 AIRR 仍 Draft/Pending，
    DQ-01/DQ-03/DQ-14/DQ-16/DQ-26 仍未决；这些不是本次审计能批准的事项，
    必须在各自记录中完成。AF-0.1 只批准方向，不替代它们。
11. **WP-05 协调**：WP-03 的定义层与 WP-05 的 manifest/definition 有重叠；
    WP-05 未纳入本次审计，冻结 WP-03 前需确认端口 definition 的单一权威，
    避免 feature.ts/S5-03/manifest 三处分叉。
12. **文档级复核**：修正 AUD-01/AUD-07/AUD-13/AUD-14 的事实表/错误码/
    措辞后，再交 CCB/ARB 评审；本报告不代替这些修正。

---

## 5. 未审计项

- **WP-04/05/07/08 未纳入本次审计范围**；本次只审计 WP-01/02/03/06，
  不评价这四份的方向、契约或依赖。审计开始后仓库出现了这四份的同名草案
  文件；本次未读取、未评审其内容，它们仍不在本报告范围。本报告也不把
  WP-03 对 manifest/definition 的引用当作 WP-05 的评审结论。
- **私有 `modeling-server` 实现、native geometry、TrueForm/ACIS/ShengMo
  运行时**未审计；本次只读 public shared 类型/字段/错误码。
- **真栈 e2e、UI、撤销实际行为、性能、发布产物**未审计；本报告没有运行
  测试或构建，不提供测试计数/证据。
- **S2 AIRR 的实质评审**（S2-01..S2-06 的内容、验收条件、证据）未审计；
  只核对它们的 Draft/Pending 状态和与本提案的引用关系。
- **DQ-01/DQ-03/DQ-14/DQ-16/DQ-26 的最终决策**未审计；只核对队列中的状态
  与提案引用是否一致。
- **`feature-manifest.json` 的 21/21 paramVersion=0** 只做了抽查，用于
  WP-03 端口层交叉检查；WP-05 的 manifest/paramVersion 迁移不在本次范围。
- **ADR-MAP-16、ADR-MAP-08/09 的最终签收**未审计；只核对状态和字段方向。

---

## 6. 不宣称

- 本文件不是接口冻结、不是 RPC/schema 变更、不是 AIRR/ADR 批准、不是
  实现授权、不是证据。
- 不宣称任何发现已被修复；审计没有修改四份提案或任何其他文件。
- 不宣称四份提案被整体通过或整体否决；本报告只列一致性意见。
- 不宣称 S2-01/02/03/04/05/06 AIRR、ADR-MAP-08/09/16、DQ-01/03/14/16/26
  已批准/已冻结/已实现。
- 不宣称 P1-A/Phase 1/Gate/Stage/release 进展；Gate 不变：
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**
- 不宣称任何测试计数、真栈结果、性能数据或发布产物。
- 不宣称私有仓、native、内核、求解器、许可或客户数据状态。
