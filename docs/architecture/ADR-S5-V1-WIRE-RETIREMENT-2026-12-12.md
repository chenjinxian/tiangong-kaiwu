# ADR-S5 V1 wire 退役（2026-12-12）

> **状态：Proposed ADR + 执行检查单；不是批准、不是实现授权、不是 wire/schema 冻结、不是 release、
> 不是 E2/E3 证据、不是能力 `supported/full`。当前结论：BLOCKED —— 私有 `luban-backend` 配对产物
> 与发布前置未满足；不得开工。** 文档日期 2026-12-12；分支 `docs/m01-s4-s5-program`。
>
> 依据：`ADR-FT-08-SINGLE-TRACK-V2-ONLY-2026-12-12.md` D-FT08-02/06/07 与 §5 S5；`AIRR-FT08-S3-V2-ONLY-PRODUCT-ROUTE-2026-12-12.md` §1/§8/§10；
> `CONTRACT-CHANGE-BOARD.md` `CCB-20261212-002`；`EXCEPTIONS.md` X-40/X-41；`OWNER-APPROVAL-2026-12-12.md` §10；
> `INTERFACE-FREEZE-MATRIX.md` §2.4/§4.2；`docs/evidence/VS-0-BASELINE-BLOCKED-2026-12-12.md`。

## 1. 范围

S5 是 single-track v2-only 路线的**唯一 paired-backend breaking 切片**：删除 V1 wire 面并完成配对发布。

| S5 包含 | S5 不包含 |
|---|---|
| 删除 `LubanRpcInterface`（15 方法）及注册/导出/冻结项 | 删除 legacy 文档**读**适配器（X-41 明令 S5 不删读路径） |
| 删除 4 个 V1 草图写 FeatureOp kind 及 backend handler | 迁移/回填/重写旧 v1 文档（P-18 A 保持） |
| 删除经审计可删的 deprecated 字段/DTO 别名 | 删除 22 个 feature type、v2 方法、`getSketch`/`listSketches`/`getFeatureTree` |
| Feature RPC breaking major/window、freeze/bundle/release 更新 | 新增 v2 能力、S4 工具补齐、schema/native/solver 变更 |
| E2/E3 真栈证据与 release（release owner 执行） | 直接修改私有后端源码（V1 handler 删除由私有仓配对执行，公共仓只登记接口/顺序）；修改 Hub、itwinjs-core |

**前提：S3 已把产品路径切到 v2-only，S4 的 v2 缺口与 backend gates 已产品化；S5 不是“删完旧代码就能发布”的许可。**

## 2. V1 wire 退役清单

### 2.1 Feature RPC：V1 草图写 FeatureOp（`luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`）

`FeatureOp` union L1642–1702；`interfaceVersion` 1.92.0 L2990。

| V1 op kind | 行 | 当前 web 调用方 | backend/其他要求 | 旧数据影响 |
|---|---|---|---|---|
| `insertSketch` | L1685–1690（2026-12-13 核查仍在；未删除） | **无产品 wire 调用**：`apps/web/src` 非测试源码四 op 引号字面量为 0；新建只走 `createSketchV2` | 私有 backend validator/handler 分支删除；strict parser 不再接受 | 旧文档存 `Sketch.params`，不是 op；无迁移 |
| `updateSketch` | L1691–1697（2026-12-13 核查仍在；未删除） | **无产品 wire 调用**：树粘贴通道已退役为零读面/零 RPC/零 applyOp（`PartStudioSidebar.tsx:391-400`）；S3 R4 后无 v1 写入口 | 同上；v2 写走 `applySketchEdit` | 同上 |
| `updateSketchConstraint` | L1677 | **无产品 wire 调用**：`useSketchSystem.applyUpdate`（`:880-900`）与 `applyConstraintValue`（`:902-916`）均为 fail-closed stub（零发送/零 RPC/零 applyOp）；v2 尺寸编辑走 `applySketchEdit.updateConstraintDimension` | 同上 | 旧约束在 `Sketch.params`；无迁移 |
| `deleteSketch` | L1699 | **无产品 wire 调用**：legacy 草图行删除为稳定诊断+零写（`PartStudioSidebar.tsx:518-527`）；`SketchDialog.tsx:288-345/524-546` 的取消/清平面只经 `deleteSketchV2`，本对话框无 v1 写入口 | 同上；v2 删除唯一入口=`deleteSketchV2` | 旧文档只读，不删除 |

- 保留 8 个 FeatureOp：`insertFeature`/`updateParams`/`deleteFeature`/`setFeatureSuppressed`/`reorderFeature`/
  `updateVariables`/`undo`/`redo`；`applyFeatureOp`/`applyFeatureOps`/`previewFeatureOp` **方法保留**，只收缩 union。
- `v1-freeze.json` `v1FeatureOpKinds` 12 → 8；`v1FeatureTypes`（22）是“防新增 V1 能力”的冻结清单，**不是删除清单**，
  S5 **不删任何 feature type**；`v1RpcMethods` 保留 legacy 读方法（§2.4），不得整表清空。
- 私有 backend 若持久 CommandJournal/OpLog 含 V1 op 语义，须保留**内部**旧解码直到退役 ADR（公共仓不可验证）。
- **shared 导出消费**：四 op 也出现在 `opDsl.ts`（`OP_KINDS` L71-75、serialize L137-160、parse L451-489），
  经 `shared/src/index.ts:591` 导出；删除必须同步 opDsl/DSL 测试与 `shared/src/index.test.ts`。
- **e2e 消费（2026-12-13 只读核查，pilot 前基线；当前树见 §2.1 校正段）**：111 个 `.spec.ts`
  使用 `kind:'insertSketch'`（197 处调用：
  根 e2e 100 个/177 处，`e2e/examples` 11 个/20 处）；`kind:'updateSketch'` 恰 4 处：
  `cplane-point.spec.ts:64`、`examples/intro-to-cad.spec.ts:210`、`sketch-face-plane.spec.ts:184`、
  `sketch-use.spec.ts:175`；10 个 spec 引用 `updateSketchConstraint`，其中 6 个 spec、18 处为
  `kind:'updateSketchConstraint'` 写调用（如 `sketch-slot.spec.ts:239,487`）。S5 前必须迁移或退役
  这些 seed/断言，不能当脚注；测试-only 盘点/设计见 `docs/evidence/S5-E2E-V1-SEED-INVENTORY-2026-12-13.md`，
  前置账本见 `docs/evidence/S5-PREREQ-LEDGER-2026-12-13.md`。

> **2026-12-13 校正（只读核查，未改 wire、未执行）**：S3 R4 后产品 web 已无 V1 草图写入口；
> `apps/web/src`（非测试）四 op 引号字面量为 0，`packages/viewer`、`packages/editor`（非 `lib/dist`）
> 同为 0。写路径 fail-closed：`useSketchSystem.ts:880-900`（`applyUpdate`）与 `:902-916`
> （`applyConstraintValue`）零发送/零 RPC；`PartStudioSidebar.tsx:391-400`（粘贴）、`:518-527`
> （legacy 删除）稳定诊断+零写；`SketchDialog.tsx:288-345/524-546` 只经 `deleteSketchV2`。
> 上表旧“残留/Paste 通道/死分支”表述已被本节取代。V1 wire 仍在（FeatureOp union
> `L1677/1686/1692/1699`；`interfaceVersion` `L2990 = 1.92.0`），本 ADR 状态不变：
> **Proposed / BLOCKED**。计数核查命令与逐 spec 处置见
> `docs/evidence/S5-E2E-V1-SEED-INVENTORY-2026-12-13.md`。
>
> **Pilot progress（2026-12-13，test-only；不改变本 ADR 状态）**：`sketch-face-plane.spec.ts`
> 已用 `e2e/sketch-v2-seed-helpers.ts` 迁到 v2 seed，单次 e2e **2 passed/1.1m**，transport
> 证明该 spec 的 `insertSketch/updateSketch/updateSketchConstraint` 均为 0；pilot 后
> （Batch1 前）当时为 **110 spec/196 处 insertSketch、3 处 updateSketch**；
> `updateSketchConstraint` 仍 6 spec/18 处（当时共 12 个 spec 引用：6 个 kind 写 + 6 个
> 仅注释/名单；盘点基线为 10 个引用/4 个仅注释，且该 10 是 S4b spec `9455ebaed9` 之前；
> `sketch-v2-s4b-planners` 由 S4b commit 新增引用，`sketch-face-plane` 由 pilot 新增引用），
> 其余站点未迁移、V1 wire 未删除。环境为既有 release stack proxies + candidate MS
> （非隔离栈/fresh DB），单次运行且无独立 QA。证据：
> `docs/evidence/S5-SEED-PILOT-E2E-2026-12-13.md`。S5 仍 **Proposed / BLOCKED**。
>
> **Batch1 progress（2026-12-13，test-only；不改变本 ADR 状态）**：`draft-ui`、
> `move-face-ui`、`mirror-face-ui`、`part-rename`（2 tests）、`chamfer-expression`
> 已迁到 v2 seed/full-pin `RegionRefV2`，在 1.94 candidate artifact 真栈
> **7 passed/6.0m**；`variables-ui` 因 legacy 尺寸 UI/v2 表达式传播未交付而 BLOCKED/
> 未修改。当前树为 **105 spec/190 处 insertSketch、3 处 updateSketch**；
> `updateSketchConstraint` 仍 6 spec/18 处 kind 写，当前树 19 个 spec 引用
> （6 kind 写 + 13 仅注释/名单/spy）。其余 105 spec、R/L 批次与 V1 wire 删除均未动；
> 环境为 1.94 local candidate artifact + release 栈代理（非隔离/fresh DB），单次运行、
> 无独立 QA。证据：`docs/evidence/S5-BATCH1-E2E-2026-12-13.md`。S5 仍
> **Proposed / BLOCKED**。

### 2.2 Deprecated 字段与 legacy selector（同文件）

| 字段 | 行 | 说明 | 删除条件 |
|---|---|---|---|
| `ExtrudeParams.regionIndex` | L669–672 | `@deprecated`，被 `regions`/`regionRefs` 取代 | 旧文档 params 仍可能存该键；web 旧行展示仍读 `regions`；须先冻结 legacy **只读** params 形状 |
| `BooleanParams.regionIndex` | L831–833 | 同上 | 同上 |
| `TwistExtrudeParams.regionIndex` | L1042–1043 | `@deprecated`，被 `regions` 取代（无 `regionRefs`；**不是 LoftParams**，Loft 无该字段） | 同上 |
| `RevolveParams.regionIndex` | L1554–1557 | 同上 | 同上 |
| `profileSketchId`/`pathSketchId` | L939/L941（`SweepParamsBySketch`）、L972/L974（`SweepParamsByPath`） | legacy sweep 选型；v2=`profileRegionRefs`/`pathRefV2` | 旧文档存 legacy sweep params；只读显示须保留解析形状 |
| `bodyKey` | L734（`BodyRef`）、L755（`MassPropertiesDto`）、L761（`BodyInfo`）、L1452（`FilletEdgeRef`） | legacy body 定位/读面；v2 身份=`bodyId`/`partId`/`refVersion:2` | **读面未迁移**（`getBodies`/质量属性）；删除须先完成 web 读迁移，否则 defer |

**Legacy selector 组（非 `@deprecated`）：** `regions`（Extrude L676–685、Boolean L819–833、Revolve L1558–1561）、
`pointIds`/`vertexRefs`（Hole L505/L507）、`axis`（Revolve L1571）、`endFaceRef`/`endVertexRef`（Extrude L622/L631）、
`sketchIds`（Loft L862）、`faceRef`（Mirror L1080、FaceExtrude L1410）、`faceRefs`/`neutralFace`（Draft L1328–1340、
Shell/MoveFace L1527）、`TwistExtrudeParams.regions`（L1041，与 deprecated regionIndex 互斥；**无 v2 successor，是当前唯一多面域选择，不列入删除候选，等待替换设计**）。只在“写接受面退役 + 旧只读形状保留”双条件下分批处理，不得一次全删。

**DTO 别名（源码级，无 wire 形状变化）：** `SketchRelationKindV2 = SketchRelationKind`、
`SketchMirrorRelationParametersV2 = SketchMirrorParametersV1`、`SketchLinearPattern/CircularPattern/SlotRelationParametersV2`
（L2217–2222）。删除/改名是 shared 源码 break，不是 wire 删除，应与 V1 关系 DTO 退役同批决定。

### 2.3 `LubanRpcInterface`（`luban-cad/packages/shared/src/rpc/LubanRpcInterface.ts`，1.1.0，L27–179）

| 组 | 方法（行） | 本仓消费 |
|---|---|---|
| Briefcase | `acquireBriefcase`(50)、`releaseBriefcase`(57)、`pullChangesets`(64)、`pushChanges`(71–76)、`compareChangesets`(82) | 无 `getClient()` 产品调用 |
| Saved views/camera | `readExternalSavedViews`(98)、`writeExternalSavedViews`(105)、`readExternalCameraPaths`(112)、`writeExternalCameraPaths`(119) | 同上 |
| File/config | `exportIModel`(131)、`getConfiguration`(142)、`terminate`(149) | 同上 |
| Conflicts | `detectConflicts`(161)、`resolveConflicts`(169)、`hasLocalChanges`(176) | 同上 |

- 唯一注册点：`luban-cad/packages/viewer/src/host/web-initializer.ts:105`；导出 `packages/shared/src/index.ts:204`；
  测试 `LubanRpcInterface.test.ts`、`shared/src/index.test.ts` 与 viewer initializer/`register-edit-tools.test.ts`。backend handler 在私有仓；冻结项
  `contract-freeze.json`（1.1.0，sourceHash `sha256:f0992a0c79ed…`）与 `contract-bundle.json` `rpc.legacy`。
- 删除是 breaking；**被删除的接口没有版本握手可依赖**，必须 paired release + 外部消费者清单；无法枚举外部消费者时
  不得删除。`LubanIpcInterface` 1.1.0 **不在** S5 范围。

### 2.4 明确保留（S5 不得删除）

- Legacy 读适配器（X-41）：`getSketch`(L3101)、`listSketches`(L3103)、`getFeatureTree`(L3023) legacy 形状、
  `SketchDto`/`SketchRegionDto`(L1976/L1960)、legacy `regions` 读面、`getSketch` 的 `paramsVersion` 兼容字段。
- 全部 v2 方法、22 个 feature type、`updateVariables`、写租约、`resolveEdgeRef`/`resolveFaceRef`、
  `getBodies`/`getVariables`/`rename*`。`getFeatureFormModel`(L3098) 无 web 调用方，是**审计候选**，不是必删项。

## 3. 为什么 1.92 不能删除

1. **breaking 定义**：删除方法/字段/枚举属 breaking（CCB §5.1），需 ADR + major（或登记兼容窗口）+ 配对发布。
2. **握手盲区**：iTwin 只比较同 major 且 backend minor ≥ frontend minor（冻结矩阵 §3 第 8 项，`INTERFACE-FREEZE-MATRIX.md:113-126`；`verify-stack.ps1` Step G
   L731–801）。若在 1.93 这类 **minor** 删除，旧 1.92 web 仍通过握手，随后调用即运行期失败。**只有 major（2.0.0）
   能让旧客户端在握手期 fail-closed**；minor 只能靠登记窗口 + 应用层版本门，成本更高且仍保留 V1 wire。
3. **D-FT08-02 已裁定**：1.92 是兼容下限，V1 删除不在 1.92 内；Owner 2026-12-12 的“1.92 单一下限、不升 major”
   是针对 1.92 列车，不等于 S5 永久禁止 major。
4. **冻结门**：`v1-freeze.json`（surfaceHash `sha256:5ce38a43…`；12 ops/22 types/20 methods）、
   `contract-freeze.json`（Feature 1.92.0 `sha256:eaaadec6…`）、`contract-bundle.json`（Feature 1.92.0、legacy 1.1.0）
   都保护当前 V1 面；删除必须评审式 `--update` 且 CI 不得跑 `--update`。
5. **配对产物不存在**：VS-0 记录公开产物 1.85.0、本地候选 1.86.0、源码 1.92.0；`fetch-backend.ps1` 对版本不一致仅
   提示，`-AllowContractSkew` 在 S5 禁用；无 1.92+ 配对 backend 就没有可验证基线。

| 选项 | 形态 | 评价 |
|---|---|---|
| **A. Feature RPC 2.0.0 major（推荐）** | 一次 paired release 删除；旧 1.92 客户端握手 fail-closed | 最诚实、可验证；需 §4 全部前置；发布窗口为 planned fail-closed |
| B. 登记兼容窗口 | 保留 V1 wire 到窗口结束，运行期返回稳定 retired 码 | 握手无法保护；需 CCB 登记窗口/日期 + 应用层版本门；仍保留 V1 wire |
| C. 1.92/1.93 minor 内删除 | — | **拒绝**：握手盲区；违反 D-FT08-02；无配对证据 |
| D. 不删除 | — | **拒绝**：违反 Owner 指令；V1 写路径仍可调用 |

**Owner 2026-12-13 定向决定：采用 A（2.0.0）；B（CCB 登记窗口）不选。** 原“仅当 §4 前置无法满足且 CCB 登记窗口时才允许 B”的历史备选不再作为本轮路径。
`LubanRpcInterface` 的删除不享受 Feature RPC major 的握手保护，须单独完成外部消费者清单与配对发布。

## 4. Paired release 前置（全部满足前 BLOCKED）

| # | 前置 | 判定/证据 |
|---|---|---|
| 1 | 私有 `luban-backend` 按 **承载删除的 2.0.0（或登记窗口）** + 匹配 embedded shared 重建/发布；V1 handler 删除；v2 gates 开启（1.92 只是下限，1.92 产物不足以承载删除） | `dist-backend` 内 `interfaceVersion` 与公开源码**逐字相等**；provenance 记录 contractVersion |
| 2 | v2 产品 gates：AIRR-FT08-S3 §8 的 11 项显式开启；SK-C13 merge 保持 off | 隔离真栈配置与 `/rpc/metadata`；未开则 web fail-closed |
| 3 | S4 的 v2 草图/工具/尺寸/输出/消费缺口与证据完成到可发布程度 | S4 证据；能力账本按实际降级 |
| 4 | Native provenance：pin 的 imodel-native 构建、`provenance.public.json`、文件 digest；无宿主路径/私有证据 | `check-release-hygiene` `provenance.public`；X-07 残余如实登记 |
| 5 | Hub fresh-DB bootstrap 可复现（`CheckpointForeignKeys2026102922000` workaround 固定镜像/流程） | fresh Postgres 迁移成功；不依赖公开 registry 中不存在的镜像 |
| 6 | Docker 真栈可用：daemon、隔离 project/ports/volumes、artifact-mode 冒烟 | VS-0 §3 四阻塞关闭 |
| 7 | 公共 web 重建：shared → editor → viewer → web；`rebuild-web.ps1`；镜像内 2.0.0 | `verify-stack` Step G Release 模式 PASS |
| 8 | 部署顺序 backend 先、web 后；major 窗口内旧 web fail-closed；不接受混合 major | 发布 runbook；回滚 artifact 保留 |
| 9 | release manifest/hygiene：contractVersion 2.0.0、registry digest、artifact/native digest、SBOM/签名/attestation/provenance | `release-manifest.mjs verify/verify-files`、`check-release-hygiene`、`release-gate.ps1` 全绿 |
| 10 | **回滚基线存在**：已发布且 digest-pinned 的上一对 1.92 artifacts 被保留并可在窗口内重新部署 | release manifest/registry digest 可查；无配对 1.92 基线则 S5 不能开工 |
| 11 | **e2e seeds/断言迁移或退役**：V1 `insertSketch/updateSketch/updateSketchConstraint` 的测试/fixture 已迁移到 v2 或登记退役 | e2e list 与逐 spec 证据；不得以 skip 掩盖 |

## 5. 迁移/数据策略

1. **旧 v1 文档只读**（X-41）：可打开、不可编辑；无迁移、无回填（P-18 A）。S5 不得引入迁移 UI/脚本/回写。
2. **Legacy 读适配器保留**：`getSketch`/`listSketches`/legacy `SketchDto`/`regions` 读面保留至**旧文档退役/迁移 ADR**；
   S5 不得以“wire 已删”为由删除读路径。
3. **Deprecated 字段两种面**：wire 写接受面可退役；旧文档 params 仍可能存这些键，**只读解析形状必须保留**。若无法
   在不破坏旧文档打开的前提下删除共享 DTO，则该字段 **defer 到退役/迁移 ADR**，不得强删。
4. **bodyKey/legacy 读身份**：`getBodies`/`getMassProperties` 与 web 仍消费 `bodyKey`；读迁移完成前不得删除
   `BodyInfo.bodyKey`/`MassPropertiesDto.bodyKey`（写侧 `BodyRef` 可另行评审）。
5. **V1 op 无数据迁移**：旧文档存 params，不存 wire op；持久 journal/OpLog 旧解码由私有 backend 内部保留。
6. **S5 可删**：§2.1 四 op、§2.3 接口、经审计的写侧 deprecated 字段/DTO 别名、仅服务 V1 的测试/fixture。
   **S5 不得删**：§2.4 全部保留项、旧文档读形状、v2 方法/类型、任何 native/schema 制品。

## 6. 证据门

| 门 | 命令/方式 | 通过条件 |
|---|---|---|
| 单元/契约 | shared/web build、lint、typecheck、unit | 全绿；旧 fixture 标 legacy 或随 wire 删除；无 `skip/fixme` 掩盖 |
| 冻结清单 | `check-contract-freeze`、`check-modeling-freeze`、`check-rpc-validator-freeze`、`check-v1-freeze` | 评审式 `--update` 同 PR；CI 只跑检查；manifest 与源码一致 |
| Bundle | `check-contract-bundle.mjs --mode ci` 与 `--mode release` | clean tree 上两者 PASS；dirty 时 release 必须 FAIL |
| 真栈 E2/E3 | 隔离栈：v2 正向 + V1 负向（稳定失败/零写）+ 旧文档只读回归 | 结果、日志、截图/trace、环境、commit、bundleHash 完整；未执行写“未执行” |
| 独立 QA | 非实现者的 runner/QA 签收 | E2/E3 不得自证；失败不放宽断言、不重跑至绿 |
| Stack | `verify-stack.ps1 -ContractGateMode Release` | 契约可核验且兼容；不能核验即 FAIL |
| Release | `release-gate.ps1 -ManifestPath … -VerifyManifestFiles -ExpectedSourceCommit … -ExpectedTag …` | manifest/hygiene/verify-stack 全绿；tag/digest/commit 可追溯 |
| 回滚演练 | 恢复上一对 1.92 artifacts（§4 #10 必须存在） | 握手按预期 fail-closed/恢复；无数据改写 |

## 7. 回滚

1. **破坏性 wire 删除没有单侧回滚**：必须整对回退到上一 paired artifacts（1.92 web + 1.92 backend，或登记窗口的上一对），
   不得只回退 web 或只回退 shared。
2. **major 语义**：2.0 与 1.92 混合部署在握手期 fail-closed；发布/回滚都需维护窗口，禁止宣称“灰度兼容”。
3. **数据/版本**：S5 不做迁移/回填，旧 v1 文档不变；v2 文档由 v2 读方法可读。回滚目标必须是 S3 的 1.92 配对，
   **不是** 1.85/1.86 旧产物（后者无当前 v2 面）。
4. **回滚基线**：目标必须是已发布、digest-pinned 的上一对 1.92 artifacts；若不存在，先发布/保留该基线，再进入 S5。
5. **冻结/bundle**：回滚提交须同批恢复 `v1-freeze`/`contract-freeze`/`modeling-freeze`/`rpc-validator-freeze` 与 bundle；
   不得手改 hash、不得用 `--update` 掩盖漂移。
6. **窗口选项**：若选 B，回滚=backend 重新启用 V1 handler（窗口内仍保留）+ web 回到上一 paired build；窗口退出后仍须
   按 major 完成最终删除。

## 8. S5 检查单与停止条件（顺序不可跳）

- [ ] 0. 前置审计：确认 §4 十一项；任一未满足 → **BLOCKED**，不得合并 shared-only 删除。
- [ ] 1. 登记 CCB breaking 条目（2.0.0 或窗口）、ADR 批准/ARB、release owner、QA runner；X-40 **不覆盖本条**。
- [ ] 2. 生成最终清单：四 op、15 方法、deprecated 字段、DTO 别名、web/测试/fixture 引用；residual caller 归零或证明不可达。
- [ ] 3. 证明旧文档只读回归矩阵（open/read/tree/regions/dimensions/variables）不依赖将被删除的写 DTO。
- [ ] 4. shared 变更：删除目标面；Feature RPC bump 按 §3 选项 A（2.0.0，Owner 已决）；评审式 `--update` 冻结清单；重生成 bundle；ci/release 双模式。
- [ ] 5. 私有 backend 配对变更：删 handler/validator、拒绝旧载荷、开启 v2 gates；构建并发布产物（provenance）。
- [ ] 6. web/viewer 变更：移除 `LubanRpcInterface` 注册与 residual 调用；按 shared→editor→viewer→web 重建；固定镜像。
- [ ] 7. 隔离真栈 E2/E3（独立 runner）：v2 正向、V1 负向、旧文档只读、undo/save/reopen、冷重开。
- [ ] 8. `verify-stack` Release、release hygiene、manifest verify、release-gate；回滚演练。
- [ ] 9. 发布：backend 先、web 后；计划内 fail-closed 窗口；发布后复跑 `verify-stack`。
- [ ] 10. 关闭 CCB/更新冻结矩阵/能力账本/文档；不得宣称超出门禁的状态。

**停止条件（出现即停，不得降级通过）**：私有 backend 2.0.0 产物缺失、embedded shared 版本不一致、或使用
`-AllowContractSkew`；v2 gates 未开启或 S4 缺口导致必须回退 v1 写入口；fresh Hub DB/native provenance/Docker 真栈任一
不可复现；无独立 runner/QA 签收；冻结/bundle release 失败；工作树 dirty 却试图发布；仍有可执行 residual V1 caller；
旧文档只读回归失败；计划包含删除 legacy 读适配器或迁移/回填/重写旧文档；CCB/ARB/release owner/Legal 未签；X-40 过期
或出现独立评审者后仍按单人签署。

## 9. 风险

| 风险 | 处置 |
|---|---|
| minor 删除的握手盲区 | 只允许 major 2.0.0（Owner 2026-12-13 已决）；不得在 1.9x 内删 |
| 旧文档 params 依赖 deprecated 字段 | 保留只读形状；无法保留则 defer 到退役 ADR |
| `bodyKey` 读面未迁移 | S5 只评写侧；读侧迁移单列，未完成不删 |
| freeze/bundle 漂移被 `--update` 掩盖 | CI 只检查；`--update` 仅评审 PR；同批恢复 |
| 私有 backend 证据公共仓不可复现 | 只登记类别级产物/provenance；不写私有路径/源码 |
| 发布卫生阻塞（native、fresh DB、Docker） | §4 显式门；未满足即 BLOCKED，不造 PASS |
| major 窗口造成停机/回滚复杂 | 维护窗口 + 保留上一对 artifacts + 演练 |
| 单人签署治理 | X-40 仅覆盖 `CCB-20261212-002`；S5 需独立 CCB/例外与复核，有独立评审者后立即失效 |
| 误删 legacy 读路径 | X-41 硬约束；checklist 设 stop condition |

## 10. 治理与不宣称

- **治理**：CCB（breaking 受理与窗口登记）、ARB（冻结后变更）、Owner、Release Owner、独立 Q1/QA、native 发布的
  Legal/许可门。X-40 是 `CCB-20261212-002` 的单人项目例外，**不得**作为 S5 自批先例；S5 必须自登记，一旦存在独立
  评审者必须独立签署。接口 producer（shared）与 consumer（web/私有 backend）双端 owner 评审同批完成。
- **不宣称**：本 ADR 不批准 S5、不授权实现、不冻结 wire/schema、不发表 release、不提供 E2/E3 证据、不改变 Gate/
  能力账本、不宣称 1.92 已冻结/已发布、不宣称旧文档已迁移、不宣称 V1 已删除或 S5 已排期。
- 本文件不包含私有源码、私有路径、密钥或 native 构建证据；真栈未执行即写“未执行”。

> **一句话**：删除面已清点、理由与门禁已明确；但在私有 backend 2.0.0/窗口配对产物、v2 gates、真栈与发布前置
> 全部关闭之前，**S5 = BLOCKED；不得以任何“先删 shared 再说”的方式开工。**
