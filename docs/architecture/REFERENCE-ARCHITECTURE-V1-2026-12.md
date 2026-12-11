# 参考架构 v1（Part Studio Phase 1 + Phase 2 预留）

> 状态：**Draft v1 / Proposed；owner confirmed direction 2026-11-30；Phase 0.5
> W1–W2 评审材料；不是冻结、不是实现授权、不是 Gate 证据。**
> **状态更新（2026-12-08）：input/historical；v2 目标以 MAP v2.1
> （[MODELING-ARCHITECTURE-PROGRAM-2026-12.md](./MODELING-ARCHITECTURE-PROGRAM-2026-12.md)）
> + Phase 1 总计划（[PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md](./PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md)）
> 为准。本文保留为 Phase 0.5 W1–W2 评审/历史输入；不是冻结、不是实现授权、
> 不是 Gate 证据。**
> 依据：[D1 范围](./PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md)（owner 已批准）、
> [Phase 0.5 计划](./PHASE-0.5-ARCHITECTURE-HARDENING-2026-12.md)、
> [建模架构评估](./MODELING-ARCHITECTURE-ASSESSMENT-2026-11-30.md)、
> [能力矩阵](./MODELING-CAPABILITY-MATRIX-2026-11-30.md)、
> ADR-G2-01..04、`FEATURE-MANIFEST-V0.md`、`IDENTITY-ACL-DESIGN.md`、
> `SESSION-ISOLATION-DESIGN.md`。
> 范围：Phase 1 Full Part Studio（1A/1B/1C）+ Phase 2 装配预留；MCP 接口规格。
> Gate 不变：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。

---

## 0. 结论与使用方式

1. **方向**：保留单一写管道（FeatureOp/直改标准生命周期）、iModel/BIS + params
   事实源、solver-neutral 与内核边界；在其上补齐 **身份、契约、执行器、数据管理、
   信任** 五层。
2. **本文是目标架构**，不是现状描述；现状与差距见评估/矩阵。AML-0..5 用于评估，
   不替代七维能力账本。
3. **Phase 1 采用 Full Part Studio（1A/1B/1C）**；Phase 2 装配只做契约预留，
   不在 Phase 1 实现。
4. 任何实现必须按 P0-04 完成 AIRR/ADR；本文不授权编码、不冻结 G2。

---

## 1. 目标、非目标与约束

### 1.1 目标

- Phase 1 结束时可诚实地宣称：D1 纳入清单内的 Part Studio 草图/约束/特征/配置/
  数据复用工具，按 Onshape 语义可用、可撤销、可持久化、可冷重开、可被 MCP
  以稳定契约调用。
- 每个工具/参数分支有七维证据与 AML 证据；无 `full=0` 的家族不得宣称完成。
- Phase 2 装配可在不重写 Phase 1 身份/契约/数据层的前提下扩展。

### 1.2 非目标

- 不在 Phase 1 实现 Assembly/Drawing/PDM/Release/BOM/PLM、实时协同/评论/Follow、
  FeatureScript 解释器、CAM/PCB/Render/Simulation、许可 InterOp 导入导出。
- 不宣称 Onshape 全产品、生产/HA/多租户。
- 不以第二套建模/undo/selection API 绕过 FeatureOp/标准工具生命周期。

### 1.3 约束

- iModel/BIS + params 是唯一模型事实源；checkpoint/几何/region 是派生。
- 公共仓不出现私有源码/密钥/native 证据/客户数据。
- 扩展必须 fail-closed；未知 schema/版本/引用/配置不得静默回退。
- 兼容旧文档：新增字段 additive/可迁移；未知高版本拒绝；旧 fixture 必须可读。

---

## 2. 分层架构

```text
L4 验证/运营：七维账本 + AML 矩阵 + Onshape corpus + oracle + 不变量/证据
L3 草图/约束：实体/约束/尺寸/变量/表达式/region/平面关联 + solver-neutral
L2 执行：FeatureOp/DAG/ports/多输出/拓扑引用/preview/undo/cache
L1 契约：Manifest/paramsVersion/TopologyRef/SelectionRef/Command/Undo/MCP schema
L0 数据/文档：Document/Tab/Workspace/Version/Changeset/Checkpoint/NV/Config/Ref/ACL
```

| 层 | 唯一职责 | 禁止 |
|---|---|---|
| L4 | 证据、能力状态、回归 | 用 UI/demo 替代证据 |
| L3 | 草图语义与求解/region | 自管模型事实源/第二套 params |
| L2 | 编辑执行与事务 | 隐藏 cache 依赖/绕过租约/ACL |
| L1 | 跨仓契约/版本/迁移 | 手写第二套注册点/DTO |
| L0 | 文档/版本/引用/权限/审计 | 把 checkpoint/几何当事实源 |

---

## 3. 数据与事实源

| 对象 | 事实源 | 派生/缓存 | 关键约束 |
|---|---|---|---|
| Document/Tab/Workspace/Version | L0 元数据 + changeset/NV/checkpoint | 目录/缩略图 | typed tab/版本目标/ACL |
| Sketch | `params`（entities/constraints/plane/externalRefs） | solved 坐标、regions、投影 | 稳定 ID/region 签名/paramsVersion |
| Feature | `params` + identity/order/suppressed/status | 几何输出/cache | ports/DAG/paramsVersion |
| Body/Part | BIS 元素 + 几何流 | 显示/tile | body/part/occurrence 身份 |
| Changeset | append-only 账本 | checkpoint | 不可变/父链/hash/无洞 |
| Checkpoint | 派生快照 | 打开加速 | 与 changeset 精确绑定、可回读 |
| Config/Reference | L0 配置/引用事实 | 解析结果/Where Used 索引 | 版本/配置 pin、fail-closed |
| OpLog/Audit | 操作事实 | 查询投影 | 真实 actor/不可变/可回放 |

**规则**：本地 save ≠ 云端持久化；只有封账 changeset 是云端事实；checkpoint 不是
save ack；FeatureOp 成功必须区分 local/committed。

---

## 4. 身份模型（Identity First）

所有跨层引用必须使用稳定、可迁移、可 fail-closed 的身份；不得依赖数组索引/
显示顺序/UserLabel。

| 身份 | 建议形态 | 用途 |
|---|---|---|
| DocumentId/TabId/WorkspaceId/VersionId | 稳定 ID + kind | typed tab/版本/引用/ACL |
| FeatureId | 稳定 ID（已有） | 特征引用/端口/审计 |
| SketchEntityId/ConstraintId | 稳定 ID（新增；兼容局部 int） | 约束/特征/外部引用 |
| RegionId + RegionSignature | 稳定 ID + 实体集签名 | 下游 extrude/revolve/profile |
| TopologyRef | `{document, workspace/version, body, nodeId, entityId, kind, validity}` | 面/边/顶点选择 |
| SelectionRef | 域 + 解析结果/unsupported | 批量 pick/Agent/MCP |
| Part/OccurrenceId | Part Studio body → Assembly occurrence 映射 | Phase 2 装配/BOM |
| ConfigId/ConfigSetId | 配置身份 + 输入集合 | 配置评估/引用/发布 |
| ReferenceId | source doc/version/tab/config + target | Derived/Where Used |

**迁移**：旧局部 ID/area index 通过一次性迁移映射到稳定身份；无法无歧义映射的
引用必须 fail-closed 并有报告，绝不允许静默改指。旧文档只读/延迟迁移策略另行
AIRR/ADR。

---

## 5. 契约层（L1）

### 5.1 Feature Manifest（C1）

- 每个 FeatureType 的 manifest 是 schema/form/ports/capability/AI/MCP/测试的
  **唯一来源**；生成 shared 类型/opDsl/表单/注册表/文档。
- 字段：type、version、params schema、`paramsVersion`、inputs、outputs、
  structural keys、selection domains、capability/AI/MCP metadata、migrations、
  test vectors。
- 运行时 `interfaceVersion` + `manifestHash` 握手；不匹配写路径 fail-closed，
  读路径仅显式只读降级。
- packageVersion/interfaceVersion/manifestHash 必须对齐；无第二手写注册点。

### 5.2 paramsVersion 与迁移（C1/C2）

- sketch/feature params 顶层 `paramsVersion`（legacy=1/缺失）。
- 未知高版本 fail-closed；迁移按 `(type, from→to)` 登记；旧 fixture 矩阵。
- 严格 schema：未知键拒绝或显式保留策略；不得静默 strip/持久。
- 迁移不批量改写旧文档，除非 owner 批准并备份/回滚。

### 5.3 输入/输出端口（C2）

- `inputs[] {role, source, required, multiplicity, selectionDomain}`；
  `outputs[] {portId, kind, cardinality}`。
- 单输出 legacy 合成 `main`；下游引用 `{featureId, portId}`，禁止只引 featureId。
- 一个输出端口一个生产者；多输出（split 双侧、mirror new-body、pattern 实例、
  composite）可被下游消费；保留工具体/merge scope 显式。
- 结构键不可静默 update；结构编辑走删除/重建或专用 op。

### 5.4 拓扑/选择（C3）

- `TopologyRef` 必须带 document/workspace/version/body/kind/validity；顶点要么
  稳定 ID，要么显式 `unsupported`。
- 解析契约：resolved / ambiguous / stale / unsupported；歧义 fail-closed。
- SelectionDomain 与批量 pick 预算；选择不成为第二状态机。
- 跨版本/分支的拓扑引用在 Phase 2 装配前必须有稳定策略。

### 5.5 命令/undo/MCP（C5/C6 + MCP）

- 单一命令注册面/工具生命周期；FeatureOp/直改走标准事务。
- 用户可见操作组：edit/preview/commit/cancel/undo/redo；per-user/session 归属；
  push 不得静默破坏 undo（明确策略）。
- MCP 工具 schema 由 manifest 生成；调用必须走 FeatureOp/标准工具生命周期，
  带 idempotency key、base version、preview/commit、HITL 破坏性确认、审计。

---

## 6. 执行层（L2）

### 6.1 特征图/执行

- 目标：显式 DAG + 多输出 + 任意插入/删除/rollback（Onshape 主特征树行为）。
- 分阶段：先信封/端口 + 双端口（split/mirror）Spike，再按 history-ordered（`historyPosition`）执行（DAG 只做依赖校验/失效；D-03 A，2026-12-06，见 `docs/architecture/CANONICAL-CONFLICT-DECISIONS-2026-12-06.md`）；未通过不冻结
  多输出执行器。
- 依赖边必须覆盖所有真实引用，包括 pattern/mirror 的源特征；禁止隐藏 cache 读。
- 每输出端口有 producer/consumer；删除/重排/抑制有依赖图守卫。

### 6.2 预览/提交/失败

- preview 与 commit 共享同一 validate/plan（或明确双路径但测试等价）；
  preview 零副作用（冷缓存不得触发写重建）。
- 失败零变更；成功返回输出/body receipt、affected features、warnings；不得只
  `{ok}`。
- warning/error 结构化；树/状态/诊断由同一来源。

### 6.3 缓存/重算/undo

- cache 以 `dbKey + kernel/format + paramsVersion + revision/epoch` 为键；
  pull/native undo/redo/外部 changeset 后失效/重建。
- 读路径不隐式 rebuild/写库；cold open 确定。
- 单一用户可见 undo 语义；原生 tx/OpLog/Hub history 的关系成契约；push/autosave
  策略明确。
- 操作组/opId/baseChangeset/idempotency/output receipt 进入 OpLog/审计。

---

## 7. 草图/约束层（L3）

- 实体/约束/尺寸/变量/表达式/region/外部引用按 D1 1A 范围实现；21 创建实体 ×
  15 手动约束矩阵，不以“工具入口”代替组合覆盖。
- solver-neutral 是通用约束 IR（或明确受限 2D 语义），不是 libslvs 形状表；
  绳墨替换不改变上层语义。
- region 身份/签名/平面关联/表达式单位/诊断/undo 按 AIRR 设计；关键不变量
  I2（稳定身份）先于特征家族扩展。
- 草图写路径统一：数值/表达式/整表更新不得形成多个不一致的验证路径；加 revision/
  ETag 防陈旧覆盖。

---

## 8. 数据管理层（L0）

### 8.1 Phase 1 最小集

- typed tabs（Part Studio/Variable Studio）+ document/tab 身份；legacy 双读。
- changeset/NV/checkpoint/只读版本；精确目标、不回退 head；checkpoint 生成策略/
  保留/规模。
- 配置/文档级变量/paramsVersion；同文档引用；Phase 2 版本引用预留。
- 单写者 + 多只读 + per-session briefcase；真实用户归因/ACL 最小强制；不宣称
  实时协同。
- 持久 push/ack/重试/未推送窗口可见；服务端 outbox 或明确契约限制。

### 8.2 Phase 2 预留（不在 Phase 1 实现）

- typed Assembly tab、occurrence/part 身份、版本/配置引用、Derived/Where Used、
  branch/merge/restore 契约、BOM/Release/PDM 边界。
- 现在不做 UI，但身份/端口/版本引用字段必须预留；否则 Phase 2 返工。

### 8.3 信任边界

- Hub 是 PDP；MS/worker/storage 每个入口是 PEP；共享 key 退役；真实 actor 进入
  changeset/briefcase/OpLog/audit。
- 租户/ACL/审计/DR 按 G1 前置；Phase 1 不宣称企业多租户。

---

## 9. 数据不变量（架构验收）

| ID | 不变量 | 目标 |
|---|---|---|
| I1 | 单一事实源 | BIS+params；派生可失效 |
| I2 | 稳定身份 | 0 silent retarget；删除/重排/area flip fail-closed |
| I3 | 事务/失败 | preview 零副作用；失败零变更；local≠cloud ack |
| I4 | 不可变账本 | append-only/父链/hash/无洞/引用保护 |
| I5 | 确定性冷开 | 版本目标/checkpoint/重建确定 |
| I6 | 依赖重算 | pull/native undo/编辑后缓存失效 |
| I7 | Undo 所有权 | 单一用户可见语义；push 不静默破坏 |
| I8 | 版本化契约 | paramsVersion/严格 schema/旧 fixture/迁移回滚 |
| I9 | 引用/配置 | 版本/配置 pin；Where Used；fail-closed |
| I10 | 持久/归因/生命周期 | outbox/真实 actor/GC/规模 |

Phase 0.5 退出前至少 I2/I3/I5/I6/I8 有自动测试/首批证据；I9 在 Phase 1 数据
最小集内建立。

---

## 10. 验证体系（L4）

- 七维能力账本 + AML 矩阵：每个工具/分支有状态/证据/missing/owner；无 `full`
  无七维证据；gated 不等于 planned。
- Onshape corpus→spec：527 主题映射；153 Part Studio + 68 DM 100% 家族映射；
  strict/approx/blocked/excluded 语义。
- 独立 oracle：Onshape volume/constraint/DXF；禁止自证。
- 真栈证据：单元 + 契约 + StandaloneDb + 真栈 e2e；冷开/undo/预览/失败/迁移。
- 公共仓只放脱敏证据/指针；私有 canary 不复制。

---

## 11. 决策与依赖（W1–W2 输入）

| 决策 | 本文建议 | 依赖 |
|---|---|---|
| D1 范围 | 已 owner 批准 Full Part Studio 1A/1B/1C | — |
| D17 身份 | 稳定 ID + region 签名 + 依赖索引 + 平面关联 AIRR | D1；G2 C3 |
| D11 图/端口 | 先端口信封/双端口，再 history-ordered（`historyPosition`）执行/多输出；DAG 只做依赖校验/失效（D-03 A，2026-12-06）；不先铺特征 | C2/C3 |
| D19 Manifest/params | Manifest 单一来源 + paramsVersion + hash/版本对齐 | C1 |
| D15 账本/checkpoint | 先冻结账本/checkpoint/寿命，再版本图/branch | G1 |
| D18 数据管理 | Phase 1 最小集 + Phase 2 预留；branch/config/PDM 后置 | C4；G1 |
| D20 undo/cache/pending | 单一 undo + revisioned cache + outbox 语义 | C5/C6 |
| D12/D16 | 端到端 ACL/真实归因默认 | G1 |
| D21 solver/实体 | 通用约束 IR/性能目标；1A 先行 | AIRR |
| D22 PDM release 边界 | 与部署 release 分离；Phase 1 不实现 | Phase 2+ |

---

## 12. 不宣称

- 不是冻结/实现/Gate 证据；未完成 AIRR/ADR 与测试前，不得编码。
- 不宣称 Onshape 全量/完整数据管理/PDM/实时协同/多用户/HA/生产。
- Gate 仍 **G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。
