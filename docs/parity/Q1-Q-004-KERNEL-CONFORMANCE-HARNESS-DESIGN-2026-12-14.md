# Q1 Q-004：内核一致性 harness 设计（草案）

> **日期**：2026-12-14
> **槽位**：Q1（独立 QA / 证据）
> **状态**：Q1 工程侧交付（E0）；设计/草案；**blocked / not-run**；非证据、非签收、非冻结、非发布
> **关联 taskId**：Q-004（registry `phase1Status:"listed-blocked"`；前置 Q-001；供 N-201..204）
> **证据等级**：E0（设计/不变量/记录字段对齐）；不含任何 E1–E4 执行结果

---

## 1. 目的与边界

- 本文为 Q-004（内核一致性 harness）定义**harness 的边界、与证据模板对齐的记录字段、
  不变量清单（I-K1..I-K8）、分域规则、与 N-201..204/N-C1/A0 native 基线的关系及重开条件**。
- 本文只是 Q1 工程侧设计（E0）：**harness 尚未建立、不可运行、未执行、未通过**；
  不产生任何 evidenceId、digest、handshake 值或运行结果。
- 配套草案契约：`docs/parity/kernel-conformance-harness.contract.draft.json`
  （`status:"draft"`、`executed:false`、`results:[]`、所有不变量 `status:"not-run"`）。

---

## 2. registry 逐字依据

以下字段逐字引自 `docs/superpowers/specs/phase1-task-registry.json`（按 JSON 行号）：

| 字段 | 逐字内容 | 行 |
|---|---|---|
| taskId / title | `Q-004` / `内核一致性 harness` | L6981-6982 |
| dependencies | `Q-001；供 N-201..204` | L6991 |
| acceptance | `harness；DS oracle/分域一致性可跑基线` | L6992 |
| evidenceLevel | `E0/E1` | L6993 |
| phase1Status | `listed-blocked` | L6994 |
| gate | `G1/G2 + N-201..204` | L6995 |
| notes | `阻塞：N-C1/N-201..204 未交付；不得用 mock/StandaloneDb 证明 native。` | L6997 |

消费方 registry 行（均 `listed`、gate `G7（未开始）`）：

| 任务 | 标题 | 验收（逐字） | notes（逐字节选） | 行 |
|---|---|---|---|---|
| N-201 | DS oracle harness | `可跑基线样本`（L2359） | `License/Disposition: USE；DS oracle 覆盖/容差待 P-02 OD#6`（L2364） | L2348-2370 |
| N-202 | SAT/OBJ/FACTS 分域 parity | `每域报告`（L2383） | `只统计 USE/已查清域；覆盖/容差待 P-02 OD#6`（L2388） | L2372-2394 |
| N-203 | PSBRep op conformance 分域 | `每 op 证据`（L2407） | `只统计 USE/已查清 op`（L2412） | L2396-2418 |
| N-204 | Native CI/ctest 门 | `CI 可阻断`（L2431） | `License/Disposition: USE`（L2436） | L2420-2442 |

补充：N-301 notes 记录“blocked/未查清不计入”（registry L2460）。

---

## 3. 事实基线（引用主树，均有文件:行）

1. **N-C1/N-201..204 未交付**（registry Q-004 notes L6997 原文）；N-201..204 均 `listed`、gate
   `G7（未开始）`；DS oracle 覆盖/容差待 P-02 OD#6（N-201 notes L2364、N-202 notes L2388）。
2. **没有 SolverCore/原生求解器**：`docs/architecture/ADR-FT-07-KERNEL-SOLVER-BOUNDARY-2026-12-12.md`
   L15 逐字：“`imodel-native` 没有 SolverCore/原生求解器；2D 实际在 backend libslvs/worker；
   PlaneGCS/OndselSolver 只有候选名；3D Mate 仅 test prototype。”
   `docs/architecture/ADR-SOLVERCORE-2026-12-12.md` L50-53 记录当前没有 SolverCore。
   ADR-FT-07 L79-85（D-FT07-06）把 E1 ctest/conformance/handshake/artifact tags/capability gates
   与 E2 真栈 addon/op/拓扑/多输出/冷重开列为计划；L89-97 冻结检查表未勾选多项。
3. **A0 native 基线（checked-in 源码基线，不是执行证据）**：
   `docs/architecture/A0-NATIVE-INTERFACE-DELIVERY-MATRIX-2026-12-14.md` L6-8（“Native 接口未冻结”；
   116 exports / 39 ops / interfaceVersion 2 是 checked-in 源码基线，不是发布产物或全链路验收；
   provenance pin 未闭合）；L39-49（SolidKernel 116 exports L39；PSBRep 39 ops L40；interfaceVersion 2
   L41；旧 2/38 addon 被精确操作数握手拒绝 L43；握手导出 L45；源码 ctest 为历史登记、本文未执行
   L47；下游 2/39 addon 重建回归未执行 L48）；L62-63（运行时握手失败在 native dispatch 之前、
   **零 native op**）；L79-82（稳定错误码 `blocked-license`/`blocked-kernel`/
   `blocked-unknown-capability`）；L134（版本与 opCount 精确匹配）；L165（registry X-002 仍
   `listed-blocked`）。
   **口径**：`interfaceVersion 2` / `opCount 39` 是 PSBRep 内核接口的 checked-in 源基线，
   **不是** SolverCore 基线（ADR-SOLVERCORE L219-221 明确不得把 BRep 基线当作 SolverCore 基线）。
4. **测试/证据分级与反替代规则**：`docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md` L18-26
   （E0–E3 分级；L23 逐字“E1 不能替代 E2/E3；jsdom/mock/StandaloneDb 不能替代 E2/E3。”）；
   L24-26（E2/E3 执行者为 Q1 或独立 runner、QA/Q1 签收、实现 Owner 不能自证 E2/E3）；
   L56（`nativeAddonDigest`）；L90（`kernelHandshake`）。
5. **合成参考模型不是产品/native 证据**：`scripts/map-harness/README.md` L55-60（runner 的 PASS
   只证明合成参考模型满足 corpus，不等于产品代码已实现/真实栈证据）；`docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`
   L1002-1003、L1098-1100（参考 harness 为合成模型，PASS 不等于产品实现/Gate 证据）。
6. **内核边界与 fail-closed**：`docs/parity/KERNEL-BOUNDARIES.md` L9-13（ACIS 授权仅 Modeler +
   Polyhedra；InterOp/healing/STEP 等未授权能力一律不接线，`blocked-license`；唯一通道
   `SolidKernel.h`/PSBRep op/标准 editor 命令）；L45-52（失败 fail-closed；近似不支撑 full/strict；
   新 op 按协议执行）。
7. **conformance 参考要求**：`docs/architecture/ADR-MAP-10-kernel-solver-capability-matrix-DRAFT.md`
   L158（“conformance 至少包含：正常闭孔/替换、共面与相切、短边/碎片、多解、非闭边界、失败零写、
   冷重开和 undo”，该条位于 licensed 局部修复语境）；L209（逐变体 corpus、连续性/拓扑 oracle 与
   性能基准“不能靠 smoke 代替”）；该 ADR 为 Draft，非冻结。
8. **参考 oracle 采集状态**：`docs/architecture/ADR-SOLVERCORE-2026-12-12.md` L179-180（DS oracle/
   Onshape live/FreeCAD 参考用例只能作为参考证据，须先登记采集状态；不得把未采集写成已对齐）。
9. **Gate 基线不变**（逐字，`docs/architecture/ADR-SOLVERCORE-2026-12-12.md` L12-14）：
   “G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、
   accepted=0；能力账本 full=0；v1 仍是产品默认写路径。”

**结论事实**：N-C1/N-201..204 未交付；无内核一致性 harness（无可跑基线）；DS oracle 覆盖/容差
open（P-02 OD#6）；map-harness 合成参考不能替代；无 native 执行证据。

---

## 4. harness 边界（硬规则）

1. **只调真实 native addon**：harness 的 native 路径必须加载并调用真实原生 addon（真实产物/真实
   握手）；不得用 mock、StandaloneDb、jsdom、合成参考模型或 `map-harness` 的输出证明 native 行为
   （registry Q-004 notes L6997；evidence template L23；scripts/map-harness/README.md L55-60）。
2. **exact-match 握手 + digest**：调用前必须完成运行时握手（核对接口版本与 opCount 精确匹配、
   握手导出存在且可读），并记录 `nativeAddonDigest`（addon SHA-256 + `interfaceVersion`/`opCount`
   + 握手结果）与 `kernelHandshake`（interfaceVersion/opCount/exact match/失败码）——字段语义对齐
   `docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md` L56、L90；握手机制参考 A0 matrix L43-45、
   L62-63、L134。**握手失败即 fail-closed、零 native op，并记录 `BLOCKED`/`FAIL`（不得记 PASS）。**
3. **未知/未授权 op fail-closed**：未知 op/未知能力/未授权 ACIS 能力必须拒绝且零 native op
   （A0 matrix L62-63、L79-82；KERNEL-BOUNDARIES L9-13、L45-52；ADR-FT-07 L33、L46）。
4. **不伪造**：不得伪造 digest、handshake 值、commit、evidenceId、runner 或签名（evidence template
   L6-7、L27-30、L216-218）。
5. **不改变 Gate/发布**：harness 设计不改变 G0/G1/G2/G3/Stage 1/Release/能力账本，不宣称 native
   ctest/2-39 全绿或 CI 可阻断。

---

## 5. harness 输入/输出记录字段（对齐 EVIDENCE-RECORD-TEMPLATE）

> 下列字段全部以 `docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md` L41-75（必填）、
> L78-92（条件/扩展）为准；当前**均为空/占位/未执行**，不得预填 `PASS`、commit、hash、digest 或
> evidenceId 对应证据（模板 L6-7）。

| 组 | 字段（按模板） | harness 用途 |
|---|---|---|
| 身份/归属 | `evidenceId`、`level`、`taskId`、`capabilityId`、`claim`、`repo`、`package` | 每条记录一个证据单元；`taskId` 记 Q-004/N-201..204 对应项 |
| 源码/契约身份 | `commitSha`、`worktreeDirty`、`dirtyEntries`、`bundleHash`、`freezeHashes`、`interfaceVersion` | 记录被测源码与冻结/契约身份；dirty 不得作为 supported 证据（模板 L52） |
| native 身份/握手 | `nativeAddonDigest`、`kernelHandshake` | addon SHA-256 + `interfaceVersion`/`opCount` + 握手结果/失败码（模板 L56、L90） |
| 环境/隔离 | `environment`、`composeProject`、`ports`、`volumes`、`seed`、`workers`、`isolation`、`networkPolicy` | E2/E3 须隔离栈（模板 L57-61、L70-71）；E2 不得用主栈 |
| 产物模式 | `artifactMode`（enabled/artifactCommit/artifactDigest/provenance） | 记录产物模式与 provenance；无产物须写 `n/a`（模板 L62） |
| 执行 | `commands`、`testIds`、`redTestIds`、`logs`、`screenshots`、`trace` | 逐字命令与用例 ID；红/跳过必须登记（模板 L63-66） |
| 结果/时间 | `result`（PASS/FAIL/BLOCKED）、`timestamp`、`expected`、`actual` | 仅由独立 runner 实际执行后填写；本文不预填 |
| 独立性与签收 | `runner`、`signer`、`limitations`、`reproduce`、`signature` | 执行者为 Q1/独立 runner，签收者为 QA/Q1；实现 Owner 不能自证（模板 L69、L211-214） |
| 边界/脱敏 | `publicPrivate`、`redaction`、`privateEvidenceRef`、`dataFixture` | 公共仓只写类别级/脱敏事实，不写私有源码路径/native 构建证据/密钥（模板 L31-33、L72-73） |
| 更正 | `supersedes` | append-only；旧记录保留（模板 L34-37、L83） |

**当前草稿契约** `results: []`：不登记任何运行结果；所有不变量 `status:"not-run"`。

---

## 6. 不变量清单（I-K1..I-K8；当前全部 not-run）

> 与 `docs/parity/kernel-conformance-harness.contract.draft.json` 的 `invariants[]` 一一对应。

| ID | 不变量（statement） | 检查（check） | 负例（negative） | 等级 | 状态 |
|---|---|---|---|---|---|
| **I-K1** | 只调真实 native addon；首次调用前完成 exact-match 握手并记录 addon digest | 核对加载的 addon 为真实产物、握手导出返回接口版本/opCount 与基线精确匹配、记录 `nativeAddonDigest`/`kernelHandshake` | 握手缺失/版本或 opCount 不匹配/导出抛错 → 零 native 调用，记 `BLOCKED`/`FAIL`（不得 PASS） | E1+E2（native） | not-run |
| **I-K2** | 未知/未授权 op 与能力一律 fail-closed 且零 native op | 请求未知 op id/未知能力/未授权 ACIS 能力时检查稳定错误码与 native 调用计数为零 | 未知 op、未知能力、`blocked-license`/`blocked-kernel` 负例；拒绝且零 native（A0 matrix L62-63、L79-82） | E1+E2（native） | not-run |
| **I-K3** | 只有 `USE`/已查清域与 op 计入统计 | 对每个域/op 记录 License/Disposition 与“是否已查清”；未查清/blocked 不计入 | blocked/未查清项不得被计为覆盖或通过（N-202 L2388、N-203 L2412、N-301 L2460） | E1 | not-run |
| **I-K4** | 每域/每 op 独立证据，组级 PASS 不替代逐项 | 每域（N-202）/每 op（N-203）各自 `evidenceId` 与最小断言，可独立复核 | 仅给组级汇总或 smoke 而无逐域/逐 op 证据 → 拒收（ADR-MAP-10 L209；decisions L110） | E1+E2（native） | not-run |
| **I-K5** | 容差/oracle 未定不得填数值 | 检查结果记录中容差/oracle 字段为未定/空直至 Owner/CCB 裁决（P-02 OD#6）；不得填未经批准的数值 | 无 oracle 覆盖/未定容差时填数值或判 PASS → 无效记录（N-201 L2364、N-202 L2388） | E0/E1 | not-run |
| **I-K6** | 实现者不自证：E2/E3 由 Q1 或独立 runner 执行，QA/Q1 签收 | 校验 `runner` 非实现 Owner、`signer` 为 QA/Q1；记录签收链 | 仅有实现者本地日志/截图 → 不构成 E2/E3 证据（evidence template L24-26、L211-214） | E2/E3 | not-run |
| **I-K7** | E1 不得替代 E2；mock/StandaloneDb/jsdom/合成参考/map-harness 不得证明 native | 检查 native 结论仅引用真实 addon 的 E2 证据，且不引用合成参考/StandaloneDb/jsdom/mock 结论 | 以 E1/StandaloneDb/jsdom/mock/map-harness/合成参考冒充 native 证据 → 拒收（evidence template L23；map-harness README L55-60；ADR-MAP-15 L1002-1003、L1099-1100） | E1+E2（native） | not-run |
| **I-K8** | 结果只记事实、红即红、append-only；不得伪造 digest/handshake/commit/签名 | 检查 `result` 仅 PASS/FAIL/BLOCKED、`redTestIds` 非空登记、`supersedes` 更正、digest/commit 与执行时点一致 | 预填 PASS、伪造 digest/handshake/evidenceId、事后补写 commit、隐藏红测试 → 无效记录（evidence template L6-7、L28-30、L34-37、L216-218） | E0/E1 | not-run |

---

## 7. 分域与 op 基线（草案；域清单未定义）

- **分域名称**：`SAT`、`OBJ`、`FACTS` 来自 registry N-202 标题
  （`SAT/OBJ/FACTS 分域 parity`，L2373）；N-202 验收为“每域报告”（L2383），notes 要求“只统计
  USE/已查清域”（L2388）。
- **公开树未定义具体域清单**：当前公开树没有 SAT/OBJ/FACTS 的逐域成员/边界定义；域划分与
  parity 定义待 N-C1/N-201..204 交付并经 CCB/ARB 确认，本文不臆造域成员。
- **PSBRep op conformance（分域）**：N-203 验收“每 op 证据”（L2407），notes“只统计 USE/已查清
  op”（L2412）；op 基线为 checked-in 的 **39 ops / interfaceVersion 2**（A0 matrix L40-41）与
  **116 SolidKernel exports**（L39）——这是源码基线，**不是**执行证据。
- **2/39 基线仅引用、不宣称全绿**：A0 matrix L6-8、L47-51 明确 2/39 不是发布产物或全链路验收，
  源码 ctest 为历史登记且本次未执行，下游 2/39 addon 重建回归未执行；harness 不得把源码基线
  当作执行结果，也不得据此宣称 native 全绿或 CI 可阻断。
- **SolverCore 基线不在此处**：SolverCore 的接口版本/opCount 为空（A0-SOLVERCORE register
  L128-133），不得用 BRep 2/39 冒充 SolverCore 基线（ADR-SOLVERCORE L219-221）。

---

## 8. 与 N-201..204、N-C1、A0 native 2/39 基线的关系

| 对象 | 状态/事实 | 与 Q-004 的关系 |
|---|---|---|
| N-C1（native 基础包/N-C1） | Q-004 notes 记“N-C1/N-201..204 未交付”（registry L6997） | 阻塞 Q-004；未交付 |
| N-201（DS oracle harness） | `listed`、gate `G7（未开始）`；验收“可跑基线样本”；DS oracle 覆盖/容差待 P-02 OD#6（registry L2348-2370） | Q-004 供 N-201；N-201 落“可跑基线样本”前须先有 harness 设计/实现与独立执行 |
| N-202（SAT/OBJ/FACTS 分域 parity） | `listed`、gate `G7（未开始）`；验收“每域报告”（registry L2372-2394） | Q-004 供 N-202；I-K3/I-K4 约束按域独立证据与 USE/已查清域统计 |
| N-203（PSBRep op conformance 分域） | `listed`、gate `G7（未开始）`；验收“每 op 证据”（registry L2396-2418） | Q-004 供 N-203；I-K4 约束逐 op 独立证据；op 基线引用 2/39（A0 matrix） |
| N-204（Native CI/ctest 门） | `listed`、gate `G7（未开始）`；验收“CI 可阻断”（registry L2420-2442） | Q-004 供 N-204；本文不宣称 CI 可阻断；是否阻断由后续门决定 |
| A0 native 2/39 基线 | checked-in 39 ops / interfaceVersion 2 / 116 exports；旧 2/38 被精确操作数握手拒绝；握手失败零 native（A0 matrix L39-49、L62-63） | harness 握手/digest 记录字段的来源之一；**基线≠执行证据**；不得宣称 2/39 全绿或已发布 |

---

## 9. 当前状态、阻塞与重开条件

- **当前状态**：harness 未建立、不可运行、未执行；`results: []`；所有不变量 `status:"not-run"`；
  `executed: false`；无任何 native 执行证据。
- **当前阻塞**（registry Q-004 notes L6997）：N-C1/N-201..204 未交付；无 SolverCore/SolverCore
  相关接口冻结；DS oracle 覆盖/容差待 P-02 OD#6（N-201 L2364、N-202 L2388）。
- **重开条件（草案；满足后才可建立/运行 harness，仍需 Owner/CCB/ARB 授权）**：
  - N-C1/N-201..204 交付具备可执行条件；
  - DS oracle 覆盖/容差策略由 P-02 OD#6 给出结论并登记；
  - 真实 native addon 可加载、握手基线明确（含 2/39 下游重建回归与 provenance 要求按 A0 matrix
    处理，不伪称已完成）；
  - 独立 runner 与隔离 E2 环境具备；
  - 重开不改变 Gate。

---

## 10. 不宣称清单

- 不宣称 harness 已建立、可运行、已有“可跑基线”或已执行/通过；不宣称 DS oracle 已建立、已覆盖
  或容差已定。
- 不宣称 N-201..204 或 N-C1 已交付；不宣称 CI 可阻断。
- 不宣称 native ctest/握手/2-39 全绿、native 能力已验证、ACIS 能力已授权或已发布；不宣称
  SolverCore 存在/实现。
- 不宣称用 mock/StandaloneDb/jsdom/合成参考/map-harness 证明 native。
- 不伪造 digest、handshake、commit、evidenceId、runner 或签名；不改变 Gate/Stage/Release/
  能力账本（full=0 不变）。
- 本文未修改产品代码/契约/测试/冻结记录；未运行任何构建/ctest/conformance/真栈/发布命令；
  未运行 git。

---

## 11. 关联任务与验收对照

| taskId | registry 验收/notes（逐字） | 本文对应章节 | 当前结论 |
|---|---|---|---|
| **Q-004** | 验收：`harness；DS oracle/分域一致性可跑基线`（L6992）；notes：`阻塞：N-C1/N-201..204 未交付；不得用 mock/StandaloneDb 证明 native。`（L6997）；`listed-blocked`（L6994） | §2 registry 依据；§4 边界；§5 记录字段；§6 I-K1..I-K8；§7 分域/基线；§8 关系；§9 状态/重开 | 设计/草案契约完成（E0）；**验收未达成**：harness 未建、未运行、无可跑基线；任务仍 `listed-blocked` |
| N-201 | 验收：`可跑基线样本`（L2359）；notes：`License/Disposition: USE；DS oracle 覆盖/容差待 P-02 OD#6`（L2364） | §8 关系；§6 I-K5 | 未交付；本文不提供可跑基线样本或容差数值 |
| N-202 | 验收：`每域报告`（L2383）；notes：`只统计 USE/已查清域；覆盖/容差待 P-02 OD#6`（L2388） | §6 I-K3/I-K4；§7 分域；§8 | 未交付；域清单未定义；无每域报告 |
| N-203 | 验收：`每 op 证据`（L2407）；notes：`只统计 USE/已查清 op`（L2412） | §6 I-K3/I-K4；§7 op 基线；§8 | 未交付；无每 op 证据 |
| N-204 | 验收：`CI 可阻断`（L2431） | §8 关系；§10 不宣称 | 未交付；不宣称 CI 可阻断 |
| Q-001（前置） | 验收：`策略；E0–E4 分层与反 jsdom/mock 规则`（L6920）；`listed`（L6922） | §5 字段对齐；§6 I-K6/I-K7 | 证据模板保持 Proposed（`docs/evidence/EVIDENCE-RECORD-TEMPLATE-2026-12-12.md` L3）；未作为证据产出 |
