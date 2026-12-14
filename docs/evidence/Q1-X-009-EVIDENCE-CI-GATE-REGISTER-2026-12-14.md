# Q1 X-009 跨仓证据 / 真栈 / CI 门登记册（E0，2026-12-14）

> 日期：2026-12-14
> 槽位：Q1（独立 QA / 证据；SP7）
> 状态：**Q1 工程侧交付（E0）；现状基线登记册；非签收/非批准/非证据执行/非发布**
> 关联 taskId：**X-009**（`docs/superpowers/specs/phase1-task-registry.json:6861-6882`；`phase1Status:"listed-blocked"`；`gate:"G0–G8"`；`evidenceLevel:"E0/E1（流程/门）；E2/E3 执行"`；验收逐字：「CI 门/证据；E2/E3 由 Q1/独立 runner 签收；红测试登记」；notes：「阻塞：Q-005/Q-007 未实现、独立 runner/真栈资源未排期；执行归 Q1；实现 Owner 不能自证。」）
> 证据等级：E0（登记册/现状核对；无执行证据）
> 配套：[`Q1-TEST-STRATEGY-2026-12-14.md`](./Q1-TEST-STRATEGY-2026-12-14.md)、[`Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md`](./Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md)、[`q1-evidence-record.schema.json`](./q1-evidence-record.schema.json)、[`q1-evidence-ledger.json`](./q1-evidence-ledger.json)、[`Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md`](./Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md)、[`Q1-CROSS-REPO-E2E-ORCHESTRATION-PLAN-2026-12-14.md`](./Q1-CROSS-REPO-E2E-ORCHESTRATION-PLAN-2026-12-14.md)

本文件是 X-009 的**现状登记册**：登记基线事实、CI 门覆盖/不覆盖（带 file:line）、证据状态
（**无 evidenceId；全部未签收**）、红测试/known-red（**只从既有登记转录，逐条带出处，不新造、不宣称修复**）、
阻塞与关闭判据（角色，不写日期）、不宣称与验收对照。它**不**声称任何门已建成/已强制，**不**签收任何 E2/E3。

---

## 1. 现状基线表（事实 / 值 / 来源）

| # | 事实 | 值 | 来源 |
|---:|---|---|---|
| 1 | 证据模板状态 | Proposed 模板；不是证据/验收记录/PASS-FAIL 结论；E4 不在模板范围 | `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:3-7` |
| 2 | 真栈执行手册状态 | Proposed；未执行任何启动/测试步骤；不是执行结果/证据 | `TRUE-STACK-RUNBOOK-2026-12-12.md:3-8` |
| 3 | 证据记录 schema（通用 E0–E3） | 本次新建草案 `proposed`（非生效、非 CI 校验对象） | `q1-evidence-record.schema.json`；`Q1-EVIDENCE-REGISTRATION-RULES-2026-12-14.md` |
| 4 | 通用证据台账 | 空骨架；`entries:[]`；未登记任何证据/evidenceId | `q1-evidence-ledger.json`；registry Q-006 notes `:7045`（「证据台账未建立」） |
| 5 | 能力账本 `full` | **0**（`full=0` 不变） | `A0-SLOT-HANDOVER-INDEX-2026-12-14.md:176`；`A0-PAR-005-LEDGER-CHANGE-CONTROL-2026-12-14.md:22` |
| 6 | evidenceId 机器强制 | **无**：账本 136 行均无 evidenceId；overrides 25 条无 evidenceId/批准人；`verify-capability-ledger.mjs` 不检查 evidenceId；`grep evidenceId scripts/ .github/` 仅命中 `scripts/parity/build-onshape-w0-queue.mjs:120` | `A0-PAR-005…:50-52`、`:93`；`A0-SLOT-HANDOVER-INDEX…:149`；只读检索 |
| 7 | QA 独立签收 | **未做/无**（本批 A0 全部 E0/E1；无 E2/E3） | `A0-SLOT-HANDOVER-INDEX…:140`；`RELEASE-BACKEND-20261214-R1A-TRUE-STACK-2026-12-14.md:3-4`、`:91` |
| 8 | 公开 CI workflow / jobs | 1 个 workflow（`.github/workflows/ci.yml`）；5 jobs：`unit` L83–241、`map-parity` L243–268、`map-reconciliation` L270–296（`continue-on-error` L276）、`bff` L298–328、`deploy-scaffolds` L330–449 | `.github/workflows/ci.yml` |
| 9 | CI 不覆盖 | **真栈 e2e、发布镜像 e2e、backend 全量、native ctest** | `.github/workflows/ci.yml:12-13`；`RELEASE-CHECKLIST.md:356-360` |
| 10 | CI 证据/evidenceId 校验 | 无；触发 paths（L25–49、L52–76）不含 `docs/evidence/**` | `.github/workflows/ci.yml:25-76`；只读检索 |
| 11 | `verify-stack.ps1` / `release-gate.ps1` / `release-manifest.mjs` | 按需/发布门脚本，不在 CI 运行；release-manifest 明示「NOT the release gate」 | `verify-stack.ps1:1-55`；`release-gate.ps1:1-29`；`release-manifest.mjs:5-6` |
| 12 | S4/S5 状态 | S4a DONE(E1)；S4b E1+E2 test-only+E2/E3 source-mode；S4c PARTIAL；S4d/S4e/S4f BLOCKED；S5 BLOCKED | `S4-S5-GATE-MATRIX-2026-12-12.md:11-17`、`:3` |
| 13 | S5 前置 | 11 项：MET=0；PARTIAL=3（#2/#5/#6）；NOT MET=6（#1/#3/#4/#7/#9/#10）；DRAFT=1（#8）；DRAFT-IN-PROGRESS=1（#11）；**S5=BLOCKED** | `S5-PREREQ-LEDGER-2026-12-13.md:28-29` |
| 14 | 1.92 回滚对 | **不存在**；上一公开版本 1.85 | `S5-PREREQ-LEDGER…:44`；`docs/dispatch/2026-12-14/README.md:44` |
| 15 | R1 决策 | R1-2/R1-3/R1-4 共 **26 条**（D-R12-1..8、D-R13-1..8、D-R14-1..10）**全部待决**；三份 AIRR Proposed/未批准 | `R1-DECISION-STATUS-REGISTER-2026-12-14.md:24-34`、`:42-44` |
| 16 | 独立 runner / 真栈资源 | **未排期** | registry Q-005 `:7021`、Q-007 `:7069`、X-009 `:6877` |
| 17 | 既有 r1a 真栈 smoke | verify-stack 16/17 通过 1 WARN exit 0；发布镜像 UI smoke 2 passed/1.6m；**不是全量 e2e、无独立 QA 签收、无 SBOM/签名/attestation** | `RELEASE-BACKEND-20261214-R1A-TRUE-STACK-2026-12-14.md:3-4`、`:45-58`、`:61-74`、`:89-95` |
| 18 | known-red（当前主登记） | `feature-manifest.test.mjs` 6/39 fail（main，未修复）；KI-2026-12-13-01 OPEN（产品未修） | `docs/dispatch/2026-12-14/README.md:45`；`KNOWN-ISSUES-2026-12-13.md:7-20` |
| 19 | 跨槽位阻断 | D-R12/13/14 未裁决；1.92 回滚对不存在；release 缺 SBOM/签名/独立 QA；feature-manifest 6/39 fail；账本 full=0 | `docs/dispatch/2026-12-14/README.md:41-46` |

---

## 2. CI 门清单（覆盖 / 不覆盖）

### 2.1 已定义的自动化门（`.github/workflows/ci.yml`，只读）

| 门 | 行号 | 覆盖 | 不覆盖 |
|---|---|---|---|
| Contract freeze（J1.2） | L123–127 | Feature RPC/`LubanRpcInterface` `interfaceVersion` 与导出表面 token 流哈希 | 运行时/真栈 |
| Modeling contract freeze | L129–132 | additive modeling surface | RPC/backend/release 授权 |
| RPC validator freeze | L134–139 | `shared/src/rpc/v2-fields.ts` 整模块 token 冻结 | 导出声明（由 contract-freeze 覆盖） |
| C0 v1 freeze | L141–146 | v1 草图/FeatureOp/RPC 方法/工具登记机械冻结；只读（CI 不跑 `--update`） | 真栈 |
| P0-11 naming allowlist | L147–148 | AST/JSON/paths only-decrease | — |
| Contract bundle（T1-A） | L150–154 | semver/版本/哈希/IPC/建模哈希；`--mode ci` fail-closed | 真栈 |
| Capability ledger freshness | L156–161 | 重生成比对已提交账本；生成器不在 CI 运行 | evidenceId/E2/E3 独立性/升级批准（`A0-PAR-005…:93`） |
| Feature-platform consistency（S5-06） | L163–168 | 投影 vs 账本/registry 交叉校验；exit 1 drift / exit 2 缺失 | 逐行证据质量/批准 |
| Ops script tests | L170–191 | `scripts/*.test.mjs`（含 release-manifest、release-evidence、e2e-baseline、hygiene、DR、bench 等） | 真栈 |
| Release hygiene（J3.3，ci 模式） | L193–198 | local/ci waiver 下镜像 pin/构建脚本/契约/manifest/默认密钥审计 | `release` 模式（忽略 waiver）不在 CI |
| First-party build + web production build | L200–213 | shared→editor-common/editor-backend/editor-frontend→viewer→web 顺序构建 | 真栈 e2e |
| CI test coverage guard | L215–221 | 缺 test script/文件 fail-closed | 真栈 |
| Unit tests | L223–232 | shared/editor-backend/editor-frontend/viewer/web | 真栈/e2e |
| Typecheck / Lint | L234–241 | shared/editor-frontend/viewer lint；web `tsc --noEmit` + lint | — |
| BFF typecheck/单测 | L298–328 | `services/bff` | 真栈 |
| MAP harness / registry 结构 | L243–268 | harness + registry/page-map 结构（fail-closed）+ parity tests | 对账目标 |
| MAP reconciliation（非阻断） | L270–296 | `validate-registry.mjs --expect 122`（`continue-on-error` L276，预期 UNRECONCILED） | 阻断门（非阻断） |
| Deploy scaffolds | L330–449 | compose 默认/container profile + k8s 渲染安全姿态（离线语法，不启动） | 运行时/真栈 |

### 2.2 按需门（不在 CI）

| 门/脚本 | 覆盖 | 不覆盖 | 来源 |
|---|---|---|---|
| `scripts/verify-stack.ps1` | Step A health、B 登录/数据链、C WS cookie 握手、D native dev-build 横幅、E web 镜像陈旧、F hub 挂载/陈旧、G web/MS Feature RPC 契约（默认 `-ContractGateMode Release` fail-closed）；exit 0/1 | 不覆盖特性/几何语义（RUNBOOK `:160-161`）；不入 CI | `verify-stack.ps1:1-55`、`:206-829` |
| `scripts/release-gate.ps1` | release hygiene（`--mode release`）、产物 SHA256/provenance、manifest verify/verify-files、release profile 镜像解析预检、verify-stack；exit 0/1 | 不联网核对 registry digest/SBOM 语义/验签（脚本头 L25–27）；不入 CI | `release-gate.ps1:1-29`、`:291-311` |
| `scripts/release-manifest.mjs` | manifest 结构/策略/文件字节（`verify-files`）；`verify-runtime` 单次无认证 GET；exit 0/1/2 | 非 release gate；只证明文件存在/字节一致，不证明 SBOM 合法/签名有效（L35–40） | `release-manifest.mjs:5-51` |
| `scripts/e2e-*.ps1`（本地编排） | 本地 e2e 运行（非隔离/非 CI） | 无隔离编排/独立签收 | `scripts/` 目录清单；`TRUE-STACK-RUNBOOK…:170-190` |

### 2.3 未覆盖 / 未建成（事实）

- **无隔离真栈 e2e CI 门**（`ci.yml:12-13`；提案见 `Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md` §4，未接线）。
- **无证据 schema/台账/hash 链校验**（无脚本；`q1-evidence-ledger.json` 空骨架，未被 CI 校验）。
- **无 evidenceId 机器强制**（`A0-PAR-005…:50-52`、`:93`；`A0-SLOT-HANDOVER-INDEX…:149`）。
- **无独立 runner 执行/签收流程**（未排期：registry `:7021`、`:7069`、`:6877`）。
- **无合规级门**（SBOM 语义/签名验签/GPL/NODS artifact 扫描；`A0-SLOT-HANDOVER-INDEX…:150`）。

---

## 3. 证据状态表（无 evidenceId；全部未签收）

> 说明：下表转录 `docs/evidence/` 既有记录的存在与自述范围；**所有行均无 evidenceId（未登记）、
> 无 Q1/独立 runner 签收**。`evidenceId` 列全部为「无（未登记）」；不伪造 ID/计数/结果。
> 通用记录格式见 `q1-evidence-record.schema.json`（proposed）；台账 `q1-evidence-ledger.json` `entries:[]`。

| 记录（`docs/evidence/`） | 记录自述范围/结果（转录） | evidenceId | 等级（记录自述） | 独立 runner/QA 签收 | 隔离栈/fresh DB | release artifact-mode |
|---|---|---|---|---|---|---|
| `EVIDENCE-RECORD-TEMPLATE-2026-12-12.md` | Proposed 模板；不是证据 | 无 | —（模板） | — | — | — |
| `TRUE-STACK-RUNBOOK-2026-12-12.md` | Proposed 执行手册；未执行 | 无 | —（手册） | — | — | — |
| `S4F-EVIDENCE-PACKAGE-SKELETON-2026-12-12.md` | 占位骨架（非证据） | 无 | — | — | — | — |
| `S4F-TRUE-STACK-E2-RPC-2026-12-12.md` | source-mode E2/E3；candidate artifact-layout (local, non-release) E2/E3/mirror/零写/output 矩阵 | 无（未登记） | E2/E3（自述） | 否（人类 QA 未完成） | 否（既有 release 栈代理） | 否 |
| `S4B-TESTONLY-E2-PLANNERS-2026-12-13.md` | E2 test-only 规划器集成 2 passed/20.0s | 无 | E2（自述，test-only） | 否 | 否 | 否 |
| `S4B-PRODUCT-E2-2026-12-13.md` | 产品 E2 2 passed/49.8s；1.94 local candidate 复跑 | 无 | E2（自述） | 否 | 否（source-mode + release 栈代理） | 否 |
| `S4B-PRODUCT-E3-2026-12-13.md` | 产品 E3（output ON）2 passed/37.3s；1.94 local candidate 复跑 | 无 | E3（自述） | 否 | 否 | 否 |
| `S4B-WEB-PLANNERS-STATIC-2026-12-13.md` / `S4A-WEB-PLANNERS-STATIC-2026-12-12.md` | E1 静态（单测/typecheck/lint） | 无 | E1（自述） | 否 | — | — |
| `S4F-OUTPUTSTATE-2026-12-13.md` / `S4F-REASON-MATRIX-2026-12-13.md` | outputState/原因矩阵（E3 观测/单测；candidate 复跑）；非 release/QA | 无 | E1–E3（自述，限定） | 否 | 否 | 否 |
| `S5-SEED-PILOT-E2E-2026-12-13.md` | pilot 2 passed/1.1m（1/111 spec）；0 V1 草图写；单次运行/非独立 runner | 无 | 自述不作为正式 E2/E3（L62、L85） | 否 | 否（仅 Vite 隔离；既有 release stack） | 否 |
| `S5-BATCH1-E2E-2026-12-13.md` | Batch1 7 passed/6.0m（5 spec/6 测试）；`variables-ui` BLOCKED | 无 | test-only 真栈绿色（自述） | 否 | 否 | 否（1.94 candidate） |
| `RELEASE-BACKEND-20261214-R1A-TRUE-STACK-2026-12-14.md` | verify-stack 16/17 PASS 1 WARN exit 0；发布镜像 UI smoke 2 passed/1.6m | 无 | 本机 artifact smoke + 发布镜像 UI smoke（非全量 e2e） | **否**（L3–4、L91） | 否（本机 artifact + 发布镜像） | 部分（artifact MS，非全量门） |
| `S4-S5-GATE-MATRIX-2026-12-12.md` | 切片状态/门禁矩阵（记录既有运行） | 无 | 计划/门禁证据 | 否 | — | 否 |
| `S5-PREREQ-LEDGER-2026-12-13.md` | S5 11 项前置账本（0 MET） | 无 | E1（规划/只读核查） | 否 | — | — |
| `S5-E2E-V1-SEED-INVENTORY-2026-12-13.md` | 111 spec 盘点与 M/R/L 处置建议 | 无 | test-only 盘点/设计 | 否 | — | — |
| `KNOWN-ISSUES-2026-12-13.md` | KI-2026-12-13-01 OPEN（产品未修） | 无 | 已知问题登记 | — | — | — |
| `S2-DEAD-CODE-AUDIT-2026-12-12.md`、`S3-V2-ONLY-ROUTE-STATIC-2026-12-12.md`、`S3-E2E-V2-ONLY-INVENTORY-2026-12-12.md`、`VERSION-UNIFICATION-2026-12-13.md`、`A0-ITWIN-FORK-SYNC-AND-REBUILD-REGISTER-2026-12-14.md` | E1 静态/只读/本地记录 | 无 | E1（自述） | 否 | — | — |
| `A0-SEC-004-SECRET-SCAN-2026-12-14.md` | E1 公开工作树只读密钥扫描（限定范围；非全平台结论、非 QA） | 无 | E1 | 否 | — | — |
| `VS-0-BASELINE-BLOCKED-2026-12-12.md` | BLOCKED preflight；未执行 true-stack E2/E3 | `PREFLIGHT-VS0-2026-12-12-0001`（自述为预检记录，非 E0–E3 证据） | E3（计划；未执行） | 否 | — | — |

**汇总事实**：
- 通用 `evidenceId`（`E<level>-YYYY-MM-DD-NNNN`）：**0 条已登记**（台账 `entries:[]`）。
- Q1/独立 runner 签收的 E2/E3：**0 条**（`A0-SLOT-HANDOVER-INDEX…:140`；`RELEASE-BACKEND-…r1a…:91`）。
- 能力 `supported`/`full`：**0**（`full=0`；`A0-SLOT-HANDOVER-INDEX…:176`）。

---

## 4. 红测试 / known-red 登记表（只转录既有登记，逐条带出处）

> 规则：红即红；失败/跳过/阻塞必须登记 `redTestIds` 与原因；不得 skip/重跑/放宽断言；不得写“基本通过”
> （`EVIDENCE-RECORD-TEMPLATE-2026-12-12.md:29-30`、`:65`）。**本表只转录既有登记；不新造、不宣称修复、
> 不改变任何状态。** 当前无统一红测试总登记册（无 evidenceId/无台账）；以下为散见登记的汇总视图。

### 4.1 产品已知问题 / 主分支已知红（非 AIRR known-red 表）

| # | 红项 / known-red | 状态 | 出处 |
|---:|---|---|---|
| K1 | `scripts/feature-manifest/feature-manifest.test.mjs` 在 main 上 **6/39 fail**（anchor/golden/21-22 漂移），已登记 R1-4 known-red，未修复 | 未修复；R1-4 必须修正；修复前不得宣称 `--check` 绿 | `docs/dispatch/2026-12-14/README.md:45`；`AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1043` |
| K2 | KI-2026-12-13-01：纯 Bottom 视图面拾取回退可能解析到平行顶面（`OnshapeSelectTool.pickFaceUnderCursor`/`brep-topology.ts` 预热说明）；test-only 规避（`draft-ui`） | **OPEN**；产品未修；owner SP6 | `KNOWN-ISSUES-2026-12-13.md:7-20` |
| K3 | S5 e2e `variables-ui.spec.ts`：legacy 草图尺寸标签/`getSketchRpc` 表达式路径；v2 变量-尺寸表达式传播未交付 | **BLOCKED / 未修改**（不伪迁） | `S5-BATCH1-E2E-2026-12-13.md:45`；`S5-PREREQ-LEDGER-2026-12-13.md:45` |

### 4.2 R1-2 §7.8 known-red（`AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md:967-981`）

| # | 项 | 状态（原文摘要） | 出处 |
|---:|---|---|---|
| A1 | `HistoryRowV192`/`HistoryPortV192` 等重复形状 | 现存；R1-2 实现后移除，之前为 known-red | L971 |
| A2 | `feature-executor` 在 production barrel | 现存；R1-2 实现后移除 export | L972 |
| A3 | `getHistoryTree` default-off、web 仅诊断 | 现存；R2/R3 才切产品 | L973 |
| A4 | `getFeatureTree` 仍是产品树且决定只读 | 现存；R3/2.0 才替换 | L974 |
| A5 | native `Undo`/`Redo` 仍是产品 undo | 现存；R2/R3 才统一 | L975 |
| A6 | shared lint 8 个 main 既有错误 | 既有债务；本切片不得新增 | L976 |
| A7 | X-41 检查入 `.bim` legacy fixture 缺口 | R1-3 补；不宣称完整回归 | L977 |
| A8 | 1.96 工作树 train 未冻结/未发布；1.95 已发预览候选（1.93–1.95 已签 X-43） | 由 CCB 记录；不得把预览候选当工业冻结/生产发布 | L978 |

### 4.3 R1-3 §7 known-red（`AIRR-R1-3-SKETCH-SEMANTICS-2026-12-14.md:816-826`）

| # | Known-red | 证据 | 本切片处理（原文摘要） | 出处 |
|---:|---|---|---|---|
| B1 | shared lint 8 个 main 既有错误 | AIRR-R1-1a §7 | 不新增；独立债务清理，不得删除断言 | L820 |
| B2 | 私有全量 5 个 native/kernel 失败（N9 save guard、sweep frame、twist NAPI×2、model-ir case） | AIRR-R1-1a §7（类别级） | 与本切片无关；不得算 R1-3 失败/通过 | L821 |
| B3 | face 草图持久面引用身份未验证 | `sketch-face-plane.spec.ts:31-35`（NOT RUN annotation） | 本切片试图闭合 A2；未闭合前不得宣称 | L822 |
| B4 | X-41 检查入 `.bim` 草图 fixture 缺失 | AIRR-R1-1a `:359-366` | R1-3 接管；未补则写“未执行/缺口” | L823 |
| B5 | 生产 solver 未接线 | `sketch-ir.ts:9209-9219`；ADR-MAP-21 D-21.5 | 不宣称 solve/preview 产品可用 | L824 |
| B6 | 1.92 回滚对/2.0 发布不存在 | R0 §5 | 不发布；回滚仅代码/契约级 | L825 |
| B7 | 私有 backend resolver 与 shared matcher 顺序不一致 | FZ-04 C2 `:779` | 本切片要求收敛；未收敛不得合并 | L826 |

### 4.4 R1-4 §7.7 known-red（`AIRR-R1-4-FEATURE-DEFINITION-2026-12-14.md:1039-1051`）

| # | 项 | 状态/处置（原文摘要） | 出处 |
|---:|---|---|---|
| C1 | `scripts/feature-manifest/feature-manifest.test.mjs` 6/39 fail（§2.4） | R1-4 必须修正 anchor 硬编码、golden 漂移、21 vs 22 手写表；修复前不得宣称 `--check` 绿 | L1043 |
| C2 | manifest `paramsSchema` 是 shadow，字段名与真实 `FeatureParams` 不符（`creationType/profiles/endOffset` vs `profile/distance/sketchId`） | 新登记的重大 known-red：禁止逐字迁移为可执行 wire schema；source 必须从真实 params/backend zod 重新 authoring，并加 parity 测试（D-R14-7） | L1044 |
| C3 | `golden-vectors.json` `b62887…` vs artifact `92a22c…` | 有意更新 golden 并评审；记录旧值作废 | L1045 |
| C4 | `verify-feature-platform-consistency` 2 warnings | `CAPABILITY-LEDGER.md` 重生成；`PartStudio/extrude` live-required 保留事实，不伪造证据 | L1046 |
| C5 | `FeatureFormModel` 无消费者 | R3 消费生成 form schema；R1-4 不新增消费者，保留 info | L1047 |
| C6 | `feature-executor.ts` 仍从 barrel 导出 | R1-2 处理；R1-4 不改变，登记 | L1048 |
| C7 | shared lint 8 个既有错误 | 既有债务；R1-4 不得新增 | L1049 |
| C8 | 旧文档 `.bim` fixture 缺口 | R1-3/R1-5；R1-4 只用 params 级 fixture，不宣称完整回归 | L1050 |
| C9 | 1.96 工作树 train 未冻结；1.93–1.95 已签 X-43、1.95 已发预览候选 | CCB 记录；不得把预览候选当工业冻结/生产发布 | L1051 |

> 说明：`AIRR-R1-2…:980` 的「冻结矩阵 1.95 行 C-1/C-2 状态冲突已于 2026-12-14 由 A0 更正，不再列为当前 known-red」
> 不在上表（原文已注明不再列为当前 known-red）。

---

## 5. 阻塞与关闭判据（角色；不写日期）

| # | 阻塞项 | 现状（来源） | 关闭判据（角色/动作） |
|---:|---|---|---|
| 1 | **Q-005 未实现**（隔离真栈 e2e / CI 门 / 独立 runner 签收） | `listed-blocked`（registry `:7005-7026`）；`Q1-TRUE-STACK-CI-GATE-PLAN-2026-12-14.md` 为计划/未接线 | Owner/模块 owner 授权并指定独立 runner/资源；Q1（或指定 runner）在隔离栈执行 E2/E3；QA/Q1 签收；CI 写者/Release owner 接线（不写日期） |
| 2 | **Q-007 未实现**（跨仓 e2e 编排） | `listed-blocked`（registry `:7053-7073`）；`Q1-CROSS-REPO-E2E-ORCHESTRATION-PLAN-2026-12-14.md` 为计划 | Q-005 实现 + S1–S3/S4/S5 切片闭合 + 配对产物/资源就位；由 Q1 更新编排并交 QA 复核 |
| 3 | **独立 runner / 真栈资源未排期** | registry `:7021`、`:7069`、`:6877`；`A0-SLOT-HANDOVER-INDEX…:140` | Owner/模块 owner 指定独立 runner（不得为实现 Owner）并确认资源；Q1/独立 runner 执行；QA/Q1 签收（不写日期） |
| 4 | **R1 26 条决策待决** | `R1-DECISION-STATUS-REGISTER…:24-34`；三份 AIRR Proposed（`:42-44`） | Owner/ARB/CCB 逐条签署；CCB 受理转 Approved（不由本登记册代签）；配对确认 |
| 5 | **S5 11 项前置 0 MET；S4/S5 切片 BLOCKED** | `S5-PREREQ-LEDGER…:28-29`；`S4-S5-GATE-MATRIX…:11-17` | 各切片 owner 按 ledger 逐项关闭；CCB/ARB/Legal 签字；Release owner 产物/回滚对；Q1 独立证据与签收 |
| 6 | **paired 2.0/窗口产物、1.92 回滚对缺失** | `S5-PREREQ-LEDGER…:35`、`:44`；`dispatch README:44` | SP3 backend owner + Release owner 构建/发布/保留 digest-pinned 回滚对；Release owner 发布门 |
| 7 | **native provenance pin 缺失/不可信** | `S5-PREREQ-LEDGER…:38`；`VS-0-BASELINE-BLOCKED-2026-12-12.md` | SP2 native + Release owner 提供脱敏 provenance.public.json 与 digest/握手；LGL/公私边界审查 |
| 8 | **evidenceId 未机器强制 / 无证据校验器** | `A0-PAR-005…:50-52`、`:93`；`A0-SLOT-HANDOVER-INDEX…:149`；`q1-evidence-ledger.json` 空 | C1/Q1 实现校验器（schema/链/边界/append-only）并由 C1/Q1 复核；CI 写者接线（提案见 Q-006 §8） |
| 9 | **无独立 QA 签收 / 无 SBOM/签名/attestation** | `A0-SLOT-HANDOVER-INDEX…:140`；`RELEASE-BACKEND-…r1a…:92-94` | QA/Q1 对独立 E2/E3 签收；Release owner 补齐 SBOM/签名/attestation/release-manifest 并跑 release gate |
| 10 | **known-red 未关闭**（K1/K2/K3/A1–A8/B1–B7/C1–C9） | §4 表 | 各归属 owner/切片按各条处置修复或登记；Q1 独立复验后按规则更新；**不得由实现 Owner 自证** |
| 11 | **Owner 开工/授权** | `SLOT-Q1.md:1-4`（派工单为待认领草案）；RUNBOOK `:35-36` | Owner/模块 owner 确认认领与授权范围（本登记册不认领、不代签） |

---

## 6. 未执行清单（如实）

1. 未执行任何测试/构建/e2e/真栈/E2/E3；未运行 `ci.yml`、`verify-stack.ps1`、`release-gate.ps1`、`release-manifest.mjs`。
2. 未签收任何 E2/E3；未登记任何 evidenceId；未建立/强制证据校验器；未修改 `scripts/`、`.github/`。
3. 未修复/关闭任何红测试/known-red；未新造 any 红测试项。
4. 未排期独立 runner/资源；未写日期/人名；未修改产品/测试/模板/RUNBOOK/既有文档；未运行 git；未 commit/push。

---

## 7. 不宣称清单

- 不宣称 CI 门/证据门已建成、已接线或已机器强制；不宣称 evidenceId 已实现；不宣称证据台账已建立为强制台账。
- 不宣称任何 E2/E3 已签收或 `result=PASS` 为独立证据；不宣称既有 source-mode/candidate/非隔离运行是正式 E2/E3。
- 不宣称任何红测试/known-red 已修复、已关闭或被移除；不宣称 `full=0` 有变化或任何能力 `supported`/`full`。
- 不宣称 Gate/Stage/Release/版本冻结变化；不宣称 1.92 回滚对存在或 r1a 是全量发布证据。
- 不包含私有源码、私有路径、密钥、native 构建证据或客户数据；不代替 Owner/CCB/ARB/Legal/QA 签字。

---

## 8. 关联任务与验收对照（X-009）

> registry `phase1-task-registry.json:6861-6882`：title「跨仓证据/真栈/CI 门」；`dependencies:"P-12/Q-C1；执行依赖 Q-005/Q-007"`；
> `acceptance:"CI 门/证据；E2/E3 由 Q1/独立 runner 签收；红测试登记"`；`evidenceLevel:"E0/E1（流程/门）；E2/E3 执行"`；
> `phase1Status:"listed-blocked"`；`gate:"G0–G8"`；notes「阻塞：Q-005/Q-007 未实现、独立 runner/真栈资源未排期；执行归 Q1；实现 Owner 不能自证。」

| 验收点（registry 原文） | 本文对应章节 | 结论 |
|---|---|---|
| 「CI 门/证据」 | §1 现状基线表；§2 CI 门清单（覆盖/不覆盖 + file:line）；§3 证据状态表 | **现状已登记**；CI 门未建成/未强制；无 evidenceId；全部未签收 |
| 「E2/E3 由 Q1/独立 runner 签收」 | §3（签收列全「否/未签收」）；§5 关闭判据（QA/Q1 签收；实现者不自证） | **未签收**；独立 runner 未排期；规则已登记（Q-001/Q-006） |
| 「红测试登记」 | §4（K1–K3、A1–A8、B1–B7、C1–C9，逐条带出处；只转录） | **已转录登记**；不新造、不宣称修复 |
| notes「阻塞：Q-005/Q-007 未实现、独立 runner/真栈资源未排期；执行归 Q1；实现 Owner 不能自证。」 | §5（阻塞与关闭判据）；§6；§7 | 满足（如实登记阻塞/未执行，不自证） |
