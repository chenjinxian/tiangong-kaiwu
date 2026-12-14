# Onshape → LubanCAD 能力迁移技术方案可行性报告

> **内部工作区文档**：包含私有仓实现细节与内部证据指针，不得原文搬运到公开仓
> `tiangong-kaiwu/`（P0-07）。路径均相对工作区根目录。

- 报告日期：2026-11-26
- 评估对象：以数据仓为 oracle、`FeatureOp` 为单一管道、内核原语组合实现、四维对拍分级的 Onshape 能力迁移方案
- 不覆盖：装配、工程图、钣金、FeatureScript 解释器、导入体修复等明确范围外能力；AI 自动建模仅作为扩展章节
- 证据来源：`onshape-parity-data`、`tiangong-kaiwu`、`luban-backend` 的当前代码与 2026-11-26 数据快照
- 相关文档：
  - [ONSHAPE-PARITY-DATA-COLLECTION.md](./ONSHAPE-PARITY-DATA-COLLECTION.md) — 数据从哪来
  - [ONSHAPE-FEATURE-MIGRATION.md](./ONSHAPE-FEATURE-MIGRATION.md) — 特征怎么迁

## 0. 结论摘要

**结论：有条件可行（Conditional Go）。**

| 判断 | 说明 |
|---|---|
| 技术路线 | **可行**。单一 `FeatureOp` 管道 + 内核原语组合 + 独立对拍，是闭源竞品复刻的合理路径 |
| 全量 1:1 复刻 | **不可行/不经济**。1,685 个 Part Studio 全部做到 strict 不现实 |
| 高频能力覆盖 | **可行**，但需按使用频率和业务价值选型 |
| 当前最大瓶颈 | **证据链与严格验收**，不是管线设计 |
| 建议目标 | 先打穿 10 个 strict pilot，再按覆盖率扩展；不以"新增特征族数量"作为 KPI |
| 当前硬指标 | `strict` 0；`approx` 50；`blocked` 1,476；`excluded` 159；能力账本 `full` 0、`partial` 73、`gated` 51、`blocked` 2；38 个 live-spec 全部 approx |

**一句话**：架构和工具链是成立的，但"可宣称完成"的验收门还没有被端到端跑通过一次；先证明验收门可达，再谈规模。

## 1. 背景与目标

### 1.1 背景

- Onshape 闭源，没有可合法解码的私有协议；不能反编译、不能抓内部二进制协议当事实源。
- LubanCAD 以 iTwin.js/iModel/BIS 为底座，自研真形（TrueForm）几何内核、绳墨约束求解器；当前过渡期用 ACIS + libslvs。
- 产品目标是对齐 Onshape 的 Part Studio 参数化建模能力，并在此之上做 AI+CAD。
- 约束：P0-05 单一建模管道、P0-06 单一数据源、P0-07 契约单源/公私边界、P0-09 内核/求解器许可。

### 1.2 目标

1. 用 Onshape 的真实特征参数和几何结果作为 oracle，建立可审计的复刻基线。
2. 在 LubanCAD 中重实现特征语义，产出**可编辑特征树**，不是导入死几何。
3. 用确定性验证控制质量，区分"能建"、"近似"、"受证据/内核阻塞"。
4. 为后续 AI 自动建模提供稳定的工具层（`FeatureOp`）和回归语料。

### 1.3 非目标

- 不追求像素级 UI 复刻作为几何验收依据。
- 不复制 Onshape 内部实现细节或私有协议。
- 不把文件互操作（STEP/IGES 导入）当作 parity 的替代。

## 2. 技术方案概述

```
Onshape（黑盒 oracle）
  │ ① 只读采集：API corpus + UI 证据 + 可编辑副本/DXF
  ▼
onshape-parity-data（证据与语料仓）
  │ ② 语义映射：features/sketches → scenario / live-spec
  ▼
@luban-cad/shared（契约）
  │ ③ FeatureOp / FeatureParams / zod schema / 版本号
  ▼
luban-backend/modeling-server（执行）
  │ ④ FeatureService：门禁 → 校验 → EditTxn → 特征链
  │ ⑤ FeatureEngine / AsyncFeatureEval：拆成内核原语
  ▼
imodel-native（内核）
  │ ⑥ Sweep / Unite / Subtract / Intersect / Loft / Spin / Blend / Chamfer / Hollow
  ▼
验收与分级
  │ ⑦ 逐 feature/逐 body 对拍 → strict / approx / blocked
  ▼
能力账本 + 公共目录（仅 strict && publicEligible）
```

### 2.1 关键设计决策

| 决策 | 理由 |
|---|---|
| 数据仓只做 oracle/证据，不做运行时 | 避免把采集数据变成第二个事实源；运行时只收 `FeatureOp` |
| 单一 `FeatureOp` 写管道 | 事务、undo、权限、审计、AI 工具复用同一入口 |
| 特征拆成内核原语组合 | 不要求内核有同名特征；孔=圆柱+Subtract，锥口=Loft，旋转=spinFaces |
| 独立验证基准 | 防止"执行器照做"被误判成"做对了" |
| 状态分级 strict/approx/blocked | 不伪造完成度；近似不进入严格目录 |

## 3. 可行性分析

### 3.1 技术可行性：可行（高频特征）

已注册并在产品侧实现的特征类型（21 类）：

```
extrude / faceExtrude / revolve / loft / sweep
hole / cPlane
fillet / chamfer / shell / draft
pattern / featurePattern / mirror / featureMirror
booleanAdd / booleanSubtract / booleanBodies
transform / splitPart / moveFace
```

同步路径走 `FeatureEngine.evaluateSweepFeatureInto` + `runKernel`；
异步路径走 `AsyncFeatureEval`（blendEdges / chamferEdges / spinFaces / hollowFaces）。

**精确案例**（与 Onshape oracle 对比）：

| 案例 | 复刻体积 mm³ | oracle mm³ | 结果 |
|---|---:|---:|---|
| Bushing | 3259.685121438235 | 3259.6851214382345 | 一致 |
| ENG_BEARING | 2590.2431428847835/84 | 2590.2431428847817 | 一致 |
| O-Ring | 454.9270778627128 | 454.92707786271274 | 一致 |
| 80×50×6 板 + 2×Ø10（演示） | 23057.52220392307 | 解析值 | 一致 |
| 100×60×5 板 + 4×Ø8（演示） | 28994.690350851266 | 解析值 | 一致 |

**结论**：对结构简单、选择集明确、内核原语可组合的特征，技术可行性已由实测证明。

### 3.2 技术可行性：部分可行（复杂交互与内核边界）

| 现象 | 证据 | 影响 |
|---|---|---|
| 近似结果超差 | drive-sleeve −2.33%、universal-joint +4.9%、dog-bone +10.0% | 可用但不可宣称 parity |
| 内核限制 | fillet `BL_MITRE_TOO_CMPLX`；混合圆+线面域；P4 曲面无 oracle | 部分能力 blocked-kernel，不是投入人力即可解决 |
| 特征交互 | 多 body / 布尔作用域 / 顺序依赖依赖 live-probe 逐个打补丁 | 单特征通过不代表组合通过 |
| 自定义特征 | 螺纹、assignVariable、FeatureScript 等明确 excluded | 范围外，不伪造 |

### 3.3 数据可行性：中等

| 指标 | 数值 | 判断 |
|---|---:|---|
| 发现文档 | 526（扫描 10,050） | 范围明确 |
| 有本地 PS 目录 | 1,554 | 有结构数据 |
| 仅 API 有、本地无目录 | 131 | 显式占位，不静默跳过 |
| tri-state 总行数 | 1,685 | 覆盖率分母 |
| UI 证据覆盖 | 526/526 文档（491 代表 PS） | UI 证据充分 |
| 缺 features 文件 | 1,144 PS | 结构化数据最大缺口 |
| 缺逐 body oracle | 156 PS | 无法做几何对拍 |
| P4 曲面采样 | 未采集（登录态阻塞） | 曲面 parity 暂无基准 |

**判断**：采集链路可用，但**数据覆盖是当前主要瓶颈**，不是实现能力。优先补高价值示例的 features + 逐 body oracle，比全量铺开更有效。

### 3.4 工程可行性：中高

已具备：

- 单一写管道：`FeatureService.applyOpInternal` → zod 校验 → `EditTxn` → `saveChanges`
- 可编辑特征树：特征元素 + 链边 + 驱动边；改参/删除/抑制/重排
- 持久化：iModel/BIS + EDE 传播；冷重开与 undo/redo
- 测试层级：单元 → 契约 → StandaloneDb → corpus replay → 真栈 e2e
- 审计：特征树、endpoints、请求日志、能力账本

未证明：

- 大型特征树（数十特征、多 body）的稳定性和性能
- 跨特征交互的系统性测试矩阵
- 证据链自动化程度（目前大量依赖人工 spec 与 probe）

### 3.5 范围与商业可行性：有条件

- **全量 1:1**：1,685 PS 全部 strict 不现实，也不必要。
- **高频 80%**：以使用频率、业务价值、示例覆盖为依据选型，可行。
- **明确 unsupported 清单**：导入体、钣金、FeatureScript、自定义特征、螺纹等，必须显式排除，不能以近似冒充。
- **护城河**：纯复刻不是护城河；真形内核 + AI 规划 + 数据资产才是。

### 3.6 合规与许可可行性：可行（有硬约束）

| 约束 | 要求 |
|---|---|
| ACIS | 只用 Modeler + Polyhedra；STEP/IGES/healing 未授权不得接线 |
| libslvs | GPL-3.0-only，仅纯云 SaaS；on-prem/客户端交付前必须替换或完成合规审查 |
| Onshape 数据 | 只读采集、不存凭证、不解码私有协议；公开副本仅自建 |
| 公私边界 | 原始语料/截图/DXF 留私有仓；公开仓只放 runner/schema/脱敏规则 |
| 内核 | 真形只经 `SolidKernel.h`；绳墨只经 solver-neutral 契约 |

### 3.7 进度与成本：无法给出可靠绝对值，需先测量

不建议在未测量前承诺工期。工作量驱动因素：

```
总工作量 ≈ Σ(特征族转换/求值成本)
          + 目标示例数 × 单例证据与验证成本
          + UI 对齐成本
          + 特征交互矩阵成本
          + 维护与回归成本
```

当前可用的相对信号：

- 21 类特征已注册，但能力账本 `full` = 0、`partial` = 73、`gated` = 51
- 38 个 live-spec 全部 approx
- 1,685 PS 中 strict = 0
- 多数 blocked 是证据缺口（1,144 缺 features、156 缺 oracle），不是实现失败

**建议**：用 10 个 pilot 测量"单特征/单示例成本"，再反推覆盖目标所需投入。

## 4. 关键证据汇总

### 4.1 三态 registry（2026-11-21）

| 状态 | 数量 |
|---|---:|
| strict | 0 |
| approx | 50 |
| blocked | 1,476 |
| excluded | 159 |
| **合计** | **1,685** |

主要 blocker：

| 原因 | 数量 |
|---|---:|
| `blocked-evidence:no-features-file` | 1,144 |
| `blocked-evidence:no-body-oracle` | 156 |
| `blocked-evidence:no-ps-dir` | 131 |
| `excluded-import` | 98 |
| `excluded-custom-feature` | 36 |
| `approx:legacy-strict-unreviewed` | 28 |
| `excluded-sheet-metal` | 24 |
| `approx:four-dimension-gate` | 22 |

### 4.2 能力账本（2026-11-19，126 行）

| 状态 | 数量 |
|---|---:|
| full | 0 |
| partial | 73 |
| gated | 51 |
| blocked-design | 1 |
| blocked-kernel | 1 |

按 family：constraint 19、entity 5、feature 21、sketch 5、tooling 76；feature 全部 partial。

### 4.3 live-spec（38 个）

全部为 `approx`，没有 strict。说明"能建"已普遍成立，"四维全绿"尚未达成。

## 5. 主要风险与对策

| 风险 | 可能性 | 影响 | 对策 | 触发条件 |
|---|---|---|---|---|
| 验收门不可达（0 full / 0 strict） | 中高 | 高 | 10 个 pilot 先打穿 strict；失败则修证据链或重定门 | pilot 超时仍未 strict |
| 证据采集成本/限流 | 高 | 中 | 按价值排序；分片/断点续跑；更高配额账号；缓存 | 429 长期无法恢复 |
| 特征交互覆盖不足 | 高 | 高 | 建交互矩阵（顺序/多 body/布尔/改参/删除/冷重开） | 单特征绿但组合红 |
| 内核能力边界 | 中 | 高 | 标 `blocked-kernel` + 最小复现；不 padding、不伪装 | 内核拒绝或精度不满足 |
| UI 对齐成本 | 高 | 中 | UI 独立轨道；gated 诚实禁用；只做有证据的控件 | UI 证据缺失 |
| 维护与漂移 | 中 | 中 | 契约版本化；corpus 回归；关键路径自动化 | 回归持续红 |
| 许可/合规 | 低 | 高 | ACIS 范围、libslvs 部署形态、数据边界 fail-closed | 新增能力触碰许可 |
| 公私泄露 | 低 | 高 | 内部文档隔离；公开仓只放脱敏内容；PR 审查 | 发现私有路径/证据 |

## 6. 实施建议（分阶段）

### Phase 0：基线与目标（1–2 周）

- 确认业务目标：全量对齐、80% 常用能力，还是特定行业能力？
- 建立指标：strict 示例数、覆盖率、approx→strict 转化率、单特征成本、回归通过率
- 选 10 个 pilot PS（覆盖 sketch/extrude/revolve/hole/fillet 各一类，证据齐全）

**退出条件**：指标定义与 pilot 清单签字确认。

### Phase 1：打穿 strict（时间盒，建议 2–4 周）

- 逐个 pilot 补 features/草图/oracle/UI 证据
- 四维全绿（geometry/constraints/ui/persist）
- 记录每个 pilot 的实际成本与失败原因

**退出条件**：至少 5–10 个 strict；若达不到，先修证据链/验证器，不扩面。

### Phase 2：按覆盖率扩展

- 按使用频率和业务价值排序特征族与示例
- 建特征交互矩阵（顺序、多 body、布尔作用域、改参、删除、冷重开）
- 把 UI 对齐作为独立轨道，gated 诚实禁用

**退出条件**：目标覆盖率（如高频 80%）内的示例达到 approx 以上；strict 比例达标。

### Phase 3：自动化与 AI 辅助

- AI 生成 spec/计划、失败分类、测试生成
- 确定性验证器保持独立
- 批量回归 + 公共目录只收 strict

**退出条件**：批量回归稳定；AI 辅助不降低验证标准。

## 7. 与 AI 自动建模的关系

这套方案的副产品是 AI 建模的工具层：

| AI 工具 | 产品接口 |
|---|---|
| 建草图 | `FeatureOp { kind:"insertSketch" }` |
| 加特征 | `FeatureOp { kind:"insertFeature", featureType, params }` |
| 改参/删除/抑制 | `updateParams / deleteFeature / setFeatureSuppressed` |
| 观测 | `getFeatureTree / getSketch / getBodies / getMassProperties` |
| 边/面寻址 | `resolveEdgeRef / resolveFaceRef` |

可行性前提：

- 工具接口稳定（当前 shared 契约已在版本化）
- 验证独立（不能由 AI 自述正确）
- 失败可回滚（EditTxn + undo）

AI 能加速的是"计划、spec 生成、失败分类、测试生成"；不能替代"几何正确性验证、内核语义、许可边界"。

## 8. 结论

1. **技术方案成立**：数据驱动复刻 + 单一 `FeatureOp` + 内核原语组合 + 独立对拍，是当前约束下最合理的路径。
2. **全量复刻不成立**：1,685 PS 全部 strict 不现实；应转为覆盖率目标。
3. **当前瓶颈是验收与证据**：0 full、0 strict、多数 blocked 是证据缺口，不是管线失败。
4. **建议有条件推进**：先做 10 个 strict pilot，测量成本，再决定扩面节奏；不以新增特征族数量作为成功标准。
5. **守住红线**：不伪造、不近似冒充、不触碰许可、不泄露公私边界。

## 9. 口径与快照

- 三态 registry：`generatedAt 2026-11-21`，1,685 行；重建命令
  `node tools/build-tristate-registry.mjs` + `node tools/verify-tristate-registry.mjs`
- 能力账本：`generatedAt 2026-11-19`，126 行；重建命令
  `node scripts/parity/build-capability-ledger.mjs` + `node scripts/parity/verify-capability-ledger.mjs`
- live-spec：38 个，全部 approx
- 上述数字为快照，不作为发布基线；以命令输出为准

## 10. 相关文档

- [AI 自动化建模方案](./AI-AUTOMATED-MODELING-PLAN.md) — P2 的 Agent 闭环落地计划
- [ONSHAPE-IR-DESIGN-RATIONALE.md](./ONSHAPE-IR-DESIGN-RATIONALE.md) — IR 与直连 `FeatureOp` 的取舍
- [ONSHAPE-PARITY-DATA-COLLECTION.md](./ONSHAPE-PARITY-DATA-COLLECTION.md) — 数据仓如何获取
- [ONSHAPE-FEATURE-MIGRATION.md](./ONSHAPE-FEATURE-MIGRATION.md) — 特征如何迁移与求值
- `tiangong-kaiwu/docs/parity/STATUS-DEFINITIONS.md` — strict/approx/blocked 判定
- `tiangong-kaiwu/docs/ONSHAPE-LIVE-REPLICATION.md` — 公开仓规则与经验
- `tiangong-kaiwu/docs/adr/0003`、`0005`、`0006` — 场景契约与特征契约

## 11. 变更记录

- 2026-11-26：首次整理；基于当前代码、tri-state registry、能力账本、live-spec 与演示结果。
