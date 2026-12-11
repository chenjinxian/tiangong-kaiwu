# P1 AIRR Batch 1 草图域评审议程（2026-12-08）

> 状态：**Batch 1 Owner 条件批准（2026-12-08）；条件 C1–C6；不是实现授权。**
> 决定记录：`AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`；批准请求：
> `AIRR-P1-BATCH1-APPROVAL-REQUEST-2026-12-08.md`。
> 依据 Batch 0 决策：Batch 1 草图域优先；F-1 由 S7+F13/14/15 覆盖；
> F-17 确认 P2/out-of-scope。W0 全局 `reviewed=5` / `not-collected=140` /
> `accepted=0`；W0-A 70 行中 5 reviewed / 65 not-collected。
> **2026-12-08 SK-K18 后计数更新（条件批准结论不变）**：矩阵 145 行/W0-A 70
> 行/队列 143/in-scope 未采集 138/全局 `not-collected=140`。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**

---

## 1. 范围

Batch 1 审阅 11 份 AIRR：

| # | AIRR | 作用 | 关联行/证据 |
|---|---|---|---|
| 1 | `AIRR-P1A-IDENTITY-WIRING-2026-12-08` | S1 持久身份/RegionRef/TopologyRef/命名退役/迁移 | 全草图/特征；S1 |
| 2 | `AIRR-P1A-SOLVER-WORKER-2026-12-08` | S3 solver-neutral worker/core/扩展 | 全草图；S3 |
| 3 | `AIRR-P1A-SKETCH-DOMAIN-2026-12-08` | S4 父 AIRR/全家族验收 | 70 草图行；W0-A |
| 4 | `AIRR-P1A-S4-ENTITIES-2026-12-08` | 21 创建实体/conic/slot/text glyph | SK-C01..C21 |
| 5 | `AIRR-P1A-S4-CONSTRAINTS-2026-12-08` | 15 约束/推断/Quadrant/Use/Intersection | SK-K01..K18 |
| 6 | `AIRR-P1A-S4-DIMENSIONS-2026-12-08` | 10 尺寸子族/驱动从动/单位公差 | SK-D01..D10 |
| 7 | `AIRR-P1A-S4-EDIT-2026-12-08` | 10 编辑工具/参数化 relation | SK-E01..E10 |
| 8 | `AIRR-P1A-S4-DIAGNOSTICS-2026-12-08` | DOF/管理器/诊断/拖拽/accept/undo | SK-G01..G09 |
| 9 | `AIRR-P1A-S4-EXTERNAL-2026-12-08` | Use/Intersection/Pierce/externalRefs | SK-G10/K11/K17/E10 |
| 10 | `AIRR-P1A-S4-OUTPUT-2026-12-08` | Output 1.0.5/RegionId/profile/下游 | SK-G11/D7 |
| 11 | `AIRR-P1A-S4-MIGRATION-2026-12-08` | v1 双读/legacy snapshot/迁移/回滚 | SK-G11/D8 |

> S4 子域 8 份都依赖 S1/S3；S4 父 AIRR 是伞形验收，不重复实现。

---

## 2. 评审顺序（建议）

1. **S1 身份**：持久 ID/RegionRef/TopologyRef 是否足以支撑 21 实体/10 尺寸/
   Relation/Region；命名退役/迁移边界。
2. **S3 求解器**：solver-neutral core 与扩展（drag/inference/accept/diagnostics/
   performance）的批准边界；G2/G3/Intersection 能力是否足够。
3. **S4 父 AIRR**：D1–D10 验收是否覆盖 70 行；子 AIRR 边界/证据门。
4. **S4-ENTITIES → CONSTRAINTS → DIMENSIONS**：先实体，后约束，后尺寸；
   重点 conic/slot/text glyph、Intersection/Quadrant、auto-driven。
5. **S4-EDIT → DIAGNOSTICS**：参数化 relation schema、拖拽/诊断/会话 undo。
6. **S4-EXTERNAL → OUTPUT → MIGRATION**：externalRefs、Region/下游、
   legacy 双读/迁移/回滚。
7. **Batch 1 结论**：Owner 2026-12-08 条件批准（C1–C6，见决定记录）；条件未满足不进入实现。

---

## 3. 需 Owner/ARB 裁决（Batch 1 关键）

| ID | 决策 | 选项 | 建议 | 影响 |
|---|---|---|---|---|
| D-R1 | Conic/Slot 实体 | 新 kind vs 组合几何 | 建议新 kind + ADR；slot 也需 profile/Region/宽度尺寸 | 21 实体/求解/输出 |
| D-R2 | Text 字形/字体 | 自研/第三方/暂缓 | 建议独立 ADR + 字体许可；未批准前 Text gated | 实体/Region/UI |
| D-R3 | 草图阵列/镜像/变换 | relation-owned vs 独立副本 | 建议 relation-owned 实例 + 稳定 ID/skip；禁止独立副本 | S4-EDIT/输出/undo |
| D-R4 | 新尺寸过定义 | auto-driven vs 显式 accept | 建议 Onshape auto-driven + 提示/回执；既有不静默翻转 | S4-DIMENSIONS/诊断 |
| D-R11 | Intersection/Quadrant kind | 新 kind vs 自动生成/外部约束 | 建议按 S4-CONSTRAINTS 做 ADR，明确开放/闭合语义 | 约束/诊断/求解 |
| D-R12 | G2/G3 求解能力 | 现在做 vs 后置 | 建议先做 G1 + 证据，G2/G3 按 S3 能力/spike 决定 | 约束/曲面 |
| D-R13 | 迁移 snapshot GC | 保留上限 vs 压缩/GC | 建议 Owner 定上限；不无限增长（B-15-12） | 存储/冷开 |

> D-R5/D-R6/D-R7 不在 Batch 1（ports/migration 细节/ P1B 排期），按评审包
> 后续批次处理。

> **2026-12-08 已记录**：D-R1 **Conic 新 kind + Slot relation**；D-R2 **Text
> in-scope，底座提供 glyph/font provider**；D-R3 **relation-owned + 稳定实例
> ID + skip**；D-R4 **Onshape 自动 driven + 提示/回执**；D-R11
> **Intersection/Quadrant 均新 kind**；D-R12 **G1 现在，G2/G3 按能力门**；
> D-R13 **legacy snapshot 保留 + 上限 + 压缩/GC**。见
> `AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`。D-R5/D-R6/D-R7 仍按后续批次。

---

## 4. 每份 AIRR 的评审问题

### S1 身份

- RegionId/TopologyRef/命名退役的迁移是否可回滚？
- 21 实体/10 尺寸/Relation 的稳定 ID 是否全覆盖？
- 旧 v1 局部 int/area index 是否彻底 fail-closed？

### S3 求解器

- D-2026-12-08-02 只批准 core：drag/inference/accept/diagnostics/performance 是否
  在本 AIRR 中越界？
- G2/G3/Intersection/Quadrant 的求解能力/失败边界是否明确？
- worker 超时/取消/确定性/配额是否可验收？

### S4 父/实体

- 21 工具映射是否准确？Conic/Slot/Text/Control Point 的 kind/操作是否定案？
- Text 250/表达式 70/字体/字形/不可阵列镜像是否有 live 门？
- Region eligibility/closed/profile 规则是否覆盖 text/conic/slot？

### S4 约束/尺寸

- 15 约束选择输入/glyph/快捷键是否 1:1？Intersection/Quadrant 归属？
- 自动推断 provenance/Shift/客户端 vs 服务端是否明确？
- 10 子族/驱动从动/单位公差/负值/表达式/放置是否全覆盖？
- auto-driven 与 shared “不静默翻转”的边界/回执/审计？

### S4 编辑/诊断

- 参数化 relation 的 instancing/skip/删除/改 count/下游引用是否定案？
- Pattern/Mirror/Transform 的约束/尺寸复制规则是否有 live 门？
- DOF/管理器/Profile inspector/冲突/拖拽/accept/会话 undo 的验收是否可执行？

### S4 外部/输出/迁移

- silhouette/Intersection/Pierce 的 live 语义/失败是否可采？
- Output 1.0.5/RegionId/下游门/no fallback 是否与 S1/S2 对齐？
- v1 双读/legacy snapshot/映射/未解析/旧 fixture/回滚是否可验收？

---

## 5. 证据门

- Batch 1 AIRR 可“批准/条件批准”，但实现仍需对应 W0 行 `accepted`。
- 当前 W0-A 70 行中 5 `reviewed` / 65 `not-collected`；Session 1 的 5 行
  （Conic/Text/Normal/Curvature/Flow）仅 Owner reviewed、无第二人复核，
  **不是 accepted**；accepted=0。
- 未 accepted 的行不得标 `F`；不得以 Help/FreeCAD/内部惯例补洞。
- **2026-12-08 Owner C1 豁免**：仅 SK-C13/C20/K10/K14/K15；C1 调整为
  reviewed + Owner 一般行为/operator trace；不升 accepted/F；C2–C6 继续适用。
  见 `AIRR-P1-BATCH1-C1-WAIVER-2026-12-08.md`。
- 建议：Batch 1 评审与 W0-A Session 1 并行；AIRR 批准不等于证据通过。

---

## 6. 退出标准

Batch 1 结束需产出：

1. 每份 AIRR 的决定（批准/条件批准/拒绝）与条件。
2. D-R1/D-R2/D-R3/D-R4/D-R11/D-R12/D-R13 的裁决。
3. 需新起草/修改的 AIRR 清单（例如 F-1 不单列；Conic/Slot ADR 待起草）。
4. W0-A 首批证据回收计划/负责人。
5. Batch 1 已条件批准（C1–C6），条件未满足前不进入实现；其余未批准项保持 Draft。

---

## 7. 签字模板

| AIRR/组 | 决定 | 条件/修改项 | 签字人 | 日期 |
|---|---|---|---|---|
| S1 | 条件批准 | C1–C6 | Owner（交互会话，电子记录） | 2026-12-08 |
| S3 | 条件批准 | C1–C6 | Owner（交互会话，电子记录） | 2026-12-08 |
| S4 父 | 条件批准 | C1–C6 | Owner（交互会话，电子记录） | 2026-12-08 |
| S4-ENTITIES | 条件批准 | C1–C6 | Owner（交互会话，电子记录） | 2026-12-08 |
| S4-CONSTRAINTS | 条件批准 | C1–C6 | Owner（交互会话，电子记录） | 2026-12-08 |
| S4-DIMENSIONS | 条件批准 | C1–C6 | Owner（交互会话，电子记录） | 2026-12-08 |
| S4-EDIT | 条件批准 | C1–C6 | Owner（交互会话，电子记录） | 2026-12-08 |
| S4-DIAGNOSTICS | 条件批准 | C1–C6 | Owner（交互会话，电子记录） | 2026-12-08 |
| S4-EXTERNAL | 条件批准 | C1–C6 | Owner（交互会话，电子记录） | 2026-12-08 |
| S4-OUTPUT | 条件批准 | C1–C6 | Owner（交互会话，电子记录） | 2026-12-08 |
| S4-MIGRATION | 条件批准 | C1–C6 | Owner（交互会话，电子记录） | 2026-12-08 |

> 已由 Owner 2026-12-08 条件批准（C1–C6）；决定记录：
> `AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`。条件未满足前不进入实现；
> 本表不改变 W0 证据、能力账本或 Gate/Stage/release。

---

## 8. 不宣称

- 不宣称 Batch 1 已无条件批准/已实现；Owner 2026-12-08 仅为条件批准（C1–C6），不是实现授权。
- 不宣称草图形状/约束/尺寸/编辑/诊断/外部/输出/迁移完成。
- 不宣称 W0-A 已采集/已接受；Session 1 仅 5 行 reviewed、0 accepted，已知缺口未闭。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
