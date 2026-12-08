# ADR-MAP-08：有序历史、历史编辑与直接编辑（Owner 批准于 2026-12-05）

> 状态：**Owner approved（chenjinxian，2026-12-05）；ARB 为 owner-acting
> （非独立意见）；不是商业 Gate、不是实现授权。**
> 契约成熟度：**Draft**；验收状态：**not-run**。
> 日期：2026-12-05
> 关联：`MODELING-ARCHITECTURE-PROGRAM-2026-12.md`（MAP v2.1，WP-08、
> MAP-I4/I13/I19/I21，AT-04/05/18）、ADR-MAP-01/02/03/04、ADR-G2-05、
> `ONSHAPE-PART-STUDIO-INTERFACE-SPEC.md` §2.5.7–2.5.9、§3.10.1/3.10.2、
> §3.10 Derived 条目。
> 影响面：shared history/tree/direct-edit DTO、GeometryService ordered evaluator、
> feature-owned ports、BIS/EDE 存储、pattern/mirror/Derived、变量可见性、
> Feature list UI、command/undo/fault/cache、旧文档迁移。
> 本 ADR 只使用公开、脱敏事实；不包含私有源码、密钥、native 构建证据或客户数据。

---

## 1. 背景与当前事实

1. Onshape 的用户模型是**可编辑的有序 Feature list**，不是任意拓扑图：rollback
   表示历史前缀，编辑回到特征创建边界，`Final` 查看全链结果，抑制/恢复、
   重排和更新都属于历史操作；预览 slider 不改数据。
2. 当前扁平 `orderKey`、tail-only 和装饰性 rollback 不能表达中间插入、真实回滚、
   变量位置、直接编辑重放和 fault/repair。legacy/plan-gated/EDE 多路径并存，
   也不能形成第二套执行、dirtiness 或 undo 权威。
3. ADR-G2-05（Proposed，非“已选定”）提出 feature-owned port elements + port EDE
   的持久图表达；本 ADR 采用并 supersede 其 §2.2 作为本契约草案的存储模型，
   ADR-MAP-01/02 已把求值权威收敛到 GeometryService，MS 保留 briefcase、租约、
   写回和文档锚点解析。本 ADR 不改变这两个决定。
4. `FeatureInstanceId`、`OutputRef` 与 lineage 是持久身份；`historyPosition`、
   `instanceIndex`、显示行号都不是身份。变量和查询变量按历史位置影响下游可见性。
5. Feature pattern/mirror 的 **Reapply features** 是逐实例重放所选特征及引用，
   不是把 seed body 平铺复制；Derived 需要跨上下文 merge 与身份跟踪。

## 2. 决策

### 2.1 用户可见有序历史是唯一执行顺序

- 每个 Part Studio workspace 维护全序 `HistoryRow[]`；每行有稳定 `rowId`、
  `historyPosition`、类型化 definition/instance、输入输出和状态。
- `historyPosition` 在同一 workspace、同一历史 revision 内**唯一且有语义**；
  重排可改变它，但不得改变 `FeatureId`、`FeatureInstanceId`、OutputRef 或其他
  持久身份。不得用位置、创建序号或显示行号派生身份。
- 新行默认插在 rollback cursor 表示的历史边界；无回滚时追加。cursor 是边界，
  不是行号；插入后其后续行仍在历史中，只是按 cursor 规则裁剪或重算。
- 底层依赖 DAG 只用于：依赖合法性/cycle 检查、dirty closure、失效传播和显示。
  **禁止用任意拓扑排序替代 feature-list order。** 基线执行按 historyPosition
  逐行进行；任何并行/缓存优化不得改变顺序可观察语义。
- 依赖方向为 producer/source → consumer/target。source 位于 target 之后的
  forward edge、self edge、cycle 均由应用层 validator 拒绝；不得依赖 EDE
  或 kernel 偶然发现。pattern/mirror feature-set 同样按原 feature-list order 应用。
- 单棵树 + config overlay；不得为每个 config 复制历史树。overlay 不改变
  historyPosition 的唯一性，config 仍进入引用解析、dirty closure 与完整求值键。

### 2.2 历史编辑、rollback、Final 与更新

| 操作 | 契约语义 |
|---|---|
| insert | 在 cursor/指定位置插入；先构造依赖并拒绝 forward/self edge；只重算受影响闭包 |
| delete | 删除行及其 owned ports；显式级联清理 overlay/edges；消费者按显式策略同组删除或进入 missing-ref fault，禁止静默改指 |
| reorder | 只在目标位置仍满足全部依赖时提交；否则零写并返回结构化冲突；不得自动拓扑重排其他行 |
| edit | 打开该行创建边界：后续历史不参与默认编辑上下文，前行按当时位置可见；以持久 params/refs 为 draft 基线重新求值 |
| rollback | cursor 之前的 active prefix 参与求值；其余行标 `rollback-clipped`，不删除、不改 params，其输出不可作为 current 输出消费 |
| Final | 以当前已持久定义只读预览全链最终结果；不移动 cursor、不提交 draft、不改持久 params/refs/order |
| suppress/resume | 改变行的有效抑制状态并驱动依赖级联与 dirty closure；resume 不覆盖仍存在的用户抑制或 fault |
| update | 在同一位置显式重解析 refs 并重算 dirty closure；不是新建特征，不得读取隐藏 cache 或隐式改指 |

- 编辑中的 Preview 与 commit 共用 validate→plan；cancel 丢弃 draft，不产生持久
  mutation/OpLog。一次 accept 是一个 application operation group；对话框内部动作
  不分别成为用户 undo 单元。
- **Paused regeneration** 是独立求值模式：接受的历史编辑标记 `pending` 并记录
  dirty set，不假装几何已更新；恢复时按有序历史与 dirty closure 求值。暂停期间
  不得把 stale/pending 输出提供给 BOM、导出、装配或 AI。
- 命令校验/写回失败必须零部分修改；已接受命令的后续再生失败可持久化 fault、
  diagnostics 与 last-healthy 指针，但不得留下无标记部分几何或伪报 `ok:true`。

### 2.3 状态机、抑制级联与故障修复

用户可见有效状态为：

```text
active → pending → active                 （有效重算并写回）
active/pending → faulted                  （引用/求值/写回健康检查失败）
active/pending/faulted ↔ suppressed       （user 或 cascade；保留原因）
任意非删除行 → rollback-clipped → 原有效状态（cursor 包含该行后恢复）
pending → suppressed / rollback-clipped    （暂停中的编辑也可被抑制或裁剪）
```

- 若多个原因并存，显示优先级为 `rollback-clipped` > `suppressed` > `faulted` >
  `pending` > `active`，同时持久化 cause/diagnostics，恢复外层状态后不得丢失内层
  fault 或用户抑制。`pending` 绝不等于 valid。
- 用户抑制使自身输出退出 current body-set；强制依赖这些输出的消费者标
  `suppressed(cause=cascade)`。可选输入只有在重新校验确实不需要该输出时才可
  保持 active，禁止静默默认值。恢复级联抑制后按依赖重算。
- fault 记录包含结构化错误、失败 revision、`lastHealthyOutputRevision?` 与
  release blocker。last-healthy 仅可作为**明确标记 faulted/stale 的显示投影**；
   immutable artifact 本体不被改写，current validity 由 fault 记录阻断。
- faulted/rollback-clipped/suppressed/pending 输出均不得被下游作为 valid revision
  消费；修复只能经显式 edit/repair/replay 后重新得到 active，不能靠 UI 忽略。

### 2.4 Feature list 行类型与显示投影

| 行类型 | 有序历史语义 |
|---|---|
| 普通参数化 feature / sketch / plane | 与普通定义、QuerySpec、typed ports 一起求值；sketch/plane 的位置限制下游引用 |
| variable | Part Studio/Variable Studio pin/measured/CSV 变量是历史行；仅按其位置对下游可见，修改驱动 dirty closure |
| query variable | 命名 QuerySpec 是历史行；下游绑定名称与位置，不绑定一次展开的静态实体集 |
| composite part | 独立 PartId/BodySet 与端口，不是显示分组 |
| Derived | 显式跨上下文输入、merge map 与版本/config pin，不是隐式外部 cache 读 |
| mate connector | 一等 typed output，保留 OutputRef + owner/attachTo query lineage |
| direct edit | 与普通特征同序、可抑制、可回滚、可重放的 direct feature record |

- 前行不得解析后行变量/查询变量；reorder 造成 forward reference 时必须拒绝，
  或在同一显式编辑组内完成合法修复。不得把变量全局提升来掩盖顺序错误。
- `displayOrder`、树分组、展开/折叠、过滤和缩进是 projection，与 historyPosition
  分离。纯显示排序不得改变求值；用户执行“历史重排”则必须改变 historyPosition
  并过依赖校验。身份锚点永远使用稳定 ID，不使用显示行号。

### 2.5 Feature pattern/mirror 的 Reapply features

- 选择 Feature scope + `reapplyFeatures:true` 时，必须确定所选 feature-set 的
  引用闭包，按其在原 feature list 中的顺序，为每个实例生成 OpPlan 并重放；
  不得用 seed body 的平移/镜像复制冒充该语义。
- **引用重映射是硬要求**：子图内部引用映射到同实例的对应输出；子图外部引用按
  显式 QuerySpec、变换与 reapply 策略重新解析。内部/外部、保留/变换/重绑规则
  必须可序列化、可诊断；0/1/>1 或 unsupported 均 fail-closed。
- 每个生成实例在创建时分配并持久 `FeatureInstanceId`，记录
  `FeatureInstancePath`、origin feature/op、source→instance ref map 与 lineage。
  `instanceIndex`、creation ordinal、skip 顺序只是元数据；重排、数量变化、skip、
  配置变化、cold-open/undo 不得按 index 转移身份。skip 不是删除并复用 ID。
- 下游引用通过持久 instance path + OutputRef 指向具体实例输出；实例属性继承/
  覆盖也经该路径寻址。不得把多个实例合并后丢失 body/part/entity provenance。
- Mirror 的外部引用按实例重新生成；sketch seed 对原点/默认平面的尺寸与约束默认
  不重应用，除非定义明确改变该策略。不得用最近几何或显示顺序猜测重绑定。

### 2.6 Derived 与跨上下文重放

- Derived 是显式历史行，输入携带 `DocumentRef/WorkspaceRef/VersionRef/
  ConfigContext`，pin 精确 revision，禁止 head fallback；源更新须经显式 update。
- 执行使用 `opMergeContexts` 合并输入上下文，并用 `trackThroughMerge` 维护
  source→target output/body/topology/feature-instance 映射与 provenance。
- copy/fork/import 按身份规则重生成平台 ID；undo/in-place restore 恢复原 ID。
  映射缺失、歧义或跨 revision 不一致时 fail-closed，不得退化为 body flat copy。

### 2.7 直接编辑是同历史的 direct feature record

- `Move Face`、`Delete Face`、`Replace Face`、`Modify Fillet`、`Offset Face`、
  `Flip` 统一为版本化 direct-edit 定义，accepted edit 产生持久记录，至少含：
  `featureId/interfaceId/version/editKind/historyPosition/params/QuerySpec/
  resolved refs/config/suppressed/status/provenance`。
- 这些记录与普通特征共享 ordered evaluator、ports、refs、suppression、rollback、
  dirty closure、replay、fault/repair、journal/undo/audit。重放必须绑定持久引用；
  stale/ambiguous/unsupported 时保留 last-healthy 并阻断下游，禁止 nearest 重绑。
- 公共写路径保持 P0-05：直接编辑工具经 **`EditTools.startCommand` +
  `basicManipulationIpc`/`solidModelingIpc`**，共享写租约、ACL、标准事务与事件。
  MS 在该标准命令边界内固化 direct feature record，并经内部 GeometryOp SPI
  生成 OpPlan 给 GeometryService；GeometryOp 不是新的公共建模 API。
- 参数化 FeatureOp 与 direct edit 可以信封不同，但**不得有不同的历史、几何求值、
  dirtiness、undo 或审计权威**。`onCommitted`/`onModelGeometryChanged` 仍是唯一
  标准提交/几何变更信号。
- Preview 零写，cancel 无记录；accept 一组一次 undo。失败不得留下部分面修改，
  也不得以旧几何静默 no-op 冒充成功。

### 2.8 Canonical storage 与执行权威

- **ADR-G2-05 仍是 Proposed（不是“已选定”）**：其 port schema/ARB 签字未决。
  本 ADR **采用并 supersede ADR-G2-05 §2.2 作为本契约草案的存储模型**（同为
  未冻结契约草案，非“已批准存储格式”）：
  - `LubanPort` 由 feature 拥有并经 `ElementOwnsChildElements` 级联删除，
    `LubanPortDrivesPort` 表达 port→port 关系；feature-level metadata 只作显示/
    兼容，不成为并行执行图。
  - **BIS 关系存储（必须）≠ EDE 回调/执行（可选）**：`LubanPortDrivesPort`
    这类 BIS 关系元素是**持久存储**；EDE 的**回调/执行语义**才是可选的
    storage/notification adapter。不得把“EDE 可选”误读为“不要 BIS 关系存储”，
    也不得把 `LubanPortDrivesPort` 当成可选回调本身。若未来替换为非-EDE 的边
    存储，须另行 ADR 明确，不得悬空。
- 应用层持久化 historyPosition、依赖合法性、单 producer/consumer 规则、config
  overlay、fault/repair 与 cleanup；删除 feature 不得留下悬挂 port/edge 或 orphan
  config value。EDE 异常/cycle poison 按 session-fatal 策略处理。
- `OutputRef{featureId,portId,outputRevision,...}` 解析到 feature-owned port
  element 及其逻辑输出 revision；ECInstanceId 只是 BIS 存储句柄，不是公开身份。
  content hash 只做完整性/缓存，不替代 OutputRef。
- **执行权威属于 GeometryService ordered-history evaluator**：MS 下发 OpPlan、
  已解析文档锚点、输入 artifact 与 sourceToken；GS 在 GeometryContext 内执行 op
  及 op 内查询，不持 briefcase、不回调。MS 重查 token/租约/digest 后只写脏端口。
- EDE 仅是可选 storage/notification adapter，不执行 kernel、不决定 cursor、
  suppression、dirty closure、cache validity 或 undo；viewer/物化几何只是投影。

## 3. 方案比较

| 方案 | 结论 | 原因 |
|---|---|---|
| 任意拓扑 DAG 排序执行 | 拒绝 | 丢失 pattern、insert、rollback、Final 与变量位置语义 |
| 仅以 feature-level metadata 为 canonical 图 | 拒绝 | 无法可靠表达任意端口关系、级联删除与逐边通知 |
| **有序历史 + feature-owned ports/port EDE + GS 执行** | **采用** | 用户顺序、持久关系与纯函数求值各司其职，无第二执行权威 |
| per-config 历史树 | 拒绝 | 身份/位置复制、迁移与 undo 复杂；采用单树 + overlay |
| Reapply 退化为 flat body copy | 拒绝 | 丢失子图顺序、外部引用重映射、实例身份与 replay |
| Derived 读取当前 head/cache | 拒绝 | 版本漂移、无精确 pin、无法审计跨上下文 lineage |
| direct edit 旁路 EditTools/journal | 拒绝 | 形成第二写管道，无法统一 undo、rollback、ACL 与审计 |

## 4. 后果

### 正面

- 中间历史编辑、真实 rollback/Final、变量位置和 direct edit 共用一套可重放语义。
- pattern/mirror/Derived 获得显式子图、引用映射和实例 lineage，消除隐藏 cache 读。
- 持久 port 图与 GS 求值解耦；故障可显示 last-healthy，同时严格阻断无效消费。
- UI 显示顺序、BIS 存储句柄、历史位置和持久身份不再混用。

### 负面/风险

- 任意 insert/delete/reorder 需要完整依赖索引、overlay cleanup 与 repair UX；
  旧文档无法唯一重建依赖时必须 fail-closed，迁移成本真实存在。
- Reapply/Derived 的内外引用分类和 remap 是高风险面；规则不全会造成静默改指。
- owned ports 有已知存储/通知成本；rollback、Final、paused resume 必须只算脏闭包，
  并接受规模/字节预算验收。
- 直接编辑对上游拓扑变化敏感；部分 replay 只能显式 unsupported/faulted，不能承诺
  所有旧选择都可自动修复。

## 5. 迁移与回滚

1. additive 增加 historyPosition/row kind/status；仅在旧 orderKey 形成唯一全序时
   映射，ties/缺失进入 `legacy-unresolved`。身份绝不从历史位置重新派生。
2. 旧特征补 legacy `main` owned port 与显式边；pattern/mirror、外部引用和 direct
   edit 的隐藏读必须补边。旧 metadata 只限 dual-read 兼容，不形成第二执行器。
3. 旧变量表仅在有可靠顺序证据时迁为 history rows，否则保留只读并要求人工定位；
   sketch/plane/mate/composite/Derived 逐类建立 typed row，不能虚构创建顺序。
4. 旧 flat pattern/mirror 若无法唯一恢复 feature subgraph/ref map，保留 legacy
   几何为只读或要求重 authoring；不得自动宣称已支持 Reapply。新 Reapply 默认 OFF，
   通过身份/引用 conformance 后按 family 灰度。
5. 旧直接编辑若没有可重放 params/refs，不伪造 direct feature record；保留旧版本
   只读并标 legacy-unresolved。新写只有在标准 EditTools/IPC 与同 journal 接入后开放。
6. 执行迁移遵循 ADR-MAP-02：先 in-MS 同接口，再 GS 进程池；回退只改变 transport，
   不改变 ordered-history 语义或 canonical port schema。失败回退上一同语义稳定路径。
7. schema 迁移须 dry-run/verify/backup、旧 fixture 与 failed-safe；禁止 schema
   downgrade。迁移期禁止新 feature family，禁止冻结 manifest/schema/ports。

## 6. 验收（全部当前 not-run）

| 验收项 | 必须通过的最低场景 | 映射 | 状态 |
|---|---|---|---|
| 有序历史 | 中间 insert/delete/reorder；forward/self/cycle 拒绝；pattern 按 list order；无任意拓扑重排 | AT-05 / MAP-I4 | not-run |
| rollback/edit/Final | rollback=prefix；edit 到创建边界；Final=全链且持久 params/refs/order/cursor 无 diff；cancel 零写 | AT-05、AT-06 | not-run |
| suppression/status | cascade/resume、paused pending、五态转换、fault repair；last-healthy 标 fault 且下游/BOM/导出/装配/AI 阻断 | AT-05、AT-06 | not-run |
| 完整树行 | variable/query variable 位置可见性；composite/Derived/sketch/plane/mate connector/direct edit；display 与 history 分离 | AT-05、AT-16/17/21 | not-run |
| ports/storage | 双下游、单 producer、owner 级联删除、overlay cleanup、OutputRef→port element 往返、无隐藏读 | AT-04 | not-run |
| Reapply | 含内部+外部引用的多特征子图逐实例重放；reorder/count/skip/config/cold-open/undo 后 FeatureInstanceId 不串，instanceIndex 非身份 | AT-04、AT-18 | not-run |
| Derived | `opMergeContexts` + `trackThroughMerge` 映射；精确 version/config pin；无 head fallback；失败零写 | AT-18、AT-09 | not-run |
| direct edit | 六类 editKind 入历史、refs replay、suppress/rollback/undo；标准 startCommand+IPC；无旁路/裸 kernel/部分修改 | AT-18、AT-07 | not-run |
| GS 边界 | GS 无回调/无 briefcase；stale response 拒绝；EDE 不决定执行/dirty/undo；只写脏端口 | AT-04、AT-18、AT-24 | not-run |

- 必须有单元/契约测试、StandaloneDb fixture 与**真栈 e2e**；触碰 iModel/RPC/
  schema/native/工具事务的验收不得用 jsdom-only 宣称通过。
- 通过还须提供失败原子性、0 silent retarget、preview/commit parity 与冷开/undo
  证据；性能阈值未获 Owner 书面批准前，规模项只能记 Not Runnable/No Pass。

## 7. 不宣称

- 不宣称有序历史、真实 rollback、paused regeneration、Reapply、Derived 或直接编辑
  入历史已经实现；本 ADR 全部验收均为 not-run。
- 不宣称当前 schema/manifest/ports 已冻结，不宣称全量 Onshape/122 接口或所有
  pattern/direct-edit kernel 能力已覆盖。
- 不宣称 last-healthy 可作为有效生产输出，不宣称 legacy 文档均可自动迁移/重放。
- Owner 批准本契约草案不等于实现、发布、商业部署、多用户、Stage 1 或 G0/G1/G2
  关闭，也不产生独立 ARB/Legal 意见；许可项保持 blocked。

## 8. 签字块

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner | **chenjinxian** | 2026-12-05 | **Approved（架构契约草案；非实现授权）** |
| ARB | owner-acting（非独立意见） | 2026-12-05 | 同 Owner |
| Legal（如涉及许可/分发） | 待独立结论 | — | 未签（许可项保持 blocked） |
