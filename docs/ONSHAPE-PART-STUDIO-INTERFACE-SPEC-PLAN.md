# Onshape Part Studio 标准接口文档 · 制定计划

| 项目 | 内容 |
|---|---|
| 版本 | v3.16（在 v3.15 基础上：REST feature `definition` 证据 + 钣金/框架 UI 截图补全 + Modify Joint K Factor 裁决） |
| 日期 | 2026-12-07 |
| 范围 | **全量 Part Studio**：官网 158 页面 / 150 语义接口 / 122 非 concept |
| 目标文档 | `ONSHAPE-PART-STUDIO-INTERFACE-SPEC.md` |
| 定位 | **Onshape 目标接口标准**；不写 `implemented/partial/target`、不写代码位置、不写测试 |
| 来源快照 | Onshape Help 2026-11-22（页面声明 Last Updated 2026-11-20） |

> 本计划只负责“把 Onshape 的标准接口写成文档”。本地是否实现、实现到什么程度，不属于本文范围。

---

## 1. 目标与完成定义

### 1.1 目标

产出一份 Onshape Part Studio 标准接口文档：

1. Onshape 有什么，接口就定义什么；
2. 每条接口写清 Onshape 语义、可用位置、输入选择、参数与选项、行为规则、目标接口、验收、来源；
3. 不因本地实现情况删减 Onshape 选项；
4. 不记录 `implemented/partial/target`、代码位置、测试、契约类别；
5. 能直接作为后续开发、设计评审、AI 生成的接口标准。

### 1.2 完成定义（DoD）

- 158 个 Part Studio 页面全部有归属；
- 150 个语义接口全部有条款或明确 `concept`；
- 每条非 concept 条款包含：Onshape 语义、可用位置、输入选择、参数与选项、行为规则、目标接口、验收、来源/置信度；
- 覆盖检查通过：页面无漏、接口无漏、无 `PMI-` 前缀；
- `node _local-dev/onshape-spec/check-all.cjs` 通过；
- 评审冻结 v1.0。

---

## 2. 编写原则

### 2.1 Onshape 优先

- 先读 Onshape 官网原文/FeatureScript，再写目标接口；
- 不以“本地有没有”作为删减理由；
- 目标接口只描述标准，不描述本地实现。

### 2.2 目标与实现分离

- 本文只写目标接口；
- 本地实现状态、代码、测试、差距全部不写入本文；
- 如果以后需要实现对照，另建独立文档，不混进标准。

### 2.3 来源与置信度

每条接口必须标：

| 置信度 | 含义 | 处理 |
|---|---|---|
| `doc-explicit` | 原文明确写出字段/选项/默认/限制 | 直接写目标接口 |
| `doc-implied` | 多页组合推断 | 标 `needs-review` |
| `live-required` | 只有图/视频/未写默认值 | 必须 live 采集，不得猜 |
| `conflicting` | 原文内部矛盾 | 登记冲突，live/产品裁决 |
| `absent` | 文档没有 | 不写进标准，除非 live 确认存在 |

### 2.4 不抄原文

正文用我们的语言重写语义、字段和验收；原文只做链接与要点摘录。

### 2.5 稳定 ID

接口 ID 使用 Onshape 页面路径，如 `Sketch/coincident`、`PartStudio/extrude`。变体页合并为同一语义接口 + 模式。

---

## 3. 来源：直接读 Onshape 官网

### 3.1 主来源

- `https://cad.onshape.com/help/Content/...`：Part Studio 每个工具/特征/约束页；
- `https://cad.onshape.com/FsDoc/library.html`：FeatureScript 标准库；
- 官网 TOC/入口页：枚举 Part Studio 完整页面清单。

### 3.2 采集链路

```text
Onshape 官网 Part Studio TOC/入口
  → 枚举 Part Studio 页面
  → 逐页抓取正文
  → 抽取标题 / Available in / 快捷键 / 选项 / 限制 / 默认值
  → 生成 INVENTORY.md 与 MANIFEST.json
  → 写目标接口条款
```

### 3.3 tool-catalog 的定位

`tool-catalog.md` 是 2026-11-22 的派生索引，只用于页面覆盖核对；不作为字段、选项、默认值、互斥关系的来源。官网抓取结果为准。

### 3.4 已知限制

- 官网会更新，必须记录抓取日期与 SHA256；
- 部分页面只有截图/视频，字段与默认值需 `live-required`；
- 页面存在内部矛盾，标 `conflicting`；
- Part Studio 页面里混有概念页、变体页、工具页，P0.1 去重。

---

## 4. 范围与分类

### 4.1 分类规则

| 类型 | 定义 | 例子 | 是否写目标接口 |
|---|---|---|---|
| `sketch-entity` | 草图基本实体 | point/line/circle/arc/spline | 是 |
| `sketch-tool` | 创建/编辑草图几何的工具 | rectangle/trim/offset/text | 是 |
| `constraint` | 草图约束 | coincident/tangent/normal | 是 |
| `feature` | 产生/修改 3D 几何的特征 | extrude/fillet/sheet metal flange | 是 |
| `reference-entity` | 只产生引用/坐标系 | mate connector/cPlane | 是 |
| `metadata` | 变量、Tag、Query Variable、表格 | variable/tag/hole table | 单独分类 |
| `concept` | 纯说明/入口页 | Feature Basics、Sketch Tools 概览 | 否，只记录规则 |
| `out-of-scope` | 明确不做 | Drawing/Assembly 上下文 | 否，写原因 |

### 4.2 变体去重

```text
Sketch/arc: center-point / 3-point / tangent / elliptical
Sketch/rectangle: corner / center-point / aligned
Sketch/polygon: inscribed / circumscribed
PartStudio/pattern: part / feature / face + linear / circular
```

### 4.3 批次

| 批次 | 内容 | 页面数 | 语义接口 |
|---|---|---:|---:|
| P0.1 | 清单、去重、分类 | 158 | 150 |
| S1 | 草图实体与约束 | Sketch 实体/约束页 | 5 实体 + 15 约束 + 自动约束 |
| S2 | 草图工具 | Sketch 其余页 | 23 |
| F1 | 核心特征 | PartStudio 核心页 | 约 35 |
| F2 | 曲面与曲线 | PartStudio 曲面/曲线页 | 约 18 |
| F3 | 钣金与框架 | PartStudio 钣金/框架页 | 约 22 |
| X | MBD/表格/材料/元数据 | 相关页 | 分类处理 |

---

## 5. 通用模型

在 S1 之前先定：

- 单位与数值字段；
- 对话框输入（选择/键盘/开关/列表）；
- 选择语义（点击、框选、Create Selection）；
- 引用类型：SketchRef/FaceRef/EdgeRef/VertexRef/PlaneRef/AxisRef/MateConnectorRef/BodyRef；
- 变量与表达式；
- 容差（Precision/Tolerance type）；
- 特征状态与回滚；
- 撤销单位。

输出：规范 §2.5。

---

## 6. 条款模板

```text
ID: Onshape 页面路径
Onshape 语义: 工具做什么
可用位置: Sketch / Part Studio / Assembly / Drawing
输入选择: 选什么、过滤、最小/最大选择数
参数与选项: 字段 / 类型 / 默认 / 值域 / 互斥
行为规则: 自动选择、方向、终止、合并、容差、失败条件
目标接口: 字段/类型/引用/选项（只写标准）
验收: 正常 / 边界 / 失败
来源: Onshape URL + 原文要点 / FeatureScript
置信度: doc-explicit / doc-implied / live-required / conflicting / absent
```

不写：`implemented/partial/target`、代码位置、测试文件、契约类别、gap。

---

## 7. 覆盖检查

文件：`_local-dev/onshape-spec/check-all.cjs`

检查：

- 158 个官网页面全部归入语义接口；
- 150 个语义接口无重复、无遗漏；
- 每个非 concept 接口在规范中有 ID 或标题；
- 规范无 `PMI-` 前缀；
- 关键章节存在（通用模型、S1/S2、F1/F2/F3、X）。

不检查：本地实现状态、代码、测试。

---

## 8. 机器清单

`onshape-part-studio-interfaces.json`：

```json
{
  "id": "PartStudio/extrude",
  "title": "Extrude",
  "pages": ["/Content/PartStudio/extrude.htm"],
  "kind": "feature",
  "domain": "PartStudio",
  "onshapeUrl": "https://cad.onshape.com/help/Content/PartStudio/extrude.htm",
  "confidence": "doc-explicit",
  "targetSection": "F1"
}
```

用途：

- 检查页面/接口覆盖；
- 生成文档索引；
- 给 AI 提供“Onshape 接口清单”。

不含：实现状态、代码路径、测试、gap。

---

## 9. 任务分解

| 任务 | 内容 | 依赖 | 产出 | 验收 |
|---|---|---|---|---|
| P0.0 | 官网采集 | — | `_raw/`、`_toc/`、`MANIFEST.json` | 158 页面，0 error |
| P0.1 | 清单、去重、分类 | P0.0 | `INVENTORY.md`、`onshape-part-studio-interfaces.json`、`onshape-spec.tasks.json` | 158 页面 / 150 接口 |
| P0.2 | 通用模型 | P0.1 | 规范 §2.5 | 单位/选择/引用/表达式/容差/状态 |
| P0.3 | 样板条款与评审 | P0.2 | 点/重合/拉伸 | 评审清单通过 |
| P1.1 | S1 实体 | P0.3 | 规范 §3.4 | 5 实体 |
| P1.2 | S1 约束 | P1.1 | 规范 §3.5 | 15 手动约束 + 自动约束 |
| P2.1 | S2 草图工具（上） | P1.2 | 规范 §3.6 | 矩形/椭圆/圆锥/多边形/Bezier/文本/... |
| P2.2 | S2 草图工具（下） | P2.1 | 规范 §3.7 | 修剪/延伸/偏移/槽/镜像/阵列/Use/... |
| P3.1 | F1 轮廓类 | P2.2 | 规范 §3.8 | Extrude/Revolve/Sweep/Loft/Thicken/Enclose |
| P3.2 | F1 修饰类 | P3.1 | 规范 §3.9 | Fillet/Face Blend/Chamfer/Draft/Shell/Hole/... |
| P3.3 | F1 组合/阵列/基准 | P3.2 | 规范 §3.10 | Pattern/Mirror/Boolean/Split/Transform/... |
| P4.1 | F2 曲面与曲线 | P3.3 | 规范 §3.11 | 18 个曲面/曲线工具 |
| P5.1 | F3 钣金与框架 | P4.1 | 规范 §3.12 | 22 个钣金/框架工具 |
| P6.1 | X 元数据/概念 | P5.1 | 规范 §3.13 | metadata/concept/out-of-scope |
| P7.1 | 覆盖检查脚本 | P6.1 | `check-all.cjs` | 全绿 |
| P8.1 | 条款覆盖评审 | P7.1 | 规范 v0.4-draft | 122 非 concept 接口有条款 |
| P8.2 | live-required 证据与 v1.0 冻结 | P8.1 | 规范 v1.0 | live 证据补齐、冲突裁决、评审通过 |
| P8.3 | 字段对齐 FsDoc definition map | P8.2 | 规范 §2.6 + 条款字段对齐表 | 24 个 `op*` 接口逐项对齐，`ui-only` / `abstract` 标记完整 |
| P8.4 | S1/S2 `sk*` 字段对齐 | P8.3 | 规范 §2.6 + 条款字段对齐表 | 13 个 `sk*` 接口逐项对齐；`RectangleTarget` → `skRectangle` |
| P8.5 | 全局命名审计 | P8.4 | `check-names.cjs` | 38 个 `sk*`/`op*` 有同名函数；58 个 `*Target` 无同名函数；旧名不回退 |
| P8.6 | 3.10 直接编辑/引用工具正式条款 | P8.5 | 规范 §3.10.7–§3.10.14 | Modify Fillet / Delete Part / Delete Face / Move Face / Replace Face / Helix / Mate Connector / Composite Part 均有条款与字段对齐表 |
| P8.7 | 清单覆盖审计与补齐 | P8.6 | `check-coverage.cjs` + §3.7.15–§3.10.18 | 107 条款 + 15 约束表 = 122；Sketch Chamfer/Fillet、Decal/Derived/Move Boundary/Add Custom Features 补全 |
| P8.8 | FsDoc 全量索引与分类 | P8.7 | `functions.json` + `FSDOC-FUNCTION-INDEX.md` | 838 个唯一函数（1,107 签名，121 重载）；feature/op/sk/sheetMetal/frame/helper 分类 |
| P8.9 | 建模函数子集与 AI 查询 | P8.8 | `FSDOC-MODELING-SUBSET.*` + `query-functions.cjs` | 124 个（feature 54 + op 55 + sk 15）；CLI 支持名字/关键词/层级/前缀查询 |
| P8.10 | 几何查询/求值子集与运行时契约 | P8.9 | `FSDOC-QUERY-SUBSET.*` + `GEOMETRY-QUERY-TOOLS.md` + `geometry-query-tools.json` | 138 个 q/ev 参考函数；8 个可用 RPC 工具、7 个缺口 |
| P8.11 | op 层接口细化文档 | P8.10 | `ONSHAPE-OP-LAYER-SPEC.md` + `build-op-layer-doc.cjs` | 55 个 `op*` 函数的签名/参数/必填/返回/来源 |
| P8.12 | sk 层接口细化文档 | P8.11 | `ONSHAPE-SK-LAYER-SPEC.md` + `build-sk-layer-doc.cjs` | 15 个 `sk*` 函数的签名/参数/必填/返回/规范映射 |
| P8.13 | feature/helper/other 层细化 | P8.12 | `ONSHAPE-FEATURE-LAYER-SPEC.md` / `FSDOC-HELPER-LAYER-SPEC.md` / `FSDOC-OTHER-LAYER-SPEC.md` | 54 + 409 + 305；与 op/sk 合计 838 全覆盖 |
| P8.14 | UI 按钮 → 函数 → 参数映射 | P8.13 | `ONSHAPE-UI-FUNCTION-MAP.md` + `ui-function-map.json` | 122 个 UI 接口；主函数/其他函数/参数；无字段回退 op/target |
| P8.15 | 逐 UI 功能详解 | P8.14 | `ONSHAPE-UI-DETAIL.md` + `build-ui-detail-doc.cjs` | 122 节；函数参数 + UI 设置（live/规范）+ 截图占位 + 来源 |
| P8.16 | feature 级 Target 改名 | P8.15 | 规范 + `feature-target-renames.json` + `check-names.cjs` | 40 个有同名/直接对应函数的 Target 改名；剩余 23 个确认无同名函数 |

---

## 10. 自动化协议

- 任务 ID 用 `P0.0`、`P1.1` 这类章节号；
- 每次执行：读本计划 → 取第一个未完成且依赖完成的任务 → 只改任务产出 → 跑验收 → 写证据；
- 不 commit/push；不改 shared 契约；不写本地实现状态；
- 状态文件：`docs/architecture/onshape-spec.tasks.json`；
- 证据目录：`docs/architecture/onshape-spec-evidence/`（按需创建）。

---

## 11. 来源刷新与版本

- Onshape 快照日期写入规范头；
- 每次刷新生成新 `MANIFEST.json`（URL/时间/SHA256）；
- 文档变更不覆盖旧快照，保留历史；
- 规范版本独立于本地契约版本。

---

## 12. 风险与停止条件

| 风险 | 处理 |
|---|---|
| 页面是变体，不是独立接口 | P0.1 去重 |
| 默认值/失败行为文档未写 | `live-required`，不猜 |
| 文档内部矛盾 | `conflicting`，live/产品裁决 |
| 全量工作量过大 | 按批交付，每批可评审 |
| 概念/元数据混入特征 | P0.1 分类规则 |

---

## 13. 已删除的本地实现文档

以下不属于标准接口文档，已删除：

- `ONSHAPE-CONTRACT-EXTENSION-BACKLOG.md`
- 旧代码优先规范/计划/矩阵/任务状态/试点清单（见 STATE 记录）

标准接口文档只保留 Onshape 目标接口。

---

## 14. 下一步

1. ~~裁决 3.12.23 剩余 1 项：Modify Joint K Factor~~ — 2026-12-07 按官方 Help 原文裁决为 -1000–1.00（模型 K 系数为另一字段 0–1.00）；5 项冲突全部 `resolved`。
2. ~~补齐 feature `definition` 的 REST feature JSON 证据~~ — 2026-12-07 从对拍仓 162 个 `features.json` 汇总 71 个 `featureType`，feature 层覆盖 39/54；剩余 15 个无 REST 样本，待 FeatureScript 源码或定向采集。
3. ~~补 24 个未采集的 Part Studio 对话框截图~~ — 2026-12-07 新增 21 张（18 对话框 + 表格 + 自定义特征面板 + 结束钣金状态），截图总数 73；剩 Routing Curve、Decal、Modify Joint 3 个，原因已写入 UI 详解。
4. 决定 metadata/concept（配置、变量/孔/检验表、材料/外观、MBD）是否纳入接口层。
5. 版本冻结：v1.23 已冻结（5 项冲突全部裁决）。
