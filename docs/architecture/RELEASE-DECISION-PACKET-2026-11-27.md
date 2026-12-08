# Release Gate G-R1..R9 决策包（2026-11-27）

> **2026-11-30 owner update：approved industrial RC preparation (D30-1), but no
> publish/RC yet; Release Owner must be explicitly named and G-R9 recorded; RC
> remains not executable until G-R1..R8 evidence.** See
> [OWNER-DECISIONS-2026-11-30-PHASE30.md](./OWNER-DECISIONS-2026-11-30-PHASE30.md).
>
> **Decision packet — not an approval, not release evidence; RC remains not executable;
> release remains blocked by G-R1..R9; G0 NO-GO, G1 0/15.**
>
> 中文：**本文是决策包，不是批准，也不是发布证据；RC 仍不可执行；release 仍被
> G-R1..R9 阻塞；G0 NO-GO、G1 0/15。**
>
> - 依据：[`P1-STATUS-2026-11-25.md`](./P1-STATUS-2026-11-25.md) §3、§10；
>   [`RELEASE-MANIFEST-TEMPLATE.md`](./RELEASE-MANIFEST-TEMPLATE.md)；
>   [`../RELEASE-CHECKLIST.md`](../RELEASE-CHECKLIST.md)；
>   [`../operations/RELEASE-MANIFEST.md`](../operations/RELEASE-MANIFEST.md)；
>   `scripts/release-gate.ps1`、`scripts/check-release-hygiene.mjs`、
>   `scripts/render-release-images.mjs`、`scripts/release-manifest.mjs`、
>   `deploy/release/release-profile.json`（只读）。
> - Owner 一律是**角色**，不是人名；本文不指派、不签字、不审批，也不虚构
>   Release Owner。G-R9 的指派与签字必须由 owner/ARB 在发布记录中完成。
> - 本文不生成、不预填、不复制 `release-manifest.json`；不生成 SBOM、签名、
>   attestation、provenance；不打 tag、不 push、不 publish；不运行
>   `release-gate.ps1`，不运行 live `verify-stack.ps1`。
> - 本文的事实引用 §3.1/§3.2/§3.3/§10.2；只读检查于 2026-11-27 在公共仓当前
>   checkout 重跑。只读输出只代表**当前状态**，永远不是 RC 证据。

---

## 1. 结论摘要（给 owner 的最小决定集）

1. **先做 G-R9**：指派可问责的 Release Owner，并按 tag 建立构建/测试/安全/
   法务/运维签字清单，构建与审批职责分离。没有这一步，其余 G-R 项不得开始
   需要授权的证据收集或 dry-run。
2. **先定供应链与发布形态**：registry/immutable tag 政策、SBOM 工具与格式
   （`ADR-G0-19`，Proposed 未签字）、签名身份（KMS/HSM 还是 cosign keyless）、
   secret store/TLS/PKI、modeling-server 发布形态。它们是 G-R2..G-R7 的前置
   决策，不是工程细节。
3. **不要在公共仓制造发布证据**：真实 registry digest、SBOM、签名/attestation、
   native provenance 与 20 个 release 输入都只能在发布环境提供/注入；公共仓只保留
   schema、profile 变量名、policy、校验器与清单。
4. **冻结准确的 release tag/commit**：任何重建都会使 G-R2 的 digest、G-R3 的
   SBOM、G-R4 的签名/attestation 失效，并可能改变 G-R6 的契约对账；必须从
   G-R2 重新开始，不能复用旧证据。
5. **G-R8 最后做**：只有 G-R1..G-R7 全部退出、G-R9 已指派/批准后，才在隔离
   release-like 环境执行 RC dry-run；dry-run 不发布。当前 **RC 不可执行**。

---

## 2. 当前事实（现状，不是发布证据）

| 事实 | 引用 / 实测 | 对 RC 的含义 |
|---|---|---|
| `check-release-hygiene.mjs --mode release` **exit 1**，唯一 `[FAIL]` 是缺 `release-manifest.json`；`waived=0`、`skipped=2`，release 模式忽略 6 条本地 waiver。 | §3.1、§10.2；2026-11-27 重跑结果一致。 | G-R1 未退出；release gate 第 0 步即失败。 |
| 仓内**不存在** `release-manifest.json`，也**不存在** SBOM/签名/attestation/native provenance 的发布记录。 | §3.2、§3.6；2026-11-27 核实仓根无 `release-manifest.json`，未发现上述发布记录。 | G-R1/G-R3/G-R4/G-R5 均无退出证据。 |
| `scripts/fixtures/release-manifest.example.json` 只是结构 fixture：4 个占位 digest、无 `evidence[]`、不是 8 个 release profile 镜像。schema-only `verify` 可通过，但带 release 策略参数时 **exit 1**（缺 sbom/signature-or-attestation/provenance），`render-release-images.mjs --check` 也 **exit 1**（缺 4 个基础设施镜像）。 | §3.2；2026-11-27 只读 fixture 检查（见 §6）。 | 模板/example 不是证据；不得改名/复制为 `release-manifest.json`。 |
| 公开源契约 `LubanFeatureRpcInterface.interfaceVersion = 1.85.0`；**最后工业产物** `backend-20261110` 为 **1.64.0**。 | §3.2；[`../RELEASE-backend-20261110.md`](../RELEASE-backend-20261110.md)。 | G-R6 未退出；若直接用最后工业产物评估，`contract.shipped` 会 FAIL。 |
| `backend-20261125b` 是 **非工业本地体验预览**：契约 1.85.0，但明确无 SBOM、签名/attestation、release-manifest。 | §3.2；[`../RELEASE-backend-20261125b.md`](../RELEASE-backend-20261125b.md)。 | 不能当作 G-R2/G-R5 的工业发布证据；不得用预览冒充发布。 |
| 本机 `dist-backend/` 当前解包 MS 契约 1.85.0，且 `dist-backend/` 为 gitignored 本地状态；`backend-20261125` 产物 native Delivery 在打开 briefcase 时挂起，已废弃。 | §3.2。 | 这解释了为什么本次 release hygiene 只有 manifest FAIL、没有 `contract.shipped` FAIL；本机状态不是发布证据，真实发布必须避免混用产物。 |
| `scripts/release-gate.ps1` **未运行**：第 0/5 步强制要求 manifest，且依赖 RC tag/commit、`dist-backend` 产物与 manifest 文件证据；默认第 6 步还会调用 `verify-stack.ps1` 对当前运行栈做验收。没有 owner/ARB 的 RC 运行授权，也没有任何可用 RC 输入。 | §10.2。 | 不能把 `-SkipVerifyStack` 或局部运行冒充 G-R8；本文也未运行任何变体。 |
| 尚无被 owner 指定并审批的 **RC tag/commit**；G-R9 未指派。 | §3.3、§10.5。 | G-R1/G-R8 的 tag/commit 前置不成立，RC 不可执行。 |
| `deploy/release/release-profile.json` 声明 **8 个镜像变量**与 **20 个 requiredInputs**；该文件只有变量名，没有 digest、密钥、证书或真实输入。 | `deploy/release/release-profile.json`；§3.3 G-R2/G-R7。 | G-R2/G-R7 均未退出；profile 是输入契约，不是输入本身。 |

当前 release hygiene 的完整文本（2026-11-27 只读重跑）：

```text
== Release hygiene (mode=release) ==
[FAIL] manifest.release release-manifest.json release gate requires release-manifest.json (with native provenance)
[SKIP] images.pinned: docker-compose.release.yml is the release profile; pinned by release.profile plus the release manifest
[SKIP] images.pinned: docker-compose.yml is a development compose file and is not a release config
[NOTE] release mode ignored 6 local waiver(s)

result: FAIL errors=1 warnings=0 waived=0 skipped=2
```

说明：`--mode ci` 的 PASS、`check-contract-freeze.mjs` 的 exit 0、本机
`dist-backend` 的 1.85.0、以及任何模板/fixture 检查，都**不能**转写为
release 模式通过或 RC 可执行。

---

## 3. 决策卡 G-R1..G-R9

> 通用规则：所有项都受 **G-R9 总前置**约束；owner 均为角色；任何项都不得用
> 模板、fixture、脚本哈希、dry-run 计划或本机开发状态作为退出证据。

### G-R1 — release manifest 缺失（发布证据总装）

| 字段 | 内容 |
|---|---|
| **ID / 缺口** | G-R1；仓根无 `release-manifest.json`；release 模式无法证明 native provenance 与文件型 release evidence。 |
| **Owner 角色** | Release Owner（总装与归档）；Architecture Owner（schema/策略）。 |
| **依赖** | G-R2..G-R6 的退出证据；精确 release tag/commit 冻结；G-R9 指派/审批。 |
| **前置决策** | 接受 schemaVersion 1 与 `evidence[]` 四类；tag 命名与不可变策略；manifest 自身是否/如何签名与归档；Release 资产保留位置；单一总装人。 |
| **失败判据** | `--mode release` 报 `manifest.release ... requires release-manifest.json`；`release-gate.ps1` 第 0/5 步 FAIL；`verify`/`verify-files` 非 0；tag/sourceCommit/contractVersion 任一不一致；手写占位 digest。 |
| **退出证据** | 用真实 registry digest、产物字节与 evidence 文件生成 manifest；`verify --require-native-provenance --require-release-evidence` 与 `verify-files` 均 exit 0；manifest 作为 Release 资产归档并记录自身 SHA-256；生成输入摘要。 |
| **所需凭据/环境** | release tag/commit 的完整 checkout；registry digest 列表；产物与 evidence 文件；Release 资产归档读写权限；release 环境（不在公共仓生成）。 |
| **是否 RC-blocking** | **是**；没有 manifest，release-gate 第 0/5 步与 RC dry-run 无法开始。 |
| **公共仓可做** | 维护 schema、builder/verifier、模板与策略测试；对 release 环境提供的 manifest 做离线 `verify`/`verify-files`（只读）。 |
| **公共仓不可做** | 不能获得真实 registry digest/OCI 对账、不能生成或归档真实 Release 资产；不得创建/改名/复制 `release-manifest.json`，不得以占位值充数。 |
| **建议决策** | 仅在 G-R2..G-R6 全部 exit 0 且 tag/commit 冻结后，由 Release Owner 在 release 环境用 `release-manifest.mjs build` 生成；本包不生成、不预填、不签名。 |

### G-R2 — 真实镜像 digest 缺失

| 字段 | 内容 |
|---|---|
| **ID / 缺口** | G-R2；release profile 的 8 个 `RELEASE_*_IMAGE` 没有 registry 侧 digest；manifest `images[]` 不能解析为 `<name>@sha256:<64hex>`。 |
| **Owner 角色** | Release Owner + Backend Build Owner + Infrastructure/SRE。 |
| **依赖** | 镜像构建/push 流程；G-R9；同一冻结发布批次与 G-R6 对账（见 §4.2：G-R6 不是 G-R2 的前置；若 G-R6 后重建，必须回到本项重新收集 digest）。 |
| **前置决策** | registry 政策（GHCR/Docker Hub/MCR 可见性、immutable tag、匿名拉取）；8 镜像集合；modeling-server 发布形态（宿主产物或镜像；当前 profile 的 8 镜像不含 MS）；构建/推送权限；冻结发布批次；禁止 `latest` 作为发布引用。 |
| **失败判据** | 任一 8 个镜像无法解析为 `<name>@sha256:<64hex>`；`render-release-images.mjs --check` 非 0；hygiene 报 `image-missing-digest`；用本地 `docker inspect` 自报 digest；OCI `org.opencontainers.image.revision` 与 sourceCommit 不一致；web 镜像 `b-model-enabled` 非 true 或 revision label 缺失；hub revision 缺失；G-R6 后重建导致 digest 失效。 |
| **退出证据** | 8 个镜像由本次发布推送并记录 registry 侧 digest；`render-release-images.mjs --check` exit 0；`docker compose ... config --quiet` 成功；OCI revision/sourceCommit 对账记录；web 镜像 `b-model-enabled=true` 与 revision label、hub revision 可检查；无 `latest` 发布引用。 |
| **所需凭据/环境** | GHCR/Docker Hub/MCR 读写凭据；Docker/build runner；registry immutable-tag 政策；release 构建环境。 |
| **是否 RC-blocking** | **是**；release profile/hygiene 要求 8 个 digest，manifest 必须列出全部 8 个。 |
| **公共仓可做** | 维护 `release-profile.json`、renderer、policy/tests；校验 digest 格式、8 镜像覆盖与 compose 渲染（在有真实输入时）。 |
| **公共仓不可做** | 不能推送私有/公开镜像、不能取得 registry digest、不能读 OCI label、没有 registry 凭据；不得用 fixture 占位 digest 冒充。 |
| **建议决策** | owner 批准 registry 政策与不可变 tag 方案；从冻结发布批次构建/推送；由 release 输出收集 digest；任何重建都重跑 G-R2..G-R4。 |

### G-R3 — SBOM 缺失

| 字段 | 内容 |
|---|---|
| **ID / 缺口** | G-R3；没有文件型 SBOM；旧 `sbomDigest` 仅校验格式，不能替代 `evidence[kind=sbom]`；SBOM 与镜像 digest 未绑定。 |
| **Owner 角色** | Release Owner + Security Owner（供应链）。 |
| **依赖** | G-R2 的 digest；`ADR-G0-19`（Proposed）；G-R9。 |
| **前置决策** | SBOM 工具与格式（SPDX/CycloneDX）；每个镜像/产物的范围；生成者与归档；保留期；许可证政策；subject 与实际镜像 digest 的绑定方法。 |
| **失败判据** | `evidence[]` 无 `sbom`；release policy 报错；`verify-files` 文件缺失/哈希不符；SBOM 未绑定实际推送 digest；用源码或不同 tag 生成；无工具/版本记录。 |
| **退出证据** | 每个发布镜像由固定工具/版本生成 SBOM，归档并以 `evidence[kind=sbom]` 声明；`verify-files` 逐文件通过；记录 SBOM subject 与镜像 digest 绑定；工具/版本/许可证策略记录。 |
| **所需凭据/环境** | SBOM 生成工具与固定版本；registry 读取；Release 资产归档；release 环境。 |
| **是否 RC-blocking** | **是**；`--require-release-evidence` 至少要求一个 `sbom`。 |
| **公共仓可做** | 定义 evidence 契约/policy；对本地文件做 SHA-256；维护测试。 |
| **公共仓不可做** | 不能生成绑定真实 registry digest 的 SBOM；不得伪造 SPDX/CycloneDX，或把 fixture 的 `sbomDigest` 当证据；许可证/工具决策不能由公共仓单方面替代 ADR/owner。 |
| **建议决策** | 先由 Security Owner/`ADR-G0-19` 决定工具与格式；G-R2 后对每个 digest 生成并归档；SBOM subject 必须能与实际镜像 digest 绑定，源码清单不能替代绑定证据。 |

### G-R4 — 签名/attestation 缺失

| 字段 | 内容 |
|---|---|
| **ID / 缺口** | G-R4；没有镜像签名/attestation；没有签名身份、证书链/身份核对、KMS/HSM 或 cosign 决策；私钥不得入库。 |
| **Owner 角色** | Release Owner + Security Owner。 |
| **依赖** | G-R2 的 digest；[`../RELEASE-CHECKLIST.md`](../RELEASE-CHECKLIST.md) §0.2 的签名/KMS 决策；`ADR-G0-19`；G-R9。 |
| **前置决策** | cosign keyless 还是 KMS/HSM；签名身份与审批人；attestation 类型/predicate；证书链/身份验证；密钥轮换/吊销；构建者与签名/审批职责分离。 |
| **失败判据** | `evidence[]` 无 `signature`/`attestation`；policy 报错；只有文件哈希、未做密码学验签与身份核对；私钥入库；签名绑定到不同 digest；构建者自签自批。 |
| **退出证据** | 批准的签名身份对每个发布镜像生成签名/attestation；归档 bundle/哈希；release 环境记录验签、证书链/身份、subject digest 绑定；轮换/吊销记录；私钥绝不入仓。 |
| **所需凭据/环境** | KMS/HSM 或 cosign keyless OIDC 身份；签名服务/密钥托管；registry 读取；验签工具；release 环境。 |
| **是否 RC-blocking** | **是**；`--require-release-evidence` 要求至少一个 `signature` 或 `attestation`；没有批准身份就无法产生真实证据。 |
| **公共仓可做** | 定义 evidence 契约、policy、测试；记录验签要求。 |
| **公共仓不可做** | 不能持有签名私钥/KMS/HSM 身份，不能签名或做证书身份核对；不得自签或伪造 attestation。 |
| **建议决策** | owner 先决定 keyless 还是 KMS/HSM，并指派签名人/审批人；没有批准身份则 RC 保持 blocked；签名/attestation 只在 release 环境生成。 |

### G-R5 — native provenance 缺失/不可用（含准确产物冒烟）

| 字段 | 内容 |
|---|---|
| **ID / 缺口** | G-R5；无 native provenance 发布记录或不可用；产物模式编辑器冒烟未在准确 tgz 上完成；已知 `backend-20261125` 的 native Delivery 打开 briefcase 时挂起。 |
| **Owner 角色** | Backend Build Owner（私有仓构建）+ Release Owner。 |
| **依赖** | 私有 `luban-backend` 构建流程；pinned native Delivery；G-R9；同一冻结发布批次的 G-R6 对账（G-R5 产物先出，G-R6 复核；任何重建回 G-R2，见 §4.2）。 |
| **前置决策** | native Delivery 的 pin/版本；禁止 pnpm store fallback；provenance source 应为 `explicit-delivery`；dev build 是否可接受/如何披露；产物模式支持；公开 provenance 字段 allowlist；准确 tgz；构建与冒烟责任人。 |
| **失败判据** | manifest 无 `nativeProvenance`；hygiene `provenance.public`（宿主路径/私有证据）FAIL；provenance 来自 store fallback 或 dev build 未在发布记录披露；产物模式冒烟失败/挂起；用源码模式 e2e 冒充；tgz SHA-256 不符；使用已废弃/混用产物。 |
| **退出证据** | 用 pin 的 native Delivery 重建产物；产物只带脱敏 `provenance.public.json`，source=`explicit-delivery`，dev build 需披露并在正式 native 可用后替换；记录产物/provenance/tgz SHA-256（在 G-R1 总装时写入 manifest，并由 `verify-files` 复核）；准确 tgz SHA-256；对同一 tgz 跑产物模式冒烟：注册/登录 → 建文档 → Part Studio → 草图+拉伸 → undo/redo → push/冷重开；日志归档。 |
| **所需凭据/环境** | 私有仓构建环境；pinned native Delivery 访问；Windows x64；Release 资产存储；隔离测试栈；完整私有构建证据留私有仓。 |
| **是否 RC-blocking** | **是**；`--require-native-provenance` 强制；产物模式冒烟是发布前硬门。 |
| **公共仓可做** | 维护产物模式冒烟清单、public provenance 边界检查、消费 tgz/脱敏 provenance；提供失败判据。 |
| **公共仓不可做** | 不能构建 native/私有产物、不能访问 Delivery、不能把私有构建证据写入公共仓；不得用源码模式或旧预览冒充准确产物冒烟。 |
| **建议决策** | 由 Backend Build Owner 从 pin 的 Delivery 重建并先冒烟再进 manifest；`backend-20261125`（无 b）保持废弃；完整 provenance 只留私有仓，公共仓只保留脱敏记录。 |

### G-R6 — 契约版本对齐（源 1.85.0 vs 最后工业产物 1.64.0）

| 字段 | 内容 |
|---|---|
| **ID / 缺口** | G-R6；公开源契约 1.85.0，最后工业产物 1.64.0；未证明工业产物/运行时/web 同代。 |
| **Owner 角色** | Backend Build Owner + Architecture Owner + Release Owner。 |
| **依赖** | G-R5 的新产物（G-R5→G-R6 单向；不是反向前置）；`scripts/check-contract-freeze.mjs`；[`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)；G-R9。 |
| **前置决策** | 为本次 RC 冻结 1.85.0；public/backend/web 同批；兼容/回滚；不得用 manifest 或 hygiene 豁免掩盖 skew。 |
| **失败判据** | `contract.shipped` FAIL（1.64.0 vs 1.85.0）；manifest `contractVersion` 与 `--expected-contract-version` 不一致；`verify-runtime` 与 `/rpc/metadata` 不一致；verify-stack Step G web/MS 不同代；继续使用旧 tgz。 |
| **退出证据** | 从当前 public shared 1.85.0 重建并重发 MS 工业产物；`contract.shipped` PASS；`verify-runtime` 报 1.85.0；web 镜像同代；verify-stack Step G 记录；manifest `contractVersion=1.85.0`。 |
| **所需凭据/环境** | 私有 backend 构建/发布；registry；运行中的 MS `/rpc/metadata`；web 镜像；verify-stack 环境。 |
| **是否 RC-blocking** | **是**；manifest、hygiene、runtime 与 Step G 四处都要一致。 |
| **公共仓可做** | 运行 `check-contract-freeze.mjs`（离线）确认源 1.85.0/hash 未漂移；维护冻结清单和 schema。 |
| **公共仓不可做** | 不能重建/发布 MS，不能验证真实运行时/web 镜像同代；不得改私有 backend；不得把 contract freeze 通过写成发布门通过。 |
| **建议决策** | 冻结 1.85.0；从当前 shared 重建 MS 后重跑 G-R5 冒烟与 G-R6 对账；任何源码变更重启 G-R2..G-R6；禁止 manifest-only 绕过。 |

### G-R7 — 必填 `RELEASE_*` 输入缺失

| 字段 | 内容 |
|---|---|
| **ID / 缺口** | G-R7；`deploy/release/release-profile.json` 的 20 个 `requiredInputs` 未由 release secret store/config management/证书管理系统提供；TLS/域名/边缘/MS 形态未定。 |
| **Owner 角色** | Release Owner + Security Owner + Infrastructure/SRE。 |
| **依赖** | G-R1/G-R2；G-R9；`ADR-G0-12`、`ADR-G0-20`（相关决策）；`deploy/release/release-profile.json`。 |
| **前置决策** | secret store 与注入方式；TLS/CA/域名/DNS；SMTP；对象存储 endpoint/account；`RELEASE_MS_UPSTREAM` 形态；edge bind/WAF/限流；轮换；不得复用开发 `.env`。 |
| **失败判据** | release compose 因缺 `${RELEASE_*:?}` 无法渲染；复用开发 `.env`/弱默认；TLS 证书/私钥入库；20 个输入缺一；非 edge 服务发布宿主端口。 |
| **退出证据** | 20 个 `requiredInputs` 全部由 release secret store/config management/证书管理系统提供（非开发 `.env`）；`docker compose ... config --quiet` 成功；仓库无 PEM/私钥；轮换/托管记录；仅 nginx 发布端口。 |
| **所需凭据/环境** | release secret store/config management；TLS 证书/私钥（仓外托管）；DNS/域名；SMTP；对象存储；MS endpoint；edge bind；release 部署环境。 |
| **是否 RC-blocking** | **是**；release compose 不可渲染/不可启动；dry-run 不能用开发输入替代。 |
| **公共仓可做** | 维护 profile 的变量名、compose 静态策略、[`../operations/RELEASE-EDGE.md`](../operations/RELEASE-EDGE.md)、测试；对“无默认值/仅 edge 端口”做静态校验。 |
| **公共仓不可做** | 不能持有或提供任何 secret/TLS 私钥/生产域名/DNS/WAF；不得把变量名清单当输入就绪；不得在仓库写 PEM。 |
| **建议决策** | owner 先决定 secret store、TLS/PKI、MS 形态与 edge 暴露；公共仓只保留变量名和静态策略；真实输入只在 release 环境注入，final compose render 在 G-R1 后执行。 |

### G-R8 — RC dry-run 未做（P1-D10）

| 字段 | 内容 |
|---|---|
| **ID / 缺口** | G-R8；RC dry-run 未做；没有精确 tag/commit 上的端到端证据。 |
| **Owner 角色** | Release Owner + P1 Architecture/Platform + SRE/Data。 |
| **依赖** | G-R1..G-R7 全部 exit 0；P1-D10 排期；G-R9 批准；精确 tag/commit。 |
| **前置决策** | dry-run 环境（隔离 release-like，不用生产用户数据）；是否使用生产同形 secrets；见证/审批；回滚/恢复判据；dry-run 不发布。 |
| **失败判据** | 不在 release tag/commit 上；跳过 verify-stack；dry-run 输入与真实发布不一致；无回滚步骤；release-gate 非 0；dry-run 中发布/打 tag/上传 Release 资产。 |
| **退出证据** | 在 release tag 上以真实 manifest/evidence 跑完整 dry-run：release-gate 参数齐全、verify-stack 全绿、产物模式编辑器冒烟、回滚/恢复步骤演练；dry-run 不发布；完整日志、manifest、gate/verify-stack 输出、冒烟日志、回滚记录、评审结论。 |
| **所需凭据/环境** | release-like 隔离栈；全部 release 输入/凭据；精确 tag/commit；manifest/evidence；回滚目标；见证/审批；不得用 live 用户数据。 |
| **是否 RC-blocking** | **是**；G-R8 就是 RC dry-run 本身；未执行即 RC 不可执行。 |
| **公共仓可做** | 维护/引用命令与最小证据清单；检查文档一致性；不能把清单当执行结果。 |
| **公共仓不可做** | 不能在公共仓/开发栈执行 release-gate 或 live verify-stack；不能替代 release 环境；本包未执行任何一项。 |
| **建议决策** | 仅在 G-R1..R7 exit 0 且 G-R9 指派/批准后，由 Release Owner 在隔离 release-like 环境执行；不发布；失败即回到对应 G-R 项，不跳过。 |

### G-R9 — 发布负责人未指派/无审批

| 字段 | 内容 |
|---|---|
| **ID / 缺口** | G-R9；没有可问责 Release Owner；无 tag-specific 审批；构建/审批可能同一人；模板/骨架可能被误当发布。 |
| **Owner 角色** | Product Owner + Architecture Owner（指派）；Release Owner（执行）。 |
| **依赖** | ARB/owner 裁决；[`G0-DECISION-REGISTER.md`](./G0-DECISION-REGISTER.md)；无技术前置，但它是 G-R1..G-R8 的**总前置**。 |
| **前置决策** | 谁担任 Release Owner；发布检查清单（构建/测试/安全/法务/运维）；构建与审批职责分离；发布记录/审批日志格式；每个 tag 的审批权限；G-R8 授权。 |
| **失败判据** | 没有可问责 Release Owner；没有针对具体 tag 的审批；构建者自批自发布；把模板/骨架/fixture 当发布；审批记录缺失。 |
| **退出证据** | 指派记录；每个 tag 的签字发布检查清单（构建/测试/安全/法务/运维）；发布记录与审批日志；构建/审批职责分离证据。 |
| **所需凭据/环境** | 组织身份/审批系统；Release 记录存储；ARB/owner 权限；无需公共仓技术凭据。 |
| **是否 RC-blocking** | **是**；所有后续项的总前置；未指派/未批准则不得开始需要授权的证据收集或 dry-run。 |
| **公共仓可做** | 提供角色/职责/决策包与检查清单；记录“待指派”；不写人名/签字。 |
| **公共仓不可做** | 不能指派、签字、审批或替代 ARB/owner；不得虚构人名/签名；不得把本决策包当批准。 |
| **建议决策** | owner 立即指派 Release Owner 并批准按 tag 的检查清单/职责分离；在记录完成前，release 保持 blocked，需授权的 G-R2..G-R8 动作不得启动。 |

---

## 4. 依赖、顺序与并行性

### 4.1 规定顺序（证据组装顺序）

```text
G-R9 指派/审批
  → G-R2 真实镜像 digest
  → G-R3 SBOM
  → G-R4 签名/attestation
  → G-R5 native provenance + 准确产物冒烟
  → G-R6 契约 1.85.0 对齐
  → G-R1 release manifest
  → G-R7 release 输入（final compose render）
  → G-R8 RC dry-run
```

这条链是**证据组装/验收顺序**，不是开工授权，也不是排期承诺。G-R9 未完成时，
任何 G-R2..G-R8 的“完成态”都不成立。

### 4.2 硬前置与可并行项

| 阶段 | 项目 | 硬前置（不可跳过） | 可并行性 | 产出 |
|---|---|---|---|---|
| 0 | **G-R9** | ARB/owner 裁决 | 无；必须先于所有证据收集 | 指派记录、按 tag 的签字检查清单、职责分离 |
| 1 | **G-R2** | G-R9；冻结发布批次（public/backend/hub 对齐 commit）；registry 政策 | 与 G-R5 的私有产物构建可在**同一冻结发布批次**下并行；否则串行 | 8 个 registry digest、OCI 对账 |
| 2 | **G-R3** | G-R2 的 digest；ADR-G0-19 工具/格式决策 | 与 G-R4 可并行（前提是签名/审批决策已定） | 每镜像 SBOM + digest 绑定 |
| 2 | **G-R4** | G-R2 的 digest；签名/KMS 决策；批准身份 | 与 G-R3 可并行 | 签名/attestation + 验签/身份记录 |
| 3 | **G-R5** | G-R9；私有构建环境；pinned native Delivery | 可与 G-R2 并行（同一冻结发布批次）；产物冒烟需隔离栈 | 脱敏 provenance + 准确 tgz 冒烟 |
| 4 | **G-R6** | G-R5 的新产物；public shared 1.85.0 | 可在 G-R3/G-R4 进行时并行对账，但必须使用最终产物 | `contract.shipped`/`verify-runtime`/Step G 证据 |
| 5 | **G-R1** | G-R2..G-R6 全部 exit 0；精确 tag/commit 冻结；G-R9 | **不可并行**（单一总装人，避免 manifest 写冲突） | 真实 manifest + 自身归档 |
| 6 | **G-R7** | G-R1/G-R2；G-R9；secret store/TLS 决策 | **准备**可与 G-R2..G-R6 并行；**final render** 必须在 G-R1 后 | 20 个输入的真实注入 + compose 渲染 |
| 7 | **G-R8** | G-R1..G-R7 全部 exit 0；G-R9 授权；精确 tag/commit | **不可并行**；不得把局部运行当 dry-run | RC dry-run 完整日志/评审 |

> **状态表依赖与规定顺序的对齐**：状态表把 G-R2 的依赖写成 G-R6、把 G-R5/G-R6
> 写成互相依赖，含义是 digest/产物必须与 G-R6 确认的**同一冻结发布批次**
> （public/backend/hub 对齐 commit）一致，且 MS 产物轨道需要
> “重建 → 冒烟 → 对账”迭代；它不是允许先做 G-R6 再补 G-R2。若 G-R6 触发
> 重建，G-R2..G-R4 全部重做。

**必须标红的硬前置关系**：

1. **G-R9 先于一切**：未指派/未批准时，G-R2..G-R8 只能做不产生发布证据的
   准备性工作；不得开始需要 owner 授权的证据收集或 dry-run。
2. **G-R2 → G-R3/G-R4**：SBOM、签名/attestation 必须绑定 G-R2 的同一批 digest；
   任何镜像重建都会使下游证据失效。
3. **G-R5 → G-R6**：契约对账必须针对最终 MS 产物；不能用旧 tgz 或源码模式
   代替。
4. **G-R2..G-R6 → G-R1**：manifest 是总装产物，不能先写清单再补证据。
5. **G-R1 + G-R7(final) → G-R8**：dry-run 必须用真实 manifest/evidence 与真实
   输入；不能用 fixture 或开发 `.env` 跑一个“形式 dry-run”。
6. **任何重建 → 回到 G-R2**：G-R2 的 digest、G-R3 的 SBOM、G-R4 的签名/
   attestation 与 G-R6 的对账都可能变化；不能复用旧证据或旧 tag。

**可并行但不降低门槛**：G-R3/G-R4、G-R5/G-R2、G-R7 准备阶段可以并行，但每个
项目仍要独立满足自己的退出证据；并行不是“合并验收”。

---

## 5. RC dry-run 最小证据清单（全部未执行）

> 以下只是 dry-run 的**计划/最小证据集**，不是执行结果。所有占位符必须由
> release 环境填入真实值；任何一项没有真实值、日志或签字，G-R8 就不能通过。
> **本包没有执行其中任何一项。**

| # | 证据项 | 占位符（不得伪造） | 执行位置 | 当前状态 | 通过判据 |
|---|---|---|---|---|---|
| 1 | 准确 tag/commit | `<release-tag>`（不可变、非 `latest`）、`<40-hex-or-64-hex-commit>` | release checkout | **未执行 — 需 release 环境** | `git describe --tags --exact-match` 等于 tag；`git rev-parse HEAD` 等于 commit；tag/commit 已由 G-R9 记录/批准 |
| 2 | manifest + evidence | `<release-manifest.json>`（8 镜像 + `nativeProvenance` + `artifacts[]` + `evidence[]`） | release 环境 | **未执行 — 需 release 环境** | `release-manifest.mjs verify --require-native-provenance --require-release-evidence` exit 0；manifest 作为 Release 资产归档 |
| 3 | 8 digest 对账 | 8 × `<name>@sha256:<64hex>`（registry 侧），与 OCI `org.opencontainers.image.revision` | release 环境 / registry | **未执行 — 需 release 环境** | 8 个 `RELEASE_*_IMAGE` 全部解析；digest 来自 registry 而非本地 inspect；`render-release-images.mjs --check` exit 0；`docker compose ... config --quiet` 成功 |
| 4 | SBOM / 签名验签 | `<sbom files>`、`<signature/attestation bundles>`、签名身份 `<identity>` | release 环境 | **未执行 — 需 release 环境** | 每个镜像有 SBOM 且绑定 digest；签名/attestation 经密码学验签与证书链/身份核对；subject digest 匹配；轮换/吊销记录 |
| 5 | verify-files | `verify-files` 的逐文件输出 | release 环境 | **未执行 — 需 release 环境** | exit 0；`nativeProvenance`/`artifacts[]`/`evidence[]` 每个文件存在且 SHA-256 一致；无缺失/篡改 |
| 6 | artifact-mode 编辑器冒烟 | 准确 tgz 的 `<sha256>`；解包后的 `dist-backend` 树（不是源码模式） | 隔离 release-like 栈 | **未执行 — 需 release 环境** | 注册/登录 → 建文档 → Part Studio → 草图+拉伸 → undo/redo → push/冷重开；无挂起；日志归档 |
| 7 | release-gate | `release-gate.ps1 -ManifestPath release-manifest.json -VerifyManifestFiles -ExpectedSourceCommit <commit> -ExpectedTag <tag> -ExpectedSha256 <tgz-sha256>` | release 环境 | **未执行 — 需 release 环境** | exit 0；无 FAIL；WARN 写入发布记录；第 0/1/2/4/5/5b/6 步无 FAIL；第 3 步必须使用生产默认限流，或记录 owner 批准的显式 override（不得以测试环境放宽冒充通过）；artifact SHA 匹配；web/hub 容器 label/revision 可检查；不得用 `-SkipVerifyStack` 冒充 |
| 8 | verify-stack | `powershell -File scripts/verify-stack.ps1` | release-like 栈 | **未执行 — 需 release 环境** | 全绿；Step D/E/F 与 Step G（web/MS 契约）通过；无跳过；结果写入 dry-run 记录 |
| 9 | 回滚/恢复演练 | 回滚目标 `<previous-tag>`；数据恢复步骤 | release-like 环境 | **未执行 — 需 release 环境** | 回滚步骤实际演练；恢复后可验证；记录 owner/时间/结果；不得宣称生产 DR |

> **release-gate 环境硬约束**：第 4 步会检查 `tiangong-kaiwu-web-1` /
> `tiangong-kaiwu-imodelhub-1` 容器存在、web `b-model-enabled=true` 与 revision、
> hub revision；第 3 步读取 MS 限流日志。release-like 环境必须满足这些容器/
> 日志条件；不能用不同 project 名、缺容器或 `-SkipVerifyStack` 绕过。`-ExpectedSha256`
> 不提供只会 WARN，但发布口径必须提供 Release asset digest，WARN 不能当 PASS。

命令模板（**本包未执行**；仅在 release 环境、G-R1..R7 退出且 G-R9 批准后）：

```bash
# manifest 结构与文件字节
node scripts/release-manifest.mjs verify \
  --file release-manifest.json \
  --expected-source-commit <commit> \
  --expected-contract-version <x.y.z> \
  --require-native-provenance --require-release-evidence
node scripts/release-manifest.mjs verify-files \
  --file release-manifest.json --root . \
  --require-native-provenance --require-release-evidence
node scripts/release-manifest.mjs verify-runtime \
  --file release-manifest.json --base-url <ms-base-url>

# release profile / images
node scripts/render-release-images.mjs --manifest release-manifest.json --check
node scripts/check-release-hygiene.mjs --mode release \
  --manifest release-manifest.json \
  --expected-source-commit <commit> --expected-tag <tag>

# gate 与运行时验收（release-like 环境）
powershell -File scripts/release-gate.ps1 \
  -ManifestPath release-manifest.json -VerifyManifestFiles \
  -ExpectedSourceCommit <commit> -ExpectedTag <tag> \
  -ExpectedSha256 <tgz-sha256>
powershell -File scripts/verify-stack.ps1
```

补充：G-R8 的退出还需要 G-R9 的 dry-run 评审/签字与“未发布”记录；仅有上表
通过不等于发布，也不等于 G0/G1 Gate 通过。

---

## 6. 只读准备检查（当前状态，**不是 RC 证据**）

2026-11-27 在公共仓当前 checkout 实际执行；只读、不触碰 live 栈、不生成证据：

| 检查 | 命令 | 实测结果 | 说明 |
|---|---|---|---|
| release hygiene | `node scripts/check-release-hygiene.mjs --mode release` | **exit 1**；唯一 FAIL 为缺 `release-manifest.json`；`waived=0 skipped=2`；忽略 6 条本地 waiver | 预期失败；G-R1 的现状，不是平台崩溃。 |
| contract freeze | `node scripts/check-contract-freeze.mjs` | **exit 0**；`LubanFeatureRpcInterface 1.85.0`、`LubanRpcInterface 1.1.0`，hash 未漂移 | 只证明 shared 源 hash 未漂移，**不是**发布门通过。 |
| release images（默认） | `node scripts/render-release-images.mjs --check` | **exit 2**；无法读取仓根 `release-manifest.json` | 没有 manifest 就没有可解析镜像；这不是 pass。 |
| fixture schema-only | `node scripts/release-manifest.mjs verify --file scripts/fixtures/release-manifest.example.json` | **exit 0**；4 images，占位 digest | 只证明 fixture 结构；fixture 不是发布输入。 |
| fixture release-policy | 同上加 `--require-native-provenance --require-release-evidence` | **exit 1**；3 errors：缺 `sbom`、缺 `signature`/`attestation`、缺 `provenance` | 连 release evidence 策略都不满足；不是证据。 |
| fixture verify-files | `verify-files --file scripts/fixtures/release-manifest.example.json --root .` 加策略参数 | **exit 1**；同样 3 个策略错误（未进入文件字节核对） | fixture 不能证明文件存在或哈希一致。 |
| fixture render | `render-release-images.mjs --manifest scripts/fixtures/release-manifest.example.json --check` | **exit 1**；缺 `RELEASE_AZURITE_IMAGE`、`RELEASE_NGINX_IMAGE`、`RELEASE_POSTGRES_IMAGE`、`RELEASE_REDIS_IMAGE` | fixture 只有 4 个镜像，release profile 需要 8 个。 |

**未运行（明确）**：`scripts/release-gate.ps1`（任何变体）、live
`scripts/verify-stack.ps1`、`release-manifest.mjs build`、SBOM 生成、签名/
attestation 生成、registry 登录/push、`docker inspect`/OCI 对账、任何 live
栈验收。上述只读输出只可用于说明“当前仍未闭环”，**不得**作为 G-R 退出证据或
RC dry-run 证据。

---

## 7. 公共仓不可完成的事项

| 事项 | 为什么不能在公共仓完成 | 应归属 |
|---|---|---|
| 镜像 registry push、registry 侧 digest、OCI label 对账 | 需要 GHCR/Docker Hub/MCR 凭据、构建 runner 与真实推送；公共仓无这些凭据，也不托管私有镜像 | Release Owner + Backend Build Owner + Infrastructure/SRE，release 环境 |
| KMS/HSM/cosign 签名身份、签名/attestation 验签、密钥轮换/吊销 | 私钥/身份必须由 KMS/HSM 或 keyless OIDC 托管，绝不能入公共仓；验签需真实证书链/身份 | Security Owner + Release Owner，release 环境 |
| release secret store 与 20 个 `RELEASE_*` 输入 | 密码、JWT/refresh/forgot/confirm secret、webhook/admin secret、存储 key 等不得进入公共仓 | Infrastructure/SRE + Security Owner，release secret store |
| PKI/TLS、域名/DNS、WAF、edge 暴露 | 证书/私钥/生产域名与网络策略不在公共仓；仓库不得含 PEM | Infrastructure/SRE，release 部署环境 |
| 私有 native 构建与完整 provenance | native Delivery/构建日志/私有 commit 在私有 `luban-backend`/native 仓；公共仓只能消费脱敏产物 | Backend Build Owner（私有仓） |
| SBOM、签名、attestation、provenance 的真实生成 | 必须绑定真实 registry digest/产物字节；公共仓没有真实 subject，生成即为伪造 | Release Owner + Security Owner，release 环境 |
| Release Owner 指派、发布审批/签字、职责分离 | 是组织授权，不是代码；本包不能替代 ARB/owner | Product Owner + Architecture Owner/ARB |
| RC dry-run、release-like 栈、verify-stack 真实执行 | 需要隔离 release 环境、真实输入与 G-R9 授权；本包不得运行 live 栈或 gate | Release Owner + P1 Architecture/Platform + SRE/Data |
| tag 创建/push、Release 资产上传/归档 | 机制上可在公共仓操作，但本包**无权**执行；须 G-R9 批准并由 Release Owner 执行 | Release Owner |
| 生产 DR/PITR/对象版本化 | 独立于 RC 的 Gate/G3 工作，不能在发布决策包里宣称 | Data/SRE，另行演练 |

公共仓仍可维护 schema、profile 变量名、compose 策略、校验器、policy 测试与
决策包；但这些只是**规则和检查**，不是发布证据。

---

## 8. 明确不宣称

- **不宣称发布就绪**：不存在 `release-manifest.json`，不存在 SBOM/签名/
  attestation/native provenance 发布记录；release 仍 blocked。
- **不宣称 RC 可执行**：G-R1..R9 均无退出证据；G-R8 dry-run 未执行；
  `release-gate.ps1` 未运行。
- **不宣称 DR**：§10.3 的 Phase A 单次非破坏 roundtrip 不是生产 DR；
  RPO/RTO 未达标；无 PITR/对象版本化/故障注入。
- **不宣称生产可用、HA、SLA、多用户**：B3/B4/B6/C5/C7 等缺口仍开放；本文
  不改变任何默认开关。
- **不宣称 Gate 通过**：G0 **NO-GO**、G1 **0/15**、G2 未冻结、G3 未开始。
- **不宣称契约已对齐**：源 1.85.0 vs 最后工业产物 1.64.0 的 G-R6 仍未退出；
  本机 `dist-backend` 1.85.0 只是 gitignored 本地状态。
- **不宣称模板/fixture/只读检查是证据**：模板、`release-manifest.example.json`、
  contract freeze exit 0、hygiene `--mode ci` PASS、本机预览
  `backend-20261125b` 均不能替代发布证据。
- **不宣称任何人已批准/签字**：本文没有 Release Owner 姓名、没有签名、没有
  ARB 批准；G-R9 的指派与签字仍待 owner/ARB。

---

## 9. 建议的 owner 下一动作（汇总）

1. **Product Owner + Architecture Owner/ARB**：完成 G-R9——指派 Release Owner，
   批准按 tag 的检查清单与构建/审批职责分离；记录在发布记录中。
2. **Release Owner + Security Owner + Infrastructure/SRE**：在 G-R2 前决定
   registry/immutable tag 政策、SBOM 工具/格式（`ADR-G0-19`）、签名身份
   （KMS/HSM 或 cosign keyless）、secret store/TLS/PKI 与 MS 发布形态。
3. **Backend Build Owner**：从 pinned native Delivery 重建 MS 产物，先做
   准确 tgz 的产物模式冒烟（G-R5），再完成 1.85.0 契约对齐（G-R6）；任何
   重建都通知 G-R2..G-R4 重做。
4. **Release Owner**：G-R2..G-R6 全部 exit 0 后，总装真实 manifest（G-R1），
   完成 20 个 release 输入与 final compose render（G-R7）。
5. **Release Owner + P1 Architecture/Platform + SRE/Data**：只有 G-R1..G-R7
   与 G-R9 全部满足，才在隔离 release-like 环境执行 G-R8，且不发布。
6. **所有人**：不得用模板、fixture、旧预览、源码模式 e2e、本机
   `dist-backend` 或任何只读检查冒充发布证据；不得自签、代签、虚构人名。

---

## 10. 参考与权威来源

- [`P1-STATUS-2026-11-25.md`](./P1-STATUS-2026-11-25.md) §3（发布门缺口）、
  §10（D10 RC/DR/Gate/计划）。
- [`RELEASE-MANIFEST-TEMPLATE.md`](./RELEASE-MANIFEST-TEMPLATE.md)（模板，非证据）；
  [`release-manifest.schema.json`](./release-manifest.schema.json)。
- [`../RELEASE-CHECKLIST.md`](../RELEASE-CHECKLIST.md) §0/§0.1/§0.2/§0.4/§5/§6；
  [`../operations/RELEASE-MANIFEST.md`](../operations/RELEASE-MANIFEST.md)；
  [`../operations/RELEASE-EDGE.md`](../operations/RELEASE-EDGE.md)。
- [`../RELEASE-backend-20261110.md`](../RELEASE-backend-20261110.md)（最后工业
  产物 1.64.0）；[`../RELEASE-backend-20261125b.md`](../RELEASE-backend-20261125b.md)
  （非工业本地预览）。
- [`INTERFACE-FREEZE-MATRIX.md`](./INTERFACE-FREEZE-MATRIX.md)；
  [`ADR-G0-19-supply-chain-sbom-license.md`](./ADR-G0-19-supply-chain-sbom-license.md)
  （Proposed）；[`ADR-G0-12-market-compliance.md`](./ADR-G0-12-market-compliance.md)；
  [`ADR-G0-20-tenant-compliance-audit.md`](./ADR-G0-20-tenant-compliance-audit.md)。
- `scripts/release-gate.ps1`、`scripts/check-release-hygiene.mjs`、
  `scripts/render-release-images.mjs`、`scripts/release-manifest.mjs`、
  `scripts/check-contract-freeze.mjs`；`deploy/release/release-profile.json`、
  `docker-compose.release.yml`。
- [`TEAM-BOARD-2026-11-25.md`](./TEAM-BOARD-2026-11-25.md) P1-D3/D10 行，仅作
  任务上下文，不构成本包批准。

---

> **维护边界**：本文是日期化决策包，不承载执行结果。任何状态变化写入
> 发布记录、`P1-STATUS` 或新的决策包；不得把本文件的字段改成“Approved/
> Passed”，也不得用本文替代 `release-gate.ps1`、`verify-stack.ps1` 或
> Release Owner 的签字。
