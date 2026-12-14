# 契约变更板（Contract Change Board）

> 状态：**Process v1（2026-11-26）；已建立入口；不是冻结记录，不是 Gate 通过记录。**
> 依据：`docs/DEVELOPMENT-RULES.md`（唯一规则权威）、
> [`PROJECT-TEAM-ASSIGNMENT-2026-12-12.md`](./PROJECT-TEAM-ASSIGNMENT-2026-12-12.md) §1/§7
> （P1 批准、P2/P3 不直接改 shared/schema、每周契约同步）、
> [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)。
> 本板只管理**跨仓/持久化契约变更的受理、评审与发布配对**；不替代 ADR、AIRR、ARB、
> Gate 签字或发布审批。**G1 仍 0/15，G2 未冻结。**
>
> **清理注（2026-12-12）**：本板引用的部分历史 phase/AIRR/evidence 过程稿已从当前树删除；原文从 Git 或仓库外备份恢复。当前契约入口以 `INTERFACE-FREEZE-MATRIX.md`、`ADR-FREEZE-PACK-2026-12-12.md` 与 task registry 为准；失效历史链接不改变已登记的决定文本。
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
- **单人项目例外须登记**：当前项目无独立 CCB/ARB 评审者；
  `CCB-20261211-001` 的 CCB Approver 与 ARB 均由 Owner `chenjinxian` 按
  Owner 2026-12-11 指令签署，登记于 `EXCEPTIONS.md` X-35；
  `CCB-20261211-002`（B-lite 私有 1.0.6 schema/revision）的 CCB Approver 与
  ARB 由 Owner `chenjinxian` 按 X-36 签署。两个例外均仅覆盖各自条目，不得
  作为多人项目自批先例；一旦存在独立评审者，后续 contract change 必须由
  非 requester 独立签署。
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

- `@luban-cad/shared` RPC：bump `interfaceVersion`（当前工作树 `1.90.0`；1.89.0 为
  上一列车；包 semver 仍 `1.0.0`，对齐机制尚未建立，见
  `FEATURE-MANIFEST-V0.md`（历史引用：`./FEATURE-MANIFEST-V0.md`） §8.4）。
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
- 不得把“无待处理”写成“已批准”或“已解决”；当前多数条目仍为 **Proposed**
  （含 CCB-20261128-001 release-edge tile signing、CCB-20261130-001
  `applyFeatureOps` operation group、CCB-20261209-001 1.90.0 SK-C13 additive
  列车等），其余条目未独立签字。**CCB-20261211-001 已于 2026-12-11 由
  CCB/ARB（chenjinxian）按单人项目例外（EXCEPTIONS X-35）签署为 Approved**；
  该批准仅表示契约变更获批，不表示已实现、已 Shipped、已发布或已产品启用，
  也不得作为多人项目自批先例。
- 后续 P2（MCP/agent）与 P3（特征/parity）一旦需要 shared/schema/FeatureOp/native
  变更，必须先在此登记；不得以预研/默认 off 为由绕过。

---

## 9. 当前开放变更

> 只登记真实存在的条目；没有就写“无”。**不虚构 ID、批准或签字。**

| ID | 契约面 | 类型 | Requester | Owner | Status | 决策日期/签字 |
|---|---|---|---|---|---|---|
| CCB-20261128-001 | Release-edge tile signing：tile URL `edge_exp`/`edge_sig` + nginx `secure_link_md5` canonical iModel scope | behavioral | P1 Architecture/Platform | 私有 modeling-server owner + Release Owner | **Proposed**；未批准；实施前需非 requester P1 契约 owner + owner/ARB/Release Owner 裁决 | — |
| CCB-20261130-001 | `LubanFeatureRpcInterface` v1.86 `applyFeatureOps`：多 FeatureOp 同 native undo group；服务层+公共 RPC+UI/Agent 入口 | additive | P1 Architecture/Platform | P1 Contract Owner + backend/web owners | **Proposed / owner-directed implementation**；未 ARB/CCB 签字；shared→backend→web 同批已合 main（public `8402307290`、backend `3bb1379`），未发布 | 2026-11-30 owner direction |
| CCB-20261209-001 | `LubanFeatureRpcInterface` 1.89.0→**1.90.0**：SK-C13 additive `createEntity.vertexAttachments` + `mergeVertices`、v2 `conic` 可写白名单；K10 fitSpline A1 包根导出（非 RPC）；freeze/bundle 同批 | additive（validator widening） | P1 Architecture/Platform（Owner 2026-12-09 最优路线） | P1 Contract Owner + backend/web owners | **Proposed / owner-directed implementation（工作树）**；CCB/ARB 未签字；未 commit/push/release、未产品启用；`--mode ci` PASS、`--mode release` FAIL（dirty） | 2026-12-09 owner direction |
| CCB-20261209-002 | `LubanFeatureRpcInterface` **同 1.90.0 列车**（不二次 bump）：`RevolveParams.axisRefV2` optional 稳定 v2 line 轴引用（canonical `lbid_` sketchId/entityId），与 legacy `axis` 恰一；仅 v2 草图行；`v2-fields.ts` 严格 parser；不新增 RPC 方法 | additive（optional field + strict validator） | P1 Architecture/Platform（C3 revolve 切片） | P1 Contract Owner + backend/web owners | **Proposed（工作树实现 + 默认 off 后端消费 + 隔离真栈 45/45）**；CCB/ARB 未签字；未 commit/push/release、未产品启用、无 Web UI；freeze/bundle `--mode ci` PASS（dirty） | 2026-12-09 owner direction |
| CCB-20261209-003 | `LubanFeatureRpcInterface` **同 1.90.0 列车**（不二次 bump）：`ExtrudeParams`/`RevolveParams`/`BooleanParams.regionRefs` 严格全 pin `RegionRefV2` 持久面域选择 + `RegionRefV2.designHash` additive pin；与 legacy 下标互斥；`v2-fields.ts` 严格 parser；不新增 RPC 方法 | additive（optional field + strict validator） | P1 Architecture/Platform（C3 RegionRef 切片） | P1 Contract Owner + backend/web owners | **Proposed（工作树实现 + 默认 off + 隔离真栈 70/70 + Web 多选）**；CCB/ARB 未签字；未 commit/push/release、未产品启用 | 2026-12-09 owner direction |
| CCB-20261209-004 | `LubanFeatureRpcInterface` **同 1.90.0 列车**（不二次 bump）：`HoleParams.positionRefsV2` optional 稳定 v2 孔位引用（`HolePositionRefV2`：kind point|vertex、canonical sketchId/entityId、vertex 行必填 vertexId、可选 role）；与 legacy `pointIds`/`vertexRefs` 互斥；仅 v2 草图行；`v2-fields.ts` 严格 parser；不新增 RPC 方法 | additive（optional field + strict validator） | P1 Architecture/Platform（C3 hole 位置切片） | P1 Contract Owner + backend/web owners | **Proposed（工作树实现 + 默认 off + 私有 unit/service + 隔离真栈 45/45）**；CCB/ARB 未签字；未 commit/push/release、未产品启用、无 Web HoleDialog；freeze/bundle `--mode ci` PASS（dirty） | 2026-12-09 owner direction |
| CCB-20261211-001 | `LubanFeatureRpcInterface` 1.90.0→**1.91.0**：AF-2 additive 只读 `getHistoryTree(iModelKey, partStudioId?) => HistoryTreeReadResultV1` + `modeling/index.ts` 最小读面导出；`getFeatureTree` 逐字不变；私有 backend default-off 外壳、web default-off hook；无 params/schema/REST 变更 | additive（新只读方法 + 最小类型导出；default off） | P1 Architecture/Platform（AF-2 架构一致性切片） | shared/contract owner + 私有 backend owner + web owner | **Approved（CCB/ARB signed by chenjinxian 2026-12-11；solo-project exception；working-tree default-off；未 Shipped/未发布/未启用）**；实现未 commit/push；W3 隔离真栈 PASS（40 checks，disabled/零写/授权/旧方法兼容；typed rows 未证明）；W4 隔离真栈 e2e PASS（off/shadow/on，disabled/unavailable、零写、产品树单源；typed rows 未证明）；bundle `--mode ci` PASS（dirty）、release 拒绝 | 2026-12-11；CCB Approver chenjinxian — SIGNED；ARB chenjinxian — SIGNED（EXCEPTIONS X-35）；Owner chenjinxian — RECORDED；Release Owner N/A（无 release） |
| CCB-20261211-002 | AF-2 B-lite 私有 iModel schema **1.0.6 additive**：`HistoryRowProjection`/`HistoryProjectionState` 持久投影 + 持久 `historyPosition`/revision/journalSeq/rowsHash 语义；无公共 shared/RPC/wire DTO 变更；default off；无回填 | additive（私有 schema） | P1 Architecture/Platform（AF-2 typed rows B-lite） | shared/contract owner + 私有 backend owner（角色级） | **Approved（CCB/ARB signed by chenjinxian 2026-12-11；X-36；私有仓 working-tree default-off；未 commit/未发布/未启用；无回填）**；AF-2 30 tests；私有全量 4806 passed/1 expected fail/24 skipped；真栈 typed 39 + mixed 41 + legacy-only 25 checks；feature 插入 undo/redo 单调已在 StandaloneDb 验证（2→3→4；真栈 wire 未单独证明；interim ledger；tsc 新进程 exit 0/0 errors） | 2026-12-11；CCB Approver chenjinxian — SIGNED；ARB chenjinxian — SIGNED（X-36）；Owner chenjinxian — RECORDED；Release Owner N/A |
| CCB-20261211-003 | AF-2 shared **1.92.0 additive**：canonical sketch owner（`SketchId`）行、sketch 输出端口（region/curve/wire/point）与 feature→sketch 输入边（`sourceRowId`/`portId`/`sourceRegionRef`）；`HistoryRow`/`HistoryRowOutputRef`/`HistoryRowInputRef`/`HistoryPortV1` 导出面 additive + 新 schema 常量（`map-history-sketch-owner/1`，按需 `history-tree-read/2`）；`getFeatureTree` 与 params/schema/REST 不变 | additive（optional fields/新 discriminated variant + 严格 validator；default off） | P1 Architecture/Platform（AF-2 后续完成切片；Owner 2026-12-11 指令） | shared contract owner + 私有 backend owner（角色级）+ web owner | **Approved（CCB/ARB signed by chenjinxian 2026-12-11；X-37；working-tree default-off；未 commit/未发布/未启用/未迁移）**；shared 1.92 已导出（1.92.0）；web richer V2 完成；私有 1.0.7 映射完成（真栈 V2 42 checks） | 2026-12-11；CCB Approver chenjinxian — SIGNED；ARB chenjinxian — SIGNED（X-37）；Owner chenjinxian — RECORDED；Release Owner N/A |
| CCB-20261211-004 | AF-2 **R2 精确版本门**（私有 backend 应用层读侧版本投影）：按 RPC 已声明的客户端版本，对旧客户端省略/投影其版本之后才引入的 additive 新字段/新 DTO variant；未知版本 fail-closed；default off/可观测；不改旧方法语义、不新增 RPC 方法、不改 1.91 DTO、不对入站写载荷静默 strip（CC-1） | behavioral（读侧版本投影；off 时零变化；无 wire DTO 变更） | P1 Architecture/Platform（AF-2 后续完成切片；Owner 2026-12-11 指令第 3 项） | shared contract owner + 私有 backend owner（角色级）+ web owner | **Approved（CCB/ARB signed by chenjinxian 2026-12-11；X-38；R2 default-off；未 commit/未发布/未启用）**；R2 已实现（tsc 0/0；53 tests/4831/真栈 46 checks） | 2026-12-11；CCB Approver chenjinxian — SIGNED；ARB chenjinxian — SIGNED（X-38）；Owner chenjinxian — RECORDED；Release Owner N/A |
| CCB-20261212-001 | ADR-FREEZE-PACK：7 个特征树/建模编辑 ADR/冻结包（FT-01..07） | architecture/freeze intake（尚无 wire/schema 变更） | A0/SP1（Owner 指令） | Owner + ARB + CCB + Q1；FT-06/07 加 Hub/Legal | **Approved (Conditional) 2026-12-12**；Owner chenjinxian — SIGNED；ARB chenjinxian — SIGNED（X-39）；CCB Approver chenjinxian — SIGNED（X-39）；Q1/E2-E3 证据与 Legal 许可结论仍待；未实现/未发布；条件见评审包 | 2026-12-12；`ADR-FREEZE-REVIEW-PACKET-2026-12-12.md` |
| CCB-20261212-002 | 单轨收敛：SketchDesign v2-only 产品路线 + RPC 1.92 下限（v1 写入口关闭；旧 v1 文档只读；无 v2 工具禁用；V1 wire 保留到 S5） | behavioral / breaking product route（非 wire/schema） | A0/SP1（Owner 2026-12-12 指令） | Owner + ARB + CCB + web/backend（角色级） | **Approved (Owner) 2026-12-12**；Owner/ARB/CCB chenjinxian — SIGNED（X-40）；条件：V1 wire 删除另立 breaking、paired backend、旧文档只读 X-41、真栈未执行；未实现/未发布 | 2026-12-12；`ADR-FT-08-SINGLE-TRACK-V2-ONLY-2026-12-12.md` |
| CCB-20261213-001 | `LubanFeatureRpcInterface` 1.92.0→**1.93.0**：`SketchEditSuccessV2`/`CreateSketchV2SuccessV1` 增 optional `outputState`（严格三分支判别联合：produced=正整数 `outputRevision`+布尔 `outputEligible`；failed 稳定 reason 且非 `output-disabled`；disabled 仅 `output-disabled`）；失败分支不含该字段；`v2-fields.ts` 严格 `parseSketchOutputStateV1` 并接入两个结果 parser；不新增 RPC 方法 | additive（optional field + strict validator） | P1 Architecture/Platform（S4F-06；Owner 2026-12-13 授权实现） | shared contract owner + 私有 backend owner（角色级）+ web owner | **Approved（Owner/CCB/ARB signed by chenjinxian 2026-12-14 under X-43; QA/Legal excluded）**；工作树仅 shared 契约/parser/测试；未 push/release、未产品启用；配对 backend 与 clean-tree bundle/OpenAPI 见后续 | 2026-12-13 Owner 授权；2026-12-14 CCB/ARB 签署（X-43） |
| CCB-20261213-002 | `LubanFeatureRpcInterface` 1.93.0→**1.94.0**：既有 `updateEntity` op 增 optional `entityClass`（仅 `normal`/`construction` 显式互切；`reference`/`annotation`/未知值 fail-closed；`geometry` 仍必填；不新增 op/RPC 方法、不产生 idMap）；`v2-fields.ts` 的 `SKETCH_EDIT_OP_KEYS.updateEntity` 增 key 并以 createEntity 同稳定码严格解析；配对 backend gate `SKETCH_V2_ENTITY_CLASS=off` | additive（optional field + strict validator） | P1 Architecture/Platform（S4c-1；Owner 2026-12-13 授权实现） | shared contract owner + 私有 backend owner（角色级）+ web owner | **Approved（Owner/CCB/ARB signed by chenjinxian 2026-12-14 under X-43; QA/Legal excluded）**；shared 契约/parser/测试 + web E1 + 私有配对 backend default-off 已实现/已提交；未 push/release、未产品启用、无能力/E2 声明；bundle/OpenAPI 见后续 | 2026-12-13 Owner 授权；2026-12-14 CCB/ARB 签署（X-43） |
| CCB-20261214-001 | `LubanFeatureRpcInterface` 1.94.0→**1.95.0**：R1-1a identity/refs 单一规范命名（`identity-v2`→canonical `identity`、v1 拆 `unpinned-identity`/`legacy-identity`、query 源声明 `Query*`、RPC `SketchRef`→`SketchSubEntityRef`、RT-16 角色消歧、canonical JSON/SHA-256 中性原语）；wire 属性/kinds/error code 字符串与 `refVersion:2`/`paramsVersion`/`designHash` 逐字不变 | source rename（JSON byte-identical；TS consumer breaking） | P1 Architecture/Platform（R1-1a；Owner 2026-12-14 批准 D-R1A-1..11） | shared contract owner + 私有 backend owner（角色级）+ viewer/web owner | **Approved（Owner/CCB/ARB signed by chenjinxian 2026-12-14 under X-43; QA/Legal excluded）**；shared/viewer/web 已本地合并；私有配对 backend 与真栈 smoke 已完成（类别级/脱敏）；未 push/release、未产品启用；bundle/OpenAPI 已 clean-tree 重生成 | 2026-12-14 Owner 授权 D-R1A-1..11；CCB/ARB 签署（X-43） |
| CCB-20261214-002（A0 建议号） | R1-2 history/command/read 底座：单一 `HistoryRow`/`InputEdge`/`OutputPort`/`FeatureCommand`/`Journal`/`UndoGroup` canonical 合并，`getHistoryTree` 返回类型变化，旧读 `Legacy*`；**提案** Feature RPC 1.96.0（工作树；未实施/未冻结） | source rename + behavioral（TS consumer breaking；wire 字符串不变） | SP1/契约（R1 提案）/A0 登记 | shared contract owner + 私有 backend owner（角色级）+ web owner | **Proposed**；Approver 未签（待 Owner/ARB/CCB）；Decision 未决策；Dual release 未配对；Freeze matrix update 无（仅登记）；Evidence 未执行 | —（未决策；编号为 A0 登记建议号，待 Owner/CCB 确认；Proposed 不是批准） |
| CCB-20261214-003（A0 建议号） | R1-3 草图语义：RegionRef 显式 `pin`、语义 designHash allowlist、`plane`/`face` ref + create `planeRef`/`imprint`、`SketchSolveInput`/`SketchSolveView`、`previewSketchEdit` default-off、`v2-fields.ts` 拆分、拟登记 X-44（未登记）；**提案** Feature RPC 1.97.0（工作树；未实施/未冻结） | additive（optional fields/新 DTO variant）+ source rename（TS consumer breaking；wire 值不变） | SP1/契约（R1 提案）/A0 登记 | shared contract owner + 私有 backend owner（角色级）+ web/viewer owner | **Proposed**；Approver 未签（待 Owner/ARB/CCB）；Decision 未决策；Dual release 未配对；Freeze matrix update 无（仅登记）；Evidence 未执行 | —（未决策；编号为 A0 登记建议号，待 Owner/CCB 确认；Proposed 不是批准） |
| CCB-20261214-004（A0 建议号） | R1-4 FeatureDefinition 单一源：definition-first `source.json`（17 definitions + 21 variants + 22 aliases）、删除 `feature-definition-v1.ts`、manifest artifact 形状/hash 有意变化、`provenance` 保留；**不单独 bump**（随 1.96/1.97 train；未实施/未冻结） | source/生成链重构（TS consumer breaking；RPC wire 不变） | SP1/契约（R1 提案）/A0 登记 | shared contract owner + 私有 backend owner（角色级）+ web owner | **Proposed**；Approver 未签（待 Owner/ARB/CCB）；Decision 未决策；Dual release 未配对；Freeze matrix update 无（仅登记）；Evidence 未执行 | —（未决策；编号为 A0 登记建议号，待 Owner/CCB 确认；Proposed 不是批准） |

- 本任务（P1-D9）只建立入口与模板，**不提交任何契约变更**；2026-11-28
  P1 Phase 4 Task 3 按 §6 模板新增 **CCB-20261128-001（Proposed）**，不是批准。
- 若下一条目出现，按 §6 模板追加；Status 只能从 `Proposed` 开始（Owner 指令下按 X-39/X-40 以 Approved 记录的条目除外，与 CCB-20261212-001 同先例）。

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
- **Evidence**: AIRR-2026-11-28-RELEASE-EDGE-TILE-SIGNING.md（历史引用：`./AIRR-2026-11-28-RELEASE-EDGE-TILE-SIGNING.md`）；
  单元/nginx/browser 测试均 **not run**；无实现
- **Rollback**: signer off/unset → 当前 fail-closed；回滚 release config；无数据/ACL 变更
- **Security/license/HITL**: iModel-scoped bearer，TTL 60–300s，MD5 `secure_link`
  残余，无逐用户 tile ACL；secret 格式 gate；Release Owner 控制部署/轮换；无代码改动
- **Pre-implementation gates**: AIRR §4.3（public secret regex
  `^[A-Za-z0-9_-]{32,128}$` + compose comment alignment + RELEASE-EDGE rotation
  supersession + method/path tests）+ 本条批准；未满足前不得实现
- **Decision**: 未决策；无签字；Status 仅 Proposed
- **Links**: AIRR（历史引用：`./AIRR-2026-11-28-RELEASE-EDGE-TILE-SIGNING.md`）、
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

### CCB-20261209-001 — Sketch v2 1.90.0 SK-C13 additive 版本列车

- **Status**: Proposed / owner-directed implementation（工作树；**CCB/ARB 未签字**；
  未 commit/push/release；未产品启用）
- **Requester**: P1 Architecture/Platform（Owner 2026-12-09 最优路线）
- **Owner**: shared contract owner + 私有 backend owner + web owner
- **Approver**: 待定的非 requester P1 契约 owner；additive 但触达 wire 接受面，
  仍须 CCB 记录；不虚构签字
- **Repos**: public / private-backend（仓外，默认 off；不写私有路径/证据）
- **Contract surface**: `LubanFeatureRpcInterface.interfaceVersion` 1.89.0 → **1.90.0**；
  `SketchEditOpV2.createEntity.vertexAttachments?`、新 op `mergeVertices`、
  `v2-fields.ts` 可写 entity kind 增 `conic`、caps 32/256；**不新增 RPC 方法**；
  legacy `getSketch`/`updateSketch`/`insertSketch` 不变；K10 fitSpline A1 为 shared
  包根导出（纯函数，非 RPC 方法面）
- **Change type**: additive（wire 接受面/validator widening）；无 breaking 删除
- **Version bump**: Feature RPC 1.89.0 → **1.90.0**；`LubanRpcInterface` 1.1.0 不变；
  `LUBAN_IPC_INTERFACE_VERSION` 1.1.0 不变；`@luban-cad/shared` package semver
  1.0.0 不变（对齐仍属 Owner 决策）
- **Dual release**: shared → backend → web 同批；**未配对发布**；旧业务客户端
  1.89 web 可被 1.90 backend 服务；1.89 backend 不能服务 1.90 web；R2 应用层精确门
  未实现
- **Freeze matrix update**: `contract-freeze.json` Feature 1.90.0 /
  `sha256:454c7d58cfa7…`（LF 文件 `a287c0bc…`）；`rpc-validator-freeze.json`
  `sha256:441cd48d672c…`（LF 文件 `9db6ba49…`）；modeling freeze 35 modules 未变；
  capability ledger `sourceHash 374d28da…`；contract bundle 文件 `d14e5975…`
  （dirty）；`check-contract-freeze`/`check-modeling-freeze`/
  `check-rpc-validator-freeze`/`check-contract-bundle --mode ci` **PASS**，
  `--mode release` **FAIL（`source.dirty`）**
- **Compatibility**: 旧 1.89 backend 对 1.90-only op/conic 稳定拒绝（零写/严格
  parser fail-closed）；旧客户端读取 1.90 设计 fail-closed；不静默丢弃/降级；
  无 schema 迁移；默认 off、工具不注册、backend C13 默认 off
- **Evidence**: shared 54 files/1877 tests PASS（含 C13 attach/merge、conic、
  v2-fields 负例与版本握手）；shared build/lint PASS；web capability-ledger
  6/6；contract tooling node tests 76/76；**无真栈/无配对发布证据**
- **Rollback**: 回退版本/op/validator/freeze/bundle 同批；无数据迁移；未产品启用
  故无用户路径影响；不得单改 hash
- **Security/license/HITL**: 无许可/内核边界变化；无不可逆操作；K10/C13 仍
  default off/gated；产品启用需另立 CCB
- **Decision**: 未决策；无签字；仅记录 Owner 2026-12-09 方向性授权下的工作树实现
- **Links**: `PHASE-1A-CONTRACT-CCB-PACKET-2026-12-08.md`（历史引用：`./PHASE-1A-CONTRACT-CCB-PACKET-2026-12-08.md`）、
  `C13-OWNER-CCB-DECISION-PACKET-2026-12-09.md`（历史引用：`./C13-OWNER-CCB-DECISION-PACKET-2026-12-09.md`）、
  `OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`（历史引用：`./OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`）、
  [`ADR-P1A-SHARED-VERTEX-MERGE-REGION-DRAFT-2026-12-08.md`](./ADR-P1A-SHARED-VERTEX-MERGE-REGION-DRAFT-2026-12-08.md)、
  [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)

### CCB-20261209-002 — C3 revolve v2 line axis additive（同 1.90.0 列车）

- **Status**: Proposed / owner-directed implementation（工作树；**CCB/ARB 未签字**；
  未 commit/push/release；未产品启用；无 Web UI）
- **Requester**: P1 Architecture/Platform（C3 revolve 切片）
- **Owner**: shared contract owner + 私有 backend owner + web owner
- **Approver**: 待定的非 requester P1 契约 owner；additive 但扩大 wire 接受面，
  仍须 CCB 记录；不虚构签字
- **Repos**: public / private-backend（仓外，默认 off；不写私有路径/证据）
- **Contract surface**: Feature RPC **1.90.0 同列车，不二次 bump、不改握手**；
  `RevolveParams` 增 optional `axisRefV2`（canonical `lbid_` sketchId + entityId
  稳定 line 轴引用），与 legacy `axis` **恰一**（都缺/都给稳定失败；`axis` 变为
  可选只为可表达恰一形状，legacy 语义逐字不变）；仅 `paramsVersion=2` 草图行
  合法；`v2-fields.ts` 增 `parseRevolveAxisRefV2`/`validateRevolveAxisFieldsV2`
  （own-data/unknown-key、canonical ID、恰一）；**不新增 RPC 方法**；不新增
  modeling schema
- **Change type**: additive（optional field + strict validator）
- **Version bump**: Feature RPC **1.90.0 不变**；`LubanRpcInterface` 1.1.0 不变；
  `LUBAN_IPC_INTERFACE_VERSION` 1.1.0 不变；`@luban-cad/shared` package semver
  1.0.0 不变
- **Dual release**: shared → backend → web 同批；**未配对发布**；旧 1.89 web 可被
  1.90 backend 服务；1.89 backend 不能服务 1.90 web；R2 应用层精确门仍未实现
- **Freeze matrix update**: `contract-freeze.json` Feature 1.90.0 /
  `sha256:a743d5b2f8ef…`；`rpc-validator-freeze.json`
  `sha256:3bdf5a3aced9…`；modeling freeze 35 modules 未变
  （`sha256:389c761bc889…`）；contract bundle `--mode ci` **PASS**、
  `--mode release` **FAIL（`source.dirty`）**
- **Compatibility**: legacy 草图行 `axis` 语义逐字不变；v2 草图行必须
  `axisRefV2`（legacy 数字 id 稳定拒收）；legacy 行带 `axisRefV2` 稳定拒收；
  无静默回退/数字 id/坐标回退；默认 off（`SKETCH_V2_FEATURE_CONSUME=off`）
- **Evidence**: shared 61 files/2141 tests PASS（+6）；私有新 suite 14/14、
  全量 4608 pass +1 expected +24 skipped（1 次既有 IPC 测试并发超时，单文件
  复跑 3/3）；隔离真栈 291xx **45 checks/0 fail**（全周 3141.5613 mm³≈1000π、
  π/2 785.3877 mm³≈250π、cold reopen 精确；off/under/legacy-axis 零写负例）；
  真实 worker solver + ACIS 内核质量属性；无 Web UI、无能力/发布
- **Rollback**: 回退字段/严格 parser/freeze/bundle 同批；无数据迁移；无 schema
  变更；未产品启用故无用户路径影响；不得单改 hash
- **Security/license/HITL**: 无许可/内核边界变化；无不可逆操作；默认 off、
  失败零写；产品启用需另立 CCB
- **Decision**: 未决策；无签字；仅记录工作树实现与证据
- **Links**: `C3-V2-REVOLVE-PROFILE-EVIDENCE-2026-12-09.md`（历史引用：`./C3-V2-REVOLVE-PROFILE-EVIDENCE-2026-12-09.md`）、
  [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)

### CCB-20261209-003 — C3 v2 RegionRef 持久面域选择 additive（同 1.90.0 列车）

- **Status**: Proposed / owner-directed implementation（工作树；**CCB/ARB 未签字**；
  未 commit/push/release；未产品启用）
- **Requester**: P1 Architecture/Platform（C3 RegionRef 切片）
- **Owner**: shared contract owner + 私有 backend owner + web owner
- **Approver**: 待定的非 requester P1 契约 owner；additive 但扩大 wire 接受面
  （含 `RegionRefV2.designHash` additive pin），仍须 CCB 记录；不虚构签字
- **Repos**: public / private-backend（仓外，默认 off）
- **Contract surface**: Feature RPC **1.90.0 同列车，不二次 bump、不改握手**；
  `ExtrudeParams`/`RevolveParams`/`BooleanParams` 增 optional `regionRefs`
  （唯一 `RegionRefV2` DTO；每项全 pin scope/sketchId/regionId/signature/
  sketchRevision/designHash/paramsVersion:2）；非空/上限 256/regionId 唯一/同一
  sketch pins；与 legacy `regions`/`regionIndex` 互斥；仅 `paramsVersion=2` 草图行；
  `v2-fields.ts` 增 `parseFeatureRegionRefsV2` + extrude/revolve/boolean validators；
  `RegionRefV2` 增 optional canonical `designHash`；**不新增 RPC 方法**；不新增
  modeling schema
- **Change type**: additive（optional field + strict validator）
- **Version bump**: Feature RPC **1.90.0 不变**；`LubanRpcInterface` 1.1.0 不变；
  `LUBAN_IPC_INTERFACE_VERSION` 1.1.0 不变；`@luban-cad/shared` package semver
  1.0.0 不变
- **Dual release**: shared → backend → web 同批；**未配对发布**；旧 1.89 web 可被
  1.90 backend 服务；1.89 backend 不能服务 1.90 web
- **Freeze matrix update**: `contract-freeze.json` Feature 1.90.0 /
  `sha256:ea301ab8019a…`；`rpc-validator-freeze.json`
  `sha256:b7ea5925a559…`；modeling freeze 35 modules 更新
  （`sha256:648504af725f…`，`RegionRefV2.designHash` additive）；contract bundle
  `--mode ci` **PASS**、`--mode release` **FAIL（`source.dirty`）**
- **Compatibility**: legacy `regions`/`regionIndex`/默认语义逐字不变；v2 缺省仍
  全部 stored regions；legacy 行携带 `regionRefs` 稳定拒收；unknown-key/缺 pin/
  重复/混合/非法 ID 稳定拒收；无 area/index/nearest 回退；默认 off
  （`SKETCH_V2_FEATURE_CONSUME=off`）
- **Evidence**: shared 61 files/2152 tests PASS；web 242 files/4303 tests PASS；
  私有 4617 pass +1 expected +24 skipped；隔离真栈 291xx **70 checks/0 fail**
  （默认全选 10π vs 单 ref 5π、stale signature/未知 RegionId 零写、cold reopen +
  经原始特征冷依赖重建均精确复现；真实 worker solver + ACIS 质量属性）；
  无视觉/live、v2 revolve/edit Web 仍 fail-closed、无能力/发布
- **Rollback**: 回退字段/严格 parser/freeze/bundle 同批；无数据迁移；无 schema
  变更；未产品启用故无用户路径影响；不得单改 hash
- **Security/license/HITL**: 无许可/内核边界变化；无不可逆操作；默认 off、
  失败零写；产品启用需另立 CCB
- **Decision**: 未决策；无签字；仅记录工作树实现与证据
- **Links**: `C3-V2-REGION-REF-SELECTION-EVIDENCE-2026-12-09.md`（历史引用：`./C3-V2-REGION-REF-SELECTION-EVIDENCE-2026-12-09.md`）、
  [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)

### CCB-20261209-004 — C3 v2 Hole 稳定孔位 positionRefsV2 additive（同 1.90.0 列车）

- **Status**: Proposed / owner-directed implementation（工作树；**CCB/ARB 未签字**；
  未 commit/push/release；未产品启用）
- **Requester**: P1 Architecture/Platform（C3 hole 位置切片）
- **Owner**: shared contract owner + 私有 backend owner + web owner
- **Approver**: 待定的非 requester P1 契约 owner；additive 但扩大 wire 接受面，
  仍须 CCB 记录；不虚构签字
- **Repos**: public / private-backend（仓外，默认 off）
- **Contract surface**: Feature RPC **1.90.0 同列车，不二次 bump、不改握手**；
  `HoleParams` 增 optional `positionRefsV2`（`HolePositionRefV2`：显式
  `kind:"point"|"vertex"`、canonical `sketchId`/`entityId`、vertex 行必填 canonical
  `vertexId`、可选结构 `role` 匹配）；与 legacy `pointIds`/`vertexRefs` 互斥；
  非空/上限 256/位置身份唯一/同一 sketchId；仅 `paramsVersion=2` 草图行；
  `v2-fields.ts` 增 `parseHolePositionRefsV2` + `validateHolePositionRefsV2`；
  **不新增 RPC 方法**；不新增 modeling schema
- **Change type**: additive（optional field + strict validator）
- **Version bump**: Feature RPC **1.90.0 不变**；`LubanRpcInterface` 1.1.0 不变；
  `LUBAN_IPC_INTERFACE_VERSION` 1.1.0 不变；`@luban-cad/shared` package semver
  1.0.0 不变
- **Dual release**: shared → backend → web 同批；**未配对发布**；旧 1.89 web 可被
  1.90 backend 服务；1.89 backend 不能服务 1.90 web
- **Freeze matrix update**: `contract-freeze.json` Feature 1.90.0 /
  `sha256:4fa0fd5e8447…`；`rpc-validator-freeze.json`
  `sha256:7843d8e58d76…`；modeling freeze 35 modules 未变
  （`sha256:648504af725f…`）；contract bundle `--mode ci` **PASS**、
  `--mode release` **FAIL（`source.dirty`）**
- **Compatibility**: legacy `pointIds`/`vertexRefs`/默认全部 point 语义逐字不变；
  legacy 行携带 `positionRefsV2` 稳定拒收；v2 行缺 refs / 携带 legacy refs 稳定
  拒收；unknown-key/重复/混合 sketch/非法 ID/vertex 缺 vertexId/role 不匹配稳定
  拒收；无数字 id/坐标/nearest 回退；默认 off（`SKETCH_V2_FEATURE_CONSUME=off`）
- **Evidence**: shared 61 files/2161 tests PASS；私有全量 4625 pass +1 expected
  +24 skipped；隔离真栈 291xx **45 checks/0 fail**（板 500 mm³、3 孔 throughAll
  452.8784513≈500−15π、updateParams d2.5 426.3725802≈500−23.4375π、cold reopen +
  冷依赖重建精确复现；off/under/unknown/stale/legacy-ref 零写负例；真实 worker
  solver + ACIS 质量属性）；无 Web HoleDialog、无能力/发布
- **Rollback**: 回退字段/严格 parser/freeze/bundle 同批；无数据迁移；无 schema
  变更；未产品启用故无用户路径影响；不得单改 hash
- **Security/license/HITL**: 无许可/内核边界变化；无不可逆操作；默认 off、
  失败零写；产品启用需另立 CCB
- **Decision**: 未决策；无签字；仅记录工作树实现与证据
- **Links**: `C3-V2-HOLE-POSITIONS-EVIDENCE-2026-12-09.md`（历史引用：`./C3-V2-HOLE-POSITIONS-EVIDENCE-2026-12-09.md`）、
  [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)

- **Status**: Proposed / owner-directed implementation（工作树；**CCB/ARB 未签字**；
  未 commit/push/release；未产品启用）
- **Requester**: P1 Architecture/Platform（C3 loft/sweep v2 消费切片）
- **Owner**: shared contract owner + 私有 backend owner
- **Approver**: 待定非 requester P1 契约 owner；additive 但扩大 wire 接受面，须 CCB 记录
- **Repos**: public / private-backend（仓外，默认 off）
- **Contract surface**: Feature RPC **1.90.0 同列车，不二次 bump、不改握手**；
  `LoftParams.sketchIds` 变为 optional 且与 `sectionRefs?: readonly RegionRefV2[]`
  恰一（≥2、≤256、`(sketchId, regionId)` 唯一、同一 fully-pinned scope、允许
  同一草图多 region 作有序截面）；`SweepParams.profileRegionRefs`（恰 1 项、全 pin、
  仅 v2 轮廓行）与 `pathRefV2?: SweepPathRefV2`（canonical line，仅 v2 路径行）
  additive；legacy 字段语义逐字不变；`v2-fields.ts` 增 `parseLoftSectionRefsV2`/
  `validateLoftSectionFieldsV2`/`validateSweepProfileRegionRefsV2`/
  `parseSweepPathRefV2`/`validateSweepPathRefFieldsV2` + 新错误码；不新增 RPC 方法
- **Change type**: additive（optional fields + strict validators）
- **Version bump**: Feature RPC 1.90.0 不变；`LubanRpcInterface` 1.1.0、IPC 1.1.0、
  `@luban-cad/shared` semver 1.0.0 均不变
- **Dual release**: 未配对发布；1.89 backend 不能服务 1.90 web；1.90 backend 可服务
  1.89 web
- **Freeze matrix update**: `contract-freeze.json` `sha256:e6d77fd482eb…`；
  `rpc-validator-freeze.json` `sha256:36b7feb8f14d…`；modeling 35 modules 未变
  （`sha256:648504af725f…`）；bundle `--mode ci` PASS、`--mode release` FAIL（dirty）
- **Compatibility**: legacy `sketchIds`/`pathSketchId` 路径逐字不变；同给/都缺、
  stale pin、未知 RegionId、legacy 行携带 v2 字段稳定拒收；无面积/下标回退；
  默认 off（`SKETCH_V2_FEATURE_CONSUME=off`）
- **Evidence**: shared 61 files/2173 tests PASS；私有定向 95/95、私有全量 4634 pass
  +1 expected +24 skipped；隔离真栈 295xx/296xx **63 checks/0 fail**（sweep
  499.99999999999994≈500、loft 583.3333333333334≈1750/3、改顶面 999.9999999999999；
  stale/未知 pin 零写；cold reopen 精确）；无 Web loft/sweep UI
- **Rollback**: 字段/严格 parser/freeze/bundle 同批回退；无数据迁移/schema 变更；
  未产品启用故无用户路径影响
- **Security/license/HITL**: 无许可/内核边界变化；无不可逆操作；默认 off、失败零写；
  产品启用需另立 CCB
- **Decision**: 未决策；无签字；仅记录工作树实现与证据
- **Links**: `C3-V2-LOFT-SWEEP-PROFILE-EVIDENCE-2026-12-10.md`（历史引用：`./C3-V2-LOFT-SWEEP-PROFILE-EVIDENCE-2026-12-10.md`）、
  `AIRR-2026-12-C3-LOFT-SWEEP-V2-CONSUMPTION-DRAFT.md`（历史引用：`./AIRR-2026-12-C3-LOFT-SWEEP-V2-CONSUMPTION-DRAFT.md`）、
  [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)

- **Status**: Proposed / owner-directed implementation（工作树；**CCB/ARB 未签字**；
  未 commit/push/release；未产品启用）
- **Requester**: P1 Architecture/Platform（C3 extrude upToVertex v2 消费切片）
- **Owner**: shared contract owner + 私有 backend owner
- **Approver**: 待定非 requester P1 契约 owner；additive 但扩大 wire 接受面，须 CCB 记录
- **Repos**: public / private-backend（仓外，默认 off）
- **Contract surface**: Feature RPC **1.90.0 同列车，不二次 bump、不改握手**；
  `ExtrudeParams.endVertexRefV2?: ExtrudeVertexRefV2`（kind point|vertex、canonical
  `sketchId`/`entityId`、vertex 必填 `vertexId`、可选 role；point 行禁止
  vertexId/role）；仅 `endBound:"upToVertex"`、与 legacy `endVertexRef` 键级互斥、
  仅 v2 目标草图行；`v2-fields.ts` 增 `parseExtrudeEndVertexRefV2`/
  `validateExtrudeEndVertexRefFieldsV2` + 新错误码；不新增 RPC 方法
- **Change type**: additive（optional field + strict validator）
- **Version bump**: Feature RPC 1.90.0 不变；`LubanRpcInterface` 1.1.0、IPC 1.1.0、
  包 semver 1.0.0 均不变
- **Dual release**: 未配对发布；1.89 backend 不能服务 1.90 web；1.90 backend 可服务
  1.89 web
- **Freeze matrix update**: `contract-freeze.json` `sha256:b52bb10581b8…`；
  `rpc-validator-freeze.json` `sha256:82fbdfdc2f87…`；modeling 未变
  `sha256:648504af725f…`；bundle `--mode ci` PASS、release 仅 `source.dirty` FAIL
- **Compatibility**: legacy `endVertexRef` 路径逐字不变；双 ref/legacy 行携带 v2
  ref/v2 行缺 ref/endBound 不配/非 v2 目标/未知 ID/stale → 稳定拒收；无数字 id
  回退；默认 off（`SKETCH_V2_FEATURE_CONSUME=off`）
- **Evidence**: shared 62 files/2202 tests PASS；私有定向 83/83、全量 4639 pass
  +1 expected +24 skipped；隔离真栈 297xx **65 checks/0 fail**（500→800、
  负例零写、cold reopen 精确）；无 Web 拾取
- **Rollback**: 字段/parser/freeze/bundle 同批回退；无迁移/schema 变更；未产品启用
- **Security/license/HITL**: 无许可/内核边界变化；无不可逆操作；产品启用需 CCB
- **Decision**: 未决策；无签字；仅记录工作树实现与证据
- **Links**: `C3-V2-EXTRUDE-UPTOVERTEX-EVIDENCE-2026-12-10.md`（历史引用：`./C3-V2-EXTRUDE-UPTOVERTEX-EVIDENCE-2026-12-10.md`）、
  `AIRR-2026-12-C3-EXTRUDE-UPTOVERTEX-V2-CONSUMPTION-DRAFT.md`（历史引用：`./AIRR-2026-12-C3-EXTRUDE-UPTOVERTEX-V2-CONSUMPTION-DRAFT.md`）、
  [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)

- **Status**: Proposed / owner-directed implementation（工作树；**CCB/ARB 未签字**；
  未 commit/push/release；未产品启用）
- **Requester**: P1 Architecture/Platform（v2 草图删除生命周期切片）
- **Owner**: shared contract owner + 私有 backend owner
- **Approver**: 待定非 requester P1 契约 owner；**新增 RPC 方法**，须 CCB 记录
- **Repos**: public / private-backend（仓外，默认 off）
- **Contract surface**: Feature RPC **1.90.0 同列车新增单一方法**
  `deleteSketchV2`（严格 canonical `sketchId`、可选 `sketchElementId` 一致性、
  必填 `baseRevision`/`baseDesignHash`/`idempotencyKey`、可选 `workspaceId`/
  `workspaceKind`；unknown-key/accessor/非 plain 拒收；失败词表稳定；失败不携带
  删除 pins；`referrers` 仅 `referenced-by-feature` 去重限界 256）；gate
  `SKETCH_V2_DELETE` 仅精确 `on`；不新增 modeling schema
- **Change type**: additive（新 RPC 方法 + 严格 parser + 默认 off 实现）
- **Version bump**: Feature RPC 1.90.0 不变；`LubanRpcInterface` 1.1.0、IPC 1.1.0、
  包 semver 1.0.0 均不变
- **Dual release**: 未配对发布；1.89 backend 不能服务 1.90 web；1.90 backend 可服务
  1.89 web
- **Freeze matrix update**: `contract-freeze.json` `sha256:445e08ff5a0f…`；
  `rpc-validator-freeze.json` `sha256:9f4b8efa165f…`；modeling 未变
  `sha256:648504af725f…`；bundle `--mode ci` PASS、release 仅 `source.dirty` FAIL
- **Compatibility**: gate off 时 legacy `deleteSketch` 行为逐字不变；gate on 时
  legacy 对 v2 行稳定拒收 `sketch/delete-v2-required`；被引用草图 fail-closed
  （含 target-only `endVertexRef(V2)` 等结构引用）；journal-only 幂等（undo 后旧
  key 是新命令，Web 必须丢弃 key）
- **Evidence**: shared 63 files/2213 tests PASS；私有定向 30/30、全量 4709 pass
  +1 expected +24 skipped；隔离真栈 291xx **82 checks/0 fail**（零残留/幂等/
  undo/cold reopen/引用负例/legacy gate 拒收）；无 Web 接线
- **Rollback**: 方法/gate/parser/freeze/bundle 同批回退；无迁移/schema 变更；
  gate 默认 off 故无用户路径影响
- **Security/license/HITL**: 无许可/内核边界变化；删除属不可逆操作，gate on +
  Web 接线后必须 HITL（确认/referrers 诊断）；产品启用需 CCB
- **Decision**: 未决策；无签字；仅记录工作树实现与证据
- **Links**: `V2-SKETCH-DELETE-IMPLEMENTATION-EVIDENCE-2026-12-10.md`（历史引用：`./V2-SKETCH-DELETE-IMPLEMENTATION-EVIDENCE-2026-12-10.md`）、
  `V2-SKETCH-DELETE-LIFECYCLE-DESIGN-2026-12-10.md`（历史引用：`./V2-SKETCH-DELETE-LIFECYCLE-DESIGN-2026-12-10.md`）、
  [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)

- **Status**: Proposed / owner-directed implementation（工作树；**CCB/ARB 未签字**；
  未 commit/push/release；未产品启用）
- **Requester**: P1 Architecture/Platform（design unavailable 信封修复切片）
- **Owner**: shared contract owner + 私有 backend owner + web owner
- **Approver**: 待定非 requester P1 契约 owner；现有 DTO 形状 widening，须 CCB 记录
- **Repos**: public / private-backend（仓外，默认 off）/ web
- **Contract surface**: Feature RPC **1.90.0 同列车**；`SketchDesignReadUnavailable`
  由必填 `sketchId` 改为 `sketchId?` + 新 `sketchElementId?` **恰一**（canonical
  仍严格 `lbid_`；元素 id BIS 形状 `^0x[0-9a-f]{1,16}$`；双给/都缺拒收）；新增
  `isSketchElementIdRef`/`makeSketchDesignReadUnavailable`；不新增 RPC 方法
- **Change type**: additive（unavailable 信封形状 widening + 严格 parser）
- **Version bump**: Feature RPC 1.90.0 不变；LubanRpcInterface 1.1.0、IPC 1.1.0、
  包 semver 1.0.0 均不变
- **Dual release**: 未配对发布；1.89 backend 不能服务 1.90 web；1.90 backend 可服务
  1.89 web
- **Freeze matrix update**: contract `sha256:fc138c4afb6b…`；rpc-validator
  `sha256:e21d62341094…`；modeling 未变 `sha256:648504af725f…`；bundle `--mode ci`
  PASS、release 仅 `source.dirty` FAIL
- **Compatibility**: canonical 路径逐字不变；元素 id 寻址现在返回契约合法信封；
  W-16 对 legacy 行分类为 legacy；已删除 v2 以元素 id 寻址与 legacy 同形（均
  `sketchElementId`+`sketch/not-v2`，区分需命名账本 tombstone，另立 ADR）；
  自由文本引用仍 `rpc-v2/invalid-id` fail-closed
- **Evidence**: shared 63 files/2218 tests PASS；私有定向 49/49；Web 定向 196、
  全量 244 files/4446 tests PASS；无真栈 e2e
- **Rollback**: DTO/parser/私有/Web/freeze/bundle 同批回退；无迁移/schema 变更；
  默认 off 故无用户路径影响
- **Security/license/HITL**: 无许可/内核边界变化；无不可逆操作；产品启用需 CCB
- **Decision**: 未决策；无签字；仅记录工作树实现与证据
- **Links**: `V2-SKETCH-DESIGN-UNAVAILABLE-ENVELOPE-FIX-EVIDENCE-2026-12-10.md`（历史引用：`./V2-SKETCH-DESIGN-UNAVAILABLE-ENVELOPE-FIX-EVIDENCE-2026-12-10.md`）、
  [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)

- **Status**: Proposed / owner-directed implementation（工作树；**CCB/ARB 未签字**；
  未 commit/push/release；未产品启用）
- **Requester**: P1 Architecture/Platform（v2 尺寸表达式 Phase A 切片）
- **Owner**: shared contract owner + 私有 backend owner
- **Approver**: 待定非 requester P1 契约 owner；additive 但改 modeling design 面，
  须 CCB 记录
- **Repos**: public / private-backend（仓外，默认 off）
- **Contract surface**: Feature RPC **1.90.0 同列车**；
  `SketchDimensionConstraint.expression?: PersistedExpression`（nominal 仍为求值
  快照、进 designHash；11 子族域门）；`updateConstraintDimension.expression`
  三态（缺省保持/null 清除/对象设置；设置需 driving 且同 op nominal）；新纯
  helper `sketch-dimension-expression.ts` 复用 v1 表达式求值；私有 gate
  `SKETCH_V2_DIMENSION_EXPRESSION=off|shadow|enforce`；`updateVariables` 不传播、
  整体拒收可能漂移；不新增 RPC 方法
- **Change type**: additive（optional field + 严格 parser + 默认 off 求值）
- **Version bump**: Feature RPC 1.90.0 不变；LubanRpcInterface 1.1.0、IPC 1.1.0、
  包 semver 1.0.0 均不变
- **Dual release**: 未配对发布；1.89 backend 不能服务 1.90 web；1.90 backend 可服务
  1.89 web
- **Freeze matrix update**: contract `sha256:7ac34ebd9854…`；rpc-validator
  `sha256:999a686d38be…`；modeling `sha256:1107c3542b1a…`（36 modules）；bundle
  `--mode ci` PASS、release 仅 `source.dirty` FAIL
- **Compatibility**: 无 expression 的 v2 design/更新逐字不变；expression 需
  driving；数值编辑不显式清除 → 稳定拒收；变量变更守卫；无表达式时变量路径不变
- **Evidence**: shared 64 files/2241 tests PASS；私有定向 394 PASS；真实 worker
  `#len=10` → 10×10 → 1 Region/area≈100；无 Web 输入/真栈 Hub/MS
- **Rollback**: 字段/parser/求值/gate/freeze/bundle 同批回退；无迁移；gate 默认 off
- **Security/license/HITL**: 无许可/内核边界变化；无不可逆操作；产品启用需 CCB
- **Decision**: 未决策；无签字；仅记录工作树实现与证据
- **Links**: `V2-SKETCH-DIMENSION-EXPRESSIONS-PHASE-A-EVIDENCE-2026-12-10.md`（历史引用：`./V2-SKETCH-DIMENSION-EXPRESSIONS-PHASE-A-EVIDENCE-2026-12-10.md`）、
  `V2-SKETCH-DIMENSIONS-EXPRESSIONS-DESIGN-2026-12-10.md`（历史引用：`./V2-SKETCH-DIMENSIONS-EXPRESSIONS-DESIGN-2026-12-10.md`）、
  [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)

- **Status**: Proposed / owner-directed implementation（工作树；**CCB/ARB 未签字**；
  未 commit/push/release；未产品启用）
- **Requester**: P1 Architecture/Platform（relations shared 契约骨架/Mirror 切片）
- **Owner**: shared contract owner + 私有 backend owner
- **Approver**: 待定非 requester P1 契约 owner；modeling design widening，须 CCB 记录
- **Repos**: public（本切片仅 shared；私有/Web 后续）
- **Contract surface**: Feature RPC **1.90.0 同列车**；
  `SketchDefinitionV2.editRelations?` additive（mirror/linearPattern/
  circularPattern 已实现展开；slot 类型保留 fail-closed）；`origin:"relation"`；
  实例账本；RPC additive `createRelation/updateRelation/deleteRelation/
  skipRelationInstance` + `idMap.kind:"relation"`；不新增 RPC 方法
- **Change type**: additive（design schema/RPC ops 类型 + 严格 parser；默认 off）
- **Version bump**: Feature RPC 1.90.0 不变；其余版本不变
- **Dual release**: 未配对发布；旧严格 parser 拒收新数据（intended fail-closed）
- **Freeze matrix update**: contract `sha256:1532c2a4b5f8…`；rpc-validator
  `sha256:b0abdfaefcc4…`；modeling `sha256:31ee40ec4a84…`（37 modules）；bundle
  `--mode ci` PASS、release 仅 `source.dirty` FAIL
- **Compatibility**: 无 relation 的 design/无新 op 的旧客户端不变；relation-free
  designHash 不漂移；关系数据被旧严格 parser 拒收（fail-closed）；嵌套/外部/
  unsupported kind/pattern 缺槽/越界稳定拒收
- **Evidence**: shared 70 files/**2428** tests PASS（Mirror 2407 + pattern +21）；
  无私有/Web Pattern/RPC handler/真栈
- **Rollback**: schema/ops/parser/freeze/bundle 同批回退；无迁移；默认 off 无用户路径
- **Security/license/HITL**: 无许可/内核边界变化；无不可逆操作；产品启用需 CCB
- **Decision**: 未决策；无签字；仅记录工作树实现与证据
- **Links**: `R-SKETCH-RELATIONS-SHARED-MIRROR-EVIDENCE-2026-12-10.md`（历史引用：`./R-SKETCH-RELATIONS-SHARED-MIRROR-EVIDENCE-2026-12-10.md`）、
  `R-SKETCH-RELATIONS-PATTERN-SHARED-EVIDENCE-2026-12-10.md`（历史引用：`./R-SKETCH-RELATIONS-PATTERN-SHARED-EVIDENCE-2026-12-10.md`）、
  [`ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`](./ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md)、
  [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)

### CCB-20261211-001 — AF-2 1.91.0 `getHistoryTree` 只读历史树（default off）

- **Status**: Approved（CCB/ARB signed by chenjinxian 2026-12-11；
  solo-project exception EXCEPTIONS X-35；实现仍在工作树 default-off、未
  commit；未 Shipped/未发布/未启用；W3 隔离真栈 PASS 40 checks，
  disabled/零写/授权/旧方法兼容，typed rows 未证明）
- **Requester**: P1 Architecture/Platform（AF-2 架构一致性切片）
- **Owner**: shared contract owner + 私有 backend owner（角色级）+ web owner
- **Approver**: `chenjinxian`（P1 契约 owner）— 2026-12-11 **SIGNED**（CCB
  Approver）；ARB 同由 `chenjinxian` 2026-12-11 **SIGNED**；单人项目例外
  （EXCEPTIONS X-35）覆盖 requester/approver 同一人；不得作为多人项目
  自批先例
- **Repos**: public（shared 最小读面 + web default-off hook）；private-backend
  （default-off 外壳；公共仓不写私有路径/源码）
- **Contract surface**: `LubanFeatureRpcInterface.interfaceVersion` **1.90.0 →
  1.91.0**；唯一 additive 只读方法 `getHistoryTree(iModelKey: string,
  partStudioId?: string): Promise<HistoryTreeReadResultV1>`；
  `packages/shared/src/modeling/index.ts` 导出最小读面（`HistoryTreeReadResultV1`
  等类型/常量/`build`/`validate` 及必要传递类型闭包）；`getFeatureTree`
  返回形状与语义逐字不变；无 params/schema/REST/IPC 变更；web 侧
  `VITE_HISTORY_TREE_READ_MODE=off|shadow|enforce`（缺省 off），不接产品树
- **Change type**: additive（新只读方法 + 最小类型导出；default off/fail-closed）
- **Version bump**: `interfaceVersion` 1.90.0 → 1.91.0；`@luban-cad/shared`
  semver 1.0.0 不变（包版本与接口版本对齐机制仍未建立，属 Owner 决策）；
  无 `paramVersion`/schema/manifest/`LUBAN_IPC_INTERFACE_VERSION` bump
- **Dual release**: 未配对发布。1.91 backend 可服务 1.90 web（旧方法逐字兼容）；
  1.90 backend 不能服务 1.91 web，必须显式握手失败而非静默空树；R2 精确版本门
  未实现、未宣称
- **Freeze matrix update**: `contract-freeze.json` 1.91.0
  `sha256:15a8fd649b97…`；`modeling-contract-freeze.json` 40 modules
  `sha256:211b8151c39b…`；`rpc-validator-freeze.json` 不变
  `sha256:b0abdfaefcc4…`；`v1-freeze.json` surface `sha256:7a8b2d01de08…`；
  `contract-bundle.json` 1.91.0，`--mode ci` PASS（`source.dirty=true`），
  release 模式拒绝
- **Compatibility**: `getFeatureTree` 与旧客户端逐字不变；未知值/缺方法
  fail-closed；无数据迁移；IT-1 草图无 legacy owner、IT-2 orderKey 非唯一全序、
  IT-3 legacy-only 无 canonical base 三项首切片均 disabled/fail-closed，不返回
  空树、不伪造 `revision`/`rowsHash`/rows/legacyRows
- **Evidence**: shared **74 files / 2573 tests PASS**（含 AF-2 141 定向）；
  web hook **24/24 PASS**（jsdom）；freeze/bundle 五个 checker exit 0；
  私有 backend W2 default-off 定向 **131 tests PASS**（子代理报告值，公共仓
  不可独立复现）；**W3 隔离真栈 PASS（40 checks / 0 failures，报告值）**：
  disabled/unavailable、零写、授权、注册、`getFeatureTree` 逐字兼容；
  **W4 隔离真栈 e2e PASS（off/shadow/on；报告值 + Playwright JSON 复核）**：
  面板零渲染、`history/read-disabled`/`history/read-unavailable` +
  `canonical-history-base-unavailable`、零写、产品树单源；
  typed rows/`legacyRows`/base 未证明，1.91 web + 1.90 backend 握手失败
  未证明；无产品/发布证据
- **Rollback**: 同批回退 1.91 bump、`getHistoryTree` 声明、最小读面导出、
  web hook 与私有 default-off 外壳；`getFeatureTree`/v1 产品路径不受影响；
  无迁移、不改写历史数据
- **Security/license/HITL**: 读路径走既有 `feature.read` 授权；零写、无
  rebuild/几何求值；无许可/内核边界变化；无破坏性操作
- **Decision**: 2026-12-11；CCB Approver `chenjinxian` — **SIGNED**；ARB
  `chenjinxian` — **SIGNED**（单人项目例外 EXCEPTIONS X-35）；Owner
  `chenjinxian` — **RECORDED**（W1 方向 + 六项方向/W4 诊断与真栈范围）；
  Release Owner — **N/A（无 release）**。批准为 additive 只读契约变更，
  **不是 release、不是产品启用、不是 G2 冻结、不是能力 full**；实现仍在
  工作树 default-off、未 commit、未 Shipped；配对发布由 Release Owner
  另行执行
- **签署时登记的后续实现/登记事项**（2026-12-11 已随记录签署；以下条目保留签署时建议/确认细节，不再表示“未批准”，也不新增未记录决定）：
  1. **失败表达**：1.91 方法签名是 success-only `HistoryTreeReadResultV1`，
     disabled/unavailable 以 typed RPC error 表达（W2/W3 已证明稳定）。
     建议 1.91 保持该形态，不新增 failure envelope；若 CCB 要求信封，应作为
     后续 additive 提案重新走 freeze，不得在 1.91 内暗改 DTO。
  2. **稳定码词表**：确认 `history/read-disabled`、
     `history/read-unavailable`、`canonical-history-base-unavailable` 的
     最终字面量、fatal/非致命边界与面向旧客户端的呈现；建议本波冻结为三码。
  3. **最小导出面**：确认 `buildHistoryTreeReadResultV1`/
     `validateHistoryTreeReadResultV1` 是否保留在公共读面（web 严格校验需要
     validate；build 供 backend/测试）；parser/legacy 投影实现不导出。
  4. **版本语义**：包 semver `1.0.0` 与 `interfaceVersion` 1.91.0 继续不
     对齐并登记，还是引入包 semver 对齐列车；建议本波维持不对齐（改动会
     影响依赖范围与配对发布）。
  5. **旧客户端握手**：1.90 backend 无该方法时，1.91 web 的
     handshake-incompatible 显式状态是否可接受；建议接受，不新增 capability
     probe（新契约另立提案）。
  6. **web 读侧暴露范围**：W4 真栈 e2e 的前置是 CCB 批准 web 读侧暴露；
     建议本波仅批准 default-off hook/诊断，不批准产品树接线或 UI 入口。
- **Links**: [`AF-2-ARCHITECTURE-CONFORMANCE-AIRR-2026-12-11.md`](./AF-2-ARCHITECTURE-CONFORMANCE-AIRR-2026-12-11.md)、
  `AF-2-HISTORY-TREE-BACKEND-INTEGRATION-PLAN-2026-12-11.md`（历史引用：`./AF-2-HISTORY-TREE-BACKEND-INTEGRATION-PLAN-2026-12-11.md`）、
  `AF-2-W1-OWNER-DECISION-2026-12-11.md`（历史引用：`./AF-2-W1-OWNER-DECISION-2026-12-11.md`）、
  `AF-2-IMPLEMENTATION-EVIDENCE-2026-12-11.md`（历史引用：`./AF-2-IMPLEMENTATION-EVIDENCE-2026-12-11.md`）、
  [`CCB-20261211-001-DECISION-RECORD-2026-12-11.md`](./CCB-20261211-001-DECISION-RECORD-2026-12-11.md)（Signed/Approved 2026-12-11；非发布/非启用）、
  `AF-2-BLITE-OWNER-DECISION-2026-12-11.md`（历史引用：`./AF-2-BLITE-OWNER-DECISION-2026-12-11.md`）（B-lite Owner 决策；非 CCB/ARB 签字）、
  [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)

### CCB-20261211-002 — AF-2 B-lite 私有 iModel schema 1.0.6 additive（default off）

- **Status**: Approved（CCB/ARB signed by chenjinxian 2026-12-11；
  solo-project exception EXCEPTIONS X-36；私有仓 working-tree default-off；
  未 commit/未 Shipped/未发布/未启用；无回填/迁移）
- **Requester**: P1 Architecture/Platform（AF-2 typed rows B-lite）
- **Owner**: shared/contract owner + 私有 backend owner（角色级）
- **Approver**: `chenjinxian`（P1 契约 owner）— 2026-12-11 **SIGNED**
  （CCB Approver）；ARB 同由 `chenjinxian` **SIGNED**（X-36）；不得作为
  多人项目自批先例
- **Repos**: private-backend（私有 iModel schema/投影；公共仓不写私有路径/
  源码）；public（仅类别级决策/证据）
- **Contract surface**: 私有 iModel schema **1.0.5 → 1.0.6 additive**：
  `HistoryRowProjection`（Feature 行 aspect）、`HistoryProjectionState`
  （Part Studio 分区 aspect）及 owning relationships；持久
  `historyPosition`/revision/journalSeq/rowsHash 与 definition pin；私有
  flags `HISTORY_PROJECTION_MODE=off`（默认）、
  `HISTORY_PROJECTION_V106_ENABLED`；读 `HISTORY_TREE_READ_MODE=off`
  （默认）；**无公共 shared/RPC/wire DTO/错误码变更**；旧
  `getFeatureTree`/`getVariables` 不变
- **Change type**: additive（私有 schema；default off；无回填）
- **Version bump**: 私有 iModel schema 1.0.5 → 1.0.6；公共
  `interfaceVersion` 1.91.0、package semver 1.0.0、paramVersion/schema/
  REST/IPC 不变
- **Dual release**: 未配对发布；私有 schema/实现 default-off；1.0.6 目标需
  显式 flag；无 release
- **Freeze matrix update**: 公共 contract/modeling/rpc-validator/v1/bundle
  不变（无公共契约变更）；私有 schema 由私有 ADR/ARB 记录；公共仓只登记
  类别级结论
- **Compatibility**: 既有文档无投影 → fail-closed
  （`canonical-history-base-unavailable`）；无回填/迁移；旧方法逐字兼容；
  1.91/1.90 RPC 面不变；新 cPlane 行经 Naming 分配 FeatureInstanceId
  （既有行 0 分配）；mixed = canonical feature + 显式 legacy sketch
- **Evidence**: 私有 tsc 新进程 **exit 0 / 0 errors**；AF-2
  定向 30 tests；私有全量 4806 passed/1 expected fail/24 skipped/0 failed；
  隔离真栈 typed 39 checks + mixed 41 checks + legacy-only 25 checks
  （零写/授权/旧方法/1.90 client）；**feature 插入 undo/redo 单调已在
  StandaloneDb 验证（revision/journalSeq 2→3→4；rowsHash A→B→A），但
  未单独在真栈 wire 上证明；服务侧 JSON ledger 为 interim，正式 ledger
  schema/崩溃恢复窗口未完成**；详见
  `AF-2-BLITE-IMPLEMENTATION-EVIDENCE-2026-12-11.md`（历史引用：`./AF-2-BLITE-IMPLEMENTATION-EVIDENCE-2026-12-11.md`）
  （类别级；公共仓不可独立复现）
- **Rollback**: flag off / 删除投影模块；additive schema forward-fix；
  不批量改写/不删历史；无回填
- **Security/license/HITL**: `feature.read` 授权；读零写；无 native/许可
  变化；无迁移/破坏性操作
- **Decision**: 2026-12-11；CCB Approver `chenjinxian` — SIGNED；ARB
  `chenjinxian` — SIGNED（X-36）；Owner `chenjinxian` — RECORDED；
  Release Owner N/A；未发布/未启用
- **Links**: `AF-2-BLITE-OWNER-DECISION-2026-12-11.md`（历史引用：`./AF-2-BLITE-OWNER-DECISION-2026-12-11.md`）、
  `AF-2-BLITE-IMPLEMENTATION-EVIDENCE-2026-12-11.md`（历史引用：`./AF-2-BLITE-IMPLEMENTATION-EVIDENCE-2026-12-11.md`）、
  [`AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md`](./AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md)、
  `AF-2-TYPED-ROWS-C-SHADOW-EVIDENCE-2026-12-11.md`（历史引用：`./AF-2-TYPED-ROWS-C-SHADOW-EVIDENCE-2026-12-11.md`）、
  [`EXCEPTIONS.md`](./EXCEPTIONS.md) X-36

### CCB-20261211-003 — AF-2 shared 1.92 additive sketch owner/ports/input 边（default off）

- **Status**: Approved（CCB/ARB signed by `chenjinxian` 2026-12-11；
  solo-project exception X-37；default off/test-only；shared 1.92 已导出
  （1.92.0；V192 类型/validator；1.91 不变）；web richer V2 完成
  （263 files/4772 tests）；私有 backend 1.92/1.0.7 映射完成（93 tests、
  全量 4847、真栈 V2 42 checks；单 sketch/region/feature 限制）；
  未 commit/未发布/未启用/未迁移/未回填）
- **Requester**: P1 Architecture/Platform（AF-2 后续完成切片；Owner
  2026-12-11 “全部批准”指令）
- **Owner**: shared contract owner + 私有 backend owner（角色级）+ web owner
- **Approver**: `chenjinxian`（P1 契约 owner）— 2026-12-11 **SIGNED**
  （CCB Approver）；ARB 同由 `chenjinxian` **SIGNED**（X-37）；单人项目
  例外覆盖 requester/approver 同一人；不得作为多人项目自批先例
- **Repos**: public（shared 1.92 导出/validator/freeze 已实现；web union
  适配进行中）；private-backend（仓外，1.92 映射进行中，default off；不写
  私有路径/源码/证据）
- **Contract surface**:
  - `LubanFeatureRpcInterface.interfaceVersion` **1.91.0 → 1.92.0**
    （additive 列车；`getHistoryTree` 方法名不变，返回类型扩宽为
    `HistoryTreeReadResultV1 | HistorySketchTreeReadResultV192`；
    纯 feature/legacy 数据仍为 1.91 形状）；
  - **新增** shared 模块 `history-sketch-owner-v192.ts` 导出面（不修改
    1.91 `HistoryRow`/`HistoryPortV1`/`HistoryTreeReadResultV1`）：
    `HistoryRowV192`/`HistoryRowInputRefV192`/`HistoryRowOutputRefV192`/
    `SketchOutputRefV1`/`SketchSourceRegionRefV1`/`HistoryPortV192`/
    `HistorySketchTreeReadResultV192` 及严格 parser/validator/常量；
  - **独立品牌 `SketchOutputRevision`**（不复用 feature `OutputRevision`）；
  - 错误码命名空间 **`history/sketch-*`**（最终词表待 CCB）；
  - sketch 端口 owner kind `'sketchId'`、kind 词表
    `region/curve/wire/point`、cardinality `{0,null}`、无 `main`；
  - 新 schema 常量 **`map-history-sketch-owner/1`** +
    `history-tree-read/2`；`history-tree-read/1` 语义不变；
  - **Gap 修正（D-GAP-1）**：V2 envelope 补 `base`/`legacyRows`/
    `deferredRows`/`diagnostics`/`display`/`source`，与 V1 对齐；
  - **私有 1.0.7（D-GAP-2）**：授权 additive schema 承载 canonical sketch
    行/端口/input 与持久 `historyPosition`；default off、无回填；私有
    ADR/CCB 记录；不改公共契约；
  - `getFeatureTree` 返回形状/语义逐字不变；无 params/schema/REST/IPC
    变更；`HISTORY_TREE_READ_MODE=off` 默认不变
- **Change type**: additive（optional fields/新 discriminated variant +
  严格 validator；default off；无迁移）
- **Version bump**: Feature RPC 1.91.0 → **1.92.0**；`@luban-cad/shared`
  package semver 1.0.0 不变（包版本与接口版本对齐机制仍未建立，属 Owner
  决策）；`LubanRpcInterface` 1.1.0、`LUBAN_IPC_INTERFACE_VERSION` 1.1.0、
  `paramVersion`/iModel schema/manifest 不变；私有 BIS schema 若需扩展
  另立私有 ADR/CCB 记录（不在本条内批准）
- **Dual release**: shared → backend → web 同批；**未配对/未发布**；
  1.92 backend 可服务 1.91 web 的旧方法/旧数据（1.91 web 不调用新面）；
  1.91 backend 不能服务 1.92 web 的新面（握手/未知值显式 fail-closed，
  无静默回退）；R2 精确版本门未实现、未宣称
- **Freeze matrix update**: 已由官方脚本机械更新
  `contract-freeze.json`（1.92.0，`sha256:e12ab768dd65…`）、
  `modeling-contract-freeze.json`（41 modules；V2 envelope 修正后
  `sha256:33b61c222b6d…`）、`contract-bundle.json`（1.92.0，
  `source.dirty=true`）；`rpc-validator-freeze.json`/`v1-freeze.json`
  不变；五个 checker 非 `--update` exit 0；bundle release 模式仍因 dirty
  拒绝。**机械更新不构成 CCB/ARB 签收或正式冻结。**
- **Compatibility**: 旧 1.91 严格 parser 对 `sketchId`/sketch 端口 kind/
  sketch output variant 以 `history/unknown-key`/
  `history-schema/invalid-port`/`history/invalid-row-kind` 等稳定拒收，
  **不静默丢弃 sketch 行、不返回部分树、不把 legacy 行混入 canonical
  rows**；新 1.92 parser 对旧 feature-only canonical + 显式 legacy sketch
  数据逐字兼容；缺 `sketchId` 的 canonical sketch 行 fail-closed（无读时
  合成、无 stableId 映射）；legacy 草图仍 `LegacyHistoryRowV1`；
  legacy-only 仍 `canonical-history-base-unavailable`；无迁移/回填；
  未知 owner/kind/schemaVersion fail-closed
- **Evidence（当前）**：shared build/test:types 通过；shared 全量
  **75 files / 2637 tests**（v192 64；V2 envelope base/deferred/legacy/
  display/diagnostics/source 修正）；1.91 旧数据/旧 V1 读结果逐字
  兼容，V1 结果喂 V2 parser 稳定拒收；freeze/bundle 五 checker exit 0；
  feature-manifest anchor/ledger 已更新到 1.92.0 并通过 consistency/
  ledger verify。**私有 backend 1.92 映射与 web union 适配进行中，
  未跑 1.92 真栈；不得以 E1 冒充 E3；未配对发布。**
- **Rollback**: 独立 flag default off；回退 1.92 bump/新类型/validator/
  新 schema 常量/私有映射/freeze-bundle 同批；无数据迁移/回填、不删除/
  不改写历史；旧文档仍按 1.91 语义读取；不得只手改 hash
- **Security/license/HITL**: 读路径沿用 `feature.read` 授权、零写、
  无 rebuild/几何求值；无 ACIS/TrueForm/绳墨/libslvs/native 变更；无
  破坏性操作/迁移；无 HITL 触发面（default off、无产品入口）
- **Decision**: 2026-12-11；CCB Approver `chenjinxian` — SIGNED；ARB
  `chenjinxian` — SIGNED（X-37）；Owner `chenjinxian` — RECORDED；
  Release Owner N/A（无 release）。签署只批准 default-off additive
  契约/实现范围，不构成发布、产品启用、回填/迁移或 Gate 变化。
- **Links**: [`AIRR-AF-2-SKETCH-OWNER-1.92-2026-12-11.md`](./AIRR-AF-2-SKETCH-OWNER-1.92-2026-12-11.md)、
  `AF-2-SKETCH-OWNER-1.92-EXPORT-OWNER-DECISION-2026-12-11.md`（历史引用：`./AF-2-SKETCH-OWNER-1.92-EXPORT-OWNER-DECISION-2026-12-11.md`）、
  `AF-2-SKETCH-OWNER-1.92-GAP-OWNER-DECISION-2026-12-11.md`（历史引用：`./AF-2-SKETCH-OWNER-1.92-GAP-OWNER-DECISION-2026-12-11.md`）、
  `AF-2-SKETCH-OWNER-1.92-INTERNAL-EVIDENCE-2026-12-11.md`（历史引用：`./AF-2-SKETCH-OWNER-1.92-INTERNAL-EVIDENCE-2026-12-11.md`）、
  `AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`（历史引用：`./AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`）、
  [`AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md`](./AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md)、
  `AF-2-BLITE-OWNER-DECISION-2026-12-11.md`（历史引用：`./AF-2-BLITE-OWNER-DECISION-2026-12-11.md`）、
  `AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`（历史引用：`./AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`）、
  [`AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md`](./AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md)、
  [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)

---

### CCB-20261211-004 — AF-2 R2 精确版本门（读侧版本投影；default off）

- **Status**: Approved（CCB/ARB signed by `chenjinxian` 2026-12-11；
  solo-project exception X-38；R2 **default-off 已实现并报告类别级证据**
  （tsc 新进程 exit 0/0 errors；53 tests/4831/真栈 46 checks）；
  未 commit/push/release；未产品启用；无 shared 版本 bump）
- **Requester**: P1 Architecture/Platform（AF-2 后续完成切片；Owner
  2026-12-11 “全部批准”指令第 3 项）
- **Owner**: shared contract owner + 私有 backend owner（角色级）+ web owner
- **Approver**: `chenjinxian`（P1 契约 owner）— 2026-12-11 **SIGNED**
  （CCB Approver）；ARB 同由 `chenjinxian` **SIGNED**（X-38）；单人项目
  例外覆盖 requester/approver 同一人；不得作为多人项目自批先例
- **Repos**: public（仅文档/AIRR/本板；本切片无代码）；
  private-backend（仓外，default off 实现；不写私有路径/源码/证据）；
  web（无强制变更；验证可用声明 1.90.0 的 RPC 客户端，或后续登记
  完整旧 web 夹具）
- **Contract surface**:
  - **不新增 RPC 方法、不改方法签名、不 bump
    `LubanFeatureRpcInterface.interfaceVersion`**（工作树 1.91.0 保持）；
  - `LubanFeatureRpcInterface` 已有方法（如 `getFeatureTree`/`getSketch`/
    `listSketches`/`getBodies`/`listPartStudios`）的**读响应面**按客户端
    声明版本做字段/DTO variant 投影；旧字段形状/语义逐字不变；
  - 投影映射表为可审查的版本化产物；初版可仅存在私有 backend；若需要
    shared 导出常量/类型/validator/错误码，则另立 CCB（不预设随 1.92
    列车）；
  - `getHistoryTree`/`HistoryTreeReadResultV1`、`getFeatureTree` 语义、
    `HISTORY_TREE_READ_MODE=off`/`VITE_HISTORY_TREE_READ_MODE` 默认、
    params/schema/REST/IPC 均不变；
  - 候选失败/日志码（**未冻结，CCB 决定**）：
    `rpc-version-gate/unsupported-client-version`、
    `rpc-version-gate/projection-unavailable`
- **Change type**: behavioral（读侧精确版本门；`off` 时零行为变化；
  `shadow` 仅观测；`enforce` 实际投影；无 wire DTO 增删，除对旧客户端的
  显式省略/typed 失败外不改变成功面）
- **Version bump**: 无。`interfaceVersion` 1.91.0 保持（本门不需 bump）；
  package semver 1.0.0、`LubanRpcInterface` 1.1.0、
  `LUBAN_IPC_INTERFACE_VERSION` 1.1.0、`paramVersion`/schema/manifest
  不变；若实现需要 shared 面导出，另立 CCB 并决定版本列车
- **Dual release**: shared → backend → web 同批；配对发布不能替代本门，
  本门也不能替代配对发布；1.91 backend 可服务 1.90 web 的握手方向仍在，
  精确字段保护由本门（enforce）提供；1.90 backend + 1.91 web 仍由握手
  拒绝（web 分类 `handshake-incompatible`）
- **Freeze matrix update**: 本门初版不改 shared/RPC 版本，故无
  `contract-freeze.json`/`contract-bundle.json` 更新；
  `INTERFACE-FREEZE-MATRIX.md` 的 R2 行在正式批准时更新（实现为
  default-off，未改 shared/RPC 版本）；若引入 shared 导出面，按 §10
  工具链同批更新；**本条未执行任何 shared/freeze 更新**
- **Compatibility**: `off` 字节级现状；`enforce` 仅对声明更旧版本的
  客户端省略其版本之后新增的键/不选择新 variant，旧字段逐字保留；未知/
  缺失/非法版本 fail-closed（typed 错误，不猜、不返回空成功）；**不做
  入站 strip、不做静默 v1 写、不做有损降级**（CC-1）；1.91 DTO 不变；
  无迁移/无回填；旧文档不受影响
- **Evidence（实现后类别级报告值；tsc 新进程已复核）**：
  - E0：新进程 tsc **exit 0/0 errors**（已复核，语言服务报错为过期索引）。
  - E1：R2 定向 **3 files / 53 tests**；私有全量 **4831 passed /
    1 expected fail / 24 skipped / 0 failed**。
  - E3：隔离真栈 enforce **46 checks / 0 failures**：1.90 客户端旧方法与
    1.91 结果一致；1.86 无 1.86 后 additive 字段（R2+v2-fields 组合）；
    1.90 调 1.91 `getHistoryTree` 被拒（135168，无 rows/base）；畸形版本
    由 iTwin 握手中止；零写/ACL 不变。
  - 限制：shadow 未单独真栈；无真实 >1.91 DTO variant；完整 1.90 web
    应用未验证，仅声明 1.90.0 的 RPC 客户端；不得以 E1/E2 冒充 E3/E4。
- **Evidence plan（原始计划，已被上面的实现证据取代）**：E1 单测/契约；
  E2 私有定向；E3 隔离真栈（声明 1.90.0 的 RPC 客户端，最低证据）；
  E4 未开始；不得宣称完整 1.90 web 应用已验证
- **Rollback**: flag default off；回滚=关闭/移除门与映射；无数据迁移/
  回填、不删除/不改写历史；`off` 为基线；不得只手改 hash；不涉及
  freeze/bundle
- **Security/license/HITL**: 读路径沿用既有 `feature.read` 授权、零写、
  无 rebuild/几何求值；日志脱敏/限速；无 ACIS/TrueForm/绳墨/libslvs/
  native 变更；无破坏性操作/迁移；default off、无用户入口，无 HITL
  触发面
- **Decision**: 2026-12-11；CCB Approver `chenjinxian` — SIGNED；ARB
  `chenjinxian` — SIGNED（X-38）；Owner `chenjinxian` — RECORDED；
  Release Owner N/A（无 release）。签署只批准 default-off/可观测的
  R2 范围，不构成发布、产品启用或 Gate 变化；shadow 真栈仍待补。
- **Links**: [`AIRR-AF-2-R2-VERSION-GATE-2026-12-11.md`](./AIRR-AF-2-R2-VERSION-GATE-2026-12-11.md)、
  `AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`（历史引用：`./AF-2-COMPLETION-OWNER-DIRECTIVE-2026-12-11.md`）、
  [`CCB-20261211-001-DECISION-RECORD-2026-12-11.md`](./CCB-20261211-001-DECISION-RECORD-2026-12-11.md)、
  `AF-2-IMPLEMENTATION-EVIDENCE-2026-12-11.md`（历史引用：`./AF-2-IMPLEMENTATION-EVIDENCE-2026-12-11.md`）、
  [`ADR-MAP-16-rpc-v2-additive-fields-DRAFT.md`](./ADR-MAP-16-rpc-v2-additive-fields-DRAFT.md)、
  [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)

---

### CCB-20261212-001 — ADR-FREEZE-PACK：特征树/建模编辑 7 个 ADR 评审（Conditional Approved）

> **状态：Approved (Conditional) 2026-12-12；Owner/ARB/CCB 已由 chenjinxian 签署（X-39）。** Q1/E2-E3 证据与 Legal 许可结论仍待；未实现、未发布；条件见评审包。

- **评审包**：`ADR-FREEZE-REVIEW-PACKET-2026-12-12.md`。
- **对象**：`ADR-FT-01..07` + `ADR-FREEZE-PACK-2026-12-12.md`。
- **范围**：有序历史/编辑、身份/lineage、端口/多输出、Feature layer/q*/manifest、命令/undo/版本、iTwin/BIS 底座、内核/求解器边界。
- **当前无 wire/schema 变更**；后续如涉及 V2 RPC、端口 schema、NamingLedger、checkpoint binding，须另立 CCB 条目并 bump 版本。
- **批准条件（已记录）**：
  1. Loop-L1 开工需 FT-01..05 冻结；VS-BIS Go 为 VS-PS 门；FT-07 仅先冻结边界。
  2. FT-04 只冻结框架+第一闭环 Extrude，其余特征逐项 AIRR。
  3. FT-03 第一闭环行投影 ports，FeaturePort 后置迁移 ADR。
  4. FT-02 BIS-backed NamingLedger，具体 schema/迁移另立 CCB。
  5. FT-05 V2 命令信封 additive，公开 RPC/版本 bump 另立 CCB。
- **签字**：Owner/ARB/CCB/Q1（FT-06/07 加 Hub/Legal）待签；签字后按评审包 §5 更新本板与冻结矩阵 §2.4。


### CCB-20261212-002 — 单轨收敛：SketchDesign v2-only 产品路线 + RPC 1.92 下限

- **Status**: Approved（Owner 2026-12-12 指令；ARB/CCB `chenjinxian` — SIGNED，
  X-40；**产品路线已决，未实现/未发布**；V1 wire **未删除**；旧 v1 文档只读
  （X-41）；真栈未执行；不构成 wire/schema 冻结或能力 `supported/full`）
- **Requester**: P1 Architecture/Platform（Owner 指令）
- **Owner**: shared contract owner + 私有 backend owner + web owner（角色级）
- **Approver**: `chenjinxian`（CCB Approver）— 2026-12-12 **SIGNED**；ARB 同由
  `chenjinxian` **SIGNED**（X-40）；单人项目例外；不得作为多人项目自批先例
- **Repos**: public（shared 内部信封/死代码、web 产品路线、docs）；private-backend
  （1.92+ 与 v2 gates 配对，仓外；不写私有路径/源码/证据）
- **Contract surface**: 本条目**不改变 wire DTO/方法/版本**；变更的是**产品路线**
  （v2 create/edit 为唯一写路线；web 接线 v2 output/region 消费、无 v1 回退；
  v1 写入口关闭；旧 v1 文档**全文档只读**）与
  shared **内部测试件**（删除 `FeatureOpCommandV1`/`FeatureOpGroupCommandV1`，V2 设计成为
  唯一命令信封设计）。V1 RPC 方法/FeatureOp/字段在 1.92 内**保留**，产品不再调用；
  删除另立 S5 breaking/major CCB。
- **Change type**: behavioral / breaking product route（非 wire）。旧 v1 文档写兼容
  被移除；读兼容保留；无 schema/params 迁移。
- **Version bump**: Feature RPC 保持 **1.92.0**（作为兼容下限，不新增 bump）；
  `@luban-cad/shared` package semver 1.0.0 不变；`LubanRpcInterface` 1.1.0、
  IPC 1.1.0、params/iModel schema 不变。
- **Dual release**: shared → backend → web；backend 必须先于或同批提供 1.92+ 与
  v2 gates；未配对前不得发布或宣称真栈闭环。
- **Freeze matrix update**: §2.4 登记 FT-08；interface/schema 仍未冻结；
  `v1-freeze.json` 在 S3 按评审后 `--update` 修正既有 `twistExtrude` 漂移
  （1.89.0 列车已存在能力，非新增；CCB/ARB X-40 记录）；CI 不得跑 `--update`；
  capability ledger 变更后须刷新 contract bundle。
- **Compatibility**: 1.92 单一下限；旧 1.85/1.86 产物不受支持；旧 v1 文档
  **全文档模型只读**（variables/feature ops/feature rename/sketch 写/边删除均 fail-closed；
  Part Studio 容纳元数据 rename/delete 不在承诺内）；不迁移/不回填；
  legacy read adapter 保留至旧文档退役/迁移 ADR（S5 不删除读路径）；
  v1 RPC 旧方法仍可用于 legacy wire 回归，但产品不调用。
- **Evidence（当前）**: 仅文档与调研；未执行 v2-only 实现/真栈。S2 不需新功能 AIRR，但每个
  删除文件须有调用图/测试/fixture 引用审计；S3 另立 AIRR；不得以本条目宣称实现完成。
- **Rollback**: 产品路线回滚须恢复 v1 默认与 v1 写入口，属 ADR/CCB 级操作；
  开发期开关不是产品双轨承诺；V1 wire 未删除，回滚不涉及数据迁移。
- **Security/license/HITL**: 不涉及 ACIS/TrueForm/libslvs/native 变更；无许可变化；
  旧文档只读、写 fail-closed；无破坏性操作。
- **Decision**: 2026-12-12；Owner `chenjinxian` — RECORDED；CCB/ARB
  `chenjinxian` — SIGNED（X-40）；Release Owner N/A（无 release）。
- **Links**: [`ADR-FT-08-SINGLE-TRACK-V2-ONLY-2026-12-12.md`](./ADR-FT-08-SINGLE-TRACK-V2-ONLY-2026-12-12.md)、
  [`OWNER-APPROVAL-2026-12-12.md`](./OWNER-APPROVAL-2026-12-12.md) §10、
  [`EXCEPTIONS.md`](./EXCEPTIONS.md) X-40/X-41、
  [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md) §2.4

### CCB-20261213-001 — S4F-06 `outputState` additive（Feature RPC 1.93.0）

- **Status**: Approved（Owner/CCB/ARB signed by chenjinxian 2026-12-14 under X-43;
  QA/Legal excluded）；工作树仅 shared 契约/parser/测试；未 push/release；未产品启用；
  不构成 S4F-06 端到端完成或能力 `supported/full`
- **Requester**: P1 Architecture/Platform（S4F-06 输出失败语义）
- **Owner**: shared contract owner + 私有 backend owner（角色级）+ web owner
- **Approver**: Owner/CCB/ARB `chenjinxian` 2026-12-14 signed（X-43，单人项目；
  QA/Legal 不在内）；Owner 2026-12-13 授权实现
- **Repos**: public / private-backend（仓外，配对消费待实现；不写私有路径/证据）/ web（待接线）
- **Contract surface**: `LubanFeatureRpcInterface.interfaceVersion` 1.92.0 → **1.93.0**；
  - 新增 `SketchOutputStateReason`（`output-disabled`/`output-schema-unavailable`/
    `output-solver-unavailable`/`output-base-stale`/`output-generation-failed`）与
    `SketchOutputStateV1` 严格三分支判别联合：
    `{state:'produced'; outputRevision:number; outputEligible:boolean}` |
    `{state:'failed'; reason: Exclude<SketchOutputStateReason,'output-disabled'>}` |
    `{state:'disabled'; reason:'output-disabled'}`；无 optional 宽松形状；
  - `SketchEditSuccessV2`/`CreateSketchV2SuccessV1` 增 optional `outputState`；
    失败分支 DTO（`SketchEditFailureV2`/`CreateSketchV2FailureV1`）不含该字段；
  - `v2-fields.ts` 新增 `SKETCH_OUTPUT_STATE_REASONS`、
    `parseSketchOutputStateV1`/`validateSketchOutputStateV1`（own-data/精确 key
    白名单/state-reason 交叉校验/正整数 outputRevision/布尔 outputEligible）并接入
    `parseSketchEditResultV2`/`parseCreateSketchV2ResultV1`（字段缺省=旧载荷仍接受）；
  - **不新增 RPC 方法**；legacy 方法/载荷逐字不变。
- **Change type**: additive（optional field + strict validator）
- **Version bump**: Feature RPC 1.92.0 → **1.93.0**；`LubanRpcInterface` 1.1.0 不变；
  `LUBAN_IPC_INTERFACE_VERSION` 1.1.0 不变；`@luban-cad/shared` package semver
  1.0.0 不变；无 params/iModel schema 变更。
- **Dual release**: shared → backend → web 同批；**配对 backend required**（backend
  必须同批消费 `parseSketchOutputStateV1` 并回传 receipt 后才可宣称产品可见）；
  未配对发布；1.92 backend 不能服务 1.93 web；1.93 backend 可服务 1.92 web
  （旧载荷缺省 outputState 逐字兼容；R2 应用层精确门仍未实现）。
- **Freeze matrix update**: `contract-freeze.json` Feature **1.93.0** /
  `sha256:3ed52336d692…`（`--update` 流程）；`rpc-validator-freeze.json`
  `sha256:54400b9b9321…`（`--update` 流程）；modeling freeze 41 modules 未变
  （`sha256:33b61c222b6d…`）；`check-contract-freeze`/
  `check-rpc-validator-freeze`/`check-modeling-freeze`/`check-v1-freeze` **PASS**；
  `check-contract-bundle --mode ci` **FAIL（预期）**：bundle 仍为 1.92.0，
  `docs/contracts/contract-bundle.json` 与 `docs/api-specs/luban-rpc.json` 必须在本
  分支 commit 后从 clean tree 用 `generate-contract-bundle.mjs`/`generate-openapi.ts`
  重生成并随同 PR 提交；不得在 dirty tree 生成或手写 hash。
- **Compatibility**: 旧 1.92 载荷（无 outputState）逐字接受并原样往返（不合成默认值）；
  旧 1.92 backend 不产出该字段，1.93 web 必须按缺省处理；失败分支携带 outputState
  一律 `rpc-v2/unknown-key` 拒收；未知 state/reason/key 与跨分支组合 fail-closed；
  无数据迁移/无回填。
- **Evidence**: shared build PASS；shared 全量 **74 files/2604 tests PASS**；
  定向 `sketch-v2-rpc.test.ts`+`v2-fields.test.ts` **117 tests PASS**；lint 仅基线
  既有错误（`Math.hypot`/既有 `@deprecated` 注解），本切片未新增；
  `generate-feature-manifest.mjs --update` 后 `contractAnchor.interfaceVersion`
  **1.93.0**、`manifestHash sha256:65caf59a90733412…`，`--check` **PASS**（in sync；
  `src/modeling/feature-manifest-runtime.test.ts` 的 golden hash 已同批重钉）；
  `build-capability-ledger.mjs` 后 `sharedInterfaceVersion` **1.93.0**、
  `sourceHash 2944ce83bb324afe…`（136 rows），`verify-capability-ledger.mjs`
  **PASS**；`verify-feature-platform-consistency.mjs` **PASS**（no cross-consistency
  errors）。真实 backend/web 消费、真栈 e2e **未执行**；
  `docs/contracts/contract-bundle.json` 与 `docs/api-specs/luban-rpc.json`
  仍为 1.92.0，保留为本分支 commit 后 clean-tree 重生成项；不得以本条目宣称
  S4F-06 完成。
- **Rollback**: 回退 `outputState` 类型/字段/parser/测试/版本/freeze 同批；无数据
  迁移；未产品启用故无用户路径影响；不得单改 hash。
- **Security/license/HITL**: 无许可/内核边界变化；无不可逆操作；无新写路径；
  默认不启用任何产品行为。
- **Decision**: 2026-12-13；Owner `chenjinxian` — **AUTHORIZED implementation
  (shared only)**；2026-12-14 CCB/ARB signed（X-43；QA/Legal excluded）；
  Release Owner N/A（无 release）。
- **Links**: [`AIRR-FT08-S4F-PRODUCTIZATION-2026-12-12.md`](./AIRR-FT08-S4F-PRODUCTIZATION-2026-12-12.md)、
  [`S4F-DECISION-PACKET-2026-12-12.md`](./S4F-DECISION-PACKET-2026-12-12.md)、
  [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)

### CCB-20261213-002 — S4c-1 `updateEntity.entityClass` additive（Feature RPC 1.94.0）

- **Status**: Approved（Owner/CCB/ARB signed by chenjinxian 2026-12-14 under X-43;
  QA/Legal excluded）；shared 契约/parser/测试 + web E1 纯规划器 + 私有配对 backend
  default-off 已实现/已提交；web 未接线；`sketchConstruction` 未启用；未 push/release；
  未产品启用；无能力/E2 声明；不构成 S4c 完成或能力 `supported/full`
- **Requester**: P1 Architecture/Platform（S4c-1 构造切换契约基座）
- **Owner**: shared contract owner + 私有 backend owner（角色级）+ web owner
- **Approver**: Owner/CCB/ARB `chenjinxian` 2026-12-14 signed（X-43，单人项目；
  QA/Legal 不在内）；Owner 2026-12-13 授权实现
- **Repos**: public / private-backend（仓外，配对消费待实现；不写私有路径/证据）/
  web（E1 纯规划器已实现，default-off/未接线；工具/产品接线未实现）
- **Contract surface**: `LubanFeatureRpcInterface.interfaceVersion` 1.93.0 →
  **1.94.0**；
  - `SketchEditOpV2.updateEntity` 增 optional
    `readonly entityClass?: SketchEditableEntityClass`
    （`Extract<SketchEntityClass, "normal" | "construction">`；编译期即排除
    annotation/reference）；缺省=class 不变；`geometry` 仍必填；
  - 运行时只允许 `normal`/`construction` 显式互切；`reference`/`annotation`/
    未知值/非字符串/`null` 一律 `rpc-v2/invalid-sketch-edit-op`；annotation 属
    text/image 域（S4e），reference 不是持久 class；
  - `v2-fields.ts` 的 `SKETCH_EDIT_OP_KEYS.updateEntity` 增 `entityClass`，
    updateEntity 分支以与 createEntity 相同的稳定码严格解析；缺省不合成默认值；
  - **不新增 op/RPC 方法**；legacy 方法/旧 op 载荷逐字不变；不产生 idMap。
- **Change type**: additive（optional field + strict validator）
- **Version bump**: Feature RPC 1.93.0 → **1.94.0**；`LubanRpcInterface` 1.1.0 不变；
  `LUBAN_IPC_INTERFACE_VERSION` 1.1.0 不变；`@luban-cad/shared` package semver
  1.0.0 不变；无 params/iModel schema 变更、无迁移/回填。
- **Dual release**: shared → backend → web 同批；**配对 backend required**（backend
  必须同批消费 optional 字段并受 `SKETCH_V2_ENTITY_CLASS=off` gate 门控后才可宣称
  产品可见）；未配对发布；1.93 backend 不能服务 1.94 web；1.94 backend 可服务
  1.93 web（旧载荷缺省 entityClass 逐字兼容；R2 应用层精确门仍未实现）。
- **Freeze matrix update**: `contract-freeze.json` Feature **1.94.0** /
  `sha256:889bbd2b67a0…`（`--update` 流程）；`rpc-validator-freeze.json`
  `sha256:c65175e67803…`（`--update` 流程）；modeling freeze 41 modules 未变
  （`sha256:33b61c222b6d…`）；`check-contract-freeze`/
  `check-rpc-validator-freeze`/`check-modeling-freeze`/`check-v1-freeze` **PASS**；
  `check-contract-bundle --mode ci` **FAIL（预期）**：bundle 仍为 1.93.0，
  `docs/contracts/contract-bundle.json` 与 `docs/api-specs/luban-rpc.json` 必须在本
  分支 commit 后从 clean tree 用 `generate-contract-bundle.mjs`/
  `generate-openapi.ts` 重生成并随同 PR 提交；不得在 dirty tree 生成或手写 hash。
- **Compatibility**: 旧 1.93 载荷（无 entityClass）逐字接受并原样往返（不合成默认
  值）；旧 1.93 backend 不消费该字段，1.94 web 必须按缺省处理；未知 key 仍
  fail-closed；未知/reference/annotation 值在事务前拒收、零写；无数据迁移/无回填。
- **Evidence**: shared build PASS；`tsc -p tsconfig.test.json` PASS；shared 全量
  **74 files/2608 tests PASS**；定向 `sketch-v2-rpc.test.ts`+`v2-fields.test.ts` 等
  6 个 RPC 测试文件 **302 tests PASS**；
  `generate-feature-manifest.mjs --update` 后 `contractAnchor.interfaceVersion`
  **1.94.0**、`manifestHash sha256:9146be127a47…`，`--check` **PASS**（in sync；
  `src/modeling/feature-manifest-runtime.test.ts` 的 golden hash 已同批重钉）；
  `build-capability-ledger.mjs` 后 `sharedInterfaceVersion` **1.94.0**、
  `sourceHash 71638378e259…`（136 rows），`verify-capability-ledger.mjs`
  **PASS**；`verify-feature-platform-consistency.mjs` **PASS**（no cross-consistency
  errors）。Web E1（已执行）：新增 `planSketchV2EntityClass` 纯规划器（显式
  target normal/construction；决策包 origin ∈ {user, constructor}；白名单
  line/circle/arc/fitSpline；external/projected/imported/relation/annotation/
  重复/空选择/缺失/已目标 class/批次上限/malformed 全部 zero-write；只发
  updateEntity、几何原样、无 idMap）+ builder/edit-plan additive 透传；规划器/
  editor 定向 **3 files/83 tests PASS**，trim/extend/split/transform 回归
  **3 files/119 tests PASS**，part-studio 全量 **219 files/4653 tests PASS**，
  `tsc --noEmit` 与定向 eslint PASS；default-off/未接线，未注册/修改工具、未启用
  `sketchConstruction`、未改能力账本。私有配对 backend（已提交 `e940b5d`）：
  `SKETCH_V2_ENTITY_CLASS` default off，任何 design read/write 前拒收；只允许
  user/constructor origin 的 normal/construction 互切，几何/顶点名义必须不变，
  external/projected/imported/relation/annotation/unsupported kind 零写拒绝，
  不产生 idMap，output 在既有第二事务重算；新增 14 个 entityClass 测试 +
  `FeatureRpcImpl.sketchV2` 55 tests 通过，`tsc`/eslint 通过。真实 1.94 配对真栈
  E2/E3 **未执行**；`docs/contracts/contract-bundle.json` 与
  `docs/api-specs/luban-rpc.json` 已由 clean commit 重生成（1.94.0）。
  不得以本条目宣称 S4c 完成、产品启用或能力/E2 已通过。
- **Rollback**: 回退 `entityClass` 字段/白名单/parser/测试/web E1 规划器与
  builder/edit-plan 透传/版本/freeze 同批；gate off + web fail-closed；无数据迁移；
  未产品启用故无用户路径影响；不得单改 hash。
- **Security/license/HITL**: 无许可/内核边界变化；无不可逆操作；无新写 RPC；
  默认不启用任何产品行为。
- **Decision**: 2026-12-13；Owner `chenjinxian` — **AUTHORIZED implementation
  (shared contract + private paired backend + web E1 planner)**；backend/web
  均 default-off/未接线，无能力/E2 声明；2026-12-14 CCB/ARB signed（X-43；
  QA/Legal excluded）；Release Owner N/A
  （无 release）。
- **Links**: [`AIRR-S4C-1-ENTITYCLASS-2026-12-13.md`](./AIRR-S4C-1-ENTITYCLASS-2026-12-13.md)、
  [`S4C-DECISION-PACKET-2026-12-13.md`](./S4C-DECISION-PACKET-2026-12-13.md)、
  [`OWNER-AUTHORIZATION-2026-12-13.md`](./OWNER-AUTHORIZATION-2026-12-13.md)、
  [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)

### CCB-20261214-001 — R1-1a identity/refs 单一规范命名（Feature RPC 1.95.0）

- **Status**: Approved（Owner/CCB/ARB signed by chenjinxian 2026-12-14 under X-43;
  QA/Legal excluded）；已本地合并；未 push/tag/release；未产品启用；私有配对与真栈
  smoke 已按 D-R1A-7 完成（类别级/脱敏）
- **Requester**: P1 Architecture/Platform（R1-1a，R0/R1 单轨重构第一切片）
- **Owner**: shared contract owner + 私有 backend owner（角色级）+ viewer/web owner
- **Approver**: Owner/CCB/ARB `chenjinxian` 2026-12-14 signed（X-43，单人项目；
  QA/Legal 不在内）；Owner 已批准 D-R1A-1..11
- **Repos**: public shared/viewer/web；private backend 配对（本地，未 push；不写私有路径/SHA）
- **Contract surface**: Feature RPC **1.95.0**；`identity-v2.ts`→canonical
  `identity.ts`、v1 拆 `unpinned-identity.ts`/`legacy-identity.ts`、query 源声明
  `QueryRefScope`/`QueryPersistentRef`/`QueryPersistentRefKind`/
  `parseQueryPersistentRef`/`parseQueryRefScope`、RPC `SketchRef`→
  `SketchSubEntityRef`、`SketchVertexRefRole`/RT-16 显式导出、canonical
  JSON/SHA-256 中性原语
- **Change type**: source-level rename（TS 源码不兼容；JSON/wire byte-identical）
- **Version bump**: 1.94.0→**1.95.0**；包 semver 仍 1.0.0（版本语义未决）
- **Dual release**: 未配对发布；1.94 backend 不能编译 1.95 shared 新名；
  1.95 backend 可服务旧 JSON（wire 不变）；web/viewer 同批更新
- **Freeze matrix update**: contract `sha256:32e8c296cb8c…`；rpc-validator
  `sha256:4c9842684679…`；modeling **43 modules** `sha256:427a321887f4…`
  （复核修复后导入序刷新，导出面未变）；bundle 从 clean main（`cd96b93f`）重生成
  （source 见 `contract-bundle.json`）；
  v1 freeze 不变；naming baseline 26,707 tokens（净 −586）
- **Compatibility**: `refVersion:2`、`paramsVersion`、`designHash`、kind/error
  code 字符串、JSON 属性名逐字不变；`PersistentRefError.name` 与
  `SketchSubEntityRef` 类型名为非 wire 变化；旧文档 X-41 只读路径保留
- **Evidence**: shared build + **75 files/2611 tests PASS**；viewer build +
  **20 files/220 tests PASS**；web build + **277 files/5087 tests PASS**；
  web/e2e tsc PASS；6 个 freeze/naming 检查 PASS；capability ledger
  `build`/`verify` PASS（136 rows）；feature manifest `--update`/`--check` PASS
- **Pairing（2026-12-14，类别级）**: 私有 backend 配对分支构建 0 错误；定向
  **502/502**；全量 **7152/7183**（5 个既有 native/kernel 失败，文件不导入改名
  符号、与本改名无关）；未 push，不写私有路径/SHA
- **True-stack smoke（2026-12-14）**: source-mode MS `/rpc/metadata` **1.95.0**；
  web 重建（构建内 1.95.0）并重建容器；`verify-stack` **17/18**（唯一 WARN：
  Hub 镜像陈旧，非 R1）；`e2e/n3b-zero-write.spec.ts` **2 passed/30.4s**，真实
  打开文档 + `getFeatureTree`，基线后零写帧；scope/dbKey 已脱敏
- **Lint**: 本切片 4 个新增 `sort-imports` 已修复；8 个 main 既有错误登记
  （`opDsl.test.ts:411`、`sketch-v2-delete.test.ts:16/28`、
  `LubanFeatureRpcInterface.test.ts:804`、`LubanFeatureRpcInterface.ts:1072`、
  `v2-fields.ts:4375/4406`、`sketch-v2.test.ts:560`），无新增
- **X-41**: 旧文档只读**行为已验证**（2026-12-14，真实 1.95 栈；v1 横幅/legacy 解码/
  零写帧/零 changeset；一次性临时 fixture）；检查入 `.bim` fixture 缺口登记 R1-3，
  不宣称可复现闭环
- **Rollback**: shared/viewer/web + freeze/bundle/baseline 同批 revert；
  无数据/schema 迁移；wire 不变故无数据回滚
- **Security/license/HITL**: 无许可/内核边界变化；无不可逆操作；无新写 RPC；
  无 push/release
- **Decision**: 2026-12-14 Owner 批准 D-R1A-1..11 并授权实现；CCB/ARB signed
  2026-12-14（X-43；QA/Legal excluded）；
  Release Owner N/A（无 release）
- **Links**: [`AIRR-R1-1A-IDENTITY-REFS-2026-12-14.md`](./AIRR-R1-1A-IDENTITY-REFS-2026-12-14.md)、
  [`ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13.md`](./ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13.md)、
  [`R0-ALLOWLIST-AND-R1-SLICE-PLAN-2026-12-14.md`](./R0-ALLOWLIST-AND-R1-SLICE-PLAN-2026-12-14.md)、
  [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)

- **Decision update（A0，2026-12-14，仅事实登记；不改写原条目/签字）**: 本条目 Status/Decision
  文本记于本日较早时点（“已本地合并；未 push/tag/release”）；同日发布记录
  [`docs/RELEASE-backend-20261214-r1a.md`](../RELEASE-backend-20261214-r1a.md)（:11-17、:87-100）
  记载该候选已发布为 GitHub Pre-release `backend-20261214-r1a`（**非生产**；无 SBOM、无产物签名、
  无已验签 attestation / 无 release-evidence 级 attestation（web 镜像仅有 BuildKit 内建 provenance attestation，未签名、未验签）、无 release-manifest；无独立 QA 签收；**1.92 回滚对不存在**，回滚基线为 1.85
  `backend-20261129b`）。[`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md) §2 行亦记录
  同一发布事实。本条只登记时点差异与发布事实，**不改变原批准范围、签字或 Status 语义**；
  原条目文本不改写。

### CCB-20261214-002 — R1-2 History/Command/Read 底座 canonical 合并（Proposed；Feature RPC 1.96.0 提案）

> 编号为 A0 登记建议号，待 Owner/CCB 确认；**Proposed 不是批准**；不代替 Owner/ARB/CCB 签字。

- **Status**: Proposed（未签；未决策；未实现；未冻结；未发布）
- **Requester**: SP1/契约（R1 提案）/A0 登记
- **Owner**: shared contract owner + 私有 backend owner（角色级）+ web owner
- **Approver**: 未签（待 Owner/ARB/CCB；Approver 须与 Requester 不同；X-43 不覆盖本条）
- **Repos**: public / private-backend（仓外；不写私有路径/证据）/ web
- **Contract surface**: shared 导出面与 `getHistoryTree` 返回类型的单一 canonical 命名合并：
  一个 `HistoryRow`/`InputEdge`/`OutputPort`/`FeatureCommand`/`Journal`/`UndoGroup`；
  `HistoryRowV192`/`HistoryPortV192`/`SketchOutputRefV1` 仅作被合并现状；旧读 `Legacy*` 只读；
  **提案** `LubanFeatureRpcInterface.interfaceVersion` 1.95.0 → **1.96.0（工作树；未实施、
  未进矩阵、未冻结）**；不新增/删除 RPC 方法，无 params/schema/REST/IPC 变更
  （[`AIRR-R1-2`](./AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md) §5.1）
- **Change type**: source rename + behavioral（TS consumer breaking；wire 字符串不变；
  Agent batch `partial` 退役属 breaking）
- **Version bump**: 提案 Feature RPC 1.95.0 → 1.96.0（工作树；**未实施**）；package semver 1.0.0
  不变；`LubanRpcInterface` 1.1.0、`LUBAN_IPC_INTERFACE_VERSION` 1.1.0、params/iModel schema 不变
- **Dual release**: 未配对（拟 shared → 私有 backend → web 同批；未执行）
- **Freeze matrix update**: 无（仅登记）；未运行 `--update`；未修改 `contract-freeze.json`/
  `contract-bundle.json`/任何 hash；拟随实现 PR 同批并先 bump 版本（未发生）
- **Compatibility**: 旧 `/1`/`/2` 读面只读解码；`getFeatureTree` 逐字不变；TS 消费者需同批改名
  （未实现、未验证）；批准前不得宣称兼容证据
- **Evidence**: 未执行（本条仅为登记；AIRR 自述无 PASS、无测试计数、无构建/真栈证据，
  [`AIRR-R1-2`](./AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md) §11）
- **Rollback**: 未实现，批准前无实现可回滚；实现后按 [`AIRR-R1-2`](./AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md)
  §8 同批回退版本/导出/freeze/bundle
- **Security/license/HITL**: 本登记不涉及许可/内核边界变化；AIRR 自述无 ACIS/TrueForm/libslvs/
  native 变化；无不可逆操作（未实现）
- **Decision**: 未决策；无签字；Proposed 不是批准；编号待 Owner/CCB 确认
- **Links**: [`AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md`](./AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md)、
  [`R1-DECISION-STATUS-REGISTER-2026-12-14.md`](./R1-DECISION-STATUS-REGISTER-2026-12-14.md)、
  [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md) §2.5

### CCB-20261214-003 — R1-3 草图语义（RegionRef pin/face-ref/solve/preview，Proposed；Feature RPC 1.97.0 提案）

> 编号为 A0 登记建议号，待 Owner/CCB 确认；**Proposed 不是批准**；不代替 Owner/ARB/CCB 签字。

- **Status**: Proposed（未签；未决策；未实现；未冻结；未发布）
- **Requester**: SP1/契约（R1 提案）/A0 登记
- **Owner**: shared contract owner + 私有 backend owner（角色级）+ web/viewer owner
- **Approver**: 未签（待 Owner/ARB/CCB；Approver 须与 Requester 不同；X-43 不覆盖本条）
- **Repos**: public / private-backend（仓外；不写私有路径/证据）/ web / viewer（面拾取映射）
- **Contract surface**: RegionRef 显式 `pin`（`live`/`pinned`；旧 payload 缺省 legacy-pinned）；
  语义 designHash allowlist + dual-verify；`SketchPlaneRefV2.ref` 允许 `plane`/`face`；
  `createSketchV2` additive `planeRef`/`imprint`；`SolverNeutralSketchIR`→`SketchSolveInput`
  （wire 不变）；`SketchSolveView`；`previewSketchEdit`（default off）；`v2-fields.ts` 拆分；
  **提案** `LubanFeatureRpcInterface.interfaceVersion` 1.96.0 → **1.97.0（工作树；未实施、
  未进矩阵、未冻结）**；旧 payload 只读兼容面拟登记 X-44（**当前未登记**）
  （[`AIRR-R1-3`](./AIRR-R1-3-SKETCH-SEMANTICS-2026-12-14.md) §5.1、§8）
- **Change type**: additive（optional fields/新 DTO variant）+ source rename（TS consumer breaking；
  wire 值不变）
- **Version bump**: 提案 Feature RPC 1.96.0 → 1.97.0（工作树；**未实施**）；package semver 1.0.0
  不变；`LubanRpcInterface` 1.1.0、`LUBAN_IPC_INTERFACE_VERSION` 1.1.0 不变；`paramsVersion`
  保持 1|2，`schemaVersion` 由 R1-2 `FeatureCommand` 承载
- **Dual release**: 未配对（拟 shared → 私有 backend → viewer（如需）→ web 同一 train 原子切换；未执行）
- **Freeze matrix update**: 无（仅登记）；未运行 `--update`；未修改任何 freeze/bundle/hash；
  拟随实现 PR 同批（未发生）
- **Compatibility**: 旧 payload 缺 `pin` 按 pinned 只读与旧 hash dual-verify 依赖 X-44
  （**未登记，未批准前只能 strict-only**）；新 backend + 旧 1.95 web 不支持；无默认双读/双写窗
- **Evidence**: 未执行（本条仅为登记；AIRR 自述无 PASS、无测试计数、无构建/真栈证据，
  [`AIRR-R1-3`](./AIRR-R1-3-SKETCH-SEMANTICS-2026-12-14.md) §11）
- **Rollback**: 未实现，批准前无实现可回滚；实现后按 [`AIRR-R1-3`](./AIRR-R1-3-SKETCH-SEMANTICS-2026-12-14.md)
  §8 整体 revert 并同批回退 freeze/bundle/OpenAPI/naming baseline；回滚须在新行产生前完成
- **Security/license/HITL**: 本登记不涉及许可/内核边界变化；AIRR 自述无 ACIS/TrueForm/libslvs/
  native 变化；X-44 未登记不生效；实现后 HITL/preview 语义按 AIRR 执行（未实现）
- **Decision**: 未决策；无签字；Proposed 不是批准；编号待 Owner/CCB 确认
- **Links**: [`AIRR-R1-3-SKETCH-SEMANTICS-2026-12-14.md`](./AIRR-R1-3-SKETCH-SEMANTICS-2026-12-14.md)、
  [`R1-DECISION-STATUS-REGISTER-2026-12-14.md`](./R1-DECISION-STATUS-REGISTER-2026-12-14.md)、
  [`EXCEPTIONS.md`](./EXCEPTIONS.md)（X-44 未登记）、
  [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md) §2.5

### CCB-20261214-004 — R1-4 FeatureDefinition 单一源（Proposed；不单独 bump，随 1.96/1.97 train）

> 编号为 A0 登记建议号，待 Owner/CCB 确认；**Proposed 不是批准**；不代替 Owner/ARB/CCB 签字。

- **Status**: Proposed（未签；未决策；未实现；未冻结；未发布）
- **Requester**: SP1/契约（R1 提案）/A0 登记
- **Owner**: shared contract owner + 私有 backend owner（角色级）+ web owner
- **Approver**: 未签（待 Owner/ARB/CCB；Approver 须与 Requester 不同；X-43 不覆盖本条）
- **Repos**: public / private-backend（仓外；不写私有路径/证据）/ web（R1-4 无运行时改动）
- **Contract surface**: definition-first 唯一 `source.json`（17 definitions + 21 variants +
  22 aliases）；canonical `FeatureDefinition`/aliases/generated registry；删除
  `feature-definition-v1.ts`；`opDsl`/GS SPI/manifest runtime/params validator 改读生成物；
  `FeatureFormModel` deprecated read-only；`FeatureVersionPin={definitionVersion,variantId,
  paramsSchemaVersion}`；`FeatureParamsSchema.kind:"union"`（exactly-one）；manifest artifact
  形状/hash 有意变化；**RPC 方法/wire 形状不变**；**不单独 bump**（随 1.96.0 或 1.97.0 train；
  未实施、未进矩阵、未冻结）（[`AIRR-R1-4`](./AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md) §5.1、§5.2）
- **Change type**: source/生成链重构（TS consumer breaking；RPC wire 不变；manifest artifact
  形状/hash 有意变化）
- **Version bump**: 无独立 `interfaceVersion` bump（提案随 train）；package semver 1.0.0 不变；
  `LubanRpcInterface` 1.1.0、`LUBAN_IPC_INTERFACE_VERSION` 1.1.0、`FeatureOp`/`FeatureParams`
  wire 不变；`manifestVersion` 0.1.0→0.2.0 与 golden hash 属提案（未实施）
- **Dual release**: 未配对（拟 shared 生成链 → 私有 backend 配对编译 → web 编译（不切产品）；未执行）
- **Freeze matrix update**: 无（仅登记）；未运行 `--update`；未修改 `contract-freeze.json`/
  `contract-bundle.json`/golden/任何 hash；拟随实现 PR 同批（未发生）
- **Compatibility**: 22 legacy `FeatureType` alias wire 保留至 2.0 paired；不新增 V1/V2/V3 命名；
  旧数据/旧客户端行为待实现后验证（未实现、未验证）
- **Evidence**: 未执行（本条仅为登记；AIRR 自述无 PASS、无测试计数、无生成物，
  [`AIRR-R1-4`](./AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md) §11）
- **Rollback**: 未实现，批准前无实现可回滚；实现后按 [`AIRR-R1-4`](./AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md)
  §8 同批回退 source/生成物/freeze/bundle/golden
- **Security/license/HITL**: 本登记不涉及许可/内核边界变化；AIRR 自述无 ACIS/TrueForm/libslvs/
  native 变化；`provenance`（trust/recipe/signature/revocation）保留为待批决策 D-R14-9
- **Decision**: 未决策；无签字；Proposed 不是批准；编号待 Owner/CCB 确认
- **Links**: [`AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md`](./AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md)、
  [`R1-DECISION-STATUS-REGISTER-2026-12-14.md`](./R1-DECISION-STATUS-REGISTER-2026-12-14.md)、
  [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md) §2.5

## 10. 与现有门禁/工具的连接

| 门禁/工具 | 关系 | 使用方式 |
|---|---|---|
| [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md) | 冻结面、owner、版本、变更流程、证据的登记处 | 每条 Approved 变更必须指定要更新的行；Shipped 后同 PR 更新版本/证据 |
| [`contract-freeze.json`](./contract-freeze.json) | `LubanFeatureRpcInterface` / `LubanRpcInterface` 的版本与导出面 hash | 有意变更：bump `interfaceVersion` → `node scripts/check-contract-freeze.mjs --update` → 与双端 PR 同批提交；CI 不跑 `--update` |
| [`../../scripts/check-contract-freeze.mjs`](../../scripts/check-contract-freeze.mjs) | 只读漂移门（exit 0/1/2） | 本地/CI 检查；不得用 `--update` 掩盖未配对变更；hash 配方不得静默改 |
| `FEATURE-MANIFEST-V0.md`（历史引用：`./FEATURE-MANIFEST-V0.md`） | C1 manifest 字段契约（Proposed） | manifest/params 变更必须同时满足其版本/迁移/握手/失败语义；未冻结前只能 shadow/off |
| [`../operations/RELEASE-MANIFEST.md`](../operations/RELEASE-MANIFEST.md) | 发布清单的契约版本/hash/证据门 | Shipped 前记录 `contractVersion`/`manifestHash`/包版本/commit/digest；模板不是证据 |
| `RELEASE-MANIFEST-TEMPLATE.md`（历史引用：`./RELEASE-MANIFEST-TEMPLATE.md`） | 发布清单模板 | 不得复制占位值当发布证据；真实发布由 Release owner 执行 |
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
- 团队分工：[`PROJECT-TEAM-ASSIGNMENT-2026-12-12.md`](./PROJECT-TEAM-ASSIGNMENT-2026-12-12.md) §1/§7
- 看板：`TEAM-BOARD-2026-11-25.md`（历史引用：`./TEAM-BOARD-2026-11-25.md`）
- 当前计划/状态：`PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`（历史引用：`./PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`）、
  `../parity/PHASE-1-EXECUTION-BACKLOG-2026-12-08.md`（历史引用：`../parity/PHASE-1-EXECUTION-BACKLOG-2026-12-08.md`）、
  `AG1-PHASE-B-STATUS-2026-12-06.md`（历史引用：`./AG1-PHASE-B-STATUS-2026-12-06.md`）
- 历史状态快照：`P1-STATUS-2026-11-25.md`（历史引用：`./P1-STATUS-2026-11-25.md`）（内容截至 2026-11-30）
- G2：`G2-CONTRACT-FREEZE-PLAN-2026-11-24.md`（历史引用：`./G2-CONTRACT-FREEZE-PLAN-2026-11-24.md`）、
  `G2-SPIKES-2026-11-24.md`（历史引用：`./G2-SPIKES-2026-11-24.md`）、
  [`ADR-G2-01-feature-manifest.md`](./ADR-G2-01-feature-manifest.md)
- 契约面：[`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)、
  [`contract-freeze.json`](./contract-freeze.json)、
  [`../../scripts/check-contract-freeze.mjs`](../../scripts/check-contract-freeze.mjs)
- 发布：[`../operations/RELEASE-MANIFEST.md`](../operations/RELEASE-MANIFEST.md)、
  `RELEASE-MANIFEST-TEMPLATE.md`（历史引用：`./RELEASE-MANIFEST-TEMPLATE.md`）
