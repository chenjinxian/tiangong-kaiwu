# AF-1 WP-07 — 特征编辑 / Fault / last-healthy 生命周期契约提案

> **状态：Proposed / Pending。本文件不是接口冻结、不是 RPC/schema 变更、不是
> AIRR/ADR 批准、不是实现授权、不是证据、不是 Gate/Stage/release 变化。**
>
> 本文件是
> `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md` WP-07 的具体
> 提案；所有名字/字段/状态名均为**建议**，最终由 ARB/CCB 决定。
>
> **方向批准与正式批准的区别（必须逐字保留）**：`AF-0.2-OWNER-DECISION-RECORD-2026-12-11.md`
> 记录的是 Owner 对 **FZ-07 推荐解 A 的架构方向批准**；它**不是** C+ AIRR
> （`AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md`）、S2-04 状态 schema、
> DQ-33、任何 ADR 或任何 CCB 契约/版本的批准。本文件不把“方向已批准”写成
> “C+/S2-04/DQ-33 已批准”，也不代替 ARB/CCB 签收。
>
> 日期：2026-12-11（按
> `docs/architecture/AF-1-CONSISTENCY-AUDIT-WP04-08-2026-12-11.md` 的
> AUD2-03/06/10/12 做文档级修订；修订不等于批准/冻结，逐条状态见 §9）
> 依据：
> - `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`（FZ-07）
> - `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md`（WP-07）
> - `docs/architecture/AF-1-CONSISTENCY-AUDIT-WP04-08-2026-12-11.md`（第二轮审计输入）
> - `docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`（`baseHistory`/统一命令信封）
> - `docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`（`base` 读 token）
> - `docs/architecture/AF-0.2-OWNER-DECISION-RECORD-2026-12-11.md`（仅方向）
> - `docs/architecture/AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md`（C+，Draft/Pending）
> - `docs/architecture/R-SKETCH-26-REGIONREF-REPIN-DECISION-2026-12-10.md`（Draft/Proposed）
> - `docs/architecture/S2-04-HISTORY-STATE-SCHEMA-EVIDENCE-2026-12-10.md`（internal schema 证据）
> - `docs/architecture/AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08.md`（F-15，Draft/Pending）
> - `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-03、DQ-16、DQ-33）
> - `luban-cad/apps/web/src/modules/part-studio/dialogs/FeatureDialog.tsx`
> - `luban-cad/apps/web/src/modules/part-studio/tree/FeatureTree.tsx`
> - `luban-cad/apps/web/src/modules/part-studio/hooks/useFeatureTree.ts`
> - `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
> - `luban-cad/packages/shared/src/modeling/history-contract.ts`
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**
>
> 公共仓边界：只使用仓库相对路径与公开/脱敏事实；不包含私有源码、私有绝对
> 路径、密钥、native 构建证据或客户数据。

---

## 0. 目标与结论摘要

### 0.1 目标

把 FZ-07 的“特征编辑 / 重建 / fault / 修复生命周期”写成可评审的契约，
衔接 FZ-02（历史树/状态）、FZ-04（RegionRef/修复）、FZ-06（preview/undo
组），并明确：

1. 创建与编辑是否同构、结构键在编辑时是否只读；
2. 一次编辑的用户可见事务/undo 单位；
3. stale base / 并发编辑如何拒绝且零写；
4. `faulted` 是否持久、谁产生、保留什么、如何暴露原因；
5. last-healthy 几何的显示/消费/导出/BOM 边界；
6. C+ 显式修复、自动 re-pin、edit-to-creation/Final/paused 的先后关系；
7. 现有 v2 feature edit fail-closed 是否改变（本提案建议不改变）。

### 0.2 建议结论（未批准）

1. **创建/编辑同构**：同一 form model/字段渲染器/校验路径；编辑模式只读
   结构键，只有契约明确允许的引用槽位可经 C+ 修复入口显式修改。
2. **编辑=一次 FeatureOp（`updateParams`）=一个事务边界=一个用户可见 undo
   组**（undo 权威按 FZ-06/WP-06，不另造）；失败/取消/校验拒绝零写；成功
   推进行级 `paramsVersion`/`paramsDigest` 与输出 revision（由同一 evaluator
   决定，web 不自行推进）。
3. **stale base 拒绝**：`updateParams` 当前没有 base pin（仅草图编辑
   `SketchEditRequestV2` 有 `baseRevision`/`baseDesignHash`/`baseJournalSeq`，
   由 `checkSketchEditBasePinsV2` 做等值校验）；第一切片用 UI 侧捕获 pins
   + 提交前复验 + 服务端现有校验。本批不新增 feature 编辑/修复的第二套
   base 形状：有序历史 base 唯一为 WP-06 `FeatureOpCommandV1.baseHistory`，
   base 读 token 用 WP-02 修复后的 `base: {revision, journalSeq, rowsHash}`；
   未来若要加 feature source pins，只能进 WP-06 统一信封并另立 CCB 决定。
4. **持久 `faulted` + 稳定原因码**：唯一状态权威沿用 canonical
   `HistoryRow` 五态（`active/pending/faulted/suppressed/rollback-clipped`，
   优先级 `rollback-clipped > suppressed > faulted > pending > active`）；
   `faulted` 行保留 `params` 与 `lastHealthyOutputRevision`；web/树只读投影，
   不另算状态。
5. **last-healthy 仅显示**：不作为 current output、不被下游/端口消费、修复
   诊断不读取它；建议不默认导出、不进 BOM、不参与测量，除非 Owner 另行
   明确批准；测量/导出/BOM 的最终策略待 Owner/ARB 决定。
6. **C+ 显式修复先行**：稳定 stale 原因、ID-first 身份预检、缺失/歧义必须
   用户显式处理、每特征一次 `updateParams`、一次 undo、失败/取消零写；
   `AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md` 仍是 **Draft/Pending，
   未批准**。
7. **自动 re-pin B0/B1 后置**：仅在 CCB 批准、独立版本/flag、全部身份条件
   满足时允许；缺失/歧义/lineage 不唯一一律 fail-closed；禁止静默 retarget。
8. **edit-to-creation / Final / paused 归入 FZ-02 统一**：作为历史编辑/
   状态语义的一部分，不另造 cursor/状态机；S2-04 已明确这三项 deferred，
   不进入 C+ 首切片。
9. **不改变现有 fail-closed**：v2 feature edit 正路径、v2 草图 edit 提交门、
   `paramsV2.hasV2` 禁写与所有既有默认行为保持不变；任何解禁必须先有独立
   AIRR/ADR、AF-2 开工授权与真栈证据。

### 0.3 本提案不做什么

- 不实现 v2 feature edit、fault/repair UI、B0/B1、edit-to-creation/Final/
  paused；
- 不修改 `FeatureDialog`/`FeatureTree`/`useFeatureTree`/shared/RPC/schema；
- 不改变 `updateParams` 形状、不新增 RPC 方法、不改任何默认 flag；
- 不导出 S2-04 internal 状态模块；
- 不把 AF-0.2 的方向记录当作 C+ AIRR/DQ-33/S2-04/CCB 的批准。

---

## 1. 现状（只读事实）

### 1.1 编辑入口与 fail-closed

| 事实 | 位置（仓库相对） | 对提案的含义 |
|---|---|---|
| 通用 `FeatureDialog` 的 `EDITABLE_EDIT_FEATURE_TYPES` 仅覆盖 `extrude/revolve/fillet/chamfer/mirror/pattern/booleanAdd/booleanSubtract` 8 类；注释明确 loft/sweep 换草图会被服务端结构守卫拒收、`booleanBodies` 参数整体不可变 | `luban-cad/apps/web/src/modules/part-studio/dialogs/FeatureDialog.tsx`（`EDITABLE_EDIT_FEATURE_TYPES`、`editReadOnly`） | 编辑能力是**按类型白名单**，不是统一的创建/编辑同构契约 |
| 结构键锁定：`structuralLocked = mode === 'edit' && applyOp !== undefined`；`editReadOnly = structuralLocked && !editParamsSupported`；loft/sweep 编辑整表只读 | 同上 | 结构键只读方向已存在，但缺 canonical 结构键清单与修复例外 |
| v2 草图通道在 edit 模式被显式挡住：`v2OutputBlocksSketchSubmit = v2OutputActive && mode === 'edit'`；注释写明“updateParams 会重写面域语义，仍 fail-closed” | 同上（提交门/`sketchReady`） | v2 特征编辑正路径缺失，不能用“现成编辑”假设 C+ 可用 |
| 已落库 params 含 v2 字段（`edgeRefV2`/`faceRefsV2`/`neutralFaceRefV2`/`faceRefV2`/`endFaceRefV2`/BodyRef v2 或 v2 声明）时，web 禁提交，避免 stale v2 转发或静默 strip 成 v1 写 | 同上（`paramsV2.hasV2`、`v2WriteRow`） | v2 编辑门是 fail-closed，且与写门/身份门耦合 |
| stored v2 refs 只读回显仅覆盖 loft/sweep（`storedV2LoftRefsPresent`/`storedV2SweepRefsPresent`）；extrude/revolve/boolean 无 stored-ref 回显 | 同上；C+ AIRR §0.2 | 修复诊断需要新增只读分类，但不得新增第二选择权威 |

### 1.2 树状态与 fault/pending/rollback/Final

| 事实 | 位置（仓库相对） | 对提案的含义 |
|---|---|---|
| `FeatureTreeEntry.status: number` 是 legacy 数字状态（0=success，非 0=failure）；没有 typed 5 态、原因码或 fault/pending 字段 | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`（`FeatureTreeEntry`） | 当前树不能承载本提案的持久 fault 语义；需要 additive 读面（WP-02） |
| `useFeatureTree` 只把 `status !== 0` 映射为 `hasError`；树行只投影错误/抑制，不显示 stale 原因 | `luban-cad/apps/web/src/modules/part-studio/hooks/useFeatureTree.ts`、`tree/TreeRow.tsx` | 原因展示必须来自读侧诊断或 typed 读面，不能由数字 status 反推 |
| `FeatureTree` 的 rollback 位置只是 `aria-hidden` 装饰条；无 rollback/paused/Final 的交互语义 | `luban-cad/apps/web/src/modules/part-studio/tree/FeatureTree.tsx` | rollback/Final/paused 不属于本提案首切片 |
| canonical `HistoryRow` 已有 5 态与优先级、`fault`/`pending`/`rollback`/`suppression`、`HistoryRowFaultState`（`code/cause/failedRevision/diagnostics/lastHealthyOutputRevision/releaseBlocked:true`） | `luban-cad/packages/shared/src/modeling/history-contract.ts` | 这是唯一状态语义基线；但当前是 internal/未接产品 |
| S2-04 已实现 internal 状态计划/校验（suppression 级联、fault/pending、优先级、稳定 `history-state/*` 码），但**未接 RPC/持久化/UI**；AIRR `AIRR-P1A-SUPPRESSION-FAULT-2026-12-08` 仍 Draft/Pending | `docs/architecture/S2-04-HISTORY-STATE-SCHEMA-EVIDENCE-2026-12-10.md` | 内部证据不等于产品接入；本提案只定义接入验收，不宣称已接入 |
| 隔离真栈已观察：设计头变化后旧特征 `Status=1`，最后成功几何仍可被 `getMassProperties` 读取；生产恢复路径是删除特征后重建 | `AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md` §0.1/§0.2；`R-SKETCH-26-REGIONREF-REPIN-DECISION-2026-12-10.md` §1.2 | “求值 fail-closed”不等于“产品面 fail-closed”；last-healthy 暴露是已知缺口 |

### 1.3 C+ 修复与并发

| 事实 | 位置（仓库相对） | 对提案的含义 |
|---|---|---|
| C+（显式修复/重选）AIRR 仍 Draft/Pending Owner；未批准、未实现 | `docs/architecture/AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md` | C+ 不能作为已批准前提；本提案只引用其设计边界 |
| DQ-33 仍未决；AF-0.2 只记录 Owner 对 FZ-04/FZ-07 的**方向**选择，**未**形成 DQ-33 正式决定记录 | `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md` DQ-33；`AF-0.2-OWNER-DECISION-RECORD-2026-12-11.md` | 不得把方向记录写成 DQ-33/C+ AIRR 已批准 |
| `updateParams` 只有 `paramsVersion`/`paramsDigest`，**没有** base pin；草图编辑的 `SketchEditRequestV2.baseRevision`/`baseDesignHash`/`baseJournalSeq`（全部必填，`checkSketchEditBasePinsV2` 等值校验）是 sketch-edit 契约，不是 FeatureOp base pin | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`（`FeatureOp.updateParams`；`SketchEditRequestV2`）；`luban-cad/packages/shared/src/rpc/v2-fields.ts`（`checkSketchEditBasePinsV2`） | 编辑并发保护目前只能 UI 复验 + 服务端现有校验；若未来加 feature base pin，只能走 WP-06 统一信封 + 另立 CCB |
| shared `matchSketchOutputRegionRef` 先 `sketchRevision` 后 `regionId`、不检查 `designHash`；`resolveRegionRef` 顺序不同、同样不检查 `designHash` | `luban-cad/packages/shared/src/modeling/sketch-ir.ts`、`identity-lifecycle.ts`；C+ AIRR §0.2/§10 | 修复诊断不得复用 revision-first 顺序；resolver 统一归 WP-04 |

### 1.4 defense-in-depth 缺口（待评审确认）

| 事实 | 位置（仓库相对） | 含义 |
|---|---|---|
| `readFeatureParamsV2` 只识别 `edgeRefV2`/`faceRefsV2`/`neutralFaceRefV2`/`faceRefV2`/`endFaceRefV2`/`mergeScope[].bodyId` 等；**不扫描** `regionRefs`/`sectionRefs`/`profileRegionRefs`/`pathRefV2`/`axisRefV2`/`positionRefsV2` | `luban-cad/apps/web/src/modules/part-studio/internal/rpc-v2-readsurface.ts` | 只改 refs 的已落库 params 可能不被识别为“v2 在场”，从而绕过 `paramsV2.hasV2` 禁写 |
| `V2_PARAM_KEYS` 同样不含上述 refs 键；`hasRpcV2WriteMarkers` 因而不会因 refs 键命中 | `luban-cad/apps/web/src/modules/part-studio/internal/rpc-v2-write-gate.ts` | 与 C+ AIRR §10 矛盾 7 一致：legacy 身份行 + additive refs 的写声明未定义 |
| legacy 身份行 + additive v2 refs 是 manage/C3 创建路径的实际产物 | C+ AIRR §0.2/§3.4 | C+ 不能只设计 v2 身份行；写模式需 CCB/私有确认 |

### 1.5 现有证据能证明/不能证明什么

- **能证明**：v2 feature edit 正路径缺失且 fail-closed；通用编辑仅 8 类；
  loft/sweep 只读；v2 草图 edit 提交被挡；`status` 是 legacy 数字；树无
  fault 原因；fault/pending/rollback/Final 未接 UI；最后成功几何仍可被质量
  属性读取；`updateParams` 无 base pin；refs 未纳入 v2 读面/写标记扫描。
- **不能证明**：fault 持久化、typed 树状态、C+ 修复 UX、换 ref 集的
  `updateParams`、last-healthy 的显示/导出/BOM 策略、edit-to-creation/
  Final/paused、真栈 fault 原因码、冷开/undo 一致性。上述均为本提案的
  **验收对象**，不是既有证据。
- **方向记录不等于批准**：AF-0.2 只记录 Owner 对 FZ-07 推荐解 A 的方向
  选择；C+ AIRR、S2-04 接入、DQ-33 正式记录、任何 ADR/CCB 均未因此完成。

---

## 2. 建议契约（Proposed，未批准）

### 2.1 创建/编辑同构与结构键

**建议**：

1. 创建与编辑使用同一字段渲染器、同一 manifest/definition 参数模型、同一
   校验路径（与 FZ-05/WP-05 协同）；UI 不手写第二套字段/默认/禁用/校验。
2. 编辑模式默认只读**结构键**；建议结构键至少包括：
   - 轮廓来源草图/草图成员（`sketchId`、region 所属草图）；
   - loft 截面草图集合与顺序；sweep 轮廓/路径草图；
   - boolean target/scope/operation，`booleanBodies` 整体；
   - 特征源（mirror/pattern 的源特征）、结构轴/面/边引用；
   - 其它由 manifest/definition 标记为 structural 的字段。
3. 可编辑字段只限参数值/表达式/选项等非结构键；具体白名单以 manifest/
   definition 为唯一来源（不按 `featureType` 在 UI 手写分支长期漂移）。
4. **修复例外**：C+ 修复入口只能显式修改 ref 槽位（RegionRef 数组的替换/
   移除），不得修改上述结构键；同一草图内换 ref 集也必须用户显式确认。
5. “创建/编辑同构”不表示现在就解禁 v2 edit；它只定义未来解禁时的唯一
   表单/校验路径。

### 2.2 编辑事务：一次 `updateParams` = 一个事务边界 = 一个 undo 组

**建议**：

1. 一次用户编辑（含 C+ 修复）恰好产生一次 `FeatureOp.updateParams`；不得
   一次操作拆成多次 updateParams，也不得在一次 updateParams 中夹带其它
   特征的结构变更。
2. 事务边界：一次 `updateParams` = 一个 EditTxn；用户可见 undo 组按
   FZ-06/WP-06 的 operation group/CommandJournal，native `BriefcaseTxns`
   仅是物理通道；**不新增第二套 undo 状态机**。
3. 失败/取消/校验拒绝：零写（不写 params/revision/designHash/journalSeq/
   idMap/OpLog/undo）；不得留下半套 refs/选择持久态。
4. 成功：由服务端/evaluator 推进行级 `paramsVersion`/`paramsDigest` 与
   输出 revision；web 只声明已有载荷的 digest，不自行生成/推进 revision。
5. 禁止 `ok:true + status=1 + 旧几何` 的假成功；失败必须返回结构化
   receipt/诊断（与 WP-06 一致）。
6. 当前 one-undo 保持 off（DQ-03）；本提案不改变默认值。

### 2.3 base pin 与 stale base

**问题事实**：`updateParams` 没有 base pin；并发/陈旧编辑可能在用户阅读
参数后覆盖更新过的设计头。草图编辑已有 `SketchEditRequestV2` 的
`baseRevision`/`baseDesignHash`/`baseJournalSeq` 三字段（全部必填），并由
`checkSketchEditBasePinsV2` 做等值校验（`sketch/base-stale`），可作为
**设计参考**，但不能直接复制为 feature 编辑契约。

**建议（统一信封，不新增第二套 base 形状）**：

1. **有序历史 base 唯一**：feature 编辑/修复若需要写 base，唯一来源是
   WP-06 的 `FeatureOpCommandV1.baseHistory`（`FeatureOpBaseHistoryV1` =
   `{revision, journalSeq, rowsHash}`）。本批**不**新增 `expectedBase`，也
   不在 `FeatureOpCommandV1` 中增加 `baseRevision`/`baseDesignHash`/
   `baseParamsDigest` 等第二套 feature source pins；ADR-MAP-09
   `SourceToken` 的 `baseRevision` 与 sketch v2
   `SketchEditRequestV2.baseRevision` 是不同域，不得复用为 feature base。
2. **第一切片（UI 复验 + 服务端现有校验）**：打开编辑/诊断时捕获目标
   特征的可读 pins（`paramsDigest`、树行 `paramsVersion`、WP-02 读 DTO 的
   `base: {revision, journalSeq, rowsHash}` 读 token，以及若可读的 design
   head/revision），提交前与最新读面比较；任一变化 → web 诊断
   `web-sketch-v2-repair/base-stale`（`base-stale` 只是 web 诊断短名，必须
   带命名空间，不得裸写为 wire 码），禁用提交、零写，要求重新打开/重新
   诊断。服务端现有 `updateParams` 校验仍是最后防线。
3. **未来 feature source pins（若 CCB 批准）**：只能进入 WP-06 统一信封
   的 additive 字段，并由 CCB/ADR 另立决定记录（字段名/作用域/版本/兼容
   矩阵）；不得在本提案或实现中先造第二套命令 DTO/base 字段。在该决定
   完成前，不把任何 feature base pin 写成可消费契约。
4. **错误码分层**：wire 层只用一条记录——WP-06 建议的
   `feature-op/stale-base` 或既有 `sketch/base-stale`（草图编辑），由 CCB
   在统一词表中二选一；`base-stale` / `web-sketch-v2-repair/base-stale`
   仅作 web 诊断，不持久化、不进入 wire。
5. 任何 base pin 方案都必须证明：stale 在执行前拒绝、零写、可诊断、可
   回滚；不得用“自动重试覆盖”掩盖并发冲突。

### 2.4 持久 `faulted` 与稳定原因码

**建议**：

1. **唯一状态语义**：沿用 canonical `HistoryRow` 五态与优先级
   `rollback-clipped > suppressed > faulted > pending > active`；内层状态在
   外层获胜时保留（例如 suppressed 行保留 fault 诊断）。web/树/诊断不得
   另造状态枚举或优先级。
2. **fault 由 evaluator 产生、由服务端持久化**：`faulted` 行带
   `code`（稳定）、`cause`（`reference`/`evaluation`/`writeback`/
   `upstream-blocked`）、`failedRevision`、`diagnostics`、
   `lastHealthyOutputRevision`、`releaseBlocked:true`；不允许 web 根据
   `status` 数字自算原因。
3. **`faulted` 行保留 `params`**：失败不得删除/改写特征 params，不得以
   “删除后重建”作为唯一恢复；保留特征 ID/名称/历史，供 C+ 显式修复。
4. **稳定原因码分层**：
   - 持久/求值原因：复用既有 `sketch/base-stale`（草图编辑）、
     `sketch/region-missing`、`sketch/region-ambiguous`、
     `sketch/region-signature-mismatch`、`sketch/stale-revision`、
     `sketch/output-unavailable`（含 reason）与私有 evaluation/writeback
     稳定族；
   - 状态转移原因：S2-04 `history-state/*` 仅用于状态计划/校验，不冒充
     求值原因；
   - web 读侧诊断：`web-sketch-v2-repair/*` 仅为 web 命名空间，不是 wire
     码、不持久化；若未来进入 shared/服务端词表，必须 CCB/版本。
   - stale base 命名：wire 层只用既有 `sketch/base-stale`（草图编辑）或
     WP-06 建议的 `feature-op/stale-base`（feature 命令）之一，由 CCB
     统一词表二选一；`base-stale` 只能作为带命名空间的 web 诊断短名
     （`web-sketch-v2-repair/base-stale`），不得裸写为 wire 码。
   - 具体词表与映射由 CCB-5 裁决；本表只是建议，不写入 wire 契约。
5. **faulted 的下游消费**：faulted 行不得作为 active 消费者/下游输入；
   `upstream-blocked` 的边缘传播属执行器工作（S2-04 明确 deferred），在
   未实现前对留下 active 消费者的计划按 canonical `history/source-not-active`
   整体拒收、零部分结果。
6. **树/诊断显示**：树行只投影持久状态（faulted 红显等），详细原因在
   打开编辑/修复/诊断入口时读取；不得在树渲染期逐行发 RPC/读几何
   （OD-FR-2）。typed 状态字段走 WP-02 的 additive 读面。
7. **持久化位置**：`fault` 的 BIS element/aspect vs params 投影由
   FZ-08/WP-08 决定；本提案只要求“单一持久事实 + 单一读面”，不得同时把
   fault 状态写入两套事实源。

### 2.5 last-healthy 策略

**定义**：last-healthy 是 faulted 行最后一次成功求值的输出 revision/几何，
只作显示/诊断的“陈旧”标记，不是当前输出。

**建议**：

1. **仅显示**：可在视口/树/检查器以“最后成功（陈旧）”警告显示；不得作为
   current output、不得被下游特征/端口消费、不得参与装配/BOM/导出/测量。
2. **不可用于修复诊断**：C+ 诊断只读当前 design head + 当前 output，不得用
   last-healthy 顶替“当前 Region/当前输出”。
3. **不得自动回退**：求值失败不得静默使用 last-healthy 作为成功结果；失败
   receipt 必须诚实。
4. **测量/导出/BOM 最终策略待 Owner/ARB**：现状证据显示最后成功几何仍可被
   `getMassProperties` 读取，这是已知缺口；本提案建议默认阻断（不导出/
   不进 BOM/不参与测量），但最终以 Owner/ARB 决定为准，不能把建议当已决。
5. 任何显示 last-healthy 的 UI 必须与 current/faulted 状态同屏可区分，不得
   造成“假成功”观感。

### 2.6 C+ 显式修复先行

**建议**（引用 `AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md` 的设计，
但该 AIRR 仍 Draft/Pending，未批准）：

1. **入口**：仅对 active、非 suppressed、非 rollback-clipped 的 v2 profile
   消费者（extrude/revolve/boolean `regionRefs`、loft `sectionRefs`、sweep
   `profileRegionRefs`）且 faulted 的行提供“修复引用…”入口；默认 off。
2. **诊断**：ID-first `(scope, sketchId, regionId)` 唯一命中 + 必需
   `signature` matcher；`region-missing`/`signature-mismatch`/`ambiguous`/
   `scope/sketch-mismatch`/`output-unavailable`/`stored-ref-invalid` 分类；
   禁止 area/index/centroid/nearest/ordinal 候选搜索与 lineage 自动跟随。
3. **显式处理**：缺失/歧义 ref 必须由用户选择替代或显式移除；新增 Region
   不被自动吸收；ref 集变化只来自用户显式动作；ID-only refs（axis/path/
   endVertex/position）保留不修，目标消失 fail-closed。
4. **提交**：每特征恰一次 `updateParams`；只替换目标 ref 数组，其余 params/
   结构键逐字保留；一次 undo；失败/取消零写；提交前基线复验
   （web 诊断 `web-sketch-v2-repair/base-stale`；wire 拒绝码见 WP-06
   `feature-op/stale-base` 或既有 `sketch/base-stale`）。
5. **C+ 不等于本提案批准**：C+ 实现仍需 AIRR Owner 批准、AF-2 开工授权、
   真栈 e2e、CCB（若 wire/错误词表变化）与回滚演练。

### 2.7 自动 re-pin B0/B1 后置

**建议**：

1. 默认保持 fail-closed；不实现自动 re-pin。
2. B0（`designHash` 内容相等、几何不变）与 B1（身份存活但内容变化）仅在
   CCB 批准、独立版本/flag、全部身份条件满足时允许；缺失/歧义/lineage
   不唯一一律 fail-closed。
3. 若自动策略落地：优先求值期策略（可复现、版本化，不能只靠环境变量），
   持久化重写必须走标准 `updateParams`/EditTxn，不得读路径隐式写 params。
4. 任何把 `designHash`/`sketchRevision` 从“等值 pin”改为“身份命中后按新头
   重算”的方案都是语义变更，必须 CCB + 版本列车（按 1.91 提案；1.90 是否
   可扩 scope 由 DQ-01/CCB 的同一决定记录，不由本提案预设）。

### 2.8 edit-to-creation / Final / paused

**建议**：

1. 三者统一归入 FZ-02 历史编辑/状态语义，与 rollback cursor、5 态优先级、
   typed 树行一起设计；不得在 `FeatureDialog`/web store 另造第二套 cursor/
   paused 状态机。
2. S2-04 已明确 rollback cursor 持久化、Final 预览、paused regeneration、
   edit-to-creation 为 **deferred**；本提案不把它们纳入 C+ 首切片。
3. edit-to-creation 只是“把特征 params 回到创建值”的编辑语义，仍必须
   一次 updateParams/一组 undo、失败零写；不得绕过结构键只读/审计。
4. Final/paused 属历史游标/执行语义，必须由同一 ordered evaluator 与树读面
   承载；不是本提案的编辑事务例外。

### 2.9 不改变现有 fail-closed

1. 现有 v2 feature edit 正路径保持 fail-closed；`v2OutputBlocksSketchSubmit`
   与 `paramsV2.hasV2` 的禁写行为不变。
2. 本提案不新增 product default、不启用任何 C+/fault/repair UI、不改变
   v1 产品默认写路径。
3. 任何解禁必须先完成：对应 AIRR 批准、ADR（若 wire/schema）、CCB 版本、
   AF-2 开工授权、真栈证据、回滚方案；不得以“架构方向已批准”代替。

### 2.10 唯一权威与禁止清单

**唯一权威**：

| 关注点 | 唯一权威 |
|---|---|
| 编辑写路径 | `LubanFeatureRpcInterface` FeatureOp（`updateParams`） |
| 执行/重建/fault 判定 | 单一 ordered-history evaluator（FZ-01/WP-01） |
| 树/历史事实 | canonical `HistoryRow`（FZ-02/WP-02） |
| 状态 | canonical 5 态（S2-04 计划/校验，接入后持久化） |
| undo | operation group/CommandJournal（FZ-06/WP-06；native tx 仅物理通道） |
| Region 身份/修复 | ID-first resolver + C+（FZ-04/WP-04） |
| 选择 | 既有 `store.canvas.selection` 唯一权威 |

**禁止**：

- 第二套编辑/预览/undo/fault 状态/选择/端口权威；
- 用 `status` 数字反推具体原因，或用 web 诊断冒充私有求值码；
- 读路径隐式写 params（含 re-pin/repair）；
- 失败时返回“成功 + 旧几何”或静默 no-op；
- 自动丢弃缺失 ref、自动吸收新增 Region、按几何巧合匹配；
- 把 last-healthy 当 current output 或修复诊断输入；
- 在本提案中引入新 RPC/schema/默认 flag。

---

## 3. 跨契约影响

| 契约 | 影响 |
|---|---|
| **FZ-01 / WP-01** | 编辑计划、dirty/重建闭包、fault 判定由同一 evaluator 产出；preview/commit 共享 plan/digest；web 不自算 fault。fault receipt 与 planDigest 对齐 WP-06。 |
| **FZ-02 / WP-02** | 编辑结果必须投影为 canonical rows/5 态；faulted/pending/rollback-clipped 由 typed 读面暴露；树不另存状态；`status` 数字只作 legacy 兼容。 |
| **FZ-04 / WP-04** | C+ 修复与 canonical RegionRef resolver 完全同源；`designHash`/`sketchRevision` 语义、last-healthy 策略必须统一；不得两套 matcher。 |
| **FZ-06 / WP-06** | 一次编辑=一次 updateParams=一组 undo；`FeatureOpCommandV1`/`expectedPlanDigest`/receipt/base pin 必须 additive 且单一信封；失败零写/禁止假成功；one-undo 当前 off（DQ-03）。 |
| **FZ-03 / WP-03（次要）** | faulted 行的端口/输出不得消费；last-healthy revision 只读显示；多输出 fault 必须原子，不得半输出。 |
| **FZ-05 / WP-05（次要）** | 编辑表单/结构键/修复入口来自同一 manifest/descriptor；不得手写第二套字段。 |
| **S2-04** | canonical 5 态/fault/pending/suppression 是唯一状态 schema；需批准“internal 计划 → 读面/持久化/UI”的接入方案；S2-04 当前无 RPC/持久化/UI，内部证据不等于产品接入；`upstream-blocked`/dirty closure/last-healthy 展示仍 deferred。 |
| **DQ-33** | 仍未决；AF-0.2 只记录 FZ-04/FZ-07 方向；C+ 先行、B0/B1 后置；DQ-33 的正式决定需独立记录（含 CCB 契约/版本/错误码）。 |
| **DQ-03 / DQ-16** | one-undo 默认时点（DQ-03）与 S2-05/06 AIRR（DQ-16）仍是编辑/undo 契约的前置；未批前不得宣称产品 undo 组。 |
| **迁移/版本** | 若 DQ-01 按推荐签收则 1.90 只减不增；本提案新增字段/读面一律按 1.91 提案（不依赖 DQ-01）；旧行/旧客户端继续读 numeric `status`；fault/fault cause/typed 状态为 additive；不批量改写旧文档；冷开必须复现 faulted；修复 undo 恢复旧 refs 与 faulted；last-healthy 不做 backfill。 |
| **FZ-08 / WP-08（次要）** | fault/params/refs 的持久化形状与 checkpoint/version 绑定由 WP-08 决定；本提案不选定第二持久事实源。 |

---

## 4. 版本、迁移与兼容

1. **版本列车**：若 DQ-01 按推荐签收，则 1.90.0 内容冻结后只减不增；当前
   1.90.0 仍是工作树、CCB 未签字、未发布、未启用。本提案不依赖 DQ-01
   签收；任何新 additive 字段/读面（typed fault 读面、fault cause 词表、
   若 CCB 批准的 feature base pin）一律按 1.91 提案，不向 1.90 增加。
2. **旧/新客户端**（握手按 `isVersionCompatible(backend, frontend)`：
   同 major 且 backend minor ≥ frontend minor）：

   | backend | web | 握手 | 行为 |
   |---|---|---|---|
   | 1.91 | 1.90 | 通过 | 旧 `FeatureTreeEntry.status` 数字读面逐字兼容；1.90 web 不调用 typed fault/base 新读面；1.91 新字段/新读面为 optional，旧 web 不识别也不得依赖 |
   | 1.91 | 1.91 | 通过 | typed fault 读面（WP-02）与 base 读 token 三态：default-off（显式不可用，建议 `history/read-disabled`，不返回空树/假 typed rows）→ shadow → 启用；仅启用态提供 typed fault/base 读面保证 |
   | 1.90 | 1.91 | **失败** | 1.90 backend 不能服务 1.91 web；客户端必须显式提示升级 backend/降级 web，不得假设“新方法不存在→静默回退”，也不得把 numeric `status` 猜成 typed fault 原因 |
   | 1.90 | 1.90 | 通过 | 旧行为逐字不变；无本提案能力 |
   | 1.91 backend 能力关闭 | 1.91 web | 通过 | 显式 capability/flag 不可用；legacy `getFeatureTree`/numeric `status` 路径保持；不伪造成功 |

   - 旧客户端继续读 `FeatureTreeEntry.status` 数字；不识别 typed fault 时
     只显示红/斜体等既有投影；
   - 1.91 backend + 1.90 web 的兼容性来自握手规则，不来自“新方法缺失可
     回退”；因为旧 web 不会调用新读面；
   - 1.90 backend + 1.91 web 不是可回退场景，而是握手失败；
   - 旧 backend + 新客户端不得把 numeric `status` 猜成具体 fault 原因。
3. **迁移**：C+/fault 显示不要求 schema 迁移；旧文档不批量改写；旧 refs
   保持 exact pin；修复写入新全 pin；last-healthy 不写回/不 backfill。
4. **冷开/undo**：faulted 状态与 params 必须冷开可复现；修复 undo 恢复旧
   （陈）refs 并使特征回到 faulted；redo 重新应用新 pins；草图 undo 可能让
   修复后的 pins 再次陈旧，不得自动自愈。
5. **配对**：任何 shared/RPC 字段变更必须 shared → backend → web 同批、
   freeze/bundle/`INTERFACE-FREEZE-MATRIX.md` 同步、旧/新矩阵随提案提交；
   本提案本身不发布、不 bump。

### 冻结导出集（AUD2-10）

本提案**不新增 shared 导出**：不新增类型、常量、parser/validator、RPC 方法
或错误码。typed fault 读面、fault cause 词表与 base 读面均依赖 WP-02/WP-06
的冻结集；若 CCB 未来决定把本提案的某项写入 shared，必须进入 WP-02/WP-06
的同一批冻结，并在 `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、
`docs/architecture/modeling-contract-freeze.json`、
`docs/architecture/rpc-validator-freeze.json` 与
`docs/contracts/contract-bundle.json` 登记；本文件不修改这些文件，也不
预设条目。

| 依赖项 | 唯一来源（模块/类型/const） | 版本载体 | freeze/bundle 登记位置 | 本 WP 新增？ |
|---|---|---|---|---|
| typed fault 读面 | canonical `HistoryRow`/`HistoryRowFaultState`/`HistoryFaultCause`（`luban-cad/packages/shared/src/modeling/history-contract.ts`，已由 `modeling/index.ts` 公开导出）；读 DTO 为 WP-02 `HistoryTreeReadResultV1`/`HistoryTreeRowV1` | WP-02 `history-tree-read/1`（wire 读结果） | 现有 modeling freeze/bundle（`history-contract.ts`）；WP-02 §6.1 的新增 `history-tree-read.ts` 条目（由 WP-02 提案批次登记） | 否（只读消费） |
| fault cause 词表 | `HistoryFaultCause` = `reference`/`evaluation`/`writeback`/`upstream-blocked`（`history-contract.ts`） | `HISTORY_CONTRACT_VERSION`（`map-history-contract/1`，内部） | 现有 modeling freeze/bundle；若新增 cause，必须 bump `history-contract` 并另立 CCB | 否 |
| 有序历史 base 写面 | WP-06 `FeatureOpCommandV1.baseHistory: FeatureOpBaseHistoryV1` | `feature-op-command/1` + `map-history-preview-base/1`（均为提案） | WP-06 §3.3 冻结集 | 否（本提案不新增 base 字段） |
| base 读 token | WP-02 `HistoryTreeReadResultV1.base: HistoryTreeReadBaseV1` = `{revision, journalSeq, rowsHash}` | WP-02 `history-tree-read/1` | WP-02 §6.1 | 否 |
| web 读侧诊断 | `web-sketch-v2-repair/*`（含 `web-sketch-v2-repair/base-stale`） | 无（web 命名空间；不持久化、不进 wire） | 不进入 shared freeze/bundle | 否（仅 web 字符串提案） |

边界：

- 本提案不导出 S2-04 internal 状态模块（`history-state.ts` 等），也不把
  `fault`/`pending`/`suppression` 另立 flat DTO；typed 状态只经 canonical
  `HistoryRow` + WP-02 读面。
- 错误码：wire 层只使用既有 `sketch/base-stale` 或 WP-06 建议的
  `feature-op/stale-base` 之一（CCB 统一词表）；`base-stale` 只是带命名
  空间的 web 诊断短名，不进入 freeze/bundle。
- 旧 numeric `status` 读面（`FeatureTreeEntry`）逐字不变，不属于本提案
  新增冻结项；本提案不新增
  `luban-cad/packages/shared/src/rpc/v2-fields.ts` validator，因此
  `rpc-validator-freeze.json` 无新增条目。

---

## 5. 待 ARB/CCB 决定的问题

1. **结构键清单**：创建/编辑同构下，哪些键是结构键（草图成员、loft 截面
   集合/顺序、sweep 轮廓/路径、boolean target/scope、源特征/轴/面/边引用）？
   是否以 manifest/definition 为唯一来源？
2. **编辑入口边界**：通用编辑与 C+ 修复是同一对话框的两种模式，还是两个
   入口？如何保证不新增第二选择/预览/undo 权威？
3. **base pin**：第一切片是否只做 UI 复验 + 服务端现有校验？若未来增加，
   唯一入口是 WP-06 `FeatureOpCommandV1` 的统一信封（有序历史
   `baseHistory`；feature source pins 另立 CCB）；不得新增第二套 base
   字段/形状；版本/兼容矩阵如何？
4. **stale base 的稳定码**：wire 层在 `feature-op/stale-base`（WP-06）与
   既有 `sketch/base-stale` 之间择一记录；`base-stale` 只作带命名空间的
   web 诊断短名（`web-sketch-v2-repair/base-stale`）；旧客户端/旧 backend
   如何表现（见 §4 第 2 条握手矩阵）？
5. **fault 持久化归属**：faulted 由 evaluator 产出后写到哪里（BIS aspect/
   element、params 投影、journal）？谁是唯一读面？是否需要 WP-08 ADR？
6. **fault 原因词表**：公共稳定码的最小集合是什么？`web-sketch-v2-repair/*`
   是否只保留 web 命名空间？私有 evaluation/writeback 原因如何映射而不
   伪造？
7. **faulted 行的编辑**：faulted 行是否允许通用参数编辑，还是只允许 C+
   修复？编辑 faulted 行时结构键/ref 集的只读边界如何？
8. **last-healthy**：允许哪些操作（仅显示？带警告？）；测量/导出/BOM 是否
   阻断；`getMassProperties` 仍返回最后成功几何是修复目标还是产品策略？
9. **upstream-blocked**：首切片是否实现 fault 的消费者传播？未实现时树/诊断
   如何显示被阻塞的下游？是否整体 fail-closed？
10. **pending/paused/edit-to-creation/Final**：确认全部归 FZ-02/S2-03/S2-04，
    不在本提案/C+ 首切片；其顺序与依赖是什么？
11. **C+ 写模式**：legacy 身份行 + additive v2 refs（manage/C3 产物）允许
    哪种写模式（OD-FR-5）？`updateParams` 是否允许换 ref 集？ref 数组是否
    结构键？
12. **C+ undo/草图 undo 交互**：修复 undo 恢复旧 refs/faulted 是否为一个
    undo 组？与草图 undo（C06）如何互不串？
13. **状态读面**：typed fault 读面走 WP-02 的新只读 RPC 还是
    `getFeatureTree` additive？旧 numeric `status` 的兼容窗口多长？
14. **证据门**：C+/fault UI 的首个真栈 e2e 范围；Onshape live
    `SK-E07/E08` 仍 `not-collected` 时是否允许 `blocked-evidence`？

---

## 6. AF-1 文档级验收（不是实现）

- **C+ AIRR Owner 批准**：`AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md`
  由 Owner 在独立决定记录中批准/条件批准/拒绝；AF-0.2 的方向记录不能代替。
- **S2-04 状态 schema 接入方案批准**：明确 internal 计划/校验如何成为
  读面/持久化/UI 的唯一状态来源；`AIRR-P1A-SUPPRESSION-FAULT-2026-12-08`
  的 Owner 批准与 D-R5/D-R6 依赖状态单独记录。
- **base pin/fault/last-healthy 契约**：结构键清单、编辑事务、base pin
  方案（有序历史 base 只用 WP-06 `baseHistory`，读 token 用 WP-02
  `base: {revision, journalSeq, rowsHash}`；本批不新增第二套 feature base
  形状）、fault 持久化/原因词表、last-healthy 显示/消费/测量/导出/BOM
  策略写入 canonical 契约文档与冻结矩阵（若涉及 wire）。
- **edit-to-creation/Final/paused 统一**：在 FZ-02/S2-03/S2-04 文档中记录
  统一语义与顺序，明确不在本提案首切片实现；无第二 cursor/状态机。
- **DQ-33 正式决定记录**：包含 C+ 先行、B0/B1 后置、CCB 版本/错误码部分；
  不得只引用 AF-0.2 方向记录。
- **版本/兼容矩阵**：1.91 additive 清单、旧/新客户端行为、迁移/冷开/undo
  口径、回滚方案。
- **证据计划（不是证据）**：真栈 e2e、零写、undo/redo、冷开、失败负例、
  last-healthy 断言；Onshape live 未采集项显式 `blocked-evidence`。
- **仍无实现**：AF-1 验收通过后，AF-2 另立开工授权；不得以本提案代替
  AIRR/ADR 或直接写功能代码。

---

## 7. 不宣称

- 本文件不是接口冻结、不是 RPC/schema 实现、不是 AIRR/ADR 批准、不是
  实现授权或证据。
- 不宣称 FZ-07 已实现/已冻结/已产品化；不宣称 v2 feature edit、fault 持久化、
  C+ 修复、last-healthy UI 可用；现有 fail-closed 保持不变。
- 不宣称 C+ AIRR、S2-04、DQ-33、DQ-03、DQ-16 或任何 ADR/CCB 已批准；
  AF-0.2 仅记录 Owner 对 FZ-04/FZ-07 的架构方向选择，不是正式 AIRR/ADR/
  CCB 签收。
- 不宣称任何测试计数、真栈证据或 Onshape 1:1；`SK-E07/E08` 仍
  `not-collected`，W0 `accepted=0`。
- 不宣称 last-healthy 的测量/导出/BOM 策略已决定；本提案只给方向建议。
- 不宣称 one-undo 已启用（当前保持 off）；不宣称 S2/S5/S7、C2/C3/C4/C5
  完成；v1 仍是产品默认写路径。
- 不宣称 Gate/Stage/能力账本/release 变化：**G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、
  accepted=0；能力账本 full=0。**
- 不宣称私有 backend/native 状态可由本文件独立验证；公共仓只引用公开/
  脱敏事实。

---

## 8. 依据与锚点（仓库相对）

- 架构冻结包：`docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md` FZ-07。
- AF-1 准备：`docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md` WP-07。
- 方向记录（仅方向）：`docs/architecture/AF-0.2-OWNER-DECISION-RECORD-2026-12-11.md`。
- C+ AIRR（Draft/Pending）：`docs/architecture/AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md`。
- RegionRef 决策（Draft/Proposed）：`docs/architecture/R-SKETCH-26-REGIONREF-REPIN-DECISION-2026-12-10.md`。
- S2-04 证据：`docs/architecture/S2-04-HISTORY-STATE-SCHEMA-EVIDENCE-2026-12-10.md`；
  AIRR：`docs/architecture/AIRR-P1A-SUPPRESSION-FAULT-2026-12-08.md`（Draft/Pending）。
- F-15 横切 AIRR（Draft/Pending）：`docs/architecture/AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08.md`。
- 决策队列：`docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-03、DQ-16、DQ-33）。
- 历史契约：`luban-cad/packages/shared/src/modeling/history-contract.ts`
  （5 态、`HistoryRowFaultState`、`lastHealthyOutputRevision`、`releaseBlocked`）。
- 状态计划：`luban-cad/packages/shared/src/modeling/history-state.ts`（internal，未导出）。
- RPC：`luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
  （`FeatureTreeEntry`、`FeatureOp.updateParams`、`SketchEditRequestV2` 的
  `baseRevision`/`baseDesignHash`/`baseJournalSeq`）；校验：
  `luban-cad/packages/shared/src/rpc/v2-fields.ts`
  （`checkSketchEditBasePinsV2`）。
- Web：`luban-cad/apps/web/src/modules/part-studio/dialogs/FeatureDialog.tsx`、
  `tree/FeatureTree.tsx`、`tree/TreeRow.tsx`、`hooks/useFeatureTree.ts`、
  `internal/rpc-v2-readsurface.ts`、`internal/rpc-v2-write-gate.ts`。
- 相关提案：`docs/architecture/AF-1-WP01-EXECUTION-BOUNDARY-PROPOSAL-2026-12-11.md`、
  `AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`、
  `AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`、
  `AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`。
- 开发规则：`docs/DEVELOPMENT-RULES.md`；根 `CLAUDE.md`；`luban-cad/CLAUDE.md`。

---

## 9. 审计响应（2026-12-11）

本节只记录本提案对
`docs/architecture/AF-1-CONSISTENCY-AUDIT-WP04-08-2026-12-11.md`（第二轮
跨文档一致性审计）AUD2-03/06/10/12 的**文档级处理状态**；不是审计结论、
不是 CCB/ARB 签收、不是冻结、不是实现授权。其它 WP 的对应项不在本文件
范围。

| 审计项 | 严重度 | 本提案内处理 | 仍待 |
|---|---|---|---|
| **AUD2-03** 旧/新客户端矩阵与 `isVersionCompatible` 不一致；“1.90 只减不增”无条件 | important | §4 第 2 条（握手矩阵）重写为 1.91 backend + 1.90 web（兼容、旧读面逐字）/ 1.91 + 1.91（typed fault/base 读面三态）/ 1.90 backend + 1.91 web（握手失败、显式升级）/ 1.90+1.90（旧行为）/ 1.91 能力关闭（显式不可用）；§4 第 1 条与 §3 的“1.90 只减不增”改为 DQ-01 条件句，并明确本提案不依赖 DQ-01、新增一律按 1.91 提案 | DQ-01/CCB 签收；1.91 版本列车；WP-04/WP-05 的对应措辞由其自身修订 |
| **AUD2-06** feature base pin 三套命名；读面缺 base token；错误码分叉 | important | §2.3 删除 `expectedBase`/`baseRevision`/`baseDesignHash`/`baseParamsDigest` 作为 `FeatureOpCommandV1` 候选形状；有序历史 base 唯一为 WP-06 `baseHistory`；第一切片只用 UI 侧捕获 pins + 提交前复验 + 服务端现有校验；未来 feature source pins 只能进 WP-06 统一信封并另立 CCB；base 读 token 引用 WP-02 `base: {revision, journalSeq, rowsHash}`；错误码统一为 wire 单一记录 `feature-op/stale-base` 或既有 `sketch/base-stale`，`base-stale` 仅作带命名空间的 web 诊断短名（§2.3/§2.4/§2.6/§5 Q3/Q4） | CCB/ARB 记录单一 base 命名与 wire 错误码；WP-04 侧候选字段与 WP-02 读面冻结由其自身完成 |
| **AUD2-10** 缺精确冻结导出集 | important | 新增 §4“冻结导出集（AUD2-10）”小节：明确本提案不新增 shared 导出，逐项列出 typed fault 读面、fault cause 词表、有序历史 base 写面、base 读 token 与 web 读侧诊断的唯一来源/版本载体/冻结登记位置；依赖 WP-02 §6.1 与 WP-06 §3.3 的冻结集，不在本 WP 另立条目 | CCB 登记 WP-02/WP-06 冻结集；若未来新增 shared 符号，另立 CCB |
| **AUD2-12** 引用不存在的 `SketchEditV2BasePins` | minor | §1.3 与 §8 改为精确的 `SketchEditRequestV2` 三字段（`baseRevision`/`baseDesignHash`/`baseJournalSeq`）与校验函数 `checkSketchEditBasePinsV2` | 无（编辑性）；CCB 复核 |

保持不变的既有语义（本次修订未改）：canonical `HistoryRow` 五态与优先级
`rollback-clipped > suppressed > faulted > pending > active`；`faulted`
持久、保留 `params` 与 `lastHealthyOutputRevision`、`releaseBlocked:true`；
last-healthy 仅显示、不作 current/下游/诊断输入；C+ AIRR 仍 Draft/Pending、
DQ-33 未决；现有 v2 feature edit fail-closed（`v2OutputBlocksSketchSubmit`/
`paramsV2.hasV2`）不变。

本提案状态仍为 **Proposed / Pending**；Gate 不变：**G0 NO-GO、G1 formal
0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、
accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**
