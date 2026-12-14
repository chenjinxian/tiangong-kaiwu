# IR 还是直连 FeatureOp？设计取舍说明

> **内部工作区文档**：包含私有仓实现细节与内部证据指针，不得原文搬运到公开仓
> `tiangong-kaiwu/`（P0-07）。路径均相对工作区根目录。

- 状态：设计取舍说明（2026-11-26）
- 问题：既然产品已经有 `FeatureOp`，为什么不把 Onshape 数据直接翻译成 `FeatureOp`，还要多一层 IR？
- 相关文档：
  - [ONSHAPE-PARITY-FEASIBILITY-REPORT.md](./ONSHAPE-PARITY-FEASIBILITY-REPORT.md) — 整体可行性
  - [ONSHAPE-FEATURE-MIGRATION.md](./ONSHAPE-FEATURE-MIGRATION.md) — 特征如何迁移
  - [ONSHAPE-PARITY-DATA-COLLECTION.md](./ONSHAPE-PARITY-DATA-COLLECTION.md) — 数据从哪来

## 0. 结论

**直接翻译成 `FeatureOp` 不是错的；在单后端、无审计需求、输入已规范化的场景下，它更简单、更正确。**

本项目保留 IR，不是因为它"更高级"，而是因为它同时承担了四件 `FeatureOp` 不该承担的事：

1. 在运行时才能解析的 id（`sketchId` / `bodyKey` / `faceRef`）之前，先保存**意图**
2. 承载选择集歧义与近似标记（`regionRisk` / `droppedItems` / 证据指针）
3. 承载测试期望（`expected.volumeMm3` / 孔位 / body 数）
4. 让同一份描述可以驱动多个后端（LubanCAD RPC、Onshape UI runner、未来的 AI planner）

约束：**IR 只能是"薄"的中间层，不能变成第二套建模 API**（ADR-0003、P0-05、P0-07）。

## 1. 两条路径要分开看

```
运行时路径（生产）：
  UI / AI → FeatureOp → FeatureService → FeatureEngine → 内核
  这里没有 IR，已经是直连。

工具链路径（采集/测试/AI）：
  Onshape 语料 → IR（scenario / live-spec） → 翻译 → FeatureOp → 回放 / 对拍
  IR 只在这一侧存在。
```

所以"直接翻译"在生产路径上本来就是现实；讨论范围只在工具链。

## 2. 什么时候直连更好

满足以下条件时，建议直接产出 `FeatureOp`，省掉 IR：

- **只有一个建模后端**（例如只跑 LubanCAD RPC，不做 Onshape UI 复刻）
- **输入已经规范化**：没有 Onshape 压缩查询串、短码面域、imprint/面选择歧义
- **不需要证据与回归**：不需要 `expected`、`droppedItems`、provenance、approx/blocked 分级
- **不需要人工 review 建模意图**：只关心最终几何，不关心"打算怎么建"
- **团队规模小**：多一层 schema、翻译器和黄金测试的维护成本不划算

在这类项目里，IR 是纯开销。

## 3. 直连在本项目会遇到的具体障碍

| 障碍 | IR 的做法 | 直连的后果 |
|---|---|---|
| **运行时 id 静态生成不了** | IR 写 `sketchName` / `planeFeatureName` / `targetBodyFeatureNames`，由 runner 在运行时换成 `sketchId` / `sourceFeatureId` / `bodyKey` / `targetBodyIds` | 转换阶段只能造 id，或把"等草图求解/等 body 创建"的逻辑塞进转换器 |
| **选择集歧义** | Onshape `qSketchRegion` / `imprint` / `CAP_FACE` 先分类；无法静态确定时标 `regionRisk`，运行时用 `getSketch().regions` 唯一匹配 | `FeatureOp.params.regions` 必须给确定下标；直连要么猜，要么把产品运行时状态带进转换器 |
| **面/边引用需要运行时解析** | IR 存 `endFace` 选择器（center/normal/loopCount）或边选择器；运行时 `resolveFaceRef` / `resolveEdgeRef` | 直连需要提前拿到持久拓扑 id，而这只有产品运行时才有 |
| **测试元数据不能进运行时契约** | `expected.volumeMm3`、`expected.circles`、`droppedItems`、`sourceFeatureId`、证据指针留在 IR | 要么污染 `FeatureOp`（违反 P0-07/ADR-0003），要么丢掉审计信息 |
| **多后端** | 同一份 live-spec 可驱动 LubanCAD RPC、Onshape UI runner、未来 AI planner | 直连锁死在 LubanCAD，换后端要重写映射 |
| **版本节奏不同** | Onshape 格式变、shared 契约变，IR 做缓冲 | 每次上游变动都可能直接冲击产品契约或转换器 |
| **可读、可 diff、可 review** | live-spec 是"画 R5 圆、对称拉伸 41.5"这种可审的 JSON | `FeatureOp` 里有 bodyKey/sketchId/faceRef，离线看不懂 |

## 4. IR 的代价

必须承认：

- **多一层翻译**：converter + translator + schema + 测试
- **可能漂移**：IR 与 `FeatureOp` 字段语义不一致时，问题很难定位
- **重复劳动**：简单特征上确实只是字段改名
- **过度设计风险**：IR 一旦开始定义自己的建模语义，就会变成"第二套建模 API"

所以正确态度不是"有 IR 就好"，而是**只在直连解决不了的地方保留 IR**。

## 5. 本项目的边界与护栏

| 护栏 | 内容 |
|---|---|
| IR 不是运行时 API | ADR-0003：scenario 是测试/证据契约；运行时只收 `FeatureOp` |
| 不建第二套建模 API | P0-05/P0-07；IR 不允许被产品代码直接消费 |
| IR 要薄 | 1:1 的字段直接透传；只保留"意图、歧义、期望、证据" |
| 表驱动翻译 | 转换规则集中、可测试；用黄金用例钉住 IR→FeatureOp 的映射 |
| 失败封闭 | 歧义无法唯一解析时失败，不猜、不近似冒充 |
| 不进入生产路径 | 性能/事务/权限仍由 `FeatureOp` 单管道负责 |

## 6. 字段对照：哪些必须留在 IR

| IR（scenario / live-spec） | FeatureOp | 解析时机 |
|---|---|---|
| `sketchName` / `planeFeatureName` | `sketchId` / `sourceFeatureId` | 运行时（草图创建后） |
| `targetBodyFeatureNames` | `targetBodyId` / `targetBodyIds` | 运行时（bodyKey 生成后） |
| `imprintRegions` / `regions` | `regions`（确定下标） | 运行时（`getSketch().regions`） |
| `endFace` 选择器 | `endFaceRef` | 运行时（`resolveFaceRef`） |
| `expected.volumeMm3` / `expected.circles` | — | 仅测试 |
| `droppedItems` / `regionRisk` / `approxReasons` | — | 仅测试/证据 |
| `skipConstraints` | — | 仅测试 |

这张表就是 IR 存在的理由：左列是"意图 + 证据"，右列是"运行时事实"；两者不能混。

## 7. 决策规则

**保留 IR**，如果满足任意两条：

- 有 ≥2 个建模后端/执行器
- 需要证据、回归语料、approx/blocked 分级
- 关键参数依赖运行时解析（sketchId/bodyKey/faceRef）
- 建模意图需要人工 review 或 diff

**合并/移除 IR**，如果满足：

- 只有 1 个后端
- 所有字段与 `FeatureOp` 1:1，且无运行时解析
- 不需要审计、回归、分级
- 维护成本已经超过收益

**重新评估的信号**：

- IR 开始重复定义 `FeatureOp` 的字段或语义
- 翻译器逻辑开始承担几何求值
- 大量 `regionRisk` 永远解析不了，IR 只剩噪声
- 每个特征都要写两份几乎相同的 schema

## 8. 一句话

**直连 `FeatureOp` 是默认的更简单方案；本项目保留 IR，是因为要把"意图/证据"和"运行时事实"分开，并让同一份描述服务多个后端。IR 一旦开始像第二套建模 API，就应该收薄或砍掉。**

## 9. 相关文档

- [AI 自动化建模方案](./AI-AUTOMATED-MODELING-PLAN.md) — 本文的 IR 如何作为 Plan IR 使用
- [ONSHAPE-PARITY-FEASIBILITY-REPORT.md](./ONSHAPE-PARITY-FEASIBILITY-REPORT.md) — 整体可行性
- [ONSHAPE-FEATURE-MIGRATION.md](./ONSHAPE-FEATURE-MIGRATION.md) — 特征迁移与 `FeatureOp`
- [ONSHAPE-PARITY-DATA-COLLECTION.md](./ONSHAPE-PARITY-DATA-COLLECTION.md) — 数据采集与 live-spec 来源
- `tiangong-kaiwu/docs/adr/0003` — 场景契约边界
- `tiangong-kaiwu/docs/parity/STATUS-DEFINITIONS.md` — strict/approx/blocked

## 10. 变更记录

- 2026-11-26：首次整理；回答"为什么不直接翻译成产品接口"。
