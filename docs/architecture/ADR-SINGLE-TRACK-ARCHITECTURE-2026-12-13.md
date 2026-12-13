# ADR：单一技术架构与单一命名（2026-12-13）

> **状态：Proposed（Owner 2026-12-13 方向指令；Owner 2026-12-14 已确认推荐决策进入 R0/R1；ARB/CCB 未签）。**
> 本 ADR 记录“草图、约束、特征建模、特征树必须是一套正确且最优的技术架构”的方向、推荐决策与重构门。
> **不是实现授权、不是 CCB/ARB/QA/Legal 签字、不是发布**；未执行任何删除、push、tag 或发布。
>
> 输入：Owner 2026-12-13 指令；四份独立只读架构评审（登记见[架构评审登记册](ARCHITECTURE-REVIEW-REGISTER-2026-12-13.md)：草图/约束、特征/求值、特征树/BIS、命名/重构盘点）；
> [开发规则](../DEVELOPMENT-RULES.md)、[技术架构](TECHNICAL-ARCHITECTURE-2026-12-12.md)、
> [特征树架构](FEATURE-TREE-ARCHITECTURE-2026-12-12.md)、[模块路线](MODULE-TECHNICAL-ROUTES-2026-12-12.md)、
> [ADR 冻结包](ADR-FREEZE-PACK-2026-12-12.md)、[S4/S5 矩阵](../evidence/S4-S5-GATE-MATRIX-2026-12-12.md)。

## 1. Owner 指令（2026-12-13）

> “当前最重要的是统一技术架构，草图、约束、特征建模和特征树的全部实现逻辑和技术路线必须要绝对正确，
> 最优方案。等这些确定了需要制定团队每一个成员的具体开发工作，包括每一个建模功能都要全面检查重做。
> 另外，要明确开发规则，在实现每一个功能的过程中都要反复思考技术架构是否合理，如果需要重构不要再搞
> 什么 V1 V2 或者 V3 版本，直接修改就行了。只要有更好的技术架构路线，直接重构，并全部统一修改，
> 不需要兼容旧的实现，不要再保留什么 v1 v2 的兼容还有命名。”

**解释口径**（本 ADR 采用）：

- “不要 V1/V2/V3”针对**实现、契约、模块、类型、开关、测试和命名的并行代际**；发布 semver 与数据字段
  （`interfaceVersion`、`paramsVersion` 等）仍保留数值。
- “不需要兼容旧实现”不等于放弃旧文档可读：X-41 的**只读旧文档解码器**是唯一允许的兼容面，必须命名为
  `Legacy*`/`ReadOnly*`，不得保留旧写路径、旧求值器或迁移写路径。
- 任何重构都必须先过架构评审（AIRR/ADR）、全仓同批修改、构建/测试/真栈证据与回滚方案；不得以“重构”
  为由绕过 CCB/ARB/Legal/QA/发布门。

## 2. 评审结论（为什么必须重构）

四份只读评审（[登记册](ARCHITECTURE-REVIEW-REGISTER-2026-12-13.md)）的共同结论：**当前不是一套架构，而是两代实现并存**。

| 域 | 关键结论 |
|---|---|
| 草图/约束 | 目标形态正确（一个 `SketchDesign`、一个 solver-neutral 输入/结果、一个派生 output），但 RegionRef 硬 pin 使草图编辑无法传播；草图平面没有持久引用；设计混合事实/派生/审计字段且 designHash 覆盖全部；v2 编辑路径无 solve 回执/预览求解（create 有 solve summary，edit 无）；区域 ID 生命周期无实现/冻结（ADR-G2-07 仅有提案） |
| 特征/求值 | Feature Manifest 是影子目录而非可执行单一源；输入/输出/body set/instance path 不是一等公民；存在多套 row/output/command/evaluator/undo；preview 与 commit 分离、无 base/idempotency/planDigest；FeatureDialog 9k 行、每特征手写 |
| 特征树/BIS | canonical typed history 不是产品读路径；legacy `getFeatureTree` 才是产品树且决定可写性；存在两套 identity/topology/projection/undo；缺 document capability、params locator/digest、`onMissingInput`、单一 rollback cursor/suppression 权威；NamedVersion/checkpoint/expectedHead/冷重开未闭环 |
| 命名/重构 | shared 340 个 V2 导出 / 248 个 V1 导出；web 138 个 V2 命名文件、654 个本地 V2 导出、~166 处 `kind==='v2'` 分支；184 个 V2 环境/配置名；2.0 WIP 与 1.94 生成物/文档漂移 |

**结论**：继续在现有两代实现上补功能会放大债务；必须先收敛为**一套 canonical 实现 + 一个只读 legacy 解码器**，
再按功能逐个审计/重做。

## 3. 决策

### 3.1 治理规则（P0-11，Owner 指令）

1. **单一实现**：每个能力只有一个 canonical 实现、一套 canonical 契约与命名；禁止 V1/V2/V3 并行实现、
   并行契约、兼容层或版本后缀命名。发现第二套实现即停止并重构。
2. **直接重构**：架构改进直接替换旧实现，全仓同批修改（shared → backend → web → e2e → 生成物/docs），
   不建 shim、不做双读/双写、不保留旧命名；breaking 用 major/窗口发布，但代码标识符不带版本代际。
3. **唯一兼容面**：旧文档只读解码器（`LegacyDocumentRead`/`ReadOnlyDocument`）是唯一例外；它不得写、
   不得求值成 canonical 事实、不得被新功能消费；旧写路径/迁移写路径删除。
4. **架构先行**：每个功能开工前必须做架构复核（AIRR + 本 ADR 的检查表）；若发现更优路线，先更新 ADR，
   再全仓重构；禁止“先做出来再说”。
5. **命名**：`V1/V2/V3/V192` 只允许出现在历史文档和数值字段值中；产品代码、契约、模块、开关、测试 ID
   不得使用代际后缀。旧数据形状用 `Legacy*` 角色名，不用版本号。
6. **证据**：重构必须附当前树检索、构建、单测/契约、真栈 E2/E3（触碰 iModel/RPC/native/schema/事务时）、
   回滚与跨仓配对；未执行写“未执行”，不得写 PASS。
7. **过渡/allowlist**：现存 V1/V2 标识符在 R0 allowlist 中冻结（只减不增），R1–R3 按本 ADR 删除；
   allowlist 批准前，P0-11 是方向门，不追溯把现有文件判为 P0 违规；**新代码/新文件不得新增代际命名**。
   `interfaceVersion` 等 semver 与 `paramsVersion` 等数值字段保留；离线迁移是数据操作，不是运行时兼容面；
   `LegacyDocumentRead`/`ReadOnlyDocument` 为目标命名，现存 `isLegacySketchDocument` 等在 R3 改名。X-41 是
   旧文档只读的登记例外。

### 3.2 草图与约束（推荐 ADR-SK-01..08）

| # | 决策 | 理由/边界 |
|---|---|---|
| SK-01 RegionRef 语义 | 区域身份 = `(scope, sketchId, regionId)`；`signature` 是结构匹配器；`sketchRevision`/`designHash` 是创建溯源，**不是** live 重算的硬相等门；另设显式 pinned 变体用于外部/Derived/NamedVersion/跨文档 | 现硬 pin 使任何草图编辑令下游特征 stale（FZ-04）；ID+signature 才能参数化传播 |
| SK-02 区域 ID 生命周期 | 上一版 ID+signature；新描述按 signature 匹配；1:1 复用 ID；N:1/1:N 生成 split/merge lineage 或新 ID+tombstone；永不复用不同 signature；禁止面积/index | 无 canonical allocator 会静默重定向或断链 |
| SK-03 草图平面/附着 | `createSketch` 传持久 `plane / face / mateConnector` 引用 + imprint 策略；frame 是派生快照；face/plane 更新语义显式 | 现 create 只传 frame，face/imprint 丢失；UI `disableImprint` 无效果 |
| SK-04 参数化与 design hash | 顶点为唯一 2D 坐标事实；实体几何是“顶点引用 + 标量参数”；持久设计只含语义字段；`designHash` 用显式语义 allowlist，排除审计/显示/迁移时间 | 现坐标双存、profileEligible/continuity/createdByOpId 入 hash，重命名即令下游 stale |
| SK-05 求解器契约 | `SketchSolveInput`（原 SolverNeutralSketchIR）、`SketchSolveResult`（DOF/冲突/残差/种子/solvedHash）、`SketchSolveView`（显示诊断）；状态与 DOF/冲突解耦；所有写回执必带 solve；新增零写 `previewSketchEdit` | v2 UI 需要 DOF/冲突/预览；当前 over/failed 强制 dof=0 不能表达混合状态 |
| SK-06 命令语义 | 所有 sketch 写命令必带 idempotencyKey + schemaVersion + base pins；success 必带 solve + outputState；design+output 一个逻辑 undo group；删除带 pins | 现 edit 无幂等、outputState/solve 可选、undo group 可关 |
| SK-07 外部引用/Use/Pierce/Intersection | 同文档 live 依赖、跨文档 pinned；Use/Intersection 用显式 external constraint/ref 记录；Pierce/quadrant 按 Onshape 证据定 | 现 external refs 全 pin，同文档 Use 不随源更新 |
| SK-08 Legacy 解码 | 旧 `getSketch`/`SketchDto`/numeric IDs/area regions 只进 `LegacySketchDocument` 只读解码器；删除迁移 RPC/UI（除非另行授权离线迁移）；删除 V1/V2 别名 | 旧写路径/迁移是第二套 mutation surface |

### 3.3 特征与求值（推荐 DR-1..10）

| # | 决策 | 理由/边界 |
|---|---|---|
| DR-1 FeatureDefinition 单一源 | 定义一份可执行 `FeatureDefinition`（params schema、inputs/outputs、evaluatorRef+version、form、AI、migrations、rowKind），生成 manifest/TS/zod/forms/DSL/GS/AI/后端 registry；Onshape registry 仅作 traceability crosswalk（或升级为可执行源）；22 个 legacy FeatureType 名称映射到 **17 个 canonical definitions**（16 个 F1 映射定义 + twistExtrude；合并见 DR-5）；`paramsSchemaVersion>=1` | 现 manifest 是 shadow、参数名与 wire 不符、无 definitionVersion、无产品运行时消费者；多套 schema 互相拒绝 |
| DR-2 输入/输出一等 | `HistoryRow` 9 kinds/5 states + owner union（feature/sketch/none）；`InputEdge`（source row/port/revision/kind/optional/onMissingInput/instancePath）；`OutputPort`（portId/kind/cardinality/role/revision/bodySetId）；body/bodySet 用 NamingLedger 身份；无隐式 `main` | 现输入嵌 params、targetBody 是存储 handle、单输出，阻塞 boolean/pattern/mirror/split/多区域 |
| DR-3 一条命令/规划/求值/持久化/历史 | `FeatureCommand` + base（revision/journalSeq/rowsHash）+ idempotency + expectedPlanDigest + planDigest receipt；preview=commit 同 plan；一次事务；一个 journal/undo；持久 cursor；结构化 produced/failed/disabled；删除 reference evaluator 的 production export、service semantic undo、preview mirror | 现 wire 无 base/idempotency/planDigest、双 undo、双 preview、reference 字符串 revision 被 canonical 拒绝 |
| DR-4 版本词汇与命名 | 区分 definitionVersion/paramsSchemaVersion/paramsFormatVersion/paramsDigest/outputRevision/historyRevision/journalSeq；移除 V1/V2/V3/V192 标识符；2.0 paired wire rename（`kind:"v2"→"design"`、`rpc-v2/*→rpc/*`、`persistent-ref-v2/*→persistent-ref/*`）；一个 legacy 读适配器 | 现 paramsVersion 至少六义、无 definition pin、发布物 1.94 与源码 2.0 漂移 |
| DR-5 特征合并 | faceExtrude 并入 Extrude profile-source；mirror/featureMirror 合一；pattern/featurePattern 合一；booleanAdd/Subtract/Bodies 用 operation/scope 变体共享 evaluator；twistExtrude 复用既有 `TwistExtrudeParams`，补 definition/B row/UI/evaluator/native（不新建第二套 shared 契约）；cPlane→plane rowKind；mateConnector/directEdit 等 rowKind 映射显式 | 5 个重复名称（faceExtrude、booleanAdd/Subtract/Bodies 的 2 个冗余、featurePattern、featureMirror）合并为 4 个 canonical 定义；22 legacy 名称 → 17 canonical definitions；twistExtrude 当前无产品链路；同能力多定义导致 UI/evaluator 漂移 |
| DR-6 表达式/变量/配置/材质 | authored expression 是设计事实；materialized value 派生或 pinned 快照（单一 writer + 不变量）；`VariableCommand` 按 VariableRow 增删改；ConfigContext 在命令/求值上下文；材质留 part/PDM，不进 FeatureOp | 现双存 expression/value、整表 updateVariables、无 config runtime、AI 走 Model IR |
| DR-7 直改边界 | MoveFace/Draft 等是 feature 还是 directEdit row 需显式；两者共享 history/undo；DeleteFace/ReplaceFace 未授权时 fail-closed | 现 feature/direct edit 边界模糊，直改与 FeatureOp 双通道 |
| DR-8 GS 载荷 | GS feature 字段由 canonical definition 生成；bodySet/instancePath 要么在 GS 可表示，要么显式声明多输出 MS-only；禁止第二套 feature 字段表 | 现 reference-target 对 bodySet/instancePath fail-closed，多输出被协议阻塞 |
| DR-9 AI/MCP | 工具 schema 从 definition 生成；ToolGateway 为 PEP；preview token + HITL 确认；同一 journal/undo/audit；禁止 Model IR 写路径 | 现 manifest aiSpec 全 `dslEligible:false`/risk safe，MCP demo 直调私有 apply |
| DR-10 读/切换/发布 | 一个 PartStudio 读模型 + 一个 revision epoch（tree/bodies/variables/sketch output/measurement 同 revision）；document capability 决定可写性；legacy 只读适配；移除版本命名 flag；2.0 paired release + 1.92 rollback | 现并行读、X-42 症状、shadow/default-off |

### 3.4 特征树/BIS/持久化（推荐 TR-1..5）

| # | 决策 | 理由/边界 |
|---|---|---|
| TR-1 一个读模型 | `getDocumentReadModel`（或等价）返回 tree rows/ports/inputs/base/document capabilities/read-only 分类；旧文档 `source:"legacy"`+`legacyRows`+legacy base；删除 `getFeatureTree`/`listPartStudios` 客户端 API（2.0）；可写性只来自 capability | 现 legacy tree 是产品读且决定只读；canonical read 无 params locator，无法驱动编辑 |
| TR-2 typed tab registry | BIS 上稳定 tab/workspace/partition 身份（非 ECInstanceId/UserLabel）；每 WorkspaceKind 有模型集不变量；`listTabs`；documentToken；Drawing/VariableStudio/Imported/Derived 映射 | 现无 tab registry/listTabs/partition anchor，PartStudioInfo 为 briefcase-local EC id |
| TR-3 一行一权威 | `HistoryRow` 合一（owner union、sketch outputs、paramsDigest/locator、onMissingInput）；一个 outputs/ports 表示；一个 rollback cursor（scope state）与 suppression 设计事实；其余派生 | 现 HistoryRowV192 双行、ports 双数组、cursor 双写、suppression 双态 |
| TR-4 持久化/版本/undo | checkpoint 绑定、NamedVersion ready、expectedHead push、durable journal/undo、fork/duplicate 身份映射、冷重开闭环；autosave 不得静默清 undo 语义 | 现 NamedVersion 仅 metadata、push 无 expectedHead、undo 被 autosave 清、无 fork |
| TR-5 会话隔离 | 先 read model/domain store → persistent lease/fence + expectedHead → per-session briefcase/undo → 多写者另立 ADR | 现单写者 lease 在 MS 内存、全局 store、sandbox session host 非产品路径 |

### 3.5 与既有 ADR/决定的取代关系（防止静默反转）

> 本 ADR 为 Proposed；**在 ARB/CCB 确认前，既有 ADR 仍有效**，本 ADR 不得作为移除旧决定的依据。
> 下表列出需要正式 amend/supersede 的条目；R0 必须形成 CCB 记录与版本/迁移影响。

| 新决策 | 既有决定 | 关系 | 需要 |
|---|---|---|---|
| SK-01 RegionRef ID+signature / pinned 变体 | ADR-FT-02 的 `RegionRefV2` 硬 pin 与 `stale-revision`/`stale-design-hash` 语义 | **amend/supersede** | ARB/CCB；旧文档 read 映射；特征重算 e2e |
| SK-04 designHash 语义 allowlist | ADR-MAP-21 S-06（`designHash = sha256(canonicalJson(SketchDefinitionV2))`）、ADR-MAP-15 | **amend** | CCB；hash 版本/迁移/旧行读；不得静默改变旧文档判等 |
| SK-05 `SketchSolveInput/Result/View` 命名 | ADR-MAP-05 SolverNeutralSketchIR、ADR-FT-07 solver 接口 | **breaking rename（2.0 paired）/amend** | 文档/契约同批；无第二 solver 契约；CCB 记录 |
| DR-1 FeatureDefinition 可执行单一源 | ADR-FT-04（Feature Manifest 为唯一声明源）、ADR-MAP-20 MF-A（registry 为 authoring source） | **amend/supersede** | ARB/CCB；registry 降为 crosswalk 或升级；生成链/迁移 |
| DR-5 合并 faceExtrude/boolean/mirror/pattern | 现有 22 FeatureType/manifest/registry 定义 | **amend** | CCB；22 legacy 名称读映射；能力账本/测试更新 |
| DR-4 去 V1/V2 命名 + 2.0 wire rename | ADR-S5/ADR-FT-08 的 v2-only/1.92 语言与既有发布门 | **align/amend** | CCB/ARB；2.0 paired release；本文不改 S5 gate 结论 |
| SK-02 区域生命周期/split-merge | ADR-G2-07 的 signature matcher/失败封闭 | **amend** | CCB；lineage 持久化；无 area/index |
| SK-03 平面/face/imprint | ADR-FT-02 的引用模型、ADR-S4D 的 Use/Pierce/Intersection | **amend** | CCB；S4D 配对；face/imprint e2e |
| SK-06 sketch 命令/幂等/undo | ADR-FT-01/FT-05 的命令/undo 设计 | **amend（实现层）** | 2.0 配对；idempotency/undo e2e |
| SK-07 同文档 live / 跨文档 pinned | ADR-S4D 的 externalRefs/Use 方案 | **amend** | S4D CCB；同文档更新 e2e |
| SK-08 legacy 解码/迁移删除 | X-41、ADR-S5 的只读/迁移策略 | **compatible（X-41 保留）** | 删除迁移 RPC/UI 需 Owner 确认；旧读回归 |
| TR-1 单一读模型/capability | X-42 的 legacy tree patch、getFeatureTree 产品读 | **supersede（实现层）** | 2.0 paired；旧文档 legacy read；真栈 UI/E2E |
| DR-3 单一 command/receipt | ADR-FT-01/FT-05 的部分实现细节 | **amend（实现层）** | 2.0 配对；undo/base/idempotency e2e |

**未列入上表的现有决定仍有效**；任何“删除旧 ADR 段落”的动作必须另有 supersede 记录，不得由本 ADR 自动生效。

## 4. 重构程序（R0–R5）

| 阶段 | 内容 | 门/退出 |
|---|---|---|
| **R0 决策/冻结** | 本 ADR + 领域 ADR（SK-01..08、DR-1..10、TR-1..5）评审；2.0 breaking CCB 条目；外部消费者清单；**17 canonical definitions + 22 legacy 名称读映射** + 合并表；命名规则/**R0 allowlist**（现存 V1/V2 标识符冻结，只减不增） | Owner/ARB/CCB 确认；当前分支/生成物冻结，不合并 shared-only |
| **R1 shared 契约** | 定义单一 FeatureDefinition/SketchDesign/HistoryRow/Command/Ref；删除并行模型；重命名（Legacy 先行，canonical 提升）；拆分 `v2-fields`；生成 opDsl/GS/AI/types；一个 legacy read adapter | shared build/test/lint；契约/冻结/生成物一致性；无 V1/V2 标识符（允许清单外） |
| **R2 backend 配对** | 单一 command/planner/evaluator/publisher/persistence/history；inputs/ports/bodySet/instancePath；原子事务；journal/undo/cursor；删除 legacy 写接受、service undo、preview mirror | 私有构建/测试；`/rpc/metadata` 2.0；零写负例；read 回归；provenance |
| **R3 web** | 一个 PartStudioReadModel/CommandService；manifest-driven FeatureForm；合并/删除重复对话框；canonical SelectionRef/RegionRef；移除 v2 开关/双分支；一个 tree/undo | build/typecheck/unit；真栈 UI E2/E3 |
| **R4 e2e/QA** | 每 spec 处置台账；R/M/L 重写/迁移/退役；legacy 1.92 作业；真栈 E2/E3；独立 QA | 无 skip 掩盖；证据等级；能力账本只按证据 |
| **R5 生成物/docs/release** | 重生成 OpenAPI/bundle/freeze/ledger/manifest；living docs 改名；2.0 配对发布、1.92 回滚对、manifest/SBOM/签名、artifact-mode | Release 门；回滚演练；CCB/ARB/QA/Legal |

**回滚**：R1–R3 每阶段独立分支可 revert；R5 发布整对回滚到 digest-pinned 1.92；不 force-push、不单边回退。
**禁止**：shared-only 删除、V3、兼容 shim、双读/双写、`--update` 掩盖漂移、skip/grepInvert。

## 5. 未决决策（需 Owner/ARB/CCB 确认）

1. FeatureDefinition 来源：definition-first（推荐）还是升级 registry 为可执行源？
2. 旧文档显示：只读 legacy 解码 + 冻结几何/cache，还是允许一次性离线迁移（Owner P-18 A 目前说“不迁移”）？
3. RegionRef live vs pinned 的边界（推荐同类/外部 pin，同文档 live）；NamedVersion/Derived 的 pin 策略。
4. 特征类型合并：boolean 三合一、mirror/featureMirror、pattern/featurePattern、faceExtrude→Extrude 的旧文档映射。
5. D-A13：欠约束草图是否可被特征消费（警告）还是严格禁止；影响 outputEligible 与 UX。
6. 变量整表 updateVariables 的迁移/删除时点；VariableRow 命令是否进入 2.0。
7. body/bodySet 身份与 native v3 时序；多输出 GS 是否首切片必须支持。
8. 迁移 RPC/UI 是否永久删除（推荐删除）。
9. `LubanRpcInterface` 1.1.0 外部消费者清单与退役时点（不在本 ADR 范围）。
10. 2.0 breaking 与 S5 11/11、1.92 回滚对、发布窗口的顺序。

## 6. 不宣称

- 不宣称本 ADR 已获 CCB/ARB/QA/Legal 批准，或架构已冻结、已实现、已发布。
- 不宣称现有 WIP 2.0 分支可合并：shared-only 删除不符合 Owner 规则，生成物/冻结未更新。
- 不宣称任何能力 `supported/full`、旧文档迁移已批准或 1.92 回滚对存在。
- 不包含私有源码、私有路径、密钥、native 构建证据或客户数据。
