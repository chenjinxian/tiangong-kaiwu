# 特征树与建模编辑架构冻结包（2026-12-12）

> **状态：Conditionally Approved（2026-12-12；Owner/ARB/CCB signed by chenjinxian under X-39）/ Freeze Pack。** 条件仍有效；实现授权、wire/schema 冻结与 release 均未发生。
>
> 本文件汇总 7 个 ADR/冻结包，作为“架构立住后再正式开发”的审批入口。每个 ADR 只定义目标决策与冻结检查表；**均未获 ARB/CCB 签字，不是接口冻结、实现授权、证据或发布。**
>
> 评审包：[ADR-FREEZE-REVIEW-PACKET-2026-12-12.md](./ADR-FREEZE-REVIEW-PACKET-2026-12-12.md)；CCB 受理：`CCB-20261212-001`（Conditional Approved）；冻结矩阵：`INTERFACE-FREEZE-MATRIX.md` §2.4（architecture conditional；interface/schema 未冻结）。
>
> 冻结项已按条件批准登记；实现前仍需各自 schema/RPC/版本 CCB 与条件关闭；VS-0 起按切片推进。

---

## 1. 七个冻结包

| # | ADR | 冻结内容 | 主要影响 |
|---|---|---|---|
| 1 | [ADR-FT-01](./ADR-FT-01-ORDERED-HISTORY-AND-EDITING-2026-12-12.md) | 有序历史、DAG、rollback cursor、suppress/delete/reorder/copy-paste、同步求值、一个 undo | shared history、backend evaluator/undo、web tree |
| 2 | [ADR-FT-02](./ADR-FT-02-IDENTITY-AND-PERSISTENT-NAMING-2026-12-12.md) | row/feature/sketch/region/topology/body/bodySet/output 身份、lineage、解析失败 | identity、ports、version、AI refs |
| 3 | [ADR-FT-03](./ADR-FT-03-PORTS-AND-MULTI-OUTPUT-2026-12-12.md) | 端口模型、单/多输出、body set、boolean 消费/修改、outputRevision、持久化 | shared ports、backend evaluator、native v3 |
| 4 | [ADR-FT-04](./ADR-FT-04-FEATURE-LAYER-QUERY-MANIFEST-2026-12-12.md) | Feature layer、q* 查询、QuerySpec、Manifest 单一来源、版本词汇、覆盖范围 | shared manifest、params、UI/AI tools、registry |
| 5 | [ADR-FT-05](./ADR-FT-05-COMMAND-UNDO-VERSION-2026-12-12.md) | 命令信封/base/digest/idempotency/receipt、preview=commit、undo group/journal、checkpoint 设计绑定、写租约/expected-head | RPC、backend、Hub、web command |
| 6 | [ADR-FT-06](./ADR-FT-06-ITWIN-BIS-DOCUMENT-BASE-2026-12-12.md) | iTwin/BIS 文档/事务/版本底座、BIS 存储映射、spike/Go-No-Go、EDE 边界 | schema、事务、版本、迁移 |
| 7 | [ADR-FT-07](./ADR-FT-07-KERNEL-SOLVER-BOUNDARY-2026-12-12.md) | SolidKernel/PSBRep/BRepCore/ACIS、native v3 body set/ports/lineage、SolverCore peer/2D/3D/许可 | native、solver、evaluator、feature tree |

> FT-06 包含 **VS-BIS** spike（S-01..S-06，H1 主责，N1/B1/C1 参与）与 Go/No-Go；FT-07 只先冻结边界/v2 兼容，native v3/SolverCore 详细接口另立 ADR，不阻塞 Loop-L1。

## 2. 依赖顺序

```text
FT-01 有序历史/编辑
   ├─ FT-02 身份/lineage
   ├─ FT-03 端口/多输出
   └─ FT-04 Feature layer/q*/manifest
FT-01..04 -> FT-05 命令/undo/版本

并行基础门:
FT-06 iTwin/BIS 底座验证（VS-PS 前 Go）
FT-07 内核/求解器边界（接 native v3/SolverCore 前冻结）
```

- **FT-01/02/03 必须先冻结**：它们决定树、身份、输出和错误语义。
- **FT-04 与 01/02/03 并行评审，但冻结前不得批量实现特征**；第一闭环只要求 Extrude 语义。
- **FT-05 依赖 01–04**：命令/undo/版本必须建立在确定的 history/ports/identity 上。
- **FT-06 是底座验证门**：BIS spike S-01..S-06 Go 前不进入 VS-PS/产品持久化；No-Go 不得用应用层第二套库绕过。
- **FT-07 是内核/求解器边界门**：第一闭环可先用当前 v2/2D 路径；native v3/SolverCore 接口在其工作开始前冻结，不阻塞 VS-0..VS-TR。

## 3. 冻结审批路径

1. **Owner 方向确认**：确认 7 个冻结包范围与优先级。
2. **ARB 评审**：逐 ADR 检查决策/备选/后果/依赖，确认无第二权威。
3. **CCB 受理**：涉及 RPC/DTO/schema/版本/冻结矩阵的条目进入变更板。
4. **登记冻结矩阵**：接口/版本/owner/验收/回滚写入 `INTERFACE-FREEZE-MATRIX.md`。
5. **任务登记**：冻结后的实现切片进入 `phase1-task-registry.json`；M15 叠加层转正式排期。
6. **开工门**：AIRR + 复用矩阵 + 跨仓影响 + 回滚 + E0–E3 计划齐备，才可开发。

## 4. 冻结后的开发门（按切片）

| 开发切片 | 必须冻结 | 说明 |
|---|---|---|
| Loop-L0 / v1 基线 | 无新冻结 | 现有 v1 路径可跑；只做基线证据，不扩产品能力 |
| **Loop-L1 第一闭环** | FT-01/02/03/04/05 开工；**FT-06 BIS spike Go 是 VS-PS 入口门**（可与 SK/EX/TR 并行） | 草图→Extrude→树读/基础编辑→save/reopen；FT-07 只需边界声明，不需 native v3/SolverCore 接口 |
| VS-4 完整树层 | 7 个全部冻结 | reorder/rollback/copy-paste/group/folder/repair |
| native v3/SolverCore | FT-07 的 v3/SolverCore 接口冻结 + FT-06 相关 | 不接产品写路径前必须冻结 |
| 多写者/实时协作 | 全部 7 个 + 独立多写者 ADR | 当前不承诺 |

- 每个新任务从最新 `main` 建独立分支；一个分支一个任务/包。
- 开发过程全面使用子代理模式：研究/实现/独立评审/QA 证据代理；主会话编排与集成。
- 完成后全面审核：代码/契约/测试/证据/文档/回滚/跨仓；独立评审子代理做技术复核，**不替代人类包/模块 owner 的 PR 评审与签字**。
- 通过 PR 合并到 `main`（squash），合并即提交；删除功能分支；不直接 commit/push `main`。
- 未冻结项/未执行证据必须显式写“未冻结/未执行”，不得写成 PASS。

## 5. 不宣称

- 本冻结包不是批准、冻结、实现、证据、发布；7 个 ADR 均为 Proposed。
- 不宣称特征树/完整建模编辑/多输出/rollback/SolverCore/版本绑定已实现。
- 不改变 Gate/Stage/Release、v1 默认、能力账本；不包含私有源码/native 证据/密钥。
