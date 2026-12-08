# ADR-MAP-01：Feature/Op 分层与四平面（Owner 批准于 2026-12-05）

> 状态：**Owner approved（chenjinxian，2026-12-05，按独立红队复核修订版）；
> ARB 为 owner-acting（非独立意见）；不是商业 Gate、不是实现授权。**
> 日期：2026-12-05（草案）；2026-12-05（Owner 批准）
> 关联：`MODELING-ARCHITECTURE-PROGRAM-2026-12.md`（MAP v2.1，MAP-D4/D6/D13/
> D15）、`MAP-AG0-DECISION-PACKET-2026-12.md`、
> `ONSHAPE-SPEC-TO-MAP-ALIGNMENT-2026-12.md`、ADR-G2-01/02/05、ADR-G0-04/05。
> 影响面：shared feature/op 契约、GeometryContext/OpRegistry/QueryEngine、
> GeometryService、EDE 角色、BIS 存储、viewer 投影、122 接口扩展方式。
> 本 ADR 只使用公开、脱敏事实；不包含私有源码、密钥或 native 构建证据。

---

## 1. 背景与当前事实

1. **Onshape 的真实层模型是 feature → op → kernel，不是 feature → 内核单体。**
   SK 规格（15 个 `sk*`）是 FeatureScript 草图构造 API；OP 规格（55 个 `op*`）
   是几何原语层：`Context + Id + Query + ValueWithUnits`，feature 调用 1..N 个
   op，op 不持久化。它们是 authoring/语义参考，不是我们的后端 API。
2. **当前 LubanCAD 把三件事压在一个 `FeatureOp` 里**：RPC 命令 envelope、
   特征定义、几何求值。21 个 evaluator 各自直接读写 body、调内核；没有
   Context/Query/OpRegistry/OpResult/provenance；单输出、单 body 源、tail-only。
3. **EDE 已被证明不能当特征执行器**：同步、无 ports/cache/config/cursor、
   回调越过 rollback cursor、cycle poison session（ADR-G2-05 §1.1）。当前
   legacy / plan-gated / EDE 三条语义路径并存，等于第二套 dirtiness/undo 权威。
4. **执行之外还缺专业 CAD 语义**：单位/表达式/变量/查询变量、QuerySpec/
   SelectionSpec、body-set/part 生命周期、直接编辑入历史、122 接口 registry。
   这些不是“后续广度”，而是会改变 schema/身份/执行器的一次性门。
5. **目标不是 demo，是真正可用的专业 Onshape 级 CAD。** 任何新特征、新草图
   实体、新求解器、新内核、新数据域都必须建立在同一套 identity/contract/
   execution/history/undo harness 上，不得每次返工。

## 2. 决策

### 2.1 四平面（不可混淆）

```text
Document plane    BIS/iModel：typed tabs、changeset、checkpoint、NV、ACL、
                  DocumentRef/WorkspaceRef/VersionRef、设计记录/引用/provenance
Definition plane  SketchDefinition/Solve、参数/单位/表达式/变量、QuerySpec/
                  SelectionSpec、FeatureDefinition/Instance、OpDefinition、
                  interface registry、config rules
Modeling plane    GeometryService + GeometryContext/OpRegistry/OpPlan +
                  QueryEngine + ordered-history evaluator + kernel/solver adapters
Projection plane  viewer/materialized geometry（只读投影）
                  EDE = 可选 storage/notification adapter，不是 projection
```

- **BIS 是文档平面，不是几何求值器。** 设计记录、引用、输出身份、provenance、
  artifact locator 存 BIS；大 BRep/网格/求解缓存放 artifact store（见
  ADR-MAP-02）。
- **EDE 只做可选 storage/notification adapter**，不是 projection，也不做
  feature/op 执行器或第二套 dirtiness/undo 权威。这不改变 P0-01（iTwin 仍是
  唯一文档/渲染底座），只是不允许 EDE 成为第二套历史/undo/输出权威。
- **一个 evaluator。** legacy/plan-gated/EDE 三条语义路径在 AG3 收敛为一个
  ordered-history evaluator；不允许 flag 长期保留第二套。

### 2.2 Feature 与 Op 分层

```text
FeatureDefinition {
  interfaceId, family, version,
  paramsSchema,           // 条件字段/判别 union/单位/默认值
  inputSpecs,             // QuerySpec/有序选择/可空/多重性
  outputSpecs,            // ports + body-set/part/kind/revision
  uiSchema,               // inputKind/filter/default/conditional/mutex
  evaluator,              // 只能调用 GeometryOp SPI
  migrations, conformance
}
FeatureInstance {
  featureId, interfaceId/version, params, queries, config,
  suppressed, name, historyPosition
}
GeometryOp {
  opType, opVersion, context, opId,
  definition,             // Query/ValueWithUnits/Transform/Plane/Line + 条件必填
  inputQuerySpecs, outputKinds
}
OpResult {
  opId, status: done | partial | failed,
  created[], modified[], consumed[], producedPorts[],
  receipts[], diagnostics[]
}
```

- **Feature 只调用 op，不直接调用 kernel。** direct edit（Move/Delete/Replace
  Face、Modify Fillet、Offset Face、Flip）也通过 op 并写成历史记录，不旁路。
- **op 在 GeometryContext 内执行**，per-op savepoint；**partial 默认只是
  诊断/非持久**：只有经**显式 savepoint commit** 并标记 `partial/faulted`
  的结果才允许保留，且必须阻断下游消费；不得把 partial 当 valid 输出，
  不得在 feature 失败后留下无标记的部分几何（与 MAP-I13 一致）。
- **OpDefinition registry 是 op 的单一来源**；FeatureDefinition 组合 op，不
  替代 op 定义。
- **输出同时有 port/body-set 级与 entity 级**（created/modified/consumed/
  creatorOpId/split side/instanceName），供 query/provenance/downstream。
- **不照搬 `sk*`/`op*` 函数名或局部数字 ID/regionIndex**；保留层语义。

### 2.2.1 保留 P0-05 公共写管线（不得另建第二套）

- 参数化建模的唯一外部写信封仍是 **`LubanFeatureRpcInterface` FeatureOp**；
- 直接编辑仍走 **`EditTools.startCommand` + `basicManipulationIpc`/
  `solidModelingIpc`** 标准管线与标准工具生命周期；
- **GeometryOp SPI 只是内部求值接口**，不是新的公共建模/工具 API；feature→op
  与 direct-edit→op 都发生在上述公共信封之内，不构成第二套建模/编辑管道。
- 标准事件 `onCommitted`/`onModelGeometryChanged` 仍是唯一提交/几何变更信号。

### 2.3 历史与契约

- **用户可见历史是有序 feature list**（historyPosition 唯一）；依赖是底层
  DAG；reorder 必须依赖合法，不允许任意拓扑重排。
- **122 接口 registry + FeatureDefinition/OpDefinition + 参数/Query 代数**
  是契约来源，不是 21 类型手写多注册点，也不是单一 god manifest。
- **body-set/part 生命周期**（create/modify/consume/keep/merge、body kind
  solid/sheet/wire/curve/point/plane/mateConnector/composite）是一等契约。
- **参数/单位/表达式/公差契约上移到 AG1**，与求解器契约同批评审（见
  ADR-MAP-04/05），避免全尺寸二次迁移。

## 3. 方案比较

| 方案 | 结论 | 原因 |
|---|---|---|
| feature evaluator 直接调 kernel，21 个单体 | 拒绝 | 55 op 无法共享；曲面/钣金/直接编辑另开管线；扩展即返工 |
| 照搬 Onshape `op*` 为后端 RPC | 拒绝 | 那是 FeatureScript authoring API，不是后端契约；会把局部 ID/ authoring 语义固化 |
| EDE 作为执行器 | 拒绝 | 同步、无 ports/cache/config/cursor、回调越界、cycle poison（已证） |
| EDE 作为 projection | 拒绝 | 概念错误；EDE 是存储/通知，不是渲染投影 |
| **四平面 + FeatureDefinition/Instance → GeometryOp SPI → kernel，EDE 仅可选存储/通知适配器** | **采用** | 保留 iTwin 底座；op 可复用；执行权威唯一；扩展只加 definition/op/extension |
| 自由拓扑 DAG 执行 | 拒绝 | 丢失 pattern/insert/rollback/Final 的历史语义 |

## 4. 后果

### 正面
- 新特征/新域只加 FeatureDefinition + OpDefinition + extension，不改执行器/
  身份/历史。
- 55 op 可共享、可独立 conformance；直接编辑与参数化特征同 journal。
- EDE 故障域被限制在存储/通知；单一 evaluator 使 undo/cache/dirty closure
  只有一套语义。

### 负面/风险
- 需要先建 GeometryContext/OpRegistry/QueryEngine（WP-04A）与契约代数
  （WP-06B/06C/06F），前期投入大。
- 21 个现有 evaluator 要逐族包成 op adapter；迁移期必须防三路径永久并存。
- op 粒度决定性能与 provenance 质量；太粗会退回单体，太细会放大 IPC/存储
  成本（见 ADR-MAP-02 的预算）。

## 5. 迁移与回滚

1. 旧 evaluator 先包成 op adapter，接口与目标一致；legacy 单输出合成 `main`
   port，双读迁移。
2. EDE 保留只读存储/通知适配器；写路径逐步切到单一 evaluator，切换以
   feature family 为单位，灰度可回退。
3. 任何一步失败：回退到上一稳定 evaluator（同语义），不得引入第二套新语义。
4. 迁移期禁止新 feature family；禁止冻结 manifest/schema/ports。

## 6. 验收

- feature→N op：一个特征调用 ≥2 op，op 被 ≥2 特征复用；
- op registry/conformance：OpResult partial/consume/keep、per-op savepoint、
  无裸 kernel 调用（静态检查 + 运行证据）；partial 默认非持久，仅显式
  savepoint commit 标记 partial/faulted 且阻断下游；
- 历史：依赖合法 insert/delete/reorder/rollback/suppression；direct edit 可
  undo 且入 journal，且仍走 `EditTools.startCommand` + 标准 IPC；
- EDE：不存在第二执行/undo/dirtiness 权威；三路径收敛证据；
- 契约：新增 dissimilar family 只加 definition/op/extension；
- 预览零写、preview/commit 同 plan；fault/last-healthy 阻断下游；
- 以上进 **AT-04（ports/multi-output）、AT-05（history）、AT-06（preview/
  commit）、AT-18（Feature/Op/body-set）**；契约/registry 断言进 AT-03/AT-19；
  不涉及 AT-15（草图域）/AT-21（mate connector）除非另有专项 fixture。

## 7. 不宣称

- 不宣称 op 层/四平面已实现；不宣称 EDE 已退出；
- 不宣称 122 接口已覆盖、专业级完成、Stage 1/G0/G1 关闭；
- **Owner 批准不等于实现授权**：本 ADR 虽已获 Owner 批准，仍只允许契约/原型，
  不写产品写路径；不关闭任何商业 Gate。

## 8. 签字块

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner | **chenjinxian** | 2026-12-05 | **Approved（按独立红队复核修订版）** |
| ARB | owner-acting（非独立意见） | 2026-12-05 | 同 Owner |
| Legal（如涉及许可边界） | 待独立结论 | — | 未签（许可项保持 blocked） |
