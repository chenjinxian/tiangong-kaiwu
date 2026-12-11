# AIRR — F-4 壁 / 孔 / 螺纹特征族（Rib/Shell/Hole/External Thread）

- 标题：F-4 壁/孔/螺纹特征族（Rib、Shell、Hole 为 P1-A；External Thread 为 P1-B，
  本 AIRR 只做规划与 ADR 就绪性）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：P1-A / P1-B / F-4；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`F-4-01` Rib（P1A）、`F-4-02` Shell 含 hollow（P1A）、`F-4-03`
  Hole 含标准孔径/钻表/螺纹（P1A）、`F-4-04` External Thread（**P1B**）；以及
  `F-13-01`/`F-14-01`（`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改（除非内核能力暴露）
- 是否需要 ADR：**是（Rib/External Thread 新类型、内核能力、标准表/许可、失败）**。
  ADR-MAP-10（kernel capability matrix）、ADR-MAP-01/07/08、ADR-MAP-19/20 已冻结
  方向；本 AIRR 只评审 **F-4 实现就绪性**。Rib/External Thread 新 FeatureType、
  标准孔径/钻表/螺纹数据、内核能力或许可例外必须另有 ADR。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 的 4 工具验收必须包含 Onshape live（W0-B
> F-4-01..04）与几何 oracle；FreeCAD Shell/Hole 只作实现参考（无 Rib/External
> Thread；Hole 无 Onshape 全钻表/螺纹语义）。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项（ACIS/TrueForm/螺纹/曲面等）保持 blocked，除非独立 Legal/ADR。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

F-4 是常见工程特征；当前产品面：

- Shell/Hole 有 FeatureType/UI/evaluator，但全部 `partial`；
- Shell 的 hollow/逐面厚度/0 距离边界不完整；
- Hole 支持 simple/counterbore/countersink；无 Drilled/Clearance/Tapped/PEM、
  无钻表/标准孔径、无 tip angle 118/135/Flat/Custom、无 start plane/end 全矩阵；
- Rib gated（P1-A 规划）；External Thread gated（**矩阵为 P1-B**）；均无
  FeatureType/实现；
- 能力账本 4 行 `partial`/gated；无 full；
- FreeCAD Shell/Hole 可作算法参考；无 Rib/External Thread；不可作规范；
- ADR-MAP-10 已登记 shell/hole/thread 的内核/许可/失败风险；本 AIRR 先完成
  kernel/license/spike。

**目标**：把 F-4 四工具推进为 P1-A 可验收能力：

1. **Rib**：草图线→目标零件、方向 Normal/Parallel to sketch plane、厚度、Draft、
   Extend profiles to part、Merge ribs（否则独立零件）；新 FeatureType/内核 ADR；
2. **Shell**：移除面/厚度/方向/hollow/逐面厚度/0 距离；Open/Closed；
3. **Hole**：Hole style Simple/Counterbore/Countersink × Hole type Drilled/
   Clearance/Tapped/PEM；钻表/标准孔径/Fastener fit；tip 118/135/Flat/Custom；
   start plane 三选项；Blind/Up to next/Up to entity/Through all；多孔；
4. **External Thread（P1-B）**：ANSI/ISO、Size/TPI/Pitch、Blind/Up to next、
   chamfer、undercut、split face（与 undercut 互斥）；仅装饰螺纹；新类型 ADR；
   本 AIRR 只做规划/ADR，不进入 P1-A 实现波次；
5. **1:1**：UI 字段/默认/禁用/选择/预览/失败/树；
6. **证据**：W0-B live、几何 oracle、失败/undo/冷开、200/1000。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| H1 | Rib：草图线/目标零件/方向 Normal-Parallel/厚度/Draft/Extend profiles/Merge ribs；新类型/内核 ADR；1:1 | E0/E1/E2/E3/E4/E5 |
| H2 | Shell：移除面/厚度/方向/hollow/逐面厚度/0 距离；1:1 | E0/E1/E2/E3/E4/E5 |
| H3 | Hole：Simple/Counterbore/Countersink × Drilled/Clearance/Tapped/PEM × 钻表/标准孔径/Fastener fit × tip/start plane × Blind/UpToNext/UpToEntity/ThroughAll × 多孔；1:1 | E0/E1/E2/E3/E4/E5 |
| H4 | External Thread：ANSI/ISO/Size/TPI/Pitch/Blind-UpToNext/chamfer/undercut/split face；装饰螺纹；新类型 ADR；1:1 | E0/E1/E2/E3/E4/E5 |
| H5 | UI 1:1：字段顺序/默认/单位/禁用/条件/选择/预览/失败/树 | E2/E3 |
| H6 | 失败/零写/undo/redo/push/冷开：每工具至少 1 失败/回退/重开 | E0/E2/E5 |
| H7 | 几何 oracle：volume/centroid/bbox/实体数/孔位/螺纹显示；容差按 STATUS-DEFINITIONS | E4 |
| H8 | Onshape live：W0-B F-4-01..04 字段/默认/禁用/预览/失败/树 | E3 |
| H9 | 200/1000 特征、多孔/大模型性能；不阻塞事件循环 | E6（数值待批） |

**F-4 边界**：本 AIRR 覆盖 4 工具的参数/几何/UI/失败/树；**Fillet/Chamfer/Draft**
归 F-3；**Pattern/Mirror/Boolean/Split/Transform**归 F-5；**直接编辑**归 F-7；
**Rib/External Thread 新 FeatureType**需 S5/ADR。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-B `F-4-01..04` 必须 `accepted` 或 `blocked-evidence`：

| 工具 | 需要采集的 live 行为 |
|---|---|
| Rib | 草图线/目标零件/方向 Normal-Parallel/厚度/Draft/Extend profiles/Merge ribs/选择/预览/失败 |
| Shell | 移除面/厚度/方向/hollow/逐面厚度/0 距离/选择/失败 |
| Hole | style Simple/Counterbore/Countersink、type Drilled/Clearance/Tapped/PEM、钻表/标准孔径/Fastener fit、tip/start plane/termination、多孔/选择/失败 |
| External Thread | ANSI/ISO/Size/TPI/Pitch、Blind/UpToNext、chamfer/undercut/split face、装饰/选择/失败 |

> FreeCAD Shell/Hole 的 OCCT 算法/失败模式只作**实现参考**；其无 Rib/External
> Thread、Hole 无 Onshape 全钻表/螺纹/标准孔径语义；不得把 FreeCAD 的禁用/默认/
> 错误当规范。Onshape 的字段/默认/预览/失败以 live 为准。

### 1.4 非目标

- 不实现 F-2/F-3/F-5/F-7/F-10；不实现曲面/钣金/MBD/配置。
- 不把 Rib/External Thread 在 kernel/license 未批准前实现或 gated→full；
  External Thread 不在 P1-A 实现波次（矩阵 F-4-04=P1B）。
- 不实现完整多输出/ports（S2-02/S2-07）；只按接口消费。
- 不批量改写旧参数；不做 schema downgrade；不宣称 P1-A/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | F-4 参数/契约 | Shell/Hole params；无 Rib/External Thread FeatureType | `packages/shared/src/rpc/` | 复用/扩展（新类型 S5/ADR） |
| luban-cad/packages/shared | GSP-P0/ports | 21-feature SPI（shell/hole 字段/outputs） | `packages/shared/src/modeling/gs-feature-spi.ts` | 复用契约；新类型另立 |
| 私有 modeling-server | F-4 evaluator | Shell/Hole partial；Rib/External Thread 无 | 仓外私有 | 扩展/新实现 |
| 私有 modeling-server | 内核/标准表 | ACIS Modeler+Polyhedra；螺纹/钻表数据 | 仓外私有 | 复用/新增数据；待 ADR |
| luban-cad/apps/web | F-4 UI | ShellDialog/HoleDialog；Rib/Thread gated | `apps/web/src/modules/part-studio/dialogs/` | 扩展：全矩阵/1:1 |
| luban-cad/packages/viewer | 显示/选择 | 预览/孔位/螺纹显示 | `packages/viewer/` | 复用 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用 |
| itwinjs-core | BIS/事务 | `BriefcaseTxns`、`ElementDrivesElement` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用（除非 Rib/Thread 暴露） |
| EDE | 存储/通知 | EDE | `itwinjs-core` | 仅存储/通知（D-02 A） |
| FreeCAD PartDesign | 算法参考 | Shell/Hole | `D:\Github\FreeCAD` | **仅实现参考** |
| Onshape live | 1:1 规范 | W0-B F-4-01..04 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| Rib | 无/gated | 低 | **内核/许可 ADR 后新建** | 需要草图线→肋/方向/厚度/Draft/Merge；FreeCAD 无 | ACIS/许可 |
| Shell | 现有 FeatureType/evaluator/UI | 中 | **扩展全矩阵** | 补 hollow/逐面厚度/0 距离/Open-Closed | MIT/自研 |
| Hole | 现有 FeatureType/evaluator/UI | 中 | **扩展全矩阵** | 补钻表/标准孔径/Drilled/Clearance/Tapped/PEM/tip/start/end/多孔 | MIT/自研 |
| External Thread | 无/gated | 低 | **新类型/ADR** | 装饰螺纹/标准/尺寸/起始；FreeCAD 无 | ACIS/许可 |
| 标准表/钻表 | 私有/资源 | 中 | **新建数据/版本** | 标准孔径/钻表/螺纹表需版本化/许可 | 自研/许可 |
| 参考实现 | FreeCAD Shell/Hole | 中-高（算法） | **仅参考** | 借算法/失败模式；不借无 Rib/Thread/全钻表 | LGPL/需 Legal（不复制） |
| EDE | 存储/通知 | 中 | **仅存储/通知** | D-02 A | MIT |

### 3.2 模式矩阵（Onshape 1:1 采集/实现清单）

| 工具 | 主要模式/参数 | 选择/引用 | 失败/边界 |
|---|---|---|---|
| Rib | 草图线/方向 Normal-Parallel/厚度/Draft/Extend profiles to part/Merge ribs | 草图/目标零件 | 无 material/相交/失败 |
| Shell | 移除面/厚度/方向/hollow/逐面厚度/0 距离 | 面/实体 | 0/负厚度/相交/失败 |
| Hole | style Simple/Counterbore/Countersink；type Drilled/Clearance/Tapped/PEM；drill table/standard size/Fastener fit；tip 118/135/Flat/Custom；start plane 三选项；Blind/UpToNext/UpToEntity/ThroughAll | 草图点/圆/弧、MC、面/轴 | 孔径过小/深度非法/相交/失败；PEM 不支持沉孔/沉头 |
| External Thread | ANSI/ISO；Size/TPI/Pitch；Blind/UpToNext；chamfer/undercut/split face | 凸圆柱面边 | 不支持面/异径多选/失败 |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| F4-01 | Rib：内核/许可 ADR；如批准实现 | Legal/ADR/kernel | H1/H8 |
| F4-02 | Shell 全矩阵（hollow/逐面/0 距离/Open-Closed） | S1/S2/S5/S7 | H2/H8 |
| F4-03 | Hole 全矩阵（style×type/钻表/标准孔径/Fastener fit/tip/start/termination/多孔） | S1/S2/S5/S7/数据 | H3/H8 |
| F4-04 | External Thread（P1B）：新类型/ADR；如批准实现 | Legal/ADR | H4/H8（P1B 门） |
| F4-05 | UI 1:1/选择/预览/失败/树 | S7 | H5 |
| F4-06 | 失败/undo/冷开/性能 | S2/S8 | H6/H9 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | F-4 参数/端口；Rib/External Thread 新类型（若批准）；RPC bump（CCB） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | Shell/Hole UI 全矩阵；Rib/Thread gated/blocked | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 预览/孔位/螺纹显示 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | Rib/Thread 内核能力（若需暴露） | 无 | 可能 native API | 私有 ctest/回归 | 另立 ADR |
| modeling-server | F-4 evaluator/参数/标准表/端口/writeback | feature params v2；标准表 schema；ADR | 无 native（除内核） | StandaloneDb + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：旧 Shell/Hole 参数兼容；Rib/External Thread gated/blocked；不批量改写。
- **发布**：本 AIRR 不发布；启用需 CCB/release owner + W0-B/真栈/oracle/Legal。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params`；F-4 params 是设计事实；几何是派生；
  标准表/钻表/螺纹表是版本化数据；孔位/面/轴引用按 S1/S2。
- **schema/迁移**：F-4 params v1/v2；Rib/External Thread 新类型（若批准）需
  manifest/schema/ADR；标准表版本/许可；旧 fixture；unknown 拒绝；不批量改写。
- **事务边界**：FeatureOp 写路径；失败零变更；preview 零写；undo/组按 S2-06。
- **许可/安全**：Rib/External Thread 内核/许可待 ADR；标准表数据许可；不得假成功/
  静默 fallback；日志不含私有路径/native 证据。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- F-4 preview/commit/rebuild、多孔/大模型/200/1000；p50/p95/内存/取消；数值待
  Owner。
- 预览：灰/透明/橙色、Show final/previous（S7）；iTwin 显示；螺纹显示（装饰）；
  无视觉基线变更前先采 Onshape live。
- 标准表/钻表查询 O(1)/O(log n)；不阻塞事件循环。

---

## 7. 测试证据

- **单元/契约**：F-4 params/模式/标准表/钻表/螺纹/孔位/失败；Rib/Thread gated；
  旧参数兼容。
- **StandaloneDb**：4 工具模式矩阵；多孔；失败零写；undo/redo；冷开；旧 fixture。
- **真栈 e2e**：每工具每模式至少一条；W0-B 证据绑定；push/冷开；worker/native；
  几何 oracle（含孔位/体积）。
- **Onshape live 1:1**：F-4-01..04 字段/默认/禁用/选择/预览/失败/树；E3。
- **几何 oracle**：volume/centroid/bbox/实体数/孔位；容差按 STATUS-DEFINITIONS。
- **失败注入**：孔径过小/深度非法/相交/标准表缺失/许可/内核失败；零写/fail-closed。
- **known-red/残余**：F-4 全 partial；Rib/External Thread 缺失；Hole 无钻表/标准
  孔径/螺纹；Shell hollow 未支持。

---

## 8. 回滚与发布

- **回滚方式**：F-4 flags/旧参数路径；Rib/External Thread gated/blocked；不删数据。
- **数据迁移回滚**：backup/manifest；旧参数只读；标准表版本化；不批量改写；无
  schema downgrade。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest；私有
  native 证据不入公共仓。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；启用需 CCB/release owner + W0-B/真栈/oracle/Legal。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-B F-4-01..04 待采集/复核**（未 accepted 前不得标 `F`）
- P0 例外：**无新增**
- ADR：**需要**（Rib/External Thread 新类型/内核/标准表/许可；F-4 参数/端口）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. Rib 内核能力/许可；Normal/Parallel/厚度/Draft/Extend/Merge 的 Onshape live 语义。
2. External Thread 是否装饰/真实；标准/尺寸/起始；内核/许可。
3. Shell hollow/逐面厚度/0 距离/Open-Closed 的 live 语义。
4. Hole style×type/钻表/标准孔径/Fastener fit/tip/start/termination/多孔的 live
   语义；标准表数据许可/版本。
5. 孔位引用（草图点/曲线顶点/圆心/面/轴）与 S1/S2 的接口。
6. UI 1:1/选择/预览/失败/树；200/1000 性能。
7. W0-B 证据不可采集时的 blocked-evidence；RPC bump 与配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称 F-4 四工具/全矩阵完成；Rib/External Thread 未实现。
- 不宣称 FreeCAD Shell/Hole 是 Onshape 规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
