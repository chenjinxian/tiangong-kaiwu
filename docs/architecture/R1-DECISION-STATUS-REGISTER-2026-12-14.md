# R1 决策状态登记 — D-R12/D-R13/D-R14（2026-12-14）

> **状态：登记（非批准/非签字/非冻结/非发布/非法律意见）。** 本文件只登记 R1-2/R1-3/R1-4
> 三份 AIRR 的 26 条决策请求（D-R12-1..8、D-R13-1..8、D-R14-1..10）的当前状态；
> **不代替 Owner/ARB/CCB 签字**，不构成 CCB 受理为 Approved、接口冻结、发布或能力声明。
>
> - 日期：2026-12-14；槽位：A0（治理/接口/许可/人员；SP1/SP8）；证据等级：**E0/E1**
>   （文档核对；未执行实现、构建、测试或真栈）。
> - 关联 taskId：**A-C0**（0 行治理包；覆盖 `docs/dispatch/2026-12-14/SLOT-A0.md` §3 第 1 项）、
>   **X-001**（版本列车语境；**本文件不是 X-001 冻结**）。
> - 关联 AIRR：[`AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md`](./AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md)、
>   [`AIRR-R1-3-SKETCH-SEMANTICS-2026-12-14.md`](./AIRR-R1-3-SKETCH-SEMANTICS-2026-12-14.md)、
>   [`AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md`](./AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md)（均 Proposed/未批准）。
> - 关联 CCB：[`CONTRACT-CHANGE-BOARD.md`](./CONTRACT-CHANGE-BOARD.md) 中 `CCB-20261214-002`
>   （R1-2）、`CCB-20261214-003`（R1-3）、`CCB-20261214-004`（R1-4）——均为 **Proposed**；
>   编号为 **A0 登记建议号，待 Owner/CCB 确认；Proposed 不是批准**。
> - 关联矩阵：[`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md) §2.5（A0 登记，非冻结）；
>   矩阵**无 1.96/1.97 冻结行**，`LubanFeatureRpcInterface` 当前仍为 **1.95.0**（矩阵 §2）。

---

## 1. 结论与边界

1. R1-2/R1-3/R1-4 共 **26 条决策全部“待决”（pending-decision）**：三份 AIRR 均在文末声明
   Owner/ARB/CCB **未签**（见 §2 逐字引用）；没有任何一条 D-R12/D-R13/D-R14 被 Owner、ARB
   或 CCB 批准、拒绝或撤回。
2. 本文件是 **A0 工程侧登记**（E0/E1）：不代替签字、不构成 CCB 受理为 Approved、不改 Gate/Stage、
   不改能力账本、不构成发布或冻结。
3. 唯一已批准的 R1 决策是 R1-1a 的 **D-R1A-1..11**（Owner 2026-12-14；ARB/CCB 同签，X-43），
   仅作对照（§8），**不并入本次 26 条**。X-43 仅覆盖 `CCB-20261213-001`/`CCB-20261213-002`/
   `CCB-20261214-001`，**不覆盖 D-R12/D-R13/D-R14**。
4. R1-3 D-R13-7 建议的 **X-44 未登记**（§7）；批准前不得写入 `EXCEPTIONS.md`。
5. 版本提案（R1-2 = 1.96.0、R1-3 = 1.97.0、R1-4 不单独 bump）**均未实施、未进矩阵、未冻结**
   （§6）。

---

## 2. 状态判定依据（AIRR 文末签字原文）

| AIRR | 文末签字原文（逐字） | 行号 | 结论 |
|---|---|---|---|
| R1-2 | 「Owner 签字：未签。」「ARB/CCB：未签。」「结论：草案；修改/批准前不得实现。」 | `AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:1049-1051` | Proposed/未批准；26 条中 8 条待决 |
| R1-3 | 「Owner/ARB/CCB 签字：未签。」「结论：**Proposed / 未批准**；不得据此开工产品代码。」 | `AIRR-R1-3-SKETCH-SEMANTICS-2026-12-14.md:908-909` | Proposed/未批准；26 条中 8 条待决 |
| R1-4 | 「Owner 签字：未签。」「ARB/CCB：未签。」「Owner/ARB/CCB 签字：未签。」「结论：**Proposed / 未批准**；不得据此开工产品代码。」 | `AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1130-1132、1141-1142` | Proposed/未批准；26 条中 10 条待决 |

三份 AIRR 的文首/评审结论亦自述“不是证据、不是 QA/CCB/ARB/Legal 签字、不是发布”
（`AIRR-R1-4:1-10`）、“不预设批准”（`AIRR-R1-3:888`）。因此下表状态一律为 **待决**；
“所需签字”均为 Owner/ARB/CCB（个别条目另有配对/ADR/例外门），**当前无任一签字**。

---

## 3. R1-2 决策状态（D-R12-1..8，全部待决）

> 来源：`AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md` §10（:1036-1047）；版本提案见 §5.2（:794-811）。
> 关联 CCB：`CCB-20261214-002`（Proposed，A0 建议号）；矩阵登记：§2.5（非冻结）。

| 决策 ID | 问题（压缩） | AIRR 推荐 | 当前状态 | 状态依据（AIRR 文末签字原文 + 行号） | 所需签字 | 关联 CCB 条目 | 关联矩阵行 |
|---|---|---|---|---|---|---|---|
| D-R12-1 | 单一 canonical 命名与合并：一个 `HistoryRow`/`InputEdge`/`OutputPort`/`FeatureCommand`/`Journal`/`UndoGroup`；`HistoryRowV192`/`HistoryPortV192` 仅作被合并现状；旧读 `Legacy*` 只读 | 批准 | **待决**（pending-decision） | 「Owner 签字：未签。」「ARB/CCB：未签。」（`AIRR-R1-2:1049-1050`） | Owner/ARB/CCB | CCB-20261214-002（Proposed，A0 建议号） | §2.5 登记；无 1.96 冻结行 |
| D-R12-2 | `onMissingInput = fail/suppress-consumer/ignore-optional`；canonical 行必填、默认 `fail`；旧 `optional` 只读映射 | 批准 | **待决**（pending-decision） | 「Owner 签字：未签。」「ARB/CCB：未签。」（`AIRR-R1-2:1049-1051`） | Owner/ARB/CCB | CCB-20261214-002（Proposed） | §2.5；无 1.96 冻结行 |
| D-R12-3 | `paramsRef` 按 rowKind 判别（envelope/sketch/variable）；digest 复用 `computeParamsDigest`；locator 由 R2 铸造 | 批准 | **待决**（pending-decision） | 「Owner 签字：未签。」「ARB/CCB：未签。」（`AIRR-R1-2:1049-1051`） | Owner/ARB/CCB | CCB-20261214-002（Proposed） | §2.5；无 1.96 冻结行 |
| D-R12-4 | scope 级单 `rollbackCursor` + 行级 suppression 派生；删 canonical 行级 rollback；R2 持久化/R3 显示 | 批准 | **待决**（pending-decision） | 「Owner 签字：未签。」「ARB/CCB：未签。」（`AIRR-R1-2:1049-1051`） | Owner/ARB/CCB | CCB-20261214-002（Proposed） | §2.5；无 1.96 冻结行 |
| D-R12-5 | 一个 `FeatureCommand`：preview=commit 同 plan/`planDigest`、强制 idempotencyKey、receipt、一个 journal/undo；reference evaluator 移出 production barrel | 批准 | **待决**（pending-decision） | 「Owner 签字：未签。」「ARB/CCB：未签。」（`AIRR-R1-2:1049-1051`） | Owner/ARB/CCB | CCB-20261214-002（Proposed） | §2.5；无 1.96 冻结行 |
| D-R12-6 | 跨仓/版本：shared 先行、私有 backend `link:` 配对、web 配对；提案 `interfaceVersion` 1.96.0（工作树未冻结）；freeze/bundle/OpenAPI/naming 同批；最小真栈 smoke | 批准 | **待决**（pending-decision） | 「Owner 签字：未签。」「ARB/CCB：未签。」（`AIRR-R1-2:1049-1051`） | Owner/ARB/CCB＋私有 backend/web 配对确认 | CCB-20261214-002（Proposed） | §2.5；无 1.96 冻结行 |
| D-R12-7 | `UndoGroup` 唯一 undo 权威；`JournalToken`= `HistoryBase` 四字段投影；Agent batch=一个命令/一事务/一 undo；旧 `partial` 退役（breaking） | 批准 | **待决**（pending-decision） | 「Owner 签字：未签。」「ARB/CCB：未签。」（`AIRR-R1-2:1049-1051`） | Owner/ARB/CCB＋私有 backend/web（CCB 记录 breaking） | CCB-20261214-002（Proposed） | §2.5；无 1.96 冻结行 |
| D-R12-8 | `plane`/`derived` feature-backed（owner=feature、paramsRef=envelope、可有输出）；旧无 owner 行只读 | 批准 | **待决**（pending-decision） | 「Owner 签字：未签。」「ARB/CCB：未签。」（`AIRR-R1-2:1049-1051`） | Owner/ARB/CCB | CCB-20261214-002（Proposed） | §2.5；无 1.96 冻结行 |

---

## 4. R1-3 决策状态（D-R13-1..8，全部待决）

> 来源：`AIRR-R1-3-SKETCH-SEMANTICS-2026-12-14.md` §10（:886-899）；版本提案见 §5.3（:734-747）。
> 关联 CCB：`CCB-20261214-003`（Proposed，A0 建议号）；矩阵登记：§2.5（非冻结）。

| 决策 ID | 问题（压缩） | AIRR 推荐 | 当前状态 | 状态依据（AIRR 文末签字原文 + 行号） | 所需签字 | 关联 CCB 条目 | 关联矩阵行 |
|---|---|---|---|---|---|---|---|
| D-R13-1 | RegionRef 显式 `pin`（`live`/`pinned`）；旧 payload 缺省按 legacy-pinned（designHash 永不校验）；新写必填显式；feature 写 parser 对缺省 fail-closed | 批准显式字段 + 旧 payload=legacy-pinned | **待决**（pending-decision） | 「Owner/ARB/CCB 签字：未签。」（`AIRR-R1-3:908`） | Owner/ARB/CCB | CCB-20261214-003（Proposed，A0 建议号） | §2.5 登记；无 1.97 冻结行 |
| D-R13-2 | 语义 designHash allowlist + 旧 whole-definition hash 行 dual-verify + 首次成功编辑惰性升级；不批量迁移 | 批准 allowlist + dual-verify + 惰性升级 | **待决**（pending-decision） | 「Owner/ARB/CCB 签字：未签。」（`AIRR-R1-3:908-909`） | Owner/ARB/CCB | CCB-20261214-003（Proposed） | §2.5；无 1.97 冻结行 |
| D-R13-3 | `SketchPlaneRefV2.ref` 允许 `plane`/`face`；`createSketchV2` additive `planeRef`+`imprint`（复用 `project`）；面来源方案 1（`resolveFaceRef` 返回 canonical FaceRef） | 批准 `plane`/`face` + create additive + 方案 1 | **待决**（pending-decision） | 「Owner/ARB/CCB 签字：未签。」（`AIRR-R1-3:908-909`） | Owner/ARB/CCB＋viewer 消费方确认 | CCB-20261214-003（Proposed） | §2.5；无 1.97 冻结行 |
| D-R13-4 | `SolverNeutralSketchIR`→`SketchSolveInput`（`sketch-solve-input/1`）；over/failed DOF 解耦；新增 `SketchSolveView`；`applySketchEdit` success 带 solve | 批准重命名 + DOF 解耦 + view + edit solve | **待决**（pending-decision） | 「Owner/ARB/CCB 签字：未签。」（`AIRR-R1-3:908-909`） | Owner/ARB/CCB | CCB-20261214-003（Proposed） | §2.5；无 1.97 冻结行 |
| D-R13-5 | `previewSketchEdit` default-off 零写；幂等/undo 严格以 R1-2 为门；`idempotencyKey`/`expectedPlanDigest` 只在 FeatureCommand；sketch payload 不另立 key | 批准契约先行 + R1-2 产品门 | **待决**（pending-decision） | 「Owner/ARB/CCB 签字：未签。」（`AIRR-R1-3:908-909`） | Owner/ARB/CCB | CCB-20261214-003（Proposed） | §2.5；无 1.97 冻结行 |
| D-R13-6 | 依赖 R1-2=1.96.0，R1-3 单 bump **1.97.0**；`v2-fields.ts` 拆分去 shim；六个 freeze/bundle/OpenAPI/naming 同批；X-41 `.bim` fixture；e2e 硬 pin 改写 pinned/live 不得 skip | 批准单 bump + 拆分 + 同批生成物 + e2e 改写 | **待决**（pending-decision） | 「Owner/ARB/CCB 签字：未签。」（`AIRR-R1-3:908-909`） | Owner/ARB/CCB | CCB-20261214-003（Proposed） | §2.5；无 1.97 冻结行 |
| D-R13-7 | shared→backend→web 原子配对；旧 payload 缺 pin 按 pinned 只读 + 旧 hash dual-verify 登记 **X-44**（未登记）；无默认双读/双写窗；回滚须在新行产生前 | 批准原子配对 + X-44 登记 + 无默认兼容窗 | **待决**（pending-decision） | 「Owner/ARB/CCB 签字：未签。」（`AIRR-R1-3:908-909`）；“待登记 X-44，未登记前只能 strict-only”（:905-906） | Owner/ARB/CCB＋A0/EXCEPTIONS（X-44 登记，未发生） | CCB-20261214-003（Proposed） | §2.5；无 1.97 冻结行 |
| D-R13-8 | `SolverNeutralSketchIR→SketchSolveInput` 为 shared 类型改名（wire 不变）；`schemaVersion` 由 R1-2 `FeatureCommand` 承载，sketch payload 不另立 | 批准 amend ADR-SK-05/06（或在 2.0 前保留现名） | **待决**（pending-decision） | 「Owner/ARB/CCB 签字：未签。」（`AIRR-R1-3:908-909`） | Owner/ARB/CCB＋ADR-SK-05/06 amend（ARB） | CCB-20261214-003（Proposed） | §2.5；无 1.97 冻结行 |

---

## 5. R1-4 决策状态（D-R14-1..10，全部待决）

> 来源：`AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md` §10（:1115-1128）；版本口径见 §5.2（:834-853）。
> 关联 CCB：`CCB-20261214-004`（Proposed，A0 建议号）；矩阵登记：§2.5（非冻结）。

| 决策 ID | 问题（压缩） | AIRR 推荐 | 当前状态 | 状态依据（AIRR 文末签字原文 + 行号） | 所需签字 | 关联 CCB 条目 | 关联矩阵行 |
|---|---|---|---|---|---|---|---|
| D-R14-1 | definition-first：唯一 `source.json`（17 definitions + 21 variants + 22 aliases）；registry/overlay 降为 traceability crosswalk；amend ADR-MAP-20 MF-A / ADR-FT-04 | 批准 | **待决**（pending-decision） | 「Owner 签字：未签。」「ARB/CCB：未签。」（`AIRR-R1-4:1130-1131`） | Owner/ARB/CCB＋ADR amend | CCB-20261214-004（Proposed，A0 建议号） | §2.5 登记；不单独 bump（随 train） |
| D-R14-2 | 17 canonical `interfaceId` + 21 variants + 22 legacy alias；`FeatureOp.featureType` 兼容窗仍接受 22 字符串；2.0 paired 才改 wire；不新增 V1/V2/V3 | 批准 | **待决**（pending-decision） | 「Owner 签字：未签。」「ARB/CCB：未签。」（`AIRR-R1-4:1130-1132`） | Owner/ARB/CCB | CCB-20261214-004（Proposed） | §2.5；随 train |
| D-R14-3 | 版本词汇分离（`definitionVersion`/`variantId`/`paramsSchemaVersion`/`paramsSchemaId`/`paramsFormatVersion`）；`FeatureVersionPin={definitionVersion,variantId,paramsSchemaVersion}`；与 R1-2 同批 | 批准 | **待决**（pending-decision） | 「Owner 签字：未签。」「ARB/CCB：未签。」（`AIRR-R1-4:1130-1132`） | Owner/ARB/CCB＋与 R1-2（D-R12-3）同批 | CCB-20261214-004（Proposed） | §2.5；随 train |
| D-R14-4 | `plane` 为 17 canonical definitions 之一（`cPlane` 为 alias）；`twistExtrude` planned + 新 `PartStudio/twist_extrude` F1 registry 行；GS 仍 21 | 批准 | **待决**（pending-decision） | 「Owner 签字：未签。」「ARB/CCB：未签。」（`AIRR-R1-4:1130-1132`） | Owner/ARB/CCB（ARB 确认计数） | CCB-20261214-004（Proposed） | §2.5；随 train |
| D-R14-5 | 删除 `feature-definition-v1.ts` 及测试；`opDsl`/GS SPI/manifest runtime/params validator 改读生成物；`FeatureFormModel` deprecated read-only；web 不切表单 | 批准 | **待决**（pending-decision） | 「Owner 签字：未签。」「ARB/CCB：未签。」（`AIRR-R1-4:1130-1132`） | Owner/ARB/CCB | CCB-20261214-004（Proposed） | §2.5；随 train |
| D-R14-6 | R1-4 不单独 bump `interfaceVersion`（搭 1.96.0 train）；freeze/bundle/golden/矩阵/naming 同批；新 golden hash 有意变更并 CCB 记录；不发布/不 push/不打 tag | 批准 | **待决**（pending-decision） | 「Owner 签字：未签。」「ARB/CCB：未签。」（`AIRR-R1-4:1130-1132`） | Owner/ARB/CCB | CCB-20261214-004（Proposed） | §2.5；不单独 bump（随 train） |
| D-R14-7 | source 以真实 `FeatureParams`/backend zod 重新 authoring；禁止逐字迁移 shadow `paramsSchema`；`paramsSchemaVersion` 是元数据非 params 必填；生成器 parity 测试 | 批准 | **待决**（pending-decision） | 「Owner 签字：未签。」「ARB/CCB：未签。」（`AIRR-R1-4:1130-1132`） | Owner/ARB/CCB | CCB-20261214-004（Proposed） | §2.5；随 train |
| D-R14-8 | alias 受控 `executionOverrides`（evaluator/toolSpec/capability/AI/i18n/tests/risk/hitl/preview）；booleanAdd/Subtract 等共享 variant 仍可区分；不丢 22 legacy 差异 | 批准 | **待决**（pending-decision） | 「Owner 签字：未签。」「ARB/CCB：未签。」（`AIRR-R1-4:1130-1132`） | Owner/ARB/CCB | CCB-20261214-004（Proposed） | §2.5；随 train |
| D-R14-9 | 保留 `provenance`（trust/recipe/signature/revocation）；不得以扩展名义删除；迁移另立 ADR | 批准 | **待决**（pending-decision） | 「Owner 签字：未签。」「ARB/CCB：未签。」（`AIRR-R1-4:1130-1132`） | Owner/ARB/CCB | CCB-20261214-004（Proposed） | §2.5；随 train |
| D-R14-10 | `FeatureParamsSchema.kind:"union"`（`match:"exactly-one"`）；`feature-params-schema.ts` 扩展为恰好一个 alternative；用于 `SweepParamsBySketch` 与 `SweepParamsByPath` 的互斥二选一；零/多匹配 fail-closed | 批准 | **待决**（pending-decision） | 「Owner 签字：未签。」「ARB/CCB：未签。」（`AIRR-R1-4:1130-1132`） | Owner/ARB/CCB | CCB-20261214-004（Proposed） | §2.5；随 train |

---

## 6. 版本提案（提案，未实施、未进矩阵、未冻结）

> 以下均为 AIRR 建议，**不是矩阵版本行、不是冻结、不是发布**；`contract-freeze.json` 当前
> 仍为 `1.95.0`，`contract-bundle.json` 未因本登记修改，未运行任何 `--update`。

| 切片 | AIRR 推荐版本 | 提案内容 | 当前事实 |
|---|---|---|---|
| R1-2 | **1.96.0** | `LubanFeatureRpcInterface.interfaceVersion` 1.95.0 → 1.96.0（工作树）；因导出声明改名/合并需 bump（`AIRR-R1-2:794-811`，D-R12-6 :1045） | **未实施、未进矩阵（无 1.96 行）、未冻结**；未改 `contract-freeze.json`/`contract-bundle.json`/任何 hash |
| R1-3 | **1.97.0** | 依赖 R1-2=1.96.0，单次 bump 至 1.97.0（`AIRR-R1-3:734-747`，D-R13-6 :897） | **未实施、未进矩阵（无 1.97 行）、未冻结**；同上 |
| R1-4 | **不单独 bump** | 随当时 train：R1-2 后为 1.96.0；若 R1-3 先合入则为 1.97.0（`AIRR-R1-4:834-853`，D-R14-6 :1124） | 无独立版本；**未实施、未进矩阵、未冻结** |

补充事实：

- `@luban-cad/shared` package semver 仍 **1.0.0**；跨仓版本权威是 `interfaceVersion` + freeze/bundle，
  本登记不单独 bump/发布包 semver（`AIRR-R1-2:801-802`、`AIRR-R1-4:849-850`）。
- 三份 AIRR 均明确“不把工作树 bump 当冻结/发布”，并要求 CCB 记录 1.96/1.97 为未签工作树 train
  （`AIRR-R1-2:803-807`、`AIRR-R1-3:745-747`、`AIRR-R1-4:844-848`）。
- 矩阵 §2 当前 `LubanFeatureRpcInterface` 为 **1.95.0**（`INTERFACE-FREEZE-MATRIX.md:31`）；
  本登记只在 §2.5 追加状态摘要，**不新增 1.96/1.97 版本行/冻结行**。

---

## 7. X-44 未登记（R1-3 D-R13-7 建议）

- R1-3 D-R13-7 建议：旧 payload 缺 `pin` 按 pinned 只读 + 旧 designHash 行 dual-verify 读取，
  属 X-41 之外的新增只读兼容面，**建议登记为 X-44：R1-3 legacy sketch ref/hash 只读兼容**
  （退出条件 R1-5/旧文档支持结束；`AIRR-R1-3:839-841、875、898`）。
- **X-44 当前未登记**：`EXCEPTIONS.md` 表中最高编号为 **X-43**（`docs/architecture/EXCEPTIONS.md:54`），
  全文无 X-44。D-R13-7 仍为待决；AIRR 明确“未登记前只能 strict-only，旧文档只读”
  （`AIRR-R1-3:905-906`）。
- 本登记**不登记 X-44、不批准 X-44、不预占编号生效**；D-R13-7 经 Owner/ARB/CCB 批准后，
  才可由 A0 按 `EXCEPTIONS.md` 格式登记。

---

## 8. 对照：D-R1A-1..11 已批准事实（不并入本次 26 条）

> 仅作状态对照，证明“已批准”的 R1 决策只有 R1-1a 的 11 条，与本文件 26 条（全部待决）不同。

- **Owner 批准**：D-R1A-1..11 由 Owner **2026-12-14 批准并授权实现**（`AIRR-R1-1A-IDENTITY-REFS-2026-12-14.md:435-450`）。
- **ARB/CCB 同签**：2026-12-14 由 `chenjinxian` 签署（单人项目例外 **X-43**；QA/Legal 不在内）
  （`AIRR-R1-1A:448`；`EXCEPTIONS.md:54`）。
- **CCB 条目**：`CCB-20261214-001` 记录为 **Approved**（`CONTRACT-CHANGE-BOARD.md:1238-1294` 正文条目、§9 表 :259）。
- **发布事实（仅对照）**：1.95.0 已 push `main` 并发布公开预览候选 `backend-20261214-r1a`
  （GitHub Pre-release；**非生产**；无 SBOM/产物签名/独立 QA 签收；**1.92 回滚对不存在**，
  回滚基线为 1.85 `backend-20261129b`）（`docs/RELEASE-backend-20261214-r1a.md:5-8、11-17、87-100、118`；
  `INTERFACE-FREEZE-MATRIX.md:31`）。
- **边界**：以上批准/签字仅覆盖 R1-1a（1.95.0）与对应 CCB 条目；**X-43 不覆盖 D-R12/D-R13/D-R14**，
  不得援引为本次 26 条的任何签字或先例。R1-1a 的发布是**非生产预览候选**，不是工业冻结/生产发布。

---

## 9. 登记映射与后续动作

| 切片 | CCB 条目（Proposed） | 矩阵登记 | 当前状态 | 解除待决所需 |
|---|---|---|---|---|
| R1-2 | `CCB-20261214-002`（A0 建议号，待 Owner/CCB 确认） | §2.5（非冻结） | 待决 8/8 | Owner/ARB/CCB 逐条签署 + 跨仓配对；CCB 受理转 Approved（另记，不由本文件代签） |
| R1-3 | `CCB-20261214-003`（A0 建议号，待确认） | §2.5（非冻结） | 待决 8/8 | 同上＋X-44 若获批另行登记；ADR-SK-05/06 amend |
| R1-4 | `CCB-20261214-004`（A0 建议号，待确认） | §2.5（非冻结） | 待决 10/10 | 同上＋ADR-MAP-20 MF-A/ADR-FT-04 amend；ARB 确认 17/21/22 计数 |

- CCB `CCB-20261214-001` 条目下的 **Decision update（A0，2026-12-14，仅事实登记）** 是对
  “未 push/tag/release”与发布记录时点差异的追加事实更正，**不改变原批准范围/签字**，也不影响
  本表 26 条状态。
- 本文件与 CCB/矩阵同批登记；状态变化时按 `CONTRACT-CHANGE-BOARD.md` §11 追加 `Decision update`，
  不改写历史。

---

## 10. 不宣称

- 不宣称 D-R12/D-R13/D-R14 任一条已批准、已拒绝、已冻结、已实现或已发布。
- 不宣称 Owner/ARB/CCB 已受理任一 R1-2/R1-3/R1-4 条目为 Approved；Proposed 不是批准。
- 不宣称 `1.96.0`/`1.97.0` 已实施、已进矩阵、已冻结或已发布；矩阵无对应版本行。
- 不宣称 X-44 已登记或已生效；不宣称 X-43 覆盖本次 26 条。
- 不宣称任何接口/schema/wire 已冻结、任何能力 `supported/full/covered`、任何 Gate/Stage 变化。
- 不宣称执行了实现、构建、测试、StandaloneDb、真栈或 QA；本文件为 E0/E1 文档登记。
- 不宣称 1.92 回滚对存在；不宣称 1.95 预览候选是工业生产发布。
- 不包含私有源码、私有路径、密钥、native 构建证据或客户数据。

---

## 11. 关联任务与验收对照

| taskId | 验收点（来源） | 本文对应章节/结论 |
|---|---|---|
| **A-C0** | “在 CCB/冻结矩阵登记 R1-2/R1-3/R1-4 的 D-R12/D-R13/D-R14 决策状态（批准/拒绝/待决），不代替签字”（`docs/dispatch/2026-12-14/SLOT-A0.md:36`） | §2 签字依据（原文+行号）；§3/§4/§5 三表 **26 行全部待决**；§9 CCB 3 条 Proposed + 矩阵 §2.5；header 与 §10 明确非签字/非冻结 |
| **X-001** | 版本列车语境（`phase1-task-registry.json:6669-6686`，`phase1Status: listed-blocked`）；本任务不是 X-001 冻结 | §6 版本提案；§10 不宣称冻结；X-001 状态不变（仍 `listed-blocked`，本登记不解除其阻塞） |
| 关联 AIRR | R1-2/R1-3/R1-4 决策逐条可回查 | §3/§4/§5 每行注明 AIRR §10 行号；§2 文末签字原文 |

**证据等级**：E0（文档事实核对）/E1（治理工件）；未执行实现、构建、测试或真栈；未运行
`git`、未运行任何 freeze/bundle `--update`、未修改任何 hash/版本。
