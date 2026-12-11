# AIRR — P1-B F-16 Configurations（Part Studio / Variable Studio）

- 标题：P1-B F-16 配置（List/Checkbox/Configuration variable、Configured
  features/properties、可见性/选项规则、动态抑制、插入实例、Variable Studio
  配置；Assembly 配置另归装配域）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：**P1-B** / F-16；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`F-16-01` Configurations；phase **P1B**
  （`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（Config 身份/输入表/覆盖求值、configured properties、
  可见性/选项规则、动态抑制、插入实例、RPC/schema）**。S6 数据最小集已预留
  ConfigId/ConfigContext/最小 overrides；本 AIRR 只评审 **F-16 实现就绪性**；
  完整配置/schema 必须另有 ADR。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。F-16 在矩阵中为 **P1-B**，本 AIRR 只做规划/ADR 就绪性，
> 不进入 P1-A 实现波次。本 AIRR 验收必须包含 Onshape live（W0-B F-16-01）与
> 配置/几何/属性 oracle；FreeCAD 无等价，不得补洞。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项保持 blocked，除非独立 Legal/ADR。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

F-16 是同一设计的变体/参数化产品能力；当前产品面：

- Configurations 仅按钮占位 M；无 Configuration panel/输入表/options；
- 无 List/Checkbox/Configuration variable（Length/Angle/Integer/Real/Text）；
- 无 Configure features/parameters、configured properties、part number/颜色/材料；
- 无 Configured suppression/dynamic suppress/checkbox-expression；
- 无 Visibility conditions/option rules/input propagation；
- 无插入配置实例/pattern 共享 seed config/Change configuration；
- 无 Variable Studio Configurations/Configured 不可发布；
- S6 仅预留最小 ConfigId/ConfigContext/overrides；
- 能力账本 1 行 M；无 full；
- 矩阵将 F-16 定为 P1-B。

**目标**：把 F-16 推进为 P1-B 可验收能力（Part Studio + Variable Studio）：

1. **Configuration panel**：多输入表；List/Checkbox/Configuration variable；
   Default 行；Add input；列名/行/值编辑；蓝色当前配置；预览切换；
2. **Configured features**：+ Configure features 模式；点特征/参数加列；悬停
   高亮；选择型参数对话框；Done；
3. **Configured properties**：Parts/Appearance/Assembly/自定义；part number
   生成；Exclude from properties/只读列规则；
4. **管理**：重命名/过滤/复制粘贴输入/Copy table/列行菜单/宽度/Tolerance
   options/动态抑制表达式/checkbox↔expression；
5. **可见性/选项规则/传播**：输入条件 is/is between、AND、仅 List option rules、
   隐藏取默认、自动修复、Input propagation；
6. **插入/实例**：Configurations 选择器/Set last viewed/Reset default/Generate/
   Change configuration/tooltip/pattern 共享 seed/Select same config/Set as default；
7. **Variable Studio Configurations**：取消 Insert into all；Configure 值/描述；
   整表/单变量插入；Configured 不可发布；Edit reference 接入上层配置；
8. **Assembly 配置**： mates/instances/patterns 配置归装配域，本 AIRR 只保留
   接口，不实现。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| F16-A1 | Configuration panel：多输入表/List/Default 行/Add input/列名/值/当前配置/预览；1:1 | E0/E1/E2/E3/E4/E5 |
| F16-A2 | Checkbox/Configuration variable（5 类型/Default-Min-Max/表达式/用量）；1:1 | E0/E1/E2/E3/E4/E5 |
| F16-A3 | Configure features：模式/参数列/悬停高亮/选择型参数/Done；1:1 | E0/E1/E2/E3/E4/E5 |
| F16-A4 | Configured properties：Parts/Appearance/Assembly/自定义/part number/Exclude/只读；1:1 | E0/E1/E2/E3/E4/E5 |
| F16-A5 | 管理：重命名/过滤/Copy-Paste 输入/Copy table/菜单/宽度/Tolerance；1:1 | E0/E1/E2/E3/E4/E5 |
| F16-A6 | 动态抑制/checkbox↔expression：特征/文件夹/实例；1:1 | E0/E1/E2/E3/E4/E5 |
| F16-A7 | 可见性/选项规则/Input propagation：AND/仅 List/隐藏默认/自动修复；1:1 | E0/E1/E2/E3/E4/E5 |
| F16-A8 | 插入/实例：选择器/last viewed/default/Generate/Change/tooltip/pattern seed/Select same；1:1 | E0/E1/E2/E3/E4/E5 |
| F16-A9 | Variable Studio Configurations：取消 Insert into all/Configure/插入/不可发布/Edit reference；1:1 | E0/E1/E2/E3/E4/E5 |
| F16-A10 | UI 1:1：面板/表/颜色/错误/树/配置下拉 | E2/E3 |
| F16-A11 | 失败/零写/undo/redo/push/冷开；配置/几何/属性 oracle | E0/E2/E5/E4 |
| F16-A12 | Onshape live：W0-B F-16-01 字段/默认/禁用/插入/失败/表 | E3 |
| F16-A13 | 200/1000 特征、多输入/多配置性能；不阻塞事件循环 | E6（数值待批） |

**F-16 边界**：本 AIRR 覆盖 Part Studio + Variable Studio 配置；**Assembly
配置**（mates/instances/patterns）归装配域，不在此实现；**FeatureScript 配置**
依赖 F-17 P2；**BOM/Release 配置**归 PLM/发布域；**完整配置 schema**另立 ADR。
F-16 为 P1-B，不在 P1-A 实现波次。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-B `F-16-01` 必须 `accepted` 或 `blocked-evidence`：

| 工具 | 需要采集的 live 行为 |
|---|---|
| Configurations | Panel/三类输入/Default/Configure features/参数列/Configured properties/Exclude/part number；动态抑制/checkbox 表达式；Visibility/Option rules/Input propagation；插入/实例/pattern seed/Select same；Variable Studio 配置/不可发布；失败 |

> FreeCAD 无配置系统等价（Spreadsheet/Alias 不是同一语义）；不得把 FreeCAD 的
> 默认/禁用/错误当规范。

### 1.4 非目标

- F-16 不进入 P1-A 实现波次；不实现 Assembly 配置/PLM/Release/BOM。
- FeatureScript 配置在 F-17 P2 未启用前不实现。
- 不建立第二套模型/参数权威；配置是覆盖/投影，不是第二事实源。
- 不批量改写旧参数；不做 schema downgrade；不宣称 P1-A/P1-B/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | F-16 参数/契约 | S6 ConfigId/ConfigContext 预留 | `packages/shared/src/` | 扩展（ADR） |
| 私有 modeling-server | F-16 evaluator | 无/M | 仓外私有 | 新建 |
| 私有 modeling-server | 参数/抑制/可见性 | 参数/抑制 partial | 仓外私有 | 扩展 |
| luban-cad/apps/web | F-16 UI | 按钮占位 | `apps/web/src/modules/part-studio/` | 新建 |
| luban-cad/packages/viewer | 显示/选择 | 预览/配置切换 | `packages/viewer/` | 复用 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用 |
| itwinjs-core | BIS/事务 | `BriefcaseTxns`、`ElementDrivesElement` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用 |
| EDE | 存储/通知 | EDE | `itwinjs-core` | 仅存储/通知（D-02 A） |
| FreeCAD | 参考 | 无等价 | `D:\Github\FreeCAD` | **不适用** |
| Onshape live | 1:1 规范 | W0-B F-16-01 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| Configuration panel/输入 | 无/M | 低 | **新建（S6/ADR）** | 三类输入/表/默认 | 自研 |
| Configured features/properties | 无 | 低 | **新建** | 参数列/属性/Exclude | 自研 |
| 可见性/选项规则/传播 | 无 | 低 | **新建** | AND/仅 List/自动修复 | 自研 |
| 动态抑制/表达式 | 部分抑制 | 低 | **扩展** | checkbox↔expr/特征/文件夹 | 自研 |
| 插入/实例 | 无 | 低 | **新建** | 配置选择/Generate/seed | 自研 |
| Variable Studio 配置 | S6/变量 | 中 | **扩展** | 取消 Insert all/不可发布 | 自研 |
| Assembly 配置 | 无 | 无 | **装配域** | 不在本 AIRR | 不适用 |
| FeatureScript 配置 | 无 | 无 | **F-17 P2** | 不实现 | 不适用 |
| 参考实现 | FreeCAD | 无 | **不适用** | 无等价 | 不适用 |
| EDE | 存储/通知 | 中 | **仅存储/通知** | D-02 A | MIT |

### 3.2 模式矩阵（Onshape 1:1 采集/实现清单）

| 工具 | 主要模式/参数 | 选择/引用 | 失败/边界 |
|---|---|---|---|
| Panel/输入 | List/Checkbox/Config variable（Length/Angle/Integer/Real/Text）；Default/Add/列行/值/预览 | 特征/参数/实例/变量 | 命名/类型/可见性/失败 |
| Configure features | + 模式/参数列/悬停高亮/选择型对话框/Done | 特征/参数 | 不可配置/选择失败 |
| Properties | Parts/Appearance/Assembly/自定义/part number/Exclude/只读 | 对象/属性/配置 | 只读/排除/生成失败 |
| 可见性/规则 | is/is between/AND/仅 List option rule/隐藏默认/自动修复/传播 | 输入/选项 | 条件非法/默认隐藏/失败 |
| 动态抑制 | 特征/文件夹/实例 Configure suppression/checkbox↔expr | 树/实例/表达式 | 移除/自动转回/失败 |
| 插入/实例 | Configurations 选择/Set last viewed/Reset default/Generate/Change/tooltip/pattern seed/Select same | Part Studio/Assembly/实例 | 配置缺失/共享/失败 |
| Variable Studio | 取消 Insert all/Configure/插入整表-单变量/不可发布/Edit reference | 变量/表/配置 | 发布/引用/失败 |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| F16-01 | Panel/三类输入/Default/预览 | S6/S7 | F16-A1/A2 |
| F16-02 | Configure features/参数列 | S5/S7 | F16-A3 |
| F16-03 | Configured properties/Exclude/part number | S5/S7 | F16-A4 |
| F16-04 | 管理/过滤/Copy-Paste/Copy table/Tolerance | S7 | F16-A5 |
| F16-05 | 动态抑制/表达式 | S2-04/S7 | F16-A6 |
| F16-06 | 可见性/选项规则/传播 | S7 | F16-A7 |
| F16-07 | 插入/实例/pattern seed/Select same | S1/S2/S7 | F16-A8 |
| F16-08 | Variable Studio 配置 | S6/S7 | F16-A9 |
| F16-09 | UI/失败/undo/冷开/性能 | S7/S8 | F16-A10..A13 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | F-16 输入/配置/属性/可见性类型；RPC additive（CCB） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | Configuration panel/表/属性/可见性/插入/VS 配置 | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 配置预览/切换/实例显示 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 无 | 不涉及 |
| modeling-server | 配置覆盖/求值/属性/可见性/抑制 | config schema/ADR | 无 native | StandaloneDb + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 配置/发布（消费） | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：旧参数/无配置文档兼容；Assembly 配置/FeatureScript 配置 gated；
  不批量改写。
- **发布**：本 AIRR 不发布（P1-B）；启用需 CCB/release owner + W0-B/真栈/
  oracle/Legal/ADR。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params`；配置是输入/覆盖/属性/可见性/抑制，
  不是第二模型；ConfigId/ConfigContext/overrides 按 S6；缓存 key 必须含配置。
- **schema/迁移**：F-16 输入/配置/属性/规则需 manifest/schema/ADR；旧无配置
  文档/参数；旧 fixture；unknown 拒绝；不批量改写。
- **事务边界**：配置编辑/插入实例走 FeatureOp/属性事务；失败零变更；preview
  零写；undo/组 S2-06；配置默认/排除/只读规则不得静默改事实。
- **许可/安全**：无新增内核/许可；属性/part number/BOM 需权限；不得假成功/
  静默 fallback；日志不含私有路径。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- F-16 preview/commit/rebuild、多输入/多配置/200/1000；p50/p95/内存/取消；
  数值待 Owner。
- 预览：配置切换/颜色/材料/显示；无视觉基线前先采 Onshape live。
- 配置/属性查询 O(1)/O(log n)；不阻塞事件循环；大表可取消。

---

## 7. 测试证据

- **单元/契约**：三类输入/类型/默认/可见性/选项规则/属性/Exclude/插入 seed；
  旧参数兼容。
- **StandaloneDb**：Panel/Configure features/Properties/动态抑制/插入实例/VS
  配置；失败零写；undo/redo；冷开；旧 fixture。
- **真栈 e2e**：List/Checkbox/Variable × features/properties × 可见性 × 插入；
  W0-B 证据绑定；push/冷开；配置/几何/属性 oracle。
- **Onshape live 1:1**：F-16-01 字段/默认/禁用/插入/失败/表；E3。
- **几何/oracle**：配置下几何/体积/属性/part number/材料/颜色；容差按
  STATUS-DEFINITIONS。
- **失败注入**：命名/类型/可见性/默认隐藏/只读/配置缺失/发布/F-Script 失败；
  零写/fail-closed。
- **known-red/残余**：F-16 仅按钮占位；无 panel/输入/属性/可见性/插入/VS 配置；
  Assembly 配置未实现；Custom Features P2。

---

## 8. 回滚与发布

- **回滚方式**：F-16 flags/旧无配置路径；Assembly/FeatureScript 配置 gated；
  不删数据。
- **数据迁移回滚**：backup/manifest；旧参数只读；配置/属性/规则版本化；不批量
  改写；无 schema downgrade。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布（P1-B）；启用需 CCB/release owner + W0-B/真栈/
  oracle/Legal/ADR。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-B F-16-01 待采集/复核**（未 accepted 前不得标 `F`）
- P0 例外：**无新增**
- ADR：**需要**（Config 身份/输入/覆盖、properties/可见性/抑制、插入实例、
  RPC/schema）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. ConfigId/ConfigContext/overrides 与 S6 的接口；配置缓存/冷开/引用。
2. List/Checkbox/Config variable 的准确语义/默认/最小最大/表达式；Text/F-Script。
3. Configured properties/Exclude/part number/BOM/Release 的边界。
4. 可见性/选项规则/输入传播的自动修复/权限/跨文档。
5. 动态抑制/checkbox↔expression/Assembly 配置（另域）。
6. 插入/实例/pattern seed/Select same 的 live 语义。
7. Variable Studio 配置/插入/不可发布/Edit reference。
8. UI 1:1/性能；W0-B 不可采集时 blocked-evidence；RPC bump/配对发布。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称 F-16 Configurations 完成；仅按钮占位，Assembly 配置未实现。
- 不宣称 FreeCAD 有配置等价或可作规范。
- 不宣称 P1-A/P1-B/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
