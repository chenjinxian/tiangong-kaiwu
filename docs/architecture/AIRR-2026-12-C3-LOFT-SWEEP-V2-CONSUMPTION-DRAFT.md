# AIRR 增补（Draft）— C3 v2 SketchOutput 在 Loft / Sweep 的默认 off 消费

> 状态：**Draft / 未批准**。本文件是 C3 extrude/revolve/hole 已落地模式在
> loft/sweep 的增补复用论证，不是实现授权、不是 AIRR 批准、不是 ADR、不是
> CCB 签收、不是产品启用、不是 1:1、不是 release。Owner/ARB 未签。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。** Legal 项保持 blocked。

- 标题：C3 v2 SketchOutput → Loft（有序截面）/ Sweep（单面域轮廓 + v2 路径线）消费
- 日期：2026-12-10
- Owner：chenjinxian（未审批）
- 关联需求：P1-A / S4 下游消费；C3 extrude/revolve/hole 同型切片
- 关联 AIRR：`AIRR-P1A-S4-OUTPUT-2026-12-08.md`（下游消费门总方向）、
  `AIRR-P1A-F2-BASIC-SOLIDS-2026-12-08.md`（Sweep/Loft 产品能力范围）
- 关联 ADR：`ADR-MAP-16-rpc-v2-additive-fields-DRAFT.md`（additive 字段模式）、
  `ADR-MAP-21/22`（v2 草图持久化 / SketchOutputRecord 1.0.5）
- 预计影响仓：`luban-cad/packages/shared`（additive DTO + 严格 parser）、私有
  `modeling-server`（默认 off 消费 + test-only 隔离真栈）。`web`/`viewer`/
  `editor`/`itwinjs-core`/`imodel-native` 不改。
- 是否需要 ADR：否（复用 ADR-MAP-16 的 additive 字段模式；不新增 RPC 方法、
  不改 schema、不引入新持久化形状）。若未来要求“跨草图有序截面 = 新的
  persistence 契约”再另立 ADR。

---

## 1. 目标与验收

- 目标：让 **loft** 与 **sweep** 在 `SKETCH_V2_FEATURE_CONSUME=on` 时能够消费
  `paramsVersion=2` 草图的持久 1.0.5 `SketchOutput`；默认 `off`，legacy 行/字段
  逐字不变，失败零写。
- 可观察验收：
  - two-section loft 体积 oracle（真栈 ACIS 质量属性）与解析器顺序/多 region 断言；
  - rectangle sweep 沿 v2 line 路径体积 oracle；
  - stale/unknown pin、gate off、legacy 行携带 v2 字段、v2 行缺少 v2 字段 →
    稳定错误、零特征行/零体积；cold reopen 精确复现。
- 非目标：Web UI/对话框、区域拾取 UI、feature-tree v2 投影、能力账本提升、
  产品启用、CCB、发布。

## 2. 关联项目能力清单 / 复用矩阵

| 项目/仓 | 相关能力 | 现有实现 | 结论 |
|---|---|---|---|
| `packages/shared` | `RegionRefV2`（唯一 Region 引用 DTO）、`parseFeatureRegionRefsV2`、`parseRevolveAxisRefV2`、`FEATURE_REGION_REFS_MAX_V2` | v1.90 C3 已落地 | **复用**；新增 loft 多草图有序 parser 与 sweep 单面域/path-ref parser，不新增第二 Region DTO |
| 私有 modeling-server | `SketchV2FeatureConsumption`（严格 design head + 1.0.5 output pins + 单 `extractSketchProfiles` 一致性 + 精确 kernel loops + Gram-Schmidt plane） | C3 extrude/revolve/hole | **复用同一模块**；loft/sweep 只加 selection/resolution 包装，不复制 profile 提取器 |
| 私有 modeling-server | `SketchRegions.assertLoftSectionsParallel` / `resolveSweepPathForProfile` / `assertSweepRegionSupported` / `SWEEP_PATH_*` 文案 | B2/B3 legacy | **复用同一守卫文案**；新增 v2-aware 入口，legacy 路径不重写 |
| 私有 modeling-server | `AsyncFeatureEval.evaluateLoftAsync` / `evaluateSweepAsync` | B2/B3 | **扩展**：v2 输入分支 + legacy 分支逐字保留 |
| 私有 modeling-server | `SketchSolvePreflight.certifiableRebuildSketchIds` / `FeatureService.certifiablePreflightSketchIds` | C3 extrude/revolve/hole | **扩展**：把 loft/sweep 的 v2 引用纳入 output 消费过滤；sweep path 用非 profile 的 output-only 预检 |
| 私有 modeling-server | `RpcV2Fields.V2_REF_FIELD_KEYS` shape-only 识别 | C3 regionRefs/positionRefsV2 | **扩展**：新根键纳入 shape-only 分类，不翻转 v2 identity write 门控 |
| itwinjs-core / editor / imodel-native | — | — | 不适用（不新增内核通道；Loft/Sweep op 已存在） |
| web/viewer | — | — | 本切片不改；前端仍不发送新字段 |

## 3. 契约设计（additive，未发布 1.90.0 列车；CCB 未签）

- `LoftParams.sketchIds` 变为可选；新增
  `sectionRefs?: readonly RegionRefV2[]`。二者**恰一**。`sectionRefs` 规则：
  ≥2、≤256、无稀疏数组、每项严格 `RegionRefV2` 且全 pin
  （`paramsVersion:2` + `scope` + `signature` + `sketchRevision` + `designHash`）、
  `(sketchId, regionId)` 唯一、全部 ref 同一 fully-pinned scope（同一 Part Studio）、
  允许同一草图多个 region 作为不同截面（顺序=数组序）。缺省走 legacy
  `sketchIds`+最大面域，逐字不变。
- `SweepParams` 新增 `profileRegionRefs?: readonly RegionRefV2[]`（**恰 1 项**，
  仅 v2 轮廓草图；无 legacy 面域选择键可冲突）与
  `pathRefV2?: { sketchId: SketchId; entityId: SketchEntityId }`（仅 v2 路径草图；
  与 `pathSketchId` 一致由后端/数据检查）。两者可同时在场（双 v2）也可只在
  一侧（混合代际）；legacy 字段语义不变。
- 严格 parser/validator 在 `v2-fields.ts`：
  `parseLoftSectionRefsV2` / `validateLoftSectionFieldsV2` /
  `parseSweepPathRefV2` / `validateSweepPathRefFieldsV2` /
  `validateSweepProfileRegionRefsV2`。unknown-key/ID、恰一/互斥、pin、上限、
  无稀疏数组全部 fail-closed。
- 版本：`interfaceVersion` 保持 **1.90.0**（同一未发布列车内 additive，不二次
  bump）；不新增 RPC 方法。

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | additive DTO + parser | 无 | 无 | shared 全量 + build | 与后端同批（未来） |
| modeling-server（私有） | 消费 additive 字段 | 无 schema 迁移（不写新数据形状） | 复用现有 Loft/Sweep 内核 op | unit/service + 隔离真栈 | 未来配对发布 |
| web/viewer | 不改 | 无 | 无 | 不适用 | 不发布 |

- 版本兼容：1.90.0 内 additive；旧客户端不发送新字段 → legacy 行为。
- 发布顺序（未来）：shared → backend → web；本切片不发布。

## 5. 数据/事务/安全

- 事实源：Feature `params`（含新字段）；草图事实源仍是 v2 design aspect +
  1.0.5 output；不新增第二数据源。
- 事务：所有解析/校验在 EditTxn 之前或 txn 内失败即 abandon；零写。
- Undo：沿用单 op 事务；无新 undo 语义。
- 权限/租约：不改。
- 默认 off：`SKETCH_V2_FEATURE_CONSUME=off` 时任何 v2 输入稳定
  `sketch/output-unavailable`，无 legacy 回退。

## 6. 性能与渲染

- 每个 v2 截面/轮廓一次严格 design + output 读取（只读）；loft N 截面为
  N 次读取，受 ≤256 上限约束。
- 无新渲染路径；预览仍走既有 scratch 求值。

## 7. 测试证据

- shared：parser 正/负例（恰一、上限、pin、重复、scope 混合、unknown key、
  package-root 导出）+ 全量 + build。
- 私有 unit/service（StandaloneDb + 真实 ACIS 内核，solver 为确定性测试替身）：
  two-section loft 体积、same-sketch 多 region 选择/顺序、rectangle sweep
  体积、stale/unknown pin 零写、legacy 行/字段拒收、gate off、cold rebuild。
- 隔离真栈（test-only；295xx/296xx，非 live 端口）：phase A off 零写；
  phase B on 的 loft/sweep 体积 oracle、多 region、cold reopen。
- 失败注入：stale revision/designHash/signature、unknown region、gate off、
  legacy 行带新字段、v2 行缺新字段。

## 8. 回滚与发布

- 回滚：删除新增字段/分支即回到 legacy（字段纯 additive）；v2 消费始终默认
  off；无数据迁移可回滚。
- 产物：不发布、不 commit/push；无 schema fixture 变更。

## 9. 评审结论

- 复用矩阵完成：是（复用 C3 单 materializer + B2/B3 守卫）。
- 跨仓影响明确：是。
- P0 例外已登记：否（无新例外；默认 off 属既有 C3 门控）。
- ADR：不需要（复用 ADR-MAP-16 模式）；若评审认为多草图有序截面需独立 ADR，
  则本切片停在 Draft 并等待。
- Owner 签字：**未签**。
- 结论：**Draft（未批准）**；实现仅在工作树 + 隔离真栈证据，不启用。
