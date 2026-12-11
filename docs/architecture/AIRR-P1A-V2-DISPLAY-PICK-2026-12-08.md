# AIRR — P1-A v2 草图显示与拾取（design nominal，默认 off）

- 标题：P1-A v2 曲线/顶点/约束 glyph/尺寸显示与拾取（严格 v2 design；不得回退
  v1 DTO）
- 日期：2026-12-08
- Owner：chenjinxian（审批状态：**Approved (conditional) / Pending conditions；
  Owner 2026-12-08**；决定记录：`AIRR-P1A-V2-DISPLAY-PICK-OWNER-APPROVAL-2026-12-08.md`）
- 关联需求：V2-B01（`V2-ONLY-EXECUTION-PLAN-2026-12-08.md`）
- 关联计划：`V2-DISPLAY-PICK-PLAN-2026-12-08.md`；
  `PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md`（C13-W1/K10-V2 前置）
- 关联矩阵行：`SK-C01..C21`（显示/拾取）、`SK-K01..K18`（glyph 只读）、
  `SK-G01..G11`（诊断/Region 后续）；C13 行优先
- 影响仓：`luban-cad/apps/web`、`luban-cad/packages/viewer`；
  shared 契约预期不改；私有 backend 不改（solved/Region 显示需另立 RPC）
- 是否需要 ADR：**否（本切片不新增 shared RPC/schema）**；若后续新增
  `SketchOutput` 读 RPC、solved/Region 显示或选择 kind 进入 shared 契约，另立 ADR
- Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0。**

---

## 0. 决策与边界

1. **v2-only**：显示/拾取只消费严格 `getSketchDesign` 返回的
   `SketchDefinitionV2`（design nominal + 持久 ID）。不得把 v1 `SketchDto`/
   数字 id/坐标反推用于 v2 显示或拾取。
2. **nominal-only**：v2 design 没有 solved 坐标/DOF/Region；显示必须标记
   `designNominal`，不得用 under/over/error 颜色或伪 Region。
3. **不注册工具、不翻能力**：`sketchConic`/`sketchNormal` 保持 `gated`；本切片
   只做显示/拾取，不做写工具/提交。
4. **fitSpline 不画假曲线**：K02 未定前只显示 fit point 顶点，不用折线/三次
   Bezier 近似。
5. **默认 off**：legacy 路径逐字不变；v2 路径仅在 shadow/enforce 且设计读成功时
   启用；off 不读取 design（除现有只读摘要行为）。
6. **不新增第二套选择/undo/预览权威**：选择仍以 `store.canvas.selection` 为
   唯一权威；v2 ID 不投影到 `connection.selectionSet`。

---

## 1. 目标与可观察验收

### 1.1 用户问题

v2 设计读面当前只有实体/约束计数摘要；曲线/顶点/glyph/拾取仍只走 v1 DTO。C13
开放 wire 已实现但 UI 不可见，K10 v2 也无法做工具输入。本 AIRR 建立 v2 显示/
拾取前置，使后续 C13-W1/K10-V2 工具能消费稳定 `lbid_` 身份。

### 1.2 验收（S0/S1/S2）

| # | 验收 | 证据 |
|---|---|---|
| B01-A1 | v2 design read 不再以 legacy `getSketch` 成功为前提；v2 ready 不发布 legacy `activeSketch`/`projection` | E1/E2 + 组件测试 |
| B01-A2 | v2 active 时 v1 picker/annotations/dimension editor 不挂载/不处理 v2 行 | E1/E2 |
| B01-A3 | S1 显示 line/circle/arc/conic 曲线 + 顶点（nominal）；conic 用 shared `sampleConic`；`fitSpline` 只显示 fit point 顶点 | E1/E2 + 视觉快照（可选） |
| B01-A4 | S2 拾取曲线/顶点/约束返回稳定 `lbid_` ID；选择权威仍为 `store.canvas.selection`；不写模型/不调用 `applyUpdate` | E1/E2 |
| B01-A5 | `PersistentRef` 投影仅对 `sketchEntity`/`sketchVertex`（复用 viewer adapter）；constraint 只读 stable ID | E1/E2 |
| B01-A6 | off/legacy 路径逐字不变；v2 失败/未知 kind 稳定 fail-closed，不伪显示 | E1/E2/E5 |
| B01-A7 | 真栈显示/拾取（真实 web+MS+iModel）通过后才可宣称 B01 完成 | E2/E5 |

---

## 2. 范围与非目标

### 2.1 本切片

- S0：v2-first 读面（design 独立尝试；v2 ready 不发布 v1 DTO）。
- S1：line/circle/arc/conic 曲线 + 顶点 nominal 显示；`designNominal` 样式。
- S2：曲线/顶点/约束拾取 → 稳定 ID → 选择权威 → `PersistentRef` 投影。
- 约束 glyph/尺寸只读显示：仅作为后续切片，优先保证 display/pick 数据流。

### 2.2 非目标

- 不显示 solved 坐标/DOF/冲突/Region；公共 RPC 无 `SketchOutput` 读方法，需另立
  additive RPC + ADR/CCB。
- 不实现 C13 W1/K10 工具/提交；不调用 `applyV2Edit`/`applyUpdate`。
- 不画 fitSpline/bezier/ellipse/ellipticalArc 等未决曲线（fitSpline 等 K02；
  其余按实施顺序另评）。
- 不改 shared DTO/RPC/版本/freeze/bundle；不改 capability/ribbon/工具注册。
- 不做 v1 退役；v1 legacy 显示/拾取保留。

---

## 3. 复用矩阵

| 能力 | 复用 | 结论 |
|---|---|---|
| v2 design 读 | `getSketchDesign` + shared 严格 parser | 唯一设计事实；不新增 RPC |
| conic 采样 | shared `sampleConic` | 确定性 65 点；不得自造近似 |
| 曲线/顶点装饰 | viewer `SketchCurvesDecoration` | 复用显示；新增 nominal 模式/string id |
| 约束 glyph/尺寸装饰 | viewer glyph/dimension decorations | 复用锚点；只读 stable ID |
| 选择权威 | web `store.canvas.selection` + `selection-authority.ts` | 唯一权威；v2 不投影 selectionSet |
| PersistentRef 投影 | viewer `modeling-selection-adapter.mapSelectionRef` | 复用 stable sketchEntity/sketchVertex |
| v1 显示/拾取 | `sketch-curves.ts`/`sketch-entity-picker.ts` | 仅 legacy；v2 active 时关闭 |
| 伪显示替代 | 无 | 禁止折线/v1 DTO/坐标反推 |

---

## 4. 数据流与失败语义

1. `getSketchDesign` → 严格解析 `SketchDefinitionV2` → `v2Design`（design only）。
2. `sketch-v2-display.ts`（新，纯函数）把实体/顶点/约束映射为世界曲线/锚点/
   glyph 输入；conic 用 `sampleConic`；fitSpline 只出 fit point 顶点。
3. viewer 装饰器以 `designNominal` 模式绘制；无 solve 状态着色。
4. `sketch-v2-pick.ts` 命中曲线/顶点，返回 `lbid_` stable ID；选择写入
   `store.canvas.selection`；`sketchEntity`/`sketchVertex` 经 adapter 投影
   `PersistentRef`。
5. 失败：未知 kind/非有限几何/ID 不匹配/设计读失败 → fail-closed，不显示伪几何，
   不写模型，不 fallback v1。

**禁止**：v1 DTO 进入 v2 显示/拾取；数字 id；数组下标/坐标反推；用折线/三次
曲线冒充 fitSpline；把 nominal 标成 solved；伪 Region。

---

## 5. 测试与证据

- E0：strict parser/ID/失败语义单测；无契约变更。
- E1：web 纯函数/组件测试（S0/S1/S2）、viewer 装饰器/选择 adapter 测试。
- E2：隔离真栈（web+MS+iModel）显示/拾取：v2 conic/line/circle/arc 可见/可拾取；
  v1 不挂载；无写事务。
- E5：失败/未知 kind/设计读失败零显示、零写；off/legacy 回归。
- 视觉：`designNominal` 样式/ID 高亮；不得以 jsdom-only 宣称完成。
- 性能：本切片仅小草图；大草图另测。

---

## 6. 跨仓/版本/回滚

- 跨仓：仅 web/viewer；shared/backend 不改；若新增 `SketchOutput` 读 RPC 另立 ADR。
- 版本：本切片不 bump RPC/interfaceVersion；不改 freeze/bundle。
- 回滚：默认 off + 单一提交回退；legacy 路径不依赖新代码；v2 显示/拾取可整体关闭。
- 风险：v1 DTO 泄漏、nominal 误读、选择 ID 不稳定、fitSpline 伪曲线。

---

## 7. 批准条件与门禁

- Owner/ARB 批准本 AIRR；实现默认 off；真栈显示/拾取证据后才可宣称 B01 完成。
- 不改变 C13/K10 的 gate/证据；不宣称 full/1:1/release。
- 若本文与 `V2-DISPLAY-PICK-PLAN` 冲突，以更新后的审计事实为准并修订本文。

---

## 8. 签字

| 决定 | 范围 | 条件 | 签字人 | 日期 |
|---|---|---|---|---|
| 条件批准 | V2-B01 S0/S1/S2 | default off；no v1 DTO；nominal-only；no tools/capability；true-stack 后完成 | Owner（交互会话） | 2026-12-08 |

---

## 9. 不宣称

- 不宣称 v2 显示/拾取已实现或可用；本 AIRR 未批准。
- 不宣称 solved/Region/DOF/C13-W1/K10 完成。
- 不改变 G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 accepted=0。
