# C13 Conic 顶点附着（用户路径）真栈 UI e2e 证据 — 2026-12-09

> 状态：**隔离真栈 UI e2e 证据（test-only）**；证明 enforce 构建下 `Sketch.Line` v2
> 写路径与 `Sketch.Conic` 端点附着（`createEntity.vertexAttachments`）的真实用户
> 路径，design 读面共享持久顶点、输出记录 closed Region、失败零写、一次 undo/redo
> 与冷重开一致。**不是 CCB/ADR 批准，不是产品启用，不是 capability 翻转，不是
> Region/共享顶点/C13 完成，不是 1:1，无 release。**
> Gate 不变：**G0 NO-GO、G1 formal 0/15、Stage1 未启动。**
> 实现语义见 `C13-CONIC-ATTACH-VERTEX-EVIDENCE-2026-12-09.md`；后端 attach/
> transfer/closed Region 的 RPC 真栈语义见
> `C13-REGION-COMPLETION-EVIDENCE-2026-12-09.md`（240/240）。本文只补 UI 用户路径。
> 未 commit / push / publish。

## 1. 范围

`Sketch.Conic` 在取 start/end/control 时若屏幕命中既有 v2 持久顶点，锚点吸附到该
顶点 design nominal，并在提交批次 `createEntity.vertexAttachments` 中携带精确
attachment target。本文验证 **line 两端点 → conic start/end 共享同一持久顶点** 的
完整用户路径，以及附着后的 closed Region、失败零写与 undo/redo/冷重开。

本文不改产品代码：conic/line 工具、shared/RPC/契约、capability/注册表均未改。

## 2. 环境与 flags

隔离栈（C13 canary harness，test-only；私有源码从当前工作树经 tsx 启动）：

| 项 | 值 |
|---|---|
| 端口 | Azurite 29100 / Hub 29110 / MS 29111 / WA 29112 / Postgres 29132 / Redis 29179 / Mail 29125 / mail UI 29180；web（Vite）15314 |
| fixture | 私有仓 1.0.5 greenfield v2-sketch `.bim`（一个 Part Studio、一个空 v2 草图，element `0x16`，sketchId `lbid_7c349c198b80312e00ba7fbe88cc5cd5`，rev 1，seq 1） |
| MS flags | `RPC_SKETCH_V2_MODE=enforce`、`RPC_V2_FIELDS_MODE=enforce`、`SKETCH_V2_SOLVER_MODE=worker`、`SKETCH_V2_OUTPUT_MODE=enforce`、`SKETCH_V2_SHARED_VERTEX_REGIONS=enforce`（test-only）、`SKETCH_V2_OUTPUT_UNDO_GROUP=on` / `off`（test-only）、`SKETCH_OUTPUT_RECORD_V105_ENABLED=true`、`NAMING_V2_ENABLED=true` |
| Vite build flags | `VITE_SKETCH_V2_MODE=enforce`、`VITE_SKETCH_V2_EDITOR=enforce`、`VITE_E2E_HOOKS=true` |
| 隔离说明 | 未触碰 live 5300/5301/5400/5401/5402/10500；运行期间 Docker 容器集合不变（13→13，含 live release 9 个 + bff）；跑完停止隔离栈并验证 29100/29110/29111/29112/29132/29179/29125/29180/15314 全部空闲 |
| 求解 | v2 走真实 solver worker（`SolverWorkerMain`）；隔离栈的 `LUBAN_SOLVER_MODE=in-process` 只是其 v1 运行时配置，不是生产姿态声明 |

运行入口：`scripts/e2e-sketch-v2-conic-tool.ps1`（独立 Vite :15314，绝不复用 live 栈）。
证据目录在仓外 `%TEMP%\c13-conic-20261209\evidence\`（JSON/log/screenshot，已脱敏；
不含 token/绝对私有路径）。

## 3. 测试改动（仅 e2e spec）

文件：`luban-cad/apps/web/e2e/sketch-v2-conic-tool.spec.ts`

- 新增第二个 test cell（既有 conic cell 保留且未放宽任何断言）。
- 传输捕获取证新增 additive 字段：从 `applySketchEdit` 帧派生的
  `vertexAttachments`（role/target kind/entityId/vertexId/targetRole），不保留原始
  body。
- 工具探针新增 additive 只读字段 `attachments`（读取活动工具的
  `_anchorAttachments`），用于在提交前证明点击命中的是既有持久顶点。
- `startTool`/`exitToolWithEscape` 泛化（toolId 参数化）；既有 conic 调用点行为不变。
- `SketchOutputRecord` 读取 helper：从产品自身 BIS 行解析 `RecordJson` 的
  `output.regions`（RegionId/signature/loops），以及 design head helper。

Runner/config 未改：新 cell 复用既有 `SKETCH_V2_CONIC_UNDO=on|baseline` 开关；
baseline（flag-off 两步 undo）支持保持不变。Runner 的 stack-state 交叉检查继续
保证 undo 模式与隔离 MS flag 一致。

## 4. 实际结果

两轮均在一个安静窗口内运行（见 §6 run integrity）。

| 轮次 | MS `SKETCH_V2_OUTPUT_UNDO_GROUP` | 结果 | 用时 |
|---|---|---|---|
| undo-on | `on`（+ `SKETCH_V2_SHARED_VERTEX_REGIONS=enforce`） | **3 expected / 0 unexpected / 0 flaky**（setup + 2 cells） | 131.7s（旧 conic cell 58.7s；attach cell 41.6s） |
| baseline | `off`（+ `SKETCH_V2_SHARED_VERTEX_REGIONS=enforce`） | **3 expected / 0 unexpected / 0 flaky**（setup + 2 cells） | 119.2s（旧 conic cell 61.9s；attach cell 44.8s） |

### 4.1 Line v2 写路径（C2-W04）

undo-on 轮实测：`Sketch.Line` 两次真实点击 → **一次 `applySketchEdit`**，一个
`createEntity` line op，无客户端 entity identity；服务端返回：

- line entity `lbid_56542b0de9e14d80335c23ae983eb2e0`
- start vertex `lbid_df7292fef89913bb05ab2867ecb4412f`
- end vertex `lbid_c5c4d192deddfafbe0b045bd46754710`
- design rev 2；输出记录 extractor `sketch-region-extractor-v3`，单个 open line
  **零 Region**（符合预期）。

### 4.2 Conic 端点附着（用户点击命中既有顶点）

conic 工具 start/end 点击 line 两端点（点击坐标取 line 顶点的 design nominal）。
提交前工具探针：

```json
[{"role":"start","targetKind":"vertex","entityId":"lbid_56542b0de9e14d80335c23ae983eb2e0",
  "vertexId":"lbid_df7292fef89913bb05ab2867ecb4412f","targetRole":"start"},
 {"role":"end","targetKind":"vertex","entityId":"lbid_56542b0de9e14d80335c23ae983eb2e0",
  "vertexId":"lbid_c5c4d192deddfafbe0b045bd46754710","targetRole":"end"}]
```

传输层同一事实：一个 `createEntity` conic op，`vertexAttachments` 恰为上述两项
（精确既有 entity/vertex ID 与 owner role；无客户端 ID）。conic entity
`lbid_70716f61571ec4b1b93707502208638b`，design rev 3。

### 4.3 Design 读面：共享顶点、无重复 ID

`getSketchDesign` 严格解析后：

- 2 个 entity（line + conic）；conic `vertexIds` 3 项，line `vertexIds` 2 项；两者
  交集恰为 line 两个端点（`lbid_df72…`、`lbid_c5c4…`）。
- vertex 行恰 **3 行且 ID 唯一**（两个共享端点 + conic control 顶点）。
- 两个共享顶点：lineage owner 仍是 line（`ownerEntityId=lbid_5654…`，role
  `start`/`end`），`sharedOwners` 恰 1 项，指向 conic 且 role 为 `start`/`end`；
  `sketchVertexRoleForEntity(vertex, conicId)` 解析一致。
- conic geometry `start`/`end` 与 line 端点 design nominal 数值一致（1e-9 容差）。

### 4.4 输出记录：closed Region（产品自身 BIS 读面）

通过页面打开的 briefcase ECSql 读取产品自身的 `LubanCAD.SketchOutputRecord`
（只读），`RecordJson.output.regions` 在 attach design head（rev 3）恰为 **1 个
closed Region**，extractor v3：

- `regionId = lbid_7123cf818f200f2af24e99b367e8e605`（canonical `lbid_`）
- `signature = sketch-region-signature-v1:{"holes":[],"outer":["lbid_b3555822b8679fd0e3586ec7d2cda4e8|-1","lbid_bcd0d94b1ddd00eb77c79d318519955d|1"]}`
- loops = 1；输出行 `sketchRevision`/`designHash` 与 attach design head 一致。

边界说明：公开 RPC 不暴露 output DTO；本 spec 用产品自己的 `SketchOutputRecord`
（BIS 持久行）读取 Region，而非新增/借用私有 RPC。后端 extractor/Region 语义的更
广覆盖仍由 `C13-REGION-COMPLETION-EVIDENCE-2026-12-09.md` 的私有 RPC 真栈
240/240 承担；本文不重复宣称其范围。

### 4.5 一次 undo / redo（undo-on，test-only grouped）

`SKETCH_V2_OUTPUT_UNDO_GROUP=on` 下，提交后立即（autosave push 边界前）：

- 一次标准 Undo → design 回到 **post-line** head（rev 2，1 个 entity，line 保留；
  2 个 vertex rows），`SketchOutputRecord` 与 post-line 快照逐字段一致（无 Region）；
  `Sketch`/`SketchDesign` 行同步回退；零 `applySketchEdit`/其它写 RPC。
- 一次标准 Redo → design 回到 attach head（rev 3，2 个 entity，designHash 一致）；
  输出记录与 attach 快照逐字段一致，RegionId/signature 相同；零写 RPC。

baseline（flag off）轮中该 grouped cell 按设计 **NOT RUN**，旧 conic cell 的
两步 undo/redo baseline（undo：先 output 后 design；redo：先 design 后 output）通过。

### 4.6 负例：同顶点双附着零写

再次启动 conic，start 与 end 都点击同一 line 端点（探针证明两个 anchor 的
attachment `vertexId` 相同），control 点空白处，第三次点击进入确认阶段，Enter：

- 本地稳定失败 `web-sketch-conic/duplicate-vertex-attachment`，通知文案含
  “同一草图顶点”；
- 工具保持存活并回到 drawing（anchors 0）；
- 零 `applySketchEdit`、零其它写 RPC；`Sketch`/`SketchDesign`/journal/Naming/
  `SketchOutputRecord` 全部不变；design revision/hash 不变。

### 4.7 冷重开（full navigation / new per-session briefcase）

负例后执行完整导航重开同一文档（helper 先 flush 未推送变更）：

- design `definition` 深度相等，`sketchRevision`/`designHash`/`journalSeq` 一致；
- `Sketch` 行、`SketchDesign` aspect、`SketchOutputRecord` 逐字段一致（含同一
  closed Region 的 `regionId`/`signature`）；display 显示 2 curves / 3 vertices。
- undo-on 轮重开 hash `sha256:59e720d569a8be7ff5b9448019c3adf86b4a5cddf0a40f72696aba6f56d73990`；
  baseline 轮重开 hash `sha256:6f31e3ba6c9c8358fc2c84655dbd3af7eb1632d438040f1300c31a66125b2fae`
  （两轮为不同 fixture 副本/ID，故 hash 不同）。

## 5. 覆盖与未覆盖

覆盖（真浏览器 + 真 Vite + 真隔离 Hub/MS/WA + 真 1.0.5 fixture）：

- `Sketch.Line` v2 单次 createEntity 写路径与两个持久端点；
- `Sketch.Conic` 点击命中既有 v2 顶点 → 精确 `vertexAttachments`（start/end 共享
  同一持久顶点）、design 读面 3 行唯一顶点、conic 与 line 端点 nominal 一致；
- closed Region 输出（extractor v3，1 Region、canonical RegionId/signature）；
- grouped one-undo/redo（undo-on 轮）与 flag-off 两步 baseline（旧 cell）；
- 同顶点双附着本地稳定失败零写；
- 冷重开 design/output 字节与身份一致。

未覆盖 / 边界：

- **Region 输出**只在隔离 test-only `SKETCH_V2_SHARED_VERTEX_REGIONS=enforce` 下
  出现；产品默认仍 fail-closed。**Grouped undo** 只在 test-only
  `SKETCH_V2_OUTPUT_UNDO_GROUP=on` 下验证；产品默认 off。
- 未验证 co-owner（conic）作为交互 attach target、UI 拖动/移动共享顶点、v1 通用
  1.0 mm 自动焊接推断的 v2 对齐、非 line 的 conic 附着、其它草图工具、off-mode
  回归、line 单独 undo、多 conic 连续附着。
- 未触碰真实用户数据；使用隔离栈内的新项目/fixture 副本。
- 无 capability 翻转、无产品注册/ribbon 变更、无 CCB/ADR 签字、无 release；
  `sketchConic` capability 仍 `gated`。
- 不宣称 C13/Region/共享顶点完成或 1:1；Gate 不变（G0 NO-GO、G1 formal 0/15、
  Stage1 未启动）。

## 6. Run integrity（诚实记录）

首轮 undo-on 尝试（同一 spec）两个 cell 均失败，原因不是产品行为：运行期间另一个
并行工作流在 `16:18:35` 重建了 `luban-cad/packages/shared/dist`（120 个 dist 文件
同一秒写入），Vite dev HMR 触发整页 reload；旧 cell 的 conic 工具在 rho 输入前被
reload 清掉（探针 `rhoText=null`），新 cell 的动态 import 在 HMR 后拿到新的
`useSketchSystem` 模块实例（与页面单例分裂，`getSketchSystem()` 不可见）。该轮
未采纳任何计数，也未放宽任何产品断言。并行构建停止后（`16:18:36` 后无
`src`/`dist` 变化）在安静窗口重跑，得到 §4 的两轮全绿结果。失败轮证据仍保留在
仓外 `%TEMP%\c13-conic-20261209\evidence\ui-conic-attach-undo-on-2\`（脱敏日志），
供复核。

## 7. 文件

- `luban-cad/apps/web/e2e/sketch-v2-conic-tool.spec.ts`（新 cell + additive 探针/
  捕获取证；既有断言不变）
- 本文

未改：conic/line 工具产品逻辑、shared/RPC/契约、capability/注册表、runner、
`docs/README.md`、V2 计划、后端/私有仓产品代码。
