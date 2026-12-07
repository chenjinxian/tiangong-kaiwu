# G2 决策包 C1–C4（2026-12，Phase 0.5 W1–W2 草案）

> 状态：**Proposed decision memo；owner confirmed recommended direction 2026-11-30；
> 未 ARB 签字、未冻结、未实现、不勾 Gate。**
> 依据：`G2-ARB-DECISION-PACKET-2026-11-27.md` D-M0-1..9、
> `FEATURE-MANIFEST-V0.md`、ADR-G2-01..04、D1 范围（owner 已批准）、
> `AIRR-2026-12-SKETCH-REGION-IDENTITY.md`、`REFERENCE-ARCHITECTURE-V1-2026-12.md`。
> 目的：把 W1–W2 需要拍板的 C1/C2/C3/C4 选项收敛成可评审建议；不是最终裁决。
> Gate 不变：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。

---

## 0. 建议摘要

| 决策 | 建议 | 仍需 |
|---|---|---|
| C1-D1 Manifest 位置 | `shared` 内机器可读 JSON 为**唯一来源**，生成 shared 类型/opDsl/form/registry/MCP；后端/前端只消费生成物 | ARB/CCB；S-G2-01 |
| C1-D2 paramsVersion | `params.paramsVersion` 顶层整数；legacy=1；未知高版本 fail-closed | ARB；旧 fixture |
| C1-D3 包/接口对齐 | 显式机器可检查 `contractVersion`/manifest hash；CI 阻断漂移 | ARB；shared 流程 |
| C1-D4 formSchema | v0 最小子集（number/select/enum/boolean/refs/readonly/text + unit/default/visibleWhen/readOnly）；不做完整 FormRuntime | ARB；S-G2-01 |
| C1-D5 sketch 范围 | **拒绝 S6 缩减**：Phase 1 包含全部草图；C1 必须覆盖 sketch params/manifest（可独立 manifest 文件但同一来源） | ARB；AIRR identity |
| C1-D6 握手 | 发布配对 + shadow→enforce；enforce 下无 hash = 不匹配；无人工例外 | ARB；S-G2-01 |
| C1-D7 迁移所有权 | 每个迁移 key 单一实现（优先 shared 纯函数；几何/内核迁移归后端），禁止双份行为；manifest 引用 key | ARB |
| C1-D8 hash 冻结 | `contract-freeze.json` 顶层 `manifest` 段；release manifest 记录同值；拒绝第二冻结位置 | ARB |
| C2 输出端口 | 先冻结 `inputs[]/outputs[]` 信封 + legacy `main`；split/mirror 双端口 Spike 通过后再谈 history-ordered executor（DAG 只做依赖校验/失效；D-03 A，2026-12-06） | ARB；S-G2-02 |
| C3 拓扑/选择 | `TopologyRef` 带 document/workspace/version/body/kind/validity；顶点显式 unsupported；歧义 fail-closed；Phase 2 occurrence 预留 | ARB；S-G2-04 |
| C4 typed tabs | `LubanTab`/`listTabs`/`WorkspaceRef.kind/tabId/versionRef` additive；legacy Part Studio 合成；Phase 1 Part Studio/Variable Studio；Assembly 预留 | ARB；S-G2-03；G1 |

**前置**：C1–C4 的实现都在 Phase 0.5 Exit Gate 后；D1 批准不等于 C1–C4 批准。

> **Owner 方向确认（2026-11-30）**：按 §0 建议推进（shared JSON manifest、
> `params.paramsVersion` 顶层、拒绝 S6 草图缩减、端口信封先行、TopologyRef、
> typed tabs、MCP manifest-first）。这是方向确认，不是 ARB 签字/冻结；实现仍需
> Phase 0.5 Exit Gate 与 ARB。

---

## 1. C1-D1 — Manifest 存储位置（D-M0-1）

| 项 | 内容 |
|---|---|
| 问题 | Manifest Set 的权威位置，满足单一来源、构建期可读、离线校验、hash 可复现 |
| 选项 | ① shared JSON；② 后端生成产物；③ 构建期合并 |
| 建议 | **① shared JSON 为唯一来源**：`luban-cad/packages/shared` 内机器可读 manifest（每 FeatureType 一条 JSON 或一个分片集合）；生成器产出 shared 类型/opDsl/form/registry、后端校验表、web form metadata、MCP schema；后端/前端不得手写第二份。 |
| 理由 | shared 已是跨仓契约包；离线可读；hash 可复现；避免后端与 shared 双源；MCP 规格可从同一 manifest 生成。 |
| 失败判据 | 出现第二事实源；生成物手改；离线不能校验；hash 依赖网络/时间。 |
| 回滚 | 未选定前不产生产品 manifest；生成器只写临时目录。选定后违反属性→撤回并重评。 |
| 依赖 | S-G2-01；CCB/shared 版本；contract-freeze；release manifest |

> 注意：如果团队认为 manifest 不适合放 shared（生成成本/包体），可选后端生成 + shared 只消费，但必须证明 shared 类型/前端/后端/MCP 全部由同一产物生成，且离线可校验；否则不推荐。

## 2. C1-D2 — paramsVersion（D-M0-2）

- 建议：`params.paramsVersion` **顶层整数**；legacy 缺失=1；当前稳定=2（与 AIRR identity 对齐）；未知 >2 fail-closed。
- 读取→校验→写回→再读往返必须保留；不得把版本放 `FeatureTreeEntry` 顶层/文档注册表。
- 迁移按 `(type, from→to)`；manifest 引用 key；旧 fixture；不批量改写。
- 失败：解析/持久化丢字段；未知版本静默继续；回填旧数据。
- 回滚：保持旧字段、双读；回退写 v1；不删历史。

## 3. C1-D3 — 包版本与 interfaceVersion（D-M0-3）

- 建议：在 shared 包元数据中加入可机器检查的 `contractVersion`（或等价显式字段），CI 断言：
  - `contractVersion` == `LubanFeatureRpcInterface.interfaceVersion`；
  - manifestHash 与 contract-freeze/release manifest 一致；
  - package 版本 bump 与双端发布同批。
- 不能只靠文档/人工记忆；不能在机制落地前声称已对齐。
- 失败：漂移未阻断；用 RPC hash 冒充 manifest hash。
- 回滚：机制误伤配对发布时回退到 release 映射校验；不宣称已对齐。

## 4. C1-D4 — formSchema v0（D-M0-4）

- 建议：最小子集，不做完整 FormRuntime：
  - kind：number/select/enum/boolean/edgeRefs/faceRefs/readonlyText/text；
  - 元数据：unit/default/visibleWhen/readOnly/requiredWhen/forbiddenWhen；
  - generated form model 仅覆盖 21 类型；FeatureDialog 逐步改为消费，不在 v0 重写全部 UI。
- 失败：为表单先造完整 UI 框架；生成物与手写表单不一致。
- 回滚：pilot 失败切回旧 6 kind/手写 UI；不删旧字段/旧数据。

## 5. C1-D5 — sketch 是否缩减（D-M0-5）

- **建议：拒绝 S6 缩减。** D1 已批准 Phase 1 包含全部草图/约束；C1 必须覆盖 sketch params/manifest，或由同一 manifest 源生成独立 sketch manifest；不得把草图版本化延后到“以后”。
- 理由：sketch/region 身份 AIRR 已需要 paramsVersion；若 C1 只覆盖 feature，MCP 规格/迁移/旧库会出现两套版本语义。
- 失败：把“延后”写成已批准；宣称草图已版本化；sketch/feature 迁移行为不一致。
- 依赖：AIRR Sketch/Region Identity；S-G2-01；ARB。

## 6. C1-D6 — 握手严格度（D-M0-6）

- 建议：发布配对 + 先 `shadow` 后 `enforce`；enforce 下无 `manifestHash`/`interfaceVersion` 不匹配 = fail-closed；读只读仅经审计窗口；无口头例外。
- 失败：旧客户端静默放行或误杀无回滚。
- 回滚：`FEATURE_CONTRACT_HANDSHAKE_MODE=shadow/off`；不自动迁移/改写 params；保留旧路径。

## 7. C1-D7 — 迁移所有权（D-M0-7）

- 建议：每个 `(type, from→to)` 迁移只有一份实现：
  - params 纯数据迁移：shared 纯函数（manifest 引用 key）；
  - 几何/内核/文档迁移：私有后端；
  - 不得双端各一份；CI 用同一测试向量验证。
- 失败：双端行为不一致；缺失迁移静默继续。
- 回滚：缺失/失败 = `migration-missing`/`migration-verify-failed` fail-closed；旧行只读；不批量改写。

## 8. C1-D8 — manifest hash 冻结（D-M0-8）

- 建议：`contract-freeze.json` 顶层 `manifest` 段（`hashNormalization` + 值）；release manifest 记录同一值；拒绝第二冻结位置。
- 失败：把 hash 移出清单/放到独立文件作为第二来源；无法机器校验。
- 回滚：扩展失败撤回，保留 RPC-only 冻结；不宣称 manifest hash 已冻结。

## 9. C2 — 输入/输出端口与执行器

- 建议：
  - 先冻结 `inputs[] {role,source,required,multiplicity,selectionDomain}` 与
    `outputs[] {portId,kind,cardinality}`；legacy 单输出合成 `main`；下游引用
    `{featureId,portId}`。
  - 一个输出端口一个生产者；保留工具体/merge scope 显式。
  - S-G2-02：split 双侧或 mirror new-body 生成两端口，下游真实消费；通过前不铺
    多输出特征，不冻结 history-ordered executor（DAG 只做依赖校验/失效；D-03 A）。
  - history-ordered executor/任意插入删除/rollback 作为后续决策（D11）；C2 只冻结信封与双端口。
- 失败：单输出继续伪装多输出；隐藏 cache 引用；下游只引 featureId。
- 回滚：只冻结信封；执行器后置；旧单输出零回归。

## 10. C3 — TopologyRef / SelectionRef

- 建议：
  - `TopologyRef{documentId, workspaceId/versionId, bodyKey, kind(face/edge/vertex),
    nodeId?, entityId?, validity?}`；不完整/歧义 → unsupported/fail-closed。
  - 顶点要么持久 ID，要么显式 unsupported；不得用显示索引。
  - `SelectionRef` 是域+解析结果；批量 pick 预算；不建第二选择权威。
  - Phase 2 occurrence/part 身份预留字段，但不在 Phase 1 实现。
- 失败：跨 body/插入删除静默错命中；裸 `{nodeId,entityId}` 新写入。
- 回滚：只冻结 body/scope 强制；歧义引用禁用；旧裸引用降级规则显式。

## 11. C4 — Typed Tabs / WorkspaceRef / VersionRef

- 建议：
  - `LubanTab{tabId,kind,name,order,...}`、`TabDirectory`、`listTabs` additive；
    `WorkspaceRef.kind/tabId`；legacy Part Studio 由现有 scope/UserLabel 合成。
  - Phase 1 tab kinds：partStudio/variableStudio；assembly/drawing/imported/derived
    预留 kind，不实现功能。
  - `versionRef` 只做一个真实消费者的 pin/解析（例如 Derived 桩/集成 harness），
    不回退 head；Phase 2 装配引用复用。
  - 旧 URL/旧 `listPartStudies` 双读；不迁移旧文档。
- 失败：Assembly/Drawing UI 先于 tab 身份；版本引用回退 head；legacy 文档不可读。
- 回滚：保留 `listPartStudios`；typed tab 增量；旧文档只读。

---

## 12. 依赖与排序

```text
C1 manifest/paramsVersion ──> C2 ports ──> C3 topology/selection ──> history-ordered evaluator (D11)
        │                          │
        └──> C4 typed tabs/version refs ──> Phase 2 Assembly
C1/C2/C3/C4 都依赖 Phase 0.5 Exit Gate；G2 冻结依赖 G1 前置 + ARB。
```

- 先 C1（manifest/paramsVersion/identity）→ C2 信封 → C3 拓扑 → C4 tabs/version。
- C4 可与 C2/C3 并行做 Spike，但实现晚于 C1。
- history-ordered evaluator/多输出执行器（D11）是 C2 之后的独立决策；DAG 只做依赖校验/
  失效，不作执行顺序权威（D-03 A，2026-12-06）；不在本包冻结。

---

## 13. 评审问题（需 owner/ARB 回答）

1. C1-D1 manifest 是否放 shared？是否接受生成器成本/包体？
2. C1-D3 用 `contractVersion` 还是同步 SemVer？谁来维护 bump？
3. C1-D5 是否确认拒绝 S6 缩减（sketch 纳入 C1）？
4. C2 是否接受“先信封/双端口、DAG 后置”？Phase 1 是否接受 split/mirror 在
   DAG 前只支持双端口？
5. C3 顶点是否 Phase 1 只做 unsupported，还是必须持久 ID？
6. C4 Phase 1 是否只做 partStudio/variableStudio；assembly kind 仅预留？
7. 谁担任 C1/C2/C3/C4 的 owner；ARB 评审时间？

---

## 14. 不宣称

- 本包是 Proposed 决策草案，不是 ARB 签字/冻结/实现/Gate 证据。
- D1 owner 批准不自动批准 C1–C4；未签字前不编码/不铺特征。
- Gate 仍 **G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。
