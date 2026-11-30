# Phase 0.5 W4 Spike 执行记录（prototype-only，2026-12）

> 状态：**W4 执行中 — 5/7 Spike 完成语义/结构原型；0/7 完成产品集成 Spike；DM/CACHE 未执行。**
> 本文件只记录可分类的 `PROTOTYPE-PASS` / `NOT-RUN`，不把原型结果写成 Spike 通过，
> 不冻结 C1–C4，不勾 G2/Gate，不宣称 Onshape 等价或发布就绪。
> 执行日期：2026-11-30。Owner 已授权 W4，产物限定在临时目录；未改产品源码、测试、配置或 live 栈。

## 1. 方法与边界

- 原型脚本和生成物位于仓外临时目录（记为 `<TEMP>/p1-w4-spikes`），不进入产品路径，不提交。
- 本轮没有启动任何 Hub/MS/worker/容器；live `tiangong-kaiwu-*` 未被触碰。
- 本轮没有修改 `luban-cad`、`itwinjs-core`、Hub 或私有 backend 的源码/测试/配置。
- 语义原型用合成实体/面域/端口/拓扑/标签验证**设计语义与失败行为**；它不经过真实
  sketch solver、region extraction、FeatureOp/EDE、BRepCore、iModel、Hub 或 UI。
- 结构原型只验证 manifest 的生成机制、覆盖集合、确定性与失败行为；manifest 负载是
  占位 schema，未与 backend zod 或 UI form model 做语义对拍。
- 因此以下所有 `PROTOTYPE-PASS` 都**不是** AIRR A1–A8、S-G2-01/02/03/04、DM-VER-01
  或 CACHE-01 的验收证据。

## 2. 结果总表

| Spike | 本轮状态 | 原型检查 | 产品集成 | 结论边界 |
|---|---|---:|---|---|
| SPIKE-ID-01 Sketch/Region 身份 | `PROTOTYPE-PASS (semantic)` | 11/11 | 未执行 | 验证 stableId/签名/依赖守卫语义；未接 StandaloneDb/真实 solver/FeatureOp |
| SPIKE-MAN-01（S-G2-01）Manifest dry-run | `PROTOTYPE-PASS (structural)` | 8/8 | 未执行 | 21/21 公共类型覆盖、hash 稳定、diff=0；manifest schema 为占位 |
| SPIKE-PORT-01（S-G2-02）双端口 | `PROTOTYPE-PASS (semantic)` | 11/11 | 未执行 | 验证端口 envelope/旧 `main`/抑制输出/DAG 顺序；未接真实 executor |
| SPIKE-TOPO-01（S-G2-04）Topology/Selection | `PROTOTYPE-PASS (semantic)` | 16/16 | 未执行 | 验证严格作用域/失效/歧义/原子选择；未接 BRepCore persistent IDs |
| SPIKE-TAB-01（S-G2-03）Typed tab 双读 | `PROTOTYPE-PASS (semantic)` | 13/13 | 未执行 | 验证 typed 优先/legacy 合成/迁移幂等；未接真实 iModel fixture |
| SPIKE-DM-01 DM-VER-01 版本一致性 | `NOT-RUN` | 0/20 | 未执行 | 需要隔离 Hub/MS/worker 栈；为避免误碰 live 栈，本轮未启动 |
| SPIKE-CACHE-01 Cache/Undo | `NOT-RUN` | 0 | 未执行 | 需要隔离 MS + UI/真实缓存路径；合成状态机不构成证据 |

合计：59 个语义/结构原型检查通过；0 个产品集成 Spike 通过。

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

### 3.6 SPIKE-DM-01 — 版本一致性（NOT-RUN）

计划中的 ≥20 个版本/checkpoint/NV/只读/引用用例**一个也没有执行**。原因：需要
隔离的 Hub/MS/worker 全栈、fresh DB、admin seed、真实文档和真实 checkpoint/
Named Version；本轮没有启动栈，以避免误碰 live 栈或产生不可归因证据。现有的
P29 canary 覆盖了部分 NV 只读/worker 路径，但那是服务 token 主题，不能替代
DM-VER-01 的 20 用例矩阵。

### 3.7 SPIKE-CACHE-01 — Cache/Undo（NOT-RUN）

未执行。需要隔离 MS + UI/真实 FeatureOutputCache 路径，验证 pull/native undo
后缓存与几何是否一致、冷缓存 preview 是否写入、操作组边界；合成状态机不作为
产品证据。

## 4. 对决策的含义

- R1 的语义方案值得继续，但**不能在产品集成 Spike 前冻结 C1/C3 或宣称身份问题已解**。
- S-G2-01 的生成机制可行；下一步必须把占位 schema 换成真实 backend/UI 派生，
  并证明 21/21 语义一致、旧注册点可删除/双写。
- 双端口和拓扑 envelope 的失败语义已可用；下一步需要真实 executor/多 body 夹具。
- typed tab 双读的迁移/幂等语义已可用；下一步需要真实 legacy iModel。
- DM/CACHE 是当前最大的未执行风险；在隔离栈就绪前，Phase 0.5 Exit Gate 不能通过。

## 5. 下一步（按 W3–W4 计划顺序）

1. **DM-01**：在隔离 `p1-w4-dm` 项目启动 fresh Hub/MS/worker，执行 20 用例矩阵，
   记录 status/head before-after/写拒绝/证据类别；全程脱敏，跑完 `down -v`。
2. **CACHE-01**：隔离 MS + UI，复现 pull/native undo 后缓存、冷缓存 preview、
   操作组边界；若发现写入，记录为缺陷而不是通过。
3. **ID-01 产品集成**：在 StandaloneDb/真实 region extraction 上重跑语义场景；
   此时才可对照 AIRR A1–A8。
4. **MAN-01 语义对拍**：从 backend zod/UI form model 生成 manifest，验证 21/21
   语义一致，再谈单一来源替换。
5. 以上完成前，保持 C1–C4 未冻结、G2 未冻结、G0/G1 结论不变。

## 6. 证据与可复现性

- 结果 JSON 在 `<TEMP>/p1-w4-spikes/{identity,manifest,port,topology,tab}-result.json`；
  manifest 产物在 `<TEMP>/p1-w4-spikes/artifacts/run{1,2}/`。
- 这些是临时原型产物，未提交；不含产品源码或 live 凭据。
- 本文件只汇总可复核的计数/hash/场景，不把临时路径写成发布证据。
- 若要进入 W4 正式证据，需要把脚本迁入受控 harness、脱敏、固定依赖并重复运行；
  在此之前保持 `prototype-only` 标签。
