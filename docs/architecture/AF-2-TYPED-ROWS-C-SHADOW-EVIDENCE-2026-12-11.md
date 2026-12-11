# AF-2 Typed Rows C Shadow 测量证据（2026-12-11）

> **状态：C 测量记录（两轮完成；类别级报告值；非产品证据、非 AIRR 批准、
> 非接口冻结、非 typed rows 启用）。**
> 首轮 5 个夹具（无 feature 行）后，已完成 test-only feature-rich 复测：
> **8 个夹具 / 16 checks / 0 failures / zeroWriteAll=true**。
>
> **Owner 决策（2026-12-11）**：Owner 已批准 AIRR D-TR-1..10
> 并授权 B-lite default-off（见
> [`AF-2-BLITE-OWNER-DECISION-2026-12-11.md`](./AF-2-BLITE-OWNER-DECISION-2026-12-11.md)）；
> 本文件仍只记录 C 测量，不宣称 B-lite 实现/启用。
>
> 依据：[`AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md`](./AIRR-AF-2-TYPED-CANONICAL-ROWS-2026-12-11.md)
> （Proposed；C shadow 测量获 Owner 指令；B-lite 由 Owner 2026-12-11 另行
> 批准 default-off，见 AF-2-BLITE-OWNER-DECISION）。
> 私有 backend 只读测量，test-only、默认 off、零 schema/迁移/写；公共仓
> 不可独立复现，以下只写类别级结果，不写私有路径/源码/端口/密钥。
>
> Gate 不变：**G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1
> 未启动、无 release；W0 reviewed=5、accepted=0；能力账本 full=0；v1
> 仍是产品默认写路径。** 未 commit/push/publish。

---

## 1. 测量结论（摘要）

- **verdict：MEASUREMENT_COMPLETE（10 checks / 0 failures）**；但可用夹具
  **没有任何 feature 行**，因此 feature 侧覆盖率（featureInstanceId/
  outputs/ports/feature→sketch 输入边）**不可测**，未用 0 行伪造覆盖率。
- 含草图的 W3 合成 1.0.5 B 种子：4 个 sketch 行，**4/4 无
  `featureInstanceId`/`stableId` owner**；仅 1/4 有 v2 `sketchId`、1/4 有
  Naming sketch 记录；feature/plane/variable 行均为 0。
- **orderKey**：含草图夹具存在重复值，唯一全序 **false**；feature-only 为
  0 行（vacuous true，不计为覆盖率）。阻塞类别 `ambiguous-order`。
- **outputs/ports**：0 行；现有 shared 契约无法表达 sketch owner 或
  sketch 输出（原因类别 `sketch-owner-not-featureInstance`/
  `sketch-output-not-feature-port`）。
- **journal**：唯一有树的夹具可只读取得 CommandJournal head（seq=1、
  length=1），仅覆盖 1 个 internal sketch 事件；其余夹具为空 head；
  undone/discarded 的 fail-closed 仅为契约定义，未实测。
- **canonical base**：未发现候选 HistoryRow/HistoryTree/OrderedHistory
  持久类；仅 `orderKey`，无 `historyPosition`/`rowsHash`/revision 列；
  `persistedCanonicalHistoryBase=false`。
- **subreason 候选**：`missing-sketch-owner`、`ambiguous-order`、
  `no-canonical-projection`；feature/output 相关 subreason 待 feature-rich
  夹具。
- **零写**：5 个夹具全部通过——pending txn、txn id、undo/redo、changeset、
  EditTxn start/end、主文件 sha256 前后不变；未触发 rebuild/几何求值；
  未访问 Hub（Hub head N/A）。

### 1.1 Feature-rich 复测（test-only 合成夹具）

- 8 个夹具 / **16 checks / 0 failures / zeroWriteAll=true**；S1/S2/S3 为
  隔离合成 StandaloneDb，创建写入与只读零写阶段严格分离（S3 journal head
  6→7→8→9，含 updateVariables/undo/redo）。
- 聚合：tree 17 行 = feature-only 5 + plane 2 + sketch 10 + variable 2；
  output revisions 7；journal 19 行（command 16 / internal 1 / undo 1 /
  redo 1）。
- **身份覆盖**：feature/plane 的 `featureInstanceId` **0/7**；
  `stableId` **7/7**。sketch 的 v2 `sketchId` 仅 **1/10**（rich S1/S2/S3
  均为 v1）；Naming sketch 记录 1/10。
- **outputs/inputs**：7 条 output revision owner 全部是 Feature
  ECInstanceId（7/7），canonical `featureInstanceId` owner **0**；
  feature→sketch input 5 条全部指向 Sketch ECInstanceId（5/5），v2
  `sketchId` 0；`SketchOutputRecord` 0；`LubanCAD.FeaturePort` 类不存在。
- **order**：S1/S3 唯一全序 true；S2 因两草图同 `0.5` 为 false；W3 种子
  false。阻塞仍含 `ambiguous-order`。
- **canonical**：候选 HistoryRow/HistoryTree/OrderedHistory 持久类 0；
  `persistedCanonicalHistoryBase=false`。
- **阻塞类别**：`missing-feature-owner`、`missing-sketch-owner`、
  `ambiguous-order`、`output-owner-not-canonical`、
  `feature-sketch-input-legacy-only`、`no-canonical-projection`；
  `sketch-output-not-feature-port` 为契约级候选（0 行未实测）。
- **限制**：当前单输出 evaluator，无 dual-output 特征类型，多输出覆盖率
  不可测；rich 草图为 v1；S3 的 undo/redo 经 `updateVariables` 触发，未覆盖
  feature 插入 undo/redo；无 1.0.3 夹具；未观察到 undone/discarded journal
  行（fail-closed 仅契约级）。

## 2. 夹具概况（类别级）

| 夹具 | schema | tree 行 | feature | plane | sketch | variable |
|---|---|---|---|---|---|---|
| S1 feature-only（test-only 合成） | 1.0.5 | 5 | 2 | 1 | 2 | 1 |
| S2 重复 orderKey（test-only 合成） | 1.0.5 | 3 | 1 | 0 | 2 | 0 |
| S3 undo/redo（test-only 合成） | 1.0.5 | 5 | 2 | 1 | 2 | 1 |
| W3 合成 B 种子 | 1.0.5 | 4 | 0 | 0 | 4 | 0 |
| 公共 current | 1.0.2 | 0 | 0 | 0 | 0 | 0 |
| 公共 legacy | 1.0.1 | 0 | 0 | 0 | 0 | 0 |
| 公共 half-graph | 1.0.0 | 0 | 0 | 0 | 0 | 0 |
| 公共 A 几何 | 无 schema | 0 | 0 | 0 | 0 | 0 |

1.0.3 夹具不可用；S1/S2/S3 为 test-only 隔离合成夹具（StandaloneDb），
创建写入单独记录，未写产品/真实数据；其它夹具未创建/写入；未把 0 行当作
覆盖率。

## 3. 含义与下一步

- **C 测量证明**：即使 feature-rich 夹具，canonical 身份仍缺口明显
  （feature/plane `featureInstanceId` 0/7、output owner 0 canonical、
  sketch owner 0/10、order 可重复、无 canonical 持久行/base）；这支持
  AIRR 的“B-lite 持久投影”结论，但 **feature 身份解析是 B-lite 的首个
  设计前置**（读 Naming 账本？新分配？stableId 映射？），不能在未决前
  合成 canonical owner。
- **下一步**：写私有 BIS schema ADR，解决 feature/plane 的 canonical
  identity、output/input owner 映射、持久 historyPosition/revision/
  rowsHash、完整性判定与无回填策略；ADR 完成后按 Owner 2026-12-11 授权
  做 default-off 实现与 StandaloneDb/真栈证据；不得写产品数据、不得
  启用 typed rows。
- **B-lite**：Owner 2026-12-11 已批准 AIRR D-TR-1..10 并授权 default-off
  首切片（见 `AF-2-BLITE-OWNER-DECISION-2026-12-11.md`）；本文件仍只记录
  C 测量，不宣称 B-lite 实现/迁移/回填/产品接线。

## 4. 不宣称

- 不宣称 typed canonical rows/`deferredRows`/`legacyRows`/可计算 base
  已实现或可用。
- 不宣称 feature 身份/owner/port/journal 覆盖已满足 canonical 要求
  （feature/plane `featureInstanceId` 0/7、sketch owner 0/10、output owner
  非 canonical 仍存在）；不宣称 B-lite 设计已冻结。
- 不宣称私有 backend 可由公共仓独立复现；本文件只记录类别级报告值。
- 不宣称本文件构成 CCB/ARB 签收；1.91 签署另见
  `CCB-20261211-001-DECISION-RECORD-2026-12-11.md`；不宣称 1.91 正式冻结、
  发布或 Gate/Stage 变化。

---

*AF-2 C shadow 测量证据（类别级，2026-12-11）；test-only/只读/零写；
未改产品代码、未 commit/push/publish；Gate 不变。*
