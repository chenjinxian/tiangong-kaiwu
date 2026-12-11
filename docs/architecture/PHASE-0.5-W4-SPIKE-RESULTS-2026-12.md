# Phase 0.5 W4 Spike 执行记录（prototype + runtime evidence，2026-12）

> 状态：**W4 本轮执行完成 — 7/7 有分类结果：5 个语义/结构原型，ID-01 真实集成证据（R1 确认 + 签名设计缺口），CACHE-01 runtime FAIL（D20 最小切片已修，full-stack UI T1/T2 2/2 PASS），DM-01 isolated-stack PASS（required 20/20，55/55）；D20 slice + DM-01 有 full-stack/隔离 PASS，CACHE 整体 C3/C7 仍缺，无 Gate/发布声明。**
> **状态更新（2026-12-08）：Phase 0.5 历史快照/证据；文中“C3/C7 仍缺”是本快照
> 时点状态，C3/C7 后续已合并（见 `docs/README.md` 索引中的
> `AIRR-2026-12-C3-C7-UNDO-BOUNDARY-OPERATION-GROUP` 条目）。本文保留为 W4
> 证据；执行顺序由 Phase 1 总计划
> （[`PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`](./PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md)）
> 取代。**
> 本文件只记录可分类的 `PROTOTYPE-PASS` / `EXECUTED-FAIL` / `NOT-RUN`，不把原型结果写成 Spike 通过，
> 不冻结 C1–C4，不勾 G2/Gate，不宣称 Onshape 等价或发布就绪。
> 执行日期：2026-11-30。Owner 已授权 W4；spike 产物限定临时目录，spike 本身未改产品源码/测试/配置或 live 栈；后续 D20/DM 修复在私有分支，见对应文档。

## 1. 方法与边界

- 原型脚本和生成物位于仓外临时目录（路径不写入公开仓），不进入产品路径，不提交。
- 语义/结构原型批次没有启动 Hub/MS/worker/容器；DM-01 由独立 `p1-w4-dm`/`p1-w4-dm2` 隔离栈执行并均已 `down -v`；live `tiangong-kaiwu-*` 未被触碰。
- W4 spike 原始执行没有修改 `luban-cad`、`itwinjs-core`、Hub 或私有 backend 的源码/测试/配置。CACHE-01 的 harness 在仓外，直接驱动真实 StandaloneDb/native/FeatureService。后续 owner-approved D20/DM error-envelope 修复已合并到私有 main（backend `9c11c0e`、Hub `ba98c27`），见 §3.7 与对应发现文档；不改变原始 Spike 证据口径。
- 语义原型用合成实体/面域/端口/拓扑/标签验证**设计语义与失败行为**；它不经过真实
  sketch solver、region extraction、FeatureOp/EDE、BRepCore、iModel、Hub 或 UI。
- 结构原型只验证 manifest 的生成机制、覆盖集合、确定性与失败行为；manifest 负载是
  占位 schema，未与 backend zod 或 UI form model 做语义对拍。
- 因此以下所有 `PROTOTYPE-PASS` 都**不是** AIRR A1–A8、S-G2-01/02/03/04、DM-VER-01
  或 CACHE-01 的验收证据。

## 2. 结果总表

| Spike | 本轮状态 | 原型检查 | 产品集成 | 结论边界 |
|---|---|---:|---|---|
| SPIKE-ID-01 Sketch/Region 身份 | `PROTOTYPE-PASS (semantic)` + **真实集成证据** | 11/11；12/12 真实 fixture | 真实 StandaloneDb/solver/FeatureOp/EDE；未覆盖 UI/协作 | R1 确认；11 个风险复现 + 实体集签名碰撞；AIRR A1–A8 未满足 |
| SPIKE-MAN-01（S-G2-01）Manifest dry-run | `PROTOTYPE-PASS (structural)` + 静态语义对拍 | 8/8；21 行语义清单 | 未执行 | 21/21 类型集合一致、hash/diff；shared↔backend 19/21 字段精确；G1–G11 未关闭 |
| SPIKE-PORT-01（S-G2-02）双端口 | `PROTOTYPE-PASS (semantic)` | 11/11 | 未执行 | 验证端口 envelope/旧 `main`/抑制输出/DAG 顺序；未接真实 executor |
| SPIKE-TOPO-01（S-G2-04）Topology/Selection | `PROTOTYPE-PASS (semantic)` | 16/16 | 未执行 | 验证严格作用域/失效/歧义/原子选择；未接 BRepCore persistent IDs |
| SPIKE-TAB-01（S-G2-03）Typed tab 双读 | `PROTOTYPE-PASS (semantic)` | 13/13 | 未执行 | 验证 typed 优先/legacy 合成/迁移幂等；未接真实 iModel fixture |
| SPIKE-DM-01 DM-VER-01 版本一致性 | `EXECUTED — PASS (isolated stack)` | 55/55 PASS；required 20/20 | 隔离 Hub/MS/worker 全栈 | Hub 修复 `b55c1b1`（main `ba98c27`）重建后 C53/C54 稳定业务码；无浏览器 UI/Gate/生产声明 |
| SPIKE-CACHE-01 Cache/Undo | 原始 `EXECUTED — FAIL`；D20 最小切片 **full-stack UI PASS** | 原始 5 PASS/5 FAIL；修复后 harness 8/2；UI T1/T2 2/2 | 真实代码 harness + 隔离 Chromium UI | D20 slice 修 undo/redo/pull/preview；C3/C7/pull UI 仍缺，CACHE-01 整体未 PASS |

合计：59 个语义/结构原型检查通过；ID-01 12 个真实集成 fixture 期望命中
（11 风险 + 1 设计缺口）；CACHE-01 原始 10 主用例 5 PASS / 5 FAIL（D20 修复后
8 PASS/2 FAIL；D20 UI T1/T2 2/2）；DM-01 55/55 PASS（required 20/20）；D20 slice
与 DM-01 各有隔离 full-stack PASS；CACHE-01 整体仍缺 C3/C7，无 Gate/发布声明。

## 3. 各 Spike 的具体结果

### 3.1 SPIKE-ID-01 — Sketch/Region 身份（语义原型）

脚本场景与结果：

| # | 场景 | 结果 |
|---:|---|---|
| 1 | 面积降序 `regionIndex` 在面积翻转后静默改指另一面域 | 已复现（预期缺陷，不是修复） |
| 2 | region 签名（实体集合）在面积翻转后仍指向原面域 | PASS |
| 3 | stable entity ID 在本地 ID 重编号后不变 | PASS |
| 4 | 删除被孔引用的草图点被依赖守卫拒绝，并列出 `hole1` | PASS |
| 5 | 删除同时被面域和轴线引用的实体，列出 `extrude1` + `revolve1` | PASS |
| 6 | 删除无引用实体允许 | PASS |
| 7 | 环被拆分导致签名缺失时 fail-closed，不回退面积索引 | PASS |
| 8 | legacy 迁移遇到面积并列时 fail-closed，不任意选择 | PASS |
| 9 | 唯一 legacy 索引可迁移为持久签名 | PASS |
| 10 | enforce 模式拒绝仍未迁移的 legacy region ref | PASS |
| 11 | enforce 模式允许已迁移的签名 ref | PASS |

**证明了什么**：拟定语义能区分“稳定身份”和“面积顺序”，能把破坏性编辑变成可见拒绝，
并对缺失/歧义引用 fail-closed。

**没有证明什么**：没有真实 `SketchDto.regions`、没有 solver 重算、没有 StandaloneDb、
没有 FeatureOp/EDE、没有 UI 选择路径。R1 仍在产品中。

**真实集成后续（2026-11-30）**：在仓外临时 runner 中驱动私有 modeling-server 的真实
StandaloneDb + sketch solver + 面域提取 + FeatureOp/EDE + native kernel，执行 12 个
预注册 fixture，**12/12 期望命中：11 个 R1 风险复现 + 1 个签名设计缺口**：

- 面积翻转后 extrude 25.717→20.357 mm³、booleanSubtract 935.707→949.109、
  revolve 323.164→255.809，均 status 0；冷重开保持错误目标。
- split 32→16、merge 16→32、删除选中环 25.717→6.283；删除另一环造成
  out-of-range/status 1，但旧几何仍可读。
- hole `pointIds` 局部 id 复用使孔从 (2,2) 移到 (7.5,7.5)，status 0。
- 跨草图 `endVertexRef.sketchId` 未参与 scope 检查/依赖边；删除 vertex sketch
  成功后 feature 仍 status 0，冷重开才 status 1，旧几何仍在。
- **设计缺口**：整圆被一条弦切出两个半圆时，真实提取的两个面外环实体集都是
  `[21,31]`、无孔、面积相同、方向相同；W4 实体集签名会得到 2 个匹配/歧义，
  无法标识面域。AIRR 的 D17-3 必须升级为 fragment+方向主签名；temp v2 原型在
  12/12 场景和额外 10 形状/26 面中 25/26 唯一，原圆+弦碰撞被方向符号解决，但
  对称圆+三次样条仍碰撞（需要持久 loop/face ID），且 extractor 对 cubic spline
  的归因存在缺口。

AIRR A1/A2/A4/A5/A7/A8 未满足，A3/A6 未运行。详见
[`W4-REGION-IDENTITY-INTEGRATION-FINDINGS-2026-12.md`](./W4-REGION-IDENTITY-INTEGRATION-FINDINGS-2026-12.md)。
这是风险证据，不是 Spike 通过或 AIRR 验收。

### 3.2 SPIKE-MAN-01（S-G2-01）— Manifest 结构 dry-run

- 公共 `LubanFeatureType` union：21 个，唯一。
- 公共 opDsl `FEATURE_TYPES` 白名单：21 个，唯一。
- 手写 manifest 源覆盖 21/21；生成 `types.json`、`opDslWhitelist.ts`、
  `registry.json`、`formSchemas.json`、`manifest.sha256`。
- canonical manifest SHA-256：`af2baccc67b02f2eb9ef22135f226ed697950a82dfe61daf1e1f09e7d18ce47b`。
- 两次生成的 5 个产物逐字节一致（diff=0）；篡改 `paramsVersion` 会改变 hash；
  重复 featureType 被生成器拒绝。
- 生成白名单与真实公共白名单集合一致。

**证明了什么**：单源 manifest 的集合覆盖、规范 hash、确定性再生成、篡改检测和
重复键 fail-closed 机制可行。

**没有证明什么**：manifest 的 `inputs/outputs/formSchema/structuralKeys` 是占位；
没有从真实 backend zod/UI form model 派生，也未替换任何现有注册点。S-G2-01 的
“单一来源替换全部注册点”仍未执行，C1 不能冻结。

**后续语义对拍（静态 AST，2026-11-30）**：在只读私有 backend 与公共 UI 上完成
21 类型逐项对拍，结果仅为**静态语义清单**，不是运行期/UI/产品集成证据：

| 指标 | 结果 |
|---|---|
| shared / opDsl / backend 类型集合 | 21/21 完全一致，无缺失/多余 |
| shared 参数字段总数 | 158 |
| backend zod 顶层键 / form 字段 | 160 / 160 |
| shared ↔ backend 顶层字段 | 19/21 精确；21/21 为子集；例外为 booleanAdd/booleanSubtract |
| backend schema 键 ↔ form 字段名 | 21/21 精确 |
| 可比较嵌套形状 | 7/7 精确 |
| 表达式元数据 | 8/21 类型 |
| zod strict | 5/21 strict，16/21 strip |
| UI 覆盖 | 17 create、3 edit-only、1 no UI（faceExtrude） |

已确认的阻塞（不是全部）：

- **G1**：booleanAdd/booleanSubtract 的 backend schema 是“内联 profile 旧形态 ∪
  sketchId 草图驱动形态”双形态 union；shared `BooleanParams` 只建模草图驱动形态，
  旧内联行没有创建/编辑 UI。
- **G2**：shared/backend/UI 均无 per-type `paramsVersion`，只有全局
  `interfaceVersion = 1.85.0`。
- **G3**：结构化键服务端强制不一致；`featurePattern.sourceFeatureId(s)/axis` 与
  `featureMirror.sourceFeatureId(s)/planeLine` 在 UI 只读，但未找到 updateParams
  服务端守卫。
- **G4**：表达式元数据仅 backend 私有且只覆盖 8/21；shared 无机器可读 applicability。
- **G5**：UI 并非 21/21；faceExtrude 无 UI，featurePattern/boolean 显式行/edit-only，
  featureMirror 无编辑、多源创建未暴露；cPlane 高级模式、transform.scaleAxes、
  moveFace.distancesMm、shell 每面距离、chamfer 模式等字段覆盖不完整。
- **G6**：backend form model 只有 6 种字段 kind，无法表达 enum/ref 精确类型。
- **G7**：zod 未知键策略 5 strict / 16 strip，不一致。
- **G8–G11**：默认值散落在 UI/ evaluator；target-body 绑定类型相关；存在
  pseudo display types；`parseFeatureParams` 返回类型漏 `DraftParams`（运行期正确）。

对拍还盘点出 **21 个注册/双读点**（shared union/FeatureParams/opDsl、backend
registry/expression/service/engine/evaluator、web type lists/naming/icon/ribbon/
canvas/dialog/i18n、test fixtures）。在这些点完成 manifest 生成/双读校验之前，
**不能宣称 21/21 语义 parity，C1 不能冻结**。

### 3.3 SPIKE-PORT-01（S-G2-02）— 两端口 envelope（语义原型）

| 场景 | 结果 |
|---|---|
| split 暴露 `left`/`right`，无隐式 `main` | PASS |
| mirror 暴露 `original`/`mirrored` | PASS |
| 旧单输出特征合成 `main` | PASS |
| 错误端口/缺失特征 fail-closed | PASS |
| `keepOriginal=false` 时 `original` 不可用 | PASS |
| `keepBoth=false` 时 `right` 不可用 | PASS |
| 重复 portId 使特征无效 | PASS |
| consumer 在 producer 之前执行被拒绝 | PASS |
| 两个下游分别消费 split 的两个端口 | PASS |
| 双输出特征不能被旧消费者静默压成一个 body | PASS |

**没有证明什么**：没有真实 executor/DAG/EDE/kernel；端口可用性规则是代表值，
不是最终 Onshape 语义；split/mirror 几何及下游拓扑未验证。

### 3.4 SPIKE-TOPO-01（S-G2-04）— Topology/Selection（语义原型）

16 个场景全部按 fail-closed 语义通过：精确面解析；跨 document/workspace/version
拒绝；body 作用域不泄漏；persistent ID 经本地重编号不变；kind 不匹配拒绝；
selection signature 不匹配拒绝；stale/deleted 拒绝；重复 persistent ID 拒绝；
缺 body 拒绝；选择集原子失败；合法多实体选择通过；只读版本可读不可写；
被删面不会按相似签名回退。

**没有证明什么**：没有真实 BRepCore persistent ID/iModel element ref；跨版本策略
是严格拒绝，未来适配器可能显式 remap；签名策略需与几何有效性分离。

### 3.5 SPIKE-TAB-01（S-G2-03）— Typed tab 双读（语义原型）

13 个场景通过：legacy Part Studio/Assembly 合成稳定 `legacy:<elementId>` tabId；
typed 元数据优先；混合文档列表；未知 legacy/typed kind fail-closed；重复 tabId
fail-closed；typed/legacy 标签冲突以 typed 为准并记录 warning；迁移写回 typed
元数据且保留 tabId；迁移幂等；`WorkspaceRef` 的 workspace/version/kind/tabId
严格校验。

**没有证明什么**：没有真实 iModel DefinitionModel/ElementAspect 或 legacy 文档；
legacy 标签推断只是示意，最终迁移必须先盘点真实标签；TAB-01 全量双读仍需要
隔离 legacy fixture。

### 3.6 SPIKE-DM-01 — 版本一致性（EXECUTED — PASS，isolated stack）

首跑 `p1-w4-dm` 55 用例为 53 PASS / 2 FAIL（required 20/20）；两个额外
error-envelope 用例因 `CheckpointNotReady`、`VersionRefKeyExists`、
`NamedVersionHasVersionRefs`、`NamedVersionHasCheckpoint` 未注册而退化为
`Conflict`。Hub 修复 `b55c1b1`（main `ba98c27`）重建 dist 后，在全新 `p1-w4-dm2` 复跑：
**55/55 PASS，required 20/20**；C53/C54 的 409 envelope 现在保留稳定业务码，
无 generic `Conflict`。其余 53 用例状态不变。

覆盖 sealed changeset、NV create/list/update/分页、软删除/重建、未绑定 409、
worker 后 bind、checkpoint current/preceding、只读打开（briefcaseId 0）与写拒绝、
缺失/畸形 ID、owner/non-member ACL、head 不变、binding guard、version-reference
API、重复 bind 不重复绑定。两次隔离栈均已 `down -v`：容器/卷 0、端口空闲、
live hash 前后一致、源工作树不变、日志脱敏。

详见 [`W4-DM-VER-01-FINDINGS-2026-12.md`](./W4-DM-VER-01-FINDINGS-2026-12.md)。
这是 isolated-stack PASS；不证明浏览器 UI、G1/G2、发布、HA/DR/规模/多用户。

### 3.7 SPIKE-CACHE-01 — Cache/Undo（EXECUTED — FAIL）

在仓外临时 harness 中运行真实产品代码：StandaloneDb + native ACIS + 生产
FeatureService/FeatureEngine + 进程内 HubMock；未启动 full stack/UI。10 个主用例
**5 PASS / 5 FAIL**：

- **Critical**：native undo 后 FeatureOutputCache 仍保留撤销前几何；下一次编辑写入
  volume 9，而持久化 params 仍为 s=2。
- **Critical/High**：pull 后 DB 已变为 volume 32，缓存仍是 pull 前 volume 4；下一次本地
  编辑消费旧缓存。
- **High**：冷缓存 preview 提交 `cold rebuild` EditTxn；非法 preview 也写。
- **High**：autosave push 结束 native undo（undo/redo 均不可用）。
- **High**：没有多特征操作组，native undo 是 document-wide。
- **Low**：外层缓存 map 无逐键淘汰。

通过的用例包括热缓存 preview shadow-only、FeatureOp semantic undo 刷新缓存、
热缓存失败 op 不提交缓存、冷重开不可见旧缓存、跨 DB 会话隔离。

详见 [`W4-CACHE-UNDO-COHERENCE-FINDINGS-2026-12.md`](./W4-CACHE-UNDO-COHERENCE-FINDINGS-2026-12.md)。
本 Spike **原始结果不是 PASS**；D20 最小切片已合并到 backend main `9c11c0e`（修复 commit `4d4877f`）：native undo/redo 与 pull 后失效缓存、冷 preview fail-closed；
新回归 7/7，MS 的 feature/ipc 模块 117 files/1084 pass，临时 harness 13/13，修复后
主矩阵 8 PASS/2 FAIL（C3 autosave 清 undo、C7 无操作组仍是产品缺口）。隔离
full-stack UI run `d20-ui-20261130T075318Z`：T1/T2 **2/2 PASS**（2.25→9、undo→4、
冷 preview fail-closed、contained add→4；T2 redo→9、add→9），live 未变、栈已清理。
浏览器 pull、UI 文案、direct-edit、多用户和 20 秒 wall-clock 仍未运行。

## 4. 对决策的含义

- **R1 已在真实产品代码中确认**（11 个风险复现）；语义原型的实体集签名方向仍有效，
  但真实“整圆+弦”场景出现两个面同实体集/同面积/同方向，**D17-3 必须升级为
  loop-fragment/topology identity 或 kernel 持久 face ID**；不能冻结 C1/C3 或宣称
  身份问题已解。
- S-G2-01 的生成机制可行；下一步必须把占位 schema 换成真实 backend/UI 派生，
  并证明 21/21 语义一致、旧注册点可删除/双写。
- 双端口和拓扑 envelope 的失败语义已可用；下一步需要真实 executor/多 body 夹具。
- typed tab 双读的迁移/幂等语义已可用；下一步需要真实 legacy iModel。
- **CACHE-01 原始失败，D20 slice 已修并在隔离 full-stack UI 通过**：native undo/
pull/冷 preview 不变量已修复/验证（pull UI 仍 BLOCKED）；C3 autosave undo、C7
操作组未解，不能宣称 CACHE-01 整体完成。
- **DM-01 isolated-stack PASS（required 20/20，55/55）**；error-envelope 已修复并
  复跑。CACHE/ID 的缺陷和浏览器 UI 仍未完成；Phase 0.5 Exit Gate 不能通过。

## 5. 下一步（按 W3–W4 计划顺序）

1. **DM-01 收尾**：已 isolated-stack PASS（55/55，required 20/20），error-envelope
   已修复并复跑 C53/C54；隔离栈已清理。剩余是浏览器 UI/发布/规模等非本 Spike 项。
2. **CACHE-01 / D20**：最小切片已修复并完成隔离 full-stack UI T1/T2；下一步是
   pull UI（需要产品接线/单写者方案）、UI 可见冷 preview 文案、direct-edit、
   多用户、20s autosave 和 C3/C7；CACHE-01 整体仍保持 FAIL。
3. **ID-01 产品集成 / D17-3**：真实 StandaloneDb/solver/FeatureOp 场景已执行并确认
   R1 与签名碰撞；下一步升级签名（loop-fragment/topology 或 kernel face ID），重跑
   12 个 fixture，再对照 AIRR A1–A8；UI/Briefcase/undo 仍未覆盖。
4. **MAN-01 语义对拍**：从 backend zod/UI form model 生成 manifest，验证 21/21
   语义一致，再谈单一来源替换。
5. 以上完成前，保持 C1–C4 未冻结、G2 未冻结、G0/G1 结论不变。

## 6. 证据与可复现性

- 语义/结构结果 JSON（`{identity,manifest,port,topology,tab}-result.json`）与
  manifest 产物在仓外临时工作区；路径不写入公开仓。
- ID 真实集成证据、CACHE runtime harness/日志与 DM 隔离栈证据分别在仓外临时
  工作区（K1 manifest 已转存受控证据库 `stage0-20261201`）；均为仓外临时产物，
  未提交；不含产品源码、凭据或短时 SAS。
- 这些是临时产物，未提交；不含产品源码或 live 凭据。
- 本文件只汇总可复核的计数/hash/场景，不把临时路径写成发布证据。
- 若要进入 W4 正式证据，需要把脚本迁入受控 harness、脱敏、固定依赖并重复运行；
  在此之前保持 `prototype-only`/`runtime-harness` 标签，不当作 release/Gate 证据。
