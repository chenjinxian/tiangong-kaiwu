# 剩余工作统一计划（2026-12-13）

> **状态：Proposed（安排草案；Owner 已授权起草；1.94 统一+清理获范围授权；逐项门禁；本轮不推送/不发布）。**
> **2026-12-13 第四轮 Owner 指令后：架构/功能/命名按 [ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13](ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13.md) 与 [FEATURE-AUDIT-AND-TEAM-PLAN-2026-12-13](FEATURE-AUDIT-AND-TEAM-PLAN-2026-12-13.md) 的 R0–R5 执行；本文件的版本/清理/发布门和证据要求仍参考，S4/S5 功能顺序不再是最高优先。**
> 本文件只做剩余工作的统一编排：**不是批准、不是排期承诺、不是实现授权、不是接口/schema 冻结、不是 E2/E3/QA 证据、不是发布**；不改变 Gate、能力账本、接口冻结或版本/发布状态。**起草/范围授权不等于 push/release 授权，也不等于绕过门禁**——本文件未执行任何推送、删除、打 tag、生成 manifest 或部署。
>
> 审计快照：2026-12-13 对公开仓及相关私有仓/运行栈的只读核查。标 † 的私有仓/运行栈/本地产物数据为审计摘要，本文未重新测量；私有仓只以泛化口径引用，不写私有源码、绝对路径、密钥或 native 构建证据。**审计后已在本地执行私有 backend fast-forward 合并与公开 shared→editor→viewer→web 构建（未推送、未发布）；相关审计行以 P0 复测为准。**
>
> 依据：[开发规则](../DEVELOPMENT-RULES.md)、[ADR 冻结包](ADR-FREEZE-PACK-2026-12-12.md)、[AIRR-S4](AIRR-S4-V2-PARITY-PROGRAM-2026-12-12.md)、[S4/S5 门禁矩阵](../evidence/S4-S5-GATE-MATRIX-2026-12-12.md)、[S5 前置账本](../evidence/S5-PREREQ-LEDGER-2026-12-13.md)、[S5 e2e 盘点](../evidence/S5-E2E-V1-SEED-INVENTORY-2026-12-13.md)、[S5 Batch1](../evidence/S5-BATCH1-E2E-2026-12-13.md)、[S4F 原因矩阵](../evidence/S4F-REASON-MATRIX-2026-12-13.md)、[S5 runbook 草案](S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md)、[RELEASE-MANIFEST](../operations/RELEASE-MANIFEST.md)、[团队派工](PROJECT-TEAM-ASSIGNMENT-2026-12-12.md)。

## 1. 状态与授权边界

| 项 | 本文件结论 |
|---|---|
| 文档状态 | **Proposed**（安排草案） |
| 起草授权 | 有；Owner 2026-12-13 指示统一安排（对话），**仅覆盖本文件起草与评审** |
| 执行授权 | 本文件不新增 push/release 授权；Owner 2026-12-13 已授权 **1.94 版本统一与清理（含 V1 旧功能路径）**，**本轮不推送/不发布**；逐项破坏性动作仍需 HITL 与登记。既有 [`OWNER-AUTHORIZATION-2026-12-13.md`](OWNER-AUTHORIZATION-2026-12-13.md) 的条件性 S4f/S5 授权按原文与门禁执行 |
| 已发生的推送/删除/发布 | **无**（本文件未执行 git push、分支/文件/镜像删除、tag、manifest 或部署） |
| 新增批准/签字 | **新增 CCB/ARB/QA/Legal 签字或计划/接口/发布批准：无**；Owner 2026-12-13 范围授权见上表，不构成本计划或发布批准 |
| 公开仓事实基线 | 2026-12-13 只读审计；origin/main `8382d98f`，本地 main 领先 53 提交 |
| 私有仓/运行栈事实 | 2026-12-13 审计摘要（†）；未复测，不含私有源码/路径/密钥/native 细节 |

**Owner 2026-12-13 第三轮决定（本轮范围）**：

1. **版本统一目标**：以 **1.94 最新源码列车**为准（shared 1.94.0 为唯一契约）；先统一并跑通，再清理。
2. **清理边界**：包含 **V1 旧功能路径**（旧 UI/工具/FeatureOp/e2e）。V1 删除与 1.94 minor 冲突，Owner 2026-12-13 **定向确认升 2.0 breaking**（见 §7 #9）；1.92 回滚对与 11/11 门禁仍需满足，不在 1.94 标签下静默破坏现有契约。
3. **推送/发布**：本轮**不推送、不发布、不打 tag**。

**起草授权 vs 执行授权的口径**：

- 起草：可以写本文件、链接证据、提出顺序/门禁/回滚；可以提交 docs 分支供评审（按 Git 规则走 PR）。
- 执行：push/merge/delete/tag/release 等动作必须逐项取得明确授权；不得以“Owner 授权起草”推导“计划已批准”或“已开工”。
- 本文所有“已完成/通过”只指既有证据文件记录的事实；未执行一律写“未执行”，不写 PASS。
- **范围**：本文件只覆盖当前 Gate 切片（S4/S5、版本/推送配对、清理、发布）；M01–M15 其余功能包不在此重排，仍以[团队派工](PROJECT-TEAM-ASSIGNMENT-2026-12-12.md)与任务字典为准。

## 2. 目标版本定义（“统一”口径）

“统一”指**同一套可复现、可回滚的组合**，不是“本机能跑”或“link: 构建成功”：

| 维度 | 统一口径 | 不算统一 |
|---|---|---|
| 契约列车 | shared 单一版本列车（当前源码 1.94.0；S5 目标为 **2.0.0**，Owner 2026-12-13 已决，见 §7 #9），producer→consumer 同批 | 公开/私有各自 link 本地源码，但无同源 commit |
| shared 源码 | 私有 backend 构建消费的 shared 源 = 公开仓 tag/sourceCommit，可复核 | 只比较 `interfaceVersion` 字符串 |
| MS 元数据 | 运行态 `/rpc/metadata` 的 `LubanFeatureRpcInterface-x.y.z` 与 manifest/契约一致 | 本地 dist 目录名、日志或口述自证 |
| native provenance | 唯一 canonical native pin + 脱敏 `provenance.public.json` + 文件 SHA-256 + 握手 `interfaceVersion/opCount` | 未 pin 的本地 overlay/addon |
| Hub 镜像 | 从 tagged source 构建的 digest-pinned image，且不早于该 source | 源码已更新而镜像仍是旧日期 |
| 发布清单 | `release-manifest.json` 含镜像 registry digest、artifact/native/evidence digest | 手写占位 digest、无 manifest |
| 验证与回滚 | `verify-stack -ContractGateMode Release` + 独立 QA + digest-pinned 上一对回滚 | 单侧回退、主栈冒烟、无回滚对 |

由此把目标拆成两个里程碑：**P1 统一候选列车**（允许仍非 release）与 **P4 统一发布**（2.0 配对，Owner 2026-12-13 已决）。P1 产物只有在 P4 门禁全部满足后才成为发布。

## 3. 现状差距表

### 3.1 仓库、版本、推送与发布

| 仓库/面 | 2026-12-13 审计状态 | 推送/发布状态 | 主要差距 |
|---|---|---|---|
| 公开仓 `tiangong-kaiwu` | 本地 main 领先 origin/main `8382d98f` **53 提交**；工作树 clean；审计时 37 条本地分支（34 已合并、2 未合并 docs 分支；不含本计划分支）；无 `release-manifest.json`；最新 tag `backend-20261129b`（2026-11-29） | 53 提交未推送；未发布 | **Feature RPC 1.94.0 尚未进入任何发布**；`LubanRpcInterface` 1.1.0 已在最近 tag 中（其 Feature RPC 为 1.85.0）；当前 1.94 配对未发布；清理登记册已于 2026-12-13 恢复 |
| 私有 backend（仓外）† | 审计后本地 main 已 fast-forward 到最新（**4 提交领先 origin/main**，**未 push**）；shared 以 `link:` 消费公开 **1.94.0**；本地候选 provenance：RPC 1.94.0、head `e940b5d`、`dirty=false`、非发布 native provenance（dev）、本地 candidate tag、**非 release** | 本地合并完成/未推送 | 需逐仓 push 授权与发布配对；candidate 不得当发布 |
| Hub 私有仓 † | main 与 origin 0/0；最后源码提交 2026-12-07 | 运行镜像构建于 **2026-11-29** | 镜像旧于源码；fresh-DB bootstrap 未证 |
| native 私有仓 † | `dev/source-build` 领先 origin **78 提交**；**6 个** modified/untracked 文件；未推送 | 无发布 pin/provenance | 需唯一 pin、脱敏 provenance、digest、握手 |
| `itwinjs-core`（公开仓内 vendored） | 公开仓内 vendored 目录**无 tracked/untracked 代码改动**；`core/*/lib/...` 有被忽略的构建/测试产物（不入库）；上游 subtree 同步状态需 P0 复测 | — | 不把 ignored 产物或仓外 checkout 当作本仓改动；P0 登记 |
| ACIS 内核私有仓 † | main 领先 origin 1 提交；**519 个** dirty/untracked 文件；未推送 | — | 需归类/备份/逐仓授权；与公开 release 隔离 |
| DanQing † | 0/0；1 个未跟踪 docs 目录；未接入 | — | 保持未接入，不作为发布依赖 |
| Docker release 栈 † | 9 个容器，产品镜像均为 `backend-20261129b`；web 镜像构建于 2026-11-29 | 非当前批次 | 不含 1.92/1.94/本批；不能作发布证据 |

### 3.2 功能、清理与产物

| 面 | 当前事实（证据口径） | 结论 |
|---|---|---|
| S4a | E1 规划器已实现（Offset/Slot/Fillet/Chamfer/剪贴板）；工具/入口保持禁用，真栈未执行；产品化需另行授权（[S4a AIRR](AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12.md)） | E1 DONE，产品化未授权 |
| S4b | 产品 E2/E3 已在 source-mode 通过；SK-C02/SK-E09 live 未执行/未采集；artifact-mode/QA/release 未执行（[门禁矩阵](../evidence/S4-S5-GATE-MATRIX-2026-12-12.md)） | 账本 `partial`；live/artifact-mode/QA/release 未执行 |
| S4c | S4c-1 `entityClass` 1.94 additive default-off 已实现；其余实体 kind/slot/offset 受 CCB/live/backend solver/output 阻塞（[决策包](S4C-DECISION-PACKET-2026-12-13.md)） | PARTIAL/BLOCKED |
| S4d | Use/Pierce/Intersection 未实现；ADR/CCB/native 未决（[ADR-S4D](ADR-S4D-EXTERNAL-REFS-2026-12-13.md)） | BLOCKED，依赖 S4c |
| S4e | 仅排期，无实现（Owner 2026-12-13 指令；[工作拆解](S4E-WORK-BREAKDOWN-2026-12-13.md)） | BLOCKED（仅门禁/许可） |
| S4f | reason matrix test-only 完成；artifact-mode failed/disabled receipt、公共结构化 reason、区域 UI 手势、release/QA 未执行（[原因矩阵](../evidence/S4F-REASON-MATRIX-2026-12-13.md)） | BLOCKED |
| S5 | pilot + Batch1 共 **6 个 spec** test-only 迁移（Batch1 5 spec/6 测试）；当前 **105 spec/190 处 `insertSketch`、3 处 `updateSketch`**、6 spec/18 处 `updateSketchConstraint` kind 写；`variables-ui` BLOCKED；2.0 配对产物、V1 wire 删除、1.92 回滚基线缺失；11 项前置 0 MET/3 PARTIAL/6 NOT MET/1 DRAFT/1 DRAFT-IN-PROGRESS（[账本](../evidence/S5-PREREQ-LEDGER-2026-12-13.md)、[盘点](../evidence/S5-E2E-V1-SEED-INVENTORY-2026-12-13.md)） | **BLOCKED** |
| M15 闭环集成 | 无 E2/E3 证据（见 [docs/README](../README.md) 当前阶段说明） | 发布前需独立真栈证据 |
| 历史清理 A 类 | A1 7 项与 A2-01 已不在当前树；A2-02（legacy registry generator）已在 2026-12-13 清理分支删除（脚本 + parity test + README）；A2-03（`params-write-declaration.ts`）已接线保留 | 基本完成（见[清理登记册](OLD-CODE-CLEANUP-REGISTER-2026-12-13.md)） |
| 历史清理 D/能力 | `docs/api-specs/luban-rpc.json` 已重生成：旧三方法与 `LubanRpcInterface-1.0.0` 路径/operationId 不再出现（OpenAPI `info.version` 仍为 1.0.0）；`capabilities.ts` 的 `sketchSlot` 已为 `gated` | 基本修正（info.version 未 bump） |
| V1 wire/UI/e2e | 按设计保留到 cutover：shared `FeatureOp` 仍声明 V1 ops；产品 web 非测试源码引号字面量为 0（S3 已 fail-closed）；e2e 仍大量使用 V1 seed；私有 backend 仍有 legacy corpus/replay 引用（†，审计摘要；公开仓不展开细节） | 保留，待 S5 |
| 本地产物 † | 审计时 `dist-backend` 约 22GB、26 个本地镜像；**清理后** `du` 约 21GiB、20 个镜像（当前候选 + S4f 证据候选保留） | 已执行部分清理，详见[清理登记册](OLD-CODE-CLEANUP-REGISTER-2026-12-13.md)；大目录退役待 evidence-retention 决策 |

> **清理可追溯性缺口**：`docs/architecture/OLD-CODE-CLEANUP-PLAN-2026-12-11.md` 曾由 `38b4317dc9` 加入，后在 `a52e7d96d5` 的 docs 重建中被删除；当前树无此文件，只能通过 `git show 38b4317dc9:docs/architecture/OLD-CODE-CLEANUP-PLAN-2026-12-11.md` 读取，`docs/HISTORY.md` 未记录该删除。**A/B/C/D/E 分类与行号不得直接沿用旧计划；当前清理登记册已于 2026-12-13 恢复（见[清理登记册](OLD-CODE-CLEANUP-REGISTER-2026-12-13.md)），后续按当前 HEAD 重扫。**

## 4. 统一工作流（阶段、顺序与依赖）

| 阶段 | 核心产出 | 进入条件 | 退出条件 |
|---|---|---|---|
| **P0 仓库卫生/可追溯** | 当前清理登记册、分支/产物/镜像/脏状态清单 | 本文件评审通过；只读盘点可用 | 清单获确认；无未登记破坏性动作 |
| **P1 版本/配对** | 统一候选列车（commit/digest/provenance 可查） | P0 清单就绪；逐仓授权 | 各仓同源可追溯；候选记录评审 |
| **P2 功能门** | S4a–d/f 关闭或明确保持 BLOCKED；S4e 仅排期；M15 E2/E3 | 逐片 AIRR/ADR/CCB/ARB/Legal | S4/M15 完成条件满足（否则继续 BLOCKED） |
| **P3 S5 完成** | e2e 批次、1.92 回滚对、2.0 wire 删除 | P1 配对 + P2 相关决策；test-only 批次可先行；V1 wire 删除需 11/11（含 #10 digest-pinned 1.92 回滚对） | 11/11 MET；全部 spec 有处置；S5 解除 BLOCKED |
| **P4 发布** | 2.0 配对 release + manifest/QA/回滚演练 | P1+P2+P3 全部门禁；CCB/ARB/QA | Release 全绿；窗口退出；记录归档 |
| **P5 发布后清理** | B 类删除、E 类重生成、分支/产物收敛 | P4 cutover 完成；ADR/CCB/HITL | 清理登记册关闭；2.0 套件绿色 |

```text
P0 卫生/可追溯
  -> P1 版本/配对（统一候选列车）
       -> P2 功能门（S4a–d/f；S4e 仅排期；M15 E2/E3）
       -> P3 S5 完成（e2e 批次、2.0 wire、1.92 回滚基线）
P1 + P2 + P3 -> P4 2.0 配对发布（Owner 2026-12-13 已决）
P4 -> P5 发布后清理
```

- P0 的**只读盘点可立即开始**；任何删除/push/清理必须在授权与 HITL 之后。
- P2 与 P3 的 test-only e2e 批次可在文件不相交时并行；但 **V1 wire 删除必须等 P1 配对、P2 的 S4c/S4d 决策与 1.92 回滚对**。
- **1.92 digest-pinned 回滚对必须先建立**，才能执行 V1 wire 删除、2.0 cutover 或发布；**test-only e2e 迁移/退役属准备阶段，可在基线前进行**，但不得据此宣称 S5 完成。候选 artifact 不能替代回滚对。
- P4 不接受“先发再说”：11 项前置未全部 MET、CCB/ARB/QA 未签、无回滚对，一律停止。
- P5 只在 P4 cutover 后启动；B 类删除逐项 ADR/CCB，不夹带功能或契约变更。

## 5. 阶段明细

### 5.1 P0 仓库卫生与可追溯

| 项 | 内容 |
|---|---|
| 目标 | 让分支、产物、镜像、脏状态与清理分类全部可归因、可回滚；恢复被删除的清理登记册 |
| 输入 | 本文件 §3；git 历史清理计划（`38b4317dc9`）；[docs/README](../README.md)；[docs/HISTORY](../HISTORY.md)；各仓只读盘点 |
| 动作 | ① 以独立 docs PR 重建“当前清理登记册”（A2-02/A2-03 前置、D/E 类边界、B/C 类禁止清单）；② 分支处置：34 条已合并分支已删除（见登记册），2 条未合并 docs 分支保留评审；③ 产物/镜像/备份盘点：约 22GB `dist-backend`、26 个本地镜像（含 stale local/bench tag）、仓库外 12MB 备份；**Owner 2026-12-13 授权下已执行删除项见[清理登记册](OLD-CODE-CLEANUP-REGISTER-2026-12-13.md)**，未执行项保留；④ 脏状态归类（†）：native 6 个文件、ACIS 内核 519 个、DanQing 1 个 docs 目录；公开仓 vendored `itwinjs-core` 无 tracked/untracked 代码改动，仅有 ignored 构建产物；⑤ 任何破坏性动作 HITL |
| Owner 角色 | A0/SP1 治理；Release Owner；SP2/N1、SP5/H1、SP6/C2–C4 各仓 owner |
| 门禁 | 删除前仓库外备份 + HITL；push 需逐仓书面授权；不删 shared/legacy 读适配器；不伪造登记 |
| 证据等级 | E1（只读命令/清单，不含私有源码） |
| 回滚 | 已执行删除见[清理登记册](OLD-CODE-CLEANUP-REGISTER-2026-12-13.md)；未执行项不删除；回滚用仓库外备份/重新构建 + revert 对应 PR |
| 退出标准 | 当前清理登记册合并；分支/产物/镜像处置清单获 Owner 确认；所有脏状态有 owner 与去向；无未登记的破坏性动作 |

### 5.2 P1 版本与配对（统一候选列车）

| 项 | 内容 |
|---|---|
| 目标 | 形成一套可追溯的统一候选列车（允许仍非 release） |
| 输入 | 公开仓 53 个未推送提交；私有 backend 本地 main 已 ff 到最新（4 提交领先 origin，未 push；†）；shared 1.94.0；native 78 提交/6 文件（†）；Hub 源 2026-12-07 vs 镜像 2026-11-29（†）；本地候选 provenance（†） |
| 动作 | ① 公开仓 53 提交/37 分支分批评审（书面授权后才 push；不 force-push）；② 私有 backend 本地 main 已 ff（4 提交领先）；仅剩逐仓 push 授权；③ 按公开 shared 1.94.0 源重建配对产物，记录 `/rpc/metadata`、`dirty=false`、head；④ native 选唯一 pin、清点 6 个改动、生成脱敏 `provenance.public.json` + digest + 握手；⑤ Hub 按 tagged source 重建并验证 fresh DB；⑥ 输出统一候选记录（commit/digest/provenance，标注非 release） |
| Owner 角色 | SP1/C1 + SP3/B1 + SP2/N1 + SP5/H1 + Release Owner |
| 门禁 | producer→consumer；shared 源同源；`dirty=false`；公私边界；只保留一个 canonical native；逐仓 push 授权 |
| 证据等级 | E1/E2（metadata、provenance、fresh-DB、隔离冒烟）；非发布证据 |
| 回滚 | 保留原 tag/分支/产物；不 force-push；回滚=重新部署已保留的上一配对（待 1.92 基线） |
| 退出标准 | 各仓 commit/digest/provenance 可查；候选记录经评审；1.92 回滚基线方案获批准（未执行不得宣称存在） |

### 5.3 P2 功能门

| 项 | 内容 |
|---|---|
| 目标 | 按证据关闭 S4/M15 功能门，不把候选/source-mode 当完成 |
| 输入 | [S4/S5 矩阵](../evidence/S4-S5-GATE-MATRIX-2026-12-12.md)；[S4A AIRR](AIRR-FT08-S4A-WEB-SKETCH-PLANNERS-2026-12-12.md)；[S4B AIRR](AIRR-FT08-S4B-MIDLINE-TRANSFORM-2026-12-13.md)；[S4C 决策包](S4C-DECISION-PACKET-2026-12-13.md)；[ADR-S4D](ADR-S4D-EXTERNAL-REFS-2026-12-13.md)；[S4E 拆解](S4E-WORK-BREAKDOWN-2026-12-13.md)；[S4F 决策包](S4F-DECISION-PACKET-2026-12-12.md) |
| 动作 | ① S4a 产品化（Offset/Slot/Fillet/Chamfer/剪贴板）待 Owner 明确授权；当前保持禁用；② S4b 采集 SK-C02/SK-E09 live + 独立评审；③ S4c 其余 kind/slot/offset 逐项走 CCB/live/backend solver/output；④ S4d Use/Pierce/Intersection 走 ADR/CCB/native（依赖 S4c）；⑤ S4f 补 artifact-mode failed/disabled receipt、公共结构化 reason、区域 UI 手势、QA；⑥ S4e 仅维护排期与许可门，**不实现**；⑦ M15 闭环集成补独立 E2/E3 |
| Owner 角色 | SP6/C3 + SP3/B3 + SP2/N1–N4 + SP1/C1 + SP7/Q1 + SP8/LGL |
| 门禁 | 逐片 AIRR/ADR；CCB/ARB/Legal；E2/E3 由独立 runner；未执行写“未执行”；能力账本只按证据升级 |
| 证据等级 | E2/E3（独立签收）；E1 只作前置 |
| 回滚 | gate off + web fail-closed；v2 数据只读；不做迁移/回填 |
| 退出标准 | S4/M15 完成条件满足（S4a–d 产品 + S4f 在 1.9x+ 或 2.0 候选配对上的全 gates + 独立 E2/E3 + M15 E2/E3；2.0 release gates 在 P4 最终执行）；否则保持 BLOCKED |

### 5.4 P3 S5 完成

| 项 | 内容 |
|---|---|
| 目标 | 把 S5 从 BLOCKED 推进到可发布：e2e 迁移、1.92 回滚基线、2.0 wire 退役 |
| 输入 | [S5 前置账本](../evidence/S5-PREREQ-LEDGER-2026-12-13.md)（0 MET/3 PARTIAL/6 NOT MET/1 DRAFT/1 DRAFT-IN-PROGRESS）；[e2e 盘点](../evidence/S5-E2E-V1-SEED-INVENTORY-2026-12-13.md)（原始处置 63 M/23 R/25 L，Batch1 前 111 基线；当前 105 spec/190 调用）；[Batch1](../evidence/S5-BATCH1-E2E-2026-12-13.md)；[ADR-S5](ADR-S5-V1-WIRE-RETIREMENT-2026-12-12.md)；[runbook 草案](S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md) |
| 动作 | ① test-only e2e Batch 2..N 按处置逐 spec 迁移/退役/legacy 作业（可在基线前进行）；`variables-ui` 待 v2 变量-尺寸表达式；`cplane-point` 待 S3/S4f v2 feature consume/gates；`intro-to-cad`/`sketch-use` 待 S4d/regions；6 spec/18 处 `updateSketchConstraint` 单独处置；② test-owner 逐 spec 登记处置；③ 建立 digest-pinned 1.92 回滚对（tagged/published + manifest + 窗口内重部署演练）；④ 在 2.0 分支删除 V1 handler/wire 与 Web V1 草图入口，shared→viewer/web 同步（P5 再删其余 B 类 UI/工具/RPC 面） |
| Owner 角色 | SP7/Q1 + SP6/C2–C4 + SP1/C1 + SP3/B3 + Release Owner |
| 门禁 | V1 wire 删除需 11/11 MET（含 #10 digest-pinned 1.92 回滚对）；test-only 批次可先行；不 shared-only 删除；不 skip/不 `grepInvert` 伪装；R 需 QA 确认替代覆盖；L 必须在 1.92 真实运行；X-41 只读 |
| 证据等级 | test-only E2 → 隔离栈 E2/E3 → 独立 QA；发布级证据在 P4 |
| 回滚 | 测试改动 revert；wire 删除整对回退到 1.92 回滚对；legacy 读适配器不删 |
| 退出标准 | 11/11 MET；全部 spec 有处置；V1 负例零写通过；S5 解除 BLOCKED |

> 账本漂移提示：账本记录时公开源码为 1.92.0，**当前树已为 1.94.0**；下次复核必须更新账本口径，不能沿用旧行号或旧版本号。

### 5.5 P4 2.0 配对发布

| 项 | 内容 |
|---|---|
| 目标 | 发布 2.0 配对（Owner 2026-12-13 已决），形成可复现、可回滚的 release |
| 输入 | P1 候选列车；P2 功能门；P3 11/11；[runbook 草案](S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md)；[RELEASE-MANIFEST](../operations/RELEASE-MANIFEST.md) 工具链 |
| 动作 | ① 2.0 backend/web 产物与 registry digest；② manifest `contractVersion=2.0.0`+ native/artifact/evidence digest；③ SBOM/签名/attestation/provenance；④ 隔离 compose + fresh DB + artifact-mode；⑤ `verify-stack Release` + 独立 QA；⑥ CCB/ARB/Legal/Release Owner 签字；⑦ digest-pinned 回滚演练 |
| Owner 角色 | Release Owner（执行）；SP1/SP3/SP6/SP2/SP5/SP7/SP8 按角色 |
| 门禁 | 前置全 MET；CCB Approved + ARB + Legal/Release Owner 签字；QA 独立；工作树 clean；digest-pinned 回滚演练完成；不伪造 digest/SBOM/签名；option B 另立 appendix/runbook |
| 证据等级 | 发布级 E2/E3 + manifest/hygiene/release-gate + QA 签收 |
| 回滚 | 整对回滚到已发布 digest-pinned 1.92（或 CCB 登记的替代基线，见 §7 #5）；演练先行；不得单侧回退 |
| 退出标准 | manifest 全绿、`verify-stack Release` 全绿、QA 签收、窗口退出、发布记录归档 |

### 5.6 P5 发布后清理

| 项 | 内容 |
|---|---|
| 目标 | cutover 后收敛旧代码、生成物与分支/产物 |
| 输入 | P4 发布记录；当前清理登记册；B/C/D/E 分类；执行前重新扫描当前 HEAD |
| 动作 | ① 删除 P3 未覆盖的 B 类 v1 UI/tools/RPC 与剩余入口（P3 已删 wire + Web V1 草图入口）逐项 ADR/CCB 后执行；② E 类 OpenAPI/freeze/bundle 重新生成并接 drift gate；③ 分支/产物/镜像清理；④ 保留 legacy 读适配器、fixture、稳定码与回滚面 |
| Owner 角色 | A0/SP1 + SP6 + Release Owner + Q1；跨仓导出删除需 SP3 确认 |
| 门禁 | cutover 证据 + CCB/ADR + HITL；不删兼容/身份/错误码/fixture；shared 导出删除须跨仓审计 |
| 证据等级 | E1 + post-cleanup build/e2e smoke |
| 回滚 | revert PR + 仓库外备份 |
| 退出标准 | 清理登记册关闭；无 stale 生成物/未登记分支；2.0 套件绿色 |

## 6. 明确“不做”

1. 不实现 S4e（Owner 仅排期）；不接假入口。
2. 不以 `skip`、`grepInvert`、单次绿色、jsdom/单测替代真栈或独立 QA。
3. 不做 shared-only V1 wire 删除；不在 1.9x minor 内删除；不使用 `-AllowContractSkew`。
4. 不 force-push、不改写共享历史、不删他人分支；不无授权 push 私有仓。
5. 不伪造 QA/SBOM/签名/attestation/digest/manifest/tag；不复制历史 tag 充当新发布。
6. 公开仓不写私有源码、绝对路径、密钥、native 构建证据或内部证据。
7. 无 HITL 不做删除/覆盖/迁移/回填；不删除 legacy 读适配器（X-41）与旧文档只读能力。
8. 不把候选 artifact、source-mode、1.94 本地候选当作 release；不宣称 2.0 产物/tag/digest 存在。
9. 不在 1.92 digest-pinned 回滚对不存在时执行 V1 wire 删除、2.0 cutover 或发布；test-only 迁移不在此限。不把 option B 套用 option A runbook。
10. 不把本文件当批准/排期/实现授权；不代替 CCB/ARB/QA/Legal/Release 签字。
11. 不在 1.94 标签下静默删除 V1 wire；该动作按 2.0 breaking 记录（Owner 2026-12-13 已决）单独确认。

## 7. 风险与未决项

| # | 未决项 | 2026-12-13 现状 | 影响 | 需要的决定/角色 |
|---:|---|---|---|---|
| 1 | 2.0 major（Owner 已决） | Owner 2026-12-13 定向确认 2.0 breaking；runbook 采用 option A；CCB/ARB 未签 | S5/P4 路线与兼容策略 | CCB/ARB 批准 2.0 major；SP1/Release Owner 执行 |
| 2 | relations profile | Owner 已选纳入产品 profile，但未冻结；CCB/ARB 未签 | S4f 输出/消费语义 | CCB/ARB；SP1/SP3/SP6 |
| 3 | native provenance | 无发布级 pin；本地为非发布 native provenance（dev）（†）；X-07 残余；native 有 6 个未推送改动（†） | P1/P4 发布卫生与可信度 | SP2/N1 + SP8/LGL + Release Owner |
| 4 | Hub fresh DB | workaround 镜像不在公开 registry；fresh-DB 未证 | P1/P4 隔离栈与发布 | SP5/H1 + Q1 |
| 5 | 1.92 回滚基线 | 未发布；当前源码 1.94.0；候选 artifact 不可替代 | S5 入口与 P4 回滚 | Release Owner + SP3：回勾 1.92 发布，或经 CCB 登记替代基线 |
| 6 | 发布凭据/签名/SBOM | registry digest、签名身份、SBOM/attestation 生成不在公开 CI 能力内 | P4 发布门 | Release Owner + SP8/LGL + 发布环境 |
| 7 | 清理可追溯性/账本漂移 | 旧清理计划仅在 git 历史；S5 账本仍写 1.92.0 而当前源码 1.94.0 | 分类失真、门禁判断错误 | P0 恢复登记册；SP7/Q1 下次复核更新账本 |
| 8 | S4a/M15 未决 | S4a 产品化未获授权；M15 无 E2/E3 | P2 完成面与发布证据 | Owner 决定 S4a；SP7/Q1 补 M15 证据 |
| 9 | V1 删除版本口径 | **已决：升 2.0 breaking**（Owner 2026-12-13）；剩余 1.92 回滚对、11/11、CCB/ARB 未完成 | wire 删除的兼容性与回滚 | CCB/ARB 记录 + 1.92 基线；不得静默破坏 |

补充风险：cold briefcase 首次约 174s、Hub 曾出现 4×429；e2e/QA 预算需预留冷却与重试窗口（[门禁矩阵](../evidence/S4-S5-GATE-MATRIX-2026-12-12.md)）。

## 8. 追踪表（需要同步更新的文档）

| 文档 | 更新时机 | 更新内容 |
|---|---|---|
| [S4/S5 门禁矩阵](../evidence/S4-S5-GATE-MATRIX-2026-12-12.md) | 每个 S4/S5 状态变化 | 切片状态、证据链接、BLOCKED/部分完成口径 |
| [S5 前置账本](../evidence/S5-PREREQ-LEDGER-2026-12-13.md) | 每项前置状态变化 | 11 项状态、证据、#10/#11；修正 1.92→1.94 版本漂移 |
| [S5 e2e 盘点](../evidence/S5-E2E-V1-SEED-INVENTORY-2026-12-13.md) | 每个迁移批次后 | 当前树计数、M/R/L 处置、未迁移清单 |
| [S5 Batch1](../evidence/S5-BATCH1-E2E-2026-12-13.md) 及各批证据 | 新批次完成后 | 新证据文件追加；不改写旧记录 |
| [S4F 原因矩阵](../evidence/S4F-REASON-MATRIX-2026-12-13.md) | 新原因/receipt/QA 后 | 未覆盖原因、artifact-mode、公共 reason |
| [S5 runbook 草案](S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md) | CCB/产物决定后 | 入口门、tag/digest、回滚演练；不得预填 |
| [RELEASE-MANIFEST](../operations/RELEASE-MANIFEST.md) | 工具/策略变化 | manifest 字段、evidence 策略；不写假产物 |
| [ADR-S5](ADR-S5-V1-WIRE-RETIREMENT-2026-12-12.md) | CCB/ARB 评审后 | 2.0 major 批准状态 |
| [AIRR-S4](AIRR-S4-V2-PARITY-PROGRAM-2026-12-12.md) | 切片完成/重排后 | 完成条件、blocker、证据 |
| [团队派工](PROJECT-TEAM-ASSIGNMENT-2026-12-12.md) | 角色/包归属变化 | 只改派工，不改变 Gate |
| [Owner 授权记录](OWNER-AUTHORIZATION-2026-12-13.md) | 新授权/边界变化 | 记录第三轮 1.94 统一+清理范围；不替代 CCB/ARB/QA/Legal |
| [接口冻结矩阵](INTERFACE-FREEZE-MATRIX.md)、[例外登记](EXCEPTIONS.md) | 冻结/例外变化 | 版本、owner、X-40/X-41 状态 |
| [能力账本](../parity/CAPABILITY-LEDGER.md)、[已知问题](../evidence/KNOWN-ISSUES-2026-12-13.md) | 证据/缺陷变化 | 只按证据升级；KI-2026-12-13-01 仍 OPEN |
| [docs/README](../README.md)、[HISTORY](../HISTORY.md) | 本文件合并/清理登记册恢复 | 索引新增；记录旧清理计划删除的可追溯性缺口 |

## 9. 不宣称

- 不宣称本计划已批准、已排期或已完成；只宣称按 Owner 2026-12-13 指示起草，且 Owner 已授权 1.94 版本统一与清理（含 V1 旧路径）、**不授权本轮 push/发布**；既有条件性 S4f/S5 授权按原文与门禁执行。
- 不宣称任何 push、合并、删除、tag、manifest、部署或发布已经发生。
- 不宣称 1.94 候选、source-mode、test-only Batch1/pilot、S4b 产品 E2/E3 等于 release/QA/2.0。
- 不宣称 S4/S5 完成、S4e 实现、V1 wire 已删除、1.92 回滚基线存在、Hub fresh-DB 已证明、native 发布 provenance 已就绪。
- 不宣称任何能力 `supported/full`、接口/schema 冻结、Gate/Stage/Release 变化；未执行项一律“未执行”。
- 不包含私有源码、私有绝对路径、密钥、native 构建细节或客户数据；私有仓事实为 2026-12-13 审计摘要，执行前须复测。
