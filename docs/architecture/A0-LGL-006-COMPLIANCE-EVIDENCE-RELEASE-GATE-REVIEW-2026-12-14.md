# A0 合规证据、发布门与复审机制（LGL-006）

> **状态：A0 工程侧登记（E0）；Legal 未确认；非授权 / 非法律意见。** 版本 **v0.1**（2026-12-14）。
> 本文件登记“现有门能证明什么/不能证明什么”，**不是**合规结论、**不是**发布批准、**不是** QA/Legal 签收、**不是**发布证据。
> 日期：2026-12-14
> 槽位：A0
> 关联 taskId：**LGL-006**（合规证据、发布门与复审机制）
> registry 状态：`listed-blocked`（Legal 未闭合；未开始；release 仍 blocked；无发布）
> 证据等级：E0（治理工件）；本文件**未执行**任何发布门/扫描/构建命令；未取得任何签收。
> 缩略引用：`registry` = `docs/superpowers/specs/phase1-task-registry.json`；`r1a` = `docs/RELEASE-backend-20261214-r1a.md`；`ADR-*` = `docs/architecture/` 下同名 ADR 文件。

---

## 1. 现有门清单（工具证明边界）

> 关键口径（原文）：**“工具只证明本地文件存在/字节一致，不证明 SBOM 合法或签名有效”**（`docs/RELEASE-CHECKLIST.md` L72-73；`scripts/release-gate.ps1` L25-27）。

| 门 | 命令/文件 | 证明什么 / **不**证明什么 | 当前结果（2026-12-14） | 未执行项 | owner（角色） |
|---|---|---|---|---|---|
| release hygiene（7 项检查） | `node scripts/check-release-hygiene.mjs --mode local\|ci\|release`；检查 ID：`images.pinned`/`release.profile`/`build.scripts`/`contract.shipped`/`provenance.public`/`manifest.release`/`secrets.defaults`（mjs L104-112、L8-37） | 证明：镜像 pin/profile/构建脚本/发布契约版本/公开 provenance 边界/manifest 结构+evidence 条目+文件字节重算/默认密钥。**不**证明：SBOM 内容合法/完整、签名有效、许可证合规、ACIS/GPL/NODS artifact 清白 | 本文件**未执行**；CI 以 `--mode ci` 运行（`.github/workflows/ci.yml` L193-198），本次未复核实际 CI 结果；r1a 发布记录称 release-gate 全量门未通过（r1a L89-95） | release 模式本地运行与结果归档 | Release/A0 |
| release gate（发布门总入口） | `powershell -File scripts/release-gate.ps1 -ExpectedSha256 ... -ManifestPath ... -VerifyManifestFiles -ExpectedSourceCommit ... -ExpectedTag ...` | 证明：hygiene、产物 SHA256、产物 provenance 来源、限流姿态、镜像标签、manifest 结构/策略、release profile 镜像解析、verify-stack Release。**不**证明：registry 侧 digest 真实性（脚本不联网）、签名身份/验签、SBOM 语义、Legal 结论 | **未执行**；已有记录：r1a 称全量门未通过（r1a L89-95） | 全部门参数化运行 | Release |
| release manifest verify | `node scripts/release-manifest.mjs verify / verify-files --require-native-provenance --require-release-evidence` | 证明：manifest 结构、必填 native provenance、至少 1 个 sbom/1 个 signature 或 attestation/1 个 provenance 条目、文件存在与 SHA-256 一致。**不**证明：SBOM 内容正确、签名有效、清单与 registry 一致 | 未执行（无真实 manifest；r1a 未生成，r1a L93-94） | 生成+verify+verify-files | Release |
| 契约 bundle | `node scripts/check-contract-bundle.mjs --mode ci\|release --artifact <provenance>` | 证明：bundle 与源码事实（版本/哈希/manifest）一致；release 额外要求 clean source 且 source commit 为 HEAD 祖先（mjs L113-155）。**不**证明：功能正确、发布就绪、许可合规 | 本文件未执行；r1a 记录 release 模式契约门 OK（r1a L60-64），但该记录不覆盖 SBOM/签名 | 当前工作树复跑 | SP1/Release |
| verify-stack Step G | `powershell -File scripts/verify-stack.ps1 -ContractGateMode Release`（默认 Release） | 证明：web 镜像静态 bundle 与 MS `/rpc/metadata` 的 `LubanFeatureRpcInterface` 同代/兼容；无法核验或不兼容即 FAIL（ps1 L729-744+）。**不**证明：产品功能、全量 e2e、许可合规 | 未执行（本文件） | 真栈运行并归档 | Q1/Release |
| CI 契约与一致性门 | `.github/workflows/ci.yml` L123-198：contract freeze、modeling freeze、RPC validator freeze、C0 v1 freeze、命名 allowlist、contract bundle ci、能力账本、feature-platform consistency、ops 脚本测试、release hygiene ci | 证明：仓库内契约/命名/账本/脚本一致性。**不**证明：SBOM/许可证/ACIS/GPL/NODS 合规；**无**许可证扫描步骤 | 未复核实际 CI 结果 | CI 实跑结果归档 | CI/SP1 |
| 合规级门（**当前不存在**） | —（无脚本/无 CI job） | 目标：SBOM 生成与语义校验、签名验签与身份绑定、许可证 allow/deny 扫描、ACIS 组件清单、GPL/`slvs.node` artifact 扫描、NODS artifact/开关/缓存扫描、源 offer 追踪、Legal 证据登记 | **未实现** | 全部 | Legal/Release/A0 |

制度性复审依据：`docs/architecture/EXCEPTIONS.md` L116-120（每季度复核全部例外；到期关闭或升级 ADR；不得绕过安全/许可/数据迁移红线）；`docs/DEVELOPMENT-RULES.md` L255-256（例外登记季度审计；架构审计含许可/SBOM，季度）。当前**无最近执行记录**。

---

## 2. 发布等级定义（A0 提议草案，`proposed`，未获批准）

> 本节是 A0 为 LGL-006 登记的门槛草案，状态 `proposed`；**不是** CCB/Owner 批准、**不是**发布政策变更、**不是**任何既有 release 的追认。

| 等级 | 定义 | 最小要求 | 当前是否满足 |
|---|---|---|---|
| **L0 本地开发** | dev compose/本地栈，不对外 | 不得作合规/生产声明；不进入发布渠道 | 不适用（非发布） |
| **L1 CI 候选** | 仓库 CI 一致性候选，不对外分发 | CI 契约/构建/测试门；无 SBOM/签名/Legal | CI 未复核（本文件） |
| **L2 公开预览 Pre-release** | 外部可体验的非生产候选（r1a 属此类） | 诚实披露缺项（SBOM/签名/QA/回滚对）；禁止生产/合规/SLA 承诺；记录回滚目标；不允许 on-prem/客户端形态 | 仅“披露”层面有记录（r1a L1-8/L89-100）；无合规门、无签收 |
| **L3 工业发布** | 可对外承诺的工业级发布 | SBOM（按发布单元）、签名/attestation + 验签身份、独立 QA（Q1/独立 runner）、Legal 书面结论（ACIS 分发/GPL/on-prem/NODS/出口）、release manifest（`--require-release-evidence` + `verify-files`）、回滚对（N-1 及数据回滚）、verify-stack Release 全绿、stop-ship 清零 | **否**（r1a 缺 SBOM/签名/manifest/独立 QA；1.92 回滚对不存在） |
| **L4 生产发布** | 生产 SLA/对外服务 | L3 全部 + HA/DR/PITR/备份恢复演练、可观测/SLO、安全评审、事件响应、Release owner 签收、生产监控 | **否**（未建立/未演练） |

说明：

1. r1a 的公开记录自述为“非工业发布，非生产可用”（r1a L1-8）；按本草案属 **L2**，但 L2 的“披露”不构成合规证据。
2. 任何等级跃迁必须补齐上一级全部要求；不得以“预览已发布”推导 L3/L4 可用。
3. 本等级表若与 Owner/CCB 决定冲突，以 Owner/CCB 为准；A0 不自行提升等级。

---

## 3. 每次发布候选前扫描清单（目标态）

| 扫描项 | 目标证据 | 命令/文件 | 当前状态（2026-12-14） |
|---|---|---|---|
| SBOM 生成/校验 | 每个发布单元 SBOM + digest 归档 | 无生成器（r1a 自述本机无 syft/cdxgen、`npm sbom` 失败，L89-91） | **未执行/缺失** |
| 签名/attestation + 验签 | 镜像/清单/产物签名与可验证 provenance | 无 cosign/密钥（r1a L92-93） | **缺失** |
| ACIS artifact 清单扫描 | 产物内 ACIS 组件与版本清单（ADR-G0-19 D-D 3） | 无扫描脚本 | **未实现** |
| GPL/`slvs.node` artifact 扫描 | 产物/镜像层/打包脚本中 `slvs.node` 与 GPL 组件检测（D-E 2） | 无扫描脚本（release-gate/hygiene/CI 无 GPL 规则） | **未实现** |
| NODS artifact/开关/缓存扫描 | 产物/路径/构建开关/缓存/CI 的 NODS 检测 | 无规则（见 LGL-003 §4） | **未实现** |
| provenance pin | native Delivery 来源 pin + 公开 provenance 边界 | `release-gate.ps1` provenance 段 + hygiene `provenance.public` | 门存在；本文件**未执行**；r1a 记录 provenance 公开（L23-24） |
| Legal 证据编号 | ACIS/GPL/on-prem/NODS 的书面结论编号 | 无登记（全部 `not-confirmed`） | **未取得** |
| 回滚对（N-1） | 可回滚产物/镜像/数据步骤 | 1.92 回滚对**不存在**；r1a 回滚目标为 1.85 `backend-20261129b`（r1a L96-97/L112-118） | **未形成 1.92 回滚对** |
| 发布等级声明 | 每候选声明等级 + 对应要求 | 本文件 §2（`proposed`） | **未批准/未使用** |

结论：当前**没有任何一次发布候选**能通过本清单；r1a 的公开记录本身已如实披露多数缺项（L89-97）。

---

## 4. 复审 triggers 与记录

### 4.1 triggers（任一触发即复审本文件 §1-§3 与 LGL-004/LGL-005 状态）

1. 新依赖/依赖升级（含 native、求解器、翻译器）；
2. ACIS/native 变更（含 rebuilt addon、op 基线、握手）；
3. GPL/LGPL 后端变更（libslvs/PlaneGCS/Ondsel/Ansatz；链接方式或分发形态）；
4. 新格式/新翻译器/新作业面（STEP/IGES/Parasolid/DWG/DXF 导出等）；
5. 发布等级变化（L2→L3/L4 或新增发布形态）；
6. 例外到期/收紧（EXCEPTIONS 季度审计；D10 失效触发）；
7. Legal 书面结论变化或供应链事件（漏洞/撤回/许可争议）。

### 4.2 复审记录模板（当前：**空 / 未执行**）

| 日期 | 触发 | 范围（文件/能力） | 证据（命令/编号） | 结论 | owner（角色） | 下一步 |
|---|---|---|---|---|---|---|
| — | — | — | — | — | — | — |

规则：复审记录必须写入本文件或后续证据文档；不得只留在聊天/子代理上下文；未执行写“未执行”，不得写 PASS。

---

## 5. 签收矩阵与 release 状态（并列登记，不裁决）

| 角色 | 签收状态 | 说明 |
|---|---|---|
| Legal | **未签** | 无 ACIS/GPL/on-prem/NODS 书面结论；D10 不是许可结论 |
| QA（Q1/独立 runner） | **未签** | r1a 明确“无 Q1/独立 runner 签收；smoke 由发布执行方自测”（r1a L95） |
| Release owner | **未签** | `release-gate.ps1` 全量门未通过（r1a L94） |
| Owner（业务/预算） | 未就发布等级/采购签收 | 本文件不涉及 |

当前事实并列登记（A0 不裁决二者矛盾）：

1. 发布记录：tag `backend-20261214-r1a` 作为 GitHub **Pre-release** 存在（r1a L11-17）；同时自述**未提供 SBOM、签名/attestation、release-manifest，也未取得独立 QA 签收；1.92 回滚对不存在**（r1a L1-8/L89-97）。
2. registry/gate 口径：`gateBaseline` 为“无 release”（registry L7）；LGL-006 验收为“release 仍 blocked；无发布”（registry L8744）。
3. 结论：以上两条**同时为真**（预览记录存在 vs 合规/工业发布门未通过）；A0 只登记，不把预览存在解释为发布批准，也不把 registry 口径解释为预览不存在。

---

## 6. 不宣称清单

- 不宣称合规门已执行、已可执行或已通过。
- 不宣称已有 SBOM、签名/attestation、release-manifest、独立 QA 或回滚对。
- 不宣称 Legal/QA/Release 已签收，或发布等级定义已获批准。
- 不宣称 r1a 可生产、可合规、可对外 SLA。
- 不宣称 release 已解除 blocked 或“无发布”口径已变更。
- 不宣称本文件是发布证据、Legal 意见或任务完成。

---

## 7. 关联任务与验收对照（LGL-006；registry L8733-8753）

| 验收点（registry L8744） | 本文对应 | 当前结论 |
|---|---|---|
| 合规门可执行 | §1（packaging/provenance/契约门可执行；合规级门不存在）+ §2 | 部分：工程门存在；合规门**未实现** |
| 每次发布候选前扫描 | §3 清单 | 清单已登记；**未执行** |
| 复审 trigger 记录 | §4 triggers + 模板 | triggers 已登记；执行记录**空/未执行** |
| Legal 签收 | §5 | **未签** |
| release 仍 blocked；无发布 | §5（并列登记） | registry 口径保持；r1a 预览记录存在，未裁决 |
| 总体交付判定 | — | 门与复审机制登记完成（E0）；合规级门未实现；Legal 未签；release 仍 blocked |
