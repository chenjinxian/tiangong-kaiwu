# AIRR — P1-A S4 草图输出 / Region 子域（SketchOutputRecord 1.0.5 / RegionId / profile / 下游消费）

- 标题：P1-A S4 草图输出与 Region（每 revision 输出、持久 RegionId、profile
  提取、下游消费门、缓存丢弃/冷开）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Approved (conditional) / Pending conditions；Owner 2026-12-08（条件 C1–C6）**；决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 关联需求：P1-A / S4；`PHASE-1A-ENABLERS-BACKLOG-2026-12-08.md`
- 关联矩阵行：`SK-G11` v2 design/persist/edit batch（输出/Region 部分）、S4
  父 AIRR D7；下游特征消费见 F-2/F-5/F-13（`docs/parity/phase1-parity-matrix.json`）
- 预计影响仓：`luban-cad/packages/shared`、`luban-cad/apps/web`、
  `luban-cad/packages/viewer`、私有 `luban-backend/modeling-server`（仓外）；
  `editor` / `itwinjs-core` / `imodel-native` 预期不改
- 是否需要 ADR：**是（SketchOutputRecord 1.0.5、RegionId 分配/签名、profile
  eligibility、下游 RegionRef 绑定、output cache schema）**。ADR-MAP-21/22
  （v2 持久化/输出）已冻结方向；本 AIRR 只评审 **S4 输出/Region 子域实现
  就绪性**；output schema 变更必须另有 ADR/schema 附录。

> 状态：**Approved (conditional)；条件 C1–C6 未满足前不是实现授权、不是证据、不是 Gate/Stage/release 变化。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。
> Owner 2026-12-08 已定：Phase 1 两环（A）；所有功能与 UI 交互对照 **Onshape 1:1**；
> FreeCAD 只作实现参考。本 AIRR 验收必须包含 Onshape live（区域/下游选择）
> 与几何/Region oracle；FreeCAD profile 提取仅实现参考，不作规范。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> 许可项保持 blocked，除非独立 Legal/ADR。

---

## 0. Batch 1 决策回填（2026-12-08）

> 依据 `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md` 回填 D-R1/D-R2/D-R3/D-R4/
> D-R11/D-R12/D-R13。**本 AIRR 已条件批准（Approved (conditional) / Pending
> conditions，Owner 2026-12-08，条件 C1–C6）；回填不是实现授权、不是证据，也不
> 改变 Gate。** 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。

| 决策 | 适用性 | 对范围/工作包/验收/失败码的回填 |
|---|---|---|
| D-R1 Conic 新 kind + Slot relation | **适用** | S4O-A4/S4O-03 的 profile eligibility 覆盖 conic（新 kind）与 slot relation 生成轮廓（非 primitive）；非法 rho/退化 conic、slot 宽度/链无效不得产生可消费 region；具体 eligibility 规则由 `ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08.md`（Draft）冻结。失败码沿用 `sketch/profile-*`/`sketch/invalid-value`。 |
| D-R2 Text in-scope + glyph/font provider | **适用** | text 仍“按 kind + 有效 glyph 轮廓”合格；provider 缺失/非法按 `sketch/text-glyph-missing`/`sketch/text-glyph-invalid` 不产生 region，不得静默按空轮廓通过。S4O-A4 更新。 |
| D-R3 relation-owned + 稳定实例 ID + skip | **适用** | relation 生成实体/实例的 RegionId 与下游 RegionRef 在重建/改 count/删实例（skip）后保持稳定；skip 实例不产生 region；禁止 area/index fallback；S4O-A2/A6/A7 更新。 |
| D-R4 auto-driven + 提示/回执 | **不适用** | 驱动/从动是尺寸设计状态，不改变 profile eligibility/Region 身份。 |
| D-R11 Intersection/Quadrant 新 kind | **部分适用** | Intersection 产生的交线作为派生曲线参与 profile（随几何更新，失效 fail-closed）；Quadrant 是约束，不改变 Region 规则。本 AIRR 只消费 external/实体资格，不新增约束语义。 |
| D-R12 G1 现在 / G2-G3 能力门 | **不适用** | 连续性级别不改变 profile/Region eligibility 或输出 schema。 |
| D-R13 legacy snapshot 保留+上限+压缩/GC | **不适用** | legacy snapshot 是迁移证据；output 是可丢弃 cache（第二事务/冷开重建已定），不由本 AIRR 保留。 |

**证据状态（2026-12-08）**：本 AIRR 相关 SK-G11（输出部分）为
`not-collected`；全局 145 行为 `reviewed=5` / `not-collected=140` /
`accepted=0`，`acceptanceStatus` 仍 `not-started`。Known gaps 仍开放：
K error/undo、C13 invalid/high rho、C20 expression/exact font。未 accepted
不得标 `F`；区域/下游 live 仍待采集。

---

## 1. 目标与验收

### 1.1 用户问题/业务目标

输出/Region 是草图→特征的下游接口；当前产品面：

- 私有 MS 已有 `SketchOutputRecord 1.0.5`、持久 RegionId、profile 提取；
  隔离真栈 PASS；v2 默认 off；
- shared `SketchOutput` 已有 scope/sketchId/revision/designHash/entities/
  vertices/curves/regions/wires/diagnostics/validity；`outputEligible` 对
  under/over/failed 默认 false；
- RegionId 为 ID-first，`selectSketchOutputRegion`/`matchSketchOutputRegionRef`
  禁止 area/index fallback；signature 仅一致性校验；
- profile eligibility 已有 construction/external/image/point/text 规则；
- 但全实体（conic/slot/text glyph）region/eligibility、下游消费门、输出
  版本/冷开/UI 未闭合；
- 能力账本 SK-G11 S；无 full。

**目标**：把输出/Region 推进为 P1-A 可验收能力：

1. **每 revision 输出**：scope/sketchId/revision/designHash/solveStatus/
   solvedHash/entities/vertices/curves/regions/wires/diagnostics/validity；
   under/over/failed 不产生可消费输出；
2. **RegionId**：稳定 ID、signature 一致性、孔洞/嵌套 even-odd、签名排序；
   禁止 area/index fallback；重复/歧义/cross-scope fail-closed；
3. **Profile**：construction/外部未解析/image/point 不合格；text 按 kind+glyph；
   open chain 只作 wire；self-intersect/branching/near-miss/ambiguous nesting
   fail-closed；conic/slot 的 eligibility 按 S4-entities ADR；
4. **下游消费门**：Extrude/Revolve 等只按 RegionId 选择；stale revision/
   designHash/cross-scope 拒绝；无隐式 rebuild/写事务；
5. **缓存/冷开**：output 是可丢弃 cache；冷开可重建；输出第二内部事务；
   失败不污染设计事实；
6. **UI**：region 选择/预览/下游 pick；1:1；
7. **证据**：Onshape live、真栈、几何/Region oracle、1k/5k 性能。

### 1.2 可观察验收

| # | 验收 | 证据等级 |
|---|---|---|
| S4O-A1 | 输出 per revision：字段/scope/pin/hash/solveStatus/validity；under/over/failed 不可消费；1:1 | E0/E1/E2/E4/E5 |
| S4O-A2 | RegionId：稳定/重复/歧义/signature 一致性/无 area-index fallback；1:1 | E0/E1/E2/E4/E5 |
| S4O-A3 | 孔洞/嵌套/even-odd/签名排序/开放 wire；1:1 | E0/E1/E2/E4 |
| S4O-A4 | Profile eligibility：construction/外部/image/point/text-glyph/conic-slot；1:1 | E0/E1/E2/E4 |
| S4O-A5 | 失败：open/near-miss/self-intersect/branching/ambiguous/degenerate 不产生 region；1:1 | E0/E1/E2/E4/E5 |
| S4O-A6 | 下游消费：RegionId 选择/stale revision/designHash/cross-scope 拒绝；1:1 | E0/E1/E2/E5 |
| S4O-A7 | 输出缓存/第二事务/冷开重建/丢弃/undo/redo/push；1:1 | E0/E1/E2/E5 |
| S4O-A8 | UI：region 选择/预览/下游 pick/失败文案；1:1 | E2/E3 |
| S4O-A9 | Onshape live：区域列表/下游选择/失败；E3 | E3 |
| S4O-A10 | 几何/Region oracle：区域数/面积/嵌套/孔洞/wire；容差按 STATUS-DEFINITIONS | E4 |
| S4O-A11 | 1k 实体/5k 约束 region 提取/下游 p50/p95；不阻塞事件循环 | E6（数值待批） |

**S4 输出边界**：本 AIRR 覆盖输出记录/Region/profile/下游消费；**v1→v2
design/persist/edit batch 迁移**归 S4-migration；**实体/约束/尺寸/编辑/诊断/
外部引用**归各自子 AIRR；**特征求值**归 F-2/F-5/F-13；**RegionRef 绑定**
消费 S1/S2。

### 1.3 Onshape 1:1 证据（Owner 2026-12-08）

本 AIRR 批准前，需采集 Onshape live：

| 项 | 需要采集的 live 行为 |
|---|---|
| Region/选择 | 草图区域列表/孔洞/嵌套/开放曲线/下游 Extrude-Revolve 全选面域/局部选择 |
| 下游消费 | 区域选择在特征中的显示/失效/更新；不完整/开口/自交失败 |
| 输出/冷开 | 草图编辑后区域更新/undo/redo/重开；多区域/空区域 |
| 证据 | OS-UI/OS-GEO/OS-BEH；原始证据留私有仓 |

> FreeCAD profile/face 提取仅实现参考；其 area/index 排序/失败语义不作规范；
> Onshape 的区域/下游选择以 live 为准。

### 1.4 非目标

- 不实现 v1→v2 设计迁移/双读（S4-migration）。
- 不实现实体/约束/尺寸/编辑/诊断/外部引用子域。
- 不把 output/Region 当设计事实；不按 area/index 选 region；不隐式 rebuild。
- 不批量改写旧参数；不做 schema downgrade；不宣称 P1-A/Gate/Stage 完成。

---

## 2. 关联项目能力清单

| 项目/仓 | 相关能力 | 现有 API/工具/实现 | 版本/路径 | 结论 |
|---|---|---|---|---|
| luban-cad/packages/shared | SketchOutput/Region/eligibility | `SketchOutput`/`matchSketchOutputRegionRef`/`consumeSketchOutput` | `packages/shared/src/modeling/sketch-ir.ts` | 复用 |
| 私有 modeling-server | 输出 producer/RegionId | `SketchOutputRecord 1.0.5`；隔离真栈 PASS | 仓外私有 | 扩展/版本化 |
| 私有 modeling-server | profile 提取 | chains/regions/eligibility | 仓外私有 | 扩展全实体 |
| luban-cad/apps/web | region 选择/预览 | partial | `apps/web/src/modules/part-studio/tools/sketch/` | 扩展 |
| luban-cad/packages/viewer | region 显示/高亮 | 装饰件 | `packages/viewer/` | 复用 |
| luban-cad/packages/editor | 工具生命周期 | `EditTools` | `packages/editor/` | 复用 |
| itwinjs-core | BIS/事务 | `BriefcaseTxns` | `itwinjs-core/` | 复用；不改源码 |
| imodel-native | 内核 | `SolidKernel.h` | 仓外私有 | 不适用（2D profile） |
| FreeCAD Sketcher | 参考 | profile/face 提取 | `D:\Github\FreeCAD` | **仅实现参考** |
| Onshape live | 1:1 规范 | 区域/下游选择 | 私有证据通道 | 唯一规范源 |

---

## 3. 复用决策矩阵与工作包

### 3.1 复用决策

| 需求能力 | 候选复用 | 覆盖度 | 决策 | 理由 | 许可证 |
|---|---|---|---|---|---|
| SketchOutput 契约 | shared 已有 | 高 | **复用** | scope/pin/hash/validity | MIT/自研 |
| RegionId/签名 | shared+MS 已有 | 高 | **复用/扩展** | ID-first/no fallback | MIT/自研 |
| Profile eligibility | shared 已有 | 高 | **复用/扩展** | construction/external/text | MIT/自研 |
| 输出 producer 1.0.5 | 私有 MS | 高 | **复用/版本化** | 已真栈 PASS | 自研 |
| 下游消费门 | partial | 中 | **扩展** | 仅 RegionId/stale/cross-scope | MIT/自研 |
| UI region 选择 | partial | 中 | **扩展** | 全选/局部/预览/失败 | MIT |
| 参考实现 | FreeCAD | 中 | **仅参考** | 无 1:1 语义 | LGPL/需 Legal |

### 3.2 输出/Region 矩阵（Onshape 1:1 采集/实现清单）

| 项 | 字段/规则 | 失败/边界 |
|---|---|---|
| Output | scope/sketchId/revision/designHash/solveStatus/solvedHash/entities/vertices/curves/regions/wires/diagnostics/validity | under/over/failed 不可消费 |
| Region | regionId/signature/loops/area（诊断） | 重复/歧义/无 ID/cross-scope |
| Profile | construction/外部解析/text-glyph/image-point；open wire | open/near-miss/self-intersect/branching/ambiguous |
| Downstream | RegionId 选择/stale/designHash | 无 fallback/隐式 rebuild |
| Cache | 可丢弃/冷开重建/第二事务 | 失败不污染设计 |

### 3.3 工作包

| WP | 内容 | 依赖 | 退出证据 |
|---|---|---|---|
| S4O-01 | 输出字段/pin/under-over-failed 门 | S1/S3/S2 | S4O-A1 |
| S4O-02 | RegionId/签名/孔洞/嵌套/无 fallback | S1/S2 | S4O-A2/A3 |
| S4O-03 | profile eligibility 全实体/text/conic/slot | S4-entities | S4O-A4 |
| S4O-04 | 失败分类/open-wire/自交/分支/歧义 | S3 | S4O-A5 |
| S4O-05 | 下游消费门/stale/cross-scope | S1/S2/F-2/F-5 | S4O-A6 |
| S4O-06 | 输出缓存/第二事务/冷开/undo | S2/S2-06 | S4O-A7 |
| S4O-07 | UI region 选择/预览/失败 | S7 | S4O-A8 |
| S4O-08 | Onshape live/oracle/性能 | S8 | S4O-A9/A10/A11 |

---

## 4. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| shared | Output/Region/eligibility/消费门；RPC bump（CCB） | 类型层无迁移 | 无 | tsc/vitest/contract-freeze | 先发 |
| web | region 选择/预览/下游 pick | 无 | 无 | 单测 + 真栈 + live | 同批 |
| viewer | region/曲线/高亮 | 无 | 无 | 回归 | 同批 |
| editor | 预期无改动 | 无 | 无 | 回归 | 同批 |
| itwinjs-core | 预期无源码改动 | 无 | 无 | 无 | 不涉及 |
| imodel-native | 预期无改动 | 无 | 无 | 无 | 不涉及 |
| modeling-server | 输出 producer/RegionId/profile/缓存 | output schema/ADR | 无 native | StandaloneDb + 真栈 + 私有全量 | 下个 backend 产物 |
| webhook-agent | 无改动 | 无 | 无 | 回归 | 不涉及 |
| hub/DanQing | 无改动 | 无 | 无 | 回归 | 不涉及 |

- **配对**：shared → backend → web；RPC bump/契约冻结/接口矩阵同 PR；未配对不得
  更新冻结清单。
- **兼容**：旧 v1 草图只读；output cache 可丢弃；schema 版本化；不批量改写。
- **发布**：本 AIRR 不发布；启用需 CCB/release owner + live/真栈/oracle/ADR。

---

## 5. 数据/事务/安全

- **数据事实源**：`SketchDefinitionV2` 是设计事实；`SketchOutput`/Region/
  wires/profile 是派生 cache；v1 `Sketch.params` 只读。
- **Region 身份**：RegionId 由 MS 分配并持久；signature 只一致性校验；禁止
  area/index 回退；cross-scope/cross-document 拒绝；重复/歧义 fail-closed。
- **输出**：per revision；designHash/revision pin；under/over/failed
  `outputEligible=false`；不产生可消费输出；stale 不消费。
- **事务**：设计事务后第二内部事务写 output；失败不影响设计事实；preview 不写
  output；undo/redo/push/冷开可重建；缓存丢弃安全。
- **身份/权限**：S1 PersistedRefScope/RegionId；写租约/ACL/审计；日志不含几何/
  私有路径。
- **P0 例外**：不申请新例外；X-05/X-11/X-15 按既有登记。

---

## 6. 性能与渲染

- 1k 实体/5k 约束 region/profile 提取/下游；p50/p95/内存/取消；数值待 Owner。
- region 选择/高亮/预览；无视觉基线前先采 Onshape live。
- region 查询 O(1)/O(log n)；不阻塞事件循环；大 profile 可取消。

---

## 7. 测试证据

- **单元/契约**：output 字段/validity/under-over-failed；RegionId/signature/
  孔洞/嵌套/无 fallback；eligibility；consume 门；旧 v1 dual-read。
- **StandaloneDb**：输出/Region/下游/冷开/undo；失败零消费；缓存丢弃；旧 fixture。
- **真栈 e2e**：每类 region/下游；W0-A 证据绑定；push/冷开；几何 oracle。
- **Onshape live 1:1**：区域列表/下游选择/失败；E3。
- **几何/Region oracle**：区域数/面积/嵌套/孔洞/wire；容差按 STATUS-DEFINITIONS。
- **失败注入**：open/near-miss/self-intersect/branching/ambiguous/重复/cross-
  scope/stale/求解失败；零写/零消费。
- **known-red/残余**：v2 默认 off；全实体/text-conic-slot eligibility/下游 UI/
  冷开未闭合；SK-G11 S。

---

## 8. 回滚与发布

- **回滚方式**：v2/output flags；v1 只读路径；output 可丢弃；不删设计数据。
- **数据迁移回滚**：backup/manifest；旧 v1 只读；output schema 版本化；无
  schema downgrade。
- **产物/provenance**：shared freeze/bundle、backend 产物 commit/digest。
- **兼容窗口**：旧客户端/旧文档只读；新写入要求新 backend；配对发布。
- **发布门**：本 AIRR 不发布；启用需 CCB/release owner + live/真栈/oracle/ADR。

---

## 9. 评审结论

- 复用矩阵完成：**是**（Draft）
- 跨仓影响明确：**是**
- Onshape 1:1 证据：**SK-G11（输出部分）not-collected；全局 reviewed=5 / not-collected=140 / accepted=0**（区域/下游 live 待采集；Known gaps：K error/undo、C13 invalid/high rho、C20 expression/exact font）
- P0 例外：**无新增**
- ADR：**需要**（Output 1.0.5/RegionId/eligibility/下游绑定/cache schema）
- Owner 签字：**Approved (conditional)**（Owner 2026-12-08，条件 C1–C6；见 `AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`）
- 结论：**Approved (conditional) / Pending conditions**（条件 C1–C6；不是实现授权；见决定记录）

### 9.1 开放问题

1. SketchOutputRecord 1.0.5 的准确 schema/版本演进/兼容窗口。
2. RegionId 分配/签名稳定/孔洞嵌套/开放 wire/空区域。
3. text-glyph/conic/slot 的 profile eligibility 与 S4-entities ADR 接口。
4. 下游 RegionRef 绑定/全选/局部/失效/更新；无隐式 rebuild。
5. 输出缓存/冷开/第二事务/undo/push；缓存丢弃安全。
6. UI region 选择/预览/失败文案；1k/5k 性能；W0-A 不可采集时 blocked-evidence。
7. RPC bump/配对发布；S4-migration 边界。

---

## 10. 不宣称

- 不宣称本 AIRR 已无条件批准/已实现/已产品启用；Owner 2026-12-08 仅为条件批准（C1–C6）。
- 不宣称输出/Region 全实体完成；v2 默认 off，conic/slot/text-glyph/下游 UI
  未闭合。
- 不宣称 FreeCAD profile 提取是 Onshape 规范。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
