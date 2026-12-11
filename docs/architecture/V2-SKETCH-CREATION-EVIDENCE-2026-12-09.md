# W-03 v2 草图创建证据：`createSketchV2`（2026-12-09）

> 状态：**Default-off additive contract + private handler + Web 接线（unit/jsdom）
> + isolated true-stack evidence；不是 ADR/CCB 批准、不是产品启用、不是 W-03
> 完成、不是 1:1。** `SKETCH_V2_CREATE=off` 是产品默认；`on` 只用于隔离真栈/
> 测试证据。未 commit / push / publish / release。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**
>
> 背景：v2 唯一前进路线 / 受控 cutover。W-03 的现状是 `SketchDialog` 仍以
> legacy `insertSketch` 创建空壳，新文档没有真正的 v2 草图。本切片实现
> **default-off 的 v2 草图创建**：新草图元素 + 空 v2 design 在**同一个
> `EditTxn`** 内创建；默认构建与 legacy `insertSketch` 契约/行为逐字不变。

---

## 1. 范围

### 1.1 Shared additive RPC（public）

`LubanFeatureRpcInterface` 新增（`interfaceVersion` 保持 **1.90.0** 未发布
列车；scope 扩大，CCB 需签收）：

```ts
createSketchV2(
  iModelKey: string,
  request: CreateSketchV2RequestV1,
  sessionId: string,
  partStudioId?: string,
): Promise<CreateSketchV2ResultV1>
```

请求（严格 envelope，unknown key 拒绝）：

```ts
interface CreateSketchV2RequestV1 {
  requestVersion: 1;
  plane: SketchPlaneFrame;      // 完整有限正交右手架
  name?: string;                // trim 后 1..120
  workspaceId?: string;
  workspaceKind?: "partStudio"; // 当前仅支持 partStudio
  idempotencyKey?: string;
  seed?: number;                // test/embedding hint；生产 solver 可服务端派生
}
```

成功分支（复用既有 write-success 形状）：

```ts
{
  ok: true; kind: "v2";
  sketchElementId: string;      // BIS LubanCAD.Sketch 元素 id（现有打开/读面）
  sketchId: SketchId;           // canonical lbid_ 设计身份
  sketchRevision: SketchRevision; // create = 1
  designHash: string;           // sha256:<64 lowercase hex>
  journalSeq: number;
  baseRevision: 0;              // create 无前序 revision
  idMap: [];                    // create 恒空（保留 write-success 形状）
  solve: { status; dof; outputEligible; diagnostics };
}
```

失败分支：稳定码（`sketch/create-v2-disabled` / `sketch/invalid-request` /
`sketch/not-authorized` / `sketch/lease-required` / `sketch/format-unavailable` /
`sketch/workspace-mismatch` / `sketch/solver-unavailable` /
`sketch/idempotency-conflict` / `sketch/idempotency-corrupt` / `sketch/internal`）
+ `path`/`opIndex`/`diagnostics`；不携带 revision/idMap（无部分成功）。

### 1.2 Shared 严格 parser

`v2-fields.ts` 新增：

- `parseCreateSketchV2Plane` / `parseCreateSketchV2RequestV1` /
  `parseCreateSketchV2ResultV1` 及 result-style 包装；
- `CREATE_SKETCH_V2_ERROR_CODES` / `CREATE_SKETCH_V2_MAX_NAME_LENGTH=120` /
  `CREATE_SKETCH_V2_FRAME_TOLERANCE=1e-6`；
- 平面：exactly origin/xAxis/yAxis/normal（每层 exact x/y/z finite）、单位长度
  1e-6、两两点积 0（1e-6）、`normal = xAxis × yAxis`（右手，1e-6）；**不静默
  重正交化/修复**；
- 成功：canonical `lbid_`、revision ≥ 1、canonical designHash、journalSeq、
  `baseRevision === 0`、`idMap` 必须为空、bounded solve summary；
- 失败：code 必须在稳定词表内、error 非空、unknown key/partial payload 拒绝；
- 响应必须先经 shared parser 自检后才返回（backend）；Web 接收端同样再校验。

### 1.3 Legacy 不变

- `insertSketch` op/行为/契约未改；
- v2 design **不写入** legacy `Sketch.params`；新元素只保留空的 bootstrap
  params（`entities: []`、`constraints: []`、`plane` 仅作元素 placement/旧读面
  兼容），v2 design 是唯一设计权威；
- 不新增 capability/manifest/工具注册；不改 C2/C3/C4 文件。
- 私有 `authz/pepCoverage.ts` 仅把 `createSketchV2` 归入既有
  `feature.write`/`doc.write` 分类（新 RPC 必须被 PEP 覆盖清单分类；不是
  capability/manifest 变更）。

---

## 2. Private handler（modeling-server）

### 2.1 Gate 与门序

- env `SKETCH_V2_CREATE=off|on`：缺省/空 = `off`；只接受精确 `off`/`on`，其他
  值在构造期 `RangeError` fail-closed。
- `off` 在**解析请求 / `findByKey` / 文档读取之前**返回稳定
  `sketch/create-v2-disabled`，零写。
- `on` 门序：`guardKey(write)` → 写 ACL（`feature.write`）→ 写租约
  `assertHeld` → 文档版本门 → shared 严格请求 parser → v2 格式门 →
  workspace 解析（`request.workspaceId` 与 `partStudioId` 不一致 →
  `sketch/workspace-mismatch`）→ 直接 category/phys-model 解析（不做
  FeatureService 写初始化）→ 单一 `EditTxn` 创建。
- 直接解析前显式 `LubanCadSchema.register()`：未注册时
  `LubanBodySolid.classFullName` 会退化为 `BisCore:BodySolid`，导致
  `queryLubanCategoryId` 找不到文档内的 `LubanCAD:BodySolid`（真栈实测缺陷，
  已修复）。

### 2.2 事务/undo 语义（关键决定）

采用**单一 `EditTxn` 原子创建**（不是两步 + 补偿）：

```
begin EditTxn
  createElement(txn)  // insertSketchElement：BIS Sketch 行 + 空 legacy bootstrap params
  NamingService.allocate / ensureNamingLedger
  SketchDesign aspect（空 design，revision=1，designHash）
  row markers（sketchId/paramsVersion/sketchRevision/designHash）
  CommandJournal projection append（journalSeq）
end save
```

- 元素插入与 v2 design 写入在同一事务；任何一步失败 → `abandon`，元素/
  design/journal **零残留**（无补偿删除路径、无半成功）。
- 一次标准 undo（无 output 记录时）删除整张草图：unit test
  `SketchDesignPersistence.createWithElement.test.ts` 用
  `reverseSingleTxn()` 验证元素/design 同时消失。
- `SKETCH_V2_OUTPUT_MODE=enforce` 时，设计提交后按既有 WithOutput 语义在
  **第二个内部事务**生成 output；因此实测标准 undo 为 **2 步**（第 1 步撤销
  output 记录，第 2 步同时删除元素 + design）。本切片不改变该 owner 决定的
  两阶段语义；`SKETCH_V2_OUTPUT_UNDO_GROUP`（默认 off）分组未在本轮真栈启用/
  测量。见 §6 的逐步记录。

### 2.3 Idempotency

- W-03 create 的 payload hash 基于请求事实（workspace/plane/name/seed），
  **不包含**服务端生成的元素 id（创建前不存在），command 名区分于旧
  existing-row create。
- 同一 key + 同一 payload：返回原 receipt（element/sketchId/revision/
  designHash/journalSeq），**不插入新元素、不发事务、不重跑 output**；
  并校验 receipt 指向的 v2 行仍在且 revision/designHash 一致，否则
  `sketch/idempotency-corrupt`（不伪造 replay）。
- 同一 key + 不同 payload：`sketch/idempotency-conflict` 零写。

### 2.4 Output 与失败语义

- design 提交成功后，`SKETCH_V2_OUTPUT_MODE !== off` 时复用既有
  `generateSketchOutputAfterCommit`（第二内部事务）；output 失败不会把已提交
  create 变成失败，也不跨公共 DTO 泄露细节。
- 空 design 的 output 实测为 `ready`：`outputRevision=1`、`regions=0`、
  `curves=0`、`entities=0`、`validity.valid=true`、
  `solveStatus="solved"`（真栈 worker solver）。

---

## 3. Web 接线（默认 off）

- 新 helper `apps/web/src/modules/part-studio/internal/sketch-v2-create.ts`：
  - gate = `VITE_SKETCH_V2_EDITOR=enforce` **且** `VITE_SKETCH_V2_MODE≠off`；
    非法值经既有 resolver fail-closed 到 off；
  - `SketchPlaneDto` → `SketchPlaneFrame`：normalize、`yAxis=normal×xDir`、
    `xAxis=yAxis×normal`（数值去漂移，`-0`→`0`），退化/平行/非有限 fail-closed；
  - 请求经 shared 严格 parser 本地复验后才发送；响应经 shared 严格 parser
    再校验，非法结果 = `web-sketch-v2-create/invalid-result`；
  - 稳定错误本地化（zh/en 完整）：backend `sketch/*` 与本地
    `web-sketch-v2-create/*`。
- `useFeatureSystem.createSketchV2`：与 `applyOp`/`applySketchEdit` 共用只读门/
  写租约/超时通道；成功后刷新树；readonly/未连接前置拒收。
- `PartStudioPage` → `PartStudioCanvas` → `SketchDialog` 传递 transport；
  `SketchDialog` 在 gate 开启时 ✓/选面自动创建走 `createSketchV2`，成功用
  `sketchElementId` 进入现有 `enterSketch`/打开路由；失败就地 Alert、不关框、
  不回退 legacy。
- gate 关闭时 legacy `insertSketch` 分支逐字不变（unit test 断言
  `createSketchV2` 零调用、`applyOp` 收到原 `insertSketch` op）。
- 默认构建/注册表/能力表不变；无新工具、无 Agent 入口。

---

## 4. 测试（实际计数）

| 层 | 命令 | 结果 |
|---|---|---|
| shared 全量 | `packages/shared: vitest run` | **60 files / 2083 tests PASS** |
| shared W-03 parser | `vitest run src/rpc/v2-fields.test.ts` | 21 tests PASS（含新增 6） |
| backend W-03 persistence | `vitest run src/feature/SketchDesignPersistence.createWithElement.test.ts` | **4 PASS**（单事务/undo、幂等 replay/conflict、非法 plane 零写、journal 失败零残留） |
| backend W-03 RPC | `vitest run src/feature/FeatureRpcImpl.createSketchV2.test.ts` | **7 PASS**（off/on、ACL/lease、非法请求、workspace、幂等、journal 失败零残留） |
| backend 相邻 v2（final） | `vitest run FeatureRpcImpl.sketchV2 + FeatureRpcImpl.createSketchV2 + SketchDesignPersistence.createWithElement` | **49 PASS** |
| backend authz/pep | `vitest run src/authz` | **7 files / 96 PASS** |
| web W-03 helpers | `vitest run src/modules/part-studio/test/sketch-v2-create.test.ts` | **8 PASS** |
| web SketchDialog | `vitest run src/modules/part-studio/test/SketchDialog.test.tsx` | **48 PASS**（含新增 5：v1 逐字、enforce、失败本地化、mode=off、非法平面） |
| web useFeatureSystem | `vitest run src/modules/part-studio/test/useFeatureSystem.test.ts` | **57 PASS**（含新增 createSketchV2 租约/刷新/readonly） |
| web 全量 | `apps/web: vitest run` | **231 files / 4101 tests PASS** |
| backend 全量 | `modeling-server: vitest run` | **374 passed / 1 skipped files；4576 passed / 1 expected fail / 24 skipped tests** |

未做：Web 真栈端到端创建（本切片只有 jsdom/unit + backend 真栈 RPC 证据）。

---

## 5. 契约 freeze / bundle

- `node scripts/check-modeling-freeze.mjs` → **OK**（modeling export surface
  未变；`SketchPlaneFrame` 已存在）。
- `node scripts/check-contract-freeze.mjs --update` → `LubanFeatureRpcInterface`
  1.90.0 hash 更新（additive `createSketchV2` 扩大未发布列车 scope）；
- `node scripts/generate-contract-bundle.mjs` → bundle 更新；
- `node scripts/check-contract-bundle.mjs --mode ci` → **PASS**（dirty 警告）；
- `node scripts/check-contract-bundle.mjs --mode release` → **FAIL exit=1**：
  `source.dirty`（本工作树未 commit）；如实记录，不伪造可发布状态。

---

## 6. 隔离真栈证据（C13 canary，291xx；跑完已 stop）

- 栈：`c13-conic-20261209` compose；ports hub **29110**、ms **29111**、
  wa **29112**、azurite **29100**（非 live ports）；MS flags
  `RPC_SKETCH_V2_MODE=enforce`、`SKETCH_V2_SOLVER_MODE=worker`、
  `SKETCH_V2_OUTPUT_MODE=enforce`、`SKETCH_OUTPUT_RECORD_V105_ENABLED=true`、
  `NAMING_V2_ENABLED=true`、`SKETCH_V2_OUTPUT_UNDO_GROUP=off`。
- fixture：真实 1.0.5 C13 文档（scope `c13-conic-e2e-scope-20261209`，已有
  1 张 v2 conic 草图）；synthetic，无真实用户数据。
- 运行：`scripts/run-w03-create-v2-real-stack.mts`（TEST-ONLY）；
  **50/50 checks PASS**，evidence
  `%TEMP%/w03-create-v2-20261209/evidence/w03-create-v2-real-stack.json`。
- BIS 真值读法：每次 probe 先 `saveChanges`，再热拷贝已保存的 main DB + WAL
  （不拷独占锁定的 `-shm`，由 SQLite 重建）到临时目录，原生只读打开拷贝；
  不关闭/重开 MS 会话，不扰动 undo 栈。WAL 拷贝失败则 probe fail-closed，
  绝不把陈旧状态当证据。

### 6.1 Off 负例

- ms.env 初始无 `SKETCH_V2_CREATE`；
- `createSketchV2` 返回 `{ok:false, code:"sketch/create-v2-disabled"}`；
- BIS `Sketch`/`SketchDesign`/`SketchOutputRecord` 行前后 byte-identical
  （零写）。

### 6.2 On 正例

- 重启隔离 MS（ms.env 追加 `SKETCH_V2_CREATE=on`；只改隔离 env，不改 harness
  文件）。
- 请求平面：origin `(5,-2,7)`、xAxis `(1,0,0)`、yAxis `(0,0,-1)`、
  normal `(0,1,0)`（完整有限正交右手架）。
- create 结果：
  - `sketchElementId=0x30000000001`，
    `sketchId=lbid_39a4ab67a5d7ed80b58bef58164550cb`；
  - `sketchRevision=1`；
  - `designHash=sha256:fb1d49e7a3f6085d57885802a68acc31d90e9a41cdb93f31c9c41ae0092cbf29`；
  - `journalSeq=14`；`baseRevision=0`；`idMap=[]`；
  - `solve={status:"solved", dof:0, outputEligible:true}`。
- BIS 真值：新行 v2/revision 1/designHash 匹配；唯一 `SketchDesign` aspect；
  `definitionJson` 可解析为 `SketchDefinitionV2`，entities/vertices/
  constraints/externalRefs 全空，`plane.resolvedFrame` 与请求逐分量一致；
  legacy params entities/constraints 空；请求 name 写入
  `jsonProperties.luban.feature.name`，`getFeatureTree` 行名一致。
- 读面：`getSketchDesign`（element id 与 canonical lbid_ 两种寻址）严格
  parser PASS，revision/designHash/plane/空设计一致。
- `getSketchV2Output`：`kind:"ready"`，`outputRevision=1`，
  `regions=0`、`curves=0`、`entities=0`，`validity.valid=true`，
  `solveStatus="solved"`。
- 幂等重试：同 key + 同 payload 返回原 receipt（element/sketchId/revision/
  designHash/journalSeq 全同）；BIS sketch/design/output 行 byte-identical（零写）。
- 第二次创建 + 标准 undo（`SKETCH_V2_OUTPUT_UNDO_GROUP=off`）：
  - **实测 undoCount=2**（诚实记录，不伪造一次 undo）；
  - 第 1 步：output 记录消失（2→1），元素/design 仍在（3/3）；
  - 第 2 步：元素与 design **同时**消失（3/3→2/2），第一张草图与 fixture
    草图保持；
  - 结论：**元素 + v2 design 是一个 undo 单元**；output 的第二内部事务按
    WithOutput 语义单独计一步（flag off）。
- cold close/reopen（同一 session 重新 open，per-session 布局）：design/
  designHash/plane/空设计 byte-identical；output read byte-identical；树显示名
  保留。

---

## 7. 未决风险 / 未做

1. **CCB 未签收**：1.90.0 未发布列车的 scope 再次扩大；不作为发布依据。
2. **Web 真栈 e2e 未做**：创建接线只有 jsdom/unit；真栈验证的是 backend RPC
   直接调用。默认构建 `VITE_SKETCH_V2_EDITOR` 未设置 → 仍是 legacy 路径。
3. **undo 步数**：output enforce 下 create 的两次标准 undo（output + design/
   element）。若要求“一次 undo 删除整张草图”，需启用既有的
   `SKETCH_V2_OUTPUT_UNDO_GROUP=on` 并另行测量；本切片未测、未改默认。
4. **直接 scope 解析**：create 不执行 `FeatureService.ensureInitialized`，因此
   不会因为 scope 缺 init BodySolid 而失败/修复；缺失 category/phys model
   仍 fail-closed。真实产品文档（完整图）不受影响；该边界已写入代码注释。
5. **legacy bootstrap params**：新元素 params 含空 entities/constraints 与
   plane（placement/旧读面兼容），不是 v2 design 的第二权威；无
   `paramsVersion=2` mirror。若后续要求 params 完全不含 plane，需要单独的
   element 创建契约/迁移决定。
6. **seed**：请求接受有限数值 seed 作为 test/embedding hint；生产 worker port
   仍可服务端派生，客户端不能强制 solver 确定性。
7. **publish/push**：create 设计/输出按现有 sketch v2 写路径本地提交；本切片
   未新增 push 入口。未 commit/push/release。
8. **能力/Gate**：无 capability/manifest 变化；G0 NO-GO / G1 formal 0/15 /
   Stage 1 未启动 / 无 release 不变。

---

## 8. 复现命令（TEST-ONLY）

```powershell
# 1) 构建 shared（public）
cd luban-cad
corepack pnpm@10 --filter @luban-cad/shared run build

# 2) 隔离 C13 canary 栈（291xx）
cd D:\Github\luban-backend
node docs/canary/c13-conic-20261209/harness/stack.mjs start

# 3) 真实 1.0.5 v2 fixture + seed（private modeling-server）
cd modeling-server
corepack pnpm@10 exec tsx scripts/c13-conic-fixture.mts
cd ..
node docs/canary/c13-conic-20261209/harness/seed-fixtures.mjs

# 4) W-03 真栈证据（off -> restart with on -> create/read/output/idempotency/undo/cold reopen）
cd modeling-server
$env:W03_ROOT = "$env:TEMP\w03-create-v2-20261209"
corepack pnpm@10 exec tsx scripts/run-w03-create-v2-real-stack.mts

# 5) 停止隔离栈
cd ..
node docs/canary/c13-conic-20261209/harness/stack.mjs stop
```
