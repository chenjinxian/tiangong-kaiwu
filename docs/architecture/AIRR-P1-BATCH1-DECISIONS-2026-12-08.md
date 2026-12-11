# P1 AIRR Batch 1 决策记录（2026-12-08）

> 状态：**Owner 会话决策记录；不是 AIRR 批准、不是实现授权、不是证据。**
> 记录 2026-12-08 会话对 Batch 1 草图域四个关键分叉的决定。AIRR 仍
> **Draft / Pending**；W0 证据仍 `not-collected`、accepted=0。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**

---

## 1. 决策

| ID | 问题 | 决定 | 影响 |
|---|---|---|---|
| D-R1 | Conic / Slot 实体 | **Conic 新 kind；Slot 参数化 relation/组合几何** | Conic 进 `SketchEntityV2`（rho/控制点/求解/Region）；Slot 不作为 primitive，按 relation 生成槽（宽度尺寸/多链/稳定实例） |
| D-R2 | Text 字形/字体 | **Phase 1 支持 Text；底座必须提供 glyph/font provider** | Text 不再以“无引擎”作为 gated 理由；需 provider ADR/字体许可/资产/安全/缓存；未 provider 时 fail-closed，不静默 |
| D-R3 | 草图阵列/镜像/变换 relation | **relation-owned + 稳定实例 ID + skip** | relation 拥有生成实体；实例 ID 稳定；删除记 skip；改 count/参数可重建；下游引用/Region 稳定 |
| D-R4 | 新尺寸过定义 auto-driven | **Onshape 自动 driven + 提示/回执** | 新建尺寸过定义自动变 driven；既有尺寸不静默翻转；driven→driving 显式且可能红 |
| D-R11 | Intersection / Quadrant 约束 | **两者均为新 kind** | Intersection/Quadrant 进入约束 kind/solver 映射/持久身份；开放/闭合语义显式；实现级 ADR/schema 仍需 |
| D-R12 | G2/G3（Curvature/Flow） | **G1 现在；G2/G3 按能力门** | G1 先交付；G2/G3 仅在 S3 solver 能力/spike 通过后启用，未通过保持 gated，不假实现 |
| D-R13 | legacySolvedSnapshot 保留/GC | **保留 + 上限 + 压缩/GC** | 保留快照用于回滚/审计；Owner 设上限；压缩/GC 后保留 hash/migrationId 证明 |

---

## 2. 对 AIRR 的直接影响

### 2.1 S4-ENTITIES

- `Text` 从“待选型/可能 gated”改为 **in-scope**；底座必须提供 glyph/font provider。
- 仍要求 provider ADR：字体解析/轮廓 token/字体资产/许可/缓存/失败。
- 实现前仍需 Onshape live `SK-C20` 证据；证据未 accepted 不得标 `F`。

### 2.2 S4-EDIT

- `Pattern/Mirror/Transform` 采用 **relation-owned + 稳定实例 ID + skip**；
  禁止独立几何副本。
- 仍需实现级 ADR/schema 附录；实例 ID 分配/S1 绑定/下游引用/Region 由 ADR 定案。

### 2.3 S4-DIMENSIONS

- 确认新建过定义 **auto-driven + 提示/回执**；既有尺寸不静默翻转；
  `driven→driving` 显式。
- Onshape live 的准确 auto-driven 边界仍需 `SK-D10` 证据。

### 2.4 S4-CONSTRAINTS / OUTPUT

- Conic 新 kind 影响 curvature/flow/尺寸/Region；按 S4-ENTITIES/S4-CONSTRAINTS
  的 ADR 对齐。
- Slot relation 影响编辑/Region/下游；不作为 entity kind 参与 profile 识别。
- Intersection/Quadrant 均新增约束 kind；实现级 ADR/schema 仍需。
- G2/G3 按 S3 能力门；未通过时保持 gated，不以假约束/假连续替代。

### 2.5 S3 / S4-MIGRATION

- S3：G1 现在交付；G2/G3 需 solver 能力/spike 证据，未通过保持 gated。
- S4-MIGRATION：legacy snapshot 保留 + Owner 上限 + 压缩/GC；GC 后保留
  hash/migrationId/sourceParamsHash 证明；不做 schema downgrade。

---

## 3. 未决项

- D-R5/D-R6/D-R7 按评审包后续批次处理。
- Text provider 的字体解析器/字体资产/许可仍需 ADR/Legal；用户已确认方向，
  不是已选型。
- G2/G3 的具体 solver 能力/spike 结果仍待 S3 验证；当前决定是“按能力门”，
  不是无条件实现。

---

## 4. 立即动作

1. 更新 S4-ENTITIES/S4-EDIT/S4-DIMENSIONS AIRR 的决策状态与工作包。
2. 起草 Text glyph provider ADR/实现级附录（S4-ENTITIES 子项），明确字体
   解析器/资产/许可/缓存/失败；未批准前不实现。
3. `SK-C13/SK-C20/SK-K10/SK-K14/SK-K15` live 采集仍按 W0-A Session 1 执行；
   证据未 accepted 不得标 `F`。
4. Batch 1 其余 AIRR 继续评审；未批准不进入实现。
5. Intersection/Quadrant 新 kind、G2/G3 能力门、legacy snapshot GC 上限写入
   S4-CONSTRAINTS/S3/S4-MIGRATION 的后续 ADR/实现计划。

---

## 5. 不宣称

- 不宣称 AIRR 已批准/已实现/已产品启用。
- 不宣称 Conic/Slot/Text/Relation/auto-driven 已实现；仅记录方向。
- 不宣称 W0 已采集/已接受；accepted=0。
- 不宣称 P1-A/Phase 1/Gate/Stage/release；G0 NO-GO、G1 0/15、G2 未冻结、
  G3 未开始、Stage 1 未启动、无 release。
