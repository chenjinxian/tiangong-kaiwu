# ADR-SOLVERCORE：imodel-native SolverCore 2D/3D 约束求解模块

> **状态：Owner Approved / 未实现（原文 Draft / Proposed；2026-12-12 Owner 批准）。**
>
> **Owner 批准（2026-12-12，指令“全部批准”）；CCB/ARB 独立会签/冻结/证据仍按各自门执行；未实现、未验证。**
>
> 原文（Draft / Proposed）声明保留：本文是架构决策草案，**不是接口冻结、
> 不是实现授权、不是许可结论**。ARB 未会签；CCB 未受理；G2 未冻结；无实现、
> 无 native 基线、无真栈证据、无 release。Owner 批准只覆盖 ADR 文档/方向；
> 任何实现开工仍须 AIRR 批准、X-006 例外/范围登记与 CCB/ARB 流程。
>
> **Gate 基线（精确，2026-12-12）**：**G0 NO-GO、G1 formal 0/15、G2 未冻结、
> G3 未开始、Stage 1 未启动、无 release；W0 reviewed=5、accepted=0；能力账本
> full=0；v1 仍是产品默认写路径。** 本文不改变上述任何结论。
>
> 关联输入：`docs/superpowers/specs/2026-12-11-project-replan-design.md`
> §3.11/附录 D、`2026-12-11-p03-n-solver-plan.md`、WBS NS-001..NS-012、
> `2026-12-11-p01-x-interface-plan.md`（X-006：G1 v0 / G2 v1）、
> `ADR-G2-06-native-constraint-solver.md`（Proposed）、`ADR-MAP-05`（Draft）、
> `ADR-MAP-12`（Draft）、`ADR-G0-08`、`ADR-G0-19`、`docs/DEVELOPMENT-RULES.md`
> P0-04/P0-08/P0-09、`INTERFACE-FREEZE-MATRIX.md`、`EXCEPTIONS.md` X-08。
>
> 公共仓边界：本文只使用公开、脱敏事实；不包含私有源码、私有路径、native
> 构建证据、密钥或客户数据。

---

## 1. 背景与当前事实

1. **现状是混合开源后端，不是统一求解模块。**
   - 2D 草图求解当前混合 SolveSpace/libslvs（GPL-3.0-only）与 PlaneGCS
     （LGPL-2.1-or-later）；libslvs 为已有集成，PlaneGCS 为候选/基线。
   - 3D Mate/装配求解当前以 OndselSolver（LGPL-2.1）为主后端候选；
     Ansatz（MIT，v0.3.0，Wasm/JS）为候选/观察；SolveSpace 3D 仅原型参考。
   - 上层没有统一、版本化、可握手的 SolverCore 接口；求解器边界、版本、
     能力、失败语义、交付与 provenance 未冻结。
2. **目标方向已由 Owner 2026-12-11 记录（D9/D10）。**
   - 2D/3D 约束求解最终自研；按 BRepCore 模式在 imodel-native 内单独建设
     **SolverCore**，提供完整 2D/3D 求解计算接口。
   - 当前阶段底层混合 SolveSpace/libslvs、PlaneGCS、OndselSolver 作为过渡
     后端；自研求解器后续在同一接口下替换。
   - **D10 许可姿态**：过渡后端短期使用，当前规划不做 GPL/LGPL 商业授权门；
     开发/纯云阶段不对外分发含 GPL 的产物；正式发布/on-prem 前另行评估。
     该姿态是**路线/排期姿态，不是许可结论**，不豁免 P0-09 与 X-08。
3. **BRepCore 模式的含义**（本 ADR 的类比边界）：
   - 独立原生子系统、公共 C ABI、checked-in 版本/op 基线、运行时 exact-match
     握手、ctest/conformance、单一 canonical native、交付物带 digest/provenance。
   - SolverCore 与 BRepCore 是**同级 peer 模块**：几何内核与约束求解语义不得
     混装；SolverCore 不得成为第二套几何内核，BRepCore 不得承担草图/Mate 语义。
4. **当前没有 SolverCore。** 无 `ConstraintSolver.h`/`SketchSolver.h`/
   `MateSolver.h`、无 native op 基线、无版本握手、无 2D/3D conformance 报告、
   无 backend adapter 交付、无 backend 消费证据。现有 v1 草图求解路径仍在，
   但不在本文定义的 SolverCore 接口下。
5. **ADR 谱系事实**：`ADR-G2-06`（Proposed，2026-11-30）已记录“独立原生约束
   求解子系统、C ABI、owner thread/有界队列、solved cache envelope、
   Slvs SaaS-only、玄机约束求解器 未来 backend”的边界。本 ADR 是在 2D/3D 统一接口
   与 SolverCore 模块化方向上的**扩展/收口草案**；在 ARB 明确合并/取代前，
   `ADR-G2-06` 仍是已记录的 native solver 边界文本，本 ADR 不自动取代它。

---

## 2. 决策（提议，待 ARB）

> 以下均为**提议决策**，不是批准文本；编号仅用于评审引用。

### D-SC-01 模块归属与边界

- SolverCore 是 imodel-native 内的**一等原生子系统**，与 BRepCore 同级、
  独立构建与测试。
- SolverCore **只做计算**：求解、分析（DOF/冗余/冲突）、诊断、版本/能力查询。
- SolverCore **不拥有**草图/装配文档、身份（`SketchId`/`OccurrenceId`/
  `TopologyRef`）、历史/undo、BOM、配置、文档/版本/ACL、事务与持久化。
  这些继续在 backend/platform 与 iModel/BIS。
- `ADR-G0-08` 的“装配树/Mate 不进 native”按“**数据模型不进 native**”
  解释；Mate 的**求解计算**作为独立 SolverCore 能力，需独立 ADR/例外登记。
- 2D 与 3D 是同一模块下的两个域接口，**不得**用 2D 草图求解器充当生产
  Mate 求解器（ADR-MAP-12）；3D 使用独立 solver-neutral 3D IR。

### D-SC-02 统一接口与域头文件

- 公共接口采用 **C ABI**（`structSize`/version/error，不暴露 C++ ABI、STL
  或异常）：
  - `ConstraintSolver.h`：通用生命周期、`solve`/`analyze`、版本/能力、
    取消/预算、错误与诊断；
  - `SketchSolver.h`：2D 实体/约束/尺寸/组/参数/区域后处理输入；
  - `MateSolver.h`：3D 刚体/标记/关节/Mate/grounded/变换。
- 上层只依赖 solver-neutral 类型；PlaneGCS/SolveSpace/OndselSolver/Ansatz
  类型不得泄漏到 shared/backend 业务层。
- backend 通过 NS-009 交付的 addon/API 消费 SolverCore；backend 不直接链接
  任一开源求解器库（现有直连属过渡实现，迁出计划见 §7）。

### D-SC-03 版本、op 协议、握手与能力门

- SolverCore 公共 API、op 协议、backend plugin ABI、backend 实现版本、
  语料版本、shared solver-neutral IR 版本是**不同版本域**，不得互相代理。
- op 表 **append-only**：op id 永不复用/重排/改义；删除的 op 保留为保留位；
  未知 op、未知字段、未知能力一律 fail-closed。
- native 二进制在首次求解前做运行时握手：`solverInterfaceVersion` +
  `solverOpCount` + `backendId` + build digest/provenance；不匹配即
  `solver/version-mismatch`，**零 native 求解调用**。不得用 TS/生成物基线
  冒充 native 运行时版本。
- 能力用显式 capability bits 声明；请求所需能力缺失即 fail-closed，不得
  静默降级到另一后端或另一 op。
- 细节见 `SOLVERCORE-INTERFACE-FREEZE-PROPOSAL-2026-12-12.md`（Proposed，
  非冻结）。

### D-SC-04 后端矩阵与选择

| 维度 | 过渡后端 | 许可（技术参考） | 本 ADR 定位 |
|---|---|---|---|
| 2D | PlaneGCS | LGPL-2.1-or-later | 2D 基线候选（NS-004） |
| 2D | SolveSpace/libslvs | GPL-3.0-only | 已有集成/性能参考（NS-003）；纯云姿态 |
| 3D | OndselSolver | LGPL-2.1 | 3D 装配基线候选（NS-005） |
| 3D | Ansatz | MIT（待 Legal 确认） | 3D 候选/差分（NS-006）；采用与否由 PoC/benchmark/Legal 决定 |
| 2D | 自研 | 自有 | 长期替换（NS-010） |
| 3D | 自研 | 自有 | 长期替换（NS-011） |

- 主后端由 NS-007/NS-008 语料、性能、稳定性、功能覆盖与许可复核共同决定；
  **本 ADR 不预先宣称任一后端已产品化或已胜出**。
- 2D/3D 可分别选主后端，但公共接口统一；多后端并行仅用于测试/差分/回退，
  不得形成两套产品语义。

### D-SC-05 许可与发布姿态

- 短期按 D10：不为过渡后端设置 GPL/LGPL 商业授权门；这是**规划姿态**。
- P0-09/X-08 红线不变：libslvs 仅纯云 SaaS 姿态；**禁止**打包进 on-prem/
  客户侧产物；GPL/LGPL 产物不得静默进入发布物；SBOM/许可证清单/源 offer
  （如适用）必须可查。
- 正式 release/on-prem 前必须另行 Legal/Release 复核：
  - 是否分发链接 GPL/LGPL 的二进制；
  - LGPL 链接方式与义务；
  - 自研替换是否完成；
  - 商业兜底（D-Cubed 3D DCM / Spatial CDS）是否启用。
- ANSATZ/Wasm 的许可与实际分发形态（Wasm 产物是否构成分发）属 Legal 问题，
  本 ADR 不作结论。

### D-SC-06 构建与交付

- canonical checkout + CMake/ctest；SolverCore 与 BRepCore 可共享构建基础设施，
  但 op 表/版本/握手/交付清单独立。
- 只保留一个 canonical native checkout；不得多份 native 并行（P0-08）。
- NS-009 交付必须包含：接口版本、op count、backend 标识、构建 digest、
  provenance、SBOM/许可清单、测试/语料版本；backend 只能消费通过握手与
  provenance 校验的交付物。
- 交付后用 artifact-mode 冒烟（E2）；不得用源码树行为冒充发布产物行为。

### D-SC-07 执行模型与失败域

- SolverCore 拥有 owner thread；求解调用串行或有界队列；不得多线程直接进入
  非线程安全的开源后端全局状态。
- 对已知会 abort/无取消能力的后端（如 libslvs 进程内风险，ADR-G2-06 记录
  22/33 probe abort），必须使用隔离 worker/进程边界；硬超时只能由进程 kill
  实现，不承诺进程内 in-flight hard cancel。
- 草图求解采用两阶段：solve-before-txn 生成 solved cache，再在 EditTxn/EDE
  中消费预计算解；EDE 不得同步 await solver，也不得决定 dirty/undo。
- 超时、取消、崩溃、非有限值、后端不可用都必须结构化回执；失败不得产生
  半提交或伪造成功。

### D-SC-08 solved state 是派生缓存

- solved 坐标/诊断必须带 envelope key：`paramsHash`、`paramsVersion`、
  `solverId`、`solverVersion`、`solverInterfaceVersion`、`backendId`、
  `tolerance`、`seed`、`revision`。
- key 变化、未知高版本、legacy/缺失版本、冲突 solve、solver 不可用：
  强制重解或 fail-closed；不得复用 stale 解，不得把 last-healthy 当 current。
- 产品当前把 solved 坐标放在 sketch `params` 内且无版本/hash；该迁移是
  独立工作，本 ADR 不宣称已集成、不授权数据迁移。

### D-SC-09 测试与基准

- 每个后端必须有 conformance + 语料 + 差分证据；E1 ctest/conformance 与
  E2 真实后端按 P-12 执行；E2/E3 由 Q1/独立 runner 执行，实现 Owner 不能自证。
- 2D 语料（NS-007）：实体/约束/尺寸/表达式/DOF/冗余/冲突/退化/奇异/
  确定性/性能/规模。
- 3D 语料（NS-008）：10 类 Mate + 4 类 Relations/连接器/grounded/收敛/
  多解/闭环/性能/失败回滚。
- 差分：开源 vs 自研（NS-012）在同一输入上比较状态/DOF/诊断/解/迭代/时间；
  未达标不得替换。
- DS oracle/Onshape live/FreeCAD 参考用例只能作为参考证据，须先登记采集状态；
  不得把未采集写成已对齐。

### D-SC-10 迁移与回滚

- 迁移分三步：接口/适配器（不动产品默认）→ 影子/差分（shadow）→ 产品切换
  （enforce，需独立 HITL/CCB/Gate）。
- 迁移期间保留现有 v1 求解路径；SolverCore 与现有路径双跑/差分，默认 off。
- 回滚方式：关闭 SolverCore 开关、切回既有后端/既有路径、回退 native 交付
  版本与 solved cache；不需要 schema 回滚（本 ADR 不改变 schema）。
- 任何 solved cache 迁移必须另立迁移 ADR/CCB，带旧 fixture、dry-run、幂等、
  校验和、失败零写与回滚。

---

## 3. 备选方案比较

| 方案 | 结论（提议） | 理由 |
|---|---|---|
| 继续 TS/node-gyp JSON 同步求解器 | 拒绝为工业路径 | 无 C ABI/队列/隔离/版本握手/取消；GPL 进程内；不可审计（ADR-G2-06 已记录） |
| 求解器放进 BRepCore/PSBRepGeometry | 拒绝 | 混淆几何与约束语义，破坏 peer 边界与许可分层 |
| 只保留单一开源后端，不做 SolverCore | 拒绝 | 许可/稳定性/可替换性不满足；后端锁定；无统一版本/能力/握手 |
| 只做自研、立即替换开源后端 | 拒绝为当前阶段 | 无算法/性能/覆盖/差分证据；风险不可控；与 D10 过渡策略冲突 |
| 在 shared/web 做 Wasm/JS 求解器 | 拒绝为主路径 | 性能/确定性/规模/线程/许可/与 native 架构不一致；Ansatz 仅候选观察 |
| 先只做 2D，3D 另行立项 | 部分接受为顺序，不接受 3D 被排除 | 2D 可先交付 NS-001..004/007；但 Owner 目标是 2D/3D 统一 SolverCore，3D 必须保留在同一接口下 |
| 商业 3D 求解器（D-Cubed/Spatial CDS）直接兜底 | 暂缓 | 许可采购决策；开源不达标时再评估；不与开源/自研路线冲突 |
| 独立 C ABI SolverCore + 可替换 backend + 自研长期替换 | **采用（提议）** | 与 BRepCore 模式一致；可隔离/可替换/可测试/许可可分层 |

---

## 4. 接口、版本与握手（高层）

- 公共头（提议）：
  - `ConstraintSolver.h`：`create/destroy`、`solve`、`analyze`、`version`、
    `capabilities`、`cancel`、`set_budget`；
  - `SketchSolver.h`：2D 实体/约束/尺寸/组/参数输入、2D 结果/诊断；
  - `MateSolver.h`：3D 刚体/标记/关节/Mate/grounded/变换输入、3D 结果/诊断。
- 结果必须包含：状态（solved/under/over/inconsistent/failed/cancelled）、
  残余 DOF、DOF 分解、冗余/冲突诊断、迭代数、残差、退化/奇异标记、
  稳定错误码与可归因的约束/实体 id。
- 握手在首次 API 调用前完成；失败零 native op；握手基线由 NS-001/NS-002
  建立后登记，**本 ADR 不填具体数字**（不得把 BRep 的 2/39 或其他模块基线
  当作 SolverCore 基线）。
- 版本/op/能力/错误码/DOF/确定性/append-only 细则见冻结提案（Proposed）。

---

## 5. 构建、交付与 backend 消费

1. NS-001/NS-002 接口与协议草案 → NS-003..006 适配器 → NS-007/008 语料 →
   NS-009 交付/握手/provenance → B-002/B-003 smoke → B-141/B-151b 域集成。
2. SolverCore 交付必须可被 backend 以“加载后握手 + 版本/能力查询 + 失败
   fail-closed”的方式消费；不得以源码 include、全局单例或 TS 侧伪基线替代。
3. 发布/产物模式：artifact-mode 冒烟（E2）；GPL/LGPL 扫描；SBOM；
   单一 canonical native；不得在公共仓写入 native 构建证据。
4. 许可交付矩阵：
   - 纯云 SaaS：可含按 P0-09/X-08 允许的 GPL 后端（需 Legal/Release 复核）；
   - on-prem/客户侧：不得打包 libslvs；GPL/LGPL 义务需 Legal 结论；
   - 自研/可分发目标：不依赖 GPL/LGPL 后端。
5. 以上均未实现；不宣称已有交付物、握手或 provenance。

---

## 6. 测试、基准与证据

| 层 | 计划证据（待执行） |
|---|---|
| E1 接口/组件 | NS-001/002：头文件/ABI/错误码/op 协议/版本/能力/握手；未知 op/版本/能力负例 |
| E1 2D conformance | NS-003/004/007：实体/约束/尺寸/表达式/DOF/冗余/冲突/退化/奇异/确定性 |
| E1 3D conformance | NS-005/006/008：10 类 Mate/4 类 Relations/连接器/grounded/收敛/多解/闭环/失败 |
| E2 真实后端 | 真实 addon/隔离 worker；握手 exact-match；崩溃/超时/取消/重启回执 |
| 差分 | NS-012：开源 vs 自研；状态/DOF/诊断/解/迭代/时间/内存 |
| 性能 | NS-007/008 benchmark：规模/迭代/时间/内存/确定性；门槛由 P-16/CCB 定 |
| 真栈 | 草图→求解→提交→undo→保存/重开→冷重建；装配→Mate→求解→重开 |
| 许可/交付 | SBOM/许可扫描/provenance/artifact-mode；release/on-prem 另行 Legal |

- E2/E3 必须由独立 runner 执行并由 QA 签收；实现 Owner 自证无效（P-12）。
- 本 ADR **未运行任何测试/构建/ctest/真栈/发布命令**；上表是计划条件，
  不是已执行证据。

---

## 7. 迁移与回滚

- 阶段 0（当前）：仅接口/ADR/冻结提案；不改产品默认；v1 路径不变。
- 阶段 1：SolverCore 接口 + 适配器 + conformance；默认 off；backend 不切换。
- 阶段 2：shadow/双跑；记录差异与性能；仍不改产品默认。
- 阶段 3：enforce 切换需独立 AIRR/CCB/ARB/Gate 与 HITL；先草图 2D，后装配 3D。
- 回滚：
  - 关闭 SolverCore/后端开关，回到既有 v1 路径；
  - 回退 native 交付版本与握手基线；
  - 使 solved cache 失效并重解；
  - 不涉及 schema 迁移（本 ADR 不改变 schema）；
  - 不删除旧后端/旧路径，直到自研达标且迁移/回滚证据完成。
- 迁移窗口/兼容矩阵：过渡后端与自研后端同接口；旧客户端/旧文档不受影响；
  任何 solved cache 字段/语义变化另立迁移 ADR。

---

## 8. 风险

| 风险 | 影响 | 缓解（提议） |
|---|---|---|
| GPL/LGPL 许可与分发义务 | on-prem/release 红线；SBOM/源 offer | D10 仅短期姿态；P0-09/X-08 不豁免；release/on-prem Legal 复核；自研替换 |
| 3D 开源后端鲁棒性/性能（180° flip、闭环、大装配） | Mate 不可用/不可扩展 | NS-008 语料/benchmark；商业兜底评估；失败可诊断；不宣称已达标 |
| 多解/初值/确定性 | 结果不可复现/不可回归 | 固定初值/顺序/容差/seed；多解策略显式；确定性/差分语料 |
| libslvs 进程内 abort/全局状态 | 服务崩溃 | 隔离 worker/进程边界；有界队列；不承诺进程内硬超时 |
| native ABI/版本/op 维护 | 上游漂移/交付不一致 | append-only；exact-match 握手；ctest；单一 canonical native；provenance |
| 第二套求解路径/语义 | 双事实源/不可审计 | SolverCore 唯一入口；backend 不直连后端库；失败 fail-closed |
| solved cache 陈旧 | 旧解冒充 current | envelope key；stale 检测；强制重解；不迁移不宣称 |
| 自研 clean-room/许可 provenance | 派生作品风险 | 以开源为参考/基准的 clean-room 记录；Legal 评审；差分证据 |
| 范围蔓延（文档/身份/undo/BOM 进 native） | 破坏 iTwin/BIS 唯一底座 | 明确 compute-only 边界；数据模型留在 backend/platform |
| 无公开 benchmark 基线 | 无法选型/替换 | NS-007/008 自建语料；门槛由 P-16/CCB 定；未达标不切换 |
| 2D/3D 混用 | Mate 语义错误 | 2D/3D 分离；禁止 2D solver 充当 Mate solver |

---

## 9. 开放问题

1. SolverCore 与 `ADR-G2-06` 的最终关系：合并、取代还是并行？命名/路径
   （`ConstraintSolve/` vs `SolverCore/`）由 ARB 决定。
2. 2D 主后端（PlaneGCS vs SolveSpace/libslvs）与 3D 主后端
   （OndselSolver vs Ansatz）选择；Ansatz 是否采用由 benchmark/Legal 决定。
3. 自研求解器的算法路线、时间表、替换标准；与“玄机约束求解器”的命名/
   范围承接关系。
4. 2D/3D 是否共用一套 op id 空间，还是分域 op 表；版本域与握手基线。
5. API 类型是否复用 shared `sketch-ir` 概念，还是在 C ABI 重新定义并保持
   1:1 映射；跨语言生成方式。
6. 容差/确定性/多解/退化/奇异的 canonical 语义与诊断排序。
7. 执行模型：in-process owner thread vs 独立 worker；libslvs 是否永久隔离；
   取消/超时/重启策略。
8. 构建/交付与 BRepCore 的绑定程度；是否共享 ctest/CI/交付清单。
9. 许可最终姿态（release/on-prem）：GPL/LGPL 分发、LGPL 链接义务、
   Ansatz Wasm 分发、商业兜底采购。
10. 性能门槛/大装配规模；是否保留多后端并行作为产品回退。
11. solved cache envelope 迁移的时机/工具/回滚；是否纳入本阶段。
12. X-006 的 G1 v0/G2 v1 冻结点与 CCB/ARB 受理物；P0 例外登记形式。

---

## 10. 不宣称

- 本文在 2026-12-12 前为 Draft/Proposed；Owner 已于 2026-12-12 批准
  （Owner Approved / 未实现）。Owner 批准不是 ARB/CCB 会签、不是接口冻结、
  不是实现授权、不是许可结论、不是 release/产品启用。
- 不宣称 SolverCore 已存在、已实现、可调用、已接线、已交付或已握手；
  不宣称任何 2D/3D 后端已产品化、已达标或已替换。
- 不宣称 PlaneGCS/SolveSpace/libslvs/OndselSolver/Ansatz 的许可已清、
  已可分发或已适合 on-prem；D10 不改变 P0-09/X-08。
- 不宣称任何测试/ctest/conformance/benchmark/真栈/性能/发布结果；本文未运行
  任何命令。
- 不宣称改变 Gate/Stage/Release/能力账本/v1 产品默认；Gate 仍为
  **G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动、
  无 release；W0 reviewed=5、accepted=0；full=0；v1 仍是产品默认写路径**。
- 本文未修改产品代码/契约/测试/冻结记录；未 commit/push。

---

## 11. 依据（仓库相对路径）

- `docs/superpowers/specs/2026-12-11-project-replan-design.md`（§3.11、附录 C/D、D9/D10）
- `docs/superpowers/specs/2026-12-11-p03-n-solver-plan.md`
- `docs/superpowers/specs/2026-12-11-p01-x-interface-plan.md`（X-006）
- `docs/superpowers/specs/2026-12-11-work-breakdown-and-teams.md`（NS-001..012）
- `docs/superpowers/specs/2026-12-11-p05-b-sketch-plan.md`、`2026-12-11-p06-b-assembly-plan.md`、`2026-12-11-p14-c002-fine-task-plan.md`
- `docs/superpowers/specs/2026-12-11-p12-q-evidence-plan.md`
- `docs/architecture/ADR-G2-06-native-constraint-solver.md`（Proposed）
- `docs/architecture/ADR-MAP-05-sketch-domain-and-solver-neutral-contract-DRAFT.md`
- `docs/architecture/ADR-MAP-12-mate-3d-solver-and-assembly-boundary-DRAFT.md`
- `docs/architecture/ADR-G0-08-assembly-drawing-pdm.md`、`ADR-G0-19-supply-chain-sbom-license.md`
- `docs/architecture/INTERFACE-FREEZE-MATRIX.md`、`docs/architecture/EXCEPTIONS.md`（X-08）
- `docs/DEVELOPMENT-RULES.md`、根 `CLAUDE.md`
- 关联提案：`docs/architecture/SOLVERCORE-INTERFACE-FREEZE-PROPOSAL-2026-12-12.md`
  （Owner Approved / 未实现；原文 Proposed）

---

## 12. 签字块（Owner Approved；ARB/CCB/Legal 未签）

| 角色 | 结论 | 日期 | 备注 |
|---|---|---|---|
| 架构 Owner（项目 Owner） | Owner Approved | 2026-12-12 | 指令“全部批准”；原文 Draft/Proposed；不代 ARB/CCB/Legal 签字 |
| ARB | 未受理 | — | 与 ADR-G2-06 关系待裁 |
| CCB | 未受理 | — | 接口冻结提案另行受理 |
| Legal | 未评审 | — | D10 不是许可结论 |

*状态：Owner Approved / 未实现（原文 Draft / Proposed）；不构成 ARB/CCB 会签、
冻结、实现或许可结论；Gate 不变。*
