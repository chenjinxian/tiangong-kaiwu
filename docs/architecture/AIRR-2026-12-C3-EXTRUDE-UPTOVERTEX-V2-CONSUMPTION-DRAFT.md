# AIRR 增补（Draft）— C3 v2 SketchOutput 在 Extrude `endBound=upToVertex` 目标顶点上的默认 off 消费

> 状态：**Draft / 未批准**。本文件是 C3 extrude/revolve/hole/loft/sweep 已落地模式在
> extrude `upToVertex` 目标顶点上的增补复用论证，不是实现授权、不是 AIRR 批准、
> 不是 ADR、不是 CCB 签收、不是产品启用、不是 1:1、不是 release。Owner/ARB 未签。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。** Legal 项保持 blocked。

- 标题：C3 v2 SketchOutput → Extrude `upToVertex` 的稳定目标顶点（point 实体 / 实体拥有顶点）
- 日期：2026-12-10
- Owner：chenjinxian（未审批）
- 关联需求：P1-A / S4 下游消费；C3 extrude/revolve/hole/loft/sweep 同型切片
- 关联 AIRR：`AIRR-P1A-S4-OUTPUT-2026-12-08.md`（下游消费门总方向）、
  `AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08.md`（Extrude 产品能力范围：
  Blind/ThroughAll/UpToNext/UpToSurface/UpToVertex）
- 关联 ADR：`ADR-MAP-16-rpc-v2-additive-fields-DRAFT.md`（additive 字段模式）、
  `ADR-0005`（extrude 终止条件 Phase 7 = upToVertex）、`ADR-MAP-21/22`
  （v2 草图持久化 / SketchOutputRecord 1.0.5）
- 预计影响仓：`luban-cad/packages/shared`（additive DTO + 严格 parser）、私有
  `modeling-server`（默认 off 消费 + test-only 隔离真栈）。`web`/`viewer`/
  `editor`/`itwinjs-core`/`imodel-native` 不改。
- 是否需要 ADR：否（复用 ADR-MAP-16 的 additive 字段模式与 ADR-0005 的
  upToVertex 几何语义；不新增 RPC 方法、不改 schema、不引入新持久化形状）。

---

## 1. 目标与验收

- 目标：`ExtrudeParams.endBound="upToVertex"` 在 `SKETCH_V2_FEATURE_CONSUME=on`
  时可指向 **paramsVersion=2** 草图的持久目标顶点（point 实体 solved 位置，或
  `entityId` 拥有的稳定 `vertexId` solved 位置），经该草图严格 `resolvedFrame`
  变换到世界系后沿拉伸方向投影为深度；默认 `off`；legacy `endVertexRef`
  路径逐字不变；失败零写。
- 可观察验收：
  - 10×10 板 + z=5 目标点 → 体积 oracle 500 mm³（真栈 ACIS 质量属性）；
  - 目标顶点 solved 位置变化后深度/体积更新（updateParams + cold reopen 精确）；
  - stale/unknown/gate off/legacy-v2 代际混用 → 稳定错误、零特征行/零体积；
  - legacy `endVertexRef`（同/跨草图）回归不变。
- 非目标：Web UI/对话框（拾取目标顶点）、feature-tree v2 投影、能力账本提升、
  产品启用、CCB、发布；不改变 upToVertex 的既有组合守卫
  （与 symmetric/draft/secondDirection/THIN/endFaceRef/endOffset 互斥）。

## 2. 关联项目能力清单 / 复用矩阵

| 项目/仓 | 相关能力 | 现有实现 | 结论 |
|---|---|---|---|
| `packages/shared` | `HolePositionRefV2`（point/vertex 稳定位置引用形状）、`parseHolePositionRefsV2`、`parseRevolveAxisRefV2` | v1.90 C3 已落地 | **复用形状**；新增单一 `ExtrudeVertexRefV2` parser（恰一目标），不新增第二套“顶点引用 DTO 语义” |
| 私有 modeling-server | `SketchV2FeatureConsumption`（严格 design head + 1.0.5 output pins + 单一 materializer + Gram-Schmidt plane；hole 稳定位置解析） | C3 extrude/revolve/hole | **复用同一模块**；新增 upToVertex 目标解析（同一 point/owned-vertex 身份规则），不复制 output 读取 |
| 私有 modeling-server | `FeatureEngine.upToVertexDistance`（legacy 目标顶点世界投影 → 深度；非正诚实失败） | v1.60 ADR-0005 Phase 7 | **扩展**：v2 分支走严格输出；legacy 分支逐字保留（仅 v2 目标行稳定拒收） |
| 私有 modeling-server | `FeatureService` op 边界/insert/updateParams/preview + `certifiablePreflightSketchIds` + `SketchSolvePreflight.certifiableRebuildSketchIds` | C3 regionRefs/axisRefV2/positionRefsV2/loft/sweep | **扩展**：目标草图按 output-only 角色纳入 v2 output 消费过滤；不进入 legacy 求解认证 |
| 私有 modeling-server | `RpcV2Fields` shape-only v2 ref 识别 | C3 regionRefs/positionRefsV2/loft/sweep | **扩展**：新根键纳入 shape-only 分类，不翻转 v2 identity write 门控 |
| itwinjs-core / editor / imodel-native | — | — | 不适用（复用既有 extrude 内核 op；无新内核通道） |
| web/viewer | — | — | 本切片不改；前端仍不发送新字段 |

## 3. 契约设计（additive，未发布 1.90.0 列车；CCB 未签）

- `ExtrudeParams.endVertexRefV2?: ExtrudeVertexRefV2`（单一目标，非数组）。
  `ExtrudeVertexRefV2` 与 `HolePositionRefV2` 同族：显式
  `kind:"point"|"vertex"`、canonical `sketchId`/`entityId`、`kind:"vertex"`
  必填 canonical `vertexId`、可选 `role` 结构匹配（`vertexId` 权威）；
  `kind:"point"` 禁止携带 `vertexId`/`role`；own-data 键 + unknown-key 拒收。
- 与 legacy `endVertexRef`（数字 entityId + start/end/center）**互斥**（键在场即
  互斥）。仅 `endBound="upToVertex"` 合法（wire-shape 校验）。仅
  `paramsVersion=2` 目标草图合法（后端/数据检查）；legacy 目标行携带 v2 ref、
  v2 目标行被 legacy ref 引用均稳定拒收（无跨代际回退）。
- 严格 parser/validator 在 `v2-fields.ts`：
  `parseExtrudeEndVertexRefV2` / `validateExtrudeEndVertexRefFieldsV2`；
  新增错误码 `rpc-v2/extrude-end-vertex-pin-incomplete`、
  `rpc-v2/extrude-end-vertex-legacy-overlap`。
- 版本：`interfaceVersion` 保持 **1.90.0**（同一未发布列车内 additive，不二次
  bump）；不新增 RPC 方法。

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | additive DTO + parser | 无 | 无 | shared 全量 + build | 与后端同批（未来） |
| modeling-server（私有） | 消费 additive 字段 | 无 schema 迁移（不写新数据形状） | 复用现有 extrude 内核 op | unit/service + 隔离真栈 | 未来配对发布 |
| web/viewer | 不改 | 无 | 无 | 不适用 | 不发布 |

- 版本兼容：1.90.0 内 additive；旧客户端不发送新字段 → legacy 行为。
- 发布顺序（未来）：shared → backend → web；本切片不发布。

## 5. 数据/事务/安全

- 事实源：Feature `params`（含新字段）；草图事实源仍是 v2 design aspect +
  1.0.5 output；不新增第二数据源，不写 native geometry stream。
- 事务：所有解析/校验在 EditTxn 之前或 txn 内失败即 abandon；零写。
- Undo：沿用单 op 事务；无新 undo 语义。
- 权限/租约：不改。
- 默认 off：`SKETCH_V2_FEATURE_CONSUME=off` 时 `endVertexRefV2` 输入稳定
  `sketch/output-unavailable`，无 legacy `Sketch.params` 回退。

## 6. 性能与渲染

- 每次求值一次目标草图严格 design + output 读取（只读；与 profile 消费同
  读取器）。无新渲染路径；预览仍走既有 scratch 求值。

## 7. 测试证据

- shared：parser 正/负例（point/vertex、互斥、unknown-key、canonical ID、
  vertexId 规则、role、endBound 约束、package-root 导出）+ 全量 + build。
- 私有 unit/service（StandaloneDb + 真实 ACIS 内核，solver 为确定性测试替身）：
  point/owned-vertex 解析、stale/unknown/role/ownership 失败零写、gate off、
  legacy 行/字段拒收、FeatureService 体积 oracle、updateParams、cold rebuild。
- 隔离真栈（test-only；297xx/298xx，非 live 端口）：phase A off 零写；
  phase B on 的体积 oracle、目标顶点移动后更新、负例零写、cold reopen。
- 失败注入：stale revision/designHash、unknown entity/vertex、非有限坐标、
  gate off、legacy 行带 v2 ref、v2 行被 legacy ref 引用。

## 8. 回滚与发布

- 回滚：删除新增字段/分支即回到 legacy（字段纯 additive）；v2 消费始终默认
  off；无数据迁移可回滚。
- 产物：不发布、不 commit/push；无 schema fixture 变更。

## 9. 评审结论

- 复用矩阵完成：是（复用 C3 单 materializer + hole 稳定位置规则 +
  ADR-0005 upToVertex 投影语义）。
- 跨仓影响明确：是。
- P0 例外已登记：否（无新例外；默认 off 属既有 C3 门控）。
- ADR：不需要（复用 ADR-MAP-16 模式与 ADR-0005 语义）。
- Owner 签字：**未签**。
- 结论：**Draft（未批准）**；实现仅在工作树 + 隔离真栈证据，不启用。
