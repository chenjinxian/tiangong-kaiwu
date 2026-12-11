# v2 草图删除生命周期实现证据：`deleteSketchV2`（2026-12-10）

> 状态：**Draft 设计（`V2-SKETCH-DELETE-LIFECYCLE-DESIGN-2026-12-10.md`）的
> default-off 工作树实现 + StandaloneDb 契约证据 + 隔离真栈 82/82 证据；
> 不是 CCB 批准、不是产品启用、不是能力 full/1:1、不是 C5 开始、不是
> Gate/Stage/release 证据。** 未 commit / push / publish / release。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**
>
> 本切片只做 D1（shared 契约 + 私有生命周期 + 测试/真栈证据）。**Web 未改动**；
> `SKETCH_V2_DELETE=off` 是产品默认；`on` 只用于隔离真栈/测试证据。

---

## 1. Shared additive RPC（public）

`LubanFeatureRpcInterface` 新增（`interfaceVersion` 保持 **1.90.0** 未发布列车；
scope 扩大，CCB 仍需签收；未 bump）：

```ts
deleteSketchV2(
  iModelKey: string,
  request: DeleteSketchV2RequestV1,
  sessionId: string,
  partStudioId?: string,
): Promise<DeleteSketchV2ResultV1>
```

请求（严格 envelope，unknown key/accessor/非 plain 拒绝）：

```ts
interface DeleteSketchV2RequestV1 {
  requestVersion: 1;
  sketchId: SketchId;              // canonical lbid_ 设计身份（不是元素 id）
  sketchElementId?: string;        // 可选一致性校验（必须解析到同一行）
  baseRevision: SketchRevision;    // 必填设计 head pin
  baseDesignHash: string;          // sha256:<64 lowercase hex>，必填
  idempotencyKey: string;          // 必填（非纯数字、限长）
  workspaceId?: string;
  workspaceKind?: "partStudio";
}
```

成功（完整删除摘要，绝无部分成功）：

```ts
{
  ok: true; kind: "v2";
  sketchId: SketchId;
  deletedRevision: SketchRevision;   // 实际删除的设计 head（不是伪造的新 revision）
  deletedDesignHash: string;
  journalSeq: number;                // ADR-MAP-09 CommandJournal 删除事件 seq
  tombstonedIdentityCount: number;   // 本次 tombstone 的身份记录数
}
```

失败：`code` 在稳定词表内（`sketch/delete-v2-disabled`、`sketch/invalid-request`、
`sketch/not-authorized`、`sketch/lease-required`、`sketch/format-unavailable`、
`sketch/not-v2`、`sketch/not-found`、`sketch/sketch-id-mismatch`、
`sketch/base-stale`、`sketch/referenced-by-feature`、
`sketch/delete-reference-scan-failed`、`sketch/workspace-mismatch`、
`sketch/idempotency-conflict`、`sketch/idempotency-corrupt`、
`sketch/journal-unavailable`、`sketch/invalid-design`、`sketch/internal`）；
失败分支**不得**携带 deletedRevision/deletedDesignHash/journalSeq；
`referrers` 只允许出现在 `sketch/referenced-by-feature`，去重、非空、
上限 256。

严格 parser（`v2-fields.ts`）：

- `parseDeleteSketchV2RequestV1` / `validateDeleteSketchV2RequestV1`；
- `parseDeleteSketchV2ResultV1` / `validateDeleteSketchV2ResultV1`；
- `DELETE_SKETCH_V2_ERROR_CODES`、`DELETE_SKETCH_V2_MAX_REFERRERS=256`；
- 后端返回前自检（同 create/edit 模式）；接收端必须再校验。

legacy `deleteSketch` 请求/响应形状未改；不新增第二套删除语义。

---

## 2. 私有生命周期（类别级，不写私有路径/源码/日志）

### 2.1 Gate

- env `SKETCH_V2_DELETE=off|on`：缺省/空/非法值一律解析为 `off`（fail-closed；
  只有精确 `on` 才启用）；显式测试/embedding override 仍走严格 assert。
- `off` 在**解析请求 / findByKey / 读文档之前**返回稳定
  `sketch/delete-v2-disabled`，零写。

### 2.2 门序与单事务

`on` 门序：写会话/ACL（`feature.write`）→ 写租约 → 文档版本门 → shared 严格
request parser → v2 格式门 → canonical 目标解析（可选元素 id 一致性）→ 当前
design head 的 revision/designHash pin →（无目标行的 canonical-only 重试可直达
journal 幂等查询）→ 私有删除用例：

```
幂等 receipt 查询（journal-only）
→ 严格行/design 读取（canonical id 一致）
→ base pin 复查
→ 引用守卫（只读，见 §2.3）
→ 单一 EditTxn：
    清 in/out drive 边
    删 solved-cache envelope（repository 行）
    身份账本 owned-closure tombstone（sketch + parentStableId 闭包）
    deleteElement（design/solve receipt/output unique aspects 随元素删除）
    追加既有 schema 的 CommandJournal 删除事件（result kind=sketchDeleteV2）
    一次 save
→ 返回 receipt
```

- 一次删除 = 一个 `EditTxn` = 一次标准 undo；失败 abandon，零部分成功。
- 不写 legacy `Sketch.params`；不新建 schema；不新增第二 undo 游标。
- 身份账本同事务 tombstone：标准 undo 恢复 active；allocator high-water /
  operation receipt 保留；ID 不复用。
- 幂等：同 key + 同 canonical payload（canonical sketchId + workspace +
  revision/designHash；可选元素 id 不进 payload）返回原 receipt 且零写；
  不同 payload `sketch/idempotency-conflict`；receipt 与“行仍存在”矛盾
  （例如删除已被 undo）→ `sketch/idempotency-corrupt`，绝不二次删除。
  **journal-only（D-5）**：删除事件随同一事务被 undo 移除，undo 后旧 key
  重放会被当作新命令；产品启用前必须决定 durable receipt / Web 丢弃未完成
  key（见 §7）。
- legacy `deleteSketch`：`SKETCH_V2_DELETE=on` 时对 `paramsVersion=2` 行
  稳定拒收 `sketch/delete-v2-required`（legacy 结果以错误文本承载稳定码），
  零写；gate off 不做任何额外读取/行为变更（逐字旧行为）。`applyFeatureOps`
  组内同款整组拒收。

### 2.3 引用守卫（结构化，fail-closed）

删除前只读扫描**整篇文档**：

1. 全部 `LubanCAD.Feature` 行（含 suppressed），走单权威 params：
   `paramsVersion=2` 读 `ParamsEnvelope`，legacy 读内联 `params`；
   marker-less envelope/损坏行 → `sketch/delete-reference-scan-failed`，零写。
2. 其它 `LubanCAD.Sketch` 行的 legacy `params`（投影源 `sourceSketchId`
   是唯一 legacy sketch→sketch 通道）。
3. drive 边：**source=本草图** 是引用；target=本草图（消费/投影入边）不是
   拒收理由，并在事务内清理。

结构遍历匹配任何等于 canonical `lbid_` 或 sketch 元素 id 的字符串，覆盖：

| 引用类别 | 测试覆盖 |
|---|---|
| `regionRefs`（extrude/revolve/boolean） | 是（extrude） |
| `positionRefsV2`（hole） | 是 |
| `endVertexRefV2`（extrude upToVertex target-only） | 是（无 drive 边也拒收；profile+target 双草图） |
| `axisRefV2`（revolve） | 是 |
| `pathRefV2` / `profileRegionRefs`（sweep） | 是 |
| `sectionRefs`（loft） | 是 |
| legacy `sketchId` / `sketchIds` / `profileSketchId` / `pathSketchId` / `pointIds` 载体 | 是 |
| suppressed feature 行 | 是 |
| 其它草图 legacy `projections[].sourceSketchId` | 是 |
| drive edge source | 是 |
| drive edge target（入边） | 是（清边、不拒收） |
| 损坏 feature params | 是（scan-failed、零写） |
| v2 `ParamsEnvelope` 权威（legacy params 为空） | 是 |

命中返回 `sketch/referenced-by-feature` + 去重/限界 referrers（feature 元素
id 或其它 sketch 元素 id），零写。不做级联、不按 area/index/order 猜测。

---

## 3. 测试（实际计数，2026-12-10 工作树）

| 层 | 范围 | 结果 |
|---|---|---|
| shared 全量 | `@luban-cad/shared` `vitest run` | **63 files / 2213 tests PASS** |
| shared 新契约 | delete 严格 request/result parser + 包根导出 | **11 PASS** |
| private D1 persistence（StandaloneDb） | 零残留、undo/redo、冷开、rebuild、引用矩阵、幂等、失败零写、身份不复用 | **22 PASS** |
| private D1 RPC（StandaloneDb） | gate off/on、ACL/lease、非法请求、workspace、stale、legacy 行、幂等 replay、legacy delete gate | **8 PASS** |
| private 相邻回归 | sketch persistence/edit/create/read、Naming、CommandJournal、SolvedCache、OutputProducer、authz | **18 files / 291 PASS** |
| private 全量 | `modeling-server` `vitest run` | **378 passed / 1 skipped files；4709 passed / 1 expected fail / 24 skipped tests** |

未使用 `--no-file-parallelism`（全量无 flake，无需复验）。

关键断言：

- create → delete：元素/design/output/cache 0；drive 边 0；身份闭包
  tombstoned（reason `deleted`）；CommandJournal 删除事件 1 条且 seq 等于
  receipt；一次 undo 全部恢复（元素/design/cache/身份 active），redo 再次全删；
  cold open 与 cold rebuild 不复活。
- 幂等：同 key/payload replay 零写且 receipt 完全一致（含 canonical-only
  replay）；不同 payload conflict；undo 后旧 key 按 journal-only 语义是新的
  删除命令（测试钉住该 D-5 行为）。
- 失败零写：stale pin / id mismatch / legacy 行 / 不存在 / journal 不可用 /
  引用命中 / scan 失败均不改行、design、journal。
- 身份：删除后新建草图得到新 `lbid_`；tombstone 行保留（append-only）。

---

## 4. 隔离真栈证据（TEST-ONLY）

- 栈：C13 canary compose（非 live 端口 hub **29110** / ms **29111** /
  wa **29112** / azurite **29100**）；MS 跑当前工作树源码；synthetic 1.0.5
  fixture，无真实用户数据。
- 隔离 MS flags：`RPC_SKETCH_V2_MODE=enforce`、`SKETCH_V2_SOLVER_MODE=worker`、
  `SKETCH_V2_OUTPUT_MODE=enforce`、`SKETCH_OUTPUT_RECORD_V105_ENABLED=true`、
  `NAMING_V2_ENABLED=true`；本切片测试另加 `SKETCH_V2_DELETE=on`、
  `SKETCH_V2_CREATE=on`、`SKETCH_V2_FEATURE_CONSUME=on`（仅隔离 env）。
- 结果：**82/82 checks PASS**（off → restart on，一次运行）。
- 覆盖：
  - off：`deleteSketchV2` → `sketch/delete-v2-disabled`；完整 BIS 快照
    （Sketch/Design/Output/Feature/FeatureDrives/NamedRecord/cache/journal）
    byte-identical（零写）。
  - create → delete：元素/design/output/cache/身份 tombstone/journal 事件；
    `getSketchDesign`/`getSketchV2Output` 稳定 unavailable；树无行；
    引用边 0；fixture 草图不动。
  - 幂等同 key replay：receipt 全同，BIS 快照零变化。
  - 标准 undo 恢复同一个 revision/designHash 与 active 身份；再次删除成功；
    cold close/reopen 后仍 unavailable、元素/design/output 0。
  - 引用负例：矩形草图 → output 1 Region → extrude `regionRefs` 消费 →
    删除拒收 `sketch/referenced-by-feature` + referrers=extrude feature id，
    快照零写；删除 extrude 后草图删除成功、零残留。
  - legacy `deleteSketch` 对 v2 行：`sketch/delete-v2-required`，快照零写。
- 观察（非本切片引入）：`getSketchDesign` 以**元素 id** 寻址一个已删除/不存在
  的草图时，unavailable 信封会把该元素 id 放进 `sketchId`，通不过 shared 严格
  parser（canonical `lbid_`）。真栈改用 canonical id 寻址后通过。该读面形状
  缺口应另立切片修正，不能由删除路径静默兼容。

---

## 5. 契约 freeze / bundle

- `node scripts/check-contract-freeze.mjs --update` → `LubanFeatureRpcInterface`
  **1.90.0**（`interfaceVersion` 未 bump），sourceHash
  `sha256:445e08ff5a0f45dc5fc6fc62f2ff52996b72b88454d757c7036f453dfdc8b4be`。
- `node scripts/check-modeling-freeze.mjs` → **OK**（modeling 导出面未变；
  hash `sha256:648504af725f...`）。
- `node scripts/check-rpc-validator-freeze.mjs --update` → v2-fields
  sourceHash
  `sha256:9f4b8efa165f583f6b7935476523d1d5644121a2c86c7f08a429bd59d9d15c03`。
- `node scripts/generate-contract-bundle.mjs` → bundle 更新；
  `node scripts/check-contract-bundle.mjs --mode ci` → **PASS**（dirty 警告）。
- `--mode release` → **FAIL**（`source.dirty`；工作树未 commit）；如实记录，
  不伪造可发布状态。
- freeze manifest note 追加了本次 `deleteSketchV2` 扩大范围；未编辑
  `docs/README.md`、checkpoint、plan、cutover、CCB、接口冻结矩阵。

---

## 6. 范围与不宣称

- 不是 AIRR/ADR/CCB 批准，不是产品启用/发布；`SKETCH_V2_DELETE=off` 默认。
- 不宣称 Onshape 对被引用草图删除的行为已采集；本实现按设计选择 fail-closed。
- 不宣称 legacy `deleteSketch` 在 v2 行上原本安全/已验证；gate off 仍保留旧
  行为，gate on 时稳定拒收。
- 不宣称 1.90.0 已发布/已签收/已配对；`dist-backend` packaged shared 配对
  未重建。
- 不改变 Gate/Stage/能力账本/冻结矩阵。

---

## 7. 仍开放 / 风险

1. **Web 接线（D3）未做**：`SketchDialog` 取消/清除平面、`PartStudioSidebar`
   树删除仍走 legacy `deleteSketch`；默认 gate off 下行为逐字不变。启用前
   必须把 v2 行路由到 `deleteSketchV2` 并实现未完成 idempotency key 的
   丢弃/重试规则（undo/redo/设计刷新后不得重放旧 key）。
2. **D-5 幂等强度**：journal-only。删除事件在同一事务，undo 会移除 receipt；
   undo 后旧 key 重放是新的删除命令。产品启用前需决定 durable receipt /
   Web key 生命周期；本切片按设计 D1 记录诚实行为。
3. **身份闭包**：已实现并测试 sketch + `parentStableId` 链（plane/feature/
   entity/vertex/constraint/region）tombstone；对账本中若存在不经
   `parentStableId` 归属的其它记录类型，仍需 D2b 全量对账后才能宣称
   “零身份残留”。
4. **CCB / 1.90 列车**：方法与 parser 扩大了未发布 1.90.0 scope；CCB 未签收，
   不能产品启用/发布；R2 应用层版本门未实现。
5. **真栈范围**：隔离 synthetic 栈；没有真实用户数据、没有 live 栈、没有
   artifact/packaged 配对验证。真栈引用负例只覆盖真实 `regionRefs` 消费；
   其余引用键由 StandaloneDb 矩阵覆盖。
6. **读面形状缺口**：`getSketchDesign` 元素 id 寻址的 unavailable 信封携带
   非 canonical sketchId（§4 观察），需另立切片修正。
7. **C5**：未开始、未删除 v1；legacy `deleteSketch` 仍存在。被引用删除的
   Onshape 真实行为未采集。

---

## 8. 复现命令（TEST-ONLY；私有仓以占位符表示）

```powershell
# 1) shared 构建 + 全量
cd <public-repo>/luban-cad/packages/shared
corepack pnpm@10 run build
corepack pnpm@10 exec vitest run

# 2) 私有 StandaloneDb 定向（在私有 modeling-server）
corepack pnpm@10 exec vitest run <D1 persistence test> <D1 RPC test>

# 3) 隔离真栈（私有仓；C13 canary 291xx，跑完 stop）
cd <private-backend-repo>
node docs/canary/c13-conic-20261209/harness/stack.mjs start
cd modeling-server
corepack pnpm@10 exec tsx scripts/c13-conic-fixture.mts
cd ..
node docs/canary/c13-conic-20261209/harness/seed-fixtures.mjs
cd modeling-server
corepack pnpm@10 exec tsx scripts/run-w03-delete-v2-real-stack.mts
cd ..
node docs/canary/c13-conic-20261209/harness/stack.mjs stop
```

---

*D1 default-off 实现证据；2026-12-10；未 commit/push/publish/release；未启用
能力；Gate 不变。*
