# ADR-FT-06：iTwin/BIS 作为 CAD 文档底座的架构验证（冻结包）

> **状态：Conditionally Approved（2026-12-12；Owner/ARB/CCB signed by chenjinxian under X-39）/ Freeze Package。** 条件仍有效；实现授权、wire/schema 冻结与 release 均未发生。
>
> 本 ADR 冻结“以 iTwin/BIS 作为唯一文档/事务/版本底座”的架构选择及验证门。**不是 ARB/CCB 签字、不是接口冻结、不是实现授权。** 该选择由 P0-01 规定；本 ADR 以 Proposed 形式定义其验证门，不代替 P0 规则，且必须通过 spike/Go-No-Go 才能进入产品实现。
>
> 关联：P0-01/P0-06、`docs/research/lubancad-architecture-assessment/09-INDUSTRIAL-TARGET-ARCHITECTURE.md`、`TECHNICAL-ARCHITECTURE-2026-12-12.md` §4/§11、`FEATURE-TREE-ARCHITECTURE-2026-12-12.md` §8。

---

## 1. 背景

iTwin.js/iModel/BIS 是 BIM/AEC 平台，不是 Onshape/FreeCAD 的 CAD 文档模型。玄镜选择它作为唯一模型/事务/视图/选择/undo 底座，并用 `params` + 历史投影 + 派生 BRep 承载 CAD。这个选择**不是行业 CAD 常规架构**，是最大的架构级风险：BIS 能否高效承载特征历史、端口、身份、草图输出、冷重建、版本/checkpoint，必须用 spike 证明，不能靠“写在文档里”假设。

---

## 2. 决策

### D-FT06-01 BIS 是唯一文档/事务/版本底座

- 文档、元素身份、changeset、版本、ACL、事务、undo 物理通道以 iModel/BIS 为准。
- 设计事实：feature/sketch `params`/`SketchDesign`；历史行/端口/引用是持久投影；BRep/cache/tessellation/last-healthy 是派生。
- 禁止第二套文档库、第二套事务/undo、第二套版本账本。
- Hub 只拥有文档/版本/ACL/changeset/checkpoint 元数据，不解释特征树。

### D-FT06-02 目标存储映射

| 数据 | BIS 承载 | 说明 |
|---|---|---|
| 文档/工作区 | iModel + DefinitionModel/PhysicalModel scope | Part Studio 不拆独立 iModel |
| Feature 参数 | Feature element + ParamsEnvelope | 设计事实 |
| 草图设计 | SketchDesign aspect (`SketchDefinitionV2`) | 不存 solved 坐标 |
| 草图输出 | SketchOutputRecord aspect | 派生/输出；RegionId/revision |
| 历史行/端口 | HistoryRowProjection/HistorySketchRowProjection ports（第一闭环；`FeaturePort` element 后置，需迁移 ADR） | 不复制 params |
| 变量 | VariableRow | 过渡 JSON 表 |
| 身份/lineage | BIS-backed NamingLedger/tombstone | FT-02 拥有分配/解析语义；BIS 只存储 |
| 命令/审计 | CommandJournal/OpLog + durable ledger | 事务内追加 |
| 版本绑定 | checkpoint + DesignVersionBindingV1 | 设计快照 pin |

### D-FT06-03 必须验证的 spike

- **S-01 数据/查询**：1k/10k 特征历史、端口、草图输出的读写/查询/投影性能；不得读时 rebuild。
- **S-02 事务/undo**：params + 行 + 端口 + journal 同事务；失败/取消零写；native undo/redo 恢复投影。
- **S-03 冷重建**：仅凭 BIS params/投影 + evaluator 重建 BRep；身份/树/几何一致；无 ghost。
- **S-04 版本/checkpoint**：checkpoint + design binding 可读回验证；Named Version ready；旧文档 fail-closed。
- **S-05 迁移/兼容**：旧 1.0.x 文档 legacy 只读；显式迁移/回滚；不读时回填。
- **S-06 规模/多实例**：持久 lease/expected-head；单写者部署门；读路径零写。

### D-FT06-04 Go/No-Go 判据

- Go：S-01..S-06 全部有可复核证据；性能/一致性/恢复满足目标；无不可接受的 BIS/CAD 语义冲突。
- Conditional Go：仅允许在登记的例外/范围下进入第一闭环，且不宣称多用户/工业发布。
- No-Go：BIS 无法满足事务/历史/版本/规模之一 → 回到架构层，不得在应用层绕出第二套文档/账本。

### D-FT06-05 EDE 只做存储/通知

- EDE 不执行特征/几何、不决定 cursor/dirty/undo/cache/revision。
- 读路径不依赖 EDE 回调；evaluator 不信任 EDE 传播结果。
- EDE 仅作为关系存储/粗粒度通知；语义校验在应用层。

### D-FT06-06 旧代码/兼容

- v1 `getFeatureTree`/legacy sketch/FeatureOp 保留，直到产品 cutover；不删除兼容面。
- 旧文档无 canonical projection 时 fail-closed；回填/迁移独立 HITL。
- 旧 `Architecture.md`/ROADMAP 已清理；以当前架构文档/ADR 为准。

### D-FT06-07 Spike 任务与 Go/No-Go 授权

- **Owner**：H1（BIS/Hub 主责）；N1/B1/C1 支持；A0/ARB 评审；Owner 做 Go/No-Go 签字。
- **S-01 数据/查询**：1k/10k 特征历史/端口/草图输出读写与投影；读零 rebuild。<br>**S-02 事务/undo**：params+行+端口+journal 同事务；失败零写；undo/redo 投影一致。<br>**S-03 冷重建**：仅凭 BIS 持久数据重建 BRep/树/身份。<br>**S-04 版本/checkpoint**：checkpoint+binding 读回验证；Named Version ready。<br>**S-05 迁移/兼容**：旧 1.0.x legacy 只读、显式迁移/回滚、无读时回填。<br>**S-06 规模/多实例**：持久 lease/expected-head、单写者门、读零写。
- **入口**：FT-01/02/03 草案 + FT-05 草案；允许在隔离栈做原型，不得开产品 flag、不得迁移真实数据、不得发布。
- **出口**：S-01..S-06 有 E1/E2 证据 + Go/No-Go 记录；No-Go 不得用应用层第二套文档库绕过。
- Spike 是 FT-06 冻结包的组成部分，不是产品实现授权；证据登记 evidenceId。

---

## 3. 冻结检查表

- [ ] ARB/CCB 会签；P0-01 底座选择与 CAD 存储映射登记冻结矩阵。
- [ ] S-01..S-06 spike 的 owner（H1）、入口、允许原型范围、隔离环境、E1/E2 证据、Go/No-Go 签字冻结。
- [ ] BIS schema/投影/版本绑定字段与迁移策略冻结。
- [ ] EDE 边界、读路径零写、事务/undo 边界冻结。
- [ ] 旧文档/旧客户端兼容矩阵与回滚冻结。
- [ ] 性能/规模/恢复目标冻结（不硬编码过期数字）。

## 4. 备选方案

- **自建 CAD 文档库**：P0-01 禁止；不予采纳。
- **FreeCAD 式对象图/OCCT 文档**：不满足云事务/版本/现有底座；仅作语义参考。
- **Hub 直接承载特征树**：拒绝；Hub 不解释 CAD 内容，避免第二设计权威。
- **EDE 当执行器**：拒绝；无法承载 cursor/ports/cache/fault。

## 5. 影响与风险

- 影响所有 schema/投影/事务/版本/迁移；是最高架构风险。
- 最大风险：iTwin/BIS 的 BIM 语义、查询/事务性能与 CAD 需求不匹配；必须用 spike 提前暴露。
- 若 No-Go，不能靠应用层“补一套库”绕过 P0-01；需要 Owner/ARB 重新裁决。

## 6. 不宣称

本 ADR 不是批准/冻结/实现/证据/发布；不宣称 BIS 已验证可承载 CAD 全量能力；不改变 v1 默认/Gate/Release；不包含私有源码/native 证据。
