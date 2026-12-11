# AIRR — P1-A 有序历史树 Schema 与 Ports 投影（S2-01）

- 标题：P1-A 有序历史树 schema / ports 投影 / legacy `main` 合成（S2-01）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：P1-A / S2-01；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`FT-01`、`FT-02`、`FT-03`、`FT-04`、`FT-05`、`FT-07`、`FT-12`、
  `F-14-01`、`F-5-01/02`（`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（schema/RPC/持久化）**。ADR-MAP-01（四平面）、ADR-MAP-08
  （有序历史，Owner 2026-12-05 批准）、ADR-MAP-09（命令/undo）、ADR-G2-02/04/05
  已冻结方向；本 AIRR 只评审 **S2-01 的 schema/投影就绪性**。新增
  `historyPosition/treeIndex/rowKind/ports` 持久字段或 RPC 字段需实现级 ADR/
  schema 附录与私有仓评审。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的树/端口验收必须包含 Onshape live 证据；
> FreeCAD 的 BaseFeature/Tip/Group 交互只作实现参考，不作规范。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

P1-A 的特征树/UI 与多输出必须建立在**持久、类型化、有序**的历史契约上；当前产品面：

- `FeatureTreeEntry {id, featureType, orderKey, suppressed, status, params, name?}`
  是扁平列表，无 ports/inputs/outputs/historyPosition/treeIndex/diagnostics；
- 插入永远 append；删除 tail-only；reorder RPC 存在但 UI 无入口、纯链非恒等排列
  被依赖守卫拒绝；rollback 只是装饰条；
- 变量是独立表，不是 history row；folder/composite/derived/mate connector 无
  typed row；
- `FeatureDrives` 是隐藏依赖边；pattern/mirror 直接读源缓存，无显式源边/scope；
- shared 已有 `history-contract.ts`（HistoryRow 9 类行/5 态/ports/rollback/fault）
  与 `feature-executor.ts` 参考模型，但文件头明确 **reference model only；
  任何生产写路径不得依赖**。

**目标**：把 `HistoryRow`/ports/legacy `main` 从参考契约推进为 **S2-01 的产品
schema 与投影**：树 DTO 带 `rowId/historyPosition/treeIndex/rowKind/status/
inputs/outputs`；每个 feature-owned port 单生产者；旧单输出特征合成 legacy `main`；
旧 `orderKey` 只在唯一全序时映射；不新增第二执行权威/第二树。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| H1 | 树读取返回 typed history rows：`rowId`（不透明、非行号）、`historyPosition`（唯一语义）、`treeIndex`（显示投影）、`rowKind/status/inputs/outputs` | E0/E1/E2 |
| H2 | 每个 feature 声明 ports；下游引用 `{featureId, portId, revision}`；单生产者；缺失/错 kind/错 revision fail-closed | E0/E1/E2 |
| H3 | legacy 单输出特征合成 `main` port；旧客户端/旧数据仍可读；不批量改写 | E0/E1/E2 |
| H4 | 旧 `orderKey` 只在形成唯一全序时映射到 `historyPosition`；否则显式 `legacy-unresolved` + 重排/重选，不静默 | E0/E1/E2 |
| H5 | 树 DTO 不把显示顺序/数组下标/`FeatureTreeEntry.id` 当身份；`treeIndex` 与 `historyPosition` 分离 | E0/E1/E2 |
| H6 | `HistoryRow` 9 类 row（feature/sketch/plane/variable/queryVariable/compositePart/derived/mateConnector/directEdit）在 schema 中有定义；S2-01 先实现 feature/sketch/plane/variable，其余显式 unsupported/后续 | E0/E1 |
| H7 | ports/inputs/outputs/rollback/fault/pending 字段与 shared contract 一致；不在 RPC 层另造第二套字段 | E0/E1/E2 |
| H8 | 树/端口/回滚/插入/删除/重排的 Onshape live 1:1 证据（或 `blocked-evidence`） | E3 |
| H9 | 200/1000 特征树读取/端口解析有基线；读路径不触发 rebuild/写 | E6（数值待批） |

**S2-01 边界**：本 AIRR 覆盖 **schema/DTO/legacy main/read projection**；实际的
insert/delete/reorder/rollback 执行、multi-output、suppression/fault、preview、
undo 组由 S2-02..S2-06 的 AIRR 实现。S2-01 必须提供可验证的 schema 与一个最小
垂直切片（read + legacy main + ports round-trip），不宣称完整历史编辑完成。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，以下 Onshape live 行为必须已采集/复核（或 `blocked-evidence`）：

| 主题 | 需要采集的 live 行为 |
|---|---|
| 树行种类/顺序 | 特征/草图/平面/变量/派生/复合/连接器等行的类型、图标、名称、顺序、分组 |
| 插入/删除/重排 | 树内 insert 的落点、delete 的依赖守卫/级联、拖拽/菜单重排的可用条件与提示 |
| 回滚/Final | 回滚条位置/拖动、Final 预览、编辑特征回滚到创建状态、暂停重建 |
| 抑制 | 抑制/取消/级联抑制的树状态、显示、下游结果、undo |
| 依赖/端口 | “显示依赖项”、多输出/多 body、merge scope、keep tools 的 UI 与结果 |
| 变量/派生/复合 | 变量行、Variable Studio、Derived/Composite/Query 行的行为 |
| undo/持久化 | 一组树操作=一次 undo；push/冷开/重开后树/端口一致 |

> FreeCAD 的 Body `Group` 顺序、`Tip`、`claimChildren`、`treeRank` 只作**实现参考**；
> 不得用 FreeCAD 的 GeoId/Group 语义/UI 默认替代 Onshape。`orderKey` 不是
> Onshape 的 historyPosition；不得把显示顺序当执行顺序。

### 1.4 非目标

- 不实现完整 ordered evaluator/ports 执行（S2-02..S2-06）；不做 multi-output
  垂直切片（S2-07）在本 AIRR 内完成。
- 不新增 FeatureType/草图实体/全量 UI；S2-01 只做 schema/投影。
- 不把 EDE 当执行器（D-02 A）；EDE 仅存储/通知适配器。
- 不把 `feature-executor.ts` 参考模型直接产品化；产品实现仍须私有 backend +
  AIRR/ADR。
- 不批量改写旧文档；不做 schema downgrade；不宣称 config/typed tabs 完成。
- 不宣称 P1-A/Phase 1/Gate/Stage 完成；不 commit/push/release。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | history/ports 契约 | `HistoryRow` 9 类行/5 态、`HistoryRowInputRef/OutputRef`、ports、rollback/fault/pending、`validateHistoryRows`；`FeatureDefinition.outputSpecs`；`FeatureTreeEntry` 1.89.0 | `packages/shared/src/modeling/history-contract.ts`、`feature.ts`、`rpc/LubanFeatureRpcInterface.ts` | 复用语义；扩展 RPC 投影（additive） |
| 私有 modeling-server | FeatureService/FeatureDrives/树读取 | `FeatureService`、`FeatureDrives`、`FeatureTreeEntry`、`preEvaluateDirty`/`orderKey` | 仓外私有 | 扩展：historyPosition/treeIndex/ports/legacy main |
| 私有 modeling-server | EDE 存储/通知 | `FeatureDrives`、EDE 关系 | 仓外私有 | 仅存储/通知（D-02 A）；不作执行器 |
| luban-cad/apps/web | 树/选择/端口消费 | `FeatureTree.tsx`、`useFeatureTree`、`useFeatureSystem`、`TreeRow`、`TreeFilter` | `apps/web/src/modules/part-studio/` | 扩展：typed rows/ports/history 投影；不新增选择权威 |
| luban-cad/packages/viewer | 选择/显示投影 | 装饰件/选择投影 | `packages/viewer/` | 复用显示；不持有 history 事实 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用（本 AIRR 不改工具） |
| itwinjs-core | BIS/EC/事务/关系 | `ElementMultiAspect`、`ElementDrivesElement`、`BriefcaseTxns` | `itwinjs-core/` | 复用存储/事务；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用 |
| EDE | 关系存储/通知 | EDE 元素/关系 | `itwinjs-core` | 仅存储/通知；不执行、不决定 dirty/undo |
| FreeCAD | 树交互参考 | Body Group、Tip、claimChildren、treeRank、Suppressed | `D:\Github\FreeCAD` | **仅实现/交互参考**；不引入 GeoId/Group 语义 |
| Onshape live | 1:1 规范 | live/DOM/截图/行为 trace | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| HistoryRow/状态/端口 schema | shared `history-contract.ts` | 高（契约） | **复用语义 + 产品投影** | 已有 9 类行/5 态/inputs/outputs/rollback/fault/pending/validator；不造第二套 | MIT/自研 |
| FeatureDefinition/ports | `feature.ts` `outputSpecs`、GSP-P0 21-feature SPI | 中-高 | **复用 + 扩展** | 21 类型已登记；legacy 单输出合成 `main` | MIT/自研 |
| FeatureTreeEntry 投影 | 现有 `FeatureTreeEntry` | 高（旧字段） | **扩展 additive** | 保留旧字段兼容；新增 rowId/historyPosition/treeIndex/rowKind/ports/status | MIT/自研 |
| historyPosition/treeIndex | ADR-MAP-08；`history-contract` reorder helper | 高（语义） | **新建持久投影** | historyPosition 语义唯一；treeIndex 是显示投影；不得混用 | MIT/自研 |
| 旧 orderKey → historyPosition | ADR-MAP-08 §迁移 | 中 | **显式迁移** | 仅唯一全序时映射；否则 legacy-unresolved + 重排/重选 | MIT/自研 |
| legacy `main` port | ADR-G2-02；现有单输出 | 中 | **合成** | 旧特征无 ports；读时合成 `main`，不批量改写 | MIT/自研 |
| 树读取/显示 | 现有 `FeatureTree.tsx`/`useFeatureTree` | 高（旧 UI） | **扩展** | 保持选择/过滤/双击；新增 typed rows/ports/失效态 | MIT |
| 变量/派生/复合行 | 现变量表；reference `HistoryRow` 行种类 | 中 | **S2-01 定义 schema，产品行后续** | 先 feature/sketch/plane/variable；其余显式 unsupported/后续 | MIT |
| EDE 依赖/通知 | `ElementDrivesElement`/EDE | 中 | **仅存储/通知** | D-02 A；执行权威仍是 ordered evaluator | MIT |
| 参考执行器 | `feature-executor.ts` | 高（参考） | **仅参考** | 文件头禁止生产依赖；产品实现须私有 backend + AIRR | MIT（工具） |
| FreeCAD 树交互 | Body Group/Tip/claimChildren/treeRank | 中（参考） | **仅参考** | 借 Tip/插入/删除/重排/抑制模式；不借 GeoId/Group 身份/UI | LGPL/需 Legal（不复制代码） |

**Schema 要点**：

- `rowId` 不透明、文档作用域、非行号/数组下标/`FeatureTreeEntry.id`/ECInstanceId。
- `historyPosition` 唯一语义；`treeIndex` 显示投影；reorder 只改 historyPosition，
  `rowId`/`featureInstanceId`/outputs 不变；显示排序不得改变求值。
- 输入边 producer→consumer；每端口单生产者；consumer 绑定具体 port/revision；
  非 active 源不得被 active consumer 消费；last-healthy 不可作为 current。
- 5 态优先级 `rollback-clipped > suppressed > faulted > pending > active`；
  内层状态保留；非 active 行不得暴露 valid output。
- 9 类 rowKind；S2-01 首切片 feature/sketch/plane/variable；其余显式 unsupported/
  后续，不静默丢弃。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | additive `FeatureTreeEntry`/history DTO/ports 投影；`interfaceVersion` bump（1.89.0 → 建议 1.90.0，CCB 决定） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | 树读取 typed rows/ports；显示 historyPosition/treeIndex 分离；失效态 | 无 | 无 | 单测 + 真栈 | 同批 |
| viewer | 无身份/历史事实；仅显示投影 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 私有回归 | 不涉及 |
| modeling-server | tree schema/read projection/ports/legacy main/migration | 新持久投影或 params 派生；schema ADR | 无 native | StandaloneDb + 契约 + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  单独更新冻结清单。
- **兼容**：旧客户端忽略新增字段；旧特征合成 `main`；旧 orderKey 显式映射；
  旧文档不批量改写；新写入要求新 backend。
- **发布**：本 AIRR 不发布；S2-01 先默认 off/read projection，产品启用需 CCB。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params` 是设计事实；`HistoryRow`/ports 是持久投影/
  身份；几何/cache 是派生；树显示是 projection。
- **schema/迁移**：新增 historyPosition/treeIndex/rowKind/ports 字段/关系；旧
  `orderKey` 只在唯一全序时迁移；无法唯一映射 → `legacy-unresolved` + 重排/重选；
  旧单输出 → legacy `main`；未知版本 fail-closed；不批量改写旧文档。
- **事务边界**：树 schema 读取不写；迁移/插入/删除/重排/rollback 均在标准
  BriefcaseTxns/FeatureOp 事务；preview 零写；失败零变更。
- **Undo/redo**：S2-01 只提供字段；insert/delete/reorder/rollback 的 undo 粒度由
  S2-06 实现；不得在本 AIRR 引入第二 undo 语义。
- **权限/租约/审计**：沿用写租约/ACL/限流；真实用户归因进入 changeset/OpLog/
  audit；日志不含几何/私有路径/native 证据。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- 树读取 O(rows+ports)；端口解析 O(refs)；不触发 rebuild/写；显示投影与执行分离。
- 200/1000 特征树读取/解析基线；数值/机器/fixture 待 Owner 批准；本 AIRR 不写数字。
- 渲染不变：树是 UI；viewer 不持有 history/ports 事实；无视觉基线变更。

---

## 7. 测试证据

- **单元/契约**：`HistoryRow` 校验/9 类行/5 态/端口单生产者/输入边/rollback/
  fault/pending；legacy `main` 合成；orderKey→historyPosition 唯一/歧义；
  rowId 非位置；treeIndex 显示投影。
- **StandaloneDb**：spec/sketch/plane/variable 行的读投影；旧单输出 feature →
  `main`；旧 `orderKey` fixture；未知/歧义 fail-closed；不写读路径。
- **RPC/真栈**：`getFeatureTree` additive fields；旧客户端兼容；新旧混合文档；
  push+冷开；端口 round-trip；零写负例。
- **Onshape live 1:1**：树行类型/顺序/图标/名称、插入/删除/重排/回滚/Final/
  抑制/依赖/变量派生行的 UI 与行为；作为 E3，FreeCAD 不计入。
- **失败注入**：重复 rowId/historyPosition、缺失 port、错 kind/revision、非 active
  源消费、循环/前向边、legacy 歧义；零写/fail-closed。
- **known-red/残余**：当前 append/tail-only/rollback 装饰；pattern/mirror 隐藏
  源边；变量独立表；config/typed tabs 未完成。

---

## 8. 回滚与发布

- **回滚方式**：schema/read projection flags 恢复 off；旧 `FeatureTreeEntry`/
  orderKey 路径保留；不删旧数据。
- **数据迁移回滚**：迁移前 backup/manifest；legacy `main` 只读合成；不批量改写；
  失败 fail-closed；无 schema downgrade。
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
- ADR：**需要**（schema/RPC/迁移；ADR-MAP-08 语义已批准）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. 持久化形态：historyPosition/treeIndex/ports 是 BIS 关系/属性，还是 params
   派生投影？需要 schema ADR。
2. RPC bump 时点：1.89.0 → 1.90.0 与 shared freeze/bundle/配对发布。
3. legacy `main` 合成规则：旧单输出/多目标特例/body 级多源的边界。
4. `orderKey` 迁移：唯一全序的判定与歧义处理；是否保留只读 legacy 字段。
5. typed rows 首切片：feature/sketch/plane/variable 之外的 rowKind 何时接。
6. treeIndex 持久化：GUI 持久还是文档持久？与 Onshape 1:1 的树顺序关系。
7. config/typed tabs 依赖：配置上下文未完成前，historyPosition/config 交互边界。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称完整 ordered evaluator/多输出/历史编辑完成；S2-01 仅 schema/投影。
- 不宣称 Onshape 树 1:1 已达成；FreeCAD 仅实现参考。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。

---

## 11. 实施状态（2026-12-09，shared schema-only 切片）

> 状态：AIRR 仍为 **Draft / Pending Owner**。本节只记录 shared 内部
> schema/投影切片的实现边界，不是 AIRR 批准、不是产品启用、不是
> Gate/Stage/release 证据。

- **已实现**（internal / default-off / 未接线）：
  `luban-cad/packages/shared/src/modeling/history-schema.ts`（+ 同目录测试）：
  S2-01 row-kind 子集（feature/sketch/plane/variable；其余 5 类显式 deferred）、
  `treeIndex` 显示投影与 `historyPosition` 语义分离、feature-owned ports
  `{featureId,portId,revision}` + kind/cardinality/role + 单生产者、legacy
  `main` 合成、legacy `FeatureTreeEntry`/`orderKey` 唯一全序投影与
  `legacy-unresolved`。
- **未实现**（仍在 S2-02..S2-06 / 私有仓 / web）：
  ports/多输出执行与下游 port pin（S2-02）、任意 insert/delete/reorder/
  rollback/Final/paused（S2-03）、抑制级联/fault/last-healthy 持久化
  （S2-04）、preview=commit plan/digest（S2-05）、操作组/undo/opId/
  idempotency（S2-06）；BIS 持久化、StandaloneDb/真栈、web 树消费、RPC 字段、
  产品启用均未做。
- **契约/冻结影响：无**。未新增 RPC 字段/方法、未 bump `interfaceVersion`；
  新模块不进入 `src/modeling/index.ts` 导出图，`modeling-contract-freeze.json`、
  `contract-freeze.json`、`rpc-validator-freeze.json` 均未变（校验通过）。
- **证据等级**：本切片仅 E0/E1 纯 shared 单元/契约测试；无 StandaloneDb、
  真栈 e2e、Onshape live 1:1 证据；不宣称 H1–H9 完成，也不宣称 Onshape 1:1/
  完整历史编辑/多输出/P1-A/Phase 1/Gate/Stage/release。
- **Gate 不变**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
  Stage 1 未启动、无 release。
