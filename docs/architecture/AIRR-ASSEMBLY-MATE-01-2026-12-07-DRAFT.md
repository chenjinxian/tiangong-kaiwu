# AIRR — Assembly/Mate 首个实现切片（装配 typed tab、occurrence、Fastened mate、solver-neutral IR、BIS 持久化）

> **RED-TEAMED 2026-12-07;** findings at `AG1-DRAFT-REDTEAM-2026-12-07.md`; open Owner questions remain open;
> this file is still DRAFT. Relevant findings: **C01** (AG6 阶段门/Mate UI)、**C02** (assemblyId 分配者)、
> **C03** (CommandEnvelope/undo group)、**C04** (DTO vs shared)、**H06** (solvedHash/receipt)、
> **H07** (revision 类型)、**H10** (reference-fastened)、**M02/M03**、**L02**。
>
> **OWNER DECIDED 2026-12-07（scoped）**：维持 AG6；本 AIRR 仅 **prototype/test-only**
> （无产品 BIS/UI、无 Mate UI；NamingService-only 身份；reference-fastened 仅测试）。
> 见 `AG1-OWNER-DECISIONS-2026-12-07.md` §3。其余 DTO/command/receipt/schema 子问题仍 open。
>
> **状态：DRAFT — Owner scoped to prototype/test-only；不是 ADR；不是产品实现授权；不是 Gate/发布证据。**
> 日期：2026-12-07
> Owner：**待签**（预期 chenjinxian；owner-acting，非独立 ARB/Security/Legal）
> 评审：ARB 未签；Security/Legal 未签
> 关联 Issue/需求：MAP WBS **G-01（assembly occurrence）** / **G-02（mate/3D solver）**
> 的首个受控切片；ADR-MAP-12 AT-21 的装配/配合子集；`AIRR-2026-12-06-TYPED-WORKSPACE-SELECTION-RUNTIME`
> 的 gated Assembly stub 后续；Onshape Help `assemblies` 章（文档级语义参考）。
> 预计影响仓：`luban-cad/apps/web`、`luban-cad/packages/viewer`、`luban-cad/packages/shared`（只消费；
> 若新增 DTO 另立 ADR/版本 bump）、`luban-cad/packages/editor`（预期不改，复用标准工具基类）、
> 私有 `luban-backend/modeling-server`（schema/服务/RPC/solver port，仓外，类别级）；
> `itwinjs-core`/`imodel-native` 预期无源码改动。
> 是否需要 ADR：**是**。ADR-MAP-12（Owner approved 2026-12-05）只冻结 mate/Assembly 的**契约方向**，
> 明确“不是实现授权”；本 AIRR 只评审首个实现切片的就绪性。涉及 **BIS/EC schema、assembly RPC、
> solver port、typed tab 注册**的落地，仍需实现级 ADR（或经 Owner 批准的 ADR-MAP-12 实现附录）与
> 私有仓 schema/迁移评审；ADR-G0-08（装配/工程图/PDM 边界）与 ADR-G0-15（schema/迁移契约）仍为
> **Proposed**，本切片必须与二者对齐，不得以本 AIRR 取代它们。

> **本文件只使用公开、脱敏事实；不含私有路径、私有源码、密钥、客户数据或 native 构建证据。**
> **设计时点：本文所有实现、测试、性能、真栈 e2e 均为 `not-run`。本文不提交、不实现、不发布。**
> **现行 Gate 不变：G0 NO-GO、G1 formal 0/15、Stage 1 未启动、无 release。**
>
> **iTwin API 说明：** 本仓 vendored iTwin.js 当前 fork **没有名为 `ElementRef` 的 occurrence
> 产品类型**；元素引用由 BIS `ElementProps`/`RelatedElement`/`ElementRefersToElements` 与
> ECInstanceId 表达。ECInstanceId 只是 BIS 存储句柄，**不是** assembly/occurrence 的设计身份；
> 聚合/装配实例关系使用 `PhysicalElementAssemblesElements`（`ElementOwnsChildElements` 子类），
> 属性使用 `PhysicalElementProps`/`GeometricElement3dProps.placement`，不使用 `ElementRef` 作为
> 第二套身份系统。

> **阶段门（C01，必须先读）：** 已批准 ADR-MAP-03 §2.6 与 ADR-MAP-12 §2.1 把 Assembly typed
> tab、occurrence placement、`MateDefinition` 与 3D mate solver 放在 **AG6 实现**；ADR-G0-08 §2.3
> 要求在 solver ADR/真栈证据前不做 Mate UI、不做“假装配约束”。因此除非 Owner 显式重排 AG6
> 或批准书面例外，本 AIRR **只能作为 prototype/test-only 切片**（不写产品 BIS/UI、不启用
> 用户 Mate UI），D-A/D-B 不得按含 Fastened Mate UI 的完整首切片签署。
> **REQUIRES OWNER/ARB DECISION (C01)。**

---

## 0. 摘要、边界与请求决策

**一句话：** 建立一个受 feature flag 控制的 **Assembly typed workspace 首个真实切片**：在现有
iTwin/BIS、共享身份/查询契约、标准工具与 `BriefcaseTxns` 之上，完成“**装配 tab + 扁平的 Part
occurrence 插入 + 显式 mate connector 选择 + 一种 Fastened mate + solver-neutral 3D IR + BIS 持久化 +
标准 undo/redo**”的端到端闭环，并用真栈 e2e 证明它不是第二套模型/选择/撤销权威；**不**扩展到
子装配、其余 9 类 mate、Relations、BOM、工程图或大装配性能承诺。该“一句话”目标受上方 C01
阶段门约束：Owner 重排 AG6 前仅允许 prototype/test-only 形态。

本 AIRR 是“首个实现切片”的前置评审，不是 Assembly 产品立项，也不是 G-01/G-02 的完成声明。当前
公开事实：

- `luban-cad/apps/web` 只有 `workspace-runtime` 中的 **gated Assembly stub**（`canOpen:false`、
  `canWrite:false`、`reason:"not-implemented"`、无 BriefcaseConnection）；Part Studio 页签把 Assembly
  视为 unsupported；`assemblyEdit` 能力为 `gated`。没有 Assembly 模块/router/instance list/mate 对话框。
- `packages/shared/src/modeling/mate.ts` 已有 **契约级** `MateDefinition`、`MateConnectorRef`、
  `OccurrencePath`、`RigidTransform`、10 类 DOF catalog、`MateSolveRequest`/`MateSolveResult`、
  `validateMateSolveRequest`、`buildMateSolveRequest`、`MATE_SOLVER_3D_CONTRACT`
  （`mate-solver-ir-3d-v1` / ABI 1）等；**没有** solver、BIS 持久化、RPC handler、UI 接线或产品 allocator。
- `packages/shared/src/modeling/assembly.ts` 已有 occurrence/BOM **读模型**与纯投影/消费门；
  **没有** occurrence 写入、BIS 元素、装配树或产品 route。
- `packages/shared/src/modeling/workspace.ts` 有 `LubanTab`/`WorkspaceModule`/`SelectionRef`
  （含 occurrence path / mateConnector 选择种类）；`workspace-runtime` 是 sandbox host，未接生产。
- 私有 backend 只有 `LubanIpcInterface` 1.1.0 的 `createAssembly`/`listAssemblies`：仅创建/列举
  `PhysicalPartition` + `PhysicalModel`，**没有** occurrence/mate/BOM 语义；公开仓无产品调用者
  （ADR-G0-08 §1 记录无调用者；私有仓调用面以私有评审为准）。
- iTwin/BIS 没有名字就叫 “Assembly occurrence” 的现成产品类；可用底座是 `PhysicalElement` +
  `GeometryPart` + placement + `PhysicalElementAssemblesElements`（BIS 装配子关系）+
  `ElementRefersToElements`/aspect + `BriefcaseTxns`/`EditTxn`。这是 ADR-G0-08 §2.1 已选的底座，
  本 AIRR 不另造模型库。

**请求 Owner 决策的条目（当前全部 PENDING）：**

| 决策 | 内容 | 建议 |
|---|---|---|
| D-A | 批准本 AIRR 的首切片范围（flag 后 Assembly tab + 扁平 occurrence + Fastened + BIS 持久化 + 标准 undo） | 建议批准，但保留 §10 开放决策 |
| D-B | 首切片只做 **Fastened**（0 DOF），不做 Planar/其余类型；不做 offset/limits | 建议批准（Planar 作为下一类型） |
| D-C | 首切片只接受 **Part Studio 显式 `mateConnector` 输出 + Assembly Origin**；不做 assembly-local 隐式 connector 推断 | 建议批准（避免未采集的几何推断证据） |
| D-D | 首切片 occurrence 树为 **扁平根级**（无子装配/nesting/flexible subassembly） | 建议批准（先把身份/持久化/undo 闭环做对） |
| D-E | RPC 面：新建 **`LubanAssemblyRpcInterface`**（推荐）还是扩展 `LubanIpcInterface` | 建议新接口；需独立 ADR + 版本 bump |
| D-F | 身份：`OccurrenceId`/`MateId`/`assemblyId` 由 **NamingService** 分配；需要新增 `assembly`/`mate` idKind | 建议批准；schema additive |
| D-G | BIS/EC：新增 `LubanAssembly` 域 schema（或 additive `LubanCAD`），具体类名/版本由实现级 ADR 冻结 | 建议先设计定稿，再写 schema |
| D-H | placement 真值模型：`seedPlacement` 是 authored fact；solver placement 是 derived 投影；solve receipt 记录 revision/validity | 建议批准 |
| D-I | 真栈 e2e 与性能预算口径；绝对数值待首个生产构建基线后 Owner 批准 | 建议批准口径，不冻结数字 |
| D-J | 确认本 AIRR 不打开 Phase B/Gate、不构成 release、不替代独立 ARB/Legal | 必须确认 |
| D-K | 与 **ADR-G0-08 §2.3**（“无 solver ADR/真栈证据前不做 Mate UI”）对齐：更新该 ADR/批准实现附录，或把首切片拆为 occurrence-only + 后置 mate | 必须先裁决，见 OD-15 |

> **REQUIRES OWNER/ARB DECISION (C01)：** D-A/D-B 的“Assembly tab + Fastened Mate UI + BIS
> 持久化”首切片与 ADR-MAP-03 §2.6/ADR-MAP-12 §2.1 的 AG6 交付顺序及 ADR-G0-08 §2.3 的
> Mate UI 前置门冲突。Owner 必须二选一：(A) 维持 AG6，本 AIRR 只作 prototype/test-only；
> (B) 正式重排 AG6 并同步修订 ADR-MAP-03/12 与 WBS。D-A/D-B 在 C01 与 OD-15 同时裁决前
> 不得签署；不得以“ADR-MAP-12 契约已批准”推导出“AG6 已前置”。

---

## 1. 目标与可观察验收

### 1.1 用户问题 / 业务目标

当前产品没有可写入的 Assembly：用户不能插入零件实例、不能建立装配约束、不能保存/冷开装配、
也不能用标准 undo 撤销装配动作。若直接做“装配 UI + 另一套数据模型”，会立即产生第二套模型、
第二套选择/undo、以及无法与 Part Studio 身份/版本/查询契约衔接的返工。首个切片的目标是先把
**装配域的身份、持久化、事务与求解边界**做成同一条管线上的可判定闭环，并把“一个 Fastened
mate 从选择到保存到冷开/undo”作为最小可验证对象。

### 1.2 可观察验收（A-01..A-12）

| ID | 验收 | 失败动作 |
|---|---|---|
| A-01 | flag 关闭（默认）时，旧 Part Studio 路由/树/选择/对话框/undo/保存/视图不变；无额外 assembly RPC/IPC/DB 写。 | 停止；不得用“多一次读取”放行 |
| A-02 | flag 打开时，Assembly typed tab 可创建/打开；`LubanTab{tabType:"assembly", modelSet:{defModelId,physModelId}}` 可解析；无 Part Studio 路由改动。 | 修 typed tab/适配；不得改 Part Studio 核心 |
| A-03 | 插入 Part occurrence 时，源 `PartId`/`BodyId` 原样保留，只分配 `OccurrenceId`/`OccurrencePath`；源 scope 精确 pin；无 Part/Body remap。 | 拒绝；不得使用 Derived merge 语义 |
| A-04 | connector 选择只接受 **occurrence-qualified、source-pinned 的显式 `MateConnectorRef`**（或 Assembly Origin）；缺失/歧义/版本不符一律 fail-closed，无 nearest/positional fallback。 | 拒绝；不得放行隐式/位置推断 |
| A-05 | 两个不同 occurrence 可创建 **Fastened** mate；同一无序 occurrence pair 至多一个 active mate；重复/同件/缺 connector 均结构化拒绝。 | 修 validator；不得叠第二个 mate |
| A-06 | 求解输入只含 `MateSolveRequest`（3D IR v1）中的 occurrence/connector/Fastened 子集；无 kernel/SLVS/ECInstanceId/2D sketch 字段；同一确定性键重放同一结果。 | 拒绝；不得把内核 handle 带过边界 |
| A-07 | solve 结果投影到视口；stale/failed 结果不覆盖 valid 结果，不把 under/over/failed 伪装成 `solved`；失败零写。 | 修 write-back；不得假成功 |
| A-08 | 插入 occurrence、创建 mate、修改 seed placement、删除 occurrence/mate 均为标准 `BriefcaseTxns` 事务；一次 accept = 一组一次 undo；undo/redo 精确恢复；无第二 undo 栈。 | 拒绝；不得自管 undo |
| A-09 | 冷开/重开 assembly 后，occurrence/mate 身份与 pinned source 可重建；solve receipt 校验 revision/validity；stale 结果只读且阻断 BOM/导出消费。 | 修 read model/receipt；不得 head fallback |
| A-10 | 缺 connector、源 revision 不符、重复 active mate、unsupported mate type、无 grounded 岛、求解失败、stale token/config/digest、schema 未知高版本均零写并返回稳定 code。 | 拒绝；不得部分提交 |
| A-11 | `store.canvas.selection` 仍是唯一 UI 选择权威；`connection.selectionSet` 仍只做既有投影；undo 仍是 `BriefcaseTxns`；`onCommitted`/`onModelGeometryChanged` 仍是唯一提交/几何信号。 | 拒绝合并；不得第二套状态机 |
| A-12 | 性能口径可测量：hover/pick 零服务端调用；insert/mate/solve/undo/cold-open 有基线；不宣称大装配/BRep 实例化性能。 | 记 `not-run`；不得以空载推数字 |

**补充边界：** 即使 flag 打开，Part Studio 的 store/selection/undo/对话框/路由保持原状；Assembly
使用独立模块/宿主，不把 Part Studio 模块改造成多工作区 god module。Assembly 的“真实宿主”是否
复用 `workspace-runtime` 的 session host，见 §10 OD-12；本 AIRR 不授权把 sandbox host 升级为
产品级多工作区宿主。

### 1.3 证据等级

| 证据 | 等级 | 用途 |
|---|---|---|
| ADR-MAP-12（Owner approved 2026-12-05） | 已签契约方向；非实现授权 | assembly/occurrence/MateDefinition/3D IR/worker 边界 |
| ADR-MAP-01/03/06/07/09/10 | 已签契约方向/决策 | 四平面、身份、Query、registry、command/undo、kernel/solver 能力边界 |
| ADR-G0-08（Proposed 2026-11-24） | 未签 ADR 草案 | BIS `occurrence`/`GeometryPart`/placement/sourceRef 首选底座；Mate 独立域 |
| ADR-G0-15（Proposed 2026-11-24） | 未签 ADR 草案 | 域 schema 版本化、旧 fixture、dry-run/verify/rollback |
| `docs/research/onshape-help-analysis/sections/assemblies.md` | 文档级语义参考 | Assembly tab、Insert、Mate Connector、Mates、Fastened、Instances List、undo/历史 |
| 当前公开源码 | 公开事实 | shared 契约、web gated stub、viewer/editor 能力、iTwin API 可用面 |
| `scripts/map-harness/corpus/{assembly,mate}` | 契约参考模型 | 只作语义/负例参考，不是产品证据 |

> **没有 live Onshape 截图/DOM 证据。** 本 AIRR 不声称任何 Onshape 交互像素/布局已采集；只用
> 帮助文档的语义事实。视觉/交互细节必须另采 live 证据后才可实现。

---

## 2. 首个切片范围与非目标

### 2.1 在范围内

1. **Typed Assembly workspace/tab**：在 flag 后注册/打开一个 `WorkspaceKind="assembly"` 的 typed tab；
   `LubanTab` 带 `defModelId` + `physModelId`；tab 创建/发现走 assembly 域 RPC 或服务端
   `listTabs`（OD-08；见 §7/§10）。
2. **扁平 Part occurrence**：从当前文档的 Part Studio 插入 Part（含 body set）作为根级
   occurrence；源 `PartId`/`BodyId`/`RefScope` 精确 pin；无子装配、无跨文档、无标准件库。
3. **Occurrence 身份与路径**：`OccurrenceId`/`OccurrencePath` 由 NamingService 分配并持久；
   同名多实例不串；删除不复用；undo 恢复原 ID。
4. **实例列表与基础树 UI**：最小 instance list（occurrence 名称/源 part/状态/错误），使用
   iTwinUI；选择与视口共用同一选择权威。
5. **显式 mate connector 选择**：只接受 Part Studio 显式 `mateConnector` 输出（source-pinned）
   与 Assembly Origin；不做 assembly-local 隐式 connector 推断/创建。
6. **一种 mate：Fastened**：0 DOF；两个 occurrence-qualified endpoint；无 offset/limits/
   Relations/animation；同一 pair 至多一个 active mate。
7. **Mate 创建对话框/工具**：标准选择工具生命周期；两个 connector 槽；Flip/Reorient 可先不做
   （首切片可用显式 frame 选择），但不得自造第二工具框架。
8. **Solver-neutral 3D IR + 确定性 reference Fastened 对齐**：使用 shared 既有
   `MateSolveRequest`/`MateSolveResult`；首切片只解 Fastened；不启用 ShengMo/libslvs。
9. **BIS 持久化**：assembly definition、occurrence、mate、solve receipt、naming records、
   shared `GeometryPart` 投影。
10. **标准事务/undo/redo**：`BriefcaseTxns`/`saveChanges`；一次 accept 一组；push 边界诚实。
11. **读取/冷开**：从 BIS 重建 assembly read model；验证 source pin/receipt；失败 fail-closed。
12. **失败/回滚/负路径**：零写、结构化错误、不部分提交。
13. **测试/门禁**：unit、StandaloneDb、真栈 e2e、失败注入、性能口径。

### 2.2 明确不在范围内（本切片不做）

- 子装配/nesting/flexible subassembly、跨文档/链接文档/标准件库/导入/派生。
- 其余 9 类 mate（Revolute/Slider/Planar/Cylindrical/PinSlot/Ball/Parallel/Tangent/Width）、
  任何 Relations、offset/limits、Animate、Solve-all-with-other-mates、DOF 诊断产品面。
- Tangent/Width、通用接触几何、奇异/分支、多岛求解、under/over-constrained 产品 UI。
- Assembly-local 隐式 mate connector 的推断/创建/编辑；connector realign/move/flip UI
  （若首切片不做 Flip，则 Fastened 只接受选定 frame 的当前方向，并诚实提示）。
- Group/Replicate/assembly pattern/mirror/Replace Instance/Suppression 级联 UI、Named Positions、
  Display States、Exploded Views、in-context 建模。
- BOM/Where Used/PDM/材料/属性/配置产品面；工程图/HLR/尺寸/GD&T/表格；仿真/干涉/物理。
- 多用户/多写者/presence/comments/pull-rebase 协同；大装配性能、BRep 实例化、渲染管线改动。
- Assembly 变量表、配置、外部引用更新/repin、版本 compare/restore/fork。
- 任何新 native API、任何 3D solver 后端、任何 ShengMo/libslvs 接线、任何 GPL 分发。
- shared 新运行时模块/新 allocator；shared 新增导出须另立 ADR + 版本 bump + 双端同发布。
- 发布/Gate/Phase B/Stage 1 关闭；本 AIRR 不产生任何此类结论。

---

## 3. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| itwinjs-core | BIS 几何元素/placement | `PhysicalElement`、`GeometricElement3d`、`PhysicalElementProps`、`Placement3dProps` | `itwinjs-core/core/backend/src/Element.ts`（约 805/1225）、`core/common/src/ElementProps.ts`（约 121/161/187） | 复用为 occurrence 的存储/显示底座 |
| itwinjs-core | 共享几何原型 | `GeometryPart`、`GeometryStreamProps`、`appendGeometryPart3d` | `core/backend/src/Element.ts`（约 2265） | 复用；不复制 BRep，不在内核建装配树 |
| itwinjs-core | BIS 装配层级 | `PhysicalElementAssemblesElements`（`ElementOwnsChildElements` 子类） | `core/backend/src/NavigationRelationship.ts`（约 78） | 复用为父/子 occurrence 关系；首切片扁平 |
| itwinjs-core | 通用引用/关系 | `ElementRefersToElements`、`ElementDrivesElement`、`ElementGroupsMembers` | `core/backend/src/Relationship.ts`（约 152/234/466） | 可选派生索引；不作为身份/undo/dirty 权威 |
| itwinjs-core | 记录/aspect | `ElementUniqueAspect`、`ElementMultiAspect`、`ExternalSourceAspect` | `core/backend/src/ElementAspect.ts`（约 119/126/291） | 复用；new schema aspect 存 mate/receipt |
| itwinjs-core | 事务/undo | `BriefcaseTxns`、`BriefcaseConnection.saveChanges`、`EditTxn`/`TxnManager`、`StandaloneDb` | `core/frontend/src/BriefcaseTxns.ts`、`BriefcaseConnection.ts`（约 390）、`core/backend/src/EditTxn.ts`、`TxnManager.ts`（约 947）、`IModelDb.ts`（约 5440） | 复用；唯一物理 undo/事务实现 |
| itwinjs-core | 标准工具基类 | `ElementSetTool`、`PrimitiveTool`、`AccuDraw` | `core/frontend/src/tools/ElementSetTool.ts`（约 293）、`PrimitiveTool.ts`（约 23）、`AccuDraw.ts`（约 255） | 复用；mate 工具继承标准基类 |
| itwinjs-core | 变换/坐标 | `Transform`、`Matrix3d`、`Placement3d`、`YawPitchRollAngles` | `core/common/src/geometry/Placement.ts`（约 57）、`core/geometry/src/geometry3d/Transform.ts`（约 35） | 复用；canonical `RigidTransform` 需显式转换 |
| luban-cad/packages/editor | 标准编辑命令/变换工具 | `EditTools.startCommand`、`TransformElementsTool`/`MoveElementsTool`/`RotateElementsTool` | `packages/editor/frontend/src/EditTool.ts`（约 52）、`TransformElementsTool.ts`（约 243/383/416/544） | 复用标准工具/事务；不新增编辑通道 |
| luban-cad/packages/viewer | 视口/连接/选择/装饰 | `useViewport`、`useBriefcaseConnection`、`selection-authority.ts`、decoration 模式 | `packages/viewer/src/` | 复用；新增 assembly connector/mate 装饰（显示投影） |
| luban-cad/packages/shared | Assembly/Mate 契约 | `mate.ts`（MateDefinition/OccurrencePath/RigidTransform/3D IR）、`assembly.ts`（read model/BOM）、`identity.ts`、`workspace.ts`、`query.ts`、`params.ts`、`command.ts`、`history-contract.ts` | `packages/shared/src/modeling/` | 复用；不新增运行时；新 DTO 另立 ADR |
| luban-cad/apps/web | 宿主/选择/能力门 | `workspace-runtime` gated assembly stub、`store.canvas.selection`、`internal/capabilities.ts` | `apps/web/src/modules/workspace-runtime/`、`modules/part-studio/internal/capabilities.ts` | 扩展 assembly 模块；Part Studio 零改动 |
| 私有 modeling-server | Naming/resolver/schema/服务/RPC/solver port | NamingService、preflight、schema/migration CLI、FeatureService；**无 assembly 服务/无 3D solver** | 仓外私有；公开仓只引用契约与类别 | 新建 assembly 服务/schema/RPC/solver port；私有仓评审 |
| 私有 webhook-agent | baseline/webhook | 不涉及 occurrence/mate | 仓外私有 | 不适用 |
| imodel-native | native 几何/内核 | `SolidKernel.h`；无 3D mate solver；无 BRep 实例化 | 仓外私有 | 不新增；不得把装配树/Mate 塞进内核 |
| imodelhub-services | changeset/version/checkpoint | 既有 changeset/version；checkpoint 控制面 | GHCR 镜像 | 复用版本语义；不改 REST |
| 官方 clients/BisSchemas | BIS/EC/关系 | `PhysicalElement`/`GeometryPart`/aspect/relationship/CodeSpec | itwinjs-core/BisSchemas | 复用；新增 `LubanAssembly` 域 schema |
| DanQing | 独立渲染 | 未接入 | — | 不适用 |
| Onshape Help 研究 | Assembly 语义 | `docs/research/onshape-help-analysis/sections/assemblies.md` §4.1/4.2/4.6/4.7/4.8 | 文档级 | 语义参考；非 live/DOM 证据 |
| scripts/map-harness | assembly/mate 参考模型 | `corpus/{assembly,mate}`、read-model/mate 校验 | 公开工具 | 复用语义为规格；不把工具当产品实现 |

---

## 4. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 不新建/新建理由 | 许可证 |
|---|---|---|---|---|---|
| Assembly typed tab | shared `LubanTab`/`WorkspaceModule`/`WorkspaceRoute`；web `workspace-runtime` gated stub | 中 | **扩展** gated stub → flag 后真实 assembly module；不改 Part Studio | 现有 typed 契约已存在；真实 host 仍是新工作（OD-12） | MIT |
| Tab 发现/创建 | `LubanIpcInterface.createAssembly/listAssemblies`（只建 PhysicalPartition+PhysicalModel） | 低 | **不当作 occurrence 实现**；保留为 legacy；新增 assembly RPC（OD-01） | 现有方法没有 occurrence/mate 语义、无调用者；直接扩展会污染泛 IPC | MIT |
| Occurrence 存储 | BIS `PhysicalElement` + `GeometryPart` + `PhysicalElementAssemblesElements` | 高 | **复用 BIS**；新增 `LubanAssemblyOccurrence` schema/属性 | 不建第二模型库；不复制 BRep | MIT |
| Element/属性引用（`ElementRef` 等价物） | BIS `ElementProps`/`RelatedElement`/`ElementRefersToElements`/`PhysicalElementProps.placement`；无独立 `ElementRef` occurrence 类型 | 中 | **复用**；ECInstanceId/RelatedElement 只作存储/关系句柄 | 不把 `ElementRef`/ECInstanceId 当设计身份；不建第二引用系统 | MIT |
| Occurrence 身份 | NamingService `NamedRecord(idKind="occurrence")`；shared `OccurrencePath` | 中 | **复用/扩展**；新增 `assembly`/`mate` idKind（OD-02） | ECInstanceId/local int/array index 不是身份 | MIT |
| Occurrence 变换 | `RigidTransform`（shared）+ `Placement3d`/`Transform`（iTwin） | 中 | **复用**；一次显式转换 + round-trip 测试 | 不建第二变换状态；注意 yaw/pitch/roll 分解 | MIT |
| 几何复用 | `GeometryPart` + geometry stream part reference | 高 | **复用**；每源 PartId/body set 一个共享 part | 不在内核里做 BRep 实例化；不复制几何 | MIT |
| Mate connector 身份 | shared `MateConnectorRef` + `MateConnectorAnchor` companion（NAMING/QUERY 契约） | 中 | **复用**；首切片只接显式 PS connector + Origin | 不新增第二 connector shape；不做隐式推断 | MIT |
| Mate 定义/DOF | shared `MateDefinition`/`MATE_CATALOG`/`validateMateDefinition` | 高 | **复用**；首切片只允许 Fastened | 不另造 mate 代数；不把 2D sketch IR 复用为 3D | MIT |
| Fastened 求解 | shared `MATE_SOLVER_3D_CONTRACT`/`MateSolveRequest`/`Result`/`validateMateSolveRequest` | 中 | **复用契约**；新增确定性 reference Fastened aligner（非产品 solver 声明） | 现无 solver runtime；ShengMo 未就绪/Legal blocked | MIT/自研 |
| UI 选择 | `store.canvas.selection`、`SelectionRef`、`SelectionSet` 单向投影 | 高 | **复用唯一权威**；connector glyph 只做显示/命中提示 | 第二选择权威会破坏 P1-01 | MIT |
| 工具生命周期 | `ElementSetTool`/`PrimitiveTool` + 标准 `onCommitted` | 高 | **复用**；mate/occurrence 工具继承标准基类 | 禁止自管状态/自定义事件 | MIT |
| 事务/undo | `BriefcaseTxns`/`saveChanges`；editor 标准命令路径 | 高 | **复用唯一物理机制**；一组一次 undo | 不建第二 undo/history | MIT |
| Command envelope | shared `command.ts`/`history-contract.ts` | 中 | **目标复用**；首切片至少 `opId/baseRevision/groupId` 幂等字段 | 完整 journal 是 ADR-MAP-09 后续；不得假称已完成 | MIT |
| Query/ref 解析 | `QuerySpec`、`RefScope`、`MateConnectorAnchor`、`TopologyBinding` | 中 | **复用**；assembly source pin/connector lineage 走同一解析 | 不建第二查询代数；不 head fallback | MIT |
| 单位/公差 | `Quantity`/`UnitInfo`/`Tolerance` | 高 | **复用**；canonical unit + solver tolerance 分离 | 不把 UI 单位/字符串带进持久化 | MIT |
| Assembly read model | shared `buildAssemblyDocumentReadModel` | 高 | **复用**读模型投影；只取 occurrence/mate 子集 | BOM 输出不在本切片产品面 | MIT |
| BOM/导出 | shared `buildAssemblyBom`/`consumeAssemblyBom` | 高（契约） | **不启用产品面**；仅用于负例/阻断验证 | BOM 依赖 part properties/PDM/版本，未就绪 | MIT |
| 实例列表/树 | iTwinUI + 新 Assembly 组件；现有 Part Studio 树不复用为第二模型 | 低 | **新建 UI**；只读自 assembly read model | Part Studio 树绑定特征 history，不可冒充 assembly | MIT |
| Connector/mate 标记 | viewer decoration 模式（`GraphicPrimitive`/现有装饰件） | 低-中 | **新建显示装饰**；不参与拾取权威/持久化 | 无现成 assembly 装饰；必须显示投影 | MIT |
| Solver 进程 | ADR-MAP-12 独立 3D worker、watchdog/crash receipt | 0（未实现） | **首切片不启用**；reference aligner 纯函数；生产 3D worker 另立实现切片 | 不得以 worker-thread 冒充崩溃隔离；ShengMo 未就绪 | 自研/Legal blocked |
| 旧 `createAssembly/listAssemblies` | `LubanIpcInterface` 1.1.0 | 低 | **legacy 只读兼容**；不用于新身份/写入 | 无 occurrence/mate 语义；删除/改签名违反 additive | MIT |

### 4.1 复用 / 扩展 / 新建 / 禁止（汇总）

- **复用（不改行为）**：iTwin `PhysicalElement`/`GeometryPart`/`Placement3d`/`Transform`/
  `PhysicalElementAssemblesElements`/`ElementRefersToElements`/`ElementMultiAspect`/
  `ElementUniqueAspect`/`CodeSpecs`/`BriefcaseTxns`/`EditTxn`/`StandaloneDb`；
  `ElementSetTool`/`PrimitiveTool`；editor `EditTools.startCommand` 与 `TransformElementsTool`；
  web `store.canvas.selection`；viewer 视口/连接/选择投影；iTwin WebGL。
- **扩展（additive、flag 后）**：`LubanTab`/`WorkspaceModule` 的 assembly typed tab；
  `MateDefinition` 的 Fastened 持久化子集；`MateSolveRequest/Result` 的 runtime builder；
  assembly read model 的 occurrence/mate 投影；NamingService idKind（`assembly`/`mate`）。
- **新建**：Assembly 模块/route/instance list/mate 对话框；viewer connector/mate 装饰；
  私有 backend 的 assembly service/schema/RPC handler/solver port；assembly 真栈 e2e。
- **禁止**：第二套模型库/渲染平台/建模 API/选择权威/undo；把 Assembly 当 Part Studio 特征链；
  在 `JsonProperties` 里塞 assembly/mate 元数据；用 2D sketch IR/solver 做 3D mate；
  裸 `{id}`/局部 int/数组下标/名称/ECInstanceId/kernel handle 作持久身份；head fallback；
  在 native/`SolidKernel.h` 中实现装配树/Mate/BOM；ShengMo/libslvs 句柄越过 C ABI/IR；
  `AssemblyIdentityAllocator` 作为产品 allocator；worker-thread 冒充 native 崩溃隔离。

### 4.2 明确拒绝的方案

| 方案 | 结论 | 理由 |
|---|---|---|
| 复用 2D 草图 solver/IR 做 Assembly/Mate | 拒绝 | 无 occurrence/刚体 3D/DOF/空间接触；ADR-MAP-12 明确独立 3D IR |
| 把 Assembly 当 Part Studio 特征图并复制 body | 拒绝 | 混淆 Part/Body/Occurrence；BOM/版本 pin/身份全部返工 |
| 只存最终世界变换、不存 mates/seed | 拒绝 | 无法重解/诊断/undo/replay；变换成为第二事实源 |
| 用 ECInstanceId/PhysicalModel id 作为 assembly/occurrence 身份 | 拒绝 | 存储句柄，不是跨 copy/fork/undo 的设计身份 |
| 直接复用 `AssemblyIdentityAllocator` 作为产品 ID 来源 | 拒绝 | 它是 shared 契约测试的确定性 helper；产品权威必须是 NamingService |
| 把 `createAssembly/listAssemblies` 扩成完整 assembly RPC | 拒绝（不推荐） | 泛 IPC 混域；应新建域 RPC/版本化（OD-01） |
| 让 solver worker 直接持有 briefcase/回调文档会话 | 拒绝 | 纯函数边界；stale 写回必须由 MS 事务重查 |
| 用 `ElementDrivesElement` 承担身份/undo/dirty 权威 | 拒绝 | 只能是可选通知/存储适配器 |
| 先做假 Fastened（只摆放、不存 mate） | 拒绝 | 假装配约束；违反 P0-10/诚实证据 |

---

## 5. 数据、契约与持久化

### 5.1 身份与引用

- **`assemblyId`**：assembly 的稳定身份，文档作用域、不透明、永不复用；建议由 NamingService
  分配（`NamedRecord.idKind="assembly"`，若采用；否则由 Document/Tab service 分配并写入
  `LubanAssemblyDefinition`——该 fallback **与 ADR-MAP-03 §2.3 冲突，见 C02 注记**，见 OD-02）。
  `PhysicalModel`/`DefinitionModel` 的 ECInstanceId **只是存储句柄**，不是 assembly 身份。
- **`OccurrenceId`**：每次插入分配新的 `OccurrenceId`；同一 `PartId` 可插入多次，各实例不同且
  永不复用；`OccurrencePath` 是根到叶的持久 `OccurrenceId` 有序路径（首切片长度为 1）。
  显示名、树行、pattern index、数组下标均不是身份。
- **`MateId`**：Fastened mate 的稳定身份；建议 NamingService 新增 `mate` idKind（OD-02）；
  不得用本地计数器/行号/数组下标。
- **`MateConnectorRef`**：首切片只接受 Part Studio 显式 connector 输出：
  `outputRef`（含 `FeatureInstanceId`/`portId`/`outputRevision`）+ `bodyId` + owner/attachTo
  query lineage + 精确 `MateRefScope`。Assembly endpoint 必须 occurrence-qualified；connector
  的 `scope` 必须与 occurrence 的 pinned source scope 一致，`expectedOutputRevision` 必须匹配；
  否则 `stale/ambiguous/unsupported` fail-closed。禁止裸 `{id}`、名称、nearest、坐标、index。
  逐字段以 shared `MateConnectorRef` 为准（还包括 `connectorId`/`refVersion`/`scope`；
  `expectedOutputRevision` 在 endpoint 与 connector 内重复，须只保留一个权威位置，L02）。
- **`RefScope`**：assembly、occurrence source、connector、mate endpoint 都必须携带或显式继承
  `{documentRef, workspaceRef, versionRef, configContext}`；跨文档禁止 head fallback；同文档继承
  必须写成规则，不能默认猜。
- **命名权威**：`NamedRecord`（idKind=`occurrence`/`mateConnector`/`mate`/`assembly`）由
  NamingService 在写事务内分配/校验；`AssemblyIdentityAllocator` 仅用于共享契约测试的
  deterministic fixture，**不得**进入产品写路径。`shared-runtime` 迁移计划已把它列为 runtime，
  后续若移出 shared，产品实现不得反向依赖。
- **删除/复制/撤销**：删除 tombstone，不复用 ID；copy/fork/import 重生成 ID + 显式映射；
  in-place restore/undo 恢复原 ID。首切片只覆盖 insert/delete/undo，不覆盖 fork/copy/import。

> **REQUIRES OWNER/ARB DECISION (C02)：** `assemblyId` 的 Document/Tab service fallback 与
> ADR-MAP-03 §2.3“ID 由文档级命名服务统一分配”冲突，且与 D-F 自相矛盾。Owner 必须删除
> fallback（`assembly`/`mate`/`occurrence` idKind 进 NamingService，additive schema）或显式
> 修订 ADR-MAP-03；未就绪时零写、不创建 assembly，不得出现第二个 ID 分配者。

### 5.2 首切片 DTO（建议形状）

以下 DTO 是**首切片建议**，不是已冻结的 shared 导出；最终字段/schema 由实现级 ADR 决定。能复用
现有 shared 类型的，不重复定义。

```ts
// Assembly typed tab（复用 shared LubanTab/WorkspaceModule）
interface AssemblyTabDto {
  tabId: string;
  tabType: "assembly";
  name: string;
  workspaceRef: { workspaceId: StableId; workspaceKind: "assembly" };
  modelSet: { defModelId: string; physModelId: string };
  capabilities: { canOpen: true; canWrite: boolean; reason?: string };
}

// Occurrence 读写面（映射 shared AssemblyOccurrenceDefinition + AssemblyOccurrenceNode）
// C04: shared 使用 assemblyScope/path/localPlacement/initialPlacement；本 DTO 名称为
// 提案，必须映射或定义版本化转换（见下方映射表）。
interface AssemblyOccurrenceDto {
  assemblyId: StableId;
  occurrenceId: OccurrenceId;
  occurrencePath: OccurrencePath;              // 首切片 length = 1
  source: {
    kind: "part";
    partId: PartId;
    bodyIds: BodyId[];
    sourceScope: MateRefScope;                 // exact pin；禁止 head
  };
  seedPlacement: RigidTransform;               // authored fact（插入/拖动种子）
  solvedPlacement: RigidTransform | null;      // derived projection；须有 valid receipt
  grounded: boolean;
  suppressed: boolean;
  revision: number;                            // H07: 与 assemblyRevision:string 类型冲突；OD-16
}

// Fastened mate（**不是** shared MateDefinition 的严格子集；C04：缺 assemblyScope/
// endpoints.auxiliary/dofSet/relationEligible，不能通过 shared validator）
interface AssemblyFastenedMateDto {
  mateId: StableId;
  definitionVersion: 1;
  assemblyId: StableId;
  type: "Fastened";
  catalogVersion: "mate-catalog-v1";
  endpoints: {
    a: { occurrencePath: OccurrencePath; connector: MateConnectorRef; expectedOutputRevision: number };
    b: { occurrencePath: OccurrencePath; connector: MateConnectorRef; expectedOutputRevision: number };
  };
  offsets: [];                                 // 首切片禁用；见 OD-10
  limits: { limitsState: "disabled"; entries: [] };
  suppressed: boolean;
  provenance: { opId: string; groupId?: string; actor: string };
}

// 求解回执（derived artifact；不进入用户 undo 组）
// H06: 字段名/绑定以 shared MateSolveResult 为准（solvedHash）；回执还须绑定
// sourceToken/command/config/envelope/assemblyRevision，否则 stale/validity 不可证明。
interface AssemblySolveReceiptDto {
  assemblyId: StableId;
  assemblyRevision: string;
  queryResolutionDigest: string;
  solverId: "reference-fastened";              // 首切片 reference-only/non-product；不得写 "shenmo"
  solverVersion: string;
  irVersion: "mate-solver-ir-3d-v1";
  abiVersion: 1;
  status: "solved" | "underConstrained" | "overConstrained" | "failed" | "unsupported";
  valid: boolean;
  solvedHash: string;                          // shared MateSolveResult 字段名（H06；原稿 placementHash）
  perMate: readonly { mateId: StableId; status: string; failed: boolean; redundant: boolean }[];
  createdAt: string;
}

// Assembly authored 命令（首切片；实际 RPC/方法名由实现级 ADR 冻结）
// C03: 缺完整 CommandEnvelope（baseRevision=SourceToken、idempotencyKey、payloadHash）；
// H07: baseRevision 类型与 occurrence/receipt revision 未统一（OD-16）。
type AssemblyCommand =
  | { kind: "assembly.insertOccurrence"; opId: string; baseRevision: string; assemblyId: StableId;
      partId: PartId; bodyIds: BodyId[]; sourceScope: MateRefScope;
      seedPlacement?: RigidTransform; grounded?: boolean }
  | { kind: "assembly.createFastenedMate"; opId: string; baseRevision: string; assemblyId: StableId;
      a: { occurrencePath: OccurrencePath; connector: MateConnectorRef };
      b: { occurrencePath: OccurrencePath; connector: MateConnectorRef } }
  | { kind: "assembly.setSeedPlacement"; opId: string; baseRevision: string; assemblyId: StableId;
      occurrencePath: OccurrencePath; seedPlacement: RigidTransform }
  | { kind: "assembly.deleteMate"; opId: string; baseRevision: string; assemblyId: StableId; mateId: StableId }
  | { kind: "assembly.deleteOccurrence"; opId: string; baseRevision: string; assemblyId: StableId;
      occurrencePath: OccurrencePath };

// 求解调用是 derived/internal 操作，不是 authored command；可随命令同步触发或独立 internal 请求。
interface AssemblySolveInvocation {
  assemblyId: StableId;
  command: { opId: string; baseRevision: string; groupId?: string; actor?: string };
  config: { revision: number; units: string };
  sourceToken: { changesetId: string; journalSeq: number; sessionId: string; branchId: string };
  queryResolutionDigest: string;
}
```

**与 shared 的字段映射（显式提案，待 Owner/ADR 冻结；C04/H06/H07）：**

| 本 DTO 字段 | shared 类型字段 | 状态 |
|---|---|---|
| `AssemblyOccurrenceDto.assemblyId` | `AssemblyOccurrenceDefinition.assemblyScope` / `AssemblyOccurrenceRecord.assemblyScope` | 需改用 shared 名称，或定义版本化转换并证明全等；不得冻结第三套形状 |
| `occurrencePath` | `AssemblyOccurrenceDefinition.path` / `AssemblyOccurrenceRecord.occurrencePath` | 写面用 shared `path`，读面 `occurrencePath`；二者同时出现时必须相等（shared 已校验） |
| `seedPlacement` | `AssemblyOccurrenceDefinition.localPlacement` / `AssemblyOccurrenceRecord.initialPlacement` | 需显式映射；`localPlacement` 与 `initialPlacement` 同时出现时不得冲突 |
| `AssemblyFastenedMateDto` | shared `MateDefinition`（必填 `assemblyScope`/`endpoints`/`dofSet`/`relationEligible`） | 当前 DTO 缺 `assemblyScope`、`endpoints.auxiliary`、`dofSet`、`relationEligible`；不能通过 shared validator |
| `AssemblySolveReceiptDto.solvedHash` | `MateSolveResult.solvedHash` | 已按 shared 名称调整；回执仍须绑定 `sourceToken`/`command`/`config`/`envelope` |
| `AssemblyOccurrenceDto.revision: number` / `AssemblyCommand.baseRevision: string` / receipt `assemblyRevision: string` | `MateSolveRequest.assemblyRevision: string`；ADR-MAP-09 `SourceToken` | 类型/语义不统一；见 OD-16 |

> **REQUIRES OWNER/ARB DECISION (C04)：** 上表任一项都不得由本 AIRR 单方冻结；最终 DTO 必须
> 使用 shared 名称，或定义版本化转换并证明与 shared 全等；不得用 shared parser 拒绝的形状
> 反而另立第二契约。

- 上述 DTO 必须经 strict validator（unknown key/高版本 fail-closed）；不得把 `undefined`/legacy
  字段静默补默认值。
- `AssemblySolveRequest`/`AssemblySolveResult` 直接复用 shared `MateSolveRequest`/
  `MateSolveResult`；首切片 `mates[].type` 只允许 `Fastened`，`relations=[]`，
  `contactGeometry=[]`，`auxiliary=[]`。
- 读面使用 shared `buildAssemblyDocumentReadModel` 的确定性排序/校验；不得另写第二套读模型。

### 5.3 BIS/EC 持久化映射（建议；最终类名/版本由实现级 schema ADR 冻结）

iTwin/BIS 没有现成的“Assembly occurrence”产品类；本切片按 ADR-G0-08 §2.1 使用
`PhysicalModel`/`DefinitionModel` + `PhysicalElement` + `GeometryPart` + placement：
**装配根 anchor**（一个无几何的 `PhysicalElement`，identity placement）+ 每个 occurrence 一个
`PhysicalElement` 子元素，通过 `PhysicalElementAssemblesElements` 组织；首切片扁平，根 anchor
不是 `OccurrencePath` 的一部分。

| 记录（建议名） | 基类/容器 | 基数 | 关键属性 | 生命周期/说明 |
|---|---|---|---|---|
| `LubanAssemblyDefinition` | `bis:InformationRecordElement` / assembly `DefinitionModel` | 1/assembly | `assemblyId`, `workspaceId`, `assemblyRevision`, `schemaVersion`, `displayName`, `createdAt`, `updatedAt` | 用户不可删/改名走命令；ECInstanceId 仅存储句柄 |
| `LubanAssemblyRoot` | `bis:PhysicalElement` / assembly `PhysicalModel` | 1/assembly | `grounded=true`, identity placement；无几何 | 装配根 anchor；不属于 `OccurrencePath` |
| `LubanAssemblyOccurrence` | `bis:PhysicalElement` / assembly `PhysicalModel` | 1/occurrence | `occurrenceId`, `assemblyId`, `sourcePartId`, `sourceScopeJson`, `seedPlacementJson`, `grounded`, `suppressed`, `revision`；`Code` 可作显示名（非身份） | `PhysicalElementAssemblesElements` 子元素；`placement` 是 solved projection，不是 authored seed |
| `GeometryPart`（BIS 既有） | `bis:DefinitionElement` / assembly `DefinitionModel` | 1/源 PartId/body set | `geom`（BRep/geometry stream）、`bbox` | 共享原型；occurrence geom 引用它，避免重复几何；须走既有 native BRep 握手（X-07） |
| `LubanAssemblyMate` | `bis:InformationRecordElement` / assembly `DefinitionModel` | 1/mate | `mateId`, `assemblyId`, `definitionVersion`, `type`, `catalogVersion`, `endpointAJson`, `endpointBJson`, `offsetsJson`, `limitsJson`, `suppressed`, `provenanceJson` | 首切片只允许 Fastened；endpoint 内嵌 occurrence path + connector ref |
| `LubanAssemblySolveReceipt` | `bis:ElementMultiAspect` / `LubanAssemblyDefinition` | 0..N（每次 solved revision 一条，保留旧 artifact） | `assemblyRevision`, `sourceTokenJson`, `commandJson`, `configJson`, `queryResolutionDigest`, `solverId/version`, `irVersion/abiVersion`, `status`, `valid`, `solvedHash`, `perMateJson`, `createdAt` | derived artifact；internal write；按 `assemblyRevision` 取最新 valid；stale/invalid 不得作为 current 消费 |
| `LubanAssemblyMateEndpointIndex`（可选，非首切片） | `bis:ElementRefersToElements` 子类 | 0..N | source=mate, target=occurrence | 仅派生查询索引；不是身份/权威；首切片可先用 `assemblyId` 查询 |

> 新 assembly 创建必须同时建立 assembly `DefinitionModel`（definition/mate/solve receipt 容器）
> 与 `PhysicalModel`（root/occurrence 容器）；不得只建 legacy `PhysicalModel`，再把 occurrence/
> mate 数据塞进 `JsonProperties` 或依赖 `UserLabel` 前缀发现。

**硬规则：**

- **单一事实源**：assembly/mate 的 authored 事实在 `LubanAssemblyDefinition`/`Occurrence`/`Mate`
  记录与 naming records；BIS element placement 是 solve/receipt 的**投影**，不是第二个 authored
  事实源。`seedPlacement` 是 authored；`solvedPlacement` 是 derived，必须绑定 valid receipt。
- **不复制 BRep**：occurrence 的 geometry stream 引用 `GeometryPart`；不得为每个实例深拷贝
  BRep。BRep 无实例化的事实必须写入能力边界（ADR-G0-08 §2.1/§4）。
- **身份 vs Code**：`OccurrenceId`/`MateId`/`assemblyId` 是持久身份；BIS `Code` 只用于显示名/
  唯一性辅助，不能替代 ID。`NamedRecord` 继续承担 ID-first 解析与 tombstone。
- **schema 版本**：采用 ADR-G0-15 的域版本化；新增 `LubanAssembly` schema（或 additive
  `LubanCAD` 版本）必须带 `schemaVersion`、旧 fixture、dry-run/verify/rollback；未知高版本
  fail-closed；不做 schema downgrade。具体放置/版本见 OD-03。
- **旧数据**：公开仓未记录可宣称的旧 assembly occurrence/mate 数据模型；私有原型是否存在
  此类数据**不能由公开仓核验**，因此“无旧 assembly 数据”不是公开结论。首切片只新增写入；
  若任何私有数据存在，必须先按 ADR-G0-15 做一次性迁移/回滚与旧 fixture，不得静默重写。
- **`LubanIpcInterface.createAssembly/listAssemblies`**：只作为 legacy；新 assembly 写入不复用
  其“只建 PhysicalModel”的语义；若需要扩展，必须 additive/版本化（OD-01）。

> **REQUIRES OWNER/ARB DECISION (H07)：** revision 模型尚未统一：
> `AssemblyOccurrenceDto.revision: number`、`AssemblyCommand.baseRevision: string`、receipt
> `assemblyRevision: string`、definition `assemblyRevision` 未定类型；undo 后语义未定义。
> 必须定义“内容 revision + 不可回退 token”并统一类型，再冻结 DTO/receipt（见 OD-16）。

### 5.4 事务、ordered history 与 undo

- **唯一物理事务/undo**：所有 authored 写（insert occurrence、create/delete Fastened、set seed
  placement、delete occurrence）走 `BriefcaseTxns`/`saveChanges`；一次对话框 accept = 一个
  application operation group；内部求解/投影/缓存写入标记 `userVisible=false`，不得进入用户
  undo 组。禁止自建 undo 栈/第二 history。
- **命令信封（首切片最小）**：assembly 命令必须携带 `opId`/`baseRevision`/`groupId`（服务端
  绑定）/`actor`（真实用户归因）+ `sourceToken`/`config`/`queryResolutionDigest` 的写回重查；
  重试回显同一 `groupId`；stale base 零写。完整 journal/组协调按 ADR-MAP-09 后续交付，本切片
  不得宣称“统一 journal 已完成”。

> **REQUIRES OWNER/ARB DECISION (C03)：** 首切片仅 `opId/baseRevision/groupId/actor` 与
> ADR-MAP-09 §2.2 的完整 `CommandEnvelope`（`baseRevision` 为 `SourceToken`、含
> `idempotencyKey`/`payloadHash`、`groupId` 服务端绑定）不一致；若无 application journal
> 组协调，A-08 的“一次 accept 一组一次 undo”不可证明（特别是 solve receipt 走独立
> internal txn 时可能留下半组）。须采用完整 envelope + 组/补偿定义，或显式修订 ADR-MAP-09。
- **order/history**：首切片不建立用户可见的 assembly feature list，不做 reorder/rollback bar；
  `assemblyRevision` 仅用于 solve receipt 的 revision/validity 与写入幂等，不是 feature
  `historyPosition`。occurrence/mate 的创建顺序只作显示元数据，不是身份。未来若需要装配特征
  有序历史，必须按 ADR-MAP-08 的 scoped history 契约另立实现，不得复用 Part Studio
  `historyPosition` 或另造第二 undo。
- **写回原子性**：occurrence/mate/naming records/assembly revision 在同一事务提交；solve receipt
  可在同一事务写（reference aligner 同步）或独立 internal 事务写，但必须与 authored revision
  绑定；任何失败零写。`onCommitted`/`onModelGeometryChanged` 是唯一提交/几何变更信号。
- **push/autosave**：push 会清 native undo（硬边界）；UI 必须使跨 push 的 native undo/redo
  不可用并解释；跨 push 只能 forward-revert/new-version（ADR-MAP-09）。首切片不实现
  forward-revert，但不得假装跨 push undo 可用。
- **读路径**：list/get assembly 不得隐式 rebuild/写事务/修复 receipt；stale 只读，不消费到
  BOM/导出/AI。

### 5.5 单位、公差与坐标

- **量纲/单位**：所有长度/角度/offset/limit 一律用 shared `Quantity`/`UnitInfo`/`Tolerance`
  契约；持久化值带单位/量纲，UI 单位只是投影。禁止裸 number + 隐式 UI 单位。
- **solver envelope**：`MateSolverEnvelope.lengthTolerance`/`angleTolerance` 必须显式；与
  kernel/UI 公差分离；首切片使用 shared `DEFAULT_MATE_SOLVER_ENVELOPE` 的默认值，但最终数值
  由实现级 ADR/Owner 批准；不得把 `1e-9` 写死为产品公差承诺。
- **canonical 坐标**：shared `RigidTransform` 使用 canonical 长度单位（具体单位与 ADR-MAP-04
  对齐，OD-06）；iTwin `Placement3d`/`Transform` 使用 iModel 坐标。二者之间必须有**单一、
  有测试的转换点**；`Placement3dProps` 的 yaw/pitch/roll 分解可能遇到 gimbal/精度问题，
  转换失败 fail-closed，不得静默近似或保留两套 placement。
- **Fastened 首切片**：无 offset/limits/angle override；只校验 connector frame 正交/右手的
  容差与最终 residual。Onshape 文档说 Fastened 支持 X/Y/Z offset/绕轴旋转，而 shared
  `MATE_CATALOG.Fastened.dofs=[]`/`offsetableDofs("Fastened")=[]`；该差异是 **OD-10**，
  首切片显式禁用 offset/limits，并在 UI 诚实提示“本切片不支持 offset/limits”。

### 5.6 读模型、错误与消费边界

- **确定性**：occurrence/mate 列表按 `OccurrencePath`/`MateId` 规范排序；read model key 由
  内容 hash 生成；同输入同输出。
- **错误码**：优先复用 shared `AssemblyErrorCode`/`MateContractErrorCode`
  （`assembly/*`、`mate/*`）的 stable codes；新增 assembly runtime 错误（如
  `assembly/rpc-version-mismatch`、`assembly/solver-unavailable`、`assembly/stale-receipt`）
  必须 additive + 版本化；不得用本地化文案做分支。
- **消费门**：`stale/faulted/ambiguous/unsupported/config-unresolved/last-healthy` 的 occurrence/
  receipt 只能显示，不得进入 BOM/导出/AI；`buildAssemblyDocumentReadModel`/`buildAssemblyBom`
  的阻断语义继续有效。首切片不开放 BOM 产品面，但负例测试必须证明阻断。
- **安全/权限**：assembly 写与 Part Studio 共用写租约/ACL/审计；MS/worker/storage 每个入口是
  PEP；真实用户 actor 进入命名 receipt/assembly receipt/audit；solver 无 briefcase/无用户凭据；
  日志不写私有路径/密钥/native 证据。读 API 不得隐式分配 ID/写库。

---

## 6. Solver 边界（ShengMo solver-neutral；禁止 libslvs 泄漏）

### 6.1 契约与数据流

```text
Web assembly tool
  -> assembly RPC (approved envelope; §5.4)
  -> MS assembly service (resolve occurrence/connector/source pins; query digest)
  -> buildMateSolveRequest() [shared mate.ts, pure builder]
  -> MateSolveRequest (3D IR v1; no kernel/SLVS handles)
  -> solver port
       first slice: deterministic reference Fastened aligner
       future:       independent 3D mate-solver worker (ADR-MAP-12 §2.5)
  <- MateSolveResult (solved/under/over/failed/unsupported; per-mate diagnostics)
  -> MS revalidate sourceToken/command/config/digest in write txn
  -> BIS solve receipt + occurrence placement projection (derived)
  -> onModelGeometryChanged / onCommitted (standard signals)
```

- **复用**：`MATE_SOLVER_3D_CONTRACT`（`contractKind="mate-solver-3d"`、
  `irVersion="mate-solver-ir-3d-v1"`、`abiVersion=1`、`dimension=3`）、`MateSolveRequest`/
  `MateSolveResult`、`validateMateSolveRequest`、`buildMateSolveRequest`、`computeMateDofBudget`。
- **IR 只含**：稳定 occurrence path/source pin/grounded/seed placement、已解析 connector 的
  局部 `MateCoordSystem`、Fastened mate endpoints/offsets/limits（空）、solver envelope
  （solverId/version/seed/lengthTolerance/angleTolerance/iterationBudget/deadline）、
  `queryResolutionDigest`。**不得含**：SLVS handle/ACIS entity pointer/ECInstanceId/2D sketch
  字段/kernel workplane/首点锚定/数组下标。
- **首切片 solver 声明**：`solverId="reference-fastened"`，纯 TS 确定性 frame alignment；
  不是 ShengMo，不是 shared 已注册 solver，不是产品 3D solver，不是崩溃隔离 worker。
  **`reference-fastened` 明确为 non-product / reference-only：只允许进入测试/harness 与
  能力标签为“未支持”的路径，不得进入产品 Mate UI 或产品能力声明；产品 Mate UI 必须等
  solver ADR + 真栈证据（ADR-G0-08 §2.3 / ADR-MAP-12 §2.5）。REQUIRES OWNER/ARB
  DECISION (H10)。** 它只用于证明“校验→IR→结果→写回→投影→undo”的闭环；一旦启用任何
  非 Fastened 类型或产品级求解，必须按 ADR-MAP-12 §2.5 建独立 3D worker（版本化 C ABI、
  单 owner thread、有界队列/backpressure、watchdog/crash receipt/重启退避），并另立实现切片。
- **ShengMo 边界**：绳墨是未来可替换后端；只经 solver-neutral IR/C ABI；不得把 solver 名称/
  句柄/专有诊断泄漏到 shared/BIS/UI。ShengMo 3D 未就绪、F-07 未通过、Legal 未独立签字；
  本切片不得宣称“绳墨可用/已替换 Slvs”。
- **libslvs 边界**：禁止 `slvs_*` 符号/头/常量/句柄进入本切片的 shared/MS/RPC/DB/UI；禁止
  2D Slvs worker 承担 3D mate；任何 GPL backend 只能进程隔离、SaaS-only；许可项保持 blocked。
- **确定性与诊断**：确定性键 = canonical IR + assembly revision + source token/config +
  queryResolutionDigest + seed placements/draggedSet + solverId/version/ABI/seed/tolerances/budget；
  同一键重放同结果/`solvedHash`。`underConstrained`/`overConstrained`/`failed`/`unsupported`
  不得伪装 `solved`；per-mate `failed/redundant/limitContactState` 诊断必须可定位。
- **写回**：solver 不持 briefcase、不回调文档会话、不读可变 head；MS 在写事务内重查
  sourceToken/command/config/digest/写租约，不一致零写；慢响应/陈旧响应拒绝；last-healthy
  只作诊断，阻断 BOM/导出/AI。
- **首切片 Fastened 规则**：两个 endpoint 必须 occurrence 不同；至少一个 grounded occurrence
  或 Assembly 参考系，否则整体欠定 fail-closed；Fastened 0 DOF 应得到 `solved`；若多条
  Fastened 形成冲突/冗余，`overConstrained`/`failed` 并零写。不得把“无 grounded”交给后端
  任意钉第一个实例。

---

## 7. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web | Assembly 模块/route/tab/instance list/mate 对话框/connector glyph/错误 UX；消费 `LubanTab`/`SelectionRef`/assembly DTO；**不改 Part Studio 核心** | 无 | 无新 native | unit/jsdom + 真栈 e2e；Part Studio 回归 | 随 web 构建；flag 默认 off |
| shared | 复用 `mate.ts`/`assembly.ts`/`identity.ts`/`workspace.ts`/`query.ts`/`params.ts`；若新增 assembly DTO/idKind 须 additive + 版本 bump + ADR | 类型层 additive | 无 | shared contract tests + freeze/bundle | 先发（仅当 bump） |
| viewer | connector/mate 装饰、assembly 选择适配；**不新增选择权威** | 无 | 无 | 回归 + 视觉基线 | 同批 |
| editor | 预期不改；复用 `EditTools.startCommand`/`TransformElementsTool` 标准路径 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 无源码改动；只消费 BIS/事务/placement/工具基类 | 无 | 无 | 不适用 | 不涉及 |
| imodel-native | 无改动；不新增 solver/native API；不写 native 证据 | 无 | 无 | 私有回归（若触及 geometry stream） | 不涉及 |
| modeling-server（私有） | **新建** assembly service/RPC handler/solver port；consume shared IR | 新增 `LubanAssembly` schema/aspects（或 additive `LubanCAD`）+ migration | 无 native solver；reference aligner 纯 TS | StandaloneDb + 契约 + 私有全量 | 下个 backend 产物；未发布 |
| webhook-agent | 无改动 | 无 | 无 | 不适用 | 不涉及 |
| hub/BFF | 无新端点/无新 DTO；tab 发现若走 MS，不改 Hub | 无 | 无 | 不适用 | 不涉及 |
| DanQing | 不接入 | 无 | 无 | 不适用 | 不涉及 |

- **版本兼容矩阵**：`LubanFeatureRpcInterface` 仍 **1.88.0**（本切片不改 Part Studio Feature RPC）；
  `LubanRpcInterface` 仍 **1.1.0**；`LUBAN_IPC_INTERFACE_VERSION` 仍 **1.1.0**；`LubanAssemblyRpcInterface`
  若新建，另立 `interfaceVersion`（建议 0.1.0，最终以 ADR/CCB 为准），旧 web 隐藏 assembly tab，
  旧 backend 明确拒绝新方法；shared 若 bump，双端同发布。
- **配对 PR**：shared（若 bump）+ 私有 backend + web 同批；`contract-freeze.json`/
  `docs/contracts/contract-bundle.json` 按冻结规则更新；未配对不得单独 `--update`。
- **发布顺序**：shared（仅当 bump）→ backend → web；flag 默认 off；本 AIRR 不发布。
- **P0-05 口径**：assembly 不是 Part Studio FeatureOp；若新增 `LubanAssemblyRpcInterface`，它
  是**装配域**的版本化 RPC，不是第二套 Part Studio 建模 API；必须在 ADR 中明确。occurrence
  placement 的拖动/变换优先复用标准变换工具/事务；mate 创建工具继承标准基类，不得绕过工具
  生命周期。任何“直接写 BIS 元素”的 handler 仍走标准事务/事件/审计。
- **P0-06 口径**：BIS/assembly records 是事实源；不得把 assembly/mate 写进 Part Studio
  `params`/`JsonProperties`；不得同时写 native geometry stream 作为第二草图/装配源。
- **P0-07 口径**：公开仓不出现私有 backend 路径/密钥/native 证据；shared DTO 是跨仓唯一契约。

### 7.1 与已批准 ADR 的对齐

- **ADR-MAP-01（四平面）**：assembly/mate authored 事实在 Document plane（BIS/iModel + naming
  records）；viewer occurrence/connector/mate 标记只是 Projection plane；没有第二个 evaluator/
  dirtiness/undo 权威。solve receipt 是 derived artifact，不是第二设计事实源。
- **ADR-MAP-03（身份/引用）**：`OccurrenceId`/`OccurrencePath`/`MateId`/`MateConnectorRef`
  必须是文档作用域、持久、ID-first、fail-closed；禁止 head fallback/nearest/index；copy/fork/
  import 重生成，undo/in-place restore 保留。
- **ADR-MAP-06（Query/Selection）**：assembly connector/occurrence 选择使用既有 `SelectionSpec`/
  `SelectionRef`/`QuerySpec` 语义；点击选择归一为 occurrence-qualified persistent ref；不新增
  第二套选择代数，不重放屏幕坐标/位置猜测。
- **ADR-MAP-07（Interface Registry/FeatureOp SDK）**：assembly **不是** Part Studio FeatureType，
  不进入 122 接口计数/PartStudioInterfaceRegistry 行；assembly 命令/工具走独立域 module/RPC，
  不得为了复用 registry 把装配塞进 feature manifest。
- **ADR-MAP-12（Mate/Assembly 边界）**：本 AIRR 是 AT-21 的首个实现切片；10 类 mate/Relations/
  pattern/Named Positions/Display States/BOM/in-context 均不在本切片；不得把契约存在当成实现通过。

---

## 8. 性能与渲染

### 8.1 渲染路径

- **唯一渲染底座**：iTwin WebGL；不引入 DanQing/第二渲染平台/自定义 shader/离线渲染。
- **几何复用**：occurrence 几何引用共享 `GeometryPart`；不在每个实例复制 BRep；BRep 无实例化
  的事实明确写入能力边界，不宣称大装配性能。
- **装饰件**：connector glyph、mate 状态/错误标记、选择高亮用 viewer decoration/GraphicPrimitive；
  只做显示投影，不参与拾取权威/持久化/undo。选择仍由 `store.canvas.selection` 与标准
  `SelectionSet` 投影承担。
- **视觉基线**：connector glyph/mate 状态/错误态截图作为基线；不宣称 Onshape 像素 parity，
  不模仿未采集的视觉规格。

### 8.2 性能预算（建议口径；绝对数值 PENDING Owner 批准）

| 场景 | 建议口径 | 备注 |
|---|---|---|
| hover/pick | 单帧 ≤16.7 ms；零服务端/RPC/DB 调用 | connector glyph 命中在客户端；失败不得触发隐式 resolve |
| 选择/高亮更新 | ≤33 ms（200 connector） | 不重算几何/不写库 |
| 插入 occurrence | ≤200 ms + 一次 `saveChanges`（本地路径） | 不含 briefcase 下载；含 NamingService/元素写入 |
| 创建 Fastened + solve | ≤250 ms 端到端（reference aligner） | 不含首次 worker 冷启动；生产 solver 另测 |
| undo/redo | ≤150 ms/组 | 不含 push/rebase |
| assembly 冷开 read model | briefcase 打开后 ≤1 s（100 occurrence/100 mate） | 不含 briefcase 下载；按 assemblyId 查询，不全库扫描 |
| 规模压力 | 500 occurrence/500 mate 只做压力/失败测试 | 不承诺产品可用；大装配另立 ADR |

- 所有测量必须记录机器、fixture、seed、构建 commit/digest；不得用 jsdom 或 mock 代替真栈。
- 若实测超预算，必须登记 `known-red`/例外或缩范围，不得改断言放水。

---

## 9. 测试与门禁

### 9.1 分层测试

| 层 | 必测内容 | 证据要求 |
|---|---|---|
| 契约/单元 | DTO strict parse/unknown key/高版本；OccurrencePath；Fastened catalog/DOF；duplicate pair；scope pin/head fallback；units/tolerance；placement 转换 round-trip；read model 排序/hash；solve request builder/validator；receipt parse | shared/web unit；纯函数；确定性 |
| StandaloneDb 集成（私有） | schema/aspect 往返；assembly/occurrence/mate/receipt CRUD；Code/NamedRecord 唯一；按 assemblyId 查询；冷开；undo/redo；删除级联；stale/invalid receipt；source scope 不符；未知 schema；事务零写/幂等 | 私有 backend；StandaloneDb；真实 ECDb |
| 真栈 e2e | flag off Part Studio 回归；flag on 建 assembly tab；插入两个 Part（含显式 connector）；创建 Fastened；视口姿态；undo/redo；冷开；删除 mate/occurrence；错误态；保存/push；无第二选择/undo | 真实栈（web+MS+briefcase+iModel）；非 jsdom |
| 失败/负路径 | 缺/歧义 connector；source revision 不符；同件 endpoint；重复 active mate；无 grounded 岛；solver failed/over；stale token/config/digest；重复 occurrence ID；schema 未知；权限/租约失效；partial transaction；cold open stale receipt | 零写 + stable code + 无半成功 |
| 性能 | §8.2 场景；记录机器/fixture/seed/commit | 真栈；可复现 |
| 安全/权限 | 未授权写、越权 actor、读 API 无隐式写、solver 无 briefcase/凭据、日志脱敏 | 真栈/服务测试 |

### 9.2 门禁（全部未满足前不得开工/宣称完成）

1. **AIRR Owner approval**（本文当前 DRAFT/PENDING）。
2. **阶段门/ADR-G0-08 §2.3 对齐**（C01/OD-15）：Owner 必须显式裁决“维持 AG6 → 本 AIRR 仅
   prototype/test-only”或“正式重排 AG6”；同时裁决 Mate UI 前置门。未裁决前只允许
   occurrence-only 原型（不写产品 BIS/UI），不得先写 Fastened UI。
3. **实现级 ADR**：BIS/EC schema、assembly RPC、solver port、typed tab 注册；若与 ADR-G0-08/
   ADR-G0-15 冲突，先修订/对齐，不得静默绕过。
4. **私有仓 schema/迁移评审** + 旧 fixture（公开仓无法核验旧 assembly 数据是否存在；必须有
   新 schema 的 round-trip/未知版本负例；若私有数据存在则先迁移/回滚）+ dry-run/verify/rollback
   （ADR-G0-15）。
5. **接口冻结/版本**：`LubanAssemblyRpcInterface`（若新建）/shared bump/contract freeze/
   paired release；无配对不得单独发布。
6. **真栈 e2e**：A-01..A-11 的真栈证据；jsdom-only 不算。
7. **Legal**：ShengMo/GPL/第三方 solver 项保持 blocked；本切片不得引入。
8. **无新增 P0 例外**：若实现触碰 X-05/X-11/X-15 等既有债务，必须按 `EXCEPTIONS.md` 登记；
   不得新开静默例外。
9. **不打开 Gate**：G0 NO-GO、G1 formal 0/15、Stage 1 未启动、无 release。

### 9.3 当前证据状态

- 本文所有实现/测试/性能/真栈：**not-run**。
- shared `mate.ts`/`assembly.ts` 的契约测试是**契约证据**，不是产品/真栈证据。
- Onshape 研究是**文档级语义参考**，没有 live/DOM 证据；不得据此宣称交互正确。
- 不得把 `scripts/map-harness` 的参考切片写成产品通过。

---

## 10. 开放决策与风险

### 10.1 开放决策（PENDING）

| ID | 决策 | 建议 | 需要谁批准 |
|---|---|---|---|
| OD-01 | RPC 面：新建 `LubanAssemblyRpcInterface` vs 扩展 `LubanIpcInterface` vs 走 FeatureOp | **新建域 RPC**；FeatureOp 明确拒绝（assembly 不是 Part Studio 特征链） | Owner + 架构 + ADR |
| OD-02 | 身份 idKind：`assembly`/`mate` 是否加入 NamingService；`assemblyId` 由谁分配 | 加入 NamingService（additive）；产品不得用 `AssemblyIdentityAllocator` | Owner + schema |
| OD-03 | BIS/EC 放置/版本：独立 `LubanAssembly` schema vs additive `LubanCAD`；类名/CodeSpec | 独立域 schema，additive；具体版本由实现级 ADR 冻结 | Owner + schema review |
| OD-04 | placement 真值：seed authored / solved derived / element placement projection；冷开是否 re-solve | 采用“seed 为 fact、receipt+projection 为 derived”；冷开先校验 receipt，stale 时 fail-closed/只读 | 架构 + Owner |
| OD-05 | 同文档 source pin：exact pin（本 AIRR 倾向）vs 同文档 live propagation | 首切片 exact pin + stale 指示；repin/update 后置，避免 head fallback | Owner + 架构 |
| OD-06 | canonical 单位与 iTwin 坐标转换；yaw/pitch/roll gimbal/容差 | 单一转换点 + round-trip/失败测试；具体单位与 ADR-MAP-04 对齐 | Owner + 架构 |
| OD-07 | 首切片 solver：reference Fastened aligner vs 独立 worker；ShengMo 时序 | reference aligner 仅首切片；产品 3D solver 另立 worker 切片；ShengMo 保持 blocked | Owner + 架构 + Legal |
| OD-08 | Tab 发现：服务端 `listTabs` vs 最小 `listAssemblies` 扩展 | 优先 `listTabs`（typed 契约）；若未就绪，最小 `listAssemblies` 只读适配，不冒充完整 tab 目录 | 架构 |
| OD-09 | Assembly-local 隐式 connector 是否进首切片 | **不进**；只接受显式 PS connector + Origin | Owner |
| OD-10 | Fastened offset/limits：Onshape 文档支持 vs shared catalog 当前为空 | 首切片禁用 offset/limits；在 Planar 前修正契约/证据，不得静默双标准 | 架构 + Owner |
| OD-11 | 性能预算绝对数值 | 先立口径与基线，数字由 Owner 在首个构建后批准 | Owner |
| OD-12 | Assembly host：复用 `workspace-runtime` session host vs 独立 assembly route | 首切片独立 assembly host/route；不把 sandbox host 升级为产品级多工作区宿主 | 架构 |
| OD-13 | Command 幂等：`opId/baseRevision/groupId` 是否首切片强制 | 强制最小幂等字段；完整 journal/组协调按 ADR-MAP-09 后续 | 架构 |
| OD-14 | `GeometryPart` 粒度：每 PartId/body set 一个共享 part vs 每 body 一个 | 每源 PartId/body set；具体按 body-set 契约与 native 握手 | 架构 + 私有 backend |
| OD-15 | ADR-G0-08 §2.3 仍写“无 solver ADR/真栈证据前不做 Mate UI”，与本切片 Fastened mate UI 冲突 | Owner 先更新 ADR-G0-08/批准实现附录，或把首切片拆为 occurrence-only + 后置 mate；**不得静默绕过** | Owner + ARB/架构 |
| OD-16 | assembly revision 模型与类型：`AssemblyOccurrenceDto.revision:number` vs `AssemblyCommand.baseRevision:string` vs receipt `assemblyRevision:string`；undo 后语义 | **开放，由 Owner/架构裁决**；需定义“内容 revision + 不可回退 token”并统一类型（H07）；未定前不冻结 DTO/receipt revision 字段 | Owner + 架构 + ADR |

### 10.2 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| 身份缺口（`assembly`/`mate` idKind 不存在）导致本地 ID/复用 | 静默改指、copy/undo 串身份 | OD-02；NamingService 先行；负例测试 |
| `Placement3d` yaw/pitch/roll 分解/gimbal/单位转换 | 姿态漂移、冷开不一致 | 单一转换点 + round-trip + 失败 fail-closed；OD-06 |
| exact pin 与用户“同文档即时更新”预期冲突 | 装配显示旧几何/困惑 | 诚实 stale 指示；repin 后置；OD-05 |
| BIS schema/迁移返工 | 旧数据不可读/无法回滚 | 域 schema + fixture + dry-run/verify/rollback；ADR-G0-15 |
| `GeometryPart`/BRep 无实例化导致大装配性能差 | 内存/帧率不达标 | 首切片小规模；明确边界；大装配另立 ADR |
| reference aligner 被误当产品 solver | 错误能力声明/后续返工 | `solverId=reference-fastened`；文档/UI 明示；非 Fastened 禁止 |
| 求解 over/under constrained 诊断不足 | 用户看不到真实失败 | 复用 `MateSolveResult` per-mate 诊断；首切片只做最小失败码 |
| 真栈 e2e 受 briefcase/限流/CI 影响 | 证据不稳定 | 隔离栈/固定 seed；记录环境；不以 jsdom 代替 |
| undo/push 清 native 栈被误解 | 用户认为可跨 push undo | UI 明示；ADR-MAP-09 边界；负例 |
| scope creep 到子装配/BOM/其余 mate | 无法收敛/返工 | 本 AIRR §2.2 硬边界；新能力另立 AIRR/ADR |
| ShengMo/GPL/Legal 未闭合 | 不能分发/不能宣称 | 本切片不接；Legal blocked；SaaS-only 姿态 |
| 把 AIRR 批准当成实现完成/Gate/发布 | 虚假状态 | §12/§13 明确；所有测试 not-run 前不得宣称 |

---

## 11. 回滚与发布

- **默认关闭**：Assembly tab/写入/新 RPC 均在 feature flag 后，默认 off；flag off 时 Part Studio
  与旧文档行为不变，无 assembly RPC/IPC/DB 写。
- **回滚层级**：
  1. **UI/flag**：关闭 assembly tab/工具/route；已有 assembly 数据保留但只读/隐藏。
  2. **RPC/版本**：停止新 assembly RPC；旧 web 隐藏 tab；旧 backend 明确拒绝新方法；不得删除/
     复用已写 ID。
  3. **Solver**：pin `reference-fastened` 版本；receipt 失效则只读/re-solve；不得消费 stale
     placement。
  4. **Schema/数据**：不静默 downgrade；未知高版本 fail-closed；保留 additive reader/只读；
     迁移失败零写；需要 down-migration 时按 ADR-G0-15 做备份/checkpoint/verify/rollback。
- **数据迁移回滚**：本切片只新增 assembly 数据。公开仓无法核验私有原型是否已有 assembly
  数据（“无旧 assembly 数据”不是公开结论）；若存在，迁移必须可回滚并满足 ADR-G0-15 的
  backup/checkpoint/verify/rollback；否则不得执行。
- **兼容窗口**：至少 N-1 旧 web/backend/文档只读；新 backend 读旧文档不受影响；旧 backend
  不读新 schema 时 fail-closed，不猜测。
- **产物/镜像 provenance**：backend 产物 commit/digest 可查；shared/docs 同批；不发布 native。
- **发布门**：AIRR Owner approval + 实现级 ADR/schema 评审 + 私有仓 StandaloneDb/真栈证据 +
  Legal（如涉及）+ 配对发布 + `verify-stack` 全绿；本 AIRR **不发布**、不宣称 Gate。
- **发布顺序**：shared（仅 bump）→ backend → web；flag 默认 off；release owner 执行。

---

## 12. 评审结论

- 复用矩阵完成：**是（DRAFT）**——覆盖 iTwin BIS/事务/工具、shared identity/query/mate/
  assembly/workspace/params 契约、editor/viewer/web 边界、私有 backend 类别。
- 跨仓影响明确：**是（DRAFT）**——web/viewer/shared/backend；itwinjs-core/imodel-native 无源码
  改动；Hub 不改。
- P0 例外已登记：**否**——本 AIRR 不申请新例外；实现若触碰 X-05/X-11/X-15 等既有债务，必须
  按 `EXCEPTIONS.md` 登记。
- ADR：**需要**——ADR-MAP-12 契约已批准但非实现授权；BIS/EC schema、assembly RPC、solver port
  仍需实现级 ADR（或经 Owner 批准的 ADR-MAP-12 实现附录）；ADR-G0-08/ADR-G0-15 仍 Proposed，
  必须对齐。
- Owner 签字：**PENDING（DRAFT，未批准）**。
- ARB/Security/Legal：**未签**；ShengMo/GPL/第三方 solver 项保持 blocked。
- 结论：**DRAFT — Owner approval pending；不是实现授权；不是 Gate/发布证据。**

---

## 13. 不宣称

- 不宣称 Assembly tab/occurrence schema/instance list/mate 对话框/Fastened mate 已实现、已通过
  真栈或已可用。
- 不宣称 3D mate solver、ShengMo、libslvs、Relations、其余 9 类 mate、offset/limits、子装配、
  pattern/Group/Replicate、BOM/Where Used、Named Positions/Display States、Exploded Views、
  in-context、工程图/HLR/PMI、仿真/干涉、多用户/HA 已实现或可用。
- 不宣称 `MateSolveRequest/Result` 契约测试等于 runtime/产品通过；不宣称 `reference-fastened`
  是产品 solver。
- 不宣称 BRep 实例化/大装配性能/渲染优化已达标；不宣称 Onshape parity 或 live UI 证据。
- 不宣称 G0/G1/Stage 1 关闭、Phase B 打开、release 或生产就绪。
- 不宣称本 DRAFT 的签字产生独立 ARB/Security/Legal 意见；许可项保持 blocked。
- 不宣称任何代码/测试/真栈/性能证据已运行；本文所有实现/测试均为 `not-run`，且本次任务未
  commit、未 push、未发布。
