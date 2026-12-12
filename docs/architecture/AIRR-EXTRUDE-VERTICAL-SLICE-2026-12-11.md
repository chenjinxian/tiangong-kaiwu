# AIRR / Tool Spec — 首个纵向切片：Extrude（拉伸）

> **状态：Owner Approved / 未实现（原文 Draft / Proposed：未批准、未实现授权、未运行测试、未 commit/push、未发布；该历史事实保留）。**
>
> **Owner 批准（2026-12-12，指令“全部批准”）；CCB/ARB 独立会签/冻结/证据仍按各自门执行；未实现、未验证。**
>
> 原文（Draft / Proposed）声明保留：本文不是 ADR、不是 CCB/ARB 独立签收、不是
> 接口冻结、不是证据验收、不是产品启用。Owner 2026-12-12 批准只覆盖文档/
> 方向；**不改变 v1 产品默认写路径、不改变 Gate/Stage/Release、不改变能力
> 账本。** Gate 固定快照：**G0 NO-GO、G1 formal 0/15、G2 未冻结、
> G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、accepted=0；能力账本
> full=0；v1 仍是产品默认写路径。**
>
> 本文只写文档；不修改产品代码、契约、schema、native、测试、冻结记录。
>
> **2026-12-12 修订（回应独立评审 `docs/superpowers/specs/2026-12-11-airr-extrude-review.md`）：**
> 已按 Owner 2026-12-12 指令修订 BLK-01（v2 消费 gate 姿态）、BLK-02（live 证据单一裁决）、
> BLK-03（undo 验收层）、BLK-04（批准前置分类），并修正 §10.1 旧“S2 特征”残留，
> 把 manifest/`ExtrudeTarget` 与 N-105 ctest/op conformance/2-39 握手列为批准前置。
> **修订当时不等于批准**：2026-12-12 Owner 已按“全部批准”指令批准本文
>（Owner Approved / 未实现）；正式 CCB/ARB 签收仍待；所有 Gate/Stage/
> Release 状态不变。

- 标题：首个纵向切片 Extrude（拉伸）AIRR + Tool Spec 草案
- 日期：2026-12-11（2026-12-12 修订）
- Owner：chenjinxian（Owner Approved 2026-12-12，指令“全部批准”；原“未签字”为批准前状态）
- 关联需求：重规划 G3「首个垂直切片」（草图 + extrude + 真栈 e2e）；
  P-13 逐特征 AIRR 程序；C-C0 `PartStudio/extrude`；工作拆分 `B-101`、
  `N-105`、`N-101/N-102`；`F-2-01`（W0-B 证据队列）
- 预计影响仓：`luban-cad/packages/shared`（只读复用/可能的 manifest 对齐）、
  `luban-cad/apps/web`（首切片 UI，默认 off）、`luban-cad/packages/viewer`
  （复用既有预览/渲染，预期不改）、私有 `modeling-server`（执行/事务/证据）、
  私有 `imodel-native`（N-105/N-101/N-102 内核 op，若走新 op）；
  `editor`/`itwinjs-core` 预期不改；Hub/webhook-agent 不涉及
- 是否需要 ADR：**条件性“是”**。若首切片只复用现有 `ExtrudeParams`、
  `regionRefs`、现有 FeatureOp 与现有 sweep/boolean 内核通道，则**不需要新
  ADR**；若新增/变更 PSBRep op（N-105）、feature manifest freeze/enforce、
  params schema、canonical 投影 schema 或新 RPC 字段，则**必须另立 ADR**
  （N-C1/ADR-MAP-10/ADR-MAP-20 既有边界不变）

---

## 0. 接口身份与范围边界（速览）

### 0.1 interfaceId（唯一，无第二候选）

| 项 | 值 | 来源 |
|---|---|---|
| **interfaceId** | **`PartStudio/extrude`** | `docs/parity/part-studio-interface-registry.json`（registryVersion `0.1.0`，schemaVersion 1） |
| 名称 | 拉伸（Extrude） | registry 行 |
| **family** | **`F1`**（`F1/feature`） | registry 行 + `docs/parity/C0-CAPABILITY-TRACEABILITY-MATRIX.md` 行 `PartStudio/extrude` |
| availability | Sketch、PartStudio | registry 行 |
| targetDto | `ExtrudeTarget`（**registry 目标名；shared 当前无此类型**） | registry 行；`luban-cad/packages/shared` 检索无 `ExtrudeTarget` |
| paramsVersion / definitionVersion | `0` / `0` | registry 行；needs-review/live-required 行规则 |
| ports | `[]`（尚未声明） | registry 行；manifest 另有 `main` 输出，见 §10.4 |
| evidenceStatus | **`live-required`** | registry 行 |
| defaultsEvidence | Solid、New、Blind、depth 0.025 m；direction/start offset/symmetric/draft/second end off | registry 行（Appendix D live UI） |
| migration.fromLegacy | `extrude`、`faceExtrude`（**仅迁移来源**） | registry 行 |
| contractHash | `sha256:ab75c91751316f1e772c895d67b8d3e337ea40e64baa5a00028d4663c392a669` | registry 行 + generated manifest |
| C-C0 槽位 | contract `C-C1`；kernel `N-C2`；backend `B-C2`；ui `C-C4`；acceptance `live-required` | C-C0 行 99 |

**关于 family 口径（OD-01 文档层已关闭）**：C-C0/registry 的 family 列对
`PartStudio/extrude` 是 **`F1`（实体特征）**；`S1/S2` 是草图基础/扩展，
`F2` 是曲面/曲线，`F3` 是钣金。P-13 已于 2026-12-11 按 F1 修正
（见 `docs/superpowers/specs/2026-12-11-plan-fix-verification.md` §8 第 6 项），
不再把特征口头归为“S2 特征”；§10.1 的旧文字已删除。**该关闭是文档口径，
不是 Registry Owner/CCB 的正式签收记录；如需治理签收另行登记（§12.1 PR-08），
本文不代签。** **interfaceId 唯一为 `PartStudio/extrude`；不得编造第二个
interfaceId。**

### 0.2 首切片范围边界（最小可用 Extrude）

**首切片只做**：

- Creation type：**Solid**；
- Result operation：**New**（新建独立 body）；
- End condition：**Blind**（数值深度，有限正数）；
- Profile/region：**恰好 1 个闭合 Region**（来自 1 张草图的 1 个闭合区域）；
- Direction：**默认 forward**（沿草图法向）；不做轴/Mate connector 方向；
- 其余全部关闭：start offset、symmetric、second end、draft、thin、surface、
  merge scope、tolerance、表达式、多区域/多面、face profile/imprint、
  `upToNext/upToSurface/upToPart/upToVertex/throughAll`。

**这不是 Onshape Extrude 的最小完整能力，而是一个纵向切片**：用于打通
“草图区域身份 → FeatureOp → 有序求值 → ACIS 内核 → BRep body → 读面 →
undo/重建 → 证据”的同一条管道。**不得把本切片写成 Extrude 已 supported/
已对齐/full。**

### 0.3 为什么最小切片恰好选 Solid + Blind + New

1. C-C0/registry 的“正常”验收第一条就是 **Solid + Blind + New**，且
   registry live 默认值（solid/new/blind/depth 0.025 m）与此一致；
2. 它避开了 NR-007（Surface/Thin × Result 组合限制未决）——首切片不触碰
   surface/thin 与 New/Add/Remove/Intersect 的组合冻结；
3. 它不需要布尔修改上游 body，且只需要单输出 `main`，不依赖尚未实现的多输出
   evaluator；
4. 它能在**所选 gate profile 与 undo 层**下证明关键架构接缝：参数事实源、
   持久 Region 身份（canonical `RegionRefV2` 路径，或经 PR-01 批准的
   legacy/兼容桥——test-only 或产品兼容由批准决定）、FeatureOp、EditTxn、
   ordered evaluator、单端口、所选 undo 层、
   冷重建、内核质量属性 oracle。legacy 桥/服务端 insert undo 的限制必须显式
   标注（见 §5.3.1、§5.4.7），不得写成无条件覆盖。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

- 产品需要一个**可重复、可审计、可回滚**的 Extrude 纵向骨架；后续参数族
  （Add/Remove/Intersect、六端条件、第二端、对称、起始偏移、拔模、薄壁、
  曲面、多区域、merge scope）在同一骨架上逐族扩展。
- 架构需要证明：新 Feature Factory 路径能在不改变 v1 产品默认的前提下，
  把 Onshape 语义、shared 契约、内核能力、身份/历史/端口、事务/undo、
  读面/诊断与证据闭环串起来。

### 1.2 可观察验收标准（首切片）

| # | 验收 | 证据等级（P-12 E0–E4） |
|---|---|---|
| A1 | 闭合草图（单 Region）→ Solid/New/Blind/d>0 → 1 个 body、`main` 输出、树行 status=0；体积/质心/bbox 与解析 oracle（面积×深度）一致（容差另行批准） | E2（隔离真栈后端）；若启用 UI 入口则加 E3；N-105 若走新 op，另按 §12.1 PR-05 要求 E1 ctest/op conformance |
| A2 | `updateParams` 修改 depth → 重建后体积更新；草图 Region 参数变化 → 同一 `RegionId` 命中则重建更新；ID 失效则 fail-closed。**验收 gate profile：隔离测试栈显式 `SKETCH_V2_FEATURE_CONSUME=on`；产品默认仍 off（§5.3.1）** | E2（隔离测试栈；产品路径不因本项启用） |
| A3 | 保存/重开 + 冷重建：同一参数、同一 Region 身份得到同几何；**undo/redo 在首切片所选层（v1 native `BriefcaseTxns`，见 §5.4.7）下覆盖整次插入/更新**；service-side `insertFeature` undo 限制必须记录，不得宣称已完整覆盖 | E2（所选 undo 层；限制标注） |
| A4 | 负路径零写：开放/缺失/歧义 Region、**非恰 1 Region（多 Region 拒收）**、stale `RegionRefV2`、depth 非有限/≤0、非 New/非 Blind/带 draft/thin/symmetric/secondEnd、**gate off** → typed 错误、零特征行、零 body、零几何写；**失败插入后 undo/redo 也不得产生幽灵行、半写或部分持久化** | E0（校验）+ E2（隔离测试栈负例） |
| A5 | 读面零写：`getFeatureTree` 形状逐字不变；`getHistoryTree` 默认 off 时稳定 `history/read-disabled`；读路径不 rebuild、不分配 ID、不写 cache/journal/undo | E1（StandaloneDb）+ E2（隔离真栈读面） |
| A6 | 默认 off：切片 flags 关闭（含 `SKETCH_V2_FEATURE_CONSUME=off`）时行为与现网 v1 完全一致；无产品入口/无用户可见变化 | E2（隔离真栈默认 off 回归）；若启用 UI 入口则加 E3 |
| A7 | 能力账本：`feature.extrude` 保持 `partial`；C-C0 行保持“covered（任务映射）”，**不因本切片改 full/supported** | 静态/证据登记 |

> A1–A6 是本 AIRR **提议**的验收；A7 是**禁止项**（禁止提前升级状态）。

### 1.3 Onshape/live/参考证据现状

- Onshape 语义以 `docs/research/onshape-help-analysis/sections/ps-core.md`
  §4.2 Extrude 与 registry 行为准；
- **W0-B `F-2-01`（Extrude live 采集）当前 `not-collected`**
  （`docs/parity/ONSHAPE-1TO1-W0-QUEUE-2026-12-08.md`、
  `ONSHAPE-1TO1-W0B-FEATURE-CHECKLIST-2026-12-08.md`）；registry 状态
  `live-required`；
- **live 证据单一裁决（2026-12-12，BLK-02）**：F-2-01 live 采集是
  **本 AIRR 批准前置之一**。在提交批准前必须完成且仅完成以下两种姿态之一：
  1. **完成 live 采集**：登记截图/DOM/接口证据与日期；或
  2. **Owner 书面签收 `blocked-evidence`**：明确范围、不得宣称 1:1/aligned、
     最迟关闭时点与责任人，并在 §12.1 PR-02 登记。
  **二者必居其一；当前两项均未满足（`not-collected`，且无 blocked-evidence
  签收），因此按本文自设门，PR-02 未关闭；Owner 2026-12-12 的文档批准不
  关闭 PR-02，也不得据本 AIRR 宣称 live 证据已满足。** 本文不再把 live
  证据同时置于“批准前”和“发布门”两套口径；§8.4 发布门只引用本裁决结果。
  在 live 证据关闭前，本文只能引用文档级语义与 live 默认值线索，不能宣称 1:1。

### 1.4 非目标（明确不做）

- 不做 Add/Remove/Intersect、Through all/Up to next/Up to face/Up to part/
  Up to vertex、第二端、对称、起始偏移、方向轴/Mate connector、draft、
  thin、surface、merge scope、tolerance、表达式、多区域、多 profile、
  face profile/imprint、钣金 flat pattern 特例；
- 不做 `faceExtrude`/`twistExtrude` 的扩展或迁移（仅登记归属，见 §10.1）；
- 不做多输出 evaluator、per-port 求值、keep tools/multi-body 端口化；
- 不做 canonical 投影回填/迁移；不做旧文档重写；
- 不做产品启用、不做 release、不做 Gate/Stage 变更；
- 不把 `getHistoryTree` 接入产品树或 `useFeatureSystem.refresh`。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| itwinjs-core | BIS/iModel、事务、标准事件、undo 物理通道 | `BriefcaseTxns`、`ElementDrivesElement`、`onCommitted`/`onModelGeometryChanged` | `itwinjs-core/`（fork，`link:`） | **复用**；预期不改源码 |
| luban-cad/packages/editor | 第一方建模基座、直改、IPC | `EditTools`、`basicManipulationIpc`/`solidModelingIpc` | `luban-cad/packages/editor/` | **不适用**（Extrude 是参数化 FeatureOp，不是直改） |
| luban-cad/packages/viewer | iTwin 渲染/视图/选择、预览 | 现有动态预览/选择/高亮 | `luban-cad/packages/viewer/` | **复用**；预期不改；不自建预览管线 |
| luban-cad/packages/shared | 参数/DTO、FeatureOp、v2 严格 parser、身份/历史/端口、manifest 类型 | `ExtrudeParams`、`RegionRefV2`、`FeatureOp`、`FeatureOpResult`、`v2-fields.ts`、`history-ports.ts`、`feature-definition-v1.ts` | `packages/shared/src/rpc/LubanFeatureRpcInterface.ts`（`ExtrudeParams` 约 594–726 行）、`src/rpc/v2-fields.ts`、`src/modeling/` | **复用/扩展契约不新增**；manifest 对齐另议（§3.3/OD-03） |
| 私有 modeling-server（仓外） | FeatureOp 执行、ordered evaluator、EditTxn、CommandJournal、几何求值、RPC | `FeatureService`/`FeatureEngine`/extrude 求值；generated manifest **21 entries** / 当前 shared `LubanFeatureType` union **22 个值（含 `twistExtrude`；私有实现以私有基线为准）**；v2 消费门 `SKETCH_V2_FEATURE_CONSUME=off` | 私有仓产物（本仓只按接口/产物消费） | **扩展/复用**：B-101 + B-011/012 单输出通道 |
| 私有 webhook-agent（仓外） | webhook/verification/baseline | 现有发布产物 | 私有仓产物 | **不适用** |
| 私有 imodel-native（仓外） | BRepCore、PSBRep、ACIS Modeler+Polyhedra、SAB、facet | `SolidKernel.h`、PSBRep 39 op baseline、`BRepSweepProps`/sweep 通道、N-101/102/105 工作项 | 私有仓；公共仓只引用类别级 | **扩展/新建 op（若需要）**：N-105；复用 N-101/102 |
| imodelhub-services（仓外） | iModel 文档/版本/checkpoint/storage | 官方 REST + 容器镜像 | 仓外 | **复用**；切片不改 |
| 官方 clients/BisSchemas | Hub REST 契约 | `docs/api-specs/*.json`、官方 clients | `docs/api-specs/` | **不适用** |
| DanQing | 独立渲染引擎 | 未接入 | — | **不适用**（D12：iTwin WebGL 唯一渲染） |
| Onshape Help / parity 语料 | 语义规范 | `docs/research/onshape-help-analysis/`、`docs/parity/` | 只读规范 | **规格来源**，不是素材 |
| FreeCAD/其他参考 | 算法参考 | — | — | 本切片**不使用**；不把参考实现当规范 |

---

## 3. 复用决策矩阵

### 3.1 决策表

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| **参数/DTO** | shared `ExtrudeParams`（含 `operation`/`endBound`/`regionRefs` 等） | 首切片子集足够 | **复用，不新增 DTO/字段** | 最小切片 Solid/New/Blind/单 Region 的字段已存在；新增字段会扩大冻结面 | 项目自有 |
| **Region 身份** | `RegionRefV2`（v1.90 additive，default off）+ `v2-fields.ts` 严格 parser | 满足 ID-first | **复用（目标路径，gate 见 §5.3.1）** | 禁止 area/index/centroid/nearest 等候选；ID 命中后 signature 匹配 | 项目自有 |
| Region 身份（过渡） | legacy `sketchId` + `regions`/`regionIndex` | 仅 legacy | **仅在批准前置 PR-01 明确批准 legacy/兼容桥时允许**（ARB/CCB 登记；产品兼容桥或 test-only 由批准决定）；不得进入 canonical 行/端口；未批准前产品路径不得使用 | 不为“先跑起来”制造第二套持久身份；legacy 草图永不升格 canonical | 项目自有 |
| **FeatureOp 写路径** | v1 FeatureOp（产品默认）/ v2 信封（internal/test-only） | 现有 v1 完整；v2 未产品化 | **首切片优先 v1 FeatureOp 单写管道**；是否采用 v2 信封由 OD-09 决定 | 不建第二套写/求值/undo；v2 产品化是独立列车 | 项目自有 |
| **有序执行** | B-011 ordered evaluator + 单输出 `main` | 单输出可满足 | **复用/扩展单输出；不启用多输出** | 首切片 1 个 body 输出；多输出 evaluator 未实现 | 项目自有 |
| **内核轮廓→body** | 现有 ACIS Modeler sweep/body/boolean 通道；N-101（primitive/wire/sheet 基础） | 部分已接线 | **复用现有通道优先**；N-105 语义 op 另议（批准前置 PR-05） | ACIS-first；不新建应用层几何 | Modeler 授权记录内（USE；工程口径，非 Legal 书面结论） |
| **布尔** | N-102 `Boolean unite/subtract/intersect` | 首切片 New 不需要 | **首切片不依赖**；Add/Remove/Intersect 后续依赖 | New 独立 body；若实现选 sweep+unite 则 N-102 成为依赖（OD-06） | Modeler 授权记录内（USE；工程口径） |
| **显示/预览** | iTwin WebGL + 现有 `FeaturePreviewGeometryDto`/TileRpc 动态预览 | 可复用 | **复用**；首切片可先不做新预览 | 不自建渲染管线/第二套预览 | 项目自有 |
| **UI** | 现有 Extrude 对话框与 `commandId:"extrude"` | 字段远多于首切片 | **复用工具入口/命令，首切片字段子集 + flag**；不改 v1 对话框默认行为 | 禁止第二套工具/选择/undo | 项目自有 |
| **AI 工具** | manifest `aiSpec.toolName="luban.feature.extrude"`、`dslEligible:false` | shadow-draft | **复用同一 toolId/FeatureOp**；不手写第二套 schema | manifest 未冻结，AI 面保持 test-only | 项目自有 |
| **参考实现** | Onshape Help/registry | 文档级 | **规格来源** | 不复制实现；live 采集前不宣称 1:1 | — |

### 3.2 明确不新建的东西

- 不新增第二套 `ExtrudeParams`/`ExtrudeTarget` 运行时类型；
- 不新增第二套 profile/region 身份 DTO；
- 不新增第二套建模/求值/undo/树/预览 API；
- 不新增应用层几何近似（未授权/未支持能力一律 fail-closed）；
- 不新增 native geometry stream 与 params 双持久化。

### 3.3 已识别的契约/清单差距（必须显式，不得静默）

1. **`targetDto: "ExtrudeTarget"` 不是 shared 现有类型**：现有 wire 参数是
   `ExtrudeParams`（`FeatureParams` 联合成员）；registry 的 `ExtrudeTarget`
   是目标 DTO 名。首切片应明确“registry 目标名 vs 实际 wire DTO”的映射，
   不得凭名字造一个新 DTO。
2. **manifest `extrude.paramsSchema` 与 wire `ExtrudeParams` 不同形**：
   generated manifest 使用 `creationType/profiles/endBound/depth/...`
   （面向 registry 的目标形态），而运行时 `ExtrudeParams` 使用
   `profile/distance/sketchId/regions/regionRefs/operation/newBody/...`；
   manifest `paramVersion=0`、`frozen:false`、`reviewStatus:"shadow-draft"`。
   **首切片不得把 manifest schema 当作运行时校验权威**；两者对齐/冻结见
   OD-03/OD-04。
3. **registry 六端条件含 `upToPart`，shared `ExtrudeEndBound` 无 `upToPart`**：
   首切片不需要，但后续“全端条件”必须在契约层补齐并 ADR/CCB。
4. **registry `creationType` 含 Surface，shared `bodyType` 只有
   `SOLID|THIN`**：首切片 Solid-only，不触碰该差距。
5. **registry direction 支持轴/Mate connector，shared 只有 forward/backward**；
   registry `startOffset.kind=entity`、`tolerance`、second-end 全端条件/draft
   在 wire 中无完整对应。首切片均不涉及。
6. **NR-007 未决**：Surface/Thin 与 Result 的组合限制必须 live 确认；
   registry 明确不得用文档猜测冻结组合矩阵。首切片以 Solid/New 规避，
   但**不解决 NR-007**。

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web | 复用现有 `ExtrudeParams`/`commandId:"extrude"`；首切片 UI 子集默认 off；不新增产品树字段 | 无 | 无 | 单测 + 隔离真栈 e2e（如 UI 启用）+ 回归 | 不发布；未来同批 |
| shared | 预期**无 wire 变更**（复用 `ExtrudeParams`/`regionRefs`/`FeatureOp`）；如对齐 manifest/定义端口则改生成物与 freeze/bundle（非 RPC bump，除 OD-13 决定） | 无 | 无 | tsc/vitest/contract-freeze/bundle | 不发布 |
| viewer | 复用预览/渲染；预期不改 | 无 | 无 | 回归 | 不涉及 |
| editor | 不适用；预期不改 | 无 | 无 | 回归 | 不涉及 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native（私有） | N-105 若新增语义 op：op id/version/append-only、capability gate、typed error、拓扑身份；复用 N-101/102 | 无 iModel schema | 新 op 可能 39+（TBD）；不得预占 id | ctest/DS oracle/能力表/握手 | 不发布；未来配对 |
| modeling-server（私有） | 复用 FeatureOp；实现 B-101；单输出 `main`；失败零写；v2 消费门 | 无迁移/无回填；投影仅 default off | 消费 native op | 单测/StandaloneDb/隔离真栈 | 不发布；未来配对 |
| webhook-agent | 无 | 无 | 无 | 不适用 | 不涉及 |
| hub/DanQing | 无 | 无 | 无 | 不适用 | 不涉及 |

- **版本兼容矩阵**：RPC `LubanFeatureRpcInterface.interfaceVersion` 工作树
  为 **1.92.0**；首切片若只复用现有字段，则**不 bump**；若新增字段/方法，
  必须按 additive 列车 + 双端同批 + CCB（OD-13）。
- **配对 PR**：shared/manifest（如有）→ 私有 backend → web；native 若改则
  按 native 交付配对与握手（不进入公共仓证据）。
- **发布顺序**：本切片不发布；任何未来发布按 shared → backend → web
  同批，并附 manifest/digest/provenance。**无 release 声明。**

---

## 5. 数据/事务/安全

### 5.1 数据事实源

- **设计事实源**：`Feature.params`（首切片为 `ExtrudeParams` 子集）；
  草图事实源仍是 sketch v2 design/output（若走 v2 RegionRef）或既有
  legacy sketch（仅过渡），几何是求值产物；
- **派生**：BRep body、facet/tessellation、cache、last-healthy 指针；
  不作为设计/版本事实；
- **禁止**：同一语义同时写 params 与 native geometry stream；投影复制
  params；读时回填。

### 5.2 schema/params 变化与迁移

- 首切片**不新增字段、不迁移、不回填**；旧 1.0.5/1.0.6/旧文档保持既有
  fail-closed/legacy 行为；
- registry `paramsVersion=0`、`definitionVersion=0`、`evidenceStatus=live-required`；
  在 NR-007 与 live 证据完成前**不得冻结**参数组合矩阵；
- 若未来需要新字段（如 `upToPart`、surface、方向轴、second-end draft），
  必须按 ADR-MAP-16 additive 模式 + 严格 parser + CCB，不得手写第二套。

### 5.3 身份/历史/端口（首切片的具体落点）

| 对象 | 首切片规则 | 禁止 |
|---|---|---|
| **featureInstanceId** | 新 feature 行在同一 `EditTxn` 内经 Naming 分配并持久；owner 为 `featureInstanceId` | 由 `stableId`/`id`/ECInstanceId 合成；读时零分配 |
| **rowId** | 文档作用域不透明行身份；不派生 | 由 historyPosition/treeIndex/FeatureTreeEntry.id 派生 |
| **historyPosition** | 写入时一次性分配并持久；唯一执行序 | 读时合成/重排/以 orderKey 代替 |
| **row kind/状态** | feature 行；active/faulted（失败）；有 outputs 的行恰一个匹配 owner | 失败行伪装 active；无 owner 输出 |
| **RegionRefV2** | `(scope, sketchId, regionId)` ID-first；signature 在 ID 命中后匹配；全 pin（sketchRevision/designHash/paramsVersion:2）；恰 1 项（首切片）；**gate 姿态见 §5.3.1** | area/index/centroid/nearest/ordinal/bbox 候选；静默 retarget/吸收/丢弃；自动 re-pin |
| **legacy regions** | 仅在 PR-01 明确批准 legacy/兼容桥时允许（test-only 或产品兼容桥由批准决定）；不进 canonical 行/端口 | 把 legacy 下标当持久身份；升格 canonical；未批准前产品路径使用 |
| **输出端口** | **单输出 `main`**，kind `body`，cardinality `one`，role `main`；与 `row.outputs[]` 1:1 | 第二生产者；portId 由位置派生 |
| **OutputRef / OutputRevision** | `OutputRef{scope,featureId,portId:"main",outputRevision,kind:"body"}`；revision 按策略非递减 | revision 当身份/stale-base pin/history revision；`featureId` 回退 `id`/stableId |
| **history revision / journalSeq / rowsHash** | 独立域；不互相代理；失败不伪造 `revision:0` | 用 `OutputRevision`/changeset index/row count 冒充 revision |
| **canonical 投影** | 若启用 1.0.6 B-lite：同事务、只写身份/顺序/状态/引用/definition pin，不复制 params；默认 off | 异步投影；读时回填；无 definition pin 猜类型 |

- 首切片的 profile 身份目标路径 = 1.92 canonical v2 草图/Region 输出
  （`RegionRefV2`，ID-first）；**具体 gate 姿态按 §5.3.1 的批准前置裁决执行**。
  如果 v2 草图切片未就绪或 gate profile 未获批，legacy 过渡必须由 PR-01
  明确批准（test-only 或产品兼容桥由批准决定）；未获批前只能作为 test-only
  证据桥或保持 blocked，且必须在证据中显式标注“非 canonical 身份、不可用于
  full”。
- 读面 `getFeatureTree` 仍是产品唯一树源；`getHistoryTree` 是 1.92
  additive/default off；首切片**不得**把 typed rows 塞进 `getFeatureTree`，
  也不得形成第二棵树/store。

### 5.3.1 首切片 v2 消费 gate 姿态（2026-12-12，BLK-01）

| 姿态 | 规则 | 当前状态 |
|---|---|---|
| **产品默认** | `SKETCH_V2_FEATURE_CONSUME=off` 保持不变；v2 草图消费不因本 AIRR 产品启用；产品路径不得静默回退 legacy；任何 legacy/兼容桥须 PR-01 明确批准并标注 | **off（未启用）** |
| **隔离测试栈** | 显式 `SKETCH_V2_FEATURE_CONSUME=on`，用于验证 canonical `RegionId`/`RegionRefV2`；必须记录 flag、端口、栈配置、seed、证据日期；A2/A4 的 canonical 身份验收在此栈执行 | **待执行（未运行）** |
| **产品路径选择（批准前置 PR-01）** | Owner/ARB 必须在批准前书面选择：(a) canonical v2 目标路径（依赖 AIRR-Sketch 批准 + S1 闭合 region/B-142a 输出；产品仍 off）；(b) 经 ARB/CCB 批准的 legacy/兼容桥（产品兼容桥或 test-only 由批准决定；标注非 canonical、不可用于 full）；(c) 保持 blocked（产品路径不提供 Extrude 入口） | **未决；不得把 (a) 当作已批准默认** |

- 本文**不宣称**产品已开启 v2 消费、`RegionRefV2` 已产品可用、或 A2 可在
  产品路径成立；A2 目前只按隔离测试栈的 gate profile 设计。
- gate off 的负例仍必须稳定失败（`sketch/output-unavailable` 语义），
  不返回 legacy 结果、不静默回退。

### 5.4 FeatureOp/执行器/事务/undo

1. **唯一写管道**：`LubanFeatureRpcInterface.applyFeatureOp` +
   `FeatureOp{kind:"insertFeature", featureType:"extrude", params}`；
   服务端按认证上下文派生 actor，校验版本/权限/租约/写事务/参数/schema/base。
2. **preview = commit 同一构建器**：首切片可先不提供几何预览（manifest
   `preview:"none"`，见 OD-11），但校验/规划必须同源；preview 零副作用。
3. **executor**：按 `historyPosition` 顺序求值；DAG 只做依赖/cycle/dirty/
   失效；首切片单输出、无多输出 evaluator 依赖。
4. **事务**：设计 params 写入、投影维护（若启用）、journal append 在同一
   `EditTxn`；native `BriefcaseTxns` 是物理通道；**一次用户动作在所选
   native `BriefcaseTxns` 层恰一个 undo 项**（service-side undo 限制见
   §5.4.7）；preview/rebuild/迁移不进用户 undo。
5. **失败零写**：校验拒绝/内核失败/stale Region/gate off/参数不支持 →
   typed 错误、零特征行、零 body、零几何写；禁止 `ok:true + status=1` 假成功、
   静默 no-op、部分持久化。
6. **幂等**：v2 信封若启用，按 `opId/idempotencyKey/payloadHash` 返回原
   receipt；同 key 不同 payload 为冲突。v1 首切片保持既有语义。
7. **已知限制与 undo 验收层（2026-12-12，BLK-03）**：
   - 首切片 undo 验收层 = **v1 native `BriefcaseTxns`**（一次插入/更新在该层
     下恰一个用户可见 undo 项）；这是本 AIRR 的验收口径，不等于 service-side
     undo 已完整。
   - 服务端 `insertFeature` undo 尚不完整（LATEST-TECHNICAL-ARCHITECTURE
     §5.2/§8.5；P-04 §7）；该缺口归 **B-014（EditTxn/CommandJournal/undo/
     receipt）与 B-018（建模编辑后端）**，**不是 B-017**（B-017 是特征树
     编辑：reorder/rollback/suppress/rename/delete 等）。
   - A3 只在上述 native 层验收；证据必须显式标注 service-side insert undo
     限制；不得无条件断言“整次插入可 undo”。
   - 验收补负例：失败插入 + undo/redo 不得产生幽灵行、半写或部分持久化。
   - 该选择作为批准前置 PR-03 由 ARB/后端 Owner 确认；若 Owner/ARB 要求
     service-side undo 作为首切片验收，则本 AIRR 不得按当前范围批准（需等待
     B-014/B-018 对应能力）。

### 5.5 权限/安全/审计

- 沿用既有写租约/ACL/rate limit；不新增服务账号直通用户路径；
- 真实用户归因进入 FeatureOp receipt/审计；不信任客户端伪造 actor/groupId；
- 日志/错误中不出现私有源码路径、native 构建证据、密钥；
- 公共仓只记录类别级事实。

### 5.6 错误/诊断（候选命名，未冻结）

> 稳定错误码字面量必须由 CCB 登记；本文只给**候选命名与语义**，不私冻。

| 场景 | 候选错误/诊断 | 要求 |
|---|---|---|
| 无闭合 Region / profile 缺失 | `extrude/profile-unavailable` | typed、可定位到草图/Region；零写 |
| Region 开放/自交/退化 | `extrude/profile-invalid` / 内核错误映射 | 不静默忽略；零写 |
| 首切片不支持的组合（非 New/Blind、draft/thin/symmetric/secondEnd 等） | `extrude/unsupported-combination` | 显式拒收，不降级 |
| depth 非有限/≤0/非长度 | `extrude/depth-invalid` | schema/服务端双层 |
| RegionRef stale/未知/签名不匹配 | `extrude/region-stale` / `extrude/region-unavailable` | 不 retarget、不回退 index/area |
| v2 消费 gate off | `sketch/output-unavailable`（既有语义） | 稳定失败，无 legacy 回退 |
| 内核失败/许可门 | `extrude/kernel-failed` / `blocked-license`/`blocked-kernel`（既有分类） | 不假成功 |
| 读面默认 off | `history/read-disabled`（既有） | 不返回空树/假 rows |
| 读面不可用/无 base | `history/read-unavailable` + `canonical-history-base-unavailable`（既有） | 同上 |

诊断必须区分：参数校验失败、身份/引用失效、内核失败、许可/能力门、
读面禁用；不得用单一“error”吞掉差异。

### 5.7 读面（首切片）

- **`getFeatureTree`**：产品唯一树源，返回形状/字段/顺序语义**逐字不变**；
  首切片只让 extrude 行以既有 legacy 投影出现（`id`/`featureType`/
  `orderKey`/`status`/`suppressed`/`params`/`name`；v1.88 additive
  `featureInstanceId`/`refVersion`/`paramsVersion`/`paramsDigest` 按既有
  规则），**不新增必填字段**、不塞 typed rows、不替换包装对象。
- **`getHistoryTree`**：1.92 additive，**default off**；flag off 时稳定
  `history/read-disabled`，不返回空树/假 canonical rows/base；无持久
  canonical base 的旧文档返回 `history/read-unavailable` +
  `canonical-history-base-unavailable`；1.91 声明客户端不得收 V2。
- **首切片读面证据**：`getFeatureTree` 行/状态、`getBodies` 的 body 数/
  bodyKey、质量属性/bbox；若启用 `getHistoryTree`，验证 feature 行、
  `main` 端口、`OutputRevision` 与 base；否则显式记录“未启用/不可用”。
- **零写/零 rebuild**：树/诊断/ports/版本回读不触发求值、几何写、cache
  持久写、ID 分配、journal 追加、undo/push/ACL 变更；不 `ensureWarm`；
  不读 last-healthy 冒充 current。
- **R2 版本门**：`RPC_VERSION_GATE_MODE=off` 默认；首切片**不宣称**旧
  客户端受精确字段保护，也不把握手兼容当精确保护。

---

## 6. 性能与渲染

- **性能预算**：首切片不承诺具体数值；需记录 preview/commit/rebuild/undo/
  cold reopen 的 p50/p95、内存、超时/取消行为；大模型/200/1000 特征不作承诺；
- **规模**：首切片单草图单 Region 单 body；多 Region/多 body/大装配另立；
- **渲染路径**：iTwin WebGL 唯一；预览若启用，复用既有
  `FeaturePreviewGeometryDto`/TileRpc 动态图形，不自建 shader/渲染管线；
- **视觉基线**：未采集 Onshape live 前不建立“对齐”视觉基线；首切片以
  几何/质量属性 oracle 为主，不做视觉宣称；
- **读面**：不触发 rebuild/写/cache 持久化；不 `ensureWarm`。

---

## 7. 测试证据

### 7.1 分层证据（P-12 E0–E4）

| 层 | 首切片证据 | 状态 |
|---|---|---|
| **E0 单元/契约** | `ExtrudeParams` 首切片子集校验；不支持组合显式拒收；`RegionRefV2` 严格 parser（既有） + 恰 1 项；错误码/unknown-key；manifest/definition 投影（若改） | 待实现/待测 |
| **E1 StandaloneDb/契约** | FeatureOp insert/update；失败零写；undo/redo（在 §5.4.7 所选 native 层；service-side insert undo 限制必须标注）；cold reopen；`getFeatureTree` 形状回归；`getHistoryTree` default off | 待实现/待测 |
| **E2 隔离真栈** | 草图→Extrude→保存/重开→undo/redo（同上所选层）→冷重建；ACIS 质量属性/bbox；失败注入；只读路径零写 | 待实现/待测 |
| **E3 UI/Agent** | 若 UI/AI 入口启用：字段子集、预览/确认、错误呈现、同一 toolId；否则显式不适用 | 待决定 |
| **E4 工业/发布** | **不要求、不宣称** | 不适用 |

> **证据等级口径（2026-12-12）**：不加“E2/E3 二选一”写法。后端/特征验收以
> E2 为准；只有启用 UI 入口时才要求 E3。N-105（若选新 op）要求
> **E1 ctest/op conformance + E2 真实 addon 握手**（checked-in baseline
> 2/39，exact-match）；DS oracle 单独登记。该口径是批准前置 PR-05 的证据
> 条件，不表示任何证据已执行。

### 7.2 几何/内核 oracle

- **解析 oracle（首切片必做）**：简单闭合轮廓（矩形/圆）→
  `volume = area × depth`（圆：`πr²d`）、质心/bbox 解析值；
- **DS 官方 oracle（类别级）**：按 P-02/P-12，以官方 DS 参考
  （SAT/OBJ/FACTS）做内核一致性对照；首切片至少覆盖 Blind/New 的
  几何/拓扑/质量属性；
- **拓扑断言**：body 数、face/edge 计数、闭合性、方向；不依赖渲染公差；
- **容差**：按 `docs/parity/STATUS-DEFINITIONS.md` 口径，具体容差在
  实现 AIRR 修订/证据中批准，本文不私定。

### 7.3 真栈与失败注入

- 隔离栈：每任务独立 project/端口/卷；workers=1；seed 固定；不共享
  user/briefcase（P-12 §3）；
- 失败注入：开放/空/自交/多 Region、stale RegionRef、gate off、
  depth 非正、非 New/非 Blind、draft/thin/symmetric/secondEnd 携带、
  内核失败/许可门、重复/过期 base（若 v2 信封）、读面禁用；
- 每次失败必须验证：零特征行、零 body、零几何写、无假 receipt。

### 7.4 能力账本与证据边界

- C-C0 `PartStudio/extrude` 行是**任务映射/covered**，不是能力 supported；
- `docs/parity/CAPABILITY-LEDGER.md` 中 `feature.extrude` 继续 `partial`；
  `ui.extrude` 继续 `partial`；`feature.faceExtrude`/`twistExtrude` 不因本
  AIRR 变化；
- `full` 需七维全绿 + E2（启用 UI 入口时加 E3）+ live/几何 oracle；本切片
  最多贡献其中一部分；
- 不得把 jsdom/单测/StandaloneDb 结果写成 E2/E3；不得隐藏 known-red 或
  改断言放水；
- 私有 native 证据不入公共仓，公共仓只写类别级结论。

---

## 8. 回滚与发布

### 8.1 回滚方式

- 首切片全部 behind flags（后端 `EXTRUDE_SLICE_MODE=off` 类、
  web `VITE_EXTRUDE_SLICE=off` 类；v2 消费继续受
  `SKETCH_V2_FEATURE_CONSUME=off`）；**off = 现网 v1 行为逐字不变**；
- 若未新增字段/未写新数据，删除切片代码路径即可回滚；
- 若未来引入 additive 字段，旧客户端/旧文档逐字兼容；写入门控可关；
- 若启用 1.0.6 投影，投影本身 default off，关闭后读面回到 legacy/
  不可用状态；**无回填**，因此无“反向迁移”。

### 8.2 数据迁移回滚

- 首切片**无 schema 迁移、无回填、无数据改写**；旧库 fixture 保持只读；
- 不做 schema downgrade；不批量改写旧 params；
- 若未来需要迁移，另立 ADR/CCB/HITL（备份/恢复演练、dry-run、幂等、
  校验和/manifest、失败零写、回滚、旧 fixture、审计）。

### 8.3 产物/发布

- 本 AIRR **不发布、不部署、不 commit**；
- 未来发布须 shared → backend → web 同批，附 manifest/digest/provenance；
  freeze/bundle 若因 manifest/定义变化重新生成，必须走官方脚本，
  `--mode release` 在 `source.dirty` 下不得通过；
- 不宣称任何镜像/产物/签名/attestation。

### 8.4 发布门（未来）

任何启用/发布前至少满足：AIRR 批准（含 §12.1 全部批准前置已关闭或由
Owner 书面风险接受）；§1.3 的 live 证据裁决已满足（完成 live 采集，或
Owner 已签收 `blocked-evidence` 且最迟关闭时点/责任人已登记）；NR-007 在
对应参数族开放前另行关闭；内核 N-105/N-101/N-102 对应能力 supported（若
选用）；E2 证据（UI 入口启用时加 E3）；能力账本七维评估；CCB/ARB 签署；
安全/许可审查；release owner 执行。**本 AIRR 不满足其中任何一项，也不代替
它们。** live 证据不在本门另设第二套口径，以 §1.3 的单一裁决为准。

---

## 9. 评审结论

- 复用矩阵完成：**是（Draft）**；
- 跨仓影响明确：**是**；
- P0 例外：**无新增**（首切片默认 off；若需新例外，另行登记）；
- ADR：**条件性需要**（见文首；新 op/manifest freeze/schema/RPC 字段必须 ADR）；
- Onshape live 证据：**未采集**（W0-B F-2-01 `not-collected`；registry
  `live-required`；批准前置 PR-02 未满足，无 blocked-evidence 签收）；
- 批准前置：**见 §12.1；当前均未获得正式关闭/签收**（本文 2026-12-12 修订
  只给出建议裁决与默认姿态，不是批准）；
- Owner 签字：**Owner Approved（2026-12-12，指令“全部批准”）**；原 Draft/Proposed
  阶段未签；
- 结论：**Owner Approved / 未实现**（原文 Draft / Proposed；2026-12-12 已按
  评审 BLK-01..BLK-04 修订）；Owner 批准不替代 CCB/ARB 独立签收与证据门；
  PR-01..PR-08 未因 Owner 批准而自动关闭；不是实现授权，开工仍须对应门关闭。

**建议评审顺序**：ARB（架构/身份/端口/执行器）→ 内核 Owner（N-105/N-101/N-102
与许可）→ 后端（B-101/事务/undo）→ 前端（工具/预览）→ QA（E0–E3 证据门）
→ CCB（契约/manifest/错误码/版本）。

---

## 10. 附：Tool Spec 草案（Extrude 首切片）

> 本附录只写**首切片子集**与**后续参数族清单**；不是全量 Onshape 1:1 规格。
> 字段语义来自 `docs/research/onshape-help-analysis/sections/ps-core.md` §4.2
> 与 registry；置信度标注沿用“doc-explicit / doc-implied / live-required”。

### 10.1 身份与入口

| 项 | 值 |
|---|---|
| interfaceId | `PartStudio/extrude` |
| 登记 family | registry/C-C0 = `F1`；P-13 已按 F1 修正（2026-12-11 复核补记；OD-01 文档层已关闭，治理记录见 §12.1 PR-08） |
| Onshape 页面 | Part Studios > Feature Tools > Extrude（`/Content/PartStudio/extrude.htm`） |
| availability | Sketch、PartStudio（Sketch 打开时仅 Extrude/Revolve 出现） |
| 快捷键 | `Shift+e`（doc-explicit） |
| 产品工具 | 复用 `commandId:"extrude"`（manifest toolSpec）；不新增第二工具 |
| 迁移来源 | legacy `extrude`、`faceExtrude`（**仅迁移来源**；`twistExtrude` 为另一 FeatureType，不属于本接口） |
| AI toolName | `luban.feature.extrude`（manifest shadow-draft；`dslEligible:false`） |

### 10.2 字段（registry → 现有 wire → 首切片）

| registry 字段 | Onshape 语义 | 现有 shared wire | 首切片 | 置信度 |
|---|---|---|---|---|
| `creationType` | Solid / Surface / Thin | `bodyType: "SOLID"\|"THIN"`（Surface 未实现） | **Solid only** | live-required |
| `profiles` | 面/草图区域选择（多选） | `profile[]`（内联）/`sketchId`+`regions`/`regionRefs` | **1 个 RegionRefV2** | live-required |
| `operation` | New / Add / Remove / Intersect | `operation?: "new"\|"add"\|"remove"\|"intersect"` | **New only** | doc-explicit |
| `endBound` | Blind / Up to next / Up to face / Up to part / Up to vertex / Through all | `endBound` 5 值（**无 upToPart**） | **Blind only** | live-required |
| `depth` | Blind 深度；单位/精度/容差 | `distance`（必填，mm）；`tolerance` 无 wire 对应 | **有限正数，数值型** | doc-explicit |
| `endRef` | up-to 目标 | `endFaceRef/endFaceRefV2/endVertexRef/endVertexRefV2`（部分） | **不适用** | live-required |
| `endOffset.distance/direction` | up-to 偏移/反向 | `endOffsetMm/endOffsetOppositeDirection`（仅 upToSurface） | **不适用** | doc-implied |
| `direction.kind/axis/ref` | 轴/Mate connector 方向 | 仅 `direction:"forward"\|"backward"` | **默认 forward** | live-required |
| `startOffset.kind/distance/ref` | Blind 距离或 Entity | 仅 `startOffsetMm`（数值） | **不适用（0）** | live-required |
| `symmetric` | 仅 Blind/Through all | `symmetric?: boolean` | **不适用（false）** | doc-explicit |
| `secondEnd.*` | 第二端全端条件/深度/draft | `secondDirection`（仅 blind/throughAll；无 draft） | **不适用** | live-required |
| `draft.angleDeg/reverse` | 草图平面为中性面 | `draftAngleDeg/draftPullDirection`（部分组合） | **不适用** | live-required |
| `mergeScope` | 默认 Merge all；Add/Remove/Intersect 空则失败；New 无 | `mergeScope?: BodyRef[]`（0/1） | **不适用（New）** | doc-explicit |
| `tolerance` | Blind Precision/Type | **无 wire 对应** | **不适用** | live-required |
| `thin.thickness/midPlane` | Thin/Mid plane/T1/T2/Flip wall | `bodyType:"THIN"`+`thinThicknessMm/thinMidPlane`（T2 未实现） | **不适用** | live-required |

### 10.2a Onshape 语义规则摘要（全量参考；首切片只取子集）

> 来源：`docs/research/onshape-help-analysis/sections/ps-core.md` §4.2 与
> registry `onshapeSemantics`/`acceptance`。这些规则用于后续参数族，**不是
> 首切片验收**；首切片只实现 §0.2 的最小集合。

- **Profile/region**：Solid 可选面与草图区域，草图打开时自动接受草图并
  全选闭合区域及嵌套实体；Surface 选草图曲线；Thin 选面与草图区域。
  多选/多区域顺序敏感；面/profile imprint 是独立形态。
- **End condition**：`Blind` 指定深度（可带 Precision/Type 容差）；
  `Up to next`/`Up to face`/`Up to part` 要求被拉伸区域/实体**完全落在目标
  实体内**，找不到终止目标则失败；`Up to vertex` 到顶点或 Mate connector；
  `Through all` 穿过所有选定零件；up-to 类支持一/两个方向的 `Offset` 并可
  反向。
- **Boolean/merge 范围**：Result = `New`/`Add`/`Remove`/`Intersect`；
  Surface 仅 `New`/`Add`（Remove/Intersect “not available for surfaces”，
  NR-007 仍要求 live 确认组合矩阵）；默认 **Merge all**，取消后才出现
  Merge scope；**Add/Remove/Intersect 的 merge scope 为空 → 特征报错**；
  **New 没有 merge scope**；曲面只与曲面合并、零件只与零件合并；单个相交
  零件自动加入 merge scope，多个相交需显式选择或 Merge with all。
- **Direction/起始/对称/第二端**：Direction 可沿轴/线或 Mate connector Z 轴；
  Starting Offset 为 Blind 距离或 Entity（与草图平面平行的实体）并可反向；
  **Symmetric 仅 Blind 与 Through all**；Second end position 提供全部端条件、
  独立深度、独立 Draft（草图平面为中性面）和反向。
- **Thin**：`Mid plane` + `Thickness`，或 `Thickness 1/2` + `Flip wall`；
  Mid plane 数值与 T1/T2 独立但切换保留（当前 wire 的 T2/Flip wall 未实现）。
- **Draft**：以草图平面为中性面，输入角度，反向图标翻转（当前 wire 仅部分
  sketchId+blind 组合）。
- **失败**：up-to next/part 无终止几何；区域不完全在目标内；
  Add/Remove/Intersect 未设 merge scope；开放/退化轮廓；NR-007 未决组合
  不得猜测。

### 10.3 分支矩阵（首切片 vs 后续）

| 维度 | 首切片 | 后续参数族（不在本 AIRR） |
|---|---|---|
| creationType | Solid | Surface、Thin（受 NR-007/许可/契约差距约束） |
| operation | New | Add、Remove、Intersect（N-102；HITL/risk 重评） |
| endBound | Blind | Through all、Up to next、Up to face、Up to part、Up to vertex（upToPart 需补 wire） |
| profile | 1 个闭合 Region（v2 身份） | 多 Region、多草图、面/profile imprint、文本/曲线驱动 |
| direction | forward | backward、轴、Mate connector |
| start offset | 0 | Blind 距离/Entity/表达式 |
| symmetric | off | Blind/Through all 对称 |
| second end | off | 独立端条件/深度/draft |
| draft | off | 侧壁拔模/反向/表达式；第二端 draft |
| thin | off | Mid plane/T1/T2/Flip wall（许可/内核逐 API） |
| merge scope | 不适用（New） | Add/Remove/Intersect 的 merge all/显式 scope |
| tolerance | 不适用 | Blind Precision/Type |
| expressions | 不适用 | depth/start offset/draft/thin 表达式 |
| preview | manifest `preview:"none"`（首切片可先无预览） | Onshape 预览/滑块/失败可视化（需 live） |

### 10.4 输出/端口（首切片）

- 输出：**1 个 `main` 端口**，kind `body`，cardinality `one`，
  role `main`（generated manifest 已声明该形状；registry 仍 `ports:[]`，
  二者需对齐，OD-08）；
- `row.outputs[]` 与 port 1:1；`OutputRef` 的 `portId="main"`；
- 不声明 additional 端口；不启用多输出；`keep tools`/多 body 后续另议。

### 10.5 内核依赖（L5 映射）

| 工作项 | 内容 | 首切片作用 | 状态 |
|---|---|---|---|
| **N-101** | Primitive（block/cylinder/sphere/torus）+ wire/sheet 基础 | profile→body 的基础构造依赖 | 规划；能力以 **N-002/N-C1 kernel capability ledger** 为准；**N-101 任务属 N-C2** |
| **N-102** | Boolean unite/subtract/intersect | 首切片 New **不依赖**；Add/Remove/Intersect 后续依赖；若实现选择 sweep+unite 则成为依赖 | 规划；共面/相切用例待证 |
| **N-105** | Extrude（profile→body；端条件/thin/draft） | **首切片只取 Blind/New 子集**；全参数族后续 | 规划；首切片若走新 op，批准前置 **PR-05** 要求 **E1 ctest/op conformance + E2 真实 addon 握手（checked-in 2/39，exact-match）** |
| ACIS 家族 | Modeler：构造/扫掠/布尔/拓扑（`SPAswp`、`SPAbool`/`SPAintr`、`kern` 等，具体以 N-C1 census 为准） | 首切片几何 | Modeler 授权记录内（USE；工程口径，非 Legal 书面结论） |
| PSBRep op | 现有 39 op（0–38 保留）；新 op 39+ append-only；现有 sweep/boolean **候选**通道（具体 op id/参数以 native 基线与握手确认；**不预设 op 8/29 为事实**） | 由 N-105 决定复用或新增；**不预占 op id** | 未注册/未实现 |

- **许可处置**：首切片仅用授权记录覆盖内的 **3D ACIS Modeler** 构造/扫掠/
  布尔能力（USE；工程记录，不是 Legal 书面结论；Polyhedra 不在首切片路径）；
  `thin`/`draft`/`surface` 后续必须逐 API 进入 License Register；
  `ThickenSheet`（LG-6）等 blocked 能力不得以应用层近似替代；未授权能力
  fail-closed。
- **N-105 批准前置（OD-06 / PR-05，2026-12-12）**：在进入 S2 前必须二选一：
  (a) **复用现有 v1 extrude/sweep 通道**，引用既有 E1/E2 证据与已知限制；
  或 (b) **N-105 交付前不进入 S2**；若选 (b)，N-105 最低证据为 E1
  ctest/op conformance + E2 真实 addon 握手（2/39 checked-in baseline +
  exact-match），并补 native 负例（未授权 `blocked-license`、未知 op
  fail-closed）。当前两者均未完成，本文不选默认路径。
- **玄机几何内核**：不在首切片；ACIS 是当前受控基线；不写/不切换第二后端。
- **SAB/持久化**：SAB 只作内核交换格式；iModel/BIS 是平台事实源；
  不建第二模型库。

### 10.6 失败/警告/Undo/原子性

- 失败原子性：一次 FeatureOp 失败 = 零写；无半成功；
- Undo：在 §5.4.7 所选 v1 native `BriefcaseTxns` 层，一次插入/更新 = 一个
  用户可见 undo 项；service-side `insertFeature` undo 尚不完整（归
  B-014/B-018，不是 B-017），不得无条件宣称整次插入可 undo；
  preview/rebuild 不进 undo；
- 警告：不支持组合/歧义 Region/目标缺失必须显式诊断，不静默降级；
- 撤回：取消/失败不产生树行/body/几何；不产生“假成功 no-op”。

### 10.7 AI/HITL

- 首切片 New 为加料操作，manifest 当前 `risk:"safe"`、`hitl:"none"`；
  AI/Agent 仍必须复用 `commandId:"extrude"`/FeatureOp/EditTxn 与审计，
  不得另建 MCP 建模 API；
- 若启用 AI 写入口：建议至少 preview→确认→commit（HITL），即使 New
  非破坏性；`dslEligible:false` 保持，除非 manifest freeze 后另行批准；
- **Add/Remove/Intersect 后续必须重新评级 risk/HITL**（Remove/Intersect
  破坏性；Add 修改既有 body），不得沿用 `hitl:"none"`；
- MCP/Harness 共用同一事务/幂等/错误/receipt；服务器派生 actor。

---

## 11. 不宣称

- 不宣称本 AIRR 已实现、已测试、已接真栈、已产品启用；本文在 2026-12-12 前
  为 Draft / Proposed，Owner 已于 2026-12-12 批准（Owner Approved / 未实现）；
  正式 CCB/ARB 签收仍待，Owner 批准不关闭 PR-01..PR-08 中未满足的门；
- 不宣称 Extrude 任何参数族已 supported/full/1:1；`feature.extrude`
  仍是 `partial`，`full=0` 不变；
- 不宣称 `SKETCH_V2_FEATURE_CONSUME` 已在产品或测试栈开启；隔离测试栈
  开启仅为 §5.3.1 的计划/待执行姿态；
- 不宣称 F-2-01 live 已采集或 Owner 已签收 `blocked-evidence`；当前
  `not-collected`，批准前置 PR-02 未满足；
- 不宣称 service-side `insertFeature` undo 完整；首切片仅按 v1 native
  `BriefcaseTxns` 层验收（§5.4.7），缺口归 B-014/B-018（不是 B-017）；
- 不宣称 NR-007 已解决、Surface/Thin 组合已冻结、`upToPart` 已实现、
  `ExtrudeTarget` 已是运行时 DTO、manifest 已 freeze/enforce；
- 不宣称 `ExtrudeTarget`/`ExtrudeParams` 已对齐；该对齐是批准前置 PR-04，
  当前未决；在裁决前 `ExtrudeParams` 仍是唯一 wire DTO，manifest 保持
  shadow-draft；
- 不宣称 N-101/N-102/N-105 已完成，或任何未在 License Register 登记的
  API 已在授权范围内；N-105 的 ctest/op conformance/2-39 握手未执行；
- 不宣称 OD-01 获得 CCB/Registry Owner 签收；仅为文档口径关闭；
- 不宣称 G0/G1/G2/G3/Stage 1/Release 有任何变化：**G0 NO-GO、
  G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release**；
- 不宣称 W0 accepted、能力账本 full、会话隔离/ACL/账本/DR/多用户可用；
- 本文未运行测试/构建/真栈/发布命令，未 commit/push；私有事实只引用
  类别级结论；本修订只改本文件并新增
  `AIRR-EXTRUDE-BLOCKER-RESOLUTION-2026-12-12.md`，未修改产品代码/测试/
  配置/冻结记录。

---

## 12. 开放决策 / CCB / ARB 问题（末尾）

### 12.1 批准前置（Approval Prerequisites，2026-12-12 新增）

> 以下为“提交批准评审前必须关闭，或由 Owner 书面风险接受”的硬前置。
> 本文 2026-12-12 修订只给出建议裁决/默认姿态，**不构成关闭或签收**；
> 当前没有任何一项被本文宣告为已批准。完整解决记录见
> `docs/architecture/AIRR-EXTRUDE-BLOCKER-RESOLUTION-2026-12-12.md`。

| ID | 批准前置 | 对应 OD/评审 | 最迟关闭时点 | 建议裁决方 | 当前状态 |
|---|---|---|---|---|---|
| **PR-01** | **v2 消费 gate 姿态**：产品默认 `SKETCH_V2_FEATURE_CONSUME=off`；隔离测试栈显式 `on`；产品路径在 (a) canonical v2 / (b) 经批准的 legacy/兼容桥（产品兼容或 test-only 由批准决定）/ (c) blocked 中书面选一 | OD-02；BLK-01 | AIRR 批准前 | Owner/ARB（草图/后端 Owner） | 未决；产品 off 不变 |
| **PR-02** | **live 证据**：完成 F-2-01 live 采集 **或** Owner 书面签收 `blocked-evidence`（范围/不宣称 1:1/最迟关闭/责任人）；二者必居其一 | OD-14；BLK-02 | AIRR 批准前 | Owner + QA | **`not-collected`；未满足** |
| **PR-03** | **undo 验收层**：v1 native `BriefcaseTxns` + 现有 `insertFeature` 限制；service-side undo 归 B-014/B-018（不是 B-017）；A3 按所选层改写并标注限制 | OD-16；BLK-03 | AIRR 批准前 | ARB/后端 Owner | 文档建议已写入；正式确认待签 |
| **PR-04** | **manifest/`ExtrudeTarget` vs `ExtrudeParams`**：wire 唯一运行时 DTO = `ExtrudeParams`；`ExtrudeTarget` 仅为 registry/目标名或另立 ADR；manifest 保持 shadow-draft、不作运行时校验权威；manifest/form/AI 入口在 OD-03/OD-04 关闭前不启用/不宣称 | OD-03/OD-04；BLK-04/HIGH-03 | AIRR 批准前 | CCB + shared/Manifest Owner | 建议已写入；未决/未签 |
| **PR-05** | **内核路径与 N-105 验收**：二选一：(a) 复用现有 v1 extrude/sweep 通道（引既有 E1/E2 证据与已知限制）；(b) N-105 交付前不进入 S2。若选 (b)，N-105 最低证据 = E1 ctest/op conformance + E2 真实 addon 握手（checked-in 2/39 + exact-match）；op 8/29 为 TBD，不作事实 | OD-06；HIGH-02 | AIRR 批准前（S2 开工前） | ARB/内核 Owner（ADR） | 未决；N-105 未交付 |
| **PR-06** | **FeatureOp v1/v2**：首切片优先 v1 产品写路径；v2 信封 internal/test-only；若选 v2，需 CCB/ARB 与版本列车 | OD-09 | AIRR 批准前 | ARB/CCB | 建议 v1；未签 |
| **PR-07** | **入口依赖**：AIRR-Sketch 按 P-13 批准；S1 至少一个闭合 region 可被 B-142a 消费（或 legacy 桥按 PR-01 登记）；否则 S2 不得开工 | MED-01 | S2 开工前 | Owner/A0 | 部分：AIRR-Sketch Owner Approved（2026-12-12）/未实现；CCB/ARB 签收与 S1 闭合 region 证据仍未满足 |
| **PR-08** | **OD-01 记录**：family 口径文档层已更正（P-13 已按 F1 修正）；如需 Registry Owner/CCB 正式记录，另行登记 | OD-01；MED-02 | 批准前（如治理要求） | Registry Owner/CCB | 文档层已关闭；治理记录未签 |

**仍属实现/发布前（非批准前置）**：OD-05（NR-007 live 矩阵，参数族开放前）、
OD-07（ACIS per-API 许可矩阵，后续参数族前）、OD-08（端口/多输出契约细节）、
OD-10（canonical 投影 flag/证据）、OD-11（UI/预览范围）、OD-12（AI risk/
HITL）、OD-13（版本/冻结机械更新）、OD-15（legacy 归属/迁移边界）。

### 12.2 开放决策清单

| # | 决策/问题 | 建议裁决方 | 阻塞对象 | 批准前置？ |
|---|---|---|---|---|
| **OD-01（文档层已关闭）** | family 标签口径：registry/C-C0 为 `F1`；P-13 已按 F1 修正；interfaceId 维持唯一 `PartStudio/extrude`。**文档层关闭，不是 CCB/Registry Owner 签收** | Registry Owner / CCB（治理澄清） | 已关闭（文档层）；无阻塞 | 否（治理记录 PR-08） |
| **OD-02** | **首切片 profile 身份**：目标采用 `RegionRefV2`（ID-first）还是允许 legacy `sketchId+regions` 作为经批准的过渡桥（test-only 或产品兼容由批准决定）？若用桥，允许的最长存续期与隔离证据是什么？ | ARB（架构）+ 草图/后端 Owner | 首切片能否开工、身份/端口设计 | **是（PR-01）** |
| **OD-03** | **`ExtrudeTarget` vs `ExtrudeParams`**：registry 的 targetDto 名与 shared 实际 wire DTO 如何对齐？是否把 `ExtrudeTarget` 仅当规格名、以 `ExtrudeParams` 为唯一运行时契约？ | CCB + shared Owner | manifest/freeze/生成物 | **是（PR-04）** |
| **OD-04** | **manifest `extrude` 对齐与 freeze**：generated manifest 的 paramsSchema（creationType/profiles/...）与 wire `ExtrudeParams` 不同形，`frozen:false`、`paramVersion:0`；是否先做 manifest↔wire 对齐再 freeze/enforce？ | CCB/ARB + Manifest Owner | AI schema、表单、定义端口 | **是（PR-04）** |
| **OD-05** | **NR-007 何时 live 采集/冻结**：Surface/Thin × Result 组合限制未决；首切片规避≠解决。批准全参数族前是否必须完成 live 矩阵？ | CCB + Parity Owner | 后续 Surface/Thin/组合开放 | 否（实现/发布前） |
| **OD-06** | **内核路径**：首切片复用现有 sweep/boolean 候选通道（具体 op id/参数以 native 基线与握手确认；不预设 op 8/29），还是新立 N-105 语义 op？若新增，op id（39+）/opVersion/append-only 规则与 capability gate 是什么？ | ARB + 内核 Owner（ADR） | N-105、native 交付、后端接线 | **是（PR-05）** |
| **OD-07** | **ACIS API/License Register**：首切片所用 sweep/body/boolean API 家族是否全部在 Modeler 授权记录内？thin/draft/surface 后续的 per-API 授权矩阵何时完成？ | 内核 Owner + Legal（后续） | 许可门、后续参数族 | 否（实现前/后续参数族） |
| **OD-08** | **端口/输出**：首切片 `main` body one 是否就是唯一输出？`New` 的 body 身份/`bodySetId` 如何表达？后续 keep tools/multi-body 是否等 B-012 多输出 evaluator？ | ARB | 端口/OutputRef/读面 | 否（实现前） |
| **OD-09** | **FeatureOp v1 vs v2 信封**：首切片用 v1 FeatureOp（产品默认）还是等 B-010 v2 信封产品化？若用 v1，如何证明“不阻碍 v2/不形成第二写管道”？ | ARB/CCB | B-101 实现、幂等/receipt | **是（PR-06）** |
| **OD-10** | **canonical 投影**：首切片是否写 1.0.6 B-lite feature projection？若不写，读面/typed rows/端口证据如何取得？若写，flag/目标/失败零写如何验收？ | CCB + 后端 Owner | 1.0.6/1.92 读面证据 | 否（实现前） |
| **OD-11** | **UI/预览范围**：复用现有 Extrude 对话框做字段子集，还是做 test-only 最小 UI？manifest `preview:"none"` 是否意味着首切片不做几何预览？Onshape 预览/滑块待 live 后另行？ | ARB + 前端 Owner | E3 证据、用户体验 | 否（实现前） |
| **OD-12** | **AI risk/HITL**：首切片 New 是否仍要求 preview→确认（即使 manifest `hitl:"none"`）？Add/Remove/Intersect 的 risk/HITL 重评标准与 MCP 写启用时点？ | CCB/ARB + AI Owner | AI 工具 schema、审计 | 否（AI 入口开启前） |
| **OD-13** | **版本/冻结**：首切片若零 wire 变更是否保持 `interfaceVersion=1.92.0` 不 bump？manifest/definitionVersion 是否 bump？freeze/bundle 是否需同 PR 机械更新？ | CCB | 契约冻结、配对发布 | 否（实现/发布前） |
| **OD-14** | **证据门（2026-12-12 已裁决）**：F-2-01 live 采集是批准前置之一；批准前完成 live 采集或 Owner 签收 `blocked-evidence`，二者必居其一；当前 `not-collected`。DS oracle 自动化/许可/容差、E2 最低证据集与（启用 UI 时的）E3 要求、能力账本升级门槛仍开放 | QA + Owner/CCB | 批准条件、能力状态 | **是（PR-02；live 门）** |
| **OD-15** | **legacy 归属与迁移**：`extrude`/`faceExtrude` 都映射 `PartStudio/extrude`，`twistExtrude` 是独立类型；旧文档不重写、无回填——是否确认 `faceExtrude` 长期保留为独立 FeatureType/迁移源？ | ARB + 后端 Owner | 迁移/兼容边界 | 否（实现/迁移前） |
| **OD-16** | **service-side insertFeature undo（2026-12-12 已裁决）**：首切片按 v1 native `BriefcaseTxns` 验收；service-side undo 缺口归 B-014/B-018，**不是 B-017**；A3/证据必须标注限制 | ARB/后端 Owner | A3 undo 验收、发布门 | **是（PR-03；层选择）** |

**未决问题数量：15（OD-02..OD-16；OD-01 文档层已关闭）。其中 AIRR 批准
前置 6 项（PR-01..PR-06），S2 开工前置 1 项（PR-07），治理记录 1 项
（PR-08）；当前无一项获得正式关闭/签收。**

---

## 13. 2026-12-12 修订记录（评审阻塞项关闭映射）

> 本节只说明文档修订；不是批准、不是实现、不是证据。逐项解决记录见
> `docs/architecture/AIRR-EXTRUDE-BLOCKER-RESOLUTION-2026-12-12.md`。

| 评审项 | 修订位置 | 修订内容 |
|---|---|---|
| **BLK-01** | 文首修订注、§0.3、§1.2 A2/A4/A6、§3.1、§5.3/§5.3.1、§12.1 PR-01、§11 | 明确产品 `SKETCH_V2_FEATURE_CONSUME=off` 不变；隔离测试栈显式 `on`；产品路径选择列为批准前置；不宣称产品已开启 v2 |
| **BLK-02** | §1.3、§8.4、§12.1 PR-02、§12.2 OD-14、§11 | live 单一裁决：批准前 live 采集或 Owner 签收 `blocked-evidence`，二者必居其一；当前 `not-collected`；删除双重口径 |
| **BLK-03** | §1.2 A3/A4、§5.4.4/§5.4.7、§10.6、§12.1 PR-03、§12.2 OD-16、§11 | undo 验收层 = v1 native `BriefcaseTxns`；service-side 归 B-014/B-018（非 B-017）；记录限制与失败插入负例 |
| **BLK-04** | §7.1、§10.5、§12.1、§12.2 | 新增批准前置表；manifest/`ExtrudeTarget` vs `ExtrudeParams`、N-105 ctest/op conformance/2-39 握手列为前置；OD 逐项分类 |
| **§10.1 残留** | §10.1 | 删除“P-13 口头 S2 特征见 OD-01”，改为“P-13 已按 F1 修正；OD-01 文档层已关闭”（治理记录 PR-08） |
| **“已冻结/已批准/supported”表述** | 文首、§0.1、§3.1、§9、§10.5、§11 | 授权记录改为“授权记录内/工程口径，非 Legal 书面结论”；OD-01 标文档层关闭；不宣称任何接口冻结/批准/supported；Gate 快照逐字不变 |
