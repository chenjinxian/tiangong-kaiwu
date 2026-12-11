# C2-W08 — Split 共享端点边 `sketch/entity-in-use` 批次序修复证据（缺陷 D1，2026-12-10）

> 状态：**缺陷 D1 修复完成（私有 materializer 定向单测 + StandaloneDb
> `applySketchEdit` + 真实 native slvs solved/output 断言）；默认 off 行为不变；
> 未启用能力；未改 web/shared；未 commit / push / publish；未运行真栈 UI e2e
> （主会话随后统一重跑）；Gate 不变（G0 NO-GO、G1 formal 0/15、Stage 1 未启动、
> 无 release）。**

依据：`docs/architecture/C2-W08-TRIM-SPLIT-UI-E2E-EVIDENCE-2026-12-10.md`
§4 / §8 缺陷 D1。该 e2e 记录：生产 `Sketch.Split` 对矩形底边（两端点是
共享角顶点）只发出 **1 个** `applySketchEdit` 批次，MS 稳定拒绝
`sketch/entity-in-use`（`entity <old-edge> is an attachment target of new
entity v2split:c1`），零写；单 owner 直线 Split 基线成功。

---

## 1. 根因（已最小复现）

**Web Split 计划与 shared 严格 parser 均正确；缺陷在私有 materializer 的
`deleteEntity` 校验用“附件载荷里的旧 `entityId`”判断占用，而不是用同批
transfer 之后的所有权/lineage。**

- Web（`luban-cad/apps/web/src/modules/part-studio/internal/sketch-v2-edit-tools.ts`
  `planSplitLine`）对共享端点边按 W-08 顺序发出同一个有序批次：
  1. `deleteConstraint`（绑定目标边/其顶点的约束，显式删除、不级联）；
  2. `createEntity`（新段 1，`vertexAttachments.start → 原边起点`）；
  3. `createEntity`（新段 2，`vertexAttachments.start → 新段 1 的 draftVertex.end`，
     `vertexAttachments.end → 原边终点`）；
  4. `transferVertexLineage`（对**lineage root 是被删边**的角点，把 root
     转给既有 co-owner）；
  5. `deleteEntity(原边)`。
  附着载荷的 `target.entityId` 是**创建时**的 `vertex.ownerEntityId`；当被删边
  是角点的 lineage root 时，载荷写的正是这条即将被删的边。
- 私有 `SketchDesignEditBatch.ts` 的 `deleteEntity` 校验（修复前）逐条扫描同批
  新建实体的 `vertexAttachments`：只要 `target.entityId === 被删实体` 即抛
  `sketch/entity-in-use` / `entityInUseByDraftAttachment`。该扫描发生在
  `transferVertexLineage` **之后**（批次有序），却没有读取 transfer 后的
  `ownerEntityId`/转移记录，因此同批已显式转移的角点仍被判定为占用 →
  共享端点边（矩形/闭合链）Split 在 `deleteEntity` 步失败；事务保证零写。
- 复现：新增私有单测按 e2e 同形批次（4 line 共享角矩形，被删边是两个角点的
  lineage root）构造；临时关闭 lineage 感知分支时，正例与“先删约束再 Split”
  用例以与 e2e 相同的稳定错误文案失败：
  `sketch/entity-in-use` — `entity <old-edge> is an attachment target of new
  entity v2split:c1`。恢复修复后全部通过。

## 2. 修复（批次后所有权 / lineage 解析）

私有 `modeling-server/src/feature/SketchDesignEditBatch.ts`：

1. `DraftState` 新增 `transferredVertexIds: Set<string>`；每个成功执行的
   `transferVertexLineage` 记录被转移的 `vertexId`（按有序批次即时生效）。
2. `deleteEntity` 对“新建实体附件载荷指向被删实体”的检查改为按**批次后
   lineage** 判定：仅当目标顶点
   - 仍存在且未被同批 `mergeVertices` tombstone；
   - 在本批更早已被 `transferVertexLineage` 显式转移；
   - 当前 lineage root 已不是被删实体（`ownerEntityId !== op.entityId`）
   时才允许删除。其余一律保持 `sketch/entity-in-use` /
   `entityInUseByDraftAttachment`（错误码与文案不变）。
3. 物化阶段沿用原语义：转移只改 root/role，顶点 **ID 不变**；新实体通过
   `vertexAttachments` 以 co-owner 身份加入同一稳定顶点；`idMap` 对附着角色
   返回既有稳定 ID（不新铸）；Split 断点由新段 1 的未附着 `end` 新铸，并被
   新段 2 的 `draftVertex.start` 共享。

**未放宽（fail-closed 保持）**：

- 未转移的附件目标（含仅转移一个角点、附件指向被删 co-owner 而非 root、
  转移链最终落在另一个被删实体）仍稳定 `sketch/entity-in-use` 或
  `sketch/edit-batch-invalid`（`lineageRootDeleteRequiresTransfer`）；
- 既有/本批约束引用被删实体仍 `sketch/entity-in-use`（W-08 要求客户端在同批
  先 `deleteConstraint`）；外部引用、附件身份扫描、root-delete 守卫均不变；
- shared parser / RPC 契约 / schema / web payload 未改。

## 3. 测试与真实计数（2026-12-10，本工作区）

改动文件（私有仓，均未 commit/push）：

| 文件 | 变更 |
|---|---|
| `modeling-server/src/feature/SketchDesignEditBatch.ts` | 根因修复（批次序 lineage 解析附件目标） |
| `modeling-server/src/feature/SketchDesignEditBatch.sharedVertex.test.ts` | 新增 6 tests：W-08 共享端点 Split 正例 + 5 个 fail-closed 负例/变体 |
| `modeling-server/src/feature/SketchDesignPersistence.test.ts` | 新增 1 个 StandaloneDb `applySketchEdit` 测试（Split + 事务 undo/redo + 冷开）；`createEmptyV2` 增加可选 solver mode |
| `modeling-server/src/feature/SketchOutputProducer.test.ts` | 新增 2 tests：确定性 solve seam 的 split→Region；真实 native slvs 的全约束 split→solved→Region |

公共仓：仅本证据文档。

覆盖内容：

- **单测（materializer，35 tests / 6 new）**
  - 正例（e2e 同形批次）：4 共享角矩形中 Split 一条“两个角点均为 lineage
    root”的边；同批 create(attach) ×2 + transfer ×2 + delete。结果：旧边退役、
    5 实体；原 4 角 vertex ID 全部保留且各一条 vertex 行；两个角点 root
    转给 co-owner（role 精确）；split 处为**新铸共享顶点**（owner=新段 1，
    `sharedOwners=[{新段 2, start}]`）；idMap 附着角色返回既有稳定 ID；
    base design 逐字节不变。
  - 负例：同批无 transfer → `sketch/entity-in-use` /
    `entityInUseByDraftAttachment`，零写；仅转移一个角点 → 同上（逐角点
    判定）；附件指向被删 co-owner（非 root）且无转移 → 同上（不整体放宽）；
    既有约束未先删 → `sketch/entity-in-use`，同批先 `deleteConstraint`
    后成功（W-08 语义）；transfer 后再删新 root → 稳定
    `lineageRootDeleteRequiresTransfer`，零写。
  - 旧语义探针：临时禁用 lineage 感知分支时，正例与“先删约束再 Split”
    两例以 e2e 相同错误（`entityInUseByDraftAttachment` /
    “entity … is an attachment target of new entity v2split:c1”）失败
    （证明复现同一缺陷）。
- **StandaloneDb（`SketchDesignPersistence.test.ts`，34 tests / 1 new）**
  - 4 line 共享角矩形 + 1 个绑定旧边的 horizontal 约束 → Split 批次
    （deleteConstraint → create/attach ×2 → transfer ×2 → delete）一次事务
    提交：revision+1、journalSeq+1、solve `solved`（deterministic test-double）、
    idMap 角点复用；读回 5 实体、旧边退役、4 角 ID 保留、split 顶点共享。
  - 标准事务 undo（`reverseSingleTxn`）回到 4 边 + 1 约束；
    redo（`reinstateTxn`）恢复同一新段/共享 split 顶点 ID；
    冷开（`StandaloneDb.openFile`）后 identity/hash/几何一致。
- **Solve / output（`SketchOutputProducer.test.ts`，41 tests / 2 new）**
  - 确定性 solve seam（明确标注为 test double）：Split 批次提交 →
    enforce 产出 **1 Region、area=100、5 条 edge token**、1.0.5 envelope。
  - **真实 native slvs（`NativeInProcessHost` + 真实 dispatcher）**：
    Split 批次本身以 under-constrained 合法提交；随后一个全约束批次
    （fix + horizontal ×2 + vertical + parallel + perpendicular + 3 个
    axis dimension，全部引用 split 后稳定顶点/实体）→ **solved、dof 0、
    outputEligible=true**；enforce → **1 Region、area≈100、5 条 edge token**。

命令与结果：

| 命令 | 结果 |
|---|---|
| `vitest run src/feature/SketchDesignEditBatch.sharedVertex.test.ts` | **1 file / 35 tests PASS**（6 new） |
| `vitest run src/feature/SketchDesignPersistence.test.ts` | **1 file / 34 tests PASS**（1 new） |
| `vitest run src/feature/SketchOutputProducer.test.ts` | **1 file / 41 tests PASS**（2 new） |
| 相关 9 套件（sharedVertex、conicRho、Persistence、Persistence.solverPort、Persistence.createWithElement、OutputProducer、OutputUndoGroup、FeatureRpcImpl.sketchV2、SketchV2DeletePersistence） | **9 files / 206 tests PASS** |
| 全量 `vitest run`（modeling-server，默认文件并行） | **378 files passed \| 1 skipped；4721 passed \| 1 expected fail \| 24 skipped（4746）**，exit 0，172.7 s |
| `vitest run --no-file-parallelism`（sharedVertex + Persistence + OutputProducer） | **3 files / 110 tests PASS**（并行 flake 复验，无失败） |
| `tsc --noEmit`（modeling-server） | PASS |
| ESLint（4 个改动文件） | PASS |

未运行：隔离真栈 harness / 真栈 UI e2e / 浏览器 / Docker（由主会话统一复跑）。

## 4. 边界与仍开放

1. **真栈 UI e2e 未重跑**：本修复只证明 MS 不再因批次序附件载荷拒绝共享端点
   Split；C2-W08 的矩形 Split cell 需主会话按原 spec 复跑确认。
2. **D2（Split 后的产品约束语义）仍开放**：W-08 Split 计划会同批删除绑定旧边/
   其顶点的约束，且**不会重建**这些约束；因此 Split 后设计可能合法地变为
   under-constrained（output `unavailable`、Extrude fail-closed）。本切片的
   native 测试用**后续显式约束批次**证明该 5 段闭环可重新 fully constrain
   （solved/dof 0/Region area 100），但不代表 Split 工具本身会保持 solved。
   e2e 请求的 “Split 后仍 solved / region=1 / extrude 500” oracle 是否成立，
   属产品/W-08 约束重建语义，需另行裁决。
3. **Extend 闭环**：`C2-W08` §6 的 BLOCKED 项（Extend 不创建共享顶点身份，
   坐标重合不闭环）不在本切片，保持开放。
4. Split 圆/弧、Trim 中间段/拖扫、Offset/Fillet/Chamfer、外部/投影目标等
   未覆盖项不变。
5. 未改 `docs/README.md` 或其它总表；默认 off；未启用能力；无 Gate/Stage/
   release 变化；无 commit/push/publish。
