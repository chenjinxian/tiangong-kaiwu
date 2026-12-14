# A0-PAIRED-RELEASE-MATRIX-PLAN-2026-12-14 — 发布配对矩阵计划（X-008）

> **状态：A0 工程侧交付（E0/E1）；非冻结 / 非发布 / 非法律意见。**
> 日期：2026-12-14；槽位：A0（X-C1）；关联 taskId：**X-008**；证据等级：E0/E1
> （若未来执行发布则为 E4，本轮未执行）。
> 本文件**只出配对计划**：不发布、不生成 digest/签名/SBOM、不写 release manifest、
> 不调用 docker/registry、不运行 release-gate/verify-stack。所有“未执行”项保持未执行。
> 快照时点：2026-12-14 于分支 `docs/m14-a0-slot-governance` 只读读取主树。
> Legal 未确认；本文件是工程侧处置，不是法律意见，不构成授权。

## 1. 目的与边界

- **目的**：为 X-008 建立 shared→backend→web 与 native→backend 的配对矩阵、当前基线/
  回滚事实、发布门与 manifest 必填字段、前置缺口与可执行检查清单。
- **边界**：
  1. 本文不是 release manifest，不是发布记录，不是 QA 签收；
  2. 本文不生成任何 tag/digest/签名/SBOM/attestation，不声明发布就绪；
  3. 本文不改 `release-manifest.schema.json`、`docs/operations/RELEASE-MANIFEST.md`、
     `docs/RELEASE-CHECKLIST.md` 或任何脚本；
  4. 发布由 Release Owner 执行；E2/E3 证据由 Q1/独立 runner 签收，实现者不得自证；
  5. 1.92 回滚对**不存在**；不得以 1.92 作为回滚基线。
- **任务出处**：`docs/superpowers/specs/phase1-task-registry.json` X-008
  （`:6837-6859`，`phase1Status: listed-blocked`，gate `G3+`，dependencies
  “X-001/X-002/X-003 冻结；G3+”，notes 记“无 release；P-17=B 不做发布硬化；
  contract bundle dirty；X-008 只出配对计划，不执行发布”）。
- **派工出处**：`docs/dispatch/2026-12-14/SLOT-A0.md` §3 第 2 项（`:37`）记录
  “1.92 回滚对不存在、回滚基线为 1.85 backend-20261129b”。

## 2. 配对矩阵

### 2.1 shared → backend → web（同批、producer→consumer）

| 项 | 规则 | 依据 |
|---|---|---|
| 顺序 | shared 契约先行；backend 消费；web/viewer 同批；**不得让 consumer 先合并到未发布的契约之上** | `docs/DEVELOPMENT-RULES.md` 团队规则；`INTERFACE-FREEZE-MATRIX.md:785`（“RPC/契约/IPC/schema 变更必须 shared → backend → web 同批次；PR 互相链接”） |
| 版本一致性 | `LubanFeatureRpcInterface.interfaceVersion` 在 shared 源码、MS 产物、运行时 `/rpc/metadata`、release manifest `contractVersion` 四方对账 | `RELEASE-CHECKLIST.md:25`（`contract.shipped`）；`docs/operations/RELEASE-MANIFEST.md:177,292-327`（verify-runtime） |
| RPC 握手语义 | 同 major、backend minor ≥ frontend minor；**1.9x backend 不能服务更高 minor 的 web**，较高 minor backend 可服务较低 minor web（旧载荷兼容）；**不得声称精确握手保护**；backend 不得对 v2 字段静默 strip（CC-1）；R2 应用层版本门未实现 | `INTERFACE-FREEZE-MATRIX.md:126-139`（§3 风险 8 及其 1.90/1.91 延伸） |
| 配对纪律 | 版本 bump、兼容策略、回滚与双端测试同批；consumer 对 producer 接口使用签字后才合并（团队规则）；共享契约变更必须同 PR 更新 `contract-freeze.json` 与 `contract-bundle.json` | `CLAUDE.md` 团队边界；`INTERFACE-FREEZE-MATRIX.md:783` |
| 当前 1.95 事实 | R1-1a：私有 backend 配对分支构建 0 错误、定向 502/502、全量 7152/7183（5 个既有 native/kernel 失败，与本改名无关）；web/viewer 同批；source-mode 真栈 smoke 已完成（类别级/脱敏） | `CONTRACT-CHANGE-BOARD.md:1267-1273`；`INTERFACE-FREEZE-MATRIX.md:705-740` |

**配对 ≠ 发布**：上述“配对构建/定向/全量”是工程配对事实，不是发布证据；
CCB-20261214-001 的 `Dual release` 仍记 **“未配对发布”**（`CONTRACT-CHANGE-BOARD.md:1253`）。

### 2.2 native → backend（canonical pin/Delivery + 握手 + provenance）

| 项 | 规则 | 依据 |
|---|---|---|
| 单一 canonical native | 只保留一个 canonical native；native 改动源码 + `NativeLibrary.ts` + ctest + 下游回归 + provenance | `CLAUDE.md` P0-08；`INTERFACE-FREEZE-MATRIX.md:39` |
| 同 PR 同步 | C++ 接口与 `NativeLibrary.ts` 同 PR；公共 core-common 与私有 native/backend 同批；下游回归 | `INTERFACE-FREEZE-MATRIX.md:39` |
| PSBRep 基线/握手 | checked-in baseline **interfaceVersion 2 / 39 ops** + 运行时握手（`getPSBRepInterfaceVersion`/`getPSBRepOperationCount`/`isPSBRepCompatible`）；旧 2/38 addon 被 exact-match 操作数握手拒绝；core/editor 在 native 前 fail-closed | `INTERFACE-FREEZE-MATRIX.md:40,95-120` |
| stale-addon pin | pinned native commit/Delivery + `using dev build from` 横幅；**无 pin 不声明 target** | `INTERFACE-FREEZE-MATRIX.md:39` |
| provenance | native provenance 必须来自 pin 的 native 构建；公开记录不得含宿主路径/私有仓 commit；`nativeProvenance{path,sha256}` + `--require-native-provenance` + `verify-files` 重算字节 | `RELEASE-CHECKLIST.md:27`；`docs/architecture/release-manifest.schema.json:80-100`；S5 runbook `:161-163` |
| 当前产物事实 | `backend-20261214-r1a` 记录 native `@bentley/imodeljs-native` `5.15.5`，dev build（`source=explicit-delivery`、`requiredTag=v5.15.5`），脱敏公开 provenance 已入资产；完整私有 provenance 不入公开仓 | `docs/RELEASE-backend-20261214-r1a.md:23-24,44-49` |
| 边界门 | native v3/SolverCore 接口须先按 FT-07 冻结边界；X-07 例外仍 open（真栈 e2e、发布产物、托管 native CI 未完成） | `ADR-FREEZE-PACK-2026-12-12.md:38,62-63`；`INTERFACE-FREEZE-MATRIX.md:95-120` |
| 当前缺口 | native canonical pin/provenance 未闭合（S5 记 `MISSING / 不可信（VS-0）`） | `S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md:59` |

### 2.3 Hub / WA / BFF（官方契约 + 镜像 tag/digest + 验签）

| 项 | 规则 | 依据 |
|---|---|---|
| Hub REST | 官方 clients + `docs/api-specs/*.json` + hub Swagger 为语义基准；本地实现不得私改语义；shared 内平行 DTO 不是 Hub REST 语义基准 | `INTERFACE-FREEZE-MATRIX.md:46,122`（§3 风险 4） |
| 镜像 tag/digest | 四个公开镜像（web/hub/webhook-agent/bff）与 MS 产物同 release tag；manifest `images[]` 必须使用 **registry 侧 digest**，拒绝 `latest` | `RELEASE-CHECKLIST.md:25-26,235-241`；`release-manifest.schema.json:47-75` |
| 当前 1.95 镜像事实 | hub/WA/BFF digest 与 `backend-20261129b` **内容逐字节相同，仅按新 tag 重推**；只有 web 与后端产物更新 | `docs/RELEASE-backend-20261214-r1a.md:31-37` |
| Hub 健康/挂载门 | `verify-stack` Step F 硬检查 hub 不得挂宿主 `dist`；当前 release 记录唯一 WARN 为 Step F（hub 以 release compose 项目容器运行、`docker compose ps -q imodelhub` 为空而跳过比较） | `RELEASE-CHECKLIST.md:242-243`；`docs/RELEASE-backend-20261214-r1a.md:70-75` |
| Webhook 验签 | 官方 samples + `docs/WEBHOOK_CONFIG.md`；事件名/头版本化；双仓同 PR | `INTERFACE-FREEZE-MATRIX.md:50` |
| 公开可拉取门 | 四个公开镜像 `visibility=public` + 匿名 registry token/manifest HEAD 200；`verify-public-deps.ps1` | `RELEASE-CHECKLIST.md:307-311` |

### 2.4 web 重建顺序（shared → editor → viewer → web）

- workspace 产物顺序：**shared → editor → viewer → web**；上游包改动后必须按此顺序重建；
  删除/改名 editor 导出后**不重建 viewer `dist`** 会让 Vite 加载旧代码并导致整表工具
  注册失败（`CLAUDE.md`“契约与源码消费”段；X-004 验收同样记“shared→editor→viewer→web
  顺序”，`phase1-task-registry.json:6752`）。
- 发布镜像必须由本仓源码重建（`scripts/rebuild-web.ps1`；不得以重启容器代替重建）。
  S5 runbook 的 web 2.0.0 条目同样要求“shared→editor→viewer→web 顺序构建”
  （`S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md:58`）。
- 禁止手改 `lib/`/`dist/`；生成物变更须与来源、校验同 PR（`CLAUDE.md` P0-02）。

## 3. 当前基线与回滚

| 项 | 事实（逐字引用） | 出处 |
|---|---|---|
| 当前候选基线 | Feature RPC **1.95.0**；tag `backend-20261214-r1a`；**GitHub Pre-release（非生产）**；无 SBOM、无签名/attestation、无 release-manifest、无独立 QA；能力账本 full=0 | `docs/RELEASE-backend-20261214-r1a.md:3-16` |
| 回滚目标 | **1.85 `backend-20261129b`**：“前一个公开预览是 `backend-20261129b`（契约 **1.85.0**）。本候选的回滚目标即该版本。” | `docs/RELEASE-backend-20261214-r1a.md:8,96-97,112-118`；`docs/RELEASE-backend-20261129b.md:14` |
| 1.92 回滚对 | **不存在**：“1.92 回滚对**不存在**；前一公开版本是 1.85 `backend-20261129b`。”；“1.92 回滚对不存在，不能以 1.92 作为回滚基线。” | `docs/RELEASE-backend-20261214-r1a.md:96-97,118`；`docs/evidence/RELEASE-BACKEND-20261214-R1A-TRUE-STACK-2026-12-14.md:94` |
| S5 runbook 状态 | **DRAFT / BLOCKED**；入口门 G0 “**BLOCKED（0/11 MET）**”；G4 回滚基线 **MISSING**；§3 “1.92 回滚对 **MISSING**”；§7.1 “当前不存在该基线（账本 #10）→ S5 不得开工” | `S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md:3-7,39-48,52-68,184-196` |
| 回滚操作口径（1.85） | `scripts/fetch-backend.ps1 -Tag backend-20261129b`；必须从 GHCR 拉取（本地 web tag 已被重指到新镜像，不能依赖本地 tag 回滚） | `docs/RELEASE-backend-20261214-r1a.md:112-117` |
| 记录口径差异 | release 记录记 `verify-stack` **16/17**（唯一 WARN hub），矩阵/CCB 记 **17/18**；两项均为原文，本文不改写，登记为待对账项 | `docs/RELEASE-backend-20261214-r1a.md:70-75`；`INTERFACE-FREEZE-MATRIX.md:732-734`；`CONTRACT-CHANGE-BOARD.md:1270-1273` |

**回滚规则（计划口径）**：整对回滚（上一对 digest-pinned 产物），不得只回退单侧；
回滚同批恢复 freeze/bundle（不得手改 hash、不得 `--update`）；S5 场景下的
major fail-closed 窗口与回滚演练见 S5 runbook §4.3/§7（未执行）。
来源：`S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md:100-105,184-212`。

## 4. 发布门与 manifest 必填字段

### 4.1 manifest 字段（schema）

- **必填**：`schemaVersion`（const 1）、`tag`（非 `latest`）、`sourceCommit`（40/64 hex）、
  `builtAt`（带时区 ISO-8601）、`contractVersion`（`LubanFeatureRpcInterface.interfaceVersion`，
  `MAJOR.MINOR.PATCH`）、`images[]`（`{name,digest}`，名称唯一、registry digest）。
  来源：`docs/architecture/release-manifest.schema.json:8-15,42-46,47-75`。
- **可选**：`nativeProvenance{path,sha256}`（发布策略 `--require-native-provenance` 时必填）、
  `artifacts[]`、`evidence[]`（`kind` ∈ `sbom|signature|attestation|provenance`）、
  旧版 `sbomDigest`（只校验格式，**不满足** release evidence 策略）。
  来源：`release-manifest.schema.json:76-161`。
- **策略**：`--require-release-evidence` 要求 `evidence[]` 至少一个 `sbom`、一个
  `signature` 或 `attestation`、一个 `provenance`；`verify-files` 逐文件重算 SHA-256；
  工具只证明本地文件存在/字节一致，不解析 SBOM、不验签、不校验证书身份/镜像绑定。
  来源：`docs/operations/RELEASE-MANIFEST.md:152-158,247-255,258-290`。
- **工具定位**：`scripts/release-manifest.mjs` 是构建器/校验器，**不是发布门**；
  发布仍以 release-gate + verify-stack 为准（`docs/operations/RELEASE-MANIFEST.md:3-6`）。

### 4.2 契约 bundle 模式与 artifact 对拍

- `scripts/check-contract-bundle.mjs` 支持 `--mode ci|release|dev` 与可重复 `--artifact <provenance.json>`；
  **`artifact` 不是 mode**，是对拍产物 `rpc.interface/rpc.version` 的独立选项。
- `--mode release` 额外要求 bundle 源 clean 且 source commit 是 HEAD 祖先；`ci/dev` 下
  dirty 只警告。未知更高版本/结构错误 fail-closed（exit 2），漂移 exit 1。
  来源：`scripts/check-contract-bundle.mjs:1-36,73-120`；`INTERFACE-FREEZE-MATRIX.md:218-226`。
- 发布记录中的已执行对拍：`--mode release --artifact <产物 provenance>` → OK
  （`LubanFeatureRpcInterface 1.95.0`、`LubanRpcInterface 1.1.0`、IPC 1.1.0、
  source `b3f81787…` clean）（`docs/RELEASE-backend-20261214-r1a.md:60-64`）。
  这是 1.95 候选的实测事实，不外推到未来版本。

### 4.3 发布门连接

| 门 | 语义 | 出处 |
|---|---|---|
| `contract.shipped`（release hygiene） | `dist-backend` 产物内 `LubanFeatureRpcInterface.interfaceVersion` 必须与公开源一致 | `docs/operations/RELEASE-MANIFEST.md:19,30-33` |
| hygiene 模式 | `local`/`ci` 应用 waiver；**`release` 忽略全部 waiver**，要求 release profile、manifest、native provenance、文件型 evidence | `docs/operations/RELEASE-MANIFEST.md:26-39` |
| `verify-stack` Step G | 默认 `-ContractGateMode Release`：无法核验或版本不兼容一律 FAIL；只有本地开发可显式 Dev 降级 | `RELEASE-CHECKLIST.md:291-302`；`INTERFACE-FREEZE-MATRIX.md:227-230` |
| release-gate | `-ManifestPath` + `-VerifyManifestFiles` 强制 verify/verify-files（含 `--require-native-provenance --require-release-evidence`）；缺清单即 FAIL | `docs/operations/RELEASE-MANIFEST.md:138-147,287-290` |
| 发布前置输入 | tag、sourceCommit、contractVersion、registry digest、native provenance、产物、SBOM、签名/attestation、provenance、secrets、TLS 等“缺一即不得发布” | `RELEASE-CHECKLIST.md` §0.1（`:19-36`） |

## 5. 发布前置缺口

| 缺口 | 事实 | 出处 |
|---|---|---|
| release manifest | **未生成**满足 `--require-release-evidence` 的清单（缺 sbom、缺 signature/attestation）；`release-gate.ps1` 全量门未通过 | `docs/RELEASE-backend-20261214-r1a.md:93-94` |
| SBOM | 未附 SBOM（本机无 syft/cdxgen；`npm sbom` 对物化 release 锁失败） | `docs/RELEASE-backend-20261214-r1a.md:90-91` |
| 签名 / attestation | tgz 未签名；web 镜像仅有 BuildKit 内建 provenance attestation（未用 cosign 签名、未验签） | `docs/RELEASE-backend-20261214-r1a.md:92` |
| 独立 QA | 无 Q1/独立 runner 签收；smoke 由发布执行方自测 | `docs/RELEASE-backend-20261214-r1a.md:95` |
| Legal/许可门 | Legal 未闭合；ACIS 仅 Modeler+Polyhedra；未授权能力须 fail-closed；Legal 结论必须书面 | `phase1-task-registry.json:6781`（X-005 notes）；`docs/dispatch/2026-12-14/SLOT-A0.md:43-44` |
| native provenance pin | S5 记 `MISSING / 不可信（VS-0）`；X-07 例外仍 open | `S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md:59`；`INTERFACE-FREEZE-MATRIX.md:95-120` |
| 1.92 配对产物 | 1.92 backend/web 的不可变 tag/digest/manifest **MISSING** | `S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md:63` |
| 回滚对 | 1.92 回滚对不存在；上一公开版本 1.85 `backend-20261129b` | `docs/RELEASE-backend-20261214-r1a.md:96-97` |
| S5 入口门 | G0 0/11 MET；G1–G7 均 PENDING/MISSING；回滚演练未执行 | `S5-PAIRED-RELEASE-RUNBOOK-DRAFT-2026-12-13.md:39-48,207-212` |
| 全量 e2e | 未对 1.95 产物执行全量 e2e；不得用局部 smoke 宣称全绿 | `docs/RELEASE-backend-20261214-r1a.md:100` |
| 记录对账 | 1.95 CCB 条目正文“未 push/tag/release”与矩阵/发布记录“已 push + Pre-release”的时点差异，已由同批 A0 追加 `Decision update`（仅事实登记、不改写原条目/签字） | `CONTRACT-CHANGE-BOARD.md:1296-1303`（update）、`:1237-1239`（原条目）；`INTERFACE-FREEZE-MATRIX.md:705-740` |
| 任务门 | X-008 依赖 X-001/X-002/X-003 冻结与 G3+；P-17=B 不做发布硬化 | `phase1-task-registry.json:6847-6853` |

## 6. 配对检查清单（可执行步骤；责任人=角色；全部未执行）

> 下列步骤按顺序执行；任一步 FAIL 即停止，不得跳过或“继续观察”。所有步骤本轮
> **未执行**；步骤名中的命令仅作将来执行模板，不代表已运行。

| # | 步骤（将来执行） | 责任人角色 | 通过条件 | 本轮状态 |
|---:|---|---|---|---|
| 1 | shared 构建与契约测试：`corepack pnpm@10 --filter @luban-cad/shared run build` + 单测 | C1 契约 owner | 构建/单测按当次实际结果通过 | **未执行** |
| 2 | 冻结/bundle 漂移检查：`node scripts/check-contract-freeze.mjs`、`check-modeling-freeze.mjs`、`check-rpc-validator-freeze.mjs`、`check-contract-bundle.mjs --mode ci` | A0+C1 | 全部 exit 0；不以 `--update` 掩盖 | **未执行** |
| 3 | 私有 backend 配对构建/定向/全量（仓外；不写私有路径） | SP3 backend owner | 构建 0 错误；已知失败逐项登记 | **未执行**（本轮不触碰私有仓） |
| 4 | MS 产物重建 + 脱敏 `provenance.public.json`（native pin/Delivery、`using dev build from` 横幅、握手 `interfaceVersion/opCount`） | Release Owner + SP3 | 产物契约与公开源一致；provenance 无宿主路径/私有 commit | **未执行** |
| 5 | web 重建：shared → editor → viewer → web；镜像构建不带 E2E hooks | SP6 web owner | 镜像内 bundle 版本与契约一致；viewer `dist` 随 editor 导出刷新 | **未执行** |
| 6 | 产物模式真栈启动与握手：`GET /health`、`GET /rpc/metadata` 含 `LubanFeatureRpcInterface-<ver>` | Release Owner | metadata 版本 = shared 源码 = manifest `contractVersion` | **未执行** |
| 7 | 生成 release manifest：`node scripts/release-manifest.mjs build ...`（真实 registry digest/产物字节/evidence 文件） | Release Owner | 无占位 digest；字段符合 schema | **未执行**（manifest 不存在） |
| 8 | 清单校验：`verify --require-native-provenance --require-release-evidence` + `verify-files --root .` | Release Owner | 文件字节逐项一致 | **未执行** |
| 9 | 发布卫生：`node scripts/check-release-hygiene.mjs --mode release ...`（`contract.shipped`、镜像 pin、provenance.public） | Release Owner + A0（审计） | 无未豁免 error（release 模式不读 waiver） | **未执行** |
| 10 | 发布门：`powershell -File scripts/release-gate.ps1 -ManifestPath ... -VerifyManifestFiles ...` | Release Owner | exit 0；FAIL 即停止 | **未执行** |
| 11 | 栈验收：`powershell -File scripts/verify-stack.ps1`（Step G 默认 Release） | Q1/Release Owner | Step G 契约一致；WARN 写入记录 | **未执行** |
| 12 | SBOM/签名/attestation/provenance：生成、归档、登记 `evidence[]`；签名身份/证书/镜像绑定在发布环境核对 | Release Owner + Legal/LGL（许可门） | evidence 文件齐全且语义核对完成 | **未执行** |
| 13 | 独立 QA（E2/E3）：v2 正向、V1 负向零写、旧文档只读、undo/save/reopen/冷重开 | Q1/独立 runner（非实现者） | 按计划签收；未执行写“未执行” | **未执行** |
| 14 | 回滚演练：按 S5 runbook §7.3 在隔离栈完成整对回滚并记录 digest/metadata/零写断言 | Release Owner + Q1 | 回滚对可拉取、演练通过 | **未执行**（1.92 回滚对不存在；S5 不得开工） |
| 15 | 发布记录归档与索引：`docs/RELEASE-backend-<date>.md` + `docs/README.md` 索引 + manifest 作为 Release 资产 | Release Owner + A0 | 记录含 commit/digest/证据等级 | **未执行** |

**顺序约束**：1→2→3/4 并行立项→5→6→7→8→9→10→11→12→13→14→15；禁止先 web 后 backend
（S5 runbook §4.1）；禁止 shared-only 删除或单边回滚。

## 7. 不宣称清单

- 配对发布**未就绪、未执行**；本文全部检查步骤为**未执行**。
- release manifest **未生成**；不得把“结构校验通过”写成发布就绪。
- SBOM、签名/attestation、provenance evidence **均缺失**（1.95 候选事实）。
- 1.92 回滚对**不存在**；不得以 1.92 作为回滚基线。
- `backend-20261214-r1a` 是 GitHub **Pre-release、非生产**；不是工业发布、不是生产可用。
- 不宣称 G3+ 或 X-008 前置（X-001/X-002/X-003 冻结）已满足。
- bundle clean / Pre-release smoke 不是发布证据，也不等于配对发布完成。
- Legal 未确认；本文件不是法律意见，不构成授权。

## 8. 关联任务与验收对照（X-008）

| X-008 验收点 | 本文对应 | 结论 |
|---|---|---|
| release manifest | §4（要求与字段）、§5（缺口）、§6 第 7–8 步 | **要求与缺口登记完成；清单未生成（不得宣称已生成）** |
| 配对发布计划 | §2（shared→backend→web、native→backend、Hub/WA/BFF、web 重建顺序）、§3（基线与回滚）、§6（可执行清单） | **计划完成（E0/E1）**；执行未开始 |
| 不发布 | 全文；§7 | **遵守**：本轮未执行任何发布/构建/生成动作 |
| X-008 notes（无 release；P-17=B；bundle dirty；只出计划） | §5、§7 | 已登记；P-17=B 与“不做发布硬化”按 registry 原文保留 |
| 派工卡 §3 第 2 项（1.92 回滚对不存在；回滚基线 1.85） | §3 | 已记录：1.92 回滚对**不存在**；回滚目标 1.85 `backend-20261129b` |

**任务状态**：X-008 维持 `listed-blocked`。本文是配对计划（E0/E1），不构成发布、
不生成 digest/签名/SBOM/manifest、不改变 Gate/Release/能力账本。
