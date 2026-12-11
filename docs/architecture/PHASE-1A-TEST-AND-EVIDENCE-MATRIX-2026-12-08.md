# Phase 1-A 测试与证据矩阵（E0–E6，2026-12-08）

> 状态：**Proposed test plan；不是证据、不是 Gate、不是冻结、不是实现授权、不是排期承诺。**
> 依据：`docs/DEVELOPMENT-RULES.md`（P1-06、DoD、P0-10）、
> `docs/architecture/PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`、
> `docs/architecture/AIRR-P1A-EVIDENCE-SCALE-2026-12-08.md`、
> `docs/architecture/PHASE-1-ONSHAPE-PARITY-MATRIX-2026-12-08.md` §1.4（E0–E6 权威定义）、
> `docs/parity/STATUS-DEFINITIONS.md`、
> `docs/parity/ONSHAPE-1TO1-EVIDENCE-PLAN-2026-12-08.md`、
> `docs/parity/phase1-parity-matrix.json`（145 行，只读）。
> 基线事实：W0-A 草图 70 行中 **reviewed=5（SK-C13/C20/K10/K14/K15）、
> not-collected=65、accepted=0**；全矩阵 145 行 **reviewed=5 / not-collected=140 /
> accepted=0**。`reviewed` 不等于 `accepted`；当前**没有任何行可判 `F`**。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release。**

---

## 0. 目的、边界与使用方式

### 0.1 目的

把 P1-A 各 AIRR/backlog 中“单元 + StandaloneDb/契约 + 真栈 e2e + 失败/undo/冷开/
迁移/性能”的要求，落成**可执行、可复核、可拒绝**的测试矩阵：

1. 每个 WP 的最低必测用例、测试类型、现有套件映射与缺口；
2. E0–E6 的定义与使用规则（引用现有权威，不新造等级）；
3. 按矩阵家族（草图创建/编辑/约束/尺寸/诊断/特征/树/UI）的验收测试类型与
   Onshape live 证据对应；
4. 完成判据与关键不变量（preview 零写、commit 失败零变更、一组一 undo、
   0 silent retarget 等）的可测方法；
5. 公开仓真实存在的测试/校验命令，以及建议的 gate 脚本（本次不创建、不改 CI）。

### 0.2 边界

- 本文**不是已通过证据**：它只定义“怎么测、测到什么算够”。任何 WP 的
  `F/完成/产品启用`仍须真实证据 + Owner/ARB 签字。
- 本文不改变任何产品代码、schema、RPC、CI 或 Gate；不 commit/push/release。
- 本文不把现有 Airr 的 Draft/Pending 状态当作批准；AIRR/ADR 未批准前不得开工。
- 本文不把 FreeCAD 的默认值/交互/错误文本当证据；Onshape live 是唯一 UI/行为 oracle。
- 公开仓不放原始 DOM/截图/DXF/逐 body oracle/私有路径；原始证据留私有仓，公共仓
  只放脱敏指针与状态（`ONSHAPE-1TO1-EVIDENCE-PLAN` §5/§13）。

### 0.3 W0 基线（2026-12-08 读取；用于判定“能否 F”）

| 家族 | 矩阵行 | reviewed | not-collected | accepted | 备注 |
|---|---:|---:|---:|---:|---|
| 草图创建 | SK-C01..C21（21） | 2 | 19 | 0 | C13/C20 reviewed，无第二人复核 |
| 草图编辑 | SK-E01..E10（10） | 0 | 10 | 0 | — |
| 草图约束 | SK-K01..K18（18） | 3 | 15 | 0 | K10/K14/K15 reviewed |
| 草图尺寸 | SK-D01..D10（10） | 0 | 10 | 0 | — |
| 草图诊断 | SK-G01..G11（11） | 0 | 11 | 0 | — |
| 特征 | F-1..F-17（53） | 0 | 53 | 0 | W0-B checklist 已生成，未采集 |
| 特征树 | FT-01..FT-12（12） | 0 | 12 | 0 | W0-C |
| UI 框架 | UI-01..UI-10（10） | 0 | 10 | 0 | W0-C |
| **合计** | **145** | **5** | **140** | **0** | — |

> 结论：**当前 0 accepted ⇒ 任一 P1-A 行都不能标 `F`**。reviewed 只能用于设计与
> 实现参考；只有 accepted 才能作为验收 oracle（证据计划 §4/§9）。
> `phase1-parity-matrix.json` 是**规划矩阵/生成物**，不是能力账本；能力状态以
> `capability-ledger.json` 与 `STATUS-DEFINITIONS` 为准。

---

## 1. E0–E6：定义、证据等级与使用规则

### 1.1 权威定义（逐字引用 `PHASE-1-ONSHAPE-PARITY-MATRIX-2026-12-08.md` §1.4）

| 码 | 证据（原文） | 本仓可落地的测试类型 |
|---|---|---|
| `E0` | 契约/严格 parser/版本/迁移/旧 fixture | shared 契约/parser/validator/version-gate 单测；Feature Manifest 生成校验；旧 fixture 文件/清单 |
| `E1` | 单元 + StandaloneDb/契约 | shared/editor/viewer/web 单测（web 为 jsdom）+ 私有 backend StandaloneDb 集成 |
| `E2` | 真栈 e2e（真实 web + MS + iModel + native） | Playwright + 真实 `:5300` web + `:5401` MS + Hub + native；或专用隔离栈 runner |
| `E3` | Onshape live/DOM/截图/行为逐项 1:1 对齐（UI + 交互 + 默认值/禁用态） | W0-A/W0-B/W0-C 的 `OS-*` 证据；第二人复核后 accepted |
| `E4` | 几何 oracle：逐 body volume/centroid/bbox/实体数 | 质量属性/逐 body 配对/草图 DOF/status/region 面积/嵌套/实体数 |
| `E5` | 失败零写/undo/redo/push/冷重开/跨 scope | ECSql before/after diff、WS/HTTP 帧、undo/redo、push+重开、MS 进程重启 |
| `E6` | 规模/性能：200/1000 特征、大草图 p50/p95 | 冷开/重建/编辑基准；1k 实体/5k 约束草图求解/诊断基准 |

矩阵的完成规则（§1.4 注）：

- 一行标 `F` 通常需 **E0–E5**；几何行加 **E4**；UI/交互行加 **E3**；性能敏感行加 **E6**。
- 只有 E1/E2 的 default-off 切片标 **`S`**，不标 `F`。
- **FreeCAD 行为/默认值/UI 不能替代 E3/E4**；FreeCAD 只用于实现参考。

### 1.2 与开发规则四级测试口径的对应

`DEVELOPMENT-RULES.md` P1-06 的四级是：纯单元 / StandaloneDb 集成 / 真栈 e2e /
视觉性能。与 E 码的关系：

- E0/E1 吸收“纯单元 + 契约 + StandaloneDb 集成”；
- E2 吸收“真栈 e2e”；
- E3 是 Owner 2026-12-08 追加的 **Onshape live 1:1 oracle**，不能由 E2 代替；
- E4 是几何/草图 oracle（真正的结果正确性）；
- E5 是失败/事务/持久化边界；
- E6 吸收“视觉性能”。

> 重要：`AIRR-P1A-EVIDENCE-SCALE-2026-12-08.md` §1.2 的 `E1..E9` 是**验收项编号**，
> 不是证据等级。证据等级一律以本节 E0–E6 为准，避免同名混淆。

### 1.3 E0–E6 的使用纪律

1. **E1 不能由 jsdom/组件测试单独满足**：任何触碰 iModel/RPC/native/schema/工具事务
   的改动，E1 中的 StandaloneDb 部分必须由真实数据库/事务测试补足（P1-06）。
2. **E2 不能由纯函数 Playwright 文件冒充**：`e2e/examples/replay/` 下部分 spec
   只 import 纯函数、无浏览器/栈（如 edge/region/multi-body resolver）；它们属于
   E0/E1，不是 E2。
3. **E3 不能由 `examples/live/*` 冒充**：这些 spec 是在玄镜真栈重放 Onshape 示例并
   比对几何，不是 Onshape live UI 采集；它们可支撑 E2/E4，不支撑 E3。
4. **E4 必须逐 body 配对**：体积相对误差 ≤0.5%（难例 ≤1% 且不得标 strict）、
   质心各轴 ≤0.05 mm 或 bbox 对角 0.01%、多 body 按 volume+centroid 一一配对，
   禁止用总体积替代（`STATUS-DEFINITIONS` §2.1）。
5. **E5 的失败零写必须可观测**：ECSql before/after、事务数、WS/HTTP 帧、ID 高水位、
   OpLog/CommandJournal、briefcase 文件哈希至少一种可复核方式；不能只断言 UI toast。
6. **E6 的数值待 Owner 批准**：PB-SK/AT-12 仍 Pending；未批准的阈值只能记录基线，
   不得写成“已达标”。现有 `scripts/bench` 测的是 **200/1000 changeset 冷开**，
   不等于 200/1000 特征重建；两者必须分开登记。

---

## 2. 测试类型与公开仓套件目录

### 2.1 测试类型码

> 以下码只是本文计划用的测试类型简写，不替代 `STATUS-DEFINITIONS` 的能力状态词
> （`full/partial/gated/...`）或 §1 的 E0–E6 证据等级。

| 码 | 含义 | 最低判定 |
|---|---|---|
| `UT` | 单元测试 | 纯逻辑/组件；web 组件为 jsdom，不能单独宣称完成 |
| `CT` | 契约/严格 parser/版本/迁移/旧 fixture | shared 契约测试、freeze 校验、manifest golden |
| `SD` | StandaloneDb / 事务内持久化集成 | 真实 iModel + BIS 事务；**公开仓目前无产品 StandaloneDb harness，由私有 backend 提供** |
| `TS` | 真栈 e2e | 真实 web + MS + iModel + native；隔离栈优先 |
| `FZ` | 失败零写/失败 receipt | ECSql/帧/ID/事务 before-after 证明零变更 |
| `UN` | undo/redo/操作组 | 一组一 undo、redo 对称、失败不半成功 |
| `CO` | push/冷重开/进程重启 | push 后整开重读；MS 进程重启后重读 |
| `MG` | 迁移/dual-read/回滚 | 旧 fixture、未知版本拒绝、映射歧义 fail-closed |
| `PF` | 性能/规模 | 200/1000 特征、1k/5k 草图 p50/p95；数值待批 |

### 2.2 公开仓现有套件（真实路径）

**Shared 单元/契约**（`luban-cad/packages/shared/src/`）：

| 套件 ID | 文件 | 主要覆盖 |
|---|---|---|
| U-ID | `modeling/identity.test.ts`、`modeling/identity-v2.test.ts` | 不透明 ID/RefScope/四态解析/legacy 分类/不复用/TopologyBinding |
| U-NAM | `modeling/naming-service.test.ts` | 分配/账本/area flip 拒绝/删除 tombstone/split-merge/签名碰撞/undo 高水位/迁移型/冷序列化 |
| U-SKETCH-IR | `modeling/sketch-ir.test.ts` | 13 实体 kind/约束 catalog/profile/链/文本 glyph/求解结果/Output/绑定/legacy 迁移/规范化 |
| U-SKETCH-V2 | `modeling/sketch-v2.test.ts` | SketchDefinitionV2/共享顶点/外部引用/legacySolvedSnapshot/SolverNeutral IR/RegionRef matcher/写者门/Tolerance |
| U-SKETCH-RPC | `rpc/sketch-v2-rpc.test.ts` | v1.89 sketch v2 RPC/严格请求/基点/读结果/写结果/designHash |
| U-RPC | `rpc/LubanFeatureRpcInterface.test.ts`、`rpc/LubanRpcInterface.test.ts` | Feature/legacy RPC 契约与版本历史 |
| U-RPC-V2 | `rpc/v2-fields.test.ts` | FeatureTreeEntry/BodyRef/params 声明/faceRefs v2 |
| U-HIST | `modeling/history-contract.test.ts`、`modeling/history-storage-mapping.test.ts`、`modeling/output-revision-leaf.test.ts` | HistoryRow 9 类/5 态/OutputRef/单生产者/存储映射/叶依赖 |
| U-EXEC | `modeling/feature-executor.test.ts` | 有序历史/脏闭包/preview=commit/rollback/suppression 参考模型（**仅参考，不可生产依赖**） |
| U-FEAT | `modeling/feature.test.ts`、`modeling/gs-feature-spi.test.ts` | FeatureDefinition/Instance/OpDefinition/GSP-P0 21 类型/digest/unsupported |
| U-PARAMS | `modeling/params.test.ts`、`params-envelope.test.ts`、`param-eval.test.ts`、`expression-v2.test.ts` | 单位/公差/表达式/ParamsEnvelope/digest/未批准形状 fail-closed |
| U-VER | `modeling/version-gate.test.ts` | 契约版本/混合版本写门/读门/capability handshake |
| U-WS | `modeling/workspace.test.ts`、`config.test.ts`、`metadata.test.ts` | typed workspace/LubanTab/TabDirectory/SelectionRef/config identity/OutputRef/BOM/PMI |
| U-QUERY | `modeling/query*.test.ts`、`reference-target.test.ts` | Query/引用解析/RefScope 边界 |
| U-PDM | `modeling/pdm.test.ts` | 版本/引用/Where Used 相关契约 |
| U-SEC | `modeling/security.test.ts` | 租约/ACL/安全边界 |

**Web 单元（jsdom，`luban-cad/apps/web/src/modules/part-studio/test/`）**：

| 套件 ID | 代表文件 | 主要覆盖 |
|---|---|---|
| U-WEB-SKETCH | `SketchCreateTool.test.ts`、`SketchAddConstraintTool.test.ts`、`SketchAddDimensionTool.test.ts`、`SketchDimensionTool.test.ts`、`sketch-drag.test.ts`、`sketch-constraint-glyphs.test.ts`、`sketch-trim/extend/fillet/offset/slot/pierce/mirror/pattern*.test.ts`、`sketch-use*.test.ts`、`sketch-expressions.test.ts` | 草图工具逻辑/选择/glyph/尺寸/编辑/表达式 |
| U-WEB-SKETCH-V2 | `SketchV2DesignReadout.test.tsx`、`sketch-v2-readsurface.test.ts`、`sketch-v2-editor.test.ts`、`useSketchSystem.sketch-v2*.test.ts` | v2 读/写门、shadow 零写、enforce 批次、legacy 不回归 |
| U-WEB-FEATURE | `FeatureDialog.test.tsx`、`FeaturePatternDialog.test.tsx`、`HoleDialog.test.tsx`、`ShellDialog.test.tsx`、`DraftDialog.test.tsx`、`MoveFaceDialog.test.tsx`、`SplitPartDialog.test.tsx`、`TransformDialog.test.tsx`、`feature-preview.test.ts`、`modeling-field-contract.test.ts`、`params-write-declaration.test.ts`、`rpc-v2-*.test.ts` | 对话框结构/字段/预览/v2 写声明 |
| U-WEB-TREE | `FeatureTree.test.tsx`、`feature-naming.test.ts`、`body-producing.test.ts`、`part-studio-structure.test.tsx`、`useFeatureSystem.test.ts` | 树渲染/右键/过滤/编辑态体高亮/命名 |
| U-WEB-UI | `Ribbon.test.tsx`、`capabilities.test.ts`、`ribbon-registry.test.ts`、`toolbar-live-parity.test.ts`、`selection-authority.test.ts`、`useOnshapeSelection.test.tsx`、`PartStudioPage/Canvas/Dock/Tabs/TopBar.test.tsx` | 命令/能力/gating/选择权威/页签/壳 |
| U-WEB-WS | `src/modules/workspace-runtime/test/*.test.ts(x)`、`PartStudioTabs.test.tsx`、`TabManagerDialog.test.tsx`、`useAutoPush.test.tsx`、`useUndoRedo.test.ts`、`version-readonly.test.ts` | typed workspace/页签/autosave/undo/只读版本 |
| U-WEB-DATA | `CreateNamedVersionDialog.test.tsx`、`useNamedVersions.test.tsx`、`useChangesets.test.tsx`、`variables*.test.ts` | 版本/变更集/变量 |

**Editor / Viewer 单元**：

- `luban-cad/packages/editor/frontend/src/test/{BlockedTools,DeleteElementsTool,ElementGeometryTool}.test.ts`；
  `src/luban/modeling/test/{MirrorElementsTool,PatternTools}.test.ts`；
- `luban-cad/packages/viewer/src/**/test/*.test.ts`（选择适配、草图装饰、工具注册、连接、tile、视口）。

**脚本级契约/结构**：

- `scripts/feature-manifest/feature-manifest.test.mjs`（Manifest 影子生成/golden/hash/21 类型）；
- `scripts/map-harness/run-all.mjs` 及其 `run-*.mjs`：**合成参考模型自检，不是产品证据**；
- `docs/parity/validate-registry.mjs`：MAP registry/page-map 结构门（含显式 UNRECONCILED）。

**真栈 e2e（Playwright）**：

| 套件 ID | 入口/文件 | 说明 |
|---|---|---|
| TS-BASE | `luban-cad/apps/web/playwright.config.ts` + `corepack pnpm@10 test:e2e` | 默认 `:5300` dev + 真实栈；workers=1、retries=0；很多 spec 在缺 flag/数据时 skip |
| TS-SKETCH-V2 | `scripts/e2e-sketch-v2.ps1` + `e2e/sketch-v2-rpc.spec.ts` + `playwright.sketch-v2.config.ts` | 隔离栈；v2 read/edit/output 1.0.5；stale/hash/scope 零写；push+重开 |
| TS-RPC-V2 | `scripts/e2e-rpc-v2-write.ps1` + `e2e/rpc-v2-write.spec.ts` + `playwright.rpc-v2-write.config.ts` | v2 params/identity/topology 写；enforce/shadow；ECSql 双 oracle |
| TS-WSRT | `scripts/e2e-workspace-runtime.ps1` + `e2e/workspace-runtime-typed.spec.ts` + `playwright.workspace-runtime.config.ts` | typed tabs/selection/command registry 三模式；部分 PARTIAL |
| TS-N3B | `e2e/n3b-zero-write.spec.ts` | blocked-kernel/gated 零写；WS 帧捕获 |
| TS-UNDO | `e2e/b-model-undo.spec.ts` | 文档级 native undo/redo/init floor（非操作组） |
| TS-TREE | `e2e/tree-interactions.spec.ts`、`e2e/feature-pattern-tree-ops.spec.ts` | 树菜单/过滤/抑制/删除；删除再生为 known-red |
| TS-SK | `e2e/sketch-*.spec.ts`（55 个，含 `sketch-v2-rpc`） | 草图创建/编辑/约束/尺寸/投影/拖拽/整表提交 |
| TS-FEAT | `e2e/feature-*.spec.ts`、`extrude-*`、`revolve-*`、`loft-*`、`boolean-*`、`hole`、`shell`、`split-part`、`mirror-*`、`move-face`、`transform`、`draft-ui`、`pattern-*` | 特征主路径/对话框/树/几何 |
| TS-EXAMPLES | `e2e/examples/*.spec.ts`、`e2e/examples/replay/*.spec.ts` | 示例构建/回放；其中回放纯函数 spec 属 E0/E1 |
| TS-CORPUS | `e2e/examples/corpus/batch.spec.ts` + `scripts/parity/run-batch.mjs` | 私有 batch 驱动；逐 body 配对；push+冷开 |
| TS-LIVE | `e2e/examples/live/*.spec.ts` + `run-live.ts` | 私有 Onshape 示例重放；需 `ONSHAPE_PARITY_DATA`；不是 E3 |
| TS-PERF | `e2e/perf.spec.ts`、`e2e/multibody-perf.spec.ts` | 首帧/文档列表 FPS；20/50/90 body；opt-in |

**Oracle/证据/门禁脚本**：

- `scripts/parity/verify-phase1-parity-matrix.mjs`、`verify-onshape-evidence.mjs`、
  `verify-capability-ledger.mjs`、`verify-public-catalog.mjs`、
  `verify-phase1-execution-backlog.mjs`；
- `scripts/check-contract-freeze.mjs`、`check-modeling-freeze.mjs`、
  `check-rpc-validator-freeze.mjs`、`check-contract-bundle.mjs`、
  `check-ci-test-coverage.mjs`、`check-release-hygiene.mjs`；
- `scripts/e2e-baseline.mjs`（Playwright JSON → 稳定基线）；
- `scripts/bench/prepare.mjs`、`scripts/bench/run.mjs`（200/1000 changeset 冷开）；
- `scripts/verify-stack.ps1`、`scripts/release-gate.ps1`。

### 2.3 StandaloneDb 的真实缺口

公开仓（本仓检索）**未见**产品 schema 的 StandaloneDb 测试 harness。
`itwinjs-core` 内有 StandaloneDb API 与自身测试，但“SketchDefinitionV2/
ParamsEnvelope/Naming/SketchOutputRecord/HistoryRow”这些产品持久化只存在于私有
backend。
因此：

- 公开仓的 U/CT 只能支撑 E0/E1 的“单元 + 契约”部分；
- E1 的 StandaloneDb 部分必须由私有 backend 提供**可复核证据指针**（命令、报告、
  fixture 哈希、commit/digest），并登记到 WP 证据记录；
- 未附 StandaloneDb 指针的 WP，即使真栈 e2e 绿，也不得标 `F`。

### 2.4 不能冒充证据的套件

| 套件 | 为什么不能当 E2/E3 |
|---|---|
| `e2e/examples/replay/edge-resolver*.spec.ts`、`region-entity-resolver.spec.ts`、`multi-body-anchor.spec.ts` 等 | 只 import 纯函数，无浏览器/真实栈；属 E0/E1 |
| web `*.test.tsx`/`*.test.ts`（jsdom） | 无 iModel/真实事务；P1-06 明确 jsdom-only 不得宣称完成 |
| `scripts/map-harness/run-*.mjs` | 合成参考模型自检；脚本头明确“不是产品实现或 Gate 证据” |
| `e2e/examples/live/*` | 玄镜真栈重放示例；可支撑 E2/E4，不是 Onshape live UI 采集（E3） |
| `e2e/examples/ms-restart-recovery.spec.ts` | 只证明 MS 重启后的有界错误/刷新恢复；不证明设计冷开或 v2 持久化 |

---

## 3. 逐 WP 测试矩阵

> 每行“必测类型”使用 §2.1 的码。`SD` 一律指私有 backend StandaloneDb 证据，
> 公开仓只保留契约/指针。没有列出的测试不得用来替代必测项。

### 3.1 S1 身份与引用

| WP | 必测类型 | 最低必测用例（不可省略） | 现有公开套件映射 | 缺口/风险 |
|---|---|---|---|---|
| S1-01 Sketch entity/vertex/constraint/dimension 持久 ID | CT UT SD TS FZ UN CO | 服务端分配 `lbid_`；客户端不合成；v2 写不回退 legacy；删除/undo/冷开 ID 不变；重复 ID/缺失 ID 拒绝且零写；v1 只读 | U-ID、U-NAM、U-SKETCH-RPC；TS-SKETCH-V2（idMap/head/零 legacy 覆盖）；U-WEB-SKETCH-V2 | SD 私有；真栈“客户端合成 ID”负例未覆盖；MS 进程冷开未覆盖 |
| S1-02 RegionRef/签名/RegionId + tombstone/split/merge | CT UT SD TS FZ CO | 面积翻转/删除/重命名/重编号后 Region 仍解析同一几何或 fail-closed；split/merge lineage 显式；孔洞/嵌套/签名碰撞；delete 退役；冷开一致 | U-NAM（area flip/split-merge/碰撞）、U-SKETCH-IR（region/签名/选择）；TS-SKETCH-V2 output enforce（RegionId/Naming/push 重开） | tombstone/lineage 产品接线未完成；面积翻转真栈矩阵缺失；W0 区域行未 accepted |
| S1-03 TopologyRef body/face/edge/vertex/workspace/validity | CT UT SD TS FZ CO | 0 命中→`stale`、>1→`ambiguous`、不支持→`unsupported`；文档/workspace/版本 pin 错误 fail-closed；不按最近/面积/位置回退；跨 body/scope 显式 | U-ID（identity-v2/four-state）；TS-RPC-V2（错误文档/workspace/stale pin/body 负例 + canonical edgeRef 正例，缺 bodyId 时 skip） | vertex 稳定策略未定；face/edge 产品路径不完整；真栈 0/1/>1 矩阵缺失 |
| S1-04 Naming 生命周期/retire/split/merge/幂等/审计 | CT UT SD TS FZ UN | 删除即退役（不再 active）；split 新 ID + `splitOf`、merge 保留目标 + `mergedFrom`；重复分配返回同一记录；undo 复活与删除区分；审计可查 | U-NAM（delete/tombstone/split-merge/no-reuse/undo high-water/ledger/cold serialize） | 产品 NamingService 审计/退役真栈证据在私有仓；删除后仍 active 的关闭证据未公开 |
| S1-05 迁移/dual-read/旧 fixture/回滚 | CT SD TS MG CO | v1 dual-read；未知高版本拒绝零写；仅唯一映射迁移；歧义→`legacy-unresolved`+重选；旧 fixture 覆盖 arc side/spline/external/region index/solved；迁移报告/回滚；不 downgrade | U-SKETCH-IR（legacy migration）、U-SKETCH-V2（legacySnapshot/dual-shape）、U-VER；U-WEB-SKETCH-V2（legacy 不受影响） | 分类器/旧 fixture/报告/回滚未完成；真栈迁移缺失；X-30 recreate-only；私有证据指针待补 |
| S1-06 产品启用/配对发布/UI 只读门 | UT TS FZ CO | flags off 旧路径逐字不变；shadow 只读；enforce 新写；v2 行 legacy 写 fail-closed；stale/hash/scope 零写；push+整开重读；无 legacy 回退 | U-WEB-SKETCH-V2（三态/零写/enforce）、TS-SKETCH-V2、TS-RPC-V2、TS-WSRT flags | 产品默认启用需 CCB/配对发布；全 UI 只读门与 MS 进程冷开未覆盖 |

### 3.2 S2 Ports / history 执行器

| WP | 必测类型 | 最低必测用例（不可省略） | 现有公开套件映射 | 缺口/风险 |
|---|---|---|---|---|
| S2-01 History row/tree schema | CT UT SD TS | 树 DTO 带 `rowId/historyPosition/treeIndex/rowKind/status/inputs/outputs`；`rowId` 非行号/数组下标；`treeIndex` 只显示；9 类 row；5 态；legacy 单输出合成 `main`；旧 `orderKey` 唯一映射否则 `legacy-unresolved`；读不写 | U-HIST、U-FEAT（outputSpecs）、U-RPC-V2（FeatureTreeEntry）、U-WEB-TREE、TS-TREE | 产品树仍是扁平 `FeatureTreeEntry`，无 ports/typed rows；StandaloneDb 读投影在私有仓；无读取零写真栈证据 |
| S2-02 Ports/多输出/输入绑定/port pin | CT UT SD TS FZ UN CO | 每端口单生产者；下游绑定 `{featureId,portId,revision}`；缺失/错 kind/错 revision fail-closed；legacy `main`；Split 双 port 可分别消费；Mirror new-body 可消费；非 active 源不可消费；push/冷开 | U-HIST（OutputRef/单生产者）、U-FEAT；legacy e2e `split-part*`、`feature-mirror*`、`feature-pattern*`；TS-RPC-V2 body/edge 引用 | 无真栈“两下游分别消费”用例；Split 仍单侧、Mirror 无 new-body；body/part 身份持久化未完成 |
| S2-03 任意 insert/delete/reorder/rollback/Final/paused | CT UT SD TS FZ UN CO | 中间 insert；有消费者删除拒收/显式 cascade；reorder 依赖仍向后；rollback cursor 裁剪 active prefix；Final 只读预览；paused 恢复只算脏闭包；edit-to-creation；组 undo；push/冷开 | U-HIST、U-EXEC（参考）；TS-TREE（重命名/抑制/尾删）；`feature-pattern-tree-ops`（抑制/删除/push 重开；删除再生 known-red） | insert/reorder/rollback/Final/paused 无真栈；reorder 无 UI；中间删除不可用；依赖守卫只有契约 |
| S2-04 Suppression 级联/fault/pending | CT UT SD TS FZ UN CO | user/cascade 抑制；resume 不覆盖 user；fault 4 cause 持久化；pending dirty；5 态优先级；last-healthy 只显示不可消费；禁止 `ok:true+status=1`；一组一 undo | U-HIST（5 态/last-healthy）、U-EXEC（参考）、U-WEB-TREE；`feature-pattern-tree-ops`（抑制/取消）；`sketch-projection-body`/`sketch-face-projection`（源抑制→status=1 fail-closed） | fault/pending 未持久；无真栈故障注入；`ok+status=1` 仍 known-red；last-healthy 消费门未验证 |
| S2-05 Preview/commit 同一 plan/digest | CT UT SD TS FZ UN CO | preview/commit 同一 validate→plan 与 `planDigest`；preview 零写；stale digest 执行前拒绝；receipt/warnings；冷缓存 fail-closed；禁止 `ok+status=1` | U-WEB-FEATURE（preview 构建/对话框）、FeatureDialog 单测、preview UI e2e（loft-sweep 等）、TS-RPC-V2 零写模式、私有 D20 修复 | 无 shared PreviewPlan/planDigest 契约；无真栈 preview 零写 spec；commit 失败零变更未证明 |
| S2-06 操作组/undo/opId/idempotency/receipt | CT UT SD TS FZ UN CO | pattern 多实例/delete cascade/Split 多输出/草图多步/树 reorder 一组一次 undo；失败/取消零变更；redo 对称；重复 opId 返回同一 receipt；stale base 拒绝；push 边界显式 | U-EXEC（参考组）、TS-UNDO（文档级 undo/redo/init floor）、`sketch-entity-drag`（拖拽后 undo）、U-WEB-WS（useUndoRedo） | 公开仓无 `applyOpGroup`/groupId 真栈；C7 证据私有；X-15 push 清 undo 未关闭；无 per-user undo |
| S2-07 Pattern/mirror 源边/结构键/隐藏 cache | CT UT SD TS FZ | pattern/mirror/split 源边显式；源编辑 dirty 正确；结构键（轴/面/源）持久；跨 scope fail；禁止隐藏 cache 读 | U-HIST/U-EXEC；`feature-pattern*`、`feature-mirror*` legacy e2e | `FeatureDrives` 仍是隐藏边；无源边/结构键产品契约与真栈 |
| S2-08 多 body/merge scope/consumed | CT UT SD TS FZ | 多目标/多输出真实消费；每端口单生产者；consumed 语义；merge scope/keep tools；body/part 身份稳定 | `boolean-bodies`、`split-part*`、`feature-pattern*`、U-WEB-TREE（body-producing） | 无端口化多 body；merge scope/consumed 契约缺失；旧多目标特例仍存在 |

### 3.3 S3 Solver worker

| WP | 必测类型 | 最低必测用例（不可省略） | 现有公开套件映射 | 缺口/风险 |
|---|---|---|---|---|
| S3-01 Worker 产品化/base pins/事务边界/pool/deadline/cancel | CT UT SD TS FZ UN CO | failed/over 零设计写；under 保存 `outputEligible=false`；crashed/timed-out/cancelled/tampered 零写；solver 在事务外；事务内 reparse/分配/写；base pins 复查；cancel ≤100 ms 零半写；不阻塞 MS 事件循环 | U-SKETCH-IR/V2（四态/eligible/hash）、TS-SKETCH-V2（要求 `SKETCH_V2_SOLVER_MODE=worker`）、`check-solver-profile.mjs`、CI compose 安全姿态 | 无公开 worker crash/timeout/cancel 注入；soft deadline 未实现；pool ownership 未决；私有 worker 证据未公开 |
| S3-02 Conformance 13/21 实体、15 约束、10 尺寸行（9 类 + SK-D10）、黄金向量、双跑 | CT UT TS FZ | 代表子集至少 point/line/circle/arc；全 15 约束/10 尺寸行（9 类 + SK-D10）；solved+DOF0；solvedHash 复算；同 artifact/seed/tolerance 可复现；双跑一致；冷开重解 | U-SKETCH-IR（catalog/result/hash）、U-SKETCH-V2（IR/tolerance）、`map-harness/run-sketch`（仅合成参考） | **无公开 conformance 向量/真栈 solved+DOF0**；fitSpline/conic/部分尺寸 unsupported；跨平台仅容差内等价 |
| S3-03 诊断 DOF/冲突/冗余/部分/畸形 + messages/UI | CT UT TS FZ | DOF/冲突/冗余/部分冗余/畸形稳定码；定位/修复；UI 文案与求解结果一致；不把启发式当最小冲突集 | U-SKETCH-IR（diagnostics/status）、U-WEB-SKETCH（status/glyphs）、`sketch-draw-readout` e2e | 无 Constraint manager/DOF 面板；无真栈诊断；无 Onshape 文案/颜色 1:1 |
| S3-04 交互 drag/inference/auto constraints/accept-as-driven | CT UT TS FZ UN | 拖拽帧零写/warm start/旧帧丢弃/松开一次提交；推断触发/关闭/provenance；accept-as-driven 显式写 driven；求解器不自动翻转 driving；undo | `sketch-entity-drag`（legacy 预览+一次整表提交+undo）、U-WEB-SKETCH（auto-weld/pick） | v2 连续拖拽/推断/accept-as-driven 未实现；X-05 草图 op 不可逆仍未关闭 |
| S3-05 许可/artifact/GPL/纯 SaaS/SBOM/on-prem | CT UT TS | 无 GPL 进客户端/on-prem；artifact/provenance/SBOM 可查；缺失 fail-closed；Legal/Release 门 | `check-solver-profile.mjs`、CI compose 安全姿态、`check-release-hygiene.mjs`、EXCEPTIONS X-08 | Legal/SBOM 签字证据缺失；artifact provenance 未闭合；发布仍 stop-ship |
| S3-06 性能/配额/取消 | PF UT TS | 1k 实体/5k 约束 p50/p95；超时/内存/迭代上限；cancel ≤100 ms 零半写；事件循环不阻塞 | `perf.spec.ts`、`multibody-perf.spec.ts`、`scripts/bench/*`（均为冷开/UI，不是 solver） | 无 solver 性能 harness/基线；PB-SK/AT-12 数值 Pending |

### 3.4 S4 草图域：父 WP

| WP | 必测类型 | 最低必测用例（不可省略） | 现有公开套件映射 | 缺口/风险 |
|---|---|---|---|---|
| S4-01 实体全家族 | CT UT SD TS FZ CO | 21/21 工具创建/编辑/删除/求解/region/持久化/undo/冷开；每工具 1 主路径 + 退化/失败边界；W0-A 21 行 accepted | U-SKETCH-IR/V2、U-WEB-SKETCH、TS-SK；详见 §3.5 S4-ENT | conic 无 kind、slot 部分、text glyph 未接；evaluator 仅 5 类；W0 2 reviewed/0 accepted |
| S4-02 约束全家族 | CT UT SD TS FZ CO | 15 手动 + Intersection/Quadrant + 推断；合法/非法选择；欠/全/过；glyph/管理器；W0-A 18 行 accepted | U-SKETCH-IR、U-WEB-SKETCH、TS-SK；详见 S4-CON | Normal/Curvature/Flow/Intersection gated；推断仅 1.0 mm 焊接；W0 3 reviewed/0 accepted |
| S4-03 尺寸全家族 | CT UT SD TS FZ CO | 10 子族；驱动/从动；过定义自动 driven + 提示/回执；单位/公差/负值/表达式/放置；W0-A 10 行 accepted | U-SKETCH-IR、U-WEB-SKETCH、TS-SK；详见 S4-DIM | Arc length/Spline point/Sketch-to-plane/Centerline 缺失；UI 约 5 类；W0 0 reviewed |
| S4-04 编辑工具 | CT UT SD TS FZ CO | 10/10；Trim/Extend/Split/Offset/Fillet/Chamfer/Mirror/Pattern/Transform/Use；参数化关系而非独立副本；W0-A 10 行 accepted | U-WEB-SKETCH、TS-SK；详见 S4-EDIT | 阵列/镜像/变换仍是独立副本；关系 schema 缺失；W0 0 reviewed |
| S4-05 诊断 | CT UT SD TS FZ CO | DOF 颜色/Constraint manager/Profile inspector/冲突/冗余/拖拽/accept/会话 undo/表达式；UI 与求解一致 | U-WEB-SKETCH、TS-SK；详见 S4-DIAG | 无面板/拖拽/accept/会话分组；W0 0 reviewed |
| S4-06 外部引用 | CT UT SD TS FZ CO | Use/Intersection/Pierce/externalRefs；缺失/翻转/更新 fail-closed；W0-A 四行 accepted | U-SKETCH-V2、U-WEB-SKETCH、TS-SK（use/projection/pierce）；详见 S4-EXT | Intersection gated；Pierce 仅 line/arc；linked/version 未实现 |
| S4-07 输出/Region | CT UT SD TS FZ CO | per-revision 输出；RegionId/孔洞/嵌套；profile eligibility；下游消费门；缓存/冷开；1.0.5 记录 | U-SKETCH-IR/V2、TS-SKETCH-V2 output enforce、`sketch-region-fill` e2e | under/over/failed 消费门真栈缺失；conic/slot/text eligibility；下游 UI 未闭合 |
| S4-08 持久化/迁移 | CT SD TS MG CO | SketchDefinitionV2 全家族；v1 只读；旧 fixture；unknown 版本拒绝；迁移/回滚 | U-SKETCH-IR/V2、U-VER；详见 S4-MIG | 分类器/旧 fixture/报告/回滚未完成；真栈迁移缺失 |
| S4-09 UI 1:1 | UT TS FZ | 工具/对话框/字段/默认/禁用/菜单/选择/预览/错误逐项 1:1；每 SK/UI 行 Onshape live accepted | U-WEB-SKETCH/UI、TS-SK、`toolbar-live-parity`、`ui-parity` | SK/UI 行 live 均未 accepted；FreeCAD/内部惯例不能补洞 |
| S4-10 证据/性能 | PF UT TS | W0-A 70 行；每家族真栈 + 几何/DOF oracle；1k 实体/5k 约束 p50/p95 | TS-SK、TS-SKETCH-V2、`perf.spec` | 无 1k/5k 草图性能 harness；W0 accepted=0 |

### 3.5 S4 草图域：子域工作包

| 子域/WP | 必测类型 | 最低必测用例（不可省略） | 现有公开套件映射 | 缺口/风险 |
|---|---|---|---|---|
| S4-ENT（S4E-01..08，21 实体） | CT UT SD TS FZ UN CO | 21 工具映射；13 现有 kind + conic/slot 新 kind + text glyph provider；ellipse/ellipticalArc/polygon 3–50/spline/Bezier≤15/text 250/70；每工具创建/取消/重进/退化/失败/undo/冷开；W0-A SK-C01..C21 accepted | U-SKETCH-IR（13 kinds/text/profile）、U-SKETCH-V2、U-WEB-SKETCH；TS-SK（rectangle/center/aligned/polygon/bezier/slot/midline/point/arc/circle 等）；TS-SKETCH-V2（line+circle） | conic/slot 新 kind 未实现；text glyph provider 未接；evaluator 仅 5 类；W0 2 reviewed |
| S4-CON（S4K-01..09，15 约束+intersection/quadrant） | CT UT SD TS FZ | 12 普通约束 + Normal G1 + Curvature G2/Flow G3 能力门；Pierce/Intersection；推断 wake-up/虚线/图标/Shift/provenance；glyph/颜色/删除；DOF/冲突/accept；W0-A SK-K01..K18 accepted | U-SKETCH-IR（catalog/continuity）、U-WEB-SKETCH；TS-SK（concentric/symmetric/tangent-arc/constraint-glyphs/pierce） | Normal/Curvature/Flow/Intersection gated；推断仅焊接；无 accept-as-driven；W0 3 reviewed |
| S4-DIM（S4D-01..09，10 尺寸） | CT UT SD TS FZ | Linear/H/V/min/Direct；Angle branch/负值；Radius/Diameter；Arc length；Spline point；Sketch-to-plane；Centerline；driving/driven/过定义回执；单位/公差/表达式/放置 | U-SKETCH-IR（10 子族/Tolerance）、U-WEB-SKETCH（dimension/expression）；TS-SK（angle/driven/expression/dimension-edit） | 4 子族缺失；UI 约 5 类；无真栈每子族；W0 0 reviewed |
| S4-EDIT（S4E-01..09，10 编辑） | CT UT SD TS FZ UN CO | Trim/Extend/Split/Offset/Fillet/Chamfer/Mirror/Pattern/Transform/Use；关系 count/skip/实例 ID/regeneration；约束/尺寸复制；undo/冷开；W0-A SK-E01..E10 accepted | U-WEB-SKETCH（trim/extend/split/offset/fillet/chamfer/mirror/pattern/use）；TS-SK（trim/extend/split/offset/fillet/chamfer/mirror-tool/pattern） | 无 sketch Transform e2e；关系 schema 缺失；独立副本仍存在；W0 0 reviewed |
| S4-DIAG（S4G-01..10，诊断） | CT UT SD TS FZ UN | DOF 蓝/黑/红/图标/优先级；Constraint manager 列/筛选/排序/右键；Profile inspector 开口环/缺口；冲突/冗余定位/修复；推断 UI；拖拽连续求解；accept-as-driven；会话 undo/cancel/Restore；表达式/单位；W0-A SK-G01..G11 accepted | U-WEB-SKETCH（status/glyphs/drag/expression）、TS-SK（constraint-glyphs/entity-drag/draw-readout） | 无面板/拖拽连续求解/accept/会话分组；W0 0 reviewed |
| S4-EXT（S4X-01..07，外部引用） | CT UT SD TS FZ | Use 边/边集/轮廓边/悬停/选面；Intersection 开放/闭合；Pierce line/arc；externalRefs 四 derivation/四 state/14 码；缺失/翻转/stale/ambiguous/unsupported；更新/重选；W0-A SK-E10/K11/K17/G10 accepted | U-SKETCH-V2（externalRefs）、U-WEB-SKETCH；TS-SK（use/use-face/face-projection/projection-body/pierce/face-plane） | Intersection gated；Pierce 仅 line/arc；linked/version 未实现；W0 0 reviewed |
| S4-OUT（S4O-01..08，输出/Region） | CT UT SD TS FZ CO | 每 revision 输出字段/pin/validity；under/over/failed 不可消费；RegionId/签名/孔洞/嵌套/无 area-index；profile eligibility；open/near-miss/self-intersect/branching fail-closed；下游 RegionId 消费/stale/cross-scope；缓存/第二事务/冷开 | U-SKETCH-IR/V2、TS-SKETCH-V2 output enforce（1.0.5+RegionId+Naming+push 重开）、`sketch-region-fill` e2e | 全实体/text/conic/slot eligibility 未闭合；下游消费门无真栈；无 Region 几何 oracle |
| S4-MIG（S4M-01..08，迁移） | CT SD TS MG CO | v1 dual-read/只读；paramsVersion 1/2/未知高版本；legacySolvedSnapshot 保留+上限+GC 证明；映射/legacyIdMap；破坏性编辑/split-merge/cross-sketch/area reorder→unresolved；旧 fixture；报告/回滚/幂等 | U-SKETCH-IR（legacy migration）、U-SKETCH-V2（legacySnapshot/dual-shape）、U-VER | 分类器/旧 fixture/报告/回滚未完成；B-15-04/B-15-12 开放；无真栈迁移 |

### 3.6 S5 特征平台

| WP | 必测类型 | 最低必测用例（不可省略） | 现有公开套件映射 | 缺口/风险 |
|---|---|---|---|---|
| S5-01 Manifest 21+sketch+1C | CT UT | 21 类型 + sketch + 1C 登记；字段/默认/ports/validation；canonical hash/version；无孤儿/重复；golden vectors | U-FEAT（GSP-P0 21）、`scripts/feature-manifest/feature-manifest.test.mjs`、`generate-feature-manifest.mjs --check` | Manifest 仍是 shadow，无运行时 handshake/enforce |
| S5-02 paramsVersion/envelope 全 21 类型 | CT UT SD TS MG CO | 21 类型 strict schema；unknown 版本拒绝零写；旧 fixture 可读/迁移/回滚；v1/v2 dual-read | U-PARAMS、U-VER、TS-RPC-V2（v2 extrude 写+重开/负例） | 21 类型 strict schema 未完成；旧 fixture/迁移/回滚缺失 |
| S5-03 FeatureDefinition/OpDefinition 21/21 ports | CT UT SD TS | 21/21 inputs/outputs/ports/structural keys；legacy `main`；与 S2 端口语义一致 | U-FEAT、U-HIST | 产品投影未接线；ports 执行属 S2 |
| S5-04 RPC additive paramsVersion/paramsDigest/ports | CT UT TS | 旧客户端兼容；新字段 additive；配对发布；版本不匹配 fail-closed | U-RPC、U-RPC-V2、TS-RPC-V2 | ports RPC 未实现；配对发布未验证 |
| S5-05 1C 登记 gated/excluded/ADR | CT UT | 曲面/曲线/钣金/框架/MBD/配置/派生/复合等登记；能力账本同步；不静默缺失 | `verify-capability-ledger.mjs`、manifest overlay、能力账本 | 1C 类型不可执行/登记不完整 |
| S5-06 manifest/ledger/UI form/registry 交叉一致 | CT UT | 无假 full/孤儿类型；manifest/ledger/form/registry 一致；verify 脚本 | U-WEB-UI（capability-ledger.test）、`verify-capability-ledger.mjs`、manifest 测试 | 无统一交叉门；前端 form model 未消费 |
| S5-07 W0-B 特征证据 | TS | 53 行（P1A 34）逐行 OS-UI/OS-DEF/OS-BEH/OS-ERR/OS-GEO；每特征主路径+失败/边界 | W0-B checklist（生成物）；`build-onshape-w0b-checklist.mjs` | **0 captured/0 accepted**；W0-A Session 1 未覆盖特征 |
| S5-08 manifest-driven 表单/对话框/性能 | UT TS PF | 字段顺序/默认/单位/禁用/条件/校验；preview/OK/Cancel；21 类型读取/校验/表单 p50/p95 | U-WEB-FEATURE、特征对话框 e2e | `FeatureDialog` 手写 7,277 行；`getFeatureFormModel` 无消费；无 E6 基线 |

### 3.7 S6 数据最小集

| WP | 必测类型 | 最低必测用例（不可省略） | 现有公开套件映射 | 缺口/风险 |
|---|---|---|---|---|
| S6-01 Typed Tabs | CT UT TS FZ | Part Studio/Assembly/Drawing/Variable Studio typed tab；创建/列出/重命名/删除/顺序/文件夹；旧 label 前缀 dual-read；删除 HITL | U-WS（LubanTab/TabDirectory）、U-WEB-WS（PartStudioTabs/TabManagerDialog）、TS-WSRT（三模式，部分 PARTIAL） | 运行时 typed tab 目录未持久化；TS-WSRT 自述 PARTIAL |
| S6-02 Version Refs | CT UT TS FZ CO | document/workspace/version/config pin；stale/missing fail-closed；禁止 head fallback；只读版本 | U-ID（RefScope）、U-VER、U-WEB-WS（version-readonly）、`doc-version-denied`/`autosave-version` e2e、TS-WSRT（version-unpinned） | version-ref 表 flag OFF、无消费者；跨文档 pin 未实现 |
| S6-03 Config 身份 | CT UT | ConfigId/ConfigContext 稳定；config set + 最小 overrides；config-aware refs/cache key 预留 | U-WS（config.test）、U-WEB-DATA | 按钮占位；仅 configId；完整配置求值 P1-B |
| S6-04 Reference/Where Used 预留 | CT UT | 引用行/消费者索引；pin/stale；Where Used 查询边界；不静默 | U-PDM、U-WS（metadata/OutputRef） | 无消费者索引/UI；version-ref flag OFF |
| S6-05 迁移/dual-read | CT UT SD MG | 旧 label/configId/refs 只读；唯一映射才迁移；unknown 拒绝；回滚 | U-WS（legacy selection adapter）、U-SKETCH-V2（legacy） | 旧 tab/config fixture 缺失；无 StandaloneDb 迁移 |
| S6-06 事务/undo/冷开 | UT TS FZ UN CO | tab/ref/config 身份变更一操作一事务；失败零变更；push/冷开一致 | U-WEB-WS（useAutoPush/useUndoRedo）、TS-WSRT | 无 tab/ref/config 身份 undo/冷开真栈 |
| S6-07 UI/Onshape 1:1 | UT TS | tabs/version/refs/config 身份层入口/字段/禁用/顺序 1:1 | U-WEB-WS、U-WEB-UI | W0-C 22 行 0 accepted；config UI 占位 |
| S6-08 性能/规模 | PF | 200/1000 tabs/refs/configs 读取/解析 p50/p95 | 无 | 无基准 |

### 3.8 S7 UI 框架

| WP | 必测类型 | 最低必测用例（不可省略） | 现有公开套件映射 | 缺口/风险 |
|---|---|---|---|---|
| S7-01 命令/能力框架 | UT TS | 入口/图标/标签/位置/顺序/快捷键/disabled/hidden/菜单 1:1；gated 诚实禁用 | U-WEB-UI（Ribbon/capabilities/ribbon-registry）、`toolbar-live-parity`、`ui-parity` | W0-C UI-01..UI-10 0 accepted；大量 disabled 占位 |
| S7-02 对话框/表单框架 | UT TS FZ | manifest-driven 字段顺序/默认/单位/禁用/条件/校验；preview/OK/Cancel/abort | U-WEB-FEATURE、特征对话框 e2e | 手写 FeatureDialog；form model 无消费；无 preview 零写 |
| S7-03 选择/拾取框架 | UT TS FZ | 唯一权威；过滤/预选/多选/HITL/歧义；跨工具一致 | U-WEB-UI（selection-authority/useOnshapeSelection）、viewer selection adapter、选择 e2e | 无 E3 过滤/HITL 逐项；跨文档 occurrence 未启用 |
| S7-04 预览/HITL 框架 | UT TS FZ | 灰/透明/橙色；Show final/previous；确认/取消；零写；失败恢复 | U-WEB-FEATURE（preview）、preview UI e2e | 无 HITL 真栈零写；无 Show final/previous |
| S7-05 特征树框架 | UT TS FZ UN | typed rows/ports/status/rollback/suppress/filter/context menu 1:1 | U-WEB-TREE、TS-TREE | 无 typed rows/ports/rollback；W0-C 树 12 行 0 accepted |
| S7-06 草图 UI 框架 | UT TS FZ | 工具状态机/创建/编辑/约束/尺寸/诊断三面板/拖拽/推断 1:1 | U-WEB-SKETCH、TS-SK、TS-SKETCH-V2 | 无诊断三面板/拖拽/推断；v2 UI 默认 off |
| S7-07 错误/诊断 UX | UT TS FZ | 结构化错误/warning/receipt；本地化；恢复/重试；无假成功 | U-WEB-SKETCH/FEATURE（expression error）、U-WEB-TREE | 无统一 receipt；`ok+status=1` 未关闭 |
| S7-08 i18n/可访问性/性能 | UT TS PF | en/zh 键集；快捷键/焦点/对比度；虚拟化/大模型性能 | `i18n.test.ts`、`ribbon-registry.test.ts`（词库同键）、`perf.spec` | 无 a11y 门；无树/表单虚拟化基线 |
| S7-09 1:1 证据/视觉基线 | TS | 每个 UI 行 Onshape live/DOM/截图/行为；截图基线 | `visual.spec.ts`（玄镜截图，非 Onshape）；W0-C | W0-C 22 行 0 accepted；视觉基线不是 Onshape oracle |

### 3.9 S8 证据/规模

| WP | 必测类型 | 最低必测用例（不可省略） | 现有公开套件映射 | 缺口/风险 |
|---|---|---|---|---|
| S8-01 证据计划/矩阵/W0 状态机 | CT | 145 行/计数/ID 唯一/枚举/sourceHash；W0-A 70/W0-B 34/W0-C 22；每行 pointer/status | `verify-phase1-parity-matrix.mjs`、`verify-onshape-evidence.mjs`、`build-onshape-w0-queue.mjs` | accepted=0；无 F 行证据完备性门 |
| S8-02 真栈 e2e 家族矩阵 | TS | 每 P1-A 家族至少 1 条创建/编辑/失败/持久化；真实 web+MS+iModel+native | TS-SK/TS-FEAT/TS-CORPUS/TS-SKETCH-V2/TS-RPC-V2 | 无“家族×维度”矩阵；部分家族只有 legacy e2e |
| S8-03 几何/草图 oracle | TS | 逐 body volume/centroid/bbox/实体数；草图 DOF/status/region/约束；容差按 STATUS-DEFINITIONS | `examples/corpus/compare-bodies.ts`/`oracle-readers.ts`/`strict-gate.ts`、mass properties RPC | 草图 DOF/region 真栈 oracle 缺失；body 配对只在 corpus batch |
| S8-04 失败/undo/冷开 | TS FZ UN CO | 每家族失败零写/receipt；undo/redo；push/reopen；MS 进程冷开 | TS-SKETCH-V2、TS-RPC-V2、TS-N3B、TS-UNDO、`ms-restart-recovery`（仅恢复）、corpus push+冷开 | preview 零写/组 undo/MS 进程冷开缺失 |
| S8-05 规模/性能 | PF | 200/1000 特征冷开/编辑/rebuild；1k 实体/5k 约束草图；p50/p95/内存/取消 | `scripts/bench/*`（200/1000 changeset 冷开）、`perf.spec`、`multibody-perf` | 无 200/1000 特征重建；无 1k/5k 草图；数值待批 |
| S8-06 CI/发布证据 | CT TS | PR gate/nightly；artifact/provenance；verify-stack；无假绿 | `.github/workflows/ci.yml`、`release-gate.ps1`、`verify-stack.ps1`、`e2e-baseline.mjs` | 公开 CI 不跑真栈 e2e；nightly 缺失；SBOM/签名/attestation 未闭合 |
| S8-07 证据治理 | CT | 版本/过期/supersede；公私边界；账本/矩阵同步；无假 full | `verify-onshape-evidence.mjs`（私有路径/令牌扫描）、`verify-capability-ledger.mjs`、`verify-public-catalog.mjs` | 无 supersede 工作流/复核人登记；reviewed 与 accepted 易混 |
| S8-08 宣称门 | CT | 完成/发布/Gate 宣称必须有证据与签字；无证据不宣称 | 无 | 建议 gate 脚本（见 §7.3） |

---

## 4. 矩阵家族：验收测试类型与 Onshape live 证据对应

> 行数来自 `phase1-parity-matrix.json`：草图创建 21、编辑 10、约束 18、尺寸 10、
> 诊断 11、特征 53、特征树 12、UI 10。W0-A=SK 70；W0-B=特征 53（P1A 34）；
> W0-C=树+UI 22。
> 注：`ONSHAPE-1TO1-EVIDENCE-PLAN` §8 曾写特征 P1A“约 48 行”，与当前矩阵
> `phases`（P1A 34、P1B 17、P2 2）不一致；本文以矩阵 JSON 与 W0-QUEUE 的 34 行为准，
> 差异留待证据计划修订时统一。
> 下表“必测组合”码义见 §2.1；“+ E4”表示该家族还必须逐 body/草图 oracle。

| 家族 | 矩阵行 | 必测组合 | 现有私有/公开测试 | Onshape live 证据（E3） | E4/E5 要点 | 当前阻断 |
|---|---|---|---|---|---|---|
| 草图创建 | SK-C01..C21 | CT UT SD TS FZ UN CO + E4 | U-SKETCH-IR/V2、U-WEB-SKETCH、TS-SK、TS-SKETCH-V2 | W0-A 21 行：每工具 `OS-UI/OS-DEF/OS-BEH/OS-GEO`；基本创建+取消+重进+2 边界 | 坐标/半径/角度/DOF；区域/闭合；undo/冷开 | 2 reviewed/0 accepted；conic/slot/text 未实现 |
| 草图编辑 | SK-E01..E10 | CT UT SD TS FZ UN CO + E4 | U-WEB-SKETCH、TS-SK（trim/extend/split/offset/fillet/chamfer/mirror/pattern） | W0-A 10 行：`OS-UI/OS-BEH/OS-ERR/OS-GEO`；正常+边界+undo | 实体数/坐标/bbox/关系实例/skip；失败零写 | 0 reviewed；关系 schema 缺失；Transform 无 e2e |
| 草图约束 | SK-K01..K18 | CT UT SD TS FZ + E4 | U-SKETCH-IR、U-WEB-SKETCH、TS-SK、TS-SKETCH-V2 | W0-A 18 行：`OS-UI/OS-DEF/OS-BEH/OS-ERR`；合法/非法选择+欠/全/过+glyph/管理器 | DOF/status/冲突/冗余；失败零写 | 3 reviewed/0 accepted；Normal/Curvature/Flow/Intersection/Quadrant gated |
| 草图尺寸 | SK-D01..D10 | CT UT SD TS FZ + E4 | U-SKETCH-IR、U-WEB-SKETCH、TS-SK | W0-A 10 行：`OS-UI/OS-DEF/OS-BEH/OS-ERR/OS-GEO`；驱动/从动+单位/负值/表达式/放置 | 值/符号/单位/坐标/status；不过定义自动翻转 | 0 reviewed；4 子族缺失 |
| 草图诊断 | SK-G01..G11 | CT UT TS FZ + E4 | U-SKETCH-IR、U-WEB-SKETCH、TS-SK | W0-A 11 行：`OS-UI/OS-BEH/OS-ERR`；DOF 颜色/管理器/Profile inspector/冲突/拖拽/推断/accept | DOF/冲突/开口环/颜色；UI 与求解一致 | 0 reviewed；无面板/拖拽/accept |
| 特征 | F-1..F-17（53） | CT UT TS FZ + E4/E5 | U-FEAT/U-PARAMS/U-HIST、U-WEB-FEATURE、TS-FEAT、TS-CORPUS、`feature-manifest` 测试 | W0-B 53 行（P1A 34）：`OS-UI/OS-DEF/OS-BEH/OS-ERR/OS-GEO`；每特征主路径+失败/边界 | 逐 body 质量属性；树 status；undo/push/冷开 | 0 captured/0 accepted；ports/multi-output 未端口化 |
| 特征树 | FT-01..FT-12 | CT UT TS FZ UN | U-HIST、U-WEB-TREE、TS-TREE、TS-UNDO | W0-C 12 行：`OS-UI/OS-BEH/OS-ERR/OS-GEO`；insert/delete/reorder/rollback/suppress/Final/undo 各 trace | historyPosition/treeIndex；一组一 undo；冷开 | 0 accepted；insert/reorder/rollback/Final 未实现 |
| UI 框架 | UI-01..UI-10 | UT TS FZ | U-WEB-UI、`toolbar-live-parity`、`ui-parity`、`visual.spec` | W0-C 10 行：入口/菜单/快捷键/选择/预览/HITL/i18n 逐项快照 | 零写/HITL；选择/预览一致 | 0 accepted；视觉基线非 Onshape oracle |

### 4.1 每类证据的最小采集样

| 家族 | 最小样本（`ONSHAPE-1TO1-EVIDENCE-PLAN` §7） |
|---|---|
| 草图创建 | 基本创建 + 取消 + 编辑/重进；新类型加 2 个退化/失败边界 |
| 草图编辑 | 正常 + 边界（不可选/退化）+ undo；关系工具加实例/skip/Edit |
| 草图约束 | 合法选择 + 非法选择 + 欠/全/过；glyph/管理器 |
| 草图尺寸 | 驱动/从动 + 单位/负值/表达式 + 放置；过定义回执 |
| 诊断 | DOF 颜色/管理器/Profile inspector/冲突/冗余/拖拽/推断/accept |
| 特征 | 每特征 1 主路径 + 1 失败/边界；按模式矩阵补分支 |
| 特征树 | insert/delete/reorder/rollback/suppress/Final/undo 各一条 trace |
| UI | 入口/菜单/快捷键/选择/预览/HITL/i18n 逐项快照 |

---

## 5. 关键不变量：怎么测

### 5.1 Preview 零写

**目标**：preview 与 commit 共享同一 `validate→plan`，preview 不写设计/几何/cache/
ID/OpLog/undo/push（S2-05 V1/V2）。

**测试方法**：

1. 隔离栈打开固定文档；flush autosave，确保无 pending 事务；
2. 快照：
   - ECSql：`Feature`、`ParamsEnvelope`、`NamedRecord`、`CommandJournal`、`OpLog`、
     `SketchDesign`、`SketchOutputRecord`、`TopologyBinding` 行/计数/哈希；
   - 设计 head/revision/designHash/paramsDigest；
   - 树/body 质量属性；
   - ID 分配器高水位；
   - briefcase 文件哈希/mtime；
3. 捕获 WS/HTTP：`applyFeatureOp`、`saveChanges`、`pushChanges`、`previewOp` 帧；
4. 调用 preview（有效 + 非法参数各一次）；
5. 断言：除 preview 响应外，上述快照逐字节/逐行不变；无 save/push 帧；无 ID 消耗；
   无新 OpLog/Journal；无 undo 条目；
6. commit 后再断言：恰一次事务/组，`planDigest` 与 preview 一致，receipt 一致。

**可复用现有模式**：`rpc-v2-write.spec.ts` 的 ECSql before/after 零写；
`n3b-zero-write.spec.ts` 的 WS 帧捕获；`workspace-runtime-typed.spec.ts` 的
请求/WS 零流量。**缺口**：目前没有专门的 preview 零写真栈 spec；E2E 需新增。

### 5.2 Commit 失败零变更

**目标**：commit 失败不得半写；不得 `ok:true + status=1 + 旧几何`（S2-04/S2-05）。

**测试方法**：

1. 注入失败：非法参数、未知版本、stale base/planDigest、错误 scope、上游 fault、
   布尔失败、worker crash/timeout；
2. 快照同 5.1；执行 commit；
3. 断言：ECSql/事务/journal/ID/undo 全部零变更；返回结构化错误码/receipt；树/体
   不出现“假成功”；
4. 对**已保存特征 rebuild 失败**：不得要求零变更；必须持久 `faulted` +
   `releaseBlocked` + diagnostics，last-healthy 只显示不可消费（S2-04 S4/S6）；
5. 负例：旧行为 `ok:true+status=1` 必须测试为**红**，不能继续作为通过口径。

**现有覆盖**：`rpc-v2-write` 的 stale/wrong scope/body 负例零写；
`sketch-projection-body`/`sketch-face-projection` 的源缺失→消费 status=1 fail-closed。
**缺口**：commit receipt、`planDigest`、已保存特征 fault/pending 持久化未实现。

### 5.3 一组一 undo（one logical operation = one undo）

**目标**：一个逻辑操作（pattern 多实例、delete cascade、Split 多输出、草图多步、
树 reorder）一次 undo 全撤销；redo 对称；失败/取消零变更；重试幂等（S2-06）。

**测试方法**：

1. 用 `applyOpGroup`（或未来等价组 API）提交含多个物理事务的组；
2. 快照组前状态（设计/树/输出/ID/journal/undo 栈）；
3. 一次 Undo；断言整组全部逆转（不是只撤最后一个物理事务），且只产生一个用户可见
   undo 单位/一条 receipt；
4. Redo；断言组完整恢复；
5. 同 `opId` 重试；断言返回同一 receipt，不重复插入/输出；
6. 组内任一子操作失败/取消；断言整组零变更、无孤儿输出/半写 journal；
7. push/autosave 边界：push 后 undo 语义显式（forward-revert/re-anchor），不得静默
   丢失（X-15）。

**现有覆盖**：`b-model-undo.spec.ts` 只证明文档级 native undo/redo/init floor；
`sketch-entity-drag.spec.ts` 证明单次草图提交可 undo。**缺口**：公开仓没有
`applyOpGroup`/groupId 真栈 spec；C7 证据在私有仓；push 边界未关闭。

### 5.4 0 silent retarget

**目标**：删除/重编号/area flip/split/merge/镜像/冷开/undo 后，下游引用解析到同一
几何或显式 fail-closed；不得按面积/位置/最近点回退（S1 I4；W4 11 类）。

**测试方法**：

1. 建立含持久 ID 的草图实体/顶点/约束/尺寸/Region/body/face/edge fixture；
2. 逐项执行 W4 11 类变更：删除、重编号、area flip、split、merge、镜像、冷开、
   undo、跨 scope、stale pin、签名碰撞；
3. 每步调用 resolver；断言四种结果之一且仅之一：
   - `resolved` 到**同一持久 ID**（正例）；
   - `stale` / `ambiguous` / `unsupported`（fail-closed）；
4. 断言不存在：
   - 按面积/索引/最近位置命中；
   - 静默改指到另一个 ID；
   - 0/>1 命中被吞掉；
5. 失败时 ECSql/几何哈希零变更；
6. 可与 `verify-onshape-evidence` 的 pointer 绑定，形成逐类证据。

**现有覆盖**：U-NAM 的 area flip/签名碰撞/split-merge；U-ID 的四态/cardinality；
TS-RPC-V2 的 stale/wrong workspace/body 负例；W4 11 类只有私有 finding。
**缺口**：公开仓没有 W4 11 类真栈矩阵；region/face/vertex 的 0/1/>1 真栈未全测。

### 5.5 Push / 冷开 / 迁移

- **Push + 整开重读**：commit → push → 关闭页面 → 重新打开同一 iModel；比较
  designHash/solvedHash/outputHash/tree/ID/质量属性；断言无 legacy 回退、无静默
  重解析。
- **MS 进程冷开**：停止 MS → 清本地 briefcase 缓存 → 启动 MS → 重开；
  比较同上。现有 `ms-restart-recovery.spec.ts` 只证明有界错误/刷新恢复，不证明
  冷开设计一致；需新增 runner。
- **迁移**：旧 v1 fixture（5 实体/19 约束/arc side/spline/external/region index/
  solved）→ 只读双读 → 唯一映射迁移 → 报告/回滚 → 重复迁移幂等；未知高版本零写；
  歧义 `legacy-unresolved` + 重选；不 downgrade。

### 5.6 规模/性能

- **200/1000 特征**：固定 fixture/commit/机器；冷开、编辑、rebuild p50/p95；内存；
  取消；不阻塞事件循环。
- **1k 实体/5k 约束草图**：创建/编辑/求解/诊断/拖拽 p50/p95；worker 取消/超时；
  事件循环。
- **现有工具**：`scripts/bench/prepare.mjs` + `run.mjs` 可测 200/1000 changeset
  冷开；`perf.spec.ts` 测首帧/文档列表 FPS；`multibody-perf.spec.ts` 测 20/50/90
  body。
- **缺口**：没有 200/1000 特征树重建、没有 1k/5k 草图求解性能 harness；阈值/
  机器/fixture/seed 需 Owner 按 PB-SK/AT-12 批准后才能判达标。

---

## 6. 完成判据与状态规则

### 6.1 `F`（full）的最低证据包

一个 WP/矩阵行标 `F` 必须同时满足：

1. **Onshape live**：对应 W0 行 `onshapeEvidence.status=accepted`（不是 reviewed/
   captured）；有 `OS-LIVE-<rowId>-NN` 指针、`OS-*` 类型、第二人复核、无过期/
   supersede；UI/交互行必须有 `OS-UI/OS-DEF/OS-BEH/OS-ERR`；
2. **E0–E5 齐全**：契约/parser/版本/旧 fixture；单元 + StandaloneDb；真栈 e2e；
   几何/草图 oracle（几何行）；失败零写/undo/redo/push/冷开/跨 scope
   （`STATUS-DEFINITIONS` §1 `full` ⑥ 要求“单元 + 契约 + StandaloneDb + 真栈 e2e”）；
3. **E3/E4/E6 按行适用**：UI 行 E3；几何行 E4；性能敏感行 E6；
4. **StandaloneDb 证据**：E1 的 StandaloneDb 部分有私有 backend 可复核指针；
5. **无 jsdom-only**：触碰 iModel/RPC/native/schema/工具事务的 WP，缺 E2 不得标 F；
6. **无假成功**：`ok:true+status=1`、静默 no-op、last-healthy 当 current、
   近似几何冒充精确，全部为红；
7. **证据治理**：能力账本/矩阵/接口冻结/例外/文档索引同 PR 更新；证据版本/过期/
   supersede 可查；公共仓无私有路径/原始证据；
8. **Owner/ARB 签字**：AIRR/ADR 已批准；产品启用另需 CCB/release owner；
9. **发布证据**（若宣称发布）：artifact/provenance/SBOM/签名/verify-stack。

### 6.2 状态阶梯与“完成”口径

- `F`：七维证据齐全；可称“已完成/已实现”。
- `U`：产品入口可用；**不等于** `F`，不得称完成。
- `S`：有真栈/隔离证据但默认 off；**不叫完成**（矩阵 D-P1-04）。
- `P`：有真实实现但缺项；必须列 `missing[]`。
- `C`：只有契约/设计，无执行路径。
- `M`：无契约/无实现。
- `B`：blocked-license / blocked-kernel / blocked-design；不得当完成。

**当前判定**：W0 accepted=0，因此所有 P1-A 行最多 `S/P/C/M/B`；**没有任何行可标
`F`，Phase 1-A 未完成**。

### 6.3 证据新鲜度与拒绝规则

- `reviewed` 只能用于设计参考；`accepted` 才能验收。
- Onshape 版本/行为变化 → 旧证据 `superseded`，必须指向新证据；不得沿用。
- 证据与矩阵行 ID 一一绑定；一个行可多条证据。
- 失败/跳过必须如实记录为 failed/not-run；**skip 不是 pass**。
- 发现矩阵/账本不一致、无 pointer 的 accepted、私有路径泄漏 → `verify-*` 必须
  非零；发布门必须拒绝。

---

## 7. CI 与命令清单

### 7.1 仓库真实存在的命令（本次未修改任何 CI）

**构建顺序（shared → editor → viewer → web）**：

```bash
cd luban-cad
corepack pnpm@10 install
corepack pnpm@10 --filter @luban-cad/shared run build
corepack pnpm@10 --filter @itwin/editor-common --filter @itwin/editor-backend --filter @itwin/editor-frontend run build
corepack pnpm@10 --filter @luban-cad/viewer run build
```

**单元/类型/lint（与 `.github/workflows/ci.yml` 一致）**：

```bash
cd luban-cad
corepack pnpm@10 --filter @luban-cad/shared test
corepack pnpm@10 --filter @itwin/editor-backend test
corepack pnpm@10 --filter @itwin/editor-frontend test
corepack pnpm@10 --filter @luban-cad/viewer test
corepack pnpm@10 --filter @luban-cad/web test
corepack pnpm@10 --filter @luban-cad/web exec tsc --noEmit
corepack pnpm@10 --filter @luban-cad/web lint
```

**真栈 e2e**：

```bash
cd luban-cad/apps/web
corepack pnpm@10 test:e2e                      # tsc -p tsconfig.e2e.json && playwright test
corepack pnpm@10 exec playwright test e2e/<spec>.spec.ts
```

**专用隔离栈 runner（需真实隔离栈 + 环境变量）**：

```powershell
powershell -NoProfile -File scripts/e2e-sketch-v2.ps1 [-OutputMode enforce|off]
powershell -NoProfile -File scripts/e2e-rpc-v2-write.ps1 -Mode enforce|shadow
powershell -NoProfile -File scripts/e2e-workspace-runtime.ps1 [-Modes on,off,invalid] [-TestMatch <regex>]
```

**Corpus / live 重放**：

```bash
node scripts/parity/run-batch.mjs --batch <batch.json> [--out <report.jsonl>] [--grep <regex>]
```

**栈验收 / 发布门**：

```powershell
powershell -NoProfile -File scripts/quickstart.ps1
powershell -File scripts/verify-stack.ps1 [-SkipBaseline] [-ContractGateMode Dev|Release]
powershell -File scripts/release-gate.ps1 -ExpectedSha256 <sha256> [其他参数]
```

**证据/矩阵/账本校验**：

```bash
node scripts/parity/build-phase1-parity-matrix.mjs
node scripts/parity/verify-phase1-parity-matrix.mjs
node scripts/parity/build-onshape-w0a-checklist.mjs
node scripts/parity/build-onshape-w0b-checklist.mjs
node scripts/parity/build-onshape-w0-queue.mjs
node scripts/parity/verify-onshape-evidence.mjs
node scripts/parity/build-capability-ledger.mjs
node scripts/parity/verify-capability-ledger.mjs
node scripts/parity/build-public-catalog.mjs
node scripts/parity/verify-public-catalog.mjs
node scripts/parity/build-airr-coverage.mjs
node scripts/parity/verify-phase1-execution-backlog.mjs
```

**契约/清单/ci 覆盖门**：

```bash
node scripts/check-contract-freeze.mjs
node scripts/check-modeling-freeze.mjs
node scripts/check-rpc-validator-freeze.mjs
node scripts/check-contract-bundle.mjs --mode ci
node scripts/check-ci-test-coverage.mjs
node scripts/check-release-hygiene.mjs --mode ci
node --test scripts/feature-manifest/feature-manifest.test.mjs
node scripts/map-harness/run-all.mjs --skip-registry
node docs/parity/validate-registry.mjs
node scripts/e2e-baseline.mjs --input <report.json> [--out <baseline.json>] [--fail-on-unexpected]
```

**冷开基准（200/1000 changeset）**：

```bash
node scripts/bench/prepare.mjs create --count 200 --out <dir> --hub-url <isolated-hub> --yes
node scripts/bench/run.mjs --fixture <manifest.json> --out <dir> --count 200 --arm baseline --mode cold --samples 5 --hub-url <isolated-hub>
```

### 7.2 当前 CI 覆盖与不覆盖

- `.github/workflows/ci.yml` 覆盖：Rush 构建、workspace 安装、契约/建模/RPC
  validator freeze、contract bundle、运维脚本 `node:test`、release hygiene、
  首方包构建、web 生产 build、测试覆盖门、单元测试、tsc/lint、MAP harness/
  registry、BFF、compose/k8s 静态姿态。
- **不覆盖**：真栈 e2e（需 docker 栈 + MS + 浏览器）、发布镜像 e2e、backend 全量、
  native ctest（需 self-hosted）。因此 E2/E5 证据不能依赖公开 CI 绿灯。

### 7.3 建议的 gate 脚本（建议，本次不创建、不改 CI）

1. `scripts/gate/p1a-evidence-gate.mjs`（建议）：
   - 依次运行 §7.1 的矩阵/证据/账本/public catalog 校验；任一非零即失败；
   - 加载 `phase1-parity-matrix.json`，断言 145 行、计数/ID/枚举；任何
     `acceptanceStatus=passed` 必须有 `onshapeEvidence.status=accepted`+pointer；
   - 断言任何 `F` 行具备 E0–E5（按行加 E3/E4/E6）的机器可读证据清单；
   - 断言 W0-A/W0-B/W0-C 计数与 accepted 指针；无 pointer 的 accepted 直接拒绝；
   - 扫描公共仓文档/JSON 的私有路径/令牌/原始证据；fail-closed；
   - 输出 sanitized JSON/Markdown 报告。
2. `scripts/gate/p1a-nightly.ps1`（建议）：
   - 起隔离栈后串行运行 `e2e-sketch-v2.ps1`（enforce+off）、`e2e-rpc-v2-write.ps1`
     （enforce+shadow）、`e2e-workspace-runtime.ps1`（on/off/invalid）、corpus
     batch、`verify-stack.ps1`；任何 skip 记为 not-run；
   - 证据落独立目录并脱敏；不让 skip/缺环境变成绿。
3. `scripts/gate/p1a-perf.mjs`（建议）：
   - 包装 `scripts/bench/prepare.mjs`/`run.mjs` 做 200/1000 changeset 冷开；
   - 新增（未来）1k 实体/5k 约束草图性能 harness；记录机器/commit/fixture/seed；
   - 阈值未获 Owner 批准前只输出基线，不判“达标”。

> 以上脚本名是建议，**目前不存在**；本次任务不创建脚本、不修改
> `.github/workflows/ci.yml`。

---

## 8. 缺口与风险汇总

| # | 缺口/风险 | 影响 | 建议处置 |
|---|---|---|---|
| R1 | W0 accepted=0（仅 5 reviewed） | 任何行不能标 `F`；E3 全面缺失 | 按 W0-A/W0-B/W0-C 队列采集 + 第二人复核 |
| R2 | 公开仓无产品 StandaloneDb harness | E1 不完整 | 私有 backend 提供可复核指针/报告；WP 证据表登记 |
| R3 | 树仍是扁平 `FeatureTreeEntry`，无 ports/typed rows | S2-01/02 及多输出无法验收 | S2-01/02 AIRR 批准后实现并加真栈 |
| R4 | 无 preview 零写真栈 spec；commit 失败 receipt 缺失 | S2-05、S7-04 不能 F | 新增 ECSql/帧双 oracle 的 preview/commit spec |
| R5 | 无 `applyOpGroup` 一组一 undo 公开 e2e；X-15 | S2-06 不能 F | C7 接入产品命令 + 组 e2e + push 边界 |
| R6 | 无 W4 11 类 0 silent retarget 真栈矩阵 | S1-02/03/04 不能 F | 建立逐类矩阵；正例+四态负例 |
| R7 | 无 solved+DOF0 真栈；无 worker crash/cancel 注入 | S3-02/03/06 不能 F | conformance 向量 + 故障注入 + 性能 harness |
| R8 | 无迁移分类器/旧 fixture/报告/回滚真栈 | S1-05、S4-MIG、S6-05 不能 F | 私有 fixture + 公共脱敏指针 + 回滚演练 |
| R9 | 无 200/1000 特征重建、1k/5k 草图性能 harness | E6 不能判 | 新 harness；Owner 批准阈值/机器 |
| R10 | 公开 CI 不跑真栈/nightly；skip 可能被误当绿 | E2/E5 无持续门 | 建议 nightly runner；skip=not-run |
| R11 | reviewed 与 accepted 混淆；`E1..E9` 验收编号与证据等级同名 | 状态虚高 | 本文 §1.2 口径；gate 脚本拒绝无 pointer accepted |
| R12 | FreeCAD/内部惯例/纯函数 Playwright/jsdom 被误当 E2/E3 | 虚假完成 | §2.4 清单；评审逐项核对测试类型 |

---

## 9. 不宣称

- 不宣称任何 WP 已通过、已实现、已产品启用；本文是**测试计划**，不是已通过证据。
- 不宣称 W0-A/W0-B/W0-C 已采集；当前 accepted=0、reviewed=5、not-collected=140。
- 不宣称任何行可标 `F`；无 accepted 证据不得 `F`；无真栈不得宣称完成。
- 不宣称 Onshape 全量已覆盖、Phase 1 已完成、FreeCAD 可直接复用。
- 不宣称性能达标；PB-SK/AT-12 数值仍 Pending。
- 不宣称 G0/G1/G2/G3/Stage/release；Gate 不变：**G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、无 release**。
