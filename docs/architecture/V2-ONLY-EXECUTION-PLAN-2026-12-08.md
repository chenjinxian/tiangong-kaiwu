# v2-only 执行计划与全量任务表（2026-12-08）

> 状态：**Proposed execution plan；不是 AIRR/ADR 批准、不是实现授权、不是完成、
> 不是 Gate/Stage/release 证据。**
> 依据：`OWNER-DIRECTIVE-V2-ONLY-2026-12-08.md`、`OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`、
> Phase 1 总计划、C13/K10 实现计划与私有 backend 审计、
> `V2-ONLY-PUBLIC-CLEANUP-REGISTER`、`DOCS-CLEANUP-REGISTER`。
> 原则：**v2 是唯一前进路线；不新增 v1 DTO/legacy 捷径/独立副本；默认 off；
> 无 accepted 不得 `F`；清理先审计/HITL/备份；不伪造。**
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**

---

## 0. 当前基线（事实）

- shared：`conic` v2 kind/schema/validator/sampler；Normal line+fitSpline 目标策略
  （v2 only）；shared 1843 tests PASS；web build PASS。
- 私有 backend：C13 conic 开放 wire（B2a/B1/B3a）已实现，317 tests PASS，
  native worker smoke PASS；默认 off。
- v2 显示/拾取（B01 S0/S1/S2）：已实现，隔离真栈 2/2 PASS ×3；web 214/3575、
  viewer 20/217 PASS；只读/零写；默认 off。
- C13-W1 `Sketch.Conic` 工具：已实现，默认构建不注册；**build-time
  `VITE_SKETCH_V2_EDITOR=enforce` + `VITE_SKETCH_V2_MODE≠off` 条件注册已实现
  （gated registration；capability 仍 gated，不是产品启用）**；web 216/3641 PASS；
  隔离真栈 UI e2e **2/2 PASS（当时为 test-only 注册）**，含写目标切换零写；修复
  `design-not-v2` id-space seam；产品未启用/无 CCB。证据
  `C13-PRODUCT-REGISTRATION-GATED-EVIDENCE-2026-12-09.md`。
- K10：Owner 选 A1；**A1 第一实现切片完成（默认 off）**：shared evaluator/
  sampler/descriptor + 私有 derived-curve mapping、clamped/N=2/natural N>2 exact
  Normal；web 工具/glyph 与 fitSpline 显示/拾取默认 off；worker conformance
  8/8 + 隔离真栈 63/63；A2 persisted/chord 默认 off 已实现（worker 8/8 +
  292xx 四阶段 265/265，A1 spanIndex 缺陷已修复）；生产未启用、K10 gated；
  仍待 web 真栈 UI/live/CCB。
- 清理：公共/文档/私有三份审计寄存器；已删除 6 个过期无入链文档（备份
  `BACKUP-20261208-224522`）；主线指针、K10 v1 推荐、Architecture TrueForm、
  freeze/RPC/ADR 状态已收口。
- C13 one-undo：`SKETCH_V2_OUTPUT_UNDO_GROUP` 已实现，默认 off；隔离真栈 on
  195 checks（undoCount=1）/ off 194 checks（undoCount=2）；产品启用待 CCB。
- 未实现：C13 产品启用/capability（build-time gated registration 已实现，仍非
  产品启用）；C13 Region root transfer/真栈已闭合；C4 additive RPC + 真栈 **75/75**
  + default-off Web HITL UI 已闭合（真实数据迁移/CCB 未做）；
  S2 执行/S3/S5-03..08/S7；C2 工具族（Line/Rectangle/Circle/Point/Arc/Polygon
  + W-06 约束全量（Pierce 除外）+ 约束 glyph/拾取/Delete + v2 尺寸只读显示 + 尺寸创建
  （h/v/minDist/angle/diameter/radius/conicRho）+ 内联编辑 + Delete/顶点拖拽
  已做；Spline v2 创建已做；**Trim/Extend/Split v2 写路径已做**（默认 off/
  jsdom；Trim/Split（D1 修复）/Extend A1 真栈 UI 均 PASS，内部交点 A2 仍
  BLOCKED，Split 后约束保留语义待裁）；尺寸表达式 Phase A（shared+私有，默认
  off）与 Web 表达式输入/显示 + driven/reference 切换/显示（jsdom）已做，
  auto-driven/传播后置；relations shared 契约 + Mirror 全栈（shared/私有/Web/
  真栈 UI e2e）已做，linear/circular pattern shared schema/展开 + Web 工具已做
  （私有 pattern 亦已默认 off 完成；真栈后置）；offset/fillet/chamfer/
  Bezier/Midline 后置；W-16 v2 编辑入口已做）；C3 v2 output 只读 RPC
  （真栈 277/277+252/252）+ Web FeatureDialog/HoleDialog 消费 + 私有 extrude
  v2 profile（真栈 52/52→70/70）+ revolve v2 profile/axisRefV2（45/45，
  1000π/250π）+ RegionRef 选择（70/70，10π vs 5π）已做；**v2 草图→extrude
  UI 端到端真栈 3 跑 2/2 全绿**（1570.78 mm³/undo/redo/冷开/underconstrained
  零写）；Web v2 revolve（稳定轴下拉 + regionRefs）已做；hole
  `positionRefsV2` 稳定孔位（真栈 45/45，500−15π / 500−23.4375π）+ Web
  HoleDialog 默认 off 接线（jsdom）+ 变体/画布拾取真栈 e2e（3 跑 6/6：
  counterbore/countersink/pick）已做；loft 有序 `sectionRefs` + sweep
  `profileRegionRefs`/`pathRefV2`（真栈 63/63，500、1750/3→1000）已做；
  extrude upToVertex `endVertexRefV2`（真栈 65/65，500→800）已做；Web
  loft/sweep UI（jsdom）与 Web upToVertex 目标拾取（jsdom）已做；W-03
  `createSketchV2`（原子元素+空 design，真栈 50/50；output enforce 下
  undo 2 步）已做；v2 RegionRef/hole/loft/sweep/upToVertex 持久身份已入
  特征 params；**Hole UI 真栈 e2e 标准矩形+圆板已 PASS**（并修复 A/B/C
  三缺陷）；**v2 删除 `deleteSketchV2`（默认 off；真栈 82/82）+ Web 删除
  接线（jsdom）已做**；v2 删除 Web UI 真栈 e2e 3 跑全绿；loft/sweep/upToVertex
  UI 真栈 e2e 已 3 跑 4/4 PASS；产品启用后置。

---

## 1. 工作流与任务表

### A. 清理收口（可与 B/C/D 并行）

| ID | 任务 | 前置 | 状态 | 证据/门 |
|---|---|---|---|---|
| V2-A01 | 文档清理剩余 DCR-006..009/012/024..030（update/archive；不删 ADR/AIRR/证据） | 备份 | **done**（第二轮/第三轮 update/annotate 完成，见 DOCS-CLEANUP-REGISTER §8.1/§8.2） | 仅剩 DCR-012 运行时能力/账本重生成（CCB）与 archive→HISTORY 未列项；无删除 |
| V2-A02 | 代码清理 B/C/D：重复注册、Slot/Mirror/Pattern/Transform legacy 标记、dead/duplicate | 寄存器 | pending | 引用/测试；C 类不删 |
| V2-A03 | 过时数据：可再生成 dist/cache 清理重建；用户/证据数据清单 HITL | 备份 | pending | 重建/回滚 |
| V2-A04 | Slot 伪 full 口径：ledger/capability/文档；运行时翻转另走 CCB | D-R1 | pending | capabilities/ledger 测试 |

### B. v2 前置（关键路径）

| ID | 任务 | 前置 | 状态 | 证据/门 |
|---|---|---|---|---|
| V2-B01 | v2 曲线/顶点/约束显示与拾取（public web/viewer；严格 v2 design，不用 v1 DTO） | AIRR 批准 | **S0/S1/S2 完成**；真栈 2/2 PASS ×3；web 214/3575、viewer 20/217 PASS | 仅 S0/S1/S2 范围；solved/Region/glyph/tools 另算 |
| V2-B02 | v2 草图工具壳（C13 W1；默认构建不注册；消费 applyV2Edit） | B01 | **done**（默认构建不注册；build-time enforce+v2≠off gated registration done；web 216/3641；隔离真栈 UI 2/2 PASS；硬化完成） | 无 CCB；产品未启用 |
| V2-B03 | v2 真栈 harness：create/update/rho/invalid/undo/冷开 | B01/C13 | **C13 PASS 193/193**；worker 身份已修；**one-undo 默认 off；on 195/off 194 + W1 UI flag-on one-undo/flag-off 2-step PASS** | 隔离真栈证据；产品未启用 |
| V2-B04 | 契约版本/CCB 包：shared conic/normal、backend extractor v2、freeze/bundle/interfaceVersion | 实现稳定 | **CCB packet done**（`PHASE-1A-CONTRACT-CCB-PACKET`）；待 CCB/Owner | 未批不发布；bundle release 需 clean LF 树 |

### C. C13 Conic

| ID | 任务 | 前置 | 状态 | 证据/门 |
|---|---|---|---|---|
| V2-C01 | shared conic schema/sampler | — | **done** | 1843 tests |
| V2-C02 | backend 开放 wire（3-point + sampler、设计接线、profile/output） | C01 | **done** | 317 tests + native smoke |
| V2-C03 | 闭环 Region / shared-vertex/merge 编辑 op ADR + IR lineage | C02 | **Draft ADR + spike + default-off 生产切片 + root transfer/批次移动 done**：shared attach/merge/transfer、私有 planner/lineage restamp/port owner-set/extractor v3/closed conic gate；隔离真栈 **240/240**（undo/redo/cold reopen/零写）；1.90.0/freeze/bundle `--mode ci` PASS | 生产默认仍 fail-closed；待跨 feature preflight/UI 拖动/capability/CCB |
| V2-C04 | C13 W1 工具/UI（默认 off） | B01/B02 | **done**（默认构建不注册；gated registration done；序列/rho/确认/失败/取消；隔离真栈 UI 2/2；pin/右键/低风险已修）；**conicRho 尺寸 + 顶点附着用户路径 default-off 已实现**（105 targeted、web 3843 PASS） | entity-level 约束（spike→ADR draft）/expressions/闭环 UI 真栈/产品启用/CCB 未闭 |
| V2-C05 | C13 真栈 e2e + 几何 oracle + CCB | B03/C04/C03 | **e2e PASS 193/193 + Region 240/240**；W1 真栈 UI 2/2；产品注册 UI e2e undo-on/baseline 各 2/2；**attach 闭环 UI e2e undo-on/baseline 各 3/3**（line→conic 共享顶点/closed Region/undo/redo/cold reopen/零写）；conicRho 已实现；one-undo 默认 off；待能力启用/CCB | E4/E5；无 accepted 不得 F |
| V2-C06 | C13 退化/rho 创建期语义裁决 | Owner | pending | SK-C13 acceptance |

### D. K10 Normal

| ID | 任务 | 前置 | 状态 | 证据/门 |
|---|---|---|---|---|
| V2-K01 | shared Normal 目标策略 | — | **done** | 1843 tests |
| V2-K02 | fitSpline 求值语义 + v2 solver capability spike/ADR | 无 | **Owner 选 A1；Draft ADR + spike + A1/A2 实现完成（默认 off）**：shared A1 evaluator/sampler/descriptor + A2 persisted/chord；私有 derived-curve mapping；clamped/N=2/natural N>2 exact Normal；待 ADR/CCB | K10 仍 gated；不得 cubic/折线冒充 |
| V2-K03 | v2 fitSpline 实体 + Normal 映射（G1 only） | K02 | **第一切片 + natural N>2 方程 + nominal display/pick + worker conformance done（默认 off）**：每顶点一行、deterministic lineage、显式 coincidence；clamped/N=2/natural N>2 exact Normal；fitSpline 曲线/顶点稳定拾取；真实 worker+StandaloneDb conformance 8/8；隔离真栈 63 checks PASS（test-only flags）；private factory 未启用 | E2E：shared-vertex 耦合 line 系统、web 真栈 pointer/undo/冷开、CCB |
| V2-K04 | K10 v2 显示/工具/真栈/CCB | B01/K03 | **default-off web 工具+glyph done；worker conformance/真栈 RPC 链路 done**：FitSpline/Normal 未注册、normal glyph 独立、natural N>2 analytic tangent；worker+StandaloneDb 8/8、隔离真栈 63 checks PASS；private solver 默认 off | web 真栈 UI/pointer/undo/冷开、CCB |
| V2-K05 | Normal 共享端点/coincidence 语义与 conformance | K02 | pending | live/ADR；不假约束 |

### E. v2 平台广度（S1/S2/S3/S5/S7）

| ID | 任务 | 前置 | 状态 | 说明 |
|---|---|---|---|---|
| V2-E01 | S1 身份生命周期产品接线（Region/Naming/迁移） | Batch 1 条件批准 | **S1 shared identity lifecycle slice done**：TopologyRefV2/RegionRef/退役不变量/replay；internal 不导出；25/25、shared 1939 PASS | 私有持久化/NamingService 接线、BIS、StandaloneDb/真栈/冷开、CCB |
| V2-E02 | S2 history/ports/多输出/undo 组 | S1 | **S2-01..06 internal schema done**（均不导出）：ports、edit、state、preview、undo group；shared 68/2370 PASS；无 RPC/执行；D-R5/D-R6 未决 | S2 执行/多输出、BIS 持久化、CommandJournal 接线、真栈/CCB |
| V2-E03 | S3 worker/conformance/诊断/交互 | ADR/证据 | pending | G1 only 当前 |
| V2-E04 | S5 manifest/paramsVersion/21 类型 | S1/S2 | **S5-01/S5-02/S5-03 done**：manifest runtime（golden hash/handshake）+ 21 类型 params strict schema + FeatureDefinition/OpDefinition 21/21（ports/legacy main）；37+41+52 tests、shared 2135 PASS；不导出/未接 RPC。**S5-06 部分**：公共离线交叉一致性校验（21/21、真实仓库 PASS、非 CI） | S5-04 RPC/1C、S5-06 CI 接线与 UI form、S5-07/08、CCB |
| V2-E05 | S7 UI 框架/树/对话框/诊断 | 逐行 live | pending | v2-only |
| V2-E06 | F-2..F-9 P1A 特征族 | S2/S5/逐行 accepted | pending | blocked-license/kernel 保持 |

### F. 证据与发布

| ID | 任务 | 前置 | 状态 | 说明 |
|---|---|---|---|---|
| V2-F01 | W0 C13/K10 剩余证据/第二人复核 | Owner live | C1 豁免仅实现；accepted=0 | 不得 F |
| V2-F02 | 真栈失败零写/undo/冷开矩阵 | B03 | pending | 不得 jsdom-only |
| V2-F03 | CCB/配对发布/verify-stack | B04/C05/K04 | pending | release owner；当前无 release |
| V2-F04 | 可选：K10 fitSpline 收缩为端点导数特例 | Owner/ARB | pending | 需契约裁决，不默认 |

---

## 2. 关键路径

**B01 显示/拾取（done）→ C13 W1（done，默认构建不注册；gated registration
done）→ 真栈 UI/W1 硬化
（done：design-not-v2、write-target pin、右键退出、低风险）→ C13 产品启用/CCB
（C05）；one-undo 已实现默认 off，默认值/启用随 CCB。同期 C13 闭环 Region ADR（C03）。**
K10 关键路径：**fitSpline 语义/能力 spike/ADR（K02）→ fitSpline+Normal（K03）→ K10 UI/真栈（K04）。**
清理（A）与平台广度（E）并行，但不得抢在 v2 前置/证据前启用。

---

## 3. 子代理分工（本轮）

| 代理 | 任务 | 边界 |
|---|---|---|
| G1 | B01 v2 显示/拾取审计 + 最小可执行切片计划 | public；只读+计划，不改产品代码 |
| G2 | K02 fitSpline 求值语义/能力 spike/ADR 草案 | shared/私有只读；新增 ADR 草案 |
| G3 | C03 闭环 Region/shared-vertex 编辑 op ADR 草案 | public/私有只读；新增 ADR |
| G4 | C05/B03 C13 隔离真栈 e2e harness | 私有 tests；不改产品行为/不启用 |
| G5 | A01 文档清理剩余 DCR | docs；update/archive；不删 ADR/AIRR/证据 |
| G6 | B04 契约/CCB 版本包 | docs/scripts；不发布 |

> 代理不得 commit/push；不得改 v1 新能力；不得伪造证据/批准；不得启用产品。

---

## 4. 不宣称

- 不宣称 v2 已全量启用、C13/K10 已端到端/full、v1 已退役、清理已全部完成。
- 不宣称 W0 accepted、Gate/Stage/release 变化。
- 不把本计划当 AIRR/ADR 批准或实现授权。
