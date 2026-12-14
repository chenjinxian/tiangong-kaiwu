# 决策记录 — Hub/native/ACIS WIP 对齐（2026-12-14）

> **状态：Owner 2026-12-14 已授权 #41 WIP 对齐决策；本记录是只读清点 + 对齐决策，
> 不是实现、不是冻结、不是发布、不是证据。**
>
> - 破坏性动作（删除/重命名分支、stash、worktree；合并/rebase/cherry-pick；清理私有仓脏树；
>   设定 native canonical pin；Hub 重建/部署；V1 wire 删除；push/tag/release）**仍需 HITL
>   与对应 owner 签字**，本记录不授权执行。
> - 公共边界：只记录仓库相对路径与公开 ref；私有项目只按**类别级**描述，不写私有路径、
>   私有 SHA/源码/分支细节、native 构建证据或客户数据。
> - 快照：2026-12-14；本地 `main` = `76d4c0c195`（未 push，领先 origin）；R1-1a 实现分支
>   同时在建（本记录不触碰）。
> - Gate 不变（引用，不重算）：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
>   无 release；能力账本 full=0（见 [R0 计划](R0-ALLOWLIST-AND-R1-SLICE-PLAN-2026-12-14.md) 与
>   [架构评审登记册](ARCHITECTURE-REVIEW-REGISTER-2026-12-13.md)）。

---

## 1. 目的与边界

目标：在多仓/多工作线并行的情况下，明确哪些 WIP 是 **R1 输入**、哪些只能作为后续切片的
只读参考、哪些必须原样保留或隔离，避免把 2.0/V1 删除、native、ACIS、Hub 的未完成工作
误并入 R1-1a，或在没有配对/回滚/证据的情况下被“顺带”发布。

边界：

1. 本记录不改变任何 WIP 的代码、分支、stash、worktree 或构建产物；只给出处置决定。
2. 公共仓只记录公开 ref 与类别级私有事实；私有项目的精确位置、SHA、分支名、脏文件清单
   留在各自私有仓的 owner 记录中。
3. 任何 WIP 都不能绕过 R0/R1 allowlist、ARB/CCB、2.0 paired rename、X-41 只读兼容面或
   shared-only 合并禁令。
4. 破坏性动作必须：owner 确认 → 备份/归档 → 过期台账 → 公共泄漏扫描 → HITL。

---

## 2. 清点（2026-12-14，只读）

### 2.1 公开仓

| 产物 | 内容（公开事实） | 风险 | 处置 |
|---|---|---|---|
| `feat/shared-2.0-v1-write-removal` @ `eaa238355d` | 2 个提交：shared V1 草图写路径删除（10 文件）+ e2e 退役（209 个 web 文件，约 49.3k 删除）；领先 main 2、落后 5；**无** backend 配对、文档/生成物/冻结更新 | 直接合并会形成 shared-only V1 删除，缺配对与 2.0 重命名计划 | **Park（只读参考）**：不 merge/rebase/cherry-pick；owner+过期台账；删除须 HITL |
| `docs/s4b-s4c-s4d-s5-prep`、`docs/s4f-owner-decisions` | 文档决策包/账本；领先 1、落后 30–37 | 分叉冲突；内容为文档 | 保留评审；按普通 docs PR 落地；不是 R1 代码 |
| 公开 stash / worktree | 0 个 stash；1 个 worktree（当前检出） | 无 | 维持；不新建 stash 作为 WIP 载体 |
| 公开 tag | 最新 `backend-20261129b`；无 WIP/2.0/Hub/native/ACIS 相关 tag | 无 | 维持；不新增 WIP tag |
| 当前 R1-1a 分支与文档改动 | 活跃工作线 | 并发编辑 | **不触碰**；破坏性 git 操作禁止 |

### 2.2 私有/仓外项目（类别级）

| 类别 | 事实（类别级） | 风险 | 处置 |
|---|---|---|---|
| native 私有工作线 | 2026-12-14 只读审计（类别级）：工作线领先其远端，含少量未提交文件与一个旧诊断 stash；是当前 native 事实线 | 清理/重置会丢失未提交工作 | **保留为工作线**；不导入公共仓、不 reset/clean/rebase；canonical pin 另行分类/重建/净化 provenance/handshake。**owner 正式确认与私有记录待补，本记录不把审计冒充 owner 确认** |
| backend 私有仓的 V1-removal stash | 已被架构统一取代；测试未完成 | 低；陈旧 | Park；owner+过期台账；drop 须 HITL；不并入 R1。**其他本地 backend 功能分支/未跟踪状态不在本次清点范围，保持原样；本记录不宣称 backend 仓干净或清单完整** |
| ACIS 私有内核仓 | 存在未提交/未跟踪状态、多个 stash 与本地分支；最后活动在 12 月 | 盲目清理风险高；许可边界敏感 | **原样保留**；只有 Modeler+Polyhedra 可进入正式配对切片；其他能力 fail-closed |
| Hub 私有服务仓 | 主分支干净且 12 月功能分支已合并；一个陈旧 stash；源码与镜像/基线存在时间差 | 陈旧 stash 低风险；镜像偏差影响部署 | Hub 不是 R1 输入；source/mirror 重建与 fresh-DB 证明归 P1/P4 |
| DanQing | 未接入；主分支干净，少量未跟踪文档与旧 stash | 低 | 保持未接入；不进入 R1 |
| itwinjs-core 上游副本 | 非本仓 WIP；本仓 vendored 副本无跟踪代码改动 | 低 | 不纳入本决策；按上游同步规则处理 |

---

## 3. 对齐决策（D-WIP-1..10）

| ID | 决策 | Owner/期限 | 门/证据 |
|---|---|---|---|
| **D-WIP-1** | 公开 2.0 WIP 分支 `feat/shared-2.0-v1-write-removal` **park 为只读参考**；禁止 merge/rebase/cherry-pick；只可作为 R1-4/R4/S5 的参考输入 | SP1/SP6；过期建议 R1-4 退出或 2026-02-28 | 删除前归档 bundle/tag（另批）+ HITL；不改变 2.0 paired 计划 |
| **D-WIP-2** | 公开仓**不新建 stash 保存 WIP**；WIP 一律在分支上，带 owner/说明 | 全体 | 代码评审可见；stash 只作临时本地操作 |
| **D-WIP-3** | native 私有工作线**保留**；不导入公共仓、不 reset/clean/rebase/publish；canonical pin 只在 owner 分类、重建、净化 provenance、digest 与 handshake 对齐后另行决定 | SP2/native owner；**不设日期，native pin 门前复核** | pin 证据留在私有侧；公共仓只记录类别级 |
| **D-WIP-4** | ACIS WIP **原样保留**；禁止盲目 commit/clean；只有 Modeler+Polyhedra 可进入正式配对切片，其他 ACIS 能力（STEP/IGES/healing 等）继续 fail-closed | SP2/LGL；**不设日期，Modeler+Polyhedra 正式切片前复核** | 许可门 + 配对 + 私有 owner 分类/备份 |
| **D-WIP-5** | backend 私有仓的 V1-removal stash 已被取代，**park**；不并入 R1；drop 须 HITL | SP3/backend owner；过期建议 2026-02-28 | 过期台账；V1 wire 删除走 2.0 paired |
| **D-WIP-6** | Hub 陈旧 stash 与 source/mirror 偏差**不是 R1 输入**；Hub 重建/fresh-DB 证明归 P1/P4 | SP5/Hub owner；**不设日期，P1/P4 部署门前复核** | 部署门；不在 R1 宣称 Hub 一致 |
| **D-WIP-7** | DanQing 保持未接入；接入另立 ADR | SP6/渲染 owner；**不设日期，接入 ADR 前复核** | 渲染管线 ADR；不进入 R1 |
| **D-WIP-8** | 任何 WIP 都不得绕过 R0/R1 allowlist、ARB/CCB、2.0 paired rename、X-41 只读或 shared-only 合并禁令 | A0/架构；**每个切片门复核** | 违反即打回；Gate 不变 |
| **D-WIP-9** | 所有破坏性/合并动作必须 HITL + 备份/归档 + 过期台账 + 公共泄漏扫描；删除分支/stash/worktree 前须 owner 确认 | Owner/owner；**每次破坏性动作** | 执行日志；无静默清理 |
| **D-WIP-10** | 两个 docs-only 分支按普通 docs PR 评审落地；不作为 R1 代码，也不阻塞 R1-1a | docs owner；**随 docs PR 落地，不设日期** | 文档索引/链接检查；不与代码混并 |

**总原则**：R1-1a 只做 identity/refs 命名与模块合并；WIP 对齐是**隔离 + 保留 + 延后**，
不是把未完成工作塞进 R1，也不是现在做大规模删除。

---

## 4. 现在可做 vs 需 HITL

### 4.1 现在可做（无破坏性）

- 本只读清点与决策记录；公开 ref/worktree/stash/status 快照。
- 公共边界扫描：确认 `docs/` 未出现私有绝对路径、私有 SHA、native 构建证据。
- 将本记录登记到文档索引；在 R1-4/R4/S5 计划中引用 D-WIP-1..10。
- 保持所有 WIP 原样；不新建 stash/tag。

### 4.2 需要 HITL（本记录不授权）

- 删除/重命名/归档任何分支、stash、worktree。
- 合并/rebase/cherry-pick 任何 WIP（尤其 2.0 分支）。
- 提交/清理 native、ACIS、Hub、backend 的私有脏树或 stash。
- 设定 native canonical pin、重建 Hub、fresh-DB 部署。
- V1 wire 删除、2.0 paired 发布、push/tag/release。
- 任何公共/私有边界例外。

---

## 5. 与 R1/R4/R5 的关系

| 阶段 | 关系 |
|---|---|
| **R1-1a（当前）** | 只做 identity/refs 命名与模块合并；WIP 分支不参与、不阻塞。`feat/r1-1a-identity-refs` 为唯一活跃实现线。 |
| R1-4 / R4 | 公开 2.0 WIP 分支作为**只读参考**；R1-4 退出时由 owner 决定归档/删除（HITL）。 |
| R5 / 2.0 | 必须重新建立 paired rename、1.92 回滚对、生成物/冻结、artifact-mode 证据；**不得**直接用现有 WIP 分支充当发布。 |
| native | 工作线保留；canonical pin 是独立门，先分类/重建/净化 provenance，再谈 pin；公共仓不写 native 证据。 |
| ACIS | 只有 Modeler+Polyhedra 正式切片可接入；其余 fail-closed。 |
| Hub | 镜像重建/fresh-DB 是 P1/P4 部署门，不是 R1 内容。 |

---

## 6. 证据与记录

- **公开**：`git for-each-ref`、`git worktree list`、`git stash list`、`git status --short`、
  分支 SHA/领先落后计数；本记录引用的公开 branch `eaa238355d`。
- **私有**：各 owner 的类别级确认与私有侧记录；不进入公共仓。公共仓只保留“类别 + 结论 + 日期”。
- **过期台账**：D-WIP-1（R1-4 退出或 2026-02-28）、D-WIP-5（2026-02-28）；到期由 owner
  决定续期/归档/删除（HITL）。
- **复核触发**：D-WIP-2/3/4/6/7/8/9/10 不设固定日期，分别以分支管理、native pin 门、
  Modeler+Polyhedra 正式切片、P1/P4 部署门、接入 ADR、每个切片门、每次破坏性动作、
  docs PR 为复核触发。
- **私有事实来源**：native/ACIS/Hub/backend 的类别级事实来自 2026-12-14 只读审计；
  owner 正式确认与私有记录待补，未取得前不得据此做破坏性动作。
- **泄漏扫描**：任何归档/删除/文档落地前，检查公开仓不含私有绝对路径、私有 SHA、native
  构建证据、密钥、客户数据。

---

## 7. 不宣称

- 不宣称任何 WIP 已清理、已合并、已发布、已冻结或已对齐到 2.0。
- 不宣称 native canonical pin、ACIS 许可、Hub 镜像一致性或 1.92 回滚对已成立。
- 不宣称本记录是 CCB/ARB/QA/Legal 签字；破坏性执行仍需 HITL。
- 不包含私有源码、私有路径、私有 SHA/分支细节、密钥、native 构建证据或客户数据。

---

## 8. 授权

**Owner 2026-12-14**：授权 #41 WIP 对齐决策（隔离/保留/延后原则与 D-WIP-1..10）。
**执行边界**：本记录仅授权决策与只读清点；§4.2 的破坏性/合并/发布动作仍需逐项 HITL。
