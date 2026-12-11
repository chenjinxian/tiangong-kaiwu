# R-Sketch Relations shared 契约扩展 + Linear/Circular Pattern 展开计划证据（2026-12-10）

> 状态：**Shared contract extension / deterministic pattern expansion-plan evidence；
> 不是 ADR 批准、不是 ARB/CCB 签字、不是产品启用、不是 Onshape 1:1、不是私有
> materializer/持久化/求解/输出/Region 实现、不是 RPC handler/Web 工具接线。**
> 默认 off；工作树实现 + 证据；未 commit/push/release。
> 依据：Draft `docs/architecture/ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`
> §3.2/§3.3/§3.4/§3.5/§3.6/§4/§8（S2 Linear/Circular Pattern 的 shared 切片）；
> 仅按推荐方向实现，不把 Draft 当批准。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0-A `reviewed=5`、`accepted=0`；SK-E07/E08/E09/SK-C21 仍
> `not-collected`。**
>
> 说明边界：本文件不记录私有仓源码/路径/图片/计数；不宣称任何 relation
> 已产品可用；不宣称求解器传播、输出/Region 过滤、skip/count 交互、undo
> 或 Web 工具已完成。

---

## 1. 实现范围（仅 `luban-cad/packages/shared`）

在既有 Mirror 契约（`sketch-relations.ts`、`sketch-ir.ts` `editRelations`、
`v2-fields.ts` relation parser）之上 additive 扩展：

- `sketch-relations.ts`：`linearPattern` / `circularPattern` 严格 parser、
  实例账本规则、确定性展开计划；`slot` 仍 fail-closed。
- `v2-fields.ts`：`createRelation`/`updateRelation` 接受新 kind 的严格参数
  parser；`slot`/external mirror line 仍 `rpc-v2/unsupported-relation-kind`。
- `LubanFeatureRpcInterface.ts`：仅注释更新（参数类型上一片已存在）；
  `interfaceVersion` 保持 **1.90.0**（未发布列车，CCB 未签收）。
- Mirror 的 schema/账本/展开/`designHash` 行为逐字保持；无 relation 文档的
  canonical 省略行为不变。

未改动：Web、私有仓、`packages/editor`、`itwinjs-core`、solver-neutral IR、
SketchOutput/Region、能力账本、flag 默认值、README/索引。

---

## 2. Schema / 参数语义

### 2.1 `linearPattern`

```ts
direction:
  | { kind: "line"; entityId: SketchEntityId }   // 同草图 line，start→end 单位向量
  | { kind: "angle"; angleRad: number }          // 有限；{cos,sin}
distance: number   // > 0、有限、<= SKETCH_RELATION_MAX_PATTERN_DISTANCE (1e9 mm)
count: number      // 含 seed；整数 2..100
centered?: boolean // false 接受并进入 designHash；true 在本切片 fail-closed
second?: {
  direction: 同上;
  distance: 同上;
  count:    2..100;
}
```

- seed 白名单沿用 `point/line/circle/arc`；annotation/projected/imported/
  external/relation-owned seed 拒绝。
- direction line 必须：实体存在、同草图、非 relation-owned、非
  projected/imported/external、非 annotation、kind 为 line、非退化
  （长度² > 1e-18）、不在 seed 集。
- 两方向都存在时必须**非平行**（`|u1×u2| > 1e-9`）；平行会在网格中产生
  重合槽位，fail-closed。
- 两方向总实例 `count * second.count <= 1000`（沿用 v1
  `SKETCH_PATTERN_MAX_TOTAL`）；超限 `sketch/relation-limit`，不截断。
- `centered:true` 语义未在 ADR/live 定案（SK-E08），本切片显式拒绝；
  不静默忽略。

### 2.2 `circularPattern`

```ts
center:
  | { kind: "entity"; entityId: SketchEntityId } // 同草图 point（非 annotation）
  | { kind: "nominal"; point: { x, y } }         // 有限 sketch-local mm
angle: number          // 0 < angle <= 2π（有限）
count: number          // 含 seed；整数 2..100
equalSpacing: boolean  // 必填
reverse?: boolean      // true = 负方向旋转
```

- 步长：`equalSpacing ? angle/count : angle/(count-1)`。
  - `angle = 2π` 且 `equalSpacing=true`：经典整周均分，index 1..count-1。
  - `angle < 2π`：partial sweep，最后一实例落在 `angle`（equalSpacing=false）
    或留一个步长缺口（true）。
  - `angle = 2π` 且 `equalSpacing=false` 时 index `count-1` 旋转 2π 会与 seed
    精确重合，故 `sketch/relation-invalid`（`fullTurnRequiresEqualSpacing`）。
- `reverse:true` 时旋转角取负；几何集合与正转镜像。
- center entity 必须：存在、同草图、非 relation-owned、非
  projected/imported/external、kind 为 point、非 annotation、不在 seed 集。
- seed/center 精确重合（如 point seed 位于旋转中心、circle seed 圆心位于
  旋转中心）在**有效区内**被视为退化，`sketch/relation-invalid`
  （`selfIntersection`, `overlap:"exact"`）；越界 regeneration 槽位不做该
  重合拒绝（见 §3.3）。

### 2.3 `slot` / `transform`

- `slot` 仍类型预留，parser/expansion 稳定
  `sketch/unsupported-relation-kind`；参数/shape 不信任。
- `transform` 不是 relation（一次性 op，ADR M-03/R-10），不在 union。

---

## 3. 实例账本（Pattern）

### 3.1 编号与键

- Pattern 生成实例 **index 从 1 开始**；index 0 是 seed 槽，seed 不在账本中、
  不是 relation-owned（ADR §3.3）。
- `instanceKey = relationId + ":" + index`；parser 与 expansion 都强制。
- `index`：整数、`1..999`、账本内唯一、**严格升序**；一次分配、不重排、不复用。
- 账本记录：`state ∈ active|skipped|tombstoned`，`seedEntityIds` 必须等于
  relation seed 列表；`active` 必须列至少一个生成实体；skipped/tombstoned
  可保留或省略生成 ID 列表（列出的 ID 仍必须存在且归属一致）。

### 3.2 活跃性（派生，不持久化 `inactive`）

- 当前网格槽位数 `gridTotal = count * (second.count ?? 1)`（circular 即
  `count`）。
- 有效活跃 = `state === "active" && index < gridTotal`。
- **账本完整性**：`1..gridTotal-1` 的每个槽位必须恰有一条记录。写入方在
  `updateRelation` 增加 count/second 时先分配新记录，再持久化；parser 与
  expansion 都对缺槽 fail-closed（`sketch/relation-invalid`,
  `patternSlotMissing`）。预览如需展示槽位，必须自行构造无稳定 ID 的合成
  账本记录（本切片未提供 Web 预览 builder）。

### 3.3 count 缩小 / 恢复 / skip / tombstone

- count 缩小：越界记录**不删除、不改 ID**；只派生为 `countInRange:false`。
- **越界 active 记录仍参与 regeneration**（ADR §3.5）：expansion 用当前
  seed/参数重新生成几何并携带 `countInRange:false`，但不进入 solver/output
  （由下游按该标志过滤；本切片不实现过滤）。
- count 恢复到同一 index：同一记录/ID/`instanceKey` 重新变为
  `countInRange:true`；测试覆盖 2→3→4 的 ID/instanceKey/坐标稳定。
- `skipped`：终态，零生成、永不复活（改 count/参数/重开/undo 都不复活）；
  index 0（seed）不可 skip；RPC `skipRelationInstance` 收紧为
  `instanceIndex ∈ 1..999`。
- `tombstoned`：仅保留记录/ID 供诊断，零生成。
- 结构变化 tombstone + 新 ID 的 writer 语义不在本切片。

### 3.4 生成 ID 拥有关系

- 每个生成 entity/vertex/constraint ID 全局唯一，且恰好属于一条实例记录
  或该 relation 的 shared 列表（Phase 1 shared 列表必须为空）。
- 所有 `origin:"relation"` 实体必须被账本拥有（孤儿拒绝）；生成约束必须
  `origin:"constructor"`；seed/direction/center 不得是 relation-owned
  （nested/cycle 拒绝）。
- 新增**每 relation 生成物总量**上限：entities/vertices/constraints 各
  ≤1000（跨实例求和，含 shared），超限 `sketch/relation-limit`。

---

## 4. 确定性展开（`expandSketchRelationPlan`）

### 4.1 计划形状

- `planVersion` 仍 `"sketch-relation-expansion/1"`。
- `RelationExpansionPlanV1` 现在是 discriminated union：
  - `mirror`：`mirrorLineEntityId` + `mirrorLine{start,end}`（运行时逐字不变）。
  - `linearPattern`：`direction`（单位向量）、`distance`、`count`、
    可选 `second{direction,distance,count}`。
  - `circularPattern`：`center`、`angle`、`count`、`stepRad`、`equalSpacing`、
    `reverse`。
- 每实例：`index`、`instanceKey`、`state:"active"`、pattern 的
  `countInRange`（mirror 省略）、`seedEntityIds`、`entities/vertices/constraints`。
- 生成键仍为批次内逻辑键：
  `instanceKey:entity:<seedEntityId>`、`instanceKey:vertex:<seedVertexId>`、
  `instanceKey:constraint:<seedConstraintId>`；不是 StableId。

### 4.2 几何变换

- **Linear 1D**：`offset = index * distance * dir1`。槽位坐标与 count 无关；
  count 缩小/恢复不移动既有实例（测试覆盖）。
- **Linear 2D**：`column = index % count`、`row = floor(index/count)`；
  `offset = column * distance * dir1 + row * second.distance * dir2`。
  行优先（v1 同族）；越界槽位按同一公式继续延伸。
  **已知语义选择**：槽位→网格单元的映射使用当前第一方向 count；改变 count
  会重排槽位坐标（记录/ID 不变，几何是当前参数的纯函数）。Onshape live
  （SK-E08）需裁决；见 §7 开放项。
- **Circular**：`rotationRad = step * index * (reverse ? -1 : 1)`；
  point/line/circle 旋转，arc 圆心旋转且 `startAngle/endAngle += rotationRad`
  （不 wrap，sweep 不变）。
- 生成顶点 nominal 用同一变换；共享 seed 顶点在同实例内保持共享生成顶点
  （owner 列表按 seed 结构）。
- 复制约束：仅 seed 集内部约束（entity/vertex bindings 全部落在 seed 集；
  origin 仅 user/constructor；不复制 relation-owned 约束）；输出
  `origin:"constructor"`、`groupId = instanceKey`、dimension 原样复制、
  binding 重映射到生成键。
- 确定性：不读时钟/随机/solved 坐标；同 design → byte-identical plan；
  测试用 canonical JSON 两次调用对比并验证输入不突变。

### 4.3 失败 / 零生成

- 失败返回 `ok:false` + 稳定 `sketch/*` 诊断，**无部分计划**。
- 覆盖：缺/错 kind 的 seed、nested seed、external/projected/imported seed、
  annotation/不支持 seed kind、seed 退化、direction/center 缺失/退化/错 kind/
  在 seed 集/relation-owned/external、平行第二方向、count/distance/angle/
  total 非法或超限、`centered:true`、全周 + `equalSpacing:false`、
  账本 index 0/重复/乱序/instanceKey 错/缺槽、生成变换非有限、有效区精确
  重合、生成物超限。
- `skipped`/`tombstoned`/越界 skip 零生成；全部 skipped/tombstoned 时成功
  返回 `instances: []`（不伪造生成物）。

---

## 5. RPC 严格 parser（shared only）

- `createRelation`/`updateRelation` 接受 `mirror`、`linearPattern`、
  `circularPattern`；`relationKind` 与 `parameters.kind` 必须一致。
- `linearPattern` 参数：direction（line/angle 二选一、unknown key 拒绝）、
  distance（>0、≤1e9）、count（2..100）、centered（必须是 boolean；true
  拒绝）、second（direction/distance/count，2..100，总实例 ≤1000）。
- `circularPattern` 参数：center（entity/nominal、point 有限）、angle
  (0,2π]、count（2..100）、equalSpacing（必填 boolean）、reverse（可选
  boolean）；全周 + equalSpacing=false 拒绝。
- `slot` / external mirror line 仍 `rpc-v2/unsupported-relation-kind`。
- `skipRelationInstance.instanceIndex` 收紧为 1..999（0 是 seed 槽）。
- `idMap.kind:"relation"` 语义不变（只回填 `draftKey → relationId`）。
- `interfaceVersion` 保持 **1.90.0**；无新 RPC 方法；paramsVersion/
  requestVersion 保持 2。

---

## 6. 稳定错误码（本切片使用；无新增码）

| code | pattern 场景 |
|---|---|
| `sketch/unsupported-relation-kind` | `slot`；external mirror line；未知 kind |
| `sketch/relation-invalid` | 参数非法（count<2/非整数、distance≤0/非有限、angle 越界、centered:true、equalSpacing 非法、平行方向、center/direction 错 kind/在 seed 集、全周+non-equal、账本 index 0/乱序/instanceKey/缺槽、有效区精确重合、生成物超限外形状错误） |
| `sketch/relation-limit` | count>100、second.count>100、总实例>1000、distance>1e9、生成物总量超限 |
| `sketch/relation-seed-missing` | seed/direction line/center entity 不存在 |
| `sketch/relation-seed-unsupported` | projected/imported/external/annotation/非白名单 seed 或引用目标 |
| `sketch/relation-cycle` | seed/direction/center 为 `origin:"relation"`（nested 禁止） |
| `sketch/relation-regeneration-failed` | seed 退化、变换/旋转非有限 |
| `sketch/relation-owned-edit` | 账本列出的约束不是 `origin:"constructor"` |
| `sketch/relation-skipped-reference` | 仍仅词表（输出/Region 切片） |
| `sketch/relation-disabled` | 仍仅词表（后端 flag 接线） |

RPC 侧：`rpc-v2/unsupported-relation-kind`（slot/external/未知 kind）、
`rpc-v2/invalid-sketch-edit-op`（参数/形状/上限/instanceIndex/kind 错配）、
`rpc-v2/invalid-id`、`rpc-v2/unknown-key`、`rpc-v2/duplicate-op-id`/
`rpc-v2/duplicate-draft-key`。失败分支不携带 revision/idMap。

---

## 7. 测试 / 构建 / 冻结（实际结果）

工作树分支 `stage0b-gate-only-20261202`；Windows + `corepack pnpm@10`。
基线（本切片改动前）实测：shared **70 files / 2407 tests PASS**。

| 命令（`luban-cad/packages/shared`） | 结果 |
|---|---|
| `corepack pnpm@10 run build`（tsc） | **PASS** |
| `corepack pnpm@10 run test`（tsc test + vitest 全量） | **70 files / 2428 tests PASS**（+21 tests，无既有回归） |
| `corepack pnpm@10 exec vitest run src/modeling/sketch-relations.test.ts` | **44/44 PASS**（Mirror + Pattern parser/expansion） |
| `corepack pnpm@10 exec vitest run src/rpc/sketch-v2-relations-rpc.test.ts` | **14/14 PASS** |
| `corepack pnpm@10 exec eslint`（新增 relation 模块/测试 + `LubanFeatureRpcInterface.ts`） | **PASS**；`v2-fields.ts` 仅剩 2 个先前未提交 `createSketchV2` 平面 parser 的 `Math.hypot` `no-restricted-properties` 错误（非本切片引入，未改） |
| `apps/web`：`vitest run src/modules/part-studio/test/sketch-mirror-relation-v2.test.ts` | **17/17 PASS**（Mirror 消费面回归；只读验证，未改 Web） |

新增/更新测试覆盖：
- parser：line direction、nominal/entity center（entity center 在 seed 集、
  non-point center 拒绝）、second direction、parallel 拒绝、centered:true
  拒绝、count/distance/angle/second/total 边界、unknown-key、非 canonical ID、
  index 0/乱序/instanceKey/seed mismatch/缺槽、out-of-grid active 记录、
  skipped/tombstoned、designHash 随参数/state 变化、nested seed、unsupported
  seed kind、v1 dual-read 不变（既有 Mirror 测试）。
- expansion：1D 平移坐标、2D 网格坐标、circular partial/full/reverse、
  line/circle/arc 旋转与顶点 nominal、arc 角映射、seed 内部约束复制
  （groupId=instanceKey）、out-of-range regeneration + count 2→3→4 的
  ID/instanceKey/坐标稳定、skip/tombstone 零生成、全 skip 空计划、
  确定性/无突变、nested/external/degenerate/missing/parallel/over-limit/
  centered/self-overlap/缺槽失败零计划。
- RPC：linearPattern/circularPattern create/update 参数 round-trip、未知 key
  （参数/方向/second/center point）、非法数值/上限、slot/transform/external
  仍 fail-closed、kind 错配、skip index 0、idMap/result 码不变。

### 冻结 / bundle（实际结果；工作树含其它并行切片）

| 命令（仓根） | 结果 |
|---|---|
| `node scripts/check-modeling-freeze.mjs --update` + 复查 | **OK**（37 modules，含 `sketch-relations.ts`；`sha256:31ee40ec4a84...`；反映实际工作树，非本切片单独） |
| `node scripts/check-contract-freeze.mjs --update` + 复查 | **OK**（`LubanFeatureRpcInterface` **1.90.0**，`sha256:1532c2a4b5f8...`；哈希未变——RPC 类表面/DTO 在上一片已存在，本片仅注释；note 已更新 pattern 范围） |
| `node scripts/check-rpc-validator-freeze.mjs --update` + 复查 | **OK**（`sha256:b0abdfaefcc4...`；note 已更新 pattern parser 范围） |
| `node scripts/generate-contract-bundle.mjs` + `node scripts/check-contract-bundle.mjs --mode ci` | **OK**（RPC 1.90.0；modeling `sha256:31ee40ec4a84...`；dirty 警告，仅 release 模式拒绝） |

不变量：`interfaceVersion` 保持 **1.90.0**（未发布列车；CCB 未签）；
`paramsVersion`/`requestVersion` 保持 2；未编辑 `docs/README.md`、
checkpoint/plan/cutover/CCB 文档或 `INTERFACE-FREEZE-MATRIX.md`。

---

## 8. 仍开放 / 非本切片

1. **私有 materializer / 持久化（默认 off）**：`applySketchEdit` 批内
   create/update/delete/skip pattern relation、relationId/生成 ID 分配、
   idMap `kind:"relation"`、新槽位记录分配、design JSON/designHash/
   revision/CommandJournal 投影；本切片只冻结形状与纯计划。
2. **求解器/IR**：`SolverNeutralSketchIR` 不变；IR builder 按
   `countInRange`/state 过滤 skipped/越界/tombstoned 未实现；post-solve
   projection / solver 级关系能力未实现。
3. **输出/Region**：有效区生成实体参与 profile/Region、skip/越界排除、
   `RegionRefV2` pin 失效/重解析、`relation-skipped-reference` 生产者均未实现。
4. **Web/UI**：无 pattern 工具/gizmo/对话框/`Edit pattern`/Delete→skip/
   预览 builder；`>10` 预览截断是 UI 策略，shared 不实现。
5. **Slot**：仍 `sketch/unsupported-relation-kind`；width/cap/多链/Region/
   dimension binding 未实现。
6. **Transform**：一次性 `transformEntities` op 未实现；`transform` 不是
   relation kind。
7. **第二方向账本语义**：槽位→网格映射使用当前第一方向 count；改变 count
   会重排槽位坐标（ID/记录稳定）。这是 Phase 1 的确定性选择，Onshape
   count 变化行为待 SK-E08 live 裁决；若 live 要求位置不重排，需要显式
   持久网格宽度/槽位坐标契约（ADR 修订）。
8. **`centered`**：`true` 显式拒绝；语义待 SK-E08。
9. **Circular 步长/`equalSpacing`**：`angle/count` vs `angle/(count-1)` 的
   Onshape 对应关系待 SK-E08；全周仅允许 equalSpacing。
10. **复制规则**：仅“seed 内部约束/尺寸原样复制”；方向敏感约束
    （horizontal/vertical 等在旋转后的求解语义）、驱动/从动尺寸、
    external/text/image 引用、实例上再约束均待 SK-E07/E08 live。
11. **自交/重合检测**：仅有效区精确几何签名重合；一般 2D 求交/部分重叠/
    多 seed 交叉未做；越界 regeneration 槽位不参与重合拒绝。
12. **身份**：仍 I1（`instanceKey` 逻辑键 + 生成实体 StableId）；I2
    （`SketchRelationInstanceId`/Naming/PersistentRef）未采用；实例
    lineage/tombstone/retiredUndo 由私有 Naming/生命周期实现。
13. **上限值**：`100/1000/1e9` 等为草案值，CCB/Owner 定产品值。
14. **CCB/flag/发布**：新 kind 的 RPC scope、失败码、`editRelations` 不变量、
    Naming kind、flag 名/默认值、shared→backend→web 配对发布均未签字；
    默认 off；不改 Gate/Stage/能力账本；无 release。

---

## 9. 本切片改动文件

- `luban-cad/packages/shared/src/modeling/sketch-relations.ts`
  （pattern schema/parser/账本规则/展开计划；Mirror 运行时形状不变）
- `luban-cad/packages/shared/src/modeling/sketch-relations.test.ts`
  （pattern parser/expansion 测试 + Mirror 收窄 helper）
- `luban-cad/packages/shared/src/rpc/v2-fields.ts`
  （pattern 参数严格 parser；skip index 收紧）
- `luban-cad/packages/shared/src/rpc/sketch-v2-relations-rpc.test.ts`
  （pattern RPC 测试更新）
- `luban-cad/packages/shared/src/rpc/LubanFeatureRpcInterface.ts`
  （仅注释：三 kind 已实现、skip index 语义；`interfaceVersion` 1.90.0 不变）
- `docs/architecture/modeling-contract-freeze.json`（`--update`）
- `docs/architecture/contract-freeze.json`（`--update` + note）
- `docs/architecture/rpc-validator-freeze.json`（`--update` + note）
- `docs/contracts/contract-bundle.json`（重新生成）
- 本证据文件
