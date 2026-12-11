# v2 执行进展检查点（2026-12-09）

> 状态：**工作树进展汇总；不是 AIRR/ADR/CCB 批准、不是完成、不是产品启用、
> 不是 1:1、不是 Gate/Stage/release 证据。** 全部改动未 commit/push/publish；
> 新能力默认 off/test-only flags；真实用户数据未触碰。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**

---

## 1. 已交付切片（默认 off）

| 域 | 切片 | 关键证据 | 真栈/测试 |
|---|---|---|---|
| C13 Region | attach/merge + lineage root transfer + 批次级共享顶点移动 | `C13-REGION-COMPLETION-EVIDENCE` | 真栈 **240/240**；私有全量见下 |
| C13 UI | gated 注册 + conic attach 用户路径 + 闭环 UI e2e | `C13-PRODUCT-REGISTRATION-GATED`、`C13-CONIC-ATTACH-*` | UI e2e undo-on/baseline 各 **3/3** |
| C13 rho | conicRho 尺寸 | `C13-CONIC-RHO-DIMENSION-EVIDENCE` | shared/web/私有 targeted PASS |
| C13 conic 约束 | exact-solver spike + ADR Draft（推荐 B 独立后端） | `CONIC-ENTITY-CONSTRAINT-SPIKE`、`ADR-P1A-CONIC-CONSTRAINT-SOLVER-DRAFT` | 43/43 test-only；生产仍 fail-closed |
| K10 | A1 worker/真栈、A2 persisted/chord、A1 spanIndex 缺陷修复 | `K10-A1-*`、`K10-A2-*` | A1 63/63；A2 四阶段 **265/265** |
| C4 | 迁移服务 + additive RPC + Web HITL UI + UI 真栈 2 跑 4/4 | `C4-MIGRATION-*`、`C4-MIGRATION-WEB-UI-TRUE-STACK` | 真栈 **75/75**；Web UI 真栈 2 跑 4/4（mappable apply/verify/recreate-only/零写/冷开）；修复 JSON `null` partStudioId；undo 可逆口径待裁 |
| W-03 | `createSketchV2` 原子元素+空 design + SketchDialog enforce | `V2-SKETCH-CREATION-EVIDENCE` | 真栈 **50/50**；output enforce undo 2 步 |
| C2 W-04 | Line/Rectangle/Circle/Point/Arc/Polygon/Spline 的 v2 写路径 | `C2-W04-*` | unit；line 已被 attach UI e2e 真栈覆盖 |
| C2 W-05/W-12 | v2 Delete（级联/rooot fail-closed）+ 顶点拖拽（共享 all-owner） | `C2-W05-DELETE-DRAG-V2` | unit |
| C2 W-08 | v2 Trim/Extend/Split（复用现有 op、lineage/attachments、约束显式删除、fail-closed） | `C2-W08-TRIM-EXTEND-SPLIT-V2` | 新增 29/29；targeted 114；web 243/4359 |
| C2 W-06 | 全部约束（Pierce 除外）+ glyph 显示/拾取/Delete + hover | `C2-W06-*` | unit |
| C2 W-02/W-07 | 尺寸显示 + 创建（7 subfamilies）+ 内联编辑 | `C2-W07-*`、`C2-W02-*` | unit |
| W-16 | v2 草图编辑入口（三路，不开 legacy 对话框） | `W16-V2-SKETCH-EDIT-ENTRY` | unit |
| C3 | `getSketchV2Output` 只读 RPC + Web FeatureDialog/HoleDialog 消费 + extrude/revolve/hole/loft/sweep v2 + RegionRef 选择 + Web revolve UI | `C3-V2-OUTPUT-READ-RPC`、`C3-V2-OUTPUT-WEB-CONSUMPTION`、`C3-V2-EXTRUDE-PROFILE`、`C3-V2-REVOLVE-PROFILE`、`C3-V2-REVOLVE-WEB`、`C3-V2-REGION-REF-SELECTION`、`C3-V2-HOLE-POSITIONS`、`C3-V2-LOFT-SWEEP-PROFILE` | RPC **277/277+252/252**；extrude **52/52**（runner 扩到 **70/70**）；revolve **45/45**（1000π/250π）；RegionRef **70/70**（10π vs 5π）；hole **45/45**（500−15π / 500−23.4375π）；loft/sweep **63/63**（500、1750/3→1000）；upToVertex **65/65**（500→800）；Web revolve jsdom 396；Web HoleDialog jsdom 93（候选仅 output/positionRefsV2/off 零新 RPC）；Web loft/sweep jsdom 559（有序 sectionRefs/profileRegionRefs/pathRefV2）；Web upToVertex jsdom 448（endVertexRefV2）；私有 v2 写安全清单含 loft/sweep/booleanAdd·Subtract（71/71）；Hole Web UI e2e 标准矩形 3/3（500→484.2928，rel 1.6e-6） |
| v2 端到端 | UI 创建 v2 草图→圆→Fix→直径→output→FeatureDialog extrude→body→undo/redo→冷开；underconstrained fail-closed | `V2-SKETCH-EXTRUDE-UI-E2E-EVIDENCE` | UI 真栈连续 3 跑各 **2/2**；体积 1570.7806 mm³（π·10²·5，rel 1e-5）；顺带最小修复 1.0.5 legacy-inline `getFeatureTree` v2 投影 |
| S1 | 身份生命周期 shared（TopologyRef/RegionRef/tombstone/lineage/replay） | `S1-IDENTITY-LIFECYCLE-SHARED` | 25/25 internal |
| S2-01 | 历史 schema/ports/legacy main | `S2-01-HISTORY-SCHEMA` | 32/32 internal |
| S2-02 | 多输出 ports internal schema（不导出；D-R5 未决） | `S2-02-PORTS-MULTIOUTPUT-SCHEMA` | 22/22；S2-01+02 54/54 |
| S2-03 | history insert/delete/reorder/rollback 内部 schema（不导出；无执行） | `S2-03-HISTORY-EDIT-SCHEMA` | 26/26；S2 系列 130/130 |
| S2-04 | suppression/fault/pending 内部状态 schema（不导出；无执行） | `S2-04-HISTORY-STATE-SCHEMA` | 31/31；S2 系列 161/161 |
| S2-05 | preview/commit plan 内部 schema（不导出；无执行） | `S2-05-HISTORY-PREVIEW-SCHEMA` | 29/29；S2 系列 190/190 |
| S2-06 | undo group 内部 schema（不导出；无执行） | `S2-06-HISTORY-UNDO-GROUP-SCHEMA` | 43/43；S2 系列 233/233 |
| relations | shared 契约 + Mirror 全栈（create+edit；真栈 e2e）+ pattern shared/Web/私有 + 隔离真栈裸 RPC + create/manage（linear+circular）UI e2e（下游 RegionRef re-pin 未做；默认 off） | `R-SKETCH-RELATIONS-*` | shared 70/2428（+58）；Web Mirror 17/17 + Pattern 23/23；私有 relation 33/33；Pattern 真栈裸 RPC **2×106/106**；Pattern UI e2e **2 跑 4/4**；Manage UI e2e **2 跑 6/6**；Circular manage **2 跑 5/5**；Mirror Edit e2e **2 跑 5/5**（+开发 run1 3/5 测试侧修复）；Mirror create e2e 3 跑 3/3 |
| S5-01/02/03 | manifest runtime / 21 类型 params strict schema / FeatureDefinition-OpDefinition 21/21 | `S5-01/02/03-*` | 37+41+52 internal |
| S5-06（部分） | manifest/ledger/registry 公共离线交叉一致性校验（CI 已接线；未在 GitHub 执行） | `S5-06-FEATURE-PLATFORM-CONSISTENCY`、`R-GOV-CI-GATE-WIRING` | 21/21 node tests；真实仓库 PASS（ledger 机械重生成，0 状态变化）；7 门本地 exit 0；UI form 未消费/GitHub 首跑待确认 |
| S7（Draft） | v2-only UI 框架 ADR（单一元数据源/树/表单/诊断/选择/HITL/迁移） | `ADR-P1A-S7-UI-FRAMEWORK-DRAFT-2026-12-10` | —（Draft；Pending Owner/ARB） |
| R-SKETCH-24 READY | 设计读数真实写状态、showExpressions、relation-product 显示/拾取/编辑过滤、退出后最后草图灰显（会话内） | `R-SKETCH-24-READY-SUBSET-WEB` | 50 定向；web 255/4646；无真栈/视觉基线；DOF/Region fill/solved 仍 blocked |
| v2 删除 | `deleteSketchV2` shared+私有+Web 接线（默认 off；引用守卫/幂等/undo；真栈 82/82） | `V2-SKETCH-DELETE-IMPLEMENTATION`、`V2-SKETCH-DELETE-WEB` | 私有定向 30/30；Web 定向 179/179；shared 63/2213；私有全量 4709 |
| design 信封 | unavailable 恰一 canonical/元素 id 形状 + W-16 legacy 分类修复（默认 off） | `V2-SKETCH-DESIGN-UNAVAILABLE-ENVELOPE-FIX` | shared 63/2218；私有定向 49/49；web 244/4446 |
| 尺寸表达式 | v2 expression Phase A（shared+私有+Web 输入/显示；默认 off；nominal 快照/11 子族域门/漂移守卫）+ true-stack e2e | `V2-SKETCH-DIMENSION-EXPRESSIONS-PHASE-A`、`-WEB`、`R-SKETCH-14-16 E2E` | shared 64/2241（后续 66/2298）；私有定向 394；Web 定向 182；真实 worker area≈100；e2e 2 跑 5/5（`10*2`/200 mm²） |
| driven 尺寸 | Web v2 driven/reference 切换/显示（默认 off；solved 可用则显示、否则 nominal+ref）+ true-stack e2e | `C2-W02-DRIVEN-DIMENSION-UI`、`R-SKETCH-14-16 E2E` | Web 定向 103；e2e 2 跑 5/5（driven `(ref)`/solved 20/undo/冷开） |

## 2. 集成验证快照（最终顺序全量独立复跑；非并发）

> 2026-12-09 23:34–23:42 顺序复跑：shared → private → web，均 exit 0，
> 0 failed；以下数字为最终树。

- shared：**70 files / 2428 tests PASS**（2026-12-10 loft/sweep + upToVertex +
  deleteSketchV2 + design 信封 + 尺寸表达式 Phase A + S2-02..06 + relations
  Mirror/Pattern 契约后）。
- web：**261 files / 4720 tests PASS**（`tsc --noEmit`/ESLint/build 由各切片验证；
  集全量 PASS；4720 含 Web Hole/W-08/loft·sweep/upToVertex/删除/design 信封/
  Extend A1/尺寸表达式/driven/拾取与 toast/driven solved 运行时/Web Mirror +
  Web Pattern/R-SKETCH-24 READY/关系管理 edit-skip-delete + Mirror Edit 切片）。
- viewer：**20 files / 219 tests PASS**（Delete shortcut guard default-inactive；
  `dist` 已按源码重建）。
- 私有 backend：**4777 passed + 1 expected fail + 24 skipped，0 failed**
  （382 files passed +1 skipped；2026-12-10 C4 迁移修复后顺序全量复跑；
  relation 33/33、迁移定向 61/61（主会话独立）、`tsc` PASS）。**如实记录**：
  同树首次全量出现 1 个失败（N9SaveGuard 抑制直通用例，并行负载下；
  单文件复跑 14/14）；随后顺序全量 4777/0 failed、exit 0。此前集成也出现过
  ACIS 时序 flake 与既有 IPC close/save 超时，单跑/分组复验均绿；不隐瞒。
- 契约：`interfaceVersion` 仍 **1.90.0**（未发布列车；CCB 未签收扩大 scope）。
  当前工作树 freeze：contract `sha256:1532c2a4b5f8…`、rpc-validator
  `sha256:b0abdfaefcc4…`、modeling `sha256:31ee40ec4a84…`（37 modules；含
  `RegionRefV2.designHash`、尺寸表达式、relations mirror/pattern additive
  modeling 变更，需 CCB 审计）；
  `--mode ci` PASS；`--mode release` 仅因 `source.dirty` FAIL。
  另：CI 接线发现 ledger 陈旧后机械重生成（126 行、44 行仅 contractRef 行号，
  **0 状态变化**）并重生成 bundle（仅 generatedAt/dirty/ledger 哈希）。
- 真栈证据：C0 D-07 裸 RPC 负例 **2 跑 65/65（8/8 expected、0 unexpected、
  零写指纹、冷开字节一致）**；Pattern 真栈裸 RPC **2×106/106**（create/update/
  count 收缩恢复/skip/delete/gate off/undo/cold，3 Regions π，零写 7 场景）；
  Pattern UI e2e **2 跑 4/4 expected（linear 60 mm³ rel 4.7e-16；circular
  1500π rel 9.98e-6；seed-at-center 零写）**；Manage UI e2e **2 跑 6/6
  expected**（edit 3→2/2 Regions、skip/delete mirror/pattern、零写负例；
  下游 extrude RegionRef 陈 pin fail-closed，生产重建 40/20 mm³）；Circular
  manage UI e2e **2 跑 5/5**（count 3→2/2×100π、skip/delete、1000π/500π 重建）；
  Mirror Edit e2e **2 跑 5/5**（换轴一次 updateRelation、IDs 保留、2×100 mm²、
  1000 mm³ 重建）；表达式/从动/画布拾取 e2e **2 跑 5/5**（`10*2`/200 mm²、driven solved 20、
  孔位 500−5π、stale-output 零写）；特征 UI 缺口 e2e **2 跑 4/4**
  （symmetric 500 / boolean 2000→1960 / revolve 1200.10 mm³）；Hole 变体 e2e
  **2 跑 4/4**（tip 493.09 / upToNext 500−5π / 3 点 500−15π；up-to-face 契约不支持）；
  C13 Region 240/240、attach UI 3/3×2、C4 75/75、K10 A1 63/63、
  K10 A2 265/265（4 phases）、C3 output 277/277+252/252、C3 extrude 52/52
  （RegionRef 切片扩展到 70/70）、C3 revolve 45/45、C3 RegionRef 70/70、
  C3 hole positions 45/45、C3 loft/sweep 63/63、C3 upToVertex 65/65、W-03 50/50、
  v2 UI 端到端 3 跑 2/2、Hole Web UI e2e **标准矩形 3/3 + 圆板回归 3/3**
  （真实内核：500→484.2928171 vs 500−5π rel 1.6e-6、undo/redo/冷开、under
  零写；缺陷 A/B/C 已修复，run18–20 失败历史保留）、v2 删除 **82/82**、
  sweep/upToVertex/loft UI e2e **3 跑 4/4**（sweep 500、upToVertex 500、loft 1000）、
  delete Web UI e2e **3 跑 5 expected/0 flaky**（取消/树删/引用 fail-closed/解引用）、
  孔变体+画布拾取 e2e **3 跑 6/6**（counterbore 474.8687、countersink 480.1042、
  pick miss 零写/命中等价）、upToVertex 画布拾取 4/4 三跑（500 mm³）与
  Trim/Split toast 稳定码 e2e、
  Trim/Split/Extend UI e2e Phase B **run4–6 各 7/7 PASS、0 flaky**：Trim 500、
  Split 矩形（D1 修复后 + 重新约束）500 rel ≤1.2e-16、Extend A1 端点合并
  region 101.5696→Extrude 507.848 rel 0、undo/redo/冷开；内部交点 A2 仍 BLOCKED。
- **发布卫生缺口（如实）**：`dist-backend` 内 packaged shared Feature RPC 仍为
  1.86.0，而源码为 1.90.0；release hygiene 检查因此 FAIL（未发布产物，非本批
  切片引入）。发布前必须重新产出 backend artifact/配对发布。

## 3. 1.90.0 未发布列车 scope（CCB 待签）

- SK-C13：`createEntity.vertexAttachments` / `mergeVertices` /
  `transferVertexLineage`、`conic` 可写、`conicRho` 尺寸。
- C4：`getSketchV2MigrationReport` / `applySketchV2Migration` /
  `verifySketchV2Migration`（默认 off）。
- C3：`getSketchV2Output`（默认 off）。
- W-03：`createSketchV2`（默认 off）。
- K10：fitSpline A1/A2 包根导出（纯函数；D2 独立 freeze 仍开放）。
- 所有新增路径默认 off/测试 flags；无 capability 翻转、无 release。

## 4. 仍开放（下一步优先级）

1. **v2 feature 家族广度**：extrude/revolve/boolean/hole/loft/sweep/upToVertex
   的 shared+私有消费与 Web 接线均已完成（默认 off）；Hole Web 真栈 UI e2e
   标准矩形+圆板已 PASS，并借该证据修复 3 个真实缺陷（A 矩形 midpoint draft
   绑定 62/62、B h/v 尺寸 worker 缺口真栈 28/28、C solved 轮廓提取真栈 27/27，
   提取器 v4）；sweep/upToVertex/loft UI 真栈 e2e 已 3 跑 4/4 PASS；下一步：
   delete/trim 的 UI 真栈 e2e、剩余特征族与产品启用。
2. **C2 编辑工具**：Trim/Split/Extend A1 v2 已做并在真栈 PASS（D1/A1 关闭）；
   待裁 **Split 后约束保留/重建语义（D2）** 与 **Extend 内部交点 A2**（BLOCKED，
   SK-E02 live 未采集）；offset/fillet/chamfer 未实现（Draft ADR 编制中）；
   关系：Mirror 全栈默认 off 已做，linear/circular pattern shared schema/展开
   与 Web 工具已做（私有 materializer/真栈 e2e 后置）；slot 仍 blocked
   （SK-C21）、transform 一次性 op 待裁决；external refs/Use/Pierce 未实现。
3. **v2 表达式/Slot/Text/Intersection-Quadrant**：契约与 solver/内核门。
4. **S2 执行/多输出/历史编辑**（S2-02 内部 ports schema 已做；执行/垂直切片
   待 D-R5/D-R6）、**S3 worker 诊断/交互**、**S5-04+ RPC/1C/交叉一致**、
   **S7 UI 框架**。
5. **C5 v1 删除**：仅在 C2–C4 对等/迁移/回滚完成后；当前 v1 仍是默认写路径。
6. **CCB/产品启用/配对发布**：能力翻转、one-undo 默认、live/W0 证据、release
   manifest/SBOM/签名；当前全部未做。
7. **许可/内核**：ACIS/STEP/healing/libslvs/TrueForm/绳墨边界不变；
   conic 约束 native/独立后端待 ADR/Owner/ARB。

## 5. 注意

- 本检查点不替代各证据文档与 AIRR/ADR；任何能力状态以代码/测试/证据为准。
- 工作树包含大量未提交改动；发布前必须 clean bundle、CCB 签收、配对发布与
  `verify-stack`。
- 不宣称 Onshape 1:1、v2 全量、C2/C3/C4/C5 完成或 v1 退役。
