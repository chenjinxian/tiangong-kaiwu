# A0-ONSHAPE-REGISTRY-X-010A-POLICY-2026-12-14 — Onshape registry 基线：X-010a schema/身份策略 v0（X-010）

> **状态：A0 工程侧交付（E0/E1）；非冻结 / 非发布 / 非法律意见。**
> 日期：2026-12-14；槽位：A0（X-C1）；关联 taskId：**X-010**（本文件覆盖 X-010a；
> X-010b 未开始）；证据等级：E0/E1。
> 本文件**不冻结任何 registry 行**、不修改 `docs/parity/part-studio-interface-registry.json`、
> `part-studio-interface-registry.schema.json`、`validate-registry.mjs` 或 page map；
> 不运行 `--expect 122`，不宣称和解完成或 registry v1。
> 唯一的执行动作：2026-12-14 只读运行 `node docs/parity/validate-registry.mjs`（默认结构门，
> 无 `--expect`、无 `--report-out`）用于核实现状；结果见 §2.5。
> 快照时点：2026-12-14 于分支 `docs/m14-a0-slot-governance` 只读读取主树。

## 1. 目的与边界

- **目的**：为 X-010 先交付 **X-010a（G0/G1 schema/身份策略 v0）**：interfaceId 身份规则、
  字段矩阵、evidenceStatus 冻结禁令、NR-001..010 记账框架、validator/page-map 对接。
- **拆分口径（registry 原文）**：X-010a = G0/G1 schema/身份策略；**X-010b = G2 行内容冻结
  （C-001 后）**（`docs/superpowers/specs/phase1-task-registry.json:6896-6901`）。
  X-010a 无前置；X-010b 依赖 C-001 和解。
- **边界**：
  1. 不冻结任何行、不写 `reconciled`、不宣布 registry v1；
  2. 不改 registry/schema/validator/page map/needs-review JSON；
  3. 字段矩阵中的“建议新增”均为**策略提议**，未改 schema；
  4. 不虚构 NR 处置结论、owner 人名或 live 证据；
  5. 不把 `covered`/`doc-explicit` 等写成 `supported`/`full`。
- **任务出处**：X-010（`:6885-6907`，`phase1Status: pending-decision`，gate
  “X-010a G0/G1；X-010b C-001 后”）；C-001（`:5011-5034`，acceptance
  “126/122/153 差集表可复核；NR-001..010 有处置；行 owner/证据目标明确；不写 supported”）。

## 2. 现状（快照 = 2026-12-14 本分支读取）

### 2.1 registry 文件事实

来源：`docs/parity/part-studio-interface-registry.json`（只读）。

| 项 | 值 | 出处 |
|---|---|---|
| `schemaVersion` | **1** | `:2` |
| `registryVersion` | **0.1.0** | `:3` |
| `source` | `pageCount:158`、`semanticCount:150`、`nonConceptCount:122` | `:4-10` |
| `reconciliation` | `subdomainSum:153`、`status:"unreconciled"`、7 条 dedupRules | `:11-23` |
| 行数 | **126**（S1=23、S2=26、F1=33、F2=18、F3=22、X=4） | 本代理只读统计；validator 输出同值 |
| `interfaceId` 重复 | **0**（126 行唯一） | 本代理只读统计 |
| `contractHash` | **126/126 行均有** `sha256:<64 hex>` | 本代理只读统计 |
| `paramsVersion` | **全 0**（占位，未冻结） | 本代理只读统计；schema `:70` 说明“0 = 占位，未冻结” |
| `evidenceStatus` | doc-explicit=**102**、doc-implied=**16**、needs-review=**7**、live-required=**1** | 本代理只读统计；validator 输出同值 |
| `variant` 字段 | 43 行有 variant | 本代理只读统计 |
| 行级 `owner`/`evidenceTarget` | **不存在**（schema 的 interface 为 `additionalProperties:false`） | schema `:47-118` |

### 2.2 page map 事实

来源：`docs/parity/part-studio-interface-page-map.json`（只读）。

- `status`：“evidence-mapped; 158/150 candidates enumerated, owner confirmation absent;
  unreconciled”（`:5`）。
- `counts`：`subdomainSum:153` = **56 Sketch Tools 页 + 81 Feature Tools 页 +
  16 concept/UI/table/material 页**（`:34-42`）；`rowsTotal:154`（153 页行 + 1 non-page）。
- dispositions：interface=122、variant-collapsed=7、concept/UI/table/material=21、
  metadata-interace=4、out-of-scope=0。
- `countChecks`：`subdomainSum`、`pageToNonX`、`nonXFamilySum`、`registryRows`、
  `specClauses` 为 pass；**`declaredPages`（158）与 `conceptTopics`（28）为 `pass:false`**
  （`observed:null`，仅有候选枚举，无唯一 158 页集合/28 项枚举被 spec 指定）。
- `reconciliation.status`：“unreconciled”（`:191`）。

### 2.3 needs-review 文件事实

来源：`docs/parity/part-studio-interface-needs-review.json`（只读）。

- `items` 共 **10** 项：**NR-001..NR-010**（`:9-119`），全部 `owner:"TBD"`；
  status：needs-review **9** 项 + live-required **1** 项（NR-007）。
- `rules`（`:121+`）：“needs-review / live-required 项在裁决/实测前不得冻结对应 schema
  字段，不得记 full”；“文档冲突不得用文档猜测；需要 Onshape UI 实测或 Owner 产品裁决并
  记录证据”；“完整 122 行 registry 在 AG2 生成；本清单是 AG0 的对账输入”。

### 2.4 schema 事实

来源：`docs/parity/part-studio-interface-registry.schema.json`（只读）。

- 顶层必需：`schemaVersion/source/reconciliation/interfaces`（`:7-13`）；
  `registryVersion` **可选**（正则 semver；说明 Feature Manifest 生成器要求它，`:11-15`）。
- interface 必需字段：`interfaceId/family/name/availability/evidenceStatus/paramsVersion/
  acceptance/migration`（`:49-52`）；interface 为 `additionalProperties:false`（`:53`）。
- `interfaceId` pattern：`^(PartStudio|Sketch|Assembly|Drawing)/[a-z0-9_\-]+$`（`:55-59`）。
- `evidenceStatus` 枚举：`doc-explicit|doc-implied|live-required|needs-review`；
  说明“needs-review/live-required 不得冻结、不得记 full”（`:77-81`）。
- `contractHash`：可选、`^sha256:[0-9a-f]{64}$`（`:103-107`）；无 `registryRootHash` 字段
  （由 Feature Manifest 生成器计算）。

### 2.5 validator 行为（已执行默认结构门；未执行 `--expect 122`）

来源：`docs/parity/validate-registry.mjs`（只读）＋ 2026-12-14 默认运行输出。

- 默认结构门：**exit 0**（“structurally valid; reconciliation=unreconciled”），并打印
  `MAP RECONCILIATION: UNRECONCILED`；结构错误才失败（源码注释 `:8-29,40-44`；
  本次运行实际输出 `PASS: registry is structurally valid; 122 non-X + 4 X rows;
  reconciliation=unreconciled`）。
- 检查项：`interfaceId` 重复（`:352`）、字段重名（`:299`）、availability 重复（`:371`）、
  contractHash 格式（`:398`）、page map 的 56+81+16 页面集合与 153→122 计数
  （文件头 `:20-23`；`counts` 与 `countChecks` 交叉校验）、needs-review 覆盖 10/10。
- `--expect <count>`：**未执行**。按源码规则，它要求 non-X 计数匹配**且**
  `reconciliation.status` 为 `reconciled`（`:1150,1332-1335`）；当前 status 为
  `unreconciled`，故该目标门当前不能通过（未运行、不宣称通过）。
- 目标门分层：结构校验保持阻断；`--expect` 目标门在 owner 关闭 158/150/28 证据缺口前
  **非阻断**（源码注释 `:25-29`）。

## 3. X-010a 策略 v0（策略提议；未改 schema/registry/validator）

### 3.1 interfaceId 身份规则

1. **形态**：沿用 schema pattern `^(PartStudio|Sketch|Assembly|Drawing)/[a-z0-9_\-]+$`
   （schema `:58`）。ID 的域前缀表示页面主归属；不得新增第五类前缀。
2. **页面路径稳定派生**：一个 interfaceId 对应一个**主页面（primary page）**；页面标题到
   ID 的映射须可复核（page map 的 `rows[]` 与 `dispositions` 是当前证据面）。
   记录型页面（metadata，family X）也走同一规则（当前 4 行 X：Variable/Query Variable/
   Tag/Variable Table），不另立命名面。
3. **variant 折叠与去重**：同一语义的多页面按现有 dedupRules 折叠为一个 interfaceId，
   用 `variant` 区分；当前 7 个 variant-collapsed 页（circle/arc/rectangle/polygon/
   PartStudio pattern）与例外保留（`Sketch/pattern_linear` 与 `Sketch/pattern_circular`
   两行，因 spec 分开 §3.7.7/§3.7.8）（registry `:15-16`；page map `counts.variantCollapses`）。
4. **spec-only 行**：目前恰有 1 个 spec-only 接口（Quadrant），ID 必须同样稳定，
   不因缺少对应 live 页面而改 ID。
5. **改名/拆分/合并的稳定性**：
   - 改名：**不得改 ID**；名称变化只改 `name`/`onshapeSemantics`，属 evidence-only，
     不 bump `registryVersion`（schema `:14`：evidence-only 变化不 bump）；
   - 拆分：新增 ID（additive），旧 ID 保留或按显式迁移登记（`migrationTargets` 已有可选字段，
     schema `:113-117`）；不得复用旧 ID 指向新语义；
   - 合并：保留一个 ID，其余登记为 variant/别名并在 `migration`/`migrationTargets` 记录去向；
   - 任何 ID 集合变化均为语义变更，须 bump `registryVersion`（additive），并在 C-001
     差集表中可复核。
6. **禁止**：不得引入 V1/V2/V3 代际 ID 或兼容 shim（P0-11）；不得用页面标题直接当 ID
    （必须是规范化的小写路径片段）。

### 3.2 字段矩阵（必需 vs 建议新增；建议项未改 schema）

| 字段 | 现状 | 策略 v0 | 备注 |
|---|---|---|---|
| `interfaceId` | schema 必需 | 必需 | 身份规则见 §3.1 |
| `family` | schema 必需（S1/S2/F1/F2/F3/X） | 必需 | 不得新增 family 值（须 ADR/CCB） |
| `name` | schema 必需 | 必需 | 改名不改 ID |
| `availability` | schema 必需（≥1 枚举） | 必需 | — |
| `evidenceStatus` | schema 必需 | 必需 | 冻结禁令见 §3.3 |
| `paramsVersion` | schema 必需（整数 ≥0） | 必需 | 当前全 0；非 0 才表示参数面语义版本 |
| `acceptance`（normal/boundary/failure） | schema 必需 | 必需 | `realStackRef` 不得为 needs-review 行填写（schema `:91`） |
| `migration.fromLegacy` | schema 必需 | 必需 | 无来源填 `none` |
| `registryVersion` | schema 顶层**可选** | **建议升为必需**（策略提议） | Feature Manifest 生成器已要求（schema `:14`） |
| `contractHash` | schema 行级**可选**；当前 126/126 行均有 | **建议升为必需**（策略提议） | 由 `generate-feature-manifest.mjs` 重算/校验；禁手写 |
| `owner`（行级） | **schema 不存在**（additionalProperties:false） | **建议新增**（策略提议，需 schema 变更） | 用角色而非人名；当前 needs-review 项 owner=TBD |
| `evidenceTarget`（行级） | **schema 不存在** | **建议新增**（策略提议，需 schema 变更） | 指向可复核证据目标（页面/live 采集/裁决记录） |
| `variant`/`onshapeSemantics`/`targetDto`/`definitionVersion`/`ports`/`fieldMetadata`/`defaultsEvidence`/`blockedFields`/`migrationTargets` | schema 可选 | 保持可选 | 语义字段进入 `registryRootHash` 的按 schema 说明执行 |

> 上表“建议”项是**策略提议**，未修改 schema；由于 interface 为
> `additionalProperties:false`，新增行级 `owner`/`evidenceTarget` 需要 schemaVersion bump
> 与生成器/validator 同批变更，属 X-010b 之后的独立变更，不在本文件实施。

### 3.3 evidenceStatus 冻结禁令（v0）

| evidenceStatus | 行数（当前） | 冻结资格 | 规则 |
|---|---:|---|---|
| `needs-review` | 7 | **禁止冻结** | 裁决/live 实测前不得冻结对应 schema 字段，不得记 full（needs-review JSON rules；schema `:80`） |
| `live-required` | 1（PartStudio/extrude） | **禁止冻结** | 同上；“不得用文档猜测”组合矩阵（NR-007） |
| `doc-implied` | 16 | **补证后**方可进入冻结候选 | 须补页面原文/默认值/live 证据目标，否则保持非冻结 |
| `doc-explicit` | 102 | **可进入冻结候选** | 仅是候选；X-010b 仍须 C-001 和解、行 owner/证据目标明确、registry v1 |

补充：`doc-explicit` 的“可进入候选”不是冻结状态，也不是 `supported`/`full`；
冻结动作只在 X-010b 门（§4）满足后发生。

### 3.4 NR-001..010 记账框架（现状登记，不虚构处置）

来源：`docs/parity/part-studio-interface-needs-review.json`（10 项，全部
`owner:"TBD"`，无处置结论）。以下为逐项登记；所需证据取原文 `resolutionRequired`。

| ID | 域/页面 | 主题（冲突摘要） | 状态 | owner | 所需证据（原文） | 处置 |
|---|---|---|---|---|---|---|
| NR-001 | PartStudio/sheet_metal_model + sheet_metal_bend | Symmetric 端型（Blind+Through all vs Blind only） | needs-review | TBD | Onshape UI 实测或产品裁决 | **未处置** |
| NR-002 | PartStudio/sheet_metal_bend_relief | depth scale 上限（5.00 vs 2.00） | needs-review | TBD | Onshape UI 实测或产品裁决 | **未处置** |
| NR-003 | PartStudio/sheet_metal_joint | K Factor 单位/范围（“-1000 to 1.00”可疑） | needs-review | TBD | Onshape UI 实测或产品裁决 | **未处置** |
| NR-004 | Sketch/slot | 槽尺寸是否链接 | needs-review | TBD | Onshape UI 实测或产品裁决 | **未处置** |
| NR-005 | Sketch/insert_image | 支持图片格式（PNG/JPEG/BMP vs GIF） | needs-review | TBD | Onshape UI 实测或产品裁决 | **未处置** |
| NR-006 | Sketch/coincident | 多选重合配对规则 | needs-review | TBD | live 确认；显式 pairs 表达避免歧义 | **未处置** |
| NR-007 | PartStudio/extrude | Surface/Thin 与 Result 组合限制 | **live-required** | TBD | live 确认；不得用文档猜测冻结组合矩阵 | **未处置** |
| NR-008 | skConstraint | 约束实体绑定参数缺失 | needs-review | TBD | 取得附录 I.5 与 §3.5 的 ConstraintType 全集与绑定形态 | **未处置** |
| NR-009 | skConstraint/ConstraintType | ConstraintType 全集（19 kind 非 1:1） | needs-review | TBD | 以 §3.5.2 全表 16 行 + 尺寸子族 + continuity 为对照，逐行 conformance case | **未处置** |
| NR-010 | skImage | 返回值是否含角点 ID | needs-review | TBD | 确认返回是否含角点 ID（影响 SketchVertex 身份模型） | **未处置** |

**owner 角色（提议，不写人名）**：C1（registry 和解与差集表）、Q1（live 证据采集/
独立复核）、A0（策略与冻结门登记）；具体 owner 由 C-001/X-010b 排期时确认。
**C-001 的 126/122/153 差集表**是独立对账工件（C-001 acceptance），本文不代替它；
NR 记账与差集表的对应关系须在 X-010b 前可复核。

### 3.5 validator / page-map 对接

| 检查 | 现状 | 缺口/策略 |
|---|---|---|
| interfaceId 唯一 | 已检查（validator `:352`） | 无 |
| 字段重名 | 已检查（`:299`） | 无 |
| page map 集合 56+81+16 与 153→122 | 已检查（文件头 `:20-23`；counts/countChecks） | `declaredPages(158)` 与 `conceptTopics(28)` 仍 `pass:false`，仅有候选枚举 |
| needs-review 覆盖 | 10/10 覆盖（本次运行输出） | 覆盖 ≠ 处置；处置仍为 TBD |
| `--expect 122` 目标门 | 存在但当前必不通过（status unreconciled；`:1150,1332-1335`） | 目标门非阻断；待 C-001 和解后再启用为阻断 |
| registryVersion / registryRootHash | `registryVersion` 可选；`registryRootHash` 由生成器计算 | 策略建议 registryVersion 必需；不改 schema |
| 行 owner/evidenceTarget | 不存在 | 建议新增（需 schema 变更，见 §3.2） |

## 4. X-010b 门（行内容冻结；C-001 和解后）

X-010b **未开始**。进入条件（按 C-001/X-010 registry 原文 + 本策略）：

1. **C-001 和解完成**：126/122/153 差集表可复核（含 158/150/28 证据缺口的处置或显式
   降级），`reconciliation.status` 才能改为 `reconciled`（schema `:35`）。
2. **NR-001..010 有处置**：每项有裁决/实测结论、证据目标与 owner（C-001 acceptance）。
3. **行 owner/证据目标明确**：按 §3.2 策略落实（若需 schema 字段，先完成 schemaVersion
   bump 与生成器/validator 同批变更）。
4. **registry v1**：`registryVersion` 按 additive semver bump（schema `:14`）；
   不得在差集表不可复核时宣布 v1。
5. **冻结证据**：证据等级 E1（结构/契约）＋冻结时点快照（文件 hash、行数、
   evidenceStatus 分布、page map 状态）；E2/E3 不由实现者自证。
6. **不改变能力状态**：行内容冻结不等于 `supported`/`full`；能力账本 full=0 不因冻结改变。

当前状态：0/6 满足；X-010b 依赖 C-001，C-001 仍 `disposition`（`phase1-task-registry.json:5025`）。

## 5. 风险与阻塞

| 风险/阻塞 | 说明 | 出处 |
|---|---|---|
| 158/150 未证 | `declaredPages`/`conceptTopics` 仅有候选枚举，无唯一 158 页集合/28 项 spec 指定 | page map `countChecks`；`evidenceChecks` |
| NR 全部未处置 | 10 项 owner=TBD、无裁决/实测结论 | needs-review JSON |
| schema 封闭 | interface `additionalProperties:false`，行级 owner/evidenceTarget 需 schemaVersion bump | schema `:53` |
| 目标门非阻断 | `--expect 122` 当前不可通过且按设计非阻断，易被误读为“已对齐” | validator `:25-29,1150,1332-1335` |
| 行数/证据分布易漂移 | 126/122/153 与 102/16/7/1 为当前快照；任何行增删都要重核 | 本文 §2 |
| C-001 前置 | X-010b 行冻结必须等 C-001 和解；不得提前冻结 | `phase1-task-registry.json:6895,5022-5028` |
| 状态词误用 | doc-explicit/covered 不得写成 supported/full | `docs/parity/part-studio-interface-registry.schema.json:77-81`；status 定义 |

## 6. 不宣称清单

- registry 行内容**未冻结**；任何行都未进入 X-010b 冻结。
- 126/122/153 **未和解**；`reconciliation.status` 仍为 `unreconciled`。
- NR-001..010 **未处置**；不虚构裁决、owner 人名或 live 证据。
- `--expect 122` **未执行**，也不宣称其通过；默认结构门 PASS 不等于和解。
- `registryVersion` 仍为 **0.1.0**；registry v1 **未发布**。
- schema/validator/registry/page map **未修改**。
- 不宣称任何接口 `supported`/`full`/`covered`；能力账本 full=0 不变。
- Legal 未确认；本文件是工程侧处置，不是法律意见，不构成授权或合规结论。

## 7. 关联任务与验收对照（X-010）

| X-010 验收点 | 本文对应 | 结论 |
|---|---|---|
| X-010a schema/身份策略 v0 | §3.1（身份规则）、§3.2（字段矩阵）、§3.3（冻结禁令）、§3.4（NR 记账）、§3.5（validator/page-map 对接）、§4（X-010b 门） | **X-010a 策略 v0 交付完成（E0/E1，策略提议；未改 schema）** |
| X-010b 行内容冻结仅在 C-001 和解后 | §4 | **X-010b 未开始**；门条件 0/6 |
| registry v1 | §4 第 4 条 | **未达成**；registryVersion 仍 0.1.0 |
| X-010 notes（126 行 unreconciled；TBD 行冻结时点/NR；X-010a 先行；不得宣称行内容冻结） | §2（现状）、§3.4（NR）、§6（不宣称） | 已按主树登记；未虚构处置 |
| C-001 关联（126/122/153 差集表；NR 处置；行 owner/证据目标） | §3.4、§4 | 作为 X-010b 前置登记；C-001 未完成 |

**任务状态**：X-010 维持 `pending-decision`。本文只交付 X-010a 策略 v0，
不构成行冻结、和解、registry v1 发布或能力升级。
