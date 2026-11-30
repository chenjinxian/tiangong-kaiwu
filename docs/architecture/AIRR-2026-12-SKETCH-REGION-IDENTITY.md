# AIRR：Sketch / Region 稳定身份与依赖完整性（2026-12，Phase 0.5）

> 状态：**Proposed；owner confirmed direction 2026-11-30；未 ARB 签字、未实现、
> 未运行新证据、不勾 Gate。**
> 日期：2026-11-30
> Owner：总架构师（待任命）+ WS1 草图/约束
> 触发：D1 Phase 1A；评估 R1（Critical）；G2 C1/C3 前置。
> 预计影响仓：公共 `luban-cad`（shared/editor/web）；私有 backend 仓的
> modeling-server（类别级）；Hub 不直接改（params 仍是 opaque JSON）。
> 是否需要 ADR：**是（Proposed）**。稳定 ID/region 身份/paramsVersion 属于跨仓
> 数据契约与迁移，需更新 ADR-G2-01/02 或新增附录并由 ARB 签字；本 AIRR 不是
> ADR、不是批准记录。
> 关联：`MODELING-ARCHITECTURE-ASSESSMENT-2026-11-30.md` §4.1/§5；
> `MODELING-CAPABILITY-MATRIX-2026-11-30.md` SK-2/SK-3/SK-4/SK-6/SK-7；
> `REFERENCE-ARCHITECTURE-V1-2026-12.md` §4/§7；
> `G2-CONTRACT-FREEZE-PLAN-2026-11-24.md` C1/C3；`ADR-G2-01/02`；
> `docs/parity/STATUS-DEFINITIONS.md`。
> Gate 不变：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。

---

## 0. 决策摘要（评审用）

1. **问题不是“草图功能少”，而是“草图身份不稳定”**：实体/约束是 per-sketch
   局部整数，region 是面积排序索引；下游特征引用它们但没有依赖图。删除/重编号/
   面积顺序变化会静默消费另一个实体/区域。
2. 本 AIRR 提议：
   - **加法式 stableId**：在保留旧局部整数兼容的前提下，为 sketch entity/
     constraint 增加稳定 ID；新引用一律使用 stableId；旧引用通过迁移映射。
   - **Region 签名身份**：region 由“稳定实体 ID 集合 + 外/孔角色 + 方向”的
     规范化签名标识；下游存 `RegionRef{regionId?, signature}`，不再只存面积索引。
   - **依赖索引 + 破坏性编辑守卫**：从 feature params 构建 sketch entity/region
     依赖索引；删除/重编号/破坏 region 的编辑在 preflight 生成影响报告，默认拒绝，
     除非同一操作组显式更新/删除依赖特征。
   - **平面/面关联**：SketchPlane 增加可选 `sourceFaceRef/sourceCPlaneId`；有源时
     按源重建，源缺失/歧义 fail-closed；旧快照保持“detached”，不静默跟踪。
   - **paramsVersion**：sketch/feature params 增加版本；legacy=1，stabilized=2；
     未知高版本 fail-closed；旧 fixture/迁移/回滚。
3. 本 AIRR 只做设计与 Spike 计划；**不写代码、不改 shared/schema**；实现需 owner/
   ARB 批准并完成 Phase 0.5 Exit Gate。
4. 最先做的 Spike：stableId/region 签名/依赖索引；删除/重编号/area flip 负例；
   旧 params fixture 迁移；冷重开/undo。失败则停止 Phase 1A/下游特征波次。

---

## 1. 目标与验收

### 1.1 用户/业务问题

- 用户在草图中删除一个点、重编号实体、或让某个 region 面积顺序变化后，下游
  extrude/revolve/hole 可能静默改用另一个实体/区域，产生“看起来成功但模型错了”
  的结果。
- 这不是 UI 提示问题；是**数据身份/依赖关系缺失**。

### 1.2 本次读到的证据（代码/文档）

- 草图 entity/constraint 使用 per-sketch 局部整数 ID；UI 分配 `max(id)+1`。
- Feature params 直接引用这些整数：hole pointIds/vertexRefs、revolve axis.
  sketchEntityId、extrude endVertexRef、externalRef source entityId。
- 删除实体只清理引用它的约束，不检查/重写下游 feature params。
- `SketchDto.regions` 按净面积排序；下游存 `regions:number[]` 索引；无 region
  ID/实体集签名。
- 草图 `params` 无 `paramsVersion`；feature params 也无版本；旧 reader 可能 strip
  未知字段。
- 平面是快照；模型面草图不跟踪源面；cPlane 被引用时禁止编辑。
- 原生 tx undo 与 OpLog undo 分离；20s push 清空原生 undo；cache 无 revision。

### 1.3 根因

**定义数据（实体/约束/region）没有稳定身份，派生数据（region/面积顺序）被当作
下游引用键，且没有依赖图阻止破坏性编辑。** 增加更多特征只会扩大错误面。

### 1.4 可达验收（全部 **未执行**；实现需批准）

| # | 验收 |
|---|---|
| A1 | 新草图实体/约束有稳定 ID；同一实体在保存/冷开/编辑/重编号后引用不变 |
| A2 | 删除/重编号被 feature 引用的实体或约束，默认被拒绝；错误列出受影响 feature，零变更 |
| A3 | 用户在同一操作组显式删除/更新依赖特征时，允许破坏性草图编辑；undo 恢复草图+特征 |
| A4 | Region 引用基于签名；面积顺序变化不影响选中的 region；选中 loop 消失/split/merge 时 feature fail-closed，绝不改选另一个 region |
| A5 | 旧 params（无 stableId/无签名）可只读/迁移；歧义引用显式失败并报告，不静默改写 |
| A6 | 模型面/cPlane 源的草图可按源重建；源删除/歧义 fail-closed；旧快照标记 detached |
| A7 | sketch/feature paramsVersion 未知高版本 fail-closed；旧 fixture 可读；迁移/回滚有测试 |
| A8 | 冷重开、undo/redo、push 后同一引用仍指向同一实体/region；无 stale cache 导致的错指 |

### 1.5 非目标

- 不做 DAG/多输出特征执行器（C2；另立决策）。
- 不做完整拓扑/SelectionRef 跨版本/occurrence 身份（C3；本 AIRR 只做 sketch 内）。
- 不做 UI 全量对齐、符号约束、自动推断全部实现（Phase 1A 后续）。
- 不做多用户/实时协同；不改变会话模型。
- 不迁移旧文档到新格式（只读/延迟迁移；批量迁移另立 AIRR/ADR）。

---

## 2. 关联项目能力清单

| 能力 | 现有实现 | 影响 |
|---|---|---|
| Sketch entity | point/line/circle/arc/cubic-Bezier spline；局部 int ID | 加 stableId；新 entity 类型继承 |
| Sketch constraint | 19 kind；refs 局部 int/part | 加 stableId；feature 依赖索引 |
| Sketch region | 确定性提取；面积排序；无 ID | 加 signature/RegionRef |
| Feature refs | hole pointIds、revolve axis、extrude endVertexRef、externalRef source | 迁移到 stableId/RegionRef |
| Sketch external refs | bodyEdge/bodyFace/PIERCE；同文档 | source entityId 改用 stableId；跨文档后置 |
| Sketch plane | 快照 + cPlane sourceFeatureId | 加 sourceFaceRef/sourceCPlaneId；detached 语义 |
| Feature params | opaque JSON；无 paramsVersion | 加 paramsVersion/迁移 |
| Undo/push/cache | 原生 tx + OpLog 部分；20s push；cache 按 dbKey | 本 AIRR 只定义依赖/身份；undo/cache 由 D20 处理 |

---

## 3. 复用决策矩阵

| 需求 | 复用 | 不新建 |
|---|---|---|
| 稳定身份存储 | BIS/params JSON（现有事实源） | 不建第二套草图数据库 |
| 依赖关系 | 从 feature params 派生索引；必要时用 iTwin BIS Relationship（后续） | 不建第二套特征图/依赖引擎 |
| 事务/保存 | 现有 FeatureOp/EditTxn/EDE | 不新建写管道 |
| 撤销 | 现有原生事务/OpLog；本 AIRR 只要求操作组边界 | 不新建第二套 undo |
| Region 提取 | 现有确定性 region extractor | 不引入几何近似/采样替代 |
| UI 选择 | 现有 selection/overlay | 不建第二套选择状态机 |
| 契约 | shared DTO/FeatureOp/opDsl（additive） | 不建并行 DTO |
| 迁移 | 旧 fixture/延迟迁移 | 不批量改写旧文档（除非批准） |

**结论**：全部落在现有事实源/事务/契约上；新增的是身份字段、签名和依赖校验，
不是第二套建模/数据管道。

---

## 4. 跨仓影响

| 仓/层 | 变更 | 版本/冻结 |
|---|---|---|
| 公共 shared | `SketchEntityDto.stableId?`、`SketchConstraintDto.stableId?`、`SketchRegionDto.regionId/signature`、`SketchPlaneDto.source`、feature params `RegionRef`、`paramsVersion` additive | `interfaceVersion` bump；opDsl/typecheck 更新；契约冻结矩阵/CCB |
| 公共 editor/frontend | stableId 生成/透传；影响报告/确认 UI；region 选择签名；detached 平面状态 | 新 UI 状态；不改变工具生命周期 |
| 私有 modeling-server | schema/identity/signature/依赖索引/破坏性编辑守卫/paramsVersion/迁移；StandaloneDb tests | 私有实现；公共 AIRR 只做类别级 |
| Hub | 不直接改（params opaque）；changeset/NV 仍存 JSON | 无 schema；版本/迁移由 MS 负责 |
| 发布 | shared→MS/web 同批；interface/manifest 对齐 | 未完成前不发布/不宣称 |

**契约变更**：C1（paramsVersion）、C3（Topology/Selection 的 sketch 子集）；
需 ADR-G2-01/02 更新或附录；走契约变更板；未签字不实现。

---

## 5. 数据、事务、安全与失败语义

### 5.1 稳定 ID 方案（提议）

- **选项 A（推荐）**：保留现有局部整数 `id` 作为 legacy/UI 索引；新增
  `stableId`（UUID/ULID）并持久化。新 feature 引用写 `stableId`；旧引用读取时
  通过 `(sketchId, legacyInt)` → `stableId` 映射解析。旧文档不批量改写；
  新写入 v2。
- 选项 B：直接用 stableId 替换局部 id；破坏旧 params/UI，需全量迁移；不推荐。
- 选项 C：全局复合键 `{sketchId, localId}`；比 stableId 脆弱（重编号/复制），
  不推荐。
- 约束 stableId 同 entity；外部引用 source entityId 同步迁移。
- **复制/镜像/导入**：stableId 必须重新生成（不能复制身份），并建立映射；
  禁止两个实体共享 stableId。

### 5.2 Region 身份（提议）

- Region 是派生对象，但不能用面积顺序作为身份。提议：
  - `signature = hash(canonical(entityStableIds of outer loop) + sorted(hole loops) +
    loop roles/orientation)`；实体集相同 = 同一 region；面积变化不影响。
  - 下游 feature 存 `RegionRef{sketchId, signature, regionId?}`；`regionId` 可为
    UI/诊断稳定句柄，但解析以 signature 为准。
  - 实体集变化（split/merge/删除/新增）→ 旧 signature 不存在 → feature
    fail-closed；用户需重新选择或更新 feature；绝不按面积/位置猜。
  - 空/开放/自交 loop 继续按现有诊断拒绝；不近似。
- **旧数据**：迁移时对每个旧 `regions:number[]` 计算当前 signature；若唯一映射
  → 写 signature；若歧义/缺失 → 标记 legacy-unresolved，feature 保持旧几何但
  状态=1，要求重新选择；不静默改写。
- **性能**：签名按草图 revision 缓存；只在草图/特征写入、冷开、迁移时计算。

#### 5.2.1 W4 真实集成发现（2026-11-30；D17-3 需修订）

真实 StandaloneDb + sketch solver + 面域提取 + FeatureOp/EDE fixture 确认了 11 个
R1 静默改指场景；同时发现 5.2 的实体集签名不足：

- 整圆（一个源实体）被一条弦切出两个半圆时，真实提取的两个面外环实体集都是
  `[21,31]`、无孔、面积相同、方向相同；`outer[sorted IDs]|holes[sorted IDs]`
  得到 2 个匹配/歧义，无法唯一标识面域。
- 因此 D17-3 的“签名”必须升级为 **fragment + 方向的主签名**（source stableId +
  `sign(fragment tangent · source tangent)`；外环/hole 分组）并 fail-closed；只加
  实体集或 loop roles/orientation 不够。
- v2 temp 原型在真实提取上重放 12/12 场景，并在额外 10 形状/26 面中 25/26 唯一；
  原整圆+弦碰撞被方向符号区分。但对称圆+三次样条的两个镜像面仍得到相同主签名，
  且二次/三次判别随样条微扰变化；该 classic 对称/多交叉 spline 类需要
  **持久 loop/face ID**（extractor 或 kernel），不能靠面积/质心 tie-break。
- 当前 extractor 对 cubic BSpline 的 `closestPoint` 归因会漏源实体；产品化必须
  修正归因或保留 source reference（backend 几何改动，不需要 native kernel 改动）。
- 仅阻止删除/重编号不够；split-by-addition 也会改指。preflight 必须应用草图编辑后
  重跑真实提取并解析存储签名，只允许唯一不变；legacy 行编辑后无法反推，应标
  `legacy-unresolved`/fail-closed。
- AIRR A1/A2/A4/A5/A7/A8 未满足，A3/A6 未运行；真实 UI/Briefcase/undo 未覆盖。
  证据见 [`W4-REGION-IDENTITY-INTEGRATION-FINDINGS-2026-12.md`](./W4-REGION-IDENTITY-INTEGRATION-FINDINGS-2026-12.md)。

### 5.3 依赖索引与破坏性编辑守卫

- **索引来源**：从 feature params 派生 `sketchId → {entityStableIds,
  constraintStableIds, regionSignatures} → featureIds`；不新增持久 schema（Phase
  0.5 首切片）。如规模需要，后续 ADR 评估 BIS Relationship 持久索引。
- **preflight**：`updateSketch`/`deleteSketch`/实体删除/重编号/loop 改变前构建
  影响报告：受影响 feature IDs、类型、region/source、是否可自动更新。
- **默认拒绝**：若编辑会使下游引用失效且未在同一操作组显式处理 → 拒绝，零变更，
  返回结构化 `SKETCH_REFERENCE_WOULD_BREAK` + feature list。
- **显式同组操作**：允许“删除依赖特征/重选 region/更新 feature”与草图编辑同一
  EditTxn/操作组；undo 恢复两者。
- **非破坏性编辑**（移动点、改尺寸、改表达式）：允许；按现有 dirty closure
  重算；region 签名不变则下游保持。
- **并发/陈旧**：后续 D20 增加 revision/ETag；本 AIRR 先要求 `updateSketch`
  带上读取 revision，若服务端已变则拒绝并提示刷新。

### 5.4 平面/面关联（提议）

- `SketchPlane` 增加可选：
  - `sourceFaceRef: TopologyRef`（模型面）；
  - `sourceCPlaneId: featureId`（构造平面）。
- 有源时：打开/重建按源重新计算平面；源缺失/歧义/几何变化不唯一 → fail-closed，
  草图 feature status=1，旧几何保留，不静默用快照。
- 旧快照：保留为 `detached`；不自动跟踪；UI 显式提示。
- cPlane 被引用：先 fail-closed（现状）；后续可评估传播更新，另立 AIRR。
- 本 AIRR 只覆盖草图平面；完整 TopologyRef/Assembly occurrence 由 C3/Phase 2。

### 5.5 paramsVersion 与迁移

- sketch params：`paramsVersion`：缺失/1 = legacy（局部 int/area index）；2 =
  stableId/RegionRef/source plane。
- feature params：`paramsVersion`：1 legacy（numeric refs）；2 stable refs。
- Reader：接受 1/2；writer 写 2；未知 >2 fail-closed；不得 strip 未知字段。
- 旧 fixture：至少覆盖 3 类旧文档（简单草图、带孔 region、external refs/pattern）；
  迁移/只读/失败报告。
- 迁移不批量改写；单文档 lazy migration 需 owner 批准；回滚保留旧字段。
- 与 C1 Manifest/package/interface 对齐；`interfaceVersion` bump；opDsl/typecheck。

### 5.6 事务/失败/安全

- 破坏性草图编辑默认零变更；影响报告必须先于写事务生成；UI/MCP HITL 确认。
- 错误结构化：code、featureIds、entityIds、regionSignatures、可修复动作；
  不泄漏私有路径/几何细节。
- 审计：破坏性确认/拒绝记入 OpLog/审计（与 B7 一致）；真实 actor。
- 权限：仍走现有读写门/写租约/ACL；不新增旁路。

---

## 6. 性能与渲染

- 签名/索引复杂度：O(entities log entities + features)；按草图 revision 缓存；
  破坏性编辑才构建完整影响报告；常规读路径不扫描全文档。
- 不改变渲染/选择管线；UI 仅在影响报告/重选时增加交互。
- 大草图（数千实体）需基准；若索引成为瓶颈，再评估持久 BIS Relationship。

---

## 7. 测试证据（全部 **未运行**；实现后执行）

### 7.1 单元/契约

- stableId 生成/唯一/复制重生成；legacy int 映射；签名 canonical/顺序无关；
  外/孔角色；entity split/merge/area flip。
- DTO/paramsVersion/未知版本/未知键；opDsl 21/21；接口版本 bump。

### 7.2 StandaloneDb / 后端

- 删除 hole point/revolve axis/extrude endVertex → 拒绝/fail-closed；零变更；
  影响列表正确。
- 重编号/插入实体 → 同一 stableId/geometry；不 retarget。
- area order flip → 同一 region；loop 删除/split → feature status=1，旧几何保留。
- 显式同组删除依赖 feature → 成功；undo 恢复草图+特征。
- 旧 params fixture 只读/迁移；歧义 → 显式错误；cold reopen。
- 平面源面/cPlane 删除/编辑 → fail-closed；detached 旧快照不自动跟踪。
- push/pull/undo 后引用稳定（与 D20 联动）。

### 7.3 公共 e2e

- 草图删除点/约束 → 影响提示/确认/拒绝；feature 状态；undo/redo。
- region 选择 → 编辑面积顺序 → 下游体积不变；删除 loop → 重新选择/失败。
- 模型面草图源面移动/删除 → 更新/fail-closed。
- 冷重开一致。

### 7.4 证据边界

- 所有结果需脱敏；私有 canary 只留指针；不得用单测替代真栈。
- 未运行前不得写 PASS/完成。

---

## 8. 回滚与发布

- **双读/写版本**：客户端/后端同时读 v1/v2；写 v2 仅在 flag/试点开启；flag off
  回退 v1 行为（但 silent retarget 风险仍在，不能作为长期状态）。
- **迁移**：不改旧 params；lazy migration；旧字段保留；回滚保留双读。
- **发布**：shared/MS/web 同批；interfaceVersion/manifestHash 对齐；未完成前
  不发布/不宣称。
- **失败**：迁移失败/歧义不写库；返回报告；不自动修复/猜测。
- **回滚计划**：关闭写 v2 + 读 v1；保留新字段；必要时从备份恢复 params；
  记录迁移报告。

---

## 9. 评审结论与待决

**本 AIRR 结论：Proposed，不建议直接编码。** 需先完成：

| 决策 | 选项 | 建议 |
|---|---|---|
| D17-1 stableId 形态 | 加法式 stableId / 替换 / 复合键 | 加法式 |
| D17-2 依赖索引 | 派生（无 schema）/ BIS 持久 Relationship | 先派生首切片；规模需要再 ADR |
| D17-3 region 身份 | 签名 / UUID映射 / kernel face ID / 面积索引 | fragment+方向主签名 + fail-closed（常见形状）；对称/多交叉 spline 需持久 loop/face ID（W4 v2 原型 25/26，待 ARB） |
| D17-4 平面关联 | 快照 / 源跟踪 / 两者兼容 | 源跟踪 + detached 旧快照 |
| D17-5 paramsVersion/接口 | v1/v2 双读、v2 写入、未知拒绝 | 是 |
| D17-6 破坏性编辑 | 默认拒绝/自动重选/自动删除 | 默认拒绝 + 同组显式操作 |
| D17-7 迁移范围 | lazy/批量/只读 | lazy，批量另立 |

**实现前置**：AIRR 批准、ADR-G2-01/02 更新/附录、CCB、Phase 0.5 Exit Gate、
旧 fixture/测试计划；未满足不编码。

---

## 10. 不宣称

- 本 AIRR 不是 ADR/批准/实现/Gate 证据；未完成 AIRR/ADR/测试前不得编码。
- 不宣称 Sketch/Region 身份已稳定、Phase 1A 完成、Onshape 全量、完整数据管理。
- Gate 仍 **G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。
