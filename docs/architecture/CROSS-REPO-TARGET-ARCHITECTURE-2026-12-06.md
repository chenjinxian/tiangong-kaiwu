# 跨仓目标架构（2026-12-06）

> 状态：**Proposed 目标架构决策草案；不是 Gate、不是发布、不是实现授权。**
> 依据：6 份仓级只读审计（公开主仓、私有建模后端、Hub、内核/native、DanQing、
> 工作树/证据/发布治理）+ MAP v2.1 + 已批准 ADR/AIRR。
> 公开仓本文只写角色、边界与契约，不含私有源码、路径、密钥或 native 证据。

## 1. 核心决策

1. **按关注点唯一权威拆分，不按服务数量拆分。**
   - Hub = 平台身份/ACL、文档元数据、changeset/version/checkpoint 元数据、对象存储授权。
   - Modeling Server（MS）= 建模会话、FeatureOp/直改、BIS/params 写入、文档历史。
   - Geometry Service（GS）= 纯几何求值；不持有 briefcase/身份/写权威。
   - Solver worker = 约束求解；内核 op 默认 `solver=none`。
   - Native/kernel = 几何原语/格式；不持有产品策略、身份、feature 语义。
   - 公开 `@luban-cad/shared` = 跨仓契约；**不承载生产运行时引擎**。
2. **公开/私有无环依赖**：公开前端只消费 Hub 官方 API、MS 产物与 shared/editor；
   私有后端只消费公开 shared/editor/native 产物；内核仓不被前端/后端直接链接。
3. **一个契约包 + 一个版本包**：shared 仍是唯一跨仓契约包，但新增子路径导出与
   `contract-bundle.json`；RPC/IPC/modeling/schema/native/kernel 版本进入同一个
   release manifest。
4. **生产内核 = ACIS 受控基线；TrueForm = 契约优先的第二后端**；ACIS 兼容
   reimplementation（research 仓）**隔离，不进产品 DAG**。
5. **DanQing 保持独立**：交互渲染唯一底座仍是 iTwin WebGL；DanQing 只做
   离线/参考/QA 候选，任何接入需 ADR + 许可/数据清理。
6. **仓库治理与代码架构同级**：每仓一个 canonical checkout；feature worktree
   有生命周期；三仓 release 用同一 commit-set + manifest；证据分层留存。
7. **HITL/许可/安全 fail-closed 不变**：slvs GPL、ACIS InterOp/STEP/healing、
   OCCT、on-prem 分发仍是独立 Legal 门禁。

## 2. 目标仓拓扑与依赖 DAG

```text
[Reference inputs] BisSchemas / official iTwin clients / api-specs
       |                         |
       v                         v
[Hub 私有仓] imodelhub-services  <--- 官方 REST clients --- [公开 web]
   |  Postgres/Redis/storage/ACL/changesets/checkpoints
   |  /internal/v1 service APIs
   v
[Modeling 私有仓] luban-backend
   services: modeling-server | geometry-service | solver-worker |
             checkpoint-worker | webhook-agent
   packages: backend-kit | hub-client | native-runtime | geometry-contract | test-harness
       |                         |
       v                         v
[Public 仓] tiangong-kaiwu     [Kernel/native]
   apps/web                      imodel-native (SolidKernel.h/PSBRep/BRepCore)
   packages/shared (contracts)        |             |
   packages/editor/viewer       ACIS SDK (production)  trueform (future second backend)
   package/modeling-reference   (Modeler+Polyhedra)       |
   services/bff                  acis-solid-kernel = research quarantine, no edge
   itwinjs-core (vendored)

[Render] iTwin WebGL (product); DanQing = independent offline/reference, no product link
```

**禁止边**：web/backend → TrueForm/ACIS 直接调用；TrueForm → iTwin/BIS/host 类型；
research ACIS 仓 → 任何产品/发布/TrueForm 输入；NODS → release Delivery；
slvs/绳墨 → MS 进程或几何内核；任何第二套几何 API/持久化格式/编辑通道。

## 3. 权威矩阵（单一事实源）

| 领域 | 唯一权威 | 允许的投影/缓存 | 禁止 |
|---|---|---|---|
| 租户/用户/ACL | Hub PDP | MS/worker PEP 决策缓存、UI 投影 | 各服务自造 ACL 写模型 |
| 文档/版本/changeset 元数据 | Hub | 冷开缓存、只读快照 | MS 另存版本链 |
| 建模会话/写租约 | MS（单写权威） | 只读副本 | GS/worker 直接写文档 |
| Feature/params 设计事实 | BIS `params`（经 FeatureOp） | 派生几何/tile/缓存 | 第二套 params/native geometry 双写 |
| 几何求值 | GS（kernel adapter） | artifact/CAS/tile | MS 进程内长期执行内核 |
| 内核原语/格式 | imodel-native + kernel | SAB/派生 artifact | 前端/后端直接 kernel API |
| 契约 | shared 契约包 | 生成的 schema/validator/form metadata | 手写平行 DTO |
| 证据/发布 | release manifest + 分层证据仓 | 只读镜像 | 本地未索引证据作为唯一副本 |

## 4. 契约、版本与发布列车

### 4.1 一个契约包，多个子路径

`@luban-cad/shared` 保留唯一契约身份，但：

- 增加 `exports` 子路径：`./rpc`、`./ipc`、`./identity`、`./params`、`./query`、
  `./feature`、`./sketch`、`./gs`、`./interop`、`./mate`、`./config`、
  `./metadata`、`./security`、`./pdm`。
- `sideEffects:false`；根 barrel 只保留稳定契约；运行引擎（NamingService、
  QueryEngine、FeatureExecutor、PDM、Collaboration 等）移出到
  `packages/modeling-reference`（仅测试/对拍/参考，不进生产依赖）。
- 生成 `contract-bundle.json`：shared semver + Feature RPC + IPC + modeling hash
  + schema hashes + capability manifest。后端产物/镜像标签/MS metadata 都记录它。

### 4.2 版本列车

```text
contract bundle C
  -> private backend builds against C -> MS artifact records C
  -> editor/viewer/web build against C -> image labels record C + source commit
  -> compose release tag T = all images + MS artifact same T
  -> release manifest: T, public/backend/hub commits, C, digests,
     native/kernel provenance, SBOM, signature/attestation
  -> verify-stack: web label == MS metadata == artifact manifest
```

无法声明 C 的组件不得发布。RPC/IPC/modeling/schema/native 任一变更必须走
配对 PR + 版本 bump + 冻结清单更新；禁止单独 `--update` 掩盖未配对变更。

### 4.3 官方契约 oracle

Hub REST 以官方 clients + `docs/api-specs/*.json` + 运行时 Swagger 为唯一 oracle；
公开 web 与 Hub 测试使用的 client 版本必须对齐，Hub 增加 OpenAPI snapshot/diff。
shared 中的平行 REST DTO 标记 deprecated，逐步由官方 client 类型适配替代。

## 5. 每仓目标布局与边界

### 5.1 公开仓 `tiangong-kaiwu`

```text
apps/web                    # 产品壳：路由/auth/documents/Part Studio 组合
packages/shared             # 仅契约：rpc/ipc/identity/params/query/feature/...
packages/modeling-reference # 纯参考引擎（harness/对拍；不进生产）
packages/editor/*           # 第一方编辑基座；公共 CI 必须 build/test backend
packages/viewer             # iTwin host；React hooks 拆子路径
services/bff                # 薄同源 BFF；无契约所有权
itwinjs-core                # vendored upstream；无 editor/
scripts/                    # build/freeze/harness/release gates
```

- `shared` 子路径 + 契约 bundle；根 barrel 不导出运行引擎。
- `editor-frontend` 移除对 shared 的运行时常量依赖；`editor-backend` 进入公共 CI
  build/test（否则迁私有，二选一，不得孤儿）。
- viewer 拆 `host` 与 `react`；web 的大对话框/页面按 feature family/schema 拆分，
  后续可提取 `@luban-cad/part-studio`。
- Web 镜像不得复制宿主 `lib/` 而不记录来源；改为容器内 hermetic build 或记录
  commit/hash 并强制校验。
- CI 增加 modeling freeze、registry validator、harness、契约 bundle、editor-backend、
  OpenAPI drift；真栈 e2e 夜间/发布门。

### 5.2 私有建模仓 `luban-backend`

目标为 **pnpm workspace 单仓多包**（替代三个独立 lockfile）：

```text
pnpm-workspace.yaml
packages/backend-kit        # config/env profiles/logger/redaction/http/retry/job metrics
packages/hub-client         # service account/service token/OBO/routes/version resolver
packages/native-runtime     # IModelHost/native Delivery/provenance/license gates
packages/geometry-contract  # EvalRequest/ArtifactManifest/revision token/OpRegistry
packages/test-harness       # fake Hub/fixtures/real-stack helpers
services/modeling-server    # 边缘/会话/BIS 写回/history/query/transport；无 kernel 调用
services/geometry-service   # fork pool；纯 GeometryContext；kernel adapters；无 briefcase
services/solver-worker      # Slvs/绳墨；solver-neutral；独立进程
services/checkpoint-worker  # 队列/claim/heartbeat 父进程 + native 子进程
services/webhook-agent      # 验签/持久化/转发；baseline 入 job plane
```

- 抽取 `geometry-service`（分阶段：MS 模块→fork pool→CAS/token）与 `solver-worker`；
  `checkpoint-worker` native 工作移子进程；WA 先持久化事件再 ACK，baseline 出进程。
- `FeatureService`（9k 行）按 Definition/Modeling/History/Document 拆；统一
  DocumentSessionService 替代双 briefcase 路径。
- 生产 profile 强制 ACL/service-token/OBO；移除/管理员化 `terminate`，session 守卫
  `exportIModel`，retry/progress 绑定 iModel ACL。
- 发布门强制 GPL/ACIS stop-ship、SBOM、签名、provenance；pin 公开仓 commit；
  全服务 CI/夜间 native+真栈；三服务共享包去重。

### 5.3 私有 Hub 仓 `imodelhub-services`

保持 **模块化单体 + 独立 worker**，不拆微服务：

```text
src/platform   # config/persistence/storage/messaging/identity/policy/observability
src/modules     # users/projects/access/documents/history/webhooks/repositories
src/internal    # /internal/v1 service APIs
main-api.ts     # HTTP only
main-worker.ts  # BullMQ consumers + distributed schedulers
```

- `AuthorizationService` 变纯策略评估 over `AuthzReadPort`；ACL 投影/读模型由 access
  模块拥有；所有列表路径走 deny-aware 解析；删除死 permissive resolver；修正
  iModel userpermissions 枚举策略。
- iTwin 软删必须撤销/隔离 iModel 访问；授权与列表检查 active 状态。
- 通用 lease/outbox kernel 替代三套 checkpoint/duplicate/restore job 控制面；
  webhook emit 先事务 outbox，delivery CAS claim，redirect SSRF 关闭，DLQ。
- API/worker 进程分离；Redis throttler；批量 ACL；减少每请求三次身份查询；
  cache tag 清理；审计两表 DB append-only；审计/任务保留分区。
- 迁移：新迁移用 13 位 epoch-ms 类名；空库强制 bootstrap；消除重复 timestamp；
  CI 计数派生；OpenAPI snapshot + SDK e2e 必过。

### 5.4 内核/native

**imodel-native（生产）**：

- `SolidKernel.h` 111 exports + PSBRep op 0–37 冻结；ACIS 仅 Modeler+Polyhedra；
- **Thicken/healing/InterOp/STEP 在 native/PSBRep/editor 层 fail-closed**，不能只靠 UI；
- ACIS SDK 版本/包 ID/哈希/EULA 写入 configure 检查 + private provenance + SBOM；
- NODS 仅 dev，release/packaging 硬拒绝；Delivery 打戳，backend 发布拒绝 NODS；
- `BRepData` 增加 `format/kernel/writer/minReader` 标签；M1 前必须完成；
- native ctest/interface-freeze 进 CI；kernel 执行迁 GS 进程池。

**trueform（长期第二后端）**：

- 保持 clean-room；`include/trueform` 为核心 API；无 host/BIS/ACIS/研究仓依赖；
- 增加 LICENSE/SBOM 策略，tracked 的 sanitized strategy；adapter/conformance 骨架
  非产品；按 TF0–TF7 阶梯：SAB 裁定、双后端差分、family-by-family 切换、回滚。

**acis-solid-kernel（隔离）**：

- 研究/隔离资产，**无产品依赖边、无发布、无 TrueForm 输入**；
- 受限制许可证、反编译来源、tracked Spatial 二进制必须 Legal 清理/历史补救；
- 删除 19 个 stale agent 分支（3 个未合并先 bundle），迁离产品命名与分发路径。

### 5.5 DanQing（独立）

- 保持独立仓、零网络、Qt-free engine core；**不接入交互视口**；
- 正式化 “DanQing Render Package v1”（schemaVersion/formatVersion/trees/tiles/
  sha256/license/provenance），补 `ITileTreePropsProvider` 与 IModelConnection
  backend hooks；不新增 C++ ABI/RPC，除非 ADR；
- 清理 demo 数据许可（iModel tile/user models）、Qt/FreeCAD/CC-BY 分发 notices、
  公共仓绝对路径；加 CI/ASan/UBSan/fuzz；修 TD-38/TD-28 等风险；
- TrueForm/ACIS 不直接耦合；如需 BRep 显示，由 producer 先 tessellate 成
  glTF/3D Tiles/imdl。

## 6. 构建、CI 与测试矩阵

| 层 | 必过 |
|---|---|
| public | Rush core-frontend；shared/editor-common/editor-backend/editor-frontend/viewer/web build；shared/editor/viewer/web unit；freeze（RPC/IPC/modeling）；registry/harness；OpenAPI drift；web image hermetic check |
| backend | 全三/五服务 tsc+vitest；MS 全量（夜间/发布必需）；WA/CPW CI；native ctest；真栈 e2e；license/SBOM/signature gate；contract bundle equality |
| Hub | unit+build+lint；fresh migration bootstrap（计数派生）；relational DB ledger；SDK-compat e2e 每 PR/merge queue；OpenAPI snapshot；安全负例；多实例 worker/lease 测试 |
| kernel/native | interface-freeze；Windows ctest（BRepCore/PSBRep）；ACIS DS parity controlled runner；NODS guard；provenance/SBOM |
| DanQing | headless unit + 小数据 pixel/GPU runner；ASan/UBSan/fuzz；license/data audit；package schema conformance |
| cross-repo | 三仓同一 commit-set；contract bundle equality；verify-stack；release manifest/SBOM/signature；证据 INDEX |

## 7. 工作树、分支、证据与发布治理

- **canonical checkout**：每仓一个 `<workspace>/<repo>`，主分支 `main`；gate 期间用
  独立 integration worktree，不在主 checkout 上长期开发。
- **feature worktree**：`<repo>/.worktrees/<topic>` 或 `<workspace>/worktrees/<repo>/<topic>`；
  登记 owner/gate/branch/创建/过期/集成目标；合并后归档删除；禁止 workspace 根
  平铺和 %TEMP% 长期 worktree。
- **分支**：`main` 受保护；`feat/<program>-<topic>-<date>`；`integration/<gate-id>`
  三仓同模式；gate 通过后 `--no-ff` 合并、三仓同 tag/commit-set，再归档 feature。
- **证据分层**：public 脱敏摘要；private repo canary/完整 provenance；controlled
  store（INDEX+sha256）不可变快照；artifact 只在 GHCR/GitHub Releases + 本地缓存。
- **release manifest**：三仓 source commit、contract bundle、image/artifact digest、
  native/kernel provenance、toolchain、evidence、SBOM/签名/attestation；缺一不发。
- **当前清理（仅方案，未执行）**：先备份未提交 AG1 工作树；导出 9 个 stash 与 3 个
  未合并 ACIS 分支；prune 4 个可清理 worktree；归档 20+ 已合并 P1 分支；推送
  parity 47 commits 与 ACIS 2 commits；为 acis bare 增加异地备份；清理 dist 旧包
  前先校验 digest/owner 批准。

**2026-12-06 核验快照（只读）**：

- worktree：public 8 / backend 8 / Hub 8 / acis 1（共 25）；均位于 workspace 根
  平铺目录，待迁入登记制 `.worktrees/`。
- 三仓全部 G1 分支已并入各自主干：backend/public 分支 ahead 0（仅落后 main）；
  Hub 八个分支经 `merge-base --is-ancestor` 确认已并入 `main`（squash 导致
  ahead 13 的计数假象）。**不存在未合并 G1 工作**。
- 证据：controlled store 2.5M（含本次 AG1 备份）；backend canary 32M；
  `dist-backend` 1.4G 为可丢弃本地产物缓存，不作为证据。ACIS 3 个未合并分支
  仍待 bundle（仅导出，不删除）。

## 8. 迁移路线

### Phase 0（天级，低风险）
1. 备份/提交当前 180 未跟踪 + 9 modified AG1 文件，建立分支/补丁与哈希。
2. 写三仓 commit-set 与 G1 integration 政策；冻结新 worktree。
3. 修复 Hub 最高危 ACL/软删/CI 计数；backend 安全/发布 quick wins；native
   Thicken fail-closed；ACIS 隔离/分支清理方案。
4. 公开仓 CI 接入 modeling freeze/registry/harness。

### Phase 1（2–4 周）
1. shared 子路径/contract-bundle；运行引擎迁 modeling-reference；web 图片 hermetic。
2. backend workspace + backend-kit/hub-client/native-runtime + 全服务 CI。
3. Hub API/worker 拆分骨架、通用 lease/outbox、ACL 读模型、SDK e2e 必过。
4. native ACIS pin/NODS guard/BRep tags；TrueForm 治理文件；DanQing 数据/许可清理。

### Phase 2（1–3 月）
1. backend 抽 geometry-service/solver-worker/checkpoint child/WA job worker。
2. Hub 完整 outbox/lease/ACL projection/迁移/保留策略/OpenAPI。
3. public editor-backend CI、viewer React 子路径、web feature 拆分。
4. 三仓 release manifest/SBOM/签名/attestation + verify-stack 契约相等。

### Phase 3（3–6+ 月）
1. TrueForm TF1–TF7：差分/conformance/切换/回滚；ACIS 仍为基线。
2. HA/multi-user/durable lease/多实例；规模/性能/DR。
3. DanQing 离线 render package/服务候选；任何产品接入另立 ADR。
4. G1/Stage 1/工业化 Gate 按既有程序推进，不以本架构替代。

## 9. 最高风险

1. 未提交 AG1 工作树丢失。
2. 三仓 integration 漂移（public/backend stage0b vs hub main）。
3. 发布 provenance 不足（无 manifest/SBOM/签名；backend artifact 缺 backend commit）。
4. ACIS 研究仓法律污染 + blocked-license 能力可达。
5. 内核在 MS 进程内、checkpoint/WA native 阻塞事件循环。
6. Hub ACL 软删/deny 绕过与共享 API key 身份。
7. shared 运行引擎化、两套 feature/sketch 契约无映射。
8. 工作树/分支/证据/产物 sprawl。
9. DanQing 数据/Qt/FreeCAD 分发许可。
10. TrueForm M0 与 SAB/格式标签未就绪。

## 10. 不宣称

本文不关闭 G0/G1/Stage 1，不授权产品发布，不替代 AIRR/ADR/Legal/Security 独立意见；
不宣称任何仓已完成上述改造。私有仓具体方案写入各仓私有架构文档，不在公开仓展开。
