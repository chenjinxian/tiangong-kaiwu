# AG1 Assembly 原型状态（2026-12-08）

状态：**AG6 之前 prototype/test-only harness 已实现（私有 modeling-server，隔离模块）；
无产品 BIS/UI/RPC/FeatureService 接线；不勾 Gate/Stage、无 release。**

## 1. 范围

依据 Owner D-2026-12-07-03：维持 AG6 阶段门；AIRR 仅 prototype/test-only；身份只由
NamingService 分配；`reference-fastened` 仅测试；无产品 Mate UI/BIS。

## 2. 实现事实（`src/assemblyPrototype/`）

- `AssemblyNamingAuthority` 注入边界 + 确定性测试 double；occurrence/mate ID 不由 harness
  自行铸造；重复 ID fail-closed。
- rigid transform 组合/逆、connector frame 映射、translation/angle residual。
- 共享 `AssemblyOccurrenceDefinition`/`MateDefinition` 严格校验（scope、重复 mate、
  同 occurrence endpoint、connector scope/revision mismatch）。
- 确定性 reference Fastened solver：solved/overConstrained/underdetermined 分类；
  authored `localPlacement` 不被覆盖；solve 为派生投影；同一 key/输入顺序产生同一
  `solvedHash`。
- `MateAssemblySnapshot` 序列化/恢复：ID 保持、恢复不分配新 ID、`lastSolve` 不序列化。
- 结构测试禁止模块内 iTwin/BIS/FS/process/randomness/clock/network 使用；全部 in-memory。
- 证据：19/19 定向；全量 backend 4137 passed / 1 expected fail / 24 skipped；
  tsc/eslint clean。

## 3. 仍待（真实 AG6 slice 前）

1. NamingService 增加 assembly/occurrence/mate idKind 与事务内分配（schema 评审）。
2. `LubanAssembly` BIS/aspects/StandaloneDb 持久化、receipt、冷开、迁移/回滚。
3. CommandEnvelope/journal/receipt 与 undo group（AIRR C03/H06/H07/OD-13/OD-16）。
4. RPC 面、typed Assembly tab/UI、connector 选择/装饰、产品 Mate UI 门。
5. 产品级 3D solver（本轮仅纯 TS reference aligner；无 worker/crash isolation/性能声明）。
6. 子装配、删除/undo、其他 mate 类型、关系、offset/limit、BOM 均未做。

## 4. 不宣称

不宣称产品装配能力、UI、RPC、BIS/SQL 持久化、产品 3D solver、Gate/Stage/release。
AIRR 仍为 prototype/test-only；G0 NO-GO、G1 0/15、Stage 1 未启动。
