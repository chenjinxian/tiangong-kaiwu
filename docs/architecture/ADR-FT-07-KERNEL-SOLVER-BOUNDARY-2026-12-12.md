# ADR-FT-07：几何内核与求解器边界（冻结包）

> **状态：Conditionally Approved（2026-12-12；Owner/ARB/CCB signed by chenjinxian under X-39）/ Freeze Package。** 条件仍有效；实现授权、wire/schema 冻结与 release 均未发生。
>
> 本 ADR 冻结 SolidKernel/PSBRep/BRepCore/ACIS 的几何边界，以及 SolverCore 的 peer 模块、2D/3D 接口、过渡后端和许可/能力门。**不是 ARB/CCB 签字、不是接口冻结、不是实现授权、不是许可结论。**
>
> 关联：P0-02/P0-08/P0-09、`ADR-SOLVERCORE-2026-12-12.md`、`ADR-G2-06`、`MODULE-TECHNICAL-ROUTES-2026-12-12.md` §M02/§M03、`MODULE-TECHNICAL-ROUTES` §M02 当前 native 基线。

---

## 1. 背景

- native 源码基线：116 SolidKernel exports / 39 PSBRep ops / interface v2；BRepCore 是唯一 ACIS 接触层；ACIS 授权仅 Modeler+Polyhedra。
- 当前没有 body ID/body set/output port；face/edge 持久拓扑，vertex 仅派生；多输出由平台组合；Thicken/DeleteFaces 等被 capability gate。
- `imodel-native` 没有 SolverCore/原生求解器；2D 实际在 backend libslvs/worker；PlaneGCS/OndselSolver 只有候选名；3D Mate 仅 test prototype。
- 这些不是实现进度问题，而是接口/边界必须先冻结，否则上层特征树/端口/版本会反复改。

---

## 2. 决策

### D-FT07-01 几何内核唯一边界

```text
FeatureEvaluator
  -> SolidKernel.h / PSBRep facade
  -> BRepCore ACIS bridge
  -> ACIS Modeler + Polyhedra
```

- BRepCore 是唯一 ACIS 接触层；应用层/特征层不得直接调用 ACIS。
- PSBRep 只依赖 BRepCore；addon 只做传输/握手；不得绕过 facade。
- 未授权 ACIS 模块（InterOp/STEP/IGES/healing 等）在入口 fail-closed；`ThickenSheet`/`DeleteFaces` 按能力台账拒绝。
- ACIS 能力/许可台账与 capability gate 是冻结输入；SDK 头文件标签不等于授权。

### D-FT07-02 Native v3 输出契约

当前 v2 是单 target/`BentleyStatus`/无 body/output 身份。**本 ADR 冻结边界选择与 v2 兼容策略；native v3/SolverCore 的详细接口另立 ADR，并在该路径开工前冻结。** 第一闭环可先用当前 v2/2D；v3 目标（additive，需 ADR/版本 bump）至少提供：

- `KernelContext`/savepoint/cancel/budget/结构化诊断；
- `BodyId`/`BodySet`/per-output artifact/topology map；
- `created/modified/consumed/splitOf/lineage`；
- input `{bodyId,kind,persistentId,cardinality}`；resolve 0/>1 fail-closed；
- boolean keep-tools/consume-tools；split/disjoin 返回所有 lumps；
- `creatorOpId`/nodeId 映射（不得把 nodeId 当平台 featureId）；
- artifact tags/handshake/capability query；未知/未来 tag fail-closed。
- 版本/opCount/TS enum/manifest/ctest 同步；部署 addon 必须核对（2/38 vs 2/39）。

### D-FT07-03 拓扑/体身份归属

- native 返回 body 候选/句柄、拓扑候选/lineage；**跨 revision 的 body/bodySet/topology 身份由平台命名服务分配/持久化**。
- `TopologyRef.bodyId` 是平台身份；`cacheId`/`nodeId` 不是。
- vertex：native 持久化或平台显式 fallback；不得伪造三面 triple。
- split/merge/delete/copy/fork/import 的 lineage/tombstone 由平台记录；native 只提供候选证据。

### D-FT07-04 SolverCore peer 模块

```text
SketchService / AssemblyService
  -> SolverCore (ConstraintSolver/SketchSolver/MateSolver)
  -> PlaneGCS / SolveSpace / libslvs / OndselSolver adapters
  -> self-developed solver (long-term)
```

- SolverCore 与 BRepCore 同级 peer；只做求解/分析/诊断/版本/能力；不拥有文档/身份/history/undo/BOM/事务。
- 2D 与 3D 分域，不得用 2D 草图 solver 当 Mate solver。
- C ABI/opaque handle/structSize/version/error；solverInterfaceVersion/solverOpCount/backend ID/digest；append-only ops。
- 求解结果：status/DOF/residual/failed/redundant/conflict rank/solvedHash/diagnostics。
- 当前过渡：2D libslvs worker；3D Ondsel 候选；PlaneGCS 未集成；自研长期替换。不得宣称已有 SolverCore。
- libslvs GPL-3.0-only 仅纯云 SaaS；on-prem/客户端交付前替换/合规。

### D-FT07-05 求解输入/输出/缓存

- 求解输入：SketchDefinition/IR + tolerances/seed/units；输出 solved geometry + diagnostics；不写 design。
- 同一 designHash + solver identity + tolerances/seed 必须可复现；solved cache key 包含 solver/version/backend/tolerance。
- 求解在写事务外；设计 + 输出在第一闭环同逻辑命令；失败零写。
- 不得把 native `nodeId`/cacheId 当 solver 身份或 lineage。

### D-FT07-06 测试/证据

- E1 ctest/conformance/handshake/artifact tags/capability gates；
- E2 真栈 addon/op/拓扑/多输出/冷重开；
- 几何 oracle（体积/质心/bbox/拓扑计数）；solver 语料/差分/benchmark；
- 已知缺陷（B-spline cache、periodic seam、12-edge fillet、mass pathology）显式登记，不转为 supported；
- 交付 addon digest/provenance；artifact-mode 冒烟。

---

## 3. 冻结检查表

- [ ] ARB/CCB 会签；SolidKernel/PSBRep/BRepCore/ACIS 边界与 v2 兼容策略冻结。
- [ ] native v3/SolverCore 详细接口另立 ADR，并在该路径开工前冻结；不阻塞 Loop-L1。
- [ ] 平台 body/bodySet 身份与 native candidate 绑定规则冻结（FT-02）。
- [ ] SolverCore C ABI/2D/3D/版本/握手/诊断/替换判据在该路径开工前冻结。
- [ ] ACIS 能力/许可台账与 fail-closed 清单冻结。
- [ ] 部署 addon 2/38 vs 源码 2/39 的差异关闭/登记。
- [ ] 测试/证据/已知缺陷/artifact provenance 冻结。

## 4. 备选方案

- **应用层组合 body/pattern/hole 当 native 能力**：拒绝；只能作为 feature layer 组合，不能宣称 native op。
- **用 2D solver 做 Mate**：拒绝；自由度/刚体语义不同。
- **把 SolverCore 塞进 BRepCore**：拒绝；peer 模块、单一职责。
- **把 native cacheId/ nodeId 当平台身份**：拒绝；会话局部/调用者分配。
- **引入第二几何内核**：拒绝；违反单一内核/许可边界（第二内核另行 ADR）。

## 5. 影响与风险

- 影响 native 接口/交付、backend evaluator、feature tree ports/identity、version binding、AI tools。
- 最大风险：v3 接口改动会触发 native/backend/shared/web 全链版本 bump；必须一次冻结、分片实现。
- ACIS 许可/能力边界不可用应用层绕过；No-Go 的 op 必须 fail-closed。

## 6. 不宣称

本 ADR 不是批准/冻结/实现/证据/许可结论/发布；不宣称 native v3、SolverCore、PlaneGCS/Ondsel 已实现或已授权；不改变 v1 默认/Gate/Release。
