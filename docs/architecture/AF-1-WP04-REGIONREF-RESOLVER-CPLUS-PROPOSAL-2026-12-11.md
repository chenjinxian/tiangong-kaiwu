# AF-1 WP-04 — RegionRef Resolver 与 C+ 修复契约提案

> **状态：Proposed / Pending。本文件不是接口冻结、不是 ADR/AIRR 批准、不是
> 实现授权、不是证据、不是 Gate/Stage/release 变化。**
>
> 本文件是
> `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md` WP-04 的具体
> 提案；所有名字、字段、顺序、错误码均为**建议**，最终由 ARB/CCB 决定。
>
> 日期：2026-12-11；已按
> `docs/architecture/AF-1-CONSISTENCY-AUDIT-WP04-08-2026-12-11.md`
> 的 AUD2-03/04/05/06/10/13 做**文档级修订**；状态仍为 Proposed/Pending，
> 修订不等于批准、冻结或审计项关闭。
> 依据：
> - `docs/architecture/AF-1-CONSISTENCY-AUDIT-WP04-08-2026-12-11.md`（第二轮审计）
> - `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`（FZ-04/FZ-07）
> - `docs/architecture/AF-0.2-OWNER-DECISION-RECORD-2026-12-11.md`
> - `docs/architecture/R-SKETCH-26-REGIONREF-REPIN-DECISION-2026-12-10.md`
> - `docs/architecture/AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md`
> - `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-33、DQ-06、DQ-13）
> - `docs/architecture/ADR-MAP-03-persistent-identity-and-reference-service-DRAFT.md`
> - `docs/architecture/ADR-MAP-06-query-selection-algebra-DRAFT.md`
> - `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`
> - `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`
> - `docs/architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md`
> - `luban-cad/packages/shared/src/modeling/identity.ts`
> - `luban-cad/packages/shared/src/modeling/identity-v2.ts`
> - `luban-cad/packages/shared/src/modeling/identity-lifecycle.ts`
> - `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
> - `luban-cad/packages/shared/src/modeling/index.ts`
> - `luban-cad/packages/shared/src/rpc/v2-fields.ts`
> - `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
> - `docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`
> - `docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`
> - `docs/architecture/AF-1-WP07-FEATURE-EDIT-FAULT-LIFECYCLE-PROPOSAL-2026-12-11.md`
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**

---

## 0. 目标与结论摘要

### 0.1 目标

把 FZ-04（拓扑身份 / RegionRef / 修复）与 FZ-07（特征编辑 / fault / 修复
生命周期）中的 RegionRef 解析与修复语义写成可评审契约，回答：

1. 谁是 Region 身份，谁是 matcher，谁是设计头 pin；
2. 是否形成单一 canonical resolver 顺序，如何消除现有 matcher 分歧；
3. `designHash`/`sketchRevision` 在解析、诊断、修复中的角色；
4. C+ 显式修复如何在不新增第二套身份/写路径/undo 的前提下落地；
5. ref 集改变、失败/取消零写、一次 `updateParams` 一次 undo 的边界；
6. B0/B1 自动 re-pin 的后置条件（仅文档，不实现）；
7. base pin/乐观并发与稳定错误码的提案；
8. split/merge/redo/relation-owned lineage 的 fail-closed 口径。

### 0.2 建议结论（未批准）

1. **身份唯一**：Region 身份是 `(scope, sketchId, regionId)` 的 ID-first 唯一
   命中；`signature` 只在 ID 命中后做 matcher；禁止 area/index/centroid/
   nearest/ordinal/bbox 候选搜索与静默 retarget。
2. **单一 canonical resolver 顺序（本批唯一推荐）**：建议把现有
   `matchSketchOutputRegionRef`（revision-first、无 lifecycle）与
   `resolveRegionRef`（ID-first、无 designHash）收敛为一个 canonical 顺序：
   `parse/paramsVersion → scope → sketchId → feature-level output 门 →
   regionId 唯一命中 → signature → sketchRevision → designHash`。**本批不包含
   lifecycle/lineage**：当前 `identity-lifecycle.ts` 未从 `modeling/index.ts`
   导出，也没有 web 读面/RPC；C+ 第一切片对 lifecycle 语义 fail-closed
   （优先按当前 output 的 ID 命中分类；需要 lifecycle 答案时返回稳定 fallback
   `web-sketch-v2-repair/ref-lifecycle-unavailable`，不得猜 deleted/retired/
   lineage），后续切片在定义 web 读面后再加入。C+ AIRR 必须按本顺序同步
   （见 §2.12）。本顺序是**推荐**，不是已批准契约；在 ARB/CCB 签收前不得
   据此改 shared 行为/错误码。
3. **`designHash`/`sketchRevision` 是设计头 pin，不是身份**：Phase 1 建议二者
   都对 feature 消费做等值 pin；`designHash` 当前在 RegionRef 解析路径中无
   shared 执行点（`resolveRegionRef` 与 `matchSketchOutputRegionRef` 都不
   检查），必须形成单一执行点；C+ 只写当前头的精确 pins。
4. **C+ 显式修复先行**：稳定 stale 原因、ID+signature 预检、每特征一次
   `updateParams`、缺失/歧义必须用户显式处理；ref 集改变必须显式；一次修复
   一个 undo 组；失败/取消零写；结构键只读。
5. **B0/B1 自动 re-pin 后置**：仅在 CCB 批准、独立版本/flag、全部身份条件
   满足时允许；先 B0（内容相等、几何不变），再 B1（身份存活、内容变化）；
   缺失/歧义/lineage 不唯一一律 fail-closed。
6. **last-healthy 仅显示**：不作为 current output、不参与下游消费、不用于
   诊断/重选；测量/导出/BOM 策略由 Owner 另定。
7. **base pin 单一信封**：C+ 第一切片只用“诊断时捕获 pins + 提交前复验 +
   服务端现有校验”，**不新增** feature 编辑/修复的 `baseRevision`/
   `expectedBase`/`baseSketchRevision`/`baseDesignHash`/`baseJournalSeq`
   第二形状；有序历史 base 唯一为 WP-06 `FeatureOpCommandV1.baseHistory`；
   读 token 引用 WP-02 `base: {revision, journalSeq, rowsHash}`。若未来确需
   feature source pins，只能进入 WP-06 的统一信封并另立 CCB 决定。不得形成
   第二套并发/undo 状态机。
8. **C+ 自身不改变 wire shape**（复用现有 `updateParams` 与全 pin
   `RegionRefV2`）；若统一 resolver 顺序/错误词表/新增 shared 读面进入 shared
   契约，属于语义变更。**若 DQ-01 按推荐签收，则 1.90.0 内容冻结后只减不增；
   本提案不依赖该签收**，所有新增字段/方法一律按 1.91 提案。

### 0.3 状态口径：方向批准不等于正式签收

`AF-0.2-OWNER-DECISION-RECORD-2026-12-11.md` 只记录 Owner 对 FZ-04/FZ-07
**架构方向**选择“按推荐解 A 批准”（FZ-04 对应 DQ-33 选项 E）。该记录**不是**
DQ-33 正式决策记录、不是 C+ AIRR 批准、不是 CCB/ARB 签收、不是实现授权。

| 事项 | 当前状态 | 依据 |
|---|---|---|
| FZ-04 架构方向（Option E） | Owner 方向已记录（2026-12-11） | `AF-0.2-OWNER-DECISION-RECORD-2026-12-11.md` |
| DQ-33 正式决策 | **未决** | `OWNER-DECISION-QUEUE-2026-12-10.md` DQ-33 |
| C+ AIRR（显式修复） | **Draft / Pending Owner** | `AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md` |
| canonical resolver 顺序/字段角色 | **未统一/未批准** | 本提案（待 ARB/CCB） |
| C+ 首切片 lifecycle/lineage | **不含；fail-closed**（本提案建议） | 本提案 §2.2/§2.12（待 ARB/CCB） |
| 本批冻结导出集 | **不在 shared 冻结集；C+ 仅 web 读侧提案** | 本提案 §2.13 |
| CCB 契约/版本/错误词表 | **未签** | 本提案待审 |
| C+ UI/实现 | **未授权/未实现** | — |
| B0/B1 自动 re-pin | **未批准/未实现** | — |

> 本文件后续所有“建议”“推荐”“应”均不构成上述任一项的批准。任何签字必须
> 落在独立决定记录/ARB 签字页/CCB 记录，不得在本文件上补签冒充。

---

## 1. 现状（只读事实）

### 1.1 身份与 pin 的现状

| 事实 | 位置 | 含义 |
|---|---|---|
| `RegionRefV2` 字段：`kind:"region"`、`refVersion`、fully-pinned `scope`、`sketchId`、`regionId`、可选 `signature`/`sketchRevision`/`designHash`、`paramsVersion`（1 或 2） | `identity-v2.ts` | `regionId` 是身份；`signature` 只是 matcher；`sketchRevision`/`designHash` 是 pin，不参与候选搜索 |
| Feature 写入要求 `paramsVersion:2` + `signature` + `sketchRevision` + `designHash` 全部存在 | `rpc/v2-fields.ts` `parsePinnedFeatureRegionRefV2` | 写入是全 pin；读侧类型仍允许可选（兼容其它读者） |
| `parseFeatureRegionRefsV2` 要求非空、≤256、`regionId` 唯一、同一 selection 内同一 sketchId/scope/revision/designHash | 同上；`FEATURE_REGION_REFS_MAX_V2=256` | extrude/revolve/boolean `regionRefs` 与 sweep `profileRegionRefs` 共用；loft `sectionRefs` 允许跨草图但每项全 pin |
| `SketchOutput` 携带 `scope/sketchId/sketchRevision/designHash/regions/validity`；`SketchOutputRegion.area` 注释明确“diagnostic only, never identity or ordering” | `sketch-ir.ts` | output 是派生 cache；area 不能做身份/排序 |
| `IdentityLifecycleRecord` 字段含 `stableId/kind/state/revision/tombstoneReason?/sketchId?/entityId?/bodyId?/signature?/sketchRevision?/paramsVersion?` | `identity-lifecycle.ts` | **没有 `designHash` 字段**；这是 `designHash` 在 RegionRef 解析路径中无 shared 执行点的结构性原因 |
| `identity-lifecycle.ts` **未从** `modeling/index.ts` 导出（该 index 只导出 `identity.js`/`identity-v2.js` 等）；RPC 无 lifecycle 读方法，web 无 lifecycle 读路径 | `modeling/index.ts`、`rpc/LubanFeatureRpcInterface.ts`、web `src/modules/part-studio/**` | C+ 第一切片没有可读的 lifecycle 数据；不得把“无记录”当 deleted，也不得把 lifecycle 步骤写进首切片诊断顺序 |
| `resolveRegionRef` 精确顺序：parse → documentToken → `regionId` 记录存在 → kind=region → `sketchId` 相等 → `signature`（若有）→ `sketchRevision`（若有）→ `paramsVersion` → state/lineage；各失败用内部 `NAME_*` 码并在 `details.reason` 给出 `signature-mismatch`/`sketch-revision-mismatch`/`params-version-mismatch` | `identity-lifecycle.ts` | ID-first；但**不检查 `designHash`**；也不读取当前 output 的 `regions`/`outputEligible`；这些 reason 是 lifecycle 内部原因，不是首切片（无 lifecycle 读面）可用的原因 |
| `matchSketchOutputRegionRef` 精确顺序：parse → `paramsVersion=2` → scope → `sketchId` → `sketchRevision`（若有）→ `regionId` 唯一命中 → `signature`（若有） | `sketch-ir.ts` | **revision-first**；不查 lifecycle；不检查 `designHash`；缺 Region 且 revision 也陈时会先报 `sketch/stale-revision`，诊断会误导；该 `sketch/stale-revision` 诊断**没有 `reason` 字段**（details 只有 expected/actual） |
| `checkSketchEditBasePinsV2` 对草图编辑做 `baseRevision`/`baseDesignHash`/`baseJournalSeq` 的**等值**校验 | `rpc/v2-fields.ts` | 只用于草图编辑；`updateParams`（特征编辑/修复）没有 base pin |
| `readFeatureParamsV2` 与 `hasRpcV2WriteMarkers` 不扫描 `regionRefs/sectionRefs/profileRegionRefs/pathRefV2/axisRefV2/positionRefsV2` | C+ AIRR §0.2；web `internal/rpc-v2-readsurface.ts`、`internal/rpc-v2-write-gate.ts` | defense-in-depth 缺口：只改 refs 的 update 可能不被识别为 v2 写 |
| `FeatureDialog` 对 v2 sketch channel 的 `mode==='edit'` 明确 fail-closed；loft/sweep 编辑整表只读 | C+ AIRR §0.2；web `dialogs/FeatureDialog.tsx` | C+ 不能假设“现成 v2 特征编辑”可用 |

### 1.2 隔离真栈已观察到的失败与恢复

以下为公开证据文档（`R-SKETCH-26-REGIONREF-REPIN-DECISION-2026-12-10.md`、
manage e2e 证据）记录的只读事实，本提案不复跑、不新增证据：

- 关系 edit/skip/delete 会改变 `SketchDefinitionV2`（含 relation 参数/账本/
  名称），推进设计头 `sketchRevision`，内容变化时 `designHash` 也改变；
- 旧的下游 extrude（`regionRefs` 全 pin）随后求值失败，legacy
  `FeatureTreeEntry.status` 为非 0（`Status=1`）；`history-schema.ts`
  `legacyStatusOf` 把非 0 投影为 `faulted`；
- 求值失败时，最后一次成功几何仍可被 `getMassProperties` 读到（公开证据记录
  为 60 mm³ 且无 `massError`），说明“求值 fail-closed”不等于“产品面
  fail-closed”；
- 当前生产 UI 恢复路径是**删除特征后重建**（公开证据记录重建结果为 40/20
  mm³）；没有自动 re-pin，也没有显式修复 UI；
- 草图 undo 可让旧特征重新有效；redo 按等值 pin 语义应再次 stale，但公开
  证据未直接断言“旧特征再次 Status=1”；
- 冷开（仍在陈 pin、未重建）应仍 `Status=1`，但公开证据未直接断言；冷开
  （已重建）的 Region/关系 ID/账本是稳定的。

> 这些是“公开证据记录的事实”，不是本文件的验证结论；本文件不宣称任何
> 证据 accepted、不宣称任何测试计数或复现结果。文中的 60/40/20 mm³ 是
> 公开证据文档记录的几何量，不是本文件复跑的计数或证据。

### 1.3 文档与决策状态

| 项 | 状态 |
|---|---|
| D-04 A（ID-first、四态 fail-closed、禁止自动几何回退） | Owner 2026-12-06 记录为方向；仍缺契约签收 |
| `ADR-MAP-03` | ID-first、四态 `resolved/stale/ambiguous/unsupported`、`regionId` 唯一命中后 `signature` 只做 matcher；Draft |
| `ADR-MAP-06` | QuerySpec 不得重新引入 `regionIndex`/面积排序/loop 下标；RegionRef 遵循 ADR-MAP-03 ID-first+signature；Draft |
| `ADR-MAP-09` | CommandJournal 是唯一 journal/undo/序号权威；undo/redo 以新事件追加；baseRevision 等语义；Draft |
| `ADR-MAP-21` D-21.4 | `sketchRevision` 是内容 revision；`designHash = sha256(canonical SketchDefinitionV2)`；CommandJournal 单一权威；C06（undo 回退 revision 的风险）已登记 |
| `ADR-MAP-22` | output record 的有效性由 `sketchRevision`/`designHash`/`solvedHash`/`outputHash` 决定；`outputRevision` 是 advisory cache generation，不是 stale-base pin |
| `SKETCH-OUTPUT-REGION-DESIGN-2026-12-08-DRAFT` §5.3 | 草稿称 `sketchRevision` 是 provenance/可选 expected pin；与 ADR-MAP-21 D-21.4、feature 写入口的等值 pin 存在语义冲突（R-SKETCH-26 §8 已登记） |
| DQ-33 | **未决**；建议 E（A 默认 + C+ 先行 + B0/B1 后置） |
| C+ AIRR | **Draft / Pending**；明确不改 wire shape、不做自动 re-pin、不实现 |
| AF-0.2 | Owner 方向批准 FZ-04/FZ-07；明确不是 DQ-33 正式记录、不是 C+ AIRR 批准、不是 CCB/ARB 签收 |

### 1.4 关键矛盾摘要（必须由本 WP 或后续裁决消除）

1. `matchSketchOutputRegionRef` 与 `resolveRegionRef` 的顺序不同：前者
   revision 先于 regionId、且无 lifecycle；后者 regionId 先于 signature/
   revision、且无当前 output 门。
2. 两者都不检查 `designHash`；wire parser 只要求它存在；`IdentityLifecycleRecord`
   没有 `designHash` 字段。`designHash` 因此在 RegionRef 解析路径中没有
   单一 shared 执行点。
3. `sketchRevision` 在 ADR-MAP-21（内容 revision + 等值 base pin）、
   feature 写入口（等值 pin）与 `SKETCH-OUTPUT-REGION-DESIGN` 草稿
   （provenance/可选）之间表述不一致。
4. `Status=1` 只有数字状态；无 per-reason 稳定码；公开证据只到
   `sketch/output-unavailable` 家族。
5. `updateParams` 无 base pin；C+ 的“陈旧基线零写”只能由 UI 复验 + 服务端
   校验兜底；本提案**不新增** feature base pin 第二形状，有序历史 base 唯一
   走 WP-06 `baseHistory`，读 token 由 WP-02 提供。
6. v2 特征编辑当前 fail-closed；C+ 必须是新的窄修复入口，不能假设现有
   编辑可用。
7. C+ AIRR §3.3 的诊断顺序与 WP-04 canonical 推荐不同（output 门位置），
   且 web 没有 lifecycle 读面；本提案 §2.2 收敛为**唯一顺序**并从首切片
   移除 lifecycle，C+ AIRR 必须按 §2.12 同步。

---

## 2. 建议契约（Proposed，未批准）

### 2.1 身份原则

**建议**：

- **身份键** = `(scope, sketchId, regionId)` 的唯一 ID 命中；
- `scope` 必须 fully pinned 且与消费上下文一致；跨 document/workspace/
   version/config 一律 fail-closed；
- `paramsVersion:2` 是版本门，不是身份；
- `signature` 是 ID 命中后的**必需 matcher**（feature 写入已强制），不是
  候选搜索键；ID 缺失时不得凭 signature 选候选；
- 生命周期四态：`resolved` / `stale` / `ambiguous` / `unsupported`；
- 禁止 area/index/centroid/nearest/ordinal/bbox/loop 顺序作为候选搜索或
  身份；`SketchOutputRegion.area` 只允许诊断展示；
- 禁止 ID 复用；tombstoned/retiredUndo 的 ID 永不复用为新 Region；
- 禁止把 last-healthy 或最后一次成功 output 当作当前 output；
- 禁止静默 retarget/静默丢弃/静默吸收 Region。

| 场景 | 建议行为 |
|---|---|
| ID 0 命中 | `stale(missing)` / `region-missing`；不按 signature 找 |
| ID >1 命中 | `ambiguous`；不选目标 |
| ID 命中但 `sketchId` 不符 | `stale(missing)` / `sketch-mismatch` |
| ID 命中但 `paramsVersion` 不符 | `stale(revision)` / `params-version-mismatch` |
| ID 命中、signature 不符 | `stale(revision)` / `signature-mismatch`；不得改指 |
| ID 命中、revision/designHash 陈 | `stale(revision)` / `head-stale`；C+ 可显式 re-pin |
| tombstone + 同 signature 的另一 Region | **fail-closed**；不得巧合匹配 |
| split/merge lineage 不唯一 | `ambiguous`/`stale`；不自动跟随 |
| 当前 output 不可用/under-constrained | `output-unavailable`；不修复、不 last-healthy |

> **首切片边界**：上表涉及 lifecycle/lineage（split/merge/tombstone/
> retiredUndo）的行为是 canonical 目标语义；C+ 第一切片不读取 lifecycle，
> 按当前 output 的 `regionId` 命中/缺失/多命中分类（见 §2.2），需要
> lifecycle 答案时只返回 `web-sketch-v2-repair/ref-lifecycle-unavailable`，
> 不推断 deleted/retired/lineage。

### 2.2 单一 canonical resolver 顺序（本批唯一推荐，待 ARB/CCB）

> **唯一推荐**：本节是本提案对 canonical resolver 的**唯一**顺序建议；
> C+ AIRR §3.3 必须同步为本节顺序（见 §2.12），不得各自保留第二套推荐。
> 以下顺序是**推荐**，不是已批准契约。ARB/CCB 未签前，不得据此修改 shared
> 的现有行为、错误码或 1.90 冻结面；C+ 的 web 读侧诊断可以按本顺序实现，
> 但必须标注为“读侧诊断投影”，不是第二套身份权威。该投影只做分类展示，
> 不选择候选、不生成持久 pins；canonical resolver 落地后必须合并/删除，
> 不能长期并存。

本表以 **v2 feature 消费**为对象；非 feature 的 legacy 读者保持既有规则，
不得用本表放宽。建议按层定义，并在一个 canonical resolver 入口中按序执行；
第一个失败即返回，后续步骤不再猜测。

**本批不包含 lifecycle/lineage 步骤**：当前 web 没有
`IdentityLifecycleRecord` 读面（`identity-lifecycle.ts` 未从
`modeling/index.ts` 导出，且无 RPC/web 读路径），若把 lifecycle 写进首切片，
实现者只能自造数据或把“无记录”误报为 deleted/retired。首切片凡需要
lifecycle 语义的场合一律 fail-closed：优先按当前 output 的 ID 命中结果分类
（缺失=`web-sketch-v2-repair/ref-region-missing`、多命中=
`web-sketch-v2-repair/ref-ambiguous`）；需要显式 lifecycle
答案时返回稳定 fallback `web-sketch-v2-repair/ref-lifecycle-unavailable`
（见 §2.10 B），不得猜测 deleted/retired/lineage。lifecycle/lineage 作为
**后续切片**，在 web 读面（导出/读 RPC/缓存 + “无记录”稳定分类）另行定义后
才加入本顺序。

| 步 | 检查 | 失败分类（web 短名；wire 码见 §2.10） | 说明 |
|---|---|---|---|
| 0 | 严格解析 `RegionRefV2`、`paramsVersion:2`、拒绝位置性/legacy 字段 | `web-sketch-v2-repair/stored-ref-invalid`；`paramsVersion`≠2 用 `web-sketch-v2-repair/params-version-mismatch` | 形状错误不进入身份匹配 |
| 1 | `scope` 与消费上下文 fully-pinned 相等 | `web-sketch-v2-repair/ref-scope-mismatch` | 跨 document/workspace/version/config；ref-vs-结构检查，不需要读 output |
| 2 | `sketchId` 等于该 ref 槽位的结构草图（loft 按 section；sweep 按 profile 草图） | `web-sketch-v2-repair/ref-sketch-mismatch` | 不允许通过修复改变草图成员 |
| 3 | **feature-level output 门**：目标草图设计/output 可读、output 是当前头、`outputEligible=true`、solved；每个不同 `sketchId` 只读一次 | `web-sketch-v2-repair/output-unavailable`（reason 透传） | 先于 per-ref ID/signature/pin 匹配；不得用 last-healthy |
| 4 | 当前 output 的 `regions` 中 `regionId` 唯一命中 | 0=`web-sketch-v2-repair/ref-region-missing`；>1=`web-sketch-v2-repair/ref-ambiguous` | 必须 ID-first；不得用 area/index/signature 选；**不读 lifecycle** |
| 5 | `signature` 必须存在且相等（feature 写入已强制全 pin） | `web-sketch-v2-repair/ref-signature-mismatch` | matcher 只在 ID 命中后；缺 signature 不得被解释为放宽 |
| 6 | `sketchRevision` 相等 | `web-sketch-v2-repair/ref-head-stale`（reason `revision`） | Phase 1 建议硬 pin |
| 7 | `designHash` 相等 | `web-sketch-v2-repair/ref-head-stale`（reason `designHash`/`both`） | Phase 1 建议硬 pin；见 §2.3 |
| 8 | 全部通过 | `current` | 返回身份 + matcher 证据，不返回“最新”候选 |

**原因优先级**：按上表顺序，第一个失败决定诊断码；feature-level
`output-unavailable`（步 3）优先于任何 per-ref 原因。这样可避免把“Region
已缺失且 revision 也陈”误报为“仅陈 pin”。lifecycle/lineage 不在首切片
优先级；`web-sketch-v2-repair/ref-lifecycle-unavailable` 只在显式请求
lifecycle 语义时出现，不参与身份排序，也不提供写。

**与现状的差异（必须显式登记）**：

- 现状 `matchSketchOutputRegionRef` 把 `sketchRevision` 放在 `regionId` 之前；
  本建议改为 `regionId` 先于 revision；
- 现状 `resolveRegionRef` 在 `regionId` 命中后先查 `sketchId`/signature，
  再查 revision/paramsVersion；本建议把 scope/sketch 结构检查放在 output 门
  之前、把 signature 放在 regionId 之后、把 head pins 放在最后，并且**本批
  不消费 lifecycle**；
- 两者都不检查 `designHash`；本建议把它作为步 7 的单一执行点；
- 现状 `matchSketchOutputRegionRef` 不读 lifecycle；本建议首切片同样不读，
  lifecycle/lineage 明确后置（见上）。

> 上述差异是**行为语义变更**，不是纯 additive 字段；若落实为 shared
> 默认行为，必须 CCB + 版本列车（若 DQ-01 按推荐签收则 1.90 只减不增，
> 新增按 1.91 提案）+ 旧/新栈矩阵 + freeze/bundle。C+ 第一切片可以只在 web
> 读侧按此顺序诊断，不改 shared，但不得把 web 诊断冒充 canonical resolver，
> 也不得写出第二个持久 resolver。

**单一权威的建议形态（Q1/Q2 待定）**：

- 方案 A（推荐）：指定一个 canonical resolver 入口（名字/位置 TBD），由它
  组合严格 parser、当前 output、head pins；**本批不组合 lifecycle**。现有
  `matchSketchOutputRegionRef` 与 `resolveRegionRef` 降为**内部步骤/legacy
  只读适配器**，不再作为身份权威被新代码直接调用。
- 方案 B：扩展 `resolveRegionRef` 接收可选 `{currentOutput, consumerContext,
  headPins}`（不含 lifecycle）；`matchSketchOutputRegionRef` 只保留给非
  feature 的输出读路径。
- 无论 A/B，**不得**长期保留两个可独立决定“这个 ref 指向哪个 Region”的
  公开入口；`identity-lifecycle.ts` 当前未从 modeling index 导出，是否导出
  或新增 lifecycle 读面是**后续切片**的 CCB/冻结决定，不在本批。
- **A/B 只是同一 §2.2 顺序的两种实现落点，不是第二套推荐顺序**；最终由
  ARB/CCB 选一，不得据此另立第二个诊断 resolver。

### 2.3 `designHash` / `sketchRevision` 的角色

**共同原则**：

- 二者都是**设计头 pin**，不是身份；身份比较忽略它们；
- 二者都不能用于候选搜索；ID/signature 失败后不得用 head pin “救回”；
- Phase 1 建议对 feature 消费做**等值 pin**（现状写入语义）；
- 诊断必须区分 `revision` / `designHash` / `both`，但不得把数字
  `Status=1` 反推成具体 pin 原因；
- 任何把硬 pin 改为可选/下界/provenance 的方案都是**语义变更**，必须
  CCB + 版本化 + 旧/新栈矩阵，不得只在私有后端暗改。

**`designHash` 的单一执行点（建议）**：

| 选项 | 内容 | 评价 |
|---|---|---|
| A（推荐） | canonical resolver facade 用“当前 output/设计头”的 `designHash` 与 ref pin 做等值；**不改** `IdentityLifecycleRecord` schema | 不引入第二身份存储；resolver 需要 output/head 输入；需定 facade 归属 |
| B | 给 `IdentityLifecycleRecord` 增加 optional `designHash`，并 bump lifecycle schema/迁移/双读 | 让 lifecycle 自包含，但属 schema 变更；仅在 ARB 要求 resolver 不依赖 output 时采用 |
| C | 继续只在私有 consumer/output 门检查 `designHash` | 与“单一 canonical resolver”冲突；不推荐作为长期形态 |

> 当前事实：`resolveRegionRef` 返回的 `regionTargetFromRecord` 只带
> `stableId/kind/scope/revision/signature`，不带 `designHash`；因此若选择 A，
> canonical resolver 必须在 facade 层显式比较 ref.designHash 与当前头，
> 不能声称 `resolveRegionRef` 已经拥有该语义。

**`sketchRevision` 的语义建议**：

- Phase 1：对 feature 消费按等值 pin；ADR-MAP-21 D-21.4 的“内容 revision”
  与 feature 写入口的等值要求作为上位口径；
- `SKETCH-OUTPUT-REGION-DESIGN` 草稿的“provenance/可选 expected pin”
  只能在历史/输出元数据语境解释，不能作为 feature 消费放宽的依据；
- C06（undo 回退 revision）：等值 pin 意味着草图 undo 后旧 ref 可能重新
  有效；这是允许的，但不得在读/重建路径自动改写 refs；
- B0（内容相等、revision 不同）是唯一可讨论的“revision 放宽”子集，必须
  CCB/版本化，不得用 C+ 偷偷实现。

### 2.4 C+ 显式修复契约

**适用范围**：active、非 suppressed、非 rollback-clipped、stored params 含
全 pin v2 refs 的 extrude/revolve/boolean（草图驱动）`regionRefs`、loft
`sectionRefs`、sweep `profileRegionRefs`。v1/legacy/suppressed/rollback 行
不提供 C+ 入口；ID-only refs（hole `positionRefsV2`、extrude
`endVertexRefV2`、revolve `axisRefV2`、sweep `pathRefV2`）不在 C+ 范围内。

**只读诊断**：

1. 从树行 `params` 用 shared 严格 parser 解析 stored refs；失败 →
   `web-sketch-v2-repair/stored-ref-invalid`，不可猜默认。
2. 按 stored refs 的 `sketchId` 去重，先做 §2.2 步 1/2 的 scope/sketch
   结构检查；对通过结构检查的草图读取当前设计/当前 output；读失败/无当前
   eligible output → `web-sketch-v2-repair/output-unavailable`（不可修，不
   last-healthy）。
3. 按 §2.2 顺序逐 ref 分类；**本批不读取 lifecycle/lineage**：`regionId`
   未命中只报 `web-sketch-v2-repair/ref-region-missing`，多命中只报
   `web-sketch-v2-repair/ref-ambiguous`，不得推断 deleted/retired/lineage；
   若 UI 必须表达 lifecycle 语义，返回
   `web-sketch-v2-repair/ref-lifecycle-unavailable` 并按不可修处理
   （见 §2.10 B）。
4. 诊断只存 UI 会话状态，零设计/几何/params/journal/undo 写。
5. **树行只显示持久状态/通用 faulted**；canonical 读 DTO（WP-02）可携带
   fault/稳定 stale reason/repair eligibility（是否包含由 WP-02 最终形状
   决定）；修复入口在打开时读取这些字段或自行计算 repair eligibility；
   不要求渲染期逐行 RPC；具体原因只在打开修复入口时诊断。

**修复动作（用户显式触发）**：

> 下表分类列使用 `web-sketch-v2-repair/` 命名空间短名；不是 wire 码。

| 分类 | 允许动作 |
|---|---|
| `current` | 保留；不写 |
| `head-stale(revision/designHash/both)` | 用户点击“重新固定存活引用”后，用当前头生成新 pins；不自动提交 |
| `region-missing` / `signature-mismatch` / `ambiguous` | 每项必须显式“选择替代”或“移除引用”；替代按槽位绑定，不按形状/面积猜 |
| `scope-mismatch` / `sketch-mismatch` | 不可自动解释；显式重选/取消；不得改结构键 |
| `output-unavailable` / `stored-ref-invalid` | 不可修或仅允许显式全量重选；不得用 last-healthy |
| `ref-lifecycle-unavailable` / `unsupported` | 本切片不可修；显示通用不可修原因；零写；后续切片再分类 |
| `id-only-ref-missing` | 本切片不可修；提示删除重建/后续切片 |
| 新增 Region 未出现在 stored/用户选择中 | **不自动加入** |

**提交条件**：所有槽位已解析、满足特征最小值/顺序/唯一/单 scope/上限、
提交前基线复验通过（§2.9）；否则禁用提交，零写。

**载荷与保真**：

- 只替换目标 ref 数组（extrude/revolve/boolean `regionRefs`；loft
  `sectionRefs`；sweep `profileRegionRefs`）；其余 params/结构键逐字保留；
- 不写 legacy `regions`/`regionIndex`；不把 v2 refs strip 成 v1；不新增
  结构键；
- 不改变 `operation`/`mergeScope`/`newBody`/`distance`/`angle`/表达式/
  ID-only refs；
- 新 refs 仍为全 pin `RegionRefV2`，pins 来自当前合法 output/设计头；
- 每特征一次 `updateParams`；不得多写、不得部分成功、不得批量假成功。

**与现有写门的关系**：

- v2 身份行：走现有 v2 声明写门（`VITE_RPC_V2_WRITE_MODE`/后端
  `RPC_V2_WRITE_MODE` 的既有规则）；不得绕过；
- legacy 身份行 + additive v2 refs（manage/C3 产物）：写模式**待
  CCB/私有确认**（见 Q5/Q6）；不得静默 strip，也不得假装 v2 身份；
- 只改 refs 的 update 可能不被现有 `readFeatureParamsV2`/写标记扫描识别
  （defense-in-depth 缺口）；修复路径必须显式声明，必要时 additive 扩展
  扫描（CCB）。

### 2.5 ref 集改变规则

**通用规则**：

- ref 集改变只来自用户显式动作（替换/移除/新增）；不做静默丢弃、静默吸收、
  自动补位；
- 同一 ref 槽位只绑定一个 `regionId`；不得重复；
- 同一 selection 内 `regionId` 唯一，scope 一致；上限
  `FEATURE_REGION_REFS_MAX_V2=256`；
- 新 Region 不因为“几何相同/面积相同/signature 相同”自动进入 ref 集；
- 缺失 ref 不因为下游还能算出一个较小体积而自动删除（禁止 60→40→20 的
  静默语义变化）；
- 修复不得改变草图成员/结构键（见下表）。

| 特征族 | 允许改变 | 必须保持不变 | 备注 |
|---|---|---|---|
| extrude/revolve/boolean `regionRefs` | 同一结构草图内的目标 ref 数组：替换/移除（显式新增为 TBD；第一切片不默认新增） | 草图身份、`operation`、`mergeScope`、`newBody`、距离/角度/表达式、boolean target/scope、ID-only refs | 多草图/布尔范围不是 C+ 可改项；需满足 ≥1 |
| loft `sectionRefs` | 受影响 section 的 ref；≥2 有序 | section 草图集合、顺序、每 section 的草图身份、scope | 多草图时只修被编辑草图的那部分；不得整表重排 |
| sweep `profileRegionRefs` | 恰 1 个 profile ref | profile 草图、`pathRefV2`、path 草图、路径/扫掠结构键 | 不得把 profile 改成另一个草图 |
| ID-only refs（axis/path/endVertex/position） | 不修 | 原样保留 | 目标消失 → `id-only-ref-missing`，不可修 |
| v1/legacy `regions`/`regionIndex` | 不修 | 原样 | v1 行为逐字不变 |

> 若服务端把“同一 sketch 内换 ref 集”视为结构键翻转而拒收，C+ 需要专用
> repair op 或 FeatureDialog 扩展；这是实现选择，不是新 wire 形状，但必须
> CCB/私有确认（Q5）。

### 2.6 一次 `updateParams` = 一次 undo；失败/取消零写

**建议事务契约**：

- 一次用户确认的修复 = 恰好一次 `applyOp({kind:'updateParams', ...})` =
  一个 EditTxn = 一个用户可见 undo 组；
- 全部 refs 或零；不存在“部分 refs 已写、部分未写”；
- 失败/取消/Esc/关闭/切特征/陈旧基线 → 零写：无 `applySketchEdit`/
  `updateParams` FeatureOp 调用，revision/designHash/journalSeq/idMap/params
  均不变；
- 成功：目标 ref 数组只含显式新 ref 集，其余 params 逐字保留；若刷新后特征
  仍 faulted，诚实显示 faulted 与通用原因，不显示“修复成功”；
- undo：恢复旧（陈）refs → 特征回到 faulted；redo：重新应用新 pins；草图
  undo 可能让已修 refs 再次 stale；不得自动自愈/自动重写；
- suppressed/rollback 行不在第一切片；不混写 rollback 前状态；
- preview 不在第一切片；若未来加入，必须共享 WP-06 的 validate→plan/
  planDigest，preview 零写；
- 不得新增第二 undo 状态机/第二命令管道；修复复用现有 FeatureOp/事务/
  租约/审计边界。

### 2.7 last-healthy 的显示/消费边界

**建议**：

- 特征行保持 faulted（红显式）；最后成功 body **可以显示**，但必须带
  “陈旧/最后成功”警告；
- 不得作为 current output、不得被下游特征消费、不得被修复诊断/重选当作
  当前 output；
- 不得作为成功体积/测量/导出/BOM 的“假成功”；公开证据已记录
  `getMassProperties` 仍能读到 60 mm³，这是已知产品风险，不是本提案可以
  单独解决的行为；
- 测量/导出/BOM 是否允许、如何标注，由 Owner 另定（OD-FR-8）；
- 任何 last-healthy 的读取都必须显式标注 stale，不得影响 current/undo/
  journal/revision。

### 2.8 B0/B1 自动 re-pin 的后置条件（仅文档，不实现）

**定义**：

- **B0（内容相等放宽）**：`designHash` 相等（设计内容完全相同），即使
  `sketchRevision` 不同；regionId+signature 仍命中；几何不变；
- **B1（身份存活重基）**：内容变化，但所有 ref 的 regionId+signature 仍
  存活；用新头 pins 重算；几何可能移动；
- B0/B1 都**不**跟随 split/merge lineage、不自动吸收/丢弃 Region。

**任何自动 re-pin 的共同后置条件**（全部满足才允许；任一不满足 →
fail-closed，转 C+）：

1. CCB 批准、独立版本/数据策略、默认 off 的 flag；
2. 所有 ref 的 `(scope, sketchId, regionId)` 唯一 ID 命中；
3. `signature` 必需且相等；
4. `paramsVersion:2`、scope/sketchId 完全一致；
5. 当前 output 是当前头、`outputEligible=true`、非 last-healthy；
6. ref 数量与 `regionId` 集不变（不新增、不丢弃）；
7. Region 仍 active；无 tombstone/`retiredUndo`；无 split/merge successor；
8. relation-owned Region 的生成 entity 仍由同一 `relationId:index`
   （instanceKey）拥有、实例 active、relation kind/seed 未变；
9. 提交时用最新设计/头复验（不得用启动时陈旧读取）；
10. 失败/部分条件 → 不部分 re-pin，保持 faulted，零写。

**B0/B1 差异**：

| 条件 | B0 | B1 |
|---|---|---|
| `designHash` | 必须相等（内容相同） | 可不等（内容变化） |
| `sketchRevision` | 可不等 | 可不等 |
| 几何变化 | 不应有 | 可能有（位置/面积） |
| CCB/版本/flag | 必需 | 必需 + 更严格证据 |
| 缺失/歧义/lineage | fail-closed | fail-closed |
| 持久化 | 优先求值期策略（版本化/数据化、冷开可复现）；若写必须走 `updateParams` | 同上；不得读路径隐式写 |

> 不把 evaluation policy 加到 `RegionRefV2` 身份 DTO 上（污染身份）；若需要
> policy，放 feature params envelope 或 FeatureOp 字段，独立 ADR/CCB。
> 本文件不建议在 AF-1 中实现 B0/B1。

### 2.9 base pin / 乐观并发（单一信封）

**现状**：`updateParams` 没有 base pin；`SketchEditRequestV2` 的
`baseRevision`/`baseDesignHash`/`baseJournalSeq`（`LubanFeatureRpcInterface.ts`）
是 **sketch edit** 的 per-sketch 内容 base，由 `checkSketchEditBasePinsV2`
（`rpc/v2-fields.ts`）做等值校验；它不是 feature 编辑/修复的 base pin，也
不能复制成 FeatureOp 的第二套形状。`FeatureOpCommandV1` 的有序历史 base
唯一为 WP-06 的 `baseHistory: {revision, journalSeq, rowsHash}`
（`FeatureOpBaseHistoryV1`）；undo/redo 会推进 journal head（C06 风险已登记）。

**建议**：

1. **C+ 第一切片（不新增 wire 字段）**：
   - 打开诊断时捕获目标草图的 `sketchId/sketchRevision/designHash`（若可读
     一并捕获 `journalSeq`）；`outputRevision` 只是 output cache generation，
     不是 stale-base pin，不作为 base 复验条件（ADR-MAP-22）；
   - 提交前重新读取并逐项比较；任一变化 → web 短名
     `web-sketch-v2-repair/base-stale`，禁用提交、零写、要求重新诊断；
   - UI 复验是补充，服务端现有校验仍是最后防线；
   - 不得用旧读取的 pins 提交；不得读路径隐式写。
2. **本批不新增 feature 编辑/修复的 base pin**：
   - 不引入 `baseSketchRevision?`/`baseDesignHash?`/`baseJournalSeq?`、
     `expectedBase` 或任何 `FeatureOpCommandV1` 的第二 base 形状；
   - 有序历史 base 只用 WP-06 `FeatureOpCommandV1.baseHistory`（唯一）；
   - 若未来确需 feature source pins，只能进入 WP-06 的统一信封，并另立
     CCB 决定（字段名/作用域/版本/兼容矩阵）；不得在本 WP 先行冻结。
3. **读 token**：若 C+ 需要有序历史快照，只引用 WP-02 修复后的
   `HistoryTreeReadResultV1.base: {revision, journalSeq, rowsHash}`（读 token，
   不是写 base）；WP-02 仍在按第一轮审计修复，完成前不得把它当已冻结契约。
4. **错误码单一记录**：
   - 有序历史 base 不匹配 → wire `feature-op/stale-base`（WP-06）；
   - 草图编辑 base 不匹配 → 既有 wire `sketch/base-stale`
     （`checkSketchEditBasePinsV2`，pin=`revision`/`designHash`/`journalSeq`）；
   - web 读侧只用带命名空间的短名 `web-sketch-v2-repair/base-stale`；
   - **禁止**把裸 `base-stale` 当 wire 码，也禁止在 wire 中新增
     `feature/base-stale` 第二记录。
5. 等值语义，不得“大于等于”；undo/redo 后的旧 base 永远 stale，不复活；
   不新增第二套并发/undo 状态机；仍以 CommandJournal/FeatureOp 为唯一事务
   权威。
6. 版本：本批不新增字段；若 DQ-01 按推荐签收，则 1.90.0 内容冻结后只减
   不增；本提案不依赖该签收，未来任何 additive 字段按 1.91 提案。

### 2.10 稳定错误码（提案；三层命名空间）

**原则**：

- 一个失败只给一个主码；原因按 §2.2 顺序唯一化；
- 严格区分三层：**shared/wire 码**（可跨仓、可持久化/返回 RPC）、
  **`web-sketch-v2-repair/*` 读侧诊断短名**（仅 web 命名空间、不持久化、
  不是 wire 码）、**私有求值原因**（公共仓不伪造、不枚举）；
- web 诊断不得冒充私有求值码，也不得由 `Status=1` 反推具体原因；
- 任何新增 wire 码/词表变更由 CCB-5 裁决并按 1.91 提案；本表只是提案。

**A. shared/wire 码（精确字符串；不把 web 短名放此层）**

| 条件 | 建议 wire 码/现状 | 状态/说明 |
|---|---|---|
| ref 结构非法/缺 pin | `rpc-v2/region-refs-pin-incomplete`、`rpc-v2/invalid-ref`、`rpc-v2/invalid-id`、`rpc-v2/unknown-key` 等既有 `rpc-v2/*` | 已有（写形状 parser）；`parsePinnedFeatureRegionRefV2` |
| `paramsVersion` 非 2 | `sketch/stale-revision`（现状 matcher；**无 `reason` 字段**，details 带 `actual`） | 已有；lifecycle resolver 的 `details.reason = "params-version-mismatch"` 是内部原因，首切片不可用 |
| scope 不符 | `sketch/invalid-envelope`（现状 matcher；无专用 scope 码） | 已有；是否细分由 CCB |
| sketchId 不符 | `sketch/region-missing`（现状 matcher） | 已有；语义不理想，细分 TBD |
| regionId 0 命中 | `sketch/region-missing` | 已有 |
| regionId >1 命中 | `sketch/region-ambiguous` | 已有 |
| signature 不符 | `sketch/region-signature-mismatch` | 已有；lifecycle resolver 用内部 `NAME_STALE_REVISION` + `details.reason="signature-mismatch"`，首切片不可用 |
| `sketchRevision` 陈 | `sketch/stale-revision`（现状 matcher；**无 `reason` 字段**，details 带 expected/actual） | 已有；`details.reason="sketch-revision-mismatch"` 只属于 lifecycle resolver 内部，不是本码的 reason |
| `designHash` 陈 | `sketch/stale-design-hash` 已是 shared `SketchDiagnosticCode`（用于 `SketchOutput` 的 `expectedDesignHash` 校验，`sketch-ir.ts`）；但**不在** feature RegionRef matcher 的执行点；是否作为 feature 顶层码由 CCB | 已有码、无 feature 执行点；首切片只在 web 诊断，不得宣称 wire 已接线 |
| output 不可用 | `sketch/output-unavailable`（reason 透传；私有 reasons 不枚举） | 已有家族 |
| feature base pin 陈 | `feature-op/stale-base`（WP-06 有序历史 base）或既有 `sketch/base-stale`（草图编辑；`pin` 字段） | 已有/提案；**无裸 `base-stale` wire 码** |

> 现状公开证据只确认 `sketch/output-unavailable` 家族；本表新增/未接线码
> 均未实现、未被 CCB 签收。不得把本表写进 wire 契约/词表后宣称已存在。

**后续切片（不在本批）**：lifecycle 删除/retiredUndo/lineage 的 wire 提案
`sketch/region-deleted`/`sketch/region-retired-undo`/
`sketch/region-lineage-ambiguous`/`sketch/region-lineage-incomplete`，以及
ID 复用 `sketch/region-id-reused`（或复用 lifecycle 审计码）；本批不得 emit
或宣称。需先有 lifecycle web 读面 + CCB。

**B. `web-sketch-v2-repair/*` 读侧诊断短名（仅 web；不持久化，不是 wire 码）**

| 场景 | 短名（统一 `web-sketch-v2-repair/` 前缀） | 行为 |
|---|---|---|
| stored ref 结构非法/缺 pin | `stored-ref-invalid` | 不可解释；允许显式全量重选或取消 |
| `paramsVersion` 非 2 | `params-version-mismatch` | 不可按兼容读取；显式重选/取消 |
| 目标草图/设计/output 不可用 | `output-unavailable`（reason 透传） | 不可修；不 last-healthy |
| scope 不符 | `ref-scope-mismatch` | 不可自动；显式重选/取消 |
| sketch 不符 | `ref-sketch-mismatch` | 同上（结构变更不在 C+） |
| regionId 不存在 | `ref-region-missing` | 必须显式替换/移除；不推断 lifecycle |
| regionId 多命中 | `ref-ambiguous` | fail-closed；不自动 |
| signature 不符 | `ref-signature-mismatch` | 必须显式替换/移除 |
| 头 pin 陈、身份存活 | `ref-head-stale`（reason: `revision`/`designHash`/`both`） | 用户显式 re-pin |
| lifecycle 语义不可用（首切片 fallback） | `web-sketch-v2-repair/ref-lifecycle-unavailable` | 不可修；不推断 deleted/retired/lineage；零写 |
| 身份解析上下文不支持 | `web-sketch-v2-repair/unsupported` | 不可修；显示通用原因；零写 |
| ID-only 目标消失 | `id-only-ref-missing` | 本切片不可修；提示重建/后续 |
| 特征不可修（legacy/v1/suppressed/rollback/reader 形态不支持） | `feature-not-repairable` | 诚实禁用；零写 |
| 未解析完/最小值/顺序/重复不满足 | `repair-incomplete` | 禁用提交；零写 |
| 提交前设计头变化 | `web-sketch-v2-repair/base-stale` | 禁用提交；重新诊断；零写 |
| 写形态不可用（身份/写门不满足） | `write-unsupported` | 禁用；不 strip/不降级 |

**不在 C+ 首切片**（后续切片，需先有 lifecycle web 读面）：
`web-sketch-v2-repair/ref-lifecycle-deleted`、
`web-sketch-v2-repair/ref-retired-undo`、
`web-sketch-v2-repair/ref-lineage-ambiguous`、
`web-sketch-v2-repair/ref-lineage-incomplete`。首切片不得发送这些码；
需要 lifecycle 语义时只发 `web-sketch-v2-repair/ref-lifecycle-unavailable`。

**C. 私有求值/写回原因**

- 私有 evaluator/writeback 的稳定原因不在公共仓枚举；web 不得从 `Status=1`
  反推或伪造；
- 公共诊断只到 `sketch/output-unavailable` 家族与上述 web 分类；
- 若未来需要映射私有原因，必须 CCB/私有书面确认并版本化，不得在 C+ 中
  自造同名码。

**D. 原因优先级**：

1. 形状/解析错误（含 `paramsVersion`）；
2. scope/sketch 结构错误；
3. feature-level output 不可用；
4. regionId 缺失/歧义；
5. signature；
6. 头 pin（`sketchRevision` 先于 `designHash`）；
7. resolved。

> lifecycle/lineage 不在首切片优先级；
> `web-sketch-v2-repair/ref-lifecycle-unavailable` 只在显式请求 lifecycle
> 语义时出现，不参与身份排序。若 web 诊断所有 refs 为 `current` 但特征仍
> `Status=1`，只显示 `feature-not-repairable`/通用求值失败，**不写**；不得
> 把“引用已修复”当成功。

### 2.11 split/merge/redo/relation-owned lineage 的 fail-closed 口径

| 场景 | 身份/lineage 事实 | C+ 建议 | B0/B1 建议 | 禁止 |
|---|---|---|---|---|
| split 1→N，分支不收敛 | 显式 split 边，多后继 | 用户显式选择替代/移除 | 不自动跟随；fail-closed | 按 signature/面积/下标挑一个 |
| split 后只经显式 lineage 唯一收敛 | 显式 split/merge 边，唯一 active | 首切片不读 lineage，按 `web-sketch-v2-repair/ref-region-missing` 显式替换/移除；后续切片可解析 | 仅 CCB 允许时可考虑；默认 fail-closed | 把“唯一收敛”扩成几何最近 |
| merge M→1 | 显式 merge 边，保留目标 ID | 用户显式确认 | 不自动跟随；DQ-13 未决 | 自动合并/吸收 |
| redo `retiredUndo` | 旧 ID 退役，新 ID 分配 | 首切片按 `web-sketch-v2-repair/ref-region-missing` 显式重选；retiredUndo 分类后续切片 | 不自动复用/猜测 | 复用 ID、按同 signature 匹配 |
| tombstone + 同 signature 新 Region | 身份不同 | fail-closed；显式 | 不自动匹配 | 几何巧合匹配 |
| relation skip/delete 导致 Region 消失 | 生成实例移除 | `web-sketch-v2-repair/ref-region-missing`；显式替换/移除 | 不自动吸收 | 自动丢弃 ref/自动加材料 |
| relation edit（count/spacing/angle/name）但 Region 全存活 | ID/signature 存活，ref 集不变 | `web-sketch-v2-repair/ref-head-stale`；用户显式 re-pin | B0/B1 候选（须全部条件） | 静默改几何/改设计意图 |
| relation-owned provenance 变化 | instanceKey/生成 entity 归属变化 | fail-closed；显式 | fail-closed | 仅凭 instanceKey/seed lineage 定位 |
| ID 复用/重复 | lifecycle 审计失败 | 首切片不可修；不读 lifecycle 审计；后续切片再分类 | fail-closed | 复用 tombstone ID |

**首切片边界**：C+ 第一切片不读取 lifecycle/lineage；上表“C+ 建议”中凡
依赖 lineage 的“可解析/唯一收敛”均属**后续切片**（需先有 lifecycle web
读面）。首切片一律按当前 output 的 `regionId` 命中/缺失/多命中分类，由用户
显式选择替代/移除；不得因“同 signature”或“看起来唯一”自动跟随 lineage。

**relation-owned 的身份约束**：`instanceKey`/seed lineage 只作为所有权
**佐证**，不是主键；不得单独用 `instanceKey`/seed lineage/signature 定位
Region。relation-owned 的 Region 仍以 `regionId` 为身份；当生成 entity 的
ownership/实例状态/relation kind/seed 变化时，自动路径一律 fail-closed。

### 2.12 C+ AIRR delta（C+ AIRR 必须同步修改的清单）

`docs/architecture/AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md` 仍是
**Draft/Pending**；本文件不修改它，也不代表它已同步。若本提案被 ARB/CCB
采信为单一顺序，C+ AIRR Owner 必须在**自己的文件**中完成以下修订（本节
只是要求清单，不是批准）：

| C+ AIRR 位置 | 必须同步的修改 | 原因 |
|---|---|---|
| §3.3 身份预检顺序 | 采用 §2.2 的**唯一顺序**：parse/paramsVersion → scope → sketchId → feature-level output 门 → regionId 唯一命中 → signature → sketchRevision → designHash → current。把“读取有效性/output”从当前步骤 2 移到 scope/sketchId 之后的 feature-level 步 3；**不加入 lifecycle/lineage**；“regionId 必须在 revision/designHash 之前”保留 | 消除 AUD2-04 的顺序分叉；scope/sketch 是 ref-vs-结构检查，不需要读 output；output 门是 per-feature 前置门 |
| §5.4 稳定码 | 分三层：shared/wire（精确字符串）、`web-sketch-v2-repair/*`（web 短名、不持久化）、私有原因（不枚举）。修正 `sketch/stale-revision`：**无 `reason` 字段**；`sketch-revision-mismatch`/`signature-mismatch`/`params-version-mismatch` 只是 lifecycle resolver 内部 `details.reason`，首切片不可用。`sketch/stale-design-hash` 是既有 shared 诊断码但**无 feature RegionRef 执行点**。lifecycle 删除/retired/lineage 码移出首切片；补齐 `web-sketch-v2-repair/params-version-mismatch`/`web-sketch-v2-repair/unsupported`/`web-sketch-v2-repair/ref-lifecycle-unavailable` 等 web 短名；`base-stale` 只作 web 短名，wire 用 `feature-op/stale-base`/`sketch/base-stale` | 修正 AUD2-13 的 reason 字符串；避免把 web 短名冒充 wire 码；消除 lifecycle 词表与无读面矛盾 |
| §1.2 FR-A3/A4/A7/A9 | 原因列表保持无 lifecycle；增加“lifecycle 语义请求 → `web-sketch-v2-repair/ref-lifecycle-unavailable`，不可修/零写”；FR-A7 的 `base-stale` 标注为 `web-sketch-v2-repair/base-stale`；FR-A9 不断言 lifecycle/lineage 分类 | 保证验收不承诺不存在的读面 |
| §3.2.2/§3.2.3 修复动作 | 删除/不引入 lifecycle 删除/retired/lineage 动作；首切片缺失 ID 一律显式替换/移除；`web-sketch-v2-repair/ref-lifecycle-unavailable` 显示不可修；不得用 lineage 自动跟随；提交前复验只用于 web 诊断 | 与首切片词表/顺序一致 |
| §7.1 诊断矩阵 | 增加负例：“Region 缺失且 revision 也陈 → `web-sketch-v2-repair/ref-region-missing`（不是 head-stale）”；“请求 lifecycle 语义 → `web-sketch-v2-repair/ref-lifecycle-unavailable`，无 lifecycle RPC”；删除 lifecycle 分类断言；“同 signature 不同 regionId 不被建议”保留 | 证明单一顺序与 fail-closed fallback |
| §7.2 真栈 e2e | split/merge 用例只断言当前 output 的 `web-sketch-v2-repair/ref-region-missing`/`web-sketch-v2-repair/ref-ambiguous` 与用户显式动作；不断言 lineage 自动解析；不要求 lifecycle RPC | 首切片不含 lifecycle；避免不可执行验收 |
| §9.1 OD-FR-10 | 第一切片仅 UI pins 复验 + 服务端现有校验；**不新增** `expectedBase`/`baseSketchRevision` 等第二形状；未来若加只经 WP-06 统一信封 + 独立 CCB | 与 AUD2-06 的单一 base 口径一致 |
| §10 矛盾登记 | 更新顺序引用为 §2.2 的唯一顺序；登记“lifecycle 读面不存在，首切片 fail-closed”；更新 base pin 条目为单一信封 | 消除旧的两套顺序/三套 base 描述 |

> C+ AIRR 的修改本身仍由 C+ AIRR Owner 在其文件内完成；本提案不代改、不
> 代批。C+ AIRR 未同步前，不得以本文件宣称 C+ 契约已一致。

### 2.13 冻结导出集（提案；本批不在 shared）

**本批结论：C+ 第一切片是 web 读侧提案，不在 shared 冻结集。**

- 诊断分类/修复计划模块（建议）：
  `luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-region-ref-repair.ts`
  （纯 web 函数；不导出 shared）；
- 不新增 RPC 方法/字段；不新增 `src/rpc/v2-fields.ts` validator；不改变
  `LubanFeatureRpcInterface.interfaceVersion`；
- 因此**不在** `docs/architecture/modeling-contract-freeze.json`、
  `docs/contracts/contract-bundle.json`、`docs/architecture/rpc-validator-freeze.json`、
  `docs/architecture/INTERFACE-FREEZE-MATRIX.md` 的本批冻结集内；
- `web-sketch-v2-repair/*` 不是 wire 码，不得写入 shared/私有词表。

**若 CCB/ARB 决定把 canonical resolver/诊断类型放入 shared（后续批次）**，
冻结时必须逐项登记（名字均为建议，TBD）：

| 模块（仓库相对路径） | 导出项 | 种类 | parser/reader | 版本载体 | freeze/bundle 条目 |
|---|---|---|---|---|---|
| `luban-cad/packages/shared/src/modeling/region-ref-resolver.ts`（建议新模块）或并入 `identity-lifecycle.ts`（需同时决定导出） | `CanonicalRegionRefResolutionV1`、`RegionRefResolutionState`、`RegionRefResolutionReason`（TBD） | type | 结果式 resolver/reader | `region-ref-resolver/1`（建议） | `modeling-contract-freeze.json` 的 `modules` + `contract-bundle.json` 的 modeling modules |
| 同上 | `REGION_REF_RESOLVER_SCHEMA_VERSION` | const | 否 | 同上 | 同上 |
| 同上 | `resolveCanonicalRegionRefV1`（结果式，返回 `{ok, state, reason, target?}`） | function | 是（resolver） | 同上 | 同上 |
| `luban-cad/packages/shared/src/modeling/index.ts` | 显式 `export type`/`export {…}`，不得 `export *` 整个 `identity-lifecycle.ts` | — | 否 | shared 源码同批 | 同上 |
| `docs/architecture/modeling-contract-freeze.json` | 模块/sourceHash | freeze 清单 | — | modeling contract additive；是否 bump 由 CCB 定 | 由 CCB 登记 |
| `docs/contracts/contract-bundle.json` | 生成器重生成 | bundle | — | `contract-bundle/1` | 不手改生成物 |
| `docs/architecture/rpc-validator-freeze.json` | 若新增 parser/validator 才登记 | freeze | — | — | 本批无 |
| `docs/architecture/contract-freeze.json` | 若新增 RPC 方法/1.91 `interfaceVersion` | RPC freeze | — | 1.91（建议） | 仅在 RPC 声明落地时；本批无 |
| `docs/architecture/INTERFACE-FREEZE-MATRIX.md` | 若新增 RPC 方法/1.91 版本 | 矩阵 | — | 1.91（建议） | 本批无 |

**明确不在本冻结集**：web 诊断短名、web 修复计划、私有求值原因、
`IdentityLifecycleRecord` 读面（若未来导出，必须另立生命周期读面提案 +
freeze/bundle + “无记录”稳定分类）。不得把本节的建议名当作已冻结导出。

### 2.14 版本与旧/新客户端矩阵（提案）

C+ 第一切片**不新增 RPC 方法/字段**，复用既有 `updateParams` 与全 pin
`RegionRefV2`；因此握手仍由现有 `LubanFeatureRpcInterface.interfaceVersion`
与 `isVersionCompatible(backend, frontend)`（同 major 且 backend minor ≥
frontend minor）决定。若后续 canonical resolver/shared 错误词表进入 1.91，
矩阵与 WP-06 §3.1 同口径：

| backend \ web | 1.90 web | 1.91 web |
|---|---|---|
| **1.90 backend** | 现状：C+ 首切片（若 web 为 1.90 且 flags 开启）只使用既有 `updateParams`；无新方法/字段 | **握手失败**（1.90 minor < 1.91 frontend）：客户端必须显式提示升级/继续 1.90 web；不得把“新方法不存在”当可静默回退 |
| **1.91 backend** | **握手兼容**（backend minor ≥ frontend minor）：旧方法/旧字段逐字兼容；新字段 optional，1.90 web 不依赖 | 三态：C+ 诊断/修复 flag default-off → 显式不可用；shadow → 只读诊断；enabled → 修复写可用；仅 enabled 提供 C+ 写保证 |
| **1.91 backend 能力关闭** | 通过（若 web 1.90） | 显式 capability/flag 不可用；legacy 路径保持；不伪造成功 |

**1.90 冻结措辞**：“1.90 只减不增”是**条件句**：若 DQ-01 按推荐签收，则
1.90.0 内容冻结后只减不增；当前 1.90.0 仍是工作树、CCB 未签字、未发布、
未启用。**本提案不依赖 DQ-01**，所有新增字段/方法一律按 **1.91** 提案；
若 DQ-01 尚未签收，不得把“1.90 只减不增”写成已生效冻结。

---

## 3. 跨契约影响

| 契约/对象 | 本提案的要求/依赖 | 不能做什么 |
|---|---|---|
| **FZ-01** 执行权威 | canonical resolver 的结果与稳定原因进入 evaluator/plan 的只读诊断；fail-closed 在输出写回前发生；last-healthy 不进入 current output | 不得让 resolver 成为第二 evaluator/第二 dirty/undo 权威；不得让 EDE/DAG 解释身份 |
| **FZ-02** 历史树 | 读 DTO（WP-02）可携带 canonical fault/稳定 stale reason/repair eligibility（是否包含由 WP-02 最终形状决定）；**树行只显示持久状态/通用 faulted**；修复入口在打开时读取/计算详细原因与 repair eligibility；修复入口依赖稳定 `rowId`/`featureInstanceId` | 不得新增第二棵树/第二状态权威；不得从 display 字段反推身份；不得要求树渲染期逐行 RPC |
| **FZ-03** Ports/output | RegionRef 绑定草图 output；C+ 只改 refs，不改端口/输出身份；多输出会放大 stale 面，失败不得半输出 | 不得用 body 数组下标/序号当 Region/输出身份；不得让 last-healthy 变成 port output |
| **FZ-06** Preview/undo | 修复=一次 `updateParams`=一组 undo；失败/取消零写；若加 preview，共享 WP-06 plan/digest；有序历史 base 只用 WP-06 `baseHistory`；本批不新增 feature source base pin | 不得第二套 undo/命令状态机；不得 `ok:true + status=1` 冒充成功 |
| **FZ-07** 编辑/fault 生命周期 | C+ 是 fault/repair 第一切片；faulted 持久、保留 params；结构键只读；last-healthy 仅显示 | 不得自动 re-pin 绕过 C+；不得删除重建作为唯一长期恢复 |
| **WP-02** 历史树读 DTO | 读 DTO 可携带 canonical fault/稳定 stale reason/repair eligibility；`base: {revision, journalSeq, rowsHash}` 是读 token；repair eligibility 也可由修复入口计算，是否作为读面字段由 WP-02/CCB 定；`featureInstanceId`/`rowId` 是修复入口的稳定锚点 | 不得让读面成为第二 resolver/第二状态事实 |
| **WP-03** FeaturePort/OutputRevision | output validity 门使用 `sketchRevision`/`designHash`/`solvedHash`/`outputEligible`；`outputRevision` 只是 advisory cache generation；C+ 不分配/推进 output revision | 不得把 `outputRevision` 当身份/stale-base pin；不得用 port 投影替代 Region 身份 |
| **WP-06** FeatureOp 信封 | 有序历史 base 唯一 `FeatureOpCommandV1.baseHistory`；本批不新增 feature source pins/第二 base 形状；若未来加，只经 WP-06 统一信封 + CCB；stale base 在执行前拒绝、零写（`feature-op/stale-base`） | 不得新增第二套命令 DTO/第二套幂等/第二套 undo |
| **DQ-06** relations ADR | relation-owned 生成实体/实例账本/skip 是 Region 存活/所有权输入；C+ 只做显式修复；B0/B1 需要 provenance 条件 | 不得用 instanceKey/seed lineage 作为主键或自动跟随依据 |
| **DQ-13** shared-vertex/merge Region | split/merge lineage 语义输入；C+ 不自动跟随；merge 默认 fail-closed；迁移不自动合成 shared vertex | 不得把 merge 自动跟随写成默认；不得在迁移中静默改拓扑语义 |
| **DQ-33** RegionRef re-pin | 本提案是其 C+ 切片/解析语义的评审材料；DQ-33 正式决定仍缺；C+ AIRR 仍 Draft | 不得把 AF-0.2 方向批准写成 DQ-33 已决/C+ 已批 |
| **S1 身份** | `resolveRegionRef` 的 ID-first/signature matcher/lineage/no-auto-weld 是基础；当前 lifecycle record 无 `designHash`，加字段属 schema/契约变更；**lifecycle 读面不存在，首切片不消费**；ID 复用 fail-closed | 不得新建第二套 Region ID DTO/第二套 lifecycle；不得用 signature/面积自动焊接 |
| **迁移/版本** | 旧 refs 默认保持 exact pin；不批量改写/不自动 re-pin；冷开按持久 params 复现；C+ 若只复用 `updateParams` 不 bump；统一 resolver/错误词表/新增 shared 读面进入 1.91；若 DQ-01 按推荐签收则 1.90 内容冻结后只减不增（本提案不依赖）；旧/新栈矩阵 + freeze/bundle 同 PR | 不得在 DQ-01 签收后私扩 1.90；不得读路径隐式写；不得用迁移自动 merge/重指 |
| **FZ-05** Manifest/表单（次要） | 特征表单的 ref 字段/结构键只读规则与 C+ 修复入口同源；不手写第二套字段/默认 | 不得让 UI 表单绕过 resolver/写门 |

---

## 4. 待 ARB/CCB 决定的问题（当前 16 条）

| # | 问题 | 选项/建议 | 主体 |
|---|---|---|---|
| Q1 | canonical resolver 的单一权威形态：扩展 `resolveRegionRef`、组合 facade，还是别的单一入口？`matchSketchOutputRegionRef` 如何降为内部步骤/legacy 适配器？ | 建议单一入口 + 现有两者降级；不新增长期第三 resolver | ARB/CCB |
| Q2 | §2.2 的顺序是否冻结？尤其 scope/sketch 结构检查与 output 门的先后、`regionId` 与 signature、`sketchRevision`/`designHash` 的先后；**本批不含 lifecycle**；若改 shared 顺序，是否进入 1.91？ | 建议按 §2.2；shared 行为变更走 1.91 | ARB/CCB |
| Q3 | `designHash` 的执行点：选 A（facade 用当前 output/头比较，不改 lifecycle schema）、B（给 lifecycle record 加 designHash + schema 迁移）还是 C（保留私有 consumer 边界）？ | 建议 A；B 仅在 ARB 要求 lifecycle 自包含时 | ARB/CCB |
| Q4 | `sketchRevision` 的语义：Phase 1 等值 pin，还是按草稿降为 provenance/可选？C06（undo 回退 revision）如何与等值 pin 共存？ | 建议 Phase 1 等值；放宽仅 B0/B1 | ARB/CCB |
| Q5 | `updateParams` 是否允许同一 sketch 内改变 ref 集？哪些 params 键是结构键？若服务端拒收，C+ 用专用 repair op 还是 FeatureDialog 扩展？ | 建议先确认现有 `updateParams` 边界；不改 wire 形状 | CCB + 私有确认 |
| Q6 | legacy 身份行 + additive v2 refs（manage/C3 产物）的修复写模式：v2 声明写、legacy additive 更新，还是第一切片不支持？ | 建议先支持 v2 身份行；legacy 写模式需 CCB/私有书面确认，不得静默 strip | CCB/私有 |
| Q7 | base pin：C+ 仅 UI 复验，还是未来在 WP-06 `FeatureOpCommandV1` 增加 feature source pins？字段名/作用域/错误码/版本？ | 本批建议仅 UI 复验 + 服务端现有校验；**不新增 feature 编辑/修复的** `baseRevision`/`expectedBase`/`baseSketchRevision` 等第二形状；有序历史 base 唯一 `baseHistory`；未来若加只经 WP-06 + 独立 CCB + 1.91 | CCB/ARB |
| Q8 | B0/B1 的 policy 位置：feature params envelope 还是 FeatureOp 字段？求值期策略如何版本化/数据化并在冷开复现？是否禁止 `RegionRefV2` 上的 policy 字段？ | 建议不污染身份 DTO；独立 ADR/CCB；默认 off | CCB/ARB |
| Q9 | split/merge/redo/relation-owned（后续切片，首切片不读 lifecycle）：哪些显式 lineage 允许 resolver 自动解析，哪些必须用户显式？DQ-13/DQ-06 的输入如何落成规则？ | 建议自动路径一律 fail-closed；C+ 首切片按当前 output 显式处理；B0/B1 不跟随 | ARB/CCB |
| Q10 | last-healthy 的产品语义：显示+警告、隐藏 body、还是阻断测量/导出/BOM？`getMassProperties` 仍返回最后成功几何是否必须改为显式 stale 标注？ | 建议至少显示+警告、不消费；测量/导出/BOM 由 Owner 定 | Owner/ARB |
| Q11 | 稳定错误码词表：哪些进入 shared/wire、哪些保持 web-only、哪些是私有原因？顶层是否统一 `sketch/output-unavailable` 家族？原因优先级是否按 §2.10？ | 建议 wire 码 CCB-5 + 1.91；web 诊断不持久化；私有原因不伪造 | CCB |
| Q12 | C+ 入口/批量：FeatureDialog 窄修复模式还是专用修复对话框？每特征一次还是允许批量组？suppressed/rollback 如何禁用并解释？ | 建议窄修复 + 每特征一次；批量后置；只修 active | ARB/CCB |
| Q13 | 迁移/版本：C+ 不 bump 的边界是否成立？统一 resolver/错误词表/base pin 是否全部进入 1.91？旧 refs exact pin/不批量改写/冷开/recreate-only 如何写入矩阵？ | 建议 C+ 仅在复用现有 wire 时不 bump；其余 1.91 | CCB |
| Q14 | 证据门：AF-2 前必须补哪些真栈证据（逐项 RegionId/signature、陈 pin 冷开、last-healthy、零写、undo/redo、换 ref 集、loft 部分修复、split/merge）？ | 建议按 R-SKETCH-26 §3.3/§5 与 C+ AIRR §7 合并成验收矩阵 | ARB/CCB |
| Q15 | C+ 首切片 lifecycle/lineage：确认不含？首切片 fallback `web-sketch-v2-repair/ref-lifecycle-unavailable` 的文案/验收？后续切片的 web 读面（导出/read RPC/缓存/“无记录”稳定分类）何时立项？ | 建议首切片不含、fail-closed；后续另立生命周期读面提案 | ARB/CCB |
| Q16 | 冻结导出集：canonical resolver/诊断类型是否进入 shared？若进入，模块路径/类型/const/parser/版本载体/freeze/bundle 条目？ | 本批 web-only、不在 shared 冻结集；未来按 §2.13 条件表逐项登记 | CCB |

> 以上问题不预设答案；本文件的“建议”不构成决定。任何决定必须落在独立
> 记录（Owner/ARB/CCB），不得在本文件补签。

---

## 5. AF-1 文档级验收（不是实现）

AF-1 的 WP-04 退出以**文档/决定**为对象，不以代码/测试为对象：

| # | 验收项 | 通过条件 | 当前 |
|---|---|---|---|
| 1 | DQ-33 正式决策 | Owner/ARB 在独立记录中作出选择（含 C+/B0/B1 顺序）；CCB 对契约/版本/错误码另签 | 未完成 |
| 2 | C+ AIRR Owner 批准 | `AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md` 从 Draft/Pending 转为批准（独立记录） | 未完成（Draft） |
| 3 | canonical resolver 语义入 canonical 文档 | §2.2 的**唯一顺序**（首切片不含 lifecycle）、原因优先级、单一权威形态写入 shared/ADR/冻结矩阵，并明确旧 matcher 的降级/兼容窗口 | 未完成 |
| 4 | `designHash`/`sketchRevision` 语义统一 | 与 ADR-MAP-21 D-21.4、ADR-MAP-22、`SKETCH-OUTPUT-REGION-DESIGN` 草稿的冲突有单一口径；明确硬 pin/诊断/放宽边界 | 未完成 |
| 5 | ref 集/结构键规则 | 每特征族的允许改变/必须保持不变经 CCB + 私有类别级确认；`updateParams` 换 ref 集是否合法有结论 | 未完成 |
| 6 | base pin 决策 | UI 复验 vs WP-06 统一信封；本批不新增第二形状；字段/错误码/版本/兼容矩阵 | 未完成 |
| 7 | last-healthy 政策 | Owner 记录显示/测量/导出/BOM 策略；不把最后成功几何当成功 | 未完成 |
| 8 | B0/B1 条件登记 | 后置条件、版本/数据策略/flag/证据门写入文档，且明确未批准/未实现 | 未完成 |
| 9 | 错误词表 | CCB-5 接受 shared/wire vs web-only vs private 的分层与 §2.10 优先级 | 未完成 |
| 10 | 版本/冻结计划 | 若 DQ-01 按推荐签收则 1.90 只减不增；本提案不依赖；需入 1.91 的字段/码/语义清单；freeze/bundle/旧新客户端矩阵（§2.14）；本批 C+ 不在 shared 冻结集 | 未完成 |
| 11 | C+ AIRR delta 同步 | C+ AIRR §3.3/§5.4/§7.1/§7.2/§10 按 §2.12 同步到单一顺序与三层词表（无 lifecycle 首切片） | 未完成（C+ AIRR 仍 Draft） |
| 12 | lifecycle 读面/后续切片 | 首切片不含 lifecycle；后续切片的 web 读面（导出/read RPC/缓存/“无记录”稳定分类）另行提案 | 未完成 |
| 13 | 冻结导出集 | §2.13 条件表；本批 web-only 不在 shared 冻结集；若入 shared 逐项登记 | 未完成（本批无 shared 变更） |
| 14 | 仍无实现 | 无 RPC/schema/shared 导出面/backend/web/测试/flag 改动；AF-2 另立开工授权与真栈证据计划 | 满足（本文件仅文档） |

> AF-1 文档级验收通过也不等于实现完成、接口冻结、产品启用、1:1、CCB 签收
> 或 Gate/Stage 变化；实现必须另有 AIRR/ADR/AF-2 授权与真栈证据。

---

## 6. 不宣称

- 本文件不是批准、签字、CCB/ARB 记录、AIRR/ADR 裁决、实现授权或证据。
- 不宣称 DQ-33 已决；不宣称 C+ AIRR 已批准；不宣称 AF-0.2 的方向批准等于
  C+ AIRR/DQ-33 的正式签收；不宣称 CCB/ARB 已同意本文件的任何建议。
- 不宣称 canonical resolver 已统一/已实现；不宣称 `designHash`/
  `sketchRevision` 语义已定；不宣称 base pin 已新增。
- 不宣称 `IdentityLifecycleRecord`/lifecycle/lineage 已有 web 读面或在 C+
  首切片内；不宣称 `web-sketch-v2-repair/ref-lifecycle-deleted`/
  `web-sketch-v2-repair/ref-retired-undo`/`web-sketch-v2-repair/ref-lineage-*`
  已可用；lifecycle 语义首切片 fail-closed。
- 不宣称 canonical resolver/C+ 诊断类型已进入 shared 或冻结导出集；本批无
  shared/RPC/schema 变更。
- 不宣称 C+ AIRR 已被本文件修改或已同步；§2.12 只是待同步清单，C+ AIRR
  仍是 Draft/Pending。
- 不宣称 C+ 修复 UI、stale 原因、自动 re-pin、B0/B1、ref 集改变、批量修复、
  last-healthy 显示/导出策略已实现/已决定。
- 不宣称 S1 `resolveRegionRef` 已支持 `designHash`；不宣称 lifecycle schema
  已变更；不宣称 shared 错误码/词表已扩展。
- 不宣称任何测试计数、证据 accepted、Onshape 1:1、W0 状态或能力账本变化；
  `SK-E07/E08` 等未采集项仍按既有文档口径。
- 不宣称 S2/S5/S7、C2/C3/C4/C5 完成；v1 仍是产品默认写路径。
- 不宣称 P1-A/Phase 1/Gate/Stage/release 进展；Gate 不变：
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；能力账本 full=0。**
- 本文件未编辑任何 shared/RPC/schema/source/test/CI/配置/其它文档；未
  commit/push/publish；未改变任何 flag/默认值。

---

## 7. 依据与锚点（仓库相对路径）

**架构/决策**

- `docs/architecture/FEATURE-PARAMETRIC-ARCHITECTURE-FREEZE-PACKET-2026-12-11.md`
  （FZ-04/FZ-07）
- `docs/architecture/AF-1-CONTRACT-FREEZE-PREP-2026-12-11.md`（WP-04）
- `docs/architecture/AF-0.2-OWNER-DECISION-RECORD-2026-12-11.md`
- `docs/architecture/AF-0-ARCHITECTURE-DECISION-DRAFTS-2026-12-11.md`
- `docs/architecture/OWNER-DECISION-QUEUE-2026-12-10.md`（DQ-33、DQ-06、DQ-13）
- `docs/architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`（D-02 A/D-03 A/D-04 A/D-05 A/D-08 B）
- `docs/architecture/ADR-MAP-03-persistent-identity-and-reference-service-DRAFT.md`
- `docs/architecture/ADR-MAP-06-query-selection-algebra-DRAFT.md`
- `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`
- `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`
- `docs/architecture/ADR-MAP-22-sketch-output-record-1.0.5-2026-12-08.md`
- `docs/architecture/R-SKETCH-26-REGIONREF-REPIN-DECISION-2026-12-10.md`
- `docs/architecture/AIRR-P1A-FEATURE-REPAIR-V2-DRAFT-2026-12-10.md`
- `docs/architecture/SKETCH-OUTPUT-REGION-DESIGN-2026-12-08-DRAFT.md`
- `docs/architecture/S1-IDENTITY-LIFECYCLE-SHARED-EVIDENCE-2026-12-09.md`
- `docs/architecture/C3-V2-REGION-REF-SELECTION-EVIDENCE-2026-12-09.md`
- `docs/architecture/AIRR-P1A-F13-F15-FEATURE-SEMANTICS-2026-12-08.md`（F15-A4）
- `docs/architecture/AF-1-CONSISTENCY-AUDIT-WP04-08-2026-12-11.md`
  （AUD2-03/04/05/06/10/13）
- `docs/architecture/AF-1-WP02-HISTORY-TREE-READ-DTO-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP03-FEATURE-PORT-OUTPUT-REVISION-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP06-FEATUREOP-ENVELOPE-PROPOSAL-2026-12-11.md`
- `docs/architecture/AF-1-WP07-FEATURE-EDIT-FAULT-LIFECYCLE-PROPOSAL-2026-12-11.md`

**shared 源码**

- `luban-cad/packages/shared/src/modeling/identity.ts`
  （`FORBIDDEN_LEGACY_IDENTITY_FIELDS`/`RegionRef`/四态解析结果）
- `luban-cad/packages/shared/src/modeling/identity-v2.ts`
  （`RegionRefV2`：`regionId` 身份、`signature` matcher、`designHash` 注释）
- `luban-cad/packages/shared/src/modeling/identity-lifecycle.ts`
  （`resolveRegionRef`/`IdentityLifecycleRecord`/`resolveRegionLineage`/
  `isExplicitRegionLineage`；无 `designHash` 字段；未从 `modeling/index.ts`
  导出）
- `luban-cad/packages/shared/src/modeling/index.ts`
  （导出 `identity.js`/`identity-v2.js`/`history-contract.js` 等；**不导出**
  `identity-lifecycle.js`）
- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
  （`matchSketchOutputRegionRef`/`SketchOutput`/`SketchOutputRegion`/
  `sketch/stale-design-hash` 诊断码）
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
  （`parsePinnedFeatureRegionRefV2`/`parseFeatureRegionRefsV2`/
  `FEATURE_REGION_REFS_MAX_V2`/`checkSketchEditBasePinsV2`）
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
  （`SketchEditRequestV2.baseRevision/baseDesignHash/baseJournalSeq`、
  `interfaceVersion = "1.90.0"`、`isVersionCompatible` 握手注释）

**web 只读引用**

- `luban-cad/apps/web/src/modules/part-studio/dialogs/FeatureDialog.tsx`
  （v2 edit fail-closed/stored refs 回显边界）
- `luban-cad/apps/web/src/modules/part-studio/internal/rpc-v2-readsurface.ts`
  （`readFeatureParamsV2` 不扫描 refs 子键）
- `luban-cad/apps/web/src/modules/part-studio/internal/rpc-v2-write-gate.ts`
  （写标记扫描缺口）

**公开证据（只读，不重述计数）**

- `docs/architecture/R-SKETCH-RELATIONS-MANAGE-UI-E2E-EVIDENCE-2026-12-10.md`
- `docs/architecture/C3-V2-OUTPUT-WEB-CONSUMPTION-EVIDENCE-2026-12-09.md`

> 公共仓边界：本文件不包含私有源码、私有绝对路径、密钥、native 构建证据
> 或客户数据；私有 backend 行为只以公开证据文档的类别级事实引用。

---

## 8. 审计响应（2026-12-11）

本节只记录本提案对
`docs/architecture/AF-1-CONSISTENCY-AUDIT-WP04-08-2026-12-11.md` 的
**文档级处理状态**；不是审计结论、不是 CCB/ARB 签收、不是冻结、不是批准，
不表示对应审计项已关闭。

| 审计项 | 严重度 | 本提案内处理 | 仍待 |
|---|---|---|---|
| **AUD2-03** 1.90 措辞/旧新客户端矩阵 | important | §0.2 #8、§2.2、§2.9、§2.14、§3 迁移/版本行、§5 行 10 统一为“**若 DQ-01 按推荐签收则 1.90 只减不增；本提案不依赖该签收，新增按 1.91 提案**”；§2.14 给出 1.90/1.91 × 1.90/1.91 矩阵，明确 1.90 backend + 1.91 web 是握手失败，不是“方法缺失可回退” | DQ-01/CCB 签收；1.91 版本列车 |
| **AUD2-04** resolver/C+ 顺序与 lifecycle | important | §2.2 收敛为**唯一推荐顺序**：parse/paramsVersion → scope → sketchId → feature-level output 门 → regionId → signature → sketchRevision → designHash；**首切片不含 lifecycle/lineage**；§2.1/§2.4/§2.10/§2.11 删除首切片 lifecycle 词表并定义 `web-sketch-v2-repair/ref-lifecycle-unavailable` fallback；§2.12 列出 C+ AIRR 必须同步修改项 | ARB/CCB 记录单一顺序；C+ AIRR Owner 按 §2.12 修订；后续 lifecycle web 读面另立提案 |
| **AUD2-05** 树行/读面 stale reason 层级 | minor | §2.4 与 §3 FZ-02 行统一为：canonical 读 DTO（WP-02）可携带 fault/稳定 stale reason/repair eligibility（若其冻结形状包含）；**树行只显示持久状态/通用 faulted**；详细原因与 repair eligibility 在修复入口打开时读取/计算；不要求渲染期逐行 RPC | WP-02 最终读面形状与 CCB 决定 |
| **AUD2-06** base pin 三套命名/读 token | important | §2.9 **删除** `baseSketchRevision?`/`baseDesignHash?`/`baseJournalSeq?`/`expectedBase` 作为 `FeatureOpCommandV1` 候选；有序历史 base 唯一 WP-06 `baseHistory`；本批不新增 feature source pins/第二形状；读 token 引用 WP-02 `base: {revision, journalSeq, rowsHash}`；错误码统一 `feature-op/stale-base`（wire，WP-06）/`sketch/base-stale`（wire，草图编辑）；`base-stale` 只作 `web-sketch-v2-repair/base-stale`；§4 Q7 同步 | CCB/ARB 决定未来 feature source pins 是否进入 WP-06 统一信封；WP-02 修复完成前不视为冻结 |
| **AUD2-10** 冻结导出集 | important | §2.13 明确本批 C+ 是 **web 读侧提案、不在 shared 冻结集**，无新 RPC/validator/interfaceVersion 变更；并给出若未来 canonical resolver/诊断类型进入 shared 的模块路径、type/const、parser/reader、版本载体、freeze/bundle 条件表；§5 增行 13 | CCB 决定是否入 shared；冻结登记 |
| **AUD2-13** reason 字符串/命名空间 | minor | §1.1 与 §2.10 修正：`sketch/stale-revision` **没有 `reason` 字段**；`sketch-revision-mismatch`/`signature-mismatch`/`params-version-mismatch` 只是 lifecycle resolver 内部 `details.reason`，首切片不可用；`sketch/stale-design-hash` 是既有 shared 诊断码但无 feature RegionRef 执行点；§2.10 分三层（shared/wire、`web-sketch-v2-repair/*`、私有原因）；§2.2 表失败分类改为带命名空间的 web 短名 | CCB-5 词表裁决 |

> 本文件只修改了本提案自身；未修改 C+ AIRR、WP-02/WP-06/WP-07、freeze
> packet、decision record、contract-freeze/modeling-freeze/contract-bundle
> 或 `interfaceVersion`；未运行测试、构建、真栈或发布命令；未
> commit/push/publish。上述“修订”只表示文档文字已按第二轮审计意见调整，
> 不表示审计项已由 CCB/ARB 关闭，也不表示提案已批准或冻结。

> 状态仍为 **Proposed / Pending**；Gate 不变：**G0 NO-GO、G1 formal 0/15、
> G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、
> accepted=0；能力账本 full=0；v1 仍是产品默认写路径。**
