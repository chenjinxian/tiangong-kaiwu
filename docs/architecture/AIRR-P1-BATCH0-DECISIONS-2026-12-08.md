# P1 AIRR Batch 0 决策记录（2026-12-08）

> 状态：**Owner 会话决策记录；不是 AIRR 批准、不是实现授权、不是证据。**
> 记录 2026-12-08 会话中对评审包 Batch 0 问题的回答。AIRR 仍全部
> **Draft / Pending**；本记录只解除“范围/证据访问/覆盖方式”的规划分叉，
> 不改变 W0 证据状态、能力账本或 Gate。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**
> **2026-12-08 SK-K18 后计数更新（决定不变）**：矩阵 145 行（21 创建/10 编辑/
> 18 约束/10 尺寸/11 诊断/53 特征/12 树/10 UI）；W0-A 70 行（5 reviewed /
> 65 not-collected）；队列 143（未 accepted）；in-scope 未采集 138；全局
> `reviewed=5` / `not-collected=140` / `accepted=0`。本记录的历史决定文本
> （含当时“142 行”口径）保持原样；以上为当前计数。

---

## 1. 决策

| ID | 问题 | 决定 | 影响 |
|---|---|---|---|
| D-R8 | 是否具备 Onshape live 访问与私有证据通道 | **有，可执行 W0** | 按 W0-A → W0-B → W0-C 执行 142 行；公共仓只更新脱敏状态/指针；原始证据留私有通道 |
| D-R9 | F-17/F-9-06 FeatureScript/Custom Features | **确认 P2 / out-of-scope** | Phase 1 不实现 Feature Studio/Custom Features/Custom Tables；不占位；未知自定义特征/表 fail-closed |
| D-R10 | F-1 特征入口框架覆盖 | **S7 UI Framework + F-13/14/15 覆盖** | 不单列 Feature Entry AIRR；F-1 仍需 W0-C live 证据 |
| Batch 优先 | Batch 0 后先评审哪批 | **Batch 1 草图域** | 先审 S1/S3/S4 父 + 8 子域；对应 W0-A |

---

## 2. 未决项（仍需 Owner/ARB）

以下 D-R1..D-R7 未在本会话决定，保持开放：

- D-R1 Conic/Slot 实体：新 kind vs 组合几何。
- D-R2 Text 字形引擎/字体许可。
- D-R3 草图阵列/镜像/变换 relation schema。
- D-R4 新尺寸过定义 auto-driven 策略。
- D-R5 Ports/multi-output 范围。
- D-R6 迁移 legacy snapshot 保留/GC。
- D-R7 P1B 排期与 gated 诚实。

> Batch 1 评审时可一并裁决 D-R1..D-R4；Batch 2 裁决 D-R5/D-R6；Batch 4 裁决
> D-R7。

---

## 3. 立即动作

1. **W0-A Session 1**：执行 `ONSHAPE-1TO1-W0A-SESSION-1-WORKSHEET-2026-12-08.md`
   的 5 行高不确定项（Conic/Text/Normal/Curvature/Flow）。
2. 采集后只更新公共矩阵的 `onshapeEvidence` 脱敏字段；原始 DOM/截图/trace/
   oracle 留私有通道。
3. 运行 `verify-onshape-evidence.mjs` / `verify-phase1-parity-matrix.mjs`；
   未复核前不得标 `accepted`。
4. Batch 1 评审在 W0-A 首批证据回收后开始；未批准 AIRR 不进入实现。

---

## 4. 不宣称

- 不宣称 AIRR 已批准/已实现/已产品启用。
- 不宣称 F-17 已实现；确认的是 out-of-scope。
- 不宣称 W0 已采集/已接受；本次仅确认“可执行”。
- 不宣称 P1-A/P1-B/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
