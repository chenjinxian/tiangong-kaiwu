# R-Sketch Relations Pattern 独立真栈 bare-RPC 证据（2026-12-10）

> 状态：**ISOLATED TRUE-STACK BARE-RPC EVIDENCE（private materializer；默认
> OFF；无 Web/UI；不是 C0/CCB/release）。**
> 私有 `modeling-server` 工作树实现 + 独立 canary 真栈（真实 WebSocket `/ipc`、
> 真实 `LubanFeatureRpcInterface.applySketchEdit`、真实 solver worker + 真实
> output producer）；合成 fixture；两次独立运行（run-1/run-2）各 **106/106
> checks 通过**。未向任何代码仓 commit/push、未 release；未启用产品；未修改
> 任何 README/checkpoint/board/backlog/freeze/contract 文件。
> （隔离栈内部对合成 iModel 的 briefcase `pushChanges` 只是变更集推进，
> 与代码仓/发布无关。）
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、Stage 1 未启动、无
> release**。能力账本不因本文件改变。
>
> 依据：Draft `docs/architecture/ADR-P1A-SKETCH-RELATIONS-DRAFT-2026-12-10.md`
> §3/§4/§10；shared 证据
> `docs/architecture/R-SKETCH-RELATIONS-PATTERN-SHARED-EVIDENCE-2026-12-10.md`；
> 私有 materializer 证据
> `docs/architecture/R-SKETCH-RELATIONS-PATTERN-PRIVATE-EVIDENCE-2026-12-10.md`。
> 本文件只记录隔离真栈 bare-RPC 的实测结果，不复制私有源码，不宣称任何
> Onshape 1:1、求解器关系语义、Web/UI 或产品可用性。

---

## 0. 结论摘要

- 两次独立运行（不同合成 iModel、不同 seed、不同 StableId）均 **106/106
  checks 通过**；稳定失败码、Region 数量、面积与解析圆心在两次运行中完全一致；
  StableId 按预期随独立 seed 不同（不跨 run 比较）。
- 线性 pattern：seed circle r=1 完全约束（center Fix + driving radius）→
  `linearPattern` angle 0 / distance 10 / count 3 → **3 个 Region、面积各
  π、`solveStatus:"solved"`、`outputEligible:true`**；relation `idMap.kind:
  "relation"`、账本 index 1..2 active、生成实体 `origin:"relation"`、legacy
  `params` 保持空（无 v1-copy）。
- update：distance 10→20 全部生成 entity/vertex/constraint StableId 不变；
  count 3→2 → 2 Region，index-2 记录保持 active（越界）并被 output 排除；
  count 2→3 → 3 Region 且复用同一 index-2 ID。
- skip index 1 → 2 Region（seed + 兄弟实例）；重复 skip 设计事实幂等
  （designHash/账本/Region 不变，但会提交新 revision，见 §8）。
- deleteRelation 删除全部生成物、保留 seed Region；re-create 铸造**新**
  canonical relation id；参考几何（seed/direction/center）在 relation 存在时
  `sketch/entity-in-use`，删除 relation 后可删。
- 一次批次 undo/redo（`SKETCH_V2_OUTPUT_UNDO_GROUP=on`，test-only）恢复
  relation 与同一生成 ID；cold close/reopen 后 design/output 读取逐字节一致。
- 圆周 pattern：full-turn equal spacing、reverse、90° partial +
  `equalSpacing:false` 均得到解析圆心与 n × πr²；中心重合的 seed 稳定拒绝
  （`sketch/relation-invalid`，exact overlap）。
- 7 个预期失败/拒绝场景全部零写（sketch 行 Params/JsonProperties、SketchDesign
  aspect、SketchOutputRecord、OpLogEntry、txn id、changeset id/index、
  `hasPendingTxns` 前后一致）；gate off 重启后 relation 批次稳定
  `sketch/relation-disabled` 且零写。
- 清理后 291xx 端口/容器/卷全部消失；live 栈未动（Hub 5400、nginx 5301、
  live MS 5401 保持停止、其余 live 容器健康）。

---

## 1. 环境与边界

- 使用既有私有 **C13 conic 独立 canary 栈**（private repo `docs/canary`
  类别）：compose project `c13-conic-canary`，只使用隔离端口
  `29100/29110/29111/29112`（Azurite/Hub/MS/WA）与 compose 自身的
  Postgres/Redis/Maildev 隔离端口；MS 以 `tsx src/main.ts` 运行**当前工作树
  源码**（不是 dist、不是发布产物）。
- Live 栈边界：`5300/5301/5400/5401/5402/5403/10500-10502` 全程未启动、
  未停止、未重启；**live MS 5401 在运行前后均保持停止**；live 容器
  （nginx/Hub/WA/Postgres/Azurite/Redis/Maildev）健康状态未变。
- 合成 fixture：真实 LubanCAD 1.0.5 BIM（真实 create 路径 + 真实 solver
  worker 生成空 v2 sketch），经隔离 webhook-agent baseline 流程注入隔离 Hub；
  每个 run 前重新 seed 一个**全新合成 iModel**（scope
  `c13-conic-e2e-scope-20261209`），run-1/run-2 使用不同 iModel/seed。
  无真实用户文档、无生产数据、无密钥写入本文件。
- 隔离 MS flags（`state/env/ms.env`，仅隔离栈；产品默认未改）：

| flag | 值 | 说明 |
|---|---|---|
| `RPC_SKETCH_V2_MODE` | `enforce` | harness 默认 |
| `SKETCH_V2_CREATE` | `on` | 真实 RPC 创建 v2 sketch |
| `SKETCH_V2_RELATIONS` | `on`（主场景）/ `off`（gate-off 重启） | 被测 gate |
| `SKETCH_V2_SOLVER_MODE` | `worker` | 真实 solver worker |
| `SKETCH_V2_OUTPUT_MODE` | `enforce` | 真实 output producer 落盘 |
| `SKETCH_V2_OUTPUT_UNDO_GROUP` | `on`（test-only，经 harness `C13_UNDO_GROUP=on`） | 一次批次 undo 同时覆盖 design+output；产品默认 off |
| `NAMING_V2_ENABLED` | `true` | 真实 NamingService |
| `SESSION_ISOLATION_MODE` | `enforce` | |
| `SESSION_BRIEFCASE_LAYOUT` | `per-session` | |

- 源码 provenance（两次 run 相同）：private `modeling-server` HEAD
  `cf9c1b4`，工作树 dirty（含本次 pattern 实现）；`@luban-cad/shared` link
  dist `index.js` sha256
  `3747e2890614a825dacd210091ce6587a86644d27530b65e2fdcf5d9dc213387`；
  RPC interface version 未变，仍为 `1.90.0`（未发布列车）。

---

## 2. 方法（真实公开写管道，无手写 BIS）

1. 真实 RPC `createSketchV2` 创建空 v2 sketch（真实 BIS 行 + SketchDesign
   aspect + CommandJournal head）。
2. 真实 RPC `applySketchEdit` 有序批次创建 seed：`createEntity` circle +
   `createConstraint` `fix`（circle center vertex）+ `createConstraint`
   `dimension`（`subfamily:"radius"`，driving）。三个 op 同批提交，真实
   solver 解到 DOF 0；无任何手写 Params/aspect。
3. 真实 RPC `applySketchEdit` 提交 relation op：
   `createRelation` / `updateRelation` / `skipRelationInstance` /
   `deleteRelation`，以及对照用的 `deleteEntity`。
4. 读面：`getSketchDesign`（严格 v2 design，含 `editRelations` 账本）与
   `getSketchV2Output`（已持久化 output/Region）。
5. 每次预期失败前后，把已保存 briefcase 热拷贝后以只读 `BriefcaseDb` 读取
   BIS 指纹：全部 `LubanCAD.Sketch` 的 raw `Params` + `JsonProperties`、
   全部 `LubanCAD.SketchDesign` 定义/plane/unitSystem JSON、全部
   `LubanCAD.SketchOutputRecord`、完整 `LubanCAD.OpLogEntry` 表、
   `db.txns.getCurrentTxnId()`、changeset id/index；另经 IPC 读取
   `hasPendingTxns`。失败前如存在未 push 的本地工作，先用真实 `pushChanges`
   结算，使 “no pending txn” 成为真实断言（沿用 D-07 隔离栈语义）。
6. Undo/redo：IPC `reverseTxns(1)` / `reinstateTxn`（与 W-03/C13 同一通道）。
   为让一次 apply 批次成为一个 undo 组，仅在隔离栈开启 test-only
   `SKETCH_V2_OUTPUT_UNDO_GROUP=on`。
7. Cold reopen：保存 + `pushChanges` 后关闭并重新打开同一 per-session
   briefcase，比较 design/output 响应逐字节一致。
8. 每个 run 前重新 seed 全新合成 iModel；两次 run 只比较稳定码/数量/面积/
   解析位置，不跨 run 比较 StableId。

### 解析 oracle

- 面积：每个圆 Region 精确 `π·r² = π·1² = 3.141592653589793`。
- 线性：direction angle 0，distance d，index i 的圆心解析为 `(i·d, 0)`；
  seed 圆心 `(0,0)`（S1）或 `(10,0)`（S3）。
- 圆周（center `(0,0)`，半径 10，angle θ，count n）：
  - `equalSpacing:true`：step = θ/n；
  - `equalSpacing:false`：step = θ/(n-1)；
  - `reverse:true`：step 取负；
  - full turn count 3：index 1/2 圆心
    `(-5, ±8.660254037844386/7)`；90° partial count 3：
    index 1 `(7.0710678118654755, 7.0710678118654755)`，index 2 `(0,10)`。

---

## 3. 场景矩阵与实测结果（run-1 / run-2）

两次 run 均 `106/106` checks 通过、`failures: []`。下表 “一致” 表示两次 run
的稳定码/数量/面积/解析位置一致（StableId 按独立 seed 不同）。

### 3.1 S1 线性 pattern（完全约束 circle seed r=1 at (0,0)）

| 场景 | 操作 | 解析 oracle / 断言 | 实测（run-1 / run-2） | 一致 |
|---|---|---|---|---|
| seed | circle + Fix(center) + radius dim | 1 Region，面积 π，solved/eligible | rev 2，outputRev 2，1 Region π，`solved`+`outputEligible:true` | 是 |
| 创建 | `createRelation` linearPattern `{direction:{kind:"angle",angleRad:0},distance:10,count:3}` | idMap `kind:"relation"`、canonical lbid；账本 1..2 active；生成实体 `origin:"relation"`；3 Region π | rev 3；idMap `[{draftKey:"linearA",stableId:"lbid_f4ee…",kind:"relation"}]`（run-1）/ `lbid_e96d…`（run-2）；账本 `index 1..2`、`instanceKey=<relationId>:<index>`、每实例 1 entity + 1 vertex + 2 constraints；生成圆心 (10,0)/(20,0)；3 Region π；solved/eligible | 是（除 ID） |
| update distance | distance 10→20，count 3 | 全部生成 entity/vertex/constraint ID 不变；3 Region π，圆心 (0,0)/(20,0)/(40,0) | rev 4；ID 数组逐项相等（2 entity / 2 vertex / 4 constraint）；3 Region π；圆心解析一致 | 是 |
| count 3→2 | 同 relation count=2 | 2 Region π；index-2 记录保持 active（越界），其生成物被 output 排除 | rev 5；`instance[2].state:"active"` 且 entity/vertex/constraint ID 与 shrink 前相同；2 Region π；ghost entity 不在 output entityIds 中 | 是 |
| count 2→3 | count=3 | 3 Region π；index-2 同一 ID 恢复 | rev 6；designHash 与 rev 4 完全相等；3 Region π；ghost entity 回到 output | 是 |
| skip index 1 | `skipRelationInstance` 1 | seed + 兄弟实例 = 2 Region π；index-1 生成物排除 | rev 7；`instance[1].state:"skipped"`、`instance[2]` active 且 ID 不变；2 Region π，圆心 (0,0)/(40,0)；index-1 entity 不在 output | 是 |
| repeat skip 1 | 再次 skip 同一 index | 设计事实幂等 | rev 8；designHash 与 rev 7 完全相同；账本/Region 事实不变；revision/outputRevision 前进（见 §8） | 是 |
| skip index 0 | `skipRelationInstance` 0 | 稳定失败、零写 | `sketch/invalid-request`（`rpc-v2/invalid-sketch-edit-op: instanceIndex must be an integer in 1..999 (index 0 is the seed slot)`） | 是 |
| skip index 99 | 不存在的 instance | 稳定失败、零写 | `sketch/relation-invalid`（`relation … has no instance at index 99`） | 是 |
| delete seed | relation 存在时 `deleteEntity` seed circle | `sketch/entity-in-use`、零写 | `sketch/entity-in-use`（`entity … is a seed or axis of a sketch relation; delete the relation first`） | 是 |
| delete relation | `deleteRelation` | 生成物全部删除；seed Region 保留；1 Region π | rev 9；`editRelations` 空、生成 entity/vertex/constraint 全部消失；seed 保留；1 Region π；designHash 回到 seed rev 2 的 hash | 是 |
| re-create | 新 draftKey `linearB` | 新 canonical relation id（≠ 旧 id）；3 Region π | rev 10；新 id `lbid_fbdb…`（run-1）/ `lbid_a490…`（run-2）≠ 旧 id；2 实例 active；3 Region π | 是（除 ID） |
| undo 1 | `reverseTxns(1)` | 整批撤销：relation 消失、seed Region 只剩 1 | status `0`；design 与 delete 后逐字节一致（rev 9，seed hash） | 是 |
| redo 1 | `reinstateTxn` | 整批重做：relation + 同一生成 ID + 3 Region 恢复 | status `0`；design 与 re-create 后逐字节一致（rev 10）；2 entity / 2 vertex / 4 constraint ID 完全相同；3 Region π | 是 |
| cold reopen | close/reopen same briefcase | design/output 逐字节一致；账本/ID/3 Region 保持 | rev 10、相同 designHash、相同 outputRevision 10；design/output 响应 `stable()` 相等；账本/ID/3 Region π 保持不变 | 是 |

### 3.2 S2 参考几何保护（line direction + entity center）

- seed：circle r=1 at (5,5)（Fix center + radius）+ 一条独立 direction line +
  一个独立 center point（该 sketch 因额外未约束实体为 under-constrained；
  本场景只验证引用守卫，不宣称 output/Region）。
- `linearPattern` 使用 `direction:{kind:"line",entityId:<dirLine>}`；另一条
  `circularPattern` 使用 `center:{kind:"entity",entityId:<centerPoint>}`。
- relation 存在时删除 direction line / center point：均稳定
  `sketch/entity-in-use`、零写（`zeroWrite:true`，`hasPendingTxns` 前后
  false）。
- 一次 batch 删除两条 relation 成功；之后再删除 direction line / center point
  成功，两个实体从设计中移除，circle seed 保留。
- 两次 run 结果一致（错误码、零写、删除顺序语义）。

### 3.3 S3 圆周 pattern（seed circle r=1 at (10,0)，center nominal (0,0)）

| 场景 | 参数 | 解析 oracle | 实测（两次 run 一致） |
|---|---|---|---|
| full turn | angle 2π，count 3，`equalSpacing:true` | 3 Region π；圆心 (10,0)、(-5,+8.660254037844387)、(-5,-8.660254037844386) | rev 3，outputRev 3；solved/eligible；3 Region π；圆心解析一致（输出 entity 顺序不保证） |
| reverse | `reverse:true` | ID 不变；index-1/index-2 位置互换（(-5,-8.660254…)/(-5,+8.660254…)） | 全部生成 ID 与 full-turn 相同；index-1 entity 圆心为反向解析值（1e-9）；3 Region π |
| partial | angle π/2，count 3，`equalSpacing:false`，reverse false | step=45°；index 1 `(7.0710678118654755,7.0710678118654755)`、index 2 `(0,10)`；3 Region π | rev 5；全部生成 ID 不变（与 full-turn 相同 2 entity / 2 vertex / 4 constraint）；3 Region π；圆心解析一致 |

### 3.4 S4 / gate-off 负向（零写）

| 场景 | 操作 | 期望 | 实测（两次 run 一致） |
|---|---|---|---|
| 中心重合 | seed circle r=1 at (0,0)（Fix+radius）；`circularPattern` center nominal (0,0)、2π、count 3、equalSpacing true | 稳定 shared 错误、零写 | `sketch/relation-invalid`：`pattern-generated geometry exactly overlaps a seed or another generated entity`；零写；设计仍为 1 个 seed 实体、无 `editRelations` |
| gate off | 隔离 MS 重启 `SKETCH_V2_RELATIONS=off`；新 briefcase 读已有 relation design 后提交含 `createRelation` 的批次 | 稳定 `sketch/relation-disabled`、零写 | 读取面仍可读已有 relation；提交返回 `sketch/relation-disabled`（`SKETCH_V2_RELATIONS=off: sketch relations are disabled (default-off); the batch was rejected with zero write`）；零写；`hasPendingTxns` 前后 false |

---

## 4. 稳定失败码（两 run 完全一致）

| 场景 | code | error（定位信息） |
|---|---|---|
| skip index 0 | `sketch/invalid-request` | `rpc-v2/invalid-sketch-edit-op: instanceIndex must be an integer in 1..999 (index 0 is the seed slot)` |
| skip 不存在 index | `sketch/relation-invalid` | `sketch/relation-invalid: relation <lbid> has no instance at index 99` |
| 删除 seed / direction / center | `sketch/entity-in-use` | `sketch/entity-in-use: entity <lbid> is a seed or axis of a sketch relation; delete the relation first` |
| 圆周中心重合 | `sketch/relation-invalid` | `sketch/relation-invalid: pattern-generated geometry exactly overlaps a seed or another generated entity` |
| gate off | `sketch/relation-disabled` | `SKETCH_V2_RELATIONS=off: sketch relations are disabled (default-off); the batch was rejected with zero write` |

shared 请求层规则（index 0 = seed 槽）在 public DTO 上表现为
`sketch/invalid-request` + 内层 `rpc-v2/invalid-sketch-edit-op`；其余为
`SketchEditErrorCode` 既有稳定码，未新增码。

---

## 5. 零写事实（每次预期失败）

对 7 个预期失败/拒绝场景（S1 skip 0、S1 skip 99、S1 delete seed、
S2 delete direction、S2 delete center、S4 overlap、gate-off），每次均：

- 失败前用真实 `pushChanges` 结算未推送本地工作，`hasPendingTxns=false`；
- 失败后 `hasPendingTxns` 仍为 `false`；
- 文档指纹（全部 sketch 行 raw `Params` + `JsonProperties`、全部
  SketchDesign aspect JSON、全部 SketchOutputRecord、完整 OpLogEntry 表、
  `txnId`、changeset id/index）**逐字节相等**；
- 响应为 `ok:false` 且 code 命中期望稳定码；无部分设计、无半写、无 output
  更新。

示例（skip index 0，run-1；run-2 同形）：

| 字段 | before | after |
|---|---|---|
| sketch 行数 | 2 | 2 |
| SketchDesign aspect 数 | 2 | 2 |
| SketchOutputRecord 数 | 1 | 1 |
| OpLogEntry 行数 | 18 | 18 |
| `txnId` | `0x100000000` | `0x100000000` |
| changeset id / index | `c3a608c3eebf…` / `1` | `c3a608c3eebf…` / `1` |
| `hasPendingTxns` | `false` | `false` |

run-2 的 changeset id 为 `8ba2985bc377…`（独立 iModel），其余计数/`txnId`/
index 相同；两次 run 的 `zeroWrite` 均为 `true`。

---

## 6. Cold reopen / undo / redo 细节

- **undo/redo**：`reverseTxns(1)` 返回 IModelStatus `0`，`reinstateTxn` 返回
  `0`；undo 后 design 与 delete 后状态逐字节一致（rev 9，
  designHash 等于 seed rev 2 的 hash），redo 后与 re-create 后逐字节一致
  （rev 10），生成 entity/vertex/constraint ID 与 redo 前完全相同。
- **cold reopen**：保存 + `pushChanges`（无 pending）后关闭/重开同一
  per-session briefcase；S1 的 `getSketchDesign` 响应与 `getSketchV2Output`
  响应均与 reopen 前 `stable()` 相等（rev 10、designHash、outputRevision 10、
  账本、生成 ID、3 Region π 全部保持）。S3 的最终 design/output 也记录在
  证据 JSON 中。
- gate off 阶段使用**重新下载的 briefcase**（基于已 push 的最新 changeset），
  用于证明 “已有 relation 设计可读、写面拒绝”；它不是原 session 文件的
  字节级重开。

---

## 7. 两次独立运行的独立性

- 每个 run 前重新 seed 全新合成 iModel（run-1/run-2 iModel 不同；同一命名
  项目/scope）。
- relation id、seed/generated StableId、designHash 均随 seed 不同；两次 run
  **不跨 run 比较 ID**。
- 两次 run 的稳定失败码集合、Region 数量、面积、解析圆心、revision 序号
  （seed rev 2、create rev 3、update rev 4、shrink rev 5、restore rev 6、
  skip rev 7、repeat-skip rev 8、delete rev 9、re-create rev 10）完全一致；
  检查数均为 106。

每次 run 的关键身份/版本（实测；仅用于证明 per-run 事实与独立性）：

| 事实 | run-1 | run-2 |
|---|---|---|
| S1 seed designHash（rev 2） | `sha256:fbda7fe047355b1ffca7836db881be179ac3317fdea72b93ad814cebc28d33ce` | `sha256:705937a753d6c3158346f081521e1a246046cbfda1ac1eabe0e5816607eebf03` |
| `createRelation linearA` id | `lbid_f4eee7f7be9ec878f41f848718adecfa` | `lbid_e96dac56222dbc8d82572bb674f685a2` |
| 生成实体 id（index 1 / index 2） | `lbid_933a37f0be02c30e2c00fa579c826b48` / `lbid_1a4028ad2ffe91e1a01f22199b7ac4c0` | `lbid_483d1a09a87174a7d9905ca3aaff4a58` / `lbid_ec24326b28e935f8374d9add3a100509` |
| create rev 3 designHash | `sha256:402500484a0da1ea4ab5afc6657906264ba4d95712ac86b7adfcd759dbb0e9d1` | `sha256:168c4b031bd63d79a539c157bb4d6ff1ffa805382327e637baad7ff75805a0c4` |
| update rev 4 / shrink rev 5 / restore rev 6 | rev 4 `sha256:8888bc8f…`；rev 5 `sha256:15c6530e…`；rev 6 == rev 4 | rev 4 `sha256:88ceb1d8…`；rev 5 `sha256:11bcecc9…`；rev 6 == rev 4 |
| skip rev 7 / repeat-skip rev 8 | rev 7 == rev 8 `sha256:25ed0b72…`（revision 前进） | rev 7 == rev 8 `sha256:442b65f4…`（revision 前进） |
| delete rev 9 designHash | == seed rev 2 hash | == seed rev 2 hash |
| `re-create linearB` id / rev 10 designHash | `lbid_fbdb0531e6d1950ba8995bd2a13d7fb4` / `sha256:de267bc8…` | `lbid_a4907977fb005996ababc0ec24b8e177` / `sha256:bf0d8b20…` |
| undo / redo status | `0` / `0` | `0` / `0` |
| cold reopen rev / outputRevision | 10 / 10 | 10 / 10 |
| 最终失败码序列 | 见 §4（7 项） | 与 run-1 完全相同 |

---

## 8. 诚实观察（非失败、但需登记）

1. **重复 skip 的 revision churn**：对已 `skipped` 的实例再次
   `skipRelationInstance`，账本/生成 ID/designHash/Region 事实不变（设计
   幂等），但 RPC 仍提交一个新 revision/journal 事件
   （rev 7→8、outputRevision 7→8）。未发现状态突变；是否应在产品面短路为
   no-op 属后续决定，本文件不宣称优化。
2. **Region identity**：update 场景只断言 Region 数量/面积/解析圆心与生成
   StableId，不断言 RegionId/signature 在距离变化后保持不变（RegionId 由既有
   output producer 从几何/实体派生）。count shrink→restore 的同一
   index-2 生成实体 ID 恢复已断言。
3. **求解器级排除**：越界 ghost / skipped 实例被排除出 output 已直接观测；
   solver-neutral IR 使用同一 active-set 过滤（私有单元证据），本 bare-RPC
   面没有直接读取 solver IR 的 RPC，故本文件只宣称 “output/Region 排除 +
   同一过滤函数用于 solver”，不额外宣称独立求解器级观测。
4. **S2 为 under-constrained**：额外 direction line/center point 未约束，
   该 sketch 的 output 不 eligible；S2 只验证引用保护，不声明 output/Region。
5. **输出顺序**：`SketchOutput.entities`/`regions` 的数组顺序不保证稳定；
   oracle 以集合/解析坐标匹配，不依赖顺序。

---

## 9. 已知缺口 / 非本切片

1. **无 Web/UI e2e**：没有 pattern 工具、gizmo、对话框、预览/编辑 UI、浏览器
   截图或交互证据；本文件只覆盖 bare-RPC。
2. **SK-E08 live 语义未裁决**：`equalSpacing`（angle/count vs
   angle/(count-1)）、`centered`、2D count 重排、`reverse` 的 Onshape 1:1
   对应关系仍以 shared 当前契约为准，未做 live 对齐。
3. **无 solver-level relation**：求解器只看到普通实体/约束；生成约束是几何
   副本，非关系语义；旋转/镜像后方向敏感约束的求解语义仍开放。
4. **输出/Region 仅经既有 producer**：`getSketchV2Output` 读取既有
   `SketchOutputRecord`；本切片不新增 RegionRef 消费者、不做 feature 下游
   consume、不做 pin 失效/重解析。
5. **仅 circle seed**：为避免旋转实例上的方向敏感约束，本轮未使用矩形/
   horizontal/vertical seed；pattern 对 line/arc 的旋转语义未在本文件覆盖。
6. **无 C0/CCB**：RPC scope、错误码、账本不变量、flag 名/默认值、
   shared→backend→web 同批发布均未签字；`interfaceVersion` 保持 1.90.0
   未变；无 release。
7. **无 tombstone receipt**：deleteRelation 为硬删除，ID 永不复用由
   NamingService 随机分配保证；不写逐 ID tombstone 证据。
8. **单机、单 solver、单 tenant**：未覆盖多租户/worker 池/性能/并发；
   `SKETCH_V2_OUTPUT_UNDO_GROUP=on` 是 test-only 分组开关，产品默认仍 off。

---

## 10. 清理验证

- 运行结束后执行私有 canary harness `cleanup`（stop + `docker compose down -v`
  + 删除 env/state/logs/fixtures/ms-cache，保留 evidence）。
- 验证：隔离端口 `29100/29101/29102/29110/29111/29112/29125/29132/
  29179/29180` 全部 closed；`c13-conic-canary` 容器与卷列表为空；
  `state/`、`env/` 已删除。
- Live 栈验证：nginx 5301、Hub 5400、WA 5402、10500-10502 仍 open；
  **live MS 5401 仍 closed**；`tiangong-kaiwu-release-*` 8 个容器均
  Up/healthy（运行前后一致）。
- 未触碰 live 数据/端口；未启动 live MS。

---

## 11. 明确非声明（Non-claims）

- 不是 C0；不是 CCB 签字；不是 release；不是 Gate/Stage 变化；不更新能力
  账本或功能状态。
- 不宣称 Web/UI、预览、交互、Onshape 1:1、求解器关系传播、RegionRef 下游
  消费、持久化以外的新契约。
- 不宣称产品启用；`SKETCH_V2_RELATIONS` 产品默认仍为 **off**；
  `SKETCH_V2_CREATE`/`SKETCH_V2_OUTPUT_MODE` 等隔离栈 flags 不是产品默认值。
- 不宣称真实用户文档/生产数据被使用；fixture 为合成数据。
- 不复制私有源码；私有实现只按文件/类别引用。

---

## 12. 复现（类别级）

- 私有仓 `modeling-server` 下新增**test-only** runner
  `scripts/run-r-sketch-relations-pattern-real-stack.mts`（未 commit，未
  track；不修改既有 D-07/其它脚本）；证据 JSON 写入隔离 canary 的私有
  evidence 根（run-1.json / run-2.json），不进入公开仓。
- 前置：启动私有 C13 conic 独立 canary 栈 → 用既有 1.0.5 fixture 生成脚本
  构建合成 BIM → 经既有 seed-fixtures 注入隔离 Hub（每个 run 前重新 seed）。
- 运行：`RS_RUN=run-1` / `RS_RUN=run-2` 执行 runner；runner 只改隔离
  `ms.env` 并调用 harness `restart-ms`，不修改 harness 文件。
- 结束：私有 harness `cleanup`；按 §10 复核端口/容器/卷与 live 栈。
