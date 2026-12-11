# AIRR — P1-A 草图域全家族（21 实体 / 15 约束 / 10 尺寸行（9 类 + SK-D10） / 编辑与诊断）

- 标题：P1-A 草图域全家族实现就绪（实体、约束、尺寸、编辑、诊断、外部引用、输出）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Approved (conditional) / Pending conditions；Owner 2026-12-08（条件 C1–C6）**；决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 关联需求：P1-A / S4；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`SK-C01..C21`、`SK-K01..K18`、`SK-D01..D10`、`SK-E01..E10`、
  `SK-G01..G11`（`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（新增实体/约束/尺寸/外部引用/schema/RPC）**。ADR-MAP-05
  （草图域/求解器中立，Owner 2026-12-05 批准）、ADR-MAP-15（草图实现/迁移，
  Owner 2026-12-06 批准）、ADR-MAP-21/22（v2 持久化/输出）已冻结草图语义方向；
  本 AIRR 只评审 **P1-A 全家族实现就绪性**。新增实体/约束/尺寸 kind 或
  SketchDefinitionV2 schema 字段需实现级 ADR/schema 附录。

> 状态：**Approved (conditional)；条件 C1–C6 未满足前不是实现授权、不是证据、不是 Gate/Stage/release 变化。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的草图实体/约束/尺寸/诊断/UI 验收必须包含
> Onshape live 证据；FreeCAD 的 GeoId/ElementMap/同步求解/Qt UI 不作规范。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

---

## 0. Batch 1 决策回填（2026-12-08）

> 依据 `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md` 回填 D-R1/D-R2/D-R3/D-R4/
> D-R11/D-R12/D-R13。**本 AIRR 已条件批准（Approved (conditional) / Pending
> conditions，Owner 2026-12-08，条件 C1–C6）；回填不是实现授权、不是证据，也不
> 改变 Gate。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。 S4 是伞形 AIRR，回填只改验收/边界，具体实现
> 由 8 个子 AIRR 承担。

| 决策 | 适用性 | 对范围/工作包/验收/失败码的回填 |
|---|---|---|
| D-R1 Conic 新 kind + Slot relation | **适用** | D1 的“21 实体”包含 Conic 新 kind；Slot 不计作 primitive 实体，按参数化 relation 归 D4/编辑关系；S4-01/S4-04 与 `ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08.md`（Draft）对齐。Conic 非法 rho/退化 fail-closed。 |
| D-R2 Text in-scope + glyph/font provider | **适用** | D1 包含 Text（C20）+ 平台 glyph/font provider；provider ADR/字体许可为前置；provider 缺失按 `sketch/text-glyph-missing`/`sketch/text-glyph-invalid` fail-closed，不以“无引擎”作为 gated 理由。S4-01/S4-05 更新。 |
| D-R3 relation-owned + 稳定实例 ID + skip | **适用** | D4 明确阵列/镜像/变换为 relation-owned + 稳定实例 ID + skip，禁止独立副本；S4-04 退出证据增加关系重建/删实例/下游引用稳定。 |
| D-R4 auto-driven + 提示/回执 | **适用** | D3 要求新建尺寸过定义自动 driven 且带提示/回执；既有尺寸不静默翻转，driven→driving 显式且可能红；S4-03 更新；边界仍待 `SK-D10` live。 |
| D-R11 Intersection/Quadrant 新 kind | **适用** | D2 的约束家族包含两种新 kind；S4-02 更新；开放/闭合语义与 Quadrant 自动生成 provenance 由实现级 ADR 定案。 |
| D-R12 G1 现在 / G2-G3 能力门 | **适用** | D2 中 G1 现在交付；G2/G3 仅在 S3 能力/spike/conformance 通过后启用，未通过保持 gated，不假实现；S4-02 退出证据以能力门为准。 |
| D-R13 legacy snapshot 保留+上限+压缩/GC | **适用（迁移边界）** | D8/S4-08 的迁移验收纳入 legacy snapshot 保留 + Owner 上限 + 压缩/GC；GC 后保留 hash/migrationId/sourceParamsHash 证明，不做 schema downgrade；上限数值待定。 |

**证据状态（2026-12-08）**：W0-A 70 行中 `reviewed=5`（SK-C13/SK-C20/SK-K10/
SK-K14/SK-K15，Owner 确认、无第二人复核）、`not-collected=65`；全局 145 行为
`reviewed=5 / not-collected=140 / accepted=0`，`acceptanceStatus` 仍 `not-started`。
Known gaps 仍开放：K error/undo、C13 invalid/high rho、C20 expression/exact font。
D10 要求 70 行 `accepted`，当前远未达到，不得标 `F`。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

P1-A 的草图/约束/尺寸是全部特征的上游；当前产品面与 Onshape 存在系统性差距：

- 求解实体仅 5 类（point/line/circle/arc/spline）；v2 契约 13 类，首切片 5 类；
- UI 约 16 个创建/绘制入口；椭圆/椭圆弧/conic/文本/控制点/交点/插入图像 gated；
- 15 个手动约束中 12 个可用；normal/curvature/flow 缺失；自动推断仅 1.0mm
  端点焊接；accept-as-driven 未实现；
- 9 类尺寸中约 5 类可用；弧长/样条点间距/草图到平面/中心线/显式 H/V/min-distance
  缺失；驱动/从动、单位/公差/负值规则不完整；
- 10 个编辑工具都有入口，但阵列/变换是独立几何副本，不是参数化关系；
- 诊断无 Constraint manager/Profile inspector/DOF 面板；冲突/冗余只有 status；
- v2 `SketchDefinitionV2`/`SolverNeutralSketchIR`/`SketchOutputRecord 1.0.5` 已有
  实现/真栈切片，但默认 off；旧 v1 仍只读兼容。

**目标**：把草图域全家族推进为 P1-A 可验收能力：

1. **21 创建实体**：全部 Onshape 工具/实体类型（含 ellipse/elliptical arc/conic/
   text/spline control point/intersection/image 等）；
2. **15 手动约束 + 自动推断/交点**：全部可用，DOF/冲突/冗余/accept-as-driven
   与 Onshape 1:1；
3. **10 尺寸行（9 类 + SK-D10）族**：驱动/从动、单位/公差/负值/表达式/放置；
4. **10 编辑工具**：含参数化阵列/镜像/变换关系（不是独立副本）；
5. **诊断/生命周期**：Constraint manager/Profile inspector/DOF/拖拽/推断/会话 undo；
6. **外部引用/投影**：同文档边/面/平面；linked/version 后续；
7. **输出/Region**：1.0.5、持久 RegionId、profile 提取、下游消费门；
8. **v2 持久化/迁移**：SketchDefinitionV2 为事实；v1 只读；旧 fixture；
9. **UI 1:1**：工具/对话框/字段/默认/禁用/菜单/选择/预览/诊断；
10. **证据**：W0-A checklist、per-family live、真栈、几何 oracle、性能。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| D1 | 21 创建实体全部可创建/编辑/删除/求解/输出 region/持久化/undo/冷开；Onshape 1:1 | E0/E1/E2/E3/E4/E5 |
| D2 | 15 手动约束 + 自动推断 + 交点全部可用；DOF/冲突/冗余/部分冗余/accept-as-driven 1:1 | E0/E1/E2/E3/E5 |
| D3 | 10 尺寸行（9 类 + SK-D10）族可用；驱动/从动、单位、公差、负值、表达式、放置与 Onshape 1:1 | E0/E1/E2/E3/E5 |
| D4 | 10 编辑工具可用；阵列/镜像/变换是参数化关系（可编辑/可重算），不是独立副本 | E0/E1/E2/E3/E5 |
| D5 | Constraint manager/Profile inspector/DOF 面板/拖拽/推断/会话 undo 与 Onshape 1:1 | E2/E3/E5 |
| D6 | 外部引用/投影：同文档边/面/平面；缺失/方向翻转/更新 fail-closed；linked/version 显式后续 | E0/E1/E2/E3/E5 |
| D7 | SketchOutputRecord 1.0.5 + 持久 RegionId + profile 提取；下游消费门；output 是派生 cache | E0/E1/E2/E4/E5 |
| D8 | v2 SketchDefinitionV2 全家族持久化；legacy v1 只读；旧 fixture/迁移/回滚 | E0/E1/E2 |
| D9 | 1k 实体/5k 约束、创建/编辑/求解/诊断 p50/p95；不阻塞事件循环 | E6（数值待批） |
| D10 | W0-A 70 行 `accepted`；每家族有 live/真栈/几何 oracle 证据 | E3/E4 |

**S4 边界**：本 AIRR 覆盖草图域全家族（实体/约束/尺寸/编辑/诊断/外部引用/输出）；
S1 身份、S3 求解器 worker 的契约/实现由各自 AIRR 负责，本 AIRR 消费它们。
S4 是程序级 AIRR；每个缺失家族仍需独立实现 AIRR（见 §3.2 子 AIRR）。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-A checklist 的 70 行必须有 `accepted` 证据或 `blocked-evidence`：

- 21 创建实体：工具激活/选择序列/默认/预览/约束推断/DOF/退化/编辑/失败；
- 10 编辑工具：选择/边界/预览/结果/undo；阵列/变换的参数化关系；
- 15 约束 + 自动推断 + 交点：可选实体/选择顺序/glyph/驱动/从动/冲突/修复；
- 10 尺寸行（9 类 + SK-D10）：拾取/值/单位/负值/表达式/放置/公差/过定义转从动；
- 诊断：DOF 颜色/Constraint manager/Profile inspector/冲突/冗余/accept-as-driven；
- 外部引用：边/面/平面、版本 pin、缺失/重选/方向翻转；
- 输出/Region：区域列表/孔洞/嵌套/下游消费。

> FreeCAD Sketcher/planegcs 的几何/约束/尺寸语义、内部对齐、QR 诊断可作**实现
> 参考**；其 GeoId+PointPos、每次 execute 重投影、同步全量求解、Qt UI 不作规范。
> Onshape 的工具/默认/字段/选择/诊断/失败文案以 live 为准。

### 1.4 非目标

- 不实现非草图特征/曲面/钣金/MBD/装配/工程图。
- 不实现 linked document/version/config 草图引用（显式后续，D6 仅同文档）。
- 不实现 3D 草图/3D 约束（Onshape 2D 草图范围）。
- 不把 v1 legacy 草图作为新事实源；v1 只读兼容。
- 不宣称 P1-A/Phase 1/Gate/Stage 完成；不 commit/push/release。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | 草图域契约 | `SketchDefinitionV2` 13 实体/16 约束/10 尺寸；`SolverNeutralSketchIR`；`SketchSolveResult`；`SketchOutput`；externalRefs；v2 validators | `packages/shared/src/modeling/sketch-ir.ts`、`rpc/` | 复用/扩展（新增 kind 需 ADR） |
| 私有 modeling-server | 求解/持久化/输出/外部引用 | v2 handler、solver worker、SketchDesign、Output producer 1.0.5、external projection | 仓外私有 | 扩展：全家族求解映射/region/诊断 |
| 私有 modeling-server | Sketch v1 兼容 | legacy `getSketch/updateSketch/insertSketch`、v1 params | 仓外私有 | 只读兼容；逐步退出 |
| luban-cad/apps/web | 草图工具/UI | `Sketch.*` 工具 16 入口、12 约束、统一尺寸、编辑工具、诊断片段 | `apps/web/src/modules/part-studio/tools/sketch/`、`dialogs/` | 扩展：全家族/诊断/1:1 |
| luban-cad/packages/viewer | 草图/尺寸/拓扑显示 | 装饰件/选择投影 | `packages/viewer/` | 复用；不持有草图事实 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools`、标准 IPC | `packages/editor/` | 复用；本 AIRR 不改基座 |
| itwinjs-core | BIS/事务 | `BriefcaseTxns`、`ElementDrivesElement` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用（2D 草图） |
| FreeCAD Sketcher/planegcs | 几何/约束/尺寸/诊断参考 | 21 类约束、内部对齐、QR/删除-重解、Task 三面板、auto constraints | `D:\Github\FreeCAD` | **仅实现参考**；LGPL/需 Legal（不复制） |
| Onshape live | 1:1 规范 | live/DOM/截图/行为 trace/几何 oracle | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| v2 草图设计/IR/结果 | `SketchDefinitionV2`/`SolverNeutralSketchIR`/`SketchSolveResult` | 高（契约/切片） | **复用 + 扩展** | 已有严格 parser/真栈切片；新增 kind 需 ADR | MIT/自研 |
| 实体/约束/尺寸家族 | v2 13/16/10 + UI 16/12/5 | 中 | **扩展** | 缺 ellipse/elliptical arc/conic/text/control point/尺寸族/normal/curvature/flow | MIT/自研 |
| 求解 | S3 solver worker | 中-高 | **消费 S3** | 本 AIRR 不重复求解架构；S3 负责 conformance/诊断/交互 | 自研 |
| 身份 | S1 持久 ID/RegionRef/TopologyRef | 高（契约/切片） | **消费 S1** | 草图全家族必须用持久 ID；不回到局部 int | MIT/自研 |
| 外部引用 | `externalRefs[]` + 14 fail-closed 码 | 中-高 | **复用/扩展** | 同文档边/面/平面；linked/version 后续 | 自研 |
| Region/Output | `SketchOutputRecord 1.0.5` + Naming `sketchRegion` | 高（切片） | **复用/扩展** | 持久 RegionId/签名；补全实体支持/下游消费 | 自研 |
| 编辑工具 | 现有 `Sketch.Trim/Extend/...` | 高（工具面） | **扩展** | 参数化阵列/镜像/变换；实体边界 | MIT |
| 诊断 UI | 现有状态/颜色；FreeCAD Task 三面板参考 | 低-中 | **新实现** | Constraint manager/Profile inspector/DOF/接受为从动 | 自研/参考 |
| 自动推断 | 现有 1.0mm 端点焊接；FreeCAD auto constraints | 低-中 | **新实现** | Onshape 触发条件/吸附/provenance | 自研/参考 |
| 外部几何投影 | 现有 `SketchUseOverlay`/projection | 中 | **扩展** | 边/面/平面；缺失/翻转/更新 | MIT |
| 参考实现 | FreeCAD Sketcher | 中-高（语义） | **仅参考** | 借几何/约束/尺寸/诊断；不借 GeoId/UI/同步 | LGPL/需 Legal（不复制） |

### 3.2 子 AIRR（每个缺失家族独立）

| 子 AIRR | 范围 | 关联矩阵行 | 依赖 |
|---|---|---|---|
| AIRR-P1A-S4-ENTITIES（Approved (conditional) 2026-12-08） | ellipse/elliptical arc/conic/text/spline control point/slot；其余实体补齐 | SK-C08/C09/C13/C17/C18/C20/C21 等 | S1/S3/W0-A |
| AIRR-P1A-S4-CONSTRAINTS（Approved (conditional) 2026-12-08） | normal/curvature/flow/intersection/pierce、自动推断、Quadrant/Use、accept-as-driven | SK-K01..K18 | S1/S3/W0-A |
| AIRR-P1A-S4-DIMENSIONS（Approved (conditional) 2026-12-08） | 10 子族、驱动/从动、单位/公差/负值/表达式/放置 | SK-D01..D10 | S1/S3/W0-A |
| AIRR-P1A-S4-EDIT（Approved (conditional) 2026-12-08） | 参数化阵列/镜像/变换关系、trim/extend/split/offset/fillet/chamfer/use 边界 | SK-E01..E10 | S1/S3 |
| AIRR-P1A-S4-DIAGNOSTICS（Approved (conditional) 2026-12-08） | Constraint manager/Profile inspector/DOF/颜色/筛选/修复/拖拽/accept-as-driven/会话 undo/表达式 | SK-G01..G09 | S1/S3 |
| AIRR-P1A-S4-EXTERNAL（Approved (conditional) 2026-12-08） | 同文档边/轮廓边/面/曲面、Use/Intersection/Pierce、externalRefs 缺失/翻转/更新；linked/version 后续 | SK-G10/SK-K11/SK-K17/SK-E10 | S1/S3 |
| AIRR-P1A-S4-OUTPUT（Approved (conditional) 2026-12-08） | 1.0.5、RegionId、profile eligibility、下游消费门、缓存/冷开 | SK-G11/D7 | S1/S2 |
| AIRR-P1A-S4-MIGRATION（Approved (conditional) 2026-12-08） | v1→v2 只读/双读/legacySolvedSnapshot/旧 fixture/报告/回滚 | SK-G11/D8 | S1/S3 |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| S4-01 | 实体全家族：v2 kind/求解映射/region/UI/测试 | S1/S3 | 21/21 D1；W0-A accepted |
| S4-02 | 约束全家族：15 手动 + 自动推断 + 交点 + 诊断 + accept | S1/S3 | 15/15 D2；live |
| S4-03 | 尺寸全家族：9 族 + 驱动/从动 + 单位/公差/负值/表达式 | S1/S3 | 9/9 D3；live |
| S4-04 | 编辑工具：参数化阵列/镜像/变换；边界/失败 | S1/S3 | 10/10 D4；live |
| S4-05 | 诊断：Constraint manager/Profile inspector/DOF/拖拽/推断/会话 undo | S1/S3/S7 | D5；live |
| S4-06 | 外部引用：同文档边/面/平面；缺失/翻转/更新 | S1/S3 | D6；live |
| S4-07 | 输出/Region：1.0.5/RegionId/profile/下游消费 | S1/S2 | D7；真栈/几何 oracle |
| S4-08 | 持久化/迁移：SketchDefinitionV2 全家族；v1 只读；旧 fixture | S1 | D8；E0/E1/E2 |
| S4-09 | UI 1:1：工具/对话框/字段/默认/禁用/菜单/选择/预览 | S7 | D5/D10；E3 |
| S4-10 | 证据/性能：W0-A、真栈、几何 oracle、1k/5k 基线 | S8 | D9/D10 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | 新增实体/约束/尺寸 kind、dimension 族、externalRefs、UI 投影；`interfaceVersion` bump（1.89.0 → 1.90.0，CCB 决定） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | 全家族工具/对话框/诊断/1:1 UI；不新增选择权威 | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 草图/尺寸/拓扑显示；不持有草图事实 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动（工具基座复用） | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 私有回归 | 不涉及 |
| modeling-server | 实体/约束/尺寸求解映射、region/profile、外部引用、持久化、诊断 | SketchDefinitionV2 schema 扩展/迁移；schema ADR | 无 native（S3 worker） | StandaloneDb + 契约 + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：v1 草图只读；v2 全家族新增 kind 的旧客户端忽略/失败关闭；旧 fixture；
  不批量改写。
- **发布**：本 AIRR 不发布；全家族启用需 CCB/release owner + W0-A/真栈/live。

---

## 5. 数据/事务/安全

- **数据事实源**：`SketchDefinitionV2` 是设计事实；solved coordinates/region/output
  是派生；`SketchOutputRecord` 是可丢弃 cache；v1 `Sketch.params` 只读兼容。
- **schema/迁移**：新增实体/约束/尺寸 kind 与 `paramsVersion` 演进；旧 v1 只读；
  v2→v2 迁移（1.0.4→1.0.5 output 已存在）；未知版本 fail-closed；旧 fixture；不批量
  改写；回滚方案。
- **事务边界**：草图编辑 `applySketchEdit` 一批一 EditTxn；solver 在事务外；失败零
  写；under 保存 `outputEligible=false`；output 第二内部事务；preview 零写。
- **身份**：S1 持久实体/顶点/约束/尺寸/Region；不回到局部 int/面积下标；外部引用
  fail-closed；kernel FaceId 不是 region ID。
- **权限/租约/审计**：写租约/ACL/限流；真实用户归因；日志不含几何/私有路径/native
  证据。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- 1k 实体/5k 约束：创建/编辑/求解/诊断/拖拽 p50/p95；不阻塞事件循环；S3 worker
  配额/取消；数值/机器/fixture 待 Owner 批准。
- 大草图：增量/全量求解；region/profile 提取；外部投影；冷开。
- 渲染：草图曲线/尺寸/诊断装饰仍由 iTwin 显示；viewer 不持有草图事实；无视觉基线
  变更前先采 Onshape live。

---

## 7. 测试证据

- **单元/契约**：21 实体/15 约束/10 尺寸行（9 类 + SK-D10） parse/solve/输出；驱动/从动/单位/负值/
  表达式；externalRefs 14 码；RegionId/签名；旧 v1 dual-read。
- **StandaloneDb**：全家族 create/update/delete/solve/region/persist/undo/冷开；
  外部引用缺失/翻转/更新；旧 fixture；迁移/回滚。
- **真栈 e2e**：每个家族至少一个创建/编辑/诊断/输出；失败零写；push/冷开；
  W0-A 行证据绑定。
- **Onshape live 1:1**：W0-A 70 行 accepted；工具/字段/默认/禁用/菜单/选择/预览/
  诊断/失败文案；FreeCAD 不计入。
- **几何 oracle**：region 面积/嵌套/孔洞；草图 DOF/status；导出 DXF/坐标。
- **性能**：1k/5k；大草图；取消/超时；事件循环。
- **known-red/残余**：conic/text/控制点/normal/curvature/flow/尺寸族/参数化阵列/
  诊断 UI/外部 linked 引用。

---

## 8. 回滚与发布

- **回滚方式**：v2/全家族 flags 恢复 off；v1 只读路径保留；不删数据。
- **数据迁移回滚**：迁移前 backup/manifest；旧 v1 只读；output 可丢弃；无 schema
  downgrade；失败 fail-closed。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest 可查；
  私有 native 证据不入公共仓。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；全家族启用需 CCB/release owner + W0-A/真栈/live。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-A 70 行：reviewed=5 / not-collected=65；全局 reviewed=5 / not-collected=140 / accepted=0**（未 accepted 前不得标 `F`；Known gaps：K error/undo、C13 invalid/high rho、C20 expression/exact font）
- P0 例外：**无新增**
- ADR：**需要**（新增 kind/schema/RPC；ADR-MAP-05/15/21/22 语义已批准）
- Owner 签字：**Approved (conditional)**（Owner 2026-12-08，条件 C1–C6；见 `AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 结论：**Approved (conditional) / Pending conditions**（条件 C1–C6；不是实现授权；见决定记录）

### 9.1 开放问题

1. conic/text 的实体/求解/字体轮廓引擎；Onshape 1:1 规格。
2. ellipse/elliptical arc 的求解映射/region/extractor 支持。
3. normal/curvature/flow 的求解语义与诊断；FreeCAD 无等价，需 live。
4. 10 尺寸行（9 类 + SK-D10）族的 schema/UI/公差/负值/表达式/自动转从动。
5. 参数化阵列/镜像/变换的关系模型（实例/编辑/重算），与 S2 ports 的交互。
6. 自动推断/accept-as-driven 的触发/provenance/UI。
7. 外部 linked/version 引用的时点（本 P1-A 是否只同文档）。
8. 1k/5k 性能/配额与 S3 worker 的边界。
9. W0-A 证据不可采集时的 `blocked-evidence` 与 Owner 裁决。

---

## 10. 不宣称

- 不宣称本 AIRR 已无条件批准/已实现/已产品启用；Owner 2026-12-08 仅为条件批准（C1–C6）。
- 不宣称 21 实体/15 约束/10 尺寸行（9 类 + SK-D10）/10 编辑/诊断已完成；只请求实现与验收。
- 不宣称 FreeCAD Sketcher/planegcs 的 GeoId/同步求解/Qt UI 是 Onshape 规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
