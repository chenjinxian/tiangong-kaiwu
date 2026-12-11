# Phase 0.5 — 1C-M/1C-B 剩余决策包（2026-12）

> 状态：**Draft；仅决策文档**。范围计数修正与 Phase A/B 方向（A1–A10 + B1–B4）已
> Owner-approved 2026-11-30（`PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md` 已加
> 勘误）；其余 evidence/ARB/appointment gate 仍开放。本包对 22 项决策给出建议、
> 分类与顺序，**不等于 ADR/schema 冻结**。
> 不实现、不改 shared/RPC/schema/UI、不启动栈/e2e/ctest、不勾 Gate。
> **状态更新（2026-12-08）：Phase 0.5/1C 决策输入保留；执行顺序由 Phase 1 总计划
> （[`PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md`](./PHASE-1-EXECUTION-MASTER-PLAN-2026-12-08.md)）
> 取代（1C 对应 P1-B）；本文不是当前开工门。**
>
> 关联：`PHASE-0.5-1C-M-SHEET-METAL-FRAMES-FLEX-2026-12.md`、
> `PHASE-0.5-1C-B-MBD-PMI-MATERIALS-TABLES-2026-12.md`、
> `PHASE-0.5-ARCHITECTURE-HARDENING-2026-12.md`。

## 1. 决策规则

- 本包的“批准方向”**不等于** ADR/schema 冻结；架构类仍需 ARB，内核/许可类仍需
  探针与法务书面结论，身份类仍需 C3/D17/D17-3 决策。
- 任何决策不得突破 P0-09 许可边界（仅 ACIS Modeler + Polyhedra；InterOp/healing/
  STEP/tolerant stitch 不接线；`ThickenSheet` blocked）。
- 没有证据的事项只能批准“探针/停止条件”，不能批准“已可用”。

分类：

| 类型 | 含义 | 本轮可决 |
|---|---|---|
| **Owner direction** | 范围/优先级/边界/首个切片；可先批准方向 | 是 |
| **Evidence-gated** | 需要私有内核探针、ctest 或法务书面结论 | 否（只批准探针计划/停止条件） |
| **ARB/architecture-gated** | 需要 C1–C4、D11、D20 或 ADR 签字 | 否（可批准方向） |
| **Appointment-gated** | 需要 owner 任命 lead/团队/法务签字人 | 仅 owner 可决 |

## 2. 22 项决策总表（建议）

| ID | 决策 | 类型 | 建议 | 当前状态 | 阻塞/下一步 |
|---|---|---|---|---|---|
| **1CM-D2** | 逐 op 内核/许可：Convert、Thicken、折弯/展开、精确缝合、DWG | Evidence | 先做私有探针与法务逐 op 审计；`ThickenSheet` 保持 blocked；无证据不实现钣金 | Evidence-gated | 全部钣金；需要内核 owner/法务 |
| **1CM-D3** | 钣金数据模型：model state/body kind/多体成员 | Owner direction → ARB | 采用可激活 `SheetMetalModel` 状态 + body 成员关系；不复用 `BodySolid`；schema 由 ARB 冻结 | **Approved direction 2026-11-30** | 钣金数据模型 |
| **1CM-D4** | 折弯/rip/joint 表契约；稳定 joint ID；表↔特征同步 | ARB/architecture | 表是模型投影；稳定 joint ID；表编辑生成 Modify-joint；Corner Break 冻结 Type/Style | **Approved direction 2026-11-30** | 钣金编辑/表 |
| **1CM-D5** | 展开图：派生物 vs 特征；快照/导出 | Owner direction → ARB | 展开图是派生物，带显式快照/导出；不是第二事实源；flat sketch/extrude 有所有权 | **Approved direction 2026-11-30** | 表/展开/导出 |
| **1CM-D6** | Frame profile 引用/库；公司/个人作用域；版本 pin | Owner direction → ARB/legal | 首切片同文档 profile；跨文档/库后置且必须 version pin；自建/授权库，不复制 Onshape 内容 | **Approved direction 2026-11-30** | Frame 完整性 |
| **1CM-D7** | Cut List/复合件/BOM 边界 | Owner direction | Phase 1 仅 Part Studio Cut List 表；Assembly BOM/PDM/Release 留 Phase 2 | **Approved direction 2026-11-30** | Cut List/Frame |
| **1CM-D8** | FeatureType/manifest/ports/topology；C1–C4/D11 | ARB/architecture | 不新增 1C-M FeatureType/端口，直到 C1 manifest/C2 端口/C3 拓扑/D11 决策；按 manifest-first | Blocked by C1–C4 | 规格/实现 |
| **1CM-D9** | 验收/oracle：厚度、折弯角、展开长度、Cut List、profile | Technical/WS4 | 采用“折叠体严格四维 + 展开/表独立 oracle”；具体容差由 WS4/ARB 签 | **Approved direction 2026-11-30** | Wave 1 |
| **1CM-D10** | undo/预览/持久化（激活/Finish/表/展开图） | ARB/D20 | 所有写操作同一用户可见操作组；预览零副作用；冷重开/undo/redo/push 必须覆盖 | Blocked by D20 | 验收 |
| **1CM-D11** | 1C-M lead/团队/RACI/法务签字人 | Appointment | 任命 1C-M lead 与法务签字人；当前 TBD | Open | 全部 |
| **1CM-D12** | 公开宣称/排除：不宣称 parity/PDM/BOM；保持 gated/blocked | Owner direction | 保守措辞；无七维证据不称“已实现”；Cut List ≠ BOM | **Approved direction 2026-11-30** | 宣称 |
| **1CB-D2** | 首切片与顺序：材料/外观先行 vs 等 1C-S | Owner direction | 材料 + 零件级外观先行；不依赖 C3/D17/configurations | **Approved direction 2026-11-30** | Wave B1 |
| **1CB-D3** | PMI/公差数据模型与事实源 | Owner direction → ARB | 混合：尺寸公差入 `params`（属性），Datum/GT/Weld 用独立 annotation 元素；ARB 冻结 schema | **Approved direction 2026-11-30** | MBD/公差 |
| **1CB-D4** | 稳定面/尺寸引用；C3 face/D17 stableId；vertex 不支持 | ARB/identity | MBD 只用 face；尺寸用 D17 stableId；缺失/歧义 fail-closed；不改 C3 | Blocked by C3/D17 | MBD/检验 |
| **1CB-D5** | 材料库资产 + 质量契约：快照 vs 引用；单位 | Architecture | 保存材料快照（名称/密度/力学属性/来源版本）；质量 = 精确体积 × 密度；body 级先行 | **Approved direction 2026-11-30** | 材料 |
| **1CB-D6** | 外观模型/持久化与 Render Studio 边界 | Owner direction → architecture | 首切片仅 part 级颜色/透明度；face/feature/sketch/curve 后置；tessellation 另 gate；Render Studio 排除 | **Approved direction 2026-11-30** | 外观 |
| **1CB-D7** | 表格投影契约：Variable/Hole/Inspection；无第二事实源 | Architecture | Variable 表写 `updateVariables`；Hole/Inspection 只读投影；Custom 排除；Routing 归 1C-S | **Approved direction 2026-11-30** | 表格 |
| **1CB-D8** | Configurations 交互与 fail-closed | Owner direction | configurations 存在前，逐配置公差/颜色/材料输入拒绝或省略；不静默默认 | **Approved direction 2026-11-30** | 配置分支 |
| **1CB-D9** | 验收/oracle：公差语义、质量、外观、表格、稳定引用 | Technical/WS4 | 机器可读公差期望；质量用精确体积；外观状态持久化；表格精确投影；无最近匹配 | **Approved direction 2026-11-30** | 波次退出 |
| **1CB-D10** | 内核/许可：测量/面分类/tessellation；STEP 排除 | Evidence/legal | 测量与 tessellation 逐项探针/法务；STEP/InterOp/healing 保持 excluded；不宣称 MBD full | Evidence-gated | 检验/MBD |
| **1CB-D11** | 序列化/迁移/回滚；BIS/资产/typed-tab | ARB/architecture | 新元数据默认 off/gated；加法式 schema；旧 fixture；可逆迁移；shared/backend/web 同批 | Blocked by C4/ARB | 实现 |
| **1CB-D12** | 1C-B lead/团队/法务签字人；公开宣称 | Appointment/Owner | 任命 lead/法务；公开措辞保守；1C-B ≠ Drawing/PDM/STEP | **Claim direction approved 2026-11-30; lead/legal open** | 全部 |

## 3. Phase A：Owner-approved directions（2026-11-30）

这些是现在就能决定、不需要私有内核事实的 owner 方向；批准后仍须 ARB/探针。

| # | 决策 | 建议批准内容 | 不批准/后置的后果 |
|---|---|---|---|
| A1 | **1CM-D3** | 钣金采用可激活 `SheetMetalModel` 状态 + body 成员；不复用 `BodySolid` | 无法表达多体/展开/表，后续返工 |
| A2 | **1CM-D4** | 表是投影；稳定 joint ID；表编辑生成 Modify-joint；Corner Break 冻结 | 表↔特征不同步，undo/重开不可靠 |
| A3 | **1CM-D5** | 展开图为派生物，带快照/导出；非第二事实源 | 展开图与 folded 双真相，验收不可定义 |
| A4 | **1CM-D6** | Frame 同文档 profile 先行；跨文档/库后置且 version pin；自建库 | 外部引用/内容许可提前阻塞首切片 |
| A5 | **1CM-D7** | Phase 1 仅 Part Studio Cut List；BOM/PDM Phase 2 | Cut List 与 PDM 混淆，范围膨胀 |
| A6 | **1CB-D2** | 材料 + part 级外观先行；不依赖 C3/D17/configurations | 首切片被 MBD 身份阻塞 |
| A7 | **1CB-D3** | 混合 PMI/公差模型：尺寸公差入 params，Datum/GT/Weld 独立 annotation | 单一 JSON 膨胀或第二事实源 |
| A8 | **1CB-D6** | 首切片仅 part 级颜色/透明度；face/feature/sketch/curve 与 tessellation 后置；Render Studio 排除 | 外观范围膨胀/渲染管线未定先做 UI |
| A9 | **1CB-D8** | configurations 存在前，逐配置分支 fail-closed/defer | 静默默认，跨配置数据不可信 |
| A10 | **1CM-D12 / 1CB-D12（宣称部分）** | 不宣称 parity/PDM/BOM/STEP/MBD full；保持 gated/blocked | 虚假宣称/验收口径失控 |

> **Sign-off record（2026-11-30）**
> - **Phase A**：Owner approved A1–A10 as recommended：1CM-D3/D4/D5/D6/D7/D12
>   宣称方向；1CB-D2/D3/D6/D8 与 1CB-D12 宣称方向。
> - **Phase B**：1CM-D1 首切片 = Frame core；1CB-D5 材料快照模型；1CB-D7 表格
>   投影契约；1CM-D9/1CB-D9 oracle 方向。
>
> 批准仅为方向，ARB/schema/探针仍必须。仍属 Evidence/ARB/Appointment gate：
> 1CM-D2/D8/D10/D11；1CB-D4/D10/D11 与 1CB-D12 lead/法务部分。

### 3.1 Phase B：Owner-approved directions（2026-11-30）

| # | 决策 | 批准内容 | 仍待 |
|---|---|---|---|
| B1 | **1CM-D1（首切片部分）** | 首个实现方向 = Frame core（同文档 profile、连续 path、Frame/Frame Trim/Gusset、Miter/Butt；merge 关闭直到 Composite Part） | Flex PCB 边界细节、后续波次、排除清单 |
| B2 | **1CB-D5** | 材料快照（名称/密度/力学属性/来源版本）；质量 = 精确体积 × 密度；body 级先行 | ARB 契约、单位、face 级体积归因 |
| B3 | **1CB-D7** | 表格仅投影：Variable 写 `updateVariables`；Hole/Inspection 只读；Custom 排除；Routing 归 1C-S | WS2/WS4 投影实现与列契约 |
| B4 | **1CM-D9 / 1CB-D9** | 折叠体用现有严格 volume/centroid/bbox；展开/Cut List/profile 与 sheet/curve 独立 oracle；质量用精确体积；公差用机器可读期望；无最近匹配 | 精确容差、fixtures、WS4/ARB 签字 |

## 4. Evidence gates（不能靠文档批准的事实）

| Gate | 需要的事实 | Owner | 停止条件 |
|---|---|---|---|
| 1CM-D2 | Modeler 是否覆盖 Convert/折弯/展开/DWG；`ThickenSheet` 不触达；逐 op ctest | 内核 owner + 法务 | 任一 unknown → blocked；不实现 |
| 1CM-D5 | 展开/平展算法与严格 oracle；DXF/DWG 导出许可 | 内核 owner + WS4 + 法务 | 无独立 oracle → 不声称 strict |
| 1CM-D6 | 型材库/Forms 库内容许可；跨文档版本语义 | 法务 + WS3 | 未授权 → 自建库/后置 |
| 1CB-D4 | C3 face 实现、D17 stableId、D17-3 冻结 | WS1/WS2 + ARB | 无稳定引用 → MBD/公差 blocked |
| 1CB-D10 | 测量/面分类/tessellation 的内核/渲染归属 | 内核 owner + 法务 | 未授权 → 检验只读/blocked；STEP excluded |
| 1CM-D3/D4/D5/D8；1CB-D3/D5/D7/D11 | ADR/契约/schema/迁移方案 | 总架构师 + ARB | 无 ADR → 不冻结 |

## 5. 决策顺序

1. **Phase A（已完成 2026-11-30）**：owner 批准 A1–A10；已记录到决策包与
   1C-M/1C-B 规划。仍不等于 ADR/schema 冻结。
2. **Probes**：1CM-D2/D5/D6、1CB-D10 的私有探针/法务审计；只公开脱敏结论。
3. **ARB**：1CM-D3/D4/D5/D8、1CB-D3/D5/D7/D11 的 ADR/契约；C1–C4/D11/D20
   依赖先决。
4. **Appointments**：1CM-D11、1CB-D12 的 lead/团队/法务签字人。
5. **Phase B（已完成 2026-11-30）**：1CM-D1 首切片 = Frame core；1CB-D5 材料
   快照；1CB-D7 表格投影；1CM-D9/1CB-D9 oracle 方向。
6. **Remaining**：1CM-D2/D8/D10/D11；1CB-D4/D10/D11 与 1CB-D12 lead/法务；
   精确容差/fixtures 由 WS4/ARB 签。

## 6. 不授权

- 不授权 1C-M/1C-B 实现、FeatureType/DTO/schema/UI、内核接线、发布或 Gate 勾选。
- 不授权把 “Modeler 候选” 写成已授权；不授权把 `ThickenSheet`/InterOp/healing/
  STEP 作为捷径。
- 不授权修改 C1–C4；不授权用 `gated` 隐藏内核/许可缺口。

## 7. 参考

- `docs/architecture/PART-STUDIO-PHASE1-SCOPE-D1-2026-11-30.md`（计数勘误已记录）
- `docs/architecture/PHASE-0.5-1C-M-SHEET-METAL-FRAMES-FLEX-2026-12.md`
- `docs/architecture/PHASE-0.5-1C-B-MBD-PMI-MATERIALS-TABLES-2026-12.md`
- `docs/architecture/PHASE-0.5-ARCHITECTURE-HARDENING-2026-12.md`
- `docs/parity/KERNEL-BOUNDARIES.md`
- `docs/architecture/G2-DECISION-PACKAGE-C1-C4-2026-12.md`
