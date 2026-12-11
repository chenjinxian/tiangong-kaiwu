# Onshape 1:1 证据采集计划（2026-12-08）

> 状态：**Proposed planning；不是 Gate、不是冻结、不是实现授权。**
> 依据：Owner 2026-12-08 选定 Phase 1 两环（A），并明确 **所有功能与 UI 交互
> 对照 Onshape 1:1 实现；FreeCAD 只是实现参考，不是规范源**。
> 矩阵：`docs/architecture/PHASE-1-ONSHAPE-PARITY-MATRIX-2026-12-08.md`；
> 机器可读：`docs/parity/phase1-parity-matrix.json`（145 行）。
> 公私边界：原始 live 截图/DOM/DXF/逐 body oracle 留在私有仓；本文件只写
> 公共可公开的采集规则、证据类型、状态与脱敏指针格式。

---

## 1. 目的

把“Onshape 1:1”从口头原则变成**可采集、可复核、可拒绝**的证据：

1. 每一矩阵行在开工前有 Onshape live 证据（或显式 `blocked-evidence`）。
2. UI/交互/默认值/禁用态/失败恢复逐项对齐，不以 FreeCAD 或内部惯例补洞。
3. 功能行为的验收 oracle 来自 Onshape live / Help 补充 / 示例质量属性。
4. 证据状态可追踪：`not-collected → captured → reviewed → accepted`。
5. 没有 `accepted` 证据的行，不得标 `F`（full）。

---

## 2. 规范源优先级

| 优先级 | 来源 | 用途 |
|---:|---|---|
| 1 | **Onshape live**（真实浏览器 UI、DOM、行为、错误、质量属性） | 唯一规范源；冲突时以此为准 |
| 2 | Onshape Help / 527 主题语料 | live 不可采集时的补充；不得覆盖 live |
| 3 | Onshape 示例 / 导出（STEP/DXF/质量属性） | 几何/行为 oracle 的补充 |
| 4 | FreeCAD | **仅实现参考**：算法/数据结构/工程模式；不作规范 |
| 5 | 内部惯例 | 仅在不与上述冲突时使用 |

> 规则：FreeCAD 与 Onshape 在默认值/字段顺序/禁用态/错误/交互上冲突时，**以
> Onshape 为准**；FreeCAD 的差异是缺陷。任何“FreeCAD 也这样”的理由不成立。

---

## 3. 证据类型与编码

| 码 | 类型 | 内容 | 典型用途 |
|---|---|---|---|
| `OS-UI` | UI 结构 | DOM/可访问性树/截图/菜单结构/字段顺序/标签/图标 | 入口、对话框、树、工具条 |
| `OS-DEF` | 默认/状态 | 默认值/单位/单复选/禁用/隐藏/只读/条件显示 | 对话框/工具设置 |
| `OS-BEH` | 交互行为 | 点击/键盘/选择顺序/拖拽/预览/吸附/推断/树操作 trace | 全交互 |
| `OS-ERR` | 失败/恢复 | 非法输入/冲突/冗余/失败提示/撤销/重做/HITL | 失败语义 |
| `OS-GEO` | 几何 oracle | 体积/质心/bbox/实体数/面边数/草图 DOF/状态/导出 | 特征/草图结果 |
| `OS-PERF` | 性能 | 大草图/多特征的操作时延（可采集时） | E6 |
| `XJ-E` | 玄镜证据 | 契约/单测/StandaloneDb/真栈/失败/冷开 | E0–E5；不是 Onshape 规范 |

> Onshape 证据码以 `OS-` 开头；玄镜证据码以 `XJ-E` 开头。矩阵 JSON 的
> `onshapeEvidence.types` 只放 `OS-*`；`evidence` 字段保留 E0–E6 的验收等级。

---

## 4. 证据状态生命周期

| 状态 | 含义 | 进入条件 |
|---|---|---|
| `not-collected` | 未采集 | 初始状态 |
| `captured` | 已采集原始证据 | 私有仓有 DOM/截图/行为 trace/oracle，公共 JSON 有脱敏指针 |
| `reviewed` | 已复核 | 第二人复核字段/默认值/禁用态/交互/错误语义 |
| `accepted` | 可作为验收 oracle | 复核通过 + 与矩阵行/验收等级绑定 |
| `blocked-evidence` | 无法采集 | 登记原因/重试/替代；不得用 Help/FreeCAD 补洞 |
| `superseded` | 已过期 | Onshape 版本/行为变化；必须指向新证据 ID，不得沿用 |

规则：

- 只有 `accepted` 可用于 `F` 判定；`captured/reviewed` 只能用于设计与实现参考。
- `blocked-evidence` 必须登记原因（权限/限流/移动端限制/文档缺失）与替代证据；
  **不得用 FreeCAD 默认值/行为补洞**。
- 证据与矩阵行 ID 一一绑定；一个行可有多条证据（例如 Extrude 的多个端条件）。

---

## 5. 证据 ID 与指针格式

- 私有原始证据 ID：`OS-LIVE-<rowId>-<NN>`，例如 `OS-LIVE-F-2-01-03`。
- 公共 JSON 指针：`onshapeEvidence.pointer` 只放**脱敏 ID**，不放私有路径/
  账号/原始截图；例如 `"OS-LIVE-F-2-01-03"`。
- `onshapeEvidence.types`：如 `["OS-UI","OS-DEF","OS-BEH","OS-GEO"]`。
- 私有仓按 `<rowId>/<evidenceId>/` 存储原始 DOM/截图/trace/oracle；公共仓只存
  脱敏摘要与指针（见 `docs/parity/README.md` 公私边界）。
- 证据摘要可写在本文件的“采集记录”表或私有仓；公共仓不得出现原始 DOM/截图。

---

## 6. 采集协议（逐行）

1. **映射**：从矩阵取行 ID → Onshape 页面/工具/特征；确认优先级（P1A 先）。
2. **前置**：固定文档、单位、body 状态、选择状态、用户权限；记录版本/环境。
3. **脚本化步骤**：按“入口→默认态→选项→预览→提交/取消→失败→undo/redo→
   树/持久化”执行；每一步截图/DOM/trace。
4. **默认/禁用**：记录所有字段默认值、单位、单选/复选、禁用/隐藏/只读、
   条件显示、菜单项顺序。
5. **行为 oracle**：记录选择顺序、吸附/推断、预览颜色/透明、拖拽、HITL、
   错误文案/弹窗、撤销粒度、树状态。
6. **几何 oracle**：记录体积/质心/bbox/实体数/面边数/草图 DOF/状态；必要时
   导出 DXF/STEP/STL（私有仓）。
7. **复核**：第二人按矩阵行逐项核对；记录 `reviewed`；与 Onshape Help 冲突时
   以 live 为准并标注。
8. **入库**：私有仓存原始证据；公共 JSON 填 `onshapeEvidence`（status/pointer/
   types）与 `acceptanceStatus`；运行 verify 脚本。
9. **变更**：Onshape 版本/行为变化时，旧证据标记 `superseded`，重新采集；不得
   静默沿用过期证据。

---

## 7. 按家族的采集要求

> 行数来自 `phase1-parity-matrix.json`（145 行；P1A 124、P1B 20、P2 2）。

| 家族 | 行数 | 必采证据 | 最小样本/行 | 优先级 |
|---|---:|---|---|---|
| 草图创建实体 | 21 | `OS-UI`/`OS-DEF`/`OS-BEH`/`OS-GEO` | 基本创建 + 取消 + 编辑/重进；新实体类型加 2 个边界（退化/失败） | P1A 最前 |
| 草图编辑工具 | 10 | `OS-UI`/`OS-BEH`/`OS-ERR`/`OS-GEO` | 正常 + 边界（不可选/退化）+ undo | P1A |
| 草图约束 | 18 | `OS-UI`/`OS-DEF`/`OS-BEH`/`OS-ERR` | 合法选择 + 非法选择 + 欠/全/过状态；glyph/管理器 | P1A |
| 草图尺寸 | 10 | `OS-UI`/`OS-DEF`/`OS-BEH`/`OS-ERR`/`OS-GEO` | 驱动/从动 + 单位/负值/表达式 + 放置 | P1A |
| 草图诊断/生命周期 | 11 | `OS-UI`/`OS-BEH`/`OS-ERR` | DOF 颜色/约束管理器/Profile inspector/冲突/冗余/拖拽/推断/accept-as-driven | P1A |
| 核心实体特征 | 53 | `OS-UI`/`OS-DEF`/`OS-BEH`/`OS-ERR`/`OS-GEO` | 每个特征至少 1 个主路径 + 1 个失败/边界；按模式矩阵补分支 | P1A（1C 行 P1B） |
| 特征树/历史 | 12 | `OS-UI`/`OS-BEH`/`OS-ERR`/`OS-GEO` | insert/delete/reorder/rollback/suppress/Final/undo 各一条 trace | P1A |
| UI 框架 | 10 | `OS-UI`/`OS-DEF`/`OS-BEH`/`OS-ERR` | 入口/菜单/快捷键/选择/预览/HITL/i18n 的逐项快照 | P1A |

### 7.1 草图创建（21 行）

- 每个工具采集：工具激活态、光标提示、默认构造模式、预览、点击序列、完成后
  约束/尺寸自动生成（如矩形 H/V）、取消、重新编辑、删除。
- 重点：椭圆/椭圆弧/conic/文本/控制点/槽的 Onshape 选择序列与失败提示；conic/
  文本的求解/轮廓行为必须有 live 证据（FreeCAD 无）。
- 几何 oracle：生成实体的坐标/半径/角度/DOF；必要时导出 DXF（私有仓）。

### 7.2 草图编辑（10 行）

- Trim/Extend/Split/Offset/Fillet/Chamfer/Mirror/Pattern/Transform/Use：
  选择顺序、可接受/拒绝的实体类型、边界情况、预览、undo。
- 重点：Pattern/Transform 的“参数化关系”行为（Onshape 是否有实例关系/可编辑），
  不得用 FreeCAD 的“独立副本”当规范。
- 重点：Use/Project 的边/面/端点选择、投影失败/更新行为。

### 7.3 约束与尺寸（18 + 10 行）

- 每个约束：可选实体/点/轴/外部引用、选择顺序、glyph 位置、冲突/冗余提示、
  驱动/从动、删除/重解后的行为。
- normal/curvature/flow/intersection/quadrant/accept-as-driven：**必须 live 采集**，
  因为 FreeCAD 没有或不等价。
- 尺寸：9 类族的拾取序列、值输入（单位/负值/表达式）、放置、驱动/从动切换、
  过定义自动转从动、公差/精度（若 UI 暴露）。

### 7.4 特征（53 行）

- 每个特征：入口、对话框字段顺序/默认值/单位/禁用态、创建类型/结果操作/端条件/
  第二方向/薄壁/merge scope、预览、OK/Cancel、错误/失败恢复、树行/名称/status、
  质量属性/body 数、undo/重做、持久化/冷开。
- 按矩阵行的模式矩阵补分支：不能只采一个默认路径。
- 1C 行（曲面/曲线、钣金/框架、MBD/材料、配置、派生/复合、Wrap/Emboss/Decal、
  External Thread）在 P1B 采集；但外部引用/配置/派生的**UI 入口与禁用态**可在
  P1A 先采，用于“诚实 gated”与后续设计。
- 几何 oracle：体积/质心/bbox/实体数/面边数；必要时 Onshape 质量属性页/导出。

### 7.5 特征树/历史（12 行）

- 插入/删除/重排/回滚/Final/抑制/取消抑制/依赖查看/失败状态/变量行/配置行/
  undo 的 live trace。
- 重点：依赖守卫的禁用条件、Tip 之后特征的显示/计算、抑制级联、回滚后编辑的
  行为、一组操作的 undo 粒度。

### 7.6 UI 框架（10 行）

- Ribbon/工具条/菜单/上下文菜单/快捷键/选择过滤器/预览/HITL/任务面板的逐项
  快照；字段顺序/默认值/禁用态；i18n 文案（以 Onshape 语言/区域设置为准）。
- “全部 UI”以逐行 `OS-UI`/`OS-DEF`/`OS-BEH` 证据为准；不以 FreeCAD 的 Qt UI
  或内部设计替代。

---

> 逐行 checklist：`docs/parity/ONSHAPE-1TO1-W0A-SKETCH-CHECKLIST-2026-12-08.md`
> （草图 70 行）与 `docs/parity/ONSHAPE-1TO1-W0B-FEATURE-CHECKLIST-2026-12-08.md`
> （特征 53 行）；执行队列 `ONSHAPE-1TO1-W0-QUEUE-2026-12-08.md`；runbook
> `ONSHAPE-1TO1-W0-EXECUTION-RUNBOOK-2026-12-08.md`；证据记录 schema
> `onshape-evidence-record.schema.json`。均由矩阵 JSON/私有记录驱动，不创建证据。

## 8. 采集顺序与优先级

1. **W0-A（P1A 草图）**：21 创建 + 10 编辑 + 18 约束 + 10 尺寸 + 11 诊断。
2. **W0-B（P1A 核心特征）**：53 特征行中的 **P1A 34 行**主路径 + 失败/边界；
   P1B 17 行在 W1 采集，P2/out-of-scope 2 行不采集（以矩阵/队列为准）。
3. **W0-C（P1A 树/UI）**：12 树行 + 10 UI 框架行。
4. **W1（P1B 1C/配置）**：曲面/曲线 2 行、钣金/框架 3 行、MBD/材料/表格 3 行、
   配置 1 行、派生/复合/查询 4 行、Wrap/Emboss/Decal 3 行、External Thread 1 行。
5. **W2（P2）**：装配/工程图/PDM/FeatureScript 等，另行立项。

> “全部草图/约束/特征完成”前，对应家族的所有行必须有 `accepted` 证据；部分
> 采集只能支撑 partial，不得标 `F`。

---

## 9. 复核与验收

- **复核人**：至少第二人（Owner/ARB 指定）；同一人采集+复核需登记风险。
- **验收绑定**：矩阵行 `onshapeEvidence.status=accepted` 且 `acceptanceStatus=passed`
  才可进入 `F` 评审；`F` 还需 XJ E0–E5（E4 几何、E3 UI/行为）。
- **冲突**：Onshape live vs Help/FreeCAD/内部惯例 → live 优先；记录冲突与裁决。
- **过期**：Onshape 版本/行为变化 → 旧证据 `superseded`，重采；不得沿用。
- **审计**：证据 ID、采集时间、环境、复核人、变更记录（私有仓）；公共 JSON
  只留脱敏指针/状态。

---

## 10. 证据状态与 JSON 更新流程

1. 私有仓采集 → 记录 `OS-LIVE-<rowId>-<NN>`。
2. 在 `docs/parity/phase1-parity-matrix.json` 对应行更新：
   ```json
   "onshapeEvidence": {
     "status": "accepted",
     "pointer": "OS-LIVE-F-2-01-03",
     "types": ["OS-UI", "OS-DEF", "OS-BEH", "OS-GEO"]
   },
   "acceptanceStatus": "passed"
   ```
3. 若重建 JSON（`node scripts/parity/build-phase1-parity-matrix.mjs`），
   `onshapeEvidence`/`acceptanceStatus`/`notes` 会按行 ID 保留；不会丢失。
4. 运行 `node scripts/parity/verify-phase1-parity-matrix.mjs`：
   - 145 行、各家族计数、ID 唯一、状态/证据/prereq 枚举、sourceHash 一致；
   - `accepted` 行必须有 pointer；`acceptanceStatus` 合法。
5. 公共仓不得出现原始 DOM/截图/账号/私有路径；只放脱敏指针与摘要。

---

## 11. 工具与现有资产

- 现有规则：`docs/ONSHAPE-LIVE-REPLICATION.md`（可编辑副本、DXF、corpus 还原、
  边/面/孔/壳选择器、冷重开等）。
- 现有私有语料：`onshape-parity-data`（features/sketches/massproperties、
  tri-state registry、live copies）——公共仓只引用类别，不复制路径/数据。
- 现有公共 runner/测试：`luban-cad/apps/web/e2e/examples/live/*`、
  `scripts/parity/run-batch.mjs`、`public-catalog` 管线。
- 本计划不新增私有采集脚本到公共仓；如需自动化，先在私有仓实现并脱敏说明。
- 公共执行/校验命令：
  ```bash
  node scripts/parity/build-onshape-w0-queue.mjs
  node scripts/parity/verify-onshape-evidence.mjs
  node scripts/parity/verify-phase1-parity-matrix.mjs
  ```
  队列脚本只列任务，不写证据；`verify-onshape-evidence` 校验状态/指针/类型/
  blocked/superseded/私有路径泄漏。

---

## 12. 阻止项与例外

| 情况 | 处理 |
|---|---|
| live 权限/限流/会话失效 | 登记 `blocked-evidence`（原因/重试/替代）；不得用 FreeCAD 补 |
| 移动端-only 行为 | 记录平台限制；桌面 live 证据优先；标注差异 |
| Onshape Help 与 live 冲突 | live 优先；记录冲突与裁决 |
| 无法导出质量属性 | 用 Onshape 质量属性页/截图/可信计算；标注证据等级 |
| 证据涉及客户数据/私有文档 | 脱敏/合成等价文档；原始证据留私有仓 |

---

## 13. 不宣称

- 初始状态均为 `not-collected`。截至 2026-12-08 Session 1：**5 行 reviewed**
  （SK-C13/C20/K10/K14/K15，Owner 确认、无第二人复核）、**0 accepted**、其余
  140 行 `not-collected`；详见
  `ONSHAPE-1TO1-W0A-SESSION-1-RESULTS-2026-12-08.md`。
- 本计划不宣称任何行已实现/已 full；reviewed 不等于 accepted。
- 不宣称 Onshape 全量已覆盖、Phase 1 已完成、FreeCAD 架构可直接复用。
- 不把 FreeCAD 的 UI/默认/行为当作 Onshape 证据。
- 不改变 G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release。
