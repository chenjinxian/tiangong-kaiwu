# AIRR — P1-A 持久身份产品接线（草图/Region/Topology）

- 标题：P1-A 持久身份产品接线（sketch entity/vertex/constraint/dimension、RegionRef、
  TopologyRef、Naming 生命周期）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Approved (conditional) / Pending conditions；Owner 2026-12-08（条件 C1–C6）**；决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 关联需求：P1-A / S1-01..S1-06；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`SK-C*`、`SK-K*`、`SK-D*`、`SK-G01/G04/G07/G08/G10/G11`、`FT-01/FT-06`
  （`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（实现级/schema 级）**。ADR-MAP-03（Owner 2026-12-05 批准）与
  AIRR-AG1-NAMING（Owner 2026-12-06 批准）已冻结身份语义；本 AIRR 只覆盖
  **P1-A 产品接线**，不重开语义。若新增 BIS schema/aspect/命名 ledger 字段、RPC
  字段或迁移协议，仍需实现级 ADR/ADR 附录与私有仓评审。
- 覆盖关系：本 AIRR 覆盖 S1-01..S1-06 全部工作包（RegionRef/签名、TopologyRef、
  Naming 生命周期、迁移/dual-read、产品启用）。`PHASE-1A-ENABLERS-BACKLOG` 中的
  `REGION-LIFECYCLE`/`TOPOLOGYREF`/`NAMING-LIFECYCLE`/`IDENTITY-MIGRATION` 是
  **可选拆分名**，不是独立获批前提；若 ARB 在 Batch 1 评审要求拆分，再另行起草
  Draft 子 AIRR。条件 C1–C6 未满足前仍不得开工。

> 状态：**Approved (conditional)；条件 C1–C6 未满足前不是实现授权、不是证据、不是 Gate/Stage/release 变化。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的验收必须包含 Onshape live 证据；FreeCAD 行为
> 不计入验收。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

---

## 0. Batch 1 决策回填（2026-12-08）

> 依据 `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md` 回填 D-R1/D-R2/D-R3/D-R4/
> D-R11/D-R12/D-R13。**本 AIRR 已条件批准（Approved (conditional) / Pending
> conditions，Owner 2026-12-08，条件 C1–C6）；回填不是实现授权、不是证据，也不
> 改变 Gate。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。

| 决策 | 适用性 | 对范围/工作包/验收/失败码的回填 |
|---|---|---|
| D-R1 Conic 新 kind + Slot relation | **适用** | 身份范围纳入 conic 实体/控制点与 slot relation 生成实体/实例的持久 ID；Slot 不是 primitive，不为其单列实体身份。I1/I2/I4/I5 覆盖新 kind；schema 未落地前新 kind 保持 `sketch/unknown-kind` fail-closed，禁止回退局部 int。 |
| D-R2 Text in-scope + glyph/font provider | **适用（身份层）** | Text 实体 ID 与 provider 的字体/glyph 资产引用（token/version）纳入持久身份；glyph 轮廓是派生，不是身份事实。provider 缺失按 `sketch/text-glyph-missing` 失败，不得静默合成字形。 |
| D-R3 relation-owned + 稳定实例 ID + skip | **适用** | 生成实体/实例 ID 由服务端分配，删除/skip 不复用；关系重建不得改变下游 RegionRef/TopologyRef 目标；undo 恢复原 ID。I1/I2/I4/I5 扩展覆盖实例 ID。 |
| D-R4 auto-driven + 提示/回执 | **部分适用** | 尺寸 ID 在 driving↔driven 显式切换时保持不变（是更新不是新建）；回执/审计归 S4-DIMENSIONS/S4-DIAGNOSTICS，本 AIRR 只保证身份不重排、不静默改指。 |
| D-R11 Intersection/Quadrant 新 kind | **适用** | 新约束 kind 的约束 ID/绑定（外部面/椭圆轴点/曲线）纳入四态解析；Quadrant 自动生成须带 provenance 与稳定 ID；I1/I3 覆盖。 |
| D-R12 G1 现在 / G2-G3 能力门 | **不适用** | 身份语义不随连续性级别变化；G 能力门归 S3/S4-CONSTRAINTS。 |
| D-R13 legacy snapshot 保留+上限+压缩/GC | **不适用** | snapshot 是迁移证据，不是草图身份；保留/上限/GC 归 S4-MIGRATION。 |

**证据状态（2026-12-08）**：全局 145 行 `reviewed=5`（SK-C13/SK-C20/SK-K10/
SK-K14/SK-K15，Owner 确认、无第二人复核）、`not-collected=140`、`accepted=0`；
`acceptanceStatus` 仍 `not-started`。W0-A 70 行中 5 reviewed / 65 not-collected。
Known gaps 仍开放：K error/undo、C13 invalid/high rho、C20 expression/exact font。
未 accepted 不得标 `F`；本 AIRR 的 I9 仍以 live 证据为门。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

P1-A 的功能广度（21 草图实体/15 约束/10 尺寸行（9 类 + SK-D10）/核心实体特征/特征树/UI）不能在
legacy 局部整数 ID、面积排序 region、默认 off 的 v2 切片上继续堆叠。当前状态：

- legacy 产品写路径仍使用草图局部整数 ID；W4 已复现 **11 类静默改指**；
- `SketchDefinitionV2`、RegionRef、`PersistentRefV2`/`TopologyBinding` 已有
  实现/真栈切片（shared 无 `TopologyRefV2` 导出；原文术语已校正），但**默认
  off**，v2 行不能走 legacy 写；`SketchOutputRecord 1.0.5`/producer 属私有
  backend 类别，shared 只导出 `SketchOutput`；
- 删除实体后 Naming `sketchRegion` 记录仍 `active`（审计退役缺口）；
- Region 的 tombstone/split/merge lineage、outputRevision 存储、产品启用仍未闭环；
- 特征树/UI 仍主要消费 legacy `FeatureTreeEntry`，没有持久引用/失效态的完整投影。

**目标**：在 P1-A 把持久身份从“默认 off 的切片”推进为**产品写路径的唯一身份**：
草图实体/顶点/约束/尺寸、Region、TopologyRef（body/face/edge/vertex/workspace）均
由服务端分配持久 ID；删除即退役、永不复用；解析 `resolved/stale/ambiguous/
unsupported` 四态 fail-closed；旧文档只读 dual-read/显式迁移；0 silent retarget。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| I1 | 新写入的 sketch entity/vertex/constraint/dimension 均带服务端持久 ID；客户端不合成；v2 行不回退 legacy | E0/E1/E2 |
| I2 | RegionRef/RegionId 持久；update 复用、delete 退役；split/merge 按显式 lineage；面积翻转/孔洞/嵌套不改变目标 | E0/E1/E2/E5 |
| I3 | TopologyRef（body/face/edge/vertex/workspace）带 scope/validity；0 命中→`stale`，>1→`ambiguous`，不支持→`unsupported`；不按最近/面积/位置回退 | E0/E1/E2 |
| I4 | 删除/重编号/area flip/split/merge/镜像/冷开/undo 后，下游引用解析到同一几何或 fail-closed；**0 silent retarget** | E2/E4/E5 |
| I5 | 删除的 Naming 记录退役（不再 `active`）；split/merge tombstone/lineage 可审计；ID 永不复用 | E0/E1/E2 |
| I6 | 旧文档（局部 int/area index/裸 topology ID）只读 dual-read；唯一映射才迁移，否则 `legacy-unresolved` + 重选；未知版本失败关闭 | E0/E1/E2 |
| I7 | preflight 失败零写；引用解析失败不得把 stale/faulted 几何消费到 BOM/导出/装配/AI | E2/E5 |
| I8 | push/冷开/undo/redo 后 ID 与目标不变；v2/legacy 不双写；output 是派生 cache，design 是唯一事实 | E0/E2/E5 |
| I9 | 所有身份相关 UI 行有 Onshape live 1:1 证据（失效提示/重选/region/外部引用） | E3 |

**产品启用边界**：本 AIRR 可先实现默认 off + 隔离真栈验收；**产品默认启用**需
CCB/release owner 与配对发布，不因 AIRR 批准自动开启。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，以下 Onshape live 行为必须已采集/复核（或登记 `blocked-evidence`）：

| 主题 | 需要采集的 live 行为 |
|---|---|
| 删除/重命名/重排 | 特征/草图/region 被删除或被引用后，Onshape 如何显示失效、是否自动重绑、错误文案、恢复/undo |
| Region/面域 | 草图区域列表/选择/孔洞/嵌套/面积变化时的 UI 与下游行为 |
| 外部引用 | 外部边/面/平面失效、版本 pin、Where Used、重选/修复的交互 |
| 草图约束/尺寸 | 删除实体/约束后引用如何失效；拖拽/重解后绑定是否保持 |
| 特征树 | 回滚/抑制/重排后引用状态；Tip/Final 下的选择/编辑 |
| 失败/undo | preflight 失败/冲突/过期后的提示、零写、undo 粒度 |

> FreeCAD 的 `ElementMap`/`PropertyLinkSub` shadow/几何救援只作**实现参考**；不得用
> 其默认/错误文本/UI 替代 Onshape。`GeoId+PointPos` 不作为目标身份模型。

### 1.4 非目标

- 不在本 AIRR 新增 FeatureType、草图实体/约束/尺寸家族或全量 UI；身份接线先于功能广度。
- 不做 Assembly/mates/3D solver（ADR-MAP-12 归 AG6）；不做 Drawing/PDM/config。
- 不用 kernel FaceId/EdgeId 直接充当 sketch region/topology 应用身份（ADR-G2-07）。
- 不批量改写旧文档；不做 schema downgrade；不接入 TrueForm/内核替换。
- 不新增第二套选择/undo/事务权威；不改变单写者/租约/ACL 模型。
- 不宣称 P1-A/Phase 1/Gate/Stage 完成；不 commit/push/release。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| itwinjs-core | BIS/EC 元素与 aspect、事务、关系 | `ElementMultiAspect`、`ExternalSourceAspect`、`ElementDrivesElement`、`BriefcaseTxns` | `itwinjs-core/core/backend/src/` | 复用存储/事务/可选通知；不作命名服务语义 |
| luban-cad/packages/shared | 跨仓契约 | `LubanFeatureRpcInterface` 1.89.0；`SketchDefinitionV2`；`RegionRefV2`/`PersistentRefV2`/`TopologyBinding`；`SketchOutput`（1.0.5 record/producer 属私有 backend）；v2 validators | `packages/shared/src/rpc/`、`src/modeling/` | 复用/扩展（additive；bump 由 CCB 决定） |
| luban-cad/packages/editor | 标准工具基类/编辑生命周期 | `EditTools`、`Sketch.*` | `packages/editor/` | 不适用（不改工具生命周期） |
| luban-cad/packages/viewer | 草图/拓扑装饰、选择投影 | 装饰件、连接/选择投影 | `packages/viewer/src/viewport/decorations/` | 复用显示投影；装饰件不持有身份事实 |
| luban-cad/apps/web | v2 只读/编辑门、树/选择/对话框 | `VITE_SKETCH_V2_MODE/EDITOR`；`useSketchSystem`；`useFeatureTree` | `apps/web/src/modules/part-studio/` | 扩展：显示失效态/持久引用；不新增选择权威 |
| 私有 modeling-server | NamingService、SketchDesign/Output、CommandJournal、preflight、迁移 | `lbid_`、`sketchRegion`、1.0.5 output、`RPC_SKETCH_V2_MODE`、`SKETCH_V2_OUTPUT_MODE` | 仓外私有 | 扩展：产品接线/退役/lineage/迁移/启用 |
| 私有 webhook-agent | baseline/版本 | baseline/对象存储 | 仓外私有 | 不适用 |
| imodel-native | 内核 face/edge ID | `SolidKernel.h`、BRep ID | 仓外私有 | 不适用；kernel ID 不作应用身份 |
| imodelhub-services | changeset/version/checkpoint | 官方 changesets/NV/checkpoint | GHCR 镜像 | 复用版本语义 |
| 官方 clients/BisSchemas | BIS/EC schema、Units | `ExternalSourceAspect`、BIS Units | `itwinjs-core`/BisSchemas | 复用模式 |
| FreeCAD | 元素历史/缺失引用/唯一命中救援（实现参考） | `ElementMap`、`PropertyLinkSub` shadow、`rescueDriftedElement` | `D:\Github\FreeCAD` 研究基线 | **仅实现参考**；不引入 GeoId/ElementMap 作为最终身份 |
| DanQing | 无直接身份能力 | — | 未接入 | 不适用 |

---

## 3. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| 草图实体/顶点/约束/尺寸 ID | v2 `SketchDefinitionV2` + 服务端 Naming | 高（契约/切片） | **复用 + 产品接线** | 已有严格契约/真栈切片；不新建第二套 ID | MIT/自研 |
| Region 身份 | shared `SketchOutput` + 私有 backend 1.0.5 record + Naming `sketchRegion` + signature matcher | 中-高 | **扩展** | 已有 RegionId/签名/持久映射；补 tombstone/split/merge/outputRevision/退役 | MIT/自研 |
| TopologyRef | `PersistentRefV2`（face/edge/vertex）+ `TopologyBinding` + RPC v2 + `resolveEdgeRef/resolveFaceRef` | 中-高 | **扩展** | 补 body/workspace/validity/0/>1 fail-closed；不新增 kernel API；shared 无 `TopologyRefV2` 符号 | MIT/自研 |
| Naming 记录/lineage | BIS Element/ElementMultiAspect + `LubanCAD` schema | 高 | **复用存储，补 schema 字段** | 单一事实源在 iModel；不建第二数据库 | MIT |
| ID 分配/不复用/tombstone | NamingService（`scripts/map-harness` 语义参考） | 高 | **复用语义 + 私有实现** | 参考模型已编码 ID-first/lineage/undo；产品在私有 backend 重建并真栈验证 | MIT（工具） |
| 导入 provenance | `ExternalSourceAspect` | 中 | **复用** | 适合 import 版本/校验和；不承担 split/merge | MIT |
| 依赖/通知 | `ElementDrivesElement` / EDE 适配 | 中 | **复用为可选通知** | EDE 仅存储/通知（D-02 A）；执行权威仍是 ordered evaluator | MIT |
| 迁移/dual-read | ADR-MAP-15/21；B0 schema；X-30 recreate-only | 中 | **扩展** | 旧局部 int/area index 只读；唯一映射才迁移；未知版本 fail-closed | MIT/自研 |
| UI 失效态显示 | 现有 v2 readout/selection/tree | 中 | **扩展** | 显示 `stale/ambiguous/unsupported` 与重选；不新增选择权威 | MIT |
| 参考实现 | FreeCAD ElementMap/PropertyLinkSub | 中（参考） | **仅参考** | 借“缺失显式化/唯一命中救援/元素历史”工程模式；不取其 GeoId/UI/默认 | LGPL/OCCT（需法务确认，不复制代码） |

**身份语义要点（沿用 ADR-MAP-03/AIRR-AG1-NAMING，不重开）**

- ID 不透明、文档作用域、永不复用；删除即 tombstone；split 新 ID + `splitOf`；
  merge 保留目标 ID + `mergedFrom`；copy/fork/import 重生成 + 映射；undo 恢复原 ID。
- RegionRef/TopologyRef 带 `RefScope{document/workspace/version/config}`；禁止 head
  fallback；同文档继承写成显式规则。
- 解析四态 `resolved/stale/ambiguous/unsupported`；`stale(missing|deleted|revision)`；
  face/edge/vertex 的 0/1/>1 必须显式；顶点要么稳定要么 `unsupported`。
- 签名只做 matcher，不是身份；kernel FaceId 不是 region/topology 身份。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | 复用 1.89.0 v2 DTO/validator；如需 additive 字段则 bump + freeze | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | v2 read/edit 消费持久 ID；失效态/重选；不新增选择权威 | 无 | 无 | 单测 + 真栈 | 同批 |
| viewer | 装饰件显示失效/选择；不持有身份 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动；不写私有 native 证据到公共仓 | 无 | 无 | 私有回归 | 不涉及 |
| modeling-server | NamingService 生命周期/Region lineage/preflight/迁移/产品接线 | 可能新增 aspect/字段 + 迁移 | 无 native | StandaloneDb + 契约 + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web 同批；契约冻结/接口矩阵/能力账本同 PR 更新；
  未配对不得单独更新冻结清单。
- **兼容**：旧后端忽略新增可选字段；旧文档 dual-read；新写入要求新后端；
  未知高版本 fail-closed；legacy v1 草图只读，不回写。
- **发布**：本 AIRR 不发布；产品默认启用需 CCB/release owner。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params`；SketchDefinitionV2 是设计事实；solved
  coordinates/Region/Output 是派生；`SketchOutputRecord` 是可丢弃 cache；design 是
  唯一权威。
- **schema/迁移**：若新增 Naming 字段/aspect/lineage，schema 版本化；
  old fixture（简单草图/孔洞 region/cross-sketch ref/pattern body/旧 1.0.4/1.0.5）
  只读/迁移/回滚三态；未知版本拒绝；不批量改写旧文档。
- **事务边界**：ID 分配/退役/lineage 与设计写在同一次 v2 EditTxn；output 在生产
  producer 的第二内部事务（设计失败不回滚设计，output 失败不回滚设计）；preflight
  先于写事务，失败零写；读路径不分配/不写。
- **Undo/redo**：undo 恢复原 ID/目标；删除 tombstone 与 undo 复活必须区分；copy/
  fork/import 新 ID；迁移/重建不进用户 undo；native undo 与 OpLog 的边界登记
  （X-05/X-15 仍 open）。
- **租约/权限/审计**：沿用写租约/ACL/限流；真实用户归因进入 changeset/OpLog/
  audit；拒绝/remap/迁移报告可审计；日志不含私有路径/密钥/native 证据。
- **P0 例外**：不申请新例外；触碰既有 X-05/X-11/X-15 时按既有登记处理；若 lazy
  migration 需要写旧文档，需 Owner 批准迁移方案或登记时限例外。

---

## 6. 性能与渲染

- 解析 O(refs)；签名按 `sketchRevision` 缓存；常规读路径不扫描全文档；冷开只加载
  命名记录/索引。
- 规模：1k 实体/5k 约束、冷开、undo、copy/fork；阈值/机器/fixture/seed 需 Owner
  按 AT-12 书面批准，本 AIRR 不写具体数字。
- 渲染：身份服务不进入渲染管线；viewer 仅显示投影/失效态；无视觉基线变更。

---

## 7. 测试证据

- **单元**：ID 分配/不复用/tombstone；lineage split/merge；copy/fork/import remap；
  restore 两态；undo 高水位；resolver 四态；cardinality 0/1/>1；RefScope 继承/
  禁止 head fallback；signature 碰撞/歧义 fail-closed。
- **StandaloneDb/契约**：sketch v2 create/update/delete；Region output 1.0.5；
  Naming 退役；old fixture dual-read/migration/rollback；output 派生 cache 重建。
- **真栈 e2e**：v2 read/edit/output（flags on，隔离栈）；stale/hash/cross-scope
  零写；push+整开重读；undo/redo；冷开（MS 进程重启）。
- **Onshape live 1:1**：删除/重命名/重排/抑制/回滚后的引用失效/重选；Region/
  外部引用/草图约束的 UI 行为；作为 E3 证据，FreeCAD 不计入。
- **失败注入**：preflight 失败零写；Naming ledger 缺失；重复 ID；stale pin；
  output 失败设计保留；未知版本拒绝。
- **known-red/残余**：X-34 high-water 续号；删除 Naming 仍 active（本 AIRR 目标关闭）；
  Hub fresh-DB bootstrap 绕行；MS 重启冷开未覆盖（本 AIRR 目标覆盖）。

---

## 8. 回滚与发布

- **回滚方式**：v2/identity flags 恢复 off；legacy v1 只读路径不变；不删旧数据。
- **数据迁移回滚**：迁移前 backup/manifest；output 可丢弃；Naming 记录保留；
  不允许 schema downgrade；失败 fail-closed。
- **产物/provenance**：backend 产物 commit/digest 可查；shared freeze/bundle 同批；
  私有 native 证据不入公共仓。
- **兼容窗口**：旧文档只读；新写入要求新后端；配对发布；unpaired 不得启用。
- **发布门**：本 AIRR 不发布；产品启用需 CCB/release owner + 真栈 + Legal（如涉及）。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-A 首批 reviewed=5 / not-collected=140 / accepted=0**（见 §0 与 §1.3；未 accepted 前不得标 `F`）
- P0 例外：**无新增**；X-05/X-11/X-15 仍按既有登记
- ADR：**需要**（实现级/schema；ADR-MAP-03 + AIRR-AG1-NAMING 语义已批准）
- Owner 签字：**Approved (conditional)**（Owner 2026-12-08，条件 C1–C6；见 `AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 结论：**Approved (conditional) / Pending conditions**（条件 C1–C6；不是实现授权；见决定记录）

### 9.1 开放问题

1. Region tombstone/split/merge lineage 的持久 schema 与迁移方式（ADR/schema 附录）。
2. Naming 删除退役与 undo 复活的语义边界（是否保留历史记录、审计字段）。
3. TopologyRef 对 vertex 的稳定策略：持久 vertex 或显式 `unsupported`。
4. 产品默认启用时点与 CCB/配对发布门（本 AIRR 不自动开启）。
5. Onshape live 证据不可采集时的 `blocked-evidence` 替代与 Owner 裁决。

---

## 10. 不宣称

- 不宣称本 AIRR 已无条件批准/已实现/已产品启用；Owner 2026-12-08 仅为条件批准（C1–C6）。
- 不宣称 0 silent retarget 已达成；W4 11 类仍需逐项证据。
- 不宣称 Phase 1/Onshape 全量已完成；FreeCAD 仅实现参考。
- 不改变 G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。
