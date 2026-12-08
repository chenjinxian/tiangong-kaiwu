# AG1 SketchOutput 生产者状态（2026-12-08）

状态：**Fail-closed 生产者切片已实现（私有 modeling-server，默认 off）；enforce 写入被
schema ADR 阻断；line/arc 多实体闭环被共享顶点身份阻断；未产品启用、未发布、不勾 Gate/Stage。**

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
  shadow 计算/校验零写；enforce 当前以 `sketch/output-record-schema-unavailable` 零写停止。
- **消费门**：统一 `sketch/output-unavailable` reasons（invalid/not-solved/under/ineligible/
  scope/stale/solve-mismatch）；通过门后 `region-missing`/`region-ambiguous`/
  `region-signature-mismatch`；v2 行绝不回退 legacy `Sketch.params`。

## 2. 测试证据（2026-12-08）

- `tsc --noEmit`、定向 eslint：PASS。
- 新套件 55 passed + 1 skipped（shared-vertex golden 显式 skip，未伪造）；
  定向 7 files **65 passed + 1 skipped**。
- 全量 backend：**335 files passed | 1 skipped；3982 passed | 1 expected fail |
  25 skipped（4008）**，无 flake。
- 覆盖：golden/determinism、精确面积、洞/岛、open/self-intersect/degenerate/near-miss、
  region 幂等/跨 scope/重启、under/failed、off/shadow/enforce、零写、gate reasons、
  cache rebuild、读路径零写、设计保留、重试幂等。
- 未跑：undo（标准 BriefcaseTxns）、真栈/e2e、RPC/Web/native。

## 3. 阻断与所需决定

1. **Output record schema（阻断 enforce）**：shipped 1.0.4 `SketchOutputRecord` 只有
   outputId/sketchId/sketchRevision/designHash/outputEligible/outputHash/extractorVersion/
   artifactLocator/createdAt，无法存 approved envelope（embedded SketchOutput、solvedHash、
   outputRevision、producer version、tolerance/unit pin、extraction state）。需要 additive
   1.0.5 schema ADR（推荐 `recordJson` + pins）与 migration/rollback、payload version/
   unknown-key policy、大小上限；不得复用 `artifactLocator`。
2. **共享顶点身份（阻断 line/arc 多实体闭环）**：v2 设计每个顶点仅一个 `ownerEntityId`，
   parser 拒绝跨实体 ownership；四条线组成的矩形无法按持久身份闭合。需要 ADR-MAP-05/15/21
   修订（共享/合并顶点身份或明确的 coincidence 闭环规则），否则仅 inherently closed circles
   能生成端到端 region。
3. 其他 open：OD-SO-01/06/07、region tombstone/split/merge lineage、outputRevision 存储、
   fitSpline/conic 映射、undo 集成、真栈。

## 4. 不宣称

- 不宣称 output producer 产品可用、enforce 可写、line/arc region 已工作、真栈/性能/许可/
  release/Gate/Stage 已满足。SketchOutput 仍是可丢弃派生 cache；设计事实唯一。
