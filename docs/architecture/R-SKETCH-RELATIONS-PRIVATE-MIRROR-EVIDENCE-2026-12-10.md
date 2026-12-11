# relations 私有 materializer（Mirror）证据（2026-12-10）

> 状态：**私有 backend 工作树实现 + StandaloneDb/定向证据；默认 off；不是
> AIRR/ADR/CCB 批准、不是实现授权、不是产品启用、不是发布、不是 1:1。**
> 公共仓只记录类别级事实；私有源码、路径与证据留在私有仓。
> Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。

依据 shared 切片 `R-SKETCH-RELATIONS-SHARED-MIRROR-EVIDENCE-2026-12-10.md`
与 Draft ADR `ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`。

---

## 1. 门控

- 新私有 gate **`SKETCH_V2_RELATIONS=off|on`**：缺省/空/非法 = off；显式 on 才启用。
- off：RPC `applySketchEdit` 在 shared 严格解析后、目标草图读写前，对
  relation 批返回稳定 **`sketch/relation-disabled`**、零写；persistence 二次
  防御（off + relation op 或设计已含 `editRelations` 的只读行）同样稳定拒收，
  不 strip、不降级。
- on 不改变 `RPC_SKETCH_V2_MODE`/solver/output/create/delete 等既有默认 off。
- 不新增第二写 RPC；`interfaceVersion` 保持 1.90.0（CCB 未签）。

## 2. op 映射与 materializer

- `applySketchEdit` 将 shared `createRelation`/`updateRelation`/`deleteRelation`/
  `skipRelationInstance` 映射为私有内部 op；`idMap` 仅返回
  `draftKey → relationId`（`kind:"relation"`；`instanceKey` 不进 idMap）。
- **create**：先应用普通 op，最后用 shared `expandSketchRelationPlan` 展开；
  同一 EditTxn 内经 NamingService 分配 `sketchRelation` relationId 及生成
  实体/顶点/约束稳定 ID（确定性 localKey、不复用），写入 `editRelations`
  账本（index 0、`instanceKey=relationId:0`、state、seed/ID 列表）、
  `origin:"relation"` 实体/顶点、仅 seed 内部约束复制
  （`origin:"constructor"`、`groupId=instanceKey`）；失败零写。
- **update**：mirrorLine 参数全量替换并同批重新展开；任意批次（含普通 seed
  几何/尺寸编辑）都会对全部 active relation 同事务 regeneration；生成物类别
  数量不变 → 复用旧 ID；数量变化 → 新 ID、旧行移除。
- **skip**：active→skipped 终态，账本/ID 保留；solver-neutral IR 与 output/
  Region 提取按 active 过滤排除；重复 skip 幂等，无 unskip。
- **delete**：同事务硬删 relation 与生成实体/顶点/约束；非 relation 约束引用
  → `sketch/entity-in-use`；下游特征 params 精确扫描（preflight + 事务内
  复查）→ `sketch/entity-in-use` 零写；不写逐 ID tombstone receipt（开放项）。
- 保护：生成几何直改、用户约束绑定生成几何、seed/axis 删除或结构修改均
  稳定 fail-closed；`SolverNeutralSketchIR` 不新增 relation 记录；output
  producer 与 v2 profile 消费使用同一 active 过滤。

## 3. 测试（真实计数）

- 私有 `tsc --noEmit` PASS；改动文件 eslint PASS。
- 新 materializer StandaloneDb 套件 **21/21 PASS**：create line/circle/arc、
  update/seed regen、约束结构变化、skip/delete、下游引用、负例、undo/redo、
  冷开、预览零写、RPC `idMap.kind:"relation"`、output shadow（2 圆 → skip 1 圆
  的 4π 面积 oracle）。
- 相关全量：`Sketch*.test.ts` **58 files / 705 tests PASS**；
  `FeatureRpcImpl*.test.ts` **16 files / 224 tests PASS**；均无 flake。
- 另有定向：persistence 34、sketchV2 RPC 44、output producer 41、
  consumption/editBatch/v2Write 74、lifecycle 71、output/region 81、
  RPC output/migration/expression 29、naming 31、D-07 10（未回退）。
- 说明：58 文件全量执行时 relation 测试为 19 例；随后新增 2 例仅定向重跑
  21/21，未重跑该全量。

## 4. 仍开放 / 风险

1. **真栈/3D 体积 oracle** 未运行：relation 的 Web 入口刚由另一 Web 切片提供
   （`VITE_SKETCH_V2_RELATIONS=enforce`），需隔离真栈 UI e2e 证明镜像 Region/
   拉伸体积/undo/冷开。
2. Pattern（linear/circular）、Slot、Transform 未实现；当前 union 预留并
   fail-closed。
3. 显式 Naming tombstone receipt 未写；“约束集合同数量替换”会复用 ID。
4. Mirror skip 最终语义、solver 拖动传播/post-solve projection、RegionRef 重 pin
   待 SK-E07/live 证据。
5. Naming kind/失败码/上限/flag/回滚演练需 CCB/ARB。
6. 默认 off、未产品启用、无 capability 翻转、无 release。

## 5. 不宣称

- 不是 relations ADR/CCB 批准，不是 Mirror 完成/full/1:1，不是 Web 真栈证据，
  不是 C5 开始；不改变 Gate/Stage/能力账本。
