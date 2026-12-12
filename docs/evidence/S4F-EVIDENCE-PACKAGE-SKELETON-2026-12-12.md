# S4f 发布/QA 证据包骨架（2026-12-12）

> **状态：模板/占位；不是证据、不是 PASS、不是签收、不是发布。** 由 release owner/QA 填写并
> 在 artifact-mode 真栈执行；实现者与独立子代理均不得代替人类 Q1/QA 签字。
> 依据：`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md`、`AIRR-FT08-S4F-PRODUCTIZATION-2026-12-12.md`、
> `S4F-DECISION-PACKET-2026-12-12.md`。

## 1. 身份与构建

| 字段 | 值（待填） |
|---|---|
| release tag | `<pending>` |
| public source commit (40-hex) | `<pending>` |
| contractVersion | `1.92.0`（计划） |
| contract bundle SHA-256 / source commit / dirty | `<pending>` |
| freeze hashes（contract/modeling/rpc-validator/v1） | `<pending>` |
| backend artifact tag / commit / digest | `<pending>` |
| embedded shared hash（与公开 1.92.0 一致） | `<pending>` |
| native addon digest / interfaceVersion / opCount | `<pending>`（目标 `2` / `39`） |
| web image digest / OCI revision | `<pending>` |
| Hub/WA/BFF/nginx image digests | `<pending>` |
| gate profile（非密文）与 hash | `<pending>`（见 AIRR §4；relations 待决策） |

## 2. 环境（artifact mode）

| 字段 | 值（待填） |
|---|---|
| 隔离 compose project / volumes / ports | `<pending>`（禁止 live 5400/5401/5402/10500） |
| MS 形态 | 发布 artifact（**不是** `-Source`/tsx） |
| Azurite endpoint | `<pending>` |
| fixture（1.0.5 .bim / scope / sha256） | `<pending>`（运行期临时，不提交） |
| Node / 浏览器 / Playwright 版本 | `<pending>` |
| workers / retries / fullyParallel | `1 / 0 / false`（计划） |
| 身份/登录（与 MS service account 分离） | `<pending>` |

## 3. 执行矩阵（占位）

| 等级/用例 | 命令 | 结果 | 证据 |
|---|---|---|---|
| E2 v2 RPC（artifact） | `scripts/e2e-sketch-v2.ps1` | `<pending>` | JSON/log |
| E3 create/extrude（artifact） | `scripts/e2e-sketch-v2-create-extrude.ps1` | `<pending>` | JSON/log/截图 |
| 设计+输出分组 undo | `<dedicated spec or mirror>` | `<pending>` | trace/log |
| solver conflict/reject 零写 | `<pending>` | `<pending>` | log/ECSql |
| output stale/scope/solve 原因矩阵 | `<pending>` | `<pending>` | log |
| consume pins / invalid refs | `<pending>` | `<pending>` | log |
| 冷重开/undo/redo | 上述 spec 内 | `<pending>` | log |
| mirror UI | `<pending>` | `<pending>` | log/trace |

**已有前置证据（不作为本表 PASS）**：
`S4F-TRUE-STACK-E2-RPC-2026-12-12.md` 记录 source-mode E2 2/2+2/2、E3 create/extrude
2/2+2/2，以及 candidate artifact-layout (local, non-release) E2/E3、mirror 正例与全量
正例+负例（3 expected/2.7m，负例零写/500 mm³ unchanged）、solver 冲突零写负例。均不是
release artifact-mode，不是人类 QA 签收。

## 4. 负例/零写清单（占位）

- stale revision / wrong designHash / cross-scope / legacy scope：`<pending>`
- under-constrained：策略待 D-A13；当前保守 fail-closed（已有 source-mode 证据）
- solver conflict / over-constrained：candidate artifact-layout 已有 deep-equal 零写负例（公共码通用 `sketch/edit-batch-invalid`，内部稳定码在 error）；release artifact-mode 待执行
- redundant（`REDUNDANT_OKAY` warning）：`<pending>`；不得写成零写失败
- output unavailable 原因矩阵：`<pending>`
- feature consume stale/invalid RegionRefV2：`<pending>`
- 每项须记录稳定码、前后 ECSql/设计 head、零写证明

## 5. Release/QA 门（占位）

| 门 | 命令 | 结果 |
|---|---|---|
| manifest verify / verify-files | `release-manifest.mjs` | `<pending>` |
| release hygiene | `check-release-hygiene.mjs --mode release` | `<pending>` |
| release gate | `release-gate.ps1` | `<pending>` |
| verify-stack Release | `verify-stack.ps1 -ContractGateMode Release` | `<pending>` |
| 部署顺序 backend→web | runbook | `<pending>` |
| 回滚对 + 演练 | digest-pinned pair | `<pending>` |

## 6. 签收（待填）

| 角色 | 姓名 | 日期 | 结论 |
|---|---|---|---|
| 实现 owner（不得自签 QA） | `<pending>` | — | — |
| 独立 QA/Q1 | `<pending>` | — | — |
| release owner | `<pending>` | — | — |
| CCB/ARB（若决策触发） | `<pending>` | — | — |

## 7. 不宣称

- 本文件空白处不是 PASS；source-mode/独立子代理结果不能填成 artifact-mode/人类 QA 通过。
- 未满足 D-A13/D-A14/outputState/relations 决策与 release 门前，不得宣称 S4f 完成或发布。
- 不包含私有源码、native 构建证据、密钥或客户数据。
