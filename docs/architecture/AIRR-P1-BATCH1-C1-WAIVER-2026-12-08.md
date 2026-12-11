# P1 AIRR Batch 1 C1 证据豁免决定（2026-12-08）

> 状态：**Owner 电子决定记录；仅豁免 C1 的 accepted 前置，不是 accepted、
> 不是能力 full、不是 Gate/Stage/release 变更。**
> 决定方式：Owner 在交互会话中明确回复“豁免 C1”，针对
> `AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md` 的 C1 条件。
> 范围：**仅 5 行 reviewed 草图证据**：`SK-C13`、`SK-C20`、`SK-K10`、
> `SK-K14`、`SK-K15`。其余 140 行仍受 C1 约束。
> 依据：Session 1 reviewed 证据 + Owner 2026-12-08 一般行为说明
> （合理操作成功；不合理操作直接拒绝、无可读提示）+ C13 operator trace
> `OS-LIVE-SK-C13-02`。

---

## 1. 决定

1. 对上述 5 行，**C1 的“W0 accepted（第二人复核）”前置豁免为
   “reviewed + Owner 一般行为说明/operator trace”**，允许在满足其余条件后
   进入实现。
2. 这不是把矩阵行改为 `accepted`；5 行仍为 `reviewed`，`accepted=0`，
   `acceptanceStatus=not-started`。
3. 这不是 `F` 判定：没有 accepted 证据仍不得标 `F`，不得宣称 1:1 完成。
4. 豁免仅覆盖 C1；C2–C6 继续适用：
   - **C2 字体/字形许可**：Text provider ADR + 字体/解析器 Legal 未闭；
     `SK-C20` 仍不得以“已实现”宣称。
   - **C3 G2/G3 conformance**：`SK-K14`/`SK-K15` 仍受 S3 能力/spike/
     conformance 门；未通过保持 gated。
   - **C4 内核/许可**：现有 blocked-license/blocked-kernel 保持。
   - **C5 实现级 ADR**：Conic/Slot、Text provider、Edit relations、
     Intersection/Quadrant、Continuity gate 等仍需单独批准；C1 豁免不等于
     ADR 批准。
   - **C6 启用/发布**：默认 off；产品启用仍需 CCB/release owner + 配对发布。
5. 任何一行只有在 C2–C6 中适用于它的条件满足后，才可写产品代码；C1 不再
   是这些行的唯一阻塞。

---

## 2. 对 5 行的直接影响

| 行 | C1 状态 | 仍适用条件 | 当前可否写产品代码 |
|---|---|---|---|
| `SK-C13` Conic | 豁免（reviewed + operator trace） | C5 Conic/Slot ADR；C2 不适用；C4 内核/许可 | **否，待 ADR 批准** |
| `SK-C20` Text | 豁免（reviewed + 一般行为） | C2 字体许可；C5 Text provider ADR | **否，待 C2/C5** |
| `SK-K10` Normal | 豁免（reviewed + 一般行为） | C5 连续性/求解映射 ADR；C4 许可 | **否，待 ADR 批准** |
| `SK-K14` Curvature | 豁免（reviewed + 一般行为） | C3 G2 conformance；C5 连续性 ADR | **否，待 C3/C5** |
| `SK-K15` Flow | 豁免（reviewed + 一般行为） | C3 G3 conformance；C5 连续性 ADR | **否，待 C3/C5** |

> 结论：C1 豁免本身不解除 5 行的全部实现门；最先可开工的候选是
> `SK-K10`（G1）与 `SK-C13`（Conic），前提是先批准对应 ADR。
> `SK-C20` 与 `SK-K14/K15` 仍分别受字体许可与 G2/G3 conformance 阻塞。

---

## 3. 证据状态（不变）

- 矩阵：145 行；`reviewed=5`、`not-collected=140`、`accepted=0`。
- W0-A：70 行；5 reviewed / 65 not-collected。
- C13：`OS-LIVE-SK-C13-02` 为 captured operator trace；未 reviewed/accepted。
- K10/K14/K15/C20：仅 Owner 一般行为说明；无逐行 OS-ERR/字体/表达式证据。

---

## 4. 签字

| 决定 | 范围 | 条件 | 签字人 | 日期 |
|---|---|---|---|---|
| 豁免 C1 | SK-C13/C20/K10/K14/K15 | C2–C6 继续适用；不升 accepted/F | Owner（交互会话，电子记录） | 2026-12-08 |

---

## 5. 不宣称

- 不宣称 5 行已 accepted、已实现、已 full 或 1:1 完成。
- 不宣称 C2–C6 已满足；ADR/字体/G2-G3/许可/发布门仍按原记录。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、无 release。
