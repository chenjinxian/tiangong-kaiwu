# AIRR-P1A V2 显示/拾取 Owner 条件批准（2026-12-08）

> 状态：**Owner 电子决定记录；条件批准（conditional approval），不是实现完成、
> 不是 W0 accepted、不是能力 full、不是 Gate/Stage/release 变更。**
> 决定方式：Owner 在交互会话中选择“条件批准（推荐）”。
> 依据：`AIRR-P1A-V2-DISPLAY-PICK-2026-12-08.md`、
> `V2-DISPLAY-PICK-PLAN-2026-12-08.md`、`OWNER-DIRECTIVE-V2-ONLY-2026-12-08.md`。

---

## 1. 决定

`V2-B01`（S0/S1/S2）条件批准进入实现：

| 范围 | 允许 | 条件 |
|---|---|---|
| S0 | v2-first 读面；v2 design 独立于 legacy `getSketch` 成功；v2 ready 不发布 v1 DTO | 默认 off；legacy 路径逐字不变 |
| S1 | line/circle/arc/conic 曲线 + 顶点 nominal 显示；conic 用 shared `sampleConic` | `designNominal`；fitSpline 只显示 fit point 顶点，不画假曲线 |
| S2 | 曲线/顶点/约束拾取 → 稳定 `lbid_`；`store.canvas.selection` 唯一权威；entity/vertex `PersistentRef` | 不写模型；constraint 只读 stable ID；不投影 selectionSet |

**硬条件**：
1. 不注册工具、不翻 capability/ribbon；`sketchConic`/`sketchNormal` 仍 gated。
2. 不把 v1 DTO/数字 id/坐标反推用于 v2 显示/拾取。
3. 不显示 solved/Region/DOF；不新增 `SketchOutput` 读 RPC（另立 ADR）。
4. fitSpline/bezier/ellipse 等未决曲线不画假近似（fitSpline 等 K02）。
5. 真栈显示/拾取证据后才可宣称 B01 完成；未通过保持默认 off。
6. shared/backend/version/freeze/bundle 不改；若需新增 RPC/契约，另立 ADR/CCB。
7. 不宣称 C13-W1/K10/Region/full/release；Gate 不变。

---

## 2. 签字

| 决定 | 范围 | 条件 | 签字人 | 日期 |
|---|---|---|---|---|
| 条件批准 | V2-B01 S0/S1/S2 | 默认 off；nominal-only；no v1 DTO；no tools/capability；true-stack 后完成 | Owner（交互会话，电子记录） | 2026-12-08 |

---

## 3. 不宣称

- 不宣称 v2 显示/拾取已实现或可用。
- 不宣称 solved/Region/DOF/C13-W1/K10 完成。
- 不改变 G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 accepted=0。
