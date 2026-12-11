# R-Sketch Relations Pattern 私有 materializer / persistence 证据（2026-12-10）

> 状态：**IMPLEMENTED-DEFAULT-OFF（private；无 Web/e2e/产品启用；非 CCB）。**
> 私有 `modeling-server` 工作树实现 + StandaloneDb 证据；`SKETCH_V2_RELATIONS`
> 默认 **off**；未 commit/push/release。Gate 不变：**G0 NO-GO、G1 formal 0/15、
> G2 未冻结、G3 未开始、Stage 1 未启动、无 release**。
>
> 依据：Draft `docs/architecture/ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`
> §3.2/§3.3/§3.4/§3.5/§4/§8，以及 shared 证据
> `R-SKETCH-RELATIONS-PATTERN-SHARED-EVIDENCE-2026-12-10.md`
> （shared `sketch-relations.ts` 1.90 列车已含 linear/circular pattern parser +
> `expandSketchRelationPlan`）。本文件只记录私有实现与实测结果，不复制源码，
> 不宣称任何 Onshape 1:1、求解器关系语义或产品可用性。

---

## 1. 实现范围（私有；默认 off）

在既有 Mirror 私有切片（`SketchRelationMaterializer` /
`SketchDesignEditBatch` / `SketchDesignPersistence` / `SketchV2Rpc`）之上
additive 扩展：

### 1.1 内部 op + RPC 映射

- 内部 `createRelation`/`updateRelation` 参数类型扩为 shared
  `SketchRelationParametersV1`（实现口径：`mirror`/`linearPattern`/
  `circularPattern`），`relationKind` 与 `parameters.kind` 必须一致；`slot`
  仍稳定 fail-closed。
- `SketchV2Rpc.mapSketchEditOpsV2` 不再对非 Mirror kind 预拒绝：三种 kind
  按 shared 严格 parser 已校验的参数映射进唯一 ordered batch；不新增 RPC
  方法，`idMap` 仍只回填 `draftKey → relationId`（`kind:"relation"`）。
- 私有 `normalizeSketchEditOps` 对 pattern 参数做二次严格校验（direction
  line/angle、distance、count、second、center entity/nominal、angle、
  `equalSpacing`、`reverse`、上限/总数）；`centered:true`、parallel 第二方向、
  全周 + `equalSpacing:false` 等语义仍由 shared 单一权威拒绝。
- `SKETCH_V2_RELATIONS=off` 行为不变：含 relation op 的批次稳定
  `sketch/relation-disabled`、零写；库内已有 `editRelations` 的设计保持只读。

### 1.2 Pattern 账本分配

- `index` 从 1 开始；index 0 是 seed 槽，不在账本、不是 relation-owned。
- `gridTotal = count * (second?.count ?? 1)`（linear）或 `count`（circular）；
  账本记录覆盖 `1..gridTotal-1`，`instanceKey = relationId:index`。
- **create**：一次分配全部 in-grid 记录（空 ID 数组，随后由 regeneration 填充）。
- **update**：count / second 变化只**追加缺失**的新记录；永不删除、永不重排、
  永不重编号既有记录。count 缩小后越界记录保持 `active` 并保留 ID；恢复
  count 时同一记录/`instanceKey`/ID 重新变为 effective-active。
- `skipped` 终态；`tombstoned` 仅诊断。RPC `skipRelationInstance` 仍按 shared
  规则只接受 `1..999`（index 0 是 seed 槽；Mirror instance 0 同样不可经 RPC
  skip）；内部 mirror 测试仍可直接 skip index 0（既有 Mirror 行为）。

### 1.3 Keyed ID 复用（Pattern；Mirror 保持位置规则）

- 新增 per-instance+seed 分配键：
  - `relation:<token>:instance:<index>:entity:<seedEntityId>`
  - `relation:<token>:instance:<index>:vertex:<seedVertexId>`
  - `relation:<token>:instance:<index>:constraint:<seedConstraintLocalKey>`
    （沿用既有 draft-constraint local-key 映射）
- placeholder / recording / allocation-backed final 三遍使用同一派生函数；同一
  key 在三遍请求/分配一致。
- 复用来源：用**批次前设计**再次调用 shared `expandSketchRelationPlan`，把上一
  账本的 `generatedKey → ID` 恢复出来，再对新计划按同一 generatedKey 复用。因此：
  - seed 几何/约束/尺寸编辑、参数（distance/angle/center/reverse 等）更新 →
    所有既有实例 ID 不变；
  - count 增加 → 只为新 key 分配；
  - count 缩小/恢复 → 越界实例 ID/`instanceKey` 原样保留并复用；
  - 新建 relation（本批次）无前态 → 全部分配。
- Mirror 不复用该 keyed 路径：保留原“数量不变则位置复用，数量变化整类新分配”
  规则，运行时输出与既有测试逐字节保持。

### 1.4 Regeneration（shared 单一几何权威）

- 每个 ACTIVE relation 在批次末尾重新调用 shared
  `expandSketchRelationPlan`；私有层只做 ID 复用/分配与 raw row 写入，无第二套
  几何实现。
- 每个 ACTIVE 实例（含 out-of-grid active，shared 标记
  `countInRange:false`）都重新生成；`skipped`/`tombstoned` 零生成、记录与
  生成行原样保留。
- 每实例原子替换其上一轮生成物（先删旧 ID 行，再写新行），并更新该记录的
  `entityIds`/`vertexIds`/`constraintIds`。生成实体 `origin:"relation"`、生成
  约束 `origin:"constructor"`、`groupId = instanceKey`；共享 seed 顶点按 shared
  计划保持同实例共享；复制约束的 dimension/continuity 原样。
- 展开失败（缺/非法 seed、方向/圆心在 seed 集、平行方向、退化、账本缺槽、
  精确重合、超限等）→ 稳定 `sketch/relation-*` 码、零部分结果。

### 1.5 逐实例 Active-set 过滤（Pattern 关键差异）

- `inactiveRelationProductIds` 从“relation 任一实例 active 即整条 active”改为
  **逐实例**：`state !== "active"` 的实例生成物全部排除；`active` 但
  `index >= gridTotal`（count 缩小后的越界 ghost）也排除；同 relation 的其他
  in-grid active 实例不受影响。
- gridTotal 从当前 relation 参数派生；Mirror 无网格上限，语义与之前完全一致。
- 该过滤函数同时用于 solver-neutral IR、`SketchOutputProducer`、
  `SketchV2FeatureConsumption` 重提取与 batch 设计，保证同一 active set。

### 1.6 引用保护

- `relationOwnershipSets.referencedEntityIds` 新增 pattern 引用几何：
  `direction.kind==="line"`、`second.direction`（linear）与
  `center.kind==="entity"`（circular）。删除这些实体（或 seed）在 relation
  仍存在时稳定 `sketch/entity-in-use`，与 Mirror axis/seed 同规则。
- 生成实体/顶点/约束仍禁止直接编辑/删除；删除 relation 仍做交叉所有权、
  用户约束绑定与下游特征 params 引用守卫。

---

## 2. 语义决定与边界

- Pattern index 0 = seed：不进入账本、不 relation-owned、不可 RPC skip。
- 越界 active 记录参与 regeneration（保持 ID/几何可恢复），但不参与
  solver/output/Region。
- 2D slot 坐标是当前参数的纯函数（`column = index % count`,
  `row = floor(index/count)`）；改变第一方向 count 会重排槽位坐标，但账本与
  ID 不变。该选择与 shared 证据 §7.7 一致，Onshape live 裁决（SK-E08）仍未定。
- `centered:true` 仍由 shared 显式拒绝；`equalSpacing`/`reverse` 步长语义完全
  采用 shared 实现。
- 生成约束是几何副本，不新增 solver-level relation；方向敏感约束在旋转实例上
  的求解语义仍属 SK-E07/E08 开放项。
- 删除或 skip 不写逐 ID tombstone receipt（沿用 Mirror 切片口径）；ID 永不复用
  由 NamingService 随机分配保证。

---

## 3. 改动文件（仓内相对路径）

私有仓（`luban-backend/modeling-server`）：

- `src/feature/SketchRelationMaterializer.ts`（pattern op、账本分配、keyed
  resolver、regeneration、逐实例 active 过滤、引用保护）
- `src/feature/SketchRelationMaterializer.test.ts`（Mirror 回归 + Pattern 测试）
- `src/feature/SketchDesignEditBatch.ts`（pattern 参数二次校验、pattern
  allocation key 的 placeholder/recording/final 接线、previousDesign 传递）
- `src/feature/SketchDesignPersistence.ts`（recording resolver 记录 pattern
  keys + 新 allocation descriptors）
- `src/feature/SketchV2Rpc.ts`（三 kind 映射；off gate 不变）

未改：`SketchRelationMode.ts`、shared 包、Web/UI、schema/RPC 版本
（`interfaceVersion` 保持 1.90.0）、solver-neutral IR schema。

公共仓：仅本证据文件。

---

## 4. 测试 / 类型检查（实测）

工作树：私有 `stage0b-gate-only-20261202`（含其它并行切片）；
Windows + `corepack pnpm@10`。

| 命令（`modeling-server`） | 结果 |
|---|---|
| `corepack pnpm@10 exec vitest run src/feature/SketchRelationMaterializer.test.ts` | **33/33 PASS**（20 项既有 Mirror 测试保留并通过，其中 gate 测试追加 pattern 零写断言；1 项原“pattern 作为保留 kind 拒绝”改为 `slot` 拒绝；12 项 Pattern/undo） |
| `corepack pnpm@10 exec vitest run src/feature/SketchDesignPersistence.test.ts src/feature/SketchDesignPersistence.solverPort.test.ts src/feature/FeatureRpcImpl.sketchV2.test.ts src/feature/FeatureRpcImpl.sketchV2Output.test.ts src/feature/SketchOutputProducer.test.ts src/feature/SketchV2FeatureConsumption.test.ts` | **188/188 PASS** |
| `corepack pnpm@10 exec vitest run`（全量私有） | **382 files passed / 1 skipped（383）；4776 passed / 1 expected fail / 24 skipped（4801）；0 failed；exit 0**；Duration 234.59s |
| `corepack pnpm@10 exec tsc --noEmit -p tsconfig.json` | **PASS** |
| `corepack pnpm@10 exec eslint`（5 个改动文件） | **PASS** |

新增 Pattern 覆盖：

- create：linear 1D、linear 2D（row-major 账本 complete）、circular
  entity/nominal center、`equalSpacing` true/false、`reverse`；设计经严格
  parser 回读，relation/生成 ID 均 canonical；idMap 仅 relation。
- update：seed 几何编辑 + relation distance 更新 → 全部生成 ID/顶点/约束 ID
  不变；count 2→3 仅新增 index 2；count 缩小保留越界 active 记录/ID 并从
  solver IR / `filterActiveRelationProducts` 排除；count 恢复复用同一 ID/
  `instanceKey`；second direction add/remove → 既有实例 ID 稳定、越界 ghost
  被过滤、恢复后同 ID。
- invalid update：count<2、`centered:true`（`sketch/edit-batch-invalid`）、
  parallel 第二方向、kind 不可变（`sketch/relation-invalid`）→ revision/
  designHash 不变（零写）。
- skip：只过滤被 skip 实例，兄弟 active 实例仍进 solver/output；重复 skip
  幂等；后续 count 增加只新增槽位、绝不复活 skipped 实例；index 0/缺失
  index fail-closed；RPC index 0 与 Mirror instance 0 均被 shared 请求
  parser 以 `rpc-v2/invalid-sketch-edit-op` 拒绝。
- delete / protection：seed/direction/center 删除被 `sketch/entity-in-use`
  阻止；生成实体直改被 `sketch/relation-owned-edit` 阻止；delete relation
  删除行与全部生成物后引用几何可删除。
- undo/redo：pattern 批次整体撤销/重做后 relation 与生成 ID 一致。
- output shadow oracle：linear pattern 3 实例 → 3 个 circle Region；count
  缩小 → 2 个（越界 ghost 不入 solver/output）；恢复 → 3 个。
- RPC round-trip（真实 `LubanFeatureRpcImpl` + StandaloneDb）：
  create → update → skip → delete pattern；`idMap.kind:"relation"`；
  非法 skip 零写。

### Mirror 回归

- Mirror 的 schema、账本、展开、ID 复用与 active 过滤语义未改；既有 20 项
  Mirror 测试全部通过（含 designHash、undo/redo、cold reopen、preview、
  delete guard、output Region oracle；gate 测试在不改 Mirror 断言的前提下
  追加了 pattern 零写断言）。
- 唯一调整：原“pattern kind 作为保留 kind 被内部 normalizer 拒绝”的断言在
  pattern 实现后不再成立，改为验证仍保留的 `slot` kind 被稳定拒绝。该项不
  涉及 Mirror 行为。

---

## 5. 零写 / Undo / 账本规则

- 所有 relation op 留在同一 ordered batch；materialize 失败在 EditTxn 内抛错，
  设计 aspect、revision、designHash、CommandJournal/OpLog 均不落盘；测试以
  revision + designHash 断言。
- 成功批次仍是一次 `txn.end("save")`：relation 行、生成物、solve summary 与
  journal 投影同事务提交；iTwin undo/redo 以整批为单位（新增 pattern undo/
  redo 测试）。
- 账本规则：index 只分配一次；`instanceKey` 必须 `relationId:index`；
  每个 in-grid slot 恰有一条记录；active 记录至少一个生成实体；generated ID
  全局唯一且只属于一条记录；seed 列表实例级一致。
- Pattern keyed 分配使 placeholder/recording/final 三遍一致；recording pass
  只请求真正新 key，final pass 不出现缺失 allocation。

---

## 6. 已知缺口 / 非本切片

1. **Web/UI**：无 pattern 工具、gizmo、对话框、预览 builder、`Edit pattern`、
   Delete→skip 交互；无 Web 预览/提交证据。
2. **真栈 UI e2e**：本切片只有私有 StandaloneDb + 真实 RPC handler 测试；无
   isolated true-stack / 浏览器 e2e。
3. **SK-E08 live 语义**：circular step（`angle/count` vs `angle/(count-1)`）、
   `centered`、2D count 变化是否重排槽位、`equalSpacing`/`reverse` 的 Onshape
   1:1 对应关系仍未 live 裁决；实现完全采用 shared 当前契约。
4. **2D count-remap**：ID/记录稳定，但槽位坐标随当前 count 重算（见 §2）。
5. **输出/Region 证据**：只有 shadow producer oracle；无真栈 output/Region、
   无 `RegionRefV2` pin 失效/重解析、无 `sketch/relation-skipped-reference`
   生产者。
6. **求解器**：IR schema 不变；无 solver-level relation；旋转/镜像后的方向
   敏感约束语义、驱动/从动尺寸、实例上再加约束均未实现。
7. **CCB / 配对发布**：pattern RPC scope、失败码、账本不变量、flag 名/默认值、
   shared→backend→web 同步发布均未签字；默认 off，无 release。
8. **Tombstone receipt**：deleteRelation 仍为硬删除 + 随机 ID 不复用，不写
   逐 ID tombstone 证据。

---

## 7. 回滚

- **运行时**：保持 `SKETCH_V2_RELATIONS=off`（默认）即可让 relation 写入稳定
  拒绝；已含 `editRelations` 的设计保持只读，不 strip/downgrade。无需数据迁移
  或 schema 回滚（pattern 行只会在 on 时写入）。
- **代码**：回退 §3 列出的 5 个私有文件（Pattern 扩展全部与 Mirror 切片同
  commit 面），并删除本证据文件；shared 包与 RPC `interfaceVersion` 未变，
  不需要 paired release 回滚。
- **数据**：on 状态下已写入的 pattern relation 文档在回退后仍可严格读；写面
  在 gate off 下拒绝，不会静默丢弃 relation 行。
