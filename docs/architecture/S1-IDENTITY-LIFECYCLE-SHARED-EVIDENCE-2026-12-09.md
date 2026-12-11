# S1 持久身份生命周期 shared 切片证据（2026-12-09）

> 状态：**Internal shared pure-contract evidence；不是 RPC/产品接口、不是
> 持久化/NamingService 接线、不是真栈/冷开证据、不是 Onshape 1:1、不是
> Gate/release 证据。** 内部模块，不从 `modeling/index.ts` 导出，未冻结/
> 未变更导出面；未 commit/push。
> Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。

---

## 1. 实现

新内部模块：

- `luban-cad/packages/shared/src/modeling/identity-lifecycle.ts`（新）
- `luban-cad/packages/shared/src/modeling/identity-lifecycle.test.ts`（新，25 tests）
- `luban-cad/packages/shared/tsconfig.test.json`（加入测试 include）

模块是纯内存/纯函数切片，补充 `SketchDefinitionV2` / `PersistentRefV2` /
`TopologyBinding` / `NamingService`，不替换既有契约；**不新增 RPC、
`interfaceVersion`、design schema 或默认行为**。

### 1.1 TopologyRefV2

- `parseTopologyRefV2`：`refVersion:2`；body/face/edge/vertex 四类；完整 pin
  scope（workspace 校验 scope id + typed kind）；拒绝 legacy/位置性字段。
- `resolveTopologyRefV2`：仅按 ID 解析，fail-closed：
  - 0 → `stale(missing|deleted|revision)`；
  - 1 → `resolved`；
  - >1 → `ambiguous(multiple-candidates)`，不选目标；
  - 不支持的 kind/scope/refVersion → `unsupported`。
- body ref 对显式 body candidates；face/edge/vertex 对 bindings。无 nearest/
  area/index/position/signature 候选搜索。

### 1.2 RegionRef 生命周期/lineage

- `deleteIdentity`：退役（tombstone），永不复活。
- `splitRegion`：要求 ≥2 个调用方分配的后代 ID，写显式 `split` 边。
- `mergeRegions`：保留目标 ID，写显式 `merge` 边。
- 重复/复用 ID fail-closed。
- `resolveRegionRef`：ID 优先；signature/sketchRevision/paramsVersion 只在 ID
  命中后校验；后继只沿显式 split/merge lineage 追踪；不收敛分支 → `ambiguous`，
  lineage 不完整/环 → `stale`；无几何重合/签名相等的自动焊接。
- `isExplicitRegionLineage`：无静默改指的断言面。

### 1.3 Naming 退役不变量

- `checkIdentityLifecycle`：审计重复 ID、退役仍 active、退役高水位后 ID 复用、
  非法/重复 lineage 边、delete tombstone 带 successor、split/merge tombstone
  缺 lineage、lineage 环。
- `replayTombstones`：确定性重放持久 tombstone 事实（delete/split/merge/
  undo-retire），仅匹配事实幂等；结果状态再校验。
- `serializeIdentityLifecycleState`：canonical sorted-key 输出。

## 2. 验证（实际执行）

- 新增 suite：**25/25 PASS**（主会话独立复跑 25/25）。
- shared full：**56 files / 1939 tests PASS**；`tsc -p tsconfig.test.json` clean；
  shared build PASS。
- 新增两文件 ESLint PASS；整包 lint 仅剩既有、与本切片无关的
  `sketch-v2.test.ts` no-shadow 错误（未动）。
- freeze/export：模块不在 frozen modeling surface；`check-modeling-freeze.mjs`
  以既有清单 PASS（35 modules，hash `389c761b...`）、
  `check-rpc-validator-freeze.mjs` PASS、
  `check-contract-bundle.mjs --mode ci` PASS（仅 dirty 警告）；未改 freeze
  manifest / interfaceVersion / contract bundle。

## 3. 仍阻塞

- 私有 backend 持久化/NamingService 接线、BIS schema/aspects；
- StandaloneDb 契约测试、隔离真栈 e2e、真实 ledger 冷开重放；
- RegionRef/TopologyRef 在草图/特征/Query/下游的真实接线与迁移；
- CCB/配对发布；Onshape live 1:1 证据。
- **不宣称 S1 完成、身份生命周期产品行为或 1:1。**
