# 建模链路技术架构审核与开发计划（MAP，2026-12；v2.1 2026-12-05）

> 状态：**Proposed / architecture program；不是 Gate、不是冻结、不是实现授权、不是发布计划。**
> 范围：草图 → 约束/求解器 → region → 参数化特征 → 特征图/树 → 几何内核/持久化 →
> undo/cache/事务 → 配置/版本/引用。目标是让后续**任何**建模功能都能建立在这套
> 架构上而不返工；商业部署、发布、云/HA/OAuth/K8s 不在本计划优先级内。
>
> 本计划由 5 个只读子代理交叉审计后汇总：草图/约束/求解器、特征执行器/树、
> 内核/持久化/拓扑、undo/cache/数据/验证、独立红队评审。未修改产品源码，
> 未提交，未启动 live 栈。私有后端只做类别级审计；本文不含私有路径、密钥、
> native 证据或客户数据。
>
> **2026-12-05 修订（v2）**：Owner 提供 Onshape SK/OP/Part Studio 三份规格后，
> 又经四个独立只读审计（草图、op、Part Studio、整体架构）复核。结论是：原
> MAP 的底座/身份/契约/执行器方向正确，但仍缺三块专业 CAD 语义——**完整草图
> 构造域、查询驱动的 op 层、参数/单位/表达式/变量与 feature definition/122
> 接口契约**。本版已把上述缺口纳入不变量、阶段、WP 和验收；详细逐层 gap、
> 直接类型建议和修订依据见
> [ONSHAPE-SPEC-TO-MAP-ALIGNMENT-2026-12.md](./ONSHAPE-SPEC-TO-MAP-ALIGNMENT-2026-12.md)。
> 三份规格是 Onshape FeatureScript/目标接口参考，不是我们的后端 API；本文保留
> 其层语义，不复制 `sk*`/`op*` 函数名，也不把其局部数字 ID/regionIndex 当身份。
>
> **2026-12-05 修订（v2.1，第二轮充分性验证）**：在 v2 基础上，再经 6 个独立
> 只读研究（求解器能力、内核能力矩阵、文件互操作、GeometryService 在 iTwin 进程
> 拓扑上的可行性、自定义特征/装配/协同、Part 元数据/工程图/可视化），**提出**
> 以下决策提案（详见新增/修订 WP 与 MAP-D16..D22；全部为 Proposed，未批准）：
> - **求解器**：新增 WP-02C（交互拖动求解会话）、WP-02D（DOF/约束诊断）、
>   WP-02E（自动推断引擎）；约束 catalog 对照 §3.5.2 全表；子元素绑定必须持久
>   （禁止 nearest-point 重绑）；**参数/单位/表达式契约（WP-06B/06E）上移到
>   AG1 契约期**，先于求解器契约冻结，避免二次迁移；
> - **内核**：op→kernel 能力矩阵（WP-13）分级；五类高风险家族必须先 spike
>   （blend 溢出/变半径/全圆角、分模线/整体拔模含等倾线分割、delete/replace
>   face 局部修复、offset 鲁棒性与 thicken 改道、曲面连续性+自阴影/等倾线）；
>   healing 走 licensed-scope 局部修复 + fail-closed，不接 blocked-license；
> - **互操作**：新增 WP-21（Interop/Import 集成，AG3 依赖）；STEP 是商用首日
>   硬需求（许可证/SDK 采购双轨并行评估）；import 是 history 中的 import feature
>   + `origin:"imported"` provenance + 导入时重生成持久 ID；翻译是 job plane
>   版本化可替换后端，不进 MS 事件循环；
> - **GeometryService**：新增 MAP-D22 进程拓扑决策——主选**同机 GS 进程池 +
>   MS 拥有 briefcase/writeback**，**MS 解析 QuerySpec 后随请求下发**（GS 不
>   回调、不持有 briefcase handle）；artifact 走对象存储 CAS + 脏端口物化 +
>   bytes/changeset 预算；**revision = {changesetId, journalSeq, sessionId, branchId}**；TileRpc 动态
>   图形预览通道在 WP-18 后保持不变；
> - **自定义特征**：MAP-D16 = recipe SDK（注册 op 的声明式组合 + 版本 pin +
>   trust 字段），AI agent 是一等 recipe 作者；FeatureScript 级语言平台显式后置
>   （符合既有 D1-2 排除）；
> - **装配**：MAP-D17 = mate connector 是 Part Studio 一等输出实体，AG1/AG2 就
>   冻结其身份（15+ 接口消费，不能等 AG6）；mates/3D mate solver/Assembly UI
>   后置 AG6，且独立 solver-neutral 3D 契约，绝不复用草图求解器；
> - **协同**：MAP-D18 = v1 单写者多读者；v1.x presence/comments 走独立服务；
>   多写者只走 server-authoritative op stream（明确排除 OT/CRDT）；WP-10 现在
>   预留 per-op domain events、注释锚点（FeatureId/EntityRef，永不按行号）、
>   presence 零几何写边界、租约交接也是 journaled command；
> - **Part 元数据**：WP-06G 从“仅分类”升级为契约交付——PartProperties 绑定
>   PartId、材料=版本化材料库引用、pattern 属性复制语义、BOM 最小字段集
>   （均只读 valid revision）；
> - **工程图/可视化**：MAP-D19 = 尺寸/PMI 锚点 = TopologyRef + 全平台唯一共享
>   Tolerance DTO；drawing 定义记录 pin 精确 revision；artifact 元数据携带
>   网格化参数与边分类（sharp/tangent/silhouette）。
>
> Gate 状态不变：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始、Stage 1 未启动**。
> 本文不把任何工程审计写成 Gate 证据。

---

## 0. 结论先行

### 0.1 一句话判断

**底座方向正确，可以保留；但当前目标架构还不足以支撑“任何未来建模功能”，
现在仍是“可扩展的 Part Studio 原型”，不是完整的专业参数化建模平台。**

必须保留的真实资产：

- iModel/BIS + changeset/checkpoint/Named Version + per-session briefcase/lease；
- 单一 `FeatureOp` 写管道、`params` 设计事实源、写租约/scope、失败零变更方向；
- fail-closed 外部引用（`externalRefs[]` + 稳定错误码）；
- 真实 21 类特征 evaluator、真实内核几何；
- Stage 0b 增量资产，但均带边界：pre-EDE `FeaturePlan`/`FeatureGraphPrecheck`
  （目前 plan-gated 子集，不是全部产品路径）、worker solver/solved-cache
  （生产默认与 N8 仍开放）、strict read certification（N9 整体未关）、D20 缓存失效
  （C3/C7 仍缺）、Feature.stableId 1.0.3（feature-only，未成为 FeatureOp/树默认）、
  DocumentVersionGate（文档级）、config overlay（backend-only）、C7 操作组
  （service/RPC only，未接普通产品命令）。

必须结构性补齐的八层（前五层是原 MAP 的“平台/后端”层；后三层是 2026-12-05
对 Onshape 规格复核后新增的“专业 CAD 语义”层）：

1. **身份层**：草图实体/约束/region、拓扑、body/part/output、tab/workspace/version
   还没有统一的持久命名服务；W4 已复现 11 类静默改指。
2. **契约层**：没有单一 Manifest、没有 per-feature `paramsVersion`、没有严格 schema/
   迁移注册；21 类型是多注册点手工维护。
3. **执行器层**：仍是 `orderKey` 线性、单输出、单 body 源、tail-only；
   没有 ports/DAG/多输出；pattern/mirror 有隐藏 cache 依赖。
4. **历史/undo 层**：树是扁平投影，rollback/reorder 没有真实执行语义；
   native undo 与 OpLog 两套语义，push 清 undo，C7 未接产品命令。
5. **数据/内核层**：typed tabs/version refs/config/Where Used、Part/occurrence
   身份缺失；BRep 无 format/kernel tag；TrueForm 仍是 M0；restore/迁移没有产品级
   dry-run/rollback 入口。
6. **草图构造域**：只有 5 实体/19 约束的 retrofit；缺 13 类 `sk*` 实体对应的
   vertex/construction/reference/annotation、约束 binding/provenance、DOF/求解
   结果、`SketchOutput`、region 提取语义；v2 要求在 AG1/WP-02B 冻结 solver
   确定性，AG5 只做可替换后端（原计划误放到 AG5，晚于 region）。
7. **参数/选择/接口契约**：无单位/量纲/表达式/变量/查询变量、无 tolerance、
   无 QuerySpec/SelectionSpec/有序选择/传播、无 122 接口 registry、无对话框
   inputKind/default/条件字段/一次 undo 的 UI 契约。
8. **Feature/Op 语义层**：`FeatureOp` 是命令 envelope，不是 feature definition，
   也不是几何 op；没有 `Context`/`Id`/`Query`/`ValueWithUnits`、feature→N op、
   op registry、entity provenance、body-set/part lifecycle、direct edit 入历史。
   55 个 `op*` 若继续塞进 21 个 evaluator，会把架构退化成 21 个几何单体。

### 0.2 对“绝对正确”的定义

技术上不存在靠文档保证的“绝对正确”。本计划把目标改成**可执行不变量的绝对约束**：

> 任何新特征、新草图实体、新求解器、新内核、新数据域，必须通过同一个
> identity/contract/execution/history/undo harness；不通过就不得合并。
> 每个不变量都有 owner、fixture、负例、失败码、迁移和回滚。

### 0.3 关键数字

- W4 真实集成：**11 类静默改指风险 + 1 个实体集签名碰撞**；多数场景 status 0，
  少数场景（如跨草图冷开）status 1 但旧几何仍可读/延迟发现；v2 fragment/方向原型
  25/26 唯一，对称圆+三次 spline 仍碰撞。
- 草图：**5 类实体、19 类约束**；无 entity/constraint/region stableId；region 是
  面积降序数组下标；无 per-sketch/per-feature `paramsVersion`；无正式单位/公差模型。
- 特征：**21 类真实 evaluator**；无 ports/inputs/outputs；单输出、单 body 源、
  tail-only 删除；`FeaturePattern/FeatureMirror` 隐藏 cache 依赖。
- 契约：21/21 类型集合一致，但 shared↔backend 19/21 精确、16/21 zod strip、
  5/21 strict；manifest 仍是静态原型，未成为单一来源。
- 数据：能力账本 `full=0`，证据覆盖 11/126；typed tabs/configs/version refs/
  Where Used 未成为公开产品契约。
- 内核：ACIS 是当前生产内核；BRep 无 format/kernel 标签；TrueForm M0；
  native conformance/parity 仍有未关闭项，具体证据以受控证据库为准（公开
  文档不展开 native 执行细节）。
- 验证：W4/CACHE/DM/C3/C7 是风险/切片/隔离栈证据，不是七维 `full`；
  没有 200/1000 特征或 1k 实体/5k 约束的建模链基准。
- 规格对照（2026-12-05）：SK v0.6 有 **15 个函数/13 类草图实体**（+约束/
  求解）；OP v0.6 有 **55 个 op、4 组**（实体/特征 19、直接编辑/引用/组合 15、
  曲面/曲线 14、拓扑/分割 7）；Part Studio v1.1 有 **56 草图工具 + 81 特征
  工具 + 16 概念页**，声称 **122 非概念接口**。当前 shared 表达式求值器只支持
  纯算术（无单位/函数/幂/`%`）；`FeatureOp` 无通用 `ValueWithUnits`/`Query`；
  122 接口 registry/coverage matrix 尚未生成。**这些不是“后续广度”，而是
  会影响 schema/身份/执行器的一次性门。**

---

## 1. 审计范围与方法

### 1.1 审计对象

- Onshape Help 全量语料映射：Part Studio 官网 158 页面/150 语义接口/122 非概念
  接口（56+81+16=153 是未对账的分域子集）；68 数据管理主题、527 总主题。
- 公共仓：shared RPC、web Part Studio 草图/特征树/对话框/undo/autosave、
  docs/architecture、docs/parity、docs/operations。
- 私有后端：FeatureService/FeatureEngine、草图/求解器、schema/迁移、config、
  checkpoint/version、D20/C3/C7；仅类别/行为级。
- 私有原生/真形：`SolidKernel` 边界、ACIS Modeler/Polyhedra、BRep/拓扑 ID；
  仅类别级，不记录原生证据/许可细节。

### 1.2 现有文档与代码的漂移

现有评估文档（2026-11/12）部分落后于当前 Stage 0b 代码，但当前代码也不是
“全部完成”：

- 存在 **worker-backed solver path + solved-cache 信封**；生产默认、worker
  可用性、N8 containment 和大规模性能仍未关闭。读路径命中 certified cache 时
  不 live-solve；miss/legacy 仍需要认证/求解路径。不要把“存在 worker path”
  写成“所有产品路径已经异步”。
- 已有 pre-EDE `FeaturePlan` + `FeatureGraphPrecheck` + save-time EDE guard；
  但只有 plan-gated 子集（updateParams/setFeatureSuppressed/updateSketchConstraint
  等）走完整 save plan；insert/delete/reorder 更多是 projection/precheck-gated，
  仍有 legacy/EDE 路径。EDE 不是目标执行器，但不能说“已完全退出”。
- 已有 solved-cache identity、D20 缓存失效、Feature.stableId 1.0.3、
  DocumentVersionGate、backend config overlay、C7 操作组；分别仍受
  feature-only / document-level / backend-only / service-RPC-only / N9-open
  的边界限制。
- 这些是真实进步，但**不改变身份/契约/输出/历史/undo 的结构性结论**。

因此本计划以当前代码审计为准，既不重复旧文档的“EDE as executor”，也不把
Stage 0b 的切片写成目标架构完成。

### 1.3 Onshape 规格对照方法（2026-12-05）

三份规格的定位不同，不能同等消费：

- **SK v0.6** 是 Onshape FeatureScript 草图构造层参考：13 个实体构造函数 +
  `skConstraint`/`skSolve`，在 `Sketch` 上下文中添加并求解；明确不是后端草图
  API。我们只取语义（实体/顶点/构造/约束/求解），不照搬函数。
- **OP v0.6** 是 Onshape 几何原语层参考：55 个 `op*`，输入 `Context`/`Id`/
  `Query`/`ValueWithUnits`，修改几何上下文；feature 调用 1..N 个 op；op 不
  持久化。这是我们 op 层和 query 代数的主要语义来源。
- **Part Studio v1.1** 是我们的目标接口目录，不是执行架构：122 非概念接口、
  单位/表达式、对话框/选择/引用/容差/回滚/撤销/失败原子性；但其 TypeScript
  DTO、局部数字 ID、`regionIndex` 不是最终身份/schema；coverage matrix/JSON
  尚未生成；§3.12.23 有 5 项文档冲突，另有分散的 `needs-review`/
  `live-required` 项，必须逐项登记，不能只数 5 项。

详细 gap 矩阵、类型建议、122 波次和修订估算见
[ONSHAPE-SPEC-TO-MAP-ALIGNMENT-2026-12.md](./ONSHAPE-SPEC-TO-MAP-ALIGNMENT-2026-12.md)。
本文只保留会影响 MAP 决策/阶段/WP 的结论。

---

## 2. 现状架构图

```text
L4 验证/运营
  七维账本 / Onshape corpus / oracle / W4 / CACHE / DM / C3/C7 / 冷开
        ▲
L3 草图/约束
  实体/约束/尺寸/表达式/变量/region/平面/外部引用 + solver worker
        ▲
L2 执行
  FeatureOp → FeaturePlan/Precheck（plan-gated 子集）→ dirty closure
  → history position 执行（新路径，非全部操作）→ body 写回 → cache/undo/push
        ▲
L1 契约
  FeatureOp 1.87 / FeatureTreeEntry / SketchDto / RegionDto / 21 types
        ▲
L0 数据/文档
  iModel/BIS + Part Studio scope + changeset/NV/checkpoint + config overlay
```

**这是现状，不是目标。** 现状没有 op 层/Context/Query、没有 feature
definition、没有单位/表达式/变量统一契约、没有 body-set/part lifecycle，也
没有 122 接口 registry；目标见 §6 的四平面与 §6.2.1–6.2.3。

### 2.1 当前链路事实

- 草图定义和最后一次 solved 坐标都在 `Sketch.params`；下游求值在 legacy/未认证
  路径使用 persisted solved 坐标，在 certified 路径使用 solved-cache/overlay；
  读面可能另走缓存。定义与派生边界仍是多孔的。
- 特征 params 是设计事实；body geometry 是持久化派生，但失败时保留旧 body。
  没有 body revision/validity/health。
- FeatureDrives 有边，但 sketch 只是整草图粒度；pattern/mirror 源特征没有边；
  `endVertexRef` 嵌套跨草图引用也没有边。
- 前端树是扁平列表；rollback bar 是装饰；reorder/insert/delete 不是专业历史编辑。
- UI undo 用 native `BriefcaseTxns`；FeatureOp 另有 OpLog semantic undo；
  autosave push 清 native undo；C7 group 存在但未接普通命令/草图。
- 数据管理只有 Part Studio scope + changeset/NV/checkpoint 窄闭环；后端有 config
  overlay/config-scoped cache，但公开 typed tab/workspace/version graph/config set/
  reference/Where Used 缺失。

---

## 3. 分层判定

| 层 | 现状 | 判定 | 关键缺口 |
|---|---|---|---|
| L0 文档/数据 | iModel/BIS、changeset、NV、checkpoint、read-only version open | **Partial** | typed tabs、workspace/version refs、Part/occurrence、config set、Where Used |
| L1 契约 | FeatureOp 1.87、21 types、FeatureTreeEntry、Sketch/Region DTO | **Weak/Prototype** | manifest、per-feature paramsVersion、ports、TopologyRef、fault/receipt |
| L2 执行 | pre-EDE FeaturePlan、precheck、dirty closure、two-phase cold rebuild、cache epochs | **Partial, improved** | ports/multi-output、history DAG、hidden deps、single body source |
| L3 草图/约束 | 5 entities/19 constraints、worker solver、solved cache、externalRefs fail-closed | **Partial; identity violated** | stable IDs、region identity、plane source、units/tolerance、session undo/ETag |
| L4 验证 | W4/CACHE/DM/C3/C7 证据、冷开 harness | **Insufficient** | full=0、no strict examples、no feature/sketch scale baseline、no full-stack matrix |

**按 Onshape 语义再切一层**（不是替换上面的 L0–L4，而是补上缺失维度）：

| 语义层 | 现状 | 判定 | 关键缺口 |
|---|---|---|---|
| Sketch domain | 5 实体/19 约束 + worker solver | **Prototype** | 13 类实体、SketchVertex、construction/reference/annotation、约束 catalog/binding/provenance、DOF/solve result、SketchOutput、region 提取 |
| Parameter/units | 纯算术表达式；变量表 | **Weak** | 单位/量纲/函数/幂/`%`、表达式 vs 快照、变量 history 行、Query Variable、measured/CSV、tolerance |
| Query/selection | `SelectionRef` 名称 | **Missing** | QuerySpec 代数、createdBy/splitBy、filter/min/max/propagation、ordered、Create Selection、解析状态 |
| Feature definition | 21 个 evaluator + 静态 manifest | **Prototype** | interfaceId/version、条件 schema、input/output specs、evaluator SPI、UI schema、conformance |
| Op layer | 无 | **Missing** | Context、Id、OpRegistry、OpPlan、OpResult/partial、entity provenance、context merge |
| Body/part sets | body/output 方向 | **Partial** | solid/sheet/wire/curve/point/plane/mate connector/composite、create/modify/consume/keep/merge、BodyId/PartId lifecycle |
| Interface coverage | 21 类型 | **Missing** | 122 registry/family/variant/defaults evidence/acceptance；56 草图 + 81 特征 |
| UI/dialog contract | WP-09 方向 | **Partial** | inputKind、蓝底/蓝框、条件字段、默认值来源、Preview/Final、Enter/Shift+Enter、one accept=one undo |

---

## 4. 结构性缺陷（按严重度）

### SD-1. 草图实体/约束/region 身份仍不成立

- 实体/约束是 per-sketch 局部整数 ID；前端 `max(id)+1` 分配，删除最高 ID 后可复用。
- region 是面积降序数组下标；无 regionId/signature/revision/loop role/direction。
- W4 真实集成 11 类静默改指风险：面积翻转、删除 loop、split/merge、
  boolean/revolve、hole point ID 复用、跨草图 `endVertexRef`；多数 status 0，
  少数 status 1 但旧几何仍可读/延迟发现。
- 实体集签名在“整圆+弦”碰撞；fragment+方向在“对称圆+三次 spline”仍碰撞。
- 结论：**signature 只能做 matcher，不能做持久身份；本地整数/面积下标不能进入
  新 feature params。**

### SD-2. 设计事实与派生几何没有分离

- `Sketch.params` 同时存定义和 solved 坐标；solved-cache 是后加信封，但定义 JSON
  仍是混合体。
- BodySolid 持久化 ACIS 几何，失败时保留旧 body；没有 body revision/health/
  current/stale/faulted。
- 下游/装配/BOM/导出/AI 若消费旧几何，会把“派生”变成事实源。
- 需要 **immutable, content-addressed evaluation result + validity**，BIS 只存
  design/reference/provenance，body 是投影。

### SD-3. 契约没有单一来源，也没有 per-feature 版本

- 21 类型在 shared union/opDsl/backend registry/UI/注册点多处维护。
- 无 manifest 运行时握手；manifest v0 仍是外部原型。
- 无 per-feature `paramsVersion`；DocumentVersion 是文档级。
- 16/21 top-level zod strip unknown keys；5/21 strict；新增版本字段可能被 strip。
- 无 per-type migration registry、旧 fixture 矩阵、rollback。

### SD-4. 执行器没有 ports/多输出/DAG 历史

- `FeatureTreeEntry` 无 inputs/outputs/ports/historyPosition/fault。
- 单输出、单 body 源；`writeBodyFromCache` 要求恰好一个 incoming feature + 一个
  BRep entry。
- split 单侧；mirror 无 new-body 端口；pattern 合并成一个 body；boolean tool 是
  soft-consume 特例。
- 执行仍按 `orderKey`；history position/display order 未分离。
- pattern/mirror 隐藏读 cache；`FeatureGraphPrecheck` 的 port/featureSet 检查未接
  产品输入。

### SD-5. 特征树不是可编辑历史

- 扁平投影；insert 永远 append；delete tail-only；reorder 无产品入口；
  rollback 是装饰；suppression 冻结旧几何；无 paused regeneration。
- variables 是独立表，不是树行；sketch 行位置来自 OpLog 计数。
- 无 ports/输出消费关系，无法表达专业历史树。

### SD-6. Undo/command 语义没有统一

- native undo 与 OpLog undo 两套；草图 op 不可逆；push 清 undo；C7 group 未接产品。
- `FeatureOp` 无 `opId`/`baseRevision`/idempotency/receipt；Agent 重试可重复插入。
- 内部 cold rebuild/初始化事务可能成为用户 undo 单元。
- 没有 per-session/workspace undo 所有权。

### SD-7. 持久拓扑/body/内核身份不完整

- `LubanTopologyId` 只有 `{nodeId, entityId}`；无 document/workspace/version/body/
  kind/validity/cardinality。
- BRepData 无 format/kernel/writer/min-reader 标签；ACIS FaceId 是内核操作命名空间，
  不是 feature-stable/version-stable 身份。
- 无 Part/occurrence 身份；BodySolid ECInstanceId 在单文档冷开/undo 内相对稳定，
  但不是跨 copy/fork/assembly 的语义 body/part/output revision 身份。
- TrueForm M0；kernel 替换没有 conformance/dual-backend/migration 矩阵。

### SD-8. 数据管理最小集缺失

- 无 typed tabs/`listTabs`/`WorkspaceRef.kind/tabId/versionRef`。
- 无 public configuration set/evaluation/ref pin；config 仅 backend overlay。
- 无版本引用/Where Used/Reference Manager；Part Studio 仍用 label/partition 发现。
- 特征树/配置/装配/PDM 没有正确身份基础。

### SD-9. 迁移/restore/验证不足

- 迁移是内部函数，无产品 dry-run/verify/rollback；旧 1.0.0/旧 1.0.3 fixture 不足。
- **待验证的 restore 风险**：当前 restore 支持 schema-crossing，且未在产品层显式
  拒绝/降级策略；跨 1.0.2→1.0.3 的 restore 是否会产生 legacy-schema head，必须用
  真实 fixture 矩阵验证，不能先写成已发生事实。若成立，需拒绝或强制迁移。
- 能力账本 `full=0`、0 public strict examples、无 feature/sketch scale baseline；
  W4/缓存/DM/C3/C7 是切片证据，不是七维 `full`。

### SD-10. 草图构造域没有完整建模

- 只有 5 实体/19 约束；缺 13 类 SK 实体对应的逐类 schema，缺子实体
  `SketchVertexId`（端点/圆心/角点/控制点/插值点），缺 `constructionClass`
  （normal/construction/reference/annotation）与 profileEligible。
- 约束只有局部 ID；无 `(entity, role)` binding、无 constraint catalog、无
  manual/constructor/projected/imported provenance、无驱动/从动尺寸。
- 无 `SketchSolveResult`（DOF/under/over/failed/residual/iterations/tolerance/
  seed）与 `SketchOutput`；原计划把 solver 确定性放在 AG5，晚于 region
  identity；v2 必须在 AG1/WP-02B 冻结，AG5 只做替代后端。
- 无构造排除、开闭曲线、自交、切向接合、嵌套 loop、文字/图片 profile 的提取
  规范；RegionId 只解决命名，不解决语义。
- 草图编辑工具（trim/extend/split/offset/mirror/pattern/use/intersection/
  wrap）没有 create/destroy/remap 规则，稳定 ID 在真实编辑后会错。

### SD-11. 没有 op 层/Query/Feature Definition

- `FeatureOp` 是 RPC 命令 envelope，不是 feature definition，也不是几何 op。
- 无 `Context`：不能表达 solid/sheet/wire/curve/point/plane/mate connector/
  composite 的混合求值环境、op savepoint、context merge/derived。
- 无 `Query` 代数：无法表达 `qCreatedBy`/`qSplitBy`/owner/adjacent/tangent/
  union/intersect/subtract、有序 profile/edge、Create Selection、Query Variable。
- 无 op registry/OpPlan：feature 仍是几何单体；55 个 op 没有共同定义/结果/
  provenance/partial failure；pattern/mirror/derived/直接编辑无统一语义。
- 无 body-set：feature 的 create/modify/consume/keep/merge、body kind 转换、
  composite/part 生命周期无法表达。

### SD-12. 参数/选择/接口契约与 122 覆盖缺失

- 无通用 `ValueWithUnits`/单位/量纲/函数/幂/`%`/容差；当前表达式求值器是纯
  算术，变量不是 history 行，Query Variable 不存在。
- 无 `SelectionInput`/`SelectionSpec`：filter/min/max/mode/propagation/ordered
  均缺；Loft/Boundary/pattern seed 的顺序无法保证。
- 无 122 接口 machine-readable registry、family/variant、defaults evidence、
  acceptance；21 类型不能代表 56 草图 + 81 特征。
- 无对话框/UI 契约（inputKind/蓝底蓝框/条件可见/默认值/Preview-Final/Enter/
  Shift+Enter/一次 accept 一个 undo）；后端“正确”不等于产品像 Onshape。

---

## 5. 未来功能压力测试与单行道

| 未来能力 | 当前最先断裂 | 必须先有的契约 |
|---|---|---|
| 新草图实体/约束/尺寸 | 局部 ID、region 下标、无 units、无 vertex/construction | 13 类 schema、SketchVertex、构造/参考、约束 binding、solve result、单位/表达式 |
| 曲面/曲线 | 单输出、无 curve/sheet 端口、BRep 无 tag | 多输出/端口、body kind、输出身份、kernel/format tag |
| 钣金/框架/Flex | 无 sheet body/bend edge/flat pattern 聚合、无 domain state | 独立 domain 契约、body/part 身份、多输出、domain ports |
| 多 body/pattern 实例 | 单 body 单源、pattern 合并 | body-set/part/output revision、ports、消费/keep/merge、instance path |
| 任意历史编辑 | append/tail-only、flat tree | ordered history + 依赖合法编辑、cursor、insert/delete/reorder |
| 变量/查询变量 | 变量独立表、无单位/查询 | history 行、表达式/量纲、QuerySpec/传播、下游失效 |
| 自定义特征/Feature SDK | 无 definition/op SPI | FeatureDefinition + GeometryOp SPI + conformance（FeatureScript-class 可后置） |
| 直接编辑 | EditTools 旁路、无历史记录 | 同一 command/journal、direct feature record、refs/undo/回滚 |
| 对话框/选择 UX | 各工具自行解析 | inputKind/default/conditional/filter/order/preview/Final 统一契约 |
| 配置 | 公开 ConfigContext 缺失；backend config overlay/cache 仅为切片 | ConfigContext 全链、config-aware eval/cache/ref/tree/BOM |
| 装配 | 无 typed tab/version ref/Part/occurrence | DocumentRef/WorkspaceRef/OccurrencePath/PartId |
| 求解器替换 | libslvs-shaped 契约、solved 坐标入 params | 语义 IR、solver/version/seed/tolerance envelope、conformance |
| 内核替换 | ACIS FaceId、BRep 无 kernel tag | kernel capability/serialization contract、remap/upgrade |
| AI/MCP 批量 | 无 opId/baseRevision/receipt | command journal、idempotency、HITL、snapshot plan |
| 大模型 | 同步/全量、无基准 | async/isolated workers、incremental、cache/GC、budgets |
| 旧文档迁移 | 局部 ID/area index/无 paramsVersion | migration registry、fixtures、dry-run/rollback、N-1 |

**最高风险单行道**：

1. 把 sketch entity/region 的局部整数/面积下标/不完整签名写入更多文档；
2. 把 body geometry 当事实源，且没有 current/stale/fault 状态；
3. 把 native undo 当用户 undo，public command 无 baseRevision/opId；
4. 冻结单一 21-type manifest，而 ports/body/config 语义未定；
5. 把 Part Studio 单一 feature graph 当所有域（曲面/钣金/装配/PMI）的通用模型；
6. 继续在 head-only/same-doc/no-config 引用上写新功能；
7. 不记录 solver/kernel/version/tolerance/seed；
8. 在真实几何 rollback 前暴露 UI rollback；
9. 把每个逻辑边都做成 EDE element 而未做规模预算；
10. 继续用 label/partition 发现工作区，延迟 typed tabs；
11. 在没有单位/表达式/变量契约前冻结 `paramsVersion`/manifest 数值字段；
12. 在没有 QuerySpec 前把选择存成裸 FaceRef/数组，或让每个 feature 自造选择语义；
13. 在没有 op 层/Context 前让 21 个 evaluator 直接调 kernel，把 55 op 复制成单体；
14. 在没有 body-set/part lifecycle 前做 pattern/mirror/sheet metal/装配；
15. 让 EDE/legacy/plan-gated 三条执行路径长期并存，形成第二套 dirtiness/undo 权威。

---

## 6. 目标架构（绝对不变量优先）

### 6.1 分层目标

```text
L4 验证：七维账本 + adversarial corpus + oracle + 规模/故障/迁移矩阵
L3 域模型：Part Studio / Variable Studio / Assembly / Drawing / SheetMetal / Config
          共享 identity/reference/transaction/evaluator/contract 服务，不共享一个 god graph
L2 执行：ordered history + GeometryService + GeometryContext/OpRegistry + QueryEngine
          + ports/body-set/entity outputs + immutable artifacts + faults/receipts
          + incremental scheduler + isolated workers
L1 契约：SketchDefinition/SolveResult / ValueWithUnits/Expr/Variable / QuerySpec/SelectionSpec /
          FeatureDefinition/Instance / OpDefinition / interface registry / paramsVersion /
          strict schema / migration / TopologyRef / Command / Undo / MCP schema
L0 数据：Document / typed Tab / Workspace / Version / Changeset / Checkpoint / NV /
          Config / Reference / ACL / Part / Occurrence / artifact store

四个不可混淆的平面：
  Document plane   = BIS/iModel + changeset/version/ACL/refs（设计事实与文档身份）
  Definition plane = sketch/parameter/query/feature-definition/config rules（可执行定义）
  Modeling plane   = GeometryService + ordered history + op layer + kernel adapters（求值）
  Projection plane = viewer/materialized geometry（只读投影）；
                     EDE 是可选 storage/notification adapter，不是 projection，
                     也不是执行权威
```

### 6.2 身份/引用服务

必须提供：

- `SketchId`/`SketchRevision`、`SketchEntityId`/`SketchVertexId`/`SketchCurveId`/
  `SketchConstraintId`/`SketchRegionId`：稳定 ID，旧本地 int 只读映射；复制/
  镜像/导入必须重生成或显式维护映射；`void` 构造函数生成的角点/控制点也必须有
  `SketchVertexId`；
- `RegionId` + `RegionSignature`：`RegionId` 由 naming service 分配并持久；签名
  （fragment/方向/loop role/构造排除）只做 matcher，不是 ID。naming service 必须
  定义 split/merge/delete/copy/inherit/rename 规则；kernel loop/face 只能作为可选
  persistent naming backend，不得把 FaceId 直接当 RegionId；
- `TopologyRef`：`{scope: RefScope, body, kind, persistentId, validity,
  cardinality}`；顶点要么稳定要么显式 unsupported；
- `OutputRef {scope: RefScope, featureId, portId, outputRevision, bodySetId?, kind}`；
- `BodyId` / `PartId` / `BodySet` / `FeatureInstanceId` / `OccurrencePath`：
  body kind（solid/sheet/wire/curve/point/plane/mate connector/composite）与
  create/modify/consume/keep/merge 生命周期；**输出/实例身份在创建时分配并持久，
  禁止位置派生**（`creationOrdinal`/`instanceIndex` 仅非身份元数据）；pattern/
  mirror reapply 用 `FeatureInstanceId` 标识实例，`PartRef` 不得等同 `BodyRef`；
- `ConfigContext` / `DocumentRef` / `WorkspaceRef` / `VersionRef`；
- **`RefScope {documentRef, workspaceRef, versionRef, configContext}`** 是所有
  引用类型的公共作用域（或显式继承规则）；禁止 head fallback；
- `QuerySpec` / `SelectionSpec`：可序列化的设计意图，解析到 PersistentRef；
- 解析结果：**resolved / stale(missing|revision) / ambiguous(>1) / unsupported**；
  全部 fail-closed；
- 迁移：旧 local ID/area index 唯一映射才迁移，否则 legacy-unresolved/fail-closed。

**与既有 K1 plan A 的关系**：K1 已含 additive stableId + 持久 regionId +
`RegionRef` + 签名精确 resolver + out-of-full/fail-closed（不是“无 ID”）。MAP
建议把身份**所有权/生命周期**升级为命名服务 + 签名仅 matcher；这不是本计划可以
静默替换的决定。Owner/ARB 必须选择：
1. 维持 K1（stableId/regionId + 签名精确 resolver + 书面 out-of-full 边界）；或
2. 升级为 MAP-D2 naming service（推荐）；
3. 先做 K1 迁移、后做 naming service（需明确双迁移成本）。
若选 1，AG1 只能称“identity-safe fail-closed”，不能称“完全稳定的 identity”。
不能把“对称 spline 排除出 full”当作永久产品答案而不签字。

### 6.2.1 草图构造域

SK 规格的 13 类实体 + `skConstraint`/`skSolve` 是 authoring 语义，不是后端
API；我们必须提供等价且更强的草图域：

- `SketchDefinition`：13 类实体逐类 schema（point/line/circle/arc/ellipse/
  ellipticalArc/bezier/fitSpline/regularPolygon/rectangle/text/image/polyline），
  每类含参数、闭合规则、半径/边长/参数域校验、`SketchClass`（normal/
  construction/reference/annotation）与 `profileEligible`；
- `SketchVertex`：端点、圆心、矩形角点、正多边形顶点、Bezier 控制点、拟合
  样条插值点全部有稳定 ID；约束/尺寸只绑定 `(id, role)`；
- `SketchConstraint`：类型 catalog、binding roles、驱动/从动尺寸、表达式、
  `origin=user|constructor|projected|imported`、groupId/sourceOpId；自动约束
  持久化，不得每版重猜；
- `SketchSolveResult`：solved/underConstrained/overConstrained/failed、DOF、
  residual/iterations、solverId/version、length/angle tolerance、seed、
  diagnostics、solvedHash、validity；无有效结果的草图不得被消费；
- `SketchOutput`：按 `sketchRevision` 暴露 entities/vertices/curves/regions；
  下游绑定 revision，不读可变 `Sketch.params`；
- profile/region 提取规范：构造/参考/标注排除、开闭曲线、自交、切向接合、
  嵌套/孔 loop、文字/图片 profile 资格；RegionId 只做命名，不替代该规范；
- 草图编辑（trim/extend/split/offset/mirror/pattern/use/intersection/wrap）
  定义 create/destroy/remap 与自动约束策略；
- solver 确定性（版本/容差/seed）在 AG1 冻结；AG5 才做 solver 后端可替换。

### 6.2.2 参数/单位/表达式/变量

- 所有数值字段用 `ParamValue`：number/expression/quantity/dimension/tolerance/
  boolean/enum/string/reference/query/array；表达式保存文本 + 求值快照，
  失败 fail-closed，不回退 0。
- 单位：长度/角度/无量纲；转换、量纲检查、`+ - * / ^ %`、函数/三角/`pi`；
  显示单位与规范单位分离。
- 变量是 history 行（Part Studio/Variable Studio/measured/CSV）；变量作用域
  按 historyPosition 解析，循环/重复名/未知引用结构化报错；Query Variable 是
  命名的 `QuerySpec`，位置影响下游。
- 公差是参数模型的一部分（precision/type/fit/class/适用性），与 solver/
  kernel 数值容差分开。
- 该契约必须早于 `paramsVersion`/manifest 冻结；否则 122 接口的数值字段全部
  二次迁移。**v2.1 顺序修正：WP-06B/06E 的契约上移到 AG1 契约期**——尺寸
  在 AG1 求解器契约冻结前就必须携带单位/表达式/公差意图，求解器契约与参数
  契约同批评审，不允许“先冻求解器、后补单位”。

### 6.2.3 Query/Selection 代数

- 每个输入保存 `QuerySpec`（设计意图）+ 可选编译后的 `PersistentRef[]`；
  不得只存解析后的 FaceRef/数组。
- 支持 body/face/edge/vertex/plane/curve/surface、createdBy/modifiedBy/
  splitBy、ownerBody、adjacent/tangent/convexity/pattern、union/intersect/
  subtract、literal。
- 选择字段声明 filter/min/max/mode/**ordered**；Loft 截面/Boundary U/V/pattern
  seed/guide/path 保序并提供 Reorder；Create Selection 传播是 query 算子。
- 在明确 revision/config 上解析，返回 resolved/ambiguous/stale/unsupported；
  歧义 fail-closed；Query Variable 复用同一代数。

### 6.2.4 GeometryService 进程拓扑与 revision 语义（v2.1 MAP-D22）

当前 MS 进程同时持有 briefcase、写租约、EDE 与 ACIS native kernel；求值直接
读写 briefcase body。native 崩溃曾越过 JS finalize（2026-11-29 事故类别），
libslvs 进程内探针大面积 abort；**进程边界是唯一可靠的崩溃隔离**。

因此 v2.1 提出 Modeling plane 的落地形态（待 ADR-MAP-02 批准）：

1. **主选：同机 GeometryService 进程池 + MS 拥有 briefcase/writeback。**
   - 协议：typed `EvalRequest`（opPlan + materializedParams + **sourceToken
     {changesetId, journalSeq, sessionId, branchId}** + **command{opId,
     baseRevision, groupId, actor}** + config + queryResolutionDigest +
     resolvedRefs + inputArtifactLocators + per-artifact topology id-map +
     evalEnvelope）→ GS 在 `GeometryContext` 内执行（per-op savepoint）→
     返回 artifact manifests + entity provenance + `OpResult`（回显 sourceToken/
     command/config/digest）；**MS 在写回事务内重查当前 token + 写租约 +
     resolution digest，一致才写回（只写脏端口），不一致零写入**。
   - GS 是**纯函数式求值器**：输入 = 参数 + 已解析引用 + 输入 artifact，
     输出 = 新 artifact；不持有 briefcase handle、不回调、不依赖文档会话生命
     周期（这是 WP-18 验收的硬条件）。
   - **角色分离**：唯一可写 MS、GS kernel worker、专用 Slvs worker（不得并入
     通用 GS worker，ADR-G2-06）、未来 per-document actor（ADR-G0-09 前提不变，
     不由 GS 池替代）。
   - 崩溃隔离复用既有 solver worker 的进程隔离模式（typed IPC、watchdog、
     结构化 crash receipt、重启退避）；kernel 崩溃只杀一个 worker，op 标记
     fault 并保留 last-healthy。
2. **迁移顺序**：先 in-MS 模块（同接口、纯重构，强制第一步），再进程池
   （仅 transport 变化）；**明确拒绝 worker-threads-only 作为崩溃隔离**（native
   abort/SEH 跨线程同样杀进程）；全远程服务只作 scale-out 备选，协议保持
   transport-agnostic。若需要 in-process 预览快速通道，必须是 Owner 批准的
   显式例外（会重新打开交互路径的 SEH 爆炸半径）。
3. **Query 解析边界（两层）**：MS 只解析**文档/会话锚点级**引用（外部 body/
   草图/平面/mate connector）为 `{PersistentRef[], diagnostics}` 后随请求下发；
   **op 计划内部产生的查询**（`qCreatedBy`/`qSplitBy`/`trackThroughMerge`，依赖
   同一计划内前一个 op 生成的实体）由 **GS 在自己被下发的 GeometryContext/
   id-map 上求值，不回调**——这些实体在 MS 解析时根本不存在。备选：MS 把多 op
   计划拆成逐 op 请求并自行编排。验收必须含“同一计划内 op2 查询 op1 产出”的
   双 op 用例。前提：每个输出 revision 的 artifact 必须携带 **topology id-map
   snapshot**（kernel 拓扑 id 只在写出后存在），这是 WP-04/04A 与 WP-18 的硬依赖。
4. **Artifact store**：内容寻址 store，后端为 Hub 对象存储（开发用 Azurite/本地
   文件 CAS，同一 locator 接口）；hash 只做完整性/去重/缓存键，BIS 中
   `OutputRef.outputRevision` 仍是逻辑身份；iModel geometry stream 只是当前
   head 的物化投影。GC 按可达 output revision 引用计数 + pin（Named Version/
   checkpoint 可达即 pin）；orphan 清理沿用 owner 审批 + 证据先例；默认拒绝
   跨租户去重。
5. **物化防爆**：每个**逻辑** operation group 只写回**脏端口**，但允许一个
   逻辑组/一张 receipt 包含**多个物理事务**（含 EDE indirect writes，沿用
   ADR-G0-10/ADR-G2-08，**不改成“一组=一个 EditTxn”**）；未变端口不重新
   物化，内容 hash 去重避免重建风暴撑爆 blob store；AT-12 增加
   **bytes-per-changeset 预算**。
6. **预览通道兼容性（限定承诺）**：仅承诺 **TileRpc 通道/DTO 传输兼容**；
   求值迁到 GS 后，预览生产路径变为 GS→MS 预览适配器，必须显式实现并测试
   （源 revision 一致、零写、不依赖 EDE/port graph、延迟有预算），不得笼统
   宣称“预览路径完全不变”。
7. **revision 定义（MAP-I8 落地）**：snapshot token = **{changesetId,
   journalSeq, sessionId, branchId}**（持久层 = changeset id；会话层 = 自上次
   push 起的 command journal 序号）。**token 不是全局单调**：sessionId/branchId
   只提供唯一性标识，不提供时间序；journalSeq 只在其所属 **epoch（同一
   session/branch 且未 rebase）内**可比较；**跨会话/分支必须用 changeset
   祖先关系 + fencing 校验，不能用裸序号比较**。undo/redo/rebase 不得回退序号
   （限 epoch 内）。**依赖顺序**：journalSeq 依赖 command journal（AG4），故须在
   WP-18/WP-11（AG3）之前先交付**最小持久单调 journal sequence（AG2 契约期）**，
   完整 journal 语义 AG4 补齐，否则 snapshot-token 验收推迟 AG4。读一致性不是
   免费：读路径必须 **MVCC/pinned read** 或 **recheck-and-retry** 之一。
   **cache key 用完整求值键**（params/definition/config/kernel/solver/tolerance/
   seed/query-resolution digest/revision），`{token range, port}` 仅作失效辅助
   索引。跨会话/版本读 = changeset id + 只读 briefcase。

### 6.2.5 交互式草图：拖动、诊断、推断（v2.1）

专业级草图不是“批量求解 + 正确”，而是交互正确。v2.1 增加三个此前无人
拥有的能力域：

1. **拖动求解会话（WP-02C）**：鼠标帧率的增量求解通道；warm start 自当前
   解；拖动种子（initialParams）+ dragged-set；欠定时的锚定/最小运动解选择
   与反翻转策略；cancel/deadline；松开才 commit（一次 undo group）；明确的
   交互延迟预算（AT-12 分项）。
2. **DOF 与约束诊断（WP-02D）**：从“过约束一律拒绝”升级为 **accept-as-
   driven + 逐约束诊断**（failed/redundant 列表、conflictingRank 真实排序）；
   constraint manager / profile inspector 契约（DOF 可视化、冲突定位、冗余
   显式处理）；`SketchSolveResult` 的 under/over/failed 必须驱动 UI 状态，
   而不是只进日志。
3. **自动推断引擎（WP-02E）**：绘制期几何推断（H/V/midpoint/parallel/
   coincident/tangent、quadrant、Use/Intersection）、抑制键规则；推断出的
   约束必须**带 provenance 持久化**（origin=constructor + groupId/sourceOpId），
   不得每版重猜。
4. **子元素绑定持久化（WP-02A 强制项）**：约束创建时即持久 endpoint/side/
   role（弧端点、切点侧、偏移侧）；**禁止 solve 时 nearest-point 重绑**——
   这是与 W4 同族的静默改指风险。
5. **约束 catalog 对照（WP-02A 验收）**：按规格 §3.5.2 全表 16 行手工约束
   （coincident/concentric/curvature/equal/fix/flow/horizontal/midpoint/
   normal/parallel/perpendicular/pierce/symmetric/tangent/vertical/dimension）
   + 尺寸子族（水平/竖直/最小距/角度/直径/半径/**弧长**/**样条点距**/
   **草图到平面**/**中心线**）+ continuity G1/G2/G3；当前 19 kind 与 Onshape
   不是 1:1，缺 normal/curvature/flow/pierce-as-constraint 等，offset/mirror/
   slotWidth 是工具派生复合，必须在 catalog 里明确分层，不得混入手工约束表。
6. **求解器中立 IR（WP-02B 硬边界）**：实体 kind + 参数化（非 libslvs
   handle）、(vertex, role) 引用、约束 kind/role/value/driven/continuity/
   origin/group、带单位/公差类的尺寸值、拖动种子 + dragged-set、tolerance/
   迭代预算/deadline；结果含状态分类/DOF/failed+redundant ids/residual/
   iterations/backend id+version/solvedHash。**SLVS 专有物（常量、handle、
   workplane、首点锚定语义）不得越过 backend 边界**——否则未来绳墨不可换。

### 6.2.6 自定义特征策略（v2.1 MAP-D16）

- **路线：recipe SDK**——FeatureDefinition 的一种 `origin: recipe` 形态：
  版本化、schema 校验的**已注册 op/feature 声明式组合** + params/expressions/
  QuerySpec + 声明输出端口；不含任意代码；求值走与内建 feature 完全相同的
  OpPlan/GeometryService 路径。
- **AI agent 是一等 recipe 作者**：agent 生成的 plan JSON 与 recipe 是同一种
  制品，都过 registry 校验 + HITL；否则“自定义特征”只是一次性 agent 转录，
  不可复用/不可版本化/不可分享。
- **结构式沙箱**：recipe 作用域内**不存在** kernel/DB/network handle，只能经
  OpPlan SPI 调用 registry 发布的 op——隔离是结构保证，不是 VM。
- **provenance 字段（AG2 契约，后补即单行道）**：`origin: builtin | recipe |
  agent | external`、`authorRef`、`signature/trustLevel`、`recipeHash`。
- **FeatureScript 级语言平台**（parser/VM/IDE/版本化 import/安全沙箱）显式
  后置为可选 1D 轨道，须 Owner 单独决策（与既有 D1-2 排除一致）；不因为
  “像 Onshape”就把语言平台塞进 AG0–AG7。
- **范围说明（必须显式）**：recipe SDK 属于 custom-feature 能力，而 D1-2 同时
  排除 FeatureScript 与 Custom Features，因此 **recipe 作为产品能力须 Owner
  显式修订 D1-2**；获批前只做内部 FeatureDefinition/契约设计，用户/agent
  自定义 recipe 的产品化推迟到获批轨道。
- 安装/更新 recipe 是经 WP-10 envelope 的文档动作；外部/签名定义的分享 ACL
  后置。

### 6.2.7 装配边界与 mate connector 身份（v2.1 MAP-D17）

- **mate connector 是 Part Studio 一等输出实体**：body kind = mateConnector
  的普通 feature 产出，身份 = OutputRef + BodyId + owner/attachTo query
  lineage（op 规格 B.12 的 owner/attachTo 本就是 Query，复用 WP-06C，无新
  机制）。它附着 owner 刚体进入装配，支持 realign/move/flip。
- **为什么现在就要**：Part Studio 规格里 **15+ 接口消费 MateConnectorRef**
  （extrude direction/startOffset、revolve axis、hole positions、draft neutral
  plane、mirror plane、split tool、transform-by-mate-connectors、plane offset、
  flange endRef、circular pattern axis、trim_curve 等）；若等 AG6 装配工作再
  补身份，122 registry 里这些接口全部二次迁移——正是 §5 单行道要防的模式。
  规格的 `MateConnectorRef = { id: string }` 是裸 id，必须升级为完整引用，
  不得照搬。
- **后置到 AG6（WP-12B/16）**：实例变换模型与 occurrence placement；
  `MateDefinition`（两个 OccurrencePath 限定的 connector ref + 类型 + DOF 集
  + offset/limits）；mate solver 独立 ADR——**solver-neutral 3D 约束 IR，
  版本化 envelope/seed/tolerance/fail-closed，绝不复用 2D 草图求解器**；
  装配 pattern/Group/Replicate/Named Positions；BOM 读模型；in-context 编辑。
- **Derived/跨上下文**：`opMergeContexts` + trackThroughMerge 是 Derived 与
  装配插入共用的跨上下文身份机制，归 WP-04A/12B。

### 6.2.8 协同演进路线（v2.1 MAP-D18）

- **v1 = 单写者 + 多读者**（既有 Owner D1-4，不改）；v1.x = presence/comments
  （独立协同服务，**零写入 BIS 几何事务**，以 read-purity 测试强制）；
  多写者只走 **server-authoritative 有序 op stream + per-user undo**（明确
  **排除 OT/CRDT**：求值是 kernel 绑定的有状态过程，OT/CRDT 与几何求值不
  兼容）；branch/merge 属版本图/PDM 邻域，AG6 后另立 ADR。
- **WP-10 现在预留**：
  1. **per-op domain events**：每个已提交命令发出有序、actor 归因的事件
     （opId、baseRevision→resultRevision、受影响 FeatureId/OutputRef 集）——
     未来 presence/sync 与“他人编辑实时可见”的通道；
  2. **注释/批注锚点契约**：锚点 = FeatureId/EntityRef/OutputRef（WP-02/04
     稳定身份），**绝不按显示行号**；重建后无法解析的锚点降级为 orphaned
     并 fail-closed；
  3. **租约交接也是 journaled command**（actor A→B），多写者未来只改准入
     控制，不改 journal 格式；
  4. **presence 通道边界**：presence/comments 走独立服务/通道，与几何事务
     零耦合。
- 前提不变：会话隔离 + 账本/checkpoint + ACL/归因未证据闭环前，不承诺任何
  多用户编辑。**范围说明**：D1-4 同样把 presence/comments/实时协同排除出
  Phase 1，因此 **presence/comments 的实现须另一次 Owner 决定**；本计划只
  预留 journal/事件/锚点，不默认放开实现。

### 6.2.9 Part 元数据与 BOM 就绪（v2.1）

WP-06G 从“仅分类”升级为**契约交付**（实现仍后置 AG6/AG7）：

- **PartProperties 记录绑定 PartId**（绝不绑 BodyRef/ECInstanceId）；配置解析
  后的值以类似 `FeatureTreeEntry.properties` 的投影提供；cut list 生成的
  composite part 有独立 part 身份。
- **属性 schema 版本化**：属性定义（name/type/unit/enum/scope）与 paramsVersion
  同纪律；custom table 即用户自定义属性 schema，复用同一机制；未知高版本
  fail-closed。
- **材料 = 版本化材料库引用**（libraryId + version），不是字符串——质量/BOM
  汇总依赖密度，自由字符串使金标质量不可审计。
- **外观拆分**：assignment（PartId → 颜色/纹理/透明度引用）是模型元数据；
  渲染是 projection plane 的事。当前 session-only 前端状态不得固化进契约。
- **pattern 属性复制语义**：opPattern `copyPropertiesAndAttributes` 默认 true
  → WP-07 的 pattern instance path 必须定义属性继承（默认继承 seed，实例级
  覆盖经 instance path 寻址）；后补 = BOM 数量静默错。
- **BOM 最小字段集（消费契约）**：part number/name/description/material ref/
  quantity source（occurrence count，AG6）/revision（PDM 域）；全部配置解析、
  **只读 valid output revision**。
- 后置：材料库内容/编辑器、外观编辑器、custom/hole/inspection/cut-list 表 UI、
  BOM 服务、configured-properties UI。

### 6.2.10 工程图/PMI 锚点与可视化契约（v2.1 MAP-D19）

- **Drawing 域适配验证**：Drawing = 独立 typed tab（WP-12A 已留 stub）+ 自身
  definition 记录；视图/尺寸消费 **pin 的精确 output revision**（把 AT-09 的
  exact-target 规则扩展到第二个消费域）；2D 显示走 projection plane。四平面
  模型不需要为 Drawing 返工。
- **全平台唯一共享 Tolerance DTO**：规格 §2.5.6 的接口（precision 0–6/
  workspace、11 种类型、fit 的 standard/hole/shaft class）是**唯一**版本化
  契约，草图尺寸（WP-06E）、未来 drawing 尺寸、PMI 三方共用；三方各造枚举
  将不可合并。
- **PMI/MBD 分类**：PMI 标注 = 独立 metadata/annotation 记录，锚点 =
  TopologyRef + tolerance 对象；不是 feature params、不是 JsonProperties 堆砌；
  渲染走 projection plane；锚点有效性沿用 0/1/>1 fail-closed。
- **v1.x vs later**：typed tab + 只读 2D 显示 + 锚点/公差契约属 v1.x；自动
  视图/HLR/剖面/GD&T/表格/DWT/DWG/DXF/PDF 导出与 PMI 编辑全部后置，各自
  ADR + HLR spike + 格式许可裁决；禁止用 facet 剪影/截图伪造工程图。
- **可视化契约（WP-07/13 artifact 元数据小修订）**：
  1. 每个物化几何 artifact 携带**网格化参数（chord/angle tolerance）+ 源
     output revision**——显示质量可诊断，测量/质量/导出金标路径永不依赖
     渲染公差；
  2. 边多段线携带 op/modeling 层给出的**边分类（sharp/tangent/silhouette）**——
     tangent-edge 显示模式将来是视图标志选择，而不是渲染器按 facet 邻接
     猜测（解析面上重推边分类是已证的错误源）。
- 剖切/爆炸图/LOD/PBR/DanQing 各自 ADR 后置；渲染始终是 projection plane，
  不需要建模权威改动。

### 6.2.11 文件互操作与导入身份（v2.1 MAP-D20）

- **互操作 = job plane 翻译 + modeling plane 导入 op + document plane artifact**：
  长转换绝不在 MS 会话事件循环中执行（quota/timeout/cancel/idempotency/audit
  齐备的 ImportExportJob）；导出只读 valid output revision。
- **首日格式分级**：**STEP AP203/AP214 导入+导出、STL 导出、DXF 2D 导入+
  导出、图片导入、CSV 变量 = 商用首日硬需求**（供应商给 STEP、切割要 DXF、
  打印要 STL）；mesh 导入/Parasolid XT/IGES 随后；DWG/PDF 属 drawing 域另
  行许可决策。**范围说明**：“STEP 商用首日硬需求”是**产品范围承诺**，须显式
  修订 D1-2/ADR-G0-07 范围；在 Legal 批准前**不得排期实现或接线**，当前仅
  做**可逆的**法务/采购评估与契约设计。
- **STEP 路线双轨并行评估**：(a) ACIS InterOp 许可证谈判（当前 blocked-license，
  书面法务结论前禁止接线）与 (c) 商业 SDK（HOOPS Exchange/CAD Exchanger 类）
  评估并行推进，按成本/鲁棒性/战略匹配选其一；(b) OCCT 翻译服务作商业失败时
  的 fallback（其许可证义务必须经 Legal 确认，不得自行断言兼容）；(d) 自研
  STEP reader 只作 TrueForm 长期战略投入（诚实量级：parser 数月、生产级鲁棒
  性是多人年，生态脏文件是主战场）。
- **导入几何的身份**：import 是 ordered history 中的 **import feature/leaf**
  （undo/rollback 有效），`origin:"imported"` provenance 全链贯通；导入时对
  导入体**重生成平台持久 ID**，之后与普通 body 一样参与 Query/TopologyRef；
  mesh 保持 `geometryKind: mesh`，禁止伪装 BRep 化。
- **re-import/update**：同源文件更新 = import feature 的新 revision，必须驱动
  稳定 ID 重映射——骑在 MAP-D2 命名服务上，不得靠签名猜测；故 import 实现
  不得早于 AG1 身份设施（WP-21 依赖 AG1/AG3）。
- **翻译器可替换**：翻译是版本化、可替换的 job-plane 后端，位于 solver/kernel
  中立的 IO SPI 之后（与 MAP-D9 的 op 级能力模型同构），ACIS InterOp ↔ OCCT
  ↔ 商业 SDK 可换而不迁移模型。

### 6.3 设计事实 vs 派生 artifact

- 设计记录：`params` + identity + refs + order/history + config intent；
- 求值结果：immutable artifact（design hash + config + kernel + solver + version +
  seed/tolerance 作为缓存/完整性键），带逻辑 `revision/validity/fault`；**hash
  不是输出身份**，不得替代 `OutputRef.outputRevision`；
- BIS body 是 projection/reference，不是可变事实；大 BRep/网格/求解缓存放
  artifact store，按批物化回 iModel/viewer；
- 下游只能消费 `valid` 的 output revision；stale/faulted 必须阻断 BOM/导出/装配/AI；
- 失败保留 last-healthy 但标记 fault，不能 `ok:true` 假装成功。

### 6.4 契约注册表

- **Part Studio interface registry**：`interfaceId`（Onshape 页面路径）、family/
  variant、availability、target DTO、`paramsVersion`、ports、field metadata、
  defaults + evidence（doc-explicit/doc-implied/live-required/needs-review）、
  acceptance、migration、contract hash；122 行先去重/对账，再绑定实现；
- **FeatureDefinition**：interfaceId/version、条件 schema/判别 union、input
  QuerySpec、output ports/body-set、UI schema、evaluator SPI、conformance；
  `FeatureInstance` 存 interfaceId/version/params/queries/config/suppressed/
  name/historyPosition，不复制 definition 行为；
- **OpDefinition**：opType/version、输入 `Context`/`Id`/`Query`/`ValueWithUnits`/
  `Transform`/`Plane`/`Line`、条件必填、output kinds、failure/partial、kernel
  capability；op registry 是单一来源，feature definition 组合 op；
- 通用参数代数：`ValueWithUnits`/`ExprWithUnits`/`Tolerance`/`SelectionSpec`/
  引用 lattice；每 feature/sketch 有 `paramsVersion`，每 definition 有独立
  `definitionVersion`；
- 严格 unknown-key 策略；旧 reader 显式只读降级，未知高版本 fail-closed；
- 每类型 `(from→to)` migration 注册、旧 fixture、dry-run/rollback；
- `FeatureTreeEntry` 带 inputs/outputs/ports/historyPosition/fault/diagnostics；
- `FeatureOp`（命令 envelope）带 opId/baseRevision/idempotency/actor/config/receipt；
- 单一来源不等于单一 god schema：family contract + op/feature/UI extension，
  生成适配器而不是手写所有消费者。

### 6.5 执行器/历史

- **用户可见历史是线性 feature list**（`historyPosition`），依赖是底层 DAG；
  reorder 必须依赖合法（不允许任意拓扑重排）；display order 与 history 分离；
- **GeometryService + GeometryContext + OpRegistry**：feature evaluator 只产生
  OpPlan 并调用 op；op 在 context 内执行，带 savepoint/失败回滚/显式 partial；
  一个 feature 可调用 1..N op，一个 op 可被多个 feature 复用；
- 每节点 typed inputs/outputs/ports；条件端口；每端口单生产者；输出同时有
  body-set/port 级和 entity 级（created/modified/consumed/creatorOpId/
  split side/instanceName）；
- body kind（solid/sheet/wire/curve/point/plane/mate connector/composite）与
  create/modify/consume/keep/merge；split/mirror/pattern/composite 多输出；
- 任意中间 insert/delete/reorder/rollback（依赖合法）；suppression 级联/
  paused regeneration；变量/查询变量/derived/composite 是树行；
- 直接编辑通过 op 并写历史（direct feature record），不得旁路 journal；
- preview/commit 共享 validate→plan；op receipt 聚合；partial/failed 不得伪装
  `ok:true`；失败事务零部分修改，显示可保留 last-healthy 但阻断消费；
- 无隐藏 cache 读；pattern/mirror/endVertexRef/Derived 是显式边/context 关系；
- 增量调度 + 冷开确定 + 异步/隔离 GeometryService/kernel/solver + 取消/预算；
- 性能是架构属性：1k feature/5k constraint、artifact GC、批量物化、p50/p95
  预算在 AG3 进入验收，不得留到最后调优。

### 6.6 Undo/命令/缓存

- 三个概念分开：**durable command/change record**（审计/幂等/重放）、
  **session undo stack**（用户 undo/redo）、**durable changeset/version**（文档
  历史）；应用级 operation journal 是用户可见 undo 权威，native tx 只是物理
  实现；不能把三者合成一个 OpLog；
- 一个用户动作=一个 group；一次对话框 accept/cancel=一个 group；内部 init/
  warm/rebuild/migration 不上用户栈；
- push/autosave 是显式边界；跨 push 不能承诺 session undo，只能 forward-revert/
  new-version；
- 直接编辑（Move/Delete/Replace Face、Modify Fillet、Offset Face、Flip）与
  参数化写共享同一 journal/undo/审计；preview 零副作用；
- cache key 含 paramsVersion/definitionVersion/config/revision/kernel/solver/
  query resolution；per-key eviction/GC；
- Agent/MCP 与人类共用 envelope：opId/idempotency/baseRevision/HITL/receipt/audit；
  批量操作逐项报告，禁止整批假成功。

### 6.7 数据/配置/引用

- typed tabs（Part Studio/Variable Studio，Assembly/Drawing 预留）+ `listTabs`；
- workspace/version graph；版本 pin/read-only exact target，不回退 head；
- **config definitions**：configuration properties、per-feature configure
  （suppress/param/list）、variable overrides、configured properties、visibility
  conditions、input propagation；`ConfigContext` 只是“选中值”，定义/规则是
  Part Studio 事实；两者都进 command/eval/cache/tree/BOM/MCP；
- 变量/查询变量是 history 行；Variable Studio 插入/版本 pin/measured/CSV；
- 同文档 refs 先；跨文档 DocumentRef/version/config pin/Where Used/delete
  protection 的**契约**在 WP-12A/12B（AG2/AG6）定义（MAP-I14 P0），**实现**在
  AG6；不能把“预留”当作无需契约；
- Part/occurrence/body/body-set 生命周期成为 typed 对象，不再只在 JSON 标记；
  `PartRef` 与 `BodyRef` 分开，composite part 有独立身份；
- 122 interface registry 与 feature/op contracts 是数据面可见性的来源，不得用
  label/partition 发现工作区。

### 6.8 内核/求解器

- solver/kernel capability/serialization contract 版本化，**契约在 op 层**，
  feature 不得看到 kernel 类型；
- GeometryContext 每求值一个 kernel session；每 op 一个 savepoint；失败回滚/
  partial 由 op result 表达；
- eval envelope 记录 solver/kernel ID/version + 分离的容差/种子：
  `kernelTolerance/kernelSeed`、`solverLengthTolerance`、`solverAngleTolerance`、
  `solverSeed`、`modelingToleranceDigest`（建模公差摘要，与求解/内核容差分离）；
- 双后端 conformance + differential tests 以 op/family 为单位；升级是显式
  regenerate/revalidate/remap；
- BRepData 带 format/kernel/writer/min-reader；旧 ACIS 默认，未知 tag fail-closed；
- TrueForm 接入前必须证明 SAB/双后端/迁移/回滚，不阻塞当前 ACIS 基线；
- **EDE 只做可选 storage/notification adapter，不是 projection，也不做
  feature/op 执行器或第二套 dirtiness/undo 权威**；projection 由 viewer/
  materialized geometry 负责；一个 evaluator，legacy/plan-gated/EDE 三路径在
  AG3 收敛；
- libslvs/GPL 的内部使用边界继续按 N7/D28；任何分发前重新 Legal。

---

## 7. 核心不变量（合并后）

| ID | 不变量 | 强制方式 | 级别 |
|---|---|---|---|
| **MAP-I1** | 每域一个版本化 design record；派生 output immutable + 逻辑 revision（content hash 只做缓存/校验）；无派生事实源 | design/eval 分离测试；read 零写；output provenance | P0 |
| **MAP-I2** | 每个持久引用是 name；无局部 int/数组下标/面积顺序/裸内核 handle | adversarial identity corpus；0 silent retarget | P0 |
| **MAP-I3** | 每个 mutation 是带 opId/baseRevision/actor/config 的 command；重试幂等 | replay/retry/stale-base 测试 | P0 |
| **MAP-I4** | evaluator 是 ordered history + 依赖 DAG（用户可见线性、依赖合法）；typed ports/body-set；无隐藏 cache 读 | dirty closure/cycle/port producer；非法 reorder；hidden-read 负例 | P0 |
| **MAP-I5** | output/body-set/part identity 带 revision；下游绑定具体 output/port/body-set | 多输出/消费/失效测试 | P0 |
| **MAP-I6** | config 是一等上下文，贯穿 command/eval/cache/ref/tree/BOM/MCP | config override/stale-cache/cleanup 测试 | P0（契约为 P0） |
| **MAP-I7** | 契约可组合、版本化、可迁移；unknown 高版本 fail-closed | manifest hash/migration/fixture/N-1 | P0 |
| **MAP-I8** | 读是 snapshot-consistent；树/body-set/sketch/config/refs 同一 revision；SelectionRef 有域/作用域 | revision equality/read purity/selection negative | P0 |
| **MAP-I9** | durable command、session undo、changeset 三者分离；一个用户动作=一个 group；push 不破坏语义 | multi-txn group/push/agent batch | P0 |
| **MAP-I10** | solver/kernel 可替换、provenance 可追溯；拓扑可 remap 或 fail-closed | dual-backend/version pin/upgrade | P1 |
| **MAP-I11** | 规模预算是架构属性 | 1k feature/5k constraint benchmark | P1 |
| **MAP-I12** | 迁移/restore 有 dry-run/verify/rollback；无 schema downgrade | old fixture/restore matrix | P0 |
| **MAP-I13** | 命令结果区分 accepted/committed/regenerated；preview 与 commit 共享 validate→plan；preview 零副作用；事务失败零部分修改；OpResult.partial 仅为求值期诊断/非持久，除非显式 savepoint commit 并标记 partial/阻断下游；rebuild 失败持久 fault/diagnostic 并阻断消费 | preview/commit parity；`ok` vs `status/fault`；zero-write；partial 可消费性负例 | P0 |
| **MAP-I14** | 跨文档/版本/配置引用有 DocumentRef/WorkspaceRef/VersionRef/ConfigContext/OccurrencePath；无 head fallback；Where Used/delete protection | reference resolver negative；version/config pin；occurrence selection | P0（契约） |
| **MAP-I15** | 所有写/Agent 入口有身份/授权/审计/quota/HITL；Agent 与人类共用权限边界 | authorization/audit/quota/HITL negative tests | P0（安全）；规模 P2 |
| **MAP-I16** | 草图域完整：13 类实体、SketchVertex、construction/reference/annotation、约束 catalog/binding/provenance、DOF/solve result、SketchOutput；无有效 solve 不得消费 | 13-kind corpus；构造排除/开闭/自交/嵌套；DOF/over/under/failed；solve 复现 | P0 |
| **MAP-I17** | 每个数值/尺寸是带单位/量纲的表达式或 quantity；变量/查询变量是 history 行；表达式失败 fail-closed | 单位/量纲/函数矩阵；变量顺序/循环/重复/measured/CSV；无 0 回退 | P0 |
| **MAP-I18** | 每个选择/几何输入是 `QuerySpec`/`SelectionSpec`（含 filter/min/max/mode/order/propagation），在 revision/config 上解析为 resolved/ambiguous/stale/unsupported；无隐式集合 | qCreatedBy/qSplitBy/owner/adjacent/tangent/union/intersect/subtract；有序 Loft/Boundary/pattern；Create Selection；Query Variable | P0 |
| **MAP-I19** | 每个 feature 是 versioned FeatureDefinition + FeatureInstance；evaluator 只调用 GeometryOp SPI；op 有 version/OpResult/partial/provenance；direct edit 同路径入历史 | feature→N op；op registry/conformance；no direct kernel；partial/consume/keep；direct edit undo | P0 |
| **MAP-I20** | body/part 是 set 与生命周期（solid/sheet/wire/curve/point/plane/composite），create/modify/consume/keep/merge/split/pattern 有显式 lineage；`BodyId`/`PartId` 与 `ECInstanceId` 解耦 | body kind transition；tool consumption；pattern instance path；composite/part；copy/fork/restore remap | P0 |
| **MAP-I21** | 只有一个 evaluator；EDE 只做可选 storage/notification adapter，不是 projection，也不做执行/dirtiness/undo 权威；durable command、session undo、changeset 三者分离 | legacy/plan-gated/EDE 收敛；preview 零写；push 边界；direct edit/sketch/dialog 同 journal | P0 |
| **MAP-I22** | 草图交互是一等能力：拖动增量求解会话（warm start/锚定/最小运动/松开一次 undo）、accept-as-driven + 逐约束诊断、推断约束带 provenance 持久；子元素绑定创建时持久，禁止 nearest-point 重绑 | drag 会话/延迟预算；过约束诊断 UX；推断 round-trip；绑定重放 | P0 |
| **MAP-I23** | 导入是 history 中的 import feature + `origin:"imported"` provenance；导入体重生成持久 ID；mesh 不伪装 BRep；翻译是 job-plane 版本化可替换后端，不进 MS 事件循环；导出只读 valid revision | import feature undo/rollback；re-import remap；mesh 类型保真；job quota/audit；blocked-license fail-closed | P0（首日 STEP 路线须先定） |
| **MAP-I24** | mate connector 是 Part Studio 一等输出实体（OutputRef + owner/attachTo query lineage），身份在 AG1/AG2 冻结；mates/3D solver/Assembly UI 后置且独立 3D 契约 | ≥3 消费接口（mirror plane/pattern axis/extrude direction）round-trip；copy/fork/restore remap | P0（契约） |
| **MAP-I25** | 自定义特征 = recipe SDK（注册 op 声明式组合 + version pin + origin/trust/recipeHash）；结构式沙箱（无 kernel/DB/network handle）；AI agent 与 recipe 同一制品、同过 registry 校验 + HITL | ≥3 op recipe 与内建 feature 的 preview/commit/undo/receipt 一致；未知 op fail-closed | P1（契约在 AG2 冻结） |
| **MAP-I26** | 快照 revision = {changesetId, journalSeq, sessionId, branchId}（最小单调 journal seq 在 AG3 前交付，undo/redo/rebase 不回退）；Modeling plane 不持 briefcase handle；MS 解析文档锚点、GS 求值 op 内查询；写回带 sourceToken+baseRevision 并事务内重查；artifact 走 CAS + 脏端口物化 + bytes/changeset 预算 | snapshot token 一致性/MVCC 或 recheck 负例；stale 写回拒绝；GS 无回调证明；crash 只杀 worker；物化字节预算 | P0 |
| **MAP-I27** | PartProperties 绑 PartId、材料=版本化库引用、pattern 属性复制经 instance path；尺寸/PMI 锚点 = TopologyRef + 全平台唯一 Tolerance DTO；drawing pin 精确 revision；artifact 携带网格化参数与边分类 | Part 属性在 split/pattern/config 下不串；Tolerance 三域同源；渲染公差不入测量/质量/导出金标 | P1（契约） |
| **MAP-I28** | 协同分阶段：v1 单写者多读者；presence/comments 独立服务零几何写；多写者仅 server-authoritative op stream（排除 OT/CRDT）；journal 预留 per-op events/锚点/租约交接 | per-op event 有序归因；锚点跨重建或 orphaned；presence 零几何写证明；交接 undo-safe | P1（WP-10 预留为 P0 契约） |

---

## 8. MAP 阶段（Correctness Gates，不是商业 Gate）

> **AG0–AG5 期间冻结特征广度**：只做架构、迁移、harness、原型；不新增
> FeatureType/草图画图工具/Assembly/PDM UI。AG6 才开域，AG7 才开广度。

| 阶段 | 目标 | 关键工作 | 退出条件 | 粗略投入 |
|---|---|---|---|---:|
| **AG0 Charter/决策** | 冻结范围/不变量/owner/one-way-door | MAP-D1..D15 决策、ADR/AIRR、harness 骨架、旧文档清单、122 registry schema、§3.12.23 冲突/未生成 JSON 清单 | 所有 P0 不变量有 owner + harness 骨架；决策/ADR 范围批准；registry schema 可生成；无未决致命冲突；不写产品代码。完整 harness/122 行归 AG1/AG2 | 4–5 周，2–3 FTE |
| **AG1 Identity/Sketch/Query Foundation** | 身份 + 草图域 + 查询骨架 | sketch 13 实体/vertex/constraint/binding、SketchSolveResult/SketchOutput；RegionRef/resolver；TopologyRef/body-set/output/part；QuerySpec 骨架；草图编辑依赖索引/preflight；迁移/dual-read；W4 corpus | 0 silent retarget；构造/profile 负例；DOF/over/under/failed；symmetric/split/merge/boolean/reorder/cold-open exact 或书面 fail-closed；新写只用稳定 ref | 24–34 周，5–7 FTE |
| **AG2 Authoring/Contract/Data Foundation** | 参数/选择/feature definition/接口契约与文档身份 | 122 registry；单位/表达式/变量/查询变量/tolerance；Query/Selection；FeatureDefinition/OpDefinition；UI/dialog contract；per-family schema/migrations；paramsVersion；typed tab/version/ref；config definitions；旧 fixture；N-1 | 每个数值/选择字段走通用代数；新增 family 只加 definition/op/extension；registry 单源；旧文档可读；迁移/回滚 | 24–34 周，6–8 FTE |
| **AG3 GeometryService/History/Ports** | 把线性执行器变成 op 驱动的可编辑历史 | GeometryService/GeometryContext/OpRegistry/OpPlan；QueryEngine；ports/body-set/entity outputs；ordered history/insert/delete/reorder/rollback/suppression；direct edit；preview/commit receipts；snapshot reads；artifact store/GC；200/1000 benchmark | 双端口下游消费；中间历史编辑；op partial/consume/kind transition；真实 rollback；fault/validity；无隐藏读；规模记录 | 24–34 周，6–8 FTE |
| **AG4 Command/Undo/Concurrency** | 统一用户/Agent 历史 | durable command log vs session undo vs changeset；dialog group；push/pull 边界；snapshot API；batch/agent envelope；direct edit/sketch 同 journal；N-1 兼容 | 一次 accept/cancel=一 undo；push 不销毁；重试幂等；stale base 拒绝；batch 原子/显式 partial | 8–12 周，4–5 FTE（设计可在 AG3 并行；实现依赖 WP-09） |
| **AG5 Replaceability** | solver/kernel 可替换（op 级） | 语义 IR/ABI；op-level kernel capability/serialization；eval envelope；conformance/differential；topology/region remap；upgrade workflow；isolation/perf | 单后端 version-pin/remap + 未支持 capability fail-closed；**仅当命名第二后端可用时**才要求两后端显式差异；无 backend 类型上漏 | 12–18 周，4–6 FTE + native |
| **AG6 Domain Extensions** | 配置/引用/装配/AI 前置 | config definitions 全链（configured properties/visibility/input propagation）；DocumentRef/WorkspaceRef/OccurrencePath/PartId；assembly boundary/BOM；agent plan/session/quota/HITL/audit；MCP generation；含各 WP 的 UI/集成/验证 | 一个 config override 端到端；一个 pinned version/config instance；一个 agent batch 幂等/undo/audit；无 head fallback | 24–36 周，6–8 FTE；含 UI/集成/验证额外开销 |
| **AG7 Breadth/1C** | 全量特征族与 1C 广度 | 使用 AG2 已冻结的 feature-family/op SDK；曲面/曲线；钣金/框架/Flex；MBD/PMI/材料/表格；性能/迁移/证据 | 每族 contract+conformance+旧 fixture+性能；新增族不需改架构 | 持续；**代表性 1C 试点（WP-17）可在 AG6 并行，AG7 只是全量广度** |

**WP→AG 映射**：AG1 = WP-02/02A/02B/02C/02D/02E/03/04/05（含 QuerySpec 骨架）
+ **WP-06B/06E 的契约**（v2.1 上移：尺寸单位/表达式/公差与求解器契约同批评审）；
AG2 = WP-06/
06A–06G/12A/14/19；AG3 = WP-04A/07/08/09/11/18/21；AG4 = WP-10（含协同预留）；
AG5 = WP-13（含内核高风险家族 spike 序列）；AG6 = WP-12B/16/22/23；
AG7 = WP-17 的全量扩展；WP-20 在 AG2 registry 后启动，
贯穿 AG3–AG7；WP-00/01/15 为贯穿治理/harness/证据。WP-17 的代表性 pilot 可与
AG6 并行，但不是 AG7 全量广度。

**关键路径**：AG0 → AG1（身份+草图域+Query 骨架）→ AG2（参数/选择/feature
definition/op 契约+registry）→ AG3（GeometryService/op runtime/ordered
history/ports）→ AG4；AG5 依赖 AG1/AG3/06F；AG6 依赖 AG3/AG4/AG5；AG7 依赖
AG1–AG6。AG4 只可与 AG3 做**设计与 harness 并行**，不能把 command/undo 实现
提前到 history/ports 之前。

**投入量级**（provisional，不是承诺；v2.1 再校准）：

> 口径：**engineer-months 是净工程投入估算**；核心 7–9 FTE × 26–36 个月 =
> **182–324 FTE-months 毛容量**，含 AG6 后 8–10 FTE × 30–42 个月 =
> **240–420 FTE-months 毛容量**；都不是同一口径。差额来自 ramp、评审/
> 验证/harness、等待/并行空档、非工程开销；不要把净 EM 直接除以 FTE 得到
> 日历月。新增 WP 的毛量与实际可并行度必须在 AG0 重估。

- 核心架构闭环（AG0–AG5，不含 AG6/1C 域广度）：约 **155–250 engineer-months**
  （v2.1 新增拖动/诊断/推断、内核高风险 spike 族、GeometryService 进程池、
  参数契约上移评审成本）；7–9 FTE 约 **26–36 个月**（毛容量）；
- 加 AG6（config/reference/assembly/AI 前置 + recipe/presence 契约，含 UI/
  集成/验证）：约 **+40–65 engineer-months**；AG6 自身 24–36 周 × 6–8 FTE
  ≈ 33–66 PM，其余为 WP-15/20/22/23 证据/集成开销；总计约
  **195–315 engineer-months**，8–10 FTE 约 **30–42 个月**（毛容量）；
- 完整 AG7/1C 域广度：另计，不应在核心闭环前启动。
- 3–4 人小团队取上限；7–9 人并行取中下限。现有 8 周/4–8 周计划只适合做决策/切片，
  不足以完成本范围；30/60/90 天只能完成 AG0 + AG1 首批切片，不能宣称 AG1 退出。
  新增预算不是“复杂化”的借口，而是原 MAP 未计入草图域/参数/查询/op/122
  registry/GeometryService/拖动交互/内核高风险族/互操作的必然结果。

---

## 9. 详细工作包（WP）

> 估算是工程量级，不是排期；每个 WP 必须配套 AIRR/ADR、测试、迁移/回滚、文档。
> P0 不变量的 WP 未过，不得开新 feature family。

### WP-00 决策与项目治理

- **范围**：MAP-D1..D15；AG0 charter；one-way-door register；invariant catalog；
  owner/RACI；feature freeze 规则；ADR/AIRR 模板；122 接口 registry 对账与规格
  冲突清单；草图/参数/Query/feature-op 的 ADR 范围。
- **交付**：决策记录、失败判据、回滚、owner、AG0 评审。
- **依赖**：无。
- **验收**：所有 P0 不变量有 owner + harness 骨架；无未决致命冲突；无产品
  代码变更；registry schema 可生成；needs-review 项不被冻结。完整 harness
  由 WP-01 持续建设，122 行 registry 由 WP-06A 在 AG2 完成；都不在 AG0 宣称关闭。
- **估算**：4–5 周，2–3 FTE。

### WP-01 不变量 Harness

- **范围**：identity/contract/execution/history/undo/cache/migration 的可执行 harness；
  预注册负例；失败必须让 harness 红；CI 可运行。
- **交付**：corpus、fixtures、runner、报告格式、stop-the-line 规则。
- **依赖**：WP-00。
- **验收**：已知坏实现失败、参考实现通过；每个 P0 不变量有测试。
- **估算**：2–3 周，2 FTE（持续维护）。

### WP-02 草图实体/约束稳定身份

- **范围**：additive `stableId`；legacy int 双读；copy/mirror/import 重生成；
  entity/constraint 引用迁移；删除/复用/undo/cold-open 防护。
- **交付**：DTO/params/schema/迁移/UI 选择/测试。
- **依赖**：WP-00/01。
- **验收**：ID 复用不改变目标；旧文档可读；0 silent retarget。
- **估算**：4–6 周，3–4 FTE。

### WP-02A Sketch 域契约

- **范围**：13 类实体逐类 schema；`SketchVertexId`（端点/圆心/角点/控制点/
  插值点）；`SketchClass`（normal/construction/reference/annotation）与
  profileEligible；约束 catalog/binding roles/驱动从动/来源 provenance；自动
  约束持久化；草图编辑 trim/extend/split/offset/mirror/pattern/use/intersection
  的 ID create/destroy/remap 规则；**子元素绑定创建时持久**（endpoint/side/
  role，禁止 nearest-point 重绑）；**约束 catalog 对照规格 §3.5.2 全表 16 行
  + 尺寸子族（含弧长/样条点距/草图到平面/中心线）+ continuity G1/G2/G3**。
- **交付**：shared/backend schema、DTO、迁移、UI 选择、conformance corpus。
- **依赖**：WP-02。
- **验收**：13 实体逐类正/负例；构造/参考不入 region；`void` 构造也有稳定
  vertex；删除/复用/copy/mirror/import/undo/cold-open 0 silent retarget；
  catalog 逐行有 conformance case；绑定重放不重指。
- **估算**：6–10 PM。

### WP-02B Sketch 求解契约与确定性

- **范围**：`SketchSolveResult`（solved/under/over/failed、DOF、residual、
  iterations、solverId/version、length/angle tolerance、seed、diagnostics、
  solvedHash/validity）；`SketchOutput`（按 revision 的 entities/vertices/
  curves/regions）；solve 失败/under-constrained 的消费阻断；solver 确定性；
  **求解器中立 IR**（实体 kind + 参数化而非 libslvs handle、(vertex, role)
  引用、约束 kind/role/value/driven/continuity/origin/group、带单位/公差类的
  尺寸值、拖动种子 + dragged-set、tolerance/迭代预算/deadline；SLVS 专有物
  不得越过 backend 边界）。
- **交付**：solver-neutral IR、shared/backend 契约、fixtures、旧库迁移。
- **依赖**：WP-02A + **WP-06B/06E 契约**（尺寸单位/表达式/公差同批评审，
  v2.1 上移）。
- **验收**：同一 design/config/solver 版本/seed 可复现；over/under/failed
  不返回 `ok:true`；下游绑定 sketchRevision；region 不读可变 solved 坐标；
  未来绳墨后端可插拔而 IR 不变。
- **估算**：4–6 PM。

### WP-02C 交互拖动求解会话

- **范围**：拖动会话通道（增量、鼠标帧率）；warm start；initialParams 种子 +
  dragged-set；欠定锚定/最小运动解选择/反翻转；cancel/deadline；松开一次
  undo group；交互延迟预算。
- **交付**：shared drag-session 契约、backend 增量求解通道、前端拖动工具
  集成、延迟基准。
- **依赖**：WP-02B + WP-06B 契约。
- **验收**：拖动不整表覆写、不重排约束；欠定拖动稳定不翻转；松开一次 undo；
  p95 帧内求解预算由 Owner 定并实测。
- **估算**：6–9 PM。

### WP-02D DOF/约束诊断与 Constraint Manager

- **范围**：accept-as-driven 策略（取代过约束一律拒绝）；failed/redundant
  逐约束列表；conflictingRank 真实排序；DOF 可视化；constraint manager/
  profile inspector 契约；under/over/failed 驱动 UI 状态。
- **交付**：诊断 DTO、UI 契约、诊断 fixtures。
- **依赖**：WP-02B。
- **验收**：过约束可接受为 driven 并逐条定位；冗余显式处理不静默；DOF 与
  求解状态一致；诊断与消费几何不分裂。
- **估算**：4–6 PM。

### WP-02E 自动推断引擎

- **范围**：绘制期几何推断（H/V/midpoint/parallel/coincident/tangent、
  quadrant、Use/Intersection）；抑制键规则；推断约束带 provenance 持久化
  （origin=constructor + groupId/sourceOpId）；与 UI/求解器协作。
- **交付**：inference 规则表、UI+solver 协作契约、fixtures。
- **依赖**：WP-02A/02B。
- **验收**：推断约束 round-trip 持久；每版不重猜；抑制键可关；推断不误触。
- **估算**：4–6 PM。

### WP-03 Region 身份与解析器

- **范围**：`RegionId`/signature/identityState；fragment+方向+loop role/构造
  排除；exact resolver；area/centroid/index 禁止回退；FC-A..G fail-closed；
  profile 提取规范（开闭/自交/切向/嵌套孔/文字图片/degenerate）；提取器 spline
  归因修复；对称/多交叉策略。
- **交付**：region DTO、resolver、迁移、W4 全部 corpus、下游 ref。
- **依赖**：WP-02B。
- **验收**：W4 12/12；新 split-by-addition/ID reuse/cross-sketch；ambiguous fail-closed；
  cold-open/undo 稳定；构造/参考/标注不进 profile；开闭/自交/嵌套负例。
- **估算**：6–9 周，3–4 FTE（与 WP-02A 可部分并行）。

### WP-04 特征/拓扑/body/output 身份

- **范围**：Feature.stableId 全路径；TopologyRef envelope；BodyId/PartId/
  BodySet/OutputRef/revision/kind；body lifecycle（create/modify/consume/keep/
  merge/split/pattern/composite）；composite part；FeatureInstanceId（创建时分配，
  instanceIndex 仅非身份元数据）；
  selection refs；ECInstanceId 仅存储句柄；**MateConnectorRef 身份**（一等输出
  实体，OutputRef + owner/attachTo query lineage，copy/fork/restore remap）。
- **交付**：shared/backend/schema/migration；feature refs 使用稳定身份；
  old ECInstanceId 双读；lineage corpus；mate connector 身份契约。
- **依赖**：WP-01/03。
- **验收**：面/边/顶点 0/1/>1 规则；body/part copy/fork/restore/pattern/
  split/merge；下游绑定具体 output revision；`PartRef` 不等于 `BodyRef`；
  mate connector ref 跨 rebuild/undo/cold-open/copy 精确或 fail-closed；
  无裸 `{nodeId,entityId}`/ECInstanceId 新写。
- **估算**：8–11 周，4–5 FTE。

### WP-04A GeometryContext / QueryEngine / OpRegistry

- **范围**：`GeometryContext`（solid/sheet/wire/curve/point/plane/mate connector/
  composite、per-op savepoint、merge/trackThroughMerge）；QueryEngine **runtime**
  （createdBy/splitBy/owner/adjacent/tangent/union/intersect/subtract/ordered；
  静态 `QuerySpec` 契约归 WP-06C）；OpRegistry/OpPlan **runtime**（静态
  `OpDefinition` 归 WP-06F）；`OpResult`（done/partial/failed、created/
  modified/consumed/producedPorts/receipts/diagnostics）；entity provenance；
  body kind/transition、target/tool/keep/consume/grouping。
- **交付**：runtime contract、engine、registry、conformance corpus、schema。
- **依赖**：WP-04/06F（契约先于 runtime）。
- **验收**：qCreatedBy/qSplitBy/owner/adjacent/tangent；有序输入；partial/keep/
  consume；context merge/derived；op 失败 savepoint；无裸 kernel 调用。
- **估算**：10–16 PM。

### WP-05 草图编辑依赖索引/preflight

- **范围**：entity/constraint/region → feature 依赖索引；updateSketch 前置解析；
  删除/split/merge/ID 复用/跨草图 ref 拒绝或显式同组更新；zero-write。
- **交付**：index、preflight、错误码、UI 提示、测试。
- **依赖**：WP-02/03/04。
- **验收**：破坏性编辑要么保持同一目标，要么结构化拒绝；无旧几何 status 0。
- **估算**：3–5 周，3 FTE。

### WP-06 契约注册表/Manifest/paramsVersion

- **范围**：machine-readable contract/manifest；shared/backend/UI/MCP/native
  生成/校验；per-feature/sketch `paramsVersion`/`definitionVersion`；strict
  schema；migration registry；hash/version 握手；21+sketch 作为迁移子集，
  122 registry 由 WP-06A 扩展。
- **交付**：manifest、生成器、schema、旧 fixture、迁移/回滚、CI 门。
- **依赖**：WP-00/01；可与 WP-02 并行；完整冻结依赖 WP-06A–06G。
- **验收**：manifest 单源；21/21+sketch 迁移子集；unknown 高版本 fail-closed；
  旧 fixture 可读；generated diff 0；未冻结项不得写成 full。
- **估算**：7–10 周，4–5 FTE。

### WP-06A Part Studio Interface Registry

- **范围**：56 草图 + 81 特征 + 16 概念页 → 语义接口去重；122 行 registry；
  interfaceId/family/variant/availability/target DTO/paramsVersion/ports/field
  metadata/defaults+evidence/acceptance/migration/contract hash；known-conflict
  清单；机器可读 JSON 与 coverage matrix。
- **依赖**：WP-00/06。
- **验收**：158/150/122 与 153 页面口径对账；每行有来源/证据；§3.12.23
  5 项冲突 + 全部分散 needs-review/live-required 不被冻结；21 FeatureTypes
  作为迁移子集；**mateConnector 接口行不得停留 needs-review**（15+ 消费方，
  身份在 AG1/AG2 冻结，MAP-D17）。
- **估算**：5–8 PM。

### WP-06B Units/Expression/Variable/Tolerance Service

- **范围**：unit registry/量纲；表达式 AST/函数/幂/`%`/三角；expression vs
  snapshot；变量 history 行、Variable Studio 插入、measured/CSV；Query
  Variable；tolerance（precision/type/fit/class/适用性）；确定性错误。
  **全平台唯一共享 Tolerance DTO（MAP-D19）**：草图/未来 drawing/PMI 同源。
- **依赖**：WP-06。
- **阶段（v2.1）**：**契约在 AG1**（与 WP-02B 求解器契约同批评审，避免二次
  迁移）；实现/服务化在 AG2。
- **验收**：字段单位/量纲；非法混合/回退 0/循环/重复名/未知变量 fail-closed；
  变量位置影响下游；Query Variable 联动；tolerance 往返且三域同源。
- **估算**：8–12 PM。

### WP-06C Selection/Query Service

- **范围**：`SelectionInput`/`QuerySpec`；filter/min/max/mode/order；
  propagation（protrusion/pocket/hole/fillet/tangent/bounded/loop/equal/
  parallel/pattern）；Create Selection；union/intersect/subtract；resolver 到
  TopologyRef/RegionRef；ordered Reorder；stable serialization。
- **依赖**：WP-04/06B。
- **验收**：有序 Loft/Boundary/pattern seed；Create Selection 负例；ambiguous/
  stale/unsupported fail-closed；Query Variable 复用；无前端隐式猜。
- **估算**：8–12 PM。

### WP-06D Feature UI/Dialog Contract

- **范围**：`inputKind`（selection/keyboard/toggle/list）、蓝底/蓝框、默认值
  provenance、condition visibility/mutex、min/max、Preview/Final、
  Enter/Shift+Enter、accept/cancel=one undo；由 manifest 生成表单。
- **依赖**：WP-06A。
- **验收**：所有字段声明 inputKind/filter；条件字段/互斥；预览零写；
  accept/cancel 一个 undo；UI 模板与 backend plan 同源。
- **估算**：5–8 PM。

### WP-06E Tolerance Contract

- **范围**：precision 0–6/workspace；default/none/symmetrical/deviation/limits/
  min/max/basic/fit/fitWithTolerance/fitToleranceOnly；ANSI/ISO/clearance/
  transition/interference/hole/shaft class；草图适用性；序列化。
- **依赖**：WP-06B。
- **验收**：各类型往返；sketch 不适用项拒收；与 solver/kernel 数值容差分离。
- **估算**：3–5 PM。

### WP-06F FeatureDefinition / OpDefinition SDK

- **范围**：FeatureDefinition（interfaceId/version/paramsSchema/inputSpecs/
  outputSpecs/uiSchema/evaluator SPI/migrations/conformance）；OpDefinition
  （opType/version/上下文/Query/ValueWithUnits/Transform/条件字段/outputKinds/
  failure/partial/kernel capability）；FeatureInstance；evaluator 禁止直接调
  kernel；feature→N op 组合；family extension；**recipe 支持（MAP-D16/I25）**：
  `origin: builtin|recipe|agent|external` + authorRef/signature-trustLevel/
  recipeHash provenance 字段；recipe schema = 已注册 op 声明式组合（与 AI
  agent plan 同一制品，同过 registry 校验）；结构式沙箱（recipe 作用域无
  kernel/DB/network handle）。
- **依赖**：WP-06A/06C。
- **验收**：新增 dissimilar family 只加 definition/op/extension；conformance
  corpus；op 复用；无 god manifest；direct edit 走同一路径；≥3 op 的 recipe
  与内建 feature 行为一致；未知 op/未授权 recipe fail-closed。
- **估算**：10–15 PM。

### WP-06G Metadata/Tables/Materials/PMI 边界（v2.1 升级为契约交付）

- **范围**：变量/自定义/孔/检验表；材料/外观；tag；cut list；MBD/PMI 的
  metadata/annotation 边界；哪些进 Part Studio feature，哪些进独立域。
  **契约交付（MAP-I27）**：PartProperties 记录绑定 PartId；属性 schema
  版本化；材料 = 版本化材料库引用；外观 assignment（模型元数据）vs 渲染
  （projection）；pattern 属性复制语义（opPattern copyPropertiesAndAttributes
  → instance path 继承）；BOM 最小字段集（part number/name/description/
  material ref/quantity source/revision，配置解析、只读 valid revision）；
  PMI 标注 = 独立 annotation 记录锚 TopologyRef + 共享 Tolerance DTO。
- **依赖**：WP-06A/06B。
- **验收**：分类完整；未决项显式 out-of-scope；不把元数据塞进普通 feature
  params/JsonProperties；Part 属性在 split/pattern/config 下不串；材料非字符串；
  pattern 属性复制不静默丢失；BOM 字段集只读 valid revision；域扩展契约。
- **估算**：4–6 PM（契约；实现/服务化后置 AG6/AG7）。

### WP-07 端口/多输出执行器

- **范围**：GeometryService/OpRegistry 接入；feature evaluator → OpPlan；
  inputs/outputs/ports；legacy main；条件端口；split 双侧/mirror new-body/
  pattern 实例/composite；one producer/port；per-port cache；body-set/part
  terminals；entity-level created/modified/consumed/instanceName；显式
  pattern/mirror/endVertexRef/Derived 边/context；direct edit 历史记录；
  **pattern 属性复制**（copyPropertiesAndAttributes → instance path 继承）；
  **artifact 显示元数据**（网格化 chord/angle tolerance + 源 output revision、
  边分类 sharp/tangent/silhouette，MAP-D19）；
  **EDE 只做可选 storage/notification adapter，不是 projection，也不做
  port-storage 权威**。
- **交付**：contract/schema/executor/cache/writeback/tree/tests/conformance。
- **依赖**：WP-04A/06F。
- **验收**：双下游消费两端口；一端口失败不污染另一端口；op partial/consume/
  kind transition；冷开/undo；无隐藏 cache 读；direct edit 可 undo；pattern
  属性复制不静默丢失；artifact 显示参数与测量/质量/导出金标路径隔离；
  无 EDE 第二执行权威。
- **估算**：10–14 周，5–7 FTE。

### WP-08 历史树/rollback/suppression

- **范围**：historyPosition 与 display order；依赖合法 insert/delete/reorder/
  rollback；edit 回滚到 feature 创建时状态；Final；paused regeneration；
  suppression cascade；tree rows for variables/query variables/composite/
  derived/sketch/plane/direct edit；feature pattern/mirror reapply 的子图/
  引用重映射；真实 UI rollback；状态机（active/suppressed/faulted/rollback-
  clipped/pending）。
- **交付**：DTO/backend/UI/fixtures/e2e。
- **依赖**：WP-06/06B/07。
- **验收**：中间编辑/依赖非法 reorder 拒绝/回滚/抑制；Final 不改持久 params；
  树含完整对象；变量/查询变量按位置解析；feature pattern reapply 引用正确；
  无装饰 rollback。
- **估算**：8–11 周，4–5 FTE。

### WP-09 Preview/Commit/Receipt/Fault

- **范围**：共享 validate→plan（参数 + 几何前置 + Query 解析）；preview 零
  副作用；Preview/Final/cancel；commit receipt/output/status/warnings；op
  partial/item receipt 聚合；fault/repair/last-healthy/release blocker；
  `ok` vs completion；失败零部分修改与 last-healthy 显示分离；direct edit
  同语义。
- **交付**：API/DTO/backend/UI/tests。
- **依赖**：WP-07/06D。
- **验收**：preview/commit 同 plan；`ok:true` 不掩盖 status/fault；事务失败
  零部分修改；OpResult.partial 仅诊断/非持久，除非显式 savepoint commit 并
  标记 partial；partial 不被当 valid；last-healthy 阻断 BOM/导出/装配/AI；
  cancel 丢弃本次输入。
- **估算**：5–7 周，3–4 FTE。

### WP-10 命令/Undo/Idempotency/Agent

- **范围**：opId/baseRevision/idempotency/actor/config/groupId/receipt；
  durable command/change record vs session undo vs changeset 三分离；application
  operation journal；内部 txn 分类；push/autosave 边界；对话框 accept/cancel
  一个 group；C7 接产品/草图/direct edit；Agent batch/HITL；
  **协同预留（MAP-D18/I28）**：per-op domain events（opId、baseRevision→
  resultRevision、受影响 FeatureId/OutputRef 集，有序 actor 归因）；注释/
  批注锚点 = FeatureId/EntityRef/OutputRef（绝不按行号，重建后 orphaned
  fail-closed）；租约交接也是 journaled command；presence/comments 独立
  服务通道、零几何事务写。
- **交付**：shared/backend/frontend/evidence。
- **依赖**：WP-09；设计/harness 可与 AG3 并行，**实现必须在 WP-09 之后**。
- **验收**：一次 accept/cancel=一 undo；内部 rebuild 不可见；push 不销毁
  session 语义（跨 push 仅显式 forward-revert/new-version）；重试幂等；stale
  base 拒绝；direct edit/sketch/参数化共享 journal；跨 session 隔离；
  per-op event 有序归因；锚点跨重建或 orphaned；presence 零几何写证明；
  租约交接 undo-safe。
- **估算**：8–12 周，4–5 FTE。

### WP-11 缓存/重算/规模/快照读

- **范围**：cache key（paramsVersion/definitionVersion/config/revision/kernel/
  solver/query resolution）；per-key eviction/GC；artifact store/GC；direct-edit
  invalidation；partial rebuild fault；异步/取消；**snapshot-consistent 读 API**
  （tree/body/body-set/sketch/config/refs 同一 revision）；SelectionRef/
  SelectionDomain/QuerySpec；200/1000 feature、1k/5k sketch benchmark。
- **交付**：cache/scheduler/snapshot API/selection contract/metrics/benchmark。
- **依赖**：WP-07/09/18。
- **验收**：所有路径无 stale；冷开确定；同一 revision 读；query/selection 负例；
  p50/p95 预算由 Owner 先定；内存/artifact 有界；增量失败可恢复。
- **估算**：5–8 周，3–4 FTE + benchmark 持续。

### WP-12A Typed tabs/Version/Data Foundation（AG2）

- **范围**：LubanTab/TabDirectory/listTabs；WorkspaceRef kind/tabId/versionRef；
  Part Studio/Variable Studio typed tab；legacy dual-read；version/checkpoint ref
  最小契约；DocumentRef/Where Used/delete-protection 契约 stub（实现 AG6）。
- **交付**：L0 schema/RPC/legacy dual-read/migration/tests。
- **依赖**：WP-06。
- **验收**：legacy 双读；exact version target；无 head 回退；Part Studio 树/引用可用；
  Assembly/Drawing 仅 stub。
- **估算**：5–8 周，3–4 FTE。

### WP-12B Config/Reference/Assembly Context（AG6）

- **范围**：config definitions（configuration properties、per-feature configure/
  suppress/param/list、variable overrides、configured properties、visibility
  conditions、input propagation）；config set/eval/UI；version/config pin；
  DocumentRef/OccurrencePath/PartId/Where Used；SelectionRef occurrence path；
  assembly/part identity contract；**MateDefinition 记录 + 实例变换模型**
  （两个 OccurrencePath 限定的 connector ref + 类型 + DOF 集 + offset/limits，
  AG6，MAP-D17）。
- **交付**：contracts/UI/prototypes/ADR；不实现完整 assembly UI。
- **依赖**：WP-12A/19/13。
- **验收**：一个 config override 端到端（含 suppress/param/list/visibility）；
  一个 pinned version/config instance；cross-doc ref/Where Used 负例；
  occurrence selection；MateDefinition 可序列化并 pin 到精确 occurrence/
  connector；无 head fallback。
- **估算**：10–14 周，4–6 FTE。

### WP-13 Kernel/Solver Contract

- **范围**：solver semantic IR/ABI（草图契约已在 WP-02B，AG5 只做可替换）；
  **op-level** kernel capability/serialization；eval envelope ID/version +
  分离的 `kernelTolerance/kernelSeed`、`solverLengthTolerance`、
  `solverAngleTolerance`、`solverSeed`、`modelingToleranceDigest`；
  dual-backend differential/conformance；topology/region remap；
  upgrade workflow；BRep format/kernel tag；kernel crash isolation；
  **op→kernel 能力矩阵分级**（prism/revolve/boolean/hole/transform/pattern/
  mass/tessellation = LOW；chamfer/shell/sweep/loft/split-imprint/curve = MEDIUM；
  blend 溢出/变半径/全圆角/面过渡、分模线/整体拔模含等倾线、delete/replace
  face 修复、曲面连续性、等倾线/自阴影 = HIGH；thicken/import/healing =
  blocked-license）；**五类高风险家族必须先 spike**：(1) blend 溢出/变半径/
  全圆角/面过渡，(2) 分模线/整体拔模含等倾线分割，(3) delete/replace face
  局部修复，(4) offset 鲁棒性 + thicken 改道，(5) 曲面连续性 + 自阴影/等倾线；
  **healing = licensed-scope 局部修复 + fail-closed，不接 blocked-license**；
  **artifact 显示元数据**（网格化参数 + 边分类，与 WP-07 共交付）。
- **交付**：contract/native adapter/conformance/migration/能力矩阵/spike 报告。
- **依赖**：WP-04A/06F/07；native/legal 支持。
- **验收**：能力矩阵逐族有证据或显式 fail-closed；五类高风险族有 spike 结论；
  有命名第二后端时，两后端同模型显式差异；否则单后端 version-pin/remap +
  未支持 capability fail-closed；refs resolve/fail-closed；旧 ACIS 默认可读；
  未知 tag fail-closed；不宣称 blocked-license 能力。
- **估算**：12–18 周，4–6 FTE + native（含五族 spike）。

### WP-14 Schema/Migration/Restore Policy

- **范围**：旧 1.0.0–1.0.3 fixtures；product migration dry-run/verify/rollback；
  source snapshot/write lease；config schema version；restore schema-crossing policy；
  no schema downgrade；checkpoint/NV lifecycle。
- **交付**：CLI/job/fixtures/docs/tests。
- **依赖**：WP-06/12A。
- **验收**：旧库可读/迁移/回滚；restore 不产生 legacy head；中断可恢复。
- **估算**：6–9 周，3–4 FTE。

### WP-15 Verification/Ledger/Parity

- **范围**：ledger v2 current interface；all families incl. DM；seven-dimension；
  strict example >0；independent oracle；real-stack matrix；feature/sketch/
  cold-open/query/unit benchmarks；122 interface ledger；no false full。
- **交付**：ledger、evidence、CI gates、sanitized controlled store。
- **依赖**：WP-01..14；WP-20 是并行 conformance 生产者，二者不互为依赖，
  由最终 evidence closure 里程碑汇总。
- **验收**：AT-01..19 与 WP-20 conformance 均登记；每个 full 有七维；无
  jsdom-only 完整声明；122 registry 每行有证据级别；needs-review 不记 full。
- **估算**：持续 5–7 周，2–3 FTE + 每 WP 配套。

### WP-16 Assembly/AI Domain Prototypes（AG6）

- **范围**：assembly boundary/mate solver 独立 ADR（**solver-neutral 3D 约束
  IR + 10 种 mate 类型的 DOF catalog**（Fastened/Revolute/Slider/Planar/
  Cylindrical/PinSlot/Ball/Parallel/Tangent/Width）+ offset/limits + Relations；
  版本化 envelope/seed/tolerance/fail-closed；绝不复用 2D 草图求解器）；
  BOM/Where Used 读取原型；agent plan/session/quota/HITL/audit；MCP generation
  原型；不实现完整 assembly UI。
- **交付**：prototypes/ADR/MCP schema/evidence；消费 WP-12B 的 config/ref/
  mate identity，不重复定义。
- **依赖**：WP-12B/13。
- **验收**：pinned instance/config；occurrence selection；agent batch 幂等/
  undo/audit；mate solver DOF catalog 10 类齐备；assembly BOM 读取不依赖
  Part Studio label。
- **估算**：6–10 周，3–4 FTE。

### WP-17 Family Pilots（1C，AG6-parallel）

- **范围**：代表性曲面（Boundary/Fill/Ruled/Offset/Mutual Trim/Intersection/
  Projected）、钣金（Model/Bend/Flange/Hem/Jog/Corner/Relief/Table/Finish）、
  框架（Frame/Frame Trim/Gusset/End Cap/Cut List）、multi-body；每族独立
  AIRR/ADR/许可；复用同一 GeometryContext/op 库；domain state（bends/joints/
  flat pattern/cut list）显式；七维证据。**不是 AG7 全量广度**；AG7 只在
  AG6 完成后铺全量。
- **交付**：pilot + conformance + migration + UI extension + domain ports。
- **依赖**：WP-07/08/09/13；可在 AG6 并行，但不得早于 AG3/WP-13。
- **验收**：不修改其他 family 代码即可加入；旧文档可读；refs 在 split/merge/
  delete 下 exact 或 fail-closed；sheet metal 有 flat/bend table/cut list；
  frame 有 member/cut list；surface 有 sheet/curve 输出与连续性。
- **估算**：每族 6–10 周，4–6 FTE（不含内核/许可）。

### WP-18 GeometryService / Artifact Store / Projection（v2.1 MAP-D22）

- **范围**：**进程拓扑决策记录**（主选 = 同机 GS 进程池 + MS 拥有 briefcase/
  writeback；先 in-MS 模块同接口再进程池；明确拒绝 worker-threads-only 作
  崩溃隔离；全远程仅 scale-out 备选；角色分离 = 唯一可写 MS、GS kernel
  worker、专用 Slvs worker、未来 document actor）；**EvalRequest/
  ArtifactManifest 协议**（opPlan + materializedParams + **sourceToken
  {changesetId,journalSeq,sessionId,branchId}** + **command{opId,baseRevision,
  groupId,actor}** + config + queryResolutionDigest + resolvedRefs +
  inputArtifactLocators + per-artifact topology id-map + evalEnvelope{
  kernelId/version, solverId/version, kernelTolerance, kernelSeed,
  solverLengthTolerance, solverAngleTolerance, solverSeed, modelingToleranceDigest,
  paramsVersion, definitionVersion}）；
  **MS 只解析文档/会话锚点，op 计划内部查询（qCreatedBy/qSplitBy/
  trackThroughMerge）由 GS 在自己被下发的 GeometryContext/id-map 上求值，
  不回调**（含“op2 查询 op1 产出”双 op 用例）；**stale-base 防护**：
  请求/回执携带 sourceToken+command+config+digest，MS 在写回事务内重查
  当前 token+写租约+digest，不一致零写入；**per-output-revision topology
  id-map snapshot**（与 WP-04/04A 硬依赖）；独立 GeometryService（无文档会话
  耦合、可缓存/可 worker）；artifact store（BRep/网格/求解缓存，Hub 对象存储
  CAS + GC/pin/tenancy，本地文件 CAS 同接口）；**脏端口物化**（逻辑组可含
  多物理事务 + bytes/changeset 预算）；批量物化到 BIS/viewer；
  materialization pipeline（snapshot 读契约归 WP-11）；取消/隔离/故障恢复；
  scale benchmark；**TileRpc 通道/DTO 兼容 + GS→MS 预览适配器**（源 revision
  一致、零写、延迟预算）。
- **交付**：service、artifact manifest、projection pipeline、metrics、ADR、
  进程拓扑决策记录。
- **依赖**：WP-04A/07 + per-artifact topology id-map（WP-04）+ **最小持久单调
  journal sequence（AG2 契约期，否则 snapshot-token 验收推迟 AG4）**。
- **验收**：求值不依赖 briefcase 生命周期；GS 无回调证明；同一计划内 op2
  查询 op1 产出的双 op 用例通过；stale-base 响应被写回事务拒绝、零写入；
  kernel 崩溃只杀 worker、op 标 fault 并保留 last-healthy；artifact 可 GC/
  去重；投影只读；1k feature/5k constraint p50/p95 与 bytes/changeset 预算；
  预览 TileRpc 通道兼容 + 适配器源 revision 一致、零写、延迟达标；
  snapshot token = {changesetId, journalSeq, sessionId, branchId} 全读面一致，
  读路径 MVCC/pinned 或 recheck-and-retry 有证据。
- **估算**：12–18 PM。

### WP-19 Config Definitions

- **范围**：configuration properties；per-feature configure（suppress/param/
  list）；variable overrides；configured properties；visibility conditions；
  input propagation；version+config pin；cache key；UI 后置。
- **交付**：contracts/schema/UI prototype/ADR。
- **依赖**：WP-12A/06B。
- **验收**：configured suppression/param/list/visibility；variable override；
  assembly input propagation；pinned version+config；无 head fallback。
- **估算**：5–8 PM。

### WP-20 122 Interface Conformance

- **范围**：10–15 个代表接口（至少 10）的 T0–T3 conformance；S1/S2/F1/F2/F3/X
  波次映射；每个接口的 normal/boundary/failure/real-stack 验收；defaults
  evidence。registry 全量对账归 WP-06A，不在此重复。
- **交付**：conformance suite、coverage report、CI gate、ledger 条目。
- **依赖**：WP-06A..06G。
- **验收**：10–15 代表接口 T0–T3；每行 interfaceId/family/evidence；needs-review
  不记 full；新增接口不修改架构。
- **估算**：10–16 PM（不含各功能实现）。

### WP-21 Interop / Import Integration（v2.1 MAP-D20/I23）

- **范围**：**ImportExportJob**（格式识别、units、assembly 策略、quota/
  timeout/cancel/idempotency/audit、结果入对象存储；绝不进 MS 事件循环）；
  **import feature/leaf**（ordered history 中，undo/rollback 有效）；
  `origin:"imported"` provenance 全链；导入体重生成平台持久 ID；mesh body
  kind（geometryKind: mesh，禁止伪装 BRep）；**re-import/update = import
  feature 新 revision + 稳定 ID remap**（骑 MAP-D2 命名服务）；导出只读
  valid output revision；翻译器版本化可替换（IO SPI 后接 ACIS InterOp ↔
  OCCT ↔ 商业 SDK）。
- **首日格式**：STEP AP203/AP214 in+out（双轨评估：ACIS InterOp 许可证谈判
  ∥ 商业 SDK 评估；OCCT fallback 须 Legal 确认；自研仅长期 TrueForm 战略）、
  STL 导出、DXF 2D in+out、图片导入、CSV 变量；mesh 导入/OBJ/GLTF 导出/Parasolid
  XT/IGES 随后；DWG/PDF 属 drawing 域另行许可决策。
- **依赖**：AG1 身份设施（WP-02/04）+ AG3（WP-04A/07/18）；法务/采购双轨先行。
- **验收**：import feature 可 undo/rollback；re-import remap 无 silent retarget；
  mesh 类型保真；job quota/audit 齐备；导出只读 valid revision；blocked-license
  fail-closed；STEP 路线在商用首日之前有书面结论。
- **估算**：8–14 PM（不含翻译器许可证/SDK 采购与 native 桥接）。

### WP-22 Mate Definition & 3D Solver Contract（AG6，MAP-D17/I24）

- **范围**：`MateDefinition`（两个 OccurrencePath 限定的 connector ref +
  类型 + DOF 集 + offset/limits）；实例变换模型与 occurrence placement；
  solver-neutral 3D 约束 IR（10 种 mate 类型 DOF catalog + Relations）；
  版本化 envelope/seed/tolerance/fail-closed；绝不复用 2D 草图求解器。
- **交付**：契约/schema/独立 mate-solver ADR/原型；Assembly UI 后置。
- **依赖**：WP-12A/12B + mate connector 身份（WP-04，AG1/AG2 已冻结）。
- **验收**：10 种 mate 类型 DOF catalog 齐备；pinned occurrence/connector
  精确；mate 求解确定性/版本化 envelope；in-context 编辑边界明确。
- **估算**：6–10 PM。

### WP-23 Presence / Comments Service Contract（post-AG4，MAP-D18/I28）

- **范围**：presence/cursor/selection 广播；comments/action items 锚
  FeatureId/EntityRef/OutputRef（绝不按行号）；独立协同服务通道，**零写入
  BIS 几何事务**；租约交接经 journaled command；为后续多写者 op stream 与
  branch/merge 预留（各自另立 ADR，明确排除 OT/CRDT）。
- **交付**：契约/独立服务原型/read-purity 测试。
- **依赖**：WP-10（per-op events/锚点/交接预留）。
- **验收**：presence 流量 provably 零几何写；注释锚点跨重建/reorder 或
  orphaned fail-closed；交接 undo-safe；单写者多读者基线不破。
- **估算**：3–5 PM。

---

## 10. 依赖图与关键路径

```text
WP-00 → WP-01
WP-01 → WP-02 → WP-02A → WP-02B → WP-02C/02D/02E → WP-03 → WP-04 → WP-05
WP-01/02/06 → WP-06A → WP-06B → WP-06C → WP-06F
WP-02A + WP-06B/06E(契约, AG1) → WP-02B
WP-04/06F → WP-04A
WP-06A → WP-06D/06G
WP-06B → WP-06E
WP-04A/06F → WP-07 → WP-08 → WP-09 → WP-10
WP-07/09/18 → WP-11
WP-06 → WP-12A
WP-06/12A → WP-14
WP-12A → WP-19
WP-06B → WP-19
WP-12A/19/13 → WP-12B
WP-12B/13 → WP-16
WP-04A/06F/07 → WP-13
WP-07/08/09/13 → WP-17
WP-04A/07 + WP-04(id-map) → WP-18
WP-04A/07/18 + AG1 身份 → WP-21
WP-12A/12B + WP-04(mate 身份) → WP-22
WP-10 → WP-23
WP-06A..06G → WP-20
WP-02..14 → WP-15
```

关键路径：**WP-00 → WP-01 → WP-02/02A → WP-02B（+06B/06E 契约）→
WP-02C/02D/02E → WP-03 → WP-04 → WP-05 → WP-06/06A → WP-06B → WP-06C →
WP-06F → WP-04A → WP-07 → WP-08 → WP-09 → WP-10**。WP-02/03/04/05/06 可
部分并行但存在依赖；WP-12A/13/14/18/19 可并行；WP-21 依赖 AG1 身份 + AG3；
WP-22 依赖 mate 身份（AG1/AG2 冻结）+ WP-12A/12B；WP-23 依赖 WP-10。不得在
身份/草图域/参数/Query/feature definition/op 契约未过前冻结 schema/ports/
manifest。WP-05 归 AG1；WP-20 与 WP-15 是并行生产者，由最终 evidence closure
汇总，不互为依赖。

### 10.1 30/60/90 天

**0–30 天**

- 批准 AG0 决策范围；冻结新特征/草图画图工具/1C 实现；
- 完成 MAP-D1..D15 决策草案与 owner/ARB 评审；
- 把 W4/W4-v2/CACHE/DM/C3/C7 转为预注册 harness；补 symmetric spline、
  split-by-addition、ID reuse、stale base、multi-output 负例；
- 冻结“不得新增”的本地 ID/area index/未决 plan-A 语义引用/head-only ref；
- 完成 122 接口 registry 对账与 §3.12.23 5 项冲突 + 全部 needs-review/
  live-required/未生成 JSON 清单；
- 冻结 sketch 域/参数/Query/feature definition/op 的 ADR 范围。

**31–60 天**

- 完成 WP-02（sketch entity/constraint/vertex stableId）、WP-02A（13 实体/
  construction/约束 catalog）与 WP-03（RegionRef/profile 语义）设计；
- 完成 WP-02B（SketchSolveResult/SketchOutput）和 WP-04A（Query/Context/Op
  registry）契约草案；
- 建立 dependency index + preflight 原型；
- 完成 manifest/paramsVersion、units/expressions/variables、QuerySpec、
  FeatureDefinition/OpDefinition 设计评审；
- 完成 ports/body-set/output identity 契约草案与 split/mirror/pattern 双端口
  原型。

**61–90 天**

- **不是 AG1 退出，也不是 AG2/AG3 实现开始**；只做 AG1/AG2 首批切片评审：
  0 silent retarget corpus 的第一批（W4 + 新 negative）、旧 fixture 双读/迁移草案、
  RegionRef resolver + SketchSolveResult 原型；
- WP-06A registry/WP-06B 参数/WP-06C Query/WP-06F feature/op SDK 设计评审；
  WP-07 ports/body-set/op runtime 原型；
- command envelope + operation journal 设计草案（不实现）；
- 如果 AG1 首批 corpus（含 sketch/query）未过，停止任何新 feature family；
  AG1 完整退出按 §8 的 24–34 周，不在 90 天内宣称。

---

## 11. 验收矩阵（摘要）

| ID | 验收 | 通过条件 |
|---|---|---|
| AT-01 | Identity torture | W4 + 新 circle/chord、symmetric spline、split/merge、ID reuse、cross-sketch、cold open/undo；0 silent retarget；歧义 fail-closed；**若采用 fail-closed 边界，必须写明为部分身份支持，不得称完全稳定** |
| AT-02 | Region ref | `RegionRef` exact resolve；0/1/>1 规则；legacy 迁移唯一或 unresolved；无 area/index fallback |
| AT-03 | Contract | Manifest 单源；21+sketch 迁移子集；122 registry；strict schema；unknown high version fail-closed；旧 fixture；manifest hash |
| AT-04 | Ports/multi-output | split 双侧、mirror new-body、pattern 实例、双下游；每端口单生产者；无隐藏读 |
| AT-05 | History | 中间 insert/delete/reorder；rollback/Final；suppression cascade；树完整 |
| AT-06 | Preview/commit | 同一 plan；preview 零副作用；commit receipt/status/warnings；`ok` 不掩盖 fault |
| AT-07 | Undo | 一动作=一 group；内部 rebuild 不可见；push 边界；跨 session 隔离；agent retry 幂等 |
| AT-08 | Cache | native undo/redo/pull/config/kernel change 无 stale；per-key key/eviction；冷开确定 |
| AT-09 | Data | typed tabs/version/config refs；exact target；无 head fallback；Where Used/delete protection 契约 + negative test（AG6 实现） |
| AT-10 | Topology/kernel | Face/edge/vertex 0/1/>1；split/merge/boolean/reorder；ACIS legacy/unknown tag；dual-backend |
| AT-11 | Migration/restore | 1.0.0–1.0.3 fixtures；dry-run/verify/rollback；restore 不产生 legacy head；旧 changeset/NV 不变 |
| AT-12 | Scale | 200/1000 features、1k/5k sketch、undo/cache/rebuild p50/p95；**通过阈值、机器、fixture、seed 必须先由 Owner 书面批准；未批准前本项只能记 Not Runnable/No Pass**；事件循环不阻塞 |
| AT-13 | Evidence | 七维 `full` 无缺维；strict example >0；real-stack 覆盖 iModel/RPC/schema/txn；无 jsdom-only |
| AT-14 | Cross-doc/Agent security | version/config pin 无 head fallback；occurrence selection 负例；Where Used/delete protection；write/agent 授权/审计/quota/HITL 负例 |
| AT-15 | Sketch domain | 13 类实体逐类；SketchVertex/构造/参考/标注；约束 binding/provenance；DOF/under/over/failed；SketchOutput；开闭/自交/嵌套/文字图片；0 silent retarget |
| AT-16 | Parameter/UI | 单位/量纲/函数/幂/`%`；expression vs snapshot；变量/查询变量/measured/CSV；tolerance；inputKind/default/conditional/mutex；Preview/Final/Enter；一次 accept 一个 undo |
| AT-17 | Query/selection | QuerySpec/SelectionSpec；createdBy/splitBy/owner/adjacent/tangent/union/intersect/subtract；有序 Loft/Boundary/pattern；Create Selection；Query Variable；ambiguous/stale fail-closed |
| AT-18 | Feature/Op/body-set | feature→N op；op registry/conformance；OpResult partial/consume/keep；Context merge；body kind transition；pattern instance path；direct edit 入历史 |
| AT-19 | 122 interface conformance | registry 每行 interfaceId/family/evidence；10–15 代表接口 T0–T3；§3.12.23 5 项冲突 + 全部 needs-review 不冻结；新增 family 不改架构 |
| AT-20 | Recipe/custom feature | ≥3 op 的 recipe 与内建 feature 的 preview/commit/undo/receipt 一致；未知 op/未授权 recipe fail-closed；version-pinned recipe 经源更新后显式 update；recipe 与 AI agent plan 同制品同校验 |
| AT-21 | Mate connector identity | mate connector feature → typed port 输出；MateConnectorRef 跨 rebuild/undo/cold-open/copy 精确或 fail-closed；≥3 消费接口（mirror plane/pattern axis/extrude direction）round-trip；mate solver 10 类 DOF catalog |
| AT-22 | Collaboration journal | per-op domain event 有序 actor 归因；注释锚点跨重建/reorder 或 orphaned；presence 零几何写证明；租约交接 journaled 且 undo-safe |
| AT-23 | Interop/import | import feature 可 undo/rollback；re-import remap 无 silent retarget；mesh 类型保真；job quota/audit；导出只读 valid revision；blocked-license fail-closed |
| AT-24 | GeometryService process/revision | GS 无回调证明；同一计划内 op2 查询 op1 产出双 op 用例；stale-base 写回拒绝零写入；kernel 崩溃只杀 worker；snapshot token={changesetId,journalSeq,sessionId,branchId} 全读面一致（MVCC 或 recheck）；bytes/changeset 预算；预览 TileRpc 通道兼容 + 适配器源 revision 一致 |
| AT-25 | Part metadata/drawing/visual | Part 属性在 split/pattern/config 下不串；材料非字符串；pattern 属性复制不丢失；Tolerance 三域同源；drawing pin 精确 revision；渲染公差不入测量/质量/导出金标；边分类不由渲染器猜测 |

所有 AT 当前状态：**Not run**（本审计未运行新栈）。W4/D20/DM/C3/C7 是风险/切片证据，
不是目标架构验收。AT-15..19 不是“全量 122 已实现”，而是**契约/代表接口/
不变量**验收；全量实现属于 AG7 波次。

---

## 12. 迁移与回滚策略

1. **Sketch stableId**：additive；旧本地 int 双读；新写 stableId。旧引用仅在
   草图未破坏性变化时映射；否则 `legacy-unresolved`，fail-closed，不静默改指。
2. **RegionRef**：迁移时按当时草图解析；index 唯一映射才写 RegionRef；否则
   unresolved + 要求重选。旧特征保留旧几何但 status=1，不得静默重选。
3. **TopologyRef/body/part**：新写带 document/workspace/version/body/kind/validity；
   旧裸 ID 只读；0/1/>1 规则；copy/fork/restore 显式 remap 或 fail。
4. **paramsVersion/manifest**：reader 接受 missing/1/2；writer 写当前；unknown high
   fail-closed；旧 fixture 矩阵；不批量改写，除非 owner 批准 + 备份 + 回滚。
5. **Schema**：DocumentVersionGate 统一；restore 跨 schema 必须拒绝或生成 current
   head；禁止 legacy head；config schema 纳入兼容性。
6. **Undo/command**：新 command envelope 双读旧调用；旧客户端只读/受限；
   迁移期记录 operation group；push 边界继续显式。
7. **Kernel/solver**：eval envelope 记录版本；升级显式 regenerate/revalidate；
   BRep tag 未知 fail-closed；旧 ACIS 默认可读；回滚保留旧 artifact。
8. **回滚**：每个 WP 有 feature flag/默认 off；schema 迁移有 down/failed-safe；
   数据迁移有 dry-run/verify/backup；不得用“重建空文档”冒充迁移。

---

## 13. 风险与 Stop-the-line

| 风险 | 严重度 | 控制 |
|---|---|---|
| 继续写局部 ID/area index/未决 plan-A 语义引用 | Critical | AG0 freeze；CI 禁止新 params 中裸 local ID |
| 单输出/单 body 结构固化 | Critical | AG3 端口/多输出先行；不新增依赖单输出的 family |
| 无 paramsVersion/manifest 就加字段 | Critical | AG2 契约先行；strict/migration/old fixture |
| native undo 当用户 undo | High | AG4 operation journal；push 边界显式 |
| body 旧几何被当 current | Critical | immutable eval result + validity/fault；消费方阻断 |
| 无 kernel/solver provenance | High | AG5 envelope；升级显式 |
| 数据管理后补 | Critical | WP-12A/12B 最小集先行；Assembly 在 typed tabs/refs 后 |
| 1C/曲面/钣金被当普通特征 | High | 独立 ADR/许可/域模型；不混入 god graph |
| 规模/性能最后才测 | High | AG3/AG7 持续 benchmark；预算失败即停 |
| 文档/Gate 进度替代架构正确性 | High | AG gates 只看 executable invariants |
| 草图域继续以 5 实体/19 约束 retrofit | Critical | AG1 先做 13 实体/vertex/构造/约束/solve 契约；不冻 schema |
| 无单位/表达式/变量契约就冻 paramsVersion | Critical | AG2 参数代数先行；122 接口统一使用 |
| 无 QuerySpec 就做 pattern/mirror/derived/Create Selection | Critical | AG1 Query 骨架 + AG2 Query 服务；不得前端猜 |
| 无 op 层/Context 继续扩 feature evaluator | Critical | WP-04A 先行；55 op conformance；无裸 kernel |
| 无 body-set/part lifecycle 做钣金/框架/多 body | Critical | WP-04/07；domain state；不得用 body ports 冒充 |
| EDE/legacy/plan-gated 长期三路径 | High | AG3 收敛一个 evaluator；EDE 仅可选存储/通知适配器 |

**Stop-the-line**（任一发生即停止新功能合并）：

- silent retarget；
- stale/faulted geometry 被消费为 current；
- 重试重复写/无 idempotency；
- 公开契约变更无迁移；
- one-way-door 变更（不是自动禁止，而是**必须 Owner/ARB 明确批准**，记录备选、
  失败判据、迁移与回滚；未批准即停）；
- 规模预算失败；
- 旧文档不可读/不可回滚；
- 在草图域/参数/Query/feature definition/op 契约未过时冻结 manifest/schema/ports；
- 新增 feature 复用旧局部 ID/area index/裸 FaceRef 或自造选择语义；
- EDE/legacy/plan-gated 任一路径成为第二执行/undo 权威；
- 草图无拖动增量求解/诊断/推断即宣称专业草图；
- 子元素绑定在 solve 时 nearest-point 重绑；
- mate connector 身份未冻结即冻结消费它的 15+ 接口 params；
- 翻译/导入进 MS 事件循环；import 无 origin/imported provenance 或重生成 ID；
- GeometryService 持 briefcase handle 或回调；写回无 sourceToken+baseRevision 校验；revision 未定义 {changesetId,journalSeq,sessionId,branchId}；
- 多写者走 OT/CRDT；presence 写入几何事务；注释锚点按行号。

---

## 14. Owner 顶层决策提案（MAP-D1..D22，全部 Proposed）

> **以下全部是提案，不是已批准决定；本表不记录 owner/status/批准结果。**
> 实际选择必须另立 decision record（owner、日期、备选、失败判据、回滚），
> 不能把本表当作已决定。这里的 `MAP-*` 是本计划新增的决策编号，**不复用**
> 既有 Owner/ARB 的 `D1/D11/D17/D19/D20/D21/D23`。既有决定不被本计划静默
> 改写；交叉关系见 §14.1。

| # | 决策 | 推荐 | 失败后果 |
|---|---|---|---|
| MAP-D1 | MAP 是否独立于 G0/G1/Stage 1 | **独立 AG correctness program；商业 Gate 消费其产物** | 架构被商业证据绑架/停滞 |
| MAP-D2 | 身份模型 | **持久命名服务 + 签名仅 matcher + SketchVertex/Region/Query 解析/修复态**；K1 plan A（stableId/regionId + 签名精确 resolver + out-of-full）的**命名所有权/生命周期**升级必须由 Owner/ARB 显式裁决，不静默覆盖 | 下游/装配/AI 全部迁移 |
| MAP-D3 | 设计 vs 派生 | **设计记录 + 逻辑 output revision + immutable artifact store；content hash 只做缓存/校验，不替代身份** | 旧几何成为事实源/输出身份混乱 |
| MAP-D4 | 域模型 | **typed domains 共享 identity/contracts，不共享一个 god graph；几何 Context 不按域切分** | 曲面/钣金/装配绕过管线 |
| MAP-D5 | output/body/part 身份 | **port + output revision + body-set/part/kind/topology/instance path** | 多输出/装配/BOM 错误 |
| MAP-D6 | 执行器 | **ordered history + GeometryService + GeometryContext/OpRegistry/QueryEngine + ports/multi-output/body-set + isolated async；EDE 仅可选存储/通知适配器** | 隐藏 cache/规模/历史不可用/第二执行权威 |
| MAP-D7 | command/undo | **durable command + session undo + changeset 三分离；opId/baseRevision/idempotency；direct edit 同 journal** | 重试/Agent/多文档历史不可信 |
| MAP-D8 | 契约 | **interface registry + FeatureDefinition/OpDefinition + 参数/单位/Query 代数 + per-family migration** | god manifest/多注册点/per-feature 解析器 |
| MAP-D9 | solver/kernel | **op-level versioned capability/conformance + explicit upgrade/remap；sketch solver 契约 AG1 先冻** | 升级改变模型/引用 |
| MAP-D10 | config/assembly/AI 上下文 | **config definitions + ConfigContext + DocumentRef/WorkspaceRef/OccurrencePath 现在定义，UI 后置** | 后续二次迁移 |
| MAP-D11 | 数据最小集 | **typed tabs/version refs/paramsVersion + 变量/查询变量 + 122 registry 先行；Where Used/delete-protection 契约先行，实现 AG6** | 特征树/装配地基错误 |
| MAP-D12 | 特征广度冻结 | **AG0–AG5 不新增 family；修正后的 AG1/AG2 退出前不得冻结 manifest/schema/ports；1C/域广度顺序见 §14.2** | 债务指数增长 |
| **MAP-D13** | **Feature/Op 分层** | **FeatureDefinition/Instance → GeometryOp SPI → kernel；feature 只调用 op；55 op 共享 Context/Query/OpResult/provenance；不照搬 Onshape API** | 21 个几何单体/1C 另开管线 |
| **MAP-D14** | **参数/Query/单位一等** | **ValueWithUnits/表达式/变量/查询变量/Tolerance/QuerySpec/SelectionSpec 是核心契约，不是后续广度；122 接口统一使用** | 全部数值/选择字段二次迁移 |
| **MAP-D15** | **四平面与 EDE 角色** | **BIS 文档 / definition / modeling(GeometryService) / projection(viewer/materialized) 四平面；EDE 只做可选 storage/notification adapter，不做执行/第二 undo/dirtiness 权威** | EDE/legacy/plan-gated 三路径不可收敛 |
| **MAP-D16** | **自定义特征策略** | **recipe SDK（注册 op 声明式组合 + version pin + origin/trust/recipeHash + 结构式沙箱）；AI agent 是一等 recipe 作者；FeatureScript 级语言平台显式后置为可选 1D 轨道（符合既有 D1-2）** | 一次性 agent 转录不可复用/不可分享；过早做语言厂商 |
| **MAP-D17** | **装配/mate connector 边界** | **mate connector 是 Part Studio 一等输出实体，身份在 AG1/AG2 冻结（15+ 接口消费）；mates/3D solver/Assembly UI 后置 AG6，独立 solver-neutral 3D 契约，绝不复用草图求解器** | 122 registry 二次迁移；mate 求解错用 2D 求解器 |
| **MAP-D18** | **协同演进路线** | **v1 单写者多读者；v1.x presence/comments 独立服务零几何写；多写者仅 server-authoritative op stream（排除 OT/CRDT）；branch/merge 后置另立 ADR；WP-10 预留 events/锚点/交接** | OT/CRDT 与 kernel 求值不兼容；锚点按行号失效；presence 污染几何事务 |
| **MAP-D19** | **工程图/PMI 锚点与可视化** | **尺寸/PMI 锚点 = TopologyRef + 全平台唯一共享 Tolerance DTO；drawing 定义记录 pin 精确 revision；artifact 携带网格化参数与边分类；剖切/爆炸/PBR/DanQing 各自 ADR 后置** | 公差模型三域分裂；渲染公差污染金标；边分类渲染器猜测 |
| **MAP-D20** | **文件互操作路线** | **互操作 = job-plane 翻译 + modeling-plane import op + document-plane artifact；首日 = STEP in/out + STL out + DXF in/out + 图片/CSV；STEP 双轨评估（ACIS InterOp ∥ 商业 SDK），OCCT fallback 须 Legal，自研仅长期；import = import feature + 重生成持久 ID + re-import remap；翻译器版本化可替换** | 无 STEP 不能上真实用户；import 无身份致 silent retarget；翻译进 MS 事件循环 |
| **MAP-D21** | **求解器中立与交互** | **求解器契约 AG1 冻结（WP-02B），参数/单位/公差契约上移 AG1 同批评审；拖动增量求解/accept-as-driven 诊断/推断 provenance 是一等能力；子元素绑定创建时持久，禁止 nearest-point 重绑；SLVS 专有物不过 backend 边界** | 先冻求解器后补单位=二次迁移；无拖动/诊断不是专业草图；绳墨不可换 |
| **MAP-D22** | **GeometryService 进程拓扑** | **主选同机 GS 进程池 + MS 拥有 briefcase/writeback；MS 解析文档锚点、GS 求值 op 内查询且不回调不持 handle；写回带 sourceToken+baseRevision 并事务内重查，不一致零写入；先 in-MS 同接口再进程池；拒绝 worker-threads-only 作崩溃隔离；artifact 走 CAS + 脏端口物化（逻辑组可含多物理事务）；revision={changesetId,journalSeq,sessionId,branchId}，最小单调 journal seq 在 AG3 前交付；TileRpc 通道兼容 + GS→MS 预览适配器** | 进程内 native 崩溃杀宿主；GS 回调死锁/版本漂移；stale 写回；changeset 爆炸；revision 未定义 |

### 14.1 与既有决定的交叉对照

| 本计划 | 既有决定/ADR | 关系 |
|---|---|---|
| MAP-D2 | 既有 D17 / K1 plan A | **可能收紧/重开**：K1 已含 stableId/regionId/RegionRef + 签名精确 resolver；若把命名**所有权/生命周期**升级为命名服务，必须 Owner/ARB 显式修订；在此之前保留 K1 作为工作假设并登记回滚 |
| MAP-D3 | 无直接既有 D；关联 ADR-G0-04/05、D0-15 | 新增架构约束；不改变既有 Gate |
| MAP-D4 | 既有 D1（Phase 1 范围） | 不改变 D1 的 1A/1B/1C 范围；只定义域边界 |
| MAP-D5/MAP-D6 | 既有 D11 / ADR-G2-02/05 | 强化/细化 ordered history、ports/body-set/多输出、op/query；需要在既有 ADR 上修订 |
| MAP-D7 | 既有 D20 / ADR-G0-10 / ADR-G2-04/08 | 强化 command journal/undo；C7 仍是切片，不是产品默认 |
| MAP-D8 | 既有 D19 / ADR-G2-01 | 落实 registry/manifest/paramsVersion + feature/op definition；不把 v0 原型当冻结 |
| MAP-D9 | 既有 D21/D23 / ADR-G2-06 | 定义 solver/kernel 语义/version；ShengMo 仍是未来 backend |
| MAP-D10/MAP-D11 | 既有 D15/D18 / ADR-G2-03/12 | 定义 config/ref/data 最小集；不改变 schema freeze 状态；新增 config definitions/变量/查询变量/122 registry |
| MAP-D12 | 既有 D1 | 1C 仍是 Phase 1 独立子轨道；本计划只规定架构前置，不把 1C 移出 D1 |
| MAP-D13 | 无直接既有 D；关联 ADR-G2-01/02/05 | 新增 feature/op/query 语义分层；需要新 ADR；不改变 Phase 1 范围 |
| MAP-D14 | 无直接既有 D；关联 ADR-0020（表达式） | 把表达式/单位/变量/查询从“后续”提升为 P0 契约；需修订 ADR-0020 边界 |
| MAP-D15 | 关联 ADR-G2-05/08、EDE 兼容性 | 明确 EDE 仅可选存储/通知适配器，不是 projection；需要 ARB 接受执行权威收敛 |
| MAP-D16 | 既有 D1-2（FeatureScript 排除出 Phase 1）、MCP skeleton | recipe SDK 与 AI agent plan 统一；FeatureScript 语言平台仍为可选 1D 轨道。**注意 D1-2 同时排除 Custom Features**：recipe 作为产品能力须 Owner 显式修订 D1-2，获批前只做内部契约设计 |
| MAP-D17 | 09 §10.1（独立 3D 求解器）、op 规格 B.12/D.7 | mate connector 身份 AG1/AG2 冻结；mates/mate solver/Assembly UI 后置 AG6；独立 3D 契约 |
| MAP-D18 | 既有 D1-4（单写者+多读者）、09 §11（server-authoritative，排除 OT/CRDT） | 协同分阶段；WP-10 预留 events/锚点/交接。**D1-4 同样排除 presence/comments**：实现须另一次 Owner 决定，本计划只预留 |
| MAP-D19 | ADR-G0-08（drawing 后置、禁 facet 剪影伪造）、ADR-0004（质量金标与网格化解耦） | 锚点/公差/网格化参数/边分类契约；drawing/PMI 实现后置 |
| MAP-D20 | ADR-G0-07（互操作许可/job plane/fail-closed）、op 规格 B.15 | 互操作执行路线 + import 身份；STEP 双轨评估。**“首日硬需求”是产品范围承诺，须显式修订 D1-2/ADR-G0-07 范围；Legal 批准前不得排期实现或接线，仅可逆评估** |
| MAP-D21 | 既有 D21/D23 / ADR-G2-06、规格 §3.5 | 求解器契约 AG1 冻结；参数契约上移；交互/诊断/推断/绑定持久化；**Slvs 仅专用 worker，禁止入 MS/通用 GS** |
| MAP-D22 | ADR-G0-09（进程模型）、ADR-G2-06 §1.2（进程隔离）、2026-11-29 事故类别 | GS 进程池 + 文档锚点/op 内查询分层 + CAS + revision 定义 + stale-base 防护；进程边界为唯一可靠崩溃隔离；**GS 池不是 per-document actor 的落地，actor 前提不变** |
| — | **Stage 0b 时序与 D27/N9-04** | **MAP 独立不等于修订这些决定**：AG1 契约“冻结”在 Stage 0b 前提未关闭前不产生实现/冻结/Gate 效力；**全读面快照读是更严格的未来目标**，不自动改写 D27 在 local/LAN 范围接受的非快照读；须 Owner+ARB 显式修订或声明为未来目标 |

### 14.2 1C 与 AG6 的顺序

既有 D1 将 1C 纳入 Phase 1 独立子轨道。本计划**不静默覆盖**这个决定：

- 推荐：至少 AG3（GeometryService/op runtime/history/ports）+ WP-13
  （op 级 kernel 契约）+ WP-06F（feature/op SDK）之后，先跑一个 1C 代表试点
  （曲面/曲线或钣金），与 AG6（config/reference/assembly/AI 前置）**并行**；
  全量 1C 仍应在 AG6 之后；
- 若 Owner 要求先做 assembly/config 再做 1C，必须显式记录并调整 D1/AG6/AG7
  的顺序；不得由本计划默认改写。

---

## 15. 明确不做 / 不宣称

- 不在 AG0–AG5 新增 FeatureType、草图画图工具、Assembly/Drawing/PDM UI、1C 实现；
- 不把当前 21 FeatureType/5 草图实体当作专业级完成；
- 不冻结不完整 region signature、ports、manifest 或 schema；
- 不把 native undo 当用户 undo，不把 checkpoint 当 save ack；
- 不把 body 旧几何当 current，不用 kernel FaceId 当 region ID；
- 不宣称 Onshape 全量、生产/HA/多用户、release 就绪；
- 不宣称 122 接口已覆盖/21 类型即专业 Part Studio；122 需 registry+波次；
- 不把 `sk*`/`op*` 原样复制成后端 API；不把 Part Studio 规格的局部数字 ID/
  regionIndex/目标 DTO 当最终 schema；
- 不在草图域/参数/Query/feature definition/op 契约前冻结 manifest/schema/ports；
- 不把 EDE 当 feature/op 执行器或第二 undo/dirtiness 权威；
- 不把 ports 图当用户可见特征树；用户可见历史仍是有序 feature list；
- 不改变 G0 NO-GO、G1 0/15、G2 未冻结、Stage 1 未启动。

---

## 16. 架构完成定义（DoD）

当且仅当以下同时成立，才可称“建模链路技术架构完成”：

1. MAP-I2 identity/ref 服务：0 silent retarget；sketch/topology/body/output/part
   全部**解析为同一目标**，或按书面边界结构化 fail-closed；不得把“fail-closed
   但产品不支持”写成“稳定完成”。
2. MAP-I1 design/derived 分离：任何下游只消费 valid output revision/artifact；
   content hash 只做缓存/校验；fault/stale 显式阻断。
3. MAP-I7 contract registry：manifest 单源；paramsVersion/strict/migration/old
   fixtures；N-1 兼容。
4. MAP-I4/I21 evaluator：ordered history + 依赖合法编辑 + GeometryService/op layer +
   ports/body-set + multi-output + rollback/suppression；无隐藏 cache 读；EDE 仅
   可选存储/通知适配器，projection 由 viewer/materialized geometry 负责。
5. MAP-I9 command/undo：opId/baseRevision/idempotency/group/receipt；一动作一 undo；
   push/pull 边界显式。
6. MAP-I6/MAP-I14 data：typed tabs/version/config refs；Where Used/delete-
   protection 契约与 negative test（实现可在 AG6）；Part/occurrence 身份；
   无 head fallback。
7. MAP-I10 solver/kernel：versioned capability + conformance + provenance +
   upgrade/remap；ACIS legacy 可读；TrueForm 未接入不得阻塞当前基线。
8. MAP-I13 failure semantics：preview/commit 同 plan；`ok` 不掩盖 fault；
   preview 零副作用；rebuild 失败持久诊断。
9. MAP-I8/MAP-I15 snapshot/selection/security：同一 revision 读；SelectionRef 有域；
   写/Agent 授权/审计/quota/HITL。
10. MAP-I12 migration/restore：旧 fixture、dry-run/verify/rollback、无 schema
    downgrade。
11. verification：七维账本、strict examples、real-stack、200/1000 feature、
    1k/5k sketch、migration/restore 矩阵全部可复现。
12. Sketch domain：13 类实体/vertex/construction/constraint binding/provenance/
    DOF/SolveResult/SketchOutput/profile 语义；构造/参考不入 region。
13. Parameter/Query/UI：单位/表达式/变量/查询变量/tolerance；QuerySpec/
    SelectionSpec/有序/传播；inputKind/default/conditional/Preview/Final/
    一次 accept 一个 undo。
14. Feature/Op/body-set：FeatureDefinition/OpDefinition/OpRegistry/
    GeometryContext/OpResult/provenance；body kind/lifecycle；direct edit 入历史；
    122 registry 每行有 evidence，代表接口 T0–T3。
15. EDE/执行权威：只有一个 evaluator；EDE 仅可选存储/通知适配器，不是
    projection；三路径收敛。
16. Sketch interaction（MAP-I22）：拖动增量求解会话（warm start/锚定/最小运动/
    松开一次 undo）；accept-as-driven + 逐约束诊断；推断约束带 provenance；
    子元素绑定创建时持久，无 nearest-point 重绑；约束 catalog 对照 §3.5.2 全表。
17. Interop（MAP-I23/D20）：import = import feature + origin:"imported" +
    重生成 ID + re-import remap；mesh 类型保真；翻译 job-plane 可替换；首日
    STEP 路线有书面结论；导出只读 valid revision。
18. Mate connector（MAP-I24/D17）：mate connector 一等输出实体身份在 AG1/AG2
    冻结；≥3 消费接口 round-trip；mate solver 独立 3D 契约 + 10 类 DOF。
19. Recipe/custom feature（MAP-I25/D16）：recipe = 注册 op 声明式组合 + version
    pin + origin/trust；结构式沙箱；recipe 与 AI agent plan 同制品同校验；
    ≥3 op recipe 与内建行为一致。
20. GeometryService（MAP-I26/D22）：进程池 + 文档锚点解析/op 内查询 GS 求值；
    GS 无回调、不持 briefcase handle；写回带 sourceToken+baseRevision 并事务
    内重查、stale 零写入；kernel 崩溃只杀 worker；snapshot token=
    {changesetId,journalSeq,sessionId,branchId}（最小单调 journal seq 在 AG3
    前交付）；CAS + 脏端口物化（逻辑组可含多物理事务）+ bytes/changeset 预算；
    预览 TileRpc 通道兼容 + 适配器源 revision 一致。
21. Part metadata/drawing/visual（MAP-I27/D19）：PartProperties 绑 PartId；
    材料=版本化库引用；pattern 属性复制不丢失；Tolerance 三域同源；
    drawing pin 精确 revision；渲染公差不入金标；边分类不由渲染器猜测。
22. Collaboration（MAP-I28/D18）：v1 单写者多读者；presence/comments 零几何写；
    多写者仅 server-authoritative op stream（排除 OT/CRDT）；journal 预留
    per-op events/锚点/交接。
23. 以上由同一 harness 强制；任何新 feature family 只加 contract/evaluator/
    extension，不改 identity/executor/history/query/param 层。

**最终判断：当前链路的基础可以保留，但“任何未来建模功能都能支撑”的架构尚未完成。
按本计划，先做 AG0/AG1（身份 + 草图域 + Query 骨架 + 求解器/参数契约 + 交互），
再 AG2（参数/选择/feature definition/op 契约 + 122 registry + 数据基础 + mate
connector 身份 + recipe 契约），再 AG3（GeometryService 进程池/op runtime/
ordered history/ports/body-set + interop），再 AG4（命令/undo + 协同预留），
最后 AG5/AG6（op 级可替换后端/域扩展）。在 AG1/AG2 退出前，不增加任何建模
功能，也不冻结 manifest/schema/ports。**

---

## 17. 参考

- [MAP AG0 决策包（MAP-D1..D22 与冲突裁决）](./MAP-AG0-DECISION-PACKET-2026-12.md)
- [ADR-MAP-01 Feature/Op 分层与四平面（DRAFT）](./ADR-MAP-01-feature-op-layer-and-four-planes-DRAFT.md)
- [ADR-MAP-02 GeometryService 进程拓扑（DRAFT）](./ADR-MAP-02-geometry-service-process-topology-DRAFT.md)
- [Onshape SK/OP/Part Studio 规格与 MAP 对齐审核](./ONSHAPE-SPEC-TO-MAP-ALIGNMENT-2026-12.md)
- Onshape SK 层规格 v0.6（`ONSHAPE-SK-LAYER-SPEC.md`，Owner 提供；15 函数）
- Onshape OP 层规格 v0.6（`ONSHAPE-OP-LAYER-SPEC.md`，Owner 提供；55 op）
- Onshape Part Studio 接口规格 v1.1（`ONSHAPE-PART-STUDIO-INTERFACE-SPEC.md`，
  Owner 提供；122 非概念接口；coverage matrix/JSON 仍待生成）
- [草图/约束/特征树路线评估](./SKETCH-CONSTRAINT-FEATURE-TREE-ROUTE-ASSESSMENT-2026-12.md)
- [建模架构与数据管理评估](./MODELING-ARCHITECTURE-ASSESSMENT-2026-11-30.md)
- [参考架构 v1](./REFERENCE-ARCHITECTURE-V1-2026-12.md)
- [Phase 0.5 架构硬化计划](./PHASE-0.5-ARCHITECTURE-HARDENING-2026-12.md)
- [Phase 0.5 W4 Spike 结果](./PHASE-0.5-W4-SPIKE-RESULTS-2026-12.md)
- [W4 Region 身份集成发现](./W4-REGION-IDENTITY-INTEGRATION-FINDINGS-2026-12.md)
- [W4 Cache/Undo 一致性发现](./W4-CACHE-UNDO-COHERENCE-FINDINGS-2026-12.md)
- [Feature Manifest v0](./FEATURE-MANIFEST-V0.md)
- [ADR-G2-01 Feature Manifest](./ADR-G2-01-feature-manifest.md)
- [ADR-G2-02 Output/Topology/Selection](./ADR-G2-02-output-topology-selection.md)
- [ADR-G2-03 Typed Workspace Tabs](./ADR-G2-03-typed-workspace-tabs.md)
- [ADR-G2-05 History-Ordered Feature Graph](./ADR-G2-05-history-ordered-feature-graph.md)
- [ADR-G2-08 Undo/Pull/Cache Boundary](./ADR-G2-08-undo-pull-cache-boundary.md)
- [ADR-G2-12 Schema/BIS Freeze Direction](./ADR-G2-12-schema-bis-freeze-local-lan.md)
- [能力与成熟度矩阵](./MODELING-CAPABILITY-MATRIX-2026-11-30.md)
- [Part Studio Phase 1 范围 D1](./PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md)
- [共享 Feature RPC 契约](../../luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts)
- [Web Feature Tree](../../luban-cad/apps/web/src/modules/part-studio/tree/FeatureTree.tsx)
- [Web Undo/Redo](../../luban-cad/apps/web/src/modules/part-studio/hooks/useUndoRedo.ts)
- [Web Auto Push](../../luban-cad/apps/web/src/modules/part-studio/hooks/useAutoPush.ts)
- [BRepData Geometry](../../itwinjs-core/core/common/src/geometry/ElementGeometryFB.ts)
