# A0 NODS 研究仓处置与 release 硬拒绝（LGL-003）

> **状态：A0 工程侧登记（E0）；Legal 未确认；非授权 / 非法律意见。** 版本 **v0.1**（2026-12-14）。
> 本文件是工程侧处置记录，**不是**法律意见、**不是**授权、**不是**发布证据、**不是**接口冻结；对 NODS 的定义/范围不作任何自拟。
> 日期：2026-12-14
> 槽位：A0
> 关联 taskId：**LGL-003**（NODS 研究仓处置与 release 硬拒绝）
> registry 状态：`listed-blocked`（Legal 未闭合；未开始）
> 证据等级：E0（治理工件）；未运行构建/测试/扫描/发布命令。
> 缩略引用：`registry` = `docs/superpowers/specs/phase1-task-registry.json`；`MODULE-TECHNICAL-ROUTES` = `docs/architecture/MODULE-TECHNICAL-ROUTES-2026-12-12.md`；`PROJECT-TEAM-ASSIGNMENT` = `docs/architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md`。

---

## 1. NODS 定义与范围（待提供，A0 不自行定义）

1. 公开树**没有** NODS 的缩写定义、范围、仓内容清单、ADR/例外条目或 `docs/research` 研究记录。2026-12-14 A0 只读检索确认：NODS 仅出现在下列 3 处（不含本批 A0 新文档）。
2. 因此本文件**不定义** NODS，只登记：
   - 现有提及原文；
   - 候选状态（`prohibited-until-legal`）；
   - release/packaging 硬拒绝的**目标规则**与**当前缺口**；
   - 重开条件与证据口径。
3. NODS 的定义、范围、仓内容与处置结论由 **Owner / N1 / Legal** 提供书面材料后，由 A0 按 §5 更新本文件；在此之前任何工程判断都按“未知/禁止”处理（不得猜测、不得试用、不得进入候选）。

---

## 2. 现有提及（逐字引用，3 处）

### 2.1 registry 任务行（`docs/superpowers/specs/phase1-task-registry.json` L8661-8683）

- `taskId`：`LGL-003`（L8662 标题：“NODS 研究仓处置与 release 硬拒绝”）
- `dependencies`（L8671）：“LGL-001/002、跨仓审计、ADR-G0-19、P-17=B”
- `acceptance`（L8672）：“Legal 书面结论前 NODS 不作候选；release/packaging 硬拒绝；开关/缓存不进发布；证据类别级”
- `phase1Status`（L8674）：`listed-blocked`
- `notes`（L8677）：“Legal 未闭合；未开始；P15-SCC 同步（2026-12-12）：Legal 未闭合；SCC 解环（R-22）：不再作为 STF-003 的任务前置；NODS 可作预算假设/预算行”

### 2.2 团队派工（`docs/architecture/PROJECT-TEAM-ASSIGNMENT-2026-12-12.md` L173）

> “| **LGL-C1**（M13/A0/docs+Legal） | 6：LGL-001..006 | N-C1、N-C3、N-C4、SOL-C1、X-C1、X-C2 | M0–M3 | ACIS Register、未授权能力处置、NODS、GPL/on-prem、合规发布门 |”

### 2.3 模块技术路线（`docs/architecture/MODULE-TECHNICAL-ROUTES-2026-12-12.md` L75）

> “构建：`ITWIN_ENABLE_ACIS`/`ITWIN_ENABLE_PSBREPGEOMETRY` 默认 OFF；NODS local-only，release 硬拒绝；native SolverCore 不存在。”

### 2.4 关联事实（不构成 NODS 定义）

- `P-17=B`：多用户/会话隔离/ACL 硬化 deferred，不进入本期；本期只做单写者 ACL/PDP/归因基线，不承诺多用户/协作（registry L6613）；另有“P-17=B 不做发布硬化”的登记（registry L6853）。该事实只用于说明 LGL-003 的依赖背景，**不是** NODS 的许可或技术结论。
- `19 槽`：46 包/330 行/19 实现槽位的派工基线（PROJECT-TEAM-ASSIGNMENT L5）；候选不派工、不得进入 19 槽负载（L227）。NODS 不属于产品候选（见 §3），故不进入 19 槽负载——这是候选状态的结果，不是新增派工结论。

---

## 3. 候选状态：`prohibited-until-legal`

本文件使用局部候选状态词表（与 registry 任务状态词表分开，不改变任一条任务状态）：

| 候选状态 | 含义 | 允许动作 |
|---|---|---|
| `prohibited-until-legal` | Legal 书面结论前禁止作为任何候选（产品/实现/发布/演示） | 仅允许：预算假设/预算行、Governance 登记、Legal 材料准备 |
| `candidate`（未启用） | 仅在 Legal 书面结论 + Owner 批准 + ADR 后成立 | 当前无条目 |

执行口径：

1. **不作产品候选**：不进入范围承诺、不进入能力账本 `full/covered`、不进入示例/演示、不进入 conformance。
2. **不进 19 槽负载**：不作为实现槽位任务排产（引用 PROJECT-TEAM-ASSIGNMENT L227 的“候选不派工”政策；NODS 本就不在 19 槽表内）。
3. **可作预算假设/预算行**：R-22 原文为“NODS 可作预算假设/预算行”（registry L8677）。该许可仅限预算/规划假设，**不构成**采购承诺、实现授权或发布许可；预算量级引用 STF-003（不写价格）。
4. **不改变 registry 状态**：LGL-003 仍为 `listed-blocked`；本文件不是任务开工或验收。

---

## 4. release / packaging 硬拒绝

### 4.1 目标规则（A0 登记的目标态，尚未实现）

| 目标类别 | 目标规则 | 当前实现状态（2026-12-14，公开树只读检索） | owner（角色） | 期限 |
|---|---|---|---|---|
| 产物名扫描 | release 产物（MS tgz、镜像层、deploy bundle）内出现 NODS 相关文件/目录即阻断 | **未实现**（`scripts/release-gate.ps1`、`scripts/check-release-hygiene.mjs`、`.github/workflows/ci.yml` 均无 NODS 规则） | Release/A0 | TBD（不写日期） |
| 路径扫描 | 构建输出、`node_modules`、缓存目录、`dist-backend` 等路径出现 NODS 内容即阻断 | **未实现** | Release/A0 | TBD |
| 构建开关 | `ITWIN_ENABLE_ACIS`/`ITWIN_ENABLE_PSBREPGEOMETRY` 默认 OFF；NODS 仅 local-only，release 构建不得开启 | **公开树不可验证**：属私有 native 构建面（MODULE-TECHNICAL-ROUTES L75）；公开仓只能登记政策，不能审计实际构建参数 | N1/Release | TBD |
| 缓存 | 构建缓存/包缓存/CI 缓存不得把 NODS 带入发布物 | **未实现**（无缓存内容扫描/白名单） | Release/CI | TBD |
| CI 扫描 | CI 增加 NODS artifact/开关/缓存扫描，命中即 fail | **未实现**（CI 现有契约/构建/测试门，无 NODS 规则，`.github/workflows/ci.yml` L123-198） | CI/A0 | TBD |
| 打包脚本 | release 打包前硬拒绝 NODS 文件/开关/缓存 | **未实现**（无 `release-gate`/`check-release-hygiene` 规则） | Release | TBD |
| release 证据 | release manifest/SBOM 声明“无 NODS artifact”并可由第三方复核 | **未实现**：r1a 公开预览无 SBOM/manifest（`docs/RELEASE-backend-20261214-r1a.md` L89-97），NODS 扫描更无从谈起 | Release/A0 | TBD |

### 4.2 当前可执行门禁与缺口（诚实口径）

- **已有**：ThickenSheet/InterOp 等许可门（core/editor native 前 fail-closed）、release packaging/provenance/契约门（release-gate/hygiene/contract bundle/verify-stack）。这些门**都不识别 NODS**。
- **没有**：任何 NODS 自动规则、NODS artifact 清单、NODS 构建开关审计、NODS 缓存排除、NODS SBOM 声明。
- 结论：**“release 硬拒绝”目前只是政策表述（MODULE-TECHNICAL-ROUTES L75），不是可执行门**；本文件把它登记为待实现项，owner/期限 TBD，不写日期，不冒充已完成。

### 4.3 证据（类别级）

| 证据类别 | 状态 |
|---|---|
| E0：治理登记（本文件） | 已交付（v0.1） |
| E1：扫描规则/单测（产物名、路径、缓存、CI） | 未执行 |
| E2：在发布候选产物上执行扫描并留存结果 | 未执行 |
| Legal 书面结论 | 未取得（`not-confirmed`） |
| NODS 定义/范围/仓内容清单 | 未提供（待 Owner/N1/Legal） |

---

## 5. 重开与升版条件

1. Owner/N1/Legal 提供 NODS 定义、范围与仓内容清单；
2. Legal 出具书面结论（`written-allowed/conditional/denied`），A0 登记证据编号与适用范围；
3. release 等级或分发形态变化（公开预览→工业/生产，或新增 on-prem/客户端形态）；
4. 任一 NODS 扫描规则/开关/缓存策略落地或变更；
5. 例外到期或任何安全/许可事件触发。

每次变化按 §6 升版并记录变更表；在 (1)(2) 完成前不得把 NODS 从 `prohibited-until-legal` 移出。

---

## 6. 版本与变更

| 版本 | 日期 | 变更摘要 |
|---|---|---|
| v0.1 | 2026-12-14 | 初始登记：3 处原文引用；候选状态 `prohibited-until-legal`；release/packaging 硬拒绝=目标态未实现；Legal `not-confirmed` |

规则：条目只增不删；变更须写明依据（registry/任务/书面材料）、影响面与下一步；不得静默把未实现写成已实现。

---

## 7. 不宣称清单

- 不宣称 NODS 已处置、已定义、已评估、已允许或已可作候选。
- 不宣称 release/packaging 硬拒绝已自动执行或已有规则。
- 不宣称公开树已审计 NODS（构建开关属私有面，公开树不可验证）。
- 不宣称本文件构成 Legal 意见、采购承诺或预算批准。
- 不宣称 LGL-003 已完成或可关闭（registry 仍 `listed-blocked`）。

---

## 8. 关联任务与验收对照（LGL-003；registry L8661-8683）

| 验收点（registry L8672） | 本文对应 | 当前结论 |
|---|---|---|
| Legal 书面结论前 NODS 不作候选 | §3（`prohibited-until-legal`） | 已登记；Legal 未确认 |
| release/packaging 硬拒绝 | §4（目标规则表 + 缺口） | **未接线/未实现** |
| 开关/缓存不进发布 | §4.1（构建开关/缓存行） | 政策有、自动规则无 |
| 证据类别级 | §4.3 | E0 已交付；E1/E2 未执行 |
| notes：不再作为 STF-003 前置；可作预算假设/预算行（R-22） | §2.1/§3.3 | 已登记；仅预算/规划口径 |

**LGL-003 交付判定（A0 口径）**：登记完成（E0）；硬拒绝规则**未接线**；Legal **未确认**；任务保持 `listed-blocked`。
