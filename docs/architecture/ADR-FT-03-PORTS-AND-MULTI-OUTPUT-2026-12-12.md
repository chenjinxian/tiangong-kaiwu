# ADR-FT-03：端口、输出与多输出（冻结包）

> **状态：Conditionally Approved（2026-12-12；Owner/ARB/CCB signed by chenjinxian under X-39）/ Freeze Package。** 条件仍有效；实现授权、wire/schema 冻结与 release 均未发生。
>
> 本 ADR 冻结特征/草图输出端口、单输出兼容、多输出、body set、boolean 消费/修改集合及 outputRevision 的契约。**不是 ARB/CCB 签字、不是接口冻结、不是实现授权。**
>
> 关联：`ADR-G2-02`、`ADR-G2-05`、`ADR-MAP-07`、`FEATURE-TREE-ARCHITECTURE-2026-12-12.md` §2.5/§5/§6、`TECHNICAL-ARCHITECTURE-2026-12-12.md` §4.3。

---

## 1. 背景

当前产品 evaluator 是单输出/隐式 `main`，history projection 拒绝 >1 output，multi-target 特征不能下游消费；manifest/outputs、`FeatureOutputPort`、HistoryPort 三套端口形状未统一。没有显式端口，就无法可靠支持多区域、boolean 消费、pattern/mirror、多 body 和下游引用。

---

## 2. 决策

### D-FT03-01 端口模型

```text
OutputPort {
  portId,                    // 稳定、非位置派生
  kind,                      // body|bodySet|sheet|surface|curve|wire|region|point|plane|coordinateFrame|value
  cardinality: {min,max},
  role: main|additional,
  outputRevision,
  bodySetId?
}
```

- 每个输出端口有 definition pin 和 owner；`row.outputs[]` 与端口记录 1:1。
- 单输出特征恰有一个 `main`；多输出允许零或一个 `main`，其余显式 `additional`。
- 草图端口：`regions|curves|wires|points`，owner `sketchId`，无 `main`。
- 端口 ID 不得由数组位置、序号、`orderKey` 或 `regionIndex` 派生。

### D-FT03-02 输入边与消费

```text
InputEdge {
  inputId, sourceRowId, sourcePortId,
  expectedOutputRevision?, expectedKind?,
  optional?: boolean,                  // 解析快照；权威在 FeatureDefinition.inputSpecs
  onMissingInput?: "fail" | "omit",   // 解析快照；缺省/权威以定义为准；冲突 fail-closed
  instancePath?
}
```

- 下游输入必须引用端口，不允许隐式“最后一个/唯一 body/sketch”。
- 一个 body 只能有一个 active producer output；boolean/merge 必须返回 `created/modified/consumed` 映射。
- `BodySetRef` 用于 boolean scope/pattern/mirror；body set 是显式输出/输入，不是数组下标。
- 非 active 行/无效输出不得被消费；last-healthy 仅显示。

### D-FT03-03 单输出兼容

- 旧特征/旧数据保留 `main` 兼容投影；单输出客户端不需要理解多端口。
- 新特征必须声明输出 specs；不得长期依赖“隐式 main”。
- 多输出客户端按 `portId` 解析；`main` 只是 role，不是唯一身份。
- 旧 `FeatureTreeEntry`/legacy body 读取继续兼容；不得把 typed ports 塞进 legacy 通道。

### D-FT03-04 多输出 evaluator

- definition 声明多个输出端口；evaluator 按端口记录 `outputRevision`/`bodySetId`/artifact。
- dirty 闭包按端口/输出依赖计算；一个端口失败不得把其他端口当 valid。
- 多输出/多 body 的 split/disjoin/boolean/pattern 必须返回可寻址输出；不能只返回 geometry array。
- 缓存 key 包含端口/输入 revision；下游按 `(featureId,portId)` 引用，不按 body 顺序。
- 单输出与多输出共享同一 evaluator/事务/undo；不建第二执行器。

### D-FT03-05 持久化

| 内容 | 目标 |
|---|---|
| 端口声明 | FeatureDefinition/Manifest 的 outputSpecs |
| 端口实例 | **行投影 ports**：`HistoryRowProjection`/`HistorySketchRowProjection` 的 outputs[]；不新增 `FeaturePort` element（第一闭环） |
| 输出 revision | 每端口持久在行投影；不得只存 DocumentIdentity 隐式 main |
| body/bodySet | 平台身份 + 端口绑定 + lineage |
| 读 DTO | `HistoryPortV1/V192` 与 `row.outputs[]` 1:1；由行投影生成 |
| 未来 dataflow/EDE | `FeaturePort` element/port EDE 需独立迁移 ADR；不是第一闭环前置 |

- **物理形态决策**：第一闭环以行投影 ports 为 canonical 物理形态；`HistoryPort` 是读 DTO；`FeaturePort` element 暂不采用，`ADR-G2-05` 的 `LubanPort` 元素方案不进入第一实现。
- `outputRevision` 第一闭环采用 **increment-per-evaluation**（每次成功求值递增）；`stable-per-version`/`content-addressed` 作为后续策略，需 ADR，不混用。
- 端口持久化与 params/行/journal 同一 `EditTxn`；失败零写；多输出/冷重开/版本 `portsHash` 都基于行投影。

### D-FT03-06 与 Feature Manifest 的关系

- Manifest/FeatureDefinition 的 `outputs[]` 是唯一声明来源；`FeatureOutputPort`/HistoryPort 是投影/兼容，不得三套并存。
- definitionVersion 与 port spec 绑定；未知/冲突端口 fail-closed。
- UI/AI 只从 manifest 读取端口/基数/角色；不得自造端口名。

---

## 3. 冻结检查表

- [ ] ARB/CCB 会签；行投影 ports 物理形态/字段/owner 冻结（`FeaturePort` element 明确后置）。
- [ ] 端口 kind/cardinality/role/owner 词表冻结并进入 shared 严格 parser。
- [ ] 单输出/多输出/`main` 规则与旧客户端兼容矩阵冻结。
- [ ] boolean created/modified/consumed、body set、pattern/mirror 输出映射冻结。
- [ ] outputRevision 策略/域/持久化位置冻结。
- [ ] 多输出 evaluator、缓存、失败/undo/重开测试矩阵冻结。
- [ ] manifest/definition/HistoryPort/legacy FeatureOutputPort 的生成/适配关系冻结。

## 4. 备选方案

- **仅隐式 main**：拒绝；无法支持多区域/多 body/boolean 集合。
- **body 数组/下标作为输出**：拒绝；不稳定、不可持久、不可跨 revision。
- **三套端口 DTO 并存**：拒绝；会产生第二端口权威。
- **每个特征只允许一个 body**：拒绝；与 Onshape 能力不符。

## 5. 影响与风险

- 影响 shared 端口/history、backend evaluator/planner/projection、native v3 输出、web 树/特征对话框、version binding。
- 最大风险：端口物理形态和 outputRevision 策略不冻结会造成 schema/缓存/下游返工；多输出必须与 body identity 一起设计。

## 6. 不宣称

本 ADR 不是批准/冻结/实现/证据/发布；不宣称多输出/body set/端口持久化已实现；不改变 v1 单输出默认/Gate/Release。
