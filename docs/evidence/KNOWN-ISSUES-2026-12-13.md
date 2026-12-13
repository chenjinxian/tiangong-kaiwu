# 已知问题登记（2026-12-13）

> **状态：OPEN（产品未修）；owner：SP6 前端与交互。**
> 本文件只登记已知产品限制与 test-only 规避，不改变能力状态、Gate、S5 结论或发布证据。
> 不包含私有源码、私有绝对路径、token/密钥、客户数据或 native 构建证据。

## KI-2026-12-13-01：纯 Bottom 视图面拾取回退可能解析到平行顶面

| 项 | 值 |
|---|---|
| 发现 | S5 e2e Batch 1（`luban-cad/apps/web/e2e/draft-ui.spec.ts`），2026-12-13 真栈运行 |
| 影响面 | 纯 **Bottom** 标准视图中点击与视图平行的面（20×20×10 盒体的顶/底面投影完全重合）；客户端面拾取回退可能把底面点击解析为顶面 |
| 触发条件 | `OnshapeSelectTool.pickFaceUnderCursor` 以 `getBodySubEntities(Face)` 枚举面并按屏幕距离优先选择；产品 BRep 读面注释说明原生缓存需先做一次 Edge 查询才会填充 Face 列表（`brep-topology.ts`），该回退未预热；平行面屏幕距离并列时可能留下顶面候选 |
| 产品代码 | `luban-cad/apps/web/src/modules/part-studio/tools/modeling/OnshapeSelectTool.ts`（`pickFaceUnderCursor`）；`luban-cad/apps/web/src/modules/part-studio/internal/brep-topology.ts`（Edge 预热说明） |
| 观察到 | Bottom 视图 hover/click 的 `IModelApp.accuSnap.currHit.hitPoint` 已在底面（z≈0），选择仍解析为同一顶面；2026-12-13 已记录的本地运行（`200848`/`203140`/`204739`/`210638`/`211834`）中底面点击均解析到顶面（`200848` 先在顶/底同一断言失败；其余走 test-only 规避，`210638`/`211834` 带 `known-issue` annotation）。顶/底面 sub-entity id 随 body 重建变化，需按几何（z 范围）而非 id 识别底面；未观察到 UI 点击直接得到正确底面的运行记录 |
| 影响 | 需要从纯底部拾取底面的测试/交互可能误选顶面；不涉及参数化写管道，不产生静默写或错误事务 |
| Test-only 规避 | `e2e/draft-ui.spec.ts`：先做确定性悬停落定（`accuSnap.currHit.hitPoint` 与目标点 ≤0.5 mm 才按下）；若点击仍解析到顶面，使用既有 dev 观测面 `__lubanE2EExamples.readFaceHandles`（只读、与 BRep 显示同通道）按 z 平面范围找到底面 `subEntityId`，再经公开 `resolveFaceRef` RPC 取得持久面引用。不伪造拓扑身份、不新增产品 API、不建第二套写管道 |
| 未覆盖 | 未修改产品选择/拾取管道；未验证其他纯平行面拾取路径；未做产品修复、产品回归或视觉基线 |
| 建议修复（未执行） | 在 `pickFaceUnderCursor` 枚举 Face 前按产品 BRep 读面约定先做 Edge 预热，或改用原生 closest-face 通道；需 SP6 评估并做真栈验证 |
| 状态 | **OPEN**；产品未修；test-only 规避已在 Batch 1 `draft-ui` 的 `203140`/`204739`/`210638`/`211834` 定向运行通过（体积 3732.051，草稿语义/树/冷重开断言未改） |

## 关联证据

- [`S5-BATCH1-E2E-2026-12-13.md`](./S5-BATCH1-E2E-2026-12-13.md)：Batch 1 真栈证据与 draft-ui 条目。
- [`S5-E2E-V1-SEED-INVENTORY-2026-12-13.md`](./S5-E2E-V1-SEED-INVENTORY-2026-12-13.md)：Batch 1 候选与迁移边界。

## 不宣称

- 不宣称产品面拾取缺陷已修复、已验证其他路径或已登记为正式产品 bug 单。
- 不宣称这是 S5 完成、能力 `supported/full`、Gate 变化、QA 签收或发布证据。
- 不把 test-only 规避当作产品行为；产品默认路径仍可能复现该限制。
