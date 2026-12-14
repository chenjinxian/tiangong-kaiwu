# Onshape Part Studio 标准接口文档 · 评审报告

| 项目 | 内容 |
|---|---|
| 日期 | 2026-11-30（初评）；2026-12-07（累计评审至 v1.23） |
| 对象 | `ONSHAPE-PART-STUDIO-INTERFACE-SPEC.md` |
| 来源 | Onshape 官网 158 页面（P0.0 抓取）+ FsDoc + UI live 证据 |
| 清单 | `ONSHAPE-PART-STUDIO-INVENTORY.md` / `onshape-part-studio-interfaces.json` |
| 结论 | **v1.23 冻结（5 项文档冲突全部 `resolved`；Modify Joint K Factor 按 Help 原文 -1000–1.00）** |

> 本报告为累计评审：§1–§6 为 v0.2-draft 初评，§7 起为各版本增量评审；以最后一节结论为准。

> 本评审只评“标准接口文档”的覆盖与条款质量，不评本地实现。

## 1. 覆盖结果

| 指标 | 数值 |
|---|---:|
| 官网抓取页面 | 158（96 PartStudio + 58 Sketch + 4 Shared） |
| 语义接口 | 150 |
| 非 concept 接口 | 122 |
| concept/UI | 28 |

## 2. 机器检查

```text
check-inventory: 158 页面 / 150 语义接口，变体映射完整
check-spec:      122 个非 concept 接口均有覆盖
check-all:       全部通过
```

## 3. 评审清单

| 项 | 结果 | 说明 |
|---|---|---|
| 158 页面全部有归属 | 通过 | 以官网 TOC 为准 |
| 变体页合并 | 通过 | arc/rectangle/circle/polygon/pattern 已合并 |
| 150 语义接口无重复/遗漏 | 通过 | 机器检查 |
| 122 非 concept 接口有条款 | 通过 | 每条有 ID/标题、语义、目标接口、验收、来源 |
| Onshape 选项覆盖 | **通过（文档级）** | S1/S2/F1/F2/F3/X 均有逐项条款 |
| 目标接口字段 | **通过（文档级）** | 每条有 TypeScript 目标接口 |
| 验收用例 | **通过（文档级）** | 每条有正常/边界/失败 |
| 来源 | **通过（文档级）** | 每条有页面 URL |
| 置信度 | **部分** | 多数 doc-explicit；live-required 部分采集 |
| live 证据 | **部分** | 19 个核心特征对话框已只读采集；冲突项待采 |
| 无 PMI 前缀 | 通过 | 检查脚本 |

## 4. 已知限制

1. **live-required 部分采集**：19 个核心特征对话框默认值已采集；Slot 尺寸语义（需要预选曲线，UI 采集未完成）、钣金端条件冲突仍需 live 裁决；失败原子性/选择顺序已写成标准条款（2.5.9）。
2. **文档冲突未裁决**：Onshape 页面内部矛盾（如钣金端条件、Slot 尺寸语义）仍需 live/产品裁决。
3. **部分高级选项是文档级摘要**：目标接口已定义字段，但极端组合/默认值仍需逐项校验。
4. **没有像素/UI 级细节**：本轮只做接口标准，不做图标、对话框布局、交互手势。
5. **不涉及本地实现**：本文按标准接口编写，不含实现状态、代码或测试。

## 5. 结论

- 作为 **v1.23 冻结标准**：通过。122 个非 concept 接口均有目标条款，70/70 个 `sk*`/`op*` 字段对齐，73 个工具截图。
- 5 项文档冲突全部 `resolved`：Symmetric → Blind only、Bend Relief depth scale → 1.00–5.00、Slot → 尺寸链接、Insert Image → PNG/JPEG/GIF/BMP、Modify Joint K Factor → -1000–1.00（模型默认 K 系数是另一字段 0–1.00）。
- Slot 采集结论：直接操作工具，无参数对话框；宽度由槽尺寸标注控制。

## 6. 建议

1. 对 `live-required` 项做一次 Onshape UI 采集：默认值、失败行为、选择顺序。
2. 对页面内部矛盾项登记裁决结论。
3. 逐条复核目标接口字段与 Onshape 选项的映射。
4. 通过后冻结 v1.0；如果近期要可用版本，可先冻结当前 v0.4-draft。

## 7. v1.5 增量评审（2026-12-01）

| 项 | 结果 |
|---|---|
| 字段命名规则 | 通过：新增 §2.6，明确 FsDoc → UI/REST → `abstract` 三级优先 |
| `op*` 字段对齐 | 通过：24 个 `op*` 接口逐项对齐 FsDoc `definition` map |
| 逐条映射表 | 通过：每条附「字段对齐」表，覆盖 FsDoc 参数并标 `ui-only` / `abstract` |
| 覆盖状态 | 通过：附录 I 列出已对齐、待补 `*Target` 与范围外函数 |
| 结构检查 | 通过：`node _local-dev/onshape-spec/check-all.cjs` 全绿 |
| 已知冲突 | 未变：3.12.23 的 5 项仍标 `needs-review` |

**结论**：v1.5 冻结。本轮只改字段命名/映射，不改变接口覆盖面；I.2 的 `*Target` 条款按同一规则在后续版本补齐。

## 8. v1.6 增量评审（2026-12-01）

| 项 | 结果 |
|---|---|
| S1/S2 `sk*` 字段对齐 | 通过：13 个 `sk*` 接口逐项对齐 FsDoc definition map |
| 命名修正 | 通过：`RectangleTarget` → `skRectangle`，已在全文与摘要表同步 |
| 字段对齐表 | 通过：skPoint / line / circle / arc / fitSpline / constraint / ellipse / ellipticalArc / regularPolygon / bezier / text / rectangle / image 均有映射表 |
| 检查门禁 | 通过：`check-fields.cjs` 覆盖 37 个接口；`check-all` 全绿 |
| 已知冲突 | 未变：3.12.23 的 5 项仍标 `needs-review` |

**结论**：v1.6 冻结。`skPolyline` / `skSolve` 未建独立条款；其余 `*Target` 工具仍在附录 I.2。

## 9. v1.7 结构归位（2026-12-01）

| 项 | 结果 |
|---|---|
| 点归位 | 原 3.1 → **3.4.1**（S1 实体） |
| 重合归位 | 原 3.2 → **3.5.2**（S1 约束） |
| 拉伸归位 | 原 3.3 → **3.8.1**（F1 轮廓类） |
| 后续编号 | line/circle/arc/spline 顺延为 3.4.2–3.4.5；手动/自动约束/来源顺延为 3.5.3–3.5.5；revolve/sweep/loft 顺延为 3.8.2–3.8.4 |
| 交叉引用 | 3.8 摘要的 Extrude 行、附录 F 的 Add Versus New 已更新 |
| 覆盖检查 | 通过：37 个字段对齐接口不变，`check-all` 全绿 |

**结论**：v1.7 冻结。只调整章节位置与编号，不改条款内容与字段。

## 10. v1.8 全局命名审计（2026-12-01）

| 项 | 结果 |
|---|---|
| 平面接口 | `CPlaneTarget` → `opPlane`，拆出 FsDoc `plane/width/height` 与 UI 八种 `construction` |
| 3.10 摘要表 | Delete Part / Modify Fillet / Delete Face / Move Face / Replace Face / Plane / Helix / Mate Connector / Composite Part 全部改为 FsDoc 同名函数 |
| 全局审计 | 新增 `check-names.cjs`：38 个 `sk*`/`op*` 接口必须有同名函数；58 个 `*Target` 必须无同名函数；正文函数引用必须存在 |
| 检查门禁 | `check-all` 4 个子检查全绿 |
| 已知冲突 | 未变：3.12.23 的 5 项仍标 `needs-review` |

**结论**：v1.8 冻结。`*Target` 的保留现在有审计依据，不再依赖人工判断。

## 11. v1.9 正式条款补齐（2026-12-01）

| 项 | 结果 |
|---|---|
| 3.10 直接编辑 | Modify Fillet、Delete Face、Move Face、Replace Face 均补正式条款与字段对齐表 |
| 3.10 引用/组合 | Delete Part、Helix、Mate Connector、Composite Part 均补正式条款与字段对齐表 |
| Full round fillet | 在 3.9.1 增加 `opFullRoundFillet` 字段对齐表，不再只写在摘要 |
| 覆盖状态 | 附录 I.1 增至 34 个 `op*`；I.2 清空；`opWrap`/`opOffsetFace` 归入 I.3（无对应页面） |
| 检查门禁 | `check-all` 4 个子检查全绿；字段对齐 47 个接口 |

**结论**：v1.9 冻结。3.10 的同名 FsDoc 工具不再只有摘要行；无页面的 `opWrap`/`opOffsetFace` 明确列为范围外。

## 12. v1.9.1 删除 CoincidentTarget（2026-12-01）

| 项 | 结果 |
|---|---|
| 重合接口 | 不再定义 `CoincidentTarget`；直接使用 3.5.1 的 `skConstraint` + `constraintType="coincident"` |
| 来源澄清 | FsDoc 无 `skCoincident`；重合来自 Onshape Help 的 `coincident.htm` 与约束表，不是函数 |
| 审计 | `*Target` 从 58 降至 57；`check-all` 4 个子检查全绿 |

**结论**：v1.9.1 冻结。约束类不再保留多余的归一化 `*Target`。

## 13. v1.10 清单覆盖审计（2026-12-01）

| 项 | 结果 |
|---|---|
| 覆盖审计 | 新增 `check-coverage.cjs`：非 concept 接口必须有 `###` 条款；constraint 允许由 3.5.3 约束表覆盖 |
| 覆盖结果 | 107 个接口有正式条款；15 个 constraint 由约束表覆盖；合计 122 |
| 补齐条款 | Sketch Chamfer、Sketch Fillet、Decal、Derived、Move Boundary、Add Custom Features |
| ID 修正 | `Sketch/arc`、`Sketch/midpoint_line`、`Sketch/sketch_split`、`Sketch/sketch_mirror`、`Sketch/sketch_transform` 与清单一致 |
| 未定义引用 | `ProfileControlMode` 补充定义；历史名 `RectangleTarget`/`CoincidentTarget` 不再作为接口引用 |
| 检查门禁 | `check-all` 5 个子检查全绿 |

**结论**：v1.10 冻结。“122 个非 concept 接口均有覆盖”现在有独立门禁，不再只靠标题/摘要文本匹配。

## 14. v1.11 FsDoc 全量索引（2026-12-01）

| 项 | 结果 |
|---|---|
| 索引范围 | 从 70 个 `sk*`/`op*` 扩到 **838 个唯一函数**（1,107 个签名条目，121 个重载） |
| 分类目录 | 新增 `FSDOC-FUNCTION-INDEX.md`：feature / op / sk / sheet metal / frame / helper |
| 机器数据 | `functions.json` 增加 `prefix` / `overloads` / `returns`；`ONSHAPE-FUNCTIONS.md` 全量重生成 |
| 附录 H | 更新为全量口径，并注明 `*Target` 的 feature 级映射待完成 |
| 命名审计 | 不再声称 63 个 `*Target` “无同名函数”；改为“feature 级映射待完成” |

**结论**：v1.11 冻结。函数索引已经完整，接口层尚未做 feature 级改名；这一步需要单独决策。

## 15. v1.12 FsDoc 分层说明（2026-12-01）

| 项 | 结果 |
|---|---|
| 新增文档 | `docs/reference/onshape/FSDOC-OVERVIEW.md` |
| 内容 | 总量 838；分层 54 feature / 55 op / 15 sk / 409 helper / 305 内部支撑；feature→op 调用关系；helper 族；公开 vs 私有可见性 |
| 链接 | `FSDOC-FUNCTION-INDEX.md`、规范附录 H、README 均加入说明与链接 |
| 检查门禁 | `check-all` 5 个子检查全绿 |

**结论**：v1.12 冻结。函数全貌与阅读方式已文档化，下一步只剩 feature 级接口映射。

## 16. v1.13 建模函数子集与 AI 查询（2026-12-01）

| 项 | 结果 |
|---|---|
| 建模子集 | 124 个函数：feature 54 + op 55 + sk 15 |
| 子集文档 | `FSDOC-MODELING-SUBSET.md` / `.json`，含 AI 查询说明 |
| 查询 CLI | `query-functions.cjs`：`--name` / `--search` / `--level` / `--prefix` / `--subset` / `--json` / `--full` |
| 检查门禁 | `check-all` 5 个子检查全绿 |

**结论**：v1.13 冻结。AI/Plan IR 可直接查 124 个建模函数，不需要加载 838 个全量函数。

## 17. v1.14 几何查询契约（2026-12-01）

| 项 | 结果 |
|---|---|
| 查询/求值子集 | 138 个（q 94 + ev 44），`FSDOC-QUERY-SUBSET.md/.json` |
| 运行时契约 | `GEOMETRY-QUERY-TOOLS.md` / `geometry-query-tools.json` |
| 可用工具 | 8 个：body / mass properties / feature tree / sketches / variables / face-edge refs |
| 缺口 | 7 个：bounds / topology summary / entity query / face info / edge info / distance / interference |
| 口径 | FsDoc q/ev 只在 Onshape FeatureScript 上下文执行，不能直接查 LubanCAD 模型 |

**结论**：v1.14 冻结。AI 查询建模结果需要调用运行时工具；q/ev 仅作语义参考。

## 18. v1.15 op 层接口细化（2026-12-01）

| 项 | 结果 |
|---|---|
| 新文档 | `docs/architecture/ONSHAPE-OP-LAYER-SPEC.md` |
| 范围 | 55 个 `op*` 几何原语；A 实体/特征 19、B 直接编辑/引用/组合 15、C 曲面/曲线 14、D 拓扑/分割 7 |
| 内容 | 每个函数：签名、`definition` 字段、参数表（类型/必填条件/说明）、返回字段、参考 feature、来源 |
| 生成 | `_local-dev/onshape-spec/build-op-layer-doc.cjs`（从 `functions.json` 生成） |
| 口径 | op 层是几何原语；不是 UI feature，也不是 LubanCAD 后端 API |

**结论**：v1.15 冻结。op 层接口已独立成文，feature/sk/helper 不混入。

## 19. v1.16 sk 层接口细化（2026-12-01）

| 项 | 结果 |
|---|---|
| 新文档 | `docs/architecture/ONSHAPE-SK-LAYER-SPEC.md` |
| 范围 | 15 个 `sk*` 函数：草图实体 13 + 约束/求解 2 |
| 内容 | 每个函数：签名、`value` 字段、参数表、返回字段、规范条款映射、来源 |
| 生成 | `_local-dev/onshape-spec/build-sk-layer-doc.cjs`（从 `functions.json` 生成） |
| 口径 | sk 层是 Onshape 草图构造 API；LubanCAD 运行时是 `SketchEntityDto`/`SketchConstraintDto` |

**结论**：v1.16 冻结。op/sk 两层接口已分别独立成文。

## 20. v1.17 FsDoc 五层细化完成（2026-12-01）

| 层 | 文档 | 数量 |
|---|---|---:|
| feature | `ONSHAPE-FEATURE-LAYER-SPEC.md` | 54 |
| op | `ONSHAPE-OP-LAYER-SPEC.md` | 55 |
| sk | `ONSHAPE-SK-LAYER-SPEC.md` | 15 |
| helper | `FSDOC-HELPER-LAYER-SPEC.md` | 409 |
| other | `FSDOC-OTHER-LAYER-SPEC.md` | 305 |
| **合计** | | **838** |

- feature 层用合并签名 + 参数说明/返回值；helper/other 保留原始签名 + 参数/返回表。
- 新增 `check-fsdoc-docs.cjs`，检查三层文档与 `functions.json` 同步。
- `check-all` 8 个子检查全绿。

**结论**：v1.17 冻结。FsDoc 公开函数已全部按层细化成文档。

## 21. v1.18 UI 按钮 → 函数 → 参数（2026-12-01）

| 项 | 结果 |
|---|---|
| 新文档 | `docs/architecture/ONSHAPE-UI-FUNCTION-MAP.md` + `ui-function-map.json` |
| 覆盖 | 122 个非 concept UI 接口（Sketch 实体/工具/约束、Part Studio 特征/曲面/钣金/框架、引用/元数据） |
| 列 | UI 工具、页面 ID、主函数、其他函数、参数、备注 |
| 参数回退 | feature 字段 → op 字段 → `*Target` 字段；仍无则标 `FsDoc 未展开` |
| 检查 | `check-ui-map.cjs` 接入 `check-all`（9 子检查） |

**结论**：v1.18 冻结。UI 按钮与 FsDoc 函数/参数已有独立交叉表。

## 22. v1.19 逐 UI 功能详解（2026-12-01）

| 项 | 结果 |
|---|---|
| 新文档 | `docs/architecture/ONSHAPE-UI-DETAIL.md`（122 节） |
| 参数 | feature 字段 → op 字段 → `*Target` 字段逐级回退 |
| UI 设置 | 优先 `live-evidence/*.json` 的 `data-parameter-id`/文案；否则用规范“参数与选项”表 |
| 截图 | 预留 `live-evidence/<slug>.png`；当前 Onshape 会话过期，截图待登录后采集 |
| 检查 | `check-ui-detail.cjs` 接入 `check-all`（10 子检查） |

**结论**：v1.19 冻结。每个 UI 功能都有独立详解；截图需登录 Onshape 后补采。

## 23. v1.20 feature 级 Target 改名（2026-12-01）

| 项 | 结果 |
|---|---|
| 改名 | 40 个 `*Target` → Onshape feature 函数名（mirror/rib/frame/sheetMetal*/tag/queryVariable 等） |
| 保留 | 23 个确认无同名函数的 `*Target`（SketchSlotTarget、ConicTarget、TrimTarget 等） |
| 假阳性 | `IntersectionTarget` 保留：FsDoc `intersection` 是数学函数，不是草图交线工具 |
| 规范 | 接口声明、摘要表、附录 G.2、UI 映射/详解同步 |
| 审计 | `check-names` 加载 `feature-target-renames.json`，旧名回退会被拦截 |
| 检查 | `check-all` 10 子检查全绿 |

**结论**：v1.20 冻结。有 Onshape 同名函数的接口不再使用 `*Target` 命名。

## 24. v1.21 其余 op/sk 字段对齐（2026-12-02）

| 项 | 结果 |
|---|---|
| 新增附录 | 附录 I.5 补齐 20 个 `op*` + 2 个 `sk*` 的逐字段对齐表 |
| 范围 | 不建 Part Studio 目标条款的内部/工具链函数（I.3/I.4 所列），仅补 FsDoc `definition` / `value` 字段对齐 |
| 覆盖 | op 55/55、sk 15/15，合计 70/70 逐字段对齐 |
| 生成器 | `_local-dev/onshape-spec/build-op-sk-alignment.cjs`（支持 `--check`） |
| 说明 | `opModifyCompositePart` 已在 Composite Part 条款的对齐表中，不重复列入 I.5 |
| 检查 | `check-all` 10 子检查全绿 |

**结论**：v1.21 冻结。所有 op/sk 函数均有可追溯的 FsDoc 字段对齐表。

## 25. v1.22 文档冲突按 Onshape 裁决（2026-12-03）

| 项 | 结果 |
|---|---|
| Symmetric | live 实测钣金拉伸端型无 Through all，Symmetric 仅 Blind → 条款改为 Blind only |
| Bend Relief depth scale | live 实测 Sheet Metal Model 与 Bend Relief 均校验 1.00–5.00；1.00–2.00 描述过期 |
| Slot 尺寸 | Onshape Help 图片 alt 明确 “links the dimensions of the slots”，单尺寸控制全部槽 → 尺寸链接 |
| Insert Image | 按 Onshape 正文与文件格式列表 → PNG/JPEG/GIF/BMP；meta description 滞后 |
| Modify Joint K Factor | 部分验证：模型默认 K 系数 UI 校验 0–1.00；Modify Joint 需钣金表格，表内范围仍标 `needs-review` |
| 条款 | 3.12.1 补 Extrude 端型/Symmetric/Relief 范围；3.12.3 补 depthScale/widthScale 范围；3.12.10 补 K 因子字段说明 |
| 证据 | `docs/reference/onshape/live-evidence/conflict-adjudication-2026-12-03/` |
| 检查 | `check-all` 10 子检查全绿 |

**结论**：v1.22 冻结。5 项冲突裁决 4 项，仅 Modify Joint K Factor 保留 `needs-review`。

## 26. feature 层 `definition` 参数证据补齐（2026-12-07）

| 项 | 结果 |
|---|---|
| 数据源 | `onshape-parity-data/documents` 下 162 个 REST `features.json(.gz)`（只读扫描） |
| 汇总 | `docs/reference/onshape/feature-rest-definitions.json`：71 个 `featureType`，记录参数 ID、出现频率、BT 参数类型与枚举观测值 |
| 覆盖 | 54 个 feature 函数中，FsDoc 展开 8 个，REST 语料补 31 个，仍缺证 15 个（mutualTrim、compositeCurve、editCurve、intersectionCurve、offsetCurveOnFace、routingCurve、tag、sheetMetalBendRelief、sheetMetalCorner、sheetMetalFormed、sheetMetalJog、sheetMetalJoint、sheetMetalLoft、sheetMetalUnfold、gusset） |
| 文档 | `ONSHAPE-FEATURE-LAYER-SPEC.md` v0.2：未展开函数追加「REST 参数证据」；明确 REST 参数含版本/兼容字段，不等同 FsDoc 或 UI 字段 |
| 生成器 | `build-feature-rest-definitions.cjs`（支持 `--check`），接入 `check-all` |
| 检查 | `check-rest-definitions.cjs` 新增；`check-all` 11 子检查全绿 |

**结论**：feature 层字段证据由「FsDoc 8/54」提升到「FsDoc + REST 39/54」；剩余 15 个需 FeatureScript 源码或 live/REST 定向采集。

## 27. v1.23 UI 截图补全与 K Factor 裁决（2026-12-07）

| 项 | 结果 |
|---|---|
| live 模型 | 临时公开文档 + 钣金模型；采集只读设置面板，不提交几何 |
| 新增截图 | 18 个钣金/框架对话框（法兰、卷边、薄片、折弯、SMJog、成型、钣金放样、制作接头、角点、折弯止裂槽、尖角倒钝、Flex PCB 起止、框架、框架修剪、角撑板、端盖、切割清单）+ 钣金表格 + 添加自定义特征面板 + 结束钣金模型状态，共 21 张 |
| 截图总数 | 52 → **73**（含 Sketch 工具栏）；仍未采集 3 个：Routing Curve、Decal、Modify Joint（原因已写入 UI 详解） |
| UI 设置 | 18 个对话框的 `data-parameter-id`、文案、默认值自动进入 UI 详解 |
| K Factor | 官方 Help `sheet_metal_joint.htm` 原文 “If K Factor is selected, enter a value between -1000 to 1.00”；模型默认 K 系数是另一字段（live 0–1.00）→ 裁决 -1000–1.00 |
| 未复测 | 表内单元格的实时校验（测试模型未生成有效折弯行）；以 Help 文本为准 |
| 文档 | 规范 v1.23；3.12.23 冲突表 5/5 `resolved`；UI 详解 v0.14 |
| 检查 | `check-all` 11 子检查全绿 |

**结论**：v1.23 冻结。5 项文档冲突全部裁决；UI 截图覆盖提升到 73/122，剩余 3 个已注明具体入口/订阅原因。
