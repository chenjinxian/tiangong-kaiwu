# C13 v2 草图 one-undo 事务分组证据（2026-12-09）

> 状态：**Evidence record（私有 modeling-server 实现；默认 off）；不是能力 full、
> 不是 CCB 批准、不是产品启用、不是 Gate/Stage/release 证据。**
> 依据：`PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md` §8.4 阻塞 1、
> `V2-ONLY-EXECUTION-PLAN-2026-12-08.md` V2-B03/C05、Owner
> D-2026-12-08-03（design-first/output-second）。
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 accepted=0。**

---

## 1. 问题

Owner D-2026-12-08-03 保留“设计先提交，输出在第二个内部事务生成”的两段式。
未分组时，一次标准 `BriefcaseTxns` undo 只撤 output，设计需要第二次 undo；
C13 真栈 e2e 曾把该行为记录为阻塞 1。

## 2. 实现

- 新 flag **`SKETCH_V2_OUTPUT_UNDO_GROUP`**：
  - 只接受 `off`/`on`；缺省/空白 = **off**；非法值在构造时 **fail-closed**
    （`RangeError`），不静默降级或启用。
  - 仅当 flag `on` **且** `SKETCH_V2_OUTPUT_MODE=enforce` 时生效；shadow/off
    不产生第二个写事务，保持历史路径。
- 私有 modeling-server 的薄事务分组 helper 在 `beginMultiTxnOperation()` /
  `endMultiTxnOperation()` 中包裹**已存在**的 design commit + output 调用；
  使用 try/finally，只有本 helper 成功 begin 的组才会 end，并校验 depth 恢复，
  不关闭调用方的外层组。
- 接入两处编排：
  1. 私有 `SketchDesignWithOutputService`（create/edit）；
  2. 生产 RPC `applySketchEdit` 的 design + post-commit output 路径。
- **未改变**：design-first/output-second 顺序；设计失败零写；output 失败仍诚实
  返回 design committed/output unavailable；RPC/输出 schema；native/worker 协议；
  v1 路径。
- flag **默认 off**：产品行为不变；是否默认启用需 CCB/Owner 决定。

## 3. 测试

### 3.1 单元/集成（StandaloneDb）

- 目标 3 个文件：**79/79 PASS**。
- 覆盖：flag 解析/fail-closed/enforce-only；flag off 零 begin/end 且保留两事务；
  flag on 一次 undo 撤 design+output、一次 redo 恢复两者；设计失败零写且 depth
  不泄漏；output 失败仍一次 undo 撤 design；嵌套调用保留外层组；多次编辑逐一
  one-undo。
- 私有 modeling-server 全量回归（两次）：4246 passed / 0 failed tests / 1 expected
  fail / 29 skipped；**350 test files passed，1 file 未执行**（`X1EdeBrepSpike` 启动
  时因默认 iModel 配置被并行的隔离真栈占用报 `Db is busy`，非草图代码失败）。
  另有已知 ACIS 时间戳 flake：`N9SaveGuard` 单跑 14/14 PASS。**不宣称全量全绿。**
- `tsc --noEmit` 与变更文件 ESLint：PASS。

### 3.2 隔离真栈

隔离 Hub/MS/Azurite/WA；MS 从源码重启；未触碰 live 栈。C13 真实 RPC：

| 运行 | 结果 | undo 观察 |
|---|---|---|
| `SKETCH_V2_OUTPUT_UNDO_GROUP=on` | **195 checks PASS，failures=[]** | `undoCount=1`；`undoPossibleAfter1=false`；revision 恢复 10 |
| flag off baseline | **194 checks PASS，failures=[]** | `undoCount=2`；`undoPossibleAfter1=true`；revision 恢复 10 |

原始 JSON 证据只保存在临时目录（脱敏），公共仓不落私有路径/日志/截图。

### 3.3 UI 真栈 one-undo（2026-12-09，W1 工具）

隔离栈 MS 以 `SKETCH_V2_OUTPUT_UNDO_GROUP=on` + output enforce 运行；C13-W1
`Sketch.Conic` 经 test-only 注册创建一条 conic 后，在 20s autosave
`pushChanges` 边界前执行标准 Ctrl+Z：

- **一次 undo**：design revision 2→1、entities 1→0、designHash 回到 fixture
  基线、`SketchOutputRecord` ECSql rows 回到 pre-commit 快照、display curve
  count 0；`undoPossible=false, redoPossible=true`。
- **一次 redo**：revision 1→2、1 条 conic、output rows 回到 post-commit 快照、
  display curve count 1。
- undo/redo 零 `applySketchEdit`/其他设计写 RPC。
- Playwright：**2 passed / 0 failed / 0 skipped**（`unexpected=0`）。
- flag-off 默认行为：UI **两步 undo baseline PASS**：undo1 只撤 output（design
  rev 2/1 conic 保留），undo2 撤 design（rev 1/0）；redo1 恢复 design、redo2
  恢复 output；共 2 undo + 2 redo，零设计写 RPC。flag-off/on 的
  StandaloneDb/RPC 基线见 §3.1/§3.2。
- 若 undo 发生在 autosave push 之后，native undo 栈已被持久化边界清空，必须
  重新打开 briefcase。
- 产品默认仍 **off**；测试使用隔离 flag，不改变默认值。

## 4. 边界

- **默认 off**；C13 仍未注册/未产品启用；`sketchConic` 仍 `gated`。
- one-undo 只解决 undo 分组，不解决：C13-W1 注册/真栈 UI、W1 写目标 pin/v2 右键
  退出、rho 后置编辑语义（V2-C06）、闭环 conic Region、K10。
- 不宣称 C13 完成、UI 完成、1:1、full、Gate/Stage/release。
- 任何启用/默认值变更/配对发布须 CCB/Owner 签字。

## 5. 结论

在私有实现与隔离真栈范围内，`SKETCH_V2_OUTPUT_UNDO_GROUP=on` 已证明一次 undo
同时撤销 design+output、一次 redo 同时恢复（StandaloneDb、RPC 与 W1 UI 真栈
三层）；flag off 保持原两事务行为且无 multi-txn 调用。该结论不等于产品启用或
C13 完成。
