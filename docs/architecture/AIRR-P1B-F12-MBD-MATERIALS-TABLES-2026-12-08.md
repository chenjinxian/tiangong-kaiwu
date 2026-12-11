# AIRR — P1-B F-12 MBD / 材料 / 外观 / 表格特征族

- 标题：P1-B F-12 MBD/PMI/GD&T/Inspection、Materials/Appearance、Tables
  （Hole/Variable/Inspection；Custom 为 P2 依赖）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：**P1-B** / F-12；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`F-12-01` MBD/PMI/GD&T/Inspection、`F-12-02` Materials/
  Appearance、`F-12-03` Tables（Hole/Variable/Inspection/Custom）；矩阵 phase
  均为 **P1B**（`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改（STEP 导出/材质管线另立）
- 是否需要 ADR：**是（MBD 标注/公差数据层、Inspection 投影、默认公差库、
  材料库/外观/质量属性、表格、STEP 导出许可、RPC/schema）**。ADR-MAP-10/
  许可矩阵已把 STEP/3D InterOp 标为 blocked-license；本 AIRR 只评审 **F-12
  实现就绪性**；MBD STEP 导出必须 fail-closed 或另立 ADR/Legal。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。F-12 在矩阵中为 **P1-B**，本 AIRR 只做规划/ADR 就绪性，
> 不进入 P1-A 实现波次。本 AIRR 验收必须包含 Onshape live（W0-B F-12-01..03）与
> 公差/质量/表格 oracle；FreeCAD 无 MBD/材料/表格等价，不得补洞。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项（ACIS/STEP/3D InterOp/材料库/渲染）保持 blocked，除非独立 Legal/ADR。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

F-12 是制造信息/材料/数据表的产品化能力；当前产品面：

- MBD/PMI/GD&T/Inspection 全部 M/未实现；无公差数据层、Datum/GTol/Weld、
  Inspection 表、默认公差库；
- Materials/Appearance 部分 gated；无材料库/CSV/质量属性/面外观/配置面颜色；
- Tables 无 Hole/Variable/Inspection/Custom；Custom Tables 依赖 FeatureScript
  （F-9-06 为 P2/out-of-scope）；
- STEP 导出为 blocked-license；MBD 导出必须 fail-closed；
- 面引用（S1）不稳定，MBD 标注/公差无法可靠冷开/重放；
- 能力账本 3 行 M/partial-gated；无 full；
- 矩阵将 F-12 全部定为 P1-B。

**目标**：把 F-12 三族推进为 P1-B 可验收能力：

1. **MBD/PMI**：模型内嵌尺寸/公差/标注；Tolerance options（Precision 0–6、
   Default/No tolerance/Symmetrical/Deviation/Limits/Min/Max/Basic/Fit）；
   Inspection table（Model/Datums/Characteristics/10 工具/过滤/交叉高亮/
   Copy link/CSV）；默认公差库（ISO 2768-c/f/m/v 等）；MBD STEP 导出
   fail-closed 直至许可；
2. **Materials/Appearance**：Appearance 五级（Part/Face/Feature/Sketch/Curve）、
   color/transparency/tessellation、Appearances 面板、pattern 复制/导入/配置；
   Material Library/Custom 8 属性、CSV（UTF-8 Category/Name/Density）、
   官方库结构、质量属性、未赋材料质量为零；
3. **Tables**：Hole Table（自动更新/高亮/Copy/列操作）、Variable Table
   （FeatureScript 标识符/类型/值/描述/Variable Studio/同名覆盖/过滤/引用）、
   Inspection Table（MBD 投影）；Custom Tables 明确 P2 依赖，不在本阶段实现。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| V1 | Tolerance options：Precision 0–6、11 类型、Fit/ANSI-ISO、可公差化字段/不支持项；1:1 | E0/E1/E2/E3/E4/E5 |
| V2 | MBD 标注：Datum/Dimension/Fillet/Min-Max/GTol/Weld/对齐；名称/字符/帧规则；1:1 | E0/E1/E2/E3/E4/E5 |
| V3 | Inspection 表：Model/Datums/Characteristics/过滤/交叉高亮/Copy link/CSV；1:1 | E0/E1/E2/E3/E4/E5 |
| V4 | 默认公差库：文件夹/Variable Studio/ISO 2768/Constant-Precision-Range/Custom class；1:1 | E0/E1/E2/E3/E4/E5 |
| V5 | MBD 边界：面-only/同零件/复合/派生只读/Hole 单组/Tip 不出行/闭合复合不导出；1:1 | E0/E2/E3/E4/E5 |
| V6 | Appearance：五级/颜色-透明-tessellation/Appearances/Add face/pattern/导入/配置；1:1 | E0/E1/E2/E3/E4/E5 |
| V7 | Material：Library/Custom 8 属性/CSV/官方库/质量属性/零质量；1:1 | E0/E1/E2/E3/E4/E5 |
| V8 | Hole Table：自动更新/高亮/Copy/列移动隐藏恢复；1:1 | E0/E1/E2/E3/E4/E5 |
| V9 | Variable Table：标识符/类型/值/描述/Variable Studio/同名覆盖/过滤/引用；1:1 | E0/E1/E2/E3/E4/E5 |
| V10 | Custom Tables：P2 依赖，明确不实现；无 FeatureScript 运行时 | — |
| V11 | UI 1:1：面板/表/标注/过滤器/错误/树 | E2/E3 |
| V12 | 失败/零写/undo/redo/push/冷开；公差/质量/表格 oracle | E0/E2/E5/E4 |
| V13 | Onshape live：W0-B F-12-01..03 字段/默认/禁用/选择/预览/失败/表 | E3 |
| V14 | 200/1000 特征、大 Inspection/材料/表性能；不阻塞事件循环 | E6（数值待批） |

**F-12 边界**：本 AIRR 覆盖 MBD/Materials/Appearance/Tables；**Drawings**
归工程图域（MBD 数据可后续带出）；**PBR/渲染管线/DanQing**另立 ADR；**Custom
Tables**依赖 FeatureScript P2；**STEP 导出** blocked-license。F-12 为 P1-B。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-B `F-12-01..03` 必须 `accepted` 或 `blocked-evidence`：

| 工具 | 需要采集的 live 行为 |
|---|---|
| MBD/PMI | Tolerance options 全部类型/可公差化字段；Datum/GTol/Weld/对齐；Inspection 表/过滤/高亮/Copy link/CSV；默认公差库；MBD 边界/失败；STEP 导出（许可） |
| Materials/Appearance | 五级外观/颜色-透明-tessellation/Appearances/Add face/pattern/导入/配置；材料 Library-Custom/8 属性/CSV/官方库/质量/零质量/共享 |
| Tables | Hole Table 自动更新/高亮/Copy/列；Variable Table 标识符/类型/Variable Studio/覆盖/引用；Custom Tables 仅记录 P2 边界 |

> FreeCAD 无 MBD/GD&T/Inspection/材料库/Custom Tables 等价；TechDraw 是工程图，
> Spreadsheet 不是 FeatureScript 表；不得把 FreeCAD 的默认/禁用/错误当规范。

### 1.4 非目标

- F-12 不进入 P1-A 实现波次；不实现 Drawings/PBR/DanQing/FeatureScript。
- MBD STEP 导出在许可未批准前 fail-closed；不实现 3D InterOp/STEP 能力。
- Custom Tables 在 FeatureScript P2 未启用前不实现。
- 不批量改写旧参数；不做 schema downgrade；不宣称 P1-A/P1-B/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | F-12 参数/契约 | 无/partial | `packages/shared/src/rpc/` | 新建/扩展（S5/ADR） |
| 私有 modeling-server | F-12 evaluator | 无/M | 仓外私有 | 新建 |
| 私有 modeling-server | 公差/质量/表 | 无 | 仓外私有 | 新建；投影非事实源 |
| luban-cad/apps/web | F-12 UI | 无/partial gated | `apps/web/src/modules/part-studio/` | 新建 |
| luban-cad/packages/viewer | 显示/选择 | 标注/高亮/外观 | `packages/viewer/` | 复用/扩展 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用 |
| itwinjs-core | BIS/事务/显示 | `BriefcaseTxns`、iTwin WebGL | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用；STEP 另立 |
| EDE | 存储/通知 | EDE | `itwinjs-core` | 仅存储/通知（D-02 A） |
| FreeCAD | 参考 | 无等价 | `D:\Github\FreeCAD` | **不适用** |
| Onshape live | 1:1 规范 | W0-B F-12-01..03 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| Tolerance/MBD 标注 | 无/M | 低 | **新建数据层/ADR** | 尺寸公差+面引用+标注 | 自研 |
| Inspection 表 | 无 | 低 | **新建投影** | 表是 params 投影，非第三数据源 | 自研 |
| 默认公差库 | 无 | 低 | **新建结构/内容** | 文件夹/Variable Studio/ISO | 自研/许可 |
| Appearance | 部分 gated | 中 | **扩展** | 五级/面板/导入/配置 | 自研 |
| Material 库/质量 | 部分 gated | 中 | **扩展** | Library/Custom/CSV/质量 | 自研/许可 |
| Hole/Variable Table | 无 | 低 | **新建投影** | 表投影/视图 | 自研 |
| Custom Tables | 无 | 无 | **P2 依赖** | FeatureScript 运行时未实现 | 不适用 |
| STEP 导出 | blocked-license | 无 | **fail-closed/另立 ADR** | 3D InterOp 未授权 | blocked |
| 参考实现 | FreeCAD | 无 | **不适用** | 无 MBD/材料/表 | 不适用 |
| EDE | 存储/通知 | 中 | **仅存储/通知** | D-02 A | MIT |

### 3.2 模式矩阵（Onshape 1:1 采集/实现清单）

| 工具 | 主要模式/参数 | 选择/引用 | 失败/边界 |
|---|---|---|---|
| Tolerance | Precision 0–6；Default/No/Symmetric/Deviation/Limits/Min/Max/Basic/Fit；ANSI-ISO | 草图尺寸/特征字段 | 不可公差化/上下限错误/失败 |
| MBD 标注 | Datum/Dimension/Fillet/Min-Max/GTol/Weld/对齐；名称/帧/字符规则 | 面/尺寸/标注 | 非法字符/跨零件/派生只读/失败 |
| Inspection | Model/Datums/Characteristics/过滤/高亮/Copy link/CSV/STEP（许可） | 零件/复合/面/尺寸 | 缺引用/值不匹配/导出失败 |
| Appearance | 五级/color/transparency/tessellation/Appearances/Add face/pattern/导入/配置 | 零件/面/特征/草图/曲线 | 面移除/配置/失败 |
| Material | Library/Custom 8 属性/CSV/官方库/质量属性/共享 | 零件/面/特征/草图 | 无密度/CSV 错/失败 |
| Hole Table | 全部孔/自动更新/hover-click/Copy/列 | 孔特征/零件 | 无孔/更新/失败 |
| Variable Table | 标识符/类型/值/描述/Variable Studio/覆盖/引用 | 变量/表/文档 | 命名/覆盖/版本/失败 |
| Custom Tables | FeatureScript 表定义/P2 | — | 不实现 |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| F12-01 | Tolerance options + 可公差化字段 | S1/S5/S7 | V1 |
| F12-02 | MBD 标注 + 面引用/校验 | S1/S5/S7 | V2/V5 |
| F12-03 | Inspection 表 + 过滤/高亮/Copy/CSV | S5/S7 | V3 |
| F12-04 | 默认公差库 | S6/S7 | V4 |
| F12-05 | Appearance + Appearances 面板/导入/配置 | S5/S7/渲染 ADR | V6 |
| F12-06 | Material Library/Custom/CSV/质量 | S5/S7/许可 | V7 |
| F12-07 | Hole/Variable Table | S5/S7 | V8/V9 |
| F12-08 | UI 1:1/失败/undo/冷开/性能 | S2/S7/S8 | V11/V12/V14 |
| F12-09 | STEP 导出边界 | Legal/ADR | fail-closed |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | F-12 公差/标注/材料/表类型；RPC additive（CCB） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | MBD/Inspection/Appearance/Material/表 UI/面板/导出 | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 标注/高亮/外观/面选择 | 无 | 无 | 视觉/几何回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 无（STEP 导出另立 ADR） | 无 | 不适用 | 无 | 不涉及 |
| modeling-server | 公差/标注/Inspection 投影/材料/表 | params v2；公差/标注/材料/表 schema；ADR | 无 native（除 STEP 另立） | StandaloneDb + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 材料库/权限（消费） | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：旧 F-12 参数兼容；Custom/STEP gated/blocked；不批量改写。
- **发布**：本 AIRR 不发布（P1-B）；启用需 CCB/release owner + W0-B/真栈/
  oracle/Legal/STEP 许可/渲染 ADR。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params`；公差属于尺寸/特征参数；MBD 标注引用
  面/尺寸；Inspection/Hole/Variable 表是投影，不是第三份数据源（P0-06）；
  材料/外观是零件/面/配置属性；Custom Tables P2。
- **schema/迁移**：F-12 类型/字段需 manifest/schema/ADR；公差类型/Fit/标注/
  默认库/材料库/表；旧 fixture；unknown 拒绝；不批量改写。
- **事务边界**：公差编辑/标注/材料/外观走 FeatureOp 或属性事务；失败零变更；
  preview 零写；undo/组 S2-06；派生只读/Pause regeneration 时禁止编辑。
- **许可/安全**：STEP/3D InterOp blocked-license fail-closed；材料库/标准内容
  许可；CSV 导入安全；Copy link/CSV 导出的权限/过期/密码；不得假成功/静默
  fallback；日志不含私有路径/库内容。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记；外观不得绕过 iTwin
  WebGL 唯一渲染底座。

---

## 6. 性能与渲染

- F-12 preview/commit/rebuild、大 Inspection/材料库/表/200/1000；p50/p95/
  内存/取消；数值待 Owner。
- 预览：标注/高亮（橙/黄/蓝）/过滤器/Copy link；Appearance 颜色/透明/
  tessellation；无视觉基线前先采 Onshape live；PBR/材质观感另立 ADR。
- 表/材料/标注查询 O(1)/O(log n)；不阻塞事件循环；大表可取消。

---

## 7. 测试证据

- **单元/契约**：公差 11 类型/Fit/精度/可公差化字段；Datum/GTol/Weld 规则；
  Inspection 过滤/高亮/CSV；材料/外观/质量；Hole/Variable 表；Custom gated；
  旧参数兼容。
- **StandaloneDb**：MBD 标注/Inspection；Appearance/Material；表；失败零写；
  undo/redo；冷开；旧 fixture。
- **真栈 e2e**：公差→MBD→Inspection→CSV；材料→质量；外观/配置；Hole/Variable
  表；W0-B 证据绑定；push/冷开；公差/质量/表 oracle。
- **Onshape live 1:1**：F-12-01..03 字段/默认/禁用/选择/预览/失败/表；E3。
- **几何/oracle**：质量（密度×体积）、公差上下限、Inspection 行/列、表计数；
  容差按 STATUS-DEFINITIONS。
- **失败注入**：不可公差化/上下限错/跨零件/派生只读/无密度/CSV 错/STEP 许可/
  内核失败；零写/fail-closed。
- **known-red/残余**：F-12 全 M/gated；无 MBD/Inspection/材料库/表；Custom
  Tables P2；STEP blocked-license。

---

## 8. 回滚与发布

- **回滚方式**：F-12 flags/gated 类型；旧参数路径；不删数据/库。
- **数据迁移回滚**：backup/manifest；旧参数只读；公差/标注/材料/表版本化；
  不批量改写；无 schema downgrade。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest；私有
  native/材料库/证据不入公共仓。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布（P1-B）；启用需 CCB/release owner + W0-B/真栈/
  oracle/Legal/STEP 许可/渲染 ADR。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-B F-12-01..03 待采集/复核**（未 accepted 前不得标 `F`）
- P0 例外：**无新增**
- ADR：**需要**（MBD 公差/标注/Inspection 投影、默认公差库、材料库/质量、
  外观/渲染、表、STEP 许可、RPC/schema）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. 公差数据层/可公差化字段/Fit/ANSI-ISO；单线距离/弧长不支持；外部引用尺寸
   在 Inspection 不显示。
2. MBD 面-only/同零件/复合/派生只读/Pause regeneration/闭合复合不导出；
   STEP 许可/导出选项。
3. Inspection 表列/过滤/高亮/Copy link/CSV 邮件/密码/过期；Hole 行规则。
4. 默认公差库结构/Variable Studio/ISO 2768/Custom class/版本/权限。
5. Appearance 五级/配置面颜色/导入/tessellation/PBR 边界；Material 库/CSV/
   质量/共享/许可。
6. Hole/Variable Table 的投影/覆盖/版本/引用；Custom Tables P2 依赖。
7. UI 1:1/面板/错误/性能；W0-B 不可采集时 blocked-evidence。
8. RPC bump/新类型/配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称 F-12 三族完成；MBD/材料/表未实现，Custom Tables P2，STEP blocked。
- 不宣称 FreeCAD 有 MBD/材料/表等价或可作规范。
- 不宣称 P1-A/P1-B/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
