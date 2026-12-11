# C0 D-07：legacy 草图写对 v2 行 fail-closed + 零写（配对证据，2026-12-10）

> **状态：私有后端工作树证据；不是 C0 通过、不是 CCB/ARB 签字、不是删除/迁移授权、
> 不是产品启用、不是真栈/release 证据。**
> 本切片只在私有仓 `luban-backend/modeling-server` 收紧 legacy 草图写门并新增
> StandaloneDb 测试；公共仓只新增本文件。不修改 shared 契约/冻结矩阵/能力账本/
> 默认 flags，不启用任何 v2 能力，不 commit/push/publish。
>
> **Gate 不变**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0。
>
> **不宣称**：C0 已过；B0-11 已关闭；真栈已验证；v1 已只读/可删除；v2 已对等；
> `sketchSlot` 口径已修正；CCB/配对发布已完成；任何产品默认行为变化。

---

## 1. 范围与依据

依据：

- `docs/architecture/SINGLE-ARCHITECTURE-CUTOVER-MAP-2026-12-09.md` §4 C0 退出条件 5：
  `VITE_SKETCH_V2_MODE=off` 时对 v2 行调用 legacy `updateSketch`/
  `updateSketchConstraint` 的后端零写需有真栈/契约测试。
- `docs/architecture/C5-V1-RETIREMENT-READINESS-2026-12-10.md` B0-11：
  “v2 行 legacy `updateSketch` 后端 fail-closed 未配对真栈验证”。
- `docs/architecture/C0-V1-FREEZE-GUARD-EVIDENCE-2026-12-10.md` §6.1：
  静态 v1 freeze 门不覆盖运行时写门，D-07 后端配对仍待。
- `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md` D-21.8：
  “旧 writer 对 v2 行 fail-closed（现有 `updateSketchParams` 拒绝即证据）”。

本切片交付（仅私有后端 + 本文件）：

| 文件 | 作用 |
|---|---|
| `modeling-server/src/feature/LubanCadSchema.ts` | 只读分类器 `legacySketchWriteV2Rejection`；`updateSketchParams` 在任何写之前使用它 |
| `modeling-server/src/feature/FeatureService.ts` | `updateSketch`/`updateSketchConstraint` 单 op 与组的早期写门（precompute/schema 导入/warm/EditTxn 之前） |
| `modeling-server/src/feature/FeatureService.legacyWriteV2FailClosed.test.ts` | 10 个 StandaloneDb 测试（见 §4） |
| 本文件 | 审计、稳定码、零写断言、测试结果与仍开放项 |

---

## 2. 修复前审计（legacy 写对 v2 行的真实行为）

审计对象：`FeatureRpcImpl.applyFeatureOp`/`applyFeatureOps` → `FeatureService.applyOp`/
`applyOpGroup` → 预解算 → `EditTxn` → `updateSketchParams`（唯一 legacy 草图 params 写点）。

| legacy 写 | 目标 | 修复前行为 | 判定 |
|---|---|---|---|
| `updateSketch` | 合法 v2 行（`paramsVersion=2` + `SketchDesign`） | 先预解算（读只读 legacy 快照并求解），`EditTxn` 内 `updateSketchParams` 抛 `paramsVersion` 守卫 → abandon；行/params/aspect 不变，错误为无稳定码前缀的中文串 | **fail-closed 但非严格零写**：`ensureSolvedCacheWritesReady`/`ensureSolvedCacheSchema` 在该守卫之前运行；临时 StandaloneDb 探针实测拒绝后文档被懒导入 `LubanSolvedCache 1.0.0`（BIS 写） |
| `updateSketchConstraint` | 合法 v2 行 | 同上（同一写点/同一守卫/同一错误串） | 同上 |
| `insertSketch` | 无目标行（创建新行） | 正常创建新的 legacy 行；不触碰既有 v2 行 | **按设计允许**（C0 不得提前禁用 v1 写）；证据改为“既有 v2 行零改动 + 新行是 legacy” |
| `updateSketch` | 双权威混合行（`SketchDesign` aspect 存在但 `paramsVersion` 为 1/缺省） | **守卫只看 `paramsVersion` → 放行**；直接 `updateSketchParams` 也放行，可覆写只读 legacy 快照而 aspect 仍在（第二事实） | **缺口（已修复）**：与 v2 严格读面 `sketch/dual-authority` 口径不一致 |
| `updateSketch` | 残缺 v2 行（只有 v2 标记、无 `paramsVersion`） | 守卫放行 | **缺口（已修复）** |
| `updateSketch`/`updateSketchConstraint` | 损坏 v2 行（`paramsVersion=2`，缺/坏 `SketchDesign`） | `paramsVersion` 守卫仍拒收（在预解算之后） | fail-closed，但错误码/时机不佳（已前移并稳定化） |

审计结论：**对合法 v2 行本来就会拒收，但不是“稳定码 + 严格零写”**；对双权威/残缺
v2 行存在真实缺口。`insertSketch` 没有 v2 目标，正确语义是允许创建 legacy 行且不
触碰既有 v2 行（不是拒收）。

---

## 3. 最小修复（只收紧，不放宽）

### 3.1 只读分类器（persistence 纵深防御）

`LubanCadSchema.ts` 新增 `legacySketchWriteV2Rejection(db, sketchId, props?)`，
读取原始元素 props（**不解析 params JSON**，损坏快照也能按标记识别）并检查
`SketchDesign` aspect。任一条成立即返回稳定拒收串：

- `paramsVersion` 存在且 ≠ 1：
  - `=2` → `sketch/legacy-write-blocked`（v2 行）；
  - 其它/未来版本 → `sketch/legacy-write-blocked`（未知版本）。
- `paramsVersion` 缺省/1 但存在 `LubanCAD.SketchDesign` aspect →
  `sketch/dual-authority`（双权威，与 v2 严格读面同码）。
- `paramsVersion` 缺省/1 但携带 v2 行标记（`sketchId`/`sketchRevision`/
  `designHash`/`lastReceiptId`）→ `sketch/legacy-write-blocked`（残缺 v2）。
- 其余（真 legacy 行）→ `undefined`，行为逐字不变。

`updateSketchParams` 在 `entities/constraints` 形态校验与任何 `updateElement` 之前
调用该分类器（覆盖 `updateSketch`、`updateSketchConstraint`、变量重解草图等所有
legacy params 写调用方）。

### 3.2 服务早期门（严格零写 + 稳定码）

`FeatureService` 新增只读 `legacySketchWriteV2RowError(op)`，只对
`updateSketch`/`updateSketchConstraint` 生效：

- 单 op：`applyOpInternalScoped` 在 `v2WritePreflight` 之后、`plannerView`/config/
  图门/precompute/求解/`ensureSolvedCacheWritesReady`/`ensureWarm`/`EditTxn` 之前拒收；
- 组：`preflightGroupSketchSolves` 的最前面逐成员拒收（早于组前 precompute/求解/
  `ensureSolvedCacheSchema`/`beginMultiTxnOperation`）。

门槛与 `RPC_SKETCH_V2_MODE`/`SKETCH_V2_*` 无关（D-07 要求写门与 mode 解耦）；
`insertSketch` 不在门内（无目标行）；真 legacy 行行为不变。

### 3.3 稳定码

| 码 | 触发 | 表面 |
|---|---|---|
| `sketch/legacy-write-blocked` | v2 行（`paramsVersion=2`）、未知版本、残缺 v2 标记 | `FeatureOpResult.error` 前缀（legacy DTO 无 code 字段，与既有 `sketch/delete-v2-required` 同口径） |
| `sketch/dual-authority` | `SketchDesign` aspect 存在但 `paramsVersion≠2` | 同上；与 `SketchDesignPersistence` 严格读面同码 |

持久化助手 `updateSketchParams` 抛出的 `Error.message` 使用同一稳定码前缀。

---

## 4. StandaloneDb 证据

测试文件：`modeling-server/src/feature/FeatureService.legacyWriteV2FailClosed.test.ts`
（10 测试，真实 `StandaloneDb` + 真实 `FeatureService`/`updateSketchParams` +
真实 `LubanFeatureRpcImpl` handler；1.0.4 schema、`NAMING_V2_ENABLED=1` 仅测试进程）。

零写指纹（失败前后逐字比较）：

- 行：`paramsVersion`/`sketchId`/`sketchRevision`/`designHash`/`lastReceiptId` +
  `params` 原始字节 + `jsonProperties`；
- `LubanCAD.SketchDesign` aspect JSON（存在性 + `definitionJson`/pins）；
- 派生 `LubanSolvedCache` schema 是否存在（证明拒收早于懒导入）；
- `db.txns.getCurrentTxnId()`（已提交事务未推进）；
- `OpLog` 条目数（无审计/op 日志写入）。

| # | 场景 | 入口 | 期望 |
|---|---|---|---|
| 1 | 合法 v2 行 + `updateSketch` | `FeatureService.applyOp` | `sketch/legacy-write-blocked`；指纹不变；`LubanSolvedCache` 仍未导入 |
| 2 | 合法 v2 行 + `updateSketchConstraint` | `FeatureService.applyOp` | 同上 |
| 3 | 损坏 v2（`paramsVersion=2`，删除 `SketchDesign`）`updateSketch`+`updateSketchConstraint` | `FeatureService.applyOp` | 同码；指纹不变 |
| 4 | 损坏 v2（`paramsVersion=2`，legacy params 非法 JSON）`updateSketch`+`updateSketchConstraint` | `FeatureService.applyOp` | 同码（原始标记判定，不依赖 params 解析）；指纹不变 |
| 5 | 双权威混合行（aspect + `paramsVersion=1`）`updateSketch` | `FeatureService.applyOp` + 直接 `updateSketchParams` | `sketch/dual-authority`（两层一致）；指纹不变 |
| 6 | 残缺 v2 行（只有 `sketchId`/`designHash` 标记）`updateSketch` | `FeatureService.applyOp` | `sketch/legacy-write-blocked`；指纹不变 |
| 7 | 真 legacy 行对照：`updateSketch` + `updateSketchConstraint` | `FeatureService.applyOp`（真实求解器） | `ok:true`，params 更新，行仍为 legacy（无标记/aspect） |
| 8 | 含 v2 行的文档 + `insertSketch` | `FeatureService.applyOp` | `ok:true`；新行是 legacy；既有 v2 行指纹不变 |
| 9 | 合法 v2 行 + `updateSketch` | 真实 RPC `LubanFeatureRpcImpl.applyFeatureOp` | `sketch/legacy-write-blocked`；指纹不变 |
| 10 | 合法 v2 行 + `updateSketch` 组成员 | 真实 RPC `LubanFeatureRpcImpl.applyFeatureOps` | `sketch/legacy-write-blocked`；整组零写（指纹不变） |

注：负例不触发 legacy 求解器；对照/插入用例走既有求解路径（本机 native/worker
可用，与 `SketchOps.test.ts` 同环境）。

---

## 5. 测试与静态检查（2026-12-10，Windows + corepack pnpm@10）

### 5.1 定向

```text
vitest run src/feature/FeatureService.legacyWriteV2FailClosed.test.ts
Test Files 1 passed (1) / Tests 10 passed (10)
```

### 5.2 相关套件

```text
vitest run src/feature/FeatureService.legacyWriteV2FailClosed.test.ts \
  src/feature/SketchOps.test.ts src/feature/SketchV2Migration.test.ts \
  src/feature/FeatureRpcImpl.deleteSketchV2.test.ts src/feature/LubanCadSchema.test.ts \
  src/feature/FeatureService.test.ts src/feature/FeatureRpcImpl.test.ts
Test Files 7 passed (7) / Tests 146 passed (146)
```

### 5.3 全量（modeling-server）

```text
vitest run
Test Files  381 passed | 1 skipped (382)
Tests  4743 passed | 1 expected fail | 24 skipped (4768)
exit 0
```

（如实记录：首次全量运行是在编辑源文件期间启动的，Vite 模块缓存使新增的
“损坏 params JSON”用例读到旧分类器而失败；该失败属于运行方式伪影。源码冻结后
在稳定树上重跑，全部通过。定向与相关套件也均在稳定树上重跑通过。）

### 5.4 tsc / eslint

- `eslint src/feature/LubanCadSchema.ts src/feature/FeatureService.ts
  src/feature/FeatureService.legacyWriteV2FailClosed.test.ts`：**clean**。
- `tsc --noEmit`（仅本切片两个生产文件 + 依赖）：**exit 0**。
- `tsc --noEmit`（全仓）：**1 个既存错误**，位于
  `modeling-server/src/feature/SketchV2Rpc.ts`（v2 relation-op 字段收窄，属本切片
  之前已存在的未提交工作树改动；本切片未改该文件）。本切片文件无类型错误。

---

## 6. 隔离真栈（未运行，如实说明）

按 `docs/PORTS.md` 与 `netstat` 检查：live 容器栈在位（HUB :5400、nginx :5301、
WA :5402、Azurite :10500–10502），但 **MS :5401 与 web :5300 未运行**；无隔离栈
（291xx/153xx）在跑。

未运行原因：

1. 真栈负例需要隔离栈 + 真实 1.0.5 v2 fixture + MS v2 环境 + 登录；当前只有 live
   栈且 MS 未起，启动源 MS 会与并行 shared 修改/其他会话共用 live 栈，风险与范围
   不允许。
2. Web 客户端在 RPC 之前已用 `web-sketch-v2/legacy-write-blocked` 阻断 v2 行的
   legacy 写，UI e2e 无法到达后端门；真栈负例必须用裸 RPC 客户端，而现有真栈
   runner（`scripts/e2e-sketch-v2-*.ps1`、私有 `run-*-real-stack.mts`）没有
   “v2 行 legacy update” 负例。
3. 本切片的 handler 路径已由 StandaloneDb 上的真实 `LubanFeatureRpcImpl` +
   真实 service/persistence 覆盖（§4 #9/#10）；剩余缺口仅为“真实 Hub/briefcase
   上的同一负例”。

**B0-11 的“真栈配对”项仍开放**；本文件不宣称 C0 退出条件 5 已完成，只提供
后端契约/StandaloneDb 配对证据。

---

## 7. 仍开放

1. 隔离真栈裸 RPC 负例（v2 行 legacy `updateSketch`/`updateSketchConstraint` 零写），
   以及 `VITE_SKETCH_V2_MODE=off` 组合；B0-11。
2. CCB 签收与 shared/backend/web 配对发布；`interfaceVersion=1.90.0` 仍未发布，
   `dist-backend` packaged shared 仍为旧版（B0-12）。本切片不涉及版本列车。
3. `sketchSlot` capability=`full` 与 ledger=`partial` 的口径修正（B0-11/B1-07）。
4. `updateVariables` 的含表达式草图重解路径：`updateSketchParams` 守卫会在事务内
   拒收（abandon 零写），但没有本切片的早期门；如 v2 行只读快照含 expression，
   变量 op 会先预解算/懒导入派生 schema 后才失败。不属 D-07 的
   insert/update/updateConstraint 三项，登记为后续收紧项。
5. `migrateSketchDisplayState`（既有显示迁移）可能重写 placement/清几何；本切片
   未审计其对异常 v2 行的行为。
6. C0 仍未过：本文件只覆盖退出条件 5 的后端契约配对；机械 freeze 门（已另证）、
   `sketchSlot` 口径、v1-only ADR 横幅等仍按 C0 图执行。

## 9. 2026-12-10 补记（relations 契约 widen 后的编译修复）

shared relations 契约 widen 后，`SketchV2Rpc.mapSketchEditOpsV2` 的
`deleteConstraint` 兜底分支对新增 relation op 失去类型收窄（全仓 `tsc` 1
error，非本切片逻辑引入）。主会话已修复：

- 显式 `deleteConstraint` 分支（仅该 kind 读取 `constraintId`）；
- relation ops 在私有 materializer 接入前稳定 fail-closed
  `sketch/edit-batch-invalid`（错误消息含 op kind，路径 `ops[i].kind`），
  不再被误读为约束删除；
- `tsc --noEmit` 现 **PASS**；D-07 + sketchV2 定向 **54/54 PASS**。

该补记不改变 D-07 结论、零写语义或仍开放项；关系 materializer 属独立切片。

---

## 8. 不宣称

- 不是 C0/C5 通过，不是 B0-11 关闭，不是 CCB/ARB 签字，不是删除/迁移/发布授权。
- 不宣称真栈已验证；不宣称 v1 已只读/可删除；不宣称 v2 已对等/产品启用。
- 不宣称任何 shared 契约、schema、能力账本、默认 flags 或产品行为发生变化。
- 不修改 `docs/README.md`、cutover 图、总表、冻结矩阵；本文件只新增自身。

---

*C0 D-07 backend pairing working-tree evidence；2026-12-10；私有仓只改
gate/persistence/测试；公共仓只新增本文件；未 commit/push。*
