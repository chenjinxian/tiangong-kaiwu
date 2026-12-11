# C0 D-07：legacy 草图写对 v2 行的真栈裸 RPC 负例（配对证据，2026-12-10）

> **状态：私有后端工作树 + 隔离真栈证据；不是 C0 通过、不是 B0-11 关闭、不是
> CCB/ARB 签字、不是删除/迁移/发布授权、不是产品启用。**
> 本切片只在私有仓 `luban-backend/modeling-server/scripts/` 新增两个 test-only
> 脚本（fixture 生成器 + 真栈 runner）；公共仓只新增本文件。不修改 shared 契约/
> 冻结矩阵/能力账本/默认 flags，不改产品 `src/`，不 commit/push/publish。
>
> **Gate 不变**：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0。
>
> **不宣称**：C0 已过；B0-11 已关闭；v1 已只读/可删除；v2 已对等；web 组合已验；
> CCB/配对发布已完成；任何产品默认行为变化。

---

## 1. 范围与依据

前序证据 `docs/architecture/C0-D07-LEGACY-WRITE-V2-FAILCLOSED-EVIDENCE-2026-12-10.md`
用真实 `StandaloneDb` + 真实 `LubanFeatureRpcImpl` handler 证明了：

- `updateSketch`/`updateSketchConstraint` 对 v2 行稳定拒收 `sketch/legacy-write-blocked`；
- 双权威混合行稳定拒收 `sketch/dual-authority`；
- 拒绝发生在任何 EditTxn / solved-cache schema 懒导入 / OpLog 写入之前（零写）。

该文件的 §6 明确把“隔离真栈裸 RPC 负例”列为仍开放项。本文件补齐该真栈配对：

- 真实 Hub/iModel/WA/Azurite + 真实 MS WebSocket `/ipc`；
- 真实 `LubanFeatureRpcInterface.applyFeatureOp` / `applyFeatureOps`（裸 RPC，
  不经过 web/UI）；
- 真实 v2 行分别由产品创建路径（fixture）与真实 `createSketchV2` RPC（Phase B）
  建立；
- 稳定码 + 零写指纹 + 冷开复核，连续 2 次运行。

本切片不重做 StandaloneDb 证据，也不改变其结论。

---

## 2. 隔离环境与命令

### 2.1 环境

| 项 | 值 |
|---|---|
| 栈 | C13 canary 隔离真栈 `docs/canary/c13-conic-20261209/harness`（compose 项目 `c13-conic-canary`） |
| 端口 | Hub `29110`、MS `29111`、WA `29112`、Azurite `29100–29102`、Postgres `29132`、Redis `29179`、Maildev `29125/29180`（均与 live `5300/5301/5400–5403/10500–10502` 不重叠） |
| MS | 当前私有工作树源码经 `tsx src/main.ts` 运行（非 dist/发布物） |
| MS flags（隔离态） | `RPC_SKETCH_V2_MODE=enforce`、`SKETCH_V2_SOLVER_MODE=worker`、`SKETCH_V2_OUTPUT_MODE=enforce`、`NAMING_V2_ENABLED=true`、`SESSION_ISOLATION_MODE=enforce`、`SESSION_BRIEFCASE_LAYOUT=per-session` |
| 测试专用 MS env | `SKETCH_V2_CREATE=off`（Phase A）/ `=on`（Phase B）；`LUBAN_SOLVER_TENANT_MAP=<admin email>=c0d07-tenant`（仅隔离栈，用于 legacy 对照的 v1 求解租户接缝；产品默认无此项） |
| RPC 版本 | `LubanFeatureRpcInterface.interfaceVersion = 1.90.0`（两次运行一致） |
| linked shared dist | `index.js` sha256 `3747e2890614a825dacd210091ce6587a86644d27530b65e2fdcf5d9dc213387`（两次运行一致） |
| 私有仓源码 | `cf9c1b41cc4b16cadc042e4b634d0a9b795bfdee` + 未提交工作树（D-07 gate 改动及本切片 test-only 脚本；`modelingServerDirty=true`） |
| fixture | LubanCAD schema `1.0.5`，sha256 `8deeaa6e9712c9427750f3cdbbfa5237121537ce3eeb8d9d458af734de7e42ad`，1,531,904 bytes |
| 数据 | 合成 fixture（scope `c0-d07-e2e-scope-20261210`）；不触碰 live 栈/真实用户文档 |

fixture 行（每次 seed 后）：

| 行 | element id | 状态 |
|---|---|---|
| 合法 v2 | `0x16` | `paramsVersion=2` + `LubanCAD.SketchDesign` aspect（产品 `SketchDesignPersistence.createSketchDesign` 创建，`sketchId=lbid_1834b0a7…`，rev 1，`designHash=sha256:caa4f73f…`） |
| 双权威 | `0x1f` | legacy 行 `paramsVersion=1` 但存在 `SketchDesign` aspect（test-only 故意不一致态；aspect 事实从合法行复制） |
| 残缺 v2 标记 | `0x20` | legacy 行只写 `sketchId=lbid_aaaa…`/`sketchRevision=1`/`designHash=sha256:bbbb…`，无 `paramsVersion`、无 aspect |

### 2.2 命令（实际执行）

```text
# 1) 起隔离栈（291xx；未启动 live MS）
node docs/canary/c13-conic-20261209/harness/stack.mjs start

# 2) 生成 test-only fixture（真实 solver worker；schema 1.0.5）
cd modeling-server
corepack pnpm@10 exec tsx scripts/c0-d07-v2-negatives-fixture.mts

# 3) 上传到隔离 Hub（WA /baseline/process 转 CloudSqlite）
cd ..
C13_FIXTURE="$TEMP/c0-d07-legacy-v2-20261210/fixtures/c0-d07-v2-negatives-1.0.5.bim" \
  node docs/canary/c13-conic-20261209/harness/seed-fixtures.mjs

# 4) run-1（每次 run 前重新 seed，因为 Phase B 的 pushChanges 会向隔离 iModel 追加 changeset）
cd modeling-server
C0D07_RUN=run-1 corepack pnpm@10 exec tsx scripts/run-c0-d07-legacy-write-v2-real-stack.mts

# 5) 重新 seed → run-2
C0D07_RUN=run-2 corepack pnpm@10 exec tsx scripts/run-c0-d07-legacy-write-v2-real-stack.mts

# 6) stop + compose down -v + 清理 env/state/cache（保留 evidence）
node docs/canary/c13-conic-20261209/harness/stack.mjs cleanup
```

test-only 脚本（私有仓，未提交）：

- `modeling-server/scripts/c0-d07-v2-negatives-fixture.mts`
- `modeling-server/scripts/run-c0-d07-legacy-write-v2-real-stack.mts`

证据 JSON（本机临时目录，未入库；清理后保留）：
`%TEMP%/c0-d07-legacy-v2-20261210/evidence/run-1.json` 与 `run-2.json`；
fixture 及 manifest 位于同目录 `fixtures/`。

两次运行均输出 `checks 65/65 passed`、`negatives 8/8 expected, 0 unexpected`。

---

## 3. 真栈结果（两次运行）

### 3.1 场景与稳定码

每次运行覆盖 8 个裸 RPC 负例（全部 `ok:false`）：

| # | 场景 | 入口 | 稳定码 | run-1 | run-2 |
|---|---|---|---|---|---|
| A1 | 合法 v2 行（fixture，`paramsVersion=2`）`updateSketch` | `applyFeatureOp` | `sketch/legacy-write-blocked` | PASS | PASS |
| A2 | 合法 v2 行 `updateSketchConstraint` | `applyFeatureOp` | `sketch/legacy-write-blocked` | PASS | PASS |
| A3 | 双权威行（aspect + `paramsVersion=1`）`updateSketch` | `applyFeatureOp` | `sketch/dual-authority` | PASS | PASS |
| A4 | 残缺 v2 标记行（无 `paramsVersion`/aspect）`updateSketch` | `applyFeatureOp` | `sketch/legacy-write-blocked` | PASS | PASS |
| A5 | 合法 v2 行组成员 `updateSketch` | `applyFeatureOps` | `sketch/legacy-write-blocked` | PASS | PASS |
| B1 | 真实 `createSketchV2` 创建的 v2 行 `updateSketch` | `applyFeatureOp` | `sketch/legacy-write-blocked` | PASS | PASS |
| B2 | 同 B1 行 `updateSketchConstraint` | `applyFeatureOp` | `sketch/legacy-write-blocked` | PASS | PASS |
| B3 | 同 B1 行组成员 `updateSketch` | `applyFeatureOps` | `sketch/legacy-write-blocked` | PASS | PASS |

代表错误串（真栈原样）：

```text
sketch/legacy-write-blocked: Sketch 0x16 is a v2 design row (paramsVersion=2);
legacy sketch params writes are refused (zero writes) — use applySketchEdit/deleteSketchV2

sketch/dual-authority: Sketch 0x1f has 1 LubanCAD.SketchDesign aspect(s) without paramsVersion=2;
duplicate design authority — legacy sketch params writes are refused (zero writes)

sketch/legacy-write-blocked: Sketch 0x20 carries v2 row markers without paramsVersion=2;
legacy sketch params writes are refused (zero writes)
```

Phase B 的 `createSketchV2` 在 `SKETCH_V2_CREATE=on`（隔离 MS 重启）下成功：
`ok:true`、`kind=v2`、`sketchRevision=1`、`designHash` 为 `sha256:` 64 hex，
element id `0x30000000001`；对应行 `paramsVersion=2` + `SketchDesign` aspect。
随后三个 legacy 写全部在同一行上被稳定拒收。

### 3.2 零写指纹（每次拒收前后逐字比较）

指纹（在 `saveChanges` 后的会话 briefcase 副本上只读读取）：

- 全部 `LubanCAD.Sketch` 行：`paramsVersion`/`sketchId`/`sketchRevision`/`designHash`/
  `lastReceiptId` + **`Params` 原始字节** + `JsonProperties`；
- 全部 `LubanCAD.SketchDesign` aspect：`paramsVersion`/`sketchRevision`/`designHash`/
  `definitionJson`/`planeJson`/`unitSystemJson`/`updatedAt`；
- 全量 `LubanCAD.OpLogEntry` 表（id/opType/payload/undone/discarded）；
- `db.txns.getCurrentTxnId()`、`db.changeset.id/index`；
- IPC `hasPendingTxns`（拒收前/后）。

两次运行每个负例的 `zeroWrite=true`、`pendingBefore=false`、`pendingAfter=false`，
且：

| 阶段 | txn id（前后） | OpLog 行数 | Sketch 行数 | SketchDesign 行数 | changeset index |
|---|---|---|---|---|---|
| Phase A（每次拒收） | `0x100000000` → `0x100000000` | 2 → 2 | 3 → 3 | 2 → 2 | 0 → 0 |
| Phase B（每次拒收） | `0x100000000` → `0x100000000` | 4 → 4 | 4 → 4 | 3 → 3 | 1 → 1 |

即：设计 revision/designHash/params 原始字节、BIS aspects、OpLog、txn id、
changeset 在每次被拒的 legacy 写前后完全不变；无 pending txn。

> `hasPendingTxns` 语义注记（本切片实测）：该 IPC 返回的是“本地未 push 的工作”，
> 不是“存在未结束 EditTxn”。`createSketchV2` 产生本地提交后它变 true，且
> `saveChanges` 不清零，只有 `pushChanges` 后回到 false。因此 Phase B 先
> `pushChanges` 合成 create（隔离 iModel changeset index 0→1），再以
> `pending=false` 为基线执行负例；两次运行均验证 push 后 pending=false、
> 负例前后仍为 false。此注记是 harness 设计事实，不是产品缺陷。

### 3.3 冷开复核

每个阶段结束时关闭并重新打开同一会话 briefcase（同一 session/client）：

| 阶段 | 合法/创建的 v2 design 读取 | 全文档指纹 | pending |
|---|---|---|---|
| Phase A | 字节相同（`legalDesignPreClose === legalDesignPostReopen`） | 相同 | true → true（legacy 对照留下未 push 工作，符合预期；开合不改变 pending 态） |
| Phase B | 字节相同 | 相同 | false → false |

冷开后 txn id 同样未推进（Phase A `0x400000000`，Phase B `0x100000000`；
两阶段分别与关闭前相同）。

### 3.4 阴性对照（gate 窄）

同一真栈上，`insertSketch` + `updateSketch` + `updateSketchConstraint` 对
**真 legacy 行**仍成功（两次运行均为 `ok:true`）：

- 新行 element id `0x20000000001`；
- 行保持 legacy（无 `paramsVersion`、无 `SketchDesign` aspect）；
- `params` 包含更新后的约束值 `"value":7`；
- 既有三行权威行在 legacy 写前后指纹不变。

说明拒收不是“所有草图写都失败”，而是只针对 v2/混合权威行的窄门。
（legacy 对照需要隔离栈的 `LUBAN_SOLVER_TENANT_MAP`：stock 本地 Hub `/auth/me`
无 `tenantId`，v1 求解租户接缝默认 fail-closed；该 allowlist 仅写入隔离 MS env。）

### 3.5 两次运行一致性（flaky 记录）

| 项 | run-1 | run-2 |
|---|---|---|
| checks | 65/65 | 65/65 |
| negatives | 8/8 expected / 0 unexpected | 8/8 expected / 0 unexpected |
| 稳定码集合 | 完全一致 | 完全一致 |
| txn/OpLog/行数指纹 | 完全一致 | 完全一致 |
| 冷开结果 | design 字节相同 + 指纹相同 | design 字节相同 + 指纹相同 |
| 合法对照 | 3/3 ok | 3/3 ok |
| 非确定项 | `createSketchV2` designHash 与 push changeset id 每次不同（预期，合成文档/时间相关） | 同左 |

**结论：无 unexpected、无 flaky。** 两次运行的全部稳定码、零写事实与冷开结果
一致；真栈行为与 StandaloneDb 证据一致。

---

## 4. 与 StandaloneDb 证据的差异/一致性

- 稳定码一致：`sketch/legacy-write-blocked`、`sketch/dual-authority`。
- 零写语义一致：参数原始字节/BIS aspect/OpLog/txn 均不变；真栈额外证明无
  pending（unpushed）工作新增（Phase A 基线与 Phase B push 后基线）。
- 真实 RPC 传输层（`/ipc` + `LubanFeatureRpcInterface`）不引入新的校验/包装
  差异；错误以 `FeatureOpResult.error` 前缀原样返回。
- `updateSketchConstraint` 在空 v2 设计上（不存在 constraintId 6）仍返回门码：
  证明 gate 在约束查找/求解之前。
- 未发现真栈与 StandaloneDb 的行为缺口；无最小复现/产品修复。

---

## 5. 仍开放（如实说明）

1. **web/UI 组合未验证**：C13 隔离栈没有 web 容器；本证据是裸 RPC 后端证据。
   `VITE_SKETCH_V2_MODE=off` 的 web 组合（C0 退出条件措辞）仍待独立真栈/UI
   证据；web 侧已有的 `web-sketch-v2/legacy-write-blocked` 客户端阻断不等于
   本后端配对。
2. **损坏 v2 行真栈负例未构造**：`paramsVersion=2` 但缺/坏 `SketchDesign`
   aspect 或 legacy params 非法 JSON 的 row 只在 StandaloneDb 证据覆盖；在真栈
   fixture 中刻意未直接改 BIS 制造该态。属后续可补项，不属本切片要求的
   “合法 v2 / 残缺标记 / 双权威”三项。
3. **CCB 与配对发布**：owner/CCB 签收、shared/backend/web 同批次发布、
   `interfaceVersion=1.90.0` 发布仍未发生（B0-12 口径不变）。
4. **`updateVariables` 含表达式草图重解路径**：仍只有持久化助手守卫/事务内
   abandon 的既有结论（见前序文件 §7.4），无本切片的早期门。
5. **B0-11 仍开放**：本文件只补齐“真栈裸 RPC 负例”这一子项；C0 其余退出条件
   （机械 freeze 门、`sketchSlot` 口径、v1-only ADR 横幅等）不变。
6. **live 栈未验证**：live Hub/nginx 在运行、MS `:5401` 未运行；本切片未启动
   live MS、未触碰 live 数据/卷。证据不适用于 live/release。
7. **fixture 合成态**：双权威行的 `SketchDesign` 事实是从合法行复制的
   test-only 不一致态；仅用于证明 gate 分类，不代表任何产品迁移/fixture。

---

## 6. 清理与隔离核对（2026-12-10）

清理命令：`node docs/canary/c13-conic-20261209/harness/stack.mjs cleanup`
（= stop 宿主进程 + `docker compose -p c13-conic-canary down -v --remove-orphans`
+ 删除 env/state/logs/ms-cache/fixtures，保留 evidence）。

核对结果：

- 291xx 端口无 LISTENING（仅 TIME_WAIT 残留连接）；
- 无 `c13-conic-canary` 容器/卷残留（`docker ps -a` / `docker volume ls`）；
- 隔离宿主进程（Hub/MS/WA pid）已退出；
- live 栈不变：`tiangong-kaiwu-release-*` 容器齐全，Hub `:5400/health/live=200`、
  nginx `:5301=200`，MS `:5401` 仍为未运行（与切片前一致）；live 卷未删除/未新增。

---

## 7. 不宣称

- 不是 C0/C5 通过，不是 B0-11 关闭，不是 CCB/ARB 签字，不是删除/迁移/发布授权。
- 不宣称 v1 已只读/可删除；不宣称 v2 已对等/产品启用。
- 不宣称任何 shared 契约、schema、能力账本、默认 flags 或产品行为发生变化。
- 不修改 `docs/README.md`、cutover 图、总表、冻结矩阵；本文件只新增自身。

---

*C0 D-07 true-stack bare-RPC pairing evidence；2026-12-10；私有仓只新增两个
test-only 脚本；公共仓只新增本文件；未 commit/push。*
