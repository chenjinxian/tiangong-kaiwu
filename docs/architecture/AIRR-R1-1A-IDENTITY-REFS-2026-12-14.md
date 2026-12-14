# AIRR — R1-1a Identity/Refs 单一规范命名（identity/query refs consolidation）

> **状态：Owner 2026-12-14 已批准 D-R1A-1..11 并授权实现（P0-04 开工门满足）。
> 本文件仍不是接口冻结、不是 QA 签字、不是证据、不是发布。**
> 实现按 §7/§10 执行；私有 backend 配对（D-R1A-7）与真栈 smoke 已于 2026-12-14 完成
> （类别级/脱敏，见 §7 执行结果）；Owner/CCB/ARB 已于 2026-12-14 签署（X-43 单人项目；
> QA/Legal 不在内）。**2026-12-14 后续状态**：R1-1a 已 push 公开 `main`，并随公开预览候选
> `backend-20261214-r1a` 发布（GitHub Pre-release；四镜像同 tag；无 SBOM/签名/独立 QA、
> 无 1.92 回滚对，非生产）。仍不得宣称完整冻结/工业发布/生产可用。
>
> - 前置：R1-0 allowlist 门已完成并合并（`edb1edf83c` + 文档 `d28e29768e`），
>   `check-naming-allowlist --check` 479 files / 27,293 tokens 通过；已于 2026-12-14
>   push；R1-0 本身无独立 tag/release。
> - 本切片是 [ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13](ADR-SINGLE-TRACK-ARCHITECTURE-2026-12-13.md)
>   R1 的第一个共享契约切片，按 [R0 计划](R0-ALLOWLIST-AND-R1-SLICE-PLAN-2026-12-14.md) §4 的 R1-1 拆分为
>   **R1-1a（本文件：identity/refs 命名与模块合并）** 与 **R1-1b（query 持久化迁移，另立 AIRR，当前 blocked）**。
>   本 AIRR 与 R0 §4 R1-1 行的拆分编辑同批提交；**R1-1a 退出=identity/refs 命名与模块合并**；
>   R1-1b 承接 `query-v2.ts→query.ts`、持久化迁移与引擎收敛；R1-1a 期间 `query.ts` 冻结（§4.4）。
> - （起草轮次）未改产品代码、未运行产品构建/测试/真栈、未 push/publish；研究与 AIRR
>   起草为只读检索。后续实现/配对/真栈/发布状态以 §7 与上方“2026-12-14 后续状态”为准。
> - 公共仓边界：只写仓库相对路径与类别级私有后端事实；不含私有源码、私有路径、密钥、
>   native 构建证据或客户数据。
>
> **Gate 快照（引用，不重算，不改变）**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
> Stage 1 未启动、无工业 release；能力账本 full=0；1.95 已 push 并发布公开预览候选
> `backend-20261214-r1a`（Pre-release，非生产）；1.92 无发布产物；上一公开预览为 1.85
> `backend-20261129b`。R1 后续切片（1.96+）不发布。

---

## 1. 目标与验收

### 1.1 目标

在**不改任何 wire 字节、不改变运行时语义、不做数据迁移**的前提下，把 identity/refs 的
共享契约收敛为**一个 canonical 模型 + 显式 legacy 读面 + 显式 unpinned 过渡名**：

1. `identity-v2.ts` 的 fully-pinned 引用模型提升为 canonical `identity.ts`，删除全部
   `V2` 代际标识符（24 个导出 + lifecycle 7 个）；
2. 旧 `identity.ts` 的 ID-only（unpinned）引用族拆为 `unpinned-identity.ts`，统一
   `Unpinned*` 前缀；存储形状拆为 `legacy-identity.ts`，只用 `Legacy*`，只读解码；
3. `query.ts` 中与 canonical identity 同名/遮蔽的 3 个类型与 1 个解析器在**源声明处**
   改为 `Query*`（barrel 已有同名别名，本切片把别名下沉为真名）；
4. 解决 `SketchVertexRole` 双声明冲突（RT-16）：identity 域角色改
   `SketchVertexRefRole`，顶层 `SketchVertexRole` 唯一归属 `sketch-ir.ts`；
5. 把 canonical identity 对 `query.ts` 的 `stableStringify` 依赖解除，共享原语下沉到
   generation-neutral 模块；
6. 同批更新 `modeling-contract-freeze`、`contract-freeze`、`rpc-validator-freeze`、
   `contract-bundle`、naming baseline 与 OpenAPI 生成物；shared 内部与
   viewer/web 消费者一次性改名（无 shim、无双读、无别名兜底）。

### 1.2 可观察验收标准

| # | 验收项 | 判据 |
|---|---|---|
| A1 | canonical 命名 | **identity/refs 模块的导出**中不再存在 `PersistentRefV2`/`RegionRefV2`/`*RefV2` 等代际标识符；其他领域保留的 `*V2` DTO（如 `ExtrudeVertexRefV2`）不在本切片范围，仍受 allowlist 冻结；本切片只改受 identity 改名影响的 import 名；grep 证据 + naming gate |
| A2 | wire 不变 | `refVersion:2`、`paramsVersion:1|2`、`designHash` 正则、`signature`/`sketchRevision`、`lbid_` 前缀、kind 字符串、错误码**字符串值**逐字不变；golden JSON/fixture 逐字节回归 |
| A3 | 旧文档只读 | X-41：指定 legacy 单元/契约用例（identity legacy cases、sketch legacy tests）与 v1 文档 params 只读解码负例通过；读路径不分配、不写、不迁移；旧写入口继续 fail-closed；真栈旧文档未执行时写“未执行” |
| A4 | 契约一致 | 六个检查（modeling/contract/rpc-validator/v1/bundle/naming）全绿；naming baseline 标识符计数**净减少**，无新增代际命名 |
| A5 | 构建/测试 | shared build/typecheck/test 全绿；lint **无新增错误**（8 个 main 既有错误登记为 X-42）；identity/query 契约测试（含负例）全绿 |
| A6 | 跨仓配对 | **PASS（类别级）**：私有 backend `link:` 配对分支构建 0 错误；定向 502/502 测试通过；全量 7152/7183（5 个既有 native/kernel 失败，文件不导入改名符号、与本改名无关）；viewer/web 编译通过 |
| A7 | 真栈 | **PASS（2026-12-14）**：source-mode MS `/rpc/metadata` 1.95.0；web 重建（bundle 1.95.0）并重建容器；`verify-stack` 17/18（唯一 WARN 为 Hub 镜像陈旧）；`n3b-zero-write` 2 passed（30.4s），真实打开文档 + `getFeatureTree`，基线后零写帧 |

### 1.3 非目标（明确不做）

- 不改变 RegionRef 语义（SK-01 live/pinned 拆分属 R1-3）；`RegionRefV2` 的硬 pin 行为本切片原样保留。
- 不做 query 持久化迁移、v1 QuerySpec→canonical 升级、query-engine 迁移（R1-1b）。
- 不改 wire 字面值：`"v2"` 判别值、`persistent-ref-v2/*`/`rpc-v2/*` 错误码、`queryVersion:2`
  等留到 2.0 paired wire 切片（DR-4/R1-5/R5）。
- 不删除 V1 写路径、不迁移旧文档、不删除迁移 RPC/UI（S5/2.0 另行授权）。
- 不做 FeatureDefinition/17 definitions（R1-4）、不做 web 单读模型/UI（R3）、不做 body/bodySet 身份（DR-2/TR-2）。
- 不改 `identity-lifecycle.ts` 的 schema 语义；只改其代际标识符，且不将其纳入公共 barrel。
- 不发布、不 push、不打 tag；不触碰 1.92 回滚对（尚未建立）。

---

## 2. 现状与只读证据（2026-12-14）

### 2.1 模块与消费者

| 模块 | 行数 | 导出概况 | 生产依赖者 | 说明 |
|---|---:|---|---:|---|
| `modeling/identity.ts` | 1,716 | ID 原语、loose `RefScope`、14-kind ID-only `PersistentRef`、v1 解析/校验、决议类型、Legacy 分类 | 29 个生产文件（含 RPC 2 个） | v1 运行时读面 + legacy 分类器混居 |
| `modeling/identity-v2.ts` | 1,611 | 24 个 `V2` 导出：fully-pinned `PersistentRefV2`/`RegionRefV2`、canonical ID parser、`PersistedRefScope`/`InheritRefScope`、`TopologyBinding` | 10 个生产文件（含 RPC 2 个） | canonical 设计，但带代际名；`refVersion:2` 强制 |
| `modeling/identity-lifecycle.ts` | 2,973 | `TopologyRefV2` 等 7 个代际名、生命周期状态机 | 0（仅自身测试） | 不导出 barrel，内部模块 |
| `modeling/query.ts` | 2,263 | `PersistentId` 别名、`RefScope`/`PersistentRef`/`PersistentRefKind`、v1 QuerySpec/AST/引擎原语、`stableStringify`/`sha256Hex` | 36 个生产文件 | 与 identity 三处真碰撞 |
| `modeling/query-v2.ts` | 3,856 | `QuerySpecV2`、`QueryResolutionV2` 等 q* canonical 写面 | 4 个生产文件 | R1-1b 处理，不在本切片改名 |
| `modeling/query-engine.ts` | 2,496 | v1 纯求值器 | 1（index） | 只依赖 `query.ts` |
| `modeling/query-resolve.ts` | 2,014 | `resolveQuerySpec` RPC DTO（全 `V2`） | 2 生产（4 含测试） | 方法 default-off，无 MS handler |

### 2.2 关键事实

- `modeling/index.ts` 已把 query 的三处碰撞以 `QueryRefScope`/`QueryPersistentRef`/
  `QueryPersistentRefKind` 别名导出；本切片把别名下沉到 `query.ts` 源声明。
- `identity-v2.ts` 从旧 `identity.ts` 导入 ID 原语、`SketchVertexRole`、legacy 禁用字段；
  从 `query.ts` 导入 `stableStringify`。canonical→v1/legacy 的反向依赖必须在本切片解除。
- `SketchVertexRole` 有两份不同词表：`identity.ts:150`（start/end/center/vertex/controlPoint/
  fitPoint/handle）与 `sketch-ir.ts:425`（多 point/anchor/majorAxis/minorAxis/corner）；
  顶层 barrel 显式导出 identity 版（`modeling/index.ts:52`），`sketch-ir` 的 `export *`
  被遮蔽；RPC 实际从 `sketch-ir` 导入。
- `RegionRefV2` 被 `LubanFeatureRpcInterface.ts` 直接引用；`v2-fields.ts` 整模块被
  `rpc-validator-freeze.json` 冻结；RPC 导出声明被 `contract-freeze.json` 冻结。
- `modeling-contract-freeze.json` 41 模块包含 `identity.ts`、`identity-v2.ts`、`query.ts`、
  `query-v2.ts`、`query-engine.ts`、`query-resolve.ts`；任何模块集/导出 token 变化必须
  同 PR `--update` 并评审。
- naming baseline 逐文件分代冻结：`identity-v2.ts` V2=179、`query-v2.ts` V2=590；baseline
  **无 `identity.ts` 条目**（其 v1 性质来自惯例/无代际后缀，不产生 token）。文件搬迁/新文件
  会被只减不增规则拦截，必须“真去代际”或带 reason 的评审更新（R0 §5.1）。
- 消费者足迹（2026-12-14 **import 级**扫描基线）：shared 内 **27 个 modeling 生产文件 + 2 个
  RPC 文件**导入 v1 identity；另有 **4 个 query 改名消费者**（`feature-executor.ts`、
  `gs-protocol.ts`、`query-engine.ts`、`recipe.ts`）与 **27 个 neutral 原语消费者**（见 §4.8，
  TS parser 扫描；与上列集合有重叠、按行标注，不可简单相加）。
  viewer **1 个生产文件**（`modeling-selection-adapter.ts`；`src/index.ts`/`selection/index.ts`
  只重导出 viewer 本地函数，不改名）；web **4 个 v2 生产 + 5 个 v2 测试/e2e + 1 个 v1 生产 +
  12 个 `SketchRef` 生产文件**为 import 级必须修改；`DraftDialog.tsx`/`ShellDialog.tsx`/
  `sketch-v2-dimensions.ts`/`playwright.s5-batch1.config.ts` 及多数 e2e 仅注释/属性名匹配，
  实现时逐文件核对、不改则不列入 import 面；editor 无使用。实现 PR 必须以 **import 级 grep +
  TS 编译**清零为准，不得 disable 测试。
- 私有 backend 只通过 `link:` 消费 shared；公共仓无 handler 源码。`resolveQuerySpec`
  等默认 off 方法只有声明面，无实现。

---

## 3. 复用决策矩阵

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| fully-pinned ref/scope/topology 模型 | 现有 `identity-v2.ts` | 完整 | **复用并提升为 canonical** | 已有强制 `refVersion:2`、scope、binding、解析器；不新建第二套 | 本仓 MIT |
| ID-only/unpinned 读面 | 现有 `identity.ts` 引用族 | 完整 | **保留为显式 `Unpinned*`** | 29 个生产消费方仍在 v1 读面；删除需 R2/R3 | 本仓 MIT |
| 旧文档存储形状 | 现有 `Legacy*` + `classifyLegacyRef` | 完整 | **拆到 `legacy-identity.ts` 只读** | X-41 唯一兼容面，符合 ADR 角色命名 | 本仓 MIT |
| query 引用碰撞 | 现有 barrel `Query*` 别名 | 完整 | **别名下沉为源声明** | 避免 identity/query 双 `PersistentRef`；迁移留 R1-1b | 本仓 MIT |
| canonical JSON/hash 原语 | 现有 `query.ts` 的 `stableStringify`/`sha256Hex` | 完整 | **下沉到 neutral 模块后全仓直接用新路径** | 解除 canonical→query(v1) 依赖；不留 re-export shim | 本仓 MIT |
| iTwin/editor 既有 identity API | itwinjs-core | 无同类领域契约 | **不适用/不复用** | 持久引用/草图区域是产品契约，不是 iTwin 内建 | — |
| 私有 backend resolver | 私有仓 | 类别级 | **配对消费新名** | 不在公共仓新建 handler；不写私有路径 | 私有 |

**规则**：优先复用；本切片不新建第二套 identity/ref 模型，只做单一化与去代际命名。

---

## 4. 目标设计

### 4.1 模块划分（目标态）

| 模块 | 角色 | 内容 |
|---|---|---|
| `identity.ts` | **唯一 canonical identity** | fully-pinned `PersistentRef`/14 kind、`RegionRef`、`PersistedRefScope`/`InheritRefScope`、canonical ID parser、`TopologyBinding*`、ID 原语（`StableId`/`DocumentToken`/ID 别名）、`DocumentRef`/`WorkspaceRef`/`VersionRef`/`ConfigContext`、`SketchVertexRefRole`、`FORBIDDEN_LEGACY_IDENTITY_FIELDS`、reserved-name/opaque-ID 守卫、cardinality |
| `unpinned-identity.ts` | **过渡运行时读面**（非 canonical 新代码） | `UnpinnedPersistentRef` + 14 成员、`UnpinnedRefScope`、v1 解析/严格 scope 校验、v1 决议/错误/工厂、`StableIdLifecycleRecord`/`checkStableIdAllocation` |
| `legacy-identity.ts` | **存储只读解码**（X-41） | 全部 `Legacy*` 形状、`LegacyPersistentRef`（= `UnpinnedPersistentRef` 只读别名）、`classifyLegacyRef`、provenance/classification |
| `canonical-json.ts` / `sha256.ts` | neutral 原语 | `canonicalizeJsonValue`（带失败回调）、`stableStringifyJson`、`utf8Bytes`、`sha256Hex`；`query.ts` 保留 `canonicalizeQueryValue`/`stableStringify` 包装，以相同 code/path/message 抛 `QueryContractError`，行为逐字不变。`sha256.ts` 公开导出 `utf8Bytes`；`query.ts` 删除私有副本；`expression-v2.ts` 现有私有副本本切片不动（其自身切片收敛），不新增第三份。失败回调 reason（non-finite-number/undefined-array-item/non-plain-object/unsupported-type）与现有四条 `query/invalid-value` 消息 1:1，golden 断言 code/path/message |
| `identity-lifecycle.ts` | 内部生命周期（不导出） | 去代际名；改 `IdentityTopologyRef`/`TOPOLOGY_REF_VERSION=2`（避开 workspace 顶层 `TopologyRef`）；schema 语义不变 |

依赖方向：`identity.ts` ← `unpinned-identity.ts` ←（`legacy-identity.ts`、naming/resolution 消费方）；
`identity.ts` 不依赖 unpinned/legacy/query；`query.ts` 只依赖 neutral 原语 + canonical 守卫。

### 4.2 命名映射 A：canonical（`identity-v2.ts` → `identity.ts`）

| 现名 | 新名 | 备注 |
|---|---|---|
| `PersistentRefV2` / `PersistentRefV2Kind` / `PERSISTENT_REF_V2_KINDS` | `PersistentRef` / `PersistentRefKind` / `PERSISTENT_REF_KINDS` | 旧 v1 常量改 `UNPINNED_PERSISTENT_REF_KINDS` |
| `BodyIdRefV2` / `FaceRefV2` / `EdgeRefV2` / `VertexRefV2` | `BodyIdRef` / `FaceRef` / `EdgeRef` / `VertexRef` | 旧 v1 同名类型改 `Unpinned*` |
| `PlaneRefV2` / `CurveRefV2` / `SurfaceRefV2` / `RegionRefV2` | `PlaneRef` / `CurveRef` / `SurfaceRef` / `RegionRef` | `RegionRef` 语义**不变**（R1-3 再拆 live/pinned） |
| `PartRefV2` / `FeatureRefV2` / `SketchRefV2` | `PartRef` / `FeatureRef` / `SketchRef` | 旧 `SketchIdRef` → `UnpinnedSketchIdRef`；**RPC v1 `SketchRef` 改名 `SketchSubEntityRef`**（见 §4.6，D-R1A-9） |
| `SketchEntityRefV2` / `SketchVertexRefV2` / `MateConnectorRefV2` | `SketchEntityRef` / `SketchVertexRef` / `MateConnectorRef` | `MateConnectorRef` 与 `mateContract.MateConnectorRef` 处置见 §4.6 |
| `PersistentRefV2ErrorCode` / `PersistentRefV2Error` | `PersistentRefErrorCode` / `PersistentRefError` | 错误码**字符串值不变**；运行时 `error.name` 由 `"PersistentRefV2Error"` 改为 `"PersistentRefError"`（非 wire，加测试） |
| `parsePersistentRefV2` / `isPersistentRefV2` / `parseRegionRefV2` | `parsePersistentRef` / `isPersistentRef` / `parseRegionRef` | `isPersistentRef` 与旧 v1 同名（旧改 `isUnpinnedPersistentRef`，§4.3）；`parsePersistentRef` 与 query 同名（query 改 `parseQueryPersistentRef`，§4.4） |
| `serializePersistentRefV2` / `deserializePersistentRefV2` | `serializePersistentRef` / `deserializePersistentRef` | |
| `LegacyPersistentRefV1` | `LegacyPersistentRef`（`legacy-identity.ts`） | 只读别名 |
| `PersistedWorkspaceRef` / `PersistedRefScope` / `InheritRefScope` / `TopologyBinding*` | 不变 | 已 generation-neutral |

### 4.3 命名映射 B：v1 拆分（旧 `identity.ts`）

| 现名 | 去向 | 新名 |
|---|---|---|
| `PersistentRef` / `PersistentRefKind` / `PERSISTENT_REF_KINDS` | `unpinned-identity.ts` | `UnpinnedPersistentRef` / `UnpinnedPersistentRefKind` / `UNPINNED_PERSISTENT_REF_KINDS` |
| `BodyIdRef`、`FaceRef`、`EdgeRef`、`VertexRef`、`PlaneRef`、`CurveRef`、`SurfaceRef`、`RegionRef`、`PartRef`、`FeatureRef`、`SketchIdRef`、`SketchEntityRef`、`SketchVertexRef`、`MateConnectorRef` | `unpinned-identity.ts` | 逐项加 `Unpinned` 前缀 |
| `RefScope` / `RefScopeErrorReason` / `RefScopeContractError` / `parseStrictRefScope` / `isStrictRefScope` / `isRefScope` | `unpinned-identity.ts` | `UnpinnedRefScope` / `UnpinnedRefScope*` / `parseStrictUnpinnedRefScope` / `isStrictUnpinnedRefScope` / `isUnpinnedRefScope` |
| `isPersistentRef` / `assertPersistentRef` | `unpinned-identity.ts` | `isUnpinnedPersistentRef` / `assertUnpinnedPersistentRef` |
| `NamingErrorCode`、`ResolutionDiagnostic`、`ResolvedTarget`、`RefResolution` 四态、`make*Resolution`、`UnsupportedRefReason` | `unpinned-identity.ts` | 名称不变（模块即作用域） |
| `SketchVertexRole` | `identity.ts` | `SketchVertexRefRole`；顶层 `SketchVertexRole` 归 `sketch-ir.ts` |
| `LegacyBodyRef` 等全部 `Legacy*`、`classifyLegacyRef`、provenance | `legacy-identity.ts` | 名称不变（已是 `Legacy*`） |
| ID 原语、`DocumentRef`/`WorkspaceRef`/`VersionRef`/`ConfigContext`/`DocumentToken`、`isOpaquePersistentId`、reserved-name、`FORBIDDEN_LEGACY_IDENTITY_FIELDS`、cardinality | 留在 `identity.ts` | 不变 |

> `SketchVertexRole` 的词表**不合并**：本切片只消除同名；`identity` 词表保留为
> `SketchVertexRefRole`，`sketch-ir` 词表保留为顶层 `SketchVertexRole`。两者词表差异
> （point/anchor/majorAxis/minorAxis/corner vs handle）属 R1-3 语义归一，不在本切片猜测。

### 4.4 命名映射 C：query 源声明

| 现名（`query.ts`） | 新名 | 理由 |
|---|---|---|
| `RefScope` | `QueryRefScope` | barrel 已有别名；与 `UnpinnedRefScope` 区分 |
| `PersistentRef` | `QueryPersistentRef` | 避免与 canonical `PersistentRef` 双 union |
| `PersistentRefKind` | `QueryPersistentRefKind` | 同上 |
| `parsePersistentRef` | `parseQueryPersistentRef` | 与 canonical 解析器同名冲突 |
| `parseRefScope` | `parseQueryRefScope` | 其返回类型改为 `QueryRefScope`；barrel/adapters/tests 同步 |
| 9 个 `*PersistentRef` 成员（Body/Topology/GeometryEntity/Region/Part/Feature/Sketch/SketchEntity/SketchVertex）、`PersistentId` 等 ID 别名 | 暂不改 | 无碰撞；R1-1b 随持久化迁移删除/收敛 |

> **query.ts 冻结（R1-1a 期间）**：只允许本切片改名与既有测试修复；禁止新增 v1
> `Query*`/`QuerySpec` 消费者或新功能使用；`query-v2.ts→query.ts`、持久化迁移与引擎
> 收敛属 R1-1b（blocked）。

### 4.5 命名映射 D：lifecycle（内部）

`TOPOLOGY_REF_V2_VERSION`→`TOPOLOGY_REF_VERSION`、`TOPOLOGY_REF_V2_KINDS`→`TOPOLOGY_REF_KINDS`，
类型/函数统一为 `IdentityTopologyRef*`：`TopologyRefV2Kind`→`IdentityTopologyRefKind`、
`TopologyRefV2`→`IdentityTopologyRef`、`parseTopologyRefV2`→`parseIdentityTopologyRef`、
`isTopologyRefV2`→`isIdentityTopologyRef`、`resolveTopologyRefV2`→`resolveIdentityTopologyRef`；
数值 `2` 与 `schemaVersion:1` 不变；模块仍不从 barrel 导出；避免与 workspace 顶层 `TopologyRef` 混淆。

### 4.6 同名/近名处置

| canonical 目标 | 现存同名 | 处置 |
|---|---|---|
| `SketchRef`（identity） | RPC v1 `SketchRef`（子实体数字/结构化引用，`LubanFeatureRpcInterface.ts:1851`；web **12 个生产文件** import） | RPC 端改名 **`SketchSubEntityRef`**；JSON 不变；contract freeze/OpenAPI/backend 配对；web sketch 工具同步（D-R1A-9） |
| `MateConnectorRef`（identity） | `mateContract.MateConnectorRef`（mate 域富引用，命名空间导出） | 顶层不冲突；两者语义不同，本切片不改 mate；R1-2/装配切片评估以 canonical ref + owner lineage 收敛 |
| `IdentityTopologyRef`（lifecycle 内部） | workspace 顶层 `TopologyRef` | lifecycle 改 `IdentityTopologyRef`，不导出；workspace 不动 |
| `parseRegionRef`（identity） | workspace.ts 私有同名函数 | 无导出冲突；canonical 导出，workspace 私有函数保留；TS build + 导出扫描确认 |
| `parsePersistentRef`（identity） | query.ts 同名 | query 改 `parseQueryPersistentRef`（§4.4） |
| 其他 | — | 实现 PR 必须做顶层导出重复扫描（TS 编译 + 显式 export 扫描）；任何新冲突按同一规则处置并记录 |

### 4.7 转换层（adapters/reference-target）

- **`reference-target.ts` 是 v1 ID-only 目标边界，运行时形状与既有持久文档宽松行为不得改变。**
  只重定向 import：`PersistentRef`→`UnpinnedPersistentRef`、`RefScope`→`UnpinnedRefScope`、
  `parseStrictRefScope`→`parseStrictUnpinnedRefScope`、`PERSISTENT_REF_KINDS`→
  `UNPINNED_PERSISTENT_REF_KINDS`、`RefScopeContractError`→`UnpinnedRefScopeContractError`、
  query 解析器→`parseQueryPersistentRef`。公开 `ReferenceTarget` 形状保持 v1；**禁止**替换成
  canonical pinned `PersistentRef`。
- **`adapters.ts` 是 query-v1 ↔ identity-v1 转换层**，函数改为方向明确的名字：
  `refScopeFromQueryScope`→`unpinnedRefScopeFromQueryScope`、`queryScopeFromIdentityScope`→
  `queryScopeFromUnpinnedRefScope`、`toIdentityPersistentRef`→`toUnpinnedPersistentRef`、
  `fromIdentityPersistentRef`→`fromUnpinnedPersistentRef`。该层不出现 canonical pinned ref。
- 消费方（viewer `modeling-selection-adapter.ts`、reference-target、测试）同批更新；
  round-trip、fail-closed 负例与 golden 行为保持不变。

### 4.8 消费者迁移矩阵（基线；实现 PR 生成逐文件/逐符号清单并以 grep 清零）

| 面 | 文件/规则 |
|---|---|
| shared v1 identity 导入（27 个 modeling 生产文件） | `adapters.ts`、`assembly.ts`、`collaboration.ts`、`config.ts`、`direct-edit.ts`、`feature.ts`、`history-contract.ts`、`history-schema.ts`、`history-sketch-owner-v192.ts`、`history-tree-read.ts`、`history-undo-group.ts`、`identity-lifecycle.ts`、`identity-v2.ts`、`index.ts`、`interop.ts`、`mate.ts`、`metadata.ts`、`naming-service.ts`、`params-envelope.ts`、`pdm.ts`、`query-resolve.ts`、`query-v2.ts`、`query.ts`、`reference-target.ts`、`sketch-ir.ts`、`sketch-relations.ts`、`workspace.ts`。规则：v1 名→`Unpinned*`；v2 名→canonical；query 解析器→`parseQueryPersistentRef`/`parseQueryRefScope` |
| shared query 改名消费者（4，不在 identity 导入集） | `feature-executor.ts`（`PersistentRef`）、`gs-protocol.ts`（`parsePersistentRef`/`PersistentRef`）、`query-engine.ts`（`parsePersistentRef`/`PersistentRef`/`RefScope`）、`recipe.ts`（`parsePersistentRef`）；`adapters.ts`/`reference-target.ts` 的命名空间调用同批 |
| shared neutral 原语消费者（27，TS parser 扫描 `stableStringify`/`sha256Hex` from `query.js`） | `assembly.ts`、`command.ts`、`config.ts`、`direct-edit.ts`、`feature-executor.ts`、`feature-manifest-runtime.ts`、`feature.ts`、`gs-protocol.ts`、`history-contract.ts`、`history-preview.ts`、`history-sketch-owner-v192.ts`、`history-state.ts`、`history-tree-read.ts`、`history-undo-group.ts`、`identity-lifecycle.ts`、`identity-v2.ts`（**基线，本切片删除；目标消费者为 `identity.ts`**）、`interop.ts`、`mate.ts`、`params-envelope.ts`、`pdm.ts`、`query-engine.ts`、`query-resolve.ts`、`query-v2.ts`、`recipe.ts`、`security.ts`、`v2-fields.ts`（同时列于 RPC 行）、`workspace.ts`。目标 `identity.ts` 仅需 `canonical-json` 的 `stableStringifyJson`，**不需要** `sha256Hex`；freeze/baseline diff 按搬迁解释，不按新增代码 |
| shared barrel（2） | `packages/shared/src/index.ts`（RPC `SketchRef` 显式导出改为 `SketchSubEntityRef`）；`modeling/index.ts`（identity 导出块新增 `SketchVertexRefRole` 替代旧 `SketchVertexRole`；**显式** `export type { SketchVertexRole } from "./sketch-ir.js"`，RT-16 不再依赖 `export *` 遮蔽） |
| shared RPC（2） | `LubanFeatureRpcInterface.ts`（identity canonical 名 + `SketchRef`→`SketchSubEntityRef`）、`v2-fields.ts`（identity canonical 名 + neutral 原语 import） |
| viewer（1 生产 + 测试） | `selection/modeling-selection-adapter.ts`；`src/index.ts`/`selection/index.ts` 仅重导出 viewer 本地函数，不改名 |
| web v2 import 级（4 生产 + 5 测试/e2e） | 生产：`FeatureDialog.tsx`、`internal/rpc-v2-readsurface.ts`、`internal/rpc-v2-write-gate.ts`、`internal/sketch-v2-output-ui.ts`；测试/e2e：`test/sketch-v2-output-ui.test.ts`、`e2e/sketch-v2-seed-helpers.ts`、`e2e/sketch-v2-s4b-e3.spec.ts`、`e2e/sketch-v2-create-extrude.spec.ts`、`e2e/rpc-v2-write.spec.ts` |
| web v1 import 级（1 生产 + 测试） | `internal/sketch-v2-selection.ts` + `test/sketch-v2-selection.test.ts` |
| web `SketchRef` import 级（12 生产，0 测试/e2e） | `sketch-annotations.ts`、`sketch-clipboard.ts`、`sketch-constraint-glyphs.ts`、`sketch-delete.ts`、`sketch-fillet.ts`、`sketch-trim.ts`、`SketchDimensionTool.ts`、`sketch-auto-weld.ts`、`sketch-constraint-logic.ts`、`sketch-dimension-logic.ts`、`sketch-pierce-logic.ts`、`sketch-tool-events.ts` |
| web 仅注释/属性名匹配（核对不改） | `DraftDialog.tsx`、`ShellDialog.tsx`、`sketch-v2-dimensions.ts`、`playwright.s5-batch1.config.ts` 及多数 e2e 注释；逐文件核对，不计入 import 面 |

> **基线方法**：必须用 **TS parser 的 import 说明符扫描**（或 `rg -U` 多行）区分“import 级必须修改”
> 与“注释/字符串/属性名匹配”；`tsc --noEmit` 兜底。禁止用单行 grep 的命中数替代 import 面，
> 也不得 disable/skip 测试。neutral 原语 27 个文件即由该扫描得出；q/RPC 面的清零另以
> `rg -n "\bparsePersistentRef\b|\bparseRefScope\b|\bPersistentRef\b|\bRefScope\b"` 复核
> （排除新 canonical/Query* 名）。

### 4.9 冻结的 wire 事实（本切片逐字保留）

`refVersion: 2`；`RegionRef.paramsVersion: 1 | 2`（必填）；`designHash` = `^sha256:[0-9a-f]{64}$`；
`signature`/`sketchRevision`；`lbid_` + 128-bit hex；14 个 kind 字符串；`persistent-ref-v2/*`
与 `rpc-v2/*` 错误码**字符串值**；`queryVersion:2`、node `version:1`、`TOPOLOGY_REF` 数值 2；
`FeatureTreeEntry.featureInstanceId/refVersion/paramsVersion/paramsDigest`；`ParamsEnvelope.paramsVersion:2`。
属性名与判别值不在本切片改名。例外（非 wire）：运行时 `PersistentRefError.name` 改为 `"PersistentRefError"`，
记录为可观察运行时名字变化并由单测覆盖；RPC `SketchRef`→`SketchSubEntityRef` 为源码类型名，JSON 不变。

### 4.10 实现澄清（2026-12-14，Owner 授权后；不新增决策）

- **Neutral API 精确形状**：`canonical-json.ts` 导出 `CanonicalJsonErrorReason`
  （non-finite-number/undefined-array-item/non-plain-object/unsupported-type）、
  `CanonicalJsonError`、`CanonicalJsonFailure`、`canonicalizeJsonValue(value, path, onInvalid)`、
  `stableStringifyJson(value, path?, onInvalid?)`；默认失败抛 `CanonicalJsonError`。
  `query.ts` 的 `canonicalizeQueryValue`/`stableStringify` 包装传入失败回调，抛
  `QueryContractError("query/invalid-value", path, message)`，四类 message 与现状逐字一致。
  `sha256.ts` 公开导出 `utf8Bytes`/`sha256Hex`；barrel 的 `sha256Hex` 改从 `sha256.js` 导出。
- **`IdentityRecordState`**：随 `StableIdLifecycleRecord`/`checkStableIdAllocation` 归
  `unpinned-identity.ts`（AIRR §4.1 已列该组），不属 canonical。
- **`RefScopeContractError.name`**：类标识符改 `UnpinnedRefScopeContractError`，但运行时
  `error.name` **保持 `"RefScopeContractError"` 不变**（D-R1A-4 运行时冻结）；由测试记录。
- **补充消费者**：identity-v2 的 10 个生产消费者为 `gs-feature-spi.ts`、
  `history-sketch-owner-v192.ts`、`query-v2.ts`、`query-resolve.ts`、`sketch-ir.ts`、
  `sketch-relations.ts`、`v2-fields.ts`、`LubanFeatureRpcInterface.ts`、
  `identity-lifecycle.ts`、`modeling/index.ts`；viewer 另有测试文件使用 v1 名与
  `SketchVertexRole`；`workspace.ts`/`adapters.ts`/viewer 测试的 identity 角色改用
  `SketchVertexRefRole`（词表不合并）。
- 以上为实现澄清，不改变 D-R1A-1..11、wire 值或冻结结论。

---

## 5. 跨仓影响与冻结

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | 导出名/模块集变化；wire 值不变；RPC `SketchRef`→`SketchSubEntityRef` | 无 | RPC 类型名变化 | build/typecheck/lint/unit + 6 个 freeze check + 导出重复扫描 | 同批 |
| viewer | **1 个生产文件 + 测试**（`modeling-selection-adapter.ts`）；`src/index.ts`/`selection/index.ts` 不改 | 无 | 无 | viewer build/test | 同批 |
| web | **import 级：v2 4 生产 + 5 测试/e2e；v1 1 生产 + 测试；`SketchRef` 12 生产（0 测试/e2e）**；注释/属性名匹配文件逐一核对；TS import 扫描 + `tsc` 清零 | 无 | 无 | web build/typecheck/unit；e2e 不 disable | shared 之后 |
| itwinjs-core | 无 | 无 | 无 | 无 | — |
| imodel-native | 无 | 无 | 无 | 无 | — |
| 私有 backend | `link:` 消费；配对分支编译/契约测试；同步 `RegionRef`/`SketchSubEntityRef` 等新名 | 无 | RPC 类型名 | 类别级构建/测试 | shared 之后、web 之前 |
| hub/DanQing | 无 | 无 | 无 | 无 | — |

### 5.1 冻结/生成物（实现 PR 同批）

| 产物 | 变化 | 操作 | CI |
|---|---|---|---|
| `modeling-contract-freeze.json` | 模块集：去 `identity-v2.ts`，增 `unpinned-identity.ts`/`legacy-identity.ts`/`canonical-json.ts`/`sha256.ts`（以 barrel 重导出图实际发现为准）；导出 token | `node scripts/check-modeling-freeze.mjs --update`（A0 评审，不在 CI） | `--check` |
| `contract-freeze.json` | RPC 导出声明变化（`RegionRefV2`→`RegionRef`、RPC `SketchRef`→`SketchSubEntityRef` 等） | 先 bump `interfaceVersion`，再 `node scripts/check-contract-freeze.mjs --update` | `--check` |
| `rpc-validator-freeze.json` | `v2-fields.ts` import/类型名变化，整模块哈希漂移 | `node scripts/check-rpc-validator-freeze.mjs --update` | `--check` |
| `v1-freeze.json` | 方法集不变；若分类不变则不动 | 仅核对 | `--check` |
| `contract-bundle.json` | 上述哈希/版本 | `node scripts/generate-contract-bundle.mjs` 后 `check-contract-bundle --mode ci` | `--check` |
| `docs/api-specs/luban-rpc.json` | schema 名变化 | `scripts/generate-openapi.ts` 重生成 | 无 CI drift 门（人工核对） |
| `scripts/naming-allowlist-baseline.json` | 路径/文件计数变化；identity 标识符净减少，残留 wire 字符串可能使单文件增加 | `node scripts/check-naming-allowlist.mjs --update --allow-increase "<reason>"`；reason 必须列出残留 wire 字面值 | `--check` |
| `docs/architecture/INTERFACE-FREEZE-MATRIX.md` | 记录导出名/版本 train 状态、RT-16 显式顶层导出声明、1.95.0 行 | 人工更新，与 CCB 记录一致 | 文档索引检查 |
| `docs/architecture/CONTRACT-CHANGE-BOARD.md` | 新增 CCB 条目：契约面、版本 bump、配对/回滚、证据与状态 | 人工登记（Approved 不等于已实现/已发布） | 文档检查 |
| runtime `error.name` | `PersistentRefV2Error`→`PersistentRefError`（非 wire，`identity-v2.ts` 运行时可见） | 代码 + 单测 | 单测 |

> **包版本口径**：`@luban-cad/shared` 为 link: workspace 包（package.json 1.0.0），跨仓版本权威是
> `LubanFeatureRpcInterface.interfaceVersion` + freeze/bundle；本切片不单独发布或 bump 包版本。
> 若 ARB 要求同步 bump 包版本，以 ARB 记录为准；不得把工作树 bump 当作已冻结/已发布。

**interfaceVersion 建议**：导出声明变化按契约规则 bump（建议 `1.95.0`）；但 1.93/1.94 未签，
CCB 必须在记录中明确“1.93–1.95 工作树 train 未冻结/未发布”，不得把 bump 当签署。若 CCB
选择暂不 bump，则本切片不得宣称契约已冻结，且 freeze 更新仅作为工作树登记。

> **2026-12-14 后续**：1.93–1.95 已按 X-43 签署（QA/Legal excluded）；1.95 已 push 并随
> 公开预览候选 `backend-20261214-r1a` 发布（Pre-release，非生产）。上述“未签/未发布”
> 保留为起草时决策记录，不覆盖头部“2026-12-14 后续状态”。

**配对顺序**：shared 合并 → 私有 backend 配对编译/测试 → viewer → web；backend 先于 web 发布；
本轮无发布。`LubanRpcInterface` 1.1.0 外部消费者未被本切片触碰；在清单枚举前不删除/不改名。

---

## 6. 数据、事务与安全

- **数据事实源**：不变；无 schema/params 迁移，无新字段，无 BIS 变更。
- **旧文档**：X-41 只读解码保留；`classifyLegacyRef` 仍是纯分类器，不分配/不写/不解析几何；
  旧数据形状只在 `legacy-identity.ts`，不得被新功能消费。
- **事务/Undo**：本切片无运行时写路径变化；不新增事务、undo 或租约逻辑。
- **权限/密钥/审计**：无新增；公开仓不写私有路径、密钥、native 证据、客户数据。
- **安全负例**：`bodyKey`/`nodeId/entityId`/`regionIndex`/`localId`/`FeatureTreeEntry.id`
  继续被 runtime ref 拒绝；`refVersion:3`、缺 `paramsVersion`、混合 v1/v2 继续 fail-closed。

---

## 7. 测试与证据计划

> 以下为**计划**；当前均未执行，不得写 PASS。

1. **shared 单元/契约**：identity/identity-lifecycle/query/query-engine/query-resolve 既有测试改名后全绿；
   新增/保留负例：`refVersion:3` 拒绝、RefScope 缺 pin 拒绝、RegionRef 缺 `paramsVersion` 拒绝、
   `designHash` 格式拒绝、legacy 字段拒绝、`classifyLegacyRef` 零分配/只读、query `Query*` 解析往返。
2. **转换层 golden**：`adapters`/`reference-target` 的 round-trip、缺失 scope/位置引用/legacy 字段
   fail-closed 行为逐字不变；不得把 canonical pinned ref 接入 v1 边界。
3. **wire/运行时冻结**：canonical JSON/hash golden 逐字节不变；`QueryContractError` 的
   code/path/message 不变；错误码字符串值快照不变；`PersistentRefError.name` 测试。
4. **导出面**：TS build + 显式 export 重复扫描；`SketchRef`/`MateConnectorRef`/`TopologyRef`
   等顶层名字唯一（§4.6）；`modeling/index.ts` 显式导出 sketch-ir `SketchVertexRole`（RT-16），
   `packages/shared/src/index.ts` 显式导出 `SketchSubEntityRef`（不再有 RPC `SketchRef`）；
   viewer/web 消费方编译。
5. **构建**：shared build/typecheck/lint；viewer/web build/typecheck；editor 无改动。
6. **冻结检查**：`check-modeling-freeze`、`check-contract-freeze`、`check-rpc-validator-freeze`、
   `check-v1-freeze`、`check-contract-bundle --mode ci`、`check-naming-allowlist --check` 全绿。
7. **naming gate**：基线 net decrease；若 `identity.ts` 因残留 wire 字符串出现单文件增加，
   `updateReason` 必须逐项列出，独立评审确认“增加仅来自 wire 字面值而非标识符”。
8. **迁移清零**：用 **TS import 说明符扫描** §4.8 的必须修改集（shared/viewer/web），旧名清零；
   注释/属性名匹配逐条核对并记录；测试/e2e 同步，不得 skip/grepInvert。
9. **X-41 只读**：identity legacy cases（identity.test.ts）、sketch legacy tests 与一个 v1 文档
   params 只读解码负例通过；若无独立公开 fixture，登记缺口并在 R1-3 补，不得宣称完整旧文档回归。
   **行为验证（2026-12-14，一次性临时 v1 StandaloneDb fixture，已脱敏）**：旧 v1 Part Studio
   经真实 5301/MS 1.95 打开；v1 只读横幅；tree 草图/拉伸为 legacy；`getFeatureTree` 无
   v2 字段；`getSketch` 返回 legacy DTO；`getSketchDesign` 不可用；**零**
   applyFeatureOp/save/push/undo 帧、Hub changesets **0**；编辑/undo/redo 禁用。
   **检查入夹具缺口仍在**：公开仓现有 `.bim` 均无 Sketch；需私有 fixture generator 生成
   `legacy-sketch-v1` `.bim` + `legacy-document-readonly.spec.ts`；登记 R1-3，
   不宣称可复现闭环。
10. **跨仓**：私有 backend 配对分支编译 + 契约测试（类别级结果）。
11. **真栈**：触碰 RPC 声明，完成前须执行真栈 smoke（打开文档、createSketch/applyFeatureOp/
    getFeatureTree 至少一条路径）；若未执行，PR 写“未执行”，不得写 PASS，且不得宣称完成。
12. **独立评审**：未参与实现的评审子代理 + 人类包/模块 owner；子代理评审不替代签字。

> **Lint 登记（2026-12-14）**：本切片引入的 4 个 `sort-imports` 错误已修复；`@luban-cad/shared`
> lint 剩余 8 个 main 上既有错误（`opDsl.test.ts:411`、`sketch-v2-delete.test.ts:16/28`、
> `LubanFeatureRpcInterface.test.ts:804`、`LubanFeatureRpcInterface.ts:1072`、
> `v2-fields.ts:4375/4406`、`sketch-v2.test.ts:560`），本切片未新增；A5 的 lint 判据为
> “无新增错误”，既有债务独立清理。

> **执行结果（2026-12-14，类别级/脱敏）**
> - 私有 backend 配对：配对分支（本地，未 push）`tsc` build 0 错误；定向 12+11 文件
>   **502/502** 测试通过；全量 **7152/7183**，5 个既有 native/kernel 失败（N9 save guard、
>   sweep frame、twist NAPI×2、model-ir case evidence）所在文件不导入任何改名符号，与本
>   改名无关。未写私有路径/SHA。
> - 真栈：source-mode MS `/health` 200；`/rpc/metadata` 命中
>   `LubanFeatureRpcInterface-1.95.0-`；当前 web 重建（B-model/E2E hooks，构建内
>   `interfaceVersion 1.95.0`）并重建容器；`verify-stack` **17/18**（唯一 WARN：Hub 镜像
>   陈旧，非 R1）。`e2e/n3b-zero-write.spec.ts` **2 passed / 30.4s**：真实打开 seed 文档、
>   两次 `getFeatureTree`，基线后 `writeFrames=1` 且零写 IPC 帧、`tree unchanged=0`；
>   scope/dbKey 已脱敏。
> - 未执行：artifact-mode/release 发布；X-41 旧文档只读**行为已在本日验证**，检查入
>   `.bim` fixture 仍缺（R1-3）。
> - 签字：Owner/CCB/ARB `chenjinxian` 2026-12-14 签署（X-43 单人项目；QA/Legal 不在内）。

---

## 8. 回滚与发布

- **回滚方式**：本切片是一个 shared 原子 rename 提交（外加同批冻结/基线/消费方），整体 revert；
  `--update` 的 freeze/bundle/baseline 同批回滚；私有 backend 配对分支成对回滚。
- **数据回滚**：无迁移、无 schema 变化、无数据写入，故无数据回滚。
- **兼容窗口**：JSON 字节不变，旧/新进程在 wire 层可互读；TS API 层要求 shared→backend→web 同批。
- **发布**：不发布、不打 tag、不 push；1.92 回滚对与 2.0 paired release 仍“未建立”，
  本 AIRR 不改变该结论；R5 发布门另行取得。

---

## 9. 风险与阻断

| 风险/阻断 | 影响 | 处置 |
|---|---|---|
| Owner 未授权实现 | 不能开工 | 本 AIRR 作为申请；§10 决策签字后才实现 |
| RPC 导出声明变化需 CCB | freeze 更新与 interfaceVersion 需签署 | CCB 记录；不把工作树 bump 当冻结 |
| 私有 backend 未配对 | 合并会破坏 consumer | 配对分支编译/测试为合并前置；未完成不合并 |
| naming baseline 文件搬迁被拦截 | CI 红 | 真去代际 + 带 reason 的评审更新；独立评审确认净减少 |
| `SketchVertexRole` 顶层语义变化 | 消费方编译破坏 | 全仓一次性改；RPC 已用 sketch-ir 版；viewer/web 检索确认 |
| RPC `SketchRef` 改名波及 12 个 web 生产文件 | 机械改动/漏改 | 类型检查 + import 扫描清零；web sketch 工具同批 |
| canonical JSON 下沉改变错误类型或字节 | 查询摘要漂移 | 失败回调保留 `QueryContractError` code/path/message；golden 逐字节回归 |
| `stableStringify` 下沉引发大范围 import 变更 | 机械改动风险 | 独立提交内按文件清单执行；build/typecheck 兜底 |
| 1.93/1.94 未签 + 新增 1.95 | 版本债叠加 | 明确“未冻结/未发布”；由 CCB 决定 bump 时点 |

---

## 10. 决策请求（Owner/ARB/CCB）

| ID | 决策 | 推荐 | 备选/后果 |
|---|---|---|---|
| D-R1A-1 | 采用 §4.2/§4.3 canonical/`Unpinned*`/`Legacy*` 命名映射与 §4.6 同名处置 | **批准** | 否则继续双 union/代际名，违反 P0-11/ADR |
| D-R1A-2 | `SketchVertexRole` 冲突：identity 版改 `SketchVertexRefRole`，顶层归 `sketch-ir` | **批准** | 保持现状则 RT-16 未闭合 |
| D-R1A-3 | 将 canonical JSON/hash 原语下沉到 neutral 模块，直改全部 import（无 shim）；精确 move set 见 D-R1A-11 | **批准** | 否则 canonical identity 反向依赖 v1 query |
| D-R1A-4 | wire 字面值（错误码/`"v2"`/`queryVersion`）本切片冻结，2.0 paired 再改 | **批准** | 现在改=未配对 breaking，禁止 |
| D-R1A-5 | interfaceVersion bump 与 freeze `--update` 同批；CCB 记录 1.93–1.95 未冻结 train（2026-12-14 后续：1.93–1.95 已签 X-43；1.95 预览候选已发，非生产） | **bump 1.95.0，标注未冻结** | 不 bump 则本切片冻结/发布口径存疑 |
| D-R1A-6 | naming baseline 允许“仅 wire 字面值”单文件增加，标识符净减少 | **批准** | 否则无法在保留 wire 的前提下搬迁 |
| D-R1A-7 | 私有 backend 配对编译/契约测试为合并前置；真栈 smoke 须执行或显式“未执行” | **批准** | 无配对不合并 |
| D-R1A-8 | R1-1a 不含 `query-v2→query`/持久化/引擎迁移；R1-1a 期间 `query.ts` 冻结（只允许本切片改名与测试修复） | **批准** | 合并/新消费者会破坏 v1 持久化读或形成新双轨 |
| D-R1A-9 | RPC v1 `SketchRef` 改名 `SketchSubEntityRef`，释放 canonical `SketchRef`；JSON 不变，配对更新 | **批准** | 不改则 canonical `SketchRef` 被顶层遮蔽，A1 失败 |
| D-R1A-10 | adapters/reference-target 保持 v1/unpinned 语义，仅重命名方向性函数；禁止接入 canonical pinned ref | **批准** | 接入会改变 ReferenceTarget/选择转换行为 |
| D-R1A-11 | 移动 `canonicalizeJsonValue`/`stableStringifyJson`/`utf8Bytes`/`sha256Hex`；`query.ts` 包装保持 `QueryContractError` code/path/message 逐字不变 | **批准** | 只移动 `stableStringify` 会造成 neutral→query 依赖或错误类型漂移 |

**Owner 签字**：**2026-12-14 批准 D-R1A-1..11 并授权实现**（本轮 Owner 指令）。
**ARB/CCB**：**2026-12-14 signed by `chenjinxian`（X-43 单人项目；QA/Legal 不在内）**。
**结论**：批准实现；D-R1A-7（私有配对/真栈）与独立评审门已完成；2026-12-14 已 push 并
发布公开预览候选 `backend-20261214-r1a`（Pre-release，非生产）；仍非工业冻结/生产发布。

---

## 11. 不宣称

- 不宣称本 AIRR 已批准、已开工、已实现、已冻结、已发布。
- 不宣称任何能力 `supported/full`、旧文档迁移已批准、1.92 回滚对存在、2.0 paired release 已发生。
- 不宣称测试/构建/真栈已执行；本文件无 PASS、无测试计数、无产物。
- 不包含私有源码、私有路径、密钥、native 构建证据或客户数据。
