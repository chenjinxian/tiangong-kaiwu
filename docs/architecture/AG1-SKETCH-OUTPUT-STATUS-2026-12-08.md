# AG1 SketchOutput 生产者状态（2026-12-08）

状态：**Fail-closed 生产者切片已实现（私有 modeling-server，默认 off），并已接入
v1.89 `applySketchEdit` 设计提交后的第二内部事务；隔离真栈 1.0.5 output/Region
（enforce）**PASS**；未产品启用、未发布、不勾 Gate/Stage。**

## 1. 已实现（默认 off）

- **Profile extraction**：point/line/circle/arc 确定性提取；精确面积（Green 定理）、
  共享 even-odd 嵌套/洞/岛、稳定 signature 顺序、稳定 fatal/partial 码、bounded sampling
  `sketch-region-extractor-v1`。
- **Region 身份**：`NamingService` `idKind:"sketchRegion"` 匹配/分配；signature matcher
  持久化在 `NamedRecord`；幂等零写复用、workspace/parent-sketch 隔离、无 area/index fallback。
  ledger 已支持该 kind，无 schema 变更。
- **输出记录值对象**：`SketchOutputRecordV1`、canonical `outputHash`、严格 pins/mirror/scope/
  solve/version 校验、大小上限、payload 提取（等待 `recordJson` schema）。
- **Producer**：`SKETCH_V2_OUTPUT_MODE=off|shadow|enforce`（默认 off；非法值 fail-closed）。
  design-first；输出为设计提交后的第二内部阶段；输出失败不回滚设计；重试幂等；
  shadow 计算/校验零写；enforce 仅在完整 `LubanCAD 1.0.5` schema 存在时写一条
  UniqueAspect，否则 `sketch/output-record-schema-unavailable` 零写。
- **RPC 接线（2026-12-08，默认 off）**：`applySketchEdit` 仅在设计提交成功后且
  `SKETCH_V2_OUTPUT_MODE` 非 off 时调用 producer；producer 自己开启第二个内部
  EditTxn。输出失败/抛错只写 `rpc.applySketchEdit.output` 诊断，不改变已提交设计
  的成功结果、不新增公共 RPC 字段；`off` 不调用；`shadow` 零写；读路径
  (`getSketchDesign`) 永不生成。显式 1.0.5 目标仍由
  `SKETCH_OUTPUT_RECORD_V105_ENABLED`（或 `sketchOutputRecordV105`）门控。
- **1.0.5 schema（2026-12-08 已实现，默认 off）**：additive `outputRecordVersion`/
  `solvedHash`/`outputRevision`/`recordJson`；byte-canonical、8 MiB、unknown-key 拒绝、
  pin 列镜像；显式 `SKETCH_OUTPUT_RECORD_V105_ENABLED` 才目标 1.0.5；1.0.4→1.0.5
  迁移保留行 id/设计事实，回滚=迁移前副本。
- **消费门**：统一 `sketch/output-unavailable` reasons（invalid/not-solved/under/ineligible/
  scope/stale/solve-mismatch）；通过门后 `region-missing`/`region-ambiguous`/
  `region-signature-mismatch`；v2 行绝不回退 legacy `Sketch.params`。

## 2. 测试证据（2026-12-08）

- `tsc --noEmit`、定向 eslint：PASS（`FeatureRpcImpl.ts` /
  `FeatureRpcImpl.sketchV2.test.ts` / `SketchV2Rpc.ts` / `SketchOutputProducer.ts` /
  `SketchOutputMode.ts`）。
- RPC 接线后：`FeatureRpcImpl.sketchV2` **27/27**（新增 off/shadow/enforce、
  设计保留、producer 抛错、读路径零写、非 v2 target 不触发、1.0.4 fail-closed、
  1.0.5 单条 record/RegionId/重试幂等/冷开 及非法 mode 构造 fail-closed）；
  producer **27/27**、import isolation **2/2**、schema 1.0.5 **9/9**（合并定向
  38/38）。
- 全量 backend：**4201 passed / 1 expected fail / 24 skipped**（350 files，exit 0；
  2026-12-08 本次运行）。
- 共享顶点采用后：extractor 26/26、producer 27/27、6 suites 定向 89/89（历史时点）。
- 覆盖：golden/determinism、精确面积、洞/岛、open/self-intersect/degenerate/near-miss、
  region 幂等/跨 scope/重启、under/failed、off/shadow/enforce、零写、gate reasons、
  cache rebuild、读路径零写、设计保留、重试幂等；RPC 后提交触发/失败隔离/公共 DTO
  不变。
- 未跑：undo（标准 BriefcaseTxns）、fitSpline/conic、产品启用后的下游消费、native
  Linux/CI/release。
- **2026-12-08 真栈 OUTPUT 证据（PASS）**：隔离真栈 v1.89 `applySketchEdit` 现在在
  设计提交后（`SKETCH_V2_OUTPUT_MODE=enforce` + `SKETCH_OUTPUT_RECORD_V105_ENABLED=true`
  + `SKETCH_V2_SOLVER_MODE=worker`）由第二个内部事务写 `SketchOutputRecord`。MS
  ECSql 证明每次设计写恰一条 envelope、pins/`recordJson` 镜像、持久
  `lbid_` RegionId 与 Naming `sketchRegion` 记录；update 复用同一 RegionId、
  delete 写零 region 记录；stale/wrong-hash/cross-scope 零写（含 output 行）；
  push+整开重读记录不变；`outputEligible=false`（无约束草图 under-constrained）。
  Playwright `2 passed / 0 skipped / 0 unexpected / 0 flaky`（56.6 s），隔离项目
  `tksk2out-20261208b`，live 栈未触碰。见
  `AG1-SKETCH-OUTPUT-E2E-EVIDENCE-2026-12-08.md`（非 Gate/Stage/release）。

## 3. 阻断与所需决定

1. **Output record schema（已实现 1.0.5，默认 off）**：additive `recordJson`+pins 已落地，
   严格校验/迁移/回滚/大小上限完成；enforce 仍需显式 1.0.5 target 与 ARB/release 门。
2. **共享顶点身份（shared + private producer 已实现 2026-12-08）**：已修订 ADR-MAP-05
   §2.1.1 / ADR-MAP-15 §3.6 / ADR-MAP-21 D-21.13；shared parser 支持 `sharedOwners`
   与持久 ID chain assembly；私有 extractor 已采用同一身份权威。StandaloneDb 已验证：
   四线矩形、双半圆弧环、矩形+洞/岛（2 regions）在 explicit 1.0.5 + enforce 下生成
   输出/RegionId 并通过 gate；shadow 零写；legacy 单 owner 设计不变。
   **仍待**：产品 merge/join 编辑面 ADR、region tombstone/split/merge、
   outputRevision 存储、undo 集成。真栈 read/edit/output 路径已由
   `AG1-SKETCH-OUTPUT-E2E-EVIDENCE-2026-12-08.md` 覆盖（非 Gate/Stage/release）。
3. 其他 open：OD-SO-01/06/07、region tombstone/split/merge lineage、outputRevision 存储、
   fitSpline/conic 映射、undo 集成、产品启用/配对发布/Linux/CI。

## 4. 不宣称

- 不宣称 output producer 产品可用/默认启用、enforce 对所有 schema 可写、line/arc region
  已产品化、产品级真栈/性能/许可/release/Gate/Stage 已满足。隔离真栈 output PASS 仅是
  一次非 Gate/Stage 证据。SketchOutput 仍是可丢弃派生 cache；设计事实唯一。
