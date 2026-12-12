# AIRR FT-08 / S3：Web 草图 v2-only 产品路线（2026-12-12，复核修订）

> **状态：Owner 2026-12-12 指令（立即 v2-only）授权的实施 AIRR；独立复核 findings 已
> addressed（§12；最终确认后开工）；CCB-20261212-002 / X-40 / X-41。**
> **实现范围 = `luban-cad/apps/web` 产品路线 + web 测试 + 能力账本/文档；不改 shared wire。**
> 本 AIRR 不是接口冻结、不是 E2/E3 证据、不是发布、不是能力 `supported/full`。
> 真栈在当前配对产物缺失时**未执行**，只能给静态/单元证据。
>
> 依据：`ADR-FT-08-SINGLE-TRACK-V2-ONLY-2026-12-12.md`（含 2026-12-12 S3 范围澄清）、
> `CCB-20261212-002`、`OWNER-APPROVAL-2026-12-12.md` §10、`EXCEPTIONS.md` X-40/X-41。
> 目标架构：`FEATURE-TREE-ARCHITECTURE-2026-12-12.md`、`TECHNICAL-ARCHITECTURE-2026-12-12.md`。

---

## 1. 范围与非目标

**范围**

1. Web 产品路线切为 **SketchDesign v2-only**：新建/编辑只走 `createSketchV2` /
   `applySketchEdit`；v1 草图写入口统一 fail-closed。
2. 旧 v1 草图文档**全文档只读**：不仅草图写，`updateVariables`、特征
   `insert/update/delete/suppress/rename` 等 FeatureOp 写、`renameFeature/renameBody`
   与 v2 草图 create/edit/delete 均 fail-closed；只读打开、只读显示。
3. 无 v2 写路径的工具禁用或 fail-closed（保留 toolId 注册，避免 `v1-freeze` 工具集漂移）。
4. Web 端接线 v2 输出：特征对话框对 v2 草图使用 `getSketchV2Output` / `RegionRefV2` /
   `positionRefsV2`；无 v1 回退。后端 output/solver/undo/feature-consume gate 的启用、
   产品化与证据归 **S4**；S3 不宣称闭环。
5. `v1-freeze` 的既有 `twistExtrude` 漂移按 CCB/ARB X-40 记录的评审式 `--update`
   修正（1.89.0 列车已存在能力，非新增）；capability ledger 变更后刷新 contract bundle。
6. Web 测试、能力账本、文档同步。

**非目标**

- 不删除 V1 wire 方法/FeatureOp/字段（S5，paired backend + breaking/major）。
- 不改 shared RPC/DTO/schema、itwinjs-core、私有 backend 源码。
- 不迁移/不回填旧文档（P-18 A；X-41）。
- 不补齐 S4 的 v2 工具/实体/求解/输出/undo；这些工具在 S3 禁用。
- 不宣称 true-stack/e2e 通过；不宣称能力 `supported/full` 或发布。
- 不把直改工具（editor 直改 IPC）变成第二套 FeatureOp；**边删除（`deleteSubEntities`）
  经画布右键菜单可达，属模型写，必须按同一只读门禁用（见 §4.2/§4.3）**。
- Part Studio 的 rename/delete（容纳元数据，不改 params/几何）不在 S3 的“模型只读”
  承诺内；如后续要求也冻结，按同门扩展。

## 2. 复用矩阵与跨仓影响

| 需求 | 复用 | 不新建 |
|---|---|---|
| v2 读/写/创建/删除 | `sketch-v2-readsurface.ts`、`sketch-v2-editor.ts`、`sketch-v2-create.ts`、`sketch-v2-delete.ts`、`useSketchSystem.applyV2Edit` | 新草图 API/第二写通道 |
| v2 输出/面域 | `sketch-v2-output-ui.ts`、`getSketchV2Output`、`RegionRefV2`、`FeatureDialog`/`HoleDialog` 现有 v2 分支 | 第二套面域/选择 |
| 关系/画布拾取/尺寸 | `sketch-relations-v2-mode.ts`、`sketch-v2-canvas-pick.ts`、`sketch-v2-dimension-expression.ts`、`sketch-v2-driven-dimension.ts` | 新工具族 |
| 工具生命周期 | 现有 `Sketch.*` toolId/基类/ribbon 注册 | 第二套注册表/预览/undo |
| 选择 | `store.canvas.selection` + `internal/selection-authority.ts` | 新选择权威 |
| 事务/undo | 标准 `BriefcaseTxns` / `applySketchEdit` 单批 | 第二 undo |
| 旧数据读取 | `getSketch`/legacy adapter/`SketchRegionDto` | 迁移/回填 |
| 文档只读判定 | `readFeatureTreeEntryIdentity`（tree 行 v2 身份） | 新文档类型/schema |

| 跨仓影响 | 处理 |
|---|---|
| `@luban-cad/shared` | **不改**；`v1-freeze.json` 为评审式 manifest 更新 |
| 私有 `luban-backend` | 不改源码；要求 paired 1.92+ 与 §8 gates |
| `packages/viewer/editor` | 仅注释/工具可用性接缝；不改建模 API |
| `itwinjs-core` | 不改 |
| 版本/发布 | 需重建 web；发布仍被 paired backend/真栈阻塞 |

## 3. 路线开关（web 编译期，删除环境双轨）

| 开关 | S3 处理 |
|---|---|
| `VITE_SKETCH_V2_MODE` | 删除 env 读取，硬编码 `enforce`；删除 off/shadow 分支 |
| `VITE_SKETCH_V2_EDITOR` | 同上；`applySketchEdit` 唯一草图写 |
| `VITE_SKETCH_V2_OUTPUT_UI` | 硬编码 `enforce`；删除 FeatureDialog/HoleDialog off 回退 |
| `VITE_SKETCH_V2_RELATIONS` | 硬编码 `enforce`；mirror/pattern 走 v2 relation ops |
| `VITE_SKETCH_V2_CANVAS_PICK` | 硬编码 `enforce` |
| `VITE_SKETCH_V2_DIMENSION_EXPRESSIONS` | 硬编码 `enforce` |
| `VITE_SKETCH_V2_DRIVEN_DIMENSIONS` | 硬编码 `enforce` |
| `VITE_SKETCH_V2_EXTEND_ENDPOINT_MERGE` | **固定 off**（SK-C13 配对前不启用；S4 处理） |
| `VITE_SKETCH_V2_MIGRATION_UI` | **固定 off 并移除入口**（P-18 A） |
| `VITE_RPC_V2_WRITE_MODE` | **不变**（特征参数 v2 信封不在 S3；不破坏现有 feature 创建） |

- Dockerfile 删除 `VITE_SKETCH_V2_MODE` ARG/ENV/LABEL；其余 sketch 开关本就不在 Docker。
- 所有 `VITE_*` 都是 build-time；切换需重建 web 镜像，回滚=代码回退+重建。

## 4. 写路径关闭（文档级单一 choke point）

### 4.1 旧文档判定（唯一谓词）

`legacyDocumentReadOnly = tree 中存在 `featureType === 'sketch'` 且
`readFeatureTreeEntryIdentity(row).kind !== 'v2'` 的行`。

- `getFeatureTree` 读面未就绪/失败/loading → 写入口 fail-closed（不得猜白名单）。
- 文档内任一 legacy 草图 → **全文档只读**；全部草图均为 v2（或无草图）→ 可写。
- 不迁移/不回填；不提供“解除只读”开关。

### 4.2 中央守卫与稳定码

在 `useFeatureSystem` 的 `applyOp` / `applyOps` / `previewOp` / `renameFeature` /
`renameBody` / `applySketchEdit` / `createSketchV2` / `deleteSketchV2` 统一前置
`legacyDocumentReadOnly` 判定；在 `useSketchSystem.applyUpdate` /
`applyConstraintValue` 同时 fail-closed。任何漏改 UI 分支也写不进去。

| 稳定码 | 用途 |
|---|---|
| `web-sketch-v2/legacy-document-read-only` | 旧 v1 文档的任何模型写（路径 `op:<kind>` / `sketch:<id>` / `subentity:delete`） |
| `web-sketch-v2/v1-write-disabled` | 非旧文档上的 v1 草图写入口 |
| `web-sketch-v2/legacy-write-blocked` | 对 v2 design 行误用 v1 通道 |
| `web-sketch-v2-output/legacy-sketch-read-only` | 特征对话框选中旧草图：只读，不提交 |
| `web-sketch-v2-create/transport-failed` | v2 创建通道缺失：零写，不回落 `insertSketch`（复用既有码） |

`tool:<toolId>` / `op:<kind>` 路径格式在单测中钉死。直改工具若经命令搜索可达，
在 web 命令层按同一只读门禁用并给同一稳定码；不新增第二建模通道。

### 4.3 入口处理

| 入口 | 处理 |
|---|---|
| `SketchDialog` 新建/待删除 | 只走 `createSketchV2`/`deleteSketchV2`；删除 legacy `insertSketch`/`deleteSketch` 分支与 `applyOp` 回落 |
| `useSketchSystem.applyUpdate/applyConstraintValue` | 无条件 fail-closed（v2 行用 legacy-write-blocked） |
| `PartStudioSidebar` 粘贴/删除 | 禁用；旧行删除 fail-closed |
| `SketchValuePopup` v1 回退 | 删除；无 v2 candidate 时 fail-closed |
| `SketchCreateTool` v1 提交 | 删除；无 `v2CommitKind` 的工具 fail-closed |
| 树编辑入口 | 旧 sketch → 只读画布 + banner；不打开 v1 编辑对话框 |
| 画布 drag/delete/construction/paste/constraint/dimension/Use | `legacyReadOnly` 时不挂载，或命中守卫；**construction toggle 无 v2 写路径，禁用** |
| 画布右键边删除 `handleDeleteSubEntity` → `EditTools.startCommand` + `deleteSubEntities` | 旧文档：菜单项禁用 + handler 守卫（`legacy-document-read-only @ subentity:delete`），零 IPC |
| 变量表 `updateVariables` | 经 `applyOp` 被文档级守卫拦截 |
| 特征 `insert/update/delete/suppress` | 经 `applyOp/applyOps` 被拦截 |
| `renameFeature/renameBody` | 独立 RPC，同一守卫 |
| 特征对话框（v1 参数编辑） | 旧文档只读；v2 草图特征按 v2 身份/`hasV2Declaration` 放行，禁止把 v2 refs 剥成 v1 载荷 |
| 剪贴板/DXF/Use/Transform/Pattern v1 | 禁用并显示 guidance |

## 5. 旧文档只读（保留读路径）

- 唯一分类器：`getSketchDesign` + `classifySketchV2DesignRead`；`sketch/not-v2` /
  `sketch/migration-required` = legacy 只读；其他不可用/非法 fail-closed。
- 保留 `getSketch`、`getFeatureTree`、legacy regions 显示；不参与新写/新消费。
- UI：文档级 `data-testid="document-readonly-banner"` + `sketch-readonly-banner`；
  树行标记；旧草图双击进入只读画布。
- 不提供迁移/回填 UI；`SketchV2MigrationDialog` 入口不可达。

## 6. 特征消费（web 接线；S4 产品化）

- 新特征：v2 草图 → `getSketchV2Output` + `RegionRefV2` / `positionRefsV2`；输出 RPC
  不可用/未解算/不合格 → fail-closed，无 v1 回退。
- 旧草图：FeatureDialog/HoleDialog 可只读显示已存参数，但禁用确认/预览并显示
  `web-sketch-v2-output/legacy-sketch-read-only`；不生成/提交 `regions`/`regionIndex`/
  `pointIds`/`vertexRefs`。
- 既有 v1 参数特征的编辑：旧文档只读；v2 文档内的 v2 声明特征按
  `hasV2Declaration`/身份放行；无法映射的 fail-closed（不迁移）。
- **S3 不宣称** output undo/feature-consume 闭环；`SKETCH_V2_OUTPUT_UNDO_GROUP` 仍为
  后端门；S4 完成 backend 启用/证据。

## 7. 工具禁用（逐命令，不用共享 `sketch` capability）

所有 sketch ribbon 条目默认共享 capability `sketch`；**不得**把 `sketch` 整体置 gated。
S3 使用显式 **disabled command set**（ribbon 渲染禁用 + `onPostInstall` fail-closed +
guidance/i18n），为每个禁用项建立独立 capability/guidance 键：

- `Sketch.Offset`、`Sketch.Slot`、`Sketch.Fillet`、`Sketch.Chamfer`、
  `Sketch.Constraint.Pierce`、`Sketch.Midline`、`Sketch.Bezier`；
- 命令 `sketchUse`、`sketchTransform`、`sketchInsertDxf`、剪贴板复制/粘贴；
- **construction toggle**（无 v2 `entityClass` 写路径）；
- `Sketch.FitSpline`/`Sketch.Constraint.Normal` 保持未注册；text/image 保持既有 gated。

保留（有 v2 写路径）：Line、Rectangle/Center/Aligned、Circle/Center/Perimeter、
Arc3Point/Center/Tangent、Polygon、Spline、Point、Conic（既有 gated）、Dimension
四件套、11 个基本约束、Trim/Extend/Split、Mirror/Linear/Circular Pattern、v2 删除/拖拽。

- **不 unregister**：避免改动 `v1-freeze` 的 39 registered toolIds；S5 再处理。
- 能力账本：增加逐命令 overrides/键（按 ledger 生成器登记），不得用共享 `sketch` 行
  代替；**`gated` 按 `STATUS-DEFINITIONS.md` 仅表示“入口可见但未实现”**；实现存在但
  产品禁用/无 v2 写路径的工具标 `partial` 并在 `missing[]` 写“v2 write path (S4)”；
  不得保留 `full/available`。
- ledger 变更后刷新 `docs/contracts/contract-bundle.json`（bundle 哈希包含 ledger）。

## 8. 后端 gates（私有仓，S3 不修改）

必须由 paired backend 显式开启（否则 web fail-closed）：

`RPC_SKETCH_V2_MODE=enforce`、`SKETCH_V2_CREATE=on`、`SKETCH_V2_DELETE=on`、
`SKETCH_V2_OUTPUT_RPC=on`、`SKETCH_V2_OUTPUT_MODE=enforce`（解算输出）、
`SKETCH_V2_FEATURE_CONSUME=on`、`SKETCH_V2_DIMENSION_EXPRESSION=enforce`、
`SKETCH_V2_SOLVER_MODE=worker`、`SKETCH_V2_SHARED_VERTEX_REGIONS=enforce`、
`SKETCH_OUTPUT_RECORD_V105_ENABLED=true`、`RPC_V2_FIELDS_MODE=enforce`。

不宣称/保持关闭：`SKETCH_V2_OUTPUT_UNDO_GROUP`（不宣称）、`SKETCH_V2_MIGRATION_RPC=off`；
SK-C13 合并保持 off（S3 固定 `EXTEND_ENDPOINT_MERGE=off`）。RPC 必须 1.92 配对。

## 9. 测试与证据

**单元/静态（必须执行）**

- gate resolver 测试改为硬编码常量；删除 off/shadow 分支测试。
- `useSketchSystem`：v1 写全部返回稳定码；旧读仍可用；v2 写仍走 `applySketchEdit`。
- `useFeatureSystem`：旧文档 `applyOp/applyOps/previewOp/rename*` 全部零 RPC；
  新 v2 文档可写；`updateVariables` 被拦截；路径格式 `op:<kind>`/`sketch:<id>` 钉死。
- 文档只读谓词表示测试：v2 sketch row（`paramsVersion:2`）→ 文档可写；legacy sketch
  row → 文档只读；`getFeatureTree` 未就绪/失败 → 写 fail-closed。
- 画布边删除：旧文档菜单禁用 + handler 零 `deleteSubEntities` IPC；**tree loading/error
  未就绪也 fail-closed**（PartStudioCanvas 需接收 loading/error 或计算好的
  `legacyDocumentReadOnly`）；可写文档保留。
- S4 真栈验证项：`getFeatureTree` 对 v2 sketch 行返回 `paramsVersion:2` 的后端投影
  （S3 只能钉 UI 表示；真栈未执行）。
- `SketchDialog`、`Sidebar`、`FeatureTree`、`Canvas`、`ValuePopup`、`FeatureDialog`、
  `HoleDialog`：旧读只读、v2 写入、无 v1 回落、construction 禁用。
- 禁用工具：capability/ribbon/guidance 测试；工具逻辑测试保留为 S4 素材。
- 以下既有 off/shadow 测试需改写或按“not executed”登记：
  `sketch-v1-to-v2-migration.spec.ts`/`playwright.sketch-v1-to-v2-migration.config.ts`
  （migration off）、`playwright.sketch-v2-display.config.ts`（editor off 场景）、
  `playwright.sketch-v2-trim-split.config.ts`（extend merge off）、
  14 个 stub `VITE_SKETCH_V2_*` 的单测文件。
- `shared` 不变；web typecheck/lint/unit；`typecheck:e2e`；freeze/bundle 检查。
- `v1-freeze`：CCB/ARB X-40 记录的评审式 `--update` 修正 `twistExtrude`（1.89.0 列车
  已存在）；CI 不跑 `--update`。

**E2E**

- `vs0-v1-loop.spec.ts` 是 v1-only 基线，S3 重写为 v2 流程或退役；VS-0 证据记录追加
  “已被 FT-08 取代，不得作为 v2 证据”注记。
- 产品 UI 的 v1 草图 spec 改写为 v2 读/形状；无 v2 路径的工具 spec 改写为 gated 断言
  或删除。
- 纯 RPC 旧 fixture spec 可保留为 **legacy wire 回归**，头注明确“非产品路线证据”。
- 禁止用 `skip/fixme/grepInvert` 掩盖失败；**真栈 e2e 未执行**，证据写“未执行”。

**能力账本/发布**

- 禁用工具按 §7 映射：`gated` 仅未实现；实现但产品禁用/无 v2 写路径标 `partial` +
  `missing[]="v2 write path (S4)"`；不得保留 `full/available`。
- 重新生成 ledger/overrides 与 contract bundle；同 PR 更新 `docs/README`。

## 10. 提交顺序与回滚

1. `chore(contract): refresh v1-freeze for existing twistExtrude`（CCB/ARB X-40 记录）
2. `feat(web): compile sketch v2 as the only product route`
3. `feat(web)!: fail closed all writes on legacy v1 documents`
4. `feat(web)!: disable sketch tools without a v2 write path`
5. `feat(web): consume only v2 sketch output in feature dialogs`
6. `test(web): rewrite v2 product-route e2e and label legacy wire`
7. `docs(parity): record S3 capability downgrade, bundle refresh, static evidence`

- 每个提交可构建；提交 2 与 3 不得单独发布（中间态可能无可写草图路径）。
- 回滚=整切片代码 revert + 重建 web；无数据迁移。**一旦产生 v2-only 文档，旧 v1
  build 不能读取；回滚到 v1 需要迁移/恢复或 paired backend 回滚 + ADR/CCB，不是简单
  revert。** Docker 回滚=重建上一 web 镜像；无 backend 变更。

## 11. 风险

| 风险 | 处置 |
|---|---|
| 旧 v1 文档全文档不可编辑 | Owner 已接受（X-41）；文档级只读 banner/tree 标记 |
| 工具能力回退 | 逐命令 capability 降级 + S4 AIRR；不隐藏 |
| backend gates 缺失导致产品不可用 | 预期；发布门要求 paired 1.92 + gates；错误码清晰 |
| e2e 迁移量大 | 分类重写/退役；legacy wire 回归标注；不伪造 PASS |
| 无 dev 双轨 | 回滚=代码 revert+重建，ADR 不允许产品双轨 |
| v2 数据回滚 | 需迁移/恢复/paired backend 回滚；不是简单 revert |
| 特征参数 v1 编辑无法映射 | fail-closed；迁移不在本期 |

## 12. 复核关闭记录（独立技术复核，2026-12-12）

| 编号 | 发现 | 处置 |
|---|---|---|
| B1 | ADR 要求 output/feature-consume 保持到 S4，AIRR 却硬切 | ADR 范围澄清：S3 web 接线、S4 backend 启用/证据；本 AIRR §1/§6/§9 同步 |
| B2 | 旧文档只读未覆盖 variables/feature ops/rename/边删除 | §4 文档级守卫 + 稳定码；`applyOp/applyOps/previewOp/rename*` + `deleteSubEntities` 全覆盖 |
| H3 | backend gate 列表不完整/值错误 | §8 补齐 11 项（含 `RPC_V2_FIELDS_MODE`/solver/shared-vertex/output-record；expression=enforce） |
| H4 | 共享 `sketch` capability 不等于逐命令禁用；construction 缺失 | §7 显式 disabled set + 逐命令 guidance；construction 禁用 |
| H5 | v1-freeze 变更缺治理依据 | §10 提交 1 + CCB/ARB X-40 记录；说明 1.89.0 已存在能力 |
| M6 | 能力账本降级不具体 | §7 逐命令 overrides/键、gated/partial 定义 |
| M7 | bundle 未刷新 | §7/§9/§10 增加 contract bundle 刷新 |
| M8 | 测试清单缺 migration/display/trim-split/单测 | §9 列明改写/退役/“未执行” |
| M9 | v2 数据回滚风险 | §10/§11 写明 |
| M10 | v1 参数特征编辑谓词未定义 | §6 `hasV2Declaration`/身份；无法映射 fail-closed |
| M11 | AIRR 状态/验收/跨仓表缺失 | 本版增加状态、§2 跨仓表、§9 静态门 |
| L | 错误码重叠/路径格式/1.88 vs 1.89/VS-0 | 复用 `transport-failed`、路径格式单测钉死、1.89.0、VS-0 注记 |
| 复核 2 | ADR §3 剩余“S3 fail-closed”行 | 已改为 S3 web 接线 / S4 后端启用与证据 |
| 复核 2 | 边删除绕过守门 | §4.2/§4.3 菜单禁用 + handler 守卫 + 单测 |
| 复核 3-6 | PS 生命周期/谓词测试/能力状态/§12 措辞 | §1 明确 PS 元数据不在承诺内；§9 谓词测试；§7 按 STATUS-DEFINITIONS；§12 改为 addressed |
| 复核终 | 边删除 not-ready 传递/S4 后端投影验证/OUTPUT_MODE 值/状态措辞 | §4.3/§9 已补 not-ready 与 S4 验证项；§8 `OUTPUT_MODE=enforce`；§9 状态映射修正 |

## 13. 不宣称

- 不宣称 v2 已完成、S3 已可运行、旧文档已迁移、特征闭环/undo 已通、true-stack/e2e
  通过、能力 `supported/full`、接口冻结或 release。
- 不包含私有源码/native 证据/密钥；真栈未执行即写“未执行”。
