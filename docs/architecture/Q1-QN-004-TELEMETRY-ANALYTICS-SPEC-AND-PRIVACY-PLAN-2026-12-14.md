# Q1-QN-004：遥测/分析事件 schema 草案与隐私评审计划（未实现）

> **日期**：2026-12-14
> **槽位**：Q1（独立 QA / 证据）
> **状态**：Q1 工程侧交付（E0 规格草案）；registry `listed`；**非实现 / 非证据 / 非隐私评审通过 / 非批准 / 非发布**
> **关联 taskId**：QN-004（`docs/superpowers/specs/phase1-task-registry.json:8157-8179`）
> **证据等级**：E0+E1（目标）；**未执行**

本文件定义遥测事件 schema v0 草案（`proposed`、default-off）、隐私评审清单、opt-out 设计、采样与看板规格、E0/E1 验证计划。
**不宣称 opt-out 已生效、隐私评审已通过、无 PII 已验证、采样/看板已运行或任何遥测数值。**

---

## 0. 验收、依赖与 blocked 状态

| 事实 | 值/口径 | 来源 |
|---|---|---|
| QN-004 标题 | 遥测/分析 | `phase1-task-registry.json:8158` |
| 依赖 | Q-006、AI-007、SEC-003 | `phase1-task-registry.json:8167` |
| 验收原文 | 事件 schema；隐私评审；opt-out 生效；无 PII/模型内容；采样；看板规格 | `phase1-task-registry.json:8168` |
| 证据等级 | E0+E1 | `phase1-task-registry.json:8169` |
| 状态 | `listed` | `phase1-task-registry.json:8170` |
| gate | G7（证据门；不变） | `phase1-task-registry.json:8171` |
| notes | 规划候选；服务端后端待定 | `phase1-task-registry.json:8173` |
| Q-006 状态 | `disposition`；notes“S0 允许模板；证据台账未建立；公共/私有边界规则；不是证据执行” | `phase1-task-registry.json:7042`、`:7045` |
| AI-007 状态 | `listed`；验收含 trace/无 PII；notes“未运行不填 eval/成本/延迟数字” | `phase1-task-registry.json:7808`、`:7810`、`:7813` |
| SEC-003 状态 | `listed`；验收含 secret/PII 脱敏；notes“单写者可先行候选；MS 通用落点待定” | `phase1-task-registry.json:7904`、`:7906`、`:7909` |
| X-009 状态 | `listed-blocked`（Q-005/Q-007 未实现、独立 runner/真栈未排期） | `phase1-task-registry.json:6874`、`:6877` |
| 现状 | 全仓无遥测实现：仅 `luban-cad/apps/web/src/clients/http/ApiClientError.ts:8` 注释“code 供遥测/业务分支”；`luban-cad/apps/web/package.json` 无 telemetry/analytics 依赖 | 本文件核对 |
| 隐私/脱敏依据 | 数据分级；日志“MS/WA/BFF 无统一 requestId、无 redact；URL 查询串/邮箱/模型名可能落日志；必须有 PII 策略与保留期” | `docs/research/lubancad-architecture-assessment/09-INDUSTRIAL-TARGET-ARCHITECTURE.md:234-249`（`:238-243`、`:247`） |
| 脱敏缺口 | `redactSecrets` 仅用于冷开 benchmark 报告，**不是产品日志/审计日志脱敏实现**；R-SEC-004-02 gap | `docs/operations/A0-SEC-004-SECRET-AND-CONFIG-HYGIENE-2026-12-14.md:130-152`（`:141`）、`:147-149`、`:184` |
| 公私边界 | 公共仓只写脱敏/类别/相对路径；原始日志/trace/截图放私有受控区 | `docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:225-237` |
| 观测先例 | `shadow` 事件字段/采样/保留期未定；与日志规范一并评审；**默认 off 零新增日志** | `docs/architecture/AIRR-AF-2-R2-VERSION-GATE-2026-12-11.md:600` |

**当前结论（事实）**：无事件 schema 实现、无隐私评审记录、无 opt-out 实现/验证、无采样、无看板规格/上线、服务端后端待定；三个直接依赖均未交付（Q-006 仅 disposition；AI-007/SEC-003 为 `listed` 规划候选）。

---

## 1. 事件 schema v0 草案（`proposed`，default-off）

> **default-off**：默认不采集、不发送、不落盘；启用需 Owner/CCB 决定 + 隐私评审完成 + 服务端落点确定 + E0/E1 证据签收。
> `AIRR-AF-2-R2-VERSION-GATE-2026-12-11.md:600` 先例：“默认 off 零新增日志”。

### 1.1 字段白名单（v0 草案，`proposed`）

| 字段 | 必填 | 类型/约束 | 说明 |
|---|---|---|---|
| `eventName` | 是 | 枚举（allowlist） | 仅允许登记事件名；禁止自由文本；事件名 append-only、退役不复用 |
| `schemaVersion` | 是 | 语义化版本字符串 | 与事件 schema 绑定；规则见 §1.3 |
| `appVersion` | 是 | 构建版本字符串 | 前端/BFF/服务各自版本；不写内部私有路径 |
| `commit` | 是 | 构建 commit（40 位） | 与被测构建绑定 |
| `timestamp` | 是 | ISO 8601（UTC） | 精度/时区处理由隐私评审确认（`TBD`） |
| `sessionId` | 是 | 随机假名标识 | 每次会话随机生成、轮换；**不得**由用户身份/邮箱/账号派生；不跨会话关联 |
| `routeId` / `uiSurface` | 否 | 枚举 | 仅登记页面/界面类别；不得含模型名/文档名/用户输入 |
| `featureType` | 否 | 枚举 | 仅域枚举（如特征类型名）；不含 params/几何 |
| `outcome` | 否 | 枚举（如 `ok`/`error`/`blocked`） | 业务结果分类 |
| `errorCode` | 否 | 错误码 allowlist | 只允许登记错误码；**禁止原始错误文本/堆栈** |
| `docIdHash` | 否 | 带盐/带密钥哈希（HMAC） | 仅在隐私评审确认“必要”时使用；禁止原始 docId；盐轮换策略 `TBD` |
| `tenantIdHash` | 否 | 带盐/带密钥哈希 | 同上；默认不采集 |
| `samplingKeyVersion` / `sampleRate` | 条件 | 采样元数据 | 仅采样时使用；`sampleRate` 具体值 `TBD` |
| `durationBucket` | 否 | 粗粒度桶（桶边界 `TBD`） | 仅当隐私评审与看板需要；不采集精确时间戳序列 |

> 字段名/枚举值为 `proposed` 草案；落地需评审与 schema 单测（§6）。

### 1.2 禁止字段/内容清单（硬拒绝，fail-closed）

以下任何一项**不得**出现在事件中（字段名命中或值命中均拒绝/丢弃并记本地错误，不上报原值）：

- 身份与 PII：email、姓名/displayName、头像、账号名、电话号码、原始 userId/tenantId、IP 地址、设备指纹。
- 模型与业务内容：模型内容、参数 `params`、几何/拓扑/网格数据、特征表达式、变量值、草图/特征树内容、文件/文档名、评论/聊天文本、Onshape/外部内容。
- AI 内容：prompt、补全文本、对话历史、工具参数与输出、trace 原文。
- 凭据与网络：token、密钥、API key、Authorization/Cookie、SAS 签名、URL 查询串、内部主机名/私有路径、宿主绝对路径。
- 自由文本与诊断原文：原始错误消息/堆栈、console 日志原文、DOM 文本、剪贴板、截图/视频（遥测事件不含媒体）。
- 任何白名单之外的未知字段（默认拒绝，不是“忽略后继续发送”）。

### 1.3 校验与版本规则

1. **单一 schema 源**：schema/校验器/字段白名单/禁止清单同一来源生成或交叉校验；禁止第二套并行 schema 或双读/双写。
2. **fail-closed 校验**：缺必填、类型不符、事件名不在 allowlist、未知字段、命中禁止字段 → 丢弃该事件并记录本地计数（不记录原值），不得宽松透传。
3. **版本规则**：
   - `schemaVersion` 采用语义化版本；
   - 同一主版本内仅允许**additive 可选字段**，且须重新确认不引入新类别 PII；
   - 删除字段、改变字段语义、新增标识符类别（如新的哈希对象）→ 新主版本 + 新的隐私评审；
   - 事件名只增不改语义、不复用；退役事件名保留 tombstone；
   - 版本与消费端/看板必须对账，不兼容版本 fail-closed 不聚合。
4. **审计与可追溯**：schema 版本、隐私评审版本、采样策略版本、看板定义版本互相引用；变更记录 append-only。

---

## 2. 隐私评审清单（未执行）

> **状态：未执行 / `not-evidenced`**。本表是待评清单，**不写“评审通过”**，不代签 Owner/隐私/Legal 角色。

| # | 评审项 | 待回答的问题 | 负责角色（建议） | 状态 |
|---|---|---|---|---|
| P-01 | 目的与必要性 | 每个事件/字段对应什么产品目的？是否可用聚合/日志替代？ | 产品 owner + Q1 | `not-evidenced` |
| P-02 | 数据最小化 | 是否只保留白名单字段？`docIdHash` 等是否确有必要？ | Q1 + 安全/隐私 owner | `not-evidenced` |
| P-03 | 合法性与告知 | 隐私政策/用户告知/同意或 opt-out 的法律依据（按目标市场，`TBD`） | Legal/隐私 owner | `not-evidenced` |
| P-04 | 分类与分级 | 事件字段按 `09:238-243` 数据分级归为“运营数据/日志”？无客户 IP 混入 | 安全/隐私 owner | `not-evidenced` |
| P-05 | 保留期 | 原始事件/聚合数据的保留期与删除机制（数值 `TBD`） | 安全/隐私 owner + Q1 | `not-evidenced` |
| P-06 | 删除/DSR | 账号/租户删除时如何删除关联假名数据；不可逆聚合口径 | 安全/隐私 owner | `not-evidenced` |
| P-07 | 访问控制 | 谁可访问原始/聚合数据；最小权限与审计 | 安全 owner | `not-evidenced` |
| P-08 | 公开/私有边界 | 公共仓只写类别/schema；原始事件与看板数据留受控区（`EVIDENCE-RECORD-TEMPLATE:225-237`） | Q1 + A0 | `not-evidenced` |
| P-09 | 传输与静态保护 | 传输 TLS、静态加密、密钥管理（引用 09 安全基线；现状未实现） | 安全 owner | `not-evidenced` |
| P-10 | 跨境/子处理方 | 数据驻留/区域/第三方分析服务（若有） | Legal/隐私 owner | `not-evidenced` |
| P-11 | 再识别风险 | 哈希盐/轮换/小样本聚合（配合 §5 最小单元格） | 安全/隐私 owner + Q1 | `not-evidenced` |
| P-12 | 日志脱敏前提 | R-SEC-004-02 产品日志脱敏未实现（`A0-SEC-004...:184`）；遥测不得依赖未脱敏日志 | SP3/SP5/SP8 日志 owner | `not-evidenced` |
| P-13 | 评审结论与签收 | 书面评审记录、approver 角色、范围、版本；不得由 Q1 代签 | Owner/隐私/Legal | `not-evidenced` |

---

## 3. opt-out 设计（`proposed`，未实现/未验证）

| 项 | 设计（`proposed`） | 状态 |
|---|---|---|
| 默认姿态 | 采集 **default-off**；功能未启用前零采集、零发送、零新增日志 | 未实现 |
| 客户端开关 | 设置页提供明确开关；本地持久化；默认关闭；关闭后不构造/不入队/不发送事件 | 未实现 |
| 发送前检查 | 任何网络调用前检查 opt-out；被 opt-out 时立即丢弃本地待发队列 | 未实现 |
| 服务端遵守 | 服务端以假名键记录 do-not-collect 状态；收到已 opt-out 事件时丢弃且不落库；不得服务端重新开启 | 未实现；服务端后端待定（registry `:8173`） |
| 离线/失败 fail-closed | 上传失败不阻塞产品功能；不无限重试；不保留敏感原值；失败即丢弃（本地有界队列上限 `TBD`）；opt-out 时清空队列 | 未实现 |
| 抽样与 opt-out 顺序 | 先检查 opt-out，再抽样/发送；opt-out 不受采样影响 | 未实现 |
| 负例验证（计划） | 单测/E1：opt-out 时零事件生成；中途 opt-out 清队列；上传失败无阻塞/无敏感残留；服务端丢弃负例；默认 off 负例 | 未执行 |
| 抽样率 | `TBD`（见 §4） | 未定 |

---

## 4. 采样规格（`proposed`，具体值 `TBD`）

1. **两层策略**：事件级采样（发送前）+ 必要时服务端采样；任一层 opt-out 优先于采样。
2. **确定性键**：基于 `sessionId + eventName + schemaVersion`（加每日/版本盐，`TBD`）的哈希做确定性抽样，避免每事件随机抖动导致会话内不一致；不得基于用户属性/租户/模型内容采样。
3. **记录分母**：事件必须携带 `sampleRate` 与 `samplingKeyVersion`，聚合时按权重还原/记录分母；看板必须显示采样口径，不得把样本量当全量。
4. **采样率取值**：`TBD`（由 Owner/隐私/架构在评审后定，本文不写数值）。
5. **失败/错误事件**：是否全采由隐私与产品评审另定（本稿不设例外，`TBD`）。

---

## 5. 看板规格（`proposed`，未上线）

| 项 | 规格（`proposed`） |
|---|---|
| 数据范围 | 仅聚合指标（按 `eventName`/`schemaVersion`/`appVersion`/`outcome` 等枚举分组）；不展示原始事件 |
| 最小单元格 | 小样本单元格抑制（最小单元格阈值 `TBD`，不写数值）；禁止单用户下钻/可识别组合 |
| 访问控制 | 按角色授权；受限域名/受控区访问；访问留审计 |
| 数据源 | 聚合遥测存储（尚未存在）；口径来自 §1 schema 与 §4 采样元数据；不得事后手填数字 |
| 刷新 | 批次刷新/按需刷新（刷新频率 `TBD`）；**无实时数据**、无实时流式展示 |
| 公私边界 | 公共仓只写规格；看板原始数据/截图在受控区（`EVIDENCE-RECORD-TEMPLATE:225-237`） |
| 诚实性 | 未采集/采样覆盖不足/版本不兼容显式标注 `not-collected`/`not-evidenced`；不显示“达标”或性能结论 |
| 上线状态 | 未构建、未上线、未验证 |

---

## 6. E0/E1 验证计划（未执行）

| 层 | 计划测试/断言 | 状态 |
|---|---|---|
| E0 | schema 校验正例/负例；事件名 allowlist；未知字段拒绝；命中禁止字段拒绝（email/姓名/模型内容/params/prompt/路径/token/原始错误）；版本规则（additive vs 主版本）；`sessionId` 假名化与轮换；哈希 `docIdHash` 不可逆负例 | **未执行** |
| E0 | opt-out 门控单测（默认 off、opt-out、中途 opt-out、上传失败不阻塞、无敏感残留）；采样确定性/分母记录单测 | **未执行** |
| E1 | 客户端 emitter ↔ collector 契约测试（组件边界/独立测试桩，不冒充 E2/E3）；错误码/脱敏往返；redTestIds 登记 | **未执行**（无服务端实现） |
| 负例 | 白名单外字段、禁止内容、opt-out 绕过、服务端忽略 opt-out、采样导致超采；全部应红/拒绝 | **未执行** |

---

## 7. blocked 与重开条件

**当前状态**：`listed`（registry `:8170`）；无线程/实现。阻塞原因：
- Q-006 仅 `disposition`（证据台账未建立：`:7042`、`:7045`）；
- AI-007 `listed`（未运行、不填数：`:7810`、`:7813`）；
- SEC-003 `listed`（MS 通用落点待定：`:7906`、`:7909`）；
- SEC-004 产品日志脱敏 gap R-SEC-004-02（`docs/operations/A0-SEC-004-SECRET-AND-CONFIG-HYGIENE-2026-12-14.md:184`）；
- X-009 `listed-blocked`（独立 runner/真栈未排期：`:6874`、`:6877`）；
- 服务端后端落点待 Owner 决定（registry `:8173`）；隐私评审未执行；无 opt-out 实现/验证。

**重开条件（全部满足才可推进实现/验证）**：
1. Q-006 证据台账/公共私有边界规则落地（不只是一句 disposition）。
2. SEC-003 落点与脱敏 schema 确定；SEC-004 产品日志脱敏 gap 有 owner 关闭计划或已实现。
3. AI-007 事件需求（无 PII）确认并与遥测 schema 对齐。
4. Owner 决定服务端后端落点与是否启用（default-off → 启用的治理决定）。
5. 隐私评审清单（§2）完成并留书面记录（非 Q1 代签）。
6. 事件 schema/校验器/opt-out/采样实现并有 E0/E1 证据、Q1 签收。
7. 独立 runner/真栈资源排期（X-009）。

---

## 8. 不宣称

- 不宣称 opt-out 已生效/已实现/已验证；不宣称隐私评审已通过或已进行。
- 不宣称“无 PII/无模型内容”已验证（仅规则草案）。
- 不宣称采样已运行/采样率已定；不宣称看板已构建/上线/有数据。
- 不宣称服务端后端落点已定、遥测已实现、任何遥测数值或指标。
- 不宣称任何 Gate/Stage/Release 变化、能力 `supported`/`full` 或 Owner/CCB/Legal 签字。
- 不改产品代码/配置；不写私有路径/密钥；不引用本机未跟踪输出。

---

## 9. 关联任务与验收对照（QN-004）

| 验收点（`phase1-task-registry.json:8168`） | 本文对应 | 结论 |
|---|---|---|
| 事件 schema | §1 字段白名单/禁止清单/版本规则（`proposed`） | 草案已定义；**未实现、未验证** |
| 隐私评审 | §2 清单（13 项） | 清单已定；**未执行（not-evidenced）** |
| opt-out 生效 | §3 设计（default-off、服务端遵守、fail-closed、负例计划） | 设计草案；**未实现、未生效、未验证** |
| 无 PII/模型内容 | §1.2 禁止清单 + §1.3 fail-closed 校验 | 规则草案；**未验证** |
| 采样 | §4 规格（`TBD`） | 规格草案；采样率 `TBD`；**未运行** |
| 看板规格 | §5 规格（聚合/最小单元格/访问控制/无实时） | 规格草案；**未上线** |
| 依赖/blocked（`phase1-task-registry.json:8167`、`:8173`） | §0、§7 | 依赖未满足；服务端后端待定；保持 `listed` 规划候选 |
