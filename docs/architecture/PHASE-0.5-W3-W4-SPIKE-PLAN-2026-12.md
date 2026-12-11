# Phase 0.5 W3–W4 Spike 计划与只读基线（2026-12）

> 状态：**W3/W4 本轮完成 — 5 语义/结构原型 + ID 真实集成 + CACHE 原始 FAIL / D20 slice full-stack UI PASS（C3/C7 仍缺） + DM isolated-stack PASS；
> 不勾 Gate。** 结果见
> [`PHASE-0.5-W4-SPIKE-RESULTS-2026-12.md`](./PHASE-0.5-W4-SPIKE-RESULTS-2026-12.md)。
> **状态更新（2026-12-08）：Phase 0.5 W3–W4 证据保留；执行顺序由 Phase 1 总计划
> （[`PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`](./PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md)）
> 取代；本文不是当前开工门。C3/C7 后续已合并（见 `docs/README.md` 索引中的
> `AIRR-2026-12-C3-C7-UNDO-BOUNDARY-OPERATION-GROUP` 条目）。**
> 依据：D1（owner-approved）、Phase 0.5 计划、参考架构 v1、Sketch/Region AIRR、
> C1–C4 决策草案、MCP 骨架。
> 目的：在 W3–W4 把每个 Spike 的输入、环境、步骤、证据格式、失败动作固定下来；
> 先完成只读盘点，再按需启动隔离环境。
> Gate 不变：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。

---

## 0. 当前只读盘点结论

### 0.1 已确认的公开证据

- `LubanFeatureRpcInterface.ts` 明确记录：`ExtrudeParams.regions`/`RevolveParams.
  regions`/`BooleanParams.regions` 使用 `SketchDto.regions` 的**面积降序下标数组**；
  `regionIndex` 是单面域简写；缺省 `[0]=最大面域`。这直接证明 R1：
  **region 身份是顺序索引，不是稳定 ID/签名**。
- `HoleParams.pointIds/vertexRefs`、`ExtrudeParams.endVertexRef`、`BooleanParams.
  sketchId/regions` 都引用草图局部实体/索引；没有 stableId。
- `listPartStudios`/`WorkspaceRef` 仍是 Part Studio/iModel 级别；`WorkspaceRef`
  缺 `kind/tabId`；没有 `LubanTab/listTabs`。
- `useAutoPush` 注释明确：push 开启新 changeset 会话并清空原生 undo/redo；20s
  自动保存是产品行为。
- `useFeatureDisplaySync` 在 undo/redo 后做**显示层**失效；不代表后端
  FeatureOutputCache 已失效。
- 能力账本仍 `full=0`；数据管理 0/12 家族完整。

### 0.2 私有代码类别级观察

- 后端草图/特征引用面较多（类别级计数），存在 sketch entity/region 引用但没有
  稳定 ID/签名/依赖索引；FeatureOutputCache 是进程内缓存；未发现 pull/native
  undo 的统一失效钩子。
- 具体路径/代码/证据不进入公共文档；Spike 执行时只在私有侧记录脱敏结果。

### 0.3 W3 可立即完成的（只读/设计）

- 身份/region 影响清单与负例矩阵。
- S-G2-01 manifest 注册点盘点与 dry-run 设计。
- S-G2-03 typed tab legacy 双读测试矩阵。
- S-G2-04 拓扑/选择负例矩阵。
- DM-VER-01 ≥20 用例矩阵。
- Cache/undo 复现实验设计。

### 0.4 需要 W4 环境/原型的

- Identity/region 原型（需 AIRR 批准后写临时 fixture/StandaloneDb）。
- S-G2-01 生成器 dry-run（临时目录，不进产品路径）。
- S-G2-02 双端口（split/mirror 原型）。
- S-G2-03/S-G2-04 实际双读/多 body 测试（隔离栈）。
- DM-VER-01 真实栈执行（隔离 Hub/MS）。
- Cache/undo 复现（隔离栈/事务夹具）。

---

## 1. Spike 卡

### SPIKE-ID-01 — Sketch/Region 身份

| 项 | 内容 |
|---|---|
| 目标 | 证明 stableId/region 签名/依赖守卫能消除 silent retarget；决定 D17 选项 |
| 输入 | AIRR-2026-12-SKETCH-REGION-IDENTITY；当前 sketch/feature params；旧 fixture |
| W3 | 影响清单：所有引用 sketch entity/constraint/region 的 feature params；负例矩阵（删除点/约束、重编号、area flip、loop split/merge、legacy）；签名 canonical 规则设计 |
| W4 | 临时 fixture/StandaloneDb 原型（AIRR 批准后）；stableId 映射/签名/依赖索引；删除/重编号/area flip 负例；冷开/undo |
| 通过 | A1–A8：0 silent retarget；破坏性编辑拒绝或同组显式；region 只按签名；旧数据可读/歧义 fail-closed |
| 失败/STOP | 签名无法稳定区分 loop；旧数据无法无歧义映射；依赖索引不可维护 → 停止 Phase 1A 下游特征，改方案 |
| 证据 | 脱敏 JSON/表格：case、输入、期望、实际、feature status、geometry hash/体积、冷开结果 |
| Owner | WS1 + 总架构师 |

### SPIKE-MAN-01 — S-G2-01 Manifest dry-run

| 项 | 内容 |
|---|---|
| 目标 | 21/21 FeatureType 由单一 manifest 生成 schema/form/DSL/registry；hash 可复现；diff=0 |
| W3 | 注册点盘点：shared 类型、opDsl、后端 schema/registry、web capability/dialog、MCP 未来 schema；列出“手写第二源”清单 |
| W4 | 临时目录生成器 dry-run（不改产品路径）：manifest → types/opDsl/form/registry；21/21 覆盖；hash 两次一致；diff=0/非零清单 |
| 通过 | 21/21；opDsl 全等；hash 可复现；无第二来源；生成物可离线校验 |
| 失败/STOP | 出现第二事实源/生成物手改/离线不可校验 → 不冻结 C1；修 schema/生成器 |
| 证据 | 生成目录/清单、hash、diff、覆盖率；不提交私有源码 |
| Owner | WS2 + WS4 |

### SPIKE-PORT-01 — S-G2-02 双端口

| 项 | 内容 |
|---|---|
| 目标 | split 双侧或 mirror new-body 产生两个输出端口，下游可真实消费；旧单输出零回归 |
| W3 | 端口信封用例设计；split/mirror 当前单输出/终端行为清单；下游消费负例 |
| W4 | 隔离 fixture/原型：`outputs[]`/`{featureId,portId}`；两端口下游；跨 body/insert/delete 负例 |
| 通过 | 两端口可被下游消费；无静默 wrong-body；旧单输出合成 `main`；cold reopen |
| 失败/STOP | 端口无法与单源/单输出执行器兼容 → 只冻结信封，不铺多输出特征/DAG |
| 证据 | 端口消费图/体积/body 归属/负例；不宣称 DAG 完成 |
| Owner | WS2 |

### SPIKE-TAB-01 — S-G2-03 Typed tab 双读

| 项 | 内容 |
|---|---|
| 目标 | legacy Part Studio 文档在新 `listTabs`/`WorkspaceRef.kind/tabId` 下可读；旧 URL 不变；无迁移写回 |
| W3 | legacy 文档/URL 夹具清单；Part Studio scope/UserLabel 发现路径；tab kind 映射 |
| W4 | 隔离 fixture/原型：listTabs 合成 Part Studio 条目；旧 URL；未知 kind/version fail-closed；无写回 |
| 通过 | 旧文档/旧 URL 可用；id/name/order 与 listPartStudios 一致；未知 kind 拒绝；无迁移 |
| 失败/STOP | legacy 不可读/需要写回/未知 kind 静默放行 → 不冻结 C4 |
| 证据 | 双读矩阵（文档/URL/kind/结果）；不复制私有数据 |
| Owner | WS3 + WS4 |

### SPIKE-TOPO-01 — S-G2-04 Topology/Selection

| 项 | 内容 |
|---|---|
| 目标 | 多 body/插入删除/批量 pick 不静默错命中；TopologyRef 信封可解析/可 fail-closed |
| W3 | 当前 face/edge/vertex ref 形态清单；两同构 body/500 面模型夹具设计；歧义负例 |
| W4 | 隔离 fixture/原型：body/workspace 限定；vertex unsupported；插入/删除/重排负例；批量 pick 预算 |
| 通过 | 无静默 wrong body/topology；歧义/陈旧 fail-closed；批量 pick 预算可见 |
| 失败/STOP | 需要重写内核拓扑 ID/无法限定 body → 只冻结 body/scope，禁用歧义引用 |
| 证据 | 负例矩阵/解析结果/预算；不复制私有几何 |
| Owner | WS2 + WS4 |

### SPIKE-DM-01 — DM-VER-01 版本一致性

| 项 | 内容 |
|---|---|
| 目标 | 版本/NV/checkpoint/只读/compare/restore/version-ref 的正负例有明确结果；absent 不伪装 |
| W3 | ≥20 用例矩阵：create/push、NV 绑定、409 ready、只读开、head 不变、compare、restore dry-run/execution、version ref、cross-doc、branch/merge absent、retry、no-head-fallback |
| W4 | 隔离 Hub/MS 栈执行（若环境就绪）；记录 status/head before/after/写拒绝/证据类别 |
| 通过 | 正例通过；absent/501 显式；无 head fallback；无非预期写 |
| 失败/STOP | 版本/引用语义不成立 → 不冻结 C4/branch；修账本/checkpoint/引用 |
| 证据 | 脱敏矩阵（case/preconditions/expected/actual/head/denial） |
| Owner | WS3 |

### SPIKE-CACHE-01 — Cache/Undo

| 项 | 内容 |
|---|---|
| 目标 | pull/native undo/redo 后后端特征缓存/显示一致；preview 零副作用；undo 语义可解释 |
| W3 | 复现设计：edit→undo→new edit、pull 后读、preview 冷缓存、push 后 undo；当前显示层/后端缓存路径清单 |
| W4 | 隔离夹具/原型：在 pull/native undo 后检查 FeatureOutputCache/几何；preview 冷缓存写检查；操作组测试 |
| 通过 | 无 stale geometry；preview 不写；undo 语义与 UI/Agent 一致 |
| 失败/STOP | 无法失效/无法统一 undo → 开 D20 专项，不宣称 undo/cache 完成 |
| 证据 | 时序日志/哈希/体积/状态；脱敏 |
| Owner | WS2 + WS3 |

---

## 2. 执行顺序与门

1. W3：完成只读影响清单/矩阵（本文件 §0）— 已开始。
2. W4：按 ID → MAN → PORT → TAB → TOPO → DM → CACHE 顺序；
   SPIKE-ID 失败则停止下游特征波次；MAN 失败则停止 C1 冻结；PORT 失败则只冻结
   信封；TAB 失败则不冻结 C4；DM 失败则不宣称版本/引用；CACHE 失败则开 D20。
3. 每个 Spike 记录 PASS/FAIL/STOP，不允许“部分通过=通过”。
4. 全部证据脱敏；私有 canary 只留指针；公共仓不复制私密路径/数据。

---

## 3. 证据模板

```json
{
  "spike": "SPIKE-ID-01",
  "date": "YYYY-MM-DD",
  "env": "isolated|standalone|static",
  "case": "...",
  "preconditions": ["..."],
  "command": "...",
  "expected": "...",
  "actual": "...",
  "status": "PASS|FAIL|STOP|NOT-RUN",
  "headBefore": "...",
  "headAfter": "...",
  "writeDenied": true,
  "artifacts": ["sanitized path"],
  "notes": "..."
}
```

- 禁止把私有源码/密钥/客户数据/原始 canary 放进公共证据。
- 失败必须写清“不冻结/改方案/回退”，不得只写“待办”。

---

## 4. 当前可执行状态

2026-11-30：W4 已执行 5/7 个**语义/结构原型**；ID-01 真实集成、CACHE-01
runtime FAIL（D20 slice full-stack UI T1/T2 PASS；整体 C3/C7 仍缺）、DM-01 isolated-stack PASS（55/55，required
20/20）；1 个 isolated full-stack Spike PASS。结果与边界见
[`PHASE-0.5-W4-SPIKE-RESULTS-2026-12.md`](./PHASE-0.5-W4-SPIKE-RESULTS-2026-12.md)。

| Spike | W3 只读 | W4 执行 | 阻塞 / 下一步 |
|---|---|---|---|
| SPIKE-ID-01 | 影响清单/负例设计 | 语义原型 11/11 + 真实集成 12/12 期望（11 R1 风险 + 签名碰撞） | D17-3 签名升级（loop-fragment/topology 或 kernel face ID）+ UI/协作复跑 |
| SPIKE-MAN-01 | 注册点盘点 | 结构原型 8/8 + 静态语义对拍（21/21 类型、shared↔backend 19/21 精确；G1–G11） | 运行期/UI parity + manifest 单源迁移 |
| SPIKE-PORT-01 | 用例设计 | 语义原型 11/11；未接真实 executor | C2 决策 + 隔离 executor fixture |
| SPIKE-TAB-01 | legacy 夹具设计 | 语义原型 13/13；未接真实 iModel | C4 + legacy document fixture |
| SPIKE-TOPO-01 | 负例设计 | 语义原型 16/16；未接真实 persistent IDs | C3 + 多 body fixture |
| SPIKE-DM-01 | 20 用例设计 | **EXECUTED — PASS**（isolated stack；修复后 55/55，required 20/20；C53/C54 稳定码；隔离栈已清理） | 无（本 Spike）；浏览器 UI/发布/规模另列 |
| SPIKE-CACHE-01 | 复现设计 | **原始 FAIL**（10 主 5/5）；**D20 slice full-stack UI PASS**（T1/T2 2/2；undo/redo/pull 失效+冷 preview fail-closed） | C3 autosave undo、C7 操作组、浏览器 pull、UI 文案、direct-edit/多用户/20s/soak |

---

## 5. 不宣称

- 本文件是 W3–W4 Spike 计划/只读基线，不是 Spike 通过、实现、冻结或 Gate 证据。
- 未运行前不得写 PASS；未达 Exit Gate 不启动 Phase 1 功能波次。
- Gate 仍 **G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。
