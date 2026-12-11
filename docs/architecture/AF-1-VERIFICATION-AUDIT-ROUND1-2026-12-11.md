# AF-1 WP-01/02/03/06 首轮审计响应复核报告（Round-1 Verification Audit）

> **状态：Proposed / Audit Opinion。本文件不是接口冻结、不是 AIRR/ADR 批准、
> 不是 CCB/ARB 签收、不是实现授权、不是证据、不是 Gate/Stage/release 变化。**
>
> **Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**
>
> 日期：2026-12-11
>
> 本次为只读复核：未修改任何提案、代码、测试、配置、freeze/bundle、decision
> record 或其他文件；本文件是本次唯一写入的文件。未运行测试、构建、真栈或
> 发布命令；未 commit/push。只使用仓库相对路径，不包含私有绝对路径、私有
> 源码、密钥、native 构建证据或客户数据。

---

## 0. 范围与方法

### 0.1 复核对象（当前文本）

- `docs/architecture/AF-1-WP01-EXECUTION-BOUNDARY-PROPOSAL-2026-12-11.md`
  （含 §7 审计响应）
- `docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`
  （含 §10 审计响应）
- `docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`
  （含 §8 审计响应）
- `docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`
  （含 §7 审计响应）
- 首轮审计报告：`docs/architecture/AF-1-CONSISTENCY-AUDIT-2026-12-11.md`
  （AUD-01..AUD-14）

### 0.2 对照源（只读）

- `docs/architecture/AF-0.1-OWNER-DECISION-RECORD-2026-12-11.md`
- `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`
- `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`
- `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md`
- `docs/architecture/ADR-MAP-08-ordered-history-and-direct-edit-DRAFT.md`
- `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`
- `docs/architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`（D-02/D-03/D-05/D-08）
- `docs/architecture/EXCEPTIONS.md`（X-33、X-15）
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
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
- `luban-cad/packages/shared/src/modeling/reference-target.ts`
- `luban-cad/packages/shared/src/modeling/gs-protocol.ts`
- `luban-cad/packages/shared/src/modeling/interop.ts`
- `luban-cad/packages/shared/src/modeling/recipe.ts`
- `luban-cad/packages/shared/src/modeling/mate.ts`
- `luban-cad/packages/shared/src/modeling/index.ts`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`

### 0.3 方法

1. 以首轮 AUD-01..AUD-14 为清单，重读四份提案的正文与文末审计响应，不把
   “审计响应表写 fixed”当作已 fixed；逐项对照 shared 源码的定义/行号。
2. 特别按协调者指定的重点检查 AUD-01..AUD-05，并复核 AUD-06..AUD-14 是否
   仍有重要矛盾。
3. 只做文档级复核，不运行测试/构建/真栈；不评价实现、性能、UI、发布。
4. WP-04/05/07/08 不在本次审计范围；本次未读取、未评审其内容。

### 0.4 状态定义

- **fixed**：当前文本已消除首轮指出的问题，且未发现新的同类矛盾；相关
  CCB/ARB 决策/记录仍可另行待办，但不属于文本缺陷。
- **partially-fixed**：主要问题已按审计意见调整，但仍残留重要/可操作缺口，
  需要再修订或由 CCB/ARB 明确记录。
- **open**：问题仍存在或未处理。
- **not-applicable**：首轮发现对本文件不适用。

---

## 1. 逐条 AUD 状态表

| AUD | 首轮严重度 | 当前状态 | 复核依据与说明 |
|---|---|---|---|
| **AUD-01** WP-02 legacy 投影误述 | blocking | **fixed** | WP-02 §0.2 #4、§1、§2.5、§3.1 已改为：legacy owner 优先 `featureInstanceId`、否则 `stableId`（`legacyStableId`）；legacy `rowId` 为 `legacy-feature:`/`legacy-stable:` 投影身份，不是 canonical `rowId`；所有 `rowKind:"feature"` 行无条件合成 legacy `main`（单输出假定），revision=1 是读时占位；引用 `suppressed/faulted/active` status 映射；§0.2 #4 映射目标改为 `LegacyHistoryRowV1`。与 `history-schema.ts` 949-987、1022-1034、1134-1144 一致；未发现残留矛盾。 |
| **AUD-02** WP-03 端口层清单/映射 | blocking | **partially-fixed** | WP-03 §1.1 已列出 7 种形状 + S2-02 spec，§1.2/§1.3/§2.0 给出分类与逐字段映射，方向正确；但仍遗漏 shared 中实际存在的输出/引用形状（R-01）：`reference-target.ts` 的 `ReferenceTarget`/`OutputRefTarget` 与 mate/GS/interop/query conversion，`ProducedPort`、`SyntheticProducedPort`、`GsOutputRef`、`InteropOutputRef`、`RecipeStepOutputRef`、`HistoryRowOutputRef`。“现有七种形状全部归入”的完整性声明仍不成立；若这些形状是 out-of-scope，必须显式列出并给理由。definition 权威（`FeatureOutputPort`+role 或 S5-03）仍是 CCB 待决，但文本未制造第二权威。 |
| **AUD-03** WP-06 `baseRevision`/actor/groupId 同名异义 | blocking | **fixed** | WP-06 §2.1 已把有序历史 base 改为 `baseHistory {revision,journalSeq,rowsHash}`，与 ADR-MAP-09 `SourceToken`（receipt 字段 `baseRevision`）及 `SketchEditRequestV2.baseRevision: SketchRevision` 分名；actor 由服务端派生/覆盖，`clientActor` 仅关联；groupId 服务端绑定；receipt 的 `baseRevision` 明确为 `SourceToken`。未发现直接字段冲突；CCB/ARB 记录仍待办。 |
| **AUD-04** WP-06 preview=commit 线形不完整/无法返回 canonical OutputRef | blocking | **partially-fixed** | WP-06 §2.3.1–§2.3.6 已定义 `FeatureOpResult` 原位扩展、`PreviewResultV2`、`PreviewOutputV1`、`AffectedRowV1`、`FeatureOpIdMapEntryV1`、`FeatureOpPlanReceiptV1`/`FeatureOpReceiptV1`；preview 只返回 draft/port，commit 用 `draftKey → FeatureInstanceId/OutputRef` 映射；线形基本闭合。仍残留 R-02：① `AffectedRowV1` 规则要求 updated/removed 行必须带 `featureInstanceId`，但 sketch/plane/variable 行可没有该字段（`history-contract.ts` 51-54、367-381）；② `FeatureOpCommandV1.expectedPlanDigest` 是单值，而 `applyFeatureOps` 可提交多 op，缺少组级/多 op expected digest 语义。 |
| **AUD-05** planDigest 输入范围分叉 | important | **partially-fixed** | WP-01 §0.2 #3、§2.2、§4 Q2 已明确 S2-05 实际 digest 输入且不再断言 pins 为 canonical；WP-06 §2.4 #6 列出方案 A/B 并推荐 B，明确由 CCB/ARB 单一决定。**不再有两套互斥 canonical 推荐**；WP-01 的输入列表示例与 WP-06 方案 B 不矛盾。但 canonical 白名单仍未决定（R-03），属于冻结前置；WP-01 若要完全消除歧义，应明确其列表是“FeatureOpPlanV1 候选示例”而非独立推荐。 |
| **AUD-06** WP-02 读 DTO 缺 deferred/base/port 来源/mixed 规则 | important | **partially-fixed** | WP-02 §2.3 增加 `deferredRows` + `history-schema/deferred-row-kind`；§2.2 增加 `base`；§2.5 给出 port 字段来源表并要求 WP-03 统一 role/cardinality；§3.2 给出 mixed 合并/重编号/排除/冲突规则。主要问题已修。仍残留 R-04：WP-02 `HistoryTreeReadBaseV1`（§2.2，153-160）无 `schemaVersion`，WP-06 `FeatureOpBaseHistoryV1`（§2.2，169-175）要求 `schemaVersion: 'map-history-preview-base/1'`；读 base 与命令 base 不是同一 wire 类型，需统一或明确转换。另 `HistoryTreeReadFatalCode`（§6.1）未给出定义（minor）。 |
| **AUD-07** 错误码误引/近似重复 | important | **fixed** | WP-02 §4.1 已改为精确复用 `history/duplicate-row-id`、`history/duplicate-position`、`history-schema/duplicate-port-producer`、`history-schema/multiple-main-ports`、`history-schema/multi-output-requires-explicit-ports`、`history-schema/unsupported-row-kind`、`legacy-unresolved`；新增码统一到 `history-schema/`，并明确禁止 `history/duplicate-row`、裸 `multiple-main-ports`、`history/schema-unsupported`。WP-03 §4 已全部使用精确命名空间码，且声明不新增码。未发现残留误引。 |
| **AUD-08** 1.91 握手矩阵/1.90 冻结措辞 | important | **fixed** | WP-02 §3.3、WP-03 §3.2、WP-06 §3.1 均按 `isVersionCompatible` 重写：1.91 backend 可服务 1.90 web；1.90 backend 不能服务 1.91 web（握手失败，不是方法不存在回退）；1.91+1.91 三态。WP-01 §2.6、WP-02 §6.2、WP-03 §3.1、WP-06 §3.2 均把“1.90 只减不增”写成 DQ-01 条件句且不依赖其签收。未发现残留矛盾。 |
| **AUD-09** outputRevision 语义/参考执行器/可选 pin/X-33 | important | **partially-fixed** | WP-03 §1.3.5、§2.3、§2.7 已把 `EvaluatedOutputRef` 定为 reference-only，定义字符串→正整数的显式适配原则，改为“单调非递减 + 定义策略推进”，把强制 pin 限定为跨行（非同序）/跨版本/外部消费，并给出 X-33 per-Feature→per-port 的 identity id-map/fail-closed。仍残留 R-05：`output-revision.ts` 94-104 的 canonical 注释仍写 “Positive, monotonically increasing logical output revision”，而 WP-03 选择“单调非递减”；若采用 WP-03 的语义，需要在实现/契约变更中同步该注释或明确“non-decreasing”定义（并考虑版本/评审记录）。 |
| **AUD-10** C7/S2-06/ADR-MAP-09 未对齐 | important | **fixed** | WP-06 §2.2 第 1–8 条、§2.3.5、§2.5 已：C7 带信封时为新组 transport、无信封为 legacy adapter；owner 四字段必填；groupId 服务端绑定且用户可见命令恰一组；receipt 分 command/plan child 两层并对齐 ADR-MAP-09；S2-06 字段名更正为 `ownerUserId`/`receiptIdempotencyKey`；幂等改为“已提交 receipt 优先于 stale-base”。未发现残留矛盾。Minor：`FeatureOpReceiptV1.journalSeq` 对 pre-admission rejection 的取值未说明；不影响主要语义。 |
| **AUD-11** 冻结导出集未枚举 | important | **partially-fixed** | WP-02 §6.1 已列模块/type/const/parser/builder/freeze-bundle 条目，并处理 `HistoryTreeRowV1`/`HistoryPortV1`/`LegacyHistoryRowV1` 的传递类型；WP-06 §3.3 已列大部分 public 类型与 internal 边界。仍残留 R-06：WP-06 §3.3 未列 `FeatureOpClientActorHintV1`（定义于 §2.2 161-167，用于 `FeatureOpCommandV1` 与 `FeatureOpPreviewRequestV1`）；WP-02 `HistoryTreeReadFatalCode` 未定义；`FeatureOpBaseHistoryV1` public mirror 与内部 `HistoryPreviewBaseV1` 的“导出 vs 镜像”仍需 CCB 记录（当前文本已说明二选一，尚未决定）。 |
| **AUD-12** WP-01 dirty 归属自相矛盾 | important | **fixed** | WP-01 §0.2 #2、§2.1、§2.5、§3 表、§4 Q5 已改为单一 dirty 权威：DAG 计算依赖 dirty/affected 与失效传播；evaluator 只按 `historyPosition` 消费，不得自行推导第二套 dirty，DAG 不得重排执行；Q5 改为“如何证明 evaluator 不重排/不自算”。与 D-03 A、AF-0.1 D-FZ-01 方向一致。正式 ARB/CCB 记录仍待办，不是文本矛盾。 |
| **AUD-13** “同一事务边界”措辞 | minor | **fixed** | WP-01 §2.3 已改为“同一逻辑 operation group/原子边界；native `BriefcaseTxns` 是物理通道，一组可含多个 native txn（ADR-MAP-09 §2.4）”。与 WP-06 §2.5 一致。 |
| **AUD-14** 零散命名/事实表/版本措辞 | minor | **fixed** | WP-01 §2.6 已指定 compatibility adapter 唯一登记处建议并给条件式 1.90；WP-02 §1/§2.2/§6.1 已区分 `history-contract.ts` 已导出与 S2 schema 模块未导出，并解释 `history-tree-read/1` 与内部 schema 的关系；WP-03 §3/§8 已改 1.90 条件句；WP-06 §2.3.1/§3.2 已说明 `FeatureOpResultV2` 是原位扩展别名、digest 格式与 base 数值域。主要项已修；AUD-14 的个别 minor 落在 R-04/R-06。 |

**状态计数**：fixed = 8（AUD-01/03/07/08/10/12/13/14）；partially-fixed = 6
（AUD-02/04/05/06/09/11）；open = 0；not-applicable = 0。

---

## 2. 剩余 blocking / important 汇总

### 2.1 R-01（blocking，AUD-02 残留）：WP-03“完整清单”仍不完整

**文件与章节**：`docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`
§0.1、§1.1、§2.0。

**问题**：修订后的 §1.1 声称列出“现有形状完整清单”，并在 §2.0 写“现有七种
形状全部归入上表”。但 shared 仍有至少以下未列入/未明确排除的输出或引用形状：

1. `reference-target.ts` 的 `OutputRefTarget`/`ReferenceTarget`（615-634）
   与既有 canonical conversion：`referenceTargetFromOutputRef`（729）、
   `canonicalOutputRefFromMateOutputRef`（917）、
   `canonicalOutputRefFromGsOutputRef`（1087）、
   `canonicalOutputRefFromInteropOutputRef`（1221）、
   `canonicalOutputRefFromQueryFeatureRef`（1341）。
2. `feature.ts` `ProducedPort`（308-312）：`{portId, outputRevision:string,
   bodySetId?}`；经 `modeling/index.ts` 680 导出。
3. `feature-executor.ts` `SyntheticProducedPort`（1343-1352）：
   `{portId, bodySetId?, kind?, outputRevision?, bodySetCount?}`。
4. `gs-protocol.ts` `GsOutputRef`（879-883）：
   `{featureId:string, portId, outputRevision:string}`。
5. `interop.ts` `InteropOutputRef`（3103-3109）：
   `{scope, featureId, portId, outputRevision:string, outputKind?}`。
6. `recipe.ts` `RecipeStepOutputRef`（321-325）：
   `{kind:"stepOutput", stepId, portId}`。
7. `history-contract.ts` `HistoryRowOutputRef`（325-331）：`{portId, output:
   OutputRef, validity, lastHealthyOutputRevision?}`。

**影响**：WP-03 的核心结论是“所有现有形状已分类，只有三种 canonical 角色”；
如果上述形状属于目标端口/输出契约（特别是 `reference-target.ts` 的既有
canonical conversion 与 `GsOutputRef`/`InteropOutputRef`），则“完整清单”不
成立，CCB 无法据此判断是否只有一套权威。即使它们是 out-of-scope adapter，
也必须显式列出并说明为何不影响 FeaturePort/OutputRevision 冻结。

**建议修复**：在 §1.1 增列或在 §2.0 增加“显式排除/适配器”表：逐项给出角色
（protocol/interop/recipe/op-result/row-wrapper/legacy）、是否进入 target、
与 `OutputRef`/`HistoryPortV1` 的映射/转换入口；若复用
`reference-target.ts`，明确它是既有 canonical adapter，不另立第二套。
完成后 AUD-02 才能从 blocking 降为 fixed。

### 2.2 R-02（important，AUD-04 残留）：`AffectedRowV1` 身份规则与多 op expected digest

**文件与章节**：`docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`
§2.2、§2.3.2、§2.3.5、§2.3.6。

**问题**：

1. §2.3.2 规则写“updated/removed 行必须带 `rowId`+`featureInstanceId`”。
   但 `history-contract.ts` 51-54、367-381 只要求 feature/directEdit/
   mateConnector/compositePart 行有 `featureInstanceId`，sketch/plane/
   variable 行可以没有。对删除/更新的草图、基准面、变量行，该规则会强制
   不存在的身份字段，导致 `AffectedRowV1` 无法表达这些行。
2. `FeatureOpCommandV1.expectedPlanDigest?` 是单值（§2.2，155-156），
   但 `applyFeatureOps` 接受一个 envelope + 多个 op（§2.3.6，459），且
   `FeatureOpGroupResult.results[i]`/每个 plan child receipt 有各自的
   `planDigest`（§2.3.5，415-417）。提案没有定义多 op 组在 preview/commit
   时用哪一个 expected digest、是组级 digest 还是逐 op 数组。

**建议修复**：

- 把 `AffectedRowV1.featureInstanceId` 的必填条件改为“仅 feature-owned 行
  （feature/directEdit/mateConnector/compositePart）”；sketch/plane/
  variable 行以 `rowId` 为身份，不强制 `featureInstanceId`。
- 为 `applyFeatureOps` 定义组级 `expectedPlanDigest`（覆盖整组）或
  `expectedPlanDigests[]`（与 `results[i]` 同序），并说明 preview 返回的
  plan digest 集合如何与 commit 比对；否则“preview=commit”只在单 op 成立。

### 2.3 R-03（important，AUD-05 残留）：planDigest canonical 白名单仍未决定

**文件与章节**：`docs/architecture/AF-1-WP01-EXECUTION-BOUNDARY-PROPOSAL-2026-12-11.md`
§0.2 #3、§2.2、§4 Q2；`docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`
§2.4 #6、§4 Q2。

**复核结论**：**不再有两套互斥推荐**。WP-01 已明确 S2-05 实际 digest 输入
（`{schemaVersion,base,intent,rows,order,summary}`，不含 pins），不再把 pins
断言为 canonical；WP-06 列出方案 A/B 并推荐 B，并明确最终由 CCB/ARB 单一
记录。WP-01 的输入列表示例与 WP-06 方案 B 可兼容。

**残留**：canonical 白名单、intent 词表、是否含 pins/summary、是否 bump
S2-05 内部 schema 仍未决定；WP-06 推荐 B，WP-01 未明确说明其列表是
“`FeatureOpPlanV1` 候选示例”还是仍有独立倾向。作为文档级冻结前置，仍需
CCB/ARB 记录后才能把 AUD-05 标为 fixed。

**建议**：在 WP-01 §2.2 增加一句“以上输入列表示例对应方案 B 的
`FeatureOpPlanV1` 候选，不是对 S2-05 扩展方案 A 的推荐”；WP-06 保持单一
推荐 B；CCB/ARB 记录后统一引用。

### 2.4 R-04（important，AUD-06 残留）：WP-02 read base 与 WP-06 command base 不是同一 wire 类型

**文件与章节**：WP-02 §2.2（153-160）；WP-06 §2.2（169-175）、§2.3.5（379-389）。

**问题**：

- WP-02 `HistoryTreeReadBaseV1 = {revision, journalSeq, rowsHash}`，无
  `schemaVersion`。
- WP-06 `FeatureOpBaseHistoryV1 = {schemaVersion:
  'map-history-preview-base/1', revision, journalSeq, rowsHash}`。
- 两者都是同一有序历史的 base；如果客户端用 `getHistoryTree` 的 `base`
  作为 `FeatureOpCommandV1.baseHistory` 的候选，类型不匹配（缺 schemaVersion）。
  WP-02 §4.2 说 base“不得作为 WP-06 写 base 的未经验证替代”，但没有定义
  转换；WP-02 §2.2 说“最终是否复用/重命名由 CCB/WP-06 决定”，仍是开放项。

**建议**：定义单一 `OrderedHistoryBaseV1`（含 schemaVersion）供 WP-02/WP-06
共用，或定义 `HistoryTreeReadBaseV1 → FeatureOpBaseHistoryV1` 的显式转换并
写入冻结集；同时在 WP-02 §6.1 明确 `HistoryTreeReadFatalCode` 的字段/联合。

### 2.5 R-05（important，AUD-09 残留）：`outputRevision` “单调非递减”与既有 canonical 注释不一致

**文件与章节**：WP-03 §2.3（335-364）、§1.3.5（243-276）；
`luban-cad/packages/shared/src/modeling/output-revision.ts` 94-104。

**问题**：WP-03 明确选择“同一逻辑输出单调非递减；具体推进由策略决定”，并在
§2.3 说若选“每次严格递增”备选才需同步 `output-revision.ts` 注释。但当前
canonical `output-revision.ts` 的 `OutputRevision` 注释写的是
“Positive, monotonically increasing logical output revision”。若 WP-03 的
“非递减”是最终语义，则既有 canonical 注释/契约需要同步修改；若不同步，
“canonical 正整数 revision”在 stable/content-addressed 复用场景下与注释
矛盾。该事项需要记录为契约决定，不是纯编辑修改。

**建议**：在 FeaturePort/OutputRevision ADR 中记录“non-decreasing”定义；若
采用，明确更新 `output-revision.ts` 注释/契约版本或说明“monotonic”按非递减
解释；若坚持严格递增，则同步废弃 stable/content-addressed 的复用语义并
更新 WP-03。

### 2.6 R-06（important，AUD-11 残留）：WP-06 冻结集遗漏 `FeatureOpClientActorHintV1`；WP-02 fatal code 未定义

**文件与章节**：WP-06 §2.2（161-167、158、432）、§3.3（607-638）；
WP-02 §6.1（467、496-500）。

**问题**：

- `FeatureOpCommandV1` 使用 `clientActor?: FeatureOpClientActorHintV1`
  （158），`FeatureOpPreviewRequestV1` 也使用（432）；但 WP-06 §3.3 的
  public 类型清单未列 `FeatureOpClientActorHintV1`。若 envelope/preview
  request 是 public wire 类型，其传递类型也必须进入冻结集或内联展开。
- WP-02 §6.1 列 `HistoryTreeReadFatalCode` 为建议 public 类型，但正文没有
  给出它的定义（union 成员/字段）；若它只是 builder 的返回码集合，需给出
  精确类型或改为非导出。
- `FeatureOpBaseHistoryV1` public mirror 与 internal `HistoryPreviewBaseV1`
  的“导出 vs 镜像”仍待 CCB（文本已写二选一，尚未决定）。

**建议**：把 `FeatureOpClientActorHintV1` 加入 §3.3 或改为内联字段；
定义 `HistoryTreeReadFatalCode`（或删除该导出名）；在冻结记录中明确 base
使用 mirror 还是直接导出 internal，不得两套并存。

### 2.7 剩余 minor

- `FeatureOpReceiptV1.journalSeq` 对 pre-admission rejection（未受理拒绝）的
  取值/是否可空未说明（WP-06 §2.3.5）。建议明确 0/空/当前 head 语义。
- WP-02 `HistoryTreeReadBaseV1.rowsHash` 对 legacy-only/空 canonical 文档的
  canonical 序列化规则未说明；建议与 S2-05 `rowsHash` 的 canonical 规则绑定。
- WP-03 `FeatureDefinitionPortV1` 与 `FeatureOutputPort` 的 definition 权威
  仍是 CCB 二选一；这不是矛盾，但冻结前必须记录。
- `output-revision.ts` 注释与 WP-03 非递减语义（见 R-05）。

---

## 3. 是否达到“可提交 CCB/ARB 冻结评审”的文档级条件

### 3.1 作为评审材料

**有条件达到**。四份提案均已包含：状态边界、现状事实、建议 DTO、错误码/
版本/兼容矩阵、冻结导出集或决策清单、审计响应表。可以作为 CCB/ARB 的
**评审材料**提交，并明确标注：

- AUD-01/03/07/08/10/12/13/14 已 fixed（文档级）；
- AUD-02/04/05/06/09/11 为 partially-fixed；
- R-01..R-06 为待处理/待记录项。

### 3.2 作为冻结签收材料

**未达到**。当前仍有 **1 条 blocking（R-01/AUD-02）** 与 **5 条 important
（R-02..R-06）** 需要先处理或由 CCB/ARB 记录：

1. R-01：WP-03 完整形状清单/排除规则（blocking）。
2. R-02：`AffectedRowV1` 身份规则与多 op expected digest。
3. R-03：planDigest canonical 白名单（开放决策）。
4. R-04：WP-02/WP-06 base wire 类型统一。
5. R-05：`outputRevision` 非递减语义与既有 canonical 注释/版本。
6. R-06：WP-06 冻结集遗漏 `FeatureOpClientActorHintV1`；WP-02 fatal code 定义。

此外，以下事项属于冻结前的正式记录，不是本次审计能批准的：

- definition 权威：`FeatureOutputPort`+role 还是 S5-03
  `FeatureDefinitionPortV1`；读面 role/cardinality 唯一来源；
- planDigest 方案 A/B 与 canonical 输入白名单；
- 1.90 DQ-01 条件签收与 1.91 版本列车；
- S2-01/02/03/04/05/06 AIRR 的 Owner 批准（仍 Draft/Pending）；
- DQ-03/DQ-14/DQ-16/DQ-26 的正式记录；
- freeze/bundle/`INTERFACE-FREEZE-MATRIX.md` 的实际更新；
- `FeatureOpBaseHistoryV1`/`FeatureOpSourceTokenV1` 等 public 类型的冻结登记。

**结论**：建议以“评审包”提交 CCB/ARB；不建议以“冻结签收包”提交。完成
R-01..R-06 的文本修订并由 CCB/ARB 记录上述决策后，才具备冻结签收的
文档级条件。

---

## 4. 不宣称

- 本文件不是接口冻结、不是 AIRR/ADR 批准、不是 CCB/ARB 签收、不是实现
  授权、不是证据，也不改变任何版本号或 Gate/Stage/release 状态。
- 不宣称 AUD-01..AUD-14 已由 CCB/ARB 关闭；本文件只判定“文档级文本状态”。
- 不宣称 R-01..R-06 已修复；本次未修改任何提案。
- 不宣称 S2-01/02/03/04/05/06 AIRR、ADR-MAP-08/09/16、DQ-01/03/14/16/26
  已批准/已冻结/已实现。
- 不宣称任何测试计数、真栈结果、性能数据或发布产物。
- 不宣称 P1-A/Phase 1/Gate/Stage/release 进展；Gate 不变：
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**
