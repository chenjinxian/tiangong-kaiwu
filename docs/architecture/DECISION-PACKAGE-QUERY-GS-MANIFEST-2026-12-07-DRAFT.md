# 查询 / GeometryService / Feature Manifest 下一架构门决策包（DRAFT）

> **RED-TEAMED 2026-12-07;** findings at `AG1-DRAFT-REDTEAM-2026-12-07.md`; open Owner questions remain open;
> this file is still DRAFT. Relevant findings: **C07** (compiled refs vs ADR-MAP-06)、
> **H03** (GS artifact store)、**H04** (contractHash handshake)、**H05** (Q-7 sourceToken/journal
> 前置)、**H09** (1.0.4 版本)、**H11** (EvalRequest 形状)、**M01/M04/M07/M08/M09/M10/M12**、**L03/L04**。
>
> **OWNER APPROVED 2026-12-07（scoped）**：Owner chenjinxian 已批准本包全部推荐项
> （见 `AG1-OWNER-DECISIONS-2026-12-07.md` §2）；仍须新立 Q-7 ADR、修订
> ADR-MAP-06/16 与 ADR-G2-01、完成接口冻结/配对发布与 Security 评审。未列明子问题仍 open。
>
> **状态：Owner 已批准推荐项；实现待 ADR/AIRR/冻结（ARB/Security 未签）。**
> 本文件是 **owner-ready 决策草案**，不是 AIRR 批准、不是 ADR 批准、不是接口冻结、
> 不是实现授权、不是 release 或 Gate 证据。任何“建议”都不代表 Owner 已选择；
> 任何“推荐”都不改变既有 ADR/AIRR 的批准状态。
>
> 日期：2026-12-07
> Owner：TBD（未签）
> ARB：TBD（未签；如 Owner 指定 owner-acting，仍不是独立 ARB 意见）
> 范围：以下四个下一架构门的决策选项、推荐、影响面、所需 AIRR/ADR、测试/证据计划、
> 风险与明确不宣称：
> 1. **Q-7**：`resolveQuerySpec` RPC 的接口形态、版本、MS/GS 所有权、preview/compile、
>    错误/原子性、安全/scope；
> 2. **N-4**：Query BIS/schema/migration 的锚点存储、复合锚点、迁移/回滚、旧 fixture；
> 3. **GeometryService（WBS D-03..D-05；ADR-MAP-02 为契约基础）**：进程/worker 拓扑、
>    请求/回执协议、取消/背压、op-local QueryEngine、写回事务边界；
> 4. **Feature Manifest**：机器可读 manifest 与生成 registry 的关系、hash/运行时握手、
>    NR-001..010 裁决路径、shadow generator 路径。
>
> **依据（公开、脱敏）**：
> - `docs/architecture/MAP-FULL-WBS-2026-12-06.md`（B-05/B-06、C-01/C-02、D-03..D-05）
> - `docs/architecture/ADR-MAP-01-feature-op-layer-and-four-planes-DRAFT.md`（Owner approved 2026-12-05）
> - `docs/architecture/ADR-MAP-02-geometry-service-process-topology-DRAFT.md`（Owner approved 2026-12-05）
> - `docs/architecture/ADR-MAP-03-persistent-identity-and-reference-service-DRAFT.md`
> - `docs/architecture/ADR-MAP-06-query-selection-algebra-DRAFT.md`
> - `docs/architecture/ADR-MAP-07-interface-registry-and-feature-op-sdk-DRAFT.md`（Owner approved 2026-12-05）
> - `docs/architecture/ADR-G2-01-feature-manifest.md`（Proposed；未 ARB 签字）
> - `docs/architecture/FEATURE-MANIFEST-V0.md`（Proposed；未 ARB 签字）
> - `docs/architecture/AG1-B0-QUERY-ERRATA-AND-DESIGN-2026-12-06.md`（Q-1/Q-2 Owner approved 2026-12-06；Q-7/N-4 仍为 B1 门）
> - `docs/architecture/AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md`
> - `docs/architecture/AG1-IMPL-DESIGN-SKETCH-QUERY-2026-12-06.md`
> - `docs/architecture/AG1-CONTRACT-HARDENING-2026-12-06.md`
> - `docs/architecture/AG1-PHASE-B-STATUS-2026-12-06.md`
> - `docs/architecture/ADR-MAP-16-rpc-v2-additive-fields-DRAFT.md`（**DRAFT / Proposed；Owner/ARB 未签**；
>   其“不新增任何 RPC 方法”是未批准非目标，**不是**已批准的“no new methods”决定）
> - `docs/parity/part-studio-interface-registry.json`
> - `docs/parity/part-studio-interface-needs-review.json`
> - `docs/architecture/PART-STUDIO-INTERFACE-RECONCILIATION-CLOSURE-2026-12-06.md`
>
> **边界声明**：本文件只使用公开仓内可复核的类别级事实；不包含私有仓路径、源码、
> 密钥、token、native 构建证据或客户数据。私有 backend/schema/GS 相关实现只按
> 角色与契约类别描述，不写入任何私有路径。

---

## 0. 决策总览与效力

### 0.1 当前事实基线（起草时点；决策前必须复核）

| 事实 | 起草时点状态 | 来源/说明 |
|---|---|---|
| `LubanFeatureRpcInterface` | **1.88.0**（源契约）；本地 artifact 1.86.0、已发布 artifact 1.85.0 | `INTERFACE-FREEZE-MATRIX.md`、`AG1-PHASE-B-STATUS-2026-12-06.md`；artifact 与源码不一致是发布硬前提，不在本包解决 |
| `resolveQuerySpec` | **不存在**；现有只有 `resolveFaceRef`/`resolveEdgeRef` 单子实体解析 | `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` |
| Q-7 / N-4 | **未批准，B1 实施门** | `AG1-B0-QUERY` 批准矩阵；ADR-MAP-16 §2.4 |
| Query 后端 resolver | 私有 backend **StandaloneDb-only 第一切片**已实现；无 RPC/QueryEngine/GS/迁移/真栈 | `AG1-B0-QUERY` §9.4（类别级） |
| GeometryService | **未实现**；ADR-MAP-02 的进程拓扑/协议已作为契约获 Owner 批准，但 D-03..D-05 仍是 NEXT | `ADR-MAP-02`、WBS D-03..D-05 |
| Feature Manifest | **未实现**；无机器可读 manifest、生成器、manifest hash 或运行时握手 | `ADR-G2-01` §6、`FEATURE-MANIFEST-V0` §2（F8/F9） |
| Part Studio registry | 126 行（122 非 X + 4 X）；`schemaVersion:1`；**没有 `registryVersion`**；`reconciliation=unreconciled`；全部 `paramsVersion=0`；NR-001..010 未裁决 | `part-studio-interface-registry.json`、`part-studio-interface-needs-review.json`、对账闭合报告 |
| 21 FeatureType / opDsl | 21/21；shared 仍 `strict:false`；多个手写注册点仍在 | `FEATURE-MANIFEST-V0` §1.2/§2 |
| Gate | **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；无 release** | WBS 当前执行边界、`AG1-PHASE-B-STATUS` |
| 许可/接入 | ACIS 仅 Modeler + Polyhedra；STEP/healing/OCCT/Slvs 等仍按 blocked 处理；TrueForm/绳墨是私有仓未接入/未切换能力 | `ADR-MAP-10`；X-05/X-08 等 |

> 上述版本/测试计数会随并行工作变化；**任何 Owner 签字前必须按当日源文件与契约门
> 复核**，不得把本表当冻结证据。

### 0.2 本包要 Owner 决定什么（不做决定时的默认行为）

| 决策 ID | 决策问题 | 推荐（DRAFT） | 不决定时的默认 |
|---|---|---|---|
| Q7-D1 | `resolveQuerySpec` 是否新增公共 RPC，挂在哪里 | A：现有 Feature RPC 上 additive 只读方法 | 不新增 RPC；只能走 FeatureOp 内部解析/现有读面 |
| Q7-D2 | 新 RPC 的版本与发布方式 | additive minor + 配对发布 + freeze/bundle 同 PR | 不接线、不 bump |
| Q7-D3 | preview/compile 是否独立语义 | 共用同一 resolver；preview 零写；commit 在 FeatureOp 内重解析 | preview 不实现 |
| Q7-D4 | 查询复杂度/安全上限 | 服务端强制深度/节点/结果/时间/配额上限；数值待 Owner + S-4/AT-12 | 仅设计，不对产品开放 |
| N4-D1 | QuerySpec 与 compiled refs 的存储地位 | A：QuerySpec 是唯一设计事实；compiled refs 只入可丢弃 Cache；Receipt 只存 digest（**与 ADR-MAP-06 可选持久 compiled 冲突；见 C07**） | 不写 schema/迁移 |
| N4-D2 | Query 的 BIS/schema 放置/版本 | A：additive 宿主复用，不新建第二套 Query schema；**schema 版本待 N-4 schema ADR**（1.0.4 累积类集 vs 1.0.5/独立 Query schema；M3 已使用 1.0.4） | 不写 schema |
| N4-D3 | 复合锚点/OutputRef 是否持久展开 | A：resolver 重算；不持久展开；OutputRef 仅 companion/cache/receipt | 不得实现复合锚点 |
| N4-D4 | 迁移/回滚范围 | A：唯一映射才迁移；一次性 nodeId 迁移；无 downgrade；旧 fixture 全读 | 不迁移、不新写 |
| GS-D1 | GS 进程/worker 拓扑 | A：同机 GS 进程池；MS 唯一可写；Slvs 独立 worker | 不实现 GS（in-MS 同接口原型也不启动） |
| GS-D2 | 请求/回执协议 | A：typed IPC + `EvalRequest`/`ArtifactManifest` + CAS locator | 不跨进程 |
| GS-D3 | 取消/背压 | A：有界队列 + admission + queued deadline + kill worker 硬超时 | 不承诺取消/超时 |
| GS-D4 | op-local QueryEngine | A：GS 在 GeometryContext/id-map 内求值；无回调 | op-local 返回 unsupported |
| GS-D5 | 写回事务边界 | A：MS 事务内重查 token/command/lease/config/digest；零写失败 | 拒绝 GS 结果 |
| MF-D1 | manifest 与 registry 的单一来源 | A：registry 为 122 接口目录 authoring source；`FeatureManifestSet` 为 21 个可执行类型的生成投影 + 可执行 overlay | 不生成 manifest，registry 保持 unreconciled |
| MF-D2 | hash/运行时握手 | A：canonical `manifestHash` + `interfaceVersion` + `sharedPackageVersion`；off/shadow/enforce | 无握手；发布门仅现有 RPC freeze |
| MF-D3 | NR-001..010 如何裁决 | A：逐项 live UI 证据或 Owner 产品裁决；裁决前 `paramsVersion=0`、不冻结、不记 full | 字段保持 blocked |
| MF-D4 | shadow generator 路径 | A：先 shadow 临时目录 diff，不消费；单特征 pilot 后才接生成物 | 不做生成器 |

> **REQUIRES OWNER/ARB DECISION (H09)：** “additive 1.0.4”不是已裁决项。M3 已向
> `LubanCAD 1.0.4` 加入 sketch 类；若再把 Query cache/receipt 加入同一 1.0.4，会形成
> 两个不同类集的“1.0.4”。Owner/schema ADR 必须在 (A) 1.0.4 累积类集（定义 pre-N4
> 1.0.4 失败码/重建策略）与 (B) 1.0.5 或独立 Query schema 之间选择；旧 fixture 必须覆盖。

### 0.3 共同硬约束（适用于本包全部推荐）

1. **P0-04 先论证后编码**：Q-7 新 RPC、N-4 schema/迁移、GS 进程/协议、manifest
   生成器均需先有 AIRR/ADR；本包本身不是 AIRR/ADR，不授权开工。
2. **P0-05 单一写管道**：参数化写仍只走 `LubanFeatureRpcInterface` FeatureOp；
   Q-7 只读解析不得变成第二套写路径；GS 的 op 是 FeatureOp 内部求值接口，
   不是第二套公共建模 API。
3. **P0-06 单一事实源**：QuerySpec/设计意图是事实；compiled refs、bindings digest、
   artifacts 是派生/回执；不得双写。
4. **P0-07 契约唯一**：新 DTO 只进 `@luban-cad/shared`；bump 版本 + 双端同发布；
   `contract-freeze.json`/bundle 同 PR；不得出现并行 REST DTO。
5. **P0-09 许可边界**：ACIS 仅 Modeler + Polyhedra；STEP/healing/OCCT/Slvs 等按
   既有 blocked 处理；TrueForm/绳墨是私有仓未接入/未切换能力，按“未接入”处理；
   本包不新增任何 native/许可面。
6. **P0-10 可撤销/HITL**：任何写操作走标准事务；不可逆操作需例外登记 + 预览→确认→
   提交 + 审计；Q-7/N-4/GS 均不得以“只读/缓存”名义绕过写租约/ACL。
7. **证据诚实**：shared 契约测试、harness、StandaloneDb fixture 不是产品/真栈/
   Gate 证据；触碰 iModel/RPC/schema/事务的改动必须有真栈计划与执行记录。

### 0.4 依赖顺序（建议，不是排期承诺）

```text
Q-7 决策/ADR ──► Q-7 shared DTO + RPC 版本 ──► backend handler 接线 ──► web 只读消费
       │
       ├──► N-4 schema/迁移 ADR ──► QuerySpec 持久化/迁移 ──► 产品写路径
       │
       └──► GS D-03..D-05（B-05/D-01 之后；ADR-MAP-02 已批）──► GS 进程池/写回
Manifest（可并行，shadow-only）──► NR 裁决 ──► enforce 需 G1/S-G2-01/ARB/Owner
```

- Q-7 与 N-4 可并行设计，但**Q-7 的 RPC 不得绕过 N-4 的 schema/迁移门**；
- **Q-7 还需要最小持久 journal/sourceToken/historyPosition 前置**（ADR-MAP-02 §2.4、
  ADR-MAP-09 §2.3；AG2/AG3）。未就绪前 Q-7 只能使用合成/内存序号，不得用于写回或
  幂等判定（H05；见 §1.10 与 §5.4）；
- GS 的 op-local runtime 不得早于 B-05 Query 契约与 D-01 ordered history；
- Manifest 的 shadow generator 可最早开始，但 **enforce/冻结不得早于 G1**；
- 任何顺序调整都必须重新检查是否引入第三套语义或第二事实源。

---

## 1. Q-7：`resolveQuerySpec` RPC

> WBS 映射：B-05（Query/Selection 引擎）的 Q-7 实施门；与 B-06（shared 契约/DTO）
> 和 ADR-MAP-16（Feature RPC）交叉。

### 1.1 问题与当前事实

**问题**：文档锚点 QuerySpec 的 resolver 是否需要公共 RPC；若需要，接口形态、版本、
MS/GS 所有权、preview/compile、错误/原子性、安全/scope 如何定义。

当前事实：

1. `LubanFeatureRpcInterface` 只有 `resolveFaceRef`/`resolveEdgeRef` 两个单子实体
   解析方法；没有 QuerySpec 级解析。
2. shared 已有 `QuerySpecV2`、`QueryResolutionV2`、`ResolvedAnchorBindingV2`、
   `ResolvedOutputAnchorBindingV2`、`computeQueryResolutionDigestV2`、
   `validateResolvedAnchorBindingsV2` 等契约；但**没有 preview/compile API**，
   `preview:` nodeId 被 parser 拒绝。
3. 私有 backend 已有 StandaloneDb-only resolver/preflight/写回重查切片；**不是
   RPC、不是产品路径、不是真栈证据**。
4. ADR-MAP-06 §2.5/§3.7 已决定两层解析：MS 只解析文档锚点；GS 在
   GeometryContext/id-map 上解析 op-local；MS 下发 `resolvedAnchorBindings[]`，
   GS 不回调。
5. ADR-MAP-16（**DRAFT / Proposed；Owner/ARB 未签**）把“不新增任何 RPC 方法”列为
   **未批准非目标**；它不是“已批准的不新增方法决定”。Q-7 若新增 RPC，必须先立实现级
   ADR，并在文字上显式修订/替代 ADR-MAP-16 §2.4 的该非目标（P0-04）。本决策包不改变
   ADR-MAP-16 的 DRAFT/未签状态。

### 1.2 接口形态选项

| 选项 | 形态 | 结论 | 理由 |
|---|---|---|---|
| **Q7-A（推荐）** | 在 `LubanFeatureRpcInterface` 上新增 **additive 只读方法** `resolveQuerySpec`；请求/回执使用 shared QuerySpecV2/QueryResolutionV2 类型 | **推荐** | 单一面公共 RPC 面；复用现有 ACL/握手/客户端注册；`resolveFaceRef`/`resolveEdgeRef` 已在此接口；方法语义是读/预检，不违反 P0-05 |
| Q7-B | 不新增 RPC；resolver 只在 MS 内部，由 FeatureOp preview/commit 解析；UI 只消费现有读面/树 | 备选（短期） | 不增加公共面；但选择/预检 UI 无法独立解析 QuerySpec，容易退回前端候选枚举（Q-6 风险） |
| Q7-C | 新建独立 `LubanQueryRpcInterface`，独立版本/ACL/限流 | 备选（若查询面增长） | 查询与写 RPC 解耦，便于独立配额/演进；但新增接口、契约冻结、客户端注册与双端发布成本高；若只有 1–2 个方法则过度设计 |
| Q7-D | 扩展 `resolveFaceRef`/`resolveEdgeRef` 接受 QuerySpec | **拒绝** | 破坏单子实体语义；无法表达 scope/config/binding/digest；会使旧方法承载完全不同的契约 |

> **REQUIRES OWNER/ARB DECISION (M12)：** Q7-A 需 Owner 单独选择，并显式写明“修订/替代
> ADR-MAP-16（DRAFT）§2.4 的 no-new-method 非目标 + 新 Q-7 ADR + 版本 bump”；不得把
> Q-7 与 N-4/GS/Manifest 打包成一次默认批准，也不得把 ADR-MAP-16 的 DRAFT 非目标
> 当作已批准约束。若 Owner 不选择 Q7-A，应选 Q7-B（内部 resolver），不得静默新增方法。

### 1.3 推荐：Q7-A（additive 只读方法）

推荐在 `LubanFeatureRpcInterface` 上增加**一个**只读方法，不增加写方法、不改变现有
方法签名/返回类型。建议形状如下（**契约草案，不是产品代码**；最终字段以 shared/ADR
评审为准）：

```ts
// 设计草案；不是已实现代码
resolveQuerySpec(
  iModelKey: string,
  request: QueryResolveRequest,
): Promise<QueryResolveResponse>

interface QueryResolveRequest {
  scope: PersistedRefScope;          // 完整、pinned；禁止 head fallback
  spec: QuerySpecV2;                 // { queryVersion: 2, query }
  sourceToken: SnapshotToken;        // { changesetId, journalSeq, sessionId, branchId }
  config: ConfigContext;             // 显式 config context
  historyPosition: number;
  readConsistency: "mvccPinned" | "recheckAndRetry";
  purpose: "preflight" | "selection";// 都是只读；不新增 commit 语义
  previewOnly?: boolean;             // true 时允许 preview: nodeId；不持久化
  clientCaps?: {
    maxQueryVersion: 2;
    supportedAnchorKinds: string[];
    topologyCarrier: "topologyBinding" | "unsupported";
  };
  limits?: QueryLimits;              // 客户端建议值；服务端必须 clamp
}

interface QueryResolveResponse {
  resolutionVersion: 2;
  // "blocked" 是请求级失败（无效请求/版本/限流/能力），不是 QueryResolutionV2
  // 四态的替代；四态仍以 resolved/stale/ambiguous/unsupported 为准。
  status: "resolved" | "stale" | "ambiguous" | "unsupported" | "blocked";
  reason?: string;
  queryHashRoot?: string;
  resolutionDigest?: string;
  bindings: ResolvedAnchorBindingV2[];          // 每个 anchor 恰好一条
  outputAnchorBindings?: ResolvedOutputAnchorBindingV2[];
  refs?: PersistentRefV2[];                     // 仅 compiled 投影；不是事实
  outputRefs?: OutputRef[];                     // 仅 companion/cache 投影
  cardinality?: QueryCardinality;
  diagnostics: QueryDiagnostic[];
  resolverVersion: string;
  previewOnly?: boolean;                         // 回显；true 时不得持久化
  limitsApplied?: QueryLimits;                   // 服务端实际生效值
}
```

关键约束：

1. **一个请求只回答一个 QuerySpec 的解析/预检**；不执行写、不建 ledger/记录/aspect/
   事务。
2. **`bindings` 按 nodeId 对号**；`refs`/`outputRefs` 只是 compiled 投影，不是事实源；
   调用方不得把 `refs` 当持久选择或 stale fallback。
3. **previewOnly 与 commit 分离**：`previewOnly:true` 只用于 UI 预检；`preview:` nodeId
   只在该模式合法；commit 路径必须由 FeatureOp 在写事务内重新解析，不能复用 preview
   结果。
4. **无 op-local**：Q-7 只暴露 MS 文档锚点解析；混合树/op-local 返回
   `unsupported(op-local-domain)`；GS 不在本 RPC 的调用链内。
5. **不新增 `resolveQuerySpec` 以外的公共方法**；若 Owner 选择 Q7-C，则整个方法集
   移入新接口，不得两边并存。
6. **前置依赖（H05）**：请求中的 `sourceToken{changesetId,journalSeq,sessionId,
   branchId}` 与 `historyPosition` 需要最小持久 journal sequence（ADR-MAP-02 §2.4/
   ADR-MAP-09 §2.3；AG2/AG3）。当前 FeatureOp envelope 未实现；未就绪前只读 RPC
   不得使用合成/内存序号，也不得把 Q-7 结果作为写回依据。

### 1.4 版本与发布

| 项 | 推荐 |
|---|---|
| 版本 | `LubanFeatureRpcInterface` additive minor bump（例如 1.88.0 → 1.89.0；具体版本由 CCB 定，不在本包冻结） |
| 契约 | DTO/方法加入 shared；`contract-freeze.json`、`docs/contracts/contract-bundle.json`、`INTERFACE-FREEZE-MATRIX.md` 同 PR |
| 握手 | 旧 backend 不能服务新 web（minor 方向由 iTwin 握手保证）；新 backend 可服务旧 web（旧 web 不调用新方法）；不得声称“精确握手保护” |
| 能力门 | 请求/回执携带 queryVersion/topologyCarrier 能力；服务端对未知高版本 fail-closed；不得把 v2 结果下发给未声明能力的客户端 |
| 发布 | shared → backend → web 同批；clean bundle + release/manifest 记录；本包不授权发布 |
| 冻结 | 本包不冻结格式；字段形状经 ADR/契约评审后生效；不得以本包替代 ADR |

> 若 Owner 选择 Q7-C，则新增 `LubanQueryRpcInterface` 的版本/冻结/发布规则同上，
> 但需要独立接口注册与兼容矩阵；不得把现有 Feature RPC 的方法复制到新接口形成双入口。

### 1.5 MS/GS 所有权

| 角色 | 职责 | 禁止 |
|---|---|---|
| MS（modeling-server） | 文档锚点解析、preflight、Query Variable 可见性、binding/digest、写回重查、ACL/租约 | 不解析 op-local；不把解析塞进写事务外的缓存作为事实；不隐式 rebuild |
| GeometryService | **不在 Q-7 内**；只在 `EvalRequest` 内求值 op-local QuerySpec，按 `resolvedAnchorBindings[]` 对号 | 不回调 MS；不持 briefcase；不暴露公共 RPC；不分配持久 ID |
| 专用 Slvs worker | 草图求解；与查询解析无关 | 不并入 GS 通用 worker；不处理 QuerySpec 文档锚点 |
| shared | 纯契约/解析/校验/hash/digest | 不执行文档/内核查询；不建第二套 runtime |
| web | 选择/预检 UI；只读消费解析结果 | 不自行传播/枚举后持久化；不把 preview 结果当 commit 事实 |

### 1.6 preview/compile 语义

推荐：

1. **preview 与 commit 共用同一 resolver/validate/plan 路径**；preview 只是
   `previewOnly:true` 的零写调用。
2. **compile 是 shared 纯函数**（`compileQuerySpec` 概念）；可在客户端/服务端调用；
   MS 在 FeatureOp 内必须重新 compile + resolve，不信任客户端 plan。
3. Q-7 的响应可以包含 plan 摘要（planId/node 表），但 **plan 不持久化**；
   `compiled` refs 只作为 cache 投影。
4. preview 失败零写、零部分 refs；不得把 preview 的 bindings 写回 params；不得把
   preview 结果作为 commit 的 stale fallback。
5. commit 路径仍在 FeatureOp 写事务内；若 Q-7 选择只读方法，则 FeatureOp 不得“调用
   Q-7 然后直接写”，必须自己在同一事务内重新解析/重查。

### 1.7 错误与原子性

1. **全有或全无**：一个请求内任一 anchor 失败 → 整体状态为 stale/ambiguous/
   unsupported/blocked；不返回部分 refs 让调用方拼装。
2. **零写**：preview/preflight/失败路径零存储写、零缓存写、零事务。
3. **稳定错误码**（建议；最终以契约评审为准）：
   - `query/invalid-request`、`query/unknown-key`、`query/unsupported-version`
   - `query/missing-node-id`、`query/duplicate-node-id`
   - `query/missing-anchor-binding`、`query/duplicate-anchor-binding`
   - `query/anchor-query-hash-mismatch`
   - `query/stale`（missing/revision/deleted）、`query/ambiguous`、`query/unsupported`
   - `query/op-local-domain`
   - `query/legacy-unresolved`、`query/forbidden-fallback`
   - `query/limit-exceeded`（新增建议码；见 §1.8）
   - `query/stale-base`（写回重查；Q-7 只读响应不产生该码，但 FeatureOp 使用）
4. 错误/诊断 locale-neutral；不得返回 first/截断/area/index/nearest/bbox/head；
   不得在错误文本中输出私有路径、token、密钥、PII。
5. 重试必须幂等；失败不得改变缓存/回执；慢响应不得覆盖更新的会话状态。

### 1.8 安全、scope 与复杂度上限

**scope/ACL**：

- 请求必须带完整 pinned `scope` + `sourceToken` + `config`；禁止 head fallback；
  禁止无 scope 的跨文档引用；AG1 只同文档/当前 workspace；跨文档归 AG2/WP-12A（N-5）。
- 读路径沿用文档读 ACL；不需要写租约；但 **commit 写回必须在写事务内重新校验
  ACL/写租约/fencing**，不得因 Q-7 预检通过而跳过。
- `readConsistency` 必须显式；MVCC/pinned 或 recheck-and-retry 二者择一；不得无 token
  的“当前 head”读取。

**资源上限（Q-4 仍未关闭）**：

| 限制 | 建议（数值待 Owner） | 失败行为 |
|---|---|---|
| QuerySpec 深度 | 服务端上限；未知/超限拒绝 | `query/limit-exceeded` |
| 节点数 | 服务端上限 | 同上 |
| literal refs 数 | 服务端上限 | 同上 |
| union/intersect 元数 | 服务端上限 | 同上 |
| 结果集大小 | 服务端上限（`max` null 不等于无上限） | 同上 |
| 单次解析时间 | 服务端 deadline | 超时失败/可重试；不得部分返回 |
| 响应 payload | 服务端上限；超限不截断 | 稳定错误 |
| 速率/并发 | 独立于 HTTP RPC 与 solver 队列的配额 | `query/rate-limited`/`query/backpressure` |

- **Q-4 未关闭前不得宣称“安全上限已完成”**；只能以保守默认 + 不对产品开放。
- 数值由 Owner 与 S-4/AT-12 书面批准；不得并入通用 HTTP RPC 限流桶。
- 解析必须 own-data/strict：拒绝原型污染、accessor、非 plain、未知 key、函数、
  内核 handle、ECInstanceId、屏幕坐标/行号；不得执行任意 ECSQL/脚本。
- 允许服务端把 `limits` 收紧，不得放宽；回执记录 `limitsApplied`。

### 1.9 影响文件/契约（公开侧）

| 文件/契约 | 影响 |
|---|---|
| `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` | 新增方法/DTO、`interfaceVersion` bump（若 Q7-A） |
| `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.test.ts` | legacy 键集、新方法 presence、版本、负例 |
| `luban-cad/packages/shared/src/modeling/query-v2.ts` | request/response 类型/解析复用；`QueryResolutionV2` 已有基础 |
| `luban-cad/packages/shared/src/modeling/query.ts` | 现有 v1 `QueryEvaluation` 只作参考；不新增第二套 runtime |
| `luban-cad/packages/shared/src/index.ts` | 导出面更新 |
| `luban-cad/packages/shared/src/rpc/v2-fields.ts` | 若新增 v2 字段校验入口，需遵循 X-31 freeze gate |
| `luban-cad/apps/web/src/modules/part-studio/` | 选择/预检只读消费；不得持久化 preview；`sketch-use-candidates` 继续只做候选显示 |
| `docs/architecture/INTERFACE-FREEZE-MATRIX.md` | 1.89.0（或 CCB 版本）记录 |
| `docs/architecture/contract-freeze.json`、`docs/contracts/contract-bundle.json` | 同 PR 重新生成；release 前 clean |
| 私有 backend resolver/RPC handler | 只做类别级说明；不在公开仓写路径/源码 |

### 1.10 所需 AIRR/ADR

1. **Q-7 实现级 ADR**（新建，或对 ADR-MAP-16 的显式修订）：说明为何新增 RPC、方法
   形态、版本、错误码、preview/compile、安全/配额、MS/GS 边界；P0-04 要求。
2. **AIRR-QUERY 附录/更新**：现有 AIRR 已批准 Q-1/Q-2，但未覆盖新 RPC；需补
   “RPC 入口不是第二写路径、preview 零写、Q-4 上限、ACL/scope 负例”。
3. **契约变更流程（CCB）**：interfaceVersion bump、双端发布、freeze/bundle、兼容矩阵。
4. **安全评审**（如 Owner/ARB 要求）：读取 ACL、限流、payload/复杂度、错误脱敏。
5. **私有 backend 评审**：handler/resolver/preflight/写回重查；StandaloneDb + 真栈证据。
6. **Q-7 前置门（H05）**：最小持久 journal + `sourceToken` + `historyPosition` 语义
   必须先就绪（ADR-MAP-02 §2.4/ADR-MAP-09 §2.3）；未就绪前 Q-7 只读 RPC 不得进入
   实现，也不得以合成 token 通过验收。
7. **N-4 依赖**：Q-7 的持久化/迁移不得早于 N-4 schema/迁移 ADR；Q-7 可以先做只读
   RPC 设计，但产品写路径仍需 N-4。

### 1.11 测试/证据计划（全部 Not run，除非另有记录）

| ID | 场景 | 期望 |
|---|---|---|
| Q7-T01 | 新方法/legacy 方法共存；旧客户端键集不变 | additive；旧载荷逐字兼容 |
| Q7-T02 | strict request：未知 key/高版本/缺 scope/head fallback | 结构化拒绝、零写 |
| Q7-T03 | 0/1/>1 anchor；missing/duplicate binding；hash mismatch | 四态正确；不取 first；无 partial refs |
| Q7-T04 | previewOnly + `preview:` nodeId | 允许预检；不持久化；commit 拒绝复用 |
| Q7-T05 | 同一 plan 的 preview/commit 一致性 | 同一 resolver/plan；commit 重解析；无第二语义 |
| Q7-T06 | op-local/mixed tree | `unsupported(op-local-domain)`；无 GS 回调 |
| Q7-T07 | ACL 不足/无写租约/租约切换 | 读拒绝或 commit 零写；不得绕过 |
| Q7-T08 | 超时/超限/超大 payload | 稳定错误；不截断；不部分返回 |
| Q7-T09 | 冷开/undo/reorder/copy/fork 后 preview | 0 silent retarget；stale 必现 |
| Q7-T10 | 真栈：MS + Hub + Postgres/Azurite；新旧客户端组合 | 通过才可记 e2e；jsdom-only 不算 |

**证据阶梯**：shared 单测/契约 → StandaloneDb fixture（类别级）→ 真栈 e2e → 迁移/
回滚演练 → Owner/ARB 评审。未执行 case 不写 PASS。

### 1.12 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| 新 RPC 被当成第二写路径 | 违反 P0-05 | 方法命名/文档/ACL 只读；写仍只 FeatureOp；负例测试 |
| preview 结果被持久化/复用 | 静默 stale/改指 | `previewOnly` 回显；parser 拒绝持久化 `preview:`；commit 重解析 |
| Q-4 上限缺失 | 资源耗尽/DoS | 服务端保守默认 + Owner 数值门；未批准前不对产品开放 |
| 版本/握手误判 | 旧客户端收到不支持结果 | 能力门 + 配对发布；不得只依赖握手 |
| 依赖 N-4 未落地 | RPC 有解析但无持久化/迁移 | 只读 RPC 可先行；写路径必须等 N-4 |
| 结果 payload 过大 | 交互延迟/内存 | 只返回 bindings + 必要 refs；缓存/分页另行设计；上限 |

### 1.13 不宣称（Q-7）

- 不宣称 `resolveQuerySpec` 已批准/已实现/已接线/已发布；
- 不宣称 QueryEngine、preview/compile、Selection UI、Query Variable 已实现；
- 不宣称 Q-4 复杂度/限流上限已批准；数值仍待 Owner；
- 不宣称 Q-7 会关闭任何 Gate/Stage/release；
- 不宣称本包替代 ADR/AIRR/CCB。

---

## 2. N-4：Query BIS/schema/migration

> WBS 映射：B-05 的 N-4 实施门；与 B-06（shared 契约/迁移 fixture）、B-01（NAMING
> 身份/迁移）和 B-03（SketchExternalReference）交叉。

### 2.1 问题与当前事实

**问题**：QuerySpec/SelectionInput/compiled refs/锚点绑定在 BIS/EC schema 中如何存放；
复合锚点是否持久展开；迁移/回滚/旧 fixture 如何闭环。

当前事实：

1. `AG1-BIS-SCHEMA-BACKEND-DESIGN` §2.7/§3.3 已给出设计草案：QuerySpec 存于
   `Feature` `ParamsEnvelope`、`SketchDesign`、`VariableRow`；compiled cache 可选；
   `EvalReceipt` 存 digest；但 **N-4 实现级 schema/迁移 ADR 未批准**。
2. 私有 backend 的 resolver 是 StandaloneDb-only；**没有 BIS schema 写入、没有迁移
   执行、没有真栈**。
3. ADR-MAP-03（身份）Owner 已批准；`TopologyBinding` 是按需身份载体，id-map 是派生；
   `PersistentRefV2` 14-kind ID-only；`OutputRef` 不进联合，走 companion。
4. ADR-MAP-06/Q-1/Q-2 已批准：nodeId/queryHash/digest/binding 规则；`OutputRef` 只在
   `CompiledQuery`/`QueryResolution`/`ResolvedOutputAnchorBinding` 承载。
5. `AG1-BIS-SCHEMA-BACKEND-DESIGN` OPEN-BIS-1 仍未决：`LubanCAD 1.0.4` additive vs
   独立 `LubanCADIdentity`；本包只给推荐，不冻结类名/版本。
6. 旧数据形态：`FaceRef[]`/`EdgeRef[]`/`BodyRef{bodyKey}`/`FilletEdgeRef`/
   `SketchExternalReferenceDto`/`regions:number[]`/旧 QuerySpec 无 nodeId 等；迁移
   只能唯一映射，否则 `legacy-unresolved`。

### 2.2 存储地位选项

| 选项 | 形态 | 结论 | 理由 |
|---|---|---|---|
| **N4-A（推荐）** | **QuerySpec 是唯一设计事实**；compiled refs 只进可丢弃 `LubanCAD.Cache`；binding digest 可进 `EvalReceipt`；不持久化复合锚点展开 | **推荐，但与 ADR-MAP-06 可选持久 compiled 冲突（C07，须先裁决）** | 符合 Q-1/Q-2/P0-06；避免第二事实源；cache 可整体丢弃；写回重查以 digest 为准 |
| N4-B | QuerySpec + compiled refs 一起持久化到 Feature params/SketchDesign，作为“加速事实” | **拒绝** | compiled refs 会 stale/改指；与 ADR-MAP-06“compiled 不是事实源”冲突；双写 |
| N4-C | 为每个 anchor/binding 建 per-anchor NamedRecord/aspect | **拒绝（除非有规模证据另立 ADR）** | aspect 数量与 anchor 数同阶；写放大/冷开/undo 粒度恶化；`TopologyBinding` 已足够 |
| N4-D | 不改 BIS schema，只在 params JSON 内塞 QuerySpec + 内存 cache | **拒绝作为终态** | 无 schema/迁移/索引；冷开/回滚/审计不可控；可作为过渡读取 |
| N4-E | per-face/per-edge NamedRecord 作为拓扑锚点身份 | **拒绝** | NAMING §2.7/D-B0-04 已选按需 `TopologyBinding`；per-face 记录规模/GC 不可控 |

### 2.3 推荐锚点存储映射

| 位置 | 持久内容 | 不持久内容 | 说明 |
|---|---|---|---|
| `Feature` `ParamsEnvelope.paramsJson` | `FeatureInstance.queries: Record<inputId, SelectionInputV2>` 的 `scope/spec/query` | `compiled`（可为 wire 兼容保留字段但写入时剥离/忽略；不得作为事实） | 每个 input 一份设计意图；QuerySpec 节点 nodeId 持久 |
| `SketchDesign.definitionJson` | `SketchExternalReference.source: QuerySpecV2 \| PersistentRefV2` + `entityToSource`（唯一映射结果） | 展开后的 anchor 集合、kernel handle、local int | 外部引用设计意图；投影/Use/Intersection 共用 |
| `VariableRow(variableKind="queryVariable")` | `queryJson: QuerySpecV2` | 展开的静态集合 | Query Variable 按名/位置绑定；不展开 |
| `QueryCompiledCache`（`LubanCAD.Cache`，可选） | `queryHash/sourceToken/configDigest/resolverVersion/resolutionDigest/refsJson/outputRefsJson/createdAt/expiresAt?` | 身份/设计事实 | 使用前逐项校验；不匹配即丢弃；不得 stale fallback |
| `EvalReceipt`（`LubanCAD.Receipts`，append-only） | `queryResolutionDigest` + binding digest + `sourceToken/command/config/evalEnvelope/manifestDigest/status` | 全量 refs 作为设计事实 | 写回证据/审计；不参与解析 |
| `TopologyBinding` | `bindingKey ↔ persistentId/body/outputRevision/topologyKind/state` | 查询树本身 | face/edge/vertex 的唯一身份桥；按需创建 |
| `TopologyIdMapRecord`（Receipts） | 每 output revision 的 id-map locator/digest/entriesCount | 持久身份候选 | GS 只返回候选；MS 写回绑定；缺失/重复零写 |
| `OutputRef` | 逻辑输出身份（featureInstanceId/portId/outputRevision/kind） | 不作为 QuerySpec 成员 | 仅 companion/cache/receipt；不得双表示 |
| `DocumentIdentity`/文档版本信封 | `contractVersion/minWriterContractVersion/minReaderContractVersion` | — | 首次 v2 QuerySpec 写同事务升级；见 §2.6 |

**硬规则**：

1. QuerySpec 内禁止 ECInstanceId/bodyKey/tree-id/裸 `{nodeId,entityId}`/kernel handle/
   面积/数组下标/屏幕坐标/行号。
2. `compiled` 若因 wire 兼容出现在 params 中，读取时必须校验 `queryHash/token/config/
   resolverVersion/digest`；不匹配丢弃重算；写入不得把它当设计事实。
3. 同一 feature/port 输出不得同时以 `FeatureRefV2` 与 `OutputRef` 作两条独立持久引用
   （F-04 PR-09）；双表示 fail-closed。
4. `TopologyBinding` 是锚点身份；id-map 只是派生；不得用 id-map 替代身份。
5. Query Variable 不展开为静态集合；history 行依赖 WP-06B/AG4；未落地前只做 anchor-only。

> **REQUIRES OWNER/ARB DECISION (C07)：** N4-A 的“compiled 只入可丢弃 Cache、写入时
> 剥离/忽略”与已批准 ADR-MAP-06 §2.1/§2.3 的 `SelectionInput.compiled?: CompiledQuery`
> （可选持久 compiled refs）不一致，“cache-only”本身合理但必须先正式修订 ADR-MAP-06。
> Owner 必须裁决：保留可选持久 compiled（带 token/hash 校验）或修订为 cache-only；
> 无论哪种，禁止 `zod strip` 静默丢弃（P0-07），读写两态必须可解释。

### 2.4 复合锚点与 OutputRef 规则

| 复合/结构锚点 | 持久化 | Resolver 行为 | 失败 |
|---|---|---|---|
| `ownerBody` | 只存 QuerySpec 子树 | MS 解析 body 身份 + 成员；不持久展开 | mixed revision/缺失/重复 => fail-closed |
| `union`/`intersect`/`subtract` | 只存 QuerySpec 子树与顺序 | MS 在文档锚点域求值；op-local 子节点 => unsupported | mixed domain/revision；非 resolved 子节点 |
| `variable` | 只存 `{kind:"variable",name}` | 按 consumer `historyPosition` 解析命名行；不展开 | 未知名/前向/重复/循环 => fail-closed |
| `upstreamFeature` | 只存 featureInstanceId/portId 设计意图 | 只读已物化 valid output；revision pin | 未来/隐藏 cache/名称猜测 => fail-closed |
| `mateConnector` | 只存 ID-only ref + companion output（cache/receipt） | ID-first；owner/attachTo lineage resolver-owned | body/revision 不一致 => stale/unsupported |
| `OutputRef` 锚点 | 不存 QuerySpec 成员；companion 只进 cache/receipt | 只读已物化 valid output；outputRevision 精确 | 未物化/未来/failed => unsupported |

**推荐决定**：

1. **复合锚点永不持久展开**；持久层只保留 QuerySpec 设计意图及其 nodeId。任何
   `ResolvedAnchorBinding`/`ResolvedOutputAnchorBinding` 只可进 cache/receipt，不进
   Feature/Sketch/Variable 的设计事实。
2. **OutputRef companion** 可在 cache/receipt 中保存；若未来产品需要在设计层 pin
   特定 output revision，必须作为显式 `ReferenceTarget` 字段另立 ADR，不得塞进
   QuerySpec/PersistentRefV2。
3. **cache 不是 stale fallback**：任何 token/config/resolverVersion/queryHash/digest
   不匹配 → 丢弃重算；不得用 last-healthy 候选补齐。
4. **复合锚点的迁移**：旧扁平 refs 只能迁移为 `literal`；不得反推
   ownerBody/union/intersect/subtract；无法唯一映射 → `legacy-unresolved` + 重选。

### 2.5 schema 放置与版本

| 选项 | 内容 | 结论 |
|---|---|---|
| N4-S1 | additive 宿主复用（**版本待 N-4 schema ADR**）：复用现有 `Feature`/`SketchDesign`/`VariableRow` 宿主字段；仅在需要时增加 `QueryCompiledCache`（Cache 模型）与既有 `EvalReceipt` 字段 | **版本决策未定（H09）**：1.0.4 累积类集（M3 已向 1.0.4 加入 sketch 类，需定义 pre-N4 1.0.4 失败码/重建）vs 1.0.5/独立 Query schema；**REQUIRES OWNER/ARB DECISION** |
| N4-S2 | 独立 `LubanCADQuery` schema/类族（或 1.0.5） | 备选；只有独立版本节奏/隔离需求被证明时；成本高，reader/writer 双门 |
| N4-S3 | 不建 schema，仅 params JSON | 拒绝为终态；无迁移/索引/回滚 |
| N4-S4 | per-anchor/per-face 记录 | 拒绝；规模/undo/GC 风险 |

- 最终类名/版本/reader/writer 门必须由 **N-4 实现级 schema ADR + 私有 schema 评审**
  决定；OPEN-BIS-1 不在本包关闭。N4-S1 不写死 1.0.4：M3 已使用 1.0.4；若继续累积，
  必须证明 pre-N4 1.0.4 文档的失败码/重建策略与旧 writer/reader 门（H09）。
- 若选 N4-S1，`QueryCompiledCache` 必须是 **可丢弃**（不备份、不进版本 pin、不参与
  身份）；`EvalReceipt` append-only；`TopologyBinding` 与 `TopologyIdMapRecord` 按
  NAMING/D-B0-04 语义。
- 不得把 Query 塞进独立第二套图数据库/文档存储；BIS 仍是唯一文档面。

### 2.6 迁移与回滚

#### 2.6.1 迁移策略选项

| 选项 | 内容 | 结论 | 理由 |
|---|---|---|---|
| **N4-M1（推荐）** | 唯一映射才迁移 + 一次性 nodeId 迁移 + 文档写者门 + 无 downgrade + dry-run/apply/verify/rollback | **推荐** | 可审计/可回放/零部分写；与 NAMING/QUERY 既有规则一致 |
| N4-M2 | 读时懒生成 nodeId / 懒迁移 | **拒绝** | 同文档不同读取可能产生不同 nodeId；hash/digest 不稳定；不可审计 |
| N4-M3 | 批量重写所有旧文档 | **拒绝（除非 Owner 单独批准 + 备份/演练）** | 不可逆风险；违反“不批量改写”；失败面大 |
| N4-M4 | 不迁移，永用 legacy | 仅过渡只读 | v2 QuerySpec 无法新写；不能作为产品终态 |
| N4-M5 | 复合锚点从旧扁平 refs 反推 | **拒绝** | 无设计意图证据；会伪造 ownerBody/union/intersect/subtract；必须重选 |

**迁移原则**：

1. **唯一映射才迁移**：旧 ref/数组只有在 scope/body/topology/region 唯一映射时才转
   `literal`；否则 `legacy-unresolved` + 重选；不得按“当前唯一 ID”猜。
2. **nodeId 一次性迁移**：旧 QuerySpec 无 `queryVersion:2`/nodeId 时，在同一事务内
   分配/冻结 nodeId 并写迁移报告；禁止读时生成；无法解析 → `legacy-unresolved`。
3. **文档级写者门**：首次 v2 QuerySpec 写在同事务提升 `contractVersion`/
   `minWriterContractVersion`；旧 writer 低于门限拒绝写；不得 strip v2 字段（X-11）。
4. **不批量改写旧文档**；迁移 CLI 默认 dry-run；apply/verify/rollback 显式触发；
   失败零写、幂等；保留原始字节/报告可回放。
5. **旧 fixture 必须覆盖**：无版本/旧版本/当前版本/未知高版本（负例）；旧字段被剥离
   诊断；旧 writer strip 负例；`paramsVersion=0`/负值/非整数拒绝。
6. **Query Variable history 行**（P-3）未落地前，不迁移/不展开；只保留 anchor-only
   只读；不得假装变量表已成为 history 行。

**旧 fixture 清单（最低）**：

- `literal` 面/边/顶点旧数组；`BodyRef{bodyKey}`；`FilletEdgeRef`；
- `SketchExternalReferenceDto`（含 `entityIds/localEntityId/options/construction`）；
- `regions:number[]`/`regionIndex`/面积排序；
- 旧 feature `stableId`/tree id；
- 旧 QuerySpec（无 `queryVersion:2`/nodeId）；
- 旧 `SelectionInput.compiled`（若存在）；
- 1.0.2/1.0.3/1.0.4 文档版本；pre-M3 1.0.4 `SCHEMA_PRE_M3_104_UNSUPPORTED`
  （X-30 已定 recreate-only；不在本包重开）。

**回滚**：

- 关闭 v2 QuerySpec 写；旧 reader 继续只读；v2 记录只读；compiled cache 整体丢弃。
- **不做 schema downgrade**；不批量改写旧文档；不把变量/传播展开后宣称等价回滚。
- 迁移失败零写；已迁移记录保留；报告可回放；旧 fixture 仍可读。
- 旧 writer 不得 strip v2；未知高版本 fail-closed；部署回滚检查必须验证写者门。

### 2.7 影响文件/契约（公开侧）

| 文件/契约 | 影响 |
|---|---|
| `docs/architecture/AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md` | 设计基线；本包不修改 |
| `luban-cad/packages/shared/src/modeling/query-v2.ts` | QuerySpec/SelectionInput/Resolution schema；`compiled` 语义 |
| `luban-cad/packages/shared/src/modeling/version-gate.ts` | `contractVersion/minWriter/minReader` 写者门 |
| `luban-cad/packages/shared/src/modeling/identity-v2.ts` | PersistentRefV2/TopologyBinding |
| `luban-cad/packages/shared/src/modeling/naming-service.ts` | 四态解析/legacy 分类；不另造身份 |
| `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` | 若 v2 字段/Query DTO 出现在 RPC（与 Q-7 协调） |
| 私有 schema/migration 代码 | 仅类别级；公开仓不写路径/源码 |
| `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`contract-freeze.json`、contract bundle | schema/RPC 变更同 PR |
| `docs/architecture/ADR-MAP-03/06/16`、`AG1-B0-SKETCH-SCHEMA-MIGRATION` | 依赖/边界；不得静默改批准状态 |

### 2.8 所需 AIRR/ADR

1. **N-4 实现级 BIS/EC schema + migration ADR**（P0-04）：类/aspect、key、cardinality、
   索引、版本、writer/reader 门、Cache/Receipt 边界、与 ExternalSourceAspect 的关系。
2. **私有 schema 评审/ARB**：OPEN-BIS-1..4 等；公开仓只记录类别级结论。
3. **迁移 AIRR/ADR**：dry-run/apply/verify/rollback、零写、幂等、备份、旧 fixture、
   审计/报告格式。
4. **ADR-MAP-03/06 附录**：确认 QuerySpec 存放/复合锚点/OutputRef companion 不改变
   已批准的身份/代数决策。
5. **AIRR-QUERY 附录**：N-4 条件、旧 fixture、回滚演练、真栈计划。

### 2.9 测试/证据计划（全部 Not run）

| ID | 场景 | 期望 |
|---|---|---|
| N4-T01 | QuerySpec 存在 Feature/Sketch/Variable；compiled 不入设计事实 | round-trip 保留 nodeId/queryVersion；cache 可丢弃 |
| N4-T02 | 复合锚点（ownerBody/union/intersect/subtract） | resolver 重算确定；不持久展开；cache 缺失/不匹配时重算或 fail-closed，不得 stale fallback |
| N4-T03 | OutputRef companion 不进 PersistentRefV2 | 双表示拒绝；companion 只在 cache/receipt |
| N4-T04 | 旧数组/BodyRef/FilletEdgeRef/regions 唯一/非唯一 | 唯一迁移 literal；非唯一 `legacy-unresolved`；不猜 |
| N4-T05 | 旧 QuerySpec 无 nodeId | 同事务迁移或 unresolved；读时不生成 |
| N4-T06 | 未知高版本/`paramsVersion=0`/负值 | fail-closed；零写 |
| N4-T07 | 旧 writer strip v2 | 拒绝写；保留字节；minWriter 不降低 |
| N4-T08 | 冷开/undo/redo/copy/fork/import | 0 silent retarget；ID 保留/重分配符合 NAMING |
| N4-T09 | 迁移 dry-run/apply/verify/rollback | 失败零写；幂等；报告可回放；旧 fixture 可读 |
| N4-T10 | StandaloneDb + 真栈 | 仅真栈通过才可记 e2e；jsdom-only 不算 |

### 2.10 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| compiled refs 被当事实 | 静默 stale/改指 | 只入 Cache/Receipt；逐项校验；不匹配丢弃 |
| 复合锚点持久展开 | 第二事实源/迁移不可逆 | 只存 QuerySpec；resolver 重算 |
| per-anchor/per-face 记录膨胀 | 冷开/undo/changeset 成本 | 用 TopologyBinding + id-map；规模测试/GC 另立 ADR |
| 旧映射歧义 | 错误迁移 | 唯一才迁移；其余 unresolved + 重选 |
| 无 schema/迁移 ADR | 产品写路径返工 | N-4 门先关；本包不授权写 schema |
| cache 污染/原型污染 | 安全/错误身份 | strict own-data parser；digest/token 校验；负例 |
| 真栈/私有证据缺失 | 无法评估 | 私有受控证据指针；公开仓只记类别级 |

### 2.11 不宣称（N-4）

- 不宣称 Query BIS/schema 已批准/已实现/已迁移；
- 不宣称复合锚点、Query Variable、compiled cache、OutputRef companion 已实现；
- 不宣称旧 fixture/迁移/回滚演练已执行；
- 不宣称 OPEN-BIS-1..4 已关闭；
- 不宣称 N-4 会关闭任何 Gate/Stage/release。

---

## 3. GeometryService（WBS D-03..D-05）

> WBS 映射：D-03（GeometryOp SPI/内核边界）、D-04（GS 进程池/EvalRequest/
> ArtifactManifest/op-local 无回调）、D-05（写回协议/stale 零写/CAS 预算）；
> 依赖 B-05、D-01，契约基础为 ADR-MAP-02。

### 3.1 问题与当前事实

**问题**：GS 的进程/worker 拓扑、请求/回执协议、取消/背压、op-local QueryEngine、
写回事务边界如何落地；如何保证纯函数、无回调、唯一写回与零 stale 写。

当前事实：

1. ADR-MAP-02（Owner approved 2026-12-05）已决定：
   - 同机 GS 进程池；MS 保留 briefcase/写租约/BIS writeback/EDE/查询解析；
   - GS 纯函数：参数 + 已解析引用 + 输入 artifact → artifact + provenance + OpResult；
   - 不持 briefcase、不回调、不依赖文档会话；
   - EvalRequest/ArtifactManifest 协议；CAS artifact store；stale-base 重查；
   - 崩溃隔离复用 solver worker 模式；worker-threads-only 拒绝；
   - 先 in-MS 模块（同接口）再进程池。
2. ADR-G2-06（Proposed）已给出边界：solver 专用 worker；有界队列/backpressure/
   queued deadline；**不承诺 in-process hard timeout/in-flight cancel**；硬超时只能
   kill 隔离 worker。它是设计边界，不是已批准实现授权。
3. `luban-cad/packages/shared/src/modeling/gs-protocol.ts` 已有 EvalRequest/
   ArtifactManifest 的 shared 契约/严格解析/verify/digest 参考；**不是产品 GS runtime**。
4. WBS D-03/D-04/D-05 仍 NEXT；GS 未实现；没有真栈证据。
5. 数值预算（p50/p95、队列/配额、bytes/changeset）仍待 Owner S-4/AT-12。

### 3.2 进程/worker 拓扑选项

| 选项 | 内容 | 结论 | 理由 |
|---|---|---|---|
| **GS-T1（推荐）** | 同机 GS 进程池；MS 唯一可写；GS kernel worker 纯函数；Slvs 专用 worker 独立 | **推荐**（ADR-MAP-02 已决） | 唯一可靠 crash 隔离；纯函数可缓存/重放；与 solver worker 模式一致 |
| GS-T2 | in-MS 模块作为终态 | 拒绝为终态；仅迁移第一步 | native abort 仍杀宿主/全部会话 |
| GS-T3 | worker threads in MS | 拒绝 | native abort/SEH 跨线程杀进程；只缓解事件循环 |
| GS-T4 | 全远程 GS 服务 | 仅 scale-out 备选 | RTT/部署/tenancy；交互预览不宜 |
| GS-T5 | GS 直接持 briefcase/回调 MS | 拒绝 | 分布式重入/版本漂移/单写租约死锁；破坏纯函数 |

**角色分离**（硬约束）：

- 唯一可写 MS：文档会话、写租约、BIS writeback、EDE 适配、文档锚点 resolver、写回重查；
- GS kernel worker：纯函数 GeometryContext/OpPlan/op-local QueryEngine/artifact/provenance；
- 专用 Slvs worker：草图 solve/drag/diagnostics；不得并入通用 GS worker；
- 未来 document actor：不能由 GS 池替代；
- viewer/projection：只读；EDE 只做可选 storage/notification，不做执行器/projection/
  第二 dirtiness/undo 权威。

### 3.3 请求/回执协议选项

| 选项 | 内容 | 结论 | 理由 |
|---|---|---|---|
| **GS-P1（推荐）** | transport-agnostic typed IPC；`EvalRequest`/`ArtifactManifest` 严格 JSON；CAS locator；in-MS 与进程池同语义 | **推荐** | 与 ADR-MAP-02/shared `gs-protocol.ts` 一致；可先 in-MS、再跨进程；可观测/可重放 |
| GS-P2 | HTTP/gRPC 全远程 | 备选（scale-out） | 增加网络/tenancy；交互预览 RTT 风险；协议仍可复用 |
| GS-P3 | 进程内直接函数调用作为终态 | 拒绝为终态 | 无 crash 隔离 |
| GS-P4 | GS 回写 BIS/分配持久 ID | 拒绝 | 违反 MS 唯一可写/身份分配；并发/一致性不可控 |

**协议字段（以 shared 契约为唯一形状，不在本文复制或重定义）：**

`EvalRequest`、`CommandEnvelope`、`EvalEnvelope`、`ArtifactManifest` 的字段、严格解析
与回显规则以 `luban-cad/packages/shared/src/modeling/gs-protocol.ts` 为准。当前要点：

- `sourceToken`；`command: CommandEnvelope{opId, baseRevision: SourceToken, actor,
  config, groupId}`（parser 要求 `command.baseRevision` 与 `sourceToken` 全等）；
  `config`；`queryResolutionDigest`；`evalEnvelope`；`opPlan`；
  `resolvedAnchorBindings[]`；可选 `resolvedRefs[]`、`inputArtifactLocators[]`、
  `topologyIdMaps[]`、`unchangedOutputs[]`。
- `ArtifactManifest` 回显同一 sourceToken/command/config/digest，并携带
  outputArtifacts（locator + 逻辑 OutputRef）、topologyIdMaps、entityProvenance、
  opResult/receipts/diagnostics 与 manifestDigest。
- GS 在 `GeometryContext` 内执行（per-op savepoint），无 MS 回调。

> **REQUIRES OWNER/ARB DECISION (H11)：** 本稿不再给出自造 `EvalRequest` 片段。ADR-MAP-02
> §2.2 的 `materializedParams` 归属（opPlan 内 vs 独立字段）与 ADR-MAP-09 §2.2 的
> `idempotencyKey`/`payloadHash` 尚未出现在 shared `CommandEnvelope`，须由 GS 协议 ADR
> 决定；不得形成第三套协议形状，也不得据本稿片段冻结协议。

**协议硬规则**：

1. 请求/回执回显 token/command/config/digest；MS 写回事务内重查，任一不符拒绝整个
   manifest、零写。
2. GS 只返回 `entityProvenance`/`topologyIdMaps` 候选与 artifact；**MS 分配/绑定持久
   ID**；GS 不返回 stable ID。
3. `topologyIdMaps` 按 output revision；缺失/不完整/重复/未知 body/output → 零写。
4. artifact 内容寻址（CAS）；hash 只完整性/去重/缓存；`OutputRef.outputRevision` 仍是
   逻辑身份。
5. 所有 op/receipt 带 `opId`/`GeometryOpId`/provenance；未知 op/版本/未声明输出
   fail-closed。
6. `partial` 默认仅诊断、非持久；只有显式 savepoint commit + 标记 partial 才保留，
   且阻断下游；不得当 valid。
7. 严格 own-data/strict parser；拒绝原型污染/accessor/未知 key/超限。

> **REQUIRES OWNER/ARB DECISION (H03)：** GS artifact store 的 tenant/workspace 隔离、
> artifact ACL/PEP、加密、保留/GC、审计与“跨租户去重=deny”尚未定义；这些是客户几何
> 数据边界，须在 Security 评审前补齐，不得以“CAS/可丢弃 cache”名义跳过。

### 3.4 取消/背压选项

| 选项 | 内容 | 结论 | 理由 |
|---|---|---|---|
| **GS-C1（推荐）** | 有界 admission 队列 + queued deadline + per-doc/user/pool 配额 + 优先级 + 硬超时 kill worker | **推荐** | 与 ADR-G2-06 一致；不承诺 in-flight cancel；可隔离/可观测 |
| GS-C2 | 承诺 in-process hard timeout/in-flight cooperative cancel | **拒绝作为保证** | native abort/不可中断内核调用；只能 kill worker；不得虚假承诺 |
| GS-C3 | 无界队列/无上限 | 拒绝 | 内存/延迟/DoS；starvation |
| GS-C4 | 复用通用 HTTP RPC 限流桶 | 拒绝 | 求解/GS 与 HTTP 语义不同；S-4 明确不得并入 |

**推荐规则**：

1. **admission/backpressure**：有界队列；超过容量立即 `gs/backpressure`/排队；
   queued deadline 超时 `gs/queue-timeout`；不得无限 promise/内存增长。
2. **优先级**：交互 preview > 前台 commit > 后台 rebuild；同优先级 FIFO；可按
   `EvalKey` 去重/coalesce；stale 请求在 dequeue 前丢弃。
3. **取消**：只保证队列内取消/丢弃；已进入 native 的调用不保证 in-flight cancel；
   硬超时 = kill 隔离 worker + `gs/worker-fault`/`gs/timeout`；保留 last-healthy 仅显示；
   MS 不死。
4. **watchdog/heartbeat**：native control thread heartbeat；重启退避/断路；结构化
   crash/timeout receipt；只杀单个 worker。
5. **预算**：`bytes-per-changeset`、artifact 大小/数量、队列时长、并发数均需 Owner
   数值（S-4/AT-12）；未批准前 AT-12 Not Runnable/No Pass。
6. **可观测**：队列深度、等待/执行 p50/p95、崩溃/超时/背压计数；不含 token/密钥/PII。

### 3.5 op-local QueryEngine 规则

**选项**：

| 选项 | 内容 | 结论 | 理由 |
|---|---|---|---|
| **GS-Q1（推荐）** | GS 在 GeometryContext/id-map 上本地求值 op-local；MS 只注入 anchor bindings；无回调 | **推荐** | 能看到同计划前序 op 产出；符合 ADR-MAP-02/06 纯函数边界 |
| GS-Q2 | MS 预先解析 op-local 再下发 | **拒绝** | MS 看不到计划内新实体；会要求拆分计划/自行编排，破坏协议 |
| GS-Q3 | GS 回调 MS 查询文档/briefcase | **拒绝** | 分布式重入/版本漂移/死锁；GS 不得持 briefcase |
| GS-Q4 | AG1/AG2 对 op-local 返回 unsupported | 仅过渡 | 在 AG3 runtime 前必须显式 unsupported，不得假装已实现 |

**规则**：

| 项 | 推荐 |
|---|---|
| 求值位置 | GS 在 `GeometryContext`/per-output-revision id-map 上求值；不回调 MS |
| 输入 | `resolvedAnchorBindings[]`（MS 注入）+ opPlan + id-map；按 nodeId 对号 |
| 节点 | `createdBy/modifiedBy/splitBy`、同计划 `pattern`/`trackThroughMerge`/`adjacent`/`tangent`、`propagate` 等 |
| 身份 | `GeometryOpId` 在同一 versioned OpPlan 内唯一、显式、可重放；引用不存在/未来/自身/failed op 失败 |
| 输出 | `entityProvenance`（created/modified/consumed/creatorOpId/splitSide/instanceName）+ id-map；不返回 stable ID |
| 失败 | 缺 binding/重复/hash 不符 => `gs/anchor-binding` fail-closed；无能力 => unsupported；无 head/first/area/index/nearest |
| 边界 | AG1/AG2 不实现 op-local runtime；Q-7 只读 RPC 遇到 op-local 直接 unsupported；AG3 才实现 |
| 验收 | 必须含“同一计划 op2 查询 op1 产出”的双 op 用例，证明无回调且指向正确 |

### 3.6 写回事务边界

**选项**：

| 选项 | 内容 | 结论 | 理由 |
|---|---|---|---|
| **GS-W1（推荐）** | MS-only 写回事务；写回前重查 token/command/config/lease/digest/declared outputs/id-map | **推荐** | 唯一可写/唯一身份分配；stale 零写；与 ADR-MAP-02 §2.2 一致 |
| GS-W2 | GS 直接写 BIS/分配持久 ID | **拒绝** | 违反 MS 唯一可写；并发/租约/身份冲突 |
| GS-W3 | GS 响应后乐观写，不做写回重查 | **拒绝** | 慢结果覆盖新会话；静默改指 |
| GS-W4 | 只做 preview，不写回 | 仅过渡 | 可用于早期验证；不是产品终态 |

**推荐：MS-only 写回事务**（GS 不写 BIS、不分配 ID、不持 briefcase）。

写回事务内必须：

1. 重读当前 `sourceToken`、`scope.versionId`、`configContextId`、`historyPosition`、
   写租约/fencing；
2. 重算/重查 `queryResolutionDigest`（与请求/回执比较）；
3. 比较 command（opId/baseRevision/groupId/actor）、config、resolverVersion；
4. 校验 declared outputs/ports、id-map、artifact locator/digest、body/part 状态；
5. 任一不符 → `gs/stale-base`/`gs/stale-command`/`gs/stale-config`/`gs/stale-query-digest`/
   `gs/lease-mismatch`；**拒绝整个 manifest、零写**；不重试缓存、不用 last-healthy 兜底；
6. 只写**脏端口**；未变端口不重新物化；内容 hash 去重；bytes/预算超限则零物化；
7. 一个逻辑 operation group 可包含多个物理事务（含 EDE indirect writes；
   沿用 ADR-G0-10/ADR-G2-08），**不改“一组=一个 EditTxn”**；
8. `EvalReceipt` append-only；`OutputRevision`/`ArtifactRecord`/`TopologyIdMapRecord`
   写回；partial 默认非持久；
9. 预览零写；慢 GS 结果不得覆盖新会话状态；写失败零部分修改。

### 3.7 影响文件/契约（公开侧）

| 文件/契约 | 影响 |
|---|---|
| `luban-cad/packages/shared/src/modeling/gs-protocol.ts` | EvalRequest/ArtifactManifest 契约/严格解析/verify；已存在，需按实现评审扩展 |
| `luban-cad/packages/shared/src/modeling/query-engine.ts` | 合成 GeometryContext/参考执行器；不是产品 runtime |
| `luban-cad/packages/shared/src/modeling/query-v2.ts` | anchor bindings/digest |
| `luban-cad/packages/shared/src/modeling/query.ts` | 旧 QueryEvaluation；不新增第二套 |
| `docs/architecture/ADR-MAP-02` | 已批准契约；实现不改其语义 |
| `docs/architecture/ADR-G2-06` | solver worker/队列/取消边界 |
| `docs/architecture/ADR-MAP-08` | ordered history/evaluator；写回/undo 依赖 |
| `docs/architecture/AG1-BIS-SCHEMA-BACKEND-DESIGN` | receipts/output/id-map 持久映射 |
| GS 进程/私有 MS | 只类别级；公开仓不写路径/native 证据 |

### 3.8 所需 AIRR/ADR

1. **AIRR-GS / 实现级 ADR**：进程池、typed IPC、队列/配额、取消语义、artifact CAS、
   crash receipt、灰度/回滚；ADR-MAP-02 是契约批准，不等于实现授权。
2. **ADR-G2-06 边界**：Slvs worker 独立；不得把 solver 并入 GS 通用 worker；GPL 仅
   SaaS；on-prem 前替换绳墨/独立 Legal（X-08 仍 blocked）。
3. **ADR-MAP-08**：ordered history/evaluator、writeback 与 undo/事务组。
4. **ADR-TOPOLOGY-ID-CARDINALITY**（已实现切片）：GS id-map/拓扑基数；下游 strict/
   allowMultiple 分类。
5. **Owner 数值批准（S-4/AT-12）**：队列/并发/deadline/p50/p95/bytes 预算；未批准前
   AT-12 Not Runnable/No Pass。
6. **私有仓/安全评审**：GS 进程、job object、IPC、artifact store、ACL/租户边界。

### 3.9 测试/证据计划（全部 Not run）

| ID | 场景 | 期望 |
|---|---|---|
| GS-T01 | 同一计划 op2 查询 op1 created/split | 无回调；正确指向；digest |
| GS-T02 | MS 在 GS 求值期间推进（新 op/undo/push/config/租约） | stale response 拒绝；零写 |
| GS-T03 | kernel/solver crash | 只杀 worker；op fault；last-healthy 不可消费；MS 不死 |
| GS-T04 | 队列满/排队超时/背压 | 稳定码；不无限等待；可重试 |
| GS-T05 | 硬超时 kill worker | 结构化 receipt；无部分输出；重启退避 |
| GS-T06 | bytes/changeset 预算超限 | 零物化；报告 measured bytes；不伪装成功 |
| GS-T07 | id-map 缺失/重复/未知 body/output | 零写；不分配错 ID |
| GS-T08 | declared output/port 未声明/重复/缺失 | 拒绝 manifest；零写 |
| GS-T09 | 一个逻辑组多物理事务 + EDE indirect | 一组 undo/事务语义正确；非一组一 txn |
| GS-T10 | 真栈 GS + MS + Hub/Postgres/Azurite | 通过才可记 e2e；jsdom/harness 不算 |
| GS-T11 | 预览零写 + 源 revision 一致 + 延迟预算 | 预览适配器测试；不得宣称通道完全不变 |

### 3.10 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| 取消语义被夸大 | 用户以为可终止 native 调用 | 只承诺队列取消；硬超时 kill；文档/错误码如实 |
| 队列/配额缺失 | 饥饿/DoS/尾延迟 | 有界队列 + 优先级 + Owner 数值门 |
| id-map 不保真 | 静默改指 | 每 output revision id-map；缺失/重复零写；W4/AT-01 回归 |
| artifact 传输/GC | 延迟/成本/误删 | CAS、dirty ports、pin/可达性、owner 审批清理 |
| 多物理事务与 undo | 语义不一致 | 逻辑组/物理事务分离；ADR-MAP-08 |
| in-MS 与进程池双语义 | 第二执行权威 | 同接口/同语义；灰度按 family；可回退 |
| 远程 GS 被默认 | RTT/tenancy | 仅 scale-out 备选；默认同机 |

### 3.11 不宣称（GS）

- 不宣称 GS 进程池/artifact store/op-local QueryEngine/写回已实现；
- 不宣称 in-process hard timeout/in-flight cancel 已实现；硬超时只由 kill worker 保证；
- 不宣称 crash 隔离覆盖所有 SEH 类别（非 FP 类仍须 halt）；
- 不宣称 AT-12 通过或性能预算已批准；
- 不宣称 GS 会关闭任何 Gate/Stage/release；
- 不宣称 ADR-MAP-02 的 Owner 批准等于实现授权。

---

## 4. Feature Manifest：存储、hash/握手、NR 与 shadow generator

> WBS 映射：C-01（FeatureDefinition/Instance + OpRegistry）、C-02（122 接口 manifest
> 冻结/needs-review 裁决/contractHash）；与 B-06（shared 契约/版本）、AG2/WP-06A
> （完整 registry 生成）交叉。

### 4.1 问题与当前事实

**问题**：机器可读 Feature Manifest 与 122 接口 registry 谁是 source；manifest 存哪里；
manifest hash/运行时握手如何；NR-001..010 如何裁决；shadow generator 如何进入产品。

当前事实：

1. ADR-G2-01 仍是 **Proposed under owner directive 2026-11-24; not ARB-signed**；
   FEATURE-MANIFEST-V0 仍是 **Proposed**；两者都未冻结。
2. 无机器可读 Feature Manifest/生成器/manifest hash/运行时握手（F8/F9）；21 个
   FeatureType 跨 9+ 手写注册点；shared `strict:false`。
3. ADR-MAP-07（Owner approved 2026-12-05）已把 **122 接口 registry** 定为接口身份/
   字段/版本/证据/验收/迁移的单一 authoring 来源；FeatureDefinition 是可执行 SDK 形态；
   OpRegistry 独立；明确 **不是 god manifest**。
4. `part-studio-interface-registry.json` 已有 126 行（122 非 X + 4 X）、
   `schemaVersion:1`，但 `reconciliation=unreconciled`、全部 `paramsVersion=0`，
   且**没有 `registryVersion`**；完整 122 行语义仍缺 P0.0/P0.1 owner 确认。
   manifest authoring 前必须新增 `registryVersion`（或 contractAnchor）并纳入
   manifest hash/contract-freeze（M09；见 §4.3）。
5. `part-studio-interface-needs-review.json` 有 NR-001..010；未裁决；对应字段不得冻结。
6. ADR-MAP-07 §2.1 的 `InterfaceDefinition` 有 `fieldMetadata/paramsVersion/ports/
   evidenceStatus/defaultsEvidence/acceptance/migration/contractHash`；ADR-G2-01
   FeatureManifest 有 `paramsSchema/formSchema/inputs/outputs/structuralKeys/
   evaluatorKey/preview/risk/hitl/toolSpec/aiSpec/capability/i18nKey/tests`。两者
   有重叠但不等同；需要明确“谁 authoring、谁 generated”。

### 4.2 存储/source 选项

| 选项 | 内容 | 结论 | 理由 |
|---|---|---|---|
| **MF-A（推荐）** | **registry-authored 122 接口目录 + generated FeatureManifestSet（21 个可执行类型）**：registry 是接口身份/字段/证据/验收的 authoring source；manifest 由 registry 行 + 可执行 overlay（evaluatorKey/risk/HITL/tests 等 registry 未覆盖字段）生成；shared 类型/opDsl/form/backend zod/MCP 从 manifest 生成 | **推荐（分层单一来源）** | 符合 ADR-MAP-07 的 registry 单一 authoring 与“不是 god manifest”；避免 21/122 双写字段；需 ADR-G2-01 修订以承认 generated manifest 的定位 |
| MF-B | **manifest-first（21 类型）**，registry 由 manifest 生成 | 拒绝 | registry 有 122 接口，21 个 FeatureType 只是迁移子集且粒度不同，无法生成完整 registry；会制造第二个 122 来源 |
| MF-C | 两个手写 source + CI 全等 | 仅过渡；拒绝为终态 | 双写/漂移；CI 只能发现不能消除；必须登记退出条件 |
| MF-D | 后端生成 manifest，前端/shared 只消费远程 schema | 拒绝为唯一源 | 离线/旧客户端/构建期类型不可保证；后端可作消费方/校验方 |
| MF-E | 单一 god manifest 包含 122 接口+所有实现 | 拒绝 | ADR-MAP-07 明确拒绝；family/SDK 无法独立演进；实现/契约定界混乱 |

#### 4.2.1 存储位置选项（FeatureManifestSet 放哪里）

| 选项 | 内容 | 结论 | 理由 |
|---|---|---|---|
| **MF-L1（推荐）** | Registry 继续以公开、版本化 JSON 存放（现有 `docs/parity/part-studio-interface-registry.json`）；生成的 `FeatureManifestSet` 以 **checked-in generated artifact** 放入 shared 包（例如 `generated/feature-manifest.json`，带 GENERATED 头），backend/web 消费同一产物 | **推荐** | 离线/构建期可读；hash 可复现；CI 可 diff；旧客户端/无网络构建可校验；不依赖后端远程 schema |
| MF-L2 | 仅在构建期生成，不 check-in | 备选 | 可避免生成物入库；但离线/旧客户端/审计不可读，CI 差异需额外保存；不推荐作为主路径 |
| MF-L3 | 后端生成并通过 API 下发，前端远程消费 | 拒绝为唯一源 | 离线/旧客户端/构建期类型不可保证；远程 schema 可作为补充，不作唯一源 |
| MF-L4 | 手写 shared JSON manifest（不经 registry） | 拒绝 | 与 122 registry authoring 双写；字段/默认值/验收漂移；违反 ADR-MAP-07 |

> MF-L1 的 generated artifact 不是手写事实源；它必须由 registry + 可执行 overlay 确定性
> 生成，且生成器/产物同 PR 评审。若 Owner 选择 MF-L2，必须补“离线校验/旧客户端/
> 审计”的等价机制，否则不推荐。

**推荐 MF-A 的精确边界**：

1. **Registry（122 行）**：authoring source for interfaceId/family/variant/availability/
   targetDto/fieldMetadata/defaultsEvidence/acceptance/migration/contractHash/
   evidenceStatus/blockedFields；不内嵌 evaluator/kernel 实现。
2. **FeatureManifestSet（21 个 FeatureType）**：generated projection for executable
   params/form/ports/structuralKeys/evaluatorKey/preview/risk/hitl/toolSpec/aiSpec/
   capability/i18nKey/tests；其中与 registry 重叠的字段必须由 registry 生成，不得手写；
   registry 未覆盖的可执行字段进入**受评审的 overlay**（按 FeatureType），不得复制
   `fieldMetadata`/默认值/验收。
3. **OpRegistry**：op 的独立单一来源；manifest 不生成 op 种类（FEATURE-MANIFEST-V0
   §6.1）。
4. **生成物**：shared TS 类型、opDsl 白名单、后端 zod/registry、UI form 元数据、
   ribbon/capability、AI/MCP 目录、i18n key/tests skeleton；全部带“GENERATED”头，
   禁止手改；生成漂移门 CI diff=0。
5. **不生成**：kernel 实现、evaluator 行为、动态几何、运行时 cap 状态（能力状态仍以
   账本为准）。
6. **ADR-G2-01 修订**：其“manifest 是 FeatureType 唯一事实源”的措辞必须与新分层对齐
   （registry 为接口 authoring；manifest 为可执行投影）；修订需 Owner/ARB，不在本包
   自动生效。

> **Sketch 范围不静默缩减**：ADR-G2-01 §2.3 的“特征/草图 params”覆盖草图；
> FEATURE-MANIFEST-V0 §7.7 的 S6（v0 只做 21 个 FeatureType、草图 params 延后）只是
> **未批准的缩减提议**。本包不批准 S6；manifest 存储/generator 必须为草图 manifest
> 预留独立 section/集合（或同一 source 的 sketch 分片），NR-004/005/006/008/009/010
> 裁决前不冻结草图字段；不得把“21 条覆盖”写成“ADR-G2-01 已完整实现”。

### 4.3 hash 与运行时握手

| 项 | 推荐 |
|---|---|
| Hash 输入 | `manifestSchemaVersion/manifestVersion/contractAnchor/entries/migrations`（FEATURE-MANIFEST-V0 §4.2）；JCS/RFC 8785 canonical；entries 按 type、migrations 按 `(type,from,to)` 排序；可选字段省略不写 null；数字有限；字符串 NFC |
| Hash 格式 | `sha256:<64 lowercase hex>`；`hashNormalization` 版本化；固定 golden vector 重算 |
| Registry hash | 122 行 registry 的 canonical hash 作为 **CI/对账/接口 conformance hash**；每行 `contractHash` 继续用于接口 conformance。**REQUIRES OWNER/ARB DECISION (H04)：** “运行时不强制用它做写门”与已批准 ADR-MAP-07 §2.1 的 `contractHash` 握手用途存在张力，须显式修订 ADR-MAP-07 或把 per-row `contractHash` 纳入 manifest entries/manifestHash |
| 覆盖范围 | **只覆盖 frozen entries**（`paramVersion>=1` 且无 blockedFields）；needs-review 行不进入 enforce manifest/hash；另存 `needs-review` 报告 |
| 冻结位置 | `contract-freeze.json` 顶层 `manifest` 段（`hashNormalization` + 值）；release manifest 记录同一值；**拒绝第二冻结位置** |
| 运行时握手 | 客户端/服务端交换 `{interfaceVersion, manifestHash, sharedPackageVersion}`；`off/shadow/enforce` 三模式 |
| enforce | 仅 G1 + S-G2-01 + ARB/Owner 后；不匹配 => 写 fail-closed、读仅审计只读窗口；无 hash = 不匹配；不得静默继续/自动迁移 |
| shadow | 记录 mismatch/告警，不阻断；不得自动改写 params |
| package 版本 | 当前 shared semver 1.0.0 与 `interfaceVersion` 1.88.0 未对齐；在 enforce 前必须建立机器可检查机制（同步 semver / `lubancadContractVersion` / release 映射）；未解决前不得宣称对齐 |
| RPC v2 交互 | 1.88 backend 可服务 1.87 web；manifest 握手不能替代应用层能力门（R2）；v2 字段下发仍须客户端能力 pin |

> **REQUIRES OWNER/ARB DECISION (M09)：** 当前 registry 没有 `registryVersion`（只有
> `schemaVersion:1`）。在 manifest authoring 前必须新增 `registryVersion`（或
> contractAnchor）并把它纳入 manifest hash/contract-freeze；否则 CI 只能比字节，
> 不能说明哪一版接口目录被冻结。

**关键决定**：**needs-review/evidenceStatus 不进入 manifestHash**。否则 NR 裁决/证据
变化会导致所有客户端握手失败。`evidenceStatus`/`realStackRef`/测试计数属于证据面，
不是语义契约；manifestHash 只覆盖冻结的 schema/版本/端口/迁移/可执行元数据。
**shadow 的 full draft 可以包含 21 条（含 blocked 标志）用于 diff/pilot，但 enforce
artifact 只含 frozen entries；两者的 hash/存放/门禁必须分开，不得拿 full draft 的
hash 做运行时握手。enforce artifact 仍要求 21/21 frozen；未全部 frozen 时只能
shadow，不得生成 enforce artifact，也不得把“20/21 + 跳过”伪装成覆盖。**

### 4.4 NR-001..010 裁决路径

| NR | 领域 | 影响字段 | 本包建议裁决时点/归属 | 对 manifest 的影响 |
|---|---|---|---|---|
| NR-001 | Sheet Metal Model + Bend：Symmetric 端型 | `symmetric/endBound` | AG2/AG6（sheet metal 不在 21 类型）；Owner/规格 | 不进入 21 FeatureManifest；registry 行 `paramsVersion=0` |
| NR-002 | Sheet Metal Bend Relief：depth scale 上限 | `depthScale` | AG2/AG6 | 同上 |
| NR-003 | Sheet Metal Joint：K Factor 单位/范围 | `kFactor` | AG2/AG6 | 同上 |
| NR-004 | Sketch slot：尺寸是否链接 | `slotWidth/linkedDimensions` | Sketch/AG2；B1 门 | 草图 manifest/registry 对应行不冻结 |
| NR-005 | Sketch insert image：支持格式 | `imageFormats` | Sketch/AG2 | 同上 |
| NR-006 | Sketch coincident：多选配对规则 | `pairs` | Sketch/AG2；显式 pairs | 同上 |
| NR-007 | Extrude：Surface/Thin × Result 组合 | `creationType/operation` | **21 类型内，需在 extrude `paramVersion` 冻结前裁决**；live UI/产品 | 阻塞 extrude 行 frozen；其余 20 个 FeatureType 可在 shadow 中推进（仍受各自 schema/证据门约束） |
| NR-008 | skConstraint 绑定 | `constraintType/bindings` | B1 实施门（AIRR-SKETCH B-15-05） | 约束 schema 不冻结 |
| NR-009 | ConstraintType 全集 | `constraintType` | B1 实施门 | 同上 |
| NR-010 | skImage 返回值 | `imageId/cornerIds` | B1 实施门；影响 SketchVertex 身份 | 同上 |

> conic §3.6.4 是独立 B1 实施门，不属于 NR-001..010，但同样在草图 schema 冻结前
> 必须裁决；本包不把它合并进 NR 或静默关闭。

**统一裁决协议（推荐）**：

1. **证据优先**：Onshape live UI 实测（记录 URL/日期/截图或 DOM/哈希）或 Owner 产品
   裁决；文档冲突本身不是证据；不得用“文档未反对”当实测。
2. **逐项记录**：在 `needs-review.json` 增加 `resolution/status/resolvedBy/resolvedAt/
   evidenceRefs`；同步 registry 行的 `evidenceStatus/blockedFields/paramsVersion`；
   重算 `contractHash`；不得只改正文。
3. **裁决前**：对应字段不得冻结、不得记 full、不得填 `realStackRef`；`paramsVersion`
   保持 0；不得生成 enforce manifest 行；shadow 可在报告中显示 `needs-review`。
4. **裁决后**：只有证据 + 规格 owner/Owner 签字才可把 `paramsVersion` 从 0 升到该行
   声明的首个可执行版本（>=1）；升版需要 schema/迁移/验收；不得只改状态。
5. **优先级**：NR-007 先于 extrude manifest freeze；NR-004/005/006/008/009/010 先于
   sketch manifest/schema freeze；NR-001..003 先于 sheet metal registry freeze。
6. **无法裁决**：保持 blocked；不得用默认值/猜测冻结；产品不得宣传该接口 full。

### 4.5 shadow generator 路径

| 阶段 | 行为 | 门/证据 | 回退 |
|---|---|---|---|
| S0 Manifest schema v0 | 冻结 manifest schema/字段/不变量；golden hash vector；人工评审 21 条 | 本文/ADR-G2-01/FEATURE-MANIFEST-V0；ARB | 不生成产品文件 |
| S1 Shadow generation | 生成到临时目录；与手写面 diff；不消费；生成物带 GENERATED 头；确定性（无网络/时钟/环境） | 生成 diff 可解释；旧类型零回归；CI 漂移门 | 删除生成物；`FEATURE_MANIFEST_MODE=off` |
| S2 单特征 pilot | 选一个简单特征（如 extrude blind 或 hole）由 manifest 驱动表单/DSL/AI spec；对拍旧 UI | pilot 无回归；DSL 往返；form 元数据一致 | 切回旧 UI/手写面 |
| S3 Shadow consumption | 开关选择生成物/手写物；shadow 记录差异；不阻断 | 差异可解释；无第二事实源 | 回 off |
| S4 Enforce/冻结 | 生成物成为唯一来源；握手 enforce；ARB 签字 | G1 + S-G2-01 + ARB/Owner；G2 冻结记录 | 各开关回 shadow/off；不删旧源 |

**硬规则**：

1. 生成器不访问网络/时钟/环境路径；同输入同字节同 hash。
2. 生成物禁止手改；修复只改 registry/manifest/生成器。
3. 生成漂移门：CI 重新生成到临时目录并 diff；非零阻断；`--update` 仅用于有意变更
   且同 PR 记录版本 bump/评审。
4. 全等门：`type` 集合 = `LubanFeatureType` = `opDsl.FEATURE_TYPES` = form/capability/
   AI 目录键集合（按可达范围）；21/21；不得有占位/空 schema。
5. 覆盖门：少于 21 条、重复 type、空/占位 schema、缺 inputs/outputs/structuralKeys/
   tests → 生成失败；不得“先跑起来再补”。
6. 手写注册点冻结：v0 批准后已有类型不得新增手写注册点；新增点必须由 manifest 生成。
7. 能力状态不入 manifest；能力账本/registry 是状态事实源。
8. **enforce 不得早于 G1**；G1 未通过只能 shadow/off。

### 4.6 影响文件/契约（公开侧）

| 文件/契约 | 影响 |
|---|---|
| `docs/parity/part-studio-interface-registry.json` | 122+4 行 authoring source；NR/evidence/paramsVersion 更新 |
| `docs/parity/part-studio-interface-needs-review.json` | NR 裁决记录；阻塞字段；证据引用 |
| `docs/parity/validate-registry.mjs` | 结构/对账/evidence 校验；NR 状态扩展（未来） |
| `docs/architecture/ADR-G2-01-feature-manifest.md` | Proposed；需 ARB/修订以对齐 MF-A |
| `docs/architecture/FEATURE-MANIFEST-V0.md` | Proposed；字段契约/hash/握手/迁移 |
| `docs/architecture/ADR-MAP-07-interface-registry-and-feature-op-sdk-DRAFT.md` | Owner approved；registry authoring 边界 |
| 未来 `luban-cad/packages/shared/**/feature-manifest*`（位置未定） | manifest source/generated projection；本包不新建文件 |
| `luban-cad/packages/shared/src/opDsl.ts` | 生成/校验 FEATURE_TYPES 21/21 |
| `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts` | 类型/字段生成目标；版本与 manifest hash 对齐 |
| `luban-cad/apps/web` 表单/ribbon/capability/AI 目录 | 后续生成的消费方；pilot 前不改 |
| `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`contract-freeze.json`、contract bundle | manifest hash / registry hash 冻结位置（未来） |
| `scripts/check-contract-freeze.mjs` | 未来扩展 manifest hash（独立 PR） |
| 私有 backend zod/registry | 生成物/校验消费方；不手写第二份 schema |

### 4.7 所需 AIRR/ADR

1. **ADR-G2-01 修订/ARB**：明确 MF-A 分层单一来源；manifest 是 21 可执行类型的投影，
   registry 是 122 接口 authoring；解决“manifest 唯一事实源”的措辞冲突。
2. **FEATURE-MANIFEST-V0 ARB**：字段/hash/握手/迁移/回退；当前 Proposed。
3. **Manifest storage/implementation ADR**：存储位置按 MF-L1（registry 公开 JSON +
   shared checked-in generated artifact）；generator 语言/所有权、生成的
   contractAnchor/package 版本对齐（D-M0-1/D-M0-3）。
4. **ADR-MAP-07 附录**：registry→manifest 投影/`contractHash`/evidence 不进入语义 hash。
5. **AIRR-MANIFEST / AG2**：generator 实现、pilot、CI 漂移门、旧 fixture、真栈计划。
6. **NR 裁决记录**：Owner/规格 owner 逐项签字；不是 ADR，但必须是可复核证据。
7. **CCB**：shared 契约/版本/配对发布；contract-freeze/bundle。

### 4.8 测试/证据计划（全部 Not run）

| ID | 场景 | 期望 |
|---|---|---|
| MF-T01 | golden hash vector 重算 | 与 FEATURE-MANIFEST-V0 §4.2 向量一致；JCS 稳定 |
| MF-T02 | 21/21 type 集合 = LubanFeatureType = opDsl | 全等；缺/多/重复阻断 |
| MF-T03 | generator 临时目录 diff | 非零阻断；同输入同字节/hash |
| MF-T04 | 旧 params/旧 DSL/旧 fixture | legacy 1 可读；未知高版本 fail-closed；不批量改写 |
| MF-T05 | 握手矩阵：同源/旧客户端/无 hash/hash 不匹配/只读窗口 | enforce 写拒绝；shadow 仅告警；审计 |
| MF-T06 | NR 行 `paramsVersion=0`/blockedFields | 不冻结、不记 full、不生成 enforce manifest |
| MF-T07 | NR 裁决后升版 | 证据/签字/迁移/验收齐备才允许；contractHash 重算 |
| MF-T08 | 生成物手改 | CI 漂移门阻断；修复只改 source |
| MF-T09 | 单特征 pilot（extrude blind/hole） | 表单/DSL/AI spec 对拍；旧 UI 零回归 |
| MF-T10 | registry reconciliation / 158/150/28 | 仍 `unreconciled` 时不得 `--expect 122`；owner 选择后才闭合 |
| MF-T11 | manifestHash 与 contract-freeze/release manifest | 同值；无第二冻结位置 |
| MF-T12 | package version 对齐机制 | enforce 前机器可检查；未对齐不得宣称 |

### 4.9 风险

| 风险 | 影响 | 缓解 |
|---|---|---|
| god manifest/双 source | 漂移/返工 | MF-A 分层；registry authoring；生成物不手改；CI diff |
| evidenceStatus 进入 hash | NR 裁决导致握手误杀 | hash 只覆盖 frozen entries；证据面单独报告 |
| NR 长期不裁决 | 21/122 冻结推迟 | Owner 明确优先级；NR-007 先于 extrude；其余按域 |
| 生成器不确定 | hash 漂移/不可复现 | 无网络/时钟；JCS；golden vector；CI |
| 握手先于 G1 | 发布误杀/旧客户端 | enforce 只在 G1 后；shadow 过渡；只读窗口审计 |
| 包版本/接口版本不一致 | 握手误判 | 机器可检查对齐；发布门；不单独依赖包版本 |
| registry 122 未对账 | 假 122/假 full | 保持 unreconciled；owner 选择 158/150/28；`--expect 122` 后置 |
| 手写注册点继续增长 | manifest 无法单源 | v0 后冻结新增手写点；阻断合并 |

### 4.10 不宣称（Manifest）

- 不宣称 Feature Manifest/生成器/manifest hash/运行时握手已实现/已冻结/已批准；
- 不宣称 ADR-G2-01 / FEATURE-MANIFEST-V0 已 ARB 签字；
- 不宣称 122 registry 已 reconciled 或 158/150/28 已证明；
- 不宣称 NR-001..010 已裁决，或对应字段可冻结；
- 不宣称 21 类型已由 manifest 生成/表单/DSL/AI spec 已统一；
- 不宣称 manifest 会关闭任何 Gate/Stage/release。

---

## 5. 横切断言、Owner 行动与关闭条件

### 5.1 本包明确不宣称（汇总）

1. 不宣称 Q-7/N-4/GS/Manifest 任一决策已获 Owner/ARB 批准；
2. 不宣称 `resolveQuerySpec`、Query BIS/schema、GS 进程池、Feature Manifest 已实现、
   已接线、已发布或已冻结；
3. 不宣称任何 Gate/Stage/Phase B 状态变化：**G0 NO-GO、G1 formal 0/15、G2 未冻结、
   G3 未开始、Stage 1 未启动；无 release**；
4. 不宣称许可/接入状态变化：ACIS 仅 Modeler + Polyhedra；STEP/healing/OCCT/Slvs
   等仍按 blocked 处理；TrueForm/绳墨仍是私有仓未接入/未切换能力；
5. 不宣称 shared 契约测试/harness/StandaloneDb 是产品/真栈/Gate 证据；
6. 不宣称本包替代 AIRR、ADR、CCB、Security/Legal 评审；
7. 不宣称 NR-001..010 已裁决或 122 registry 已 reconciled；
8. 不宣称 Q-4/S-4/AT-12 数值已批准。

### 5.2 Owner 需要逐项选择的最小集合

| Owner 决策 | 选项 | 推荐 | 不选的影响 |
|---|---|---|---|
| OD-Q7-01 RPC 面 | A/B/C/D | A（Feature RPC additive 只读方法） | 不新增 RPC；UI 只能走 FeatureOp 内部解析 |
| OD-Q7-02 版本/发布 | CCB 版本 + 配对 | additive minor、clean bundle | 不 bump、不接线 |
| OD-Q7-03 preview/compile | 共用/独立 | 共用同一 resolver；preview 零写 | preview 不实现 |
| OD-Q7-04 上限 | Q-4/S-4/AT-12 | 服务端强制 + Owner 数值 | 不对产品开放 |
| OD-N4-01 schema 放置/版本 | 1.0.4 累积 / 1.0.5 / 独立 Query schema | 未定；schema ADR 必须在 1.0.4 累积类集与 1.0.5/独立之间选择（M3 已使用 1.0.4） | 不写 schema |
| OD-N4-02 compiled cache | Cache/Receipt / params | compiled refs 只入 Cache；Receipt 只存 digest | 不实现 cache |
| OD-N4-03 复合锚点 | 重算 / 持久展开 | 重算，不展开 | 复合锚点 unsupported |
| OD-N4-04 迁移/回滚 | 唯一映射 / 宽松 | 唯一映射；无 downgrade | 不迁移 |
| OD-GS-01 拓扑 | 同机池 / in-MS / worker threads / remote | 同机池（ADR-MAP-02） | 不实现 GS |
| OD-GS-02 协议 | typed IPC / HTTP / in-process | typed IPC + CAS | 不跨进程 |
| OD-GS-03 取消/背压 | 有界/无界/承诺 cancel | 有界 + kill worker 硬超时 | 不承诺取消/超时 |
| OD-GS-04 写回 | MS-only / GS 写 | MS-only 重查 | 拒绝 GS 结果 |
| OD-MF-01 source | MF-A/B/C/D/E | MF-A（registry authoring + generated manifest） | 不生成 manifest |
| OD-MF-02 hash/握手 | off/shadow/enforce + 冻结位置 | shadow→enforce；contract-freeze 单点 | 无握手 |
| OD-MF-03 NR | 逐项裁决/推迟 | 按 §4.4 优先级；未裁决保持 0 | 字段 blocked |
| OD-MF-04 shadow | 先 shadow / 直接 enforce | shadow → pilot → enforce；enforce 不早于 G1 | 不做生成器 |
| OD-MF-05 存储位置 | MF-L1/L2/L3/L4 | MF-L1（registry JSON + shared generated artifact） | 不生成/不 check-in |

### 5.3 决策前必须保持关闭的事项

- 不新增公共 RPC 方法（Q-7 未批；默认门不是对 ADR-MAP-16 DRAFT 非目标的批准，
  新增方法仍须 Owner 选择 + 显式修订/新 ADR）；
- 不写 Query BIS/EC schema、不执行迁移（N-4 未批）；
- 不实现/启用 GS 进程池、op-local QueryEngine、写回（D-03..D-05 未批）；
- 不生成/消费 enforceable Feature Manifest、不冻结 21/122、不裁决 NR；
- 不 bump RPC/interfaceVersion、不重新生成 contract bundle 作为发布证据；
- 不修改任何 ADR/AIRR 的批准状态；不把本包当批准记录；
- 不宣称任何测试 PASS（未执行的 case 保持 Not run）。

### 5.4 每个门的关闭条件（本包建议）

| 门 | 关闭条件（建议） |
|---|---|
| Q-7 | ADR/AIRR 批准 + shared RPC/DTO 版本 + contract-freeze/bundle + backend handler + web 只读消费 + StandaloneDb/真栈 + Q-4 上限 Owner 批准；不关闭 Gate |
| N-4 | 实现级 schema/迁移 ADR + 私有 schema 评审/ARB + 旧 fixture + dry-run/apply/verify/rollback + StandaloneDb/真栈 + 回滚演练；不关闭 Gate |
| GS D-03..D-05 | AIRR/ADR + in-MS 同接口 + 进程池/协议 + 取消/背压 + op-local 双 op 用例 + 写回 stale 零写 + crash 隔离 + 真栈 + S-4/AT-12 数值；不关闭 Gate |
| Manifest | ADR-G2-01/ARB + manifest storage ADR + NR 裁决 + shadow generator diff + 单特征 pilot + hash/握手 + 旧 fixture + 发布门；enforce 需 G1；不关闭 Gate |

### 5.5 签字块（DRAFT；未签）

| 角色 | 姓名 | 日期 | 结果 |
|---|---|---|---|
| Owner | TBD | — | **未签（DRAFT / Owner pending）** |
| ARB | TBD | — | **未签（DRAFT）** |
| Security（如适用） | TBD | — | 未签 |
| Legal（如涉及许可/分发） | — | — | 不适用/许可项仍 blocked |

---

## 附录 A：公开参考索引

- `docs/architecture/MAP-FULL-WBS-2026-12-06.md`
- `docs/architecture/ADR-MAP-01-feature-op-layer-and-four-planes-DRAFT.md`
- `docs/architecture/ADR-MAP-02-geometry-service-process-topology-DRAFT.md`
- `docs/architecture/ADR-MAP-03-persistent-identity-and-reference-service-DRAFT.md`
- `docs/architecture/ADR-MAP-06-query-selection-algebra-DRAFT.md`
- `docs/architecture/ADR-MAP-07-interface-registry-and-feature-op-sdk-DRAFT.md`
- `docs/architecture/ADR-MAP-16-rpc-v2-additive-fields-DRAFT.md`
- `docs/architecture/ADR-G2-01-feature-manifest.md`
- `docs/architecture/ADR-G2-06-native-constraint-solver.md`
- `docs/architecture/FEATURE-MANIFEST-V0.md`
- `docs/architecture/AG1-B0-QUERY-ERRATA-AND-DESIGN-2026-12-06.md`
- `docs/architecture/AG1-BIS-SCHEMA-BACKEND-DESIGN-2026-12-06.md`
- `docs/architecture/AG1-IMPL-DESIGN-SKETCH-QUERY-2026-12-06.md`
- `docs/architecture/AG1-CONTRACT-HARDENING-2026-12-06.md`
- `docs/architecture/AG1-PHASE-B-STATUS-2026-12-06.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
- `docs/architecture/CANONICAL-SOURCES.md`
- `docs/architecture/EXCEPTIONS.md`
- `docs/parity/part-studio-interface-registry.json`
- `docs/parity/part-studio-interface-needs-review.json`
- `docs/architecture/PART-STUDIO-INTERFACE-RECONCILIATION-CLOSURE-2026-12-06.md`
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
- `luban-cad/packages/shared/src/modeling/{query,query-v2,query-engine,gs-protocol,identity-v2,version-gate}.ts`
- `scripts/map-harness/`（合成参考模型；不是产品证据）

## 附录 B：决策记录模板（Owner 填写）

```text
决策 ID：
选择：A / B / C / D / 自定义
日期：
签字：Owner / ARB /（Security/Legal 如适用）
范围：
不包含：
前置条件：
回滚/失效条件：
证据指针（公开）：
```

> 本附录只是记录模板；本文件不包含任何已填写签字。
