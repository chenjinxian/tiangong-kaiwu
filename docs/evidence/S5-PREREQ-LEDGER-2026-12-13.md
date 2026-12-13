# S5 配对发布前置账本（2026-12-13）

> **状态：规划/只读核查账本（E1 级），不是 ADR 批准、不是 CCB/ARB 签字、不是实现授权、
> 不是 wire/schema 冻结、不是 E2/E3 证据、不是 release。S5 结论仍为 `BLOCKED`。**
> 本文件以 `ADR-S5-V1-WIRE-RETIREMENT-2026-12-12.md` §4 的 11 项前置为源，逐项核对
> 2026-12-13 仓库当前事实；**本文件自身**未执行真栈、未改产品代码/测试、未 commit。
> 另有独立的 test-only e2e 迁移（pilot `sketch-face-plane.spec.ts` + Batch1 5 个 spec：
> `draft-ui`/`move-face-ui`/`mirror-face-ui`/`part-rename`×2/`chamfer-expression`）已于
> 2026-12-13 执行并绿色（Batch1 7 passed/6.0m）；仅登记为 #11 进度，不改变任何前置状态
> 或 S5 结论。
>
> 配套文件：`docs/architecture/S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md`（发布 runbook 草案）、
> `docs/evidence/S5-E2E-V1-SEED-INVENTORY-2026-12-13.md`（e2e V1 seed 盘点/设计）、
> `docs/evidence/S5-SEED-PILOT-E2E-2026-12-13.md`（单 spec pilot 证据）、
> `docs/evidence/S5-BATCH1-E2E-2026-12-13.md`（Batch1 证据）。
> 文件不包含私有源码、私有绝对路径、密钥或 native 构建证据。

## 1. 状态口径

| 状态 | 含义 |
|---|---|
| `MET` | 有可复核的当前产物/证据满足 ADR §4 判定；不等于 ADR/CCB/ARB/QA 签字。 |
| `PARTIAL` | 部分条件在本地/source-mode/candidate 成立，但发布级产物或独立证据缺失。 |
| `NOT MET` | 所需产物/决定不存在，或现有产物被既有证据判定不可用。 |
| `DRAFT` / `DRAFT-IN-PROGRESS` | 只有文档/盘点草案，未批准、未执行。 |
| `BLOCKED` | 任一项未满足时的整体结论；不得以单项推进替代。 |

**2026-12-13 汇总：11 项中 `MET` = 0；`PARTIAL` = 3（#2/#5/#6）；`NOT MET` = 6（#1/#3/#4/#7/#9/#10）；
`DRAFT` = 1（#8）；`DRAFT-IN-PROGRESS` = 1（#11）。S5 = `BLOCKED`。**

## 2. 11 项前置账本

| # | ADR §4 前置（源） | 当前状态（2026-12-13 核查） | Owner（角色） | 所需产物/决定 | 证据（file:line） | Blocked-on |
|---:|---|---|---|---|---|---|
| 1 | 私有 `luban-backend` 按承载删除的 **2.0.0（或 CCB 登记窗口）** + 匹配 embedded shared 重建/发布；V1 handler 删除；v2 gates 开启（1.92 只是下限） | `NOT MET`：公开源码为 Feature RPC `1.92.0`（`LubanFeatureRpcInterface.ts:2990`），`LubanRpcInterface` `1.1.0`（`LubanRpcInterface.ts:32`）；不存在 2.0.0/窗口配对产物。公开 Release 产物为 1.85.0；本地 `dist-backend` 基线为 1.86.0（dirty rebuild）；另有本地 candidate artifact-layout 1.92.0（non-release、gitignored）；均不是 2.0.0 配对发布产物 | SP3 私有 backend owner（B1/B3）+ Release Owner（与 SP1 契约 owner 配对） | 批准的 CCB breaking 条目（2.0.0 major 或登记窗口）；私有 backend 2.0.0 重建（embedded shared 2.0.0、V1 validator/handler 删除、`/rpc/metadata` = 2.0.0、provenance `contractVersion=2.0.0`）；digest-pinned 产物 | `docs/evidence/S4-S5-GATE-MATRIX-2026-12-12.md:17`；同文件 §2 `:19-32`；`docs/evidence/VS-0-BASELINE-BLOCKED-2026-12-12.md:58`；ADR §4 #1 `:133` | CCB/ARB 批准；shared 2.0.0 producer 变更；私有仓实现与发布；#10 回滚基线 |
| 2 | v2 产品 gates：AIRR-FT08-S3 §8 的 11 项显式开启；SK-C13 merge 保持 off | `PARTIAL`：私有 backend 源码已含 11 gates，source-mode 本地 `.env` 临时开启并验证 `/rpc/metadata` 1.92.0；但不在发布产物/发布配置中，无 release artifact 证据；SK-C13 off 口径已记录 | SP3 backend owner + SP6 web owner + SP7 Q1 | 发布产物内 gates 配置与开启证据；`/rpc/metadata`/gate probe；gates off 时 web fail-closed 证据；SK-C13 off 声明 | `docs/evidence/S4-S5-GATE-MATRIX-2026-12-12.md:16,28`；`docs/evidence/S3-V2-ONLY-ROUTE-STATIC-2026-12-12.md:94-101`；`docs/evidence/S4F-TRUE-STACK-E2-RPC-2026-12-12.md:19` | #1 配对产物；#6 隔离栈；独立 QA |
| 3 | S4 的 v2 草图/工具/尺寸/输出/消费缺口与证据完成到可发布程度 | `NOT MET`：S4a 仅 E1 DONE；S4b/S4c/S4d/S4e `BLOCKED`；S4f source-mode 与 candidate artifact-layout（local, non-release）通过，但 release artifact-mode、人类 QA、D-A13/output 决策未完成 | S4 切片 owner（SP6/SP3/SP2/SP1）+ Q1 | S4b/c/d 的 AIRR/ADR/CCB 与 v2 实现；S4e Legal；S4f release/QA；能力账本按实际降级 | `docs/evidence/S4-S5-GATE-MATRIX-2026-12-12.md:11-16`；同文件 §3 `:36-39`；`docs/evidence/S4F-TRUE-STACK-E2-RPC-2026-12-12.md:209-221` | S4b/c/d live 证据、AIRR/ADR/CCB；S4e Legal；S4f 发布产物与 QA |
| 4 | Native provenance：pin 的 imodel-native 构建、`provenance.public.json`、文件 digest；无宿主路径/私有证据 | `NOT MET`：本地 candidate 使用非发布 native overlay；native addon 完整性与其随附 provenance 不一致，VS-0 判定 artifact-mode 证据不可信；X-07 残余仍登记 | SP2 native（N1）+ Release Owner + SP8 LGL | pin 的 native 构建、脱敏 `provenance.public.json`、native/artifact digest、握手 `interfaceVersion/opCount`；`check-release-hygiene` 的 `provenance.public` PASS；X-07 如实登记 | `docs/evidence/VS-0-BASELINE-BLOCKED-2026-12-12.md:60`；`docs/evidence/S4F-TRUE-STACK-E2-RPC-2026-12-12.md:127-139`；`docs/operations/RELEASE-MANIFEST.md:19-20` | native 发布管线与 provenance 对齐；#9 release hygiene；公私边界审查 |
| 5 | Hub fresh-DB bootstrap 可复现（`CheckpointForeignKeys2026102922000` workaround 固定镜像/流程） | `PARTIAL`：本地已构建 freshdb 镜像（revision 记录于证据），但**未部署、未做 fresh-DB 证明**；workaround 镜像不在公开 registry | SP5 Hub（H1）+ SP7 Q1 | 固定镜像/流程；fresh Postgres 迁移成功证据；不依赖公开 registry 中不存在的镜像 | `docs/evidence/S4-S5-GATE-MATRIX-2026-12-12.md:25`；`docs/evidence/VS-0-BASELINE-BLOCKED-2026-12-12.md:59` | 镜像/流程固定；#6 隔离栈 |
| 6 | Docker 真栈可用：daemon、隔离 project/ports/volumes、artifact-mode 冒烟 | `PARTIAL`：S4 期间 daemon/现有 release stack 可用并跑过 candidate artifact-layout；VS-0 preflight 时 daemon 不可达；尚无 S5 隔离 release artifact-mode 冒烟 | Release Owner + Q1 + 基础设施 owner | 独立 compose project/ports/volumes/env；artifact-mode（release profile）冒烟；不触碰主栈/主数据 | `docs/evidence/S4-S5-GATE-MATRIX-2026-12-12.md:19-32`；`docs/evidence/VS-0-BASELINE-BLOCKED-2026-12-12.md:61`；`docs/evidence/TRUE-STACK-RUNBOOK-2026-12-12.md:74-104` | Docker 资源；#1/#5/#7/#9 产物 |
| 7 | 公共 web 重建：shared → editor → viewer → web；`rebuild-web.ps1`；镜像内 2.0.0 | `NOT MET`：当前无 2.0 web 构建；`rebuild-web.ps1` 存在但未以 2.0 不可变 tag 执行；镜像 digest 未进入 manifest | SP6 web（C2/C3/C4）+ Release Owner | 顺序构建 shared→editor→viewer→web；`rebuild-web.ps1 -ReleaseTag <不可变 tag 或 digest>`；web bundle 含 2.0；`verify-stack` Step G 为 2.0/2.0 | `scripts/rebuild-web.ps1:17-24,58-93`；ADR §4 #7 `:139`；`docs/evidence/S4-S5-GATE-MATRIX-2026-12-12.md:17` | #1 shared 2.0 producer；#9 manifest |
| 8 | 部署顺序 backend 先、web 后；major 窗口内旧 web fail-closed；不接受混合 major | `DRAFT`：runbook 草案已写（本日配套文件），未批准、未演练；旧 1.92 web 对 2.0 backend 的握手 fail-closed 未现场证明 | Release Owner + SP6 + SP3 + Q1 | 批准的 runbook；维护窗口；部署前后检查；旧 web fail-closed 观察；回滚对与演练 | `docs/architecture/S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md`；ADR §2.3 `:94-96`；`scripts/verify-stack.ps1:731-801` | #1/#2/#7/#9/#10；CCB/ARB |
| 9 | release manifest/hygiene：contractVersion 2.0.0、registry digest、artifact/native digest、SBOM/签名/attestation/provenance | `NOT MET`：仓根无 `release-manifest.json`（只读检查）；无 2.0 tag/registry digest/SBOM/签名/attestation/provenance；工具链在场但未对真实产物运行 | Release Owner + SP8 LGL + SP2/SP3 | 真实 tag/sourceCommit、registry image digests、artifact/native digests、SBOM、signature 或 attestation、provenance；`release-manifest.mjs verify/verify-files`、`check-release-hygiene --mode release`、`release-gate.ps1` 全绿 | `docs/operations/RELEASE-MANIFEST.md:14-49,169-188,258-290`；`scripts/check-release-hygiene.mjs:3-40`；`scripts/release-gate.ps1:1-31,240-310` | #1/#4/#7；签名/registry/release 环境；LGL |
| 10 | **回滚基线存在**：已发布且 digest-pinned 的上一对 1.92 artifacts 被保留并可在窗口内重新部署 | `NOT MET`：公开 Release 产物 1.85.0；本地基线 1.86.0；源码 1.92.0；本地 candidate artifact-layout 1.92.0 无 release tag/manifest/digest-pinned 配对 | Release Owner + SP3 backend owner | 先发布/保留 digest-pinned 1.92 配对（web+backend）与 manifest；窗口内重部署演练；握手检查 | `docs/evidence/VS-0-BASELINE-BLOCKED-2026-12-12.md:58`；`docs/evidence/S4-S5-GATE-MATRIX-2026-12-12.md:27,39`；ADR §7 `:178` | 先建立 1.92 基线（#9/#6）；S5 不得先开工 |
| 11 | **e2e seeds/断言迁移或退役**：V1 `insertSketch/updateSketch/updateSketchConstraint` 的测试/fixture 已迁移到 v2 或登记退役 | `DRAFT-IN-PROGRESS`：只读盘点完成——pilot 前 111 个 spec/197 处 `kind:'insertSketch'`，4 处 `kind:'updateSketch'`，10 个 spec 引用 `updateSketchConstraint`（6 个 spec/18 处为 kind 写调用）。2026-12-13 已 test-only 迁移 **6 个 spec**：pilot `sketch-face-plane.spec.ts`（`0dcf747c42`，2 passed/1.1m）+ Batch1 `draft-ui`/`move-face-ui`/`mirror-face-ui`/`part-rename`×2/`chamfer-expression`（1.94 candidate artifact 真栈 7 passed/6.0m）；均证明 0 V1 草图写。`variables-ui` 因 legacy 尺寸 UI/v2 表达式传播未交付而 BLOCKED/未改。当前树 **105 spec/190 处 `insertSketch`**、**3 处 `updateSketch`**（cplane-point/intro-to-cad/sketch-use）、`updateSketchConstraint` 仍 **6 个 spec/18 处 kind 写调用**（当前树共 19 个 spec 引用：6 kind 写 + 13 仅注释/名单/spy）。仍无任何退役、无 V1 wire 删除、无独立 QA/隔离栈；#11 未完成 | SP7 Q1 + SP6 web test owners | 逐 spec 处置批准；v2 seed helper 实现与验证；四 spec pilot（1 个已执行）+ Batch1 5 spec（已执行）；legacy-only 测试作业策略；正式/独立证据；不得用 skip 掩盖 | `docs/evidence/S5-E2E-V1-SEED-INVENTORY-2026-12-13.md`；`docs/evidence/S5-SEED-PILOT-E2E-2026-12-13.md`；`docs/evidence/S5-BATCH1-E2E-2026-12-13.md`；ADR-S5 §2.1（2026-12-13 校正）；`luban-cad/apps/web/e2e/sketch-slot.spec.ts:239,487` | #1/#2/#3；QA 资源；Use/Slot/Pierce/projection 的 S4c/S4d 决策；其余 105 spec + 3 个 updateSketch 站点 |

## 3. 只读核查事实（2026-12-13）

### 3.1 契约面仍在，未删除

- `FeatureOp` union 仍含四 op：`updateSketchConstraint` `LubanFeatureRpcInterface.ts:1677`、`insertSketch:1686`、
  `updateSketch:1692`、`deleteSketch:1699`；`interfaceVersion = "1.92.0"` 在 `:2990`。
- `LubanRpcInterface` 仍为 `1.1.0`（`LubanRpcInterface.ts:32`），15 个方法仍在（`:50-176`）；
  viewer 注册点 `web-initializer.ts:105` 未移除。
- 冻结清单仍保护 V1 面：`v1-freeze.json` `v1FeatureOpKinds=12`、`v1FeatureTypes=22`、`v1RpcMethods=20`，
  `surfaceHash=sha256:5ce38a43…`；`contract-freeze.json` Feature 1.92.0 `sourceHash=sha256:eaaadec6…`；
  `contract-bundle.json` Feature 1.92.0 + legacy 1.1.0。**本日未运行 `--update`、未改 hash。**

### 3.2 产品 web 已无 V1 草图写入口（ADR 旧清单已过时）

- `apps/web/src` 非测试源码对四 op 的引号字面量为 **0**；`packages/viewer`、`packages/editor`（非 `lib/dist`）同为 **0**。
  仅剩注释/诊断字符串及 `deleteSketchV2`、`deleteSketchEntities` 等不同标识符。
- 写路径 fail-closed（零发送/零 RPC/零 applyOp）：
  - `useSketchSystem.ts:880-900` `applyUpdate`；`:902-916` `applyConstraintValue`；
  - `PartStudioSidebar.tsx:391-400` 树粘贴；`:518-527` legacy 草图行删除；
  - `SketchDialog.tsx:288-345` 删除 pending v2 草壳只走 `deleteSketchV2`；`:524-546` 清平面同；
  - S3 R4 结论与 grep 证明见 `docs/evidence/S3-V2-ONLY-ROUTE-STATIC-2026-12-12.md:84-92`。

### 3.3 e2e V1 seed 计数（只读）

| 项 | 计数 | 命令/位置 |
|---|---:|---|
| `.spec.ts` 含 `kind:'insertSketch'` | **111** | `grep -rlE "kind:\\s*['\"]insertSketch['\"]" e2e --include='*.spec.ts'` |
| `kind:'insertSketch'` 调用点 | **197** | 根 e2e 100 spec/177 处；`e2e/examples` 11 spec/20 处 |
| `kind:'updateSketch'` 调用点 | **4** | `cplane-point.spec.ts:64`、`examples/intro-to-cad.spec.ts:210`、`sketch-face-plane.spec.ts:184`、`sketch-use.spec.ts:175` |
| 引用 `updateSketchConstraint` 的 spec | **10** | 盘点基线（S4b spec `9455ebaed9` 之前）：6 个 spec/18 处为 `kind:'updateSketchConstraint'` 写调用（`sketch-slot.spec.ts:239,487` 等）；另 4 个仅为注释/方法名单 |
| `LEGACY WIRE REGRESSION` 头注 | 111 中 **15** | 全部 LEG 头注 17 个；另 2 个无 `insertSketch` |

> `cplane-point.spec.ts` 只有 `updateSketch`、无 `insertSketch`，故不在 111 内；它属于四个 updateSketch
> 站点之一，测试-only 处置见配套 e2e 盘点 §5/§7。`history-tree-read.spec.ts:147` 与
> `sketch-v2-conic-tool.spec.ts:405` 仅在方法名单中提到 `updateSketchConstraint`，不是 V1 写调用。

**2026-12-13 pilot 后（Batch1 前）当时树（只读复核）**：上表 111/197/4 为 pilot 前基线；
`sketch-face-plane.spec.ts` 的 1 个 `insertSketch` + 1 个 `updateSketch` 已改为 v2 后，当时为
**110 个 spec / 196 处 `insertSketch`、3 处 `updateSketch`**；`updateSketchConstraint` 仍为
6 个 spec/18 处写调用。`insertSketch/updateSketch` 的 111→110、197→196、4→3 变化来自该
test-only pilot；`updateSketchConstraint` 引用 10→12 另含 S4b spec `9455ebaed9` 的新增引用。

**2026-12-13 Batch1 后当前树（只读复核）**：Batch1 5 个 spec（6 个测试）迁到 v2 seed 后，
当前为 **105 个 spec / 190 处 `insertSketch`**、**3 处 `updateSketch`**；
`updateSketchConstraint` 仍为 6 个 spec/18 处 kind 写调用，当前树共 **19 个 spec 引用**
（6 kind 写 + 13 仅注释/名单/spy）。证据见 `S5-BATCH1-E2E-2026-12-13.md`。不删除 V1 wire，
不改变 #11 状态。

## 4. 更新规则

- 每次状态变化必须附可复核命令/产物/证据，并同步更新本表与 runbook；不得只改文字。
- `MET` 只表示 ADR §4 的技术判定满足；CCB/ARB/Owner/QA/Release/Legal 签字仍按各自流程。
- 任一 `NOT MET` 或 `DRAFT` 项存在时 S5 保持 `BLOCKED`；不得以 shared-only 删除、`-AllowContractSkew`、
  skip、`--update` 掩盖或“先删再说”推进。
- `X-40` 只覆盖 `CCB-20261212-002`；不得作为 S5 自批先例；有独立评审者后必须独立签署。
  `X-41` 要求旧 v1 文档只读、S5 不删 legacy 读路径。

## 5. 不宣称

- 不宣称 S5 已批准/已排期/已开工、V1 wire 已删除、任何 2.0 产物/tag/digest 存在。
- 不宣称 E2/E3/真栈/release artifact-mode 通过、QA 签收、能力 `supported/full`、接口/schema 冻结。
- 不把 2026-12-13 `sketch-face-plane` test-only pilot 或 Batch1 的单次绿色当作 #11 完成、
  正式 E2/E3/QA、隔离栈/fresh DB 或全部 spec 迁移证据；其环境限制见
  `S5-SEED-PILOT-E2E-2026-12-13.md` 与 `S5-BATCH1-E2E-2026-12-13.md`。
- 不包含私有源码、私有绝对路径、密钥或 native 构建证据；真栈未执行即写“未执行”。
