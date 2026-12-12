# ADR-FT-04：Feature Layer、查询/选择与 Manifest 单一来源（冻结包）

> **状态：Conditionally Approved（2026-12-12；Owner/ARB/CCB signed by chenjinxian under X-39）/ Freeze Package。** 条件仍有效；实现授权、wire/schema 冻结与 release 均未发生。
>
> 本 ADR 冻结特征层语义、`QuerySpec`/q* 查询代数、Feature Manifest 单一来源，以及 manifest/wire DTO 的统一策略。**不是 ARB/CCB 签字、不是接口冻结、不是实现授权。**
>
> 关联：`ADR-G2-01`、`ADR-MAP-06`、`ADR-MAP-07`、`ADR-MAP-20`、`FEATURE-TREE-ARCHITECTURE-2026-12-12.md` §2/§3.13/§5、`MODULE-TECHNICAL-ROUTES-2026-12-12.md` §M01/§M06。

---

## 1. 背景

Onshape 规格有 122 个 UI 接口、55 个 op、15 个 sk，但缺 Feature layer 规范、q* 查询规范、错误/undo 规范；op 层多为 `void`，不能表达输出/失败/消费集合。当前 manifest 21 条、`paramVersion:0`、全部 `risk:"safe"`，wire DTO 与 manifest 参数方言不一致。若不先冻结 Feature layer/q*/manifest，后续每加一个特征都会产生第二套参数/输入/端口。

---

## 2. 决策

### D-FT04-01 Feature layer 是语义层

- Feature layer 负责：profile/region/face 输入、end condition、boolean/merge scope、solid/surface/thin 分支、draft/thin wall、失败分类、输出端口。
- op 层只负责几何原语；应用层不得自造几何。
- 每个 FeatureDefinition 声明：
  - `interfaceId`、`definitionVersion`、`paramsFormatVersion`；
  - `paramsSchema`（条件必填/互斥分支/单位）；
  - `inputSpecs`（选择类型、过滤、基数、有序、`optional`、`onMissingInput:"fail"|"omit"`，缺省 fail）；**这里是 `optional`/`onMissingInput` 的唯一权威声明**，行级 InputEdge 仅为解析快照；
  - `outputSpecs`（端口/kind/cardinality/role）；
  - `evaluatorKey`、`formSchema`、`aiSpec`、`migrations`。
- 结构键默认只读；修改结构键走重定义/删除+插入/显式命令。

### D-FT04-02 QuerySpec / q* 查询层

```text
SelectionSpec { filters, min, max, ordered, propagation }
QuerySpec = literal | createdBy | modifiedBy | splitBy | ownerBody
          | adjacent | tangent | convexity | pattern | propagate
          | upstreamFeature | variable | union | intersect | subtract
```

- `QuerySpec` 是持久设计意图；编译出的 `PersistentRef[]` 只是缓存。
- 解析四态：`resolved | stale | ambiguous | unsupported`；0/1/>1 显式处理。
- **禁止**“取第一个”、area/index/centroid/nearest/bbox 回退；缺 scope/版本 pin fail-closed。
- Query Variable 是历史行；下游按名称 + 历史位置绑定，不复制展开集合。
- 查询解析分两层：MS（文档/身份/版本）与 evaluator（op-local）；结果带 revision/config pin。
- q* 规范未补齐前，特征输入只允许已冻结的 `RegionRefV2`/`TopologyRef`/字面量 QuerySpec。

### D-FT04-03 Manifest 单一来源

- Feature Manifest 是 feature type/params/inputs/outputs/form/AI tool/evaluator key 的单一声明来源。
- 生成/校验：MCP tool schema、UI form、shared 类型/参数 schema、AI spec 从 manifest 生成或校验。
- wire DTO 通过 manifest 生成/适配；旧的 `FeatureParams`/legacy form 只作兼容，不得成为第二权威。
- 禁止 manifest、wire DTO、legacy form 三套参数/端口方言长期并存。

### D-FT04-04 版本词汇消歧

| 词汇 | 含义 | 不是 |
|---|---|---|
| `definitionVersion` | 特征定义版本 | document version/params format |
| `paramsFormatVersion` | 参数序列化/语义格式版本 | manifest paramVersion |
| `documentVersion` | 文档/schema/migration 版本 | feature definition version |
| `outputRevision` | 每逻辑输出 revision | history revision/content hash |
| `historyRevision` | ordered-history revision | journalSeq/outputRevision |

- 禁止一个 `paramsVersion` 同时表示四件事；旧字段通过明确 adapter/migration 处理。
- Manifest entry 必须声明 `paramVersion` 语义；`paramVersion:0` 不得成为 canonical definition pin。

### D-FT04-05 特征创建与失败

- 创建流程：选择工具 → manifest form → 输入 QuerySpec/RegionRef/TopologyRef → 严格校验 → plan → preview → commit → evaluator → 输出端口。
- preview/commit 共用 plan/digest；preview 零写。
- 失败分类：schema/reference/query/kernel/license/fault；last-healthy 只显示。
- 特征失败不得返回 `ok:true` + 旧几何；不得部分提交。

### D-FT04-06 覆盖范围

- 目标覆盖 **22 个 `LubanFeatureType` + 显式命名扩展**；当前 manifest 21 条，缺 `twistExtrude`。**22/22 是 manifest 实现门，不是本 ADR 冻结前置**；本 ADR 冻结框架 + 第一闭环 Extrude 的 schema/输入/输出/失败语义，其它特征逐特征 AIRR/manifest 补齐。
- 钣金/框架/专用子系统按独立 ADR/kernel；不塞进通用特征链。
- Onshape 122 UI 目录不等于全部已支持；registry 126 行/122 行差异先冻结映射。

### D-FT04-07 草图权威与可消费性

- **v2 `SketchDesign` 是新文档唯一草图权威**；legacy `Sketch.params` 只读兼容；禁止双写。
- 求解状态映射：`ok→solved`、`underconstrained→underConstrained`、`conflicting→overConstrained/failed`、`failed→failed`。
- `underConstrained` 目标允许生成/消费区域，但必须带 DOF/欠约束诊断和 UI 警告；可选 strict 模式要求完全约束。`failed/overConstrained` 不产生可消费输出。
- `SketchOutputRecord` 持久化 RegionId/outputRevision；设计 + 输出在目标上是同一逻辑命令/一个 undo 组；`SKETCH_V2_OUTPUT_UNDO_GROUP` 与产品 cutover 同批开启。
- `ADR-MAP-21/22` 是输入；v2 cutover、legacy migration、旧文档 fail-closed 与回滚需在 FT-04 冻结记录中明确。

### D-FT04-08 冻结范围

- 本 ADR 冻结 **Feature layer 框架、q* 语法/四态/基数/失败、manifest 单一来源、版本词汇、第一闭环 Extrude 语义**。
- 完整 22 特征的条件字段/end/boolean/输入输出由 M06 特征 AIRR/Manifest 逐项补齐；未补齐的特征不得以“manifest 已有”宣称支持。
- 第一闭环只要求 Extrude（Solid/Blind/New/单区域）；其它特征按 VS-4/后续切片。

---

## 3. 冻结检查表

- [ ] ARB/CCB 会签；Feature layer/q* 框架、Extrude 第一闭环语义登记冻结矩阵。
- [ ] `manifest` 是 params/inputs/outputs/form/AI 唯一来源；wire/legacy 适配策略冻结。
- [ ] 四个版本词汇分离；旧 `paramsVersion` 迁移/adapter 冻结。
- [ ] QuerySpec 语法/四态/基数/失败码/持久化/缓存规则冻结。
- [ ] **第一闭环 Extrude** FeatureDefinition 条件必填/end condition/boolean scope/输出/失败契约冻结；其余 21 特征按 per-feature AIRR/Manifest 门冻结，不作为 FT-04 会签前置。
- [ ] 草图 v2 权威/可消费性/design+output 一个 undo/迁移策略冻结。
- [ ] manifest hash/握手/生成器/CI 校验、22/22 覆盖门（实现门）冻结。

## 4. 备选方案

- **继续手写 wire DTO + manifest 双轨**：拒绝；会持续漂移。
- **op 层直接承载特征语义**：拒绝；op 是几何原语，缺 profile/end/boolean/ports。
- **q* 只做 UI 选择、不持久化**：拒绝；无法做稳定引用/依赖修复/版本。
- **先做全部特征再统一 manifest**：拒绝；会产生多套参数/端口。

## 5. 影响与风险

- 影响 shared manifest/params、backend FeatureDefinition/planner、web form、AI tool schema、parity registry。
- 最大风险：manifest/wire 统一需要版本 bump/双端发布；q* 规范缺失会让特征输入与依赖修复无法闭环。

## 6. 不宣称

本 ADR 不是批准/冻结/实现/证据/发布；不宣称 Feature layer/q*/manifest 已完整实现或覆盖 Onshape 全量能力；不改变 v1 默认/Gate/Release。


---

## 7. 2026-12-12 修订（FT-08 单轨收敛）

Owner 2026-12-12 指令将产品路线切为 **SketchDesign v2-only + RPC 1.92 下限**
（`ADR-FT-08` / `CCB-20261212-002` / X-40）。本 ADR 的以下含义被修订：

1. “v1 产品默认/双轨”不再成立：v2 是唯一产品写路线；v1 写入口 fail-closed。
2. “v2 是新文档唯一权威、legacy 只读”（D-FT04-07）继续有效；旧 v1 文档只读、
   不迁移/不回填（P-18 A；X-41）。
3. 无 v2 写路径的工具不得回退 v1：禁用/fail-closed，逐项 AIRR 补齐（S4）。
4. 本修订不改变本 ADR 的 manifest/q*/ports/版本词汇/冻结检查表要求；wire V1
   删除仍须 paired backend + breaking/major。
