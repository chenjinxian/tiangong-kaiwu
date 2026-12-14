# A0 GPL/LGPL/第三方发布与 on-prem 姿态（LGL-004）

> **状态：A0 工程侧登记（E0）；Legal 未确认；非授权 / 非法律意见。** 版本 **v0.1**（2026-12-14）。
> 本文件是工程侧姿态与问题清单，**不是**法律意见、**不是**许可结论、**不是**合规结论、**不是**发布证据；不构成对任何分发形态的许可确认。
> 日期：2026-12-14
> 槽位：A0
> 关联 taskId：**LGL-004**（GPL/LGPL/第三方发布与 on-prem 姿态）
> registry 状态：`listed-blocked`（Legal 未闭合；P-17=B 不发布）
> 证据等级：E0（治理工件）；未运行构建/测试/发布；未取得 Legal/Release 签收。
> 缩略引用：`registry` = `docs/superpowers/specs/phase1-task-registry.json`；`ADR-*` = `docs/architecture/` 下同名 ADR 文件；`EXCEPTIONS` = `docs/architecture/EXCEPTIONS.md`。

---

## 1. 事实基础（公开文档口径）

| 来源 | 事实 |
|---|---|
| `docs/DEVELOPMENT-RULES.md` P0-09 L99-105 | “ACIS 只使用授权范围（Modeler + Polyhedra）；STEP/healing 等未授权能力不得接线”；“libslvs（GPL-3.0-only）只允许纯云 SaaS 姿态；on-prem/客户端交付前必须替换为玄机约束求解器或取得合规方案”；“所有外部代码与资料必须有合法授权、可追溯来源和许可证记录”；执行“SBOM/许可清单 + 接口冻结 + 双后端一致性测试” |
| `docs/architecture/EXCEPTIONS.md` X-08 L17 | libslvs 为 GPL-3.0-only，当前仅纯云 SaaS 姿态；影响“on-prem/客户端交付红线”；退出“禁止打包进客户侧产物；SBOM/许可门；玄机约束求解器替换” |
| `docs/architecture/ADR-SOLVERCORE-2026-12-12.md` D-SC-04 L109-121 | 2D：PlaneGCS（LGPL-2.1-or-later，候选）、SolveSpace/libslvs（GPL-3.0-only，已有集成/性能参考、纯云姿态）；3D：OndselSolver（LGPL-2.1，基线候选）、Ansatz（MIT，待 Legal 确认）；自研为长期替换 |
| 同上 D-SC-05 L123-136 | P0-09/X-08 红线不变；禁止打包 libslvs 进 on-prem/客户侧；GPL/LGPL 产物不得静默进入发布物；SBOM/许可证清单/源 offer（如适用）必须可查；正式 release/on-prem 前必须另行 Legal/Release 复核（是否分发链接 GPL/LGPL 的二进制、LGPL 链接方式与义务、自研替换是否完成、商业兜底是否启用）；Ansatz/Wasm 分发形态属 Legal 问题 |
| 同上 D10（L42-44） | “过渡后端短期使用，当前规划不做 GPL/LGPL 商业授权门；开发/纯云阶段不对外分发含 GPL 的产物；正式发布/on-prem 前另行评估。该姿态是路线/排期姿态，不是许可结论，不豁免 P0-09 与 X-08。” |
| `docs/architecture/ADR-G2-06-native-constraint-solver.md` L95-101 | Slvs backend 只作为 SaaS-only GPL plugin；不得进入默认 package/on-prem 产物/Delivery root；含 `slvs.node` 的 artifact 需要 Legal/Release 处置，工程不能自行宣称合规 |
| `docs/architecture/ADR-FT-07-KERNEL-SOLVER-BOUNDARY-2026-12-12.md` L69-70 | 当前过渡：2D libslvs worker；PlaneGCS 未集成；libslvs GPL-3.0-only 仅纯云 SaaS；on-prem/客户端交付前替换/合规 |
| `docs/architecture/ADR-G0-19-supply-chain-sbom-license.md` D-E L64-69、D-H L84-88 | 维持“libslvs 仅纯云 SaaS”；on-prem/客户端/公开产物不得包含 `slvs.node`，除非取得合规方案并登记；公开/客户端产物含 `slvs.node` 且无合规方案属 stop-ship；外部分发需 Legal+Security+Release 书面批准 |
| `docs/operations/LINUX-MS-CONTAINER.md` L5-9、L188-196 | Linux 容器形态链接 GPLv3 libslvs（`slvs.node`）；N7/GPL stop-ship 仍有效：镜像不得推送、签名后作为发布物、分发；K8s 部署未授权；签名/SBOM 未生成 |
| `docs/RELEASE-CHECKLIST.md` L118-124 | 实验性 Linux 镜像链接 GPLv3 libslvs，N7 stop-ship；不得推送/分发，K8s 部署未授权 |

> 以上均为工程/文档口径，**不是 Legal 结论**；许可证名称、链接方式与技术事实可引用，义务与合规性必须以 Legal 书面结论为准。

---

## 2. 分发形态 × 后端 × 链接方式 × 义务 × 源 offer 矩阵

### 2.1 分发形态 × 后端

| 分发形态 | libslvs（GPL-3.0-only） | PlaneGCS（LGPL-2.1-or-later） | OndselSolver（LGPL-2.1） | Ansatz（MIT，待 Legal 确认） |
|---|---|---|---|---|
| **纯云 SaaS**（当前唯一姿态） | X-08 登记例外姿态：允许仅在云内使用；**不是许可结论**；正式 release 前仍需 Legal/Release 复核 | 未集成（候选）；如启用须先走后端 ADR/许可门 | 仅 test prototype；未集成 | 候选/观察；未接线 |
| **on-prem** | **红线**：禁止打包 `slvs.node`；须取得合规方案或替换为自研/可分发后端 | 未决；LGPL 链接/分发义务须 Legal 书面确认 | 未决；同上 | 未决 |
| **客户端（桌面/插件）** | **红线**：禁止打包进客户侧产物 | 未决 | 未决 | Wasm 产物分发形态未定（属 Legal 问题） |
| **公开预览 Pre-release** | 事实：`backend-20261214-r1a` 公开预览产物含 `slvs.node`，无合规方案登记；按 ADR-G0-19 D-E/D-H 记为**未闭合**（§5） | 不适用（未集成） | 不适用 | 不适用 |
| **气隙/私有部署** | 可作过渡形态（ADR-G0-19 方案 D），但**不豁免** GPL 义务与出口/许可审计 | 同上 | 同上 | 同上 |

### 2.2 链接方式与义务/源 offer 问题清单（待 Legal 书面结论）

| 后端 | 当前事实（链接/打包） | 待书面结论的问题项 | 状态 |
|---|---|---|---|
| libslvs / SolveSpace（GPL-3.0-only） | native Node addon `slvs.node`；当前已集成（backend 同步调用；规划为专用 worker 进程）；r1a 产物含 `slvs.node` | 分发含 GPL 组件的二进制时，通知/源码 offer/许可文本/打包边界/修改披露的适用性与范围；“纯云 SaaS”是否构成分发；容器镜像/客户端形态差异 | `not-confirmed` |
| PlaneGCS（LGPL-2.1-or-later） | 未集成 | 链接方式（静态/动态/进程隔离）对 LGPL 义务的影响；替换/重链接能力；通知与源 offer | `not-confirmed` |
| OndselSolver（LGPL-2.1） | 仅 test prototype | 同上；3D 装配后端启用前的分发形态 | `not-confirmed` |
| Ansatz（MIT，待 Legal 确认） | 候选/观察；Wasm/JS | Wasm 产物是否构成分发；随云/客户端分发的许可与通知 | `not-confirmed` |

### 2.3 红线与禁止打包清单

1. **on-prem/客户端红线**：不得打包 libslvs/`slvs.node`；交付前必须替换为玄机约束求解器或取得合规方案（P0-09；X-08）。
2. GPL/LGPL 产物不得**静默**进入任何发布物；SBOM/许可证清单/源 offer（如适用）必须可查（D-SC-05）。
3. Linux MS 容器形态（链接 GPLv3 `slvs.node`）**不得推送、不得签名后作为发布物、不得分发**；K8s 部署未授权（LINUX-MS-CONTAINER L5-9；RELEASE-CHECKLIST L118-124）。
4. 不得把“将替换”“内部试用”“供应商声明”当作当前合规依据（ADR-G0-19 §5.3 失败判据 9）。
5. 公开仓不得存放 libslvs 二进制、私有源码或构建证据；只登记公开可说明的结论与门禁（ADR-G0-19 D-E 4）。

---

## 3. 现状姿态：仅纯云 SaaS

1. 当前唯一登记姿态是“libslvs 仅纯云 SaaS”（X-08；P0-09）；该姿态是**登记例外**，不是许可合规结论。
2. 该姿态不适用于 on-prem/客户端/公开产物；一旦产出物含 `slvs.node` 并对外分发，按 ADR-G0-19 D-E/D-H 属**未闭合**。
3. 工程侧无自动 GPL artifact 扫描（release-gate/hygiene 无 GPL/slvs 规则，见 `A0-LGL-006-COMPLIANCE-EVIDENCE-RELEASE-GATE-REVIEW-2026-12-14.md`）；“不得打包”目前依赖政策与人工复核，不是自动门。
4. 求解器替换（玄机约束求解器）为长期退出路径；完成前不得宣称已合规（X-08 退出计划）。

---

## 4. D10 的定位与失效触发

- **D10 原文**（ADR-SOLVERCORE L42-44）：“过渡后端短期使用，当前规划不做 GPL/LGPL 商业授权门；开发/纯云阶段不对外分发含 GPL 的产物；正式发布/on-prem 前另行评估。该姿态是**路线/排期姿态，不是许可结论**，不豁免 P0-09 与 X-08。”
- 定位：D10 只调度“何时评估”，不改变任何许可义务；不得作为分发依据。
- **失效触发**（任一即需 Legal/Release 书面复核）：
  1. 正式发布（工业/生产）或发布等级变化；
  2. on-prem 部署形态；
  3. 客户端/客户侧产物分发；
  4. 新增 GPL/LGPL 后端或链接方式变化（静态/动态/进程隔离）；
  5. Legal 结论收紧或旧结论到期；
  6. 供应链事件（漏洞/撤回/许可争议）。
- D-SC-05 复核清单：是否分发链接 GPL/LGPL 的二进制；LGPL 链接方式与义务；自研替换是否完成；商业兜底是否启用（LGL-005）。

---

## 5. 事实登记：`backend-20261214-r1a`（只登记事实，不作法律判断）

| 事实 | 来源 |
|---|---|
| 发布记录自述：tag `backend-20261214-r1a` 作为 GitHub **Pre-release**，四镜像同 tag，非工业发布/非生产可用 | `docs/RELEASE-backend-20261214-r1a.md` L1-17 |
| 产物包含 `SPAAcisDs.dll` 与 `slvs.node`（求解器 sync+async probe 记录） | 同上 L45-51 |
| 未提供 SBOM、产物签名/attestation、release-manifest；未取得独立 QA 签收；1.92 回滚对不存在 | 同上 L89-97 |
| 发布记录要求能力账本 full=0；不得用于生产/合规/对外 SLA/安全承诺 | 同上 L1-6/L98-100 |

A0 口径：

1. 按 ADR-G0-19 D-E/D-H，该分发形态（公开/客户端产物含 `slvs.node` 且无登记合规方案）属 **stop-ship 未关闭**；本文只登记“未闭合”，**不**作“已违规”或“已合规”的法律判断。
2. 该事实与 registry `gateBaseline`“无 release”（registry L7）及 LGL-006“release 仍 blocked；无发布”（registry L8744）**并列登记，不裁决**（裁决口径见 LGL-006 §5）。
3. 该登记不改变 r1a 记录本身，也不改变任何 Gate/Release 结论。

---

## 6. Legal/Release 复核要求

正式发布/on-prem/客户端分发前，必须取得以下**书面**结论（不得以草案代替；不得以本文件代替）：

1. 分发形态清单（云/on-prem/客户端/预览）与各形态下的打包边界；
2. 每个 GPL/LGPL 后端的链接方式与义务判定（含 Wasm 是否构成分发）；
3. 通知/许可文本/源 offer 的适用性与执行方式；
4. 自研替换或商业兜底是否启用（联动 LGL-005）；
5. 出口/数据驻留与部署地域约束（与 ADR-G0-20（规划中，未立稿；见 `docs/architecture/ADR-G0-19-supply-chain-sbom-license.md:219` 的规划清单）及 D0-12（同文 `:191`）协同）。

签收角色：Legal（书面结论）、Release owner（发布形态与门禁）、Owner（业务/预算决策）。A0 只登记，不代替签收（`docs/dispatch/2026-12-14/SLOT-A0.md` §4）。

---

## 7. 不宣称清单

- 不宣称 GPL/LGPL 已合规、on-prem 已可用、客户端可打包 libslvs。
- 不宣称 D10 是许可结论或可豁免 P0-09/X-08。
- 不宣称 r1a 的 GPL/SBOM 问题已解决或已裁决。
- 不宣称已有 Legal/Release 签收或自动 GPL 扫描。
- 不宣称玄机约束求解器已可替换或已通过发布门。

---

## 8. 关联任务与验收对照（LGL-004；registry L8685-8707）

| 验收点（registry L8696） | 本文对应 | 当前结论 |
|---|---|---|
| 分发形态/链接方式/义务/源 offer 书面结论 | §2 矩阵 + §6 要求 | **未取得**（全部 `not-confirmed`） |
| on-prem/客户端红线 | §2.1 + §2.3 | 已登记（政策红线） |
| 正式发布前 Legal/Release 复核 | §4 + §6 | 未执行/未签收 |
| D10 不是许可结论 | §4 | 已明确 |
| notes：法务姿态用 STF-002 量级；P-17=B 不发布（registry L8701） | §2/§6（预算量级只引用 STF-002，不写价格） | 已登记；不涉及采购承诺 |
