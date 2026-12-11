# C2-W04 — v2 矩形批次 draftVertex 绑定修复证据（缺陷 A，2026-12-10）

> 状态：**缺陷修复完成（私有 materializer 定向单测 + StandaloneDb applySketchEdit
> 断言）；默认 off 行为不变；未 commit / push / publish；未运行真栈 UI e2e
> （主会话随后统一重跑）；未改 e2e spec；Gate 不变（G0 NO-GO、G1 formal 0/15、
> Stage 1 未启动、无 release）。**

依据：`docs/architecture/C3-V2-HOLE-WEB-UI-E2E-EVIDENCE-2026-12-10.md` §5 缺陷 A。
该 e2e 记录：生产 `Sketch.Rectangle` / `Sketch.CenterRectangle` 两点提交后服务端
稳定返回 `sketch/edit-batch-invalid`，IPC 诊断帧原因为 `sketch/missing-binding`
（“vertex binding `<lbid_…>` does not exist”），路径
`constraints[5].bindings[1].ref.vertexId`，矩形 0 实体落库。

---

## 1. 根因（已最小复现）

**Web payload 与 shared 严格 parser 均正确；缺陷在私有 materializer 的
draft→materialized ID 映射。**

- Web（`luban-cad/apps/web/src/modules/part-studio/tools/sketch/sketch-primitive-v2-logic.ts`）
  为轴对齐矩形发出 11 ops：4 line（角点共享顶点由 `vertexAttachments` 表达，
  如 `lBC.start ← lAB.end`）+ 1 中心 point + parallel×2、perpendicular、
  horizontal、midpoint×2。两条 midpoint 的 `draftVertex` 绑定引用了**同批共享
  角顶点**（第二条 midpoint 绑定 `lBC.start`，而 `lBC.start` 附着在 `lAB.end`）。
- shared `parseSketchDefinitionV2` 对共享顶点是 owner-specific 语义
  （`sketchVertexRoleForEntity`），只要绑定指向真实存在的共享 vertex ID 即通过；
  `sketch/missing-binding` 是对**真正不存在 ID** 的 fail-closed，不是误判。
- 私有 modeling-server 的 `SketchDesignEditBatch.ts` /
  `materializeEditedSketch`：
  - 实体物化阶段正确沿附着链解析（`resolvedRoleVertices`）；
  - 但 `resolveNewConstraint` 对 `draftVertex` 绑定**绕过了该映射**，直接按
    `(draftKey, role)` 调用原始 id resolver（修复前该调用位于 `materializeEditedSketch`
    的旧 `resolveNewConstraint` 实现中）；
  - 附着角色按 SK-C13 契约**不分配** NamingService ID（
    `SketchDesignPersistence.applySketchEdit` 的 descriptor 构建显式跳过
    `vertexAttachments` 的角色）。因此：
    - 事务外 solve probe 使用 placeholder resolver，会为 `rect:l2:"start"`
      **新铸**一个从未进入 materialized design 的 ID → 严格 parser 报
      `sketch/missing-binding`（e2e 观测），整批 `sketch/edit-batch-invalid`；
    - 事务内 final materialization 若到达该步，allocation resolver 会因
      `missing NamingService allocation` 抛错。
- 复现（修复前）：新增私有测试构造与 web 完全同形的矩形批次后，
  `parseSketchDefinitionV2` 的失败与 e2e 逐字一致：
  `sketch/missing-binding@constraints[5].bindings[1].ref.vertexId`
  （该文件当时 28 tests：26 pass / 2 fail；Rectangle 与 CenterRectangle 两条）。
  AlignedRectangle 无 midpoint/中心点，不受影响（与 e2e §5 缺陷 C 观察一致）。

## 2. 修复

私有 `SketchDesignEditBatch.ts`：

1. `resolveNewConstraint` 增加 `draftVertexId(draftKey, role)` 回调，`draftVertex`
   分支不再走原始 `resolver.vertexId`。
2. `materializeEditedSketch` 用实体物化阶段构建的 `resolvedRoleVertices`
   （附着链的最终 vertex ID）实现该回调；查不到时抛
   `SketchMaterializeError("sketch/draft-key-unresolved", reason
   "unknownDraftRole")` 并映射为结构化失败——**真正无效的 draft 引用仍
   fail-closed**。
3. 约束物化循环捕获 `SketchMaterializeError` 并返回 `failure(...)`（含
   missing allocation 等物化错误），不再以未捕获异常逃逸。

未做：放宽 parser、删除约束、为附着角色新增 allocation、改 shared 契约/schema、
改 web payload。共享顶点仍是同一持久 ID（单一事实源）；约束绑定使用
`entityId = 绑定方 draft 实体`、`vertexId = 共享顶点最终 ID`、`role = 绑定方角色`，
与 shared parser 的 owner-specific 角色校验一致。

## 3. 测试与真实计数（2026-12-10，本工作区）

改动文件（私有仓）：

| 文件 | 变更 |
|---|---|
| `SketchDesignEditBatch.ts` | 根因修复（约束 draftVertex 沿附着链解析 + 结构化失败） |
| `SketchDesignEditBatch.sharedVertex.test.ts` | 新增 5 tests：Rectangle / CenterRectangle / AlignedRectangle / 无效引用负例 / final allocation resolver |
| `SketchDesignPersistence.test.ts` | 新增 1 个 StandaloneDb `applySketchEdit` 矩形批次测试；`lineEntity` 增加可选 attachments |

公共仓：仅本证据文档。

覆盖内容：

- 三种矩形与 web 实际批次同形（draftKey/顺序/角色逐项一致）：
  - 4 line 共享角顶点（`l2.start===l1.end`、`l3.start===l2.end`、
    `l4.start===l3.end`、`l4.end===l1.start`），每个共享角只有 1 条 vertex 行，
    `sharedOwners` 精确；
  - 轴对齐变体 5 实体 / 5 顶点 / 6 约束（含 2 midpoint）；中心点几何/顶点正确；
  - aligned 变体 4 实体 / 4 顶点 / 3 约束（无中心点/midpoint，行为不变）；
  - midpoint 绑定解析到共享角最终 ID（`rect:c6` 的 `bindings[1]` 即 e2e 失败点）；
  - idMap：附着角色不产生第二条行（共享角只有 lineage owner 的派生 key）；
  - final allocation resolver（附着角色无 allocation，复刻
    `SketchDesignPersistence` 规则）物化 + 严格 parse 成功；
  - 负例仍 fail-closed 且零写：未知 draftKey / draft 实体无该角色 / 前向 draft
    引用 → `sketch/draft-key-unresolved`；不存在的 stable vertex →
    `sketch/stale-binding`；base design 逐字节不变。
- StandaloneDb（`applySketchEdit`，deterministic test-double solver）：
  web 同形矩形批次一次事务提交成功（revision+1），读回设计 5 实体 / 5 顶点 /
  6 约束、共享角 `sharedOwners`、`rect:c6` 绑定共享顶点均持久化；idMap 规则一致。

命令与结果：

| 命令 | 结果 |
|---|---|
| `npx vitest run src/feature/SketchDesignEditBatch.sharedVertex.test.ts` | **1 file / 29 tests PASS** |
| `npx vitest run src/feature/SketchDesignPersistence.test.ts` | **1 file / 33 tests PASS** |
| 定向 6 套件（sharedVertex、conicRho、Persistence、Persistence.solverPort、FeatureRpcImpl.sketchV2、SketchSolveWorkerDispatcher） | **6 files / 146 tests PASS** |
| A2 fitSpline conformance + spike-c13（sharedVertexOps、solvedLineageRestamp）+ CommandJournalIntegration | **4 files / 46 tests PASS** |
| A1 fitSpline conformance 单独运行 | **1 file / 8 tests PASS** |
| `npx tsc --noEmit`（modeling-server） | PASS |
| ESLint（3 个改动文件） | PASS |

备注（诚实登记）：上述 5 文件合并运行时
`SketchFitSplineA1WorkerConformance.test.ts` 曾因 iTwin `ClassRegistry`/
StandaloneDb schema 注册的测试隔离问题（`StandaloneDb.getJsClass` 递归）失败；
单独运行 8/8 通过，与本修复无关。未运行真栈 UI e2e / native / 冷开。

## 4. 仍开放 / 不宣称

1. **真栈 UI e2e 未重跑**：本修复只证明批次不再因共享 draft 顶点绑定被
   parser/materializer 拒绝；C3 e2e 的 10×10 矩形用例还需缺陷 B（尺寸子族）与
   缺陷 C（line 轮廓 0 Region）修复后才能到达 500−5π。
2. **真实 worker 求解/输出未在真栈复验**：代码路径支持 midpoint 三点式与
   “每唯一 vertex 一个 legacy point”的共享顶点映射，并有 solved-lineage
   restamp；本次未在隔离真栈/ native worker 上重跑矩形批次。
3. 未改 web（payload 已正确）、shared 契约/schema/parser、capability 注册表、
   `docs/README.md` 或其它总表；默认 off 不变；无 Gate/Stage/release 变化；
   无 commit/push/publish。
