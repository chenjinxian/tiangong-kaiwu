# AIRR FT-08 / S4f — v2 求解/输出/undo/特征消费产品化与真栈证据

> **状态：Proposed（准备/评审稿）；不是实现授权、不是接口冻结、不是 E2/E3 签收、**
> **不是发布。** Owner 2026-12-12 授权继续准备 S4f；Owner 2026-12-13 已对四项决策各选 A
> （见 §3；仅为 Owner 决策，不是 CCB/ARB 批准）。**2026-12-13 `outputState` 共享契约
> 实现已开始（仅 shared：Feature RPC 1.93.0 additive + 严格 parser/测试；工作树未
> commit/push，CCB-20261213-001 signed 2026-12-14（X-43；QA/Legal 不在内））；backend/web 消费未实现，S4F-06 未完成。**
> 本 AIRR 汇总已完成的技术证据、未决决策与发布/QA 门。任何默认开启/发布必须另行取得
> CCB/release/QA 签字。
>
> 依据：`ADR-FT-08-SINGLE-TRACK-V2-ONLY-2026-12-12.md` D-FT08-05/06；
> `AIRR-S4-V2-PARITY-PROGRAM-2026-12-12.md` §5/§6；`AIRR-FT08-S3...` §8；
> `AIRR-FT08-S4A...`（S4a 与本切片分离）；`ADR-S5...`（S5 分离）；
> `S4F-TRUE-STACK-E2-RPC-2026-12-12.md`；`X-42-SKETCH-TREE-V2-PROJECTION-2026-12-12.md`；
> `S4-S5-GATE-MATRIX-2026-12-12.md`。日期 2026-12-12。

---

## 1. 目标与验收

把**已存在的 v2 核心路径**（solver worker、SketchOutputRecord/output RPC、设计+输出 undo 分组、
`RegionRefV2` 特征消费）产品化并取得可复核的真栈证据；不新增工具/实体/外部引用（S4a–S4d 另立），
不删除 V1 wire（S5 另立），不要求 2.0。

| ID | 验收项 | 产品化含义 |
|---|---|---|
| S4F-01 | 配对后端 artifact | 由固定私有 commit 构建的 ≥1.92 发布产物，内嵌 shared 与公开 1.92.0 逐字一致；含 X-42；native PSBRep 39-op 握手/digest；artifact tag/digest 可查 |
| S4F-02 | 规范产品 gate profile | AIRR-FT08-S3 §8 的 11 gates + `NAMING_V2_ENABLED=true` + `SKETCH_V2_OUTPUT_UNDO_GROUP=on`（与 output enforce 同批）+ `SKETCH_V2_MIGRATION_RPC=off`；`SKETCH_V2_RELATIONS` 明确纳入或排除；profile 以非密文状态/hash 记录 |
| S4F-03 | Solver 产品行为 | worker solve；DOF/冲突/失败稳定码；冲突/过约束零写；E2 覆盖 solve/reject/undo |
| S4F-04 | 欠约束策略（D-A13） | Owner/ARB/CCB 决策记录；shared/backend/web 行为一致；UI 警告或 fail-closed 按决策 |
| S4F-05 | Output 产品行为 | `getSketchV2Output` 只消费持久化 1.0.5 记录；ready/unavailable 全有或全无；region/curve/pin 与设计 head 一致；stale/under-constrained 原因可见 |
| S4F-06 | Output 失败语义 | 不得静默“设计成功、输出 pending”；additive receipt `outputState` 或明确接受的偏差 |
| S4F-07 | 一次 undo | 设计+输出一次用户操作=一次 undo；`OUTPUT_MODE=enforce` 与 `OUTPUT_UNDO_GROUP=on` 同批；undo/redo 的 output/region 可观察；禁止独立翻转 UNDO_GROUP（source-mode 与 candidate artifact-layout 正例/全量 mirror 已证分组 undo；release artifact-mode 待 QA） |
| S4F-08 | 特征消费 | 只消费 `RegionRefV2`+完整 pins；不回退 legacy `regions`/数字 index/坐标；invalid/stale/unsolved fail-closed；冷重开覆盖 |
| S4F-09 | E2 artifact-mode 证据 | 用发布 artifact（非 source mode）跑隔离真栈；主运行+独立 runner；负例/零写；按证据模板；人类 QA 签收 |
| S4F-10 | E3 产品证据 | 发布 artifact 上 UI create→constrain→output→extrude→undo/redo→冷重开；设计+输出分组 undo；mirror 或窄专用 spec |
| S4F-11 | 负例/零写矩阵 | stale revision、wrong designHash、cross-scope、legacy scope、under-constrained、solver conflict/reject；稳定码+零写 |
| S4F-12 | 能力账本/文档 | 账本从 overrides 重生成；不得 `full`；scope note/missing[] 反映 S4f 证据；bundle/freeze/索引同批 |
| S4F-13 | 发布/QA 包 | manifest、镜像/artifact/native digest、SBOM/签名/attestation/provenance、`verify-stack Release`、release-gate、部署顺序、回滚对 |
| S4F-14 | S5 分离护栏 | 不删 V1 wire、不要求 2.0、不重开 S5 前置 |

**非目标**：S4a–S4d 的工具/实体/外部引用；V1 wire 删除（S5）；迁移/回填（X-41/P-18 A）；
2.0 发布；在发布 profile 之外翻转产品默认；新增 native/solver 能力；能力 `full`。

---

## 2. 当前证据与状态

| 项 | 状态 | 证据/说明 |
|---|---|---|
| E2 v2 RPC | **PASS（source-mode）** | 主运行 2/2（38.4s）+ 独立复跑 2/2（17.8s）；read/create/update/delete/零写负例/reopen/1.0.5 output/Region ECSql |
| E2 v2 RPC | **PASS（candidate artifact-layout, local, non-release）** | 基础 2 passed（1 auth setup + 1 E2 spec），17.8s；扩展负例提交后 deep-equal 复跑 2 passed，20.2s；首次尝试总时长约 187s（failed test 3.0m），其中 cold briefcase 下载约 174s 后 editor open 超时；不是 Hub/Azurite 错误/429；非 release artifact |
| E3 create/extrude | **PASS（source-mode）** | 主运行 2/2（35.8s）+ 独立复跑 2/2（34.1s）；草图/圆/fix/直径/output/extrude/volume/undo/redo/冷重开/欠约束 fail-closed |
| E3 create/extrude | **PASS（candidate artifact-layout, local, non-release）** | 2 passed（1 auth setup + 1 E3 spec），33.8s；output ready `eligible=true regions=1 rev=4`；volume `1570.7806494896756`（relerr 9.98e-6）；undo/redo/欠约束 fail-closed/冷重开；39-op native 路径实际执行（运行日志无逐行 handshake 输出） |
| X-42 | 私有本地修复 | `getFeatureTree` sketch 行投影 `paramsVersion:2`；私有单测 14/14；本地提交未推送 |
| Native 39-op | 本地对齐 | 构建 + handshake smoke（interface 2/opCount 39/exact-match）+ 本地部署；**不是发布 provenance** |
| Candidate artifact-layout | 本地组装，非发布 | gitignored `dist-backend/` 内：私有 dist（含 X-42）+ 公开 shared 1.92.0 dist + 本地 39-op native overlay + source-built itwin core/editor 物理副本（非 reparse point）；无覆盖 candidate overlay 的 release tag/manifest/provenance/SBOM/签名/digest-pinned 配对（目录内旧 1.86 base provenance 不描述 overlay） |
| 冷开预算 | 发现（candidate artifact-layout） | E2 首次尝试总时长约 187s（failed test 3.0m），其中 cold briefcase 下载约 174s；editor open 超时；不是 Hub/Azurite 错误/429。E2/E3 harness 预算需计入或预热缓存 |
| Mirror UI | **正例 PASS（source-mode，串行）** | 2 passed（1 auth setup + 1 mirror 正例）、3.5m；Mirror relation 单批、2 regions、1000 mm³、两次 undo（extrude→relation+output）、redo、冷重开；此前失败根因=Hub 429/共享 session。source-mode 全量/负例未重跑 |
| Mirror UI | **正例+负例 PASS（candidate artifact-layout, local, non-release）** | 单正例 2 passed（1.5m）；全量串行 positive+negative **3 expected（auth+正例+负例）/0 failed/0 flaky，2.7m**。正例：relation rev=9、2×100 mm²、volume 999.9999999999998、undo #1 extrude/#2 relation、seed-only 500 mm³ 零写、redo、冷重开。负例：seed-on-axis → `sketch/relation-invalid` toast、zero applySketchEdit、500 mm³ unchanged。首次全量尝试因 Hub 4×429/共享身份失败（harness）；冷却后 0 429 通过 |
| Solver 冲突/过约束 | **PASS（candidate artifact-layout 真栈负例）** | 不可满足批次（新点 fix + 线起点 fix + coincident）被判 over-constrained，零写；公共码为通用 `sketch/edit-batch-invalid`，`error` 暴露内部稳定码 `sketch/solve-overconstraint` 与 zero write；设计头与五组 ECSql 在提交后 deep-equal 复跑（2 passed/20.2s）中逐字不变。冗余（REDUNDANT_OKAY 警告）为成功非零写路径，见下行（S4F-03） |
| Output 读原因（S4F-05/11） | **部分 PASS（candidate artifact-layout, local, non-release）** | E2 `getSketchV2Output`：fixture 草图（无输出）、未知 element id、伪造 partStudioId 均 `{kind:'unavailable', code:'sketch/output-unavailable', reason:'missing'}`，无部分输出；读零写以 Sketch/SketchDesign/全部 OpLog/NamedRecord/OutputRecord 行 deep-equal 断言。E3：欠约束 output reason `under-constrained`、无 output key；直接 insertFeature 拒收 `sketch/output-unavailable ... not consumable (under-constrained)` 且零写；ready output pins 与设计 head/scope 一致。E2 test-only off-group 变体（2026-12-13，2 passed/18.5s）：一次 ribbon undo 只回退 output txn（output 行逐字回 create `outputRevision=1`/`sketchRevision=2`、同一 aspect，设计头保持 update `sketchRevision=3`、journal 不变），两读 `{kind:'unavailable', reason:'stale-revision'}` 一致、无 output key、零写；redo 恢复同一 aspect `outputRevision=2`（fixture 欠约束，严格读仍 `under-constrained`，ready 未证）。**缺口**：stale-revision 仅由 test-only off-group 变体覆盖（产品 ON profile 下不可达/未证；非产品 profile）；not-v2/ambiguous/invalid-envelope/unsupported-version/scope-mismatch/solve-mismatch/not-solved/output-ineligible/tampered 未覆盖；公共 FeatureOpResult 仅 error 字符串含稳定码，无结构化 reason。非 release artifact-mode |
| RegionRefV2 特征消费（S4F-08/11） | **部分 PASS（candidate artifact-layout, local, non-release）** | E3 10-cell 负例矩阵：6 语义 wrong-pin（stale sketchRevision、stale designHash、wrong signature、unknown regionId、foreign sketchId、wrong workspace scope）error 前缀 `sketch/output-unavailable`；4 wire-shape（`rpc-v2/region-refs-pin-incomplete`、`rpc-v2/region-refs-duplicate`、`rpc-v2/region-refs-legacy-overlap`、`rpc-v2/invalid-ref`）使用 `rpc-v2/*` 稳定码；10 项均 `ok:false` 且 BIS/OpLog/NamedRecord/volume 零变化；合成 web 形状 seed ref 与 UI extrude 后持久化 `regionRefs[0]` deep-equal；冷重开 full pin 无 legacy regions/regionIndex。**缺口**：未跑正例 direct apply/preview（direct-RPC 接受为推断）；区域选择 UI 手势未执行；not-v2/ambiguous/invalid-envelope 等未覆盖。非 release artifact-mode |
| 冗余约束警告（S4F-03） | **PASS（candidate artifact-layout, local, non-release；成功非零写）** | E2 reopen 后冗余批（fix 线起点 + 重复 horizontal + 驱动水平尺寸 25 mm start→end）成功：rev 4→5、journalSeq 4→5、4 个不同 constraint id；journal receipt solveStatus `solved`/dof 0/resultOutputEligible true/diagnostic `sketch/redundant-constraint`；投影 solved/eligible 且无 diagnostics；outputRevision 4、0 regions、eligible true、validity solved/eligible；持久化 bindings 逐字断言。**不得写成零写失败**；`applySketchEdit` 的 `SketchEditSuccessV2` 无 solve 字段（`createSketchV2` success 另有 solve summary），无公共 `solve.redundant`。非 release artifact-mode |
| Solver 公共稳定码 | 残差 | 冲突/过约束没有一等公共 code（仅 error 字符串内稳定码、无结构化 diagnostics）；冗余也只在 journal/output 内部可观察；需 shared/backend additive + CCB，另立 ADR；当前 fail-closed 不假成功 |
| Output 失败 receipt | **shared 实现已开始（Owner 2026-12-13 选 A；仅 shared）** | 设计先提交、输出第二内部事务；Owner 选 A（additive receipt `outputState`）。**2026-12-13 shared 工作树**：Feature RPC **1.93.0** additive `outputState`（严格 produced/failed/disabled 判别联合 + `parseSketchOutputStateV1` 接入 `applySketchEdit`/`createSketchV2` 结果 parser；失败分支不含该字段；缺省=旧载荷兼容），shared build + 全量 74 files/2604 tests PASS；CCB-20261213-001 signed 2026-12-14（X-43；QA/Legal 不在内）。生成物已刷新：feature manifest `--update`（`contractAnchor.interfaceVersion` 1.93.0 / `manifestHash sha256:65caf59a…`）+ `--check` PASS；capability ledger `build`（`sharedInterfaceVersion` 1.93.0 / `sourceHash 2944ce83…`）+ `verify` PASS；`verify-feature-platform-consistency` PASS；bundle/OpenAPI 仍为 1.92.0，待 clean-tree 重生成。**backend 回传与 web 消费未实现**，配对发布/真栈证据未执行，S4F-06 未完成。 |
| 设计+输出分组 undo | **PASS（source-mode 正例 + candidate artifact-layout 正例/全量）** | Mirror 正例 undo #2 同时移除 relation 与输出区域（regions 2→1）；候选 layout 正例与全量 mirror 亦复现；仍非 release artifact-mode |
| Release artifact | BLOCKED | 现有本地 `dist-backend` 的 1.86.0 是 2026-12-02 本地 dirty 重建（非 fetched release；更早 fetched backup 为 1.85.0），其 `@itwin` 副本缺 1.92 导入 API；本地仅有 candidate artifact-layout (local, non-release)；无 1.92 release tag/manifest/provenance/SBOM/签名/digest-pinned 配对 |
| D-A13 | BLOCKED（Owner 2026-12-13 选 A；CCB/ARB 待） | Owner 选 A：S4f 保持保守 fail-closed、记录目标策略 deferral、无代码/契约变化；目标策略另立 ADR/CCB；CCB/ARB 未签 |
| 人类 QA 签收 | 未执行 | 独立子代理运行≠人类 Q1/QA 签字 |

**结论**：S4f 主路径（E2 RPC、E3 create/extrude、mirror 正例、solver 冲突零写、output 读原因、RegionRefV2 10-cell 负例矩阵、冗余 warning 成功路径）已在 source-mode 与 candidate artifact-layout (local, non-release) 证明；**S4F-05/08/11 仅部分覆盖，不得标为完成；S4f 验收/发布仍 BLOCKED（S4F-01 无 release artifact；S4F-09 BLOCKED：无 release artifact-mode E2 证据（独立 runner/负例）与人类 QA）**。S4F-05 的 stale-revision 仅在 2026-12-13 test-only off-group 变体覆盖（2 passed/18.5s；产品 ON profile 下不可达/未证，redo 后 ready 未证），tampered 等原因与公共结构化 reason 仍缺；S4F-08 缺正例 direct apply/preview 与区域选择 UI 手势；S4F-11 缺 tampered/not-v2/ambiguous/invalid-envelope/unsupported-version/scope-mismatch/solve-mismatch/not-solved/output-ineligible fixtures（stale-revision 仅由 test-only off-group 变体覆盖）。

---

## 3. 决策包（Owner 2026-12-13 已选 A；CCB/ARB 待）

详见 `S4F-DECISION-PACKET-2026-12-12.md`。摘要：

1. **D-A13 欠约束消费 — Owner 2026-12-13 选 A**：S4f 保持保守 fail-closed；under-constrained
   继续不可消费；记录目标策略 deferral，无代码/契约变化；目标策略（under-constrained 可消费）
   另立 ADR 并经 CCB。CCB/ARB 未签。
2. **D-A14/DQ-03 同批 — Owner 2026-12-13 选 A**：`SKETCH_V2_OUTPUT_MODE=enforce` +
   `SKETCH_V2_OUTPUT_UNDO_GROUP=on` 同批，禁止独立翻转；发布门要求一条通过的分组 undo E3。
   candidate artifact-layout (local, non-release) full mirror 正例+负例已复现分组 undo；
   release artifact-mode 分组 undo E3 仍待 QA。CCB/release profile 冻结未完成。
3. **`outputState` — Owner 2026-12-13 选 A**：additive receipt `outputState`
   （produced/failed/disabled + stable reason）。**2026-12-13 shared 实现已开始（工作树）**：
   Feature RPC **1.93.0** additive 类型/字段 + `v2-fields.ts` 严格 parser（接入
   `applySketchEdit`/`createSketchV2` 结果 parser），shared build/全量测试 PASS；
   feature manifest `--update`/`--check` PASS（interfaceVersion 1.93.0，
   `manifestHash sha256:65caf59a…`）、capability ledger `build`/`verify` PASS
   （`sourceHash 2944ce83…`）、`verify-feature-platform-consistency` PASS；
   CCB-20261213-001 signed 2026-12-14（X-43；QA/Legal 不在内），bundle/OpenAPI 待 clean-tree 重生成。**backend 消费/回传与
   web 展示未实现，配对发布/真栈证据未执行；S4F-06 未完成，不得宣称端到端已实现。**
4. **`SKETCH_V2_RELATIONS` — Owner 2026-12-13 选 A**：纳入产品 profile，要求 mirror E2/E3；
   candidate artifact-layout (local, non-release) full mirror 正例+负例已通过。**产品 profile
   尚未冻结**；release artifact-mode、profile 冻结与 CCB 仍待。不得 web 宣称可用而 backend
   gate 未开。

---

## 4. 产品 gate profile（候选；未冻结）

```
RPC_SKETCH_V2_MODE=enforce
SKETCH_V2_CREATE=on
SKETCH_V2_DELETE=on
SKETCH_V2_OUTPUT_RPC=on
SKETCH_V2_OUTPUT_MODE=enforce
SKETCH_V2_FEATURE_CONSUME=on
SKETCH_V2_DIMENSION_EXPRESSION=enforce
SKETCH_V2_SOLVER_MODE=worker
SKETCH_V2_SHARED_VERTEX_REGIONS=enforce
SKETCH_OUTPUT_RECORD_V105_ENABLED=true
RPC_V2_FIELDS_MODE=enforce
SKETCH_V2_OUTPUT_UNDO_GROUP=on      # 与 OUTPUT_MODE 同批
SKETCH_V2_MIGRATION_RPC=off
NAMING_V2_ENABLED=true
SKETCH_V2_RELATIONS=on                # Owner 2026-12-13 选 A（纳入）；profile 未冻结
```

- Owner 2026-12-13 决策：`SKETCH_V2_RELATIONS` 纳入（A）；`outputState` 为 receipt additive
  （A；shared 契约工作树已开始（1.93.0 + parser），backend/web 未实现，不属于本 gate
  profile）。两项均待 CCB/ARB 与 release profile 冻结。
- 本 profile 仍为候选，未冻结；release artifact-mode QA 完成前不得作为发布 profile。
- 测试临时 `.env` 已在运行后恢复；产品默认不得由本 AIRR 开启。
- profile 必须作为非密文 stack state 记录并 hash；正式发布由 release owner 冻结。

---

## 5. 跨仓影响

| 仓/层 | 契约 | schema/迁移 | native/接口 | 测试 | 发布 |
|---|---|---|---|---|---|
| web | 现有 v2 RPC；outputState（Owner A；shared 已开始，web 未消费）为 additive；D-A13 无变化 | 无 | 无 | E3/UI、负例 | 与 backend 同批 |
| shared | **1.92 → 1.93.0**：outputState additive（工作树已实现类型/parser/测试；CCB-20261213-001 signed 2026-12-14（X-43；QA/Legal 不在内）；bundle/OpenAPI 待 clean-tree 重生成） | 无 | 无 | parser/contract（shared 74 files/2604 tests PASS） | 版本已 bump；配对发布待 backend/web |
| 私有 backend | 无新 API；gate profile/输出/undo/solver；X-42 | 无迁移 | 无新 native op | E2 artifact-mode | 先于 web |
| native | 39-op 现有实现 | 无 | digest/provenance | handshake | release owner |
| Hub/WA | 夹具/上传路径 | 无 | 无 | 隔离栈 | 发布镜像 digest |
| editor/viewer/itwinjs-core | 无新 API | 无 | 无 | 回归 | 随 web |

- 版本兼容：S4f 使用 1.92；不要求 2.0；additive 决策会 bump/CCB。
- 配对顺序：backend artifact → web → E2/E3 artifact-mode → QA → 发布。

---

## 6. 数据/事务/undo/安全

- 事实源：v2 `SketchDesign` + 持久化 1.0.5 `SketchOutputRecord`；legacy params 只读快照。
- 设计=一个 EditTxn；输出=第二内部事务；`UNDO_GROUP=on` 将两者包为用户一次 undo。
- 目标：逻辑命令上设计/输出全有或全无；当前输出为第二内部事务，失败需 receipt 或重读 fail-closed；无部分成功。
- 求解器在事务外；输出第二事务；无迁移/回填。
- 写租约/ACL/session 不变；不新增密钥/日志；不将私有源码/native 证据写入公开仓。

---

## 7. 测试与证据等级

- **E1**：shared/backend/web 既有单测/契约；S4f 不因单测宣称产品化。
- **E2（artifact-mode）**：隔离真栈，发布 artifact；read/write/零写/reopen/output record；
  solver solved/under/conflict/reject；output stale 原因；设计+输出分组 undo。
- **E3（artifact-mode）**：UI create→constrain→output→extrude→undo/redo→冷重开；欠约束
  fail-closed；consume pins/invalid refs；mirror 或窄专用 spec。
- 证据记录：`EVIDENCE-RECORD-TEMPLATE`；独立 runner + 人类 QA 签字；实现者不得自签。
- 未执行项写“未执行”；不得以 source-mode 或独立子代理替代 artifact-mode/人类签收。

---

## 8. 回滚

- gate 关闭 + web fail-closed；paired artifact 回滚（web+backend 同批）；v2 文档只读；
  X-41 不迁移；无单侧 shared 回滚；发布前必须有 digest-pinned 回滚对与演练。

---

## 9. 风险

| 风险 | 处置 |
|---|---|
| D-A13 目标与当前保守默认冲突 | Owner 2026-12-13 选 A（S4f 保守 deferral）；目标策略另立 ADR/CCB；CCB/ARB 待 |
| 分组 undo 已在 source-mode 与 candidate artifact-layout 正例/全量 mirror 复现；release artifact-mode 未证 | 保持 mirror 全量门；未过不发 |
| solver 冲突公共码为通用 `sketch/edit-batch-invalid` | 内部稳定码仅在 `error`；需 shared/backend additive + CCB，另立 ADR；当前 fail-closed |
| outputState 缺失 | Owner 2026-12-13 选 A（additive）；shared 契约工作树已开始（1.93.0 + 严格 parser），**backend 回传/web 消费未实现**，待配对实现、CCB 与发布配对；S4F-06 未完成 |
| mirror UI 环境/harness 失败（首次全量遇 Hub 4×429、MS briefcases=0；冷却后 0 429 通过） | 冷却后单进程重跑；清 session；独立身份；seed 轮询 401/403/429 fail-fast |
| release artifact/provenance 缺 | release owner；本地 source-mode 不算 |
| native 39-op 无 release provenance | native owner 提供 digest/handshake |
| relations profile 未冻结 | Owner 2026-12-13 选 A（纳入）；CCB/ARB 与 release profile 冻结待；web 与 backend 一致 |
| S4f 与 S5/2.0 混淆 | S4F-14 护栏；S5 另行 |

---

## 10. 评审与签字门

Owner 实施授权（四项决策 Owner 2026-12-13 已选 A，不替代下列门）；AIRR 技术复核；CCB
（D-A13/D-A14/DQ-03/outputState/relations，待）；backend owner；web owner；native owner；
QA/Q1；release owner。S4f 不是 S5；不得自签或替代人类 QA。

## 11. 不宣称

- 不宣称 S4f 完成、E2/E3 release artifact-mode 通过、CCB/ARB 已签、outputState
  **端到端已实现**（当前仅 shared 契约/parser 工作树；backend/web 未实现）、
  relations profile 已冻结、release 或能力 `full`；Owner 2026-12-13 选择仅为 Owner 决策。
- source-mode 与 candidate artifact-layout (local, non-release) 证据已记录，但不等同发布证据。
