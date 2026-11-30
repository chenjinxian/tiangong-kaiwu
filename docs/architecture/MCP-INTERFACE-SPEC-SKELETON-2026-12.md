# MCP 接口规格骨架（Phase 1，manifest-first）

> 状态：**Draft skeleton；owner confirmed direction 2026-11-30；不是完整规格、
> 不是实现授权、不勾 Gate。**
> 依据：D1 范围（owner 已批准）、`REFERENCE-ARCHITECTURE-V1-2026-12.md`、
> `G2-DECISION-PACKAGE-C1-C4-2026-12.md`、`AIRR-2026-12-SKETCH-REGION-IDENTITY.md`、
> `FEATURE-MANIFEST-V0.md`、`LubanFeatureRpcInterface`。
> 目的：定义“全部 MCP 接口规格”如何由 Feature Manifest 生成/校验，避免第三套
> 手写契约；本文件只给结构与字段，不列全部工具。
> Gate 不变：**G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。

---

## 0. 原则

1. **Manifest-first**：MCP tool schema/描述/参数/输出/错误由 Feature Manifest
   生成；手写文档只做补充，不能成为第二事实源。
2. **只走标准管道**：MCP 调用必须落到 FeatureOp / 标准直改工具生命周期；禁止
   MCP server 直连 DB/native/文件或自管事务。
3. **一步一操作组**：preview 与 commit 分离；破坏性操作 HITL；成功返回输出
   receipt/affected features；失败零变更或明确 status。
4. **身份稳定**：选择/引用用 topolog/selection/ref 契约；歧义 fail-closed；不得
   用显示索引/面积顺序。
5. **版本化**：`interfaceVersion`/`manifestHash`/`paramsVersion` 随工具 schema；
   不匹配 fail-closed；MCP 规格与 manifest 同批发布。
6. **排除项不生成工具**：D1 排除清单（FeatureScript/CAM/PCB/Assembly/PDM/
   实时协同/许可导入等）在规格中显式列出，不暴露 MCP tool。

---

## 1. Tool schema（建议字段）

```yaml
toolId: <stable-id>                 # 例如 feature.extrude / sketch.constraint.coincident
manifestRef:
  featureType: <LubanFeatureType>   # 或 sketch entity/constraint/tool
  manifestVersion: <int>
  manifestHash: <sha256>
  paramsVersion: <int>
  interfaceVersion: <semver>
displayName: <string>
description: <string>
capability:
  family: sketch|feature|data
  d1Wave: 1A|1B|1C
  status: full|partial|gated|excluded   # 来自能力账本；MCP 不自行升级
inputs:
  params: <JSON Schema from manifest>   # required/forbiddenWhen/visibleWhen/default/unit
  selections: [SelectionDomain]         # 需要用户/Agent 提供的实体/面/边/region
  refs: [TopologyRef|SketchEntityRef|RegionRef|VersionRef|ConfigRef]
  target:
    bodyId/partId/occurrenceId?          # Phase 1 主要 body；Phase 2 预留
    versionTarget?                      # 版本/只读目标
    configId?                           # 配置上下文
outputs:
  ports: [{portId, kind, cardinality}]
  bodyReceipts: [{bodyKey, changed}]    # 来自 FeatureOpResult 扩展
  featureReceipts: [{featureId}]
lifecycle:
  preview: {supported: bool, sideEffects: none}
  commit: {transactional: true}
  cancel: {restores: true}
  undo: {strategy: native|oplog|group, groupId?}
  hitl: {requiredWhen: destructive|bulk|irreversible}
idempotency:
  key: clientOpId + baseVersion
  retry: safe|requiresReconcile
errors:
  codes: [...]                          # structured, fail-closed
  retryable: [...]
permissions:
  scopes: [...]                         # document/tab/ACL/tenant
  audit: true
examples:
  - generated from manifest test vectors
```

> 这只是骨架；实际字段在 C1 Manifest/paramsVersion/ports 决策与 S-G2-01 通过后
> 由 manifest 生成器确定。

---

## 2. 调用流程

```text
Agent/MCP client
  -> list tools (generated catalog: toolId/version/hash/capability)
  -> inspect tool schema (manifest hash/paramsVersion/selection domains)
  -> preview(toolId, args, baseVersion)
       - server validates manifest/version/params/refs
       - returns preview receipt / impact report / errors
       - no committed side effects (cold cache must not write)
  -> HITL confirmation if destructive/bulk/irreversible
  -> commit(toolId, args, baseVersion, idempotencyKey, previewToken?)
       - FeatureOp/standard tool lifecycle
       - transaction + undo group + audit
       - returns output/body/feature receipts + affected statuses
  -> optional undo(groupId) / push/ack visibility
```

- `baseVersion`/`previewToken` 防止陈旧状态；不一致 → fail-closed/刷新。
- 成功不等于云端持久化；返回 local/committed/push ack 状态。
- Agent 不得直接调用 Hub DB/native/私有文件；权限/ACL/租约由服务端处理。

---

## 3. 选择与引用语义

| 输入 | 规格要求 |
|---|---|
| Sketch entity/constraint | `SketchRef{sketchId, stableId}`；禁止裸局部 int（legacy 只读适配） |
| Region/profile | `RegionRef{signature, regionId?}`；歧义/缺失 fail-closed |
| Body/face/edge/vertex | `TopologyRef` 带 document/workspace/version/body/kind/validity；顶点可 unsupported |
| Feature output | `{featureId, portId}`；禁止只引 featureId |
| Version/config | `VersionRef`/`ConfigRef`；Phase 1 同文档；Phase 2 跨文档 |
| Batch selection | `SelectionDomain` + 预算；超限失败，不静默截断 |

**失败语义**：歧义/陈旧/跨 body 未限定/未知 kind → `REF_UNRESOLVED`/`REF_AMBIGUOUS`/
`UNSUPPORTED`，不自动选最近/面积最大/第一个。

---

## 4. 工具粒度与命名（待决策）

- 选项 A：每个 FeatureType 一个 tool（extrude/revolve/...）；sketch 每个约束/
  实体工具一个 tool；适合 MCP 直调，但工具数量大（81 Feature Tools + 55 sketch）。
- 选项 B：按族聚合（sketch.edit、feature.solid、feature.pattern），参数区分工具；
  工具少但 schema 复杂、发现性差。
- 选项 C：manifest 生成“每个工具 + 族级 helper”；推荐：**每用户可见工具一个
  MCP tool**，族级 helper 仅组合/查询；由 manifest 的 capability/tool 元数据决定。
- 名称规范：`sketch.line`, `sketch.constraint.coincident`, `feature.extrude`,
  `feature.fillet`, `data.variable.set`；排除项不生成。
- 粒度/命名需 owner/架构师在 C1 Spec 中批准；本骨架不锁定。

---

## 5. 错误、幂等、撤销、审计

- 错误：结构化 `{code, message, featureIds?, refs?, retryable?, remediation?}`；
  不泄漏私有路径/几何细节；未知/版本不匹配 fail-closed。
- 幂等：`clientOpId + baseVersion`；重复提交返回同一 receipt 或明确 conflict；
  禁止重复创建特征。
- 撤销：工具返回 `undoGroupId`；MCP 只能通过标准 undo/事务；不得自行反向建模。
- 审计：真实 actor、toolId、manifestHash、version/config、target、result；
  破坏性操作 HITL 记录。
- 权限：每个工具声明 scope；服务端 PEP；MCP 不自行放行。

---

## 6. 生成/校验流水线（建议）

```text
Feature Manifest (single source)
  -> generator: MCP tool catalog + JSON schema + descriptions + examples
  -> CI: planned-vs-generated diff = 0; manifestHash/interfaceVersion/paramsVersion 对齐
  -> contract-freeze.json: manifest hash
  -> release manifest: same hash
  -> MCP server loads generated catalog; no hand-written tool definitions
```

- S-G2-01 通过后先生成 catalog，不实现全部 server。
- 每个工具的能力状态从能力账本读取；`partial/gated/blocked` 不得生成“完成”描述。
- 排除项输出 `excluded` 元数据，不生成 tool。

---

## 7. Phase 1 覆盖与排除

- 覆盖：D1 1A/1B/1C 纳入的全部工具 + 数据配置/变量/引用（按 Phase 1 最小集）；
  具体清单由 D1 与 manifest 生成。
- 排除：FeatureScript/Custom Features、CAM/PCB/Render/Simulation、Assembly（Phase 2）、
  Drawing/PDM/Release/BOM/PLM、实时协同/评论、许可 STEP/IGES/Parasolid/InterOp。
- 规格必须显式写排除项；不得让 Agent 误以为可调用。

---

## 8. 验收（未执行）

- [ ] manifest→MCP catalog 生成 diff=0；21/21 当前类型 + D1 纳入的 sketch 工具
      全覆盖（Phase 1 完成后）。
- [ ] 每个 tool 有 schema/selection/refs/errors/idempotency/undo/HITL/permissions。
- [ ] 至少一个真实 MCP 调用：preview→HITL→commit→receipt→undo；无直接 DB/native。
- [ ] 陈旧 baseVersion/歧义 ref/未知 paramsVersion → fail-closed。
- [ ] 排除项不生成 tool；能力状态不伪造。
- [ ] 公共文档不出现私有路径/密钥/原始 canary。

---

## 9. 待决问题

1. 工具粒度（每工具/族聚合/混合）与命名规范。
2. preview token/baseVersion 的具体形态；是否所有工具都支持 preview。
3. HITL 阈值（破坏性/批量/不可逆/跨文档）。
4. MCP 与 Hub ACL/租户/审计的边界；Agent 身份如何映射。
5. 失败重试/幂等/冲突的业务语义；与 push/ack 的关系。
6. 1C 工具（曲面/钣金/MBD）的 schema 与子系统边界。

---

## 10. 不宣称

- 本骨架不是完整 MCP 规格、不是实现/Gate/发布证据。
- 未完成 Manifest/identity/ports/version 决策前，不得把本骨架写成最终接口。
- Gate 仍 **G0 NO-GO、G1 0/15、G2 未冻结、G3 未开始**。
