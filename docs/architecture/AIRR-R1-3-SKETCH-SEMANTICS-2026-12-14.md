# AIRR — R1-3 草图语义（RegionRef live/pinned、平面/面引用与 imprint、顶点语义 hash、求解器 DTO、preview/undo）

> **状态：Proposed / 未批准（2026-12-14 起草）。本文件不是 ADR 批准、不是接口冻结、不是 QA 证据、不是发布。**
> Owner/ARB/CCB 均未签字；本轮未改产品代码、未运行产品构建/测试/真栈、未 push/tag/release。
> 本文只写仓库相对路径与类别级私有后端事实；不含私有源码、私有路径、密钥、native 构建证据或客户数据。
>
> **独立评审（2026-12-14）**：未参与起草的独立子代理完成多轮技术复核，当前稿无 BLOCK；
> 仍为 Proposed/未批准，不替代 Owner/CCB/ARB/QA 签字。
>
> - 基线：R1-1a / `LubanFeatureRpcInterface` 1.95.0 已合入公开 `main`，并随公开预览候选
>   `backend-20261214-r1a` 发布（GitHub Pre-release；无 SBOM/签名/独立 QA、无 1.92 回滚对，
>   非生产）；**R1-2/R1-4 AIRR 与本文件同批并行起草（Proposed/未批准）；R1-2/R1-3/R1-4 均未实现**。
>   R1-3 **不触碰 `query.ts`**；R1-1a 的冻结只是该切片期约束，不是跨切片永久冻结。
> - Gate 快照（引用，不重算）：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
>   无工业 release（仅 1.95 Pre-release 候选）；能力账本 full=0；1.93–1.95 已按 X-43 签署
>   （QA/Legal excluded）；1.96+ 为未冻结工作树 train；R1 后续切片不发布。
> - 本切片按 [R0 计划](R0-ALLOWLIST-AND-R1-SLICE-PLAN-2026-12-14.md) §4 R1-3 行与
>   [ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13](ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13.md)
>   SK-01..06 起草；不能替代该 ADR 的 ARB/CCB amend，也不能替代 [FEATURE-TREE-DEEP-DIVE-AND-REFACTOR-2026-12-14](FEATURE-TREE-DEEP-DIVE-AND-REFACTOR-2026-12-14.md) 的 R1-2 前置。
> - 依赖：R1-1（identity/refs 单一化，已合入工作树）与 **R1-2（history/command/read 底座，契约未实现）**。
>   [R1-2 AIRR](AIRR-R1-2-HISTORY-COMMAND-READ-2026-12-14.md)（同批并行，Proposed/未批准）已把 `SketchEditOp`
>   幂等字段/`planDigest` 纳入 `FeatureCommand` 并明确 RegionRef/SketchSolve 不在其范围；R1-3 接入该命令契约。R1-3 中 RegionRef/平面/语义 hash/solve DTO 的**契约部分可先行**；
>   preview/commit/undo 的**产品闭环必须以 R1-2 的 `FeatureCommand`/receipt/journal/planDigest 为准**，不得在 R1-3 另造第二套命令/undo。
> - 旧文档：X-41 旧文档只读解码是唯一兼容面；本切片不迁移旧文档、不恢复旧写路径。
>   旧草图/旧引用只使用 `Legacy*` / 只读解码器命名；旧代际代码名（如 `SketchDefinitionV2`、`RegionRefV2`、
>   `v2-fields.ts`、`SolverNeutralSketchIR`）只作为现状事实引用，新文档与新类型不新增代际命名。

- 日期：2026-12-14
- Owner：待签（Owner/ARB/CCB）
- 关联需求/任务：R1-3 Sketch 语义切片；TEAM-DISPATCH-SKETCH-CONSTRAINTS-FEATURES-2026-12-14 §1 前两周交付 1–3
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、私有 backend（`link:` 配对）、`luban-cad/packages/viewer`（仅面引用映射评估）
- 是否需要 ADR：**是**。本切片 amend/supersede ADR-SK-01..06、ADR-MAP-21（designHash 与 hash 口径）、
  ADR-MAP-05/FT-07（solver 契约命名与 DOF 语义）、ADR-FT-02（RegionRef 硬 pin）、ADR-G2-07（region signature/身份分层）；
  并依赖 DR-2/DR-3/TR-3 的 R1-2 命令/undo/read 底座。需要 ARB/CCB 逐条登记，不能由本 AIRR 自动生效。

---

## 1. 目标与验收

### 1.1 目标

把草图设计、区域引用、平面/面附着、求解回执与预览统一为**一套 canonical 语义**，并消除“草图一编辑、下游全部 stale”的硬 pin 问题：

1. **RegionRef**：区域身份为 `(documentToken, workspaceId, sketchId, regionId)`；`signature` 是 ID 命中后的结构 matcher；
   `sketchRevision`/`designHash` 在**同文档 live 消费**中是创建溯源/诊断，不是硬相等门；外部/Derived/NamedVersion/跨文档使用**显式 pinned** 变体。
2. **平面/面引用 + imprint**：草图平面引用使用 canonical `PersistentRef`（`PlaneRef`/`FaceRef`），`resolvedFrame` 是派生快照；
   face-attached 草图与 imprint 结果落到既有 `externalRefs`/projected entities，不引入第二套引用模型。
3. **顶点语义**：顶点 `id`/`ownerEntityId`/`role`/`sharedOwners`/`nominal` 是语义 hash 的显式输入；显示名、创建审计、
   迁移元数据、`resolvedFrame`、solved 坐标不进入 hash；消除“重命名/审计字段导致伪 stale”，同时不放过真实几何/绑定变更。
4. **求解器中立 DTO**：`SketchSolveInput`（由 `SolverNeutralSketchIR` 收敛）、`SketchSolveResult`（DOF/冲突/残差/种子/solvedHash）、
   `SketchSolveView`（显示诊断）；状态与 DOF 解耦；稳定 reason code；所有写回执必带 solve；新增零写 `previewSketchEdit`。
5. **幂等/undo/零写**：同输入幂等；失败/预览/stale base 零写；一次草图写命令 = 一个逻辑 undo group（设计 + output + journal）。
6. **下游重算**：live RegionRef 下，草图签名不变的编辑应让下游特征**重算**而非 stale/零变更；签名缺失/歧义/pinned 不匹配必须 fail-closed。
7. **旧文档**：X-41 旧文档只读回归；不迁移、不写、不重建；旧写入口继续 fail-closed。

### 1.2 可观察验收标准

> 以下均为**验收判据**，不是已执行证据。所有测试/真栈项在实现 PR 中执行；未执行必须写“未执行”。

| # | 验收项 | 判据 |
|---|---|---|
| A1 | RegionRef live/pinned | 三套检查集：**live** = 当前 output 的 `sketchId + regionId + signature`；**hard-pinned**（新写入 `pin:"pinned"`）= 当前 output 的 `sketchRevision + designHash + signature`，head 移动不匹配 → `stale-revision`/`stale-design-hash`；**legacy-pinned**（旧 payload 缺 `pin`）= 只按 1.95 检查 revision（存在）+ signature（存在），**designHash 永不检查**（即使旧行带了）。不新增 `scope.versionRef` 匹配门；不自动 re-pin；不做历史 NamedVersion/pinned output 解析。live 缺 signature 的新写入被拒；regionId 缺失/多命中/签名不符分别返回稳定码。 |
| A2 | 平面/面引用与 imprint | `getSketchDesign` 返回的 `definition.plane.ref` 可为 canonical `PlaneRef` 或 `FaceRef`（fully-pinned scope），`resolvedFrame` 为派生快照；face-attached 创建时 imprint 结果以 `externalRefs`（`derivation:"project"`）+ projected entities 持久；冷重开保持。未启用 imprint 时无对应 externalRef/投影实体；禁用开关不再是静默 no-op。 |
| A3 | 语义 designHash | 仅改显示名/`createdByOpId`/`origin.featureInstanceId`/`inference`/迁移元数据/`nominalSource`/`resolvedFrame` 时 hash 不变；改顶点 nominal、owner/role/sharedOwners、实体**任何持久 geometry 坐标/控制点**（含 point、perimeter circle 圆心、bezier/polyline 控制点等无顶点背书坐标）、约束绑定/`minimumDistanceForm`/`acceptedAsDriven`、平面 ref 时 hash 改变；solved 坐标/输出/cache 从不进入 hash；旧 whole-definition hash 行通过只读兼容验证识别。 |
| A4 | Solve DTO | `SketchSolveInput`/`SketchSolveResult`/`SketchSolveView` 的形状、严格 parser、DOF/status 矩阵与稳定 reason code 通过契约测试；`applySketchEdit` 成功回执带 `solve`（+ outputState）；`createSketchV2` 与 edit 共用同一 solve summary 类型；over/failed 不再被强制 `dof=0`。 |
| A5 | preview/幂等/undo/零写 | `previewSketchEdit` 零写、零 journal、不分配 stable ID；失败/解析拒绝/stale base/幂等重放零写；一次 edit 批次 = 一个 `FeatureCommand` = 一个 `EditTxn` = 一个 `UndoGroup`（设计+output+journal 原子同组；失败整体零写/回滚，无 partial）；同 `idempotencyKey` + 同 payload 返回原 receipt。 |
| A6 | FZ-04 下游重算 | 复现：草图 rev1 → extrude 2000 mm³ → 修改尺寸（拓扑不变）→ live ref 解析到同一 regionId/signature → 下游重算（如 4000 mm³），状态健康；删除/分割导致 regionId 缺失、重复或 signature 变化 → 稳定 fault 码，零静默 retarget；pinned ref 不跟随新 head。 |
| A7 | X-41 旧文档只读 | X-41 旧文档经只读路径打开：legacy 横幅/DTO；`getSketchDesign` 不降级；零 applyFeatureOp/save/push/undo 帧；Hub changeset 零增；不迁移。检查入 `.bim` fixture 若仍缺，登记缺口，不宣称完整回归。 |
| A8 | 跨仓/冻结 | shared build/typecheck/unit/contract；私有 backend 配对 build/定向测试（类别级）；web build/typecheck/unit；六个 freeze/bundle check 绿；naming baseline 不新增代际命名；`interfaceVersion` 单次 bump 且 CCB 记录。 |
| A9 | 真栈 E2/E3 | 触碰 RPC/事务/草图语义，完成前必须真栈 E2/E3（至少：创建带平面/面 ref 的草图、编辑草图驱动下游重算、preview 零写、undo 一次、冷重开）。未执行写“未执行”，不得以局部 smoke 宣称全绿。 |

### 1.3 非目标（明确不做）

- 不迁移旧文档、不做离线批量迁移、不恢复旧草图写路径；X-41 旧文档只读。
- 不实现完整 region ID 生命周期（split/merge lineage、tombstone allocator，SK-02）；R1-3 只消费现有 regionId 稳定性并对缺失/歧义 fail-closed。
- 不实现自动 re-pin（B0/B1）；不实现修复 UI（C+ AIRR 仍为 Draft/Pending）。
- 不删除实体几何中的重复坐标存储（完整 vertex-centric schema 重写）——见 §4.4 的分阶段说明；
  R1-3 先完成语义 hash 与写时一致性门；`SketchSolveInput` 只改名/收敛版本常量，不改 IR 形状。
- 不做 FeatureDefinition/17 definitions/生成链（R1-4）；不做 FeatureCommand/journal/read 底座（R1-2）。
- 不实现历史 NamedVersion/Derived 的 pinned output 解析；pinned 只对当前 output 硬 pin。
- **不声称已有 Onshape/live 证据**：imprint 缺省值、mateConnector 是否允许、face frame 语义是
  建议/CCB 待裁决项，未执行 live 对比；不得把建议当已证实行为。
- 不新增第二套 Region/Plane/Face/Solver/undo/preview/read 模型；不新增 V1/V2/V3 代际命名或兼容 shim。
- 不实现 solver/native；`SolverCore` 仍按 X-006/ADR 另行推进；本切片不宣称生产 solver 可用。
- 不改变 wire 判别值/错误码字符串；除非 §10 明确批准的 additive 字段。
- 不发布、不 push、不打 tag；不触碰 1.92 回滚对（尚未建立）。

---

## 2. 现状与只读证据（2026-12-14）

### 2.1 模块与消费者

| 模块 | 行数 | 现状职责 | 生产/测试消费者 |
|---|---:|---|---|
| `luban-cad/packages/shared/src/modeling/sketch-ir.ts` | 9,220 | 14 类实体/顶点/约束、区域签名、solve result、`SketchOutput`、solver-neutral IR、RegionRef matcher、legacy 只读解码 | shared/web/backend（shared 契约） |
| `modeling/identity.ts` | 1,821 | canonical `PersistentRef`/`RegionRef`、fully-pinned scope、严格 parser | 29+ shared 文件、RPC、viewer |
| `modeling/sketch-relations.ts` | 4,202 | editRelations（mirror/pattern）、designHash 输入说明 | shared 测试/parse |
| `modeling/sketch-dimension-expression.ts` | 468 | 尺寸表达式求值（设计名义值） | 设计写路径 |
| `modeling/history-contract.ts` | 2,203 | `HistoryRow`/inputs/outputs/fault/rollback | R1-2 底座现状 |
| `modeling/history-sketch-owner-v192.ts` | 2,770 | 1.92 sketch owner/port 读面、`SketchSourceRegionRefV1` | `getHistoryTree` |
| `rpc/v2-fields.ts` | 4,834 | 草图/特征严格 parser、RegionRef pin、base pin、create/edit/output read | RPC + web 读面 |
| `rpc/LubanFeatureRpcInterface.ts` | 3,377 | RPC DTO/方法面；`interfaceVersion=1.95.0`（:3084） | shared/web/backend |

> 行数为只读 `wc -l` 结果（2026-12-14），不是测试基线。web 侧只读检索约 97 个文件命中
> `RegionRef|regionRefs|regionId|signature|designHash`（含测试/字符串；非测试约 26 个），
> 精确迁移面以 TS import/引用扫描为准
> 字样（含测试/字符串），实现 PR 必须用 **TS import 说明符扫描**区分真实 import 面与注释/属性名，不得用单行 grep 计数替代。

### 2.2 RegionRef 现状（事实）

- `RegionRef` 形状：`kind:"region" | refVersion:2 | scope | sketchId | regionId | signature? | sketchRevision? | designHash? | paramsVersion:1|2`
  （`identity.ts:990-999`）。`signature`、`sketchRevision`、`designHash` 当前均为**可选**，**没有 live/pinned 判别字段**。
- `parsePersistentRef` 的 region 分支要求 `paramsVersion` 显式为 1 或 2；`signature` 非空；`designHash` 必须
  `^sha256:[0-9a-f]{64}$`；`sketchRevision` 非负整数（`identity.ts:1261-1322`）。
- **写入硬 pin**：`parsePinnedFeatureRegionRefV2` 对每个 feature 区域引用强制 `paramsVersion:2`、`sketchRevision`、`signature`、
  `designHash` 全部存在（`v2-fields.ts:959-1004`）；`parseFeatureRegionRefsV2` 还要求同一 selection 的
  sketch/scope/revision/designHash 完全一致（`v2-fields.ts:1023-1107`）。
- **shared matcher**：`matchSketchOutputRegionRef` 精确按 `sketchId + regionId` 命中；`sketchRevision` 存在时做**硬比较**
  （`sketch-ir.ts:9160-9170`）；`signature` 存在时做一致性检查（:9187-9193）；**完全不检查 `designHash`**。
- **scope 兼容**：`assertRefScopeCompatible` 只比较 documentToken/workspaceId/workspace.kind，不比较 `versionRef`/`configContext`
  （`identity.ts:900-928`）；而 `PersistedRefScope` 的 `versionRef` 必须是 pinned（`identity.ts:669-717`），不存在 head scope。
- **私有 backend 第二 resolver**：既有只读评审记录 `resolveRegionRef` 顺序为 ID → signature → revision → paramsVersion → state，
  同样不检查 `designHash`（[FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11](FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md) FZ-04 C2，:779；:387-393）。
  即：**shared matcher 与 backend resolver 是两个可独立决定“ref 指向哪个 Region”的入口，且 designHash 无单一执行点。**
- **FZ-04 已观察**：关系/草图编辑推进设计头后，旧特征 `Status=1`，保留最后成功几何；当前恢复路径是删除重建，
  无自动 re-pin/修复 UI（FZ-04 :384-386；ADR-SK-01 :69）。
- **方向冲突（事实）**：[R0 计划](R0-ALLOWLIST-AND-R1-SLICE-PLAN-2026-12-14.md) §1 记录 Owner 2026-12-14 确认
  “RegionRef ID+signature（revision/designHash 仅溯源）”，与 ADR-SK-01 :69 同向；但
  [AF-1 DB-04](AF-1-ARCHITECTURE-BASELINE-R1-2026-12-11.md) :392-398 仍记录“Phase 1 建议 `designHash`/`sketchRevision`
  对 feature 消费做等值 pin”。本切片必须由 Owner/ARB 裁决（D-R13-1/2），不得两边都写进实现。
- web 侧按当前 output 视图构造**全 pin** ref：`regionRefFromView` 写入 scope/sketchId/regionId/signature/sketchRevision/designHash/paramsVersion
  （`apps/web/src/modules/part-studio/internal/sketch-v2-output-ui.ts:1121-1133`，builder :1145-1170）；设计头变化时清空旧选择、拒发 stale ref
  （`apps/web/src/modules/part-studio/dialogs/FeatureDialog.tsx:1772-1773`，提交构造 :4248-4259，显示 :8851-8891）。
- e2e 把硬 pin 当验收：`sketch-v2-create-extrude.spec.ts:37-51` 明确“stale/wrong pins（sketchRevision/designHash/signature/regionId/sketchId/scope）必须拒绝”；
  :1096-1108 断言 stale revision/designHash 零写拒绝。
- 既有 shared 测试覆盖 ID-first matcher、revision/signature fail-closed：`sketch-v2.test.ts:1579-1612`；
  pin 不完整/混合 selection：`v2-fields.test.ts:820-880`。

### 2.3 平面/面引用与 imprint 现状（事实）

- legacy `SketchPlaneRef` 使用 `UnpinnedPersistentRef`（`sketch-ir.ts:583-586`）；canonical 设计 plane 为
  `{ ref: PersistentRef; resolvedFrame: SketchPlaneFrame }`（`sketch-ir.ts:4118-4121`）。
- **canonical 设计 plane parser 只接受 `kind:"plane"`**：`sketch-ir.ts:4281-4286` 对 `face`/其它 kind 直接 fail-closed。
  也就是说，face-attached 草图**在当前 shared 设计中不能持久化 FaceRef**；已有 face 草图只能持久化一个合成 plane ref + frame 快照。
- `PersistentRef` 的 `FaceRef` 已存在（`identity.ts:944-948`），scope 为 fully-pinned；但 plane 入口尚未使用它。
- `createSketchV2` 请求只有 `plane: SketchPlaneFrame`（`LubanFeatureRpcInterface.ts:2917-2925`）；方法注释也写明“plane 为请求的完整有限正交右手架”
  （:3222-3228）。请求中没有持久 plane/face ref，也没有 imprint 策略。
- web 对话框存在 `disableImprint` 状态（`SketchDialog.tsx:241`），并进入 `SketchDialogResult`（:100-107、:371-379），但
  `createSketchV2` 请求只带 plane/name/idempotencyKey（:416-420）；宿主未消费该字段 → 当前是静默 no-op
  （与 ADR-SK-03 “UI `disableImprint` 无效果”一致）。
- 真栈 pilot 明确记录：face 草图通过 UI 创建后，只断言 `definition.plane.resolvedFrame`；**不声称 canonical 持久面引用身份**
  （`apps/web/e2e/sketch-face-plane.spec.ts:19-35`）。
- face 拾取读面返回 legacy `LubanTopologyId { nodeId; entityId }`（`LubanFeatureRpcInterface.ts:1388`；
  web 使用 `resolveFaceRef`，如 `OnshapeSelectTool.ts:478`、`SketchDialog.tsx:80-82` 注释）。`nodeId/entityId` 是 identity
  parser 明确禁止的持久字段（`identity.ts:562-580`），**不能作为持久 FaceRef**。
- 外部引用词表为 `project | intersect | use | import`（`sketch-ir.ts:845-852`），没有 `imprint` 词条；
  `shared/src/sketch/imprint-region.ts` 只是纯几何面域拾取工具（:1-18），不是持久引用/设计事实。
- `SketchExternalRefV2` 已有 `derivation/source/sourceRevision/resolutionState/entityToSource`（`sketch-ir.ts:4144-4152`），
  可作为 imprint 投影结果的既有承载，不需要第二套引用模型。

### 2.4 顶点与语义 designHash 现状（事实）

- `SketchVertex`：`id`、`ownerEntityId`、`role`、`sharedOwners?`、`nominal?`、`nominalSource?`
  （`sketch-ir.ts:492-505`）；`sharedOwners` 每项为 `{entityId, role}`（:472-475），owner 列表/角色查询只按 ID
  （:512-541）。顶点 ID 是唯一身份，角色不是身份（:418-423）。
- 当前设计顶点要求 `nominal`（`SketchVertexV2`，:4123-4126；parser :4714-4732）；
  但实体几何仍同时携带坐标（如 line 的 start/end，:593-597），parser 只在实体/顶点之间校验 `vertexIds` 所有权
  （:4786-4828），**没有校验顶点 nominal 与实体几何坐标相等**；因此当前设计是“顶点 nominal + 实体几何坐标”双存。
- `designHash` 当前口径为 `sha256(canonicalJson(SketchDefinitionV2))`（ADR-MAP-21 :97-99）；shared 只校验正则
  （`v2-fields.ts:278-282`、:307-314），hash 计算在私有 backend。
- 整个 definition 进 hash 意味着：`origin.createdByOpId`、`migration.migrationId/sourceParamsHash/migratedAt`、显示名、
  `nominalSource`、`resolvedFrame` 等都影响 hash。relation 名称明确参与 hash（`sketch-relations.ts:1708`；
  测试“includes relation facts in the canonical designHash input”，`sketch-relations.test.ts:563-578`）。
- 顶点角色/ownership 已进入 canonical JSON（ADR-MAP-21 2026-12-08 更新 :308-310），但当前没有显式 allowlist；
  显示/审计字段与设计事实混在同一 hash 输入。
- `sketch-ir.ts` 已有 canonical JSON（`sketchCanonicalJson`，:314-340）和非加密内容摘要 `sketchContentDigest`（FNV-1a，:347-356）；
  R1-1a 已把中性 `stableStringifyJson`/`sha256Hex` 下沉（`AIRR-R1-1A-IDENTITY-REFS-2026-12-14.md` §4.1），本切片可复用，无需反向依赖 query。

### 2.5 求解器 DTO 现状（事实）

- `SolverNeutralSketchIR`（`solver-neutral-sketch-ir-v1`）定义在 `sketch-ir.ts:8407-8482`，严格 parser 在 :8594-9093；
  只含名义设计、frame、seed/budget/tolerance，无 kernel/worker handle，无 solved 表（:8455-8482）。
- `SketchSolveResult` 已有：`status` 四态（solved/under/over/failed）、`ok`、`dof`、`residualMax`、iterations、solverId/version、
  solver tolerances、seed、diagnostics、failed/redundant/conflictRank、solvedHash、validity、solved（:7367-7400）。
- `createSketchSolveResult` 当前强制：solved/under 不能带 conflict 证据；over/failed 的 `dof` 必须为 0（:7801-7833）；
  `ok` 仅 solved；`outputEligible` 仅 solved（:7841-7849）。**over/failed 被强制 dof=0，无法表达“既 over 又仍有自由度”的混合状态。**
- `createSketchV2` 成功回执有 `solve` 摘要（`CreateSketchV2SolveSummary`，`LubanFeatureRpcInterface.ts:2928-2933`，成功形状 :2942-2958）；
  `applySketchEdit` 成功回执**没有 solve**（:2467-2479），只有可选的 `outputState`（:2447-2460、:2478）。
- 没有 `SketchSolveView`；全仓 grep `SketchSolveInput|SketchSolveView|previewSketchEdit` 无结果。
  产品已存在 `previewFeatureOp`（:3156）与 query 的 `previewOnly`（:3176-3179），但没有草图编辑预览。
- 生产 solver 未接线：`SKETCH_B1_IMPLEMENTATION_GATES` 中 x05/x11=blocked、s4At12=notRunnable、conic=conicRho=pending
  （`sketch-ir.ts:9209-9219`）；ADR-MAP-21 D-21.5 明确无生产 worker 时 port 默认 unavailable、写路径 fail-closed（:160-175）。
- web 仅在 legacy `SketchDto.solve` 上显示 DOF/约束状态（例如 `useSketchCurveDecorations.ts:26-29`），没有 canonical solve view。

### 2.6 幂等/undo/零写现状（事实）

- `createSketchV2` 有 `idempotencyKey`（:2912-2915、:2917-2925），错误码 `sketch/idempotency-conflict`/`sketch/idempotency-corrupt`
  （:2900-2901）；`deleteSketchV2` 同样有幂等与删除 receipt（:3252-3264）。
- `applySketchEdit` 有 `baseRevision/baseDesignHash/baseJournalSeq` 三个 base pin（:2384-2391；相等性检查
  `checkSketchEditBasePinsV2` :3133-3165，等值而非“大于等于”，旧 base 在 undo 后不得复活），
  **没有 `idempotencyKey`，没有 plan/expectedPlanDigest**（:2384-2391）。
- 方法注释承诺一次调用 = 一个 EditTxn/undo group、全有或全无（:3208-3213）；但设计提交与 output 生成是“两个内部事务”
  （`outputState` 注释 :2427-2436、:2439-2447）。公共仓契约/测试没有可观察证据表明二者在同一次 undo 中原子撤销；
  该行为必须由私有 backend 配对分支与测试确认，本 AIRR 不据此宣称。
- journal 权威是私有 backend 的 `CommandJournal`（ADR-MAP-21 D-21.4 :132-158）；sketch revision 每次成功设计写 +1（:123-130）；
  R1-2 契约尚未实现（其 AIRR 与本文件同批并行起草，Proposed/未批准；`FeatureCommand`/receipt/planDigest 仍为计划，
  FEATURE-TREE-DEEP-DIVE R1-2 行 :52）。

### 2.7 旧文档/X-41 现状（事实）

- 旧 `Sketch.params` 仅作为 `LegacySolvedSnapshot` 只读快照（`sketch-ir.ts:4936-4946`）；`classifySketchParamsVersion`
  将缺省/1 归入 legacy 只读、2 归入 canonical 设计行（:4948-4970）；旧区域引用 `LegacySketchRegionRef` 使用 area 下标且明确不是身份
  （:7016-7031）。
- `getSketch`/`listSketches` legacy 读面与方法保持（`LubanFeatureRpcInterface.ts:3194-3197`）；`getSketchDesign` 不降级返回 legacy
  （:3200-3206）。
- R1-1a 已用一次性临时 fixture 做过 1.95 真栈旧文档只读行为验证（类别级，见 AIRR-R1-1a §7 执行结果），
  但**公共仓检查入 `.bim` 草图 fixture 仍缺**（AIRR-R1-1a :359-366；本切片接管该缺口）。

### 2.8 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| itwinjs-core | 事务/undo/渲染底座 | `BriefcaseTxns`/`saveChanges`/`onCommitted`/`onModelGeometryChanged` | vendored fork | **复用（不新增第二事务/事件）** |
| luban-cad/packages/editor | 编辑工具基类 | `EditTools.startCommand`/`basicManipulationIpc`/`solidModelingIpc` | workspace 包 | **不适用/不改**（草图走 FeatureOp，不走直改 IPC） |
| luban-cad/packages/viewer | 选择/映射 | `modeling-selection-adapter.ts` 映射 `UnpinnedPersistentRef`；`resolveFaceRef` 拾取 | viewer 生产 1 文件 | **评估面引用映射**；本切片不改渲染/选择权威 |
| luban-cad/packages/shared | 草图/身份/RPC 契约 | `sketch-ir.ts`/`identity.ts`/`v2-fields.ts`/RPC | 1.95.0 工作树 | **扩展并收敛**（唯一契约） |
| 私有 backend/modeling-server | solver port、RegionRef resolver、草图画/读、journal、output record | 类别级：`resolveRegionRef`、`SketchDesignSolverPort`、`CommandJournal`、1.0.5 output record | 私有，`link:` 消费 | **配对扩展**；不得在公共仓新建 handler |
| 私有 backend/webhook-agent | baseline/webhook | 与草图语义无直接关系 | 私有 | **不适用** |
| imodel-native | kernel/几何 | 无本切片 native 改动 | — | **不适用**（不得接线未授权 ACIS 能力） |
| imodelhub-services | 文档/版本 | 无 schema 改动（目标） | GHCR 镜像 | **不适用** |
| 官方 clients/BisSchemas | 事务/BIS schema 参考 | 只用标准 iTwin 事务/事件 | — | **参考**；不新建 BIS 类 |
| DanQing/参考项目 | 渲染 | 未接入 | — | **不适用** |

---

## 3. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 不新建/新建理由 | 许可证/边界 |
|---|---|---|---|---|---|
| Region 身份与匹配 | `RegionRef` + `computeSketchRegionSignature` + `matchSketchOutputRegionRef` | 身份/签名完整；缺 live/pinned 判别；designHash 无执行点 | **扩展同一 DTO + 单一 resolver facade** | 不新建第二 Region 模型；只补 pin 模式与单一顺序 | 本仓 MIT |
| 面/平面附着 | canonical `PlaneRef`/`FaceRef` + `SketchPlaneRefV2.resolvedFrame` | FaceRef 存在；plane parser 只收 plane | **扩展 kind allowlist + create 请求** | 不新建面引用模型；frame 继续派生 | 本仓 MIT |
| imprint 投影 | `SketchExternalRefV2` + projected entities + `derivation:"project"` | 外部引用/投影完整；无 imprint 词条 | **复用现有 externalRefs**；是否新增 `"imprint"` 词条待证据 | 避免新增持久引用层 | 本仓 MIT |
| 顶点身份/角色 | `SketchVertex`/`sharedOwners`/`SketchVertexRole` | 完整；角色词表已由 R1-1a 显式导出 | **复用** | 不合并/重建顶点模型 | 本仓 MIT |
| 语义 designHash | `sketchCanonicalJson` + R1-1a 中性 `sha256Hex`/`stableStringifyJson` | 原语完整；缺语义 allowlist/projection | **新增单一 projection + 旧口径只读验证** | 不另造 hash 权威；backend 只调用 shared projection | 本仓 MIT |
| 求解输入 | `SolverNeutralSketchIR` | 形状完整；命名代际化 | **收敛为 `SketchSolveInput`** | 不新建第二 solver 契约；重命名 + 配对 | 本仓 MIT |
| 求解结果 | `SketchSolveResult` | 完整；DOF 与 over/failed 强耦合 | **扩展 DOF 解耦 + 稳定 reason** | 不新建第二 result | 本仓 MIT |
| 求解显示诊断 | 无 | 无 | **新建 `SketchSolveView`（派生）** | 仅显示投影，不持久化、不成为第二事实 | 本仓 MIT |
| 草图预览 | R1-2 `FeatureCommand`/`planDigest`；现有 `previewFeatureOp` | 仅 feature 预览；无草图预览 | **新建 `previewSketchEdit`（default off），复用 R1-2 plan** | 不新建第二预览管道；preview=commit 同 plan | 本仓 MIT |
| 幂等/undo | create/delete 幂等模式；`applySketchEdit` 单 EditTxn 承诺；journal | 部分 | **复用 R1-2 FeatureCommand 幂等/undo；sketch 只补 solve receipt 与 intent payload** | 不新建第二 journal/undo/命令信封 | 本仓 MIT |
| iTwin/editor/native/hub | — | 无草图语义 API | **不适用** | 草图语义是产品契约，不是 iTwin/native 内建 | — |

**规则**：优先复用；本切片不新建第二套引用/求解/命令模型。任何“新建”都必须是派生显示或 RPC 方法，不得成为第二事实源。

---

## 4. 目标设计

### 4.1 事实源与所有权边界

- **设计事实**：`SketchDefinitionV2`（params）仍是唯一设计事实；名义坐标/约束/外部引用/平面 ref 在其中。
- **顶点语义**：R1-3 起，新写入的 2D 坐标事实以顶点 `id + nominal + owner/role/sharedOwners` 为语义权威；
  实体几何中的坐标只作为同一事实的视图/标量参数（完整单源化见 §4.4 分阶段）。
- **派生事实**：`SketchSolveResult`/`SketchOutput`/`SketchSolveView`/`resolvedFrame`/region signature 都是派生；
  不写回设计，不作身份，不进入 designHash。
- **输出事实**：`SketchOutputRecord`（1.0.5）仍由私有 backend 持久；shared 只定义形状/校验；本切片不改 record schema（目标）。
- **引用事实**：区域身份 `(scope.documentToken, scope.workspaceRef.workspaceId, sketchId, regionId)`；`signature` 是 matcher；
  `sketchRevision`/`designHash` 是 head 溯源（live）或硬 pin（pinned）。平面/面身份是 canonical `PersistentRef`。
- **单一 resolver**：shared 提供唯一的纯匹配入口；backend 现有 `resolveRegionRef` 降为内部步骤/只读适配器，
  不得再作为可独立决定 Region 的公开入口（与 AF-1 DB-04 :387-391 一致）。
  另需收敛 shared 内部第三个实现 `identity-lifecycle.ts:2811` 的 `resolveRegionRef`（ID-first、
  无 designHash、含 split/merge lineage；当前未从 barrel 导出但被 shared 测试覆盖）：
  R1-3 必须明确它是降为单一 facade 的内部 lineage 步骤，还是保留为内部适配器并加 parity 测试；
  不得让三个实现各自决定 Region。

### 4.2 RegionRef live / pinned

#### 4.2.1 目标形状（建议，待 CCB 冻结字段名）

```ts
// 单一 RegionRef，加一个显式匹配模式；不是第二套 Region 模型。
interface RegionRef {
  kind: "region";
  refVersion: 2;
  scope: PersistedRefScope;        // fully pinned；跨文档必须 pinned
  sketchId: SketchId;
  regionId: RegionId;
  paramsVersion: 1 | 2;
  pin?: "live" | "pinned";         // 新字段；旧 payload 缺省=pinned；canonical 新行总是显式
  signature?: string;              // 旧 payload 可缺省（存在才校验）；新写入必填
  sketchRevision?: number;         // live：溯源/诊断；pinned 新写入：必填硬 pin
  designHash?: string;             // live：溯源/诊断；pinned 新写入：必填硬 pin
}
```

> 注：此处的 `pin` 是 RegionRef 的**匹配模式**，不是命令 base pin（`baseRevision`/`baseDesignHash`/`baseJournalSeq`）。
> 两者语义不同，不得混用命名或相互替代。

- **`pin` 缺省**（旧 payload）：**按 legacy-pinned 解释**，逐字保留 1.95 行为（wire 逐字兼容；
  旧文档不静默改语义；legacy-pinned 不等同于新写入的 hard-pinned）。
  新写入必须显式携带 `pin`；feature 写 parser 对缺失 `pin` 的新写入 fail-closed（稳定码建议
  `rpc-v2/region-ref-pin-mode-required`）。若 Owner 选择“同文档缺省 live”，必须明确这是旧数据语义变更（见 §10 D-R13-1）。
- **旧 payload（缺 `pin`）逐字 1.95**：`signature`/`sketchRevision` **存在才校验**；1.95 matcher
  **不检查 designHash**，因此旧 payload 即使带 designHash 也不得被升级为硬 pin 门；
  不因旧行缺 signature 而被新规则拒绝；`paramsVersion:1` 的 legacy ref 仍只走旧读面。
- **新写入 pinned 必填**：`sketchRevision`、`designHash`、`signature`、fully-pinned `scope`
  （versionRef 精确一个 pin，`identity.ts:669-717`）；与旧 payload 的 legacy-pinned 区分，
  不得把旧行静默按新 hard pin 规则重判。
- **新写入 live 必填**：`signature`；`sketchRevision`/`designHash` 可选，仅溯源/诊断；scope 仍必须同文档/同 workspace kind，
  `versionRef` 不作为 live 匹配门（现有 `assertRefScopeCompatible` 已不比较 versionRef，`identity.ts:900-928`）。
- `paramsVersion` 仍是版本门（legacy ref 不能消费 canonical output）；live 只允许 `paramsVersion:2`。
- 不新增 `regionIndex`/area/centroid/index/nearest 字段；`entityIndex` 等仍被 identity parser 拒绝。

#### 4.2.2 何时签名、何时校验

1. **输出生成时**：`SketchOutput` 的每个 region 都带 `regionId + signature`；signature 由
   `computeSketchRegionSignature`（outer token set + hole token sets，token 排序、无 area/ordinal，`sketch-ir.ts:6211-6275`）
   计算；`validateOutputRegions` 会从 loops 重算并比对（:8134-8144）。
2. **选择/写入时**：客户端从当前 output 视图复制 `regionId + signature` 到 RegionRef；live ref 新写入必须有 signature；
   pinned ref 新写入同时复制 revision/designHash。web 现有 `regionRefFromView`（`sketch-v2-output-ui.ts:1121-1133`）
   可继续作为构造点，但增加 `pin` 并按模式决定是否带 revision/designHash。
3. **消费时**：live 模式在当前 `SketchOutput` 中按 `sketchId + regionId` 唯一命中，再用 `signature` 重算/比对；
   pinned 模式**对当前 `SketchOutput`** 先确认 output 可用，再比 revision/designHash，再 regionId 唯一命中，
   再 signature。**不新增 `scope.versionRef` 匹配门**：同文档旧 pinned 行按 1.95 行为只比 revision/signature，
   旧行可缺 signature/designHash；legacy-pinned 只校验存在的 revision/signature，**designHash 永不校验**。
   打开历史 NamedVersion/Derived 的 pinned output 不在 R1-3，
   另立 ADR；不得声称 pinned 可读取旧快照。
4. **失效 fail-closed**：
   - live：`regionId` 不存在 → `sketch/region-missing`；多命中 → `sketch/region-ambiguous`；signature 不符 →
     `sketch/region-signature-mismatch`；ref 的 sketchId/scope 不符 → 稳定 `sketch/invalid-envelope`/scope 错误；
     无 output/未 solve → `sketch/output-unavailable` + reason。**禁止**按面积/最近几何/下标重选。
   - pinned：除上述外，revision 不符 → `sketch/stale-revision`；designHash 不符 → `sketch/stale-design-hash`；不自动 re-pin。
   - live 中 `sketchRevision`/`designHash` 与当前 head 不同：**不是失败**；建议仅在诊断 details/`SketchSolveView`
     记录 provenance（不新增失败码；若 CCB 要求显式码，再 additive 并登记词表），不得改变消费结果。
5. **单一解析顺序**（建议写进 shared/ADR 并替换现有入口）：
   `parse/refVersion → paramsVersion → scope 兼容 → sketchId → pin 模式 → output 可用门 →
   regionId 唯一命中 → signature →（pinned）revision →（pinned）designHash → 当前 output 消费`；
   第一个失败即返回，后续步骤不猜测。output 可用门必须在 regionId 之前，保证缺 output 时返回
   `sketch/output-unavailable` 而不是 `region-missing`。该顺序与 AF-1 DB-04 :378-386 的
   “feature-level output 门先于 regionId”一致；仍需解决 AF-1 与 ADR-SK-01 在
   “designHash 是否 hard pin”上的冲突（见 §9）。

#### 4.2.3 与现有硬 pin 的区别（必须在实现与测试中显式表达）

| 行为 | 现状（1.95 工作树） | R1-3 live | R1-3 pinned |
|---|---|---|---|
| 草图编辑后同拓扑 region | feature write parser 要求旧 revision/hash；消费者按硬 pin 判 stale（FZ-04） | 按 regionId+signature 命中当前 output，重算下游 | **不跟随**；head 移动后 revision/designHash 不匹配 → stable stale fail-closed（不读旧快照） |
| designHash | 写入要求、shared matcher 不检查、backend resolver 不检查 | 可选；只做溯源/诊断 | hard-pinned 新写入必填且硬相等；legacy-pinned（缺 pin）**永不校验** |
| sketchRevision | 写入要求，matcher 硬比较 | 可选；不参与失败判定 | 新写入必填硬相等；旧行按 1.95 行为 |
| signature | 写入要求；matcher 一致性检查 | 必填；matcher | 新写入必填；旧行存在才校验 |
| 跨文档/Derived/NamedVersion | 没有显式模式（scope pinned 但语义未区分） | 不允许 live | 必须 pinned；只解析当前引用文档的 output，stale 即 fail-closed；历史版本 output 不在 R1-3 |

> 因此 A6 的重算验收必须使用**新写入的 live ref**；旧 payload（缺省 pinned）不会自动跟随草图编辑，
> 需要用户显式修复/重选（C+），这正是“旧文档不静默改语义”的代价。不得把旧 pinned 行算作 live 验收通过。

### 4.3 平面/面引用与 imprint

#### 4.3.1 平面引用

- `SketchPlaneRefV2.ref` 从“只允许 `kind:"plane"`”扩展为 **`kind:"plane" | "face"`**（是否允许 `mateConnector` 由 §10 D-R13-3 决定），
  仍使用 canonical `PersistentRef` + fully-pinned scope；`resolvedFrame` 仍是派生快照，不是身份。
- 旧 plane-ref（kind plane）逐字兼容；新 face ref 是 additive 语义，不要求迁移旧行。
- `resolvedFrame` 的派生规则（**持久 `resolvedFrame` 是 advisory 快照，不是身份，也不进 designHash**）：
  - plane ref：frame 由 plane 身份 + 几何/参数确定；写入时捕获 advisory 快照，求值可重算并得到同一 frame；
  - face ref（同文档 live）：每次求值/设计头推进时由 face 身份重新解析 frame；源面缺失/多命中 →
    `sketch/external-reference-unresolved` 或稳定 fault，**禁止最近面/包围盒回退**。求值使用新解析
    frame，**不回写持久 `resolvedFrame` 作为第二权威**；持久字段只作显示/诊断快照。
  - face ref（pinned，同文档或跨文档）：使用持久 `resolvedFrame` 冻结快照，不从新 head 重解析；
    若快照缺失/非法 → fail-closed。它不因 face 移动而 stale（pinned 语义），但也不得声称读取历史版本 output。
  - **下游重算触发**：live face 的 frame 变化不改变 designHash（设计身份不变），但必须
    **bump sketch output 的 `outputRevision`**；R1-2 的 `InputEdge.expectedOutputRevision`
    因此重算下游。不新增 frame digest 字段；`outputRevision` 是唯一修订门。否则 face-attached
    草图移动后下游不重算。
- **不引入第二引用模型**：不新增 `SketchFaceRef`/`PlaneAttachment` 平行类型；只扩展 `PersistentRef` 的 kind 使用与 parser allowlist。

#### 4.3.2 create 请求

建议给 `CreateSketchV2RequestV1` additive：

```ts
interface CreateSketchV2RequestV1 {
  requestVersion: 1;
  plane: SketchPlaneFrame;            // 旧客户端/帧快照，保留
  planeRef?: PersistentRef;           // 新写入：canonical PlaneRef | FaceRef（fully pinned scope）
  imprint?: "enabled" | "disabled";   // 仅 face ref 有意义；缺省语义见下
  // name/workspace/idempotencyKey/seed 不变
}
```

- 新写入（产品 UI）必须携带 `planeRef`；backend 解析/校验后持久化 `plane.ref` 与权威 frame；请求中的 `plane` 帧只作提示/兼容。
- 旧 payload（只有 `plane` 帧）继续工作，但其持久 plane ref 只能是既有 plane 语义；不因缺少 `planeRef` 而伪造 FaceRef。
- `imprint` 仅作为**创建输入**控制是否把 face boundary 投影进草图；其效果持久化为 `externalRefs`：
  - `imprint:"enabled"`（face ref 缺省建议 enabled）：backend 生成 `SketchExternalRefV2`（`derivation:"project"`）+
    projected 实体/顶点（`origin:"projected"`、`externalRefId` 指向该行），ID 由服务端 NamingService 在写事务内分配；
  - `imprint:"disabled"`：不生成 externalRef/投影实体；不是静默 no-op。
- 是否新增 `derivation:"imprint"` 词条：**暂不**，先复用 `"project"`；若 live/Onshape 证据要求区分，再 additive + CCB。
- **重建规则**：imprint 投影实体/顶点是持久设计事实；源面边界集合不变的 frame 移动可重解析 frame 并重算，
  但**读路径不自动铸造/删除投影 ID**；边界集合变化（缺边/多边/拓扑变化）必须显式编辑或 fail-closed
  （`sketch/external-reference-unresolved`），避免 ID churn 与静默重定向。
- web 的 `disableImprint` 必须接入该字段（`SketchDialog.tsx:241/371-379/416-420`）；不得继续“有开关无效果”。

#### 4.3.3 面引用的来源问题（阻断项）

- 现有 web 面拾取只有 legacy `LubanTopologyId {nodeId, entityId}`（`LubanFeatureRpcInterface.ts:1388`），
  不能作为持久 FaceRef（identity 禁止 nodeId/entityId/bodyKey，`identity.ts:562-580`）。
- 可行路径（需 Owner/ARB 选择，见 D-R13-3）：
  1. **扩展 `resolveFaceRef` 返回 canonical `FaceRef`**（additive 字段，保留旧 `ref`），web 用 canonical FaceRef + frame 构造 create；
  2. 由 createSketchV2 请求携带拾取句柄，backend 内部解析为 canonical FaceRef 并返回/持久化（请求时句柄不持久；但客户端无法复验）；
  3. 新 RPC 只读 `resolvePersistentFaceRef` 返回 canonical FaceRef（单一 canonical 引用，不是第二模型）。
- 未取得面引用来源前，A2 的 face 部分**不能宣称完成**；可先完成 plane-ref 部分。

### 4.4 顶点语义与语义 designHash

#### 4.4.1 语义输入（建议 allowlist）

新增 shared 纯函数（名称待 CCB 冻结，建议 `projectSketchDesignForDesignHash` / `computeSketchDesignHash`），
输入为 `SketchDefinitionV2`，输出稳定投影；backend 用 `sha256` 计算并持久化 `sha256:<64 hex>`（格式不变，`v2-fields.ts:278-282`）。

**包含**：

| 域 | 字段 | 理由 |
|---|---|---|
| 草图 | `sketchId`、`paramsVersion`、`unitSystem` | 设计身份/版本/单位 |
| 平面 | `plane.ref`（canonical PersistentRef：kind/scope/ID） | 持久附着身份；**不含 `resolvedFrame`** |
| 实体 | `id`、`kind`、`class`、`origin`、`externalRefId`、`curveIds`、**整个持久 `geometry` 对象**（按 kind 的全部坐标/控制点/标量字段：line 端点、point 位置、circle center/radius、arc/ellipse/bezier/fitSpline 控制点与参数、polyline 点列、rectangle、regularPolygon、text/image placement、rho 等） | 设计结构与真实几何事实；**不假设坐标一定由顶点背书** |
| 顶点 | `id`、`ownerEntityId`、`role`、`sharedOwners`（按 entityId 排序，含 role）、`nominal` | 身份、owner/attached 语义、2D 坐标事实 |
| 约束 | `id`、`kind`、`bindings`（entityId/vertexId/role/side，保持语义顺序）、`dimension`（subfamily/nominal/driving/branch/expression text+sourceHash+**parserVersion**/`minimumDistanceForm`）、`continuity`、`origin`、`groupId`、`acceptedAsDriven`、`acceptedConflictIds` | 求解语义/设计事实；`parserVersion` 可改变求值语义，必须进 hash；验收状态是持久设计语义 |
| 外部引用 | `id`、`derivation`、`source`（persistentRef/QuerySpec）、`sourceRevision`、`sourceConfig`、`entityToSource` | 引用语义；`resolutionState` 是派生，排除 |
| relation | `id`、`kind`、`seedEntityIds`、`parameters`、`instances`（index/instanceKey/state/entityIds/**vertexIds**/constraintIds） | 生成语义；instance 的 vertex 映射是设计事实；`name` 排除 |

**owned / attached 的显式表述**：`ownerEntityId` 是顶点的 lineage/root owner；`sharedOwners[]` 是 attached co-owners，
每项带该实体内的结构角色。二者与 `role` 一起进入 hash；`vertexAttachments`/`mergeVertices` 等写 op 本身不单独进 hash，
只以它们产生的持久 ownership 结果进入。这样“同一 ID 被多个实体共有”与“不同 ID 坐标重合”在语义上可区分。

**排除**：全部显示名（实体/顶点/relation/草图名）、`origin.createdByOpId`、`origin.featureInstanceId`
（创建归属，不是设计语义；D-R13-2 确认）、`migration.*`、`vertex.nominalSource`、
`resolvedFrame`、`resolutionState`、`inference`（创建/推断来源元数据）、`sourceOpId`
（创建审计）、`deletable`（由约束/引用派生的 UI 状态）、solved/output/cache、
profileEligible/area/validity、tolerance/诊断、任何 clock/时间戳。`origin.featureInstanceId`
与 `inference` 的排除必须由 golden 证明：改它们不改变 hash，改实体/顶点/约束语义必须改变 hash。

**排序**：实体/顶点/约束/externalRefs/relations 按 `id` 排序后进入投影；`sharedOwners` 按
`entityId` 排序；实体 `curveIds`、relation `seedEntityIds`/`instances`、externalRefs
`entityToSource` 按其稳定 id/key 排序；**`constraint.bindings` 保持语义顺序，不排序**
（symmetric/镜像等绑定的顺序有语义）；`relation.instances` 内 `entityIds`/`constraintIds`
按其持久 id 排序，`index` 是实例身份不排序。每个数组必须在投影规范中逐项写明“排序/保序”，
不得依赖插入顺序或留下未定义。

#### 4.4.2 顶点为坐标事实（分阶段）

- **R1-3 写时一致性门**：建议新增 shared `validateSketchDefinitionForWrite`（写路径专用；读 parser 保持宽容），
  新写入（`applySketchEdit`/`createSketchV2`）在 backend/shared 写校验中断言：
  **凡有顶点背书的实体几何坐标**必须与对应顶点 `nominal` 一致（容差 0，按持久值精确比较；
  不做几何最近匹配）；不一致 → 稳定 `sketch/invalid-value` 零写。**无顶点背书的实体**
  （point、perimeter circle 圆心、bezier/polyline 控制点等）仍以其持久 geometry 坐标为设计事实，
  写时门不覆盖它们，但语义 hash 必须包含它们，因此坐标变化必然改变 hash。
  `validateSketchDefinitionForWrite` 还必须断言实体 `vertexIds` 与顶点 `ownerEntityId`/
  `sharedOwners` 双向一致（无孤儿顶点/无悬空 vertexId）。
- **写路径与顶点的关系（必须写死）**：当前没有顶点移动 op（`LubanFeatureRpcInterface.ts:2212-2213`），
  客户端以**实体 geometry** 为输入；backend 在写事务内按 per-kind 映射把 geometry 坐标
  **物化到对应 `vertex.nominal`**，再做后置一致性门。这样输入是 geometry、持久语义仍是
  vertex nominal，不会因“没有顶点 op”而拒绝合法编辑。需要 CCB 冻结逐 kind 映射表
  （至少：line start/end；arc start/end/center；circle center；ellipse center/axes）。
  **point 当前没有 vertex 行**（`sketch-v2-constraint-pick.ts:212`），其 `position` 不物化、
  直接进 hash；**bezier/polyline 控制点无顶点也不物化、由 geometry 直接进 hash**。
  不得为 point 创建/物化顶点而改变持久身份。
- **shared vertex 移动**：单个 `updateEntity` 移动共享端点会改 shared vertex，而其他
  co-owner 的 geometry 仍是旧坐标；R1-3 **不允许**这种单边写入。注意
  `sharedOwners` 不含 lineage owner（`sketch-ir.ts:468-475`），总 owner 数用
  `sketchVertexOwnerEntityIds(vertex).length`（`:512-518`）判断。规则：总 owner 数 >1
  的 vertex 只能在同一 `FeatureCommand` 内同时更新**全部 owner（含 lineage owner）**的
  实体 geometry，否则稳定 fail-closed（建议
  `sketch/shared-vertex-move-requires-all-owner-updates`，须 CCB 词表）；
  不新增隐式顶点移动 op，也不静默改其他 co-owner。旧行缺顶点时只读宽容；不得在读路径反向写顶点。
- **读路径**：`parseSketchDefinitionV2` 对旧行保持宽容（不因旧行双存不一致而拒绝读取）；旧行 hash 用旧口径验证；
  旧行一旦被成功编辑，写时一致性门生效，新写入自然进入语义口径。
- **完整单源化**（删除实体几何端点字段、由顶点派生）是 params schema 变更，**非本切片**；需要独立 ADR/迁移/回滚。
  本切片不宣称 SK-04 已完全实现，只宣称“语义 hash 覆盖所有持久设计事实（含无顶点坐标），
  写时不允许有顶点背书的双源漂移”。当前没有顶点移动 op，不假设存在；坐标编辑走实体几何字段。
- 必须在 §7 增加 golden 负例：point 位置、perimeter circle 圆心、bezier/polyline 控制点、
  circle radius、约束 `minimumDistanceForm`/`acceptedAsDriven` 变化均改变 hash；改名/时间戳/
  `inference`/`resolvedFrame` 变化不改变 hash。
- solved 坐标仍然只存在于 `SketchSolveResult.solved`/`SketchOutput`，设计 parser 继续拒绝 solved 字段（`sketch-ir.ts:29-32`）。

#### 4.4.3 hash 版本与旧行兼容（建议）

- **不新增 wire 字段**：`designHash` 格式保持 `^sha256:[0-9a-f]{64}$`。
- 语义 hash 输入带域分隔常量（建议 `"sketch-design-semantic/1"`；数值版本，无代际名），
  新写入由 shared `computeSketchDesignHash` 计算。
- 读取/校验时：先按语义口径重算；匹配则接受；否则按**旧 whole-definition 口径**重算（`computeLegacySketchDesignHash`，
  `Legacy*` 只读命名），匹配则接受为旧行；两者都不匹配才判 `sketch/invalid-design`/hash 错误。
- 旧行被编辑时，第一次成功写自然生成语义 hash（惰性升级）；不批量迁移、不重写旧文档。
- 若 Owner 选择“旧行只读直到显式升级”，则编辑旧行返回稳定 `sketch/design-hash-upgrade-required`（见 D-R13-2）。
- 该策略避免 params schema 变更与批量迁移，但必须在 §7 用旧 fixture/golden 覆盖“旧行可读、旧行编辑升级、回滚窗口”。

#### 4.4.4 RegionRef 的 designHash 语义

- live：`designHash` 仅创建溯源；若存在且与当前 head 不同，产生非致命 provenance 诊断；不改变匹配结果。
- hard-pinned：`designHash` 是硬 pin；校验用同一 dual-verify（语义或旧口径）识别 pinned head；不匹配 → `sketch/stale-design-hash`。
  legacy-pinned（旧 payload 缺 `pin`）**不校验 designHash**，只按 1.95 revision/signature 行为。
- 不再让 `matchSketchOutputRegionRef` “完全不看 designHash”；它在 live 下看但不失败，在 pinned 下失败。

### 4.5 `SketchSolveInput` / `SketchSolveResult` / `SketchSolveView`

#### 4.5.1 `SketchSolveInput`

- 将 `SolverNeutralSketchIR` **重命名并收敛版本常量为** `SketchSolveInput`（canonical 名，无代际后缀）；
  版本常量建议 `SKETCH_SOLVE_INPUT_VERSION = "sketch-solve-input/1"`（数值版本；替换
  `solver-neutral-sketch-ir-v1`）。这是**命名/版本常量收敛，不改变 IR 形状**。
- 字段保持 solver-neutral：plane frame、unitSystem、seed、solver tolerances/budget/deadline、
  `entities`（保持现有 `SketchEntityGeometry`，含各类实体的持久坐标/控制点）、constraints、
  draggedSet、initialParams、motionPolicy、designHash/revision、modelingToleranceDigest（audit-only）。
  **本切片不把 `entities` 改成“顶点引用+标量参数”**；顶点单源化是后续 schema 切片（§1.3 非目标），
  不在 R1-3 偷换形状，否则 point/perimeter-circle/bezier/polyline 等无顶点背书的坐标会丢失。
- 严格 parser 继续拒绝 modeling/kernel `Tolerance`、libslvs/workplane/session handle、solved 表、非有限数（沿用 `sketch-ir.ts:8594-9093` 规则）。
- 构造规则：从 `SketchDefinitionV2` 按现有实体几何 + 顶点 + 约束构造（与当前 `SolverNeutralSketchIR`
  一致）；face/live plane 使用当前解析 frame；不读 solved/cache；relation-owned 生成实体按现有规则
  只收 active 实例（ADR-P1A-SKETCH-RELATIONS 保持不变）。
- 求解在写事务外进行（ADR-MAP-21 D-21.5）；事务内只 reparse/分配 ID/一致性写。

#### 4.5.2 `SketchSolveResult` 调整

- 保留四态 `solved | underConstrained | overConstrained | failed`；`ok` 仍仅 solved。
- **DOF 与状态解耦**：
  - `solved`：`dof=0`（保持）；
  - `underConstrained`：`dof>0`（保持）；
  - `overConstrained`：`dof>=0`（可以是 0 或 >0；不再强制 0）；
  - `failed`：`dof>=0`（不再强制 0；表达“失败但仍有自由度”）。
- `validity.outputEligible` 仍仅 solved+valid；over/failed 不产 output（保持）。
- 增加稳定 `reason?: SketchDiagnosticCode`（复用现有 `sketch/*` 词表；不新建平行 reason 词表）。建议映射：
  under → `sketch/solve-not-consumable`，over → `sketch/over-constrained`/`sketch/conflicting-constraints`，
  redundant → `sketch/redundant-constraint`，non-converged → `sketch/solve-not-converged`，
  budget/deadline/worker → 现有对应码；无生产 solver → `sketch/solver-unavailable`（backend 失败码，不是 shared status）。
- `solvedHash` 仍覆盖 solve envelope + solved geometry（:7408-7436）；`modelingToleranceDigest` 仍排除（:7876-7879）。
- `validateSketchSolveResult` 的矩阵测试必须更新（当前 over/failed dof=0 断言，`sketch-ir.test.ts:1284-1313`）；不得 disable。

#### 4.5.3 `SketchSolveView`

- 派生显示 DTO（可新增 shared 类型 + RPC 字段；不持久化）：
  - 头：`sketchId`、`sketchRevision`、`designHash`、`solvedHash`、`status`、`dof`、`residualMax`、`iterations`、`seed`、solver id/version；
  - 约束视图：每个 constraint 的 `constraintId`、`kind`、`state`（`satisfied | violated | redundant | conflicting | driving | driven | unknown`）、
    `reason?: SketchDiagnosticCode`；冲突组（`conflictRank` 的有序投影）、failed/redundant ids；
  - diagnostics 原样。
- `SketchSolveView` 只由 `SketchSolveResult` + 定义派生；不调用 solver、不读 solved cache、不写任何东西；不得作为第二事实。
  上述约束 `state` 是**显示词汇**，需 CCB 冻结；不得把 solver 内部字符串/内核状态直接透传为 wire 词表。
- 与 legacy `SketchSolveStateDto`（`LubanFeatureRpcInterface.ts:1984-1985`，`ok|underconstrained|conflicting|failed`）**并存边界**：
  legacy 字段只服务旧 `SketchDto` 只读面，不扩展、不改写；新 UI 只用 `SketchSolveView`。

#### 4.5.4 preview 与 commit 一致性

**唯一命令信封是 R1-2 `FeatureCommand`；R1-3 只定义 sketch intent payload，不新增第二命令/base/planDigest。**

```ts
// R1-3 定义：sketch 专属 intent payload；不含 commandId/idempotencyKey/expectedPlanDigest。
interface SketchEditIntent {
  readonly op: SketchEditOpV2;          // 现有 edit op 形状（无 idempotencyKey）
  readonly baseDesignHash: string;      // sketch 设计前置条件
  readonly baseRevision?: number;       // sketch revision 前置条件；journalSeq 在 HistoryBase
}
// R1-2 CommandIntent 的 sketch 变体应为：
// { kind: 'sketch-edit'; intent: SketchEditIntent }
// 而不是 { kind:'sketch-edit'; op: SketchEditOp }。

// 现有 SketchEditRequestV2 是 wire 适配 payload：其 baseRevision/baseDesignHash/
// baseJournalSeq 单向映射到 SketchEditIntent + HistoryBase；idempotencyKey 等命令字段
// 只存在于 FeatureCommand（create/delete 的旧字段由适配层读取，不形成第二命令）。

interface SketchEditPreviewRequest {
  command: FeatureCommand;              // 同一命令信封；preview 不写
}
type SketchEditPreviewResult =
  | {
      ok: true;
      commandId: string;                 // 与 FeatureCommand 相同，不是第二身份
      planDigest: string;                // R1-2 CommandPlan.planDigest；唯一算法
      plannedDesignHash?: string;        // 候选设计（draft ID）hash；advisory
      solve: SketchSolveSummary;         // status/dof/outputEligible/diagnostics/solvedHash（provisional IDs）
      solveView: SketchSolveView;
      outputPreview?: {
        regions: readonly SketchOutputRegion[];
        outputEligible: boolean;
        diagnostics: readonly SketchDiagnostic[];
      };
      diagnostics: readonly SketchDiagnostic[];
    }
  | {
      ok: false;
      code: string;                    // 稳定失败码；不携带 plan/solve/output
      diagnostics: readonly SketchDiagnostic[];
    };
```

> `SketchEditPreviewResult` 是 R1-2 `CommandPlan` 的**投影**：`commandId`/`planDigest` 来自
> plan；`plannedDesignHash`/`solve`/`outputPreview` 是 sketch 专属投影。**不暴露第二套
> planned rows/scopeState**（若未来需要，直接返回 `plan: CommandPlan` 投影，不新建 preview
> 行形状）；preview 不产生 undoGroupId。
> 实现必须是严格成功/失败判别联合（失败分支不携带 `planDigest`/`solve`/`outputPreview`），
> `SketchSolveSummary` 是 create/edit/preview 共用的 canonical summary 类型
> （status/dof/outputEligible/diagnostics/solvedHash）。

- **一致性定义**：preview 与 commit 使用同一 `FeatureCommand`、同一 `planFeatureCommand`
  入口、同一 `planDigest` 算法（R1-2 §4.4；digest 不包含 idempotencyKey）；commit 的
  `expectedPlanDigest` 不匹配 → `sketch/plan-stale` 零写。
- **诚实边界**：创建新实体的 op 在 preview 阶段不分配 stable ID，因此
  `plannedDesignHash`/`solvedHash` 与 commit 的最终值**可以在 ID 上不同**；一致性是
  **plan/语义**级，不是“字节级 hash 相等”。已有实体的尺寸/位置编辑（不新建 ID）可比对 hash。
  不得把 preview 的 provisional `solvedHash` 当提交回执；commit 回执才是权威。
- preview 零写：不分配 stable ID、不写 design/output/journal/cache、不发事务、不改 undo 栈；
  `sessionId` 由 `FeatureCommand` 必填；preview 只读 ACL。
- commit 成功回执 = R1-2 `CommandReceipt<SketchCommandResult>`，其中
  `SketchCommandResult = { solve: SketchSolveSummary; outputState: SketchCommandOutputState }`；
  `SketchCommandOutputState` 是现有 `SketchOutputStateV1`（`LubanFeatureRpcInterface.ts:2447`）
  的**成功子集**（`produced`/`disabled`，显式排除 `failed`；若现有类型非判别联合，定义
  成功子类型，不复用 failed 分支）；成功 receipt 携带 `failed` 必须被契约测试拒绝；

  commandId/planDigest/journalSeq/undoGroupId/writes 仍由 R1-2 receipt 提供，**不是第二
  receipt 类型**。`applySketchEdit` 当前无 solve（:2467-2479），本切片补齐；
  `createSketchV2` 的 `CreateSketchV2SolveSummary` 收敛为同一 summary 类型。
- **原子性**：设计写 + output 生成 + journal/undo 必须在同一 `FeatureCommand` 内原子提交；
  任一失败 → 整个 command 零写/回滚，不产生 partial receipt。旧行的 `outputState failed`
  只作为 legacy 只读状态保留，不作为新命令的“先提交设计再标失败”模式。
- R1-2 未完成时：R1-3 只能冻结上述建议形状，不能把 `planDigest` 宣称成已实现的唯一命令 receipt。
- `previewSketchEdit` / `applySketchEdit` 是方法级适配入口；若 R2 统一走
  `planFeatureCommand`/`commitFeatureCommand`，这两个方法必须退化为同一命令信封的
  adapter，而不是第二预览/写入路径；判定标准是“同一 base、同一 validate→plan 入口、
  同一 planDigest”。

### 4.6 幂等 / undo / 零写

- **idempotency**：`idempotencyKey` 只在 R1-2 `FeatureCommand` 上，**不**在
  `SketchEditRequestV2`/`SketchEditIntent` 上再定义。命令级规则：同 key + 同 payload →
  原 receipt（零写）；不同 payload → 命令级 `idempotency-conflict`；receipt 与当前文档
  矛盾 → 命令级 `idempotency-corrupt`（不二次应用）。现有 create/delete 的
  `idempotencyKey` 由 wire 适配层提升到 FeatureCommand，不形成第二个 key 词表。
- **base pin**：`SketchEditRequestV2` 的 `baseRevision`/`baseDesignHash` 映射为
  `SketchEditIntent.baseRevision`/`baseDesignHash`；`baseJournalSeq` 映射到
  `HistoryBase.journalSeq`；`HistoryBase.revision/sessionId/branchId/changesetId/rowsHash`
  由 R1-2 命令信封提供。保持等值检查（:3133-3165），旧 base 在 undo/redo 后不复活；
  不新增第二 base 形状。
- **一个 undo group**：一次 edit 批次 = 一个 `FeatureCommand` = 一个 `EditTxn` =
  一个 `UndoGroup`（R1-2 唯一权威）；设计写 + output 生成 + journal 事件同组，
  output 是同一 command 的 child。**output 生成失败 → 整个 command 失败/回滚（零写、
  无 partial receipt）**；不得先提交设计再留下 failed/disabled 状态（旧行的 failed 状态
  只读保留）。当前 `outputState` 的“两个内部事务”注释（:2427-2436）不足以证明原子性；
  实现 PR 必须给出 undo/失败回滚测试。
- **零写负例**：解析失败、base stale、idempotency replay、planDigest mismatch、未授权/无租约、
  solved 非法、live ref 缺 signature、pinned 缺 pin、preview 调用，全部零写
  （无 BIS/OpLog/NamedRecord/journal/undo frame）。
- **边界**：`FeatureCommand`/journal/receipt/undo/cursor 属 R1-2；R1-3 只定义
  `SketchEditIntent`、sketch 专属 result 与复用规则。不得在 shared 建第二 journal/undo 类型，
  不得在 web 建第二 preview/undo 状态机。R1-2 的 `CommandIntent` sketch 变体必须引用
  `SketchEditIntent`（`{kind:'sketch-edit'; intent}`），不得再接受裸 `SketchEditOp` 与
  独立 base pin；冲突由 A0/ARB 仲裁。

### 4.7 下游重算 / fault（FZ-04 目标行为）

- 草图设计写成功后，revision +1，output 必须在同一逻辑命令内重新生成；下游特征消费 live ref 时：
  1. 读当前 output（与 design head 一致；否则 `sketch/output-unavailable`）；
  2. 按 `sketchId + regionId` 唯一命中；
  3. `signature` 与当前 region 不符 → fault；命中且一致 → 允许重算；
  4. 重算结果写回该特征 output/status，继续下游。
- 若 regionId 缺失/重复/签名不符：特征进入 `fault`（稳定码），`lastHealthy` 仅显示，不作为 current/下游输入；
  不自动 re-pin、不静默删除/吸收 region。
- pinned ref 消费：对**当前 output** 做硬 pin；head 移动后 revision/designHash 不匹配 → stable stale
  fail-closed（不是读取旧快照/历史版本）；需要当前结果时由用户显式修复/重选（C+），不自动 re-pin。
- 上游平面/面变化：`plane.ref` 作为 sketch 行输入参与 ordered history 依赖；face frame/边界重解析失败 →
  `sketch/external-reference-unresolved` 或稳定 reference fault，不静默回退。live face 的 frame 变化
  不改变 designHash，但必须 **bump `outputRevision`** 以触发下游重算（R1-2 `expectedOutputRevision`）；
  不新增 frame digest。pinned face 使用持久 `resolvedFrame` 快照，不跟随 new head。
- 删除草图：沿用 `deleteSketchV2` 引用守卫（`LubanFeatureRpcInterface.ts:3256-3268`）；live/pinned 引用都计入 referrers；
  不新增第二删除路径。

### 4.8 性能与渲染

- 本切片不改渲染管线、不新增装饰件/着色器/拾取权威；`SketchSolveView` 只喂 UI 文本/状态。
- 性能预算（计划）：hash projection O(定义大小) 且只在设计写/校验时计算；live resolver O(regions) 线性匹配；
  preview 不落盘、不分配 ID；不得在 hover/pick 热路径调用 solve/hash。
- 大模型/规模测试与视口性能不在本切片；若 R1-3 引入生产 solver 前端接线，再由 R3/性能切片给预算。
- 视觉基线：无新增视觉产物；既有草图曲线/尺寸/选择显示不变。

---

## 5. 跨仓影响与冻结/生成物

### 5.1 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | `RegionRef` 增加 `pin`（待批；`identity.ts` 的 `REF_KEYS`/serializer/parser 同步）；plane kind allowlist；`SketchSolveInput` 重命名；`SketchSolveResult` DOF 解耦；`SketchSolveView`；语义 hash projection/写校验；`previewSketchEdit` RPC 类型；`applySketchEdit` solve；命令级 idempotencyKey/expectedPlanDigest 由 R1-2 信封承载；create 请求 `planeRef`/`imprint` | **`SketchDefinitionV2` 形状不变；不做批量迁移**。`RegionRef.pin` 是 feature params 内的 additive 持久字段（旧行缺省=pinned 可读，新行需配对 backend）；`planeRef`/`imprint` 是 RPC 创建输入，持久效果落在既有 `plane.ref`/`externalRefs`；旧行 hash dual-verify | RPC 方法/字段 additive；`interfaceVersion` bump | build/typecheck/unit/contract + 6 freeze/bundle + 导入重复扫描 | 同批（不发布） |
| 私有 backend | RegionRef 单一 resolver + live/pinned；semantic/legacy hash 计算与验证；plane/face 解析 + imprint；preview handler；edit solve/idempotency；output 与 undo 同组 | 若需记录 hash 口径，优先“dual-verify”不新增列；如新增行/方面字段，必须配对 schema ADR/迁移/旧 fixture/回滚 | 消费 shared 新 DTO；不新增第二 RPC | 配对分支 build/定向/全量（类别级）；StandaloneDb 复现 | shared 之后、web 之前 |
| web | `FeatureDialog`/`sketch-v2-output-ui`/`sketch-v2-selection`/`useSketchSystem`/`SketchDialog`/e2e 更新为 live/pinned 与 planeRef/imprint；preview/solveView UI（若产品门开启） | 无 | 无 native | build/typecheck/unit；e2e 改写硬 pin 断言、不得 skip | 同一 train 原子切换；无 backend-only 可用窗口 |
| viewer | 面拾取映射到 canonical FaceRef 的路径（若 D-R13-3 选方案 1/3）；选择权威不变 | 无 | 无 | build/test | 同批 |
| editor | 无 | 无 | 无 | 无 | — |
| itwinjs-core | 无 | 无 | 无 | 无 | — |
| imodel-native | 无 | 无 | 无 | 无 | — |
| hub/DanQing | 无 | 无 | 无 | 无 | — |

- **版本兼容矩阵**：本切片为 additive/语义变更；旧 payload 在 shared parser 上按 `pin` 缺省=pinned 继续可读；
  旧 backend 不能安全执行新 live 语义，必须配对。新 live/pinned 行回滚到旧代码会因未知 `pin` 字段 fail-closed（不静默误读）。
- **配对 PR**：shared（producer）→ 私有 backend（consumer + resolver）→ viewer（若需）→ web；
  构建/合并顺序 backend 先于 web，但**激活必须同一 train 原子切换**，不存在旧 web + 新 backend
  的可用窗口；无 shared-only 合并。
- **发布顺序**：不发布；若将来发布，shared → backend → web 同 train 原子切换；
  `LubanRpcInterface 1.1.0` 不受影响。

### 5.2 冻结/生成物（实现 PR 同批）

| 产物 | 变化 | 操作 | CI |
|---|---|---|---|
| `modeling-contract-freeze.json` | `sketch-ir.ts`、`identity.ts`、`sketch-relations.ts` 导出/模块集变化（新增 projection/view/写校验、RegionRef 字段） | `node scripts/check-modeling-freeze.mjs --update`（A0 评审，不在 CI） | `--check` |
| `contract-freeze.json` | RPC 类导出面、`interfaceVersion`、`previewSketchEdit`、create 请求字段、edit solve/idempotency | 先 bump `interfaceVersion`，再 `node scripts/check-contract-freeze.mjs --update` | `--check` |
| `rpc-validator-freeze.json` | `v2-fields.ts` 拆分/重写；整模块哈希/模块集变化 | 拆分为多个 canonical 模块后 `--update`；A0 评审 | `--check` |
| `v1-freeze.json` | `v2AdditiveRpcMethods` 增 `previewSketchEdit`；legacy 方法/工具集不变 | 仅核对/必要时受控更新 | `--check` |
| `contract-bundle.json` | 上述哈希/版本 | `node scripts/generate-contract-bundle.mjs` 后 `check-contract-bundle --mode ci` | `--check` |
| `docs/api-specs/luban-rpc.json` | 新方法/字段/schema 名 | `scripts/generate-openapi.ts` 重生成 | 无 CI drift 门（人工核对） |
| `scripts/naming-allowlist-baseline.json` | `v2-fields.ts` 删除/拆分、`SolverNeutralSketchIR`/`solver-neutral-sketch-ir-v1` 收敛，预期净减少；新文件必须无代际名 | `node scripts/check-naming-allowlist.mjs --update --allow-increase "<reason>"`（仅当残留 wire 字符串导致单文件增加，reason 逐项列出） | `--check` |
| `INTERFACE-FREEZE-MATRIX.md` | 1.96/1.97 行、RegionRef pin 语义、solve 命名、`previewSketchEdit` | 人工更新，与 CCB 记录一致 | 文档索引检查 |
| `CONTRACT-CHANGE-BOARD.md` | 新 CCB 条目：契约面、版本、配对/回滚、证据状态 | 人工登记（Approved 不等于已实现/已发布） | 文档检查 |

**`v2-fields.ts` 拆分建议**（实现层，不是本 AIRR 已批准）：

- 删除 `v2-fields.ts` 文件名（代际路径名）并拆为 canonical 模块：
  `region-ref-fields.ts`（feature region/section/path 选择与 pin 模式）、`sketch-design-fields.ts`（design read/edit/create/solve/output state）、
  `feature-param-fields.ts`（extrude/revolve/boolean/hole/loft/sweep 的 canonical 参数字段）、`rpc-field-error.ts`（错误类/码）。
- **不保留 re-export shim**（P0-11 禁止兼容层）；全部 import 一次性切换；`rpc-validator-freeze` 的模块集随之更新。
- 风险：当前直接 import 说明符为 `index.ts`（barrel）+ 5 个 shared 测试；`LubanFeatureRpcInterface.ts`
  无直接 import（仅注释提及），web 无直接 import（仅注释/字符串）。拆分仍必须用 TS import 扫描清零，
  不得用 `export *` 隐藏循环依赖。
- **新错误码词表**：本文建议的 `rpc-v2/region-ref-pin-mode-required`、
  `sketch/design-hash-upgrade-required`、`sketch/plan-stale`、
  `sketch/shared-vertex-move-requires-all-owner-updates` 当前不存在。实现前必须由 CCB
  列入稳定码词表并纳入 freeze/rpc-validator；未获批准时改用已存在码，不得先编码后登记。

### 5.3 版本与 bump（建议）

- **单切片单 bump（按依赖顺序）**：R1-2 推荐 `1.96.0`；R1-3 依赖 R1-2，推荐 **`1.97.0`**
  （若 Owner 不采纳 R1-2 的 bump，则本切片不得宣称契约冻结，而不是回退到 1.95.0 假装未变）。
  同一切片内不二次 bump；`v2-fields` 拆分与 RegionRef/solve RPC 变更同属一个 train。
- `@luban-cad/shared` package.json 1.0.0 与 `interfaceVersion` 的版本语义仍未决（R1-1a 已登记）；
  本切片不单独发布/bump 包版本，除非 ARB 明确要求。
- 数值字段：`paramsVersion` 保持 1|2；`schemaVersion` 由 R1-2 `FeatureCommand` 承载（sketch payload 不另立）；
  `designHash` 正则保持；`refVersion:2` 保持；
  仅有 additive `pin`/`planeRef`/`imprint`/`solve`/`solveView`/`previewSketchEdit`；
  命令级 `idempotencyKey`/`expectedPlanDigest` 由 R1-2 FeatureCommand 承载。
- **不把工作树 bump 当冻结/发布**；CCB 记录 1.96/1.97 为未签工作树 train；
  1.93–1.95 已按 X-43 签署（QA/Legal excluded），1.95 已发布公开预览候选
  `backend-20261214-r1a`（Pre-release，非生产）。

---

## 6. 数据、事务与安全

- **事实源**：`SketchDefinitionV2` params 是设计事实；vertices 是 R1-3 之后的坐标语义权威；output/solve/view/frame/signature 是派生；
  RegionRef 不拥有几何，只引用 region。
- **schema/params**：目标不改 `SketchDefinitionV2` 形状；plane kind 从 plane 扩到 face 是 parser 语义扩展，不是新字段；
  完整 vertex-centric 删除实体坐标是后续 schema 变更（非本切片）。**`RegionRef.pin` 是 feature params 内的 additive 持久字段**：
  旧行缺省=pinned 可读、不迁移；新行带 `pin`，旧代码会 fail-closed（配对回滚窗口，见 §8）。`planeRef`/`imprint` 是创建 RPC 输入，
  不新增持久 params 字段；imprint 效果落在既有 `externalRefs`。旧行 hash 用 dual-verify 只读兼容；不批量迁移。
- **旧数据 fixture**：需要 X-41 旧草图 `.bim` 与旧口径 designHash 的旧设计行 fixture；公共仓缺 `.bim` 时由私有 fixture generator 生成，
  公共仓只登记类别级；不得写私有路径。
- **事务边界**：solve 在 `BriefcaseTxns` 之外；事务内 reparse/分配 ID/写 design/output/journal；
  一次 edit = 一个 `FeatureCommand` = 一个 `EditTxn`。**output 生成失败 → 整个 command 回滚/零写**，
  不产生 partial receipt；旧行已有的 `outputState failed/disabled` 只作为 legacy 只读状态，不作为新命令行为。
- **Undo/redo**：用户可见 undo 单位 = 一次草图写命令；设计+output+journal 同组于一个 `UndoGroup`；
  不做服务级第二 undo；autosave 不得清掉 undo 语义（R1-2/R2 继续负责）。
- **写租约/权限/限流**：commit 走标准 session/ACL/写租约/文档版本门；preview 只读 ACL 但
  `FeatureCommand.sessionId` 必填（同一会话/租约校验入口）；不新增权限模型/限流绕过。
  AI/Agent 与人工同权，必须走同一 FeatureOp/命令管道。
- **安全负例**：live ref 不允许跨 document/workspace；pinned 跨文档必须 fully pin；legacy 字段（bodyKey/nodeId/entityId/regionIndex/
  area/index/nearest）继续被 identity parser 拒绝；solved/solve/cache 字段继续被设计 parser 拒绝；未知 key 全部 fail-closed。
- **公开仓边界**：只写仓库相对路径与类别级 backend 行为；不写私有路径/SHA/源码/密钥/native 证据/客户数据。

---

## 7. 测试与证据计划

> 以下全部为**计划**；本 AIRR 未执行任何测试/构建/真栈。未执行必须写“未执行”，不得写 PASS。

1. **Parser 负例（shared unit）**
   - RegionRef：`pin` 缺失/未知值；live 缺 signature；pinned 缺 revision/designHash/signature；`paramsVersion:1` 消费 canonical output；
     legacy `regionIndex`/area/index/nearest；跨文档 live；scope 不匹配；duplicate regionId；mixed sketch/scope/revision/designHash。
   - plane/face：plane ref kind 非 plane/face；unpinned scope；face ref + 旧 `reference` 双形态；frame 非有限/非正交。
   - solve：over/failed 的 dof>0 新矩阵；unknown status `"conflict"`；failed 无 diagnostics；solved dof!=0；
     非有限 residual；solvedHash 篡改；modeling tolerance 混入。
   - edit：FeatureCommand 缺/重复 idempotencyKey；expectedPlanDigest 不匹配；stale base；
     SketchEditIntent 缺 baseDesignHash；sketch payload 自带 idempotencyKey（第二 key）被拒；
     solved/region 字段进设计；未知 key。
   - semantic hash golden：重命名/审计/迁移/`inference`/`resolvedFrame` 不变；
     nominal/role/owner/binding/plane ref/实体 geometry（含 point、perimeter circle 圆心、bezier/polyline
     控制点）变；solved 字段拒绝；指定数组排序/保序规则（bindings 保序）。
2. **契约/生成物**：`check-modeling-freeze`、`check-contract-freeze`、`check-rpc-validator-freeze`、`check-v1-freeze`、
   `check-contract-bundle --mode ci`、`check-naming-allowlist --check` 全绿；OpenAPI 重生成人工核对；TS 顶层导出重复扫描（RegionRef/PlaneRef/
   `SketchSolveInput`/`SketchSolveView` 唯一）。
3. **StandaloneDb 复现（私有 backend 配对，类别级）**
   - 建 `.bim`：sketch design rev1 + output + extrude feature（live ref 与 pinned ref 各一）。
   - 应用草图编辑（只改尺寸/拓扑不变）：live ref 应让 extrude 重算（体积按解析值）；
     pinned ref 不跟随，head 移动后 revision/designHash 不匹配 → stable stale fail-closed，不自动 re-pin。
   - 删除/分割 region：regionId 缺失/重复/签名变化 → 稳定 fault；lastHealthy 仅显示；零写。
   - stale base / preview / 幂等重放：零写帧、零 journal 变更。
   - 若未执行：写“未执行”，不得宣称 FZ-04 已修复。
4. **共享契约级下游重算模拟**：用 `matchSketchOutputRegionRef`/新 resolver 对合成的 rev1/rev2 `SketchOutput` 做 live/pinned 矩阵；
   断言 live 同 ID+signature 命中、pinned stale、缺失/歧义/签名不符 fail-closed。该测试不替代 StandaloneDb。
5. **零写负例**：`n3b-zero-write` 方法学（WS frame 捕获，`apps/web/e2e/n3b-zero-write.spec.ts:90-106`）扩展到：
   preview 无写帧；失败 edit 无写帧；idempotency replay 无写帧；read（getSketchDesign/getSketchV2Output）无写帧。
6. **X-41 旧文档只读回归**：X-41 旧草图文档打开、legacy 横幅/DTO、零 applyFeatureOp/save/push/undo、Hub changeset 0；
   `getSketchDesign` 不可用分支；不迁移。检查入 `.bim` fixture 若缺，登记为 known gap（R1-1a :359-366）。
7. **真栈 E2/E3（web）**：创建带 planeRef/faceRef 的草图（imprint enabled/disabled）；编辑尺寸驱动 extrude 重算；
   preview 零写；undo 一次同时撤销设计+output；冷重开保持 plane ref/RegionRef/solve；面引用冷重开。
   旧 e2e 的硬 pin 拒绝单元（`sketch-v2-create-extrude.spec.ts:37-51,1096-1108`）必须改写为 pinned 模式用例，
   live 模式新增重算用例；不得 skip/grepInvert。
   **旧 web result parser 兼容矩阵**：`solve`/`solvedHash`/`solveView` 是严格成功对象内的
   additive 字段；1.95 web 的严格 parser 可能拒收，必须由同 train 配对发布保证，不得声称旧 web
   可读新结果。测试覆盖“旧 web + 新 backend”被明确拒绝/不支持，而不是静默降级。
8. **独立评审/QA**：未参与实现的评审子代理 + 人类包/模块 owner；E2/E3 由 Q1/独立 runner 执行并签收；
   子代理评审不替代 Owner/CCB/ARB/QA 签字。
9. **Known-red 登记（不得用局部 smoke 抹平）**

| Known-red | 证据 | 本切片处理 |
|---|---|---|
| shared lint 8 个 main 既有错误 | AIRR-R1-1a §7 | 不新增；独立债务清理，不得删除断言 |
| 私有全量 5 个 native/kernel 失败（N9 save guard、sweep frame、twist NAPI×2、model-ir case） | AIRR-R1-1a §7（类别级） | 与本切片无关；不得算 R1-3 失败/通过 |
| face 草图持久面引用身份未验证 | `sketch-face-plane.spec.ts:31-35`（NOT RUN annotation） | 本切片试图闭合 A2；未闭合前不得宣称 |
| X-41 检查入 `.bim` 草图 fixture 缺失 | AIRR-R1-1a :359-366 | R1-3 接管；未补则写“未执行/缺口” |
| 生产 solver 未接线 | `sketch-ir.ts:9209-9219`；ADR-MAP-21 D-21.5 | 不宣称 solve/preview 产品可用 |
| 1.92 回滚对/2.0 发布不存在 | R0 §5 | 不发布；回滚仅代码/契约级 |
| 私有 backend resolver 与 shared matcher 顺序不一致 | FZ-04 C2 :779 | 本切片要求收敛；未收敛不得合并 |

---

## 8. 回滚与发布

- **rollout（必须原子配对）**：shared → 私有 backend → web 同 train、同 `interfaceVersion`
  配对发布；**新 backend + 旧 1.95 web 的组合不支持**（旧 web 的 feature ref 无 `pin`、edit 无
  命令级 idempotencyKey、result 不认 `solve`，会被新 parser fail-closed）。发布窗口必须保证
  web 与 backend 同批切换；不得让旧 web 在新 backend 上写。若必须滚动部署，需另立兼容窗
  （新 backend 临时接受缺 `pin`/缺 key 并解释为 pinned/服务端生成）并登记退出条件；R1-3
  不默认启用该双读/双写窗。
- **P0-11 兼容面**：旧 payload 缺 `pin` 按 pinned 只读、旧 designHash 行 dual-verify 读取，
  是 X-41 之外的新增只读兼容面。按 P0-11 必须登记例外（建议 **X-44：R1-3 legacy sketch
  ref/hash 只读兼容**），退出条件为 R1-5 或旧文档支持结束；未获例外则只能 strict-only，
  并明确旧文档不可编辑、仅按 X-41 只读。
- **回滚方式**：本切片按 shared 原子变更 + 配对 backend + web 同批；整体 revert（或按分支
  revert），`--update` 的 freeze/bundle/OpenAPI/naming baseline 同批回滚；后端配对分支成对回滚。
- **数据回滚**：无批量迁移/schema 写入；若实现选择 backend 行/方面字段记录 hash 口径，必须同时提供：
  旧 fixture 回归、additive 迁移、回滚脚本与双读窗口；否则不得采用该方案（推荐 dual-verify，无 schema 变更）。
- **新行回滚风险（覆盖全部新增字段）**：新写入可能携带 `pin`、face `planeRef`、
  语义 designHash、`solve`/`solveView`、新 error code；旧 shared/backend 会因 unknown key/
  hash 口径/严格 result 白名单 fail-closed（不静默误读）。**回滚必须在产生任何新行之前完成**；
  一旦产生新行，回滚后的旧代码不得编辑/解析它们；只能回到新代码只读，或由后续
  checkpoint/恢复 ADR 提供真实数据回滚。**R1-3 不定义 checkpoint/恢复契约，也不得声称
  “可用真实 checkpoint 恢复”**；未实现前，回滚仅限代码/契约级且必须在产生新行前完成。
  必须给出逐字段兼容矩阵（pin/face plane/designHash/solve），不得只写“按只读处理”。
- **发布**：本切片不发布、不 push、不打 tag；1.92 回滚对与 2.0 paired release 仍不存在。
  R1-3 的 1.97 工作树 train 只有在 shared/backend/web 配对 + 真栈 E2/E3 + 独立 QA 后才可谈发布。
- **开关**：`previewSketchEdit` 默认 off，由 `SKETCH_PREVIEW`（名称待 CCB）控制；RegionRef live 语义不建议长期 flag，
  应由单次 paired release 切换；任何过渡 flag 必须在 R1-5 删除，不得形成代际开关。
- **旧文档保底**：X-41 旧文档始终只读可读；旧口径 designHash 行通过 `Legacy*` 只读验证；不迁移、不重写。
- **发布**：不发布、不 push、不打 tag；1.92 回滚对与 2.0 paired release 仍“未建立”；R5 发布门另行取得。
  本 AIRR 不改变 Gate/Stage/能力账本。

---

## 9. 风险与阻断

| 风险/阻断 | 影响 | 处置 |
|---|---|---|
| **ADR-SK-01 与 AF-1 DB-04 冲突**：ADR-SK-01 :69 说 revision/designHash 仅溯源，AF-1 DB-04 :392-398 说 Phase 1 对 feature 消费做硬等值 pin | 决定 live 能否传播；实现会二选一 | Owner/ARB 裁决（D-R13-1/2）；在 ADR/冻结矩阵记录 supersede；未决前不实现硬 pin 变更 |
| **R1-2 未完成**：无 `FeatureCommand`/receipt/planDigest/journal/undo 底座 | preview/commit/undo 无法闭环 | R1-3 契约先行；产品闭环阻塞；不得另造第二命令/undo |
| **生产 solver 不可用** | solve/preview 无法产品化；DOF/view 只能 test double | 契约先行；A4/A5 以 shared contract 级证据为上限；不宣称产品 solve |
| **私有 backend 未配对** | RegionRef resolver/face/imprint/hash 无法验证；合并会破坏 consumer | 配对分支 build/定向/StandaloneDb 为合并前置；类别级报告 |
| **面引用来源缺失**：web 只有 legacy `nodeId/entityId` | A2 face 部分无法端到端 | D-R13-3 选择 canonical FaceRef 来源；未选择前只做 plane-ref |
| **旧 e2e 把硬 pin 当验收** | 直接改语义会使现有 spec 红 | 改写为 pinned 用例 + 新增 live 用例；不得 skip/放水；在 PR 说明行为变更 |
| **语义 hash 改变旧行验证** | 旧设计行可能被判 hash 错误或需惰性升级 | dual-verify + 旧口径只读 helper；D-R13-2 决定惰性升级/只读；golden/fixture 覆盖 |
| **旧行双存不一致** | 写时顶点/实体坐标一致性门可能拒绝编辑既有行 | 旧行读宽容、写时门 fail-closed；用旧 fixture 评估实际不一致率；提供稳定诊断与显式修复路径，不静默改旧行 |
| **P0-11 只读兼容面**：缺 `pin` 旧 payload 按 pinned、旧 hash dual-verify | 超出 X-41 的兼容读面，未登记即违反 P0-11 | D-R13-7 登记 X-44（退出 R1-5/旧文档支持结束）；未获例外则 strict-only、旧文档只读 |
| **旧 web + 新 backend 混跑** | 旧 web 缺 pin/key、result 不认 solve，严格 parser 拒绝 | 原子配对发布；不支持旧 web 写；不默认双读/双写窗 |
| **`v2-fields.ts` 拆分** | 大文件、freeze/rpc-validator/bundle/OpenAPI 漂移 | 同切片拆分 + 全量 import 清零 + A0 评审；不留 shim |
| **naming allowlist** | 文件搬迁/新字段可能被规则拦截 | 真去代际；新文件无 V1/V2/V3；`--update` 仅带 reason 且独立评审 |
| **X-41 fixture 缺失** | 无法宣称完整旧文档回归 | 私有 fixture generator 或公共脱敏 `.bim`；未补写“未执行” |
| **回滚窗口**：新 `pin`/`planeRef` 行旧代码不可读 | 回滚后编辑新行会 fail-closed | 文档化窗口；不伪造兼容；release 前置演练 |
| **Region ID 稳定性依赖 backend extractor/allocator** | live 传播可能仍失败 | R1-3 只定义契约；StandaloneDb 复现为证据门；不宣称 SK-02 完成 |
| **权限/许可**：无 native/ACIS 改动 | 无新增许可暴露 | solver 仍 solver-neutral；不接入未授权 ACIS/格式能力 |

---

## 10. 决策请求（Owner/ARB/CCB）

> 编号供评审逐条签署；本 AIRR 不预设批准。倾向建议仅供参考。

| ID | 决策 | 推荐 | 备选/后果 |
|---|---|---|---|
| **D-R13-1** | RegionRef 采用显式 `pin` 字段（取值 `"live"` / `"pinned"`）；旧 payload 缺省按 **legacy-pinned** 解释（只查 revision/signature，designHash 永不校验）；新写入必须显式；feature 写 parser 对缺省 fail-closed。live 必填 signature，revision/designHash 降为溯源；hard-pinned 三者全为硬 pin。 | **批准显式字段 + 旧 payload=legacy-pinned**（audit-safe，不静默改旧行语义） | (B) 旧 payload 缺省 live：FZ-04 立即对旧行生效，但属旧数据语义变更，需 CCB 明示；(C) 不加字段、以“缺 pin=live”隐含：旧代码可读性较好但判别不显式。 |
| **D-R13-2** | 语义 designHash allowlist（§4.4：排除显示名/`createdByOpId`/迁移/`nominalSource`/`resolvedFrame`/`resolutionState`/solved；包含顶点身份/owner/role/nominal/约束/平面 ref/实体标量参数）；旧 whole-definition hash 行采用 dual-verify，首次成功编辑惰性升级；不做批量迁移。 | **批准 allowlist + dual-verify + 惰性升级** | (B) 旧行只读直到显式升级命令（更严格，但阻断旧设计行编辑）；(C) 批量迁移（Owner 已说旧文档不迁移，拒绝）。同时确认 `origin.featureInstanceId` 排除、数组按 ID 排序。 |
| **D-R13-3** | 平面/面引用与 imprint：`SketchPlaneRefV2.ref` 允许 `plane` / `face`（mateConnector 是否允许）；`createSketchV2` additive `planeRef` + `imprint`；imprint 复用 `externalRefs`/`derivation:"project"` + projected entities，暂不新增 `"imprint"` 词条；面引用 canonical 来源从 (1) `resolveFaceRef` 返回 canonical FaceRef / (2) create 内部解析拾取句柄 / (3) 新只读 resolve 方法 中选一。 | **批准 `plane`/`face` + create additive + 方案 1（resolveFaceRef additive canonical FaceRef）** | 方案 2 客户端无法复验；方案 3 多一个 RPC；不扩展则 face 部分无法完成。mateConnector 若允许需定义 frame 生成规则。 |
| **D-R13-4** | 求解 DTO：`SolverNeutralSketchIR`→`SketchSolveInput`（版本串 `sketch-solve-input/1`）；over/failed 的 DOF 解耦；新增 `SketchSolveView`（派生）；`applySketchEdit` success 带 solve；稳定 reason 复用现有 `SketchDiagnosticCode`，不新增平行词表。 | **批准重命名 + DOF 解耦 + view + edit solve** | 不重命名则保留代际名，违反 P0-11；不解耦则 over/failed 无法表达混合状态；新增平行 reason 词表会增加第二词汇。 |
| **D-R13-5** | preview/幂等/undo 与 R1-2 边界：新增 `previewSketchEdit`（default off，零写，`FeatureCommand.sessionId` 必填）；`idempotencyKey`/`expectedPlanDigest` 只在 FeatureCommand，不在 sketch payload；preview/commit 共享 R1-2 `planDigest`（ID 创建 op 的 hash 仅 plan 级一致，不声称字节相等）；设计+output+journal 同一 `UndoGroup`，output 失败整体回滚。若 R1-2 未完成，R1-3 只冻结契约、不产品化。 | **批准契约先行 + R1-2 产品门** | 先产品化会造第二命令/undo，违反 P0-11/DR-3；不允许 preview 写 ID/journal；不允许 sketch payload 自带第二 key。 |
| **D-R13-6** | 版本/冻结/证据：按 R1-2=`1.96.0` 的依赖顺序，R1-3 单次 bump **`1.97.0`**（R1-2 未 bump 时本切片不得宣称冻结）；`v2-fields.ts` 拆分并删除旧路径（无 shim）；六个 freeze/bundle/OpenAPI/naming baseline 同批；X-41 检查入 `.bim` fixture 由私有 generator 或公共脱敏 fixture 补齐；web e2e 硬 pin 用例改写为 pinned/live 两套，不得 skip。 | **批准单 bump + 拆分 + 同批生成物 + e2e 改写** | 不 bump 则不能宣称契约变更；留 shim 违反 P0-11；不补 fixture 则 A7 只能写“未执行/缺口”。 |
| **D-R13-7** | rollout/P0-11：shared→backend→web 原子配对，新 backend+旧 1.95 web 不支持；旧 payload 缺 `pin` 按 pinned 只读与旧 hash dual-verify 登记为 **X-44** 只读兼容例外（退出 R1-5/旧文档支持结束）；不默认启用双读/双写窗；回滚必须在产生新行前完成；产生新行后旧代码只能保持只读，真实数据恢复需另立 checkpoint ADR | **批准原子配对 + X-44 登记 + 无默认兼容窗** | 不登记例外则违反 P0-11；滚动兼容窗会形成长期双读；无配对发布则旧 web 写会中断 |
| **D-R13-8** | ADR 协调：`SolverNeutralSketchIR→SketchSolveInput` 是 shared 类型改名（wire 不变）；若 ADR-SK-05 坚持 2.0 paired，则 R1-3 保留现名并不宣称单一命名，另立 2.0 改名；SK-06 的 `schemaVersion` 由 R1-2 `FeatureCommand.schemaVersion` 承载，不在 sketch payload 另立 | **批准 amend ADR-SK-05/06（或在 2.0 前保留现名）** | 不 amend 则与 ADR 冲突；在 sketch payload 另立 schemaVersion 会形成第二命令信封 |

**评审结论（截至起草日）**：

- 复用矩阵完成：是（本文 §3）。
- 跨仓影响明确：是（§5）；但面引用来源与 R1-2 依赖未闭合。
- P0 例外：**待登记 X-44**（legacy sketch ref/hash 只读兼容；D-R13-7），未登记前
  只能 strict-only；其他冲突项走 ADR amend/CCB。
- ADR：需要（SK-01..06、MAP-21 S-06、MAP-05/FT-07、FT-02、G2-07）。
- Owner/ARB/CCB 签字：**未签**。
- 结论：**Proposed / 未批准**；不得据此开工产品代码。

**最小必须裁决集（若时间有限，至少先答这 8 项）**：

1. D-R13-1：live/pinned 的 wire 表示与旧 payload 缺省语义。
2. D-R13-2：语义 hash allowlist + 旧 hash 行的 dual-verify/惰性升级是否允许。
3. D-R13-3：face ref 来源（resolveFaceRef canonical 返回 vs create 内部解析 vs 新 RPC）与 imprint 是否复用 `"project"`。
4. D-R13-4：`SketchSolveInput` 重命名与 over/failed DOF 解耦。
5. D-R13-5：preview/幂等/undo 是否严格以 R1-2 为门（推荐是）。
6. D-R13-6：按 R1-2=1.96.0 的顺序将本切片 bump 1.97.0，与 `v2-fields` 拆分/e2e 改写授权。
7. D-R13-7：原子配对 rollout、X-44 只读兼容例外与回滚窗口。
8. D-R13-8：ADR-SK-05/06 的 rename/schemaVersion 协调。

---

## 11. 不宣称

- 不宣称本 AIRR 已批准、已开工、已实现、已冻结或已发布。
- 不宣称 RegionRef live/pinned、面引用/imprint、语义 hash、solve view、preview、幂等/undo、下游重算中的任何一项已修复或已验证。
- 不宣称 FZ-04 已关闭、旧文档已迁移/已批准迁移、1.92 回滚对存在、2.0 paired release 已发生。
- 不宣称生产 solver/SolverCore 可用、能力账本 `supported/full`、任何 Gate/Stage 变化。
- 不宣称测试/构建/StandaloneDb/真栈已执行；本文件无 PASS、无测试计数、无产物。
- 不包含私有源码、私有路径、密钥、native 构建证据或客户数据。
- 不宣称任何既有 ADR/冻结决定已被本文件取代；supersede 必须由 ARB/CCB 另行记录。
