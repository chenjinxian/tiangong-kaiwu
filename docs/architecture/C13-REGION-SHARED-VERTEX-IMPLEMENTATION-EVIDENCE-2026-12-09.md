# C13 闭环 Region / shared-vertex 生产切片证据（2026-12-09）

> 状态：**Default-off implementation evidence（shared + 私有 modeling-server）；
> 不是 ADR/CCB 批准、不是产品启用、不是真栈/native 证据、不是 C13 完成或
> 1:1。** 生产 closed conic Region 默认仍 fail-closed。
> 未 commit/push；Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、
> Stage 1 未启动、无 release；W0 accepted=0。**

---

## 1. 实现范围

### 1.1 Shared 契约（additive）

- `createEntity.vertexAttachments`：`role` + 稳定 `vertex`/同批更早
  `draftVertex` target；caps `SKETCH_EDIT_MAX_VERTEX_ATTACHMENTS_V2=32`。
- `mergeVertices`：`survivingVertexId` + 非空、唯一、不含 survivor 的
  `sourceVertexIds`；cap `SKETCH_EDIT_MAX_MERGE_SOURCES_V2=256`。
- 严格 whitelist/caps；拒绝重复/非结构 role、forward/unknown draft、unknown
  keys、非 canonical ID、sparse arrays、duplicate/survivor sources。
- 稳定码复用 `rpc-v2/invalid-sketch-edit-op`、`unknown-draft-ref`、`unknown-key`、
  `invalid-id`、`duplicate-op-id`；无 design schema/`paramsVersion`/IR schema 变更。
- 注意：本切片落地时 `interfaceVersion` 仍为 **1.89.0**；2026-12-09 后续版本列车
  已把它 bump 到 **1.90.0** 并重生成 freeze/bundle（`--mode ci` PASS；
  `--mode release` 仍因 dirty FAIL；CCB 未签字、未发布）。旧 backend 对新增 op
  fail-closed（`rpc-v2/unknown-key`/`invalid-sketch-edit-op`），不是握手拒绝。

### 1.2 私有设计/求解/输出

- attachment 复用既有 vertex ID/lineage owner/role；target 所有权/位置在
  `geometricClosureTolerance` 内；不移动几何；attached roles 跳过 NamingService
  allocation，idMap 返回既有稳定 ID。
- merge 保留 survivor 身份/lineage，source tombstone、无 alias，重写
  `vertexIds`/约束/尺寸 binding；拒绝同实体 start/end merge、位置超差、
  ownership conflict、unknown/tombstoned source、被新实体 attachment 的 source。
- shared-aware delete：co-owner detach/rewrite；删除 shared vertex lineage root
  显式 `lineageRootDeleteRequiresTransfer` fail-closed（本切片无 root transfer op）。
- `updateEntity` 移动 shared vertex → `sharedVertexMoveRequiresExplicitOp`
  fail-closed；等位置更新为 nominal no-op。
- solver：每唯一 vertex ID 一个 legacy point、每 ID 一行 solved row；port 按
  owner-*set* 校验；persistence 在最终 result 前 restamp design lineage
  owner/role（IR 不变），重复位置/coverage fail-closed。
- profile/output：默认仍 ban closed conic Region；仅私有
  `SKETCH_V2_SHARED_VERTEX_REGIONS=off|enforce`（默认 off）启用 conic+line
  闭环；self-intersect/degenerate fail-closed，near-miss 保持 open wire；
  signature/RegionId 规则不变；extractor v2→**v3**。

## 2. 验证

- shared：build PASS；full **54 files / 1877 tests PASS**（含新增 5 个 RPC
  parser 用例）。
- 私有 targeted：sharedVertex 11、lineage restamp 3、dispatcher 19、port 17、
  profile 34、persistence 31、RPC 38、output 36、solver/worker port 18；本次
  独立复跑 7 个关键文件 **151 PASS**；tsc/ESLint PASS。
- web：build、typecheck:e2e、full **216 files / 3660 tests PASS**。
- 私有全量（stale test/1.90 pin 清理后）：**4421 passed + 1 expected fail +
  24 skipped，0 failed**。
- 本切片未跑：true-stack/native、真实 BriefcaseTxns undo/redo、cold reopen。
  这些由同日的 completion slice 补齐（`C13-REGION-COMPLETION-EVIDENCE-2026-12-09.md`：
  隔离真栈 240/240、undo/redo、cold reopen、v3 closed Region）；大 loop/性能仍未跑，
  仍不宣称性能/native 分类证据。
- freeze：1.90.0 版本列车后 contract/modeling/rpc-validator freeze **PASS**；
  bundle `--mode ci` **PASS**（dirty warning），`--mode release` 仍因 dirty
  tree FAIL；CCB/发布未闭合。capability ledger regenerate PASS。

## 3. 边界/不宣称

- 生产默认 off；`SKETCH_V2_SHARED_VERTEX_REGIONS` 未启用；closed conic Region
  默认仍 `sketch/output-unsupported-entity`。
- 本切片无 root-transfer op、splitVertex、cross-feature PersistentRef preflight、
  shared-vertex drag/move。completion slice 已补 `transferVertexLineage` 与批次级
  shared-vertex move（默认 off；`C13-REGION-COMPLETION-EVIDENCE-2026-12-09.md`）；
  splitVertex、cross-feature preflight、UI 拖动/工具接入、capability 翻转仍无。
- 本切片未真栈/native/undo/冷开；completion slice 已提供隔离真栈/worker/undo/
  redo/冷开证据。extractor v3 使旧 output records 失效直到重建。
- **不宣称 Region/共享顶点/merge/C13 已产品实现或完成。**
