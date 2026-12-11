# AIRR — P1-A F-2 基础造体特征族（Extrude/Revolve/Sweep/Loft/Thicken/Enclose）

- 标题：P1-A 基础造体特征族（6 工具、创建类型/结果操作/端条件/第二方向/薄壁/
  merge scope/target bodies、几何/失败/树/端口）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：P1-A / F-2；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`F-2-01` Extrude、`F-2-02` Revolve、`F-2-03` Sweep、`F-2-04`
  Loft、`F-2-05` Thicken、`F-2-06` Enclose；以及 `F-13-01` 选项/端条件、
  `F-14-01` outputs/ports（`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改（除非内核能力需 native 暴露）
- 是否需要 ADR：**是（新 FeatureType/参数/内核能力/许可）**。ADR-MAP-01/07/08/10
  （Feature/Op、registry、history/ports、kernel capability）、ADR-MAP-19（GS）、
  ADR-MAP-20（manifest）已冻结方向；本 AIRR 只评审 **F-2 实现就绪性**。新增
  Thicken/Enclose FeatureType、参数/端口、内核能力或许可例外必须另有 ADR。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的 6 工具验收必须包含 Onshape live（W0-B
> F-2-01..06）与几何 oracle；FreeCAD Pad/Pocket/Revolve/Loft/Pipe/Thickness 只作
> 实现参考（其无 Enclose、Thickness≠Thicken）。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项（ACIS/TrueForm/Thicken/Enclose/曲面等）保持 blocked，除非独立 Legal/ADR。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

F-2 是 Part Studio 造体核心；当前产品面：

- Extrude/Revolve/Loft/Sweep 有 FeatureType/UI/evaluator，但全部 `partial`；
  端条件/第二方向/薄壁/曲面/merge scope/target bodies 未按 Onshape 全矩阵；
- Thicken 无 FeatureType；public core/editor/web 以 `blocked-license` fail-closed；
  native 运行时握手已实现（X-07 退出项）但真栈/发布未关；
- Enclose 无 FeatureType/实现/内核暴露；
- 21 FeatureType 中 4 个 F-2 类型；无 ports/多输出；能力账本全 partial；
- FreeCAD 有 Pad/Pocket/Revolve/Groove/Loft/Pipe/Thickness，可作为算法参考，
  但其无 Enclose、Thickness 不等于 Onshape Thicken；不可作规范。

**目标**：把 F-2 六工具推进为 P1-A 可验收能力：

1. **Extrude**：创建类型（Solid/Surface/Thin）× 结果操作（New/Add/Remove/
   Intersect）× 六端条件（Blind/UpToNext/UpToFace/UpToPart/UpToVertex/ThroughAll）
   × 第二方向/对称/拔模/薄壁/merge scope/target bodies/regions 全矩阵；
2. **Revolve**：轴/角度/端条件/两侧/对称/薄壁/曲面/merge scope；
3. **Sweep**：profile/path、四类 profile control、twist/scale、guide、薄壁/曲面；
4. **Loft**：多截面/顺序/连接、guides/path、start/end condition、thin/surface、
   closed/ruled；
5. **Thicken**：曲面/面、厚度/方向/两侧/结果；许可 blocked 时 fail-closed，
   不得假成功；
6. **Enclose**：封闭面组、结果；内核能力/许可 ADR 后才实现；
7. **1:1**：UI 字段/默认/禁用/端条件/预览/失败/树/body/ports；
8. **证据**：W0-B live、真栈、几何 oracle、失败/undo/冷开、200/1000。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| B1 | Extrude 全矩阵：3 创建类型 × 4 结果操作 × 6 端条件 × 第二方向/对称/拔模/薄壁/merge scope/target bodies/regions；UI/几何 1:1 | E0/E1/E2/E3/E4/E5 |
| B2 | Revolve：轴/角度/端条件/两侧/对称/薄壁/曲面/merge scope；1:1 | E0/E1/E2/E3/E4/E5 |
| B3 | Sweep：profile/path、四类 profile control、twist/scale、guide、薄壁/曲面；1:1 | E0/E1/E2/E3/E4/E5 |
| B4 | Loft：多截面/顺序/连接、guides/path、start/end、thin/surface、closed/ruled；1:1 | E0/E1/E2/E3/E4/E5 |
| B5 | Thicken：曲面/面、厚度/方向/两侧/结果；许可 blocked 时 fail-closed、无假成功 | E0/E1/E2/E3/E4/E5 |
| B6 | Enclose：封闭面组、结果；内核/许可 ADR 通过后 1:1；否则显式 gated/blocked | E0/E1/E2/E3/E4/E5 |
| B7 | 端口/多输出：F-2 输出 `main`（body:one）与所需多输出（New/keep tools）按 S2-02；单生产者 | E0/E1/E2 |
| B8 | 失败/零写/undo/redo/push/冷开：每工具至少 1 失败/回退/重开 | E0/E2/E5 |
| B9 | 几何 oracle：逐 body volume/centroid/bbox/实体数；草图 region/DOF 一致 | E4 |
| B10 | 200/1000 特征/大草图 preview/commit/rebuild 性能；不阻塞事件循环 | E6（数值待批） |

**F-2 边界**：本 AIRR 覆盖 6 工具的参数/几何/UI/失败/树/基本端口；**多输出/多 body
完整端口化**按 S2-02/S2-07；**曲面/曲线独立工具**归 F-10；**Pattern/Mirror/Boolean/
Split/Transform**归 F-5；**Hole/Rib/Shell/Thread**归 F-4。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-B `F-2-01..06` 必须 `accepted` 或 `blocked-evidence`：

| 工具 | 需要采集的 live 行为 |
|---|---|
| Extrude | 创建类型/结果操作/6 端条件/第二方向/对称/拔模/薄壁/merge scope/target bodies/regions；UpToPart/UpToVertex 选择；失败 |
| Revolve | 轴选择/方向/角度/端条件/两侧/对称/薄壁/曲面/merge scope；失败 |
| Sweep | profile/path 选择、profile control、twist/scale、guide、端条件、薄壁/曲面；失败 |
| Loft | 截面顺序/连接、guides/path、start/end、closed/ruled、thin/surface；失败 |
| Thicken | 曲面/面选择、厚度/方向/两侧/结果；许可/失败；与 FreeCAD Thickness 差异 |
| Enclose | 封闭面组/结果；内核能力/失败 |

> FreeCAD Pad/Pocket/Revolve/Groove/Loft/Pipe/Thickness 的 OCCT 算法/失败模式只作
> **实现参考**；其单侧 split、无 Enclose、Thickness≠Thicken、单输出/Tip 语义不作
> 规范。Onshape 的字段/默认/端条件/端口/失败以 live 为准。

### 1.4 非目标

- 不实现 F-3/F-4/F-5/F-7/F-8/F-10，也不实现 1C 曲面/钣金/MBD/配置。
- 不把 Thicken/Enclose 在许可/内核未批准前实现或 gated→full；不得假成功。
- 不实现完整多输出/ports（S2-02/S2-07）；只按接口消费。
- 不批量改写旧参数；不做 schema downgrade；不宣称 P1-A/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | F-2 参数/契约 | `ExtrudeParams/RevolveParams/SweepParams/LoftParams`；无 Thicken/Enclose FeatureType | `packages/shared/src/rpc/LubanFeatureRpcInterface.ts` | 复用/扩展（新类型需 S5/ADR） |
| luban-cad/packages/shared | GSP-P0/ports | 21-feature SPI（extrude/revolve/loft/sweep 字段/outputs/inputs）；无 thicken/enclose | `packages/shared/src/modeling/gs-feature-spi.ts` | 复用契约；新类型另立 |
| 私有 modeling-server | F-2 evaluator | FeatureExtrude/Revolved/Loft/Pipe；Thicken blocked；Enclose 无 | 仓外私有 | 扩展/新实现 |
| 私有 modeling-server | 内核/SolidKernel | ACIS Modeler+Polyhedra；PSBRep 握手；Thicken license blocked | 仓外私有 | 复用；Enclose 能力待 ADR |
| luban-cad/apps/web | F-2 UI | Extrude/Revolve/Loft/Sweep 通用对话框；大量 disabled 选项；Thicken gated；Enclose 无 | `apps/web/src/modules/part-studio/dialogs/` | 扩展：全矩阵/1:1 |
| luban-cad/packages/viewer | 显示/选择 | 预览/body/选择 | `packages/viewer/` | 复用 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用 |
| itwinjs-core | BIS/事务 | `BriefcaseTxns`、`ElementDrivesElement` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用（除非 Enclose 能力） |
| EDE | 存储/通知 | EDE | `itwinjs-core` | 仅存储/通知（D-02 A） |
| FreeCAD PartDesign | 算法参考 | Pad/Pocket、Revolve/Groove、Loft、Pipe、Thickness | `D:\Github\FreeCAD` | **仅实现参考** |
| Onshape live | 1:1 规范 | W0-B F-2-01..06 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| Extrude | 现有 FeatureType/evaluator/UI | 中 | **扩展全矩阵** | 有基础拉伸；补端条件/第二方向/薄壁/merge/target/ports | MIT/自研 |
| Revolve | 现有 | 中 | **扩展全矩阵** | 补轴/端条件/两侧/薄壁/曲面/merge | MIT/自研 |
| Sweep | 现有 | 中 | **扩展** | 补 profile control/twist/scale/guide/端条件 | MIT/自研 |
| Loft | 现有 | 中 | **扩展** | 补 guides/path/connection/start-end/closed/ruled/thin | MIT/自研 |
| Thicken | 无/blocked-license | 低 | **许可/ADR 后再定** | 当前 fail-closed；不得假成功 | ACIS/许可 |
| Enclose | 无 | 无 | **内核/许可 ADR 后新建** | 需要封闭面组能力；FreeCAD 无 | ACIS/许可 |
| 端口/多输出 | S2-02/S2-07 | 中 | **消费 S2** | 不重复 ports 架构 | 自研 |
| 参数/表单 | S5 manifest/FeatureDialog | 中 | **消费 S5/S7** | manifest-driven 字段/默认/禁用 | MIT/自研 |
| 参考实现 | FreeCAD PartDesign | 中-高（算法） | **仅参考** | 借算法/失败模式；不借无 Enclose/单输出/OCCT 特有 | LGPL/需 Legal（不复制） |
| EDE | 存储/通知 | 中 | **仅存储/通知** | D-02 A | MIT |

### 3.2 模式矩阵（Onshape 1:1 采集/实现清单）

| 工具 | 创建类型 | 结果操作 | 端条件/范围 | 其他 |
|---|---|---|---|---|
| Extrude | Solid/Surface/Thin | New/Add/Remove/Intersect | Blind/UpToNext/UpToFace/UpToPart/UpToVertex/ThroughAll | 第二方向、对称、拔模、薄壁、merge scope、target bodies、regions、start offset |
| Revolve | Solid/Surface/Thin | New/Add/Remove/Intersect | Angle/end conditions（按 live） | 轴/方向、两侧、对称、薄壁、merge scope |
| Sweep | Solid/Surface/Thin | New/Add/Remove/Intersect | path/guide（按 live） | profile control（四类）、twist/scale、端条件、merge scope |
| Loft | Solid/Surface/Thin | New/Add/Remove/Intersect | sections/guides/path（按 live） | 顺序/连接、start/end condition、closed/ruled、merge scope |
| Thicken | Surface→Solid | New/Add/Remove/Intersect | faces/曲面 | 厚度/方向/两侧；许可 blocked |
| Enclose | Surface→Solid | New/Add/Remove/Intersect | 封闭面组 | 内核/许可 ADR |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| F2-01 | Extrude 全矩阵（参数/UI/几何/失败/端口） | S1/S2/S4/S5/S7 | B1；W0-B accepted；真栈/oracle |
| F2-02 | Revolve 全矩阵 | 同上 | B2 |
| F2-03 | Sweep 全矩阵 | 同上 | B3 |
| F2-04 | Loft 全矩阵 | 同上 | B4 |
| F2-05 | Thicken：许可/内核 ADR；blocked fail-closed；如批准再实现 | Legal/ADR | B5；无假成功 |
| F2-06 | Enclose：内核/许可 ADR；如批准再实现 | Legal/ADR | B6；gated/blocked |
| F2-07 | 端口/多输出：main + New/keep tools；S2-02 接口 | S2-02 | B7 |
| F2-08 | 失败/undo/冷开/性能 | S2/S8 | B8/B10 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | F-2 参数/端口；Thicken/Enclose 新类型（若批准）；`interfaceVersion` bump（CCB） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | Extrude/Revolve/Sweep/Loft UI 全矩阵；Thicken/Enclose gated/blocked | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 预览/body/选择 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | Enclose/Thicken 内核能力（若需暴露） | 无 | 可能 native API | 私有 ctest/回归 | 另立 ADR |
| modeling-server | F-2 evaluator/参数/端口/writeback | feature params v2；schema ADR | 无 native（除内核） | StandaloneDb + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：旧 Extrude/Revolve/Loft/Sweep 参数兼容；旧文档；Thicken/Enclose gated/
  blocked；不批量改写。
- **发布**：本 AIRR 不发布；启用需 CCB/release owner + W0-B/真栈/oracle/Legal。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params`；F-2 params 是设计事实；几何是派生；
  body/port 是身份/投影；草图 region 由 S4/S1 提供。
- **schema/迁移**：F-2 params v1/v2；Thicken/Enclose 新类型（若批准）需 manifest/
  schema/ADR；旧 fixture；unknown 拒绝；不批量改写。
- **事务边界**：FeatureOp 写路径；失败零变更；preview 零写；undo/组按 S2-06；
  多输出 body 同一事务。
- **许可/安全**：Thicken blocked-license；Enclose 内核/许可待 ADR；不得假成功/
  静默 fallback；日志不含私有路径/native 证据。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- F-2 preview/commit/rebuild、大草图/200/1000；p50/p95/内存/取消；数值待 Owner。
- 预览：灰/透明/橙色、Show final/previous（S7）；iTwin 显示；无视觉基线变更前
  先采 Onshape live。
- 多输出/多 body：缓存按 port；不阻塞事件循环。

---

## 7. 测试证据

- **单元/契约**：F-2 params/端条件/第二方向/薄壁/merge/target/ports；旧参数兼容；
  Thicken/Enclose gated/blocked。
- **StandaloneDb**：6 工具模式矩阵；失败零写；undo/redo；冷开；旧 fixture；多 body/
  端口（S2-02）。
- **真栈 e2e**：每工具每模式至少一条；W0-B 证据绑定；push/冷开；worker/native；
  几何 oracle。
- **Onshape live 1:1**：F-2-01..06 字段/默认/禁用/端条件/预览/失败/树/body；E3。
- **几何 oracle**：volume/centroid/bbox/实体数；容差按 STATUS-DEFINITIONS。
- **失败注入**：非法端条件/目标/merge/薄壁/许可/内核失败；零写/fail-closed。
- **known-red/残余**：F-2 全 partial；Thicken blocked；Enclose 缺失；无 ports/
  多输出；大模型/性能未测。

---

## 8. 回滚与发布

- **回滚方式**：F-2 flags/旧参数路径；Thicken/Enclose gated/blocked；不删数据。
- **数据迁移回滚**：backup/manifest；旧参数只读；不批量改写；无 schema downgrade。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest；私有
  native 证据不入公共仓。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；启用需 CCB/release owner + W0-B/真栈/oracle/Legal。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-B F-2-01..06 待采集/复核**（未 accepted 前不得标 `F`）
- P0 例外：**无新增**
- ADR：**需要**（Thicken/Enclose 新类型/内核/许可；F-2 参数/端口）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. Thicken 许可：ACIS Modeler+Polyhedra 是否覆盖；on-prem/客户端红线；ADR/Legal。
2. Enclose 内核能力/许可；是否新增 FeatureType/GS SPI。
3. Extrude UpToPart/UpToVertex、第二方向、薄壁/曲面全矩阵的 Onshape 细节。
4. Revolve 端条件/两侧/轴选择的 live 矩阵。
5. Sweep profile control 四类/twist/scale/guide 的 live 语义。
6. Loft 顺序/连接/guides/path/start-end/closed/ruled 的 live 语义。
7. 多输出/ports 与 S2-02 的接口；New/keep tools。
8. 200/1000 性能/大草图；W0-B 证据不可采集时的 blocked-evidence。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称 F-2 六工具/全矩阵完成；Thicken blocked、Enclose 未实现。
- 不宣称 FreeCAD Pad/Pocket/Revolve/Loft/Pipe/Thickness 是 Onshape 规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
