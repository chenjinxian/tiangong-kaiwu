# AIRR — F-9 参数化 / 数据复用特征族（Variable / Derived / Query Variable / Composite Part / Tag / Custom Features）

- 标题：F-9 参数化与数据复用（Variable 为 P1-A；Derived/Query/Composite/Tag
  为 P1-B；Add Custom Features 为 P2/out-of-scope）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Draft / Pending；未签字**）
- 关联需求：P1-A/P1-B/P2 / F-9；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`F-9-01` Derived（**P1B**）、`F-9-02` Variable（**P1A**）、
  `F-9-03` Query Variable（**P1B**）、`F-9-04` Composite Part（**P1B**）、
  `F-9-05` Tag（**P1B**）、`F-9-06` Add Custom Features（**P2/out-of-scope**）
  （`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（Variable Studio/文档级作用域、表达式/单位、Derived
  跨文档/版本引用、Query 选择语义、Composite 成员身份、Tag 元数据、RPC/schema）**。
  ADR-MAP-01/07/08、S6 数据最小集已冻结方向；本 AIRR 只评审 **F-9 实现就绪性**；
  新类型/跨文档引用/schema 必须另有 ADR。

> 状态：**Draft / Pending Owner；不是批准、不是实现授权、不是 Gate/Stage/release 证据。**
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。F-9 跨 P1-A/P1-B/P2：**只有 Variable（F-9-02）在 P1-A**；
> Derived/Query/Composite/Tag 在 P1-B；Add Custom Features 在 P2/out-of-scope，
> 本 AIRR 不实现 FeatureScript 运行时/沙箱。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项（ACIS/TrueForm/跨文档资产等）保持 blocked，除非独立 Legal/ADR。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

F-9 是参数驱动与跨文档复用的核心；当前产品面：

- Variable 仅 per-PS 变量表 partial；无文档级 Variable Studio、完整 Assigned/
  Measured/CSV/表达式/数组/即时创建/全量改名传播；
- Derived gated；无跨文档/版本、placement/base MC、include MC/properties、
  子特征列表、更新/循环/可见性；
- Query Variable gated；无 Created by/Owned by/准则/All bodies/Edge convexity/
  Adjacent/Shared、Evaluate on use、附加查询；
- Composite Part gated；无 closed/open、成员消耗、MC 所有权、release/export；
- Tag gated；无 Frame/Form/PCB holes/Standard Content 及其约束；
- Add Custom Features 为 P2/out-of-scope；无 FeatureScript 运行时；
- 能力账本 6 行 partial/gated/P2；无 full；
- 跨文档引用/version pin/ACL 依赖 S6（数据最小集）未闭合。

**目标**：按矩阵 phase 推进：

1. **Variable（P1-A）**：Variable Studio/文档级与 per-PS；Assigned
   Length/Angle/Number/Any；Measured Distance/Length/Diameter；From table CSV；
   `#name`/表达式/自动补全/数组/即时创建/Update all references；Feature list
   位置语义；
2. **Derived（P1-B）**：插入 Part Studios/零件/曲面/曲线/草图/平面/活动钣金/
   MC；同文档/其他文档/版本；搜索/过滤/released；Placement origin/MC/Base MC；
   Include MC/properties；子特征；版本链接/更新；单向/无环/不可重复派生；
3. **Query Variable（P1-B）**：Created by/Owned by、准则、All solid bodies、
   Edge convexity、Adjacent/Shared、附加查询 Union/Subtract/Intersection、
   Evaluate on use/Show selection/空查询/首个有效；
4. **Composite Part（P1-B）**：closed/open、成员消耗、MC 所有权、元数据/
   release/export/BOM、Dissolve/Ignore；
5. **Tag（P1-B）**：Frame/Form/PCB holes/Standard Content 及每 Part Studio
   唯一性/性能提示；
6. **Add Custom Features（P2/out-of-scope）**：仅保留边界；不实现 FeatureScript
   运行时/沙箱/跨文档发布。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| Y1 | Variable：Assigned/Measured/类型/单位/命名/Feature list 位置；1:1 | E0/E1/E2/E3/E4/E5 |
| Y2 | Variable：`#name`/表达式/自动补全/数组/即时创建/Update all references；1:1 | E0/E1/E2/E3/E5 |
| Y3 | Variable：CSV From table（来源/行列访问/Single-Array-Map/换算/错误）；1:1 | E0/E1/E2/E3/E4/E5 |
| Y4 | Derived：插入对象/同-其他文档/版本/搜索/过滤/released；1:1 | E0/E1/E2/E3/E4/E5 |
| Y5 | Derived：Placement origin/MC/Base MC/Include MC-properties/子特征；1:1 | E0/E1/E2/E3/E4/E5 |
| Y6 | Derived：版本链接/更新/单向/无环/不可重复/可见性/性能；1:1 | E0/E1/E2/E3/E4/E5 |
| Y7 | Query Variable：选择类型/准则/All bodies/Edge convexity/Adjacent-Shared、Evaluate on use/Show/附加查询；1:1 | E0/E1/E2/E3/E5 |
| Y8 | Composite：closed/open/成员消耗/MC 所有权/元数据/release/export/Dissolve；1:1 | E0/E1/E2/E3/E4/E5 |
| Y9 | Tag：Frame/Form/PCB holes/Standard Content/唯一性/性能提示；1:1 | E0/E1/E2/E3/E4/E5 |
| Y10 | UI 1:1：字段/默认/单位/禁用/选择/Final/失败/树 | E2/E3 |
| Y11 | 失败/零写/undo/redo/push/冷开/引用迁移 | E0/E2/E5 |
| Y12 | Onshape live：W0-B F-9-01..05；F-9-06 P2/out-of-scope | E3 |

**F-9 边界**：Variable 本 AIRR 做 P1-A；Derived/Query/Composite/Tag 本 AIRR 做
P1-B 规划与就绪性；Add Custom Features 明确 P2/out-of-scope，本 AIRR 不实现。
配置（Configurations）归 F-16；跨文档 ACL/version pin 归 S6；装配/BOM 归装配域。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，W0-B `F-9-01..05` 必须 `accepted` 或 `blocked-evidence`：

| 工具 | 需要采集的 live 行为 |
|---|---|
| Variable | Variable Studio/文档级 vs per-PS；Assigned/Measured/CSV；`#`/表达式/自动补全/数组/即时创建/Update all/Feature 位置/失败 |
| Derived | 插入对象/同-其他文档/版本/released/搜索/过滤；placement/MC/Base MC；include MC/properties；子特征；更新/循环/可见性/失败 |
| Query Variable | Created by/Owned by/准则/All bodies/Edge convexity/Adjacent-Shared；Evaluate on use/Show；附加查询；空/首个有效/失败 |
| Composite | closed/open/成员消耗/MC/元数据/release/export/BOM/Dissolve-Ignore/显隐 |
| Tag | Frame/Form/PCB holes/Standard Content/唯一性/Cut list 列/性能提示/失败 |
| Custom Features | P2/out-of-scope：仅记录边界，不采集为实现门 |

> FreeCAD Spreadsheet/Expressions 仅作 Variable 算法参考；FreeCAD 无 Derived
> 版本链接/Query Variable/Composite/Tag/FeatureScript；不得把 FreeCAD 的默认/
> 禁用/错误当规范。

### 1.4 非目标

- Add Custom Features 不实现；不引入 FeatureScript 运行时/沙箱/跨文档发布。
- Derived/Query/Composite/Tag 不进入 P1-A 实现波次（矩阵 P1B）。
- 不实现 Configurations（F-16）、装配 mate/BOM/PDM；不复刻跨文档 ACL。
- 不批量改写旧参数；不做 schema downgrade；不宣称 P1-A/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | F-9 参数/契约 | Variable partial；其他无/gated | `packages/shared/src/rpc/` | 复用/扩展（新类型 ADR） |
| luban-cad/packages/shared | 数据/引用 | typed tabs/version refs/config（S6） | `packages/shared/src/` | 依赖 S6；不另立 |
| 私有 modeling-server | F-9 evaluator | Variable partial；Query/Derived/Composite/Tag 无 | 仓外私有 | 扩展/新实现 |
| 私有 modeling-server | 表达式/CSV | 表达式求值/单位 | 仓外私有 | 复用/扩展；安全解析 |
| luban-cad/apps/web | F-9 UI | Variable table partial；其他 gated | `apps/web/src/modules/part-studio/` | 扩展/新建 |
| luban-cad/packages/viewer | 显示/选择 | 选择/高亮/子特征 | `packages/viewer/` | 复用 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用 |
| itwinjs-core | BIS/事务 | `BriefcaseTxns`、`ElementDrivesElement` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用 |
| EDE | 存储/通知 | EDE | `itwinjs-core` | 仅存储/通知（D-02 A） |
| FreeCAD | 算法参考 | Spreadsheet/Expressions | `D:\Github\FreeCAD` | **仅 Variable 参考** |
| Onshape live | 1:1 规范 | W0-B F-9-01..05 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| Variable | 现有 per-PS 变量表 | 中 | **扩展 P1-A 全矩阵** | 文档级/类型/CSV/表达式/数组/传播 | MIT/自研 |
| Derived | 无/gated | 低 | **P1-B 新建** | 跨文档/版本/placement/子特征 | MIT/自研；S6 |
| Query Variable | 无/gated | 低 | **P1-B 新建** | 选择类型/准则/求值 | MIT/自研 |
| Composite | 无/gated | 低 | **P1-B 新建** | closed/open/成员/MC/release | MIT/自研 |
| Tag | 无/gated | 低 | **P1-B 新建** | Frame/Form/PCB/Standard Content | MIT/自研 |
| Custom Features | 无/P2 | 无 | **out-of-scope** | FeatureScript 运行时/沙箱 | 不适用 |
| 表达式/CSV | 现有 | 中 | **复用/加固** | 单位/安全/错误 | MIT |
| 参考实现 | FreeCAD Spreadsheet | 中 | **仅 Variable 参考** | 无其他 F-9 等价 | LGPL/需 Legal（不复制） |
| EDE | 存储/通知 | 中 | **仅存储/通知** | D-02 A | MIT |

### 3.2 模式矩阵（Onshape 1:1 采集/实现清单）

| 工具 | 主要模式/参数 | 选择/引用 | 失败/边界 |
|---|---|---|---|
| Variable | Assigned Length/Angle/Number/Any；Measured Distance/Length/Diameter；CSV；`#`/表达式/数组/即时创建/全量改名 | 变量/CSV 行列/特征/测量实体 | 命名非法/类型/单位/循环/CSV 缺失/失败 |
| Derived | 对象/同-其他文档/版本/released；placement/MC/Base MC；include MC/properties；子特征 | Part Studio/零件/曲面/曲线/草图/平面/钣金/MC | 无版本/循环/重复/ACL/源删除/失败 |
| Query Variable | Created/Owned by/准则/All bodies/Edge convexity/Adjacent-Shared；Evaluate/Show；附加查询 | 实体/特征/查询变量/边面点 | 空查询/首个有效/求值失败 |
| Composite | closed/open；成员消耗；MC；元数据/release/export/BOM；Dissolve/Ignore | 零件/曲面/曲线/点/组合 | 成员/组合重叠/MC/导出/失败 |
| Tag | Frame/Form/PCB holes/Standard Content；唯一性；Cut list/PCB 元数据 | 草图轮廓/零件/孔/组合/MC | 唯一性冲突/性能/失败 |
| Custom Features | P2/out-of-scope | — | 不实现 |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| F9-01 | Variable P1-A：类型/单位/CSV/表达式/数组/传播/UI | S5/S6/S7 | Y1/Y2/Y3 |
| F9-02 | Derived P1-B：对象/文档/版本/placement/子特征/更新 | S1/S6/S7 | Y4/Y5/Y6 |
| F9-03 | Query Variable P1-B：选择类型/准则/求值/附加查询 | S1/S5/S7 | Y7 |
| F9-04 | Composite P1-B：closed/open/成员/MC/release/export | S1/S2/S7 | Y8 |
| F9-05 | Tag P1-B：四 purpose/唯一性/Cut list/PCB | S1/S5/S7 | Y9 |
| F9-06 | UI 1:1/Final/错误/树 | S7 | Y10 |
| F9-07 | 失败/undo/冷开/引用迁移/性能 | S1/S2/S8 | Y11 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | F-9 参数/类型/引用；RPC additive（CCB） | 无（类型层） | 无 | tsc/vitest/contract-freeze | 先发 |
| web | Variable/Derived/Query/Composite/Tag UI/树/错误 | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | 选择/高亮/子特征/组合显示 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 无 | 不涉及 |
| modeling-server | Variable/Query/Derived/Composite/Tag evaluator/参数 | params v2；引用/元数据 schema；ADR | 无 native | StandaloneDb + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 版本 refs/ACL（消费） | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：旧 per-PS 变量兼容；Derived/Query/Composite/Tag gated；不批量改写。
- **发布**：本 AIRR 不发布；启用需 CCB/release owner + W0-B/真栈/oracle/Legal。

---

## 5. 数据/事务/安全

- **数据事实源**：iModel/BIS + `params`；Variable 值/表达式/单位是事实；Derived
  源/版本/placement 是参数；Query 选择/求值模式是参数；Composite 成员/MC 归属；
  Tag 元数据；Custom Features 不在本 AIRR。
- **作用域**：Variable Studio/文档级 vs per-PS 的作用域/覆盖/Feature list 位置；
  Query 持久选择 vs Evaluate on use；Derived 版本 pin/链接；Composite closed
  消耗/open 不消耗；Tag 每 Part Studio 唯一性。
- **schema/迁移**：F-9 新类型/字段需 manifest/schema/ADR；旧 per-PS 变量迁移；
  跨文档引用/S6；旧 fixture；unknown 拒绝；不批量改写。
- **事务边界**：Variable 改动传播所有使用处=一次逻辑操作；Derived 更新/Query
  求值/Composite/Tag 走 FeatureOp；失败零变更；preview 零写；undo/组 S2-06。
- **许可/安全**：表达式/CSV 解析必须安全（无任意代码执行）；FeatureScript 不
  实现；跨文档 ACL/版本；不得假成功/静默 fallback；日志不含私有路径/资产。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- F-9 preview/commit/rebuild、大变量表/CSV/大查询/Derived 大 Part Studio/200/
  1000；p50/p95/内存/取消；数值待 Owner。
- 预览：灰/透明/橙色、Show final/previous（S7）；Final 下游变化；错误/循环提示；
  无视觉基线变更前先采 Onshape live。
- 变量/查询/组合/Tag 查询 O(1)/O(log n)；不阻塞事件循环；大 CSV/Derived 可取消。

---

## 7. 测试证据

- **单元/契约**：Variable 类型/单位/表达式/数组/CSV/传播/循环；Derived 源/版本/
  placement/循环/重复；Query 选择/求值/空；Composite closed/open/MC；Tag 唯一性；
  Custom gated；旧参数兼容。
- **StandaloneDb**：Variable/Derived/Query/Composite/Tag 模式矩阵；失败零写；
  undo/redo；冷开；旧 fixture；跨文档引用（如可用）。
- **真栈 e2e**：Variable 驱动下游/更新；Derived 同-其他文档/版本/更新；Query
  求值；Composite/Tag；W0-B 证据绑定；push/冷开；几何/引用 oracle。
- **Onshape live 1:1**：F-9-01..05 字段/默认/禁用/选择/预览/失败/树；E3。
- **失败注入**：命名/类型/单位/循环/CSV/无版本/ACL/重复派生/空查询/唯一性/
  内核失败；零写/fail-closed。
- **known-red/残余**：Variable 仅 per-PS；Derived/Query/Composite/Tag gated；
  Custom Features P2/out-of-scope；S6 引用未闭合。

---

## 8. 回滚与发布

- **回滚方式**：F-9 flags/旧 per-PS 变量路径；P1-B 工具 gated；不删数据。
- **数据迁移回滚**：backup/manifest；旧变量只读；引用/版本/元数据版本化；不批量
  改写；无 schema downgrade。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest；私有
  native/文档证据不入公共仓。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；启用需 CCB/release owner + W0-B/真栈/oracle/Legal。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**W0-B F-9-01..05 待采集/复核**；F-9-06 P2/out-of-scope
- P0 例外：**无新增**
- ADR：**需要**（Variable 作用域/表达式、Derived 跨文档/版本、Query 选择、
  Composite 成员、Tag 元数据、RPC/schema）
- Owner 签字：**Pending**
- 结论：**Pending**（批准 / 修改后批准 / 拒绝）

### 9.1 开放问题

1. Variable Studio/文档级 vs per-PS 作用域/覆盖/Feature list 位置；表达式语言/
   单位/函数；CSV 安全/换算。
2. Derived 跨文档/版本 pin/链接/更新/ACL/源删除；同 Part Studio 重复派生限制；
   placement/MC/properties/子特征。
3. Query Variable 的 Evaluate on use/持久选择/空查询/首个有效/附加查询；查询
   依赖与失效。
4. Composite closed 消耗/open 不消耗/成员重叠/MC 所有权/export/BOM/release/
   Dissolve。
5. Tag 四 purpose/每 Part Studio 唯一性/Cut list/PCB 元数据/性能提示。
6. Add Custom Features P2/out-of-scope 的边界；FeatureScript 运行时/沙箱不在
   本阶段。
7. UI 1:1/Final/错误/树；200/1000 性能；W0-B 不可采集时 blocked-evidence。
8. RPC bump/新类型/配对发布；S6 版本引用/ACL 依赖。

---

## 10. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用。
- 不宣称 F-9 全部完成；Variable 仅 partial，Derived/Query/Composite/Tag 未实现，
  Add Custom Features 明确 P2/out-of-scope。
- 不宣称 FreeCAD Spreadsheet/Expressions 是 Onshape 规范。
- 不宣称 P1-A/P1-B/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
