# 公共仓 v2-only 旧方案清理审计寄存器（2026-12-08）

> 状态：**Proposed cleanup register；不是批准、不是删除执行、不是实现授权、不是能力状态变更。**
> 本文件来自只读审计；除本文件外未修改任何代码/文档，未 commit/push。
> 依据：`docs/architecture/OWNER-DIRECTIVE-V2-ONLY-2026-12-08.md`、
> `docs/architecture/PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md`、
> `luban-cad/CLAUDE.md`、`docs/DEVELOPMENT-RULES.md`。
>
> **当前没有任何一项已清理、已删除、已 gate 或已迁移。** 所有动作均为建议；
> 破坏性动作必须另行走 AIRR/ADR、测试、HITL、回滚与证据门。
> **不改变**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；不改变 W0 accepted=0、不改变任何能力账本状态。
> 公共文档边界：本文件不写私有仓路径、密钥、native 证据或内部日志。

---

## 0. 审计范围、方法与边界

### 0.1 范围

- `luban-cad/packages/shared`：v1 sketch DTO、`SketchDefinitionV2`/`sketch-ir`、
  solver-neutral IR、v2 可写字段、RPC 契约、agent 工具族白名单。
- `luban-cad/apps/web`：part-studio 草图工具/ribbon/capabilities/画布会话/特征树/
  对话框、v1/v2 写门与读面。
- `luban-cad/packages/editor`：vendored SketchTools 与第一方建模工具注册。
- `luban-cad/packages/viewer`：工具注册表、草图装饰件、选择投影。
- `docs/`：v1-only ADR/AIRR/计划、状态文档、能力账本、冻结矩阵、索引。

### 0.2 方法

- 只读静态审计：`file:line` 引用 + 调用点/注册点/测试引用检查。
- 判定口径按 Owner 指令 §2：A dead / B duplicate / C legacy-needed /
  D wrong-route / E docs。
- 不以“看起来旧”作为删除依据；C/D 项默认保持可用，只做标记、冻结扩展、
  重定向或等待 v2 对等 + 迁移 + 回滚。
- 引用测试只证明“当前有测试使用/行为被钉住”，不证明能力 full 或证据 accepted。

### 0.3 不包含

- 不删除 ADR/AIRR/证据/历史记录；不删除图片、原生证据、私有仓材料。
- 不执行产品代码删除；不放宽任何 validator/测试断言；不翻转 capability。
- 不把本寄存器当作 v2 实现计划或 K10/C13/Slot 的实现授权。

### 0.4 路径缩写

表中 `.../` 统一指 `luban-cad/apps/web/src/modules/part-studio/`；
`packages/...` 是 `luban-cad/packages/...` 的省略；`docs/...` 为仓库根相对路径。
`file:line` 均以 2026-12-08 工作树为准；执行清理前必须重新核对行号。

---

## 1. 审计结果总览

| 类别 | 含义 | 本寄存器项数 |
|---|---|---:|
| A dead | 无产品引用、无注册、仅遗留兼容壳 | 2 |
| B duplicate | 同一能力存在第二套工具/注册/入口 | 3 |
| C legacy-needed | 当前产品仍依赖 v1，必须保持可用 | 5 |
| D wrong-route | v1 捷径/独立副本/伪 full/与 v2 决策冲突 | 8 |
| E docs | 过期/错误方案文档、注释、状态口径 | 15 |
| **合计** | — | **33** |

> 说明：同一事实可能同时具备 C（当前必须保留）与 D（不得继续扩展）属性。
> 表中以主要动作归类，避免把“保留可用”误读为“批准 v2 路线”。

---

## 2. 清理寄存器（Proposed；未执行）

### 2.1 A dead（低风险候选）

| ID | 类别 | file:line | 现状 | v2 正确路线 | 建议动作 | 依赖/风险 | 所需测试/HITL |
|---|---|---|---|---|---|---|---|
| A-01 | A dead | `luban-cad/apps/web/src/modules/part-studio/ribbon/sketch-tools.ts:89`；`.../ribbon/Ribbon.tsx:52,121` | `SKETCH_PLACEHOLDER_IDS` 为空 `Set`，唯一作用是 `activate()` 早退；注释称保留兼容引用；测试 `sketch-mirror-logic.test.ts:101` 引用该集合 | 未实现入口统一由 capability gating 处理，不再保留第二套“空占位”门 | delete（删除空集合与早退分支；同步测试） | 低：无产品行为；唯一引用是 Ribbon 早退与测试。需确认无外部 import | web 单测 + `tsc` + lint；普通 PR 评审（非破坏性数据） |
| A-02 | A dead（审计 API） | `.../internal/capabilities.ts:27-30,257-259`；`.../part-studio/index.ts:20,23`；`.../test/capabilities.test.ts:131-167` | `CAPABILITY_SCOPE_NOTES`/`capabilityScopeNoteOf` 明确注释“当前没有 UI 消费方”；仅测试引用 | capability 作用域注记应由统一的 capability descriptor/projection 消费，并出现在 UI 诚实提示中（ADR Draft） | keep（作为审计登记）或 wire（接入 UI）；暂不 delete | 中：删除会丢失 cPlane/sketchSlot 限制记录；接入 UI 需 capability 设计 | capabilities 单测；若接 UI，加组件测试；无 HITL |

### 2.2 B duplicate（重复实现/入口）

| ID | 类别 | file:line | 现状 | v2 正确路线 | 建议动作 | 依赖/风险 | 所需测试/HITL |
|---|---|---|---|---|---|---|---|
| B-01 | B duplicate | `luban-cad/packages/editor/frontend/src/SketchTools.ts:707,795,1296,1548,1634,1810`；`.../editor-frontend.ts:14`；`.../EditTool.ts:107-109`；`packages/viewer/src/tools/register-edit-tools.ts:117-121,146-148` | 6 个 vendored 草图工具（CreateLineString/CreateArc/CreateCircle/CreateEllipse/CreateRectangle/CreateBCurve）仍导出，且 `EditTools.initialize()` 默认注册；产品通过 `{ registerSketchTools: false }` 关闭，但任何漏传该选项的调用方都会复活第二套草图工具族 | 产品草图创建唯一族为 app `Sketch.*`（当前 v1 legacy；v2 目标族另按 v2 工具实现）。editor 不应默认注册草图族 | gate（现状已关闭）+ deprecate；建议改为 opt-in（默认 false）或在 editor API/上游同步 AIRR 后删除 | 中-高：vendored editor 与上游 subtree 同步；默认值改动影响所有 editor 消费方；误复活会造成双实现/双数据路径 | viewer `register-edit-tools.test.ts`（已钉 false）；editor build/单测；真栈工具清单负例；HITL（editor API 变更） |
| B-02 | B duplicate | `.../tools/sketch/SketchAddDimensionTool.ts:247-267,275-282`；`.../PartStudioPage.tsx:1218-1220`；`.../ribbon/sketch-tools.ts:157`；`packages/shared/src/modeling/agent.ts:261-264`；`.../ribbon/ribbon-registry.ts:484-486` | 旧三工具 `Sketch.Dimension.Distance/Radius/Length` 仍注册并被 Agent 白名单接受；ribbon 只暴露统一 `Sketch.Dimension`（`SketchDimensionTool`）。同一能力存在新旧两套 toolId/生命周期 | 一个尺寸工具族；旧 toolId 仅作为历史入口兼容，Agent 映射迁移到统一族后再移除 | deprecate（标记 legacy；从 icon map/Agent 白名单逐步移除）；暂不删除类与历史测试 | 中：`agent.ts` 是 shared 契约（P0-07），变更需版本列车；历史入口/测试仍依赖 | web 尺寸工具单测；shared agent 契约测试；真栈统一尺寸 e2e；HITL（契约变更） |
| B-03 | B duplicate（命令语义分叉） | `.../ribbon/Ribbon.tsx:258-285`；`packages/viewer/src/tools/register-edit-tools.ts:161-173`；`packages/shared/src/modeling/agent.ts:236-238`；`.../ribbon/ribbon-registry.ts:635-656` | `MirrorElements`/`LinearPattern`/`CircularPattern` 同一 toolId 在 UI 被特例改道 FeatureDialog（参数化 FeatureOp），在 Agent 白名单/工具注册表仍指向 editor 直改工具；同一 ID 因调用方不同产生不同语义 | 单一命令权威：产品入口走参数化 FeatureOp；直改只作为显式“直接编辑”能力，使用不冲突的入口/toolId（P0-05 允许直改，但不得同 ID 双语义） | gate/redirect（先定义命令权威；Agent 路由到 FeatureOp 或改直改 toolId；不盲目删除直改管道） | 高：涉及 Agent/UI 一致性、P0-05 直改边界与 shared 契约；Ribbon/注册表测试多 | Ribbon/Agent 契约测试；两条路径真栈 e2e；HITL + AIRR（命令/Agent 语义变更） |

### 2.3 C legacy-needed（当前产品依赖，必须保留）

| ID | 类别 | file:line | 现状 | v2 正确路线 | 建议动作 | 依赖/风险 | 所需测试/HITL |
|---|---|---|---|---|---|---|---|
| C-01 | C legacy-needed | `.../hooks/useSketchSystem.ts:576-621`；`packages/shared/src/opDsl.ts:70,148-153`；`docs/architecture/EXCEPTIONS.md:14`（X-05） | 所有现有草图工具经 `applyUpdate` 提交 wholesale `updateSketch`；整体覆写非 invertible，登记为 P0-10 X-05（失效 2026-12-31）；产品仍完全依赖 | `applyV2Edit`/`applySketchEdit` 的逐 op 批次；v1 行保持双读/兼容写，直到 v2 UI/显示/求解/output/undo 对等 + 迁移 + 回滚 | keep + deprecate；冻结新增 v1 能力；按 v2 对等进度迁移 | 高：X-05 到期；数据覆盖/undo 缺口；v2 草图 UI 尚未接线 | v1 回归 + v2 对等用例 + undo/冷开真栈；退役前 HITL |
| C-02 | C legacy-needed | `.../hooks/useSketchSystem.ts:625-655`；`.../internal/sketch-dimension-value.ts:26`；`.../internal/sketch-dimension-expression.ts:14` | `updateSketchConstraint` 与尺寸白名单（含 `slotWidth`）仍是尺寸编辑唯一产品通道 | v2 `updateConstraintDimension` 批次在 v2 尺寸 UI 就绪后接管；v1 保持兼容 | keep + deprecate；不新增 v1 尺寸种类 | 中：v2 尺寸 UI/求解未接；旧库/旧测试依赖 | v1 尺寸回归；v2 尺寸对等；真栈改值/undo/冷开；退役 HITL |
| C-03 | C legacy-needed | `packages/shared/src/rpc/LubanFeatureRpcInterface.ts:1530-1555,1595-1599` | v1 `SketchDto`/`SketchConstraintDto.kind`（含 `mirror`/`slotWidth`）与可选 `paramsVersion` 仍是 legacy 文档/API 形态；RPC `1.89.0` | `SketchDefinitionV2`（`paramsVersion:2`）为唯一新写设计；v1 只读/兼容；不得新增 v1 DTO kind | keep（legacy 契约）+ freeze（不再 additive 新 v1 kind；如需变更走迁移/版本列车） | 高：契约版本/双端发布；旧客户端 fail-closed；schema/迁移 fixture | shared 契约/冻结/bundle；旧 fixture 双读；配对发布测试；HITL + AIRR |
| C-04 | C legacy-needed | `.../internal/capabilities.ts:92`；`packages/shared/src/modeling/agent.ts:284`；`.../tools/sketch/SketchPierceTool.ts`；`.../internal/sketch-use.ts` | v1 外部引用/Pierce/Use 工具为 full；v2 external binding 尚无写/显示通道 | v2 external binding/readiness 按 ADR 冻结后实现；v1 保持兼容 | keep；补 scope note；冻结新 v1 external 语义 | 中：v2 external refs 缺；旧工具/证据仍产品依赖 | v1 Pierce/Use e2e；v2 external 对等/失败零写；HITL（能力口径） |
| C-05 | C legacy-needed | `.../internal/sketch-curves.ts:118-160`；`packages/viewer/src/viewport/decorations/sketch-curves-decoration.ts`；`.../sketch-constraint-glyphs-decoration.ts`；`.../sketch-dimensions-decoration.ts` | 草图显示/控制点/约束 glyph/尺寸装饰只消费 v1 DTO 的 line/circle/arc/spline/point；v2 设计无曲线显示/拾取 | v2 设计曲线/控制点/约束显示与拾取由严格解析的 v2 design 驱动；不得把 v2 坐标塞回 v1 DTO | redirect（新显示工作只做 v2 通道）；v1 显示保留到 v2 对等 | 中：v2 显示缺失阻塞 C13/K10 UI；装饰件不得成为拾取/事实源 | viewer/web 显示单测；真栈 v2 显示/拾取；不得 jsdom-only 宣称 |

### 2.4 D wrong-route（v1 捷径/独立副本/伪 full）

| ID | 类别 | file:line | 现状 | v2 正确路线 | 建议动作 | 依赖/风险 | 所需测试/HITL |
|---|---|---|---|---|---|---|---|
| D-01 | D wrong-route | `.../tools/sketch/SketchSlotTool.ts:25,172,185-188,520-524`；`.../tools/sketch/sketch-slot-logic.ts:34,47-59,766-768,996-997`；`packages/shared/src/rpc/LubanFeatureRpcInterface.ts:1542,1550-1553` | `Sketch.Slot` 为 full；一次 `updateSketch` 写入独立几何副本，并用 v1 `slotWidth`（concentric/ring）驱动宽度。ADR 已定 Slot 是参数化 relation、禁止独立副本（D-R1/D-R3/R-01..R-03） | v2 `SketchEditRelation kind:"slot"` + 宽度 binding；生成实体 relation-owned + 稳定实例 ID + skip；v1 `slotWidth` 只读兼容、不自动迁移 | deprecate + gate（保持工具可用但标 legacy；冻结新 v1 Slot 子域）；等 v2 relation 对等后迁移 | 高：产品依赖、能力 full、ledger 却 partial；现在创建的副本不会自动转 relation（R-12）；`slotWidth` 仍在 v1 DTO | v1 槽 e2e 保持；v2 SK-C21 证据 + relation/schema/undo/冷开；退役/翻转 HITL + CCB |
| D-02 | D wrong-route | `.../tools/sketch/SketchMirrorTool.ts:14-15,260-262`；`.../tools/sketch/sketch-mirror-logic.ts:9-14`；`packages/shared/src/rpc/LubanFeatureRpcInterface.ts:1542` | 草图镜像生成独立实体副本 + v1 `mirror` 约束（点/线/弧/样条对称），不是 relation；改 seed 不传播 | v2 `SketchMirrorRelation`（relation-owned、稳定 ID、skip）；镜像线为草图实体或外部 PersistentRef；禁止独立几何副本 | deprecate + gate（冻结新 v1 镜像语义；保留工具到 v2 对等） | 高：ADR R-03/R-07；旧副本不自动迁移；Agent 白名单仍暴露 `Sketch.Mirror` | v1 镜像测试保持；v2 SK-E07 证据 + relation migration/undo/冷开；HITL |
| D-03 | D wrong-route | `.../components/SketchPatternGizmo.tsx:5-11,44-49`；`.../internal/sketch-pattern.ts:11-14`；`.../ribbon/sketch-tools.ts:144-151`；`.../components/PartStudioCanvas.tsx:1013-1024` | 草图线性/环形阵列与变换为 canvas gizmo，实例是独立几何副本（文件自述“改动不联动”）；capability 仅用通用 `sketch` full，无单独账本/作用域注记 | v2 `editRelations`（linearPattern/circularPattern/mirror/transform）+ 实例账本 + 稳定 ID + skip；预览/提交/undo 同一关系模型 | deprecate + gate（冻结新 v1 阵列/变换子域；保留到 v2 relation 对等） | 高：ADR R-03/R-06/R-08；旧副本不可自动转 relation；能力口径不清 | v1 阵列/变换 e2e 保持；v2 SK-E08/E09 证据 + relation/ID/skip/undo/冷开；HITL + CCB |
| D-04 | D wrong-route（伪 full） | `.../internal/capabilities.ts:82,243-254`；`docs/parity/capability-ledger.json:2068`；`.../internal/capabilities.ts:27-30` | `sketchSlot: 'full'`，但实现是 v1 独立副本；`CAPABILITY_SCOPE_NOTES.sketchSlot` 无 UI 消费；ledger 同一能力却是 `partial`。草图案阵列/镜像/变换挂在通用 `sketch` full 下，无可单独 gating 的 capability 键 | capability 以能力账本/descriptor 投影为准：legacy 近似必须标 partial/限制，不得以 full 暗示关系语义；v2 对等后再翻 full | gate/deprecate（先修正口径与可见 scope note；不要静默翻 full；暂不删功能） | 中-高：涉及用户预期/CCB；不能以“清理”为由移除仍可用功能；ledger 是公开状态文档 | capabilities/ledger 一致性测试；UI scope note 测试；真栈负例；HITL + CCB（能力口径） |
| D-05 | D wrong-route（v1-only 显示路径） | `.../internal/sketch-curves.ts:118-160`；`.../components/SketchV2DesignReadout.tsx:5-10`；`.../internal/sketch-v2-readsurface.ts:92-105`；`.../components/PartStudioCanvas.tsx:1692-1700` | v2 设计只有实体/约束计数只读读数；曲线/控制点/约束 glyph/拾取仍只走 v1 DTO。C13/K10 计划明确要求 v2 显示/拾取前置，但当前不存在 | v2 设计曲线/顶点/约束的显示与拾取由严格 v2 design 驱动；禁止用 v1 DTO/legacy 写 conic/normal；不得伪造显示 | redirect（新显示/拾取只做 v2；v1 显示保留）；在 v2 显示完成前不启用 v2 工具 | 高：阻塞 C13-W1/K10-V2；若无显示就启用会“写入不可见” | viewer/web 单测 + 真栈 v2 显示/拾取；HITL（UI 启用） |
| D-06 | D wrong-route（休眠写路径） | `.../hooks/useSketchSystem.ts:484-574,673`；`.../internal/sketch-v2-editor.ts:5-28`；`.../tree/FeatureTree.tsx:358-366` | `applyV2Edit` 已实现并有单测（off/shadow/enforce、三基点、idMap），但无任何产品工具/UI 消费；v2 草图行被 FeatureTree 严格禁止进入 legacy 编辑（正确），因此 v2 草图当前不可写 | v2 工具在 v2 显示/拾取 + backend 求解/output 就绪后，统一消费 `applyV2Edit`；不得回退 legacy `updateSketch` | keep（default off）+ gate（工具不注册/不暴露）；禁止假启用 | 中：路径存在但未接线，误接会绕过显示/求解门；测试仅单测/jsdom | web 单测保持；启用前真栈 v2 工具 e2e（显示→写→undo→冷开）；CCB |
| D-07 | D wrong-route（写门风险） | `.../internal/sketch-v2-readsurface.ts:230-237`；`.../hooks/useSketchSystem.ts:576-609` | `evaluateSketchV2LegacyWriteGate` 在 `VITE_SKETCH_V2_MODE=off` 时返回 `legacy`；`applyUpdate` 不检查当前行 `SketchDto.paramsVersion`。若 off 模式下读面仍返回 v2 行，公共仓没有本地证据证明 legacy `updateSketch` 会被后端 fail-closed | v2 行在任何模式下都不得经 legacy `updateSketch` 写；web 门应独立于 feature flag（或至少以 `paramsVersion:2` 阻断），后端必须权威 fail-closed | gate（先加失败测试；必要时使门与模式无关；不得只依赖后端） | 高：若后端未拒收，存在 legacy 整体覆写 v2 设计的风险；跨仓契约需配对测试 | 真栈/隔离栈：off 模式 v2 行 `updateSketch` 零写 + `updateSketchConstraint` 零写 + 冷开；contract/backend 配对；HITL |
| D-08 | D wrong-route（Agent 旧入口） | `packages/shared/src/modeling/agent.ts:261-264,271-272` | Agent 工具族白名单仍包含 `Sketch.Slot`、`Sketch.Mirror` 与旧尺寸 trio；Agent 可继续创建 v1 独立副本数据。UI 的 pattern/mirror 入口已改道 FeatureDialog，但 Agent 白名单仍描述直改工具 | Agent 只复用 v2 对等后的工具/FeatureOp；旧 toolId 标 deprecated 并从白名单迁移；不得新增 v1 独立副本 Agent 路由 | gate/deprecate（冻结新增 Agent 路由；迁移/移除旧 ID 走 shared 契约） | 高：shared 契约（P0-07）+ Agent 行为；旧入口仍有历史兼容要求 | shared agent 契约测试；Agent 调用真栈/回放负例；HITL（契约变更） |

### 2.5 E docs（过期/错误方案文档、注释、状态口径）

| ID | 类别 | file:line | 现状 | v2 正确路线 | 建议动作 | 依赖/风险 | 所需测试/HITL |
|---|---|---|---|---|---|---|---|
| E-01 | E docs | `docs/adr/0022-sketch-symmetric-slot.md:3-8,59-60` | Accepted v1 ADR；把 Slot 定义为“链式偏移、不新增实体类型、一次 updateSketch 写入独立轮廓” | Slot 的 v2 方向已由 `ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT` 改为 relation；v1 仅 legacy 只读/兼容 | keep（ADR 不删）+ 增加“v1 legacy；新写由 v2 relation ADR 取代”状态横幅 | 低：只改文档注记；不得改写历史结论或删除证据 | 引用检查；文档索引/状态评审；无 HITL（非破坏性） |
| E-02 | E docs | `docs/adr/0023-sketch-slot-width.md:3-4,27` | Accepted v1 ADR；定义 `SketchConstraintDto.kind:"slotWidth"` | v2 Slot width binding 由 relation ADR 定义；v1 `slotWidth` 只读兼容，不扩新语义 | keep + 增加 legacy/只读兼容横幅 | 低：同上；`slotWidth` 仍被产品依赖，文档不得暗示可删除 | 引用检查；与 D-01 同步 |
| E-03 | E docs | `docs/superpowers/specs/2026-11-12-sketch-linear-pattern-airr.md:4,35` | AIRR 标记“已实现”，实现方式为一次 `updateSketch` 提交独立副本 | v2 目标为 relation-owned pattern；该 AIRR 只作为 v1 历史证据 | keep + 增加“v1 legacy；v2 relation 取代”横幅 | 低：AIRR 不删；不得把旧 AIRR 当 v2 规格 | 引用检查；D-03 同步 |
| E-04 | E docs | `docs/superpowers/specs/2026-11-20-slot-width-constraint-airr.md:3` | AIRR 标记 Accepted v1 `slotWidth` 实现 | v2 宽度 binding 由 relation ADR 定义；v1 证据保留 | keep + 增加 legacy 横幅 | 低：同上 | 引用检查；D-01 同步 |
| E-05 | E docs（代码注释） | `.../internal/capabilities.ts:69-72,214-222`；`.../test/capabilities.test.ts:71` | 注释仍写“conic 实体/求解器未实现”；shared v2 已新增 conic kind（default off），backend 求解/显示仍未接 | 注释应写“v2 conic schema 已存在且 default off；backend 求解/显示/证据 pending” | deprecate（更新注释；不改变 capability gated） | 低：纯注释；不得把 gated 写成 full | web 单测/lint；无 HITL |
| E-06 | E docs（代码注释） | `.../tree/FeatureTree.tsx:358-361`；`.../dialogs/FeatureDialog.tsx:504-508,776-777,4458-4459` | 注释仍称“web 尚未接线 v2 写/编辑”；实际 R2-WEB-WRITE 三态门与 `evaluateRpcV2EditGate` 已在 enforce/shadow 下接线（sketch 行仍严格禁 legacy） | 注释应区分“v2 feature 写已接线（三态默认 off）”与“v2 草图 UI 未接线”；不得误导为第二套写路径 | deprecate（更新注释；不改行为） | 低：纯注释；易与 D-06 混淆 | web 单测/lint；无 HITL |
| E-07 | E docs（状态矛盾） | `docs/architecture/PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md:93-94,408-409` | 同一文件一处称“5 份 ADR 全部 DRAFT”，另一处称“Conic/Slot 与 Continuity Gate 条件批准、3 份 Draft” | 以 ADR 文件实际状态为准做单向事实源；不夸大/不缩小批准状态 | deprecate（修正状态段落；不改 Gate/实现） | 低：文档一致性；避免评审误读 | 文档引用/状态检查；无 HITL |
| E-08 | E docs（冻结矩阵滞后） | `docs/architecture/INTERFACE-FREEZE-MATRIX.md:29` | 仍写 sketch v2 “shared-only、default-off、未接 backend/web/真栈/未发布”；与公开代码/隔离栈 e2e 证据不一致（“未发布”仍为真，其余需拆分） | 拆成契约/后端/web/真栈/发布五个独立状态；以证据文件为准 | deprecate（状态校正；不改变冻结结论） | 低：已被 Master Plan 登记（P1-CO-FREEZE-MATRIX-189）；只读审计 | 文档引用检查；无 HITL |
| E-09 | E docs（状态滞后） | `docs/architecture/AG1-RPC-V2-WRITE-STATUS-2026-12-07.md:39` | 仍写“operation groups 与 sketch v2 持久化仍拒绝/未做”；需区分 v2 成员组未接与组能力不存在 | 按当前代码/证据拆状态；不把“组机制已存在”误写为“已产品启用” | deprecate（状态校正） | 低：已被 Master Plan 登记（P1-CO-RPC-STATUS-OPGROUP） | 文档引用检查；无 HITL |
| E-10 | E docs（能力账本口径差） | `docs/parity/capability-ledger.json:2068`；`.../internal/capabilities.ts:82` | ledger 对 `ui.sketchSlot` 标 `partial`，web capability 却是 `full`；两者对同一能力不一致 | 以代码/证据实测统一口径；legacy 独立副本不得标 full 关系语义 | gate/deprecate（先统一状态/注记，再谈 gating；不删功能） | 中：能力口径影响用户/CCB；需与 D-01/D-04 一起处理 | capabilities/ledger 一致性测试；HITL + CCB（能力口径） |
| E-11 | E docs（能力账本滞后） | `docs/parity/capability-ledger.json:1879,2027`；`docs/parity/CAPABILITY-LEDGER.md:114,122` | conic/normal 仍写“未实现（诚实 gated）”；shared 已有 conic v2 kind 与 normal 目标策略（default off，未求解/未显示） | 区分“shared 契约 default off”与“产品未实现”；保持 gated，不夸大 | deprecate（更新 missing/scope note） | 低-中：不得把 default off 写成 full | ledger 生成/校验（若生成物）；无 HITL |
| E-12 | E docs（计数滞后） | `docs/architecture/PHASE-1A-REUSE-AND-IMPACT-MAP-2026-12-08.md:386` | 仍写“shared 13 kinds”；实际 `SKETCH_ENTITY_KINDS` 已 14（含 conic）；同段 web 尺寸描述仍是旧三工具 | 以 `sketch-ir.ts` 实际常量更新计数与实现清单（统一尺寸工具已存在） | deprecate（更新审计快照） | 低：文档计数；不改变结论 | 文档引用检查；无 HITL |
| E-13 | E docs（过期设计稿） | `docs/SKETCH-CONSTRAINT-WORKFLOW.md:3`；`docs/README.md:486` | 2026-04 设计稿仍被索引为“草图约束工作流程（设计稿）”；正文含 MongoDB/SolveSpace WASM 等已废弃技术路线 | 当前路线为 v2 solver-neutral/绳墨边界；该文只作历史，不应作为实现规范 | archive（移入 HISTORY 或加“已废弃/仅历史”横幅；不删文件） | 低：索引/引用检查；不影响代码 | 文档引用检查；无 HITL |
| E-14 | E docs（包分析过期） | `luban-cad/packages/editor/EDITOR_MODULE_ANALYSIS.md:33,62,340,368` | 文档称 `EditTools.initialize()` 注册 SketchTools；产品实际传 `{registerSketchTools:false}`，vendored 六件不注册 | 文档应写明“upstream 默认 true；玄镜CAD 产品显式 false；产品唯一族 app Sketch.*” | deprecate（更新包分析；不改变代码） | 低：纯文档 | 文档引用检查；无 HITL |
| E-15 | E docs（公私边界） | `docs/parity/capability-ledger.json:2077`（代表项） | 公开能力账本 `backendRef` 写入私有后端具体实现模块/文件类名（求解/归一化/求解器实现细节） | 公共文档只写“私有后端（仓外）能力类别/状态”，不写具体私有文件/模块名 | archive（脱敏改写；保持能力语义与证据指针） | 中：公开仓 P0-07 边界；若为生成物需改生成器/源数据 | 公共仓路径/敏感标识扫描；文档评审；无 HITL（脱敏） |

---

## 3. 优先清理清单（低风险，可先做）

> 以下仍是 Proposed；执行前需普通 PR 评审与测试。不得顺手做 D/C 项删除。

1. **A-01**：删除空 `SKETCH_PLACEHOLDER_IDS` 与 Ribbon 早退分支，更新唯一引用测试。
   - 理由：无产品行为、无数据风险。
2. **E-05 / E-06 / E-14**：更新 stale 代码注释与 editor 包分析：
   - conic 注释改为“v2 schema default off；求解/显示/证据 pending”；
   - FeatureTree/FeatureDialog 区分为“v2 feature 写三态已接线”与“v2 草图 UI 未接线”；
   - editor 文档写明产品 opt-out。
3. **E-07 / E-08 / E-09 / E-10 / E-11 / E-12**：做一次只读“状态对账”文档 PR：
   - ADR 状态、冻结矩阵、AG1 RPC 状态、能力账本 sketchSlot/conic/normal、复用图计数；
   - 只改状态/注记，不翻转能力、不改 Gate。
4. **E-01..E-04**：给 v1 ADR/AIRR 加“legacy v1；新写由 v2 relation/schema ADR 取代”横幅；
   - 保留文件与历史结论，不删除、不改写证据。
5. **D-07（先测试，不先改行为）**：增加 v2 行在 `VITE_SKETCH_V2_MODE=off` 下的零写测试：
   - 若后端/契约不能证明 fail-closed，先阻断该路径（web 门与模式解耦）再继续 v2 功能；
   - 该项是安全前置，不涉及删除。

---

## 4. 必须等待 v2 对等/迁移的清单

| 项 | 等待条件 | 原因 |
|---|---|---|
| C-01 v1 `updateSketch` wholesale 写路径退役 | v2 草图 UI + 显示/拾取 + 求解/output + 一次 undo + 冷开 + 迁移/回滚 + CCB | 当前产品唯一草图写路径；X-05 未关闭 |
| C-02 `updateSketchConstraint` v1 尺寸路径退役 | v2 尺寸编辑 UI + v2 constraint/dimension 求解 + undo/冷开 | v2 尺寸编辑未接线 |
| C-03 v1 `SketchDto`/`SketchConstraintDto` kind 收缩/迁移 | v2 双读/迁移 fixture + 旧客户端 fail-closed + 配对发布 | v1 文档仍存在，不能无证据删除 |
| D-01 v1 Slot 工具/`slotWidth` 退役 | v2 Slot relation schema/实现 + SK-C21 evidence + width binding + 迁移/回滚 | Slot 当前 full 且产品依赖；ADR 禁止独立副本 |
| D-02 v1 Sketch Mirror 退役 | v2 Mirror relation + SK-E07 + 稳定 ID/skip + 迁移 | v1 `mirror` 约束/副本是独立副本 |
| D-03 v1 Sketch Pattern/Transform 退役 | v2 editRelations + SK-E08/E09 + 实例账本 + 迁移 | v1 副本“改动不联动” |
| D-04 capability 口径修正/翻转 | v2 实现 + 证据 + CCB；先做 scope note/ledger 一致性 | 不能把 legacy 副本标 full 关系语义 |
| D-05 v2 曲线显示/拾取 | v2 design 严格解析 + 显示/拾取 + 真栈证据 | 无显示就启用 v2 工具会产生不可见写 |
| D-06 v2 草图 UI 接线 | D-05 + backend solver/output + D-07 安全门 + CCB | `applyV2Edit` 目前仅单测 |
| D-08 Agent 白名单迁移 | v2 工具/FeatureOp 对等 + shared 契约版本列车 | `agent.ts` 是 shared 契约 |
| B-01 editor vendored SketchTools 删除/默认值修改 | editor API/上游同步 AIRR + 真栈工具清单证据 | vendored 包与上游 subtree 同步 |
| B-03 命令权威统一 | AIRR/ADR（Agent/UI/直改边界）+ 契约测试 | 同 toolId 双语义，不能凭清理直接改 |
| A-02 scope note UI 接线 | capability descriptor/projection ADR/实现 | 当前无 UI 消费方 |

---

## 5. 经审计未发现违规的护栏（防止误清理）

### 5.1 v1 normal / conic 捷径

- **未发现新增 v1 normal DTO**：v1 `SketchConstraintDto.kind` 无 `normal`
  （`packages/shared/src/rpc/LubanFeatureRpcInterface.ts:1542`）；Owner 2026-12-08
  已选择 K10 v2 路线，不做 v1 DTO normal。
- **v1 不接受 conic**：`sketch-ir.ts:3515-3523` 对 `paramsVersion:1` 的 conic 以
  `sketch/unsupported-legacy-kind` 拒绝；conic 只在 v2 kind 集合
  （`sketch-ir.ts:337-352`）与 v2 可写白名单（`rpc/v2-fields.ts:607-616`）。
- **v2 normal 只有目标策略**：`MANUAL_CONSTRAINT_KINDS` 含 `normal`
  （`sketch-ir.ts:893-910`），但没有 v1 DTO normal、没有求解器支持；保持 gated 正确。
- 结论：这两类“v1 捷径”当前无代码违规；后续不得以“K10/C13 最小切片”为由新增。

### 5.2 选择/undo/预览/渲染权威

- **选择**：唯一产品权威为 `store.canvas.selection`；`connection.selectionSet` 仅在
  `internal/selection-authority.ts:6-20,100-131` 单向投影。审计未发现第二套选择写入路径。
- **Undo**：产品走 `useUndoRedo`/`BriefcaseTxns`（`hooks/useUndoRedo.ts`），未发现复活
  `UndoManager` 的路径。`shared/src/modeling/direct-edit.ts`、`naming-service.ts` 内部
  undo 栈是模型/身份契约的纯参考实现，不是 UI undo 权威。
- **预览/渲染**：草图预览/装饰走 iTwin dynamics/decorations；未发现第二套渲染平台。
  v2 显示缺失是“尚未实现”（D-05），不是第二权威。
- 结论：本轮不推翻现有 X-02/X-03 关闭结论；任何 v2 新工具也不得建立第二权威。

### 5.3 未注册工具

- `apps/web/src/modules/part-studio/tools/` 下的 app 草图工具均有注册入口（懒注册或
  `register*Tools`）；未发现未注册的 app 工具类。
- 唯一“已实现但不注册”的草图族是 editor vendored `SketchTools` 六件（B-01，
  由产品显式 opt-out）。

---

## 6. 明确禁止

1. **无引用/测试/运行证据**删除仍被产品依赖的 v1（尤其 C-01..C-05、D-01..D-03）。
2. 以“清理”为名**放宽断言/跳过失败/改写测试基线**，或把 gated/partial 静默写成 full。
3. **删除 ADR/AIRR/证据/历史记录/私有证据指针**；E 类只能归档、加横幅、脱敏或更新索引。
4. 把 v1 DTO 升级成 v2、或把 v2 行降级成 v1 写（含“临时兼容”）；不得新增 v1 normal/
   conic/slot/mirror/pattern 能力。
5. 在公共文档写私有仓路径、密钥、native 证据、内部日志或可识别的私有实现文件细节。
6. 未经 HITL 执行破坏性删除；删除/退役必须另有 AIRR/ADR、测试、回滚与证据。
7. 把本寄存器当作批准/能力翻转/发布依据；默认 off 与 CCB 配对发布门不变。

---

## 7. 不宣称

- 不宣称任何项已清理、已删除、已 gate、已退役或已迁移；本文件只是 Proposed 审计寄存器。
- 不宣称 v2 已全量启用/完成/full；不宣称 v1 已退役。
- 不宣称 Slot/Mirror/Pattern/Transform/Conic/Normal 已对等、已实现或已有证据 accepted。
- 不改变能力账本、冻结矩阵、W0（reviewed=5 / accepted=0）、Gate/Stage/release 状态。
- 不宣称本轮审计覆盖全部私有后端/native 实现；公共仓只审计公开可见事实。

---

## 8. 参考

- `docs/architecture/OWNER-DIRECTIVE-V2-ONLY-2026-12-08.md`
- `docs/architecture/PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md`
- `docs/architecture/ADR-P1A-SKETCH-EDIT-RELATIONS-DRAFT-2026-12-08.md`
- `docs/architecture/ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08.md`
- `docs/architecture/ADR-P1A-CONTINUITY-CAPABILITY-GATE-DRAFT-2026-12-08.md`
- `docs/architecture/AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`
- `docs/architecture/AIRR-P1A-K10-ROUTE-V2-OWNER-DECISION-2026-12-08.md`
- `docs/architecture/PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`
- `docs/architecture/EXCEPTIONS.md`（X-05）
- `docs/DEVELOPMENT-RULES.md`（P0-05/P0-07/P0-10、P1-01）

---

## 9. 执行记录（2026-12-08）

- **A-01 已执行**：删除空的 `SKETCH_PLACEHOLDER_IDS` 与 Ribbon 早退分支；
  更新唯一引用测试。web 单测 `sketch-mirror-logic.test.ts` 8/8 PASS；
  web `tsc --noEmit` PASS。无产品行为变化。
- **E-05 已更新**：`capabilities.ts` 的 conic 注释改为“v2 schema default off；
  求解/显示/证据 pending”；capability 仍 gated。
- **E-06 已更新**：`FeatureTree.tsx` 注释区分“v2 feature 写三态已接线”与
  “v2 草图 UI 未接线”；行为未变。
- **E-14 已更新**：`EDITOR_MODULE_ANALYSIS.md` 增加产品 `{registerSketchTools:false}`
  opt-out 注记；代码未变。
- **D-07（部分执行）**：`evaluateSketchV2LegacyWriteGate` 改为**与 mode 无关**：
  v2 summary/design ready 在任何模式（含 off）都返回
  `web-sketch-v2/legacy-write-blocked`；v1 草图仍走 legacy。测试更新为
  off+v2→blocked、off+design→blocked、off+v1→legacy；`sketch-v2-readsurface.test.ts`
  27/27 PASS；web `tsc --noEmit` PASS。**尚未做真栈/后端 fail-closed 配对测试**。
- 其余 A/B/C/D/E 项**未执行**；未删除 ADR/AIRR/证据；未 commit/push。

---

*Proposed cleanup register + partial execution log；2026-12-08；未 commit/push。*
