# G1 #15 范围裁决决策包（2026-12-05）

> 状态：**Proposed / decision packet。不是 G1 关闭、不是 ARB/Owner 签字、不是 Stage 1 入口。**
> G0 仍 **NO-GO**；G1 formal 仍 **0/15**；G2 未冻结；Stage 1 未启动。本文只提出
> 判据解释、证据清单与裁决模板，不预填签字人、日期或结论。
>
> - 证据冻结点：public `99a5c9d044`（2026-12-05）。
> - 建议审计基线：public `b92a2d8fa4`（2026-11-21 19:47:39 +0800），即 G1 计划
>   发布（`ec9b35d663`，2026-11-22，docs/基础设施变更）之前的最后一个公开提交。
> - 证据边界：只使用公开仓代码、文档与公开 git 历史；**不含私有仓路径、私有源码、
>   密钥、native 构建证据、客户数据或宿主绝对路径**。私有后端仓/原生侧的事实
>   只能以脱敏 attestation 进入证据包，本文不替代该 attestation。
>
> 关联：`G1-EXECUTION-PLAN.md` §7/§10、`G1-CLOSURE-STATUS-2026-12-05.md`、
> `G0-G1-INDEPENDENT-ASSESSMENT-2026-12.md`、`G0-DECISION-REGISTER.md`、
> `ADR-G0-01-product-scope-phasing.md`、`STAGE-1-OWNER-CONSOLIDATED-SIGNOFF-2026-12.md`、
> `CONTRACT-CHANGE-BOARD.md`、`EXCEPTIONS.md`。

---

## 0. 裁决请求（摘要）

请 Owner/ARB 回答 §5 的 Q1–Q8。最小裁决集：

1. 选择 #15 的范围解释：**A**（产品功能广度）、**B**（字面依赖）或
   **A+**（推荐：A + 显式依赖允许清单）。
2. 若选 A+，批准审计基线 `b92a2d8fa4`、窗口 `b92a2d8fa4..99a5c9d044`、
   C0–C3 允许类别、A+ allowlist 与 §5.4 证据包。
3. 明确 #15 是否可以在不关闭 G0 决策的情况下记为 met（§4.5 建议：A+ 有条件可以；
   B 不可以）。
4. 明确本裁决只影响 #15 的 scope 记录，**不关闭 G0/G1、不启动 Stage 1、不产生
   独立 ARB/Legal/Security/Release 意见**，除非另行签字。

当前建议：**A+**。当前状态：**#15 NOT MET/UNVERIFIED；G0 NO-GO；G1 0/15；
Stage 1 NO-GO**。

---

## 1. 判据原文与上下文

### 1.1 原文

`G1-EXECUTION-PLAN.md` §7 第 15 条（最后一条）：

> - [ ] 没有新增依赖未决架构的功能。

英文工作译文：**“No new feature that depends on unresolved architecture decisions.”**

`G1-CLOSURE-STATUS-2026-12-05.md` 表中第 15 项（第 29 行）把该条简写为
“**无未决架构依赖的新功能**”，状态为 **NOT MET / 需 ARB 范围裁决**。
`G0-G1-INDEPENDENT-ASSESSMENT-2026-12.md` 记为 **NOT MET/UNVERIFIED**，理由是
“无正式 feature-freeze audit；shared 已到 1.86/1.87，G0/G2 未冻”。

### 1.2 上下文（决定解释边界）

同一计划还给出三组强约束：

1. **范围原则**（`G1-EXECUTION-PLAN.md` 开头）：
   > 原则：**G1 期间不铺 Part Studio 新功能、不对外分享、不做多用户生产承诺。**
2. **不在范围**（§1）：
   > - 新 FeatureType/草图工具/UI 功能波次。
3. **明确不做**（§10）：
   > - 不在 G1 新增 Part Studio 特征/草图工具/UI 波次。

同时，G1 的在范围工作明确包含会话隔离、身份/授权、账本/版本、数据/灾备、
发布/CI 与契约基线；这些工作本身必然触及尚未签字的平台决策。`10-ARCHITECTURE-HARDENING-PLAN.md`
§10 执行规则进一步写为：

> 1. **功能冻结**：G0/G1 未过，不进入全功能开发；只允许维护、spike、平台修复。
> 2. **单行道 ADR**：没有 ADR/原型/回滚，不得写依赖该决策的功能。

`ADR-G0-01-product-scope-phasing.md` D-C 第 13 条则更严格：

> 13. **G1/G2 前不铺功能**：在 G1（会话/身份/账本/灾备）与 G2（契约/工作区/特征图/选择）
>     未过之前，只允许维护性修复、Spike、平台正确性工作与契约冻结；新增 FeatureType、
>     草图工具、UI 波次、schema 字段、native op 一律进入 G4/G5 backlog，不在当前波次实现。

### 1.3 当前未决状态（解释必须面对的事实）

- `G0-DECISION-REGISTER.md`：D0-1..D0-16 仍为 **Proposed**，签字记录为空；G0-GAP-01..07
  仍开放；**G0 = NO-GO**。
- 与本条直接相关的 ADR 仍为 Proposed/未 ARB 签字，至少包括：
  `ADR-G0-04`（账本/版本/checkpoint）、`ADR-G0-09`（会话/进程模型）、
  `ADR-G0-10`（Undo 粒度）、`ADR-G0-11`（变量/配置作用域）、`ADR-G0-13`
  （持久化 ack）、`ADR-G0-14`（DR）、`ADR-G0-15`（迁移契约）、`ADR-G0-16`
  （身份归因），以及 `ADR-G2-01`（Feature Manifest）、`ADR-G2-04`
  （session/command/undo 所有权）、`ADR-G2-05`（历史有序特征图/端口）、
  `ADR-G2-08`（undo/pull/cache 边界）、`ADR-G2-09`（DocumentVersionGate）、
  `ADR-G2-10`（N9 全路径预认证）、`ADR-G2-11`（会话级 cursor/Final）、
  `ADR-G2-12`（schema/BIS 冻结方向）。
- `CONTRACT-CHANGE-BOARD.md`：`CCB-20261130-001`（`applyFeatureOps` v1.86）为
  **Proposed / owner-directed implementation**，未 ARB/CCB 签字；本包审计未在
  `CONTRACT-CHANGE-BOARD.md` 找到与 shared 1.87.0 对应的 CCB 条目（见 §6 B4）。
- Owner D28（2026-12-02）合并承担 S1–S10 签字责任，但该记录明确
  “**不冒充独立 ARB/Security/Legal 意见，不关闭工程证据，不改变 G0–G3**”
  （`STAGE-1-OWNER-CONSOLIDATED-SIGNOFF-2026-12.md` §4）。因此 D28 不能单独
  充当 #15 的 ARB 范围裁决。

---

## 2. 两种可辩护解释

### 2.1 解释 A：只约束“产品功能广度”

**定义**：G1 期间不得新增**面向用户的产品功能广度**，即新的建模特征类型、
草图/装配/图纸工具、新的产品工作流或 UI 功能波次。平台正确性、安全修复、
G1 Gate 所需的只读/拒绝/边界 UI、契约与 schema 的 additive 门禁工作、文档与
证据工作不属于“产品功能广度”。

**A 下允许的典型类别**：

- G1 计划明确列入的会话、身份/ACL、账本/版本、DR、CI/契约工作；
- 维护性修复（bug fix、安全加固、失败关闭、日志脱敏）；
- 删除假功能/空功能（例如无后端实现的分享链接）；
- 为 G1 验收所必需的最小产品面（版本只读打开、诚实保存边界、稳定拒绝码提示）；
- 为 G1 验收所必需的 additive 契约/schema/迁移，且默认 fail-closed、可回滚、
  不宣称冻结。

**A 下不允许**：

- 新 FeatureType、新草图工具、新装配/图纸/PDM 功能波次；
- 以“平台需要”为名新增用户可用的建模能力；
- 未登记、不可回滚、默认开启且对外暴露的 schema/contract/core 变更。

**A 的举证责任**：证明窗口内没有新增建模工具/FeatureType/产品工作流；所有
产品可见变化都能绑定到某条 G1 criterion，或被明确归类为维护/删除/安全修复。

### 2.2 解释 B：字面依赖任何未决架构决策

**定义**：任何**新增功能**（不分产品面还是平台面），只要其实现依赖任何未决
架构决策，即违反 #15。未决包括：D0-1..D0-16 仍 Proposed、相关 ADR-G2 仍
Proposed、G0 仍 NO-GO、schema/config/undo 未签字、CCB 未批准、G0-GAP-06
未裁决。按 B，G1 自身的平台工作也属于“新增功能”，只要它依赖上述未决决策，
同样不满足 #15。

**B 下可能被视为违规的证据**（若 ARB 采纳 B）：

- shared `LubanFeatureRpcInterface` 1.86.0 新增 `applyFeatureOps`（C7 操作组）；
- shared `LubanFeatureRpcInterface` 1.87.0 新增 `stableId`/`visible`/`properties`
  树 DTO；
- `LubanIpcInterface` 1.1.0 新增只读版本打开；
- schema 1.0.2/1.0.3、`stableId` 回填、config overlay、config 写编排；
- vendored `itwinjs-core` 新增 commit/read guard hooks（N9 R4/R15）；
- Named Version 只读打开、`applyFeatureOps` UI/Agent 入口、文档版本拒绝 UI；
- 所有依赖 D0-10/D0-11/D0-15、ADR-G2-04/05/08/12 的实现切片。

**B 的举证责任**：逐项证明该新增功能所依赖的决策已经 Accepted/冻结，或 ARB
明确将其列为可依赖的 working assumption；否则 #15 不能 met。

### 2.3 边界判定表

| 变更类别 | 解释 A | 解释 B |
|---|---|---|
| 新 FeatureType / 新草图/装配/图纸工具 / UI 功能波次 | **不允许**（产品广度） | **不允许**（且依赖 G2 契约） |
| G1 验收所需的产品可见面（版本只读、保存边界、拒绝码提示、移除假分享） | 允许，若绑定 G1 criterion 且不新增建模命令 | 需看是否依赖未决 D0/ADR；默认视为待裁决 |
| additive RPC/DTO（1.1.0、1.86、1.87） | 平台/契约工作，允许但须 CCB/冻结矩阵/回滚 | 依赖未决 ADR 时不允许，除非 ARB allowlist |
| schema/params 迁移（1.0.2/1.0.3、stableId、config） | 仅 gate-only、additive、可回滚、不宣称冻结时允许 | 依赖 ADR-G0-15/ADR-G2-12，未决前不允许 |
| vendored core hooks（N9 R4/R15） | 平台修复，允许但须登记、inert/可回滚 | 依赖 D0-9/D0-10、ADR-G2-08/09/10，未决前不允许 |
| bug fix / 安全修复 / 删除假功能 | 允许（维护） | 一般不算“新功能”，但须逐项记录 |
| 文档、证据、CI 脚本 | 中性 | 中性 |

---

## 3. 基线与公开证据清单

### 3.1 基线选择

建议把 **`b92a2d8fa4`（2026-11-21）** 作为 G1 #15 的审计基线：

- 它是 G1 计划发布前最后一个公开提交；
- `ec9b35d663`（2026-11-22）是 G1 第一里程碑，主要是 docs/基础设施
  （G0/G1 计划、ADR、设计、部署配置），不是产品功能提交；
- 从 `b92a2d8fa4` 到 `99a5c9d044` 的公开历史覆盖整个 G1 窗口及 Stage 0b
  gate-only 工作。

该基线本身需要 Owner/ARB 在裁决记录中确认；本文不把“建议基线”写成已批准事实。

### 3.2 变更分类（public `b92a2d8fa4..99a5c9d044`）

> 方法：公开仓 `git log`/`git diff` 只读审计；按提交主题与文件面归类。
> 窗口内约 180 个公开提交，绝大多数是 docs/证据；下表列代码承载与裁决相关的
> 集群，不逐条复制 180 个提交。私有后端仓的变更不在公开仓可见，见 §3.5。
>
> 可复现命令（在 public 仓执行）：
>
> ```bash
> git log --date=short --pretty=format:'%h %ad %s' b92a2d8fa4..99a5c9d044
> git diff --name-status b92a2d8fa4..99a5c9d044 -- \
>   luban-cad/apps/web/src luban-cad/packages/shared/src \
>   luban-cad/packages/viewer/src luban-cad/packages/editor \
>   itwinjs-core/core/backend/src services/bff/src
> ```

| 证据集群（公开提交） | 公开面/文件面 | 类别 | 为什么是/不是产品广度 | 触及的未决决策/ADR |
|---|---|---|---|---|
| `ec9b35d663`（2026-11-22）及后续 G0/G1/ADR 文档 | `docs/architecture/*`、`docs/research/*` | 文档/门禁 | 无运行时功能 | 定义判据；不裁决 |
| `967c55890e`、`3ce683abd2`、`28c092ac4d`、`57f697f598`、B1.2/B3/B5/B6/B7 系列 | session/ACL/token/audit/BFF PEP | 平台/安全/Gate | 无建模广度；对应 G1 #1–#5/#13 | D0-9/ADR-G0-09、D0-16/ADR-G0-16；X-21/X-27 仍 open |
| `d5ecf116b2`（只读版本打开契约 1.1.0） + `7699035a6e`（Named Version 只读 UI） | `LubanIpcInterface`、viewer/web Part Studio | Gate 产品面（G1 #8） | 新增只读打开动作，但没有新建模能力 | D0-4/ADR-G0-04、D0-9/ADR-G0-09、D0-13/ADR-G0-13 |
| `e7ed526162`（`applyFeatureOps` v1.86 + UI/Agent 入口） + `ed79deb0f9`（诚实 autosave 边界） | shared RPC、web `useFeatureSystem`、`useAutoPush` | 契约/undo/平台 | 新公共 RPC 与入口，但不是新 FeatureType/工具；对应 C3/C7 与 G1 #11 | D0-10/ADR-G0-10、D0-13/ADR-G0-13、ADR-G2-04/ADR-G2-08；CCB-20261130-001 仍 Proposed；X-15 |
| `a72bb2e5a3`、`aab9b2bba1`、`1affe65267`、`945c8df775`（Stage 0b gate-only） | schema 1.0.2/1.0.3、stableId、tree DTO 1.87、config overlay、N9/N10 guards、editor guard | schema/contract/平台 | Gate-only AIRR 明确“不实现新草图/特征/装配/图纸功能”；但 additive schema/contract 很重 | D0-10/ADR-G0-10、D0-11/ADR-G0-11、D0-15/ADR-G0-15、ADR-G2-04/05/08/09/10/11/12；G0-GAP-06 |
| `7bf4fbcf32`（N9 R4/R15 core hooks） | vendored `itwinjs-core` commit/read hooks、API report | 平台/core | 不是产品功能；改变 fork 公开 API 面 | D0-9/ADR-G0-09、D0-10/ADR-G0-10、ADR-G2-08/09/10；P0-08 登记 |
| `2cc583cd1d`（注册策略、WS 5s 复验、1000 冷开 harness） | Hub/web auth、scripts/bench | 安全/会话/规模 Gate | 无产品广度；对应 G1 #3/#4/#10 | D0-16/ADR-G0-16、D0-9/ADR-G0-09、D0-4/ADR-G0-04 |
| `920772d166` / merge `68a469652b`（PITR + 对象版本联合演练） | `scripts/dr/*` | DR/平台 | 无产品面；对应 G1 #12 | D0-14/ADR-G0-14 |
| `99a5c9d044`（BFF 剥离内部服务凭据） | `services/bff/src/proxy.ts` | 安全/Gate | 无产品广度；对应 G1 #2 | D0-16/ADR-G0-16；X-21/X-27 |
| `cd5fb1a179`（移除假分享链接 + DR runbook） | web documents/share dialog、docs | Gate 删除/修正 | 删除假功能，不是新增广度；G1 #5/#12 | D0-3/ADR-G0-03、D0-14/ADR-G0-14、D0-16/ADR-G0-16 |
| `1f4ee73900`（确认邮件路由）、`2cc583cd1d`（注册关闭提示） | web auth routes | 认证/onboarding Gate | 修复注册闭环；G1 #3 | D0-16/ADR-G0-16 |
| `8fc3c072ca`（三点圆弧符号 sweep）、`f0541a9878`（表达式焦点） | web sketch/part-studio | 产品维护 | 修复现有行为；不新增 FeatureType/工具 | 无直接单行道；但属“产品代码变更”，B 下需记录 |
| `3a93c53568`、`46f68fb020`、release/CI 系列 | CI、contract freeze、release manifest | 发布/契约 Gate | 无产品广度；G1 #14 | ADR-G2-01/Feature Manifest；G2 未冻结 |
| `85a909f706`、`58e6189bc6`（opDsl `draft` 白名单修复） | shared `opDsl.ts`、typecheck | 契约 Gate | `draft` 在基线已是 `LubanFeatureType`；只是白名单补齐，不是新功能 | ADR-G2-01 |
| `57f697f598`、`3eb7cfcec2`、`de0e69960b`、`7d95bd9b4e` | BFF PEP 清单、viewer wss、dev tile guard | 安全/平台 | 无产品广度 | D0-9/ADR-G0-09、D0-16/ADR-G0-16；X-27 |

### 3.3 支持解释 A 的证据（公开面）

1. **没有新增建模工具文件**：窗口内 `luban-cad/apps/web/src/modules/part-studio/tools`
   与特征/草图组件目录没有新增文件；只有 `SketchCreateTool.ts` 的 bug fix。
2. **没有新增 FeatureType**：`LubanFeatureType` 在基线已含 `draft`；窗口内
   `opDsl.ts` 的变化只是补齐已有类型的白名单，不是新增类型。
3. **产品可见变化能绑定 G1 criterion**：Named Version 只读打开（#8）、诚实
   autosave/undo 边界（#11 相关）、注册关闭/确认邮件（#3）、移除假分享（#5）；
   文档版本拒绝 UI 属于 Stage 0b S6/DocumentVersionGate（ADR-G2-09），不是新增建模功能。
4. **Stage 0b 的正式非目标**：`AIRR-2026-12-GATE-ONLY-IMPLEMENTATION.md` §1
   明确“不实现新草图/特征/装配/图纸功能”“不增加建模功能”。
5. **计划允许平台修复**：`10-ARCHITECTURE-HARDENING-PLAN.md` §10 第 1 条只允许
   “维护、spike、平台修复”；G1 计划 §1 把 CI/契约/灾备列入在范围。
6. **既有审计记录**：`G1-CLOSURE-STATUS-2026-12-05.md` 已记录“审计未发现 G1
   窗口后新增产品功能广度”；本包的公开 diff 复核对该结论在建模工具/FeatureType
   范围内一致，但不替代正式 feature-freeze audit。

### 3.4 支持解释 B 的证据（字面依赖）

1. **shared 契约新增**：`LubanFeatureRpcInterface` 1.86.0（`applyFeatureOps`）
   与 1.87.0（`stableId`/`visible`/`properties` tree DTO）都是公共契约面新增，
   直接依赖 D0-10/D0-11/D0-15 与 ADR-G2-04/05/08/12；CCB 1.86 仍 Proposed，
   1.87 未在 `CONTRACT-CHANGE-BOARD.md` 找到对应条目。
2. **schema/params 迁移**：schema 1.0.2/1.0.3、stableId 回填、config overlay/
   `LubanConfig` 都在 ADR-G0-15/ADR-G2-12 未签时落地；ADR-G0-01 D-C 第 13 条
   还把“schema 字段”列入 G1/G2 前不应新增的 backlog。
3. **core hook**：vendored `itwinjs-core` 新增 commit/read guard 注册点，改变
   公开 API report；依赖 D0-9（会话/进程）与 D0-10/ADR-G2-08（undo/pull/cache）。
4. **产品面新增**：`applyFeatureOps` UI/Agent 入口、Named Version 只读 UI 是
   用户可见的新入口；在 B 下不能仅因“属于 G1”就自动豁免。
5. **G0-GAP-06 未裁决**：G0 前已发生的实现偏差尚未被 Owner/ARB 追认或条件接受；
   在 B 下这是 #15 的直接阻塞项。
6. **G0/G2 状态**：G0 仍 NO-GO；G0-GAP-01/02 未闭；20 份 ADR-G0 与全部 ADR-G2
   均 Proposed。按字面，“未决架构决策”大量存在。

### 3.5 公开仓不能证明的部分（诚实缺口）

- 私有后端仓（仓外）的代码/迁移/测试不在本公开仓；公开 diff 无法证明私有面
  没有新增产品功能或未登记依赖。
- 因此任何 A 或 B 的结论都必须附带**脱敏的私有仓 attestation**（变更清单、
  feature-freeze 声明、依赖映射、回滚证据），而不是仅凭公开仓。
- 本文是**审计输入**，不是正式 feature-freeze audit；`G0-G1-INDEPENDENT-ASSESSMENT`
  已指出“无正式 feature-freeze audit”。

---

## 4. 推荐解释：A+（A 原则 + 显式依赖允许清单）

### 4.1 推荐

**建议 Owner/ARB 为 Stage 1 本地/LAN 采纳解释 A，并附加一份显式依赖允许清单
（记作 A+）。** A+ 不是把 B 静默降级：它要求逐项列出允许依赖的未决决策、
实现边界、证据与回滚；未列入清单的依赖一律按 B 处理。

A+ 的定义：

1. #15 的“功能”按 **产品功能广度** 解释：新 FeatureType、新草图/装配/图纸工具、
   新产品工作流、新 UI 功能波次。
2. G1 Gate 所必需的平台/安全/账本/DR/CI 工作，以及绑定 G1 criterion 的最小
   产品面，不属“产品广度”。
3. 允许依赖的决策必须列入 A+ 清单，并记录为 **owner-directed working assumption**，
   不是已签字/已冻结；清单外的 Proposed 决策不得作为实现依据。
4. additive contract/schema/core 变更必须默认 fail-closed、可回滚、不得宣称
   冻结/发布；CCB/冻结矩阵/例外必须同步。
5. 任何新增建模 FeatureType/工具/工作流仍然禁止，进入 G4/G5 backlog。

### 4.2 理由

- **文义与计划结构**：#15 位于 G1 平台正确性判据中；计划 §1/§10 把“新 FeatureType/
  草图工具/UI 功能波次”列为不在范围，同时把平台/CI/灾备列入在范围。A 与该结构
  一致；B 会把 G1 计划自身的在范围工作也判为违规。
- **目的解释**：该条的目的应是防止产品功能跑在架构前面，而不是禁止 G1 所要求的
  平台修复。`10-ARCHITECTURE-HARDENING-PLAN.md` §10 明确只允许维护/平台修复，
  并允许“有 ADR/原型/回滚”的依赖决策工作。
- **可满足性**：当前 G0 仍 NO-GO、D0/ADR-G2 全部 Proposed。纯 B 下，#15 只有在
  这些决策全部关闭或逐项 defer 后才可能 met，等于把 #15 变成第二个 G0 门，
  使 Stage 1 本地/LAN 无限期阻塞。A+ 通过 allowlist 把“依赖”显式化，既保留
  B 的透明度，又允许 G1 工作继续。
- **与 Owner D28 的边界一致**：D28 已记录 Owner 合并承担签字责任并接受本地/LAN
  范围，但明确不产生独立 ARB 意见。A+ 要求 Owner/ARB 明确签署 scope decision，
  不把 D28 冒充 ARB 结论。

### 4.3 允许依赖类别（建议）

| 类别 | 内容 | 允许条件 | 记录 |
|---|---|---|---|
| C0 | 文档、证据、CI 脚本、只读审计 | 无 | 证据索引/冻结点 |
| C1 | G1 计划明确列入的平台/安全/账本/DR/CI 工作 | owner directive；最小暴露/默认拒绝；可回滚；不宣称冻结 | AIRR/CCB/例外 |
| C2 | C1 所必需的 additive RPC/DTO/schema/迁移 | CCB/冻结矩阵；双读/迁移/回滚；不对外暴露未批准配置/Agent 面 | CCB、ADR、migration |
| C3 | 绑定 G1 criterion 的最小产品可见面（版本只读、保存边界、拒绝提示、移除假功能） | 不新增建模命令；有 G1 criterion 映射；可回滚 | G1 evidence |
| 禁止 | 新 FeatureType/工具/工作流；未登记 schema/core 变更；默认开启且对外暴露的配置/Agent 面；把 Proposed 决策写成冻结 | — | — |

**建议回滚边界（供 Q5 使用）**：

| 变更类 | 回滚方式 | 触发/责任 |
|---|---|---|
| shared contract 1.86/1.87 | 回退新增方法/字段与版本 bump；旧客户端不调用新方法；同步 freeze matrix/CCB | 契约 owner；出现未批准消费方或 Gate 否决 |
| schema 1.0.2/1.0.3、stableId | additive/双读；forward-only 迁移前备份/快照；失败回到旧 schema 只读打开，不原地改写历史 | schema/data owner；迁移失败或旧库不可读 |
| config overlay/写编排 | gate-only，不暴露配置 RPC/UI；关闭 config 路径；epoch 全量失效 | config/backend owner；ARB 否决或 Gate 失败 |
| vendored core hooks | host 不注册时保持 inert；revert core 文件并重建包；P0-08 登记同步 | core/host owner；外部 apply 自检失败或读 lease 泄漏 |
| Gate 产品面 UI | 移除只读/提示/拒绝 UI 动作；不改持久 schema；保留服务端 fail-closed | frontend owner；scope decision 改判 |
| 安全/会话开关 | 默认 off/deny；回滚开关仅限例外窗口，不得发布开启 | security/platform owner；例外到期或 Gate 否决 |

### 4.4 后果

**若采纳 A+**：

- #15 可以在 scope decision + 完整证据包 + Owner/ARB 记录后，被记为“在 Stage 1
  本地/LAN 范围下 met”；但这不是自动关闭 G1。
- 本决定本身不改变 G1 formal 记录；只有 Gate 记录才能把 #15 标为 met。即使 #15
  被记录，G1 仍需其余 14 项与 Gate 签字，G1 不是关闭；G0 仍 **NO-GO**；Stage 1
  不因本决定启动。
- 风险：把“gate 所需”解释过宽，导致平台工作事实上冻结架构。缓解：A+ 清单、
  CCB/冻结矩阵、默认 off/fail-closed、回滚、定期 re-audit。

**若采纳 B**：

- #15 在 D0/ADR-G2 相关决策关闭或 ARB 逐项 defer/allowlist 之前保持 **NOT MET**。
- 安全性/一致性更强，但 Stage 1 本地/LAN 会被显著推迟；且 G1 平台工作本身可能
  被判定为“依赖未决决策的新功能”。
- 若 ARB 选择 B，应同时给出 defer 清单、最晚决策日、失败动作与 Stage 1 影响，
  不得留空。

**若不裁决**：

- #15 维持 **NOT MET/UNVERIFIED**；G1 维持 **0/15**；Stage 1 维持 **NO-GO**。
  这与 `G1-CLOSURE-STATUS-2026-12-05.md` 当前记录一致。

### 4.5 对“能否在不关闭 G0 决策的情况下把 #15 标为 met”的直接回答

- **A+ 下：有条件可以。** 前提是 scope decision 明确把上述 gate 工作排除在“功能”
  之外，A+ allowlist 逐项记录仍未决的 D0/ADR 及其“working assumption/不冻结/
  可回滚”边界，且 §6 其余阻塞项关闭。该记录只说 #15 在该 scope 下成立，**不表示
  相关 G0 决策已解决**，也不改变 G0 NO-GO。
- **B 下：不可以。** 除非相关决策已 Accepted/冻结，或 ARB 逐项明确 defer/allowlist
  并记录最晚决策日与失败动作。

### 4.6 本推荐不做什么

- 不把 #15 标为 met；
- 不关闭 G0/G1；
- 不宣称 Stage 1 入口；
- 不产生 ARB/Legal/Security/Release 签字；
- 不替代 G0-GAP-06 的偏差追认；
- 不证明私有后端仓无新增功能（需脱敏 attestation）。

---

## 5. 裁决记录模板

> 以下为空白模板。**不得预填人名、日期或结论。** 建议作为
> `G1-15-SCOPE-DECISION-<YYYYMMDD>.md` 或 decision register 条目保存。

### 5.1 记录头

```text
Decision ID:            G1-15-SCOPE-<YYYYMMDD>
Status:                 Proposed | Accepted | Modified | Rejected | Deferred
Scope:                  Stage 1 local/LAN (D26) | other: __________
Baseline commit:        __________ (proposed: b92a2d8fa4)
Evidence freeze commit: __________ (proposed: 99a5c9d044)
Owner role:             __________
ARB role (if separate): __________
Date:                   __________
Conditions:             __________
Rollback owner:         __________
Next re-audit:          __________
```

### 5.2 Owner/ARB 必须回答的问题

| # | 问题 | 可选答案/要求 | 记录位置 |
|---|---|---|---|
| Q1 | **Scope**：#15 采用 A、B，还是 A+（A + 依赖允许清单）？ | A / B / A+ / Other；必须给定义 | 本记录 §1 |
| Q2 | **“功能”边界**：哪些类别算“新功能”？是否包括：G1 必需的产品可见面；additive RPC/DTO；schema/params 迁移；vendored core hooks；bug fix/删除假功能？ | 逐类勾选；边界表见 §2.3 | 本记录附件 A |
| Q3 | **允许依赖类别**：允许依赖哪些未决 D0/ADR-G2？是否只允许 C0–C3？条件是什么（owner directive、默认 off、fail-closed、additive、可回滚、不宣称冻结）？ | 逐项列 D0/ADR；未列项按 B 处理 | 本记录附件 B |
| Q4 | **证据要求**：接受哪些证据作为 #15 的关闭输入？是否要求：完整公开 diff 分类；私有仓脱敏 attestation；feature-freeze 声明；CCB 1.86/1.87；G0-GAP-06 追认；G1 criterion 映射；回滚演练？ | 必选/可选；缺项不得 met | 本记录附件 C |
| Q5 | **Rollback**：每个依赖类的回滚方式、触发条件、责任人是什么？schema/迁移、contract 版本、core hook、产品 UI 分别如何回退？ | 逐类写；不得写“后续补” | 本记录附件 D |
| Q6 | **能否在不关闭 G0 决策的情况下把 #15 标为 met？** | 是 / 否 / 有条件；若“是”，必须列出仍未决的决策及 #15 仍成立的理由；若“否”，列出关闭前置 | 本记录 §2 |
| Q7 | **签字权限**：由 Owner 单独裁决，还是必须独立 ARB？D28 合并签字是否足以记录 Owner 风险接受？是否明确“不是独立 ARB 意见”？ | Owner / ARB / Owner+ARB；不得虚构独立签字 | 本记录 §3 |
| Q8 | **Gate 效果与 freeze**：本决定是否改变 G1 formal、G0、Stage 1 状态？冻结点/日期？触发 re-audit 的事件（新 FeatureType/工具、schema/RPC/core 变更、新依赖）？ | 默认：不自动改变；只有 Gate 记录才能标 #15；G0 仍 NO-GO、Stage 1 未启动 | 本记录 §4 |

### 5.3 签字区（空白）

```text
Owner (role):             ____________________  Date: __________
ARB (role, if separate):  ____________________  Date: __________
Security (if required):   ____________________  Date: __________
Legal (if required):      ____________________  Date: __________
Release (if required):    ____________________  Date: __________

Statement: This decision is a scope interpretation for G1 #15 only. It does not
close G0/G1, does not start Stage 1, and does not create an independent ARB,
Security, Legal or Release opinion unless explicitly signed above.
```

### 5.4 必附证据

1. 基线/冻结点 commit 与日期；
2. 公开仓 `git log`/`git diff` 分类清单（至少覆盖所有代码承载提交）；
3. 私有后端仓的脱敏 attestation（变更清单、feature-freeze 声明、依赖映射、
   回滚证据；不含私有路径/源码/密钥/native 构建证据）；
4. 每个产品可见面的 G1 criterion 映射；
5. CCB 1.86/1.87 条目与 freeze matrix 状态；
6. G0-GAP-06 的 Owner/ARB 追认或条件接受记录；
7. A+ allowlist（若选 A+）；
8. 回滚/失败演练记录；
9. 未决项登记（仍未决的 D0/ADR、最晚决策日、失败动作）。

---

## 6. 真实阻塞项与所需证据

| ID | 阻塞项 | 为什么阻塞 | 解释 A/A+ 所需证据 | 解释 B 所需证据 |
|---|---|---|---|---|
| B1 | 判据歧义 | 原文可同时读成产品广度与字面依赖；无 ARB 解释记录 | Q1/Q2 scope decision；边界表签字 | 同左，且必须逐项列依赖 |
| B2 | 无正式 feature-freeze audit | `G0-G1-INDEPENDENT-ASSESSMENT` 已指出；仅 docs 状态表不足 | 基线/窗口、公开 diff 分类、私有脱敏 attestation、freeze 声明 | 同左 + 每个依赖的 ADR 状态 |
| B3 | Gate 产品面 vs 产品广度 | 版本只读 UI、`applyFeatureOps` UI/Agent 入口、拒绝提示是用户可见面 | 逐项绑定 G1 criterion；证明无新增建模命令 | 逐项证明依赖已关闭或 ARB allowlist |
| B4 | CCB 1.86/1.87 记录不完整 | 1.86 为 Proposed/owner-directed，未 ARB；1.87 未在 CCB 找到条目 | 补 1.86 裁决方向、1.87 CCB 条目、freeze matrix 更新 | 同左 + ARB 对 1.86/1.87 的裁决 |
| B5 | G0-GAP-06 未裁决 | G0 前已发生实现偏差；未追认则不能把既有代码当作合规基线 | Owner/ARB 追认/条件接受 + 范围/风险/回滚 | 同左，且作为 #15 前置 |
| B6 | 私有后端仓不可公开审计 | 公开仓不能证明私有面没有新增功能/未登记依赖 | 脱敏 attestation（变更清单、声明、回滚） | 同左 + 私有面依赖映射 |
| B7 | D0 决策仍 Proposed | 至少 D0-4/9/10/11/13/14/15/16 未签 | A+ allowlist + owner-directed working assumption；不宣称冻结 | 逐项 Accepted/Modified/Rejected/Deferred + 条件/日期/失败动作 |
| B8 | ADR-G2 仍 Proposed | ADR-G2-04/05/08/09/10/11/12 未签；schema/config/undo 未冻结 | 记录“未冻结”并限制 additive/fail-closed/rollback | 逐份 ARB 评审/冻结，或明确 defer |
| B9 | core hooks 改变 fork API | `7bf4fbcf32` 新增公开 API report 面 | P0-08 登记、inert/可回滚、host 未注册行为不变 | 同左 + D0-9/D0-10/ADR-G2-08 的裁决 |
| B10 | 签字权限 | D28 明确不冒充独立 ARB；Owner 合并签字不能自动成为 ARB scope decision | Q7 记录 Owner 风险接受 + 明确非独立 ARB | Q7 记录独立 ARB 签字 |
| B11 | 基线未批准 | 本文建议 `b92a2d8fa4`，但未经 Owner/ARB 确认 | 记录确认基线/窗口 | 同左 |
| B12 | 产品代码变更分类 | 圆弧/焦点 bug fix 与 Gate 产品面可能被不同解释 | 逐项分类为维护/删除/Gate 产品面 | 逐项证明不依赖未决决策或已 allowlist |

**结论性提醒**：上述任一项未关闭时，#15 都应保持 **NOT MET/UNVERIFIED**；
不得用本文存在、Owner D28、或 G1 工程状态更新替代裁决记录。

---

## 7. 明确不宣称

- 不宣称 G1 #15 已 met；
- 不宣称 G1 formal 不再是 0/15；
- 不宣称 G0 通过、G2 冻结或 Stage 1 启动；
- 不宣称存在独立 ARB/Security/Legal/Release 签字；
- 不宣称私有后端仓/原生侧已审计（仅建议脱敏 attestation）；
- 不宣称任何生产可用、多用户、DR 达标或发布授权；
- 不把本包的建议基线、A+ 解释或推荐当作已批准事实。

---

## 8. 参考

- [G1 执行计划（判据原文 §7/§10）](./G1-EXECUTION-PLAN.md)
- [G1 工程关闭状态（#15 需 ARB）](./G1-CLOSURE-STATUS-2026-12-05.md)
- [G0/G1 独立评估（#15 NOT MET/UNVERIFIED）](./G0-G1-INDEPENDENT-ASSESSMENT-2026-12.md)
- [G0 决策登记册（D0-1..D0-16 Proposed）](./G0-DECISION-REGISTER.md)
- [G0 Gate 报告（NO-GO）](./G0-GATE-REPORT-2026-11-24.md)
- [ADR-G0-01 产品范围与 Gate 分离](./ADR-G0-01-product-scope-phasing.md)
- [ADR-G0-04 账本/版本/checkpoint](./ADR-G0-04-ledger-version-checkpoint.md)
- [ADR-G0-09 会话/进程模型](./ADR-G0-09-session-process-model.md)
- [ADR-G0-10 Undo 粒度](./ADR-G0-10-undo-granularity.md)
- [ADR-G0-11 变量/配置作用域](./ADR-G0-11-variables-config-scope.md)
- [ADR-G0-13 持久化 ack](./ADR-G0-13-persistence-ack.md)
- [ADR-G0-14 DR/RPO-RTO](./ADR-G0-14-dr-rpo-rto.md)
- [ADR-G0-15 迁移契约](./ADR-G0-15-migration-contract.md)
- [ADR-G0-16 身份归因](./ADR-G0-16-identity-attribution.md)
- [ADR-G2-01 Feature Manifest](./ADR-G2-01-feature-manifest.md)
- [ADR-G2-04 session/command/undo 所有权](./ADR-G2-04-session-command-undo-ownership.md)
- [ADR-G2-05 历史有序特征图/端口](./ADR-G2-05-history-ordered-feature-graph.md)
- [ADR-G2-08 undo/pull/cache 边界](./ADR-G2-08-undo-pull-cache-boundary.md)
- [ADR-G2-09 DocumentVersionGate](./ADR-G2-09-document-version-gate.md)
- [ADR-G2-10 N9 全路径预认证](./ADR-G2-10-n9-full-pre-certification.md)
- [ADR-G2-11 会话级 cursor/Final](./ADR-G2-11-session-scoped-planner-view.md)
- [ADR-G2-12 schema/BIS 冻结方向](./ADR-G2-12-schema-bis-freeze-local-lan.md)
- [契约变更板（CCB 1.86 Proposed）](./CONTRACT-CHANGE-BOARD.md)
- [接口冻结矩阵](./INTERFACE-FREEZE-MATRIX.md)
- [Stage 0b Gate-Only AIRR（不新增建模功能）](./AIRR-2026-12-GATE-ONLY-IMPLEMENTATION.md)
- [C3/C7 AIRR（applyFeatureOps）](./AIRR-2026-12-C3-C7-UNDO-BOUNDARY-OPERATION-GROUP.md)
- [N9 R4/R15 core hooks AIRR](./AIRR-2026-12-N9-R4-R15-CORE-HOOKS.md)
- [Stage 1 Owner 合并签字（非独立 ARB）](./STAGE-1-OWNER-CONSOLIDATED-SIGNOFF-2026-12.md)
- [Stage 1 入口签字矩阵](./STAGE-1-ENTRY-SIGNOFF-MATRIX-2026-12.md)
- [Stage 0b 剩余 ARB 决策包](./STAGE-0B-REMAINING-ARB-DECISION-PACKET-2026-12.md)
- [例外登记（X-15/X-21/X-27/X-28 等）](./EXCEPTIONS.md)
- [架构硬化计划（§10 执行规则）](../research/lubancad-architecture-assessment/10-ARCHITECTURE-HARDENING-PLAN.md)
