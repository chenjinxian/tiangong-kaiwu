# P1-A Conic/Slot 与连续性门 ADR Owner 条件批准（2026-12-08）

> 状态：**Owner 电子决定记录；两份 ADR 条件批准（conditional approval），
> 不是实现授权、不是 W0 accepted、不是能力 full、不是 Gate/Stage/release 变更。**
> 决定方式：Owner 在交互会话中选择“批准两份 ADR（推荐）”。
> 依据：
> - `ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08.md`
> - `ADR-P1A-CONTINUITY-CAPABILITY-GATE-DRAFT-2026-12-08.md`
> - `AIRR-P1-BATCH1-C1-WAIVER-2026-12-08.md`（C1 豁免 5 行）
> - `AIRR-P1-BATCH1-OWNER-APPROVAL-2026-12-08.md`（Batch 1 条件批准）

---

## 1. 决定

| ADR | 决定 | 允许范围 | 仍不允许/仍阻塞 |
|---|---|---|---|
| Conic/Slot schema | 条件批准 | `SK-C13` Conic 实现（默认 off）；可做 Conic kind/求解映射/UI/测试 | Slot relation 实现仍待 relation ADR/证据；Slot live 未采；C4 内核/许可；不宣称 Slot full |
| G1/G2/G3 连续性能力门 | 条件批准 | `SK-K10` Normal（G1）实现（默认 off） | G2（K14）/G3（K15）仍需 S3 capability/spike/conformance；未通过保持 gated；C3 不豁免 |
| Text provider | 不在本次批准 | — | C2 字体/解析器 Legal；Text 仍 blocked |
| Edit relations | 不在本次批准 | — | 仍 Draft |
| Intersection/Quadrant | 不在本次批准 | — | 仍 Draft；Quadrant 新行 SK-K18 未采 |

**共同条件**：

1. 实现默认 off；产品启用需 CCB/release owner + 配对 shared → backend → web。
2. C1 豁免仅覆盖 SK-C13/SK-K10；不升 accepted/F；矩阵仍 reviewed=5、accepted=0。
3. C2–C6 中适用于各行的条件继续；本次批准只满足 C5 对 Conic 与 Continuity
   gate 两份 ADR 的前置，不满足 Text/Relations/Intersection-Quadrant ADR。
4. K10 只做 G1/Normal；不得顺带实现 G2/G3，也不得把 G1 能力描述成 G2/G3。
5. C13 只做 Conic kind/rho/Region/失败；Slot relation 仍按 D-R1/D-R3 后续实现。
6. 任何实现必须遵守 P0-05/P0-06：FeatureOp/standard tool lifecycle、params 事实源、
   事务/undo/审计；不得第二套建模 API。
7. 真栈/失败/冷开测试与回滚计划必须随实现提交；不得用 jsdom-only 宣称完成。

---

## 2. 生效语义

- 两份 ADR 状态从 `Draft / Pending` 变为 **`Approved (conditional)` /
  `Pending conditions`**；文件名保留 `DRAFT` 以维持链接稳定。
- 未满足共同条件前，不得产品启用；不得标 `F`；不得宣称 1:1 完成。
- 其他 3 份 ADR（Text、Relations、Intersection/Quadrant）仍 Draft；C20/K14/K15
  仍受 C2/C3/C5 阻塞。

---

## 3. 签字

| ADR | 决定 | 条件 | 签字人 | 日期 |
|---|---|---|---|---|
| `ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08` | 条件批准 | 默认 off；C13 only；Slot 仍 blocked；C4 保持 | Owner（交互会话，电子记录） | 2026-12-08 |
| `ADR-P1A-CONTINUITY-CAPABILITY-GATE-DRAFT-2026-12-08` | 条件批准 | 默认 off；K10 G1 only；G2/G3 gated；C3 保持 | Owner（交互会话，电子记录） | 2026-12-08 |

---

## 4. 不宣称

- 不宣称两份 ADR 无条件批准、已实现、已产品启用。
- 不宣称 C13/K10 已实现或已 full；实现尚未开始。
- 不宣称 Slot/Text/K14/K15/Quadrant 已解锁。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 formal 0/15、
  G2 未冻结、G3 未开始、Stage 1 未启动、无 release。
