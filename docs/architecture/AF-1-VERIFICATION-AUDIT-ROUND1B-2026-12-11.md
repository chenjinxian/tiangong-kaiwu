# AF-1 首轮验证修复定向复核（Round-1B Targeted Verification）

> **状态：Proposed / Audit Opinion。本文件不是接口冻结、不是 AIRR/ADR 批准、
> 不是 CCB/ARB 签收、不是实现授权、不是证据、不是 Gate/Stage/release 变化。**
>
> **Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**
>
> 日期：2026-12-11
>
> 本次为只读定向复核：未修改任何提案、代码、测试、配置、freeze/bundle、
> decision record 或其他文件；本文件是本次唯一写入的文件。未运行测试、构建、
> 真栈或发布命令；未 commit/push。只使用仓库相对路径，不包含私有绝对路径、
> 私有源码、密钥、native 构建证据或客户数据。

---

## 0. 范围与方法

### 0.1 复核对象（当前文本，只读）

- `docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`
  （R-01/R-05 修复）
- `docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`
  （R-04/R-06 修复）
- `docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`
  （R-02/R-04/R-06 修复）
- 首轮验证报告：`docs/architecture/AF-1-VERIFICATION-AUDIT-ROUND1-2026-12-11.md`
  （R-01..R-06）

### 0.2 方法

1. 只聚焦 R-01/R-05 与 R-02/R-04/R-06，不做全量重审。
2. 对每个修复项，重读正文及相关源码类型/字段；不把审计响应表的“已修订”
   直接当成 fixed。
3. 专项检查读 base 与写 base 的 `schemaVersion`、字段与转换关系。
4. 只判定**文档级**问题；需要 CCB/ARB 记录的开放决策单独列出，不计为
   document-level blocking。
5. 本次只读；未读取/未评审 WP-04/05/07/08。

---

## 1. 修复项逐条状态

| 修复项 | 状态 | 复核依据与结论 |
|---|---|---|
| **R-01**（WP-03 端口层完整清单） | **fixed** | WP-03 §1.1 已保留 7 种主形状 + S2-02 spec；新增 §1.1.1（155-194）逐项覆盖本轮指定形状：`ReferenceTarget`/`OutputRefTarget`、`referenceTargetFromOutputRef`/mate/GS/interop/query canonical adapters、`ProducedPort`、`SyntheticProducedPort`、`GsOutputRef`、`InteropOutputRef`、query `FeaturePersistentRef`、`RecipeStepOutputRef`、`HistoryRowOutputRef`，并补充 `GsDirtyPort`/`GsNormalizedDirtyPort` 与 `PortSpec` 别名的裁定。分类为 wrapper/adapter/reference-only/out-of-scope，明确只有 `OutputRef` 是 canonical 运行时引用。本轮指定的 R-01 形状已覆盖；未发现新的同层 blocking。 |
| **R-05**（WP-03 outputRevision 非递减措辞） | **fixed（文档级）** | WP-03 §1.3.5（380-394）明确：`increment-per-evaluation` 每次成功求值递增，`stable-per-version`/`content-addressed` 可复用同一 revision，因此 canonical 整数序列是**非递减（non-decreasing）**，不是严格递增；并明确 `output-revision.ts` 当前 “monotonically increasing” 注释若采用非递减语义，必须在 FeaturePort/OutputRevision ADR 中解释并同步注释/契约版本，或若要求严格递增则废弃两种复用语义。该事项已从“文档矛盾”转为明确的 CCB 契约决定。 |
| **R-02**（WP-06 `AffectedRowV1` 身份/多 op digest） | **fixed（文档级）** | WP-06 §2.3.2（391-428）已改为：`rowKind: HistoryRowType` 全行必填；`rowId` 对 updated/removed 与 commit added 必填，preview added 用 `draftKey`；`featureInstanceId?` 仅 feature-owned 行（feature/directEdit/mateConnector/compositePart，或拥有 outputs 的 canonical 行）必填，sketch/plane/variable 等以 `rowId` 为身份，可省略。§2.2 第 9 条（341-357）与 §2.3.5（487-535）新增 `FeatureOpGroupCommandV1`/`FeatureOpMemberCommandV1`：组一份 base/idempotency，成员逐 op `expectedPlanDigest`，组级 `expectedGroupPlanDigest` 为成员 `{opId, planDigest}` 组合的 sha256，禁止单一 digest 无法逐成员校验地覆盖多 op。未发现残留重要矛盾；组 digest 公式/强制策略属于 CCB/ARB 决策。 |
| **R-04**（读 base ↔ 写 base） | **partially-fixed** | 字段层已对齐：WP-02 `HistoryTreeReadBaseV1`（§2.2，160-178）现含 `schemaVersion: 'map-history-preview-base/1'` + `revision`/`journalSeq`/`rowsHash`；WP-06 `FeatureOpBaseHistoryV1`（§2.2，222-228）同形同版本。WP-02 §2.2 R-04 规则（222-248）明确 `/1` 内恒等投影、不得重算/降级、服务端仍按 head 重验。**残留**：WP-06 §2.1（123-125）仍写 WP-02 读 base 为 “`{revision, journalSeq, rowsHash}`，无 `schemaVersion`”，并保留一个以“无 schemaVersion”为前提的 `featureOpBaseHistoryFromReadBase` 转换型（135-159、767-771）。这与 WP-02 当前文本不一致；转换型在 WP-02 已含 schemaVersion 后应为恒等/不必要，统一型（WP-06 自己推荐）已成立。该残留是**文档级 important**，不是字段/wire 形状的 blocking。 |
| **R-06**（冻结集遗漏/未定义类型） | **fixed** | WP-06 §3.3（747-784）已列 `FeatureOpClientActorHintV1`（754）、`FeatureOpGroupCommandV1`/`FeatureOpMemberCommandV1`（752-753）、base 转换函数（767-771），并区分 `FeatureOpActorV1`/`FeatureOpAdmittedCommandV1` 为服务端内部。WP-02 §4.1（450-465）已定义 `HistoryTreeReadFatalCode = HistoryPortSchemaErrorCode | 'history-schema/unsupported-schema-version'`，并说明与 `HistoryContractErrorCode`/`HistorySchemaErrorCode`/`HistorySchemaIssueCode`/`HistoryPortSchemaIssueCode` 的组合关系；§6.1（540-574）把 constituent type-only re-export/inline 与 freeze/bundle 图更新列入。未发现残留重要矛盾。 |

**状态计数**：fixed = 4（R-01、R-02、R-05、R-06）；partially-fixed = 1
（R-04）；open = 0。（R-02/R-06 在 WP-02 与 WP-06 两侧均已处理；表中按问题
项合并。）

---

## 2. 读 base 与写 base 的专项检查

### 2.1 字段与 schemaVersion

| 字段 | WP-02 `HistoryTreeReadBaseV1` | WP-06 `FeatureOpBaseHistoryV1` | 结论 |
|---|---|---|---|
| `schemaVersion` | `'map-history-preview-base/1'`（§2.2，166） | `'map-history-preview-base/1'`（§2.2，224） | 一致 |
| `revision` | non-negative safe integer（167-168） | non-negative safe integer（225；§2.1，184-186） | 一致 |
| `journalSeq` | non-negative safe integer（169-170） | non-negative safe integer（226；§2.1，184-186） | 一致 |
| `rowsHash` | `sha256:` + 64 lowercase hex，canonical rows（171-177） | `sha256:` + 64 lowercase hex（227；§2.1，187-188） | 一致 |
| 读/写语义 | 只读快照 pin，不是命令 token；服务端重验（§2.2 R-04 规则，222-248） | 写命令 base；服务端按 head 验证（§2.1，119、161-164） | 一致；读 base 仍需服务端重验 |

**结论**：字段与 `schemaVersion` 已无实质不一致；WP-02 的读 base 已与 WP-06 的写 base 同形同版本。

### 2.2 仍残留的转换/措辞不一致（important，非 blocking）

WP-06 §2.1（123-125）仍以“WP-02 读 base 无 `schemaVersion`”为前提，并保留
转换型 `featureOpBaseHistoryFromReadBase`（135-159、767-771）。当前 WP-02
已含 `schemaVersion` 且明确“`/1` 内恒等投影、不得重算/降级”，因此：

- 统一型（WP-06 推荐）已可直接成立；转换型在 `/1` 内是恒等/不必要。
- WP-06 的转换型描述与 WP-02 当前文本不一致；冻结前应把 WP-06 §2.1 改为
  “WP-02 已含 schemaVersion，统一型为默认；转换函数仅在版本分叉时保留/删除”，
  或删除该转换函数。
- 这是**文档级 important**，不是 read/write base 字段或 `schemaVersion` 的
  wire 不一致，也不构成 document-level blocking。

---

## 3. 剩余文档级 blocking

**0 条。**

- R-01 指定的端口/输出/引用形状已覆盖，未发现 WP-03 仍有 blocking。
- R-02/R-06 已按定向要求修复；未发现 WP-02/WP-06 仍有 document-level
  blocking。
- R-05 已把非递减语义及 `output-revision.ts` 注释更新明确为 CCB 契约决定，
  不再是文档级矛盾。
- R-04 仅有 WP-06 §2.1 的陈旧“无 schemaVersion”描述/多余转换型，属于
  document-level important，不是 blocking。

---

## 4. 仅属于 CCB/ARB 决策的开放项

以下不是文档级缺陷，不需要再用文档修订“修掉”，但冻结签收前必须由对应
主体记录：

1. **planDigest 方案 A/B 与 canonical 输入白名单**（AUD-05/R-03）：
   扩展 S2-05 还是另立 `FeatureOpPlanV1`；是否含 pins/summary、intent 词表、
   是否 bump S2-05 schema。WP-06 推荐 B；WP-01 已改为引用同一决定。
2. **definition 权威与 role/cardinality 来源**（WP-03）：
   `FeatureOutputPort` 版本化后继新增 role，还是沿用 S5-03
   `FeatureDefinitionPortV1`；读面 role/cardinality 的唯一来源与导出/投影方式。
3. **base 类型名/导出路径**（R-04 的 CCB 部分）：
   统一型下直接复用/别名 `FeatureOpBaseHistoryV1`/`HistoryTreeReadBaseV1`，
   还是直接导出 internal `HistoryPreviewBaseV1`；转换函数是否保留。wire 形状
   只有一个，不得并存两套。
4. **outputRevision 严格递增 vs 非递减**（R-05）：
   WP-03 选择非递减 + 策略推进；若 CCB 采用，需在 FeaturePort/OutputRevision
   ADR 中解释 “monotonic” 为 non-decreasing 并同步 `output-revision.ts`
   注释/契约版本；若要求严格递增，则废弃 stable/content-addressed 复用。
5. **多 op 组 digest 公式与成员 enforce 策略**（R-02）：
   `expectedGroupPlanDigest` 的 canonical 序列化、`members[i].expectedPlanDigest`
   在用户可见 enforce 下是否全部必填；与 planDigest 方案 A/B 同批记录。
6. **C7 `applyFeatureOps` 的最终形态**：
   带信封时作为新组 transport，无信封保留 legacy adapter；是否在原位改写
   v1.86 的 “one native undo” 注释/结果，还是另立 additive 方法。
7. **`HistoryTreeReadFatalCode` 的 constituent 导出方式**：
   type-only re-export 还是内联字面量联合；freeze/bundle 的精确模块路径。
8. **版本/发布/AIRR/队列**：DQ-01（1.90 签收/冻结）、DQ-03（one-undo 默认）、
   DQ-14（D-R5 范围）、DQ-16（S2-05/06 AIRR）、DQ-26（X-33 schema ADR）；
   S2-01/02/03/04/05/06 AIRR Owner 批准；1.91 版本列车与 freeze/bundle/
   `INTERFACE-FREEZE-MATRIX.md` 更新；`FeatureOpBaseHistoryV1` 等 public 类型
   的实际冻结登记。

---

## 5. 结论：能否进入冻结评审

- **可以进入 CCB/ARB 冻结评审（作为评审材料）**：本轮定向复核未发现
  document-level blocking；R-01、R-02、R-05、R-06 已 fixed，R-04 只剩一条
  文档级 important 的陈旧描述/多余转换型，修正后即可作为评审输入。
- **不是可直接冻结签收**：冻结前仍需：
  1. 修 WP-06 §2.1 的“WP-02 读 base 无 schemaVersion”陈旧描述与转换型
     （统一型已成立；删除或降格为版本分叉专用）；
  2. 由 CCB/ARB 记录第 4 节的开放项（尤其 planDigest、definition 权威、
     base 类型名/导出、outputRevision 单调语义、组 digest、C7 形态）；
  3. 完成 S2 AIRR/DQ/版本列车/freeze-bundle 的正式记录。
- 结论：**进入冻结评审：可以；冻结签收：尚不可以**。

---

## 6. 不宣称

- 本文件不是接口冻结、不是 AIRR/ADR 批准、不是 CCB/ARB 签收、不是实现
  授权、不是证据；不改变任何版本号或 Gate/Stage/release 状态。
- 不宣称 R-01..R-06 已由 CCB/ARB 关闭；本文件只判定当前文档的定向状态。
- 不宣称任何提案已修复/已冻结/已实现；本次未修改任何提案。
- 不宣称 S2-01/02/03/04/05/06 AIRR、ADR-MAP-08/09/16、DQ-01/03/14/16/26
  已批准/已冻结/已实现。
- 不宣称任何测试计数、真栈结果、性能数据或发布产物。
- 不宣称 P1-A/Phase 1/Gate/Stage/release 进展；Gate 不变：
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**
