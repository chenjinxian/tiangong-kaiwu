# ADR 冻结包评审包（Owner / ARB / CCB，2026-12-12）

> **状态：Conditionally Approved（2026-12-12；Owner/ARB/CCB signed by chenjinxian under X-39）。** 条件仍有效；Q1/E2-E3 证据与 FT-06/07 的 Legal/许可结论仍待。**不是实现授权、不是 wire/schema 冻结、不是 release。**
>
> 本评审包提交 **7 个 ADR/冻结包**（`ADR-FT-01..07`）给 Owner、ARB、CCB 评审。**当前没有任何签字、没有冻结、没有实现授权。** 只有本包 §5 的签字完成后，才可把条目登记为 Approved/Frozen，并进入 VS-0 → VS-C0 → VS-SK → VS-EX → VS-TR → VS-BIS → VS-PS。
>
> 关联：
> - 冻结包索引：[ADR-FREEZE-PACK-2026-12-12.md](./ADR-FREEZE-PACK-2026-12-12.md)
> - 目标架构：[TECHNICAL-ARCHITECTURE-2026-12-12.md](./TECHNICAL-ARCHITECTURE-2026-12-12.md)
> - 特征树：[FEATURE-TREE-ARCHITECTURE-2026-12-12.md](./FEATURE-TREE-ARCHITECTURE-2026-12-12.md)
> - 团队派工：[PROJECT-TEAM-ASSIGNMENT-2026-12-12.md](./PROJECT-TEAM-ASSIGNMENT-2026-12-12.md)
> - CCB 登记：[CONTRACT-CHANGE-BOARD.md](./CONTRACT-CHANGE-BOARD.md)（CCB-20261212-001）
> - 冻结矩阵：[INTERFACE-FREEZE-MATRIX.md](./INTERFACE-FREEZE-MATRIX.md) §2.4

---

## 1. 评审范围

| ADR | 范围 | 主要评审角色 |
|---|---|---|
| `ADR-FT-01` | 有序历史、DAG、rollback cursor、suppress/delete/reorder、同步求值、一个 undo | ARB + Owner |
| `ADR-FT-02` | row/feature/sketch/region/topology/body/bodySet/output 身份、BIS NamingLedger、lineage | ARB + Owner + CCB |
| `ADR-FT-03` | 端口、单/多输出、body set、boolean 消费/修改、outputRevision、行投影持久化 | ARB + CCB + backend/native |
| `ADR-FT-04` | Feature layer、q* 查询、Manifest 单一来源、草图 v2 权威/可消费性、第一闭环 Extrude | ARB + CCB + web/backend |
| `ADR-FT-05` | FeatureOpCommandV2/Group、preview=commit、receipt、undo/journal、checkpoint 设计绑定、写租约 | ARB + CCB + Hub/security |
| `ADR-FT-06` | iTwin/BIS 文档/事务/版本底座、BIS 映射、VS-BIS spike S-01..S-06、Go/No-Go | ARB + Owner + Hub + QA |
| `ADR-FT-07` | SolidKernel/PSBRep/BRepCore/ACIS 边界、native v3、SolverCore peer、许可/capability gate | ARB + native + Legal（许可） |

## 2. 独立技术复核结论

已完成两轮独立子代理技术复核，当前结果：

- **无 Blocker、无 High。**
- 已关闭的关键问题：按切片冻结门、端口行投影决定、FeatureOpCommandV2 兼容、草图权威/可消费性、VS-BIS spike 归属、body/bodySet 身份、outputRevision、suppress 级联矩阵、ADR-MAP-08/09 关系、native v3/SolverCore 边界、开发规则版本/数量、子代理与人类评审关系。
- 复核是技术输入，不代替本包 §5 的 Owner/ARB/CCB 签字。

## 3. 已记录的处置与条件

7 个 ADR 已作 **Conditional Approve**（2026-12-12）：

1. **FT-01/02/03/04/05**：批准架构方向与冻结语义；实现前仍须 CCB 登记具体 schema/RPC/version bump。
2. **FT-06**：批准底座选择与验证门；**VS-PS 前必须有 S-01..S-06 的 Go**；Go/No-Go 由 Owner/ARB 签。
3. **FT-07**：批准边界与 v2 兼容策略；native v3/SolverCore 详细接口另立 ADR，并在该路径开工前冻结。
4. **FT-04**：只冻结框架 + 第一闭环 Extrude；其余 21 特征按 per-feature AIRR/Manifest 逐项放行。
5. **FT-03**：第一闭环用行投影 ports；`FeaturePort` element 后置，需迁移 ADR，不得双写。
6. **FT-02**：body/bodySet 身份用 BIS-backed NamingLedger；具体 schema/迁移需 CCB。
7. **FT-05**：V2 命令信封是 additive 目标；公开 RPC/版本 bump/双端发布需 CCB；V1 兼容保留。
8. **开发门**：Loop-L1 开工需 FT-01..05 冻结；VS-BIS Go 是 VS-PS 门；VS-4/全量特征/多输出/多写者需 7 个全部冻结。

## 4. 评审问题清单

| ID | 问题 | 需要的裁决 |
|---|---|---|
| Q-01 | 是否接受“有序历史 + DAG 只做 dirty/失效”作为唯一执行模型？ | ARB/Owner |
| Q-02 | 是否接受 rollback cursor/前缀语义、suppress 级联矩阵、delete fail-closed？ | ARB/Owner |
| Q-03 | 是否接受 BIS NamingLedger 作为 body/bodySet 身份权威？ | ARB/CCB |
| Q-04 | 是否接受行投影 ports 为第一闭环端口物理形态？ | CCB/ARB |
| Q-05 | 是否接受 FeatureOpCommandV2 additive 命令信封与 V1 兼容？ | CCB/版本列车 |
| Q-06 | 是否接受 iTwin/BIS 底座验证门（VS-BIS S-01..S-06）？ | Owner/ARB |
| Q-07 | 是否接受 native v3/SolverCore 接口后置、先冻结边界？ | ARB/Legal |
| Q-08 | 是否接受第一闭环只做 Extrude 语义、其余逐特征 AIRR？ | Owner/ARB |

## 5. 签字与登记（待完成）

> 签字必须由对应角色本人/正式授权人完成；本文件不代签、不伪造。单人项目例外须显式登记（参照 X-35..38 的形式）。

| 角色 | 姓名/ID | 处置（Approve / Conditional / Reject / Abstain） | 日期 | 记录/签字 |
|---|---|---|---|---|
| Owner | chenjinxian | **Conditional Approve** | 2026-12-12 | 本记录 + CCB-20261212-001 |
| ARB | chenjinxian | **Conditional Approve** | 2026-12-12 | X-39；单人项目例外 |
| CCB Approver | chenjinxian | **Conditional Approve** | 2026-12-12 | X-39；CCB-20261212-001 |
| QA/Q1（独立证据） | `<待签>` | `<待定>` | `<待定>` | E2/E3 证据门；不是架构批准前置 |
| Legal/LGL（FT-06/07 许可） | `<待签>` | `<待定>` | `<待定>` | FT-06/07 许可条件仍待；不是架构方向批准前置 |

签字记录已登记；条件关闭/冻结矩阵更新规则：
1. 在 `CONTRACT-CHANGE-BOARD.md` 将 `CCB-20261212-001` 状态更新为 Approved（或条件批准），记录范围/条件/签字；
2. 在 `INTERFACE-FREEZE-MATRIX.md` §2.4 已登记为 architecture conditional；后续完成 schema/RPC/版本 CCB 后再登记 interface/schema 冻结；
3. 更新冻结包索引的 ADR 状态；
4. 才可开 VS-0/VS-C0；未通过的 ADR 不能作为开工依据。

## 6. 不宣称

- 本包不是批准、冻结、实现、证据、发布；7 个 ADR 仍为 Proposed。
- 不宣称 VS-0..VS-PS 已开工、任何能力 supported/full、任何接口已冻结、任何版本已发布。
- 不改变 Gate/Stage/Release、v1 默认或能力账本；不包含私有源码/native 证据/密钥。
