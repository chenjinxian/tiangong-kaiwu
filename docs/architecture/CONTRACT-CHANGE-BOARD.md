# 契约变更板（Contract Change Board）

> 状态：**Process v1（2026-11-26）；已建立入口；不是冻结记录，不是 Gate 通过记录。**
> 依据：`docs/DEVELOPMENT-RULES.md`（唯一规则权威）、
> [`TEAM-EXECUTION-PLAN-2026-11-25.md`](./TEAM-EXECUTION-PLAN-2026-11-25.md) §1/§6
> （P1 批准、P2/P3 不直接改 shared/schema、每周契约同步）、
> [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)。
> 本板只管理**跨仓/持久化契约变更的受理、评审与发布配对**；不替代 ADR、AIRR、ARB、
> Gate 签字或发布审批。**G1 仍 0/15，G2 未冻结。**
>
> 公开边界：本板只记录公开契约与脱敏结论；私有源码、密钥、native 构建证据、客户数据
> 不入公开仓。私有仓/内部实现只以“角色 + 契约面”登记，不写私有路径。

---

## 1. 目的

1. **一个入口**：任何 `shared` / schema / FeatureOp / native / 公共 REST 契约变更先登记，
   再评审，再实现，最后配对发布；禁止“先改代码再补单”。
2. **可问责**：每条变更有 owner、契约面、变更类型、版本 bump、证据、回滚、状态与
   决策日期/签字角色；没有这些不得标记 Approved。
3. **P2/P3 不直改契约**：P2/P3 可以提出需求、做私有仓/独立包原型、提供证据；`shared`/
   schema/FeatureOp/native 的落地必须由 P1 批准并执行（或由 P1 指定的实现者执行）。
4. **状态诚实**：Approved 只表示“可以开始实现”，不表示已实现、已冻结、已发布或
   Gate 已通过；Shipped 也只表示配对发布完成，不改变 Gate 结论。

---

## 2. 什么算契约变更（必须提单）

| 类别 | 示例 | 为什么必须提单 |
|---|---|---|
| `@luban-cad/shared` RPC/DTO | `LubanFeatureRpcInterface`、`LubanIpcInterface`、`LubanRpcInterface` 的方法/字段/枚举/版本常量；`FeatureOp`/`FeatureParams` 形状；`opDsl` 公共行为/白名单 | 跨仓源码 `link:` 消费；任何漂移会让 web/MS 不兼容 |
| Schema / params | `LubanCAD` schema 字段/迁移、feature params 形状、`paramsVersion`/迁移、持久化格式 | 旧库必须可读；schema/params 变更需迁移 + 旧 fixture + 回滚 |
| FeatureOp 语义 | 新 op kind、字段语义、校验/求值边界、HITL/风险语义 | 参数化建模唯一写管道；AI 与人工共用 |
| Feature Manifest | manifest 字段/版本/生成边界/握手、生成物替换手写面 | C1 契约面；影响类型/表单/DSL/AI/能力 |
| Native addon 合同 | `NativeLibrary.ts`、addon ABI、`SolidKernel.h` 暴露面、ctest/接口 hash | 私有 native 产物与公共 TS 必须同源；错误 ABI 会崩栈 |
| 公共 REST / Hub 路由 | 客户端消费的 URL/方法/请求响应 DTO/权限语义、官方 client 映射 | 外部契约；本地实现不得私改语义 |
| IPC / 版本常量 | `luban-ipc`/`ipc-app` channel 名、`LUBAN_IPC_INTERFACE_VERSION` | 双端发布门；名称冻结 |
| 发布契约字段 | release manifest 的 contractVersion/manifestHash、`contract-freeze.json` 条目 | 发布配对与可追溯性 |
| 冻结矩阵中的文件 | 任何被 `INTERFACE-FREEZE-MATRIX.md`/`contract-freeze.json` 冻结的源 | 改 hash/版本必须同 PR 更新清单 |

**判定口径**：只要变更会改变跨仓源码消费面、持久数据可读性、native ABI、公共网络
契约或已冻结 hash，就必须提单。不确定时按“需要”处理，由 P1 triage 判定。

---

## 3. 什么不算（不需要提单）

| 情形 | 说明 |
|---|---|
| 私有后端内部实现 | 不改变 wire DTO/params/schema/错误码/公共行为；纯内部模块重构。若改变持久化形状或错误语义，则算。 |
| Web UI 只读/展示层 | 使用现有 FeatureOp/DTO，不改参数/接口；例如布局、样式、文案、纯前端交互。 |
| 注释、格式、测试 | 不改变导出 token 流/hash、不改变行为；CI 仍会跑冻结门。若“测试调整”伴随行为变化，按实际行为判定。 |
| 内部配置/开关 | 默认 off 且不暴露新契约字段；若新增 shared 类型/params 字段/REST 字段，则算。 |
| 私有仓 canary/实验 | 不产生公共契约面、不进入发布产物；若原型要进入生产路径或需要 shared 字段，则必须先提单。 |
| 文档 | 纯文档、索引、状态记录；不改变契约文本。若文档定义新契约，必须同时提单/走 ADR。 |
| 纯性能优化 | 不改变 DTO/语义/持久化格式；若改变超时/错误码/重试语义，按契约面判定。 |

> **反例**：以“只是加一个可选字段”为由跳过提单，仍属契约变更；additive 也需要版本
> bump、双端发布与旧 fixture。不得用“向后兼容”口头声明代替证据。

---

## 4. 角色与决策权

| 角色 | 职责 | 不能做什么 |
|---|---|---|
| **P1 架构/平台（契约 owner / 本板主持）** | 受理、分类、排期、批准/拒绝；确认 ADR/AIRR 需求；确保配对发布与冻结矩阵更新 | 不给自己豁免；不替代 ARB/Gate/发布审批；不伪造证据 |
| **P1 deputy / architecture co-sign** | 当 P1 自身是 requester 或存在利益冲突时，由另一名 P1 architecture owner 独立批准/共同签署 | 不得与 requester 是同一人/同一角色实例 |
| **Feature/Contract owner** | FeatureOp/manifest/params/opDsl 面的技术评审与兼容语义 | 不单独批准 native/安全面 |
| **Backend/Contract owner（私有仓）** | 后端 zod/registry/迁移/evaluator 可实现性与证据 | 公共仓不出现私有源码/路径/证据 |
| **Frontend owner** | web 消费面、表单/能力/命令/AI spec、旧 UI 回退 | 不绕 FeatureOp/第二套建模 API |
| **Native owner** | addon ABI/ctest/provenance（私有证据留私有仓） | 不把 native 构建证据写入公共仓 |
| **Hub/API owner** | 公共 REST/权限语义/官方 client 对照 | 不私改官方契约 |
| **Release owner** | 版本 bump/双端同批/release manifest/发布门 | 不在契约未配对时发布 |
| **ARB / Gate owner** | ADR 签字、冻结/Gate 结论 | 本板的 Approved 不能替代 ARB |
| **P2/P3（requester）** | 提需求/问题、私有仓或独立包原型、提供测试与证据 | **不直接改 `shared`/schema/FeatureOp/native**；不自批；未授权不 commit/push/publish（团队方案口径，公共仓尤其契约代码） |

**决策原则**：

- 每条变更至少一名 P1 契约 owner 批准；**不得自批**。
- **自批禁令按 `Approver` 字段执行**：`Requester` 与 `Approver` 不得是同一人/同一
  角色实例。若 P1 架构/平台是 requester，必须由另一名 P1 architecture owner
  （P1 deputy）或 ARB/architecture owner 共同签署。`Owner` 可以是 requester，但
  `Approver` 必须独立。
- breaking 变更（无论是否冻结）必须 ADR；冻结后的变更还必须 ARB（按 G2 计划
  §1.1/§8.1 与 DEVELOPMENT-RULES）；其它 P0-04 要求 ADR 的变更同样适用。
- P2/P3 的提案由 P1 批准；P2/P3 可以参与实现评审，但不能作为最终签字人。
- 角色签字按**角色**记录（不虚构人名）；owner 指派后写入条目。

---

## 5. 变更类型与版本/发布规则

### 5.1 类型

| 类型 | 定义 | 最低要求 |
|---|---|---|
| **additive** | 新增可选字段/新方法/新枚举值/新 DTO 字段，旧代码可忽略；旧数据无需重写；未知值 fail-closed | 版本 bump（至少 minor/patch，按接口规则）；旧 fixture 双读；双端同批；冻结矩阵更新 |
| **breaking** | 删除/改名/改类型/改语义/改必填性；旧客户端或旧数据不再兼容 | ADR + 版本 major（或登记兼容窗口）+ 迁移/回滚 + 旧 fixture + ARB（冻结后）+ 公告/配对发布 |
| **behavioral** | 形状不变但语义变化（错误码、默认值、校验、权限、HITL） | 按 breaking 或 additive 评估；必须显式写兼容表；不得只改文档 |
| **docs-only** | 纯文档/索引/状态 | 不需要提单；但不得定义新契约而不走流程 |

### 5.2 版本 bump

- `@luban-cad/shared` RPC：bump `interfaceVersion`（当前 `1.86.0`）；包版本对齐机制
  尚未建立（见 [`FEATURE-MANIFEST-V0.md`](./FEATURE-MANIFEST-V0.md) §8.4）。
- `LubanIpcInterface`：bump `LUBAN_IPC_INTERFACE_VERSION`（当前 `1.1.0`）。
- Feature params：bump 对应类型的 `paramVersion`，登记 `(type, from→to)` 迁移。
- iModel schema：bump schema 版本 + 迁移 + 旧 fixture。
- Native addon：接口/ABI 变更同 PR 更新 `NativeLibrary.ts`/ctest/下游回归。
- Manifest：bump `manifestVersion`（内容）/`paramVersion`（参数）；breaking 字段变更 bump
  `manifestSchemaVersion`；`manifestHash` 由构建生成，不手填。
- 发布：release manifest 记录 `contractVersion`/`manifestHash`/包版本/commit/digest。

### 5.3 双端发布与冻结矩阵

1. **双端/多端同批**：shared → backend → web；涉及 Hub/WA/native 时同批登记；禁止
   npm registry 替换 `link:`。
2. **冻结清单**：变更必须在同 PR 更新
   [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md) 的版本/证据；
   对 `contract-freeze.json` 覆盖的接口，先 bump 版本，再
   `node scripts/check-contract-freeze.mjs --update`，并把清单变更与双端 PR 同批提交。
   **`--update` 不在 CI 运行**；CI 只做漂移检查（见 §10）。
3. **发布门**：release manifest 与 `check-release-hygiene`/`release-gate.ps1` 记录契约
   版本/hash；未配对发布不得标记 Shipped。

---

## 6. 条目模板（复制使用）

```markdown
### CCB-YYYYMMDD-NNN — <一句话标题>

- **Status**: Proposed | Approved | Rejected | Implemented | Shipped | Withdrawn
- **Requester**: <角色/团队；P2/P3 提案必须标注>
- **Owner**: <对实现与证据负责的角色；可以是 requester；自批禁令由 Approver 字段执行>
- **Approver**: <P1 契约 owner 角色；必须与 Requester 不同；P1 作为 requester 时
  需 P1 deputy 或 ARB 共同签署；breaking 另需 ARB/ADR>
- **Repos**: public / private-backend / private-hub / native / release（不写私有路径）
- **Contract surface**: <接口/文件/路由/表/字段；公开可定位>
- **Change type**: additive | breaking | behavioral
- **Version bump**: interfaceVersion __ → __；package __ → __；paramVersion __ → __；
  schema __ → __；manifestVersion/hash __；LUBAN_IPC_INTERFACE_VERSION __；
  若无 bump 必须说明理由
- **Dual release**: shared → backend → web 同批？是/否；Hub/WA/native 是否同批；
  release manifest 字段
- **Freeze matrix update**: 行/版本/证据；contract-freeze.json 是否 `--update`；
  更新后的 hash/验证命令
- **Compatibility**: 旧文档/旧 URL/旧行/旧客户端默认行为；未知值 fail-closed；
  旧 fixture ID；是否需要迁移/兼容窗口
- **Evidence**: 测试/等级（L1/L2/L3/L4）/fixture/负例/真栈或 StandaloneDb；命令与结果
- **Rollback**: 开关/旧路径/生成物回退；不批量改写/不删历史；回滚演练
- **Security/license/HITL**: 权限/许可/破坏性操作/HITL/审计；无则写“无”
- **Decision**: 日期；签字角色；条件（Conditional 必须可验证）
- **Links**: ADR/AIRR/PR/issue/状态文档
```

**填写规则**：

- `Contract surface` 必须公开可定位（文件/接口/路由/字段），不得写私有绝对路径。
- `Evidence` 不得写“本地可过”；必须命令/退出码/计数/环境（脱敏）。
- `Rollback` 不得只写“回滚代码”；必须有开关/旧路径/数据不重写策略。
- `Decision` 未签字不得把 Status 改为 Approved；Conditional 必须有退出条件。

---

## 7. 流程（intake → decision → release）

| 步骤 | 动作 | 责任 | 时限/出口 |
|---|---|---|---|
| 1. Intake | 用 §6 模板登记（看板/PR/issue）；**不改 `shared`/schema/native** | Requester | 任何时候；入口见 §8 |
| 2. Triage | 分类（additive/breaking/behavioral）、检查是否需 ADR/AIRR、识别版本/双端/冻结矩阵影响 | P1 契约 owner | 1 个工作日内 |
| 3. Decision | Proposed → Approved/Rejected；breaking 需 ADR/ARB；批准必须由**非 requester** 的 P1 契约 owner（或 P1 deputy/ARB 共同）签署，并写日期+角色+条件 | P1（+ARB 如适用） | 5 个工作日内或明确排期 |
| 4. Implement | 仅 Approved 后开工；P2/P3 的 shared/schema/native 落地由 P1 或 P1 指定实现者执行；PR 互链 | Owner | 按任务排期 |
| 5. Verify | 单元/契约 + StandaloneDb/真栈（按面）+ 旧 fixture + 负例；证据脱敏 | Owner + QA/CI | 合并前 |
| 6. Pair release | shared → backend → web（+Hub/WA/native）同批；release manifest/冻结清单更新 | Release owner | 发布前 |
| 7. Close | Status → Implemented → Shipped；更新冻结矩阵/ADR/AIRR/状态文档；周会复核 | P1 + Release | 发布后 |

**并行规则**：

- 未 Approved 的实现代码只能放私有仓/独立包/临时分支，不得进入公共契约或发布产物。
- 同一契约面同一时间只允许一个 in-flight 变更；冲突时 P1 排序，不得各自合并后互修。
- 紧急生产回滚优先：可以先回滚，但 1 个工作日内补登条目；**不得事后补签字**。

**审批边界**：

- 本板 Approved ≠ ADR 批准 ≠ ARB 签字 ≠ G2/G1 Gate 通过 ≠ 发布批准。
- P0 规则要求 ADR/AIRR 的变更，缺 ADR/AIRR 时本板只能标记 Proposed/Conditional。

---

## 8. P2/P3 契约问题入口

### 8.1 入口

1. P2/P3 在周会/办公时间前，用 §6 模板登记 **Proposed** 条目（或先提交问题清单）；
   必须写清楚：要解决的用户/特征问题、拟改契约面、为什么现有 FeatureOp/params 不够、
   影响仓库、兼容/回滚、证据计划。
2. 不得直接编辑 `luban-cad/packages/shared`、后端 schema/FeatureOp、native 接口，也不得
   在公共仓提交契约代码；原型放私有仓或独立包。未授权不 commit/push/publish 公共仓。
3. P1 在 triage 时决定：直接批准（additive 且证据充分）、要求 AIRR/ADR、拆分试点、
   或拒绝；决定性意见写回条目。
4. 批准后，P2/P3 可以：
   - 继续在私有仓/独立包实现原型与测试；
   - 在 P1 指定的分支/实现者协助下提交 shared/schema/native 变更；
   - 参与评审与真栈证据，但不作为最终签字人。
5. 每周一 30 分钟架构同步设固定议题；P1 办公时间（前 4 周周二/周四各 30 分钟）处理
   答疑，不替代正式条目。

### 8.2 当前状态（2026-11-26；2026-11-28 更新）

- **P2/P3 契约问题：本会话无待处理。**
- **入口：已建立**（§6 模板 + §8.1 流程 + 本板）。
- **Owner：P1 架构/平台（契约 owner 角色）**；P2/P3 为 requester。
- 不得把“无待处理”写成“已批准”或“已解决”；当前有 **1 条 Proposed**
  （CCB-20261128-001，release-edge tile signing），**无 Approved 条目**，也未签字。
- 后续 P2（MCP/agent）与 P3（特征/parity）一旦需要 shared/schema/FeatureOp/native
  变更，必须先在此登记；不得以预研/默认 off 为由绕过。

---

## 9. 当前开放变更

> 只登记真实存在的条目；没有就写“无”。**不虚构 ID、批准或签字。**

| ID | 契约面 | 类型 | Requester | Owner | Status | 决策日期/签字 |
|---|---|---|---|---|---|---|
| CCB-20261128-001 | Release-edge tile signing：tile URL `edge_exp`/`edge_sig` + nginx `secure_link_md5` canonical iModel scope | behavioral | P1 Architecture/Platform | 私有 modeling-server owner + Release Owner | **Proposed**；未批准；实施前需非 requester P1 契约 owner + owner/ARB/Release Owner 裁决 | — |
| CCB-20261130-001 | `LubanFeatureRpcInterface` v1.86 `applyFeatureOps`：多 FeatureOp 同 native undo group；服务层+公共 RPC+UI/Agent 入口 | additive | P1 Architecture/Platform | P1 Contract Owner + backend/web owners | **Proposed / owner-directed implementation**；未 ARB/CCB 签字；shared→backend→web 同批已合 main（public `8402307290`、backend `3bb1379`），未发布 | 2026-11-30 owner direction |

- 本任务（P1-D9）只建立入口与模板，**不提交任何契约变更**；2026-11-28
  P1 Phase 4 Task 3 按 §6 模板新增 **CCB-20261128-001（Proposed）**，不是批准。
- 若下一条目出现，按 §6 模板追加；Status 只能从 `Proposed` 开始。

### CCB-20261128-001 — Release-edge tile signing scope

- **Status**: Proposed（未批准；未实现；no release claim）
- **Requester**: P1 Architecture/Platform
- **Owner**: 私有 modeling-server owner + Release Owner
- **Approver**: 待定；必须是非 requester 的 P1 契约 owner；另需 ARB/Security 与
  Release Owner 角色签字（不虚构人名）
- **Repos**: private-backend / public release config/tests/docs（不写私有路径）
- **Contract surface**: tile URL query `edge_exp`/`edge_sig`；nginx
  `secure_link_md5` canonical message `/azurite/<account>/<iModelId>`；不新增
  shared TS/DTO/schema/RPC 接口
- **Change type**: behavioral
- **Version bump**: 无（不触 `@luban-cad/shared`/RPC/schema；release input 名称不变；
  `LubanFeatureRpcInterface 1.85.0`、`LubanRpcInterface 1.1.0`、
  `LUBAN_IPC_INTERFACE_VERSION 1.1.0` 不变）
- **Dual release**: MS signer + public release config/tests/docs 同批；无 shared 发布
- **Freeze matrix update**: 无冻结 shared 接口；不更新 `contract-freeze.json`；不改
  `INTERFACE-FREEZE-MATRIX.md`
- **Compatibility**: 未签名/旧 full-URI 签名 → 403；无生产签名方；无数据迁移；
  dev signer 默认 off；release 仍 fail-closed
- **Evidence**: [AIRR-2026-11-28-RELEASE-EDGE-TILE-SIGNING.md](./AIRR-2026-11-28-RELEASE-EDGE-TILE-SIGNING.md)；
  单元/nginx/browser 测试均 **not run**；无实现
- **Rollback**: signer off/unset → 当前 fail-closed；回滚 release config；无数据/ACL 变更
- **Security/license/HITL**: iModel-scoped bearer，TTL 60–300s，MD5 `secure_link`
  残余，无逐用户 tile ACL；secret 格式 gate；Release Owner 控制部署/轮换；无代码改动
- **Pre-implementation gates**: AIRR §4.3（public secret regex
  `^[A-Za-z0-9_-]{32,128}$` + compose comment alignment + RELEASE-EDGE rotation
  supersession + method/path tests）+ 本条批准；未满足前不得实现
- **Decision**: 未决策；无签字；Status 仅 Proposed
- **Links**: [AIRR](./AIRR-2026-11-28-RELEASE-EDGE-TILE-SIGNING.md)、
  [RELEASE-EDGE](../operations/RELEASE-EDGE.md)、
  [release-edge test](../../scripts/test/release-edge.test.mjs)

### CCB-20261130-001 — C7 `applyFeatureOps` operation group

- **Status**: Proposed / owner-directed implementation（未 ARB/CCB 签字；未发布）
- **Contract surface**: `LubanFeatureRpcInterface.interfaceVersion` 1.85.0 → **1.86.0**；
  新增 `applyFeatureOps(iModelKey, ops: FeatureOp[], sessionId, partStudioId?)` 与
  `FeatureOpGroupResult`；`FeatureOp`/params 形状不新增字段
- **Change type**: additive
- **Version/Freeze**: `contract-freeze.json` 与 `INTERFACE-FREEZE-MATRIX.md` 更新；
  旧 `applyFeatureOp`/FeatureOp 载荷不变
- **Dual release**: shared → backend → web 同批；本切片未发布
- **Behavior**: 同命令多 FeatureOp 使用 native multi-txn group；一次 undo 回退整组；
  成员失败整组回滚；空组 no-op；组内不 push；C3 跨 push undo 仍不承诺（X-15 open）
- **Evidence**: `FeatureOperationGroup` 4/4、backend feature/ipc/auth/middleware 132 files/
  1289 pass + 1 expected fail + 8 skip、shared 119/119、web useFeatureSystem 37/37；
  真栈/浏览器 batch e2e 仍 not-run
- **Rollback**: 移除新 RPC/版本 bump；旧客户端不调用新方法；无 schema 迁移
- **Owner/Approver**: owner direction 2026-11-30；非 requester 契约 owner 与 ARB 尚未签字

---

## 10. 与现有门禁/工具的连接

| 门禁/工具 | 关系 | 使用方式 |
|---|---|---|
| [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md) | 冻结面、owner、版本、变更流程、证据的登记处 | 每条 Approved 变更必须指定要更新的行；Shipped 后同 PR 更新版本/证据 |
| [`contract-freeze.json`](./contract-freeze.json) | `LubanFeatureRpcInterface` / `LubanRpcInterface` 的版本与导出面 hash | 有意变更：bump `interfaceVersion` → `node scripts/check-contract-freeze.mjs --update` → 与双端 PR 同批提交；CI 不跑 `--update` |
| [`../../scripts/check-contract-freeze.mjs`](../../scripts/check-contract-freeze.mjs) | 只读漂移门（exit 0/1/2） | 本地/CI 检查；不得用 `--update` 掩盖未配对变更；hash 配方不得静默改 |
| [`FEATURE-MANIFEST-V0.md`](./FEATURE-MANIFEST-V0.md) | C1 manifest 字段契约（Proposed） | manifest/params 变更必须同时满足其版本/迁移/握手/失败语义；未冻结前只能 shadow/off |
| [`../operations/RELEASE-MANIFEST.md`](../operations/RELEASE-MANIFEST.md) | 发布清单的契约版本/hash/证据门 | Shipped 前记录 `contractVersion`/`manifestHash`/包版本/commit/digest；模板不是证据 |
| [`RELEASE-MANIFEST-TEMPLATE.md`](./RELEASE-MANIFEST-TEMPLATE.md) | 发布清单模板 | 不得复制占位值当发布证据；真实发布由 Release owner 执行 |
| [`EXCEPTIONS.md`](./EXCEPTIONS.md) | P0/P1 例外/债务登记 | 变更若依赖例外，必须先登记例外并写失效日期/退出计划；例外不替代契约门 |
| [`DEVELOPMENT-RULES.md`](../DEVELOPMENT-RULES.md) | 规则唯一权威（P0/P1） | 任何冲突以规则为准；本板不创造例外 |

**反模式（发现即打回）**：

1. 先改 shared/hash，再补条目/ADR；
2. 用 `check-contract-freeze.mjs --update` 刷新 hash 但不 bump 版本/不配对；
3. 把 additive 当“无需评审”；旧 fixture/未知值/回滚缺失；
4. P2/P3 直接改 shared/schema/native 或自批；
5. 把本板 Approved 写成 ARB 签字/G2 冻结/Gate 通过；
6. 在公共仓写私有源码/路径/native 证据/客户数据；
7. 用默认 off 的原型/单机 canary 冒充契约已实现或发布；
8. 删除/跳过测试或伪造证据换绿。

---

## 11. 记录与审计

- 本板是活文档；条目一旦批准不得静默改写历史决策；更正以追加“Decision update”行记录。
- 每周一同步后更新 §9（当前开放变更）与状态；无变更也记录“无待处理”。
- 发布后在 §6 条目补 `Shipped` 与 release manifest 链接（脱敏）；不写私有路径。
- 季度审计检查：Proposed 积压、Approved 未实现、Shipped 未更新冻结矩阵、例外过期。
- 本板不记录测试基线流水账；证据放测试报告/状态文档/发布记录。

---

## 12. 关联

- 规则：[`../DEVELOPMENT-RULES.md`](../DEVELOPMENT-RULES.md)
- 团队分工：[`TEAM-EXECUTION-PLAN-2026-11-25.md`](./TEAM-EXECUTION-PLAN-2026-11-25.md) §1/§6
- 看板：[`TEAM-BOARD-2026-11-25.md`](./TEAM-BOARD-2026-11-25.md)
- 状态：[`P1-STATUS-2026-11-25.md`](./P1-STATUS-2026-11-25.md)
- G2：[`G2-CONTRACT-FREEZE-PLAN-2026-11-24.md`](./G2-CONTRACT-FREEZE-PLAN-2026-11-24.md)、
  [`G2-SPIKES-2026-11-24.md`](./G2-SPIKES-2026-11-24.md)、
  [`ADR-G2-01-feature-manifest.md`](./ADR-G2-01-feature-manifest.md)
- 契约面：[`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)、
  [`contract-freeze.json`](./contract-freeze.json)、
  [`../../scripts/check-contract-freeze.mjs`](../../scripts/check-contract-freeze.mjs)
- 发布：[`../operations/RELEASE-MANIFEST.md`](../operations/RELEASE-MANIFEST.md)、
  [`RELEASE-MANIFEST-TEMPLATE.md`](./RELEASE-MANIFEST-TEMPLATE.md)
