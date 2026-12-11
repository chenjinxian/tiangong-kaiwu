# C13 Owner/CCB 决策包（2026-12-09）

> 状态：**Proposed decision packet。不是批准、不是实现授权、不是 CCB/ARB/Owner
> 签字、不是产品启用、不是能力 full、不是 1:1、不是 Gate/Stage/release 证据。**
> 任务：把 C13 剩余的 Owner/CCB 决策整理为可签输入，基于 C13-W1 实现/硬化、
> 隔离真栈 UI e2e、one-undo 证据、B01 显示/拾取证据与 conic/RPC 证据。
> 证据基线：public `HEAD=9cef2fd90b`（branch `stage0b-gate-only-20261202`，
> 2026-12-08/09）；shared/web 的相关改动仍在工作树，未 commit/push。
> 边界：本文件**只新增文档**；未改产品代码、契约、能力表、默认值、版本或
> freeze/bundle；未 commit/push；**不使用私有仓路径、token、私有源码或 native
> 构建证据**；私有 modeling-server 事实只作类别级/脱敏引用。
>
> **Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
> 无 release；W0 reviewed=5、accepted=0。** 许可项（ACIS/TrueForm/STEP/healing/
> GPL/libslvs）保持 blocked。
>
> **2026-12-09 Owner 最优路线追加（见 `OWNER-DECISION-OPTIMAL-PATH-2026-12-09.md`）**：
> D-C13-1 选 **B（条件注册；capability 目标 C）**；D-C13-2 选 **B + D2-a**
> （rho 确认/保留三点、退化 fail-closed）；D-C13-3 选 **A（条件 default-off 实现）**；
> D-C13-4 选 **产品启用时 on**；D-C13-5 **改为实现 conic entity 约束/rho 尺寸/
> 表达式（默认 off，需 conformance/CCB）**，不再全域 defer。该追加不改变证据/
> CCB/发布门，也不把本文件变成批准记录。
>
> **2026-12-09 契约列车更新（工作树；CCB 未签字/未发布）**：`interfaceVersion` 已
> bump **1.90.0**，SK-C13 `createEntity.vertexAttachments`/`mergeVertices` + v2
> `conic` 可写白名单 + K10 根导出已进 freeze/bundle；`--mode ci` **PASS**、
> `--mode release` 仍 FAIL（dirty）。下文凡“1.89.0 / 未 bump / ci FAIL”按早时点
> 阅读，以本更新为准；conic/fitSpline 包根导出 freeze（D2）与 R2 门（D7）仍开放。

---

## 0. 决策摘要（供 Owner/CCB 先读）

| ID | 决策 | 建议（本文推荐，不是批准） | 批准主体 | 当前状态 |
|---|---|---|---|---|
| **D-C13-1** | 产品注册 / capability：A 保持未注册+gated、B 在 `VITE_SKETCH_V2_EDITOR=enforce` 下注册但 capability 仍 gated、C 启用 capability/工具族 | **B（条件）**：先满足最小 CCB 集，再以 build-time 门注册；C 推迟到产品启用门全部满足 | Owner + CCB/Release | 未决策 |
| **D-C13-2** | rho 创建/后置语义与退化裁决（V2-C06） | **B + 保持 fail-closed**：第三点击进入 confirming（保留三点、rho 可编辑；Enter 提交）；非法 rho 保留锚点/本地化报错；退化创建继续 fail-closed；后置 rho 编辑/regenerate 推迟；不照抄 Onshape 静默拒绝 | Owner | **Owner 2026-12-09 选定 B+D2-a；已实现默认 off；flag-off/flag-on 真栈 2/2 PASS**；post-create 编辑仍后置 |
| **D-C13-3** | 闭环 conic Region / shared-vertex+merge 编辑 op / IR lineage | **A（条件）**：批准 ADR 方向并授权 default-off 实现 `createEntity.vertexAttachments` + `mergeVertices`；lineage 选服务端 restamp；split 后置；闭环 Region 在配对实现+证据+CCB 前保持 fail-closed | Owner/ARB/CCB | **Owner 2026-12-09 选定 A；default-off 生产切片已实现**（shared 1877/私有 151/web 3660）；**工作树 1.90.0 + freeze/bundle `--mode ci` 已闭合**；真栈/CCB/发布未闭合 |
| **D-C13-4** | one-undo 默认：off vs on | **B（随产品启用）**：`SKETCH_V2_OUTPUT_UNDO_GROUP` 在 `SKETCH_V2_OUTPUT_MODE=enforce` 下默认 on，但仅在 C13 产品启用/配对发布时生效；现在不翻默认值 | CCB/Owner | flag 默认 off；未决策 |
| **D-C13-5** | conic 实体约束 / rho 尺寸 / 表达式 | **实现（Owner 2026-12-09 最优路线）**：entity 约束、rho 尺寸、表达式作为目标能力实现，默认 off；需 solver conformance/AIRR/ADR/CCB，不把未完成能力标 full | Owner/CCB | **rho 尺寸 default-off 已实现**（shared 1882/web 3756/私有 182 PASS）；entity 约束仍 fail-closed；expressions/CCB 未闭 |

**最小 CCB 决策集（下一 sitting，建议）**：D-C13-2、D-C13-3、D-C13-5，
加上契约包已提出的 **D1（版本列车 1.90.0）、D2（conic sampler freeze）、
D3（批次范围）、D7（R2 应用层版本门）、D8（bundle EOL/可复现）**。D-C13-1 建议
在同一 sitting 记录方向（A→B，C 推迟）；D-C13-4 建议记录“产品启用时 B”的方向。
理由与依赖见 §8。

**一句话结论**：C13 已达到“默认 off、隔离真栈可证明”的工程状态，但**尚未达到
产品注册/能力启用/1:1/发布**；剩余决策主要是**产品注册方式、rho/退化语义、
闭环 Region 的前置编辑 op、one-undo 默认值、conic 约束/尺寸的 scope**。这些
决策不应由实现/证据文档自行推导。

---

## 1. 当前 readiness

### 1.1 已实现、默认 off、已被测试证明

| 切片 | 实现状态 | 默认 | 已证明 | 未证明/边界 |
|---|---|---|---|---|
| **shared conic schema/sampler** | `SKETCH_ENTITY_KINDS` 13→14（`conic`）；v2 parser 接受、v1 拒绝；`0<rho<1`、默认 0.5；rational quadratic；64 段/65 点确定性采样；`closedByKind:false` | v2 schema 已存在；`SKETCH_B1_IMPLEMENTATION_GATES.conic` 仍 `pending` | shared **54 files / 1877 tests PASS**（2026-12-09 版本列车后）；freeze 检查 PASS | sampler 与根导出**无独立 freeze 覆盖**（D2）；工作树 `interfaceVersion` 已 bump 1.90.0（CCB 未签字）；v1 不承载 conic |
| **私有 backend C13 开放 wire**（仓外；类别级） | conic 三 point 求解 + shared sampler 重建；设计白名单/顶点推导/idMap/删除保护；开放 wire profile/output；闭环/退化 fail-closed | **off** | 私有记录 **12 files / 317 tests PASS** + 私有 worker smoke（rho=0.5）；隔离真栈 **193/193 checks PASS**（2026-12-08，worker 模式） | 公开仓不可独立复跑；私有工作树未提交；无共享顶点/merge/闭环 Region 证据 |
| **B01 v2 显示/拾取 S0/S1/S2** | 严格消费 v2 `getSketchDesign`，只读、零写；line/circle/arc/conic 显示；稳定 `lbid_` 拾取；conic 顶点 `PersistentRef`；v1 overlay 不挂载 | **off** | 隔离真栈 `sketch-v2-display.spec.ts` **2/2 PASS ×3**；web 214 files/3575 tests、viewer 20 files/217 tests（B01 基线） | 仅 S0/S1/S2；solved/Region/DOF/glyph/tools/编辑不在范围 |
| **C13-W1 `Sketch.Conic` 工具** | toolId `Sketch.Conic`；3 点击 start→end→control；rho 默认 0.5、激活期键盘输入；PrimitiveTool Dynamics 预览 + 控件多边形；一次 `applyV2Edit` 单 `createEntity`；服务端 idMap；硬化含写目标 pin、`sampleConic` 采样有限性 fail-closed、ToolAssistance 刷新、i18n 文案；v2 右键退出；失败零写 | **off / 不注册**；`sketchConic` capability 仍 `gated` | 目标 **74/74**；硬化后目标 web **115/115**；web full **216 files / 3641 tests**；隔离真栈 UI e2e **2/2**（初测、硬化复验、flag-off baseline、flag-on one-undo 各自 2/2）；独立审查 60 目标 + 8 conic + 25 v2 editor/read PASS | **test-only 注册**，不是产品注册；UI 真栈是隔离栈；未覆盖 solved/Region/DOF、drag 编辑、rho 后置语义、off-mode 回归；产品未启用 |
| **one-undo 事务分组** | 私有 modeling-server 新 flag `SKETCH_V2_OUTPUT_UNDO_GROUP`（只接受 off/on；缺省 off；非法值 fail-closed）；仅 `on` + `SKETCH_V2_OUTPUT_MODE=enforce` 时把 design commit + output 包进 `beginMultiTxnOperation`/`endMultiTxnOperation` | **off** | StandaloneDb 目标 **79/79**；隔离真栈 on **195 checks**（undoCount=1）/ off **194 checks**（undoCount=2）；W1 UI flag-on 一次 Ctrl+Z 同撤 design+output、一次 Ctrl+Y 同恢复（**2/2 PASS**）；flag-off UI 两步 baseline **2 undo/2 redo PASS** | undo 必须早于 autosave push；私有全量回归非全绿（1 文件未执行、1 expected fail、29 skipped）；产品默认仍 off |
| **solver 身份修复**（私有；脱敏） | v1 缓存身份后缀 `+worker-v1` 被误用作 v2 握手期望的问题已修；v2 端口/回执/seed 使用基础身份 | 产品默认不变 | 隔离真栈改为 `LUBAN_SOLVER_MODE=worker` 后 **193/193 checks，0 solver-unavailable**；私有回归 9/9 + 全量 4229 pass（2026-12-08 记录） | v2 回执记录基础身份 vs 进程边界标记仍待 Owner/CCB 确认 |
| **K10 shared Normal 目标策略** | v2 设计 parser 只接受 line+fitSpline、恰 2 个 entity binding；不作求解 | K10 仍 gated | shared 测试覆盖 | fitSpline 求值语义/能力 ADR 仍 Draft；K10 不能先于 fitSpline；v1 路线已 rejected |

**“默认 off”的四个层面（不得混淆）**：

1. **shared schema**：v2 parser 可以表达 conic，但 B1 gate 仍 `pending`；契约可
   表达 ≠ 产品可用。
2. **web**：`sketchConic` 仍 `gated`；工具不注册；ribbon 入口存在但点击走能力
   引导；无产品可达的 conic 创建路径。
3. **私有 backend**：v2 RPC/solver/output 默认 off；C13 切片默认 off；旧/未配对
   backend 对 conic 稳定拒收（零写）。
4. **output record**：1.0.5 目标默认 off；extractor v2 只在 output producer 启用
   时运行；旧 record 重建策略另决。

### 1.2 精确测试 / 真栈计数（按证据文档原样记录）

| 测试/运行 | 计数 | 来源/备注 |
|---|---|---|
| C13-W1 初测 UI e2e | **2 passed / 0 failed / 0 skipped / 0 flaky**（测试约 32.9s，总 38.1s；`unexpected=0`、`errors=0`） | `V2-C13-W1-UI-E2E-EVIDENCE-2026-12-09.md` §4（auth setup 1 + conic 测试 1） |
| C13-W1 硬化后复验 UI e2e | **2 passed / 0 failed / 0 skipped / 0 flaky**（测试约 45.4s，总 58.4s） | 同上 §4.1 |
| C13-W1 flag-off baseline UI e2e | **2 passed / 0 failed / 0 skipped**（测试 37.3s，总 42.8s；`unexpected=0`） | 同上 §4.2 |
| C13-W1 flag-on one-undo UI e2e | **2 passed / 0 failed / 0 skipped**（测试 40.0s，总 46.1s） | 同上 §4.2 |
| B01 显示/拾取真栈 | **2/2 PASS ×3**（连续三次；每轮 `expected=2, skipped=0, unexpected=0, flaky=0`） | `V2-B01-DISPLAY-PICK-E2E-EVIDENCE-2026-12-09.md` §2 |
| C13 RPC 隔离真栈（2026-12-08） | **193/193 checks PASS**（create/update/rho 0.3/0.7、非法 rho/start=end 零写、实体约束 unsupported、共线不产 Region、删除保护、delete+undo、冷开/重开、output 开放 conic wire、顶点 fix） | `PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md` §8.4；worker 身份修复后 |
| one-undo RPC 隔离真栈（on） | **195 checks PASS，failures=[]**；`undoCount=1`、`undoPossibleAfter1=false`、revision 恢复 10 | `V2-C13-ONE-UNDO-E2E-EVIDENCE-2026-12-09.md` §3.2 |
| one-undo RPC 隔离真栈（off baseline） | **194 checks PASS，failures=[]**；`undoCount=2`、`undoPossibleAfter1=true`、revision 恢复 10 | 同上 §3.2 |
| one-undo StandaloneDb 目标 | **79/79 PASS**（3 个文件） | 同上 §3.1 |
| 私有 modeling-server 全量回归（one-undo 变更后，两次） | **4246 passed / 0 failed tests / 1 expected fail / 29 skipped；350 test files passed，1 文件未执行**（1 个私有 spike 文件因隔离真栈占用默认 iModel 配置报 `Db is busy`，非草图代码失败） | 同上 §3.1；**不宣称全量全绿** |
| 已知 ACIS 时间戳 flake 单跑 | `N9SaveGuard` **14/14 PASS** | 同上 §3.1 |
| C13-W1 目标单测 | **74/74 PASS** | `PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md` §8.5 |
| 硬化后目标 web vitest | **115/115 PASS** | `V2-C13-W1-UI-E2E-EVIDENCE-2026-12-09.md` §4.1 |
| 独立审查目标测试 | **60 tests + shared conic 8 tests + 相关 v2 editor/read 25 tests PASS** | `C13-W1-INDEPENDENT-REVIEW-2026-12-09.md` §1/§3 |
| web 全量 | **216 files / 3641 tests PASS** | `V2-C13-W1-UI-E2E-EVIDENCE-2026-12-09.md` §4.1 |
| shared 全量 | **54 files / 1877 tests PASS**（2026-12-09；53/1844 为 W1 时点） | 2026-12-09 版本列车复跑 |
| viewer 全量 | **20 files / 217 tests PASS** | `PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md` §8.5（B01 时点）；W1 未复跑 |
| 契约门 | `check-contract-freeze` / `check-modeling-freeze` / `check-rpc-validator-freeze` **PASS**；Feature RPC 工作树 **1.90.0**（CCB 未签字） | 2026-12-09 版本列车；`PHASE-1A-CONTRACT-CCB-PACKET-2026-12-08.md` §1.3/§4.1 |
| contract bundle | `--mode ci` **PASS（dirty 警告）**；`--mode release` **FAIL**（`source.dirty`，exit 1） | 2026-12-09 重生成（`d14e5975…`）；**clean tree 重跑前不得作为发布证据** |
| 类型/静态检查 | web `tsc --noEmit`、`typecheck:e2e`、变更文件 ESLint PASS | W1/审查证据 |

### 1.3 未实现 / 未证明（明确清单）

- **产品注册与能力启用**：`Sketch.Conic` 未加入 `registerSketchTools`；产品构建
  中 `IModelApp.tools.find('Sketch.Conic')` 未定义；`sketchConic` 仍 `gated`；
  无用户可达的 conic 创建入口。
- **rho 创建/后置语义**：当前第三次点击即提交；rho 只在工具激活期预输入；非法
  rho 失败会丢失已选三点；无 Onshape 式第三点击后 rho 自动弹字段；后置 rho
  编辑/regenerate 未实现。
- **退化语义裁决**：Onshape live operator trace 记录退化创建成功但子情况未区分；
  ADR C-03 要求 fail-closed；W1 当前对 control 重合/共线也 fail-closed；三者
  尚未由 Owner 统一裁决。
- **闭环 conic Region**：shared 装配器支持 shared vertex，但 v2 编辑 op 无共享
  顶点/merge 能力；`applySketchEdit` 稳定拒收 merge 语义；conic 闭环 Region 在
  私有 output 中 `sketch/output-unsupported-entity`（fail-closed）。
- **conic 实体级约束**：私有 solver 第一切片只允许绑定 conic 顶点；绑定 conic
  实体的约束 fail-closed；K14 Curvature / K15 Flow 与 conic 的交互仍受 G2/G3
  能力门阻塞。
- **rho 尺寸 / 表达式**：rho 是几何标量，不是 dimension/solver 变量；无
  `slotWidth`/rho dimension subfamily；未接表达式/变量；ADR C-07 明确不擅自
  冻结。
- **UI 层未覆盖**：solved/Region/DOF 显示、drag 编辑、glyph、v2 off-mode 回归；
  UI 创建后的冷重开未单独采集（RPC/StandaloneDb 冷开已在 C13 e2e 覆盖）。
- **one-undo 产品默认**：flag 默认 off；UI flag-off 两步 undo baseline PASS；
  产品启用
  未决。
- **K10 Normal**：shared 目标策略完成；fitSpline 求值语义 ADR 仍 Draft；v2
  solver 不支持 fitSpline/normal；K10 仍 gated。
- **契约/发布**：工作树 `interfaceVersion` 已 bump **1.90.0**（CCB 未签字、
  未 publish）；conic/fitSpline 包根导出无 freeze（D2）；bundle `--mode release`
  仍 FAIL（dirty）；R2 应用层版本门未实现；无 release。
- **证据状态**：W0 `SK-C13` 仅 `reviewed`（Owner 2026-12-08，无第二人复核）；
  `OS-LIVE-SK-C13-02` 为 captured operator trace，非 reviewed/accepted；
  `accepted=0`。C1 豁免只覆盖实现前置，不升 accepted/F。

### 1.4 证据限制与已知不一致（必须在 CCB 前保留）

1. **test-only 注册 ≠ 产品注册**：W1 真栈 e2e 先在页面内证明工具未注册，再用
   Vite 动态 ESM import + `IModelApp.tools.register` 注册；没有新增产品 E2E
   hook/ribbon 入口/capability 翻转。该路径证明工具行为，不证明产品注册路径。
2. **隔离真栈 ≠ live/产品栈**：W1/B01/C13 e2e 都在隔离 Hub/MS/Azurite/WA 上
   运行；测试后已停止；live 栈未动。隔离证据不能替代产品构建/Release 证据。
3. **私有计数 ≠ 公共证据**：私有 modeling-server 测试计数来自证据记录，本包
   未复跑；公共仓不包含私有路径/源码/native 证据。
4. **bundle 记录冲突**：契约包记 `--mode ci` PASS（dirty warning），W1 证据记
   FAIL（`capabilityLedger` 漂移）；在 clean LF 树重跑前，两种记录都不能作为
   release 证据。
5. **退化实现口径差异**：实现计划 §8.3 写“最小安全实现只拒绝 start=end/
   非有限/rho 非法，共线/control 重合先不产 Region”，而 W1 当前在创建期对
   control 重合/共线 fail-closed；需 D-C13-2 明确裁决，不能由实现文档自行解释。
6. **solver 回执身份**：v2 回执记录基础身份（当前实现）还是保留进程边界标记，
   仍待 Owner/CCB 确认；不影响 193/193 行为证据，但影响审计口径。
7. **`RPC_V2_FIELDS_MODE=enforce`** 是 v2 草图发现必要条件；环境清单需补，不能
   把缺省环境当作 v2 可用。
8. **one-undo UI 两态**：flag-off 两步 undo/redo **PASS**；flag-on 一次
   undo/redo **PASS**；不得把 flag-off 默认行为写成 one-undo。
9. **W0 accepted=0**：不得把 reviewed/captured operator trace、shared 单测绿、
   私有 smoke 当作 accepted/1:1/F。

---

## 2. D-C13-1 产品注册 / capability

### 2.1 问题

C13-W1 工具已在默认 off 下实现并通过隔离真栈（test-only 注册）。是否、以及
以何种方式把它变成“产品构建里真实存在的工具/能力”：

- **A**：保持未注册 + `sketchConic: gated`（现状）。
- **B**：在 `VITE_SKETCH_V2_EDITOR=enforce` 下条件注册工具，但 capability 仍
  `gated`（内部/部署门，不是用户启用）。
- **C**：启用 capability（`sketchConic: full`）+ 注册工具族（用户可用）。

### 2.2 现状与证据

- `ribbon/sketch-tools.ts` 已有 `Sketch.Conic` 入口，登记 capability
  `sketchConic`；`capabilities.ts` 仍 `gated`；点击入口走能力引导，不静默 no-op。
- `registerSketchTools()` 不注册 `SketchConicTool`；产品构建
  `IModelApp.tools.find('Sketch.Conic')` 为 undefined（W1 e2e §2 已证明）。
- 工具自身 post-install 门：`VITE_SKETCH_V2_MODE≠off`、`VITE_SKETCH_V2_EDITOR=
  enforce`、活动 v2 design 在场；写目标 pin；不满足即 fail-closed 零写。
- 隔离真栈 UI e2e 已证明：3 点击、rho 0.5→0.3、真实 Dynamics 预览、一次
  `createEntity`、4 条服务端 idMap、生产显示、非法 rho/start=end/取消/写目标
  切换/右键退出零写；flag-on 一次 undo/redo 同撤 design+output。
- 独立审查结论：默认 off/未注册状态下无产品可达缺陷；F1（design-not-v2）已修
  并真栈验证；F2/F3 已修；F4（rho 语义）待 Owner；F5（轴归一化）低风险开放；
  F8（非 ribbon 直接启动标记）开放，注册/直接调用前处理。
- ADR Conic/Slot 已由 Owner 2026-12-08 **条件批准**：C13 实现 default off；
  产品启用需 CCB/release owner + 配对 shared → backend → web。
- 契约包：`interfaceVersion` 未 bump；freeze/bundle dirty；conic wire 接受面
  已变化但 `contract-freeze.json` 只冻结 RPC 文件顶层导出（覆盖盲区）。

### 2.3 选项

| 选项 | 行为 | 用户可达性 | 前置/证据 | 风险 | 回滚 | 结论 |
|---|---|---|---|---|---|---|
| **A 现状** | 不注册；capability gated；入口走能力引导 | 无 | 无新增 | 只能继续 test-only 注册，产品注册路径未验证；C13 无法进入产品证据 | 无 | **CCB 签字前保持** |
| **B 条件注册** | `registerSketchTools` 在 `VITE_SKETCH_V2_EDITOR=enforce` 时注册 `SketchConicTool`；capability 仍 gated；ribbon 仍引导 | **无**（正常 UI）；enforce 部署内可被 `tools.run`/测试/Agent 启动 | 最小 CCB 集签字；工具 post-install 门保留；负例证明 ribbon 仍引导、无用户写路径；验证 tool search/command palette 不绕过 capability | build-time env 耦合；capability gate 是 UI 路由不是安全边界；enforce 部署内 `tools.run` 可达；注册幂等/启动失败面；旧 backend 必须稳定拒收；若其他 v2 功能已设 enforce，conic 工具会随构建存在 | 移除条件注册或 editor=off；零数据变更 | **推荐（条件）** |
| **C 能力启用** | `sketchConic: full` + 注册；用户可创建 conic | **有** | A/B 的前置 + W0 SK-C13 accepted 或 Owner 明确等价 + 1:1 创建/rho trace + 产品构建真栈 e2e（create/rho/invalid/cancel/undo/冷开）+ D-C13-2/4 结论 + D-C13-3/5 scope 结论 + clean bundle/配对 release + release owner | 部分能力（开放 wire、无闭环 Region、无 conic 约束/rho 尺寸）、rho UX 偏差、one-undo 默认、混合栈、支持成本 | 翻回 gated/取消注册；已持久 conic 只读；不删数据/不降级 | **推迟** |

### 2.4 推荐

**推荐 B（条件）**：

1. **现在到 CCB 签字前保持 A**；不得以隔离真栈/test-only 注册替代产品注册证据。
2. CCB 签字（最小集见 §8）后，实施 B：以 build-time `VITE_SKETCH_V2_EDITOR=
   enforce` 为注册门，capability 仍 `gated`；同步把 W1 真栈 e2e 从“页面内动态
   注册”改为“产品条件注册”路径，证明真实注册面。
3. B 的验收必须包含负例：默认构建（editor off/缺省）无 `Sketch.Conic`；enforce
   构建中 ribbon 点击仍走能力引导、无用户写路径；`tools.run` 仅在 enforce+
   活动 v2 design 时可用，且失败零写。
4. **C 不在本轮**：仅当 W0 SK-C13 accepted（或 Owner 书面等价）、rho/退化已裁决、
   闭环 Region 已实现或明确 scope note、one-undo 默认已决、clean bundle/配对
   release 完成后，另立 CCB 产品启用条目。

### 2.5 风险与缓解

- **注册可绕过 capability**：capability 只控制 ribbon/命令路由；`tools.run`
  仍可直接启动已注册工具。缓解：工具 post-install 门（v2 mode/editor/active
  design/pin）保留；B 仅部署门；文档明确不是安全边界；C 前不得把 B 写成“用户
  不可用所以无风险”。
- **tool search/命令面板**：实施 B 前必须验证所有工具发现/搜索入口是否按
  capability 过滤；未验证前不得签字。
- **构建一致性**：B 是构建期分支，必须固定构建产物与 env 的对应关系；发布
  provenance 记录构建标志。
- **旧 backend**：conic wire 在旧 backend 上必须稳定拒收（零写）；若选 1.90.0
  版本列车，新旧握手隔离正确方向；若不分 bump，必须记录混合栈风险并实现 R2
  应用层门。
- **F8**：非 ribbon 直接启动工具未设置 activeTool 标记，B01 v2 picker 可能吞
  点击；B 注册/直接调用前必须处理。

### 2.6 该决策解锁什么

- **A**：不解锁；保持现状。
- **B**：解锁“产品构建中的真实注册路径 + 产品形态真栈 UI e2e”；不解锁用户
  能力/C13 完成。
- **C**：解锁用户 conic 创建与 C13-E1 产品证据；同时要求 D-C13-2/4 与 scope
  决策。

---

## 3. D-C13-2 rho 创建/后置语义与退化裁决（V2-C06）

### 3.1 当前实现（W1）

- 3 点击 start→end→control；rho 默认 0.5，可在工具激活期直接键入十进制值；
  **第三次点击即提交**（`createEntity` conic 批次）。
- 非法 rho（0/1/负数/非有限）、start=end、非有限点、control 与端点重合或
  三点共线 → **创建期 fail-closed 零写**；不 clamp、不静默替换。
- 非法 rho 失败后，已选三点丢失，需要重新点击（F4；实现计划 §8.5 明确
  “当前实现按批准切片在第三次点击提交，非法 rho 失败会丢失已选三点，不得
  宣称 1:1”）。
- 隔离真栈已证明：rho 0.5/0.3 预览与提交、非法 rho 2.9 零写、start=end 零写、
  右键/Esc 取消零写、写目标切换零写。

### 3.2 Onshape live trace / Help 证据

- `OS-LIVE-SK-C13-01`（reviewed；Owner 2026-12-08，无第二人复核）：
  - 工具中文名“圆锥”；起点→终点→控制点创建；
  - 画布标签显示 **`Rho 0.5`**；rho=0.3/0.7 被接受且形状不同（椭圆/双曲）；
  - 已捕获 `conic-default-rho.png`、`conic-rho-sweep.png`（私有 C13 包）。
- `OS-LIVE-SK-C13-02`（captured operator trace；**非 reviewed/accepted**）：
  - 仅 **0<rho<1** 接受；1.0/2.0/2.9/3.0/10/0/负值/空值/非数字均被拒绝；
  - 拒绝是**静默**的：无错误文案/弹窗；绿勾不可点击；曲线不更新；
  - 删除 conic 后 Ctrl+Z 可恢复；
  - 退化情况也能成功创建；操作者未区分“起点=终点/控制点共线/起点终点零
    距离”，子情况待确认；
  - 无截图/DOM；非第二人复核；保持 captured。
- Onshape Help（secondary，仅参考；`ps-sketch.md` 第 153 行）：
  - 流程写作“点起点→点终点→（可选先输入 rho）→点控制点”；
  - **未提前输入 rho 时，控制点后自动弹 rho 字段**；
  - rho 分类 >0.5 双曲、=0.5 抛物、<0.5 椭圆。
- **未采**：提交后双击/编辑 rho、后置 regeneration、退化子情况、失败文案原文、
  rho 作为尺寸/表达式（后两者归 D-C13-5）。因此**不能**声称 Onshape 后置 rho
  编辑语义已 1:1 采集。

### 3.3 差异/缺口（必须由 Owner 裁决）

| 维度 | 当前 XJ（W1） | Onshape live/Help | 差异性质 |
|---|---|---|---|
| 创建流程 | rho 预输入；第三点击即提交 | 可预输入；未预输入则第三点击后弹 rho 字段，再确认 | **流程差异**（Help 文档；live 默认标签支持） |
| 非法 rho 反馈 | 本地化错误、零写；丢失已选三点 | 静默拒绝、绿勾禁用、曲线不更新 | **反馈差异**（当前更可诊断；Onshape 更静默） |
| 退化创建 | start=end/非有限/rho 非法/control 重合/共线均 fail-closed | operator trace 称退化创建成功，子情况未区分 | **语义冲突**；trace 未 accepted |
| 后置 rho 编辑 | 未实现 | 未采集（Help 未明确） | **未证**，不得 1:1 宣称 |
| rho 尺寸/表达式 | rho 尺寸 default-off 已实现（1882/3756/182 PASS）；expression 未实现 | 未采集 | D-C13-5；entity 约束/expression/CCB 仍开放 |

**关键判断**：V2-C06 不只是“后置编辑”问题，而是**创建期交互 + 失败反馈 +
退化语义**三个子问题。当前实现安全但非 1:1；照抄 Onshape 静默/退化行为会
降低可诊断性并需要可信的 live 证据。

### 3.4 选项

| 选项 | 内容 | 证据要求 | 风险 | 1:1 影响 | 结论 |
|---|---|---|---|---|---|
| **A 现状** | 预输入 rho；第三点击提交；失败丢失三点 | 已有 W1 e2e | UX 差；F4 阻塞 | 创建流程/反馈均非 1:1 | 作为临时状态 |
| **B 第三点击后 rho 确认框** | 第三点击后，若未预输入 rho，自动弹 rho 字段（默认 0.5）；绿勾/Enter 提交；非法值保留三点并本地化错误；不新增 schema/RPC | UI 单测 + 隔离真栈：弹框、默认、非法保留、绿勾、取消、一次 createEntity、undo | 小；不改契约；需 UI/焦点/键盘处理 | 创建流程接近 Help/live；反馈仍为有意偏差（可诊断） | **推荐** |
| **C 后置 rho 编辑/regenerate** | 提交后选中 conic，编辑 rho，重新求解/输出；一次 undo | 需 live 采集后置编辑；需 conic update/edit 工具；需 updateEntity/regeneration、undo、冷开、真栈 | 中/大；编辑语义与输出一致性 | 若 Onshape 支持则补齐；未采前不宣称 | 推迟 |
| **D 完整 1:1** | B + C + 退化照抄 + 静默拒绝 | 需要 accepted live 子情况/后置编辑/失败文案 + 第二人复核 | 大；与 HITL/可诊断冲突 | 形式上最接近 | 不推荐本轮 |

**退化子决策（必须单独记录）**：

- **D2-a（推荐）**：保持创建期 fail-closed（start=end/非有限/rho 非法/control
  重合/共线）；共线/重合零写并给本地化错误；不得静默产 Region。理由：ADR C-03
  安全要求；live operator trace 未 accepted、子情况未区分；现有 shared sampler
  已标记 degenerate，后端 output fail-closed，行为一致。
- **D2-b**：允许创建退化 conic，只在 profile/Region 期 fail-closed（更接近
  operator trace 的“退化创建成功”）。前提：补采 `OS-LIVE-SK-C13-03` 子情况
  （起点=终点/control 重合/共线/零距离）并经第二人复核 + Owner 接受；不得仅凭
  captured trace 改行为。
- **D2-c**：完全照抄 Onshape 静默拒绝（不推荐；违反 P0-10 诚实反馈/可诊断）。

**非法 rho 反馈子决策**：建议**保留本地化错误**（D2-a 配套），将其登记为
**有意的可诊断性偏差**；若 Owner 要求严格 1:1，需先采集失败文案原文并评估
可访问性/支持影响。不得把“静默拒绝”当成默认正确行为。

### 3.5 推荐

**推荐 B + D2-a**：

1. 先在 default off/未注册下实现“第三点击后 rho 确认框”，保留预输入与三点；
   非法值保留锚点、本地化错误、零写；不新增 RPC/schema/版本。
2. 退化创建保持 fail-closed；共线/control 重合与 start=end 一样拒绝；后端
   output 继续 `sketch/profile-degenerate` fail-closed。
3. C（后置 rho 编辑/regenerate）推迟；先补采 Onshape 后置编辑与退化子情况，
   再另立 AIRR/ADR + CCB。
4. 在能力 scope 注记中记录：rho 当前是创建期几何参数，不是尺寸/表达式；
   后置编辑未实现。不得宣称 1:1。
5. 该决策不改变默认 off/未注册；实施需在 CCB 最小集签字后进行。

### 3.6 1:1 影响

- A：创建流程、失败反馈、退化均非 1:1；F4 保持开放。
- B + D2-a：创建流程接近 Onshape Help（第三点击后 rho 字段）；失败反馈为
  有意可诊断偏差；退化仍为安全偏差；**仍不满足 1:1**（缺后置编辑/退化
  子情况/失败文案原文）。
- C/D：只有补齐后置编辑、退化子情况、失败文案原文并经 accepted 证据，才可
  讨论 1:1；本包不宣称。

### 3.7 该决策解锁什么

- B：关闭 F4 的创建流程部分；允许 C13-E1 以“第三点击后 rho 确认”路径采集
  真栈证据；为 SK-C13 acceptance 提供可复核的创建行为。
- D2-a：固定退化安全口径，避免实现/证据口径漂移。
- C/D：延后，不解锁；需要新证据/新切片。

---

## 4. D-C13-3 闭环 conic Region / shared-vertex + merge

### 4.1 当前状态（硬 fail-closed）

- shared 设计模型**已支持**共享顶点（`SketchVertex.sharedOwners`、canonical
  排序、双向 owner 校验、v1/v2 双读）；旧单 owner 行的 canonical JSON/
  designHash 不变。
- **v2 编辑 op 不能产生共享顶点**：`SketchEditOpV2` 只有 createEntity/
  updateEntity/deleteEntity/createConstraint/updateConstraintDimension/
  deleteConstraint；`createEntity` 只携带 geometry，没有顶点附着/merge/split/
  ownership 变更能力。
- **solved 结果要求每个 vertexId 唯一**；生产 dispatcher 按 entity 派生顶点，
  遇到共享 vertex ID 会产生重复 solved vertex 行；solver-neutral IR 不含设计
  lineage owner，result producer 不能据 IR 唯一回填 `entityId/role`。
- **conic 闭环 Region 当前不可表达**：conic `closedByKind:false`、`sampleConic`
  要求 start≠end；闭环只能由持久顶点身份成链；没有 shared-vertex/merge 编辑
  op，conic+line/arc 闭环无法通过 `applySketchEdit` 写入。
- **单 conic 开放 wire 不受影响**；含 conic 的闭链 Region 在私有 output 中
  稳定 fail-closed（`sketch/output-unsupported-entity`）。
- ADR `ADR-P1A-SHARED-VERTEX-MERGE-REGION-DRAFT-2026-12-08.md` 状态
  **Draft / Pending Owner/ARB/CCB**；未批准前不得实现、不得绕过。

> **决定性约束（全文适用）**：在 ADR 获批并由 CCB 批准配对实现之前，
> **conic 闭环 Region 保持 fail-closed**；`applySketchEdit` 继续稳定拒收共享
> 顶点/merge 语义；profile/Region 提取继续只支持开放 wire 与既有单 owner
> 闭环；**不得以自动 weld、坐标闭合、采样折线拼接或占位 Region 绕过**。

### 4.2 op/schema 提议（摘要；非冻结）

> 来源：ADR-P1A-SHARED-VERTEX-MERGE-REGION-DRAFT §3/§4。以下为评审输入，
> 字段名/错误码/版本均未批准。

| 提议 | 形态 | 语义要点 |
|---|---|---|
| **`createEntity.vertexAttachments`**（additive） | 新实体创建时附着到既有顶点或同批 draft 顶点 | 字段缺省=现状；角色必须合法且不重复；target 必须存在且 role 一致；draft target 只能引用同批更早 createEntity；新几何点与 target nominal 必须在 `geometricClosureTolerance` 内；target 的 `sharedOwners` 追加新 entity/role；survivor ID 不变；同批 all-or-nothing |
| **`mergeVertices`**（additive） | 显式合并既有顶点 | `survivingVertexId` + 非空/唯一/不含 survivor 的 `sourceVertexIds`；survivor 保留 ID/owner/role；source ID tombstone、不复用、不建 alias 表；所有 source owner `(entityId, role)` 并入 survivor；重写所有受影响 `vertexIds` 与约束/尺寸 binding；位置必须在容差内；同 entity 双 role（含 conic start/end 自闭合）拒绝；外部 `PersistentRef` 不静默改指，source tombstone 后 fail-closed |
| **`splitVertex`**（后置） | 仅保留 draft 形状 | 本 ADR **不批准**实现；C13 闭环 Region 不依赖 split；另立补充 ADR |

**必须显式定义的既有 op 交互**：

- `updateEntity` 移动 shared vertex：Phase 1 **fail-closed**
  （`sharedVertexMoveRequiresExplicitOp`），除非同批有已批准的一致移动语义。
- `deleteEntity` 删除 co-owner：同事务重写 `sharedOwners`/`vertexIds`；仅剩
  一个 owner 时省略 `sharedOwners`；owner 归零则删除 vertex row。
- `deleteEntity` 删除 lineage root owner：Phase 1 需显式 root transfer 或拒绝，
  不得静默改 `ownerEntityId`。
- `createConstraint`/`updateConstraintDimension` 绑定 shared vertex：按
  `(entityId, vertexId, role)` 精确解析；禁止 nearest-point 回退。

### 4.3 IR lineage

| 方案 | 做法 | 公共契约影响 | 风险 | 建议 |
|---|---|---|---|---|
| **A 服务端 restamp（推荐）** | IR 不变；dispatcher/worker 每 vertex ID 只返回一行；MS 用设计 lineage owner/role restamp 后构造 `SketchSolveResult` | 无 IR schema 变更 | 依赖私有 dispatcher 去重修复；必须验证重复行/位置冲突 | **Phase 1 推荐** |
| B additive IR `vertexLineage` | IR 增加 `vertexLineage` 清单 | IR key/版本/freeze/CCB；旧 parser fail-closed | surface 增大；lineage 是设计派生信息，可能与设计漂移 | 备选；若 ARB 要求 worker 自描述则采用 |
| C output 复制 `sharedOwners` | `SketchOutputVertex` 增 sharedOwners | 改 output 形状/hash/消费者 | 第二身份层；违反“每 ID 一行” | **拒绝** |

**不变量**：solver 变量身份 = `SketchVertexId`；共享顶点在 solver 中仍是一个
变量；`SketchSolvedGeometry.vertices` 与 `SketchOutput.vertices` 每 vertex ID
恰好一行；`entityId/role` 取设计 lineage owner/role；不得复制 `sharedOwners`；
缺失/多余/重复行 fail-closed。

### 4.4 Region 闭环规则

- 每个实体按设计 vertex roles 生成 profile edge；conic 用 `sampleConic` 确定性
  采样（65 点）；闭环只按 `startVertexId === endVertexId`；坐标近重合但 ID
  不同 → 开放 wire + `sketch/profile-near-miss`；不得自动闭合。
- shared vertex 处 incidence 必须 ≤2；超过 → `sketch/profile-branching`；
  self-loop 仍走 `closedByKind` 既有路径；conic 不在 self-loop 资格内。
- 复用 shared `assembleSketchProfileChains` / `requestSolidSketchProfile`；
  **不得另写第二套提取器/闭环/嵌套/签名**。
- 开放 conic 不得生成“近似 Region”；不得用采样折线拼出看似闭合的 Region；
  不得伪造 `outputEligible`/`regionId`/signature。
- RegionId 仍由 NamingService 在 output 写事务内分配/匹配；signature 只做
  matcher；无 area/index/centroid 回退（ADR-MAP-22）。

### 4.5 测试 / CCB / 版本

| 门 | 内容 | 当前状态 |
|---|---|---|
| shared S-01..S-08 | sharedOwners canonical/round-trip；四线矩形闭环回归；attachment/merge parser/planner；同 entity 双 role/自闭合 conic 拒绝；solved 每 ID 一行；Region 装配；IR lineage（若选 B） | 基础已有；新用例 **NOT RUN/计划** |
| 私有 P-01..P-10 | 同批 create line+conic+attachment；merge 成功/失败/零写；undo/redo；冷开；旧文档；dispatcher/solver conformance；profile/Region/output；下游门；删除保护；迁移/回滚 | **NOT RUN/计划**（仓外） |
| 真栈 T-01..T-05 | 4 线矩形/conic+line 闭环；merge 后闭环 + 一次 undo/redo；失败/非法 merge/近重合；冷开；旧客户端 fail-closed | **NOT RUN/计划** |
| CCB 条目 | op 名称/字段名/上限；merge 与 create-time attachment 是否同批交付；lineage A/B；新稳定码/reason；版本列车；split 是否进入 Phase 1 | 未决 |
| 版本/契约 | `interfaceVersion` additive minor bump（建议 1.90.0）；`SKETCH_EDIT_OP_KEYS`/cap；freeze/bundle 同批；若方案 B 则 IR 版本/白名单 | 未执行 |

### 4.6 风险

| # | 风险 | 影响 | 缓解 |
|---|---|---|---|
| R1 | 自动 weld/坐标闭合被误用 | 静默改设计事实；不可审计 | ADR 明确拒绝；只允许显式 op |
| R2 | source ID tombstone 后下游引用悬空 | 旧引用命中错误/失败不可读 | 同事务重写设计内绑定；跨 feature 引用 fail-closed；preflight 待 S1/Query |
| R3 | dispatcher 产生重复 solved vertex 行 | 输出非法/Region 失败 | 服务端收敛一行 + 位置一致性校验；lineage restamp |
| R4 | `updateEntity` 只移动一个 owner 的共享顶点 | 几何撕裂 | Phase 1 fail-closed；显式移动 op 后续 |
| R5 | 删除 lineage root | 身份漂移 | 显式转移或拒绝；不静默改 owner |
| R6 | 同 entity 双 role（conic 自闭合） | 结构不可表达 | 拒绝（`sameEntityVertexMerge`） |
| R7 | 旧客户端读取 `sharedOwners` | 旧 parser fail-closed | 不 strip/不降级；旧客户端只读失败 |
| R8 | RegionId/签名不稳定 | 下游引用漂移 | 沿用 ADR-MAP-22 matcher；不新增 tie-break |
| R9 | 绕过 `applySketchEdit` 私有旁路写 sharedOwners | 单一管道破裂 | CCB 前 parser 稳定拒收；不得私有旁路 |
| R10 | 在 ADR 批准前实现/宣称闭环 Region | 违反 P0-04/P0-06 | 本包/ADR 明确保持在 fail-closed |

### 4.7 选项与推荐

| 选项 | 内容 | 结论 |
|---|---|---|
| **A（推荐，条件）** | 批准 ADR 方向；授权 default-off 实现 `createEntity.vertexAttachments` + `mergeVertices`；lineage A（服务端 restamp）；split 后置；复用 shared 装配器；闭环 Region 在配对实现+证据+CCB 前保持 fail-closed | **推荐** |
| B | 只批准方向，不授权实现；等更多 live/ARB | 保守；延迟 C13 闭环 Region |
| C | 不实现，C13 永久只做开放 wire | 可行但放弃 Onshape 闭环 Region 对等；需在产品启用 scope note 明示 |
| D | 自动 weld/坐标合并 | **拒绝**（silent retarget/不可审计） |

**推荐 A 的批准条件**：

1. ADR 由非 requester 的 Owner/ARB/CCB 签字；明确 op 名称/字段名/cap/错误码。
2. 先做 shared 契约 + 私有 default-off 实现；不得与 Slot/Text/G2/G3 混批。
3. 版本列车 1.90.0（与 conic wire、K10、history 等 additive 项统一由 CCB
   裁决）；freeze/bundle 同批。
4. 必须提交 shared S-01..S-08、私有 P-01..P-10、真栈 T-01..T-05 证据，包含
   失败零写、一次 undo/redo、冷开、旧客户端 fail-closed。
5. 在证据齐备前，conic 闭环 Region 继续 fail-closed；不得用 UI/文档口径提前
   宣称。

### 4.8 该决策解锁什么

- A：解锁 default-off 实现（shared-vertex/merge/lineage/闭环 Region 的前置），
  为后续 C13 闭环 Region 与 Onshape profile/Region 对等提供契约基础；不解锁
  产品启用/1:1。
- B：只解锁设计评审，不解锁实现。
- C：明确放弃闭环 Region 对等；产品启用时可加 scope note。
- 不批准：闭环 conic Region 保持 fail-closed；C13 只能做开放 wire。

---

### 4.9 2026-12-09 test-only spike 结果（不改变 Draft/决策状态）

- **attach/merge 终态可行**：现有 schema 已表达 `sharedOwners`；本地 planner
  通过共享 parser、binding 重写、tombstone、zero-new-idMap；失败零写。
- **闭环 assembler 可行**：共享 `assembleSketchProfileChains` +
  `requestSolidSketchProfile` 已能处理 conic+line 闭环/嵌套/不相交/near-miss；
  生产差距是临时 conic ban + 上游 lineage，不是 assembler。
- **lineage 缺陷更精确**：shared-vertex IR 在 legacy mapping raw collision；本地
  每唯一 vertex 一 point 后仍 5 行/3 ID 被 `sketch/duplicate-id` 拒；服务端
  restamp 可过 shared envelope/output coverage，但 port last-wins/exact
  `(entityId, role)` 仍拒绝合法 restamp。最小修复：dispatcher 唯一 vertex
  分配 + dedupe、port owner-set 语义、persistence restamp；option A 无需 IR
  schema 变更。
- 额外缺口：shared-aware delete co-owner rewrite；shared vertex update 必须
  fail-closed 或显式 vertex-move op。
- 验证：spike **43/43**、合并回归 **186/186**、tsc/eslint PASS；生产仍
  `sketch/output-unsupported-entity` fail-closed。证据
  `C13-CLOSED-REGION-SHARED-VERTEX-SPIKE-EVIDENCE-2026-12-09.md`。
- **D-C13-3 仍为 Draft/Pending**；op/schema/version/CCB/真栈/native/产品启用
  均未做，不得以 spike 推导批准。
- **2026-12-09 default-off 生产切片**：shared attach/merge ops、私有
  planner/lineage restamp/port owner-set/extractor v3/closed conic gate 已实现；
  shared 1877、关键私有 151、web 3660 PASS；生产默认仍 fail-closed。1.90.0/
  freeze/真栈/CCB 未闭合。证据
  `C13-REGION-SHARED-VERTEX-IMPLEMENTATION-EVIDENCE-2026-12-09.md`。

## 5. D-C13-4 one-undo 默认：off vs on

### 5.1 flag 语义（当前实现）

- `SKETCH_V2_OUTPUT_UNDO_GROUP`：
  - 只接受 `off`/`on`；缺省/空白 = **off**；非法值在构造时 **fail-closed**
    （`RangeError`），不静默降级或启用。
  - 仅当 flag `on` **且** `SKETCH_V2_OUTPUT_MODE=enforce` 时生效；shadow/off
    不产生第二个写事务，保持历史路径。
- 私有 modeling-server 薄 helper 在 `beginMultiTxnOperation()` /
  `endMultiTxnOperation()` 中包裹**已存在**的 design commit + output 调用；
  try/finally；只 end 本 helper 成功 begin 的组；校验 depth；不关闭外层组。
- 接入两处编排：私有 `SketchDesignWithOutputService`（create/edit）与生产
  RPC `applySketchEdit` 的 design + post-commit output 路径。
- **未改变**：design-first/output-second 顺序；设计失败零写；output 失败仍
  诚实返回 design committed/output unavailable；RPC/输出 schema；native/worker
  协议；v1 路径。
- 产品默认 **off**；是否默认启用需 CCB/Owner。

### 5.2 证据（on/off）

| 运行 | flag off | flag on | 来源 |
|---|---|---|---|
| StandaloneDb 目标 | 保留两事务；零 begin/end | 一次 undo 撤 design+output、一次 redo 恢复 | `V2-C13-ONE-UNDO-E2E-EVIDENCE-2026-12-09.md` §3.1（79/79 目标） |
| 隔离真栈 RPC | **194 checks PASS**；`undoCount=2`；`undoPossibleAfter1=true` | **195 checks PASS**；`undoCount=1`；`undoPossibleAfter1=false` | 同上 §3.2 |
| W1 UI 真栈 | **2/2 PASS**：flag-off 两步 undo baseline（2 undo/2 redo） | **2/2 PASS**：一次 Ctrl+Z design+output、一次 Ctrl+Y 同恢复；undo/redo 零设计写 RPC | 同上 §3.3；W1 证据 §4.2 |
| 失败/边界 | 设计失败零写；output 失败 design committed/output unavailable | 同左；嵌套调用保留外层组；多次编辑逐一 one-undo | 同上 §3.1 |
| 非法值 | — | `RangeError` fail-closed；不静默降级 | 同上 §2 |

**证据边界**：私有全量回归 4246 passed / 1 expected fail / 29 skipped；350
files passed，1 文件未执行（私有 spike `Db is busy`，非草图代码）；
`N9SaveGuard` 单跑 14/14。**不得宣称全量全绿。** UI undo 必须早于 20s
autosave `pushChanges`；否则 native undo 栈被持久化边界清空，需要重新打开
briefcase。

### 5.3 选项

| 选项 | 内容 | 影响 | 结论 |
|---|---|---|---|
| **A 保持 off** | 产品行为不变；design 与 output 两事务、两步 undo | 简单；但用户一次操作需两次 undo，P0-10/Onshape 语义较差 | 在 C13 未启用时可接受 |
| **B enforce 下默认 on（推荐，随产品启用）** | `SKETCH_V2_OUTPUT_UNDO_GROUP` 默认 `on`，仅 output enforce 生效；保留 flag 回滚 | 一次 undo 同撤 design+output；符合 P0-10/派生输出语义；需私有 MS 配对发布 | **推荐** |
| C 删除 flag/总是分组 | 无回滚开关；所有输出路径强制分组 | 失去 staged rollback；风险高 | 不推荐 |
| D 现在就把默认翻 on | 即使 C13 未产品启用；任何设置 output enforce 的内部部署立即改变 undo 行为 | 行为变化无 C13 产品启用依据；证据强但缺 CCB | 不推荐现在 |

### 5.4 产品/CCB 影响

- 这是**私有 modeling-server 行为默认值**，不是公共 wire/schema 变更；但属于
  用户可见 undo 语义（P0-10），必须 CCB/Owner 签字。
- 需要 shared → backend → web 同批配对发布；旧 backend 无该 flag 时保持两步
  undo；新 web + 旧 backend 不应宣称 one-undo。
- 回滚：设回 `off` 即可恢复两事务；已提交 design/output 不需要数据迁移。
- 与 design-first/output-second（Owner D-2026-12-08-03）不冲突：分组只改
  undo 边界，不改提交顺序/失败语义。
- 若产品启用 C 但 D-C13-4 仍选 A，必须在能力 scope/发布说明中登记“两步 undo”
  的有意偏差，不得静默。

### 5.5 推荐与解锁

**推荐 B，但仅在 C13 产品启用/配对发布时生效**；现在保持 A（flag 默认 off）。

- 解锁：产品 one-undo 语义、P0-10 一致性、C13 用户操作的一次撤销证据。
- 不解锁：产品启用（需 D-C13-1 C）、1:1、release。

---

## 6. D-C13-5 conic 实体约束 / rho 尺寸 / 表达式

### 6.1 当前 scope 与阻塞

| 项 | 当前事实 | 阻塞 |
|---|---|---|
| **conic 实体级约束** | 私有 solver 第一切片只允许绑定 conic **顶点**；绑定 conic **实体**的约束明确拒收；worker 实体仅 point/line/circle/arc；conic 由三 point + rho 重建，不作为 solver 曲线实体 | 需要 solver capability/conformance（conic 实体/曲线约束）、shared 约束目标策略、绑定语义、失败/DOF/诊断、真栈证据；K14 Curvature/K15 Flow 与 conic 的交互还受 G2/G3 门阻塞 |
| **rho 尺寸** | rho 是 `ConicEntityGeometry` 的几何标量，参与 designHash；不是 vertex/solver 变量；`DIMENSION_SUBFAMILIES` 无 rho；ADR C-07 明确“rho 字段不擅自做成尺寸” | 需要 dimension subfamily/spec/binding（或新约束 kind）；solver-neutral 映射；尺寸驱动/显示/undo；契约/CCB；live 证据（rho 是否可作为尺寸） |
| **表达式** | 未接 rho；rho 无 dimension binding，表达式系统无承载点；W0 SK-C13 未采 rho 表达式 | 需要变量/表达式系统与 dimension 绑定；live 证据；契约/CCB；不得把普通数值隐式当表达式 |
| **conic 与 K14/K15** | Onshape Help 称 Curvature/Flow 可用于 spline 或 conic；XJ K14/K15 仍 gated，S3 能力/G2/G3 conformance 未通过 | G2/G3 能力门、solver conformance、live；不属于 C13 第一切片 |

### 6.2 选项

| 选项 | 内容 | 结论 |
|---|---|---|
| **A 全部推迟（推荐）** | C13 第一切片只做创建/开放 wire；conic 实体约束、rho 尺寸、表达式移出；产品启用时加 scope note；后续另立 AIRR/ADR | **推荐** |
| B 单独开 conic 实体约束工作流 | 新 AIRR/ADR + solver capability/conformance + shared 契约 + 真栈；独立版本列车 | 可行但不应与 C13 第一切片混批 |
| C 现在实现 rho 尺寸/表达式 | 需要 dimension subfamily/binding/表达式 + live + CCB | 不推荐（无证据/契约未定） |
| D 只做后置 rho 标量编辑 | 属于 D-C13-2 C（编辑/regenerate），不是尺寸/表达式 | 与 D-C13-2 一起推迟 |

### 6.3 推荐

**推荐 A：全部推迟。** 理由：

1. rho 当前是几何标量而非 solver 变量；把它变成尺寸会改变求解/驱动/undo/
   输出语义，必须有 ADR 与 live 证据。
2. conic 实体约束需要私有 solver 的新 capability/conformance；当前 worker
   实体仅 point/line/circle/arc，不能用 cubic/折线冒充。
3. 表达式需要变量/维度承载；W0 未采 rho 表达式；ADR C-07 禁止擅自冻结。
4. C13 第一切片的价值是“创建 conic + 开放 wire + 失败零写 + 稳定 idMap”；
   约束/尺寸/表达式不是其完成前提，但必须在产品启用时诚实 scope note。

### 6.4 产品启用时的 scope note（若 D-C13-1 选 C）

- conic 可创建/显示/拾取/开放 wire；**不支持** conic 实体级约束、rho 尺寸、
  rho 表达式、闭环 conic Region（若 D-C13-3 未完成）。
- 对不支持的操作返回稳定 `sketch/entity-kind-unsupported` /
  `sketch/unsupported-binding` / `sketch/output-unsupported-entity`，不得静默
  no-op、不得近似为 bezier/折线。
- 不得宣称 1:1。

### 6.5 该决策解锁什么

- A：解锁 C13 第一切片的 scope 收口与产品启用（在其它门满足时）；不解锁
  约束/尺寸/表达式。
- B/C：需要独立 AIRR/ADR、solver conformance、live 证据与 CCB；在本包中不
  授权。

---

## 7. 显式声明：未批准 / 未实现 / 未启用

### 7.1 未批准

- 本文件 D-C13-1..D-C13-5 **均未批准**；推荐只是评审输入。
- `ADR-P1A-SHARED-VERTEX-MERGE-REGION-DRAFT-2026-12-08.md` 仍
  **Draft / Pending Owner/ARB/CCB**；未批准。
- 契约包 `PHASE-1A-CONTRACT-CCB-PACKET-2026-12-08.md` 的 D1/D2/D3/D7/D8
  **未批准**；D1 的 1.90.0 已在工作树落地（CCB 未签字/未发布）；D2（根导出
  freeze）、D7（R2 门）、D8（clean/release bundle）仍未闭合。
- Conic/Slot ADR 的“条件批准”只覆盖 C13 实现 default off；不覆盖 Slot、
  产品启用、发布或 1:1。
- W0 `SK-C13` 仍 `reviewed`，`OS-LIVE-SK-C13-02` 仍 captured；`accepted=0`。
- 没有任何 CCB 条目已签字；没有 release 授权。

### 7.2 未实现

- 产品注册（`registerSketchTools` 不含 `Sketch.Conic`）；`sketchConic` 未翻
  `full`；无产品可达入口。
- rho 第三点击后确认框/后置编辑/regenerate；退化子情况裁决。
- 闭环 conic Region；`createEntity.vertexAttachments` / `mergeVertices` /
  `splitVertex`；IR lineage（A/B 均未实现）。
- conic 实体级约束；rho 尺寸；rho 表达式。
- one-undo 默认 on（flag 默认仍 off）。
- K10 Normal 求解；fitSpline 求值语义；v2 fitSpline 实体。
- 产品构建真栈 e2e；off-mode 回归；solved/Region/DOF 显示；drag 编辑。
- conic sampler 独立 freeze；R2 应用层版本门；clean bundle/配对 release。

### 7.3 未启用

- 默认 off：`VITE_SKETCH_V2_MODE`、`VITE_SKETCH_V2_EDITOR`、私有 v2 RPC/
  solver/output、`SKETCH_V2_OUTPUT_UNDO_GROUP`、output record 1.0.5。
- `sketchConic` / `sketchNormal` 仍 `gated`；工具未注册；ribbon 入口点击走
  能力引导。
- 无产品 conic/Normal 写入路径；无 Agent 产品入口。
- 无 release；无生产云/多用户承诺；Gate/Stage 不变。

### 7.4 每个决策解锁什么（汇总）

| 决策 | 选择 | 解锁 | 不解锁 |
|---|---|---|---|
| D-C13-1 | A | 无（保持现状） | 一切 |
| D-C13-1 | B | 产品构建真实注册路径 + 产品形态真栈 UI e2e | 用户能力/C13 完成/1:1 |
| D-C13-1 | C | 用户 conic 创建 + C13-E1 产品证据 | 闭环 Region/conic 约束/rho 尺寸/1:1（除非另决） |
| D-C13-2 | B + D2-a | 第三点击后 rho 确认；F4 创建流程收口；SK-C13 acceptance 可采 | 后置 rho 编辑/完整 1:1 |
| D-C13-3 | A | default-off shared-vertex/merge/lineage 实现；闭环 Region 前置 | 产品启用/自动 weld/临时 Region |
| D-C13-4 | B | 产品 one-undo 语义（随配对发布） | 产品启用/1:1 |
| D-C13-5 | A | C13 第一切片 scope 收口；产品启用可加 scope note | conic 约束/rho 尺寸/表达式 |

---

## 8. 推荐顺序与最小 CCB 决策集

### 8.1 推荐顺序

> 原则：先契约/scope，后实现；先 default off，后产品启用；先 evidence，后
> capability；任何一步不通过则停在原状态，不得用默认 off 掩盖未决。

1. **冻结现状（0）**：以本包 §1 为基线；不新增产品代码/默认值；不把 test-only
   注册/隔离真栈写成产品注册/发布证据。补齐 §1.4 的两个记录冲突（bundle ci、
   退化口径）。
2. **契约 CCB（1）**：D1 版本列车（建议 1.90.0）、D2 sampler/根导出 freeze、
   D3 批次范围（conic + Normal 目标策略 + extractor v2 分类）、D7 R2 应用层
   版本门、D8 bundle EOL/可复现；同时记录 D-C13-5 defer。
3. **Owner V2-C06（2）**：D-C13-2 选 B + D2-a；补采 `OS-LIVE-SK-C13-03`
   （后置编辑/退化子情况/失败文案）并第二人复核；明确“可诊断偏差”登记。
4. **共享顶点/merge ADR（3）**：D-C13-3 选 A（条件）；授权 default-off
   实现；lineage A；split 后置；闭环 Region 保持 fail-closed。
5. **条件注册（4）**：D-C13-1 选 B；把 W1 e2e 从 test-only 注册切到产品条件
   注册；跑产品构建真栈 UI e2e（含默认构建负例、enforce 构建 ribbon 引导
   负例、失败零写、undo/冷开）。
6. **产品启用候选（5）**：D-C13-1 选 C + D-C13-4 选 B + D-C13-5 scope note；
   前提：W0 SK-C13 accepted（或 Owner 书面等价）、rho/退化已决、闭环 Region
   已实现或明确 scope、one-undo 默认已决、clean bundle、配对 release、
   product e2e、release owner 签字。
7. **发布（6）**：`verify-stack` Release 模式全绿；release manifest/SBOM/
   provenance；release owner 执行；本包不发布。

### 8.2 最小 CCB 决策集（建议下一 sitting）

| # | 决策 | 类型 | 批准主体 | 依赖 | 解锁 |
|---|---|---|---|---|---|
| 1 | **D1 版本列车 1.90.0**（契约包） | 契约 | CCB/Owner | conic wire 接受面已变 | 版本/握手/发布基线 |
| 2 | **D2 conic sampler/根导出 freeze** | 契约 | CCB + 工具 owner | sampler 无覆盖 | 输出可复现/审计 |
| 3 | **D3 批次范围**（conic + Normal 目标策略 + extractor v2 同一条目，分类 additive/behavioral） | 契约 | CCB | D1/D2 | 单一条目评审/发布 |
| 4 | **D8 bundle EOL/可复现** | 契约/发布 | CCB/Release | clean tree | release 门 |
| 5 | **D7 R2 应用层版本门**（或显式风险接受） | 平台 | CCB | D1 选择 | 混合栈安全 |
| 6 | **D-C13-2 B + D2-a** | 产品语义 | Owner | —（B+D2-a 无需新证据；C/D 需补采/复核） | rho 创建流程；F4 收口 |
| 7 | **D-C13-3 A（条件）** | ADR/实现 | Owner/ARB/CCB | D1/D3 | shared-vertex/merge default-off 实现 |
| 8 | **D-C13-5 A（推迟）** | scope | CCB/Owner | — | C13 scope 收口 |
| 9 | **D-C13-1 方向：A→B，C 推迟** | 注册/能力 | Owner + CCB/Release | 1–8 | 产品注册路径/产品 e2e |
| 10 | **D-C13-4 方向：B 随产品启用** | 默认值 | CCB/Owner | D-C13-1 C | 产品 one-undo |

> 最小“可开工”集是 1–8；9–10 记录方向即可，不要求立即实现。若 CCB 只开
> 一个 sitting，建议先做 1–5 + 6–8，再把 9–10 作为书面方向记录。

**与契约包决策的映射**：

- 契约包 **D6（conic 退化/Region 语义）** 由本包 **D-C13-2** 承接，不重复决策。
- 契约包 **D4（Normal 存量兼容）** 仅在 D3 把 Normal 目标策略并入同批时必需；
  否则 Normal 条目应拆出，不能以 C13 条目替代存量扫描。
- 契约包 **D5（extractor v2 旧 record）**、**D9（package semver）** 是产品
  启用/release 前条件，本包不替代其决策。
- 契约包 **D10（产品启用）** 由本包 **D-C13-1 C + D-C13-4 B + D-C13-5 scope
  note** 承接；仍须另立产品启用 CCB 条目，不得以本包代替。

### 8.3 CCB 决策记录模板（不预填签字）

```markdown
### CCB-YYYYMMDD-NNN（待分配）— C13 产品注册 / rho / 闭环 Region / one-undo

- Status: Proposed
- Requester: P1 Architecture/Platform（C13）
- Owner: shared contract owner + private backend owner + web owner
- Approver: 非 requester 的 P1 契约 owner（必要时 ARB/Owner）
- Repos: public / private-backend / release（不写私有路径）

| 决策 | 选择 | 条件 | 证据 | 回滚 |
|---|---|---|---|---|
| D-C13-1 | A / B / C | ... | ... | ... |
| D-C13-2 | A / B / C / D；退化 D2-a/b/c | ... | ... | ... |
| D-C13-3 | A / B / C / D；lineage A/B；split 后置 | ... | ... | ... |
| D-C13-4 | A / B / C / D | ... | ... | ... |
| D-C13-5 | A / B / C / D | ... | ... | ... |

- Version bump: 1.89.0 → 1.90.0（工作树已落地；CCB 待签）
- Dual release: shared → backend → web 同批；私有 MS 配对产物
- Compatibility: 旧 backend 对 conic 零写拒收；旧客户端 fail-closed
- Evidence: shared 53/1844；W1 UI e2e 2/2（test-only）；B01 2/2×3；
  C13 RPC 193/193；one-undo on 195/off 194；bundle release 待 clean
- Decision: 未决策；无签字
```

### 8.4 No-go / 停止条件（任一成立则不进入产品启用）

- 最小 CCB 集未签字，或 D-C13-2/3 未决。
- W0 SK-C13 未 accepted 且 Owner 未书面等价；退化/后置 rho 无裁决。
- 闭环 Region 既未实现也未在产品 scope note 中明确排除。
- one-undo 默认未决，或产品启用后仍是两步 undo 且未登记偏差。
- conic 约束/rho 尺寸/表达式未 scope note，或用户可触发静默 no-op/假成功。
- bundle `--mode release` 未在 clean LF 树 PASS；无配对 release manifest/
  provenance。
- 产品构建真栈 e2e（create/rho/invalid/cancel/undo/冷开/失败零写）未跑或未绿。
- 未通过 capability gate 负例/工具发现入口检查（B 选项）。
- 任何“1:1/full/release”声明缺少 accepted 证据。

---

## 9. 参考

- `docs/architecture/V2-C13-W1-UI-E2E-EVIDENCE-2026-12-09.md`
- `docs/architecture/V2-C13-ONE-UNDO-E2E-EVIDENCE-2026-12-09.md`
- `docs/architecture/C13-W1-INDEPENDENT-REVIEW-2026-12-09.md`
- `docs/architecture/V2-B01-DISPLAY-PICK-E2E-EVIDENCE-2026-12-09.md`
- `docs/architecture/PHASE-1A-C13-K10-IMPLEMENTATION-PLAN-2026-12-08.md`（§3、§8.3、§8.4、§8.5）
- `docs/architecture/PHASE-1A-CONTRACT-CCB-PACKET-2026-12-08.md`（§0、§1、§2、§3、§4、§6、§7）
- `docs/architecture/ADR-P1A-CONIC-SLOT-SCHEMA-DRAFT-2026-12-08.md`（C-01..C-08、§2.3）
- `docs/architecture/ADR-P1A-SHARED-VERTEX-MERGE-REGION-DRAFT-2026-12-08.md`（§3、§4、§5、§6、§8、§9、§11、§12）
- `docs/architecture/ADR-P1A-CONIC-SLOT-CONTINUITY-OWNER-APPROVAL-2026-12-08.md`
- `docs/architecture/V2-ONLY-EXECUTION-PLAN-2026-12-08.md`（V2-B03/B04/C01..C06）
- `docs/architecture/OWNER-DIRECTIVE-V2-ONLY-2026-12-08.md`
- `docs/architecture/AIRR-P1-BATCH1-C1-WAIVER-2026-12-08.md`
- `docs/parity/ONSHAPE-1TO1-W0A-SESSION-1-RESULTS-2026-12-08.md`（§1、§2.1、§4）
- `docs/parity/ONSHAPE-1TO1-W0A-SESSION-1-GAP-CAPTURE-2026-12-08.md`（§3.1）
- `docs/parity/ONSHAPE-1TO1-W0A-SESSION-1-WORKSHEET-2026-12-08.md`（§2.1、§3）
- `docs/research/onshape-help-analysis/sections/ps-sketch.md`（Conic 行/流程）
- `docs/parity/phase1-parity-matrix.json`（SK-C13 行）
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`
- `docs/architecture/{contract-freeze.json,modeling-contract-freeze.json,rpc-validator-freeze.json}`
- `docs/contracts/contract-bundle.json`
- `docs/architecture/CONTRACT-CHANGE-BOARD.md`

---

## 10. 不宣称

- 不宣称本包批准任何决策、已由 CCB/Owner 签字或已进入实现授权。
- 不宣称 C13 已产品注册、已启用、已完成、已 full、已 1:1；不宣称 conic/
  Normal/AI 工具已可用。
- 不宣称闭环 conic Region、shared-vertex/merge/split、IR lineage、conic 实体
  约束、rho 尺寸/表达式已实现或已批准。
- 不宣称 one-undo 默认已翻 on；不宣称产品已具备一次 undo 语义。
- 不宣称 W0 SK-C13 已 accepted；仍 reviewed=5、accepted=0。
- 不宣称旧 backend 与新 web 兼容；不宣称握手提供精确保护；R2 门未实现。
- 不宣称 bundle clean/release 模式通过；不宣称已发布。
- 不宣称 Slot/Text/Relations/Intersection/Quadrant、G2/G3、TrueForm/ACIS/
  STEP/healing/OCCT/GPL/libslvs 解锁；许可项保持 blocked。
- 不宣称 P1-A/Phase 1/Gate/Stage/release：**G0 NO-GO、G1 formal 0/15、G2 未
  冻结、G3 未开始、Stage 1 未启动、无 release。**
- 不宣称公共仓包含私有源码/路径/密钥/native 构建证据；本包只使用脱敏/
  类别级事实。

---

## 11. 2026-12-09 实施进展补遗（不改变本包决策请求/签字状态）

> 本节只记录本包起草后（同日）已交付的 **default-off 实现与证据**，供 Owner/CCB
> 复议时使用；**不构成任何决策批准、不改变 D-C13-1..5 的选项/推荐/待签状态**，
> 也不改变 Gate/Stage/release、W0 accepted=0。

### 11.1 新增已实现/已证据化的切片（默认 off）

| 切片 | 证据 | 关键结果 |
|---|---|---|
| C13 Region attach/merge + lineage root transfer + 批次级共享顶点移动 | `C13-REGION-SHARED-VERTEX-IMPLEMENTATION-EVIDENCE-2026-12-09.md`、`C13-REGION-COMPLETION-EVIDENCE-2026-12-09.md` | 隔离真栈 **240/240**（closed Region/merge/move/transfer/undo+redo/cold reopen/零写）；私有全量 4473+；1.90.0 freeze/bundle ci PASS |
| conicRho 尺寸 | `C13-CONIC-RHO-DIMENSION-EVIDENCE-2026-12-09.md` | unitless ratio 0<rho<1、每 conic 一个、零 solver DOF；默认 off |
| C13 gated 产品注册 | `C13-PRODUCT-REGISTRATION-GATED-EVIDENCE-2026-12-09.md` | 仅 enforce+v2≠off 构建注册 `Sketch.Conic`；capability 仍 gated |
| conic 顶点附着用户路径 | `C13-CONIC-ATTACH-VERTEX-EVIDENCE-2026-12-09.md`、`C13-CONIC-ATTACH-UI-E2E-EVIDENCE-2026-12-09.md` | UI line→conic 共享顶点、extractor v3 closed Region、undo/redo/cold reopen；undo-on/baseline 各 **3/3** |
| conic entity 约束 exact-solver spike + ADR Draft | `CONIC-ENTITY-CONSTRAINT-SPIKE-EVIDENCE-2026-12-09.md`、`ADR-P1A-CONIC-CONSTRAINT-SOLVER-DRAFT-2026-12-09.md` | 数学精确（残差 1e-15…1e-13）；现有生产 solver 栈不可表达；推荐 B 独立 solver-neutral 后端（A 仅纯云过渡）；全部 Pending |
| K10 A1 worker/真栈 + A2 persisted/chord | `K10-A1-IMPLEMENTATION-EVIDENCE-2026-12-09.md`、`K10-A2-FITSPLINE-PARAMETERIZATION-EVIDENCE-2026-12-09.md` | A1 worker 8/8、隔离真栈 63/63；A2 worker 8/8、残差 ≤3.02e-16；A1 spanIndex 缺陷已修复+回归；默认 off |
| C4 migration RPC + Web HITL | `C4-MIGRATION-RPC-EVIDENCE-2026-12-09.md`、`C4-MIGRATION-WEB-UI-EVIDENCE-2026-12-09.md` | report/apply/verify default off、HITL reportHash+confirm、真栈 75/75；Web UI enforce 门控、jsdom 证据 |

### 11.2 仍待 CCB/Owner 的决策（不变）

- **D-C13-1**：capability C（`sketchConic: full`）与产品用户路径启用；当前仅
  gated registration。
- **D-C13-2**：rho 创建期 UX 差异裁决（B+D2-a 已实现，仍需 Owner 确认）。
- **D-C13-3**：闭环 Region/shared-vertex ADR（仍 Draft）、O-14 root transfer 语义
  签字、跨 feature `PersistentRef` preflight、split（ADR 后置）。
- **D-C13-4**：`SKETCH_V2_OUTPUT_UNDO_GROUP` 产品默认 on 的时点；当前默认 off。
- **D-C13-5**：conic entity 约束路径（ADR Draft 推荐 B）与 rho 表达式设计
  （v2 无 dimension expression binding）；当前 entity 约束仍 fail-closed。
- **1.90.0 CCB**：未发布列车 scope 已扩大到 transfer op、conicRho、C4 三个
  migration 方法与 K10 A1/A2 包根导出；须 CCB 签收或要求拆分 bump。
- **启用/发布**：capability 翻转、配对发布、release 仍由 CCB/release owner；
  当前无 release、无 accepted。
