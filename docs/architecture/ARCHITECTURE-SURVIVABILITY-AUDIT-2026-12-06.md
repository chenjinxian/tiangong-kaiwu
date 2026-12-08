# 架构生存性红队审计（2026-12-06，Proposed）

> 状态：**只读红队审计结论；不是 Gate、不是 ADR 批准、不是实现授权、不是发布结论。**
> 依据：公开主仓、私有建模后端、私有 Hub、内核/native、TrueForm、ACIS 研究仓、
> DanQing 与附属仓的独立源码审计；私有源码级证据只保存在受控证据区，本文件不含
> 私有路径、密钥、native 构建证据或客户数据。
> 现行状态不变：**G0 NO-GO、G1 formal 0/15、Stage 1 未启动；无 release。**
> **计数注明：文中 1129 shared 单测等为 2026-12-06 审计时点；审计时点基线为
> 31 modules / 43 test files / 1363 tests（modeling 31 files / 1018 tests）。
> 2026-12-07 DOCS-CLEAN3 当前最终为 shared 47 test files/1620 tests、
> modeling 34 files/1236 tests、freeze 33 modules `35b19c43…`（manifest
> `24875080…`）；DOCS-FINAL 的 46/1578、`c62d1a58…`、31/43/1363 与 FIX3 的
> 46/1574 非当前值。
> 本审计不回溯改写审计结论。**
>
> **2026-12-06 INT 状态补充（2026-12-07 注）：N3/N3B/N3C/N3D/N3E 已在 public
> core/editor/web 入口实现 blocked-capability fail-closed（Thicken=`blocked-license`；
> DeleteFaces face=`blocked-kernel`；edge-only 删除保留；unknown op=
> `blocked-unknown-capability`）。native 运行时握手已实现（X-07 退出项），但
> **X-07 例外仍 open**：G3（2026-12-07）已完成 N3C 握手正向/缺失与 N3E
> editor IPC 门隔离栈 PASS；N3C 未知数值 op、N3D 请求快照负例、三个非 op 入口
> （getMassProperties/updateElementGeometryCache/generateElementGraphics）真栈、
> 发布产物、托管 native CI、进程内 `_nativeDb` 旁路未做（N7-FIX3 已补齐 public
> core 非 op 入口），N9C 仅 N3B narrow PASS；**S-11 未关闭**，Gate/Stage 不变。
> X-29 已由 N8 关闭。详见 `PUBLIC-BLOCKED-CAPABILITY-GATE-2026-12-06.md`。**

---

## 0. 总裁决

### 0.1 一句话

**目标架构的骨架是对的；当前实现和目标契约本身都还不足以支撑 Onshape 级专业 CAD。
继续按 122 接口铺功能，会先把临时假设固化成数据/契约；必须先完成 5 个“失败即改
路线”的验证，再进入功能广度。**

### 0.2 分级裁决

| 对象 | 裁决 | 含义 |
|---|---|---|
| 目标路线（四平面 + iTwin/BIS + FeatureOp + 有序历史 + 持久身份 + solver-neutral + ACIS 基线/TrueForm 第二后端 + MS/GS 分离） | **CONDITIONAL GO** | 没有发现必须整体推翻的方向性错误；但 5 个承重假设没有真实栈证据 |
| 当前产品实现 | **NO-GO（Onshape 级）** | 仍是单链 Part Studio 原型：追加式历史、legacy 拓扑 ID、solved 坐标写 params、无 GS、无 typed workspace |
| 单用户 Part Studio 原型 | **CONDITIONAL GO** | 有真实内核、事务、求解 worker、直改门禁；可在受控范围继续用，但不能外推为专业平台 |
| Onshape 全量平台 | **架构不足** | 文档权威/分支合并/实时协同/领域状态/互操作与数据可迁移性存在未解缺口；需要路线 C hedge 或明确缩减范围 |

### 0.3 最危险的承重假设（未证）

1. **内核能给 MS 提供唯一、可持久的面/边/顶点 lineage。**
   当前内核的 FaceId 是 `(nodeId, entityId)`，split 后多个子面共享同一 ID；
   vertex ID 由相邻三面派生，sheet vertex 不可用。若 MS 命名服务无法从内核拿到
   split/merge/pattern 的唯一 lineage，ID-first、fail-closed、QuerySpec 的拓扑部分
   都会退化为大面积 re-select 或集合改指。
2. **GS 可以成为真正的纯函数求值器，而不破坏 iTwin 写回、undo 和标准工具生命周期。**
   当前 evaluator 直接接收 `IModelDb`/`EditTxn` 并通过 `db.createBRepGeometry` 写回；
   抽成无 briefcase 的 GS 是重大重构，不是“加一个进程池”。
3. **草图 v2 领域足够完整，且设计参数与求解结果可以分离。**
   目标 13 实体仍缺 conic、周期样条、矩形变体、文本表达式；DOF/rank、seed→分支、
   anti-flip 没有可执行定义。生产仍把 solved 坐标写回 `params`，并与每次重建的
   nearest-point 选择耦合。
4. **单一生产实现。**
   `shared` 已有约 94k 行参考运行时，但与生产 backend 的 `FeatureService/FeatureEngine`
   没有接线或强制对拍；harness 是第三套合成模型。若继续双轨，语义分叉是必然而非风险。
5. **BIS 文档权威能承载 Onshape 级版本/协作。**
   BIS/changeset 是线性历史；没有 branch/merge、实时 op 流、per-user undo 的现成语义。
   目标把这些后置；若产品边界是 Onshape 全量，这是文档权威选择问题，越晚改代价越高。

### 0.4 立即修复（不等待新功能）

1. **契约版本列车**：源码 RPC 1.87、shared 包 1.0.0、本地产物 1.86、已发布后端 1.85；
   用当前源码重建 web 可能被 MS 的 RPC 版本校验直接拒绝。发布/验证前必须统一。
2. **规范冲突清理**：TrueForm“唯一内核”、EDE 执行器、DAG 拓扑调度、几何回退、
   shared 运行引擎归属、direct-edit group 基数等冲突必须在 Phase B 前裁决。
3. **blocked-license 的 native fail-closed**：ThickenSheet 在 native 仍可经 PSBRep op 16
   执行；产品当前未调用，但 ADR-MAP-10 明确“永远不接”，必须在 native/服务入口加门禁
   或记录例外，不能只靠“没有调用者”。**2026-12-06 N3 更新：public core/editor/web
   已 fail-closed；native 运行时握手已实现（X-07 退出项），X-07 例外仍 open，native ctest/真栈未跑，S-11 未关闭。**
4. **solved 坐标与设计参数分离**：新写路径不得再把 solved 坐标作为设计 params 的唯一
   事实源；旧文档整体标 `legacySolvedSnapshot`。
5. **direct-edit 入历史**：直改当前只打 `overridden` 标记，不进 OpLog/ordered history；
   不能宣称“统一 undo/单一编辑谱系”。

---

## 1. 审计方法与证据等级

- 6 路独立只读审计：建模历史/身份、草图/求解/参数、内核/几何服务、Hub/数据/协作、
  公开契约/前端、独立整体路线与附属仓；另由主审计做源码复核。
- 证据分三级：`[事实]` 源码/配置可直接验证；`[推断]` 由源码行为推导但未真栈运行；
  `[文档承诺]` 只在 ADR/设计文档中存在，当前 not-run。
- 本审计**不运行**产品测试、不启动服务、不构建 native、不修改产品代码；所有
  “通过/失败”均指静态证据，不是 Gate 证据。
- 311 个 harness case、1129 个 shared 单测和 25/25 run-all 是**参考模型自检**，
  不是生产路径证据；不得用于宣称专业能力或 Gate 通过。

---

## 2. 什么是正确的（必须保留）

1. **iTwin/BIS 作为文档平面**：typed tab、changeset、checkpoint、ACL、tile、标准事务/
   事件仍是底座；不要引入第二套模型库或第二套持久化。
2. **FeatureOp 是唯一公共参数化写信封**；direct edit 继续走 `EditTools.startCommand` +
   标准 IPC；GeometryOp SPI 只能是内部求值接口，不是第二个公共建模 API。
3. **用户可见历史是有序 feature list**；底层 DAG 只做依赖合法性、cycle、dirty closure
   和失效传播；禁止任意拓扑排序执行。这比“自由 DAG 执行”更符合 Onshape 语义。
4. **持久身份 ID-first + fail-closed**：禁止 ECInstanceId/bodyKey/index/area/nearest
   作为持久身份；0/1/>1 必须显式处理；签名只做 matcher。
5. **solver-neutral IR + 独立 solver 进程**：libslvs 只留在适配层/SaaS worker；
   绳墨可替换；native 求解不得阻塞 MS 主线程。现有 worker host 的崩溃/超时/租户
   队列/身份握手是应保留的工程资产。
6. **进程边界做 native 崩溃隔离**：ACIS/SEH 会杀进程，worker threads 不够；
   GS/MS 监督子进程方向正确。是否进一步做成独立网络服务另议。
7. **ACIS Modeler+Polyhedra 作为受控生产基线，TrueForm 分阶段第二后端**；
   不把 TrueForm M0 当可用后端；不把研究 ACIS/NODS 接入产品。
8. **Hub 模块化单体 + worker**，不是微服务；changeset 结构性不可变、封账校验真实字节、
   checkpoint worker 真生成/readback，这些是应保留的资产。
9. **契约化迁移纪律**：双读、唯一映射才迁移、未知高版本 fail-closed、旧 fixture/
   dry-run/rollback；文档版本门和显式迁移是正确方向。
10. **AI 复用现有 toolId/FeatureOp/事务**，破坏性操作 HITL；不要另起几何生成 API。

---

## 3. 逐仓裁决

### 3.1 公开主仓 `tiangong-kaiwu`

| 维度 | 结论 |
|---|---|
| 目标角色 | 正确：产品壳 + 第一方 editor/viewer + shared 契约 + harness/发布验证 |
| 当前能否支撑专业 CAD | **NO-GO**：shared 运行引擎未接生产；新旧契约无映射；无 typed workspace；pick 逐面 RPC；web 镜像非 hermetic |
| 最严重问题 | 契约版本列车断裂；shared 94k 行运行引擎与生产 backend 双轨；selection 仍是 `nodeId/entityId`；direct-edit/FeatureOp 未共享 journal/undo；editor-backend 不进 CI；大模型无基线 |
| 应保留 | 五区壳、标准工具基类、FeatureOp 契约、registry/page-map、freeze 工具、真实栈 e2e 纪律 |

**结论**：作为产品壳和契约/工具基座方向正确；但当前不是“目标架构已实现”，
更像“旧 Part Studio 产品 + 新契约/参考层并存”。

### 3.2 私有建模后端 `luban-backend`

| 维度 | 结论 |
|---|---|
| 目标角色 | 正确：MS 是会话/唯一 BIS 写权威；GS/solver/checkpoint/WA 分进程 |
| 当前能否支撑专业 CAD | **CONDITIONAL/NO-GO**：有真实 FeatureService/FeatureEngine/solver worker/direct-edit 门禁，但历史/端口/身份/参数仍是 legacy |
| 最严重问题 | 追加式插入、tail-only 删除、planner-only rollback、sketch 不是一等历史行；reorder 忽略 sketch 边；单输出 + multi-target 特例；pattern/mirror 隐藏 cache 读；split 同 ID 多命中全部消费；直改不入历史；两套 undo；FeatureOp 无幂等/opId；失败后旧 body 仍可被下游读 |
| 应保留 | 会话隔离 enforce、写租约、direct-edit gate/ACL hook、文档版本门/显式迁移、FeatureGraphPrecheck/FeaturePlan、solver worker host、真实 kernel 路径 |

**结论**：这是当前最接近生产的仓，但它是“可工作的单链原型”，不是目标有序历史/
多输出/ID-first 模型；继续在该模型上铺特征会固化错误契约。

### 3.3 私有 Hub `imodelhub-services`

| 维度 | 结论 |
|---|---|
| 目标角色 | 基本正确，但“元数据权威”表述不完整：Hub 还拥有内容 locator、checkpoint、briefcase/lock、duplicate/restore 作业面 |
| 当前能否支撑专业 CAD | **CONDITIONAL**：账本/ACL/checkpoint 部分硬化；默认 ACL/OBO/归因关闭；push 无持久 outbox；NV 不绑 checkpoint；单卷无 DR |
| 最严重问题 | 共享 API key 在内容面可绕过；sealed terminal changeset 可被软删（append-only 可被隐藏）；clone/fork baseline 未重写目标身份；push 无 durable ack；NV/changeset 打开语义不一致；单 MS 实例/进程内租约；无 PITR/对象版本化 |
| 应保留 | deny-wins ACL、结构性不可变触发器、真实字节封账校验、checkpoint worker readback、审计/迁移 bootstrap、单实例启动门禁 |

**结论**：平台数据面方向正确，但不能把“Hub=元数据”当完整权威矩阵；内容/job/
command 平面必须显式建模，否则 MS/Hub 写顺序与失败补偿没有定义。

### 3.4 内核/native `imodel-native`

| 维度 | 结论 |
|---|---|
| 目标角色 | 正确：SolidKernel/PSBRep/BRepCore 作为几何原语层 |
| 当前能否支撑专业 CAD | **CONDITIONAL**：ACIS 能力可做 Part Studio 核心；拓扑命名/进程隔离/许可门禁/曲面/钣金/互操作未证 |
| 最严重问题 | FaceId split 后多面共享、vertex 由三面派生、Loft 不赋拓扑 ID；ThickenSheet 在 native/PSBRep/editor IPC/前端 Tool 全链 fail-open（审计时点；**2026-12-06 N3：public core/editor/web 已 fail-closed；native 运行时握手已实现（X-07 退出项），X-07 例外仍 open；真栈未跑；S-11 未关闭**）；NODS 链接开关/反编译资产存在；owner 创建路径缺 SEH 守卫；BRep 无 format/kernel 标签且 reader 一律 ACIS；PSBRep 无运行时版本握手；内核仍在 MS 进程内 |
| 应保留 | SolidKernel.h 门面、PSBRep 版本化意图、精确质量属性/拓扑查询、BRepCore 失败 fail-closed、native provenance/ctest 纪律 |

**关键补充（内核源码审计）：**

- **Thicken 全链 fail-open（审计时点）**：`SolidKernel.h` 暴露 `ThickenSheet`，native ACIS modify
  实现（私有）直接调用 sheet-thicken API（私有），PSBRep op 16/BRepOp 6 直接分发，editor backend 暴露
  `solidModelingIpc.thickenSheets`，editor frontend 还注册 `ThickenSheetElementsTool`；
  UI `capabilities` 的 `gated` 只隐藏 ribbon，不阻止 key-in/IPC/Agent/core-common API。
  ADR-MAP-10 明确“永远不接”，所以必须在 native/服务入口 fail-closed，或 Legal 明确授权。
- **NODS 风险**：canonical native 的 CMake 有 `ITWIN_ACIS_USE_NODS` 本地开关，可把
  研究/反编译派生静态内核链进 `iTwinBRepCore`；该块被 `skip-worktree` 隐藏，工作树
  存在 NODS 构建缓存。当前 `dist-backend` 的 `imodeljs.node` 与非 NODS Delivery 哈希
  一致（未发现已发布污染），但 release 必须硬拒绝该开关/研究仓路径。
- **owner 路径 SEH**：keyed 路径有 SEH 分级，但 owner 全局创建路径只有 C++
  `catch(...)`，不捕获 Windows SEH；extrude/sweep/loft 的 AV/栈溢出可越过 owner 杀死
  MS，所有会话/租约/briefcase 一起丢失。
- **持久化无标签**：BRep 落盘是 ACIS SAB，但 `BRepData` 没有 `format/kernel/writer/
  minReader`；落盘 opcode 仍叫 `ParasolidBRep`；reader 一律走 ACIS restore。若旧数据
  是真正的 Parasolid 流，或未来 TrueForm 写入，当前无法判定/迁移；TF4 的“未知 tag
  拒绝”无法实现。
- **Loft 无拓扑 ID**：`PSBRepCreate.cpp:491` 调用 `BodyFromLoft(..., nullptr, false)`，
  不传 nodeId；loft/孔 countersink 产物的面/边无 `AcisFaceIdAttrib`，下游 fillet/
  chamfer/moveFace/draft 的 op31/op36 会失败。
- **版本握手**：PSBRep 38 op 只有源侧哈希冻结，无运行时 interfaceVersion；TS 侧枚举
  独立手抄，native 冻结不会自动校验。

**结论**：内核是当前产品真实能力来源，但“持久拓扑命名”不能只靠 MS naming service
补丁；必须和内核 lineage 共同设计并做 torture spike。TrueForm 目前只是 M0。

### 3.5 TrueForm

- 15 个 tracked 文件，只有 `TrueForm.h`/`TrueForm.cpp` 版本/状态 API；README 明确
  M0 scaffold，不是生产几何路径。
- **裁决：NO-GO 作为当前依赖；GO 作为长期第二后端研究轨道。**
- 不能宣称 TrueForm 已接入、可切换、可生产；M1/TF4 前不得做 SAB/双写切换。

### 3.6 ACIS 研究仓与 NODS

- 研究/反编译资产不得进入产品 DAG、release、Delivery 或 TrueForm 输入；
- `ITWIN_ACIS_USE_NODS` 链接开关是法律/供应链最高风险，release 构建必须硬拒绝；
- 保持隔离、Legal 清理、备份/归档，不执行删除。

### 3.7 DanQing 与附属仓

- DanQing 是独立渲染/参考项目，不是交互视口；Qt/FreeCAD/CC-BY 数据许可需清理；
  不接入产品。
- `modeling-app`、`viewer`、`object-storage`、`usd-brep`、`FreeCAD`、`SolveSpace`、
  `filament` 等均为参考/官方客户端；不得成为第二事实源或产品链接。
- `imodel-native-2.2.5`/旧归档是重复 native checkout，违反 P0-08 “一个 canonical
  native”；研究 ACIS、反编译资产、取证/私有文件目录是敏感/研究资产；
  `onshape-parity-data` 是私有 oracle 数据。均需隔离/归档（不删除）。

---

## 4. 目标路线裁决：哪些承重正确、哪些欠证、哪些可能方向错误

### 4.1 承重正确

- 四平面分离：Document/Definition/Modeling/Projection；
- Feature → Op → Kernel，单一 evaluator；
- 有序历史 + 底层依赖 DAG；
- 持久身份 ID-first + fail-closed；
- solver-neutral + 独立 solver 进程；
- GS/MS 进程隔离（不是 worker threads）；
- Hub/MS/GS 角色拆分；
- 版本化契约/迁移/旧 fixture/回滚。

### 4.2 欠证（必须 spike）

| # | 欠证项 | 失败后果 |
|---|---|---|
| 1 | 拓扑命名成功率 | 专业用户大量 re-select；历史编辑不可用 |
| 2 | direct edit 可重放 | 直改成为第二事实源；undo/冷开不一致 |
| 3 | GS/CAS/ports 实现 | 纯几何服务不成立；崩溃隔离与写回语义冲突 |
| 4 | branch/merge over BIS | Onshape 全量协同/版本不可达 |
| 5 | Assembly 3D solver | 装配只是数据壳 |
| 6 | STEP/healing 许可与质量 | 制造互操作不成立 |
| 7 | 性能/取消 | 大模型不可交互 |
| 8 | 领域状态（钣金/焊件/工程图/PMI） | “新 family 只加 definition/op”不成立 |
| 9 | CAS/BIS 跨存储原子性/GC | 数据损坏/dangling artifact |
| 10 | EDE 退出/单一 evaluator | 三路径永久并存；undo/dirty 双权威 |

### 4.3 可能方向错误 / 需要修正的表述

1. **“BIS 是 CAD 历史/协同权威”表述过度。**
   BIS 应承载文档/版本/ACL/元数据；设计历史由应用层 op journal/ordered history 承载。
   branch/merge/real-time 不能自然从线性 changeset 得到；若产品要求，需路线 C。
2. **“artifact 一律是 derived”不成立。**
   import、direct edit、旧 kernel 产物可能是唯一可读副本，属于 durable fact；不能按
   缓存随意 GC；CAS 与 BIS 需要事务/outbox/GC 策略。
3. **GS 独立可部署服务偏早。**
   进程隔离必要；但独立网络服务会引入发布/租户/配额/观测/CAS 生命周期。当前阶段应
   先做 MS 内模块 → 监督子进程池，证明协议/性能后再服务化。
4. **ACIS + TrueForm 双轨缺中立 BRep 格式。**
   旧文档是 ACIS SAB，TrueForm M0；没有中立 reader/writer，切换后端是数据单向门。
   TrueForm 第二后端必须同时解决 SAB 兼容/重求值/拓扑身份/回滚。
5. **recipe 不等于 Onshape FeatureScript。**
   recipe 是声明式 op 组合；若目标是 Onshape 全量自定义特征，需要语言/VM/沙箱/版本，
   当前只覆盖内部/AI 场景。
6. **direct edit 有三条语义。**
   `moveFace` FeatureType、EditTools 直改、target 的 direct feature record + GS replay
   尚未统一；必须先裁决唯一实现，不能三轨并存。
7. **四平面缺 Job/Control/Artifact 平面。**
   ADR-MAP-11 临时加了 Job plane；控制面（ACL/lease/audit）与 artifact/CAS 没有正式
   位置。建议显式扩展为 5–6 平面，避免 Hub/MS/GS 边界重叠。
8. **P0-01/P0-06 字面张力。**
   目标把几何求值、选择、undo、artifact 移出 iTwin；文档声称“不改变 P0-01”不足以
   解决。必须明确：BIS 是文档/版本权威；GS/CAS 是派生；或走 P0 例外/ADR。

---

## 5. 当前实现的 P0/P1 缺口（脱敏）

> 私有源码逐行证据保存在受控证据区；本节只写裁决与场景。

### P0

1. **生产引用仍是 elementId/kernel 数字 ID。**
   `bodyKey=ECInstanceId`、`LubanTopologyId{nodeId,entityId}`；无 RefScope/version pin；
   backend 无 NamingService/PersistentRef 接线。copy/fork/冷开/boolean 后引用不可靠。
2. **拓扑引用是集合语义，不是 fail-closed 的 name。**
   split 子边继承同 ID；反向查找多命中时 fillet/shell/moveFace 全部执行，没有
   ambiguous/fail-closed；用户选一条边，布尔后可能倒两条。
3. **历史是追加式单链 + 显示游标。**
   插入只追加尾；删除只允许链尾/每 body 链尾；rollback 只切树不切几何并阻止写；
   sketch 无持久 historyPosition；reorder 只校验 feature→feature 边，可把特征移到
   其 sketch 之前；boolean/NEW-body 抑制语义不等价于“特征不存在”。
4. **多输出/ports 只是校验器。**
   生产 cache 是单输出 + multi-target 特例；下游遇 multi-target 直接拒绝；ports/
   featureSetRefs 从未进入生产图预检；split/pattern/mirror 需要重写 cache/写回/下游。
5. **pattern/mirror 隐藏 cache 读。**
   featurePattern/featureMirror 直接读源缓存，不建 feature-set 依赖边；热路径不会把
   它们标脏，冷重建却会重算；源按 params 数组顺序执行，不按 feature-list 顺序。
6. **两套 undo + 无 command envelope + 直改不入历史。**
   native undo 是整文档栈、可跨 Part Studio；OpLog 语义 undo 只支持 updateParams/
   updateVariables；FeatureOp 无 opId/baseRevision/idempotency；直改只打 overridden
   标记，不进 OpLog/历史；超时重试可重复插入。
7. **草图 solved 坐标写回设计 params。**
   `writeSketchSolvedState` 把 solved 坐标合并进 `params.entities`，注释明确“定义+当前解
   合一”；旧文档无法区分 authored/solved；每次重建仍 nearest-point 选择弧端点/切点/
   offset 侧；v2 迁移/分支身份不可证。
8. **草图域与目标 IR 未闭环。**
   生产 5 实体/19 约束；目标 13 实体缺 conic、周期样条、矩形变体、文本表达式；
   DOF/rank、seed→分支、anti-flip 无可执行定义；non-dimension 约束无逐 kind 绑定形状；
   profile 自交/嵌套用采样折线判定；regionIndex=面积降序、无 RegionId/signature。
9. **GS 尚未存在。**
   几何求值仍在 MS 进程内、直接 `IModelDb.createBRepGeometry`；没有 EvalRequest/
   ArtifactManifest/CAS/sourceToken；抽纯 GS 是重大重构。
10. **契约版本列车断裂。**
    源码 RPC 1.87.0（审计时点；2026-12-07 当前 1.88.0）、shared 包 1.0.0、本地产物 1.86.0、发布产物 1.85.0；用当前源码
    重建 web 可能被 MS 拒绝；IPC/modeling freeze 未进 CI。

### P1

11. **失败后旧几何仍可被下游读。** 源特征 status≠0 时 body 保留旧几何；
    `getBodies` 不检查源 status；没有 output-level validity/last-healthy/blocked。
12. **Feature.params 无版本锚点。** 文档级 paramsVersion=1；Feature 无 paramsVersion；
    FeatureOp 无客户端声明版本；新旧客户端混跑可能丢字段。
13. **无 typed tab/WorkspaceModule。** 全局 store 单例、单页面、单连接；加 Assembly/
    Drawing 必改 Part Studio；多 tab 状态/选择/undo 未隔离。
14. **selection 无 occurrence path。** `CanvasSelection` 仍是 bodyKey+topologyId；
    新 modeling-selection-adapter 未接生产。
15. **大模型性能无基线。** 逐面 `getClosestPoint` RPC（27 面约 50ms）；tile facet 串行；
    无 1k feature/5k constraint/千面装配预算。
16. **shared 承载约 94k 行运行引擎。** 根 barrel 导出 NamingService/QueryEngine/
    FeatureExecutor/PDM/Collaboration；发布产物未包含这些模块；后端另写实现；harness
    是第三套合成模型。
17. **Feature Manifest 不是单一来源。** shared union、opDsl、后端 registry、formFields、
    ribbon、capabilities、AI spec 多处手写；无 manifestHash/运行时握手。
18. **direct-edit group 基数冲突。** `direct-edit.ts` 规定一个 group 不得聚合两个直改行/
    两个物理事务；ADR-MAP-09 允许一个 group 含多个 OpLog 行/多个 native txn；混合
    “特征+直改”未裁决。
19. **Hub 默认 ACL/OBO/归因关闭；共享 API key 可绕过内容面。**
20. **Hub push 无持久 outbox；Named Version 不绑真实 checkpoint；clone/fork baseline
    身份未重写；sealed terminal 可软删；单卷无 PITR/DR。**
21. **Thicken/DeleteFaces 的 blocked 能力 fail-open（审计时点）。** Thicken 在 native op16、BRepOp6、
    editor `solidModelingIpc.thickenSheets`、前端 `ThickenSheetElementsTool`、core-common
    API 全链可调；DeleteFaces 也可经 op22/editor tool 调用。UI `gated` 只隐藏 ribbon，
    不阻止 key-in/IPC/Agent。ADR-MAP-10 要求“永远不接”，当前不成立。
    **2026-12-06 N3 更新：public core/editor/web 入口已 fail-closed（Thicken=
    `blocked-license`；DeleteFaces face=`blocked-kernel`；edge-only 删除保留；
    unknown op=`blocked-unknown-capability`）。native 运行时握手已实现（X-07 退出项），X-07 例外仍 open，真栈未跑，
    S-11 未关闭；见 `PUBLIC-BLOCKED-CAPABILITY-GATE-2026-12-06.md`。**
22. **BRep 持久化无格式/内核标签，旧数据裁决不可实现。** `BRepData` 无
    format/kernel/writer/minReader；落盘 opcode 仍叫 `ParasolidBRep`；reader 一律走
    ACIS restore；旧 Parasolid 流/未来 TrueForm 流无法区分；TF4 的未知 tag 拒绝无法做。
    Loft 不赋 nodeId，产物无持久拓扑 ID，下游引用直接失败。
23. **owner 创建路径缺 SEH 守卫。** keyed 路径有 SEH 分级；owner 全局路径只有 C++
    `catch(...)`，不捕获 Windows SEH；extrude/sweep/loft 的 AV/栈溢出可杀死 MS 进程，
    所有会话/租约/briefcase 丢失。
24. **NODS 研究内核可被本地构建链入产品 native。** `ITWIN_ACIS_USE_NODS` 开关被
    skip-worktree 隐藏；工作树有 NODS 构建缓存；当前发布产物未发现污染，但 release
    必须硬拒绝该开关、研究仓路径和 skip-worktree 构建。

---

## 6. 规范冲突登记（必须在 Phase B 前裁决）

| # | 冲突 | 位置 | 应采用 |
|---|---|---|---|
| C-1 | TrueForm 被写成“唯一几何内核/生成物来源”，但当前生产是 ACIS，TrueForm M0 | `CANONICAL-SOURCES.md`、`luban-cad/CLAUDE.md` 铁律 4 | 改为“ACIS 受控生产基线；TrueForm 长期第二后端” |
| C-2 | 根规范说“特征求值走 iTwin EDE”，ADR-MAP-01 说 EDE 仅存储/通知，不是执行器 | `CLAUDE.md:73`、ADR-MAP-01 §2.1 | 由 Owner 明确 supersede/P0 例外，并同步根规范 |
| C-3 | 旧工业文档说“DAG 拓扑排序执行、treeIndex 仅显示”，ADR-MAP-08 说 history-ordered 执行、DAG 只做校验/失效 | `09-INDUSTRIAL-TARGET-ARCHITECTURE.md` §7.2、ADR-MAP-08 §2.1 | 以 ADR-MAP-08 为准，修旧文档 |
| C-4 | 旧文档允许“几何回退/查询命名”，新 ADR 禁止 nearest/area/index fallback | `09` §9、ADR-MAP-03/06 | 只允许显式 QuerySpec/用户重选；禁止隐藏几何回退 |
| C-5 | ADR-G2-02 说 `orderKey` 只作显示/tie-break，ADR-MAP-08 说 historyPosition 是语义执行序 | `ADR-G2-02` §2、ADR-MAP-08 §2.1 | 标 ADR-G2-02 被 supersede；historyPosition 是语义 |
| C-6 | 目标说 shared 只放契约，AG1 BIS 设计又称后端复用“纯契约/校验”；shared 实际含运行引擎 | `CROSS-REPO...`、`AG1-BIS-SCHEMA...` | 二选一：单一生产引擎包，或 reference-only + 产品 conformance gate |
| C-7 | `direct-edit.ts` group 基数 vs ADR-MAP-09 多事务组 | `shared/src/modeling/direct-edit.ts`、ADR-MAP-09 §2.4 | 统一为“一个 group 可含多物理事务”，直改/特征混合需明确 |
| C-8 | `PersistentRef` 无 `OutputRef`/`featureInstancePath`，但 ADR-MAP-03/08 要求 | `shared/src/modeling/identity.ts`、`feature.ts` | Phase B 前冻结 canonical `OutputRef + FeatureInstancePath + rowId` |

---

## 7. 修正后的目标架构（建议）

### 7.1 权威矩阵补齐为 5–6 平面

| 平面 | 权威 | 不应承担 |
|---|---|---|
| Document/Version | Hub/BIS：文档、changeset、checkpoint、NV、ACL 元数据 | 几何求值、feature 历史执行 |
| Command/Journal | MS：opId/baseRevision/groupId/idempotency/receipt/journalSeq | 长期文档历史 |
| Definition | shared：类型/registry/manifest/validator/纯代数 | 运行时引擎/持久化 |
| Modeling/Evaluation | MS 会话 + GS 纯求值进程 + solver worker | Briefcase 持久化/ACL 权威 |
| Artifact/Content | CAS + Hub 对象存储；import/direct-edit artifact 可为 durable fact | 被当纯缓存随意 GC |
| Projection | viewer/tile/材质化几何 | 数据事实/选择持久身份 |

### 7.2 单一实现原则

- shared 只保留契约/类型/校验/解析/hash/错误码；运行引擎二选一：
  1. 独立生产包（如 `@luban-cad/modeling-engine`），MS 与 harness 共用；或
  2. `modeling-reference` 仅作 oracle，产品 CI 用同一 corpus 经真实 RPC/backend 跑通。
- 不允许 shared 参考引擎、backend 生产引擎、map-harness 合成模型三套语义并存。
- `123`-row registry/122 接口是 catalog，不是实现证据；先做 10–15 个代表接口的端到端
  conformance，再扩展。

### 7.3 身份/历史/参数

- 内核提供 face/edge lineage；MS 命名服务分配持久 ID；split/merge 必须有 successor/
  lineage；>1 必须 ambiguous/fail-closed，不得集合消费。
- 有序历史：持久 rowId/historyPosition/五态 status；sketch/plane/variable/composite/
  direct edit 全部 history 行；rollback 真实 prefix；reorder 校验所有输入边。
- params 只存设计值/表达式/版本；solved 结果放 SketchSolveResult/SketchOutput/CAS；
  旧文档整体 `legacySolvedSnapshot`；下游按 sketchRevision 读输出。
- 草稿 v2 冻结前补齐 conic/周期样条/矩形变体/文本表达式、约束绑定矩阵、DOF/rank、
  seed→分支、anti-flip、profile 精确相交。

### 7.4 进程/服务边界

- GS 先做 MS 内模块 → 监督子进程池；不要先做独立网络服务。
- 范围/性能证明后再服务化；服务化时保留 EvalRequest/ArtifactManifest/sourceToken/
  CAS，但不要引入独立租户/配额面。
- 内核崩溃隔离以进程为最小单位；checkpoint/import/export 走 job worker；WA 先持久化
  再 ACK；MS push 加 durable outbox/ack。

### 7.5 产品边界

- **边界 1（推荐先做）**：单写者 Part Studio + 基本装配的专业核心。路线 A 可行。
- **边界 2（Onshape 全量）**：A 单独不足；需要路线 C hedge（服务端权威 op 流 + 自有
  版本图/文档权威），或明确缩减范围。B（开源几何 + 自研文档层）只作为组件/备选，
  不作为整体替换。

**路线建议：A now + C hedge + B components。**

- **A now**：继续 iTwin/BIS 文档基座 + FeatureOp + 有序历史 + ACIS 基线 + 进程隔离；
  这是与现有资产最连续、风险最低的近中期路线。
- **C hedge**：把 op journal/feature graph 设计成可独立成为设计历史权威的层；BIS 只做
  文档/版本基座。若 branch/merge/实时/多写者成为硬需求，可迁移到服务端权威 op 流 +
  自有版本图，而不推倒 Part Studio 语义。
- **B components**：SMLib/OpenUSD 等只作为第二内核/中立 BRep 格式的评估对象，不作为
  整体文档层替换。

**Owner 现在必须裁决的三件事（不能留给实现阶段）：**

1. **产品边界**：是否包含 branch/merge、实时协同、drawings/sheet metal/weldments/
   MBD/PMI、公开 API/SDK 生态？若包含，BIS 线性 changeset 不是足够的文档权威，
   必须现在设计路线 C 的 op journal/版本图，而不是等 AG6。
2. **BIS 的角色**：BIS 是“文档/版本/ACL 基座”，还是“CAD 历史/协同权威”？
   本审计建议前者；设计历史由应用层 op journal/ordered history 承载，BIS 只持久化。
   这决定 branch/merge/实时协同的未来迁移成本。
3. **几何数据与许可路线**：ACIS SAB 是当前唯一持久几何；TrueForm M0 无 SAB 读写；
   STEP/healing/InterOp blocked。必须裁决 ACIS Legal、TrueForm 时间表、是否引入
   中性 BRep（SMLib/OpenUSD）作为第二格式；否则数据连续性是单向门。

> **裁决状态（2026-12-06）**：D-01..D-12 已于 2026-12-06 按推荐解批准，详见
> `docs/architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`。D-12 仅按登记立场作为
> Phase B 前置门禁，签署时点不构成 ADR-MAP-15/四份 AG1 AIRR 批准；**同日后续 Owner
> 已通过 OD-01..OD-05 另行批准 ADR-MAP-15 与四份 AG1 AIRR**（见
> `AG1-OWNER-DECISION-PACKET-2026-12-06.md`），未解决 findings 转实施待解项。
> 不改变 Gate/Legal：G0 NO-GO、G1 formal 0/15、Stage 1 未启动；
> ACIS/TrueForm/STEP/healing/GPL 仍独立 blocked。

---

## 8. 失败即改路线的验证门（先做，不铺功能）

| # | Spike | 通过判据 | 失败动作 |
|---|---|---|---|
| S-1 | 内核拓扑 lineage torture：改参/重排/suppress/config/pattern 数量/冷开/undo | 0 silent retarget；≥99.5% 引用无干预解析；>1 fail-closed 可诊断 | 限制直改/复杂上游编辑；评估其他内核；或转路线 C |
| S-2 | direct edit replay：Move/Delete/Replace Face/Offset/Flip 经 op plan 重放 | 与 native 结果、undo、冷开、失败原子性一致 | 直改降为非参数化 dumb geometry；A 不满足 Onshape 级 |
| S-3 | GS 纯求值切片：一个 extrude/hole，从 artifact 输入到 ArtifactManifest，无 briefcase | 结果与 MS 内路径一致；undo/写回/stale 零写正确 | 收回 MS 监督子进程；简化协议；不服务化 |
| S-4 | 有序历史：insert/delete middle、rollback-then-build、sketch 行、reorder 跨依赖、suppress boolean | 零写失败/五态/可见性/几何一致 | 重做 BIS schema；不能先做 feature-only history |
| S-5 | 草图 v2：conic/周期样条/矩形变体/文本表达式 + solver-neutral IR + 第二后端 conformance | 同 seed 同分支/solvedHash；DOF/rank 一致；迁移一次性重放 | 缩减草图范围（但不再宣称 Onshape 全量）或改 IR |
| S-6 | 单一实现：shared 契约 vs backend 生产 | 产品 CI 用同一 corpus 经真实 RPC 跑通；无第二套语义 | 停功能，先统一实现；否则永久分叉 |
| S-7 | branch/merge over BIS | 分支/合并/冲突/NV/checkpoint/ACL 全链 0 丢失 | 文档权威转路线 C；BIS 降为投影 |
| S-8 | 性能/取消：200/1000 feature、1k/5k constraint、10k occurrence | Owner 批准 p50/p95；cancel ≤100ms；MS 不阻塞 | 收 GS/降范围/改 op 流 |
| S-9 | CAS/BIS 崩溃/GC | 无 dangling/orphan；NV/checkpoint 恢复；GC 不误删 | BIS-only 或加事务 outbox；否则数据完整性不成立 |
| S-10 | STEP/healing 语料 + Legal | dirty-vendor corpus 成功率/诊断达标；书面 Legal | 买商业 SDK 或明确不做 STEP；不承诺首日 |
| S-11 | blocked capability fail-closed：Thicken/DeleteFaces 的所有入口（native/PSBRep/editor IPC/Tool/core-common） | 全部返回同一稳定 `blocked-license`/`blocked-kernel`；零几何/零事务/零 OpLog；native ctest + 真栈 | 删除入口/工具/IPC；不能在运行时靠 UI gated。**2026-12-06 N3：public core/editor/web 已 fail-closed；native 运行时握手已实现（X-07 退出项），X-07 例外仍 open；native ctest/真栈未跑；S-11 仍未关闭。** |
| S-12 | 序列化/旧数据裁决：上游 ParasolidBRep、当前 ACIS SAB、未来 TrueForm、未知/损坏 tag | 旧 ACIS 可读；旧 Parasolid 有迁移或稳定 `unsupported-legacy`；未知/混合 tag 读写前拒绝；dry-run/verify/rollback | 在标签冻结前禁止第二后端写入/TrueForm cutover |
| S-13 | 崩溃隔离：owner 全局创建路径、keyed 引擎、GS worker 注入非 FP SEH/FP SEH/OOM | FP 只失败当前 op；非 FP 只杀 GS worker；MS 存活；op fault/last-healthy；无半写 | owner 路径也杀 MS 时，在 GS 落地前禁止创建类 op 进入生产写路径 |
| S-14 | native/editor 运行时版本握手：旧 native/新 TS、新 native/旧 TS、结构体/op 语义变化 | 启动/首次调用稳定拒绝；无静默错型/半成功；TS 枚举由 manifest 生成或 CI 比对 | 禁止 native/editor 独立升级；所有变更同批发布 |

**任何 S-1/S-2/S-3/S-4/S-6 失败，都必须先改路线或缩减产品边界，不能继续铺 122 接口。**

---

## 9. 建议执行顺序（指示性）

### Phase 0（立即，1–2 周）

1. 统一契约版本列车；重建 backend 产物；release manifest 记录 contract bundle；
   `verify-stack` 的版本检查解析失败改为 fail-closed。
   **2026-12-07 DOCS-CLEAN3 状态：clean commit `0e04e95d…` 已创建并 push
   （HEAD=origin=06cb818307）、未 release；bundle `15c234d9…`（clean，ci/release
   PASS；RPC 1.88.0）；DOCS-CLEAN
   的 `728ae63aab`/`a59829b6…` 为历史；backend 产物重建到 1.88 与 release manifest
   仍未做；Gate 不变。**
2. 清理规范冲突 C-1..C-8；Owner 明确 EDE/TrueForm/shared 归属/direct-edit group。
3. native ThickenSheet fail-closed 或 Legal 例外；NODS release 硬拒绝；canonical native
   去重。**2026-12-06：public core/editor/web 门已实现；native 运行时握手已实现（X-07 退出项），X-07 例外仍 open，
   native ctest/真栈未跑，S-11 未关闭。**
4. Owner 对 AG1 AIRR/ADR-MAP-15 给出批准/条件/拒绝；批准前文本为“未批准不进入
   Phase B”。**2026-12-06 后续：Owner 已批准 OD-01..OD-05（owner-acting，非附条件）；
   Phase B 按 `AG1-IMPLEMENTATION-KICKOFF` 逐域执行，findings 转实施待解项。**
5. 冻结“一个垂直切片”的范围与失败判据。

### Phase 1（垂直切片，4–8 周）

- S-1/S-2/S-3/S-4/S-6 并行；以**一个真实用例**贯穿：
  sketch v2（设计 params + solve output）→ extrude → split/boolean → fillet（拓扑引用）
  → 中间编辑/rollback → undo → push → 冷重开 → 版本钉住。
- 先在 MS 内做同接口模块，再决定 GS 子进程；不要先做网络服务。
- 通过后再进入 AG2 特征广度/AG3 GS/ports。

### Phase 2（契约/身份/端口冻结）

- 补齐 OutputRef/FeatureInstancePath/rowId/paramsVersion；
- Feature Manifest/registry 生成器；typed workspace/SelectionRef；
- direct edit 入历史；统一 command/undo/journal；
- 旧文档 dry-run/verify/rollback + fixture。

### Phase 3（领域与外沿）

- Assembly occurrence/mate 3D solver（独立 IR/进程）；
- Drawing/HLR/PMI；sheet metal/weldment domain ADR；
- STEP/healing 许可与 job service；
- 多实例/外部租约/HA/DR；
- TrueForm TF1–TF7 按阶梯推进，不提前宣称。

---

## 10. 不宣称

- 本审计不关闭 G0/G1/Stage 1，不授权实现、发布、商业部署或多用户；
- 不宣称任何仓已达到目标架构；不宣称 TrueForm/ACES/STEP/InterOp 可用；
- 不宣称 shared 1129 测试、map-harness 311 case、25/25 run-all 是生产证据；
- 不宣称许可项已解决；ACIS/GPL/STEP/healing/TrueForm 仍待独立 Legal；
- 不宣称当前实现满足 Onshape 级专业 CAD；它只满足受控的单用户 Part Studio 原型范围。
