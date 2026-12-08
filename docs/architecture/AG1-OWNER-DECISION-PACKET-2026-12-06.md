# AG1 Owner 决策包（OWNER APPROVED 2026-12-06，OD-01..OD-05；OD-06 PENDING；2026-12-06 后续 B0/P-1/D-I 部分批准见 §0.0.1）

> 状态：**OWNER APPROVED 2026-12-06 (OD-01..OD-05)；OD-06 D-I 性能预算原 PENDING。2026-12-06 后续：B0-NAMING/B0-QUERY/B0-SKETCH 设计批准、B0-PARAMS 仅 P-1=A 与 ADR-0020 边界修订批准、D-I 仅 B0 硬不变量部分批准（见 §0.0.1）。**
> Owner chenjinxian 于 2026-12-06 书面选择“批准全部（Owner 签字）”：OD-01..OD-05
> **逐项批准（unconditional；不是附条件批准）**，签字人、日期与逐项范围见 §0.0/§12。
> 本批准是 **owner-acting**：不替代独立 ARB/Security/Legal 意见；不是格式冻结、
> 不是实现完成、不是 release，也不改变 G0/G1/Stage 1 或关闭任何 Gate。
> 本文件原由 A1（只读+文档）以 PENDING 决策包准备；2026-12-06 Owner 批准后，
> A1 列出的开放问题与风险保留，但**转为实施待解项（implementation pending）**，
> 不再是批准前置条件；它们不因批准而关闭。
> 本文件记录签字；其他 ADR/AIRR 的文首批准注记与索引状态已由同批文档更新回写。
> **2026-12-07 DOCS-CLEAN：clean commit `728ae63aab` 已创建但未 push/未 release；
> 工作树仅保留本批 docs 更新与 clean-commit bundle；Gate 不变。**
> Owner：chenjinxian
> 日期基准：2026-12-06
> 现行 Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；
> 无 release。** 许可项（ACIS/TrueForm/STEP/healing/OCCT/GPL/libslvs）保持 blocked。

## 0.0 Owner 签字记录（2026-12-06）

| 编号 | 对象 | Owner 选择 | 签字人 | 日期 | 批准范围（scope） |
|---|---|---|---|---|---|
| OD-01 | `ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md` | **批准（全部）** | chenjinxian | 2026-12-06 | 作为 ADR-MAP-05 的实现级附录；MAP15-D01..D15 与 §3–§10 实现规则（§2.2）；§2.3 不授权事项继续有效 |
| OD-02 | `AIRR-AG1-NAMING-2026-12-06.md` | **批准（全部）** | chenjinxian | 2026-12-06 | 持久身份/命名服务实现就绪基线：sketch entity/vertex/constraint/region、topology、body/part/output/feature 实例、mate connector 身份；ID 分配、tombstone、lineage、resolver 四态、preflight、迁移/回滚（该 AIRR §1/§9 范围） |
| OD-03 | `AIRR-AG1-PARAMS-2026-12-06.md` | **批准（全部）** | chenjinxian | 2026-12-06 | 参数/单位/表达式/公差实现就绪基线：`ParamValue`/`Quantity`/`Dimension`/`ExprWithUnits`/`EvalResult`/`Tolerance` 统一代数、单位/量纲/函数、变量/查询变量、字段元数据、eval/cache key、旧字段 dual-read 迁移 |
| OD-04 | `AIRR-AG1-QUERY-2026-12-06.md` | **批准（全部）** | chenjinxian | 2026-12-06 | QuerySpec/SelectionSpec 与两层解析实现就绪基线：SelectionInput/CompiledQuery/QueryResolution/QueryVariableRow/ResolvedAnchorBinding、文档锚点 resolver、解析四态/cardinality、有序选择/传播/Query Variable、cache/digest 与安全权威 |
| OD-05 | `AIRR-AG1-SKETCH-2026-12-06.md` | **批准（全部）** | chenjinxian | 2026-12-06 | 草图域与求解器中立契约实现就绪基线：13 实体草图域、约束 catalog、`SketchSolveResult`/`SketchOutput`、拖动求解会话、accept-as-driven、自动推断、profile/Region、旧 5 实体/19 约束迁移、求解器中立 IR/worker 边界 |
| OD-06 | D-I 性能预算（typed workspace/selection 首切片） | **未批准（PENDING）**；**2026-12-06 部分批准 B0 硬不变量（见 §0.0.1）** | chenjinxian | 2026-12-06（部分） | 数值预算仍 TBD-OWNER；E-01..E-07 决策时点 not-run（N9C 后续 E-01/02/03/05 PASS、E-04/06/07 PARTIAL；性能测量仍 not-run）；§7.6 预算表未填；B0 硬不变量已批准为首切片门 |

> **批准性质**：Owner 选择“批准全部（Owner 签字）”，未采用 §2.6/§3.6/§4.6/§5.6/§6.6
> 中的附条件批准/暂缓选项。因此 OD-01..OD-05 的批准本身不附条件；这些节中的条件清单
> 与开放项转为**实施门/实施待解项**，仍须在实现、schema/迁移评审、私有仓评审、配对发布
> 与真栈证据中逐项处理；不得写成“已关闭”或“已实现”。
> **不授权**：release、Gate/Phase B 一次性全开、独立 ARB/Security/Legal 结论、格式冻结、
> 许可项放行（ACIS/TrueForm/STEP/healing/OCCT/GPL/libslvs 仍 blocked）、native 改动、
> 批量迁移旧文档或 schema downgrade。

### 0.0.1 2026-12-06 后续 B0/P-1/D-I 批准记录（B0 决策层）

> Owner chenjinxian 于 2026-12-06 在 OD-01..OD-05 之后另行批准以下 B0 决策层项。
> 本记录不修改 OD-01..OD-05 的 AIRR/ADR 批准，也不改变 D-12/Phase B/Gate。

| 项 | 对象 | Owner 决定 | 范围 |
|---|---|---|---|
| B0-NAMING | `AG1-B0-NAMING-SCHEMA-MIGRATION-2026-12-06.md` | **批准** | B0 schema/迁移设计 + D-B0-01..08 推荐组：additive `LubanCAD 1.0.4`；随机 `mig_`+128-bit；B1 不 GC；`TopologyBinding`；additive `retiredUndo`；首次 v2 写显式 `DocumentIdentity`；workspace 删除保留 ledger + `workspaceDeleted` tombstone |
| B0-PARAMS | `AG1-B0-PARAMS-SCHEMA-ADR-0020-2026-12-06.md` | **部分批准** | P-1 = A（legacy `type:"any"` 只读透传；新写拒绝；v2 数值上下文拒绝；含 Any 文档可升级 v2，Any 行 `legacyReadOnly`）；ADR-0020 边界修订批准。**P-2..P-8 未批准，仍为 B1 实施门** |
| B0-QUERY | `AG1-B0-QUERY-ERRATA-AND-DESIGN-2026-12-06.md` | **批准** | Q-1 勘误（唯一 `PersistentRefV2`、`OutputRef` 走 `ReferenceTarget`）；Q-2 CH-Q2 规则（nodeId/queryHash/digest/写回）；拓扑锚点随 D-B0-04 采用按需 `TopologyBinding` |
| B0-SKETCH | `AG1-B0-SKETCH-SCHEMA-MIGRATION-2026-12-06.md` | **批准** | B0 schema/迁移设计（B0-OD-01）；AIRR-SKETCH §0.4 修订生效；X-05/X-11/S-4/AT-12/NR-008/009/010/conic 仍为 B1 实施门 |
| D-I | `D-I-PERFORMANCE-BUDGET-PROPOSAL-2026-12-06.md` | **部分批准** | 仅批准 P1 提案的 B0 硬不变量作为首切片门（flags-off 零额外 RPC/IPC/WS/tile/写/draw/listener；pick/hover 零服务端调用；取消 ≤100 ms 且零半写；冷开 target/head 不变）；绝对候选预算数值待首个生产构建基线后确认；OD-06 仅部分批准；E-01..E-07 决策时点 not-run（N9C 后续见 §0.0.2） |

> **共同边界**：批准为 owner-acting；不等于独立 ARB/Security/Legal、格式冻结、
> 实现完成、私有仓证据核验、release 或 Gate；许可项仍 blocked；本地 commit 未授权；
> contract bundle 仍 dirty（`--mode release` 仍被拒）。B1 实施门（schema/migration/
> private review、X-05/X-11、S-4/AT-12、NR-008/009/010、conic、shared 缺口、
> paired release）不因批准关闭。
> **2026-12-07 DOCS-CLEAN 更新（历史时点）**：clean commit `728ae63aab` 已创建
> （未 push/未 release）；bundle 已在该 commit 上重生成 `a59829b6…`（clean，
> ci/release PASS）。当前 clean bundle 见 §0.0.2 与 `AG1-PHASE-B-STATUS`
> （source `0e04e95d…`、bundle `15c234d9…`；2026-12-07 DOCS-FINAL2 复核：
> 已 push（HEAD=origin=06cb818307）、未 release）；上方 2026-12-06
> 时点 dirty 表述保留为历史；批准边界与 Gate 不变。

### 0.0.2 DOCS-FINAL 状态更新（2026-12-07；不改批准本身）

> 本节只更新可复核事实，不修改 OD-01..OD-06 / B0 / D-I 的批准状态：
>
> - DOCS-CLEAN3 当前基线：**47 test files / 1620 tests**；modeling **34 files /
>   1236 tests**；modeling freeze **33 modules `35b19c43…`**（manifest
>   `24875080…`）；contract bundle `15c234d9…`（source `0e04e95d…` clean，
>   ci/release PASS；2026-12-07 DOCS-FINAL2 复核：已 push
>   （HEAD=origin=06cb818307）、未 release）；RPC 1.88.0/1.1.0、
>   IPC 1.1.0。R2-BACKEND/R2-WEB 已局部只读接线（默认 off/只读），非配对发布/真栈。
>   DOCS-FINAL 的 46/1578、`c62d1a58…`、`a59829b6…` 与旧工作树 `773fa42f…`/dirty
>   为历史；文内 31/43/1363、32/44/1431、33/45/1505、45/1514、46/1561/1571/1574
>   等均为历史时点。
> - N9C 隔离栈 e2e：E-01/E-02/E-03/E-05 **PASS**；E-04/E-06/E-07 **PARTIAL**；
>   N3B narrow **PASS**；D-I 性能测量仍 not-run。
> - X-07 例外仍 **open**（运行时握手已实现为其退出项；真栈仅 N3B narrow，
>   发布产物/托管 native CI/进程内 `_nativeDb` 旁路未做；N7-FIX3 已补齐 public core 非 op 入口）；X-29 已由 N8 关闭。
> - Gate 不变：G0 NO-GO、G1 formal 0/15、Stage 1 未启动；无 release。

### 0.0.3 2026-12-07 DOCS-FINAL2 / DOCS-SYNC3 复核（#339；不改批准本身）

> 本节复核 Owner 批准记录与当前契约事实，不修改 OD-01..OD-06/B0/D-I 的批准状态。
>
> - **#339 批准记录在位**：§0.0/§0.0.1 逐项记录 Owner chenjinxian 2026-12-06
>   批准 **OD-01 `ADR-MAP-15`** 与 **OD-02..OD-05 四份 AG1 AIRR**
>   （NAMING/PARAMS/SKETCH/QUERY；“批准全部（Owner 签字）”，非附条件；
>   owner-acting，非独立 ARB/Security/Legal）。文件头/§0.1/README 索引与本节点
>   均标记 `OWNER APPROVED 2026-12-06`。
> - **D-I 数值仍 Pending**：OD-06 仅部分批准 B0 硬不变量（§0.0.1）；PB-WS-01..09
>   等绝对候选预算、+5%/+10% 回归、参考基线均未批准；E-01..E-07 的 N9C 结果为
>   E-01/02/03/05 PASS、E-04/06/07 PARTIAL；**D-I 性能测量仍 not-run**。
> - **实际复核值（2026-12-07）**：shared 47 files/1620 tests PASS；modeling
>   34 files/1236 tests PASS；web 200 files/3223 tests PASS（DOCS-FINAL2 时点；
>   DOCS-FINAL3 最终 202/3272）；
>   `check-contract-freeze` OK（Feature RPC 1.88.0 / legacy 1.1.0）；
>   `check-contract-bundle --mode ci|release` OK（source `0e04e95d…` clean）；
>   modeling freeze 33 modules `35b19c43…`；bundle `15c234d9…`。
> - **push 状态**：branch `stage0b-gate-only-20261202` 的
>   `HEAD=origin=06cb818307…`；此前“未 push/未 release”中的 push 部分已被本复核
>   取代；**仍未 release，G0 NO-GO、G1 formal 0/15、Stage 1 未启动不变**。
> - 文内决策时点的 RPC **1.87.0**、artifact **1.85/1.86** 为历史；当前源码 RPC
>   为 **1.88.0**（ADR-MAP-16 DRAFT），artifact 重建仍为发布硬前提。

### 0.0.4 2026-12-07 DOCS-FINAL3 最终同步（#339 批准状态不变）

> 本节只更新事实与 OPEN 项，不修改 OD-01..OD-06/B0/D-I 的批准状态。
>
> - Web 最终 **202 files / 3272 tests PASS**（WEB-FIX-2；build/lint/typecheck:e2e
>   PASS；202/3252 为中间计数，200/3223/198/3212 为历史）；shared 47/1620、
>   modeling 34/1236 不变；契约门不变/PASS。
> - R1 `projectFeatureOp RAW_OP_KEYS` 缺 `paramsVersion`/`paramsDigest` 的旧记录
>   已 FALSE 并关闭（shared `params-envelope.ts` + tests 覆盖）。
> - **DOCS-X31 收口（2026-12-07）**：pre-M3 1.0.4 文档
>   `SCHEMA_PRE_M3_104_UNSUPPORTED` 定为 recreate-only（owner directive
>   2026-12-07；不构建 in-place repair，旧文档重建）；`v2-fields.ts` 语义由独立
>   validator freeze gate 覆盖（X-31 关闭）；`applyLubanCad104Migration` 非跨阶段
>   all-or-nothing 登记为 X-32（仅支持 CLI/staged）。不得宣称兼容/已修复/Gate/
>   release 关闭。
> - X-07 仍 open：public Element/GeometryPart BRep write/restore 未门控、native
>   build wiring 3 hunks 未提交、`BRepData` tag downgrade、既有 static-gate drift。
> - D-I 数值仍 Pending；不宣称 release/artifact 1.88/真栈/Gate/Stage 关闭。

---

## 0. 本包解决什么、不解决什么

### 0.1 待决对象

| 编号 | 待决对象 | A1 准备时状态（2026-12-06，历史） | Owner 决定（2026-12-06） |
|---|---|---|---|
| OD-01 | `ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md` | Draft；Pending Owner approval；S-1 实现级 ADR 门禁未关闭 | **批准（全部）**；见 §0.0/§2.6 |
| OD-02 | `AIRR-AG1-NAMING-2026-12-06.md` | Draft；Pending Owner approval；红队结论 Not ready（N-1/N-5 等） | **批准（全部）**；条件转为实施待解项 |
| OD-03 | `AIRR-AG1-PARAMS-2026-12-06.md` | Draft；Pending Owner approval；红队结论 Ready with conditions（P-1/P-2 等） | **批准（全部）**；P-1/P-2 等转为实施待决项 |
| OD-04 | `AIRR-AG1-QUERY-2026-12-06.md` | Draft；Pending Owner approval；红队结论 Not ready（Q-1/Q-2） | **批准（全部）**；Q-1/Q-2 转为实施待决项 |
| OD-05 | `AIRR-AG1-SKETCH-2026-12-06.md` | Draft；Pending Owner approval；红队结论 Not ready（S-1/S-2/S-3/S-4/S-5） | **批准（全部）**；与 OD-01 同日批准 |
| OD-06 | D-I 性能预算（`AIRR-2026-12-06-TYPED-WORKSPACE-SELECTION-RUNTIME.md` §7.4/§11） | D-A..D-J 已批准（D-I 仅批准必跑项）；**D-I 的数值预算仍 TBD-OWNER**；E-01..E-07 决策时点 not-run（N9C 后续见 §0.0.2） | **PENDING**（未批准；数值表未填）；**2026-12-06 部分批准 B0 硬不变量（见 §0.0.1）；绝对数值仍 PENDING，E-01..E-07 决策时点 not-run（N9C 后续 E-01/02/03/05 PASS、E-04/06/07 PARTIAL）** |

> 上表“A1 准备时状态”保留为历史时点文本；Owner 2026-12-06 签字后以 §0.0 为准。
> OD-01..OD-05 的 Pending 状态已由 Owner 签字取代，但**批准不等于实现完成**。
> OD-06 的 AIRR 首切片已获 Owner 2026-12-06 批准，但 D-I 性能预算尚未给出数值，
> 仍按 PENDING/not-run 处理。**2026-12-06 后续：B0-NAMING/QUERY/SKETCH 设计与
> B0-PARAMS 的 P-1/ADR-0020 已批准；D-I 仅 B0 硬不变量部分批准（§0.0.1）；
> 绝对数值与 E-01..E-07 决策时点 PENDING/not-run（N9C 后续见 §0.0.2）。**

### 0.2 已批准但**不属于**本包再次表决的对象

- **D-01..D-11**：Owner 2026-12-06 已按推荐解批准，记录在
  `CANONICAL-CONFLICT-DECISIONS-2026-12-06.md` §4；本包不重新表决。
- **D-12**：同一登记仅把“ADR-MAP-15 + 四份 AG1 AIRR”登记为 Phase B 前置门禁，
  其签署时点**不构成 AIRR/ADR-MAP-15 批准**；D-12 的登记立场不因本包改变。
  **2026-12-06 后续**：Owner 在同日通过本包 OD-01..OD-05 对 ADR-MAP-15 与四份
  AIRR 作出单独批准；D-12 本身仍只是门禁登记，不是 Phase B 开工开关。
- **F-01..F-05**：Owner 2026-12-06 已按推荐批准，记录在
  `CONTRACT-FORMAT-DECISIONS-2026-12-06.md` §6.2；但**不是格式冻结、不是实现
  授权、不是真栈证据**。本包不重新表决；F-01..F-05 的落地状态仍按其 §0.4/§6.2。
- **Typed workspace AIRR D-A..D-J**：Owner 2026-12-06 已批准首个受控沙箱切片；
  本包只处理其中遗留的 **D-I 性能预算口径**，不重新表决 D-A..D-H/J。
- **ADR-MAP-01..14**：Owner 2026-12-05 已批准契约方向；本包不修改其原文。
  ADR-MAP-15 仅是 ADR-MAP-05 的实现级附录，批准前冲突以已批准原文为准。

### 0.3 当前基线（本包引用口径）

| 项 | 当前值/状态 | 来源 |
|---|---|---|
| shared 全量 | **43 test files / 1363 tests PASS** | `AG1-PHASE-B-STATUS-2026-12-06.md` §1 |
| shared `src/modeling` | **31 modules / 31 test files / 1018 tests** | 同上 |
| modeling freeze | `modeling-contract/1`；31 modules；sourceHash `sha256:5d96a8ce5d1601666e44654c46c988040519d8e982fd1ecccbe0d7b6e1881682`；manifest 文件 SHA-256 `22f173cde2cca455a37a07ca4c67193c3d1031eaaef072112784777d24d7c623` | 同上 |
| RPC 契约 | `LubanFeatureRpcInterface` **1.87.0**；`LubanRpcInterface` 1.1.0；`LubanIpcInterface` 1.1.0 | `AG1-PHASE-B-STATUS` §1 |
| 已发布/本地 artifact | 已发布 artifact **1.85.0**；本地 artifact **1.86.0**；源码 RPC **1.87.0**；发布前必须重建到 1.87 | `AG1-PHASE-B-STATUS` §2、`BACKEND-CONTRACT-HANDOFF-2026-12-06.md` |
| 参考 harness | 23 suites / 311 cases；`run-all` 25/25 PASS（记录时点；INT 未复跑） | `AG1-PHASE-B-STATUS` §1 |
| registry/page-map | 126 rows（122 非 X + 4 X）；page-map 154 rows（153 页面 + 1 non-page）；`reconciliation=unreconciled`（150/153 未闭合） | `CANONICAL-CONFLICT-DECISIONS` §5 |
| typed workspace 首切片 | 定向 unit/jsdom 10 files / 62 tests PASS；全量 web 195 files / 3087 tests PASS；E-01..E-07 真栈 e2e **决策时点 not-run**（N9C 后续 E-01/02/03/05 PASS、E-04/06/07 PARTIAL；见 §0.0.2） | `AIRR-2026-12-06-TYPED-WORKSPACE-SELECTION-RUNTIME.md` 文首/§14 |
| contract bundle | clean commit `728ae63aab` 上 `a59829b6…`（`source.dirty=false`、`dirtyEntryCount=0`）；`--mode ci`/`--mode release` 均 PASS；未 push/未 release（2026-12-06 决策时点曾 `source.dirty=true`，为历史） | `AG1-PHASE-B-STATUS` §1 |
| 当前已批准格式决策 | F-01..F-05 Owner 2026-12-06 按推荐批准；**未格式冻结/未全部实现** | `CONTRACT-FORMAT-DECISIONS` §0.4/§6.2 |
| 当前 P0 例外 | X-05（失效 2026-12-31）、X-11（失效 2026-12-31）、X-08（blocked）、X-15（2027-03-31）等保持 open | `EXCEPTIONS.md` |
| Gate | G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动 | 根 `CLAUDE.md`、各状态文档 |

> 计数只作“契约自检/参考模型”证据，不是产品实现、真栈、Onshape parity 或 Gate
> 证据。引用时不得把 1363/311/25/25 写成产品测试基线。

### 0.4 本包不是签字页的替代（历史说明；2026-12-06 已签）

A1 原文：Owner 可在 §8 或本包任意一项的“建议批准文本”处勾选并写日期；未勾选项
维持 Pending。**任何未在签字处逐项写明的批准，均不成立**；不得用“本包已存在”
代替 Owner 的书面选择。

> **2026-12-06 更新**：Owner 已在 §0.0/§12 逐项记录 OD-01..OD-05 批准（“批准全部，
> Owner 签字”）。OD-06 保持 Pending。A1 的上述规则作为历史说明保留；本包中
> “建议批准文本”的附条件选项未被采用为附条件批准，相关条件转为实施待解项。

---

## 1. “批准不等于”共同边界

以下边界对 Owner 2026-12-06 的 OD-01..OD-05 批准继续适用；批准是 owner-acting，
不替代独立 ARB/Security/Legal。无论 Owner 批准本包中的哪一项，以下事项均
**不因该批准而自动成立**：

1. **不等于独立 ARB/Security/Legal 意见。**
   当前 ARB 为 owner-acting（非独立意见）；Legal 未参与，ACIS/TrueForm/STEP/
   healing/OCCT/GPL/libslvs 仍 blocked；Security 未做独立评审。AIRR/ADR 中的
   “Owner+ARB”不得写成独立 ARB 意见。
2. **不等于格式冻结。**
   F-01..F-05 已批准但未冻结；本包中的 ADR/AIRR 批准不冻结 `shared` 类型、RPC/DTO、
   BIS/EC schema、params、manifest、ports 或 `contract-freeze.json`。冻结仍需版本
   bump、配对发布、旧 fixture 与证据。
3. **不等于实现完成。**
   shared 1363 tests 是契约/单元自检；未接 RPC/backend/产品路径，未做 StandaloneDb
   或真栈 e2e。T1-V/T1-AD 的 P2 债务（`RefScope` 格式校验、query 反向 adapter、
   `parseGsJsonValue`、`persistentRefToSelectionRef` 静默丢 owner lineage、
   `makeSelectionDomain` 归一、`toDisplayText` 重复、`SketchExternalRef` 导出遮蔽、
   ~~dirty bundle~~）仍按 `AG1-PHASE-B-STATUS` §1 登记，不因 OD-01..OD-05 批准而关闭；
   其中 dirty bundle 已于 2026-12-07 在 clean commit `728ae63aab` 上重生成
   `a59829b6…`（ci/release PASS；未 push/未 release）而关闭。
4. **不等于 release。**
   没有 release；发布需 shared → backend → web 配对、clean commit 重生成 bundle、
   产物 commit/digest/provenance、`verify-stack` 全绿；当前已发布 artifact 1.85.0
   与源码 RPC 1.87.0 不一致，重建产物是发布硬前提。
5. **不等于 Gate/Phase B。**
   G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动。D-12 只是
   Phase B 前置门禁的登记，不是开关；本包任何签字都不自动打开 Phase B 或关闭 Gate。
6. **不等于 P0 例外关闭/续期。**
   X-05/X-08/X-11/X-15 等保持现状。AIRR 批准不替代例外登记；X-05/X-11 在 Phase B
   前到期时必须关闭或书面续期，否则不得以过期例外开工。
7. **不等于私有证据已被公开仓核验。**
   K1 `regionId`、worker solver 生产默认、zod strip 逐类型、D20 缓存、私有 schema
   等只能在私有仓以受控证据指针回填；公开仓不出现私有路径、源码、密钥或 native
   构建证据。
8. **不等于产品能力可用。**
   不宣称 13 实体/约束全表/拖动/诊断/推断/Region/QueryEngine/Assembly/Drawing/
   BM/PMI 等已实现；不宣称 122/153 接口已对齐或 Onshape parity。
9. **不等于许可结论。**
   不改变 libslvs GPL-3.0-only 仅纯云 SaaS 专用 worker 的姿态；不授权 on-prem/
   客户端打包；不改变 ACIS/TrueForm/STEP/healing 的 Legal 状态。
10. **不等于计数成为产品证据。**
    31 modules/1363 tests、23 suites/311 cases、25/25 run-all 是契约/参考模型自检；
    不得写成产品实现、真栈或 Gate 证据。

---

## 2. OD-01：ADR-MAP-15（草图实现与迁移）

### 2.1 批准对象

`docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`：
作为 ADR-MAP-05 的**实现级附录**，批准其决定索引 MAP15-D01..D15，以及 §3–§10
的实现规则：

- `SketchDefinitionV2`/`SketchOutput`/`SketchSolveResult` 与 `paramsVersion=2`；
- 旧 `Sketch.params` 整体归为只读 `legacySolvedSnapshot` 与迁移证据规则；
- drag session RPC、帧零写、warm start、旧帧丢弃、松开一次 FeatureOp/undo group；
- solver-neutral IR、专用 Slvs worker 边界、MS 唯一写权威；
- profile/Region 提取资格与确定性；
- §8.1–§8.5 五个契约空洞裁决；
- 推断 provenance、accept-as-driven、一次用户动作一个 undo group；
- 版本列车/写者门与 X-05/X-11 处置。

### 2.2 批准后的授权范围（Owner 2026-12-06 已批准，以下范围生效）

Owner 于 2026-12-06 书面批准后，**仅**产生以下效果（已生效）：

1. ADR-MAP-15 作为 ADR-MAP-05 的实现解释/补充生效；MAP15-D01..D15 成为该域的
   实现级规则。
2. 允许 AIRR SKETCH 按 ADR-MAP-15 §0.4 同批修订：删除“不需要新增 ADR”、引用本
   ADR、重写迁移规则、把 A8/A10 标注为 `blocked on X-05`、补负例与证据边界。
3. AIRR SKETCH 已于 2026-12-06 批准（OD-05）；在 **AIRR SKETCH §0.4 修订完成**、
   实现级 schema/迁移评审通过、X-05/X-11 处置完成、`shared → backend → web`
   配对发布的前提下，允许启动草图 v2 契约/迁移/drag 会话/求解器中立 IR/region
   提取的实现工作。
4. 允许为上述实现准备旧 fixture、迁移 dry-run、StandaloneDb 计划与真栈 e2e 计划；
   这些准备不等于产品实现。

### 2.3 明确不授权的事项

- 不授权 image profile 启用（§8.1 默认 `profileEligible=false` 是批准后的默认；
  启用仍需 Owner/规格补遗 + `imageProfileSpec` + NR-010 裁决 + 负例 + 新 ADR/附录）。
- 不授权冻结 text profile、字体/glyph/asset 管线或 `imageId`/`cornerIds` 字段。
- 不新增 `"conflict"` status；不授权把 under-constrained 输出默认放给下游消费。
- 不授权持久化 `class:"reference"`；不授权新增第二套 `PersistentRef` 或
  `PersistentRef{kind:"sketchCurve"}` 扩展（OPEN-05 未决）。
- 不授权任何拖动配额/帧率/会话数/deadline/payload 数值；这些仍待 Owner 以 AT-12
  书面批准，未批准前 AT-12 记 **Not Runnable/No Pass**。
- 不授权 libslvs on-prem/客户端交付；不授权 native 改动、native 运行时握手或
  私有 native 证据进入公开仓。
- 不授权 bulk migration、schema downgrade、把 v2 展开回旧 solved params 冒充回滚。
- 不授权 Phase B 全面开工、release、Gate 关闭或 Stage 1 启动。
- 不修改 ADR-MAP-05 已批准的契约方向；与已批准原文冲突时仍以原文为准。

### 2.4 未决/开放项（批准后保持 open，转实施待解项）

> Owner 2026-12-06 批准未关闭以下任何一项；它们是实现、schema/迁移评审与发布前的
> 实施待解项，不是批准前置条件。

| ID | 未决项 | 批准后的处理 |
|---|---|---|
| B-15-01 | libslvs GPL-3.0-only（X-08，blocked） | 仅纯云 SaaS 专用 worker；on-prem 前替换绳墨或 Legal 结论；SBOM/许可清单同 PR |
| B-15-02 | text 字体/glyph 与 image 资产管线（OPEN-13/NR-010） | Owner 规格 + 字体/资产方案 + NR-010 裁决前不冻结字段 |
| B-15-03 | 交互/规模预算（S-4/OPEN-12） | 拖动 p95、solve deadline、会话/帧率/队列配额、1k/5k 基准待 Owner 以 AT-12 书面批准 |
| B-15-04 | 私有 backend 证据不可核验（CC-4） | K1 regionId、worker solver 生产默认、zod strip/D20 需私有仓受控证据指针 |
| B-15-05 | NR-008/009/010、conic §3.6.4 | 裁决前不冻结 skConstraint 绑定、ConstraintType 全集、skImage 返回字段、conic 分类 |
| B-15-06 | FeatureOp envelope（AG4/WP-10） | 无 `opId/baseRevision/idempotency`；拖动/推断 commit 不得宣称完整幂等/undo |
| B-15-07 | X-05 非 invertible 草图覆写（2026-12-31） | A8/A10 不得记 PASS；补可逆 op 或正式 HITL+审计 |
| B-15-08 | X-11 `strict:false`/无握手（2026-12-31） | Phase B 前关闭或书面续期；capability handshake + passthrough 实现 |
| B-15-09 | SK/Part Studio 规格副本不在公开仓（OPEN-15） | schema 冻结前 Owner 副本逐项核对并记录证据 |
| B-15-10 | `PersistentRef{kind:"sketchCurve"}`（OPEN-05） | 未批准前 curve 绑定只能退化为 owning entity + role |
| B-15-11 | GS/AG3 op-local runtime | 不在本 ADR；AG3/WP-04A 另行处理 |
| B-15-12 | `legacySolvedSnapshot` 保留规模/GC | 保留/压缩/GC 或 Owner 接受增长上限，纳入 AT-12 |
| B-15-13 | 旧迁移 per-reference 报告规模 | dry-run 基准 + UI 流程；Owner 接受成本 |
| B-15-14 | text 是否最终可作为 profile | 字体/glyph 方案 + 正/负例；不得用占位字形 |

### 2.5 对 shared/backend/native/release 的影响

| 层 | 影响 |
|---|---|
| shared | 草图/求解器/拖动契约、`SketchDefinitionV2`/`SketchOutput`/`SketchSolveResult`、`paramsVersion=2`、错误码；接口版本从 1.87.0 起按 CCB 列车 bump（1.88.0 仅为占位）；X-11 未关闭前 `strict:false` 不可作为忽略新字段依据 |
| backend（私有） | 私有 MS 的 v2 params/schema、迁移分类器、drag 会话、求解 worker/queue、solved-cache、undo 分组、审计；只做类别级说明，公开仓不写私有路径 |
| native | **无改动**；不改 `SolidKernel.h`、不改 native 运行时握手、不写 native 证据；libslvs 仍 GPL/仅 SaaS worker |
| release | 不 release；需 AIRR SKETCH 批准、schema/迁移评审、X-05/X-11 处置、paired `shared → backend → web`、clean bundle、StandaloneDb/真栈 e2e；当前 artifact 1.85/1.86 与源码 1.87 的差异必须先重建 |

### 2.6 Owner 实际批准记录（2026-12-06）

> **OD-01 批准：** 本人 **chenjinxian** 于 **2026-12-06** 批准
> `ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md` 作为 ADR-MAP-05 的
> 实现级附录；批准范围为其决定索引 MAP15-D01..D15 与 §3–§10 的实现规则（见 §2.2）。
> 所选选项：**2.6-A 无条件批准（全部）**，不是附条件批准。
> 本批准为 owner-acting：不替代独立 ARB/Security/Legal 意见，不冻结 schema/接口，
> 不打开 Phase B/Gate，不授权 release。§2.3 的不授权事项继续有效。
> 以下 A1 条件/未决项转为实施待解项，不因批准关闭：
> (a) 本 ADR 作为 ADR-MAP-05 实现级附录；
> (b) §8.1–§8.5 五项裁决（image 默认不合格、不新增 conflict status、under 默认
> 不可消费、Tolerance 10 子族适用性矩阵、禁止 `class:"reference"`）；
> (c) §4 `legacySolvedSnapshot` 与迁移证据规则；
> (d) §5 拖动协议与配额机制；
> (e) X-05/X-11 在实施前关闭或书面续期，A8/A10 在 X-05 关闭前不得记 PASS；
> (f) 未决项按 §12 处理，不得由实现默认。

**A1 原建议选项（历史；Owner 未采用附条件批准）：**

- [x] 2.6-A 按上述文本无条件批准 ADR-MAP-15（未决项保持 open）。
- [ ] 2.6-B 附条件批准（未采用）。
- [ ] 2.6-C 暂缓（未采用）。
- [ ] 2.6-D 拒绝（未采用）。

---

## 3. OD-02：AIRR-AG1-NAMING（持久身份与命名服务）

### 3.1 批准对象

`docs/architecture/AIRR-AG1-NAMING-2026-12-06.md`：持久身份/命名服务的**实现
就绪性**评审，范围包括 sketch entity/vertex/constraint/region、topology、
body/part/output/feature 实例、mate connector 身份，以及 ID 分配、tombstone、
lineage、resolver 四态、preflight、迁移与回滚。

批准对象**不是**新的 BIS schema 或 RPC 契约；这些仍需实现级 ADR/私有仓评审。

### 3.2 批准后的授权范围（Owner 2026-12-06 已批准，以下范围生效）

1. 接受该 AIRR 的范围、复用矩阵、跨仓影响、测试/回滚计划作为 Phase B 的基线。
2. AIRR 已于 2026-12-06 批准；允许在 **实现级 ADR/schema 评审 + 私有仓评审**
   通过后，实现：
   - backend 命名服务（ID 分配、tombstone、lineage、resolver、preflight）；
   - additive shared DTO（`StableId`、`RegionRef`、`TopologyRef`、`OutputRef`、
     `BodyId/PartId`、`FeatureInstanceId`、`RefScope` 等）与接口版本 bump；
   - 旧文档 dual-read、迁移 dry-run/report、回滚；
   - StandaloneDb 与真栈 e2e 计划。
3. 允许把 `AG1-CONTRACT-HARDENING` 的 CH-N1-01..03、CH-N2-01..04 作为该 AIRR 的
   批准条件/实现附件，前提是 Owner 在签字中明确写入。
4. 允许准备输入 fixture 与参考 harness 用例；harness 通过不是产品证据。

### 3.3 明确不授权的事项

- 不授权把 kernel FaceId/EdgeId、ECInstanceId、`bodyKey`、树 `id`、局部 int 当作
  持久身份。
- 不授权 `PartRef = BodyRef`、`partId = bodyId`、head fallback、area/index/nearest/
  centroid/bounding-box 回退。
- 不授权第二套数据库、第二套 undo、第二套选择权威、第二套 QueryEngine。
- 不授权批量改写旧文档、schema downgrade、跨文档引用假装完成。
- 不授权 Assembly UI、mates、3D mate solver（AG6）、Drawing/PMI。
- 不授权 TrueForm/内核替换、native 改动、libslvs on-prem。
- 不授权 release、Gate/Phase B 关闭或 Stage 1 启动。

### 3.4 未决/开放项（批准后保持 open，转实施待解项）

> Owner 2026-12-06 批准未关闭以下任何一项；它们是实现、schema/迁移评审、私有仓
> 评审与发布前的实施待解项，不是批准前置条件。

AIRR §9.1 的六项，以及红队/加固后的条件：

1. ADR-MAP-03 vs ADR-G2-07 §2.6：对称/多交叉 spline 是“命名服务优先”还是保留
   out-of-full 边界，需 Owner/ARB 明确。
2. 公开 DTO 与 ADR-MAP-03 §1.2 漂移：当前 `SketchRegionDto` 无 `regionId`，
   实现前必须核对私有 K1 实际落地范围，不能在公开契约假设已存在。
3. RefScope/version pin 依赖 WP-12A（AG2）：typed tabs/WorkspaceRef/VersionRef/
   ConfigContext 尚未成为公开契约；AG1 只能做同文档 + 当前 changeset/workspace，
   跨文档/version pin 不得假装完成。
4. FeatureOp envelope（`opId/baseRevision/idempotency`）属 AG4/WP-10；copy/undo/
   重试验收需对齐，但不因此推迟身份层。
5. MateConnectorRef 消费面：本 AIRR 只冻结身份与 ≥3 代表接口；15+ 接口归 AG2
   registry。
6. 私有 backend 访问限制：schema 类名、resolver、迁移脚本必须在私有仓评审并
   回填受控证据指针。

**A1 建议条件（历史；Owner 未采用附条件批准，以下转为实施待解项）：**

- C-N1：AIRR 必须在 Phase B 前补入 CH-N1-01..03（迁移判定树默认
  `legacy-unresolved`、hash/revision 证据、记录字段、零写/审计/回滚）。
- C-N2：必须补入 CH-N2-01..04（MS 唯一 ID 分配者、GS 只返回候选
  provenance/topologyIdMaps、写回分配/校验、conformance 双跑）。
- C-N3：拆分 N5：AG1 只验收同文档/当前 workspace 的 ID 保留与 copy/fork/import；
  跨文档/version restore 改记 AG2/WP-12A，不在 AG1 记 PASS。
- C-N4：AIRR 附表标注 N-3/N-4 的 schema 形状、N-6 feature stableId backfill、
  N-8 命名记录规模/保留策略（在私有仓以受控证据回填）。
- C-N5：实现级 ADR/schema 评审、X-11 关闭/续期、paired release 仍是实现门。

### 3.5 对 shared/backend/native/release 的影响

| 层 | 影响 |
|---|---|
| shared | additive DTO：`StableId`、`RegionRef`、`TopologyRef`、`OutputRef`、`BodyId/PartId`、`FeatureInstanceId`、`RefScope`；`FeatureTreeEntry`/sketch DTO 扩展；接口版本 bump（1.88.0 仅为建议，以 CCB 为准）；X-11 未关闭前字段可能被旧 writer strip |
| backend（私有） | 命名服务、schema/aspect、resolver、preflight、迁移、FeatureOp 引用写入；StandaloneDb/契约/私有全量；公开仓不写私有路径/native 证据 |
| native | **预期不改**；kernel ID 不作应用持久身份；不新增 native API |
| release | 不 release；需 paired `shared → backend → web`、contract-freeze/冻结矩阵同 PR、旧 fixture、StandaloneDb/真栈；不得单独 `--update` 冻结清单 |

### 3.6 Owner 实际批准记录（2026-12-06）

> **OD-02 批准：** 本人 **chenjinxian** 于 **2026-12-06** 批准
> `AIRR-AG1-NAMING-2026-12-06.md` 作为持久身份/命名服务的实现就绪基线。
> 所选选项：**批准全部（Owner 签字）**，不是附条件批准。批准范围为该 AIRR
> §1 验收、§3 复用矩阵、§4 跨仓影响、§5 数据/事务/安全、§6 性能、§7 测试、
> §8 回滚与发布门。
> 本批准为 owner-acting：不替代独立 ARB/Security/Legal 意见；不授权 BIS schema/
> RPC/迁移的直接实现，不关闭 Gate/Stage 1，不 release，不冻结接口。
> A1 条件转为实施待解项（不因批准关闭）：
> (1) 在实现前补入 CH-N1-01..03 与 CH-N2-01..04 并作为规范附件；
> (2) N5 拆分为同文档/当前 workspace 的 AG1 验收，跨文档/version pin 改记
> AG2/WP-12A；
> (3) 实现级 ADR/schema/迁移评审通过，且私有仓回填受控证据指针；
> (4) interfaceVersion bump 与 paired `shared → backend → web` 发布计划明确；
> (5) X-11 关闭或书面续期，旧 writer 不得 strip v2 字段。

**A1 原建议选项（历史；Owner 未采用附条件批准）：**

- [ ] 3.6-A 附条件批准（未采用）。
- [ ] 3.6-B 先修订再批准（未采用）。
- [x] 3.6-C 改为直接“批准全部”（Owner 签字）。

---

## 4. OD-03：AIRR-AG1-PARAMS（参数/单位/表达式/公差）

### 4.1 批准对象

`docs/architecture/AIRR-AG1-PARAMS-2026-12-06.md`：`ParamValue`/`Quantity`/
`Dimension`/`ExprWithUnits`/`EvalResult`/`Tolerance` 统一代数、单位/量纲/函数、
变量/查询变量、字段元数据、eval/cache key、旧字段 dual-read 迁移。

ADR-MAP-04 已批准契约方向；本 AIRR 只评审实现就绪性。实现仍需要实现级 ADR
（含 ADR-0020 边界修订）与私有仓评审。

### 4.2 批准后的授权范围（Owner 2026-12-06 已批准，以下范围生效）

1. 接受该 AIRR 的复用矩阵（shared v1 求值器、`@itwin/core-quantity`、私有 backend
   权威求值、QuerySpec、harness params 语料）作为 Phase B 基线。
2. AIRR 已于 2026-12-06 批准；在 **实现级 ADR/ADR-0020 边界修订 + 私有仓评审**
   后，允许实现：
   - shared `ParamValue`/`Quantity`/`Dimension`/`ExprWithUnits`/`EvalResult`/
     `Tolerance`/字段元数据与 v1 兼容；
   - backend 权威单位/表达式求值、变量 history 行、公差持久化、字段校验、
     cache/eval key、迁移；
   - web `ExpressionNumberField`/`feature-expression-field` v2、单位显示、变量表、
     公差字段（后续）。
3. 允许准备旧 fixture、迁移 dry-run/report、StandaloneDb 与真栈 e2e 计划。
4. 允许把设计包 `AG1-IMPL-DESIGN-NAMING-PARAMS` §4.3/§4.8/§4.10 的相关选择作为
   实现附件——但**只有 Owner 在本项签字中明确写入才成立**；设计包本身不是 ADR。

### 4.3 明确不授权的事项

- 不授权 drawing/PMI 实现；只共享 `Tolerance` DTO（MAP-D19）。
- 不授权一次性覆盖 122 接口；只做通用代数、字段元数据与代表接口。
- 不授权 Configurations/Variable Studio UI 全量、查询变量引擎（ADR-MAP-06）。
- 不授权修改 solver/kernel 数值容差；不把建模 `Tolerance` 喂给 solver/kernel。
- 不授权 `type:"any"` 的非数值 FeatureScript 值模型；未定义值模型必须 fail-closed。
- 不授权冻结 manifest/schema/ports；不授权 release/Gate/Stage 1。
- 不授权把旧纯算术表达式静默按 v2 单位/函数语义重新解释。

### 4.4 未决/开放项（批准后保持 open，转实施待解项）

> Owner 2026-12-06 批准未关闭以下任何一项；它们是实现、schema/迁移评审与发布前的
> 实施待解项，不是批准前置条件。其中 P-1 在实现前必须由 Owner 作出 A/B 选择，
> 否则 PARAMS 实现按 fail-closed 停在未定义值模型。

1. **P-1 `Any` 冲突（原为 A1 时点的批准前置；现为实施待决项）**：当前
   `VariableType` 含 `"any"`，web 类型门接受
   `"any"`；ADR-MAP-04 §2.4 要求暂 `unsupported`/fail-closed。Owner 必须在
   (a) 修订 ADR-MAP-04 允许只读透传，或 (b) 收紧实现并迁移旧 Any 变量 之间选择。
2. **P-2 持久表达式形态（原为批准前置；现为实施待决项）**：必须明确持久文本 + `parserVersion`/
   `sourceHash`/`defaultUnit`/`expectedDimension`，AST 派生；否则旧表达式可能被
   静默重解释。设计包 §4.3 已提出，需 Owner 采纳为附件。
3. **P-3 变量 history 行迁移**：旧 `updateVariables` 整表覆写无插入顺序证据；需
   定义唯一位置规则（OpLog 推定/整体 pin/人工确认）与失败流程。
4. **P-4 `paramsVersion` 作用域/位置**：必须采用 CH-CC1-01 的双层版本信封（文档级
   + 行级 `FeatureTreeEntry`/`SketchDto`/`FeatureOp`），不得让 PARAMS 与 SKETCH
   各造一套。
5. **P-5 Tolerance 逐尺寸适用性**：10 个尺寸子族 × Tolerance 矩阵与
   `precision:"workspace"` 持久位置需明确；弧长/单线距离不适用必须拒收。
6. **P-6 `@itwin/core-quantity` 依赖位置**：放 shared 还是两端适配；若放 shared，
   需登记 link/build 顺序（shared → editor → viewer → web）并核对 lockfile。
7. **P-8 `propagation` 字段元数据**：需纳入 P7 字段清单。
8. 私有 backend 访问限制：字段 schema、变量 history 行、缓存键、迁移需私有仓评审
   并回填受控证据指针。
9. Tolerance 消费域后置：drawing/PMI 只共享 DTO；草图适用性与 `workspace`
   precision 位置仍需 Owner/CCB 明确。

### 4.5 对 shared/backend/native/release 的影响

| 层 | 影响 |
|---|---|
| shared | 新增 `ParamValue`/`Quantity`/`Dimension`/`ExprWithUnits`/`EvalResult`/`Tolerance`/字段元数据/`VariableDto` 扩展；接口版本 bump；若引入 `@itwin/core-quantity` 需登记 link/build 顺序 |
| backend（私有） | 权威单位/表达式求值、变量 history 行、公差持久化、字段校验、cache key、迁移；additive params/schema |
| native | **预期不改**；建模公差与 solver/kernel 容差分离 |
| release | 不 release；需 paired `shared → backend → web`、contract-freeze、旧 fixture、StandaloneDb/真栈；ADR-0020 边界修订 |

### 4.6 Owner 实际批准记录（2026-12-06）

> **OD-03 批准：** 本人 **chenjinxian** 于 **2026-12-06** 批准
> `AIRR-AG1-PARAMS-2026-12-06.md` 作为参数/单位/表达式/公差服务的实现就绪基线。
> 所选选项：**批准全部（Owner 签字）**，不是附条件批准。批准范围为该 AIRR
> §1 验收、§3 复用矩阵、§4 跨仓影响、§5 数据/事务/安全、§6 性能、§7 测试、
> §8 回滚与发布门。
> 本批准为 owner-acting：不替代独立 ARB/Security/Legal 意见；不授权 drawing/PMI
> 实现、122 接口、solver/kernel 容差变更、schema/manifest 冻结、release 或
> Gate/Stage 1。
> A1 条件转为实施待解项（不因批准关闭）：
> (1) P-1 `Any` 必须由 Owner 在实施前书面选择 A（修订 ADR-MAP-04 允许只读透传）
> 或 B（收紧实现并迁移旧 Any）；未选择前实现按 fail-closed 停在未定义值模型；
> (2) P-2：采用持久文本 + `parserVersion`/`sourceHash`/`defaultUnit`/
> `expectedDimension`，AST 派生；旧表达式 v1/v2 reader 与迁移报告明确；
> (3) P-3：变量表 → history 行的唯一位置规则与失败流程明确；
> (4) P-4：采用 CH-CC1-01 双层 `paramsVersion` 信封，PARAMS 与 SKETCH 共用；
> (5) P-5：10 子族 Tolerance 矩阵与 `precision:"workspace"` 持久位置明确；
> (6) 实现级 ADR/ADR-0020 边界修订、私有仓证据、interfaceVersion bump 与 paired
> release 计划明确。

**A1 原建议选项（历史；Owner 未采用附条件批准）：**

- [ ] 4.6-A 附条件批准（未采用）。
- [ ] 4.6-B 先补齐 P-1/P-2 再批准（未采用）。
- [x] 4.6-C 改为直接“批准全部”（Owner 签字）。

---

## 5. OD-04：AIRR-AG1-QUERY（QuerySpec/SelectionSpec 与两层解析）

### 5.1 批准对象

`docs/architecture/AIRR-AG1-QUERY-2026-12-06.md`：QuerySpec/SelectionSpec 代数、
SelectionInput/CompiledQuery/QueryResolution/QueryVariableRow/ResolvedAnchorBinding、
文档锚点 resolver、解析四态/cardinality、有序选择/传播/Query Variable、cache/digest
与安全权威。

AIRR 自述“不需要新增 ADR”，前提是实现不超出 ADR-MAP-06/02/03/04/01；但本包认为
Q-1 需要 ADR-MAP-06 §2.1 的 Owner 勘误，Q-2 需要采纳 CH-Q2-01..05；若实现新增
RPC/schema/传播算法/GS 进程接口，仍必须另立 ADR。

### 5.2 批准后的授权范围（Owner 2026-12-06 已批准，以下范围生效）

1. 接受该 AIRR 的范围、复用矩阵、跨仓影响、测试/回滚计划作为 AG1/AG2 基线。
2. AIRR 已于 2026-12-06 批准；在 **Q-1 勘误 + Q-2 规则 + 实现级 ADR（如需要）+
   私有仓评审** 后，允许实现：
   - shared QuerySpec/SelectionSpec/SelectionInput/CompiledQuery/QueryResolution/
     QueryVariableRow/ResolvedAnchorBinding 与 `ParamValue kind="query"`；
   - MS 文档锚点 resolver、Query Variable、compiled cache/digest、preflight、
     写回重查；
   - web 选择模式/ordered/Reorder/Create Selection/Query Variable/dirty closure
     的契约接线；
   - 旧 FaceRef/EdgeRef/BodyRef 数组 dual-read 与迁移。
3. 允许准备 op-local 契约/验收与 fixture，但 **GS/QueryEngine runtime 不在 AG1**。
4. 允许把 CH-Q1-01..04、CH-Q2-01..05 作为批准条件/实现附件。

### 5.3 明确不授权的事项

- 不授权 GeometryService/QueryEngine runtime（AG3/WP-04A）；不授权把“同一计划
  op2 查询 op1”写成已实现或已通过。
- 不授权 55 op/122 接口全部接入；不授权完整 protrusion/pocket/hole/fillet 识别
  算法或所有 kernel 传播能力；无稳定能力必须 `unsupported`。
- 不授权前端自行实现 Create Selection 传播或第二套选择权威；前端候选枚举只作
  显示/输入辅助，必须收敛为 seed + QuerySpec。
- 不授权 QuerySpec 含 ECInstanceId、kernel handle、面积/质心/数组下标、屏幕坐标、
  行号；不授权 area/index/nearest 回退。
- 不授权 Query Variable 在 history 行/WP-06B/AG4 未落地前假装完成。
- 不授权 TopologyRef 身份迁移未完成时的新写。
- 不授权 release/Gate/Stage 1。

### 5.4 未决/开放项（批准后保持 open，转实施待解项）

> Owner 2026-12-06 批准未关闭以下任何一项；它们是实现、ADR-MAP-06 勘误、schema/
> 迁移评审与发布前的实施待解项，不是批准前置条件。

1. **Q-1（Critical）身份矛盾**：`BodyRef{bodyKey}`/`FeatureTreeEntry.id`/
   `LubanTopologyId` 仍是当前定义；QuerySpec A10 禁止 ECInstanceId。必须采纳
   CH-Q1-01..04（唯一 `PersistentRefV2`；legacy-only DTO；精确映射；QuerySpec
   准入），并由 Owner 批准 ADR-MAP-06 §2.1 勘误。
2. **Q-2（High）nodeId 规则**：CH-Q2-01..05 给出创建时分配、持久 opaque、
   不可变、canonical path 派生、hash/digest 与错误码；AIRR 必须引用/采纳。
3. GS/op-local 时点：AG1/AG2 只做文档锚点 resolver + QuerySpec 契约；op-local
   runtime 属 AG3。
4. TopologyRef 身份：当前 `LubanTopologyId{nodeId,entityId}`/`resolveFaceRef`
   不满足 ADR-MAP-03 §2.2；新写前必须先完成身份迁移。
5. 前端候选枚举：`internal/sketch-use-candidates.ts` 目前 UI 侧枚举面候选，与
   “传播是后端算子”冲突；必须收敛。
6. Query Variable history 行：当前变量是独立表（MAP SD-5）；需 WP-06B/ADR-MAP-04
   的 history/dirty closure 先行。
7. 旧契约缺口：`SketchExternalReferenceDto` 数字 `entityIds`/`localEntityId`/
   `LubanTopologyId` 与 `QuerySpec | PersistentRef` + `sourceRevision`/
   `sourceConfig`/`resolutionState`/`entityToSource` 不一致；`SketchBindingRef` 与
   `PersistentRef{kind:"sketchVertex"}` 需唯一转换规则。
8. 有序/传播/证据：Loft/Boundary/pattern 现有数组不是 QuerySpec；range 只用于
   Feature list、行号不是身份；未知传播能力必须 unsupported；registry 仍
   `unreconciled`（150/153 未闭合），相关行关闭前不得冻结或记 full。
9. FeatureOp 信封：无 `opId/baseRevision/idempotency`；Query Variable/ordered
   selection 的审计/幂等/写回重查需与 AG4 对齐，不得伪造。

### 5.5 对 shared/backend/native/release 的影响

| 层 | 影响 |
|---|---|
| shared | QuerySpec/SelectionSpec/SelectionInput/CompiledQuery/QueryResolution/QueryVariableRow/ResolvedAnchorBinding；`ParamValue kind="query"`；`SketchExternalReference.source`；严格 JSON/版本化；interfaceVersion bump；contract-freeze 更新 |
| backend（私有） | 文档锚点 QuerySpec resolver、Query Variable、compiled cache/digest、preflight、写回重查；旧 params 迁移；`paramsVersion`；legacy-unresolved |
| 未来 GS（AG3） | QueryEngine runtime、`resolvedAnchorBindings`、id-map/provenance、digest；本 AIRR 只冻结契约，不实现 |
| native | **不改**；查询代数在 MS/GS，不在 native kernel |
| release | 不 release；需 paired shared/MS/web；op-local 与 GS 另批；不冻结 manifest/schema/ports |

### 5.6 Owner 实际批准记录（2026-12-06）

> **OD-04 批准：** 本人 **chenjinxian** 于 **2026-12-06** 批准
> `AIRR-AG1-QUERY-2026-12-06.md` 作为 QuerySpec/SelectionSpec 与文档锚点解析的
> 实现就绪基线。所选选项：**批准全部（Owner 签字）**，不是附条件批准。
> 批准范围为该 AIRR §1 验收、§3 复用矩阵、§4 跨仓影响、§5 数据/事务/安全、
> §6 性能、§7 测试、§8 回滚与发布门。
> 本批准为 owner-acting：不替代独立 ARB/Security/Legal 意见；不授权 GS/QueryEngine
> runtime、55 op/122 接口全接入、前端传播权威、第二选择权威、release 或
> Gate/Stage 1。
> A1 条件转为实施待解项（不因批准关闭，且 Q-1 勘误仍是实现门）：
> (1) Q-1：采纳 CH-Q1-01..04，并由 Owner 另行批准 ADR-MAP-06 §2.1 勘误（唯一
> `PersistentRefV2`，ECInstanceId/bodyKey/tree-id 仅 legacy）；
> (2) Q-2：采纳 CH-Q2-01..05（nodeId 创建时分配、持久 opaque、不可变、
> canonical path 派生、hash/digest 与 fail-closed 错误码）；
> (3) GS/op-local runtime 明确不在 AG1/AG2；不得把 op2 查询 op1 写成已实现；
> (4) Query Variable history 行在 WP-06B/AG4 落地前不记 PASS；
> (5) 前端候选枚举收敛为 seed + QuerySpec；TopologyRef 身份迁移先于新写；
> (6) 实现级 ADR（如需要）、interfaceVersion bump、paired release 与契约冻结更新
> 明确。

**A1 原建议选项（历史；Owner 未采用附条件批准）：**

- [ ] 5.6-A 附条件批准（未采用）。
- [ ] 5.6-B 先完成勘误再批准（未采用）。
- [x] 5.6-C 改为直接“批准全部”（Owner 签字）。

---

## 6. OD-05：AIRR-AG1-SKETCH（草图域与求解器中立契约）

### 6.1 批准对象

`docs/architecture/AIRR-AG1-SKETCH-2026-12-06.md`：13 实体草图域、约束 catalog、
`SketchSolveResult`/`SketchOutput`、拖动求解会话、accept-as-driven、自动推断、
profile/Region、旧 5 实体/19 约束迁移、求解器中立 IR/worker 边界。

本 AIRR 原本文首写“是否需要 ADR：不需要新增”（2026-12-06 已按 ADR-MAP-15 更新），
与 P0-04/冻结矩阵冲突。A1 时点要求
**ADR-MAP-15 同时批准 + AIRR 按 §0.4 修订**；**2026-12-06 Owner 已批准 ADR-MAP-15
（OD-01）与本 AIRR（OD-05）**，AIRR §0.4 修订转为实施前必须完成的文档修订（实施门），
不再是批准前置条件。

### 6.2 批准后的授权范围（Owner 2026-12-06 已批准，以下范围生效）

1. 接受该 AIRR 的复用矩阵、跨仓影响、测试/回滚计划作为 Phase B 基线。
2. OD-01 ADR-MAP-15 已于 2026-12-06 批准；在 **AIRR SKETCH 按 §0.4 修订 +
   实现级 schema/迁移评审 + X-05/X-11 处置 + 私有仓证据** 后，允许实现：
   - shared `SketchDefinition`/`SketchVertex`/`SketchConstraint`/
     `SketchSolveResult`/`SketchOutput`/IR DTO 与 `paramsVersion`；
   - backend solver-neutral IR、结果信封、专用 Slvs worker/queue、solved-cache、
     迁移/dual-read、preflight；
   - web `Sketch.*` 工具族、拖动/诊断/推断 UI 的契约接线；
   - viewer 草图装饰件消费 revision/output；
   - 旧 fixture、迁移 dry-run/report、StandaloneDb/真栈 e2e。
3. 允许把 CH-S1-01、CH-S2-01..03、CH-S3-01..05、CH-CC1-01..04 作为批准条件/
   实现附件；允许 AIRR 按 ADR-MAP-15 §0.4 修订。

### 6.3 明确不授权的事项

- 不授权 3D 装配 mate solver；不授权用草图求解器做装配约束。
- 不授权在 AIRR 内写实现代码、启动 live 栈、改产品代码。
- 不授权宣称 13 实体/约束全表/拖动/诊断/推断已实现；不宣称绳墨可用或任意 parity。
- 不授权替换求解器后端（AG5）；不改变 libslvs 仅 SaaS 姿态；不授权 on-prem。
- 不授权完整 122 接口/UI 像素对齐；不授权多用户/协同。
- 不授权 release/Gate/Stage 1。
- 不授权把现有整表覆写伪装成“可撤销已完成”；X-05 关闭前 A8/A10 不得 PASS。

### 6.4 未决/开放项（批准后保持 open，转实施待解项）

> Owner 2026-12-06 批准未关闭以下任何一项；它们是实现、schema/迁移评审、X-05/X-11
> 处置与发布前的实施待解项，不是批准前置条件。AIRR SKETCH 的 §0.4 修订仍是
> 实施前必须完成的文档修订。

AIRR §9 的九项，以及红队/加固后的条件：

1. **许可**：libslvs GPL-3.0-only 仍 blocked（X-08）；绳墨替换/合规方案未落地；
   Slvs 专用 worker 的进程隔离/GPL 边界不得放松。
2. **needs-review**：NR-008（skConstraint 绑定）、NR-009（ConstraintType 全集）、
   NR-010（skImage 返回值）未裁决前不得冻结对应字段；Part Studio §3.6.4 conic
   需明确是实体类型、工具派生还是后置。
3. **求解器现状**：worker-backed SolverClient/solved-cache 已存在但生产默认/
   containment 未关闭，legacy in-process libslvs 并存，无通用 in-flight cancel；
   迁移必须替换 legacy 而非假设全部异步。
4. **FeatureOp/undo**：无 `opId/baseRevision` 幂等信封，草图整体覆写不可逆
   （X-05/MAP SD-6）；AG4 前不得把新拖动/推断提交伪装成完整 undo。
5. **绑定迁移**：旧 nearest-point side/role 必须一次性重放且仅接受唯一候选；
   需要 coincident/tangent/offset 负例，禁止周期性重跑。
6. **参数/公差**：WP-06B/06E 的单位/表达式/公差契约必须与求解器契约同批评审；
   建模公差不得进入数值求解；`type:"any"` 等未定义值模型 fail-closed。
7. **Region**：RegionId 由命名服务分配，签名仅 matcher；对称/多交叉 spline 的
   签名碰撞仍需确定性归属或 fail-closed。
8. **交互预算**：拖动 p95、求解 deadline、推断抑制键规则尚无 Owner 定量结论；
   无预算不得宣称交互达标。
9. **范围**：13 实体中 text/image/Bezier/fitSpline 的字体、位图、闭合/周期语义
   与 region 资格需逐类 fixture；不把“枚举契约”当成完整语义 parity。
10. **S-4 配额/背压**：会话数、帧率、队列深度、payload、deadline、空闲超时数值
    待 Owner 以 AT-12 书面批准；不得并入通用 HTTP RPC 100/15min 桶。
11. **S-5/X-05**：A8/A10 必须标注 `blocked on X-05 resolution`；X-05 关闭前不得
    记 PASS。
12. **CC-1 写者门**：必须采用文档级 `minWriterContractVersion` + 行级
    `paramsVersion` 双门、未知键 passthrough、旧 writer 零写；X-11 关闭/续期。

### 6.5 对 shared/backend/native/release 的影响

| 层 | 影响 |
|---|---|
| shared | `SketchDefinition`/`SketchVertex`/`SketchConstraint`/`SketchSolveResult`/`SketchOutput`、`SketchDto` 演进、IR DTO、错误码；`paramsVersion`/迁移注册；interfaceVersion bump |
| backend（私有） | solver-neutral IR、结果信封、worker/queue、solved-cache、迁移/dual-read、preflight；专用 Slvs worker，不并入通用 GS worker |
| native | **不改**；2D 约束求解不在 native kernel；不新增 native 证据 |
| release | 不 release；需 ADR-MAP-15/AIRR SKETCH 批准、schema/迁移评审、X-05/X-11 处置、paired release、真栈/StandaloneDb；libslvs 仍 GPL/仅 SaaS worker |

### 6.6 Owner 实际批准记录（2026-12-06）

> **OD-05 批准：** 本人 **chenjinxian** 于 **2026-12-06** 批准
> `AIRR-AG1-SKETCH-2026-12-06.md` 作为草图域与求解器中立契约的实现就绪基线。
> 所选选项：**批准全部（Owner 签字）**，不是附条件批准；OD-01 同日批准。
> 批准范围为该 AIRR §1 验收、§3 复用矩阵、§4 跨仓影响、§5 数据/事务/安全、
> §6 性能、§7 测试、§8 回滚与发布门。
> 本批准为 owner-acting：不替代独立 ARB/Security/Legal 意见；不授权替换求解器/
> 绳墨平替、native 改动、122 接口全量、多用户、release 或 Gate/Stage 1。
> A1 条件转为实施待解项/实施门（不因批准关闭）：
> (1) ADR-MAP-15（OD-01）同日批准并作为本 AIRR 的实现级 ADR；
> (2) AIRR SKETCH 必须按 ADR-MAP-15 §0.4 修订后实施：删除“不需要新增 ADR”、引用
> ADR-MAP-15、重写迁移规则、把 A8/A10 标注 `blocked on X-05`、补 image/conflict/
> under/Tolerance/reference 负例、更新证据边界；
> (3) X-05 在拖动/推断 commit 前关闭或正式 HITL+审计；X-05 关闭前 A8/A10 不得
> 记 PASS；
> (4) S-4/AT-12 配额数值由 Owner 书面批准；未批准前 AT-12 记 Not Runnable/No Pass；
> (5) NR-008/009/010 与 conic 裁决前不冻结对应字段；image 默认
> `profileEligible=false`；
> (6) X-08 libslvs GPL 仍 blocked；专用 worker 不放松；
> (7) 实现级 schema/迁移评审、私有仓受控证据、interfaceVersion bump 与 paired
> release 计划明确。

**A1 原建议选项（历史；Owner 未采用附条件批准）：**

- [ ] 6.6-A 附条件批准（未采用）。
- [ ] 6.6-B 先修订与处置再批准（未采用）。
- [x] 6.6-C 改为直接“批准全部”（Owner 签字）。

---

## 7. OD-06：D-I 性能预算（typed workspace/selection 首切片）— **PENDING（2026-12-06 部分批准 B0 硬不变量）**

> **Owner 2026-12-06 未批准 OD-06 的绝对性能数值；D-I 性能预算的数值部分保持
> PENDING/not-run，§7.6 表未填。2026-12-06 后续：Owner 部分批准 B0 硬不变量
> （flags-off 零额外 RPC/IPC/WS/tile/写/draw/listener；pick/hover 零服务端调用；
> 取消 ≤100 ms 且零半写；冷开 target/head 不变）作为首切片门；绝对候选预算数值待
> 首个生产构建基线后确认；E-01..E-07 决策时点 not-run（N9C 后续见 §0.0.2）。**
> 本节保留 A1 的批准对象、授权范围与待填表，供后续单独签署。

### 7.1 批准对象

`AIRR-2026-12-06-TYPED-WORKSPACE-SELECTION-RUNTIME.md` 的 **D-I 项**：
真栈 e2e 必跑项与性能预算口径。该 AIRR 的 D-A..D-J 已由 Owner 2026-12-06 批准
首个受控沙箱切片，但签字块明确写 **“D-I 性能预算后补”**；§7.4 仍为
**TBD-OWNER**；§14.3 确认 selection mapping、pick/hover、首屏未测/未定；
OQ-11 仍开放。

因此本项**不是**重新批准该 AIRR，也不重新表决 D-A..D-H/J；只补齐 D-I 的数值/
口径与证据边界。

### 7.2 批准后的授权范围

1. 批准 §7.3 的 E-01..E-07 为必跑真栈项（批准不等于已运行；决策时点 not-run；
   N9C 后续结果见 §0.0.2）。
2. 允许为 selection mapping、pick/hover、首屏、flags-off 网络/绘制零增量添加
   测量与回归测试；记录 p50/p95、IPC/RPC/WS/tile/rebuild/save/draw call 计数、
   fixture 与机器信息。
3. 允许在 web/viewer 测试范围内建立基线；不改变产品行为、不改 flags 默认值、
   不新增 RPC/装饰件。
4. 允许把测量结果作为“是否达标”的证据；在数值未定/未测前只能记 not-run。

### 7.3 明确不授权的事项

- 不授权宣称性能达标；不授权把 jsdom/合成 fixture 当作真栈证据。
- 不授权把“仅测不设门”写成硬性能门，或反之；门禁性质必须由 Owner 在 §7.6 表
  中逐项选择。
- 不授权新增 RPC/IPC、改变 flags 默认值、接入真实 Part Studio（SESSION_HOST
  enforce 仍需独立 AIRR）。
- 不授权产品化 Assembly/Drawing/多 tab 并发宿主/多视口。
- 不授权 release/Gate/Phase B。

### 7.4 未决/开放项（保持 open）

- selection mapping 的单次 CPU 预算（AIRR 建议 <1 ms，仅测不设门；未定）。
- pick/hover 路径“不增加每次选择的服务端调用”的验证方法与计数工具（OQ-10）。
- flags off 时零额外 RPC/IPC/WS/tile/rebuild/save/draw call 的断言工具与基线。
- 首屏/切换的基线模型、机器、fixture、seed、测量窗口。
- 每项是“仅测量”还是“发布门”；谁对预算负责（OQ-11）。
- E-01..E-07 真栈 e2e 的排期与依赖（真实 MS/Hub/Postgres/Azurite + 独立 web）。

### 7.5 对 shared/backend/native/release 的影响

| 层 | 影响 |
|---|---|
| shared | 无新增导出、无契约变更（本 AIRR 已限定）；D-I 不改 shared |
| backend | 无新增 RPC、无写路径；真栈 e2e 只消费现有路径 |
| native | 无 |
| release | 不 release；D-I 未测/未定前不得宣称首切片“完成/达标”；不影响 Gate |

### 7.6 建议批准文本（可直接勾选）

> **[ ] OD-06 批准 D-I 性能预算补充：** 本人 chenjinxian 于 ______ 批准
> `AIRR-2026-12-06-TYPED-WORKSPACE-SELECTION-RUNTIME.md` §7.3 的 E-01..E-07 为
> 必跑真栈项，并按 §7.4 口径记录 selection mapping、pick/hover、首屏的 p50/p95
> 及 flags-off 零额外网络/绘制增量。具体数值、机器、fixture、seed 与门禁性质
> 按下表填写；**表中数值未填或未测前，D-I 仍记 not-run，不得宣称达标。**
> 本批准不改变 D-A..D-J 的既有边界，不授权新增 RPC/产品接入/release/Gate。

**D-I 预算表（Owner 填写；未填=未批准）：**

| 指标 | 预算值（Owner 填） | 测量方法/机器/fixture/seed | 门禁性质（Owner 选） |
|---|---|---|---|
| flags-off 额外 RPC/IPC/WS/tile/rebuild/save/draw call | **0**（建议硬不变量，A-01/A-02 已要求） | 真实栈计数（OQ-10 工具未定） | 硬门 / 仅测 |
| SelectionRef mapping CPU（单次） | ______ ms（建议候选 <1 ms，仅测） | unit/CPU profile；fixture ______ | 硬门 / 仅测 |
| pick/hover 额外服务端调用 | **0**（建议硬不变量） | 真实栈计数 | 硬门 / 仅测 |
| 首屏/切换回归 | 不高于基线 ______% | 真实栈 + 大模型 fixture | 硬门 / 仅测 |
| E-01..E-07 真栈 e2e | 必跑；通过/失败 | 真实 MS/Hub/Postgres/Azurite + 独立 web | 硬门（批准必跑） |

**Owner 可选（历史）：**

- [ ] 7.6-A 按上表填写并批准（建议先填 0/候选值，再逐项标记硬门或仅测）。
- [ ] 7.6-B 只批准 E-01..E-07 必跑；性能数值全部“仅测不设门”，后续再补。
- [ ] 7.6-C 暂缓 D-I，保持 not-run。

> **2026-12-06 后续 Owner 决定（部分批准）**：上表“flags-off 额外
> RPC/IPC/WS/tile/rebuild/save/draw call = 0”“pick/hover 额外服务端调用 = 0”，
> 以及 `D-I-PERFORMANCE-BUDGET-PROPOSAL-2026-12-06.md` 中的“取消 ≤100 ms 且零半写”
> “冷开 target/head 不变”，已批准为**首切片硬不变量门**；其余数值（SelectionRef
> <1 ms、首屏/切换回归 %、绝对预算表）**未批准**，待首个生产构建基线后确认。
> E-01..E-07 决策时点 not-run（N9C 后续 E-01/02/03/05 PASS、E-04/06/07 PARTIAL；
> 见 §0.0.2）；OD-06 仅为部分批准。历史 PENDING 文字保留。

---

## 8. D-12 的现状与本包关系

`CANONICAL-CONFLICT-DECISIONS-2026-12-06.md` §4.3 已记录：Owner 2026-12-06 对
D-12 的选择是 **“按登记立场：仅登记为前置门禁；不构成 AIRR/ADR-MAP-15 批准”**。

这意味着：

- D-12 不是批准记录，也不是 Phase B 的开工开关；
- 本包 OD-01..OD-05 即使全部签字，也只是逐项批准对应文档；**不自动把 D-12 变成
  “Phase B 已打开”**；
- Phase B 是否启动、按什么顺序启动，仍需按 `AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md`
  逐域执行，并满足 `AG1-EXECUTION-PLAN-2026-12-06.md` §4 的条件（目标仓库/包边界、
  真栈 e2e 与回滚、许可项 blocked）；批准不把 Phase B 一次性全开；
- 四份 AIRR 与 ADR-MAP-15 已于 **2026-12-06** 由 Owner 通过本包 OD-01..OD-05
  单独批准；D-12 的“仅登记为门禁”立场不变，不因批准变成 Phase B 开关；
- README 索引与各文件文首状态已在同批文档中回写为 approved（D-I 仍 Pending）；
  本地 commit 未授权，工作树保持未提交。**2026-12-06 后续：B0-NAMING/QUERY/SKETCH
  设计与 B0-PARAMS 的 P-1/ADR-0020 已获 Owner 批准；D-I 仅 B0 硬不变量部分批准
  （§0.0.1）；本地 commit 仍未授权，工作树仍未提交。**
  **2026-12-07 DOCS-CLEAN：clean commit `728ae63aab` 已创建（未 push/未 release）；
  其余批准/实施门边界不变。**

---

## 9. 批准后允许启动的工作与仍禁止的工作

> **2026-12-06 更新**：OD-01..OD-05 已由 Owner 批准；实施必须按
> `AG1-IMPLEMENTATION-KICKOFF-2026-12-06.md` 逐域执行（身份 → 参数 → 查询 → 草图，
> 依赖见该计划），不得因批准一次性全开。**OD-06 D-I 为部分批准：B0 硬不变量已批准
> 为首切片门；绝对数值仍 Pending/not-run（见 §0.0.1/§7.6）。** B0-NAMING/QUERY/
> SKETCH 设计与 B0-PARAMS 的 P-1/ADR-0020 已获 Owner 批准（§0.0.1）。

### 9.1 允许启动（OD-01..OD-05 已签字；仍受实施门约束）

1. **文档修订**：按签字条件修订 AIRR SKETCH §0.4；在 NAMING/PARAMS/QUERY/SKETCH
   中补入 CH 决策、AG/WP 里程碑标注、旧 fixture/负例边界。
2. **实现级 ADR/schema 设计**：为 BIS 命名 schema、params v2、Query resolver、
   solver worker/queue、迁移写实现级 ADR/私有仓设计；这些仍不是代码。
3. **shared 契约/fixture**：继续 additive shared-contract 工作（Owner 2026-12-06
   directive 已允许继续）；新增/修订契约测试、旧 fixture、freeze 清单；任何导出面
   变化同 PR 更新 `modeling-contract-freeze.json`。
4. **参考 harness**：扩展 23 suites/311 cases 的参考模型与负例；仍不得替代产品
   证据。
5. **StandaloneDb/真栈计划**：在私有仓准备测试计划、迁移 dry-run、回滚演练；
   公开仓只保留类别级说明。
6. **D-I 测量**：按 OD-06 表建立基线；测量不改变产品行为。**2026-12-06 后续：
   B0 硬不变量已批准为首切片门；可按该不变量建立计数/回归测量（绝对数值仍待首个
   生产构建基线；E-01..E-07 决策时点 not-run，N9C 后续见 §0.0.2）。**

### 9.2 仍禁止（即使 OD-01..OD-05 已签字）

1. 未获实现级 ADR/schema 评审前，写 BIS/EC schema、RPC/DTO、`params` v2、迁移或
   产品后端代码。
2. 未按 `AG1-IMPLEMENTATION-KICKOFF` 逐域满足开工门（schema/migration/ADR、私有仓、
   Legal、clean commit 等）前，启动 Phase B 产品实现/真栈写操作；不得以“已批准”
   为由一次性全开。
3. 任何 release、镜像/产物发布、版本 tag、`contract-bundle --mode release` 声明。
4. 宣称 G0/G1/Stage 1/G2/G3 关闭或 Phase B 已打开。
5. 宣称 13 实体/拖动/查询引擎/Assembly/Drawing/PMI 等产品能力已实现。
6. 修改 native、接入 TrueForm、打包 libslvs 到客户侧、改变 ACIS/STEP/healing
   许可姿态。
7. 批量改写旧文档、schema downgrade、把 v2 展开回旧 solved params 冒充回滚。
8. 用 jsdom/harness/shared 单测替代真栈/StandaloneDb 证据。
9. 把 F-01..F-05、D-01..D-11、D-A..D-J 的既有批准写成“格式冻结/实现完成”。
10. 在公开仓写入私有路径、私有源码、密钥、客户数据或 native 构建证据。

---

## 10. 仍待 Owner 决定的具体问题（批准后；不替 Owner 决定）

> 以下问题中，OD-01..OD-05 的“批准策略”已由 Owner 2026-12-06 选择“批准全部”
> 解决；其余仍为实施待决项。OD-06 D-I 仍 Pending。A1 原文保留。

### 10.1 跨项

1. **批准策略**：OD-01..OD-05 是逐项批准、打包批准，还是只批准其中一部分？
   是否接受本包的“附条件批准”文本？
2. **Phase B**：这些签字完成后，是否立即另行启动 Phase B，还是继续停在 gate-only？
   若启动，先做哪一域（NAMING/PARAMS/QUERY/SKETCH）？
3. **独立评审**：是否要求独立 ARB/Security 评审后再批准？当前只有 owner-acting ARB。
4. **X-05/X-11 到期处置**：在 2026-12-31 前关闭、书面续期，还是停止相关实现？
5. **D-12**：是否确认 D-12 仍只作登记门禁，不因本包签字而视为 Phase B 已放行？

### 10.2 OD-01 ADR-MAP-15

6. 是否接受 §8.1 image 默认不合格、§8.2 不新增 conflict status、§8.3 under 默认
   不可消费、§8.4 Tolerance 矩阵、§8.5 禁止 `class:"reference"`？
7. §8.4 的“单线距离”定义与 `precision:"workspace"` 持久位置是否按 ADR 文本，
   还是要求更精确的规格？
8. B-15-03/AT-12 的拖动 p95、solve deadline、会话/帧率/队列配额，取什么数值、
   机器、fixture、seed？
9. B-15-02/B-15-14 的 text 字体/glyph/asset 管线与 image 资格：现在裁决，还是
   保持 blocked？
10. B-15-10 `PersistentRef{kind:"sketchCurve"}` 是否批准扩展？不批准则 curve
    绑定退化为 owning entity + role。
11. B-15-12/B-15-13 `legacySolvedSnapshot` 保留/GC 与迁移报告规模：接受增长上限，
    还是要求先做 GC/dry-run 基准？
12. B-15-05 NR-008/009/010 与 conic：现在裁决，还是保持字段不冻结？

### 10.3 OD-02 NAMING

13. 是否接受 CH-N1-01..03/CH-N2-01..04 作为 AIRR 附件，还是要求先改 AIRR 正文？
14. N5 拆分（同文档 AG1 vs 跨文档 AG2/WP-12A）是否接受？
15. 对称/多交叉 spline：命名服务优先，还是保留 ADR-G2-07 out-of-full？
16. K1 `regionId`/resolver/迁移的私有证据是否已核验？未核验时按实施门处理
    （批准后不再作为批准前提）。
17. N-6 feature stableId backfill 与 N-8 命名记录规模/保留策略，是否作为条件？

### 10.4 OD-03 PARAMS

18. **P-1 `Any`**：选 A（修订 ADR-MAP-04 允许只读透传）还是 B（收紧并迁移旧
    Any 变量）？未选则本项按暂缓处理。
19. **P-2**：是否采纳设计包 §4.3 的持久文本 + `parserVersion`/`sourceHash`/
    `defaultUnit`/`expectedDimension`/AST 派生？
20. **P-3**：旧变量表无 OpLog 时，整体 pin 到固定位置、要求用户确认，还是
    `legacy-unresolved`？
21. **P-5**：10 子族 Tolerance 矩阵与 `precision:"workspace"` 位置是否按本包/
    ADR-MAP-15 文本？
22. **P-6**：`@itwin/core-quantity` 放 shared 还是两端适配？若放 shared，是否接受
    link/build 顺序与 lockfile 影响？
23. ADR-0020 边界修订：是否在同一批次批准，还是另行评审？

### 10.5 OD-04 QUERY

24. 是否批准 ADR-MAP-06 §2.1 勘误（CH-Q1-01..04）作为 Q-1 的关闭条件？
25. 是否采纳 CH-Q2-01..05 作为 nodeId/canonical path/digest 的唯一规则？
26. GS/op-local runtime 是否明确留到 AG3，AG1/AG2 只做文档锚点 resolver？
27. Query Variable history 行的时序：等 WP-06B/AG4，还是先做只读兼容？
28. 前端候选枚举收敛为 seed + QuerySpec 的时点：本 AIRR 内完成，还是另立切片？
29. TopologyRef 身份迁移与 Query AIRR 的先后：是否要求 TopologyRef 先落地？
30. FeatureOp 信封（AG4/WP-10）是否作为 Query AIRR 的硬前提，还是仅登记依赖？

### 10.6 OD-05 SKETCH

31. 是否接受 OD-01 与 OD-05 **同日配对签署**？是否允许先批 ADR-MAP-15、后批
    AIRR SKETCH？
32. AIRR SKETCH §0.4 修订是否作为批准生效条件？
33. S-4/AT-12 配额数值：现在给，还是先记 Not Runnable/No Pass？
34. NR-008/009/010 与 conic：现在裁决，还是保持 blocked？
35. text/image/Bezier/fitSpline 的字体、位图、闭合/周期语义与 region 资格：
    本阶段做到哪一类？
36. worker-backed solver 的生产默认/containments：是 Phase B 前提，还是后续 AG5？

### 10.7 OD-06 D-I

37. 各指标的数值、机器、fixture、seed 取什么？
38. 哪些指标是硬门、哪些仅测量？是否接受“flags-off 零额外网络/绘制”为硬不变量？
39. 首屏/切换的基线模型与允许回退百分比是多少？
40. E-01..E-07 真栈 e2e 的排期与负责方？

### 10.8 发布与版本

41. shared/RPC 版本 bump 的时点与编号（1.88.0 是否仍是占位）？
42. 是否要求 clean commit 重生成 contract bundle 后才允许任何“已冻结”表述？
43. 已发布 artifact 1.85.0 / 本地 1.86.0 / 源码 1.87.0 的重建与配对发布由谁执行、
    何时执行？

---

## 11. 计数/状态核验（仅本包引用；不改其它文档）

### 11.1 与决策时点基线一致的引用（2026-12-06）

> **2026-12-07 DOCS-CLEAN3 注**：本节“当前口径”均为决策时点。当前最终基线为
> shared 47 files/1620 tests、modeling 34 files/1236 tests、freeze 33 modules
> `35b19c43…`（manifest `24875080…`）、bundle `15c234d9…`（source `0e04e95d…`
> clean，ci/release PASS；clean commit 未 push/未 release）；DOCS-CLEAN/DOCS-FINAL
> 的 46/1578、`c62d1a58…`、`a59829b6…` 与旧 `773fa42f…`/dirty 为历史；
> 31/43/1363、32/44/1431 与 FIX3 的 46/1574 等为历史时点。N9C e2e
> 结果见 §0.0.2。

- `AG1-PHASE-B-STATUS-2026-12-06.md`：31 modules、43 files、1363 tests、modeling
  31 files/1018 tests；与决策时点口径一致（当前最终见 §0.0.2）。
- `CONTRACT-FORMAT-DECISIONS-2026-12-06.md`：决策时点 43 files/1363 tests；
  F-01..F-05 已批准但未冻结/未全部实现；与决策时点口径一致。
- `AIRR-2026-12-06-TYPED-WORKSPACE-SELECTION-RUNTIME.md`：31 modules/1018 tests、
  43 files/1363 tests；决策时点口径一致；D-I 仍 TBD。
- `CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`：25 modules/37 files/1129 tests
  是 T1-B 记录时点，文档头已注明决策时点 INT 31/43/1363；不构成矛盾。
- `EXCEPTIONS.md`：X-05/X-11 到期 2026-12-31、X-08 blocked、X-15 2027-03-31；
  与当前状态一致。
- `ADR-MAP-15`：RPC 1.87.0、`run-sketch` 77 cases 的描述与当前 runner 存在
  一致；但 77/77 PASS 仍是合成参考模型，不是产品证据。

### 11.2 目标文档中的旧表述（本包不修改原文档）

| 文档 | 旧表述 | 当前事实 | 处理 |
|---|---|---|---|
| `AIRR-AG1-PARAMS-2026-12-06.md` §1.2/§7 | “仓内尚无 `run-params.mjs`”；22 案 skeleton、未执行 | `scripts/map-harness/run-params.mjs` 已存在；红队已执行 params runner；22 案仍是参考 fixture，不是产品证据 | 本包按“runner 已存在、参考模型通过、非产品证据”引用；原 AIRR 需在批准修订时更新 |
| `AIRR-AG1-SKETCH-2026-12-06.md` §3/§7 | “W3 runner 当时未落地”；77 cases 仅 fixture | `scripts/map-harness/run-sketch.mjs` 已存在；ADR-MAP-15 §11.7 记录 77 cases 参考 PASS；仍非产品证据 | 本包按“runner 已存在、合成参考模型”引用；原 AIRR 需按 ADR-MAP-15 §0.4 更新 |
| `AIRR-AG1-NAMING-2026-12-06.md` §1.2/§7 | identity 20 案为 skeleton；`run-identity` 参考切片通过 | runner 已存在；20/20 是参考切片，不是产品证据 | 本包按“参考切片存在”引用；不写成产品证据 |
| `AIRR-AG1-QUERY-2026-12-06.md` §1.3/§7 | query 32 cases、gs 11 cases 为参考模型 | runner 已存在；通过是参考模型 | 与当前一致；保持“非产品证据”边界 |
| `ADR-MAP-15` §11.7 | `run-sketch.mjs` 77 cases 为合成模型，PASS 不等于产品 | 与当前一致 | 无冲突 |
| `AG1-PHASE-B-STATUS` §1 | `run-all` 23 suites/311 cases、25/25 PASS（记录时点，INT 未复跑） | 当前仍未复跑；不得写成最新全量 | 本包按“记录时点”引用 |
| `CONTRACT-FORMAT-DECISIONS` §0.5 | T1-AB 记录时点 1303 tests；决策时点 INT 1363 | 已有决策时点注释 | 无冲突 |
| `CANONICAL-CONFLICT-DECISIONS` §5 | 1129 tests 等旧计数 | 文件头已注明决策时点 INT 31/43/1363 | 无冲突；不回溯改写 |

### 11.3 结论

- 未发现目标文档中的 **31 modules / 43 files / 1363 tests** 与决策时点基线冲突
  （2026-12-07 DOCS-CLEAN3 当前最终为 34 files（modeling tests）/47 test files/1620 tests；见 §0.0.2）。
- 发现的是 **runner 可用性/“skeleton/未落地”旧表述**（PARAMS、SKETCH），以及
  参考模型 PASS 被误读为产品证据的风险；本包只在引用处使用当前口径，**不修改
  原 AIRR/ADR 的技术内容**。
- **2026-12-06 更新**：README 索引与各文件文首状态已回写为 approved
  （OD-01..OD-05）；OD-06 D-I 仍 Pending。各 AIRR 的旧 runner 表述保留，
  待其实施前的文档修订处理，不因批准自动修正。

---

## 12. 签字块（Owner 2026-12-06 已签；OD-06 Pending）

> 本块按 Owner 2026-12-06 的书面选择回写（A2 记录，非 A1 代签）。A1 原文
> （“空白签字页；未填即 Pending”）保留为历史说明；OD-01..OD-05 已签，OD-06 未签。

| 项 | Owner 选择 | 签字人 | 日期 | 备注/范围 |
|---|---|---|---|---|
| OD-01 ADR-MAP-15 | **批准（全部）** | chenjinxian | 2026-12-06 | ADR-MAP-05 实现级附录；范围见 §0.0/§2.2；未采用附条件 |
| OD-02 AIRR NAMING | **批准（全部）** | chenjinxian | 2026-12-06 | 持久身份/命名服务就绪基线；条件转实施待解项 |
| OD-03 AIRR PARAMS | **批准（全部）** | chenjinxian | 2026-12-06 | 参数/单位/表达式/公差就绪基线；P-1/P-2 等转实施待决项 |
| OD-04 AIRR QUERY | **批准（全部）** | chenjinxian | 2026-12-06 | QuerySpec/SelectionSpec 与文档锚点解析就绪基线；Q-1/Q-2 转实施待决项 |
| OD-05 AIRR SKETCH | **批准（全部）** | chenjinxian | 2026-12-06 | 草图域/求解器中立就绪基线；与 OD-01 同日 |
| OD-06 D-I 性能预算 | **PENDING（未批准）**；**2026-12-06 部分批准 B0 硬不变量** | chenjinxian（部分） | 2026-12-06（部分） | 数值表见 §7.6；未填=未批准；B0 硬不变量已按 §0.0.1 批准为首切片门 |
| D-12 登记立场 | **维持“仅登记为门禁”**（2026-12-06 原记录） | chenjinxian | 2026-12-06 | 本包不改变 D-12；OD-01..05 为同日另行批准 |

**Owner 签名：** **chenjinxian**　　**日期：** **2026-12-06**

**ARB（如要求独立会签）：** owner-acting（非独立意见）　　**日期：** 2026-12-06
（当前 ARB 为 owner-acting，非独立意见；本行不构成独立 ARB 签字；无独立 ARB 会签。）

**Legal（如涉及许可/分发）：** 未签（待独立结论）　　**日期：** —
（ACIS/TrueForm/STEP/healing/OCCT/GPL/libslvs 仍 blocked；本包不是 Legal 意见。）

---

## 13. 不宣称

- 本包 OD-01..OD-05 已获 Owner chenjinxian **2026-12-06** 批准；OD-06 原为 Pending，
  **2026-12-06 后续部分批准 B0 硬不变量，绝对数值仍 Pending**。不宣称该批准是独立
  ARB/Security/Legal 意见，也不宣称它等于格式冻结、实现完成、release 或 Gate 通过。
- **2026-12-06 后续 B0/P-1/D-I 批准（§0.0.1）**：B0-NAMING/QUERY/SKETCH 设计与
  B0-PARAMS 的 P-1=A/ADR-0020 边界修订获批；P-2..P-8、X-05/X-11/S-4/AT-12/
  NR-008/009/010/conic、绝对性能数值仍是 B1 实施门/未批准。批准不等于任何实现/
  私有仓证据/配对发布/格式冻结。
- 不宣称 ADR-MAP-15 或四份 AIRR 已实现/已冻结/已发布；它们只是获 Owner 实施授权，
  实施仍受 schema/迁移/ADR、私有仓、许可、clean commit 等门约束。
- 不宣称 D-12 已批准/已放行 Phase B；D-12 仍只是登记门禁，OD-01..OD-05 是同日
  另行批准，不是 D-12 的效力。
- 不宣称 F-01..F-05、D-01..D-11、D-A..D-J 的既有批准等于格式冻结、实现完成、
  真栈证据、release 或 Gate。
- 不宣称 shared 1363 tests、23/311 harness、25/25 run-all 是产品实现/Onshape
  parity/真栈/Gate 证据。
- 不宣称 QueryEngine、13 实体、拖动、推断、Region、Assembly、Drawing、PMI、
  BOM 等能力已实现。
- 不宣称 ACIS/TrueForm/STEP/healing/OCCT/GPL/libslvs 许可有任何变化。
- 不宣称 G0/G1/G2/G3/Stage 1 有任何状态变化；现行 Gate 保持
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release**。
