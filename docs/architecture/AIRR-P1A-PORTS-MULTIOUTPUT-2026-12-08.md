# AIRR — P1-A Ports / 多输出垂直切片（S2-02）

- 标题：P1-A feature-owned ports、legacy `main`、split 双端口与 mirror new-body 多输出
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：P1-A / S2-02；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`F-14-01`、`F-5-01/02/03/04/06`、`FT-12`、`SK-*` 输出消费相关
  （`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（ports schema/body identity/RPC）**。ADR-MAP-01（四平面/op 层）、
  ADR-MAP-08（ordered history/ports）、ADR-G2-02（output/topology/selection）、
  ADR-G2-05 已冻结方向；本 AIRR 只评审 **P1-A ports/多输出实现就绪性**。新增
  持久 port/body 关系或 RPC 字段需实现级 ADR/schema 附录。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的多输出/树/body 验收必须包含 Onshape live 证据；
> FreeCAD 的 split 单侧/mirror 无 new-body/pattern 并体是它的缺口，不是规范。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

P1-A 的 Pattern/Mirror/Split/Boolean/multi-body 需要 feature-owned ports 与多输出；
当前产品面：

- `FeatureTreeEntry` 无 ports/inputs/outputs；下游混用 `sketchId`、`bodyKey`、裸
  topology ID、`sourceFeatureId`、隐式“唯一 body 源”；
- 私有 evaluator 单输出/单 body 源：单目标缓存 `featureId → entries[]`，
  `writeBodyFromCache` 要求恰 1 incoming feature + 1 BRep entry；多目标特征另用
  `featureId → bodyId → entries[]` 特例；
- Split 只支持单侧世界平面；Mirror 无 new-body 端口；Pattern 把实例并成一个 body；
- Boolean keep-tools 不是可消费端口；Composite 多 body 输出不是通用能力；
- `GSP-P0` 21-feature SPI 仅 `main` 单输出（20 body:one，cPlane plane:one），
  无运行时；
- `history-contract` 已有 `HistoryRow.outputRefs`/`OutputRef`/ports 语义，但仅是
  参考契约，未接线。

**目标**：建立 **feature-owned typed ports**：`portId/kind/cardinality/role`；
下游绑定 `{featureId, portId, revision}`；每端口单生产者；旧单输出特征读时合成
legacy `main`；先落地两个真实多输出垂直切片：

1. **Split 双侧**：两侧各一个 body port，可被下游分别消费；
2. **Mirror new-body**：源保留 + 新 body 各一个 port，可被下游消费。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| P1 | 每个 feature 声明 ports（portId/kind/cardinality/role）；下游输入绑定具体 port/revision；单生产者；缺失/错 kind/错 revision fail-closed | E0/E1/E2 |
| P2 | 旧单输出特征读时合成 legacy `main`；旧客户端/旧数据可读；不批量改写 | E0/E1/E2 |
| P3 | Split 双侧产生两个 body ports；两个下游特征可分别消费；编辑/重排/undo/冷开后端口/目标不变 | E0/E1/E2/E4/E5 |
| P4 | Mirror new-body 产生源 + 新 body 两个 ports；下游可消费新 body；源 keep/copy 语义与 Onshape 1:1 | E0/E1/E2/E4/E5 |
| P5 | 多输出与 suppression/recompute 一致：非 active 源不得被 active consumer 消费；last-healthy 不可作为 current | E0/E1/E2/E5 |
| P6 | 无隐藏 cache 读：pattern/mirror/split 的源边显式；跨 scope/缺失源 fail-closed | E0/E1/E2 |
| P7 | 树/body/parts 投影显示多输出；选择/可见性/删除/抑制按端口/body 作用 | E3 |
| P8 | Onshape 1:1 证据：split 双侧/keep tools/trim、mirror new-body/merge scope、pattern 实例/多 body、boolean keep tools | E3 |
| P9 | 200/1000 特征、单/多 body 的端口解析/缓存/写回有基线；无 per-render rebuild | E6（数值待批） |

**S2-02 边界**：本 AIRR 覆盖 ports schema/legacy `main` + **Split 双侧 / Mirror
new-body** 两个垂直切片；Pattern 实例/Boolean keep-tools/Composite 多输出的完整
端口化可在后续 S2-07/S2-08 扩展，但不得在未端口化前宣称多输出完成。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，以下 Onshape live 行为必须已采集/复核（或 `blocked-evidence`）：

| 主题 | 需要采集的 live 行为 |
|---|---|
| Split | Split part/face 的模式、双侧/单侧、keep tools、trim boundary、surface-driven、目标 body、树行/body/parts 结果 |
| Mirror | Part/Feature/Face 作用域；new-body/merge scope/keep original；树行/body/parts 结果；下游消费 |
| Pattern | 实例/多 body、skip、第二方向、centered、reapply、merge scope；树行/body 结果 |
| Boolean | New/Add/Remove/Intersect、merge all/scope、keep tools、consumed；body/parts 结果 |
| Multi-body | body/parts 列表、可见性、选择、删除/抑制、下游引用；merge scope UI |
| 树/端口 | 多输出行/图标/名称/顺序、依赖查看、下游选择；undo/冷开/重开 |

> FreeCAD 的 `AddSubShape`、`Tip`、`makeElementTransform`/split 单侧/mirror 无
> new-body 只作**实现参考**；不得把 FreeCAD 的缺口当规范。Onshape 的 body/parts
> 语义以 live 为准。

### 1.4 非目标

- 不实现完整 ordered evaluator/insert/delete/reorder/rollback（S2-03）；不实现
  suppression/fault/preview/undo 组（S2-04..06）；本 AIRR 只做 ports + 两个垂直切片。
- 不把 21 个 FeatureType 全部端口化；先 Split/Mirror new-body，其他按族后续。
- 不做 Assembly/occurrence/BOM；不做 config/typed tabs。
- 不把 EDE 当执行器（D-02 A）；不建第二 body/part 事实源。
- 不批量改写旧数据；不做 schema downgrade；不宣称 P1-A/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | ports/outputs 契约 | `FeatureDefinition.outputSpecs`、`FeatureOutputPort`、`HistoryRow.outputRefs`、`OutputRef`、`GSP-P0` 21-feature SPI | `packages/shared/src/modeling/feature.ts`、`history-contract.ts`、`gs-feature-spi.ts` | 复用/扩展；additive RPC |
| 私有 modeling-server | 特征求值/多目标缓存/写回 | `FeatureOutputCache` 单输出、`writeBodyFromCache` 1 incoming/1 BRep、multi-target cache 特例 | 仓外私有 | 扩展：端口缓存/写回/多输出 |
| 私有 modeling-server | Split/Mirror/Pattern/Boolean 实现 | `splitPart` 单侧、`mirror` 无 new-body、`pattern` 并体、`booleanBodies` 多 target 特例 | 仓外私有 | 扩展：Split 双侧/Mirror new-body |
| luban-cad/apps/web | 树/body/parts/对话框 | `FeatureTree`、`TreeRow`、`SplitPartDialog`、Mirror 对话框、body 列表 | `apps/web/src/modules/part-studio/` | 扩展：多输出投影/选择 |
| luban-cad/packages/viewer | body/选择显示 | body/选择投影 | `packages/viewer/` | 复用显示；不持有 port 事实 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用 |
| itwinjs-core | BIS/事务/关系 | `ElementDrivesElement`、`BriefcaseTxns` | `itwinjs-core/` | 复用存储/事务；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用；不新增 native |
| EDE | 关系存储/通知 | EDE | `itwinjs-core` | 仅存储/通知；不执行 |
| FreeCAD | 工具形状/多 body 交互参考 | `AddSubShape`、`Tip`、`makeElementTransform`、split/mirror（单侧/无 new-body） | `D:\Github\FreeCAD` | **仅实现参考**；缺口不是规范 |
| Onshape live | 1:1 规范 | live/DOM/截图/行为 trace/质量属性 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| 端口 schema | `FeatureDefinition.outputSpecs`/`FeatureOutputPort` | 高 | **复用 + 扩展** | 已有 portId/kind/cardinality/role；不造第二套 | MIT/自研 |
| 输入绑定/output refs | `HistoryRow.inputs/outputs`、`OutputRef`、revision pin | 高 | **复用** | 已有 producer→consumer/单生产者/revision pin 语义 | MIT/自研 |
| legacy `main` | ADR-G2-02；现有单输出 | 中 | **合成** | 旧特征无 ports；读时 main，不批量改写 | MIT/自研 |
| 21 类型 output 声明 | GSP-P0 SPI | 中-高 | **复用 + 扩展** | 21 类型已有 main 单输出；多输出按族增量 | MIT/自研 |
| Split 双侧 | 现有 splitPart 单侧；内核 split | 中 | **扩展** | 需要第二个 body port/写回/下游消费；Onshape live 规格 | MIT/自研 |
| Mirror new-body | 现有 mirror 无 new-body；内核 transform/copy | 中 | **扩展** | 需要新 body port + keep/copy/merge scope；Onshape live 规格 | MIT/自研 |
| Pattern/Boolean/Composite 多输出 | 现有 pattern 并体/boolean keep-tools 特例 | 低-中 | **后续 S2-07/08** | 本 AIRR 不一次性全端口化；避免范围失控 | MIT/自研 |
| 端口缓存/写回 | 私有 `FeatureOutputCache`/multi-target 特例 | 中 | **扩展** | 需要 per-port cache/写回，禁止 1 incoming/1 BRep 假设 | 私有/自研 |
| 树/body 投影 | 现有 FeatureTree/body 列表 | 高 | **扩展** | 多输出行/选择/可见性；不新增选择权威 | MIT |
| 工具形状 | FreeCAD AddSubShape | 中 | **参考** | “本次操作材料”可作实现参考；Onshape body/parts 语义为准 | LGPL/需 Legal（不复制） |
| EDE | 关系存储/通知 | 中 | **仅存储/通知** | D-02 A；执行权威仍是 ordered evaluator | MIT |

**端口语义要点**：

- `portId` 由 feature 定义拥有；每端口一个生产者；下游绑定 `{featureId, portId,
  revision}`；缺失/错 kind/错 revision fail-closed；不得回退“最新 revision”或
  “唯一 body 源”。
- 旧单输出：读时合成 legacy `main`（body:one）；不批量改写；新写入必须显式 port。
- 多输出 body/part 身份：`OutputRef`/`BodyId`/`PartId` 持久；不得用 body 数组下标/
  ECInstanceId 当应用身份；new-body 需要稳定 BodyId。
- 缓存/写回按 port；不得把“单 target 缓存/1 BRep entry”的旧假设带入多输出。
- suppression/rollback/fault：非 active 端口不得暴露 valid output；last-healthy
  不可消费；源边必须显式（pattern/mirror/split 不得隐藏 cache 读）。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | additive ports/inputs/outputs/OutputRef 投影；`interfaceVersion` bump（1.89.0 → 1.90.0，CCB 决定） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | 多输出树/body/parts/选择/可见性；split/mirror 对话框多输出状态 | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | body/端口显示；不持有 port 事实 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 私有回归 | 不涉及 |
| modeling-server | ports schema/cache/writeback；split 双侧/mirror new-body 求值 | 持久 body/port 关系/字段；schema ADR | 无 native | StandaloneDb + 契约 + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：旧客户端忽略新增字段；旧单输出合成 `main`；旧多目标特例读时映射；
  新写入要求新 backend；不批量改写。
- **发布**：本 AIRR 不发布；多输出启用需 CCB/release owner + 真栈/live。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params` 是设计事实；ports/OutputRef/body/part 是
  持久身份/投影；几何/cache 是派生；树/body 列表是 projection。
- **schema/迁移**：新增 port/input/output/body 关系或字段；旧单输出合成 `main`；
  旧多目标特例只读映射；未知版本 fail-closed；不批量改写；旧 fixture。
- **事务边界**：一次 Split/Mirror 与所有输出 body/port 在同一 EditTxn；失败零变更；
  preview 零写；undo 恢复所有输出；push/pull 不产生陈旧端口。
- **缓存/失效**：per-port cache key（paramsHash/paramsVersion/revision/kernel/
  solver/config）；source edit/pull/native undo 失效；禁止隐藏 cache 读。
- **权限/租约/审计**：沿用写租约/ACL/限流；真实用户归因进入 changeset/OpLog/
  audit；日志不含几何/私有路径/native 证据。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- 端口解析 O(ports)；缓存按 port；多输出不做全量 rebuild；树/body 投影不触发
  求值/写。
- 200/1000 特征、单/多 body 的端口解析/缓存/写回基线；数值/机器/fixture 待
  Owner 批准；本 AIRR 不写数字。
- 渲染：多输出 body 仍由 iTwin 显示；viewer 不持有 port 事实；无视觉基线变更。

---

## 7. 测试证据

- **单元/契约**：port schema/单生产者/输入绑定/revision pin/错 kind/缺失 port/
  legacy main；OutputRef/BodyId/PartId；非 active 源消费 fail-closed。
- **StandaloneDb**：Split 双侧两 body/两 ports；Mirror new-body 源+新 body；
  下游分别消费；编辑/删除/抑制/undo/冷开；旧单输出 `main` fixture。
- **真栈 e2e**：split 双端口下游消费；mirror new-body 下游消费；push+整开重读；
  worker/native；零写负例；多输出选择/可见性。
- **Onshape live 1:1**：split 双侧/keep tools/trim、mirror new-body/merge scope、
  pattern 实例/多 body、boolean keep tools、body/parts/树 UI；E3。
- **失败注入**：缺 port/错 kind/错 revision、跨 scope、隐藏源读、非 active 消费、
  cache 陈旧、multi-target 旧特例；零写/fail-closed。
- **known-red/残余**：split 单侧、mirror 无 new-body、pattern 并体、boolean
  keep-tools 不可消费；config/typed tabs 未完成。

---

## 8. 回滚与发布

- **回滚方式**：ports/多输出 flags 恢复 off；旧单输出/旧多目标特例保留；不删数据。
- **数据迁移回滚**：迁移前 backup/manifest；legacy `main` 只读；不批量改写；无
  schema downgrade；失败 fail-closed。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest 可查；
  私有 native 证据不入公共仓。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；产品启用需 CCB/release owner + 真栈 + live 证据。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**待采集/复核**（见 §1.3；未 accepted 前不得标 `F`）
- P0 例外：**无新增**
- ADR：**需要**（ports/body identity/schema/RPC；ADR-MAP-01/08 语义已批准）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. ports/body/part 的持久化形态：BIS 关系/属性 vs params 派生投影。
2. Split 双侧的体身份/方向/keep tools/trim boundary 的 Onshape 1:1 规格。
3. Mirror new-body 的 keep/copy/merge scope 与源端口关系。
4. Pattern/Boolean/Composite 多输出的端口化顺序与是否纳入 P1-A。
5. per-port cache key/revision/失效；与 D20/native undo 的边界。
6. RPC bump 1.89.0 → 1.90.0 与 shared freeze/bundle/配对发布。
7. 树/body/parts 投影的 UI 表达与选择/可见性/删除/抑制语义。
8. Onshape live 证据不可采集时的 `blocked-evidence` 替代。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称 Split 双侧/Mirror new-body/Pattern/Boolean 多输出已完成；仅请求垂直切片。
- 不宣称 FreeCAD 的 split 单侧/mirror 无 new-body/pattern 并体是规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。

---

## 11. 2026-12-10 增补：内部多输出端口 schema 切片（Draft）

> 本节不是 AIRR 批准、不是实现授权、不是 S2-02 完成。AIRR 状态仍为
> **Draft / Pending**，§9 签字仍空白，**D-R5 仍未决**。

- 工作树内新增 internal shared 模块
  `luban-cad/packages/shared/src/modeling/history-ports.ts`（及测试），**不导出**
  到 `src/modeling/index.ts`，不在 modeling freeze 表面内，不改 RPC/
  `interfaceVersion`、不改 backend/web/viewer。
- **仅实现通用 schema 部分**：多输出行显式 ports（不隐式合成）；单输出行
  必须唯一 `main`；多输出行至多一个 `main`（允许零个，因 D-R5 未决）；其余
  必须 `additional`；`portId` 语法/保留字（`main` 仅 main role、非空、长度
  上限、禁止空白/控制字符、禁止裸数字下标）；`row.outputs` 确定性顺序；
  全树单生产者沿用 S2-01。
- **未实现**：Split 双侧 / Mirror new-body 的具体输出语义（D-R5 未决）、
  多输出求值/执行器/per-port 写回、BIS/iModel 持久化与迁移、insert/delete/
  reorder/rollback（S2-03）、suppression/fault（S2-04）、preview/commit plan
  （S2-05）、undo 组（S2-06）、RPC/UI/能力翻转。§1.2 的 P3/P4 垂直切片与 W0
  证据均未做。
- 证据：`docs/architecture/S2-02-PORTS-MULTIOUTPUT-SCHEMA-EVIDENCE-2026-12-10.md`。
- Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release。
