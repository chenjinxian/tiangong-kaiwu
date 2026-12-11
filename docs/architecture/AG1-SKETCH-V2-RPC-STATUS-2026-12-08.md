# AG1 Sketch v2 RPC/Web 状态（2026-12-08）

> **2026-12-09 更新（工作树；CCB 未签字/未发布）**：`LubanFeatureRpcInterface
> .interfaceVersion` **1.90.0**（未发布列车扩大 scope）：SK-C13 additive
> `createEntity.vertexAttachments`/`mergeVertices`/`transferVertexLineage` + v2
> `conic` 可写白名单 + `conicRho` dimensionless ratio 尺寸；C4 批追加
> `getSketchV2MigrationReport`/`applySketchV2Migration`/`verifySketchV2Migration`
> 三个 default-off additive 方法；C3 批追加只读 `getSketchV2Output`
> （default-off `SKETCH_V2_OUTPUT_RPC`，真栈 277/277 on + 252/252 off）；
> W-03 追加 `createSketchV2`（default-off `SKETCH_V2_CREATE`，真栈 50/50；
> 原子元素+空 design；output enforce 下 undo 2 步）；K10 fitSpline A1/A2 为
> 包根导出。`Sketch.Conic`
> 已 build-time 受门控注册（`VITE_SKETCH_V2_EDITOR=enforce` + v2 mode≠off；
> capability 仍 gated）；C13 Region true-stack **240/240**、C4 migration RPC
> true-stack **75/75**；freeze/bundle `--mode ci` **PASS**，`--mode release` 仍
> FAIL（dirty）。shared full PASS（见最新证据文档）。下文 §1 的 1.89.0 数值为
> 2026-12-08 历史状态；产品仍默认 off、未发布。

状态：**Shared 1.89.0 契约 + 私有 backend handler + Web 只读消费已实现，全部默认 off；
隔离真栈 e2e（v2 read + enforce create/update/delete + 零写负例 + push/reopen）
**PASS**；1.0.5 output/Region 已接入 `applySketchEdit` 的提交后第二内部事务并在同一
隔离真栈 **PASS**；drag/产品启用未做；未配对发布；不勾 Gate/Stage。**

## 1. Shared 契约（1.89.0）

- `LubanFeatureRpcInterface.interfaceVersion = 1.89.0`；新增
  `getSketchDesign(iModelKey, sketchId, partStudioId?)` 与
  `applySketchEdit(iModelKey, request, sessionId, partStudioId?)`；
  `FeatureOpResult.ok` 增加 optional `sketch`（revision/designHash/idMap）。
- Read：`kind:"v2"`（pins + `SketchDefinitionV2`）或 `kind:"unavailable"` 稳定码。
- Edit：三 base pins（revision/designHash/journalSeq）、有序 create/update/delete
  entity/constraint/dimension ops、唯一 `opId`、draftKey 引用、1000 ops/256 bindings/
  4096 fitSpline points/1000 diagnostics 上限、全有或全无结果。
- strict validators/unknown-key/accessor/symbol 拒绝；designHash 收紧为
  `sha256:<64hex>`；legacy `getSketch`/`updateSketch`/`insertSketch` 不变。
- Q-7 `resolveQuerySpec` 与 sketch 同属 1.89.0 版本列车（方法另行落地，不再 bump）。
- 证据：shared **49 files / 1703 tests**；freeze：RPC `bbdd9641…`、validator
  `f11adf21…`、modeling `9d0ed436…`；bundle `7a8fbbb6…`（dirty source，release 需
  clean 重建）。

## 2. 私有 backend handler（默认 off）

- `RPC_SKETCH_V2_MODE=off|shadow|enforce`（默认 off；非法值 fail-closed）。
  off 不解析/不读 DB；shadow 全流程校验+事务外 solver preview、零写；
  enforce 提交。
- `getSketchDesign`：format gate、canonical/element 解析、严格 `SketchDefinitionV2`
  parse、designHash 重算/比对、CommandJournal head journalSeq；只读零写。
- `applySketchEdit`：session/ACL/lease、S6 format gate、三 base pins 与 row+head 相等、
  有序批次、server Naming ID、事务外 solve/materialize、单 EditTxn 写 aspect/markers/
  journal/Naming、失败零写、idMap + `FeatureOpResult.sketch`。
- CommandJournal event 与 `sketchDesignEdit` projection 同 seq；X-34 high-water 前进；
  S-01 output gate 仍生效。
- **Output/Region 接线（默认 off）**：设计提交成功后，仅当
  `SKETCH_V2_OUTPUT_MODE=shadow|enforce` 时运行 producer（自身第二个内部 EditTxn）；
  输出失败/抛错不回滚设计、不改变 `SketchEditResultV2`、只写内部诊断；`off` 不调用；
  读路径永不生成；1.0.5 目标仍需 `SKETCH_OUTPUT_RECORD_V105_ENABLED`。
- 证据：`FeatureRpcImpl.sketchV2` **27/27**（含 8 个 output/flag 用例）；定向
  producer/schema/isolation 合并 **38/38**；全量 backend **4201 passed / 1 expected
  fail / 24 skipped**；tsc/eslint clean。
- 已知映射：shared 缺 disabled/shadow/not-found/ambiguous/solve 专用码时映射到
  `sketch/not-authorized`/`sketch/not-v2`/`sketch/internal`/`sketch/solver-unavailable`/
  `sketch/edit-batch-invalid`；vertex idMap draftKey 约定
  `${createDraftKey}:vertex:<roleJson>`；journal head 为文档级。
- 未做：`applyFeatureOps` 组结果填 sketch、`createSketchV2`、drag、输出生产者产品启用
  （代码接线已完成，默认 off）。

## 3. Web 只读消费（默认 off）

- `VITE_SKETCH_V2_MODE=off|shadow|enforce`（默认 off；非法值 fail-closed 并显示诊断）。
  off 零 `getSketchDesign` 调用，legacy 行为不变。
- shadow/enforce：经 `getSketchDesign` 严格解析 v2 设计，只读摘要面板
  （revision/designHash/journalSeq/实体/约束计数），无 solved 坐标/按钮/drag。
- v2 行的 legacy `applyUpdate`/`applyConstraintValue` fail-closed
  `web-sketch-v2/legacy-write-blocked` 且零写；v2 设计不可用/非法时清空 active sketch，
  不回退 legacy。
- Dockerfile ARG/ENV/LABEL + en/zh 文案。
- 证据：44 新测试；full web **208 files / 3496 passed**；tsc/build/lint/
  typecheck:e2e PASS。
- **Editor 路径（2026-12-08）**：`VITE_SKETCH_V2_EDITOR=off|shadow|enforce`（默认 off，
  与只读 flag 独立）；`SketchEditBatchBuilder` 从 live v2 design 固定三 base pins、
  生成唯一 opId/draftKey、支持六类 entity/constraint/dimension op、shared strict re-validate；
  shadow 只构建/校验零发送；enforce 发送一次 `applySketchEdit`、严格解析结果、合并 idMap
  （冲突 fail-closed）并推进 base pins。`useFeatureSystem.applySketchEdit` 复用同一
  readonly/write-lease/timeout 通道；v2 行绝不走 legacy updateSketch；无 drag/ID 合成。
  证据：新增 48 测试；定向 v2 83/83；full web 210 files / 3544 passed；tsc/build/lint/
  typecheck:e2e PASS。
- 未做：editor 工具与 viewport 的完整映射、drag/preview、`applySketchEdit` 产品启用。

## 4. 启用与剩余门

1. 产品启用：backend `RPC_SKETCH_V2_MODE`/web `VITE_SKETCH_V2_MODE` 默认 off；
   需 release owner/CCB 与真栈证据。
2. `createSketchV2`、drag/accept-as-driven/inference、applyFeatureOps sketch 结果。
3. output producer **产品启用**（`SKETCH_V2_OUTPUT_MODE` 默认 off；代码已接入
   `applySketchEdit` 提交后第二事务）与真实 solver worker 配额/运维门。
4. Q-7 `resolveQuerySpec` 方法/1.89.0 同批；公共 RPC 暴露/freeze/paired release。
5. 真栈 e2e（v2 read/edit、错误路径、冷开）、Linux/CI/release/legal。
6. G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；无 release。

## 5. 隔离真栈 e2e（2026-12-08）

状态：**PASS（read/edit/负例/reopen + 1.0.5 output/Region）/ UI 与冷开 MS 重启未覆盖**。
证据：read/edit 见 `AG1-SKETCH-V2-E2E-EVIDENCE-2026-12-08.md`；output/Region 见
`AG1-SKETCH-OUTPUT-E2E-EVIDENCE-2026-12-08.md`（2026-12-08 晚）。Output run 隔离项目
`tksk2out-20261208b`（Hub `15410`/MS `15411`/WA `15412`/Azurite `11510`/Vite `15313`），
live 栈未触碰。

- MS（两次 run 相同）：源码构建 + `RPC_SKETCH_V2_MODE=enforce`、
  `SKETCH_V2_SOLVER_MODE=worker`、`SKETCH_OUTPUT_RECORD_V105_ENABLED=true`
  （1.0.5 target）、`NAMING_V2_ENABLED=true`、`SKETCH_V2_OUTPUT_MODE=enforce`；
  真实 `SolverWorkerMain.js` 子进程已观察到（output run：PID 18568，父 MS 22668）。
- Web：`VITE_SKETCH_V2_MODE=enforce`、`VITE_SKETCH_V2_EDITOR=enforce`。read/edit run
  Playwright `2 passed / 0 skipped / 0 unexpected / 0 flaky`（18.4 s）；output run
  `2 passed / 0 skipped / 0 unexpected / 0 flaky`（56.6 s）。
- 文档：两次 run 均用真实 `LubanCAD 1.0.5` v2 草图，由私有产品代码
  `SketchDesignPersistence.createSketchDesign` + durable CommandJournal 生成（初始
  revision 1 / journalSeq 1），经隔离 Hub `fromBaseline` 上传；1.89 无
  `createSketchV2`，未合成设计/Region ID。read/edit run 的夹具使用真实 solver
  worker；output run 的空设计夹具使用确定性 empty-design solve double（无几何），
  其后的 MS 编辑/输出 re-solve 使用真实 worker。
- 证明（read/edit run）：`getSketchDesign` 严格 v2 读；web 客户端门 shadow/off 零发送、
  enforce 经页面真实 `/ipc` 传输创建 line+circle（idMap 5、服务端 `lbid_`）；随后
  update（rev 3）与 delete（rev 4）；每次写入恰一个 `SketchDesign` aspect + 行标记 +
  `commandJournal`/`sketchDesignEdit` **同 seq**（2/3/4），legacy `Sketch.params`
  逐字节不变；stale revision / wrong designHash / cross-scope 均稳定 fail-closed 且
  ECSql 零写；push changeset `928f3bf1…`（Hub index 1）后整开重读一致。
- 证明（output run）：同一流程在 `SKETCH_V2_OUTPUT_MODE=enforce` 下，每次设计提交后
  MS 自动写恰一条 1.0.5 `SketchOutputRecord`（outputRevision 1/2/3，对应 rev 2/3/4）：
  pin 列与 canonical `recordJson` 互相镜像；create/update 有 1 个 region
  `lbid_6387dd27…`（update 复用同一 RegionId）且 Naming `sketchRegion` 持久；
  delete 写零 region 记录；push+整开重读记录 aspect id/`recordJson`/`outputHash` 不变；
  负例（stale/hash/cross-scope/legacy-scope）零写且 output 行不变。
  `outputEligible=false`（无约束设计 under-constrained），未宣称 gate 放行。
- 未覆盖：React UI 点击路径、`createSketchV2`、drag/preview、MS 进程重启后的冷开、
  undo/redo、多用户、HTTP sketch 写、Linux/CI/release/legal；solved+eligible 下游消费
  未在真栈断言。
- 发现（未修复）：省略 `partStudioId` 的 legacy-scope 调用稳定 `sketch/internal`
  （零写）；删除实体后 Naming 记录仍 `active`（ID 不复用，审计状态未退役）；同一
  夹具重复上传时文件内嵌 documentId 共享 X-34 high-water，seq 会以
  `durable-high-water-gap` 续号（output run 已用干净 high-water 得到 2/3/4）；
  Hub fresh-DB bootstrap 仍按 2026-12-07 的 bench-init 绕行；output run 首次执行因
  runner 比较 Docker uptime 字符串产生 `docker-live-stack-unchanged=False` 元数据
  假象（e2e 本身 PASS），修正为 names/images 比较并重启 MS 后 clean rerun 记录
  `True`。
