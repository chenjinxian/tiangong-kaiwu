# C13 closed Region / shared-vertex+merge spike 证据（2026-12-09）

> 状态：**Test-only spike evidence；不是 ADR 批准、不是实现授权、不是冻结、
> 不是真栈/native/产品证据、不是 C13 完成或 1:1。**
> 私有 modeling-server spike；未改共享契约/schema、产品 handler、默认值、
> capability 或公共仓。生产 closed conic Region 仍 fail-closed。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**

---

## 1. 目的

为 `ADR-P1A-SHARED-VERTEX-MERGE-REGION-DRAFT-2026-12-08.md` 补可执行证据：
`createEntity.vertexAttachments` + `mergeVertices` 是否足以表达 conic+line 共享
端点、形成闭环 Region，以及 solved-vertex duplicate-row/lineage 阻塞的精确位置
与最小修复。

## 2. 结果摘要

### 2.1 Edit op 可行性（local planner，test-only）

- 现有共享 v2 design schema 已能表达终态（`SketchVertex.sharedOwners`、canonical
  owner、lineage owner/role）。
- 新 conic 的 start/end 可 attach 到已有 line 端点（已有或同批 draft target）；
  复用既有 vertex ID；target 保留 lineage owner/role 并获得新 entity 的
  `sharedOwners`；idMap 只返回新实体/顶点；attach 返回既有 stable ID。
- 合并重合端点：survivor ID/lineage/role 不变；source tombstone、永不 alias；
  owner `vertexIds`/约束/尺寸 binding 同批重写；零新 idMap。
- fail-closed：未知/跨草图顶点、survivor 在 sources、重复 source、超出
  `geometricClosureTolerance`、同实体 start/end 合并、同一 survivor 双角色、
  tombstone 引用、attachment role/position/target 错、非有限/非法 rho/自闭合
  conic。
- 通过两次显式 endpoint merge 把 conic+line 开链闭合后，设计通过共享 parser，
  本地 assembler 产出 1 个 Region。
- **结构修正**：ADR 的 F3“merge 后重复 `(entityId, role)`”在 parser-valid design
  中基本不可达（共享 parser 已强制全局 `(entityId, role)` 唯一）；可达冲突是
  同实体双角色（F4），已测。重复角色保留为 defense-in-depth。

### 2.2 Closed Region  assembly

共享 `assembleSketchProfileChains` + `requestSolidSketchProfile` 在输入为
persistent vertex IDs + solved positions 时已能处理 conic+line 闭环：

- 单 2-edge loop → 1 Region；`sketch-region-signature-v1` 确定性；对称
  rho=0.5 conic+chord 面积约 50/3 mm²；方向与 signed area 一致。
- 嵌套 conic loop → outer/hole 成对（even-odd；area = outer − hole）；不相交
  loops → 两个 Region，按 signature 排序；entity/vertex 输入顺序不影响结果。
- 孤立 conic → open wire，无 Region；solid-profile request
  `sketch/profile-open`。
- 仅坐标近接、persistent ID 不同 → open + `sketch/profile-near-miss`；从不自动
  闭合。
- 退化 conic、自交 conic+line 链、重复 edge ID、重叠/零面积 loop → fail-closed，
  不产假 Region。
- Region 选择仍 ID-only：缺失/重复 `regionId` → `sketch/region-missing`/
  `region-ambiguous`，无 area/index fallback。

**生产对比**：`extractSketchProfiles` 仍以 `sketch/output-unsupported-entity`
拒绝同一闭环（`conicClosedRegionUnsupported`）。差距不在 assembler，而在临时
生产禁令与上游 design/solved-lineage 缺口。

### 2.3 Solved-vertex lineage：精确缺陷与 restamp

当前生产失败早于 ADR 的类别级描述：

1. `mapSolverNeutralIrToLegacy` 对 shared-vertex IR **抛出**
   `internal: legacy entity id collision`：allocator 为每个 (entity, vertex)
   occurrence 分配一个 legacy point 并覆盖 `vertexIdToLegacyPoint`，随后
   build 出碰撞的 point 实体；这是 raw Error，不是稳定 port code，且 dispatch
   未捕获。
2. 用“每个唯一 vertex 一个 point”的本地 allocator（3 个唯一顶点 → 恰 3 个
   legacy point），`solvedGeometryFromLegacy` 仍为 3 个 vertex ID 产出 **5 条
   solved vertex 行**；`createSketchSolveResult` 以 `sketch/duplicate-id` 拒绝。
3. 服务端 restamp 可行：合并重复行（位置 1e-9 内一致）、写入 design lineage
   owner/role；restamp 后通过共享 solve envelope 与生产
   `checkSolvedGeometryCoversDesign`。
4. 但 port **仍阻塞** option A：`validateSketchSolveResponse` 的 `irVertices`
   是 last-wins，且要求精确 `(entityId, role)`；合法 lineage restamp 被拒；
   若按 last IR owner 去重则 output coverage（lineage owner 不同）失败。两种
   路径都已演示。

**必需结果/lineage 修复（IR 不变，option A）**：

- Dispatcher：每唯一 vertex ID 一个 legacy point；solved rows 去重为每 ID 一行，
  deterministic IR owner/role，位置一致性检查。
- Port response validation：每 vertex 的 owner-**set** 语义（任意 design/IR
  owner/role，一行/ID），不再 last-wins exact matching。
- Persistence（唯一持有 design 的层）：在 port 返回后、最终
  `createSketchSolveResult` 前按 design restamp lineage，再让 shared envelope/
  output coverage 通过。Dispatcher 不能独立 restamp（IR 无 lineage owner）。
- 无需 IR schema/version 变更（option A）；option B（additive `vertexLineage`）
  仅在 ARB 要求 worker 自描述时考虑。

### 2.4 事务 / undo / 冷开（JSON harness）

- 批次原子：任一失败后 base design 逐字节不变。
- 成功批次 design hash 改变；undo（pre-batch canonical）与 redo（同 seed）
  逐字节确定；冷 strict parse 复现 canonical `sharedOwners`，无 source alias；
  stale `baseDesignHash` 零写拒绝；merge 使 pre-merge solved receipt 失效直到
  重新生成。
- 无 DB/schema 迁移迹象；design schema 不变。

**额外生产缺口（ADR 需要）**：

- `deleteEntity` 无条件删除所有列出 vertex 行，包括其他 entity 拥有的 shared
  row；materialized design 随后 parser 失败（generic `sketch/missing-binding`）。
  需要 co-owner rewrite/lineage-root transfer。
- `updateEntity` 对 shared vertex 不 fail-closed，且从 vertex 的 **lineage
  role**（而非 updated entity 的 owner-specific role）推导 nominal anchor，可能
  移错共享顶点而 parser 仍接受。需要 `sharedVertexMoveRequiresExplicitOp` 或
  显式 vertex-move op。

## 3. 验证

- 新增 spike：**3 files / 43 tests PASS**（sharedVertexOps 23、assembler 12、
  lineage restamp 8）。
- 与既有 dispatcher/solve port/profile/output/persistence/RPC 回归合并：
  **9 files / 186 tests PASS**（143 existing + 43 new）。
- `tsc --noEmit` PASS；spike ESLint PASS。
- 未修改任何生产文件/默认/schema/capability；未 commit/push。

## 4. 必需契约/实现变更（未来；本 spike 未做）

- Shared additive：`createEntity.vertexAttachments`、`mergeVertices`；严格
  op-key whitelist/caps；错误码/reason；additive `interfaceVersion` bump
  （CCB/版本列车）。**无 design schema 字段/paramsVersion 3；option A 无 IR
  schema 变更。**
- Private：dispatcher allocator/dedupe；port owner-set validation；persistence
  lineage restamp；design batch attachment/merge planner、binding rewrite、
  tombstone、shared-aware delete/update；上述完成后才移除 extractor conic ban。
- idMap：沿用 derived key 规则；attached vertices 返回既有 stable ID；O-4 仍需
  contract freeze。

## 5. 仍阻塞 / 不宣称

- ADR 仍 Draft；`SketchEditOpV2`/`SKETCH_EDIT_OP_KEYS` 无新 op；
  `interfaceVersion` 1.89.0；freeze/bundle 未变。
- 产品 authoring/UI/tool/preview、capability 启用、split、cross-feature
  `PersistentRef` preflight、真栈/native 证据、配对发布全部阻塞。
- 本地 planner/assembler 不是生产路径；placeholder IDs 非 NamingService；
  失败 precedence 是 spike 选择；未跑 native solver/iModel BriefcaseTxns/
  cold reopen/性能/大 loop/全量回归。
- **不宣称 closed Region、shared-vertex editing、merge 或 C13 已实现/启用/
  完成。** 生产仍 fail-closed。
