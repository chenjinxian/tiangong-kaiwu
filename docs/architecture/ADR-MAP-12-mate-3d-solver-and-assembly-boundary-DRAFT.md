# ADR-MAP-12：MateDefinition、3D Mate Solver 与装配边界（契约草案）

> 状态：**Owner approved（chenjinxian，2026-12-05）；ARB 为 owner-acting
> （非独立意见）；不是商业 Gate、不是实现授权。**
> 契约状态：**Draft**；验收状态：**not-run**。
> 日期：2026-12-05
> 关联：`MODELING-ARCHITECTURE-PROGRAM-2026-12.md`（MAP v2.1，WP-22、
> MAP-D17、MAP-I24、AT-21/AT-14）、ADR-MAP-02（进程/版本信封）、
> ADR-MAP-03（身份）、ADR-MAP-05（2D 草图求解边界）、WP-04A/12B/16。
> 影响面：Assembly typed tab、Occurrence/Part 引用、MateDefinition/Relation、
> 3D solver-neutral IR/C ABI、求解进程、装配 pattern/Named Positions/
> Display States、in-context 编辑、Derived 与 BOM 读模型。
> 本 ADR 只使用公开、脱敏事实；不包含私有路径、密钥、native 构建证据或客户数据。

---

## 1. 背景与当前事实

1. **mate connector 与 mate/Assembly 不是同一交付阶段。** ADR-MAP-03 已在
   AG1/AG2 契约层把 mate connector 定义为 Part Studio 一等输出实体：
   `OutputRef{kind:mateConnector} + BodyId + owner/attachTo query lineage`。
   本 ADR 不重开该身份决定，也不把它推迟到 AG6。
2. **必须前置身份的原因**：extrude direction/startOffset、revolve axis、hole
   positions、draft neutral plane、mirror plane、split tool、transform-by-mate-
   connectors、plane offset、flange endRef、circular pattern axis、trim_curve
   等 **15+ Part Studio 接口**消费 `MateConnectorRef`；AG6 才补身份会造成二次迁移。
3. Onshape 类别级语义中，Assembly 是独立 typed tab，包含 part/subassembly
   occurrence 及变换；实例可来自当前或其他文档，并 pin 到精确版本/配置。
   mate connector 是实体上或实体间的局部坐标系，可为显式 feature-list 行，
   也可为装配中创建的隐式连接器。
4. op 规格 B.12 的 `opMateConnector` 输入为 `coordSystem`、owner `Query`、
   可选 attachTo/originEntities `Query`；owner 刚体携带 connector 进入装配，
   attachTo 使其随下游变换。B.13/B.14 的 composite part 是独立 PartId 的
   组合单元；D.7 `opMergeContexts + trackThroughMerge` 提供跨上下文映射。
5. 当前没有可宣称的 Assembly、MateDefinition 或 3D mate solver 产品实现。
   2D 草图 IR 解决草图平面内实体/约束，**不表达 occurrence、刚体三维变换、
   空间接触或 mate DOF，绝不复用为 3D mate IR**。

## 2. 决策

### 2.1 现在冻结与 AG6 交付的边界

| 内容 | 阶段与结论 |
|---|---|
| Part Studio mate connector 输出、稳定身份、owner/attachTo/originEntities lineage | **AG1/AG2 已契约**；新写不得再用裸 `{id}` |
| `RefScope`、精确 `VersionRef/ConfigContext`、`OccurrencePath`、`PartId≠BodyId` | 沿用 ADR-MAP-03；跨文档禁止 head fallback |
| Assembly typed tab、实例变换/occurrence placement | **本 ADR 契约，AG6 实现** |
| `MateDefinition`、10 类 DOF、offset/limits、Relations | **本 ADR 契约，AG6 实现** |
| solver-neutral 3D IR、版本化 C ABI、诊断与进程隔离 | **本 ADR 契约，AG6 原型/实现** |
| Group/Replicate/assembly pattern/Named Positions/Display States、BOM | **本 ADR 给边界，AG6 分能力验收** |
| Assembly 完整 UI、交互易用性与全量 Onshape parity | 后置；本 ADR 不宣称完成 |

### 2.2 Assembly、Occurrence 与实例变换

- **Assembly 是独立 definition record，不是 Part Studio god graph 的延伸。**
  它拥有 occurrence 树、mates/relations、装配特征与命名状态；Part Studio 仍拥有
  Part/Body/Output 的定义。几何内核不拥有 Assembly/BOM/实例身份。
- 插入单元是 `PartRef{PartId}` 或 `SubassemblyRef`，**不是 `BodyRef`**。
  同一 PartId 可插入多次，每次分配不同、永不复用的 `OccurrenceId`。
- `OccurrencePath` 是从根 Assembly 到目标 occurrence 的**持久 OccurrenceId
  有序路径**；显示名、树顺序、pattern instanceIndex、数组下标均不是身份。
  pattern 数量/重排、树重排、undo/cold-open 不得把路径改指到另一实例。
- occurrence 记录至少含：持久 `OccurrenceId`、parent、source Part/Assembly ref、
  精确 `{DocumentRef,WorkspaceRef,VersionRef,ConfigContext}`、
  `initialPlacement`、suppression 与 provenance。外部版本更新是显式 repin 命令。
- **局部变换是刚性 3D transform**（旋转+平移，不含缩放/剪切）；世界变换为
  父链局部变换的有序乘积。`initialPlacement`、拖动种子与用户命令是设计事实；
  solver 求得的 placement 是带 revision/validity 的派生 artifact，不回写为第二事实源。
- 每个求解岛必须有 grounded occurrence 或显式 Assembly 参考系；否则报告整体
  刚体欠定，不得由后端任意把“第一个实例”钉死。手动拖动只改变求解种子/
  自由 DOF，经统一 command/undo 提交，不旁路 mates。
- v1 的 subassembly occurrence 作为其 pinned solved revision 的刚性单元；
  flexible subassembly、动力学/物理解算不在本契约内。
- **composite part 是单一实例化单元，有独立 PartId**；其内部 body-set 不产生
  多个装配 occurrence。closed composite 消费 constituent bodies；open composite
  可在 Part Studio 内选择成员，但插入/BOM 默认仍以一个 PartId 计数。

### 2.3 Mate connector 的装配解释

- connector 是 owner 局部坐标系中的右手正交 `CoordSystem`：origin+x/y/z；
  z 是 revolute/slider/cylindrical 等类型的主轴，x 是 pin-slot 的副轴。
  realign/move/flip 是版本化命令，不能靠显示矩阵另存一套位置。
- `owner`/`attachTo`/`originEntities` 复用 QuerySpec 并保留 lineage；
  owner 必须解析为唯一刚体。**不得照搬参考 op 的“多 owner 取第一个”行为**；
  0/多结果均 ambiguous/stale fail-closed。
- Part Studio 显式 connector 使用既有 `MateConnectorRef`。Assembly 中隐式
  connector 也必须持久化为有稳定身份的记录，包含 occurrence 限定、局部
  coordSystem 与 owner/attachTo/originEntities lineage；不得只存在 UI 临时内存。
- 进入装配后，connector 世界坐标 = occurrence 世界变换 × owner 局部变换 ×
  connector 局部坐标系； attachTo 变化经同一引用解析/失效机制处理。

### 2.4 MateDefinition、DOF 与 Relations

```ts
MateDefinition {
  mateId, definitionVersion, assemblyScope,
  endpoints: { a: MateEndpoint, b: MateEndpoint }, // 恰好两个，且 occurrence 不同
  type: MateType, catalogVersion,
  dofSet: DofSet,                 // 由 type/catalog 生成并校验；调用者不得任意声明
  offsets: Array<{ dof, value: ExprWithUnits }>,
  limits: { limitsState: "enabled" | "disabled", entries: MateLimit[] },
  suppressed, provenance
}
MateEndpoint =
  | { occurrencePath, connector: MateConnectorRef, expectedOutputRevision }
  | { occurrencePath, geometry: QuerySpec, expectedOutputRevision }; // Tangent 专用
MateLimit { dof, min?: ExprWithUnits, max?: ExprWithUnits }
RelationDefinition {
  relationId, definitionVersion, kind: "gear" | "rack" | "screw" | "linear",
  terms: Array<{ mateId, dof, direction }>, ratio?: ExprWithUnits, pitch?: ExprWithUnits
}
```

- 除 Tangent 使用两个 occurrence-qualified 几何 Query 外，端点是两个
  **OccurrencePath-qualified MateConnectorRef**；其 RefScope/version/config 由
  occurrence pin 与 `expectedOutputRevision` 共同校验，禁止 head fallback。
- **同一 Assembly scope 内，同一无序 occurrence pair 至多一个 active mate**；
  改类型是编辑该 mate，不叠加第二个 mate。历史 revision 可并存，suppressed
  状态显式；Relations/Group 不是可用于绕过此规则的“第二个 mate”。
- 下表的 DOF 是**未与其他 mates/relations/limits 组合前**的相对自由集；
  `T*`/`R*` 为 connector 局部平移/旋转。组合后的全局 DOF 由约束图计算，不能
  把各 mate 数量简单相加。

| Mate 类型 | 精确相对 DOF 集 | 约束含义/边界 |
|---|---|---|
| Fastened | `∅`（0） | 固定全部 `Tx Ty Tz Rx Ry Rz` |
| Revolute | `{Rz}`（1） | 同轴且原点重合，仅绕 z 转动 |
| Slider | `{Tz}`（1） | 仅沿 z 平移 |
| Planar | `{Tx Ty Rz}`（3） | 保持 z 向位置与 x/y 姿态关系 |
| Cylindrical | `{Tz Rz}`（2） | 同轴，允许轴向滑动与转动 |
| PinSlot | `{Rz Tx}`（2） | 绕 z 转动并沿 x 槽向平移 |
| Ball | `{Rx Ry Rz}`（3） | 原点重合，三个转动自由 |
| Parallel | `{Tx Ty Tz Rz}`（4） | z 轴平行，约束 `Rx Ry` |
| Tangent | 非退化接触为 `{Tn1,Tn2,Rn,Rt1,Rt2}` 中除法向平移外的 **5 个** | **不用 connectors**；一个法向接触方程，具体分支由几何决定 |
| Width | **2 个残余 DOF**（Width 平面内的两个切向平移；法向平移与全部转动被定心/对齐约束消除） | **不是** 5-DOF 通用接触关节。至多两个 **Tab connector** 在**恰好两个 Width connector** 之间居中；`relationEligible: false` |

- Tangent/Width 是**标量约束族，不是固定运动关节**：切向/宽度坐标架由解析后的
  几何定义。奇异、多接触、非平行 Width 边界或接触分支改变实际 mobility 时，
  solver 必须报告真实 DOF 或 fail-closed，不得硬编码“5”。
- **Width 的角色/基数**：`Tab`（≤2 个，role-labelled）在 `Width`（恰好 2 个）
  之间居中；Tab/Width 角色与 occurrence-qualified auxiliary refs 必须显式。
  不支持的多实体形式显式 unsupported；非平行/奇异/多接触 fail-closed。
- Tangent 的几何 Query 必须解析为支持的 contact geometry；nearest-face 重选、
  猜测接触侧、静默接受多解均禁止。Width 的额外边界输入用 occurrence-qualified、
  role-labelled auxiliary refs 表达；不支持的多实体形式显式 unsupported。
- offset 带长度/角度量纲，limits 只能作用于该类型存在的 DOF；min>max、单位错误、
  未知 DOF 均拒绝。`limitsState` 是设计开关；求解结果另报
  `inactive|atMin|atMax|violated`，**不得把越界静默 clamp 成成功**。
- Relations 只耦合已存在 mate 的 DOF：gear 耦合一组旋转 DOF；rack 耦合旋转与
  平移；screw 以 pitch 耦合同一转动/平移对；linear 以 ratio 耦合平移 DOF。
  每项引用 mateId+dof+方向，做量纲、类型、环路与冗余检查；Relation 不创建新
  occurrence，也不把 DOF 塞回任意的自由文本参数。
- **Relations 排除（Onshape 语义）**：**Tangent 与 Width 不得参与 Relations**。
  每类 mate 带 `relationEligible` 元数据（Fastened/Revolute/Slider/Planar/
  Cylindrical/PinSlot/Ball/Parallel 可，Tangent/Width 不可）；Tangent/Width 的
  relation 请求必须拒绝并给出结构化错误。验收须包含这两条拒绝用例。

### 2.5 Solver-neutral 3D IR、确定性与诊断

```ts
MateSolveRequest {
  irVersion, abiVersion, assemblyRevision, sourceToken, command, config,
  occurrences[],                 // path/source pin/parent/initialPlacement/grounded
  connectors[],                  // 已解析的局部 CoordSystem + 稳定身份/lineage
  contactGeometry[],             // Tangent/Width 的求解器中立几何描述；无 kernel handle
  mates[], relations[], seedPlacements[], draggedSet[],
  queryResolutionDigest,
  envelope { solverId, solverVersion, seed, lengthTolerance, angleTolerance,
             iterationBudget, deadline }
}
MateSolveResult {
  assemblyRevision, sourceToken, command, config, queryResolutionDigest,
  status: "solved" | "underConstrained" | "overConstrained" | "failed" | "unsupported",
  valid, placements[], remainingDof,
  perMate: Array<{ mateId, status, residual, constrainedDofs, remainingDofs,
                   limitContactState, failed, redundant, diagnostics }>,
  perRelation[], conflictRank[], residualMax, iterations, solvedHash, envelope
}
```

- IR 只含稳定 ID、刚性变换、 CoordSystem、DOF/单位量、求解器中立接触几何与
  种子；**SLVS handle、ACIS entity pointer、ECInstanceId、后端 workplane/首点
  锚定语义不得越过边界**。它不是 ADR-MAP-05 的 2D IR 扩展。
- MS 在 sourceToken/config 锚点解析 occurrence、connector 与接触查询；solver
  不持 briefcase、不回调文档会话、不读可变 head。写回沿用 ADR-MAP-02：
  sourceToken+command+config+digest 在写租约事务内重查，不一致则零写入。
- **独立 3D mate-solver 子系统**：版本化 C ABI、每 backend 实例单一 owner
  thread、有界队列/backpressure、queued cancel+soft deadline、watchdog/
  crash receipt/重启退避。不得并入 2D Slvs worker 或通用 GS worker，也不得以
  worker threads 冒充 native 崩溃隔离。
- 绳墨（ShengMo）是未来可替换后端，不是本 ADR 宣称的可用实现；任何 GPL
  backend 必须进程隔离并维持既有 SaaS-only/Legal 边界。其他后端也走同一 IR，
  后端专有句柄不得进入 shared 契约。
- 确定性键 = canonical IR/assemblyRevision/config/queryResolutionDigest/
  seedPlacements/draggedSet/solverId+version/abiVersion/seed/tolerances/budget。
  同一键必须重放同一规范化解分支与 `solvedHash`；跨后端只要求 conformance，
  不要求相同 hash。欠定解采用确定性的最小运动/反翻转策略，不能依赖遍历偶然序。
- underConstrained 在 residual 合格且 `remainingDof>0` 时可为有效交互解；
  overConstrained/failed/unsupported 不得伪装 `ok:true`。诊断必须逐 mate/
  relation 定位 failed/redundant/conflictRank，并区分局部 DOF 与全图 DOF。
  last-healthy 仅作标记过的旧投影，阻断 BOM/导出/AI 当作 current 消费。

### 2.6 装配特征、Named Positions、Display States 与 BOM

- **Group**：把 occurrence 集声明为刚性组，保存成员路径与相对变换；它不是
  composite part，不产生新 PartId，与 mate 冲突时进入正常冗余/过约束诊断。
- **Replicate**：以 seed occurrence、connector/几何映射和显式目标映射生成新
  occurrence/mates；映射 0/多候选 fail-closed，禁止按名称或最近几何猜测。
- **assembly pattern**：输出新 OccurrenceId/路径与变换；pattern seed 和
  `FeatureInstanceId` 持久，instanceIndex 仅显示元数据。数量/重排不得转移身份。
- **Named Positions**：命名保存自由 DOF 值和/或 placement seed，绑定基础
  assemblyRevision/config；切换后重新校验并求解。不得用旧变换绕过当前 mates；
  stale/conflict 时保留命名记录但拒绝作为有效当前解。
- **Display States**：保存 occurrence 可见性/显示外观等 projection 状态；
  不改变 solver、suppression、PartId、occurrence 数量或 BOM 事实。
- **BOM 是自动生成的只读投影**：按 PartId/配置/版本与 occurrence 树汇总，
  最小字段含 part number/name/description/material ref/quantity/revision；
  quantity 来自有效 occurrence count，subassembly 展开与 suppressed/excluded
  规则显式。composite 默认一件；stale/faulted/invalid 输入必须阻断，不另抄表。

### 2.7 In-context 编辑与 Derived 边界

- in-context 编辑是从 Assembly 对目标 Part Studio 创建显式编辑上下文/
  workspace/version 的命令；外部锚点绑定 assembly snapshot + OccurrencePath +
  outputRevision。ACL、写租约、journal/undo/audit 与普通 Part Studio 一致。
- 编辑产生目标文档的**新版本**；原 Assembly 仍引用旧 pin，只有显式 update/repin
  才移动。读 API 不得隐式写目标文档，Assembly solver 不得直接改 Part params。
- **Derived/copy 与装配插入是两种不同的身份操作，不得混用 `opMergeContexts +
  trackThroughMerge`**：
  - **Derived/copy**：可用 `opMergeContexts` 语义 + `trackThroughMerge`，显式记录
    source→target OutputRef/BodyId/PartId/MateConnectorRef 映射；缺失、歧义、
    版本漂移 fail-closed，不用几何最近邻补映射。
  - **装配插入（insert instance）**：**保留源 `PartId`**，只新建 `OccurrenceId`/
    `OccurrencePath`，引用固定的 `PartRef`/`OutputRef`；**不得**对 Part/Body 做
    remap（否则多实例身份与 BOM 汇总会被 merge 语义破坏）。
- 编辑产生目标文档的**新版本**；原 Assembly 仍引用旧 pin，只有显式 update/repin
  才移动。读 API 不得隐式写目标文档，Assembly solver 不得直接改 Part params。

## 3. 方案比较

| 方案 | 结论 | 原因 |
|---|---|---|
| **独立 Assembly 域 + occurrence pin + solver-neutral 3D IR/独立进程** | **采用** | 身份/版本/DOF/诊断清晰；后端可换；崩溃与 GPL 边界可执行 |
| 复用 2D 草图 solver/IR | 拒绝 | 无刚体 3D、OccurrencePath、空间接触和 Relations 语义 |
| 把 Assembly 当 Part Studio 特征图并复制 body | 拒绝 | 混淆 Part/Body/Occurrence；重复几何与 BOM；版本 pin 失效 |
| 只存最终世界变换、不存 mates/种子 | 拒绝 | 无法重解、诊断、undo/replay；变换成为第二事实源 |
| 后端专有 3D API 直接进入 MS/shared | 拒绝 | 不可替换、崩溃扩大、GPL/分发边界不可控 |
| AG6 才给 mate connector 身份 | 拒绝 | 15+ Part Studio 消费接口被迫二次迁移 |

## 4. 后果

### 正面
- connector 身份前置与 Assembly 后置不再冲突；跨文档实例可精确重放与审计。
- 10 类 mate、Relations、limits、逐 mate 诊断形成可测试的 3D 契约。
- 求解后端、文档写回与渲染/BOM 投影解耦；stale 写回与 native 崩溃有硬边界。
- composite、pattern、Group、Named Positions、Display States 不再互相冒充身份。

### 负面/风险
- 需要新的约束图、接触几何适配、DOF/冗余诊断与确定性求解基础设施。
- Tangent/Width 的奇异与分支切换是数值鲁棒性高风险点，不能以 happy path 验收。
- 多层 occurrence/pattern 使路径、cache key、Where Used 与 BOM 展开更复杂。
- 独立 worker 增加 IPC/延迟与部署成本；交互预算须在 AG6 实测，不预先承诺。

## 5. 迁移与回滚

1. 新 Assembly/Mate schema additive、版本化、默认 OFF；旧 Part Studio 文档不改写。
   旧裸 connector id 仅按 ADR-MAP-03 的唯一映射 dual-read，否则 legacy-unresolved。
2. 既有手动 placement（若有）只迁为 `initialPlacement`；**不自动从几何猜 mates**。
   无法确定 source version/config/owner 的记录只读或 unresolved，禁止 head fallback。
3. 新 solver backend 先 conformance/原型，再灰度；cache key 含完整确定性键。
   升级必须显式 re-solve/revalidate，保留旧 artifact/envelope；第二后端可用时才做
   differential，不宣称单后端已证明可替换。
4. 回滚可 pin 旧 solver/ABI 并读旧有效 artifact；新 IR 不支持旧 reader 时停止新写、
   保留只读。schema 不静默 downgrade；数据迁移须 dry-run/verify/backup/checkpoint。
5. 任一 sourceToken/config/ref digest 在求解期间变化，响应拒绝且零写入；
   worker 崩溃只终止该请求并标 fault，保留 last-healthy 但不作为 current。
6. 迁移期不新增第三套 Assembly 写管道，不绕过统一 command/lease/ACL/audit/HITL。

## 6. 验收（全部当前 not-run）

### AT-21：mate connector 与 3D mate solver

- 继承 AG1/AG2 身份验收：connector feature→typed port；跨 rebuild/undo/
  cold-open/copy 精确或 fail-closed；mirror plane、pattern axis、extrude
  direction 至少 3 个消费接口 round-trip。
- 10 类逐类 fixture 验证上表 DOF、主轴、offset、limits 与负例；Tangent 无
  connector，奇异/多接触 fail-closed；**Width 恰为 2 残余 DOF**、Tab(≤2)/Width(=2)
  角色与基数、非平行/奇异负例完整。
- **Relations 排除**：Tangent 与 Width 的 relation 请求被拒绝（`relationEligible:
  false`），两条负例均须通过；gear/rack/screw/linear 的 ratio/pitch/方向、量纲、
  非法 DOF、环路与冗余均有正负例。
- 同一 occurrence pair 重复 active mate 被拒绝；
- pinned nested occurrence/connector 精确；同 PartId 多实例、pattern 重排/
  数量变化、composite、undo/cold-open/copy/fork 下 0 silent retarget。
- 相同确定性键重放相同 canonical result/hash；不同 seed 的欠定分支可解释；
  under/over/failed/unsupported、逐 mate/relation 诊断和 limitContactState 正确。
- stale-base 零写入；有界队列/backpressure 生效；崩溃只杀 3D worker；无
  briefcase 回调、无 kernel/SLVS 专有 handle 穿越 IR/C ABI。
- Group/Replicate/pattern/Named Positions/Display States 与 BOM 各有契约
  fixture；Display State 不改 BOM，invalid/stale revision 阻断 BOM。

### AT-14：跨文档、Occurrence/Where Used 与安全

- 当前/跨文档插入均 pin 精确 version/config；head fallback、失效 outputRevision、
  删除受保护对象、错误 occurrence selection 全部负例通过。
- Where Used 能经 DocumentRef→OccurrencePath→PartId/OutputRef 追踪；repin、
  Derived `trackThroughMerge`、copy/fork 的映射准确或 fail-closed。
- in-context 编辑产生显式新版本且不移动旧 pin；未授权写、越权 Agent、quota、
  审计、HITL 与 read-purity 负例通过；solver/读 API 无隐式写。
- 以上进入 `scripts/map-harness/corpus/{assembly,mate,crossdoc}` 后方可把
  状态从 not-run 改为可执行，并需独立复核；文档签字不等于测试通过。

## 7. 不宣称

- 不宣称 Assembly UI、MateDefinition、10 类 solver、Relations、pattern、
  Named Positions、Display States、BOM 或 in-context 编辑已实现/通过 parity。
- 不宣称绳墨或第二 3D 后端可用；不宣称跨后端同解、任意接触几何支持或性能达标。
- 不宣称 flexible subassembly、碰撞/干涉、动力学、物理仿真、爆炸图在本范围。
- 不宣称 GPL backend 可分发出纯云 SaaS 之外；许可项保持 blocked，Legal 未独立签字。
- 不宣称 Stage 1/G0/G1 关闭、生产/HA/多用户就绪；本 ADR 不是实现或发布授权。

## 8. 签字块

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner | **chenjinxian** | 2026-12-05 | **Approved（契约草案；验收 not-run）** |
| ARB | owner-acting（非独立意见） | 2026-12-05 | 同 Owner |
| Legal（如涉及许可/分发） | 待独立结论 | — | 未签（许可项保持 blocked） |
