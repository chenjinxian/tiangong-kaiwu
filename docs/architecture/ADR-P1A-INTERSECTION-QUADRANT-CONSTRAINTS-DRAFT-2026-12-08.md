# ADR（Draft）— P1-A Intersection / Quadrant 约束 kind

- 标题：P1-A Intersection（外部平面/曲面交线）与 Quadrant（椭圆轴交点）的
  约束 kind、绑定、自动生成 provenance、求解映射与失败
- 日期：2026-12-08
- 状态：**Draft / Pending Owner/ARB；不是批准、不是实现授权、不是证据。**
- 关联：`AIRR-P1A-S4-CONSTRAINTS-2026-12-08.md`（SK-K17 Intersection；
  Quadrant 在矩阵中无独立行）、`AIRR-P1A-S4-EXTERNAL-2026-12-08.md`
  （Use/Intersection/Pierce）、`AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`
  （D-R11：两者新 kind）
- 影响仓：shared（kind/catalog/bindings/validators）、私有 modeling-server
  （求解映射/外部交点/自动生成）、web（约束 UI/自动生成提示）、viewer
  （glyph/高亮）；`editor`/`itwinjs-core`/`imodel-native` 预期不改

> Owner 2026-12-08 已定：**Intersection/Quadrant 均为新约束 kind**。本 ADR 只
> 落 schema/实现就绪性；W0-A `SK-K17`（Intersection）与 Quadrant 行
> （**矩阵当前缺失，需新增或 `blocked-evidence`**）live 仍必须采集，未 accepted
> 不得标 `F`。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release.**

---

## Batch 1 决策回填（2026-12-08）

> 本节只回填 Owner 会话已记录的方向（`AIRR-P1-BATCH1-DECISIONS-2026-12-08.md`），
> **不是 ADR 批准、不是实现授权**；本 ADR 仍是 Draft / Pending。

### 已记录方向

| 决策 | 已记录内容 | 对本 ADR 的含义 |
|---|---|---|
| D-R11 | **Intersection / Quadrant 均为新约束 kind** | Q-01 方向成立；进入 `MANUAL_CONSTRAINT_KINDS`/catalog/solver 映射/持久身份 |
| D-R12 | G1 现在；G2/G3 按 S3 能力门 | Intersection/Quadrant 不携带 continuity；不得用它们冒充 G2/G3 |
| D-R4 | 新建尺寸过定义 auto-driven + 提示/回执 | 自动生成的 Quadrant 不得静默把既有驱动改从动；冲突/accept 走诊断接口 |
| D-R13 | legacy snapshot 保留 + 上限 + 压缩/GC | v1 无这两个 kind；无需迁移旧值；v2 新写才引入 |

### 仍未决（本 ADR 不替 Owner/ARB 决定）

1. **矩阵行事实**：`phase1-parity-matrix.json` 中 `SK-K16` 是 Auto
   inference/auto constraints，`SK-K17` 是 Intersection；**Quadrant 没有独立
   W0-A 行**。因此“SK-K16/K17 覆盖 Quadrant”的说法不成立；Quadrant 的 live
   证据需要新增行或登记 `blocked-evidence`，否则不能进入 `F` 评审。
2. `SK-K17` Intersection 仍 `not-collected`；外部面/曲面/边最小引用、开放/闭合
   切换、失败诊断待采。
3. Quadrant 绑定点实体还是顶点；自动生成触发/抑制/删除；`quadrantIndex`
   如何持久化以避免“拖过 45° 静默换象限”。
4. 自动约束的 deletable/conflict/acceptedAsDriven 语义与 Constraint manager
   过滤/文案。
5. catalog 16→18 的常量/测试/契约更新；`applySketchEdit` 外部 binding 与
   RPC/CCB。
6. 求解映射：外部交点由 S4-EXTERNAL provider 解析、solver 只消费求解输入；
   失败零写的边界。

---

## 1. 背景

- Onshape `Intersection`：草图平面与面/曲面交线投影为草图；开放曲线端点用
  Pierce，闭合曲线用 Intersection 约束固定；随几何更新。
- Onshape `Quadrant`：点重合到椭圆与主/次轴交点；由推断、拖到或放到椭圆点
  产生；不在工具栏，Constraint manager 可见。
- shared v2 `MANUAL_CONSTRAINT_KINDS` 现 16（含 dimension），catalog 16 行；
  无 intersection/quadrant；`validateSketchConstraintCatalog` 硬编码 16。
- 现有外部绑定 v2 用 `PersistentRefV2`；inference provenance 已存在。

---

## 2. 决策提议

| ID | 提议 | 理由 |
|---|---|---|
| Q-01 | `MANUAL_CONSTRAINT_KINDS` 增加 `"intersection"`、`"quadrant"`（v2） | Owner D-R11；新 kind |
| Q-02 | Intersection 绑定 2：草图 entity/vertex + external PersistentRefV2（面/曲面/边） | 外部交线约束 |
| Q-03 | Quadrant 绑定 2：椭圆 entity + 草图 point/vertex | 轴交点重合 |
| Q-04 | origin：自动生成用 `constructor`；inference rule `quadrant`/`intersection`；提交时持久化 | 不隐藏/不重猜 |
| Q-05 | Intersection 的 projected curve 由 S4-EXTERNAL 生成；约束只固定交点，不复制曲线 | 单一事实 |
| Q-06 | 开放/闭合：开放端点用 Pierce（已有）；闭合曲线用 Intersection（本 kind） | Onshape 语义 |
| Q-07 | 求解映射：新增 solver-neutral 映射；外部面/曲面交点解析由 MS provider；失败零写 | 可重放 |
| Q-08 | v1 旧 DTO 不新增 kind；v2 新写；旧客户端 fail-closed | 版本列车 |
| Q-09 | 可删除/可接受冲突：按 live 证据；默认 deletable=true，auto 约束可删 | 诊断/修复 |
| Q-10 | 失败：外部边不穿平面/面无交线/无有效 quadrant/退化 → fail-closed | 诚实 |

### 2.1 Catalog 更新

| kind | minBindings | maxBindings | continuity | 说明 |
|---|---:|---:|---|---|
| intersection | 2 | 2 | — | sketch entity/vertex + external ref |
| quadrant | 2 | 2 | — | ellipse entity + point/vertex |

> catalog 总数从 16 → 18；`validateSketchConstraintCatalog` 的硬编码 16 必须
> 同步改为常量/表长度，并更新契约测试。不得只改断言放水。

### 2.2 绑定角色（草案）

```ts
// Intersection
{ ref: { kind: "entity", entityId }, role: "sketchCurve" }
{ ref: { kind: "external", ref: PersistentRefV2 }, role: "intersectionTarget" }

// Quadrant
{ ref: { kind: "entity", entityId }, role: "ellipse" }
{ ref: { kind: "vertex" | "entity", ... }, role: "quadrantPoint" }
```

> role 名称/side/vertex 要求以 live 证据和实现 schema 附录为准；本草案不冻结。

### 2.3 与现有 shared/RPC 契约的落点（源码核对，2026-12-08）

| 现有契约 | 当前事实 | 新增 kind 的必改点 |
|---|---|---|
| `MANUAL_CONSTRAINT_KINDS`（`modeling/sketch-ir.ts`） | 16 项（含 `dimension`），无 intersection/quadrant | 增加两项；类型 `ManualConstraintKind` 自动扩展 |
| `SKETCH_CONSTRAINT_CATALOG` / `SKETCH_CONSTRAINT_CATALOG_BY_KIND` | 16 行；`dimension` min1 max3 | 增加 2 行（2/2、2/2）；`SKETCH_CONSTRAINT_CATALOG_BY_KIND[kind]` 不得 undefined |
| `validateSketchConstraintCatalog` | **硬编码 `length !== 16`** | 改为表长度/常量；同步 `sketch-ir.test.ts` 的 `manualConstraintCount=16` 断言（不得只改断言放水） |
| `parseSketchConstraint` | 只校验 kind 属于 `MANUAL_CONSTRAINT_KINDS` + catalog min/max bindings；`role` 是任意非空字符串 | 新增 per-kind 语义校验（binding ref 类型/role/quadrantIndex），否则任意 role 都会通过 |
| `SketchConstraintOrigin` | user/constructor/projected/imported | 自动生成用 `"constructor"`，复用现有枚举 |
| `SketchConstraintInference.rule` | 任意非空字符串（`SKETCH_CONSTRAINT_INFERENCE_KEYS`） | 登记稳定 rule 常量 `"quadrant"`/`"intersection"`；不得从文案猜 |
| `SketchEditBindingRefV2`（RPC） | 仅 entity/vertex/origin/draftEntity/draftVertex；**无 external** | Intersection 的 external 目标无法经 1.89.0 `applySketchEdit` 提交；需 additive external binding/RPC train |
| `SolverNeutralSketchConstraint` | `kind: ManualConstraintKind`；bindings 原样携带（含 external PersistentRefV2） | solver 不解析外部面；外部交点由 MS/S4-EXTERNAL provider 解析后进入求解输入 |
| `SketchOutputRegion`/`RegionRefV2` | ID-first、signature 仅一致性、无 area/index fallback | 约束不产生 Region；投影曲线/点按所属实体规则参与 |

> 注意：shared v2 parser 目前**不校验**每个 kind 的 binding role 组合；新增
> kind 若不补语义校验，会出现“能保存但语义错误”的假成功。实现必须同时
> 增加 catalog 语义 + validator + 测试。

### 2.4 绑定/持久化/序列化草案（非冻结）

**Intersection（草案）**：

```ts
interface IntersectionBindingsDraft {
  readonly bindings: readonly [
    {
      readonly ref:
        | { readonly kind: "entity"; readonly entityId: SketchEntityId }
        | { readonly kind: "vertex"; readonly entityId: SketchEntityId;
            readonly vertexId: SketchVertexId; readonly role: SketchVertexRole };
      readonly role: "sketchCurve";
    },
    {
      readonly ref: { readonly kind: "external"; readonly ref: PersistentRefV2 };
      readonly role: "intersectionTarget";
    },
  ];
}
```

- 外部 target 用 `PersistentRefV2`（面/曲面/边按 live 定）；`externalRefId`
  旧形态在 v2 被拒（`sketch/invalid-envelope`）。
- 投影曲线/交点实体由 S4-EXTERNAL 的 `derivation:"intersect"` 生成；约束只
  固定交点/端点，不复制曲线。开放曲线端点仍用 Pierce（已有 kind）。
- 重算时外部交点由 provider 解析；缺失/歧义/翻转 → 显式失败，不得把约束
  降级为 coincident。

**Quadrant（草案）**：

```ts
interface QuadrantBindingsDraft {
  readonly bindings: readonly [
    { readonly ref: { readonly kind: "entity"; readonly entityId: SketchEntityId };
      readonly role: "ellipse" },
    { readonly ref:
        | { readonly kind: "vertex"; readonly entityId: SketchEntityId;
            readonly vertexId: SketchVertexId; readonly role: SketchVertexRole }
        | { readonly kind: "entity"; readonly entityId: SketchEntityId };
      readonly role: "quadrantPoint" },
  ];
  /** Must be persisted once; never inferred from current position after creation. */
  readonly quadrantIndex?: 0 | 1 | 2 | 3;
}
```

- **象限选择必须持久化**：若只按当前点位置就近吸附，拖动越过 45° 会静默换
  象限（silent retarget）。草案要求创建时确定 0/1/2/3 并持久化；constraint
  schema 需 additively 增加字段（`SKETCH_CONSTRAINT_KEYS` 白名单 + parser +
  RPC/IR 映射），或编码进受控 role（不推荐）。该项未定案，不能先实现。
- 绑定可用点实体或顶点；椭圆必须是 ellipse kind（非 ellipticalArc/circle）；
  失败码优先复用 `sketch/unsupported-binding`/`sketch/missing-binding`。
- 自动生成：`origin:"constructor"`、`inference.rule:"quadrant"`、可删除；
  提交时持久化，不在 UI 状态里隐藏。

**序列化/ID**：

- constraint ID 由命名服务分配、永不复用；bindings 顺序固定为角色顺序
  （sketchCurve/intersectionTarget；ellipse/quadrantPoint），顺序参与 canonical
  designHash。
- 同一 (kind, target, quadrantIndex) 重复约束应按 live 诊断处理（冲突/冗余），
  不得静默去重或覆盖。
- v1 DTO **不新增** kind；v2 新写；旧客户端遇到未知 kind 必须 fail-closed。

### 2.5 求解映射与失败语义（草案）

| 项 | 映射/规则 | 失败语义（现有码优先） |
|---|---|---|
| Intersection | 外部面/曲面与草图平面交线由 provider 解析；约束固定曲线/端点到交点；solver 只见解析后的目标 | 外部缺失/歧义/不穿平面 → `sketch/external-reference-unresolved`/`sketch/stale-binding`；零写 |
| Quadrant | 点到椭圆参数 0/π/2/3π/2 的对应轴点；按持久化 quadrant 选择分支 | 非 ellipse/无点/退化 → `sketch/unsupported-binding`/`sketch/missing-binding`；零写 |
| G1/G2/G3 | 不适用；不设置 continuity | 若请求 continuity → `sketch/continuity-kind-mismatch`（既有校验） |
| 幂等/确定性 | 同一设计+外部 revision 应得到同一求解输入/输出 | 非确定 → fail-closed/诊断，不缓存假结果 |
| 自动生成事务 | 约束与投影曲线/点同批写入；preview 零写 | `sketch/base-stale`/`sketch/edit-batch-invalid` |
| 删除外部源 | 约束失效并要求重选；不得静默删除约束或转 coincident | `sketch/missing-binding`/`sketch/stale-binding` |

> 求解器能力/一致性属于 S3 门；本 ADR 不宣称 G2/G3 或任何 solver 扩展已
> 批准。当前 `SKETCH_B1_IMPLEMENTATION_GATES` 仍把相关实现标为 pending/blocked。

实现级注意（源码核对）：

- `SolverNeutralSketchConstraint` 的键集是 `SKETCH_IR_CONSTRAINT_KEYS`
  （id/kind/bindings/dimension/continuity/origin/groupId/sourceOpId），**没有
  `quadrantIndex`，也没有 resolved external target 字段**。若 `quadrantIndex`
  或解析后的交点必须进入求解输入，需 additive 扩展 IR 键集，或把解析结果
  物化为稳定的 entity/vertex 绑定；不得把 UI 状态/几何缓存塞进 `bindings`。
- Intersection 的外部 `PersistentRefV2` 虽可随 bindings 进入 IR，但 solver
  不能解析面/曲面；MS/S4-EXTERNAL 必须先解析为稳定 entity/vertex 目标
  （或新增显式 resolved 字段），否则 worker 内会重复解析并产生非确定失败。
- 这些扩展都属于 S3/S4-EXTERNAL 接口，须与 `SKETCH_IR_CONSTRAINT_KEYS`、
  `SolverNeutralSketchConstraint` 和契约测试同批评审。

---

## 3. 自动生成 / provenance

- Quadrant 由推断/拖到/放到椭圆点时自动生成；提交时写一条
  `kind:"quadrant"`、`origin:"constructor"`、`inference.rule:"quadrant"` 的
  约束；不得只存在于 UI 状态。
- Intersection 由 Intersection 工具/投影生成；约束与投影曲线同批写入；
  `origin:"constructor"`、`inference.rule:"intersection"`。
- 删除投影曲线/外部引用时，约束 fail-closed/需重选；不得静默变成普通重合。
- Constraint manager 显示/筛选/删除按现有 Type/Mode/Status；自动约束可删。

---

## 4. 求解/几何

- Intersection：外部面/曲面与草图平面交线由 S4-EXTERNAL provider 解析；
  约束固定曲线端点/交点；随源几何更新；跨文档/版本后续。
- Quadrant：点在椭圆参数 0/π/2/3π/2 的轴交点；求解映射为点到椭圆轴点的
  约束；失败（非椭圆/无点/退化）fail-closed。
- 两者不产生新 entity；投影曲线/点由 entities/external 负责。
- 输出/Region：约束本身不产生 Region；投影曲线/点按所属实体规则参与。

---

## 5. 数据/事务/迁移

- 约束是设计事实；solved/诊断派生；自动生成约束提交时持久化，不隐藏。
- 一次创建/删除/自动生成 = 一 EditTxn；失败零写；preview 零写；undo 组 S2-06。
- v1 旧文档无新 kind；v2 新写；unknown kind/high version fail-closed；旧 fixture。
- 不把 intersection/quadrant 写进 v1 DTO 或 legacy `slotWidth` 等旧通道。
- 身份：约束/实体/外部引用 ID 由 S1；不得用局部 int/area index。

### 5.1 迁移 / 兼容 / 回滚（草案）

- **v1 双读**：v1 文档没有这两个 kind，`readSketchParams` 返回
  `legacySolvedSnapshot`；不得从旧 solved/诊断推断 intersection/quadrant。
- **v2 新写**：只有 v2 解析器 + 新 writer 才能写新 kind；旧 v2 parser 遇到
  未知 kind 报 `sketch/unknown-constraint-kind`（既有语义），必须 fail-closed。
- **不静默转换**：外部交点缺失时不得把 Intersection 改为 Coincident，或把
  Quadrant 改为普通重合；必须保留失败状态并要求重选。
- **未解析引用**：`SketchExternalRefV2.resolutionState` 的
  resolved/stale/ambiguous/unsupported 是显式状态；不得用 nearest/bbox 重新
  候选。外部 revision 变更按 pinned `sourceRevision` 判定 stale。
- **回滚**：关闭新 kind 创建 flag；已有 v2 行保留只读；旧客户端/旧 backend
  无法读时 fail-closed；不删除约束、不降级为旧 kind、不做 schema downgrade。
- **旧 fixture**：至少覆盖 v1 无新 kind、v2 未知 kind、外部缺失、Quadrant
  重复/冲突；旧 fixture 必须可回读且零写。

---

## 6. 验收

- Intersection：面/曲面交线、开放 Pierce/闭合 Intersection、更新、删除/重选、
  失败零写；Constraint manager 类型/状态。
- Quadrant：椭圆轴点自动生成、拖到/放到、删除/重建、失败；glyph/管理器。
- Catalog 18 行/契约测试/round-trip/旧 fixture；v2 默认 off 时行为。
- W0-A `SK-K17`（Intersection）与 Quadrant 行（**当前矩阵缺失，需新增或
  blocked-evidence**）live accepted 前不得标 `F`；`SK-K16` 是 Auto
  inference，不是 Quadrant。
- 5k 约束性能/取消；外部引用缺失/翻转 fail-closed。

### 6.1 测试与证据门（对应 W0-A / E0–E6）

| 门 | 内容 | 当前状态 |
|---|---|---|
| `SK-K17` Intersection | OS-UI/OS-DEF/OS-BEH/OS-ERR：面/曲面/边选择、开放 Pierce/闭合 Intersection、更新、删除/重选、失败 | `not-collected` |
| `SK-K16` Auto inference | 自动生成 provenance/Shift 抑制/图标；Quadrant 自动生成的相邻规则 | `not-collected` |
| Quadrant 行 | **矩阵无独立行**；需新增行并采集 OS-UI/OS-DEF/OS-BEH/OS-ERR，或显式 `blocked-evidence` | 缺失 |
| E0 | catalog 18/常量、严格 parser、unknown kind、旧 fixture、角色/quadrantIndex 校验 | 无实现 |
| E1 | 单元/StandaloneDb：选择输入/语义/失败/冲突/重复 | 无 |
| E2 | 真栈 e2e：创建/删除/自动生成/外部更新/冷开 | 无 |
| E3 | Onshape live 逐项 1:1 | 未 accepted |
| E4 | 约束/DOF oracle：状态、冲突、冗余、坐标/闭合 | 无 |
| E5 | 失败零写、undo/redo、push、冷重开、跨 scope | 无 |
| E6 | 5k 约束/1k 实体性能 | 数值待 Owner |

> **没有 accepted 不得标 `F`；本 ADR 批准不等于证据通过。** catalog 18 的
> 契约测试必须同时更新 `validateSketchConstraintCatalog` 的硬编码 16 与现有
> 测试断言，不能只放宽断言。

---

## 7. 备选方案

| 方案 | 结论 |
|---|---|
| 不新增 kind，用普通 coincident/tangent 模拟 | **拒绝**（无法表达外部交线/椭圆轴语义） |
| Quadrant 只做推断不持久化 | **拒绝**（冷开/诊断/删除不可重放） |
| Intersection 只生成曲线不加约束 | **拒绝**（不固定交点，下游漂移） |
| 两新 kind（本提案） | **提议** |

---

## 8. 开放问题

1. Intersection 绑定外部面/曲面/边的最小充分引用；side/role 名称。
2. Quadrant 是绑定点实体还是顶点；自动生成触发条件/抑制/删除。
3. 开放/闭合的判定与 Pierce/Intersection 切换；更新失败诊断。
4. 自动约束的 deletable/conflict/acceptedAsDriven 语义。
5. v2 catalog 16→18 的契约/测试/RPC/CCB；v1 不受影响。
6. 外部引用缺失/翻转/跨文档；性能/Region。

### 8.1 批准条件（草案；未满足前保持 Draft）

1. `SK-K17` 与 Quadrant（新增行或 blocked-evidence）W0-A 至少 `accepted`；
   没有 accepted 不得标 `F`、不得宣称 1:1。
2. 绑定语义定案：Intersection 外部面/曲面/边的最小引用与 role；Quadrant
   点实体 vs 顶点、`quadrantIndex` 持久化格式；重复/冲突/删除/accept-as-driven。
3. catalog 16→18 的契约变更通过：`validateSketchConstraintCatalog` 去硬编码、
   测试同步、per-kind 语义校验（不能只靠 min/max bindings）；旧 v1 DTO 不变。
4. 求解映射/S3 conformance：外部交点 provider 解析与 solver 输入边界、失败
   零写、确定性；G2/G3 仍按能力门，不能用本 ADR 冒充。
5. RPC/CCB：`applySketchEdit` external binding 扩展、`idMap`/错误码、shared→
   backend→web 同批；当前 1.89.0 不足以创建 Intersection。
6. 自动生成 provenance/可删除/冲突语义与 Constraint manager 一致；不隐藏、
   不静默去重、不静默翻转 driving。
7. 回滚/旧客户端 fail-closed 有测试夹具；不做 schema downgrade。

---

## 9. 不宣称

- 不宣称本 ADR 已批准/已实现/已产品启用；不宣称任何 schema/字段已冻结。
- 不宣称 Intersection/Quadrant 完成；当前 shared
  `MANUAL_CONSTRAINT_KINDS`/catalog 仍 16 行（含 dimension），无
  intersection/quadrant；Web `sketchIntersection` 仍 gated。
- 不宣称 `SK-K17` 或 Quadrant 已采集/已接受：`SK-K17` `not-collected`，
  Quadrant 无矩阵行、accepted=0；`SK-K16` 是 Auto inference，不是 Quadrant。
- 不宣称 G2/G3/求解器扩展已批准；能力门未通过前保持 gated。
- 不宣称本 ADR 改变 Gate/Stage/能力账本；G0 NO-GO、G1 formal 0/15、G2 未
  冻结、G3 未开始、Stage 1 未启动、无 release。
