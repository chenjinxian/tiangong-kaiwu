# AIRR — P1-B F-11 钣金 / 框架 / Flex PCB 特征族

- 标题：P1-B F-11 钣金/框架/Flex PCB（Sheet Metal 14+ 工具与表/展开图、
  Frames profile-path-corner-cut list、Flex PCB 的折弯/展开/完成语义）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：**P1-B** / F-11；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`F-11-01` Sheet Metal（14+ 工具/表/展开图）、`F-11-02` Frames
  （profile/path/corner/cut list）、`F-11-03` Flex PCB；矩阵 phase 均为
  **P1B**（`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改（除钣金/框架/Flex PCB
  内核能力暴露）
- 是否需要 ADR：**是（Sheet Metal 父特征/表/展开图、折弯计算、Form 库、Frame
  profile 库/Cut list、Flex PCB、内核/许可、RPC/schema）**。ADR-MAP-10 已把
  钣金/展开/框架相关能力列为 HIGH/许可风险；本 AIRR 只评审 **F-11 实现就绪性**；
  内核能力/标准库/许可必须另有 ADR。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。F-11 在矩阵中为 **P1-B**，本 AIRR 只做规划/ADR 就绪性，
> 不进入 P1-A 实现波次。本 AIRR 验收必须包含 Onshape live（W0-B F-11-01..03）与
> 几何/展开/切割表 oracle；FreeCAD SheetMetal/框架无等价，不得补洞。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项（ACIS/TrueForm/标准型材库等）保持 blocked，除非独立 Legal/ADR。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

F-11 是钣金/结构件/柔性电路的产品化能力；当前产品面：

- Sheet Metal、Frames、Flex PCB 全部 gated；无 FeatureType/evaluator/UI；
- 无 Sheet Metal Model（Convert/Extrude/Thicken）、14+ 子工具、K/BA/BD、
  Corner/Bend relief、Rip/Bend 表、flat pattern；
- 无 Frame profile 库/path/corner/Frame trim/Gusset/End cap/Cut list；
- 无 Flex PCB Model/Finish Flex PCB Model；
- 无标准型材库/Form 库/材料/折弯计算；库许可/版本未定；
- 能力账本 3 行 gated；无 partial/full；
- 矩阵将 F-11 全部定为 P1-B。

**目标**：把 F-11 三工具推进为 P1-B 可验收能力：

1. **Sheet Metal**：Sheet Metal Model（Convert/Extrude/Thicken）；Thickness/
   Bend radius/Flip direction；K Factor（默认 0.45）/Bend allowance/Bend
   deduction；Rolled K 0.5；Minimal gap/Corner relief 6 型/Bend relief 3 型/
   scales；14 工具（Flange/Hem/Tab/Bend/Jog/Form/Loft/Make joint/Corner/
   Bend relief/Modify joint/Corner break/Table-Flat view/Finish）；Rip/Bend
   表与 flat pattern 同步；
2. **Frames**：Profile sketch 与 path 分 Part Studio；Current/Other/Libraries；
   Standard/Type/Size/Configuration/Generate；居中/align points/lock faces/
   merge tangent/angle/corner 4 型/override/limit ends；Frame Trim/Gusset/
   End cap/Cut List/复合零件；
3. **Flex PCB**：Convert/Extrude/Thicken；Default K 0（Part Studio）/0.5
   （PCB Studio）；Finish Unfold all/selected/none + hold wall + PCB part；
   完成不影响 flat/table 且删除 flat view；
4. **1:1**：UI 父/子特征、表/展开图、库、Cut list、失败/树；
5. **证据**：W0-B live、展开/几何/切割表 oracle、失败/undo/冷开、200/1000。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| L1 | Sheet Metal Model：Convert/Extrude/Thicken × 选择/Thickness/Bend radius/Flip/Clearance/Keep input；1:1 | E0/E1/E2/E3/E4/E5 |
| L2 | Material：K Factor/BA/BD/Default 0.45/Rolled 0.5；每折弯表内可改；1:1 | E0/E1/E2/E3/E4/E5 |
| L3 | Relief：Minimal gap/Corner 6 型/Bend 3 型/scales/公式；1:1 | E0/E1/E2/E3/E4/E5 |
| L4 | 14 工具：Flange/Hem/Tab/Bend/Jog/Form/Loft/Make joint/Corner/Bend relief/Modify joint/Corner break/Table-Flat/Finish；1:1 | E0/E1/E2/E3/E4/E5 |
| L5 | Flat/Rip-Bend 表：同步/双击改半径-K-BA-BD/rip↔bend/越界红/失败；1:1 | E0/E1/E2/E3/E4/E5 |
| L6 | 钣金父/子/Finish：激活子集/Finish 后行为/不影响展开；1:1 | E0/E1/E2/E3/E4/E5 |
| L7 | Frames：profile/path/库/选择/align/lock/tangent/angle/corner/override/limit；1:1 | E0/E1/E2/E3/E4/E5 |
| L8 | Frame 附加：Trim/Gusset/End cap/Cut list/复合零件/表编辑；1:1 | E0/E1/E2/E3/E4/E5 |
| L9 | Flex PCB：三模式/K 0-0.5/Finish Unfold/hold/PCB part/删除 flat；1:1 | E0/E1/E2/E3/E4/E5 |
| L10 | UI 1:1：父/子/表/展开图/库/Cut list/失败/树 | E2/E3 |
| L11 | 失败/零写/undo/redo/push/冷开；展开/几何/切割表 oracle | E0/E2/E5/E4 |
| L12 | Onshape live：W0-B F-11-01..03 字段/默认/禁用/选择/预览/失败/表 | E3 |
| L13 | 200/1000 特征、大钣金/框架/Flex PCB 性能；不阻塞事件循环 | E6（数值待批） |

**F-11 边界**：本 AIRR 覆盖 Sheet Metal/Frames/Flex PCB；**曲面/曲线**归 F-10；
**基础造体**归 F-2；**Pattern/Mirror/Boolean/Split**归 F-5；**Form 模板**归
F-11 的 Form 工具但模板库/许可另立；**装配/BOM**归装配域。F-11 为 P1-B，不在
P1-A 实现波次。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-B `F-11-01..03` 必须 `accepted` 或 `blocked-evidence`：

| 工具 | 需要采集的 live 行为 |
|---|---|
| Sheet Metal | Model 3 操作/父特征激活/Finish；Material/Relief；14 工具；Rip/Bend 表/flat view；表编辑生成 Modify joint；失败 |
| Frames | Profile/path 选择/库/Standard-Type-Size-Configuration/Generate；align/lock/merge/angle/corner/override/limit；Trim/Gusset/End cap/Cut list/表编辑/复合零件 |
| Flex PCB | Convert/Extrude/Thicken；K 0-0.5；Finish Unfold all-selected-none/hold wall/PCB part/删除 flat；失败 |

> FreeCAD SheetMetal 为外接工作台/非核心，Frames/Flex PCB 无等价；不得把 FreeCAD
> 的默认/禁用/错误当规范，也不得复制外部工作台代码。Onshape 的字段/默认/表/
> 预览/失败以 live 为准。

### 1.4 非目标

- F-11 不进入 P1-A 实现波次；不实现 F-10/F-12/F-16。
- 不在内核/许可/标准库未批准前实现或 gated→full。
- 不实现 Form/Frame profile 库的完整标准内容（只做库结构与许可边界）。
- 不批量改写旧参数；不做 schema downgrade；不宣称 P1-A/P1-B/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | F-11 参数/契约 | 无/gated | `packages/shared/src/rpc/` | 新建（S5/ADR） |
| 私有 modeling-server | F-11 evaluator | 无/gated | 仓外私有 | 新建 |
| 私有 modeling-server | 钣金/展开/框架内核 | ACIS Modeler+Polyhedra；unfold/bend | 仓外私有 | 复用；高风险 spike/ADR |
| luban-cad/apps/web | F-11 UI | 无/gated | `apps/web/src/modules/part-studio/` | 新建 |
| luban-cad/packages/viewer | 显示/选择 | 折弯/展开/表/框架 | `packages/viewer/` | 复用/扩展 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用 |
| itwinjs-core | BIS/事务/显示 | `BriefcaseTxns`、iTwin WebGL | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 可能 native API；另立 ADR |
| EDE | 存储/通知 | EDE | `itwinjs-core` | 仅存储/通知（D-02 A） |
| FreeCAD SheetMetal/框架 | 参考 | 外接/无等价 | `D:\Github\FreeCAD` | **不适用/仅参考** |
| Onshape live | 1:1 规范 | W0-B F-11-01..03 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| Sheet Metal Model/14 工具 | 无/gated | 低 | **内核/许可 ADR 后新建** | 折弯/展开/表/父特征 | ACIS/许可 |
| Flat/Rip-Bend 表 | 无 | 低 | **新建** | 双向表/特征/展开同步 | 自研 |
| Frames | 无/gated | 低 | **内核/许可 ADR 后新建** | profile 库/path/corner/cut list | ACIS/许可 |
| Frame 附加 | 无 | 低 | **新建** | Trim/Gusset/End cap/Cut list | 自研/许可 |
| Flex PCB | 无 | 低 | **内核/许可 ADR 后新建** | 三模式/finish/unfold | ACIS/许可 |
| Form/Profile 库 | 无 | 低 | **新建结构/许可** | 标准内容/版本/权限 | 自研/许可 |
| 参考实现 | FreeCAD | 低/无 | **不适用/仅参考** | 非核心/无等价 | 需 Legal（不复制） |
| EDE | 存储/通知 | 中 | **仅存储/通知** | D-02 A | MIT |

### 3.2 模式矩阵（Onshape 1:1 采集/实现清单）

| 工具 | 主要模式/参数 | 选择/引用 | 失败/边界 |
|---|---|---|---|
| Sheet Metal Model | Convert/Extrude/Thicken；Thickness/Bend radius/Flip/Clearance/Keep input；K/BA/BD；Relief；父特征/Finish | 零件/曲面/草图/边/弧 | 非钣金/折弯失败/Finish 后 |
| 14 工具 | Flange/Hem/Tab/Bend/Jog/Form/Loft/Make joint/Corner/Bend relief/Modify joint/Corner break/Table-Flat/Finish | 边/面/参考线/库/表 | 干涉/边界/表越界/失败 |
| Flat/Table | flat pattern、Rip/Bend 表、双击改半径-K-BA-BD、rip↔bend | 表/折弯/接头 | 越界/只读/失败 |
| Frames | profile 库/Current-Other-Libraries；path；align/lock/merge/angle/corner/override/limit | 草图/路径/顶点/面/边/库 | 非连续/无 version/库错/失败 |
| Frame 附加 | Trim/Gusset/End cap/Cut list；复合零件；表 override | 段/面/边/端面/所有段 | 圆管/None 角/表列/失败 |
| Flex PCB | Convert/Extrude/Thicken；K 0-0.5；Finish Unfold all-selected-none/hold/PCB part | 零件/曲面/草图/边/PCB | 完成删除 flat/失败 |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| F11-01 | Sheet Metal Model（3 操作/父特征/Finish/Material/Relief） | 内核/许可 ADR/spike | L1/L2/L3/L6 |
| F11-02 | 14 工具 + Flat/Rip-Bend 表 | 内核/许可 ADR/spike | L4/L5 |
| F11-03 | Frames（profile 库/path/corner/limit） | 内核/许可 ADR/spike | L7 |
| F11-04 | Frame Trim/Gusset/End cap/Cut list/复合零件 | 内核/许可 ADR/spike | L8 |
| F11-05 | Flex PCB（三模式/Finish/Unfold） | 内核/许可 ADR/spike | L9 |
| F11-06 | UI 1:1/表/展开图/库/Cut list/失败 | S7 | L10 |
| F11-07 | 失败/undo/冷开/性能/展开 oracle | S2/S8 | L11/L13 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | F-11 参数/类型/表/库引用；RPC additive（CCB） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | 钣金/框架/Flex PCB UI/表/展开图/库/Cut list | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 折弯/展开/表/框架显示/选择 | 无 | 无 | 视觉/几何回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 钣金/框架/Flex PCB 内核（若需暴露） | 无 | 可能 native API | 私有 ctest/回归 | 另立 ADR |
| modeling-server | F-11 evaluator/表/展开/库/Cut list | params v2；类型/表/库 schema；ADR | 无 native（除内核） | StandaloneDb + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 库/权限（消费） | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：F-11 新类型 gated；旧文档只读；不批量改写。
- **发布**：本 AIRR 不发布（P1-B）；启用需 CCB/release owner + W0-B/真栈/
  oracle/Legal/内核 spike/库许可。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params`；Sheet Metal Model 是父特征；flat
  pattern/Rip-Bend 表/Cut list 是派生视图；表编辑生成 Modify joint 特征；
  Frame profile/Form 库是版本化资产；Flex PCB Finish 删除 flat view 不删几何。
- **schema/迁移**：F-11 新类型/字段需 manifest/schema/ADR；折弯计算/relief/
  库/表/复合零件；旧 fixture；unknown 拒绝；不批量改写。
- **事务边界**：FeatureOp 写路径；表编辑/rip↔bend 必须可撤销并生成特征；
  失败零变更；preview 零写；undo/组 S2-06。
- **许可/安全**：钣金/框架/Flex PCB 内核/许可、标准型材库/Form 库许可待 ADR；
  不得假成功/静默 fallback；日志不含私有路径/native/库内容。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- F-11 preview/commit/rebuild、大钣金/框架/表/展开/200/1000；p50/p95/内存/
  取消；数值待 Owner。
- 预览：灰/透明/橙色、Show final/previous（S7）；折弯/展开/表/复合零件显示；
  Form 库缩略图；无视觉基线前先采 Onshape live。
- flat pattern/Cut list/表 O(1)/O(log n)；大模型可取消；不阻塞事件循环。

---

## 7. 测试证据

- **单元/契约**：F-11 参数/三模式/折弯计算/relief/表/库/框架/cut list/PCB/
  失败；旧参数兼容。
- **StandaloneDb**：Sheet Metal 3 模式/14 工具/表/Finish；Frames 全流程；
  Flex PCB 三模式/Finish；失败零写；undo/redo；冷开；旧 fixture。
- **真栈 e2e**：每工具每主要模式至少一条；W0-B 证据绑定；push/冷开；worker/
  native；展开/几何/切割表 oracle。
- **Onshape live 1:1**：F-11-01..03 字段/默认/禁用/选择/预览/失败/表；E3。
- **几何 oracle**：厚度/折弯数/展开长度/角度/Bend allowance-deduction/Cut list
  Length-Angle；容差按 STATUS-DEFINITIONS。
- **失败注入**：非钣金/干涉/库无 version/表越界/圆管 Gusset/角型 None/内核
  失败；零写/fail-closed。
- **known-red/残余**：F-11 全 gated；无 14 工具/表/展开/库/Cut list/PCB；
  内核未 spike；无 full。

---

## 8. 回滚与发布

- **回滚方式**：F-11 flags/gated 类型；旧参数路径；不删数据/库。
- **数据迁移回滚**：backup/manifest；旧参数只读；表/库/类型版本化；不批量改写；
  无 schema downgrade。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest；私有
  native/库证据不入公共仓。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布（P1-B）；启用需 CCB/release owner + W0-B/真栈/
  oracle/Legal/内核 spike/库许可。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-B F-11-01..03 待采集/复核**（未 accepted 前不得标 `F`）
- P0 例外：**无新增**
- ADR：**需要**（Sheet Metal 父特征/表/展开、折弯计算、Form/Profile 库、
  Frames/Cut list、Flex PCB、内核/许可、RPC/schema）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. Sheet Metal Model 三模式/父特征/Finish/普通特征子集的 live 语义；K/BA/BD
   默认与表编辑；Corner/Bend relief 范围不一致（1.00–5.00 vs 1.00–2.00）。
2. 14 工具的参数/边界面/干涉规则；Form/Loft/Make joint/Modify joint 表↔特征
   双向关系；Corner break 顺序限制。
3. Frames profile 库结构/version/权限/Standard-Type-Size-Configuration；path
   连续/align/lock/corner/override/limit；Cut list 复合零件/BOM。
4. Flex PCB K 0/0.5、Finish Unfold/hold/删除 flat 的语义；PCB Studio 集成。
5. 内核/许可、标准型材库/Form 库内容与版本；200/1000 性能。
6. UI 1:1/表/展开图/库/Cut list/错误；W0-B 不可采集时 blocked-evidence。
7. RPC bump/新类型/配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称 F-11 三工具完成；全部 gated，无 evaluator/UI/内核。
- 不宣称 FreeCAD SheetMetal/框架/Flex PCB 是 Onshape 规范。
- 不宣称 P1-A/P1-B/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
