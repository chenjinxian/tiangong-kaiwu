# AIRR（Draft）— P1-A v2 特征 RegionRef 显式修复/重选（C+）

- 标题：v2 下游特征（extrude/revolve/boolean `regionRefs`、loft
  `sectionRefs`、sweep `profileRegionRefs`）在 `RegionRefV2` 陈 pin 时的
  **显式诊断、重选与一次 `updateParams` 修复 UX**（C+）
- 日期：2026-12-10
- Owner：chenjinxian（**审批状态：Draft / Pending Owner；未批准、未实现、不是
  证据、不是产品启用、不是 Onshape 1:1 结论、不是 CCB/ADR/ARB 签字**）
- 关联需求/行：`R-SKETCH-26`（下游 RegionRefV2 修复）、`R-FEAT-14`（下游
  region 引用矩阵）、`R-FEAT-15`（特征 UI 真栈 e2e）；manage relations AIRR
  **OD-12(a)**
- 关联决定：**DQ-33**（决策中；本 AIRR 是其 C+ 切片的开工前评审，不是裁决）、
  `CCB-7`（RegionRef 旧 pin 重解析）、`CCB-1`（1.90/1.91 版本列车）、`CCB-5`
  （失败码/文案）、`CCB-6`（freeze/bundle/配对）、`CCB-8`（flag/默认）、`DQ-04`
  （v2 产品写路径默认）、`DQ-06`（relations ADR）、`DQ-13`（shared-vertex/merge
  Region）
- 预计影响仓：`luban-cad/apps/web`（主）；`packages/shared` **预期零变更**
  （若评审要求抽 shared 纯 helper，则 additive 评审 + freeze）；`packages/viewer`
  仅回归；私有 `modeling-server` 只消费既有 `updateParams` 与 region 消费边界
  （类别级确认）；`packages/editor`、`itwinjs-core`、`imodel-native`、
  `webhook-agent`、`imodelhub-services`、DanQing 不涉及
- 是否需要 ADR：**否（C+ 不新增 wire/schema/op）**。若实现中发现必须改变
  `updateParams` 的 ref 集结构键语义、新增 base pin、或放宽/重写
  `designHash`/`sketchRevision` pin 语义，则必须 CCB/ADR 并版本化，不在本 AIRR
  授权内。

> **状态（不得被选择性引用）**：本文件是 **read-only 设计/AIRR 草案**；没有
> 产品代码、没有测试改动、没有 commit/push/release；唯一新增文件就是本文件。
> **DQ-33 仍未决**，本文件只把 C+（显式修复）的设计与证据要求写清楚，不构成
> 批准或开工授权。产品默认仍 off：v2 relations / v2 output / v2 feature
> consume / v2 write 均缺省关闭。Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未
> 冻结、G3 未开始、Stage 1 未启动、无 release；W0-A accepted=0。** 公共仓不
> 记录私有绝对路径、私有源码、密钥或 native 证据。

## AF-1 对齐记录（2026-12-11）

本节记录本文件（C+ AIRR）已按
`docs/architecture/AF-1-WP04-REGIONREF-RESOLVER-CPLUS-PROPOSAL-2026-12-11.md`
§2.12 delta 做的**文档级同步**（2026-12-11）：

- §3.3 诊断顺序改为 WP-04 §2.2 的**单一顺序**：
  `parse/paramsVersion → scope → sketchId → feature-level output 门 →
  regionId → signature → sketchRevision → designHash → current`；读取
  validity/output 从旧的步骤 2 后移到 scope/sketchId 之后的 feature-level
  门；`regionId` 仍先于 revision/designHash；
- 明确 **C+ 首切片不含 lifecycle/lineage**（当前无 web 读面）：需要
  lifecycle 语义时只返回 `web-sketch-v2-repair/ref-lifecycle-unavailable`，
  不得推断 deleted/retired/lineage；后续切片另立读面；
- §5.4 稳定码分为 **shared/wire 码、`web-sketch-v2-repair/*` 读侧短名、
  私有原因** 三层；web 短名不得冒充 wire 码；lifecycle 删除/retired/
  lineage 码移出首切片；
- §1.2/§1.4、§3.2.2/§3.2.3、§7、§9、§10、§11、§12 同步验收门、非目标、
  不宣称与参考。

**状态不变**：本文件仍是 **Draft / Pending Owner**，不是批准、不是实现
授权、不是 CCB/ARB 签收、不是证据、不是产品启用。AF-1 WP-04 的单一顺序
本身仍是提案（Proposed/Pending），未经 ARB/CCB 签收；本次对齐只消除本
文件文本层面的跨文档分叉，**不表示 AUD2-04 已关闭**，也不改变 Gate：
**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无
release；W0-A accepted=0。**

---

## 0. 读前对齐与证据边界

### 0.1 设计输入（只做对齐，不是批准）

| 输入 | 路径（仓库相对） | 本 AIRR 如何使用 |
|---|---|---|
| R-SKETCH-26 决策 note | `docs/architecture/R-SKETCH-26-REGIONREF-REPIN-DECISION-2026-12-10.md` | 选项 A–E、推荐 E、身份条件（ID-first + signature matcher）、契约问题（ref 集是否结构键、版本列车） |
| manage 关系真栈 e2e | `docs/architecture/R-SKETCH-RELATIONS-MANAGE-UI-E2E-EVIDENCE-2026-12-10.md` | 关键诚实发现：关系 edit/skip/delete 后旧 extrude `Status=1`；`getMassProperties` 仍返回最后成功几何 60 mm³；生产路径是删除+重建 40/20 mm³；无自动 re-pin |
| manage AIRR | `docs/architecture/AIRR-P1A-SKETCH-RELATIONS-MANAGE-UI-DRAFT-2026-12-10.md` | **OD-12(a)**：fail-closed + 显式重选；§3.2.6 下游口径；非目标“不实现 RegionRef 自动重 pin” |
| relations ADR | `docs/architecture/ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md` | **R-15**（RegionId ID-first、无 area/index fallback、下游 fail-closed）；**CCB-7**（显式重选或 fail-closed，禁止静默 retarget） |
| 剩余任务视图 | `docs/architecture/PHASE-1-REMAINING-BACKLOG-2026-12-10.md` | `R-SKETCH-26` 状态 `BLOCKED-DECISION`；`R-FEAT-14` 下游引用矩阵；建议 E |
| Owner 决策队列 | `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md` | **DQ-33** 全文：选项 A/B/C+/D/E、前置证据（updateParams 是否允许改 ref 集、C06、SK-E08） |
| C3 RegionRef 证据 | `docs/architecture/C3-V2-REGION-REF-SELECTION-EVIDENCE-2026-12-09.md` | 全 pin 严格 parser；私有严格 ID-first 消费；stale ref → `sketch/output-unavailable`；同 refs 的 `updateParams` 冷重建已证 |
| C3 Web 消费证据 | `docs/architecture/C3-V2-OUTPUT-WEB-CONSUMPTION-EVIDENCE-2026-12-09.md` | 读面/面域 chips/画布拾取；**v2 edit 当前 fail-closed**；extrude/revolve/boolean 无 stored refs 只读回显 |
| F-13/F-15 AIRR | `docs/architecture/AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08.md` | F15-A4：无假成功；**last-healthy 仅显示不可消费** |
| S1 身份生命周期 | `docs/architecture/S1-IDENTITY-LIFECYCLE-SHARED-EVIDENCE-2026-12-09.md`；`luban-cad/packages/shared/src/modeling/identity-lifecycle.ts` | `resolveRegionRef`：ID-first；signature 只做 matcher；`signature-is-not-identity`；split/merge lineage 显式；无几何重合自动焊接 |
| Output record | `docs/architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md` | output 的 `sketchRevision`/`designHash`/`solvedHash`/`outputEligible` 是有效性 pin；不得 last-healthy 冒充当前 |
| AF-1 WP-04 提案 | `docs/architecture/AF-1-WP04-REGIONREF-RESOLVER-CPLUS-PROPOSAL-2026-12-11.md` | §2.2 单一 canonical resolver 顺序（提案）；§2.10 三层稳定码；§2.12 C+ AIRR delta；本文件 2026-12-11 已按其做文档级同步，**未批准** |
| AF-1 第二轮审计 | `docs/architecture/AF-1-VERIFICATION-AUDIT-ROUND2-2026-12-11.md` | AUD2-04：WP-04 与 C+ AIRR 的 resolver 顺序/lifecycle 分叉；本文件同步是 C+ AIRR 侧修订，**不代表审计项关闭** |
| Onshape Help（二次整理，非 live） | `docs/research/onshape-help-analysis/sections/documents.md` §4.8；`ps-core.md`；`view-eval-glossary.md` | Repair/Replace reference 是**显式 1:1 + Propagate**；特征列表有失败/断选择状态；改草图触发下游重算；**无 live 采集** |

### 0.2 当前代码事实（只读核对，不是产品声明）

| 事实 | 位置（仓库相对） | 对 C+ 的含义 |
|---|---|---|
| FeatureDialog 的 `extrude/revolve/fillet/chamfer/mirror/pattern/booleanAdd/booleanSubtract` 可编辑，并对 edit 构造 `updateParams` | `luban-cad/apps/web/src/modules/part-studio/dialogs/FeatureDialog.tsx`（`EDITABLE_EDIT_FEATURE_TYPES`、`handleConfirm`） | 复用现有 `updateParams` 写路径有基础 |
| v2 草图提交在 edit 模式被显式挡住：`v2OutputBlocksSketchSubmit = v2OutputActive && mode === 'edit'`；loft/sweep edit 整表只读（`editReadOnly`） | 同上（提交门/`storedV2Echo`） | C+ 必须新增一个**只改 ref 的窄修复入口**，不能假设“现成编辑”可用；loft/sweep 需新入口 |
| stored v2 refs 只读回显只覆盖 loft/sweep（`storedV2LoftRefsPresent`/`storedV2SweepRefsPresent`）；extrude/revolve/boolean 无 stored-ref 回显 | 同上 | 诊断需要新增 extrude/revolve/boolean 的 stored-ref 匹配（web 纯函数） |
| 面域选择 UI = 对话框 chips（`data-region-id`/`data-region-sketch-revision`）+ 画布 `FeatureProfilePicker`；选中集是 output 视图下标 | `FeatureDialog.tsx`、`components/FeatureProfilePicker.tsx`、`internal/sketch-v2-output-ui.ts` | 复用同一选择/显示；不新增第二选择权威/拾取管线 |
| 面域 ref 构造器已存在：`sketchV2RegionRefsFromView`、`sketchV2LoftSectionRefsFromViews`、`sketchV2SweepProfileRegionRefsFromView`；均从当前 output 视图写全 pin | `internal/sketch-v2-output-ui.ts` | C+ 的“新 ref 集”直接复用这些 builder |
| 树行状态是 legacy 数字 `FeatureTreeEntry.status`（0=success，非 0=faulted）；`useFeatureTree` 只投影 `hasError`；树行红显式存在，但**无 stale 原因** | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`、`modeling/history-schema.ts`、`hooks/useFeatureTree.ts`、`tree/TreeRow.tsx` | stale 原因必须由**web 读侧诊断**给出；不得把数字 status 冒充原因 |
| `updateParams` 是标准 FeatureOp，可携带 `paramsVersion`/`paramsDigest`；**没有 base pin/乐观并发字段** | `LubanFeatureRpcInterface.ts`（`updateParams` 分支；`checkSketchEditBasePinsV2` 只用于草图编辑） | 提交前“设计已换代”的零写保护是 **UI 侧复验**；服务端校验是最后防线；是否加 base pin 是 CCB/ADR 决策 |
| Web v2 写门 `VITE_RPC_V2_WRITE_MODE` 缺省 off；`evaluateRpcV2EditGate` 对 v2 行要求 `paramsVersion=2`+`featureInstanceId`+`refVersion=2`+payload 安全；`guardRpcV2WriteOp` 在 enforce 放行 `updateParams` | `internal/rpc-v2-write-gate.ts` | 修复写路径必须显式处理两种行身份（见 §3.4 写入声明矩阵） |
| `readFeatureParamsV2` **不扫描** `regionRefs/sectionRefs/profileRegionRefs/pathRefV2/axisRefV2/positionRefsV2`；`hasRpcV2WriteMarkers` 也不含这些键 | `internal/rpc-v2-readsurface.ts`、`rpc-v2-write-gate.ts` | 这是 defense-in-depth 缺口：只改 refs 的 update 可能不被识别为 v2 写；C+ 必须走显式声明或扩展扫描（见 §10 矛盾 7） |
| manage/C3 创建路径是 **legacy `insertFeature` + additive `regionRefs`**（`VITE_RPC_V2_WRITE_MODE` 保持 off；私有 `SKETCH_V2_FEATURE_CONSUME=on` 消费） | manage e2e §2 | C+ 面对的行可能是 **legacy 身份但带 v2 refs**；不能只设计 v2 身份行 |
| `renameFeature` 只改显示名（`jsonProperties.luban.feature.name`），**不动 params/orderKey/依赖图**；草图行同一 RPC | `LubanFeatureRpcInterface.ts` v1.70 | “sketch rename 会 stale”在当前契约下**不成立**；需真栈确认（§10 矛盾 8） |
| `deleteSketchV2` 有 `sketch/referenced-by-feature` 守卫（带 `referrers`）；legacy `deleteSketch` 也有“被任一特征引用即拒收”守卫 | 同上（delete-v2 契约；FeatureOp `deleteSketch` 注释） | 正常删除草图应被阻断；C+ 仍要诊断“草图不存在”的异常/守卫缺口 |
| shared `matchSketchOutputRegionRef` 先查 `sketchRevision` 再查 `regionId`；不检查 `designHash` | `packages/shared/src/modeling/sketch-ir.ts` | 诊断不能直接复用它做原因分类；必须 ID-first + signature + pins 分步（§3.3） |
| S1 `resolveRegionRef` 顺序为 ID → signature → revision → paramsVersion → state；同样不检查 `designHash` | `packages/shared/src/modeling/identity-lifecycle.ts` | 与上面的顺序不一致；`designHash` 无 shared 执行点；lifecycle 未从 `modeling/index.ts` 导出且无 RPC/web 读面，C+ 首切片不消费（§10 矛盾 1–4、16） |

### 0.3 现有证据能证明/不能证明什么

- **能证明**：关系 edit/skip/delete 会推进设计头，旧全 pin ref 让 extrude
  `Status=1`；最后成功几何仍可被 `getMassProperties` 读到；删除+重建可在编辑后
  输出上得到 40/20 mm³；同一 refs 的 `updateParams` 冷重建在私有真栈可复现。
- **不能证明**：C+ 修复 UX、换 ref 集的 `updateParams`、真栈 stale 原因码、
  修复后冷开/undo/redo、最后成功几何的显示/导出策略、sketch rename/split/merge
  的逐项行为、ID-only refs 是否受设计头影响（仅 wire 推断）。

---

## 1. 目标与验收

### 1.1 用户问题 / 业务目标

v2 关系 edit/skip/delete（以及任何推进被引用草图设计头的操作）会让已存在下游
特征的 `RegionRefV2.sketchRevision`/`designHash` 陈 pin，特征求值
`Status=1`；当前生产恢复路径是**删除特征后重建**（manage e2e）。该路径会丢失
特征 ID/名称/历史，可能影响引用该特征的下游，并且用户无法看到“为什么坏了”
或“哪个 Region 没了”。

**目标**：在**不新增 RPC/schema/第二写路径**的前提下，为 v2 RegionRef 消费者
提供**显式修复/重选 UX**：

1. 以当前 design/output 读面诊断陈 pin 的**稳定原因**；
2. 默认**不做任何自动 re-pin**；存活 ref 的 re-pin 必须由用户显式触发；
3. 缺失/歧义/签名不符的 ref 必须由用户显式替换或移除；
4. 一次特征修复 = 一次 `updateParams` = 一次 undo；
5. 打开/诊断/取消/非法/陈旧基线一律零写；
6. 默认 off，v1/legacy/不支持的特征与现有行为逐字不变。

### 1.2 可观察验收（Draft）

| # | 验收 | 证据等级 |
|---|---|---|
| FR-A1 | 打开修复入口只做只读诊断：design+output 严格读取；不写 params/revision/designHash/journalSeq；不消费 last-healthy | E0/E2 |
| FR-A2 | 诊断按 `(scope, sketchId, regionId)` 唯一 ID 命中 + **必需 signature matcher**；无 area/index/centroid/nearest/ordinal 候选搜索；同 signature 不同 regionId 不被建议 | E0 |
| FR-A3 | 原因可区分（均为 `web-sketch-v2-repair/*` 读侧短名，不是 wire 码）：`ref-head-stale(revision/designHash/both)`、`ref-region-missing`、`ref-signature-mismatch`、`ref-ambiguous`、`ref-scope-mismatch`、`ref-sketch-mismatch`、`output-unavailable`、`stored-ref-invalid`、`params-version-mismatch`；lifecycle 语义请求 → `ref-lifecycle-unavailable`（不可修/零写）；原因来自读侧分类，不伪造私有求值原因 | E0/E2 |
| FR-A4 | 对话框同时显示 stored refs 与当前 output 区域（regionId/signature；面积仅诊断）；存活 ref 默认保留，re-pin 必须用户显式触发 | E0/E2 |
| FR-A5 | 缺失/歧义/签名不符 ref 必须显式“选择替代”或“显式移除”；不自动丢弃、不自动吸收新增 Region；不满足特征最小值（extrude/revolve/boolean/sweep ≥1；loft ≥2 有序）时禁提交 | E0/E2 |
| FR-A6 | 提交恰一次 `updateParams`（每特征）；所有其他 params / 结构键原样保留；一次 undo 组；失败/取消零写、无部分成功 | E0/E2 |
| FR-A7 | 提交前基线复验：诊断后设计头变化 → 提交禁用 + `web-sketch-v2-repair/base-stale` 稳定诊断，零写；不得用旧读取的 pins 提交；本切片只用 UI pins 复验 + 服务端现有校验，**不新增** `expectedBase`/`baseSketchRevision` 等 feature base 第二形状（有序历史 base 仍唯一为 WP-06 `FeatureOpCommandV1.baseHistory` 提案） | E0/E2 |
| FR-A8 | 最后成功几何：特征行保持 faulted；最后 body 仅显示（可带警告），不得被下游消费、不得作为诊断的当前 output；测量/导出/BOM 策略待 Owner（§9） | E0/E2 |
| FR-A9 | undo → 旧陈 refs 恢复（特征再次 faulted）；redo → 新 pins；草图 undo（C06 回退头）后修复过的特征可再次 stale，且不自动自愈；冷开一致性；不推断 lifecycle/lineage，不要求 lifecycle RPC | E2/E5 |
| FR-A10 | 默认 off：修复入口不出现；现有 v2 编辑 fail-closed 行为不变；v1/legacy 行为逐字不变；无新 RPC/schema | E2 |
| FR-A11 | 特征族：extrude/revolve/boolean `regionRefs`；loft `sectionRefs`（多草图、只修被编辑草图的那部分，顺序/草图成员不变）；sweep `profileRegionRefs`（恰 1；`pathRefV2` 原样保留）；ID-only refs（axis/path/endVertex/position）不被本切片重写 | E0/E2 |
| FR-A12 | 真栈 e2e（非 jsdom-only）：workers=1、retries=0、真实 worker solve + 内核质量属性；覆盖关系 edit/skip/delete 与 sketch split/merge（只断言当前 output 的 `web-sketch-v2-repair/ref-region-missing`/`ref-ambiguous` 与用户显式动作；不断言 lineage 自动解析，不要求 lifecycle RPC）；含零写/undo/redo/冷开 | E2/E5 |

### 1.3 Onshape 证据状态（不得臆造）

| 行为 | Help 二次整理（非 live） | 本 AIRR 处理 |
|---|---|---|
| 特征失败/断选择显示 | Feature list 有“缺失/断选择”“一个或多个特征重建失败（可点击过滤）”状态 | 只作为“显示失败原因/可过滤”的方向参考；**入口/文案/交互 live 未采集** |
| Repair / Replace reference | Repair 面板对照最后一个健康点；Replace reference 是**显式 1:1** 替换 + `Propagate changes`；不支持 1-to-many/many-to-1 | 支持“显式修复”方向；**不是 Region 特化 live 证据** |
| 改草图/变量/上游触发下游重算 | Hole 示例明确“改草图会重算” | 只证明参数化重算是正常语义；不证明 Region 身份/重选 UI |
| 关系 pattern 编辑后的下游行为（`SK-E08`） | `not-collected` | C+ 不声称 1:1；修复 UX 为自研提案 |
| Mirror 编辑后下游（`SK-E07`） | `not-collected` | 同上 |

### 1.4 非目标（明确不做）

- 不实现 **B0/B1 自动 re-pin / 自动放宽 designHash**；不实现 Option D
  （relation-owned Region binding）。
- 不新增 RPC 方法、schema、账本字段、FeatureOp 字段、`idMap.kind`。
- 不改变 `RegionRefV2` 身份 DTO、全 pin 语义或版本列车；不做 `designHash`
  可选化/下界化。
- 不修复 ID-only refs（hole `positionRefsV2`、extrude `endVertexRefV2`、
  revolve `axisRefV2`、sweep `pathRefV2`）；C+ 只保留它们并显式声明不在
  本切片；目标消失 → fail-closed（不猜测）。
- 不改变特征结构键：不支持在修复中换草图（sketch membership）、换 loft
  截面草图集合、换 sweep 轮廓/路径草图、换 boolean target/scope；这些需要
  删除重建或另立结构修复切片。
- 不实现批量跨特征修复（第一切片每特征一次；批量另立，复用现有 FeatureOp
  组语义）。
- 不实现 solver 传播、v1 迁移、C4 真实数据迁移、Onshape 1:1、产品启用。
- 不把最后成功几何当当前 output 重算；不读 last-healthy 做诊断。
- 不在读/重建路径隐式写 feature params。
- 不读取/不实现 lifecycle/lineage 诊断或自动跟随（首切片无 web 读面）；需要
  lifecycle 语义时只返回 `web-sketch-v2-repair/ref-lifecycle-unavailable`
  （不可修/零写），不推断 deleted/retired/lineage；后续切片另立读面。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径（公共仓相对） | 结论 |
|---|---|---|---|---|
| itwinjs-core | 事务/undo、工具生命周期 | `BriefcaseTxns`/`saveChanges` | `itwinjs-core/` | 复用；不改源码 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 不适用/回归 |
| luban-cad/packages/viewer | 视口/装饰件 | 只显示；不参与命中/持久化 | `packages/viewer/` | 复用；预期不改 |
| luban-cad/packages/shared | RegionRefV2 parser/pins、FeatureOp、output record、S1 身份 | `parseFeatureRegionRefsV2`/loft/sweep validators；`RegionRefV2`；`checkSketchEditBasePinsV2`；`resolveRegionRef` | `packages/shared/src/{modeling,rpc}/**` | **复用；预期零变更**（诊断顺序在 web 侧实现；shared matcher 不改造） |
| luban-cad/apps/web | 特征树/对话框/面域选择/读面/写门 | `FeatureDialog`、`FeatureProfilePicker`、`PartStudioSidebar`、`PartStudioCanvas`、`PartStudioPage`、`internal/sketch-v2-output-ui.ts`、`internal/rpc-v2-write-gate.ts`、`hooks/useFeatureTree.ts` | `apps/web/src/modules/part-studio/**` | **扩展**（本 AIRR 核心） |
| 私有 modeling-server | 既有 `updateParams`、regionRefs 严格消费、output 有效性 | 类别级：FeatureService/op 边界、消费模块、`SKETCH_V2_FEATURE_CONSUME` | 私有仓（不得复制源码/路径/计数） | **复用**；需确认 ref 集是否结构键、stale 原因是否可诊断（§9 前置） |
| 私有 webhook-agent | 无 | — | — | 不适用 |
| imodel-native | 无（2D/特征参数） | — | — | 不适用 |
| imodelhub-services | 无 | — | — | 不适用 |
| 官方 clients/BisSchemas | 无 | — | — | 不适用 |
| DanQing/参考项目 | 不适用 | — | — | 不适用 |
| Onshape live | 1:1 规范 | `SK-E07/E08` | `docs/parity/ONSHAPE-1TO1-W0A-SKETCH-CHECKLIST-2026-12-08.md` | `not-collected` / `accepted=0` |

---

## 3. 复用决策矩阵与交互模型（提案）

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 不新建的理由 | 许可证 |
|---|---|---|---|---|---|
| 陈 pin 诊断/原因分类 | 现有 design/output 读面 + shared 严格 parser | 高（读面齐全；**原因分类不存在**） | **新建 web 纯函数模块**（建议 `internal/sketch-v2-region-ref-repair.ts`） | 不新增读 RPC；不伪造私有求值原因；不改 shared matcher 语义 | MIT/自研 |
| stored refs 解析 | shared `parseFeatureRegionRefsV2`/loft/sweep validators | 高 | **复用** | wire 严格唯一权威 | MIT/自研 |
| 当前区域身份/边界 | `buildSketchV2OutputView` + `SketchV2OutputView.regions` | 高 | **复用** | 身份/签名/区域序来自 output | 自研 |
| 面域选择 UI | 对话框 chips + `FeatureProfilePicker` 画布拾取 | 高 | **复用**（无第二选择权威/拾取管线） | 现有 v2 拾取已覆盖区域 | 自研 |
| ref 载荷构造 | `sketchV2RegionRefsFromView`/`sketchV2LoftSectionRefsFromViews`/`sketchV2SweepProfileRegionRefsFromView` | 高 | **复用** | 全 pin 构造唯一口径 | 自研 |
| 写 | 现有 `updateParams`（FeatureOp）+ `applyOp` | 高 | **复用** | 一次性事务/undo/租约/审计已存在 | 自研 |
| 写门 | `evaluateRpcV2EditGate`/`planRpcV2Write`/`guardRpcV2WriteOp` | 中（refs 未纳入标记扫描） | **复用 + 显式声明**（必要时 additive 扩展扫描；CCB） | 不新增第二写门 | 自研 |
| 特征树入口 | 现有 `hasError` 红行 + 右键/双击编辑路由 | 中（无 stale 原因/修复项） | **扩展**（新增“修复引用…”入口；不新增树类型） | 复用唯一树模型 | 自研 |
| last-body 显示 | 现有 body 读面/显示 | 高 | **复用**（显示只读；诊断不使用） | 不建立第二输出事实 | 自研 |
| 错误码/文案 | 现有 `web-sketch-v2-output/*`、shared `rpc-v2/*`、i18n | 中（无 repair 命名空间） | **复用 + 新增 web 草案码**（CCB-5 审） | 不改变 wire 错误词表 | 自研 |
| Query 解析 | shared `modeling/query-resolve.ts`、对话框 query field | — | **不复用为身份解析** | Query/选择解析不是 Region 身份权威；本切片不需要 QueryVariable | MIT/自研 |

### 3.2 交互模型（提案）

#### 3.2.1 入口与只读诊断

- **树行**：保留现有 `hasError` 红显式（不伪造 stale 图标）。对
  **v2 profile 消费者**（featureType ∈ {extrude, revolve, booleanAdd/
  booleanSubtract（草图驱动）, loft, sweep} 且 stored params 含 v2 refs）
  且 `suppressed=false` 的 faulted 行，在右键菜单提供 `修复引用…`（i18n 明确
  “修复/重选引用”，不写“自动修复/同步”）。不要求树在渲染期跑 N 个 RPC：
  **原因只在打开修复入口时诊断**；树行不显示猜测原因。
- **诊断**（打开时，只读）：
  1. 从树行 `params` 用 shared 严格 parser 解析 stored refs；
  2. 按 stored refs 的 `sketchId` 去重，逐个走既有
     `getSketchDesign` → `getSketchV2Output` → `buildSketchV2OutputView`；
  3. 按 §3.3 顺序分类每个 ref；
  4. 任何读失败/结构非法 → `output-unavailable`/`stored-ref-invalid`，修复
     入口显示不可修（每特征诚实说明），**不**用 last-healthy 顶替；
  5. 诊断结果只存 UI 会话状态（不写 design/params/store 持久面）。
- 本节及 §3.2.2 的短名（如 `output-unavailable`/`stored-ref-invalid`/
  `head-stale`）均为 `web-sketch-v2-repair/*` 读侧短名的简写，不是 wire
  码；完整分层见 §5.4。
- **FeatureDialog**：诊断结果进入对话框的“引用”区（见 §3.2.2）。不在画布
  点击/树选中时触发写，也不自动刷新成新 pins。

#### 3.2.2 修复对话框内容（同一 FeatureDialog 的窄修复模式）

建议在既有 `FeatureDialog` 上新增 `repair` 变体（同一宿主/同一 key/同一
`applyOp`），只渲染：

1. **头**：特征名/类型、`Status=1`、整体原因（“引用已过期/区域不存在/…”）。
2. **stored refs 表**：按存储顺序逐项显示 `regionId`、`signature`（截断）、
   `sketchRevision`/`designHash` 旧 pin、分类状态；loft 按 section 序；sweep
   恰 1 项。
3. **当前 output 区域表**：同一 output 视图的 `regionId`/`signature`；面积仅
   诊断（不是身份/顺序）。可复用 chips 的 `data-region-id`/`data-region-
   sketch-revision` 观测面。
4. **解析动作**：
   - `current`：保留（默认选中）；
   - `ref-head-stale`：显示“仅 pin 过期，身份存活”；用户点击 `重新固定存活
     引用` 才生成新 pins；不自动提交；
   - `ref-region-missing`/`ref-signature-mismatch`/`ref-ambiguous`：每项必须
     选择 `选择替代…`（进入同一面域拾取/chips 选择）或 `移除引用`；替代选择
     显式绑定到该槽位（按槽位而不是按形状/面积猜测）；缺失项不推断
     deleted/retired/lineage，需要 lifecycle 语义时显示
     `web-sketch-v2-repair/ref-lifecycle-unavailable`（不可修、零写）；
   - `ref-scope-mismatch`/`ref-sketch-mismatch`、`stored-ref-invalid`、
     `output-unavailable`：不可自动解释；`stored-ref-invalid` 允许“全量
     重选”作为显式修复（一次 `updateParams`），否则取消；
     `output-unavailable` 不可修（等输出/重建特征）。
   - 新 output 中未出现在 stored/用户选择里的 Region **不自动加入**。
5. **结构只读**：草图、截面草图集合/顺序、boolean target/scope、sweep
   路径草图、ID-only refs（axis/path/endVertex/position）以只读方式显示；
   C+ 不修改它们；ID-only 目标消失 →
   `web-sketch-v2-repair/id-only-ref-missing`（不可修，提示重建/后续切片），
   不猜测替代。
6. **后果提示**：显示“修复后将使用 N 个区域（原 M 个）”；不伪造体积
   预测（除非影子预览被批准并可用，见 §9 OD-FR-6）。
7. **提交**：`修复` 按钮仅在**所有** ref 已解析、满足最小值/顺序/唯一/单
   scope 时启用；点击构造一次 `updateParams`。

#### 3.2.3 提交、零写与 undo

- **载荷**：在 stored params 的副本上**只替换**目标 ref 数组（extrude/
  revolve/boolean `regionRefs`；loft `sectionRefs`；sweep
  `profileRegionRefs`），其余键逐字保留（`operation`/`mergeScope`/
  `newBody`/`distance`/`angle`/表达式/ID-only refs 等）。不得同时写入 legacy
  `regions`/`regionIndex`；不得删除/新增结构键。
- **写声明**：按行身份选择（§3.4 写入声明矩阵）；不得把 v2 refs 静默 strip
  成 v1，也不得在 off 模式下绕过 R2 写门。
- **一次事务**：恰一次 `applyOp({kind:'updateParams',...})` = 一个 EditTxn
  = 一次用户可见 undo；无第二条 updateParams、无部分 ref 提交。
- **提交前基线复验**：用打开诊断时捕获的 output pins（`sketchId/
  sketchRevision/designHash/outputRevision`）与最近一次读面比较；任一变化 →
  `web-sketch-v2-repair/base-stale`，禁用提交并要求重新诊断，**零写**。
  这是 `updateParams` 无 base pin 的 UI 侧补偿；服务端现有校验仍是最后
  防线；不新增 feature base pin 第二形状（有序历史 base 唯一走 WP-06
  `baseHistory` 提案）。
- **成功**：关闭对话框、刷新树/读面、toast `引用已修复`；如刷新后特征仍
  faulted（竞态/其它原因），诚实显示 faulted + 通用原因，不显示成功。
- **失败**：透出稳定码（§5.4），保持对话框/选择，零写；不重试、不降级。
- **取消/Esc/关闭/切特征**：零写；不留下半套 refs/selection 持久态。

#### 3.2.4 最后成功几何的显示语义（提案，最终由 Owner）

- 特征行保持 faulted（红显式）；保留的最后 body **可以被显示**，但必须带
  “陈旧/最后成功”警告，且不得被当作当前 output。
- 修复诊断/重选**绝不**读取 last-healthy 作为当前 output；只读当前 design
  head + 当前 output。
- 下游特征不得消费该 body（与 F15-A4“last-healthy 仅显示不可消费”一致）。
- 测量/导出/BOM 是否允许以及如何标注，属 Owner/产品决定（OD-FR-8）；本
  AIRR 不建议让它静默成功（“假成功”观感）。

#### 3.2.5 每特征 vs 批量

- 第一切片：**每特征一次修复/一次 `updateParams`/一次 undo**。不做跨特征
  批量自动提交。
- 批量（若未来做）：必须复用现有 FeatureOp 组语义（一组一 undo），不得新增
  第二 undo 状态机；每个特征仍需独立诊断/显式确认；任何一项失败不得整批
  假成功（逐项报告）。列为 OD-FR-3。

#### 3.2.6 suppressed / rollback 交互

- 第一切片只允许 **active、非 suppressed、非 rollback-clipped** 的特征修复；
  suppressed/rollback 行不显示修复入口（或显示 disabled + 诚实原因）。
- suppressed 特征不参与求值，修复结果无法验证；不得借修复翻转 suppression。
- rollback 位置前后的特征不得混合批量修复；不得把 rollback 前状态写进当前
  设计。列 OD-FR-9。

#### 3.2.7 sketch rename / delete / split / merge 的预期

| 触发 | 契约预期 | C+ 行为 |
|---|---|---|
| sketch rename | `renameFeature` 只改显示名，不改 params/依赖图/OpLog；草图名不在 `SketchDefinitionV2` | **预期不 stale**；真栈断言 pins/Status 不变；若观察到 stale，登记矛盾并单独裁决，不设计 rename 专用 auto 修复 |
| sketch delete | `deleteSketchV2`/`deleteSketch` 有“被特征引用即拒收”守卫（`sketch/referenced-by-feature`） | 预期被守卫阻断；C+ 仍诊断“草图读不到/无 v2 output”为不可修；不放宽守卫 |
| sketch split（实体/轮廓编辑） | 设计写推进 revision；Region 集合/签名可能变化（ID 可能存活或新增） | 走同一诊断；`web-sketch-v2-repair/ref-signature-mismatch`/`ref-region-missing` 必须显式处理；不按几何巧合匹配 |
| sketch merge / shared-vertex Region | DQ-13 未冻结；Region 集合/ID/签名可能变化 | 走同一诊断；不自动跟随 lineage；merge 语义待 DQ-13，C+ 不声称支持 |

### 3.3 身份预检规则（规范性提案；2026-12-11 按 AF-1 WP-04 §2.2 对齐）

> **对齐状态**：本节是 web 读侧**诊断投影**，已按
> `docs/architecture/AF-1-WP04-REGIONREF-RESOLVER-CPLUS-PROPOSAL-2026-12-11.md`
> §2.2 的**单一推荐顺序**同步（2026-12-11）：读取 validity/output 从旧的
> 步骤 2 后移到 scope/sketchId 之后的 feature-level 门。它**不是**已批准的
> canonical resolver、不是第二套身份权威，只做分类展示，不选择候选、不生成
> 持久 pins；canonical resolver 落地后必须合并/删除，不能长期并存。顺序
> 本身仍是 WP-04 提案（Proposed/Pending，待 ARB/CCB），不是冻结契约。

**身份键** = `(scope, sketchId, regionId)` 的唯一 ID 命中；`signature` 是
**必需的 matcher**；`paramsVersion:2` 是版本门。`instanceKey`/seed lineage
不是主键，也不单独定位 Region。

**单一顺序**（第一个失败即返回，后续步骤不再猜测）：

`parse/paramsVersion → scope → sketchId → feature-level output 门 →
regionId 唯一命中 → signature → sketchRevision → designHash → current`

对每个 stored ref：

1. **解析/版本门**：shared `parseFeatureRegionRefsV2`（或 loft/sweep 专用
   validator）严格解析；`paramsVersion` 必须为 2；拒绝位置性/legacy 字段。
   失败 → `web-sketch-v2-repair/stored-ref-invalid`；`paramsVersion`≠2 →
   `web-sketch-v2-repair/params-version-mismatch`（不得猜测缺省）。
2. **scope 相等**：ref.scope 与消费上下文 fully-pinned scope 完全一致；
   否则 → `web-sketch-v2-repair/ref-scope-mismatch`。这是 ref-vs-结构检查，
   不需要读 output。
3. **sketchId 相等**：ref.sketchId 必须是该 feature 槽位的结构草图
   （extrude/revolve/boolean 的 `sketchId`；loft 的对应 section 草图；sweep
   的 `profileSketchId`）；否则 → `web-sketch-v2-repair/ref-sketch-mismatch`；
   不得通过修复改变草图成员。
4. **feature-level output 门**：目标草图设计可读、是 v2 行、output 读成功、
   是当前头（design→output 的 `sketchRevision/designHash` 交叉校验）、
   `solved`、`outputEligible=true`；每个不同 `sketchId` 只读一次。失败 →
   `web-sketch-v2-repair/output-unavailable`（reason 透传；不得用
   last-healthy 当当前 output）。该门先于任何 per-ref 的 ID/signature/pin
   匹配。
5. **regionId 唯一命中**：当前 output 的 `regions` 中
   `regionId === ref.regionId` 的数量：0 →
   `web-sketch-v2-repair/ref-region-missing`；>1 →
   `web-sketch-v2-repair/ref-ambiguous`（数据异常，fail-closed）。
   **这一步必须在 revision/designHash 比较之前**，否则会把“缺失”误报成
   “仅陈 pin”。**不读 lifecycle**：缺失不推断 deleted/retired/lineage。
6. **signature 相等**：ref.signature 必须存在且等于命中 Region 的
   signature；否则 → `web-sketch-v2-repair/ref-signature-mismatch`。
   matcher 只在 ID 命中后执行；缺 signature 不得解释为放宽。
7. **sketchRevision 相等**：不等 →
   `web-sketch-v2-repair/ref-head-stale`（reason `revision`）。Phase 1
   建议硬 pin。
8. **designHash 相等**：不等 →
   `web-sketch-v2-repair/ref-head-stale`（reason `designHash`/`both`）。
   与步 7 同属“用户可显式重新固定存活引用”的类别。
9. **全部通过** → `current`（不是 stale；若特征仍 faulted，显示“非引用
   原因/求值失败”，不提供 re-pin 写）。

**原因优先级**：严格按上述顺序，第一个失败决定诊断码；feature-level
`web-sketch-v2-repair/output-unavailable`（步 4）优先于任何 per-ref 原因，
从而避免把“Region 已缺失且 revision 也陈”误报为“仅陈 pin”。

**lifecycle/lineage 边界（C+ 首切片）**：`identity-lifecycle.ts` 当前未从
`modeling/index.ts` 导出，且无 RPC/web 读路径；**首切片不读取
lifecycle/lineage**，按当前 output 的 `regionId` 命中/缺失/多命中分类；
缺失不推断 deleted/retired。需要显式 lifecycle 语义时，只返回稳定 fallback
`web-sketch-v2-repair/ref-lifecycle-unavailable`，按不可修处理、零写，
**不得推断 deleted/retired/lineage**。lifecycle/lineage 分类（deleted/
retiredUndo/lineage）属**后续切片**，须先定义 web 读面（导出/读 RPC/缓存 +
“无记录”稳定分类）再另行提案；首切片不得发送
`web-sketch-v2-repair/ref-lifecycle-deleted`/`ref-retired-undo`/
`ref-lineage-*`。

**修复可提交条件**（全部满足）：

- 每个槽位都已解析：`current`/`ref-head-stale` 保留（“重新固定存活引用”
  动作至少需要一项 `ref-head-stale`），`ref-region-missing`/
  `ref-signature-mismatch`/`ref-ambiguous` 必须被用户显式替换或移除；
  `ref-lifecycle-unavailable` 不可修（均为 `web-sketch-v2-repair/*` 短名）；
- ref 集变化只来自用户显式动作（选择替代/移除）；新增 Region 不被自动吸收；
- 满足特征最小值/顺序/唯一/单 scope/上限（`FEATURE_REGION_REFS_MAX_V2=256`；
  loft ≥2；sweep 恰 1）；
- 提交前基线复验通过（§3.2.3）。

**永远禁止**：仅凭 signature/面积/质心/下标/最近曲线/包围盒选择候选；
用 split/merge lineage 自动跟随；用 instanceKey/seed 单独定位；用
last-healthy 当当前 output；在读/重建路径写 params；从“无 lifecycle 记录”
推断 deleted/retired/lineage。

### 3.4 写入声明矩阵（发现的关键分叉）

| 树行身份 | stored refs | 修复写计划（提案） | 门/前提 |
|---|---|---|---|
| v2 身份（`paramsVersion=2` + `featureInstanceId` + `refVersion:2`） | v2 refs | `updateParams` + `paramsVersion:2` + 对新载荷重算 `paramsDigest`；完整身份由树行校验 | `VITE_RPC_V2_WRITE_MODE=enforce` + 后端 `RPC_V2_WRITE_MODE=enforce`；`evaluateRpcV2EditGate` 必须 `v2-enforce`；无 strip |
| legacy 身份（无 v2 身份）但 stored params 带 additive v2 refs（manage/C3 的 legacy `insertFeature` 产物） | v2 refs | **待 CCB/私有确认**：Option (a) legacy `updateParams` 携带 additive refs（无 v2 声明，由私有 `SKETCH_V2_FEATURE_CONSUME=on` 消费）；Option (b) 本切片不支持，提示重建/等待迁移 | 需要私有确认 `updateParams` 允许换 ref 集且不触发结构键拒收；需要 CCB 确认 off 写门是否允许 additive refs 更新（§10 矛盾 7）；**不得静默 strip** |
| v1/legacy refs（`regions`/`regionIndex`） | 无 v2 refs | 不提供修复入口；既有 v1 编辑不变 | 不涉及 |
| 身份非法/混合/v2 refs 结构非法 | 解析失败 | fail-closed；不提供写；显示 parser/identity 诊断 | 不涉及 |
| suppressed / rollback-clipped | 任意 | 不提供修复 | 第一切片边界 |

> 该矩阵是 C+ 落地的关键前置：现有 manage/C3 特征可能是 legacy 身份 +
> additive refs；如果只设计 v2 身份行，C+ 无法修复真栈里实际坏掉的那一行。

### 3.5 必需代码触点（web-only；不新增契约）

| 文件（相对 `luban-cad/apps/web/src/modules/part-studio/`） | 变更 | 约束 |
|---|---|---|
| `internal/sketch-v2-region-ref-repair.ts`（新） | 诊断分类器（§3.3 顺序）、修复计划、ref 集校验、base 复验 | 纯函数；零 RPC 调度/零 store 持久写 |
| `internal/sketch-v2-output-ui.ts` | 可选 additive：extrude/revolve/boolean 的 stored-ref **诊断用**匹配（ID→signature→pins） | 不改现有 builder/pins 语义；不复用 revision-first 顺序做分类 |
| `dialogs/FeatureDialog.tsx` | `repair` 窄模式/引用区；只允许 refs 变更；复用 chips/选择；提交计划走显式写声明 | 不打开完整参数编辑；不改结构键；不复用 `v2OutputBlocksSketchSubmit` 的“整表禁写”来禁修复 |
| `components/PartStudioCanvas.tsx` | 修复入口路由、`applyOp` 接线、可选预览（若批准）、刷新 | 无第二工具/对话框状态机 |
| `components/PartStudioSidebar.tsx` | 右键“修复引用…”入口；featureId/featureType/params 透传 | 仅 v2 profile 消费者 + faulted + active |
| `tree/FeatureTree.tsx`/`tree/TreeRow.tsx` | 菜单项/禁用态；保持 `hasError` 红显式 | 不新增树类型；不在行渲染期发诊断 RPC |
| `PartStudioPage.tsx` | 将 `FeatureTreeEntry.params/identity/status` 透传给修复入口；刷新 | 现有 `featureParams` 通道复用 |
| `stores/use-part-studio-store.ts`、`types.ts` | dialog 变体/修复会话（会话态，不是持久身份） | 不新增持久选择/undo 状态 |
| `internal/rpc-v2-write-gate.ts` | 若需要：把 `regionRefs`/`sectionRefs`/`profileRegionRefs`/`pathRefV2`/`axisRefV2`/`positionRefsV2` 纳入 v2 写标记扫描（defense-in-depth）；或仅要求修复路径显式声明 | additive；不改变 legacy 合法载荷；CCB 审 |
| `common/i18n/locales/{zh-CN,en}/part-studio.json` | 修复入口/原因/动作/错误/警告键 | 稳定码原样插值；不写“自动修复/1:1” |
| `test/**` | 见 §7 | jsdom + 纯函数；真栈另列 |

**禁止**：新工具/toolId、新 RPC、新 schema/账本字段、第二选择权威、第二
预览/undo、按坐标/下标反推身份、把修复选择写回设计、把 last-body 当当前
output、在读/重建路径隐式写 params。

### 3.6 复用矩阵结论

| 能力 | 复用 | 新 web-only | 禁止第二套 |
|---|---|---|---|
| 身份/签名 | shared parser + output view | 诊断分类顺序 | 第二 Region DTO/ID 分配 |
| 读面 | design/output RPC | — | 第二 output 读面/last-healthy 读面 |
| 选择 | 对话框 chips + FeatureProfilePicker | 槽位绑定（ref → 选择） | 第二拾取/命中权威 |
| 写 | `updateParams` + `applyOp` | ref 集重建（复用 builder） | 第二写 API/第二 undo |
| 入口 | feature tree/FeatureDialog | 修复窄模式与菜单项 | 第二工具/树类型 |
| 状态显示 | `hasError` | stale 原因（对话框内） | 第二状态权威 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web | 消费 shared 现有 parser/FeatureOp；新增 web 诊断码/入口 | 无 | 无 | 纯函数/jsdom + 真栈 UI e2e | 同批；默认 off |
| shared | **预期无变更**；若评审要求共享诊断 helper 则 additive | 无 | 无 | contract-freeze 检查 | 若变更则先发 |
| viewer | 无改动（显示/选择回归） | 无 | 无 | 回归 | 同批 |
| editor | 无 | 无 | 无 | 回归 | 不涉及 |
| itwinjs-core | 无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 无 | 无 | 无 | 无 | 不涉及 |
| modeling-server（私有） | 消费现有 `updateParams`/regionRefs 严格消费；不新增 RPC/schema | 无 | 无 | 既有消费测试复核 + ref 集/结构键确认 | 无新产物要求（默认 off） |
| webhook-agent | 无 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无 | 无 | 无 | 回归 | 不涉及 |

- **版本兼容矩阵**：`paramsVersion=2`、`requestVersion=2`、`interfaceVersion`
  （1.90.0，CCB 未签）均不变；C+ **不 bump**。B0/B1（若做）才需要 1.90 扩展
  或 1.91 + freeze/bundle/旧新矩阵。
- **配对 PR**：shared 无变更 → web + 私有确认即可；若新增 shared additive →
  shared→backend→web 同批并更新冻结矩阵/bundle。
- **冻结**：本 AIRR 不改 `INTERFACE-FREEZE-MATRIX.md`/`contract-freeze.json`/
  `rpc-validator-freeze.json`/`contract-bundle.json`；实现 PR 若触碰 shared 再
  按规则更新。
- **发布顺序**：不发布；产品启用需 DQ-33/DQ-04 + CCB-5/6/8 + 真栈 e2e + 回滚
  演练；Gate/Stage 不变。

### 4.1 运行时 flag 组合（提案）

| flag | 作用 | 缺省 | 说明 |
|---|---|---|---|
| `VITE_SKETCH_V2_FEATURE_REPAIR`（新，提案名） | 修复入口/对话框 | **off** | 非法值 fail-closed off；仅构建期 |
| `VITE_SKETCH_V2_OUTPUT_UI` | 严格 v2 output 读面/区域 | off | 修复依赖；off 时不显示入口 |
| `VITE_RPC_V2_WRITE_MODE` | v2 声明写（若 v2 身份行） | off | 修复 v2 身份行需 `enforce` |
| `SKETCH_V2_FEATURE_CONSUME`（私有） | 特征消费 v2 refs | off | 服务端前提 |
| `SKETCH_V2_OUTPUT_MODE`/`SKETCH_V2_OUTPUT_RPC`（私有） | output 读面 | off | 服务端前提 |
| `RPC_V2_WRITE_MODE`（私有） | v2 声明写 | off | 若 v2 身份行走 v2 声明 |
| `SKETCH_V2_RELATIONS`（私有） | 关系写 | off | 仅制造 stale 的测试路径 |

> 修复入口至少要求 `VITE_SKETCH_V2_FEATURE_REPAIR=enforce/on` +
> `VITE_SKETCH_V2_OUTPUT_UI=enforce`；若走 v2 声明写还要求
> `VITE_RPC_V2_WRITE_MODE=enforce` + 服务端 `RPC_V2_WRITE_MODE=enforce`。任何
> 一项不满足 → 不显示/禁用入口，**不回退 v1、不静默 strip**。

---

## 5. 数据 / 事务 / 安全

### 5.1 数据事实源与 schema

- 事实源：`FeatureTreeEntry.params`（BIS/iModel 上的特征 params）+ 草图
  design/json + 1.0.5 output record。修复只写 feature params 的目标 ref 数组。
- 诊断是**只读投影**：不写设计、不写 output、不写 idMap、不建第二缓存事实。
- schema/迁移：**无变更**。旧 refs 保持 exact pin（fail-closed）；修复写入新
  全 pin；不迁移/不批量改写/不 last-healthy backfill。
- 旧数据 fixture：v1 无 refs 文档、v2 refs 文档、relation 文档、冷开 fixture
  保持逐字可读。

### 5.2 事务边界与 undo

- 一次修复 = 一个 `updateParams` = 一个 EditTxn = 一次 undo；全部 refs 或零。
- 预览/诊断/取消/失败零写：无 `applySketchEdit`/`applyFeatureOp`，无
  revision/designHash/journalSeq/idMap 变化。
- undo 恢复旧（陈）refs → 特征回到 faulted；redo 重新应用新 pins；不宣称
  “undo 后自动重新求值成功”。
- 草图 undo（关系编辑回退/C06）可能让修复后的 pins 再次陈；诊断重跑；
  不自愈、不自动重写。
- suppressed/rollback 不在第一切片；不做跨状态混写。

### 5.3 写租约 / 权限 / 审计

- 复用 `applyOp` 的写租约/ACL/PEP；不新增权限面。
- `canEdit=false` 时入口不出现/禁用；程序化路径由 gate + 服务端拒绝兜底。
- CommandJournal/OpLog 记录 actor/op payload；日志不含私有路径/密钥/客户数据；
  公共仓不记录私有源码/路径。

### 5.4 稳定码（提案；CCB-5 裁决；2026-12-11 按 AF-1 WP-04 §2.10 分三层）

**三层命名空间（不得混用）**：

1. **shared/wire 码**：精确字符串，可跨仓、可持久化/经 RPC 返回；不得把
   web 短名写进此层。
2. **`web-sketch-v2-repair/*` 读侧诊断短名**：仅 web 命名空间、不持久化、
   不是 wire 码；不得冒充 shared/私有求值码。
3. **私有求值/写回原因**：公共仓不枚举、不伪造；web 不得由 `Status=1`
   反推具体原因。

**A. shared/wire 码（精确字符串；现状或提案，不是 web 短名）**

| 条件 | wire 码/现状 | 状态/说明 |
|---|---|---|
| ref 结构非法/缺 pin | `rpc-v2/region-refs-pin-incomplete`、`rpc-v2/region-refs-duplicate`、`rpc-v2/region-refs-mixed`、`rpc-v2/region-refs-scope-mismatch`、`rpc-v2/region-refs-legacy-overlap`、`rpc-v2/invalid-ref`、`rpc-v2/invalid-id`、`rpc-v2/unknown-key` | 已有（写形状 parser `parsePinnedFeatureRegionRefV2`） |
| `paramsVersion` 非 2（shared matcher） | `sketch/stale-revision`；**无 `reason` 字段**（details 仅有 `actual`） | 已有；lifecycle resolver 的 `details.reason = "params-version-mismatch"` 是内部原因，首切片不可用 |
| scope 不符（shared matcher） | `sketch/invalid-envelope`（无专用 scope 码） | 已有；是否细分由 CCB |
| sketchId 不符（shared matcher） | `sketch/region-missing` | 已有；语义不理想，细分 TBD |
| regionId 0 命中 / >1 命中 / signature 不符 | `sketch/region-missing` / `sketch/region-ambiguous` / `sketch/region-signature-mismatch` | 已有 |
| `sketchRevision` 陈（shared matcher） | `sketch/stale-revision`；**无 `reason` 字段**（details expected/actual） | 已有；`sketch-revision-mismatch` 只是 lifecycle resolver 内部 `details.reason`，不是本码的 reason，首切片不可用 |
| `designHash` 陈 | `sketch/stale-design-hash` 是既有 shared `SketchDiagnosticCode`（用于 `SketchOutput` 的 `expectedDesignHash` 校验） | 已有码；**无 feature RegionRef 执行点**；首切片只在 web 读侧诊断，不得宣称 wire 已接线 |
| output 不可用 | `sketch/output-unavailable`（reason 透传；私有 reasons 不枚举） | 已有家族 |
| 草图编辑 base pin 陈 | `sketch/base-stale`（pin=`revision`/`designHash`/`journalSeq`；`checkSketchEditBasePinsV2`） | 已有；只用于草图编辑 |
| 有序历史 feature base 陈 | `feature-op/stale-base`（WP-06 提案） | 提案/未冻结；**无裸 `base-stale` wire 码** |

> 现状公开证据只确认 `sketch/output-unavailable` 家族；本层新增/未接线码
> 均未实现/未签收，不得写成已存在，也不得把 web 短名放此层。

**B. `web-sketch-v2-repair/*` 读侧诊断短名（仅 web；不持久化，不是 wire 码）**

| 场景 | 短名（统一 `web-sketch-v2-repair/` 前缀） | 行为 |
|---|---|---|
| ref 结构非法/缺 pin | `stored-ref-invalid`（path） | 不可解释；允许显式全量重选或取消 |
| `paramsVersion` 非 2 | `params-version-mismatch` | 不可按兼容读取；显式重选/取消 |
| 目标草图/设计/output 不可用 | `output-unavailable`（reason 透传） | 不可修；不 last-healthy |
| scope 不符 | `ref-scope-mismatch` | 不可自动；显式重选/取消 |
| sketch 不符 | `ref-sketch-mismatch` | 同上（结构变更不在 C+） |
| regionId 不存在 | `ref-region-missing` | 必须显式替换/移除；不推断 lifecycle |
| regionId 多命中 | `ref-ambiguous` | fail-closed；不自动 |
| signature 不符 | `ref-signature-mismatch` | 必须显式替换/移除 |
| 头 pin 陈、身份存活 | `ref-head-stale`（reason: `revision`/`designHash`/`both`） | 用户显式 re-pin |
| lifecycle 语义不可用（首切片 fallback） | `ref-lifecycle-unavailable` | 不可修；不推断 deleted/retired/lineage；零写 |
| 身份解析上下文不支持 | `unsupported` | 不可修；显示通用原因；零写 |
| ID-only 目标消失 | `id-only-ref-missing`（path） | 本切片不可修；提示重建/后续 |
| 特征不可修（legacy/v1/suppressed/rollback/reader 形态不支持） | `feature-not-repairable` | 诚实禁用；零写 |
| 未解析完/最小值/顺序/重复不满足 | `repair-incomplete` | 禁用提交；零写 |
| 提交前设计头变化 | `base-stale` | 禁用提交；重新诊断；零写 |
| 写形态不可用（身份/写门不满足） | `write-unsupported` | 禁用；不 strip/不降级 |

**不在 C+ 首切片**（后续切片，需先有 lifecycle web 读面）：
`web-sketch-v2-repair/ref-lifecycle-deleted`、
`web-sketch-v2-repair/ref-retired-undo`、
`web-sketch-v2-repair/ref-lineage-ambiguous`、
`web-sketch-v2-repair/ref-lineage-incomplete`。首切片不得发送这些码；需要
lifecycle 语义时只发 `web-sketch-v2-repair/ref-lifecycle-unavailable`。

**既有 web 读面短名**：`web-sketch-v2-output/{design-read-failed,
design-invalid,design-unavailable,output-read-failed,output-invalid,
output-unavailable,pin-mismatch,boundary-unavailable}` 是 web 读面命名空间，
同样仅 web、不是 wire 码；诊断可引用，不得持久化或写入 shared 词表。

**C. 私有求值/写回原因**

- 私有 evaluator/writeback 的稳定原因不在公共仓枚举；web 不得从
  `Status=1` 反推或伪造；
- 公共诊断只到 `sketch/output-unavailable` 家族与上述 web 分类；
- 若未来需要映射私有原因，必须 CCB/私有书面确认并版本化，不得在 C+ 中
  自造同名码。

**D. 诊断与求值不一致**：若 web 诊断所有 refs 为 `current` 但特征仍
`Status=1`，显示 `web-sketch-v2-repair/feature-not-repairable`/通用求值
失败，**不写**；不得把“引用已修复”当成功。

---

## 6. 性能与渲染

- **诊断读放大**：按 stored refs 的 `sketchId` 去重读取；只在打开修复入口
  时发；不做树渲染期逐行诊断。loft 只读 stored section 草图（不要沿用现有
  编辑回显对所有 `sketchOptions` 的探测）。
- **区域列表**：来自同一 output 视图；不新增几何求值/渲染管线。
- **面域拾取**：复用现有 `FeatureProfilePicker`（canvas overlay，只显示，
  不参与持久化）；不新增 render pipeline。
- **预览（可选）**：如果启用，只能用现有 `previewOp` 影子求值；v2 edit
  preview 当前被 gate 挡住，是否开放是 OD-FR-6；不新增预览 RPC。
- **上限**：`FEATURE_REGION_REFS_MAX_V2=256`（loft 同）；典型 1–3 refs；
  禁止 O(n²) 诊断；大文档只诊断目标特征。
- **视觉基线**：无；Onshape 修复入口/文案/视觉 live 未采集，不得先做 1:1
  断言。

---

## 7. 测试证据

> 本 AIRR 是设计稿，**没有运行任何实现测试**。下列是开工后必须补齐的证据
> 门槛；不得用 jsdom-only 宣称完成，也不得把设计写成 PASS。

### 7.1 单元 / jsdom（web）

1. **诊断分类矩阵**（均按 `web-sketch-v2-repair/*` 读侧短名断言，不是 wire
   码）：`current`、`ref-head-stale(revision/designHash/both)`、
   `ref-region-missing`、`ref-signature-mismatch`、`ref-ambiguous`、
   `ref-scope-mismatch`、`ref-sketch-mismatch`、`output-unavailable`（多
   reason）、`stored-ref-invalid`、`params-version-mismatch`、
   `ref-lifecycle-unavailable`；覆盖：
   - “region 缺失但 revision 也陈”必须报
     `web-sketch-v2-repair/ref-region-missing`（不是 `ref-head-stale`；反向
     证明不复用 shared 的 revision-first 顺序）；
   - “请求 lifecycle 语义”→ `web-sketch-v2-repair/ref-lifecycle-unavailable`，
     且**无 lifecycle RPC/读面调用**，不推断 deleted/retired/lineage；
   - scope/sketch 结构检查先于 feature-level output 门；output 门先于
     per-ref 的 regionId/signature/pin 分类；
   - “同 signature 不同 regionId”不得被建议。
2. **禁止回退**：无 area/index/centroid/nearest/ordinal 候选；无 signature-only
   选择；无 lineage 自动跟随；不因“无 lifecycle 记录”推断 deleted/retired。
3. **修复计划**：存活 ref 保持 regionId/signature/顺序；新 pins 来自当前
   output；不吸收新增 Region；不丢缺失 ref；缺失项必须显式替换/移除；
   最小值/顺序/唯一/单 scope/上限校验。
4. **载荷保真**：只改目标 ref 数组；其余 params/结构键逐字保留；不新增
   legacy `regions`/`regionIndex`；digest 覆盖实际发送载荷；v1/legacy 行
   不受影响。
5. **写声明**：v2 身份行 → v2 声明；legacy 身份行 → 按 OD-FR-5 选定分支；
   任何形态都不得 strip v2 refs 或静默降级。
6. **零写**：打开/诊断/改选择/取消/Esc/非法 → 0 `applyOp`；revision/
   designHash/journalSeq/idMap 不变；无自动 re-pin。
7. **基线复验**：诊断后设计头变化 → `web-sketch-v2-repair/base-stale` 禁用
   提交；重新诊断后可提交；不得用旧 pins 提交；不新增 feature base 第二形状
   （有序历史 base 唯一 `baseHistory` 提案；读 token 引用 WP-02）。
8. **入口/显示**：faulted v2 profile 特征显示修复项；v1/legacy/suppressed/
   rollback/非 v2 refs 不显示；flag off 无入口；错误码/路径可见。
9. **ID-only refs**：axis/path/endVertex/position 原样保留；目标消失 →
   `web-sketch-v2-repair/id-only-ref-missing`，不写。
10. **loft/sweep**：只改 sectionRefs/profileRegionRefs；截面顺序/草图成员/
    pathRefV2 不变；loft ≥2；sweep 恰 1。

### 7.2 真栈 UI e2e（必须；隔离栈）

复用/扩展 manage e2e 隔离栈（workers=1、retries=0、真实 worker solve +
ACIS 质量属性；测试 Vite 构建；独立端口）：

下表中的 `head-stale`/`region-missing`/`ambiguous` 等均为
`web-sketch-v2-repair/*` 读侧短名的简写，不是 wire 码；不得据此断言
shared/私有错误词表。

| # | 用例 | 期望 |
|---|---|---|
| E1 | relation edit count 3→2（现有夹具；旧 extrude 60 mm³） | 旧特征 `Status=1`；打开修复（**预期，需逐项 RegionId 断言**）：seed+inst1 = `head-stale`，inst2 = `region-missing`；本夹具缩减后只有 2 个 Region，缺失槽位只能显式移除（→ 提交 40 mm³）；若另有当前 Region 可选，替换必须由用户绑定到该槽位且不得重复 regionId；恰一次 `updateParams`；新 pins = 当前 rev/designHash |
| E2 | relation skip instance 1 → 2 Region | 同上；skipped 区域不复活；缺失槽位只走显式保留/移除；不自动替换/丢弃 |
| E3 | delete pattern → seed only | 2 个缺失 ref 必须逐项显式移除（或显式绑定到当前 seed 以外的不同 Region，若存在）；默认移除 → 20 mm³；不自动丢弃 |
| E4 | delete mirror → 生成 Region 缺失 | 生成 ref 缺失显式处理；本夹具当前只有 seed，默认移除 → seed-only 可重 pin；不按同 signature 自动匹配 |
| E5 | sketch rename | **预期** `Status=0`、pins 不变（rename 元数据语义）；若 stale，登记矛盾并暂停该用例 |
| E6 | sketch delete（有引用） | 预期 `sketch/referenced-by-feature` 零写；若守卫不覆盖 v2 refs，登记私有缺口 |
| E7 | sketch split/merge（可构造时） | 只断言当前 output 的 `web-sketch-v2-repair/ref-region-missing`/`web-sketch-v2-repair/ref-ambiguous` 与用户显式替换/移除；不自动跟随 lineage；**不断言** deleted/retired/lineage 自动解析，**不要求** lifecycle RPC；merge 受 DQ-13 限制 |
| E8 | extrude / revolve / boolean | 体积 oracle：extrude 20/40/60 mm³ 夹具；revolve/boolean 用既有真栈 oracle；ID-only axis 不被重写 |
| E9 | loft 多草图，只编辑其中一张 | 只有该草图 refs 变陈；其它 section pins 不变；顺序保持；≥2 |
| E10 | sweep profile + path | profile 重 pin；pathRefV2 原样；path 缺失 → 不可修 |
| E11 | 零写 | 打开/诊断/取消：0 `applySketchEdit`/0 `applyFeatureOp`；rev/hash/journalSeq/params 不变 |
| E12 | undo/redo | undo → 旧陈 refs + `Status=1`；redo → 新 pins + 成功；一次 undo 组 |
| E13 | 草图 undo（C06） | 修复后草图 undo 回到旧头 → 特征再次 stale；不自动自愈 |
| E14 | 冷开（未修复） | 仍 `Status=1`；last-body 行为按 OD-FR-8 断言（不得断言未决定的产品行为） |
| E15 | 冷开（修复后） | 体积/Region/refs 精确复现；无读路径写 |
| E16 | 默认 off | 无修复入口；v2 edit 仍 fail-closed；v1 行为逐字不变 |
| E17 | legacy 身份行 + additive refs（manage/C3 产物） | 按 OD-FR-5 选定分支验证；不得 strip/静默降级 |

### 7.3 Oracle

- 体积：extrude 夹具 seed 4 mm² ×5 = 20；2 Region = 40；3 Region = 60
  （manage e2e 已证）；revolve/boolean/loft/sweep 用既有 R-FEAT-15/真栈
  oracle，不硬编码未证实数值。
- Region 数/面积/signature/RegionId 逐项断言；位置变化用 centroid/bbox（非
  质量）验证“同一身份移动”。
- 质量属性走精确 native 通道或明确 approx；不用渲染公差做金标。
- 零写：applyOp/applySketchEdit 计数、revision/designHash/journalSeq/idMap
  不变。
- 真栈：独立栈/端口、workers=1、retries=0；禁止 jsdom-only 宣称完成。

### 7.4 证据门映射

| 门 | 内容 | 当前状态 |
|---|---|---|
| E0 | 纯函数/诊断/计划/载荷矩阵 | 无（本 AIRR 设计） |
| E1 | 私有 StandaloneDb（既有 updateParams/消费） | 部分已有（同 refs 冷重建）；换 ref 集未证 |
| E2 | 真栈 UI e2e（§7.2） | **无** |
| E3 | Onshape live 1:1（修复入口/Replace reference 语义） | `not-collected` |
| E4 | 几何/体积/身份 oracle | 部分（extrude 夹具）；其余待补 |
| E5 | 零写/一次 undo/redo/冷开/回滚 | 无 UI 证据 |
| E6 | 性能（诊断读放大） | 待 Owner |

### 7.5 known gaps / 不得放水

- `updateParams` 换 ref 集是否被服务端视为结构键翻转：**未证**；若拒收，
  C+ 需要专用修复 op 或 FeatureDialog 扩展（仍是现有 RPC 面内的实现选择，
  不是新 wire 形状；但需 CCB）。
- legacy 身份行 + additive refs 的更新写模式：**未证**。
- `sketch/output-unavailable` 的具体 reason（revision/designHash/region-
  missing/signature-mismatch）是否逐项可见：公共证据只到家族；web 诊断是
  读侧分类，不是私有求值码。
- lifecycle/lineage 无 web 读面：`identity-lifecycle.ts` 未从
  `modeling/index.ts` 导出，RPC 无 lifecycle 读方法，web 无读路径；首切片
  只 fail-closed 到 `web-sketch-v2-repair/ref-lifecycle-unavailable`，
  deleted/retired/lineage 分类属后续切片（需先定义读面）。
- 陈 pin 冷开、last-body 跨冷开、导出/测量/BOM：未测/待 Owner。
- split/merge 的 Region 身份/lineage 受 DQ-13；merge 真栈可能 blocked。
- Onshape 修复入口/文案/确认：live 未采集；不得称 1:1。
- `SK-E07/E08` 仍 `not-collected`。

---

## 8. 回滚与发布

- **代码回滚**：删除新增 `sketch-v2-region-ref-repair.ts`、修复模式分支、
  菜单/i18n 键与测试；既有 v2 编辑 fail-closed 路径保持；不影响 v1。
- **运行时回滚**：`VITE_SKETCH_V2_FEATURE_REPAIR=off`（缺省）→ 入口不可达；
  现有 v2 编辑仍 fail-closed；已修复的数据是普通 `updateParams` 结果，可按
  undo/历史回退；不 strip/downgrade。
- **数据回滚**：无 schema/迁移；无自动改写；旧 refs 仍 exact pin。若修复写
  错，撤销该次事务即可恢复旧 refs。
- **产物/provenance**：本 AIRR 不发布；若实现，web-only（或 shared additive
  才配对）并记录 commit/digest；无 release 声明。
- **发布门**：DQ-33 + DQ-04 + CCB-5/6/8 + 真栈 e2e（§7.2）+ 回滚演练 +
  W0/证据流程；Gate/Stage 不变。

---

## 9. 评审结论

- 复用矩阵完成：**是（Draft）**
- 跨仓影响明确：**是**（web 主；shared/私有预期零契约变更）
- 现状核对：**是**（v2 edit fail-closed、无 stored-ref 回显、树无 stale
  原因、updateParams 无 base pin、写门/标记扫描缺口已登记；AF-1 WP-04 §2.2
  单一顺序与 §5.4 三层词表已按 §2.12 文档级同步（2026-12-11），但仍是提案/
  未批准；lifecycle/lineage 首切片不含）
- 证据充分性：**否**（无 C+ 实现/真栈 UI e2e；Onshape live `not-collected`；
  updateParams 换 ref 集未证）
- P0 例外：**无新增**
- ADR：**不需要**（C+ 不新增 wire/schema）；若身份 matcher/base pin/
  designHash 语义变化则另立
- Owner 签字：**无（Draft / Pending Owner）**
- 结论：**Draft / Pending**——不是实现授权、不是证据、不是产品启用；
  **DQ-33 仍未决**

### 9.1 开放决策（OD-FR，编号供 Owner/ARB/CCB）

| # | 决策 | 选项 | 建议 | 映射 |
|---|---|---|---|---|
| OD-FR-1 | 修复入口形态 | (a) FeatureDialog 窄修复模式；(b) 专用修复对话框；(c) 树内联 | (a)/(b) 均可，保持同一宿主/同一写路径；先做窄模式 | DQ-33 / S7 |
| OD-FR-2 | 树 stale 原因显示 | (a) 仅通用 faulted + 打开时诊断；(b) 行级原因（需逐行读 RPC/cache） | (a)；避免读放大与误标 | DQ-33 |
| OD-FR-3 | 每特征 vs 批量 | (a) 每特征一次 updateParams；(b) 跨特征批量组 | (a) 第一切片；(b) 后置，复用 FeatureOp 组，无第二 undo | DQ-33 / CCB |
| OD-FR-4 | 缺失 ref 修复语义 | (a) 必须显式替换/移除；(b) 允许保留 latent（等 count 恢复）；(c) 自动丢弃 | (a)；latent 只在用户主动取消时保留（不写），不自动复活 | DQ-33 / CCB-7 |
| OD-FR-5 | ref 集是否可经 updateParams 更换；legacy 身份行写模式 | (a) v2 声明写 + 私有确认换 ref 集；(b) legacy additive 更新；(c) 本切片只支持 v2 身份行 | 先 (a) 并联合私有确认；(b) 仅当 CCB/私有书面允许；否则不做 | DQ-33 / CCB-6 |
| OD-FR-6 | 修复影子预览 | (a) 不预览，靠提交后状态；(b) 复用 previewOp 影子求值 | (a) 第一切片；(b) 需私有确认 v2 update preflight | DQ-33 / CCB |
| OD-FR-7 | 错误码/文案 | (a) 新增 `web-sketch-v2-repair/*` 读侧短名草案；(b) 复用既有 web 读面短名 | (a) + CCB-5 审核；按 §5.4 分三层（shared/wire、web 短名、私有原因）；不新增 wire 码，不把 web 短名当 wire 码 | CCB-5 |
| OD-FR-8 | 最后成功几何的产品语义 | (a) 显示+警告，阻断下游消费；(b) 隐藏 body；(c) 阻断测量/导出/BOM | 至少 (a)；测量/导出/BOM 需产品决定，不得静默成功 | DQ-33 / F15-A4 |
| OD-FR-9 | suppressed/rollback | (a) 只修 active 非 suppressed/非 clipped；(b) 允许 suppressed 修复 | (a)；suppressed/rollback 不修复、不混写 | DQ-33 |
| OD-FR-10 | 基线并发保护 | (a) UI pins 复验 + 服务端现有校验；(b) 未来 feature source pins 只经 WP-06 `FeatureOpCommandV1.baseHistory` 统一信封 + 独立 CCB/ADR | (a) 第一切片，**不新增** `expectedBase`/`baseSketchRevision`/`baseJournalSeq` 等第二形状；读 token 引用 WP-02；有序历史 base 唯一 `baseHistory`；web 短名 `web-sketch-v2-repair/base-stale`，wire 码用 `feature-op/stale-base`（WP-06）/`sketch/base-stale`（草图编辑） | DQ-33 / CCB |
| OD-FR-11 | designHash 语义放宽 | (a) C+ 只写 exact pins；(b) 同时实现 B0/B1 | (a)；B0/B1 独立 CCB/版本列车（1.90 扩或 1.91） | CCB-7 / CCB-1 |
| OD-FR-12 | sketch rename 预期 | (a) 元数据-only，不 stale；(b) 若实际 stale，纳入诊断 | (a) 契约口径；真栈确认；不为 rename 设计特例 | DQ-33 |
| OD-FR-13 | ID-only refs（axis/path/endVertex/position） | (a) 保留/不修；(b) 本切片一并修 | (a)；目标消失 = 不可修；后续另立 | DQ-33 / R-FEAT-14 |

### 9.2 批准前需补齐

1. DQ-33 方向裁决（C+ 先行；B0/B1 另行 CCB）。
2. 私有确认：`updateParams` 是否允许同一 sketch 内换 ref 集；哪些键是结构键；
   legacy 身份行 + additive refs 的更新写模式；`sketch/referenced-by-feature`
   守卫是否覆盖 v2 refs。
3. CCB-5 错误码/文案；CCB-6 配对；CCB-8 flag/默认。
4. 真栈 UI e2e 计划/隔离 harness 就绪 + 回滚演练。
5. Onshape live 修复入口/Replace reference 语义采集，或显式 blocked-evidence。
6. last-body 产品语义（Owner）与 C06 undo 口径。
7. AF-1 WP-04 §2.2 单一顺序与首切片 lifecycle 边界经 ARB/CCB 记录；本文件
   已按 §2.12 做文档级同步，但顺序/词表仍为提案，不因同步而视为批准或
   冻结。

---

## 10. 发现的矛盾 / 缺口（诚实登记）

1. **shared matcher 的顺序不适合诊断**：`matchSketchOutputRegionRef` 先比较
   `sketchRevision`（返回 `sketch/stale-revision`，**无 `reason` 字段**）再查
   `regionId`；因此一个“Region 已缺失且 revision 也陈”的 ref 会被误报为
   “仅 revision 陈”。C+ 按 WP-04 §2.2 的单一顺序（本文件 §3.3，2026-12-11
   对齐）在 web 读侧诊断；若要让 shared matcher 也改变顺序，是语义变更
   （CCB + 版本列车），不能在本切片暗改。该顺序仍是提案，未获 ARB/CCB
   签收。
2. **`designHash` 无 shared 执行点**：wire parser 要求它存在，但
   `matchSketchOutputRegionRef`/`resolveRegionRef` 都不比较 `designHash`；
   等值只在私有消费者/Web stored matcher。C+ 诊断必须显式比较；B0/B1 前必须
   统一所有者。
3. **`sketchRevision` 语义冲突**：`SKETCH-OUTPUT-REGION-DESIGN` Draft 说它是
   provenance/可选 expected pin；shared matcher、S1 `resolveRegionRef` 和
   v1.90 feature 写入都做等值强制。C+ 按“等值 pin”设计；语义归属仍未裁。
4. **S1 与 shared matcher 顺序不一致**：S1 `resolveRegionRef` 是
   regionId→sketchId→signature→sketchRevision→paramsVersion→state（不查
   `designHash`）；shared matcher 是 revision→regionId→signature；两者对
   “同时陈/缺”的原因归类不同。C+ 首切片不消费 S1/lifecycle，按当前 output
   的 ID-first 分类（§3.3）；canonical 单一顺序按 WP-04 §2.2 提案统一，仍需
   ARB/CCB 记录。
5. **manage AIRR 的 deleteRelation 守卫与真栈冲突**：AIRR manage §3.2.4 说
   `deleteRelation` 受下游特征引用守卫；manage e2e §4.3 在旧 extrude 仍持有
   regionRefs 时删除关系成功（随后 `Status=1`）。说明守卫要么不覆盖
   `RegionRefV2`，要么表述不成立。C+ 必须存在（不能只依赖守卫）。
6. **v2 特征编辑当前不可用 vs C3 已用 updateParams 重建**：FeatureDialog 对
   v2 sketch channel 的 `mode==='edit'` 显式禁提交；C3 的 `updateParams` 是
   test/raw 路径。C+ 不能假设“现成编辑”可用；必须新 AIRR/入口（本文件）。
7. **写门/标记扫描缺口**：`readFeatureParamsV2` 与 `hasRpcV2WriteMarkers` 都
   不识别 `regionRefs/sectionRefs/profileRegionRefs/pathRefV2/axisRefV2/
   positionRefsV2`。只改 refs 的 `updateParams` 可能不被识别为 v2 写：
   v2 身份行若缺声明会被 gate 兜底，但 legacy 身份行可能走 legacy 写；这与
   R2“off 下 v2 编辑 fail-closed”的口径存在张力。C+ 必须显式声明或扩展扫描
   （CCB）。
8. **“sketch rename 会 stale”与契约不符**：`renameFeature` 只改显示名，不改
   params/依赖图/OpLog；草图名不在 `SketchDefinitionV2`。按当前契约 rename
   不应推进 revision/designHash。真栈需核实；若 stale，登记为缺陷/矛盾，
   而不是设计 rename 特例。
9. **sketch delete 守卫覆盖范围未证**：`deleteSketchV2` 有
   `sketch/referenced-by-feature` + `referrers`（公共契约），但守卫是否扫描
   所有 v2 refs 子键（regionRefs/sectionRefs/profileRegionRefs）未证；若类似
   deleteRelation 的缺口存在，C+ 需要“草图不存在/不可修”路径。
10. **`Status=1` 无公共原因**：`FeatureTreeEntry.status` 只有数字；树无 stale
    原因；私有求值码只到 `sketch/output-unavailable` 家族。C+ 的 web 诊断是
    读侧分类，可能和私有求值原因不一致；两者不得混写/互相冒充。
11. **updateParams 无 base pin**：FeatureOp 没有草图编辑的
    `baseRevision/baseDesignHash/baseJournalSeq`；C+ 的“陈旧基线零写”只能
    由 UI 复验 + 服务端现有校验兜底，**不新增** feature 编辑/修复的第二 base
    形状（`expectedBase`/`baseSketchRevision` 等）；有序历史 base 唯一为
    WP-06 `FeatureOpCommandV1.baseHistory`（提案），读 token 引用 WP-02
    `base:{revision,journalSeq,rowsHash}`；wire 错误码为
    `feature-op/stale-base`（WP-06）/`sketch/base-stale`（草图编辑），web
    短名为 `web-sketch-v2-repair/base-stale`；并发窗口的正式语义需要
    OD-FR-10。
12. **legacy 身份行 + additive refs 无写路径结论**：manage/C3 创建走的
    legacy `insertFeature` + refs；这些行的编辑写声明未定义；C+ 不能只设计
    v2 身份行。
13. **loft/sweep 当前整表只读**：`EDITABLE_EDIT_FEATURE_TYPES` 不含 loft/
    sweep；C+ 的 ref-only 修复是新写能力，必须保持结构键不变并单独验证。
14. **按最后成功几何仍可测量**：manage e2e 证明 `getMassProperties` 仍返回
    60 mm³ 且无 `massError`；若产品面继续显示/导出/测量，会形成“假成功”。
    本 AIRR 只建议显示+警告/不消费；最终策略未决（OD-FR-8）。
15. **诊断原因码是新契约面**：`web-sketch-v2-repair/*` 只是 web 读侧短名
    命名空间（不持久化、不是 wire 码）；如果未来要进入 shared/私有错误
    词表或 RPC DTO，需要 CCB/版本，不在 C+。三层划分见 §5.4。
16. **lifecycle/lineage 无 web 读面**：`identity-lifecycle.ts` 未从
    `modeling/index.ts` 导出，RPC 无 lifecycle 读方法，web 无读路径；C+
    首切片不读取 lifecycle/lineage，不推断 deleted/retired/lineage。需要
    lifecycle 语义时只返回 `web-sketch-v2-repair/ref-lifecycle-unavailable`
    （不可修/零写）；deleted/retiredUndo/lineage 分类属后续切片，须先定义
    web 读面（导出/读 RPC/缓存 + “无记录”稳定分类）并另行提案。

---

## 11. 不宣称

- 不宣称本 AIRR 已批准/已实现/已产品启用；不宣称修复 UX 可用。
- 不宣称 DQ-33 已裁决；不宣称 C+/B0/B1、CCB-7、1.90/1.91、Region/identity
  ADR 已签字。
- 不宣称 Onshape 1:1；`SK-E07/E08` 仍 `not-collected`，W0-A `accepted=0`；
  Help 二次整理不是 live 证据。
- 不宣称自动 re-pin、stale 树徽标、稳定原因码、批量修复、last-body 导出/
  测量策略已实现/已决定。
- 不宣称关系删除的下游守卫、草图删除守卫覆盖 v2 refs、updateParams 可换
  ref 集、legacy 身份行可写。
- 不宣称 AF-1 WP-04 §2.2 的单一顺序/词表已批准/冻结；本文件 2026-12-11
  的对齐是文档级同步，不表示 AUD2-04 已由 ARB/CCB 关闭。
- 不宣称 C+ 首切片包含 lifecycle/lineage 或存在 lifecycle web 读面；不宣称
  `web-sketch-v2-repair/ref-lifecycle-deleted`/`ref-retired-undo`/
  `ref-lineage-*` 可用；lifecycle 语义只 fail-closed 到
  `web-sketch-v2-repair/ref-lifecycle-unavailable`。
- 不宣称 `web-sketch-v2-repair/*` 是 wire 码或已进入 shared/私有词表；
  wire 码仅为 §5.4 A 层列出的现状/提案字符串。
- 不宣称 Gate/Stage/能力账本/release 改变：**G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 accepted=0。**
- 本文件未编辑任何 shared/RPC/schema/source/test/CI/其它文档；未
  commit/push/publish；2026-12-11 对齐只修改本文件自身。

---

## 12. 参考（仓库相对路径）

**决策/证据**

- `docs/architecture/R-SKETCH-26-REGIONREF-REPIN-DECISION-2026-12-10.md`
- `docs/architecture/R-SKETCH-RELATIONS-MANAGE-UI-E2E-EVIDENCE-2026-12-10.md`
- `docs/architecture/AIRR-P1A-SKETCH-RELATIONS-MANAGE-UI-DRAFT-2026-12-10.md`
- `docs/architecture/ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`
- `docs/architecture/PHASE-1-REMAINING-BACKLOG-2026-12-10.md`
- `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-33）
- `docs/architecture/C3-V2-REGION-REF-SELECTION-EVIDENCE-2026-12-09.md`
- `docs/architecture/C3-V2-OUTPUT-WEB-CONSUMPTION-EVIDENCE-2026-12-09.md`
- `docs/architecture/AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08.md`
- `docs/architecture/S1-IDENTITY-LIFECYCLE-SHARED-EVIDENCE-2026-12-09.md`
- `docs/architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md`
- `docs/architecture/SKETCH-OUTPUT-REGION-DESIGN-2026-12-08-DRAFT.md`
- `docs/architecture/AIRR-P1A-PORTS-MULTIOUTPUT-2026-12-08.md`
- `docs/architecture/AF-1-WP04-REGIONREF-RESOLVER-CPLUS-PROPOSAL-2026-12-11.md`
  （§2.2 单一 resolver 顺序/§2.10 三层词表/§2.12 C+ AIRR delta；提案，未批准）
- `docs/architecture/AF-1-VERIFICATION-AUDIT-ROUND2-2026-12-11.md`（AUD2-04）
- `docs/parity/ONSHAPE-1TO1-W0A-SKETCH-CHECKLIST-2026-12-08.md`

**shared 源码**

- `luban-cad/packages/shared/src/modeling/identity-v2.ts`（`RegionRefV2`/
  `parseRegionRefV2`/designHash pin）
- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
  （`SketchDefinitionV2`/`matchSketchOutputRegionRef`/signature）
- `luban-cad/packages/shared/src/modeling/identity-lifecycle.ts`
  （`resolveRegionRef`/lineage/`signature-is-not-identity`）
- `luban-cad/packages/shared/src/modeling/sketch-relations.ts`
  （relation 账本/designHash 输入）
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
  （`parseFeatureRegionRefsV2`/loft/sweep validators/`checkSketchEditBasePinsV2`）
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
  （`updateParams`/`FeatureTreeEntry`/`deleteSketchV2`/`renameFeature`）
- `luban-cad/packages/shared/src/modeling/history-schema.ts`（`legacyStatusOf`）
- `luban-cad/packages/shared/src/modeling/query-resolve.ts`（Query 解析，
  非 Region 身份）

**web 源码（只读引用）**

- `luban-cad/apps/web/src/modules/part-studio/dialogs/FeatureDialog.tsx`
- `luban-cad/apps/web/src/modules/part-studio/components/FeatureProfilePicker.tsx`
- `luban-cad/apps/web/src/modules/part-studio/components/PartStudioCanvas.tsx`
- `luban-cad/apps/web/src/modules/part-studio/components/PartStudioSidebar.tsx`
- `luban-cad/apps/web/src/modules/part-studio/PartStudioPage.tsx`
- `luban-cad/apps/web/src/modules/part-studio/tree/FeatureTree.tsx`
- `luban-cad/apps/web/src/modules/part-studio/tree/TreeRow.tsx`
- `luban-cad/apps/web/src/modules/part-studio/hooks/useFeatureTree.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-output-ui.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/rpc-v2-write-gate.ts`
- `luban-cad/apps/web/src/modules/part-studio/internal/rpc-v2-readsurface.ts`
- `luban-cad/apps/web/src/modules/part-studio/stores/use-part-studio-store.ts`

**Onshape Help 二次整理（非 live）**

- `docs/research/onshape-help-analysis/sections/documents.md` §4.8（Repair/
  Replace reference 1:1 + Propagate）
- `docs/research/onshape-help-analysis/sections/ps-core.md`（改草图/变量/上游
  触发下游重算）
- `docs/research/onshape-help-analysis/sections/view-eval-glossary.md`（Feature
  list 失败/断选择状态）

**私有（仅类别级）**

- 私有 modeling-server 的 feature 消费/`updateParams`/output 有效性/引用守卫；
  本 AIRR 只引用公开证据文档中的类别级行为，不复制私有源码/路径/计数。
