# ADR-G2-06：imodel-native 原生约束求解器边界与后端许可

> 状态：**Proposed under P1 route validation 2026-11-30；不是 ARB/法务签字、不是冻结、不是实现授权。**
> 日期：2026-11-30
> 关联：`ROUTE-VALIDATION-AND-CORRECTED-PLAN-2026-12.md` §2.7/§3.4/§3.6、
> `STAGE-0-DECISION-REGISTER-2026-12.md` D21/D23、`INDUSTRIAL-FEATURE-TREE-CONSTRAINT-SOLVER-2026-12.md`、
> `docs/architecture/ADR-G0-19-supply-chain-sbom-license.md`、`docs/architecture/EXCEPTIONS.md`。
> 影响面：imodel-native 新原生子系统、Node addon、modeling-server sketch solve、
> shared SketchSolve DTO、构建/包/SBOM/provenance、GPL/on-prem 发布。
> 本 ADR 只使用公开、脱敏事实；不包含私有源码、密钥或 native 构建证据。

---

## 1. 背景与当前事实

1. **当前集成是原型。** 求解器经 node-gyp `slvs.node`、JSON 字符串、同步
   libslvs 调用；TS 侧拥有 SLVS 常量/句柄/workplane/状态映射。它没有 C ABI 版本、
   owner thread、队列、取消、solved-cache 版本、后端抽象或进程隔离。
2. **libslvs 不可在进程内安全隔离。** N2 的 33 个探针中 22 个进程 abort
   （0xC0000409）；`Platform::FatalError` 直接 abort；global `SK`/`SYS` 非线程安全；
   无 cancel/deadline。进程边界是唯一可靠隔离。
3. **许可边界是硬约束。** libslvs 为 GPL-3.0-only；仅纯 SaaS 姿态可用。当前公开
   取用的 MS 产物仍含 `slvs.node`，且无 GPL notices/source offer/SBOM；这是
   **stop-ship**，不是“以后补 SBOM”。on-prem/客户端不得打包 libslvs。
4. **原生方向已由 spike 证明可行。** N1/N3/N5/N11 通过；N4 枚举契约通过：
   59 fixtures/417 checks（5/5 实体、19/19 约束）+ 47 conflict/redundant
   cases/152 checks，failed IDs 全一致；根因是 handle ≥0x4000 被 libslvs
   equation 编码过滤，已按 TS handle 布局修复。TS oracle 经 packaged
   `slvs.node`，native runner 直接 libslvs，修复后一致。N9 temp envelope 41/41；N10
   benchtop 有界队列 22/22+98/98；N8 隔离/watchdog prototype 通过。
   arbitrary geometry/independent solver/产品集成、生产 worker、产品读写迁移仍
   未证/不宣称。

## 2. 决策

### 2.1 独立原生子系统，不放入 BRepCore/PSBRepGeometry

在 imodel-native 建立一等原生子系统（设计路径）：

```text
iModelCore/ConstraintSolve/
  PublicAPI/ConstraintSolve/ConstraintSolve.h   C ABI (structSize/version/error)
  ConstraintSolveCore/                          validation/dispatch/lifecycle
  ConstraintSolveOwner/                         owner thread/queue/stats
  Backends/ISketchSolveBackend                  internal C++ interface
  Backends/StubBackend                          CI/conformance
  Backends/ShengMo                              static; on-prem candidate after N6
  Backends/SlvsPlugin                            separate GPL C-ABI plugin, SaaS-only
  Tests/                                        ctest/conformance
iModelJsNodeAddon/ConstraintSolve/              thin NAPI adapter
```

约束求解器与几何内核是 peer 子系统；不把 solver 塞进 BRepCore/PSBRepGeometry，
也不让 BRepCore 承担 sketch constraint 语义。

### 2.2 两个契约必须分离

- **公开 C ABI**：core↔NAPI/上层；带 `structSize`/`version`、错误码、确定性
  fail-closed；不得暴露 C++ ABI/STL/异常。
- **backend plugin ABI**：core↔动态 Slvs DLL；独立 C ABI、版本/内存/错误/取消；
  未知 ABI 拒绝。内部 C++ `ISketchSolveBackend` 不能作为独立 DLL ABI。
- ShengMo 可 static（内部 C++），只共享语义 conformance，不共享二进制 ABI；
  若要求运行时换 backend，ShengMo 也需 DLL。

### 2.3 执行模型

- core 拥有 owner thread；所有 solver 调用串行/有界队列；不允许多线程直接进入
  libslvs 全局状态。
- sketch solve 采用 **两阶段**：solve-before-txn 生成 solved cache，再在
  EditTxn/EDE 中消费预计算解；EDE 回调不得同步 await solver。
- 队列有界 admission/backpressure/queued deadline；**不承诺** in-process hard
  timeout/in-flight cancel；硬超时只能由隔离 worker 进程 kill 实现。
- Slvs 必须在专用 worker 进程中运行（单 owner thread/global libslvs 状态），
  不是 modeling-server 进程内；使用 Job Object、typed IPC、native control-thread
  heartbeat、重启退避/断路、结构化 crash/timeout receipt。
- **Slvs handle 约束**：libslvs 把 constraint handle 打包进 equation id
  `(handle << 16) | i`，bit30/31 会被 `hEquation::isFromConstraint()` 过滤；
  C ABI/plugin 必须把用户 constraint handle 限制在 `<0x4000`（或内部 remap），
  在入口 fail-closed 校验，aux/internal handle 也必须可归因。N4 已证边界：
  handle 16383 可见、16384 不可见；旧 runner 用 100000/950000/800000 导致
  `failed[]` 为空。
- 长期 on-prem/静态路径的候选是 ShengMo；在 N6 API/线程/确定性/19 约束/许可/
  构建/conformance 证据通过前，不得宣称 ShengMo 可用或默认。

### 2.4 solved state 是派生缓存

- solved 坐标/诊断必须带 envelope key：`paramsHash`、`paramsVersion`、
  `solverId`、`solverVersion`、`schemaVersion`、`tolerance`、`seed`、`revision`。
- 任何 key 变化、未知高版本、legacy/缺失版本、冲突 solve、solver 不可用：
  fail-closed 或强制重解；不得复用 stale 解，不得让 fresh diagnostics 搭配
  persisted geometry 冒充 current。
- 产品当前把 solved 坐标存在 sketch `params` 内，没有版本/hash；该迁移是
  Stage 1 工作，不能以 temp envelope 冒充已集成。

### 2.5 许可/构建/发布

- Slvs backend 只作为 SaaS-only GPL plugin；不得进入 `imodeljs.node`、默认
  package、on-prem 产物或 Delivery root。
- 构建必须 canonical checkout、版本化 C ABI/plugin ABI、ctest、SBOM/license
  scanner、artifact scan、provenance；GPL 不得静默混入。
- 当前含 `slvs.node` 的 artifact 需要 Legal/Release 处置；工程不能自行宣称合规。

## 3. 方案比较

| 方案 | 结论 | 原因 |
|---|---|---|
| 继续 TS/node-gyp JSON 同步求解器 | 拒绝为工业路径 | 无 ABI/队列/隔离/缓存版本；GPL 进程内；不可审计 |
| solver 放进 BRepCore/PSBRepGeometry | 拒绝 | 混淆几何与约束语义；破坏 peer 边界与许可分层 |
| 独立 C ABI core + thin NAPI + backend plugin | 采用 | N1/N5/N11 可行；可隔离/可替换/可测试；许可可分层 |
| 只用进程内 libslvs + 补丁 | 拒绝 | N2 仍 abort/无取消；无法保证 MS 不崩 |
| ShengMo 直接作为唯一实现，未证 | 拒绝 | N6 无 API/线程/确定性/覆盖/许可证据 |
| 进程隔离 + bounded queue + solved envelope | 采用 | N8/N9/N10 原型可行；失败可恢复、可预算 |

## 4. 后果

### 正面

- 内核/求解器可替换而不改上层：Slvs（SaaS）、ShengMo（N6 后 on-prem 候选）、stub。
- 失败域隔离：libslvs abort 不杀 modeling-server；请求有界、可重试、可观测。
- solved state 可版本化，避免“旧解冒充 current”；为冷开/undo/pull 提供依据。

### 负面/风险

- 原生子系统与 C/plugin ABI 是长期维护面；需要 canonical build/CI/SBOM/ctest。
- 进程隔离带来启动/IPC/内存/部署成本；需要 warm pool/配额/公平性。
- 枚举契约（59+47，含 failed-ID 归因）已过；但 arbitrary geometry/numeric
  fuzz、independent-solver parity、产品集成未证，不能宣称完整语义 parity/全契约。
- ShengMo API/许可/构建/一致性未知；GPL artifact 仍是 stop-ship。
- 两阶段 solve-before-txn 需要应用层重构，不能靠 EDE 同步回调绕过。

## 5. 证据

- N1（30/30，Node 20/22/24）、N3（24/24）、N5（98/98 MSVC/clang-cl）、
  N11（22/22）、N4 枚举契约（59/417 matrix + 47/152 conflict/redundant，
  failed IDs 全一致，max abs 3.33e-16/3.93e-16）、N9 temp envelope（41/41）、
  N10 benchtop（22/22 JS + 98/98 C）、N8 prototype（59/59 + 10/10）、N2
  in-process FAIL（22/33 abort）。
- Native manifest v2 与 N4 attribution manifest（枚举 scope；旧 matrix-only
  基线保留对照）存于仓外受控证据库 `stage0-20261201`；公开仓只保留计数与
  结论，不展开 native 附件、宿主路径或构建哈希。N7 artifact/SBOM/gate
  prototype 10/10 期望满足，但真实 artifact default/on-prem/SaaS 3/3 FAIL（GPL
  `slvs.node`、无 notice/source offer/SBOM）；非发布/合规证据。

## 6. 未决 owner/ARB/法务事项

- U8 solver 过约束/欠定/anchor/subelement/composite（N4 枚举契约已过）；
  U9 ABI/backend/GPL/ShengMo/async/process isolation；U12 当前 GPL artifact
  处置/SBOM/legal。
- 按 Owner 2026-12-01，N6 ShengMo 转未来 backend（未研发；当前 SolveSpace，
  未来自研），N7/GPL、N8 生产 worker、N9/N10 产品集成仍为 0b 未关项，不得
  延后到 Stage 1；N7/GPL 同时是 owner/legal/release 门禁；N4 枚举契约已关闭
  （arbitrary geometry/独立 solver 不宣称）。

## 7. 不宣称

- 不宣称 native solver 已可发布/ShengMo 可用/GPL 合规；
- 不宣称 arbitrary geometry/independent-solver/产品集成 parity 已证（枚举契约已过）；
- 不宣称 in-process hard timeout 或产品 solved-cache 已迁移；
- 不勾 G0/G1/G2/G3，不替代 owner/ARB/法务签字。
