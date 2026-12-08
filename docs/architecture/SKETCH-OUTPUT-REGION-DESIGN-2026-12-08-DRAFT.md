# SketchOutput / Region 生成与下游消费设计（DRAFT）

> **状态：Owner approved scoped 2026-12-08（D-2026-12-08-03）；本文仍为 DRAFT，
> 非 AIRR、非 ADR、非接口/schema 冻结；实现前须完成对应 ADR/测试。**
> 已批准：Naming ledger 持久 RegionId+signature；outputRevision 为 advisory counter，
> `sketchRevision/designHash/solvedHash/outputHash` 为权威 pins；设计后第二内部事务生成；
> 首子集 point/line/circle/arc；fatal extraction 无有效输出并 fail-closed。
> **2026-12-08 追加批准（D-2026-12-08-04）**：additive 1.0.5 output-record
> （`outputRecordVersion`/`solvedHash`/`outputRevision`/`recordJson` + size/unknown-key/
> migration/rollback）；修订 ADR-MAP-05/15/21 允许跨实体共享/合并顶点身份。
> 日期：2026-12-08
> 范围：v2 草图 `SketchOutput` / Region 的生成时机与事务边界、持久记录模型、
> region 提取语义与稳定身份、下游消费门、迁移/回滚、测试证据矩阵、备选方案与
> 待 Owner/ARB 裁决项。
> 关联：`ADR-MAP-05`（草图域/求解器中立/SketchOutput）、`ADR-MAP-15`（实现/
> 迁移，§7 profile/Region、§8.3 under 可消费性）、`ADR-MAP-21`（Sketch v2 持久化，
> D-21.1..D-21.12）、`ADR-MAP-03`（持久身份与引用服务，§2.5 Region 身份）、
> `ADR-MAP-06`（Query/Selection）、`ADR-MAP-09`（CommandJournal/undo）、
> `SKETCH-V2-PERSISTENCE-DESIGN-2026-12-07-DRAFT`（§2.6 Regions/Outputs）、
> `SKETCH-SOLVER-PORT-DESIGN-2026-12-08-DRAFT`、
> `AG1-SKETCH-SOLVER-STATUS-2026-12-08`、`AG1-COMMAND-JOURNAL-STATUS-2026-12-07`、
> `ADR-MAP-17-21-REDTEAM-2026-12-07`（RT-04）、
> `AG1-OWNER-DECISIONS-2026-12-07`（S-01/S-03/S-04/S-08、D-2026-12-08-01、
> D-2026-12-08-02）、`ADR-G2-07`、`AIRR-2026-12-SKETCH-REGION-IDENTITY`。
> 公开安全：本文只使用公开契约与类别级事实；不含私有仓路径、私有源码、密钥或
> native 构建证据。私有 MS 实现事实在公开仓不可独立验证，只能作为类别级背景引用。

**Gate 不变：G0 NO-GO、G1 formal 0/15、G2 未冻结、G3 未开始、Stage 1 未启动；无 release。**
许可项（ACIS/TrueForm/STEP/healing/OCCT/GPL/libslvs）保持 blocked。

---

## 0. 结论摘要（评审用）

1. **生成位置推荐“两段提交”**：设计写在权威 `EditTxn` 提交；求解已在事务外完成；
   **输出提取与 `SketchOutputRecord` 写在同一服务操作的第二个内部 `EditTxn`**，
   以已提交的 `sketchRevision`/`designHash` 为 base pin。设计提交不依赖输出写成功；
   输出写失败只导致下游 `sketch/output-unavailable`，不产生半写或假成功。
   不在设计事务内跑输出提取，以遵守 Owner S-03“事务内只 reparse/身份分配/一致性写”。
2. **输出是派生 cache，不是第二设计事实**：`SketchDefinitionV2` 永远不写 solved/
   region/area/index；输出记录可含派生几何，但不得写回 `Sketch.params`、native
   geometry stream 或第二个模型库。
3. **Region 身份 = 持久 `RegionId` + `signature` matcher**：`RegionId` 由
   NamingService 在输出写事务内分配/匹配并持久；signature 只做 ID 命中后的
   一致性 matcher；禁止 area/index/ordinal 回退。**输出 cache 可丢弃，但
   `RegionId ↔ signature/lineage` 不能只存在于可丢弃 cache 中**；Naming ledger 必须
   持久 region 的 matcher/lineage，否则重建会丢失下游引用。此点需 Owner/ARB 裁决。
4. **下游门统一为 `sketch/output-unavailable`**：任何 v2 草图消费在无“当前且有效”
   输出（无记录/重复记录/陈旧 revision 或 designHash/`outputEligible=false`/
   envelope 无效/hash 不符）时，返回该稳定码并零写；不得 legacy `Sketch.params`
   fallback，不得部分求值。region 绑定错误在通过输出门之后用
   `sketch/region-missing`/`sketch/region-ambiguous`/
   `sketch/region-signature-mismatch` 区分。
5. **首服务实体子集建议 point/line/circle/arc**；fitSpline 虽在 S-08 设计首切片内，
   但当前 solver 映射不支持，输出首切片不得假装支持。spline/ellipse/bezier/
   polygon/rectangle/polyline/text/image 的输出资格后置并 fail-closed。
6. **共享 `SketchOutput` 契约已存在但无生产者**：shared 已有 `SketchOutput`/
   `SketchOutputRegion`/`createSketchOutput`/`validateSketchOutput`/
   `consumeSketchOutput`/`selectSketchOutputRegion` 及 profile 链/嵌套/签名工具；
   缺的是持久记录 envelope、生产流程、Naming 接线、门与测试。首切片建议**不改
   共享 `SketchOutput` 形状**，把 `outputRevision`/`outputHash`/`producerVersion`/
   extractor 版本/时间戳等放入版本化 **record envelope**；如未来公共 RPC 需要，
   再走 additive 契约变更 + freeze/bundle + 配对发布。

---

## 1. 背景与当前事实

### 1.1 Owner 已批准方向与硬性门

| 来源 | 内容 |
|---|---|
| S-01（Owner 2026-12-07） | 未生成有效 v2 `SketchOutput` 前阻断下游 v2 消费；P2 不提前生成 v2 output。 |
| RT-04（Owner 2026-12-07-06） | 实现硬性下游门：无有效 output 时返回稳定码 `sketch/output-unavailable` 且零写；必须有 fail-closed 测试。 |
| S-03（Owner） | 求解在用户事务之外，事务内只 reparse/身份分配/一致性写。 |
| D-2026-12-08-01 | v2 草图无有效 v2 `SketchOutput` 时，同步 `getSketch` 读面也 fail-closed，返回 `sketch/output-unavailable`；不返回 legacy solved geometry。 |
| D-2026-12-08-02 | 优先完成求解器核心 + **SketchOutput/Region 生成与下游消费门**；solver port 默认 off。 |
| ADR-MAP-21 D-21.10 | 本切片不生成 output；下游门在 MS FeatureOp resolver/evaluator 边界执行，不能只靠 UI。 |
| ADR-MAP-05 §2.4/§2.6 | 下游绑定 `sketchRevision`，不读可变 `Sketch.params`；region 提取规则先于命名稳定。 |
| ADR-MAP-15 §7/§8.3 | profile 资格、开闭/自交/嵌套/degenerate 规则；under 默认不可下游消费。 |

### 1.2 公开契约现状（类别级）

shared `luban-cad/packages/shared/src/modeling/sketch-ir.ts` 已定义：

- `SketchSolveResult`：`sketchId/sketchRevision/designHash/paramsVersion/status/ok/dof/
  residualMax/iterations/solverId/solverVersion/solverLengthTolerance/
  solverAngleTolerance/seed/diagnostics/failedConstraintIds/redundantConstraintIds/
  conflictRank/solvedHash/validity/solved`；`ok` 仅 `solved` 为 true；
  `solvedHash` 覆盖 solve envelope + solved 几何（不含 diagnostics）。
- `SketchOutput`：`scope/sketchId/sketchRevision/designHash/entities/vertices/curves/
  regions/wires/diagnostics/validity`；`validity = {valid, outputEligible,
  solveStatus, solvedHash, sketchRevision}`。
- `SketchOutputRegion`：`regionId/signature/loops/area`；`loops` 为
  `SketchProfileLoopRef`（`role:"outer"|"hole"`、`direction`、`edgeTokens`、
  `area`），外环恰好一个。
- 工具：`createSketchOutput`（失败/过约束不产出；under 产出 `outputEligible=false`；
  校验 scope/region signature/duplicate regionId）、`validateSketchOutput`、
  `isSketchOutputDownstreamConsumable`、`consumeSketchOutput`、
  `selectSketchOutputRegion`（ID-first，无 area/index fallback）。
- profile 工具：`classifySketchProfileChains`（闭合必须
  `startVertexId === endVertexId`；自交/退化/分支/近似闭合诊断）、
  `classifySketchProfileNesting`（even-odd 嵌套、洞、签名排序、重复签名歧义）、
  `requestSolidSketchProfile`、`computeSketchRegionSignature`/
  `computeSketchRegionSignatureFromLoopRefs`。
- `SKETCH_PROFILE_TOLERANCES`：`displayTolerance:1e-3`、
  `geometricClosureTolerance:1e-7`、`areaTolerance:1e-9`（均为代码内常量）。

### 1.3 私有 MS 现状（类别级，公开不可独立验证）

- 求解器核心端口已实现且默认 off：有 solved 几何、status/DOF/conflict 诊断；
  **不生成 region/output**。
- 已有一个内部输出门校验 `LubanCAD.SketchOutputRecord`：要求恰好一个输出、
  `sketchId`/`sketchRevision`/`designHash` 匹配、`outputEligible=true`、必需字段
  存在。**尚无生产者**；同步 `getSketch`、solve 入口与 plane 相关门当前 fail-closed。
- 该私有门/记录类型是类别级事实；本文不引用其源码、路径或测试证据。

### 1.4 当前缺口

| 缺口 | 说明 |
|---|---|
| G1 无生产者 | 没有把 solved 几何 → 链 → loop → region → `SketchOutput` → 持久记录接起来。 |
| G2 无持久 envelope | 共享 `SketchOutput` 无 `outputRevision`/`outputHash`/`producerVersion`/extractor 版本/时间戳/journal 指针；record 字段未评审。 |
| G3 Region 身份生命周期 | `RegionId` 由 NamingService 持久，但输出 cache 可丢弃；`RegionId ↔ signature` 的持久 matcher 归属未落定；`SketchCurveId`（OPEN-05）未冻结，signature 的 `edgeId` 来源需裁决。 |
| G4 门码不统一 | shared `consumeSketchOutput` 返回 `sketch/solve-not-consumable`；S-01 要求缺/陈旧/不合格输出统一 `sketch/output-unavailable`。 |
| G5 首服务子集 | solver 映射与 extractor 资格不一致；fitSpline/ellipse 等不能假装可用。 |
| G6 精确性策略 | shared 嵌套/自交检查基于 `boundaryPoints` 折线；ADR-MAP-15 要求优先精确 curve-curve 相交、不支持时 fail-closed；采样策略未裁决。 |
| G7 receipt 绑定 | 事务外用占位 ID 求解；最终 `designHash`/稳定 ID 的 `solvedHash` 绑定未实现。 |
| G8 测试 | 无 producer/gate/下游 fail-closed/冷开/真栈证据；只有 shared 契约单测类别。 |

---

## 2. 输入与权威

### 2.1 四类事实

| 事实 | 载体 | 权威性 |
|---|---|---|
| 设计事实 | `LubanCAD.SketchDesign`（`SketchDefinitionV2` canonical JSON）+ `Sketch` 行标记 | 唯一设计权威；`sketchRevision`/`designHash` 由设计写事务赋予。 |
| 求解结果 | 事务外 solver port 的 `SketchSolveResult` | 派生 artifact；不写设计；`solvedHash` 内容寻址。 |
| 输出事实 | `SketchOutputRecord`（派生 cache） | 只对“当前 revision/designHash”有效；不是设计身份；可重建。 |
| Region 身份 | NamingService `RegionId` + matcher/lineage | 持久身份；signature 仅 matcher；见 §3.5/§3.6。 |

### 2.2 输入与必须校验的 pin

| 输入 | 字段 | 生产/消费校验 |
|---|---|---|
| 设计 | `sketchId`、`sketchRevision`、`designHash`、`scope`、`unitSystem` | record 必须与当前行/aspect 完全一致；`designHash` 严格 `^sha256:[0-9a-f]{64}$`。 |
| 求解 | `solvedHash`、`status`、`dof`、`solverId/version`、tolerances、`seed`、`configId?`、`validity` | `validateSketchSolveResult` 重算 `solvedHash`；failed/over 不产出；under 产出但 `outputEligible=false`。 |
| Journal | 设计提交的 `CommandJournal` `journalSeq` | 只作 provenance；**输出是否当前由 revision/designHash/solvedHash/outputHash 决定，不要求 output 的 seq 等于 journal head**。 |
| 提取 | `extractorVersion`、`profileTolerances`、实体资格、最终稳定 ID | 进入 record 与 outputHash；同一输入 + 版本/容差 ⇒ 同签名/同顺序/同 hash。 |

> **关键**：事务外求解使用占位 `lbid_` ID；设计事务内分配真实稳定 ID 后，输出
> 生产者必须得到与**最终** `designHash` 绑定的最终 solve envelope（见 §2.6）。
> 不得把候选 solve 的 `solvedHash` 直接冒充最终 receipt；ADR-MAP-21 §6.12 的
> “receipt 绑定延后”在本切片落地。

### 2.3 生成时机与事务边界

推荐流程（两段提交，同一服务操作内同步完成）：

```text
W0  调用方边界：ACL/写租约/会话身份；服务边界断言 capability/lease token
W1  事务外：读取当前设计，materialize 候选（draftKey/占位 ID），构造
    SolverNeutralSketchIR，调用 solver port，得到 candidate solve
W2  设计 EditTxn：reparse 候选、base pins 复查、NamingService 分配真实 ID、
    物化最终设计、写 SketchDesign + 行标记 + CommandJournal 投影；提交；
    返回 idMap/revision/designHash/journalSeq
W3  事务外：用 idMap 把 candidate solved 几何 re-key 到最终稳定 ID，
    重算最终 solvedHash（与最终 designHash/revision 绑定）并 validate；
    运行确定性 region 提取；构建 shared SketchOutput 并 validate
W4  输出 EditTxn：重新读取当前设计 pins（revision/designHash/head），
    校验 W3 结果仍匹配；NamingService 分配/匹配 RegionId；写唯一
    SketchOutputRecord（内部系统事务）；提交
W5  返回设计结果 + 输出状态（ready|unavailable + reason/diagnostics）
```

规则：

- **所有成功 v2 设计写都尝试生成输出**（create/applySketchEdit）；迁移、受控导入、
  维护 CLI 等其他写路径必须在同一维护流程中显式生成，不得默认延迟到第一次读。
- **设计提交不依赖输出写**。输出是 cache；输出写失败不回滚设计，不产生假成功；
  下游在输出可用前 fail-closed。
- **输出写不改变设计**。不推进 `sketchRevision`、不写 `SketchDefinitionV2`、
  不改 `Sketch.params`；不成为第二个 undo 单元（见 §9 OD-SO-09）。
- **输出写必须 re-read base pins**。若设计在 W2/W4 之间前进（快速连续编辑），
  W4 以 stale 拒绝，不写入；下游等下一次生成。
- **输出写幂等**：同一 `(sketchId, sketchRevision, designHash, solvedHash,
  extractorVersion, outputRecordVersion)` 重复执行得到同一 `outputHash` 与同一
  regionId（Naming matcher），不产生重复记录。
- **读取永不生成**：`getSketch`/FeatureOp evaluator/Query 不得隐式求解、提取或写
  output（ADR-MAP-21 D-21.7）；缺失即 `sketch/output-unavailable`。
- **迁移/冷开后生成是显式操作**：由受控 CLI/显式“求值/重建”命令触发，带
  lease/ACL；不得靠读路径顺手修复。
- **结果必须诚实报告 outputState**：写结果返回 `ready` 或
  `unavailable + reason/diagnostics`；不得把“设计保存成功”当成“输出可用”，
  也不得只返回 `ok:true` 掩盖输出缺失。
- **接口面**：首切片只在 MS 内部生产/持久/校验输出；不新增或修改
  `LubanFeatureRpcInterface`、shared DTO、`interfaceVersion` 或 freeze/bundle。
  公共 `getSketchDesign`/output 读 API 另立 ADR、CCB 与配对发布。

### 2.4 `outputEligible` 语义矩阵

| 设计/求解/提取状态 | 是否写输出记录 | shared `validity.valid` | `validity.outputEligible` | 下游 |
|---|---|---|---|---|
| solved + 提取完成（可含逐 loop 诊断） | 是 | true | true | 可按 revision 消费；选中无效 region 时按 region 码失败 |
| solved + 提取致命失败（不支持的曲线求交/全局不可判定） | 建议否（或仅诊断记录） | — | false | `sketch/output-unavailable`（见 OD-SO-06） |
| underConstrained | 是（仅显示/诊断） | true | **false** | `sketch/output-unavailable`；UI 不得显示“完全约束” |
| overConstrained | 否（编辑零设计写） | false | false | `sketch/output-unavailable`；solve 诊断走 solve 路径 |
| failed（不收敛/超时/worker fault/非法 IR） | 否 | false | false | `sketch/output-unavailable` |
| v2 设计无输出（迁移/崩溃/尚未生成） | 否 | — | — | `sketch/output-unavailable` |
| 输出存在但 revision/designHash/hash 不匹配 | 否（视为无有效输出） | — | — | `sketch/output-unavailable`（stale） |
| v1 legacy | 不生成 | — | — | legacy 只读路径；不得被伪造成 v2 输出 |

- `outputEligible` 只允许在 `status=="solved"` 且 `validity.valid` 时可能为 true；
  服务不得放宽。record 级 `outputEligible` 只是 `validity.outputEligible` 的镜像，
  必须相等，不是第二权威。
- 输出存在不等于 region 存在：只含开曲线/构造几何的草图可以有有效输出（wires），
  但 region 消费者选择不到 region 时返回 `sketch/region-missing`；这仍受输出门
  保护，不是“无 output”。
- over/failed 在编辑路径**零设计写**（S-04/ADR-MAP-21 D-21.5）；不存在“先写设计
  再补输出”的旁路。

### 2.5 失败与零写矩阵

| 失败 | 设计写 | 输出写 | 下游返回 |
|---|---|---|---|
| 设计批次非法/stale base/lease 失败 | 0 | 0 | 设计错误码 |
| solver failed/over/unavailable | 0 | 0 | 设计错误/诊断；下游 output-unavailable |
| 设计提交成功，输出提取致命失败 | 已提交 | 0（建议） | `sketch/output-unavailable` + reason |
| 设计提交成功，输出事务失败/崩溃 | 已提交 | 0 | `sketch/output-unavailable`；可重试 |
| 输出写入时设计已前进 | 已提交（新设计） | 0 | 新设计等新输出 |
| 输出 hash/记录校验失败 | 不变 | 不改旧记录（或原子替换） | `sketch/output-unavailable` |
| 下游门失败 | 0 | 0 | `sketch/output-unavailable` / region 码 |

### 2.6 最终 `solvedHash` 绑定（关键）

- candidate solve 的 `solvedHash` 覆盖占位 ID 与候选 `designHash`，**不是最终
  receipt**。
- 推荐：W3 用 idMap re-key solved 几何到最终稳定 ID，重算覆盖最终
  `sketchId/sketchRevision/designHash` 的 `solvedHash`，再以
  `validateSketchSolveResult` 校验。由于 solver 的数值解与 ID 重命名无关，且
  求解器确定性在 AG1 冻结，这在同一 solver 版本/seed/容差下应可复现。
- **必须验证可复现**：golden test 对同一最终设计再跑一次 final-ID solve，要求
  final solvedHash 相等；不相等则输出生成 fail-closed
  （`sketch/solve-hash-binding-failed`），不得持久化不一致 receipt。
- 若 ARB 不接受 re-key（认为必须真实第二次求解），则 W3 用最终已提交设计重新
  调用 solver port；代价是每次草图保存可能两次求解。此取舍见 OD-SO-10。
- 无论哪种，输出记录的 `solvedHash` 必须与 `output.validity.solvedHash` 相等，
  并与最终 `designHash`/`sketchRevision` 一致；否则不得消费。

---

## 3. 输出记录模型

### 3.1 提议 envelope（版本化 record，首切片设计）

```ts
interface SketchOutputRecordV1 {
  outputRecordVersion: "sketch-output-record-v1";
  scope: PersistedRefScope;              // 完全 pin 的 document/workspace scope
  sketchId: SketchId;
  sketchRevision: SketchRevision;        // 设计 revision，非 output 计数
  designHash: string;                    // sha256:<64hex>
  designJournalSeq?: number;             // 设计提交的 CommandJournal seq；provenance only；
                                         // 缺失时显式 no-journal-fencing，不得合成序号
  outputRevision: number;                // per-sketch 输出 cache generation，advisory
  outputHash: string;                    // sha256:<64hex>；见 §3.3
  solvedHash: string;                    // 必须等于 output.validity.solvedHash
  solveEnvelope: {
    status: SketchSolveStatus;
    dof: number;
    solverId: string;
    solverVersion: string;
    solverLengthTolerance: number;
    solverAngleTolerance: number;
    seed: number;
    configId?: string;
  };
  extractorVersion: string;              // profile 提取器版本
  profileTolerances: {
    geometricClosureTolerance: number;   // mm
    areaTolerance: number;               // mm^2
    // displayTolerance 只做显示，不进提取；不在此列
  };
  unitSystem: { length: "mm"; angle: "rad" };  // 设计 unitSystem 的 echo
  outputEligible: boolean;               // mirror of output.validity.outputEligible
  extractionState: "complete" | "partial" | "fatal";  // fatal 仅用于诊断记录；默认致命失败不写记录（OD-SO-06）
  producerVersion: string;               // 生成器版本
  output: SketchOutput;                  // shared 契约，原样嵌入/校验
  createdAt: string;                     // server time，ISO-8601；不参与 outputHash
  createdBy: string;                     // server actor
  updatedAt: string;
  updatedBy: string;
}
```

- **region 列表即 `output.regions`**；record 不另存第二份 region 数组，避免双份
  身份/面积漂移。每个 region 的 `regionId/signature/loops/area` 由 shared
  `SketchOutputRegion` 承载。
- 记录是 **UniqueAspect** 语义：每个 sketch 恰好一条当前 output；读取到 0 条 =>
  missing；>1 条 => ambiguous，直接 fail-closed，不按 revision/顺序挑选。
- 建议首切片**不改 shared `SketchOutput`**；`outputRevision`/`outputHash`/
  `producerVersion`/extractor 版本/时间戳/`designJournalSeq` 都在 record envelope。
  如果未来公共 RPC 需要这些字段，走 additive 契约变更、`interfaceVersion` bump、
  freeze/bundle 与配对发布（P0-07）。
- `SketchOutputRecord` 的 EC schema/aspect 字段与 payload 版本需独立 schema 评审；
  若现有私有类型不能容纳，必须新 schema ADR。不得以“无 EC schema 变更”覆盖新增
  payload 语义（RT-35 同理）。
- `SketchOutput` 内已有 `diagnostics`；record 不再复制完整 solve diagnostics；
  solve 诊断可另存 solve/status cache（不是第二个 output 事实）。

### 3.2 字段权威与冗余规则

| 字段 | 权威 | 冗余/镜像规则 |
|---|---|---|
| `sketchId/sketchRevision/designHash` | `Sketch` 行 + `SketchDesign`（设计写事务） | record 与 `output` 必须逐字段相等；不匹配即 stale。 |
| `solvedHash` | 最终 solve envelope（§2.6） | record 与 `output.validity.solvedHash` 必须相等。 |
| `outputEligible` | shared `output.validity.outputEligible` | record 镜像必须相等；门以两者同时为 true 且 status/valid 推导为条件。 |
| `regionId` | NamingService（§3.5/§3.6） | `output.regions[*].regionId` 引用 Naming 记录；record 不另建 region 表。 |
| `outputRevision` | 本 record 的输出写事务 | advisory；下游不得用它做 stale-base 或跨 sketch 排序。 |
| `designJournalSeq` | 设计提交的 CommandJournal | provenance；门不做 head 相等要求。 |
| `outputHash` | 生成器按 §3.3 计算 | 门重算比对；不匹配即 invalid。 |

### 3.3 `outputHash` 规范化

建议：

```text
outputHash = "sha256:" + sha256(sketchCanonicalJson({
  outputRecordVersion,
  producerVersion,
  extractorVersion,
  profileTolerances,
  unitSystem,
  output: { scope, sketchId, sketchRevision, designHash,
            entities, vertices, curves, regions, wires, validity }
}))
```

- 排除：`outputRevision`、`designJournalSeq`、`createdAt/By`、`updatedAt/By`、
  `diagnostics` 的自由文本（诊断可另行摘要；不得让本地化文本改变 hash）。
- 包含：影响下游语义的所有几何/region/validity 内容与 producer/extractor/容差；
  extractor 升级或容差变化必须改变 hash。
- `outputHash` 在最终 `RegionId` 分配/匹配**之后**计算；regionId 变化会改变
  hash（缓存失效），同签名/同 ID 重建得到同 hash。
- `outputHash` 是完整性/缓存/去重 key，不是设计身份；下游仍以
  `sketchRevision + designHash + regionId` 为逻辑引用。
- canonical JSON 使用 shared `sketchCanonicalJson` 语义（键排序、数组保序、
  `undefined` 省略、有限数、无 locale/平台格式化）；record 读取时重算并比对。

### 3.4 `outputRevision` 权威

推荐：**per-sketch 输出 cache generation**，由输出写事务基于当前 record 推导
（存在则 +1，否则 1）；它是 advisory cache 序号，不是设计 revision，也不是
ADR-MAP-03 的 `OutputRef.outputRevision`（feature body 输出域）。下游绑定与门
判定使用内容 pin（revision/designHash/solvedHash/outputHash），不使用
`outputRevision` 做 stale-base。

- 如果 Owner/ARB 要求“不可回退的 output revision”，必须挂到现有文档级
  OutputRevision 权威（OD-IP-2/X-33 临时路径）或单独 ledger；不得新造第三套
  高水位。此路径与“输出是 cache”冲突，需明确取舍（OD-SO-02）。
- 如果不想引入任何 output 计数器，可退化为 `outputRevision = sketchRevision`
  并只保留 `outputHash`；这是可接受的简化，但 extractor 升级时无法用 revision
  区分，只能靠 hash/cache 失效。

### 3.5 Region 身份、签名与 loop 语义

- **`RegionId`**：opaque `lbid_`，文档作用域，由 NamingService 在输出写事务内
  分配/匹配并持久；删除即 tombstone，永不复用；客户端不得铸造。
- **`signature`**：shared `sketch-region-signature-v1:<canonical-json>`，由
  `computeSketchRegionSignature` 计算：outer 的 canonical token set + 每个 hole
  的 canonical token set；token 为稳定 edge/source ID + direction；不含
  area/centroid/index/ordinal/fragment count。signature 只做 ID 命中后的 matcher，
  不做候选搜索；签名碰撞必须 fail-closed。
- **loop 顺序**：每个 region 恰好一个 `outer`；holes 按 canonical signature
  升序；region 数组按 `signature` 升序（code-unit 比较）。loop/token 数组顺序
  不是身份；签名对 token 顺序与 hole 顺序规范化。
- **outer/inner 语义**：even-odd 深度；深度 0/偶数为 outer，紧邻的奇数深度为
  hole；洞内的更深偶数为新的独立 region（island）。outer/hole 由 containment
  决定，不由面积决定；交叉/边界相触 => `sketch/profile-ambiguous-nesting`。
- **direction**：由 loop 有符号面积符号确定（`1|-1`），进入 token/signature。
  方向翻转会改变 signature，旧 RegionRef 失败而不是改指。
- **area**：净面积 = |outer| - Σ|hole|；单位 mm²；只作诊断/显示，绝不参与
  身份、匹配、排序或选择。零/负面积（在容差内）=> `sketch/profile-degenerate`。
- **index/ordinal**：数组下标/序号/面积排名不是身份；任何 feature/Query/Selection
  新写不得保存 `regions:number[]`/`regionIndex`。
- **units**：输出坐标在草图平面内，长度 mm、角度 rad、面积 mm²；record echo
  `unitSystem`，与设计 `unitSystem` 不一致即 fail-closed。首切片不做单位换算。

**跨 revision 的 RegionId 匹配建议**：

```text
newDescriptors = 本次提取的 region 描述（按 signature 排序）
prev = 当前 output 记录的 region 集（若有）
name = NamingService 中该 sketch 的 region 记录（持久 matcher/lineage）
1. 若 newDescriptors 内 signature 重复 => sketch/region-ambiguous（不产出 region 集）
2. 对每个新 signature：
   a. prev 中同 signature 恰好一个 => 复用其 regionId
   b. 否则 name 中同 signature 活跃记录恰好一个 => 复用
   c. name 中同 signature 多于一个 => ambiguous fail-closed
   d. 都没有 => NamingService 分配新 RegionId
3. prev/name 中本次未出现的旧 regionId => 标记 missing/tombstone；
   永不复用、永久保留 lineage，绝不把旧 ID 指派给不同 signature 的新 region
4. split/merge：旧 signature 消失 => 旧 regionId tombstone；新 signature 各自
   新 ID；引用旧 ID 的 feature/Query 得到 region-missing，不自动改选
5. 同一 signature 在几何上换了位置（同实体集/方向）=> 同一 regionId；
   identity 跟随签名而不是位置
6. prev/name 对同一 regionId 给出不同 signature/lineage =>
   sketch/region-signature-mismatch fail-closed；不得用 prev 覆盖 Naming 记录
```

- **不能只靠可丢弃 output cache 保存 region 身份**：如果 Naming ledger 不保存
  signature/lineage，output cache 被 GC/重建后，下游 `RegionRef.regionId` 无法
  重新匹配。要求 Naming 记录至少持久：`regionId`、`sketchId`、matcher
  signature(s)/lineage、生命周期（active/missing/tombstone）、观测 revision、
  分配 operation receipt。若不接受此要求，则 output record 必须升级为持久身份
  记录，不能称“可丢弃 cache”。此点是 OD-SO-01。
- `RegionRefV2` 解析遵循 ID-first：先按 `regionId` 唯一命中，再校验 signature；
  0 => `sketch/region-missing`；>1 => `sketch/region-ambiguous`；signature 不符 =>
  `sketch/region-signature-mismatch`；任何情况下不得 area/centroid/index 回退。

### 3.6 与 `SketchCurveId`/OPEN-05 的关系

shared signature token 使用 `edgeId: CurveId`。`SketchCurveId` 的持久分配仍是
OPEN-05（`SKETCH-V2-PERSISTENCE-DESIGN` §2.4.1）；首切片若 curveId 每次输出临时
铸造，signature 会不稳定，RegionId 无法匹配。要求：

- 首切片 point/line/circle/arc 均为单曲线实体，curve 身份可由 `SketchEntityId`
  确定性派生/由 Naming 持久分配，**不得用数组下标/输出序号**；
- 多曲线实体（rectangle/polyline/ellipse 等）在 OPEN-05 裁决前不进入输出资格；
- 任何 curveId 分配必须可跨输出重建（Naming 或确定性派生），并进入 signature
  的 golden test。

### 3.7 不复制几何到第二设计存储

- `SketchOutput`（嵌入 record）是唯一的派生几何 envelope；`SketchDefinitionV2`
  只含名义参数/ID/约束/绑定，不含 solved/region/area/index。
- 禁止把 solved 坐标或 region 数组写回 `Sketch.params`、旧 params、native
  geometry stream、或第二个模型库；禁止建立第二套草图表。
- 若未来使用 CAS artifact，只允许一个 artifact + locator；artifact store 的
  tenant/ACL/加密/保留/GC 未批准前（GS-D2 条件）不得接线；首切片建议 inline
  record（见 OD-SO-07）。
- 输出记录可被重建/替换；替换必须原子（UniqueAspect 写），不得留下部分记录。

---

## 4. Region 提取

### 4.1 输入与最终 ID

- 输入：最终 `SketchDefinitionV2`（实体/顶点/约束/plane/unitSystem）、最终
  solve envelope（solved 几何、status/DOF）、最终稳定 ID、实体 class/
  `profileEligible`、externalRefs `resolutionState`、extractorVersion/
  profileTolerances。
- 提取只读设计/输出；不写设计、不调用求解器、不改 undo/journal。
- 所有 ID 使用最终稳定 ID（`entityId/vertexId/curveId`）；不得用占位 ID、局部
  int、数组下标或输出序号。

### 4.2 实体资格（首切片边界）

| 实体/来源 | class | 首切片输出资格 | 规则 |
|---|---|---|---|
| point | normal | false | 不形成 profile；可参与约束/链端点 |
| line | normal | true（需组装闭环） | 开链输出 wire，不是 region |
| circle | normal | true（closedSingle） | 一个 loop |
| arc | normal | true（需组装闭环） | 需与 line/arc 按共享顶点成环 |
| fitSpline | normal | **不服务** | solver port 映射未支持（SP-OD-02）；不得假装 region |
| ellipse/ellipticalArc/bezier/regularPolygon/rectangle/text/image/polyline | — | **不服务** | `sketch/output-unsupported-entity` 或 solver 先失败；无 fake region |
| 任意 construction | construction | false | 参与约束/求解，但不进入 region/profile |
| annotation text | annotation | **首切片不服务** | 字体/glyph 提供方与 NR-008/009/010 未决；不得占位字形 |
| image | annotation | false | `sketch/profile-image-not-eligible`（ADR-MAP-15 §8.1） |
| 投影/导入普通几何 | normal | **首切片不服务** | externalRefs 只读/空（S-07/B-15-11）；未解析 false |

- 资格按 kind/class/externalRefs 逐条判定，不 blanket 排除，也不 blanket 放行。
- 设计可写 fitSpline（S-08 设计首切片）但输出不可服务时，下游必须
  `sketch/output-unavailable`；不得为通过门而伪造 region。

### 4.3 链与闭环

1. 由 solved 实体生成曲线段（首切片 line/arc/circle），使用最终 curveId。
2. 按持久顶点身份组装链：`startVertexId === endVertexId` 才算闭环；数值接近但
   顶点 ID 不同 => `sketch/profile-near-miss`，不得自动闭合。
3. 顶点度数 >2 => `sketch/profile-branching`，fail-closed。
4. 每个闭环生成 `SketchProfileLoop`（`boundaryPoints` 派生）；开链生成 wire，
   不自动补线。
5. 构造几何不生成边/loop；仅含构造几何的 profile 请求 =>
   `sketch/construction-excluded`/`sketch/profile-not-found`。

### 4.4 容差与单位

| 容差 | 值/来源 | 用途 | 禁止 |
|---|---|---|---|
| `geometricClosureTolerance` | 1e-7（shared 常量） | 持久顶点闭合/零长度/重复点判定 | 用显示容差闭合 loop |
| `areaTolerance` | 1e-9（shared 常量） | 零面积/退化判定 | 身份/排序/匹配 |
| `displayTolerance` | 1e-3（shared 常量） | 仅 UI/视觉 | 进入几何闭合或 region 判定 |
| solver length/angle tolerance | solve envelope | 求解收敛 | 当作 profile 闭合容差 |
| modeling `Tolerance` | 参数/标注元数据 | 建模/标注 | 进入求解或 region 容差 |

- record 持久 `profileTolerances`（closure/area）并进入 outputHash；值变化 =>
  新 extractorVersion/hash，旧缓存不可冒充当前。
- 首切片不允许用户覆盖容差；若要暴露，必须新 ADR/契约。
- **精确性**：ADR-MAP-15 §7.2 要求优先精确 curve-curve 相交；不支持的曲线类型
  => `sketch/profile-intersection-unsupported`，不得用采样折线冒充 exact。
  当前 shared 分类器使用 `boundaryPoints` 折线做自交/嵌套判定；首切片必须明确
  采用“精确/有界采样”的哪一种（OD-SO-05），并把采样策略/容差纳入
  extractorVersion 与 golden 负例（近切/近交/自交）。未裁决前不得宣称任意
  曲线精确。

### 4.5 嵌套、洞与多 region

- even-odd 深度：偶数深度为 outer；紧邻奇数深度为 hole；洞内更深偶数深度为
  新的独立 region（island）。
- 交叉/边界相触/包含关系不可判定 => `sketch/profile-ambiguous-nesting`；
  不得按面积猜孔。
- 多 region 全部提取，按 signature 排序；不相交 region 各自独立。
- 同一签名出现两次（对称/重合/退化）=> `sketch/region-ambiguous`；不得用
  面积/质心/位置 tie-break。
- region 净面积在 `areaTolerance` 内 => `sketch/profile-degenerate`；不产出
  零面积 region。

### 4.6 失败码（无 fake region）

| 条件 | 稳定码 |
|---|---|
| 闭环自交 | `sketch/profile-self-intersect` |
| 数值接近但顶点 ID 不同 | `sketch/profile-near-miss`（开 wire，非闭环） |
| 零面积/重复塌缩/零长度 | `sketch/profile-degenerate` |
| 顶点度数 >2 | `sketch/profile-branching` |
| 嵌套相交/边界相触/父级不唯一 | `sketch/profile-ambiguous-nesting` |
| 两 region 同签名 | `sketch/region-ambiguous` |
| 曲线求交不支持/超出预算 | `sketch/profile-intersection-unsupported` |
| 仅构造几何 | `sketch/construction-excluded` |
| 无闭合 profile | `sketch/profile-not-found` |
| 打开 profile 用于 solid | `sketch/profile-open` |
| 不支持的实体/首切片 | `sketch/output-unsupported-entity`（建议） |
| external 未解析 | `sketch/external-reference-unresolved` |
| text glyph 无效/缺字体 | `sketch/text-glyph-invalid`/`sketch/text-glyph-missing`（后置） |
| image 资格 | `sketch/profile-image-not-eligible` |

- 诊断带 region/loop/entity/token 定位；不得回退到“较大/较小区域”。
- 部分 loop 失败可以产出其余合法 region/wire（`extractionState:"partial"`）；
  全局不可判定（如重复签名/不支持求交导致无法确定 region 集）不得伪造完整集。

### 4.7 确定性与缓存键

同一最终设计 + 同一 solver envelope/版本/seed/容差 + 同一 extractorVersion/
profileTolerances ⇒ 同一 loop token 规范化、同一 signature、同一 region 顺序、
同一 outputHash。

- loop token：按 `(edgeId, direction)` canonical token set；outer/hole 角色由
  region 的 loop 分组表达，不进入单个 token；闭合边界点旋转/排序
  规范化；洞按 signature 排序；region 按 signature 排序。
- `SketchOutputKey` 建议：designHash + sketchRevision + solvedHash +
  extractorVersion + profileTolerancesDigest + outputRecordVersion。任一变化 =>
  缓存不可复用。
- 不得把显示容差、时间戳、worker epoch、journalSeq 放入内容 hash。

---

## 5. 下游消费契约

### 5.1 统一解析顺序（MS FeatureOp/evaluator 边界）

```text
C1 调用方边界：ACL/写租约/会话身份（消费只读也要授权）
C2 读取 Sketch 行/aspect：
   - paramsVersion==1 => legacy 只读路径（v2 消费者不得走此路径）
   - paramsVersion==2 => 进入 v2 输出门；>2 => PARAMS_VERSION_UNSUPPORTED
C3 读取该 sketch 的 SketchOutputRecord 集：
   - 0 条 => sketch/output-unavailable(reason=missing)
   - >1 条 => sketch/output-unavailable(reason=ambiguous-record)，不挑选
   - 1 条 => 继续
C4 严格校验 record：
   - outputRecordVersion/producerVersion/extractorVersion 受支持
   - scope 完全 pin 且与当前 document/workspace 一致
   - record.sketchId/sketchRevision/designHash == 当前行/aspect
   - record.output 通过 validateSketchOutput（含 regionId/signature/外环）
   - record.output.validity.sketchRevision == record.sketchRevision
   - record.solvedHash == output.validity.solvedHash
   - outputHash 重算且一致
   - validity.valid==true、validity.solveStatus=="solved"、
     validity.outputEligible==true 且 record.outputEligible==true
   任一失败 => sketch/output-unavailable(reason=...)
C5 通过门后才解析 region/curve 引用：
   - RegionRefV2 ID-first；0/1/>1/签名不符 => region 码
   - 无 area/centroid/index/ordinal fallback
C6 冻结本次 evaluation 的输出快照（outputHash），本次求值不再重读可变 cache
```

- **零写**：任何 C2-C5 失败不得写设计、不得触发求解/提取、不得修复输出。
- **无 legacy fallback**：即使 `Sketch.params` 仍有旧 solved 数据，v2 行在无有效
  输出时也必须 output-unavailable；不得部分求值或返回旧几何。
- 该门必须在 MS 的 FeatureOp resolver/evaluator 边界执行；UI 门只是体验，不是
  安全/正确性 authority。
- 同一门适用于：同步 `getSketch`（D-2026-12-08-01）、solve/plane 相关入口、
  FeatureOp、BOM/导出/装配/AI 消费、Query/Selection region 解析。

### 5.2 稳定码与 reason

| 场景 | 顶层稳定码 | 建议 reason（diagnostic） |
|---|---|---|
| 无输出记录 | `sketch/output-unavailable` | `missing-output` |
| 多条输出记录 | `sketch/output-unavailable` | `ambiguous-record` |
| revision 不匹配 | `sketch/output-unavailable` | `stale-revision` |
| designHash 不匹配 | `sketch/output-unavailable` | `stale-design-hash` |
| under（outputEligible=false） | `sketch/output-unavailable` | `under-constrained` |
| solveStatus failed/over | `sketch/output-unavailable` | `not-solved`/`over-constrained` |
| outputHash/字段无效/损坏 | `sketch/output-unavailable` | `invalid-envelope` |
| producer/extractor/record 版本不支持 | `sketch/output-unavailable` | `unsupported-version` |
| scope/sketchId 不匹配 | `sketch/output-unavailable` | `scope-mismatch` |
| solvedHash 与 validity 不符 | `sketch/output-unavailable` | `solve-mismatch` |
| 提取致命失败且无记录 | `sketch/output-unavailable` | `missing-output`（生成调用另报 `extraction-failed`；若 OD-SO-06 选诊断记录则为 `extraction-failed`） |
| regionId 不存在 | `sketch/region-missing` | — |
| regionId 重复/歧义 | `sketch/region-ambiguous` | — |
| signature 与 ID 记录不符 | `sketch/region-signature-mismatch` | — |

- **顶层码只保留 `sketch/output-unavailable`**（S-01/RT-04），reason 放结构化
  diagnostics；不得用多个顶层码拆分（会破坏稳定契约）。
- shared `consumeSketchOutput` 现有 `sketch/solve-not-consumable` 用于 under
  output 的直接调用；MS 的 S-01 门应在其之前归一化为 `sketch/output-unavailable`。
  若未来公共 RPC 暴露 output，是否修改 shared helper 必须走 additive 契约评审，
  不得私改。
- 过约束/失败诊断通过 solve/status 读路径提供；输出门不返回“最后健康解”。

### 5.3 Region / Query / Selection 绑定

- 新写 feature 参数只存 `RegionRefV2{scope, sketchId, regionId, signature?,
  sketchRevision?, paramsVersion:2}`（或同义 shared 结构），不得存数组下标。
- Query 节点选择 sketch region 时，解析必须经过 §5.1 同一输出门；不得直读
  legacy `SketchDto.regions`/`SketchRegionDto` 作为 v2 region 权威。
- `RegionRefV2.sketchRevision` 是 provenance/可选 expected pin，不是“必须等于
  当前 revision”。feature rebuild 使用当前草图输出并校验 regionId/signature；
  草图 revision 前进但 region 身份仍匹配 => 可继续求值；身份消失 =>
  region-missing/签名不符。显式历史 pin（旧 changeset/revision）在首切片无历史
  output artifact 时 fail-closed（query/unsupported-version-pin 或 stale），
  不得用当前输出冒充历史。
- `ResolvedAnchorBindingV2`/Query 解析结果应记录 regionId、signature、
  sketchRevision、scope，并绑定本次 outputHash/designHash（字段以 Query ADR
  为准；若 shared binding 缺 outputHash 字段，先以 record digest 做内部一致性，
  公共字段扩展另走 ADR）。
- 输出变化/草图 revision 前进后，已解析 Query anchor 若不再匹配 => 查询 stale，
  返回既有 `query/stale-*` 家族并 fail-closed；不得用 signature 重新搜索候选后
  静默改指。region 0/1/>1 的规则与 feature 相同。
- UI 选择：从当前 output 的 regionId 选择；选择集中保存 ID，不保存索引；无输出
  时不显示 region 选择，显示“草图未求值/无有效输出”。

### 5.4 缓存与失效

| 缓存 | 键 | 失效 |
|---|---|---|
| Solve cache | designHash + revision + config + solver 版本/容差/seed + IR | 设计/配置/求解器变化 |
| Output record | designHash + revision + solvedHash + extractorVersion + profileTolerances + outputRecordVersion | 上述任一变化；设计写；显式重建 |
| Downstream evaluation | outputHash + feature params revision + config | outputHash 变化、feature/设计变化 |
| Query resolution | outputHash + sourceToken/history pin | 输出/设计/journal pin 变化 |

- 缓存命中前必须校验内容 pin；不得仅凭“存在记录”就消费。
- 失效后下游 fail-closed，后台/显式重建可恢复；不得在读路径自动重建。
- 首切片同一 sketch 只保留一个当前 output（UniqueAspect）；未来若保留历史，
  必须与 current 分离存储（history/audit 域），门不得面对多条 current，
  不能“按 revision 挑一个”。

### 5.5 undo / redo / 冷开 / 重启

| 场景 | 行为 |
|---|---|
| 设计 undo | 设计恢复旧 revision/designHash；输出记录与新设计不匹配 => `sketch/output-unavailable`。不自动重建、不把旧输出当当前。 |
| 设计 redo | 设计前进；若存在同内容 hash 的输出可复用（hash 相等才可），否则显式重建；重建前下游 fail-closed。 |
| 用户 undo 组 | 输出写不是用户可见 undo 单元；不建立第二 undo 状态机（RT-03/ADR-MAP-09）。 |
| 冷开/重启（输出有效） | strict parse + 重算 outputHash + 校验设计绑定；通过即可消费，**读路径不重新求解**。 |
| 冷开/重启（输出缺失/损坏/陈旧） | `sketch/output-unavailable`；显式重建；不得用 last-healthy/legacy params 冒充。 |
| 设计提交与输出提交之间崩溃 | 设计可读；输出缺失 => 下游阻断；重试幂等。 |
| native undo 回滚输出行 | 若发生，输出可能缺失 => 下游阻断；重建；不得复用旧 seq/旧记录作为当前。 |

- 输出是派生 cache；允许重建，但重建是显式写操作（lease/ACL），不是读副作用。
- 输出写不应推进 `sketchRevision`/设计 journal 用户可见事件；其内部记录与
  RegionId 分配语义见 OD-SO-09。

---

## 6. 迁移与回滚

### 6.1 状态矩阵

| 文档状态 | 读 | 写 | 下游 |
|---|---|---|---|
| v1 legacy（`paramsVersion` 缺省/1） | legacy `Sketch.params` 只读快照；不生成 output | 旧 writer 只读/拒绝 v2 写 | legacy 路径；不得伪造 v2 输出 |
| M3 迁移后 v2 设计、无 output | strict 读 `SketchDesign`；`getSketch` 返回 output-unavailable | 可继续编辑（v2） | 阻断，直到显式生成输出 |
| v2 设计 + 陈旧 output（revision/designHash 不符） | 设计可读；输出不可用 | 可编辑 | 阻断；重建 |
| v2 设计 + under output | 设计可读；output 可显示 | 可编辑 | 阻断（outputEligible=false） |
| v2 设计 + solved 有效 output | 设计 + output | 可编辑 | 可按 revision 消费 |
| v2 设计 + over/failed（编辑零写；迁移导入例外） | 设计可读（若有）；无 output | 编辑零写 | 阻断；solve 诊断可读 |
| 旧 feature 引用 region index | legacy 只读 | 不得新写 index | 迁移映射唯一才可转 RegionRef；否则 legacy-unresolved + 重选 |

### 6.2 迁移规则

- M3/迁移**只写设计，不生成 output**（ADR-MAP-21 D-21.10）；迁移后是合法的
  “v2 设计无输出”状态，不是错误，但下游必须阻断。
- 迁移批量/逐文档 CLI 必须报告 `outputState:"absent"`；对**仍有活跃下游 feature**
  的草图，产品迁移应：
  - 优先在受控操作中紧接着生成输出（同一维护流程，显式 lease/ACL/HITL），或
  - 暂不迁移该草图，避免用户保存后下游全部阻断。
  这是迁移 sequencing 决策（OD-SO-11），不得由实现默认“迁移后 legacy fallback”。
- 旧 region index → `RegionRefV2`：只有在固定 pre-migration 几何上重新提取，
  旧 index 唯一映射到某 signature 且身份可证明时才允许受控改写；0/>1 候选 =>
  `legacy-unresolved`，feature 保留旧几何/失败状态，要求用户重选；不得
  area/index/位置猜测（ADR-MAP-03 §2.5、ADR-MAP-15 §4）。
- 旧 solved 坐标只作 `legacySolvedSnapshot` 只读；不得作为 v2 求解权威初值或
  output 几何。
- 旧 fixtures 至少覆盖：v1 简单草图、带孔 region、external refs/pattern、
  region index feature、v2 设计无 output、v2 设计 + 陈旧 output、v2 + under
  output、v2 + 有效 output。
- 不支持降级：不把 v2 展开回 v1 int/area/index；不删 schema/字段；旧 writer 对
  v2 行 fail-closed；不得把 output 写回 `Sketch.params`。

### 6.3 回滚

- 关闭输出生产者/写入口；保留 v2 设计只读与 legacy reader；输出记录可保留但
  标记不可当前，或停止服务；不得删除 v2 设计记录或 schema。
- 丢弃输出 cache 不会丢失设计；但 RegionId 的持久 matcher 必须保留（§3.5），
  否则下游引用无法重建。
- 回滚后下游 v2 消费必须 fail-closed（output-unavailable），不得自动回退
  legacy params；v1 文档仍走 legacy 只读。
- 重新启用生产前必须重跑输出门/region 负例与冷开证据。

---

## 7. 测试与证据矩阵

> 级别：S = shared 契约单测（公开）；P = 私有 StandaloneDb/单元；T = 真栈 e2e；
> N = Not run（明确未执行）。下表 N 项在实现前必须保持 N，不得宣称 PASS。

### 7.1 Region 几何 golden vectors

| ID | 场景 | 断言 | 级别 |
|---|---|---|---|
| OG-01 | 空草图（solved） | 无实体/无 region/wire；output 可构建；下游 region 选择 => region-missing | S/P |
| OG-02 | 单圆 | 1 region，1 outer，0 hole；面积在 extractor 容差内等于 πr²（精确策略下精确）；签名稳定 | S/P |
| OG-03 | 4 线矩形 | 1 region；输入顺序/起点旋转不影响 signature/顺序 | S/P |
| OG-04 | 矩形 + 圆孔 | 1 region，1 hole；洞由 containment 分配；净面积在容差内 = 外 - 孔（精确策略下精确） | S/P |
| OG-05 | 孔内 island | 2 regions；外 region 含 hole，内 island 独立；按 signature 排序 | S/P |
| OG-06 | 两个不相交矩形 | 2 regions；输入顺序不影响顺序/hash | S/P |
| OG-07 | 开折线 | 仅 wire，无 region；output 存在；region 消费 => region-missing | S/P |
| OG-08 | 自交 bow-tie | `sketch/profile-self-intersect`；无 fake region | S/P |
| OG-09 | 端点数值接近但不同 vertex | `sketch/profile-near-miss`/open；不自动闭合 | S/P |
| OG-10 | 零面积/塌缩闭环 | `sketch/profile-degenerate`；无 region | S/P |
| OG-11 | 顶点度数 3 | `sketch/profile-branching`；无 region | S/P |
| OG-12 | 相交/相触嵌套 loop | `sketch/profile-ambiguous-nesting` | S/P |
| OG-13 | 两个相同 signature 的对称 region | `sketch/region-ambiguous`；不 tie-break | S/P |
| OG-14 | 仅 construction 几何 | `sketch/construction-excluded`/`profile-not-found`；construction 不入 region | S/P |
| OG-15 | externalRef unresolved | `sketch/external-reference-unresolved`；无 profile | P/N（externalRefs 首切片只读/空） |
| OG-16 | text/image/ellipse/bezier/polyline | 稳定 unsupported；无 fake region | N（首切片不服务） |
| OG-17 | 方向翻转 | signature 改变；旧 RegionRef => region-missing/签名不符；不改指 | P |
| OG-18 | split/merge | 旧 signature 消失 => 旧 ID tombstone；新 signature 新 ID；不变 region 保 ID | P |
| OG-19 | 输出 cache 删除后重建 | 同 signature 经 Naming ledger 匹配回同 regionId | P |
| OG-20 | 洞新增/删除 | signature 改变（含 hole set）；旧 ref fail-closed；不继承旧 ID | P |

### 7.2 确定性

| ID | 断言 | 级别 |
|---|---|---|
| OD-01 | 同一设计/版本/容差重复生成 N 次 => 同 outputHash、同 signature 顺序、同 regionId | P |
| OD-02 | 实体/约束数组顺序变化（若合法）=> 同签名/同输出 | P |
| OD-03 | solver/worker 重启后同版本/seed => 同 solvedHash/outputHash（容差内） | P |
| OD-04 | extractorVersion/profileTolerances 变化 => outputHash 变化，旧缓存不再当前 | P |
| OD-05 | 最终 ID solve 与 re-key 结果 solvedHash 相等（§2.6） | P |
| OD-06 | outputHash 重算/篡改/非 canonical => fail-closed | S/P |

### 7.3 输出门正/负例

| ID | 场景 | 期望 | 级别 |
|---|---|---|---|
| G-01 | 恰好一条、pins 全匹配、solved、eligible | 通过 | P |
| G-02 | 无记录 | `sketch/output-unavailable` | P |
| G-03 | 两条记录 | 同码（ambiguous），不挑选 | P |
| G-04 | sketchId 不匹配 | 同码 | P |
| G-05 | revision 不匹配 | 同码（stale-revision） | P |
| G-06 | designHash 不匹配 | 同码（stale-design-hash） | P |
| G-07 | under/outputEligible=false | 同码（under-constrained） | P |
| G-08 | solveStatus failed/over | 同码 | P |
| G-09 | outputHash 篡改/损坏 | 同码（invalid） | P |
| G-10 | 不支持的 producer/extractor/record 版本 | 同码（unsupported） | P |
| G-11 | scope 跨文档/workspace | 同码（scope） | P |
| G-12 | solvedHash 与 validity 不一致 | 同码（solve-mismatch） | P |
| G-13 | 重复 regionId/signature、外环数量错误 | 同码（invalid envelope） | S/P |

### 7.4 下游 fail-closed

| ID | 场景 | 期望 | 级别 |
|---|---|---|---|
| D-01 | v2 无 output + 有 legacy params | output-unavailable；**不**读 legacy 几何；零写 | P |
| D-02 | 陈旧 revision/designHash | output-unavailable | P |
| D-03 | under output | output-unavailable；UI 不显示完全约束 | P |
| D-04 | 有效 output | 可解析 region/curve；消费成功（feature 接线前标 N） | P/N |
| D-05 | regionId 不存在 | `sketch/region-missing`；无 area/index fallback | S/P |
| D-06 | regionId 重复/歧义 | `sketch/region-ambiguous` | S/P |
| D-07 | stored signature 与新 output 不符 | `sketch/region-signature-mismatch` | S/P |
| D-08 | 同步 getSketch | v2 无有效 output => output-unavailable | P |
| D-09 | solve/plane 入口 | 同门；不得绕过 | P |
| D-10 | Query/Selection region 解析 | 同门；stale => query/stale-*；不重选 | P/N（Q-7 未接线） |
| D-11 | 输出失败后重试 | 设计不变；输出幂等；下游仍阻断直到成功 | P |
| D-12 | 草图 revision 前进但 regionId/signature 稳定 | feature 按当前输出继续求值；不因 revision 数字变化误判 stale | P |
| D-13 | 草图 revision 前进且 region 消失/分裂 | region-missing/签名不符；不改指/不猜 | P |

### 7.5 undo / 冷开 / 重启

| ID | 场景 | 期望 | 级别 |
|---|---|---|---|
| U-01 | 设计 undo | 输出陈旧 => 下游阻断；不自动重建 | P |
| U-02 | 设计 redo | 同 hash 可复用；否则重建前阻断 | P |
| U-03 | 冷开/重启 + 有效 output | strict 校验后消费；读路径不重解 | P |
| U-04 | 冷开 + 缺失/损坏/重复 output | output-unavailable；显式重建 | P |
| U-05 | 设计提交后输出提交前崩溃 | 设计可读；下游阻断；重试幂等 | P |
| U-06 | native undo 影响输出行 | 不把旧记录当当前；重建/阻断 | P/N |

### 7.6 迁移

| ID | 场景 | 期望 | 级别 |
|---|---|---|---|
| M-01 | v1 legacy 读 | 只读 legacy；不生成 v2 output | P |
| M-02 | M3 迁移后无 output | 设计可读；下游 output-unavailable；显式生成 | P |
| M-03 | 旧 region index 唯一映射 | 受控改写 RegionRef；签名/身份证据 | P/N（feature 迁移后置） |
| M-04 | 旧 region index 歧义/缺失 | legacy-unresolved；重选；不静默改写 | P/N |
| M-05 | 不支持的实体迁移 | 无 output/unsupported；不伪造 | P |
| M-06 | 回滚/不降级 | 关生产者；v2 只读；不展开 v1；无 legacy fallback | P |

### 7.7 真栈计划（尚未执行）

| ID | 场景 | 状态 |
|---|---|---|
| TS-01 | 隔离真栈：v2 草图创建/编辑 → 输出生成 → extrude 按 region 消费 | **NOT RUN** |
| TS-02 | 真栈冷开/重启后输出仍有效或显式重建 | **NOT RUN** |
| TS-03 | 真栈 undo/redo 后下游阻断/恢复 | **NOT RUN** |
| TS-04 | UI region 选择/显示、无输出提示 | **NOT RUN** |
| TS-05 | RPC `getSketch`/output 读面（未来公共切片） | **NOT RUN** |
| TS-06 | solver mode worker + 输出全链 | **NOT RUN** |

### 7.8 明确 NOT RUN

- 所有真栈 e2e、RPC/Web/UI、公共 DTO/freeze/bundle、配对发布。
- 生产默认 solver（当前默认 off）；性能/预算/大草图基准。
- fitSpline/conic/ellipse/bezier/polygon/text/image/polyline 的 profile。
- 对称/多交叉 spline 的稳定 region 身份（ADR-G2-07 out-of-full；签名碰撞仍
  fail-closed）。
- Query Q-7/Selection 公共 RPC 与历史 pin 的 region 解析。
- 批量迁移、旧 region index feature 的自动改写、push/rebase/multi-user。
- CAS/artifact store、GS-D2 存储、加密/租户/GC。
- 跨 solver 版本位级一致；仅宣称同版本/容差内确定性。

---

## 8. 备选方案、权衡与推荐

### 8.1 方案对照

| 维度 | 方案 A | 方案 B（推荐） | 方案 C |
|---|---|---|---|
| 生成/提交 | 设计 `EditTxn` 内同时提取并写 output | 设计提交后第二内部 `EditTxn` 写 output（同一服务操作） | 异步 worker/队列生成 output |
| 原子性 | 设计/输出原子；但 cache 失败会阻断用户保存 | 设计权威独立；输出 cache 失败不影响设计；门保证一致性 | 最终一致；窗口更长、运维更复杂 |
| 对 S-03 | 事务内做提取，超出“只 reparse/身份/一致性写” | 求解与提取均在设计事务外；输出事务只写 cache | 同 B，但异步 |
| UX | 保存失败=输出失败，语义混淆 | 保存成功 + 输出状态诚实；下游短暂阻断 | 需轮询/推送 |
| 结论 | 拒绝为默认 | **采用** | 后置（性能/规模需要时） |

| 维度 | 方案 A | 方案 B（推荐） | 方案 C |
|---|---|---|---|
| 输出存储 | record inline 完整 shared `SketchOutput` | inline + outputHash + 大小上限 | CAS artifact + locator |
| 优点 | 简单、单事务、门易校验 | 同 A，可控体积 | 大输出/去重/历史更友好 |
| 缺点 | 大草图记录膨胀 | 需大小上限/压缩策略 | 存储 tenant/ACL/加密/GC 未批准 |
| 结论 | 首切片推荐（有上限） | 同 A | 后置 |

| 维度 | 方案 A（推荐） | 方案 B | 方案 C |
|---|---|---|---|
| Region 身份 | `RegionId` Naming 持久 + signature matcher | 仅 signature | kernel FaceId |
| 结论 | 符合 ADR-MAP-03/05；需 Naming ledger matcher | 新写被禁止；无法满足 ID-only | 语义不符；split/boolean 改指 |
| 说明 | 必须解决 cache 丢弃后 matcher 持久化 | 拒绝 | 拒绝 |

| 维度 | 方案 A（推荐） | 方案 B | 方案 C |
|---|---|---|---|
| Output revision | per-sketch cache generation（advisory）+ 内容 pin | `outputRevision = sketchRevision` | 复用文档级 OutputRevision |
| 优点 | 可观测 extractor 升级；不与设计 revision 混淆 | 最简单 | 与 feature output 域统一 |
| 缺点 | 需定义非权威语义 | 同 revision 多次生成不可区分 | 域混淆；feature body 输出与 sketch 输出不同 |
| 结论 | 推荐，内容 pin 才是权威 | 可接受简化 | 拒绝 |

| 维度 | 方案 A（推荐） | 方案 B |
|---|---|---|
| 门错误码 | 单一 `sketch/output-unavailable` + reason | 多个顶层码（missing/stale/ineligible） |
| 结论 | 满足 S-01/RT-04；稳定 | 破坏稳定码契约；拒绝 |

| 维度 | 方案 A（推荐） | 方案 B |
|---|---|---|
| 提取精确性 | 首切片 line/arc/circle 精确判定；不支持即 fail-closed | 统一有界采样折线（当前 shared 分类器） |
| 风险 | 需实现/复用精确 curve-curve 相交 | 近切/近交可能误判；必须以容差/golden 证明 |
| 结论 | 推荐；至少对 closure/self-intersection 精确 | 仅作为经 ARB 批准的过渡，且必须 fail-closed 近例 |

### 8.2 推荐组合

- 生成：方案 B（设计事务后第二内部事务，同步）。
- 记录：inline shared `SketchOutput` + record envelope，有大小上限；CAS 后置。
- Region：Naming 持久 RegionId + signature matcher；Naming ledger 持久
  signature/lineage。
- Output revision：per-sketch advisory counter + 内容 pin。
- 门：单一 `sketch/output-unavailable` + reason。
- 首服务子集：point/line/circle/arc；fitSpline/其他后置。
- 提取：精确优先；不支持/不可判定 fail-closed；采样策略必须版本化。
- solvedHash：re-key + 重算 + final-ID 复现验证；不通过则 fail-closed/重新求解。

---

## 9. 待 Owner/ARB 决策

| ID | 问题 | 选项 | 建议 | 决策者 |
|---|---|---|---|---|
| OD-SO-01 | Region 身份持久化与签名语义 | (a) Naming ledger 持久 regionId+signature/lineage；(b) output record 作为持久身份记录（不称 cache）；(c) 仅 signature | (a)；必须明确 cache 丢弃后仍能匹配；洞增删/split/merge 是否保 ID 按签名规则 | Owner/ARB |
| OD-SO-02 | `outputRevision` 权威 | (a) per-sketch cache generation advisory；(b) = sketchRevision；(c) 文档级 OutputRevision | (a) + 内容 pin 权威；若要求不可回退则走现有 OutputRevision 权威 | Owner/ARB |
| OD-SO-03 | 生成是否同设计事务 | (a) 同事务；(b) 设计后第二事务（推荐）；(c) 异步 | (b)；需确认 S-03 解释与输出写失败语义 | Owner/ARB |
| OD-SO-04 | 首服务实体子集 | (a) point/line/circle/arc；(b) +fitSpline；(c) 全 13 类 | (a)；fitSpline 待 solver 映射；其他显式 unsupported | Owner/ARB |
| OD-SO-05 | 精确 vs 采样提取 | (a) 精确优先；(b) 有界采样 + 容差 | (a) 首切片；若 (b) 必须版本化并覆盖近例 | Owner/ARB |
| OD-SO-06 | 提取致命失败时是否写 output | (a) 不写记录；(b) 写 `outputEligible=false` 诊断记录 | (a) 避免“看似有效”；逐 loop 部分失败可写 partial | Owner/ARB |
| OD-SO-07 | Record schema/存储 | (a) 扩展现有 `SketchOutputRecord`/inline；(b) 新 aspect/新 schema；(c) CAS | (a) 首切片 + schema/payload 评审；CAS 后置 | Owner/ARB/Schema |
| OD-SO-08 | 门范围与错误码 | (a) MS 边界单码 `output-unavailable` + reason；(b) 多顶层码 | (a)；覆盖 getSketch/solve/plane/FeatureOp/Query/AI/BOM/导出 | Owner/ARB |
| OD-SO-09 | 输出写/RegionId 的 journal 语义 | (a) 内部系统事务、非用户 undo；(b) 普通用户事务 | (a)；不建立第二 undo/高水位；Naming allocation receipt 必留 | Owner/ARB |
| OD-SO-10 | 最终 solvedHash 绑定 | (a) re-key+重算+复现验证；(b) 最终设计二次求解 | (a) 若复现不成立则 fail-closed/改 (b)；必须 golden | Owner/ARB |
| OD-SO-11 | 有活跃下游的草图迁移 sequencing | (a) 迁移后立即受控生成 output；(b) 暂不迁移；(c) 允许阻断一段时间 | (a)/(b)；不得 legacy fallback | Owner/ARB |
| OD-SO-12 | 多 config / 未来扩展 | (a) 首切片仅 default config；(b) 每 config 一个 output | (a)；record 可带 configId，门需 active config | Owner/ARB |
| OD-SO-13 | `SketchCurveId`/OPEN-05 | (a) 单曲线实体确定性派生/Naming 持久；(b) 输出临时 mint | (a)；禁止临时 curveId 进入签名 | Owner/ARB |
| OD-SO-14 | 公共 `SketchOutput` 是否加字段 | (a) 首切片不改 shared，record-only；(b) additive 字段+freeze | (a)；RPC 需要时再走契约变更 | Owner/ARB/CCB |

---

## 10. 不宣称

- 不是 AIRR/ADR、不是 Owner/ARB 批准、不是接口/schema 冻结、不是实现授权、
  不是发布或 Gate 证据。
- 不宣称 SketchOutput/Region 生产者、输出记录、RegionId 分配、下游门已实现；
  S-01/RT-04 不因本文完成。
- 不宣称同步 `getSketch`/solve/plane/FeatureOp/Query 门已接线；不宣称 legacy
  params fallback 已移除。
- 不宣称 fitSpline/ellipse/bezier/polyline/text/image 的 profile、对称/多交叉
  spline 稳定身份、精确任意曲线相交已解决。
- 不宣称 RPC/Web/UI/真栈 e2e/冷开/undo/迁移批次/性能/配额已执行。
- 不宣称 `SketchOutputRecord` schema、`outputRevision`、`outputHash`、
  RegionId/Naming matcher 已评审或冻结。
- 不宣称两段提交/输出写失败语义已获 ARB；不宣称 re-key solvedHash 合法。
- 不宣称跨 solver 版本位级一致；不宣称 libslvs/绳墨合规、on-prem、Onshape
  parity。
- 不宣称 G0/G1/G2/G3/Stage 1/release 状态变化；许可项仍 blocked。
- 私有 MS 事实（输出门/记录类型/求解器状态）仅为类别级引用，公开仓不可独立
  验证；不以私有符号或未提交证据替代评审与测试。

---

## 11. 参考

- `docs/architecture/ADR-MAP-05-sketch-domain-and-solver-neutral-contract-DRAFT.md`
- `docs/architecture/ADR-MAP-15-sketch-implementation-and-migration-DRAFT.md`
- `docs/architecture/ADR-MAP-21-sketch-v2-persistence-2026-12-07.md`
- `docs/architecture/ADR-MAP-03-persistent-identity-and-reference-service-DRAFT.md`
- `docs/architecture/ADR-MAP-06-query-selection-algebra-DRAFT.md`
- `docs/architecture/ADR-MAP-09-command-undo-and-collaboration-DRAFT.md`
- `docs/architecture/ADR-G2-07-sketch-region-identity.md`
- `docs/architecture/AIRR-2026-12-SKETCH-REGION-IDENTITY.md`
- `docs/architecture/SKETCH-V2-PERSISTENCE-DESIGN-2026-12-07-DRAFT.md`
- `docs/architecture/SKETCH-SOLVER-PORT-DESIGN-2026-12-08-DRAFT.md`
- `docs/architecture/AG1-SKETCH-SOLVER-STATUS-2026-12-08.md`
- `docs/architecture/AG1-COMMAND-JOURNAL-STATUS-2026-12-07.md`
- `docs/architecture/ADR-MAP-17-21-REDTEAM-2026-12-07.md`
- `docs/architecture/AG1-OWNER-DECISIONS-2026-12-07.md`
- `luban-cad/packages/shared/src/modeling/sketch-ir.ts`
- `luban-cad/packages/shared/src/modeling/identity-v2.ts`
- `luban-cad/packages/shared/src/modeling/sketch-ir.test.ts`（现有 shared 契约测试
  类别：嵌套/洞/签名排序、output 创建/消费/校验、legacy region 映射；
  不代表 producer/gate/真栈证据）
