# S5 paired release runbook（草案，2026-12-13）

> **状态：DRAFT / BLOCKED。不是批准、不是排期、不是实现授权、不是 wire/schema 冻结、
> 不是 E2/E3 证据、不是 release，也不是 CCB breaking 批准。**
> 本文件只描述**将来**在 S5 全部前置满足且获得 CCB/ARB/Owner/Release Owner/QA 授权后，
> backend→web 的配对发布顺序、fail-closed 窗口、发布卫生检查、回滚演练与独立签署门。
> 所有必需 tag/digest/签名/产物均为 `<TBD-BY-RELEASE-OWNER>`；**未执行任何部署/构建/测试**。
>
> 依据：`ADR-S5-V1-WIRE-RETIREMENT-2026-12-12.md`（Proposed/BLOCKED）；
> `docs/evidence/S5-PREREQ-LEDGER-2026-12-13.md`（11 项前置 0/11 MET）；
> `docs/operations/RELEASE-MANIFEST.md`；`scripts/{release-gate,verify-stack,rebuild-web}.ps1`；
> `docs/evidence/TRUE-STACK-RUNBOOK-2026-12-12.md`；`docs/architecture/CONTRACT-CHANGE-BOARD.md` §6。
> 不包含私有源码、私有绝对路径、密钥或 native 构建证据。

## 1. 目的、范围与不可违反的约束

**目的**：在一次维护窗口内，把 Feature RPC 从 1.92.0 升到 2.0.0（删除 V1 sketch-write wire 与
`LubanRpcInterface`），并按 backend 先、web 后的顺序完成配对发布；窗口内旧 1.92 web 必须
在握手期 fail-closed，不接受混合 major。

**范围**：本 runbook **只覆盖 ADR-S5 §3 的 option A**——Feature RPC 1.92.0 → **2.0.0 major**、
旧客户端在握手期 fail-closed。**option B（CCB 登记兼容窗口 + 应用层版本门；窗口内保留 V1 wire）
不在本 runbook 覆盖范围内**；若选择 B，必须另写 appendix/runbook（窗口日期/退出条件、旧 wire
保留与 retired 码、应用层版本门、回滚策略）并独立获得 CCB/Release 批准。不得用本 runbook 的
步骤、产物清单或计划内 fail-closed 窗口描述 option B。

**不可违反**：

1. 11 项前置（`S5-PREREQ-LEDGER-2026-12-13.md` §2）未全部 `MET` → 不进入本 runbook 的执行步骤。
2. 不删除 legacy 读适配器（X-41）；不迁移/回填/重写旧 v1 文档；不新增迁移 UI。
3. 不使用 `-AllowContractSkew`；不在 1.9x minor 内删除；不以 skip/`--update` 掩盖。
4. 不把 `candidate artifact-layout (local, non-release)`、source-mode、StandaloneDb、单测或 mock
   当作发布证据。
5. 发布由 Release Owner 执行；实现者不得自证 E2/E3；QA 必须独立。
6. 任一检查 FAIL → 停止并回滚配对；不得“继续观察”或跳过。

## 2. 入口门（全部满足才可执行）

| 门 | 要求（执行前逐项记录） | 当前状态（2026-12-13） |
|---|---|---|
| G0 前置账本 | 11/11 `MET`；每项附证据 | **BLOCKED（0/11 MET）** |
| G1 CCB breaking | CCB 条目录入并 Approved；含 2.0.0（Owner 2026-12-13 已决；option B 不选）、配对、回滚、证据条件 | **PENDING（未提交）** |
| G2 ARB/ADR | ADR-S5 经 ARB 评审（冻结后变更）；ADR 状态不再是 Proposed/BLOCKED | **PENDING** |
| G3 产物 | 2.0.0 backend + web 的不可变 tag/registry digest/manifest 已生成 | **MISSING** |
| G4 回滚基线 | 已发布且 digest-pinned 的上一对 1.92 artifacts 可在窗口内重新部署 | **MISSING** |
| G5 发布卫生 | manifest/hygiene/SBOM/签名/attestation/provenance/native digest 全绿 | **MISSING** |
| G6 QA | 独立 runner 已排期；E2/E3 计划批准；实现者不签收 | **PENDING** |
| G7 窗口 | 维护窗口、公告、写入冻结/只读操作程序、回滚演练完成 | **PENDING** |

> G0 的每一项与 owner 见账本；不得把 G1-G7 的“计划”写成“已完成”。

## 3. 发布产物清单（全部为 BLOCKED/pending）

| 产物 | 要求 | 当前状态 |
|---|---|---|
| `release-manifest.json` | `contractVersion=2.0.0`；`tag` 不可变；`sourceCommit` 40/64 hex；`images[].digest` 为 registry digest | **MISSING** |
| backend 2.0.0 artifact | 私有 backend 以匹配 `@luban-cad/shared` 2.0.0 重建；V1 handler/validator 删除；`/rpc/metadata` 2.0.0；provenance `contractVersion=2.0.0` | **MISSING** |
| web 2.0.0 image | shared→editor→viewer→web 顺序构建；镜像 bundle 内 `LubanFeatureRpcInterface` 2.0.0；registry digest 入 manifest | **MISSING** |
| native provenance | 脱敏 `provenance.public.json` + 文件 SHA-256；无宿主路径/私有 commit；握手 `interfaceVersion/opCount` 记录在受控证据 | **MISSING / 不可信（VS-0）** |
| SBOM | `evidence[] kind=sbom` | **MISSING** |
| signature 或 attestation | `evidence[]` 的 `kind=signature` 或 `kind=attestation`；签名身份/证书须在发布环境验证 | **MISSING** |
| provenance evidence | `evidence[] kind=provenance` | **MISSING** |
| 1.92 回滚对 | 1.92 web + 1.92 backend 的不可变 tag/digest/manifest，保留可重部署 | **MISSING** |
| Hub fresh-DB | 固定镜像/流程与 fresh Postgres 迁移证据 | **NOT PROVEN** |
| e2e 迁移/退役 | 见 `S5-E2E-V1-SEED-INVENTORY-2026-12-13.md`；逐 spec 批准 | **DRAFT-IN-PROGRESS** |

**tag/digest 不在本草案中预填**：执行时由 Release Owner 从 registry/构建输出收集并写入
manifest；不得手写占位 digest、伪造 SBOM/签名或复制历史 tag。

## 4. 部署顺序与 major fail-closed 窗口

### 4.1 顺序（不可交换）

```text
预检/冻结写入 → 部署 backend 2.0.0 → 【计划内 fail-closed 窗口：旧 1.92 web 被握手拒绝】
→ 部署 web 2.0.0 → verify-stack Release + 冒烟 + QA → 退出窗口
```

- **先 backend 后 web**：D-FT08-06；旧 1.92 web 在 backend 2.0.0 上线后、web 2.0.0 上线前
  必然处于握手不兼容状态；这是**计划内**窗口，不是故障。
- **禁止先 web 后 backend**：旧 1.92 backend 不能服务 2.0 web；会把窗口变成不可控故障。
- **禁止 1.92 web + 2.0 backend 的混合态长期存在**；窗口只用于切换，不宣称“灰度兼容”。
- 握手规则：同 major 且 backend minor ≥ frontend minor 才兼容（`scripts/verify-stack.ps1:731-801`）。
  2.0.0 backend 对 1.92 web 是 major 不匹配 → fail-closed。

### 4.2 执行步骤（模板；未执行）

| 步 | 动作 | 通过条件/记录 |
|---:|---|---|
| 0 | 维护公告；冻结用户写入/外部集成；记录当前 1.92 配对 tag/digest/commit/bundleHash；确认回滚对可拉取 | 变更单、时间窗、回滚对 digest 清单 |
| 1 | 预检 manifest/hygiene/文件字节（§5 命令） | 全部 exit 0；记录 tag/commit/digest/evidence hash |
| 2 | 部署 backend 2.0.0（私有产物 + gates 配置）；不改 schema/不迁移数据 | `/health` 200；`/rpc/metadata` = `LubanFeatureRpcInterface-2.0.0`；solver ready（如适用） |
| 3 | 运行 `release-manifest.mjs verify-runtime --file <release-manifest.json> --base-url <backend>` | 清单 `contractVersion` 与运行时 2.0.0 一致 |
| 4 | **fail-closed 观察**：用旧 1.92 web 尝试打开 Part Studio/发起 RPC | 握手稳定拒绝；零模型写入；记录页面/日志/网络证据；不得把浏览器缓存或其他错误当握手证据 |
| 5 | 部署 web 2.0.0 不可变镜像（release profile，digest-pinned） | web 镜像内 bundle 版本 2.0.0；旧 web 不再被路由 |
| 6 | 运行 `verify-stack.ps1 -ContractGateMode Release` | 全绿；Step G 为 web=2.0.0/backend=2.0.0 |
| 7 | 冒烟：v2 create/edit/extrude/undo/redo/冷重开；V1 负向零写；旧 v1 文档只读 | 见 §6；失败即停止 |
| 8 | 独立 QA 签收；退出窗口；归档证据；监控 | E2/E3 证据完整；无 red test；无伪造/未执行写“未执行” |

### 4.3 fail-closed 窗口规则

- 窗口内允许的失败：旧 web 的版本握手拒绝、旧 web 的 Part Studio 不可打开。
- 窗口内不允许：旧 web 的**写请求成功**、任何 V1 写 op 落库、任何未记录的成功/静默 no-op。
- 若旧 web 仍可写或握手未拒绝 → **立即停止**，按 §7 回滚；不得进入 web 2.0 部署。
- 窗口时长、公告文本、写入冻结方式由 Release Owner 与产品 owner 在 G7 决定；本草案不排期。

## 5. Manifest / hygiene / SBOM / 签名 / native digest 检查

### 5.1 本地工具链命令（模板）

```text
# 1) 清单结构 + 策略 + 源 commit + 契约版本
node scripts/release-manifest.mjs verify \
  --file <release-manifest.json> \
  --expected-source-commit <40-or-64-hex> \
  --expected-contract-version 2.0.0 \
  --require-native-provenance --require-release-evidence

# 2) 清单声明的 nativeProvenance/artifacts/evidence 文件字节重算
node scripts/release-manifest.mjs verify-files \
  --file <release-manifest.json> --root . \
  --require-native-provenance --require-release-evidence

# 3) backend 上线后：运行时 /rpc/metadata 与清单 contractVersion 对账
node scripts/release-manifest.mjs verify-runtime \
  --file <release-manifest.json> --base-url <http://backend-host:port>

# 4) release hygiene（release 模式忽略全部本地 waiver）
node scripts/check-release-hygiene.mjs --mode release \
  --manifest <release-manifest.json> \
  --expected-source-commit <40-or-64-hex> --expected-tag <immutable-tag>

# 5) release compose 镜像解析（manifest digest -> <name>@sha256:<digest>）
node scripts/render-release-images.mjs --manifest <release-manifest.json> --check

# 6) 发布门（manifest 文件字节 + hygiene + verify-stack）
powershell -File scripts/release-gate.ps1 \
  -ManifestPath <release-manifest.json> -VerifyManifestFiles \
  -ExpectedSourceCommit <40-or-64-hex> -ExpectedTag <immutable-tag>
```

### 5.2 每个检查证明什么、不证明什么

| 检查 | 证明 | 不证明（必须由发布环境另行核对） |
|---|---|---|
| `release-manifest.mjs verify` | 字段/类型/策略/`latest` 拒绝/源 commit/契约版本 | registry digest 真实性、SBOM 内容、签名身份 |
| `verify-files` | 声明的 nativeProvenance/artifacts/evidence 本地字节与 SHA-256 一致 | 解析 SBOM、验签、证书身份、镜像绑定、registry digest |
| `release.hygiene` `--mode release` | 镜像 pin、release profile、构建脚本、`contract.shipped`、`provenance.public`、manifest/evidence 存在与 digest 一致、弱默认密钥 | 真实 registry/OCI label 对账、签名信任根、SBOM 语义 |
| `render-release-images --check` | release compose 的每个镜像都能从 manifest 解析为 digest | 镜像是否真实存在/可拉取 |
| `verify-runtime` | 运行时 `/rpc/metadata` 的 Feature RPC 版本与清单一致 | 源 commit 对账（metadata 不暴露 commit）、业务冒烟 |
| `verify-stack Release` | 栈服务、web/MS 契约握手、镜像/挂载等运行态检查 | 全量特征/几何/undo 能力、E2/E3 签收 |
| `release-gate.ps1` | 上述门与产物/清单的集成结果 | QA 签收、Legal 许可、CCB/ARB 批准 |

### 5.3 发布环境必须另行完成的核对（不得由上述工具冒充）

1. **Registry digest/OCI label**：每个 `images[].digest` 来自 registry 侧推送输出；核对
   `org.opencontainers.image.revision` 等 label 与 `sourceCommit`/digest 一致。
2. **SBOM**：生成并验证 SPDX/CycloneDX 内容，绑定到实际镜像/产物；本仓工具不解析 SBOM。
3. **Signature/attestation**：用发布信任根进行密码学验签，核验证书身份、subject digest、builder identity；
   本仓工具只核对文件字节。
4. **Native digest/provenance**：`nativeProvenance` 文件 SHA-256、握手 `interfaceVersion/opCount`、
   文件不得含宿主绝对路径/私有 commit；X-07 残余须在发布记录中如实披露。native 构建细节按 P0-07
   留在受控区，不写入本公开文件。
5. **数据/许可/HITL**：无迁移/回填；旧文档只读；维护窗口/公告/写入冻结由 HITL 流程执行；
   未授权 ACIS/格式/内核能力 fail-closed。

## 6. 发布后冒烟与证据

在隔离栈（或经批准的发布候选栈）由独立 runner/QA 执行；不得用主栈/生产数据：

| 场景 | 断言 |
|---|---|
| v2 正向 | `createSketchV2`/`applySketchEdit`/output/feature（extrude 等）/undo/redo/冷重开；契约与设计头 pins 一致 |
| V1 负向 | 四个 V1 草图写 op 稳定拒绝、零写；`LubanRpcInterface` 不可用/已移除（若本次删除）；无半成品/零 applyOp |
| 旧 v1 文档 | 可打开、只读、不可编辑；legacy 读适配器（`getSketch`/`listSketches`/`getFeatureTree` 形状）仍可读；无迁移/回填 |
| 握手 | 2.0 web + 2.0 backend 兼容；旧 1.92 web 在窗口内 fail-closed（计划内证据） |
| 发布门 | `verify-stack Release`、manifest verify/verify-files、hygiene、release-gate 全绿 |
| 数据 | 发布/冒烟不引入 schema 变更；不 rewrite 旧文档；基线数据只读 |

证据记录必须含：commit、`worktreeDirty`、bundleHash、freeze hashes、interfaceVersion、镜像/产物
digest、native provenance 摘要、环境、隔离 project/ports/volumes、命令、testIds、redTestIds、
日志/截图/trace 的受控引用、runner/signer、结果与时间。未执行写“未执行”，不写 PASS。

## 7. 回滚（digest-pinned 配对 + 演练）

### 7.1 回滚原则

1. **只允许整对回滚**：上一对 1.92 web + 1.92 backend（digest-pinned），不得只回退 web/shared/backend。
2. **数据姿态**：S5 不做迁移/回填；回滚不 rewrite 文档。回滚窗口内冻结写入，优先只读验证；
   若 2.0 期间产生了 v2 数据，回滚后必须按 v2 读面验证可读性；不得声称“数据绝对无变化”除非证据。
3. **握手**：回滚后 1.92/1.92 兼容；若仍为混合 major → fail-closed，停止并恢复配对。
4. **冻结/bundle**：回滚提交同批恢复 `v1-freeze`/`contract-freeze`/`modeling-freeze`/`rpc-validator-freeze`
   与 contract bundle；不得手改 hash、不得 `--update` 掩盖漂移。
5. **回滚目标**：必须是已发布、digest-pinned 的上一对 1.92 artifacts；当前不存在该基线（账本 #10）
   → S5 不得开工。

### 7.2 回滚步骤（模板；未执行）

| 步 | 动作 | 验证 |
|---:|---|---|
| 1 | 停止 web 2.0 流量/部署；保持数据只读 | 无新写/无新版本 |
| 2 | 停止 backend 2.0；部署 1.92 backend 配对产物 | `/health` 200；`/rpc/metadata` 1.92.0 |
| 3 | 部署 1.92 web digest | web bundle 1.92；旧文档只读行为符合 S3 |
| 4 | 验证 1.92/1.92 握手与只读冒烟 | `verify-stack Release`；无 V1 写回退声明 |
| 5 | 归档回滚证据；恢复写入需 owner 批准 | 时间窗、digest、日志、QA |

### 7.3 回滚演练（S5 前必须完成）

- 在**隔离栈**先用 1.92 配对，再部署 2.0 配对，观察旧 web fail-closed，再按 §7.2 回滚到 1.92 配对；
- 记录每步 tag/digest、`/rpc/metadata`、握手结果、零写/只读断言、耗时；
- 独立 QA 签收；未演练 → S5 不进入执行；
- 本草案**未执行任何演练**。

## 8. 独立 QA / CCB / ARB / Release / Legal 门

| 门 | 要求 | 当前状态 |
|---|---|---|
| CCB breaking | 按 §9 条目 Approved；breaking 需 ADR/ARB；批准必须是非 requester 的 P1 契约 owner（或 P1 deputy/ARB 共同） | **PENDING** |
| ARB | ADR-S5 及冻结后变更签字；不是 CCB Approved 可替代 | **PENDING** |
| Owner | 实现/证据 owner 记录；不得自批 | **PENDING** |
| Release Owner | 执行发布、生成 tag/digest/manifest、宣布窗口、触发回滚 | **NOT SCHEDULED** |
| 独立 QA（Q1/runner） | E2/E3 由非实现者执行并签收；失败不放宽/不重跑至绿 | **NOT ASSIGNED** |
| Legal/LGL | native 分发/provenance、许可门；未授权能力 fail-closed | **PENDING** |

- `X-40` 仅覆盖 `CCB-20261212-002`，**不是** S5 的单人签署先例；S5 必须自登记；一旦存在独立
  评审者必须独立签署。`X-41` 的只读/不迁移约束是 S5 的停止条件。
- 文档/草案不改变 Gate/Release/能力账本；不得以本 runbook 宣称任何门通过。

## 9. CCB breaking 条目草案（draft，未提交、未批准）

> 本节是**草案模板**，不是批准，不是冻结，不是排期。条目编号由 CCB 分配；不得预填虚假编号。
> 按 `CONTRACT-CHANGE-BOARD.md` §6 模板填写。

### CCB-YYYYMMDD-NNN（draft）— S5：Feature RPC 2.0.0 与 V1 sketch-write wire 退役

- **Status**: Draft — NOT SUBMITTED / NOT APPROVED
- **Requester**: SP1 契约 owner / A0（治理入口；不是批准人）
- **Owner**: SP1（shared producer）+ SP3 私有 backend owner + SP6 web owner；Release Owner 执行发布
- **Approver**: 非 requester 的 P1 契约 owner（或 P1 deputy/ARB 共同）；breaking 另需 ARB；CCB 记录；
  Release Owner/QA/LGL 按角色签字。**当前未签字。**
- **Repos**: public（shared/viewer/web/e2e/docs）+ private-backend（V1 handler/validator 删除、2.0.0 产物）
  + release（tag/manifest/digest）；不新增 Hub/schema/native 契约变更
- **Contract surface**（公开可定位）：
  - `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`：`FeatureOp` 四个 V1 草图写 kind
    （`updateSketchConstraint`/`insertSketch`/`updateSketch`/`deleteSketch`）；interfaceVersion 1.92.0 → 2.0.0；
  - `luban-cad/packages/shared/src/opDsl.ts`：`OP_KINDS` 12 → 8、serialize/parse 分支与 DSL 测试；
  - `luban-cad/packages/shared/src/rpc/LubanRpcInterface.ts`：15 方法删除（1.1.0 → 无）；
  - `luban-cad/packages/viewer/src/host/web-initializer.ts:105` 注册移除；
  - 经审计可删的 deprecated 写接受面/DTO 别名（**条件项**；读形状保留，无法保留则 defer；不删 legacy
    read adapter、22 个 feature type、v2 方法、`getSketch`/`listSketches`/`getFeatureTree` 读面）
- **Change type**: **breaking**
- **Version bump**: `LubanFeatureRpcInterface` 1.92.0 → **2.0.0**（major）。**本 runbook 只覆盖
  option A**；option B（CCB 登记窗口 + 应用层版本门）不由本 runbook 覆盖，须另立 appendix/runbook
  并在 CCB 登记窗口/退出条件；两种选项不得混用，不得在 minor 内删除。
  `LubanRpcInterface` 1.1.0 → 删除（无版本握手可依赖）；
  `v1-freeze.json`/`contract-freeze.json` 评审式 `--update` + bundle 重生成；`v1FeatureTypes` 不删
- **Dual release**: 是。shared → backend → web 同一批；backend 先、web 后；manifest `contractVersion=2.0.0`；
  Hub/WA/native 不在本变更的逻辑范围（native 仅发布 provenance 证据）
- **Freeze matrix update**: 更新 `INTERFACE-FREEZE-MATRIX.md` 对应行/版本/证据；`check-contract-freeze`、
  `check-v1-freeze`、`check-contract-bundle`（ci+release）同 PR；CI 不跑 `--update`
- **Compatibility**:
  - 旧 1.92 web 对 2.0 backend：major 不匹配 → 握手期 fail-closed（计划窗口）；
  - `LubanRpcInterface` 删除**没有**握手保护 → 必须完成外部消费者清单/配对发布；无法枚举不得删除；
  - 旧 v1 文档只读可打开、不可编辑；不迁移/不回填（X-41）；无 v1 写兼容承诺；
  - 未知/旧载荷 fail-closed；不得静默 strip/降级到 v2 写
- **Evidence**: 单元/契约；freeze/bundle ci+release；真栈 E2/E3（v2 正向、V1 负向零写、旧文档只读、
  undo/save/reopen/冷重开）；`verify-stack Release`；manifest verify/verify-files/hygiene/release-gate；
  独立 QA 签收；未执行写“未执行”
- **Rollback**: 整对回退到 digest-pinned 上一对 1.92 artifacts；冻结/bundle 同批恢复；无迁移/回填；
  回滚演练先行；不得只回退单侧
- **Security/license/HITL**: 删除/破坏性变更需维护窗口与公告；native provenance/分发由 LGL 签；
  未授权 ACIS/格式/内核能力保持 fail-closed；无新增权限
- **Decision**: **PENDING** — 日期/签字角色/条件均未填写；本草案不得作为 Approved 使用
- **Links**: `ADR-S5-V1-WIRE-RETIREMENT-2026-12-12.md`；
  `docs/evidence/S5-PREREQ-LEDGER-2026-12-13.md`；本 runbook；
  `docs/evidence/S5-E2E-V1-SEED-INVENTORY-2026-12-13.md`；`CCB-20261212-002`；`EXCEPTIONS.md` X-40/X-41；
  `INTERFACE-FREEZE-MATRIX.md`

**范围排除（不得在本条中批准）**：legacy 读适配器删除；旧文档迁移/回填/重写；22 个 feature type 删除；
v2 方法/新增能力；Hub/schema/native/solver 变更；S4 未完成工具；`LubanIpcInterface`（不在 S5）。

## 10. 执行记录模板（将来填写；当前为空）

| 字段 | 值 |
|---|---|
| releaseId / tag / sourceCommit | `<TBD-BY-RELEASE-OWNER>` |
| manifest path / sha256 | `<TBD>` |
| backend artifact digest / `/rpc/metadata` | `<TBD>` |
| web image digest / bundle contractVersion | `<TBD>` |
| nativeProvenance path/sha256 | `<TBD>`（受控区） |
| SBOM / signature / attestation / provenance evidence | `<TBD>` |
| 回滚对 tag/digest | `<TBD>` |
| 窗口 start/end（时区） | `<TBD>` |
| fail-closed 观察证据 | `<TBD>`（未执行） |
| verify-stack / release-gate 结果 | `<TBD>`（未执行） |
| QA runner / signer | `<TBD>` |
| result | `<TBD>`（未执行；不得预填 PASS） |

## 11. 停止条件与不宣称

**停止条件**：任一项前置未 `MET`；私有 2.0.0 产物缺失或 embedded shared 版本不一致；使用
`-AllowContractSkew`；v2 gates 未开启或 S4 缺口迫使回退 v1 写；fresh Hub DB/native provenance/Docker
真栈任一不可复现；无独立 QA；冻结/bundle release 失败；工作树 dirty 却发布；仍有可执行 V1 caller；
旧文档只读回归失败；计划包含删除 legacy 读适配器或迁移/回填；CCB/ARB/Release/Legal 未签；
X-40 过期或出现独立评审者后仍按单人签署。

**不宣称**：本草案不批准 S5、不排期、不授权实现、不冻结 wire/schema、不发布、不提供 E2/E3；
不改变 Gate/能力账本；未执行即写“未执行”；不含私有源码/路径/密钥/native 构建证据。
