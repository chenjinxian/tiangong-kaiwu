# A0 MCP Schema G1 Stub 契约框架（X-007a，2026-12-14）

> **状态：A0 工程侧交付（E0/E1）；仅 G1 stub/契约框架；未生成 / 未冻结 / 未启用 / 非法律意见。**
> 日期：2026-12-14；槽位：A0（共同 Owner：A0+C1）；关联 taskId：X-007
> （registry `phase1Status:"listed-blocked"`；X-007a=G1 stub，X-007b=G2 v1）。
> 证据等级：E0/E1（治理工件 + 公开源只读核对）。本文**未运行**生成器、构建、真栈、MCP server 或 RPC 注册。
> 结论先行：**G1 只交付 stub/契约框架**；MCP schema **未生成、未冻结**；manifest `frozen 0/21`；
> G2 v1 前置（C-001 和解 + C-009 生成器 + 21/21 冻结）**未达成**；本次不启用任何运行时能力。

---

## 1. 目的与边界

本文定义 X-007a（G1）的 MCP schema **stub/契约框架**：工具身份、输入 schema 的唯一引用、
读写/HITL/预览/提交/零写/审计约束、版本 pin 占位与错误码复用规则。

**边界（强制）**：

| 不做 | 说明 |
|---|---|
| G2 v1 schema | 不产出、不预生成、不检入任何 MCP schema 文件或版本化 schema。 |
| 冻结/启用 | 不冻结 schema、不注册 RPC 方法、不启用 MCP server、不做运行时强制。 |
| shadow 转正 | 不得用当前 shadow manifest 生成 MCP schema（§5）。 |
| 第二套建模 API | 不新增工具族、不建 MCP 私有模型 API；工具名只复用现有 `toolId`/FeatureOp（§3.1）。 |
| HITL 绕过 | 不绕过预览→确认→提交；破坏性/不可逆操作规则见 §3.3。 |
| 生成器/构建 | 未运行 `scripts/generate-feature-manifest.mjs`、未运行任何构建/测试。 |

**依据**：registry X-007/X-007a/X-007b 与 C-007/C-009 行；`ADR-MAP-07`（单一来源）；
`ADR-MAP-20` §5.1(9)/(10)（frozen-entry filter / enforce 21/21）；`scripts/feature-manifest/core.mjs`
（enforce 规则）；`luban-cad/packages/shared/src/modeling/agent.ts`（现有 agent 工具契约词汇）。

---

## 2. 现状（公开事实）

### 2.1 Feature manifest（shadow）

`luban-cad/packages/shared/src/generated/feature-manifest.json`：

| 字段 | 值 | 行 |
|---|---|---|
| `_generated.mode` | `"shadow"` | `:5` |
| `hashNormalization` | `feature-manifest-canonical-json/v2` | `:6` |
| `manifestHash` | `sha256:92a22c1764cb9b7db4e599d0b06e915a2d2e408079febd1c48d1f647dc1d0f17` | `:7` |
| `registryVersion` / `registryRootHash` | `0.1.0` / `sha256:ed01cfdd8c478ebd1e9e85f67104684e04eda578aa1678b8da65d8cde1a2e76a` | `:8-9` |
| `entryCount` | `21` | `:10` |
| `frozen` | `{count: 0, total: 21, types: []}` | `:11-15` |
| `manifestSchemaVersion` / `manifestVersion` | `"0"` / `"0.1.0"` | `:17-18` |
| `contractAnchor` | `interfaceVersion: "1.95.0"`、`sharedPackageVersion: "1.0.0"`、`registryVersion: "0.1.0"`、`registryRootHash` | `:19-24` |
| `entries` | 21 个 FeatureType entry；每个 entry 含 `source.interfaceIds`、`paramVersion`、`paramsSchema` 等 | `:25` 起 |

> 该文件是 GENERATED、shadow、**非运行时权威**；生成器头注声明它 "never registers RPC methods,
> never enforces the manifest at runtime"（`scripts/generate-feature-manifest.mjs:14-16`）。

### 2.2 Overlay（reviewed executable overlay）

`docs/parity/feature-manifest-overlay.json`：

| 字段 | 值 |
|---|---|
| `schemaVersion` / `manifestVersion` | `"0"` / `"0.1.0"`（`:2-3`） |
| `owner` | `feature-platform+registry-owner`（`:4`） |
| `reviewStatus` | `"shadow-draft"`（`:5`） |
| `types` | **21** 个类型；`frozen:false` 为 **21/21**（如 `:6-18`；2026-12-14 只读计数 `frozenTrue=0`） |
| 每类型 `toolSpec` | 21/21 均有（命令/工具元数据；本文只登记存在性，不复制为 schema） |

### 2.3 生成器与 enforce 规则

| 事实 | 来源 |
|---|---|
| 生成器输入仅 registry + overlay + contract anchor + shared package anchor；产物为 checked-in manifest | `scripts/generate-feature-manifest.mjs:3-12` |
| 默认模式 `--check`（不写）；`--update` 为有意的重写；漂移 exit 1 | `scripts/generate-feature-manifest.mjs:16-29,64-66` |
| frozen-entry filter：`paramVersion>=1` + registry `blockedFields` 为空 + 无未决 NR + `formSchema/inputs/outputs/structuralKeys/tests/paramsSchema` 非空 + overlay `frozen===true` | `scripts/feature-manifest/core.mjs:1587-1595,1597-1675` |
| shadow 始终包含全部 21；enforce 只投影 frozen entries，且不满 21/21 直接失败（`manifest/enforce-incomplete`） | `scripts/feature-manifest/core.mjs:1682-1688,1748-1766` |
| enforce 不得早于 G1 + S-G2-01 + ARB/Owner；默认 `off`；shadow 只告警、不自动迁移 | `docs/architecture/ADR-MAP-20-feature-manifest-2026-12-07.md:41,45,221-228,292,311-315` |

### 2.4 仓库内 MCP schema 生成器/生成物

- 2026-12-14 只读检索结论：**未发现** MCP schema 生成器或生成物；现有提及仅为契约词汇与
  设计/不变量文本（含 MAP-I6，见 `scripts/map-harness/invariants.json`）与 agent 契约词汇。
- 现有 `luban-cad/packages/shared/src/modeling/agent.ts` 是**纯契约词汇 + 校验辅助**，明确
  "contains **no** runtime agent, RPC, MCP server ..."（`:5-16`）；它禁止 MCP 私有模型 API 与
  `MCP.*` 工具前缀（`:18-27,324-336`）。本文复用其词汇，不新增运行时。

### 2.5 阻塞事实

| 项 | 状态 | 来源 |
|---|---|---|
| registry 对账 | 126 行、`reconciliation.status:"unreconciled"`（158/150/122 与 153 差集未和解；NR-001..010 待处置） | `docs/parity/part-studio-interface-registry.json`（`source`/`reconciliation` 字段）；C-001 |
| C-007（manifest/tool spec schema） | `listed-blocked`："registry 126 未和解；manifest freeze 0/21；C-001 前置" | `docs/superpowers/specs/phase1-task-registry.json:5348-5370` |
| C-009（MCP schema 生成） | `listed-blocked`：“manifest 0/21；X-007 G1 仅 stub，G2 schema v1；不提前冻结；…生成器只消费 X-007a G1 stub；X-007b v1 在生成后…” | `docs/superpowers/specs/phase1-task-registry.json:5395-5418` |
| X-007（伞形行） | `listed-blocked`：“manifest 21 entries、frozen 0/21；不提前冻结；HITL 不绕过；schema 从 manifest 生成；…X-007a=G1 stub；X-007b=G2 v1；共同 Owner：A0+C1” | `docs/superpowers/specs/phase1-task-registry.json:6813-6829` |

---

## 3. G1 stub 契约框架

> 本节只定义**逻辑契约与规则**；不产生 JSON Schema、不指定具体 `schemaId/schemaVersion` 值、
> 不检入任何生成物。所有"字段"均为 G1 占位语义，不是可执行 schema。

### 3.1 工具身份与写管道（复用，不新建）

| 规则 | 内容 | 来源 |
|---|---|---|
| 工具名 | 只能复用现有注册 `toolId`（editor/sketch/view/measure/clip/decoration 允许表）；未知 ID 或新工具族拒绝 | `agent.ts:193-220,222-336` |
| MCP 私有 API | `MCP.` 前缀与 MCP-private model API 一律 fail-closed（`agent/second-modeling-api`） | `agent.ts:18-27,324-336,120-130` |
| 参数化写 | 只走 `feature-op`（`LubanFeatureRpcInterface` FeatureOp） | `agent.ts:377-396`；主仓 `CLAUDE.md` P0-05 |
| 直接/草图编辑 | 只走 `direct-edit`/`sketch-command`（`EditTools.startCommand` + 标准 IPC） | `agent.ts:377-396` |
| 禁止 | 旧 `LubanRpcInterface.startEditCommand/callEditMethod/finishEditCommand`、脚本引擎、任何新工具族 | `agent.ts:18-27` |

动作 ↔ 写路径（G1 只登记，不执行）：

| 动作 | 允许写路径 |
|---|---|
| `doc.read` / `export.read` | `read-only` |
| `feature.write` | `feature-op` |
| `sketch.edit` | `sketch-command` |
| `direct.edit` / `delete` | `direct-edit` 或 `feature-op` |

（`agent.ts:388-396`；`DeleteElements` 强制 destructive，`agent.ts:398-402`。）

### 3.2 输入 schema 的唯一引用：manifest entry

G1 stub 规定：MCP 工具输入 schema **不得手写或另立枚举**，只能引用 manifest entry
（registry 是接口身份/字段/版本/证据/迁移的唯一 authoring 来源；shared DTO、strict validator、
UI 表单描述、MCP schema 和计划校验器必须从同一版本化输入生成或投影——
`docs/architecture/ADR-MAP-07-interface-registry-and-feature-op-sdk-DRAFT.md:93-96`）。

G1 逻辑引用（占位，不赋值）：

| 引用字段 | 语义 | 当前值/来源 |
|---|---|---|
| `manifestEntry.type` | 21 个可执行 FeatureType 之一 | manifest `entries[].type`（21 项） |
| `manifestEntry.source.interfaceIds` | registry `interfaceId`（如 `PartStudio/extrude`） | manifest `entries[].source.interfaceIds`；registry |
| `manifestEntry.paramVersion` | 参数 schema 版本 | 当前全部 `0`（未冻结；`scripts/feature-manifest/core.mjs:1608-1612` 将其列为冻结阻塞） |
| variant | 变体折叠（circle/arc/rectangle/polygon/pattern 等）按 registry `dedupRules`；不另造 ID | `docs/parity/part-studio-interface-registry.json` `reconciliation.dedupRules` |
| `contractAnchor.interfaceVersion` | 契约锚 | 当前 `1.95.0`（manifest `:19-24`） |
| `manifestHash` / `registryRootHash` | 生成物/registry 根哈希 pin | manifest `:7,:9` |
| `toolSpec` | overlay 的命令/工具元数据（`commandId`/`toolId`/`ribbonGroup`） | overlay `types.<type>.toolSpec` |

形状要求：MCP 工具描述中的输入 schema 字段必须是**版本化严格 schema 引用**
`VersionedStrictSchemaRef { schemaId, schemaVersion, unknownKeys: "reject" }`
（`luban-cad/packages/shared/src/modeling/feature.ts:191-196`；agent 描述符
`AgentToolDescriptor.inputSchema`，`agent.ts:411-426`）。G1 **不填具体值**；G2 必须从 manifest
entry 派生，且不得"生成后手改"（`ADR-MAP-07:290-291`）。

> 因当前 manifest 是 shadow、`paramVersion=0`、`frozen 0/21`，这些引用只是 **shadow ref**：
> 不能用于运行时写校验，不能作为 MCP schema 已生成/已冻结的证据。

### 3.3 读写 / HITL / 预览 / 提交 / 零写 / 审计约束

以下规则来自现有 agent 契约词汇（`luban-cad/packages/shared/src/modeling/agent.ts`），G1 要求
MCP 工具契约原样复用，不得放宽：

| 约束 | 内容 | 来源 |
|---|---|---|
| 只读 | 只读动作走 `read-only` 路径；不产生写事务 | `agent.ts:388-391` |
| 写 | 仅标准两管道；descriptor 不能自创管道 | `agent.ts:18-27,377-396` |
| HITL 判定 | `requiresHitl` 当且仅当 destructive/irreversible 时必须为 true | `agent.ts:38-45` |
| 预览 | `preview` 零写；不得产生模型写入 | `agent.ts:38-45`；主仓 `CLAUDE.md` P0-10 |
| 提交 | 破坏性/不可逆提交必须携带服务端 `HitlConfirmationRecord`：approved、未使用、未过期，且绑定同一 `opId`、plan digest、actor、session 与 destructive/irreversible 标志 | `agent.ts:38-45` |
| 回执 | `rejected`/`no-op` 为独立非假成功状态；committed 回执要求真实 journal/audit 序列与至少一次写；`ok:true` 不得掩盖拒绝/失败/零写/批次失败 | `agent.ts:47-55` |
| 批次 | 逐项报告；部分成功不得提升为整批成功 | `agent.ts:47-55` |
| 审计归因 | 回执记录 `userId`/`actorKind`/`actorService`/`onBehalfOf`/`sessionId`、`opId`、payload/plan digests、显式状态 | `agent.ts:47-55,933-1005` |
| 失败 | 失败零写；稳定错误码，不做静默 no-op | 主仓 `CLAUDE.md` P0-10；`INTERFACE-FREEZE-MATRIX.md:41,43` |

### 3.4 版本 pin 占位（G2 填写）

| 占位 | 当前锚 | 规则 |
|---|---|---|
| 契约版本 | `contractAnchor.interfaceVersion = 1.95.0` | G2 必须 pin 到生成时的 manifest/契约版本；不得手写 |
| manifest 版本 | `manifestVersion = 0.1.0`、`manifestSchemaVersion = "0"` | G2 生成时以生成物为准；shadow 值不是冻结值 |
| registry 版本 | `registryVersion = 0.1.0`、`registryRootHash` | G2 必须引用同一 registry 根哈希 |
| 工具输入 schema 版本 | `VersionedStrictSchemaRef.schemaVersion`（未赋值） | G2 从 manifest entry `paramVersion`/schema 派生；G1 不填 |
| schema 产物 | 无 | G2 才产出 v1 生成物；G1 不检入 |

### 3.5 错误码复用

G1 要求 MCP 层复用现有稳定错误码，不新增平行错误族：

| 错误码 | 用途 | 来源 |
|---|---|---|
| `blocked-license` | 未授权 ACIS/内核能力 | `INTERFACE-FREEZE-MATRIX.md:41,43` |
| `blocked-kernel` | 内核能力边界 | 同上 |
| `blocked-unknown-capability` | 握手/未知能力，失败零 op | `INTERFACE-FREEZE-MATRIX.md:40,41,43` |
| `agent/*` | agent 契约校验（未知工具、第二建模 API、HITL/会话/权限等） | `agent.ts:120-130` |

> G2 如需 MCP 传输层错误映射，必须在上述稳定码之上做 additive 映射并登记；不得替换/重命名现有码。

---

## 4. G2 v1 门（未达成）

### 4.1 前置

| 前置 | 要求 | 当前状态 |
|---|---|---|
| C-001 对账 | 126/122/153 差集表可复核；NR-001..010 有处置；行 owner/证据目标明确；不写 supported | **未完成**（registry `unreconciled`；C-001 为 `disposition`） |
| C-009 生成器 | MCP schema 生成器只消费 X-007a G1 stub；生成后（R-13）产出 X-007b v1 | `listed-blocked`（`phase1-task-registry.json:5395-5418`） |
| manifest 21/21 冻结 | enforce 要求 21/21 frozen；当前 `frozen 0/21` | **未达成** |
| 治理门 | enforce 不得早于 G1 + S-G2-01 + ARB/Owner | 未满足（`ADR-MAP-20:292`） |
| C-007 | manifest/tool spec schema 闭环 | `listed-blocked`（`phase1-task-registry.json:5348-5370`） |

### 4.2 G2 验收与证据（将来）

G2 v1 至少需要：

- **生成物**：从 21/21 frozen manifest entry 派生 MCP schema（单一来源；strict unknown-key；
  canonical hash；无手改）；工具清单只来自现有 `toolId` allowlist 与 FeatureOp；
- **契约测试**：schema/validator 与 manifest entry 一致；负例（未知字段/未知版本/第二建模 API）fail-closed；
- **行为证据**：preview 零写、HITL 提交绑定、rejected/no-op/committed 回执语义、批次逐项；
- **真栈**：写路径至少经真栈 e2e（触碰 RPC/工具事务不得以 jsdom-only 宣称完成）；
- **独立 QA**：实现者不得自证；未执行写"未执行"。

> 以上**均未执行**；G2 v1 **未开始**。本文不设置日期、不承诺排期。

---

## 5. 不提前冻结规则（强制）

1. **不得**用 shadow manifest（`mode:"shadow"`、`frozen 0/21`、`paramVersion=0`）生成 MCP schema；
2. **不得**检入任何由 shadow 派生的 MCP schema 生成物；
3. **不得**注册 RPC 方法/MCP 端点或启用 MCP server；
4. **不得**做运行时 schema 强制（enforce 只在 G1 + S-G2-01 + ARB/Owner 之后，且 21/21 冻结）；
5. **不得**绕过 HITL（预览→确认→提交）或以"只读演示"名义放行写工具；
6. **不得**手改生成物，或另建平行枚举/默认值/UI 副本（`ADR-MAP-07:93-96,290-291`）；
7. **不得**新增 MCP 私有模型 API、`MCP.*` 工具前缀或第二套工具族（`agent.ts:18-27,324-336`）；
8. **不得**把"manifest 存在/21 entries"写成 manifest 已 frozen 或 schema 已冻结。

---

## 6. 关联任务与验收对照（X-007）与不宣称清单

### 6.1 不宣称清单

本文**不**宣称：

- MCP schema 已生成、已冻结、已启用或已注册；
- manifest 已 frozen（当前 `0/21`）或已进入 enforce；
- G1 已批准、G2 已开始或已排期；
- HITL/零写/审计已在 MCP 层实现或验证（仅登记规则与现有契约词汇）；
- 运行了生成器、构建、schema 校验、真栈或 QA；
- 现有 `agent.ts` 契约词汇等于 MCP runtime 或 v1 schema。

### 6.2 X-007 验收对照

registry X-007 验收："schema 冻结；G1 仅 stub/契约框架，G2 schema v1"
（`docs/superpowers/specs/phase1-task-registry.json:6824`；状态 `listed-blocked`；共同 Owner A0+C1）。

| 验收点 | 本登记结论（2026-12-14） | 对应章节 |
|---|---|---|
| schema 冻结 | **未达成**：manifest `frozen 0/21`；无 MCP schema 生成物；不提前冻结 | §2、§4、§5 |
| G1 stub/契约框架 | **本文即 G1 stub/契约框架交付**：工具命名/输入引用/读写 HITL/版本占位/错误码复用规则 | §3 |
| G2 schema v1 | **未开始**：C-001 未和解、C-009 未完成、21/21 未冻结 | §4 |

### 6.3 未执行项

- 未运行 `scripts/generate-feature-manifest.mjs`（含 `--check/--update`）或任何生成器；
- 未生成/修改 manifest、overlay、registry 或任何 JSON/schema；
- 未运行构建、单测、真栈 e2e 或 QA；
- 未注册 RPC/MCP 端点、未启用任何运行时开关；
- 未运行 git（实现子代理未运行 git；提交由控制者统一完成）；未 push/未发布。

### 6.4 事实来源索引

- `luban-cad/packages/shared/src/generated/feature-manifest.json`
- `docs/parity/feature-manifest-overlay.json`
- `scripts/generate-feature-manifest.mjs`
- `scripts/feature-manifest/core.mjs`
- `docs/architecture/ADR-MAP-20-feature-manifest-2026-12-07.md`（§5.1(9)/(10)、enforce 门）
- `docs/architecture/ADR-MAP-07-interface-registry-and-feature-op-sdk-DRAFT.md`（§2.1、§4）
- `luban-cad/packages/shared/src/modeling/agent.ts`
- `luban-cad/packages/shared/src/modeling/feature.ts`（`VersionedStrictSchemaRef`）
- `docs/parity/part-studio-interface-registry.json`（reconciliation/dedupRules）
- `docs/superpowers/specs/phase1-task-registry.json`（C-007/C-009/X-007 行）
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`（稳定错误码行 41/43）
