# P1 AIRR Batch 5（数据 / UI / 证据 / F-17 边界）评审议程（2026-12-08）

> 状态：**Proposed review agenda；不是 AIRR 批准、不是实现授权、不是 W0 证据、
> 不是 Gate/Stage/release 结论。**
> 依据：`AIRR-P1-REVIEW-PACKET-2026-12-08.md`、Batch 0/1 决策记录、Owner
> 2026-12-08 `D-P1-01` 选项 A（两环 Phase 1）、Onshape live 1:1、FreeCAD 仅作
> 实现参考。
> 证据快照：矩阵 145 行；W0 `reviewed=5`、`not-collected=140`、`accepted=0`；
> W0-B P1B 17 行全部 `not-collected`；W0-C 22 行全部 `not-collected`。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release.**
> D-R7 归 Batch 4 裁决（Batch 0 指定）；本议程只记录依赖与影响，不重复裁决。
> 本议程不是 P1-A/P1-B 开工授权。

---

## 1. 批次目标

1. 对 4 份横切/边界 AIRR（S6 数据最小集、S7 UI 框架、S8 证据与规模、
   F-17 FeatureScript 边界）做**规划与实现就绪性**评审。
2. 明确 S6/S7/S8 与 Batch 1–4 的依赖顺序；确认 F-17 为 **P2/out-of-scope**。
3. 记录 D-R7 对 S6/S7/S8/F-17 的影响；在 D-R7 未决时不得假定 P1B 可实现。
4. 锁定证据门：W0-B P1B 17 行 + W0-C 22 行 + W0-A/W0-B P1A 的当前状态；
   `accepted=0` 不变。
5. 明确：S6/S7/S8 是 P1-A 的使能项，但不是功能实现；F-17 不实现、不占位。
6. 明确：**P1B 不阻塞 P1A** 是 D-R7 的建议方向（Batch 3/4 一次性裁决）；本批
   消费该结论，但不重复裁决。未实现 P1B 能力保持 gated/blocked，不占位、不假成功。

**非目标**：

- 不在本议程批准实现、不新增 schema/RPC/UI/FeatureType、不改产品代码。
- 不以 S8 的“证据体系”宣称任何功能完成；不以 S6/S7 的框架评审替代逐行
  Onshape live 证据。
- 不将 F-17 拉回 Phase 1；不以 gated/占位入口冒充 FeatureScript。
- 不改变 Batch 4 的内核/许可/显示/标准库阻塞；不代替 Legal。
- 不改变 Gate/Stage/release。

---

## 2. AIRR 清单与状态（4 份，全部 Draft/Pending）

| # | AIRR | 范围 | 关联行 | 状态 | 需 ADR | 关键阻塞 |
|---|---|---|---|---|---|---|
| 1 | `AIRR-P1A-DATA-MINIMUM-2026-12-08` | S6 typed tabs/version refs/config 身份/Where Used 预留/迁移 | `FT-09`、`FT-10`、`F-9-01..06`、`F-16-01`、`UI-08`（10 行） | Draft/Pending | 是：tab/ref/config schema、RPC（AIRR 提议 `interfaceVersion` 1.89.0 → 1.90.0，CCB 决定） | 旧 label/旧 configId/旧 refs dual-read；版本 ref pin/无 head fallback；config 身份 vs 完整配置；checkpoint 默认 OFF |
| 2 | `AIRR-P1A-UI-FRAMEWORK-2026-12-08` | S7 命令/表单/选择/预览/HITL/树/草图诊断/错误/i18n | `UI-01..UI-10`（10 行），并覆盖 `SK-E/K/D/G`、`F-*`、`FT-*` 的 UI 验收框架 | Draft/Pending | 是：form model/诊断/RPC（既有 ADR 方向已批准，非本 AIRR 批准；新增需实现级 ADR） | 每 UI 行 Onshape live；form model 单一来源；`FeatureDialog` 重构；无第二选择/undo/预览/事务权威 |
| 3 | `AIRR-P1A-EVIDENCE-SCALE-2026-12-08` | S8 W0-A/W0-B、真栈、oracle、失败/undo/冷开、200/1000、CI/治理 | 全部 145 行（尤其 E3/E4/E5/E6） | Draft/Pending | 否（流程/证据工具）；若新增证据 RPC/schema/CI 发布门，另立 ADR | W0 live 访问/复核人；真栈家族矩阵；性能预算 PB-SK/AT-12 Pending；证据过期/supersede |
| 4 | `AIRR-P2-F17-FEATURESCRIPT-BOUNDARY-2026-12-08` | F-17 FeatureScript/Custom Features 边界 | `F-17-01`、`F-9-06`（2 行，P2/X） | Draft/Pending | 当前不需要；未来重启需独立 ADR/Legal/安全/沙箱 | 任意代码执行/沙箱/供应链；Custom Tables 依赖；UI 不得占位 |

> 4 份均为 **Draft / Pending；未签字**。本议程不预填任何批准。

---

## 3. 覆盖矩阵行与证据状态

### 3.1 S6 数据最小集覆盖行（10 行）

> 来源：`docs/parity/phase1-parity-matrix.json`。全部 `not-collected` /
> `not-started`；S6 只覆盖**身份/最小持久/查询边界**，不覆盖 F-9/F-16 的完整
> 功能行为。

| 矩阵行 | 内容 | phase | W0 证据 | S6 边界 |
|---|---|---|---|---|
| `FT-09` | Variables/Variable Studio 行 | P1A/P1B | `not-collected` | 只做数据行/身份；变量求值/UI 归 S4/S7/F-9-02 |
| `FT-10` | Configurations 树行 | P1B | `not-collected` | 只做 ConfigId/ConfigContext 预留；完整配置归 F-16 |
| `F-9-01` | Derived | P1B | `not-collected` | 只做 version/ref 身份；Derived 特征行为归 F-9 |
| `F-9-02` | Variable | P1A | `not-collected` | 只做变量表/身份；求值/表达式/UI 归 F-9/S4 |
| `F-9-03` | Query Variable | P1B | `not-collected` | 只做引用/查询边界预留；Query 求值归 F-9 |
| `F-9-04` | Composite Part | P1B | `not-collected` | 只做 tab/引用身份；Composite 生命周期归 F-9 |
| `F-9-05` | Tag | P1B | `not-collected` | 只做元数据/引用边界；Tag 语义归 F-9 |
| `F-9-06` | Add Custom Features | P2 | `not-collected` | 不实现；F-17 out-of-scope；不占位 |
| `F-16-01` | Configurations | P1B | `not-collected` | 只做 Config 身份/最小 overrides；完整配置归 F-16 |
| `UI-08` | 配置 UI | P1B | `not-collected` | 不实现完整配置 UI；S7 框架/门控；F-16 消费 |

> **边界声明**：S6 的 `ConfigId/ConfigContext/overrides` 是 **P1-B Configurations
> 的身份/最小持久前置**，不等于 Configurations 功能完成；`F-16` 的完整面板/
> configured features/properties/可见性/插入/VS 配置仍由 F-16 AIRR 负责。
> 同理，`F-9-01/03/04/05/06` 的数据身份由 S6 覆盖，特征行为/FeatureScript 分别由
> F-9/F-17 负责。

### 3.2 S7 UI 框架覆盖行（10 行直接 + 框架验收）

| 矩阵行 | 内容 | phase | W0 证据 | 说明 |
|---|---|---|---|---|
| `UI-01` | Ribbon/命令/能力门禁 | P1A | `not-collected` | 入口/标签/顺序/快捷键/disabled/hidden 1:1 |
| `UI-02` | 特征对话框全选项/默认值 | P1A | `not-collected` | manifest-driven form；不手写第二套 |
| `UI-03` | 草图工具条/约束/尺寸 | P1A | `not-collected` | 工具状态机/创建/编辑/约束/尺寸 |
| `UI-04` | 草图诊断三面板 | P1A | `not-collected` | DOF/Constraint manager/Profile inspector |
| `UI-05` | 特征树交互 | P1A | `not-collected` | insert/delete/reorder/rollback/suppress |
| `UI-06` | 选择/预览/HITL/失败恢复 | P1A | `not-collected` | 唯一选择权威、零写预览、HITL |
| `UI-07` | 变量/表达式/单位 UI | P1A | `not-collected` | 与 S6/S4/F-9 对齐 |
| `UI-08` | 配置 UI | P1B | `not-collected` | P1B；须 D-R7 与 F-16/S6 依赖 |
| `UI-09` | v2 sketch read/edit UI | P1A | `not-collected` | v2 默认 off；不等于完成 |
| `UI-10` | 全量入口覆盖（含 gated 诚实禁用） | P1A | `not-collected` | 76 项能力（25 full/51 gated）；gated 必须诚实 |

> S7 还覆盖 `SK-E/K/D/G`、`F-*`、`FT-*` 的 **UI 验收框架**（选择/表单/预览/
> 树/诊断/错误），但**不宣称这些行完成**。每行仍需自己的 AIRR + Onshape live
> 证据 + 玄镜 E0–E5；S7 不替代 F-2/F-3/…/F-16 的功能评审。
> D-R10 已记录：F-1 由 **S7 + F-13/14/15** 覆盖，不单列 Feature Entry AIRR；
> F-1 仍需 W0-C live 证据。

### 3.3 S8 证据与规模：全部 145 行

| 证据集 | 行数 | 当前状态 | 说明 |
|---|---:|---|---|
| W0-A 草图 | 70 | 5 `reviewed`（`SK-C13` Conic、`SK-C20` Text、`SK-K10` Normal、`SK-K14` Curvature、`SK-K15` Flow）+ 65 `not-collected`；`accepted=0` | `reviewed` ≠ accepted |
| W0-B P1A 特征 | 34 | 全部 `not-collected` | 含 F-1/F-2/F-3/F-4/F-5/F-7/F-8/F-9-02/F-13/14/15 |
| W0-B P1B 特征 | 17 | 全部 `not-collected` | F-4-04、F-6、F-9-01/03/04/05、F-10/11/12、F-16 |
| W0-C 树/UI | 22 | 全部 `not-collected` | `FT-01..FT-12` + `UI-01..UI-10` |
| out-of-scope | 2 | `not-collected` | `F-9-06`、`F-17-01`；不采为实现门 |
| **合计** | **145** | **`reviewed=5`、`not-collected=140`、`accepted=0`** | 未 accepted 143 + out-of-scope 2；未采集 138 |

> **口径说明**：队列“未 accepted 143”= 145 − 2 out-of-scope，包含 5 个
> `reviewed`（未 `accepted`）；矩阵 raw `not-collected=140` 含 2 个 out-of-scope。
> 按 raw 状态，in-scope 未采集 = 140 − 2 = **138**。该差异是计数口径，不改变
> 证据状态；Batch 3 议程已记录同一差异。

> S8 只定义“如何证明”；S8 AIRR 评审/批准**不采集证据、不产生 accepted**。
> 200/1000、1k/5k 的性能预算/机器/fixture/seed 仍待 Owner 批准（PB-SK/AT-12）；
> 本议程不写具体数字。

### 3.4 F-17 边界覆盖行（2 行，P2/out-of-scope）

| 矩阵行 | 内容 | phase | W0 证据 | 结论 |
|---|---|---|---|---|
| `F-17-01` | Custom Features/FeatureScript | P2 | `not-collected` | **P2/out-of-scope**；Phase 1 不实现、不占位 |
| `F-9-06` | Add Custom Features（FeatureScript） | P2 | `not-collected` | **P2/out-of-scope**；与 F-17 同一能力入口 |

> D-R9 已确认 F-17/F-9-06 为 P2/out-of-scope（Batch 0 决策记录）。本批只确认
> 边界、入口行为与重启条件；不批准实现。

---

## 4. D-R7 依赖与 gated 诚实

### 4.1 现状

- D-R7 自 Batch 0 起保持 **open**；Batch 0 记录指定 **Batch 4 裁决**；Batch 3
  议程也把 D-R7 纳入 Batch 3 并允许延到 Batch 4。
- 为避免双重裁决，D-R7 应**只裁决一次**（Batch 3 或 Batch 4）；Batch 5
  **不重复裁决 D-R7**；本批记录其对本批 4 份 AIRR 的影响，并在 D-R7 未决时
  保持 P1B 项 gated/不实现。

### 4.2 D-R7 对本批的影响

| AIRR/行 | 若 D-R7 选择“P1B 不阻塞 P1A + gated 诚实” | 若 D-R7 未决 |
|---|---|---|
| S6（`FT-10`/`F-9-01/03/04/05`/`F-16-01`/`UI-08`） | S6 可作为 P1A 数据最小集评审；P1B Config/Derived 的完整功能仍 gated，不随 S6 批准而实现 | 只评审身份/最小持久边界；不得以 S6 预批 P1B 功能 |
| S7（`UI-08` + 各 P1B gated 入口） | UI 框架可评审；P1B 入口 disabled/gated 并显示稳定原因；不占位 | 不得实现 P1B UI；P1A UI 框架评审可继续 |
| S8（全部 145 行） | P1B 证据不阻塞 P1A 证据；对应行仍须自己的 `accepted` 才可 `F` | 证据计划可继续；不得宣称 P1B 证据关闭 |
| F-17（`F-17-01`/`F-9-06`） | 独立 out-of-scope；D-R7 不使其 in-scope | 同左；不得以“未来配置”占位 |

### 4.3 gated 诚实规则（与 Batch 4 一致）

1. 未实现能力入口 `gated`/`disabled`，显示稳定原因；不得静默 no-op、假成功、
   placeholder、空表/空库冒充。
2. `blocked-license`/`blocked-kernel` 在 public/editor/web/Agent 入口 fail-closed；
   backend/native 不得被触达。
3. 不得把 P1B/未实现能力标 `partial`/`full`；能力账本保持
   `gated`/`blocked`/`not-implemented`。
4. F-17/Custom Features/Custom Tables 不显示可执行入口；未知自定义特征/表
   fail-closed/只读诊断，不静默丢弃或改写。
5. 不得用 FreeCAD/Help/内部惯例补 W0；不得用近似/假数据过演示。

### 4.4 D-R7 依赖记录（本批不裁决）

| 决策 | 状态 | 依赖 | 本批处理 |
|---|---|---|---|
| D-R7 | open（Batch 3/4 一次性裁决） | W0-B P1B 17 行 + W0-C；P1A 前置门 | 记录影响；不重复裁决；P1B 保持 gated |

---

## 5. 内核 / 许可 / 显示管线 / 标准库阻塞（横切）

> S6/S7/S8/F-17 本身不新增内核能力；但必须继承 Batch 4 与现有公开边界的阻塞。
> 逐项见 `PHASE-1-KERNEL-LICENSE-ADR-REGISTER-2026-12-08.md`；本表**不作许可
> 结论**。

| 领域 | 与本批关系 | 阻塞/前置 | 当前状态 | 本批 fail-closed 要求 |
|---|---|---|---|---|
| 显示管线（Decal/Appearance） | S7 UI 可显示，但不得新建渲染器 | Batch 4 的 Decal/显示 ADR；iTwin WebGL 唯一；PBR/DanQing/离线另立 ADR | `gated`/未实现 | 不先做贴花/材质 UI；无第二渲染/纹理权威；DanQing 保持独立（X-10 open） |
| 标准库/标准件 | S7 对话框/表 UI 可能引用 | F-11 profile/Form 库、F-12 材料/公差库、F-4 钻表/螺纹数据的许可/版本/来源 | `gated`/未实现 | 空库/未授权即 gated；不编造标准值；不静默改孔径/螺纹/材料 |
| 内核/许可阻塞（继承） | S8 证据、S7 门控 | Thicken `blocked-license`；Delete Face `blocked-kernel`；STEP `blocked-license`；libslvs GPL 纯 SaaS（X-08）；TrueForm M0；ACIS 仅 Modeler+Polyhedra | 见登记表 | S7 不得暴露未授权 op；S8 不得以定向单测/近似 oracle 代替真栈/几何证据 |
| F-17 运行时/沙箱 | 边界记录 | 任意代码执行/沙箱/供应链/资源；Custom Tables 依赖 | `P2/out-of-scope` | 不解析/执行 FeatureScript；不显示可执行入口；未知自定义特征/表 fail-closed |
| S6 schema/RPC | 数据最小集 | tab/ref/config schema；RPC 1.89.0 → 1.90.0（CCB）；迁移/dual-read | 未实现 | 未知版本/缺 ref/stale pin/config 缺失 fail-closed；禁止 head fallback |
| S8 证据访问 | 全部行 | Onshape live 访问/限流/复核人；私有证据通道；性能预算 | `accepted=0` | 不伪造/推断/FreeCAD 补洞；无 accepted 不标 `F`；无假绿 |

> 本批不改变 Thicken/Delete Face/STEP/libslvs/TrueForm/ACIS 的任何状态；
> Legal 未签字前保持 blocked/open。

---

## 6. 证据门

### 6.1 计数快照

| 证据集 | 行数 | 状态 | 与本批关系 |
|---|---:|---|---|
| W0-A 草图 | 70 | 5 `reviewed` + 65 `not-collected`；`accepted=0` | S8 管理；S7 草图 UI 依赖 |
| W0-B P1A 特征 | 34 | 全部 `not-collected` | S7/S8 依赖；不因框架评审而接受 |
| W0-B P1B 特征 | 17 | 全部 `not-collected` | S6（F-9/F-16）、S7（UI-08）相关；D-R7 影响 |
| W0-C 树/UI | 22 | 全部 `not-collected` | S6 `FT-09/FT-10`；S7 `UI-01..UI-10` |
| out-of-scope | 2 | `not-collected` | F-17/F-9-06；不采为实现门 |
| **合计** | **145** | **`reviewed=5`、`not-collected=140`、`accepted=0`** | 未 accepted 143 + out-of-scope 2；未采集 138 |

> 计数口径同上：143 含 5 个 `reviewed`（未 accepted）；raw `not-collected=140`
> 含 2 个 out-of-scope；in-scope 未采集 = 138。任何口径都**不**表示证据已关闭。

### 6.2 规则

1. 只有 `accepted` 可支撑 `F`；`reviewed`/`captured` 不够；当前 `accepted=0`。
2. `accepted` 需 Onshape live 原始证据 + 第二人复核；原始 DOM/截图/trace/oracle
   留私有通道，公共仓只放脱敏指针。
3. 无法采集登记 `blocked-evidence` + 原因 + Owner 裁决；不得用 Help/FreeCAD/
   内部惯例补洞。
4. `accepted` 不等于 `F`：仍需玄镜 E0–E5（E2 真栈、E3 UI、E4 几何、E5 失败/
   undo/冷开）；性能行 E6 的数值/机器/fixture/seed 待 Owner 批准。
5. S8 的批准不等于证据采集；S6/S7 的框架评审不等于逐行 UI/数据完成。
6. W0-B P1B 17 行 + W0-C 22 行是本批的固定证据门；其中 P1B 行跨 Batch 3/4，
   本批不得代批或宣称关闭。

---

## 7. 跨 AIRR 依赖

### 7.1 上游依赖

| AIRR | 上游 | 依赖内容 | 说明 |
|---|---|---|---|
| S6 | S1（身份/引用）、S2-06（undo/操作组）、S5（Feature Platform/manifest）、ADR-G2-03/MAP-03/13/G0-11 | 持久 ID/RefScope/config 定义；事务/undo；参数/类型；typed tabs/version refs/config 身份 | 新增 tab/ref/config 持久 schema/RPC 需实现级 ADR；`interfaceVersion` bump 由 CCB 决定 |
| S7 | S2-01..06、S3-03/04、S4（父/子）、S5、S6、F-13/14/15 | 树/历史/预览/抑制/undo；草图诊断/交互；manifest/form model；tabs/config 身份；特征语义 | S7 不复制实现；每 UI 行仍需家族 AIRR + live 证据 |
| S8 | 全部 AIRR、矩阵/W0 队列、`STATUS-DEFINITIONS`、`scripts/parity/` | 证据计划/状态机；真栈家族矩阵；oracle/失败/规模/CI | S8 不改产品行为；性能预算待 Owner |
| F-17 | D-R9（已确认 out-of-scope）、F-12-03（Custom Tables 边界） | 边界/重启条件 | 不实现；未来重启需 ADR/Legal/安全/沙箱 |

### 7.2 下游/消费方

- S6 被 F-9（Derived/Query/Composite/Tag）、F-16（Configurations）、PDM/Release
  （后续域）消费；本 AIRR 只做最小身份，避免第二事实源。
- S7 被所有特征/草图/树/对话框 UI 消费；F-1 由 S7 + F-13/14/15 覆盖（D-R10）。
- S8 被所有“完成/发布/Gate”宣称消费；无 accepted 证据不得标 `F`。
- F-17 无下游实现；仅作为边界与 fail-closed 规则。

### 7.3 跨批次依赖

- Batch 1（S1/S3/S4）和 Batch 2（S2/S5/F13–15）是 S6/S7 的实现前置；Batch 5
  可评审框架，但不能替代其批准。
- Batch 3/4 的特征 AIRR 依赖 S7/S8；Batch 4 的 F-16 直接依赖 S6；Batch 4 的
  Decal/Appearance 依赖显示 ADR；Batch 5 不批准 Batch 4。
- D-R7 在 Batch 4 裁决；若 Batch 4 未开或未决，Batch 5 记录依赖，不预判 P1B。

---

## 8. 每份 AIRR 的评审问题

### S6 数据最小集

- `LubanTab` 类型集合/顺序/folder/共享/权限；与现有 Part Studio scope 的映射？
- version refs 的 pin 粒度（document/workspace/version/config）；只读版本/
  分支/merge 的时点；是否绝对禁止 head fallback？
- `ConfigId/ConfigContext/overrides` 与 F-16 的接口；config-aware refs/cache key
  的最小集；完整配置求值/UI 是否明确 P1B？
- Reference/Where Used 的引用行/消费者索引/查询边界；是否只预留、不建完整 UI？
- 旧 label/configId/refs 的 dual-read/迁移/回滚/旧 fixture；unknown 版本是否
  fail-closed？
- RPC 1.89.0 → 1.90.0 与 shared freeze/bundle/配对发布；CCB 是否同意？
- `FT-09/FT-10/UI-08` 证据由谁采集/复核；S6 是否只做身份、不抢 F-9/F-16 的
  功能验收？

### S7 UI 框架

- form model 单一来源：manifest fields vs `getFeatureFormModel`；字段/默认/
  单位/条件/校验 schema？
- `FeatureDialog` 重构范围/迁移路径；专用对话框是否保留；如何避免第二套表单？
- 特征树 typed rows/ports/status/rollback/suppress/filter/context menu/
  虚拟化/大模型？
- 草图工具状态机/诊断三面板/拖拽/推断的框架边界；与 S3/S4 的接口？
- 选择/预览/HITL 的唯一权威与跨工具契约；是否复用 iTwin selection/事务？
- 错误/本地化/恢复/receipt；i18n/可访问性/快捷键/视觉基线？
- 每个 UI 行是否有 Onshape live 证据或 `blocked-evidence`；P1B `UI-08` 是否
  gated 诚实、无占位？
- 是否承诺不新建第二渲染器/第二选择/undo/预览/表单事实源？

### S8 证据与规模

- W0-A/W0-B/W0-C 的 owner/复核人/节奏；live 访问/限流；私有证据通道？
- 真栈家族矩阵的范围/隔离栈/CI runner；每家族至少 1 条创建/编辑/失败/持久化？
- 几何/草图 oracle 的容差/质量属性/DOF 来源；如何避免近似 oracle 支撑 `full`？
- 200/1000、1k/5k 的性能预算/机器/fixture/seed；Owner 未批准前是否记
  Not Runnable/No Pass？
- CI PR gate/nightly、artifact/provenance、verify-stack、无假绿？
- 证据过期/supersede/账本同步/公共脱敏？
- “完成/发布/Gate”宣称模板与签字流程；S8 自身是否明确“不是功能完成”？

### F-17 FeatureScript 边界

- Phase 1 UI 是隐藏入口还是 disabled/out-of-scope 提示；如何保证不假成功？
- 遇到未知自定义特征/表的只读诊断/导出行为；是否 fail-closed 不静默丢弃？
- Custom Tables 与 F-12-03 的边界；是否严格 P2、不占位？
- 未来重启的 Owner/ARB/安全/Legal 门槛与沙箱方案；是否不改变 P1-A/P1-B
  Gate/Stage/release？

---

## 9. 建议评审顺序

> 评审顺序不等于实现排期；D-R7 未决与 W0 未采不影响“评审”，但影响“实现”。

1. **F-17 边界确认**：已有 D-R9 方向；先确认 out-of-scope、入口行为、重启条件。
2. **S8 证据规则**：先锁定 W0/真栈/oracle/规模/CI 的证明口径，后续 S6/S7 的
   验收才有统一证据门。
3. **S6 数据最小集**：先定 tab/ref/config 身份与迁移，S7 树/配置 UI 依赖它。
4. **S7 UI 框架**：最后评审，需消费 S2/S3/S4/S5/S6 与 F-13/14/15；范围最大，
   逐行 live 证据最重。
5. **D-R7 状态检查**：在 Batch 4 之后记录；若未决，S6/S7/S8 的 P1B 相关内容
   保持 gated，不预判。

> Batch 4 的 F-10/F-11 内核/许可 ADR/Spike 是长周期工作，应与 Batch 5 并行
> 启动；Batch 5 不以 P1B 实现为前置。

---

## 10. 退出标准

Batch 5 结束需产出：

1. 4 份 AIRR 的逐份决定（批准 / 条件批准 / 拒绝 / 仅确认边界）与条件；
   F-17 明确确认 **P2/out-of-scope**；未批准项保持 Draft。
2. D-R7 状态记录（来自 Batch 3/4 的一次性裁决）；若未决，记录对本批 P1B 行的
   gated 影响，不预判。
3. S6/S7 的 schema/RPC/form model/诊断 ADR 行动清单；`interfaceVersion` 1.90.0
   是否由 CCB 批准；未批准不实现。
4. W0-B P1B 17 行 + W0-C 22 行的证据计划/负责人；承认全部 `not-collected`、
   `accepted=0`；S8 不得以自身批准宣称证据完成。
5. 跨 AIRR 依赖记录：S1/S2/S3/S4/S5/S6/S7/S8/F-13/14/15/F-17 的关系。
6. 继承的 Batch 4 内核/许可/显示/标准库阻塞清单；**不含未经 Legal 的许可结论**。
7. 未批准 AIRR 不进入实现；无新 schema/RPC/UI/FeatureType；无占位/假成功。
8. Gate 不变；无 release；不宣称 Phase 1/P1-A/P1-B 完成。

---

## 11. 签字记录（空白）

| 批次 | AIRR/组 | 决定（批准/条件批准/拒绝/仅确认边界） | 条件/修改项 | 签字人 | 日期 |
|---|---|---|---|---|---|
| Batch 5 | `AIRR-P1A-DATA-MINIMUM` |  |  |  |  |
| Batch 5 | `AIRR-P1A-UI-FRAMEWORK` |  |  |  |  |
| Batch 5 | `AIRR-P1A-EVIDENCE-SCALE` |  |  |  |  |
| Batch 5 | `AIRR-P2-F17-FEATURESCRIPT-BOUNDARY` |  |  |  |  |
| Batch 5 | D-R7 依赖记录（不重复裁决） |  |  |  |  |

> 当前全部空白；本议程不预填任何批准。

---

## 12. 不宣称

- 不宣称 4 份 AIRR 已批准/已实现/已产品启用；全部仍 Draft/Pending。
- 不宣称 typed tabs/version refs/config/Where Used/全部 UI/证据规模已完成。
- 不宣称 F-17 已实现或计划在 Phase 1；确认的是 P2/out-of-scope。
- 不宣称 W0-A/W0-B/W0-C 已采集/已接受；`accepted=0`。
- 不宣称 Thicken/Delete Face/STEP/libslvs/TrueForm/ACIS 等状态有任何变化；
  Legal 未签字前保持 blocked/open。
- 不宣称 P1-A/P1-B/Phase 1/Gate/Stage/release；**G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
